(function () {
  window.Quake = window.Quake || {};

  class MapTwierdza {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'twierdza';
      this.mapSize = Quake.CONFIG.MAPS.twierdza.mapSize;
      this.voidY = Quake.CONFIG.MAPS.twierdza.voidY;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.torchLights = [];
      this.lavaMesh = null;

      // Punkty odradzania: dziedziniec, krużganki, tunele w murach oraz katakumby podziemne
      this.spawnPoints = [
        new THREE.Vector3(-23, 0.1, -23),
        new THREE.Vector3(23, 0.1, -23),
        new THREE.Vector3(-23, 0.1, 23),
        new THREE.Vector3(23, 0.1, 23),
        new THREE.Vector3(0, 0.1, -50),
        new THREE.Vector3(0, 0.1, 50),
        new THREE.Vector3(-50, 0.1, 0),
        new THREE.Vector3(50, 0.1, 0),
        new THREE.Vector3(-64, 6.6, 0),
        new THREE.Vector3(64, 6.6, 0),
        new THREE.Vector3(0, 0.1, -76),
        new THREE.Vector3(0, 0.1, 76),
        new THREE.Vector3(-43, -5.4, 30),
        new THREE.Vector3(43, -5.4, -30)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    _subtractRect(rects, hole) {
      const [hx0, hx1, hz0, hz1] = hole;
      const out = [];
      for (const [x0, x1, z0, z1] of rects) {
        if (x1 <= hx0 || x0 >= hx1 || z1 <= hz0 || z0 >= hz1) {
          out.push([x0, x1, z0, z1]);
          continue;
        }
        if (x0 < hx0) out.push([x0, hx0, z0, z1]);
        if (x1 > hx1) out.push([hx1, x1, z0, z1]);
        const ox0 = Math.max(x0, hx0);
        const ox1 = Math.min(x1, hx1);
        if (z0 < hz0) out.push([ox0, ox1, z0, hz0]);
        if (z1 > hz1) out.push([ox0, ox1, hz1, z1]);
      }
      return out;
    }

    build() {
      const stone1 = this.tex.getStoneTextures(1, 1);
      const stone4 = this.tex.getStoneTextures(8, 8);
      const metal = this.tex.getMetalTextures(2, 2);
      const rune = this.tex.getRuneWallTexture();
      
      this.matFloor = new THREE.MeshStandardMaterial({
        map: stone4.map,
        bumpMap: stone4.bumpMap,
        bumpScale: 0.08,
        roughnessMap: stone4.roughnessMap,
        metalnessMap: stone4.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });
      this.matWall = new THREE.MeshStandardMaterial({
        map: stone1.map,
        bumpMap: stone1.bumpMap,
        bumpScale: 0.1,
        roughnessMap: stone1.roughnessMap,
        metalnessMap: stone1.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });
      this.matMetal = new THREE.MeshStandardMaterial({
        map: metal.map,
        bumpMap: metal.bumpMap,
        bumpScale: 0.06,
        roughnessMap: metal.roughnessMap,
        metalnessMap: metal.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });

      this.runeTexData = rune;
      this.matRune = this._createRuneMat(1, 1);

      // =========================================================
      // 1. GŁÓWNA PODŁOGA DZIEDZIŃCA 144x144 (Y = -1.0 .. 0.0)
      //    Z wycięciami na kalderę lawy, 4 szyby schodów i 2 szyby wyrzutni z podziemi
      // =========================================================
      let courtyardRects = [[-72, 72, -72, 72]];
      const floorCutouts = [
        [-12, 12, -12, 12],        // Centralna kaldera lawy
        [-46, -40, -22, -6],       // Zejście podziemne Zachód
        [40, 46, 6, 22],           // Zejście podziemne Wschód
        [6, 22, -46, -40],         // Zejście podziemne Północ-Wschód
        [-22, -6, 40, 46],         // Zejście podziemne Południe-Zachód
        [-2.6, 2.6, -42.5, -35.5], // Szyb wyrzutni z podziemi Północ
        [-2.6, 2.6, 35.5, 42.5]    // Szyb wyrzutni z podziemi Południe
      ];
      for (const hole of floorCutouts) {
        courtyardRects = this._subtractRect(courtyardRects, hole);
      }
      for (const [x0, x1, z0, z1] of courtyardRects) {
        this._addBox((x0 + x1) / 2, -0.5, (z0 + z1) / 2, x1 - x0, 1.0, z1 - z0, this.matFloor);
      }

      // Niskie obramowania szybów wyrzutni podziemnych (chronią przed przypadkowym wpadnięciem)
      for (const zSign of [-1, 1]) {
        const zCenter = zSign * 39.0;
        this._addBox(-2.85, 0.18, zCenter, 0.4, 0.36, 7.6, this.matMetal);
        this._addBox(2.85, 0.18, zCenter, 0.4, 0.36, 7.6, this.matMetal);
        this._addBox(0, 0.18, zCenter - zSign * 3.7, 6.1, 0.36, 0.4, this.matMetal);
      }

      // =========================================================
      // 2. CENTRALNA MISA LAWY (24x24) + MOSTY + OŁTARZ QUAD DAMAGE
      // =========================================================
      this._addBox(0, -1.8, 0, 26, 0.8, 26, this.matWall);
      const lavaTex = this.tex.getLavaTexture();
      const lavaMat = new THREE.MeshBasicMaterial({ map: lavaTex });
      this.lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), lavaMat);
      this.lavaMesh.rotation.x = -Math.PI / 2;
      this.lavaMesh.position.y = -1.25;
      this.group.add(this.lavaMesh);
      this.lavaZones.push({ minX: -11.8, maxX: 11.8, minZ: -11.8, maxZ: 11.8, minY: -2.0, maxY: -0.4 });

      // Mosty nad lawą + centralny ołtarz Quad Damage
      this._addBox(0, -0.25, 0, 4.6, 0.5, 24, this.matMetal);
      this._addBox(0, -0.25, 0, 24, 0.5, 4.6, this.matMetal);
      this._addBox(0, 0.25, 0, 6.0, 0.5, 6.0, this.matMetal);
      this._addVisualPlate(0, 0.52, 0, 3.0, 3.0, this._createRuneMat(1, 1));

      // =========================================================
      // 3. NIEZADASZONE LABIRYNTY TAKTYCZNE NA DZIEDZIŃCU (Y = 0.0 .. 2.5)
      // =========================================================
      this._buildRooflessMazes();

      // =========================================================
      // 4. TUNELE PODZIEMNE (POZIOM Y = -5.5, WYSOKOŚĆ PRZEŚWITU 4.5 m)
      // =========================================================
      this._addBox(0, -5.9, 0, 104, 0.8, 104, this.matFloor);

      let ugSolidBlocks = [[-51, 51, -51, 51]];
      const ugCorridors = [
        [-14, 14, -14, 14],     // Centralna Krypta pod lawą
        [-4.5, 4.5, -46, 46],   // Korytarz Północ-Południe
        [-46, 46, -4.5, 4.5],   // Korytarz Wschód-Zachód
        [-46, 46, -46, -39.5],  // Pierścień Północny
        [-46, 46, 39.5, 46],    // Pierścień Południowy
        [-46, -39.5, -46, 46],  // Pierścień Zachodni
        [39.5, 46, -46, 46]     // Pierścień Wschodni
      ];
      for (const corr of ugCorridors) {
        ugSolidBlocks = this._subtractRect(ugSolidBlocks, corr);
      }
      for (const [x0, x1, z0, z1] of ugSolidBlocks) {
        this._addBox((x0 + x1) / 2, -3.25, (z0 + z1) / 2, x1 - x0, 4.5, z1 - z0, this.matWall);
      }

      // 4 Rampy schodowe prowadzące z dziedzińca (Y = 0.0) do podziemi (Y = -5.5)
      this._addRampZ(-43, -5.5, 0.0, -14, 6.0, 16.0, 1, this.matMetal);
      this._addRampZ(43, -5.5, 0.0, 14, 6.0, 16.0, -1, this.matMetal);
      this._addRampX(14, -5.5, 0.0, -43, 16.0, 6.0, -1, this.matMetal);
      this._addRampX(-14, -5.5, 0.0, 43, 16.0, 6.0, 1, this.matMetal);

      // Oświetlenie podziemi i filary runiczne w Centralnej Krypcie
      this._addTorch(0, -2.0, 0);
      for (const [px, pz] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
        this._addBox(px, -3.25, pz, 1.8, 4.5, 1.8, this.matRune);
      }
      this._addTorch(-43, -2.2, -30);
      this._addTorch(43, -2.2, 30);
      this._addTorch(30, -2.2, -43);
      this._addTorch(-30, -2.2, 43);

      // =========================================================
      // 5. TUNELE W ŚCIANACH / KAZAMATY FORTECY (|X| i |Z| = 72..80)
      // =========================================================
      this._addBox(0, 5.0, -79.5, 160, 22, 1.0, this.matWall);
      this._addBox(0, 5.0, 79.5, 160, 22, 1.0, this.matWall);
      this._addBox(-79.5, 5.0, 0, 1.0, 22, 160, this.matWall);
      this._addBox(79.5, 5.0, 0, 1.0, 22, 160, this.matWall);

      this._addBox(0, -0.5, -75.5, 158, 1.0, 7.0, this.matFloor);
      this._addBox(0, -0.5, 75.5, 158, 1.0, 7.0, this.matFloor);
      this._addBox(-75.5, -0.5, 0, 7.0, 1.0, 144, this.matFloor);
      this._addBox(75.5, -0.5, 0, 7.0, 1.0, 144, this.matFloor);

      this._buildWallTunnelSide('north', -72.5);
      this._buildWallTunnelSide('south', 72.5);
      this._buildWallTunnelSide('west', -72.5);
      this._buildWallTunnelSide('east', 72.5);

      for (const pos of [-56, -24, 24, 56]) {
        this._addTorch(pos, 3.3, -76);
        this._addTorch(pos, 3.3, 76);
        this._addTorch(-76, 3.3, pos);
        this._addTorch(76, 3.3, pos);
      }

      // =========================================================
      // 6. GÓRNE KRUŻGANKI (2. PIĘTRO, Y = 6.5) + SOLIDNE RAMPY
      // =========================================================
      let upperGalleryRects = [
        [-79, 79, -79, -56],
        [-79, 79, 56, 79],
        [-79, -56, -56, 56],
        [56, 79, -56, 56]
      ];
      upperGalleryRects = this._subtractRect(upperGalleryRects, [72.5, 79, -79, -72.5]);
      upperGalleryRects = this._subtractRect(upperGalleryRects, [-79, -72.5, 72.5, 79]);

      for (const [x0, x1, z0, z1] of upperGalleryRects) {
        this._addBox((x0 + x1) / 2, 5.65, (z0 + z1) / 2, x1 - x0, 1.7, z1 - z0, this.matMetal);
      }

      // 4 Solidne Rampy prowadzące dokładnie do krawędzi krużganków (±56, Y = 6.5)
      this._addRampZ(-30, 0.0, 6.5, -49.0, 5.5, 14.0, -1, this.matMetal);
      this._addRampZ(30, 0.0, 6.5, 49.0, 5.5, 14.0, 1, this.matMetal);
      this._addRampX(-49.0, 0.0, 6.5, 30, 14.0, 5.5, -1, this.matMetal);
      this._addRampX(49.0, 0.0, 6.5, -30, 14.0, 5.5, 1, this.matMetal);

      // =========================================================
      // 7. KOLUMNY KATEDRY, WIEŻE STRAŻNICZE, KIERUNKOWE SKOCZNIE I TELEPORTY
      // =========================================================
      const pillars = [
        [-18, -18], [18, -18], [-18, 18], [18, 18],
        [-30, 0], [30, 0], [0, -30], [0, 30],
        [-50, -50], [50, -50], [-50, 50], [50, 50]
      ];
      pillars.forEach(([px, pz], idx) => {
        if (idx % 2 === 0) {
          this._addRunePillar(px, pz);
        } else {
          this._addBox(px, 5.5, pz, 2.4, 11, 2.4, this.matWall);
        }
        if (idx < 8) {
          this._addTorch(px * 0.88, 3.6, pz * 0.88);
        }
      });

      // Dwie Wieże Obserwacyjne (3. poziom, Y = 12.0) w narożnikach NW i SE
      this._addBox(-64, 11.75, -64, 14, 0.5, 14, this.matWall);
      this._addVisualPlate(-64, 12.02, -64, 4.8, 4.8, this._createRuneMat(2, 2));
      this._addBox(64, 11.75, 64, 14, 0.5, 14, this.matWall);
      this._addVisualPlate(64, 12.02, 64, 4.8, 4.8, this._createRuneMat(2, 2));

      // --- UPORZĄDKOWANE SKOCZNIE KIERUNKOWE (10 WYRZUTNI Z JASNYM CELEM) ---
      // 1-4: Z dziedzińca (Y=0.0) bezpośrednio na 4 górne krużganki (Y=6.5)
      this._addJumpPad(-49.0, 0.08, -24.0, 20.5, -15.0, 0.0, '#ff9914', '#ffbb33'); // -> Zachodni krużganek
      this._addJumpPad(49.0, 0.08, 24.0, 20.5, 15.0, 0.0, '#ff9914', '#ffbb33');   // -> Wschodni krużganek
      this._addJumpPad(24.0, 0.08, -49.0, 20.5, 0.0, -15.0, '#ff9914', '#ffbb33'); // -> Północny krużganek
      this._addJumpPad(-24.0, 0.08, 49.0, 20.5, 0.0, 15.0, '#ff9914', '#ffbb33');  // -> Południowy krużganek

      // 5-6: Z górnych krużganków (Y=6.5) na wysokie Wieże Obserwacyjne (Y=12.0)
      this._addJumpPad(-64.0, 6.58, -44.0, 19.8, 0.0, -17.3, '#a84dff', '#e0aaff'); // -> Wieża NW
      this._addJumpPad(64.0, 6.58, 44.0, 19.8, 0.0, 17.3, '#a84dff', '#e0aaff');    // -> Wieża SE

      // 7-8: Z narożników tuneli w ścianach (Y=0.0) na narożniki górnych krużganków (Y=6.5)
      this._addJumpPad(75.5, 0.08, -75.5, 20.5, -10.1, 10.1, '#ff9914', '#ffbb33'); // Tunel NE -> Krużganek NE
      this._addJumpPad(-75.5, 0.08, 75.5, 20.5, 10.1, -10.1, '#ff9914', '#ffbb33'); // Tunel SW -> Krużganek SW

      // 9-10: Szybkie wyrzutnie ewakuacyjne z tuneli podziemnych (Y=-5.5) na dziedziniec (Y=0.0)
      this._addJumpPad(0.0, -5.42, -38.0, 19.8, 0.0, -6.0, '#38d4ff', '#99ecff');  // Podziemia N -> Dziedziniec N
      this._addJumpPad(0.0, -5.42, 38.0, 19.8, 0.0, 6.0, '#38d4ff', '#99ecff');    // Podziemia S -> Dziedziniec S

      // Teleportery Slipgate w narożnikach tuneli ściennych NW i SE prowadzące na Wieże Obserwacyjne
      this._addTeleporter(-75.5, 0.1, -75.5, new THREE.Vector3(-64, 12.6, -64));
      this._addTeleporter(75.5, 0.1, 75.5, new THREE.Vector3(64, 12.6, 64));

      // Osłony taktyczne na dziedzińcu
      this._addBox(-20, 1.2, -52, 4.5, 2.4, 1.5, this.matMetal);
      this._addBox(20, 1.2, 52, 4.5, 2.4, 1.5, this.matMetal);
      this._addBox(-52, 1.2, 20, 1.5, 2.4, 4.5, this.matMetal);
      this._addBox(52, 1.2, -20, 1.5, 2.4, 4.5, this.matMetal);

      // Wybuchowe beczki
      const barrelCoords = [
        [-15, 0, -34], [-13.5, 0, -35],
        [15, 0, 34], [13.5, 0, 35],
        [-60, 6.5, -16], [60, 6.5, 16],
        [0, 0, -22], [0, 0, 22],
        [-10, -5.5, 0], [10, -5.5, 0],
        [0, 0, -75.5], [0, 0, 75.5]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // Znajdźki (Dziedziniec, Labirynty, Podziemia, Tunele w Ścianach, Krużganki, Wieże)
      this._addPickup('quad', 15, new THREE.Vector3(0, 1.3, 0));
      this._addPickup('health', 25, new THREE.Vector3(-24, 0.8, 0));
      this._addPickup('health', 25, new THREE.Vector3(24, 0.8, 0));
      this._addPickup('armor', 50, new THREE.Vector3(0, 7.3, -64));
      this._addPickup('armor', 50, new THREE.Vector3(0, 7.3, 64));
      this._addPickup('ammo', 25, new THREE.Vector3(-64, 7.3, 24));
      this._addPickup('ammo', 25, new THREE.Vector3(64, 7.3, -24));
      this._addPickup('ammo', 30, new THREE.Vector3(-64, 12.8, -64));
      this._addPickup('health', 50, new THREE.Vector3(64, 12.8, 64));

      // Nagrody wewnątrz niezadaszonych labiryntów na dziedzińcu
      this._addPickup('armor', 50, new THREE.Vector3(-38.0, 0.8, -32.5));
      this._addPickup('armor', 50, new THREE.Vector3(38.0, 0.8, 32.5));
      this._addPickup('health', 25, new THREE.Vector3(32.0, 0.8, -30.0));
      this._addPickup('health', 25, new THREE.Vector3(-32.0, 0.8, 30.0));

      // Skarby w tunelach podziemnych (Y = -5.5)
      this._addPickup('armor', 50, new THREE.Vector3(0, -4.7, 0));
      this._addPickup('ammo', 30, new THREE.Vector3(-43, -4.7, -43));
      this._addPickup('health', 50, new THREE.Vector3(43, -4.7, 43));

      // Skarby w tunelach w ścianach (Y = 0.0)
      this._addPickup('ammo', 25, new THREE.Vector3(-24, 0.8, -75.5));
      this._addPickup('ammo', 25, new THREE.Vector3(24, 0.8, 75.5));
      this._addPickup('health', 25, new THREE.Vector3(-75.5, 0.8, -24));
      this._addPickup('health', 25, new THREE.Vector3(75.5, 0.8, 24));
    }

    // Buduje 4 niezadaszone labirynty z kamiennych murów (wysokość 2.5 m) z metalowymi zwieńczeniami
    _buildRooflessMazes() {
      const h = 2.5;
      const addWall = (cx, cz, w, d) => {
        this._addBox(cx, h / 2, cz, w, h, d, this.matWall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, d + 0.14), this.matMetal);
        cap.position.set(cx, h + 0.08, cz);
        cap.receiveShadow = true;
        this.group.add(cap);
      };

      // 1. Labirynt Północno-Zachodni (20x17 m: X in [-48, -28], Z in [-41, -24])
      addWall(-44.0, -40.6, 8.0, 0.8);
      addWall(-32.0, -40.6, 8.0, 0.8);
      addWall(-43.0, -24.4, 10.0, 0.8);
      addWall(-31.0, -24.4, 6.0, 0.8);
      addWall(-47.6, -32.5, 0.8, 17.0);
      addWall(-28.4, -37.65, 0.8, 6.7);
      addWall(-28.4, -27.35, 0.8, 6.7);
      addWall(-41.5, -35.8, 7.0, 0.8);
      addWall(-34.5, -35.8, 0.8, 5.2);
      addWall(-42.5, -29.4, 0.8, 5.6);
      addWall(-35.5, -29.4, 7.0, 0.8);

      // 2. Labirynt Południowo-Wschodni (20x17 m: X in [28, 48], Z in [24, 41])
      addWall(44.0, 40.6, 8.0, 0.8);
      addWall(32.0, 40.6, 8.0, 0.8);
      addWall(43.0, 24.4, 10.0, 0.8);
      addWall(31.0, 24.4, 6.0, 0.8);
      addWall(47.6, 32.5, 0.8, 17.0);
      addWall(28.4, 37.65, 0.8, 6.7);
      addWall(28.4, 27.35, 0.8, 6.7);
      addWall(41.5, 35.8, 7.0, 0.8);
      addWall(34.5, 35.8, 0.8, 5.2);
      addWall(42.5, 29.4, 0.8, 5.6);
      addWall(35.5, 29.4, 7.0, 0.8);

      // 3. Labirynt Północno-Wschodni (16x16 m: X in [24, 40], Z in [-38, -22])
      addWall(29.0, -37.6, 10.0, 0.8);
      addWall(35.0, -22.4, 10.0, 0.8);
      addWall(24.4, -32.0, 0.8, 12.0);
      addWall(39.6, -28.0, 0.8, 12.0);
      addWall(31.0, -33.2, 6.8, 0.8);
      addWall(33.0, -26.8, 6.8, 0.8);
      addWall(28.4, -29.0, 0.8, 4.4);

      // 4. Labirynt Południowo-Zachodni (16x16 m: X in [-40, -24], Z in [22, 38])
      addWall(-29.0, 37.6, 10.0, 0.8);
      addWall(-35.0, 22.4, 10.0, 0.8);
      addWall(-24.4, 32.0, 0.8, 12.0);
      addWall(-39.6, 28.0, 0.8, 12.0);
      addWall(-31.0, 33.2, 6.8, 0.8);
      addWall(-33.0, 26.8, 6.8, 0.8);
      addWall(-28.4, 29.0, 0.8, 4.4);
    }

    // Buduje wewnętrzną ścianę tunelu obronnego z 3 bramami (-48, 0, +48) i 2 oknami strzelniczymi (-24, +24)
    _buildWallTunnelSide(side, fixedCoord) {
      const isHorizontal = (side === 'north' || side === 'south');
      const placeSegment = (a0, a1, y0, y1) => {
        const len = a1 - a0;
        const h = y1 - y0;
        const midA = (a0 + a1) / 2;
        const midY = (y0 + y1) / 2;
        if (isHorizontal) {
          this._addBox(midA, midY, fixedCoord, len, h, 1.0, this.matWall);
        } else {
          this._addBox(fixedCoord, midY, midA, 1.0, h, len, this.matWall);
        }
      };

      const solidSpans = [
        [-72, -51],
        [-45, -27],
        [-21, -3],
        [3, 21],
        [27, 45],
        [51, 72]
      ];
      for (const [s0, s1] of solidSpans) {
        placeSegment(s0, s1, 0, 4.8);
      }

      for (const [g0, g1] of [[-51, -45], [-3, 3], [45, 51]]) {
        placeSegment(g0, g1, 3.8, 4.8);
      }

      for (const [w0, w1] of [[-27, -21], [21, 27]]) {
        placeSegment(w0, w1, 0, 1.15);
        placeSegment(w0, w1, 3.4, 4.8);
      }
    }

    _createRuneMat(rx, ry) {
      const mapClone = this.runeTexData.map.clone();
      mapClone.wrapS = THREE.RepeatWrapping;
      mapClone.wrapT = THREE.RepeatWrapping;
      mapClone.repeat.set(rx, ry);
      mapClone.needsUpdate = true;

      const emissiveClone = this.runeTexData.emissiveMap.clone();
      emissiveClone.wrapS = THREE.RepeatWrapping;
      emissiveClone.wrapT = THREE.RepeatWrapping;
      emissiveClone.repeat.set(rx, ry);
      emissiveClone.needsUpdate = true;

      const matOpts = {
        map: mapClone,
        emissiveMap: emissiveClone,
        emissive: new THREE.Color(0xe6c2ff),
        emissiveIntensity: 1.5
      };

      if (this.runeTexData.bumpMap) {
        const bumpClone = this.runeTexData.bumpMap.clone();
        bumpClone.wrapS = THREE.RepeatWrapping;
        bumpClone.wrapT = THREE.RepeatWrapping;
        bumpClone.repeat.set(rx, ry);
        bumpClone.needsUpdate = true;
        matOpts.bumpMap = bumpClone;
        matOpts.bumpScale = 0.08;
      }

      return new THREE.MeshStandardMaterial(matOpts);
    }

    _addVisualPlate(x, y, z, w, d, mat) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
      plate.position.set(x, y, z);
      plate.receiveShadow = true;
      this.group.add(plate);
    }

    _addRunePillar(x, z) {
      const matTiled = this._createRuneMat(1, 4);

      const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.7, 2.7), this.matWall);
      base.position.set(x, 0.35, z);
      base.castShadow = true;
      base.receiveShadow = true;

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.6, 2.4), matTiled);
      shaft.position.set(x, 5.5, z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;

      const band = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.28, 2.56), this.matMetal);
      band.position.set(x, 5.5, z);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.7, 2.7), this.matWall);
      cap.position.set(x, 10.65, z);
      cap.castShadow = true;
      cap.receiveShadow = true;

      this.group.add(base, shaft, band, cap);

      this.colliders.push({
        minX: x - 1.2,
        maxX: x + 1.2,
        minY: 0,
        maxY: 11,
        minZ: z - 1.2,
        maxZ: z + 1.2,
        isRamp: false
      });
    }

    _addBox(x, y, z, w, h, d, mat) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        isRamp: false
      });
      return mesh;
    }

    // Rampa wzdłuż osi Z z pełnym klinem pod spodem
    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat) {
      const h = yHigh - yLow;
      const z0 = centerZ - length / 2;
      const z1 = centerZ + length / 2;

      const shape = new THREE.Shape();
      if (dir > 0) {
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(length / 2, h);
        shape.closePath();
      } else {
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(-length / 2, h);
        shape.closePath();
      }

      const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.matWall);
      mesh.position.set(centerX + width / 2, yLow, centerZ);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.16, hyp), mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - 0.04, centerZ);
      deck.rotation.x = dir > 0 ? -angle : angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: centerX - width / 2,
        maxX: centerX + width / 2,
        minY: yLow,
        maxY: yHigh,
        minZ: z0,
        maxZ: z1,
        isRamp: true,
        rampAxis: 'z',
        rampDir: dir
      });
    }

    // Rampa wzdłuż osi X z pełnym klinem pod spodem
    _addRampX(centerX, yLow, yHigh, centerZ, length, width, dir, mat) {
      const h = yHigh - yLow;
      const x0 = centerX - length / 2;
      const x1 = centerX + length / 2;

      const shape = new THREE.Shape();
      if (dir > 0) {
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(length / 2, h);
        shape.closePath();
      } else {
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(-length / 2, h);
        shape.closePath();
      }

      const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, this.matWall);
      mesh.position.set(centerX, yLow, centerZ - width / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(hyp, 0.16, width + 0.04), mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - 0.04, centerZ);
      deck.rotation.z = dir > 0 ? angle : -angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: x0,
        maxX: x1,
        minY: yLow,
        maxY: yHigh,
        minZ: centerZ - width / 2,
        maxZ: centerZ + width / 2,
        isRamp: true,
        rampAxis: 'x',
        rampDir: dir
      });
    }

    _addTorch(x, y, z) {
      const light = new THREE.PointLight(0xff6b24, 1.4, 26);
      light.position.set(x, y, z);
      this.group.add(light);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: 0xffaa33 })
      );
      flame.position.set(x, y, z);
      this.group.add(flame);

      this.torchLights.push({ light, flame, baseY: y, phase: Math.random() * 10 });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#ff9914', arrowHex = '#ffbb33') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);

      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.5, 0.16, 20),
        new THREE.MeshStandardMaterial({ color: 0x2a1c16, metalness: 0.7, roughness: 0.35 })
      );
      padGroup.add(base);

      const discGeo = new THREE.CircleGeometry(1.32, 20);
      discGeo.rotateX(-Math.PI / 2);
      discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.09;
      padGroup.add(disc);

      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4);
        tipGeo.rotateX(Math.PI / 2);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshBasicMaterial({ color: arrowHex }));
        tip.position.set(0, 0.22, 1.25);
        padGroup.add(tip);

        padGroup.rotation.y = Math.atan2(boostX, boostZ);
      }

      this.group.add(padGroup);
      this.jumpPads.push({ x, y, z, radius: 1.5, boostY, boostX, boostZ });
    }

    _addTeleporter(x, y, z, dest) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.22, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x3b2a22, metalness: 0.7, roughness: 0.4 })
      );
      gate.position.set(x, y + 1.6, z);
      gate.rotation.y = Math.PI / 4;
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x8a38ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      portal.position.set(x, y + 1.6, z);
      portal.rotation.y = Math.PI / 4;
      this.group.add(portal);

      const light = new THREE.PointLight(0x9d4edd, 1.6, 14);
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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.barrels.push({
        mesh,
        pos: new THREE.Vector3(x, y + 0.75, z),
        hp: 30,
        alive: true,
        respawnTimer: 0
      });
    }

    _addPickup(type, value, pos) {
      let color = 0x38d46a;
      let geo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
      if (type === 'armor') {
        color = 0x3399ff;
        geo = new THREE.OctahedronGeometry(0.55, 0);
      } else if (type === 'ammo') {
        color = 0xffbe33;
        geo = new THREE.BoxGeometry(0.85, 0.5, 0.55);
      } else if (type === 'quad') {
        color = 0x4da6ff;
        geo = new THREE.OctahedronGeometry(0.75, 1);
      }

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: type === 'quad' ? 0.9 : 0.45,
          roughness: 0.3
        })
      );
      mesh.position.copy(pos);
      this.group.add(mesh);

      this.pickups.push({
        mesh,
        type,
        value,
        pos: pos.clone(),
        active: true,
        timer: 0
      });
    }

    drawMinimap(ctx, w) {
      const half = this.mapSize / 2;
      const scale = w / this.mapSize;
      ctx.fillStyle = '#120a07';
      ctx.fillRect(0, 0, w, w);

      // Zewnętrzny pierścień murów i tuneli ściennych (160x160)
      ctx.strokeStyle = '#5c3322';
      ctx.lineWidth = Math.max(2, 7 * scale);
      ctx.strokeRect((half - 75.5) * scale, (half - 75.5) * scale, 151 * scale, 151 * scale);

      // Górne krużganki (pas 56..79)
      ctx.fillStyle = 'rgba(75, 45, 32, 0.55)';
      ctx.fillRect((half - 79) * scale, (half - 79) * scale, 158 * scale, 23 * scale);
      ctx.fillRect((half - 79) * scale, (half + 56) * scale, 158 * scale, 23 * scale);
      ctx.fillRect((half - 79) * scale, (half - 56) * scale, 23 * scale, 112 * scale);
      ctx.fillRect((half + 56) * scale, (half - 56) * scale, 23 * scale, 112 * scale);

      // 4 niezadaszone labirynty na dziedzińcu
      ctx.fillStyle = '#6e4730';
      ctx.fillRect((half - 48) * scale, (half - 41) * scale, 20 * scale, 17 * scale);
      ctx.fillRect((half + 28) * scale, (half + 24) * scale, 20 * scale, 17 * scale);
      ctx.fillRect((half + 24) * scale, (half - 38) * scale, 16 * scale, 16 * scale);
      ctx.fillRect((half - 40) * scale, (half + 22) * scale, 16 * scale, 16 * scale);

      // Sieć tuneli podziemnych (poziom Y = -5.5)
      ctx.strokeStyle = '#d96b27';
      ctx.lineWidth = Math.max(1.5, 4 * scale);
      ctx.strokeRect((half - 43) * scale, (half - 43) * scale, 86 * scale, 86 * scale);
      ctx.beginPath();
      ctx.moveTo((half - 43) * scale, half * scale);
      ctx.lineTo((half + 43) * scale, half * scale);
      ctx.moveTo(half * scale, (half - 43) * scale);
      ctx.lineTo(half * scale, (half + 43) * scale);
      ctx.stroke();

      // Centralna misa lawy (24x24)
      ctx.fillStyle = '#a82808';
      ctx.fillRect((half - 12) * scale, (half - 12) * scale, 24 * scale, 24 * scale);
    }

    update(dt, time) {
      if (this.lavaMesh) {
        this.lavaMesh.material.map.offset.x = Math.sin(time * 0.25) * 0.15;
        this.lavaMesh.material.map.offset.y = time * 0.06;
      }

      for (const t of this.torchLights) {
        t.light.intensity = 1.25 + Math.sin(time * 9 + t.phase) * 0.25;
        t.flame.rotation.y = time * 3 + t.phase;
      }

      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.2;
      }

      for (const p of this.pickups) {
        if (p.active) {
          p.mesh.rotation.y = time * 2.2;
          p.mesh.position.y = p.pos.y + Math.sin(time * 3.5 + p.pos.x) * 0.14;
        } else {
          p.timer -= dt;
          if (p.timer <= 0) {
            p.active = true;
            p.mesh.visible = true;
          }
        }
      }

      for (const b of this.barrels) {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.alive = true;
            b.hp = 30;
            b.mesh.visible = true;
          }
        }
      }
    }
  }

  Quake.MapTwierdza = MapTwierdza;
})();
