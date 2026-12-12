(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // ZAAWANSOWANY SILNIK AUDIO 3D (WebAudio + HRTF Panner + Dynamiczna Muzyka + Ambient)
  // =========================================================
  class ProAudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.ambientGain = null;
      this.noiseBuf = null;

      const sfxSaved = parseFloat(localStorage.getItem('cargo_sfx_vol'));
      const musSaved = parseFloat(localStorage.getItem('cargo_music_vol'));
      this.sfxVol = Number.isFinite(sfxSaved) ? THREE.MathUtils.clamp(sfxSaved, 0, 1) : 0.78;
      this.musicVol = Number.isFinite(musSaved) ? THREE.MathUtils.clamp(musSaved, 0, 1) : 0.42;

      this.combatIntensity = 0; // 0 = spokój, 1 = walka, 2 = krytyczne HP / Quad
      this.stepIdx = 0;
      this.nextNoteTime = 0;
      this.musicTimer = null;
      this.ambientNodes = [];
      this.currentAmbientMap = null;
      this.metroRumbleTimer = 0;
      this.forestBirdTimer = 0;
    }

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();

        // Kompresor dynamiki chroni przed przesterem przy wielu wybuchach
        this.master = this.ctx.createDynamicsCompressor();
        this.master.threshold.value = -14;
        this.master.knee.value = 18;
        this.master.ratio.value = 6;
        this.master.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol;
        this.sfxGain.connect(this.master);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = this.sfxVol * 0.45;
        this.ambientGain.connect(this.master);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVol;
        this.musicGain.connect(this.master);

        // Współdzielony bufor białego szumu (eksplozje, strzelba, wiatr, szkło)
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        this.nextNoteTime = this.ctx.currentTime + 0.1;
        this._startMusicLoop();
        if (this.currentAmbientMap) this.setAmbient(this.currentAmbientMap);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setSfxVolume(v) {
      const val = THREE.MathUtils.clamp(parseFloat(v), 0, 1);
      if (!Number.isFinite(val)) return;
      this.sfxVol = val;
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.03);
      if (this.ambientGain) this.ambientGain.gain.setTargetAtTime(val * 0.45, this.ctx.currentTime, 0.05);
      try { localStorage.setItem('cargo_sfx_vol', val.toFixed(2)); } catch (e) {}
    }

    setMusicVolume(v) {
      const val = THREE.MathUtils.clamp(parseFloat(v), 0, 1);
      if (!Number.isFinite(val)) return;
      this.musicVol = val;
      if (this.musicGain) this.musicGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.04);
      try { localStorage.setItem('cargo_music_vol', val.toFixed(2)); } catch (e) {}
    }

    setCombatIntensity(level) {
      this.combatIntensity = THREE.MathUtils.clamp(level, 0, 2);
    }

    updateListener(camera, dt) {
      if (!this.ctx || !camera) return;
      const listener = this.ctx.listener;
      const pos = camera.position;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

      if (listener.positionX) {
        const t = this.ctx.currentTime;
        listener.positionX.setValueAtTime(pos.x, t);
        listener.positionY.setValueAtTime(pos.y, t);
        listener.positionZ.setValueAtTime(pos.z, t);
        listener.forwardX.setValueAtTime(fwd.x, t);
        listener.forwardY.setValueAtTime(fwd.y, t);
        listener.forwardZ.setValueAtTime(fwd.z, t);
        listener.upX.setValueAtTime(up.x, t);
        listener.upY.setValueAtTime(up.y, t);
        listener.upZ.setValueAtTime(up.z, t);
      } else if (listener.setPosition) {
        listener.setPosition(pos.x, pos.y, pos.z);
        listener.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
      }

      // Okresowy odległy pomruk pociągu w tunelach Stacji Metra '96!
      if (this.currentAmbientMap === 'metro' && dt) {
        this.metroRumbleTimer -= dt;
        if (this.metroRumbleTimer <= 0) {
          this.metroRumbleTimer = 14 + Math.random() * 14;
          this._playMetroDistantTrain();
        }
      } else if (this.currentAmbientMap === 'las' && dt) {
        this.forestBirdTimer -= dt;
        if (this.forestBirdTimer <= 0) {
          this.forestBirdTimer = 4.5 + Math.random() * 6.5;
          this._playForestBirdChirp();
        }
      }
    }

    _makeDest(worldPos = null) {
      if (!worldPos || !this.ctx || !this.ctx.createPanner) return this.sfxGain;
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5.0;
      panner.maxDistance = 68.0;
      panner.rolloffFactor = 1.15;
      const t = this.ctx.currentTime;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(worldPos.x, t);
        panner.positionY.setValueAtTime(worldPos.y, t);
        panner.positionZ.setValueAtTime(worldPos.z, t);
      } else if (panner.setPosition) {
        panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
      }
      panner.connect(this.sfxGain);
      return panner;
    }

    // --- DŹWIĘKI OTOCZENIA MAP (AMBIENT SOUNDSCAPES) ---
    setAmbient(mapId) {
      this.currentAmbientMap = mapId;
      for (const n of this.ambientNodes) {
        try { if (n.stop) n.stop(); n.disconnect(); } catch (e) {}
      }
      this.ambientNodes = [];
      if (!this.ctx || !this.noiseBuf) return;

      const t = this.ctx.currentTime;
      if (mapId === 'blokowisko') {
        // Chłodny wieczorny wiatr (filtrowany szum) + buczenie 50Hz przy stacji Trafo (-28, 2, -28)
        const wind = this.ctx.createBufferSource();
        wind.buffer = this.noiseBuf; wind.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass'; filt.frequency.value = 320; filt.Q.value = 2.4;
        const g = this.ctx.createGain(); g.gain.value = 0.14;
        wind.connect(filt); filt.connect(g); g.connect(this.ambientGain);
        wind.start(t);

        const trafoOsc = this.ctx.createOscillator();
        trafoOsc.type = 'sawtooth'; trafoOsc.frequency.value = 50;
        const trafoF = this.ctx.createBiquadFilter();
        trafoF.type = 'lowpass'; trafoF.frequency.value = 140;
        const trafoG = this.ctx.createGain(); trafoG.gain.value = 0.22;
        const trafoPan = this._makeDest(new THREE.Vector3(-28, 2.2, -28));
        trafoOsc.connect(trafoF); trafoF.connect(trafoG); trafoG.connect(trafoPan);
        trafoOsc.start(t);
        this.ambientNodes.push(wind, filt, g, trafoOsc, trafoF, trafoG, trafoPan);
      } else if (mapId === 'twierdza') {
        // Dudnienie i bulgotanie lawy na środku areny (0, -1, 0)
        const lava = this.ctx.createBufferSource();
        lava.buffer = this.noiseBuf; lava.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass'; filt.frequency.value = 175;
        const g = this.ctx.createGain(); g.gain.value = 0.42;
        const pan = this._makeDest(new THREE.Vector3(0, -1, 0));
        lava.connect(filt); filt.connect(g); g.connect(pan);
        lava.start(t);
        this.ambientNodes.push(lava, filt, g, pan);
      } else if (mapId === 'metro') {
        // Podziemny pogłos stacji metra + buczenie jarzeniówek 100Hz
        const drone = this.ctx.createBufferSource();
        drone.buffer = this.noiseBuf; drone.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass'; filt.frequency.value = 115;
        const g = this.ctx.createGain(); g.gain.value = 0.22;
        drone.connect(filt); filt.connect(g); g.connect(this.ambientGain);
        drone.start(t);

        const hum = this.ctx.createOscillator();
        hum.type = 'triangle'; hum.frequency.value = 100;
        const hg = this.ctx.createGain(); hg.gain.value = 0.04;
        hum.connect(hg); hg.connect(this.ambientGain);
        hum.start(t);
        this.ambientNodes.push(drone, filt, g, hum, hg);
        this.metroRumbleTimer = 6.0;
      } else if (mapId === 'las') {
        // Prastary Las: szum wiatru w koronach drzew + przestrzenny 3D szum wodospadu (22, 2, -54) + 3D trzask ogniska (-18, 1, 18)!
        const breeze = this.ctx.createBufferSource();
        breeze.buffer = this.noiseBuf; breeze.loop = true;
        const bFilt = this.ctx.createBiquadFilter();
        bFilt.type = 'bandpass'; bFilt.frequency.value = 440; bFilt.Q.value = 1.6;
        const bGain = this.ctx.createGain(); bGain.gain.value = 0.12;
        breeze.connect(bFilt); bFilt.connect(bGain); bGain.connect(this.ambientGain);
        breeze.start(t);

        const wf = this.ctx.createBufferSource();
        wf.buffer = this.noiseBuf; wf.loop = true;
        const wfFilt = this.ctx.createBiquadFilter();
        wfFilt.type = 'lowpass'; wfFilt.frequency.value = 720;
        const wfGain = this.ctx.createGain(); wfGain.gain.value = 0.45;
        const wfPan = this._makeDest(new THREE.Vector3(22, 2.0, -54));
        wf.connect(wfFilt); wfFilt.connect(wfGain); wfGain.connect(wfPan);
        wf.start(t);

        const camp = this.ctx.createBufferSource();
        camp.buffer = this.noiseBuf; camp.loop = true;
        const cFilt = this.ctx.createBiquadFilter();
        cFilt.type = 'bandpass'; cFilt.frequency.value = 1350; cFilt.Q.value = 2.8;
        const cGain = this.ctx.createGain(); cGain.gain.value = 0.16;
        const cPan = this._makeDest(new THREE.Vector3(-18, 1.0, 18));
        camp.connect(cFilt); cFilt.connect(cGain); cGain.connect(cPan);
        camp.start(t);

        this.ambientNodes.push(breeze, bFilt, bGain, wf, wfFilt, wfGain, wfPan, camp, cFilt, cGain, cPan);
        this.forestBirdTimer = 2.5;
      } else if (mapId === 'huta') {
        // Huta / Elektrociepłownia: głęboki pomruk turbin 60Hz + daleki szum pieca i pary
        const furn = this.ctx.createBufferSource();
        furn.buffer = this.noiseBuf; furn.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass'; filt.frequency.value = 155;
        const g = this.ctx.createGain(); g.gain.value = 0.28;
        furn.connect(filt); filt.connect(g); g.connect(this.ambientGain);
        furn.start(t);

        const turb = this.ctx.createOscillator();
        turb.type = 'sawtooth'; turb.frequency.value = 60;
        const tf = this.ctx.createBiquadFilter();
        tf.type = 'lowpass'; tf.frequency.value = 145;
        const tg = this.ctx.createGain(); tg.gain.value = 0.08;
        turb.connect(tf); tf.connect(tg); tg.connect(this.ambientGain);
        turb.start(t);
        this.ambientNodes.push(furn, filt, g, turb, tf, tg);
      } else {
        // Kosmos: głęboki rezonans próżni i generatorów stacji
        const osc = this.ctx.createOscillator();
        osc.type = 'sine'; osc.frequency.value = 54;
        const g = this.ctx.createGain(); g.gain.value = 0.12;
        osc.connect(g); g.connect(this.ambientGain);
        osc.start(t);
        this.ambientNodes.push(osc, g);
      }
    }

    _playForestBirdChirp() {
      if (!this.ctx || this.sfxVol <= 0.01) return;
      const t = this.ctx.currentTime;
      const baseF = 1850 + Math.random() * 1400;
      const notes = 2 + Math.floor(Math.random() * 3);
      const pos = new THREE.Vector3((Math.random() - 0.5) * 90, 9 + Math.random() * 8, (Math.random() - 0.5) * 90);
      const dest = this._makeDest(pos);
      for (let i = 0; i < notes; i++) {
        const st = t + i * 0.11;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseF * (0.92 + Math.random() * 0.25), st);
        osc.frequency.exponentialRampToValueAtTime(baseF * (1.28 + Math.random() * 0.25), st + 0.045);
        osc.frequency.exponentialRampToValueAtTime(baseF * 0.85, st + 0.095);
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(0.055 * this.sfxVol, st + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.10);
        osc.connect(g); g.connect(dest);
        osc.start(st); osc.stop(st + 0.11);
      }
    }

    _playMetroDistantTrain() {
      if (!this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.setValueAtTime(85, t);
      filt.frequency.linearRampToValueAtTime(145, t + 2.0);
      filt.frequency.linearRampToValueAtTime(70, t + 4.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 2.0);
      g.gain.exponentialRampToValueAtTime(0.001, t + 4.8);
      src.connect(filt); filt.connect(g); g.connect(this.ambientGain);
      src.start(t); src.stop(t + 5.0);
    }

    // --- DYNAMICZNY INDUSTRIALNY SOUNDTRACK (122 BPM WEBAUDIO SEQUENCER) ---
    _startMusicLoop() {
      if (this.musicTimer) clearInterval(this.musicTimer);
      const stepSec = 60 / 122 / 4; // Szesnastki w 122 BPM (~0.123s)
      const bassNotes = [55.0, 55.0, 58.27, 55.0, 65.41, 55.0, 58.27, 51.91]; // A1 Phrygian industrial riff
      const arpNotes  = [220, 233.08, 261.63, 329.63, 293.66, 233.08, 220, 196];

      this.musicTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.musicVol <= 0.01) return;
        while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
          this._scheduleMusicStep(this.stepIdx, this.nextNoteTime, bassNotes, arpNotes);
          this.nextNoteTime += stepSec;
          this.stepIdx = (this.stepIdx + 1) % 16;
        }
      }, 45);
    }

    _scheduleMusicStep(step, t, bassNotes, arpNotes) {
      const inten = this.combatIntensity;

      // 1. Mroczny podkład basowy (gra zawsze, w walce staje się agresywny i przesterowany!)
      if (step % 2 === 0 && (inten > 0 || step % 8 === 0)) {
        const osc = this.ctx.createOscillator();
        osc.type = inten > 0 ? 'sawtooth' : 'triangle';
        const freq = bassNotes[Math.floor(step / 2) % bassNotes.length];
        osc.frequency.setValueAtTime(freq, t);

        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(inten === 2 ? 780 : (inten === 1 ? 460 : 190), t);
        filt.frequency.exponentialRampToValueAtTime(110, t + 0.22);

        const g = this.ctx.createGain();
        const peak = inten > 0 ? 0.24 : 0.14;
        g.gain.setValueAtTime(peak, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (inten > 0 ? 0.21 : 0.65));

        osc.connect(filt); filt.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + (inten > 0 ? 0.23 : 0.68));
      }

      if (inten < 1) return;

      // 2. Ciężka stopa industrialna (kick) na 0, 4, 8, 12 (+ 14 w trybie krytycznym)
      if (step % 4 === 0 || (inten === 2 && step === 14)) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(135, t);
        osc.frequency.exponentialRampToValueAtTime(34, t + 0.13);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + 0.17);
      }

      // 3. Metaliczny werbel / hi-hat (szum pasmowy)
      if (step === 4 || step === 12 || step % 2 === 1) {
        const isSnare = (step === 4 || step === 12);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = isSnare ? 'bandpass' : 'highpass';
        filt.frequency.value = isSnare ? 1450 : 6800;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(isSnare ? 0.17 : 0.055, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (isSnare ? 0.14 : 0.045));
        src.connect(filt); filt.connect(g); g.connect(this.musicGain);
        src.start(t); src.stop(t + (isSnare ? 0.15 : 0.05));
      }

      // 4. Agresywny syntezator arpeggio przy niskim HP lub Quad Damage (inten === 2)
      if (inten === 2 && step % 2 === 0) {
        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(arpNotes[(step / 2) % arpNotes.length], t);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass'; filt.frequency.value = 1100;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(filt); filt.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + 0.12);
      }
    }

    // --- EFEKTY BOJOWE I PRZESTRZENNE 3D ---
    playShoot(slot, def) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const role = (def && def.role) ? def.role : (slot === 5 ? 'plasma' : slot === 4 ? 'rail' : slot === 3 ? 'rocket' : slot === 2 ? 'shotgun' : 'machinegun');

      if (role === 'shotgun') {
        this._burstNoise(0.24, 950, 'lowpass', 0.45);
        this._tone('triangle', 150, 42, 0.20, 0.40);
      } else if (role === 'rocket') {
        this._burstNoise(0.32, 650, 'bandpass', 0.35);
        this._tone('sawtooth', 180, 52, 0.28, 0.32);
      } else if (role === 'rail') {
        this._tone('sawtooth', 980, 140, 0.36, 0.28);
        this._tone('sine', 1650, 420, 0.26, 0.22);
        this._burstNoise(0.18, 2400, 'highpass', 0.24);
      } else if (role === 'plasma') {
        this._tone('sawtooth', 760, 260, 0.11, 0.18);
        this._tone('sine', 1120, 480, 0.09, 0.12);
      } else {
        this._burstNoise(0.08, 1900, 'bandpass', 0.26);
        this._tone('square', 220, 75, 0.07, 0.20);
      }
    }

    playAltFire(kind) {
      if (!this.ctx) return;
      if (kind === 'grenade') {
        this._tone('triangle', 220, 68, 0.18, 0.36);
        this._burstNoise(0.12, 600, 'lowpass', 0.24);
      } else if (kind === 'double_shotgun') {
        this._burstNoise(0.34, 850, 'lowpass', 0.65);
        this._tone('sawtooth', 135, 34, 0.28, 0.52);
      } else if (kind === 'emp') {
        this._tone('sine', 920, 65, 0.42, 0.42);
        this._tone('sawtooth', 420, 110, 0.32, 0.22);
        this._burstNoise(0.28, 1800, 'bandpass', 0.26);
      } else {
        this._tone('square', 880, 1320, 0.09, 0.18);
      }
    }

    playExplosion(worldPos = null, scale = 1.0) {
      if (!this.ctx) return;
      const dest = this._makeDest(worldPos);
      this._burstNoise(0.55 * scale, 480, 'lowpass', 0.58, dest);
      this._tone('sawtooth', 110, 26, 0.48 * scale, 0.48, dest);
    }

    playGlassBreak(worldPos = null) {
      if (!this.ctx) return;
      const dest = this._makeDest(worldPos);
      this._burstNoise(0.22, 4200, 'highpass', 0.36, dest);
      this._tone('triangle', 2600, 1100, 0.12, 0.18, dest);
      this._tone('sine', 3400, 1750, 0.10, 0.14, dest);
    }

    playCarAlarm(worldPos = null) {
      if (!this.ctx) return;
      const dest = this._makeDest(worldPos);
      this._tone('sawtooth', 460, 420, 0.22, 0.22, dest);
    }

    playDash() {
      if (!this.ctx) return;
      this._burstNoise(0.18, 1400, 'bandpass', 0.28);
      this._tone('sine', 320, 680, 0.14, 0.16);
    }

    play3D(type, worldPos, vol = 0.7) {
      if (!this.ctx || !worldPos) return;
      const dest = this._makeDest(worldPos);
      if (type === 'step_heavy') {
        this._tone('sine', 90, 36, 0.14, 0.34 * vol, dest);
      } else if (type === 'wing') {
        this._burstNoise(0.14, 520, 'bandpass', 0.22 * vol, dest);
      } else if (type === 'fiend') {
        this._tone('sawtooth', 420, 165, 0.24, 0.32 * vol, dest);
      } else if (type === 'roar') {
        this._tone('sawtooth', 180, 62, 0.38, 0.38 * vol, dest);
      } else if (type === 'rail') {
        this._tone('sawtooth', 880, 160, 0.28, 0.26 * vol, dest);
      } else if (type === 'rocket') {
        this._burstNoise(0.24, 700, 'bandpass', 0.32 * vol, dest);
      } else if (type === 'plasma') {
        this._tone('sawtooth', 680, 260, 0.12, 0.22 * vol, dest);
      } else if (type === 'jumppad') {
        this._tone('sine', 220, 660, 0.20, 0.24 * vol, dest);
      } else if (type === 'kill') {
        this._tone('sawtooth', 260, 72, 0.26, 0.30 * vol, dest);
      } else {
        this._burstNoise(0.08, 1600, 'bandpass', 0.24 * vol, dest);
      }
    }

    playHitmarker() { this._tone('triangle', 1420, 960, 0.055, 0.18); }
    playHurt()      { this._tone('sawtooth', 190, 78, 0.16, 0.32); }
    playJump()      { this._tone('sine', 160, 320, 0.11, 0.16); }
    playJumpPad()   { this._tone('sine', 240, 820, 0.26, 0.28); }
    playTeleport()  { this._tone('sine', 420, 1280, 0.32, 0.24); this._tone('triangle', 840, 320, 0.28, 0.16); }
    playPickup()    { this._tone('triangle', 520, 980, 0.14, 0.20); }

    _tone(type, f0, f1, dur, vol = 0.25, dest = null) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(dest || this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _burstNoise(dur, freq, filterType, vol = 0.3, dest = null) {
      if (!this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filt); filt.connect(g); g.connect(dest || this.sfxGain);
      src.start(t); src.stop(t + dur + 0.02);
    }
  }


  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      if (this.canvas) {
        this.canvas.style.filter = '';
      }
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;

      const savedLight = parseFloat(localStorage.getItem('cargo_light_strength'));
      this.lightStrength = Number.isFinite(savedLight) ? THREE.MathUtils.clamp(savedLight, 0.10, 2.00) : 0.85;
      const savedPreload = localStorage.getItem('cargo_preload_effects');
      this.preloadEffects = (savedPreload === null) ? true : (savedPreload === 'true');
      this._warmupRunning = false;
      this._warmedMaps = new Set();
      const savedDiff = localStorage.getItem('cargo_difficulty');
      this.difficulty = (savedDiff === 'easy' || savedDiff === 'nightmare') ? savedDiff : 'normal';
      const savedQual = localStorage.getItem('cargo_quality');
      const isCoarseMobile = Boolean(('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
      this._savedQuality = (savedQual === 'high' || savedQual === 'medium' || savedQual === 'retro')
        ? savedQual
        : (isCoarseMobile ? 'medium' : 'high');
      const savedSens = parseFloat(localStorage.getItem('cargo_sens'));
      this._savedSens = Number.isFinite(savedSens) ? THREE.MathUtils.clamp(savedSens, 0.2, 4.0) : 1.0;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x1f0d09, 0.014);

      this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.1, 360);
      this.scene.add(this.camera);

      // Oświetlenie globalne (wartości bazowe zależne od mapy)
      this.baseHemiIntensity = 0.95;
      this.baseDirIntensity = 0.90;
      this.mapLights = [];
      this.navGrid = null;
      this.navFlow = null;
      this.navFlowTimer = 0;

      this.hemiLight = new THREE.HemisphereLight(0xffcca3, 0x3d2116, this.baseHemiIntensity);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xffcf9e, this.baseDirIntensity);
      this.dirLight.position.set(38, 60, 28);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(2048, 2048);
      this.dirLight.shadow.bias = -0.0005;
      this.dirLight.shadow.normalBias = 0.04;
      this.dirLight.shadow.camera.near = 5;
      this.dirLight.shadow.camera.far = 180;
      const d = 75;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.scene.add(this.dirLight);

      // Mapa odbić środowiskowych (IBL / PMREMGenerator -> scene.environment)
      this.pmremGenerator = null;
      this.envRT = null;
      if (THREE.PMREMGenerator) {
        try {
          this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
          this.pmremGenerator.compileEquirectangularShader();
        } catch (e) {
          this.pmremGenerator = null;
        }
      }

      // Taktyczna latarka pod klawiszem F (THREE.SpotLight przypięty do kamery)
      this.flashlightOn = false;
      this.flashlightTarget = new THREE.Object3D();
      this.flashlightTarget.position.set(0, -0.04, -12);
      this.camera.add(this.flashlightTarget);
      this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 48, Math.PI * 0.22, 0.48, 1.25);
      this.flashlight.position.set(0.14, -0.12, -0.10);
      this.flashlight.target = this.flashlightTarget;
      this.camera.add(this.flashlight);

      // Post-processing HDR (UnrealBloomPass + końcowy ShaderPass: winieta, aberracja, tryb Retro)
      this.composer = null;
      this.bloomPass = null;
      this.postPass = null;
      this.bloomEnabled = true;
      this.currentQuality = this._savedQuality || 'high';
      this.chromaSpike = 0;
      this.hurtVignette = 0;
      this.crosshairSpread = 0;
      this.damageArcs = [];
      this.bloodDecals = [];
      this._bloodTex = null;
      this._initPostProcessing();

      // Atmosfera (żar nad lawą / pył kosmiczny / lekki śnieg na blokowisku)
      this.atmosphere = null;
      this.atmoSprite = this._createGlowSprite();
      this.snowSprite = this._createSnowSprite();

      // Podsystemy
      this.tex = new Quake.TextureFactory();
      this.audio = new ProAudioEngine();

      const _savedMap = localStorage.getItem('cargo_map');
      this.currentMapId = (_savedMap && Quake.CONFIG.MAPS[_savedMap]) ? _savedMap : Quake.CONFIG.DEFAULT_MAP;
      this.skyDome = null;
      this.map = null;

      this.physics = new Quake.PhysicsWorld(null);
      this.particles = new Quake.ParticleSystem(this.scene);
      this.weapons = new Quake.WeaponSystem(this.scene, this.camera, this.physics, this.particles, this.audio);
      this.enemies = new Quake.EnemyManager(this.scene, null, this.physics, this.particles, this.audio);
      this.bots = Quake.BotManager ? new Quake.BotManager(this.scene, null, this.physics, this.particles, this.audio) : null;
      if (this.enemies && this.enemies.setDifficulty) this.enemies.setDifficulty(this.difficulty);
      if (this.bots && this.bots.setDifficulty) this.bots.setDifficulty(this.difficulty);
      this.progression = Quake.ProgressionManager ? new Quake.ProgressionManager(this.audio) : null;
      if (this.progression && this.weapons && this.weapons.applySkin) {
        this.weapons.applySkin(this.progression.options.selectedSkin || 'cnc');
      }
      this.mobile = Quake.MobileControls ? new Quake.MobileControls(this) : null;
      this.skirmishLimit = 15;
      this.perkChoosing = false;
      this.thirdPerson = false;
      this.localAvatarRig = null;
      this.localAvatarColor = null;

      this._loadMap(this.currentMapId);

      this.remotePlayers = new Map();
      this.network = new Quake.NetworkManager({
        onStatus: (txt) => { document.getElementById('net-status').textContent = 'Status sieci: ' + txt; },
        onRosterUpdate: (players, limit, hostMapId) => {
          if (hostMapId && hostMapId !== this.currentMapId) {
            this._loadMap(hostMapId);
            document.getElementById('select-map').value = hostMapId;
            this._updateMapDesc(hostMapId);
            this._respawnPlayer();
            this._pushFeed(`Arena zsynchronizowana z Hostem: ${Quake.CONFIG.MAPS[hostMapId].name}`);
          }
          this._updateScoreboard(players, limit);
        },
        onRemoteState: (msg) => this._onRemoteState(msg),
        onRemoteShoot: (msg) => this._onRemoteShoot(msg),
        onLocalDamaged: (dmg, attackerId) => this._takeDamage(dmg, attackerId, true),
        onBarrelExplode: (idx) => this._detonateBarrel(idx, false),
        onPeerLeave: (peerId) => {
          const rp = this.remotePlayers.get(peerId);
          if (rp) {
            rp.dispose();
            this.remotePlayers.delete(peerId);
          }
        },
        onFeed: (text) => this._pushFeed(text),
        onVictory: (winnerNick, score) => this._showVictory(winnerNick, score),
        onRematch: () => this._handleRematch()
      });

      // Stan gracza i rozgrywki
      this.mode = 'none';
      this.isPlaying = false;
      this.paused = false;
      this.roundOver = false;

      const _savedNick = (localStorage.getItem('cargo_nick') || '').trim();
      const _savedColor = localStorage.getItem('cargo_color');
      const _validColor = Quake.CONFIG.ARMOR_COLORS.some((c) => c.hex === _savedColor) ? _savedColor : Quake.CONFIG.ARMOR_COLORS[0].hex;
      this.profile = {
        nick: _savedNick || 'Ranger',
        color: _validColor
      };

      this.player = {
        pos: new THREE.Vector3(0, 0.1, -28),
        vel: new THREE.Vector3(),
        yaw: 0,
        pitch: 0,
        hp: 100,
        armor: 50,
        score: 0,
        deaths: 0,
        alive: true,
        respawnTimer: 0,
        quadTimer: 0,
        grounded: false,
        walkBob: 0,
        lavaCooldown: 0,
        jumpPadTimer: 0,
        dashCharges: 2,
        dashRegen: 0,
        dashActiveTimer: 0,
        bunnyWindow: 0,
        wasGrounded: false,
        airJumpsLeft: 0,
        crouching: false,
        crouchToggle: false,
        crouchLerp: 0
      };
      this.basePlayerHeight = (Quake.CONFIG && Quake.CONFIG.PLAYER && Quake.CONFIG.PLAYER.HEIGHT) ? Quake.CONFIG.PLAYER.HEIGHT : 1.8;

      this.keys = {};
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.sensitivity = this._savedSens || 1.0;
      this.netSyncTimer = 0;

      this._initUI();
      this._bindEvents();
      this._respawnPlayer();

      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _collectMapLights() {
      this.mapLights = [];
      if (!this.map || !this.map.group) return;
      this.map.group.traverse((obj) => {
        if (obj.isLight) {
          obj.userData.baseIntensity = obj.intensity;
          this.mapLights.push(obj);
        }
      });
    }

    setLightStrength(val) {
      const parsed = parseFloat(val);
      if (!Number.isFinite(parsed)) return;
      this.lightStrength = THREE.MathUtils.clamp(parsed, 0.10, 2.00);

      // Skalowanie świateł globalnych (HemisphereLight + DirectionalLight)
      if (this.hemiLight) {
        this.hemiLight.intensity = this.baseHemiIntensity * this.lightStrength;
      }
      if (this.dirLight) {
        this.dirLight.intensity = this.baseDirIntensity * this.lightStrength;
      }

      // Skalowanie wszystkich świateł punktowych (PointLight) na aktualnej mapie
      for (const light of this.mapLights) {
        const base = typeof light.userData.baseIntensity === 'number' ? light.userData.baseIntensity : 1.0;
        light.intensity = base * this.lightStrength;
      }

      const label = document.getElementById('light-val');
      if (label) {
        label.textContent = Math.round(this.lightStrength * 100) + '%';
      }
      const slider = document.getElementById('input-light');
      if (slider && slider.value !== this.lightStrength.toFixed(2)) {
        slider.value = this.lightStrength.toFixed(2);
      }
      try {
        localStorage.setItem('cargo_light_strength', this.lightStrength.toFixed(2));
      } catch (e) {}
    }

    // =========================================================
    // ZAAWANSOWANA NAWIGACJA AI PRZECIWNIKÓW (FLOW FIELD + PIĘTRA + SKOCZNIE + KOLIZJE)
    // =========================================================
    _buildNavGrid() {
      this.navGrid = null;
      this.navFlow = null;
      this.navFlowTimer = 0;
      if (!this.map || !this.map.colliders) return;

      const mapSize = this.map.mapSize || 160;
      const half = mapSize * 0.5;
      const cell = 2.5;
      const n = Math.ceil(mapSize / cell);
      const colliders = this.map.colliders;
      const walkable = new Uint8Array(n * n);

      for (let gz = 0; gz < n; gz++) {
        for (let gx = 0; gx < n; gx++) {
          const wx = -half + (gx + 0.5) * cell;
          const wz = -half + (gz + 0.5) * cell;
          const blocked = this._isEnemySpotBlocked(wx, 0.0, wz, 0.72, colliders);
          const hasFloor = this._hasGroundNear(wx, 0.0, wz, colliders);
          walkable[gz * n + gx] = (!blocked && hasFloor) ? 1 : 0;
        }
      }

      // Wyznacz wejścia na rampy dla nawigacji wielopoziomowej
      const rampNodes = [];
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.isRamp) continue;
        const cx = (c.minX + c.maxX) * 0.5;
        const cz = (c.minZ + c.maxZ) * 0.5;
        let lowX = cx, lowZ = cz, highX = cx, highZ = cz;
        if (c.rampAxis === 'x') {
          lowX = c.rampDir > 0 ? (c.minX - 1.0) : (c.maxX + 1.0);
          highX = c.rampDir > 0 ? (c.maxX + 1.0) : (c.minX - 1.0);
        } else {
          lowZ = c.rampDir > 0 ? (c.minZ - 1.0) : (c.maxZ + 1.0);
          highZ = c.rampDir > 0 ? (c.maxZ + 1.0) : (c.minZ - 1.0);
        }
        rampNodes.push({
          lowX, lowY: c.minY, lowZ,
          highX, highY: c.maxY, highZ,
          collider: c
        });
      }

      this.navGrid = {
        half, cell, n, walkable, rampNodes,
        dist: new Int16Array(n * n),
        queueX: new Int16Array(n * n),
        queueZ: new Int16Array(n * n)
      };
    }

    _hasGroundNear(px, py, pz, colliders) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (px >= c.minX - 0.1 && px <= c.maxX + 0.1 && pz >= c.minZ - 0.1 && pz <= c.maxZ + 0.1) {
          if (c.isRamp) {
            if (py >= c.minY - 1.2 && py <= c.maxY + 1.2) return true;
          } else if (c.maxY >= py - 1.8 && c.maxY <= py + 0.65) {
            return true;
          }
        }
      }
      return false;
    }

    _findEnemyGroundY(px, py, pz, colliders) {
      let bestY = -Infinity;
      const probeTop = py + 0.60;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (px >= c.minX - 0.18 && px <= c.maxX + 0.18 && pz >= c.minZ - 0.18 && pz <= c.maxZ + 0.18) {
          if (c.isRamp) {
            const t = c.rampAxis === 'x'
              ? THREE.MathUtils.clamp((px - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1)
              : THREE.MathUtils.clamp((pz - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            const ry = c.rampDir > 0 ? c.minY + t * (c.maxY - c.minY) : c.maxY - t * (c.maxY - c.minY);
            if (ry <= probeTop + 0.25 && ry > bestY) {
              bestY = ry;
            }
          } else if (c.maxY <= probeTop && c.maxY > bestY) {
            bestY = c.maxY;
          }
        }
      }
      return bestY;
    }

    _worldToNavCell(wx, wz) {
      const g = this.navGrid;
      const gx = THREE.MathUtils.clamp(Math.floor((wx + g.half) / g.cell), 0, g.n - 1);
      const gz = THREE.MathUtils.clamp(Math.floor((wz + g.half) / g.cell), 0, g.n - 1);
      return [gx, gz];
    }

    _updateNavFlowField(dt) {
      if (!this.navGrid || !this.map || !this.map.colliders) return;
      this.navFlowTimer -= dt;
      if (this.navFlowTimer > 0 && this.navFlow) return;
      this.navFlowTimer = 0.24;

      const g = this.navGrid;
      const n = g.n;
      const dist = g.dist;
      const walkable = g.walkable;
      const colliders = this.map.colliders;
      dist.fill(-1);

      const qx = g.queueX;
      const qz = g.queueZ;
      let head = 0, tail = 0;

      const seedPoint = (wx, wz) => {
        const [gx, gz] = this._worldToNavCell(wx, wz);
        const idx = gz * n + gx;
        if (dist[idx] === -1) {
          dist[idx] = 0;
          qx[tail] = gx;
          qz[tail] = gz;
          tail++;
        }
      };

      const py = this.player.pos.y;
      if (py > 2.3) {
        // Gracz jest na balkonie, dachu lub podeście — kieruj wrogów z parteru do skoczni i wejść na rampy w górę
        if (this.map.jumpPads) {
          for (const jp of this.map.jumpPads) {
            if (jp.y >= -1.0 && jp.y <= 1.2) seedPoint(jp.x, jp.z);
          }
        }
        for (const r of g.rampNodes) {
          if (r.lowY >= -0.6 && r.lowY <= 0.8 && r.highY >= 1.2) seedPoint(r.lowX, r.lowZ);
        }
        seedPoint(this.player.pos.x, this.player.pos.z);
      } else if (py < -2.3) {
        // Gracz jest w piwnicy — kieruj wrogów z parteru do zejść w dół
        for (const r of g.rampNodes) {
          if (r.highY >= -0.6 && r.highY <= 0.8 && r.lowY <= -2.0) seedPoint(r.highX, r.highZ);
        }
        seedPoint(this.player.pos.x, this.player.pos.z);
      } else {
        seedPoint(this.player.pos.x, this.player.pos.z);
      }

      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < tail) {
        const cx = qx[head];
        const cz = qz[head];
        head++;
        const cd = dist[cz * n + cx];
        const cwx = -g.half + (cx + 0.5) * g.cell;
        const cwz = -g.half + (cz + 0.5) * g.cell;

        for (let d = 0; d < 4; d++) {
          const nx = cx + dirs[d][0];
          const nz = cz + dirs[d][1];
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
          const idx = nz * n + nx;
          if (dist[idx] !== -1 || !walkable[idx]) continue;
          const nwx = -g.half + (nx + 0.5) * g.cell;
          const nwz = -g.half + (nz + 0.5) * g.cell;
          // Sprawdź środek krawędzi, żeby przepływ nie przechodził przez cienką ścianę
          if (this._isEnemySpotBlocked((cwx + nwx) * 0.5, 0.0, (cwz + nwz) * 0.5, 0.45, colliders)) continue;
          dist[idx] = cd + 1;
          qx[tail] = nx;
          qz[tail] = nz;
          tail++;
        }
      }
      this.navFlow = dist;
    }

    _isSegmentClearForEnemy(x0, y, z0, x1, z1, r, colliders) {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(2, Math.ceil(dist / 0.65));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        if (this._isEnemySpotBlocked(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, r, colliders)) {
          return false;
        }
      }
      return true;
    }

    _snapshotEnemyPositions() {
      const snap = new Map();
      if (!this.enemies || !this.enemies.enemies) return snap;
      for (const e of this.enemies.enemies) {
        if (e && e.alive && e.basePos) {
          snap.set(e, {
            x: e.basePos.x,
            y: e.basePos.y,
            z: e.basePos.z,
            yOff: e.pos ? (e.pos.y - e.basePos.y) : 1.0
          });
        }
      }
      return snap;
    }

    _isEnemySpotBlocked(px, py, pz, r, colliders) {
      const stepH = 0.55;
      const enemyH = 1.75;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.isRamp) continue;
        if (px + r > c.minX && px - r < c.maxX && pz + r > c.minZ && pz - r < c.maxZ) {
          if (py + stepH < c.maxY && py + enemyH > c.minY + 0.05) {
            return true;
          }
        }
      }
      return false;
    }

    _resolveSingleEnemyAgainstColliders(pos, r, colliders) {
      const stepH = 0.55;
      const enemyH = 1.75;
      let hit = false;
      let hitNX = 0;
      let hitNZ = 0;

      for (let iter = 0; iter < 3; iter++) {
        let iterHit = false;
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) {
            continue;
          }

          if (c.isRamp) {
            let t = 0;
            if (c.rampAxis === 'x') {
              t = THREE.MathUtils.clamp((pos.x - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1);
            } else {
              t = THREE.MathUtils.clamp((pos.z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            }
            const rampY = c.rampDir > 0
              ? c.minY + t * (c.maxY - c.minY)
              : c.maxY - t * (c.maxY - c.minY);

            if (c.openUnderneath && pos.y + enemyH <= rampY - 0.15) continue;
            if (pos.y >= rampY - 0.95 && pos.y <= rampY + 0.55) {
              if (rampY > pos.y) pos.y = rampY;
              continue;
            }
            if (c.openUnderneath) continue;
            if (pos.y + stepH >= rampY) continue;
          }

          if (pos.y + enemyH <= c.minY + 0.05) continue;
          if (pos.y >= c.maxY - 0.02) continue;

          if (c.maxY - pos.y <= stepH && c.maxY > pos.y) {
            pos.y = c.maxY;
            continue;
          }

          const penL = (pos.x + r) - c.minX;
          const penR = c.maxX - (pos.x - r);
          const penF = (pos.z + r) - c.minZ;
          const penB = c.maxZ - (pos.z - r);
          const minXPen = Math.min(penL, penR);
          const minZPen = Math.min(penF, penB);

          if (minXPen < minZPen) {
            if (penL < penR) { pos.x = c.minX - r; hitNX -= 1; }
            else { pos.x = c.maxX + r; hitNX += 1; }
          } else {
            if (penF < penB) { pos.z = c.minZ - r; hitNZ -= 1; }
            else { pos.z = c.maxZ + r; hitNZ += 1; }
          }
          hit = true;
          iterHit = true;
        }
        if (!iterHit) break;
      }

      return { hit, hitNX, hitNZ };
    }

    _pickFlowWaypoint(ex, ey, ez, r, colliders) {
      if (!this.navGrid || !this.navFlow) return null;
      // Pole przepływu działa na głównym poziomie podwórka (Y blisko 0)
      if (ey < -1.6 || ey > 1.8) return null;

      const g = this.navGrid;
      const n = g.n;
      const flow = this.navFlow;
      const [gx, gz] = this._worldToNavCell(ex, ez);
      const curDist = flow[gz * n + gx];
      if (curDist === 0) return null;

      let bestD = curDist >= 0 ? curDist : 99999;
      let bestX = null;
      let bestZ = null;

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
          const dVal = flow[nz * n + nx];
          if (dVal < 0 || dVal >= bestD) continue;
          const nwx = -g.half + (nx + 0.5) * g.cell;
          const nwz = -g.half + (nz + 0.5) * g.cell;
          if (this._isSegmentClearForEnemy(ex, ey, ez, nwx, nwz, r * 0.78, colliders)) {
            bestD = dVal;
            bestX = nwx;
            bestZ = nwz;
          }
        }
      }
      return bestX !== null ? { x: bestX, z: bestZ } : null;
    }

    _pickVerticalTarget(e) {
      const dy = this.player.pos.y - e.basePos.y;
      if (Math.abs(dy) < 2.3) return null;

      let bestPt = null;
      let bestScore = Infinity;

      // Jeśli gracz jest wyżej -> sprawdź skocznie i wejścia ramp na poziomie wroga
      if (dy > 2.3) {
        if (this.map.jumpPads) {
          for (const jp of this.map.jumpPads) {
            if (Math.abs(jp.y - e.basePos.y) < 1.5) {
              const d = Math.hypot(jp.x - e.basePos.x, jp.z - e.basePos.z);
              if (d < 48 && d < bestScore) {
                bestScore = d;
                bestPt = { x: jp.x, z: jp.z, isPad: true };
              }
            }
          }
        }
        if (this.navGrid && this.navGrid.rampNodes) {
          for (const r of this.navGrid.rampNodes) {
            if (Math.abs(r.lowY - e.basePos.y) < 1.5 && r.highY > e.basePos.y + 1.0) {
              const d = Math.hypot(r.lowX - e.basePos.x, r.lowZ - e.basePos.z);
              if (d < 52 && d < bestScore) {
                bestScore = d;
                bestPt = { x: r.lowX, z: r.lowZ, isPad: false };
              }
            }
          }
        }
      } else if (dy < -2.3 && this.navGrid && this.navGrid.rampNodes) {
        // Gracz jest niżej (np. w piwnicy) -> szukaj górnego wejścia rampy w dół
        for (const r of this.navGrid.rampNodes) {
          if (Math.abs(r.highY - e.basePos.y) < 1.5 && r.lowY < e.basePos.y - 1.0) {
            const d = Math.hypot(r.highX - e.basePos.x, r.highZ - e.basePos.z);
            if (d < 52 && d < bestScore) {
              bestScore = d;
              bestPt = { x: r.highX, z: r.highZ, isPad: false };
            }
          }
        }
      }
      return bestPt;
    }

    _resolveEnemyCollisions(dt, prevSnap) {
      if (!this.map || !this.map.colliders || !this.enemies || !this.enemies.enemies) return;
      this._updateNavFlowField(dt);

      const colliders = this.map.colliders;
      const list = this.enemies.enemies;
      const halfBound = ((this.map.mapSize || 160) * 0.5) - 1.2;
      const isKosmos = this.currentMapId === 'kosmos';
      const G = 26.0;

      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || !e.alive || !e.basePos) continue;

        const r = Math.max(0.45, Math.min(1.02, (e.radius || 0.65) * 0.84));
        const prev = prevSnap.get(e);
        const yOff = prev ? prev.yOff : (e.pos ? (e.pos.y - e.basePos.y) : 1.0);
        e._cachedYOff = yOff;

        // 0A. Latający wróg (Gargulec) — omija wysokie mury/stropy, nie spada pod grawitacją!
        if (e.flying) {
          const halfB = ((this.map.mapSize || 160) * 0.5) - 2.0;
          if (!isKosmos) {
            e.basePos.x = THREE.MathUtils.clamp(e.basePos.x, -halfB, halfB);
            e.basePos.z = THREE.MathUtils.clamp(e.basePos.z, -halfB, halfB);
          }
          this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
          if (e.pos) e.pos.set(e.basePos.x, e.basePos.y + yOff, e.basePos.z);
          if (e.mesh) e.mesh.position.copy(e.basePos);
          continue;
        }
        // 0B. Skaczący Łowca (Fiend Pounce) — pozwól mu lecieć łukiem bez przyciągania do ziemi!
        if (e.pouncing) {
          this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
          if (e.pos) e.pos.set(e.basePos.x, e.basePos.y + yOff, e.basePos.z);
          if (e.mesh) e.mesh.position.copy(e.basePos);
          continue;
        }

        // 0. Lot wroga po wybiciu ze skoczni (paraboliczna trajektoria aż do lądowania)
        if (e._aiAirVel) {
          e._aiAirVel.y -= G * dt;
          e.basePos.x = (prev ? prev.x : e.basePos.x) + e._aiAirVel.x * dt;
          e.basePos.y = (prev ? prev.y : e.basePos.y) + e._aiAirVel.y * dt;
          e.basePos.z = (prev ? prev.z : e.basePos.z) + e._aiAirVel.z * dt;

          const gY = this._findEnemyGroundY(e.basePos.x, e.basePos.y, e.basePos.z, colliders);
          if (e._aiAirVel.y <= 0 && gY > -Infinity && e.basePos.y <= gY + 0.12) {
            e.basePos.y = gY;
            e._aiAirVel = null;
          } else if (e.basePos.y < (this.map.voidY || -20)) {
            e._aiAirVel = null;
          }
          continue;
        }

        const startX = prev ? prev.x : e.basePos.x;
        const startY = prev ? prev.y : e.basePos.y;
        const startZ = prev ? prev.z : e.basePos.z;
        const rawDX = e.basePos.x - startX;
        const rawDZ = e.basePos.z - startZ;
        const rawSpeed = Math.hypot(rawDX, rawDZ);

        // 1. Sprawdź czy wróg stanął na skoczni kierunkowej, gdy gracz jest wyżej (lub w pogoni)
        if (this.map.jumpPads && this.player.pos.y - startY > 1.8) {
          let launched = false;
          for (const jp of this.map.jumpPads) {
            if (Math.hypot(startX - jp.x, startZ - jp.z) < 1.65 && Math.abs(startY - jp.y) < 1.35) {
              e._aiAirVel = new THREE.Vector3(jp.boostX || 0, jp.boostY || 18, jp.boostZ || 0);
              e.basePos.set(jp.x, jp.y + 0.25, jp.z);
              launched = true;
              break;
            }
          }
          if (launched) continue;
        }

        // 2. Wybór inteligentnego kierunku marszu (Flow Field + przejścia między piętrami + omijanie przeszkód)
        const distToPlayer = Math.hypot(this.player.pos.x - startX, this.player.pos.z - startZ);
        let desiredDX = rawDX;
        let desiredDZ = rawDZ;

        if (rawSpeed > 0.004 && distToPlayer > 2.4) {
          // Zegarek wykrywający zaklinowanie (co 0.65 s sprawdza realny postęp)
          e._stuckTimer = (e._stuckTimer || 0) + dt;
          if (e._anchorX === undefined) { e._anchorX = startX; e._anchorZ = startZ; }
          if (e._stuckTimer >= 0.65) {
            const prog = Math.hypot(startX - e._anchorX, startZ - e._anchorZ);
            e._anchorX = startX;
            e._anchorZ = startZ;
            e._stuckTimer = 0;
            if (prog < 0.45 && distToPlayer > 3.6) {
              e._steerBias = -(e._steerBias || 1);
              // Wybierz najbardziej otwarty kierunek ucieczki z 8 azymutów
              let bestA = 0, bestClear = -1;
              for (let k = 0; k < 8; k++) {
                const ang = k * (Math.PI / 4);
                const cx = Math.cos(ang), cz = Math.sin(ang);
                let cl = 0;
                for (const dProbe of [1.2, 2.4, 3.6, 4.8]) {
                  const px = startX + cx * dProbe;
                  const pz = startZ + cz * dProbe;
                  if (this._isEnemySpotBlocked(px, startY, pz, r, colliders)) break;
                  if (isKosmos && !this._hasGroundNear(px, startY, pz, colliders)) break;
                  cl = dProbe;
                }
                if (cl > bestClear) { bestClear = cl; bestA = ang; }
              }
              e._escapeDX = Math.cos(bestA);
              e._escapeDZ = Math.sin(bestA);
              e._escapeTimer = 1.15;
            }
          }

          if (e._escapeTimer > 0) {
            e._escapeTimer = Math.max(0, e._escapeTimer - dt);
            desiredDX = e._escapeDX * rawSpeed;
            desiredDZ = e._escapeDZ * rawSpeed;
          } else {
            // Czy bezpośrednia linia do gracza (na tym samym piętrze) jest czysta?
            const sameFloor = Math.abs(this.player.pos.y - startY) < 2.2;
            const directClear = sameFloor && distToPlayer < 14.0 &&
              this._isSegmentClearForEnemy(startX, startY, startZ, this.player.pos.x, this.player.pos.z, r * 0.9, colliders);

            if (!directClear) {
              // Najpierw spróbuj globalnego Flow Field (idealnie obchodzi budynki, auta, płoty i pułapki)
              let navGoal = this._pickFlowWaypoint(startX, startY, startZ, r, colliders);
              if (!navGoal) {
                // Jeśli wróg jest na piętrze / dachu / w piwnicy -> szukaj najbliższej rampy lub skoczni
                navGoal = this._pickVerticalTarget(e);
              }

              const goalX = navGoal ? navGoal.x : this.player.pos.x;
              const goalZ = navGoal ? navGoal.z : this.player.pos.z;
              const gdx = goalX - startX;
              const gdz = goalZ - startZ;
              const gLen = Math.hypot(gdx, gdz) || 1;
              const baseAng = Math.atan2(gdz, gdx);

              // Lokalny wachlarz sond (whisker steering) dla płynnego omijania aut, słupów i skrzynek
              const bias = e._steerBias || (e._steerBias = (i % 2 === 0 ? 1 : -1));
              const candDegs = [0, 26, -26, 55, -55, 88, -88, 125, -125];
              let bestScore = -1e9;
              let bestDirX = gdx / gLen;
              let bestDirZ = gdz / gLen;

              for (let cIdx = 0; cIdx < candDegs.length; cIdx++) {
                const deg = candDegs[cIdx];
                const rad = baseAng + deg * (Math.PI / 180);
                const cdx = Math.cos(rad);
                const cdz = Math.sin(rad);

                let clearDist = 0;
                for (const dProbe of [1.1, 2.2, 3.4]) {
                  const px = startX + cdx * dProbe;
                  const pz = startZ + cdz * dProbe;
                  if (this._isEnemySpotBlocked(px, startY, pz, r * 0.92, colliders)) break;
                  if (isKosmos && !this._hasGroundNear(px, startY, pz, colliders)) break;
                  clearDist = dProbe;
                }
                const align = Math.cos(deg * (Math.PI / 180));
                const biasBonus = (deg * bias > 0) ? 0.22 : 0.0;
                const score = clearDist * 2.1 + align * 2.6 + biasBonus;
                if (score > bestScore) {
                  bestScore = score;
                  bestDirX = cdx;
                  bestDirZ = cdz;
                }
              }

              desiredDX = bestDirX * rawSpeed;
              desiredDZ = bestDirZ * rawSpeed;
            }
          }
        }

        // 3. Zastosuj docelowy krok z podkrokami przeciw przenikaniu cienkich ścian
        const moveLen = Math.hypot(desiredDX, desiredDZ);
        const steps = moveLen > 0.25 ? Math.min(4, Math.ceil(moveLen / 0.25)) : 1;
        e.basePos.x = startX;
        e.basePos.z = startZ;

        let hitAny = false;
        let sumNX = 0;
        let sumNZ = 0;
        for (let s = 0; s < steps; s++) {
          e.basePos.x += desiredDX / steps;
          e.basePos.z += desiredDZ / steps;
          const res = this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
          if (res.hit) {
            hitAny = true;
            sumNX += res.hitNX;
            sumNZ += res.hitNZ;
          }
        }

        if (hitAny && e.vel) {
          if (sumNX !== 0 && e.vel.x * sumNX < 0) e.vel.x = 0;
          if (sumNZ !== 0 && e.vel.z * sumNZ < 0) e.vel.z = 0;
        }

        // 4. Płynna grawitacja i trzymanie podłoża (zejście z ramp, fontanny, progów)
        const groundY = this._findEnemyGroundY(e.basePos.x, e.basePos.y, e.basePos.z, colliders);
        if (groundY > -Infinity) {
          if (e.basePos.y > groundY + 0.08) {
            e._aiFallVel = (e._aiFallVel || 0) + G * dt;
            e.basePos.y = Math.max(groundY, e.basePos.y - e._aiFallVel * dt);
          } else {
            e.basePos.y = Math.max(e.basePos.y, groundY);
            e._aiFallVel = 0;
          }
        }

        // Ograniczenie do murów obwodowych (poza Kosmosem)
        if (!isKosmos) {
          e.basePos.x = THREE.MathUtils.clamp(e.basePos.x, -halfBound, halfBound);
          e.basePos.z = THREE.MathUtils.clamp(e.basePos.z, -halfBound, halfBound);
        }

        // Naturalny obrót sylwetki wroga w kierunku marszu, gdy obchodzi przeszkodę
        const actDX = e.basePos.x - startX;
        const actDZ = e.basePos.z - startZ;
        if (e.mesh && Math.hypot(actDX, actDZ) > 0.02 && distToPlayer > 5.5) {
          const moveYaw = Math.atan2(actDX, actDZ);
          let diff = moveYaw - e.mesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.mesh.rotation.y += diff * Math.min(1, dt * 8.0);
        }
      }

      // 5. Miękka separacja między przeciwnikami (nie zlewają się w jeden punkt)
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a || !a.alive || !a.basePos || a._aiAirVel) continue;
        const rA = Math.max(0.45, Math.min(1.02, (a.radius || 0.65) * 0.84));
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (!b || !b.alive || !b.basePos || b._aiAirVel) continue;
          if (Math.abs(a.basePos.y - b.basePos.y) > 1.6) continue;
          const rB = Math.max(0.45, Math.min(1.02, (b.radius || 0.65) * 0.84));
          const minDist = rA + rB;
          const dx = b.basePos.x - a.basePos.x;
          const dz = b.basePos.z - a.basePos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const push = (minDist - dist) * 0.35;
            const nx = dx / dist;
            const nz = dz / dist;
            a.basePos.x -= nx * push;
            a.basePos.z -= nz * push;
            b.basePos.x += nx * push;
            b.basePos.z += nz * push;
          }
        }
      }

      // 6. Finalna korekta kolizji po separacji + synchronizacja hitboxa i modelu 3D
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || !e.alive || !e.basePos) continue;
        if (!e._aiAirVel) {
          const r = Math.max(0.45, Math.min(1.02, (e.radius || 0.65) * 0.84));
          this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
        }
        const yOff = typeof e._cachedYOff === 'number' ? e._cachedYOff : 1.0;
        if (e.pos) {
          e.pos.x = e.basePos.x;
          e.pos.y = e.basePos.y + yOff;
          e.pos.z = e.basePos.z;
        }
        if (e.mesh) {
          e.mesh.position.copy(e.basePos);
        }
      }
    }

    _loadScript(url) {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = false;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Nie udało się załadować: ' + url));
        document.head.appendChild(s);
      });
    }

    async _initPostProcessing() {
      try {
        if (!THREE.EffectComposer || !THREE.UnrealBloomPass) {
          const rev = THREE.REVISION || '128';
          const base = `https://cdn.jsdelivr.net/npm/three@0.${rev}.0/examples/js`;
          const addons = [
            `${base}/shaders/CopyShader.js`,
            `${base}/shaders/LuminosityHighPassShader.js`,
            `${base}/postprocessing/EffectComposer.js`,
            `${base}/postprocessing/RenderPass.js`,
            `${base}/postprocessing/ShaderPass.js`,
            `${base}/postprocessing/UnrealBloomPass.js`
          ];
          for (const url of addons) {
            await this._loadScript(url);
          }
        }

        if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
          const composer = new THREE.EffectComposer(this.renderer);
          const renderPass = new THREE.RenderPass(this.scene, this.camera);
          composer.addPass(renderPass);

          const bloomPass = new THREE.UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.55,
            0.48,
            0.84
          );
          composer.addPass(bloomPass);

          if (THREE.ShaderPass) {
            const finalShader = {
              uniforms: {
                tDiffuse: { value: null },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
                uVignette: { value: 0.34 },
                uContrast: { value: 1.06 },
                uSaturation: { value: 1.08 },
                uChroma: { value: 0.0 },
                uHurt: { value: 0.0 },
                uQuad: { value: 0.0 },
                uRetro: { value: 0.0 }
              },
              vertexShader: [
                'varying vec2 vUv;',
                'void main() {',
                '  vUv = uv;',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
              ].join('\n'),
              fragmentShader: [
                'uniform sampler2D tDiffuse;',
                'uniform vec2 uResolution;',
                'uniform float uVignette;',
                'uniform float uContrast;',
                'uniform float uSaturation;',
                'uniform float uChroma;',
                'uniform float uHurt;',
                'uniform float uQuad;',
                'uniform float uRetro;',
                'varying vec2 vUv;',
                '',
                'float bayer4(vec2 p) {',
                '  vec2 f = mod(floor(p), 4.0);',
                '  float idx = f.x + f.y * 4.0;',
                '  float v = 0.0;',
                '  if (idx < 0.5) v = 0.0; else if (idx < 1.5) v = 8.0; else if (idx < 2.5) v = 2.0; else if (idx < 3.5) v = 10.0;',
                '  else if (idx < 4.5) v = 12.0; else if (idx < 5.5) v = 4.0; else if (idx < 6.5) v = 14.0; else if (idx < 7.5) v = 6.0;',
                '  else if (idx < 8.5) v = 3.0; else if (idx < 9.5) v = 11.0; else if (idx < 10.5) v = 1.0; else if (idx < 11.5) v = 9.0;',
                '  else if (idx < 12.5) v = 15.0; else if (idx < 13.5) v = 7.0; else if (idx < 14.5) v = 13.0; else v = 5.0;',
                '  return (v / 16.0) - 0.5;',
                '}',
                '',
                'void main() {',
                '  vec2 uv = vUv;',
                '  if (uRetro > 0.5) {',
                '    vec2 pxGrid = vec2(320.0, 200.0);',
                '    uv = (floor(uv * pxGrid) + 0.5) / pxGrid;',
                '  }',
                '  vec2 centered = uv - 0.5;',
                '  float dist = length(centered);',
                '  vec3 col;',
                '  if (uChroma > 0.0005) {',
                '    vec2 shift = centered * uChroma * 0.032;',
                '    float r = texture2D(tDiffuse, clamp(uv + shift, 0.001, 0.999)).r;',
                '    float g = texture2D(tDiffuse, uv).g;',
                '    float b = texture2D(tDiffuse, clamp(uv - shift, 0.001, 0.999)).b;',
                '    col = vec3(r, g, b);',
                '  } else {',
                '    col = texture2D(tDiffuse, uv).rgb;',
                '  }',
                '  // Korekta filmowa (kontrast + nasycenie)',
                '  col = (col - 0.5) * uContrast + 0.5;',
                '  float luma = dot(col, vec3(0.299, 0.587, 0.114));',
                '  col = mix(vec3(luma), col, uSaturation);',
                '  // Winieta brzegowa + pulsacja przy niskim HP / Quad Damage',
                '  float vig = smoothstep(0.32, 0.92, dist);',
                '  col *= 1.0 - vig * uVignette;',
                '  if (uHurt > 0.01) {',
                '    col = mix(col, vec3(0.85, 0.06, 0.04), vig * uHurt * 0.62);',
                '  }',
                '  if (uQuad > 0.01) {',
                '    col += vec3(0.38, 0.14, 0.72) * vig * uQuad * 0.45;',
                '  }',
                '  // Autentyczny dithering Bayera 4x4 i paletyzacja w trybie Retro',
                '  if (uRetro > 0.5) {',
                '    float d = bayer4(gl_FragCoord.xy * 0.5) / 14.0;',
                '    col = floor(clamp(col + d, 0.0, 1.0) * 14.0 + 0.5) / 14.0;',
                '  }',
                '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
                '}'
              ].join('\n')
            };
            const postPass = new THREE.ShaderPass(finalShader);
            composer.addPass(postPass);
            this.postPass = postPass;
          }

          this.composer = composer;
          this.bloomPass = bloomPass;
          this._applyQuality(this.currentQuality);
        }
        if (this.preloadEffects) {
          setTimeout(() => this._warmupEffects(false), 120);
        }
      } catch (err) {
        console.warn('Tryb HDR Bloom niedostępny, używam standardowego renderera:', err);
        this.composer = null;
        this.bloomPass = null;
      }
    }

    // =========================================================
    // PROCEDURALNA MAPA ODBIĆ ŚRODOWISKOWYCH (IBL / PMREM)
    // =========================================================
    _updateEnvironmentMap(skyType) {
      if (!this.pmremGenerator) return;
      try {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const ctx = c.getContext('2d');

        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        if (skyType === 'space') {
          grad.addColorStop(0.0, '#0a1838');
          grad.addColorStop(0.42, '#224c8a');
          grad.addColorStop(0.55, '#4c3899');
          grad.addColorStop(0.70, '#182c56');
          grad.addColorStop(1.0, '#091124');
        } else if (skyType === 'metro') {
          grad.addColorStop(0.0, '#0a1018');
          grad.addColorStop(0.45, '#1e2c3d');
          grad.addColorStop(0.55, '#4c5c6e');
          grad.addColorStop(1.0, '#121820');
        } else if (skyType === 'las') {
          grad.addColorStop(0.0, '#1e4e8c');
          grad.addColorStop(0.38, '#7aa4c8');
          grad.addColorStop(0.54, '#f0a85a');
          grad.addColorStop(0.70, '#385226');
          grad.addColorStop(1.0, '#1a2912');
        } else if (skyType === 'huta') {
          grad.addColorStop(0.0, '#1b1416');
          grad.addColorStop(0.42, '#4a2b20');
          grad.addColorStop(0.56, '#c25b22');
          grad.addColorStop(0.75, '#3b241c');
          grad.addColorStop(1.0, '#17110e');
        } else if (skyType === 'blokowisko') {
          grad.addColorStop(0.0, '#1c2638');
          grad.addColorStop(0.38, '#3f4f66');
          grad.addColorStop(0.54, '#7d634b');
          grad.addColorStop(0.68, '#363b42');
          grad.addColorStop(1.0, '#1c2026');
        } else {
          grad.addColorStop(0.0, '#3a120a');
          grad.addColorStop(0.38, '#963112');
          grad.addColorStop(0.54, '#ff7722');
          grad.addColorStop(0.70, '#6e220c');
          grad.addColorStop(1.0, '#2a0c06');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 128);

        // Jasne źródła odbić na horyzoncie (lampy sodowe / gwiazdy / pochodnie i lawa)
        const spots = skyType === 'blokowisko'
          ? [
              [36, 56, 22, 'rgba(255, 165, 65, 0.90)'],
              [100, 58, 24, 'rgba(255, 150, 50, 0.85)'],
              [164, 56, 22, 'rgba(255, 165, 65, 0.90)'],
              [224, 58, 24, 'rgba(255, 150, 50, 0.85)'],
              [82, 26, 20, 'rgba(220, 238, 255, 0.80)']
            ]
          : (skyType === 'space'
            ? [
                [64, 34, 30, 'rgba(130, 225, 255, 0.92)'],
                [188, 42, 34, 'rgba(185, 120, 255, 0.85)'],
                [128, 72, 26, 'rgba(255, 210, 120, 0.72)']
              ]
            : [
                [128, 32, 32, 'rgba(255, 220, 145, 0.95)'],
                [56, 86, 36, 'rgba(255, 110, 25, 0.90)'],
                [200, 86, 36, 'rgba(255, 110, 25, 0.90)']
              ]);

        for (const [sx, sy, sr, col] of spots) {
          const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }

        const envTex = new THREE.CanvasTexture(c);
        envTex.mapping = THREE.EquirectangularReflectionMapping;
        envTex.needsUpdate = true;

        const rt = this.pmremGenerator.fromEquirectangular(envTex);
        envTex.dispose();

        if (this.envRT) {
          this.envRT.dispose();
        }
        this.envRT = rt;
        this.scene.environment = rt.texture;
      } catch (err) {
        console.warn('Mapa odbić IBL niedostępna:', err);
      }
    }

    // =========================================================
    // TAKTYCZNA LATARKA (KLAWISZ F)
    // =========================================================
    _toggleFlashlight() {
      this.flashlightOn = !this.flashlightOn;
      if (this.flashlight) {
        this.flashlight.intensity = this.flashlightOn ? 3.8 : 0;
      }
      // Subtelny klik przełącznika latarki przez WebAudio
      if (this.audio && this.audio.ctx) {
        try {
          const ctx = this.audio.ctx;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(this.flashlightOn ? 1150 : 760, ctx.currentTime);
          gain.gain.setValueAtTime(0.06, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.05);
        } catch (e) {}
      }
      this._updateFlashlightBadge();
      this._showPickupToast(this.flashlightOn ? 'LATARKA: WŁĄCZONA [F]' : 'LATARKA: WYŁĄCZONA [F]', this.flashlightOn ? '#ffe49e' : '#8a96a8');
    }

    _updateFlashlightBadge() {
      let badge = document.getElementById('flashlight-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'flashlight-badge';
        Object.assign(badge.style, {
          position: 'fixed',
          right: '20px',
          bottom: '22px',
          padding: '5px 12px',
          borderRadius: '4px',
          background: 'rgba(10, 14, 22, 0.78)',
          fontFamily: 'monospace, sans-serif',
          fontSize: '12px',
          fontWeight: 'bold',
          letterSpacing: '0.8px',
          pointerEvents: 'none',
          zIndex: '42'
        });
        document.body.appendChild(badge);
      }
      badge.style.display = this.isPlaying ? 'block' : 'none';
      badge.textContent = this.flashlightOn ? '[F] LATARKA: WŁ' : '[F] LATARKA: WYŁ';
      badge.style.color = this.flashlightOn ? '#ffe49e' : '#8592a6';
      badge.style.border = this.flashlightOn ? '1px solid #ffcc55' : '1px solid rgba(140,155,175,0.35)';
      badge.style.boxShadow = this.flashlightOn ? '0 0 12px rgba(255, 200, 90, 0.45)' : 'none';
    }

    // =========================================================
    // TRWAŁE PLAMY KRWI NA PODŁODZE PO TRAFIENIU WROGÓW
    // =========================================================
    _getBloodDecalTexture() {
      if (this._bloodTex) return this._bloodTex;
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
      g.addColorStop(0.0, 'rgba(92, 6, 8, 0.92)');
      g.addColorStop(0.55, 'rgba(128, 12, 14, 0.78)');
      g.addColorStop(1.0, 'rgba(85, 6, 8, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + Math.sin(i * 19.3) * 0.4;
        const d = 18 + (Math.abs(Math.sin(i * 31.7)) * 36);
        const r = 3 + (Math.abs(Math.cos(i * 47.1)) * 9);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 8, 10, 0.85)' : 'rgba(72, 4, 6, 0.75)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._bloodTex = tex;
      return tex;
    }

    _spawnBloodDecal(worldPos, size = 0.85) {
      if (!this.map || !this.map.group || !this.map.colliders) return;
      const gy = this._findEnemyGroundY(worldPos.x, worldPos.y + 0.5, worldPos.z, this.map.colliders);
      if (gy === -Infinity) return;

      if (this.bloodDecals.length >= 64) {
        const old = this.bloodDecals.shift();
        if (old.mesh.parent) old.mesh.parent.remove(old.mesh);
        old.mesh.geometry.dispose();
        old.mesh.material.dispose();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._getBloodDecalTexture(),
        roughness: 0.14,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const geo = new THREE.PlaneGeometry(size, size);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.55,
        gy + 0.028 + Math.random() * 0.008,
        worldPos.z + (Math.random() - 0.5) * 0.55
      );
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.map.group.add(mesh);
      this.bloodDecals.push({ mesh });
    }

    // =========================================================
    // WSKAŹNIK KIERUNKU OBRAŻEŃ I DYNAMICZNY CELOWNIK (CANVAS OVERLAY)
    // =========================================================
    _initCombatOverlay() {
      let c = document.getElementById('combat-overlay-canvas');
      if (!c) {
        c = document.createElement('canvas');
        c.id = 'combat-overlay-canvas';
        c.width = 240;
        c.height = 240;
        Object.assign(c.style, {
          position: 'fixed',
          left: '50%',
          top: '50%',
          width: '240px',
          height: '240px',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: '44'
        });
        document.body.appendChild(c);
      }
      this.combatOverlay = c;
      this.combatCtx = c.getContext('2d');
    }

    _pushDamageDirection(sourcePos, sourceNameOrId, isNetworkPlayer) {
      let pos = sourcePos || null;
      if (!pos && isNetworkPlayer && this.remotePlayers && this.remotePlayers.has(sourceNameOrId)) {
        const rp = this.remotePlayers.get(sourceNameOrId);
        if (rp && rp.basePos) pos = rp.basePos;
      }
      if (!pos && this.mode === 'solo' && this.enemies && this.enemies.enemies) {
        let bestD = Infinity;
        for (const e of this.enemies.enemies) {
          if (!e.alive || !e.basePos) continue;
          if (e.def && e.def.name === sourceNameOrId) {
            const d = e.basePos.distanceTo(this.player.pos);
            if (d < bestD) { bestD = d; pos = e.basePos; }
          }
        }
      }
      if (!pos) return;

      const dx = pos.x - this.player.pos.x;
      const dz = pos.z - this.player.pos.z;
      if (dx * dx + dz * dz < 0.04) return;
      const worldAngle = Math.atan2(dx, -dz); // 0 = -Z (przód przy yaw=0)
      this.damageArcs.push({ worldAngle, life: 1.25, maxLife: 1.25 });
      if (this.damageArcs.length > 6) this.damageArcs.shift();
    }

    _drawCombatOverlay(dt) {
      if (!this.combatCtx) return;
      const ctx = this.combatCtx;
      ctx.clearRect(0, 0, 240, 240);
      if (!this.isPlaying || this.paused || this.roundOver) return;

      const cx = 120, cy = 120;

      // 1. Dynamiczne znaczniki celownika rozszerzające się przy strzale i w ruchu
      const moveSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
      const crouchTight = 1 - (this.player.crouchLerp || 0) * 0.45;
      const targetBaseSpread = (Math.min(0.45, moveSpeed * 0.025) + (this.player.grounded ? 0 : 0.35)) * crouchTight;
      this.crosshairSpread = THREE.MathUtils.lerp(this.crosshairSpread, targetBaseSpread, Math.min(1, dt * 11));

      const gap = 11 + this.crosshairSpread * 20;
      const len = 7;
      ctx.save();
      ctx.strokeStyle = this.player.quadTimer > 0 ? 'rgba(205, 130, 255, 0.92)' : 'rgba(225, 245, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.shadowColor = this.player.quadTimer > 0 ? '#a84dff' : '#000000';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap);       ctx.lineTo(cx, cy + gap + len);
      ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy);       ctx.lineTo(cx + gap + len, cy);
      ctx.stroke();
      ctx.restore();

      // 2. Czerwone łuki kierunku otrzymanych obrażeń (obracają się razem z kamerą!)
      for (let i = this.damageArcs.length - 1; i >= 0; i--) {
        const a = this.damageArcs[i];
        a.life -= dt;
        if (a.life <= 0) {
          this.damageArcs.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, a.life / a.maxLife);
        // Relatywny kąt ekranu: -PI/2 to góra ekranu (przód gracza)
        const relAngle = a.worldAngle + this.player.yaw - Math.PI / 2;
        const arcSpan = 0.42;

        ctx.save();
        ctx.strokeStyle = `rgba(255, 42, 26, ${(alpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 20, 10, 0.95)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, cy, 78, relAngle - arcSpan, relAngle + arcSpan);
        ctx.stroke();

        // Mały grot strzałki na środku łuku
        const tipR = 88;
        ctx.fillStyle = `rgba(255, 145, 120, ${(alpha * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(relAngle) * tipR, cy + Math.sin(relAngle) * tipR, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Optyczny celownik snajperski Railguna przy przytrzymaniu PPM!
      if (this.weapons && this.weapons.zoomFactor > 0.15) {
        const zf = this.weapons.zoomFactor;
        ctx.save();
        ctx.strokeStyle = `rgba(68, 240, 255, ${(zf * 0.85).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 96, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 110, cy); ctx.lineTo(cx - 18, cy);
        ctx.moveTo(cx + 18, cy);  ctx.lineTo(cx + 110, cy);
        ctx.moveTo(cx, cy - 110); ctx.lineTo(cx, cy - 18);
        ctx.moveTo(cx, cy + 18);  ctx.lineTo(cx, cy + 110);
        ctx.stroke();
        ctx.fillStyle = `rgba(120, 250, 255, ${(zf * 0.9).toFixed(2)})`;
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('RAIL OPTICS 2.4X', cx, cy + 112);
        ctx.restore();
      }
    }

    _getPlayerEyeHeight() {
      const baseEye = (Quake.CONFIG && Quake.CONFIG.PLAYER && Quake.CONFIG.PLAYER.EYE_HEIGHT)
        ? Quake.CONFIG.PLAYER.EYE_HEIGHT
        : 1.65;
      return THREE.MathUtils.lerp(baseEye, baseEye * 0.58, this.player.crouchLerp || 0);
    }

    _canStandUp() {
      if (!this.map || !this.map.colliders) return true;
      const px = this.player.pos.x;
      const py = this.player.pos.y;
      const pz = this.player.pos.z;
      const r = 0.38;
      const standTop = py + (this.basePlayerHeight || 1.8);
      const crouchTop = py + 1.05;
      const cols = this.map.colliders;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.isRamp) continue;
        if (px + r > c.minX && px - r < c.maxX && pz + r > c.minZ && pz - r < c.maxZ) {
          if (c.minY < standTop && c.maxY > crouchTop) {
            return false;
          }
        }
      }
      return true;
    }

    _triggerDash() {
      if (this.player.dashCharges < 1) return;
      this.player.dashCharges -= 1;
      this.player.dashActiveTimer = 0.22;

      const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
      const dir = new THREE.Vector3();
      if (this.keys['KeyW'] || this.keys['ArrowUp']) dir.add(forward);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) dir.sub(forward);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) dir.add(right);
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) dir.sub(right);
      if (this.mobile && this.mobile.isActive() && (Math.abs(this.mobile.state.moveX) > 0.1 || Math.abs(this.mobile.state.moveY) > 0.1)) {
        dir.addScaledVector(forward, this.mobile.state.moveY);
        dir.addScaledVector(right, this.mobile.state.moveX);
      }
      if (dir.lengthSq() < 0.01) dir.copy(forward);
      dir.normalize();

      this.player.vel.x = dir.x * 24.5;
      this.player.vel.z = dir.z * 24.5;
      this.player.vel.y = Math.max(this.player.vel.y, 2.2);
      if (this.weapons) this.weapons.fovKick = Math.max(this.weapons.fovKick, 4.2);
      if (this.audio && this.audio.playDash) this.audio.playDash();
    }


    _ensureLocalAvatar() {
      if (!Quake.PlayerModelFactory) return null;
      const col = this.profile.color || '#38d4ff';
      if (this.localAvatarRig && this.localAvatarColor !== col) {
        this.scene.remove(this.localAvatarRig.root);
        this.localAvatarRig = null;
      }
      if (!this.localAvatarRig) {
        this.localAvatarRig = Quake.PlayerModelFactory.createCharacterRig(this.profile.nick, col, false);
        this.localAvatarColor = col;
        this.localAvatarRig.root.visible = false;
        this.scene.add(this.localAvatarRig.root);
      }
      return this.localAvatarRig;
    }

    _toggleThirdPerson() {
      this.thirdPerson = !this.thirdPerson;
      const rig = this._ensureLocalAvatar();
      if (rig) rig.root.visible = this.thirdPerson && this.player.alive;
      if (this.weapons && this.weapons.weaponRoot) {
        this.weapons.weaponRoot.visible = !this.thirdPerson;
      }
      this._showPickupToast(this.thirdPerson ? 'KAMERA: 3. OSOBA (EXO-RANGER) [V]' : 'KAMERA: 1. OSOBA (FPS) [V]', '#5ceeff');
    }

    _updateLocalAvatar(dt, time) {
      if (!this.thirdPerson) {
        if (this.localAvatarRig) this.localAvatarRig.root.visible = false;
        if (this.weapons && this.weapons.weaponRoot) this.weapons.weaponRoot.visible = true;
        return;
      }
      const rig = this._ensureLocalAvatar();
      if (!rig) return;
      rig.root.visible = this.isPlaying && this.player.alive;
      if (this.weapons && this.weapons.weaponRoot) this.weapons.weaponRoot.visible = false;
      if (!this.player.alive) return;

      rig.root.position.copy(this.player.pos);
      // Model patrzy w +Z, a kamera przy yaw=0 patrzy w -Z -> obrót o yaw + PI
      rig.root.rotation.y = this.player.yaw + Math.PI;
      if (rig.head) {
        rig.head.rotation.x = THREE.MathUtils.clamp(-this.player.pitch * 0.55, -0.45, 0.45);
      }

      Quake.PlayerModelFactory.setHeldWeapon(rig, this.weapons ? this.weapons.currentSlot : 1);
      const horizSpd = Math.hypot(this.player.vel.x, this.player.vel.z);
      const speedNorm = Math.min(1.3, horizSpd / 9.0);
      const airborne = !this.player.grounded;
      const jetActive = airborne || this.player.dashActiveTimer > 0 || this.player.jumpPadTimer > 0;

      Quake.PlayerModelFactory.animateRig(rig, dt, time, {
        speedNorm,
        walkPhase: this.player.walkBob * 0.78,
        airborne,
        jetActive,
        hasQuad: this.player.quadTimer > 0,
        crouch: this.player.crouchLerp || 0
      });
    }

    _updateMovementBadge() {
      let el = document.getElementById('dash-speed-badge');
      if (!el) {
        el = document.createElement('div');
        el.id = 'dash-speed-badge';
        Object.assign(el.style, {
          position: 'fixed',
          right: '20px',
          bottom: '54px',
          padding: '6px 12px',
          borderRadius: '4px',
          background: 'rgba(10, 14, 22, 0.78)',
          border: '1px solid rgba(68, 225, 255, 0.45)',
          color: '#bfefff',
          fontFamily: 'monospace, sans-serif',
          fontSize: '12px',
          fontWeight: 'bold',
          pointerEvents: 'none',
          zIndex: '42'
        });
        document.body.appendChild(el);
      }
      el.style.display = this.isPlaying ? 'block' : 'none';
      const spd = Math.hypot(this.player.vel.x, this.player.vel.z);
      const maxDashHud = 2 + ((this._getPerkMods().extraDashCharges) || 0);
      let pips = '';
      for (let dIdx = 1; dIdx <= maxDashHud; dIdx++) pips += (dIdx > 1 ? ' ' : '') + (this.player.dashCharges >= dIdx ? '■' : '□');
      const kucTag = this.player.crouching ? ' | [C] KUC' : '';
      el.textContent = `[V] ${this.thirdPerson ? '3.OS' : 'FPS'}${kucTag} | [Q] DASH: ${pips} | ${spd.toFixed(1)} m/s`;
      el.style.color = spd > 14.5 ? '#7ae582' : '#bfefff';
    }

    _createGlowSprite() {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.35, 'rgba(255, 240, 210, 0.75)');
      grad.addColorStop(1.0, 'rgba(255, 200, 150, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    _createSnowSprite() {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.42, 'rgba(235, 244, 255, 0.78)');
      grad.addColorStop(0.75, 'rgba(210, 226, 248, 0.25)');
      grad.addColorStop(1.0, 'rgba(200, 220, 245, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    _rebuildAtmosphere(skyType) {
      if (this.atmosphere) {
        this.scene.remove(this.atmosphere.points);
        this.atmosphere.points.geometry.dispose();
        this.atmosphere.points.material.dispose();
        this.atmosphere = null;
      }

      const mode = skyType === 'las' ? 'forest' : (skyType === 'blokowisko' ? 'snow' : (skyType === 'metro' ? 'metro' : (skyType === 'space' ? 'space' : 'lava')));
      const count = mode === 'metro' ? 220 : (mode === 'snow' ? 360 : (mode === 'space' ? 460 : 400));
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const meta = new Float32Array(count * 4);

      const col = new THREE.Color();

      for (let i = 0; i < count; i++) {
        if (mode === 'forest') {
          // Złote pyłki w promieniach słońca i powoli opadające liście leśne!
          positions[i * 3] = (Math.random() - 0.5) * 145;
          positions[i * 3 + 1] = 0.6 + Math.random() * 19.0;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 145;
          const pick = Math.random();
          if (pick < 0.50) col.setHex(0xffe07a);
          else if (pick < 0.80) col.setHex(0xd8a638);
          else col.setHex(0x98d44a);
          meta[i * 4] = 0.35 + (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 1] = -(0.35 + Math.random() * 0.55);
          meta[i * 4 + 2] = 0.25 + (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else if (mode === 'snow') {
          // Lekki, nie za gęsty śnieg nad podwórkiem i dachami (Y: 0.1..26.0, nie pada w piwnicach)
          positions[i * 3] = (Math.random() - 0.5) * 150;
          positions[i * 3 + 1] = 0.2 + Math.random() * 25.8;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 150;

          const pick = Math.random();
          if (pick < 0.55) col.setHex(0xf4f8ff);
          else if (pick < 0.85) col.setHex(0xdce8f7);
          else col.setHex(0xc2d5ec);

          meta[i * 4] = 0.35 + (Math.random() - 0.5) * 0.45;     // lekki wiatr X
          meta[i * 4 + 1] = -(1.35 + Math.random() * 1.35);      // spokojne opadanie Y
          meta[i * 4 + 2] = 0.20 + (Math.random() - 0.5) * 0.45; // lekki wiatr Z
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else if (mode === 'metro') {
          // Lekki pył w powietrzu podziemnej stacji metra (Y: 0.3..10.5)
          positions[i * 3] = (Math.random() - 0.5) * 96;
          positions[i * 3 + 1] = 0.3 + Math.random() * 10.2;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 120;
          const pick = Math.random();
          if (pick < 0.6) col.setHex(0x9cb8cc);
          else col.setHex(0xffd28a);
          meta[i * 4] = (Math.random() - 0.5) * 0.28;
          meta[i * 4 + 1] = (Math.random() - 0.5) * 0.14;
          meta[i * 4 + 2] = (Math.random() - 0.5) * 0.28;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else if (mode === 'space') {
          positions[i * 3] = (Math.random() - 0.5) * 150;
          positions[i * 3 + 1] = -8 + Math.random() * 28;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 150;

          const pick = Math.random();
          if (pick < 0.45) col.setHex(0x66e0ff);
          else if (pick < 0.78) col.setHex(0xc480ff);
          else col.setHex(0xffffff);

          meta[i * 4] = (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 1] = (Math.random() - 0.5) * 0.25;
          meta[i * 4 + 2] = (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else {
          const overLava = i < count * 0.65;
          if (overLava) {
            positions[i * 3] = (Math.random() - 0.5) * 24;
            positions[i * 3 + 1] = -1.1 + Math.random() * 14.5;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
          } else {
            positions[i * 3] = (Math.random() - 0.5) * 135;
            positions[i * 3 + 1] = -4.5 + Math.random() * 16.0;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 135;
          }

          const heat = Math.random();
          if (heat < 0.4) col.setHex(0xff5511);
          else if (heat < 0.8) col.setHex(0xffaa22);
          else col.setHex(0xffe680);

          meta[i * 4] = (Math.random() - 0.5) * 0.6;
          meta[i * 4 + 1] = 1.2 + Math.random() * 2.2;
          meta[i * 4 + 2] = (Math.random() - 0.5) * 0.6;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        }

        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const isSnow = mode === 'snow';
      const mat = new THREE.PointsMaterial({
        size: isSnow ? 0.21 : (mode === 'space' ? 0.24 : 0.26),
        map: isSnow ? this.snowSprite : this.atmoSprite,
        vertexColors: true,
        transparent: true,
        opacity: isSnow ? 0.78 : (mode === 'space' ? 0.72 : 0.88),
        blending: isSnow ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false
      });

      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.scene.add(points);

      this.atmosphere = {
        mode,
        count,
        points,
        positions,
        meta
      };
    }

    _updateAtmosphere(dt, time) {
      if (!this.atmosphere) return;
      const { mode, count, points, positions, meta } = this.atmosphere;

      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const mIdx = i * 4;
        const phase = meta[mIdx + 3];

        if (mode === 'forest') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 1.4 + phase) * 0.72) * dt;
          positions[idx + 1] += meta[mIdx + 1] * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 1.1 + phase) * 0.65) * dt;
          if (positions[idx + 1] < 0.25) {
            positions[idx] = (Math.random() - 0.5) * 145;
            positions[idx + 1] = 18.0 + Math.random() * 3.0;
            positions[idx + 2] = (Math.random() - 0.5) * 145;
          }
        } else if (mode === 'snow') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 1.15 + phase) * 0.55) * dt;
          positions[idx + 1] += meta[mIdx + 1] * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 0.95 + phase) * 0.45) * dt;

          if (positions[idx + 1] < 0.05) {
            positions[idx] = (Math.random() - 0.5) * 150;
            positions[idx + 1] = 24.0 + Math.random() * 2.5;
            positions[idx + 2] = (Math.random() - 0.5) * 150;
          }
          if (positions[idx] > 76) positions[idx] = -76;
          else if (positions[idx] < -76) positions[idx] = 76;
          if (positions[idx + 2] > 76) positions[idx + 2] = -76;
          else if (positions[idx + 2] < -76) positions[idx + 2] = 76;
        } else if (mode === 'metro') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 0.5 + phase) * 0.12) * dt;
          positions[idx + 1] += (meta[mIdx + 1] + Math.cos(time * 0.6 + phase) * 0.08) * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 0.5 + phase) * 0.12) * dt;
          if (positions[idx + 1] > 10.6) positions[idx + 1] = 0.3;
          else if (positions[idx + 1] < 0.2) positions[idx + 1] = 10.4;
        } else if (mode === 'space') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 0.6 + phase) * 0.18) * dt;
          positions[idx + 1] += (meta[mIdx + 1] + Math.cos(time * 0.8 + phase) * 0.14) * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 0.6 + phase) * 0.18) * dt;

          if (positions[idx] > 76) positions[idx] = -76;
          else if (positions[idx] < -76) positions[idx] = 76;
          if (positions[idx + 2] > 76) positions[idx + 2] = -76;
          else if (positions[idx + 2] < -76) positions[idx + 2] = 76;
          if (positions[idx + 1] > 20) positions[idx + 1] = -8;
          else if (positions[idx + 1] < -8) positions[idx + 1] = 20;
        } else {
          const overLava = i < count * 0.65;
          positions[idx] += (meta[mIdx] + Math.sin(time * 2.1 + phase) * 0.65) * dt;
          positions[idx + 1] += meta[mIdx + 1] * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 1.9 + phase) * 0.65) * dt;

          if (overLava) {
            if (positions[idx + 1] > 13.5) {
              positions[idx] = (Math.random() - 0.5) * 23;
              positions[idx + 1] = -1.1;
              positions[idx + 2] = (Math.random() - 0.5) * 23;
            }
          } else if (positions[idx + 1] > 12.5) {
            positions[idx] = (Math.random() - 0.5) * 135;
            positions[idx + 1] = -4.5;
            positions[idx + 2] = (Math.random() - 0.5) * 135;
          }
        }
      }

      points.geometry.attributes.position.needsUpdate = true;
    }

    _loadMap(mapId) {
      const cfg = Quake.CONFIG.MAPS[mapId] || Quake.CONFIG.MAPS.twierdza;
      this.currentMapId = cfg.id;

      if (this.map && this.map.dispose) {
        this.map.dispose();
      }
      if (this.skyDome) {
        this.scene.remove(this.skyDome);
      }

      this.bloodDecals = [];
      if (cfg.skyType !== 'las') {
        const domeType = (cfg.skyType === 'metro' || cfg.skyType === 'huta') ? (cfg.skyType === 'huta' ? 'twierdza' : 'blokowisko') : cfg.skyType;
        this.skyDome = this.tex.createSkyDome(domeType);
        this.scene.add(this.skyDome);
      } else {
        this.skyDome = null;
      }
      this._updateEnvironmentMap(cfg.skyType);
      this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

      if (cfg.skyType === 'space') {
        this.hemiLight.color.setHex(0xb8d8ff);
        this.hemiLight.groundColor.setHex(0x2a3e6b);
        this.baseHemiIntensity = 1.25;
        this.baseDirIntensity = 0.95;
      } else if (cfg.skyType === 'metro') {
        this.hemiLight.color.setHex(0x9ac4de);
        this.hemiLight.groundColor.setHex(0x1f252e);
        this.baseHemiIntensity = 0.58;
        this.baseDirIntensity = 0.28;
      } else if (cfg.skyType === 'las') {
        this.hemiLight.color.setHex(0xffe0ad);
        this.hemiLight.groundColor.setHex(0x28381d);
        this.dirLight.color.setHex(0xffd08a);
        this.dirLight.position.set(55, 34, -76);
        this.baseHemiIntensity = 0.92;
        this.baseDirIntensity = 1.18;
      } else if (cfg.skyType === 'huta') {
        this.dirLight.color.setHex(0xffcf9e);
        this.dirLight.position.set(38, 60, 28);
        this.hemiLight.color.setHex(0xffbe88);
        this.hemiLight.groundColor.setHex(0x2b1c15);
        this.baseHemiIntensity = 0.78;
        this.baseDirIntensity = 0.68;
      } else if (cfg.skyType === 'blokowisko') {
        this.hemiLight.color.setHex(0x88a4cc);
        this.hemiLight.groundColor.setHex(0x232830);
        this.baseHemiIntensity = 0.68;
        this.baseDirIntensity = 0.50;
      } else {
        this.hemiLight.color.setHex(0xffcca3);
        this.hemiLight.groundColor.setHex(0x3d2116);
        this.baseHemiIntensity = 0.95;
        this.baseDirIntensity = 0.90;
      }

      if (cfg.id === 'kosmos') {
        this.map = new Quake.MapKosmos(this.scene, this.tex);
      } else if (cfg.id === 'las' && Quake.MapLas) {
        this.map = new Quake.MapLas(this.scene, this.tex);
      } else if (cfg.id === 'huta' && Quake.MapHuta) {
        this.map = new Quake.MapHuta(this.scene, this.tex);
      } else if (cfg.id === 'metro' && Quake.MapMetro) {
        this.map = new Quake.MapMetro(this.scene, this.tex);
      } else if (cfg.id === 'blokowisko' && Quake.MapBlokowisko) {
        this.map = new Quake.MapBlokowisko(this.scene, this.tex);
      } else {
        this.map = new Quake.MapTwierdza(this.scene, this.tex);
      }
      this.map.build();

      // Zbierz wszystkie światła punktowe na nowej mapie i zastosuj aktualną moc z suwaka
      this._collectMapLights();
      this._buildNavGrid();
      this.setLightStrength(this.lightStrength);

      this.physics.map = this.map;
      this.enemies.map = this.map;
      if (this.bots) this.bots.map = this.map;
      if (this.audio && this.audio.setAmbient) this.audio.setAmbient(cfg.id);
      this._rebuildAtmosphere(cfg.skyType);

      const label = document.getElementById('minimap-label');
      if (label) label.textContent = cfg.minimapLabel;
    }

    _updateMapDesc(mapId) {
      const cfg = Quake.CONFIG.MAPS[mapId];
      const box = document.getElementById('map-desc');
      if (cfg && box) box.textContent = cfg.description;
    }

    _initUI() {
      const picker = document.getElementById('color-picker');
      Quake.CONFIG.ARMOR_COLORS.forEach((c) => {
        const sw = document.createElement('div');
        const isSel = (c.hex === this.profile.color);
        sw.className = 'color-swatch' + (isSel ? ' selected' : '');
        sw.style.background = c.hex;
        sw.title = c.name;
        sw.addEventListener('click', () => {
          document.querySelectorAll('.color-swatch').forEach((el) => el.classList.remove('selected'));
          sw.classList.add('selected');
          this.profile.color = c.hex;
          try { localStorage.setItem('cargo_color', c.hex); } catch (e) {}
          this._updateLoadoutPreview();
        });
        picker.appendChild(sw);
      });

      // Przywróć zapisane ustawienia z localStorage do pól formularza
      const nickInput = document.getElementById('input-nick');
      if (nickInput && this.profile.nick) nickInput.value = this.profile.nick;
      const sensInput = document.getElementById('input-sens');
      const sensVal = document.getElementById('sens-val');
      if (sensInput) sensInput.value = this.sensitivity.toFixed(1);
      if (sensVal) sensVal.textContent = this.sensitivity.toFixed(1);
      const qualSel = document.getElementById('select-quality');
      if (qualSel) qualSel.value = this.currentQuality;
      const roomInput = document.getElementById('input-room');
      const savedRoom = localStorage.getItem('cargo_room');
      if (roomInput && savedRoom) roomInput.value = savedRoom;
      const limitSel = document.getElementById('select-limit');
      const savedLimit = localStorage.getItem('cargo_limit');
      if (limitSel && savedLimit) limitSel.value = savedLimit;

      this.setLightStrength(this.lightStrength);
      this._initCombatOverlay();
      this._injectNewUIControls();
    }

    _injectNewUIControls() {
      // 1. Dodaj 4. arenę "Stacja Metra '96" oraz 5. arenę "Huta / Elektrociepłownia" do listy wyboru map
      const mapSel = document.getElementById('select-map');
      if (mapSel && Quake.MapMetro && !mapSel.querySelector('option[value="metro"]')) {
        const opt = document.createElement('option');
        opt.value = 'metro';
        opt.textContent = "Stacja Metra '96 (Podziemia + Pociągi)";
        mapSel.appendChild(opt);
      }
      if (mapSel && Quake.MapHuta && !mapSel.querySelector('option[value="huta"]')) {
        const optH = document.createElement('option');
        optH.value = 'huta';
        optH.textContent = 'Huta / Elektrociepłownia (Komin + Kanały + Suwnica)';
        mapSel.appendChild(optH);
      }
      if (mapSel && Quake.MapLas && !mapSel.querySelector('option[value="las"]')) {
        const optL = document.createElement('option');
        optL.value = 'las';
        optL.textContent = 'Prastary Las — Złota Polana (GLSL Ultra + Chatka)';
        mapSel.appendChild(optL);
      }
      if (mapSel && Quake.CONFIG.MAPS[this.currentMapId]) {
        mapSel.value = this.currentMapId;
        this._updateMapDesc(this.currentMapId);
      }

      // 1B. Przełącznik Poziomu Trudności (Łatwy / Normalny / Koszmar) pod wyborem jakości grafiki
      const qualSel = document.getElementById('select-quality');
      if (qualSel && !document.getElementById('select-difficulty')) {
        const qRow = qualSel.closest('.form-row') || qualSel.parentElement;
        if (qRow && qRow.parentElement) {
          const dRow = document.createElement('div');
          dRow.className = 'form-row';
          dRow.innerHTML = `
            <label for="select-difficulty">Poziom trudności (Solo i Skirmish):</label>
            <select id="select-difficulty">
              <option value="easy">Łatwy (Rezerwista — mniej obrażeń)</option>
              <option value="normal">Normalny (Standard Areny)</option>
              <option value="nightmare">Koszmar (Szybsi i celniejsi wrogowie)</option>
            </select>
          `;
          qRow.insertAdjacentElement('afterend', dRow);
          const dSel = document.getElementById('select-difficulty');
          dSel.value = this.difficulty;
          dSel.addEventListener('change', (e) => this._setDifficulty(e.target.value));
        }
      }

      // 2. Dodaj przycisk TRYB SKIRMISH (BOTY AI) obok przycisku Solo
      const btnSolo = document.getElementById('btn-solo');
      if (btnSolo && !document.getElementById('btn-skirmish')) {
        const btnSkirm = document.createElement('button');
        btnSkirm.id = 'btn-skirmish';
        btnSkirm.className = btnSolo.className || 'btn';
        btnSkirm.textContent = 'SKIRMISH (5 BOTÓW AI)';
        btnSkirm.style.background = 'linear-gradient(135deg, #1b6ca8, #38a6ff)';
        btnSkirm.style.borderColor = '#66e0ff';
        btnSkirm.style.marginTop = '6px';
        btnSolo.insertAdjacentElement('afterend', btnSkirm);
        btnSkirm.addEventListener('click', () => this._startSkirmish());
      }

      // 3. Dodaj suwaki głośności SFX i Muzyki pod suwakiem oświetlenia
      const lightInput = document.getElementById('input-light');
      if (lightInput && !document.getElementById('input-sfx')) {
        const parentRow = lightInput.closest('.form-row') || lightInput.parentElement;
        if (parentRow && parentRow.parentElement) {
          const sfxRow = document.createElement('div');
          sfxRow.className = 'form-row';
          sfxRow.innerHTML = `<label for="input-sfx">Głośność efektów (SFX): <span id="sfx-val">${Math.round(this.audio.sfxVol * 100)}%</span></label>
            <input type="range" id="input-sfx" min="0" max="1" step="0.05" value="${this.audio.sfxVol.toFixed(2)}" />`;

          const musRow = document.createElement('div');
          musRow.className = 'form-row';
          musRow.innerHTML = `<label for="input-music">Głośność muzyki: <span id="music-val">${Math.round(this.audio.musicVol * 100)}%</span></label>
            <input type="range" id="input-music" min="0" max="1" step="0.05" value="${this.audio.musicVol.toFixed(2)}" />`;

          parentRow.insertAdjacentElement('afterend', musRow);
          parentRow.insertAdjacentElement('afterend', sfxRow);

          document.getElementById('input-sfx').addEventListener('input', (e) => {
            this.audio.setSfxVolume(e.target.value);
            document.getElementById('sfx-val').textContent = Math.round(e.target.value * 100) + '%';
          });
          document.getElementById('input-music').addEventListener('input', (e) => {
            this.audio.setMusicVolume(e.target.value);
            document.getElementById('music-val').textContent = Math.round(e.target.value * 100) + '%';
          });

          // 4. Opcjonalne tryby (Perki, Medale), wybór skórki broni oraz przycisk Profil / Rekordy
          if (this.progression && !document.getElementById('cz-opt-panel')) {
            const optBox = document.createElement('div');
            optBox.id = 'cz-opt-panel';
            optBox.className = 'cz-opt-panel';
            optBox.innerHTML = `
              <div class="cz-opt-title">OPCJE ROZGRYWKI (WSZYSTKO OPCJONALNE)</div>
              <label class="cz-toggle-row">
                <span>Karty Perków między falami (Solo)</span>
                <input type="checkbox" id="opt-perks" ${this.progression.options.perksEnabled ? 'checked' : ''} />
              </label>
              <label class="cz-toggle-row">
                <span>Medale bojowe i Combo na ekranie</span>
                <input type="checkbox" id="opt-medals" ${this.progression.options.medalsEnabled ? 'checked' : ''} />
              </label>
              <label class="cz-toggle-row" title="Wczytuje shadery wybuchów, rakiet i dymu wcześniej, żeby uniknąć przycięcia przy 1. strzale">
                <span>Wstępne wczytywanie efektów (bez lagów)</span>
                <input type="checkbox" id="opt-preload" ${this.preloadEffects ? 'checked' : ''} />
              </label>
              <label class="cz-toggle-row" title="Opcjonalnie: automatyczny strzał, gdy celownik najedzie na wroga, bota lub gracza">
                <span>Auto-Fire (strzał przy namierzeniu wroga)</span>
                <input type="checkbox" id="opt-autofire" ${(this.mobile && this.mobile.autoFire) ? 'checked' : ''} />
              </label>
              <div class="form-row" style="margin:2px 0 0;">
                <label for="select-touch-mode" style="font-size:12px;">Sterowanie dotykowe (telefon / tablet):</label>
                <select id="select-touch-mode">
                  <option value="auto">Automatyczne (na ekranach dotykowych)</option>
                  <option value="on">Włączone zawsze (także do testu)</option>
                  <option value="off">Wyłączone (tylko mysz i klawiatura)</option>
                </select>
              </div>
              <div class="form-row" style="margin:2px 0 0;">
                <label for="input-touch-sens" style="font-size:12px;">Czułość dotyku: <span id="touch-sens-val">${this.mobile ? this.mobile.touchSensitivity.toFixed(1) : '1.2'}</span></label>
                <input type="range" id="input-touch-sens" min="0.4" max="2.6" step="0.1" value="${this.mobile ? this.mobile.touchSensitivity.toFixed(1) : '1.2'}" />
              </div>
              <div class="form-row" style="margin:2px 0 0;">
                <label for="select-skin" style="font-size:12px;">Skórka broni (wszystkie tryby):</label>
                <select id="select-skin"></select>
              </div>
              <div style="display:flex; gap:6px; margin-top:2px;">
                <button type="button" id="btn-profile" class="cz-prof-btn" style="flex:1;border-color:#ffd238;color:#ffd238;">
                  🏆 PROFIL I REKORDY
                </button>
                <button type="button" id="btn-warmup" class="cz-prof-btn" style="border-color:#5ceeff;color:#5ceeff;" title="Ręcznie skompiluj shadery i efekty na GPU">
                  ⚡ WCZYTAJ EFEKTY
                </button>
              </div>
            `;
            musRow.insertAdjacentElement('afterend', optBox);

            this._refreshSkinDropdown();

            document.getElementById('opt-perks').addEventListener('change', (e) => {
              this.progression.setOption('perksEnabled', Boolean(e.target.checked));
            });
            document.getElementById('opt-medals').addEventListener('change', (e) => {
              this.progression.setOption('medalsEnabled', Boolean(e.target.checked));
            });
            const optPreload = document.getElementById('opt-preload');
            if (optPreload) {
              optPreload.addEventListener('change', (e) => {
                this.preloadEffects = Boolean(e.target.checked);
                try { localStorage.setItem('cargo_preload_effects', String(this.preloadEffects)); } catch (err) {}
                if (this.preloadEffects) this._warmupEffects(true);
              });
            }
            const optAutoFire = document.getElementById('opt-autofire');
            if (optAutoFire && this.mobile) {
              optAutoFire.checked = this.mobile.autoFire;
              optAutoFire.addEventListener('change', (e) => {
                this.mobile.setAutoFire(Boolean(e.target.checked));
              });
            }
            const selTouch = document.getElementById('select-touch-mode');
            if (selTouch && this.mobile) {
              selTouch.value = this.mobile.mode;
              selTouch.addEventListener('change', (e) => {
                this.mobile.setMode(e.target.value);
              });
            }
            const inpTouchSens = document.getElementById('input-touch-sens');
            if (inpTouchSens && this.mobile) {
              inpTouchSens.addEventListener('input', (e) => {
                this.mobile.setTouchSensitivity(e.target.value);
                const lbl = document.getElementById('touch-sens-val');
                if (lbl) lbl.textContent = parseFloat(e.target.value).toFixed(1);
              });
            }
            const btnWarmup = document.getElementById('btn-warmup');
            if (btnWarmup) {
              btnWarmup.addEventListener('click', () => this._warmupEffects(true));
            }
            document.getElementById('select-skin').addEventListener('change', (e) => {
              const sid = e.target.value;
              if (this.progression.isSkinUnlocked(sid)) {
                this.progression.setOption('selectedSkin', sid);
                if (this.weapons && this.weapons.applySkin) this.weapons.applySkin(sid);
                this._updateLoadoutPreview();
              } else {
                this._refreshSkinDropdown();
              }
            });
            document.getElementById('btn-profile').addEventListener('click', () => {
              this.progression.openProfileModal((skinId) => {
                if (this.weapons && this.weapons.applySkin) this.weapons.applySkin(skinId);
                this._refreshSkinDropdown();
                this._updateLoadoutPreview();
              });
            });
          }
        }
      }

      // 5. Rozszerz i przebuduj okno menu na szeroki układ 3-kolumnowy bez paska przewijania!
      this._upgradeMenuLayout();
    }

    // =========================================================
    // SZEROKIE OKNO MENU (3 KOLUMNY — BEZ PASKA PRZEWIJANIA)
    // =========================================================
    _upgradeMenuLayout() {
      const menu = document.getElementById('main-menu');
      if (!menu || document.getElementById('cz-menu-grid')) return;

      if (!document.getElementById('cz-wide-menu-css')) {
        const st = document.createElement('style');
        st.id = 'cz-wide-menu-css';
        st.textContent = `
          #main-menu {
            padding: 14px !important;
            overflow-y: auto !important;
          }
          #main-menu > .cz-wide-card {
            width: min(1160px, 96vw) !important;
            max-width: 1180px !important;
            max-height: 94vh !important;
            padding: 16px 22px 14px !important;
            overflow-y: auto !important;
            box-sizing: border-box !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 10px !important;
          }
          #main-menu .cz-wide-card h1 {
            margin: 0 0 2px !important;
            font-size: 28px !important;
            line-height: 1.1 !important;
            text-align: center !important;
          }
          #main-menu .cz-wide-card > p,
          #main-menu .cz-wide-card .subtitle {
            margin: 0 0 4px !important;
            text-align: center !important;
            font-size: 13px !important;
          }
          #cz-menu-grid {
            display: grid;
            grid-template-columns: 1.02fr 1.18fr 0.96fr;
            gap: 14px;
            align-items: start;
            width: 100%;
          }
          @media (max-width: 980px) {
            #cz-menu-grid { grid-template-columns: 1fr 1fr; }
          }
          @media (max-width: 680px) {
            #cz-menu-grid { grid-template-columns: 1fr; }
          }
          .cz-menu-col {
            background: rgba(10, 15, 24, 0.64);
            border: 1px solid rgba(120, 155, 195, 0.24);
            border-radius: 8px;
            padding: 12px 14px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            min-width: 0;
          }
          .cz-col-hdr {
            font-family: monospace, sans-serif;
            font-size: 12px;
            font-weight: 900;
            letter-spacing: 1.4px;
            color: #ffaa38;
            border-bottom: 1px solid rgba(255, 170, 56, 0.28);
            padding-bottom: 5px;
            margin-bottom: 2px;
          }
          .cz-menu-col .form-row {
            margin: 0 !important;
            display: flex;
            flex-direction: column;
            gap: 3px;
          }
          .cz-menu-col label {
            font-size: 12px !important;
            margin: 0 !important;
          }
          .cz-menu-col input[type="text"],
          .cz-menu-col select {
            width: 100% !important;
            box-sizing: border-box !important;
            padding: 6px 8px !important;
            font-size: 13px !important;
          }
          .cz-menu-col input[type="range"] {
            width: 100% !important;
            margin: 2px 0 !important;
          }
          .cz-menu-col button {
            width: 100% !important;
            margin: 0 !important;
            padding: 9px 12px !important;
            font-size: 13px !important;
            box-sizing: border-box !important;
          }
          #cz-menu-grid #map-desc {
            font-size: 11.5px !important;
            line-height: 1.38 !important;
            margin: 2px 0 !important;
            padding: 7px 9px !important;
            background: rgba(6, 10, 18, 0.55);
            border-radius: 5px;
            border-left: 3px solid #ff9922;
          }
          #cz-menu-grid #color-picker {
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin: 2px 0 !important;
          }
          #cz-menu-grid .cz-opt-panel {
            margin-top: 2px !important;
            padding: 8px 10px !important;
            gap: 6px !important;
          }
          #cz-menu-grid .cz-toggle-row {
            font-size: 12px !important;
          }
          #cz-menu-grid #net-status {
            font-size: 11.5px !important;
            margin: 2px 0 0 !important;
            padding: 6px 8px !important;
            border-radius: 4px;
            background: rgba(6, 10, 18, 0.52);
            text-align: center;
          }
          .cz-btn-pair {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
          }
          .cz-keys-strip {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 10px 16px;
            padding: 7px 12px;
            background: rgba(8, 12, 20, 0.62);
            border: 1px solid rgba(100, 130, 165, 0.22);
            border-radius: 6px;
            font-family: monospace, sans-serif;
            font-size: 11.5px;
            color: #b7c8dd;
          }
          .cz-keys-strip b { color: #5ceeff; }

          #cz-preload-overlay {
            position: fixed; inset: 0; background: rgba(5, 9, 16, 0.84); backdrop-filter: blur(4px);
            display: none; align-items: center; justify-content: center; z-index: 200;
            font-family: monospace, sans-serif; color: #e8f1fc;
          }
          #cz-preload-overlay.open { display: flex; }
          .cz-preload-box {
            width: min(440px, 90vw); background: #0f1624; border: 2px solid #5ceeff;
            border-radius: 10px; padding: 20px 24px; text-align: center;
            box-shadow: 0 0 32px rgba(92, 238, 255, 0.28);
          }
          .cz-preload-title { font-size: 16px; font-weight: 900; color: #5ceeff; letter-spacing: 1.4px; margin-bottom: 6px; }
          .cz-preload-step { font-size: 12px; color: #b9cbe0; margin-bottom: 12px; min-height: 18px; }
          .cz-preload-bar { width: 100%; height: 11px; background: #1a2436; border-radius: 6px; overflow: hidden; }
          .cz-preload-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #38a6ff, #66ff99); transition: width 0.12s ease; }
        `;
        document.head.appendChild(st);
      }

      // Znajdź główną kartę wewnątrz #main-menu
      const card = (menu.children.length === 1 && menu.firstElementChild.tagName === 'DIV')
        ? menu.firstElementChild
        : menu;
      card.classList.add('cz-wide-card');

      // Pomocnik bezpiecznie odnajdujący kontener (.form-row lub sam element), pilnując by nie przenieść całej karty
      const grabNode = (id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const row = el.closest('.form-row');
        if (row && row !== card && row !== menu && !row.contains(card)) {
          // Nie przenoś całego #cz-opt-panel, gdy szukamy select-skin w jego wnętrzu
          if (id !== 'select-skin' || !row.closest('#cz-opt-panel')) return row;
        }
        return el;
      };

      const grid = document.createElement('div');
      grid.id = 'cz-menu-grid';

      const col1 = document.createElement('div');
      col1.className = 'cz-menu-col';
      col1.innerHTML = '<div class="cz-col-hdr">1. PROFIL I ARENA</div>';

      const col2 = document.createElement('div');
      col2.className = 'cz-menu-col';
      col2.innerHTML = '<div class="cz-col-hdr">2. GRAFIKA, AUDIO I OPCJE</div>';

      const col3 = document.createElement('div');
      col3.className = 'cz-menu-col';
      col3.innerHTML = '<div class="cz-col-hdr">3. START GRY I TURNIEJ</div>';

      grid.append(col1, col2, col3);

      // Kolumna 1: Profil gracza, podgląd ekwipunku (pancerz + skórka) i wybór areny
      for (const id of ['input-nick', 'color-picker', 'select-map', 'map-desc']) {
        const n = grabNode(id);
        if (n && n !== card && n !== menu) col1.appendChild(n);
      }
      const prevBox = document.createElement('div');
      prevBox.id = 'cz-loadout-preview';
      prevBox.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 10px;background:rgba(6,11,20,0.68);border:1px solid rgba(92,238,255,0.28);border-radius:6px;font-family:monospace,sans-serif;';
      prevBox.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <div id="cz-prev-armor-chip" style="width:30px;height:30px;border-radius:6px;border:2px solid #fff;box-shadow:0 0 12px #38d4ff66;flex-shrink:0;position:relative;overflow:hidden;">
            <div style="position:absolute;left:5px;right:5px;top:9px;height:6px;background:#ffffffcc;border-radius:2px;"></div>
          </div>
          <div style="min-width:0;">
            <div style="font-size:10px;color:#8fa6c2;letter-spacing:0.6px;">EXO-RANGER</div>
            <div id="cz-prev-armor-name" style="font-size:12px;font-weight:bold;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">—</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div id="cz-prev-skin-chip" style="width:30px;height:30px;border-radius:6px;border:2px solid #ffd238;flex-shrink:0;"></div>
          <div style="min-width:0;">
            <div style="font-size:10px;color:#8fa6c2;letter-spacing:0.6px;">SKÓRKA BRONI</div>
            <div id="cz-prev-skin-name" style="font-size:12px;font-weight:bold;color:#ffd238;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Stal CNC</div>
          </div>
        </div>
      `;
      col1.appendChild(prevBox);
      this._updateLoadoutPreview();

      // Kolumna 2: Grafika, czułość, światło, dźwięk i panel opcjonalnych trybów
      for (const id of ['select-quality', 'select-difficulty', 'input-sens', 'input-light', 'input-sfx', 'input-music', 'cz-opt-panel']) {
        const n = grabNode(id);
        if (n && n !== card && n !== menu) col2.appendChild(n);
      }

      // Kolumna 3: Przyciski startowe i ustawienia pokoju Turnieju P2P
      for (const id of ['btn-resume', 'btn-solo', 'btn-skirmish', 'input-room', 'select-limit']) {
        const n = grabNode(id);
        if (n && n !== card && n !== menu) col3.appendChild(n);
      }
      const btnHost = document.getElementById('btn-host');
      const btnJoin = document.getElementById('btn-join');
      if (btnHost || btnJoin) {
        const pair = document.createElement('div');
        pair.className = 'cz-btn-pair';
        if (btnHost) pair.appendChild(btnHost);
        if (btnJoin) pair.appendChild(btnJoin);
        col3.appendChild(pair);
      }
      const netStatus = document.getElementById('net-status');
      if (netStatus && netStatus !== card) col3.appendChild(netStatus);

      // Wstaw siatkę pod nagłówkiem/tytułem, a puste stare kontenery ukryj
      const firstHeader = card.querySelector('h1, .menu-title, header');
      if (firstHeader && firstHeader.nextElementSibling && firstHeader.nextElementSibling.tagName === 'P') {
        firstHeader.nextElementSibling.insertAdjacentElement('afterend', grid);
      } else if (firstHeader) {
        firstHeader.insertAdjacentElement('afterend', grid);
      } else {
        card.appendChild(grid);
      }

      // Pasek szybkiego podglądu sterowania u dołu karty menu
      const keysStrip = document.createElement('div');
      keysStrip.className = 'cz-keys-strip';
      keysStrip.innerHTML = `
        <span><b>WASD</b> Ruch</span>
        <span><b>LPM</b> Ogień</span>
        <span><b>PPM</b> Alt-Fire / Zoom</span>
        <span><b>Q / E</b> Dash</span>
        <span><b>Spacja</b> Skok / Bunny-Hop</span>
        <span><b>C / X</b> Kucanie (trzymaj / przełącz)</span>
        <span><b>F</b> Latarka</span>
        <span><b>V</b> Kamera 1./3. os.</span>
        <span><b>1–5</b> Bronie</span>
        <span><b>Tab</b> Tabela</span>
      `;
      grid.insertAdjacentElement('afterend', keysStrip);

      // Ukryj pozostałe puste kontenery (stare sekcje po przeniesieniu elementów)
      Array.from(card.children).forEach((ch) => {
        if (ch === grid || ch === keysStrip || ch === firstHeader) return;
        if (ch.tagName === 'P' && ch.textContent.trim().length > 0) return;
        if (ch.tagName === 'H1' || ch.tagName === 'H2' || ch.tagName === 'HEADER') return;
        if (!ch.querySelector('input, select, button, canvas') && ch.textContent.trim().length < 28) {
          ch.style.display = 'none';
        }
      });
    }

    // =========================================================
    // WSTĘPNE WCZYTYWANIE EFEKTÓW I KOMPILACJA SHADERÓW GPU (ZERO LAGÓW PRZY 1. RAKIECIE!)
    // =========================================================
    async _warmupEffects(force = false) {
      if (this._warmupRunning) return;
      if (!force && !this.preloadEffects) return;
      this._warmupRunning = true;

      let ov = document.getElementById('cz-preload-overlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'cz-preload-overlay';
        ov.innerHTML = `
          <div class="cz-preload-box">
            <div class="cz-preload-title">WCZYTYWANIE EFEKTÓW I SHADERÓW GPU</div>
            <div class="cz-preload-step" id="cz-preload-step">Przygotowanie zasobów...</div>
            <div class="cz-preload-bar"><div class="cz-preload-fill" id="cz-preload-fill"></div></div>
          </div>
        `;
        document.body.appendChild(ov);
      }
      const stepEl = ov.querySelector('#cz-preload-step');
      const fillEl = ov.querySelector('#cz-preload-fill');
      const setProg = (pct, txt) => {
        if (fillEl) fillEl.style.width = pct + '%';
        if (stepEl) stepEl.textContent = txt;
      };
      const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 16)));

      ov.classList.add('open');
      setProg(12, '1/4 — Generowanie tekstur rakiet, osmaleń i dymu...');
      await nextFrame();

      try {
        // Krok 1: Tekstury proceduralne broni, rakiet, decali, dymu i krwi
        if (this.weapons && this.weapons.warmupTextures) this.weapons.warmupTextures();
        this._getBloodDecalTexture();

        setProg(42, '2/4 — Rozgrzewanie cząsteczek, wybuchów i wiązek...');
        await nextFrame();

        // Krok 2: Kompilacja shaderów cząsteczek i wybuchów
        if (this.particles && this.particles.warmup) {
          this.particles.warmup(this.renderer, this.camera);
        }

        setProg(72, '3/4 — Kompilacja shaderów broni, rakiet i świateł PBR...');
        await nextFrame();

        // Krok 3: Kompilacja shaderów wszystkich broni, pocisków, łusek i decali
        if (this.weapons && this.weapons.warmupShaders) {
          this.weapons.warmupShaders(this.renderer);
        }

        setProg(92, '4/4 — Rozgrzewanie potoku HDR Bloom i filtra ekranu...');
        await nextFrame();

        // Krok 4: Jedna pełna klatka przez EffectComposer (kompiluje UnrealBloomPass + ShaderPass)
        if (this.composer && this.bloomEnabled) {
          this.composer.render(0.016);
        } else {
          this.renderer.render(this.scene, this.camera);
        }
        this._warmedMaps.add(this.currentMapId);

        setProg(100, 'Gotowe! Efekty bojowe załadowane.');
        await new Promise((r) => setTimeout(r, 180));
      } catch (err) {
        console.warn('Błąd podczas wstępnego wczytywania efektów:', err);
      } finally {
        ov.classList.remove('open');
        this._warmupRunning = false;
      }
    }

    _setDifficulty(level) {
      const lvl = (level === 'easy' || level === 'nightmare') ? level : 'normal';
      this.difficulty = lvl;
      if (this.enemies && this.enemies.setDifficulty) this.enemies.setDifficulty(lvl);
      if (this.bots && this.bots.setDifficulty) this.bots.setDifficulty(lvl);
      try { localStorage.setItem('cargo_difficulty', lvl); } catch (e) {}
    }

    _updateLoadoutPreview() {
      const aChip = document.getElementById('cz-prev-armor-chip');
      const aName = document.getElementById('cz-prev-armor-name');
      const sChip = document.getElementById('cz-prev-skin-chip');
      const sName = document.getElementById('cz-prev-skin-name');
      if (!aChip || !sChip) return;

      const armorObj = (Quake.CONFIG && Quake.CONFIG.ARMOR_COLORS)
        ? Quake.CONFIG.ARMOR_COLORS.find((c) => c.hex === this.profile.color)
        : null;
      aChip.style.background = `linear-gradient(145deg, ${this.profile.color}, #18202c)`;
      aChip.style.boxShadow = `0 0 12px ${this.profile.color}88`;
      if (aName) aName.textContent = armorObj ? armorObj.name : this.profile.color;

      const skinId = (this.progression && this.progression.options.selectedSkin) ? this.progression.options.selectedSkin : 'cnc';
      const skinObj = (Quake.WEAPON_SKINS) ? Quake.WEAPON_SKINS.find((s) => s.id === skinId) : null;
      const swCol = skinObj ? skinObj.swatch : '#525d6e';
      sChip.style.background = `linear-gradient(135deg, #ffffff44 0%, ${swCol} 45%, #11151d 100%)`;
      sChip.style.boxShadow = `0 0 10px ${swCol}77`;
      if (sName) sName.textContent = skinObj ? skinObj.name : 'Stal CNC';
    }

    _refreshSkinDropdown() {
      const sel = document.getElementById('select-skin');
      if (!sel || !this.progression || !Quake.WEAPON_SKINS) return;
      sel.innerHTML = '';
      for (const s of Quake.WEAPON_SKINS) {
        const unlocked = this.progression.isSkinUnlocked(s.id);
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.disabled = !unlocked;
        opt.textContent = unlocked ? s.name : `🔒 ${s.name} (${s.reqText})`;
        if (this.progression.options.selectedSkin === s.id) opt.selected = true;
        sel.appendChild(opt);
      }
    }

    _getPerkMods() {
      if (!this.progression) {
        return {
          noSelfBlastDamage: false, rocketJumpBoost: 1.0, extraAirJumps: 0,
          vampHeal: 0, fireRateMult: 1.0, plasmaHeatMult: 1.0, plasmaCoolMult: 1.0,
          empCdMult: 1.0, extraDashCharges: 0, dashRegenMult: 1.0,
          bonusMaxArmor: 0, waveArmorRefill: 0, chainBlast: false
        };
      }
      return this.progression.getModifiers(this.mode === 'solo');
    }

    _syncPerkModsToSystems() {
      const mods = this._getPerkMods();
      if (this.weapons && this.weapons.setPerkModifiers) {
        this.weapons.setPerkModifiers(mods);
      }
      return mods;
    }

    _triggerChainBlast(originPos, excludeEnemy) {
      const radius = 5.6;
      if (this.particles && this.particles.spawnExplosion) {
        this.particles.spawnExplosion(originPos, 0xc77dff, radius);
      } else if (this.particles && this.particles.spawnBurst) {
        this.particles.spawnBurst(originPos, 0xc77dff, 22, 10.0);
      }
      if (this.audio && this.audio.playExplosion) {
        this.audio.playExplosion(originPos, 0.72);
      }
      if (this.mode === 'solo' && this.enemies) {
        for (const other of this.enemies.enemies) {
          if (!other.alive || other === excludeEnemy) continue;
          const d = originPos.distanceTo(other.pos);
          if (d <= radius) {
            const push = other.pos.clone().sub(originPos).normalize();
            this.enemies.damageEnemy(other, Math.round(58 * (1 - d / (radius * 1.2))), (k) => {
              this._onEnemyKilledHook(k, 'chain', false);
            }, push);
          }
        }
      }
    }

    _onEnemyKilledHook(killed, causeRole = 'hitscan', viaExplosionEnv = false) {
      if (!killed) return;
      const mods = this._getPerkMods();

      if (killed.basePos) {
        this._spawnBloodDecal(killed.basePos, 1.45 + Math.random() * 0.45);
      }
      this.player.score += killed.def.score;

      // Perk: Wampiryzm (+HP za zabójstwo)
      if (mods.vampHeal > 0 && this.player.alive) {
        this.player.hp = Math.min(Quake.CONFIG.PLAYER.MAX_HEALTH, this.player.hp + mods.vampHeal);
      }

      // Medale, XP i odblokowania skórek
      if (this.progression) {
        const isAirborne = Boolean(killed.flying || killed.pouncing || killed._aiAirVel);
        const bonus = this.progression.registerKill(
          { isAirborne, viaExplosionEnv, isBot: false },
          () => this._refreshSkinDropdown()
        );
        if (bonus > 0) this.player.score += bonus;
        this.progression.recordSoloProgress(this.currentMapId, this.enemies.wave, this.player.score, () => this._refreshSkinDropdown());
      }

      // Perk: Łańcuchowa Detonacja (przy zabiciu rakietą, granatem, railgunem lub wybuchem — bez nieskończonej pętli!)
      if (mods.chainBlast && causeRole !== 'chain' && (causeRole === 'rocket' || causeRole === 'grenade' || causeRole === 'rail' || viaExplosionEnv)) {
        this._triggerChainBlast(killed.pos.clone(), killed);
      }
    }

    _bindEvents() {
      window.addEventListener('resize', () => this._onResize());

      document.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;

        // Klawisze 1-3 podczas wyboru karty perku między falami
        if (this.perkChoosing && this.progression && this.progression.pickerVisible) {
          if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
            e.preventDefault();
            this.progression.choosePerkIndex(Number(e.code.replace('Digit', '')) - 1);
          }
          return;
        }

        if (!this.isPlaying || this.paused || this.roundOver || this.perkChoosing) return;

        if (e.code === 'Space') {
          e.preventDefault();
          // Perk: Podwójny Skok w powietrzu (tylko przy świeżym wciśnięciu Spacji)
          if (!e.repeat && this.player.alive && !this.player.grounded && this.player.airJumpsLeft > 0) {
            this.player.airJumpsLeft -= 1;
            this.player.vel.y = Math.max(this.player.vel.y * 0.25, Quake.CONFIG.PLAYER.JUMP_FORCE * 0.96);
            this.player.dashActiveTimer = Math.max(this.player.dashActiveTimer, 0.08);
            if (this.audio && this.audio.playDash) this.audio.playDash();
            else if (this.audio && this.audio.playJump) this.audio.playJump();
            if (this.weapons) this.weapons.fovKick = Math.max(this.weapons.fovKick, 2.2);
          }
        }
        if (e.code === 'KeyF' && !e.repeat) {
          this._toggleFlashlight();
        }
        if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat && this.player.alive) {
          this._triggerDash();
        }
        if (e.code === 'KeyV' && !e.repeat) {
          this._toggleThirdPerson();
        }
        if (e.code === 'KeyX' && !e.repeat && this.player.alive) {
          this.player.crouchToggle = !this.player.crouchToggle;
        }
        if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
          const slot = Number(e.code.replace('Digit', ''));
          this.weapons.selectWeapon(slot);
          this._updateWeaponUI();
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          document.getElementById('scoreboard').classList.remove('hidden');
        }
      });

      document.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        if (e.code === 'Tab') {
          document.getElementById('scoreboard').classList.add('hidden');
        }
      });

      document.addEventListener('wheel', (e) => {
        if (!this.isPlaying || this.paused || this.roundOver || this.perkChoosing) return;
        let next = this.weapons.currentSlot + (e.deltaY > 0 ? 1 : -1);
        if (next > 5) next = 1;
        if (next < 1) next = 5;
        this.weapons.selectWeapon(next);
        this._updateWeaponUI();
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      document.addEventListener('mousedown', (e) => {
        // NIGDY nie blokuj kursora ani nie strzelaj, gdy otwarte jest okno końca gry, wybór perków, tryb dotykowy lub kliknięto UI!
        if (!this.isPlaying || this.paused || this.roundOver || this.perkChoosing) return;
        if (this.isTouchActive()) return;
        if (e.target !== this.canvas) return;
        if (e.button === 0) {
          this.mouseDown = true;
          if (document.pointerLockElement !== this.canvas) {
            this._requestPointerLockSafe();
          }
        } else if (e.button === 2 && this.player.alive) {
          this.rightMouseDown = true;
          const eyePos = this.player.pos.clone().add(new THREE.Vector3(0, this._getPlayerEyeHeight(), 0));
          const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
          const targets = this._collectTargets();
          if (this.weapons.altFire) {
            const didAlt = this.weapons.altFire(
              eyePos,
              forward,
              this.player.quadTimer > 0,
              targets,
              this.player.pos,
              (t, dmg, pt, role) => this._onTargetHit(t, dmg, pt, role),
              (netShot) => { if (this.mode === 'turniej') this.network.broadcast({ type: 'shoot', ...netShot }); },
              (msg, col) => this._showPickupToast(msg, col)
            );
            if (didAlt) this.crosshairSpread = Math.min(1.0, this.crosshairSpread + 0.55);
          }
        }
      });

      document.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseDown = false;
        if (e.button === 2) {
          this.rightMouseDown = false;
          if (this.weapons && this.weapons.setZoom) this.weapons.setZoom(false);
        }
      });

      document.addEventListener('mousemove', (e) => {
        if (document.pointerLockElement !== this.canvas || !this.isPlaying || this.paused || this.roundOver || this.perkChoosing) return;
        const zoomScale = (this.weapons && this.weapons.zoomFactor) ? (1 - this.weapons.zoomFactor * 0.55) : 1.0;
        const factor = 0.0022 * this.sensitivity * zoomScale;
        this.player.yaw -= e.movementX * factor;
        this.player.pitch = THREE.MathUtils.clamp(
          this.player.pitch - e.movementY * factor,
          -Math.PI * 0.46,
          Math.PI * 0.46
        );
      });

      document.addEventListener('pointerlockchange', () => {
        if (this.isTouchActive()) return;
        const locked = document.pointerLockElement === this.canvas;
        if (!locked && this.isPlaying && !this.roundOver && !this.perkChoosing) {
          this.paused = true;
          this.mouseDown = false;
          document.getElementById('main-menu').classList.remove('hidden');
          document.getElementById('btn-resume').classList.remove('hidden');
        }
      });

      document.getElementById('select-map').addEventListener('change', (e) => {
        const selectedId = e.target.value;
        try { localStorage.setItem('cargo_map', selectedId); } catch (err) {}
        this._updateMapDesc(selectedId);
        this._loadMap(selectedId);
        this._respawnPlayer();
        if (this.preloadEffects && !this._warmedMaps.has(selectedId)) {
          setTimeout(() => this._warmupEffects(false), 80);
        }
      });

      document.getElementById('input-sens').addEventListener('input', (e) => {
        this.sensitivity = parseFloat(e.target.value);
        document.getElementById('sens-val').textContent = this.sensitivity.toFixed(1);
        try { localStorage.setItem('cargo_sens', this.sensitivity.toFixed(2)); } catch (err) {}
      });
      const nickEl = document.getElementById('input-nick');
      if (nickEl) {
        nickEl.addEventListener('input', (e) => {
          const val = e.target.value.trim();
          this.profile.nick = val || 'Ranger';
          try { localStorage.setItem('cargo_nick', this.profile.nick); } catch (err) {}
        });
      }
      const roomEl = document.getElementById('input-room');
      if (roomEl) {
        roomEl.addEventListener('input', (e) => {
          try { localStorage.setItem('cargo_room', e.target.value.trim()); } catch (err) {}
        });
      }
      const limitEl = document.getElementById('select-limit');
      if (limitEl) {
        limitEl.addEventListener('change', (e) => {
          try { localStorage.setItem('cargo_limit', e.target.value); } catch (err) {}
        });
      }

      const lightSlider = document.getElementById('input-light');
      if (lightSlider) {
        lightSlider.addEventListener('input', (e) => this.setLightStrength(e.target.value));
        lightSlider.addEventListener('change', (e) => this.setLightStrength(e.target.value));
      }

      document.getElementById('select-quality').addEventListener('change', (e) => {
        this._applyQuality(e.target.value);
        try { localStorage.setItem('cargo_quality', e.target.value); } catch (err) {}
      });

      document.getElementById('btn-solo').addEventListener('click', () => this._startSolo());
      document.getElementById('btn-host').addEventListener('click', () => this._startTurniej(true));
      document.getElementById('btn-join').addEventListener('click', () => this._startTurniej(false));
      document.getElementById('btn-resume').addEventListener('click', () => this._resumeGame());

      document.getElementById('btn-rematch').addEventListener('click', () => {
        if (this.mode === 'skirmish') {
          this._startSkirmish();
        } else if (this.network.isHost) {
          this.network.startRematch();
        } else {
          this._pushFeed('Oczekiwanie na rozpoczęcie nowej rundy przez Hosta...');
        }
      });

      document.getElementById('btn-victory-menu').addEventListener('click', () => {
        document.getElementById('victory-overlay').classList.add('hidden');
        document.getElementById('main-menu').classList.remove('hidden');
        const btnResume = document.getElementById('btn-resume');
        if (btnResume) btnResume.classList.add('hidden');
        this.isPlaying = false;
        this.paused = false;
        this.roundOver = false;
        this.perkChoosing = false;
        this.mouseDown = false;
        this.rightMouseDown = false;
      });
    }

    _applyQuality(q) {
      this.currentQuality = q || 'high';
      this.canvas.classList.remove('pixelated');
      if (this.currentQuality === 'high') {
        this.renderer.shadowMap.enabled = true;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.bloomEnabled = true;
        if (this.bloomPass) { this.bloomPass.enabled = true; this.bloomPass.strength = 0.55; }
        if (this.postPass) this.postPass.uniforms.uRetro.value = 0.0;
      } else if (this.currentQuality === 'medium') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(1);
        this.bloomEnabled = true;
        if (this.bloomPass) { this.bloomPass.enabled = true; this.bloomPass.strength = 0.36; }
        if (this.postPass) this.postPass.uniforms.uRetro.value = 0.0;
      } else if (this.currentQuality === 'retro') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(1);
        this.bloomEnabled = true; // Composer renderuje autentyczny shader Retro z ditheringiem Bayera 4x4!
        if (this.bloomPass) this.bloomPass.enabled = false;
        if (this.postPass) this.postPass.uniforms.uRetro.value = 1.0;
        this.canvas.classList.add('pixelated');
      }
      this._onResize();
    }

    _onResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setSize(w, h);
      }
      if (this.bloomPass && this.bloomPass.resolution) {
        this.bloomPass.resolution.set(w, h);
      }
      if (this.postPass && this.postPass.uniforms && this.postPass.uniforms.uResolution) {
        this.postPass.uniforms.uResolution.value.set(w, h);
      }
    }

    _readProfile() {
      const nick = document.getElementById('input-nick').value.trim();
      this.profile.nick = nick || 'Ranger';
    }

    _startSolo() {
      this._readProfile();
      this.audio.init();
      this.network.disconnect();
      this._clearRemotePlayers();

      const chosenMap = document.getElementById('select-map').value || Quake.CONFIG.DEFAULT_MAP;
      if (chosenMap !== this.currentMapId) {
        this._loadMap(chosenMap);
      }

      this.mode = 'solo';
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();

      this.perkChoosing = false;
      if (this.progression) this.progression.resetRun();
      this._syncPerkModsToSystems();
      if (this.bots) this.bots.clear();
      this.enemies.clear();
      this.enemies.spawnWave(1);
      const modeTag = (this.progression && this.progression.options.perksEnabled) ? ' [PERKI]' : ' [KLASYCZNY]';
      this._announce(`FALA 1${modeTag} — ${Quake.CONFIG.MAPS[this.currentMapId].name.toUpperCase()}`);
      this._enterArena();
    }

    async _startTurniej(asHost) {
      this._readProfile();
      this.audio.init();
      if (this.bots) this.bots.clear();
      this.enemies.clear();
      this._clearRemotePlayers();

      const chosenMap = document.getElementById('select-map').value || Quake.CONFIG.DEFAULT_MAP;
      if (asHost && chosenMap !== this.currentMapId) {
        this._loadMap(chosenMap);
      }

      const room = document.getElementById('input-room').value.trim() || Quake.CONFIG.DEFAULT_ROOM;
      const limit = parseInt(document.getElementById('select-limit').value, 10) || 10;

      const ok = asHost
        ? await this.network.hostTurniej(room, limit, this.currentMapId, this.profile)
        : await this.network.joinTurniej(room, this.profile);

      if (!ok) return;

      this.mode = 'turniej';
      this.perkChoosing = false;
      if (this.progression) this.progression.resetRun();
      this._syncPerkModsToSystems();
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();
      this._announce(`TURNIEJ: ${this.network.roomName.toUpperCase()}`);
      this._enterArena();
    }


    _startSkirmish() {
      this._readProfile();
      this.audio.init();
      this.network.disconnect();
      this._clearRemotePlayers();
      this.enemies.clear();

      const chosenMap = document.getElementById('select-map').value || Quake.CONFIG.DEFAULT_MAP;
      if (chosenMap !== this.currentMapId) {
        this._loadMap(chosenMap);
      }
      if (!this.bots && Quake.BotManager) {
        this.bots = new Quake.BotManager(this.scene, this.map, this.physics, this.particles, this.audio);
      }
      if (!this.bots) {
        this._pushFeed('Nie załadowano modułu bots.js!');
        return;
      }

      const limitSel = document.getElementById('select-limit');
      this.skirmishLimit = (limitSel && parseInt(limitSel.value, 10)) || 15;
      this.mode = 'skirmish';
      this.perkChoosing = false;
      if (this.progression) this.progression.resetRun();
      this._syncPerkModsToSystems();
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();

      this.bots.map = this.map;
      this.bots.spawnBots(5);
      this._updateSkirmishScoreboard();
      this._announce(`SKIRMISH FFA — CEL: ${this.skirmishLimit} PKT!`);
      this._enterArena();
    }

    _updateSkirmishScoreboard() {
      if (!this.bots) return;
      const roster = this.bots.getRoster(this.profile, this.player.score, this.player.deaths);
      roster.sort((a, b) => b.score - a.score || a.deaths - b.deaths);
      const tbody = document.getElementById('scoreboard-body');
      if (!tbody) return;
      tbody.innerHTML = '';
      roster.forEach((p, idx) => {
        const tr = document.createElement('tr');
        if (p.id === 'player') tr.className = 'sb-row-self';
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td><span class="player-dot" style="background:${p.color}"></span>${p.nick}</td>
          <td><strong>${p.score}</strong></td>
          <td>${p.deaths}</td>
          <td>${p.tag}</td>
        `;
        tbody.appendChild(tr);
      });
      const info = document.getElementById('sb-room-info');
      if (info) info.textContent = `SKIRMISH (BOTY AI) | LIMIT: ${this.skirmishLimit} PKT`;
    }

    _onCarExploded(carItem) {
      const radius = 8.5;
      const pos = carItem.pos;
      // Obrażenia obszarowe dla wrogów, botów, gracza i reakcja łańcuchowa beczek/innych aut!
      if (this.mode === 'solo' && this.enemies) {
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const d = pos.distanceTo(e.pos);
          if (d <= radius) {
            const push = e.pos.clone().sub(pos).normalize();
            this.enemies.damageEnemy(e, Math.round(135 * (1 - d / radius)), (killed) => {
              this._onEnemyKilledHook(killed, 'car', true);
              this._pushFeed(`Eksplozja auta zniszczyła: ${killed.def.name} (+${killed.def.score} pkt)`);
            }, push);
          }
        }
      } else if (this.mode === 'skirmish' && this.bots) {
        for (const b of this.bots.bots) {
          if (!b.alive) continue;
          const d = pos.distanceTo(b.pos);
          if (d <= radius) {
            this.bots.damageBot(b, Math.round(130 * (1 - d / radius)), 'player', this.profile.nick, this._getSkirmishCallbacks());
          }
        }
      }

      const selfDist = pos.distanceTo(this.player.pos);
      if (selfDist <= radius) {
        this._takeDamage(Math.round(85 * (1 - selfDist / radius)), 'Wybuch Samochodu', false, false, pos);
      }
      if (this.weapons && selfDist < 16) {
        this.weapons.shakeMag = Math.max(this.weapons.shakeMag, (1 - selfDist / 16) * 0.11);
      }

      // Reakcja łańcuchowa sąsiednich beczek i samochodów
      if (this.map && this.map.barrels) {
        this.map.barrels.forEach((other, idx) => {
          if (other.alive && pos.distanceTo(other.pos) < 6.5) {
            setTimeout(() => this._detonateBarrel(idx, true), 150);
          }
        });
      }
      if (this.map && this.map.destructibles) {
        for (const dItem of this.map.destructibles) {
          if (dItem !== carItem && dItem.alive && dItem.kind === 'car' && pos.distanceTo(dItem.pos) < 8.0) {
            setTimeout(() => {
              if (this.map && this.map.damageDestructible) {
                this.map.damageDestructible(dItem, 65, this.particles, this.audio, (c) => this._onCarExploded(c));
              }
            }, 220);
          }
        }
      }
    }

    _getSkirmishCallbacks() {
      return {
        onPlayerScore: (killedBot) => {
          this.player.score += 1;
          this._pushFeed(`Wyeliminowałeś bota: ${killedBot.nick} (+1 pkt)`);
          this._updateSkirmishScoreboard();
          if (this.progression) {
            this.progression.registerKill({ isBot: true, isAirborne: Boolean(killedBot.airVel) }, () => this._refreshSkinDropdown());
          }
          if (this.player.score >= this.skirmishLimit) {
            if (this.progression) this.progression.recordSkirmishWin(() => this._refreshSkinDropdown());
            this._showVictory(this.profile.nick, this.player.score);
          }
        },
        onBotKill: (killerBot, victimBot) => {
          this._pushFeed(`${killerBot.nick} wyeliminował ${victimBot.nick}`);
          this._updateSkirmishScoreboard();
          if (killerBot.score >= this.skirmishLimit) {
            this._showVictory(killerBot.nick, killerBot.score);
          }
        },
        onPlayerDamaged: (dmg, attackerNick, attackerPos, attackerBot) => {
          const wasAlive = this.player.alive;
          this._takeDamage(dmg, attackerNick, false, false, attackerPos);
          if (wasAlive && !this.player.alive && attackerBot) {
            attackerBot.score += 1;
            this._updateSkirmishScoreboard();
            if (attackerBot.score >= this.skirmishLimit) {
              this._showVictory(attackerBot.nick, attackerBot.score);
            }
          }
        },
        onFeed: (msg) => this._pushFeed(msg)
      };
    }

    isTouchActive() {
      return Boolean(this.mobile && this.mobile.isActive());
    }

    openPauseMenu() {
      if (!this.isPlaying || this.roundOver || this.perkChoosing) return;
      this.paused = true;
      this.mouseDown = false;
      this.rightMouseDown = false;
      if (this.mobile) this.mobile.resetInput();
      if (this.weapons && this.weapons.setZoom) this.weapons.setZoom(false);
      document.getElementById('main-menu').classList.remove('hidden');
      document.getElementById('btn-resume').classList.remove('hidden');
      if (this.mobile) this.mobile.updateVisibility();
    }

    triggerAirJump() {
      if (this.player.alive && !this.player.grounded && this.player.airJumpsLeft > 0) {
        this.player.airJumpsLeft -= 1;
        this.player.vel.y = Math.max(this.player.vel.y * 0.25, Quake.CONFIG.PLAYER.JUMP_FORCE * 0.96);
        this.player.dashActiveTimer = Math.max(this.player.dashActiveTimer, 0.08);
        if (this.audio && this.audio.playDash) this.audio.playDash();
        else if (this.audio && this.audio.playJump) this.audio.playJump();
        if (this.weapons) this.weapons.fovKick = Math.max(this.weapons.fovKick, 2.2);
      }
    }

    triggerAltFire() {
      if (!this.player.alive) return;
      const eyePos = this.player.pos.clone().add(new THREE.Vector3(0, this._getPlayerEyeHeight(), 0));
      const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
      const targets = this._collectTargets();
      if (this.weapons && this.weapons.altFire) {
        const didAlt = this.weapons.altFire(
          eyePos,
          forward,
          this.player.quadTimer > 0,
          targets,
          this.player.pos,
          (t, dmg, pt, role) => this._onTargetHit(t, dmg, pt, role),
          (netShot) => { if (this.mode === 'turniej') this.network.broadcast({ type: 'shoot', ...netShot }); },
          (msg, col) => this._showPickupToast(msg, col)
        );
        if (didAlt) this.crosshairSpread = Math.min(1.0, this.crosshairSpread + 0.55);
      }
    }

    _requestPointerLockSafe() {
      if (this.isTouchActive()) return;
      if (!this.canvas || !this.canvas.requestPointerLock) return;
      try {
        const p = this.canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    }

    _enterArena() {
      this.isPlaying = true;
      this.paused = false;
      this.roundOver = false;
      this.perkChoosing = false;
      document.getElementById('main-menu').classList.add('hidden');
      document.getElementById('victory-overlay').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      document.getElementById('crosshair').classList.remove('hidden');
      this._requestPointerLockSafe();
      this._updateHUD();
    }

    _resumeGame() {
      this.paused = false;
      document.getElementById('main-menu').classList.add('hidden');
      this._requestPointerLockSafe();
    }

    _clearRemotePlayers() {
      this.remotePlayers.forEach((rp) => rp.dispose());
      this.remotePlayers.clear();
    }

    _respawnPlayer() {
      const idx = Math.floor(Math.random() * this.map.spawnPoints.length);
      this.player.pos.copy(this.map.spawnPoints[idx]);
      this.player.vel.set(0, 0, 0);
      this.player.hp = Quake.CONFIG.PLAYER.MAX_HEALTH;
      this.player.armor = 50;
      this.player.alive = true;
      this.player.quadTimer = 0;
      this.player.jumpPadTimer = 0;
      this.player.crouching = false;
      this.player.crouchToggle = false;
      this.player.crouchLerp = 0;
      const pMods = this._getPerkMods();
      this.player.airJumpsLeft = pMods.extraAirJumps || 0;
      this.player.dashCharges = 2 + (pMods.extraDashCharges || 0);
      this.weapons.resetAmmo();
      this._updateWeaponUI();
    }

    _flashScreen(rgba) {
      const el = document.getElementById('screen-flash');
      el.style.background = rgba;
      setTimeout(() => { el.style.background = 'transparent'; }, 140);
    }

    _triggerHitmarker() {
      this.audio.playHitmarker();
      const hm = document.getElementById('hitmarker');
      hm.classList.add('active');
      clearTimeout(this._hmTimer);
      this._hmTimer = setTimeout(() => hm.classList.remove('active'), 110);
    }

    _announce(text) {
      const el = document.getElementById('center-announce');
      el.textContent = text;
      el.classList.remove('hidden');
      clearTimeout(this._annTimer);
      this._annTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    }

    _showPickupToast(text, colorHex) {
      let el = document.getElementById('pickup-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'pickup-toast';
        Object.assign(el.style, {
          position: 'fixed',
          left: '50%',
          bottom: '108px',
          transform: 'translateX(-50%)',
          padding: '8px 20px',
          borderRadius: '6px',
          background: 'rgba(10, 14, 22, 0.86)',
          fontFamily: 'monospace, sans-serif',
          fontSize: '18px',
          fontWeight: 'bold',
          letterSpacing: '1px',
          pointerEvents: 'none',
          zIndex: '45',
          transition: 'opacity 0.22s ease, transform 0.22s ease',
          opacity: '0'
        });
        document.body.appendChild(el);
      }

      el.textContent = text;
      el.style.color = '#ffffff';
      el.style.border = `2px solid ${colorHex}`;
      el.style.boxShadow = `0 0 18px ${colorHex}88`;
      el.style.textShadow = `0 0 10px ${colorHex}`;
      el.style.opacity = '1';
      el.style.transform = 'translateX(-50%) translateY(0px)';

      clearTimeout(this._pickupToastTimer);
      this._pickupToastTimer = setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(-50%) translateY(8px)';
      }, 1500);
    }

    _pushFeed(text) {
      const feed = document.getElementById('event-feed');
      const div = document.createElement('div');
      div.className = 'feed-item';
      div.textContent = text;
      feed.prepend(div);
      while (feed.children.length > 5) {
        feed.removeChild(feed.lastChild);
      }
      setTimeout(() => {
        if (div.parentNode === feed) feed.removeChild(div);
      }, 5000);
    }

    _takeDamage(amount, sourceNameOrId, isNetworkPlayer = false, bypassArmor = false, sourcePos = null) {
      if (!this.player.alive || this.roundOver) return;
      this.audio.playHurt();
      this._flashScreen(bypassArmor ? 'rgba(56, 160, 255, 0.42)' : 'rgba(210, 25, 10, 0.36)');
      this.chromaSpike = Math.min(1.0, this.chromaSpike + 0.85);
      this.hurtVignette = Math.min(1.0, this.hurtVignette + 0.78);
      if (this.thirdPerson && this.localAvatarRig && Quake.PlayerModelFactory) {
        Quake.PlayerModelFactory.triggerHit(this.localAvatarRig, this.player.armor > 0);
      }
      if (!bypassArmor) {
        this._pushDamageDirection(sourcePos, sourceNameOrId, isNetworkPlayer);
      }

      if (bypassArmor) {
        this.player.hp = 0;
      } else {
        const absorbed = Math.min(this.player.armor, Math.round(amount * 0.6));
        this.player.armor -= absorbed;
        this.player.hp -= (amount - absorbed);
      }

      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.player.alive = false;
        this.player.deaths += 1;
        if (this.progression) {
          this.progression.onPlayerDeath();
          if (this.mode === 'solo') {
            this.progression.recordSoloProgress(this.currentMapId, this.enemies.wave, this.player.score, () => this._refreshSkinDropdown());
          }
        }
        this.player.respawnTimer = Quake.CONFIG.PLAYER.RESPAWN_DELAY;
        this._announce(bypassArmor ? 'SPADŁEŚ W OTCHŁAŃ KOSMOSU!' : 'ZOSTAŁEŚ WYELIMINOWANY!');

        if (this.mode === 'turniej') {
          const killerId = isNetworkPlayer ? sourceNameOrId : this.network.myId;
          this.network.reportElimination(killerId, this.network.myId);
        } else {
          this._pushFeed(`Pokonał Cię: ${sourceNameOrId}`);
          if (this.mode === 'skirmish') this._updateSkirmishScoreboard();
        }
      }
    }

    _detonateBarrel(index, broadcast = true) {
      const b = this.map.barrels[index];
      if (!b || !b.alive) return;
      b.alive = false;
      b.mesh.visible = false;
      b.respawnTimer = 18;

      this.audio.playExplosion();
      if (this.particles.spawnExplosion) {
        this.particles.spawnExplosion(b.pos, 0xff5511, 6.5);
      } else {
        this.particles.spawnBurst(b.pos, 0xff5511, 26, 12);
      }

      if (broadcast && this.mode === 'turniej') {
        this.network.broadcast({ type: 'barrel', index });
      }

      const radius = 6.5;
      if (this.mode === 'solo') {
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const d = b.pos.distanceTo(e.pos);
          if (d <= radius) {
            const push = e.pos.clone().sub(b.pos).normalize();
            this.enemies.damageEnemy(e, Math.round(95 * (1 - d / radius)), (killed) => {
              this._onEnemyKilledHook(killed, 'barrel', true);
              this._pushFeed(`Wybuch beczki zniszczył: ${killed.def.name} (+${killed.def.score} pkt)`);
            }, push);
          }
        }
      }

      const selfDist = b.pos.distanceTo(this.player.pos);
      if (selfDist <= radius) {
        this._takeDamage(Math.round(70 * (1 - selfDist / radius)), 'Wybuchowa Beczka', false, false, b.pos);
      }

      this.map.barrels.forEach((other, idx) => {
        if (idx !== index && other.alive && b.pos.distanceTo(other.pos) < 5.0) {
          setTimeout(() => this._detonateBarrel(idx, broadcast), 120);
        }
      });
    }

    _collectTargets() {
      const list = [];
      if (this.mode === 'solo') {
        for (const e of this.enemies.enemies) {
          if (e.alive) list.push(e);
        }
      } else if (this.mode === 'skirmish' && this.bots) {
        for (const b of this.bots.bots) {
          if (b.alive) list.push(b);
        }
      } else if (this.mode === 'turniej') {
        this.remotePlayers.forEach((rp) => {
          if (rp.alive) list.push(rp);
        });
      }
      if (this.map && this.map.destructibles) {
        for (const d of this.map.destructibles) {
          if (d.alive) list.push(d);
        }
      }
      this.map.barrels.forEach((b, idx) => {
        if (b.alive) {
          list.push({
            kind: 'barrel',
            index: idx,
            pos: b.pos,
            radius: 0.75,
            alive: true
          });
        }
      });
      return list;
    }

    _onTargetHit(target, damage, hitPt, weaponRole = 'hitscan') {
      this._triggerHitmarker();
      if (target.kind === 'barrel') {
        const b = this.map.barrels[target.index];
        if (b && b.alive) {
          b.hp -= damage;
          if (b.hp <= 0) this._detonateBarrel(target.index, true);
        }
      } else if (target.kind === 'enemy') {
        const knockDir = hitPt ? target.pos.clone().sub(hitPt).normalize() : null;
        if (target.basePos) {
          this._spawnBloodDecal(target.basePos, 0.65 + Math.random() * 0.45);
        }
        this.enemies.damageEnemy(target, damage, (killed) => {
          this._onEnemyKilledHook(killed, weaponRole, false);
          this._pushFeed(`Wyeliminowano: ${killed.def.name} (+${killed.def.score} pkt)`);
        }, knockDir);
      } else if (target.kind === 'bot' && this.bots) {
        if (target.basePos) this._spawnBloodDecal(target.basePos, 0.70);
        this.bots.damageBot(target, damage, 'player', this.profile.nick, this._getSkirmishCallbacks());
      } else if ((target.kind === 'car' || target.kind === 'lamp' || target.kind === 'glass' || target.kind === 'fusebox' || target.kind === 'prop') && this.map && this.map.damageDestructible) {
        const destroyed = this.map.damageDestructible(target, damage, this.particles, this.audio, (car) => this._onCarExploded(car));
        if (destroyed && target.kind === 'fusebox') {
          this._showPickupToast('BEZPIECZNIKI ZNISZCZONE — ZGASŁA SEKCJA ŚWIATEŁ!', '#ffaa33');
        }
      } else if (target.kind === 'player') {
        this.network.broadcast({
          type: 'hit',
          targetId: target.id,
          attackerId: this.network.myId,
          damage
        });
      }
    }

    _onRemoteState(msg) {
      let rp = this.remotePlayers.get(msg.id);
      if (!rp) {
        rp = new Quake.RemotePlayer(this.scene, msg.id, msg.nick, msg.color);
        this.remotePlayers.set(msg.id, rp);
      }
      rp.applyNetworkState(msg);
    }

    _onRemoteShoot(msg) {
      const rp = this.remotePlayers.get(msg.id);
      if (rp && rp.triggerShoot) rp.triggerShoot(msg.slot);

      const w = Quake.CONFIG.WEAPONS[msg.slot];
      if (!w) return;
      const orig = new THREE.Vector3().fromArray(msg.origin);
      const dir = new THREE.Vector3().fromArray(msg.dir);

      if (w.type === 'hitscan' || w.type === 'rail') {
        const end = msg.end ? new THREE.Vector3().fromArray(msg.end) : orig.clone().addScaledVector(dir, 30);
        this.particles.spawnBeam(orig, end, w.color, w.type === 'rail' ? 0.08 : 0.02, w.type === 'rail' ? 0.4 : 0.12);
      } else if (w.type === 'projectile') {
        this.weapons.spawnProjectile(orig, dir, w, 1, false);
      }
    }

    _updateScoreboard(players, limit) {
      const sorted = [...players].sort((a, b) => b.score - a.score || a.deaths - b.deaths);
      const tbody = document.getElementById('scoreboard-body');
      tbody.innerHTML = '';

      sorted.forEach((p, idx) => {
        if (p.id === this.network.myId) {
          this.player.score = p.score;
          this.player.deaths = p.deaths;
        }
        const tr = document.createElement('tr');
        if (p.id === this.network.myId) tr.className = 'sb-row-self';
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td><span class="player-dot" style="background:${p.color}"></span>${p.nick}</td>
          <td><strong>${p.score}</strong></td>
          <td>${p.deaths}</td>
          <td>Online P2P</td>
        `;
        tbody.appendChild(tr);
      });

      document.getElementById('sb-room-info').textContent =
        `POKÓJ: ${this.network.roomName} | LIMIT: ${limit || this.network.scoreLimit} PKT`;
    }

    _showVictory(winnerNick, score) {
      this.roundOver = true;
      this.mouseDown = false;
      this.rightMouseDown = false;
      if (this.weapons && this.weapons.setZoom) this.weapons.setZoom(false);
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      document.getElementById('victory-title').textContent = `ZWYCIĘZCA: ${winnerNick.toUpperCase()}`;
      document.getElementById('victory-stats').textContent = this.mode === 'skirmish'
        ? `Osiągnięto limit ${score} Punktów w trybie Skirmish (Boty AI).`
        : `Osiągnięto limit ${score} Punktów w Turnieju "${this.network.roomName}".`;
      document.getElementById('victory-overlay').classList.remove('hidden');
    }

    _handleRematch() {
      this.roundOver = false;
      this.paused = false;
      this.perkChoosing = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();
      document.getElementById('victory-overlay').classList.add('hidden');
      this._announce('NOWA RUNDA TURNIEJU!');
      this._requestPointerLockSafe();
    }

    _updateWeaponUI() {
      document.querySelectorAll('.weapon-slot').forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.slot) === this.weapons.currentSlot);
      });
    }

    _updateHUD() {
      document.getElementById('hud-health').textContent = Math.max(0, Math.ceil(this.player.hp));
      document.getElementById('hud-armor').textContent = Math.max(0, Math.ceil(this.player.armor));
      document.getElementById('hud-ammo').textContent = this.weapons.getCurrentAmmo();
      document.getElementById('hud-score').textContent = this.player.score;

      const badge = document.getElementById('mode-badge');
      const dTag = this.difficulty === 'easy' ? 'ŁATWY' : (this.difficulty === 'nightmare' ? 'KOSZMAR' : 'NORM');
      if (this.mode === 'solo') {
        const pTag = (this.progression && this.progression.options.perksEnabled) ? 'PERKI' : 'KLASYCZNY';
        badge.textContent = `SOLO [${pTag} • ${dTag}] — FALA ${this.enemies.wave}`;
      } else if (this.mode === 'skirmish') {
        badge.textContent = `SKIRMISH [${dTag}] (CEL: ${this.skirmishLimit} PKT)`;
      } else if (this.mode === 'turniej') {
        badge.textContent = `TURNIEJ: ${this.network.roomName} (CEL: ${this.network.scoreLimit} PKT)`;
      }

      const quadBanner = document.getElementById('quad-banner');
      if (this.player.quadTimer > 0) {
        quadBanner.classList.remove('hidden');
        document.getElementById('quad-timer').textContent = this.player.quadTimer.toFixed(1);
      } else {
        quadBanner.classList.add('hidden');
      }

      const heatWrap = document.getElementById('plasma-heat-wrap');
      if (heatWrap) {
        if (this.weapons.currentSlot === 5 || this.weapons.plasmaHeat > 0.01) {
          heatWrap.classList.remove('hidden');
          heatWrap.classList.toggle('overheated', this.weapons.plasmaOverheated);
          const pct = Math.round(this.weapons.plasmaHeat * 100);
          document.getElementById('plasma-heat-fill').style.width = pct + '%';
          document.getElementById('plasma-heat-label').textContent = this.weapons.plasmaOverheated
            ? `PRZEGRZANIE LUFY! CHŁODZENIE (${this.weapons.plasmaLockTimer.toFixed(1)}s)`
            : `TEMPERATURA PLAZMY: ${pct}%`;
        } else {
          heatWrap.classList.add('hidden');
        }
      }
    }

    _drawMinimap() {
      const mc = document.getElementById('minimap');
      const ctx = mc.getContext('2d');
      const w = mc.width;
      const mapSize = (this.map && this.map.mapSize) ? this.map.mapSize : 164;
      const half = mapSize / 2;
      const scale = w / mapSize;

      if (this.map && this.map.drawMinimap) {
        this.map.drawMinimap(ctx, w);
      } else {
        ctx.fillStyle = '#120a07';
        ctx.fillRect(0, 0, w, w);
      }

      if (this.mode === 'solo') {
        ctx.fillStyle = '#ff4422';
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          ctx.fillRect((e.basePos.x + half) * scale - 2, (e.basePos.z + half) * scale - 2, 4, 4);
        }
      } else if (this.mode === 'skirmish' && this.bots) {
        for (const b of this.bots.bots) {
          if (!b.alive) continue;
          ctx.fillStyle = b.colorHex;
          ctx.beginPath();
          ctx.arc((b.basePos.x + half) * scale, (b.basePos.z + half) * scale, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (this.mode === 'turniej') {
        this.remotePlayers.forEach((rp) => {
          if (!rp.alive) return;
          ctx.fillStyle = rp.colorHex;
          ctx.beginPath();
          ctx.arc((rp.basePos.x + half) * scale, (rp.basePos.z + half) * scale, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      const px = (this.player.pos.x + half) * scale;
      const pz = (this.player.pos.z + half) * scale;
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-this.player.yaw);
      ctx.fillStyle = '#7ae582';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _loop(now) {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const elapsed = now / 1000;

      if (this.map) {
        this.map.update(dt, elapsed, this.camera.position, this.particles, this.audio, (car) => this._onCarExploded(car));
        // Zachowaj mnożnik siły oświetlenia również dla migoczących pochodni i latarń
        if (this.map.torchLights) {
          for (const t of this.map.torchLights) {
            if (t.light) t.light.intensity *= this.lightStrength;
          }
        }
        if (this.map.neonLights) {
          for (const n of this.map.neonLights) {
            if (n.light) n.light.intensity *= this.lightStrength;
          }
        }
      }

      this._updateAtmosphere(dt, elapsed);
      this.particles.update(dt);

      if (this.progression) {
        this.progression.update(dt);
        this.progression.updateActivePerksHUD(this.isPlaying && !this.paused && this.mode === 'solo');
      }

      if (this.isPlaying && !this.paused && !this.roundOver && !this.perkChoosing) {
        if (!this.player.alive) {
          this.player.respawnTimer -= dt;
          if (this.player.respawnTimer <= 0) {
            this._respawnPlayer();
          }
        } else {
          this._updatePlayerMovement(dt);
          if (this.player.quadTimer > 0) {
            this.player.quadTimer = Math.max(0, this.player.quadTimer - dt);
          }

          const manualFire = Boolean(this.mouseDown || (this.mobile && this.mobile.isActive() && this.mobile.state.firing));
          const checkAuto = Boolean(this.mobile && this.mobile.autoFire);
          if (manualFire || checkAuto) {
            const eyePos = this.player.pos.clone().add(new THREE.Vector3(0, this._getPlayerEyeHeight(), 0));
            const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
            const targets = this._collectTargets();
            const wantsFire = manualFire || (checkAuto && this.mobile.shouldAutoFire(dt, eyePos, forward, targets));

            if (wantsFire) {
              const fired = this.weapons.fire(
                eyePos,
                forward,
                this.player.quadTimer > 0,
                targets,
                (t, dmg, pt, role) => this._onTargetHit(t, dmg, pt, role),
                (netShot) => {
                  if (this.mode === 'turniej') {
                    this.network.broadcast({ type: 'shoot', ...netShot });
                  }
                },
                (hitCombatant) => {
                  if (this.progression) this.progression.registerRailShot(hitCombatant, () => this._refreshSkinDropdown());
                }
              );
              if (fired) {
                const slotKick = (this.weapons.currentSlot === 2 || this.weapons.currentSlot === 3 || this.weapons.currentSlot === 4) ? 0.68 : 0.24;
                this.crosshairSpread = Math.min(1.0, this.crosshairSpread + slotKick);
                if (this.thirdPerson && this.localAvatarRig && Quake.PlayerModelFactory) {
                  Quake.PlayerModelFactory.triggerMuzzle(this.localAvatarRig);
                }
              }
            }
          }
        }

        const targets = this._collectTargets();
        this.weapons.update(
          dt,
          this.player.walkBob,
          targets,
          this.player.pos,
          this.player.vel,
          (t, dmg, pt, role) => this._onTargetHit(t, dmg, pt, role),
          (selfDmg) => {
            if (selfDmg > 0) this._takeDamage(selfDmg, 'Własna rakieta', false);
          }
        );

        if (this.mode === 'solo') {
          const enemyPrev = this._snapshotEnemyPositions();
          this.enemies.update(
            dt,
            this.player.pos,
            (dmg, src, srcPos) => this._takeDamage(dmg, src, false, false, srcPos),
            (nextWave) => {
              const clearedWave = Math.max(1, nextWave - 1);
              if (this.progression) {
                this.progression.recordWaveCleared(this.currentMapId, clearedWave, this.player.score, () => this._refreshSkinDropdown());
              }
              const modsBefore = this._getPerkMods();
              if (modsBefore.waveArmorRefill > 0) {
                const maxArm = Quake.CONFIG.PLAYER.MAX_ARMOR + (modsBefore.bonusMaxArmor || 0);
                this.player.armor = Math.min(maxArm, this.player.armor + modsBefore.waveArmorRefill);
              }

              if (this.progression && this.progression.options.perksEnabled) {
                this.perkChoosing = true;
                this.mouseDown = false;
                this.rightMouseDown = false;
                if (this.weapons && this.weapons.setZoom) this.weapons.setZoom(false);
                if (document.pointerLockElement === this.canvas) {
                  document.exitPointerLock();
                }
                const opened = this.progression.openPerkPicker(clearedWave, (picked) => {
                  this.perkChoosing = false;
                  const newMods = this._syncPerkModsToSystems();
                  if (picked) {
                    if (picked.id === 'heavy_armor') {
                      const maxArm = Quake.CONFIG.PLAYER.MAX_ARMOR + (newMods.bonusMaxArmor || 0);
                      this.player.armor = Math.min(maxArm, this.player.armor + 50);
                    } else if (picked.id === 'turbo_dash') {
                      this.player.dashCharges = 2 + (newMods.extraDashCharges || 0);
                    } else if (picked.id === 'double_jump') {
                      this.player.airJumpsLeft = newMods.extraAirJumps || 1;
                    }
                    this._showPickupToast(`PERK: ${picked.name.toUpperCase()}!`, picked.accent);
                  }
                  this.enemies.spawnWave(nextWave);
                  this._announce(`FALA ${nextWave} NADCHODZI!`);
                  if (this.isPlaying && !this.paused && !this.roundOver) {
                    this._requestPointerLockSafe();
                  }
                });
                if (!opened) {
                  this.perkChoosing = false;
                  this.enemies.spawnWave(nextWave);
                  this._announce(`FALA ${nextWave} NADCHODZI!`);
                }
              } else {
                this.enemies.spawnWave(nextWave);
                this._announce(`FALA ${nextWave} NADCHODZI!`);
              }
            },
            (killed, fellInVoid) => {
              this.player.score += killed.def.score;
              if (fellInVoid) {
                this._pushFeed(`${killed.def.name} spadł w otchłań kosmosu! (+${killed.def.score} pkt)`);
              }
            }
          );
          this._resolveEnemyCollisions(dt, enemyPrev);
        } else if (this.mode === 'skirmish' && this.bots) {
          this.bots.update(dt, this.player, this._getSkirmishCallbacks());
        } else if (this.mode === 'turniej') {
          this.remotePlayers.forEach((rp) => rp.update(dt));
          this.netSyncTimer -= dt;
          if (this.netSyncTimer <= 0) {
            this.netSyncTimer = 0.05;
            this.network.broadcast({
              type: 'state',
              id: this.network.myId,
              nick: this.profile.nick,
              color: this.profile.color,
              pos: this.player.pos.toArray(),
              yaw: this.player.yaw,
              hp: Math.ceil(this.player.hp),
              alive: this.player.alive
            });
          }
        }

        this._updateHUD();
        this._drawMinimap();
      }

      // Aktualizacja uniformów filtra końcowego (aberracja chromatyczna, winieta, Quad, niskie HP)
      this.chromaSpike = Math.max(0, this.chromaSpike - dt * 2.4);
      this.hurtVignette = Math.max(0, this.hurtVignette - dt * 1.8);
      if (this.postPass && this.postPass.uniforms) {
        const quadOn = this.player.quadTimer > 0;
        const lowHpPulse = (this.isPlaying && this.player.alive && this.player.hp < 35)
          ? (0.35 + Math.sin(elapsed * 6.5) * 0.18)
          : 0.0;
        const quadPulse = quadOn ? (0.45 + Math.sin(elapsed * 5.0) * 0.15) : 0.0;
        this.postPass.uniforms.uChroma.value = this.chromaSpike * 0.85 + (quadOn ? 0.28 : 0.0);
        this.postPass.uniforms.uHurt.value = Math.max(this.hurtVignette, lowHpPulse);
        this.postPass.uniforms.uQuad.value = quadPulse;
      }

      this._drawCombatOverlay(dt);
      this._updateFlashlightBadge();
      this._updateMovementBadge();
      if (this.mobile) this.mobile.update();
      this._updateLocalAvatar(dt, elapsed);
      if (this.audio) {
        if (this.audio.updateListener) this.audio.updateListener(this.camera, dt);
        if (this.audio.setCombatIntensity) {
          let inten = 0;
          if (this.isPlaying && !this.paused && !this.roundOver) {
            const activeWave = (this.mode === 'solo' && this.enemies && this.enemies.enemies.some((e) => e.alive))
              || this.mode === 'skirmish' || this.mode === 'turniej';
            if (activeWave) inten = (this.player.hp < 35 || this.player.quadTimer > 0) ? 2 : 1;
          }
          this.audio.setCombatIntensity(inten);
        }
      }

      if (this.composer && this.bloomEnabled) {
        this.composer.render(dt);
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      requestAnimationFrame((t) => this._loop(t));
    }

    _updatePlayerMovement(dt) {
      const cfg = Quake.CONFIG.PLAYER;
      const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));

      const moveDir = new THREE.Vector3();
      if (this.keys['KeyW'] || this.keys['ArrowUp']) moveDir.add(forward);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) moveDir.sub(forward);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) moveDir.add(right);
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveDir.sub(right);

      const mobState = (this.mobile && this.mobile.isActive()) ? this.mobile.state : null;
      if (mobState && (Math.abs(mobState.moveX) > 0.01 || Math.abs(mobState.moveY) > 0.01)) {
        moveDir.addScaledVector(forward, mobState.moveY);
        moveDir.addScaledVector(right, mobState.moveX);
      }

      if (this.player.jumpPadTimer > 0) {
        this.player.jumpPadTimer = Math.max(0, this.player.jumpPadTimer - dt);
      }

      // Regeneracja ładunków Dasha [Q] (bazowo 2 co 2.5 s; z perkiem Turbo Dash do 3 i szybciej!)
      const pMods = this._getPerkMods();
      const maxDash = 2 + (pMods.extraDashCharges || 0);
      const dashCd = 2.5 * (pMods.dashRegenMult || 1.0);
      if (this.player.dashCharges < maxDash) {
        this.player.dashRegen += dt;
        if (this.player.dashRegen >= dashCd) {
          this.player.dashRegen = 0;
          this.player.dashCharges += 1;
        }
      }
      if (this.player.dashActiveTimer > 0) {
        this.player.dashActiveTimer = Math.max(0, this.player.dashActiveTimer - dt);
      }

      // Okno Bunny-Hoppingu (0.19 s od lądowania zachowuje pęd i przyspiesza przy strafe-jump!)
      if (this.player.grounded && !this.player.wasGrounded) {
        this.player.bunnyWindow = 0.19;
      }
      this.player.wasGrounded = this.player.grounded;
      if (this.player.bunnyWindow > 0) {
        this.player.bunnyWindow = Math.max(0, this.player.bunnyWindow - dt);
      }

      // Kucanie: [C] przytrzymaj lub [X] przełącz (bezpieczne w przeglądarce — zero konfliktów ze skrótami Ctrl!)
      if (this.keys['ShiftLeft'] && this.player.crouchToggle && this._canStandUp()) {
        this.player.crouchToggle = false;
      }
      const wantsCrouch = Boolean(this.keys['KeyC'] || this.player.crouchToggle);
      if (wantsCrouch) {
        this.player.crouching = true;
      } else if (this.player.crouching) {
        if (this._canStandUp()) this.player.crouching = false;
      }
      this.player.crouchLerp = THREE.MathUtils.lerp(this.player.crouchLerp, this.player.crouching ? 1.0 : 0.0, Math.min(1, dt * 13));

      const wantsSprint = Boolean(this.keys['ShiftLeft'] || (mobState && mobState.autoSprint));
      const speed = this.player.crouching
        ? (cfg.MOVE_SPEED * 0.56)
        : (wantsSprint ? cfg.SPRINT_SPEED : cfg.MOVE_SPEED);
      const curHorizSpd = Math.hypot(this.player.vel.x, this.player.vel.z);

      if (this.player.dashActiveTimer <= 0) {
        if (moveDir.lengthSq() > 0) {
          moveDir.normalize();
          if (this.player.grounded) {
            // Jeśli gracz dopiero wylądował (okno bunny-hop), zachowaj wyższą prędkość
            const keepSpd = (this.player.bunnyWindow > 0 && curHorizSpd > speed)
              ? Math.min(cfg.SPRINT_SPEED * 1.65, curHorizSpd)
              : speed;
            this.player.vel.x = moveDir.x * keepSpd;
            this.player.vel.z = moveDir.z * keepSpd;
            this.player.walkBob += dt * 13;
          } else if (this.player.jumpPadTimer <= 0) {
            // Strafe-jumping w powietrzu (Quake air-accel!)
            const wishSpd = Math.max(speed, Math.min(cfg.SPRINT_SPEED * 1.65, curHorizSpd + dt * 4.2));
            this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, moveDir.x * wishSpd, dt * 3.4);
            this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, moveDir.z * wishSpd, dt * 3.4);
          }
        } else if (this.player.grounded) {
          this.player.vel.x *= 0.78;
          this.player.vel.z *= 0.78;
        } else if (this.player.jumpPadTimer <= 0) {
          const airDrag = Math.pow(0.92, dt);
          this.player.vel.x *= airDrag;
          this.player.vel.z *= airDrag;
        }
      }

      if ((this.keys['Space'] || (mobState && mobState.jumping)) && this.player.grounded) {
        if (this.player.crouchToggle && this._canStandUp()) {
          this.player.crouchToggle = false;
          this.player.crouching = false;
        }
        // Rytmiczny bunny-hop dodaje lekki bonus pędu przy wybiciu!
        if (this.player.bunnyWindow > 0 && moveDir.lengthSq() > 0 && curHorizSpd >= speed * 0.9) {
          const boosted = Math.min(cfg.SPRINT_SPEED * 1.65, Math.max(curHorizSpd * 1.12, speed * 1.14));
          const dirN = moveDir.clone().normalize();
          this.player.vel.x = dirN.x * boosted;
          this.player.vel.z = dirN.z * boosted;
        }
        this.player.vel.y = cfg.JUMP_FORCE;
        this.player.grounded = false;
        this.player.bunnyWindow = 0;
        this.audio.playJump();
      }

      if (this.player.lavaCooldown > 0) this.player.lavaCooldown -= dt;

      // Taśmociągi przyspieszające bieg (np. na arenie Huta / Elektrociepłownia!)
      if (this.player.grounded && this.map && this.map.conveyors) {
        const px = this.player.pos.x, py = this.player.pos.y, pz = this.player.pos.z;
        for (let ci = 0; ci < this.map.conveyors.length; ci++) {
          const cv = this.map.conveyors[ci];
          if (px >= cv.minX && px <= cv.maxX && pz >= cv.minZ && pz <= cv.maxZ && py >= cv.minY && py <= cv.maxY) {
            if (moveDir.lengthSq() === 0) {
              this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, cv.vx, Math.min(1, dt * 12));
              this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, cv.vz, Math.min(1, dt * 12));
            } else {
              this.player.vel.x += cv.vx;
              this.player.vel.z += cv.vz;
            }
            break;
          }
        }
      }

      const prevCfgH = cfg.HEIGHT;
      if (typeof prevCfgH === 'number') {
        cfg.HEIGHT = this.player.crouching ? Math.min(prevCfgH, 1.12) : this.basePlayerHeight;
      }
      this.player.grounded = this.physics.resolvePlayer(this.player.pos, this.player.vel, dt, {
        onJumpPad: (jp) => {
          this.audio.playJumpPad();
          this.player.airJumpsLeft = this._getPerkMods().extraAirJumps || 0;
          if (jp && (jp.boostX || jp.boostZ)) {
            this.player.jumpPadTimer = 2.0;
          }
        },
        onTeleport: () => {
          this.audio.playTeleport();
          this._flashScreen('rgba(56, 212, 255, 0.35)');
        },
        onLava: () => {
          if (this.player.lavaCooldown <= 0) {
            this.player.lavaCooldown = 0.45;
            this._takeDamage(18, 'Jezioro Lawy', false);
          }
        },
        onVoid: () => {
          this._takeDamage(9999, 'Otchłań Kosmosu', false, true);
        },
        onPickup: (p) => {
          let flashRgba = 'rgba(255, 200, 90, 0.24)';
          if (p.type === 'health') {
            if (this.player.hp >= cfg.MAX_HEALTH) return false;
            this.player.hp = Math.min(cfg.MAX_HEALTH, this.player.hp + p.value);
            flashRgba = 'rgba(56, 212, 106, 0.26)';
            this._showPickupToast(`+${p.value} ZDROWIA`, '#38d46a');
          } else if (p.type === 'armor') {
            const maxArmCap = cfg.MAX_ARMOR + (this._getPerkMods().bonusMaxArmor || 0);
            if (this.player.armor >= maxArmCap) return false;
            this.player.armor = Math.min(maxArmCap, this.player.armor + p.value);
            flashRgba = 'rgba(56, 166, 255, 0.26)';
            this._showPickupToast(`+${p.value} PANCERZA`, '#38a6ff');
          } else if (p.type === 'ammo') {
            this.weapons.addAmmo(p.value);
            flashRgba = 'rgba(255, 190, 51, 0.26)';
            this._showPickupToast(`+${p.value} AMUNICJI`, '#ffbe33');
          } else if (p.type === 'quad') {
            this.player.quadTimer = p.value;
            flashRgba = 'rgba(199, 125, 255, 0.34)';
            this._announce('QUAD DAMAGE — 4X OBRAŻEŃ!');
            this._showPickupToast('QUAD DAMAGE — 4X OBRAŻEŃ!', '#c77dff');
          }
          this.audio.playPickup();
          this._flashScreen(flashRgba);
          return true;
        }
      });
      if (typeof prevCfgH === 'number') cfg.HEIGHT = this.basePlayerHeight;

      if (this.player.grounded) {
        this.player.jumpPadTimer = 0;
        this.player.airJumpsLeft = this._getPerkMods().extraAirJumps || 0;
      }

      const eyePos = this.player.pos.clone().add(new THREE.Vector3(0, this._getPlayerEyeHeight(), 0));
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.player.yaw;
      this.camera.rotation.x = this.player.pitch;

      if (this.thirdPerson) {
        const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
        const rightCam = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
        const desiredCam = eyePos.clone()
          .addScaledVector(fwd, -3.65)
          .addScaledVector(rightCam, 0.58)
          .add(new THREE.Vector3(0, 0.45, 0));
        const camDir = desiredCam.clone().sub(eyePos);
        const camDist = camDir.length();
        if (camDist > 0.1 && this.weapons && this.weapons._raycastWorld) {
          camDir.divideScalar(camDist);
          const probe = this.weapons._raycastWorld(eyePos, camDir, camDist);
          const safeDist = probe.hit ? Math.max(0.65, probe.dist - 0.35) : camDist;
          this.camera.position.copy(eyePos).addScaledVector(camDir, safeDist);
        } else {
          this.camera.position.copy(desiredCam);
        }
      } else {
        this.camera.position.copy(eyePos);
      }
    }
  }

  function loadOptionalModule(src, checkFn) {
    if (checkFn()) return Promise.resolve();
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => {
        console.warn('Opcjonalny moduł niedostępny pod ścieżką:', src);
        resolve();
      };
      document.head.appendChild(s);
    });
  }

  window.addEventListener('DOMContentLoaded', async () => {
    try {
      await window.Quake._threeReady;
      await loadOptionalModule('js/world/map-metro.js', () => Boolean(window.Quake.MapMetro));
      await loadOptionalModule('js/world/map-huta.js', () => Boolean(window.Quake.MapHuta));
      await loadOptionalModule('js/world/map-las.js', () => Boolean(window.Quake.MapLas));
      await loadOptionalModule('js/gameplay/bots.js', () => Boolean(window.Quake.BotManager));
      await loadOptionalModule('js/gameplay/progression.js', () => Boolean(window.Quake.ProgressionManager));
      await loadOptionalModule('js/input/mobile-controls.js', () => Boolean(window.Quake.MobileControls));
      window.Quake.game = new Game();
    } catch (err) {
      console.error(err);
    }
  });
})();
