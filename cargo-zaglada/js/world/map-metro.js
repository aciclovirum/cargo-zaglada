(function () {
  window.Quake = window.Quake || {};

  // Automatyczna rejestracja 4. mapy w Quake.CONFIG.MAPS (działa bez ręcznej edycji config.js!)
  if (Quake.CONFIG && Quake.CONFIG.MAPS && !Quake.CONFIG.MAPS.metro) {
    Quake.CONFIG.MAPS.metro = {
      id: 'metro',
      name: "Stacja Metra '96",
      description: "Podziemna stacja metra z lat 90.: peron wyspowy, dwa 3-wagonowe pociągi (można wbiegać do środka i na dachy), ruchome schody na antresole, zbijalne świetlówki oraz mroczne tunele techniczne idealne pod latarkę [F].",
      skyType: 'metro',
      fogColor: 0x0b1018,
      fogDensity: 0.015,
      mapSize: 132,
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
      this.mapSize = 132;
      this.voidY = -14;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.destructibles = []; // Zbijalne świetlówki peronowe i tunelowe
      this.flickerLights = [];
      this.thirdRailSparks = [];

      this.spawnPoints = [
        new THREE.Vector3(0, 0.1, -24),
        new THREE.Vector3(0, 0.1, 24),
        new THREE.Vector3(-4.5, 0.1, -8),
        new THREE.Vector3(4.5, 0.1, 8),
        new THREE.Vector3(-24, 0.1, -26),
        new THREE.Vector3(24, 0.1, 26),
        new THREE.Vector3(-24, 0.1, 22),
        new THREE.Vector3(24, 0.1, -22),
        new THREE.Vector3(-45, 0.1, 0),
        new THREE.Vector3(45, 0.1, 0),
        new THREE.Vector3(0, 5.5, -50),
        new THREE.Vector3(0, 5.5, 50),
        new THREE.Vector3(-26.5, 5.5, 0),
        new THREE.Vector3(26.5, 5.5, 0)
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
      if (!mat || !mat.map) return;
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

    // Proceduralne kafelki ceramiczne metra (szaro-kremowe + żółty pas bezpieczeństwa)
    _createMetroTileTexture(baseHex = '#7c828a', groutHex = '#383d44', accentStripe = false) {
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
      for (let i = 0; i < 900; i++) {
        const px = this._hash(i, 1, 13) * size;
        const py = this._hash(i, 2, 13) * size;
        ctx.fillStyle = this._hash(i, 3, 13) > 0.5 ? 'rgba(15,18,22,0.14)' : 'rgba(240,245,250,0.09)';
        ctx.fillRect(px, py, 2, 2);
      }
      if (accentStripe) {
        ctx.fillStyle = '#e6b822';
        ctx.fillRect(0, size - 28, size, 18);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }

    // Klasyczne malowanie wagonów metra serii 81-717 (niebieski dół, kremowa góra, żółty pas)
    _createSubwayLiveryTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      // Góra kremowo-szara (pas okien)
      ctx.fillStyle = '#cfd6dc'; ctx.fillRect(0, 0, 256, 118);
      // Środkowy pas żółto-pomarańczowy
      ctx.fillStyle = '#e0a924'; ctx.fillRect(0, 118, 256, 22);
      // Dół ciemnoniebieski
      ctx.fillStyle = '#1f4e82'; ctx.fillRect(0, 140, 256, 116);
      // Poziome przetłoczenia blachy wagonu
      for (let y = 152; y < 252; y += 14) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, y, 256, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, y + 3, 256, 2);
      }
      // Delikatny brud eksploatacyjny u dołu
      const g = ctx.createLinearGradient(0, 200, 0, 256);
      g.addColorStop(0, 'rgba(18, 16, 14, 0)');
      g.addColorStop(1, 'rgba(18, 16, 14, 0.65)');
      ctx.fillStyle = g; ctx.fillRect(0, 200, 256, 56);

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    }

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
      this.matWallTile = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#6a7b82', '#2f3a3f', true),
        roughness: 0.36, metalness: 0.18
      });
      this.matMarblePillar = new THREE.MeshStandardMaterial({
        map: this._createMetroTileTexture('#b8b3a8', '#524e47', false),
        roughness: 0.28, metalness: 0.18
      });
      this.matYellowSafety = new THREE.MeshStandardMaterial({
        color: 0xe8b923, roughness: 0.65, metalness: 0.08
      });
      this.matTrainBody = new THREE.MeshStandardMaterial({
        map: this._createSubwayLiveryTexture(), roughness: 0.42, metalness: 0.52
      });
      this.matTrainRoof = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72, metalness: 0.45 });
      this.matTrainInterior = new THREE.MeshStandardMaterial({ color: 0xbec4c9, roughness: 0.58, metalness: 0.22 });
      this.matTrainSeat = new THREE.MeshStandardMaterial({ color: 0x8a2c24, roughness: 0.76, metalness: 0.06 });
      this.matTrainGlass = new THREE.MeshStandardMaterial({
        color: 0x7cb0cc, roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.34
      });
      this.matRailSteel = new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: 0.24, metalness: 0.90 });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.62, metalness: 0.40 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83024, roughness: 0.45, metalness: 0.48 });
      this.matNeonCyan = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
      this.matNeonAmber = new THREE.MeshBasicMaterial({ color: 0xffb340 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xdff7ff });
      this.matDarkBroken = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.30 });
      this.matEscStep = new THREE.MeshStandardMaterial({ color: 0x323842, roughness: 0.55, metalness: 0.68 });

      // 1. HALA GŁÓWNA STACJI (TOROWISKA Y = -1.4, PERONY Y = 0.0, STROP Y = 11.2)
      // Ciągła płyta fundamentowa pod całą stacją i torowiskami (X: -53..+53, Z: -66..+66)
      this._addBox(0, -1.9, 0, 106, 1.0, 132, this.matTrackBed, 5.0);

      // Centralny peron wyspowy (X: -9..+9, Z: -58..+58, góra Y = 0.0 — łączy się na styk z łącznikami końcowymi!)
      this._addBox(0, -0.7, 0, 18.0, 1.4, 116.0, this.matPlatformTile, 4.0);
      // Żółte linie bezpieczeństwa na obu krawędziach peronu
      this._addVisualBox(-8.55, 0.02, 0, 0.42, 0.03, 115.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 8.55, 0.02, 0, 0.42, 0.03, 115.0, this.matYellowSafety, 2.0);

      // Boczne perony zewnętrzne / galerie parteru (X: -34.2..-14.2 i +14.2..+34.2, Z: -58..+58, góra Y = 0.0)
      this._addBox(-24.2, -0.7, 0, 20.0, 1.4, 116.0, this.matPlatformTile, 4.0);
      this._addBox( 24.2, -0.7, 0, 20.0, 1.4, 116.0, this.matPlatformTile, 4.0);
      this._addVisualBox(-14.6, 0.02, 0, 0.38, 0.03, 115.0, this.matYellowSafety, 2.0);
      this._addVisualBox( 14.6, 0.02, 0, 0.38, 0.03, 115.0, this.matYellowSafety, 2.0);

      // Pełne łączniki na końcach torowisk za peronem (X: -34.2..+34.2, Z: -65.5..-58.0 oraz +58.0..+65.5 — ZERO szczelin!)
      this._addBox(0, -0.7, -61.75, 68.4, 1.4, 7.5, this.matConcrete, 4.5);
      this._addBox(0, -0.7,  61.75, 68.4, 1.4, 7.5, this.matConcrete, 4.5);

      // Rampy techniczne na pełną szerokość obu torowisk (5.2 m, Z: ±51.0..±58.0) wyprowadzające płynnie z Y=-1.4 na Y=0.0!
      for (const tx of [-11.6, 11.6]) {
        this._addRampZ(tx, -1.4, 0.0, -54.5, 5.2, 7.0, -1, this.matMetal, false);
        this._addRampZ(tx, -1.4, 0.0,  54.5, 5.2, 7.0,  1, this.matMetal, false);
      }

      // 2. SZYNY KOLEJOWE, PODKŁADY I ISKRZĄCA TRZECIA SZYNA
      this._buildRailTracks();

      // 3. DWA 3-WAGONOWE POCIĄGI METRA (MOŻNA WBIEGAĆ DO ŚRODKA I NA DACHY!)
      // Pociąg Zachodni (X = -11.4, 3 wagony Z: -39..-23, -21..-5, -3..+13)
      this._buildSubwayTrain(-11.4, [-31, -13, 5], -1);
      // Pociąg Wschodni (X = +11.4, przesunięty asymetrycznie na Południe Z: -13..+3, +5..+21, +23..+39)
      this._buildSubwayTrain( 11.4, [-5, 13, 31], 1);

      // 4. KOLUMNY PERONU, CENTRALNE PODIUM QUAD, BUDKA DYŻURNEGO, ŁAWKI I TABLICE
      this._buildPlatformDetails();

      // 5. GÓRNA ANTRESOLA / HALA BILETOWA (Y = 5.4) + 4 RUCHOME SCHODY (RAMPY)
      this._buildMezzanineAndEscalators();

      // 6. DWA MROCZNE TUNELE TECHNICZNE PO BOKACH (X = ±45, IDEALNE POD LATARKĘ [F]!)
      this._buildServiceTunnels();

      // 7. SKLEPIENIE STACJI, ŻEBRA BRUTALISTYCZNE I ZBIJALNE ŚWIETLÓWKI
      this._buildVaultAndLights();

      // 8. WYRZUTNIE KIERUNKOWE (8 SZT.) I TELEPORTERY W TUNELACH (2 SZT.)
      // Z torów / bocznych peronów na dachy pociągów i górną antresolę
      this._addJumpPad(-17.5, 0.08, -22.0, 18.5, -5.5, 0.0, '#38d4ff', '#99ecff');  // Zachód -> Galeria W
      this._addJumpPad( 17.5, 0.08,  22.0, 18.5,  5.5, 0.0, '#38d4ff', '#99ecff');  // Wschód -> Galeria E
      this._addJumpPad(-17.5, 0.08,  28.0, 14.5,  5.5, 0.0, '#ff9914', '#ffcc55');  // -> Dach pociągu W / peron
      this._addJumpPad( 17.5, 0.08, -28.0, 14.5, -5.5, 0.0, '#ff9914', '#ffcc55');  // -> Dach pociągu E / peron
      this._addJumpPad(  0.0, 0.08, -58.5, 19.5,  0.0, 6.2, '#a84dff', '#e0aaff');  // Koniec N -> Antresola N
      this._addJumpPad(  0.0, 0.08,  58.5, 19.5,  0.0,-6.2, '#a84dff', '#e0aaff');  // Koniec S -> Antresola S
      this._addJumpPad(-11.4, -1.32, 34.0, 15.5,  0.0,-7.5, '#ff9914', '#ffcc55');  // Z toru W -> Dach wagonu W
      this._addJumpPad( 11.4, -1.32,-34.0, 15.5,  0.0, 7.5, '#ff9914', '#ffcc55');  // Z toru E -> Dach wagonu E

      // Teleportery w ciemnych tunelach serwisowych -> na przeciwległą górną antresolę!
      this._addTeleporter(-45.0, 0.1, -46.0, new THREE.Vector3(26.5, 6.0, 32.0));
      this._addTeleporter( 45.0, 0.1,  46.0, new THREE.Vector3(-26.5, 6.0, -32.0));

      // 9. BECZKI WYBUCHOWE TNT (12 SZT.)
      const barrelCoords = [
        [-4.5, 0, -16], [4.5, 0, 16], [-18.5, 0, 0], [18.5, 0, 0],
        [-27.0, 0, -34], [27.0, 0, 34], [-45.0, 0, -16], [45.0, 0, 16],
        [0, 5.4, -46.5], [0, 5.4, 46.5], [-26.5, 5.4, -18], [26.5, 5.4, 18]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // 10. CZYTELNE BONUSY 3D (18 SZT.)
      this._addPickup('quad',   15, new THREE.Vector3(0.0, 1.45, 0.0));     // Środek peronu wyspowego
      this._addPickup('health', 25, new THREE.Vector3(-11.4, 0.85, -13.0)); // Wnętrze środkowego wagonu W!
      this._addPickup('health', 25, new THREE.Vector3( 11.4, 0.85,  13.0)); // Wnętrze środkowego wagonu E!
      this._addPickup('armor',  50, new THREE.Vector3(-11.4, 3.45, -13.0)); // Dach pociągu Zachodniego!
      this._addPickup('armor',  50, new THREE.Vector3( 11.4, 3.45,  13.0)); // Dach pociągu Wschodniego!
      this._addPickup('ammo',   25, new THREE.Vector3(-11.4, 3.45,  5.0));  // Dach wagonu W (S)
      this._addPickup('ammo',   25, new THREE.Vector3( 11.4, 3.45, -5.0));  // Dach wagonu E (N)
      this._addPickup('health', 50, new THREE.Vector3(-45.0, 0.85,  0.0));  // Mroczny tunel techniczny W
      this._addPickup('health', 50, new THREE.Vector3( 45.0, 0.85,  0.0));  // Mroczny tunel techniczny E
      this._addPickup('ammo',   30, new THREE.Vector3(-45.0, 0.85,  24.0)); // Tunel W (południe)
      this._addPickup('ammo',   30, new THREE.Vector3( 45.0, 0.85, -24.0)); // Tunel E (północ)
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20, -50.0)); // Antresola Północna
      this._addPickup('armor',  50, new THREE.Vector3(  0.0, 6.20,  50.0)); // Antresola Południowa
      this._addPickup('ammo',   25, new THREE.Vector3(-26.5, 6.20,  0.0));  // Galeria Górna W
      this._addPickup('ammo',   25, new THREE.Vector3( 26.5, 6.20,  0.0));  // Galeria Górna E
      this._addPickup('health', 25, new THREE.Vector3(-24.0, 0.85, -40.0)); // Boczna hala W
      this._addPickup('health', 25, new THREE.Vector3( 24.0, 0.85,  40.0)); // Boczna hala E
    }

    _buildRailTracks() {
      const sleeperGeo = new THREE.BoxGeometry(2.8, 0.14, 0.34);
      const railGeo = new THREE.BoxGeometry(0.11, 0.14, 102.0);
      const thirdRailGeo = new THREE.BoxGeometry(0.16, 0.18, 100.0);
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0x66e8ff });

      for (const tx of [-11.4, 11.4]) {
        // Szyny jezdne
        const rL = new THREE.Mesh(railGeo, this.matRailSteel); rL.position.set(tx - 0.85, -1.30, 0);
        const rR = new THREE.Mesh(railGeo, this.matRailSteel); rR.position.set(tx + 0.85, -1.30, 0);
        // Trzecia szyna zasilająca (z żółtą osłoną od strony peronu)
        const r3 = new THREE.Mesh(thirdRailGeo, this.matYellowSafety);
        r3.position.set(tx + (tx < 0 ? 1.85 : -1.85), -1.16, 0);
        this.group.add(rL, rR, r3);

        // Podkłady kolejowe co 2.2 m
        for (let z = -50; z <= 50; z += 2.2) {
          const sl = new THREE.Mesh(sleeperGeo, this.matConcrete);
          sl.position.set(tx, -1.37, z);
          this.group.add(sl);
        }

        // Iskry elektryczne na trzeciej szynie
        for (const sz of [-44, 44]) {
          const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), sparkMat);
          sp.position.set(tx + (tx < 0 ? 1.85 : -1.85), -1.04, sz);
          this.group.add(sp);
          this.thirdRailSparks.push({ mesh: sp, phase: Math.random() * 10 });
        }
      }
    }

    _buildSubwayTrain(cx, carCentersZ, sideSign) {
      // 3 połączone wagony metra serii 81-717 (każdy 16.4 m dł., 4.0 m szer., 2.65 m wys. od Y=0)
      const carLen = 16.4;
      const carW = 4.0;
      const wallT = 0.22;

      for (let idx = 0; idx < carCentersZ.length; idx++) {
        const cz = carCentersZ[idx];
        const z0 = cz - carLen / 2;
        const z1 = cz + carLen / 2;

        // Podwozie i wózki kół (w zagłębieniu torowiska Y = -1.4..0.0)
        this._addBox(cx, -0.72, cz, carW - 0.3, 1.32, carLen - 0.4, this.matTrackBed, 3.5);
        // Podłoga wnętrza wagonu (Y = -0.06..0.02 — równo z peronem!)
        this._addBox(cx, -0.04, cz, carW, 0.10, carLen, this.matTrainInterior, 3.0);

        // Dach wagonu (Y = 2.46..2.68 -> można po nim biegać i skakać między wagonami!)
        this._addBox(cx, 2.57, cz, carW + 0.06, 0.22, carLen, this.matTrainRoof, 3.5);
        // Wywietrzniki dachowe na wagonach (niskie detale wizualne)
        for (const dz of [-5.2, 0, 5.2]) {
          this._addVisualBox(cx, 2.75, cz + dz, 1.6, 0.14, 1.2, this.matMetal, 2.0);
        }

        // Ściany boczne z 2 szerokimi OTWARTYMI DRZWIAMI (z = cz-4.2..cz-1.8 oraz z = cz+1.8..cz+4.2 -> 2.4m prześwitu!)
        const segs = [
          [z0, cz - 4.2],       // Sekcja przednia z oknem
          [cz - 1.8, cz + 1.8], // Środkowa sekcja między drzwiami
          [cz + 4.2, z1]        // Sekcja tylna z oknem
        ];
        for (const sx of [-1, 1]) {
          const wx = cx + sx * (carW / 2 - wallT / 2);
          for (const [sa, sb] of segs) {
            const slen = sb - sa;
            const smid = (sa + sb) / 2;
            // Dolna część burty (Y = 0..1.12) + nadproże (Y = 2.08..2.48) + okno ze szkłem (Y = 1.12..2.08)
            this._addBox(wx, 0.56, smid, wallT, 1.12, slen, this.matTrainBody, 3.5);
            this._addBox(wx, 2.28, smid, wallT, 0.40, slen, this.matTrainBody, 3.5);
            this._addBox(wx, 1.60, sa + 0.25, wallT, 0.96, 0.50, this.matTrainBody, 2.5);
            this._addBox(wx, 1.60, sb - 0.25, wallT, 0.96, 0.50, this.matTrainBody, 2.5);
            this._addVisualBox(wx, 1.60, smid, 0.04, 0.94, Math.max(0.4, slen - 1.0), this.matTrainGlass, 2.0);
          }
          // Nadproża nad oboma otwartymi drzwiami
          for (const dMid of [cz - 3.0, cz + 3.0]) {
            this._addBox(wx, 2.30, dMid, wallT, 0.36, 2.4, this.matTrainBody, 2.5);
            // Progowa płytka najazdowa niwelująca szczelinę między peronem a wagonem!
            const stepX = sx < 0 ? (cx - carW / 2 - 0.35) : (cx + carW / 2 + 0.35);
            this._addBox(stepX, -0.05, dMid, 0.78, 0.12, 2.45, this.matMetal, 2.0);
          }
        }

        // Ściany czołowe (przód pierwszego wagonu i tył ostatniego z reflektorami; między wagonami otwarte przejścia!)
        const isFirst = idx === 0;
        const isLast = idx === carCentersZ.length - 1;
        if (isFirst) {
          this._addBox(cx, 1.24, z0 + 0.15, carW, 2.48, 0.30, this.matTrainBody, 3.0);
          this._addVisualBox(cx, 1.65, z0 - 0.02, 2.8, 0.92, 0.06, this.matTrainGlass, 2.0);
          // Świecące reflektory czołowe metra!
          for (const hx of [-1.2, -0.75, 0.75, 1.2]) {
            this._addVisualBox(cx + hx, 0.65, z0 - 0.03, 0.26, 0.22, 0.06, this.matNeonAmber, 1.0);
          }
        } else {
          // Otwarte przejście międzywagonowe (szer. 1.8 m) + łącznik na dachu!
          this._addBox(cx - 1.45, 1.24, z0 + 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx + 1.45, 1.24, z0 + 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx, -0.04, z0 - 0.80, 2.2, 0.10, 1.65, this.matMetal, 2.0);
          this._addBox(cx, 2.57, z0 - 0.80, 2.8, 0.20, 1.65, this.matTrainRoof, 2.0);
        }

        if (isLast) {
          this._addBox(cx, 1.24, z1 - 0.15, carW, 2.48, 0.30, this.matTrainBody, 3.0);
          this._addVisualBox(cx, 1.65, z1 + 0.02, 2.8, 0.92, 0.06, this.matTrainGlass, 2.0);
          for (const hx of [-1.2, 1.2]) {
            this._addVisualBox(cx + hx, 0.65, z1 + 0.03, 0.28, 0.22, 0.06, new THREE.MeshBasicMaterial({ color: 0xff2a1c }), 1.0);
          }
        } else {
          this._addBox(cx - 1.45, 1.24, z1 - 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
          this._addBox(cx + 1.45, 1.24, z1 - 0.12, 1.1, 2.48, 0.24, this.matTrainBody, 2.5);
        }

        // Wnętrze wagonu: czerwone siedzenia wzdłuż ścian + pionowe poręcze + jasne świetlówki pod sufitem
        for (const sx of [-1, 1]) {
          this._addVisualBox(cx + sx * 1.48, 0.34, cz, 0.56, 0.44, 3.2, this.matTrainSeat, 2.0);
          this._addVisualBox(cx + sx * 1.48, 0.34, cz - 5.9, 0.56, 0.44, 2.8, this.matTrainSeat, 2.0);
          this._addVisualBox(cx + sx * 1.48, 0.34, cz + 5.9, 0.56, 0.44, 2.8, this.matTrainSeat, 2.0);
        }
        this._addVisualBox(cx, 2.42, cz, 0.36, 0.06, 12.0, this.matFluorescent, 2.0);
        // Jedno miękkie światło PointLight w środkowym wagonie
        if (idx === 1) {
          const cabinLight = new THREE.PointLight(0xd2f0ff, 1.45, 18);
          cabinLight.position.set(cx, 2.1, cz);
          this.group.add(cabinLight);
        }
      }
    }

    _buildPlatformDetails() {
      // 1. Centralne ośmiokątne podium pod Quad Damage na peronie (X=0, Z=0)
      this._addBox(0, 0.20, 0, 5.2, 0.40, 5.2, this.matMarblePillar, 3.0);
      this._addBox(0, 0.44, 0, 3.4, 0.16, 3.4, this.matMetal, 2.5);
      this._addVisualBox(0, 0.53, 0, 2.4, 0.04, 2.4, this.matNeonCyan, 1.0);

      // 2. Dwa rzędy monumentalnych marmurowych kolumn z neonowymi opaskami na peronie (X = ±6.4)
      for (const px of [-6.4, 6.4]) {
        for (const pz of [-22, -11, 0, 11, 22]) {
          this._addBox(px, 5.5, pz, 1.5, 11.0, 1.5, this.matMarblePillar, 3.5);
          this._addVisualBox(px, 0.28, pz, 1.72, 0.56, 1.72, this.matMetal, 2.0);
          this._addVisualBox(px, 3.85, pz, 1.60, 0.16, 1.60, this.matNeonCyan, 1.0);
        }
      }

      // 3. Ławki peronowe i tablice informacyjne METRO '96 / CENTRUM / KABATY
      const sign1 = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture("METRO '96", '#142640', '#ffffff', '#e8b923')
      });
      const sign2 = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('CENTRUM <-> KABATY', '#1a2d4a', '#5ce8ff', '#5ce8ff')
      });
      for (const sz of [-16.5, 16.5]) {
        this._addVisualBox(0, 4.35, sz, 4.6, 0.95, 0.20, sign1, 0);
        this._addVisualBox(0, 3.35, sz, 4.4, 0.62, 0.16, sign2, 0);
        // Metalowe ławki peronowe (niskie osłony)
        this._addBox(0, 0.30, sz, 3.6, 0.60, 1.1, this.matMetal, 2.0);
      }

      // 4. Przeszklona budka dyżurnego ruchu na obu bocznych peronach (X = ±23.5, Z = 0)
      for (const sx of [-1, 1]) {
        const bx = sx * 23.5;
        this._addBox(bx, 0.60, 0, 3.6, 1.20, 5.2, this.matMetal, 3.0);
        this._addBox(bx, 2.95, 0, 3.8, 0.28, 5.4, this.matConcrete, 3.0);
        this._addVisualBox(bx, 2.00, 0, 3.4, 1.60, 5.0, this.matTrainGlass, 2.0);
        this._addVisualBox(bx, 2.74, 0, 1.4, 0.08, 2.6, this.matFluorescent, 2.0);
      }
    }

    _buildMezzanineAndEscalators() {
      // Górne kładki Północna i Południowa nad torami i peronem (Y = 5.0..5.4, Z = ±44..±56)
      this._addBox(0, 5.20, -50.0, 68.0, 0.40, 12.0, this.matPlatformTile, 4.0);
      this._addBox(0, 5.20,  50.0, 68.0, 0.40, 12.0, this.matPlatformTile, 4.0);

      // Balustrady z przerwami przy ruchomych schodach (ułatwiają zeskoki na dachy pociągów!)
      for (const zEdge of [-44.2, 44.2]) {
        this._addBox(-20.0, 5.90, zEdge, 22.0, 1.0, 0.36, this.matConcrete, 3.0);
        this._addBox( 20.0, 5.90, zEdge, 22.0, 1.0, 0.36, this.matConcrete, 3.0);
        this._addBox(  0.0, 5.90, zEdge,  6.2, 1.0, 0.36, this.matConcrete, 3.0);
        this._addVisualBox(0, 6.42, zEdge, 6.3, 0.08, 0.42, this.matNeonAmber, 1.0);
      }

      // Zachodnia i Wschodnia galeria górna (X = ±21..±34, Z = -44..+44, Y = 5.0..5.4)
      this._addBox(-27.5, 5.20, 0, 13.0, 0.40, 88.0, this.matPlatformTile, 4.0);
      this._addBox( 27.5, 5.20, 0, 13.0, 0.40, 88.0, this.matPlatformTile, 4.0);
      // Balustrady galerii z 3 szerokimi przerwami do zeskoku na pociągi!
      for (const sx of [-1, 1]) {
        const bx = sx * 21.2;
        for (const [za, zb] of [[-44, -26], [-18, -4], [4, 18], [26, 44]]) {
          this._addBox(bx, 5.90, (za + zb) / 2, 0.36, 1.0, zb - za, this.matConcrete, 3.0);
        }
      }

      // 4 RUCHOME SCHODY (RAMPY) Z CENTRALNEGO PERONU (Y=0) NA ANTRESOLE (Y=5.4)
      // NW & NE (Z: -28 -> -44), SW & SE (Z: +28 -> +44)
      for (const ex of [-5.0, 5.0]) {
        this._addRampZ(ex, 0.0, 5.4, -36.0, 3.2, 16.0, -1, this.matEscStep, true);
        this._addRampZ(ex, 0.0, 5.4,  36.0, 3.2, 16.0,  1, this.matEscStep, true);
        // Świecące poręcze ruchomych schodów
        const railGeo = new THREE.BoxGeometry(0.18, 0.18, 16.8);
        const tilt = Math.atan2(5.4, 16.0);
        for (const side of [-1.7, 1.7]) {
          const rN = new THREE.Mesh(railGeo, this.matMetal);
          rN.position.set(ex + side, 3.35, -36.0); rN.rotation.x = tilt;
          const rS = new THREE.Mesh(railGeo, this.matMetal);
          rS.position.set(ex + side, 3.35,  36.0); rS.rotation.x = -tilt;
          this.group.add(rN, rS);
        }
      }

      // Bramki biletowe z lat 90. i tablice WYJŚCIE na obu antresolach
      const exitMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WYJŚCIE / BILETY', '#143824', '#66ff99', '#66ff99')
      });
      for (const sz of [-55.6, 55.6]) {
        this._addVisualBox(0, 8.2, sz, 5.4, 1.05, 0.16, exitMat, 0);
        for (let gx = -9; gx <= 9; gx += 3.0) {
          this._addBox(gx, 5.92, sz * 0.92, 0.42, 1.05, 1.4, this.matMetal, 2.0);
        }
      }
    }

    _buildServiceTunnels() {
      // Mury dzielące główną halę (X = ±34) od mrocznych tuneli technicznych (X = ±40..±50),
      // z 3 szerokimi przejściami w każdym murze (Z = -34, 0, +34)
      for (const sx of [-1, 1]) {
        const wx = sx * 35.5;
        const solidZ = [[-65, -37.5], [-30.5, -3.5], [3.5, 30.5], [37.5, 65]];
        for (const [za, zb] of solidZ) {
          this._addBox(wx, 5.5, (za + zb) / 2, 3.0, 11.2, zb - za, this.matWallTile, 4.0);
        }
        // Nadproża nad 3 przejściami do tunelu technicznego (Y = 3.8..11.2)
        for (const gz of [-34, 0, 34]) {
          this._addBox(wx, 7.5, gz, 3.0, 7.4, 7.0, this.matConcrete, 4.0);
        }

        // Ciągła podłoga tunelu serwisowego I WSZYSTKICH 3 PRZEJŚĆ MIĘDZY ŚCIANAMI (X: ±33.5..±52.0, Z: -54..+54, góra Y=0.0!)
        this._addBox(sx * 42.75, -0.7, 0, 18.5, 1.4, 108.0, this.matConcrete, 4.0);
        this._addBox(sx * 44.0,  4.8, 0, 14.0, 1.2, 108.0, this.matConcrete, 4.0);
        this._addBox(sx * 51.5,  2.2, 0,  1.2, 6.5, 110.0, this.matConcrete, 4.0);
        this._addBox(sx * 44.0,  2.2, -53.5, 15.0, 6.5, 1.2, this.matConcrete, 4.0);
        this._addBox(sx * 44.0,  2.2,  53.5, 15.0, 6.5, 1.2, this.matConcrete, 4.0);

        // Grube rury i szafy sterownicze w tunelu technicznym (osłony!)
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 102.0, 8), this.matPipeIso);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(sx * 49.8, 3.6, 0);
        const pipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 102.0, 8), this.matPipeRed);
        pipeR.rotation.x = Math.PI / 2;
        pipeR.position.set(sx * 49.8, 2.9, 0);
        this.group.add(pipe, pipeR);

        for (const cz of [-22, 12, 32]) {
          this._addBox(sx * 49.5, 1.15, cz, 1.6, 2.3, 3.4, this.matMetal, 2.5);
        }
      }

      // Ściany końcowe hali stacji (Z = ±65.5) z ciemnymi wylotami tuneli dla pociągów
      this._addBox(0, 5.5, -65.5, 74.0, 14.0, 1.2, this.matConcrete, 4.5);
      this._addBox(0, 5.5,  65.5, 74.0, 14.0, 1.2, this.matConcrete, 4.5);
    }

    _buildVaultAndLights() {
      // Główny strop stacji na wysokości Y = 11.2 m + żelbetowe żebra poprzeczne co 14 m
      this._addBox(0, 11.6, 0, 74.0, 1.0, 132.0, this.matConcrete, 5.0);
      for (let z = -56; z <= 56; z += 14) {
        this._addBox(0, 10.75, z, 70.0, 0.9, 1.1, this.matConcrete, 4.0);
      }

      // ZBIJALNE ŚWIETLÓWKI HALI GŁÓWNEJ I TUNELI TECHNICZNYCH (1 strzał -> gasną z iskrami!)
      // 1. Peron centralny (wys. Y = 9.9 m — można w nie strzelać i tworzyć mrok!)
      const hallLamps = [
        [0, 9.9, -35, 0xd8f4ff, 2.4, 34],
        [0, 9.9, -12, 0xd8f4ff, 2.4, 34],
        [0, 9.9,  12, 0xd8f4ff, 2.4, 34],
        [0, 9.9,  35, 0xd8f4ff, 2.4, 34],
        [-25, 9.9, -24, 0xffd28a, 1.9, 28],
        [ 25, 9.9,  24, 0xffd28a, 1.9, 28],
        [-25, 9.9,  24, 0xffd28a, 1.9, 28],
        [ 25, 9.9, -24, 0xffd28a, 1.9, 28]
      ];
      for (const [lx, ly, lz, col, inten, dist] of hallLamps) {
        this._addBreakableFixture(lx, ly, lz, col, inten, dist, 3.6);
      }

      // 2. Migoczące, przytłumione świetlówki w mrocznych tunelach serwisowych (Y = 4.1 m)
      const tunnelLamps = [
        [-45, 4.05, -24, 0x99d6ff, 1.25, 22],
        [-45, 4.05,  20, 0xff9b44, 1.15, 22],
        [ 45, 4.05, -20, 0xff9b44, 1.15, 22],
        [ 45, 4.05,  24, 0x99d6ff, 1.25, 22]
      ];
      for (const [lx, ly, lz, col, inten, dist] of tunnelLamps) {
        this._addBreakableFixture(lx, ly, lz, col, inten, dist, 2.4, true);
      }
    }

    _addBreakableFixture(x, y, z, colorHex, intensity, distance, len = 3.2, flickers = false) {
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
        if (item.bulbMesh) {
          item.bulbMesh.material = this.matDarkBroken;
        }
        if (particles && particles.spawnBurst) {
          particles.spawnBurst(item.pos, 0xffe49e, 16, 8.5);
        }
        if (audio && audio.playGlassBreak) {
          audio.playGlassBreak(item.pos);
        }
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
      this._applyBoxUV(geo, w, h, d, mat, tileMeters);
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

      // Boczne tunele techniczne (X: ±37..±51)
      ctx.fillStyle = '#1d2430';
      ctx.fillRect((half - 51) * scale, (half - 53) * scale, 14 * scale, 106 * scale);
      ctx.fillRect((half + 37) * scale, (half - 53) * scale, 14 * scale, 106 * scale);

      // Boczne perony i centralny peron wyspowy
      ctx.fillStyle = '#485260';
      ctx.fillRect((half - 34) * scale, (half - 56) * scale, 20 * scale, 112 * scale);
      ctx.fillRect((half + 14) * scale, (half - 56) * scale, 20 * scale, 112 * scale);
      ctx.fillRect((half - 9) * scale, (half - 56) * scale, 18 * scale, 112 * scale);

      // Zagłębione torowiska
      ctx.fillStyle = '#181c22';
      ctx.fillRect((half - 14.2) * scale, (half - 58) * scale, 5.2 * scale, 116 * scale);
      ctx.fillRect((half + 9.0) * scale,  (half - 58) * scale, 5.2 * scale, 116 * scale);

      // Wagony metra (niebieskie ze złotym paskiem)
      ctx.fillStyle = '#2a6bb0';
      for (const cz of [-31, -13, 5]) ctx.fillRect((half - 13.4) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);
      for (const cz of [-5, 13, 31])  ctx.fillRect((half +  9.4) * scale, (half + cz - 8.2) * scale, 4.0 * scale, 16.4 * scale);

      // Antresole Północ i Południe
      ctx.fillStyle = 'rgba(232, 185, 35, 0.35)';
      ctx.fillRect((half - 34) * scale, (half - 56) * scale, 68 * scale, 12 * scale);
      ctx.fillRect((half - 34) * scale, (half + 44) * scale, 68 * scale, 12 * scale);
    }

    update(dt, time, camPos = null) {
      // Migotanie zepsutych świetlówek w tunelach serwisowych (tylko jeśli nie zostały rozbite!)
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
