(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja / aktualizacja opisu powiększonej areny Stacja Metra '96
  if (Quake.CONFIG && Quake.CONFIG.MAPS) {
    Quake.CONFIG.MAPS.metro = {
      id: 'metro',
      name: "Stacja Metra '96 (Mega)",
      description: "Powiększona podziemna stacja metra z lat 90.: szeroki peron wyspowy, dwa 4-wagonowe pociągi (wnętrza i dachy), pasaże handlowe z kioskami RUCH, barem, sklepem VHS, apteką, kantorem i salonem gier, tablice odjazdów, citylighty, kładki, zbijalne świetlówki oraz mroczne tunele techniczne pod latarkę [F].",
      skyType: 'metro',
      fogColor: 0x0a0f18,
      fogDensity: 0.0115,
      mapSize: 172,
      voidY: -14,
      minimapLabel: "STACJA METRA '96"
    };
  }

  class MapMetro {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'metro';
      this.mapSize = 172;
      this.voidY = -14;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.destructibles = []; // Zbijalne świetlówki hali, pasażu i tuneli
      this.flickerLights = [];
      this.thirdRailSparks = [];
      this.ledBlinkers = [];   // Migające sygnalizatory SBL, diody na tablicach i automatach
      this._texCache = new Map();

      // 20 zróżnicowanych punktów spawnu (peron, pasaże, sklepy, antresole, galerie, tunele)
      this.spawnPoints = [
        new THREE.Vector3(  0.0, 0.1, -30.0),
        new THREE.Vector3(  0.0, 0.1,  30.0),
        new THREE.Vector3( -5.0, 0.1, -12.0),
        new THREE.Vector3(  5.0, 0.1,  12.0),
        new THREE.Vector3(-23.0, 0.1, -40.0),
        new THREE.Vector3( 23.0, 0.1,  40.0),
        new THREE.Vector3(-23.0, 0.1,  36.0),
        new THREE.Vector3( 23.0, 0.1, -36.0),
        new THREE.Vector3(-22.0, 0.1,   0.0),
        new THREE.Vector3( 22.0, 0.1,   0.0),
        new THREE.Vector3(-51.0, 0.1, -32.0),
        new THREE.Vector3( 51.0, 0.1,  32.0),
        new THREE.Vector3(-51.0, 0.1,  28.0),
        new THREE.Vector3( 51.0, 0.1, -28.0),
        new THREE.Vector3(  0.0, 5.5, -63.0),
        new THREE.Vector3(  0.0, 5.5,  63.0),
        new THREE.Vector3(-31.0, 5.5,  24.0),
        new THREE.Vector3( 31.0, 5.5, -24.0),
        new THREE.Vector3(  0.0, 5.5, -28.0),
        new THREE.Vector3(  0.0, 5.5,  28.0)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    _hash(x, y, seed = 1) {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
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

    _cachedTex(key, builderFn) {
      if (this._texCache.has(key)) return this._texCache.get(key);
      const tex = builderFn();
      this._texCache.set(key, tex);
      return tex;
    }

    // =========================================================
    // PROCEDURALNE TEKSTURY KLIMATU METRA '96 (KAFELKI, WITRYNY, PLAKATY, TABLICE LED)
    // =========================================================
    _createMetroTileTexture(baseHex = '#7c828a', groutHex = '#383d44', accentStripe = false) {
      return this._cachedTex(`tile_${baseHex}_${groutHex}_${accentStripe}`, () => {
        const size = 256;
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = baseHex; ctx.fillRect(0, 0, size, size);

        ctx.strokeStyle = groutHex; ctx.lineWidth = 3;
        for (let g = 0; g <= size; g += 32) {
          ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
        }
        for (let i = 0; i < 950; i++) {
          const px = this._hash(i, 1, 13) * size;
          const py = this._hash(i, 2, 13) * size;
          ctx.fillStyle = this._hash(i, 3, 13) > 0.5 ? 'rgba(15,18,22,0.14)' : 'rgba(240,245,250,0.09)';
          ctx.fillRect(px, py, 2, 2);
        }
        if (accentStripe) {
          ctx.fillStyle = '#e6b822';
          ctx.fillRect(0, size - 28, size, 16);
          ctx.fillStyle = '#1b3554';
          ctx.fillRect(0, size - 12, size, 12);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4; tex.needsUpdate = true;
        return tex;
      });
    }

    _createCheckerTileTexture(colA = '#d6d4cc', colB = '#2b3038') {
      return this._cachedTex(`checker_${colA}_${colB}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        const step = 32;
        for (let y = 0; y < 128; y += step) {
          for (let x = 0; x < 128; x += step) {
            ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? colA : colB;
            ctx.fillRect(x, y, step, step);
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createSubwayLiveryTexture() {
      return this._cachedTex('subway_livery', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#cfd6dc'; ctx.fillRect(0, 0, 256, 118);
        ctx.fillStyle = '#e0a924'; ctx.fillRect(0, 118, 256, 22);
        ctx.fillStyle = '#1f4e82'; ctx.fillRect(0, 140, 256, 116);
        for (let y = 152; y < 252; y += 14) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, y, 256, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, y + 3, 256, 2);
        }
        const g = ctx.createLinearGradient(0, 200, 0, 256);
        g.addColorStop(0, 'rgba(18, 16, 14, 0)');
        g.addColorStop(1, 'rgba(18, 16, 14, 0.65)');
        ctx.fillStyle = g; ctx.fillRect(0, 200, 256, 56);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Witryna kiosku RUCH z kolorowymi gazetami i czasopismami z 1996 r.
    _createNewsstandDisplayTexture() {
      return this._cachedTex('newsstand_disp', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#19222d'; ctx.fillRect(0, 0, 256, 128);
        const magCols = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#c77dff', '#f1faee', '#ff6b6b'];
        for (let row = 0; row < 3; row++) {
          ctx.fillStyle = '#33404f';
          ctx.fillRect(6, 36 + row * 38, 244, 4);
          for (let col = 0; col < 8; col++) {
            const mx = 10 + col * 30;
            const my = 8 + row * 38;
            ctx.fillStyle = magCols[(row * 5 + col) % magCols.length];
            ctx.fillRect(mx, my, 24, 30);
            ctx.fillStyle = 'rgba(12,16,22,0.75)';
            ctx.fillRect(mx + 2, my + 3, 20, 6);
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.fillRect(mx + 3, my + 13, 18, 12);
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Półki z kasetami VHS / grami / lekami (kolorowe grzbiety)
    _createShopShelfTexture(theme = 'vhs') {
      return this._cachedTex(`shelf_${theme}`, () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = theme === 'pharmacy' ? '#d8e8e6' : '#181a24';
        ctx.fillRect(0, 0, 256, 256);

        const palette = theme === 'pharmacy'
          ? ['#ffffff', '#44d499', '#38a6ff', '#f7d154', '#e85d75', '#d0f0ec']
          : (theme === 'bakery'
            ? ['#d98b32', '#c46c22', '#e8b058', '#8f4b18', '#f2d085', '#a6531c']
            : ['#e63946', '#4cc9f0', '#f72585', '#ffd166', '#7209b7', '#06d6a0', '#ff9f1c']);

        for (let row = 0; row < 5; row++) {
          const sy = 14 + row * 48;
          ctx.fillStyle = theme === 'pharmacy' ? '#8ea8a5' : '#2e3444';
          ctx.fillRect(0, sy + 36, 256, 8);
          let x = 8;
          let idx = row * 11;
          while (x < 242) {
            const w = theme === 'bakery' ? (22 + (idx % 3) * 8) : (10 + (idx % 3) * 5);
            const h = theme === 'bakery' ? 18 : (26 + (idx % 2) * 6);
            ctx.fillStyle = palette[idx % palette.length];
            ctx.fillRect(x, sy + 36 - h, w - 2, h);
            if (theme !== 'bakery') {
              ctx.fillStyle = 'rgba(0,0,0,0.28)';
              ctx.fillRect(x + 1, sy + 36 - h + 4, w - 4, 4);
            }
            x += w;
            idx++;
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Tablica elektroniczna odjazdów LED nad peronem
    _createDepartureBoardTexture(destLine, mins1, mins2) {
      return this._cachedTex(`dep_${destLine}_${mins1}_${mins2}`, () => {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0c1018'; ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#38465a'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 506, 122);

        // Pasek górny
        ctx.fillStyle = '#182b44'; ctx.fillRect(8, 8, 496, 30);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`LINIA M1  |  KIERUNEK: ${destLine}`, 18, 29);
        ctx.fillStyle = '#ffd238'; ctx.textAlign = 'right';
        ctx.fillText('21:37', 494, 29);

        // Wiersze LED (bursztynowy matrycowy)
        ctx.font = 'bold 28px monospace'; ctx.textAlign = 'left';
        ctx.fillStyle = '#ffaa28';
        ctx.fillText(`1. ${destLine}`, 18, 76);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#66ff99';
        ctx.fillText(`${mins1} MIN`, 494, 76);

        ctx.font = 'bold 24px monospace'; ctx.textAlign = 'left';
        ctx.fillStyle = '#d98820';
        ctx.fillText(`2. ${destLine} (SKŁAD 81-717)`, 18, 110);
        ctx.textAlign = 'right';
        ctx.fillText(`${mins2} MIN`, 494, 110);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Podświetlany plakat Citylight (reklamy i informacje z 1996 r.)
    _createPosterTexture(variant = 0) {
      return this._cachedTex(`poster_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 384;
        const ctx = c.getContext('2d');
        const themes = [
          { bg1: '#8c1018', bg2: '#2e0608', acc: '#ffd238', top: 'NOWOŚĆ 1996!', big: 'CARGO', big2: 'COLA', foot: 'ORZEŹWIENIE NA STACJI!' },
          { bg1: '#102854', bg2: '#071228', acc: '#44f0ff', top: 'COMPUTEX 486 DX', big: 'PC 66MHz', big2: '8 MB RAM', foot: 'RATY 0% • PASAŻ WSCHODNI' },
          { bg1: '#2a0f4a', bg2: '#0d061a', acc: '#ff55cc', top: 'KLUB PODZIEMIE', big: 'TECHNO', big2: 'RAVE 96', foot: 'SOBOTA 22:00 • WEJŚCIE B' },
          { bg1: '#123d28', bg2: '#081b12', acc: '#66ff99', top: 'METRO WARSZAWSKIE', big: 'LINIA M1', big2: 'KABATY', foot: 'KASUJ BILET PRZED BRAMKĄ' },
          { bg1: '#4a2c0c', bg2: '#1a0e04', acc: '#ff9922', top: 'BAR PRZY PERONIE', big: 'GORĄCE', big2: 'ZAPIEKANKI', foot: 'SER + PIECZARKI • 3,50 ZŁ' }
        ];
        const th = themes[variant % themes.length];

        const g = ctx.createLinearGradient(0, 0, 0, 384);
        g.addColorStop(0, th.bg1); g.addColorStop(1, th.bg2);
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 384);

        // Dekoracyjne pasy i koło graficzne retro
        ctx.fillStyle = th.acc; ctx.globalAlpha = 0.22;
        ctx.beginPath(); ctx.arc(128, 178, 92, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1.0;

        ctx.strokeStyle = th.acc; ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, 236, 364);

        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
        ctx.fillText(th.top, 128, 56);

        ctx.fillStyle = th.acc; ctx.font = 'bold 40px sans-serif';
        ctx.fillText(th.big, 128, 166);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px sans-serif';
        ctx.fillText(th.big2, 128, 214);

        ctx.fillStyle = th.acc; ctx.fillRect(28, 254, 200, 4);
        ctx.fillStyle = '#e8f0fa'; ctx.font = 'bold 14px monospace';
        ctx.fillText(th.foot, 128, 304);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Schemat linii metra na ścianę (mapa stacji M1)
    _createMetroMapSignTexture() {
      return this._cachedTex('metro_route_map', () => {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 192;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#edf2f7'; ctx.fillRect(0, 0, 512, 192);
        ctx.fillStyle = '#183661'; ctx.fillRect(0, 0, 512, 42);
        ctx.fillStyle = '#ffd238'; ctx.fillRect(0, 42, 512, 6);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px monospace'; ctx.textAlign = 'left';
        ctx.fillText("SCHEMAT LINII METRA M1 — STACJA '96", 16, 28);

        // Linia niebieska ze stacjami
        ctx.strokeStyle = '#1e5ba8'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(32, 108); ctx.lineTo(480, 108); ctx.stroke();

        const stations = ['KABATY', 'NATOLIN', 'URSYNÓW', 'SŁUŻEW', 'WILANOWSKA', 'CENTRUM', 'MŁOCINY'];
        stations.forEach((st, idx) => {
          const sx = 40 + idx * 72;
          const isHere = idx === 5;
          ctx.fillStyle = isHere ? '#e63946' : '#ffffff';
          ctx.strokeStyle = isHere ? '#ffd238' : '#1e5ba8';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(sx, 108, isHere ? 12 : 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

          ctx.fillStyle = isHere ? '#c91a24' : '#1a2433';
          ctx.font = isHere ? 'bold 12px monospace' : 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(st, sx, idx % 2 === 0 ? 84 : 140);
          if (isHere) ctx.fillText('TU JESTEŚ', sx, 162);
        });

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Tablica kursów walut dla Kantoru '96
    _createKantorRatesTexture() {
      return this._cachedTex('kantor_rates', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0f131a'; ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#e8b923'; ctx.fillRect(0, 0, 256, 46);
        ctx.fillStyle = '#12151a'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
        ctx.fillText('KANTOR', 128, 32);

        const rows = [
          ['USD', '2.68', '2.74'],
          ['DEM', '1.76', '1.81'],
          ['GBP', '4.12', '4.22'],
          ['CHF', '2.15', '2.21'],
          ['FRF', '0.51', '0.54']
        ];
        ctx.font = 'bold 20px monospace';
        rows.forEach(([cur, buy, sell], idx) => {
          const y = 84 + idx * 34;
          ctx.fillStyle = '#ffd238'; ctx.textAlign = 'left'; ctx.fillText(cur, 16, y);
          ctx.fillStyle = '#66ff99'; ctx.textAlign = 'center'; ctx.fillText(buy, 128, y);
          ctx.fillStyle = '#ff6655'; ctx.textAlign = 'right'; ctx.fillText(sell, 240, y);
        });
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Front automatu z napojami (Cola / Oranżada)
    _createVendingFrontTexture(variant = 'red') {
      return this._cachedTex(`vend_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 256;
        const ctx = c.getContext('2d');
        const isRed = variant === 'red';
        ctx.fillStyle = isRed ? '#b81d24' : '#185496';
        ctx.fillRect(0, 0, 128, 256);

        // Podświetlony panel górny
        ctx.fillStyle = isRed ? '#ff4438' : '#38c8ff';
        ctx.fillRect(10, 12, 108, 126);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(isRed ? 'COLA' : 'SODA', 64, 62);
        ctx.font = 'bold 16px monospace';
        ctx.fillText(isRed ? "CARGO '96" : 'ZIMNA!', 64, 92);

        // Przyciski wyboru
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = '#18202c'; ctx.fillRect(16, 148 + r * 14, 60, 10);
          ctx.fillStyle = r % 2 === 0 ? '#66ff99' : '#ffd238';
          ctx.fillRect(82, 148 + r * 14, 28, 10);
        }
        // Odbiornik puszek
        ctx.fillStyle = '#0e1218'; ctx.fillRect(18, 210, 92, 34);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Ekran automatu Arcade (Salon Gier '96)
    _createArcadeScreenTexture(variant = 0) {
      return this._cachedTex(`arcade_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#070a18'; ctx.fillRect(0, 0, 128, 128);
        const cols = ['#ff3864', '#38e8ff', '#ffd238', '#66ff88'];
        const mainC = cols[variant % cols.length];
        ctx.strokeStyle = mainC; ctx.lineWidth = 3; ctx.strokeRect(6, 6, 116, 116);
        // Pikselowy statek / labirynt retro
        ctx.fillStyle = mainC;
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(18 + i * 16, 24 + (i % 2) * 14, 10, 10);
        }
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
        ctx.fillText(variant % 2 === 0 ? 'INSERT COIN' : 'HIGH SCORE', 64, 78);
        ctx.fillStyle = '#ffd238'; ctx.fillText('1P  99400', 64, 104);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    // Słup ogłoszeniowy z plakatami z 1996 r.
    _createPillarPosterTexture() {
      return this._cachedTex('pillar_posters', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#3b4048'; ctx.fillRect(0, 0, 256, 256);
        const patches = [
          [8, 12, 74, 96, '#e8b923', 'ROCK'],
          [92, 18, 76, 88, '#c9302c', 'CYRK'],
          [178, 10, 70, 102, '#2d7ab8', 'KINO'],
          [14, 122, 82, 116, '#2e8b57', 'TARGI'],
          [106, 118, 68, 120, '#8e44ad', 'KLUB'],
          [182, 124, 66, 112, '#d96b27', 'GIEŁDA']
        ];
        for (const [x, y, w, h, col, txt] of patches) {
          ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
          ctx.fillStyle = '#12151c'; ctx.fillRect(x + 4, y + 6, w - 8, 20);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
          ctx.fillText(txt, x + w / 2, y + 21);
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          for (let ly = y + 36; ly < y + h - 10; ly += 12) ctx.fillRect(x + 8, ly, w - 16, 5);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true;
        return tex;
      });
    }

    // =========================================================
    // GŁÓWNA METODA BUDOWY STACJI METRA '96 (MEGA EDITION)
    // =========================================================
    build() {
      const concrete = this.tex.getConcreteTextures(1, 1);
      const metal = this.tex.getMetalTextures(2, 2);
      const asphalt = this.tex.getAsphaltTextures(1, 1);

      this.matConcrete = new THREE.MeshStandardMaterial({
        map: concrete.map, bumpMap: concrete.bumpMap, bumpScale: 0.08,
        roughnessMap: concrete.roughnessMap, metalnessMap: concrete.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matMetal = new THREE.MeshStandardMaterial({
        map: metal.map, bumpMap: metal.bumpMap, bumpScale: 0.05,
        roughnessMap: metal.roughnessMap, metalnessMap: metal.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matTrackBed = new THREE.MeshStandardMaterial({
        color: 0x26292e, map: asphalt.map, bumpMap: asphalt.bumpMap,
        bumpScale: 0.09, roughness: 0.92, metalness: 0.10
      });
      this.matPlatformTile = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#868c94', '#3c424b', false),
        roughness: 0.42, metalness: 0.14
      });
      this.matPassageTile = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#969188', '#4a463f', false),
        roughness: 0.36, metalness: 0.12
      });
      this.matCheckerFloor = new THREE.MeshStandardMaterial({
        map: this._createCheckerTileTexture('#dad6cc', '#272c34'),
        roughness: 0.38, metalness: 0.10
      });
      this.matWallTile = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#6a7b82', '#2f3a3f', true),
        roughness: 0.36, metalness: 0.18
      });
      this.matMarblePillar = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#b8b3a8', '#524e47', false),
        roughness: 0.28, metalness: 0.18
      });
      this.matYellowSafety = new THREE.MeshStandardMaterial({ color: 0xe8b923, roughness: 0.65, metalness: 0.08 });
      this.matTrainBody = new THREE.MeshStandardMaterial({ map: this._createSubwayLiveryTexture(), roughness: 0.42, metalness: 0.52 });
      this.matTrainRoof = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72, metalness: 0.45 });
      this.matTrainInterior = new THREE.MeshStandardMaterial({ color: 0xbec4c9, roughness: 0.58, metalness: 0.22 });
      this.matTrainSeat = new THREE.MeshStandardMaterial({ color: 0x8a2c24, roughness: 0.76, metalness: 0.06 });
      this.matGlass = new THREE.MeshStandardMaterial({ color: 0x7cb0cc, roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.34 });
      this.matRailSteel = new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: 0.24, metalness: 0.90 });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.62, metalness: 0.40 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83024, roughness: 0.45, metalness: 0.48 });
      this.matNeonCyan = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
      this.matNeonAmber = new THREE.MeshBasicMaterial({ color: 0xffb340 });
      this.matNeonGreen = new THREE.MeshBasicMaterial({ color: 0x44ff88 });
      this.matNeonPink = new THREE.MeshBasicMaterial({ color: 0xff55cc });
      this.matNeonRed = new THREE.MeshBasicMaterial({ color: 0xff3028 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xdff7ff });
      this.matDarkBroken = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.30 });
      this.matEscStep = new THREE.MeshStandardMaterial({ color: 0x323842, roughness: 0.55, metalness: 0.68 });

      // Materiały kiosków i sklepów
      this.matRuchBlue = new THREE.MeshStandardMaterial({ color: 0x1a508b, roughness: 0.46, metalness: 0.38 });
      this.matShopGreen = new THREE.MeshStandardMaterial({ color: 0x1e6b52, roughness: 0.48, metalness: 0.30 });
      this.matShopRed = new THREE.MeshStandardMaterial({ color: 0x8f2424, roughness: 0.52, metalness: 0.26 });
      this.matShopPurple = new THREE.MeshStandardMaterial({ color: 0x3c225c, roughness: 0.44, metalness: 0.36 });
      this.matShopCream = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.55, metalness: 0.14 });
      this.matWoodCounter = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.72, metalness: 0.08 });
      this.matDarkFrame = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.48, metalness: 0.72 });
      this.matPhoneBlue = new THREE.MeshStandardMaterial({ color: 0x1d5ca0, roughness: 0.40, metalness: 0.52 });

      // =========================================================
      // 1. POWIĘKSZONA PŁYTA STACJI, PERONY, PASAŻE I RAMPY (ZERO DZIUR!)
      // =========================================================
      // Ciągły fundament pod całą stacją i torowiskami (X: -66..+66, Z: -85..+85)
      this._addBox(0, -1.9, 0, 132.0, 1.0, 170.0, this.matTrackBed, 5.0);

      // Centralny peron wyspowy (X: -10..+10, Z: -72..+72, góra Y = 0.0)
      this._addBox(0, -0.7, 0, 20.0, 1.4, 144.0, this.matPlatformTile, 4.0);
      this._addVisualBox(-9.55, 0.02, 0, 0.42, 0.03, 143.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 9.55, 0.02, 0, 0.42, 0.03, 143.0, this.matYellowSafety, 2.0);

      // Szerokie pasaże handlowe parteru po obu stronach torów (X: -40.2..-15.2 oraz +15.2..+40.2, Z: -72..+72)
      this._addBox(-27.7, -0.7, 0, 25.0, 1.4, 144.0, this.matPassageTile, 4.0);
      this._addBox( 27.7, -0.7, 0, 25.0, 1.4, 144.0, this.matPassageTile, 4.0);
      this._addVisualBox(-15.6, 0.02, 0, 0.38, 0.03, 143.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 15.6, 0.02, 0, 0.38, 0.03, 143.0, this.matYellowSafety, 2.0);

      // Pełne łączniki końcowe hali za peronami (X: -40.2..+40.2, Z: -84.0..-72.0 oraz +72.0..+84.0)
      this._addBox(0, -0.7, -78.0, 80.4, 1.4, 12.0, this.matConcrete, 4.5);
      this._addBox(0, -0.7,  78.0, 80.4, 1.4, 12.0, this.matConcrete, 4.5);

      // Rampy techniczne na pełną szerokość torowisk (5.2 m, Z: ±64.0..±72.0 -> płynny wjazd z Y=-1.4 na Y=0.0!)
      for (const tx of [-12.6, 12.6]) {
        this._addRampZ(tx, -1.4, 0.0, -68.0, 5.2, 8.0, -1, this.matMetal, false);
        this._addRampZ(tx, -1.4, 0.0,  68.0, 5.2, 8.0,  1, this.matMetal, false);
      }

      // 2. SZYNY KOLEJOWE, SYGNALIZATORY SBL I PORTALE TUNELI KOLEJOWYCH
      this._buildRailTracks();

      // 3. DWA 4-WAGONOWE POCIĄGI METRA (ŁĄCZNIE 8 WAGONÓW — WNĘTRZA I DACHY!)
      this._buildSubwayTrain(-12.6, [-48, -30, -12, 6]);
      this._buildSubwayTrain( 12.6, [-6,  12,  30, 48]);

      // 4. PERON CENTRALNY: PODIUM QUAD, KIOSK RUCH, 2 BUDKI DYŻURNEGO, CITYLIGHTY, TABLICE LED, ŁAWKI
      this._buildPlatformDetails();

      // 5. PASAŻE HANDLOWE PARTERU: BAR ZAPIEKANKI, SKLEP VHS, APTEKA, KANTOR + KWIACIARNIA, KIOSKI, AUTOMATY, BUDKI TP
      this._buildGroundShopsAndPassages();

      // 6. GÓRNE ANTRESOLE, KASY BILETOWE, GALERIE HANDLOWE (PIEKARNIA + SALON GIER ARCADE), 2 MOSTKI I 6 SCHODÓW
      this._buildMezzanineAndEscalators();

      // 7. POWIĘKSZONE MROCZNE TUNELE TECHNICZNE + KOMORY MASZYNOWNI (X: ±43..±62, Z: -68..+68)
      this._buildServiceTunnels();

      // 8. STROP STACJI, ŻEBRA ŻELBETOWE I 16 ZBIJALNYCH ŚWIETLÓWEK
      this._buildVaultAndLights();

      // 9. WYRZUTNIE KIERUNKOWE (10 SZT.) I TELEPORTERY W TUNELACH (2 SZT.)
      this._addJumpPad(-20.5, 0.08, -19.5, 18.8, -5.8,  0.0, '#38d4ff', '#99ecff'); // Pasaż W -> Galeria W
      this._addJumpPad( 20.5, 0.08,  19.5, 18.8,  5.8,  0.0, '#38d4ff', '#99ecff'); // Pasaż E -> Galeria E
      this._addJumpPad(-20.5, 0.08,  36.0, 15.0,  6.2,  0.0, '#ff9914', '#ffcc55'); // Pasaż W -> Dach pociągu W
      this._addJumpPad( 20.5, 0.08, -36.0, 15.0, -6.2,  0.0, '#ff9914', '#ffcc55'); // Pasaż E -> Dach pociągu E
      this._addJumpPad(  0.0, 0.08, -75.0, 19.6,  0.0,  7.0, '#a84dff', '#e0aaff'); // Koniec N -> Antresola N
      this._addJumpPad(  0.0, 0.08,  75.0, 19.6,  0.0, -7.0, '#a84dff', '#e0aaff'); // Koniec S -> Antresola S
      this._addJumpPad(-12.6,-1.32,  46.0, 15.8,  0.0, -8.0, '#ff9914', '#ffcc55'); // Z toru W -> Dach wagonu W
      this._addJumpPad( 12.6,-1.32, -46.0, 15.8,  0.0,  8.0, '#ff9914', '#ffcc55'); // Z toru E -> Dach wagonu E
      this._addJumpPad( -4.2, 0.08, -21.5, 19.2,  0.0, -5.2, '#38d4ff', '#99ecff'); // Peron -> Mostek N
      this._addJumpPad(  4.2, 0.08,  21.5, 19.2,  0.0,  5.2, '#38d4ff', '#99ecff'); // Peron -> Mostek S

      this._addTeleporter(-51.5, 0.1, -60.0, new THREE.Vector3( 31.5, 6.0,  42.0));
      this._addTeleporter( 51.5, 0.1,  60.0, new THREE.Vector3(-31.5, 6.0, -42.0));

      // 10. BECZKI WYBUCHOWE TNT (16 SZT.)
      const barrelCoords = [
        [ -5.0, 0.0, -20.0], [  5.0, 0.0,  20.0],
        [-21.0, 0.0,  -8.0], [ 21.0, 0.0,   8.0],
        [-27.0, 0.0, -44.0], [ 27.0, 0.0,  44.0],
        [-27.0, 0.0,  44.0], [ 27.0, 0.0, -44.0],
        [-51.0, 0.0, -22.0], [ 51.0, 0.0,  22.0],
        [-56.0, 0.0,   4.0], [ 56.0, 0.0,  -4.0],
        [  0.0, 5.4, -58.5], [  0.0, 5.4,  58.5],
        [-30.0, 5.4,  -2.0], [ 30.0, 5.4,   2.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // 11. CZYTELNE BONUSY 3D (24 SZT.)
      this._addPickup('quad',   15, new THREE.Vector3(  0.0, 1.45,   0.0)); // Centralne podium Quad na peronie
      this._addPickup('health', 25, new THREE.Vector3(-12.6, 0.85, -30.0)); // Wnętrze pociągu W
      this._addPickup('health', 25, new THREE.Vector3( 12.6, 0.85,  30.0)); // Wnętrze pociągu E
      this._addPickup('ammo',   25, new THREE.Vector3(-12.6, 0.85,   6.0)); // Wnętrze pociągu W (południe)
      this._addPickup('ammo',   25, new THREE.Vector3( 12.6, 0.85,  -6.0)); // Wnętrze pociągu E (północ)
      this._addPickup('armor',  50, new THREE.Vector3(-12.6, 3.45, -12.0)); // Dach pociągu W
      this._addPickup('armor',  50, new THREE.Vector3( 12.6, 3.45,  12.0)); // Dach pociągu E
      this._addPickup('health', 50, new THREE.Vector3( 32.0, 0.85, -24.0)); // Wnętrze Apteki "METRO-MED"!
      this._addPickup('health', 25, new THREE.Vector3(-31.5, 0.85, -24.0)); // Przy Barze Zapiekanki!
      this._addPickup('ammo',   30, new THREE.Vector3(-32.0, 0.85,  24.0)); // Wnętrze Sklepu VHS!
      this._addPickup('armor',  25, new THREE.Vector3( 31.5, 0.85,  24.0)); // Przy Kantorze i Kwiaciarni!
      this._addPickup('armor',  50, new THREE.Vector3( 33.5, 6.20,  12.0)); // Salon Gier Arcade (Galeria E)!
      this._addPickup('health', 25, new THREE.Vector3(-33.5, 6.20, -12.0)); // Piekarnia Pączek (Galeria W)!
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0, 6.20, -28.0)); // Środek Mostka Północnego
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0, 6.20,  28.0)); // Środek Mostka Południowego
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20, -64.0)); // Antresola Biletowa N
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20,  64.0)); // Antresola Biletowa S
      this._addPickup('health', 50, new THREE.Vector3(-56.5, 0.85,   0.0)); // Komora Maszynowni W
      this._addPickup('health', 50, new THREE.Vector3( 56.5, 0.85,   0.0)); // Komora Maszynowni E
      this._addPickup('ammo',   30, new THREE.Vector3(-51.5, 0.85,  36.0)); // Tunel Techniczny W
      this._addPickup('ammo',   30, new THREE.Vector3( 51.5, 0.85, -36.0)); // Tunel Techniczny E
      this._addPickup('health', 25, new THREE.Vector3(-24.0, 0.85, -56.0)); // Północny pasaż W
      this._addPickup('health', 25, new THREE.Vector3( 24.0, 0.85,  56.0)); // Południowy pasaż E
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0, 0.85, -58.0)); // Północny koniec peronu
    }

    // =========================================================
    // 2. TORY, SYGNALIZATORY SBL I PORTALE TUNELI KOLEJOWYCH
    // =========================================================
    _buildRailTracks() {
      const sleeperGeo = new THREE.BoxGeometry(2.8, 0.14, 0.34);
      const railGeo = new THREE.BoxGeometry(0.11, 0.14, 128.0);
      const thirdRailGeo = new THREE.BoxGeometry(0.16, 0.18, 126.0);
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0x66e8ff });

      for (const tx of [-12.6, 12.6]) {
        const rL = new THREE.Mesh(railGeo, this.matRailSteel); rL.position.set(tx - 0.85, -1.30, 0);
        const rR = new THREE.Mesh(railGeo, this.matRailSteel); rR.position.set(tx + 0.85, -1.30, 0);
        const r3 = new THREE.Mesh(thirdRailGeo, this.matYellowSafety);
        r3.position.set(tx + (tx < 0 ? 1.85 : -1.85), -1.16, 0);
        this.group.add(rL, rR, r3);

        for (let z = -62; z <= 62; z += 2.2) {
          const sl = new THREE.Mesh(sleeperGeo, this.matConcrete);
          sl.position.set(tx, -1.37, z);
          this.group.add(sl);
        }

        // Iskry elektryczne na trzeciej szynie
        for (const sz of [-56, 56]) {
          const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkMat);
          sp.position.set(tx + (tx < 0 ? 1.85 : -1.85), -1.04, sz);
          this.group.add(sp);
          this.thirdRailSparks.push({ mesh: sp, phase: Math.random() * 10 });
        }

        // Portal tunelu kolejowego na ścianach końcowych (Z = ±83.5) + semafor świetlny SBL!
        for (const sz of [-1, 1]) {
          const pz = sz * 83.4;
          this._addVisualBox(tx, 2.3, pz, 5.8, 5.2, 0.5, this.matDarkBroken, 0);
          this._addVisualBox(tx, 5.0, pz - sz * 0.15, 6.6, 0.55, 0.8, this.matYellowSafety, 2.0);
          // Semafor SBL (słupek z lampą zieloną/czerwoną)
          const semX = tx + (tx < 0 ? 3.2 : -3.2);
          this._addVisualBox(semX, 2.2, pz - sz * 1.4, 0.24, 4.4, 0.24, this.matDarkFrame, 0);
          this._addVisualBox(semX, 3.7, pz - sz * 1.6, 0.44, 1.05, 0.32, this.matDarkFrame, 0);
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 6),
            (sz < 0 ? this.matNeonGreen : this.matNeonRed).clone()
          );
          bulb.position.set(semX, 3.95, pz - sz * 1.78);
          this.group.add(bulb);
          this.ledBlinkers.push({ mesh: bulb, phase: Math.random() * 6.28, rate: 2.2 });
        }
      }
    }

    // =========================================================
    // 3. 4-WAGONOWE POCIĄGI METRA SERII 81-717
    // =========================================================
    _buildSubwayTrain(cx, carCentersZ) {
      const carLen = 16.4;
      const carW = 4.0;
      const wallT = 0.22;

      for (let idx = 0; idx < carCentersZ.length; idx++) {
        const cz = carCentersZ[idx];
        const z0 = cz - carLen / 2;
        const z1 = cz + carLen / 2;

        // Podwozie i podłoga wnętrza równo z peronem (Y = 0)
        this._addBox(cx, -0.72, cz, carW - 0.3, 1.32, carLen - 0.4, this.matTrackBed, 3.5);
        this._addBox(cx, -0.04, cz, carW, 0.10, carLen, this.matTrainInterior, 3.0);

        // Dach wagonu (Y = 2.68 -> trasa dachowa!)
        this._addBox(cx, 2.57, cz, carW + 0.06, 0.22, carLen, this.matTrainRoof, 3.5);
        for (const dz of [-5.2, 0, 5.2]) {
          this._addVisualBox(cx, 2.75, cz + dz, 1.6, 0.14, 1.2, this.matMetal, 2.0);
        }

        // Ściany boczne z 2 szerokimi otwartymi drzwiami (2.4 m prześwitu)
        const segs = [[z0, cz - 4.2], [cz - 1.8, cz + 1.8], [cz + 4.2, z1]];
        for (const sx of [-1, 1]) {
          const wx = cx + sx * (carW / 2 - wallT / 2);
          for (const [sa, sb] of segs) {
            const slen = sb - sa;
            const smid = (sa + sb) / 2;
            this._addBox(wx, 0.56, smid, wallT, 1.12, slen, this.matTrainBody, 3.5);
            this._addBox(wx, 2.28, smid, wallT, 0.40, slen, this.matTrainBody, 3.5);
            this._addBox(wx, 1.60, sa + 0.25, wallT, 0.96, 0.50, this.matTrainBody, 2.5);
            this._addBox(wx, 1.60, sb - 0.25, wallT, 0.96, 0.50, this.matTrainBody, 2.5);
            this._addVisualBox(wx, 1.60, smid, 0.04, 0.94, Math.max(0.4, slen - 1.0), this.matGlass, 2.0);
          }
          for (const dMid of [cz - 3.0, cz + 3.0]) {
            this._addBox(wx, 2.30, dMid, wallT, 0.36, 2.4, this.matTrainBody, 2.5);
            // Progowa płytka mostkująca szczelinę między peronem a wagonem!
            const stepX = sx < 0 ? (cx - carW / 2 - 0.35) : (cx + carW / 2 + 0.35);
            this._addBox(stepX, -0.05, dMid, 0.78, 0.12, 2.45, this.matMetal, 2.0);
          }
        }

        // Ściany czołowe i otwarte przejścia międzywagonowe
        const isFirst = idx === 0;
        const isLast = idx === carCentersZ.length - 1;
        if (isFirst) {
          this._addBox(cx, 1.24, z0 + 0.15, carW, 2.48, 0.30, this.matTrainBody, 3.0);
          this._addVisualBox(cx, 1.65, z0 - 0.02, 2.8, 0.92, 0.06, this.matGlass, 2.0);
          for (const hx of [-1.2, -0.75, 0.75, 1.2]) {
            this._addVisualBox(cx + hx, 0.65, z0 - 0.03, 0.26, 0.22, 0.06, this.matNeonAmber, 0);
          }
        } else {
          this._addBox(cx - 1.45, 1.24, z0 + 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx + 1.45, 1.24, z0 + 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx, -0.04, z0 - 0.80, 2.2, 0.10, 1.65, this.matMetal, 2.0);
          this._addBox(cx, 2.57, z0 - 0.80, 2.8, 0.20, 1.65, this.matTrainRoof, 2.0);
        }

        if (isLast) {
          this._addBox(cx, 1.24, z1 - 0.15, carW, 2.48, 0.30, this.matTrainBody, 3.0);
          this._addVisualBox(cx, 1.65, z1 + 0.02, 2.8, 0.92, 0.06, this.matGlass, 2.0);
          for (const hx of [-1.2, 1.2]) {
            this._addVisualBox(cx + hx, 0.65, z1 + 0.03, 0.28, 0.22, 0.06, this.matNeonRed, 0);
          }
        } else {
          this._addBox(cx - 1.45, 1.24, z1 - 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx + 1.45, 1.24, z1 - 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
        }

        // Siedzenia + oświetlenie wnętrza wagonów
        for (const sx of [-1, 1]) {
          this._addVisualBox(cx + sx * 1.48, 0.34, cz, 0.56, 0.44, 3.2, this.matTrainSeat, 2.0);
          this._addVisualBox(cx + sx * 1.48, 0.34, cz - 5.9, 0.56, 0.44, 2.8, this.matTrainSeat, 2.0);
          this._addVisualBox(cx + sx * 1.48, 0.34, cz + 5.9, 0.56, 0.44, 2.8, this.matTrainSeat, 2.0);
        }
        this._addVisualBox(cx, 2.42, cz, 0.36, 0.06, 12.0, this.matFluorescent, 0);
        if (idx === 1 || idx === 2) {
          const cabinLight = new THREE.PointLight(0xd2f0ff, 1.25, 17);
          cabinLight.position.set(cx, 2.1, cz);
          this.group.add(cabinLight);
        }
      }
    }

    // =========================================================
    // 4. CENTRALNY PERON WYSPOWY: PODIUM QUAD, KIOSK RUCH, DYŻURKI,
    //    TABLICE ODJAZDÓW LED, CITYLIGHTY, SŁUPY OGŁOSZENIOWE I ŁAWKI
    // =========================================================
    _buildPlatformDetails() {
      // 1. Centralne podium pod Quad Damage (X=0, Z=0)
      this._addBox(0, 0.20, 0, 5.6, 0.40, 5.6, this.matMarblePillar, 3.0);
      this._addBox(0, 0.44, 0, 3.6, 0.16, 3.6, this.matMetal, 2.5);
      this._addVisualBox(0, 0.53, 0, 2.5, 0.04, 2.5, this.matNeonCyan, 0);

      // 2. Monumentalne marmurowe kolumny z neonowymi opaskami (X = ±7.2, co 12 m)
      for (const px of [-7.2, 7.2]) {
        for (const pz of [-36, -24, -12, 0, 12, 24, 36]) {
          this._addBox(px, 5.5, pz, 1.5, 11.0, 1.5, this.matMarblePillar, 3.5);
          this._addVisualBox(px, 0.28, pz, 1.72, 0.56, 1.72, this.matMetal, 2.0);
          this._addVisualBox(px, 3.90, pz, 1.60, 0.16, 1.60, this.matNeonCyan, 0);
        }
      }

      // 3. TABLICE ODJAZDÓW LED podwieszone nad torami + SZYLDY STACJI!
      const depKabaty = new THREE.MeshBasicMaterial({ map: this._createDepartureBoardTexture('KABATY', 2, 6) });
      const depMlociny = new THREE.MeshBasicMaterial({ map: this._createDepartureBoardTexture('MŁOCINY', 1, 5) });
      const stationSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture("STACJA METRA '96", '#142640', '#ffffff', '#e8b923')
      });

      for (const sz of [-18, 18]) {
        // Szyld centralny podwieszany
        this._addVisualBox(0, 4.85, sz, 5.4, 0.95, 0.24, stationSign, 0);
        this._addVisualBox(-2.2, 7.8, sz, 0.10, 5.6, 0.10, this.matDarkFrame, 0);
        this._addVisualBox( 2.2, 7.8, sz, 0.10, 5.6, 0.10, this.matDarkFrame, 0);

        // Tablice LED nad torowiskiem W (Kabaty) i E (Młociny)
        this._addVisualBox(-9.2, 4.35, sz, 4.4, 1.10, 0.28, depKabaty, 0);
        this._addVisualBox( 9.2, 4.35, sz, 4.4, 1.10, 0.28, depMlociny, 0);
      }

      // 4. KIOSK PRASOWY "RUCH" NA POŁUDNIOWEJ CZĘŚCI PERONU (X = 0, Z = 16.0)
      this._addRuchKiosk(0.0, 0.0, 16.0, 0);

      // 5. BUDKA DYŻURNEGO RUCHU + KIOSK INFORMACYJNY NA PÓŁNOCNEJ CZĘŚCI PERONU (X = 0, Z = -16.0)
      this._addStationBooth(0.0, 0.0, -16.0, 'INFORMACJA / DYŻURNY');

      // 6. PODŚWIETLANE CITYLIGHTY REKLAMOWE NA PERONIE (4 szt. — pionowe taktyczne zasłony!)
      this._addCitylight(-3.2, 0.0, -32.0, 0, 0);
      this._addCitylight( 3.2, 0.0,  32.0, 0, 1);
      this._addCitylight( 3.2, 0.0,  -8.0, Math.PI / 2, 2);
      this._addCitylight(-3.2, 0.0,   8.0, Math.PI / 2, 4);

      // 7. SŁUPY OGŁOSZENIOWE Z PLAKATAMI '96 (2 szt. na końcach peronu)
      this._addPosterPillar(0.0, 0.0, -61.5);
      this._addPosterPillar(0.0, 0.0,  61.5);

      // 8. ŁAWKI PERONOWE Z OPARCIAMI + KOSZE + SKRZYNKI P.POŻ.
      for (const lz of [-24, -8, 8, 24]) {
        this._addMetroBench(-5.4, 0.0, lz, Math.PI / 2);
        this._addMetroBench( 5.4, 0.0, lz, -Math.PI / 2);
      }
      for (const tz of [-34, -10, 10, 34]) {
        this._addTrashBin(-6.6, 0.0, tz);
        this._addTrashBin( 6.6, 0.0, tz);
      }
    }

    // =========================================================
    // 5. PASAŻE HANDLOWE PARTERU (SKLEPY, BAR, APTEKA, KANTOR,
    //    BUDKI TELEFONICZNE TP, AUTOMATY, TABLICE I REKLAMY!)
    // =========================================================
    _buildGroundShopsAndPassages() {
      // --- ZACHODNI PASAŻ HANDLOWY (X: -40 .. -15.2) ---
      // 1. BAR "ZAPIEKANKI '96" (X = -33.5, Z = -24, otwarty w stronę peronu +X)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: -24.0, w: 9.6, d: 13.0, h: 3.8, faceDir: 1,
        wallMat: this.matShopRed, floorMat: this.matCheckerFloor,
        signText: "BAR METRO • ZAPIEKANKI '96", signBg: '#421210', signFg: '#ffd238', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, hasStools: true
      });

      // 2. SKLEP "VIDEO VHS / GRY" (X = -34.2, Z = +24, otwarty na +X)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: 24.0, w: 9.6, d: 13.0, h: 3.8, faceDir: 1,
        wallMat: this.matShopPurple, floorMat: this.matPlatformTile,
        signText: "VIDEO VHS • KASETY • GRY", signBg: '#22103d', signFg: '#66f2ff', neonMat: this.matNeonPink,
        shelfTheme: 'vhs', hasCounter: true, hasStools: false
      });

      // 3. KIOSK "RUCH" W PÓŁNOCNO-ZACHODNIM PASAŻU (X = -26.0, Z = -50.0)
      this._addRuchKiosk(-26.0, 0.0, -50.0, Math.PI / 2);

      // --- WSCHODNI PASAŻ HANDLOWY (X: +15.2 .. +40) ---
      // 4. APTEKA "METRO-MED" (X = +34.2, Z = -24, otwarta w stronę peronu -X)
      this._addShopPavilion({
        x: 34.2, y: 0.0, z: -24.0, w: 9.6, d: 13.0, h: 3.8, faceDir: -1,
        wallMat: this.matShopGreen, floorMat: this.matCheckerFloor,
        signText: "APTEKA • DROGERIA 24H", signBg: '#0f3626', signFg: '#66ff99', neonMat: this.matNeonGreen,
        shelfTheme: 'pharmacy', hasCounter: true, hasCross: true
      });

      // 5. KANTOR "ZŁOTÓWKA" + KWIACIARNIA (X = +34.2, Z = +24, otwarte na -X)
      this._addShopPavilion({
        x: 34.2, y: 0.0, z: 24.0, w: 9.6, d: 13.0, h: 3.8, faceDir: -1,
        wallMat: this.matShopCream, floorMat: this.matPassageTile,
        signText: "KANTOR • LOMBARD • KWIATY", signBg: '#1b1d24', signFg: '#ffd238', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, hasKantorBoard: true
      });

      // 6. KIOSK "RUCH" W POŁUDNIOWO-WSCHODNIM PASAŻU (X = +26.0, Z = +50.0)
      this._addRuchKiosk(26.0, 0.0, 50.0, -Math.PI / 2);

      // --- BUDKI DYŻURNEGO + STREFY MAŁEJ ARCHITEKTURY W OBU PASAŻACH ---
      for (const sx of [-1, 1]) {
        // Przeszklona budka ochrony / informacji przy środku pasażu (Z = 0)
        this._addStationBooth(sx * 24.5, 0.0, 0.0, 'OCHRONA METRA');

        // Rząd budek telefonicznych TP S.A. (po 3 na stronę)
        for (const pz of [-6.5, -4.5, 42.0]) {
          this._addPhoneBooth(sx * 38.2, 0.0, pz, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
        }

        // Automaty z napojami (po 4 na pasaż!)
        this._addVendingMachine(sx * 38.4, 0.0, -36.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'red');
        this._addVendingMachine(sx * 38.4, 0.0, -34.6, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'blue');
        this._addVendingMachine(sx * 38.4, 0.0,  34.6, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'red');
        this._addVendingMachine(sx * 38.4, 0.0,  36.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'blue');

        // Wielkie schematy trasy metra na ścianach między przejściami do tuneli!
        const mapMat = new THREE.MeshBasicMaterial({ map: this._createMetroMapSignTexture() });
        for (const mz of [-32.0, 32.0]) {
          this._addVisualBox(sx * 39.85, 2.35, mz, 0.14, 1.95, 5.2, mapMat, 0);
        }

        // Citylighty w pasażach (tworzą taktyczne osłony w długich korytarzach!)
        this._addCitylight(sx * 21.5, 0.0, -14.0, Math.PI / 2, sx < 0 ? 3 : 0);
        this._addCitylight(sx * 21.5, 0.0,  14.0, Math.PI / 2, sx < 0 ? 1 : 2);
        this._addCitylight(sx * 26.5, 0.0,  58.0, 0, sx < 0 ? 4 : 3);
        this._addCitylight(sx * 26.5, 0.0, -58.0, 0, sx < 0 ? 2 : 1);

        // Ławki i betonowe donice z iglakami / stojaki w pasażu
        for (const bz of [-34, -10, 10, 34]) {
          this._addMetroBench(sx * 18.8, 0.0, bz, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
        }
        for (const cz of [-64, 64]) {
          this._addPlanterBox(sx * 22.0, 0.0, cz);
          this._addPosterPillar(sx * 33.0, 0.0, cz);
        }
      }

      // Wysepki z gazetami i stoiskami na końcowych łącznikach (Z = ±78.0)
      this._addMetroBench(-20.0, 0.0, -78.5, 0);
      this._addMetroBench( 20.0, 0.0,  78.5, Math.PI);
      this._addVendingMachine(-26.0, 0.0, -82.6, 0, 'blue');
      this._addVendingMachine( 26.0, 0.0,  82.6, Math.PI, 'red');
    }

    // =========================================================
    // 6. GÓRNA ANTRESOLA BILETOWA, KASY, GALERIE HANDLOWE,
    //    PIEKARNIA, SALON GIER ARCADE, 2 MOSTKI I 6 SCHODÓW
    // =========================================================
    _buildMezzanineAndEscalators() {
      // Górne hale biletowe Północna i Południowa (Y = 5.0..5.4, Z = ±56..±72, X = -40..+40)
      this._addBox(0, 5.20, -64.0, 80.0, 0.40, 16.0, this.matPlatformTile, 4.0);
      this._addBox(0, 5.20,  64.0, 80.0, 0.40, 16.0, this.matPlatformTile, 4.0);

      // Balustrady antresol z przerwami przy wszystkich 6 schodach ruchomych i na zeskoki!
      for (const zEdge of [-56.2, 56.2]) {
        const isNorth = zEdge < 0;
        // Środkowa balustrada między głównymi schodami (X: -3.1..+3.1)
        this._addBox(0.0, 5.90, zEdge, 6.2, 1.0, 0.36, this.matConcrete, 3.0);
        this._addVisualBox(0, 6.42, zEdge, 6.3, 0.08, 0.42, this.matNeonAmber, 0);
        // Strona zachodnia (przerwa X: -22..-18 na północnej antresoli dla schodów bocznych W)
        if (isNorth) {
          this._addBox(-13.2, 5.90, zEdge, 9.6, 1.0, 0.36, this.matConcrete, 3.0);
          this._addBox(-23.5, 5.90, zEdge, 2.6, 1.0, 0.36, this.matConcrete, 3.0);
        } else {
          this._addBox(-16.5, 5.90, zEdge, 16.0, 1.0, 0.36, this.matConcrete, 3.0);
        }
        // Strona wschodnia (przerwa X: +18..+22 na południowej antresoli dla schodów bocznych E)
        if (!isNorth) {
          this._addBox( 13.2, 5.90, zEdge, 9.6, 1.0, 0.36, this.matConcrete, 3.0);
          this._addBox( 23.5, 5.90, zEdge, 2.6, 1.0, 0.36, this.matConcrete, 3.0);
        } else {
          this._addBox( 16.5, 5.90, zEdge, 16.0, 1.0, 0.36, this.matConcrete, 3.0);
        }
      }

      // Zachodnia i Wschodnia galeria górna (X = ±24.5..±40.0, Z = -56..+56, Y = 5.0..5.4)
      this._addBox(-32.25, 5.20, 0, 15.5, 0.40, 112.0, this.matPassageTile, 4.0);
      this._addBox( 32.25, 5.20, 0, 15.5, 0.40, 112.0, this.matPassageTile, 4.0);

      // Balustrady galerii górnych z szerokimi przerwami przy mostkach (Z=±28) i na zeskoki na pociągi!
      for (const sx of [-1, 1]) {
        const bx = sx * 24.7;
        for (const [za, zb] of [[-56, -34], [-22, -8], [8, 22], [34, 56]]) {
          this._addBox(bx, 5.90, (za + zb) / 2, 0.36, 1.0, zb - za, this.matConcrete, 3.0);
        }
      }

      // DWA GÓRNE MOSTKI PRZESIADKOWE NAD TORAMI I POCIĄGAMI (Z = -28 i Z = +28, Y = 5.0..5.4!)
      // Prześwit nad dachami wagonów wynosi ~2.3 m -> swobodny bieg po dachach pod mostkiem!
      for (const mz of [-28.0, 28.0]) {
        this._addBox(0, 5.20, mz, 49.4, 0.40, 5.2, this.matPlatformTile, 4.0);
        // Niskie balustrady z przerwą po środku (do zeskoku na peron/pociąg)
        for (const bx of [-16.0, 16.0]) {
          this._addBox(bx, 5.88, mz - 2.45, 13.0, 0.96, 0.28, this.matConcrete, 3.0);
          this._addBox(bx, 5.88, mz + 2.45, 13.0, 0.96, 0.28, this.matConcrete, 3.0);
        }
        this._addVisualBox(0, 5.02, mz - 2.55, 48.0, 0.12, 0.12, this.matNeonCyan, 0);
        this._addVisualBox(0, 5.02, mz + 2.55, 48.0, 0.12, 0.12, this.matNeonCyan, 0);
      }

      // 4 RUCHOME SCHODY Z CENTRALNEGO PERONU NA ANTRESOLE N i S (X = ±5.4, Z: ±40..±56)
      const railGeo = new THREE.BoxGeometry(0.18, 0.18, 16.8);
      const tilt = Math.atan2(5.4, 16.0);
      for (const ex of [-5.4, 5.4]) {
        this._addRampZ(ex, 0.0, 5.4, -48.0, 3.2, 16.0, -1, this.matEscStep, true);
        this._addRampZ(ex, 0.0, 5.4,  48.0, 3.2, 16.0,  1, this.matEscStep, true);
        for (const side of [-1.7, 1.7]) {
          const rN = new THREE.Mesh(railGeo, this.matMetal);
          rN.position.set(ex + side, 3.35, -48.0); rN.rotation.x = tilt;
          const rS = new THREE.Mesh(railGeo, this.matMetal);
          rS.position.set(ex + side, 3.35,  48.0); rS.rotation.x = -tilt;
          this.group.add(rN, rS);
        }
      }

      // 2 BOCZNE SCHODY Z PASAŻY HANDLOWYCH NA GÓRNE ANTRESOLE (X = ±30.0, Z: ±40..±56 — wycinane w strefie przy końcu!)
      // Wchodzą prosto na północną (Z=-56) i południową (Z=+56) antresolę bez kolizji z galeriami
      this._addRampZ(-20.0, 0.0, 5.4, -48.0, 3.0, 16.0, -1, this.matEscStep, true);
      this._addRampZ( 20.0, 0.0, 5.4,  48.0, 3.0, 16.0,  1, this.matEscStep, true);

      // --- SKLEPY NA GÓRNYCH GALERIACH (Y = 5.4 m)! ---
      // 1. PIEKARNIA / CUKIERNIA "PĄCZEK '96" (Galeria Zachodnia, X = -35.8, Z = -12)
      this._addShopPavilion({
        x: -36.2, y: 5.4, z: -12.0, w: 7.4, d: 12.0, h: 3.6, faceDir: 1,
        wallMat: this.matShopCream, floorMat: this.matCheckerFloor,
        signText: "PIEKARNIA • GORĄCE PĄCZKI", signBg: '#4d2b12', signFg: '#ffe082', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, hasStools: false
      });

      // 2. SALON GIER ARCADE "CYBER '96" (Galeria Wschodnia, X = +36.2, Z = +12) z 4 automatami CRT!
      this._addShopPavilion({
        x: 36.2, y: 5.4, z: 12.0, w: 7.4, d: 12.0, h: 3.6, faceDir: -1,
        wallMat: this.matShopPurple, floorMat: this.matDarkFrame,
        signText: "SALON GIER • AUTOMATY '96", signBg: '#120829', signFg: '#ff55cc', neonMat: this.matNeonCyan,
        shelfTheme: 'vhs', hasCounter: false, hasArcades: true
      });

      // --- KASY BILETOWE, BRAMKI, KIOSK RUCH I TABLICE NA OBU ANTRESOLACH (Z = ±64, Y = 5.4) ---
      const exitMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WYJŚCIE NA MIASTO / BILETY', '#143824', '#66ff99', '#66ff99')
      });
      const kasaMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('KASY BILETOWE ZTM', '#142640', '#ffd238', '#ffffff')
      });

      for (const sz of [-1, 1]) {
        const zWall = sz * 71.2;
        this._addVisualBox(0, 8.6, zWall, 7.6, 1.15, 0.18, exitMat, 0);

        // Rząd 9 bramek biletowych na środku antresoli
        for (let gx = -12; gx <= 12; gx += 3.0) {
          this._addBox(gx, 5.92, sz * 61.5, 0.42, 1.05, 1.5, this.matMetal, 2.0);
          this._addVisualBox(gx, 6.46, sz * 61.5, 0.24, 0.08, 0.24, this.matNeonGreen, 0);
        }

        // Pawilon Kas Biletowych po jednej stronie antresoli (X = -26, Z = ±67.5)
        this._addBox(-26.0, 6.05, sz * 68.0, 10.5, 1.3, 4.4, this.matRuchBlue, 3.0);
        this._addBox(-26.0, 8.35, sz * 68.0, 10.8, 0.35, 4.8, this.matConcrete, 3.0);
        this._addVisualBox(-26.0, 7.45, sz * 68.0, 10.2, 1.45, 4.1, this.matGlass, 0);
        this._addVisualBox(-26.0, 8.75, sz * 65.55, 6.4, 0.72, 0.16, kasaMat, 0);

        // Kiosk RUCH po drugiej stronie antresoli (X = +24, Z = ±66.0)
        this._addRuchKiosk(24.0, 5.4, sz * 66.0, sz < 0 ? 0 : Math.PI);

        // Automaty biletowe i Citylighty na górnych antresolach
        this._addVendingMachine(-16.0, 5.4, sz * 69.5, sz < 0 ? 0 : Math.PI, 'blue');
        this._addVendingMachine( 15.0, 5.4, sz * 69.5, sz < 0 ? 0 : Math.PI, 'red');
        this._addCitylight(0.0, 5.4, sz * 67.5, 0, sz < 0 ? 3 : 0);
      }
    }

    // =========================================================
    // 7. POWIĘKSZONE MROCZNE TUNELE TECHNICZNE I KOMORY MASZYNOWNI
    // =========================================================
    _buildServiceTunnels() {
      // Mury dzielące główną halę (X = ±40) od tuneli technicznych (X = ±43..±62),
      // z 4 szerokimi przejściami po każdej stronie (Z = -48, -16, +16, +48)
      for (const sx of [-1, 1]) {
        const wx = sx * 41.5;
        const solidZ = [[-84, -51.5], [-44.5, -19.5], [-12.5, 12.5], [19.5, 44.5], [51.5, 84]];
        for (const [za, zb] of solidZ) {
          this._addBox(wx, 5.6, (za + zb) / 2, 3.0, 11.4, zb - za, this.matWallTile, 4.0);
        }
        // Nadproża nad wszystkimi 4 przejściami (Y = 3.8..11.4) + tablice "STREFA TECHNICZNA"
        const techSign = new THREE.MeshBasicMaterial({
          map: this.tex.getStencilSignTexture('TUNEL TECHNICZNY • 750V', '#3a1410', '#ffd238', '#ff5522')
        });
        for (const gz of [-48, -16, 16, 48]) {
          this._addBox(wx, 7.6, gz, 3.0, 7.6, 7.0, this.matConcrete, 4.0);
          this._addVisualBox(sx * 39.92, 4.35, gz, 0.14, 0.72, 4.2, techSign, 0);
        }

        // CIĄGŁA PODŁOGA tunelu technicznego + wszystkich progów (X: ±39.5..±63.0, Z: -68..+68 -> ZERO DZIUR!)
        this._addBox(sx * 51.25, -0.7, 0, 23.5, 1.4, 136.0, this.matConcrete, 4.0);
        this._addBox(sx * 52.5,   4.9, 0, 21.0, 1.2, 136.0, this.matConcrete, 4.0);

        // Zewnętrzna ściana tunelu z poszerzoną wnęką maszynowni w środku (Z: -16..+16)
        this._addBox(sx * 54.5, 2.2, -42.0, 1.2, 6.6, 52.0, this.matConcrete, 4.0);
        this._addBox(sx * 54.5, 2.2,  42.0, 1.2, 6.6, 52.0, this.matConcrete, 4.0);
        this._addBox(sx * 62.5, 2.2,   0.0, 1.2, 6.6, 33.0, this.matConcrete, 4.0);
        this._addBox(sx * 58.5, 2.2, -16.5, 8.8, 6.6, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 58.5, 2.2,  16.5, 8.8, 6.6, 1.2, this.matConcrete, 4.0);
        // Ściany końcowe tunelu (Z = ±67.5)
        this._addBox(sx * 48.5, 2.2, -67.5, 16.0, 6.6, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 48.5, 2.2,  67.5, 16.0, 6.6, 1.2, this.matConcrete, 4.0);

        // Grube rurociągi wzdłuż tunelu technicznego
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 130.0, 8), this.matPipeIso);
        pipe.rotation.x = Math.PI / 2; pipe.position.set(sx * 43.4, 3.65, 0);
        const pipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 130.0, 8), this.matPipeRed);
        pipeR.rotation.x = Math.PI / 2; pipeR.position.set(sx * 43.4, 2.95, 0);
        this.group.add(pipe, pipeR);

        // Szafy sterownicze w tunelu oraz 2 wielkie generatory w komorze maszynowni (Z = ±6.5)
        for (const cz of [-56, -30, 30, 56]) {
          this._addBox(sx * 52.6, 1.2, cz, 1.8, 2.4, 3.8, this.matMetal, 2.5);
          this._addVisualBox(sx * 51.65, 1.9, cz, 0.08, 0.32, 1.8, this.matNeonAmber, 0);
        }
        for (const gz of [-7.5, 7.5]) {
          this._addBox(sx * 59.5, 1.35, gz, 3.2, 2.7, 5.0, this.matMetal, 2.5);
          this._addVisualBox(sx * 57.85, 1.85, gz, 0.12, 0.45, 2.6, this.matNeonCyan, 0);
        }
      }

      // Ściany końcowe hali głównej (Z = ±84.5)
      this._addBox(0, 5.6, -84.5, 86.0, 14.2, 1.2, this.matConcrete, 4.5);
      this._addBox(0, 5.6,  84.5, 86.0, 14.2, 1.2, this.matConcrete, 4.5);
    }

    // =========================================================
    // 8. SKLEPIENIE HALI I 16 ZBIJALNYCH ŚWIETLÓWEK
    // =========================================================
    _buildVaultAndLights() {
      // Główny strop (Y = 11.4 m) + żelbetowe żebra poprzeczne co 16 m
      this._addBox(0, 11.9, 0, 86.0, 1.0, 170.0, this.matConcrete, 5.0);
      for (let z = -72; z <= 72; z += 16) {
        this._addBox(0, 10.95, z, 82.0, 0.9, 1.2, this.matConcrete, 4.0);
      }

      // 12 zbijalnych świetlówek w hali głównej i pasażach handlowych + 4 migoczące w tunelach!
      const hallLamps = [
        [  0, 10.1, -48, 0xd8f4ff, 2.4, 38],
        [  0, 10.1, -16, 0xd8f4ff, 2.4, 38],
        [  0, 10.1,  16, 0xd8f4ff, 2.4, 38],
        [  0, 10.1,  48, 0xd8f4ff, 2.4, 38],
        [-28, 10.1, -44, 0xffd28a, 2.0, 32],
        [-28, 10.1,   0, 0xd8f4ff, 2.0, 32],
        [-28, 10.1,  44, 0xffd28a, 2.0, 32],
        [ 28, 10.1, -44, 0xffd28a, 2.0, 32],
        [ 28, 10.1,   0, 0xd8f4ff, 2.0, 32],
        [ 28, 10.1,  44, 0xffd28a, 2.0, 32],
        [  0, 10.1, -66, 0xffe4aa, 2.0, 30],
        [  0, 10.1,  66, 0xffe4aa, 2.0, 30]
      ];
      for (const [lx, ly, lz, col, inten, dist] of hallLamps) {
        this._addBreakableFixture(lx, ly, lz, col, inten, dist, 4.0, false);
      }

      const tunnelLamps = [
        [-49.5, 4.15, -34, 0x99d6ff, 1.35, 25],
        [-54.0, 4.15,   0, 0xff9b44, 1.40, 26],
        [ 49.5, 4.15,  34, 0x99d6ff, 1.35, 25],
        [ 54.0, 4.15,   0, 0xff9b44, 1.40, 26]
      ];
      for (const [lx, ly, lz, col, inten, dist] of tunnelLamps) {
        this._addBreakableFixture(lx, ly, lz, col, inten, dist, 2.6, true);
      }
    }

    // =========================================================
    // MODUŁOWE REKWIZYTY STACJI: KIOSKI, SKLEPY, BUDKI, AUTOMATY, CITYLIGHTY
    // =========================================================
    _addRuchKiosk(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;

      const w = 3.8, d = 2.6, h = 2.85;
      // Korpus dolny + daszek + gzyms
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, d), this.matRuchBlue);
      lower.position.y = 0.575; lower.castShadow = true; lower.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.45), this.matRuchBlue);
      roof.position.y = h - 0.17; roof.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.50, 0.10, d + 0.50), this.matYellowSafety);
      trim.position.y = h - 0.36;
      grp.add(lower, roof, trim);

      // Słupki narożne i przeszklona witryna z gazetami w środku!
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.18), this.matDarkFrame);
          post.position.set(sx * (w / 2 - 0.12), 1.85, sz * (d / 2 - 0.12));
          grp.add(post);
        }
      }
      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 1.38, d - 0.18), this.matGlass);
      glassBox.position.y = 1.85;
      const magDisp = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.52, 1.18, d - 0.52),
        new THREE.MeshStandardMaterial({ map: this._createNewsstandDisplayTexture(), roughness: 0.5 })
      );
      magDisp.position.y = 1.78;
      // Półka podawcza z przodu
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.36), this.matMetal);
      ledge.position.set(0, 1.16, d / 2 + 0.16);

      // Podświetlany kaseton RUCH po obu stronach daszka!
      const signMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('RUCH • PRASA • BILETY', '#143b6b', '#ffd238', '#ffffff')
      });
      const signF = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 0.12), signMat);
      signF.position.set(0, h + 0.24, d / 2 + 0.12);
      const signB = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 0.12), signMat);
      signB.position.set(0, h + 0.24, -(d / 2 + 0.12));

      grp.add(glassBox, magDisp, ledge, signF, signB);
      this.group.add(grp);

      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const cw = isRot90 ? d : w;
      const cd = isRot90 ? w : d;
      this.colliders.push({
        minX: x - cw / 2, maxX: x + cw / 2,
        minY: y, maxY: y + h,
        minZ: z - cd / 2, maxZ: z + cd / 2,
        isRamp: false
      });
    }

    _addStationBooth(x, y, z, label = 'DYŻURNY RUCHU') {
      this._addBox(x, y + 0.60, z, 3.6, 1.20, 5.0, this.matMetal, 3.0);
      this._addBox(x, y + 2.95, z, 3.9, 0.28, 5.3, this.matConcrete, 3.0);
      this._addVisualBox(x, y + 2.00, z, 3.4, 1.60, 4.8, this.matGlass, 0);
      this._addVisualBox(x, y + 2.74, z, 1.4, 0.08, 2.6, this.matFluorescent, 0);
      // 2 świecące monitory CCTV na biurku w środku budki
      this._addVisualBox(x, y + 1.45, z - 0.8, 0.45, 0.36, 0.42, this.matDarkFrame, 0);
      this._addVisualBox(x, y + 1.45, z + 0.8, 0.45, 0.36, 0.42, this.matDarkFrame, 0);
      this._addVisualBox(x, y + 1.46, z - 0.56, 0.34, 0.26, 0.04, this.matNeonCyan, 0);
      this._addVisualBox(x, y + 1.46, z + 0.56, 0.34, 0.26, 0.04, this.matNeonGreen, 0);

      const signMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture(label, '#142640', '#5ce8ff', '#ffd238')
      });
      this._addVisualBox(x, y + 3.38, z, 3.4, 0.52, 0.16, signMat, 0);
    }

    // Pełny sklep/pawilon handlowy, do którego MOŻNA WEJŚĆ DO ŚRODKA i walczyć wokół lady/regałów!
    _addShopPavilion(cfg) {
      const { x, y, z, w, d, h, faceDir, wallMat, floorMat, signText, signBg, signFg, neonMat, shelfTheme } = cfg;
      const t = 0.34;
      const xMin = x - w / 2, xMax = x + w / 2;
      const zMin = z - d / 2, zMax = z + d / 2;

      // Podłoga ozdobna i sufit pawilonu (można wskoczyć na dach sklepu na parterze!)
      this._addVisualBox(x, y + 0.025, z, w - 0.2, 0.04, d - 0.2, floorMat, 2.5);
      this._addBox(x, y + h - 0.16, z, w + 0.2, 0.32, d + 0.2, this.matConcrete, 3.5);
      this._addVisualBox(x, y + h - 0.34, z, w - 2.0, 0.06, d - 3.0, this.matFluorescent, 0);

      // Ściany boczne (N i S) + ściana tylna (od strony ściany stacji)
      const backX = faceDir > 0 ? (xMin + t / 2) : (xMax - t / 2);
      const frontX = faceDir > 0 ? (xMax - t / 2) : (xMin + t / 2);
      this._addBox(backX, y + h / 2, z, t, h, d, wallMat, 3.0);
      this._addBox(x, y + h / 2, zMin + t / 2, w, h, t, wallMat, 3.0);
      this._addBox(x, y + h / 2, zMax - t / 2, w, h, t, wallMat, 3.0);

      // Ściana frontowa z szerokim wejściem (3.4 m po środku!) i przeszklonymi witrynami po bokach!
      const wingD = (d - 3.4) / 2;
      for (const sz of [-1, 1]) {
        const wz = z + sz * (1.7 + wingD / 2);
        this._addBox(frontX, y + 0.55, wz, t, 1.10, wingD, wallMat, 3.0);
        this._addBox(frontX, y + h - 0.45, wz, t, 0.90, wingD, wallMat, 3.0);
        this._addVisualBox(frontX, y + 2.00, wz, 0.08, 1.80, wingD - 0.2, this.matGlass, 0);
      }
      // Nadproże nad otwartymi drzwiami + duży świecący szyld neonowy nad witryną!
      this._addBox(frontX, y + h - 0.45, z, t, 0.90, 3.4, wallMat, 3.0);
      const signMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture(signText, signBg, signFg, signFg)
      });
      this._addVisualBox(frontX + faceDir * 0.26, y + h + 0.34, z, 0.16, 0.84, Math.min(d - 0.8, 9.2), signMat, 0);
      this._addVisualBox(frontX + faceDir * 0.28, y + h - 0.12, z, 0.10, 0.10, d - 0.4, neonMat, 0);

      // Regały ze szczegółową teksturą towarów przy tylnej ścianie
      const shelfMat = new THREE.MeshStandardMaterial({ map: this._createShopShelfTexture(shelfTheme), roughness: 0.55 });
      const shelfX = backX + faceDir * 0.55;
      this._addBox(shelfX, y + 1.30, z, 0.72, 2.60, d - 1.6, shelfMat, 0);

      // Lada sklepowa w środku (niska osłona, można ją przeskoczyć lub strzelać ponad nią!)
      if (cfg.hasCounter) {
        const cntX = x + faceDir * 0.6;
        this._addBox(cntX, y + 0.52, z - 2.4, 0.95, 1.04, 4.4, this.matWoodCounter, 2.0);
        this._addVisualBox(cntX, y + 1.06, z - 2.4, 1.04, 0.06, 4.5, this.matShopCream, 0);
      }

      // Stołki barowe przed barem z zapiekankami
      if (cfg.hasStools) {
        const stoolX = frontX + faceDir * 1.15;
        for (const dz of [-4.2, -2.8, 2.8, 4.2]) {
          this._addVisualBox(stoolX, y + 0.36, z + dz, 0.12, 0.72, 0.12, this.matMetal, 0);
          this._addVisualBox(stoolX, y + 0.74, z + dz, 0.44, 0.08, 0.44, this.matTrainSeat, 0);
        }
      }

      // Zielony świecący krzyż 3D na Aptece!
      if (cfg.hasCross) {
        const cx = frontX + faceDir * 0.65;
        this._addVisualBox(cx, y + 2.85, zMax - 1.2, 0.85, 0.26, 0.16, this.matNeonGreen, 0);
        this._addVisualBox(cx, y + 2.85, zMax - 1.2, 0.26, 0.85, 0.16, this.matNeonGreen, 0);
      }

      // Tablica kursów walut LED + donice z kolorowymi kwiatami przed Kantorem/Kwiaciarnią
      if (cfg.hasKantorBoard) {
        const kMat = new THREE.MeshBasicMaterial({ map: this._createKantorRatesTexture() });
        this._addVisualBox(frontX + faceDir * 0.22, y + 2.05, z - 3.6, 0.12, 1.45, 1.45, kMat, 0);
        const fCols = [0xff4466, 0xffd238, 0xff66cc, 0x66ff88];
        for (let fi = 0; fi < 4; fi++) {
          const fz = z + 2.4 + fi * 0.95;
          this._addVisualBox(frontX + faceDir * 0.85, y + 0.35, fz, 0.62, 0.70, 0.62, this.matWoodCounter, 0);
          this._addVisualBox(frontX + faceDir * 0.85, y + 0.88, fz, 0.56, 0.42, 0.56, new THREE.MeshStandardMaterial({ color: fCols[fi], roughness: 0.7 }), 0);
        }
      }

      // 4 świecące automaty Arcade w Salonie Gier na piętrze!
      if (cfg.hasArcades) {
        for (let ai = 0; ai < 4; ai++) {
          const az = z - 3.6 + ai * 2.4;
          const ax = backX + faceDir * 1.4;
          this._addBox(ax, y + 0.98, az, 0.95, 1.96, 0.92, this.matDarkFrame, 0);
          const scrMat = new THREE.MeshBasicMaterial({ map: this._createArcadeScreenTexture(ai) });
          this._addVisualBox(ax + faceDir * 0.49, y + 1.32, az, 0.06, 0.62, 0.66, scrMat, 0);
          this._addVisualBox(ax + faceDir * 0.52, y + 0.92, az, 0.24, 0.10, 0.78, ai % 2 === 0 ? this.matNeonPink : this.matNeonCyan, 0);
        }
      }
    }

    _addCitylight(x, y, z, rotY = 0, variant = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.75, 0.34), this.matDarkFrame);
      frame.position.y = 1.48; frame.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.48), this.matMetal);
      base.position.y = 0.12;
      const posterMat = new THREE.MeshBasicMaterial({ map: this._createPosterTexture(variant) });
      const pFront = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 2.28), posterMat);
      pFront.position.set(0, 1.54, 0.18);
      const pBack = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 2.28), posterMat);
      pBack.rotation.y = Math.PI; pBack.position.set(0, 1.54, -0.18);
      grp.add(frame, base, pFront, pBack);
      this.group.add(grp);

      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hw = isRot90 ? 0.22 : 0.92;
      const hd = isRot90 ? 0.92 : 0.22;
      this.colliders.push({
        minX: x - hw, maxX: x + hw, minY: y, maxY: y + 2.85, minZ: z - hd, maxZ: z + hd, isRamp: false
      });
    }

    _addVendingMachine(x, y, z, rotY = 0, variant = 'red') {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 2.15, 0.92),
        variant === 'red' ? this.matShopRed : this.matRuchBlue
      );
      body.position.y = 1.075; body.castShadow = true;
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 2.02),
        new THREE.MeshBasicMaterial({ map: this._createVendingFrontTexture(variant) })
      );
      front.position.set(0, 1.08, 0.47);
      grp.add(body, front);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.62, maxX: x + 0.62, minY: y, maxY: y + 2.15, minZ: z - 0.62, maxZ: z + 0.62, isRamp: false
      });
    }

    _addPhoneBooth(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 1.22), this.matPhoneBlue);
      roof.position.y = 2.38;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.35, 0.14), this.matPhoneBlue);
      back.position.set(0, 1.18, -0.52);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 1.10), this.matGlass);
      sideL.position.set(-0.56, 1.15, 0);
      const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 1.10), this.matGlass);
      sideR.position.set( 0.56, 1.15, 0);
      const phone = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.20), this.matDarkFrame);
      phone.position.set(0, 1.38, -0.36);
      const tpBadge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.06), this.matNeonAmber);
      tpBadge.position.set(0, 2.38, 0.62);

      grp.add(roof, back, sideL, sideR, phone, tpBadge);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.62, maxX: x + 0.62, minY: y, maxY: y + 2.5, minZ: z - 0.62, maxZ: z + 0.62, isRamp: false
      });
    }

    _addPosterPillar(x, y, z) {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.72, 2.95, 14),
        new THREE.MeshStandardMaterial({ map: this._createPillarPosterTexture(), roughness: 0.62 })
      );
      cyl.position.set(x, y + 1.55, z); cyl.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.78, 0.28, 14), this.matDarkFrame);
      cap.position.set(x, y + 3.12, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.84, 0.22, 14), this.matConcrete);
      base.position.set(x, y + 0.11, z);
      this.group.add(cyl, cap, base);

      this.colliders.push({
        minX: x - 0.78, maxX: x + 0.78, minY: y, maxY: y + 3.25, minZ: z - 0.78, maxZ: z + 0.78, isRamp: false
      });
    }

    _addMetroBench(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.72), this.matWoodCounter);
      seat.position.y = 0.48;
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.44, 0.10), this.matWoodCounter);
      back.position.set(0, 0.78, -0.32); back.rotation.x = -0.15;
      for (const lx of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.64), this.matMetal);
        leg.position.set(lx, 0.24, 0);
        grp.add(leg);
      }
      grp.add(seat, back);
      this.group.add(grp);

      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hw = isRot90 ? 0.42 : 1.65;
      const hd = isRot90 ? 1.65 : 0.42;
      this.colliders.push({
        minX: x - hw, maxX: x + hw, minY: y, maxY: y + 0.65, minZ: z - hd, maxZ: z + hd, isRamp: false
      });
    }

    _addTrashBin(x, y, z) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 8), this.matMetal);
      bin.position.set(x, y + 0.425, z);
      const top = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 10), this.matYellowSafety);
      top.rotation.x = Math.PI / 2; top.position.set(x, y + 0.85, z);
      this.group.add(bin, top);
    }

    _addPlanterBox(x, y, z) {
      this._addBox(x, y + 0.38, z, 2.2, 0.76, 2.2, this.matConcrete, 2.5);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.10, 1.85), this.matTrackBed);
      soil.position.set(x, y + 0.75, z);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), this.matShopGreen);
      bush.position.set(x, y + 1.25, z); bush.scale.set(1.1, 0.9, 1.1);
      this.group.add(soil, bush);
    }

    // =========================================================
    // SYSTEM ZBIJALNYCH ŚWIETLÓWEK I ELEMENTÓW PODSTAWOWYCH
    // =========================================================
    _addBreakableFixture(x, y, z, colorHex, intensity, distance, len = 3.6, flickers = false) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, len + 0.25), this.matMetal);
      const bulbMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, len), bulbMat);
      bulb.position.y = -0.10;
      grp.add(hood, bulb);
      this.group.add(grp);

      const light = new THREE.PointLight(colorHex, intensity, distance);
      light.position.set(x, y - 0.55, z);
      this.group.add(light);

      const entry = {
        kind: 'lamp',
        alive: true,
        hp: 10,
        pos: new THREE.Vector3(x, y - 0.10, z),
        radius: Math.max(1.1, len * 0.42),
        light,
        bulbMesh: bulb,
        baseIntensity: intensity,
        flickers,
        phase: Math.random() * 10
      };
      this.destructibles.push(entry);
      if (flickers) this.flickerLights.push(entry);
    }

    damageDestructible(item, damage, particles, audio) {
      if (!item || !item.alive) return false;
      item.hp -= damage;
      if (item.hp <= 0) {
        item.alive = false;
        if (item.light) {
          item.light.intensity = 0;
          item.light.userData.baseIntensity = 0;
        }
        if (item.bulbMesh) item.bulbMesh.material = this.matDarkBroken;
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xffe49e, 16, 8.5);
        if (audio && audio.playGlassBreak) audio.playGlassBreak(item.pos);
        return true;
      }
      return false;
    }

    _addVisualBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (mat && mat.map && tileMeters > 0) this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    }

    _addBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (mat && mat.map && tileMeters > 0) this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2,
        isRamp: false
      });
      return mesh;
    }

    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h);
        shape.closePath();
        const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        wedgeGeo.rotateY(-Math.PI / 2);
        const wedge = new THREE.Mesh(wedgeGeo, this.matConcrete);
        wedge.position.set(centerX + width / 2, yLow, centerZ);
        wedge.receiveShadow = true;
        this.group.add(wedge);
      }
      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.34 : 0.20;
      const deckGeo = new THREE.BoxGeometry(width + 0.04, deckH, hyp);
      this._applyBoxUV(deckGeo, width + 0.04, deckH, hyp, mat, 3.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.06), centerZ);
      deck.rotation.x = dir > 0 ? -angle : angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: centerX - width / 2, maxX: centerX + width / 2,
        minY: yLow, maxY: yHigh,
        minZ: centerZ - length / 2, maxZ: centerZ + length / 2,
        isRamp: true, openUnderneath, rampAxis: 'z', rampDir: dir
      });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#38d4ff', arrowHex = '#99ecff') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);
      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 1.52, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0x222933, metalness: 0.72, roughness: 0.38 })
      );
      padGroup.add(base);

      const discGeo = new THREE.CircleGeometry(1.28, 20);
      discGeo.rotateX(-Math.PI / 2);
      discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.10;
      padGroup.add(disc);

      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4);
        tipGeo.rotateX(Math.PI / 2);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshBasicMaterial({ color: arrowHex }));
        tip.position.set(0, 0.24, 1.25);
        padGroup.add(tip);
        padGroup.rotation.y = Math.atan2(boostX, boostZ);
      }

      this.group.add(padGroup);
      this.jumpPads.push({ x, y, z, radius: 1.5, boostY, boostX, boostZ });
    }

    _addTeleporter(x, y, z, dest) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.24, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x2a3340, metalness: 0.80, roughness: 0.32 })
      );
      gate.position.set(x, y + 1.6, z);
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x38d4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      portal.position.set(x, y + 1.6, z);
      this.group.add(portal);

      const light = new THREE.PointLight(0x38d4ff, 1.6, 14);
      light.position.set(x, y + 1.8, z);
      this.group.add(light);

      this.teleporters.push({ x, y, z, radius: 1.5, dest, portal });
    }

    _addBarrel(x, y, z) {
      const tex = this.tex.getBarrelTexture();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.5, 14),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
      );
      mesh.position.set(x, y + 0.75, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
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
        mesh.position.copy(pos);
        this.group.add(mesh);
        this.pickups.push({ mesh, type, value, pos: pos.clone(), active: true, timer: 0 });
      }
    }

    drawMinimap(ctx, w) {
      const half = this.mapSize / 2;
      const scale = w / this.mapSize;
      ctx.fillStyle = '#0d121a';
      ctx.fillRect(0, 0, w, w);

      // Tunele techniczne i komory maszynowni (X: ±43..±62)
      ctx.fillStyle = '#1d2430';
      ctx.fillRect((half - 54) * scale, (half - 68) * scale, 11 * scale, 136 * scale);
      ctx.fillRect((half + 43) * scale, (half - 68) * scale, 11 * scale, 136 * scale);
      ctx.fillRect((half - 62) * scale, (half - 16) * scale,  9 * scale,  32 * scale);
      ctx.fillRect((half + 53) * scale, (half - 16) * scale,  9 * scale,  32 * scale);

      // Pasaże handlowe, peron wyspowy i łączniki końcowe
      ctx.fillStyle = '#485260';
      ctx.fillRect((half - 40) * scale, (half - 84) * scale, 80 * scale, 168 * scale);

      // Zagłębione torowiska
      ctx.fillStyle = '#181c22';
      ctx.fillRect((half - 15.2) * scale, (half - 72) * scale, 5.2 * scale, 144 * scale);
      ctx.fillRect((half + 10.0) * scale, (half - 72) * scale, 5.2 * scale, 144 * scale);

      // 8 wagonów metra (4 + 4)
      ctx.fillStyle = '#2a6bb0';
      for (const cz of [-48, -30, -12, 6]) ctx.fillRect((half - 14.6) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);
      for (const cz of [-6, 12, 30, 48])   ctx.fillRect((half + 10.6) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);

      // Sklepy w pasażach parteru
      ctx.fillStyle = '#9c5c2e';
      ctx.fillRect((half - 39.0) * scale, (half - 30.5) * scale, 9.6 * scale, 13.0 * scale);
      ctx.fillRect((half - 39.0) * scale, (half + 17.5) * scale, 9.6 * scale, 13.0 * scale);
      ctx.fillStyle = '#2d8c68';
      ctx.fillRect((half + 29.4) * scale, (half - 30.5) * scale, 9.6 * scale, 13.0 * scale);
      ctx.fillRect((half + 29.4) * scale, (half + 17.5) * scale, 9.6 * scale, 13.0 * scale);

      // Górne antresole i 2 mostki przesiadkowe
      ctx.fillStyle = 'rgba(232, 185, 35, 0.34)';
      ctx.fillRect((half - 40) * scale, (half - 72) * scale, 80 * scale, 16 * scale);
      ctx.fillRect((half - 40) * scale, (half + 56) * scale, 80 * scale, 16 * scale);
      ctx.fillRect((half - 25) * scale, (half - 30.6) * scale, 50 * scale, 5.2 * scale);
      ctx.fillRect((half - 25) * scale, (half + 25.4) * scale, 50 * scale, 5.2 * scale);
    }

    update(dt, time, camPos = null) {
      // Migotanie zepsutych świetlówek w tunelach technicznych
      for (const f of this.flickerLights) {
        if (!f.alive) continue;
        const flick = Math.sin(time * 19 + f.phase) * Math.sin(time * 7.3 + f.phase * 2) > 0.78 ? 0.18 : 1.0;
        f.light.intensity = f.baseIntensity * flick;
        if (f.bulbMesh) f.bulbMesh.visible = flick > 0.5;
      }

      // Iskry na trzeciej szynie
      for (const s of this.thirdRailSparks) {
        s.mesh.visible = Math.sin(time * 16 + s.phase) > 0.86;
        s.mesh.rotation.y = time * 8;
      }

      // Miganie semaforów kolejowych SBL
      for (const b of this.ledBlinkers) {
        b.mesh.visible = Math.sin(time * b.rate + b.phase) > -0.35;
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

  Quake.MapMetro = MapMetro;
})();
