export class AudioEngine {
  constructor() {
    this.audioContext = null;
    this.masterGainNode = null;
    this.isInitialized = false;
    this.currentScaleName = 'major';
    this.rootFrequency = 261.625565; // C4, 确保 Do=C
    this.activeSources = new Set();
    this.isMuted = false;
    // Voice 限制防止削波
    this.maxVoices = { bass: 4, lead: 6, pad: 3 };
    this.activeVoices = { bass: 0, lead: 0, pad: 0 };
    // 混响和延迟节点（延迟创建）
    this.reverbNode = null;
    this.delayNodes = new Map(); // category -> delayNode
    // 乐器预设（可被用户覆盖）
    this.instruments = {
      bass: {
        waveform: 'sawtooth',
        octaveOffset: -3, // C1 区间
        degreeOffset: -2, // -3度 (La)
        duration: 0.32,
        velocity: 0.85,
        envelope: { attack: 0.01, decay: 0.18, sustain: 0.18, release: 0.12 },
        filter: { type: 'lowpass', baseFrequency: 320, randomSpread: 120 },
      },
      lead: {
        waveform: 'sine',
        octaveOffset: 0, // C4 区间
        degreeOffset: 0, // +0度 (Do)
        duration: 0.25,
        velocity: 0.9,
        envelope: { attack: 0.05, decay: 0.12, sustain: 0.25, release: 0.12 },
        filter: { type: 'lowpass', baseFrequency: 1800, randomSpread: 700 },
      },
      pad: {
        waveform: 'sine',
        octaveOffset: 1, // C5 区间
        degreeOffset: 2, // +3度 (Mi)
        duration: 2.5,
        velocity: 0.45,
        envelope: { attack: 0.25, decay: 1, sustain: 0.7, release: 1.8 },
        filter: { type: 'lowpass', baseFrequency: 1200, randomSpread: 300 },
        reverb: { roomSize: 0.8, damping: 0.3, wetLevel: 0.4 },
        delay: { time: 0.15, feedback: 0.25, wetLevel: 0.2 },
      },
    };
    // 采样库：按类别存储 { buffer, rootMidi }
    this.sampleBanks = {
      bass: null,
      lead: null,
      pad: null,
    };
  }

