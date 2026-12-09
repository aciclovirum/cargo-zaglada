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

      // Zasoby współdzielone dla aut, kontenerów i worków na śmieci
      this.matCarTire = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.92, metalness: 0.05 });
      this.matCarHubcap = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.35, metalness: 0.75 });
      this.matCarGlass = new THREE.MeshStandardMaterial({ color: 0x15202b, roughness: 0.16, metalness: 0.68 });
      this.matCarBumper = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.65, metalness: 0.35 });
      this.matCarHeadlight = new THREE.MeshStandardMaterial({
        color: 0xfff0c2, emissive: new THREE.Color(0x554822), emissiveIntensity: 0.35, roughness: 0.25
      });
      this.matCarTaillight = new THREE.MeshStandardMaterial({
        color: 0xc2221a, emissive: new THREE.Color(0x5a0d08), emissiveIntensity: 0.45, roughness: 0.3
      });
      this.geoTrashBag = new THREE.DodecahedronGeometry(0.28, 1);
      this.geoBagKnot = new THREE.ConeGeometry(0.09, 0.14, 6);
      this.trashBagMats = [
        new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.28, metalness: 0.14 }),
        new THREE.MeshStandardMaterial({ color: 0x1c344f, roughness: 0.30, metalness: 0.12 }),
        new THREE.MeshStandardMaterial({ color: 0x1e3b27, roughness: 0.32, metalness: 0.10 }),
        new THREE.MeshStandardMaterial({ color: 0x878980, roughness: 0.42, metalness: 0.06 }),
        new THREE.MeshStandardMaterial({ color: 0xb08a24, roughness: 0.35, metalness: 0.10 })
      ];
      this.matCardboard = new THREE.MeshStandardMaterial({ color: 0x856442, roughness: 0.92, metalness: 0.02 });

      this.runeTexData = rune;

      // 1. PŁYTA PODWÓRKA I PODŁOGA PARTERU (158x158, Y = -1.0 .. 0.0)
      let groundRects = [[-79, 79, -79, 79]];
      const groundCutouts = [
        [-2.6, 2.6, -27.5, -20.5],
        [-2.6, 2.6, 20.5, 27.5]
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

      for (const zSign of [-1, 1]) {
        const zCenter = zSign * 24.0;
        this._addBox(-2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(0, 0.2, zCenter - zSign * 3.6, 6.1, 0.4, 0.4, this.matConcrete, 3.0);
      }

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
      this._buildParkedCars();
      this._buildDumpsterZones();
      this._buildStreetlamps();

      // 4. PIWNICE I KANAŁY CIEPŁOWNICZE (POZIOM Y = -5.5)
      this._buildBasement();

      // 5. WYRZUTNIE KIERUNKOWE (8 SZT.) I TELEPORTERY W SCHRONACH (2 SZT.)
      this._addJumpPad(7.5, 0.08, -36.5, 20.0, 0.0, -13.2, '#ff9914', '#ffcc55');
      this._addJumpPad(-7.5, 0.08, 36.5, 20.0, 0.0, 13.2, '#ff9914', '#ffcc55');
      this._addJumpPad(-36.5, 0.08, -7.5, 20.0, -13.2, 0.0, '#ff9914', '#ffcc55');
      this._addJumpPad(36.5, 0.08, 7.5, 20.0, 13.2, 0.0, '#ff9914', '#ffcc55');

      this._addJumpPad(-44.0, 0.08, -44.0, 27.5, -9.3, -9.3, '#a84dff', '#e0aaff');
      this._addJumpPad(44.0, 0.08, 44.0, 27.5, 9.3, 9.3, '#a84dff', '#e0aaff');

      this._addJumpPad(0.0, -5.42, -23.0, 20.0, 0.0, -6.4, '#38d4ff', '#99ecff');
      this._addJumpPad(0.0, -5.42, 23.0, 20.0, 0.0, 6.4, '#38d4ff', '#99ecff');

      this._addTeleporter(-57.0, -5.4, 0.0, new THREE.Vector3(58.0, 12.6, -58.0));
      this._addTeleporter(57.0, -5.4, 0.0, new THREE.Vector3(-58.0, 12.6, 58.0));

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
      this._addLocalBox(side, -36, -10, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, 10, 36, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, -35.8, -10.2, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, 10.2, 35.8, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, -10, 10, 0, 12.0, 23, 24, this.matConcrete, 4.0);

      this._addLocalBox(side, -10, -2.6, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -2.6, 2.6, 3.6, 5.5, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 2.6, 10, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -10, 5.2, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, 5.2, 9.2, 9.0, 12.0, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 9.2, 10, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);

      this._addLocalBox(side, -4.0, 3.0, 3.6, 4.0, -3.2, 0.0, this.matConcrete, 3.0);
      const signTex = this.tex.getStencilSignTexture(labelText, '#1e2733', '#eef4fa', '#d9862b');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this._addLocalBox(side, -2.0, 1.0, 3.62, 4.28, -3.28, -3.2, signMat, 0, false);

      this._addLocalBox(side, -6.4, -4.6, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);
      this._addLocalBox(side, 3.0, 4.4, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);

      // DOSTĘPNY BALKON (1 na każdy blok, Y = 5.5)
      this._addLocalBox(side, 3.5, 11.5, 5.1, 5.5, -3.8, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 11.5, 5.5, 6.55, -3.8, -3.5, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 3.8, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 11.2, 11.5, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.45, 11.55, 6.55, 6.66, -3.82, -3.48, this.matRustRail, 2.0, false);
      this._addLocalBox(side, 6.6, 7.8, 8.75, 8.95, -0.25, 0.05, this.matFluorescent, 2.0, false);

      for (const bu of [-28, -17, 19, 30]) {
        for (const by of [4.8, 8.5]) {
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by, by + 0.35, -1.5, 0.0, this.matConcrete, 3.0, false);
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by + 0.35, by + 1.3, -1.5, -1.25, this.matPrefab, 3.0, false);
          const isLit = ((bu + by) % 3 === 0);
          this._addLocalBox(side, bu - 1.8, bu + 1.8, by + 0.6, by + 2.5, -0.08, 0.05, isLit ? this.matWarmWindow : this.matDarkWindow, 2.0, false);
        }
        this._addLocalBox(side, bu - 1.8, bu + 1.8, 1.3, 3.2, -0.08, 0.05, this.matDarkWindow, 2.0, false);
      }

      this._addLocalBox(side, 4.0, 10.0, 5.0, 5.5, 1.0, 17.5, this.matConcrete, 4.0);
      this._addLocalRampU(side, -8.0, 4.0, 0.0, 5.5, 11.0, 17.0, this.matConcrete, false);
      this._addLocalRampU(side, 4.0, -10.0, 5.5, 12.0, 4.0, 10.0, this.matConcrete, true);
      this._addLocalBox(side, -10.0, 4.0, 0.0, 2.2, 17.0, 18.0, this.matConcrete, 4.0);
      this._addLocalRampU(side, -10.0, 4.0, -5.5, 0.0, 18.0, 23.0, this.matConcrete, false);

      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 0.0, 4.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 10.0, 24.0, this.matRoof, 4.5);
      this._addLocalBox(side, 4.0, 10.0, 11.5, 12.0, 4.0, 10.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 3.7, 4.0, this.matConcrete, 3.0);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 10.0, 10.3, this.matConcrete, 3.0);
      this._addLocalBox(side, 4.0, 4.3, 12.0, 13.0, 4.0, 10.0, this.matConcrete, 3.0);

      this._addLocalBox(side, -36.0, -14.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);
      this._addLocalBox(side, 14.0, 36.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);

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
      // Kontenery z otwartymi klapami i workami również wewnątrz wiaty śmietnikowej
      this._addDumpster(25.7, 25.0, Math.PI / 2 + 0.08, 0x3b6e47, 1.25);
      this._addDumpster(30.3, 27.1, -Math.PI / 2 - 0.12, 0x4b545e, 1.65);
      this._addTrashBag(25.9, 26.2, 0.95, 0, 0.5);
      this._addTrashBag(26.5, 24.4, 0.85, 2, 1.2);
      this._addTrashBag(29.7, 27.5, 0.90, 1, 2.1);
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

    // =========================================================
    // NIECHLUJNIE ZAPARKOWANE SAMOCHODY PRL / LAT 90. (7 SZT.)
    // =========================================================
    _buildParkedCars() {
      const carSpecs = [
        [-14.5, -43.0,  0.26, 0xc49a35, 'sedan',   0.04], // Żółty Fiat 125p krzywo pod Blokiem A
        [ 33.0, -10.5, -1.28, 0xa13329, 'maluch',  0.00], // Czerwony Maluch w poprzek przy piaskownicy
        [-19.5,  31.0,  0.42, 0x4b7496, 'polonez', 0.00], // Niebieski Polonez niechlujnie przed garażami
        [ 12.5,  43.5, -0.34, 0xc7be9e, 'maluch', -0.04], // Kremowy Maluch krzywo pod Blokiem B
        [-43.5, -30.5,  1.32, 0x5c7350, 'sedan',   0.00], // Oliwkowa Łada po skosie między Blokiem C a Trafo
        [ 42.5, -20.5,  1.88, 0x7a343b, 'polonez', 0.03], // Bordowy Polonez przy kiosku RUCH
        [ -9.5,  18.5, -0.58, 0xb8862e, 'maluch',  0.00]  // Musztardowy Maluch porzucony krzywo na placu
      ];
      for (const [cx, cz, rotY, colorHex, style, tiltZ] of carSpecs) {
        this._addParkedCar(cx, cz, rotY, colorHex, style, tiltZ);
      }
    }

    _addParkedCar(x, z, rotY, colorHex, style = 'sedan', tiltZ = 0) {
      const car = new THREE.Group();
      car.position.set(x, 0, z);
      car.rotation.y = rotY;
      car.rotation.z = tiltZ;

      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.35 });

      let W = 1.66, L = 4.20, bodyH = 0.64, cabL = 1.95, cabH = 0.56, cabZ = -0.15;
      if (style === 'maluch') {
        W = 1.44; L = 3.05; bodyH = 0.56; cabL = 1.55; cabH = 0.54; cabZ = -0.18;
      } else if (style === 'polonez') {
        W = 1.70; L = 4.30; bodyH = 0.62; cabL = 2.15; cabH = 0.54; cabZ = -0.25;
      }

      const baseY = 0.32;

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, L), bodyMat);
      chassis.position.set(0, baseY + bodyH / 2, 0);
      chassis.castShadow = true; chassis.receiveShadow = true;
      car.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, cabH, cabL), bodyMat);
      cabin.position.set(0, baseY + bodyH + cabH / 2 - 0.02, cabZ);
      cabin.castShadow = true; cabin.receiveShadow = true;
      car.add(cabin);

      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, cabH * 0.68, cabL - 0.24), this.matCarGlass);
      sideGlass.position.set(0, baseY + bodyH + cabH * 0.52, cabZ);
      const frontRearGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.30, cabH * 0.68, cabL + 0.03), this.matCarGlass);
      frontRearGlass.position.set(0, baseY + bodyH + cabH * 0.52, cabZ);
      car.add(sideGlass, frontRearGlass);

      if (style === 'polonez') {
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.14, 1.05), this.matCarGlass);
        hatch.position.set(0, baseY + bodyH + 0.24, cabZ - cabL / 2 - 0.35);
        hatch.rotation.x = -0.48;
        car.add(hatch);

        const rackBarGeo = new THREE.BoxGeometry(W - 0.24, 0.04, 0.06);
        for (const rz of [-0.55, 0.35]) {
          const rb = new THREE.Mesh(rackBarGeo, this.matCarBumper);
          rb.position.set(0, baseY + bodyH + cabH + 0.05, cabZ + rz);
          car.add(rb);
        }
      }

      const bumperGeo = new THREE.BoxGeometry(W + 0.08, 0.15, 0.16);
      const bumperF = new THREE.Mesh(bumperGeo, this.matCarBumper);
      bumperF.position.set(0, baseY + 0.10, L / 2 + 0.04);
      const bumperR = new THREE.Mesh(bumperGeo, this.matCarBumper);
      bumperR.position.set(0, baseY + 0.10, -L / 2 - 0.04);
      car.add(bumperF, bumperR);

      const lightGeo = new THREE.BoxGeometry(0.28, 0.16, 0.05);
      for (const sx of [-1, 1]) {
        const hl = new THREE.Mesh(lightGeo, this.matCarHeadlight);
        hl.position.set(sx * (W * 0.34), baseY + bodyH * 0.58, L / 2 + 0.01);
        const tl = new THREE.Mesh(lightGeo, this.matCarTaillight);
        tl.position.set(sx * (W * 0.34), baseY + bodyH * 0.56, -L / 2 - 0.01);
        car.add(hl, tl);
      }

      const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10);
      hubGeo.rotateZ(Math.PI / 2);
      const wheelX = W / 2 - 0.03;
      const wheelZ = L * 0.31;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const tire = new THREE.Mesh(wheelGeo, this.matCarTire);
          tire.position.set(sx * wheelX, 0.32, sz * wheelZ);
          const hub = new THREE.Mesh(hubGeo, this.matCarHubcap);
          hub.position.set(sx * wheelX, 0.32, sz * wheelZ);
          car.add(tire, hub);
        }
      }

      this.group.add(car);

      const cosA = Math.abs(Math.cos(rotY));
      const sinA = Math.abs(Math.sin(rotY));
      const halfX = (cosA * W + sinA * L) * 0.44;
      const halfZ = (sinA * W + cosA * L) * 0.44;
      this.colliders.push({
        minX: x - halfX, maxX: x + halfX,
        minY: 0, maxY: baseY + bodyH + cabH * 0.85,
        minZ: z - halfZ, maxZ: z + halfZ,
        isRamp: false
      });
    }

    // =========================================================
    // 2 MIEJSCA Z KONTENERAMI NA ŚMIECI, OTWARTYMI KLAPAMI I WORKAMI POD SPODEM
    // =========================================================
    _buildDumpsterZones() {
      // MIEJSCE 1: Północny-Wschód przy Bloku A/D (X=35, Z=-39)
      this._addVisualBox(35.0, 0.04, -39.0, 8.6, 0.08, 4.4, this.matConcrete, 3.0);
      this._addDumpster(32.2, -39.6,  0.08, 0x356940, 1.35);
      this._addDumpster(35.0, -39.7, -0.06, 0x2c5c8a, 2.05);
      this._addDumpster(37.7, -39.4, -0.18, 0x5d646b, 1.15);

      const bagsZone1 = [
        [31.8, -39.0, 0.88, 0], [32.6, -38.9, 0.82, 2], [34.5, -39.0, 0.92, 1],
        [35.4, -39.1, 0.80, 0], [37.2, -38.8, 0.86, 4], [38.1, -38.7, 0.78, 3],
        [33.5, -38.4, 1.05, 0], [33.8, -37.9, 0.85, 3], [36.3, -38.2, 1.00, 1],
        [36.7, -37.7, 0.78, 4], [31.0, -38.5, 0.95, 2], [38.7, -38.3, 0.92, 0]
      ];
      bagsZone1.forEach(([bx, bz, sc, mi], idx) => this._addTrashBag(bx, bz, sc, mi, idx * 1.1));

      // MIEJSCE 2: Zachód między Blokiem C a garażami (X=-44.5, Z=17)
      this._addVisualBox(-44.5, 0.04, 17.0, 4.4, 0.08, 8.6, this.matConcrete, 3.0);
      this._addDumpster(-45.1, 14.2, Math.PI / 2 - 0.10, 0x4c545c, 1.85);
      this._addDumpster(-45.2, 17.0, Math.PI / 2 + 0.07, 0x356940, 1.25);
      this._addDumpster(-44.9, 19.7, Math.PI / 2 + 0.22, 0xb88f24, 2.10);

      const bagsZone2 = [
        [-44.5, 13.9, 0.86, 0], [-44.4, 14.7, 0.80, 3], [-44.5, 16.6, 0.90, 2],
        [-44.6, 17.4, 0.84, 0], [-44.3, 19.3, 0.88, 4], [-44.2, 20.1, 0.78, 1],
        [-43.8, 15.5, 1.04, 0], [-43.3, 15.9, 0.86, 4], [-43.6, 18.4, 0.98, 2],
        [-43.2, 18.8, 0.82, 0], [-43.9, 13.1, 0.92, 1], [-43.7, 20.7, 0.96, 3]
      ];
      bagsZone2.forEach(([bx, bz, sc, mi], idx) => this._addTrashBag(bx, bz, sc, mi, idx * 0.9));
    }

    _addDumpster(x, z, rotY, colorHex, lidOpenAngle = 1.4) {
      const bin = new THREE.Group();
      bin.position.set(x, 0, z);
      bin.rotation.y = rotY;

      const W = 1.85, D = 1.15, H = 1.06, baseY = 0.16, t = 0.08;
      const binMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.42 });
      const lidMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.55, metalness: 0.35 });

      const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const w = new THREE.Mesh(wheelGeo, this.matCarTire);
          w.position.set(sx * (W / 2 - 0.18), 0.08, sz * (D / 2 - 0.16));
          bin.add(w);
        }
      }

      const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, t, D), binMat);
      bottom.position.set(0, baseY + t / 2, 0);
      const wallF = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), binMat);
      wallF.position.set(0, baseY + H / 2, D / 2 - t / 2);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), binMat);
      wallB.position.set(0, baseY + H / 2, -D / 2 + t / 2);
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(t, H, D - t * 2), binMat);
      wallL.position.set(-W / 2 + t / 2, baseY + H / 2, 0);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(t, H, D - t * 2), binMat);
      wallR.position.set(W / 2 - t / 2, baseY + H / 2, 0);
      for (const part of [bottom, wallF, wallB, wallL, wallR]) {
        part.castShadow = true; part.receiveShadow = true;
        bin.add(part);
      }

      const rimF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, 0.08), lidMat);
      rimF.position.set(0, baseY + H, D / 2);
      const rimB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, 0.08), lidMat);
      rimB.position.set(0, baseY + H, -D / 2);
      const handleGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6);
      handleGeo.rotateZ(Math.PI / 2);
      const hL = new THREE.Mesh(handleGeo, this.matMetal); hL.position.set(-W / 2 - 0.08, baseY + H * 0.72, 0);
      const hR = new THREE.Mesh(handleGeo, this.matMetal); hR.position.set(W / 2 + 0.08, baseY + H * 0.72, 0);
      bin.add(rimF, rimB, hL, hR);

      // Sterta śmieci i kartonów wewnątrz otwartego kontenera
      const insideOffsets = [
        [-0.45, 0.94, 0.08, 0], [0.05, 1.02, -0.05, 1],
        [0.48, 0.92, 0.10, 2], [-0.15, 0.88, 0.22, 3], [0.30, 0.98, -0.18, 4]
      ];
      for (const [ix, iy, iz, mi] of insideOffsets) {
        const clump = new THREE.Mesh(this.geoTrashBag, this.trashBagMats[mi % this.trashBagMats.length]);
        clump.position.set(ix, iy, iz);
        clump.scale.set(1.1, 0.82, 1.05);
        clump.rotation.set(ix * 2, iz * 3, iy);
        bin.add(clump);
      }
      const boxScrap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.36), this.matCardboard);
      boxScrap.position.set(-0.35, 1.06, -0.16);
      boxScrap.rotation.set(0.35, 0.5, -0.25);
      bin.add(boxScrap);

      // Otwarta klapa na zawiasach
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, baseY + H + 0.02, -D / 2);
      lidPivot.rotation.x = -lidOpenAngle;

      const lidSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, D + 0.06), lidMat);
      lidSlab.position.set(0, 0.035, D / 2);
      lidSlab.castShadow = true;
      const lidLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.36, 0.06, 0.08), this.matMetal);
      lidLip.position.set(0, 0.04, D + 0.05);
      lidPivot.add(lidSlab, lidLip);
      bin.add(lidPivot);

      this.group.add(bin);

      const cosA = Math.abs(Math.cos(rotY));
      const sinA = Math.abs(Math.sin(rotY));
      const halfX = (cosA * W + sinA * D) * 0.48;
      const halfZ = (sinA * W + cosA * D) * 0.48;
      this.colliders.push({
        minX: x - halfX, maxX: x + halfX,
        minY: 0, maxY: baseY + H + 0.06,
        minZ: z - halfZ, maxZ: z + halfZ,
        isRamp: false
      });
    }

    _addTrashBag(x, z, scale = 1.0, matIdx = 0, rotY = 0) {
      const mat = this.trashBagMats[matIdx % this.trashBagMats.length];
      const bagGroup = new THREE.Group();
      bagGroup.position.set(x, 0, z);
      bagGroup.rotation.y = rotY;

      const body = new THREE.Mesh(this.geoTrashBag, mat);
      body.scale.set(1.12 * scale, 0.78 * scale, 0.96 * scale);
      body.position.y = 0.20 * scale;
      body.castShadow = true; body.receiveShadow = true;

      const knot = new THREE.Mesh(this.geoBagKnot, mat);
      knot.position.set(0.02 * scale, 0.44 * scale, 0);
      knot.rotation.z = 0.22;
      knot.scale.setScalar(scale);

      bagGroup.add(body, knot);
      this.group.add(bagGroup);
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

      this._addCeilingPipePair(0, -1.55, 0, 90, 'z');
      this._addCeilingPipePair(0, -1.55, 0, 110, 'x');

      const lockers = [
        [-41.4, -24, 0.35, 5.5], [-41.4, 24, 0.35, 5.5],
        [41.4, -24, 0.35, 5.5],  [41.4, 24, 0.35, 5.5],
        [-24, -41.4, 5.5, 0.35], [24, -41.4, 5.5, 0.35],
        [-24, 41.4, 5.5, 0.35],  [24, 41.4, 5.5, 0.35]
      ];
      for (const [lx, lz, lw, ld] of lockers) {
        this._addBox(lx, -3.85, lz, lw, 3.3, ld, this.matWoodSlat, 2.5);
      }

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

      ctx.fillStyle = '#4c545e';
      ctx.fillRect((half - 36) * scale, (half - 78) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 36) * scale, (half + 54) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 78) * scale, (half - 36) * scale, 24 * scale, 72 * scale);
      ctx.fillRect((half + 54) * scale, (half - 36) * scale, 24 * scale, 72 * scale);

      ctx.fillStyle = '#39404a';
      ctx.fillRect((half - 64) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half - 64) * scale, (half + 52) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half + 52) * scale, 12 * scale, 12 * scale);

      ctx.fillStyle = '#ffaa38';
      ctx.fillRect((half + 3.5) * scale, (half - 54) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 11.5) * scale, (half + 50.2) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 54) * scale, (half - 11.5) * scale, 3.8 * scale, 8 * scale);
      ctx.fillRect((half + 50.2) * scale, (half + 3.5) * scale, 3.8 * scale, 8 * scale);

      ctx.strokeStyle = 'rgba(85, 175, 235, 0.55)';
      ctx.lineWidth = Math.max(1.5, 4 * scale);
      ctx.strokeRect((half - 44) * scale, (half - 44) * scale, 88 * scale, 88 * scale);
      ctx.beginPath();
      ctx.moveTo((half - 56) * scale, half * scale); ctx.lineTo((half + 56) * scale, half * scale);
      ctx.moveTo(half * scale, (half - 44) * scale); ctx.lineTo(half * scale, (half + 44) * scale);
      ctx.stroke();

      ctx.fillStyle = '#2d6c9e';
      ctx.fillRect((half + 18.2) * scale, (half - 22.3) * scale, 7.5 * scale, 4.6 * scale);
      ctx.fillStyle = '#6c727a';
      ctx.fillRect((half - 35.2) * scale, (half + 25.0) * scale, 6.5 * scale, 18.0 * scale);
      ctx.fillRect((half - 31.2) * scale, (half - 31.2) * scale, 6.4 * scale, 6.4 * scale);
      ctx.fillRect((half + 23.9) * scale, (half + 22.7) * scale, 8.2 * scale, 6.6 * scale);
      ctx.fillStyle = '#7b828c';
      ctx.fillRect((half - 7) * scale, (half - 7) * scale, 14 * scale, 14 * scale);

      // 2 wyspy kontenerów na śmieci
      ctx.fillStyle = '#3c804c';
      ctx.fillRect((half + 30.7) * scale, (half - 41.2) * scale, 8.6 * scale, 4.4 * scale);
      ctx.fillRect((half - 46.7) * scale, (half + 12.7) * scale, 4.4 * scale, 8.6 * scale);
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