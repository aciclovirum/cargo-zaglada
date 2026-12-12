(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // 0. SYSTEM CZĄSTECZEK, WIĄZEK I EKSPLOZJI HDR (Quake.ParticleSystem)
  // =========================================================
  class ParticleSystem {
    constructor(scene) {
      this.scene = scene;
      this.particles = [];
      this.beams = [];
      this.blasts = [];

      this._geoSpark = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      this._geoSphere = new THREE.SphereGeometry(1, 12, 10);
      this._geoRing = new THREE.RingGeometry(0.65, 1.0, 22);
      this._geoBeam = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
      this._smokeTex = this._makeSmokeTexture();
    }

    _makeSmokeTexture() {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(215, 215, 220, 0.65)');
      g.addColorStop(0.5, 'rgba(95, 95, 102, 0.34)');
      g.addColorStop(1.0, 'rgba(40, 40, 46, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    spawnBurst(pos, colorHex = 0xffaa33, count = 12, speed = 7.0) {
      const n = Math.min(36, Math.max(1, Math.round(count || 10)));
      const col = (colorHex !== undefined && colorHex !== null) ? colorHex : 0xffaa33;

      for (let i = 0; i < n; i++) {
        if (this.particles.length >= 260) {
          const old = this.particles.shift();
          this.scene.remove(old.mesh);
          if (old.mat) old.mat.dispose();
        }

        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(this._geoSpark, mat);
        mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.16,
          pos.y + (Math.random() - 0.5) * 0.16,
          pos.z + (Math.random() - 0.5) * 0.16
        );
        const sc = 0.6 + Math.random() * 1.1;
        mesh.scale.setScalar(sc);
        this.scene.add(mesh);

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = speed * (0.35 + Math.random() * 0.85);
        const vel = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.abs(Math.cos(phi)) * spd * 0.85 + 1.4,
          Math.sin(phi) * Math.sin(theta) * spd
        );

        const life = 0.28 + Math.random() * 0.42;
        this.particles.push({ mesh, mat, vel, life, maxLife: life, startScale: sc, gravity: 16.0 });
      }
    }

    spawnBeam(start, end, colorHex = 0xffcc44, radius = 0.03, duration = 0.14) {
      if (!start || !end) return;
      const dir = new THREE.Vector3().subVectors(end, start);
      const len = dir.length();
      if (len < 0.05) return;

      const mat = new THREE.MeshBasicMaterial({
        color: colorHex !== undefined ? colorHex : 0xffcc44,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      const mesh = new THREE.Mesh(this._geoBeam, mat);
      mesh.position.copy(start).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      const r = Math.max(0.008, radius || 0.025);
      mesh.scale.set(r, len, r);
      this.scene.add(mesh);

      const dur = Math.max(0.04, duration || 0.12);
      this.beams.push({ mesh, mat, life: dur, maxLife: dur, baseR: r, len });
    }

    spawnExplosion(pos, colorHex = 0xff5511, radius = 6.0) {
      const col = colorHex !== undefined ? colorHex : 0xff5511;
      const scaleMax = Math.max(1.8, (radius || 6.0) * 0.58);

      // 1. Biały gorący rdzeń wybuchu (łapie Bloom)
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff2cc,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const core = new THREE.Mesh(this._geoSphere, coreMat);
      core.position.copy(pos);
      core.scale.setScalar(0.25);
      this.scene.add(core);
      this.blasts.push({ mesh: core, mat: coreMat, life: 0.24, maxLife: 0.24, maxScale: scaleMax * 0.65, isRing: false });

      // 2. Zewnętrzna ognista kula
      const fireMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const fire = new THREE.Mesh(this._geoSphere, fireMat);
      fire.position.copy(pos);
      fire.scale.setScalar(0.35);
      this.scene.add(fire);
      this.blasts.push({ mesh: fire, mat: fireMat, life: 0.44, maxLife: 0.44, maxScale: scaleMax, isRing: false });

      // 3. Pozioma fala uderzeniowa
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffbb55,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ring = new THREE.Mesh(this._geoRing, ringMat);
      ring.position.copy(pos);
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(0.3);
      this.scene.add(ring);
      this.blasts.push({ mesh: ring, mat: ringMat, life: 0.46, maxLife: 0.46, maxScale: scaleMax * 1.6, isRing: true });

      // 4. Rozbryzg iskier + chmury ciemnego dymu po wybuchu
      this.spawnBurst(pos, col, 22, 12.5);
      this.spawnBurst(pos, 0xffe088, 12, 9.5);

      for (let i = 0; i < 6; i++) {
        const smMat = new THREE.SpriteMaterial({
          map: this._smokeTex,
          color: 0x3a3634,
          transparent: true,
          opacity: 0.62,
          depthWrite: false
        });
        const sp = new THREE.Sprite(smMat);
        sp.position.set(
          pos.x + (Math.random() - 0.5) * 1.4,
          pos.y + Math.random() * 0.8,
          pos.z + (Math.random() - 0.5) * 1.4
        );
        const startS = 0.8 + Math.random() * 0.7;
        sp.scale.setScalar(startS);
        this.scene.add(sp);
        this.particles.push({
          mesh: sp,
          mat: smMat,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.8 + Math.random() * 2.2, (Math.random() - 0.5) * 2.4),
          life: 0.85 + Math.random() * 0.45,
          maxLife: 1.3,
          startScale: startS,
          gravity: -1.2,
          isSmoke: true
        });
      }
    }

    warmup(renderer, camera) {
      if (!renderer || !camera) return;
      const tmp = new THREE.Group();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      tmp.position.copy(camera.position).addScaledVector(fwd, 4.0);
      tmp.scale.setScalar(0.001);

      const mats = [];
      const addDummy = (geo, mat) => {
        mats.push(mat);
        tmp.add(new THREE.Mesh(geo, mat));
      };

      addDummy(this._geoSpark, new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      addDummy(this._geoBeam, new THREE.MeshBasicMaterial({ color: 0x44f0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      addDummy(this._geoSphere, new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      addDummy(this._geoRing, new THREE.MeshBasicMaterial({ color: 0xffbb55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));

      const smMat = new THREE.SpriteMaterial({ map: this._smokeTex, color: 0x3a3634, transparent: true, opacity: 0.5, depthWrite: false });
      mats.push(smMat);
      tmp.add(new THREE.Sprite(smMat));

      this.scene.add(tmp);
      try { renderer.compile(this.scene, camera); } catch (e) {}
      this.scene.remove(tmp);
      mats.forEach((m) => m.dispose());
    }

    update(dt) {
      // Iskry i dym
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);

        const frac = Math.max(0, p.life / p.maxLife);
        if (p.isSmoke) {
          p.mesh.scale.setScalar(p.startScale * (1 + (1 - frac) * 2.6));
          p.mat.opacity = frac * 0.55;
        } else {
          p.mesh.rotation.x += dt * 10;
          p.mesh.rotation.y += dt * 12;
          p.mesh.scale.setScalar(Math.max(0.01, p.startScale * frac));
          p.mat.opacity = frac;
        }

        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          p.mat.dispose();
          this.particles.splice(i, 1);
        }
      }

      // Wiązki strzałów i Railguna
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        const frac = Math.max(0, b.life / b.maxLife);
        const curR = Math.max(0.002, b.baseR * (0.25 + frac * 0.75));
        b.mesh.scale.set(curR, b.len, curR);
        b.mat.opacity = frac * 0.92;
        if (b.life <= 0) {
          this.scene.remove(b.mesh);
          b.mat.dispose();
          this.beams.splice(i, 1);
        }
      }

      // Kule ognia i fale uderzeniowe eksplozji
      for (let i = this.blasts.length - 1; i >= 0; i--) {
        const bl = this.blasts[i];
        bl.life -= dt;
        const progress = 1 - Math.max(0, bl.life / bl.maxLife);
        const ease = 1 - Math.pow(1 - progress, 3);
        bl.mesh.scale.setScalar(0.2 + ease * bl.maxScale);
        bl.mat.opacity = Math.max(0, (1 - progress) * (bl.isRing ? 0.88 : 0.92));
        if (bl.life <= 0) {
          this.scene.remove(bl.mesh);
          bl.mat.dispose();
          this.blasts.splice(i, 1);
        }
      }
    }
  }

  if (!Quake.ParticleSystem) {
    Quake.ParticleSystem = ParticleSystem;
  }

  // =========================================================
  // 1. PROCEDURALNA FABRYKA TEKSTUR PBR 512x512 I EFEKTÓW DLA BRONI
  // =========================================================
  class WeaponAssetFactory {
    constructor() {
      this._cache = new Map();
      this._mats = new Map();
    }

    _makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    _hash(x, y, seed = 1) {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    _tex(canvas, rx = 1, ry = 1) {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    }

    // Szczotkowana stal CNC + śruby imbusowe + przetarcia krawędzi (512x512 PBR)
    getGunmetalMaterial(tintHex = '#3a414d', keyName = 'gunmetal_std', metalness = 0.86) {
      if (this._mats.has(keyName)) return this._mats.get(keyName);

      const size = 512;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const cR = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      const ctxR = cR.getContext('2d');

      ctxA.fillStyle = tintHex; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#828282'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#5c5c5c'; ctxR.fillRect(0, 0, size, size);

      // Kierunkowe szczotkowanie metalu CNC
      for (let i = 0; i < 1600; i++) {
        const y = this._hash(i, 1, 13) * size;
        const x = this._hash(i, 2, 13) * size;
        const len = 24 + this._hash(i, 3, 13) * 110;
        const bright = this._hash(i, 4, 13) > 0.5;
        ctxA.fillStyle = bright ? 'rgba(215, 228, 248, 0.08)' : 'rgba(10, 12, 18, 0.14)';
        ctxA.fillRect(x, y, len, 1.4);
        ctxB.fillStyle = bright ? 'rgba(200, 200, 200, 0.14)' : 'rgba(55, 55, 55, 0.16)';
        ctxB.fillRect(x, y, len, 1.4);
        ctxR.fillStyle = bright ? 'rgba(35, 35, 35, 0.22)' : 'rgba(135, 135, 135, 0.18)';
        ctxR.fillRect(x, y, len, 1.6);
      }

      // Frezowane rowki i łączenia korpusu
      ctxA.strokeStyle = 'rgba(8, 10, 14, 0.65)'; ctxA.lineWidth = 4;
      ctxB.strokeStyle = '#1a1a1a'; ctxB.lineWidth = 4;
      ctxR.strokeStyle = '#d4d4d4'; ctxR.lineWidth = 4;
      for (const p of [128, 256, 384]) {
        ctxA.beginPath(); ctxA.moveTo(0, p); ctxA.lineTo(size, p); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(0, p); ctxB.lineTo(size, p); ctxB.stroke();
        ctxR.beginPath(); ctxR.moveTo(0, p); ctxR.lineTo(size, p); ctxR.stroke();
        // Jasny rant (edge wear) tuż obok rowka
        ctxA.fillStyle = 'rgba(210, 225, 245, 0.16)';
        ctxA.fillRect(0, p + 3, size, 2);
      }

      // Śruby imbusowe / nity
      for (let gx = 32; gx < size; gx += 128) {
        for (let gy = 32; gy < size; gy += 128) {
          ctxA.fillStyle = '#181c22';
          ctxA.beginPath(); ctxA.arc(gx, gy, 7, 0, Math.PI * 2); ctxA.fill();
          ctxA.strokeStyle = 'rgba(215, 225, 240, 0.35)'; ctxA.lineWidth = 1.6;
          ctxA.stroke();
          ctxB.fillStyle = '#252525';
          ctxB.beginPath(); ctxB.arc(gx, gy, 7, 0, Math.PI * 2); ctxB.fill();
          ctxR.fillStyle = '#282828';
          ctxR.beginPath(); ctxR.arc(gx, gy, 7, 0, Math.PI * 2); ctxR.fill();
        }
      }

      // Delikatne rysy eksploatacyjne
      for (let i = 0; i < 55; i++) {
        const sx = this._hash(i, 5, 29) * size;
        const sy = this._hash(i, 6, 29) * size;
        const ang = (this._hash(i, 7, 29) - 0.5) * 1.4;
        const len = 10 + this._hash(i, 8, 29) * 38;
        ctxA.strokeStyle = 'rgba(225, 235, 250, 0.22)'; ctxA.lineWidth = 1.2;
        ctxA.beginPath(); ctxA.moveTo(sx, sy); ctxA.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); ctxA.stroke();
        ctxR.strokeStyle = 'rgba(30, 30, 30, 0.45)'; ctxR.lineWidth = 1.5;
        ctxR.beginPath(); ctxR.moveTo(sx, sy); ctxR.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); ctxR.stroke();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.012,
        roughnessMap: this._tex(cR),
        roughness: 0.72,
        metalness
      });
      this._mats.set(keyName, mat);
      return mat;
    }

    // Polimer / karbon z taktycznym radełkowaniem (chwyty, łoże, kolba)
    getPolymerGripMaterial() {
      if (this._mats.has('polymer_grip')) return this._mats.get('polymer_grip');

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');

      ctxA.fillStyle = '#1b1e24'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#505050'; ctxB.fillRect(0, 0, size, size);

      // Radełkowanie diamentowe (knurling)
      const step = 12;
      ctxA.strokeStyle = 'rgba(82, 90, 102, 0.38)'; ctxA.lineWidth = 1.6;
      ctxB.strokeStyle = '#dcdcdc'; ctxB.lineWidth = 2.0;
      for (let i = -size; i < size * 2; i += step) {
        ctxA.beginPath(); ctxA.moveTo(i, 0); ctxA.lineTo(i + size, size); ctxA.stroke();
        ctxA.beginPath(); ctxA.moveTo(i + size, 0); ctxA.lineTo(i, size); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(i, 0); ctxB.lineTo(i + size, size); ctxB.stroke();
        ctxB.beginPath(); ctxB.moveTo(i + size, 0); ctxB.lineTo(i, size); ctxB.stroke();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA, 2, 2),
        bumpMap: this._tex(cB, 2, 2),
        bumpScale: 0.015,
        roughness: 0.84,
        metalness: 0.16
      });
      this._mats.set('polymer_grip', mat);
      return mat;
    }

    // Przemysłowe pasy ostrzegawcze (wyrzutnia rakiet, plazma)
    getHazardMaterial(label = 'MK-IV') {
      const key = `hazard_${label}`;
      if (this._mats.has(key)) return this._mats.get(key);

      const size = 256;
      const c = this._makeCanvas(size, size);
      const ctx = c.getContext('2d');

      ctx.fillStyle = '#333b35';
      ctx.fillRect(0, 0, size, size);

      // Górny i dolny pas ostrzegawczy
      for (const y0 of [0, size - 44]) {
        ctx.fillStyle = '#d49b1e';
        ctx.fillRect(0, y0, size, 44);
        ctx.fillStyle = '#181a1e';
        for (let x = -64; x < size + 64; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, y0); ctx.lineTo(x + 15, y0);
          ctx.lineTo(x + 35, y0 + 44); ctx.lineTo(x + 20, y0 + 44);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Szablon napisu przemysłowego
      ctx.fillStyle = 'rgba(232, 224, 200, 0.78)';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, size / 2, size / 2);

      // Otarcia i brud bojowy
      for (let i = 0; i < 380; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(20, 18, 15, 0.30)' : 'rgba(220, 225, 230, 0.10)';
        ctx.fillRect(this._hash(i, 1, 51) * size, this._hash(i, 2, 51) * size, 3, 2);
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(c),
        roughness: 0.62,
        metalness: 0.54
      });
      this._mats.set(key, mat);
      return mat;
    }

    // Miedź uzwojeń / radiatorów (Railgun i Plazma)
    getCopperCoilMaterial() {
      if (this._mats.has('copper_coil')) return this._mats.get('copper_coil');

      const size = 128;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');

      for (let y = 0; y < size; y++) {
        const w = Math.sin((y / 8) * Math.PI * 2);
        const r = Math.round(176 + w * 42);
        const g = Math.round(98 + w * 28);
        const b = Math.round(48 + w * 14);
        ctxA.fillStyle = `rgb(${r},${g},${b})`;
        ctxA.fillRect(0, y, size, 1);
        const bv = Math.round(128 + w * 110);
        ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
        ctxB.fillRect(0, y, size, 1);
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.015,
        roughness: 0.34,
        metalness: 0.88
      });
      this._mats.set('copper_coil', mat);
      return mat;
    }

    // Proceduralny płomień wylotowy (gwiazda + języki ognia pod HDR Bloom)
    getMuzzleFlashTexture(coreHex = '#ffffff', midHex = '#ffbb33', outerHex = '#ff4400') {
      const key = `mflash_${coreHex}_${midHex}_${outerHex}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 128;
      const c = this._makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      const bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 60);
      bg.addColorStop(0.0, coreHex);
      bg.addColorStop(0.28, midHex);
      bg.addColorStop(0.62, outerHex + '88');
      bg.addColorStop(1.0, outerHex + '00');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // 6 ostrych promieni ognia
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        const g = ctx.createLinearGradient(0, 0, 58, 0);
        g.addColorStop(0.0, coreHex);
        g.addColorStop(0.45, midHex);
        g.addColorStop(1.0, 'rgba(255, 80, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(58, 0);
        ctx.lineTo(0, 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    // Tekstury decali na ścianach: dziura po kuli, osmalenie wybuchowe, żarzący się ślad plazmy/raila
    getDecalTexture(kind = 'bullet') {
      const key = `decal_${kind}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 128;
      const c = this._makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      if (kind === 'bullet') {
        // Pęknięcia wokół wlotu kuli
        ctx.strokeStyle = 'rgba(18, 18, 22, 0.72)';
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + this._hash(i, 1, 7) * 0.4;
          const len = 18 + this._hash(i, 2, 7) * 28;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          ctx.stroke();
        }
        // Jasna obwódka odprysku + głęboka dziura
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 26);
        g.addColorStop(0.0, 'rgba(5, 5, 8, 0.98)');
        g.addColorStop(0.42, 'rgba(20, 20, 24, 0.90)');
        g.addColorStop(0.68, 'rgba(140, 138, 132, 0.48)');
        g.addColorStop(1.0, 'rgba(60, 60, 60, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 'scorch') {
        // Czarne osmalenie po rakiecie z promienistą sadzą
        const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 60);
        g.addColorStop(0.0, 'rgba(6, 5, 5, 0.95)');
        g.addColorStop(0.35, 'rgba(18, 14, 12, 0.80)');
        g.addColorStop(0.72, 'rgba(35, 25, 18, 0.32)');
        g.addColorStop(1.0, 'rgba(20, 15, 12, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();

        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const len = 34 + this._hash(i, 3, 19) * 26;
          ctx.strokeStyle = 'rgba(10, 8, 7, 0.45)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          ctx.stroke();
        }
      } else {
        // Żarzący się ślad po Plazmie / Railgunie (stopiona obwódka)
        const hotHex = kind === 'rail' ? '160, 240, 255' : '90, 225, 255';
        const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, 46);
        g.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
        g.addColorStop(0.26, `rgba(${hotHex}, 0.85)`);
        g.addColorStop(0.55, 'rgba(18, 22, 28, 0.72)');
        g.addColorStop(1.0, 'rgba(12, 14, 18, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    getSmokeSpriteTexture() {
      if (this._cache.has('smoke_wisp')) return this._cache.get('smoke_wisp');
      const c = this._makeCanvas(64, 64);
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(210, 215, 225, 0.55)');
      g.addColorStop(0.5, 'rgba(120, 128, 140, 0.24)');
      g.addColorStop(1.0, 'rgba(70, 75, 85, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set('smoke_wisp', tex);
      return tex;
    }

    // Generator tekstur PBR 512x512 dla odblokowywanych skórek broni (Stal CNC, Beton '94, Metro Neon, Krwawy Chrom, Złoto Mistrza)
    createSkinTextures(skinId = 'cnc', tone = 'mid') {
      const key = `skin_tex_${skinId}_${tone}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cR = this._makeCanvas(size, size);
      const cE = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxR = cR.getContext('2d');
      const ctxE = cE.getContext('2d');

      ctxE.fillStyle = '#000000'; ctxE.fillRect(0, 0, size, size);
      let metalness = 0.86;
      let roughness = 0.68;
      let emissiveHex = 0x000000;
      let emissiveInt = 0.0;

      if (skinId === 'beton94') {
        // Rdza / Beton '94 — surowy oliwkowy beton + plamy rdzy + zacieki
        const base = tone === 'dark' ? '#3a3b36' : (tone === 'light' ? '#7a7568' : '#57584e');
        ctxA.fillStyle = base; ctxA.fillRect(0, 0, size, size);
        ctxR.fillStyle = '#b8b8b8'; ctxR.fillRect(0, 0, size, size);
        for (let i = 0; i < 65; i++) {
          const rx = this._hash(i, 1, 81) * size, ry = this._hash(i, 2, 81) * size;
          const rr = 6 + this._hash(i, 3, 81) * 24;
          ctxA.fillStyle = i % 3 === 0 ? 'rgba(148, 62, 24, 0.42)' : 'rgba(42, 38, 34, 0.24)';
          ctxA.beginPath(); ctxA.arc(rx, ry, rr, 0, Math.PI * 2); ctxA.fill();
        }
        ctxA.strokeStyle = 'rgba(20, 18, 15, 0.65)'; ctxA.lineWidth = 4;
        ctxA.strokeRect(4, 4, size - 8, size - 8);
        ctxA.fillStyle = 'rgba(230, 200, 95, 0.62)';
        ctxA.font = 'bold 26px monospace'; ctxA.fillText('BETON 94', 18, 46);
        metalness = 0.52; roughness = 0.86;
      } else if (skinId === 'metro_neon') {
        // Metro Neon — głęboki antracyt + świecące cyjanowe i złote ścieżki obwodów!
        const base = tone === 'dark' ? '#101826' : (tone === 'light' ? '#243a59' : '#172538');
        ctxA.fillStyle = base; ctxA.fillRect(0, 0, size, size);
        ctxR.fillStyle = '#424242'; ctxR.fillRect(0, 0, size, size);
        const lineCol = tone === 'light' ? '#ffd238' : '#38e8ff';
        ctxA.strokeStyle = lineCol; ctxA.lineWidth = 3;
        ctxE.strokeStyle = lineCol; ctxE.lineWidth = 4;
        for (let y = 24; y < size; y += 48) {
          ctxA.beginPath(); ctxA.moveTo(0, y); ctxA.lineTo(96, y); ctxA.lineTo(128, y + 18); ctxA.lineTo(size, y + 18); ctxA.stroke();
          ctxE.beginPath(); ctxE.moveTo(0, y); ctxE.lineTo(96, y); ctxE.lineTo(128, y + 18); ctxE.lineTo(size, y + 18); ctxE.stroke();
        }
        metalness = 0.82; roughness = 0.42;
        emissiveHex = tone === 'light' ? 0xffb828 : 0x38d4ff;
        emissiveInt = 0.85;
      } else if (skinId === 'blood_chrome') {
        // Krwawy Chrom — lustrzany ciemny chrom z metalicznymi szkarłatnymi pasami i rozbryzgami
        const grad = ctxA.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0.0, tone === 'dark' ? '#181418' : '#3c3842');
        grad.addColorStop(0.5, tone === 'light' ? '#8c8a96' : '#524e58');
        grad.addColorStop(1.0, '#1e161a');
        ctxA.fillStyle = grad; ctxA.fillRect(0, 0, size, size);
        ctxR.fillStyle = '#242424'; ctxR.fillRect(0, 0, size, size);
        for (let i = 0; i < 42; i++) {
          const bx = this._hash(i, 1, 93) * size, by = this._hash(i, 2, 93) * size;
          const br = 4 + this._hash(i, 3, 93) * 18;
          ctxA.fillStyle = i % 2 === 0 ? 'rgba(180, 18, 28, 0.72)' : 'rgba(120, 8, 16, 0.65)';
          ctxA.beginPath(); ctxA.arc(bx, by, br, 0, Math.PI * 2); ctxA.fill();
        }
        ctxE.fillStyle = '#c81420'; ctxE.fillRect(0, 122, size, 8);
        ctxA.fillStyle = '#ff2838'; ctxA.fillRect(0, 122, size, 8);
        metalness = 0.96; roughness = 0.24;
        emissiveHex = 0xff2233; emissiveInt = 0.55;
      } else if (skinId === 'master_gold') {
        // Złoto Mistrza — szczotkowane 24-karatowe złoto z czarnymi wstawkami karbonowymi!
        const isDarkPart = (tone === 'dark');
        const grad = ctxA.createLinearGradient(0, 0, size, size);
        if (isDarkPart) {
          grad.addColorStop(0.0, '#1c1a16'); grad.addColorStop(1.0, '#2e2920');
        } else {
          grad.addColorStop(0.0, '#ffe27a'); grad.addColorStop(0.45, '#d99f24'); grad.addColorStop(1.0, '#8f6010');
        }
        ctxA.fillStyle = grad; ctxA.fillRect(0, 0, size, size);
        ctxR.fillStyle = isDarkPart ? '#585858' : '#262626'; ctxR.fillRect(0, 0, size, size);
        // Szczotkowany połysk i złoty grawer
        for (let i = 0; i < 450; i++) {
          const y = this._hash(i, 1, 77) * size;
          ctxA.fillStyle = isDarkPart ? 'rgba(255, 215, 110, 0.08)' : 'rgba(255, 250, 210, 0.18)';
          ctxA.fillRect(0, y, size, 1.4);
        }
        ctxA.strokeStyle = isDarkPart ? '#e6b235' : '#4a3208';
        ctxA.lineWidth = 4; ctxA.strokeRect(8, 8, size - 16, size - 16);
        if (!isDarkPart) {
          ctxE.strokeStyle = '#ffbe38'; ctxE.lineWidth = 3; ctxE.strokeRect(12, 12, size - 24, size - 24);
          emissiveHex = 0xffb830; emissiveInt = 0.32;
        }
        metalness = isDarkPart ? 0.65 : 0.95; roughness = isDarkPart ? 0.52 : 0.24;
      } else {
        // Domyślna Stal CNC
        return null;
      }

      const res = {
        map: this._tex(cA),
        roughnessMap: this._tex(cR),
        emissiveMap: emissiveInt > 0 ? this._tex(cE) : null,
        emissiveHex,
        emissiveInt,
        metalness,
        roughness
      };
      this._cache.set(key, res);
      return res;
    }

    getHoloReticleTexture(colorHex = '#44f2ff') {
      const key = `holo_${colorHex}`;
      if (this._cache.has(key)) return this._cache.get(key);
      const c = this._makeCanvas(128, 128);
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 128, 128);

      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 4;
      ctx.shadowColor = colorHex;
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(64, 14); ctx.lineTo(64, 38);
      ctx.moveTo(64, 90); ctx.lineTo(64, 114);
      ctx.moveTo(14, 64); ctx.lineTo(38, 64);
      ctx.moveTo(90, 64); ctx.lineTo(114, 64);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(64, 64, 5, 0, Math.PI * 2); ctx.fill();

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }
  }

  // =========================================================
  // 2. ZAAWANSOWANY SYSTEM BRONI FIRST-PERSON (PBR + OLED + VFX + DECALE + ŁUSKI)
  // =========================================================
  class WeaponSystem {
    constructor(scene, camera, physics, particles, audio) {
      this.scene = scene;
      this.camera = camera;
      this.physics = physics;
      this.particles = particles;
      this.audio = audio;

      this.assets = new WeaponAssetFactory();
      this.currentSlot = 1;
      this.fireCooldown = 0;
      this.altCooldown = 0;
      this.time = 0;
      this.isZoomed = false;
      this.zoomFactor = 0;
      this.currentSkin = 'cnc';
      this.perkMods = {
        noSelfBlastDamage: false,
        rocketJumpBoost: 1.0,
        fireRateMult: 1.0,
        plasmaHeatMult: 1.0,
        plasmaCoolMult: 1.0,
        empCdMult: 1.0
      };

      // System przegrzewania Lufy Plazmy (Slot 5 — synchronizowany z HUD w main.js)
      this.plasmaHeat = 0;
      this.plasmaOverheated = false;
      this.plasmaLockTimer = 0;

      // Amunicja per slot
      this.ammo = {};
      this.maxAmmo = {};

      // Stan animacji viewmodelu, odrzutu i drżenia kamery
      this.weaponRoot = new THREE.Group();
      this.camera.add(this.weaponRoot);

      // Dedykowane światło rozbłysku lufy + delikatne światło rim-light na modelu broni
      this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 16);
      this.muzzleLight.position.set(0.18, -0.10, -0.95);
      this.camera.add(this.muzzleLight);
      this.muzzleLightTimer = 0;

      // Pula 4 dynamicznych świateł wybuchów + 3 stałych świateł rakiet (ZERO rekompilacji shaderów PBR podczas lotu rakiety!)
      this.blastLights = [];
      for (let i = 0; i < 4; i++) {
        const l = new THREE.PointLight(0xff6622, 0, 22);
        l.position.set(0, -500, 0);
        this.scene.add(l);
        this.blastLights.push({ light: l, life: 0, maxLife: 0.35, baseInt: 4.5 });
      }
      this._blastLightCursor = 0;

      this.rocketLights = [];
      for (let i = 0; i < 3; i++) {
        const rl = new THREE.PointLight(0xff7722, 0, 14);
        rl.position.set(0, -500, 0);
        this.scene.add(rl);
        this.rocketLights.push({ light: rl, owner: null });
      }

      // Fizyka bezwładności broni (mouse sway, strafe tilt, jump inertia, recoil, switch)
      this.prevCamYaw = 0;
      this.prevCamPitch = 0;
      this.swayX = 0;
      this.swayY = 0;
      this.strafeTilt = 0;
      this.jumpOffset = 0;
      this.wallPullback = 0;
      this.recoilZ = 0;
      this.recoilPitch = 0;
      this.recoilRoll = 0;
      this.switchProgress = 1.0;

      // Dynamiczny screen shake i kick FOV przy ciężkich wystrzałach / bliskich wybuchach
      this.shakeMag = 0;
      this.fovKick = 0;
      this.baseFov = camera ? camera.fov : 78;
      this.quadVisualActive = false;

      // Aktywne obiekty efektów bojowych w świecie 3D
      this.projectiles = [];
      this.shells = [];
      this.decals = [];
      this.maxDecals = 96;
      this.fxRings = [];
      this.smokePuffs = [];
      this.railHelixes = [];

      // Współdzielone geometrie i materiały pocisków oraz efektów (brak alokacji i zacięć przy pierwszym strzale!)
      this._geoBrassShell = new THREE.CylinderGeometry(0.011, 0.011, 0.052, 6);
      this._geoShotShell = new THREE.CylinderGeometry(0.017, 0.017, 0.068, 8);
      this._matBrass = new THREE.MeshStandardMaterial({ color: 0xe6b840, roughness: 0.25, metalness: 0.92 });
      this._matRedShell = new THREE.MeshStandardMaterial({ color: 0xb8241c, roughness: 0.45, metalness: 0.25 });

      this._geoRocketBody = new THREE.CylinderGeometry(0.068, 0.068, 0.46, 8);
      this._geoRocketBody.rotateX(Math.PI / 2);
      this._geoRocketTip = new THREE.ConeGeometry(0.068, 0.18, 8);
      this._geoRocketTip.rotateX(Math.PI / 2);
      this._geoRocketThruster = new THREE.ConeGeometry(0.085, 0.34, 8);
      this._geoRocketThruster.rotateX(-Math.PI / 2);
      this._geoRocketFin = new THREE.BoxGeometry(0.015, 0.18, 0.14);
      this._geoGrenade = new THREE.SphereGeometry(0.13, 10, 8);
      this._geoPlasmaCore = new THREE.SphereGeometry(0.11, 10, 8);
      this._geoPlasmaHalo = new THREE.SphereGeometry(0.21, 10, 8);
      this._geoPlasmaRing = new THREE.TorusGeometry(0.18, 0.018, 6, 14);
      this._geoShockRing = new THREE.RingGeometry(0.68, 1.0, 20);
      this._geoDecalPlane = new THREE.PlaneGeometry(1, 1);

      this._matRocketTip = new THREE.MeshStandardMaterial({ color: 0xcc281e, roughness: 0.4, metalness: 0.5 });
      this._matRocketThruster = new THREE.MeshBasicMaterial({ color: 0xffaa28, transparent: true, opacity: 0.92 });
      this._matGrenade = new THREE.MeshStandardMaterial({ color: 0xff9922, emissive: new THREE.Color(0xff5500), emissiveIntensity: 0.9, roughness: 0.3 });
      this._matPlasmaWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });

      // Zbuduj szczegółowe modele 3D dla wszystkich 5 slotów (dopasowane automatycznie do config.js!)
      this.models = {};
      this.slotRoles = {};
      this._buildAllWeaponModels();
      this.resetAmmo();
      this.selectWeapon(1, true);
    }

    // =========================================================
    // NORMALIZACJA DEFINICJI BRONI Z Quake.CONFIG.WEAPONS (niezależnie od kolejności slotów!)
    // =========================================================
    _detectRawRole(slot, raw) {
      const n = ((raw && raw.name) ? raw.name : '').toLowerCase();
      if (n.includes('plazm') || n.includes('plasma')) return 'plasma';
      if (n.includes('rail') || n.includes('szyn') || (raw && raw.type === 'rail')) return 'rail';
      if (
        n.includes('rakiet') || n.includes('rocket') || n.includes('wyrzut') ||
        (raw && raw.type === 'projectile' && ((raw.splashRadius || 0) >= 3.0 || (raw.splash || 0) >= 3.0))
      ) return 'rocket';
      if (
        n.includes('karabin') || n.includes('maszyn') || n.includes('rifle') ||
        n.includes('mg') || n.includes('gwoź') || n.includes('nail') || n.includes('smg')
      ) return 'machinegun';
      if (
        n.includes('strzelb') || n.includes('shotgun') || n.includes('pompk') || n.includes('dubelt') ||
        (raw && typeof raw.pellets === 'number' && raw.pellets > 1)
      ) return 'shotgun';
      if (raw && raw.type === 'projectile') return slot === 5 ? 'plasma' : 'rocket';

      // Fallback po numerze slotu tylko gdy brak jednoznacznej nazwy i pól w config.js
      if (slot === 5) return 'plasma';
      if (slot === 4) return 'rail';
      if (slot === 3) return 'rocket';
      if (slot === 2) return 'shotgun';
      return 'machinegun';
    }

    _getWeaponDef(slot) {
      const defaultsByRole = {
        machinegun: { name: 'Karabin Maszynowy', type: 'hitscan',    damage: 14,  fireRate: 0.11,  pellets: 1, spread: 0.018, color: 0xffcc44, ammo: 120, maxAmmo: 200 },
        shotgun:    { name: 'Strzelba Bojowa',   type: 'hitscan',    damage: 11,  fireRate: 0.82,  pellets: 9, spread: 0.068, color: 0xffaa33, ammo: 24,  maxAmmo: 60 },
        rocket:     { name: 'Wyrzutnia Rakiet',  type: 'projectile', damage: 92,  fireRate: 0.88,  speed: 34,  splashRadius: 6.2, color: 0xff5511, ammo: 15, maxAmmo: 40 },
        rail:       { name: 'Railgun',           type: 'rail',       damage: 105, fireRate: 1.38,  color: 0x44f0ff, ammo: 12, maxAmmo: 30 },
        plasma:     { name: 'Karabin Plazmowy',  type: 'projectile', damage: 24,  fireRate: 0.115, speed: 48,  splashRadius: 1.8, color: 0x38d4ff, ammo: 65, maxAmmo: 120 }
      };

      const raw = (Quake.CONFIG && Quake.CONFIG.WEAPONS && Quake.CONFIG.WEAPONS[slot])
        ? Quake.CONFIG.WEAPONS[slot]
        : {};
      const role = this._detectRawRole(slot, raw);
      const base = defaultsByRole[role] || defaultsByRole.machinegun;

      let cd = (typeof raw.cooldown === 'number') ? raw.cooldown
        : (typeof raw.fireRate === 'number' ? raw.fireRate : base.fireRate);
      if (cd > 3.2) cd = 1.0 / cd;

      const startAmmo = (typeof raw.startAmmo === 'number') ? raw.startAmmo
        : (typeof raw.ammo === 'number' ? raw.ammo : base.ammo);
      const maxAmmo = (typeof raw.maxAmmo === 'number') ? raw.maxAmmo : Math.max(startAmmo * 2, base.maxAmmo || 100);

      return {
        slot,
        role,
        name: raw.name || base.name,
        type: raw.type || base.type,
        damage: (typeof raw.damage === 'number') ? raw.damage : base.damage,
        cooldown: cd,
        pellets: (typeof raw.pellets === 'number') ? raw.pellets : (base.pellets || 1),
        spread: (typeof raw.spread === 'number') ? raw.spread : (base.spread || 0.015),
        speed: (typeof raw.speed === 'number') ? raw.speed : (base.speed || 38),
        splashRadius: (typeof raw.splashRadius === 'number') ? raw.splashRadius
          : (typeof raw.splash === 'number' ? raw.splash : (base.splashRadius || 0)),
        color: (raw.color !== undefined) ? raw.color : base.color,
        startAmmo,
        maxAmmo,
        infinite: Boolean(raw.infinite || startAmmo === Infinity || startAmmo < 0)
      };
    }

    _detectSlotRole(slot, def) {
      if (def && def.role) return def.role;
      return this._detectRawRole(slot, def || {});
    }

    setPerkModifiers(mods) {
      this.perkMods = Object.assign({
        noSelfBlastDamage: false,
        rocketJumpBoost: 1.0,
        fireRateMult: 1.0,
        plasmaHeatMult: 1.0,
        plasmaCoolMult: 1.0,
        empCdMult: 1.0
      }, mods || {});
    }

    applySkin(skinId = 'cnc') {
      this.currentSkin = skinId || 'cnc';
      if (!this._skinTargets) return;
      for (const entry of this._skinTargets) {
        const m = entry.mat;
        if (this.currentSkin === 'cnc') {
          m.map = entry.orig.map;
          m.roughnessMap = entry.orig.roughnessMap;
          m.emissiveMap = null;
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
          m.metalness = entry.orig.metalness;
          m.roughness = entry.orig.roughness;
        } else {
          const sk = this.assets.createSkinTextures(this.currentSkin, entry.tone);
          if (sk) {
            m.map = sk.map;
            m.roughnessMap = sk.roughnessMap;
            m.emissiveMap = sk.emissiveMap;
            m.emissive.setHex(sk.emissiveHex);
            m.emissiveIntensity = sk.emissiveInt;
            m.metalness = sk.metalness;
            m.roughness = sk.roughness;
          }
        }
        m.needsUpdate = true;
      }
    }

    resetAmmo() {
      for (let s = 1; s <= 5; s++) {
        const def = this._getWeaponDef(s);
        this.ammo[s] = def.infinite ? Infinity : def.startAmmo;
        this.maxAmmo[s] = def.infinite ? Infinity : def.maxAmmo;
      }
      this.plasmaHeat = 0;
      this.plasmaOverheated = false;
      this.plasmaLockTimer = 0;
      this._refreshAllWeaponDisplays();
    }

    addAmmo(amount) {
      const amt = Math.max(1, Math.round(amount || 20));
      for (let s = 1; s <= 5; s++) {
        if (!Number.isFinite(this.ammo[s])) continue;
        const role = this.slotRoles[s];
        let bonus = amt;
        if (role === 'rocket' || role === 'rail') bonus = Math.max(4, Math.round(amt * 0.35));
        else if (role === 'shotgun') bonus = Math.max(6, Math.round(amt * 0.55));
        else if (role === 'plasma') bonus = Math.max(15, Math.round(amt * 1.15));
        else bonus = Math.max(20, Math.round(amt * 1.4));

        this.ammo[s] = Math.min(this.maxAmmo[s], this.ammo[s] + bonus);
      }
      this._refreshAllWeaponDisplays();
    }

    getCurrentAmmo() {
      const a = this.ammo[this.currentSlot];
      return Number.isFinite(a) ? a : '∞';
    }

    selectWeapon(slot, instant = false) {
      const s = THREE.MathUtils.clamp(Math.round(slot), 1, 5);
      if (s === this.currentSlot && !instant) return;
      this.currentSlot = s;

      for (let k = 1; k <= 5; k++) {
        if (this.models[k]) {
          this.models[k].group.visible = (k === s);
        }
      }
      this.switchProgress = instant ? 1.0 : 0.0;
      this.recoilZ = 0;
      this.recoilPitch = 0;
      this.isZoomed = false;
      this._updateWeaponDisplay(s);
    }

    // =========================================================
    // 3. BUDOWA 5 SZCZEGÓŁOWYCH MODELI 3D BRONI Z ŻYWYMI EKRANAMI OLED
    // =========================================================
    _createOledScreen(w, h, accentHex = '#44f0ff') {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 80;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;

      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      return { canvas, ctx, tex, mesh, accentHex, lastKey: '' };
    }

    _createMuzzleFlashRig(coreHex, midHex, outerHex, scale = 0.24) {
      const grp = new THREE.Group();
      const tex = this.assets.getMuzzleFlashTexture(coreHex, midHex, outerHex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), mat);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(scale * 1.45, scale * 0.72), mat);
      p2.rotation.y = Math.PI / 2; p2.position.z = -scale * 0.35;
      const p3 = new THREE.Mesh(new THREE.PlaneGeometry(scale * 1.45, scale * 0.72), mat);
      p3.rotation.y = Math.PI / 2; p3.rotation.x = Math.PI / 2; p3.position.z = -scale * 0.35;

      grp.add(p1, p2, p3);
      grp.visible = false;
      return grp;
    }

    _addArmoredHand(parent, x, y, z, rotX, rotY, rotZ, isLeft = false) {
      const hand = new THREE.Group();
      hand.position.set(x, y, z);
      hand.rotation.set(rotX, rotY, rotZ);

      const suitMat = this.assets.getPolymerGripMaterial();
      const steelMat = this.assets.getGunmetalMaterial('#2d333d', 'gauntlet_steel', 0.78);
      const cuffMat = this.assets.getGunmetalMaterial('#4d5866', 'gauntlet_cuff', 0.85);

      // Przedramię w pancerzu
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.34, 8), suitMat);
      forearm.rotation.x = Math.PI / 2;
      forearm.position.set(0, 0, 0.17);
      // Pancerna nakładka na przedramię
      const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.042, 0.19), steelMat);
      bracer.position.set(0, 0.032, 0.13);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 8), cuffMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0, 0.02);
      // Rękawica z kłykciami
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.068, 0.095), suitMat);
      palm.position.set(0, 0, -0.04);
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.035), steelMat);
      knuckle.position.set(0, 0.026, -0.065);
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.065), suitMat);
      thumb.position.set(isLeft ? 0.042 : -0.042, 0.022, -0.045);
      thumb.rotation.y = isLeft ? -0.35 : 0.35;

      hand.add(forearm, bracer, cuff, palm, knuckle, thumb);
      parent.add(hand);
      return hand;
    }

    _buildAllWeaponModels() {
      const steelDark = this.assets.getGunmetalMaterial('#282e38', 'gm_dark', 0.88);
      const steelMid = this.assets.getGunmetalMaterial('#434c59', 'gm_mid', 0.85);
      const steelLight = this.assets.getGunmetalMaterial('#677385', 'gm_light', 0.90);
      const polymer = this.assets.getPolymerGripMaterial();
      const copper = this.assets.getCopperCoilMaterial();
      const hazardRocket = this.assets.getHazardMaterial('RKT-88');
      const hazardPlasma = this.assets.getHazardMaterial('PLZ-V');

      this._skinTargets = [
        { mat: steelDark,    tone: 'dark',  orig: { map: steelDark.map, roughnessMap: steelDark.roughnessMap, metalness: steelDark.metalness, roughness: steelDark.roughness } },
        { mat: steelMid,     tone: 'mid',   orig: { map: steelMid.map, roughnessMap: steelMid.roughnessMap, metalness: steelMid.metalness, roughness: steelMid.roughness } },
        { mat: steelLight,   tone: 'light', orig: { map: steelLight.map, roughnessMap: steelLight.roughnessMap, metalness: steelLight.metalness, roughness: steelLight.roughness } },
        { mat: hazardRocket, tone: 'mid',   orig: { map: hazardRocket.map, roughnessMap: hazardRocket.roughnessMap, metalness: hazardRocket.metalness, roughness: hazardRocket.roughness } },
        { mat: hazardPlasma, tone: 'mid',   orig: { map: hazardPlasma.map, roughnessMap: hazardPlasma.roughnessMap, metalness: hazardPlasma.metalness, roughness: hazardPlasma.roughness } }
      ];

      for (let slot = 1; slot <= 5; slot++) {
        const def = this._getWeaponDef(slot);
        const role = this._detectSlotRole(slot, def);
        this.slotRoles[slot] = role;

        const grp = new THREE.Group();
        const muzzleNode = new THREE.Object3D();
        const ejectNode = new THREE.Object3D();
        const extra = {
          group: grp,
          role,
          def,
          muzzleNode,
          ejectNode,
          muzzleFlash: null,
          oled: null,
          boltMesh: null,
          pumpGroup: null,
          pumpTimer: 0,
          rocketTip: null,
          pistons: [],
          railCoils: [],
          railArcs: [],
          railCore: null,
          railCharge: 1.0,
          plasmaCoreMat: null,
          plasmaCoilMat: null,
          plasmaRings: [],
          plasmaVents: [],
          quadAuraMats: []
        };

        // =====================================================
        // MODEL A: CIĘŻKI KARABIN SZTURMOWY (MACHINEGUN)
        // =====================================================
        if (role === 'machinegun') {
          grp.position.set(0.24, -0.22, -0.44);

          // Korpus główny + frezowana komora zamkowa + szyna Picatinny
          const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.135, 0.44), steelMid);
          const upper = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.06, 0.46), steelDark);
          upper.position.set(0, 0.075, -0.01);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.38), steelLight);
          rail.position.set(0, 0.112, -0.02);
          grp.add(receiver, upper, rail);

          // Żebrowane łoże przednie + osłona termiczna lufy
          const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.105, 0.28), polymer);
          handguard.position.set(0, 0.005, -0.32);
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 12), steelDark);
          barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.032, -0.52);
          const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), steelLight);
          gasTube.rotation.x = Math.PI / 2; gasTube.position.set(0, 0.068, -0.42);
          // Hamulec wylotowy z bocznymi portami
          const brake = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.095), steelLight);
          brake.position.set(0, 0.032, -0.69);
          grp.add(handguard, barrel, gasTube, brake);

          // Ruchomy zamek / suwadło po prawej stronie (odskakuje przy każdym strzale!)
          const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.034, 0.11), steelLight);
          bolt.position.set(0.052, 0.042, -0.02);
          grp.add(bolt);
          extra.boltMesh = bolt;
          extra.boltBaseZ = -0.02;

          // Skośny magazynek + rękojeść pistoletowa
          const mag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.19, 0.088), steelDark);
          mag.position.set(0, -0.14, -0.14); mag.rotation.x = 0.22;
          const grip = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.15, 0.075), polymer);
          grip.position.set(0, -0.12, 0.12); grip.rotation.x = -0.26;
          grp.add(mag, grip);

          // Celownik holograficzny ze świecącą siatką celowniczą!
          const holoFrame = new THREE.Group();
          holoFrame.position.set(0, 0.158, -0.02);
          const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.022, 0.10), steelDark);
          hBase.position.y = -0.032;
          const hL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.066, 0.08), steelDark); hL.position.x = -0.032;
          const hR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.066, 0.08), steelDark); hR.position.x = 0.032;
          const hTop = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.012, 0.08), steelDark); hTop.position.y = 0.032;
          const hGlass = new THREE.Mesh(
            new THREE.PlaneGeometry(0.054, 0.054),
            new THREE.MeshBasicMaterial({
              map: this.assets.getHoloReticleTexture('#ffaa33'),
              transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, depthWrite: false
            })
          );
          holoFrame.add(hBase, hL, hR, hTop, hGlass);
          grp.add(holoFrame);

          // Żywy ekranik OLED z licznikiem amunicji z tyłu zamka!
          const oled = this._createOledScreen(0.082, 0.042, '#ffbe33');
          oled.mesh.position.set(0, 0.072, 0.226);
          oled.mesh.rotation.x = -0.18;
          grp.add(oled.mesh);
          extra.oled = oled;

          // Rękawice pancerne trzymające broń
          this._addArmoredHand(grp, 0.02, -0.14, 0.20, 0.25, -0.08, 0.05, false);
          this._addArmoredHand(grp, -0.07, -0.08, -0.22, 0.18, 0.42, -0.15, true);

          muzzleNode.position.set(0, 0.032, -0.75);
          ejectNode.position.set(0.08, 0.045, -0.04);
          extra.muzzleFlash = this._createMuzzleFlashRig('#ffffff', '#ffcc44', '#ff5500', 0.24);
          muzzleNode.add(extra.muzzleFlash);
        }

        // =====================================================
        // MODEL B: TAKTYCZNA STRZELBA PUMP-ACTION (SHOTGUN)
        // =====================================================
        else if (role === 'shotgun') {
          grp.position.set(0.24, -0.23, -0.42);

          // Masywna komora zamkowa + dwie rury (górna lufa + dolny magazynek rurowy)
          const rec = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.135, 0.36), steelDark);
          const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.32), steelLight);
          topRail.position.set(0, 0.078, -0.02);
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.031, 0.56, 12), steelMid);
          barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.045, -0.44);
          const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.50, 10), steelDark);
          magTube.rotation.x = Math.PI / 2; magTube.position.set(0, -0.015, -0.41);
          // Perforowana osłona termiczna nad lufą
          const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.38, 10, 1, false, -Math.PI * 0.65, Math.PI * 1.3), steelLight);
          heatShield.rotation.x = Math.PI / 2; heatShield.position.set(0, 0.048, -0.37);
          // Trytowa muszka z przodu (świeci w ciemności!)
          const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.022), steelDark);
          frontPost.position.set(0, 0.082, -0.69);
          const tritium = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), new THREE.MeshBasicMaterial({ color: 0x38ff7a }));
          tritium.position.set(0, 0.094, -0.69);
          grp.add(rec, topRail, barrel, magTube, heatShield, frontPost, tritium);

          // 4 widoczne czerwone naboje 12-gauge w ładownicy z boku komory (side-saddle)
          const brassMat = this._matBrass;
          const redShellMat = this._matRedShell;
          for (let s = 0; s < 4; s++) {
            const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.058, 8), redShellMat);
            sh.position.set(-0.065, 0.005, -0.08 + s * 0.042);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.018, 8), brassMat);
            cap.position.set(-0.065, -0.025, -0.08 + s * 0.042);
            grp.add(sh, cap);
          }

          // RUCHOME CZÓŁENKO (PUMP-ACTION) + LEWA RĘKAWICA, KTÓRA FIZYCZNIE PRZEŁADOWUJE STRZELBĘ!
          const pumpGroup = new THREE.Group();
          pumpGroup.position.set(0, -0.015, -0.36);
          const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.21, 10), polymer);
          pumpBody.rotation.x = Math.PI / 2;
          pumpGroup.add(pumpBody);
          for (let r = -3; r <= 3; r++) {
            const rib = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 6, 12), steelDark);
            rib.position.z = r * 0.026;
            pumpGroup.add(rib);
          }
          this._addArmoredHand(pumpGroup, -0.05, -0.05, 0.05, 0.14, 0.34, -0.12, true);
          grp.add(pumpGroup);
          extra.pumpGroup = pumpGroup;
          extra.pumpBaseZ = -0.36;

          // Kolba i prawa rękawica
          const grip = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.15, 0.085), polymer);
          grip.position.set(0, -0.10, 0.16); grip.rotation.x = -0.35;
          grp.add(grip);
          this._addArmoredHand(grp, 0.02, -0.12, 0.24, 0.24, -0.06, 0.05, false);

          // Mały ekranik OLED z liczbą nabojów z tyłu komory
          const oled = this._createOledScreen(0.078, 0.038, '#ff8833');
          oled.mesh.position.set(0, 0.052, 0.184);
          oled.mesh.rotation.x = -0.15;
          grp.add(oled.mesh);
          extra.oled = oled;

          muzzleNode.position.set(0, 0.045, -0.74);
          ejectNode.position.set(0.075, 0.03, -0.04);
          extra.muzzleFlash = this._createMuzzleFlashRig('#ffffff', '#ffaa22', '#ff3300', 0.34);
          muzzleNode.add(extra.muzzleFlash);
        }

        // =====================================================
        // MODEL C: PRZEMYSŁOWA WYRZUTNIA RAKIET (ROCKET LAUNCHER)
        // =====================================================
        else if (role === 'rocket') {
          grp.position.set(0.27, -0.23, -0.38);

          // Główna ośmiokątna rura startowa z pasami ostrzegawczymi
          const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.102, 0.72, 10), hazardRocket);
          mainTube.rotation.x = Math.PI / 2; mainTube.position.set(0, 0.04, -0.16);
          const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.14, 10), steelDark);
          shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 0.04, -0.52);
          const boreDark = new THREE.Mesh(
            new THREE.CircleGeometry(0.084, 12),
            new THREE.MeshBasicMaterial({ color: 0x090b0f })
          );
          boreDark.position.set(0, 0.04, -0.585);
          boreDark.rotation.y = Math.PI;
          grp.add(mainTube, shroud, boreDark);

          // Widoczna głowica załadowanej rakiety w lufie (cofa się po strzale i wjeżdża kolejna!)
          const rocketTip = new THREE.Mesh(
            new THREE.ConeGeometry(0.052, 0.16, 10),
            new THREE.MeshStandardMaterial({ color: 0xc92c1e, roughness: 0.4, metalness: 0.55 })
          );
          rocketTip.rotation.x = -Math.PI / 2;
          rocketTip.position.set(0, 0.04, -0.53);
          grp.add(rocketTip);
          extra.rocketTip = rocketTip;

          // Dwa boczne tłoki hydrauliczne tłumiące odrzut (kompresują się przy wystrzale!)
          for (const sx of [-1, 1]) {
            const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 8), steelDark);
            sleeve.rotation.x = Math.PI / 2; sleeve.position.set(sx * 0.112, 0.01, -0.12);
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 8), steelLight);
            rod.rotation.x = Math.PI / 2; rod.position.set(sx * 0.112, 0.01, -0.34);
            grp.add(sleeve, rod);
            extra.pistons.push({ mesh: rod, baseZ: -0.34 });
          }

          // Boczny dalmierz optyczny ze świecącą pomarańczową soczewką
          const scope = new THREE.Group();
          scope.position.set(-0.115, 0.12, -0.12);
          const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.22), steelDark);
          const sLens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 10), new THREE.MeshBasicMaterial({ color: 0xff6618 }));
          sLens.position.z = 0.112;
          scope.add(sBody, sLens);
          grp.add(scope);

          // Ekranik OLED gotowości wyrzutni
          const oled = this._createOledScreen(0.092, 0.046, '#ff6622');
          oled.mesh.position.set(-0.08, 0.12, 0.09);
          oled.mesh.rotation.y = 0.22;
          grp.add(oled.mesh);
          extra.oled = oled;

          this._addArmoredHand(grp, 0.02, -0.14, 0.14, 0.22, -0.05, 0.04, false);
          this._addArmoredHand(grp, -0.08, -0.10, -0.24, 0.18, 0.45, -0.18, true);

          muzzleNode.position.set(0, 0.04, -0.62);
          ejectNode.position.set(0, 0.04, 0.22);
          extra.muzzleFlash = this._createMuzzleFlashRig('#ffffff', '#ff8822', '#ff2200', 0.44);
          muzzleNode.add(extra.muzzleFlash);
        }

        // =====================================================
        // MODEL D: ELEKTROMAGNETYCZNY RAILGUN (SPLIT RAILS + CEWKI + ŁUKI PRĄDU)
        // =====================================================
        else if (role === 'rail') {
          grp.position.set(0.25, -0.22, -0.44);

          const railGlowMat = new THREE.MeshStandardMaterial({
            color: 0x66f4ff, emissive: new THREE.Color(0x22d8ff), emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.6
          });
          extra.quadAuraMats.push(railGlowMat);

          // Otwarta od góry obudowa kondensatorów (kołyska dolna + boki, żeby świetnie było widać wirujący rdzeń S)
          const housingBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.34), steelDark);
          housingBase.position.set(0, -0.018, 0.04);
          const rearBlock = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.135, 0.09), steelDark);
          rearBlock.position.set(0, 0.012, 0.165);
          grp.add(housingBase, rearBlock);

          // Smukły, obracający się rdzeń energetyczny w kształcie litery S!
          const coreGroup = new THREE.Group();
          coreGroup.position.set(0, 0.062, -0.02);

          // Cienka tytanowa oś centralna + małe kołnierze mocujące
          const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.29, 6), steelLight);
          spindle.rotation.x = Math.PI / 2;
          const capF = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8), steelLight);
          capF.rotation.x = Math.PI / 2; capF.position.z = -0.148;
          const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8), steelLight);
          capB.rotation.x = Math.PI / 2; capB.position.z = 0.132;
          coreGroup.add(spindle, capF, capB);

          // Krzywa 3D w kształcie smukłej litery S (TubeGeometry)
          const sPts = [];
          for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            const z = 0.13 - t * 0.28;
            const x = Math.sin(t * Math.PI * 2) * 0.031;
            const y = Math.sin(t * Math.PI * 2) * 0.006;
            sPts.push(new THREE.Vector3(x, y, z));
          }
          const sCurve = new THREE.CatmullRomCurve3(sPts);
          const sTube = new THREE.Mesh(new THREE.TubeGeometry(sCurve, 32, 0.009, 8, false), railGlowMat);
          coreGroup.add(sTube);

          // Dwa jasne punkty na grzbietach litery S podkreślające ruch obrotowy w Bloomie
          const nodeMat = new THREE.MeshBasicMaterial({ color: 0xe6ffff });
          const node1 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), nodeMat);
          node1.position.set(0.031, 0.006, 0.06);
          const node2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), nodeMat);
          node2.position.set(-0.031, -0.006, -0.08);
          coreGroup.add(node1, node2);

          grp.add(coreGroup);
          extra.railCore = coreGroup;
          extra.railGlowMat = railGlowMat;

          // Dwie równoległe szyny akceleratora z otwartym świecącym kanałem w środku!
          for (const sx of [-1, 1]) {
            const railBeam = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.64), steelMid);
            railBeam.position.set(sx * 0.052, 0.032, -0.40);
            const innerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.030, 0.60), railGlowMat);
            innerStrip.position.set(sx * 0.034, 0.032, -0.40);
            grp.add(railBeam, innerStrip);
          }

          // 5 miedziano-stalowych cewek indukcyjnych obejmujących szyny
          for (let c = 0; c < 5; c++) {
            const cz = -0.18 - c * 0.125;
            const coil = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 6, 12), copper);
            coil.position.set(0, 0.032, cz);
            grp.add(coil);
            extra.railCoils.push(coil);
          }

          // 2 żywe zygzaki wyładowań elektrycznych przeskakujących między szynami gdy Railgun jest naładowany!
          for (let k = 0; k < 2; k++) {
            const pts = [];
            for (let p = 0; p < 7; p++) pts.push(new THREE.Vector3());
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(pts),
              new THREE.LineBasicMaterial({ color: 0x99fbff })
            );
            grp.add(line);
            extra.railArcs.push(line);
          }

          // Celownik holograficzny + żywy ekranik OLED z paskiem ładowania (0..100%)
          const holo = new THREE.Mesh(
            new THREE.PlaneGeometry(0.062, 0.062),
            new THREE.MeshBasicMaterial({
              map: this.assets.getHoloReticleTexture('#44f0ff'),
              transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false
            })
          );
          holo.position.set(0, 0.135, -0.02);
          grp.add(holo);

          const oled = this._createOledScreen(0.095, 0.048, '#44f0ff');
          oled.mesh.position.set(0, 0.068, 0.214);
          oled.mesh.rotation.x = -0.20;
          grp.add(oled.mesh);
          extra.oled = oled;

          this._addArmoredHand(grp, 0.02, -0.14, 0.20, 0.22, -0.06, 0.04, false);
          this._addArmoredHand(grp, -0.08, -0.09, -0.22, 0.18, 0.42, -0.16, true);

          muzzleNode.position.set(0, 0.032, -0.74);
          ejectNode.position.set(0.07, 0.03, 0);
          extra.muzzleFlash = this._createMuzzleFlashRig('#ffffff', '#66f4ff', '#2266ff', 0.32);
          muzzleNode.add(extra.muzzleFlash);
        }

        // =====================================================
        // MODEL E: PRZETAKTOWANY KARABIN PLAZMOWY (PLASMA RIFLE)
        //    Z TERMICZNYM ŻARZENIEM CEWEK, KLAPAMI CHŁODZENIA I OLED-EM
        // =====================================================
        else {
          grp.position.set(0.25, -0.22, -0.43);

          const plasmaCoreMat = new THREE.MeshStandardMaterial({
            color: 0x55e8ff, emissive: new THREE.Color(0x28c8ff), emissiveIntensity: 1.45, roughness: 0.18, metalness: 0.4
          });
          const plasmaCoilMat = new THREE.MeshStandardMaterial({
            color: 0x45505e, emissive: new THREE.Color(0x000000), emissiveIntensity: 0.0, roughness: 0.36, metalness: 0.85
          });
          extra.plasmaCoreMat = plasmaCoreMat;
          extra.plasmaCoilMat = plasmaCoilMat;

          // Korpus plazmowy z pasami ostrzegawczymi
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), hazardPlasma);
          body.position.set(0, 0.01, -0.02);
          // Przezroczysta komora z pulsującym ogniwem plazmy
          const glassTube = new THREE.Mesh(
            new THREE.CylinderGeometry(0.056, 0.056, 0.28, 12),
            new THREE.MeshStandardMaterial({ color: 0x99eeff, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.34 })
          );
          glassTube.rotation.x = Math.PI / 2; glassTube.position.set(0, 0.035, -0.34);
          const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.32, 10), plasmaCoreMat);
          innerCore.rotation.x = Math.PI / 2; innerCore.position.set(0, 0.035, -0.34);
          grp.add(body, glassTube, innerCore);

          // Dwa przeciwbieżnie wirujące pierścienie przyspieszacza u wylotu lufy!
          for (let r = 0; r < 2; r++) {
            const ring = new THREE.Group();
            ring.position.set(0, 0.035, -0.52 - r * 0.09);
            const torus = new THREE.Mesh(new THREE.TorusGeometry(0.068 - r * 0.008, 0.011, 8, 16), plasmaCoilMat);
            ring.add(torus);
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI * 2;
              const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.024), plasmaCoreMat);
              fin.position.set(Math.cos(a) * (0.072 - r * 0.008), Math.sin(a) * (0.072 - r * 0.008), 0);
              fin.rotation.z = a;
              ring.add(fin);
            }
            grp.add(ring);
            extra.plasmaRings.push(ring);
          }

          // Boczne klapy wentylacyjne, które OTWIERAJĄ SIĘ przy przegrzaniu i wypuszczają parę!
          for (const sx of [-1, 1]) {
            const ventPivot = new THREE.Group();
            ventPivot.position.set(sx * 0.074, 0.04, -0.22);
            const flap = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 0.24), plasmaCoilMat);
            flap.position.x = sx * 0.008;
            ventPivot.add(flap);
            grp.add(ventPivot);
            extra.plasmaVents.push({ pivot: ventPivot, side: sx });
          }

          // Górny ekranik OLED z temperaturą lufy w czasie rzeczywistym!
          const oled = this._createOledScreen(0.105, 0.052, '#38d4ff');
          oled.mesh.position.set(0, 0.108, 0.10);
          oled.mesh.rotation.x = -0.45;
          grp.add(oled.mesh);
          extra.oled = oled;

          this._addArmoredHand(grp, 0.02, -0.14, 0.18, 0.22, -0.06, 0.04, false);
          this._addArmoredHand(grp, -0.09, -0.09, -0.22, 0.18, 0.44, -0.16, true);

          muzzleNode.position.set(0, 0.035, -0.66);
          ejectNode.position.set(0.08, 0.04, -0.22);
          extra.muzzleFlash = this._createMuzzleFlashRig('#ffffff', '#66f0ff', '#1177ff', 0.26);
          muzzleNode.add(extra.muzzleFlash);
        }

        grp.add(muzzleNode, ejectNode);
        extra.basePos = grp.position.clone();
        grp.visible = (slot === 1);
        this.weaponRoot.add(grp);
        this.models[slot] = extra;
      }
    }

    _refreshAllWeaponDisplays() {
      for (let s = 1; s <= 5; s++) this._updateWeaponDisplay(s);
    }

    _updateWeaponDisplay(slot) {
      const m = this.models[slot];
      if (!m || !m.oled) return;
      const oled = m.oled;
      const ammoVal = Number.isFinite(this.ammo[slot]) ? String(this.ammo[slot]).padStart(3, '0') : 'INF';

      let key = ammoVal;
      if (m.role === 'plasma') {
        key += '_' + Math.round(this.plasmaHeat * 40) + '_' + (this.plasmaOverheated ? '1' : '0');
      } else if (m.role === 'rail') {
        key += '_' + Math.round(m.railCharge * 25);
      } else if (m.role === 'rocket') {
        key += '_' + (this.fireCooldown > 0.05 ? 'C' : 'R');
      }
      if (oled.lastKey === key) return;
      oled.lastKey = key;

      const ctx = oled.ctx;
      ctx.fillStyle = '#060c14';
      ctx.fillRect(0, 0, 160, 80);

      // Siatka skanowania ekranu OLED
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      for (let y = 0; y < 80; y += 6) ctx.fillRect(0, y, 160, 2);

      let accent = oled.accentHex;
      if (m.role === 'plasma' && (this.plasmaOverheated || this.plasmaHeat > 0.78)) accent = '#ff3822';

      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 154, 74);

      if (m.role === 'plasma') {
        ctx.fillStyle = accent;
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(this.plasmaOverheated ? 'OVERHEAT!' : `TMP ${Math.round(this.plasmaHeat * 100)}%`, 12, 26);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ammoVal, 148, 26);
        // Pasek temperatury
        ctx.fillStyle = '#182430';
        ctx.fillRect(12, 42, 136, 22);
        ctx.fillStyle = this.plasmaOverheated ? '#ff2a1a' : (this.plasmaHeat > 0.65 ? '#ff9922' : '#38d4ff');
        ctx.fillRect(14, 44, Math.round(132 * THREE.MathUtils.clamp(this.plasmaHeat, 0, 1)), 18);
      } else if (m.role === 'rail') {
        ctx.fillStyle = m.railCharge >= 0.99 ? '#66ffaa' : '#ffaa33';
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(m.railCharge >= 0.99 ? 'READY' : 'CHRG', 12, 25);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px monospace';
        ctx.fillText(ammoVal, 148, 27);
        ctx.fillStyle = '#142230';
        ctx.fillRect(12, 44, 136, 20);
        ctx.fillStyle = '#44f0ff';
        ctx.fillRect(14, 46, Math.round(132 * THREE.MathUtils.clamp(m.railCharge, 0, 1)), 16);
      } else {
        ctx.fillStyle = accent;
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(m.role === 'rocket' ? (this.fireCooldown > 0.05 ? 'LOADING' : 'LOCKED') : 'AMMO', 80, 22);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px monospace';
        ctx.fillText(ammoVal, 80, 56);
      }

      oled.tex.needsUpdate = true;
    }

    // =========================================================
    // 4. PRECYZYJNY RAYCASTER ŚCIAN (Z NORMALNĄ POD DECALE) I CELÓW
    // =========================================================
    _intersectRamp(origin, dir, c, maxDist) {
      const openUnder = Boolean(c.openUnderneath);
      const h = c.maxY - c.minY;
      let ax = 0, ay = 1, az = 0, dTop = 0, m = 0;

      if (c.rampAxis === 'x') {
        const len = Math.max(0.0001, c.maxX - c.minX);
        m = h / len;
        if (c.rampDir > 0) {
          ax = -m; dTop = c.minY - m * c.minX;
        } else {
          ax = m; dTop = c.maxY + m * c.minX;
        }
      } else {
        const len = Math.max(0.0001, c.maxZ - c.minZ);
        m = h / len;
        if (c.rampDir > 0) {
          az = -m; dTop = c.minY - m * c.minZ;
        } else {
          az = m; dTop = c.maxY + m * c.minZ;
        }
      }

      const slabTopPad = 0.02;
      const slabDrop = openUnder ? (0.14 + 0.19 * Math.hypot(1, m)) : 0;
      const botYMin = openUnder ? (c.minY - slabDrop) : c.minY;

      const planes = [
        [-1, 0, 0, -c.minX],
        [ 1, 0, 0,  c.maxX],
        [ 0,-1, 0, -botYMin],
        [ 0, 1, 0,  c.maxY + slabTopPad],
        [ 0, 0,-1, -c.minZ],
        [ 0, 0, 1,  c.maxZ],
        [ax, ay, az, dTop + slabTopPad]
      ];
      if (openUnder) {
        planes.push([-ax, -ay, -az, -(dTop - slabDrop)]);
      }

      let tEnter = -Infinity;
      let tExit = maxDist;
      let nxHit = 0, nyHit = 1, nzHit = 0;
      let hasEnter = false;

      for (let i = 0; i < planes.length; i++) {
        const pl = planes[i];
        const nx = pl[0], ny = pl[1], nz = pl[2], pd = pl[3];
        const num = pd - (nx * origin.x + ny * origin.y + nz * origin.z);
        const denom = nx * dir.x + ny * dir.y + nz * dir.z;

        if (Math.abs(denom) < 1e-8) {
          if (num < 0) return null;
        } else {
          const t = num / denom;
          if (denom < 0) {
            if (t > tEnter) {
              tEnter = t;
              nxHit = nx; nyHit = ny; nzHit = nz;
              hasEnter = true;
            }
          } else if (t < tExit) {
            tExit = t;
          }
          if (tEnter > tExit) return null;
        }
      }

      if (!hasEnter || tEnter < 0.05 || tEnter >= maxDist || tEnter > tExit) return null;
      return {
        t: tEnter,
        normal: new THREE.Vector3(nxHit, nyHit, nzHit).normalize()
      };
    }

    _raycastWorld(origin, dir, maxDist = 140) {
      const colliders = (this.physics && this.physics.map && this.physics.map.colliders)
        ? this.physics.map.colliders
        : [];

      let closestT = maxDist;
      let hitNormal = null;

      const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
      const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
      const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.noShotBlock) continue;

        if (c.isRamp) {
          const rHit = this._intersectRamp(origin, dir, c, closestT);
          if (rHit && rHit.t < closestT) {
            closestT = rHit.t;
            hitNormal = rHit.normal;
          }
          continue;
        }

        // Dokładna kolizja strzałów z pionowym cylindrem (pnie drzew, słupy, pale mostu — zero niewidzialnych narożników!)
        if (c.shape === 'cylinder') {
          const ox = origin.x - c.cx;
          const oz = origin.z - c.cz;
          const r = c.radius;
          const a = dir.x * dir.x + dir.z * dir.z;
          let tCyl = Infinity;
          let nCyl = null;
          if (a > 1e-8) {
            const b = ox * dir.x + oz * dir.z;
            const cc = ox * ox + oz * oz - r * r;
            const disc = b * b - a * cc;
            if (disc >= 0) {
              const sq = Math.sqrt(disc);
              let tHit = (-b - sq) / a;
              if (tHit < 0.05) tHit = (-b + sq) / a;
              if (tHit >= 0.05 && tHit < closestT) {
                const hy = origin.y + dir.y * tHit;
                if (hy >= c.minY && hy <= c.maxY) {
                  tCyl = tHit;
                  const hx = origin.x + dir.x * tHit - c.cx;
                  const hz = origin.z + dir.z * tHit - c.cz;
                  const len = Math.hypot(hx, hz) || 1;
                  nCyl = new THREE.Vector3(hx / len, 0, hz / len);
                }
              }
            }
          }
          // Sprawdzenie górnej i dolnej podstawy cylindra (np. strzał z góry w pieniek)
          if (Math.abs(dir.y) > 1e-6) {
            for (const capY of [c.maxY, c.minY]) {
              const tCap = (capY - origin.y) / dir.y;
              if (tCap >= 0.05 && tCap < Math.min(closestT, tCyl)) {
                const hx = origin.x + dir.x * tCap - c.cx;
                const hz = origin.z + dir.z * tCap - c.cz;
                if (hx * hx + hz * hz <= r * r) {
                  tCyl = tCap;
                  nCyl = new THREE.Vector3(0, capY === c.maxY ? 1 : -1, 0);
                }
              }
            }
          }
          if (nCyl && tCyl < closestT) {
            closestT = tCyl;
            hitNormal = nCyl;
          }
          continue;
        }

        // Dokładna kolizja strzałów z elipsoidą (głazy, skały — pociski przelatują tuż nad zaokrąglonym zboczem!)
        if (c.shape === 'ellipsoid') {
          const ox = (origin.x - c.cx) / c.rx;
          const oy = (origin.y - c.cy) / c.ry;
          const oz = (origin.z - c.cz) / c.rz;
          const dx = dir.x / c.rx;
          const dy = dir.y / c.ry;
          const dz = dir.z / c.rz;
          const a = dx * dx + dy * dy + dz * dz;
          const b = ox * dx + oy * dy + oz * dz;
          const cc = ox * ox + oy * oy + oz * oz - 1.0;
          const disc = b * b - a * cc;
          if (disc >= 0) {
            const sq = Math.sqrt(disc);
            let tHit = (-b - sq) / a;
            if (tHit < 0.05) tHit = (-b + sq) / a;
            if (tHit >= 0.05 && tHit < closestT) {
              const hx = origin.x + dir.x * tHit;
              const hy = origin.y + dir.y * tHit;
              const hz = origin.z + dir.z * tHit;
              if (hy >= c.minY - 0.05) {
                closestT = tHit;
                hitNormal = new THREE.Vector3(
                  (hx - c.cx) / (c.rx * c.rx),
                  (hy - c.cy) / (c.ry * c.ry),
                  (hz - c.cz) / (c.rz * c.rz)
                ).normalize();
              }
            }
          }
          continue;
        }

        const t1 = (c.minX - origin.x) * invX;
        const t2 = (c.maxX - origin.x) * invX;
        const t3 = (c.minY - origin.y) * invY;
        const t4 = (c.maxY - origin.y) * invY;
        const t5 = (c.minZ - origin.z) * invZ;
        const t6 = (c.maxZ - origin.z) * invZ;

        const tminX = Math.min(t1, t2), tmaxX = Math.max(t1, t2);
        const tminY = Math.min(t3, t4), tmaxY = Math.max(t3, t4);
        const tminZ = Math.min(t5, t6), tmaxZ = Math.max(t5, t6);

        const tEnter = Math.max(tminX, tminY, tminZ);
        const tExit = Math.min(tmaxX, tmaxY, tmaxZ);

        if (tExit < 0 || tEnter > tExit || tEnter < 0.05 || tEnter >= closestT) continue;

        closestT = tEnter;
        if (tEnter === tminX) hitNormal = new THREE.Vector3(dir.x > 0 ? -1 : 1, 0, 0);
        else if (tEnter === tminY) hitNormal = new THREE.Vector3(0, dir.y > 0 ? -1 : 1, 0);
        else hitNormal = new THREE.Vector3(0, 0, dir.z > 0 ? -1 : 1);
      }

      return {
        hit: hitNormal !== null,
        dist: closestT,
        point: origin.clone().addScaledVector(dir, closestT),
        normal: hitNormal
      };
    }

    _raycastTargets(origin, dir, maxDist, targets, pierceAll = false) {
      const hits = [];
      const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
      const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
      const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t || !t.alive || !t.pos) continue;

        // Precyzyjna kolizja AABB dla płaskich celów (np. zbijalne szyby witryn sklepowych!)
        if (t.hitBox) {
          const hb = t.hitBox;
          const t1 = (hb.minX - origin.x) * invX, t2 = (hb.maxX - origin.x) * invX;
          const t3 = (hb.minY - origin.y) * invY, t4 = (hb.maxY - origin.y) * invY;
          const t5 = (hb.minZ - origin.z) * invZ, t6 = (hb.maxZ - origin.z) * invZ;
          const tEnter = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
          const tExit = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
          if (tExit >= 0 && tEnter <= tExit && tEnter > 0.08 && tEnter < maxDist) {
            hits.push({ target: t, dist: tEnter, point: origin.clone().addScaledVector(dir, tEnter) });
          }
          continue;
        }

        const r = (t.radius || 0.72) * 1.15;
        const oc = origin.clone().sub(t.pos);
        const b = oc.dot(dir);
        const c = oc.dot(oc) - r * r;
        const disc = b * b - c;
        if (disc < 0) continue;
        const dist = -b - Math.sqrt(disc);
        if (dist > 0.1 && dist < maxDist) {
          hits.push({ target: t, dist, point: origin.clone().addScaledVector(dir, dist) });
        }
      }
      hits.sort((a, b) => a.dist - b.dist);
      return pierceAll ? hits : (hits.length ? [hits[0]] : []);
    }

    // =========================================================
    // 5. STRZELANIE (FIRE) — HITSCAN, RAILGUN HELIX, RAKIETY, PLAZMA
    // =========================================================
    fire(eyePos, forward, isQuad, targets, onTargetHit, onNetShot, onRailResult = null) {
      this.quadVisualActive = Boolean(isQuad);
      if (this.fireCooldown > 0) return false;

      const slot = this.currentSlot;
      const def = this._getWeaponDef(slot);
      const role = this.slotRoles[slot];

      // Blokada przegrzania karabinu plazmowego
      if (role === 'plasma' && this.plasmaOverheated) {
        return false;
      }

      // Sprawdzenie amunicji
      if (Number.isFinite(this.ammo[slot])) {
        if (this.ammo[slot] <= 0) return false;
        this.ammo[slot] -= 1;
      }

      this.fireCooldown = def.cooldown * (this.perkMods.fireRateMult || 1.0);
      const dmgMult = isQuad ? 4 : 1;
      const shotColor = isQuad ? 0xc77dff : def.color;

      // Dźwięk wystrzału (kompatybilny ze wszystkimi możliwymi nazwami w AudioEngine)
      if (this.audio) {
        if (typeof this.audio.playShoot === 'function') this.audio.playShoot(slot, def);
        else if (typeof this.audio.playWeapon === 'function') this.audio.playWeapon(slot, def);
        else if (typeof this.audio.playFire === 'function') this.audio.playFire(slot, def);
      }

      // Wyznacz dokładną pozycję wylotu lufy 3D i portu wyrzutu łusek w świecie
      this.camera.updateMatrixWorld(true);
      const model = this.models[slot];
      const muzzlePos = new THREE.Vector3();
      const ejectPos = new THREE.Vector3();
      if (model) {
        model.muzzleNode.getWorldPosition(muzzlePos);
        model.ejectNode.getWorldPosition(ejectPos);
      } else {
        muzzlePos.copy(eyePos).addScaledVector(forward, 0.7);
        ejectPos.copy(muzzlePos);
      }

      // Rozbłysk lufy (3D crossed planes + dynamiczne światło)
      this._triggerMuzzleFlash(model, shotColor);

      // Odrzut modelu + drżenie kamery + kopnięcie FOV
      if (role === 'machinegun') {
        this.recoilZ = Math.min(0.11, this.recoilZ + 0.055);
        this.recoilPitch = Math.min(0.14, this.recoilPitch + 0.045);
        this.shakeMag = Math.max(this.shakeMag, 0.012);
        if (model && model.boltMesh) model.boltMesh.position.z = model.boltBaseZ + 0.075;
        this._ejectShell(ejectPos, false);
        this._spawnSmokeWisp(muzzlePos, 0.16, 0.35);
      } else if (role === 'shotgun') {
        this.recoilZ = 0.16;
        this.recoilPitch = 0.24;
        this.recoilRoll = -0.08;
        this.shakeMag = Math.max(this.shakeMag, 0.042);
        this.fovKick = 1.6;
        if (model) model.pumpTimer = 0.44;
        this._ejectShell(ejectPos, true);
        this._spawnSmokeWisp(muzzlePos, 0.28, 0.65);
        this._spawnSmokeWisp(muzzlePos.clone().addScaledVector(forward, 0.15), 0.22, 0.55);
      } else if (role === 'rocket') {
        this.recoilZ = 0.20;
        this.recoilPitch = 0.22;
        this.shakeMag = Math.max(this.shakeMag, 0.050);
        this.fovKick = 2.0;
        if (model && model.rocketTip) model.rocketTip.position.z = -0.20;
        this._spawnSmokeWisp(muzzlePos, 0.34, 0.75);
      } else if (role === 'rail') {
        this.recoilZ = 0.18;
        this.recoilPitch = 0.20;
        this.shakeMag = Math.max(this.shakeMag, 0.046);
        this.fovKick = 2.2;
        if (model) model.railCharge = 0.0;
      } else if (role === 'plasma') {
        this.recoilZ = Math.min(0.09, this.recoilZ + 0.042);
        this.recoilPitch = Math.min(0.11, this.recoilPitch + 0.032);
        this.shakeMag = Math.max(this.shakeMag, 0.010);
        this.plasmaHeat = Math.min(1.0, this.plasmaHeat + 0.085 * (this.perkMods.plasmaHeatMult || 1.0));
        if (this.plasmaHeat >= 1.0) {
          this.plasmaOverheated = true;
          this.plasmaLockTimer = 2.5;
          this._spawnSmokeWisp(ejectPos, 0.32, 0.8);
        }
      }

      // === WYKONANIE STRZAŁU WG TYPU BRONI ===
      if (role === 'machinegun' || role === 'shotgun') {
        const pellets = def.pellets || 1;
        let lastEnd = eyePos.clone().addScaledVector(forward, 60);

        for (let p = 0; p < pellets; p++) {
          const d = forward.clone();
          if (def.spread > 0) {
            d.x += (Math.random() - 0.5) * def.spread * 2;
            d.y += (Math.random() - 0.5) * def.spread * 2;
            d.z += (Math.random() - 0.5) * def.spread * 2;
            d.normalize();
          }

          const wall = this._raycastWorld(eyePos, d, 120);
          const tHits = this._raycastTargets(eyePos, d, wall.dist, targets, false);

          let endPt = wall.point;
          if (tHits.length > 0) {
            endPt = tHits[0].point;
            if (onTargetHit) onTargetHit(tHits[0].target, def.damage * dmgMult, endPt, role);
          } else if (wall.hit) {
            this._spawnDecal(wall.point, wall.normal, 'bullet', role === 'shotgun' ? 0.22 : 0.26);
            if (this.particles && this.particles.spawnBurst && (p < 4)) {
              this.particles.spawnBurst(wall.point, 0xffcc66, 4, 4.5);
            }
          }
          lastEnd = endPt;

          // Błyszcząca smuga pocisku prosto z wylotu lufy!
          if (this.particles && this.particles.spawnBeam) {
            this.particles.spawnBeam(muzzlePos, endPt, shotColor, role === 'shotgun' ? 0.014 : 0.018, 0.09);
          }
        }

        if (onNetShot) {
          onNetShot({ slot, origin: eyePos.toArray(), dir: forward.toArray(), end: lastEnd.toArray() });
        }
      } else if (role === 'rail') {
        const wall = this._raycastWorld(eyePos, forward, 180);
        // Railgun przebija wszystkich wrogów na linii strzału!
        const tHits = this._raycastTargets(eyePos, forward, wall.dist, targets, true);
        let hitCombatant = false;
        for (const h of tHits) {
          if (h.target && (h.target.kind === 'enemy' || h.target.kind === 'bot' || h.target.kind === 'player')) {
            hitCombatant = true;
          }
          if (onTargetHit) onTargetHit(h.target, def.damage * dmgMult, h.point, 'rail');
        }
        if (onRailResult) onRailResult(hitCombatant);
        if (wall.hit) {
          this._spawnDecal(wall.point, wall.normal, 'rail', 0.65);
          this._spawnShockRing(wall.point, wall.normal, shotColor, 1.35, 0.35);
          if (this.particles && this.particles.spawnBurst) {
            this.particles.spawnBurst(wall.point, shotColor, 18, 9.0);
          }
        }

        // Ikoniczny efekt Railguna: jasny rdzeń + spiralna helisa + pierścienie fali uderzeniowej!
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(muzzlePos, wall.point, 0xffffff, 0.045, 0.45);
          this.particles.spawnBeam(muzzlePos, wall.point, shotColor, 0.11, 0.55);
        }
        this._spawnRailHelix(muzzlePos, wall.point, shotColor);

        if (onNetShot) {
          onNetShot({ slot, origin: eyePos.toArray(), dir: forward.toArray(), end: wall.point.toArray() });
        }
      } else {
        // Wyrzutnia Rakiet lub Karabin Plazmowy — wylicz kierunek z lufy do punktu celownika!
        const aimWall = this._raycastWorld(eyePos, forward, 140);
        const aimPoint = aimWall.dist > 2.2 ? aimWall.point : eyePos.clone().addScaledVector(forward, 24);
        const launchDir = aimPoint.sub(muzzlePos).normalize();

        this.spawnProjectile(muzzlePos, launchDir, Object.assign({}, def, { color: shotColor, role }), dmgMult, true);

        if (onNetShot) {
          onNetShot({ slot, origin: muzzlePos.toArray(), dir: launchDir.toArray() });
        }
      }

      this._updateWeaponDisplay(slot);
      return true;
    }

    // =========================================================
    // 5B. DRUGI TRYB OGNIA (PPM / ALT-FIRE) DLA WSZYSTKICH 5 BRONI!
    // =========================================================
    setZoom(active) {
      const role = this.slotRoles[this.currentSlot];
      this.isZoomed = Boolean(active && role === 'rail');
    }

    altFire(eyePos, forward, isQuad, targets, playerPos, onTargetHit, onNetShot, onStatusMsg) {
      this.quadVisualActive = Boolean(isQuad);
      const slot = this.currentSlot;
      const def = this._getWeaponDef(slot);
      const role = this.slotRoles[slot];
      const dmgMult = isQuad ? 4 : 1;
      const shotColor = isQuad ? 0xc77dff : def.color;

      // 4. RAILGUN: Płynny zoom optyczny (obsługiwany przez przytrzymanie PPM)
      if (role === 'rail') {
        this.isZoomed = true;
        return false;
      }

      // 3. WYRZUTNIA RAKIET: Zdalna detonacja najstarszej lecącej rakiety w powietrzu (Air-Burst)!
      if (role === 'rocket') {
        let detonated = false;
        for (let i = 0; i < this.projectiles.length; i++) {
          const p = this.projectiles[i];
          if (p.isRocket && p.isLocal && !p.isGrenade) {
            p.forceDetonate = true;
            p.splashRadius = Math.max(p.splashRadius, 7.8);
            detonated = true;
            break;
          }
        }
        if (detonated) {
          if (this.audio && this.audio.playAltFire) this.audio.playAltFire('rocket_det');
          if (onStatusMsg) onStatusMsg('ZDALNA DETONACJA RAKIETY!', '#ff9933');
          return true;
        }
        // Jeśli żadna rakieta nie leci — odpal szybką rakietę (o 45% szybszą)
        if (this.fireCooldown <= 0 && (!Number.isFinite(this.ammo[slot]) || this.ammo[slot] > 0)) {
          if (Number.isFinite(this.ammo[slot])) this.ammo[slot] -= 1;
          this.fireCooldown = def.cooldown * 1.1;
          this.camera.updateMatrixWorld(true);
          const model = this.models[slot];
          const muzzlePos = new THREE.Vector3();
          if (model) model.muzzleNode.getWorldPosition(muzzlePos);
          else muzzlePos.copy(eyePos).addScaledVector(forward, 0.7);
          this._triggerMuzzleFlash(model, 0xffaa33);
          this.recoilZ = 0.22; this.recoilPitch = 0.24; this.shakeMag = Math.max(this.shakeMag, 0.055);
          if (this.audio && this.audio.playAltFire) this.audio.playAltFire('rocket_fast');
          const aimWall = this._raycastWorld(eyePos, forward, 140);
          const aimPt = aimWall.dist > 2.2 ? aimWall.point : eyePos.clone().addScaledVector(forward, 24);
          const lDir = aimPt.sub(muzzlePos).normalize();
          this.spawnProjectile(muzzlePos, lDir, Object.assign({}, def, { speed: 50, color: 0xffaa22, role: 'rocket' }), dmgMult, true);
          this._updateWeaponDisplay(slot);
          return true;
        }
        return false;
      }

      if (this.altCooldown > 0) return false;

      // 1. KARABIN MASZYNOWY: Granatnik podlufowy (odbija się i wybucha!)
      if (role === 'machinegun') {
        const cost = 5;
        if (Number.isFinite(this.ammo[slot])) {
          if (this.ammo[slot] < cost) {
            if (onStatusMsg) onStatusMsg('BRAK AMUNICJI NA GRANATNIK (5)!', '#ff6644');
            return false;
          }
          this.ammo[slot] -= cost;
        }
        this.altCooldown = 2.4 * (this.perkMods.fireRateMult || 1.0);
        this.fireCooldown = Math.max(this.fireCooldown, 0.35);

        this.camera.updateMatrixWorld(true);
        const model = this.models[slot];
        const muzzlePos = new THREE.Vector3();
        if (model) model.muzzleNode.getWorldPosition(muzzlePos);
        else muzzlePos.copy(eyePos).addScaledVector(forward, 0.7);

        this._triggerMuzzleFlash(model, 0xff8822);
        this.recoilZ = 0.16; this.recoilPitch = 0.20; this.shakeMag = Math.max(this.shakeMag, 0.038);
        this._spawnSmokeWisp(muzzlePos, 0.32, 0.75);
        if (this.audio && this.audio.playAltFire) this.audio.playAltFire('grenade');

        // Paraboliczny granat z odbiciem (grawitacja = 22)
        const gMesh = new THREE.Mesh(this._geoGrenade, this._matGrenade);
        gMesh.position.copy(muzzlePos);
        this.scene.add(gMesh);

        const gVel = forward.clone().multiplyScalar(26.0);
        gVel.y += 5.5;
        this.projectiles.push({
          mesh: gMesh,
          coreMesh: gMesh,
          light: null,
          isRocket: true,
          isGrenade: true,
          bouncesLeft: 2,
          isLocal: true,
          pos: muzzlePos.clone(),
          vel: gVel,
          damage: 86 * dmgMult,
          splashRadius: 5.8,
          colorHex: isQuad ? 0xc77dff : 0xff7722,
          life: 1.55,
          smokeAcc: 0
        });

        this._updateWeaponDisplay(slot);
        return true;
      }

      // 2. STRZELBA BOJOWA: Podwójna salwa z obu komór (18 śrucin, potężny odrzut!)
      if (role === 'shotgun') {
        if (this.fireCooldown > 0) return false;
        const cost = 2;
        if (Number.isFinite(this.ammo[slot])) {
          if (this.ammo[slot] < cost) return false;
          this.ammo[slot] -= cost;
        }
        this.fireCooldown = Math.max(0.75, def.cooldown * 1.45 * (this.perkMods.fireRateMult || 1.0));
        this.altCooldown = 1.25 * (this.perkMods.fireRateMult || 1.0);

        this.camera.updateMatrixWorld(true);
        const model = this.models[slot];
        const muzzlePos = new THREE.Vector3();
        const ejectPos = new THREE.Vector3();
        if (model) {
          model.muzzleNode.getWorldPosition(muzzlePos);
          model.ejectNode.getWorldPosition(ejectPos);
          model.pumpTimer = 0.56;
        } else {
          muzzlePos.copy(eyePos).addScaledVector(forward, 0.7);
          ejectPos.copy(muzzlePos);
        }

        this._triggerMuzzleFlash(model, shotColor);
        this.recoilZ = 0.25; this.recoilPitch = 0.34; this.recoilRoll = -0.14;
        this.shakeMag = Math.max(this.shakeMag, 0.068);
        this.fovKick = 3.0;
        this._ejectShell(ejectPos, true);
        setTimeout(() => this._ejectShell(ejectPos, true), 90);
        this._spawnSmokeWisp(muzzlePos, 0.38, 0.80);
        if (this.audio && this.audio.playAltFire) this.audio.playAltFire('double_shotgun');
        else if (this.audio && this.audio.playShoot) this.audio.playShoot(slot, def);

        const pellets = (def.pellets || 9) * 2;
        const wideSpread = (def.spread || 0.068) * 1.45;
        let lastEnd = eyePos.clone().addScaledVector(forward, 50);
        for (let p = 0; p < pellets; p++) {
          const d = forward.clone();
          d.x += (Math.random() - 0.5) * wideSpread * 2;
          d.y += (Math.random() - 0.5) * wideSpread * 2;
          d.z += (Math.random() - 0.5) * wideSpread * 2;
          d.normalize();

          const wall = this._raycastWorld(eyePos, d, 90);
          const tHits = this._raycastTargets(eyePos, d, wall.dist, targets, false);
          let endPt = wall.point;
          if (tHits.length > 0) {
            endPt = tHits[0].point;
            if (onTargetHit) onTargetHit(tHits[0].target, def.damage * dmgMult, endPt, 'shotgun');
          } else if (wall.hit) {
            if (p % 2 === 0) this._spawnDecal(wall.point, wall.normal, 'bullet', 0.22);
            if (p < 6 && this.particles && this.particles.spawnBurst) {
              this.particles.spawnBurst(wall.point, 0xffcc66, 3, 5.0);
            }
          }
          lastEnd = endPt;
          if (this.particles && this.particles.spawnBeam && p % 2 === 0) {
            this.particles.spawnBeam(muzzlePos, endPt, shotColor, 0.016, 0.11);
          }
        }
        if (onNetShot) onNetShot({ slot, origin: eyePos.toArray(), dir: forward.toArray(), end: lastEnd.toArray() });
        this._updateWeaponDisplay(slot);
        return true;
      }

      // 5. KARABIN PLAZMOWY: Impuls chłodzący EMP (zeruje temperaturę + fala uderzeniowa odrzucająca wrogów!)
      if (role === 'plasma') {
        const wasHot = this.plasmaHeat > 0.20 || this.plasmaOverheated;
        if (!wasHot && Number.isFinite(this.ammo[slot]) && this.ammo[slot] < 6) return false;
        if (!wasHot && Number.isFinite(this.ammo[slot])) this.ammo[slot] -= 6;

        const heatBonus = 1 + this.plasmaHeat * 0.9;
        this.plasmaHeat = 0;
        this.plasmaOverheated = false;
        this.plasmaLockTimer = 0;
        this.altCooldown = 3.2 * (this.perkMods.empCdMult || 1.0) * (this.perkMods.fireRateMult || 1.0);

        const center = (playerPos ? playerPos.clone() : eyePos.clone()).add(new THREE.Vector3(0, 1.0, 0));
        this._spawnShockRing(center, null, 0x44f0ff, 9.5, 0.45);
        this._triggerBlastLight(center, 0x38d4ff, 4.8, 0.35);
        this.shakeMag = Math.max(this.shakeMag, 0.045);
        this.fovKick = 2.4;
        if (this.audio && this.audio.playAltFire) this.audio.playAltFire('emp');
        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(center, 0x66f0ff, 22, 11.0);
        }

        const empRadius = 9.5;
        for (const t of targets) {
          if (!t || !t.alive || !t.pos) continue;
          const d = center.distanceTo(t.pos);
          if (d <= empRadius) {
            const push = t.pos.clone().sub(center).normalize();
            if (t.vel) {
              t.vel.x += push.x * 16.0;
              t.vel.z += push.z * 16.0;
            }
            if (onTargetHit) {
              onTargetHit(t, Math.round(32 * heatBonus * dmgMult * (1 - d / (empRadius * 1.25))), center, 'emp');
            }
          }
        }
        if (onStatusMsg) onStatusMsg('IMPULS EMP — LUFĘ SCHŁODZONO!', '#44f0ff');
        this._updateWeaponDisplay(slot);
        return true;
      }

      return false;
    }


    // =========================================================
    // 6. POCISKI 3D (RAKIETY ZE ŚWIATŁEM I DYMAMI / KULE PLAZMY)
    // =========================================================
    spawnProjectile(origin, dir, weaponDef, dmgMult = 1, isLocal = true) {
      const def = weaponDef || this._getWeaponDef(3);
      const role = def.role || this._detectSlotRole(def.slot || 3, def);
      const isRocket = (role === 'rocket');
      const colorHex = def.color !== undefined ? def.color : (isRocket ? 0xff5511 : 0x38d4ff);

      const grp = new THREE.Group();
      grp.position.copy(origin);
      const lookTarget = origin.clone().add(dir);
      grp.lookAt(lookTarget);

      let light = null;
      let coreMesh = null;

      let pooledLight = null;
      if (isRocket) {
        // Szczegółowa rakieta 3D na współdzielonych geometriach + światło z puli (zero rekompilacji shaderów!)
        const body = new THREE.Mesh(
          this._geoRocketBody,
          this.assets.getGunmetalMaterial('#4d5560', 'rkt_body', 0.78)
        );
        const tip = new THREE.Mesh(this._geoRocketTip, this._matRocketTip);
        tip.position.z = 0.32;
        const thruster = new THREE.Mesh(this._geoRocketThruster, this._matRocketThruster);
        thruster.position.z = -0.36;
        grp.add(body, tip, thruster);

        const finMat = this.assets.getGunmetalMaterial('#262a33', 'rkt_fin', 0.8);
        for (let f = 0; f < 4; f++) {
          const fin = new THREE.Mesh(this._geoRocketFin, finMat);
          fin.position.z = -0.18;
          fin.rotation.z = (f * Math.PI) / 2;
          grp.add(fin);
        }

        // Pożycz stałe światło z puli (bez dodawania nowego PointLight do sceny!)
        for (let i = 0; i < this.rocketLights.length; i++) {
          if (!this.rocketLights[i].owner) {
            pooledLight = this.rocketLights[i];
            break;
          }
        }
        coreMesh = thruster;
      } else {
        // Warstwowa kula plazmy (współdzielone geometrie)
        const core = new THREE.Mesh(this._geoPlasmaCore, this._matPlasmaWhite);
        const halo = new THREE.Mesh(
          this._geoPlasmaHalo,
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        const ring = new THREE.Mesh(
          this._geoPlasmaRing,
          new THREE.MeshBasicMaterial({ color: colorHex })
        );
        grp.add(core, halo, ring);
        coreMesh = ring;
      }

      this.scene.add(grp);
      const projObj = {
        mesh: grp,
        coreMesh,
        pooledLight,
        isRocket,
        isLocal,
        pos: origin.clone(),
        vel: dir.clone().normalize().multiplyScalar(def.speed || (isRocket ? 34 : 48)),
        damage: (def.damage || (isRocket ? 92 : 24)) * dmgMult,
        splashRadius: def.splashRadius || (isRocket ? 6.2 : 1.8),
        colorHex,
        life: 4.5,
        smokeAcc: 0
      };
      if (pooledLight) {
        pooledLight.owner = projObj;
        pooledLight.light.color.setHex(colorHex === 0xc77dff ? 0xc77dff : 0xff7722);
        pooledLight.light.position.copy(origin);
        pooledLight.light.intensity = 2.2;
      }
      this.projectiles.push(projObj);
    }

    // =========================================================
    // 7. EFEKTY BOJOWE: ŁUSKI, DECALE, HELISA RAILA, FALE UDERZENIOWE, DYM
    // =========================================================
    // Wstępne wygenerowanie wszystkich tekstur efektów (zero przycięć przy 1. strzale rakiety / plazmy / railguna!)
    warmupTextures() {
      this.assets.getGunmetalMaterial('#4d5560', 'rkt_body', 0.78);
      this.assets.getGunmetalMaterial('#262a33', 'rkt_fin', 0.8);
      for (const kind of ['bullet', 'scorch', 'plasma', 'rail']) {
        this.assets.getDecalTexture(kind);
      }
      this.assets.getSmokeSpriteTexture();
      this._refreshAllWeaponDisplays();
    }

    warmupShaders(renderer) {
      if (!renderer || !this.camera) return;
      this.warmupTextures();

      const tmp = new THREE.Group();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      tmp.position.copy(this.camera.position).addScaledVector(fwd, 4.0);
      tmp.scale.setScalar(0.001);

      const disposableMats = [];
      // Rakieta 3D (body + tip + thruster + fin)
      tmp.add(new THREE.Mesh(this._geoRocketBody, this.assets.getGunmetalMaterial('#4d5560', 'rkt_body', 0.78)));
      tmp.add(new THREE.Mesh(this._geoRocketTip, this._matRocketTip));
      tmp.add(new THREE.Mesh(this._geoRocketThruster, this._matRocketThruster));
      tmp.add(new THREE.Mesh(this._geoRocketFin, this.assets.getGunmetalMaterial('#262a33', 'rkt_fin', 0.8)));
      tmp.add(new THREE.Mesh(this._geoGrenade, this._matGrenade));
      tmp.add(new THREE.Mesh(this._geoBrassShell, this._matBrass));
      tmp.add(new THREE.Mesh(this._geoShotShell, this._matRedShell));

      // Plazma + Fala uderzeniowa + Decale + Dym + Helisa Railguna
      const haloMat = new THREE.MeshBasicMaterial({ color: 0x38d4ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      const decalMat = new THREE.MeshBasicMaterial({ map: this.assets.getDecalTexture('scorch'), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const smokeMat = new THREE.SpriteMaterial({ map: this.assets.getSmokeSpriteTexture(), transparent: true, opacity: 0.5, depthWrite: false });
      const lineMat = new THREE.LineBasicMaterial({ color: 0x44f0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
      disposableMats.push(haloMat, ringMat, decalMat, smokeMat, lineMat);

      tmp.add(new THREE.Mesh(this._geoPlasmaCore, this._matPlasmaWhite));
      tmp.add(new THREE.Mesh(this._geoPlasmaHalo, haloMat));
      tmp.add(new THREE.Mesh(this._geoShockRing, ringMat));
      tmp.add(new THREE.Mesh(this._geoDecalPlane, decalMat));
      tmp.add(new THREE.Sprite(smokeMat));
      const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      tmp.add(new THREE.Line(lineGeo, lineMat));

      // Chwilowo pokaż wszystkie 5 modeli broni (i ich rozbłyski), żeby GPU skompilował ich materiały od razu
      const prevVis = {};
      for (let s = 1; s <= 5; s++) {
        if (this.models[s]) {
          prevVis[s] = this.models[s].group.visible;
          this.models[s].group.visible = true;
          if (this.models[s].muzzleFlash) this.models[s].muzzleFlash.visible = true;
        }
      }

      this.scene.add(tmp);
      try { renderer.compile(this.scene, this.camera); } catch (e) {}
      this.scene.remove(tmp);

      for (let s = 1; s <= 5; s++) {
        if (this.models[s]) {
          this.models[s].group.visible = prevVis[s];
          if (this.models[s].muzzleFlash) this.models[s].muzzleFlash.visible = false;
        }
      }
      lineGeo.dispose();
      disposableMats.forEach((m) => m.dispose());
    }

    _triggerMuzzleFlash(model, colorHex) {
      this.muzzleLight.color.setHex(colorHex);
      this.muzzleLight.intensity = 3.8;
      this.muzzleLightTimer = 0.065;

      if (model && model.muzzleFlash) {
        model.muzzleFlash.visible = true;
        model.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        const sc = 0.85 + Math.random() * 0.45;
        model.muzzleFlash.scale.setScalar(sc);
        model.flashTimer = 0.055;
      }
    }

    _ejectShell(worldPos, isShotgun = false) {
      if (this.shells.length >= 28) {
        const old = this.shells.shift();
        this.scene.remove(old.mesh);
      }

      const geo = isShotgun ? this._geoShotShell : this._geoBrassShell;
      const mat = isShotgun ? this._matRedShell : this._matBrass;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(worldPos);
      this.scene.add(mesh);

      // Wyrzut w prawo i lekko w górę względem kamery
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.camera.quaternion);

      const vel = right.multiplyScalar(2.4 + Math.random() * 1.4)
        .addScaledVector(up, 1.5 + Math.random() * 1.0)
        .addScaledVector(back, (Math.random() - 0.5) * 0.8);

      this.shells.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3(14 + Math.random() * 14, 10 + Math.random() * 12, 12 + Math.random() * 12),
        life: 3.4
      });
    }

    _spawnDecal(point, normal, kind = 'bullet', size = 0.28) {
      if (!normal) return;
      if (this.decals.length >= this.maxDecals) {
        const old = this.decals.shift();
        this.scene.remove(old.mesh);
        old.mesh.material.dispose();
      }

      const tex = this.assets.getDecalTexture(kind);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: kind === 'scorch' ? 0.90 : 0.95,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const mesh = new THREE.Mesh(this._geoDecalPlane, mat);
      mesh.scale.set(size, size, 1);
      mesh.position.copy(point).addScaledVector(normal, 0.025 + Math.random() * 0.008);
      mesh.lookAt(point.clone().add(normal));
      mesh.rotateZ(Math.random() * Math.PI * 2);
      this.scene.add(mesh);

      this.decals.push({
        mesh,
        life: kind === 'scorch' ? 24.0 : 16.0,
        maxLife: kind === 'scorch' ? 24.0 : 16.0
      });
    }

    _spawnShockRing(point, normal, colorHex, maxScale = 2.8, duration = 0.35) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this._geoShockRing, mat);
      mesh.position.copy(point);
      if (normal) {
        mesh.position.addScaledVector(normal, 0.06);
        mesh.lookAt(point.clone().add(normal));
      } else {
        mesh.rotation.x = -Math.PI / 2;
      }
      mesh.scale.setScalar(0.15);
      this.scene.add(mesh);
      this.fxRings.push({ mesh, mat, life: duration, maxLife: duration, maxScale });
    }

    _spawnRailHelix(start, end, colorHex) {
      const dir = end.clone().sub(start);
      const dist = Math.min(120, dir.length());
      if (dist < 1.0) return;
      dir.normalize();

      const upRef = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const sideA = new THREE.Vector3().crossVectors(dir, upRef).normalize();
      const sideB = new THREE.Vector3().crossVectors(dir, sideA).normalize();

      const steps = Math.min(90, Math.max(20, Math.floor(dist * 1.4)));
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const d = t * dist;
        const ang = d * 1.85;
        const r = 0.16 * Math.sin(Math.min(1, t * 8) * Math.PI * 0.5);
        const p = start.clone()
          .addScaledVector(dir, d)
          .addScaledVector(sideA, Math.cos(ang) * r)
          .addScaledVector(sideB, Math.sin(ang) * r);
        pts.push(p);
      }

      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending
      });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      this.scene.add(line);
      this.railHelixes.push({ line, mat, life: 0.65, maxLife: 0.65 });

      // 3 pierścienie fali uderzeniowej wzdłuż wiązki Railguna
      for (const frac of [0.18, 0.50, 0.82]) {
        if (dist * frac > 2.2) {
          this._spawnShockRing(start.clone().addScaledVector(dir, dist * frac), dir, colorHex, 0.72, 0.42);
        }
      }
    }

    _spawnSmokeWisp(pos, size = 0.25, life = 0.6) {
      if (this.smokePuffs.length >= 42) {
        const old = this.smokePuffs.shift();
        this.scene.remove(old.sprite);
        old.sprite.material.dispose();
      }
      const mat = new THREE.SpriteMaterial({
        map: this.assets.getSmokeSpriteTexture(),
        transparent: true,
        opacity: 0.58,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      sprite.scale.setScalar(size);
      this.scene.add(sprite);

      this.smokePuffs.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6),
        life,
        maxLife: life,
        startSize: size
      });
    }

    _triggerBlastLight(pos, colorHex, intensity = 5.0, duration = 0.36) {
      const slot = this.blastLights[this._blastLightCursor];
      this._blastLightCursor = (this._blastLightCursor + 1) % this.blastLights.length;
      slot.light.position.copy(pos);
      slot.light.color.setHex(colorHex);
      slot.light.intensity = intensity;
      slot.baseInt = intensity;
      slot.life = duration;
      slot.maxLife = duration;
    }

    // =========================================================
    // 8. GŁÓWNA PĘTLA UPDATE (SWAY, ODRZUT, PRZEGRZANIE, POCISKI, ROCKET JUMP, FX)
    // =========================================================
    update(dt, walkBob, targets, playerPos, playerVel, onTargetHit, onSelfDamage) {
      this.time += dt;
      if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.altCooldown > 0) this.altCooldown = Math.max(0, this.altCooldown - dt);

      // Chłodzenie Plazmy (Slot 5)
      if (this.plasmaOverheated) {
        this.plasmaLockTimer = Math.max(0, this.plasmaLockTimer - dt);
        this.plasmaHeat = Math.max(0, this.plasmaHeat - 0.40 * (this.perkMods.plasmaCoolMult || 1.0) * dt);
        if (this.plasmaLockTimer <= 0 || this.plasmaHeat <= 0.02) {
          this.plasmaOverheated = false;
          this.plasmaLockTimer = 0;
        }
      } else if (this.plasmaHeat > 0) {
        this.plasmaHeat = Math.max(0, this.plasmaHeat - 0.30 * (this.perkMods.plasmaCoolMult || 1.0) * dt);
      }

      // Wygaszanie rozbłysku lufy i dynamicznych świateł wybuchów
      if (this.muzzleLightTimer > 0) {
        this.muzzleLightTimer -= dt;
        this.muzzleLight.intensity = Math.max(0, (this.muzzleLightTimer / 0.065) * 3.8);
      } else {
        this.muzzleLight.intensity = 0;
      }
      for (const b of this.blastLights) {
        if (b.life > 0) {
          b.life -= dt;
          b.light.intensity = Math.max(0, (b.life / b.maxLife) * b.baseInt);
        }
      }

      // === ANIMACJA AKTYWNEGO MODELU BRONI (SWAY + BANKING + RECOIL + DRAW + MECHANIZMY) ===
      this._updateViewmodel(dt, walkBob, playerPos, playerVel);

      // === AKTUALIZACJA POCISKÓW (RAKIETY + PLAZMA + ROCKET JUMPING) ===
      this._updateProjectiles(dt, targets, playerPos, playerVel, onTargetHit, onSelfDamage);

      // === AKTUALIZACJA ŁUSEK, DECALI, PIERŚCIENI I DYMU ===
      this._updateShellsAndFX(dt);

      // === MIKRO DRŻENIE KAMERY I KOPNIĘCIE FOV (BEZ TRWAŁEGO PRZEKRZYWIANIA POZIOMU!) ===
      if (this.shakeMag > 0.001) {
        // Bezpośrednie przypisanie '=' zamiast '+=' gwarantuje, że przechył (roll) nie kumuluje się na stałe
        this.camera.rotation.z = (Math.random() - 0.5) * this.shakeMag * 1.25;
        this.camera.rotation.x += (Math.random() - 0.5) * this.shakeMag * 0.85;
        this.shakeMag = Math.max(0, this.shakeMag - dt * 0.22);
      } else if (Math.abs(this.camera.rotation.z) > 0.0001) {
        this.camera.rotation.z = 0;
      }
      // Płynny Zoom optyczny Railguna (FOV 78 -> 34) + kopnięcie FOV przy ciężkich strzałach
      const targetZoom = (this.isZoomed && this.slotRoles[this.currentSlot] === 'rail') ? 1.0 : 0.0;
      this.zoomFactor = THREE.MathUtils.lerp(this.zoomFactor, targetZoom, Math.min(1, dt * 13));
      this.fovKick = THREE.MathUtils.lerp(this.fovKick, 0, Math.min(1, dt * 14));
      const desiredFov = THREE.MathUtils.lerp(this.baseFov, 34.0, this.zoomFactor) + this.fovKick;
      if (Math.abs(this.camera.fov - desiredFov) > 0.03) {
        this.camera.fov = desiredFov;
        this.camera.updateProjectionMatrix();
      }
    }

    _updateViewmodel(dt, walkBob, playerPos, playerVel) {
      const model = this.models[this.currentSlot];
      if (!model) return;

      // 1. Bezwładność od ruchu myszką (delta rotacji kamery)
      let dYaw = this.camera.rotation.y - this.prevCamYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = this.camera.rotation.x - this.prevCamPitch;
      this.prevCamYaw = this.camera.rotation.y;
      this.prevCamPitch = this.camera.rotation.x;

      this.swayX = THREE.MathUtils.lerp(this.swayX, THREE.MathUtils.clamp(-dYaw * 0.65, -0.055, 0.055), Math.min(1, dt * 12));
      this.swayY = THREE.MathUtils.lerp(this.swayY, THREE.MathUtils.clamp(-dPitch * 0.55, -0.045, 0.045), Math.min(1, dt * 12));

      // 2. Przechył broni przy chodzeniu na boki (strafe tilt) i skokach
      let lateralSpeed = 0;
      if (playerVel) {
        const right = new THREE.Vector3(Math.cos(this.camera.rotation.y), 0, -Math.sin(this.camera.rotation.y));
        lateralSpeed = playerVel.x * right.x + playerVel.z * right.z;
        const targetJump = THREE.MathUtils.clamp(-playerVel.y * 0.0045, -0.04, 0.035);
        this.jumpOffset = THREE.MathUtils.lerp(this.jumpOffset, targetJump, Math.min(1, dt * 10));
      }
      this.strafeTilt = THREE.MathUtils.lerp(this.strafeTilt, THREE.MathUtils.clamp(-lateralSpeed * 0.006, -0.065, 0.065), Math.min(1, dt * 9));

      // 3. Subtelne cofnięcie broni przy staniu nosem przy ścianie (zapobiega wbijaniu lufy w mur)
      if (playerPos) {
        const eye = playerPos.clone().add(new THREE.Vector3(0, 1.55, 0));
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const wProbe = this._raycastWorld(eye, fwd, 0.92);
        const wantPull = wProbe.hit ? Math.max(0, (0.92 - wProbe.dist) * 0.42) : 0;
        this.wallPullback = THREE.MathUtils.lerp(this.wallPullback, wantPull, Math.min(1, dt * 14));
      }

      // 4. Powrót odrzutu i animacja wyciągania broni
      this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 14));
      this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 12));
      this.recoilRoll = THREE.MathUtils.lerp(this.recoilRoll, 0, Math.min(1, dt * 10));
      if (this.switchProgress < 1.0) {
        this.switchProgress = Math.min(1.0, this.switchProgress + dt * 4.8);
      }
      const switchEase = 1 - Math.pow(1 - this.switchProgress, 3);
      const drawDropY = (1 - switchEase) * -0.32;
      const drawPitch = (1 - switchEase) * -0.45;

      // 5. Rytmiczne kołysanie przy biegu i oddychanie w bezruchu
      const bobX = Math.cos(walkBob * 0.5) * 0.016;
      const bobY = Math.abs(Math.sin(walkBob * 0.5)) * 0.018 + Math.sin(this.time * 2.1) * 0.003;

      const zShiftX = -this.zoomFactor * 0.14;
      const zShiftY = -this.zoomFactor * 0.10;
      this.weaponRoot.position.set(
        this.swayX + bobX + zShiftX,
        this.swayY - bobY + this.jumpOffset + drawDropY + zShiftY,
        this.recoilZ + this.wallPullback
      );
      this.weaponRoot.rotation.set(
        this.recoilPitch + drawPitch,
        this.swayX * 1.4,
        this.strafeTilt + this.recoilRoll
      );

      // 6. Ukryj rozbłysk 3D po krótkim czasie
      if (model.flashTimer > 0) {
        model.flashTimer -= dt;
        if (model.flashTimer <= 0 && model.muzzleFlash) model.muzzleFlash.visible = false;
      }

      // 7. Mechanizmy specyficzne dla każdego modelu
      if (model.boltMesh) {
        model.boltMesh.position.z = THREE.MathUtils.lerp(model.boltMesh.position.z, model.boltBaseZ, Math.min(1, dt * 22));
      }
      if (model.pumpGroup && model.pumpTimer > 0) {
        model.pumpTimer = Math.max(0, model.pumpTimer - dt);
        const pFrac = 1 - (model.pumpTimer / 0.44);
        const slide = Math.sin(pFrac * Math.PI) * 0.13;
        model.pumpGroup.position.z = model.pumpBaseZ + slide;
      }
      if (model.rocketTip) {
        model.rocketTip.position.z = THREE.MathUtils.lerp(model.rocketTip.position.z, -0.53, Math.min(1, dt * 4.5));
      }
      for (const p of model.pistons) {
        p.mesh.position.z = p.baseZ + this.recoilZ * 0.65;
      }

      // Railgun: ładowanie kondensatora i żywe łuki elektryczne między szynami
      if (model.role === 'rail') {
        model.railCharge = Math.min(1.0, model.railCharge + dt / Math.max(0.2, model.def.cooldown));
        if (model.railCore) model.railCore.rotation.z += dt * (1.2 + model.railCharge * 5.0);
        if (model.railGlowMat) {
          model.railGlowMat.emissiveIntensity = 0.25 + model.railCharge * 1.45;
        }
        const showArc = model.railCharge > 0.72;
        for (const arc of model.railArcs) {
          arc.visible = showArc;
          if (showArc) {
            const attr = arc.geometry.attributes.position;
            for (let k = 0; k < 7; k++) {
              const z = -0.14 - (k / 6) * 0.56;
              attr.setXYZ(k, (Math.random() - 0.5) * 0.068, 0.032 + (Math.random() - 0.5) * 0.025, z);
            }
            attr.needsUpdate = true;
          }
        }
      }

      // Plazma: obracające się pierścienie, termiczne żarzenie cewek i klapy chłodzenia przy przegrzaniu!
      if (model.role === 'plasma') {
        const spin = 1.6 + this.plasmaHeat * 11.0;
        if (model.plasmaRings[0]) model.plasmaRings[0].rotation.z += dt * spin;
        if (model.plasmaRings[1]) model.plasmaRings[1].rotation.z -= dt * spin * 1.3;

        if (model.plasmaCoilMat) {
          if (this.plasmaHeat > 0.15) {
            const h = THREE.MathUtils.clamp((this.plasmaHeat - 0.15) / 0.85, 0, 1);
            model.plasmaCoilMat.emissive.setRGB(h * 1.0, h * h * 0.38, 0.04);
            model.plasmaCoilMat.emissiveIntensity = h * 1.8;
          } else {
            model.plasmaCoilMat.emissiveIntensity = 0;
          }
        }
        if (model.plasmaCoreMat) {
          const pulse = 1.2 + Math.sin(this.time * (8 + this.plasmaHeat * 16)) * 0.35;
          model.plasmaCoreMat.emissiveIntensity = pulse;
          if (this.plasmaOverheated) model.plasmaCoreMat.emissive.setHex(0xff3b18);
          else model.plasmaCoreMat.emissive.setHex(this.quadVisualActive ? 0xc77dff : 0x28c8ff);
        }

        const targetFlap = this.plasmaOverheated ? 0.62 : (this.plasmaHeat * 0.18);
        for (const v of model.plasmaVents) {
          v.pivot.rotation.z = THREE.MathUtils.lerp(v.pivot.rotation.z, -v.side * targetFlap, Math.min(1, dt * 10));
        }

        // Sycząca para z otwartych klap przy przegrzaniu
        if (this.plasmaOverheated && Math.random() < dt * 14) {
          const vp = new THREE.Vector3();
          model.ejectNode.getWorldPosition(vp);
          this._spawnSmokeWisp(vp, 0.18, 0.45);
        }
      }

      this._updateWeaponDisplay(this.currentSlot);
    }

    _updateProjectiles(dt, targets, playerPos, playerVel, onTargetHit, onSelfDamage) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        if (p.isGrenade) {
          p.vel.y -= 22.0 * dt;
        }

        const stepVec = p.vel.clone().multiplyScalar(dt);
        const stepLen = stepVec.length();
        const stepDir = stepLen > 1e-5 ? stepVec.clone().divideScalar(stepLen) : new THREE.Vector3(0, 0, -1);

        // Śledzenie kolizji ścian i celów w kroku klatki (zero przeskakiwania cienkich przeszkód!)
        const wall = this._raycastWorld(p.pos, stepDir, stepLen + 0.18);
        const tHits = this._raycastTargets(p.pos, stepDir, Math.min(wall.dist, stepLen + 0.35), targets, false);

        let hitPoint = null;
        let hitNormal = null;
        let directTarget = null;

        if (p.forceDetonate) {
          hitPoint = p.pos.clone();
        } else if (tHits.length > 0) {
          directTarget = tHits[0].target;
          hitPoint = tHits[0].point;
        } else if (wall.hit && wall.dist <= stepLen + 0.18) {
          if (p.isGrenade && p.bouncesLeft > 0) {
            // Odbicie granatu podlufowego od ściany lub podłogi!
            p.bouncesLeft -= 1;
            p.pos.copy(wall.point).addScaledVector(wall.normal, 0.12);
            const vn = p.vel.dot(wall.normal);
            p.vel.addScaledVector(wall.normal, -1.65 * vn);
            p.vel.multiplyScalar(0.68);
            p.mesh.position.copy(p.pos);
            continue;
          }
          hitPoint = wall.point;
          hitNormal = wall.normal;
        }

        if (hitPoint || p.life <= 0) {
          if (!hitPoint && p.isGrenade) hitPoint = p.pos.clone();
          const boomPos = hitPoint || p.pos;
          if (hitPoint) {
            if (p.isRocket) {
              if (this.audio && this.audio.playExplosion) this.audio.playExplosion(boomPos);
              if (this.particles && this.particles.spawnExplosion) {
                this.particles.spawnExplosion(boomPos, p.colorHex, p.splashRadius);
              } else if (this.particles && this.particles.spawnBurst) {
                this.particles.spawnBurst(boomPos, p.colorHex, 28, 12.5);
              }
              this._spawnShockRing(boomPos, hitNormal, 0xffaa33, p.splashRadius * 0.75, 0.42);
              this._triggerBlastLight(boomPos, 0xff6b22, 5.5, 0.42);
              if (hitNormal) this._spawnDecal(boomPos, hitNormal, 'scorch', 2.2);

              // Obrażenia obszarowe (splash) dla wrogów i beczek
              if (p.isLocal && onTargetHit) {
                for (const t of targets) {
                  if (!t || !t.alive || !t.pos) continue;
                  const d = boomPos.distanceTo(t.pos);
                  if (d <= p.splashRadius) {
                    const mult = t === directTarget ? 1.0 : Math.max(0.2, 1 - d / p.splashRadius);
                    onTargetHit(t, Math.round(p.damage * mult), boomPos, p.isGrenade ? 'grenade' : 'rocket');
                  }
                }
              }

              // ROCKET JUMP + wstrząs kamery dla gracza!
              if (p.isLocal && playerPos) {
                const pCenter = playerPos.clone().add(new THREE.Vector3(0, 0.95, 0));
                const selfDist = boomPos.distanceTo(pCenter);
                if (selfDist < 12.0) {
                  this.shakeMag = Math.max(this.shakeMag, (1 - selfDist / 12.0) * 0.085);
                }
                if (selfDist <= p.splashRadius) {
                  const falloff = 1 - selfDist / p.splashRadius;
                  const rjMult = (this.perkMods && this.perkMods.rocketJumpBoost) ? this.perkMods.rocketJumpBoost : 1.0;
                  if (playerVel) {
                    const push = pCenter.clone().sub(boomPos);
                    if (push.lengthSq() < 0.01) push.set(0, 1, 0);
                    push.normalize();
                    playerVel.x += push.x * (12.5 * falloff * rjMult);
                    playerVel.y = Math.max(playerVel.y, (13.5 * falloff + 4.5) * rjMult);
                    playerVel.z += push.z * (12.5 * falloff * rjMult);
                  }
                  const selfDmg = (this.perkMods && this.perkMods.noSelfBlastDamage) ? 0 : Math.round(30 * falloff);
                  if (onSelfDamage && selfDmg > 2) onSelfDamage(selfDmg);
                }
              }
            } else {
              // Trafienie kuli Plazmy
              if (this.particles && this.particles.spawnBurst) {
                this.particles.spawnBurst(boomPos, p.colorHex, 9, 6.5);
              }
              this._spawnShockRing(boomPos, hitNormal, p.colorHex, 0.72, 0.24);
              this._triggerBlastLight(boomPos, p.colorHex, 2.2, 0.16);
              if (hitNormal) this._spawnDecal(boomPos, hitNormal, 'plasma', 0.42);
              if (p.isLocal && directTarget && onTargetHit) {
                onTargetHit(directTarget, Math.round(p.damage), boomPos, 'plasma');
              }
            }
          }

          if (p.pooledLight) {
            p.pooledLight.light.intensity = 0;
            p.pooledLight.light.position.set(0, -500, 0);
            p.pooledLight.owner = null;
            p.pooledLight = null;
          }
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }

        // Przesuń pocisk dalej i rysuj smugi dymu / pulsowanie
        p.pos.add(stepVec);
        p.mesh.position.copy(p.pos);
        if (p.pooledLight) {
          p.pooledLight.light.position.copy(p.pos);
        }

        if (p.isRocket) {
          if (p.coreMesh) {
            p.coreMesh.scale.set(0.85 + Math.random() * 0.35, 0.85 + Math.random() * 0.35, 0.85 + Math.random() * 0.5);
          }
          p.smokeAcc += dt;
          if (p.smokeAcc >= 0.025) {
            p.smokeAcc = 0;
            this._spawnSmokeWisp(p.pos.clone().addScaledVector(stepDir, -0.35), 0.26, 0.55);
          }
        } else if (p.coreMesh) {
          p.coreMesh.rotation.x += dt * 12;
          p.coreMesh.rotation.y += dt * 15;
        }
      }
    }

    _updateShellsAndFX(dt) {
      // 1. Odbijające się łuski
      for (let i = this.shells.length - 1; i >= 0; i--) {
        const s = this.shells[i];
        s.life -= dt;
        s.vel.y -= 18.0 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += s.rotVel.x * dt;
        s.mesh.rotation.y += s.rotVel.y * dt;
        s.mesh.rotation.z += s.rotVel.z * dt;

        // Proste odbicie od podłoża
        if (s.mesh.position.y < 0.03 && s.mesh.position.y > -0.35 && s.vel.y < 0) {
          s.mesh.position.y = 0.03;
          s.vel.y = Math.abs(s.vel.y) * 0.42;
          s.vel.x *= 0.68;
          s.vel.z *= 0.68;
          s.rotVel.multiplyScalar(0.65);
        }
        if (s.life < 0.6) s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.6));
        if (s.life <= 0) {
          this.scene.remove(s.mesh);
          this.shells.splice(i, 1);
        }
      }

      // 2. Pierścienie fal uderzeniowych
      for (let i = this.fxRings.length - 1; i >= 0; i--) {
        const r = this.fxRings[i];
        r.life -= dt;
        const frac = 1 - Math.max(0, r.life / r.maxLife);
        r.mesh.scale.setScalar(0.15 + frac * r.maxScale);
        r.mat.opacity = Math.max(0, (1 - frac) * 0.9);
        if (r.life <= 0) {
          this.scene.remove(r.mesh);
          r.mat.dispose();
          this.fxRings.splice(i, 1);
        }
      }

      // 3. Helisy Railguna
      for (let i = this.railHelixes.length - 1; i >= 0; i--) {
        const h = this.railHelixes[i];
        h.life -= dt;
        h.mat.opacity = Math.max(0, (h.life / h.maxLife) * 0.95);
        if (h.life <= 0) {
          this.scene.remove(h.line);
          h.line.geometry.dispose();
          h.mat.dispose();
          this.railHelixes.splice(i, 1);
        }
      }

      // 4. Obłoki dymu wylotowego i smugi rakiet
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i];
        sm.life -= dt;
        sm.sprite.position.addScaledVector(sm.vel, dt);
        const frac = 1 - Math.max(0, sm.life / sm.maxLife);
        sm.sprite.scale.setScalar(sm.startSize * (1 + frac * 2.4));
        sm.sprite.material.opacity = Math.max(0, (1 - frac) * 0.52);
        if (sm.life <= 0) {
          this.scene.remove(sm.sprite);
          sm.sprite.material.dispose();
          this.smokePuffs.splice(i, 1);
        }
      }

      // 5. Stopniowe znikanie najstarszych decali na ścianach
      for (let i = this.decals.length - 1; i >= 0; i--) {
        const d = this.decals[i];
        d.life -= dt;
        if (d.life < 2.5) {
          d.mesh.material.opacity = Math.max(0, (d.life / 2.5) * 0.9);
        }
        if (d.life <= 0) {
          this.scene.remove(d.mesh);
          d.mesh.material.dispose();
          this.decals.splice(i, 1);
        }
      }
    }
  }

  Quake.WeaponSystem = WeaponSystem;
})();
