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

    _wrapTexture(canvas, rx = 1, ry = 1, isColor = true) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = 4;
      if (isColor && THREE.sRGBEncoding) {
        tex.encoding = THREE.sRGBEncoding;
      }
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

      // Głębokie fugi zaprawy (ciemne w albedo, niskie w bump, bardzo matowe w roughness)
      ctxA.fillStyle = '#1d1613';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#181818';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#f2f2f2';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#050505';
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

          // Bazowy odcień kamienia (ciepły bazalt / piaskowiec forteczny)
          const shade = Math.round(68 + rnd * 26);
          const red = shade + 14;
          const green = shade + 4;
          const blue = shade - 4;
          ctxA.fillStyle = `rgb(${red},${green},${blue})`;
          ctxA.fillRect(bx + pad, by + pad, bw, bh);

          // Wysokość bloku (Bump) i umiarkowana chropowatość (Roughness)
          const bumpVal = Math.round(165 + rnd * 45);
          ctxB.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
          ctxB.fillRect(bx + pad, by + pad, bw, bh);

          const roughVal = Math.round(175 + (1 - rnd) * 45);
          ctxR.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
          ctxR.fillRect(bx + pad, by + pad, bw, bh);

          // Śladowa domieszka minerałów (Metalness ~ 0.08 - 0.16)
          const metVal = Math.round(18 + rnd * 22);
          ctxM.fillStyle = `rgb(${metVal},${metVal},${metVal})`;
          ctxM.fillRect(bx + pad, by + pad, bw, bh);

          // Fazowane krawędzie (górny/lewy jasny brzeg, dolny/prawy cień)
          ctxA.fillStyle = 'rgba(255, 225, 195, 0.14)';
          ctxA.fillRect(bx + pad, by + pad, bw, 3);
          ctxA.fillRect(bx + pad, by + pad, 3, bh);
          ctxA.fillStyle = 'rgba(10, 6, 4, 0.35)';
          ctxA.fillRect(bx + pad, by + pad + bh - 3, bw, 3);
          ctxA.fillRect(bx + pad + bw - 3, by + pad, 3, bh);

          ctxB.fillStyle = '#e6e6e6';
          ctxB.fillRect(bx + pad + 1, by + pad + 1, bw - 2, 2);
          ctxB.fillStyle = '#555555';
          ctxB.fillRect(bx + pad + 1, by + pad + bh - 3, bw - 2, 2);
        }
      }

      // Ziarnistość, wżery oraz wypolerowane przetarcia na kamieniu
      for (let i = 0; i < 1600; i++) {
        const px = this._hash(i, 1, 7) * size;
        const py = this._hash(i, 2, 7) * size;
        const sz = 1 + this._hash(i, 3, 7) * 3.5;
        const dark = this._hash(i, 4, 7) > 0.45;

        ctxA.fillStyle = dark ? 'rgba(18, 12, 9, 0.22)' : 'rgba(220, 195, 170, 0.10)';
        ctxA.fillRect(px, py, sz, sz);

        ctxB.fillStyle = dark ? 'rgba(40, 40, 40, 0.28)' : 'rgba(235, 235, 235, 0.2)';
        ctxB.fillRect(px, py, sz, sz);

        // Ciemniejsze plamy w Roughness = bardziej lśniące przetarcia kamienia
        ctxR.fillStyle = dark ? 'rgba(110, 110, 110, 0.25)' : 'rgba(245, 245, 245, 0.2)';
        ctxR.fillRect(px, py, sz * 1.4, sz * 1.4);
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry, true),
        bumpMap: this._wrapTexture(cBmp, rx, ry, false),
        roughnessMap: this._wrapTexture(cRgh, rx, ry, false),
        metalnessMap: this._wrapTexture(cMet, rx, ry, false)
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
      ctxA.fillStyle = '#1b1f26';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#242424';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#e0e0e0';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#404040';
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
        grad.addColorStop(0, idx % 2 === 0 ? '#555d69' : '#4d5460');
        grad.addColorStop(1, '#383e47');
        ctxA.fillStyle = grad;
        ctxA.fillRect(px, py, pw, ph);

        ctxB.fillStyle = '#b8b8b8';
        ctxB.fillRect(px, py, pw, ph);

        // Szczotkowana stal: niska chropowatość (ok. 0.32) i wysoka metaliczność (ok. 0.85)
        ctxR.fillStyle = '#525252';
        ctxR.fillRect(px, py, pw, ph);

        ctxM.fillStyle = '#dadada';
        ctxM.fillRect(px, py, pw, ph);

        // Poziome rysy szczotkowania metalu
        for (let s = 0; s < 45; s++) {
          const sy = py + this._hash(s, idx, 11) * ph;
          ctxA.fillStyle = 'rgba(255,255,255,0.05)';
          ctxA.fillRect(px + 4, sy, pw - 8, 1);
          ctxR.fillStyle = 'rgba(35,35,35,0.22)';
          ctxR.fillRect(px + 4, sy, pw - 8, 1.5);
        }

        // Nity narożne (wypukłe i bardzo lśniące)
        const rivets = [
          [px + 10, py + 10],
          [px + pw - 10, py + 10],
          [px + 10, py + ph - 10],
          [px + pw - 10, py + ph - 10]
        ];
        for (const [rxp, ryp] of rivets) {
          ctxA.fillStyle = '#8b95a5';
          ctxA.beginPath();
          ctxA.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxA.fill();

          ctxB.fillStyle = '#ffffff';
          ctxB.beginPath();
          ctxB.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxB.fill();

          ctxR.fillStyle = '#222222';
          ctxR.beginPath();
          ctxR.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxR.fill();

          ctxM.fillStyle = '#ffffff';
          ctxM.beginPath();
          ctxM.arc(rxp, ryp, 3.2, 0, Math.PI * 2);
          ctxM.fill();
        }
      });

      // Przetarcia i ślady rdzy/sadzy (matowe w roughnessMap, niemetaliczne w metalnessMap)
      for (let i = 0; i < 40; i++) {
        const wx = this._hash(i, 5, 19) * size;
        const wy = this._hash(i, 6, 19) * size;
        const wr = 4 + this._hash(i, 7, 19) * 14;
        ctxA.fillStyle = 'rgba(92, 46, 22, 0.16)';
        ctxA.beginPath();
        ctxA.arc(wx, wy, wr, 0, Math.PI * 2);
        ctxA.fill();

        ctxR.fillStyle = 'rgba(220, 220, 220, 0.35)';
        ctxR.beginPath();
        ctxR.arc(wx, wy, wr, 0, Math.PI * 2);
        ctxR.fill();

        ctxM.fillStyle = 'rgba(30, 30, 30, 0.45)';
        ctxM.beginPath();
        ctxM.arc(wx, wy, wr, 0, Math.PI * 2);
        ctxM.fill();
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry, true),
        bumpMap: this._wrapTexture(cBmp, rx, ry, false),
        roughnessMap: this._wrapTexture(cRgh, rx, ry, false),
        metalnessMap: this._wrapTexture(cMet, rx, ry, false)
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

      // Ciemny kompozyt bazowy
      ctxA.fillStyle = '#182234';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#707070';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#787878';
      ctxR.fillRect(0, 0, size, size);
      ctxM.fillStyle = '#b5b5b5';
      ctxM.fillRect(0, 0, size, size);

      // Siatka kratownicy technicznej (wgłębienia)
      ctxA.strokeStyle = '#0d131f';
      ctxA.lineWidth = 3;
      ctxB.strokeStyle = '#202020';
      ctxB.lineWidth = 3;
      ctxR.strokeStyle = '#d8d8d8';
      ctxR.lineWidth = 3;

      for (let g = 0; g <= size; g += 64) {
        ctxA.beginPath(); ctxA.moveTo(g, 0); ctxA.lineTo(g, size); ctxA.stroke();
        ctxA.beginPath(); ctxA.moveTo(0, g); ctxA.lineTo(size, g); ctxA.stroke();
        ctxB.beginPath(); ctxB.moveTo(g, 0); ctxB.lineTo(g, size); ctxB.stroke();
        ctxB.beginPath(); ctxB.moveTo(0, g); ctxB.lineTo(size, g); ctxB.stroke();
        ctxR.beginPath(); ctxR.moveTo(g, 0); ctxR.lineTo(g, size); ctxR.stroke();
        ctxR.beginPath(); ctxR.moveTo(0, g); ctxR.lineTo(size, g); ctxR.stroke();
      }

      // Wypukłe płyty antypoślizgowe o wysokim połysku na krawędziach
      for (let gx = 0; gx < 4; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          const x = gx * 64 + 6;
          const y = gy * 64 + 6;
          const w = 52;
          ctxA.fillStyle = (gx + gy) % 2 === 0 ? '#23314a' : '#1e2b42';
          ctxA.fillRect(x, y, w, w);

          ctxB.fillStyle = '#b4b4b4';
          ctxB.fillRect(x, y, w, w);

          // Błyszczące obramowanie płyty
          ctxA.strokeStyle = '#3c5680';
          ctxA.lineWidth = 1.5;
          ctxA.strokeRect(x + 1, y + 1, w - 2, w - 2);

          ctxR.fillStyle = '#484848';
          ctxR.fillRect(x, y, w, w);

          ctxM.fillStyle = '#e0e0e0';
          ctxM.fillRect(x, y, w, w);

          // Żeberka antypoślizgowe na środku płyty
          ctxB.fillStyle = '#efefef';
          ctxR.fillStyle = '#282828';
          for (let r = 0; r < 4; r++) {
            ctxB.fillRect(x + 12, y + 14 + r * 7, w - 24, 3);
            ctxR.fillRect(x + 12, y + 14 + r * 7, w - 24, 3);
          }
        }
      }

      const res = {
        map: this._wrapTexture(cAlb, rx, ry, true),
        bumpMap: this._wrapTexture(cBmp, rx, ry, false),
        roughnessMap: this._wrapTexture(cRgh, rx, ry, false),
        metalnessMap: this._wrapTexture(cMet, rx, ry, false)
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

      // Ciemny obsydianowy kamień bazowy
      ctxA.fillStyle = '#221b29';
      ctxA.fillRect(0, 0, size, size);
      ctxE.fillStyle = '#000000';
      ctxE.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#969696';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#888888';
      ctxR.fillRect(0, 0, size, size);

      // Obramowanie kamiennej płyty
      ctxA.strokeStyle = '#3c3147';
      ctxA.lineWidth = 8;
      ctxA.strokeRect(8, 8, size - 16, size - 16);
      ctxB.strokeStyle = '#d0d0d0';
      ctxB.lineWidth = 8;
      ctxB.strokeRect(8, 8, size - 16, size - 16);

      // Rzeźbione, żarzące się runy (wklęsłe w bumpMap, świecące w emissiveMap)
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

        // Zewnętrzny okrąg runiczny
        ctx.beginPath();
        ctx.arc(128, 128, 74, 0, Math.PI * 2);
        ctx.stroke();

        // Wewnętrzny symbol forteczny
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

      drawRuneGlyphs(ctxA, '#99ddff', 6, 0);
      drawRuneGlyphs(ctxE, '#77ccff', 7, 14);
      drawRuneGlyphs(ctxB, '#181818', 8, 0);
      drawRuneGlyphs(ctxR, '#202020', 8, 0);

      const res = {
        map: this._wrapTexture(cAlb, 1, 1, true),
        emissiveMap: this._wrapTexture(cEmi, 1, 1, true),
        bumpMap: this._wrapTexture(cBmp, 1, 1, false),
        roughnessMap: this._wrapTexture(cRgh, 1, 1, false)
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

      // Warstwa 1-3: Bezszwowe pole termiczne (głęboka magma + rzeki żaru + białe żyły)
      for (let y = 0; y < size; y++) {
        const ny = (y / size) * TWO_PI;
        for (let x = 0; x < size; x++) {
          const nx = (x / size) * TWO_PI;

          // Zniekształcenie domenowe (domain warping) dla organicznego przepływu lawy
          const warpX = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.85 + Math.cos(ny * 3 - nx) * 0.45;
          const warpY = Math.cos(ny * 2 + Math.sin(nx * 2)) * 0.85 + Math.sin(nx * 3 + ny) * 0.45;

          const v1 = Math.sin(nx * 3 + warpX * 2.2) * Math.cos(ny * 3 + warpY * 2.2);
          const v2 = Math.sin((nx + ny) * 4 - warpX * 1.8) * 0.5;
          const v3 = Math.cos((nx - ny) * 6 + warpY * 2.5) * 0.28;

          // Wartość temperatury w zakresie [0 .. 1]
          let heat = (v1 + v2 + v3 + 1.78) / 3.56;
          heat = Math.max(0, Math.min(1, heat));

          // Wąskie, supergorące szczeliny termiczne (ridge noise)
          const ridge = 1.0 - Math.min(1.0, Math.abs(v1 + v2 * 0.6) * 2.6);
          heat = Math.min(1.0, heat * 0.78 + Math.pow(ridge, 3) * 0.55);

          let r, g, b;
          if (heat < 0.34) {
            // Warstwa 1: Ciemna, zastygająca skorupa bazaltowa
            const t = heat / 0.34;
            r = Math.round(28 + t * 85);
            g = Math.round(8 + t * 14);
            b = Math.round(6 + t * 6);
          } else if (heat < 0.72) {
            // Warstwa 2: Płynąca pomarańczowo-czerwona magma
            const t = (heat - 0.34) / 0.38;
            r = Math.round(113 + t * 142);
            g = Math.round(22 + t * 118);
            b = Math.round(12 + t * 14);
          } else {
            // Warstwa 3: Żółto-białe żyły o najwyższej temperaturze
            const t = (heat - 0.72) / 0.28;
            r = 255;
            g = Math.round(140 + t * 112);
            b = Math.round(26 + t * 175);
          }

          const idx = (y * size + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // Warstwa 4: Pływające kry ostygłej skorupy wulkanicznej z żarzącą się obwódką
      // Rysowane z zawijaniem na krawędziach (dx, dy in [-size, 0, +size]), aby kafelkowanie było w 100% bezszwowe
      for (let i = 0; i < 34; i++) {
        const cx = this._hash(i, 1, 91) * size;
        const cy = this._hash(i, 2, 91) * size;
        const rad = 10 + this._hash(i, 3, 91) * 24;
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

            // Żarząca się obwódka wokół kry
            ctx.shadowColor = '#ff6a00';
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#1f0d08';
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = 'rgba(255, 145, 35, 0.65)';
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Warstwa 5: Jasne pęcherze gazowe i rozbłyski żaru
      for (let i = 0; i < 65; i++) {
        const bx = this._hash(i, 7, 55) * size;
        const by = this._hash(i, 8, 55) * size;
        const br = 1.5 + this._hash(i, 9, 55) * 3.5;

        const grad = ctx.createRadialGradient(bx, by, 0, bx, by, br * 2.4);
        grad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
        grad.addColorStop(0.5, 'rgba(255, 150, 20, 0.55)');
        grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br * 2.4, 0, TWO_PI);
        ctx.fill();
      }

      const tex = this._wrapTexture(canvas, 3, 3, true);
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

      ctx.fillStyle = '#111622';
      ctx.fillRect(0, 0, size, size);

      // Pierścień zewnętrzny
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(128, 128, 112, 0, Math.PI * 2);
      ctx.stroke();

      // Wewnętrzne pierścienie energetyczne
      ctx.strokeStyle = arrowHex;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(128, 128, 86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = arrowHex;
      if (isVertical) {
        // Koncentryczny rdzeń dla skoczni pionowej
        ctx.beginPath();
        ctx.arc(128, 128, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(128, 128, 18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Potrójne szewrony wskazujące kierunek lotu (ku górze tekstury)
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
      if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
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

      ctx.fillStyle = '#8f2419';
      ctx.fillRect(0, 0, size, size);

      // Stalowe obręcze
      ctx.fillStyle = '#2c3038';
      ctx.fillRect(0, 14, size, 22);
      ctx.fillRect(0, 118, size, 20);
      ctx.fillRect(0, 220, size, 22);

      // Żółto-czarny pas ostrzegawczy
      ctx.fillStyle = '#e09a1e';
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

      const tex = this._wrapTexture(canvas, 1, 1, true);
      this._cache.set(key, tex);
      return tex;
    }

    // =========================================================
    // 8. KOPUŁY NIEBA (PIEKIELNA TWIERDZA / GŁĘBOKI KOSMOS)
    // =========================================================
    createSkyDome(skyType = 'hell') {
      const canvas = this._makeCanvas(512, 256);
      const ctx = canvas.getContext('2d');

      if (skyType === 'space') {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#02040c');
        grad.addColorStop(0.55, '#070e24');
        grad.addColorStop(1, '#0e1b3d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        // Mgławice orbitalne
        const neb1 = ctx.createRadialGradient(140, 85, 8, 140, 85, 95);
        neb1.addColorStop(0, 'rgba(90, 55, 190, 0.35)');
        neb1.addColorStop(1, 'rgba(90, 55, 190, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, 512, 256);

        const neb2 = ctx.createRadialGradient(380, 110, 10, 380, 110, 110);
        neb2.addColorStop(0, 'rgba(35, 155, 220, 0.28)');
        neb2.addColorStop(1, 'rgba(35, 155, 220, 0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, 512, 256);

        // Gwiazdy
        for (let i = 0; i < 420; i++) {
          const sx = this._hash(i, 1, 33) * 512;
          const sy = this._hash(i, 2, 33) * 230;
          const sr = 0.6 + this._hash(i, 3, 33) * 1.4;
          const alpha = 0.4 + this._hash(i, 4, 33) * 0.6;
          ctx.fillStyle = i % 7 === 0 ? `rgba(150, 220, 255, ${alpha})` : `rgba(255, 250, 240, ${alpha})`;
          ctx.fillRect(sx, sy, sr, sr);
        }
      } else {
        // Piekielne niebo Twierdzy z łuną wulkaniczną i chmurami popiołu
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#0d0403');
        grad.addColorStop(0.45, '#2b0d07');
        grad.addColorStop(0.82, '#691c0b');
        grad.addColorStop(1, '#b83812');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        for (let i = 0; i < 65; i++) {
          const cx = this._hash(i, 1, 77) * 512;
          const cy = 40 + this._hash(i, 2, 77) * 170;
          const cr = 18 + this._hash(i, 3, 77) * 42;
          const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cr);
          cGrad.addColorStop(0, 'rgba(20, 7, 5, 0.45)');
          cGrad.addColorStop(1, 'rgba(20, 7, 5, 0)');
          ctx.fillStyle = cGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, cr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(240, 24, 16),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
      );
      return dome;
    }
  }

  Quake.TextureFactory = TextureFactory;
})();
