(function () {
  window.Quake = window.Quake || {};

  class TextureFactory {
    constructor() {
      this.cache = {};
    }

    _makeCanvas(size) {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      return c;
    }

    _createRng(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    _toTexture(canvas, repeatX = 1, repeatY = 1) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      return tex;
    }

    _applyStonePoresAndCracks(ctx, bctx, size, seed, opts = {}) {
      const rng = this._createRng(seed);
      const poreCount = opts.pores || 3200;
      const crackCount = opts.cracks || 16;

      for (let i = 0; i < poreCount; i++) {
        const x = Math.floor(rng() * size);
        const y = Math.floor(rng() * size);
        const roll = rng();

        if (roll < 0.45) {
          const w = rng() < 0.25 ? 2 : 1;
          const h = rng() < 0.25 ? 2 : 1;
          ctx.fillStyle = `rgba(12, 8, 6, ${0.18 + rng() * 0.25})`;
          ctx.fillRect(x, y, w, h);
          if (bctx) {
            bctx.fillStyle = `rgba(35, 35, 35, ${0.25 + rng() * 0.3})`;
            bctx.fillRect(x, y, w, h);
          }
        } else if (roll < 0.78) {
          ctx.fillStyle = `rgba(0, 0, 0, ${0.08 + rng() * 0.14})`;
          ctx.fillRect(x, y, 2, 1);
        } else {
          ctx.fillStyle = `rgba(235, 205, 180, ${0.04 + rng() * 0.07})`;
          ctx.fillRect(x, y, 1, 1);
          if (bctx) {
            bctx.fillStyle = 'rgba(225, 225, 225, 0.14)';
            bctx.fillRect(x, y, 1, 1);
          }
        }
      }

      for (let c = 0; c < crackCount; c++) {
        let cx = rng() * size;
        let cy = rng() * size;
        let angle = rng() * Math.PI * 2;
        const steps = 12 + Math.floor(rng() * 18);

        for (let s = 0; s < steps; s++) {
          angle += (rng() - 0.5) * 1.15;
          cx = (cx + Math.cos(angle) * 1.6 + size) % size;
          cy = (cy + Math.sin(angle) * 1.6 + size) % size;

          const px = Math.floor(cx);
          const py = Math.floor(cy);

          ctx.fillStyle = 'rgba(14, 9, 7, 0.52)';
          ctx.fillRect(px, py, 1, 1);
          if (rng() < 0.35) {
            ctx.fillRect((px + 1) % size, py, 1, 1);
          }

          ctx.fillStyle = 'rgba(220, 195, 175, 0.08)';
          ctx.fillRect((px + 1) % size, (py + 1) % size, 1, 1);

          if (bctx) {
            bctx.fillStyle = 'rgba(20, 20, 20, 0.65)';
            bctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }

    getStoneTextures(rx = 1, ry = 1) {
      const key = `stone_${rx}_${ry}`;
      if (this.cache[key]) return this.cache[key];

      const size = 256;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');

      const b = this._makeCanvas(size);
      const bctx = b.getContext('2d');

      const rng = this._createRng(104729);

      ctx.fillStyle = '#1b1411';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#383838';
      bctx.fillRect(0, 0, size, size);

      const rows = 8;
      const rowH = size / rows;
      const cols = 4;
      const colW = size / cols;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let col = -1; col <= cols; col++) {
          const x = Math.round(col * colW + offset);
          const y = Math.round(r * rowH);
          const w = Math.round(colW) - 3;
          const h = Math.round(rowH) - 3;

          const baseVal = 46 + Math.floor(rng() * 20);
          const warmShift = Math.floor(rng() * 10);
          ctx.fillStyle = `rgb(${baseVal + 12 + warmShift}, ${baseVal + 4}, ${baseVal})`;
          ctx.fillRect(x + 1, y + 1, w, h);

          ctx.fillStyle = 'rgba(255, 225, 195, 0.08)';
          ctx.fillRect(x + 1, y + 1, w, 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.fillRect(x + 1, y + h - 1, w, 2);

          const bumpVal = 165 + Math.floor(rng() * 35);
          bctx.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
          bctx.fillRect(x + 2, y + 2, w - 2, h - 2);
        }
      }

      this._applyStonePoresAndCracks(ctx, bctx, size, 20261, { pores: 3600, cracks: 22 });

      const result = {
        map: this._toTexture(c, rx, ry),
        bumpMap: this._toTexture(b, rx, ry)
      };
      this.cache[key] = result;
      return result;
    }

    getMetalTextures(rx = 1, ry = 1) {
      const key = `metal_${rx}_${ry}`;
      if (this.cache[key]) return this.cache[key];

      const size = 256;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');

      const b = this._makeCanvas(size);
      const bctx = b.getContext('2d');

      const rng = this._createRng(88173);

      ctx.fillStyle = '#38302c';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#888888';
      bctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 900; i++) {
        const sx = Math.floor(rng() * size);
        const sy = Math.floor(rng() * size);
        const len = 6 + Math.floor(rng() * 18);
        ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(sx, sy, len, 1);
      }

      ctx.strokeStyle = '#181210';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();

      bctx.strokeStyle = '#252525';
      bctx.lineWidth = 3;
      bctx.strokeRect(2, 2, size - 4, size - 4);

      for (let i = 0; i < 42; i++) {
        const rxp = Math.floor(rng() * size);
        const ryp = Math.floor(rng() * size);
        const rad = 6 + rng() * 18;
        const grad = ctx.createRadialGradient(rxp, ryp, 1, rxp, ryp, rad);
        grad.addColorStop(0, 'rgba(130, 52, 18, 0.32)');
        grad.addColorStop(0.6, 'rgba(95, 38, 14, 0.16)');
        grad.addColorStop(1, 'rgba(95, 38, 14, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(rxp, ryp, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      const rivets = [16, size / 2 - 16, size / 2 + 16, size - 16];
      for (const x of rivets) {
        for (const y of rivets) {
          ctx.fillStyle = '#1c1613';
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#75685e';
          ctx.beginPath();
          ctx.arc(x - 0.5, y - 0.5, 2.8, 0, Math.PI * 2);
          ctx.fill();

          bctx.fillStyle = '#e5e5e5';
          bctx.beginPath();
          bctx.arc(x, y, 3, 0, Math.PI * 2);
          bctx.fill();
        }
      }

      const result = {
        map: this._toTexture(c, rx, ry),
        bumpMap: this._toTexture(b, rx, ry)
      };
      this.cache[key] = result;
      return result;
    }

    getSpaceDeckTextures(rx = 1, ry = 1) {
      const key = `spacedeck_${rx}_${ry}`;
      if (this.cache[key]) return this.cache[key];

      const size = 256;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');

      const b = this._makeCanvas(size);
      const bctx = b.getContext('2d');

      const rng = this._createRng(314159);

      ctx.fillStyle = '#1d2433';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 1600; i++) {
        const sx = Math.floor(rng() * size);
        const sy = Math.floor(rng() * size);
        ctx.fillStyle = rng() < 0.5 ? 'rgba(140, 195, 255, 0.04)' : 'rgba(5, 8, 16, 0.22)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      ctx.strokeStyle = '#0d111a';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.strokeRect(size / 2, 2, size / 2 - 2, size / 2 - 2);
      ctx.strokeRect(2, size / 2, size / 2 - 2, size / 2 - 2);

      ctx.strokeStyle = 'rgba(56, 212, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, size - 16, size - 16);

      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 4;
      bctx.strokeRect(2, 2, size - 4, size - 4);

      const result = {
        map: this._toTexture(c, rx, ry),
        bumpMap: this._toTexture(b, rx, ry)
      };
      this.cache[key] = result;
      return result;
    }

    getRuneWallTexture() {
      if (this.cache.rune) return this.cache.rune;
      const size = 256;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');

      const b = this._makeCanvas(size);
      const bctx = b.getContext('2d');

      ctx.fillStyle = '#251d23';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#8c8c8c';
      bctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = '#140f13';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, size - 6, size - 6);
      ctx.strokeStyle = '#3a2e38';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 16, size - 32, size - 32);

      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 5;
      bctx.strokeRect(16, 16, size - 32, size - 32);

      for (const cx of [18, size - 34]) {
        for (const cy of [18, size - 34]) {
          ctx.fillStyle = '#322830';
          ctx.fillRect(cx, cy, 16, 16);
          ctx.strokeStyle = '#140f13';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx, cy, 16, 16);

          bctx.fillStyle = '#bcbcbc';
          bctx.fillRect(cx + 1, cy + 1, 14, 14);
        }
      }

      this._applyStonePoresAndCracks(ctx, bctx, size, 55109, { pores: 2800, cracks: 14 });

      const e = this._makeCanvas(size);
      const ectx = e.getContext('2d');
      ectx.fillStyle = '#000000';
      ectx.fillRect(0, 0, size, size);

      const mid = size / 2;
      ectx.save();
      ectx.shadowColor = '#a84dff';
      ectx.shadowBlur = 16;

      ectx.strokeStyle = '#a84dff';
      ectx.lineWidth = 7;
      ectx.beginPath();
      ectx.arc(mid, mid, 84, 0, Math.PI * 2);
      ectx.stroke();

      ectx.strokeStyle = '#c382ff';
      ectx.lineWidth = 3;
      ectx.beginPath();
      ectx.arc(mid, mid, 68, 0, Math.PI * 2);
      ectx.stroke();

      const drawDiamond = (rx, ry, fill, stroke) => {
        ectx.beginPath();
        ectx.moveTo(mid, mid - ry);
        ectx.lineTo(mid + rx, mid);
        ectx.lineTo(mid, mid + ry);
        ectx.lineTo(mid - rx, mid);
        ectx.closePath();
        if (fill) {
          ectx.fillStyle = fill;
          ectx.fill();
        }
        if (stroke) {
          ectx.strokeStyle = stroke;
          ectx.lineWidth = 2;
          ectx.stroke();
        }
      };

      drawDiamond(36, 98, '#7326d2', '#d296ff');
      drawDiamond(20, 76, '#be78ff', null);
      drawDiamond(7, 58, '#f8e8ff', null);
      ectx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(e, 0, 0);
      ctx.restore();

      const result = {
        map: this._toTexture(c, 1, 1),
        emissiveMap: this._toTexture(e, 1, 1),
        bumpMap: this._toTexture(b, 1, 1)
      };
      this.cache.rune = result;
      return result;
    }

    getLavaTexture() {
      if (this.cache.lava) return this.cache.lava;
      const size = 256;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      const rng = this._createRng(77321);

      ctx.fillStyle = '#9e1e04';
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 150; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 8 + rng() * 22;
        const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
        grad.addColorStop(0, '#ffd859');
        grad.addColorStop(0.5, '#ff5500');
        grad.addColorStop(1, 'rgba(130, 18, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 55; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 3 + rng() * 8;
        ctx.fillStyle = 'rgba(38, 10, 4, 0.55)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = this._toTexture(c, 4, 4);
      this.cache.lava = tex;
      return tex;
    }

    getJumpPadTexture(colorHex = '#ff9914', arrowHex = '#ffbb33', isVertical = false) {
      const key = `jumppad_${colorHex}_${isVertical ? 'v' : 'd'}`;
      if (this.cache[key]) return this.cache[key];
      const size = 128;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#141924';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, size - 12, size - 12);

      if (isVertical) {
        // Koncentryczne pierścienie dla wyrzutni pionowej
        ctx.strokeStyle = arrowHex;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(64, 64, 34, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(64, 64, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = arrowHex;
        ctx.beginPath();
        ctx.arc(64, 64, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Wyraźna podwójna strzałka kierunkowa (domyślnie wskazuje -Z / Północ przy rotation.y = 0)
        ctx.fillStyle = arrowHex;
        ctx.beginPath();
        ctx.moveTo(64, 16);
        ctx.lineTo(104, 62);
        ctx.lineTo(82, 62);
        ctx.lineTo(82, 110);
        ctx.lineTo(46, 110);
        ctx.lineTo(46, 62);
        ctx.lineTo(24, 62);
        ctx.closePath();
        ctx.fill();
      }

      const tex = this._toTexture(c, 1, 1);
      this.cache[key] = tex;
      return tex;
    }

    getBarrelTexture() {
      if (this.cache.barrel) return this.cache.barrel;
      const size = 128;
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      const rng = this._createRng(4412);

      ctx.fillStyle = '#8f2414';
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = '#e6a822';
      ctx.fillRect(0, 44, size, 40);

      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,180,0.08)';
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
      }

      ctx.fillStyle = '#1a0e0a';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TNT', 64, 74);

      const tex = this._toTexture(c, 1, 1);
      this.cache.barrel = tex;
      return tex;
    }

    createSkyDome(skyType = 'hell') {
      const c = this._makeCanvas(512);
      const ctx = c.getContext('2d');
      const rng = this._createRng(skyType === 'space' ? 424242 : 9901);

      if (skyType === 'space') {
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0.0, '#010208');
        grad.addColorStop(0.45, '#070c24');
        grad.addColorStop(0.75, '#11163d');
        grad.addColorStop(1.0, '#03040d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 45; i++) {
          const nx = rng() * 512;
          const ny = 120 + rng() * 260;
          const nr = 30 + rng() * 55;
          const ngrad = ctx.createRadialGradient(nx, ny, 2, nx, ny, nr);
          ngrad.addColorStop(0, rng() < 0.5 ? 'rgba(56, 130, 255, 0.14)' : 'rgba(155, 70, 255, 0.12)');
          ngrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = ngrad;
          ctx.beginPath();
          ctx.arc(nx, ny, nr, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < 650; i++) {
          const sx = rng() * 512;
          const sy = rng() * 512;
          const bright = 0.4 + rng() * 0.6;
          const sz = rng() < 0.12 ? 2 : 1;
          ctx.fillStyle = rng() < 0.2
            ? `rgba(140, 210, 255, ${bright})`
            : `rgba(255, 245, 230, ${bright})`;
          ctx.fillRect(sx, sy, sz, sz);
        }

        const px = 355;
        const py = 155;
        const pgrad = ctx.createRadialGradient(px - 10, py - 10, 4, px, py, 34);
        pgrad.addColorStop(0, '#78b8ff');
        pgrad.addColorStop(0.6, '#274c8a');
        pgrad.addColorStop(1, '#091326');
        ctx.fillStyle = pgrad;
        ctx.beginPath();
        ctx.arc(px, py, 34, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(165, 215, 255, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(px, py, 64, 14, -0.28, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0.0, '#120706');
        grad.addColorStop(0.45, '#3b150e');
        grad.addColorStop(0.75, '#6e2614');
        grad.addColorStop(1.0, '#1c0b08');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 85; i++) {
          const x = rng() * 512;
          const y = 60 + rng() * 240;
          ctx.fillStyle = 'rgba(20, 8, 6, 0.32)';
          ctx.beginPath();
          ctx.ellipse(x, y, 35 + rng() * 30, 10 + rng() * 10, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = '#ff6b3d';
        ctx.beginPath();
        ctx.arc(360, 130, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      const geo = new THREE.SphereGeometry(260, 24, 16);
      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
      return new THREE.Mesh(geo, mat);
    }
  }

  Quake.TextureFactory = TextureFactory;
})();
