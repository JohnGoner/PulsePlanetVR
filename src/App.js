import { AudioEngine } from './audio/AudioEngine.js';
import { NodeGraph } from './core/Nodes.js';
import { Transport } from './core/Scheduler.js';
import { Renderer } from './render/Renderer.js';

const canvas = document.getElementById('canvas');
const btnPlay = document.getElementById('btn-play');
// 移除了初始化音频按钮
const tempoSlider = document.getElementById('tempo');
const tempoValue = document.getElementById('tempoValue');
const toast = document.getElementById('toast');
let currentQuantize = '1/16';

const audio = new AudioEngine();
const graph = new NodeGraph();
const transport = new Transport({ bpm: Number(tempoSlider.value) });
const renderer = new Renderer(canvas, graph, { transport, pulseSpeed: 1280 });
const palette = document.getElementById('palette');
const canvasWrap = document.querySelector('.canvas-wrap');
let pendingSpawnPayload = null; // 点击放置后备

// 声像映射函数 - 根据乐器类型限制声像范围
function calculatePanPosition(deltaX, category) {
  // 基础映射：200px = 全声像宽度 (-1 到 +1)
  const basePan = Math.max(-1, Math.min(1, deltaX / 200));
  
  // 不同乐器的声像范围限制 (Ableton风格: L50-R50 = -1到+1)
  const panRanges = {
    drum: 0.3,   // L15-R15 范围
    bass: 0.3,   // L15-R15 范围  
    lead: 0.5,   // L25-R25 范围
    pad: 0.8     // L40-R40 范围
  };
  
  const maxRange = panRanges[category] || 0.5;
  return basePan * maxRange;
}

// 加载保存的画布状态
function loadSavedCanvas() {
  const loaded = graph.loadState();
  if (loaded) {
    // 调试信息
    console.log('Canvas dimensions:', {
      width: canvas.width,
      height: canvas.height,
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight,
      dpr: renderer.dpr,
      zoom: renderer.zoom
    });
    
    // 输出前几个节点的位置信息
    const nodes = Array.from(graph.nodes.values()).slice(0, 3);
    console.log('Loaded nodes:', nodes.map(n => ({ id: n.id, x: n.x, y: n.y })));
    
    // 加载成功后更新引力连接
    const sPerBar = transport.secondsPerBar(4);
    graph.updateGravityLinks(sPerBar, 1280);
    renderer.resize(); // 确保渲染器准备就绪
    showToast('画布状态已恢复');
  }
}

// 延后加载，确保 canvas 完成布局并有正确尺寸
function ensureCanvasReady() {
  // 强制多次 resize 确保 canvas 尺寸正确
  renderer.resize();
  
  // 延后加载状态，确保所有布局都完成
  setTimeout(() => {
    renderer.resize(); // 再次确保尺寸正确
    loadSavedCanvas();
  }, 100);
}

requestAnimationFrame(ensureCanvasReady);

function onArrive(target, pulse) {
  const ctxNow = audio.audioContext ? audio.audioContext.currentTime : 0;
  const secondsFromNow = 0; // 已经到达，当前立即触发，但会做量化偏移
  const choose = currentQuantize.endsWith('T') ? [currentQuantize] : [currentQuantize, currentQuantize + 'T'];
  const offset = transport.quantizeTimeToNearestOf(secondsFromNow, choose);
  const when = ctxNow + offset;
  if (!target.active) return;
  // 新逻辑：由来源的行星（乐器）发声；目标仅提供音高/鼓型
  const fromNode = graph.nodes.get(pulse.from);
  if (!fromNode || !fromNode.active) return;
  if (fromNode.kind === 'planet') {
    // 目标是音符（月球）或鼓型
    if (target.kind === 'moon') {
      if (target.voice) {
        // 鼓机由来源行星触发（保持原鼓型）
        const deltaX = target.x - fromNode.x;
        const panPosition = calculatePanPosition(deltaX, 'drum');
        audio.playDrum(target.voice, when, panPosition);
      } else {
        // 音高由目标月球的 degreeIndex 决定，音色用来源行星的类别
        const degree = target.degreeIndex ?? 0;
        // 计算声像：基于目标相对于来源的水平位置
        const deltaX = target.x - fromNode.x;
        const panPosition = calculatePanPosition(deltaX, fromNode.category);
        audio.playTonal(fromNode.category, degree, when, panPosition, fromNode.volume, fromNode.muted);
      }
      return;
    }
    // 目标为行星：不直接发声，保留为拓展（如和声/调制）
    return;
  }
}

