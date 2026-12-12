(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja / aktualizacja opisu rozbudowanej areny Stacja Metra '96 (Ultra)
  if (Quake.CONFIG && Quake.CONFIG.MAPS) {
    Quake.CONFIG.MAPS.metro = {
      id: 'metro',
      name: "Stacja Metra '96 (Ultra)",
      description: "Pełna podziemna stacja metra z lat 90.: szeroki peron z kioskami, kwietnikami, zegarami i tablicami LED, dwa 4-wagonowe pociągi, 10 otwartych lokali (Bar, VHS, Apteka, Kantor, Lotto, Serwis RTV, Bazar, Piekarnia, Kafejka NET-96, Bilard, Salon Gier, Muzyczny, Computex), strefa remontowa, food court, zbijalne witryny, monitory, automaty i skrzynki bezpieczników oraz mroczne tunele techniczne z wentylatorami i parą.",
      skyType: 'metro',
      fogColor: 0x0a0f18,
      fogDensity: 0.0112,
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
      this.destructibles = []; // Świetlówki, halogeny, szyby witryn, skrzynki bezpieczników, monitory CRT i automaty
      this.flickerLights = [];
      this.thirdRailSparks = [];
      this.ledBlinkers = [];
      this.spinningFans = [];  // Wielkie wentylatory wyciągowe w tunelach
      this.steamJets = [];     // Syczące wycieki pary z czerwonych rur
      this.staticScreens = []; // Śnieżące telewizory CRT w Serwisie RTV
      this._texCache = new Map();

      // 22 bezpieczne punkty spawnu (zweryfikowane z dala od sklepów, kolumn i rekwizytów)
      this.spawnPoints = [
        new THREE.Vector3(  0.0, 0.1, -30.0),
        new THREE.Vector3(  0.0, 0.1,  30.0),
        new THREE.Vector3( -4.2, 0.1, -12.0),
        new THREE.Vector3(  4.2, 0.1,  12.0),
        new THREE.Vector3(-23.0, 0.1, -40.0),
        new THREE.Vector3( 23.0, 0.1,  40.0),
        new THREE.Vector3(-23.0, 0.1,  36.0),
        new THREE.Vector3( 23.0, 0.1, -36.0),
        new THREE.Vector3(-21.5, 0.1,   0.0),
        new THREE.Vector3( 21.5, 0.1,   0.0),
        new THREE.Vector3(-48.5, 0.1, -30.0),
        new THREE.Vector3( 48.5, 0.1,  30.0),
        new THREE.Vector3(-48.5, 0.1,  28.0),
        new THREE.Vector3( 48.5, 0.1, -28.0),
        new THREE.Vector3(  0.0, 5.5, -59.0),
        new THREE.Vector3(  0.0, 5.5,  59.0),
        new THREE.Vector3(-28.5, 5.5,   4.0),
        new THREE.Vector3( 28.5, 5.5,  -4.0),
        new THREE.Vector3(  0.0, 5.5, -28.0),
        new THREE.Vector3(  0.0, 5.5,  28.0),
        new THREE.Vector3(-28.5, 5.5, -28.0),
        new THREE.Vector3( 28.5, 5.5,  28.0)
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
    // PROCEDURALNE TEKSTURY KLIMATU METRA '96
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

    _createHazardStripeTexture(colA = '#e8b923', colB = '#181b20') {
      return this._cachedTex(`hazard_${colA}_${colB}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = colA; ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = colB;
        for (let i = -128; i < 256; i += 32) {
          ctx.beginPath();
          ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0);
          ctx.lineTo(i + 144, 128); ctx.lineTo(i + 128, 128);
          ctx.closePath(); ctx.fill();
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

    _createShopShelfTexture(theme = 'vhs') {
      return this._cachedTex(`shelf_${theme}`, () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = theme === 'pharmacy' ? '#d8e8e6' : (theme === 'music' ? '#1c1512' : '#181a24');
        ctx.fillRect(0, 0, 256, 256);

        const palette = theme === 'pharmacy'
          ? ['#ffffff', '#44d499', '#38a6ff', '#f7d154', '#e85d75', '#d0f0ec']
          : (theme === 'bakery'
            ? ['#d98b32', '#c46c22', '#e8b058', '#8f4b18', '#f2d085', '#a6531c']
            : (theme === 'music'
              ? ['#ffd166', '#ef476f', '#118ab2', '#06d6a0', '#e0a924', '#c9d6df', '#9b5de5']
              : ['#e63946', '#4cc9f0', '#f72585', '#ffd166', '#7209b7', '#06d6a0', '#ff9f1c']));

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

    _createDepartureBoardTexture(destLine, mins1, mins2) {
      return this._cachedTex(`dep_${destLine}_${mins1}_${mins2}`, () => {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0c1018'; ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#38465a'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 506, 122);
        ctx.fillStyle = '#182b44'; ctx.fillRect(8, 8, 496, 30);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`LINIA M1  |  KIERUNEK: ${destLine}`, 18, 29);
        ctx.fillStyle = '#ffd238'; ctx.textAlign = 'right';
        ctx.fillText('21:37', 494, 29);

        ctx.font = 'bold 28px monospace'; ctx.textAlign = 'left';
        ctx.fillStyle = '#ffaa28'; ctx.fillText(`1. ${destLine}`, 18, 76);
        ctx.textAlign = 'right'; ctx.fillStyle = '#66ff99'; ctx.fillText(`${mins1} MIN`, 494, 76);

        ctx.font = 'bold 24px monospace'; ctx.textAlign = 'left';
        ctx.fillStyle = '#d98820'; ctx.fillText(`2. ${destLine} (SKŁAD 81-717)`, 18, 110);
        ctx.textAlign = 'right'; ctx.fillText(`${mins2} MIN`, 494, 110);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createClockFaceTexture() {
      return this._cachedTex('metro_clock_face', () => {
        const c = document.createElement('canvas');
        c.width = 192; c.height = 192;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#161b24'; ctx.fillRect(0, 0, 192, 192);
        ctx.fillStyle = '#f2f6fa';
        ctx.beginPath(); ctx.arc(96, 96, 82, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1a2738'; ctx.lineWidth = 7; ctx.stroke();

        for (let h = 0; h < 12; h++) {
          const a = (h / 12) * Math.PI * 2;
          ctx.strokeStyle = '#11161f';
          ctx.lineWidth = h % 3 === 0 ? 5 : 2.5;
          ctx.beginPath();
          ctx.moveTo(96 + Math.cos(a) * 62, 96 + Math.sin(a) * 62);
          ctx.lineTo(96 + Math.cos(a) * 76, 96 + Math.sin(a) * 76);
          ctx.stroke();
        }
        // Wskazówki (21:37)
        ctx.strokeStyle = '#11161f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(96, 96); ctx.lineTo(54, 82); ctx.stroke();
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(96, 96); ctx.lineTo(72, 152); ctx.stroke();
        ctx.strokeStyle = '#d92626'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(96, 96); ctx.lineTo(148, 60); ctx.stroke();
        ctx.fillStyle = '#d92626'; ctx.beginPath(); ctx.arc(96, 96, 6, 0, Math.PI * 2); ctx.fill();

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createPosterTexture(variant = 0) {
      return this._cachedTex(`poster_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 384;
        const ctx = c.getContext('2d');
        const themes = [
          { bg1: '#8c1018', bg2: '#2e0608', acc: '#ffd238', top: 'NOWOŚĆ 1996!', big: 'CARGO', big2: 'COLA', foot: 'ORZEŹWIENIE NA STACJI!' },
          { bg1: '#102854', bg2: '#071228', acc: '#44f0ff', top: 'COMPUTEX 486 DX', big: 'PC 66MHz', big2: '8 MB RAM', foot: 'RATY 0% • GALERIA WSCHODNIA' },
          { bg1: '#2a0f4a', bg2: '#0d061a', acc: '#ff55cc', top: 'KLUB PODZIEMIE', big: 'TECHNO', big2: 'RAVE 96', foot: 'SOBOTA 22:00 • GALERIA E' },
          { bg1: '#123d28', bg2: '#081b12', acc: '#66ff99', top: 'METRO WARSZAWSKIE', big: 'LINIA M1', big2: 'KABATY', foot: 'KASUJ BILET PRZED BRAMKĄ' },
          { bg1: '#4a2c0c', bg2: '#1a0e04', acc: '#ff9922', top: 'BAR PRZY PERONIE', big: 'GORĄCE', big2: 'ZAPIEKANKI', foot: 'SER + PIECZARKI • 3,50 ZŁ' },
          { bg1: '#524408', bg2: '#1a1504', acc: '#ffe040', top: 'KUMULACJA W SOBOTĘ!', big: 'DUŻY', big2: 'LOTEK', foot: 'KOLEKTURA • PASAŻ ZACHODNI' }
        ];
        const th = themes[variant % themes.length];
        const g = ctx.createLinearGradient(0, 0, 0, 384);
        g.addColorStop(0, th.bg1); g.addColorStop(1, th.bg2);
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 384);

        ctx.fillStyle = th.acc; ctx.globalAlpha = 0.22;
        ctx.beginPath(); ctx.arc(128, 178, 92, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1.0;

        ctx.strokeStyle = th.acc; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 236, 364);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
        ctx.fillText(th.top, 128, 56);
        ctx.fillStyle = th.acc; ctx.font = 'bold 40px sans-serif'; ctx.fillText(th.big, 128, 166);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(th.big2, 128, 214);
        ctx.fillStyle = th.acc; ctx.fillRect(28, 254, 200, 4);
        ctx.fillStyle = '#e8f0fa'; ctx.font = 'bold 14px monospace'; ctx.fillText(th.foot, 128, 304);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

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

    _createKantorRatesTexture() {
      return this._cachedTex('kantor_rates', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0f131a'; ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#e8b923'; ctx.fillRect(0, 0, 256, 46);
        ctx.fillStyle = '#12151a'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
        ctx.fillText('KANTOR', 128, 32);
        const rows = [['USD', '2.68', '2.74'], ['DEM', '1.76', '1.81'], ['GBP', '4.12', '4.22'], ['CHF', '2.15', '2.21'], ['FRF', '0.51', '0.54']];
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

    _createVendingFrontTexture(variant = 'red') {
      return this._cachedTex(`vend_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 256;
        const ctx = c.getContext('2d');
        const isRed = variant === 'red';
        ctx.fillStyle = isRed ? '#b81d24' : '#185496';
        ctx.fillRect(0, 0, 128, 256);
        ctx.fillStyle = isRed ? '#ff4438' : '#38c8ff';
        ctx.fillRect(10, 12, 108, 126);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(isRed ? 'COLA' : 'SODA', 64, 62);
        ctx.font = 'bold 16px monospace';
        ctx.fillText(isRed ? "CARGO '96" : 'ZIMNA!', 64, 92);
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = '#18202c'; ctx.fillRect(16, 148 + r * 14, 60, 10);
          ctx.fillStyle = r % 2 === 0 ? '#66ff99' : '#ffd238';
          ctx.fillRect(82, 148 + r * 14, 28, 10);
        }
        ctx.fillStyle = '#0e1218'; ctx.fillRect(18, 210, 92, 34);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createArcadeScreenTexture(variant = 0) {
      return this._cachedTex(`arcade_${variant}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#070a18'; ctx.fillRect(0, 0, 128, 128);
        const cols = ['#ff3864', '#38e8ff', '#ffd238', '#66ff88'];
        const mainC = cols[variant % cols.length];
        ctx.strokeStyle = mainC; ctx.lineWidth = 3; ctx.strokeRect(6, 6, 116, 116);
        ctx.fillStyle = mainC;
        for (let i = 0; i < 6; i++) ctx.fillRect(18 + i * 16, 24 + (i % 2) * 14, 10, 10);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
        ctx.fillText(variant % 2 === 0 ? 'INSERT COIN' : 'HIGH SCORE', 64, 78);
        ctx.fillStyle = '#ffd238'; ctx.fillText('1P  99400', 64, 104);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createCrtScreenTexture(mode = 'dos') {
      return this._cachedTex(`crt_${mode}`, () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 96;
        const ctx = c.getContext('2d');
        if (mode === 'static') {
          for (let y = 0; y < 96; y += 4) {
            for (let x = 0; x < 128; x += 4) {
              const v = Math.floor(this._hash(x, y, 31) * 230);
              ctx.fillStyle = `rgb(${v},${v},${v})`;
              ctx.fillRect(x, y, 4, 4);
            }
          }
          ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 38, 128, 20);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
          ctx.fillText('NO SIGNAL', 64, 52);
        } else if (mode === 'bars') {
          const bars = ['#e6e6e6', '#e6d824', '#24d8e6', '#24e646', '#d824e6', '#e62424', '#2438e6'];
          bars.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(i * 19, 0, 19, 96); });
        } else {
          ctx.fillStyle = '#071b2e'; ctx.fillRect(0, 0, 128, 96);
          ctx.fillStyle = '#185496'; ctx.fillRect(0, 0, 128, 16);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10px monospace'; ctx.fillText('NET-96  BROWSER', 6, 12);
          ctx.fillStyle = '#44ff88';
          ctx.fillText('C:\\> CONNECT 28.8k', 6, 34);
          ctx.fillText('OK  PING 48ms', 6, 50);
          ctx.fillStyle = '#5ce8ff';
          ctx.fillText('WWW.METRO96.PL', 6, 72);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createPillarPosterTexture() {
      return this._cachedTex('pillar_posters', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#3b4048'; ctx.fillRect(0, 0, 256, 256);
        const patches = [
          [8, 12, 74, 96, '#e8b923', 'ROCK'], [92, 18, 76, 88, '#c9302c', 'CYRK'],
          [178, 10, 70, 102, '#2d7ab8', 'KINO'], [14, 122, 82, 116, '#2e8b57', 'TARGI'],
          [106, 118, 68, 120, '#8e44ad', 'KLUB'], [182, 124, 66, 112, '#d96b27', 'GIEŁDA']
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
    // GŁÓWNA METODA BUDOWY STACJI METRA '96 (ULTRA EDITION)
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
      this.matHazard = new THREE.MeshStandardMaterial({ map: this._createHazardStripeTexture('#e8b923', '#191d24'), roughness: 0.52, metalness: 0.35 });
      this.matRoadBarrier = new THREE.MeshStandardMaterial({ map: this._createHazardStripeTexture('#d92b24', '#f2f4f7'), roughness: 0.58, metalness: 0.12 });
      this.matTrainBody = new THREE.MeshStandardMaterial({ map: this._createSubwayLiveryTexture(), roughness: 0.42, metalness: 0.52 });
      this.matTrainRoof = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72, metalness: 0.45 });
      this.matTrainInterior = new THREE.MeshStandardMaterial({ color: 0xbec4c9, roughness: 0.58, metalness: 0.22 });
      this.matTrainSeat = new THREE.MeshStandardMaterial({ color: 0x8a2c24, roughness: 0.76, metalness: 0.06 });
      this.matGlass = new THREE.MeshStandardMaterial({ color: 0x7cb0cc, roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.36 });
      this.matEscGlass = new THREE.MeshStandardMaterial({ color: 0x6ba6c4, roughness: 0.10, metalness: 0.48, transparent: true, opacity: 0.42 });
      this.matRailSteel = new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: 0.24, metalness: 0.90 });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.62, metalness: 0.40 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83024, roughness: 0.45, metalness: 0.48 });
      this.matNeonCyan = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
      this.matNeonAmber = new THREE.MeshBasicMaterial({ color: 0xffb340 });
      this.matNeonGreen = new THREE.MeshBasicMaterial({ color: 0x44ff88 });
      this.matNeonPink = new THREE.MeshBasicMaterial({ color: 0xff55cc });
      this.matNeonRed = new THREE.MeshBasicMaterial({ color: 0xff3028 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xdff7ff });
      this.matSkyGlow = new THREE.MeshBasicMaterial({ color: 0x7ec8ff });
      this.matDarkBroken = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.30 });
      this.matEscStep = new THREE.MeshStandardMaterial({ color: 0x323842, roughness: 0.55, metalness: 0.68 });

      // Materiały kiosków, sklepów i wyposażenia
      this.matRuchBlue = new THREE.MeshStandardMaterial({ color: 0x1a508b, roughness: 0.46, metalness: 0.38 });
      this.matShopGreen = new THREE.MeshStandardMaterial({ color: 0x1e6b52, roughness: 0.48, metalness: 0.30 });
      this.matShopRed = new THREE.MeshStandardMaterial({ color: 0x8f2424, roughness: 0.52, metalness: 0.26 });
      this.matShopPurple = new THREE.MeshStandardMaterial({ color: 0x3c225c, roughness: 0.44, metalness: 0.36 });
      this.matShopCream = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.55, metalness: 0.14 });
      this.matShopYellow = new THREE.MeshStandardMaterial({ color: 0xc99c1d, roughness: 0.50, metalness: 0.24 });
      this.matShopTeal = new THREE.MeshStandardMaterial({ color: 0x1b5c6e, roughness: 0.48, metalness: 0.32 });
      this.matWoodCounter = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.72, metalness: 0.08 });
      this.matBeigePC = new THREE.MeshStandardMaterial({ color: 0xc8c0a8, roughness: 0.62, metalness: 0.12 });
      this.matPoolFelt = new THREE.MeshStandardMaterial({ color: 0x1b7a44, roughness: 0.88, metalness: 0.02 });
      this.matDarkFrame = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.48, metalness: 0.72 });
      this.matPhoneBlue = new THREE.MeshStandardMaterial({ color: 0x1d5ca0, roughness: 0.40, metalness: 0.52 });
      this.matPalletWood = new THREE.MeshStandardMaterial({ color: 0x8a6842, roughness: 0.86, metalness: 0.04 });
      this.matCopperCoil = new THREE.MeshStandardMaterial({ color: 0xb86d35, roughness: 0.38, metalness: 0.82 });
      this.matSteam = new THREE.MeshBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.30, depthWrite: false });

      this.flowerMats = [
        new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: 0xffd238, roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: 0xd65db1, roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: 0xff7b29, roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.72 })
      ];

      // =========================================================
      // 1. PŁYTA STACJI, PERONY, PASAŻE I RAMPY (ZERO DZIUR!)
      // =========================================================
      this._addBox(0, -1.9, 0, 132.0, 1.0, 170.0, this.matTrackBed, 5.0);
      // Centralny peron wyspowy (X: -10..+10, Z: -72..+72)
      this._addBox(0, -0.7, 0, 20.0, 1.4, 144.0, this.matPlatformTile, 4.0);
      this._addVisualBox(-9.55, 0.02, 0, 0.42, 0.03, 143.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 9.55, 0.02, 0, 0.42, 0.03, 143.0, this.matYellowSafety, 2.0);

      // Pasaże handlowe parteru (X: -40.2..-15.2 oraz +15.2..+40.2, Z: -72..+72)
      this._addBox(-27.7, -0.7, 0, 25.0, 1.4, 144.0, this.matPassageTile, 4.0);
      this._addBox( 27.7, -0.7, 0, 25.0, 1.4, 144.0, this.matPassageTile, 4.0);
      this._addVisualBox(-15.6, 0.02, 0, 0.38, 0.03, 143.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 15.6, 0.02, 0, 0.38, 0.03, 143.0, this.matYellowSafety, 2.0);

      // Pełne łączniki końcowe hali za peronami (X: -40.2..+40.2, Z: -84..-72 i +72..+84)
      this._addBox(0, -0.7, -78.0, 80.4, 1.4, 12.0, this.matConcrete, 4.5);
      this._addBox(0, -0.7,  78.0, 80.4, 1.4, 12.0, this.matConcrete, 4.5);

      // Rampy techniczne na pełną szerokość torowisk (Z: ±64..±72)
      for (const tx of [-12.6, 12.6]) {
        this._addRampZ(tx, -1.4, 0.0, -68.0, 5.2, 8.0, -1, this.matMetal, false);
        this._addRampZ(tx, -1.4, 0.0,  68.0, 5.2, 8.0,  1, this.matMetal, false);
      }

      // 2. SZYNY, SEMAFORY I PORTALE TUNELI
      this._buildRailTracks();

      // 3. DWA 4-WAGONOWE POCIĄGI METRA (8 WAGONÓW)
      this._buildSubwayTrain(-12.6, [-48, -30, -12, 6]);
      this._buildSubwayTrain( 12.6, [-6,  12,  30, 48]);

      // 4. PERON CENTRALNY (KIOSKI, ZEGARY, TABLICE, KWIETNIKI, DUŻO ŁAWEK, WÓZKI)
      this._buildPlatformDetails();

      // 5. PASAŻE PARTERU + ŁĄCZNIKI KOŃCOWE (8 LOKALI PARTEROWYCH, STREFA REMONTOWA, PRZECHOWALNIA, ROWERY)
      this._buildGroundShopsAndPassages();

      // 6. PIĘTRO: ANTRESOLE, FOOD COURT, WYJŚCIA NA MIASTO, 6 SCHODÓW Z PEŁNYMI BALUSTRADAMI, 6 LOKALI GÓRNYCH, MOSTKI
      this._buildMezzanineAndEscalators();

      // 7. TUNELE TECHNICZNE I MASZYNOWNIE (ŚLUZY, WENTYLATORY, POMOSTY KABLOWE, TRANSFORMATOR, PARA, BEZPIECZNIKI)
      this._buildServiceTunnels();

      // 8. SKLEPIENIE I 16 ZBIJALNYCH ŚWIETLÓWEK (+ 2 HALOGENY BUDOWLANE)
      this._buildVaultAndLights();

      // 9. WYRZUTNIE KIERUNKOWE (10 SZT.) I TELEPORTERY W TUNELACH (2 SZT.)
      this._addJumpPad(-20.5, 0.08, -19.5, 18.8, -5.8,  0.0, '#38d4ff', '#99ecff');
      this._addJumpPad( 20.5, 0.08,  19.5, 18.8,  5.8,  0.0, '#38d4ff', '#99ecff');
      this._addJumpPad(-20.5, 0.08,  36.0, 15.0,  6.2,  0.0, '#ff9914', '#ffcc55');
      this._addJumpPad( 20.5, 0.08, -36.0, 15.0, -6.2,  0.0, '#ff9914', '#ffcc55');
      this._addJumpPad(  0.0, 0.08, -75.0, 19.6,  0.0,  7.0, '#a84dff', '#e0aaff');
      this._addJumpPad(  0.0, 0.08,  75.0, 19.6,  0.0, -7.0, '#a84dff', '#e0aaff');
      this._addJumpPad(-12.6,-1.32,  46.0, 15.8,  0.0, -8.0, '#ff9914', '#ffcc55');
      this._addJumpPad( 12.6,-1.32, -46.0, 15.8,  0.0,  8.0, '#ff9914', '#ffcc55');
      this._addJumpPad( -4.2, 0.08, -21.5, 19.2,  0.0, -5.2, '#38d4ff', '#99ecff');
      this._addJumpPad(  4.2, 0.08,  21.5, 19.2,  0.0,  5.2, '#38d4ff', '#99ecff');

      this._addTeleporter(-51.5, 0.1, -60.0, new THREE.Vector3( 29.0, 6.0,  42.0));
      this._addTeleporter( 51.5, 0.1,  60.0, new THREE.Vector3(-29.0, 6.0, -42.0));

      // 10. BECZKI WYBUCHOWE TNT (18 SZT.)
      const barrelCoords = [
        [ -5.0, 0.0, -20.0], [  5.0, 0.0,  20.0],
        [-21.0, 0.0,  -8.0], [ 21.0, 0.0,   8.0],
        [-27.0, 0.0, -44.0], [ 27.0, 0.0,  44.0],
        [-27.0, 0.0,  44.0], [ 27.0, 0.0, -44.0],
        [-19.5, 0.0, -77.0], [ 19.5, 0.0,  77.0],
        [-49.0, 0.0, -24.0], [ 49.0, 0.0,  24.0],
        [-56.0, 0.0,   4.0], [ 56.0, 0.0,  -4.0],
        [  0.0, 5.4, -58.5], [  0.0, 5.4,  58.5],
        [-28.5, 5.4,  -2.0], [ 28.5, 5.4,   2.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // 11. CZYTELNE BONUSY 3D (28 SZT.)
      this._addPickup('quad',   15, new THREE.Vector3(  0.0, 1.45,   0.0)); // Podium Quad
      this._addPickup('health', 25, new THREE.Vector3(-12.6, 0.85, -30.0)); // Pociąg W
      this._addPickup('health', 25, new THREE.Vector3( 12.6, 0.85,  30.0)); // Pociąg E
      this._addPickup('ammo',   25, new THREE.Vector3(-12.6, 0.85,   6.0)); // Pociąg W (S)
      this._addPickup('ammo',   25, new THREE.Vector3( 12.6, 0.85,  -6.0)); // Pociąg E (N)
      this._addPickup('armor',  50, new THREE.Vector3(-12.6, 3.45, -12.0)); // Dach pociągu W
      this._addPickup('armor',  50, new THREE.Vector3( 12.6, 3.45,  12.0)); // Dach pociągu E
      this._addPickup('health', 50, new THREE.Vector3( 32.0, 0.85, -26.0)); // Apteka Metro-Med
      this._addPickup('health', 25, new THREE.Vector3(-31.5, 0.85, -26.0)); // Bar Zapiekanki
      this._addPickup('ammo',   30, new THREE.Vector3(-32.0, 0.85,  26.0)); // Sklep VHS
      this._addPickup('armor',  25, new THREE.Vector3( 31.5, 0.85,  26.0)); // Kantor
      this._addPickup('ammo',   30, new THREE.Vector3( 32.0, 0.85, -60.0)); // Serwis RTV & Xero
      this._addPickup('health', 25, new THREE.Vector3(-32.0, 0.85,  60.0)); // Sklep Bazar '96
      this._addPickup('armor',  50, new THREE.Vector3( 34.5, 0.85,  60.0)); // Sklep w remoncie (wejście kucając pod kratą!)
      this._addPickup('armor',  50, new THREE.Vector3( 33.5, 6.20,  12.0)); // Salon Gier Arcade
      this._addPickup('health', 25, new THREE.Vector3(-33.5, 6.20, -12.0)); // Piekarnia Pączek
      this._addPickup('ammo',   30, new THREE.Vector3(-33.5, 6.20,  16.0)); // Kafejka NET-96
      this._addPickup('health', 50, new THREE.Vector3( 33.5, 6.20, -16.0)); // Klub Bilardowy
      this._addPickup('ammo',   30, new THREE.Vector3(-33.5, 6.20, -40.0)); // Sklep Muzyczny / Księgarnia
      this._addPickup('armor',  25, new THREE.Vector3( 33.5, 6.20,  40.0)); // Sklep Computex '96
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0, 6.20, -28.0)); // Mostek Północny
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0, 6.20,  28.0)); // Mostek Południowy
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20, -64.0)); // Antresola N
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20,  64.0)); // Antresola S
      this._addPickup('health', 50, new THREE.Vector3(-58.0, 2.95,   0.0)); // Pomost kablowy Maszynowni W!
      this._addPickup('health', 50, new THREE.Vector3( 58.0, 2.95,   0.0)); // Pomost kablowy Maszynowni E!
      this._addPickup('ammo',   30, new THREE.Vector3(-49.0, 0.85,  42.0)); // Tunel Techniczny W
      this._addPickup('ammo',   30, new THREE.Vector3( 49.0, 0.85, -42.0)); // Tunel Techniczny E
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

        for (const sz of [-56, 56]) {
          const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkMat);
          sp.position.set(tx + (tx < 0 ? 1.85 : -1.85), -1.04, sz);
          this.group.add(sp);
          this.thirdRailSparks.push({ mesh: sp, phase: Math.random() * 10 });
        }

        for (const sz of [-1, 1]) {
          const pz = sz * 83.4;
          this._addVisualBox(tx, 2.3, pz, 5.8, 5.2, 0.5, this.matDarkBroken, 0);
          this._addVisualBox(tx, 5.0, pz - sz * 0.15, 6.6, 0.55, 0.8, this.matYellowSafety, 2.0);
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

        this._addBox(cx, -0.72, cz, carW - 0.3, 1.32, carLen - 0.4, this.matTrackBed, 3.5);
        this._addBox(cx, -0.04, cz, carW, 0.10, carLen, this.matTrainInterior, 3.0);
        this._addBox(cx, 2.57, cz, carW + 0.06, 0.22, carLen, this.matTrainRoof, 3.5);
        for (const dz of [-5.2, 0, 5.2]) {
          this._addVisualBox(cx, 2.75, cz + dz, 1.6, 0.14, 1.2, this.matMetal, 2.0);
        }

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
            const stepX = sx < 0 ? (cx - carW / 2 - 0.35) : (cx + carW / 2 + 0.35);
            this._addBox(stepX, -0.05, dMid, 0.78, 0.12, 2.45, this.matMetal, 2.0);
          }
        }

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
    // 4. CENTRALNY PERON WYSPOWY: KIOSKI, KWIETNIKI, DUŻO ŁAWEK,
    //    ZEGARY STACYJNE, TABLICE KIERUNKOWE I WÓZKI SPRZĄTAJĄCE
    // =========================================================
    _buildPlatformDetails() {
      // 1. Centralne podium pod Quad Damage (X=0, Z=0)
      this._addBox(0, 0.20, 0, 5.6, 0.40, 5.6, this.matMarblePillar, 3.0);
      this._addBox(0, 0.44, 0, 3.6, 0.16, 3.6, this.matMetal, 2.5);
      this._addVisualBox(0, 0.53, 0, 2.5, 0.04, 2.5, this.matNeonCyan, 0);

      // 2. Monumentalne marmurowe kolumny z neonowymi opaskami (X = ±7.2)
      for (const px of [-7.2, 7.2]) {
        for (const pz of [-36, -24, -12, 0, 12, 24, 36]) {
          this._addBox(px, 5.5, pz, 1.5, 11.0, 1.5, this.matMarblePillar, 3.5);
          this._addVisualBox(px, 0.28, pz, 1.72, 0.56, 1.72, this.matMetal, 2.0);
          this._addVisualBox(px, 3.90, pz, 1.60, 0.16, 1.60, this.matNeonCyan, 0);
        }
      }

      // 3. TABLICE ODJAZDÓW LED, SZYLDY KIERUNKOWE I DUŻE ZEGARY STACYJNE!
      const depKabaty = new THREE.MeshBasicMaterial({ map: this._createDepartureBoardTexture('KABATY', 2, 6) });
      const depMlociny = new THREE.MeshBasicMaterial({ map: this._createDepartureBoardTexture('MŁOCINY', 1, 5) });
      const stationSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture("STACJA METRA '96", '#142640', '#ffffff', '#e8b923')
      });
      const dirSignN = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('↑ WYJŚCIE A • AL. JEROZOLIMSKIE', '#143824', '#66ff99', '#ffffff')
      });
      const dirSignS = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('↑ PRZESIADKA • AUTOBUSY / TRAMWAJE', '#142640', '#5ce8ff', '#ffd238')
      });

      for (const sz of [-18, 18]) {
        this._addVisualBox(0, 4.85, sz, 5.4, 0.95, 0.24, stationSign, 0);
        this._addVisualBox(-2.2, 7.8, sz, 0.10, 5.6, 0.10, this.matDarkFrame, 0);
        this._addVisualBox( 2.2, 7.8, sz, 0.10, 5.6, 0.10, this.matDarkFrame, 0);
        this._addVisualBox(-9.2, 4.35, sz, 4.4, 1.10, 0.28, depKabaty, 0);
        this._addVisualBox( 9.2, 4.35, sz, 4.4, 1.10, 0.28, depMlociny, 0);
      }
      this._addVisualBox(0, 4.75, -38.5, 6.2, 0.78, 0.20, dirSignN, 0);
      this._addVisualBox(0, 4.75,  38.5, 6.2, 0.78, 0.20, dirSignS, 0);

      // 3 podwieszane dwustronne ZEGARY STACYJNE nad peronem!
      for (const cz of [-36, 0, 36]) {
        this._addStationClock(0, 6.9, cz);
      }

      // 4. KIOSK PRASOWY "RUCH" (Z = +16), BUDKA INFORMACJI (Z = -16),
      //    KIOSK "HOT-DOG & KEBAB" (Z = -68) i KIOSK "KAWA & GOFRY" (Z = +68)
      this._addRuchKiosk(0.0, 0.0, 16.0, 0);
      this._addStationBooth(0.0, 0.0, -16.0, 'INFORMACJA / DYŻURNY');
      this._addSnackKiosk(0.0, 0.0, -68.0, 0, "HOT-DOG • KEBAB '96", '#7a1f1b', '#ffd238');
      this._addSnackKiosk(0.0, 0.0,  68.0, Math.PI, "KAWA • GOFRY • LODY", '#4d2b12', '#ffe082');

      // Barierki kolejki z taśmą przy Informacji i Kiosku RUCH + wózki sprzątające!
      this._addQueueStanchions(-2.8, 0.0, -16.0, 3.6, true);
      this._addQueueStanchions( 2.8, 0.0,  16.0, 3.6, true);
      this._addCleaningCart(3.4, 0.0, -12.5, 0.4);
      this._addCleaningCart(-4.4, 0.0,  34.5, -0.5);

      // 5. CITYLIGHTY REKLAMOWE NA PERONIE (4 szt.) + SŁUPY OGŁOSZENIOWE (2 szt.)
      this._addCitylight(-3.2, 0.0, -32.0, 0, 0);
      this._addCitylight( 3.2, 0.0,  32.0, 0, 1);
      this._addCitylight( 3.2, 0.0,  -8.0, Math.PI / 2, 2);
      this._addCitylight(-3.2, 0.0,   8.0, Math.PI / 2, 4);
      this._addPosterPillar(0.0, 0.0, -58.5);
      this._addPosterPillar(0.0, 0.0,  58.5);

      // 6. ROZBUDOWANA LICZBA ŁAWEK NA PERONIE CENTRALNYM (16 ławek!)
      for (const lz of [-24, -16, -8, 8, 16, 24]) {
        this._addMetroBench(-5.6, 0.0, lz, Math.PI / 2);
        this._addMetroBench( 5.6, 0.0, lz, -Math.PI / 2);
      }
      this._addMetroBench( 5.6, 0.0, -32.0, -Math.PI / 2);
      this._addMetroBench(-5.6, 0.0,  32.0,  Math.PI / 2);
      this._addMetroBench( 0.0, 0.0, -37.0,  0);
      this._addMetroBench( 0.0, 0.0,  37.0,  Math.PI);

      // 7. DONICE Z KOLOROWYMI KWIATAMI WZDŁUŻ CAŁEGO PERONU (14 donic na peronie centralnym!)
      const platFlowers = [
        [-4.8, -4.6], [4.8, -4.6], [-4.8, 4.6], [4.8, 4.6],
        [-5.2, -28.0], [5.2, -28.0], [-5.2, 28.0], [5.2, 28.0],
        [-3.0, -44.0], [3.0, -44.0], [-3.0, 44.0], [3.0, 44.0],
        [-6.6, -63.0], [6.6, -63.0], [-6.6, 63.0], [6.6, 63.0]
      ];
      platFlowers.forEach(([fx, fz], idx) => this._addFlowerPlanter(fx, 0.0, fz, idx));

      // Kosze na śmieci na peronie
      for (const tz of [-34, -20, -10, 10, 20, 34]) {
        this._addTrashBin(-7.8, 0.0, tz);
        this._addTrashBin( 7.8, 0.0, tz);
      }
    }

    // =========================================================
    // 5. PASAŻE HANDLOWE PARTERU (8 LOKALI + STREFA REMONTOWA + PRZECHOWALNIA)
    // =========================================================
    _buildGroundShopsAndPassages() {
      // --- ZACHODNI PASAŻ HANDLOWY (X: -40 .. -15.2) ---
      // 1. KOLEKTURA LOTTO / POCZTA '96 (NW: X=-34.2, Z=-60)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: -60.0, w: 9.6, d: 11.5, h: 3.8, faceDir: 1,
        wallMat: this.matShopYellow, floorMat: this.matPlatformTile,
        signText: "KOLEKTURA LOTTO • POCZTA '96", signBg: '#1c2b4a', signFg: '#ffe040', neonMat: this.matNeonAmber,
        shelfTheme: 'pharmacy', hasCounter: true, hasLottoDesk: true, breakableWindows: true, roofClimbSide: -1
      });

      // 2. BAR "ZAPIEKANKI '96" (X=-34.2, Z=-24)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: -26.0, w: 9.6, d: 12.0, h: 3.8, faceDir: 1,
        wallMat: this.matShopRed, floorMat: this.matCheckerFloor,
        signText: "BAR METRO • ZAPIEKANKI '96", signBg: '#421210', signFg: '#ffd238', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, hasStools: true, breakableWindows: true, roofClimbSide: -1
      });

      // 3. SKLEP "VIDEO VHS / GRY" (X=-34.2, Z=+24)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: 26.0, w: 9.6, d: 12.0, h: 3.8, faceDir: 1,
        wallMat: this.matShopPurple, floorMat: this.matPlatformTile,
        signText: "VIDEO VHS • KASETY • GRY", signBg: '#22103d', signFg: '#66f2ff', neonMat: this.matNeonPink,
        shelfTheme: 'vhs', hasCounter: true, breakableWindows: true, roofClimbSide: 1
      });

      // 4. SKLEP SPORTOWY / ODZIEŻOWY "BAZAR '96" (SW: X=-34.2, Z=+60)
      this._addShopPavilion({
        x: -34.2, y: 0.0, z: 60.0, w: 9.6, d: 11.5, h: 3.8, faceDir: 1,
        wallMat: this.matShopTeal, floorMat: this.matPassageTile,
        signText: "BAZAR '96 • ODZIEŻ • SPORT", signBg: '#0e2d3b', signFg: '#5ce8ff', neonMat: this.matNeonCyan,
        shelfTheme: 'vhs', hasCounter: false, hasClothingRacks: true, breakableWindows: true, roofClimbSide: 1
      });

      this._addRuchKiosk(-26.0, 0.0, -48.0, Math.PI / 2);

      // --- WSCHODNI PASAŻ HANDLOWY (X: +15.2 .. +40) ---
      // 5. PUNKT XERO / SERWIS RTV & VIDEO (NE: X=+34.2, Z=-60) ze ścianą zbijalnych TV CRT!
      this._addShopPavilion({
        x: 34.2, y: 0.0, z: -60.0, w: 9.6, d: 11.5, h: 3.8, faceDir: -1,
        wallMat: this.matRuchBlue, floorMat: this.matPlatformTile,
        signText: "SERWIS RTV • VIDEO • XERO", signBg: '#101d38', signFg: '#66f0ff', neonMat: this.matNeonCyan,
        shelfTheme: 'vhs', hasCounter: false, hasRtvWall: true, breakableWindows: true, roofClimbSide: -1
      });

      // 6. APTEKA "METRO-MED" (X=+34.2, Z=-24)
      this._addShopPavilion({
        x: 34.2, y: 0.0, z: -26.0, w: 9.6, d: 12.0, h: 3.8, faceDir: -1,
        wallMat: this.matShopGreen, floorMat: this.matCheckerFloor,
        signText: "APTEKA • DROGERIA 24H", signBg: '#0f3626', signFg: '#66ff99', neonMat: this.matNeonGreen,
        shelfTheme: 'pharmacy', hasCounter: true, hasCross: true, breakableWindows: true, roofClimbSide: -1
      });

      // 7. KANTOR "ZŁOTÓWKA" + KWIACIARNIA (X=+34.2, Z=+24)
      this._addShopPavilion({
        x: 34.2, y: 0.0, z: 26.0, w: 9.6, d: 12.0, h: 3.8, faceDir: -1,
        wallMat: this.matShopCream, floorMat: this.matPassageTile,
        signText: "KANTOR • LOMBARD • KWIATY", signBg: '#1b1d24', signFg: '#ffd238', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, hasKantorBoard: true, breakableWindows: true, roofClimbSide: 1
      });

      // 8. LOKAL W REMONCIE Z PÓŁOTWARTĄ KRATĄ (SE: X=+34.2, Z=+60 — WEJŚCIE KUCAJĄC POD KRATĄ [C]!)
      this._addRenovationShop(34.2, 0.0, 60.0, 9.6, 11.5, 3.8, -1);

      this._addRuchKiosk(26.0, 0.0, 48.0, -Math.PI / 2);

      // --- BUDKI, TELEFONY, AUTOMATY, DONICE Z KWIATAMI I ŁAWKI W OBU PASAŻACH ---
      for (const sx of [-1, 1]) {
        this._addStationBooth(sx * 24.5, 0.0, 0.0, 'OCHRONA METRA');

        for (const pz of [-6.5, -4.5, 42.0]) {
          this._addPhoneBooth(sx * 38.2, 0.0, pz, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
        }

        // ZBIJALNE automaty z napojami w obu pasażach!
        this._addVendingMachine(sx * 38.4, 0.0, -36.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'red');
        this._addVendingMachine(sx * 38.4, 0.0, -34.6, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'blue');
        this._addVendingMachine(sx * 38.4, 0.0,  34.6, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'red');
        this._addVendingMachine(sx * 38.4, 0.0,  36.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'blue');

        const mapMat = new THREE.MeshBasicMaterial({ map: this._createMetroMapSignTexture() });
        for (const mz of [-40.0, 40.0]) {
          this._addVisualBox(sx * 39.85, 2.35, mz, 0.14, 1.95, 5.2, mapMat, 0);
        }

        this._addCitylight(sx * 21.5, 0.0, -14.0, Math.PI / 2, sx < 0 ? 3 : 0);
        this._addCitylight(sx * 21.5, 0.0,  14.0, Math.PI / 2, sx < 0 ? 1 : 2);
        this._addCitylight(sx * 25.0, 0.0,  58.0, 0, sx < 0 ? 5 : 3);
        this._addCitylight(sx * 25.0, 0.0, -58.0, 0, sx < 0 ? 2 : 5);

        // Więcej ławek i kolorowe donice wzdłuż krawędzi bocznych peronów!
        for (const bz of [-34, -22, -10, 10, 22, 34]) {
          this._addMetroBench(sx * 18.6, 0.0, bz, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
        }
        for (const fz of [-52, -28, -4, 4, 28, 52]) {
          this._addFlowerPlanter(sx * 18.2, 0.0, fz, Math.abs(fz) + (sx > 0 ? 2 : 0));
        }
        for (const cz of [-68, 68]) {
          this._addFlowerPlanter(sx * 22.0, 0.0, cz, 1);
        }
      }

      // --- STREFA REMONTOWA / PRACE TOROWE NA PÓŁNOCNYM ŁĄCZNIKU (Z = -73..-83) ---
      this._buildMaintenanceZoneNorth();

      // --- PRZECHOWALNIA BAGAŻU I STOJAKI NA ROWERY NA POŁUDNIOWYM ŁĄCZNIKU (Z = +73..+83) ---
      this._buildLuggageAndBikesSouth();
    }

    _buildMaintenanceZoneNorth() {
      // Biało-czerwone barierki drogowe (osłony na końcowym łączniku N)
      for (const bx of [-25.0, -20.5, 20.5, 25.0]) {
        this._addRoadBarrier(bx, 0.0, -74.5, 0);
      }
      // Żółta drezyna / wózek torowy na końcu zachodniego toru (X = -12.6, Z = -77.5)
      this._addTrackDraisine(-12.6, 0.0, -77.5);
      // Palety z płytkami i workami cementu (X = -31, Z = -78)
      this._addPalletStack(-31.5, 0.0, -78.5, 2);
      this._addPalletStack( 31.5, 0.0, -78.5, 2);
      // Przejezdne rusztowanie budowlane (X = +14.5, Z = -79.0) — można wejść na podest!
      this._addScaffolding(14.5, 0.0, -79.5);
      // 2 przenośne halogeny budowlane (ZBIJALNE jak świetlówki!)
      this._addWorkHalogen(-22.5, 0.0, -79.5);
      this._addWorkHalogen( 22.5, 0.0, -79.5);
    }

    _buildLuggageAndBikesSouth() {
      // Szafki przechowalni bagażu (X = -32..-18, Z = +82.4)
      const signLockers = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('PRZECHOWALNIA BAGAŻU 24H', '#1a2f4a', '#ffd238', '#ffffff')
      });
      this._addVisualBox(-25.0, 2.75, 82.0, 6.2, 0.62, 0.14, signLockers, 0);
      for (let lx = -31.5; lx <= -18.5; lx += 2.6) {
        this._addBox(lx, 1.10, 82.6, 2.35, 2.20, 1.10, this.matRuchBlue, 2.0);
        // Podziały drzwiczek szafek
        for (let r = 0; r < 3; r++) {
          this._addVisualBox(lx, 0.45 + r * 0.68, 82.02, 2.15, 0.05, 0.05, this.matDarkFrame, 0);
        }
      }

      // Stojaki na rowery ze stylizowanymi rowerami (X = +18..+32, Z = +81.8)
      this._addVisualBox(25.0, 0.06, 81.8, 12.0, 0.10, 1.2, this.matMetal, 2.0);
      for (let rx = 20.0; rx <= 30.0; rx += 2.5) {
        this._addBicycle(rx, 0.0, 81.6, 0.15 * Math.sin(rx));
      }

      // Ławki, wózek sprzątający i automaty na południowym łączniku
      this._addMetroBench(-12.5, 0.0, 81.5, Math.PI);
      this._addMetroBench( 12.5, 0.0, 81.5, Math.PI);
      this._addCleaningCart(34.5, 0.0, 77.5, 1.1);
      this._addVendingMachine(-36.5, 0.0, 82.4, Math.PI, 'red');
      this._addVendingMachine( 36.5, 0.0, 82.4, Math.PI, 'blue');
    }

    // =========================================================
    // 6. PIĘTRO: ANTRESOLE, FOOD COURT, WYJŚCIA NA MIASTO,
    //    6 RUCHOMYCH SCHODÓW Z PEŁNYMI BALUSTRADAMI, 6 SKLEPÓW I 2 MOSTKI
    // =========================================================
    _buildMezzanineAndEscalators() {
      // Górne hale biletowe N i S (Y = 5.0..5.4, Z = ±56..±72)
      this._addBox(0, 5.20, -64.0, 80.0, 0.40, 16.0, this.matPlatformTile, 4.0);
      this._addBox(0, 5.20,  64.0, 80.0, 0.40, 16.0, this.matPlatformTile, 4.0);

      // Balustrady antresol z przerwami przy wszystkich 6 schodach
      for (const zEdge of [-56.2, 56.2]) {
        const isNorth = zEdge < 0;
        this._addBox(0.0, 5.90, zEdge, 6.2, 1.0, 0.36, this.matConcrete, 3.0);
        this._addVisualBox(0, 6.42, zEdge, 6.3, 0.08, 0.42, this.matNeonAmber, 0);
        if (isNorth) {
          this._addBox(-13.2, 5.90, zEdge, 9.6, 1.0, 0.36, this.matConcrete, 3.0);
          this._addBox(-23.5, 5.90, zEdge, 2.6, 1.0, 0.36, this.matConcrete, 3.0);
        } else {
          this._addBox(-16.5, 5.90, zEdge, 16.0, 1.0, 0.36, this.matConcrete, 3.0);
        }
        if (!isNorth) {
          this._addBox( 13.2, 5.90, zEdge, 9.6, 1.0, 0.36, this.matConcrete, 3.0);
          this._addBox( 23.5, 5.90, zEdge, 2.6, 1.0, 0.36, this.matConcrete, 3.0);
        } else {
          this._addBox( 16.5, 5.90, zEdge, 16.0, 1.0, 0.36, this.matConcrete, 3.0);
        }
      }

      // Zachodnia i Wschodnia galeria górna (X = ±24.5..±40.0, Z = -56..+56)
      this._addBox(-32.25, 5.20, 0, 15.5, 0.40, 112.0, this.matPassageTile, 4.0);
      this._addBox( 32.25, 5.20, 0, 15.5, 0.40, 112.0, this.matPassageTile, 4.0);
      for (const sx of [-1, 1]) {
        const bx = sx * 24.7;
        for (const [za, zb] of [[-56, -34], [-22, -8], [8, 22], [34, 56]]) {
          this._addBox(bx, 5.90, (za + zb) / 2, 0.36, 1.0, zb - za, this.matConcrete, 3.0);
        }
        // Kwietniki i ławki na górnych galeriach
        for (const gz of [-26, 0, 26]) {
          this._addFlowerPlanter(sx * 26.2, 5.4, gz, gz + 3);
        }
        this._addMetroBench(sx * 26.4, 5.4, -36, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
        this._addMetroBench(sx * 26.4, 5.4,  36, sx < 0 ? Math.PI / 2 : -Math.PI / 2);
      }

      // DWA GÓRNE MOSTKI PRZESIADKOWE (Z = ±28) Z BANERAMI REKLAMOWYMI I ZEGARAMI!
      const bridgeBannerN = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture("GALERIA HANDLOWA '96 • BILARD • KAFEJKA NET • ARCADE", '#142238', '#5ce8ff', '#ffd238')
      });
      const bridgeBannerS = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture("CARGO COLA '96 • COMPUTEX 486 • KASETY & CD", '#3d1018', '#ffd238', '#ffffff')
      });
      for (const mz of [-28.0, 28.0]) {
        this._addBox(0, 5.20, mz, 49.4, 0.40, 5.2, this.matPlatformTile, 4.0);
        for (const bx of [-16.0, 16.0]) {
          this._addBox(bx, 5.88, mz - 2.45, 13.0, 0.96, 0.28, this.matConcrete, 3.0);
          this._addBox(bx, 5.88, mz + 2.45, 13.0, 0.96, 0.28, this.matConcrete, 3.0);
        }
        this._addVisualBox(0, 5.02, mz - 2.55, 48.0, 0.12, 0.12, this.matNeonCyan, 0);
        this._addVisualBox(0, 5.02, mz + 2.55, 48.0, 0.12, 0.12, this.matNeonCyan, 0);
        // Wielkie banery na burtach mostków
        const bMat = mz < 0 ? bridgeBannerN : bridgeBannerS;
        this._addVisualBox(0, 5.75, mz - 2.66, 15.0, 0.92, 0.08, bMat, 0);
        this._addVisualBox(0, 5.75, mz + 2.66, 15.0, 0.92, 0.08, bMat, 0);
      }

      // 6 RUCHOMYCH SCHODÓW Z PEŁNYMI, OSADZONYMI BALUSTRADAMI SZKLANO-METALOWYMI (NIC NIE WISI W POWIETRZU!)
      for (const ex of [-5.4, 5.4]) {
        this._addEscalatorWithBalustrades(ex, 0.0, 5.4, -48.0, 3.2, 16.0, -1);
        this._addEscalatorWithBalustrades(ex, 0.0, 5.4,  48.0, 3.2, 16.0,  1);
      }
      this._addEscalatorWithBalustrades(-20.0, 0.0, 5.4, -48.0, 3.0, 16.0, -1);
      this._addEscalatorWithBalustrades( 20.0, 0.0, 5.4,  48.0, 3.0, 16.0,  1);

      // --- 6 OTWARTYCH LOKALI NA GÓRNYCH GALERIACH (Y = 5.4 m)! ---
      // Galeria Zachodnia (X = -35.8):
      // 1. KSIĘGARNIA / SKLEP MUZYCZNY "KASETY & CD" (Z = -40)
      this._addShopPavilion({
        x: -35.8, y: 5.4, z: -40.0, w: 8.0, d: 14.0, h: 3.7, faceDir: 1,
        wallMat: this.matWoodCounter, floorMat: this.matPassageTile,
        signText: "MUZYKA • KASETY • CD • KSIĄŻKI", signBg: '#2b1b12', signFg: '#ffd238', neonMat: this.matNeonAmber,
        shelfTheme: 'music', hasCounter: false, hasAisleShelves: true, breakableWindows: true
      });
      // 2. PIEKARNIA "PĄCZEK '96" (Z = -12)
      this._addShopPavilion({
        x: -35.8, y: 5.4, z: -12.0, w: 8.0, d: 12.0, h: 3.7, faceDir: 1,
        wallMat: this.matShopCream, floorMat: this.matCheckerFloor,
        signText: "PIEKARNIA • GORĄCE PĄCZKI", signBg: '#4d2b12', signFg: '#ffe082', neonMat: this.matNeonAmber,
        shelfTheme: 'bakery', hasCounter: true, breakableWindows: true
      });
      // 3. KAFEJKA INTERNETOWA "NET-96" (Z = +16) ze zbijalnymi monitorami CRT!
      this._addShopPavilion({
        x: -35.8, y: 5.4, z: 16.0, w: 8.0, d: 14.0, h: 3.7, faceDir: 1,
        wallMat: this.matShopTeal, floorMat: this.matPlatformTile,
        signText: "KAFEJKA NET '96 • MODEM 28.8k", signBg: '#092433', signFg: '#44ff88', neonMat: this.matNeonCyan,
        shelfTheme: 'vhs', hasCounter: false, hasNetCafe: true, breakableWindows: true
      });

      // Galeria Wschodnia (X = +35.8):
      // 4. KLUB BILARDOWY / PUB "PODZIEMIE" (Z = -16) z 2 stołami bilardowymi i barem!
      this._addShopPavilion({
        x: 35.8, y: 5.4, z: -16.0, w: 8.0, d: 14.0, h: 3.7, faceDir: -1,
        wallMat: this.matShopRed, floorMat: this.matWoodCounter,
        signText: "KLUB BILARDOWY • PUB PODZIEMIE", signBg: '#1c2b1e', signFg: '#66ff99', neonMat: this.matNeonGreen,
        shelfTheme: 'bakery', hasCounter: false, hasPoolTables: true, breakableWindows: true
      });
      // 5. SALON GIER ARCADE "CYBER '96" (Z = +12)
      this._addShopPavilion({
        x: 35.8, y: 5.4, z: 12.0, w: 8.0, d: 12.0, h: 3.7, faceDir: -1,
        wallMat: this.matShopPurple, floorMat: this.matDarkFrame,
        signText: "SALON GIER • AUTOMATY '96", signBg: '#120829', signFg: '#ff55cc', neonMat: this.matNeonPink,
        shelfTheme: 'vhs', hasCounter: false, hasArcades: true, breakableWindows: true
      });
      // 6. SKLEP KOMPUTEROWY "COMPUTEX '96" (Z = +40)
      this._addShopPavilion({
        x: 35.8, y: 5.4, z: 40.0, w: 8.0, d: 14.0, h: 3.7, faceDir: -1,
        wallMat: this.matRuchBlue, floorMat: this.matPlatformTile,
        signText: "COMPUTEX '96 • PC 486 • MONITORY", signBg: '#0b1c3b', signFg: '#5ce8ff', neonMat: this.matNeonCyan,
        shelfTheme: 'vhs', hasCounter: false, hasRtvWall: true, breakableWindows: true
      });

      // --- KASY BILETOWE, BRAMKI, FOOD COURT I WYJŚCIA NA SCHODY ZEWNĘTRZNE NA ANTRESOLACH (Z = ±64) ---
      const exitMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WYJŚCIE NA MIASTO / SCHODY ZEWN.', '#143824', '#66ff99', '#66ff99')
      });
      const kasaMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('KASY BILETOWE ZTM', '#142640', '#ffd238', '#ffffff')
      });

      for (const sz of [-1, 1]) {
        const zWall = sz * 71.2;
        this._addVisualBox(0, 9.4, zWall, 8.6, 1.05, 0.18, exitMat, 0);

        // Zamknięte kratą wyjście na schody zewnętrzne z błękitnym światłem miasta z góry!
        this._addCityExitStairs(0.0, 5.4, sz * 71.4, sz);

        // Rząd 9 bramek biletowych
        for (let gx = -12; gx <= 12; gx += 3.0) {
          this._addBox(gx, 5.92, sz * 60.5, 0.42, 1.05, 1.5, this.matMetal, 2.0);
          this._addVisualBox(gx, 6.46, sz * 60.5, 0.24, 0.08, 0.24, this.matNeonGreen, 0);
        }

        // Pawilon Kas Biletowych (X = -26, Z = ±68)
        this._addBox(-26.0, 6.05, sz * 68.0, 10.5, 1.3, 4.4, this.matRuchBlue, 3.0);
        this._addBox(-26.0, 8.35, sz * 68.0, 10.8, 0.35, 4.8, this.matConcrete, 3.0);
        this._addVisualBox(-26.0, 7.45, sz * 68.0, 10.2, 1.45, 4.1, this.matGlass, 0);
        this._addVisualBox(-26.0, 8.75, sz * 65.55, 6.4, 0.72, 0.16, kasaMat, 0);

        // Kiosk RUCH na antresoli (X = +26, Z = ±66.5)
        this._addRuchKiosk(26.0, 5.4, sz * 66.5, sz < 0 ? 0 : Math.PI);

        // STREFY FOOD COURT (stoliki z krzesłami i parasolami reklamowymi na skrzydłach antresoli!)
        this._addFoodCourtTable(-11.5, 5.4, sz * 66.5, true);
        this._addFoodCourtTable(-17.5, 5.4, sz * 64.0, false);
        this._addFoodCourtTable( 11.5, 5.4, sz * 66.5, true);
        this._addFoodCourtTable( 17.5, 5.4, sz * 64.0, false);

        // Zbijalne automaty i citylighty
        this._addVendingMachine(-35.5, 5.4, sz * 68.5, sz < 0 ? 0 : Math.PI, 'blue');
        this._addVendingMachine( 35.5, 5.4, sz * 68.5, sz < 0 ? 0 : Math.PI, 'red');
        this._addCitylight(-34.0, 5.4, sz * 61.0, Math.PI / 2, sz < 0 ? 3 : 0);
        this._addCitylight( 34.0, 5.4, sz * 61.0, Math.PI / 2, sz < 0 ? 4 : 1);
      }
    }

    // Ruchome schody z PEŁNYMI bocznymi balustradami (metalowa listwa dolna + szkło + poręcz + słupki końcowe!)
    _addEscalatorWithBalustrades(centerX, yLow, yHigh, centerZ, width, length, dir) {
      this._addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, this.matEscStep, true);

      const h = yHigh - yLow;
      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const midY = (yLow + yHigh) / 2;
      const rotX = dir > 0 ? -angle : angle;
      const zLow = dir > 0 ? (centerZ - length / 2) : (centerZ + length / 2);
      const zHigh = dir > 0 ? (centerZ + length / 2) : (centerZ - length / 2);

      // Centralny dźwigar pod schodami, żeby konstrukcja opierała się solidnie o podłoże
      const underBeamGeo = new THREE.BoxGeometry(width - 0.16, 0.36, hyp);
      const underBeam = new THREE.Mesh(underBeamGeo, this.matDarkFrame);
      underBeam.position.set(centerX, midY - 0.36, centerZ);
      underBeam.rotation.x = rotX;
      this.group.add(underBeam);

      for (const sSign of [-1, 1]) {
        const rx = centerX + sSign * (width / 2 + 0.08);

        // 1. Dolny pas konstrukcyjny schodów (szczelnie przylega do biegu schodów!)
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, hyp + 0.12), this.matMetal);
        skirt.position.set(rx, midY + 0.02, centerZ);
        skirt.rotation.x = rotX;
        skirt.receiveShadow = true;

        // 2. Szklana balustrada osadzona w dolnym pasie aż do poręczy
        const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, hyp - 0.08), this.matEscGlass);
        glassPanel.position.set(rx, midY + 0.62, centerZ);
        glassPanel.rotation.x = rotX;

        // 3. Górna poręcz ruchomych schodów
        const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, hyp + 0.32), this.matDarkFrame);
        handrail.position.set(rx, midY + 1.07, centerZ);
        handrail.rotation.x = rotX;

        // 4. Pionowe słupki końcowe kotwiczące balustradę w podłodze peronu i na antresoli!
        const postLow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.12, 0.24), this.matDarkFrame);
        postLow.position.set(rx, yLow + 0.56, zLow);
        const postHigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.12, 0.24), this.matDarkFrame);
        postHigh.position.set(rx, yHigh + 0.56, zHigh);

        this.group.add(skirt, glassPanel, handrail, postLow, postHigh);
      }
    }

    // =========================================================
    // 7. TUNELE TECHNICZNE I MASZYNOWNIE: ŚLUZY, WENTYLATORY,
    //    POMOSTY KABLOWE, TRANSFORMATOR, BĘBNY, PARA I SKRZYNKI BEZPIECZNIKÓW!
    // =========================================================
    _buildServiceTunnels() {
      const techSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('TUNEL TECHNICZNY • 750V', '#3a1410', '#ffd238', '#ff5522')
      });

      for (const sx of [-1, 1]) {
        const wx = sx * 41.5;
        const solidZ = [[-84, -51.5], [-44.5, -19.5], [-12.5, 12.5], [19.5, 44.5], [51.5, 84]];
        for (const [za, zb] of solidZ) {
          this._addBox(wx, 5.6, (za + zb) / 2, 3.0, 11.4, zb - za, this.matWallTile, 4.0);
        }
        for (const gz of [-48, -16, 16, 48]) {
          this._addBox(wx, 7.6, gz, 3.0, 7.6, 7.0, this.matConcrete, 4.0);
          this._addVisualBox(sx * 39.92, 4.35, gz, 0.14, 0.72, 4.2, techSign, 0);
        }

        // Ciągła podłoga tunelu i wszystkich progów (X: ±39.5..±63.0, Z: -68..+68)
        this._addBox(sx * 51.25, -0.7, 0, 23.5, 1.4, 136.0, this.matConcrete, 4.0);
        this._addBox(sx * 52.5,   4.9, 0, 21.0, 1.2, 136.0, this.matConcrete, 4.0);

        // Zewnętrzne ściany tunelu + komora maszynowni (Z: -16..+16)
        this._addBox(sx * 54.5, 2.2, -42.0, 1.2, 6.6, 52.0, this.matConcrete, 4.0);
        this._addBox(sx * 54.5, 2.2,  42.0, 1.2, 6.6, 52.0, this.matConcrete, 4.0);
        this._addBox(sx * 62.5, 2.2,   0.0, 1.2, 6.6, 33.0, this.matConcrete, 4.0);
        this._addBox(sx * 58.5, 2.2, -16.5, 8.8, 6.6, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 58.5, 2.2,  16.5, 8.8, 6.6, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 48.5, 2.2, -67.5, 16.0, 6.6, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 48.5, 2.2,  67.5, 16.0, 6.6, 1.2, this.matConcrete, 4.0);

        // Grube rurociągi wzdłuż tunelu + 2 SYCZĄCE WYCIEKI PARY z czerwonej rury!
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 130.0, 8), this.matPipeIso);
        pipe.rotation.x = Math.PI / 2; pipe.position.set(sx * 43.4, 3.65, 0);
        const pipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 130.0, 8), this.matPipeRed);
        pipeR.rotation.x = Math.PI / 2; pipeR.position.set(sx * 43.4, 2.95, 0);
        this.group.add(pipe, pipeR);
        this._addSteamLeak(sx * 43.8, 2.85, -28.0, sx);
        this._addSteamLeak(sx * 43.8, 2.85,  28.0, sx);

        // 1. ŚLUZY I GRODZIE PRZECIWPOŻAROWE (4 na tunel — przełamują długą linię strzału!)
        for (const [bz, doorSide] of [[-36.0, 1], [-22.0, -1], [22.0, 1], [36.0, -1]]) {
          this._addTunnelBulkhead(sx * 48.5, bz, sx * doorSide);
        }

        // 2. WIELKIE OBROTOWE WENTYLATORY WYCIĄGOWE (3 na tunel: Z = -56, 0 w maszynowni, +56)
        this._addExhaustFan(sx * 53.6, 2.25, -56.0, sx < 0 ? 1 : -1, 1.45);
        this._addExhaustFan(sx * 53.6, 2.25,  56.0, sx < 0 ? 1 : -1, 1.45);
        this._addExhaustFan(sx * 61.6, 2.35,   0.0, sx < 0 ? 1 : -1, 1.75);

        // 3. POMOST KABLOWY / KŁADKA INSPEKCYJNA W KOMORZE MASZYNOWNI (Y = 2.15 m) Z RAMPĄ WEJŚCIOWĄ!
        // Prześwit nad pomostem: 4.30 - 2.15 = 2.15 m -> swobodny bieg i walka na 2 poziomach w maszynowni!
        this._addBox(sx * 57.6, 2.05, 0.0, 4.4, 0.20, 14.0, this.matMetal, 2.5);
        this._addBox(sx * 55.5, 2.58, -4.2, 0.16, 0.88, 5.2, this.matHazard, 2.0);
        this._addBox(sx * 55.5, 2.58,  4.2, 0.16, 0.88, 5.2, this.matHazard, 2.0);
        // Rampa wejściowa z południa (Z: +7..+14) na pomost maszynowni!
        this._addRampZ(sx * 57.6, 0.0, 2.15, 10.5, 2.4, 7.0, -1, this.matMetal, true);

        // 4. TRANSFORMATOR WYSOKIEGO NAPIĘCIA W KLATCE SIATKOWEJ + BĘBNY KABLOWE + PALECIAK + STOSY RUR!
        this._addHighVoltageTransformer(sx * 58.2, 0.0, -11.8);
        this._addCableDrum(sx * 52.0, 0.0, -44.0);
        this._addCableDrum(sx * 52.0, 0.0,  44.0);
        this._addSparePipeStack(sx * 52.4, 0.0, -28.0);
        this._addPalletJack(sx * 51.0, 0.0, 28.5, sx * 0.4);

        // 5. ZBIJALNE SKRZYNKI BEZPIECZNIKÓW (zestrzelenie gasi całą sekcję pobliskich świateł!)
        this._addFuseBox(sx * 43.2, 1.65, -11.5, sx);
        this._addFuseBox(sx * 43.2, 1.65,  11.5, sx);
      }

      // Ściany końcowe hali głównej (Z = ±84.5)
      this._addBox(0, 5.6, -84.5, 86.0, 14.2, 1.2, this.matConcrete, 4.5);
      this._addBox(0, 5.6,  84.5, 86.0, 14.2, 1.2, this.matConcrete, 4.5);
    }

    // =========================================================
    // 8. SKLEPIENIE HALI I 16 ZBIJALNYCH ŚWIETLÓWEK
    // =========================================================
    _buildVaultAndLights() {
      this._addBox(0, 11.9, 0, 86.0, 1.0, 170.0, this.matConcrete, 5.0);
      for (let z = -72; z <= 72; z += 16) {
        this._addBox(0, 10.95, z, 82.0, 0.9, 1.2, this.matConcrete, 4.0);
      }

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
        [-49.5, 4.15, -34, 0x99d6ff, 1.35, 26],
        [-54.0, 4.15,   0, 0xff9b44, 1.40, 28],
        [ 49.5, 4.15,  34, 0x99d6ff, 1.35, 26],
        [ 54.0, 4.15,   0, 0xff9b44, 1.40, 28]
      ];
      for (const [lx, ly, lz, col, inten, dist] of tunnelLamps) {
        this._addBreakableFixture(lx, ly, lz, col, inten, dist, 2.6, true);
      }
    }

    // =========================================================
    // REKWIZYTY, SKLEPY I ELEMENTY INTERAKTYWNE
    // =========================================================
    _addBreakableWindow(x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.matGlass);
      mesh.position.set(x, y, z);
      this.group.add(mesh);

      // Kolider blokuje przejście gracza do czasu rozbicia szyby, ale przepuszcza raycast do _raycastTargets!
      const col = {
        minX: x - Math.max(0.18, w / 2), maxX: x + Math.max(0.18, w / 2),
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - Math.max(0.18, d / 2), maxZ: z + Math.max(0.18, d / 2),
        isRamp: false,
        noShotBlock: true
      };
      this.colliders.push(col);

      this.destructibles.push({
        kind: 'glass',
        alive: true,
        hp: 20,
        pos: new THREE.Vector3(x, y, z),
        radius: Math.max(0.85, Math.max(w, h, d) * 0.45),
        hitBox: {
          minX: x - Math.max(0.22, w / 2), maxX: x + Math.max(0.22, w / 2),
          minY: y - h / 2, maxY: y + h / 2,
          minZ: z - Math.max(0.22, d / 2), maxZ: z + Math.max(0.22, d / 2)
        },
        mesh,
        collider: col
      });
    }

    _addBreakableCrt(x, y, z, rotY = 0, mode = 'dos', scale = 1.0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      grp.scale.setScalar(scale);

      const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.44), this.matBeigePC);
      caseMesh.position.y = 0.21;
      const scrMat = new THREE.MeshBasicMaterial({ map: this._createCrtScreenTexture(mode) });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.30), scrMat);
      scr.position.set(0, 0.22, 0.225);
      grp.add(caseMesh, scr);
      this.group.add(grp);

      const entry = {
        kind: 'prop',
        alive: true,
        hp: 15,
        pos: new THREE.Vector3(x, y + 0.22 * scale, z),
        radius: 0.38 * scale,
        screenMesh: scr,
        sparkColor: 0x66f0ff
      };
      this.destructibles.push(entry);
      if (mode === 'static') {
        this.staticScreens.push({ entry, mesh: scr, phase: Math.random() * 10 });
      }
    }

    _addFuseBox(x, y, z, wallSide) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.92, 0.68), this.matDarkFrame);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.64), this.matHazard);
      stripe.position.y = 0.34;
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), this.matNeonRed.clone());
      led.position.set(wallSide * 0.18, 0.16, 0.18);
      grp.add(box, stripe, led);
      this.group.add(grp);

      this.destructibles.push({
        kind: 'fusebox',
        alive: true,
        hp: 20,
        pos: new THREE.Vector3(x, y, z),
        radius: 0.65,
        ledMesh: led,
        blackoutRadius: 38.0
      });
    }

    _addShopPavilion(cfg) {
      const { x, y, z, w, d, h, faceDir, wallMat, floorMat, signText, signBg, signFg, neonMat, shelfTheme } = cfg;
      const t = 0.34;
      const xMin = x - w / 2, xMax = x + w / 2;
      const zMin = z - d / 2, zMax = z + d / 2;

      this._addVisualBox(x, y + 0.025, z, w - 0.2, 0.04, d - 0.2, floorMat, 2.5);
      this._addBox(x, y + h - 0.16, z, w + 0.2, 0.32, d + 0.2, this.matConcrete, 3.5);
      this._addVisualBox(x, y + h - 0.34, z, w - 2.0, 0.06, d - 3.0, this.matFluorescent, 0);

      const backX = faceDir > 0 ? (xMin + t / 2) : (xMax - t / 2);
      const frontX = faceDir > 0 ? (xMax - t / 2) : (xMin + t / 2);
      this._addBox(backX, y + h / 2, z, t, h, d, wallMat, 3.0);
      this._addBox(x, y + h / 2, zMin + t / 2, w, h, t, wallMat, 3.0);
      this._addBox(x, y + h / 2, zMax - t / 2, w, h, t, wallMat, 3.0);

      // Frontowa ściana z otwartym wejściem (3.4 m) i ZBIJALNYMI SZYBAMI WITRYN po bokach!
      const wingD = (d - 3.4) / 2;
      for (const sz of [-1, 1]) {
        const wz = z + sz * (1.7 + wingD / 2);
        this._addBox(frontX, y + 0.55, wz, t, 1.10, wingD, wallMat, 3.0);
        this._addBox(frontX, y + h - 0.45, wz, t, 0.90, wingD, wallMat, 3.0);
        if (cfg.breakableWindows) {
          this._addBreakableWindow(frontX, y + 1.98, wz, 0.10, 1.76, wingD - 0.18);
        } else {
          this._addVisualBox(frontX, y + 1.98, wz, 0.08, 1.76, wingD - 0.2, this.matGlass, 0);
        }
      }
      this._addBox(frontX, y + h - 0.45, z, t, 0.90, 3.4, wallMat, 3.0);
      const signMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture(signText, signBg, signFg, signFg)
      });
      this._addVisualBox(frontX + faceDir * 0.26, y + h + 0.34, z, 0.16, 0.84, Math.min(d - 0.8, 9.6), signMat, 0);
      this._addVisualBox(frontX + faceDir * 0.28, y + h - 0.12, z, 0.10, 0.10, d - 0.4, neonMat, 0);

      // Schodki z palet/skrzyń z boku sklepu na parterze -> wejście na dach sklepu (Y = 3.8 m) i skok na galerię/pociąg!
      if (cfg.roofClimbSide) {
        const cz = (cfg.roofClimbSide > 0 ? zMax + 0.85 : zMin - 0.85);
        this._addBox(x + faceDir * 2.4, y + 0.50, cz, 1.6, 1.00, 1.4, this.matPalletWood, 2.0);
        this._addBox(x + faceDir * 0.6, y + 1.00, cz, 1.6, 2.00, 1.4, this.matMetal, 2.0);
        this._addBox(x - faceDir * 1.2, y + 1.45, cz, 1.6, 2.90, 1.4, this.matPalletWood, 2.0);
      }

      // Wnętrze zależne od typu lokalu!
      if (!cfg.hasRtvWall && !cfg.hasPoolTables && !cfg.hasNetCafe && !cfg.hasAisleShelves && !cfg.hasClothingRacks) {
        const shelfMat = new THREE.MeshStandardMaterial({ map: this._createShopShelfTexture(shelfTheme), roughness: 0.55 });
        this._addBox(backX + faceDir * 0.55, y + 1.30, z, 0.72, 2.60, d - 1.6, shelfMat, 0);
      }

      if (cfg.hasCounter) {
        const cntX = x + faceDir * 0.6;
        this._addBox(cntX, y + 0.52, z - 2.4, 0.95, 1.04, 4.4, this.matWoodCounter, 2.0);
        this._addVisualBox(cntX, y + 1.06, z - 2.4, 1.04, 0.06, 4.5, this.matShopCream, 0);
      }

      if (cfg.hasStools) {
        const stoolX = frontX + faceDir * 1.15;
        for (const dz of [-4.2, -2.8, 2.8, 4.2]) {
          this._addVisualBox(stoolX, y + 0.36, z + dz, 0.12, 0.72, 0.12, this.matMetal, 0);
          this._addVisualBox(stoolX, y + 0.74, z + dz, 0.44, 0.08, 0.44, this.matTrainSeat, 0);
        }
      }

      if (cfg.hasCross) {
        const cx = frontX + faceDir * 0.65;
        this._addVisualBox(cx, y + 2.85, zMax - 1.2, 0.85, 0.26, 0.16, this.matNeonGreen, 0);
        this._addVisualBox(cx, y + 2.85, zMax - 1.2, 0.26, 0.85, 0.16, this.matNeonGreen, 0);
      }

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

      if (cfg.hasLottoDesk) {
        // Pulpit do wypełniania kuponów Lotto + okienko z kratką
        this._addBox(x + faceDir * 1.4, y + 0.52, z + 2.4, 1.1, 1.04, 3.0, this.matShopYellow, 2.0);
        this._addVisualBox(x + faceDir * 0.6, y + 1.85, z - 2.4, 0.08, 1.4, 4.2, this.matGlass, 0);
      }

      if (cfg.hasClothingRacks) {
        // Wieszaki z ubraniami (przelotowe do strzelania między wieszakami!) + przymierzalnia z kotarą
        const clothCols = [0xc92a2a, 0x2b6cb0, 0x2f855a, 0xd69e2e, 0x805ad5];
        for (const rz of [z - 2.6, z + 2.6]) {
          this._addVisualBox(x, y + 1.45, rz, 4.2, 0.08, 0.08, this.matMetal, 0);
          this._addVisualBox(x - 2.0, y + 0.75, rz, 0.08, 1.5, 0.55, this.matMetal, 0);
          this._addVisualBox(x + 2.0, y + 0.75, rz, 0.08, 1.5, 0.55, this.matMetal, 0);
          for (let ci = 0; ci < 5; ci++) {
            this._addVisualBox(x - 1.5 + ci * 0.75, y + 1.02, rz, 0.48, 0.78, 0.34, new THREE.MeshStandardMaterial({ color: clothCols[ci], roughness: 0.85 }), 0);
          }
        }
        // Szklana gablota na środku
        this._addBox(x + faceDir * 0.8, y + 0.48, z, 1.2, 0.96, 1.8, this.matShopCream, 2.0);
        // Przymierzalnia w narożniku z kotarą
        this._addBox(backX + faceDir * 1.1, y + 1.15, zMin + 1.8, 1.8, 2.3, 0.14, this.matShopRed, 0);
      }

      if (cfg.hasRtvWall) {
        // Ściana piętrowych telewizorów CRT (zbijalne i śnieżące!) + biurko z kserokopiarką
        const rackX = backX + faceDir * 0.75;
        this._addBox(rackX, y + 0.42, z, 0.85, 0.84, d - 2.2, this.matDarkFrame, 2.0);
        this._addBox(rackX, y + 1.56, z, 0.85, 0.12, d - 2.2, this.matDarkFrame, 2.0);
        const crtRot = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
        for (let ti = 0; ti < 4; ti++) {
          const tz = z - 3.6 + ti * 2.4;
          this._addBreakableCrt(rackX, y + 0.84, tz, crtRot, ti % 2 === 0 ? 'static' : 'bars', 1.35);
          this._addBreakableCrt(rackX, y + 1.62, tz, crtRot, ti % 2 === 1 ? 'static' : 'dos', 1.25);
        }
        // Biurko z dużą kserokopiarką jako osłona na środku lokalu
        this._addBox(x + faceDir * 0.8, y + 0.48, z, 1.15, 0.96, 2.6, this.matBeigePC, 2.0);
        this._addVisualBox(x + faceDir * 0.8, y + 1.02, z, 0.95, 0.12, 1.8, this.matDarkFrame, 0);
      }

      if (cfg.hasNetCafe) {
        // 2 rzędy biurek z 6 zbijalnymi komputerami CRT (niskie osłony pod kucanie [C]!)
        const crtRot = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
        for (const rowOff of [-1.2, 1.4]) {
          const dx = x + faceDir * rowOff;
          this._addBox(dx, y + 0.39, z, 0.95, 0.78, 9.6, this.matWoodCounter, 2.0);
          for (const dz of [-3.2, 0.0, 3.2]) {
            this._addBreakableCrt(dx, y + 0.78, z + dz, crtRot, 'dos', 1.0);
          }
        }
      }

      if (cfg.hasPoolTables) {
        // 2 stoły bilardowe z zielonym suknem i lampami nad stołami + lada barowa przy tylnej ścianie!
        this._addBox(backX + faceDir * 1.1, y + 0.52, z, 1.1, 1.04, 8.6, this.matWoodCounter, 2.0);
        for (const pz of [z - 3.0, z + 3.0]) {
          const px = x + faceDir * 0.85;
          this._addBox(px, y + 0.44, pz, 2.8, 0.88, 1.65, this.matWoodCounter, 2.0);
          this._addVisualBox(px, y + 0.89, pz, 2.52, 0.04, 1.38, this.matPoolFelt, 0);
          // Klosz lampy bilardowej nad stołem
          this._addVisualBox(px, y + 2.35, pz, 1.4, 0.24, 0.44, this.matShopGreen, 0);
          this._addVisualBox(px, y + 2.21, pz, 1.2, 0.05, 0.32, this.matNeonAmber, 0);
        }
      }

      if (cfg.hasAisleShelves) {
        // 3 dwustronne regały z kasetami/książkami tworzące ciasne alejki pod strzelbę!
        const shMat = new THREE.MeshStandardMaterial({ map: this._createShopShelfTexture('music'), roughness: 0.58 });
        for (const dz of [-3.6, 0.0, 3.6]) {
          this._addBox(x - faceDir * 0.4, y + 1.15, z + dz, 4.4, 2.30, 0.68, shMat, 0);
        }
      }

      if (cfg.hasArcades) {
        for (let ai = 0; ai < 4; ai++) {
          const az = z - 3.6 + ai * 2.4;
          const ax = backX + faceDir * 1.4;
          this._addBox(ax, y + 0.98, az, 0.95, 1.96, 0.92, this.matDarkFrame, 0);
          const scrMat = new THREE.MeshBasicMaterial({ map: this._createArcadeScreenTexture(ai) });
          const scr = this._addVisualBox(ax + faceDir * 0.49, y + 1.32, az, 0.06, 0.62, 0.66, scrMat, 0);
          this._addVisualBox(ax + faceDir * 0.52, y + 0.92, az, 0.24, 0.10, 0.78, ai % 2 === 0 ? this.matNeonPink : this.matNeonCyan, 0);
          this.destructibles.push({
            kind: 'prop', alive: true, hp: 20,
            pos: new THREE.Vector3(ax + faceDir * 0.48, y + 1.32, az), radius: 0.55,
            screenMesh: scr, sparkColor: 0xff55cc
          });
        }
      }
    }

    // Lokal w remoncie z półotwartą metalową kratą (prześwit Y = 0..1.35 m -> przejście KUCAJĄC pod kratą [C]!)
    _addRenovationShop(x, y, z, w, d, h, faceDir) {
      const t = 0.34;
      const xMin = x - w / 2, xMax = x + w / 2;
      const zMin = z - d / 2, zMax = z + d / 2;
      const backX = faceDir > 0 ? (xMin + t / 2) : (xMax - t / 2);
      const frontX = faceDir > 0 ? (xMax - t / 2) : (xMin + t / 2);

      this._addBox(x, y + h - 0.16, z, w + 0.2, 0.32, d + 0.2, this.matConcrete, 3.5);
      this._addBox(backX, y + h / 2, z, t, h, d, this.matConcrete, 3.5);
      this._addBox(x, y + h / 2, zMin + t / 2, w, h, t, this.matConcrete, 3.5);
      this._addBox(x, y + h / 2, zMax - t / 2, w, h, t, this.matConcrete, 3.5);

      // Front: pełne boki + PÓŁOPUSZCZONA ROZSUWANA KRATA na środku (Y = 1.38..3.8 m -> kucnij [C], żeby wejść po pancerz!)
      const wingD = (d - 4.0) / 2;
      for (const sz of [-1, 1]) {
        const wz = z + sz * (2.0 + wingD / 2);
        this._addBox(frontX, y + h / 2, wz, t, h, wingD, this.matConcrete, 3.5);
      }
      // Opuszczona roleta od Y=1.38 do Y=3.8 (z żółto-czarnym pasem na dole!)
      this._addBox(frontX, y + 2.58, z, 0.26, 2.40, 4.0, this.matMetal, 2.5);
      this._addVisualBox(frontX + faceDir * 0.15, y + 1.48, z, 0.08, 0.22, 4.0, this.matHazard, 2.0);
      const remSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('LOKAL W REMONCIE • KUCNIJ [C]', '#3b240c', '#ffd238', '#ff6622')
      });
      this._addVisualBox(frontX + faceDir * 0.24, y + h + 0.32, z, 0.16, 0.80, 7.6, remSign, 0);

      // W środku worki cementu i palety z materiałami
      this._addPalletStack(backX + faceDir * 1.4, y, z - 3.2, 2);
      this._addPalletStack(backX + faceDir * 1.4, y, z + 3.2, 1);
    }

    _addRuchKiosk(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const w = 3.8, d = 2.6, h = 2.85;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, d), this.matRuchBlue);
      lower.position.y = 0.575; lower.castShadow = true; lower.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.45), this.matRuchBlue);
      roof.position.y = h - 0.17; roof.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.50, 0.10, d + 0.50), this.matYellowSafety);
      trim.position.y = h - 0.36;
      grp.add(lower, roof, trim);

      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.18), this.matDarkFrame);
        post.position.set(sx * (w / 2 - 0.12), 1.85, sz * (d / 2 - 0.12));
        grp.add(post);
      }
      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 1.38, d - 0.18), this.matGlass);
      glassBox.position.y = 1.85;
      const magDisp = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.52, 1.18, d - 0.52),
        new THREE.MeshStandardMaterial({ map: this._createNewsstandDisplayTexture(), roughness: 0.5 })
      );
      magDisp.position.y = 1.78;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.36), this.matMetal);
      ledge.position.set(0, 1.16, d / 2 + 0.16);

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
      const cw = isRot90 ? d : w, cd = isRot90 ? w : d;
      this.colliders.push({ minX: x - cw / 2, maxX: x + cw / 2, minY: y, maxY: y + h, minZ: z - cd / 2, maxZ: z + cd / 2, isRamp: false });
    }

    _addSnackKiosk(x, y, z, rotY, label, bgHex, fgHex) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const w = 3.6, d = 2.4, h = 2.75;
      const bodyMat = new THREE.MeshStandardMaterial({ color: bgHex, roughness: 0.50, metalness: 0.28 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 1.12, d), bodyMat); lower.position.y = 0.56;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.32, d + 0.4), bodyMat); roof.position.y = h - 0.16;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 1.32, d - 0.2), this.matGlass); glass.position.y = 1.80;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.10, 0.42), this.matShopCream);
      counter.position.set(0, 1.14, d / 2 + 0.18);
      const signMat = new THREE.MeshBasicMaterial({ map: this.tex.getStencilSignTexture(label, bgHex, fgHex, '#ffffff') });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 0.12), signMat);
      sign.position.set(0, h + 0.24, d / 2 + 0.14);
      const signB = sign.clone(); signB.position.z = -(d / 2 + 0.14);
      grp.add(lower, roof, glass, counter, sign, signB);
      this.group.add(grp);

      this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2, isRamp: false });
    }

    _addStationBooth(x, y, z, label = 'DYŻURNY RUCHU') {
      this._addBox(x, y + 0.60, z, 3.6, 1.20, 5.0, this.matMetal, 3.0);
      this._addBox(x, y + 2.95, z, 3.9, 0.28, 5.3, this.matConcrete, 3.0);
      this._addVisualBox(x, y + 2.00, z, 3.4, 1.60, 4.8, this.matGlass, 0);
      this._addVisualBox(x, y + 2.74, z, 1.4, 0.08, 2.6, this.matFluorescent, 0);
      this._addVisualBox(x, y + 1.45, z - 0.8, 0.45, 0.36, 0.42, this.matDarkFrame, 0);
      this._addVisualBox(x, y + 1.45, z + 0.8, 0.45, 0.36, 0.42, this.matDarkFrame, 0);
      this._addVisualBox(x, y + 1.46, z - 0.56, 0.34, 0.26, 0.04, this.matNeonCyan, 0);
      this._addVisualBox(x, y + 1.46, z + 0.56, 0.34, 0.26, 0.04, this.matNeonGreen, 0);
      const signMat = new THREE.MeshBasicMaterial({ map: this.tex.getStencilSignTexture(label, '#142640', '#5ce8ff', '#ffd238') });
      this._addVisualBox(x, y + 3.38, z, 3.4, 0.52, 0.16, signMat, 0);
    }

    _addStationClock(x, y, z) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 6), this.matDarkFrame);
      pole.position.y = 2.2;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.34, 18), this.matDarkFrame);
      body.rotation.x = Math.PI / 2;
      const faceMat = new THREE.MeshBasicMaterial({ map: this._createClockFaceTexture() });
      const f1 = new THREE.Mesh(new THREE.CircleGeometry(0.78, 18), faceMat); f1.position.z = 0.18;
      const f2 = new THREE.Mesh(new THREE.CircleGeometry(0.78, 18), faceMat); f2.rotation.y = Math.PI; f2.position.z = -0.18;
      grp.add(pole, body, f1, f2);
      this.group.add(grp);
    }

    _addFlowerPlanter(x, y, z, colorSeed = 0) {
      this._addBox(x, y + 0.36, z, 1.9, 0.72, 1.9, this.matConcrete, 2.5);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.62), this.matTrackBed);
      soil.position.set(x, y + 0.71, z);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), this.matShopGreen);
      bush.position.set(x, y + 1.08, z); bush.scale.set(1.15, 0.72, 1.15);
      this.group.add(soil, bush);
      // 6 kolorowych kępek kwiatów w donicy!
      const fGeo = new THREE.DodecahedronGeometry(0.15, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + colorSeed;
        const fl = new THREE.Mesh(fGeo, this.flowerMats[(colorSeed + i) % this.flowerMats.length]);
        fl.position.set(x + Math.cos(a) * 0.45, y + 1.12 + (i % 2) * 0.18, z + Math.sin(a) * 0.45);
        this.group.add(fl);
      }
    }

    _addQueueStanchions(x, y, z, len, alongZ = true) {
      const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.92, 6);
      const baseGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.05, 8);
      for (let i = -1; i <= 1; i++) {
        const px = alongZ ? x : x + i * (len / 2);
        const pz = alongZ ? z + i * (len / 2) : z;
        const p = new THREE.Mesh(postGeo, this.matMetal); p.position.set(px, y + 0.46, pz);
        const b = new THREE.Mesh(baseGeo, this.matDarkFrame); b.position.set(px, y + 0.025, pz);
        this.group.add(p, b);
      }
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(alongZ ? 0.03 : len, 0.08, alongZ ? len : 0.03),
        this.matShopRed
      );
      belt.position.set(x, y + 0.84, z);
      this.group.add(belt);
    }

    _addCleaningCart(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 1.15), this.matDarkFrame); base.position.y = 0.16;
      const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.56), this.matYellowSafety); bucket.position.set(0, 0.46, 0.22);
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.72, 8), this.matRuchBlue); bag.position.set(0, 0.58, -0.34);
      const mop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.45, 5), this.matPalletWood); mop.position.set(0.18, 0.88, 0.15); mop.rotation.z = 0.22;
      grp.add(base, bucket, bag, mop);
      this.group.add(grp);
    }

    _addRoadBarrier(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 0.12), this.matRoadBarrier); board.position.y = 0.92;
      const board2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.10), this.matRoadBarrier); board2.position.y = 0.46;
      for (const lx of [-1.05, 1.05]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.15, 0.52), this.matMetal); leg.position.set(lx, 0.575, 0);
        grp.add(leg);
      }
      grp.add(board, board2);
      this.group.add(grp);
      this.colliders.push({ minX: x - 1.32, maxX: x + 1.32, minY: y, maxY: y + 1.12, minZ: z - 0.30, maxZ: z + 0.30, isRamp: false });
    }

    _addTrackDraisine(x, y, z) {
      this._addBox(x, y + 0.52, z, 3.2, 0.42, 4.6, this.matYellowSafety, 2.5);
      this._addBox(x, y + 1.28, z - 1.1, 2.6, 1.10, 1.9, this.matYellowSafety, 2.5);
      this._addVisualBox(x, y + 1.48, z - 1.1, 2.45, 0.65, 1.95, this.matGlass, 0);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 8), this.matNeonAmber.clone());
      beacon.position.set(x, y + 1.95, z - 1.1);
      this.group.add(beacon);
      this.ledBlinkers.push({ mesh: beacon, phase: 0.7, rate: 5.5 });
      for (const wx of [-1.3, 1.3]) for (const wz of [-1.5, 1.5]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), this.matDarkFrame);
        wh.rotation.z = Math.PI / 2; wh.position.set(x + wx, y + 0.32, z + wz);
        this.group.add(wh);
      }
    }

    _addPalletStack(x, y, z, levels = 2) {
      const h = levels * 0.72;
      this._addBox(x, y + h / 2, z, 2.2, h, 2.0, this.matPalletWood, 2.0);
      this._addVisualBox(x, y + h + 0.18, z, 1.85, 0.34, 1.65, this.matShopCream, 2.0);
    }

    _addScaffolding(x, y, z) {
      const w = 4.6, d = 2.2, h = 2.9;
      for (const sx of [-w / 2, w / 2]) for (const sz of [-d / 2, d / 2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h + 1.0, 6), this.matMetal);
        pole.position.set(x + sx, y + (h + 1.0) / 2, z + sz);
        this.group.add(pole);
      }
      this._addBox(x, y + h, z, w, 0.14, d, this.matPalletWood, 2.5);
      this._addBox(x - w / 2 - 0.85, y + 0.75, z, 1.4, 1.50, 1.6, this.matPalletWood, 2.0);
    }

    _addWorkHalogen(x, y, z) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 1.85, 6), this.matYellowSafety);
      stand.position.set(x, y + 0.92, z);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.26), this.matYellowSafety);
      head.position.set(x, y + 1.95, z);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.08), this.matFluorescent.clone());
      bulb.position.set(x, y + 1.95, z + 0.14);
      this.group.add(stand, head, bulb);

      const light = new THREE.PointLight(0xfff0cc, 2.2, 24);
      light.position.set(x, y + 2.0, z + 0.5);
      this.group.add(light);

      this.destructibles.push({
        kind: 'lamp', alive: true, hp: 10,
        pos: new THREE.Vector3(x, y + 1.95, z), radius: 0.75,
        light, bulbMesh: bulb, baseIntensity: 2.2, flickers: false, phase: 0
      });
    }

    _addBicycle(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const whGeo = new THREE.TorusGeometry(0.32, 0.04, 6, 12);
      const w1 = new THREE.Mesh(whGeo, this.matDarkFrame); w1.rotation.y = Math.PI / 2; w1.position.set(0, 0.34, -0.52);
      const w2 = new THREE.Mesh(whGeo, this.matDarkFrame); w2.rotation.y = Math.PI / 2; w2.position.set(0, 0.34,  0.52);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 1.05), this.matShopRed); frame.position.set(0, 0.56, 0);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), this.matMetal);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.92, -0.45);
      grp.add(w1, w2, frame, bar);
      this.group.add(grp);
    }

    _addFoodCourtTable(x, y, z, hasUmbrella = false) {
      this._addBox(x, y + 0.39, z, 1.65, 0.78, 1.65, this.matShopCream, 2.0);
      for (const [cx, cz] of [[-1.05, 0], [1.05, 0], [0, -1.05], [0, 1.05]]) {
        this._addVisualBox(x + cx, y + 0.24, z + cz, 0.44, 0.48, 0.44, this.matShopRed, 0);
      }
      if (hasUmbrella) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.45, 6), this.matMetal);
        pole.position.set(x, y + 1.25, z);
        const top = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.48, 8), this.matShopRed);
        top.position.set(x, y + 2.50, z);
        this.group.add(pole, top);
      }
    }

    _addCityExitStairs(x, y, z, zSign) {
      // Wnęka ze schodami do miasta na powierzchni + krata + błękitne światło z góry
      this._addVisualBox(x, y + 2.4, z + zSign * 0.2, 6.2, 4.4, 0.16, this.matSkyGlow, 0);
      for (let st = 0; st < 5; st++) {
        this._addVisualBox(x, y + 0.25 + st * 0.42, z - zSign * (0.4 - st * 0.14), 5.6, 0.28, 0.42, this.matConcrete, 2.0);
      }
      // Stalowa krata z prześwitami
      for (let bx = -2.8; bx <= 2.8; bx += 0.56) {
        this._addVisualBox(x + bx, y + 2.1, z - zSign * 0.65, 0.08, 4.2, 0.08, this.matDarkFrame, 0);
      }
      this._addVisualBox(x, y + 2.1, z - zSign * 0.65, 6.0, 0.12, 0.12, this.matDarkFrame, 0);
      this.colliders.push({ minX: x - 3.0, maxX: x + 3.0, minY: y, maxY: y + 4.2, minZ: z - 0.85, maxZ: z + 0.85, isRamp: false, noShotBlock: true });
    }

    _addTunnelBulkhead(centerX, z, doorOffsetSign) {
      // Gruba rama przeciwpożarowa w tunelu (X: centerX - 5.5 .. centerX + 5.5) z prześwitem 3.6 m!
      const isShiftPos = doorOffsetSign > 0;
      const wLeft = isShiftPos ? 2.4 : 4.8;
      const wRight = isShiftPos ? 4.8 : 2.4;
      this._addBox(centerX - 5.5 + wLeft / 2, 2.1, z, wLeft, 4.3, 0.9, this.matConcrete, 3.0);
      this._addBox(centerX + 5.5 - wRight / 2, 2.1, z, wRight, 4.3, 0.9, this.matConcrete, 3.0);
      this._addBox(centerX, 3.75, z, 11.0, 1.1, 0.9, this.matConcrete, 3.0);
      // Stalowa płyta wrót przeciwpożarowych z żółto-czarnym pasem ostrzegawczym
      const doorX = isShiftPos ? (centerX + 2.6) : (centerX - 2.6);
      this._addVisualBox(doorX, 1.65, z, 3.8, 3.1, 1.02, this.matMetal, 2.5);
      this._addVisualBox(doorX, 1.65, z, 0.35, 3.0, 1.08, this.matHazard, 2.0);
    }

    _addExhaustFan(x, y, z, faceDir, radius = 1.45) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.18, 8, 18), this.matDarkFrame);
      ring.rotation.y = Math.PI / 2;
      const backDisc = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.05, 16), this.matDarkBroken);
      backDisc.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      backDisc.position.x = -faceDir * 0.25;
      grp.add(ring, backDisc);

      // Obracający się wirnik z 6 łopatkami!
      const rotor = new THREE.Group();
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.32, 10), this.matMetal);
      hub.rotation.z = Math.PI / 2;
      rotor.add(hub);
      for (let i = 0; i < 6; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, radius * 0.92, 0.34), this.matMetal);
        const a = (i / 6) * Math.PI * 2;
        blade.position.set(0, Math.cos(a) * (radius * 0.48), Math.sin(a) * (radius * 0.48));
        blade.rotation.x = a;
        blade.rotation.y = 0.38;
        rotor.add(blade);
      }
      grp.add(rotor);

      // Czerwone awaryjne światło nad wentylatorem
      const redGlow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), this.matNeonRed.clone());
      redGlow.position.set(faceDir * 0.22, radius + 0.25, 0);
      grp.add(redGlow);
      this.ledBlinkers.push({ mesh: redGlow, phase: Math.random() * 6, rate: 3.6 });

      this.group.add(grp);
      this.spinningFans.push({ rotor, speed: 2.8 + Math.random() * 1.4 });
    }

    _addHighVoltageTransformer(x, y, z) {
      this._addBox(x, y + 1.15, z, 2.4, 2.30, 2.8, this.matMetal, 2.5);
      for (const dz of [-0.8, 0.0, 0.8]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 8), this.matCopperCoil);
        ins.position.set(x, y + 2.65, z + dz);
        this.group.add(ins);
      }
      // Żółte ostrzeżenie i iskry elektryczne na izolatorach
      this._addVisualBox(x, y + 1.4, z + 1.44, 1.4, 0.36, 0.06, this.matHazard, 1.5);
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.matNeonCyan);
      sp.position.set(x, y + 3.05, z);
      this.group.add(sp);
      this.thirdRailSparks.push({ mesh: sp, phase: Math.random() * 10 });
    }

    _addCableDrum(x, y, z) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const flangeGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.14, 14);
      flangeGeo.rotateZ(Math.PI / 2);
      const fL = new THREE.Mesh(flangeGeo, this.matPalletWood); fL.position.set(-0.55, 0.95, 0);
      const fR = new THREE.Mesh(flangeGeo, this.matPalletWood); fR.position.set( 0.55, 0.95, 0);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.0, 12), this.matDarkFrame);
      core.rotation.z = Math.PI / 2; core.position.set(0, 0.95, 0);
      grp.add(fL, fR, core);
      this.group.add(grp);
      this.colliders.push({ minX: x - 0.85, maxX: x + 0.85, minY: y, maxY: y + 1.90, minZ: z - 0.95, maxZ: z + 0.95, isRamp: false });
    }

    _addSparePipeStack(x, y, z) {
      const pGeo = new THREE.CylinderGeometry(0.24, 0.24, 5.2, 8);
      pGeo.rotateX(Math.PI / 2);
      for (const [ox, oy] of [[-0.28, 0.24], [0.28, 0.24], [0.0, 0.68]]) {
        const m = new THREE.Mesh(pGeo, this.matPipeIso);
        m.position.set(x + ox, y + oy, z);
        this.group.add(m);
      }
      this.colliders.push({ minX: x - 0.58, maxX: x + 0.58, minY: y, maxY: y + 0.95, minZ: z - 2.6, maxZ: z + 2.6, isRamp: false });
    }

    _addPalletJack(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const forkL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.35), this.matYellowSafety); forkL.position.set(-0.24, 0.12, 0.2);
      const forkR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.35), this.matYellowSafety); forkR.position.set( 0.24, 0.12, 0.2);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.58, 0.34), this.matYellowSafety); mast.position.set(0, 0.35, -0.58);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 6), this.matDarkFrame);
      handle.position.set(0, 0.92, -0.72); handle.rotation.x = -0.35;
      grp.add(forkL, forkR, mast, handle);
      this.group.add(grp);
    }

    _addSteamLeak(x, y, z, dirX) {
      const puffs = [];
      const geo = new THREE.DodecahedronGeometry(0.32, 0);
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(geo, this.matSteam);
        m.position.set(x, y, z);
        this.group.add(m);
        puffs.push({ mesh: m, offset: i * 0.25 });
      }
      this.steamJets.push({ origin: new THREE.Vector3(x, y, z), dirX, puffs });
    }

    _addCitylight(x, y, z, rotY = 0, variant = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.75, 0.34), this.matDarkFrame);
      frame.position.y = 1.48; frame.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.48), this.matMetal); base.position.y = 0.12;
      const posterMat = new THREE.MeshBasicMaterial({ map: this._createPosterTexture(variant) });
      const pFront = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 2.28), posterMat); pFront.position.set(0, 1.54, 0.18);
      const pBack = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 2.28), posterMat); pBack.rotation.y = Math.PI; pBack.position.set(0, 1.54, -0.18);
      grp.add(frame, base, pFront, pBack);
      this.group.add(grp);

      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hw = isRot90 ? 0.22 : 0.92, hd = isRot90 ? 0.92 : 0.22;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minY: y, maxY: y + 2.85, minZ: z - hd, maxZ: z + hd, isRamp: false });
    }

    _addVendingMachine(x, y, z, rotY = 0, variant = 'red') {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.15, 0.92), variant === 'red' ? this.matShopRed : this.matRuchBlue);
      body.position.y = 1.075; body.castShadow = true;
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 2.02),
        new THREE.MeshBasicMaterial({ map: this._createVendingFrontTexture(variant) })
      );
      front.position.set(0, 1.08, 0.47);
      grp.add(body, front);
      this.group.add(grp);

      this.colliders.push({ minX: x - 0.62, maxX: x + 0.62, minY: y, maxY: y + 2.15, minZ: z - 0.62, maxZ: z + 0.62, isRamp: false });
      this.destructibles.push({
        kind: 'prop', alive: true, hp: 35,
        pos: new THREE.Vector3(x, y + 1.15, z), radius: 0.78,
        screenMesh: front, sparkColor: variant === 'red' ? 0xff6633 : 0x5ce8ff
      });
    }

    _addPhoneBooth(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 1.22), this.matPhoneBlue); roof.position.y = 2.38;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.35, 0.14), this.matPhoneBlue); back.position.set(0, 1.18, -0.52);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 1.10), this.matGlass); sideL.position.set(-0.56, 1.15, 0);
      const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 1.10), this.matGlass); sideR.position.set( 0.56, 1.15, 0);
      const phone = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.20), this.matDarkFrame); phone.position.set(0, 1.38, -0.36);
      const tpBadge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.06), this.matNeonAmber); tpBadge.position.set(0, 2.38, 0.62);
      grp.add(roof, back, sideL, sideR, phone, tpBadge);
      this.group.add(grp);
      this.colliders.push({ minX: x - 0.62, maxX: x + 0.62, minY: y, maxY: y + 2.5, minZ: z - 0.62, maxZ: z + 0.62, isRamp: false });
    }

    _addPosterPillar(x, y, z) {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.72, 2.95, 14),
        new THREE.MeshStandardMaterial({ map: this._createPillarPosterTexture(), roughness: 0.62 })
      );
      cyl.position.set(x, y + 1.55, z); cyl.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.78, 0.28, 14), this.matDarkFrame); cap.position.set(x, y + 3.12, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.84, 0.22, 14), this.matConcrete); base.position.set(x, y + 0.11, z);
      this.group.add(cyl, cap, base);
      this.colliders.push({ minX: x - 0.78, maxX: x + 0.78, minY: y, maxY: y + 3.25, minZ: z - 0.78, maxZ: z + 0.78, isRamp: false });
    }

    _addMetroBench(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.72), this.matWoodCounter); seat.position.y = 0.48;
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.44, 0.10), this.matWoodCounter);
      back.position.set(0, 0.78, -0.32); back.rotation.x = -0.15;
      for (const lx of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.64), this.matMetal); leg.position.set(lx, 0.24, 0);
        grp.add(leg);
      }
      grp.add(seat, back);
      this.group.add(grp);

      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hw = isRot90 ? 0.42 : 1.65, hd = isRot90 ? 1.65 : 0.42;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minY: y, maxY: y + 0.65, minZ: z - hd, maxZ: z + hd, isRamp: false });
    }

    _addTrashBin(x, y, z) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 8), this.matMetal); bin.position.set(x, y + 0.425, z);
      const top = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 10), this.matYellowSafety);
      top.rotation.x = Math.PI / 2; top.position.set(x, y + 0.85, z);
      this.group.add(bin, top);
    }

    // =========================================================
    // SYSTEM ZBIJALNYCH OBIEKTÓW (LAMPY, SZYBY, BEZPIECZNIKI, AUTOMATY/CRT)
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
        kind: 'lamp', alive: true, hp: 10,
        pos: new THREE.Vector3(x, y - 0.10, z),
        radius: Math.max(1.1, len * 0.42),
        light, bulbMesh: bulb, baseIntensity: intensity, flickers, phase: Math.random() * 10
      };
      this.destructibles.push(entry);
      if (flickers) this.flickerLights.push(entry);
    }

    damageDestructible(item, damage, particles, audio) {
      if (!item || !item.alive) return false;
      item.hp -= damage;
      if (item.hp > 0) {
        if (particles && particles.spawnBurst) {
          particles.spawnBurst(item.pos, item.kind === 'glass' ? 0xbbeeff : 0xffcc55, 6, 5.0);
        }
        return false;
      }

      item.alive = false;

      if (item.kind === 'lamp') {
        if (item.light) { item.light.intensity = 0; item.light.userData.baseIntensity = 0; }
        if (item.bulbMesh) item.bulbMesh.material = this.matDarkBroken;
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xffe49e, 16, 8.5);
        if (audio && audio.playGlassBreak) audio.playGlassBreak(item.pos);
        return true;
      }

      if (item.kind === 'glass') {
        if (item.mesh) item.mesh.visible = false;
        if (item.collider) {
          const idx = this.colliders.indexOf(item.collider);
          if (idx >= 0) this.colliders.splice(idx, 1);
        }
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xc8f2ff, 20, 7.5);
        if (audio && audio.playGlassBreak) audio.playGlassBreak(item.pos);
        return true;
      }

      if (item.kind === 'fusebox') {
        if (item.ledMesh) item.ledMesh.visible = false;
        if (particles && particles.spawnBurst) {
          particles.spawnBurst(item.pos, 0x5ce8ff, 22, 10.5);
          particles.spawnBurst(item.pos, 0xffaa33, 14, 8.0);
        }
        if (audio && audio.playExplosion) audio.playExplosion(item.pos, 0.55);
        // Zgaś wszystkie pobliskie świetlówki w promieniu blackoutRadius!
        const rad = item.blackoutRadius || 36.0;
        for (const other of this.destructibles) {
          if (other.kind === 'lamp' && other.alive && other.pos.distanceTo(item.pos) <= rad) {
            this.damageDestructible(other, 999, particles, null);
          }
        }
        return true;
      }

      if (item.kind === 'prop') {
        if (item.screenMesh) item.screenMesh.material = this.matDarkBroken;
        if (particles && particles.spawnBurst) {
          particles.spawnBurst(item.pos, item.sparkColor || 0x5ce8ff, 18, 8.0);
          particles.spawnBurst(item.pos, 0xffaa33, 8, 5.5);
        }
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
        minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2, isRamp: false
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
        minY: yLow, maxY: yHigh, minZ: centerZ - length / 2, maxZ: centerZ + length / 2,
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
      discGeo.rotateX(-Math.PI / 2); discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.10;
      padGroup.add(disc);
      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4); tipGeo.rotateX(Math.PI / 2);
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
      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x38d4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      portal.position.set(x, y + 1.6, z);
      const light = new THREE.PointLight(0x38d4ff, 1.6, 14);
      light.position.set(x, y + 1.8, z);
      this.group.add(gate, portal, light);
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
      ctx.fillStyle = '#0d121a'; ctx.fillRect(0, 0, w, w);

      ctx.fillStyle = '#1d2430';
      ctx.fillRect((half - 54) * scale, (half - 68) * scale, 11 * scale, 136 * scale);
      ctx.fillRect((half + 43) * scale, (half - 68) * scale, 11 * scale, 136 * scale);
      ctx.fillRect((half - 62) * scale, (half - 16) * scale,  9 * scale,  32 * scale);
      ctx.fillRect((half + 53) * scale, (half - 16) * scale,  9 * scale,  32 * scale);

      ctx.fillStyle = '#485260';
      ctx.fillRect((half - 40) * scale, (half - 84) * scale, 80 * scale, 168 * scale);

      ctx.fillStyle = '#181c22';
      ctx.fillRect((half - 15.2) * scale, (half - 72) * scale, 5.2 * scale, 144 * scale);
      ctx.fillRect((half + 10.0) * scale, (half - 72) * scale, 5.2 * scale, 144 * scale);

      ctx.fillStyle = '#2a6bb0';
      for (const cz of [-48, -30, -12, 6]) ctx.fillRect((half - 14.6) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);
      for (const cz of [-6, 12, 30, 48])   ctx.fillRect((half + 10.6) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);

      // Wszystkie 8 sklepów parterowych na minimapie
      ctx.fillStyle = '#9c5c2e';
      for (const sz of [-60, -24, 24, 60]) ctx.fillRect((half - 39.0) * scale, (half + sz - 5.8) * scale, 9.6 * scale, 11.6 * scale);
      ctx.fillStyle = '#2d8c68';
      for (const sz of [-60, -24, 24, 60]) ctx.fillRect((half + 29.4) * scale, (half + sz - 5.8) * scale, 9.6 * scale, 11.6 * scale);

      ctx.fillStyle = 'rgba(232, 185, 35, 0.34)';
      ctx.fillRect((half - 40) * scale, (half - 72) * scale, 80 * scale, 16 * scale);
      ctx.fillRect((half - 40) * scale, (half + 56) * scale, 80 * scale, 16 * scale);
      ctx.fillRect((half - 25) * scale, (half - 30.6) * scale, 50 * scale, 5.2 * scale);
      ctx.fillRect((half - 25) * scale, (half + 25.4) * scale, 50 * scale, 5.2 * scale);
    }

    update(dt, time, camPos = null) {
      // Migotanie zepsutych świetlówek w tunelach
      for (const f of this.flickerLights) {
        if (!f.alive) continue;
        const flick = Math.sin(time * 19 + f.phase) * Math.sin(time * 7.3 + f.phase * 2) > 0.78 ? 0.18 : 1.0;
        f.light.intensity = f.baseIntensity * flick;
        if (f.bulbMesh) f.bulbMesh.visible = flick > 0.5;
      }

      // Iskry na trzeciej szynie i transformatorach
      for (const s of this.thirdRailSparks) {
        s.mesh.visible = Math.sin(time * 16 + s.phase) > 0.86;
        s.mesh.rotation.y = time * 8;
      }

      // Miganie semaforów SBL, kogutów drezyny i lamp wentylatorów
      for (const b of this.ledBlinkers) {
        b.mesh.visible = Math.sin(time * b.rate + b.phase) > -0.35;
      }

      // Obrót wielkich wentylatorów wyciągowych w tunelach!
      for (const fan of this.spinningFans) {
        fan.rotor.rotation.x += dt * fan.speed;
      }

      // Animacja syczących wycieków pary z czerwonych rur!
      for (const jet of this.steamJets) {
        for (const p of jet.puffs) {
          const cycle = (time * 0.95 + p.offset) % 1.0;
          p.mesh.position.set(
            jet.origin.x + jet.dirX * cycle * 2.4,
            jet.origin.y + cycle * 0.85,
            jet.origin.z + Math.sin(time * 4 + p.offset * 12) * 0.25
          );
          const sc = 0.45 + cycle * 1.65;
          p.mesh.scale.setScalar(sc);
        }
      }

      // Delikatne migotanie śnieżących ekranów CRT w serwisie RTV
      for (const st of this.staticScreens) {
        if (!st.entry.alive) continue;
        st.mesh.visible = Math.sin(time * 28 + st.phase) > -0.82;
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
