(function () {
  window.Quake = window.Quake || {};

  class MapBlokowisko {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'blokowisko';
      this.mapSize = Quake.CONFIG.MAPS.blokowisko.mapSize;
      this.voidY = Quake.CONFIG.MAPS.blokowisko.voidY;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.neonLights = [];

      // Punkty odradzania: podwórko, narożne dachy bloków oraz korytarze piwniczne
      this.spawnPoints = [
        new THREE.Vector3(-16, 0.1, -16),
        new THREE.Vector3(16, 0.1, -16),
        new THREE.Vector3(-16, 0.1, 16),
        new THREE.Vector3(16, 0.1, 16),
        new THREE.Vector3(0, 0.1, -38),
        new THREE.Vector3(0, 0.1, 38),
        new THREE.Vector3(-38, 0.1, 0),
        new THREE.Vector3(38, 0.1, 0),
        new THREE.Vector3(-58, 12.1, -58),
        new THREE.Vector3(58, 12.1, 58),
        new THREE.Vector3(-58, 12.1, 58),
        new THREE.Vector3(58, 12.1, -58),
        new THREE.Vector3(-44, -5.4, 20),
        new THREE.Vector3(44, -5.4, -20)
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

    _applyBoxUV(geo, w, h, d, mat, tileMeters = 4.0) {
      if (!mat || !mat.map) return;
      const uv = geo.attributes.uv;
      if (!uv) return;
      const rx = (mat.map.repeat && mat.map.repeat.x) ? mat.map.repeat.x : 1;
      const ry = (mat.map.repeat && mat.map.repeat.y) ? mat.map.repeat.y : 1;

      const faces = [
        [d, h], [d, h],
        [w, d], [w, d],
        [w, h], [w, h]
      ];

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

    _scaleExtrudeUV(geo, mat, tileMeters = 4.0) {
      if (!mat || !mat.map || !geo.attributes.uv) return;
      const uv = geo.attributes.uv;
      const rx = (mat.map.repeat && mat.map.repeat.x) ? mat.map.repeat.x : 1;
      const ry = (mat.map.repeat && mat.map.repeat.y) ? mat.map.repeat.y : 1;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) / (tileMeters * rx), uv.getY(i) / (tileMeters * ry));
      }
      uv.needsUpdate = true;
    }

    // Przelicza lokalne współrzędne bloku (u wzdłuż fasady, v w głąb od ±54) na światowe (x, z)
    _toWorldPt(side, u, v) {
      if (side === 'north') return [u, -54.0 - v];
      if (side === 'south') return [-u, 54.0 + v];
      if (side === 'west') return [-54.0 - v, -u];
      return [54.0 + v, u];
    }

    _toWorldRect(side, u0, u1, v0, v1) {
      const [xA, zA] = this._toWorldPt(side, u0, v0);
      const [xB, zB] = this._toWorldPt(side, u1, v1);
      return [
        Math.min(xA, xB), Math.max(xA, xB),
        Math.min(zA, zB), Math.max(zA, zB)
      ];
    }

    _addLocalBox(side, u0, u1, y0, y1, v0, v1, mat, tileMeters = 4.0, hasCollider = true) {
      const [x0, x1, z0, z1] = this._toWorldRect(side, u0, u1, v0, v1);
      const w = x1 - x0;
      const h = y1 - y0;
      const d = z1 - z0;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const cz = (z0 + z1) / 2;
      return hasCollider
        ? this._addBox(cx, cy, cz, w, h, d, mat, tileMeters)
        : this._addVisualBox(cx, cy, cz, w, h, d, mat, tileMeters);
    }

    _addLocalRampU(side, uLow, uHigh, yLow, yHigh, v0, v1, mat, openUnderneath = false) {
      const [xLow, zLow] = this._toWorldPt(side, uLow, (v0 + v1) / 2);
      const [xHigh, zHigh] = this._toWorldPt(side, uHigh, (v0 + v1) / 2);
      const width = Math.abs(v1 - v0);

      if (side === 'north' || side === 'south') {
        const dir = xHigh > xLow ? 1 : -1;
        const len = Math.abs(xHigh - xLow);
        this._addRampX((xLow + xHigh) / 2, yLow, yHigh, zLow, len, width, dir, mat, openUnderneath);
      } else {
        const dir = zHigh > zLow ? 1 : -1;
        const len = Math.abs(zHigh - zLow);
        this._addRampZ(xLow, yLow, yHigh, (zLow + zHigh) / 2, width, len, dir, mat, openUnderneath);
      }
    }

    build() {
      const prefab = this.tex.getPrefabWallTextures(1, 1);
      const concrete = this.tex.getConcreteTextures(1, 1);
      const asphalt = this.tex.getAsphaltTextures(1, 1);
      const metal = this.tex.getMetalTextures(2, 2);
      const corrMetal = this.tex.getCorrugatedMetalTextures(1, 1);
      const glassBlock = this.tex.getGlassBlockTextures(1, 1);
      const woodSlat = this.tex.getWoodSlatTexture(1, 1);
      const rune = this.tex.getRuneWallTexture();

      this.matPrefab = new THREE.MeshStandardMaterial({
        map: prefab.map, bumpMap: prefab.bumpMap, bumpScale: 0.1,
        roughnessMap: prefab.roughnessMap, metalnessMap: prefab.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matConcrete = new THREE.MeshStandardMaterial({
        map: concrete.map, bumpMap: concrete.bumpMap, bumpScale: 0.09,
        roughnessMap: concrete.roughnessMap, metalnessMap: concrete.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matAsphalt = new THREE.MeshStandardMaterial({
        map: asphalt.map, bumpMap: asphalt.bumpMap, bumpScale: 0.07,
        roughnessMap: asphalt.roughnessMap, metalnessMap: asphalt.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matRoof = new THREE.MeshStandardMaterial({
        color: 0x3b3d42, map: asphalt.map, bumpMap: asphalt.bumpMap,
        bumpScale: 0.06, roughness: 0.88, metalness: 0.08
      });
      this.matMetal = new THREE.MeshStandardMaterial({
        map: metal.map, bumpMap: metal.bumpMap, bumpScale: 0.05,
        roughnessMap: metal.roughnessMap, metalnessMap: metal.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matCorrugated = new THREE.MeshStandardMaterial({
        map: corrMetal.map, bumpMap: corrMetal.bumpMap, bumpScale: 0.08,
        roughnessMap: corrMetal.roughnessMap, metalnessMap: corrMetal.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matGlassBlock = new THREE.MeshStandardMaterial({
        map: glassBlock.map, emissiveMap: glassBlock.emissiveMap,
        emissive: new THREE.Color(0x7be0cc), emissiveIntensity: 0.85,
        bumpMap: glassBlock.bumpMap, bumpScale: 0.05, roughness: 0.35, metalness: 0.1
      });
      this.matWoodSlat = new THREE.MeshStandardMaterial({
        map: woodSlat.map, bumpMap: woodSlat.bumpMap, bumpScale: 0.07,
        roughness: 0.85, metalness: 0.05
      });
      this.matDarkWindow = new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.22, metalness: 0.55 });
      this.matWarmWindow = new THREE.MeshStandardMaterial({
        color: 0xffd28a, emissive: new THREE.Color(0xffaa44), emissiveIntensity: 0.65, roughness: 0.3
      });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.65, metalness: 0.35 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83227, roughness: 0.45, metalness: 0.45 });
      this.matPipeBlue = new THREE.MeshStandardMaterial({ color: 0x2a6fb8, roughness: 0.45, metalness: 0.45 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xd8f6ff });
      this.matSodiumBulb = new THREE.MeshBasicMaterial({ color: 0xffb85c });
      this.matSand = new THREE.MeshStandardMaterial({ color: 0xb89c6b, roughness: 0.95, metalness: 0.0 });
      this.matKioskWall = new THREE.MeshStandardMaterial({ color: 0x3b5875, roughness: 0.55, metalness: 0.35 });
      this.matRustRail = new THREE.MeshStandardMaterial({ color: 0x5c3c2e, roughness: 0.68, metalness: 0.55 });

      this.runeTexData = rune;

      // 1. PŁYTA PODWÓRKA I PODŁOGA PARTERU (158x158, Y = -1.0 .. 0.0)
      let groundRects = [[-79, 79, -79, 79]];
      const groundCutouts = [
        [-2.6, 2.6, -27.5, -20.5], // Szyb wentylacyjny piwnic Północ
        [-2.6, 2.6, 20.5, 27.5]    // Szyb wentylacyjny piwnic Południe
      ];
      for (const side of ['north', 'south', 'west', 'east']) {
        groundCutouts.push(this._toWorldRect(side, -10.0, 4.0, 18.0, 23.0));
      }
      for (const hole of groundCutouts) {
        groundRects = this._subtractRect(groundRects, hole);
      }
      for (const [x0, x1, z0, z1] of groundRects) {
        this._addBox((x0 + x1) / 2, -0.5, (z0 + z1) / 2, x1 - x0, 1.0, z1 - z0, this.matAsphalt, 5.0);
      }

      // Niskie obramowania 2 szybów wentylacyjnych na podwórku
      for (const zSign of [-1, 1]) {
        const zCenter = zSign * 24.0;
        this._addBox(-2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(0, 0.2, zCenter - zSign * 3.6, 6.1, 0.4, 0.4, this.matConcrete, 3.0);
      }

      // Zewnętrzny mur obwodowy osiedla (160x160)
      this._addBox(0, 7.0, -79.5, 160, 26, 1.0, this.matConcrete, 5.0);
      this._addBox(0, 7.0, 79.5, 160, 26, 1.0, this.matConcrete, 5.0);
      this._addBox(-79.5, 7.0, 0, 1.0, 26, 160, this.matConcrete, 5.0);
      this._addBox(79.5, 7.0, 0, 1.0, 26, 160, this.matConcrete, 5.0);

      // 2. CZTERY BLOKI Z WIELKIEJ PŁYTY (KLATKI A-D) + 1 DOSTĘPNY BALKON W KAŻDYM BLOKU
      this._buildBlock('north', 'KLATKA A');
      this._buildBlock('south', 'KLATKA B');
      this._buildBlock('west', 'KLATKA C');
      this._buildBlock('east', 'KLATKA D');
      this._buildRooftopSkybridges();

      // 3. DETALE ARCHITEKTONICZNE NA PODWÓRKU (Y = 0.0)
      this._buildFountain();
      this._buildKioskRuch();
      this._buildGarages();
      this._buildTrafoStation();
      this._buildGarbageShed();
      this._buildSandboxAndTrzepak();
      this._buildStreetlamps();

      // 4. PIWNICE I KANAŁY CIEPŁOWNICZE (POZIOM Y = -5.5)
      this._buildBasement();

      // 5. WYRZUTNIE KIERUNKOWE (8 SZT.) I TELEPORTERY W SCHRONACH (2 SZT.)
      this._addJumpPad(7.5, 0.08, -36.5, 20.0, 0.0, -13.2, '#ff9914', '#ffcc55');  // -> Balkon A
      this._addJumpPad(-7.5, 0.08, 36.5, 20.0, 0.0, 13.2, '#ff9914', '#ffcc55');   // -> Balkon B
      this._addJumpPad(-36.5, 0.08, -7.5, 20.0, -13.2, 0.0, '#ff9914', '#ffcc55'); // -> Balkon C
      this._addJumpPad(36.5, 0.08, 7.5, 20.0, 13.2, 0.0, '#ff9914', '#ffcc55');    // -> Balkon D

      this._addJumpPad(-44.0, 0.08, -44.0, 27.5, -9.3, -9.3, '#a84dff', '#e0aaff'); // -> Dach NW
      this._addJumpPad(44.0, 0.08, 44.0, 27.5, 9.3, 9.3, '#a84dff', '#e0aaff');     // -> Dach SE

      this._addJumpPad(0.0, -5.42, -23.0, 20.0, 0.0, -6.4, '#38d4ff', '#99ecff');  // Piwnica N -> Podwórko
      this._addJumpPad(0.0, -5.42, 23.0, 20.0, 0.0, 6.4, '#38d4ff', '#99ecff');    // Piwnica S -> Podwórko

      this._addTeleporter(-57.0, -5.4, 0.0, new THREE.Vector3(58.0, 12.6, -58.0)); // Schron W -> Dach NE
      this._addTeleporter(57.0, -5.4, 0.0, new THREE.Vector3(-58.0, 12.6, 58.0));  // Schron E -> Dach SW

      // 6. BECZKI WYBUCHOWE I ZNAJDŹKI
      const barrelCoords = [
        [-31.5, 0, 34.0], [28.0, 0, 26.0], [15.0, 0, -18.0], [-22.0, 0, -24.0],
        [0, 12.0, -66.0], [0, 12.0, 66.0], [-10.0, -5.5, 8.0], [10.0, -5.5, -8.0],
        [-44.0, -5.5, -24.0], [44.0, -5.5, 24.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      this._addPickup('quad', 15, new THREE.Vector3(0, 1.85, 0));
      this._addPickup('armor', 50, new THREE.Vector3(7.5, 6.3, -52.1));
      this._addPickup('armor', 50, new THREE.Vector3(-7.5, 6.3, 52.1));
      this._addPickup('ammo', 25, new THREE.Vector3(-52.1, 6.3, -7.5));
      this._addPickup('ammo', 25, new THREE.Vector3(52.1, 6.3, 7.5));
      this._addPickup('health', 25, new THREE.Vector3(-33.5, 0.8, 34.0));
      this._addPickup('ammo', 25, new THREE.Vector3(28.0, 0.8, 29.0));
      this._addPickup('health', 25, new THREE.Vector3(22.0, 3.7, -20.0));
      this._addPickup('ammo', 25, new THREE.Vector3(-28.0, 4.8, -28.0));
      this._addPickup('armor', 50, new THREE.Vector3(-58.0, 12.8, -58.0));
      this._addPickup('health', 50, new THREE.Vector3(58.0, 12.8, 58.0));
      this._addPickup('ammo', 30, new THREE.Vector3(58.0, 12.8, -58.0));
      this._addPickup('ammo', 30, new THREE.Vector3(-58.0, 12.8, 58.0));
      this._addPickup('armor', 50, new THREE.Vector3(0.0, -4.7, 0.0));
      this._addPickup('health', 50, new THREE.Vector3(-44.0, -4.7, -44.0));
      this._addPickup('health', 50, new THREE.Vector3(44.0, -4.7, 44.0));
      this._addPickup('ammo', 30, new THREE.Vector3(-44.0, -4.7, 44.0));
      this._addPickup('ammo', 30, new THREE.Vector3(44.0, -4.7, -44.0));
    }

    _buildBlock(side, labelText) {
      // Skrzydła mieszkalne po bokach klatki (u: -36..-10 i +10..+36, Y: 0..12)
      this._addLocalBox(side, -36, -10, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, 10, 36, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, -35.8, -10.2, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, 10.2, 35.8, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, -10, 10, 0, 12.0, 23, 24, this.matConcrete, 4.0);

      // Ściana frontowa klatki (wejściowe drzwi parteru u: -2.6..+2.6 + drzwi na balkon u: +5.2..+9.2)
      this._addLocalBox(side, -10, -2.6, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -2.6, 2.6, 3.6, 5.5, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 2.6, 10, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -10, 5.2, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, 5.2, 9.2, 9.0, 12.0, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 9.2, 10, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);

      // Wspornikowy daszek nad wejściem + tabliczka KLATKA A-D + pionowe pasy luksferów
      this._addLocalBox(side, -4.0, 3.0, 3.6, 4.0, -3.2, 0.0, this.matConcrete, 3.0);
      const signTex = this.tex.getStencilSignTexture(labelText, '#1e2733', '#eef4fa', '#d9862b');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this._addLocalBox(side, -2.0, 1.0, 3.62, 4.28, -3.28, -3.2, signMat, 0, false);

      this._addLocalBox(side, -6.4, -4.6, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);
      this._addLocalBox(side, 3.0, 4.4, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);

      // DOSTĘPNY BALKON (1 na każdy blok, Y = 5.5, u: 3.5..11.5, v: -3.8..0.0)
      this._addLocalBox(side, 3.5, 11.5, 5.1, 5.5, -3.8, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 11.5, 5.5, 6.55, -3.8, -3.5, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 3.8, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 11.2, 11.5, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.45, 11.55, 6.55, 6.66, -3.82, -3.48, this.matRustRail, 2.0, false);
      this._addLocalBox(side, 6.6, 7.8, 8.75, 8.95, -0.25, 0.05, this.matFluorescent, 2.0, false);

      // Dekoracyjne zamknięte balkony i okna na skrzydłach
      for (const bu of [-28, -17, 19, 30]) {
        for (const by of [4.8, 8.5]) {
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by, by + 0.35, -1.5, 0.0, this.matConcrete, 3.0, false);
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by + 0.35, by + 1.3, -1.5, -1.25, this.matPrefab, 3.0, false);
          const isLit = ((bu + by) % 3 === 0);
          this._addLocalBox(side, bu - 1.8, bu + 1.8, by + 0.6, by + 2.5, -0.08, 0.05, isLit ? this.matWarmWindow : this.matDarkWindow, 2.0, false);
        }
        this._addLocalBox(side, bu - 1.8, bu + 1.8, 1.3, 3.2, -0.08, 0.05, this.matDarkWindow, 2.0, false);
      }

      // Wnętrze klatki: spocznik 1. piętra + 3 rampy (balkon, dach, piwnica)
      this._addLocalBox(side, 4.0, 10.0, 5.0, 5.5, 1.0, 17.5, this.matConcrete, 4.0);
      this._addLocalRampU(side, -8.0, 4.0, 0.0, 5.5, 11.0, 17.0, this.matConcrete, false);
      this._addLocalRampU(side, 4.0, -10.0, 5.5, 12.0, 4.0, 10.0, this.matConcrete, true);
      this._addLocalBox(side, -10.0, 4.0, 0.0, 2.2, 17.0, 18.0, this.matConcrete, 4.0);
      this._addLocalRampU(side, -10.0, 4.0, -5.5, 0.0, 18.0, 23.0, this.matConcrete, false);

      // Strop dachu nad klatką z otworem wyjściowym nad Rampą 2
      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 0.0, 4.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 10.0, 24.0, this.matRoof, 4.5);
      this._addLocalBox(side, 4.0, 10.0, 11.5, 12.0, 4.0, 10.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 3.7, 4.0, this.matConcrete, 3.0);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 10.0, 10.3, this.matConcrete, 3.0);
      this._addLocalBox(side, 4.0, 4.3, 12.0, 13.0, 4.0, 10.0, this.matConcrete, 3.0);

      // Attyka na skraju dachu
      this._addLocalBox(side, -36.0, -14.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);
      this._addLocalBox(side, 14.0, 36.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);

      // Oświetlenie klatki
      const [lx, lz] = this._toWorldPt(side, 2.0, 8.0);
      const stairLight = new THREE.PointLight(0xbbe6ff, 1.15, 24);
      stairLight.position.set(lx, 7.8, lz);
      this.group.add(stairLight);
      this._addLocalBox(side, -1.5, 1.5, 4.75, 4.9, 5.0, 5.25, this.matFluorescent, 2.0, false);
      this._addLocalBox(side, 5.5, 8.5, 11.2, 11.35, 11.0, 11.25, this.matFluorescent, 2.0, false);
    }

    _buildRooftopSkybridges() {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addBox(sx * 58, 11.65, sz * 58, 12.0, 0.7, 12.0, this.matRoof, 4.5);
          this._addBox(sx * 44, 11.65, sz * 58, 16.0, 0.7, 5.2, this.matConcrete, 4.0);
          this._addBox(sx * 58, 11.65, sz * 44, 5.2, 0.7, 16.0, this.matConcrete, 4.0);
          this._addBox(sx * 44, 12.45, sz * 60.4, 16.0, 0.9, 0.35, this.matConcrete, 4.0);
          this._addBox(sx * 60.4, 12.45, sz * 44, 0.35, 0.9, 16.0, this.matConcrete, 4.0);
        }
      }
    }

    _buildFountain() {
      this._addBox(0, 0.175, 0, 14.0, 0.35, 14.0, this.matConcrete, 4.0);
      this._addBox(0, 0.525, 0, 10.0, 0.35, 10.0, this.matConcrete, 4.0);
      this._addBox(0, 0.875, 0, 4.0, 0.35, 4.0, this.matConcrete, 3.0);
      this._addVisualPlate(0, 1.07, 0, 2.8, 2.8, this._createRuneMat(1, 1));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addBox(sx * 5.8, 1.35, sz * 5.8, 1.1, 2.0, 1.1, this.matConcrete, 3.0);
        }
      }
    }

    _buildKioskRuch() {
      this._addBox(22, 1.45, -20, 7.5, 2.9, 4.6, this.matKioskWall, 3.5);
      this._addBox(22, 3.02, -20, 8.3, 0.26, 5.4, this.matConcrete, 3.5);
      this._addVisualBox(22, 1.75, -17.64, 5.4, 1.3, 0.12, this.matWarmWindow, 2.0);
      this._addVisualBox(22, 1.05, -17.42, 5.6, 0.16, 0.45, this.matMetal, 2.0);

      const ruchTex = this.tex.getStencilSignTexture('RUCH', '#0e2238', '#44e5ff', '#ff9914');
      const ruchMat = new THREE.MeshBasicMaterial({ map: ruchTex });
      this._addVisualBox(22, 3.52, -17.35, 3.4, 0.78, 0.18, ruchMat, 0);
      this._addVisualBox(22, 3.52, -22.65, 3.4, 0.78, 0.18, ruchMat, 0);
      this._addBox(26.4, 0.55, -20.0, 1.2, 1.1, 1.4, this.matMetal, 2.0);
    }

    _buildGarages() {
      this._addBox(-32.0, 1.4, 28.0, 6.5, 2.8, 5.8, this.matCorrugated, 3.2);
      this._addBox(-32.0, 1.4, 40.0, 6.5, 2.8, 5.8, this.matCorrugated, 3.2);
      // Środkowy boks otwarty w stronę placu (+X)
      this._addBox(-35.0, 1.4, 34.0, 0.5, 2.8, 6.0, this.matCorrugated, 3.2);
      this._addBox(-32.0, 2.68, 34.0, 6.5, 0.24, 6.0, this.matCorrugated, 3.2);
      this._addBox(-28.75, 1.35, 31.3, 1.6, 2.7, 0.16, this.matCorrugated, 2.5);
      this._addBox(-28.75, 1.35, 36.7, 1.6, 2.7, 0.16, this.matCorrugated, 2.5);
    }

    _buildTrafoStation() {
      this._addBox(-28, 2.0, -28, 6.4, 4.0, 6.4, this.matConcrete, 3.5);
      this._addBox(-28, 4.12, -28, 6.8, 0.24, 6.8, this.matRoof, 3.5);
      this._addVisualBox(-24.75, 1.45, -28.0, 0.12, 2.5, 1.8, this.matMetal, 2.0);
      this._addVisualBox(-28.0, 2.9, -24.75, 2.4, 0.9, 0.12, this.matMetal, 2.0);

      const warnTex = this.tex.getStencilSignTexture('WYSOKIE NAPIĘCIE', '#e6b800', '#141414', '#141414');
      const warnMat = new THREE.MeshBasicMaterial({ map: warnTex });
      this._addVisualBox(-24.72, 2.1, -28.0, 0.08, 0.65, 1.5, warnMat, 0);
      this._addVisualBox(-28.0, 1.8, -24.72, 1.5, 0.65, 0.08, warnMat, 0);
    }

    _buildGarbageShed() {
      this._addBox(28.0, 2.55, 26.0, 8.2, 0.22, 6.6, this.matCorrugated, 3.5);
      this._addBox(24.1, 1.25, 26.0, 0.4, 2.5, 6.2, this.matConcrete, 3.0);
      this._addBox(31.9, 1.25, 26.0, 0.4, 2.5, 6.2, this.matConcrete, 3.0);
      this._addBox(25.6, 0.65, 25.0, 1.6, 1.3, 1.2, this.matMetal, 2.0);
      this._addBox(30.4, 0.65, 27.2, 1.6, 1.3, 1.2, this.matMetal, 2.0);
    }

    _buildSandboxAndTrzepak() {
      this._addVisualBox(24.0, 0.12, 4.0, 6.1, 0.24, 6.1, this.matSand, 3.0);
      this._addBox(24.0, 0.21, 0.85, 6.5, 0.42, 0.35, this.matConcrete, 3.0);
      this._addBox(24.0, 0.21, 7.15, 6.5, 0.42, 0.35, this.matConcrete, 3.0);
      this._addBox(20.85, 0.21, 4.0, 0.35, 0.42, 6.0, this.matConcrete, 3.0);
      this._addBox(27.15, 0.21, 4.0, 0.35, 0.42, 6.0, this.matConcrete, 3.0);

      const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.35, 8);
      for (const dz of [-2.2, 2.2]) {
        const post = new THREE.Mesh(postGeo, this.matRustRail);
        post.position.set(-24.0, 1.175, -4.0 + dz);
        this.group.add(post);
      }
      const barGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.4, 8);
      barGeo.rotateX(Math.PI / 2);
      const topBar = new THREE.Mesh(barGeo, this.matRustRail);
      topBar.position.set(-24.0, 2.32, -4.0);
      const midBar = new THREE.Mesh(barGeo, this.matRustRail);
      midBar.position.set(-24.0, 1.45, -4.0);
      this.group.add(topBar, midBar);
    }

    _buildStreetlamps() {
      const lamps = [
        { x: -17, z: -17, withLight: true }, { x: 17, z: -17, withLight: true },
        { x: -17, z: 17, withLight: true },  { x: 17, z: 17, withLight: true },
        { x: -42, z: -20, withLight: false }, { x: 42, z: 20, withLight: false },
        { x: 20, z: -42, withLight: false },  { x: -20, z: 42, withLight: false }
      ];
      const poleGeo = new THREE.CylinderGeometry(0.11, 0.18, 7.4, 8);
      const armGeo = new THREE.BoxGeometry(1.4, 0.12, 0.14);
      const hoodGeo = new THREE.BoxGeometry(0.65, 0.18, 0.36);
      const bulbGeo = new THREE.BoxGeometry(0.52, 0.08, 0.26);

      for (const l of lamps) {
        const pole = new THREE.Mesh(poleGeo, this.matConcrete);
        pole.position.set(l.x, 3.7, l.z);
        pole.castShadow = true;
        this.group.add(pole);

        const dirX = l.x > 0 ? -1 : 1;
        const arm = new THREE.Mesh(armGeo, this.matMetal);
        arm.position.set(l.x + dirX * 0.65, 7.35, l.z);
        const hood = new THREE.Mesh(hoodGeo, this.matMetal);
        hood.position.set(l.x + dirX * 1.25, 7.38, l.z);
        const bulb = new THREE.Mesh(bulbGeo, this.matSodiumBulb);
        bulb.position.set(l.x + dirX * 1.25, 7.26, l.z);
        this.group.add(arm, hood, bulb);

        if (l.withLight) {
          const light = new THREE.PointLight(0xff9c38, 1.35, 34);
          light.position.set(l.x + dirX * 1.25, 6.8, l.z);
          this.group.add(light);
          this.neonLights.push({ light, baseIntensity: 1.35, phase: Math.random() * 10 });
        }
      }
    }

    _buildBasement() {
      this._addBox(0, -5.9, 0, 156, 0.8, 156, this.matConcrete, 5.0);

      let ugSolid = [[-77.5, 77.5, -77.5, 77.5]];
      const ugCorridors = [
        [-15.0, 15.0, -15.0, 15.0],
        [-4.2, 4.2, -47.0, 47.0],
        [-60.0, 60.0, -4.2, 4.2],
        [-47.0, 47.0, -47.0, -41.0],
        [-47.0, 47.0, 41.0, 47.0],
        [-47.0, -41.0, -47.0, 47.0],
        [41.0, 47.0, -47.0, 47.0]
      ];
      for (const side of ['north', 'south', 'west', 'east']) {
        ugCorridors.push(this._toWorldRect(side, -10.2, 4.2, 17.8, 23.2));
        ugCorridors.push(this._toWorldRect(side, -15.5, -9.8, -10.0, 23.2));
      }
      for (const corr of ugCorridors) {
        ugSolid = this._subtractRect(ugSolid, corr);
      }
      for (const [x0, x1, z0, z1] of ugSolid) {
        this._addBox((x0 + x1) / 2, -3.25, (z0 + z1) / 2, x1 - x0, 4.5, z1 - z0, this.matConcrete, 4.0);
      }

      // Bojlery w centralnym węźle ciepłowniczym
      const boilerGeo = new THREE.CylinderGeometry(2.0, 2.0, 7.2, 16);
      boilerGeo.rotateX(Math.PI / 2);
      const ringGeo = new THREE.CylinderGeometry(2.08, 2.08, 0.35, 16);
      ringGeo.rotateX(Math.PI / 2);
      for (const bx of [-7.5, 7.5]) {
        const boiler = new THREE.Mesh(boilerGeo, this.matPipeIso);
        boiler.position.set(bx, -3.4, 0);
        const r1 = new THREE.Mesh(ringGeo, this.matPipeRed); r1.position.set(bx, -3.4, -2.0);
        const r2 = new THREE.Mesh(ringGeo, this.matPipeBlue); r2.position.set(bx, -3.4, 2.0);
        this.group.add(boiler, r1, r2);
        this.colliders.push({
          minX: bx - 2.05, maxX: bx + 2.05, minY: -5.5, maxY: -1.35, minZ: -3.65, maxZ: 3.65, isRamp: false
        });
      }

      // Rury ciepłownicze pod sufitem
      this._addCeilingPipePair(0, -1.55, 0, 90, 'z');
      this._addCeilingPipePair(0, -1.55, 0, 110, 'x');

      // Komórki lokatorskie z drewnianych listew
      const lockers = [
        [-41.4, -24, 0.35, 5.5], [-41.4, 24, 0.35, 5.5],
        [41.4, -24, 0.35, 5.5],  [41.4, 24, 0.35, 5.5],
        [-24, -41.4, 5.5, 0.35], [24, -41.4, 5.5, 0.35],
        [-24, 41.4, 5.5, 0.35],  [24, 41.4, 5.5, 0.35]
      ];
      for (const [lx, lz, lw, ld] of lockers) {
        this._addBox(lx, -3.85, lz, lw, 3.3, ld, this.matWoodSlat, 2.5);
      }

      // Kraty rewizyjne oraz tabliczki SCHRON i WĘZEŁ C.O.
      for (const [gx, gz] of [[0, -10], [0, 10], [-24, 0], [24, 0], [-44, 0], [44, 0]]) {
        this._addVisualBox(gx, -5.47, gz, 2.2, 0.05, 2.2, this.matMetal, 1.5);
      }
      const shelterMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('SCHRON', '#2b323b', '#ffcc33', '#ffcc33')
      });
      this._addVisualBox(-59.8, -2.1, 0, 0.14, 0.75, 2.6, shelterMat, 0);
      this._addVisualBox(59.8, -2.1, 0, 0.14, 0.75, 2.6, shelterMat, 0);

      const coMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WĘZEŁ C.O.', '#252b33', '#ff6b38', '#ff6b38')
      });
      this._addVisualBox(0, -2.0, -14.9, 2.8, 0.72, 0.12, coMat, 0);
      this._addVisualBox(0, -2.0, 14.9, 2.8, 0.72, 0.12, coMat, 0);

      // Podłużne świetlówki pod sufitem + 4 światła PointLight
      const tubes = [
        [0, -1.18, 0, 3.2, 0.25], [0, -1.18, -32, 0.25, 3.0], [0, -1.18, 32, 0.25, 3.0],
        [-32, -1.18, 0, 3.0, 0.25], [32, -1.18, 0, 3.0, 0.25], [-44, -1.18, -44, 2.4, 0.25],
        [44, -1.18, 44, 2.4, 0.25], [-44, -1.18, 44, 2.4, 0.25], [44, -1.18, -44, 2.4, 0.25]
      ];
      for (const [tx, ty, tz, tw, td] of tubes) {
        this._addVisualBox(tx, ty, tz, tw, 0.1, td, this.matFluorescent, 2.0);
      }
      for (const [lx, lz] of [[0, 0], [-44, -30], [44, 30], [30, -44]]) {
        const ugLight = new THREE.PointLight(0xa8dcff, 1.1, 34);
        ugLight.position.set(lx, -1.8, lz);
        this.group.add(ugLight);
      }
    }

    _addCeilingPipePair(cx, cy, cz, length, axis) {
      const geo = new THREE.CylinderGeometry(0.24, 0.24, length, 8);
      if (axis === 'z') geo.rotateX(Math.PI / 2);
      else geo.rotateZ(Math.PI / 2);

      const p1 = new THREE.Mesh(geo, this.matPipeIso);
      const p2 = new THREE.Mesh(geo, this.matPipeIso);
      if (axis === 'z') { p1.position.set(cx - 0.55, cy, cz); p2.position.set(cx + 0.55, cy, cz); }
      else { p1.position.set(cx, cy, cz - 0.55); p2.position.set(cx, cy, cz + 0.55); }
      this.group.add(p1, p2);

      const bandGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.6, 8);
      if (axis === 'z') bandGeo.rotateX(Math.PI / 2);
      else bandGeo.rotateZ(Math.PI / 2);

      for (let d = -length / 2 + 10; d <= length / 2 - 10; d += 14) {
        const b1 = new THREE.Mesh(bandGeo, this.matPipeRed);
        const b2 = new THREE.Mesh(bandGeo, this.matPipeBlue);
        if (axis === 'z') { b1.position.set(cx - 0.55, cy, cz + d); b2.position.set(cx + 0.55, cy, cz + d); }
        else { b1.position.set(cx + d, cy, cz - 0.55); b2.position.set(cx + d, cy, cz + 0.55); }
        this.group.add(b1, b2);
      }
    }

    _createRuneMat(rx, ry) {
      const mapClone = this.runeTexData.map.clone();
      mapClone.wrapS = THREE.RepeatWrapping; mapClone.wrapT = THREE.RepeatWrapping;
      mapClone.repeat.set(rx, ry); mapClone.needsUpdate = true;

      const emissiveClone = this.runeTexData.emissiveMap.clone();
      emissiveClone.wrapS = THREE.RepeatWrapping; emissiveClone.wrapT = THREE.RepeatWrapping;
      emissiveClone.repeat.set(rx, ry); emissiveClone.needsUpdate = true;

      return new THREE.MeshStandardMaterial({
        map: mapClone, emissiveMap: emissiveClone,
        emissive: new THREE.Color(0xc77dff), emissiveIntensity: 1.45
      });
    }

    _addVisualPlate(x, y, z, w, d, mat) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
      plate.position.set(x, y, z);
      plate.receiveShadow = true;
      this.group.add(plate);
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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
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
        const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        geo.rotateY(-Math.PI / 2);
        this._scaleExtrudeUV(geo, this.matConcrete, 4.0);
        const mesh = new THREE.Mesh(geo, this.matConcrete);
        mesh.position.set(centerX + width / 2, yLow, centerZ);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.group.add(mesh);
      }

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.36 : 0.16;
      const deckGeo = new THREE.BoxGeometry(width + 0.04, deckH, hyp);
      this._applyBoxUV(deckGeo, width + 0.04, deckH, hyp, mat, 4.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.04), centerZ);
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

    _addRampX(centerX, yLow, yHigh, centerZ, length, width, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        this._scaleExtrudeUV(geo, this.matConcrete, 4.0);
        const mesh = new THREE.Mesh(geo, this.matConcrete);
        mesh.position.set(centerX, yLow, centerZ - width / 2);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.group.add(mesh);
      }

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.36 : 0.16;
      const deckGeo = new THREE.BoxGeometry(hyp, deckH, width + 0.04);
      this._applyBoxUV(deckGeo, hyp, deckH, width + 0.04, mat, 4.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.04), centerZ);
      deck.rotation.z = dir > 0 ? angle : -angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: centerX - length / 2, maxX: centerX + length / 2,
        minY: yLow, maxY: yHigh,
        minZ: centerZ - width / 2, maxZ: centerZ + width / 2,
        isRamp: true, openUnderneath, rampAxis: 'x', rampDir: dir
      });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#ff9914', arrowHex = '#ffcc55') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);
      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.58, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0x2b313a, metalness: 0.65, roughness: 0.45 })
      );
      padGroup.add(base);

      const discGeo = new THREE.CircleGeometry(1.32, 20);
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
        new THREE.MeshStandardMaterial({ color: 0x333c47, metalness: 0.78, roughness: 0.35 })
      );
      gate.position.set(x, y + 1.6, z);
      gate.rotation.y = Math.PI / 2;
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x9b4dff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      portal.position.set(x, y + 1.6, z);
      portal.rotation.y = Math.PI / 2;
      this.group.add(portal);

      const light = new THREE.PointLight(0x9b4dff, 1.5, 14);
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

    _addPickup(type, value, pos) {
      let color = 0x38d46a;
      let geo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
      if (type === 'armor') { color = 0x3399ff; geo = new THREE.OctahedronGeometry(0.55, 0); }
      else if (type === 'ammo') { color = 0xffbe33; geo = new THREE.BoxGeometry(0.85, 0.5, 0.55); }
      else if (type === 'quad') { color = 0xb55cff; geo = new THREE.OctahedronGeometry(0.78, 1); }

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color, emissive: color, emissiveIntensity: type === 'quad' ? 1.0 : 0.5, roughness: 0.3
        })
      );
      mesh.position.copy(pos);
      this.group.add(mesh);
      this.pickups.push({ mesh, type, value, pos: pos.clone(), active: true, timer: 0 });
    }

    drawMinimap(ctx, w) {
      const half = this.mapSize / 2;
      const scale = w / this.mapSize;
      ctx.fillStyle = '#181c22';
      ctx.fillRect(0, 0, w, w);

      // 4 bloki na obwodzie
      ctx.fillStyle = '#4c545e';
      ctx.fillRect((half - 36) * scale, (half - 78) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 36) * scale, (half + 54) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 78) * scale, (half - 36) * scale, 24 * scale, 72 * scale);
      ctx.fillRect((half + 54) * scale, (half - 36) * scale, 24 * scale, 72 * scale);

      // Łączniki dachowe w narożnikach
      ctx.fillStyle = '#39404a';
      ctx.fillRect((half - 64) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half - 64) * scale, (half + 52) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half + 52) * scale, 12 * scale, 12 * scale);

      // 4 dostępne balkony
      ctx.fillStyle = '#ffaa38';
      ctx.fillRect((half + 3.5) * scale, (half - 54) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 11.5) * scale, (half + 50.2) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 54) * scale, (half - 11.5) * scale, 3.8 * scale, 8 * scale);
      ctx.fillRect((half + 50.2) * scale, (half + 3.5) * scale, 3.8 * scale, 8 * scale);

      // Piwnice C.O.
      ctx.strokeStyle = 'rgba(85, 175, 235, 0.55)';
      ctx.lineWidth = Math.max(1.5, 4 * scale);
      ctx.strokeRect((half - 44) * scale, (half - 44) * scale, 88 * scale, 88 * scale);
      ctx.beginPath();
      ctx.moveTo((half - 56) * scale, half * scale); ctx.lineTo((half + 56) * scale, half * scale);
      ctx.moveTo(half * scale, (half - 44) * scale); ctx.lineTo(half * scale, (half + 44) * scale);
      ctx.stroke();

      // Kiosk, Blaszaki, Trafo, Wiata, Fontanna
      ctx.fillStyle = '#2d6c9e';
      ctx.fillRect((half + 18.2) * scale, (half - 22.3) * scale, 7.5 * scale, 4.6 * scale);
      ctx.fillStyle = '#6c727a';
      ctx.fillRect((half - 35.2) * scale, (half + 25.0) * scale, 6.5 * scale, 18.0 * scale);
      ctx.fillRect((half - 31.2) * scale, (half - 31.2) * scale, 6.4 * scale, 6.4 * scale);
      ctx.fillRect((half + 23.9) * scale, (half + 22.7) * scale, 8.2 * scale, 6.6 * scale);
      ctx.fillStyle = '#7b828c';
      ctx.fillRect((half - 7) * scale, (half - 7) * scale, 14 * scale, 14 * scale);
    }

    update(dt, time) {
      for (const n of this.neonLights) {
        n.light.intensity = n.baseIntensity + Math.sin(time * 5.5 + n.phase) * 0.08;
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
          if (p.timer <= 0) { p.active = true; p.mesh.visible = true; }
        }
      }
      for (const b of this.barrels) {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) { b.alive = true; b.hp = 30; b.mesh.visible = true; }
        }
      }
    }
  }

  Quake.MapBlokowisko = MapBlokowisko;
})();