function onBeat() {
  // 星球按节拍向引力范围内的行星发射粒子（恒定速度）
  const sPerBar = transport.secondsPerBar(4);
  graph.updateGravityLinks(sPerBar, 1280);
  for (const node of graph.nodes.values()) {
    if (!node.active || node.kind !== 'planet') continue;
    for (const toId of node.edges) graph.spawnPulse(node.id, toId, 1280);
  }
}

transport.onBeat(onBeat);

function loop() {
  const { dt } = transport.tick();
  graph.step(dt, onArrive);
  renderer.draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// UI wiring
// 由自动初始化逻辑接管

btnPlay.addEventListener('click', () => {
  if (!audio.isInitialized) return; // require gesture init first
  if (transport.isPlaying) {
    transport.stop();
    audio.setMuted(true); // 立即静音
    btnPlay.textContent = '▶';
    document.getElementById('overlay')?.removeAttribute('hidden');
  } else {
    transport.start();
    audio.setMuted(false);
    btnPlay.textContent = '⏸';
    document.getElementById('overlay')?.setAttribute('hidden','');
  }
});

// 标签页可见性：隐藏时暂停并清空脉冲，返回时恢复但不追赶
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    transport.pauseForHide();
    graph.pulses.length = 0;
  } else {
    transport.resumeFromHide();
  }
});

tempoSlider.addEventListener('input', (e) => {
  const bpm = Number(e.target.value);
  transport.setBpm(bpm);
  tempoValue.textContent = `${bpm} BPM`;
});

// 隐藏交互：按 Q 循环量化网格
const quantizeCycle = ['1/16','1/16T','1/32','1/32T','1/8','1/8T'];
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'q') return;
  const idx = quantizeCycle.indexOf(currentQuantize);
  currentQuantize = quantizeCycle[(idx + 1) % quantizeCycle.length];
  showToast(`Quantize: ${currentQuantize}`);
});

// 还原：移除 D/T/G 编辑快捷键

// Zoom controls: +/- 调整缩放
window.addEventListener('keydown', (e) => {
  if (e.key === '+' || e.key === '=') { // = 不带Shift时常见
    renderer.zoomBy(1.1);
    showToast(`Zoom: ${(renderer.zoom * 100).toFixed(0)}%`);
  } else if (e.key === '-' || e.key === '_') {
    renderer.zoomBy(1/1.1);
    showToast(`Zoom: ${(renderer.zoom * 100).toFixed(0)}%`);
  } else if (e.key.toLowerCase() === '0' && (e.ctrlKey || e.metaKey)) {
    renderer.setZoomTo(1);
    showToast(`Zoom: 100%`);
  }
});

function showToast(text) {
  if (!toast) return;
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.hidden = true; }, 900);
}

// canvas interactions
canvas.addEventListener('pointerdown', (e) => renderer.handlePointerDown(e));
canvas.addEventListener('pointermove', (e) => {
  renderer.handlePointerMove(e);
  // 实时更新，引力半径以一拍为单位，确保越界即断连
  const sPerBar = transport.secondsPerBar(4);
  graph.updateGravityLinks(sPerBar, 1280);
});
canvas.addEventListener('pointerup', (e) => {
  renderer.handlePointerUp(e);
  // 拖拽结束后保存状态（位置变化）
  graph.saveState();
});
canvas.addEventListener('dblclick', (e) => renderer.handleDoubleClick(e));

// 自动初始化音频：首次交互/按键/播放键尝试初始化
const autoInit = async () => {
  if (!audio.isInitialized) {
    try { await audio.initialize(); } catch (_) {}
  }
  if (audio.audioContext?.state === 'suspended') {
    try { await audio.audioContext.resume(); } catch (_) {}
  }
  window.removeEventListener('pointerdown', autoInit);
  window.removeEventListener('keydown', autoInit);
};
window.addEventListener('pointerdown', autoInit);
window.addEventListener('keydown', autoInit);

