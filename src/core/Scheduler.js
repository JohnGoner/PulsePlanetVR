export class Transport {
  constructor({ bpm = 100 } = {}) {
    this.isPlaying = false;
    this.bpm = bpm;
    this._lastTime = 0;
    this._accum = 0;
    this._listeners = new Set(); // beat callbacks
    this.quantize = '1/16';
    this.wasPlayingBeforeHide = false;
  }

  setBpm(bpm) {
    this.bpm = bpm;
  }

  onBeat(cb) { this._listeners.add(cb); return () => this._listeners.delete(cb); }

  start() { this.isPlaying = true; this._lastTime = performance.now(); }
  stop() { this.isPlaying = false; }

  tick() {
    const now = performance.now();
    let dtMs = now - this._lastTime;
    this._lastTime = now;
    if (!this.isPlaying) return { dt: dtMs / 1000, beat: false };

    const secondsPerBeat = 60 / this.bpm;
    // 避免后台累积过大导致前台一下子触发太多事件
    if (dtMs > 200) dtMs = 200;
    this._accum += dtMs / 1000;
    let beat = false;
    let safety = 0;
    while (this._accum >= secondsPerBeat && safety++ < 8) {
      this._accum -= secondsPerBeat;
      beat = true;
      for (const cb of this._listeners) cb();
    }
    return { dt: dtMs / 1000, beat };
  }

  secondsPerBeat() { return 60 / this.bpm; }
  secondsPerBar(beatsPerBar = 4) { return this.secondsPerBeat() * beatsPerBar; }
  secondsForDivision(div) {
    const spb = this.secondsPerBeat();
    switch (div) {
      case '1/8': return spb / 2;
      case '1/8T': return (spb / 3);
      case '1/16': return spb / 4;
      case '1/16T': return spb / 6;
      case '1/32': return spb / 8;
      case '1/32T': return spb / 12;
      default: return 0; // off
    }
  }

  quantizeTime(secondsFromNow, div = this.quantize) {
    const grid = this.secondsForDivision(div);
    if (!grid || !isFinite(grid)) return secondsFromNow;
    const beatsFromNow = secondsFromNow / grid;
    const rounded = Math.round(beatsFromNow);
    return rounded * grid;
  }

  // 复合量化：在多个网格上择近
  quantizeTimeToNearestOf(secondsFromNow, divs) {
    let best = secondsFromNow;
    let bestErr = Infinity;
    for (const d of divs) {
      const q = this.quantizeTime(secondsFromNow, d);
      const err = Math.abs(q - secondsFromNow);
      if (err < bestErr) { bestErr = err; best = q; }
    }
    return best;
  }

  // 可见性切换时的暂停/恢复
  pauseForHide() {
    this.wasPlayingBeforeHide = this.isPlaying;
    this.isPlaying = false;
    this._accum = 0;
    this._lastTime = performance.now();
  }

  resumeFromHide() {
    this._lastTime = performance.now();
    this._accum = 0;
    if (this.wasPlayingBeforeHide) this.isPlaying = true;
  }
}


