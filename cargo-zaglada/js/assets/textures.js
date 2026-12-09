(function () {
  window.Quake = window.Quake || {};

  class TextureFactory {
    constructor() {
      this._cache = new Map();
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

    _wrapTexture(canvas, rx = 1, ry = 1) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }

    // =========================================================
    // 1. KAMIENNE MURY I POSADZKI PBR (Albedo + Bump + Roughness + Metalness)
    // =========================================================
    getStoneTextures(rx = 1, ry = 1) {
      const key = `stone_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);

      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#2b211c'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#202020'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#e6e6e6'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#080808'; ctxM.fillRect(0, 0, size, size);

      const rows = 4;
      const rowH = size / rows;

      for (let r = 0; r < rows; r++) {
        const cols = (r % 2 === 0) ? 2 : 3;
        const colW = size / cols;
        const offsetX = (r % 2 === 1) ? colW * 0.5 : 0;

        for (let c = -1; c <= cols; c++) {
          const bx = c * colW + offsetX;
          const by = r * rowH;
          const pad = 3;
          const bw = colW - pad * 2;
          const bh = rowH - pad * 2;
          const rnd = this._hash(c + 10, r + 20, 3);

          const shade = Math.round(98 + rnd * 32);
          ctxA.fillStyle = `rgb(${shade + 18},${shade + 6},${shade - 4})`;
          ctxA.fillRect(bx + pad, by + pad, bw, bh);

          const bumpVal = Math.round(165 + rnd * 45);
          ctxB.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
          ctxB.fillRect(bx + pad, by + pad, bw, bh);

          const roughVal = Math.round(155 + (1 - rnd) * 45);
          ctxR.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
          ctxR.fillRect(bx + pad, by + pad, bw, bh);

          const metVal = Math.round(14 + rnd * 16);
          ctxM.fillStyle = `rgb(${metVal},${metVal},${metVal})`;
          ctxM.fillRect(bx + pad, by + pad, bw, bh);

          ctxA.fillStyle = 'rgba(255, 232, 205, 0.22)';
          ctxA.fillRect(bx + pad, by + pad, bw, 3);
          ctxA.fillRect(bx + pad, by + pad, 3, bh);
          ctxA.fillStyle = 'rgba(15, 10, 7, 0.32)';
          ctxA.fillRect(bx + pad, by + pad + bh - 3, bw, 3);
          ctxA.fillRect(bx + pad + bw - 3, by + pad, 3, bh);

          ctxB.fillStyle = '#ebebeb';
          ctxB.fillRect(bx + pad + 1, by + pad + 1, bw - 2, 2);
          ctxB.fillStyle = '#555555';
          ctxB.fillRect(bx + pad + 1, by + pad + bh - 3, bw - 2, 2);
        }
      }

      for (let i = 0; i < 1500; i++) {
        const px = this._hash(i, 1, 7) * size;
        const py = this._hash(i, 2, 7) * size;
        const sz = 1 + this._hash(i, 3, 7) * 3.5;
        const dark = this._hash(i, 4, 7) > 0.45;

        ctxA.fillStyle = dark ? 'rgba(24, 16, 12, 0.18)' : 'rgba(235, 210, 185, 0.14)';
        ctxA.fillRect(px, py, sz, sz);
        ctxB.fillStyle = dark ? 'rgba(45, 45, 45, 0.25)' : 'rgba(235, 235, 235, 0.2)';
        ctxB.fillRect(px, py, sz, sz);
        ctxR.fillStyle = dark ? 'rgba(115, 115, 115, 0.22)' : 'rgba(230, 230, 230, 0.18)';
        ctxR.fillRect(px, py, sz * 1.4, sz * 1.4);
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 2. PŁYTY PANCERNE I STAL PRZEMYSŁOWA PBR
    // =========================================================
    getMetalTextures(rx = 1, ry = 1) {
      const key = `metal_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);

      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#282e38'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#282828'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#d4d4d4'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#262626'; ctxM.fillRect(0, 0, size, size);

      const half = size / 2;
      const panels = [
        [3, 3, half - 6, half - 6],
        [half + 3, 3, half - 6, half - 6],
        [3, half + 3, half - 6, half - 6],
        [half + 3, half + 3, half - 6, half - 6]
      ];

      panels.forEach(([px, py, pw, ph], idx) => {
        const grad = ctxA.createLinearGradient(px, py, px + pw, py + ph);
        grad.addColorStop(0, idx % 2 === 0 ? '#798494' : '#6e798a');
        grad.addColorStop(1, '#545d6b');
        ctxA.fillStyle = grad; ctxA.fillRect(px, py, pw, ph);
        ctxB.fillStyle = '#bdbdbd'; ctxB.fillRect(px, py, pw, ph);
        ctxR.fillStyle = '#626262'; ctxR.fillRect(px, py, pw, ph);
        ctxM.fillStyle = '#484848'; ctxM.fillRect(px, py, pw, ph);

        for (let s = 0; s < 45; s++) {
          const sy = py + this._hash(s, idx, 11) * ph;
          ctxA.fillStyle = 'rgba(255,255,255,0.08)'; ctxA.fillRect(px + 4, sy, pw - 8, 1);
          ctxR.fillStyle = 'rgba(42,42,42,0.22)'; ctxR.fillRect(px + 4, sy, pw - 8, 1.5);
        }

        const rivets = [
          [px + 10, py + 10], [px + pw - 10, py + 10],
          [px + 10, py + ph - 10], [px + pw - 10, py + ph - 10]
        ];
        for (const [rxp, ryp] of rivets) {
          ctxA.fillStyle = '#b4bfd0'; ctxA.beginPath(); ctxA.arc(rxp, ryp, 3.2, 0, Math.PI * 2); ctxA.fill();
          ctxB.fillStyle = '#ffffff'; ctxB.beginPath(); ctxB.arc(rxp, ryp, 3.2, 0, Math.PI * 2); ctxB.fill();
          ctxR.fillStyle = '#303030'; ctxR.beginPath(); ctxR.arc(rxp, ryp, 3.2, 0, Math.PI * 2); ctxR.fill();
          ctxM.fillStyle = '#6e6e6e'; ctxM.beginPath(); ctxM.arc(rxp, ryp, 3.2, 0, Math.PI * 2); ctxM.fill();
        }
      });

      for (let i = 0; i < 36; i++) {
        const wx = this._hash(i, 5, 19) * size;
        const wy = this._hash(i, 6, 19) * size;
        const wr = 4 + this._hash(i, 7, 19) * 14;
        ctxA.fillStyle = 'rgba(110, 58, 30, 0.14)'; ctxA.beginPath(); ctxA.arc(wx, wy, wr, 0, Math.PI * 2); ctxA.fill();
        ctxR.fillStyle = 'rgba(190, 190, 190, 0.30)'; ctxR.beginPath(); ctxR.arc(wx, wy, wr, 0, Math.PI * 2); ctxR.fill();
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 3. POKŁADY STACJI ORBITALNYCH PBR (SCI-FI DECK)
    // =========================================================
    getSpaceDeckTextures(rx = 1, ry = 1) {
      const key = `spacedeck_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);

      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#293a59'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#707070'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#787878'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#363636'; ctxM.fillRect(0, 0, size, size);

      ctxA.strokeStyle = '#172236'; ctxA.lineWidth = 3;
      ctxB.strokeStyle = '#242424'; ctxB.lineWidth = 3;
      ctxR.strokeStyle = '#cfcfcf'; ctxR.lineWidth = 3;

      for (let g = 0; g <= size; g += 64) {
        ctxA.beginPath(); ctxA.moveTo(g, 0); ctxA.lineTo(g, size); ctxA.stroke();
        ctxA.beginPath(); ctxA.moveTo(0, g); ctxA.lineTo(size, g); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(g, 0); ctxB.lineTo(g, size); ctxB.stroke();
        ctxB.beginPath(); ctxB.moveTo(0, g); ctxB.lineTo(size, g); ctxB.stroke();
        ctxR.beginPath(); ctxR.moveTo(g, 0); ctxR.lineTo(g, size); ctxR.stroke();
        ctxR.beginPath(); ctxR.moveTo(0, g); ctxR.lineTo(size, g); ctxR.stroke();
      }

      for (let gx = 0; gx < 4; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          const x = gx * 64 + 6;
          const y = gy * 64 + 6;
          const w = 52;
          ctxA.fillStyle = (gx + gy) % 2 === 0 ? '#3b527d' : '#33486e';
          ctxA.fillRect(x, y, w, w);
          ctxB.fillStyle = '#b8b8b8'; ctxB.fillRect(x, y, w, w);
          ctxA.strokeStyle = '#6389c7'; ctxA.lineWidth = 1.8;
          ctxA.strokeRect(x + 1, y + 1, w - 2, w - 2);
          ctxR.fillStyle = '#585858'; ctxR.fillRect(x, y, w, w);
          ctxM.fillStyle = '#444444'; ctxM.fillRect(x, y, w, w);

          ctxA.fillStyle = '#5272ab';
          ctxB.fillStyle = '#efefef';
          ctxR.fillStyle = '#343434';
          for (let r = 0; r < 4; r++) {
            ctxA.fillRect(x + 12, y + 14 + r * 7, w - 24, 2.5);
            ctxB.fillRect(x + 12, y + 14 + r * 7, w - 24, 3);
            ctxR.fillRect(x + 12, y + 14 + r * 7, w - 24, 3);
          }
        }
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 4. LOGO / RUNA QUAKE W KOLORZE FIOLETOWYM (Półksiężyc + Kolec)
    // =========================================================
    getRuneWallTexture() {
      const key = 'rune_wall_purple_logo';
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cEmi = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);

      const ctxA = cAlb.getContext('2d');
      const ctxE = cEmi.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');

      ctxA.fillStyle = '#241830'; ctxA.fillRect(0, 0, size, size);
      ctxE.fillStyle = '#000000'; ctxE.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#909090'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#828282'; ctxR.fillRect(0, 0, size, size);

      for (let i = 0; i < 650; i++) {
        const px = this._hash(i, 1, 41) * size;
        const py = this._hash(i, 2, 41) * size;
        const sz = 1 + this._hash(i, 3, 41) * 3;
        ctxA.fillStyle = this._hash(i, 4, 41) > 0.5 ? 'rgba(14, 8, 22, 0.25)' : 'rgba(120, 75, 165, 0.08)';
        ctxA.fillRect(px, py, sz, sz);
      }

      ctxA.strokeStyle = '#4e2f6b'; ctxA.lineWidth = 8; ctxA.strokeRect(8, 8, size - 16, size - 16);
      ctxB.strokeStyle = '#d4d4d4'; ctxB.lineWidth = 8; ctxB.strokeRect(8, 8, size - 16, size - 16);

      const drawPurpleLogo = (ctx, fillStyle, glowColor = null, glowBlur = 0) => {
        ctx.save();
        ctx.fillStyle = fillStyle;
        if (glowColor && glowBlur > 0) {
          ctx.shadowColor = glowColor;
          ctx.shadowBlur = glowBlur;
        }
        const startAng = -0.30 * Math.PI;
        const endAng = 1.30 * Math.PI;
        ctx.beginPath();
        ctx.arc(128, 122, 76, startAng, endAng, false);
        ctx.arc(128, 111, 55, endAng, startAng, true);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(128, 28);
        ctx.lineTo(138, 48);
        ctx.lineTo(148, 54);
        ctx.lineTo(136, 62);
        ctx.lineTo(134, 182);
        ctx.lineTo(128, 232);
        ctx.lineTo(122, 182);
        ctx.lineTo(120, 62);
        ctx.lineTo(108, 54);
        ctx.lineTo(118, 48);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      drawPurpleLogo(ctxA, '#c77dff', '#9d4edd', 12);
      drawPurpleLogo(ctxE, '#b55cff', '#8a2be2', 16);
      drawPurpleLogo(ctxB, '#1c1c1c', null, 0);
      drawPurpleLogo(ctxR, '#242424', null, 0);

      const res = {
        map: this._wrapTexture(cAlb, 1, 1),
        emissiveMap: this._wrapTexture(cEmi, 1, 1),
        bumpMap: this._wrapTexture(cBmp, 1, 1),
        roughnessMap: this._wrapTexture(cRgh, 1, 1)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 5. WIELOWARSTWOWA, ŻARZĄCA SIĘ LAWA (Bezszwowa 512x512)
    // =========================================================
    getLavaTexture() {
      const key = 'lava_multilayer_512';
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 512;
      const canvas = this._makeCanvas(size, size);
      const ctx = canvas.getContext('2d');
      const imgData = ctx.createImageData(size, size);
      const data = imgData.data;

      const TWO_PI = Math.PI * 2;

      for (let y = 0; y < size; y++) {
        const ny = (y / size) * TWO_PI;
        for (let x = 0; x < size; x++) {
          const nx = (x / size) * TWO_PI;

          const warpX = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.85 + Math.cos(ny * 3 - nx) * 0.45;
          const warpY = Math.cos(ny * 2 + Math.sin(nx * 2)) * 0.85 + Math.sin(nx * 3 + ny) * 0.45;

          const v1 = Math.sin(nx * 3 + warpX * 2.2) * Math.cos(ny * 3 + warpY * 2.2);
          const v2 = Math.sin((nx + ny) * 4 - warpX * 1.8) * 0.5;
          const v3 = Math.cos((nx - ny) * 6 + warpY * 2.5) * 0.28;

          let heat = (v1 + v2 + v3 + 1.78) / 3.56;
          heat = Math.max(0, Math.min(1, heat));

          const ridge = 1.0 - Math.min(1.0, Math.abs(v1 + v2 * 0.6) * 2.6);
          heat = Math.min(1.0, heat * 0.78 + Math.pow(ridge, 3) * 0.55);

          let r, g, b;
          if (heat < 0.34) {
            const t = heat / 0.34;
            r = Math.round(45 + t * 95);
            g = Math.round(12 + t * 20);
            b = Math.round(8 + t * 8);
          } else if (heat < 0.72) {
            const t = (heat - 0.34) / 0.38;
            r = Math.round(140 + t * 115);
            g = Math.round(32 + t * 125);
            b = Math.round(16 + t * 18);
          } else {
            const t = (heat - 0.72) / 0.28;
            r = 255;
            g = Math.round(157 + t * 98);
            b = Math.round(34 + t * 185);
          }

          const idx = (y * size + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);

      for (let i = 0; i < 32; i++) {
        const cx = this._hash(i, 1, 91) * size;
        const cy = this._hash(i, 2, 91) * size;
        const rad = 10 + this._hash(i, 3, 91) * 22;
        const sides = 5 + Math.floor(this._hash(i, 4, 91) * 4);

        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const px = cx + ox;
            const py = cy + oy;
            if (px < -60 || px > size + 60 || py < -60 || py > size + 60) continue;

            ctx.save();
            ctx.beginPath();
            for (let s = 0; s < sides; s++) {
              const ang = (s / sides) * TWO_PI;
              const rr = rad * (0.72 + this._hash(i, s + 10, 91) * 0.45);
              const vx = px + Math.cos(ang) * rr;
              const vy = py + Math.sin(ang) * rr;
              if (s === 0) ctx.moveTo(vx, vy);
              else ctx.lineTo(vx, vy);
            }
            ctx.closePath();

            ctx.shadowColor = '#ff7b14';
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#29110a';
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = 'rgba(255, 160, 45, 0.75)';
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (let i = 0; i < 65; i++) {
        const bx = this._hash(i, 7, 55) * size;
        const by = this._hash(i, 8, 55) * size;
        const br = 1.5 + this._hash(i, 9, 55) * 3.5;

        const grad = ctx.createRadialGradient(bx, by, 0, bx, by, br * 2.4);
        grad.addColorStop(0, 'rgba(255, 252, 215, 0.95)');
        grad.addColorStop(0.5, 'rgba(255, 155, 25, 0.6)');
        grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br * 2.4, 0, TWO_PI);
        ctx.fill();
      }

      const tex = this._wrapTexture(canvas, 3, 3);
      this._cache.set(key, tex);
      return tex;
    }

    // =========================================================
    // 6. SKOCZNIE KIERUNKOWE I PIONOWE (JUMP PADS)
    // =========================================================
    getJumpPadTexture(borderHex = '#ff9914', arrowHex = '#ffbb33', isVertical = false) {
      const key = `jp_${borderHex}_${arrowHex}_${isVertical ? 1 : 0}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const canvas = this._makeCanvas(size, size);
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#151c2b'; ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = borderHex; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = arrowHex; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(128, 128, 86, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = arrowHex;
      if (isVertical) {
        ctx.beginPath(); ctx.arc(128, 128, 44, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(128, 128, 18, 0, Math.PI * 2); ctx.fill();
      } else {
        for (let i = 0; i < 3; i++) {
          const yOff = 68 + i * 44;
          ctx.beginPath();
          ctx.moveTo(128, yOff - 22);
          ctx.lineTo(182, yOff + 14);
          ctx.lineTo(166, yOff + 26);
          ctx.lineTo(128, yOff);
          ctx.lineTo(90, yOff + 26);
          ctx.lineTo(74, yOff + 14);
          ctx.closePath();
          ctx.fill();
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    // =========================================================
    // 7. WYBUCHOWE BECZKI TNT
    // =========================================================
    getBarrelTexture() {
      const key = 'barrel_tnt';
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const canvas = this._makeCanvas(size, size);
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#b02d20'; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#363b45';
      ctx.fillRect(0, 14, size, 22);
      ctx.fillRect(0, 118, size, 20);
      ctx.fillRect(0, 220, size, 22);

      ctx.fillStyle = '#f0a824'; ctx.fillRect(0, 56, size, 48);
      ctx.fillStyle = '#181818';
      for (let x = -48; x < size + 48; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 56);
        ctx.lineTo(x + 16, 56);
        ctx.lineTo(x + 36, 104);
        ctx.lineTo(x + 20, 104);
        ctx.closePath();
        ctx.fill();
      }

      const tex = this._wrapTexture(canvas, 1, 1);
      this._cache.set(key, tex);
      return tex;
    }

    // =========================================================
    // 8. WIELKA PŁYTA (PREFABRYKATY BETONOWE PBR)
    // =========================================================
    getPrefabWallTextures(rx = 1, ry = 1) {
      const key = `prefab_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#33373d'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#202020'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#e8e8e8'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#0c0c0c'; ctxM.fillRect(0, 0, size, size);

      const pw = size / 2, ph = size / 2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const x = c * pw + 4, y = r * ph + 4, w = pw - 8, h = ph - 8;
          const rnd = this._hash(c + 5, r + 9, 13);
          const base = Math.round(118 + rnd * 22);
          ctxA.fillStyle = `rgb(${base},${base + 2},${base + 5})`;
          ctxA.fillRect(x, y, w, h);
          ctxB.fillStyle = '#bcbcbc'; ctxB.fillRect(x, y, w, h);
          ctxR.fillStyle = '#c8c8c8'; ctxR.fillRect(x, y, w, h);
          ctxM.fillStyle = '#121212'; ctxM.fillRect(x, y, w, h);

          const streakGrad = ctxA.createLinearGradient(0, y, 0, y + 34);
          streakGrad.addColorStop(0, 'rgba(28, 32, 36, 0.36)');
          streakGrad.addColorStop(1, 'rgba(28, 32, 36, 0)');
          ctxA.fillStyle = streakGrad;
          ctxA.fillRect(x, y, w, 34);

          ctxA.fillStyle = 'rgba(240, 245, 255, 0.14)'; ctxA.fillRect(x, y, w, 2);
          ctxA.fillStyle = 'rgba(15, 18, 22, 0.28)'; ctxA.fillRect(x, y + h - 3, w, 3);
        }
      }

      for (let i = 0; i < 1400; i++) {
        const px = this._hash(i, 1, 21) * size;
        const py = this._hash(i, 2, 21) * size;
        const sz = 1 + this._hash(i, 3, 21) * 2.6;
        const dark = this._hash(i, 4, 21) > 0.48;
        ctxA.fillStyle = dark ? 'rgba(32, 35, 40, 0.18)' : 'rgba(220, 225, 232, 0.12)';
        ctxA.fillRect(px, py, sz, sz);
        ctxB.fillStyle = dark ? 'rgba(65, 65, 65, 0.24)' : 'rgba(230, 230, 230, 0.2)';
        ctxB.fillRect(px, py, sz, sz);
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 9. SUROWY BETON SZALUNKOWY PBR
    // =========================================================
    getConcreteTextures(rx = 1, ry = 1) {
      const key = `concrete_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#6f747a'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#a0a0a0'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#d6d6d6'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#101010'; ctxM.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 32) {
        ctxA.fillStyle = 'rgba(25, 28, 32, 0.22)'; ctxA.fillRect(0, y, size, 2);
        ctxB.fillStyle = '#525252'; ctxB.fillRect(0, y, size, 2);
      }
      for (const hx of [48, 128, 208]) {
        for (const hy of [48, 176]) {
          ctxA.fillStyle = '#383c42'; ctxA.beginPath(); ctxA.arc(hx, hy, 3.2, 0, Math.PI * 2); ctxA.fill();
          ctxB.fillStyle = '#181818'; ctxB.beginPath(); ctxB.arc(hx, hy, 3.2, 0, Math.PI * 2); ctxB.fill();
        }
      }
      for (let i = 0; i < 1200; i++) {
        const px = this._hash(i, 1, 29) * size;
        const py = this._hash(i, 2, 29) * size;
        const sz = 1 + this._hash(i, 3, 29) * 3;
        ctxA.fillStyle = this._hash(i, 4, 29) > 0.5 ? 'rgba(24,26,30,0.16)' : 'rgba(215,220,225,0.1)';
        ctxA.fillRect(px, py, sz, sz);
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 10. ASFALT I PŁYTY CHODNIKOWE PODWÓRKA PBR
    // =========================================================
    getAsphaltTextures(rx = 1, ry = 1) {
      const key = `asphalt_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      ctxA.fillStyle = '#3f434a'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#8a8a8a'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#dedede'; ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#0c0c0c'; ctxM.fillRect(0, 0, size, size);

      ctxA.strokeStyle = 'rgba(22, 24, 28, 0.55)'; ctxA.lineWidth = 2;
      ctxB.strokeStyle = '#303030'; ctxB.lineWidth = 2;
      for (let g = 0; g <= size; g += 64) {
        ctxA.beginPath(); ctxA.moveTo(g, 0); ctxA.lineTo(g, size); ctxA.stroke();
        ctxA.beginPath(); ctxA.moveTo(0, g); ctxA.lineTo(size, g); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(g, 0); ctxB.lineTo(g, size); ctxB.stroke();
        ctxB.beginPath(); ctxB.moveTo(0, g); ctxB.lineTo(size, g); ctxB.stroke();
      }
      for (let i = 0; i < 1800; i++) {
        const px = this._hash(i, 1, 37) * size;
        const py = this._hash(i, 2, 37) * size;
        const sz = 1 + this._hash(i, 3, 37) * 2.5;
        ctxA.fillStyle = this._hash(i, 4, 37) > 0.5 ? 'rgba(18,20,24,0.22)' : 'rgba(155,162,172,0.14)';
        ctxA.fillRect(px, py, sz, sz);
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 11. BLACHA FALISTA (GARAŻE I WIATA) PBR
    // =========================================================
    getCorrugatedMetalTextures(rx = 1, ry = 1) {
      const key = `corrugated_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const cRgh = this._makeCanvas(size, size);
      const cMet = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');
      const ctxR = cRgh.getContext('2d');
      const ctxM = cMet.getContext('2d');

      for (let x = 0; x < size; x++) {
        const wave = Math.sin((x / 16) * Math.PI * 2);
        const shade = Math.round(92 + wave * 28);
        ctxA.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
        ctxA.fillRect(x, 0, 1, size);
        const bmp = Math.round(128 + wave * 95);
        ctxB.fillStyle = `rgb(${bmp},${bmp},${bmp})`;
        ctxB.fillRect(x, 0, 1, size);
        const rgh = Math.round(95 - wave * 22);
        ctxR.fillStyle = `rgb(${rgh},${rgh},${rgh})`;
        ctxR.fillRect(x, 0, 1, size);
        ctxM.fillStyle = '#4c4c4c';
        ctxM.fillRect(x, 0, 1, size);
      }
      for (let i = 0; i < 40; i++) {
        const rxp = this._hash(i, 1, 61) * size;
        const ryp = 130 + this._hash(i, 2, 61) * 126;
        const rr = 6 + this._hash(i, 3, 61) * 18;
        ctxA.fillStyle = 'rgba(130, 58, 24, 0.24)';
        ctxA.beginPath(); ctxA.arc(rxp, ryp, rr, 0, Math.PI * 2); ctxA.fill();
        ctxR.fillStyle = 'rgba(225, 225, 225, 0.45)';
        ctxR.beginPath(); ctxR.arc(rxp, ryp, rr, 0, Math.PI * 2); ctxR.fill();
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry),
        roughnessMap: this._wrapTexture(cRgh, rx, ry),
        metalnessMap: this._wrapTexture(cMet, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 12. LUKSFERY KLATEK SCHODOWYCH
    // =========================================================
    getGlassBlockTextures(rx = 1, ry = 1) {
      const key = `glassblock_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cEmi = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxE = cEmi.getContext('2d');
      const ctxB = cBmp.getContext('2d');

      ctxA.fillStyle = '#323a3d'; ctxA.fillRect(0, 0, size, size);
      ctxE.fillStyle = '#000000'; ctxE.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#252525'; ctxB.fillRect(0, 0, size, size);

      for (let gx = 0; gx < size; gx += 64) {
        for (let gy = 0; gy < size; gy += 64) {
          const grad = ctxA.createRadialGradient(gx + 32, gy + 32, 4, gx + 32, gy + 32, 30);
          grad.addColorStop(0, '#a8efe0');
          grad.addColorStop(0.65, '#4b9c8e');
          grad.addColorStop(1, '#2a5952');
          ctxA.fillStyle = grad;
          ctxA.fillRect(gx + 4, gy + 4, 56, 56);

          const eGrad = ctxE.createRadialGradient(gx + 32, gy + 32, 2, gx + 32, gy + 32, 28);
          eGrad.addColorStop(0, '#9cf5e6');
          eGrad.addColorStop(1, '#1a4a44');
          ctxE.fillStyle = eGrad;
          ctxE.fillRect(gx + 6, gy + 6, 52, 52);

          ctxB.fillStyle = '#d4d4d4';
          ctxB.fillRect(gx + 5, gy + 5, 54, 54);
        }
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        emissiveMap: this._wrapTexture(cEmi, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 13. DESKI KOMÓREK LOKATORSKICH W PIWNICACH
    // =========================================================
    getWoodSlatTexture(rx = 1, ry = 1) {
      const key = `woodslat_${rx}_${ry}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 256;
      const cAlb = this._makeCanvas(size, size);
      const cBmp = this._makeCanvas(size, size);
      const ctxA = cAlb.getContext('2d');
      const ctxB = cBmp.getContext('2d');

      ctxA.fillStyle = '#181410'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#101010'; ctxB.fillRect(0, 0, size, size);

      for (let x = 2; x < size; x += 28) {
        const rnd = this._hash(x, 3, 73);
        ctxA.fillStyle = `rgb(${Math.round(92 + rnd * 26)},${Math.round(66 + rnd * 18)},${Math.round(42 + rnd * 12)})`;
        ctxA.fillRect(x, 0, 21, size);
        ctxB.fillStyle = '#c8c8c8';
        ctxB.fillRect(x, 0, 21, size);
      }
      ctxA.fillStyle = '#5c422c'; ctxA.fillRect(0, 114, size, 24);
      ctxB.fillStyle = '#efefef'; ctxB.fillRect(0, 114, size, 24);

      const res = {
        map: this._wrapTexture(cAlb, rx, ry),
        bumpMap: this._wrapTexture(cBmp, rx, ry)
      };
      this._cache.set(key, res);
      return res;
    }

    // =========================================================
    // 14. TABLICZKI SZABLONOWE (KLATKA A-D, RUCH, SCHRON, WĘZEŁ C.O.)
    // =========================================================
    getStencilSignTexture(text, bgHex = '#1e2733', fgHex = '#eef4fa', borderHex = '#d9862b') {
      const key = `sign_${text}_${bgHex}_${fgHex}_${borderHex}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const c = this._makeCanvas(256, 96);
      const ctx = c.getContext('2d');
      ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 256, 96);
      ctx.strokeStyle = borderHex; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 244, 84);
      ctx.fillStyle = fgHex;
      ctx.font = text.length > 10 ? 'bold 24px monospace' : 'bold 34px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 50);

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    // =========================================================
    // 15. CZYTELNE MODELE 3D BONUSÓW, PODSTAWKI RESPAWNU I ETYKIETY
    // =========================================================
    _getPickupRingTexture(colorHex) {
      const key = `pickup_ring_${colorHex}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const size = 128;
      const c = this._makeCanvas(size, size);
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      // Miękki wewnętrzny blask
      const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 60);
      grad.addColorStop(0.0, colorHex + '55');
      grad.addColorStop(0.55, colorHex + '22');
      grad.addColorStop(0.76, colorHex + 'cc');
      grad.addColorStop(0.88, colorHex + 'ff');
      grad.addColorStop(1.0, colorHex + '00');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Ostra obręcz zewnętrzna + 4 znaczniki kierunkowe
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 50, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 5;
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
        ctx.lineTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    _getPickupLabelTexture(text, accentHex) {
      const key = `pickup_label_${text}_${accentHex}`;
      if (this._cache.has(key)) return this._cache.get(key);

      const w = 256, h = 64;
      const c = this._makeCanvas(w, h);
      const ctx = c.getContext('2d');

      // Zaokrąglona ciemna plakietka z kolorową ramką
      const pad = 6, r = 14;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(w - pad - r, pad);
      ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
      ctx.lineTo(w - pad, h - pad - r);
      ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
      ctx.lineTo(pad + r, h - pad);
      ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();

      ctx.fillStyle = 'rgba(10, 14, 22, 0.84)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accentHex;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = accentHex;
      ctx.shadowBlur = 8;
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 1);

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    _getAmmoStripeTexture() {
      const key = 'pickup_ammo_stripe';
      if (this._cache.has(key)) return this._cache.get(key);

      const c = this._makeCanvas(128, 32);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f2b824';
      ctx.fillRect(0, 0, 128, 32);
      ctx.fillStyle = '#181a1f';
      for (let x = -32; x < 160; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 12, 0);
        ctx.lineTo(x + 26, 32); ctx.lineTo(x + 14, 32);
        ctx.closePath();
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      this._cache.set(key, tex);
      return tex;
    }

    createPickupVisual(type, value, pos, floorY) {
      const root = new THREE.Group();
      root.position.copy(pos);

      const spinParts = [];
      let accentHex = '#38d46a';
      let labelText = `+${value} HP`;
      let labelY = 0.92;
      let padSize = 1.45;

      const darkMetal = new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.42, metalness: 0.78 });

      if (type === 'health') {
        const isLarge = value >= 50;
        accentHex = '#38d46a';
        labelText = `+${value} HP`;

        const boxW = isLarge ? 0.94 : 0.76;
        const boxH = isLarge ? 0.62 : 0.54;
        const boxD = isLarge ? 0.52 : 0.44;

        const whiteMat = new THREE.MeshStandardMaterial({
          color: 0xf2f6fb, emissive: 0x16241b, emissiveIntensity: 0.25, roughness: 0.32, metalness: 0.12
        });
        const crossMat = new THREE.MeshStandardMaterial({
          color: 0xe63228, emissive: 0xff2a1f, emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.1
        });
        const trimMat = isLarge
          ? new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a5600, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.78 })
          : darkMetal;

        const body = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), whiteMat);
        root.add(body);

        // Narożne obramowania (złote dla +50 HP, stalowe dla +25 HP)
        const edgeGeo = new THREE.BoxGeometry(0.11, boxH + 0.04, boxD + 0.04);
        const edgeL = new THREE.Mesh(edgeGeo, trimMat); edgeL.position.x = -boxW / 2 + 0.04;
        const edgeR = new THREE.Mesh(edgeGeo, trimMat); edgeR.position.x = boxW / 2 - 0.04;
        root.add(edgeL, edgeR);

        // Rączka walizki medycznej u góry
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.07), trimMat);
        hBar.position.y = boxH / 2 + 0.11;
        const hLegGeo = new THREE.BoxGeometry(0.06, 0.12, 0.07);
        const hLegL = new THREE.Mesh(hLegGeo, trimMat); hLegL.position.set(-0.13, boxH / 2 + 0.05, 0);
        const hLegR = new THREE.Mesh(hLegGeo, trimMat); hLegR.position.set(0.13, boxH / 2 + 0.05, 0);
        root.add(hBar, hLegL, hLegR);

        // Wypukły czerwony krzyż 3D z przodu i z tyłu
        const cLen = isLarge ? 0.40 : 0.34;
        const cThick = isLarge ? 0.13 : 0.11;
        const cVertGeo = new THREE.BoxGeometry(cThick, cLen, 0.06);
        const cHorizGeo = new THREE.BoxGeometry(cLen, cThick, 0.06);
        for (const sz of [-1, 1]) {
          const cv = new THREE.Mesh(cVertGeo, crossMat);
          cv.position.set(0, 0, sz * (boxD / 2 + 0.02));
          const ch = new THREE.Mesh(cHorizGeo, crossMat);
          ch.position.set(0, 0, sz * (boxD / 2 + 0.02));
          root.add(cv, ch);
        }
      } else if (type === 'armor') {
        accentHex = '#38a6ff';
        labelText = `+${value} PANCERZ`;
        labelY = 0.98;

        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x267be0, emissive: 0x0f3b78, emissiveIntensity: 0.45, roughness: 0.30, metalness: 0.72
        });
        const trimMat = new THREE.MeshStandardMaterial({
          color: 0x76c4ff, emissive: 0x1b6db8, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.80
        });
        const coreMat = new THREE.MeshBasicMaterial({ color: 0x80f0ff });

        // Napierśnik / kamizelka bojowa w kształcie tarczy
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.34), plateMat);
        torso.position.y = 0.04;
        const lowerAb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.30), darkMetal);
        lowerAb.position.y = -0.30;
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.36), darkMetal);
        collar.position.y = 0.34;
        root.add(torso, lowerAb, collar);

        // Wypukła przednia i tylna płyta pancerna + świecący rdzeń
        const breastGeo = new THREE.BoxGeometry(0.50, 0.36, 0.40);
        const breast = new THREE.Mesh(breastGeo, trimMat);
        breast.position.y = 0.08;
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), coreMat);
        core.position.set(0, 0.10, 0.20);
        const coreBack = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), coreMat);
        coreBack.position.set(0, 0.10, -0.20);
        root.add(breast, core, coreBack);

        // Naramienniki bojowe
        const pauldronGeo = new THREE.BoxGeometry(0.26, 0.22, 0.38);
        const pL = new THREE.Mesh(pauldronGeo, plateMat); pL.position.set(-0.42, 0.24, 0); pL.rotation.z = 0.24;
        const pR = new THREE.Mesh(pauldronGeo, plateMat); pR.position.set(0.42, 0.24, 0); pR.rotation.z = -0.24;
        root.add(pL, pR);
      } else if (type === 'ammo') {
        accentHex = '#ffbe33';
        labelText = `+${value} AMMO`;

        const oliveMat = new THREE.MeshStandardMaterial({
          color: 0x5c6330, emissive: 0x26240c, emissiveIntensity: 0.25, roughness: 0.52, metalness: 0.45
        });
        const brassMat = new THREE.MeshStandardMaterial({
          color: 0xf2be38, emissive: 0x6b4b08, emissiveIntensity: 0.4, roughness: 0.24, metalness: 0.85
        });
        const copperMat = new THREE.MeshStandardMaterial({
          color: 0xd97336, emissive: 0x4d200a, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.82
        });
        const stripeMat = new THREE.MeshStandardMaterial({
          map: this._getAmmoStripeTexture(), roughness: 0.45, metalness: 0.25
        });

        // Wojskowa skrzynka amunicyjna
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.50), oliveMat);
        crate.position.y = -0.05;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.11, 0.55), darkMetal);
        lid.position.y = 0.22;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.13, 0.52), stripeMat);
        stripe.position.y = -0.10;
        root.add(crate, lid, stripe);

        // Klamry metalowe
        const latchGeo = new THREE.BoxGeometry(0.08, 0.18, 0.56);
        const l1 = new THREE.Mesh(latchGeo, brassMat); l1.position.set(-0.24, 0.14, 0);
        const l2 = new THREE.Mesh(latchGeo, brassMat); l2.position.set(0.24, 0.14, 0);
        root.add(l1, l2);

        // Trzy wyraźne naboje 3D ustawione na wieku skrzynki
        const caseGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8);
        const tipGeo = new THREE.ConeGeometry(0.055, 0.14, 8);
        for (const bx of [-0.20, 0.0, 0.20]) {
          const cMesh = new THREE.Mesh(caseGeo, brassMat);
          cMesh.position.set(bx, 0.38, 0);
          const tMesh = new THREE.Mesh(tipGeo, copperMat);
          tMesh.position.set(bx, 0.57, 0);
          root.add(cMesh, tMesh);
        }
      } else if (type === 'quad') {
        accentHex = '#c77dff';
        labelText = 'QUAD 4X';
        labelY = 1.24;
        padSize = 1.95;

        const quadMat = new THREE.MeshStandardMaterial({
          color: 0xd08cff, emissive: 0xa84dff, emissiveIntensity: 1.15, roughness: 0.18, metalness: 0.72
        });
        const ringPurpleMat = new THREE.MeshBasicMaterial({ color: 0xc77dff });
        const ringCyanMat = new THREE.MeshBasicMaterial({ color: 0x4de8ff });

        // Kultowy emblemat 3D (półksiężyc + pionowy kolec)
        const emblem = new THREE.Group();
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.105, 10, 24, Math.PI * 1.48), quadMat);
        arc.rotation.z = Math.PI * 0.76;
        arc.position.y = 0.06;

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.92, 8), quadMat);
        shaft.position.y = 0.02;
        const topTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 8), quadMat);
        topTip.position.y = 0.60;
        const botTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.30, 8), quadMat);
        botTip.rotation.z = Math.PI;
        botTip.position.y = -0.58;
        const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.10), quadMat);
        crossBar.position.y = 0.36;

        emblem.add(arc, shaft, topTip, botTip, crossBar);
        root.add(emblem);

        // Dwa przeciwbieżnie wirujące pierścienie energii
        const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.032, 8, 28), ringPurpleMat);
        ring1.rotation.x = 0.65;
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.026, 8, 28), ringCyanMat);
        ring2.rotation.y = 0.75;
        ring2.rotation.x = -0.55;
        root.add(ring1, ring2);
        spinParts.push(
          { mesh: ring1, rx: 1.8, ry: 1.2, rz: 0.7 },
          { mesh: ring2, rx: -1.3, ry: -2.1, rz: 0.9 }
        );
      }

      // Etykieta 3D nad bonusem (pojawia się płynnie poniżej 22 m)
      const labelMat = new THREE.SpriteMaterial({
        map: this._getPickupLabelTexture(labelText, accentHex),
        transparent: true,
        opacity: 0.0,
        depthTest: false
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.position.set(0, labelY, 0);
      labelSprite.scale.set(type === 'quad' ? 1.65 : 1.45, type === 'quad' ? 0.42 : 0.36, 1);
      labelSprite.visible = false;
      root.add(labelSprite);

      // Świecąca podstawka (ring) na ziemi — zostaje na miejscu po zebraniu i przygasa
      const padGeo = new THREE.PlaneGeometry(padSize, padSize);
      padGeo.rotateX(-Math.PI / 2);
      const padMat = new THREE.MeshBasicMaterial({
        map: this._getPickupRingTexture(accentHex),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const padRing = new THREE.Mesh(padGeo, padMat);
      padRing.position.set(pos.x, floorY, pos.z);

      return { mesh: root, padRing, padMat, labelSprite, spinParts };
    }

    updatePickups(pickups, dt, time, camPos = null) {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (p.active) {
          p.mesh.rotation.y = time * 2.1;
          p.mesh.position.y = p.pos.y + Math.sin(time * 3.4 + p.pos.x) * 0.14;

          if (p.spinParts && p.spinParts.length) {
            for (let s = 0; s < p.spinParts.length; s++) {
              const sp = p.spinParts[s];
              sp.mesh.rotation.x += sp.rx * dt;
              sp.mesh.rotation.y += sp.ry * dt;
              sp.mesh.rotation.z += sp.rz * dt;
            }
          }

          if (p.padRing && p.padMat) {
            p.padRing.rotation.y = -time * 0.85;
            p.padMat.opacity = 0.72 + Math.sin(time * 4.2 + p.pos.x) * 0.16;
          }

          if (p.labelSprite && camPos) {
            const dist = camPos.distanceTo(p.pos);
            if (dist < 24.0) {
              p.labelSprite.visible = true;
              const fade = THREE.MathUtils.clamp((24.0 - dist) / 7.5, 0, 1);
              p.labelSprite.material.opacity = fade * 0.95;
            } else {
              p.labelSprite.visible = false;
            }
          }
        } else {
          p.timer -= dt;
          if (p.padRing && p.padMat) {
            p.padRing.rotation.y = -time * 0.25;
            const soon = p.timer < 3.0;
            p.padMat.opacity = soon
              ? 0.26 + Math.sin(time * 10.0) * 0.14
              : 0.18 + Math.sin(time * 2.2) * 0.04;
          }
          if (p.timer <= 0) {
            p.active = true;
            p.mesh.visible = true;
          }
        }
      }
    }

    // =========================================================
    // 16. KOPUŁY NIEBA (Twierdza, Kosmos, Osiedle Beton)
    // =========================================================
    createSkyDome(skyType = 'hell') {
      const canvas = this._makeCanvas(512, 256);
      const ctx = canvas.getContext('2d');

      if (skyType === 'space') {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, '#07112b');
        grad.addColorStop(0.45, '#102252');
        grad.addColorStop(0.75, '#162f6e');
        grad.addColorStop(1.0, '#09132e');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);

        const neb1 = ctx.createRadialGradient(145, 72, 10, 145, 72, 115);
        neb1.addColorStop(0, 'rgba(135, 85, 245, 0.55)');
        neb1.addColorStop(0.5, 'rgba(85, 55, 195, 0.25)');
        neb1.addColorStop(1, 'rgba(85, 55, 195, 0)');
        ctx.fillStyle = neb1; ctx.fillRect(0, 0, 512, 256);

        const neb2 = ctx.createRadialGradient(385, 95, 12, 385, 95, 125);
        neb2.addColorStop(0, 'rgba(55, 195, 255, 0.48)');
        neb2.addColorStop(0.5, 'rgba(30, 130, 210, 0.22)');
        neb2.addColorStop(1, 'rgba(30, 130, 210, 0)');
        ctx.fillStyle = neb2; ctx.fillRect(0, 0, 512, 256);

        ctx.save();
        const pGrad = ctx.createLinearGradient(255, 42, 295, 82);
        pGrad.addColorStop(0, '#7ab8ff'); pGrad.addColorStop(1, '#26447a');
        ctx.fillStyle = pGrad;
        ctx.beginPath(); ctx.arc(275, 62, 22, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(170, 220, 255, 0.55)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(275, 62, 42, 9, -0.28, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        for (let i = 0; i < 480; i++) {
          const sx = this._hash(i, 1, 33) * 512;
          const sy = this._hash(i, 2, 33) * 245;
          const sr = 0.8 + this._hash(i, 3, 33) * 1.6;
          const alpha = 0.55 + this._hash(i, 4, 33) * 0.45;
          ctx.fillStyle = i % 5 === 0 ? `rgba(165, 228, 255, ${alpha})` : `rgba(255, 252, 245, ${alpha})`;
          ctx.fillRect(sx, sy, sr, sr);
        }
      } else if (skyType === 'blokowisko') {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, '#121824');
        grad.addColorStop(0.28, '#232e42');
        grad.addColorStop(0.48, '#3f4959');
        grad.addColorStop(0.58, '#5e5550');
        grad.addColorStop(1.0, '#1a2029');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);

        const moon = ctx.createRadialGradient(165, 58, 4, 165, 58, 42);
        moon.addColorStop(0, 'rgba(230, 240, 255, 0.85)');
        moon.addColorStop(0.4, 'rgba(170, 195, 225, 0.35)');
        moon.addColorStop(1, 'rgba(170, 195, 225, 0)');
        ctx.fillStyle = moon;
        ctx.beginPath(); ctx.arc(165, 58, 42, 0, Math.PI * 2); ctx.fill();

        for (let i = 0; i < 46; i++) {
          const cx = this._hash(i, 1, 83) * 512;
          const cy = 14 + this._hash(i, 2, 83) * 116;
          const cr = 22 + this._hash(i, 3, 83) * 48;
          const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cr);
          cGrad.addColorStop(0, i % 2 === 0 ? 'rgba(95, 108, 128, 0.34)' : 'rgba(22, 28, 38, 0.38)');
          cGrad.addColorStop(1, 'rgba(40, 48, 60, 0)');
          ctx.fillStyle = cGrad;
          ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, '#36110a');
        grad.addColorStop(0.24, '#6e210e');
        grad.addColorStop(0.46, '#c94316');
        grad.addColorStop(0.56, '#f26a21');
        grad.addColorStop(1.0, '#4d1409');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);

        const sunGrad = ctx.createRadialGradient(256, 68, 6, 256, 68, 72);
        sunGrad.addColorStop(0, 'rgba(255, 235, 165, 0.95)');
        sunGrad.addColorStop(0.35, 'rgba(255, 130, 35, 0.65)');
        sunGrad.addColorStop(1, 'rgba(255, 70, 15, 0)');
        ctx.fillStyle = sunGrad;
        ctx.beginPath(); ctx.arc(256, 68, 72, 0, Math.PI * 2); ctx.fill();

        for (let i = 0; i < 42; i++) {
          const cx = this._hash(i, 1, 77) * 512;
          const cy = 15 + this._hash(i, 2, 77) * 112;
          const cr = 22 + this._hash(i, 3, 77) * 45;
          const isBright = i % 3 !== 0;
          const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cr);
          if (isBright) {
            cGrad.addColorStop(0, 'rgba(255, 135, 45, 0.34)');
            cGrad.addColorStop(1, 'rgba(255, 90, 20, 0)');
          } else {
            cGrad.addColorStop(0, 'rgba(42, 12, 7, 0.35)');
            cGrad.addColorStop(1, 'rgba(42, 12, 7, 0)');
          }
          ctx.fillStyle = cGrad;
          ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(240, 24, 16),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
      );
      return dome;
    }
  }

  Quake.TextureFactory = TextureFactory;
})();
