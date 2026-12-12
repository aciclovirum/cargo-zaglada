(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja 6. areny: Prastary Las (Pokaz Technologii WebGL / GLSL)
  if (Quake.CONFIG && Quake.CONFIG.MAPS) {
    Quake.CONFIG.MAPS.las = {
      id: 'las',
      name: 'Prastary Las (Złota Polana)',
      description: 'Technologiczny majstersztyk WebGL/GLSL: 12 000 interaktywnych źdźbeł trawy uginających się pod stopami, woda z falami Gerstnera, odbiciem Fresnela i kaustykami, wodospad z sekretną jaskinią, wolumetryczne promienie słońca (God Rays), niebo z płynącymi chmurami FBM, świetliki GPU oraz 2-poziomowa drewniana chatka z bali z palącym się kominkiem.',
      skyType: 'las',
      fogColor: 0x3b352c,
      fogDensity: 0.0068,
      mapSize: 170,
      voidY: -12,
      minimapLabel: 'PRASTARY LAS — POLANA'
    };
  }

  class MapLas {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'las';
      this.mapSize = 170;
      this.voidY = -12;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.destructibles = [];
      this.flickerLights = [];
      this.shaderUniforms = [];
      this.smokePlumes = [];
      this.mistPuffs = [];
      this.swayingCrowns = [];
      this.playerUniform = { value: new THREE.Vector3(0, 0, 0) };
      this._texCache = new Map();

      // 20 czystych punktów spawnu (polana, chatka, most, ambona, krąg ruin, brzeg rzeki, klif)
      this.spawnPoints = [
        new THREE.Vector3(  8.5, 0.1,  -5.0), // Przed werandą chatki
        new THREE.Vector3( -8.0, 0.75, -5.0), // Wewnątrz drewnianej chatki (parter)
        new THREE.Vector3( -8.0, 4.55, -7.5), // Poddasze / Antresola chatki
        new THREE.Vector3(-28.0, 0.1,  -4.0), // Za chatką (polana zachodnia)
        new THREE.Vector3(-24.0, 0.1,  22.0), // Przy ognisku i wozie drwala
        new THREE.Vector3( -6.0, 0.1,  24.0), // Ścieżka na południe od chatki
        new THREE.Vector3( 10.0, 0.1,  18.0), // Przy studni i moście
        new THREE.Vector3( 22.0, 0.85,  2.0), // Środek drewnianego mostu nad rzeką
        new THREE.Vector3( 38.0, 0.1,   4.0), // Wschodni brzeg rzeki
        new THREE.Vector3( 42.0, 0.1, -24.0), // Polana wschodnia przy klifie
        new THREE.Vector3( 42.0, 0.1,  30.0), // Przy Ambonie Leśniczego SE
        new THREE.Vector3( 48.0, 7.65, 36.0), // Szczyt Ambony Leśniczego (+7.5 m)
        new THREE.Vector3( 16.0, 0.1, -34.0), // Polana północna przed jeziorkiem
        new THREE.Vector3(-24.0, 0.40, -36.0), // Kamienny Krąg (Ruiny NW)
        new THREE.Vector3(-48.0, 0.1, -18.0), // Głęboki bór zachodni
        new THREE.Vector3(-44.0, 0.1,  34.0), // Głęboki bór południowo-zachodni
        new THREE.Vector3(  6.0, 0.1,  48.0), // Południowa polana brzóz
        new THREE.Vector3( 52.0, 0.1, -48.0), // Podnóże klifu NE
        new THREE.Vector3( 26.0, 8.65,-58.0), // Szczyt Skalnego Klifu nad wodospadem (+8.5 m)
        new THREE.Vector3( 22.0,-0.80, 18.0)  // Płytki bród w rzece (brodzenie w wodzie!)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    _hash(x, y, seed = 1) {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    _cachedTex(key, fn) {
      if (this._texCache.has(key)) return this._texCache.get(key);
      const t = fn();
      this._texCache.set(key, t);
      return t;
    }

    _subtractRect(rects, hole) {
      const [hx0, hx1, hz0, hz1] = hole;
      const out = [];
      for (const [x0, x1, z0, z1] of rects) {
        if (hx1 <= x0 || hx0 >= x1 || hz1 <= z0 || hz0 >= z1) {
          out.push([x0, x1, z0, z1]);
          continue;
        }
        if (hz0 > z0) out.push([x0, x1, z0, hz0]);
        if (hz1 < z1) out.push([x0, x1, hz1, z1]);
        const cz0 = Math.max(z0, hz0), cz1 = Math.min(z1, hz1);
        if (hx0 > x0) out.push([x0, hx0, cz0, cz1]);
        if (hx1 < x1) out.push([hx1, x1, cz0, cz1]);
      }
      return out;
    }

    _applyBoxUV(geo, w, h, d, mat, tileMeters = 4.0) {
      if (!mat || !mat.map || tileMeters <= 0) return;
      const uv = geo.attributes.uv;
      if (!uv) return;
      const rx = (mat.map.repeat && mat.map.repeat.x) ? mat.map.repeat.x : 1;
      const ry = (mat.map.repeat && mat.map.repeat.y) ? mat.map.repeat.y : 1;
      const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) {
        const su = faces[f][0] / (tileMeters * rx);
        const sv = faces[f][1] / (tileMeters * ry);
        for (let i = 0; i < 4; i++) {
          const idx = f * 4 + i;
          uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
        }
      }
      uv.needsUpdate = true;
    }

    // =========================================================
    // 1. PROCEDURALNE TEKSTURY PBR 512x512 (ŚCIÓŁKA, BALE, KORA, GONT, KAMIENIE Z MCHEM)
    // =========================================================
    _createForestFloorTextures() {
      return this._cachedTex('las_floor_pbr', () => {
        const size = 512;
        const cA = document.createElement('canvas'); cA.width = size; cA.height = size;
        const cB = document.createElement('canvas'); cB.width = size; cB.height = size;
        const ctxA = cA.getContext('2d');
        const ctxB = cB.getContext('2d');

        ctxA.fillStyle = '#314424'; ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#7c7c7c'; ctxB.fillRect(0, 0, size, size);

        // Wieloskalowe plamy mchu, ciemnej ziemi i igliwia
        const palette = [
          'rgba(38, 62, 24, 0.42)', 'rgba(64, 84, 34, 0.36)',
          'rgba(58, 44, 28, 0.34)', 'rgba(84, 62, 34, 0.25)',
          'rgba(24, 42, 18, 0.38)'
        ];
        for (let i = 0; i < 240; i++) {
          const x = this._hash(i, 1, 3) * size;
          const y = this._hash(i, 2, 3) * size;
          const r = 12 + this._hash(i, 3, 3) * 46;
          for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
            if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
            const g = ctxA.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
            g.addColorStop(0, palette[i % palette.length]);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctxA.fillStyle = g;
            ctxA.beginPath(); ctxA.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctxA.fill();
          }
        }
        // Drobne źdźbła, igły, kamyczki i opadłe złote listki
        for (let i = 0; i < 2600; i++) {
          const x = this._hash(i, 4, 7) * size;
          const y = this._hash(i, 5, 7) * size;
          const ang = this._hash(i, 6, 7) * Math.PI * 2;
          const len = 3 + this._hash(i, 7, 7) * 8;
          const rnd = this._hash(i, 8, 7);
          ctxA.strokeStyle = rnd > 0.90 ? '#a87d2e' : (rnd > 0.55 ? '#4e6b2c' : '#263619');
          ctxA.lineWidth = rnd > 0.90 ? 2.0 : 1.3;
          ctxA.beginPath(); ctxA.moveTo(x, y); ctxA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctxA.stroke();
          ctxB.fillStyle = rnd > 0.5 ? '#b4b4b4' : '#4a4a4a';
          ctxB.fillRect(x, y, 2.5, 2.5);
        }

        const map = new THREE.CanvasTexture(cA);
        const bump = new THREE.CanvasTexture(cB);
        [map, bump].forEach((t) => {
          t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 4; t.needsUpdate = true;
        });
        return { map, bump };
      });
    }

    _createWoodLogTextures(baseHex = '#6c4629', darkHex = '#3a2212') {
      return this._cachedTex(`wood_log_${baseHex}`, () => {
        const size = 256;
        const cA = document.createElement('canvas'); cA.width = size; cA.height = size;
        const cB = document.createElement('canvas'); cB.width = size; cB.height = size;
        const ctxA = cA.getContext('2d'); const ctxB = cB.getContext('2d');

        ctxA.fillStyle = baseHex; ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, size, size);

        // Słoje drewna, pęknięcia i sęki
        for (let y = 0; y < size; y += 3) {
          const wave = Math.sin(y * 0.14) * 6;
          ctxA.strokeStyle = (y % 6 === 0) ? darkHex : 'rgba(165, 118, 74, 0.28)';
          ctxA.lineWidth = 1.6;
          ctxA.beginPath(); ctxA.moveTo(0, y);
          ctxA.bezierCurveTo(85, y + wave, 170, y - wave, size, y);
          ctxA.stroke();

          ctxB.strokeStyle = (y % 6 === 0) ? '#3c3c3c' : '#b8b8b8';
          ctxB.lineWidth = 1.6;
          ctxB.beginPath(); ctxB.moveTo(0, y); ctxB.lineTo(size, y); ctxB.stroke();
        }
        // Sęki drewna
        for (let k = 0; k < 5; k++) {
          const kx = 30 + this._hash(k, 1, 17) * 196;
          const ky = 20 + this._hash(k, 2, 17) * 216;
          ctxA.fillStyle = '#2d180b';
          ctxA.beginPath(); ctxA.ellipse(kx, ky, 9, 4.5, 0.1, 0, Math.PI * 2); ctxA.fill();
          ctxA.strokeStyle = '#4c2c16'; ctxA.lineWidth = 2; ctxA.stroke();
        }
        const map = new THREE.CanvasTexture(cA);
        const bump = new THREE.CanvasTexture(cB);
        [map, bump].forEach((t) => {
          t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 4; t.needsUpdate = true;
        });
        return { map, bump };
      });
    }

    // Naturalna, pionowo spękana łuskowata kora sosnowo-świerkowa (512x512 PBR: kolor + wypukłość)
    _createPineBarkTextures() {
      return this._cachedTex('pine_bark_pbr', () => {
        const size = 512;
        const cA = document.createElement('canvas'); cA.width = size; cA.height = size;
        const cB = document.createElement('canvas'); cB.width = size; cB.height = size;
        const ctxA = cA.getContext('2d'); const ctxB = cB.getContext('2d');

        ctxA.fillStyle = '#3a2518'; ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#525252'; ctxB.fillRect(0, 0, size, size);

        // Pionowe łuski i tarczki kory (naturalne odcienie brązu, rdzy i szarości)
        for (let i = 0; i < 420; i++) {
          const x = this._hash(i, 1, 61) * size;
          const y = this._hash(i, 2, 61) * size;
          const w = 10 + this._hash(i, 3, 61) * 26;
          const h = 28 + this._hash(i, 4, 61) * 74;
          const rShift = Math.round(58 + this._hash(i, 5, 61) * 44);
          const gShift = Math.round(35 + this._hash(i, 6, 61) * 28);
          const bShift = Math.round(22 + this._hash(i, 7, 61) * 18);
          for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
            if (x + ox + w < 0 || x + ox > size || y + oy + h < 0 || y + oy > size) continue;
            ctxA.fillStyle = `rgb(${rShift},${gShift},${bShift})`;
            ctxA.beginPath();
            if (ctxA.roundRect) {
              ctxA.roundRect(x + ox, y + oy, w, h, 4);
              ctxA.fill();
              ctxA.strokeStyle = 'rgba(18, 10, 6, 0.72)';
              ctxA.lineWidth = 2.0;
              ctxA.stroke();
            } else {
              ctxA.fillRect(x + ox, y + oy, w, h);
              ctxA.strokeStyle = 'rgba(18, 10, 6, 0.72)';
              ctxA.lineWidth = 2.0;
              ctxA.strokeRect(x + ox, y + oy, w, h);
            }

            const bv = Math.round(135 + this._hash(i, 8, 61) * 95);
            ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
            ctxB.fillRect(x + ox + 1, y + oy + 1, Math.max(2, w - 2), Math.max(4, h - 2));
            ctxB.strokeStyle = '#181818';
            ctxB.lineWidth = 2.4;
            ctxB.strokeRect(x + ox, y + oy, w, h);
          }
        }
        // Głębokie pionowe bruzdy biegnące wzdłuż pnia
        for (let f = 0; f < 36; f++) {
          const fx = (f / 36) * size + (this._hash(f, 1, 67) - 0.5) * 10;
          ctxA.strokeStyle = 'rgba(18, 10, 6, 0.80)'; ctxA.lineWidth = 2.5 + this._hash(f, 2, 67) * 3.5;
          ctxB.strokeStyle = '#101010'; ctxB.lineWidth = 4.0;
          ctxA.beginPath(); ctxB.beginPath();
          for (let y = 0; y <= size; y += 16) {
            const wx = fx + Math.sin(y * 0.035 + f) * 5.0;
            if (y === 0) { ctxA.moveTo(wx, y); ctxB.moveTo(wx, y); }
            else { ctxA.lineTo(wx, y); ctxB.lineTo(wx, y); }
          }
          ctxA.stroke(); ctxB.stroke();
        }
        // Delikatny mech i porosty u nasady pnia
        for (let m = 0; m < 45; m++) {
          const mx = this._hash(m, 1, 73) * size;
          const my = 365 + this._hash(m, 2, 73) * 145;
          const mr = 8 + this._hash(m, 3, 73) * 20;
          const g = ctxA.createRadialGradient(mx, my, 1, mx, my, mr);
          g.addColorStop(0, 'rgba(64, 92, 40, 0.52)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctxA.fillStyle = g;
          ctxA.beginPath(); ctxA.arc(mx, my, mr, 0, Math.PI * 2); ctxA.fill();
        }
        const map = new THREE.CanvasTexture(cA);
        const bump = new THREE.CanvasTexture(cB);
        [map, bump].forEach((t) => {
          t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(1, 2); t.anisotropy = 4; t.needsUpdate = true;
        });
        return { map, bump };
      });
    }

    // Głęboko pobrużdżona, szorstka kora starego dębu z mchem w szczelinach (512x512 PBR)
    _createOakBarkTextures() {
      return this._cachedTex('oak_bark_pbr', () => {
        const size = 512;
        const cA = document.createElement('canvas'); cA.width = size; cA.height = size;
        const cB = document.createElement('canvas'); cB.width = size; cB.height = size;
        const ctxA = cA.getContext('2d'); const ctxB = cB.getContext('2d');

        ctxA.fillStyle = '#383028'; ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#707070'; ctxB.fillRect(0, 0, size, size);

        // Pionowe grube grzbiety kory dębowej
        for (let i = 0; i < 120; i++) {
          const bx = this._hash(i, 1, 79) * size;
          const bw = 6 + this._hash(i, 2, 79) * 15;
          const v = Math.round(58 + this._hash(i, 3, 79) * 34);
          ctxA.strokeStyle = `rgb(${v + 8}, ${v + 2}, ${v - 8})`;
          ctxA.lineWidth = bw;
          ctxB.strokeStyle = `rgb(${155 + (i % 75)}, ${155 + (i % 75)}, ${155 + (i % 75)})`;
          ctxB.lineWidth = bw;
          ctxA.beginPath(); ctxB.beginPath();
          for (let y = 0; y <= size; y += 24) {
            const wx = bx + Math.sin(y * 0.025 + i * 1.3) * 8;
            if (y === 0) { ctxA.moveTo(wx, y); ctxB.moveTo(wx, y); }
            else { ctxA.lineTo(wx, y); ctxB.lineTo(wx, y); }
          }
          ctxA.stroke(); ctxB.stroke();
        }
        // Ciemne poszarpane szczeliny pionowe
        for (let c = 0; c < 64; c++) {
          const cx = this._hash(c, 4, 83) * size;
          ctxA.strokeStyle = 'rgba(18, 14, 10, 0.88)';
          ctxA.lineWidth = 2 + this._hash(c, 5, 83) * 3.5;
          ctxB.strokeStyle = '#121212'; ctxB.lineWidth = 4.2;
          ctxA.beginPath(); ctxB.beginPath();
          for (let y = 0; y <= size; y += 16) {
            const wx = cx + Math.sin(y * 0.04 + c) * 7;
            if (y === 0) { ctxA.moveTo(wx, y); ctxB.moveTo(wx, y); }
            else { ctxA.lineTo(wx, y); ctxB.lineTo(wx, y); }
          }
          ctxA.stroke(); ctxB.stroke();
        }
        // Pasy leśnego mchu po północnej stronie pnia
        for (let m = 0; m < 65; m++) {
          const mx = this._hash(m, 6, 89) * size;
          const my = 240 + this._hash(m, 7, 89) * 270;
          const mr = 9 + this._hash(m, 8, 89) * 24;
          const g = ctxA.createRadialGradient(mx, my, 2, mx, my, mr);
          g.addColorStop(0, 'rgba(56, 88, 34, 0.56)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctxA.fillStyle = g;
          ctxA.beginPath(); ctxA.arc(mx, my, mr, 0, Math.PI * 2); ctxA.fill();
        }
        const map = new THREE.CanvasTexture(cA);
        const bump = new THREE.CanvasTexture(cB);
        [map, bump].forEach((t) => {
          t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(1, 2); t.anisotropy = 4; t.needsUpdate = true;
        });
        return { map, bump };
      });
    }

    // Realistyczna kora brzozowa (papierowe warstwy, cienkie przetchlinki, ciemna spękana nasada + bump)
    _createBirchBarkTextures() {
      return this._cachedTex('birch_bark_pbr', () => {
        const size = 512;
        const cA = document.createElement('canvas'); cA.width = size; cA.height = size;
        const cB = document.createElement('canvas'); cB.width = size; cB.height = size;
        const ctxA = cA.getContext('2d'); const ctxB = cB.getContext('2d');

        // Kremowo-biała baza kory z delikatnym pionowym cieniowaniem papierowych warstw
        ctxA.fillStyle = '#ddd8cc'; ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#909090'; ctxB.fillRect(0, 0, size, size);

        for (let y = 0; y < size; y += 6) {
          const tone = Math.round(205 + this._hash(y, 1, 31) * 32);
          ctxA.fillStyle = `rgba(${tone}, ${tone - 5}, ${tone - 14}, 0.45)`;
          ctxA.fillRect(0, y, size, 4);
        }
        // Delikatne ciepłe przebłyski łuszczącej się kory pod spodem
        for (let p = 0; p < 28; p++) {
          const px = this._hash(p, 2, 31) * size;
          const py = this._hash(p, 3, 31) * 390;
          ctxA.fillStyle = 'rgba(176, 134, 96, 0.34)';
          ctxA.fillRect(px, py, 24 + this._hash(p, 4, 31) * 54, 4 + this._hash(p, 5, 31) * 9);
        }
        // Drobne, naturalne poziome przetchlinki i ciemne sęki brzozy
        for (let i = 0; i < 240; i++) {
          const x = this._hash(i, 6, 31) * size;
          const y = this._hash(i, 7, 31) * 415;
          const w = 8 + this._hash(i, 8, 31) * 36;
          const h = 1.2 + this._hash(i, 9, 31) * 3.0;
          ctxA.fillStyle = i % 5 === 0 ? '#24201c' : (i % 2 === 0 ? '#4d463e' : '#736a5e');
          ctxA.beginPath();
          ctxA.ellipse(x, y, w * 0.5, h * 0.65, (this._hash(i, 10, 31) - 0.5) * 0.08, 0, Math.PI * 2);
          ctxA.fill();
          ctxB.fillStyle = '#383838';
          ctxB.fillRect(x - w * 0.45, y - h * 0.5, w * 0.9, h);
        }
        // Ciemne, głębokie spękania u nasady pnia (dolne 22% pnia!)
        const baseGrad = ctxA.createLinearGradient(0, 380, 0, size);
        baseGrad.addColorStop(0.0, 'rgba(42, 36, 30, 0.0)');
        baseGrad.addColorStop(0.45, 'rgba(38, 33, 28, 0.72)');
        baseGrad.addColorStop(1.0, 'rgba(26, 22, 18, 0.96)');
        ctxA.fillStyle = baseGrad;
        ctxA.fillRect(0, 380, size, size - 380);
        for (let f = 0; f < 44; f++) {
          const fx = (f / 44) * size;
          ctxB.strokeStyle = '#141414'; ctxB.lineWidth = 4;
          ctxB.beginPath(); ctxB.moveTo(fx, 395); ctxB.lineTo(fx + (this._hash(f, 1, 37) - 0.5) * 14, size); ctxB.stroke();
        }
        const map = new THREE.CanvasTexture(cA);
        const bump = new THREE.CanvasTexture(cB);
        [map, bump].forEach((t) => {
          t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 4; t.needsUpdate = true;
        });
        return { map, bump };
      });
    }

    _createShingleRoofTexture() {
      return this._cachedTex('wood_shingles', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#3b271a'; ctx.fillRect(0, 0, 256, 256);
        const rowH = 24, colW = 28;
        for (let row = 0; row < 12; row++) {
          const off = (row % 2) * (colW / 2);
          for (let col = -1; col < 11; col++) {
            const shade = Math.round(52 + this._hash(col, row, 5) * 32);
            ctx.fillStyle = `rgb(${shade + 16}, ${shade}, ${Math.round(shade * 0.66)})`;
            ctx.fillRect(col * colW + off + 1, row * rowH + 1, colW - 2, rowH - 2);
            // Delikatny zielony mech na pojedynczych gontach!
            if (this._hash(col, row, 9) > 0.78) {
              ctx.fillStyle = 'rgba(66, 98, 42, 0.42)';
              ctx.fillRect(col * colW + off + 2, row * rowH + rowH - 7, colW - 4, 6);
            }
          }
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(0, row * rowH, 256, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4; tex.needsUpdate = true; return tex;
      });
    }

    _createMossyStoneTexture() {
      return this._cachedTex('mossy_stone', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#5a5d5e'; ctx.fillRect(0, 0, 256, 256);
        // Bloki kamienne i naturalne spękania
        for (let i = 0; i < 95; i++) {
          const x = this._hash(i, 1, 41) * 256;
          const y = this._hash(i, 2, 41) * 256;
          const r = 10 + this._hash(i, 3, 41) * 34;
          const g = ctx.createRadialGradient(x, y, 2, x, y, r);
          const isMoss = i % 3 === 0;
          g.addColorStop(0, isMoss ? 'rgba(68, 102, 42, 0.52)' : (i % 2 === 0 ? 'rgba(130,134,136,0.34)' : 'rgba(34,37,40,0.42)'));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4; tex.needsUpdate = true; return tex;
      });
    }

    _createStoneMasonryTexture() {
      return this._cachedTex('cabin_masonry', () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#383838'; ctx.fillRect(0, 0, 256, 256);
        for (let r = 0; r < 8; r++) {
          const off = (r % 2) * 24;
          for (let col = -1; col < 7; col++) {
            const v = Math.round(78 + this._hash(col, r, 12) * 44);
            ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 5})`;
            ctx.fillRect(col * 44 + off + 3, r * 32 + 3, 38, 26);
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true; return tex;
      });
    }

    // =========================================================
    // GŁÓWNA METODA BUDOWY TECHNOLOGICZNEGO LASU
    // =========================================================
    build() {
      const floorPbr = this._createForestFloorTextures();
      const logPbr = this._createWoodLogTextures('#754a28', '#3c2310');
      const plankPbr = this._createWoodLogTextures('#8d6038', '#4f331b');
      const pineBarkPbr = this._createPineBarkTextures();
      const oakBarkPbr = this._createOakBarkTextures();
      const birchBarkPbr = this._createBirchBarkTextures();

      this.matForestFloor = new THREE.MeshStandardMaterial({
        map: floorPbr.map, bumpMap: floorPbr.bump, bumpScale: 0.14, roughness: 0.92, metalness: 0.04
      });
      this.matRiverBed = new THREE.MeshStandardMaterial({
        color: 0x3b483f, map: this._createMossyStoneTexture(), roughness: 0.85, metalness: 0.08
      });
      // Drewno chatki (zachowana oryginalna tekstura + przyciemnione materiały wnętrza pod klimatyczny blask kominka!)
      this.matLog = new THREE.MeshStandardMaterial({
        map: logPbr.map, bumpMap: logPbr.bump, bumpScale: 0.10, roughness: 0.84, metalness: 0.05
      });
      this.matPlank = new THREE.MeshStandardMaterial({
        map: plankPbr.map, bumpMap: plankPbr.bump, bumpScale: 0.07, roughness: 0.80, metalness: 0.06
      });
      this.matCabinFloorDark = new THREE.MeshStandardMaterial({
        color: 0x5c4637, map: plankPbr.map, bumpMap: plankPbr.bump, bumpScale: 0.08, roughness: 0.90, metalness: 0.04
      });
      this.matCabinCeilingDark = new THREE.MeshStandardMaterial({
        color: 0x423125, map: logPbr.map, bumpMap: logPbr.bump, bumpScale: 0.09, roughness: 0.92, metalness: 0.03
      });
      // Naturalne pionowo spękane kory żywych drzew (sosna/świerk, dąb, brzoza)
      this.matBark = new THREE.MeshStandardMaterial({
        map: pineBarkPbr.map, bumpMap: pineBarkPbr.bump, bumpScale: 0.16, roughness: 0.94, metalness: 0.02
      });
      this.matOakBark = new THREE.MeshStandardMaterial({
        map: oakBarkPbr.map, bumpMap: oakBarkPbr.bump, bumpScale: 0.18, roughness: 0.95, metalness: 0.02
      });
      this.matBirch = new THREE.MeshStandardMaterial({
        map: birchBarkPbr.map, bumpMap: birchBarkPbr.bump, bumpScale: 0.10, roughness: 0.84, metalness: 0.03
      });
      this.matShingle = new THREE.MeshStandardMaterial({
        map: this._createShingleRoofTexture(), roughness: 0.88, metalness: 0.05
      });
      this.matMossStone = new THREE.MeshStandardMaterial({
        map: this._createMossyStoneTexture(), roughness: 0.86, metalness: 0.08
      });
      this.matMasonry = new THREE.MeshStandardMaterial({
        map: this._createStoneMasonryTexture(), roughness: 0.88, metalness: 0.08
      });
      this.matIron = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.45, metalness: 0.82 });
      this.matRugRed = new THREE.MeshStandardMaterial({ color: 0x7d261e, roughness: 0.94, metalness: 0.02 });
      this.matBedCloth = new THREE.MeshStandardMaterial({ color: 0x2e4a5e, roughness: 0.90, metalness: 0.02 });
      this.matGlass = new THREE.MeshStandardMaterial({
        color: 0xbde6ff, roughness: 0.08, metalness: 0.45, transparent: true, opacity: 0.32
      });
      this.matGlowAmber = new THREE.MeshBasicMaterial({ color: 0xffc666 });
      this.matGlowCyan = new THREE.MeshBasicMaterial({ color: 0x5ceeff });
      this.matGlowShroom = new THREE.MeshBasicMaterial({ color: 0x44ffcc });
      this.matDarkBroken = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.9, metalness: 0.2 });

      // =========================================================
      // 1. CUSTOM GLSL SKY DOME — ZŁOTA GODZINA + CHMURY WOLUMETRYCZNE FBM + SŁOŃCE
      // =========================================================
      this._buildAtmosphericSkyDome();

      // =========================================================
      // 2. PODŁOŻE LASU Z WYCIĘTYM KORYTEM RZEKI I JEZIORKA POD WODOSPADEM!
      // =========================================================
      // Dno rzeki i jeziora na poziomie Y = -0.95 (gdy wejdziesz do wody na Y=-0.35, brodzisz na ~60 cm głębokości!)
      this._addBox(0, -1.35, 0, 174.0, 0.8, 174.0, this.matRiverBed, 5.0);

      // Główna ściółka leśna (Y = -0.95..0.0) z wycięciem koryta rzeki (X = 16..28) i rozlewiska pod wodospadem!
      let landRects = [[-82, 82, -82, 82]];
      const waterCutouts = [
        [ 16.0, 28.0, -52.0,  78.0], // Koryto meandrującej rzeki
        [  8.0, 36.0, -56.0, -34.0], // Leśne jeziorko / laguna pod wodospadem!
        [ 17.0, 27.0, -69.0, -55.0], // Podłoga sekretnej groty za wodospadem (Quad Damage + świecące grzyby!)
        [ 10.0, 34.0,  22.0,  38.0]  // Rozlewisko południowe
      ];
      for (const h of waterCutouts) landRects = this._subtractRect(landRects, h);
      for (const [x0, x1, z0, z1] of landRects) {
        this._addBox((x0 + x1) / 2, -0.475, (z0 + z1) / 2, x1 - x0, 0.95, z1 - z0, this.matForestFloor, 7.0);
      }

      // Łagodne piaszczysto-kamienne rampy brzegowe umożliwiające wyjście z rzeki w 6 miejscach!
      this._addRampX(16.6, -0.95, 0.0, -24.0, 2.2, 6.0, -1, this.matMossStone, false);
      this._addRampX(27.4, -0.95, 0.0, -24.0, 2.2, 6.0,  1, this.matMossStone, false);
      this._addRampX(16.6, -0.95, 0.0,  14.0, 2.2, 7.0, -1, this.matMossStone, false);
      this._addRampX(27.4, -0.95, 0.0,  14.0, 2.2, 7.0,  1, this.matMossStone, false);
      this._addRampZ(22.0, -0.95, 0.0, -34.5, 8.0, 2.2,  1, this.matMossStone, false);
      this._addRampX(10.6, -0.95, 0.0,  30.0, 2.2, 7.0, -1, this.matMossStone, false);
      this._addRampX(33.4, -0.95, 0.0,  30.0, 2.2, 7.0,  1, this.matMossStone, false);

      // Naturalne leśne wydeptane ścieżki (lekko wyniesione wizualne pasy żwirowo-ziemne prowadzące do chatki i mostu!)
      this._addVisualBox(10.0, 0.015,  -4.0, 14.0, 0.03, 3.6, this.matRiverBed, 4.0);
      this._addVisualBox(-8.0, 0.015,  14.0,  3.6, 0.03, 24.0, this.matRiverBed, 4.0);
      this._addVisualBox(-18.0,0.015, -24.0, 22.0, 0.03, 3.4, this.matRiverBed, 4.0);

      // Obwodowy pierścień wysokich skał i gęstej ściany boru (granica mapy X/Z = ±80)
      this._buildPerimeterCliffs();

      // =========================================================
      // 3. CUSTOM GLSL WATER SHADER (GERSTNER + FRESNEL + KAUSTYKI) + WODOSPAD + SKALNY KLIF I JASKINIA!
      // =========================================================
      this._buildShaderWaterAndWaterfall();

      // =========================================================
      // 4. DREWNIANA CHATKA W LESIE (Z OKRĄGŁYCH BALI, WERANDĄ, KOMINKIEM GLSL I PODDASZEM!)
      // =========================================================
      this._buildWoodenCabin();

      // =========================================================
      // 5. ŁUKOWY MOST DREWNIANY, AMBONA LEŚNICZEGO, KAMIENNY KRĄG Z PORTALEM, OGNISKO, STUDNIA I WÓZ!
      // =========================================================
      this._buildForestLandmarks();

      // =========================================================
      // 6. GĘSTY, WIELOWARSTWOWY LAS (ŚWIERKI, DĘBY, BRZOZY — INSTANCED MESH + KOŁYSANIE NA WIETRZE!)
      // =========================================================
      this._buildProceduralForest();

      // =========================================================
      // 7. GPU SHADER: 12 000 INTERAKTYWNYCH ŹDŹBEŁ TRAWY + PAPROCIE + GRZYBY + ŚWIETLIKI + GOD RAYS!
      // =========================================================
      this._buildGpuGrassAndFerns();
      this._buildVolumetricGodRays();
      this._buildGpuFireflies();

      // =========================================================
      // 8. SKOCZNIE LEŚNE (6 SZT., 100% ZWERYFIKOWANE 3D — ZERO UDERZEŃ W DACHY I DRZEWA!)
      // =========================================================
      // 1) Pomarańczowa (Przed werandą chatki E -> kalenica podniesionego DACHU CHATKI Y = 9.75!)
      this._addJumpPad( 13.0, 0.08,  -5.0, 28.8,  -7.5,  0.0, '#ffaa28', '#ffe488');
      // 2) Niebieska (Za chatką W -> kalenica DACHU CHATKI od zachodu!)
      this._addJumpPad(-25.2, 0.08,  -5.0, 28.8,   6.2,  0.0, '#38d4ff', '#99ecff');
      // 3) Niebieska (Wschodni brzeg rzeki -> platforma AMBONY LEŚNICZEGO +7.5 m!)
      this._addJumpPad( 36.0, 0.08,  36.0, 20.6,  10.8,  0.0, '#38d4ff', '#99ecff');
      // 4) Niebieska (Podnóże klifu NE -> SZCZYT SKALNEGO KLIFU +8.5 m!)
      this._addJumpPad( 44.0, 0.08, -46.0, 24.8, -11.2, -9.2, '#38d4ff', '#99ecff');
      // 5) Fioletowa (Kamienny Krąg NW -> otwarta polana północna przed mostem i jeziorem!)
      this._addJumpPad(-21.5, 0.08, -29.5, 18.2,  16.5,  3.5, '#a84dff', '#e0aaff');
      // 6) Pomarańczowa (NA SOLIDNYM SZCZYCIE KLIFU Z=-57.5, Y=8.5 -> daleki lot nad jeziorkiem na polanę!)
      this._addJumpPad( 22.0, 8.58, -57.5, 14.5,  -7.5, 19.5, '#ffaa28', '#ffe488');

      // Beczki TNT (12 szt. — wszystkie na czystym terenie, zero w drzewach, głazach ani w kłodzie!)
      const barrelCoords = [
        [ 10.0, 0.0,   4.0], [-20.0, 0.0,   8.0], [-14.0, 0.0,  22.0], [ 34.0, 0.0,   6.0],
        [ 34.0, 0.0, -22.0], [  8.0, 0.0, -32.0], [-20.0, 0.0, -32.0], [ 42.0, 0.0,  26.0],
        [ -4.0, 0.65, -9.0], [ 13.0, 0.0,  46.0], [ 18.0, 8.5, -58.5], [ 38.0, 0.0, -42.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // Bonusy 3D (20 szt. — wszystkie na czystych podłogach, z sekretnym Quad Damage w grocie!)
      this._addPickup('quad',   15, new THREE.Vector3( 22.0, -0.10, -64.5)); // SEKRETNA GROTA ZA WODOSPADEM!
      this._addPickup('armor',  50, new THREE.Vector3( 26.0,  9.35, -58.0)); // Szczyt skalnego klifu nad wodospadem
      this._addPickup('ammo',   30, new THREE.Vector3( 48.0,  8.35,  36.0)); // Szczyt Ambony Leśniczego
      this._addPickup('health', 50, new THREE.Vector3( -8.0,  1.50,  -5.0)); // Środek chatki przy kominku
      this._addPickup('armor',  50, new THREE.Vector3( -8.0,  5.25,  -7.5)); // Poddasze / Antresola chatki
      this._addPickup('ammo',   30, new THREE.Vector3(  2.6,  5.25,  -5.0)); // Balkonik poddasza chatki
      this._addPickup('health', 25, new THREE.Vector3(  4.0,  1.50,  -1.0)); // Weranda chatki
      this._addPickup('ammo',   25, new THREE.Vector3(  8.0,  0.85,  14.0)); // Przy studni
      this._addPickup('health', 50, new THREE.Vector3(-18.0,  0.85,  22.0)); // Przy ognisku drwala
      this._addPickup('armor',  25, new THREE.Vector3( 22.0,  1.55,   2.0)); // Środek drewnianego mostu
      this._addPickup('ammo',   30, new THREE.Vector3(-28.0,  0.85, -38.0)); // Kamienny Krąg (Ruiny NW)
      this._addPickup('health', 25, new THREE.Vector3( 42.0,  0.85, -24.0)); // Polana wschodnia
      this._addPickup('armor',  25, new THREE.Vector3( 39.0,  0.85,  18.0)); // Bór wschodni (poza skałą!)
      this._addPickup('ammo',   25, new THREE.Vector3( 12.0,  0.85, -30.0)); // Brzeg jeziorka N
      this._addPickup('health', 25, new THREE.Vector3( 22.0, -0.10,  28.0)); // W płytkiej wodzie rozlewiska S
      this._addPickup('ammo',   30, new THREE.Vector3(-38.0,  0.85,  -8.0)); // Głęboki bór zachodni
      this._addPickup('health', 25, new THREE.Vector3(-34.0,  0.85,  32.0)); // Bór SW
      this._addPickup('armor',  25, new THREE.Vector3(  4.0,  0.85,  46.0)); // Polana brzóz S
      this._addPickup('ammo',   25, new THREE.Vector3( 52.0,  0.85, -44.0)); // Podnóże klifu NE
      this._addPickup('health', 25, new THREE.Vector3( -8.0, 10.60,  -5.0)); // Kalenica podniesionego dachu chatki!
    }

    // =========================================================
    // 1. CUSTOM GLSL ATMOSPHERIC SKY DOME (ZŁOTA GODZINA + CHMURY FBM)
    // =========================================================
    _buildAtmosphericSkyDome() {
      const uniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() }
      };
      this.shaderUniforms.push(uniforms);

      const skyMat = new THREE.ShaderMaterial({
        uniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: [
          'varying vec3 vWorldDir;',
          'void main() {',
          '  vWorldDir = normalize(position);',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'varying vec3 vWorldDir;',
          '',
          'float hash21(vec2 p) {',
          '  p = fract(p * vec2(123.34, 456.21));',
          '  p += dot(p, p + 45.32);',
          '  return fract(p.x * p.y);',
          '}',
          'float noise(vec2 p) {',
          '  vec2 i = floor(p);',
          '  vec2 f = fract(p);',
          '  f = f * f * (3.0 - 2.0 * f);',
          '  float a = hash21(i);',
          '  float b = hash21(i + vec2(1.0, 0.0));',
          '  float c = hash21(i + vec2(0.0, 1.0));',
          '  float d = hash21(i + vec2(1.0, 1.0));',
          '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
          '}',
          'float fbm(vec2 p) {',
          '  float v = 0.0;',
          '  float a = 0.5;',
          '  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);',
          '  for (int i = 0; i < 4; i++) {',
          '    v += a * noise(p);',
          '    p = rot * p * 2.05;',
          '    a *= 0.5;',
          '  }',
          '  return v;',
          '}',
          'void main() {',
          '  vec3 dir = normalize(vWorldDir);',
          '  float h = clamp(dir.y, 0.0, 1.0);',
          '  // Gradient Złotej Godziny: głęboki błękit zenitu -> ciepły bursztyn horyzontu',
          '  vec3 zenithCol = vec3(0.14, 0.34, 0.62);',
          '  vec3 midCol    = vec3(0.46, 0.62, 0.78);',
          '  vec3 horizCol  = vec3(0.95, 0.68, 0.42);',
          '  vec3 sky = mix(horizCol, midCol, smoothstep(0.0, 0.28, h));',
          '  sky = mix(sky, zenithCol, smoothstep(0.22, 0.85, h));',
          '',
          '  // Rozpraszanie Mie + tarcza słońca',
          '  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);',
          '  sky += vec3(1.0, 0.68, 0.32) * pow(sunDot, 7.0) * 0.55;',
          '  sky += vec3(1.0, 0.92, 0.72) * pow(sunDot, 64.0) * 0.90;',
          '  sky += vec3(1.0, 0.98, 0.90) * smoothstep(0.9975, 0.9994, sunDot) * 2.2;',
          '',
          '  // Dryfujące chmury wolumetryczne FBM z podświetleniem od słońca',
          '  if (dir.y > 0.03) {',
          '    vec2 cuv = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.012, uTime * 0.007);',
          '    float cl = fbm(cuv);',
          '    float cl2 = fbm(cuv * 2.1 - vec2(uTime * 0.008, 0.0));',
          '    float density = smoothstep(0.46, 0.78, cl * 0.75 + cl2 * 0.32) * smoothstep(0.03, 0.22, dir.y);',
          '    vec3 cloudDark = vec3(0.46, 0.44, 0.50);',
          '    vec3 cloudLit  = mix(vec3(0.98, 0.92, 0.84), vec3(1.0, 0.76, 0.46), pow(sunDot, 2.5));',
          '    vec3 cloudCol  = mix(cloudDark, cloudLit, smoothstep(0.35, 0.75, cl2 + sunDot * 0.35));',
          '    sky = mix(sky, cloudCol, density * 0.78);',
          '  }',
          '  // Ciepła leśna mgiełka przy samym horyzoncie',
          '  sky = mix(sky, vec3(0.42, 0.38, 0.31), smoothstep(0.08, -0.05, dir.y));',
          '  gl_FragColor = vec4(sky, 1.0);',
          '}'
        ].join('\n')
      });

      const dome = new THREE.Mesh(new THREE.SphereGeometry(210, 32, 20), skyMat);
      this.group.add(dome);
    }

    // =========================================================
    // 2. CUSTOM GLSL WATER (GERSTNER + FRESNEL + CAUSTICS) + WODOSPAD + KLIF I GROTA!
    // =========================================================
    _buildShaderWaterAndWaterfall() {
      const waterUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
        uPlayerPos: this.playerUniform
      };
      this.shaderUniforms.push(waterUniforms);

      // Gęsta siatka powierzchni rzeki i jeziora (X = 8..36, Z = -58..+78, Y = -0.32)
      const waterGeo = new THREE.PlaneGeometry(30.0, 136.0, 48, 96);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.ShaderMaterial({
        uniforms: waterUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        vertexShader: [
          'uniform float uTime;',
          'uniform vec3 uPlayerPos;',
          'varying vec3 vWorldPos;',
          'varying vec3 vNormalW;',
          'varying float vWaveH;',
          '',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  float t = uTime;',
          '  // 4 nakładające się fale kierunkowe (Gerstner-like flow w dół rzeki +Z)',
          '  float w1 = sin(wp.z * 0.42 - t * 2.4 + wp.x * 0.18) * 0.055;',
          '  float w2 = cos(wp.x * 0.65 + t * 1.9 - wp.z * 0.28) * 0.035;',
          '  float w3 = sin((wp.x + wp.z) * 1.15 - t * 3.1) * 0.020;',
          '  // Kręgi na wodzie, gdy gracz brodzi w rzece!',
          '  float pDist = length(wp.xz - uPlayerPos.xz);',
          '  float ripple = 0.0;',
          '  if (uPlayerPos.y < 0.2 && pDist < 5.5) {',
          '    ripple = sin(pDist * 6.5 - t * 8.5) * exp(-pDist * 0.65) * 0.075;',
          '  }',
          '  float h = w1 + w2 + w3 + ripple;',
          '  wp.y += h;',
          '  // Analityczny gradient do realistycznych odbić słońca i nieba',
          '  float dx = cos(wp.z * 0.42 - t * 2.4 + wp.x * 0.18) * 0.055 * 0.18',
          '           - sin(wp.x * 0.65 + t * 1.9 - wp.z * 0.28) * 0.035 * 0.65',
          '           + cos((wp.x + wp.z) * 1.15 - t * 3.1) * 0.020 * 1.15;',
          '  float dz = cos(wp.z * 0.42 - t * 2.4 + wp.x * 0.18) * 0.055 * 0.42',
          '           + sin(wp.x * 0.65 + t * 1.9 - wp.z * 0.28) * 0.035 * 0.28',
          '           + cos((wp.x + wp.z) * 1.15 - t * 3.1) * 0.020 * 1.15;',
          '  vNormalW = normalize(vec3(-dx * 2.4, 1.0, -dz * 2.4));',
          '  vWorldPos = wp.xyz;',
          '  vWaveH = h;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'varying vec3 vWorldPos;',
          'varying vec3 vNormalW;',
          'varying float vWaveH;',
          '',
          'float causticPattern(vec2 p, float t) {',
          '  vec2 uv = p * 0.55;',
          '  float c1 = sin(uv.x * 3.2 + t * 1.6 + sin(uv.y * 2.7 - t * 1.2));',
          '  float c2 = cos(uv.y * 3.6 - t * 1.9 + cos(uv.x * 2.5 + t * 1.4));',
          '  return pow(clamp(0.5 + 0.5 * c1 * c2, 0.0, 1.0), 3.0);',
          '}',
          'void main() {',
          '  vec3 N = normalize(vNormalW);',
          '  vec3 V = normalize(cameraPosition - vWorldPos);',
          '  vec3 L = normalize(uSunDir);',
          '',
          '  // Fresnel: odbicie złotego nieba pod ostrym kątem vs krystaliczna toń z góry',
          '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);',
          '  vec3 deepCol    = vec3(0.05, 0.24, 0.28);',
          '  vec3 shallowCol = vec3(0.14, 0.46, 0.44);',
          '  vec3 skyReflect = vec3(0.82, 0.72, 0.56);',
          '',
          '  // Podwodne kaustyki słoneczne (caustics)',
          '  float caust = causticPattern(vWorldPos.xz + N.xz * 1.8, uTime);',
          '  vec3 waterBody = mix(deepCol, shallowCol, 0.45 + vWaveH * 2.5);',
          '  waterBody += vec3(0.32, 0.62, 0.52) * caust * 0.42;',
          '',
          '  // Specular blik słońca na falach (Blinn-Phong)',
          '  vec3 H = normalize(L + V);',
          '  float spec = pow(max(dot(N, H), 0.0), 96.0);',
          '  vec3 col = mix(waterBody, skyReflect, clamp(fresnel * 0.85, 0.08, 0.88));',
          '  col += vec3(1.0, 0.90, 0.65) * spec * 1.65;',
          '',
          '  // Spieniona piana przy ujściu wodospadu (X=22, Z=-55) i na grzbietach fal!',
          '  float fallDist = length(vWorldPos.xz - vec2(22.0, -54.5));',
          '  float fallFoam = smoothstep(8.5, 1.2, fallDist) * (0.65 + 0.35 * sin(fallDist * 2.4 - uTime * 5.0));',
          '  float crestFoam = smoothstep(0.065, 0.115, vWaveH) * 0.35;',
          '  float foam = clamp(fallFoam + crestFoam, 0.0, 1.0);',
          '  col = mix(col, vec3(0.92, 0.97, 1.0), foam * 0.86);',
          '',
          '  float alpha = clamp(0.68 + fresnel * 0.25 + foam * 0.28, 0.65, 0.96);',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n')
      });

      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(22.0, -0.32, 10.0);
      this.group.add(waterMesh);

      // SKALNY KLIF Z WODOSPADEM (Z = -72..-55, X = 4..40, Y = 0..8.5) + SEKRETNA GROTA ZA WODOSPADEM!
      // Lewa i prawa masywna skała klifu tworzące wejście do groty (X = 18..26 jest otwarte ZA kurtyną wody!)
      this._addBox(11.0, 4.25, -63.5, 14.0, 8.5, 17.0, this.matMossStone, 5.0);
      this._addBox(33.0, 4.25, -63.5, 14.0, 8.5, 17.0, this.matMossStone, 5.0);
      // Tylna ściana groty i strop klifu (Y = 5.5..8.5 -> szczyt klifu na Y = 8.5!)
      this._addBox(22.0, 4.25, -70.5, 10.0, 8.5,  3.2, this.matMossStone, 4.0);
      this._addBox(22.0, 7.00, -62.0,  9.0, 3.0, 14.0, this.matMossStone, 4.0);
      // Naturalne skały maskujące krawędzie klifu z pełną kolizją elipsoidalną (bez blokowania wejścia do groty X=18.2..25.8!)
      for (const [rx, ry, rz, rad] of [
        [4.5, 3.5, -56.0, 3.4], [15.2, 2.1, -55.2, 2.3], [28.8, 2.1, -55.2, 2.3],
        [39.5, 3.8, -56.5, 3.4], [13.0, 8.2, -58.5, 2.2], [31.0, 8.2, -58.5, 2.2]
      ]) {
        const bld = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), this.matMossStone);
        bld.position.set(rx, ry, rz); bld.scale.set(1.15, 0.88, 0.98); bld.castShadow = true;
        this.group.add(bld);
        const erx = rad * 1.05, ery = rad * 0.80, erz = rad * 0.90;
        this.colliders.push({
          minX: rx - erx * 0.78, maxX: rx + erx * 0.78,
          minY: Math.max(-1.0, ry - ery), maxY: ry + ery * 0.88,
          minZ: rz - erz * 0.78, maxZ: rz + erz * 0.78,
          isRamp: false, shape: 'ellipsoid', cx: rx, cy: ry, cz: rz, rx: erx, ry: ery, rz: erz
        });
      }

      // Świecące kryształy / bioluminescencyjne grzyby wewnątrz sekretnej groty za wodospadem!
      const caveLight = new THREE.PointLight(0x44ffd8, 2.4, 22);
      caveLight.position.set(22.0, 2.2, -64.5);
      this.group.add(caveLight);
      for (const [gx, gz] of [[19.2, -62.5], [24.8, -63.0], [20.5, -67.0], [23.8, -66.8]]) {
        this._addGlowingMushroomCluster(gx, -0.95, gz);
      }

      // Kamienna ścieżka-rampa prowadząca po zachodniej stronie na szczyt klifu (Y = 0 -> 8.5 m!)
      this._addRampZ(1.2, 0.0, 8.5, -49.5, 4.8, 17.5, -1, this.matMossStone, false);
      this._addBox(2.5, 4.25, -62.0, 5.6, 8.5, 8.0, this.matMossStone, 4.0);

      // PIONOWA KURTYNA WODOSPADU (Custom GLSL Cascade Shader — gracz może przez nią przejść do sekretnej groty!)
      const wfUniforms = { uTime: { value: 0 } };
      this.shaderUniforms.push(wfUniforms);
      const wfMat = new THREE.ShaderMaterial({
        uniforms: wfUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        vertexShader: [
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  p.z += sin(uv.y * 8.0) * 0.35;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
          'float n2(vec2 p){',
          '  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
          '  return mix(mix(hash(i),hash(i+vec2(1.0, 0.0)),f.x), mix(hash(i+vec2(0.0, 1.0)),hash(i+vec2(1.0, 1.0)),f.x), f.y);',
          '}',
          'void main() {',
          '  vec2 uv1 = vec2(vUv.x * 7.0, vUv.y * 4.5 + uTime * 2.8);',
          '  vec2 uv2 = vec2(vUv.x * 13.0, vUv.y * 8.0 + uTime * 4.4);',
          '  float s = n2(uv1) * 0.65 + n2(uv2) * 0.45;',
          '  float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);',
          '  float foam = smoothstep(0.35, 0.82, s) + smoothstep(0.24, 0.0, vUv.y) * 0.75 + smoothstep(0.85, 1.0, vUv.y) * 0.45;',
          '  vec3 col = mix(vec3(0.32, 0.72, 0.82), vec3(0.95, 0.99, 1.0), clamp(foam, 0.0, 1.0));',
          '  float alpha = clamp((0.52 + foam * 0.42) * edgeFade, 0.0, 0.90);',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n')
      });
      const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 9.2, 8, 16), wfMat);
      waterfall.position.set(22.0, 4.0, -54.8);
      this.group.add(waterfall);

      // Kłęby wodnej mgiełki unoszące się u podnóża wodospadu!
      const mistMat = new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.24, depthWrite: false });
      const mistGeo = new THREE.DodecahedronGeometry(1.8, 1);
      for (let i = 0; i < 6; i++) {
        const mp = new THREE.Mesh(mistGeo, mistMat);
        mp.position.set(19.0 + i * 1.2, 0.2, -54.0);
        this.group.add(mp);
        this.mistPuffs.push({ mesh: mp, baseX: 19.0 + i * 1.2, baseZ: -54.0, phase: i * 1.1 });
      }
    }

    // =========================================================
    // 3. DREWNIANA CHATKA W LESIE (OKRĄGŁE BALE Z WĘGŁAMI, WERANDA, KOMINEK GLSL I PODDASZE!)
    // =========================================================
    _buildWoodenCabin() {
      // Główna bryła chatki: X = -18..+2 (20 m!), Z = -14..+4 (18 m!), podłoga Y = 0.65, poddasze Y = 4.45, kalenica Y = 8.4
      const x0 = -18.0, x1 = 2.0, z0 = -14.0, z1 = 4.0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; // (-8, -5)
      const flY = 0.65;

      // 1) Kamienna podmurówka + przyciemniona drewniana podłoga parteru (pod klimatyczny blask kominka!) + weranda
      this._addBox(cx, flY / 2, cz, 20.4, flY, 18.4, this.matMasonry, 3.0);
      this._addVisualBox(cx, flY + 0.02, cz, 19.6, 0.04, 17.6, this.matCabinFloorDark, 3.0);
      // Weranda (X = 2.0..6.4, Z = -13.5..+3.5)
      this._addBox(4.2, flY / 2, cz, 4.4, flY, 17.2, this.matPlank, 3.0);
      // Drewniane schodki-rampa wejściowa na werandę (od wschodu) i tylne zejście (od zachodu)
      this._addRampX(7.2, 0.0, flY, cz, 2.0, 4.4, -1, this.matPlank, false);
      this._addRampX(-19.0, 0.0, flY, cz, 2.0, 3.8,  1, this.matPlank, false);

      // 2) ŚCIANY Z PRAWDZIWYCH OKRĄGŁYCH BALI Z WYSTAJĄCYMI WĘGŁAMI!
      //    (Wizualne okrągłe bale ułożone warstwa po warstwie + czyste kolidery ścian z oknami i drzwiami!)
      const addLogWallZ = (x, za, zb, yBot, yTop, withNotchEnds = true) => {
        const len = zb - za + (withNotchEnds ? 1.3 : 0.1);
        const zm = (za + zb) / 2;
        const h = yTop - yBot;
        if (h <= 0.1 || zb - za <= 0.2) return;
        const r = 0.21;
        const logGeo = new THREE.CylinderGeometry(r, r, len, 8);
        logGeo.rotateX(Math.PI / 2);
        for (let ly = yBot + r; ly < yTop; ly += r * 1.85) {
          const m = new THREE.Mesh(logGeo, this.matLog);
          m.position.set(x, ly, zm); m.castShadow = true; m.receiveShadow = true;
          this.group.add(m);
        }
        this.colliders.push({
          minX: x - 0.26, maxX: x + 0.26, minY: yBot, maxY: yTop, minZ: za, maxZ: zb, isRamp: false
        });
      };

      const addLogWallX = (z, xa, xb, yBot, yTop, withNotchEnds = true) => {
        const len = xb - xa + (withNotchEnds ? 1.3 : 0.1);
        const xm = (xa + xb) / 2;
        const h = yTop - yBot;
        if (h <= 0.1 || xb - xa <= 0.2) return;
        const r = 0.21;
        const logGeo = new THREE.CylinderGeometry(r, r, len, 8);
        logGeo.rotateZ(Math.PI / 2);
        for (let ly = yBot + r; ly < yTop; ly += r * 1.85) {
          const m = new THREE.Mesh(logGeo, this.matLog);
          m.position.set(xm, ly, z); m.castShadow = true; m.receiveShadow = true;
          this.group.add(m);
        }
        this.colliders.push({
          minX: xa, maxX: xb, minY: yBot, maxY: yTop, minZ: z - 0.26, maxZ: z + 0.26, isRamp: false
        });
      };

      const addCabinWindowZ = (x, za, zb, yBot, yTop) => {
        addLogWallZ(x, za, zb, yBot, yBot + 1.0, false);
        addLogWallZ(x, za, zb, yTop - 0.85, yTop, false);
        const mid = (za + zb) / 2;
        const wh = (yTop - 0.85) - (yBot + 1.0);
        const wy = yBot + 1.0 + wh / 2;
        // Drewniana rama i krzyż szprosów + zbijalna szyba!
        this._addVisualBox(x, yBot + 1.02, mid, 0.52, 0.10, zb - za, this.matPlank, 2.0);
        this._addVisualBox(x, wy, mid, 0.16, wh, 0.08, this.matPlank, 1.0);
        this._addVisualBox(x, wy, mid, 0.16, 0.08, zb - za, this.matPlank, 1.0);
        this._addBreakableGlass(x, wy, mid, 0.09, wh - 0.08, zb - za - 0.12);
      };

      const addCabinWindowX = (z, xa, xb, yBot, yTop) => {
        addLogWallX(z, xa, xb, yBot, yBot + 1.0, false);
        addLogWallX(z, xa, xb, yTop - 0.85, yTop, false);
        const mid = (xa + xb) / 2;
        const wh = (yTop - 0.85) - (yBot + 1.0);
        const wy = yBot + 1.0 + wh / 2;
        this._addVisualBox(mid, yBot + 1.02, z, xb - xa, 0.10, 0.52, this.matPlank, 2.0);
        this._addVisualBox(mid, wy, z, 0.08, wh, 0.16, this.matPlank, 1.0);
        this._addVisualBox(mid, wy, z, xb - xa, 0.08, 0.16, this.matPlank, 1.0);
        this._addBreakableGlass(mid, wy, z, xb - xa - 0.12, wh - 0.08, 0.09);
      };

      const wallTop = 4.65;
      // Ściana Frontowa (Wschodnia X = +2.0): wejście po środku (Z = -7.0..-3.0) + 2 duże okna!
      addLogWallZ(x1, z0, -11.5, flY, wallTop, true);
      addCabinWindowZ(x1, -11.5, -7.2, flY, wallTop);
      addLogWallZ(x1, -7.2, -2.8, 3.65, wallTop, false); // Nadproże drzwi frontowych
      addCabinWindowZ(x1, -2.8,  1.5, flY, wallTop);
      addLogWallZ(x1,  1.5,  z1, flY, wallTop, true);

      // Ściana Tylna (Zachodnia X = -18.0): tylne drzwi (Z = -6.8..-3.2) + 2 okna!
      addLogWallZ(x0, z0, -11.5, flY, wallTop, true);
      addCabinWindowZ(x0, -11.5, -6.8, flY, wallTop);
      addLogWallZ(x0, -6.8, -3.2, 3.65, wallTop, false);
      addCabinWindowZ(x0, -3.2,  1.5, flY, wallTop);
      addLogWallZ(x0,  1.5,  z1, flY, wallTop, true);

      // Ściana Północna (Z = -14.0): kamienny kominek po środku + 2 okna po bokach!
      addLogWallX(z0, x0, -15.5, flY, wallTop, true);
      addCabinWindowX(z0, -15.5, -11.2, flY, wallTop);
      addLogWallX(z0, -11.2, -4.8, flY, wallTop, false);
      addCabinWindowX(z0, -4.8,  -0.5, flY, wallTop);
      addLogWallX(z0, -0.5,   x1, flY, wallTop, true);

      // Ściana Południowa (Z = +4.0): 2 szerokie panoramiczne okna na las i ognisko!
      addLogWallX(z1, x0, -15.2, flY, wallTop, true);
      addCabinWindowX(z1, -15.2, -9.8, flY, wallTop);
      addLogWallX(z1, -9.8, -6.2, flY, wallTop, false);
      addCabinWindowX(z1, -6.2, -0.8, flY, wallTop);
      addLogWallX(z1, -0.8,  x1, flY, wallTop, true);

      // 2B) PODNIESIONE ŚCIANY KOLANKOWE PIĘTRA (Y = 4.65 .. 6.65 m) — WYGODNE PONAD 2,6 m PRZEŚWITU NA CAŁYM PODDASZU I SCHODACH!
      const atticWallTop = 6.65;
      addLogWallX(z0, x0, x1, wallTop, atticWallTop, true);
      addLogWallX(z1, x0, x1, wallTop, atticWallTop, true);
      addLogWallZ(x0, z0, z1, wallTop, atticWallTop, true);
      // Wschodnia ściana piętra z otwartym wyjściem na balkonik (Z = -7.2 .. -2.8 wolne!)
      addLogWallZ(x1, z0, -7.2, wallTop, atticWallTop, true);
      addLogWallZ(x1, -2.8, z1, wallTop, atticWallTop, true);

      // 3) PODDASZE / ANTRESOLA (Y = 4.45 m) + SCHODY + BALKONIK NAD WERANDĄ!
      this._addBox(-8.0, 4.30, -9.5, 19.6, 0.30, 8.6, this.matCabinFloorDark, 3.0); // Główny pokład poddasza (Z = -13.8..-5.2)
      this._addBox(-0.6, 4.30, -1.5,  4.8, 0.30, 7.6, this.matCabinFloorDark, 3.0); // Łącznik do schodów
      // Balkonik poddasza wystający nad werandę (X = 2.0..4.6, Z = -8.0..-2.0, Y = 4.45)!
      this._addBox(3.3, 4.30, -5.0, 2.6, 0.30, 6.2, this.matPlank, 2.5);
      this._addBox(4.5, 4.92, -5.0, 0.18, 0.92, 6.0, this.matLog, 2.0);
      this._addBox(3.3, 4.92, -8.0, 2.5, 0.92, 0.18, this.matLog, 2.0);
      this._addBox(3.3, 4.92, -2.0, 2.5, 0.92, 0.18, this.matLog, 2.0);

      // Drewniana balustrada wewnętrzna antresoli
      this._addBox(-11.0, 4.92, -5.3, 13.4, 0.90, 0.18, this.matCabinCeilingDark, 2.0);
      // Drewniane schody-rampa z parteru (Y=0.65) na poddasze (Y=4.45) — duży luz nad głową (+1,15..1,57 m pod dachem!)
      this._addRampX(-7.8, flY, 4.45, 1.4, 10.2, 2.8, 1, this.matCabinFloorDark, true);

      // 4) PODNIESIONY DWUSPADOWY DACH Z GONTU (Y = 6.55 -> 9.75 m) + CIEMNE BELKI WEWNĄTRZ + SZCZYTY!
      this._addRampZ(-6.2, 6.55, 9.75, -10.3, 26.8, 10.6,  1, this.matShingle, true); // Połać północna
      this._addRampZ(-6.2, 6.55, 9.75,   0.3, 26.8, 10.6, -1, this.matShingle, true); // Połać południowa
      // Płaska deska kalenicowa na szczycie dachu (X = -19..+6.5, Z = -5, Y = 9.65)
      this._addBox(-6.2, 9.65, -5.0, 26.8, 0.28, 1.4, this.matLog, 3.0);
      // Ciemne belki stropowe (jętki) pod sufitem poddasza dodające głębi i przyciemnienia
      for (const bx of [-14.0, -8.0, -2.0]) {
        this._addVisualBox(bx, 7.85, -5.0, 0.34, 0.34, 11.4, this.matCabinCeilingDark, 2.5);
      }

      // Szczyty (trójkątne ściany pod kalenicą na X = -18 i X = +2; wyjście na balkonik Y=4.45..7.45 całkowicie otwarte!)
      addLogWallZ(x0, -10.8,  0.8, atticWallTop, 8.2, false);
      addLogWallZ(x0,  -7.5, -2.5, 8.20, 9.5, false);
      addLogWallZ(x1, -10.8, -7.2, atticWallTop, 8.2, false);
      addLogWallZ(x1,  -2.8,  0.8, atticWallTop, 8.2, false);
      addLogWallZ(x1,  -7.2, -2.8, 7.45, 9.5, false);

      // Słupy werandy sięgające do podniesionego okapu dachu (Y = 0.65..6.65) + balustrada + przytulna latarnia naftowa
      for (const pz of [-13.2, -7.4, -2.6, 3.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 6.0, 8), this.matLog);
        post.position.set(6.0, flY + 3.0, pz); post.castShadow = true;
        this.group.add(post);
        this.colliders.push({
          minX: 6.0 - 0.17, maxX: 6.0 + 0.17, minY: flY, maxY: flY + 6.0,
          minZ: pz - 0.17, maxZ: pz + 0.17,
          isRamp: false, shape: 'cylinder', cx: 6.0, cz: pz, radius: 0.18
        });
      }
      this._addBox(6.0, flY + 0.48, -10.3, 0.18, 0.90, 5.6, this.matLog, 2.0);
      this._addBox(6.0, flY + 0.48,   0.3, 0.18, 0.90, 5.6, this.matLog, 2.0);
      this._addBreakableLantern(5.6, flY + 3.2, -5.0, 0xffb854, 0.85, 11);

      // Stos narąbanego drewna + pieniek z wbitym toporem 3D na werandzie / przy chacie!
      this._addFirewoodStack(3.0, flY, -12.6, 2.6, 1.4);
      this._addChoppingBlock(7.5, 0.0, -10.2);

      // 5) KAMIENNY KOMINEK — GŁÓWNE ŹRÓDŁO KLIMATYCZNEGO ŚWIATŁA W CIEMNIEJSZYM WNĘTRZU CHATKI!
      this._addBox(-8.0, flY + 1.5, -13.1, 3.8, 3.0, 1.6, this.matMasonry, 2.5);
      // Ciemne palenisko + rozżarzona warstwa węgielków + żywy shaderowy ogień + komin do Y = 11.8 m!
      this._addVisualBox(-8.0, flY + 0.72, -12.25, 1.85, 1.4, 0.35, this.matDarkBroken, 0);
      this._addVisualBox(-8.0, flY + 0.09, -12.05, 1.45, 0.10, 0.65, new THREE.MeshBasicMaterial({ color: 0xff4408 }), 0);
      this._addShaderFire(-8.0, flY + 0.18, -12.0, 1.22, true);
      // Komin kamienny ciągnący się przez poddasze ponad dach (Y = 3.65..11.85)!
      this._addBox(-8.0, 7.75, -13.1, 2.1, 8.2, 1.8, this.matMasonry, 2.5);
      // Smużki dymu unoszące się z komina chatki!
      const smokeMat = new THREE.MeshBasicMaterial({ color: 0xd8dce0, transparent: true, opacity: 0.24, depthWrite: false });
      const smokeGeo = new THREE.DodecahedronGeometry(0.65, 1);
      for (let i = 0; i < 6; i++) {
        const sm = new THREE.Mesh(smokeGeo, smokeMat);
        sm.position.set(-8.0, 12.0 + i * 1.4, -13.1);
        this.group.add(sm);
        this.smokePlumes.push({ mesh: sm, origin: new THREE.Vector3(-8.0, 11.85, -13.1), offset: i / 6, maxH: 11.5 });
      }

      // 6) WYPOSAŻENIE WNĘTRZA CHATKI + PRZYCIEMNIONE AKCENTOWE LAMPKI (ciężar światła spoczywa na kominku!)
      this._addVisualBox(-8.0, flY + 0.05, -9.6, 4.2, 0.04, 2.8, this.matRugRed, 2.0);
      this._addBox(-13.5, flY + 0.45, -1.5, 3.6, 0.90, 1.8, this.matCabinFloorDark, 2.0);
      this._addBox(-13.5, flY + 0.25, -3.1, 3.2, 0.50, 0.65, this.matCabinCeilingDark, 2.0);
      this._addBox(-13.5, flY + 0.25,  0.1, 3.2, 0.50, 0.65, this.matCabinCeilingDark, 2.0);
      this._addBox(-15.5, flY + 0.35, -11.4, 3.2, 0.70, 2.0, this.matBedCloth, 2.0);
      this._addBox(-1.6, flY + 1.15, -12.8, 2.6, 2.3, 0.9, this.matCabinFloorDark, 2.0);
      // Słabe, nastrojowe lampki naftowe (nie zalewają już wnętrza — główny klimat daje pulsujący ogień z kominka!)
      this._addBreakableLantern(-13.5, 3.85, -1.5, 0xffaa44, 0.28, 7.5);
      this._addBreakableLantern(-8.0, 7.45, -9.0, 0xffaa44, 0.32, 9.0);
    }

    // Custom GLSL Procedural Fire (płonący żywy ogień w kominku i w ognisku na polanie!)
    _addShaderFire(x, y, z, scale = 1.0, isFireplace = false) {
      const fireUniforms = { uTime: { value: 0 } };
      this.shaderUniforms.push(fireUniforms);

      const fireMat = new THREE.ShaderMaterial({
        uniforms: fireUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  p.x += sin(uv.y * 5.0 - uTime * 7.5) * uv.y * 0.14;',
          '  p.z += cos(uv.y * 4.2 - uTime * 6.2) * uv.y * 0.14;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float n(vec2 p){',
          '  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
          '  return mix(mix(hash(i),hash(i+vec2(1.0, 0.0)),f.x), mix(hash(i+vec2(0.0, 1.0)),hash(i+vec2(1.0, 1.0)),f.x), f.y);',
          '}',
          'void main() {',
          '  vec2 uv = vUv;',
          '  float dx = (uv.x - 0.5) * 2.0;',
          '  float shape = 1.0 - (dx * dx * 1.4 + uv.y * 0.92);',
          '  float f1 = n(vec2(uv.x * 4.5, uv.y * 4.5 - uTime * 4.2));',
          '  float f2 = n(vec2(uv.x * 9.0 + 1.7, uv.y * 9.0 - uTime * 7.0));',
          '  float flame = shape + (f1 * 0.52 + f2 * 0.28) - 0.22;',
          '  float mask = smoothstep(0.05, 0.42, flame) * smoothstep(0.0, 0.12, uv.y);',
          '  vec3 col = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.72, 0.12), smoothstep(0.15, 0.58, flame));',
          '  col = mix(col, vec3(1.0, 0.98, 0.85), smoothstep(0.55, 0.88, flame));',
          '  gl_FragColor = vec4(col * 1.35, mask * 0.92);',
          '}'
        ].join('\n')
      });

      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const planeGeo = new THREE.PlaneGeometry(1.15 * scale, 1.55 * scale, 4, 8);
      for (let i = 0; i < 3; i++) {
        const pl = new THREE.Mesh(planeGeo, fireMat);
        pl.position.y = 0.72 * scale;
        pl.rotation.y = (i / 3) * Math.PI;
        grp.add(pl);
      }
      // Żarzące się polana pod ogniem
      for (let k = 0; k < 4; k++) {
        const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.10 * scale, 0.95 * scale, 6), this.matBark);
        lg.position.y = 0.12 * scale;
        lg.rotation.z = Math.PI / 2 - 0.25;
        lg.rotation.y = (k / 4) * Math.PI * 2;
        grp.add(lg);
      }
      this.group.add(grp);

      if (isFireplace) {
        // Główne ciepłe światło rzucane z kominka na środek izby, dywan, stół i schody!
        const mainFireLight = new THREE.PointLight(0xff6b1a, 3.9, 21.0);
        mainFireLight.position.set(x, y + 0.95, z + 0.85);
        const emberLight = new THREE.PointLight(0xff3808, 1.45, 8.0);
        emberLight.position.set(x, y + 0.45, z + 0.10);
        this.group.add(mainFireLight, emberLight);
        this.flickerLights.push({ light: mainFireLight, base: 3.9, phase: x + z });
        this.flickerLights.push({ light: emberLight, base: 1.45, phase: x + z + 2.1 });
      } else {
        const light = new THREE.PointLight(0xff7b22, 2.6 * scale, 20 * scale);
        light.position.set(x, y + 1.0 * scale, z);
        this.group.add(light);
        this.flickerLights.push({ light, base: 2.6 * scale, phase: x + z });
      }
    }

    _addFirewoodStack(x, y, z, w, h) {
      const logGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.72, 6);
      logGeo.rotateX(Math.PI / 2);
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 8; col++) {
          const m = new THREE.Mesh(logGeo, this.matLog);
          m.position.set(x - w / 2 + 0.18 + col * 0.24 + (row % 2) * 0.10, y + 0.11 + row * 0.20, z);
          this.group.add(m);
        }
      }
      this.colliders.push({
        minX: x - w / 2 + 0.05, maxX: x + w / 2 - 0.35, minY: y, maxY: y + 1.05,
        minZ: z - 0.36, maxZ: z + 0.36, isRamp: false
      });
    }

    _addChoppingBlock(x, y, z) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.72, 10), this.matLog);
      stump.position.set(x, y + 0.36, z); stump.castShadow = true;
      // Topór 3D wbity w pień!
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.85, 6), this.matPlank);
      handle.position.set(x + 0.24, y + 0.96, z); handle.rotation.z = -0.68;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.05), this.matIron);
      head.position.set(x + 0.04, y + 0.74, z); head.rotation.z = -0.25;
      this.group.add(stump, handle, head);
      this.colliders.push({ minX: x - 0.42, maxX: x + 0.42, minY: y, maxY: y + 0.74, minZ: z - 0.42, maxZ: z + 0.42, isRamp: false, shape: 'cylinder', cx: x, cz: z, radius: 0.48 });
    }

    // =========================================================
    // 4. MOST ŁUKOWY, AMBONA LEŚNICZEGO, KAMIENNY KRĄG Z PORTALEM, OGNISKO, STUDNIA I WÓZ!
    // =========================================================
    _buildForestLandmarks() {
      // 1) DREWNIANY MOST ŁUKOWY NAD RZEKĄ (X = 14..30, Z = +2.0, szczyt Y = 0.75 m)
      this._addRampX(15.6, 0.0, 0.75, 2.0, 3.6, 4.6,  1, this.matPlank, false);
      this._addBox(22.0, 0.62, 2.0, 9.4, 0.26, 4.6, this.matPlank, 2.5);
      this._addRampX(28.4, 0.0, 0.75, 2.0, 3.6, 4.6, -1, this.matPlank, false);
      // Balustrady i pale mostu wbite w dno rzeki
      for (const bz of [-0.2, 4.2]) {
        this._addBox(22.0, 1.25, bz, 9.6, 0.16, 0.16, this.matLog, 2.0);
        for (const px of [17.4, 22.0, 26.6]) {
          const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 2.7, 8), this.matBark);
          pile.position.set(px, 0.35, bz); pile.castShadow = true;
          this.group.add(pile);
          this.colliders.push({
            minX: px - 0.18, maxX: px + 0.18, minY: -0.95, maxY: 1.70,
            minZ: bz - 0.18, maxZ: bz + 0.18,
            isRamp: false, shape: 'cylinder', cx: px, cz: bz, radius: 0.20
          });
        }
      }

      // 2) AMBONA LEŚNICZEGO / DREWNIANA WIEŻA OBSERWACYJNA (SE: X = 48, Z = 36, platforma Y = 7.5 m!)
      const tx = 48.0, tz = 36.0;
      for (const sx of [-3.2, 3.2]) for (const sz of [-3.2, 3.2]) {
        this._addBox(tx + sx, 5.6, tz + sz, 0.45, 11.2, 0.45, this.matLog, 3.0);
      }
      // Podest widokowy (Y = 7.5 m) + dach + barierki (z przerwą od W na skocznię #2 i od S na schody!)
      this._addBox(tx, 7.35, tz, 7.4, 0.30, 7.4, this.matPlank, 2.5);
      this._addBox(tx, 11.35, tz, 8.2, 0.38, 8.2, this.matShingle, 3.0);
      this._addBox(tx, 8.0, tz - 3.55, 7.2, 0.95, 0.20, this.matLog, 2.0);
      this._addBox(tx + 3.55, 8.0, tz, 0.20, 0.95, 7.2, this.matLog, 2.0);
      // Długa drewniana rampa schodowa na Ambonę (od południa, Z = 39.7..55.7)
      this._addRampZ(tx, 0.0, 7.5, tz + 11.7, 2.8, 16.0, -1, this.matPlank, true);
      this._addBreakableLantern(tx, 10.9, tz, 0xffd27a, 2.0, 24);

      // 3) KAMIENNY KRĄG DRUIDÓW / RUINY (NW: X = -28, Z = -38) Z PORTALEM NA SZCZYT KLIFU (+8.5 m)!
      const kx = -28.0, kz = -38.0;
      this._addBox(kx, 0.14, kz, 9.0, 0.28, 9.0, this.matMossStone, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sx = kx + Math.cos(a) * 6.8;
        const sz = kz + Math.sin(a) * 6.8;
        const h = 3.2 + (i % 3) * 1.1;
        this._addBox(sx, h / 2, sz, 1.35, h, 1.05, this.matMossStone, 2.5);
        // Świecąca błękitna runa na każdym megalicie!
        this._addVisualBox(sx - Math.cos(a) * 0.56, h * 0.55, sz - Math.sin(a) * 0.56, 0.14, 0.65, 0.14, this.matGlowCyan, 0);
      }
      // Teleporter na środku Kamiennego Kręgu -> Szczyt Skalnego Klifu nad wodospadem (26, 8.8, -58)!
      this._addTeleporter(kx, 0.28, kz, new THREE.Vector3(26.0, 8.8, -58.0), 0x44f0ff);

      // 4) OGNISKO DRWALA Z KAMYCZKAMI, SIEDZISKAMI Z BALI I SHADEROWYM OGNIEM (X = -18, Z = +18)
      const fx = -18.0, fz = 18.0;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), this.matMossStone);
        st.position.set(fx + Math.cos(a) * 1.15, 0.18, fz + Math.sin(a) * 1.15);
        this.group.add(st);
      }
      this._addShaderFire(fx, 0.05, fz, 1.35);
      // Solidna kolizja kamiennego kręgu i polan ogniska (niski próg, nie blokuje strzałów nad płomieniem!)
      this.colliders.push({
        minX: fx - 1.12, maxX: fx + 1.12, minY: 0.0, maxY: 0.44,
        minZ: fz - 1.12, maxZ: fz + 1.12,
        isRamp: false, shape: 'cylinder', cx: fx, cz: fz, radius: 1.28
      });
      // 2 okrągłe pnie do siedzenia przy ognisku
      this._addBox(fx - 2.6, 0.26, fz + 0.4, 0.65, 0.52, 3.2, this.matLog, 2.0);
      this._addBox(fx + 0.4, 0.26, fz + 2.8, 3.2, 0.52, 0.65, this.matLog, 2.0);

      // 5) DREWNIANA STUDNIA Z DASZKIEM (X = 8.0, Z = +12.0)
      const wx = 8.0, wz = 12.0;
      this._addBox(wx, 0.52, wz, 1.9, 1.04, 1.9, this.matMasonry, 2.0);
      this._addBox(wx - 0.85, 1.75, wz, 0.18, 2.5, 0.18, this.matLog, 2.0);
      this._addBox(wx + 0.85, 1.75, wz, 0.18, 2.5, 0.18, this.matLog, 2.0);
      this._addBox(wx, 3.15, wz, 2.5, 0.45, 2.3, this.matShingle, 2.0);

      // 6) WÓZ DRWALA ZAŁADOWANY BALAMI (X = -26, Z = +28)
      const cxW = -26.0, czW = 28.0;
      this._addBox(cxW, 0.95, czW, 5.2, 0.35, 2.3, this.matPlank, 2.0);
      const wGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.16, 12); wGeo.rotateX(Math.PI / 2);
      for (const sx of [-1.7, 1.7]) for (const sz of [-1.2, 1.2]) {
        const wh = new THREE.Mesh(wGeo, this.matLog); wh.position.set(cxW + sx, 0.55, czW + sz);
        this.group.add(wh);
      }
      const cargoGeo = new THREE.CylinderGeometry(0.28, 0.28, 5.8, 8); cargoGeo.rotateZ(Math.PI / 2);
      for (const [dy, dz] of [[1.4, -0.55], [1.4, 0.0], [1.4, 0.55], [1.85, -0.28], [1.85, 0.28]]) {
        const cl = new THREE.Mesh(cargoGeo, this.matBark); cl.position.set(cxW, dy, czW + dz); cl.castShadow = true;
        this.group.add(cl);
      }
      // Dokładne kolidery obu warstw bali na wozie + podwozia z kołami (nie można przejść przez ładunek!)
      this.colliders.push({
        minX: cxW - 2.90, maxX: cxW + 2.90, minY: 1.12, maxY: 1.66,
        minZ: czW - 0.84, maxZ: czW + 0.84, isRamp: false
      });
      this.colliders.push({
        minX: cxW - 2.90, maxX: cxW + 2.90, minY: 1.66, maxY: 2.12,
        minZ: czW - 0.56, maxZ: czW + 0.56, isRamp: false
      });
      for (const sx of [-1.7, 1.7]) {
        this.colliders.push({
          minX: cxW + sx - 0.55, maxX: cxW + sx + 0.55, minY: 0.0, maxY: 0.82,
          minZ: czW - 1.28, maxZ: czW + 1.28, isRamp: false
        });
      }

      // 7) POWALONE OMSZAŁE PNIE (OSŁONY TAKTYCZNE I NATURALNA KŁADKA PRZEZ RZEKĘ NA POŁUDNIU!)
      this._addBox(22.0, -0.02, 46.0, 14.5, 0.82, 1.15, this.matBark, 3.0); // Naturalny pień przerzucony nad rzeką S!
      this._addBox(-28.0, 0.42, 10.0, 1.1, 0.84, 7.5, this.matBark, 2.5);
      this._addBox( 36.0, 0.42,-12.0, 7.2, 0.84, 1.1, this.matBark, 2.5);
    }

    _buildPerimeterCliffs() {
      // Niewidzialna granica + skalne zbocza i gęste ściany świerków na obwodzie ±80 m
      this._addBox(0, 6.0, -82.5, 168.0, 14.0, 2.0, this.matMossStone, 6.0);
      this._addBox(0, 6.0,  82.5, 168.0, 14.0, 2.0, this.matMossStone, 6.0);
      this._addBox(-82.5, 6.0, 0, 2.0, 14.0, 168.0, this.matMossStone, 6.0);
      this._addBox( 82.5, 6.0, 0, 2.0, 14.0, 168.0, this.matMossStone, 6.0);
    }

    // =========================================================
    // 5. GĘSTY PROCEDURALNY LAS (ŚWIERKI, DĘBY, BRZOZY — INSTANCED MESH + GLSL WIND!)
    // =========================================================
    _isClearForTree(x, z) {
      // Nie stawiaj drzew ani skał w chatce, rzece, kręgu, ambonie, klifie ani w korytarzach lotu 6 skoczni!
      if (x > -27.5 && x < 15.0 && z > -18.5 && z < 8.5) return false; // Chatka + weranda + obie skocznie dachowe (#1 i #2)
      if (x > 13.0 && x < 31.0 && z > -60.0 && z < 80.0) return false; // Rzeka + brzegi
      if (x > -3.5 && x < 42.0 && z > -73.0 && z < -28.0) return false;// Jeziorko + klif + rampa na klif + strefa lądowania skoczni #6!
      if (x > 7.0 && x < 37.0 && z > 19.0 && z < 41.0) return false;   // Rozlewisko S
      if (Math.hypot(x + 28, z + 38) < 12.2) return false;             // Kamienny krąg NW
      if (Math.hypot(x + 18, z - 18) < 8.5) return false;              // Ognisko drwala
      if (Math.hypot(x + 26, z - 28) < 6.5) return false;              // Wóz drwala
      if (x > 33.5 && x < 56.5 && z > 28.0 && z < 57.0) return false;  // Ambona + rampa + korytarz skoczni #3
      if (Math.hypot(x - 8, z - 12) < 5.5) return false;               // Studnia
      if (x > 34.0 && x < 48.0 && z > -55.0 && z < -42.0) return false;// Korytarz skoczni #4 (na klif NE)
      if (x > -25.0 && x < 10.0 && z > -33.0 && z < -20.0) return false;// Korytarz lotu skoczni #5 (z Kamiennego Kręgu)
      if (x > 2.0 && x < 18.0 && z > -36.0 && z < -18.0) return false; // Polana północna (lądowisko skoczni #5 i #6!)
      if (Math.abs(z - 2) < 5.5 && x > 6 && x < 40) return false;      // Oś mostu
      if (Math.abs(x + 8) < 3.6 && z > 4 && z < 26) return false;      // Ścieżka południowa
      return true;
    }

    _buildProceduralForest() {
      // Custom GLSL proceduralny materiał naturalnego listowia i igliwia (3D fBm kęp liści/igieł + organiczna sylwetka + wiatr!)
      const makeLeafMat = (baseHex, midHex, tipHex, speciesMode = 0.0) => {
        const u = {
          uTime: { value: 0 },
          uBaseCol: { value: new THREE.Color(baseHex) },
          uMidCol: { value: new THREE.Color(midHex) },
          uTipCol: { value: new THREE.Color(tipHex) },
          uMode: { value: speciesMode },
          uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() }
        };
        this.shaderUniforms.push(u);
        return new THREE.ShaderMaterial({
          uniforms: u,
          vertexShader: [
            'uniform float uTime;',
            'uniform float uMode;',
            'varying vec3 vNormalW;',
            'varying vec3 vWorldPos;',
            'varying vec3 vLocalPos;',
            'varying float vBump;',
            'void main() {',
            '  vLocalPos = position;',
            '  vec3 pos = position;',
            '  float w1 = sin(pos.x * 2.9 + pos.y * 2.4 + pos.z * 2.7);',
            '  float w2 = cos(pos.x * 5.7 - pos.y * 4.3 + pos.z * 5.1);',
            '  float bump = w1 * 0.55 + w2 * 0.45;',
            '  float dispAmp = (uMode < 0.5) ? 0.24 : 0.32;',
            '  pos += normal * (bump * dispAmp);',
            '  if (uMode < 0.5) {',
            '    pos.y -= length(pos.xz) * 0.14;',
            '  }',
            '  vBump = bump;',
            '  #ifdef USE_INSTANCING',
            '    vec4 wp0 = modelMatrix * instanceMatrix * vec4(pos, 1.0);',
            '    mat3 nMat = mat3(modelMatrix * instanceMatrix);',
            '  #else',
            '    vec4 wp0 = modelMatrix * vec4(pos, 1.0);',
            '    mat3 nMat = mat3(modelMatrix);',
            '  #endif',
            '  float sway = max(0.0, wp0.y - 2.0) * 0.030;',
            '  wp0.x += sin(uTime * 1.45 + wp0.x * 0.22 + wp0.z * 0.18) * sway;',
            '  wp0.z += cos(uTime * 1.15 + wp0.z * 0.25) * sway * 0.75;',
            '  wp0.y += sin(uTime * 3.8 + wp0.x * 1.9 + wp0.z * 1.7) * 0.035;',
            '  vWorldPos = wp0.xyz;',
            '  vNormalW = normalize(nMat * normal);',
            '  gl_Position = projectionMatrix * viewMatrix * wp0;',
            '}'
          ].join('\n'),
          fragmentShader: [
            'uniform float uTime;',
            'uniform vec3 uBaseCol;',
            'uniform vec3 uMidCol;',
            'uniform vec3 uTipCol;',
            'uniform float uMode;',
            'uniform vec3 uSunDir;',
            'varying vec3 vNormalW;',
            'varying vec3 vWorldPos;',
            'varying vec3 vLocalPos;',
            'varying float vBump;',
            '',
            'float hash31(vec3 p) {',
            '  p = fract(p * vec3(443.897, 441.423, 437.195));',
            '  p += dot(p, p.yzx + 19.19);',
            '  return fract((p.x + p.y) * p.z);',
            '}',
            'float noise3(vec3 p) {',
            '  vec3 i = floor(p);',
            '  vec3 f = fract(p);',
            '  f = f * f * (3.0 - 2.0 * f);',
            '  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));',
            '  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));',
            '  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));',
            '  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));',
            '  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));',
            '  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));',
            '  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));',
            '  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));',
            '  float nx00 = mix(n000, n100, f.x);',
            '  float nx10 = mix(n010, n110, f.x);',
            '  float nx01 = mix(n001, n101, f.x);',
            '  float nx11 = mix(n011, n111, f.x);',
            '  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);',
            '}',
            'void main() {',
            '  vec3 N = normalize(vNormalW);',
            '  vec3 L = normalize(uSunDir);',
            '  vec3 V = normalize(cameraPosition - vWorldPos);',
            '',
            '  vec3 tp = vWorldPos;',
            '  float detail = 0.0;',
            '  float micro = 0.0;',
            '  if (uMode < 0.5) {',
            '    vec3 p1 = vec3(tp.x * 2.2, tp.y * 3.4, tp.z * 2.2);',
            '    vec3 p2 = vec3(tp.x * 6.8, tp.y * 9.5, tp.z * 6.8);',
            '    detail = noise3(p1) * 0.62 + noise3(p2) * 0.38;',
            '    micro = noise3(tp * 16.0);',
            '  } else if (uMode < 1.5) {',
            '    float cl1 = noise3(tp * 1.9);',
            '    float cl2 = noise3(tp * 4.8 + vec3(3.1, 1.7, 2.3));',
            '    detail = cl1 * 0.55 + cl2 * 0.45;',
            '    micro = noise3(tp * 11.5);',
            '  } else {',
            '    float cl1 = noise3(tp * 2.6 + vec3(0.0, uTime * 0.15, 0.0));',
            '    float cl2 = noise3(tp * 7.2);',
            '    detail = cl1 * 0.50 + cl2 * 0.50;',
            '    micro = noise3(tp * 14.5);',
            '  }',
            '',
            '  float canopyAO = smoothstep(0.18, 0.84, detail * 0.78 + vBump * 0.22 + 0.15);',
            '  float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);',
            '  float sunlit = clamp(ndl * 0.72 + micro * 0.36, 0.0, 1.0);',
            '  float backLit = pow(clamp(dot(V, -L), 0.0, 1.0), 3.2) * (0.35 + 0.45 * micro);',
            '',
            '  vec3 col = mix(uBaseCol, uMidCol, canopyAO);',
            '  col = mix(col, uTipCol, smoothstep(0.42, 0.92, sunlit * canopyAO + (micro - 0.35) * 0.35));',
            '  col *= (0.44 + 0.74 * ndl) * (0.72 + 0.38 * canopyAO);',
            '  col += vec3(0.95, 0.76, 0.34) * backLit * 0.58;',
            '',
            '  float dist = length(cameraPosition - vWorldPos);',
            '  float fogF = 1.0 - exp(-pow(dist * 0.0068, 2.0));',
            '  col = mix(col, vec3(0.23, 0.21, 0.17), clamp(fogF, 0.0, 1.0));',
            '  gl_FragColor = vec4(col, 1.0);',
            '}'
          ].join('\n')
        });
      };

      const pineMat  = makeLeafMat('#0c2110', '#1e421c', '#456e2b', 0.0);
      const oakMat   = makeLeafMat('#162c11', '#2f541d', '#7b8f2a', 1.0);
      const birchMat = makeLeafMat('#254214', '#4d7823', '#cbb63a', 2.0);

      const pines = [], oaks = [], birches = [];
      const allTrees = [];
      // 1) Gęsta ściana prastarego boru wzdłuż obwodu mapy (±74..±79 m) — zamyka horyzont zielenią!
      for (let edge = -76; edge <= 76; edge += 6.2) {
        for (const [ex, ez] of [[edge, -77.5], [edge, 77.5], [-77.5, edge], [77.5, edge]]) {
          if (ez < -70 && ex > 12 && ex < 32) continue;
          if (ez > 70 && ex > 14 && ex < 30) continue;
          const jx = ex + (this._hash(ex, ez, 83) - 0.5) * 2.4;
          const jz = ez + (this._hash(ez, ex, 89) - 0.5) * 2.4;
          const sc = 1.05 + this._hash(ex, ez, 91) * 0.55;
          const tObj = { x: jx, y: 0, z: jz, sc, rot: this._hash(ex, ez, 97) * 6.28 };
          pines.push(tObj);
          allTrees.push(tObj);
        }
      }

      // 2) Ponad 240 dodatkowych drzew wewnątrz lasu (łącznie ~340 drzew: świerki, rozłożyste dęby i złote brzozy!)
      for (let i = 0; i < 1600; i++) {
        const x = (this._hash(i, 1, 71) - 0.5) * 148.0;
        const z = (this._hash(i, 2, 71) - 0.5) * 148.0;
        if (!this._isClearForTree(x, z)) continue;

        let tooClose = false;
        const outer = (Math.abs(x) > 50 || Math.abs(z) > 50);
        const minGap = outer ? 4.3 : 5.4;
        for (let j = 0; j < allTrees.length; j++) {
          if (Math.hypot(x - allTrees[j].x, z - allTrees[j].z) < minGap) { tooClose = true; break; }
        }
        if (tooClose) continue;

        const rType = this._hash(i, 3, 71);
        const sc = 0.80 + this._hash(i, 4, 71) * 0.68;
        const tObj = { x, y: 0, z, sc, rot: this._hash(i, 5, 71) * 6.28 };
        if (rType < 0.52) pines.push(tObj);
        else if (rType < 0.78) oaks.push(tObj);
        else birches.push(tObj);
        allTrees.push(tObj);
        if (allTrees.length >= 345) break;
      }

      // Kilka malowniczych sosen na tylnym skraju Skalnego Klifu (Y = 8.5, poza strefą skoczni #6!)
      for (const [px, pz, sc] of [[8.5, -66.5, 0.9], [36.5, -66.5, 1.0], [15.0, -69.0, 0.85], [31.0, -69.0, 0.95]]) {
        pines.push({ x: px, y: 8.5, z: pz, sc, rot: px });
      }

      const dummy = new THREE.Object3D();

      // A) INSTANCED ŚWIERKI / SOSNY (pnie + 4 piętra koron!)
      if (pines.length > 0) {
        const pTrunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 7.5, 7);
        const pTrunkIM = new THREE.InstancedMesh(pTrunkGeo, this.matBark, pines.length);
        pTrunkIM.castShadow = true; pTrunkIM.receiveShadow = true;

        const coneGeo = new THREE.ConeGeometry(2.75, 4.4, 9, 3);
        const pCrownIM = new THREE.InstancedMesh(coneGeo, pineMat, pines.length * 4);
        pCrownIM.castShadow = true;

        pines.forEach((tr, idx) => {
          dummy.position.set(tr.x, tr.y + 3.75 * tr.sc, tr.z);
          dummy.rotation.set(0, tr.rot, 0);
          dummy.scale.set(tr.sc, tr.sc, tr.sc);
          dummy.updateMatrix();
          pTrunkIM.setMatrixAt(idx, dummy.matrix);

          for (let tier = 0; tier < 4; tier++) {
            const tSc = tr.sc * (1.15 - tier * 0.22);
            dummy.position.set(tr.x, tr.y + (5.2 + tier * 2.45) * tr.sc, tr.z);
            dummy.rotation.set(0, tr.rot + tier * 0.7, 0);
            dummy.scale.set(tSc, tr.sc * (0.95 + tier * 0.08), tSc);
            dummy.updateMatrix();
            pCrownIM.setMatrixAt(idx * 4 + tier, dummy.matrix);
          }

          // Dokładny kolider cylindryczny pnia (strzały przelatują tuż przy korze — zero niewidzialnych rogów!)
          const rVis = 0.36 * tr.sc;
          const rBox = 0.31 * tr.sc;
          this.colliders.push({
            minX: tr.x - rBox, maxX: tr.x + rBox, minY: tr.y, maxY: tr.y + 6.8 * tr.sc,
            minZ: tr.z - rBox, maxZ: tr.z + rBox,
            isRamp: false, shape: 'cylinder', cx: tr.x, cz: tr.z, radius: rVis
          });
        });
        this.group.add(pTrunkIM, pCrownIM);
      }

      // B) INSTANCED ROZŁOŻYSTE DĘBY (grube sękate pnie + 4-kulkowe nieregularne korony!)
      if (oaks.length > 0) {
        const oTrunkGeo = new THREE.CylinderGeometry(0.42, 0.74, 6.4, 9);
        const oTrunkIM = new THREE.InstancedMesh(oTrunkGeo, this.matOakBark, oaks.length);
        oTrunkIM.castShadow = true; oTrunkIM.receiveShadow = true;

        const oFoliageGeo = new THREE.IcosahedronGeometry(2.85, 2);
        const oFoliageIM = new THREE.InstancedMesh(oFoliageGeo, oakMat, oaks.length * 4);
        oFoliageIM.castShadow = true;

        const offsets = [[0, 7.6, 0, 1.25], [-1.9, 6.4, 1.3, 0.88], [2.0, 6.6, -1.1, 0.92], [0.4, 6.3, 2.0, 0.84]];
        oaks.forEach((tr, idx) => {
          dummy.position.set(tr.x, tr.y + 3.2 * tr.sc, tr.z);
          dummy.rotation.set(0, tr.rot, 0);
          dummy.scale.set(tr.sc, tr.sc, tr.sc);
          dummy.updateMatrix();
          oTrunkIM.setMatrixAt(idx, dummy.matrix);

          offsets.forEach(([ox, oy, oz, os], k) => {
            const c = Math.cos(tr.rot), s = Math.sin(tr.rot);
            dummy.position.set(tr.x + (ox * c - oz * s) * tr.sc, tr.y + oy * tr.sc, tr.z + (ox * s + oz * c) * tr.sc);
            dummy.rotation.set(k * 0.4, tr.rot + k, 0);
            dummy.scale.set(tr.sc * os, tr.sc * os * 0.78, tr.sc * os);
            dummy.updateMatrix();
            oFoliageIM.setMatrixAt(idx * 4 + k, dummy.matrix);
          });

          const rVis = 0.58 * tr.sc;
          const rBox = 0.48 * tr.sc;
          this.colliders.push({
            minX: tr.x - rBox, maxX: tr.x + rBox, minY: tr.y, maxY: tr.y + 5.8 * tr.sc,
            minZ: tr.z - rBox, maxZ: tr.z + rBox,
            isRamp: false, shape: 'cylinder', cx: tr.x, cz: tr.z, radius: rVis
          });
        });
        this.group.add(oTrunkIM, oFoliageIM);
      }

      // C) INSTANCED ZŁOTE BRZOZY (biała kora z czarnymi oczkami + świetliste złoto-zielone korony!)
      if (birches.length > 0) {
        const bTrunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 8.2, 7);
        const bTrunkIM = new THREE.InstancedMesh(bTrunkGeo, this.matBirch, birches.length);
        bTrunkIM.castShadow = true;

        const bLeafGeo = new THREE.IcosahedronGeometry(2.1, 2);
        const bLeafIM = new THREE.InstancedMesh(bLeafGeo, birchMat, birches.length * 3);
        bLeafIM.castShadow = true;

        birches.forEach((tr, idx) => {
          dummy.position.set(tr.x, tr.y + 4.1 * tr.sc, tr.z);
          dummy.rotation.set(0, tr.rot, 0.04 * Math.sin(tr.rot));
          dummy.scale.set(tr.sc, tr.sc, tr.sc);
          dummy.updateMatrix();
          bTrunkIM.setMatrixAt(idx, dummy.matrix);

          const bOffs = [[0, 8.4, 0, 1.05], [-1.1, 6.8, 0.8, 0.78], [1.0, 7.1, -0.7, 0.80]];
          bOffs.forEach(([ox, oy, oz, os], k) => {
            dummy.position.set(tr.x + ox * tr.sc, tr.y + oy * tr.sc, tr.z + oz * tr.sc);
            dummy.rotation.set(0, tr.rot + k, 0);
            dummy.scale.set(tr.sc * os, tr.sc * os * 0.92, tr.sc * os);
            dummy.updateMatrix();
            bLeafIM.setMatrixAt(idx * 3 + k, dummy.matrix);
          });

          const rVis = 0.24 * tr.sc;
          const rBox = 0.21 * tr.sc;
          this.colliders.push({
            minX: tr.x - rBox, maxX: tr.x + rBox, minY: tr.y, maxY: tr.y + 6.8 * tr.sc,
            minZ: tr.z - rBox, maxZ: tr.z + rBox,
            isRamp: false, shape: 'cylinder', cx: tr.x, cz: tr.z, radius: rVis
          });
        });
        this.group.add(bTrunkIM, bLeafIM);
      }

      // D) OMSZAŁE GŁAZY NARZUTOWE Z DOKŁADNĄ KOLIZJĄ ELIPSOIDALNĄ (POCISKI PRZELATUJĄ TUŻ NAD SKAŁĄ!)
      const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
      for (let i = 0; i < 36; i++) {
        const rx = (this._hash(i, 1, 93) - 0.5) * 136.0;
        const rz = (this._hash(i, 2, 93) - 0.5) * 136.0;
        if (!this._isClearForTree(rx, rz)) continue;
        // Nie nakładaj głazów na pnie drzew
        let nearTree = false;
        for (let j = 0; j < allTrees.length; j++) {
          if (Math.hypot(rx - allTrees[j].x, rz - allTrees[j].z) < 3.4) { nearTree = true; break; }
        }
        if (nearTree) continue;
        const rad = 1.15 + this._hash(i, 3, 93) * 1.65;
        const ry = rad * 0.38;
        const erx = rad * 1.12, ery = rad * 0.72, erz = rad * 0.92;
        const rock = new THREE.Mesh(rockGeo, this.matMossStone);
        rock.position.set(rx, ry, rz);
        rock.scale.set(erx * 1.04, ery * 1.04, erz * 1.04);
        rock.rotation.set(0, this._hash(i, 5, 93) * 6.28, 0);
        rock.castShadow = true; rock.receiveShadow = true;
        this.group.add(rock);
        this.colliders.push({
          minX: rx - erx * 0.76, maxX: rx + erx * 0.76, minY: 0, maxY: ry + ery * 0.82,
          minZ: rz - erz * 0.76, maxZ: rz + erz * 0.76,
          isRamp: false, shape: 'ellipsoid', cx: rx, cy: ry, cz: rz, rx: erx, ry: ery, rz: erz
        });
      }
    }

    // =========================================================
    // 6. GPU SHADER: 12 000 INTERAKTYWNYCH ŹDŹBEŁ TRAWY (1 DRAW CALL!) + PAPROCIE!
    // =========================================================
    _buildGpuGrassAndFerns() {
      const isMobileGpu = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const COUNT = isMobileGpu ? 4500 : 12000;

      // Zakrzywione 3-segmentowe źdźbło trawy (7 wierzchołków, zwężające się w ostry czubek!)
      const basePos = new Float32Array([
        -0.06, 0.00, 0.00,   0.06, 0.00, 0.00,
        -0.048,0.28, 0.02,   0.048,0.28, 0.02,
        -0.026,0.58, 0.08,   0.026,0.58, 0.08,
         0.00, 0.88, 0.18
      ]);
      const baseHeight = new Float32Array([0.0, 0.0, 0.32, 0.32, 0.66, 0.66, 1.0]);
      const baseIdx = [0,1,2, 1,3,2, 2,3,4, 3,5,4, 4,5,6];

      const instGeo = new THREE.InstancedBufferGeometry();
      instGeo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
      instGeo.setAttribute('aFrac', new THREE.BufferAttribute(baseHeight, 1));
      instGeo.setIndex(baseIdx);

      const offsets = new Float32Array(COUNT * 3);
      const params  = new Float32Array(COUNT * 3); // x: rotY, y: scaleY, z: colorSeed
      let placed = 0;

      for (let attempt = 0; attempt < COUNT * 3 && placed < COUNT; attempt++) {
        const x = (this._hash(attempt, 1, 131) - 0.5) * 144.0;
        const z = (this._hash(attempt, 2, 131) - 0.5) * 144.0;
        // Pomiń wnętrze chatki, koryto rzeki, jeziorko, rozlewisko i klif!
        if (x > -18.5 && x < 6.5 && z > -14.5 && z < 4.5) continue;
        if (x > 15.5 && x < 28.5 && z > -54 && z < 78) continue;
        if (x > 7.5 && x < 36.5 && z > -57 && z < -33.5) continue;
        if (x > 9.5 && x < 34.5 && z > 21.5 && z < 38.5) continue;
        if (x > 3 && x < 41 && z < -54) continue;

        offsets[placed * 3]     = x;
        offsets[placed * 3 + 1] = 0.0;
        offsets[placed * 3 + 2] = z;

        params[placed * 3]     = this._hash(attempt, 3, 131) * Math.PI * 2;
        params[placed * 3 + 1] = 0.58 + this._hash(attempt, 4, 131) * 0.92;
        params[placed * 3 + 2] = this._hash(attempt, 5, 131);
        placed++;
      }

      instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
      instGeo.setAttribute('aParam',  new THREE.InstancedBufferAttribute(params, 3));
      instGeo.instanceCount = placed;

      const grassUniforms = {
        uTime: { value: 0 },
        uPlayerPos: this.playerUniform,
        uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() }
      };
      this.shaderUniforms.push(grassUniforms);

      const grassMat = new THREE.ShaderMaterial({
        uniforms: grassUniforms,
        side: THREE.DoubleSide,
        vertexShader: [
          'attribute float aFrac;',
          'attribute vec3 aOffset;',
          'attribute vec3 aParam;',
          'uniform float uTime;',
          'uniform vec3 uPlayerPos;',
          'varying float vFrac;',
          'varying float vSeed;',
          'varying float vWindGlow;',
          'varying vec3 vWorldPos;',
          '',
          'void main() {',
          '  vFrac = aFrac;',
          '  vSeed = aParam.z;',
          '  float ang = aParam.x;',
          '  float cs = cos(ang), sn = sin(ang);',
          '  vec3 p = position;',
          '  p.y *= aParam.y;',
          '  vec3 rotP = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs);',
          '  vec3 wp = aOffset + rotP;',
          '',
          '  // Fale wiatru przebiegające przez leśną polanę!',
          '  float windWave = sin(uTime * 2.1 + aOffset.x * 0.14 + aOffset.z * 0.11)',
          '                 + 0.45 * cos(uTime * 3.4 + aOffset.x * 0.32 - aOffset.z * 0.24);',
          '  float bend = aFrac * aFrac;',
          '  wp.x += windWave * 0.24 * bend;',
          '  wp.z += windWave * 0.14 * bend;',
          '  vWindGlow = clamp(windWave * 0.35 + 0.5, 0.0, 1.0);',
          '',
          '  // INTERAKTYWNE UGINANIE SIĘ TRAWY POD STOPAMI GRACZA!',
          '  vec2 toBlade = aOffset.xz - uPlayerPos.xz;',
          '  float pDist = length(toBlade);',
          '  if (pDist < 2.2 && abs(uPlayerPos.y - aOffset.y) < 1.9) {',
          '    float push = (1.0 - pDist / 2.2) * bend;',
          '    vec2 dir = pDist > 0.01 ? (toBlade / pDist) : vec2(1.0, 0.0);',
          '    wp.xz += dir * push * 0.72;',
          '    wp.y -= push * 0.34;',
          '  }',
          '  vWorldPos = wp;',
          '  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying float vFrac;',
          'varying float vSeed;',
          'varying float vWindGlow;',
          'varying vec3 vWorldPos;',
          '',
          'void main() {',
          '  vec3 rootCol = vec3(0.08, 0.19, 0.05);',
          '  vec3 midCol  = mix(vec3(0.20, 0.42, 0.10), vec3(0.32, 0.48, 0.12), vSeed);',
          '  vec3 tipCol  = mix(vec3(0.54, 0.68, 0.18), vec3(0.84, 0.72, 0.24), vSeed * 0.8 + vWindGlow * 0.25);',
          '  vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.55, vFrac));',
          '  col = mix(col, tipCol, smoothstep(0.45, 1.0, vFrac));',
          '  // Podświetlenie wierzchołków wiatrem i mgła Złotej Godziny',
          '  col *= (0.85 + 0.26 * vWindGlow);',
          '  float dist = length(cameraPosition - vWorldPos);',
          '  float fogF = 1.0 - exp(-pow(dist * 0.0068, 2.0));',
          '  col = mix(col, vec3(0.23, 0.21, 0.17), clamp(fogF, 0.0, 1.0));',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n')
      });

      const grassMesh = new THREE.Mesh(instGeo, grassMat);
      grassMesh.frustumCulled = false;
      this.group.add(grassMesh);

      // B) KĘPY PAPROCI LEŚNYCH (InstancedMesh — 360 bujnych kęp przy brzegach rzeki, skałach i chatce!)
      const fernLeafGeo = new THREE.ConeGeometry(0.32, 1.35, 4);
      fernLeafGeo.rotateX(Math.PI * 0.36);
      fernLeafGeo.translate(0, 0.22, 0.48);
      const fernMat = new THREE.MeshStandardMaterial({ color: 0x2f6820, roughness: 0.76, metalness: 0.05 });
      const fernPts = [];
      for (let i = 0; i < 420; i++) {
        const fx = (this._hash(i, 1, 151) - 0.5) * 138.0;
        const fz = (this._hash(i, 2, 151) - 0.5) * 138.0;
        if (!this._isClearForTree(fx, fz)) continue;
        fernPts.push({ x: fx, z: fz, sc: 0.65 + this._hash(i, 3, 151) * 0.7 });
        if (fernPts.length >= 160) break;
      }
      const fernIM = new THREE.InstancedMesh(fernLeafGeo, fernMat, fernPts.length * 5);
      const dummy = new THREE.Object3D();
      fernPts.forEach((fp, idx) => {
        for (let k = 0; k < 5; k++) {
          dummy.position.set(fp.x, 0.02, fp.z);
          dummy.rotation.set(0, (k / 5) * Math.PI * 2 + fp.x, 0);
          dummy.scale.set(fp.sc, fp.sc * 0.85, fp.sc);
          dummy.updateMatrix();
          fernIM.setMatrixAt(idx * 5 + k, dummy.matrix);
        }
      });
      this.group.add(fernIM);
    }

    // =========================================================
    // 7. CUSTOM GLSL VOLUMETRIC GOD RAYS (PROMIENIE SŁOŃCA PRZEZ KORONY DRZEW!)
    // =========================================================
    _buildVolumetricGodRays() {
      const rayUniforms = { uTime: { value: 0 } };
      this.shaderUniforms.push(rayUniforms);

      const rayMat = new THREE.ShaderMaterial({
        uniforms: rayUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: [
          'varying vec2 vUv;',
          'varying vec3 vNormalW;',
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vUv = uv;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWorldPos = wp.xyz;',
          '  vNormalW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'varying vec3 vNormalW;',
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vec3 V = normalize(cameraPosition - vWorldPos);',
          '  float edgeSoft = pow(abs(dot(normalize(vNormalW), V)), 1.65);',
          '  float vertFade = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.65, vUv.y);',
          '  float shimmer = 0.72 + 0.28 * sin(vUv.x * 14.0 + uTime * 0.55 + vWorldPos.x * 0.1);',
          '  float distFade = smoothstep(3.0, 14.0, length(cameraPosition - vWorldPos));',
          '  vec3 col = vec3(1.0, 0.84, 0.48);',
          '  float alpha = edgeSoft * vertFade * shimmer * distFade * 0.115;',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n')
      });

      const rayGeo = new THREE.CylinderGeometry(1.4, 4.6, 28.0, 10, 1, true);
      const raySpots = [
        [ 10.0, 11.0,  -4.0], [-22.0, 11.5, -24.0], [ 22.0, 11.5,  -8.0],
        [ 38.0, 12.0,  14.0], [-14.0, 11.0,  26.0], [ 22.0, 12.5, -42.0],
        [-40.0, 12.0,  -2.0], [ 42.0, 12.0, -28.0]
      ];
      for (const [rx, ry, rz] of raySpots) {
        const cone = new THREE.Mesh(rayGeo, rayMat);
        cone.position.set(rx, ry, rz);
        // Pochylenie dokładnie wzdłuż wektora słońca Złotej Godziny!
        cone.rotation.z = 0.34;
        cone.rotation.x = -0.26;
        this.group.add(cone);
      }
    }

    // =========================================================
    // 8. GPU FIREFLIES (PULSUJĄCE ZŁOTE ŚWIETLIKI LEŚNE NA SHADERZE!)
    // =========================================================
    _buildGpuFireflies() {
      const count = 260;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const scales = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        positions[i * 3]     = (this._hash(i, 1, 211) - 0.5) * 135.0;
        positions[i * 3 + 1] = 0.6 + this._hash(i, 2, 211) * 7.5;
        positions[i * 3 + 2] = (this._hash(i, 3, 211) - 0.5) * 135.0;
        phases[i] = this._hash(i, 4, 211) * 6.2831;
        scales[i] = 16.0 + this._hash(i, 5, 211) * 20.0;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

      const ffUniforms = { uTime: { value: 0 } };
      this.shaderUniforms.push(ffUniforms);

      const ffMat = new THREE.ShaderMaterial({
        uniforms: ffUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader: [
          'attribute float aPhase;',
          'attribute float aScale;',
          'uniform float uTime;',
          'varying float vPulse;',
          'void main() {',
          '  vec3 p = position;',
          '  p.x += sin(uTime * 0.85 + aPhase) * 1.45;',
          '  p.y += sin(uTime * 1.35 + aPhase * 1.7) * 0.65;',
          '  p.z += cos(uTime * 0.75 + aPhase * 1.3) * 1.45;',
          '  vPulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.6 + aPhase * 3.0), 2.0);',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_PointSize = clamp(aScale * (12.0 / max(2.0, -mv.z)), 2.5, 24.0);',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying float vPulse;',
          'void main() {',
          '  float d = length(gl_PointCoord - vec2(0.5));',
          '  float glow = smoothstep(0.5, 0.04, d);',
          '  vec3 col = mix(vec3(0.65, 1.0, 0.25), vec3(1.0, 0.96, 0.65), glow);',
          '  gl_FragColor = vec4(col * 1.4, glow * vPulse);',
          '}'
        ].join('\n')
      });

      const pts = new THREE.Points(geo, ffMat);
      pts.frustumCulled = false;
      this.group.add(pts);
    }

    _addGlowingMushroomCluster(x, y, z) {
      for (let i = 0; i < 3; i++) {
        const sc = 0.7 + i * 0.25;
        const ox = (i - 1) * 0.28;
        const oz = (i % 2) * 0.22;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * sc, 0.07 * sc, 0.32 * sc, 6), this.matBirch);
        stem.position.set(x + ox, y + 0.16 * sc, z + oz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.20 * sc, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), this.matGlowShroom);
        cap.position.set(x + ox, y + 0.30 * sc, z + oz);
        this.group.add(stem, cap);
      }
    }

    // =========================================================
    // ZBIJALNE OKNA CHATKI I LATARNIE NAFTOWE
    // =========================================================
    _addBreakableGlass(x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.matGlass);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      const col = {
        minX: x - Math.max(0.18, w / 2), maxX: x + Math.max(0.18, w / 2),
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - Math.max(0.18, d / 2), maxZ: z + Math.max(0.18, d / 2),
        isRamp: false, noShotBlock: true
      };
      this.colliders.push(col);
      this.destructibles.push({
        kind: 'glass', alive: true, hp: 18,
        pos: new THREE.Vector3(x, y, z),
        radius: Math.max(0.35, Math.min(w, h, d) * 0.65),
        hitBox: {
          minX: x - Math.max(0.22, w / 2), maxX: x + Math.max(0.22, w / 2),
          minY: y - h / 2, maxY: y + h / 2,
          minZ: z - Math.max(0.22, d / 2), maxZ: z + Math.max(0.22, d / 2)
        },
        mesh, collider: col
      });
    }

    _addBreakableLantern(x, y, z, colorHex, intensity, distance) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), this.matIron); cap.position.set(x, y + 0.18, z);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 8), new THREE.MeshBasicMaterial({ color: colorHex }));
      bulb.position.set(x, y, z);
      this.group.add(cap, bulb);
      const light = new THREE.PointLight(colorHex, intensity, distance);
      light.position.set(x, y - 0.15, z);
      this.group.add(light);
      this.destructibles.push({
        kind: 'lamp', alive: true, hp: 10,
        pos: new THREE.Vector3(x, y, z), radius: 0.24,
        hitBox: { minX: x - 0.22, maxX: x + 0.22, minY: y - 0.22, maxY: y + 0.26, minZ: z - 0.22, maxZ: z + 0.22 },
        light, bulbMesh: bulb, baseIntensity: intensity
      });
    }

    damageDestructible(item, damage, particles, audio) {
      if (!item || !item.alive) return false;
      item.hp -= damage;
      if (item.hp > 0) {
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xc8f2ff, 6, 5.0);
        return false;
      }
      item.alive = false;
      if (item.kind === 'lamp') {
        if (item.light) { item.light.intensity = 0; item.light.userData.baseIntensity = 0; }
        if (item.bulbMesh) item.bulbMesh.material = this.matDarkBroken;
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xffd27a, 16, 8.0);
        if (audio && audio.playGlassBreak) audio.playGlassBreak(item.pos);
        return true;
      }
      if (item.kind === 'glass') {
        if (item.mesh) item.mesh.visible = false;
        if (item.collider) {
          const idx = this.colliders.indexOf(item.collider);
          if (idx >= 0) this.colliders.splice(idx, 1);
        }
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xd4f6ff, 22, 8.0);
        if (audio && audio.playGlassBreak) audio.playGlassBreak(item.pos);
        return true;
      }
      return false;
    }

    // =========================================================
    // POMOCNIKI GEOMETRII, RAMP, SKOCZNI, PORTALI I BONUSÓW
    // =========================================================
    _addVisualBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (mat && mat.map && tileMeters > 0) this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z); mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    }

    _addBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (mat && mat.map && tileMeters > 0) this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2, isRamp: false
      });
      return mesh;
    }

    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0); shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h); shape.closePath();
        const wg = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        wg.rotateY(-Math.PI / 2);
        const wMesh = new THREE.Mesh(wg, mat);
        wMesh.position.set(centerX + width / 2, yLow, centerZ); wMesh.receiveShadow = true;
        this.group.add(wMesh);
      }
      const angle = Math.atan2(h, length), hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.28 : 0.18;
      const deckGeo = new THREE.BoxGeometry(width + 0.04, deckH, hyp);
      this._applyBoxUV(deckGeo, width + 0.04, deckH, hyp, mat, 3.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.12 : 0.05), centerZ);
      deck.rotation.x = dir > 0 ? -angle : angle; deck.castShadow = true; deck.receiveShadow = true;
      this.group.add(deck);
      this.colliders.push({
        minX: centerX - width / 2, maxX: centerX + width / 2, minY: yLow, maxY: yHigh,
        minZ: centerZ - length / 2, maxZ: centerZ + length / 2, isRamp: true, openUnderneath, rampAxis: 'z', rampDir: dir
      });
    }

    _addRampX(centerX, yLow, yHigh, centerZ, length, width, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0); shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h); shape.closePath();
        const wg = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        const wMesh = new THREE.Mesh(wg, mat);
        wMesh.position.set(centerX, yLow, centerZ - width / 2); wMesh.receiveShadow = true;
        this.group.add(wMesh);
      }
      const angle = Math.atan2(h, length), hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.28 : 0.18;
      const deckGeo = new THREE.BoxGeometry(hyp, deckH, width + 0.04);
      this._applyBoxUV(deckGeo, hyp, deckH, width + 0.04, mat, 3.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.12 : 0.05), centerZ);
      deck.rotation.z = dir > 0 ? angle : -angle; deck.castShadow = true; deck.receiveShadow = true;
      this.group.add(deck);
      this.colliders.push({
        minX: centerX - length / 2, maxX: centerX + length / 2, minY: yLow, maxY: yHigh,
        minZ: centerZ - width / 2, maxZ: centerZ + width / 2, isRamp: true, openUnderneath, rampAxis: 'x', rampDir: dir
      });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#38d4ff', arrowHex = '#99ecff') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);
      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);
      // Omszały pień jako naturalna podstawa leśnej skoczni!
      padGroup.add(new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.62, 0.22, 10),
        this.matBark
      ));
      const discGeo = new THREE.CircleGeometry(1.28, 20);
      discGeo.rotateX(-Math.PI / 2); discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.12; padGroup.add(disc);
      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4); tipGeo.rotateX(Math.PI / 2);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshBasicMaterial({ color: arrowHex }));
        tip.position.set(0, 0.26, 1.25); padGroup.add(tip);
        padGroup.rotation.y = Math.atan2(boostX, boostZ);
      }
      this.group.add(padGroup);
      this.jumpPads.push({ x, y, z, radius: 1.55, boostY, boostX, boostZ });
    }

    _addTeleporter(x, y, z, dest, colorHex = 0x44f0ff) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.65, 0.28, 10, 24),
        this.matMossStone
      );
      gate.position.set(x, y + 1.75, z);
      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.48, 22),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.80 })
      );
      portal.position.set(x, y + 1.75, z);
      const light = new THREE.PointLight(colorHex, 2.2, 20);
      light.position.set(x, y + 1.9, z);
      this.group.add(gate, portal, light);
      for (const sx of [-1.62, 1.62]) {
        this.colliders.push({
          minX: x + sx - 0.28, maxX: x + sx + 0.28, minY: y, maxY: y + 3.2,
          minZ: z - 0.28, maxZ: z + 0.28,
          isRamp: false, shape: 'cylinder', cx: x + sx, cz: z, radius: 0.30
        });
      }
      this.teleporters.push({ x, y, z, radius: 1.65, dest, portal });
    }

    _addBarrel(x, y, z) {
      const tex = this.tex.getBarrelTexture();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.5, 14),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
      );
      mesh.position.set(x, y + 0.75, z); mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
      this.barrels.push({ mesh, pos: new THREE.Vector3(x, y + 0.75, z), hp: 30, alive: true, respawnTimer: 0 });
    }

    _findPickupFloorY(pos) {
      let bestY = -Infinity;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (c.isRamp) continue;
        if (pos.x >= c.minX && pos.x <= c.maxX && pos.z >= c.minZ && pos.z <= c.maxZ) {
          if (c.maxY <= pos.y + 0.05 && c.maxY > bestY) bestY = c.maxY;
        }
      }
      return bestY > -Infinity ? (bestY + 0.05) : (pos.y - 0.75);
    }

    _addPickup(type, value, pos) {
      const floorY = this._findPickupFloorY(pos);
      if (this.tex.createPickupVisual) {
        const vis = this.tex.createPickupVisual(type, value, pos, floorY);
        this.group.add(vis.mesh, vis.padRing);
        this.pickups.push({
          mesh: vis.mesh, padRing: vis.padRing, padMat: vis.padMat,
          labelSprite: vis.labelSprite, spinParts: vis.spinParts,
          type, value, pos: pos.clone(), active: true, timer: 0
        });
      } else {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), new THREE.MeshBasicMaterial({ color: 0x38d46a }));
        mesh.position.copy(pos); this.group.add(mesh);
        this.pickups.push({ mesh, type, value, pos: pos.clone(), active: true, timer: 0 });
      }
    }

    drawMinimap(ctx, w) {
      const half = this.mapSize / 2;
      const scale = w / this.mapSize;
      ctx.fillStyle = '#192914'; ctx.fillRect(0, 0, w, w);

      // Polana
      ctx.fillStyle = '#2d4720';
      ctx.fillRect((half - 78) * scale, (half - 78) * scale, 156 * scale, 156 * scale);

      // Rzeka i jeziorko pod wodospadem
      ctx.fillStyle = '#227285';
      ctx.fillRect((half + 16) * scale, (half - 52) * scale, 12 * scale, 130 * scale);
      ctx.fillRect((half +  8) * scale, (half - 56) * scale, 28 * scale,  22 * scale);
      ctx.fillRect((half + 10) * scale, (half + 22) * scale, 24 * scale,  16 * scale);

      // Skalny Klif N
      ctx.fillStyle = '#5f6366';
      ctx.fillRect((half + 4) * scale, (half - 72) * scale, 36 * scale, 17 * scale);

      // Drewniana chatka i most
      ctx.fillStyle = '#8b572a';
      ctx.fillRect((half - 18) * scale, (half - 14) * scale, 24 * scale, 18 * scale);
      ctx.fillStyle = '#a87442';
      ctx.fillRect((half + 14) * scale, (half -  0.3) * scale, 16 * scale, 4.6 * scale);

      // Ambona Leśniczego SE + Kamienny Krąg NW
      ctx.fillStyle = '#9c6c3b';
      ctx.fillRect((half + 44) * scale, (half + 32) * scale, 8 * scale, 8 * scale);
      ctx.strokeStyle = '#5ceeff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc((half - 28) * scale, (half - 38) * scale, 7 * scale, 0, Math.PI * 2); ctx.stroke();
    }

    update(dt, time, camPos = null) {
      // Aktualizacja pozycji gracza w shaderze trawy i fal wody (interaktywne uginanie trawy i kręgi na wodzie!)
      if (camPos) {
        this.playerUniform.value.set(camPos.x, camPos.y - 1.55, camPos.z);
      }

      // Aktualizacja czasu uTime dla wszystkich 6 systemów custom GLSL!
      for (let i = 0; i < this.shaderUniforms.length; i++) {
        this.shaderUniforms[i].uTime.value = time;
      }

      // Pulsujące ciepłe światło kominka i ogniska
      for (const fl of this.flickerLights) {
        fl.light.intensity = fl.base * (0.86 + Math.sin(time * 9.5 + fl.phase) * 0.10 + Math.cos(time * 16.0 + fl.phase) * 0.06);
      }

      // Unoszący się dym z komina drewnianej chatki
      for (const sm of this.smokePlumes) {
        const cyc = (time * 0.22 + sm.offset) % 1.0;
        sm.mesh.position.set(
          sm.origin.x + cyc * 2.8 + Math.sin(time * 1.4 + sm.offset * 8) * 0.45,
          sm.origin.y + cyc * sm.maxH,
          sm.origin.z + cyc * 1.6 + Math.cos(time * 1.1 + sm.offset * 8) * 0.45
        );
        sm.mesh.scale.setScalar(0.65 + cyc * 1.65);
      }

      // Mgiełka u podnóża wodospadu
      for (const mp of this.mistPuffs) {
        mp.mesh.position.y = 0.25 + Math.sin(time * 1.8 + mp.phase) * 0.45;
        mp.mesh.scale.setScalar(0.95 + Math.sin(time * 2.2 + mp.phase) * 0.22);
      }

      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.4;
      }

      if (this.tex.updatePickups) {
        this.tex.updatePickups(this.pickups, dt, time, camPos);
      }

      for (const b of this.barrels) {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) { b.alive = true; b.hp = 30; b.mesh.visible = true; }
        }
      }
    }
  }

  Quake.MapLas = MapLas;
})();