  async initialize() {
    if (this.isInitialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AudioCtx();

    this.masterGainNode = this.audioContext.createGain();
    this.masterGainNode.gain.value = 0.8;
    // 动态压缩器 + 软限幅，防止聚集爆音/削顶
    const compressor = this.audioContext.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, this.audioContext.currentTime);
    compressor.knee.setValueAtTime(30, this.audioContext.currentTime);
    compressor.ratio.setValueAtTime(6, this.audioContext.currentTime);
    compressor.attack.setValueAtTime(0.003, this.audioContext.currentTime);
    compressor.release.setValueAtTime(0.25, this.audioContext.currentTime);
    const limiter = this.audioContext.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-2, this.audioContext.currentTime);
    limiter.knee.setValueAtTime(0, this.audioContext.currentTime);
    limiter.ratio.setValueAtTime(20, this.audioContext.currentTime);
    limiter.attack.setValueAtTime(0.001, this.audioContext.currentTime);
    limiter.release.setValueAtTime(0.1, this.audioContext.currentTime);
    this.masterGainNode.connect(compressor).connect(limiter).connect(this.audioContext.destination);
    // 某些浏览器需要显式 resume
    try {
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
    } catch (_) {}
    this.isInitialized = true;
    // 创建全局混响
    this.createReverb();
  }

  createReverb() {
    if (!this.audioContext) return;
    const ctx = this.audioContext;
    this.reverbNode = ctx.createConvolver();
    // 简单的冲激响应生成
    const length = ctx.sampleRate * 2; // 2秒混响
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2);
        data[i] = (Math.random() * 2 - 1) * decay * 0.3;
      }
    }
    this.reverbNode.buffer = impulse;
  }

  createDelayForCategory(category) {
    if (!this.audioContext || this.delayNodes.has(category)) return;
    const ctx = this.audioContext;
    const delayNode = ctx.createDelay(1.0);
    const feedback = ctx.createGain();
    const wetGain = ctx.createGain();
    const dryGain = ctx.createGain();
    const output = ctx.createGain();

    const inst = this.instruments[category];
    const delayTime = inst?.delay?.time ?? 0.15;
    const feedbackAmount = inst?.delay?.feedback ?? 0.25;
    const wetLevel = inst?.delay?.wetLevel ?? 0.2;

    delayNode.delayTime.value = delayTime;
    feedback.gain.value = feedbackAmount;
    wetGain.gain.value = wetLevel;
    dryGain.gain.value = 1 - wetLevel;

    // 连接：input -> delay -> feedback -> delay (循环)
    delayNode.connect(feedback);
    feedback.connect(delayNode);
    delayNode.connect(wetGain);
    wetGain.connect(output);
    dryGain.connect(output);

    this.delayNodes.set(category, { 
      input: dryGain, // dry信号输入
      delayInput: delayNode, // delay信号输入
      output 
    });
  }

  setScale(scaleName) {
    this.currentScaleName = scaleName;
  }

  getScaleSemitoneOffsets() {
    switch (this.currentScaleName) {
      case 'major':
        return [0, 2, 4, 5, 7, 9, 11];
      case 'minor':
        return [0, 2, 3, 5, 7, 8, 10];
      case 'chromatic':
        return Array.from({ length: 13 }, (_, i) => i);
      case 'pentatonicMinor':
      default:
        return [0, 3, 5, 7, 10];
    }
  }

  // degreeIndex: 当前音阶中的索引；octaveOffset: 八度偏移（可选）
  frequencyForDegreeIndex(degreeIndex, octaveOffset = 0) {
    const offsets = this.getScaleSemitoneOffsets();
    const index = ((degreeIndex % offsets.length) + offsets.length) % offsets.length;
    const semitone = offsets[index] + octaveOffset * 12;
    return this.rootFrequency * Math.pow(2, semitone / 12);
  }

  // ---- 配置 API ----
  setInstrumentConfig(category, partialConfig = {}) {
    if (!this.instruments[category]) return;
    const current = this.instruments[category];
    this.instruments[category] = {
      ...current,
      ...partialConfig,
      envelope: { ...(current.envelope || {}), ...(partialConfig.envelope || {}) },
      filter: { ...(current.filter || {}), ...(partialConfig.filter || {}) },
    };
  }

  async loadSampleForCategory(category, url, rootMidi = 60) {
    if (!this.audioContext) await this.initialize();
    const res = await fetch(url);
    const arr = await res.arrayBuffer();
    const buffer = await this.audioContext.decodeAudioData(arr);
    this.sampleBanks[category] = { buffer, rootMidi };
  }

  // 预留：从 AI 文本生成音色（样本或合成参数）
  // example usage:
  // await audio.applyAIPatch('pad', { type: 'sample', sampleUrl: '/samples/pad/root.wav', rootMidi: 60 })
  // await audio.applyAIPatch('lead', { type: 'synth', synthParams: { waveform: 'sawtooth', envelope: {...} } })
  async applyAIPatch(category, { type, sampleUrl, rootMidi, synthParams }) {
    if (type === 'sample' && sampleUrl) {
      await this.loadSampleForCategory(category, sampleUrl, rootMidi ?? 60);
      return;
    }
    if (type === 'synth' && synthParams) {
      this.setInstrumentConfig(category, synthParams);
      return;
    }
  }

  // ---- 音色实现 ----
  playSynthNote({ degreeIndex = 0, octaveOffset = 0, when, duration = 0.25, waveform = 'sine', velocity = 0.9, envelope, filterCfg, category = 'lead', panPosition = 0 }) {
    if (!this.isInitialized || !this.audioContext || this.isMuted) return;
    // Voice限制检查
    if (this.activeVoices[category] >= this.maxVoices[category]) return;
    this.activeVoices[category]++;

    const ctx = this.audioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const panner = ctx.createStereoPanner();

    osc.type = waveform;
    osc.frequency.value = this.frequencyForDegreeIndex(degreeIndex, octaveOffset);

    const now = when ?? ctx.currentTime;
    const atk = Math.max(0.001, envelope?.attack ?? 0.005);
    const dcy = Math.max(0.01, envelope?.decay ?? Math.max(0.05, duration * 0.6));
    const sus = Math.max(0, Math.min(1, envelope?.sustain ?? 0.2)) * velocity;
    const rel = Math.max(0.01, envelope?.release ?? Math.max(0.05, duration * 0.4));

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(velocity, now + atk);
    gain.gain.exponentialRampToValueAtTime(sus, now + atk + dcy);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + atk + dcy + rel);

    filter.type = (filterCfg?.type || 'lowpass');
    const baseFreq = filterCfg?.baseFrequency ?? 1400;
    const spread = filterCfg?.randomSpread ?? 1200;
    filter.frequency.value = Math.max(50, baseFreq + (Math.random() * 2 - 1) * spread);

    // 立体声声像
    panner.pan.value = Math.max(-1, Math.min(1, panPosition));

    // 音频路由：osc -> gain -> filter -> panner -> effects -> master
    osc.connect(gain);
    gain.connect(filter);
    filter.connect(panner);

    // 应用混响和延迟（仅pad）
    const inst = this.instruments[category];
    if (category === 'pad' && (inst?.reverb || inst?.delay)) {
      this.createDelayForCategory(category);
      const delayChain = this.delayNodes.get(category);
      if (delayChain && this.reverbNode) {
        const reverbGain = ctx.createGain();
        const wetLevel = inst.reverb?.wetLevel ?? 0.4;
        reverbGain.gain.value = wetLevel;
        
        panner.connect(delayChain.input); // dry信号
        panner.connect(delayChain.delayInput); // delay信号
        panner.connect(reverbGain); // reverb信号
        reverbGain.connect(this.reverbNode);
        
        delayChain.output.connect(this.masterGainNode);
        this.reverbNode.connect(this.masterGainNode);
      } else {
        panner.connect(this.masterGainNode);
      }
    } else {
      panner.connect(this.masterGainNode);
    }

    osc.start(now);
    const stopAt = now + atk + dcy + rel + 0.05;
    osc.stop(stopAt);
    const entry = { osc, gain, category };
    this.activeSources.add(entry);
    osc.onended = () => { 
      this.activeSources.delete(entry); 
      this.activeVoices[category]--;
    };
  }

  playSampleNote({ category, degreeIndex = 0, octaveOffset = 0, when, duration = 0.4, velocity = 0.9, envelope, panPosition = 0 }) {
    if (!this.isInitialized || !this.audioContext || this.isMuted) return;
    const bank = this.sampleBanks[category];
    if (!bank?.buffer) return; // 无采样则忽略，由上层回落到合成器
    // Voice限制检查
    if (this.activeVoices[category] >= this.maxVoices[category]) return;
    this.activeVoices[category]++;

    const ctx = this.audioContext;
    const src = ctx.createBufferSource();
    src.buffer = bank.buffer;
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();

    const now = when ?? ctx.currentTime;
    const atk = Math.max(0.001, envelope?.attack ?? 0.003);
    const dcy = Math.max(0.01, envelope?.decay ?? Math.max(0.05, duration * 0.5));
    const sus = Math.max(0, Math.min(1, envelope?.sustain ?? 0.4)) * velocity;
    const rel = Math.max(0.01, envelope?.release ?? Math.max(0.08, duration * 0.5));

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(velocity, now + atk);
    gain.gain.exponentialRampToValueAtTime(sus, now + atk + dcy);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + atk + dcy + rel);

    // 计算移调速率
    const targetFreq = this.frequencyForDegreeIndex(degreeIndex, octaveOffset);
    const rootFreq = 440 * Math.pow(2, (bank.rootMidi - 69) / 12);
    const rate = Math.max(0.25, Math.min(4, targetFreq / rootFreq));
    src.playbackRate.value = rate;

    // 立体声声像
    panner.pan.value = Math.max(-1, Math.min(1, panPosition));

    src.connect(gain).connect(panner).connect(this.masterGainNode);
    src.start(now);
    const stopAt = now + atk + dcy + rel + 0.1;
    try { src.stop(stopAt); } catch (_) {}
    const entry = { src, gain, category };
    this.activeSources.add(entry);
    src.onended = () => { 
      this.activeSources.delete(entry); 
      this.activeVoices[category]--;
    };
  }

  playNoteAtTime({ degreeIndex = 0, octaveOffset = 0, when, duration = 0.25, type = 'sine', velocity = 0.9 }) {
    if (!this.isInitialized || !this.audioContext || this.isMuted) return;
    const ctx = this.audioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.value = this.frequencyForDegreeIndex(degreeIndex, octaveOffset);

    // Simple percussive envelope
    const now = when ?? ctx.currentTime;
    const attack = 0.005;
    const decay = Math.max(0.05, duration * 0.6);
    const sustainLevel = 0.2 * velocity;
    const release = Math.max(0.05, duration * 0.4);

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(velocity, now + attack);
    gain.gain.exponentialRampToValueAtTime(sustainLevel, now + attack + decay);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay + release);

    filter.type = 'lowpass';
    filter.frequency.value = 1400 + Math.random() * 1200;

    osc.connect(gain);
    gain.connect(filter);
    filter.connect(this.masterGainNode);

    osc.start(now);
    const stopAt = now + attack + decay + release + 0.05;
    osc.stop(stopAt);
    const entry = { osc, gain };
    this.activeSources.add(entry);
    osc.onended = () => { this.activeSources.delete(entry); };
  }

  // Simple drum synths
  playDrum(voice, when, panPosition = 0) {
    if (!this.isInitialized || !this.audioContext || this.isMuted) return;
    const ctx = this.audioContext;
    const t0 = when ?? ctx.currentTime;
    if (voice === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, t0);
      osc.frequency.exponentialRampToValueAtTime(40, t0 + 0.15);
      gain.gain.setValueAtTime(1, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      panner.pan.value = Math.max(-1, Math.min(1, panPosition));
      osc.connect(gain).connect(panner).connect(this.masterGainNode);
      osc.start(t0);
      const stopAt = t0 + 0.3;
      osc.stop(stopAt);
      const entry = { osc, gain };
      this.activeSources.add(entry);
      osc.onended = () => { this.activeSources.delete(entry); };
    } else if (voice === 'snare') {
      // noise + bandpass
      const bufferSize = 2 * ctx.sampleRate * 0.2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800;
      const gain = ctx.createGain(); gain.gain.setValueAtTime(0.8, t0); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, panPosition));
      noise.connect(bp).connect(gain).connect(panner).connect(this.masterGainNode);
      noise.start(t0); const stopAt = t0 + 0.2; noise.stop(stopAt);
      const entry = { src: noise, gain };
      this.activeSources.add(entry);
      noise.onended = () => { this.activeSources.delete(entry); };
    } else if (voice === 'hat') {
      const bufferSize = 2 * ctx.sampleRate * 0.08;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.6;
      const noise = ctx.createBufferSource(); noise.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
      const gain = ctx.createGain(); gain.gain.setValueAtTime(0.5, t0); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
      const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, panPosition));
      noise.connect(hp).connect(gain).connect(panner).connect(this.masterGainNode);
      noise.start(t0); const stopAt = t0 + 0.1; noise.stop(stopAt);
      const entry = { src: noise, gain };
      this.activeSources.add(entry);
      noise.onended = () => { this.activeSources.delete(entry); };
    }
  }

  playTonal(category, degreeIndex, when, panPosition = 0, nodeVolume = 1.0, nodeMuted = false) {
    if (nodeMuted) return; // 静音则不发声
    const inst = this.instruments[category] || this.instruments.lead;
    const hasSample = !!this.sampleBanks[category]?.buffer;
    // 应用乐器的音程偏移：目标音高 + 乐器固定偏移
    const finalDegreeIndex = (degreeIndex + (inst.degreeOffset ?? 0)) % 7;
    const adjustedVelocity = (inst.velocity ?? 0.8) * nodeVolume;
    if (hasSample) {
      this.playSampleNote({
        category,
        degreeIndex: finalDegreeIndex,
        octaveOffset: inst.octaveOffset ?? 0,
        when,
        duration: inst.duration ?? 0.3,
        velocity: adjustedVelocity,
        envelope: inst.envelope,
        panPosition,
      });
      return;
    }
    // fallback: 合成器
    this.playSynthNote({
      degreeIndex: finalDegreeIndex,
      octaveOffset: inst.octaveOffset ?? 0,
      when,
      duration: inst.duration ?? 0.3,
      waveform: inst.waveform || 'sine',
      velocity: adjustedVelocity,
      envelope: inst.envelope,
      filterCfg: inst.filter,
      category,
      panPosition,
    });
  }

  stopAll() {
    for (const entry of Array.from(this.activeSources)) {
      try {
        if (entry.osc) entry.osc.stop();
        if (entry.src) entry.src.stop();
      } catch (_) {}
      this.activeSources.delete(entry);
    }
  }

  setMuted(muted) {
    this.isMuted = muted;
    this.stopAll();
  }
}


