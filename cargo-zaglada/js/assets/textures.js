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

      // Fugi zaprawy
      ctxA.fillStyle = '#2b211c';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#202020';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#e6e6e6';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#080808';
      ctxM.fillRect(0, 0, size, size);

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

          // Wyraźny, czytelny odcień kamienia fortecznego
          const shade = Math.round(98 + rnd * 32);
          const red = shade + 18;
          const green = shade + 6;
          const blue = shade - 4;
          ctxA.fillStyle = `rgb(${red},${green},${blue})`;
          ctxA.fillRect(bx + pad, by + pad, bw, bh);

          const bumpVal = Math.round(165 + rnd * 45);
          ctxB.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
          ctxB.fillRect(bx + pad, by + pad, bw, bh);

          const roughVal = Math.round(155 + (1 - rnd) * 45);
          ctxR.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
          ctxR.fillRect(bx + pad, by + pad, bw, bh);

          // Niska metaliczność (ok. 0.06 - 0.12), aby zachować pełne oświetlenie rozproszone
          const metVal = Math.round(14 + rnd * 16);
          ctxM.fillStyle = `rgb(${metVal},${metVal},${metVal})`;
          ctxM.fillRect(bx + pad, by + pad, bw, bh);

          // Fazowane krawędzie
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

      // Ziarnistość i przetarcia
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

      // Szczeliny między płytami
      ctxA.fillStyle = '#282e38';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#282828';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#d4d4d4';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#262626';
      ctxM.fillRect(0, 0, size, size);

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
        ctxA.fillStyle = grad;
        ctxA.fillRect(px, py, pw, ph);

        ctxB.fillStyle = '#bdbdbd';
        ctxB.fillRect(px, py, pw, ph);

        // Zbalansowana chropowatość (0.38) i metaliczność (0.28) — odbija błyski, nie przyciemnia sceny
        ctxR.fillStyle = '#626262';
        ctxR.fillRect(px, py, pw, ph);

        ctxM.fillStyle = '#484848';
        ctxM.fillRect(px, py, pw, ph);

        // Poziome rysy szczotkowania metalu
        for (let s = 0; s < 45; s++) {
          const sy = py + this._hash(s, idx, 11) * ph;
          ctxA.fillStyle = 'rgba(255,255,255,0.08)';
          ctxA.fillRect(px + 4, sy, pw - 8, 1);
          ctxR.fillStyle = 'rgba(42,42,42,0.22)';
          ctxR.fillRect(px + 4, sy, pw - 8, 1.5);
        }

        // Nity narożne
        const rivets = [
          [px + 10, py + 10],
          [px + pw - 10, py + 10],
          [px + 10, py + ph - 10],
          [px + pw - 10, py + ph - 10]
        ];
        for (const [rxp, ryp] of rivets) {
          ctxA.fillStyle = '#b4bfd0';
          ctxA.beginPath();
          ctxA.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxA.fill();

          ctxB.fillStyle = '#ffffff';
          ctxB.beginPath();
          ctxB.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxB.fill();

          ctxR.fillStyle = '#303030';
          ctxR.beginPath();
          ctxR.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxR.fill();

          ctxM.fillStyle = '#6e6e6e';
          ctxM.beginPath();
          ctxM.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxM.fill();
        }
      });

      // Ślady użytkowania
      for (let i = 0; i < 36; i++) {
        const wx = this._hash(i, 5, 19) * size;
        const wy = this._hash(i, 6, 19) * size;
        const wr = 4 + this._hash(i, 7, 19) * 14;
        ctxA.fillStyle = 'rgba(110, 58, 30, 0.14)';
        ctxA.beginPath();
        ctxA.arc(wx, wy, wr, 0, Math.PI * 2);
        ctxA.fill();

        ctxR.fillStyle = 'rgba(190, 190, 190, 0.30)';
        ctxR.beginPath();
        ctxR.arc(wx, wy, wr, 0, Math.PI * 2);
        ctxR.fill();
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

      // Jasny, dobrze widoczny kompozyt orbitalny
      ctxA.fillStyle = '#293a59';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#707070';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#787878';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#363636';
      ctxM.fillRect(0, 0, size, size);

      // Siatka kratownicy technicznej
      ctxA.strokeStyle = '#172236';
      ctxA.lineWidth = 3;
      ctxB.strokeStyle = '#242424';
      ctxB.lineWidth = 3;
      ctxR.strokeStyle = '#cfcfcf';
      ctxR.lineWidth = 3;

      for (let g = 0; g <= size; g += 64) {
        ctxA.beginPath(); ctxA.moveTo(g, 0); ctxA.lineTo(g, size); ctxA.stroke();
        ctxA.beginPath(); ctxA.moveTo(0, g); ctxA.lineTo(size, g); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(g, 0); ctxB.lineTo(g, size); ctxB.stroke();
        ctxB.beginPath(); ctxB.moveTo(0, g); ctxB.lineTo(size, g); ctxB.stroke();
        ctxR.beginPath(); ctxR.moveTo(g, 0); ctxR.lineTo(g, size); ctxR.stroke();
        ctxR.beginPath(); ctxR.moveTo(0, g); ctxR.lineTo(size, g); ctxR.stroke();
      }

      // Wypukłe płyty pokładowe z jasnym obramowaniem i żebrami
      for (let gx = 0; gx < 4; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          const x = gx * 64 + 6;
          const y = gy * 64 + 6;
          const w = 52;
          ctxA.fillStyle = (gx + gy) % 2 === 0 ? '#3b527d' : '#33486e';
          ctxA.fillRect(x, y, w, w);

          ctxB.fillStyle = '#b8b8b8';
          ctxB.fillRect(x, y, w, w);

          // Jasne, kontrastowe obramowanie płyty
          ctxA.strokeStyle = '#6389c7';
          ctxA.lineWidth = 1.8;
          ctxA.strokeRect(x + 1, y + 1, w - 2, w - 2);

          ctxR.fillStyle = '#585858';
          ctxR.fillRect(x, y, w, w);

          // Metaliczność ~0.26 zachowuje pełną czytelność w kosmosie bez environment map
          ctxM.fillStyle = '#444444';
          ctxM.fillRect(x, y, w, w);

          // Żeberka antypoślizgowe na środku płyty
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
    // 4. ŚCIANY I FILARY RUNICZNE PBR (Albedo + Emissive + Bump + Roughness)
    // =========================================================
    getRuneWallTexture() {
      const key = 'rune_wall_pbr';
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

      ctxA.fillStyle = '#342940';
      ctxA.fillRect(0, 0, size, size);
      ctxE.fillStyle = '#000000';
      ctxE.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#969696';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#888888';
      ctxR.fillRect(0, 0, size, size);

      ctxA.strokeStyle = '#5a486e';
      ctxA.lineWidth = 8;
      ctxA.strokeRect(8, 8, size - 16, size - 16);
      ctxB.strokeStyle = '#d0d0d0';
      ctxB.lineWidth = 8;
      ctxB.strokeRect(8, 8, size - 16, size - 16);

      const drawRuneGlyphs = (ctx, strokeStyle, lineWidth, glowBlur = 0) => {
        ctx.save();
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (glowBlur > 0) {
          ctx.shadowColor = strokeStyle;
          ctx.shadowBlur = glowBlur;
        }

        ctx.beginPath();
        ctx.arc(128, 128, 74, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(128, 44);
        ctx.lineTo(128, 212);
        ctx.moveTo(86, 86);
        ctx.lineTo(128, 56);
        ctx.lineTo(170, 86);
        ctx.moveTo(86, 170);
        ctx.lineTo(128, 200);
        ctx.lineTo(170, 170);
        ctx.moveTo(76, 128);
        ctx.lineTo(180, 128);
        ctx.stroke();
        ctx.restore();
      };

      drawRuneGlyphs(ctxA, '#b8e6ff', 6, 0);
      drawRuneGlyphs(ctxE, '#88d4ff', 7, 14);
      drawRuneGlyphs(ctxB, '#181818', 8, 0);
      drawRuneGlyphs(ctxR, '#282828', 8, 0);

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

      ctx.fillStyle = '#151c2b';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(128, 128, 112, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = arrowHex;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(128, 128, 86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = arrowHex;
      if (isVertical) {
        ctx.beginPath();
        ctx.arc(128, 128, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(128, 128, 18, 0, Math.PI * 2);
        ctx.fill();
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

      ctx.fillStyle = '#b02d20';
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = '#363b45';
      ctx.fillRect(0, 14, size, 22);
      ctx.fillRect(0, 118, size, 20);
      ctx.fillRect(0, 220, size, 22);

      ctx.fillStyle = '#f0a824';
      ctx.fillRect(0, 56, size, 48);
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
    // 8. KOPUŁY NIEBA (Górna połowa płótna y=0..135 to widoczne niebo nad horyzontem!)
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
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        // Jasne mgławice orbitalne
        const neb1 = ctx.createRadialGradient(145, 72, 10, 145, 72, 115);
        neb1.addColorStop(0, 'rgba(135, 85, 245, 0.55)');
        neb1.addColorStop(0.5, 'rgba(85, 55, 195, 0.25)');
        neb1.addColorStop(1, 'rgba(85, 55, 195, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, 512, 256);

        const neb2 = ctx.createRadialGradient(385, 95, 12, 385, 95, 125);
        neb2.addColorStop(0, 'rgba(55, 195, 255, 0.48)');
        neb2.addColorStop(0.5, 'rgba(30, 130, 210, 0.22)');
        neb2.addColorStop(1, 'rgba(30, 130, 210, 0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, 512, 256);

        // Planeta z pierścieniem widoczna na nieboskłonie
        ctx.save();
        const pGrad = ctx.createLinearGradient(255, 42, 295, 82);
        pGrad.addColorStop(0, '#7ab8ff');
        pGrad.addColorStop(1, '#26447a');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(275, 62, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(170, 220, 255, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(275, 62, 42, 9, -0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Gwiazdy
        for (let i = 0; i < 480; i++) {
          const sx = this._hash(i, 1, 33) * 512;
          const sy = this._hash(i, 2, 33) * 245;
          const sr = 0.8 + this._hash(i, 3, 33) * 1.6;
          const alpha = 0.55 + this._hash(i, 4, 33) * 0.45;
          ctx.fillStyle = i % 5 === 0 ? `rgba(165, 228, 255, ${alpha})` : `rgba(255, 252, 245, ${alpha})`;
          ctx.fillRect(sx, sy, sr, sr);
        }
      } else {
        // Piekielne niebo Twierdzy: cała górna kopuła (y = 0..135) rozświetlona ognistą łuną
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, '#36110a');
        grad.addColorStop(0.24, '#6e210e');
        grad.addColorStop(0.46, '#c94316');
        grad.addColorStop(0.56, '#f26a21');
        grad.addColorStop(1.0, '#4d1409');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        // Wielkie wulkaniczne słońce / księżyc zaćmienia nad twierdzą
        const sunGrad = ctx.createRadialGradient(256, 68, 6, 256, 68, 72);
        sunGrad.addColorStop(0, 'rgba(255, 235, 165, 0.95)');
        sunGrad.addColorStop(0.35, 'rgba(255, 130, 35, 0.65)');
        sunGrad.addColorStop(1, 'rgba(255, 70, 15, 0)');
        ctx.fillStyle = sunGrad;
        ctx.beginPath();
        ctx.arc(256, 68, 72, 0, Math.PI * 2);
        ctx.fill();

        // Świetliste pasma ognistych chmur na wysokim niebie (y = 15..125)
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
          ctx.beginPath();
          ctx.arc(cx, cy, cr, 0, Math.PI * 2);
          ctx.fill();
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