// Drag & Drop from palette to canvas
if (palette && canvasWrap) {
  palette.querySelectorAll('[draggable="true"]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      const payload = JSON.stringify({
        kind: el.dataset.kind,
        category: el.dataset.category,
        voice: el.dataset.voice,
        degreeIndex: el.dataset.degreeIndex ? Number(el.dataset.degreeIndex) : undefined,
      });
      try { e.dataTransfer.setData('text/plain', payload); } catch(_) {}
      try { e.dataTransfer.setData('text', payload); } catch(_) {}
      try { e.dataTransfer.setData('application/json', payload); } catch(_) {}
      // 防止按钮点击触发而不是拖拽
      e.dataTransfer.effectAllowed = 'copy';
    });
    // 点击作为后备：点击条目后在画布单击放置
    el.addEventListener('click', (e) => {
      pendingSpawnPayload = {
        kind: el.dataset.kind,
        category: el.dataset.category,
        voice: el.dataset.voice,
        degreeIndex: el.dataset.degreeIndex ? Number(el.dataset.degreeIndex) : undefined,
      };
    });
  });
  canvasWrap.addEventListener('dragover', (e) => { e.preventDefault(); });
  canvasWrap.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * renderer.dpr / renderer.zoom;
    const y = (e.clientY - rect.top) * renderer.dpr / renderer.zoom;
    try {
      let raw = e.dataTransfer.getData('text/plain');
      if (!raw) raw = e.dataTransfer.getData('text');
      if (!raw) raw = e.dataTransfer.getData('application/json');
      const payload = JSON.parse(raw);
      console.log('Creating new node at:', { x, y, canvasW: canvas.width, canvasH: canvas.height, dpr: renderer.dpr });
      graph.createNode(x, y, payload);
      graph.updateGravityLinks(transport.secondsPerBar(4), 1280);
      renderer.resize(); // 放置后强制测量
    } catch (_) {}
  });
  // 兼容直接在 canvas 上的拖拽
  canvas.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); });
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * renderer.dpr / renderer.zoom;
    const y = (e.clientY - rect.top) * renderer.dpr / renderer.zoom;
    try {
      let raw = e.dataTransfer.getData('text/plain');
      if (!raw) raw = e.dataTransfer.getData('text');
      if (!raw) raw = e.dataTransfer.getData('application/json');
      const payload = JSON.parse(raw);
      graph.createNode(x, y, payload);
      graph.updateGravityLinks(transport.secondsPerBar(4), 1280);
      renderer.resize();
    } catch (_) {}
  });
}

// 点击放置机制：若有待放置 payload，在 canvas 单击空白处创建节点
canvas.addEventListener('click', (e) => {
  if (!pendingSpawnPayload) return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * renderer.dpr / renderer.zoom;
  const y = (e.clientY - rect.top) * renderer.dpr / renderer.zoom;
  const hit = renderer.nodeAt(x, y);
  if (hit) return; // 点到已有节点，不创建
  graph.createNode(x, y, pendingSpawnPayload);
  graph.updateGravityLinks(transport.secondsPerBar(4), 1280);
  renderer.resize();
  pendingSpawnPayload = null;
});

// 删除功能：Delete/Backspace 删除选中节点
window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    const id = renderer.selectedNodeId;
    if (!id) return;
    graph.removeNode(id);
    renderer.selectedNodeId = null;
    return;
  }
  
  // Ctrl/Cmd + N: 清空画布
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
    e.preventDefault();
    if (confirm('确定要清空画布吗？这将删除所有节点。')) {
      graph.nodes.clear();
      graph.pulses.length = 0;
      graph.nextId = 1;
      renderer.selectedNodeId = null;
      graph.saveState(true); // 清空画布后立即保存
      showToast('画布已清空');
    }
    return;
  }
  
  // Ctrl/Cmd + S: 手动保存（虽然已经自动保存，但给用户一个确认）
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    graph.saveState(true); // 立即保存
    showToast('画布状态已保存');
    return;
  }
});


