(function () {
  window.Quake = window.Quake || {};

  class MapKosmos {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'kosmos';
      this.mapSize = Quake.CONFIG.MAPS.kosmos.mapSize;
      this.voidY = Quake.CONFIG.MAPS.kosmos.voidY;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.beacons = [];

      // Punkty odradzania na głównych oraz zewnętrznych platformach
      this.spawnPoints = [
        new THREE.Vector3(-9, 0.2, -9),
        new THREE.Vector3(9, 0.2, -9),
        new THREE.Vector3(-9, 0.2, 9),
        new THREE.Vector3(9, 0.2, 9),
        new THREE.Vector3(0, 4.7, -44),
        new THREE.Vector3(0, 4.7, 44),
        new THREE.Vector3(-31, 2.7, 0),
        new THREE.Vector3(31, 2.7, 0),
        new THREE.Vector3(-48, 5.7, -48),
        new THREE.Vector3(48, 5.7, 48),
        new THREE.Vector3(-62, 7.2, 0),
        new THREE.Vector3(62, 7.2, 0)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    build() {
      const deck2 = this.tex.getSpaceDeckTextures(2, 2);
      const deck4 = this.tex.getSpaceDeckTextures(4, 4);
      const metal = this.tex.getMetalTextures(2, 2);
      const rune = this.tex.getRuneWallTexture();

      this.matDeckMain = new THREE.MeshStandardMaterial({
        map: deck4.map,
        bumpMap: deck4.bumpMap,
        bumpScale: 0.06,
        roughnessMap: deck4.roughnessMap,
        metalnessMap: deck4.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });

      this.matDeckWing = new THREE.MeshStandardMaterial({
        map: deck2.map,
        bumpMap: deck2.bumpMap,
        bumpScale: 0.06,
        roughnessMap: deck2.roughnessMap,
        metalnessMap: deck2.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });

      this.matTrim = new THREE.MeshStandardMaterial({
        map: metal.map,
        bumpMap: metal.bumpMap,
        bumpScale: 0.06,
        roughnessMap: metal.roughnessMap,
        metalnessMap: metal.metalnessMap,
        roughness: 1.0,
        metalness: 1.0
      });

      this.matNeonCyan = new THREE.MeshBasicMaterial({ color: 0x38d4ff });
      this.matNeonPurple = new THREE.MeshBasicMaterial({ color: 0xa84dff });
      this.matNeonGold = new THREE.MeshBasicMaterial({ color: 0xffb838 });

      this.runeTexData = rune;

      // =========================================================
      // 1. GŁÓWNA PLATFORMA CENTRALNA (26 x 26 m, Y = 0, X/Z: -13..+13)
      // =========================================================
      this._addPlatform(0, -0.6, 0, 26, 1.2, 26, this.matDeckMain, this.matNeonCyan);
      this._addBox(0, 0.2, 0, 6.4, 0.4, 6.4, this.matTrim);
      this._addVisualPlate(0, 0.42, 0, 3.0, 3.0, this._createRuneMat(1, 1));

      // Daszek nad centralnym rdzeniem (prześwit 4.4 m — chroni przed ostrzałem z góry)
      this._addCanopy(0, 0.0, 0, 8.2, 8.2, 4.4, this.matDeckMain, this.matNeonCyan);

      // Słupy narożne na głównej platformie (osłona przed snajperami z Bastionów)
      this._addPillar(-10.8, 0.0, -10.8, 1.15, 4.4, this.matNeonCyan);
      this._addPillar(10.8, 0.0, -10.8, 1.15, 4.4, this.matNeonCyan);
      this._addPillar(-10.8, 0.0, 10.8, 1.15, 4.4, this.matNeonCyan);
      this._addPillar(10.8, 0.0, 10.8, 1.15, 4.4, this.matNeonCyan);

      // Bariery taktyczne na głównej platformie (wokół wyjść na kładki i wyrzutnie)
      this._addBarrier(-5.4, 0.0, -10.4, 3.4, 1.85, 0.85, this.matNeonCyan);
      this._addBarrier(5.4, 0.0, -10.4, 3.4, 1.85, 0.85, this.matNeonCyan);
      this._addBarrier(-5.4, 0.0, 10.4, 3.4, 1.85, 0.85, this.matNeonCyan);
      this._addBarrier(5.4, 0.0, 10.4, 3.4, 1.85, 0.85, this.matNeonCyan);

      this._addBarrier(-8.4, 0.0, -4.4, 0.85, 1.65, 2.8, this.matNeonPurple);
      this._addBarrier(-8.4, 0.0, 4.4, 0.85, 1.65, 2.8, this.matNeonPurple);
      this._addBarrier(8.4, 0.0, -4.4, 0.85, 1.65, 2.8, this.matNeonPurple);
      this._addBarrier(8.4, 0.0, 4.4, 0.85, 1.65, 2.8, this.matNeonPurple);

      // =========================================================
      // 2. KŁADKI, BARIERKI MOSTOWE I PLATFORMY PÓŁNOC / POŁUDNIE
      // =========================================================
      // Kładka Północna: Z = -13 do -27 (Y = 0.0)
      this._addPlatform(0, -0.25, -20, 4.2, 0.5, 14, this.matTrim, this.matNeonCyan);
      // Boczne osłony balistyczne na kładce północnej
      this._addBarrier(-1.75, 0.0, -17.5, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(1.75, 0.0, -17.5, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(-1.75, 0.0, -23.0, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(1.75, 0.0, -23.0, 0.35, 1.25, 3.4, this.matNeonCyan);

      // Rampa Północna: Z = -27 (Y = 0.0) -> Z = -36 (Y = 4.5)
      this._addRampZ(0, 0, 4.5, -31.5, 4.2, 9.0, -1, this.matTrim);

      // Platforma Północna: Z = -36 do -52 (środek Z = -44, szerokość 22, wysokość Y = 4.5)
      this._addPlatform(0, 4.0, -44, 22, 1.0, 16, this.matDeckWing, this.matNeonPurple);
      this._addCanopy(0, 4.5, -45.5, 11.4, 7.6, 4.1, this.matDeckWing, this.matNeonPurple);
      this._addBarrier(-5.6, 4.5, -36.6, 4.4, 1.45, 0.75, this.matNeonPurple);
      this._addBarrier(5.6, 4.5, -36.6, 4.4, 1.45, 0.75, this.matNeonPurple);
      this._addBarrier(-3.6, 4.5, -48.5, 0.75, 2.0, 3.2, this.matNeonCyan);
      this._addBarrier(3.6, 4.5, -48.5, 0.75, 2.0, 3.2, this.matNeonCyan);

      // Kładka Południowa: Z = +13 do +27 (Y = 0.0)
      this._addPlatform(0, -0.25, 20, 4.2, 0.5, 14, this.matTrim, this.matNeonCyan);
      this._addBarrier(-1.75, 0.0, 17.5, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(1.75, 0.0, 17.5, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(-1.75, 0.0, 23.0, 0.35, 1.25, 3.4, this.matNeonCyan);
      this._addBarrier(1.75, 0.0, 23.0, 0.35, 1.25, 3.4, this.matNeonCyan);

      // Rampa Południowa: Z = +27 (Y = 0.0) -> Z = +36 (Y = 4.5)
      this._addRampZ(0, 0, 4.5, 31.5, 4.2, 9.0, 1, this.matTrim);

      // Platforma Południowa: Z = +36 do +52 (środek Z = +44, szerokość 22, wysokość Y = 4.5)
      this._addPlatform(0, 4.0, 44, 22, 1.0, 16, this.matDeckWing, this.matNeonPurple);
      this._addCanopy(0, 4.5, 45.5, 11.4, 7.6, 4.1, this.matDeckWing, this.matNeonPurple);
      this._addBarrier(-5.6, 4.5, 36.6, 4.4, 1.45, 0.75, this.matNeonPurple);
      this._addBarrier(5.6, 4.5, 36.6, 4.4, 1.45, 0.75, this.matNeonPurple);
      this._addBarrier(-3.6, 4.5, 48.5, 0.75, 2.0, 3.2, this.matNeonCyan);
      this._addBarrier(3.6, 4.5, 48.5, 0.75, 2.0, 3.2, this.matNeonCyan);

      // =========================================================
      // 3. PLATFORMY SKRZYDŁOWE WSCHÓD I ZACHÓD (X = ±31, Y = 2.5)
      // =========================================================
      this._addPlatform(-31, 2.0, 0, 16, 1.0, 22, this.matDeckWing, this.matNeonCyan);
      this._addCanopy(-31, 2.5, 0, 7.4, 12.6, 4.9, this.matDeckWing, this.matNeonCyan);
      this._addBarrier(-23.6, 2.5, -6.4, 0.75, 1.75, 4.4, this.matNeonCyan);
      this._addBarrier(-23.6, 2.5, 6.4, 0.75, 1.75, 4.4, this.matNeonCyan);
      this._addBarrier(-38.4, 2.5, -6.4, 0.75, 1.75, 4.4, this.matNeonPurple);
      this._addBarrier(-38.4, 2.5, 6.4, 0.75, 1.75, 4.4, this.matNeonPurple);

      this._addPlatform(31, 2.0, 0, 16, 1.0, 22, this.matDeckWing, this.matNeonCyan);
      this._addCanopy(31, 2.5, 0, 7.4, 12.6, 4.9, this.matDeckWing, this.matNeonCyan);
      this._addBarrier(23.6, 2.5, -6.4, 0.75, 1.75, 4.4, this.matNeonCyan);
      this._addBarrier(23.6, 2.5, 6.4, 0.75, 1.75, 4.4, this.matNeonCyan);
      this._addBarrier(38.4, 2.5, -6.4, 0.75, 1.75, 4.4, this.matNeonPurple);
      this._addBarrier(38.4, 2.5, 6.4, 0.75, 1.75, 4.4, this.matNeonPurple);

      // =========================================================
      // 4. PLATFORMY ZEWNĘTRZNE (BASTIONY I DALEKIE STACJE)
      // =========================================================
      // 4 Narożne Bastiony Orbitalne (Y = 5.5, w punktach ±48, ±48)
      this._addPlatform(-48, 5.0, -48, 14, 1.0, 14, this.matDeckWing, this.matNeonGold);
      this._addPillar(-52.5, 5.5, -52.5, 1.2, 4.4, this.matNeonGold);
      this._addBarrier(-41.6, 5.5, -44.2, 0.75, 1.7, 3.8, this.matNeonGold);
      this._addBarrier(-44.2, 5.5, -41.6, 3.8, 1.7, 0.75, this.matNeonGold);

      this._addPlatform(48, 5.0, -48, 14, 1.0, 14, this.matDeckWing, this.matNeonGold);
      this._addPillar(52.5, 5.5, -52.5, 1.2, 4.4, this.matNeonGold);
      this._addBarrier(41.6, 5.5, -44.2, 0.75, 1.7, 3.8, this.matNeonGold);
      this._addBarrier(44.2, 5.5, -41.6, 3.8, 1.7, 0.75, this.matNeonGold);

      this._addPlatform(-48, 5.0, 48, 14, 1.0, 14, this.matDeckWing, this.matNeonGold);
      this._addPillar(-52.5, 5.5, 52.5, 1.2, 4.4, this.matNeonGold);
      this._addBarrier(-41.6, 5.5, 44.2, 0.75, 1.7, 3.8, this.matNeonGold);
      this._addBarrier(-44.2, 5.5, 41.6, 3.8, 1.7, 0.75, this.matNeonGold);

      this._addPlatform(48, 5.0, 48, 14, 1.0, 14, this.matDeckWing, this.matNeonGold);
      this._addPillar(52.5, 5.5, 52.5, 1.2, 4.4, this.matNeonGold);
      this._addBarrier(41.6, 5.5, 44.2, 0.75, 1.7, 3.8, this.matNeonGold);
      this._addBarrier(44.2, 5.5, 41.6, 3.8, 1.7, 0.75, this.matNeonGold);

      // 2 Dalekie Stacje Przekaźnikowe (Zachód X = -62, Wschód X = +62, Y = 7.0)
      this._addPlatform(-62, 6.5, 0, 14, 1.0, 18, this.matDeckMain, this.matNeonPurple);
      this._addCanopy(-63.2, 7.0, 0, 7.6, 10.4, 4.2, this.matDeckMain, this.matNeonPurple);
      this._addBarrier(-59.6, 7.0, -5.6, 0.85, 1.9, 4.2, this.matNeonCyan);
      this._addBarrier(-59.6, 7.0, 5.6, 0.85, 1.9, 4.2, this.matNeonCyan);

      this._addPlatform(62, 6.5, 0, 14, 1.0, 18, this.matDeckMain, this.matNeonPurple);
      this._addCanopy(63.2, 7.0, 0, 7.6, 10.4, 4.2, this.matDeckMain, this.matNeonPurple);
      this._addBarrier(59.6, 7.0, -5.6, 0.85, 1.9, 4.2, this.matNeonCyan);
      this._addBarrier(59.6, 7.0, 5.6, 0.85, 1.9, 4.2, this.matNeonCyan);

      // =========================================================
      // 5. WYSOKA WYSPA QUAD DAMAGE (Y = 9.5, Z = -18.5)
      // =========================================================
      this._addPlatform(0, 9.0, -18.5, 8.5, 1.0, 8.5, this.matDeckMain, this.matNeonPurple);
      this._addVisualPlate(0, 9.52, -18.5, 3.8, 3.8, this._createRuneMat(1, 1));
      this._addPillar(-3.2, 9.5, -15.3, 0.85, 3.6, this.matNeonPurple);
      this._addPillar(3.2, 9.5, -15.3, 0.85, 3.6, this.matNeonPurple);

      // =========================================================
      // 6. SKOCZNIE ORBITALNE (WEWNĄTRZ PLATFORM, STRZAŁKA = KIERUNEK LOTU)
      // =========================================================
      // Centrum -> Wyspa Quad Damage
      this._addJumpPad(0, 0.08, -6.5, 25.4, 0, -8.3, '#a84dff', '#e0aaff');

      // Centrum <-> Skrzydła Zachód / Wschód
      this._addJumpPad(-10.5, 0.08, 0, 17.8, -16.9, 0, '#38d4ff', '#99ecff');
      this._addJumpPad(10.5, 0.08, 0, 17.8, 16.9, 0, '#38d4ff', '#99ecff');
      this._addJumpPad(-25.2, 2.58, 0, 13.5, 15.6, 0, '#38d4ff', '#99ecff');
      this._addJumpPad(25.2, 2.58, 0, 13.5, -15.6, 0, '#38d4ff', '#99ecff');

      // Skrzydła Zachód / Wschód <-> Dalekie Stacje Przekaźnikowe (±62)
      this._addJumpPad(-36.8, 2.58, 0, 21.8, -17.6, 0, '#a84dff', '#e0aaff');
      this._addJumpPad(36.8, 2.58, 0, 21.8, 17.6, 0, '#a84dff', '#e0aaff');
      this._addJumpPad(-57.2, 7.08, 0, 13.5, 20.1, 0, '#38d4ff', '#99ecff');
      this._addJumpPad(57.2, 7.08, 0, 13.5, -20.1, 0, '#38d4ff', '#99ecff');

      // Platformy Północ / Południe <-> 4 Narożne Bastiony Orbitalne (±48, ±48)
      this._addJumpPad(-8.8, 4.58, -44, 22.8, -23.8, -2.4, '#ffb838', '#ffe49e');
      this._addJumpPad(8.8, 4.58, -44, 22.8, 23.8, -2.4, '#ffb838', '#ffe49e');
      this._addJumpPad(-8.8, 4.58, 44, 22.8, -23.8, 2.4, '#ffb838', '#ffe49e');
      this._addJumpPad(8.8, 4.58, 44, 22.8, 23.8, 2.4, '#ffb838', '#ffe49e');

      this._addJumpPad(-43.2, 5.58, -48, 19.0, 25.6, 2.6, '#38d4ff', '#99ecff');
      this._addJumpPad(43.2, 5.58, -48, 19.0, -25.6, 2.6, '#38d4ff', '#99ecff');
      this._addJumpPad(-43.2, 5.58, 48, 19.0, 25.6, -2.6, '#38d4ff', '#99ecff');
      this._addJumpPad(43.2, 5.58, 48, 19.0, -25.6, -2.6, '#38d4ff', '#99ecff');

      // =========================================================
      // 7. TELEPORTERY SLIPGATE
      // =========================================================
      this._addTeleporter(0, 4.5, -49.5, new THREE.Vector3(0, 5.2, 41.0));
      this._addTeleporter(0, 4.5, 49.5, new THREE.Vector3(0, 5.2, -41.0));
      this._addTeleporter(-66.5, 7.0, 0, new THREE.Vector3(60.0, 7.6, 0));
      this._addTeleporter(66.5, 7.0, 0, new THREE.Vector3(-60.0, 7.6, 0));

      // =========================================================
      // 8. BOJE NAWIGACYJNE, BECZKI TNT I ZNAJDŹKI
      // =========================================================
      const beaconCoords = [
        [-13, 1.5, -13, 0x38d4ff], [13, 1.5, -13, 0x38d4ff],
        [-13, 1.5, 13, 0x38d4ff],  [13, 1.5, 13, 0x38d4ff],
        [0, 10.8, -18.5, 0xa84dff],
        [-48, 7.0, -48, 0xffb838], [48, 7.0, -48, 0xffb838],
        [-48, 7.0, 48, 0xffb838],  [48, 7.0, 48, 0xffb838]
      ];
      beaconCoords.forEach(([bx, by, bz, col]) => this._addBeacon(bx, by, bz, col));

      const barrelCoords = [
        [-4.8, 0, -4.8], [4.8, 0, 4.8],
        [-30, 2.5, -7.5], [30, 2.5, 7.5],
        [0, 4.5, -40], [0, 4.5, 40],
        [-48, 5.5, -44], [48, 5.5, 44]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // Znajdźki
      this._addPickup('quad', 15, new THREE.Vector3(0, 10.6, -18.5));
      this._addPickup('health', 25, new THREE.Vector3(-5.0, 0.8, 5.0));
      this._addPickup('health', 25, new THREE.Vector3(5.0, 0.8, -5.0));
      this._addPickup('armor', 50, new THREE.Vector3(-33, 3.3, 0));
      this._addPickup('armor', 50, new THREE.Vector3(33, 3.3, 0));
      this._addPickup('ammo', 25, new THREE.Vector3(-6, 5.3, -46));
      this._addPickup('ammo', 25, new THREE.Vector3(6, 5.3, 46));
      this._addPickup('armor', 50, new THREE.Vector3(-48, 6.3, -51));
      this._addPickup('armor', 50, new THREE.Vector3(48, 6.3, 51));
      this._addPickup('health', 50, new THREE.Vector3(-48, 6.3, 51));
      this._addPickup('health', 50, new THREE.Vector3(48, 6.3, -51));
      this._addPickup('ammo', 30, new THREE.Vector3(-62, 7.8, 5.5));
      this._addPickup('ammo', 30, new THREE.Vector3(62, 7.8, -5.5));
    }

    // Słup orbitalny z cokołem, głowicą i świecącym pierścieniem energetycznym
    _addPillar(x, baseY, z, size, height, trimMat) {
      this._addBox(x, baseY + height / 2, z, size, height, size, this.matTrim);

      const capW = size + 0.28;
      const baseCap = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.35, capW), this.matDeckMain);
      baseCap.position.set(x, baseY + 0.175, z);
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(capW, 0.35, capW), this.matDeckMain);
      topCap.position.set(x, baseY + height - 0.175, z);

      const ring = new THREE.Mesh(new THREE.BoxGeometry(size + 0.1, 0.18, size + 0.1), trimMat);
      ring.position.set(x, baseY + height * 0.55, z);

      this.group.add(baseCap, topCap, ring);
    }

    // Bariera taktyczna z fundamentem i neonową listwą ostrzegawczą
    _addBarrier(x, baseY, z, w, h, d, trimMat) {
      this._addBox(x, baseY + h / 2, z, w, h, d, this.matTrim);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.12, d + 0.06), trimMat);
      stripe.position.set(x, baseY + h - 0.18, z);
      this.group.add(stripe);
    }

    // Zadaszenie / daszek orbitalny na 4 narożnych słupach wsporczych
    _addCanopy(x, baseY, z, w, d, clearanceY, roofMat, trimMat) {
      const roofH = 0.38;
      const roofCenterY = baseY + clearanceY + roofH / 2;

      this._addBox(x, roofCenterY, z, w, roofH, d, roofMat);

      const borderT = 0.16;
      const topY = roofCenterY + roofH / 2 + 0.02;
      const bN = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, borderT), trimMat);
      bN.position.set(x, topY, z - d / 2 + borderT / 2);
      const bS = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, borderT), trimMat);
      bS.position.set(x, topY, z + d / 2 - borderT / 2);
      const bW = new THREE.Mesh(new THREE.BoxGeometry(borderT, 0.05, d), trimMat);
      bW.position.set(x - w / 2 + borderT / 2, topY, z);
      const bE = new THREE.Mesh(new THREE.BoxGeometry(borderT, 0.05, d), trimMat);
      bE.position.set(x + w / 2 - borderT / 2, topY, z);
      this.group.add(bN, bS, bW, bE);

      const postSize = 0.72;
      const offX = w / 2 - postSize / 2 - 0.12;
      const offZ = d / 2 - postSize / 2 - 0.12;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addPillar(x + sx * offX, baseY, z + sz * offZ, postSize, clearanceY, trimMat);
        }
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

      return new THREE.MeshStandardMaterial({
        map: mapClone,
        emissiveMap: emissiveClone,
        emissive: new THREE.Color(0x99ccff),
        emissiveIntensity: 1.6
      });
    }

    _addPlatform(x, y, z, w, h, d, mat, trimMat) {
      this._addBox(x, y, z, w, h, d, mat);

      const topY = y + h / 2 + 0.02;
      const borderT = 0.16;
      const bNorth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, borderT), trimMat);
      bNorth.position.set(x, topY, z - d / 2 + borderT / 2);
      const bSouth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, borderT), trimMat);
      bSouth.position.set(x, topY, z + d / 2 - borderT / 2);
      const bWest = new THREE.Mesh(new THREE.BoxGeometry(borderT, 0.05, d), trimMat);
      bWest.position.set(x - w / 2 + borderT / 2, topY, z);
      const bEast = new THREE.Mesh(new THREE.BoxGeometry(borderT, 0.05, d), trimMat);
      bEast.position.set(x + w / 2 - borderT / 2, topY, z);

      this.group.add(bNorth, bSouth, bWest, bEast);
    }

    _addVisualPlate(x, y, z, w, d, mat) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
      plate.position.set(x, y, z);
      plate.receiveShadow = true;
      this.group.add(plate);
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

    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat) {
      const h = yHigh - yLow;
      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, hyp), mat);
      mesh.position.set(centerX, (yLow + yHigh) / 2 - 0.12, centerZ);
      mesh.rotation.x = dir > 0 ? -angle : angle;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: centerX - width / 2,
        maxX: centerX + width / 2,
        minY: yLow,
        maxY: yHigh,
        minZ: centerZ - length / 2,
        maxZ: centerZ + length / 2,
        isRamp: true,
        rampAxis: 'z',
        rampDir: dir
      });
    }

    _addBeacon(x, y, z, colorHex) {
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      crystal.position.set(x, y, z);
      this.group.add(crystal);

      const light = new THREE.PointLight(colorHex, 1.1, 18);
      light.position.set(x, y, z);
      this.group.add(light);

      this.beacons.push({ crystal, baseY: y, phase: Math.random() * 10 });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#38d4ff', arrowHex = '#99ecff') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);

      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.5, 0.16, 20),
        new THREE.MeshStandardMaterial({ color: 0x1a2233, metalness: 0.7, roughness: 0.35 })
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
        new THREE.MeshStandardMaterial({ color: 0x222c42, metalness: 0.8, roughness: 0.3 })
      );
      gate.position.set(x, y + 1.6, z);
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x38d4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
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
        color = 0xa84dff;
        geo = new THREE.OctahedronGeometry(0.78, 1);
      }

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: type === 'quad' ? 1.0 : 0.5,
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

      // Kosmiczna próżnia
      ctx.fillStyle = '#050814';
      ctx.fillRect(0, 0, w, w);

      // Platforma centralna (26x26)
      ctx.fillStyle = '#253552';
      ctx.fillRect((half - 13) * scale, (half - 13) * scale, 26 * scale, 26 * scale);

      // Kładki + Rampy Północ / Południe
      ctx.fillStyle = '#38d4ff';
      ctx.fillRect((half - 2.1) * scale, (half - 36) * scale, 4.2 * scale, 23 * scale);
      ctx.fillRect((half - 2.1) * scale, (half + 13) * scale, 4.2 * scale, 23 * scale);

      // Platformy Północ / Południe (22x16)
      ctx.fillStyle = '#34285c';
      ctx.fillRect((half - 11) * scale, (half - 52) * scale, 22 * scale, 16 * scale);
      ctx.fillRect((half - 11) * scale, (half + 36) * scale, 22 * scale, 16 * scale);

      // Skrzydła Zachód / Wschód (16x22)
      ctx.fillStyle = '#253552';
      ctx.fillRect((half - 39) * scale, (half - 11) * scale, 16 * scale, 22 * scale);
      ctx.fillRect((half + 23) * scale, (half - 11) * scale, 16 * scale, 22 * scale);

      // 4 Narożne Bastiony Orbitalne (±48, ±48)
      ctx.fillStyle = '#4d3a1a';
      ctx.fillRect((half - 55) * scale, (half - 55) * scale, 14 * scale, 14 * scale);
      ctx.fillRect((half + 41) * scale, (half - 55) * scale, 14 * scale, 14 * scale);
      ctx.fillRect((half - 55) * scale, (half + 41) * scale, 14 * scale, 14 * scale);
      ctx.fillRect((half + 41) * scale, (half + 41) * scale, 14 * scale, 14 * scale);

      // 2 Dalekie Stacje Przekaźnikowe (±62, 0)
      ctx.fillStyle = '#34285c';
      ctx.fillRect((half - 69) * scale, (half - 9) * scale, 14 * scale, 18 * scale);
      ctx.fillRect((half + 55) * scale, (half - 9) * scale, 14 * scale, 18 * scale);
    }

    update(dt, time) {
      for (const b of this.beacons) {
        b.crystal.rotation.y = time * 2.4 + b.phase;
        b.crystal.position.y = b.baseY + Math.sin(time * 3 + b.phase) * 0.2;
      }

      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.5;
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

  Quake.MapKosmos = MapKosmos;
})();
