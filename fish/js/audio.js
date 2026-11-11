/* ============================================================
   NEON TIDE — tiny WebAudio synth
   No external assets. Everything is generated on demand.
   ============================================================ */
(() => {
  'use strict';

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.ready = false;
      this._reelAt = 0;
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.3;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.makeNoise();
        this.ready = true;
        this.startAmbience();
      } catch (err) {
        this.ctx = null;
      }
    }

    makeNoise() {
      const len = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 2.6;
      }
      return buffer;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.3, this.ctx.currentTime, 0.08);
      }
    }

    startAmbience() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const bed = ctx.createGain();
      bed.gain.value = 0.16;
      bed.connect(this.master);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.7;
      filter.connect(bed);

      [55, 82.5, 110.3].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.16 / (i + 1);
        osc.connect(g);
        g.connect(filter);
        osc.start();
      });

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.055;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'lowpass';
      nFilter.frequency.value = 420;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.035;
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.master);
      noise.start();
    }

    tone(freq, dur, opts = {}) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (opts.delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const type = opts.type || 'sine';
      const peak = opts.gain == null ? 0.14 : opts.gain;
      const end = opts.end == null ? freq : opts.end;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (end !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.min(0.02, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }

    noise(dur, opts = {}) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (opts.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.playbackRate.value = opts.rate || 1;

      const filter = ctx.createBiquadFilter();
      filter.type = opts.filter || 'bandpass';
      filter.frequency.setValueAtTime(opts.freq || 800, t0);
      if (opts.to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t0 + dur);
      filter.Q.value = opts.q == null ? 0.8 : opts.q;

      const gain = ctx.createGain();
      const peak = opts.gain == null ? 0.3 : opts.gain;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    }

    cast() {
      this.noise(0.28, { freq: 500, to: 2400, gain: 0.18, q: 1.2 });
      this.tone(240, 0.18, { end: 520, type: 'triangle', gain: 0.05 });
    }

    splash() {
      this.noise(0.45, { filter: 'lowpass', freq: 1200, to: 300, gain: 0.3 });
      this.tone(180, 0.3, { end: 60, type: 'sine', gain: 0.1 });
    }

    bite() {
      this.tone(880, 0.07, { type: 'square', gain: 0.06 });
      this.tone(1320, 0.09, { type: 'square', gain: 0.045, delay: 0.09 });
    }

    strike() {
      this.noise(0.14, { freq: 2000, to: 500, gain: 0.16, q: 0.7 });
      this.tone(420, 0.12, { end: 760, type: 'triangle', gain: 0.07 });
    }

    hook() {
      this.tone(160, 0.18, { end: 90, type: 'sawtooth', gain: 0.07 });
      this.noise(0.22, { freq: 700, to: 240, gain: 0.16 });
    }

    reelTick() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this._reelAt < 0.085) return;
      this._reelAt = now;
      this.tone(1500 + Math.random() * 300, 0.025, { type: 'square', gain: 0.014 });
      this.noise(0.03, { freq: 3200, gain: 0.02, q: 2 });
    }

    catchFish() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.5, { type: 'sine', gain: 0.1, delay: i * 0.085 });
        this.tone(f * 2, 0.22, { type: 'triangle', gain: 0.025, delay: i * 0.085 });
      });
      this.noise(0.6, { freq: 1800, to: 4200, gain: 0.06, q: 2 });
    }

    snap() {
      this.noise(0.3, { freq: 900, to: 120, gain: 0.4, q: 0.5 });
      this.tone(180, 0.5, { end: 38, type: 'sawtooth', gain: 0.09 });
    }

    escape() {
      this.tone(440, 0.25, { end: 140, type: 'triangle', gain: 0.07 });
    }
  }

  window.AudioEngine = AudioEngine;
})();
