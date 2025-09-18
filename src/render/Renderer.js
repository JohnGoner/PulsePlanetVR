export class Renderer {
  constructor(canvas, graph, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.graph = graph;
    this.transport = opts.transport;
    this.pulseSpeed = opts.pulseSpeed ?? 320; // px/s
    this.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.zoom = 1;
    this.minZoom = 0.5;
    this.maxZoom = 3;
    this.hoverNodeId = null;
    this.draggingNodeId = null;
    this.selectedNodeId = null;
    this.tempLinkFromId = null; // when shift-dragging
    this.pointer = { x: 0, y: 0 };
    this._bindResize();
    // 立即测量一次，避免首屏为0
    this.resize();
    // 某些环境需要延后再次测量（等待样式生效）
    setTimeout(() => this.resize(), 0);
    window.addEventListener('visibilitychange', () => this.resize());
  }


  _bindResize() {
    const resize = () => this.resize();
    window.addEventListener('resize', resize);
  }

  resize() {
    // 重新计算 DPR，防止设备像素比变化
    this.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    
    const rect = this.canvas.getBoundingClientRect();
    const newW = Math.floor(rect.width * this.dpr);
    const newH = Math.floor(rect.height * this.dpr);
    if (newW && newH && (this.canvas.width !== newW || this.canvas.height !== newH)) {
      this.canvas.width = newW;
      this.canvas.height = newH;
      console.log('Canvas resized:', { newW, newH, dpr: this.dpr, clientW: rect.width, clientH: rect.height });
    }
  }

  nodeAt(x, y) {
    const r = 28; // 放宽命中半径，便于拖拽
    for (const node of this.graph.nodes.values()) {
      const dx = x - node.x;
      const dy = y - node.y;
      if (dx * dx + dy * dy <= r * r) return node.id;
    }
    return null;
  }

  handlePointerDown(e) {
    const { x, y } = this._eventToCanvas(e);
    
    // 检查是否点击了音量面板
    const volumeInteraction = this.handleVolumePanel(x, y);
    if (volumeInteraction) return; // 如果点击了面板，不进行节点拖拽
    
    const id = this.nodeAt(x, y);
    if (id) {
      this.draggingNodeId = id;
      this.selectedNodeId = id;
    }
  }

  handleVolumePanel(x, y) {
    for (const node of this.graph.nodes.values()) {
      if (node.kind === 'planet' && node.showVolumePanel) {
        const panelW = 120 * this.dpr;
        const panelH = 32 * this.dpr;
        const panelX = node.x - panelW / 2;
        const panelY = node.y - 50 * this.dpr;
        
        // 检查是否在面板范围内
        if (x >= panelX && x <= panelX + panelW && y >= panelY && y <= panelY + panelH) {
          // 静音按钮 - 左侧圆形区域
          const muteX = panelX + 16 * this.dpr;
          const muteY = panelY + panelH / 2;
          const muteRadius = 10 * this.dpr;
          const muteDist = Math.hypot(x - muteX, y - muteY);
          
          if (muteDist <= muteRadius) {
            node.muted = !node.muted;
            this.graph.saveState(); // 保存静音状态变化
            return true;
          }
          
          // 音量滑块 - 右侧区域
          const sliderX = panelX + 36 * this.dpr;
          const sliderY = panelY + panelH / 2 - 2 * this.dpr;
          const sliderW = panelW - 52 * this.dpr;
          const sliderH = 16 * this.dpr; // 扩大点击区域
          
          if (x >= sliderX && x <= sliderX + sliderW && y >= sliderY - 6 * this.dpr && y <= sliderY + sliderH) {
            const newVolume = Math.max(0, Math.min(1, (x - sliderX) / sliderW));
            node.volume = newVolume;
            this.draggingVolumeSlider = { nodeId: node.id };
            return true;
          }
          
          return true; // 点击了面板但不是控件，仍然阻止节点拖拽
        }
      }
    }
    return false;
  }

  handleDoubleClick(e) {
    const { x, y } = this._eventToCanvas(e);
    const id = this.nodeAt(x, y);
    if (id) {
      const node = this.graph.nodes.get(id);
      if (node && node.kind === 'planet') {
        // 行星：切换音量面板显示
        node.showVolumePanel = !node.showVolumePanel;
        // 关闭其他行星的音量面板
        for (const [otherId, otherNode] of this.graph.nodes) {
          if (otherId !== id && otherNode.kind === 'planet') {
            otherNode.showVolumePanel = false;
          }
        }
      } else {
        // 月球：切换激活状态
        this.graph.toggleNode(id);
      }
    }
  }

  handlePointerMove(e) {
    const { x, y } = this._eventToCanvas(e);
    this.pointer = { x, y };
    
    // 处理音量滑块拖拽
    if (this.draggingVolumeSlider) {
      const node = this.graph.nodes.get(this.draggingVolumeSlider.nodeId);
      if (node) {
        const panelW = 120 * this.dpr;
        const panelX = node.x - panelW / 2;
        const sliderX = panelX + 36 * this.dpr;
        const sliderW = panelW - 52 * this.dpr;
        const newVolume = Math.max(0, Math.min(1, (x - sliderX) / sliderW));
        node.volume = newVolume;
      }
      return;
    }
    
    if (this.draggingNodeId) {
      const n = this.graph.nodes.get(this.draggingNodeId);
      if (n) { n.x = x; n.y = y; }
    }
  }

  handlePointerUp(e) {
    const { x, y } = this._eventToCanvas(e);
    const id = this.nodeAt(x, y);
    
    // 如果刚才在拖拽音量滑块，保存状态
    if (this.draggingVolumeSlider) {
      this.graph.saveState();
    }
    
    this.draggingNodeId = null;
    this.draggingVolumeSlider = null;
    this.tempLinkFromId = null;
  }

  setZoomTo(z) {
    const clamped = Math.max(this.minZoom, Math.min(this.maxZoom, z));
    this.zoom = clamped;
  }

  zoomBy(factor) {
    this.setZoomTo(this.zoom * factor);
  }

  _eventToCanvas(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * this.dpr;
    const y = (e.clientY - rect.top) * this.dpr;
    return { x: x / this.zoom, y: y / this.zoom };
  }

  draw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.scale(this.zoom, this.zoom);

    // draw links
    ctx.lineWidth = 2 * this.dpr;
    ctx.strokeStyle = 'rgba(120,160,255,0.35)';
    for (const node of this.graph.nodes.values()) {
      for (const toId of node.edges.values()) {
        const to = this.graph.nodes.get(toId);
        if (!to) continue;
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    }

    // temp link
    if (this.tempLinkFromId) {
      const from = this.graph.nodes.get(this.tempLinkFromId);
      if (from) {
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(this.pointer.x, this.pointer.y);
        ctx.setLineDash([6 * this.dpr, 6 * this.dpr]);
        ctx.strokeStyle = 'rgba(180,220,255,0.5)';
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // draw pulses with radial fade (relative to one-beat radius from origin)
    for (const p of this.graph.pulses) {
      const fx = p.fromPos?.x; const fy = p.fromPos?.y; const tx = p.toPos?.x; const ty = p.toPos?.y;
      if (fx == null || fy == null || tx == null || ty == null) continue;
      const x = fx + (tx - fx) * p.t;
      const y = fy + (ty - fy) * p.t;
      let alpha = 0.9;
      if (this.transport) {
        const spb = this.transport.secondsPerBeat();
        const beatRadius = this.pulseSpeed * spb;
        const dr = Math.hypot(x - fx, y - fy);
        const k = Math.max(0, Math.min(1, 1 - dr / Math.max(1, beatRadius)));
        alpha = 0.6 + 0.3 * k; // outer 0.2 -> inner 0.9
      }
      ctx.beginPath();
      ctx.fillStyle = `rgba(255,220,120,${alpha.toFixed(3)})`;
      ctx.arc(x, y, 5 * this.dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    // draw nodes
    for (const node of this.graph.nodes.values()) {
      const isPlanet = node.kind === 'planet';
      const r = (isPlanet ? 22 : 14) * this.dpr;
      ctx.beginPath();
      // color by category/kind
      let fill = '#5a6b8c';
      if (isPlanet) {
        if (!node.active) {
          fill = '#5a6b8c';
        } else {
          const map = { drum: '#c2416c', bass: '#2aa198', lead: '#4cc9f0', pad: '#a78bfa' };
          fill = map[node.category] || '#4cc9f0';
        }
      } else {
        fill = node.active ? '#ffd166' : '#7a8aaa';
      }
      ctx.fillStyle = fill;
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 2 * this.dpr;
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // label
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.font = `${12 * this.dpr}px ui-sans-serif, -apple-system`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const solfege = ['Do','Re','Mi','Fa','So','La','Ti'];
      const label = isPlanet ? node.category : (node.voice || solfege[(node.degreeIndex ?? 0) % solfege.length]);
      ctx.fillText(label, node.x, node.y);

      // selection ring
      if (this.selectedNodeId === node.id) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 3 * this.dpr;
        ctx.arc(node.x, node.y, r + 4 * this.dpr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // auxiliary rings (all dashed) fade outwards
      if (isPlanet && this.transport) {
        const spb = this.transport.secondsPerBeat();
        const beatRadius = this.pulseSpeed * spb; // px, one beat radius
        ctx.save();
        ctx.lineWidth = 1.5 * this.dpr;
        ctx.setLineDash([6 * this.dpr, 6 * this.dpr]);
        const rings = 4;
        for (let i = 1; i <= rings; i++) {
          const rr = beatRadius * (i / rings);
          // 原来是0.35 * Math.pow(0.6, i - 1)，现在改为0.5 * Math.pow(0.75, i - 1)
          // 这样最外圈大约0.5，最内圈0.24，整体更明显
          const alpha = 0.5 * Math.pow(0.75, i - 1);
          ctx.strokeStyle = `rgba(120,160,255,${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(node.x, node.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 音量控制面板（仅行星且已展开）
      if (isPlanet && node.showVolumePanel) {
        this.drawVolumePanel(node, ctx);
      }
    }
    ctx.restore();
  }

  drawVolumePanel(node, ctx) {
    const panelW = 120 * this.dpr;
    const panelH = 32 * this.dpr;
    const panelX = node.x - panelW / 2;
    const panelY = node.y - 50 * this.dpr;
    const cornerRadius = 16 * this.dpr;

    // 背景 - 胶囊形状毛玻璃
    ctx.save();
    this.drawRoundedRect(ctx, panelX, panelY, panelW, panelH, cornerRadius);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fill();
    
    // 边框 - 微妙发光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 0.5 * this.dpr;
    ctx.stroke();
    
    // 内发光
    const gradient = ctx.createLinearGradient(panelX, panelY, panelX, panelY + panelH);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0.01)');
    ctx.fillStyle = gradient;
    ctx.fill();

    // 静音按钮 - 左侧圆形
    const muteRadius = 10 * this.dpr;
    const muteX = panelX + 16 * this.dpr;
    const muteY = panelY + panelH / 2;
    
    ctx.beginPath();
    ctx.arc(muteX, muteY, muteRadius, 0, Math.PI * 2);
    ctx.fillStyle = node.muted 
      ? 'rgba(255, 60, 60, 0.4)' 
      : 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = node.muted 
      ? 'rgba(255, 60, 60, 0.7)' 
      : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1 * this.dpr;
    ctx.stroke();
    
    // 静音图标
    ctx.fillStyle = node.muted 
      ? 'rgba(255, 60, 60, 1)' 
      : 'rgba(255, 255, 255, 0.7)';
    ctx.font = `${7 * this.dpr}px ui-sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.muted ? '✕' : '♪', muteX, muteY);

    // 音量滑块 - 右侧紧凑
    const sliderX = panelX + 36 * this.dpr;
    const sliderY = panelY + panelH / 2 - 2 * this.dpr;
    const sliderW = panelW - 52 * this.dpr;
    const sliderH = 4 * this.dpr;
    const sliderRadius = sliderH / 2;
    
    // 轨道背景
    this.drawRoundedRect(ctx, sliderX, sliderY, sliderW, sliderH, sliderRadius);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    
    // 音量填充 - 渐变
    const fillW = sliderW * node.volume;
    if (fillW > 2) {
      this.drawRoundedRect(ctx, sliderX, sliderY, fillW, sliderH, sliderRadius);
      const fillGradient = ctx.createLinearGradient(sliderX, sliderY, sliderX + fillW, sliderY);
      fillGradient.addColorStop(0, 'rgba(80, 180, 255, 0.8)');
      fillGradient.addColorStop(1, 'rgba(120, 80, 255, 0.8)');
      ctx.fillStyle = fillGradient;
      ctx.fill();
    }
    
    // 滑块手柄 - 小圆点
    const handleX = sliderX + fillW;
    const handleY = sliderY + sliderH / 2;
    const handleRadius = 5 * this.dpr;
    
    // 外发光
    ctx.beginPath();
    ctx.arc(handleX, handleY, handleRadius + 1 * this.dpr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fill();
    
    // 主体
    ctx.beginPath();
    ctx.arc(handleX, handleY, handleRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fill();
    
    // 内发光
    ctx.beginPath();
    ctx.arc(handleX, handleY, handleRadius - 1 * this.dpr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fill();

    // 音量百分比 - 右侧小字
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = `${7 * this.dpr}px ui-sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const volumeText = Math.round(node.volume * 100);
    ctx.fillText(`${volumeText}`, panelX + panelW - 8 * this.dpr, panelY + panelH / 2);

    ctx.restore();
  }

  drawRoundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}


