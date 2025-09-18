export class NodeGraph {
  constructor() {
    this.nodes = new Map(); // id -> Node
    this.pulses = []; // traveling pulses: { from, to, t, duration, speedPxPerSec, distancePx, fromPos, toPos }
    this.nextId = 1;
    this.gravityDistance = 300; // 初始，运行时由节拍与速度更新
    this._saveTimeout = null; // 防抖保存
    this._lastSaveTime = 0; // 上次保存时间
  }

  // 保存画布状态到 localStorage（防抖版本）
  saveState(immediate = false) {
    if (immediate) {
      this._doSave();
      return;
    }

    // 防抖：300ms 内的多次保存请求合并为一次
    clearTimeout(this._saveTimeout);
    this._saveTimeout = setTimeout(() => {
      this._doSave();
    }, 300);
  }

  _doSave() {
    try {
      // 限制保存频率：最多每秒保存一次
      const now = Date.now();
      if (now - this._lastSaveTime < 1000) {
        return;
      }
      this._lastSaveTime = now;

      const state = {
        nodes: Array.from(this.nodes.entries()).map(([id, node]) => [id, {
          ...node,
          edges: Array.from(node.edges), // Set -> Array
          showVolumePanel: undefined // 不保存 UI 状态
        }]),
        nextId: this.nextId,
        timestamp: now
      };
      
      const stateJson = JSON.stringify(state);
      
      // 检查存储大小（localStorage 通常限制 5-10MB）
      if (stateJson.length > 1024 * 1024) { // 1MB 警告
        console.warn('画布状态数据较大，可能影响性能');
      }
      
      localStorage.setItem('nodebeat_canvas_state', stateJson);
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        console.error('存储空间不足，无法保存画布状态');
        // 可以在这里实现清理旧数据的逻辑
      } else {
        console.warn('无法保存画布状态:', error);
      }
    }
  }

  // 从 localStorage 加载画布状态
  loadState() {
    try {
      const saved = localStorage.getItem('nodebeat_canvas_state');
      if (!saved) return false;
      
      const state = JSON.parse(saved);
      if (!state || !Array.isArray(state.nodes)) {
        console.warn('保存的状态格式无效');
        return false;
      }
      
      // 清空当前状态
      this.nodes.clear();
      this.pulses.length = 0;
      
      // 恢复节点，添加数据验证
      let loadedCount = 0;
      for (const [id, nodeData] of state.nodes) {
        // 验证必要字段
        if (!nodeData || typeof nodeData.x !== 'number' || typeof nodeData.y !== 'number') {
          console.warn('跳过无效节点数据:', id);
          continue;
        }
        
        const node = {
          id: String(id), // 确保 id 是字符串
          x: nodeData.x,
          y: nodeData.y,
          active: nodeData.active ?? true,
          kind: nodeData.kind ?? 'planet',
          category: nodeData.category ?? 'lead',
          voice: nodeData.voice,
          degreeIndex: nodeData.degreeIndex ?? 0,
          edges: new Set(Array.isArray(nodeData.edges) ? nodeData.edges : []),
          volume: typeof nodeData.volume === 'number' ? Math.max(0, Math.min(1, nodeData.volume)) : 1.0,
          muted: nodeData.muted ?? false,
          showVolumePanel: false, // UI状态不保存
        };
        this.nodes.set(String(id), node);
        loadedCount++;
      }
      
      // 恢复 nextId，确保不会重复
      if (typeof state.nextId === 'number' && state.nextId > this.nextId) {
        this.nextId = state.nextId;
      } else {
        // 如果 nextId 无效，计算一个安全值
        const maxId = Math.max(0, ...Array.from(this.nodes.keys()).map(id => parseInt(id, 10) || 0));
        this.nextId = maxId + 1;
      }
      
      console.log(`成功加载 ${loadedCount} 个节点`);
      return loadedCount > 0;
    } catch (error) {
      console.warn('无法加载画布状态:', error);
      // 如果数据损坏，尝试清除它
      try {
        localStorage.removeItem('nodebeat_canvas_state');
        console.log('已清除损坏的保存数据');
      } catch (e) {
        console.warn('无法清除损坏的数据:', e);
      }
      return false;
    }
  }

  // 清除保存的状态
  clearSavedState() {
    try {
      localStorage.removeItem('nodebeat_canvas_state');
    } catch (error) {
      console.warn('无法清除保存的状态:', error);
    }
  }

  createNode(x, y, payload = {}) {
    const id = String(this.nextId++);
    const node = {
      id,
      x,
      y,
      active: true,
      // kind: 'planet' | 'moon'
      kind: payload.kind ?? 'planet',
      // category for planet: 'drum' | 'bass' | 'lead' | 'pad'
      category: payload.category ?? 'lead',
      // voice for moon: 'kick' | 'snare' | 'hat' or tonal degree
      voice: payload.voice,
      degreeIndex: payload.degreeIndex ?? 0,
      edges: new Set(),
      // 音量控制（仅行星有效）
      volume: payload.volume ?? 1.0, // 0.0 - 1.0
      muted: payload.muted ?? false,
      showVolumePanel: false, // UI状态
    };
    this.nodes.set(id, node);
    this.saveState(); // 自动保存
    return node;
  }

  removeNode(id) {
    this.nodes.delete(id);
    for (const n of this.nodes.values()) n.edges.delete(id);
    this.pulses = this.pulses.filter(p => p.to !== id && p.from !== id);
    this.saveState(); // 自动保存
  }

  toggleNode(id) {
    const n = this.nodes.get(id);
    if (n) {
      n.active = !n.active;
      this.saveState(); // 自动保存
    }
  }

  connect(fromId, toId) {
    if (fromId === toId) return;
    const from = this.nodes.get(fromId);
    const to = this.nodes.get(toId);
    if (!from || !to) return;
    from.edges.add(toId);
  }

  disconnect(fromId, toId) {
    const from = this.nodes.get(fromId);
    if (!from) return;
    from.edges.delete(toId);
  }

  spawnPulse(fromId, toId, speedPxPerSec = 300) {
    const from = this.nodes.get(fromId);
    const to = this.nodes.get(toId);
    if (!from || !to) return;
    const fromPos = { x: from.x, y: from.y };
    const toPos = { x: to.x, y: to.y };
    const dx = toPos.x - fromPos.x; const dy = toPos.y - fromPos.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const duration = dist / speedPxPerSec;
    this.pulses.push({ from: fromId, to: toId, t: 0, duration, speedPxPerSec, distancePx: dist, fromPos, toPos });
  }

  step(dt, onArrive) {
    // advance pulses
    for (const p of this.pulses) p.t += dt / p.duration;
    const arrived = this.pulses.filter(p => p.t >= 1);
    this.pulses = this.pulses.filter(p => p.t < 1);
    for (const p of arrived) {
      const target = this.nodes.get(p.to);
      if (target && typeof onArrive === 'function') onArrive(target, p);
      // chain
      if (target) {
        for (const nid of target.edges) {
          this.spawnPulse(target.id, nid, p.speedPxPerSec);
        }
      }
    }
  }

  // 自动根据距离建立/断开引力连线：星球 -> 行星
  updateGravityLinks(secondsPerBar, speedPxPerSec) {
    const planets = [];
    const moons = [];
    for (const n of this.nodes.values()) {
      if (n.kind === 'planet') planets.push(n); else if (n.kind === 'moon') moons.push(n);
    }
    // 每次全量重建：先清空所有边，确保越界立即断开
    for (const n of this.nodes.values()) n.edges.clear();
    // 兼容未传参场景：默认使用 1 拍作为半径，速度取 320
    const sPerBeat = (typeof secondsPerBar === 'number' && secondsPerBar > 0)
      ? secondsPerBar / 4
      : 0.5; // 默认 120BPM -> 0.5s/beat
    const speed = (typeof speedPxPerSec === 'number' && speedPxPerSec > 0) ? speedPxPerSec : 1280;
    const maxDist = Math.max(1, speed * sPerBeat);
    const maxD2 = maxDist * maxDist;
    for (const p of planets) {
      for (const m of moons) {
        const dx = p.x - m.x; const dy = p.y - m.y; const d2 = dx*dx + dy*dy;
        // 当行星越界（距离大于允许半径）时，不添加连线，保证越界即断开
        if (d2 <= maxD2) p.edges.add(m.id);
      }
    }
  }
}


