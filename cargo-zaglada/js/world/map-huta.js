(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja 5. areny: Huta / Elektrociepłownia (Edycja Przemysłowa v2)
  if (Quake.CONFIG && Quake.CONFIG.MAPS) {
    Quake.CONFIG.MAPS.huta = {
      id: 'huta',
      name: 'Huta / Elektrociepłownia',
      description: 'Ogromny kompleks przemysłowy: wielki komin chłodniczy z portalem na szczyt (+32 m), 3-piętrowa przeszklona Sterownia z tarasem i konstrukcją stalową, 2-piętrowa Hala Turbin z ruchomą suwnicą, prasą hydrauliczną i połączonymi podziemnymi kanałami warsztatowymi, taśmociągi, głębokie kadzie z roztopioną stalą, bocznica z wagonem na rusztowaniu i gęsta sieć rurociągów.',
      skyType: 'huta',
      fogColor: 0x1b1512,
      fogDensity: 0.0082,
      mapSize: 180,
      voidY: -12,
      minimapLabel: 'HUTA / ELEKTROCIEPŁOWNIA'
    };
  }

  class MapHuta {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'huta';
      this.mapSize = 180;
      this.voidY = -12;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.conveyors = [];
      this.pickups = [];
      this.barrels = [];
      this.destructibles = [];
      this.flickerLights = [];
      this.ledBlinkers = [];
      this.steamPlumes = [];
      this.rotors = [];
      this.lavaBubbles = [];
      this.conveyorTextures = [];
      this.overheadCrane = null;
      this.hydraulicRam = null;
      this.lavaMat = null;
      this.lavaDeepMat = null;
      this._texCache = new Map();

      // 20 czystych i zweryfikowanych punktów spawnu
      this.spawnPoints = [
        new THREE.Vector3(-22.0, 0.1, -38.0), // Przy kominie chłodniczym
        new THREE.Vector3(-42.0, 0.1, -24.0), // Plac przed chłodnią
        new THREE.Vector3(-22.0, 0.1,   0.0), // Plac centralny zachodni
        new THREE.Vector3( 16.5, 0.1,   0.0), // Przed główną bramą Hali Turbin
        new THREE.Vector3( 38.0, 0.1, -38.0), // Hala Turbin północ
        new THREE.Vector3( 38.0, 0.1,  38.0), // Hala Turbin południe
        new THREE.Vector3( 56.0, 0.1,   0.0), // Walcownia / Prasa
        new THREE.Vector3( 42.0, 0.1, -55.0), // Bocznica kolejowa NE
        new THREE.Vector3(-48.0, 0.1,  44.0), // Parter Sterowni SW
        new THREE.Vector3(-12.0, 0.1,  56.0), // Plac południowy
        new THREE.Vector3(-12.0, 0.1, -56.0), // Plac północny
        new THREE.Vector3(  0.0, 0.1, -74.0), // Korytarz technologiczny N
        new THREE.Vector3( 14.0, 0.1,  74.0), // Korytarz magazynowy S
        new THREE.Vector3(-48.0, 5.1,  44.0), // 1. piętro Sterowni (Dyspozytornia)
        new THREE.Vector3(-48.0, 10.1, 44.0), // 2. piętro Sterowni
        new THREE.Vector3( 23.5, 5.7,   0.0), // Galeria górna Hali Turbin
        new THREE.Vector3(  0.0, 5.3,  44.0), // Oszklony korytarz nadziemny
        new THREE.Vector3(  0.0, 5.7, -26.0), // Górny pomost północny
        new THREE.Vector3( 29.0,-2.3, -22.0), // Kanał roboczy 1 (warsztatowy)
        new THREE.Vector3( 49.0,-2.3,   0.0)  // Kanał roboczy 3 (pod maszynami)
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

    // =========================================================
    // PROCEDURALNE TEKSTURY PRZEMYSŁOWE + WIELOWARSTWOWA ROZTOPIONA STAL
    // =========================================================
    _createHazardTexture(colA = '#e8b923', colB = '#181b20') {
      return this._cachedTex(`huta_haz_${colA}_${colB}`, () => {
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

    _createConveyorBeltTexture() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1d2026'; ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 32) {
        ctx.fillStyle = '#2d333d'; ctx.fillRect(0, y, 128, 6);
        ctx.fillStyle = '#e8a823';
        ctx.beginPath();
        ctx.moveTo(64, y + 8); ctx.lineTo(94, y + 24); ctx.lineTo(80, y + 24);
        ctx.lineTo(64, y + 15); ctx.lineTo(48, y + 24); ctx.lineTo(34, y + 24);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#d9981e'; ctx.fillRect(0, 0, 8, 128); ctx.fillRect(120, 0, 8, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 20);
      tex.anisotropy = 4; tex.needsUpdate = true;
      return tex;
    }

    // Głęboka, płynna tekstura roztopionej stali (512x512): żarzące żyły + płynny metal + wyspy ciemnego żużlu
    _createMoltenSteelSurfaceTexture() {
      return this._cachedTex('molten_steel_surf_512', () => {
        const size = 512;
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');

        // Baza: intensywny pomarańczowo-czerwony żar ciekłego metalu
        ctx.fillStyle = '#d93800';
        ctx.fillRect(0, 0, size, size);

        // 1. Szerokie pasma płynącej lawy / roztopionej surówki (bezszwowo przez zawijanie)
        for (let i = 0; i < 42; i++) {
          const y0 = this._hash(i, 1, 13) * size;
          const amp = 14 + this._hash(i, 2, 13) * 32;
          const w = 12 + this._hash(i, 3, 13) * 28;
          ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 232, 120, 0.78)' : 'rgba(255, 118, 12, 0.62)';
          ctx.lineWidth = w;
          ctx.beginPath();
          for (let x = -20; x <= size + 20; x += 16) {
            const yy = (y0 + Math.sin((x / size) * Math.PI * 2 + i) * amp);
            if (x === -20) ctx.moveTo(x, yy);
            else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }

        // 2. Białogorące rdzenie (white-hot molten cores)
        for (let i = 0; i < 55; i++) {
          const x = this._hash(i, 4, 19) * size;
          const y = this._hash(i, 5, 19) * size;
          const r = 16 + this._hash(i, 6, 19) * 44;
          for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
            if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
            const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
            g.addColorStop(0.0, 'rgba(255, 252, 200, 0.95)');
            g.addColorStop(0.38, 'rgba(255, 165, 28, 0.72)');
            g.addColorStop(0.75, 'rgba(210, 48, 4, 0.35)');
            g.addColorStop(1.0, 'rgba(140, 18, 0, 0.0)');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill();
          }
        }

        // 3. Ciemne, nieregularne kożuchy stygnącego żużlu z rozżarzoną obwódką
        for (let i = 0; i < 38; i++) {
          const cx = this._hash(i, 7, 29) * size;
          const cy = this._hash(i, 8, 29) * size;
          const rx = 14 + this._hash(i, 9, 29) * 28;
          const ry = 8 + this._hash(i, 10, 29) * 18;
          const rot = this._hash(i, 11, 29) * Math.PI;
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(rot);
          ctx.fillStyle = 'rgba(34, 12, 8, 0.78)';
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 130, 22, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1.6, 1.6);
        tex.anisotropy = 4; tex.needsUpdate = true;
        return tex;
      });
    }

    _createMoltenDeepTexture() {
      return this._cachedTex('molten_deep_256', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ff6a00'; ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 45; i++) {
          const x = this._hash(i, 1, 41) * 256;
          const y = this._hash(i, 2, 41) * 256;
          const r = 18 + this._hash(i, 3, 41) * 42;
          const g = ctx.createRadialGradient(x, y, 2, x, y, r);
          g.addColorStop(0, 'rgba(255, 255, 210, 0.95)');
          g.addColorStop(0.55, 'rgba(255, 130, 15, 0.55)');
          g.addColorStop(1, 'rgba(200, 35, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2); tex.needsUpdate = true;
        return tex;
      });
    }

    _createControlPanelTexture() {
      return this._cachedTex('ctrl_panel', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#1b222c'; ctx.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 4; i++) {
          const cx = 34 + i * 62;
          ctx.fillStyle = '#0d1218'; ctx.beginPath(); ctx.arc(cx, 38, 22, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#5ce8ff'; ctx.lineWidth = 2; ctx.stroke();
          ctx.strokeStyle = '#ff5522'; ctx.beginPath(); ctx.moveTo(cx, 38); ctx.lineTo(cx + 12, 26); ctx.stroke();
        }
        const cols = ['#44ff88', '#ffd238', '#ff3822', '#5ce8ff'];
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < 10; col++) {
            ctx.fillStyle = cols[(r * 3 + col) % cols.length];
            ctx.fillRect(14 + col * 23, 76 + r * 20, 14, 11);
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      });
    }

    _createCorrugatedCladdingTexture(baseHex = '#3c4957') {
      return this._cachedTex(`cladding_${baseHex}`, () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
        for (let x = 0; x < 256; x += 16) {
          ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x, 0, 5, 256);
          ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + 8, 0, 5, 256);
        }
        ctx.fillStyle = 'rgba(130, 56, 20, 0.25)';
        ctx.fillRect(0, 200, 256, 56);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4; tex.needsUpdate = true;
        return tex;
      });
    }

    _createCoolingTowerTexture() {
      return this._cachedTex('cooling_tower_concrete', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#75797d'; ctx.fillRect(0, 0, 256, 256);
        for (let x = 0; x < 256; x += 16) {
          ctx.fillStyle = 'rgba(25,28,32,0.18)'; ctx.fillRect(x, 0, 3, 256);
          ctx.fillStyle = 'rgba(220,225,230,0.08)'; ctx.fillRect(x + 3, 0, 2, 256);
        }
        for (let y = 0; y < 256; y += 32) {
          ctx.fillStyle = 'rgba(20,22,25,0.22)'; ctx.fillRect(0, y, 256, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 2); tex.needsUpdate = true;
        return tex;
      });
    }

    // =========================================================
    // GŁÓWNA METODA BUDOWY HUTY / ELEKTROCIEPŁOWNI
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
      this.matAsphalt = new THREE.MeshStandardMaterial({
        color: 0x3a3d42, map: asphalt.map, bumpMap: asphalt.bumpMap,
        bumpScale: 0.09, roughness: 0.90, metalness: 0.10
      });
      this.matCladdingBlue = new THREE.MeshStandardMaterial({
        map: this._createCorrugatedCladdingTexture('#35485c'), roughness: 0.56, metalness: 0.58
      });
      this.matCladdingRust = new THREE.MeshStandardMaterial({
        map: this._createCorrugatedCladdingTexture('#5e3829'), roughness: 0.68, metalness: 0.45
      });
      this.matTowerConcrete = new THREE.MeshStandardMaterial({
        map: this._createCoolingTowerTexture(), roughness: 0.86, metalness: 0.08, side: THREE.DoubleSide
      });
      this.matTowerRed = new THREE.MeshStandardMaterial({ color: 0xb82820, roughness: 0.65, metalness: 0.14, side: THREE.DoubleSide });
      this.matTowerWhite = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.72, metalness: 0.10, side: THREE.DoubleSide });
      this.matTurbineGreen = new THREE.MeshStandardMaterial({ color: 0x256655, roughness: 0.42, metalness: 0.62 });
      this.matCraneYellow = new THREE.MeshStandardMaterial({ color: 0xe0a21c, roughness: 0.46, metalness: 0.48 });
      this.matHazard = new THREE.MeshStandardMaterial({ map: this._createHazardTexture('#e8b923', '#191d24'), roughness: 0.52, metalness: 0.35 });
      this.matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.48, metalness: 0.78 });
      this.matSteelBeam = new THREE.MeshStandardMaterial({ color: 0x38414d, roughness: 0.44, metalness: 0.80 });
      this.matCopper = new THREE.MeshStandardMaterial({ color: 0xc27032, roughness: 0.34, metalness: 0.88 });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x868f99, roughness: 0.46, metalness: 0.62 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xc23426, roughness: 0.44, metalness: 0.50 });
      this.matPipeBlue = new THREE.MeshStandardMaterial({ color: 0x286bb4, roughness: 0.44, metalness: 0.50 });
      this.matPipeYellow = new THREE.MeshStandardMaterial({ color: 0xdba224, roughness: 0.46, metalness: 0.48 });
      this.matSleeperWood = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.92, metalness: 0.06 });
      this.matPalletWood = new THREE.MeshStandardMaterial({ color: 0x7c5a38, roughness: 0.88, metalness: 0.05 });
      this.matRefractory = new THREE.MeshStandardMaterial({ color: 0x36201a, roughness: 0.88, metalness: 0.20 });
      this.matSlag = new THREE.MeshStandardMaterial({ color: 0x241410, roughness: 0.82, metalness: 0.35 });
      this.matCoal = new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.96, metalness: 0.08 });
      this.matGlass = new THREE.MeshStandardMaterial({
        color: 0x7cb8d4, roughness: 0.12, metalness: 0.52, transparent: true, opacity: 0.34
      });
      this.matGrate = new THREE.MeshStandardMaterial({ color: 0x3e4550, roughness: 0.58, metalness: 0.78 });
      this.matCtrlPanel = new THREE.MeshBasicMaterial({ map: this._createControlPanelTexture() });
      this.matGlowOrange = new THREE.MeshBasicMaterial({ color: 0xff7722 });
      this.matGlowCyan = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
      this.matGlowRed = new THREE.MeshBasicMaterial({ color: 0xff2b1f });
      this.matGlowGreen = new THREE.MeshBasicMaterial({ color: 0x44ff88 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xdff7ff });
      this.matDarkBroken = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.30 });
      this.matSteam = new THREE.MeshBasicMaterial({ color: 0xe6f0fa, transparent: true, opacity: 0.32, depthWrite: false });

      this.lavaMat = new THREE.MeshBasicMaterial({
        map: this._createMoltenSteelSurfaceTexture(),
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide
      });
      this.lavaDeepMat = new THREE.MeshBasicMaterial({
        map: this._createMoltenDeepTexture()
      });

      // =========================================================
      // 1. FUNDAMENT (Y = -2.4) + POSADZKA PARTERU (Y = 0.0) Z CZYSTYMI WYCIĘCIAMI
      // =========================================================
      this._addBox(0, -2.7, 0, 174.0, 0.6, 174.0, this.matConcrete, 5.0); // dno wszystkich kanałów = Y -2.4

      let floorRects = [[-84, 84, -84, 84]];
      const floorCutouts = [
        [ 26.0, 32.0, -32.0,  -8.0], // Kanał roboczy 1 (Hala Turbin N)
        [ 26.0, 32.0,   8.0,  32.0], // Kanał roboczy 2 (Hala Turbin S)
        [ 46.0, 52.0, -24.0,  24.0], // Kanał roboczy 3 (Walcownia — długi, 100% czyste przejścia!)
        [ 32.0, 46.0, -18.2, -14.2], // Podziemny łącznik kanałów N (daleko od wszystkich ramp!)
        [ 32.0, 46.0,  14.2,  18.2], // Podziemny łącznik kanałów S (daleko od wszystkich ramp!)
        [ 28.0, 56.0, -66.0, -61.0], // Kanał roboczy 4 (Warsztat pod wagonem kolejowym NE!)
        [ -6.5,  6.5, -23.0, -10.0], // Kadź z roztopioną stalą N (głęboka, 50 cm zanurzenia!)
        [ -6.5,  6.5,  10.0,  23.0]  // Kadź z roztopioną stalą S (głęboka, 50 cm zanurzenia!)
      ];
      for (const hole of floorCutouts) {
        floorRects = this._subtractRect(floorRects, hole);
      }
      for (const [x0, x1, z0, z1] of floorRects) {
        this._addBox((x0 + x1) / 2, -1.2, (z0 + z1) / 2, x1 - x0, 2.4, z1 - z0, this.matAsphalt, 5.0);
      }

      // Mury obwodowe kompleksu (X/Z = ±84.5)
      this._addBox(0, 7.5, -84.5, 170.0, 16.0, 1.2, this.matConcrete, 5.0);
      this._addBox(0, 7.5,  84.5, 170.0, 16.0, 1.2, this.matConcrete, 5.0);
      this._addBox(-84.5, 7.5, 0, 1.2, 16.0, 170.0, this.matConcrete, 5.0);
      this._addBox( 84.5, 7.5, 0, 1.2, 16.0, 170.0, this.matConcrete, 5.0);

      // 2. WIELKI KOMIN CHŁODNICZY (NW) + PORTAL NA SZCZYT (+32 m)
      this._buildCoolingTowerAndPortal();

      // 3. 3-PIĘTROWY BUDYNEK STEROWNI Z BOGATĄ KONSTRUKCJĄ STALOWĄ, TARASEM I PRZESZKLENIAMI (SW)
      this._buildControlBuildingSW();

      // 4. 2-PIĘTROWA HALA TURBIN, KRATOWNICE, KANAŁY Z CZYSTYMI ŁĄCZNIKAMI, MASZYNY I SUWNICA (EAST)
      this._buildTurbineHallAndPits();

      // 5. CENTRALNY WIELKI PIEC Z PEŁNĄ KOLIZJĄ, GŁĘBOKIE KADZIE Z LAWĄ (50 cm), TAŚMOCIĄGI I MOSTY
      this._buildCentralFoundryAndConveyors();

      // 6. KORYTARZE TECHNOLOGICZNE, BOCZNICA Z PODKŁADAMI, RUSZTOWANIEM POD SZYNY I WAGONEM NA KOŁACH (NE)
      this._buildCorridorsAndRailSiding();

      // 7. ROZBUDOWANA SIEĆ GRUBYCH I CIENKICH RUR PRZEMYSŁOWYCH NA CAŁEJ MAPIE
      this._buildIndustrialPipingNetwork();

      // 8. ZWERYFIKOWANE 3D WYRZUTNIE KIERUNKOWE (ZERO ZDERZEŃ Z MOSTKAMI I SUFITAMI!)
      // 1) Niebieska (Plac NW -> Górny Pomost Północny Y=5.55)
      this._addJumpPad(-24.0, 0.08, -18.5, 18.2,  5.0, -7.2, '#38d4ff', '#99ecff');
      // 2) Niebieska (Plac SW -> 1. piętro / Zewnętrzny Taras Sterowni Y=5.0)
      this._addJumpPad(-11.0, 0.08,  32.0, 18.5, -13.0,  0.0, '#38d4ff', '#99ecff');
      // 3) Fioletowa (NA SOLIDNYM TARASIE 1. piętra Sterowni Y=5.0 -> DACH Sterowni Y=14.5!)
      this._addJumpPad(-24.2, 5.08,  32.0, 26.8, -5.6,  1.8, '#a84dff', '#e0aaff');
      // 4) Niebieska (Plac przed Sterownią -> bezpośrednio na DACH Sterowni Y=14.5!)
      this._addJumpPad(-36.0, 0.08,  17.0, 31.4,  0.0,  6.4, '#38d4ff', '#99ecff');
      // 5) Pomarańczowa (Hala Turbin N, otwarta przestrzeń -> Galeria Wschodnia N Y=5.6)
      this._addJumpPad( 54.5, 0.08, -36.5, 19.6, 14.5,  0.0, '#ff9914', '#ffcc55');
      // 6) Pomarańczowa (Hala Turbin S, otwarta przestrzeń -> Galeria Wschodnia S Y=5.6)
      this._addJumpPad( 54.5, 0.08,  36.5, 19.6, 14.5,  0.0, '#ff9914', '#ffcc55');
      // 7) Niebieska (Plac NE przy bocznicy -> DACH Korytarza Północnego Y=5.05!)
      this._addJumpPad( 18.0, 0.08, -58.5, 18.4, -7.5, -13.0, '#38d4ff', '#99ecff');
      // 8) Pomarańczowa (Korona Komina Chłodniczego Y=32.0 -> spektakularny lot nad placem!)
      this._addJumpPad(-42.8,32.08, -54.0, 14.5, 18.0,  8.0, '#ff9914', '#ffcc55');

      // 9. BECZKI TNT (16 SZT.)
      const barrelCoords = [
        [-32.0, 0.0, -32.0], [-20.0, 0.0, -10.0], [ 16.0, 0.0, -24.0], [ 16.0, 0.0,  24.0],
        [ 36.0, 0.0,  -8.0], [ 36.0, 0.0,   8.0], [ 58.0, 0.0, -10.0], [ 58.0, 0.0,  10.0],
        [ 29.0,-2.4, -22.0], [ 29.0,-2.4,  22.0], [ 49.0,-2.4,   0.0], [ 42.0,-2.4, -63.5],
        [-42.0, 5.0,  34.0], [-42.0,10.0,  52.0], [ 23.5, 5.6, -24.0], [ 23.5, 5.6,  24.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // 10. BONUSY 3D (24 SZT. — WSZYSTKIE NA CZYSTYCH PODŁOGACH, ZERO POD TEKSTURAMI!)
      this._addPickup('quad',   15, new THREE.Vector3(-54.0, 32.85, -65.2)); // Korona komina chłodniczego N!
      this._addPickup('ammo',   30, new THREE.Vector3(-42.8, 32.85, -45.5)); // Korona komina chłodniczego SE
      this._addPickup('armor',  50, new THREE.Vector3(  0.0,  4.40,   5.4)); // Centralny pomost przy Wielkim Piecu (przed rdzeniem!)
      this._addPickup('health', 50, new THREE.Vector3(-54.0,  0.85, -42.0)); // Pod kominem chłodniczym
      this._addPickup('health', 50, new THREE.Vector3(-48.0,  5.85,  44.0)); // 1. piętro Sterowni
      this._addPickup('armor',  50, new THREE.Vector3(-48.0, 10.85,  44.0)); // 2. piętro Sterowni
      this._addPickup('ammo',   30, new THREE.Vector3(-48.0, 15.35,  44.0)); // Dach Sterowni
      this._addPickup('health', 25, new THREE.Vector3(-42.0,  0.85,  44.0)); // Parter Sterowni
      this._addPickup('armor',  50, new THREE.Vector3( 29.0, -1.55, -24.5)); // Dno Kanału Roboczego 1 (czysta strefa!)
      this._addPickup('ammo',   30, new THREE.Vector3( 29.0, -1.55,  24.5)); // Dno Kanału Roboczego 2 (czysta strefa!)
      this._addPickup('health', 50, new THREE.Vector3( 49.0, -1.55,   6.0)); // Dno Kanału Roboczego 3 (poza kładką!)
      this._addPickup('armor',  50, new THREE.Vector3( 42.0, -1.55, -63.5)); // Pod wagonem kolejowym w kanale NE!
      this._addPickup('health', 25, new THREE.Vector3( 35.6,  2.33, -63.5)); // Na pomoście wagonu kolejowego (obok zwojów!)
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0,  6.03,  44.0)); // Oszklony korytarz nadziemny
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0,  6.40, -26.0)); // Górny pomost północny
      this._addPickup('health', 50, new THREE.Vector3( 38.0,  6.45,   0.0)); // Środkowy pomost Hali Turbin
      this._addPickup('armor',  25, new THREE.Vector3( 71.8,  6.45, -26.0)); // Galeria Wschodnia N (środek podestu!)
      this._addPickup('ammo',   30, new THREE.Vector3( 71.8,  6.45,  26.0)); // Galeria Wschodnia S (środek podestu!)
      this._addPickup('health', 25, new THREE.Vector3(-15.5,  1.19,   0.0)); // Środek Taśmociągu W
      this._addPickup('health', 25, new THREE.Vector3( 12.5,  1.19,   0.0)); // Środek Taśmociągu E
      this._addPickup('ammo',   30, new THREE.Vector3(  0.0,  0.85, -74.0)); // Korytarz Technologiczny N
      this._addPickup('ammo',   30, new THREE.Vector3(  6.0,  5.90, -74.0)); // Dach Korytarza Północnego (cel skoczni #7!)
      this._addPickup('health', 25, new THREE.Vector3( 14.0,  0.85,  74.0)); // Korytarz Magazynowy S
      this._addPickup('armor',  25, new THREE.Vector3( 61.0,  0.85,   0.0)); // Między walcarką a prasą (czysta posadzka)
    }

    // =========================================================
    // 2. WIELKI KOMIN CHŁODNICZY (+32 m) + PORTAL NA SZCZYT I KŁĘBY PARY
    // =========================================================
    _buildCoolingTowerAndPortal() {
      const cx = -54.0, cz = -54.0;

      const strutGeo = new THREE.CylinderGeometry(0.42, 0.50, 5.8, 8);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const px = cx + Math.cos(a) * 16.2;
        const pz = cz + Math.sin(a) * 16.2;
        const p1 = new THREE.Mesh(strutGeo, this.matConcrete);
        p1.position.set(px, 2.5, pz);
        p1.rotation.z = Math.sin(a) * 0.28;
        p1.rotation.x = -Math.cos(a) * 0.28;
        p1.castShadow = true;
        this.group.add(p1);

        this.colliders.push({
          minX: px - 0.65, maxX: px + 0.65, minY: 0, maxY: 5.2, minZ: pz - 0.65, maxZ: pz + 0.65, isRamp: false
        });
      }

      const segs = 11;
      const yStart = 4.8, yEnd = 32.0;
      const segH = (yEnd - yStart) / segs;
      const radiusAt = (t) => {
        const u = t - 0.65;
        return 11.2 + u * u * 13.8;
      };

      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const rBot = radiusAt(t0), rTop = radiusAt(t1);
        const yMid = yStart + (s + 0.5) * segH;
        const mat = (s === segs - 1 || s === segs - 3)
          ? this.matTowerRed
          : (s === segs - 2 ? this.matTowerWhite : this.matTowerConcrete);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 24, 1, true), mat);
        cyl.position.set(cx, yMid, cz);
        cyl.castShadow = true; cyl.receiveShadow = true;
        this.group.add(cyl);
      }

      const basinRing = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.35, 8, 28), this.matConcrete);
      basinRing.rotation.x = Math.PI / 2; basinRing.position.set(cx, 0.28, cz);
      this.group.add(basinRing);

      // Podium portalu w centrum komina
      this._addBox(cx, 0.16, cz, 5.2, 0.32, 5.2, this.matMetal, 2.5);
      this._addVisualBox(cx, 0.34, cz, 3.8, 0.04, 3.8, this.matGlowCyan, 0);
      const signPortal = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('PORTAL -> SZCZYT KOMINA (+32m)', '#10243d', '#5ce8ff', '#ffd238')
      });
      this._addVisualBox(cx, 3.9, cz + 2.2, 5.4, 0.78, 0.16, signPortal, 0);
      this._addVisualBox(cx, 3.9, cz - 2.2, 5.4, 0.78, 0.16, signPortal, 0);
      this._addTeleporter(cx, 0.32, cz, new THREE.Vector3(cx, 32.5, cz + 11.2), 0x38d4ff);

      // Korona komina (Y = 32.0 m)
      const topY = 31.8;
      this._addBox(cx, topY, cz - 11.2, 27.6, 0.42, 5.2, this.matMetal, 3.0);
      this._addBox(cx, topY, cz + 11.2, 27.6, 0.42, 5.2, this.matMetal, 3.0);
      this._addBox(cx - 11.2, topY, cz, 5.2, 0.42, 17.2, this.matMetal, 3.0);
      this._addBox(cx + 11.2, topY, cz, 5.2, 0.42, 17.2, this.matMetal, 3.0);

      for (const s of [-1, 1]) {
        this._addBox(cx - 8.2, topY + 0.70, cz + s * 13.6, 10.6, 0.98, 0.28, this.matHazard, 2.5);
        this._addBox(cx + 8.2, topY + 0.70, cz + s * 13.6, 10.6, 0.98, 0.28, this.matHazard, 2.5);
        this._addBox(cx + s * 13.6, topY + 0.70, cz - 8.2, 0.28, 0.98, 10.6, this.matHazard, 2.5);
        this._addBox(cx + s * 13.6, topY + 0.70, cz + 8.2, 0.28, 0.98, 10.6, this.matHazard, 2.5);
        this._addBox(cx, topY + 0.56, cz + s * 8.6, 17.4, 0.72, 0.22, this.matDarkSteel, 2.0);
        this._addBox(cx + s * 8.6, topY + 0.56, cz, 0.22, 0.72, 17.4, this.matDarkSteel, 2.0);
      }

      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), this.matDarkSteel);
        mast.position.set(cx + sx * 13.4, topY + 1.4, cz + sz * 13.4);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), this.matGlowRed.clone());
        bulb.position.set(cx + sx * 13.4, topY + 2.7, cz + sz * 13.4);
        this.group.add(mast, bulb);
        this.ledBlinkers.push({ mesh: bulb, phase: (sx + sz) * 0.8, rate: 3.0 });
      }

      this._addTeleporter(cx - 11.2, topY + 0.22, cz, new THREE.Vector3(-48.0, 10.5, 44.0), 0xff9922);

      const steamGeo = new THREE.DodecahedronGeometry(3.2, 1);
      for (let i = 0; i < 8; i++) {
        const puff = new THREE.Mesh(steamGeo, this.matSteam);
        puff.position.set(cx, 31.0 + i * 2.2, cz);
        this.group.add(puff);
        this.steamPlumes.push({
          mesh: puff,
          origin: new THREE.Vector3(cx, 29.0, cz),
          offset: i / 8,
          maxH: 18.0,
          baseScale: 1.45,
          driftX: 1.8,
          driftZ: 1.2
        });
      }
    }

    // =========================================================
    // 3. 3-PIĘTROWY BUDYNEK STEROWNI Z KONSTRUKCJĄ STALOWĄ, TARASEM I PRZESZKLENIAMI (SW)
    // =========================================================
    _buildControlBuildingSW() {
      const x0 = -70.0, x1 = -28.0, z0 = 24.0, z1 = 64.0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; // (-49, 44)

      const ctrlSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('STEROWNIA GŁÓWNA • BLOK B-3', '#162436', '#ffd238', '#5ce8ff')
      });
      this._addVisualBox(x1 + 0.35, 14.9, cz, 0.16, 1.35, 14.0, ctrlSign, 0);
      this._addVisualBox(cx, 14.9, z0 - 0.35, 14.0, 1.35, 0.16, ctrlSign, 0);

      const addFloorWithHoles = (yTop, holes, mat) => {
        let rects = [[x0, x1, z0, z1]];
        for (const h of holes) rects = this._subtractRect(rects, h);
        for (const [rx0, rx1, rz0, rz1] of rects) {
          this._addBox((rx0 + rx1) / 2, yTop - 0.22, (rz0 + rz1) / 2, rx1 - rx0, 0.44, rz1 - rz0, mat, 4.0);
        }
      };

      addFloorWithHoles(5.0,  [[-67.0, -60.0, 32.0, 48.0]], this.matConcrete);
      addFloorWithHoles(10.0, [[-58.0, -52.0, 32.0, 48.0]], this.matConcrete);
      addFloorWithHoles(14.5, [[-67.0, -60.0, 48.0, 60.0]], this.matConcrete);

      // Rampy / schody między wszystkimi 3 piętrami i na dach + stalowe poręcze przy otworach!
      this._addRampZ(-63.5, 0.0,  5.0, 40.0, 5.6, 16.0,  1, this.matMetal, true);
      this._addRampZ(-55.0, 5.0, 10.0, 40.0, 5.0, 16.0, -1, this.matMetal, true);
      this._addRampZ(-63.5,10.0, 14.5, 54.0, 5.4, 12.0,  1, this.matMetal, true);

      // Balustrady ochronne wokół otworów schodowych na 1. piętrze, 2. piętrze i dachu
      this._addBox(-59.9,  5.55, 40.0, 0.18, 1.0, 16.0, this.matHazard, 2.0);
      this._addBox(-67.1,  5.55, 40.0, 0.18, 1.0, 16.0, this.matHazard, 2.0);
      this._addBox(-51.9, 10.55, 40.0, 0.18, 1.0, 16.0, this.matHazard, 2.0);
      this._addBox(-58.1, 10.55, 40.0, 0.18, 1.0, 16.0, this.matHazard, 2.0);
      this._addBox(-59.9, 15.05, 54.0, 0.18, 1.0, 12.0, this.matHazard, 2.0);
      this._addBox(-67.1, 15.05, 54.0, 0.18, 1.0, 12.0, this.matHazard, 2.0);

      // ZEWNĘTRZNY STALOWY TARAS / BALKON 1. PIĘTRA (X = -28..-21.5, Z = 26..38, Y = 5.0) dla fioletowej skoczni!
      this._addBox(-24.75, 4.78, 32.0, 6.5, 0.44, 12.0, this.matGrate, 3.0);
      // Stalowe kolumny i zastrzały podtrzymujące taras
      for (const tz of [26.6, 37.4]) {
        this._addBox(-21.9, 2.35, tz, 0.55, 4.7, 0.55, this.matSteelBeam, 2.5);
        this._addPipeSegment(-27.8, 2.2, tz, -21.9, 4.6, tz, 0.14, this.matSteelBeam, false, false);
      }
      // Balustrady tarasu (z szerokim otwarciem od wschodu na wlot ze skoczni #2!)
      this._addBox(-24.75, 5.48, 26.15, 6.4, 0.96, 0.22, this.matHazard, 2.0);
      this._addBox(-24.75, 5.48, 37.85, 6.4, 0.96, 0.22, this.matHazard, 2.0);

      // --- PRZESZKLONE ŚCIANY ZEWNĘTRZNE NA WSZYSTKICH 3 PIĘTRACH ---
      const floorSpecs = [
        { y0: 0.0,  y1: 5.0,  openN: true,  openE: true,  openS: true,  balconyDoor: false },
        { y0: 5.0,  y1: 10.0, openN: false, openE: true,  openS: false, balconyDoor: true  }, // E: drzwi na most (Z=44) ORAZ na taras (Z=32)!
        { y0: 10.0, y1: 14.5, openN: false, openE: false, openS: false, balconyDoor: false }
      ];

      for (const fl of floorSpecs) {
        const h = fl.y1 - fl.y0;
        const ym = (fl.y0 + fl.y1) / 2;

        this._addGlazedWallZ(x0, z0, z1, fl.y0, fl.y1, false, false);
        if (fl.balconyDoor) {
          // 1. piętro ściana Wschodnia z dwoma przejściami: Z=30..34 (taras ze skocznią) i Z=41.5..46.5 (oszklony most)!
          this._addGlazedWallZ(x1, z0, 30.0, fl.y0, fl.y1, false, true);
          this._addBox(x1, fl.y1 - 0.55, 32.0, 0.42, 1.1, 4.0, this.matCladdingBlue, 3.0);
          this._addGlazedWallZ(x1, 34.0, 41.4, fl.y0, fl.y1, false, true);
          this._addBox(x1, fl.y1 - 0.55, 44.0, 0.42, 1.1, 5.2, this.matCladdingBlue, 3.0);
          this._addGlazedWallZ(x1, 46.6, z1, fl.y0, fl.y1, false, true);
        } else {
          this._addGlazedWallZ(x1, z0, z1, fl.y0, fl.y1, fl.openE, true);
        }
        this._addGlazedWallX(z0, x0, x1, fl.y0, fl.y1, fl.openN, true);
        this._addGlazedWallX(z1, x0, x1, fl.y0, fl.y1, fl.openS, false);

        // Narożne i pośrednie kolumny stalowe szkieletu budynku!
        for (const px of [x0, -56.0, -42.0, x1]) for (const pz of [z0, z1]) {
          this._addBox(px, ym, pz, 0.9, h, 0.9, this.matDarkSteel, 3.0);
        }
        // Wewnętrzne słupy konstrukcyjne + belki stropowe (podciągi stalowe pod sufitem każdego piętra!)
        for (const px of [-48.0, -35.0]) for (const pz of [34.0, 54.0]) {
          this._addBox(px, ym, pz, 0.72, h, 0.72, this.matSteelBeam, 3.0);
        }
        for (const pz of [34.0, 44.0, 54.0]) {
          this._addVisualBox(cx, fl.y1 - 0.56, pz, x1 - x0 - 1.2, 0.42, 0.36, this.matSteelBeam, 3.0);
        }
        for (const px of [-56.0, -48.0, -35.0]) {
          this._addVisualBox(px, fl.y1 - 0.56, cz, 0.36, 0.42, z1 - z0 - 1.2, this.matSteelBeam, 3.0);
        }
        // Korytka kablowe i kanały wentylacyjne pod sufitem każdego piętra!
        this._addVisualBox(-38.0, fl.y1 - 0.78, cz, 0.95, 0.38, 36.0, this.matPipeIso, 3.0);
      }

      // Parapet na dachu (z obniżonym wejściem N dla skoczni #4!) + centrala wentylacyjna i maszt
      this._addBox(-55.5, 15.0, z0 + 0.25, 29.0, 1.0, 0.45, this.matConcrete, 3.0);
      this._addBox(-30.0, 15.0, z0 + 0.25,  4.0, 1.0, 0.45, this.matConcrete, 3.0); // Szeroka luka X=-41..-32 dla skoczni #4!
      this._addBox(cx, 15.0, z1 - 0.25, 42.0, 1.0, 0.45, this.matConcrete, 3.0);
      this._addBox(x0 + 0.25, 15.0, cz, 0.45, 1.0, 40.0, this.matConcrete, 3.0);
      this._addBox(x1 - 0.25, 15.0, z0 + 4.0, 0.45, 1.0, 8.0, this.matConcrete, 3.0); // Luka Z=32..38 dla fioletowej skoczni #3!
      this._addBox(x1 - 0.25, 15.0, z1 - 12.0, 0.45, 1.0, 24.0, this.matConcrete, 3.0);

      // Nadbudówka techniczna i kratownica antenowa na dachu
      this._addBox(-38.0, 15.8, 56.0, 6.4, 2.6, 4.6, this.matCladdingBlue, 3.0);
      this._addBox(-54.0, 15.4, 29.0, 5.2, 1.8, 3.2, this.matSteelBeam, 2.5); // Chiller dachowy
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.22, 8.5, 8), this.matDarkSteel);
      ant.position.set(-38.0, 19.8, 56.0);
      const antBulb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), this.matGlowRed.clone());
      antBulb.position.set(-38.0, 24.2, 56.0);
      this.group.add(ant, antBulb);
      this.ledBlinkers.push({ mesh: antBulb, phase: 1.5, rate: 2.8 });

      // --- BOGATE WYPOSAŻENIE WNĘTRZ NA WSZYSTKICH 3 PIĘTRACH STEROWNI ---
      // Parter: rozdzielnia z rzędem szaf elektrycznych i wewnętrznymi ścianami działowymi z drzwiami
      this._addBox(-43.0, 2.4, 34.0, 13.0, 4.8, 0.45, this.matConcrete, 3.5);
      this._addBox(-43.0, 2.4, 54.0, 13.0, 4.8, 0.45, this.matConcrete, 3.5);
      for (let sx = -47; sx <= -37; sx += 3.2) {
        this._addBox(sx, 1.25, 35.2, 2.1, 2.5, 1.1, this.matDarkSteel, 2.5);
        this._addVisualBox(sx, 1.8, 35.78, 1.75, 0.65, 0.06, this.matCtrlPanel, 0);
        this._addBox(sx, 1.25, 52.8, 2.1, 2.5, 1.1, this.matDarkSteel, 2.5);
      }

      // 1. Piętro (Główna Dyspozytornia): pulpity sterownicze, zbijalne monitory CRT, szafy serwerowe i przeszklona ścianka biura!
      for (const pz of [34.0, 54.0]) {
        this._addBox(-41.0, 5.55, pz, 11.5, 1.1, 1.4, this.matDarkSteel, 2.5);
        this._addVisualBox(-41.0, 6.14, pz, 11.0, 0.08, 1.1, this.matCtrlPanel, 0);
        for (const mx of [-45.0, -41.0, -37.0]) {
          this._addBreakableCrt(mx, 6.18, pz, pz < 44 ? 0 : Math.PI);
        }
      }
      this._addGlazedWallZ(-33.5, 48.0, 63.0, 5.0, 10.0, false, true); // Przeszklony boks kierownika zmiany

      // 2. Piętro (Sala Narad i Archiwum): stół kreślarski, przeszklone boksy biurowe, regały i stanowiska CRT
      this._addBox(-41.0, 10.45, 44.0, 6.4, 0.9, 3.0, this.matPalletWood, 2.5);
      this._addBreakableCrt(-39.0, 10.92, 44.0, -Math.PI / 2);
      this._addBox(-41.0, 11.4, 59.5, 12.0, 2.8, 1.4, this.matSteelBeam, 2.5);
      this._addGlazedWallX(34.0, -47.0, -30.0, 10.0, 14.5, true, true);

      this._addBreakableLamp(-44.0, 4.35, 44.0, 0xd8f4ff, 1.9, 28);
      this._addBreakableLamp(-44.0, 9.35, 44.0, 0xffe0a6, 2.0, 30);
      this._addBreakableLamp(-44.0, 13.85, 44.0, 0xd8f4ff, 1.8, 28);
    }

    _addGlazedWallZ(x, z0, z1, y0, y1, hasCenterDoor, breakable = true) {
      const mid = (z0 + z1) / 2;
      const h = y1 - y0;
      const t = 0.42;

      const buildBay = (za, zb) => {
        const bw = zb - za;
        if (bw < 1.0) return;
        const bm = (za + zb) / 2;
        this._addBox(x, y0 + 0.525, bm, t, 1.05, bw, this.matCladdingBlue, 3.5);
        this._addBox(x, y1 - 0.475, bm, t, 0.95, bw, this.matCladdingBlue, 3.5);
        const panes = Math.max(1, Math.round(bw / 5.5));
        const pw = bw / panes;
        for (let i = 0; i < panes; i++) {
          const pMid = za + (i + 0.5) * pw;
          if (i > 0) this._addBox(x, (y0 + y1) / 2, za + i * pw, t + 0.08, h, 0.24, this.matDarkSteel, 2.0);
          if (breakable) {
            this._addBreakableGlass(x, y0 + 1.05 + (h - 2.0) / 2, pMid, 0.10, h - 2.0, pw - 0.28);
          } else {
            this._addVisualBox(x, y0 + 1.05 + (h - 2.0) / 2, pMid, 0.08, h - 2.0, pw - 0.28, this.matGlass, 0);
          }
        }
      };

      if (hasCenterDoor) {
        buildBay(z0, mid - 2.6);
        buildBay(mid + 2.6, z1);
        this._addBox(x, y1 - 0.55, mid, t, 1.1, 5.2, this.matCladdingBlue, 3.0);
      } else {
        buildBay(z0, z1);
      }
    }

    _addGlazedWallX(z, x0, x1, y0, y1, hasCenterDoor, breakable = true) {
      const mid = (x0 + x1) / 2;
      const h = y1 - y0;
      const t = 0.42;

      const buildBay = (xa, xb) => {
        const bw = xb - xa;
        if (bw < 1.0) return;
        const bm = (xa + xb) / 2;
        this._addBox(bm, y0 + 0.525, z, bw, 1.05, t, this.matCladdingBlue, 3.5);
        this._addBox(bm, y1 - 0.475, z, bw, 0.95, t, this.matCladdingBlue, 3.5);
        const panes = Math.max(1, Math.round(bw / 5.5));
        const pw = bw / panes;
        for (let i = 0; i < panes; i++) {
          const pMid = xa + (i + 0.5) * pw;
          if (i > 0) this._addBox(xa + i * pw, (y0 + y1) / 2, z, 0.24, h, t + 0.08, this.matDarkSteel, 2.0);
          if (breakable) {
            this._addBreakableGlass(pMid, y0 + 1.05 + (h - 2.0) / 2, z, pw - 0.28, h - 2.0, 0.10);
          } else {
            this._addVisualBox(pMid, y0 + 1.05 + (h - 2.0) / 2, z, pw - 0.28, h - 2.0, 0.08, this.matGlass, 0);
          }
        }
      };

      if (hasCenterDoor) {
        buildBay(x0, mid - 2.6);
        buildBay(mid + 2.6, x1);
        this._addBox(mid, y1 - 0.55, z, 5.2, 1.1, t, this.matCladdingBlue, 3.0);
      } else {
        buildBay(x0, x1);
      }
    }

    // =========================================================
    // 4. 2-PIĘTROWA HALA TURBIN, KRATOWNICE, KANAŁY Z CZYSTYMI ŁĄCZNIKAMI I SUWNICA (EAST)
    // =========================================================
    _buildTurbineHallAndPits() {
      const x0 = 20.0, x1 = 76.0, z0 = -52.0, z1 = 56.0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

      // 1. Ściany zewnętrzne przeszklone + 3 wielkie bramy
      for (const [za, zb] of [[-52, -38], [-30, -4], [4, 30], [38, 56]]) {
        this._addGlazedWallZ(x0, za, zb, 0.0, 5.6, false, true);
      }
      for (const gz of [-34, 0, 34]) {
        this._addBox(x0, 4.9, gz, 0.65, 1.4, 8.0, this.matCladdingRust, 3.0);
        this._addVisualBox(x0 - 0.36, 4.35, gz, 0.08, 0.24, 8.0, this.matHazard, 2.0);
      }
      for (const [za, zb] of [[-52, -29.5], [-22.5, 40.5], [47.5, 56]]) {
        this._addGlazedWallZ(x0, za, zb, 5.6, 12.8, false, true);
      }
      this._addBox(x1, 3.0, cz, 0.65, 6.0, z1 - z0, this.matCladdingRust, 4.5);
      this._addGlazedWallZ(x1, z0, z1, 6.0, 12.8, false, false);
      this._addGlazedWallX(z0, x0, x1, 0.0, 5.6, true, true);
      this._addGlazedWallX(z1, x0, x1, 0.0, 5.6, true, true);
      this._addBox(cx, 9.2, z0, x1 - x0, 7.2, 0.65, this.matCladdingRust, 4.5);
      this._addBox(cx, 9.2, z1, x1 - x0, 7.2, 0.65, this.matCladdingRust, 4.5);

      // Dach + POTĘŻNE KRATOWNICE DACHOWE + SŁUPY HALOWE + BELKI PODSUWNICOWE!
      this._addBox(cx, 13.15, cz, x1 - x0 + 1.0, 0.7, z1 - z0 + 1.0, this.matConcrete, 5.0);
      // Belki podsuwnicowe wzdłuż całej Hali na Y = 9.95 m (na nich jeździ żółta suwnica!)
      this._addVisualBox(x0 + 1.05, 9.95, cz, 0.85, 0.78, z1 - z0 - 1.2, this.matCraneYellow, 3.0);
      this._addVisualBox(x1 - 1.05, 9.95, cz, 0.85, 0.78, z1 - z0 - 1.2, this.matCraneYellow, 3.0);

      for (let rz = -44; rz <= 48; rz += 15) {
        // Kratownica dachowa (pas górny + dolny + krzyżulce stalowe)
        this._addVisualBox(cx, 12.55, rz, x1 - x0 - 1.0, 0.36, 0.55, this.matSteelBeam, 3.5);
        this._addVisualBox(cx, 11.45, rz, x1 - x0 - 1.0, 0.32, 0.45, this.matSteelBeam, 3.5);
        for (let tx = x0 + 4; tx < x1 - 4; tx += 7.0) {
          this._addPipeSegment(tx, 11.45, rz, tx + 3.5, 12.55, rz, 0.10, this.matDarkSteel, false, false);
          this._addPipeSegment(tx + 3.5, 12.55, rz, tx + 7.0, 11.45, rz, 0.10, this.matDarkSteel, false, false);
        }
        // Słupy przyścienne i wsporniki pod galerie (Y = 0..12.6)
        this._addBox(x0 + 0.65, 6.3, rz, 0.75, 12.6, 0.75, this.matSteelBeam, 3.0);
        this._addBox(x1 - 0.65, 6.3, rz, 0.75, 12.6, 0.75, this.matSteelBeam, 3.0);
      }

      // 2. GÓRNE POMOSTY TECHNICZNE / GALERIA (Y = 5.6 m) + WSPORNIKI + KABINA OPERATORA
      this._addBox(23.7, 5.4,   0.0, 6.6, 0.4, 71.0, this.matGrate, 3.5);
      this._addBox(23.7, 5.4, -50.2, 6.6, 0.4,  3.6, this.matGrate, 3.5);
      this._addBox(23.7, 5.4,  52.2, 6.6, 0.4,  7.6, this.matGrate, 3.5);
      this._addBox(71.8, 5.4, cz, 7.6, 0.4, 106.0, this.matGrate, 3.5);
      this._addBox(cx, 5.4, -48.0, 42.0, 0.4, 7.2, this.matGrate, 3.5);
      this._addBox(cx, 5.4,  52.0, 42.0, 0.4, 7.2, this.matGrate, 3.5);
      this._addBox(cx, 5.4,   0.0, 42.0, 0.4, 4.8, this.matGrate, 3.0);

      // Kolumny nośne i zastrzały pod galeriami (z dala od toru skoczni i kanałów!)
      for (const gz of [-34, -6, 6, 34]) {
        this._addBox(26.6, 2.6, gz, 0.55, 5.2, 0.55, this.matSteelBeam, 2.5);
        this._addBox(68.4, 2.6, gz, 0.55, 5.2, 0.55, this.matSteelBeam, 2.5);
      }
      // Przeszklona kabina dyspozytorska / antresola na Galerii Wschodniej (Z = -4..+6, X = 69.5..75.5, Y = 5.6..9.2)
      this._addBox(72.5, 9.2, 1.0, 6.2, 0.32, 10.0, this.matCladdingBlue, 3.0);
      this._addGlazedWallZ(69.5, -4.0, 6.0, 5.6, 9.1, true, true);
      this._addBox(73.6, 6.15, 1.0, 1.4, 1.1, 6.4, this.matDarkSteel, 2.0);
      this._addVisualBox(73.6, 6.74, 1.0, 1.1, 0.08, 6.0, this.matCtrlPanel, 0);
      this._addBreakableCrt(73.6, 6.78, -0.5, -Math.PI / 2);
      this._addBreakableCrt(73.6, 6.78,  2.5, -Math.PI / 2);

      // Balustrady galerii (z szerokimi przerwami w strefach lądowania skoczni #5 i #6 przy Z = ±36.5!)
      for (const [za, zb] of [[-44, -26], [-18, -3], [3, 18], [26, 48]]) {
        this._addBox(26.85, 6.08, (za + zb) / 2, 0.22, 0.96, zb - za, this.matHazard, 2.5);
      }
      for (const [za, zb] of [[-44, -40], [-31, -3], [3, 31], [40, 48]]) {
        this._addBox(68.15, 6.08, (za + zb) / 2, 0.22, 0.96, zb - za, this.matHazard, 2.5);
      }

      // 2 rampy wejściowe z parteru Hali na galerię górną
      this._addRampZ(23.6, 0.0, 5.6, -42.0, 3.6, 13.0, -1, this.matMetal, true);
      this._addRampZ(23.6, 0.0, 5.6,  42.0, 3.6, 13.0,  1, this.matMetal, true);

      // 3. KANAŁY ROBOCZE JAK W WARSZTACIE (3 KANAŁY + 100% CZYSZCZONE PODZIEMNE PRZEJŚCIA!)
      // Kanał 1 (Z=-32..-8, rampy: -32..-27.2 i -12.8..-8.0 -> płaskie dno -27.2..-12.8)
      this._buildWorkshopPit(29.0, -20.0, 6.0, 24.0, -2.4, true, 'west');
      // Kanał 2 (Z=+8..+32, rampy: +8.0..+12.8 i +27.2..+32.0 -> płaskie dno +12.8..+27.2)
      this._buildWorkshopPit(29.0,  20.0, 6.0, 24.0, -2.4, true, 'west');
      // Kanał 3 (Z=-24..+24, rampy: -24..-19.2 i +19.2..+24 -> płaskie dno -19.2..+19.2!)
      this._buildWorkshopPit(49.0,   0.0, 6.0, 48.0, -2.4, true, 'east');

      // Podziemne korytarze łączące Kanał 1 <-> Kanał 3 (Z = -18.2..-14.2) oraz Kanał 2 <-> Kanał 3 (Z = +14.2..+18.2)!
      // Prześwit pionowy: -2.40 .. -0.35 = 2.05 m (swobodny bieg i kucanie!), 100% z dala od WSZYSTKICH ramp!
      for (const czLink of [-16.2, 16.2]) {
        this._addBox(39.0, -0.175, czLink, 14.2, 0.35, 4.1, this.matConcrete, 3.0);
        this._addVisualBox(39.0, -2.38, czLink, 14.0, 0.05, 3.8, this.matMetal, 2.0);
        this._addVisualBox(39.0, -0.40, czLink, 10.0, 0.06, 0.22, this.matFluorescent, 0);
        // Cienkie rury biegnące wzdłuż ścian podziemnego przejścia!
        this._addPipeSegment(32.2, -1.9, czLink - 1.85, 45.8, -1.9, czLink - 1.85, 0.08, this.matPipeBlue, false, false);
        this._addPipeSegment(32.2, -1.6, czLink - 1.85, 45.8, -1.6, czLink - 1.85, 0.08, this.matPipeRed, false, false);
        const tLight = new THREE.PointLight(0xffe0a8, 1.3, 14);
        tLight.position.set(39.0, -0.9, czLink);
        this.group.add(tLight);
      }

      // 4. WIELKIE MASZYNY PRZEMYSŁOWE
      this._addTurbineGenerator(39.0, 0.0, -20.0);
      this._addTurbineGenerator(39.0, 0.0,  20.0);
      this._addRollingMill(61.0, 0.0, -22.0);
      this._addHydraulicPress(61.0, 0.0, 22.0);

      // 5. RUCHOMA SUWNICA PODSUFITOWA (Y = 10.6 m)
      this._buildOverheadCrane(cx, 10.6, x1 - x0 - 3.0);

      for (const lz of [-34, -10, 14, 38]) {
        this._addBreakableLamp(36.0, 11.2, lz, 0xffe4aa, 2.3, 36);
        this._addBreakableLamp(60.0, 11.2, lz, 0xd8f4ff, 2.3, 36);
      }
      this._addFuseBox(20.6, 1.8, -8.5, 1);
      this._addFuseBox(20.6, 1.8,  8.5, 1);
    }

    _buildWorkshopPit(cx, cz, w, len, depthY, hasGrateBridges = true, cabinetWall = 'west') {
      this._addVisualBox(cx - w / 2 - 0.22, 0.02, cz, 0.40, 0.04, len + 0.8, this.matHazard, 2.0);
      this._addVisualBox(cx + w / 2 + 0.22, 0.02, cz, 0.40, 0.04, len + 0.8, this.matHazard, 2.0);

      const rampLen = 4.8;
      this._addRampZ(cx, depthY, 0.0, cz - len / 2 + rampLen / 2, w - 0.3, rampLen, -1, this.matMetal, false);
      this._addRampZ(cx, depthY, 0.0, cz + len / 2 - rampLen / 2, w - 0.3, rampLen,  1, this.matMetal, false);

      if (hasGrateBridges) {
        this._addBox(cx, -0.08, cz, w + 0.2, 0.16, 3.2, this.matGrate, 2.0);
      }

      // Świetlówki i cienkie rurki warsztatowe we wnękach ścian kanału
      this._addVisualBox(cx - w / 2 + 0.08, depthY + 1.35, cz, 0.08, 0.14, len - 12.0, this.matFluorescent, 0);
      this._addVisualBox(cx + w / 2 - 0.08, depthY + 1.35, cz, 0.08, 0.14, len - 12.0, this.matFluorescent, 0);
      const pitLight = new THREE.PointLight(0xffe0a8, 1.4, 20);
      pitLight.position.set(cx, depthY + 1.75, cz);
      this.group.add(pitLight);

      // Szafki narzędziowe ustawione TYLKO po stronie przeciwnej do otworów tuneli (nigdy nie zasłaniają przejść!)
      const cabX = cabinetWall === 'west' ? (cx - w / 2 + 0.55) : (cx + w / 2 - 0.55);
      this._addBox(cabX, depthY + 0.45, cz - 3.0, 0.85, 0.90, 1.6, this.matPipeRed, 2.0);
      this._addBox(cabX, depthY + 0.45, cz + 3.0, 0.85, 0.90, 1.6, this.matPipeBlue, 2.0);
      this._addPipeSegment(cabX, depthY + 1.85, cz - len / 2 + 5.5, cabX, depthY + 1.85, cz + len / 2 - 5.5, 0.07, this.matPipeYellow, false, false);
    }

    _addTurbineGenerator(x, y, z) {
      this._addBox(x, y + 0.55, z, 6.2, 1.1, 14.5, this.matConcrete, 3.0);
      this._addBox(x, y + 2.25, z - 2.6, 4.6, 2.4, 6.2, this.matTurbineGreen, 3.0);
      const gen = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 5.2, 16), this.matTurbineGreen);
      gen.rotation.x = Math.PI / 2; gen.position.set(x, y + 2.55, z + 3.4); gen.castShadow = true;
      this.group.add(gen);
      this.colliders.push({ minX: x - 2.1, maxX: x + 2.1, minY: y + 1.0, maxY: y + 4.3, minZ: z + 0.6, maxZ: z + 6.2, isRamp: false });

      const rotor = new THREE.Group();
      rotor.position.set(x, y + 2.45, z + 0.55);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.4, 12), this.matCopper);
      shaft.rotation.x = Math.PI / 2;
      rotor.add(shaft);
      for (let i = 0; i < 6; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.35), this.matMetal);
        fin.rotation.z = (i / 6) * Math.PI;
        rotor.add(fin);
      }
      this.group.add(rotor);
      this.rotors.push({ mesh: rotor, axis: 'z', speed: 4.5 });

      for (const dz of [-4.2, -1.2]) {
        this._addPipeSegment(x, y + 3.4, z + dz, x, y + 12.2, z + dz, 0.46, this.matPipeIso, true, false);
      }
    }

    _addRollingMill(x, y, z) {
      this._addBox(x, y + 0.48, z, 5.6, 0.96, 14.0, this.matDarkSteel, 3.0);
      for (const dz of [-3.2, 3.2]) {
        this._addBox(x - 2.2, y + 2.6, z + dz, 1.2, 4.2, 1.6, this.matCladdingRust, 2.5);
        this._addBox(x + 2.2, y + 2.6, z + dz, 1.2, 4.2, 1.6, this.matCladdingRust, 2.5);
        this._addBox(x, y + 4.4, z + dz, 5.6, 0.9, 1.6, this.matDarkSteel, 2.5);
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3.8, 12), this.matMetal);
        roller.rotation.z = Math.PI / 2; roller.position.set(x, y + 1.85, z + dz);
        this.group.add(roller);
        this.rotors.push({ mesh: roller, axis: 'x', speed: 3.2 });
      }
      this._addVisualBox(x, y + 1.12, z, 2.4, 0.24, 11.0, this.matGlowOrange, 0);
      const glow = new THREE.PointLight(0xff6618, 1.8, 16);
      glow.position.set(x, y + 2.2, z);
      this.group.add(glow);
    }

    _addHydraulicPress(x, y, z) {
      this._addBox(x, y + 0.55, z, 6.4, 1.1, 6.4, this.matDarkSteel, 2.5);
      for (const sx of [-2.4, 2.4]) for (const sz of [-2.4, 2.4]) {
        this._addBox(x + sx, y + 4.0, z + sz, 0.85, 6.8, 0.85, this.matCraneYellow, 2.5);
      }
      this._addBox(x, y + 7.4, z, 6.6, 1.4, 6.6, this.matCraneYellow, 3.0);

      const ramGrp = new THREE.Group();
      ramGrp.position.set(x, y + 4.4, z);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 3.2, 12), this.matMetal);
      rod.position.y = 1.6;
      const head = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 3.8), this.matHazard);
      ramGrp.add(rod, head);
      this.group.add(ramGrp);
      this.hydraulicRam = { group: ramGrp, baseY: y + 4.4 };
    }

    _buildOverheadCrane(cx, y, spanX) {
      const crane = new THREE.Group();
      crane.position.set(cx, y, 0);
      const beam1 = new THREE.Mesh(new THREE.BoxGeometry(spanX, 1.15, 0.72), this.matCraneYellow); beam1.position.z = -1.2;
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(spanX, 1.15, 0.72), this.matCraneYellow); beam2.position.z =  1.2;
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 3.2), this.matDarkSteel); trolley.position.set(-4.0, 0.8, 0);
      const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), this.matMetal); cableL.position.set(-5.0, -2.0, 0);
      const cableR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), this.matMetal); cableR.position.set(-3.0, -2.0, 0);
      const ladle = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.15, 2.2, 12), this.matDarkSteel); ladle.position.set(-4.0, -4.4, 0);
      const moltenTop = new THREE.Mesh(new THREE.CircleGeometry(1.32, 12), this.matGlowOrange);
      moltenTop.rotation.x = -Math.PI / 2; moltenTop.position.set(-4.0, -3.28, 0);
      crane.add(beam1, beam2, trolley, cableL, cableR, ladle, moltenTop);
      this.group.add(crane);
      this.overheadCrane = { group: crane, minZ: -36.0, maxZ: 36.0 };
    }

    // =========================================================
    // 5. CENTRALNY WIELKI PIEC Z PEŁNĄ KOLIZJĄ + GŁĘBOKIE KADZIE Z ROZTOPIONĄ STALĄ (50 cm ZANURZENIA!)
    // =========================================================
    _buildCentralFoundryAndConveyors() {
      // 1. DWIE GŁĘBOKIE KADZIE Z ROZTOPIONĄ STALĄ (Z = -16.5 i Z = +16.5, X = -6.5..+6.5)
      //    Powierzchnia płynnej stali: Y = -0.55; solidne dno kadzi: Y = -1.05 -> DOKŁADNE 50 cm ZANURZENIA!
      for (const lz of [-16.5, 16.5]) {
        // Solidne podniesione dno kadzi (Y = -2.4..-1.05 -> top = -1.05 m!)
        this._addBox(0, -1.725, lz, 13.0, 1.35, 13.0, this.matRefractory, 3.0);
        // Żarząca się głęboka warstwa na dnie (Y = -1.03, widoczna przez półprzezroczystą powierzchnię!)
        const deepPlane = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 12.6), this.lavaDeepMat);
        deepPlane.rotation.x = -Math.PI / 2; deepPlane.position.set(0, -1.03, lz);
        this.group.add(deepPlane);

        // Wewnętrzne ogniotrwałe ściany kadzi z pasem żaru (Y = -1.05..+0.14)
        this._addVisualBox(0, -0.45, lz - 6.38, 12.8, 1.18, 0.24, this.matRefractory, 2.5);
        this._addVisualBox(0, -0.45, lz + 6.38, 12.8, 1.18, 0.24, this.matRefractory, 2.5);
        this._addVisualBox(-6.38, -0.45, lz, 0.24, 1.18, 12.8, this.matRefractory, 2.5);
        this._addVisualBox( 6.38, -0.45, lz, 0.24, 1.18, 12.8, this.matRefractory, 2.5);

        // Górna, półprzezroczysta, falująca tafla ciekłej stali na Y = -0.55 (50 cm nad dnem!)
        const surf = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 12.6), this.lavaMat);
        surf.rotation.x = -Math.PI / 2; surf.position.set(0, -0.55, lz);
        this.group.add(surf);

        // Unoszące się kożuchy żużlu i bąble gazowe na powierzchni roztopionej stali!
        for (let b = 0; b < 6; b++) {
          const bx = (this._hash(b, lz, 5) - 0.5) * 9.5;
          const bz = lz + (this._hash(b, lz, 9) - 0.5) * 9.5;
          if (Math.abs(bx) < 1.6) continue;
          const isBubble = (b % 2 === 0);
          const mesh = isBubble
            ? new THREE.Mesh(new THREE.SphereGeometry(0.45 + (b % 3) * 0.14, 10, 8), this.matGlowOrange)
            : new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.14, 7), this.matSlag);
          mesh.position.set(bx, -0.56, bz);
          this.group.add(mesh);
          this.lavaBubbles.push({ mesh, baseY: -0.56, phase: b * 1.3 + lz, isBubble });
        }

        // Strefa obrażeń lawy (działa, gdy stoisz zanurzony w kadzi: Y < -0.42!)
        this.lavaZones.push({ minX: -6.2, maxX: 6.2, minZ: lz - 6.2, maxZ: lz + 6.2, maxY: -0.42 });

        // Ostrzegawcze krawędzie kadzi + mocne pomarańczowe światło
        this._addVisualBox(0, 0.04, lz - 6.65, 13.6, 0.08, 0.45, this.matHazard, 2.0);
        this._addVisualBox(0, 0.04, lz + 6.65, 13.6, 0.08, 0.45, this.matHazard, 2.0);
        this._addVisualBox(-6.65, 0.04, lz, 0.45, 0.08, 13.6, this.matHazard, 2.0);
        this._addVisualBox( 6.65, 0.04, lz, 0.45, 0.08, 13.6, this.matHazard, 2.0);

        const lLight = new THREE.PointLight(0xff5a12, 3.0, 30);
        lLight.position.set(0, 1.6, lz);
        this.group.add(lLight);

        // Stalowa kładka robocza nad środkiem kadzi (Y = 0.02)
        this._addBox(0, -0.08, lz, 2.2, 0.22, 13.2, this.matGrate, 2.5);
      }

      // 2. CENTRALNY WIELKI PIEC / ZASOBNIK NA SURÓWKĘ (X = 0, Z = 0) Z PEŁNĄ KOLIZJĄ!
      // Szeroki pomost roboczy wokół pieca (14.4 × 14.4 m, Y = 3.55)
      for (const sx of [-6.0, 6.0]) for (const sz of [-6.0, 6.0]) {
        this._addBox(sx, 1.7, sz, 0.95, 3.4, 0.95, this.matSteelBeam, 2.5);
      }
      this._addBox(0, 3.35, 0, 14.4, 0.4, 14.4, this.matGrate, 3.0);
      this._addRampX(-10.2, 0.0, 3.55, 0, 6.4, 3.6,  1, this.matMetal, true);
      this._addRampX( 10.2, 0.0, 3.55, 0, 6.4, 3.6, -1, this.matMetal, true);

      // Dolny trzon pieca pod pomostem (Y = 0..3.15) — SOLIDNY KOLIDER!
      const furnaceBase = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 3.05, 3.2, 14), this.matRefractory);
      furnaceBase.position.set(0, 1.6, 0); furnaceBase.castShadow = true;
      this.group.add(furnaceBase);
      this.colliders.push({ minX: -2.85, maxX: 2.85, minY: 0.0, maxY: 3.25, minZ: -2.85, maxZ: 2.85, isRamp: false });

      // Górny komin / zasobnik na surówkę nad pomostem (Y = 3.55..14.8) — SOLIDNY KOLIDER!
      const furnaceCore = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.85, 11.2, 14), this.matCladdingRust);
      furnaceCore.position.set(0, 9.15, 0); furnaceCore.castShadow = true;
      this.group.add(furnaceCore);
      this.colliders.push({ minX: -2.65, maxX: 2.65, minY: 3.50, maxY: 14.8, minZ: -2.65, maxZ: 2.65, isRamp: false });

      // Pierścień dmuchowy (bustle pipe), otwory spustowe ze świecącą surówką i stalowe obręcze!
      const bustle = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.42, 10, 20), this.matPipeIso);
      bustle.rotation.x = Math.PI / 2; bustle.position.set(0, 6.4, 0);
      this.group.add(bustle);
      for (const ry of [4.2, 8.8, 12.6]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.14, 6, 18), this.matDarkSteel);
        ring.rotation.x = Math.PI / 2; ring.position.set(0, ry, 0);
        this.group.add(ring);
      }
      // 2 świecące rynny i strumienie ciekłej stali spływające z pieca wprost do obu kadzi!
      for (const sz of [-1, 1]) {
        this._addVisualBox(0, 3.7, sz * 3.1, 1.3, 0.7, 1.2, this.matDarkSteel, 2.0);
        this._addVisualBox(0, 3.85, sz * 3.5, 0.65, 0.35, 0.6, this.matGlowOrange, 0);
        const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 10.6, 8), this.matGlowOrange);
        stream.position.set(0, 1.65, sz * 8.4);
        stream.rotation.x = sz * 0.92;
        this.group.add(stream);
      }

      // 3. DWA TAŚMOCIĄGI PRZYSPIESZAJĄCE BIEG (X = -15.5 w +Z oraz X = +12.5 w -Z)
      this._addConveyorBelt(-15.5, 0.0, 0.0, 3.6, 74.0, 0, 10.8);
      this._addConveyorBelt( 12.5, 0.0, 0.0, 3.6, 74.0, 0, -10.8);

      // 4. OSZKLONY KORYTARZ NADZIEMNY (Z = +44, Y = 5.0..9.2, X = -28..+20) + słupy podporowe!
      this._addBox(-4.0, 4.95, 44.0, 48.4, 0.45, 5.6, this.matGrate, 3.5);
      this._addBox(-4.0, 9.25, 44.0, 48.4, 0.40, 5.8, this.matCladdingBlue, 3.5);
      this._addGlazedWallX(41.3, -27.5, 19.5, 5.15, 9.05, false, true);
      this._addGlazedWallX(46.7, -27.5, 19.5, 5.15, 9.05, false, true);
      this._addVisualBox(-4.0, 8.95, 44.0, 36.0, 0.08, 0.32, this.matFluorescent, 0);
      for (const px of [-10.0, 6.0]) {
        this._addBox(px, 2.35, 41.5, 0.65, 4.7, 0.65, this.matSteelBeam, 2.5);
        this._addBox(px, 2.35, 46.5, 0.65, 4.7, 0.65, this.matSteelBeam, 2.5);
      }

      // 5. GÓRNY POMOST TECHNICZNY PÓŁNOCNY (Z = -26, Y = 5.4, X = -24..+20)
      this._addBox(-2.0, 5.35, -26.0, 44.0, 0.40, 4.8, this.matGrate, 3.5);
      this._addBox(-2.0, 6.02, -28.3, 44.0, 0.92, 0.24, this.matHazard, 2.5);
      // Przerwa w południowej balustradzie przy X=-23..-16 dla czystego lądowania ze skoczni #1!
      this._addBox( 2.0, 6.02, -23.7, 36.0, 0.92, 0.24, this.matHazard, 2.5);
      this._addRampX(-30.5, 0.0, 5.55, -26.0, 13.0, 4.0, 1, this.matMetal, true);
      for (const px of [-8.0, 8.0]) {
        this._addBox(px, 2.6, -28.2, 0.55, 5.2, 0.55, this.matSteelBeam, 2.5);
        this._addBox(px, 2.6, -23.8, 0.55, 5.2, 0.55, this.matSteelBeam, 2.5);
      }
    }

    _addConveyorBelt(cx, y, cz, w, len, pushX, pushZ) {
      const beltTex = this._createConveyorBeltTexture();
      const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.65, metalness: 0.22 });
      const speedDir = pushZ >= 0 ? 1 : -1;
      this.conveyorTextures.push({ tex: beltTex, dir: speedDir });

      this._addBox(cx, y + 0.17, cz, w, 0.34, len, beltMat, 0);
      this._addVisualBox(cx - w / 2 - 0.14, y + 0.26, cz, 0.22, 0.42, len, this.matHazard, 2.5);
      this._addVisualBox(cx + w / 2 + 0.14, y + 0.26, cz, 0.22, 0.42, len, this.matHazard, 2.5);

      this.conveyors.push({
        minX: cx - w / 2 - 0.1, maxX: cx + w / 2 + 0.1,
        minY: y - 0.1, maxY: y + 0.75,
        minZ: cz - len / 2, maxZ: cz + len / 2,
        vx: pushX, vz: pushZ
      });
    }

    // =========================================================
    // 6. KORYTARZE TECHNOLOGICZNE I BOCZNICA Z PODKŁADAMI, RUSZTOWANIEM POD SZYNY I WAGONEM NA KOŁACH
    // =========================================================
    _buildCorridorsAndRailSiding() {
      // --- 1. PÓŁNOCNY KORYTARZ TECHNOLOGICZNY (Z = -79..-69, X = -34..+22) ---
      this._addBox(-6.0, 4.8, -74.0, 56.0, 0.5, 10.0, this.matConcrete, 4.0);
      // Parapet na dachu korytarza (z przerwą od SE dla skoczni #7!)
      this._addBox(-11.0, 5.45, -69.2, 46.0, 0.8, 0.3, this.matHazard, 2.5);
      this._addBox( -6.0, 5.45, -78.8, 56.0, 0.8, 0.3, this.matHazard, 2.5);
      this._addGlazedWallX(-69.2, -34.0, 22.0, 0.0, 4.6, true, true);
      this._addSteamVent(-18.0, 3.5, -77.6, 0, 1);
      this._addSteamVent(  8.0, 3.5, -77.6, 0, 1);
      this._addFuseBox(-24.0, 1.7, -78.4, 1);
      this._addBreakableLamp(-16.0, 4.2, -74.0, 0xffe4aa, 1.8, 24);
      this._addBreakableLamp(  8.0, 4.2, -74.0, 0xd8f4ff, 1.8, 24);

      // --- 2. BOCZNICA KOLEJOWA NE: PODKŁADY + KANAŁ REWIZYJNY + STALOWE RUSZTOWANIE POD SZYNY + WAGON NA WÓZKACH! ---
      const trackZ = -63.5;
      const railZL = trackZ - 0.90; // -64.4
      const railZR = trackZ + 0.90; // -62.6

      // Rampy kanału rewizyjnego (X = 28..33 oraz X = 51..56, dno Y = -2.4)
      this._addRampX(30.5, -2.4, 0.0, trackZ, 5.0, 4.8, -1, this.matMetal, false);
      this._addRampX(53.5, -2.4, 0.0, trackZ, 5.0, 4.8,  1, this.matMetal, false);
      this._addVisualBox(42.0, 0.02, -66.2, 29.0, 0.04, 0.38, this.matHazard, 2.0);
      this._addVisualBox(42.0, 0.02, -60.8, 29.0, 0.04, 0.38, this.matHazard, 2.0);
      const pitLightNE = new THREE.PointLight(0xffe0a8, 1.6, 20);
      pitLightNE.position.set(42.0, -0.9, trackZ);
      this.group.add(pitLightNE);

      // A) Drewniane/betonowe podkłady kolejowe (sleepers) na całym odcinku poza kanałem!
      const sleeperGeo = new THREE.BoxGeometry(0.28, 0.12, 2.85);
      for (let sx = 20.5; sx <= 78.0; sx += 0.95) {
        if (sx >= 27.6 && sx <= 56.4) continue; // nad kanałem jest stalowe rusztowanie pod szyny!
        const sl = new THREE.Mesh(sleeperGeo, this.matSleeperWood);
        sl.position.set(sx, 0.05, trackZ);
        sl.receiveShadow = true;
        this.group.add(sl);
      }

      // B) Stalowe podłużnice i RUSZTOWANIE POD SZYNY (rail-support scaffolding trestle) w kanale X = 28..56!
      for (const rz of [railZL, railZR]) {
        // Ciągły dwuteownik stalowy bezpośrednio pod szyną (Y = -0.18..+0.08)
        this._addVisualBox(42.0, -0.05, rz, 28.4, 0.26, 0.26, this.matSteelBeam, 2.0);
        // Szyna kolejowa stalowa (Y = +0.08..+0.22, górna główka szyny = 0.22 m!)
        this._addVisualBox(49.5, 0.15, rz, 59.0, 0.14, 0.12, this.matMetal, 2.0);
      }
      // Pionowe słupy rusztowania pod szynami + stopy fundamentowe + zastrzały boczne do ścian kanału!
      // Ustawione na osiach szyn (Z=-64.4 i -62.6) — środek kanału między nimi (1.4 m) jest w 100% przejezdny/przechodni!
      const trestleXs = [33.4, 37.6, 42.0, 46.4, 50.6];
      for (const tx of trestleXs) {
        for (const [rz, wallZ] of [[railZL, -65.9], [railZR, -61.1]]) {
          // Słup stalowy pod podłużnicą szyny (Y = -2.4 .. -0.18)
          this._addVisualBox(tx, -1.29, rz, 0.22, 2.22, 0.22, this.matSteelBeam, 2.0);
          // Stopa montażowa na dnie kanału
          this._addVisualBox(tx, -2.35, rz, 0.42, 0.10, 0.42, this.matDarkSteel, 1.0);
          // Zewnętrzny zastrzał ukośny od ściany kanału do spodu szyny (rusztowanie boczne!)
          this._addPipeSegment(tx, -1.55, wallZ, tx, -0.18, rz, 0.065, this.matCraneYellow, false, false);
          // Pozioma poprzeczka montażowa przy ścianie
          this._addPipeSegment(tx, -0.25, wallZ, tx, -0.25, rz, 0.055, this.matSteelBeam, false, false);
        }
      }
      // Wzdłużne poręcze/stężenia rusztowania po zewnętrznych bokach szyn
      for (let i = 0; i < trestleXs.length - 1; i++) {
        const xA = trestleXs[i], xB = trestleXs[i + 1];
        for (const rz of [railZL, railZR]) {
          this._addPipeSegment(xA, -2.1, rz, xB, -0.35, rz, 0.05, this.matSteelBeam, false, false);
        }
      }

      // C) SZCZEGÓŁOWY WAGON PLATFORMA NA WÓZKACH Z KOŁAMI STOJĄCYMI NA SZYNACH (X = 35..49, Z = -63.5)!
      // Podwozie ramy wagonu: Y = 1.06 .. 1.48 (pod nim 3.46 m wolnego prześwitu nad dnem kanału Y=-2.4!)
      this._addBox(42.0, 1.27, trackZ, 14.2, 0.42, 3.3, this.matCladdingRust, 3.0);
      // Drewniany pokład wagonu na wierzchu (Y = 1.48..1.52)
      this._addVisualBox(42.0, 1.50, trackZ, 13.8, 0.06, 3.05, this.matPalletWood, 2.5);
      // Zderzaki (buffers) na obu końcach wagonu
      const bufGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.55, 10);
      bufGeo.rotateZ(Math.PI / 2);
      for (const bx of [34.65, 49.35]) {
        for (const bz of [trackZ - 0.85, trackZ + 0.85]) {
          const buf = new THREE.Mesh(bufGeo, this.matDarkSteel);
          buf.position.set(bx, 1.18, bz);
          this.group.add(buf);
        }
      }
      // Boczne kłonice stalowe zabezpieczające ładunek
      for (const kx of [36.2, 39.8, 44.2, 47.8]) {
        for (const kz of [trackZ - 1.58, trackZ + 1.58]) {
          this._addVisualBox(kx, 2.05, kz, 0.14, 1.2, 0.14, this.matDarkSteel, 1.5);
        }
      }

      // 2 WÓZKI KOLEJOWE 2-OSIOWE (BOGIES) Z KOŁAMI STOJĄCYMI DOKŁADNIE NA GŁÓWCE SZYNY (Y = 0.22)!
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16);
      wheelGeo.rotateX(Math.PI / 2);
      const flangeGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.04, 16);
      flangeGeo.rotateX(Math.PI / 2);
      const axleGeo = new THREE.CylinderGeometry(0.085, 0.085, 2.05, 8);
      axleGeo.rotateX(Math.PI / 2);

      for (const bogieX of [37.4, 46.6]) {
        // Rama boczna wózka po obu stronach szyn + sprężyny zawieszenia + belka skrętowa do podwozia
        for (const side of [-1, 1]) {
          const fz = trackZ + side * 1.12;
          this._addVisualBox(bogieX, 0.66, fz, 2.75, 0.26, 0.16, this.matDarkSteel, 2.0);
          // Pakiet sprężyn łączący wózek z podwoziem
          this._addVisualBox(bogieX, 0.90, fz, 0.46, 0.30, 0.24, this.matCraneYellow, 1.0);
        }
        this._addVisualBox(bogieX, 0.94, trackZ, 0.72, 0.24, 2.35, this.matSteelBeam, 2.0);

        // 2 osie z kołami (środek koła Y = 0.64, promień 0.42 -> dół koła = 0.22 = TOP SZYNY!)
        for (const dxAx of [-1.05, 1.05]) {
          const ax = new THREE.Mesh(axleGeo, this.matSteelBeam);
          ax.position.set(bogieX + dxAx, 0.64, trackZ);
          this.group.add(ax);
          for (const [rz, side] of [[railZL, -1], [railZR, 1]]) {
            const wh = new THREE.Mesh(wheelGeo, this.matDarkSteel);
            wh.position.set(bogieX + dxAx, 0.64, rz);
            const fl = new THREE.Mesh(flangeGeo, this.matMetal);
            fl.position.set(bogieX + dxAx, 0.64, rz - side * 0.08);
            this.group.add(wh, fl);
          }
        }
      }

      // 3 wielkie zwoje blachy stalowej na wagonie (w stalowych kołyskach, z miejscem na paczkę na X=35.6!)
      const coilGeo = new THREE.CylinderGeometry(0.86, 0.86, 1.8, 16);
      coilGeo.rotateX(Math.PI / 2);
      for (const cxCoil of [38.2, 42.0, 45.8]) {
        this._addVisualBox(cxCoil, 1.62, trackZ, 1.5, 0.22, 2.05, this.matDarkSteel, 1.5); // Kołyska
        const coil = new THREE.Mesh(coilGeo, this.matMetal);
        coil.position.set(cxCoil, 2.48, trackZ); coil.castShadow = true;
        this.group.add(coil);
        this.colliders.push({ minX: cxCoil - 0.9, maxX: cxCoil + 0.9, minY: 1.50, maxY: 3.35, minZ: trackZ - 1.0, maxZ: trackZ + 1.0, isRamp: false });
      }

      // Zbiorniki przemysłowe w rogu NE + hałda koksu (przesunięta z czystą kolizją)
      for (const tx of [64.0, 72.0]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 7.6, 16), this.matPipeIso);
        tank.position.set(tx, 3.8, -73.0); tank.castShadow = true;
        this.group.add(tank);
        this.colliders.push({ minX: tx - 2.8, maxX: tx + 2.8, minY: 0, maxY: 7.6, minZ: -75.8, maxZ: -70.2, isRamp: false });
      }
      const coal = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.2, 8), this.matCoal);
      coal.position.set(-22.0, 1.6, -56.0);
      this.group.add(coal);
      this.colliders.push({ minX: -26.2, maxX: -17.8, minY: 0, maxY: 2.2, minZ: -60.2, maxZ: -51.8, isRamp: false });

      // --- 3. POŁUDNIOWY KORYTARZ MAGAZYNOWO-WARSZTATOWY (Z = +69..+79, X = -26..+66) ---
      this._addBox(20.0, 4.8, 74.0, 92.0, 0.5, 10.0, this.matConcrete, 4.0);
      this._addGlazedWallX(69.2, -26.0, 66.0, 0.0, 4.6, true, true);
      this._addForklift( 8.0, 0.0, 73.5, 0.35);
      this._addForklift(52.0, 0.0, 63.5, -0.6);
      for (const px of [-14.0, 26.0, 46.0]) {
        this._addBox(px, 1.1, 77.2, 3.4, 2.2, 2.2, this.matPalletWood, 2.0);
      }
      this._addFuseBox(32.0, 1.7, 78.4, -1);
      this._addBreakableLamp(-6.0, 4.2, 74.0, 0xffe4aa, 1.8, 24);
      this._addBreakableLamp(36.0, 4.2, 74.0, 0xd8f4ff, 1.8, 24);
    }

    // =========================================================
    // 7. BOGATA SIEĆ GRUBYCH I CIENKICH RUR PRZEMYSŁOWYCH NA CAŁEJ ARENIE
    // =========================================================
    _buildIndustrialPipingNetwork() {
      // 1) POTĘŻNE GRUBE RUROCIĄGI CHŁODNICZE (Ø 1.2 m!) z Komina Chłodniczego -> Hala Turbin (Y = 8.4 m nad placem!)
      for (const [pz, pMat] of [[-48.0, this.matPipeIso], [-44.5, this.matPipeBlue]]) {
        this._addPipeSegment(-39.0, 2.0, pz, -39.0, 8.4, pz, 0.62, pMat, true, false);
        this._addPipeSegment(-39.0, 8.4, pz,  20.2, 8.4, pz, 0.62, pMat, true, false);
      }
      // Stalowe bramki (estakady rurowe) podtrzymujące grube rury nad północnym placem
      for (const rx of [-28.0, -8.0, 10.0]) {
        this._addBox(rx, 4.2, -49.2, 0.55, 8.4, 0.55, this.matSteelBeam, 2.5);
        this._addBox(rx, 4.2, -43.3, 0.55, 8.4, 0.55, this.matSteelBeam, 2.5);
        this._addVisualBox(rx, 7.6, -46.25, 0.50, 0.45, 6.4, this.matSteelBeam, 2.5);
      }

      // 2) GRUBE RURY DMUCHOWE I SPALINOWE Z WIELKIEGO PIECA (Ø 0.85 m) do Hali Turbin i Sterowni!
      this._addPipeSegment( 2.6, 10.6, 0.0,  20.2, 10.6, 0.0, 0.48, this.matCladdingRust, true, false);
      this._addPipeSegment(-2.6, 11.4, 0.0, -28.0, 11.4, 0.0, 0.42, this.matPipeIso, true, false);
      this._addPipeSegment(-28.0, 11.4, 0.0, -28.0, 11.4, 24.2, 0.42, this.matPipeIso, true, false);
      this._addBox(-28.0, 5.7, 0.0, 0.7, 11.4, 0.7, this.matSteelBeam, 3.0);

      // 3) WIĄZKI ŚREDNICH I CIENKICH RUR WZDŁUŻ MOSTÓW NADZIEMNYCH (Północnego i Południowego)
      // Pod Oszklonym Mostem Południowym (Z = 41.2..46.8, Y = 4.35)
      this._addPipeSegment(-27.8, 4.35, 42.2, 19.8, 4.35, 42.2, 0.24, this.matPipeRed, true, false);
      this._addPipeSegment(-27.8, 4.35, 43.2, 19.8, 4.35, 43.2, 0.20, this.matPipeBlue, true, false);
      this._addPipeSegment(-27.8, 4.40, 44.8, 19.8, 4.40, 44.8, 0.10, this.matPipeYellow, false, false);
      this._addPipeSegment(-27.8, 4.40, 45.3, 19.8, 4.40, 45.3, 0.08, this.matCopper, false, false);
      this._addPipeSegment(-27.8, 4.40, 45.8, 19.8, 4.40, 45.8, 0.08, this.matPipeIso, false, false);

      // Przy Północnym Pomoście (Z = -28.6, Y = 4.8..5.2)
      this._addPipeSegment(-23.5, 4.85, -28.8, 19.8, 4.85, -28.8, 0.26, this.matPipeRed, true, false);
      this._addPipeSegment(-23.5, 4.25, -28.8, 19.8, 4.25, -28.8, 0.11, this.matPipeYellow, false, false);
      this._addPipeSegment(-23.5, 3.90, -28.8, 19.8, 3.90, -28.8, 0.09, this.matPipeBlue, false, false);

      // 4) RUROCIĄGI ZE ZBIORNIKÓW NE (X = 64..72, Z = -73) DO HALI TURBIN!
      this._addPipeSegment(64.0, 6.2, -70.2, 64.0, 6.2, -52.0, 0.36, this.matPipeIso, true, false);
      this._addPipeSegment(72.0, 6.2, -70.2, 72.0, 6.2, -52.0, 0.32, this.matPipeRed, true, false);
      this._addPipeSegment(64.0, 5.2, -70.2, 72.0, 5.2, -70.2, 0.16, this.matPipeYellow, true, false);

      // 5) PAKIETY CIENKICH I ŚREDNICH RUR W KORYTARZACH (N i S) ORAZ W HALI TURBIN I NA FASADACH!
      // Korytarz Północny (Z = -78.2)
      this._addPipeSegment(-33.5, 3.85, -78.2, 21.5, 3.85, -78.2, 0.30, this.matPipeRed, true, false);
      this._addPipeSegment(-33.5, 3.15, -78.2, 21.5, 3.15, -78.2, 0.14, this.matPipeBlue, false, false);
      this._addPipeSegment(-33.5, 2.75, -78.2, 21.5, 2.75, -78.2, 0.09, this.matPipeYellow, false, false);
      this._addPipeSegment(-33.5, 2.45, -78.2, 21.5, 2.45, -78.2, 0.07, this.matCopper, false, false);

      // Korytarz Południowy (Z = +78.3)
      this._addPipeSegment(-25.5, 3.80, 78.3, 65.5, 3.80, 78.3, 0.28, this.matPipeBlue, true, false);
      this._addPipeSegment(-25.5, 3.15, 78.3, 65.5, 3.15, 78.3, 0.13, this.matPipeYellow, false, false);
      this._addPipeSegment(-25.5, 2.75, 78.3, 65.5, 2.75, 78.3, 0.08, this.matPipeRed, false, false);

      // Wewnątrz Hali Turbin wzdłuż ściany Wschodniej (X = 75.1, pod sufitem i wzdłuż galerii!)
      this._addPipeSegment(75.0, 10.6, -51.0, 75.0, 10.6, 55.0, 0.42, this.matPipeIso, true, false);
      this._addPipeSegment(75.2,  8.6, -51.0, 75.2,  8.6, 55.0, 0.20, this.matPipeRed, true, false);
      this._addPipeSegment(75.3,  7.9, -51.0, 75.3,  7.9, 55.0, 0.11, this.matPipeBlue, false, false);
      this._addPipeSegment(75.3,  7.4, -51.0, 75.3,  7.4, 55.0, 0.08, this.matPipeYellow, false, false);

      // Pionowe piony technologiczne z czerwonymi zaworami na ścianie Sterowni SW i Hali Turbin!
      for (const px of [-62.0, -48.0, -34.0]) {
        this._addPipeSegment(px, 0.2, 23.5, px, 14.8, 23.5, 0.18, this.matPipeBlue, true, false);
        this._addPipeSegment(px + 0.55, 0.2, 23.5, px + 0.55, 14.8, 23.5, 0.09, this.matPipeYellow, false, false);
        this._addValveWheel(px, 1.8, 23.25, 0);
      }
      for (const pz of [-18.0, 18.0]) {
        this._addPipeSegment(19.4, 0.2, pz, 19.4, 12.6, pz, 0.22, this.matPipeRed, true, false);
        this._addPipeSegment(19.4, 0.2, pz + 0.65, 19.4, 12.6, pz + 0.65, 0.10, this.matCopper, false, false);
        this._addValveWheel(19.1, 1.75, pz, Math.PI / 2);
      }
    }

    _addPipeSegment(x1, y1, z1, x2, y2, z2, radius, mat, withFlanges = false, addCollider = false) {
      const p1 = new THREE.Vector3(x1, y1, z1);
      const p2 = new THREE.Vector3(x2, y2, z2);
      const diff = p2.clone().sub(p1);
      const len = diff.length();
      if (len < 0.05) return;

      const segs = radius >= 0.3 ? 12 : 8;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
      cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().divideScalar(len));
      if (radius >= 0.22) cyl.castShadow = true;
      this.group.add(cyl);

      if (withFlanges && len > 3.0) {
        const count = Math.min(8, Math.floor(len / 6.0));
        const flGeo = new THREE.CylinderGeometry(radius * 1.24, radius * 1.24, 0.16, segs);
        for (let i = 1; i <= count; i++) {
          const t = i / (count + 1);
          const fl = new THREE.Mesh(flGeo, this.matDarkSteel);
          fl.position.copy(p1).lerp(p2, t);
          fl.quaternion.copy(cyl.quaternion);
          this.group.add(fl);
        }
      }
      if (addCollider) {
        this.colliders.push({
          minX: Math.min(x1, x2) - radius, maxX: Math.max(x1, x2) + radius,
          minY: Math.min(y1, y2) - radius, maxY: Math.max(y1, y2) + radius,
          minZ: Math.min(z1, z2) - radius, maxZ: Math.max(z1, z2) + radius,
          isRamp: false
        });
      }
    }

    _addValveWheel(x, y, z, rotY = 0) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 6, 12), this.matPipeRed);
      wheel.position.set(x, y, z);
      wheel.rotation.y = rotY;
      this.group.add(wheel);
    }

    _addForklift(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 2.4), this.matCraneYellow); body.position.y = 0.72; body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.6), this.matDarkSteel); roof.position.set(0, 2.25, -0.1);
      for (const sx of [-0.62, 0.62]) for (const sz of [-0.8, 0.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), this.matDarkSteel);
        post.position.set(sx, 1.68, sz); grp.add(post);
      }
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, 0.22), this.matDarkSteel); mast.position.set(0, 1.35, 1.32);
      const fL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.4), this.matMetal); fL.position.set(-0.32, 0.22, 2.0);
      const fR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.4), this.matMetal); fR.position.set( 0.32, 0.22, 2.0);
      grp.add(body, roof, mast, fL, fR);
      this.group.add(grp);
      this.colliders.push({ minX: x - 1.15, maxX: x + 1.15, minY: y, maxY: y + 2.35, minZ: z - 1.45, maxZ: z + 1.45, isRamp: false });
    }

    _addSteamVent(x, y, z, dx, dz) {
      const geo = new THREE.DodecahedronGeometry(0.45, 0);
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(geo, this.matSteam);
        m.position.set(x, y, z);
        this.group.add(m);
        this.steamPlumes.push({
          mesh: m, origin: new THREE.Vector3(x, y, z),
          offset: i / 3, maxH: 1.1, baseScale: 0.55, driftX: dx * 2.2, driftZ: dz * 2.2
        });
      }
    }

    // =========================================================
    // ZBIJALNE SZYBY, LAMPY, MONITORY I SKRZYNKI BEZPIECZNIKÓW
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
        kind: 'glass', alive: true, hp: 20,
        pos: new THREE.Vector3(x, y, z),
        radius: Math.max(0.9, Math.max(w, h, d) * 0.45),
        hitBox: {
          minX: x - Math.max(0.22, w / 2), maxX: x + Math.max(0.22, w / 2),
          minY: y - h / 2, maxY: y + h / 2,
          minZ: z - Math.max(0.22, d / 2), maxZ: z + Math.max(0.22, d / 2)
        },
        mesh, collider: col
      });
    }

    _addBreakableCrt(x, y, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z); grp.rotation.y = rotY;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.48), this.matDarkSteel); box.position.y = 0.24;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.34), this.matCtrlPanel.clone());
      scr.position.set(0, 0.25, 0.25);
      grp.add(box, scr);
      this.group.add(grp);
      this.destructibles.push({
        kind: 'prop', alive: true, hp: 15,
        pos: new THREE.Vector3(x, y + 0.24, z), radius: 0.42,
        screenMesh: scr, sparkColor: 0x5ce8ff
      });
    }

    _addBreakableLamp(x, y, z, colorHex, intensity, distance) {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 3.2), this.matDarkSteel); hood.position.set(x, y, z);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.10, 2.8), new THREE.MeshBasicMaterial({ color: colorHex }));
      bulb.position.set(x, y - 0.11, z);
      this.group.add(hood, bulb);
      const light = new THREE.PointLight(colorHex, intensity, distance);
      light.position.set(x, y - 0.6, z);
      this.group.add(light);
      this.destructibles.push({
        kind: 'lamp', alive: true, hp: 10,
        pos: new THREE.Vector3(x, y - 0.1, z), radius: 1.25,
        light, bulbMesh: bulb, baseIntensity: intensity
      });
    }

    _addFuseBox(x, y, z, side) {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.72), this.matDarkSteel);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.66), this.matHazard); st.position.y = 0.36;
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), this.matGlowRed.clone());
      led.position.set(side * 0.20, 0.16, 0.16);
      grp.add(b, st, led);
      this.group.add(grp);
      this.destructibles.push({
        kind: 'fusebox', alive: true, hp: 20,
        pos: new THREE.Vector3(x, y, z), radius: 0.7,
        ledMesh: led, blackoutRadius: 42.0
      });
    }

    damageDestructible(item, damage, particles, audio) {
      if (!item || !item.alive) return false;
      item.hp -= damage;
      if (item.hp > 0) {
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, item.kind === 'glass' ? 0xbbeeff : 0xffcc55, 6, 5.0);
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
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, 0xc8f2ff, 22, 8.0);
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
        const rad = item.blackoutRadius || 40.0;
        for (const other of this.destructibles) {
          if (other.kind === 'lamp' && other.alive && other.pos.distanceTo(item.pos) <= rad) {
            this.damageDestructible(other, 999, particles, null);
          }
        }
        return true;
      }
      if (item.kind === 'prop') {
        if (item.screenMesh) item.screenMesh.material = this.matDarkBroken;
        if (particles && particles.spawnBurst) particles.spawnBurst(item.pos, item.sparkColor || 0x5ce8ff, 16, 7.5);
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
        const wMesh = new THREE.Mesh(wg, this.matConcrete);
        wMesh.position.set(centerX + width / 2, yLow, centerZ); wMesh.receiveShadow = true;
        this.group.add(wMesh);
      }
      const angle = Math.atan2(h, length), hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.34 : 0.18;
      const deckGeo = new THREE.BoxGeometry(width + 0.04, deckH, hyp);
      this._applyBoxUV(deckGeo, width + 0.04, deckH, hyp, mat, 3.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.05), centerZ);
      deck.rotation.x = dir > 0 ? -angle : angle; deck.receiveShadow = true;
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
        const wMesh = new THREE.Mesh(wg, this.matConcrete);
        wMesh.position.set(centerX, yLow, centerZ - width / 2); wMesh.receiveShadow = true;
        this.group.add(wMesh);
      }
      const angle = Math.atan2(h, length), hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.34 : 0.18;
      const deckGeo = new THREE.BoxGeometry(hyp, deckH, width + 0.04);
      this._applyBoxUV(deckGeo, hyp, deckH, width + 0.04, mat, 3.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.05), centerZ);
      deck.rotation.z = dir > 0 ? angle : -angle; deck.receiveShadow = true;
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
      padGroup.add(new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 1.52, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0x222933, metalness: 0.72, roughness: 0.38 })
      ));
      const discGeo = new THREE.CircleGeometry(1.28, 20);
      discGeo.rotateX(-Math.PI / 2); discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.10; padGroup.add(disc);
      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4); tipGeo.rotateX(Math.PI / 2);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshBasicMaterial({ color: arrowHex }));
        tip.position.set(0, 0.24, 1.25); padGroup.add(tip);
        padGroup.rotation.y = Math.atan2(boostX, boostZ);
      }
      this.group.add(padGroup);
      this.jumpPads.push({ x, y, z, radius: 1.55, boostY, boostX, boostZ });
    }

    _addTeleporter(x, y, z, dest, colorHex = 0x38d4ff) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.65, 0.26, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x2a3340, metalness: 0.82, roughness: 0.30 })
      );
      gate.position.set(x, y + 1.75, z);
      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.48, 22),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
      );
      portal.position.set(x, y + 1.75, z);
      const light = new THREE.PointLight(colorHex, 2.0, 18);
      light.position.set(x, y + 1.9, z);
      this.group.add(gate, portal, light);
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
      ctx.fillStyle = '#181412'; ctx.fillRect(0, 0, w, w);

      ctx.fillStyle = '#33363b';
      ctx.fillRect((half - 84) * scale, (half - 84) * scale, 168 * scale, 168 * scale);

      // Komin chłodniczy (NW)
      ctx.strokeStyle = '#c8cfd6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc((half - 54) * scale, (half - 54) * scale, 15 * scale, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#38d4ff';
      ctx.beginPath(); ctx.arc((half - 54) * scale, (half - 54) * scale, 3.2, 0, Math.PI * 2); ctx.fill();

      // 3-piętrowa Sterownia (SW) + taras E
      ctx.fillStyle = '#2d4b6e';
      ctx.fillRect((half - 70) * scale, (half + 24) * scale, 42 * scale, 40 * scale);
      ctx.fillRect((half - 28) * scale, (half + 26) * scale,  6.5 * scale, 12 * scale);

      // 2-piętrowa Hala Turbin (E)
      ctx.fillStyle = '#5e3d2c';
      ctx.fillRect((half + 20) * scale, (half - 52) * scale, 56 * scale, 108 * scale);

      // Kanały robocze i podziemne łączniki
      ctx.fillStyle = '#141a24';
      ctx.fillRect((half + 26) * scale, (half - 32) * scale, 6 * scale, 24 * scale);
      ctx.fillRect((half + 26) * scale, (half +  8) * scale, 6 * scale, 24 * scale);
      ctx.fillRect((half + 46) * scale, (half - 24) * scale, 6 * scale, 48 * scale);
      ctx.fillRect((half + 32) * scale, (half - 18.2) * scale, 14 * scale, 4 * scale);
      ctx.fillRect((half + 32) * scale, (half + 14.2) * scale, 14 * scale, 4 * scale);
      ctx.fillRect((half + 28) * scale, (half - 66) * scale, 28 * scale, 5 * scale);

      // Taśmociągi i głębokie kadzie z roztopioną stalą
      ctx.fillStyle = '#d99b1e';
      ctx.fillRect((half - 17.3) * scale, (half - 37) * scale, 3.6 * scale, 74 * scale);
      ctx.fillRect((half + 10.7) * scale, (half - 37) * scale, 3.6 * scale, 74 * scale);
      ctx.fillStyle = '#ff5511';
      ctx.fillRect((half - 6.5) * scale, (half - 23) * scale, 13 * scale, 13 * scale);
      ctx.fillRect((half - 6.5) * scale, (half + 10) * scale, 13 * scale, 13 * scale);

      // Mosty nadziemne
      ctx.fillStyle = 'rgba(92, 232, 255, 0.42)';
      ctx.fillRect((half - 28) * scale, (half + 41.2) * scale, 48 * scale, 5.6 * scale);
      ctx.fillRect((half - 24) * scale, (half - 28.4) * scale, 44 * scale, 4.8 * scale);
    }

    update(dt, time, camPos = null) {
      for (const ct of this.conveyorTextures) {
        ct.tex.offset.y = (ct.tex.offset.y - ct.dir * dt * 2.6) % 1;
      }

      if (this.lavaMat && this.lavaMat.map) {
        this.lavaMat.map.offset.x = (time * 0.045) % 1;
        this.lavaMat.map.offset.y = (time * 0.032) % 1;
      }
      if (this.lavaDeepMat && this.lavaDeepMat.map) {
        this.lavaDeepMat.map.offset.x = (-time * 0.028) % 1;
        this.lavaDeepMat.map.offset.y = (time * 0.022) % 1;
      }
      for (const lb of this.lavaBubbles) {
        if (lb.isBubble) {
          const s = 0.55 + Math.max(0, Math.sin(time * 2.8 + lb.phase)) * 0.75;
          lb.mesh.scale.set(s, s * 0.45, s);
          lb.mesh.position.y = lb.baseY + Math.sin(time * 2.8 + lb.phase) * 0.06;
        } else {
          lb.mesh.position.y = lb.baseY + Math.sin(time * 1.4 + lb.phase) * 0.035;
          lb.mesh.rotation.y += dt * 0.14;
        }
      }

      if (this.overheadCrane) {
        this.overheadCrane.group.position.z = Math.sin(time * 0.24) * 34.0;
      }

      if (this.hydraulicRam) {
        const stroke = Math.pow(Math.max(0, Math.sin(time * 1.9)), 3);
        this.hydraulicRam.group.position.y = this.hydraulicRam.baseY - stroke * 2.35;
      }

      for (const r of this.rotors) {
        r.mesh.rotation[r.axis] += dt * r.speed;
      }

      for (const st of this.steamPlumes) {
        const cycle = (time * 0.28 + st.offset) % 1.0;
        st.mesh.position.set(
          st.origin.x + st.driftX * cycle + Math.sin(time * 1.4 + st.offset * 10) * 0.8,
          st.origin.y + cycle * st.maxH,
          st.origin.z + st.driftZ * cycle + Math.cos(time * 1.2 + st.offset * 10) * 0.8
        );
        st.mesh.scale.setScalar(st.baseScale * (0.65 + cycle * 1.35));
      }

      for (const b of this.ledBlinkers) {
        b.mesh.visible = Math.sin(time * b.rate + b.phase) > -0.25;
      }

      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.6;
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

  Quake.MapHuta = MapHuta;
})();
