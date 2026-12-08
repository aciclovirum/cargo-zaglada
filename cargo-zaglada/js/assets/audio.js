(function () {
  window.Quake = window.Quake || {};

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    _noise(duration, filterFreq, gainVal, type = 'lowpass') {
      if (!this.ctx || this.muted) return;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * duration);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    }

    _tone(freqStart, freqEnd, duration, wave = 'sawtooth', gainVal = 0.2) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playWeapon(slot) {
      this.init();
      if (slot === 1) {
        this._noise(0.28, 950, 0.35);
        this._tone(150, 42, 0.22, 'triangle', 0.3);
      } else if (slot === 2) {
        this._noise(0.07, 2200, 0.16, 'bandpass');
        this._tone(340, 120, 0.07, 'square', 0.12);
      } else if (slot === 3) {
        this._noise(0.35, 650, 0.32);
        this._tone(130, 38, 0.32, 'sawtooth', 0.25);
      } else if (slot === 4) {
        this._tone(980, 140, 0.42, 'sawtooth', 0.24);
        this._tone(1450, 320, 0.35, 'sine', 0.18);
      } else if (slot === 5) {
        this._tone(640, 190, 0.11, 'sawtooth', 0.18);
        this._tone(1280, 420, 0.09, 'sine', 0.14);
      }
    }

    playOverheat() {
      this.init();
      this._noise(0.55, 1800, 0.28, 'bandpass');
      this._tone(240, 95, 0.45, 'sawtooth', 0.2);
    }

    playExplosion() {
      this.init();
      this._noise(0.65, 420, 0.5);
      this._tone(95, 24, 0.55, 'sawtooth', 0.35);
    }

    playJump() {
      this.init();
      this._tone(140, 260, 0.16, 'sine', 0.14);
    }

    playJumpPad() {
      this.init();
      this._tone(180, 680, 0.35, 'sawtooth', 0.22);
    }

    playTeleport() {
      this.init();
      this._tone(220, 960, 0.4, 'sine', 0.22);
      this._tone(440, 160, 0.4, 'triangle', 0.18);
    }

    playPickup() {
      this.init();
      this._tone(420, 740, 0.15, 'triangle', 0.18);
    }

    playHitmarker() {
      this.init();
      this._tone(1100, 820, 0.06, 'sine', 0.22);
    }

    playHurt() {
      this.init();
      this._tone(165, 72, 0.25, 'sawtooth', 0.25);
    }
  }

  Quake.AudioEngine = AudioEngine;
})();
