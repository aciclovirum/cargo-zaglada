(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja 5. areny: Huta / Elektrociepłownia
  if (Quake.CONFIG && Quake.CONFIG.MAPS) {
    Quake.CONFIG.MAPS.huta = {
      id: 'huta',
      name: 'Huta / Elektrociepłownia',
      description: 'Ogromny kompleks przemysłowy: wielki komin chłodniczy z portalem na szczyt (+32 m), 3-piętrowa przeszklona Sterownia, 2-piętrowa Hala Turbin z ruchomą suwnicą, prasą hydrauliczną i warsztatowymi kanałami roboczymi pod posadzką, taśmociągi przyspieszające bieg, kadzie z roztopioną stalą, bocznica kolejowa i korytarze technologiczne.',
      skyType: 'huta',
      fogColor: 0x1b1512,
      fogDensity: 0.0085,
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
      this.conveyors = [];      // Taśmociągi aktywnie przyspieszające gracza!
      this.pickups = [];
      this.barrels = [];
      this.destructibles = [];  // Zbijalne szyby przemysłowe, świetlówki, skrzynki bezpieczników i monitory CRT
      this.flickerLights = [];
      this.ledBlinkers = [];
      this.steamPlumes = [];    // Kłęby pary z komina chłodniczego i rurociągów
      this.rotors = [];         // Wirujące turbiny i wentylatory
      this.conveyorTextures = [];
      this.overheadCrane = null;
      this.hydraulicRam = null;
      this.lavaMat = null;
      this._texCache = new Map();

      // 20 zróżnicowanych i bezpiecznych punktów spawnu
      this.spawnPoints = [
        new THREE.Vector3(-22.0, 0.1, -38.0), // Przy kominie chłodniczym
        new THREE.Vector3(-42.0, 0.1, -24.0), // Plac przed chłodnią
        new THREE.Vector3(-22.0, 0.1,   0.0), // Plac centralny zachodni
        new THREE.Vector3( 16.0, 0.1,   0.0), // Przed główną bramą Hali Turbin
        new THREE.Vector3( 36.0, 0.1, -38.0), // Hala Turbin północ
        new THREE.Vector3( 36.0, 0.1,  38.0), // Hala Turbin południe
        new THREE.Vector3( 56.0, 0.1,   0.0), // Walcownia / Prasa
        new THREE.Vector3( 42.0, 0.1, -54.0), // Bocznica kolejowa NE
        new THREE.Vector3(-48.0, 0.1,  44.0), // Parter Sterowni SW
        new THREE.Vector3(-12.0, 0.1,  56.0), // Plac południowy
        new THREE.Vector3(-12.0, 0.1, -56.0), // Plac północny
        new THREE.Vector3(  0.0, 0.1, -74.0), // Korytarz technologiczny N
        new THREE.Vector3( 14.0, 0.1,  74.0), // Korytarz magazynowy S
        new THREE.Vector3(-48.0, 5.2,  44.0), // 1. piętro Sterowni (Dyspozytornia)
        new THREE.Vector3(-48.0, 10.2, 44.0), // 2. piętro Sterowni
        new THREE.Vector3( 24.0, 5.8,   0.0), // Galeria górna Hali Turbin
        new THREE.Vector3(  0.0, 5.7,  44.0), // Oszklony korytarz nadziemny
        new THREE.Vector3(  0.0, 5.8, -26.0), // Górny pomost północny
        new THREE.Vector3( 29.0,-2.0, -20.0), // Kanał roboczy 1 (warsztatowy)
        new THREE.Vector3( 49.0,-2.0,   0.0)  // Kanał roboczy 3 (pod maszynami)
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

    // Wycinanie prostokątów (do czystych wycięć kanałów roboczych i kadzi w posadzce bez nachodzących powierzchni)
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
    // PROCEDURALNE TEKSTURY PRZEMYSŁOWE HUTY I ELEKTROCIEPŁOWNI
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
      // Gumowe żebra i żółte strzałki kierunku biegu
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

    _createMoltenSteelTexture() {
      return this._cachedTex('molten_steel', () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ff4400'; ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 60; i++) {
          const x = this._hash(i, 1, 7) * 256;
          const y = this._hash(i, 2, 7) * 256;
          const r = 14 + this._hash(i, 3, 7) * 34;
          const g = ctx.createRadialGradient(x, y, 2, x, y, r);
          g.addColorStop(0, 'rgba(255, 245, 160, 0.95)');
          g.addColorStop(0.45, 'rgba(255, 130, 15, 0.65)');
          g.addColorStop(1, 'rgba(180, 25, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        // Ciemniejsze kożuchy żużlu
        for (let i = 0; i < 24; i++) {
          const x = this._hash(i, 4, 11) * 256;
          const y = this._hash(i, 5, 11) * 256;
          ctx.fillStyle = 'rgba(42, 14, 8, 0.55)';
          ctx.fillRect(x, y, 22 + (i % 4) * 8, 12 + (i % 3) * 6);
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
        // Zegary analogowe / wskaźniki ciśnienia
        for (let i = 0; i < 4; i++) {
          const cx = 34 + i * 62;
          ctx.fillStyle = '#0d1218'; ctx.beginPath(); ctx.arc(cx, 38, 22, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#5ce8ff'; ctx.lineWidth = 2; ctx.stroke();
          ctx.strokeStyle = '#ff5522'; ctx.beginPath(); ctx.moveTo(cx, 38); ctx.lineTo(cx + 12, 26); ctx.stroke();
        }
        // Rzędy świecących kontrolek i przycisków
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
        // Pionowe żebra żelbetowe i zacieki wilgoci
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
      this.matCopper = new THREE.MeshStandardMaterial({ color: 0xc27032, roughness: 0.34, metalness: 0.88 });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x737b84, roughness: 0.54, metalness: 0.52 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83024, roughness: 0.45, metalness: 0.48 });
      this.matPipeBlue = new THREE.MeshStandardMaterial({ color: 0x2864a8, roughness: 0.45, metalness: 0.48 });
      this.matPalletWood = new THREE.MeshStandardMaterial({ color: 0x7c5a38, roughness: 0.88, metalness: 0.05 });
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

      this.lavaMat = new THREE.MeshBasicMaterial({ map: this._createMoltenSteelTexture() });

      // =========================================================
      // 1. FUNDAMENT + POSADZKA PARTERU Z CZYSTYMI WYCIĘCIAMI NA KANAŁY ROBOCZE I KADZIE!
      // =========================================================
      // Ciągła żelbetowa płyta fundamentowa pod całą hutą (Y = -2.8 .. -2.2 -> dno wszystkich kanałów!)
      this._addBox(0, -2.5, 0, 174.0, 0.6, 174.0, this.matConcrete, 5.0);

      // Wycięcia w posadzce parteru (Y = -2.2 .. 0.0) na 4 kanały robocze + 2 kadzie z roztopioną stalą!
      let floorRects = [[-84, 84, -84, 84]];
      const floorCutouts = [
        [ 26.0, 32.0, -32.0,  -8.0], // Kanał roboczy 1 (Hala Turbin N)
        [ 26.0, 32.0,   8.0,  32.0], // Kanał roboczy 2 (Hala Turbin S)
        [ 46.0, 52.0, -16.0,  16.0], // Kanał roboczy 3 (Walcownia / pod prasą)
        [ 32.0, 46.0, -14.0, -10.0], // Podziemny łącznik kanałów N (z pełnym stropem posadzki nad głową!)
        [ 32.0, 46.0,  10.0,  14.0], // Podziemny łącznik kanałów S (z pełnym stropem posadzki nad głową!)
        [ 28.0, 56.0, -66.0, -61.0], // Kanał roboczy 4 (Warsztat pod wagonem kolejowym NE!)
        [ -6.0,  6.0, -22.0, -10.0], // Kadź z roztopioną stalą N
        [ -6.0,  6.0,  10.0,  22.0]  // Kadź z roztopioną stalą S
      ];
      for (const hole of floorCutouts) {
        floorRects = this._subtractRect(floorRects, hole);
      }
      for (const [x0, x1, z0, z1] of floorRects) {
        this._addBox((x0 + x1) / 2, -1.1, (z0 + z1) / 2, x1 - x0, 2.2, z1 - z0, this.matAsphalt, 5.0);
      }

      // Mury obwodowe kompleksu (X/Z = ±84.5)
      this._addBox(0, 7.5, -84.5, 170.0, 16.0, 1.2, this.matConcrete, 5.0);
      this._addBox(0, 7.5,  84.5, 170.0, 16.0, 1.2, this.matConcrete, 5.0);
      this._addBox(-84.5, 7.5, 0, 1.2, 16.0, 170.0, this.matConcrete, 5.0);
      this._addBox( 84.5, 7.5, 0, 1.2, 16.0, 170.0, this.matConcrete, 5.0);

      // 2. WIELKI KOMIN CHŁODNICZY (NW) + PORTAL PROWADZĄCY NA SZCZYT (+32 m)!
      this._buildCoolingTowerAndPortal();

      // 3. 3-PIĘTROWY BUDYNEK STEROWNI I DYSPOZYTORNI Z PRZESZKLONYMI ŚCIANAMI (SW)
      this._buildControlBuildingSW();

      // 4. 2-PIĘTROWA HALA TURBIN, WALCOWNI I PRASY + KANAŁY ROBOCZE + RUCHOMA SUWNICA (EAST)
      this._buildTurbineHallAndPits();

      // 5. CENTRALNY PLAC HUTNICZY: WIELKI PIEC, KADZIE Z ROZTOPIONĄ STALĄ, 2 TAŚMOCIĄGI I MOSTY
      this._buildCentralFoundryAndConveyors();

      // 6. KORYTARZE TECHNOLOGICZNE (N i S), STACJA TRAFO I BOCZNICA KOLEJOWA Z WAGONEM NAD KANAŁEM (NE)
      this._buildCorridorsAndRailSiding();

      // 7. WYRZUTNIE KIERUNKOWE (8 SZT.) I BECZKI TNT (16 SZT.)
      this._addJumpPad(-22.0, 0.08,  18.0, 19.2, -5.5,  4.5, '#38d4ff', '#99ecff'); // Plac -> 1. piętro Sterowni
      this._addJumpPad(-24.0, 0.08, -26.0, 19.2,  6.0,  0.0, '#38d4ff', '#99ecff'); // Plac NW -> Pomost Północny
      this._addJumpPad( 16.0, 0.08, -14.0, 19.4,  6.5,  0.0, '#ff9914', '#ffcc55'); // Plac -> Galeria Hali Turbin
      this._addJumpPad( 16.0, 0.08,  14.0, 19.4,  6.5,  0.0, '#ff9914', '#ffcc55'); // Plac -> Galeria Hali Turbin S
      this._addJumpPad(-34.0, 5.08,  20.0, 18.8,  0.0,  6.5, '#a84dff', '#e0aaff'); // Z 1. piętra -> 2. piętro Sterowni
      this._addJumpPad( 42.0, 0.08, -50.0, 19.6,  0.0,  6.8, '#38d4ff', '#99ecff'); // Bocznica -> Galeria N Hali
      this._addJumpPad(-42.8,32.08, -54.0, 14.5, 16.5,  3.5, '#ff9914', '#ffcc55'); // ZE SZCZYTU KOMINA lot nad halą!
      this._addJumpPad( 68.0, 0.08,   0.0, 19.4, -5.5,  0.0, '#38d4ff', '#99ecff'); // Walcownia -> Galeria E

      const barrelCoords = [
        [-32.0, 0.0, -32.0], [-20.0, 0.0, -10.0], [ 14.0, 0.0, -24.0], [ 14.0, 0.0,  24.0],
        [ 36.0, 0.0, -10.0], [ 36.0, 0.0,  10.0], [ 58.0, 0.0, -10.0], [ 58.0, 0.0,  10.0],
        [ 29.0,-2.2, -18.0], [ 29.0,-2.2,  18.0], [ 49.0,-2.2,   0.0], [ 42.0,-2.0, -63.5],
        [-42.0, 5.0,  34.0], [-42.0,10.0,  52.0], [ 24.0, 5.6, -24.0], [ 24.0, 5.6,  24.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // 8. BONUSY 3D (24 SZT.)
      this._addPickup('quad',   15, new THREE.Vector3(-54.0, 33.1, -65.0)); // NAGRODA NA SZCZYCIE KOMINA CHŁODNICZEGO!
      this._addPickup('armor',  50, new THREE.Vector3(  0.0,  4.2,   0.0)); // Centralny pomost przy Wielkim Piecu!
      this._addPickup('ammo',   30, new THREE.Vector3(-42.8, 33.1, -46.0)); // Amunicja snajperska na koronie komina
      this._addPickup('health', 50, new THREE.Vector3(-54.0,  0.85,-42.0)); // Pod kominem chłodniczym
      this._addPickup('health', 50, new THREE.Vector3(-48.0,  5.85, 44.0)); // 1. piętro Sterowni
      this._addPickup('armor',  50, new THREE.Vector3(-48.0, 10.85, 44.0)); // 2. piętro Sterowni
      this._addPickup('ammo',   30, new THREE.Vector3(-48.0, 15.35, 44.0)); // Dach Sterowni
      this._addPickup('health', 25, new THREE.Vector3(-42.0,  0.85, 44.0)); // Parter Sterowni
      this._addPickup('armor',  50, new THREE.Vector3( 29.0, -1.35,-20.0)); // Dno Kanału Roboczego 1!
      this._addPickup('ammo',   30, new THREE.Vector3( 29.0, -1.35, 20.0)); // Dno Kanału Roboczego 2!
      this._addPickup('health', 50, new THREE.Vector3( 49.0, -1.35,  0.0)); // Dno Kanału Roboczego 3 (pod maszynami)!
      this._addPickup('armor',  50, new THREE.Vector3( 42.0, -1.15,-63.5)); // Pod wagonem kolejowym w kanale NE!
      this._addPickup('health', 25, new THREE.Vector3( 42.0,  2.15,-63.5)); // Na wagonie ze zwojami stali!
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0,  6.45, 44.0)); // Oszklony korytarz nadziemny
      this._addPickup('ammo',   25, new THREE.Vector3(  0.0,  6.45,-26.0)); // Górny pomost północny
      this._addPickup('health', 50, new THREE.Vector3( 36.0,  6.45,  0.0)); // Galeria górna Hali Turbin
      this._addPickup('armor',  25, new THREE.Vector3( 66.0,  6.45,-26.0)); // Galeria Wschodnia N
      this._addPickup('ammo',   30, new THREE.Vector3( 66.0,  6.45, 26.0)); // Galeria Wschodnia S
      this._addPickup('health', 25, new THREE.Vector3(-15.5,  1.15,  0.0)); // Środek Taśmociągu W
      this._addPickup('health', 25, new THREE.Vector3( 12.5,  1.15,  0.0)); // Środek Taśmociągu E
      this._addPickup('ammo',   30, new THREE.Vector3(  0.0,  0.85,-74.0)); // Korytarz Technologiczny N
      this._addPickup('health', 25, new THREE.Vector3( 14.0,  0.85, 74.0)); // Korytarz Magazynowy S
      this._addPickup('armor',  25, new THREE.Vector3( 62.0,  0.85,  0.0)); // Między walcarką a prasą
      this._addPickup('ammo',   25, new THREE.Vector3(-24.0,  0.85,-54.0)); // Plac przed chłodnią
    }

    // =========================================================
    // 2. WIELKI KOMIN CHŁODNICZY (+32 m) + PORTAL NA SZCZYT I KŁĘBY PARY
    // =========================================================
    _buildCoolingTowerAndPortal() {
      const cx = -54.0, cz = -54.0;

      // 1. 12 skośnych żelbetowych filarów podstawy (Y = 0..5.0 m) — swobodne wejście do wnętrza chłodni!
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

        // Kompaktowy kolider filara (przerwy między filarami ~7 m — bezproblemowe wejście do portalu!)
        this.colliders.push({
          minX: px - 0.65, maxX: px + 0.65, minY: 0, maxY: 5.2, minZ: pz - 0.65, maxZ: pz + 0.65, isRamp: false
        });
      }

      // 2. Hiperboloidalny płaszcz komina chłodniczego (11 segmentów od Y=4.8 do Y=32.0 m!)
      const segs = 11;
      const yStart = 4.8, yEnd = 32.0;
      const segH = (yEnd - yStart) / segs;
      const radiusAt = (t) => {
        // Kształt prawdziwej chłodni kominowej: szeroka baza 17.0 m, przewężenie 11.2 m przy t=0.65, korona 13.0 m
        const u = t - 0.65;
        return 11.2 + u * u * 13.8;
      };

      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const rBot = radiusAt(t0), rTop = radiusAt(t1);
        const yMid = yStart + (s + 0.5) * segH;
        // Górne 3 pierścienie mają biało-czerwone pasy ostrzegawcze lotnicze!
        const mat = (s === segs - 1 || s === segs - 3)
          ? this.matTowerRed
          : (s === segs - 2 ? this.matTowerWhite : this.matTowerConcrete);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 24, 1, true), mat);
        cyl.position.set(cx, yMid, cz);
        cyl.castShadow = true; cyl.receiveShadow = true;
        this.group.add(cyl);
      }

      // 3. Basen pod kominem + PORTAL NA SZCZYT KOMINA (+32 m)!
      const basinRing = new THREE.Mesh(
        new THREE.TorusGeometry(15.5, 0.35, 8, 28),
        this.matConcrete
      );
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

      // Teleporter na parterze chłodni -> korona komina (Y = 32.5)!
      this._addTeleporter(cx, 0.32, cz, new THREE.Vector3(cx, 32.5, cz + 11.2), 0x38d4ff);

      // 4. KORONA KOMINA CHŁODNICZEGO (Y = 32.0 m) — okólny stalowy pomost snajperski z widokiem na całą hutę!
      const topY = 31.8;
      // 4 szerokie pomosty tworzące kwadratowy pierścień dookoła parującego krateru
      this._addBox(cx, topY, cz - 11.2, 27.6, 0.42, 5.2, this.matMetal, 3.0);
      this._addBox(cx, topY, cz + 11.2, 27.6, 0.42, 5.2, this.matMetal, 3.0);
      this._addBox(cx - 11.2, topY, cz, 5.2, 0.42, 17.2, this.matMetal, 3.0);
      this._addBox(cx + 11.2, topY, cz, 5.2, 0.42, 17.2, this.matMetal, 3.0);

      // Zewnętrzne balustrady korony z przerwami snajperskimi + wewnętrzna barierka przy kraterze pary
      for (const s of [-1, 1]) {
        this._addBox(cx - 8.2, topY + 0.70, cz + s * 13.6, 10.6, 0.98, 0.28, this.matHazard, 2.5);
        this._addBox(cx + 8.2, topY + 0.70, cz + s * 13.6, 10.6, 0.98, 0.28, this.matHazard, 2.5);
        this._addBox(cx + s * 13.6, topY + 0.70, cz - 8.2, 0.28, 0.98, 10.6, this.matHazard, 2.5);
        this._addBox(cx + s * 13.6, topY + 0.70, cz + 8.2, 0.28, 0.98, 10.6, this.matHazard, 2.5);
        // Wewnętrzne niskie barierki przy otworze wylotowym
        this._addBox(cx, topY + 0.56, cz + s * 8.6, 17.4, 0.72, 0.22, this.matDarkSteel, 2.0);
        this._addBox(cx + s * 8.6, topY + 0.56, cz, 0.22, 0.72, 17.4, this.matDarkSteel, 2.0);
      }

      // 4 migające czerwone światła lotnicze na narożnikach komina!
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), this.matDarkSteel);
        mast.position.set(cx + sx * 13.4, topY + 1.4, cz + sz * 13.4);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), this.matGlowRed.clone());
        bulb.position.set(cx + sx * 13.4, topY + 2.7, cz + sz * 13.4);
        this.group.add(mast, bulb);
        this.ledBlinkers.push({ mesh: bulb, phase: (sx + sz) * 0.8, rate: 3.0 });
      }

      // Portal powrotny na zachodniej krawędzi szczytu -> 2. piętro Sterowni!
      this._addTeleporter(cx - 11.2, topY + 0.22, cz, new THREE.Vector3(-48.0, 10.5, 44.0), 0xff9922);

      // Wielki, animowany pióropusz pary unoszący się ze środka komina chłodniczego!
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
    // 3. 3-PIĘTROWY BUDYNEK STEROWNI I DYSPOZYTORNI Z PRZESZKLONYMI ŚCIANAMI (SW)
    // =========================================================
    _buildControlBuildingSW() {
      // Budynek: X = -70..-28 (42m), Z = +24..+64 (40m), 3 piętra: Y=0, Y=5.0, Y=10.0, Dach Y=14.5
      const x0 = -70.0, x1 = -28.0, z0 = 24.0, z1 = 64.0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; // (-49, 44)
      const t = 0.55;

      // Szyld na fasadzie
      const ctrlSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('STEROWNIA GŁÓWNA • BLOK B-3', '#162436', '#ffd238', '#5ce8ff')
      });
      this._addVisualBox(x1 + 0.35, 14.9, cz, 0.16, 1.35, 14.0, ctrlSign, 0);
      this._addVisualBox(cx, 14.9, z0 - 0.35, 14.0, 1.35, 0.16, ctrlSign, 0);

      // --- STROPY 1. PIĘTRA (Y=5.0), 2. PIĘTRA (Y=10.0) I DACHU (Y=14.5) Z OTWORAMI SCHODOWYMI ---
      // Otwór na klatkę schodową 0->5 w zachodniej części: X = -67..-60, Z = 32..48
      // Otwór na klatkę schodową 5->10 obok: X = -58..-52, Z = 32..48
      // Otwór na wyjście na dach 10->14.5: X = -67..-60, Z = 48..60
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

      // Rampy / schody między wszystkimi 3 piętrami i na dach!
      this._addRampZ(-63.5, 0.0,  5.0, 40.0, 5.6, 16.0,  1, this.matMetal, true); // 0 -> 5 (wchodzi w stronę +Z)
      this._addRampZ(-55.0, 5.0, 10.0, 40.0, 5.0, 16.0, -1, this.matMetal, true); // 5 -> 10 (wchodzi w stronę -Z)
      this._addRampZ(-63.5,10.0, 14.5, 54.0, 5.4, 12.0,  1, this.matMetal, true); // 10 -> dach 14.5!

      // --- PRZESZKLONE ŚCIANY ZEWNĘTRZNE NA WSZYSTKICH 3 PIĘTRACH! ---
      const floorSpecs = [
        { y0: 0.0,  y1: 5.0,  openN: true,  openE: true,  openS: true  },
        { y0: 5.0,  y1: 10.0, openN: false, openE: true,  openS: false }, // E otwarte na oszklony korytarz nadziemny (Z=44)!
        { y0: 10.0, y1: 14.5, openN: false, openE: false, openS: false }
      ];

      for (const fl of floorSpecs) {
        const h = fl.y1 - fl.y0;
        const ym = (fl.y0 + fl.y1) / 2;

        // Ściana Zachodnia (X = x0) — solidna z pasmowymi oknami doświetlającymi
        this._addGlazedWallZ(x0, z0, z1, fl.y0, fl.y1, false, false);
        // Ściana Wschodnia (X = x1, widok na całą hutę!) — przeszklona z drzwiami na środku na parterze i 1. piętrze!
        this._addGlazedWallZ(x1, z0, z1, fl.y0, fl.y1, fl.openE, true);
        // Ściana Północna (Z = z0, widok na komin chłodniczy i plac!) — przeszklona!
        this._addGlazedWallX(z0, x0, x1, fl.y0, fl.y1, fl.openN, true);
        // Ściana Południowa (Z = z1) — z wejściem do korytarza południowego na parterze
        this._addGlazedWallX(z1, x0, x1, fl.y0, fl.y1, fl.openS, false);

        // Narożne kolumny konstrukcyjne budynku
        for (const px of [x0, x1]) for (const pz of [z0, z1]) {
          this._addBox(px, ym, pz, 1.1, h, 1.1, this.matDarkSteel, 3.0);
        }
      }

      // Parapet na dachu Sterowni (Y = 14.5..15.5) + maszty i anteny + zbijalna lampa
      this._addBox(cx, 15.0, z0 + 0.25, 42.0, 1.0, 0.45, this.matConcrete, 3.0);
      this._addBox(cx, 15.0, z1 - 0.25, 42.0, 1.0, 0.45, this.matConcrete, 3.0);
      this._addBox(x0 + 0.25, 15.0, cz, 0.45, 1.0, 40.0, this.matConcrete, 3.0);
      this._addBox(x1 - 0.25, 15.0, z0 + 9.0, 0.45, 1.0, 18.0, this.matConcrete, 3.0);
      this._addBox(x1 - 0.25, 15.0, z1 - 9.0, 0.45, 1.0, 18.0, this.matConcrete, 3.0);
      // Centrala wentylacyjna i maszt antenowy na dachu
      this._addBox(-38.0, 15.8, 56.0, 6.2, 2.6, 4.4, this.matCladdingBlue, 3.0);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.22, 8.5, 8), this.matDarkSteel);
      ant.position.set(-38.0, 19.8, 56.0);
      const antBulb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), this.matGlowRed.clone());
      antBulb.position.set(-38.0, 24.2, 56.0);
      this.group.add(ant, antBulb);
      this.ledBlinkers.push({ mesh: antBulb, phase: 1.5, rate: 2.8 });

      // --- WYPOSAŻENIE WNĘTRZ STEROWNI ---
      // Parter: wewnętrzne ścianki tworzące korytarz + szafy rozdzielcze
      this._addBox(-44.0, 2.4, 34.0, 14.0, 4.8, 0.45, this.matConcrete, 3.5);
      this._addBox(-44.0, 2.4, 54.0, 14.0, 4.8, 0.45, this.matConcrete, 3.5);
      for (let sx = -50; sx <= -38; sx += 4) {
        this._addBox(sx, 1.2, 35.2, 2.2, 2.4, 1.2, this.matDarkSteel, 2.5);
        this._addVisualBox(sx, 1.75, 35.84, 1.8, 0.65, 0.06, this.matCtrlPanel, 0);
      }

      // 1. Piętro (Dyspozytornia): długie pulpity sterownicze z panelami LED i zbijalnymi monitorami CRT!
      for (const pz of [34.0, 54.0]) {
        this._addBox(-41.0, 5.55, pz, 12.0, 1.1, 1.4, this.matDarkSteel, 2.5);
        this._addVisualBox(-41.0, 6.14, pz, 11.4, 0.08, 1.1, this.matCtrlPanel, 0);
        for (const mx of [-45.0, -41.0, -37.0]) {
          this._addBreakableCrt(mx, 6.18, pz, pz < 44 ? 0 : Math.PI);
        }
      }

      // 2. Piętro: stół narad technicznych, szafy dokumentacji i widoki panoramiczne
      this._addBox(-42.0, 10.45, 44.0, 6.0, 0.9, 3.0, this.matPalletWood, 2.5);
      this._addBreakableCrt(-40.0, 10.92, 44.0, -Math.PI / 2);

      // Oświetlenie pięter Sterowni (zbijalne świetlówki)
      this._addBreakableLamp(-44.0, 4.4, 44.0, 0xd8f4ff, 1.9, 28);
      this._addBreakableLamp(-44.0, 9.4, 44.0, 0xffe0a6, 2.0, 30);
      this._addBreakableLamp(-44.0, 13.9, 44.0, 0xd8f4ff, 1.8, 28);
    }

    // Buduje przeszkloną ścianę przemysłową wzdłuż osi Z (z opcjonalnym wejściem po środku i zbijalnymi szybami!)
    _addGlazedWallZ(x, z0, z1, y0, y1, hasCenterDoor, breakable = true) {
      const len = z1 - z0;
      const mid = (z0 + z1) / 2;
      const h = y1 - y0;
      const t = 0.42;

      const buildBay = (za, zb) => {
        const bw = zb - za;
        if (bw < 1.0) return;
        const bm = (za + zb) / 2;
        // Dolny murek parapetowy (1.05 m) + górne nadproże (0.95 m) + przeszklona witryna w środku!
        this._addBox(x, y0 + 0.525, bm, t, 1.05, bw, this.matCladdingBlue, 3.5);
        this._addBox(x, y1 - 0.475, bm, t, 0.95, bw, this.matCladdingBlue, 3.5);
        // Pionowe szprosy co ~5 m + zbijalne tafle szkła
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
    // 4. 2-PIĘTROWA HALA TURBIN, WALCOWNI I PRASY + KANAŁY ROBOCZE + RUCHOMA SUWNICA (EAST)
    // =========================================================
    _buildTurbineHallAndPits() {
      const x0 = 20.0, x1 = 76.0, z0 = -52.0, z1 = 56.0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

      // --- 1. KONSTRUKCJA HALI Z PRZESZKLONYMI ŚCIANAMI NA PARTERZE I PIĘTRZE ---
      // Zachodnia fasada (X = 20) — 3 wielkie bramy wjazdowe (Z = -34, 0, +34) i przeszklone przęsła!
      const westBays = [[-52, -38], [-30, -4], [4, 30], [38, 56]];
      for (const [za, zb] of westBays) {
        this._addGlazedWallZ(x0, za, zb, 0.0, 5.6, false, true);
      }
      // Nadproża nad 3 bramami (Y = 4.2..5.6) + pasy ostrzegawcze
      for (const gz of [-34, 0, 34]) {
        this._addBox(x0, 4.9, gz, 0.65, 1.4, 8.0, this.matCladdingRust, 3.0);
        this._addVisualBox(x0 - 0.36, 4.35, gz, 0.08, 0.24, 8.0, this.matHazard, 2.0);
      }
      // Piętro zachodniej fasady (Y = 5.6..12.8) — przeszklone z otwarciem na mostki (Z = -26 i Z = +44)!
      for (const [za, zb] of [[-52, -29.5], [-22.5, 40.5], [47.5, 56]]) {
        this._addGlazedWallZ(x0, za, zb, 5.6, 12.8, false, true);
      }
      // Ściana Wschodnia (X = 76) — pełna przemysłowa z górnym pasem świetlików
      this._addBox(x1, 3.0, cz, 0.65, 6.0, z1 - z0, this.matCladdingRust, 4.5);
      this._addGlazedWallZ(x1, z0, z1, 6.0, 12.8, false, false);
      // Ściany Północna (Z = -52) i Południowa (Z = +56) z szerokimi przejściami do bocznicy i korytarza!
      this._addGlazedWallX(z0, x0, x1, 0.0, 5.6, true, true);
      this._addGlazedWallX(z1, x0, x1, 0.0, 5.6, true, true);
      this._addBox(cx, 9.2, z0, x1 - x0, 7.2, 0.65, this.matCladdingRust, 4.5);
      this._addBox(cx, 9.2, z1, x1 - x0, 7.2, 0.65, this.matCladdingRust, 4.5);

      // Dach Hali Turbin (Y = 12.8..13.5) z wielkimi świetlikami dachowymi
      this._addBox(cx, 13.15, cz, x1 - x0 + 1.0, 0.7, z1 - z0 + 1.0, this.matConcrete, 5.0);
      for (let rz = -44; rz <= 48; rz += 16) {
        this._addBox(cx, 12.35, rz, x1 - x0 - 1.0, 0.9, 0.85, this.matDarkSteel, 3.5);
      }

      // --- 2. GÓRNE POMOSTY TECHNICZNE / GALERIA (Y = 5.6 m) DOOKOŁA CAŁEJ HALI ---
      // Galeria Zachodnia (X = 20.4..27.0) + Galeria Wschodnia (X = 68.0..75.6) + Północna i Południowa!
      // Zachodnia galeria z czystymi wycięciami nad obiema rampami wejściowymi (Z=-48.5..-35.5 i +35.5..+48.5)!
      this._addBox(23.7, 5.4,   0.0, 6.6, 0.4, 71.0, this.matGrate, 3.5);
      this._addBox(23.7, 5.4, -50.2, 6.6, 0.4,  3.6, this.matGrate, 3.5);
      this._addBox(23.7, 5.4,  52.2, 6.6, 0.4,  7.6, this.matGrate, 3.5);
      this._addBox(71.8, 5.4, cz, 7.6, 0.4, 106.0, this.matGrate, 3.5);
      this._addBox(cx, 5.4, -48.0, 42.0, 0.4, 7.2, this.matGrate, 3.5);
      this._addBox(cx, 5.4,  52.0, 42.0, 0.4, 7.2, this.matGrate, 3.5);
      // Środkowy poprzeczny pomost nad kanałami i między turbinami (Z = 0, Y = 5.4 m)
      this._addBox(cx, 5.4, 0.0, 42.0, 0.4, 4.8, this.matGrate, 3.0);

      // Balustrady galerii z przerwami przy rampach i na zeskoki
      for (const [za, zb] of [[-44, -26], [-18, -3], [3, 18], [26, 48]]) {
        this._addBox(26.85, 6.08, (za + zb) / 2, 0.22, 0.96, zb - za, this.matHazard, 2.5);
        this._addBox(68.15, 6.08, (za + zb) / 2, 0.22, 0.96, zb - za, this.matHazard, 2.5);
      }

      // 2 szerokie rampy wejściowe z parteru Hali na galerię górną (Y = 0 -> 5.6)
      this._addRampZ(23.6, 0.0, 5.6, -42.0, 3.6, 13.0, -1, this.matMetal, true);
      this._addRampZ(23.6, 0.0, 5.6,  42.0, 3.6, 13.0,  1, this.matMetal, true);

      // --- 3. KANAŁY ROBOCZE JAK W WARSZTACIE (3 KANAŁY W HALI + PODZIEMNE PRZEJŚCIA!) ---
      // Kanał 1: X=26..32, Z=-32..-8 (Y=-2.2) — rampy wejściowe na obu końcach!
      this._buildWorkshopPit(29.0, -20.0, 6.0, 24.0, -2.2, true);
      // Kanał 2: X=26..32, Z=+8..+32 (Y=-2.2) — rampy wejściowe na obu końcach!
      this._buildWorkshopPit(29.0,  20.0, 6.0, 24.0, -2.2, true);
      // Kanał 3: X=46..52, Z=-16..+16 (Y=-2.2) — długi kanał centralny pod maszynami!
      this._buildWorkshopPit(49.0,   0.0, 6.0, 32.0, -2.2, true);

      // Podziemne korytarze warsztatowe (Y=-2.2..-0.35) łączące Kanał 1 <-> Kanał 3 <-> Kanał 2 pod turbinami!
      for (const czLink of [-12.0, 12.0]) {
        this._addBox(39.0, -0.175, czLink, 14.2, 0.35, 4.1, this.matConcrete, 3.0); // Strop = ciągła posadzka Y=0
        this._addVisualBox(39.0, -2.18, czLink, 14.0, 0.06, 3.8, this.matMetal, 2.0);
        this._addVisualBox(39.0, -0.40, czLink, 10.0, 0.06, 0.22, this.matFluorescent, 0);
      }

      // --- 4. WIELKIE MASZYNY PRZEMYSŁOWE NA PARTERZE HALI ---
      // 2 Turbogeneratory parowe (X = 39.0, Z = -20.0 i Z = +20.0)
      this._addTurbineGenerator(39.0, 0.0, -20.0);
      this._addTurbineGenerator(39.0, 0.0,  20.0);

      // Walcarka stali (Rolling Mill) z rozżarzonymi kęsami (X = 61.0, Z = -22.0)
      this._addRollingMill(61.0, 0.0, -22.0);

      // Potężna Prasa Hydrauliczna z ANIMOWANYM TŁOKIEM (X = 61.0, Z = +22.0)
      this._addHydraulicPress(61.0, 0.0, 22.0);

      // --- 5. RUCHOMA SUWNICA PODSUFITOWA NAD HALĄ TURBIN (Y = 10.6 m) ---
      this._buildOverheadCrane(cx, 10.6, x1 - x0 - 3.0);

      // Oświetlenie hali (zbijalne lampy przemysłowe + 2 skrzynki bezpieczników!)
      for (const lz of [-34, -10, 14, 38]) {
        this._addBreakableLamp(36.0, 11.4, lz, 0xffe4aa, 2.3, 36);
        this._addBreakableLamp(60.0, 11.4, lz, 0xd8f4ff, 2.3, 36);
      }
      this._addFuseBox(20.6, 1.8, -8.5, 1);
      this._addFuseBox(20.6, 1.8,  8.5, 1);
    }

    _buildWorkshopPit(cx, cz, w, len, depthY, hasGrateBridges = true) {
      // Żółto-czarne pasy ostrzegawcze wzdłuż krawędzi kanału warsztatowego (Y = 0.02)
      this._addVisualBox(cx - w / 2 - 0.22, 0.02, cz, 0.40, 0.04, len + 0.8, this.matHazard, 2.0);
      this._addVisualBox(cx + w / 2 + 0.22, 0.02, cz, 0.40, 0.04, len + 0.8, this.matHazard, 2.0);

      // Rampy schodowe na obu końcach kanału (łatwe zejście i wyjście podczas walki!)
      const rampLen = 4.8;
      this._addRampZ(cx, depthY, 0.0, cz - len / 2 + rampLen / 2, w - 0.3, rampLen, -1, this.matMetal, false);
      this._addRampZ(cx, depthY, 0.0, cz + len / 2 - rampLen / 2, w - 0.3, rampLen,  1, this.matMetal, false);

      // Częściowe metalowe kładki-kratownice nad środkiem kanału (można po nich przebiec górą LUB schować się pod nimi!)
      if (hasGrateBridges) {
        this._addBox(cx, -0.08, cz, w + 0.2, 0.16, 3.2, this.matGrate, 2.0);
      }

      // Świetlówki warsztatowe we wnękach ścian kanału + skrzynki narzędziowe i rury na dnie!
      this._addVisualBox(cx - w / 2 + 0.08, depthY + 1.15, cz, 0.08, 0.14, len - 10.0, this.matFluorescent, 0);
      this._addVisualBox(cx + w / 2 - 0.08, depthY + 1.15, cz, 0.08, 0.14, len - 10.0, this.matFluorescent, 0);
      const pitLight = new THREE.PointLight(0xffe0a8, 1.35, 18);
      pitLight.position.set(cx, depthY + 1.6, cz);
      this.group.add(pitLight);

      // Czerwone szafki narzędziowe w kanale
      this._addBox(cx - w / 2 + 0.55, depthY + 0.45, cz - 3.6, 0.85, 0.90, 1.6, this.matPipeRed, 2.0);
      this._addBox(cx + w / 2 - 0.55, depthY + 0.45, cz + 3.6, 0.85, 0.90, 1.6, this.matPipeBlue, 2.0);
    }

    _addTurbineGenerator(x, y, z) {
      // Masywny cokół betonowy + korpus turbiny parowej + wirujący wał miedziany!
      this._addBox(x, y + 0.55, z, 6.2, 1.1, 14.5, this.matConcrete, 3.0);
      this._addBox(x, y + 2.25, z - 2.6, 4.6, 2.4, 6.2, this.matTurbineGreen, 3.0);
      // Cylinder generatora z tyłu
      const gen = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 5.2, 16), this.matTurbineGreen);
      gen.rotation.x = Math.PI / 2; gen.position.set(x, y + 2.55, z + 3.4); gen.castShadow = true;
      this.group.add(gen);
      this.colliders.push({ minX: x - 2.1, maxX: x + 2.1, minY: y + 1.0, maxY: y + 4.3, minZ: z + 0.6, maxZ: z + 6.2, isRamp: false });

      // Wirujący wał z łopatkami między turbiną a generatorem!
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

      // Grube rury parowe wychodzące z góry turbiny do sufitu
      for (const dz of [-4.2, -1.2]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 8.6, 10), this.matPipeIso);
        pipe.position.set(x, y + 7.6, z + dz);
        this.group.add(pipe);
      }
    }

    _addRollingMill(x, y, z) {
      // Walcarka stali: 2 potężne stojaki + walce + rozżarzona płyta stalowa!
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
      // Rozżarzony do pomarańczowa kęs stali na samotoku walcarki!
      this._addVisualBox(x, y + 1.12, z, 2.4, 0.24, 11.0, this.matGlowOrange, 0);
      const glow = new THREE.PointLight(0xff6618, 1.8, 16);
      glow.position.set(x, y + 2.2, z);
      this.group.add(glow);
    }

    _addHydraulicPress(x, y, z) {
      // Potężna 4-kolumnowa prasa hydrauliczna z animowanym tłokiem!
      this._addBox(x, y + 0.55, z, 6.4, 1.1, 6.4, this.matDarkSteel, 2.5);
      for (const sx of [-2.4, 2.4]) for (const sz of [-2.4, 2.4]) {
        this._addBox(x + sx, y + 4.0, z + sz, 0.85, 6.8, 0.85, this.matCraneYellow, 2.5);
      }
      this._addBox(x, y + 7.4, z, 6.6, 1.4, 6.6, this.matCraneYellow, 3.0);

      // Animowany tłok (ram) poruszający się w dół i w górę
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
      // Ruchoma żółta suwnica przesuwająca się po szynach podsuwnicowych wzdłuż całej Hali Turbin!
      const crane = new THREE.Group();
      crane.position.set(cx, y, 0);
      const beam1 = new THREE.Mesh(new THREE.BoxGeometry(spanX, 1.15, 0.72), this.matCraneYellow); beam1.position.z = -1.2;
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(spanX, 1.15, 0.72), this.matCraneYellow); beam2.position.z =  1.2;
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 3.2), this.matDarkSteel); trolley.position.set(-4.0, 0.8, 0);
      const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), this.matMetal); cableL.position.set(-5.0, -2.0, 0);
      const cableR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), this.matMetal); cableR.position.set(-3.0, -2.0, 0);
      // Podwieszona kadź odlewnicza z rozżarzoną stalą!
      const ladle = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.15, 2.2, 12), this.matDarkSteel); ladle.position.set(-4.0, -4.4, 0);
      const moltenTop = new THREE.Mesh(new THREE.CircleGeometry(1.32, 12), this.matGlowOrange);
      moltenTop.rotation.x = -Math.PI / 2; moltenTop.position.set(-4.0, -3.28, 0);
      crane.add(beam1, beam2, trolley, cableL, cableR, ladle, moltenTop);
      this.group.add(crane);
      this.overheadCrane = { group: crane, minZ: -36.0, maxZ: 36.0 };
    }

    // =========================================================
    // 5. CENTRALNY PLAC: WIELKI PIEC, KADZIE Z ROZTOPIONĄ STALĄ,
    //    2 TAŚMOCIĄGI PRZYSPIESZAJĄCE BIEG I MOSTY TECHNOLOGICZNE
    // =========================================================
    _buildCentralFoundryAndConveyors() {
      // 1. Dwie wielkie kadzie z roztopioną stalą (Lava Zones: Z=-16 i Z=+16, X=-6..+6)
      for (const lz of [-16.0, 16.0]) {
        const surf = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 12.0), this.lavaMat);
        surf.rotation.x = -Math.PI / 2; surf.position.set(0, -1.15, lz);
        this.group.add(surf);
        this.lavaZones.push({ minX: -5.8, maxX: 5.8, minZ: lz - 5.8, maxZ: lz + 5.8, maxY: -0.55 });

        // Ostrzegawcze krawędzie kadzi + intensywne pomarańczowe światło roztopionej stali!
        this._addVisualBox(0, 0.04, lz - 6.2, 12.8, 0.08, 0.45, this.matHazard, 2.0);
        this._addVisualBox(0, 0.04, lz + 6.2, 12.8, 0.08, 0.45, this.matHazard, 2.0);
        const lLight = new THREE.PointLight(0xff5511, 2.6, 28);
        lLight.position.set(0, 1.8, lz);
        this.group.add(lLight);

        // Stalowa kładka robocza przerzucona nad kadzią (Y = 0.05) — szybki skrót z ryzykiem!
        this._addBox(0, -0.05, lz, 2.2, 0.22, 12.4, this.matGrate, 2.5);
      }

      // 2. Centralna konstrukcja Wielkiego Pieca (X=0, Z=0) z pomostem na Y=3.3 m i spływem ciekłej stali!
      for (const sx of [-4.2, 4.2]) for (const sz of [-4.2, 4.2]) {
        this._addBox(sx, 1.65, sz, 0.9, 3.3, 0.9, this.matDarkSteel, 2.5);
      }
      this._addBox(0, 3.35, 0, 10.4, 0.4, 10.4, this.matGrate, 3.0);
      // 2 krótkie rampy wejściowe na centralny pomost pieca (od W i od E)
      this._addRampX(-8.2, 0.0, 3.55, 0, 6.2, 3.4,  1, this.matMetal, true);
      this._addRampX( 8.2, 0.0, 3.55, 0, 6.2, 3.4, -1, this.matMetal, true);

      // Komin spustowy nad centralnym pomostem + 2 świecące rynny lejące stal do kadzi!
      const furnaceCore = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 9.0, 12), this.matCladdingRust);
      furnaceCore.position.set(0, 8.2, 0);
      this.group.add(furnaceCore);
      for (const sz of [-1, 1]) {
        const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 11.0, 8), this.matGlowOrange);
        stream.position.set(0, 1.4, sz * 11.2);
        stream.rotation.x = sz * 0.55;
        this.group.add(stream);
      }

      // 3. DWA DŁUGIE TAŚMOCIĄGI PRZYSPIESZAJĄCE BIEG (X = -15.5 w +Z oraz X = +12.5 w -Z)!
      this._addConveyorBelt(-15.5, 0.0, 0.0, 3.6, 76.0, 0, 10.8);  // Pcha na Południe (+Z)
      this._addConveyorBelt( 12.5, 0.0, 0.0, 3.6, 76.0, 0, -10.8); // Pcha na Północ (-Z)

      // 4. OSZKLONY KORYTARZ NADZIEMNY (Z = +44, Y = 5.0..9.2, X = -28..+20) łączący Sterownię z Halą Turbin!
      this._addBox(-4.0, 4.95, 44.0, 48.4, 0.45, 5.6, this.matGrate, 3.5);
      this._addBox(-4.0, 9.25, 44.0, 48.4, 0.40, 5.8, this.matCladdingBlue, 3.5);
      this._addGlazedWallX(41.3, -27.5, 19.5, 5.15, 9.05, false, true);
      this._addGlazedWallX(46.7, -27.5, 19.5, 5.15, 9.05, false, true);
      this._addVisualBox(-4.0, 8.95, 44.0, 36.0, 0.08, 0.32, this.matFluorescent, 0);

      // 5. GÓRNY POMOST TECHNICZNY PÓŁNOCNY (Z = -26, Y = 5.4, X = -24..+20) ze schodami na zachodni koniec!
      this._addBox(-2.0, 5.35, -26.0, 44.0, 0.40, 4.8, this.matGrate, 3.5);
      this._addBox(-2.0, 6.02, -28.3, 44.0, 0.92, 0.24, this.matHazard, 2.5);
      this._addBox(-2.0, 6.02, -23.7, 44.0, 0.92, 0.24, this.matHazard, 2.5);
      this._addRampX(-30.5, 0.0, 5.55, -26.0, 13.0, 4.0, 1, this.matMetal, true);
    }

    _addConveyorBelt(cx, y, cz, w, len, pushX, pushZ) {
      const beltTex = this._createConveyorBeltTexture();
      const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.65, metalness: 0.22 });
      const speedDir = pushZ >= 0 ? 1 : -1;
      this.conveyorTextures.push({ tex: beltTex, dir: speedDir });

      // Podest taśmociągu (wysokość 0.34 m — płynne wejście bez podskakiwania!)
      this._addBox(cx, y + 0.17, cz, w, 0.34, len, beltMat, 0);
      // Boczne żółte burty z niskimi rolkami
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
    // 6. KORYTARZE PRZEMYSŁOWE (N i S), STACJA TRAFO I BOCZNICA KOLEJOWA (NE)
    // =========================================================
    _buildCorridorsAndRailSiding() {
      // --- 1. PÓŁNOCNY KORYTARZ TECHNOLOGICZNY (Z = -79..-69, X = -34..+22) ---
      this._addBox(-6.0, 4.8, -74.0, 56.0, 0.5, 10.0, this.matConcrete, 4.0);
      this._addGlazedWallX(-69.2, -34.0, 22.0, 0.0, 4.6, true, true);
      // Rury parowe + wycieki pary i skrzynki bezpieczników w korytarzu!
      const nPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 54.0, 8), this.matPipeRed);
      nPipe.rotation.z = Math.PI / 2; nPipe.position.set(-6.0, 3.6, -78.2);
      this.group.add(nPipe);
      this._addSteamVent(-18.0, 3.5, -77.6, 0, 1);
      this._addSteamVent(  8.0, 3.5, -77.6, 0, 1);
      this._addFuseBox(-24.0, 1.7, -78.4, 1);
      this._addBreakableLamp(-16.0, 4.2, -74.0, 0xffe4aa, 1.8, 24);
      this._addBreakableLamp(  8.0, 4.2, -74.0, 0xd8f4ff, 1.8, 24);

      // --- 2. BOCZNICA KOLEJOWA Z WAGONEM PLATFORMĄ NAD KANAŁEM WARSZTATOWYM (NE: Z = -63.5, X = 28..56) ---
      // Kanał rewizyjny pod torem (Y = -2.0 m, z rampami na obu końcach X=28..33 i X=51..56!)
      this._addRampX(30.5, -2.2, 0.0, -63.5, 5.0, 4.8, -1, this.matMetal, false);
      this._addRampX(53.5, -2.2, 0.0, -63.5, 5.0, 4.8,  1, this.matMetal, false);
      this._addVisualBox(42.0, 0.02, -66.2, 29.0, 0.04, 0.38, this.matHazard, 2.0);
      this._addVisualBox(42.0, 0.02, -60.8, 29.0, 0.04, 0.38, this.matHazard, 2.0);
      const pitLightNE = new THREE.PointLight(0xffe0a8, 1.5, 18);
      pitLightNE.position.set(42.0, -0.8, -63.5);
      this.group.add(pitLightNE);

      // Szyny bocznicy (X = 22..78, Z = -64.4 i -62.6)
      for (const rz of [-64.4, -62.6]) {
        this._addVisualBox(50.0, 0.08, rz, 56.0, 0.14, 0.14, this.matMetal, 2.0);
      }
      // Wagon platforma (X = 35..49, podwozie zawieszone nad kanałem na Y = 1.0..1.45 -> można przejść POD WAGONEM w kanale!)
      this._addBox(42.0, 1.25, -63.5, 14.2, 0.45, 3.4, this.matCladdingRust, 3.0);
      // 3 wielkie zwoje blachy stalowej na wagonie!
      const coilGeo = new THREE.CylinderGeometry(0.88, 0.88, 1.8, 14);
      coilGeo.rotateX(Math.PI / 2);
      for (const cxCoil of [37.5, 42.0, 46.5]) {
        const coil = new THREE.Mesh(coilGeo, this.matMetal);
        coil.position.set(cxCoil, 2.35, -63.5); coil.castShadow = true;
        this.group.add(coil);
        this.colliders.push({ minX: cxCoil - 0.9, maxX: cxCoil + 0.9, minY: 1.45, maxY: 3.25, minZ: -64.5, maxZ: -62.5, isRamp: false });
      }
      // Zbiorniki przemysłowe i stacja trafo w rogu NE (X = 64..78, Z = -78..-66)
      for (const tx of [64.0, 72.0]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 7.6, 16), this.matPipeIso);
        tank.position.set(tx, 3.8, -73.0); tank.castShadow = true;
        this.group.add(tank);
        this.colliders.push({ minX: tx - 2.8, maxX: tx + 2.8, minY: 0, maxY: 7.6, minZ: -75.8, maxZ: -70.2, isRamp: false });
      }
      // Hałda koksu / węgla w północnej strefie placu (X = -22, Z = -56)
      const coalGeo = new THREE.ConeGeometry(5.6, 3.2, 8);
      const coal = new THREE.Mesh(coalGeo, this.matCoal);
      coal.position.set(-22.0, 1.6, -56.0);
      this.group.add(coal);
      this.colliders.push({ minX: -26.0, maxX: -18.0, minY: 0, maxY: 1.1, minZ: -60.0, maxZ: -52.0, isRamp: false });

      // --- 3. POŁUDNIOWY KORYTARZ MAGAZYNOWO-WARSZTATOWY (Z = +69..+79, X = -26..+66) ---
      this._addBox(20.0, 4.8, 74.0, 92.0, 0.5, 10.0, this.matConcrete, 4.0);
      this._addGlazedWallX(69.2, -26.0, 66.0, 0.0, 4.6, true, true);
      // Wózek widłowy (Forklift) + stosy palet i zwojów stalowych!
      this._addForklift( 8.0, 0.0, 73.5, 0.35);
      this._addForklift(52.0, 0.0, 63.5, -0.6);
      for (const px of [-14.0, 26.0, 46.0]) {
        this._addBox(px, 1.1, 77.2, 3.4, 2.2, 2.2, this.matPalletWood, 2.0);
      }
      this._addFuseBox(32.0, 1.7, 78.4, -1);
      this._addBreakableLamp(-6.0, 4.2, 74.0, 0xffe4aa, 1.8, 24);
      this._addBreakableLamp(36.0, 4.2, 74.0, 0xd8f4ff, 1.8, 24);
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

      // Plac główny
      ctx.fillStyle = '#33363b';
      ctx.fillRect((half - 84) * scale, (half - 84) * scale, 168 * scale, 168 * scale);

      // Komin chłodniczy (NW) — okrąg z błękitnym punktem portalu!
      ctx.strokeStyle = '#c8cfd6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc((half - 54) * scale, (half - 54) * scale, 15 * scale, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#38d4ff';
      ctx.beginPath(); ctx.arc((half - 54) * scale, (half - 54) * scale, 3.2, 0, Math.PI * 2); ctx.fill();

      // 3-piętrowa Sterownia (SW)
      ctx.fillStyle = '#2d4b6e';
      ctx.fillRect((half - 70) * scale, (half + 24) * scale, 42 * scale, 40 * scale);

      // 2-piętrowa Hala Turbin (E)
      ctx.fillStyle = '#5e3d2c';
      ctx.fillRect((half + 20) * scale, (half - 52) * scale, 56 * scale, 108 * scale);

      // Kanały robocze (ciemnoniebieskie pasy)
      ctx.fillStyle = '#141a24';
      ctx.fillRect((half + 26) * scale, (half - 32) * scale, 6 * scale, 24 * scale);
      ctx.fillRect((half + 26) * scale, (half +  8) * scale, 6 * scale, 24 * scale);
      ctx.fillRect((half + 46) * scale, (half - 16) * scale, 6 * scale, 32 * scale);
      ctx.fillRect((half + 28) * scale, (half - 66) * scale, 28 * scale, 5 * scale);

      // Taśmociągi (żółte pasy) i kadzie z roztopioną stalą (pomarańczowe!)
      ctx.fillStyle = '#d99b1e';
      ctx.fillRect((half - 17.3) * scale, (half - 38) * scale, 3.6 * scale, 76 * scale);
      ctx.fillRect((half + 10.7) * scale, (half - 38) * scale, 3.6 * scale, 76 * scale);
      ctx.fillStyle = '#ff5511';
      ctx.fillRect((half - 6) * scale, (half - 22) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half - 6) * scale, (half + 10) * scale, 12 * scale, 12 * scale);

      // Mosty nadziemne
      ctx.fillStyle = 'rgba(92, 232, 255, 0.42)';
      ctx.fillRect((half - 28) * scale, (half + 41.2) * scale, 48 * scale, 5.6 * scale);
      ctx.fillRect((half - 24) * scale, (half - 28.4) * scale, 44 * scale, 4.8 * scale);
    }

    update(dt, time, camPos = null) {
      // Przesuw tekstury taśmociągów
      for (const ct of this.conveyorTextures) {
        ct.tex.offset.y = (ct.tex.offset.y - ct.dir * dt * 2.6) % 1;
      }

      // Przepływ roztopionej stali w kadziach
      if (this.lavaMat && this.lavaMat.map) {
        this.lavaMat.map.offset.x = (time * 0.06) % 1;
        this.lavaMat.map.offset.y = (time * 0.04) % 1;
      }

      // Ruchoma suwnica nad Halą Turbin
      if (this.overheadCrane) {
        this.overheadCrane.group.position.z = Math.sin(time * 0.24) * 34.0;
      }

      // Animowany tłok prasy hydraulicznej
      if (this.hydraulicRam) {
        const stroke = Math.pow(Math.max(0, Math.sin(time * 1.9)), 3);
        this.hydraulicRam.group.position.y = this.hydraulicRam.baseY - stroke * 2.35;
      }

      // Obrót wirników turbin i walców
      for (const r of this.rotors) {
        r.mesh.rotation[r.axis] += dt * r.speed;
      }

      // Unoszące się kłęby pary z komina chłodniczego i rurociągów
      for (const st of this.steamPlumes) {
        const cycle = (time * 0.28 + st.offset) % 1.0;
        st.mesh.position.set(
          st.origin.x + st.driftX * cycle + Math.sin(time * 1.4 + st.offset * 10) * 0.8,
          st.origin.y + cycle * st.maxH,
          st.origin.z + st.driftZ * cycle + Math.cos(time * 1.2 + st.offset * 10) * 0.8
        );
        st.mesh.scale.setScalar(st.baseScale * (0.65 + cycle * 1.35));
      }

      // Migające światła lotnicze na kominie i antenach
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
