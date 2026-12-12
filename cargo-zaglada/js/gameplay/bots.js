(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // 1. FABRYKA PROCEDURALNYCH MODELI 3D GRACZY I BOTÓW (EXO-RANGER MK-V)
  //    PBR 512x512, 2-stawowe kończyny, plecak odrzutowy, 5 widocznych broni 3D
  // =========================================================
  class PlayerModelFactory {
    constructor() {
      this._cache = new Map();
      this._armorMats = new Map();
    }

    _makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    _hash(x, y, seed = 1) {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    _tex(canvas, rx = 1, ry = 1) {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    }

    // 1. Malowana taktyczna zbroja PBR 512x512 w kolorze gracza/bota (z szwami CNC, śrubami i przetarciami)
    getArmorMaterial(colorHex = '#38d4ff') {
      const key = String(colorHex || '#38d4ff').toLowerCase();
      if (this._armorMats.has(key)) return this._armorMats.get(key);

      const baseCol = new THREE.Color(key);
      const r0 = Math.round(baseCol.r * 255);
      const g0 = Math.round(baseCol.g * 255);
      const b0 = Math.round(baseCol.b * 255);

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const cR = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      const ctxR = cR.getContext('2d');

      // Baza metaliczno-matowa w kolorze drużyny / gracza
      const grad = ctxA.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0.0, `rgb(${Math.min(255, r0 + 18)},${Math.min(255, g0 + 18)},${Math.min(255, b0 + 18)})`);
      grad.addColorStop(1.0, `rgb(${Math.max(0, Math.round(r0 * 0.62))},${Math.max(0, Math.round(g0 * 0.62))},${Math.max(0, Math.round(b0 * 0.62))})`);
      ctxA.fillStyle = grad; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#888888'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#707070'; ctxR.fillRect(0, 0, size, size);

      // Szczotkowane ziarno metalu + rysy bojowe
      for (let i = 0; i < 650; i++) {
        const px = this._hash(i, 1, 17) * size;
        const py = this._hash(i, 2, 17) * size;
        const len = 6 + this._hash(i, 3, 17) * 26;
        const bright = this._hash(i, 4, 17) > 0.65;
        ctxA.fillStyle = bright ? 'rgba(235, 245, 255, 0.16)' : 'rgba(12, 16, 22, 0.18)';
        ctxA.fillRect(px, py, len, 1.5);
        if (bright) {
          ctxR.fillStyle = 'rgba(35, 35, 35, 0.35)';
          ctxR.fillRect(px, py, len, 1.5);
        }
      }

      // Frezowane podziały płyt pancerza z jasnym otarciem na krawędziach (edge wear)
      ctxA.strokeStyle = 'rgba(10, 14, 20, 0.78)'; ctxA.lineWidth = 4;
      ctxB.strokeStyle = '#202020'; ctxB.lineWidth = 4;
      ctxR.strokeStyle = '#d0d0d0'; ctxR.lineWidth = 4;
      ctxA.strokeRect(6, 6, size - 12, size - 12);
      ctxB.strokeRect(6, 6, size - 12, size - 12);
      ctxR.strokeRect(6, 6, size - 12, size - 12);

      ctxA.beginPath(); ctxA.moveTo(0, 128); ctxA.lineTo(size, 128); ctxA.stroke();
      ctxB.beginPath(); ctxB.moveTo(0, 128); ctxB.lineTo(size, 128); ctxB.stroke();
      ctxA.fillStyle = 'rgba(225, 238, 252, 0.25)';
      ctxA.fillRect(8, 130, size - 16, 2.5);

      // Taktyczny ciemny pas i 4 śruby imbusowe
      ctxA.fillStyle = 'rgba(14, 18, 26, 0.36)';
      ctxA.fillRect(10, 18, size - 20, 22);
      for (const [bx, by] of [[24, 24], [232, 24], [24, 232], [232, 232]]) {
        ctxA.fillStyle = '#1b2028'; ctxA.beginPath(); ctxA.arc(bx, by, 5, 0, Math.PI * 2); ctxA.fill();
        ctxA.strokeStyle = 'rgba(220,235,250,0.45)'; ctxA.lineWidth = 1.4; ctxA.stroke();
        ctxB.fillStyle = '#252525'; ctxB.beginPath(); ctxB.arc(bx, by, 5, 0, Math.PI * 2); ctxB.fill();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.04,
        roughnessMap: this._tex(cR),
        roughness: 0.65,
        metalness: 0.72
      });
      this._armorMats.set(key, mat);
      return mat;
    }

    // 2. Karbonowy kombinezon pod pancerzem (splot włókna węglowego PBR)
    getCarbonUndersuitMaterial() {
      if (this._cache.has('carbon_suit')) return this._cache.get('carbon_suit');
      const size = 128;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');

      ctxA.fillStyle = '#181c22'; ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#555555'; ctxB.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
          const alt = ((x + y) / 8) % 2 === 0;
          ctxA.fillStyle = alt ? '#232933' : '#14171d';
          ctxA.fillRect(x, y, 7, 7);
          ctxB.fillStyle = alt ? '#c4c4c4' : '#3a3a3a';
          ctxB.fillRect(x, y, 7, 7);
        }
      }
      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA, 2, 2),
        bumpMap: this._tex(cB, 2, 2),
        bumpScale: 0.03,
        roughness: 0.78,
        metalness: 0.28
      });
      this._cache.set('carbon_suit', mat);
      return mat;
    }

    // 3. Świecący wizjer hełmu z heksagonalną siatką HUD
    getVisorMaterial(accentHex = '#66f2ff') {
      const key = `visor_${accentHex}`;
      if (this._cache.has(key)) return this._cache.get(key);
      const c = this._makeCanvas(128, 64);
      const ctx = c.getContext('2d');

      const g = ctx.createLinearGradient(0, 0, 128, 64);
      g.addColorStop(0.0, '#ffffff');
      g.addColorStop(0.35, accentHex);
      g.addColorStop(1.0, '#123a55');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 64);

      // Siatka heksagonalna / linie skanowania
      ctx.strokeStyle = 'rgba(0, 15, 28, 0.38)';
      ctx.lineWidth = 2;
      for (let x = 0; x < 128; x += 12) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 12, 64); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 12, 0); ctx.lineTo(x, 64); ctx.stroke();
      }
      for (let y = 0; y < 64; y += 8) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(0, y, 128, 2);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.85
      });
      this._cache.set(key, mat);
      return mat;
    }

    getCommonPack() {
      if (this._cache.has('player_common')) return this._cache.get('player_common');

      // Miękki cień kontaktowy pod stopami
      const shC = this._makeCanvas(64, 64);
      const shCtx = shC.getContext('2d');
      const g = shCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(0.55, 'rgba(0,0,0,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      shCtx.fillStyle = g; shCtx.fillRect(0, 0, 64, 64);

      // Gwiazda rozbłysku wylotowego 3D
      const mfC = this._makeCanvas(64, 64);
      const mfCtx = mfC.getContext('2d');
      const mg = mfCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      mg.addColorStop(0, 'rgba(255,255,255,1)');
      mg.addColorStop(0.35, 'rgba(255,200,80,0.85)');
      mg.addColorStop(1, 'rgba(255,80,0,0)');
      mfCtx.fillStyle = mg; mfCtx.fillRect(0, 0, 64, 64);

      const pack = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.44, metalness: 0.84 }),
        titanium: new THREE.MeshStandardMaterial({ color: 0x5c6676, roughness: 0.32, metalness: 0.88 }),
        copper: new THREE.MeshStandardMaterial({ color: 0xc97b38, roughness: 0.34, metalness: 0.86 }),
        hazardYellow: new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.52, metalness: 0.45 }),
        redTip: new THREE.MeshStandardMaterial({ color: 0xc92a22, roughness: 0.42, metalness: 0.45 }),
        glowCyan: new THREE.MeshBasicMaterial({ color: 0x5ceeff }),
        glowAmber: new THREE.MeshBasicMaterial({ color: 0xffb838 }),
        glowGreen: new THREE.MeshBasicMaterial({ color: 0x44ff88 }),
        jetFlame: new THREE.MeshBasicMaterial({
          color: 0x5ceeff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
        }),
        shadowMat: new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(shC), transparent: true, opacity: 0.85, depthWrite: false
        }),
        flashMat: new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(mfC), transparent: true, opacity: 0.95,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
        })
      };
      this._cache.set('player_common', pack);
      return pack;
    }

    // Buduje 5 rozpoznawalnych 3D broni trzymanych w dłoniach postaci!
    _buildHeldWeapons(common) {
      const holder = new THREE.Group();
      const map = {};

      // 1. Karabin Maszynowy ('mg')
      const mg = new THREE.Group();
      const mgBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), common.darkSteel);
      const mgBar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.42, 8), common.titanium);
      mgBar.rotation.x = Math.PI / 2; mgBar.position.set(0, 0.02, 0.44);
      const mgMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.10), common.darkSteel);
      mgMag.position.set(0, -0.15, 0.10); mgMag.rotation.x = -0.22;
      const mgScope = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), common.titanium);
      mgScope.position.set(0, 0.10, 0.02);
      const mgDot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), common.glowAmber);
      mgDot.position.set(0, 0.10, 0.10);
      mg.add(mgBody, mgBar, mgMag, mgScope, mgDot);
      map.mg = mg;

      // 2. Strzelba Bojowa ('shotgun')
      const sg = new THREE.Group();
      const sgRec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.42), common.darkSteel);
      const sgTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.62, 8), common.titanium);
      sgTop.rotation.x = Math.PI / 2; sgTop.position.set(0, 0.04, 0.44);
      const sgBot = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.54, 8), common.darkSteel);
      sgBot.rotation.x = Math.PI / 2; sgBot.position.set(0, -0.02, 0.40);
      const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.22), common.redTip);
      sgPump.position.set(0, -0.02, 0.34);
      sg.add(sgRec, sgTop, sgBot, sgPump);
      map.shotgun = sg;

      // 3. Wyrzutnia Rakiet ('rocket')
      const rkt = new THREE.Group();
      const rTube = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.92, 10), common.hazardYellow);
      rTube.rotation.x = Math.PI / 2; rTube.position.set(0, 0.04, 0.26);
      const rFront = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.12, 0.16, 10), common.darkSteel);
      rFront.rotation.x = Math.PI / 2; rFront.position.set(0, 0.04, 0.72);
      const rTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), common.redTip);
      rTip.rotation.x = Math.PI / 2; rTip.position.set(0, 0.04, 0.78);
      const rScope = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.20), common.darkSteel);
      rScope.position.set(-0.12, 0.12, 0.24);
      rkt.add(rTube, rFront, rTip, rScope);
      map.rocket = rkt;

      // 4. Railgun ('rail')
      const rail = new THREE.Group();
      const rlBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.36), common.darkSteel);
      const rlCore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), common.glowCyan);
      rlCore.rotation.x = Math.PI / 2; rlCore.position.set(0, 0.04, 0.06);
      rail.add(rlBase, rlCore);
      for (const sx of [-1, 1]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.065, 0.72), common.titanium);
        beam.position.set(sx * 0.055, 0.02, 0.46);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.66), common.glowCyan);
        strip.position.set(sx * 0.036, 0.02, 0.46);
        rail.add(beam, strip);
      }
      for (let c = 0; c < 3; c++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 10), common.copper);
        coil.position.set(0, 0.02, 0.28 + c * 0.19);
        rail.add(coil);
      }
      map.rail = rail;

      // 5. Karabin Plazmowy ('plasma')
      const plz = new THREE.Group();
      const plBody = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.48), common.darkSteel);
      const plCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.40, 10), common.glowCyan);
      plCore.rotation.x = Math.PI / 2; plCore.position.set(0, 0.02, 0.34);
      const plRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 6, 12), common.titanium);
      plRing1.position.set(0, 0.02, 0.56);
      const plRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), common.glowCyan);
      plRing2.position.set(0, 0.02, 0.66);
      plz.add(plBody, plCore, plRing1, plRing2);
      map.plasma = plz;

      Object.values(map).forEach((m) => { m.visible = false; holder.add(m); });
      map.mg.visible = true;

      // 3D Rozbłysk wylotowy (2 skrzyżowane płaszczyzny)
      const flashGrp = new THREE.Group();
      flashGrp.position.set(0, 0.03, 0.84);
      const fp1 = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), common.flashMat);
      const fp2 = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), common.flashMat);
      fp2.rotation.y = Math.PI / 2;
      flashGrp.add(fp1, fp2);
      flashGrp.visible = false;
      holder.add(flashGrp);

      return { holder, weapons: map, flashGrp, activeWeapon: 'mg' };
    }

    // Buduje kompletną sylwetkę Exo-Rangera MK-V (dla botów, graczy w Turnieju i widoku 3. osoby!)
    createCharacterRig(nick, colorHex = '#38d4ff', showNameplate = true) {
      const root = new THREE.Group();
      const common = this.getCommonPack();
      const armorMat = this.getArmorMaterial(colorHex).clone();
      const suitMat = this.getCarbonUndersuitMaterial();

      // Dobór kontrastowego koloru wizjera i rdzenia energetycznego
      const cObj = new THREE.Color(colorHex);
      const isWarm = cObj.r > 0.7 && cObj.b < 0.4;
      const accentHex = isWarm ? '#5ceeff' : '#ffb838';
      const visorMat = this.getVisorMaterial(accentHex);
      const accentGlow = isWarm ? common.glowCyan : common.glowAmber;

      // Cień kontaktowy pod stopami
      const shGeo = new THREE.PlaneGeometry(1.65, 1.65);
      shGeo.rotateX(-Math.PI / 2);
      const shadowDisc = new THREE.Mesh(shGeo, common.shadowMat);
      shadowDisc.position.y = 0.04;
      root.add(shadowDisc);

      const bodyRoot = new THREE.Group();
      root.add(bodyRoot);

      // --- 1. DWUSTAWOWE NOGI W CIĘŻKIM PANCERZU BOJOWYM ---
      const makeExoLeg = (side) => {
        const hip = new THREE.Group();
        hip.position.set(side * 0.21, 0.90, 0);

        const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 6), suitMat);
        const thighCore = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.44, 8), suitMat);
        thighCore.position.y = -0.22; thighCore.castShadow = true;
        // Kanciaste płyty udowe (przód + bok)
        const thighFront = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.14), armorMat);
        thighFront.position.set(0, -0.21, 0.06); thighFront.castShadow = true;
        const thighSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.22), common.darkSteel);
        thighSide.position.set(side * 0.11, -0.20, 0);
        hip.add(hipJoint, thighCore, thighFront, thighSide);

        const knee = new THREE.Group();
        knee.position.y = -0.44;
        // Nakolannik bojowy
        const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), common.darkSteel);
        const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.12), armorMat);
        kneeCap.position.set(0, 0.01, 0.09); kneeCap.rotation.x = 0.18;
        // Nagolennik (greave) + neonowy pasek
        const shinCore = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.40, 8), common.darkSteel);
        shinCore.position.y = -0.21; shinCore.castShadow = true;
        const greave = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.16), armorMat);
        greave.position.set(0, -0.22, 0.05); greave.castShadow = true;
        const greaveStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), accentGlow);
        greaveStrip.position.set(side * 0.095, -0.22, 0.06);
        // Magnetyczny but skokowy
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.36), common.darkSteel);
        boot.position.set(0, -0.39, 0.06); boot.castShadow = true;
        const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.10, 0.14), armorMat);
        toeCap.position.set(0, -0.40, 0.20);
        knee.add(kneeJoint, kneeCap, shinCore, greave, greaveStrip, boot, toeCap);

        hip.add(knee);
        return { hip, knee };
      };

      const legL = makeExoLeg(-1);
      const legR = makeExoLeg(1);
      bodyRoot.add(legL.hip, legR.hip);

      // --- 2. PAS TAKTYCZNY, MIEDNICA I PŁYTY BIODROWE ---
      const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.34), suitMat);
      pelvis.position.y = 0.94;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.40), common.darkSteel);
      belt.position.y = 1.01;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.43), common.titanium);
      buckle.position.y = 1.01;
      const groinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.10), armorMat);
      groinPlate.position.set(0, 0.88, 0.19); groinPlate.rotation.x = -0.14;
      bodyRoot.add(pelvis, belt, buckle, groinPlate);

      for (const sx of [-1, 1]) {
        const hipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.26), armorMat);
        hipPlate.position.set(sx * 0.32, 0.93, 0.0); hipPlate.rotation.z = -sx * 0.16;
        bodyRoot.add(hipPlate);
      }

      // --- 3. KLINOWATY TORS EXO-PANCERZA + PLECAK ODRZUTOWY (JETPACK) ---
      const torso = new THREE.Group();
      torso.position.y = 1.04;
      bodyRoot.add(torso);

      const abCore = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.24, 0.64, 8), suitMat);
      abCore.position.y = 0.32; abCore.scale.set(1.14, 1.0, 0.72);
      // Warstwowy napierśnik z fazowanymi płytami i świecącym rdzeniem reaktora!
      const chestMain = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.44, 0.42), armorMat);
      chestMain.position.set(0, 0.44, 0.02); chestMain.castShadow = true;
      const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.12), common.darkSteel);
      sternum.position.set(0, 0.45, 0.21); sternum.rotation.x = -0.10;
      const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), accentGlow);
      chestCore.position.set(0, 0.46, 0.27);
      const abArmor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.36), common.darkSteel);
      abArmor.position.set(0, 0.16, 0.03);
      // Wysoki kołnierz pancerny (gorget)
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.15, 8), common.darkSteel);
      collar.position.set(0, 0.68, 0.0);
      torso.add(abCore, chestMain, sternum, chestCore, abArmor, collar);

      // Ciężki PLECAK ODRZUTOWY (JETPACK) z 2 dyszami, świecącą listwą energii i płomieniami!
      const jetpack = new THREE.Group();
      jetpack.position.set(0, 0.42, -0.26);
      const jpBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.22), common.darkSteel);
      jpBody.castShadow = true;
      const jpCap = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.14, 0.24), armorMat);
      jpCap.position.y = 0.22;
      const jpSpine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.06), accentGlow);
      jpSpine.position.set(0, 0.0, -0.11);
      const jpAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.016, 0.56, 5), common.titanium);
      jpAnt.position.set(0.18, 0.46, -0.06); jpAnt.rotation.x = -0.16;
      jetpack.add(jpBody, jpCap, jpSpine, jpAnt);

      const jetFlames = [];
      for (const sx of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.44, 8), armorMat);
        pod.position.set(sx * 0.22, -0.02, -0.04); pod.rotation.z = sx * 0.08;
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.12, 8), common.titanium);
        nozzle.position.set(sx * 0.24, -0.26, -0.05);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 7), common.jetFlame.clone());
        flame.rotation.x = Math.PI;
        flame.position.set(sx * 0.24, -0.54, -0.06);
        flame.visible = false;
        jetpack.add(pod, nozzle, flame);
        jetFlames.push(flame);
      }
      torso.add(jetpack);

      // Podwójne, kanciaste naramienniki bojowe
      for (const sx of [-1, 1]) {
        const pad1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.42), armorMat);
        pad1.position.set(sx * 0.46, 0.60, 0.01); pad1.rotation.z = -sx * 0.30; pad1.castShadow = true;
        const pad2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.36), common.darkSteel);
        pad2.position.set(sx * 0.48, 0.70, 0.01); pad2.rotation.z = -sx * 0.30;
        const padLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.24), accentGlow);
        padLed.position.set(sx * 0.57, 0.60, 0.01);
        torso.add(pad1, pad2, padLed);
      }

      // --- 4. RZEŹBIONY HEŁM SCI-FI ARENA (Z KRZYWYM ŚWIECĄCYM WIZJEREM) ---
      const head = new THREE.Group();
      head.position.set(0, 0.72, 0.03);
      torso.add(head);

      const helmCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), armorMat);
      helmCore.position.set(0, 0.20, -0.01); helmCore.scale.set(0.95, 1.05, 1.12); helmCore.castShadow = true;
      const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.40), common.darkSteel);
      helmCrest.position.set(0, 0.38, -0.02);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.18), armorMat);
      brow.position.set(0, 0.28, 0.14); brow.rotation.x = 0.24;
      // Zakrzywiony, świecący heksagonalny wizjer!
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.195, 0.13, 12, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
        visorMat
      );
      visor.position.set(0, 0.20, 0.05);
      const jawGuard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.16), common.darkSteel);
      jawGuard.position.set(0, 0.08, 0.14); jawGuard.rotation.x = 0.18;
      head.add(helmCore, helmCrest, brow, visor, jawGuard);

      for (const sx of [-1, 1]) {
        const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 8), common.titanium);
        earPod.rotation.z = Math.PI / 2; earPod.position.set(sx * 0.21, 0.19, 0.0);
        head.add(earPod);
      }

      // --- 5. DWUSTAWOWE RAMIONA + 5 WIDOCZNYCH MODELI BRONI 3D ---
      const armL = new THREE.Group();
      armL.position.set(-0.44, 0.54, 0.04);
      armL.rotation.set(-0.52, 0.42, 0.08);
      const upL = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.34, 8), suitMat);
      upL.position.y = -0.17;
      const elbowL = new THREE.Group();
      elbowL.position.y = -0.34; elbowL.rotation.set(-0.92, 0.32, 0);
      const faL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.078, 0.32, 8), armorMat);
      faL.position.y = -0.16; faL.castShadow = true;
      const gloveL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.13), common.darkSteel);
      gloveL.position.y = -0.33;
      elbowL.add(faL, gloveL);
      armL.add(upL, elbowL);
      torso.add(armL);

      const armR = new THREE.Group();
      armR.position.set(0.44, 0.54, 0.04);
      armR.rotation.set(-0.62, -0.18, -0.05);
      const upR = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.34, 8), suitMat);
      upR.position.y = -0.17;
      const elbowR = new THREE.Group();
      elbowR.position.y = -0.34; elbowR.rotation.set(-0.88, 0, 0);
      const faR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.078, 0.30, 8), armorMat);
      faR.position.y = -0.15; faR.castShadow = true;
      const gloveR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.13), common.darkSteel);
      gloveR.position.y = -0.31;
      elbowR.add(faR, gloveR);

      const held = this._buildHeldWeapons(common);
      held.holder.position.set(-0.08, -0.30, 0.16);
      held.holder.rotation.x = Math.PI / 2;
      elbowR.add(held.holder);
      armR.add(upR, elbowR);
      torso.add(armR);

      // --- 6. PODWÓJNA AURA QUAD DAMAGE ---
      const quadAura = new THREE.Group();
      quadAura.position.y = 1.05;
      const qMat = new THREE.MeshBasicMaterial({ color: 0xc77dff, transparent: true, opacity: 0.85 });
      const qRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.036, 8, 22), qMat);
      qRing1.rotation.x = Math.PI / 2;
      const qRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.026, 8, 22), common.glowCyan);
      qRing2.rotation.x = Math.PI / 2 + 0.45;
      quadAura.add(qRing1, qRing2);
      quadAura.visible = false;
      root.add(quadAura);

      // --- 7. TAKTYCZNA TABLICZKA Z NICKIEM + PASKIEM HP I PANCERZA ---
      let nameplate = null;
      if (showNameplate) {
        const nc = this._makeCanvas(256, 64);
        const nctx = nc.getContext('2d');
        const ntex = new THREE.CanvasTexture(nc);
        const nSprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: ntex, transparent: true, opacity: 0.94, depthTest: false
        }));
        nSprite.position.set(0, 2.38, 0);
        nSprite.scale.set(1.85, 0.46, 1);
        root.add(nSprite);
        nameplate = { canvas: nc, ctx: nctx, tex: ntex, sprite: nSprite, nick: nick || 'Ranger', colorHex, lastKey: '' };
      }

      const rig = {
        root,
        bodyRoot,
        shadowDisc,
        armorMat,
        legL: legL.hip, kneeL: legL.knee,
        legR: legR.hip, kneeR: legR.knee,
        torso,
        head,
        armL, elbowL,
        armR, elbowR,
        jetFlames,
        held,
        flash: held.flashGrp,
        quadAura,
        qRing1,
        qRing2,
        nameplate,
        flashTimer: 0,
        recoilTimer: 0,
        flinchTimer: 0,
        hitFlashTimer: 0,
        hitFlashHex: 0xffffff
      };

      this.updateNameplate(rig, 100, 100, 50, 100);
      return rig;
    }

    setHeldWeapon(rig, weaponKeyOrSlot) {
      if (!rig || !rig.held) return;
      let key = weaponKeyOrSlot;
      if (typeof weaponKeyOrSlot === 'number') {
        key = weaponKeyOrSlot === 5 ? 'plasma'
          : (weaponKeyOrSlot === 4 ? 'rail'
          : (weaponKeyOrSlot === 3 ? 'rocket'
          : (weaponKeyOrSlot === 2 ? 'shotgun' : 'mg')));
      }
      if (!rig.held.weapons[key]) key = 'mg';
      if (rig.held.activeWeapon === key) return;
      rig.held.activeWeapon = key;
      for (const [k, mesh] of Object.entries(rig.held.weapons)) {
        mesh.visible = (k === key);
      }
    }

    triggerMuzzle(rig, colorHex = 0xffcc44) {
      if (!rig) return;
      rig.flashTimer = 0.075;
      rig.recoilTimer = 0.16;
      if (rig.flash) {
        rig.flash.visible = true;
        rig.flash.rotation.z = Math.random() * Math.PI * 2;
        rig.flash.scale.setScalar(0.85 + Math.random() * 0.45);
      }
    }

    triggerHit(rig, shieldHit = false) {
      if (!rig) return;
      rig.flinchTimer = 0.20;
      rig.hitFlashTimer = 0.14;
      rig.hitFlashHex = shieldHit ? 0x38a6ff : 0xffffff;
    }

    updateNameplate(rig, hp, maxHp = 100, armor = 0, displayHp = null) {
      const np = rig && rig.nameplate;
      if (!np) return;
      const rHp = THREE.MathUtils.clamp(hp / Math.max(1, maxHp), 0, 1);
      const rTrail = THREE.MathUtils.clamp((displayHp !== null ? displayHp : hp) / Math.max(1, maxHp), rHp, 1);
      const rArm = THREE.MathUtils.clamp(armor / 100, 0, 1);
      const key = `${Math.round(rHp * 100)}_${Math.round(rTrail * 100)}_${Math.round(rArm * 100)}`;
      if (np.lastKey === key) return;
      np.lastKey = key;

      const ctx = np.ctx;
      ctx.clearRect(0, 0, 256, 64);

      // Półprzezroczysta karta z kolorowym akcentem gracza
      ctx.fillStyle = 'rgba(8, 12, 20, 0.84)';
      ctx.fillRect(14, 4, 228, 56);
      ctx.fillStyle = np.colorHex;
      ctx.fillRect(14, 4, 6, 56);
      ctx.strokeStyle = 'rgba(200, 220, 245, 0.38)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 4, 228, 56);

      // Nick
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(np.nick.toUpperCase().slice(0, 14), 130, 19);

      // Pasek HP + biały opóźniony ślad
      const bx = 28, bw = 204;
      ctx.fillStyle = '#141922';
      ctx.fillRect(bx, 32, bw, 11);
      if (rTrail > rHp) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.fillRect(bx + 1, 33, Math.round((bw - 2) * rTrail), 9);
      }
      ctx.fillStyle = rHp > 0.35 ? '#38d46a' : '#ff4d2e';
      ctx.fillRect(bx + 1, 33, Math.round((bw - 2) * rHp), 9);

      // Dolny pasek Pancerza (niebieski)
      ctx.fillStyle = '#101620';
      ctx.fillRect(bx, 46, bw, 7);
      if (rArm > 0.01) {
        ctx.fillStyle = '#38a6ff';
        ctx.fillRect(bx + 1, 47, Math.round((bw - 2) * rArm), 5);
      }
      np.tex.needsUpdate = true;
    }

    animateRig(rig, dt, time, opts = {}) {
      if (!rig) return;
      const speedNorm = THREE.MathUtils.clamp(opts.speedNorm || 0, 0, 1.5);
      const walkPhase = opts.walkPhase || 0;
      const airborne = Boolean(opts.airborne);
      const jetActive = Boolean(opts.jetActive);
      const hasQuad = Boolean(opts.hasQuad);
      const crouch = THREE.MathUtils.clamp(opts.crouch || 0, 0, 1);

      // 1. Dwustawowe nogi (bieg vs kucanie [C] vs pozycja w locie)
      if (airborne) {
        rig.legL.rotation.x = THREE.MathUtils.lerp(rig.legL.rotation.x, -0.42, Math.min(1, dt * 10));
        rig.kneeL.rotation.x = THREE.MathUtils.lerp(rig.kneeL.rotation.x, 0.72, Math.min(1, dt * 10));
        rig.legR.rotation.x = THREE.MathUtils.lerp(rig.legR.rotation.x, 0.18, Math.min(1, dt * 10));
        rig.kneeR.rotation.x = THREE.MathUtils.lerp(rig.kneeR.rotation.x, 0.42, Math.min(1, dt * 10));
        rig.bodyRoot.position.y = 0.06 - crouch * 0.22;
      } else {
        const swingScale = 1 - crouch * 0.42;
        const swing = Math.sin(walkPhase) * 0.68 * Math.min(1, speedNorm) * swingScale;
        const opp = Math.sin(walkPhase + Math.PI) * 0.68 * Math.min(1, speedNorm) * swingScale;
        rig.legL.rotation.x = swing - crouch * 0.62;
        rig.kneeL.rotation.x = Math.max(0, Math.sin(walkPhase - 0.75)) * 0.75 * Math.min(1, speedNorm) * swingScale + crouch * 1.15;
        rig.legR.rotation.x = opp - crouch * 0.62;
        rig.kneeR.rotation.x = Math.max(0, Math.sin(walkPhase + Math.PI - 0.75)) * 0.75 * Math.min(1, speedNorm) * swingScale + crouch * 1.15;
        rig.bodyRoot.position.y = Math.abs(Math.sin(walkPhase)) * 0.07 * Math.min(1, speedNorm) * swingScale + Math.sin(time * 2.5) * 0.015 - crouch * 0.34;
      }

      // 2. Odrzut broni, flinch trafienia i lekki skręt tułowia
      let recoilPitch = 0;
      if (rig.recoilTimer > 0) {
        rig.recoilTimer = Math.max(0, rig.recoilTimer - dt);
        recoilPitch = Math.sin((rig.recoilTimer / 0.16) * Math.PI) * 0.24;
      }
      let flinchX = 0;
      if (rig.flinchTimer > 0) {
        rig.flinchTimer = Math.max(0, rig.flinchTimer - dt);
        flinchX = -Math.sin((rig.flinchTimer / 0.20) * Math.PI) * 0.28;
      }

      rig.torso.rotation.x = (airborne ? 0.16 : 0.08 * Math.min(1, speedNorm)) + crouch * 0.26 + flinchX - recoilPitch * 0.35;
      rig.torso.rotation.y = Math.sin(walkPhase) * 0.10 * Math.min(1, speedNorm);
      rig.armR.rotation.x = -0.62 - recoilPitch;
      rig.armL.rotation.x = -0.52 - recoilPitch * 0.75;

      // 3. Płomienie plecaka odrzutowego (przy skokach, skoczniach i Dashu!)
      for (const fl of rig.jetFlames) {
        fl.visible = jetActive || airborne;
        if (fl.visible) {
          fl.scale.set(0.85 + Math.random() * 0.35, 0.75 + Math.random() * 0.65, 0.85 + Math.random() * 0.35);
        }
      }

      // 4. Rozbłysk wylotowy i błysk tarczy/trafienia
      if (rig.flashTimer > 0) {
        rig.flashTimer -= dt;
        if (rig.flashTimer <= 0 && rig.flash) rig.flash.visible = false;
      }
      if (rig.hitFlashTimer > 0) {
        rig.hitFlashTimer = Math.max(0, rig.hitFlashTimer - dt);
        rig.armorMat.emissive.setHex(rig.hitFlashHex);
        rig.armorMat.emissiveIntensity = 0.85;
      } else {
        rig.armorMat.emissive.setHex(0x000000);
        rig.armorMat.emissiveIntensity = 0.0;
      }

      // 5. Cień kontaktowy + Quad Damage aura
      rig.shadowDisc.visible = !airborne;
      rig.quadAura.visible = hasQuad;
      if (hasQuad) {
        rig.qRing1.rotation.z = time * 3.4;
        rig.qRing2.rotation.z = -time * 4.2;
        rig.qRing2.rotation.y = time * 2.1;
      }
    }
  }

  const sharedFactory = new PlayerModelFactory();
  Quake.PlayerModelFactory = sharedFactory;

  // =========================================================
  // 2. ULEPSZONA KLASA Quake.RemotePlayer (MULTIPLAYER / TURNIEJ)
  //    Automatycznie zastępuje stary prosty model w trybie sieciowym!
  // =========================================================
  class UpgradedRemotePlayer {
    constructor(scene, id, nick, colorHex) {
      this.scene = scene;
      this.kind = 'player';
      this.id = id;
      this.nick = nick || 'Gracz';
      this.colorHex = colorHex || '#38d4ff';
      this.alive = true;
      this.hp = 100;
      this.displayHp = 100;
      this.radius = 0.68;

      this.basePos = new THREE.Vector3(0, 0, 0);
      this.targetPos = new THREE.Vector3(0, 0, 0);
      this.pos = new THREE.Vector3(0, 1.0, 0);
      this.targetYaw = 0;
      this.walkPhase = 0;
      this.time = 0;

      this.rig = sharedFactory.createCharacterRig(this.nick, this.colorHex, true);
      this.mesh = this.rig.root;
      this.scene.add(this.mesh);
    }

    applyNetworkState(msg) {
      if (Array.isArray(msg.pos) && msg.pos.length === 3) {
        this.targetPos.set(msg.pos[0], msg.pos[1], msg.pos[2]);
        if (this.basePos.lengthSq() < 0.001) this.basePos.copy(this.targetPos);
      }
      if (typeof msg.yaw === 'number') this.targetYaw = msg.yaw + Math.PI;
      if (typeof msg.hp === 'number') {
        if (msg.hp < this.hp) sharedFactory.triggerHit(this.rig, false);
        this.hp = msg.hp;
      }
      if (typeof msg.alive === 'boolean') {
        this.alive = msg.alive;
        this.mesh.visible = this.alive;
      }
    }

    triggerShoot(slot) {
      sharedFactory.setHeldWeapon(this.rig, slot || 1);
      sharedFactory.triggerMuzzle(this.rig);
    }

    update(dt) {
      this.time += dt;
      if (!this.alive) return;

      const prevX = this.basePos.x, prevZ = this.basePos.z, prevY = this.basePos.y;
      this.basePos.lerp(this.targetPos, Math.min(1, dt * 14));
      this.pos.set(this.basePos.x, this.basePos.y + 1.0, this.basePos.z);
      this.mesh.position.copy(this.basePos);

      let dYaw = this.targetYaw - this.mesh.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.mesh.rotation.y += dYaw * Math.min(1, dt * 12);

      const moveSpd = Math.hypot(this.basePos.x - prevX, this.basePos.z - prevZ) / Math.max(0.001, dt);
      const speedNorm = Math.min(1.2, moveSpd / 7.0);
      this.walkPhase += dt * (2.0 + speedNorm * 9.5);
      const airborne = Math.abs(this.basePos.y - prevY) / Math.max(0.001, dt) > 2.2;

      if (this.displayHp > this.hp) this.displayHp = Math.max(this.hp, this.displayHp - 85 * dt);
      sharedFactory.updateNameplate(this.rig, this.hp, 100, 0, this.displayHp);
      sharedFactory.animateRig(this.rig, dt, this.time, {
        speedNorm,
        walkPhase: this.walkPhase,
        airborne,
        jetActive: airborne
      });
    }

    dispose() {
      if (this.mesh) this.scene.remove(this.mesh);
    }
  }
  Quake.RemotePlayer = UpgradedRemotePlayer;

  // =========================================================
  // 3. MENEDŻER BOTÓW AI DO TRYBU SKIRMISH (FREE-FOR-ALL DEATHMATCH)
  // =========================================================
  class BotManager {
    constructor(scene, map, physics, particles, audio) {
      this.scene = scene;
      this.map = map;
      this.physics = physics;
      this.particles = particles;
      this.audio = audio;

      this.bots = [];
      this.projectiles = [];
      this.corpses = [];
      this.time = 0;
      this.difficulty = 'normal';
      this.diffMods = { acc: 1.0, speed: 1.0, damage: 1.0, cooldown: 1.0 };

      this.profiles = [
        { id: 'bot_viper',    nick: 'Viper',    color: '#38d4ff', fav: 'rail',    speed: 7.8, acc: 0.72 },
        { id: 'bot_kowalski', nick: 'Kowalski', color: '#ff8822', fav: 'rocket',  speed: 7.2, acc: 0.65 },
        { id: 'bot_razor',    nick: 'Razor',    color: '#5cff78', fav: 'plasma',  speed: 8.2, acc: 0.68 },
        { id: 'bot_sarge',    nick: 'Sarge',    color: '#e63946', fav: 'shotgun', speed: 7.4, acc: 0.70 },
        { id: 'bot_anarki',   nick: 'Anarki',   color: '#c77dff', fav: 'mg',      speed: 8.6, acc: 0.64 }
      ];
    }

    setDifficulty(level = 'normal') {
      const lvl = (level === 'easy' || level === 'nightmare') ? level : 'normal';
      this.difficulty = lvl;
      if (lvl === 'easy') {
        this.diffMods = { acc: 0.68, speed: 0.88, damage: 0.72, cooldown: 1.32 };
      } else if (lvl === 'nightmare') {
        this.diffMods = { acc: 1.24, speed: 1.15, damage: 1.35, cooldown: 0.76 };
      } else {
        this.diffMods = { acc: 1.0, speed: 1.0, damage: 1.0, cooldown: 1.0 };
      }
    }

    clear() {
      for (const b of this.bots) {
        if (b.mesh) this.scene.remove(b.mesh);
      }
      this.bots = [];
      for (const p of this.projectiles) {
        if (p.mesh) this.scene.remove(p.mesh);
      }
      this.projectiles = [];
      for (const c of this.corpses) {
        if (c.mesh) this.scene.remove(c.mesh);
      }
      this.corpses = [];
    }

    spawnBots(count = 5) {
      this.clear();
      const n = Math.min(this.profiles.length, Math.max(2, count));
      for (let i = 0; i < n; i++) {
        this._createBot(this.profiles[i], i);
      }
    }

    _pickSpawnPoint(idx = 0) {
      const spawns = (this.map && this.map.spawnPoints && this.map.spawnPoints.length)
        ? this.map.spawnPoints
        : [new THREE.Vector3(0, 0.1, 18)];
      const sp = spawns[(idx + Math.floor(Math.random() * spawns.length)) % spawns.length];
      return new THREE.Vector3(sp.x + (Math.random() - 0.5) * 2.5, sp.y, sp.z + (Math.random() - 0.5) * 2.5);
    }

    _createBot(prof, idx) {
      const spawnPos = this._pickSpawnPoint(idx * 2 + 1);
      const rig = sharedFactory.createCharacterRig(prof.nick, prof.color, true);
      sharedFactory.setHeldWeapon(rig, prof.fav);
      rig.root.position.copy(spawnPos);
      this.scene.add(rig.root);

      const bot = {
        kind: 'bot',
        id: prof.id,
        nick: prof.nick,
        colorHex: prof.color,
        prof,
        hp: 100,
        maxHp: 100,
        displayHp: 100,
        armor: 50,
        score: 0,
        deaths: 0,
        alive: true,
        respawnTimer: 0,
        quadTimer: 0,
        basePos: spawnPos.clone(),
        pos: new THREE.Vector3(spawnPos.x, spawnPos.y + 1.0, spawnPos.z),
        vel: new THREE.Vector3(),
        radius: 0.68,
        mesh: rig.root,
        rig,
        fireCooldown: 0.8 + Math.random() * 1.0,
        walkPhase: Math.random() * Math.PI * 2,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.4 + Math.random() * 1.8,
        roamTarget: this._pickSpawnPoint(idx + 4),
        roamTimer: 0,
        airVel: null,
        fallVel: 0,
        stuckTimer: 0,
        anchorX: spawnPos.x,
        anchorZ: spawnPos.z,
        avoidAngle: 0,
        avoidTimer: 0
      };
      this.bots.push(bot);
      return bot;
    }

    damageBot(bot, damage, attackerId, attackerName, callbacks) {
      if (!bot || !bot.alive) return;
      const hadArmor = bot.armor > 0;
      const absorbed = Math.min(bot.armor, Math.round(damage * 0.55));
      bot.armor -= absorbed;
      bot.hp -= (damage - absorbed);
      sharedFactory.triggerHit(bot.rig, hadArmor && absorbed > 0);
      sharedFactory.updateNameplate(bot.rig, bot.hp, bot.maxHp, bot.armor, bot.displayHp);

      if (this.particles && this.particles.spawnBurst) {
        this.particles.spawnBurst(bot.pos, hadArmor ? 0x5ceeff : 0xff3b22, 8, 6.2);
      }

      if (bot.hp <= 0) {
        bot.hp = 0;
        bot.alive = false;
        bot.deaths += 1;
        bot.respawnTimer = 3.2;
        bot.quadTimer = 0;

        // Klonuj / zostaw powalony model lub efekt eksplozji pancerza
        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(bot.pos, new THREE.Color(bot.colorHex).getHex(), 22, 10.5);
          this.particles.spawnBurst(bot.pos, 0xffaa33, 10, 7.5);
        }
        if (this.audio && this.audio.play3D) {
          this.audio.play3D('kill', bot.basePos, 0.85);
        }

        // Prosta animacja przewrócenia się bota (przez 1.4 s, zanim zniknie do respawnu)
        bot.deathFallProgress = 0;
        if (bot.rig.nameplate && bot.rig.nameplate.sprite) bot.rig.nameplate.sprite.visible = false;
        if (bot.rig.shadowDisc) bot.rig.shadowDisc.visible = false;
        if (bot.rig.quadAura) bot.rig.quadAura.visible = false;

        if (attackerId && attackerId !== bot.id) {
          if (attackerId === 'player') {
            if (callbacks && callbacks.onPlayerScore) callbacks.onPlayerScore(bot);
          } else {
            const killerBot = this.bots.find((x) => x.id === attackerId);
            if (killerBot) {
              killerBot.score += 1;
              if (callbacks && callbacks.onBotKill) callbacks.onBotKill(killerBot, bot);
            }
          }
        }
      }
    }

    _hasLOS(fromPos, toPos) {
      if (!this.map || !this.map.colliders) return true;
      const dir = toPos.clone().sub(fromPos);
      const dist = dir.length();
      if (dist < 0.8) return true;
      const steps = Math.min(26, Math.max(4, Math.ceil(dist / 1.2)));
      const cols = this.map.colliders;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const px = fromPos.x + dir.x * t;
        const py = fromPos.y + dir.y * t;
        const pz = fromPos.z + dir.z * t;
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (c.isRamp) continue;
          if (px > c.minX && px < c.maxX && py > c.minY && py < c.maxY && pz > c.minZ && pz < c.maxZ) {
            return false;
          }
        }
      }
      return true;
    }

    _isBlocked(px, py, pz, r) {
      if (!this.map || !this.map.colliders) return false;
      const cols = this.map.colliders;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.isRamp) continue;
        if (px + r > c.minX && px - r < c.maxX && pz + r > c.minZ && pz - r < c.maxZ) {
          if (py + 0.55 < c.maxY && py + 1.75 > c.minY + 0.05) return true;
        }
      }
      return false;
    }

    _findGroundY(px, py, pz) {
      if (!this.map || !this.map.colliders) return 0;
      let bestY = -Infinity;
      const cols = this.map.colliders;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (px >= c.minX - 0.15 && px <= c.maxX + 0.15 && pz >= c.minZ - 0.15 && pz <= c.maxZ + 0.15) {
          if (c.isRamp) {
            const t = c.rampAxis === 'x'
              ? THREE.MathUtils.clamp((px - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1)
              : THREE.MathUtils.clamp((pz - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            const ry = c.rampDir > 0 ? c.minY + t * (c.maxY - c.minY) : c.maxY - t * (c.maxY - c.minY);
            if (ry <= py + 0.85 && ry > bestY) bestY = ry;
          } else if (c.maxY <= py + 0.62 && c.maxY > bestY) {
            bestY = c.maxY;
          }
        }
      }
      return bestY;
    }

    _resolveWallPush(pos, r) {
      if (!this.map || !this.map.colliders) return;
      const cols = this.map.colliders;
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) continue;
          if (c.isRamp) {
            const t = c.rampAxis === 'x'
              ? THREE.MathUtils.clamp((pos.x - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1)
              : THREE.MathUtils.clamp((pos.z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            const ry = c.rampDir > 0 ? c.minY + t * (c.maxY - c.minY) : c.maxY - t * (c.maxY - c.minY);
            if (pos.y >= ry - 0.9 && pos.y <= ry + 0.55) { if (ry > pos.y) pos.y = ry; continue; }
            if (c.openUnderneath) continue;
          }
          if (pos.y + 1.75 <= c.minY + 0.05 || pos.y >= c.maxY - 0.02) continue;
          if (c.maxY - pos.y <= 0.55 && c.maxY > pos.y) { pos.y = c.maxY; continue; }

          const pL = (pos.x + r) - c.minX, pR = c.maxX - (pos.x - r);
          const pF = (pos.z + r) - c.minZ, pB = c.maxZ - (pos.z - r);
          if (Math.min(pL, pR) < Math.min(pF, pB)) {
            pos.x = (pL < pR) ? (c.minX - r) : (c.maxX + r);
          } else {
            pos.z = (pF < pB) ? (c.minZ - r) : (c.maxZ + r);
          }
        }
      }
    }

    _botShoot(bot, targetObj, isTargetPlayer, callbacks) {
      const origin = bot.pos.clone().add(new THREE.Vector3(0, 0.28, 0));
      const tPos = isTargetPlayer
        ? targetObj.pos.clone().add(new THREE.Vector3(0, 1.15, 0))
        : targetObj.pos.clone();
      const dir = tPos.clone().sub(origin);
      const dist = dir.length() || 1;
      dir.divideScalar(dist);

      const dm = this.diffMods || { acc: 1.0, speed: 1.0, damage: 1.0, cooldown: 1.0 };
      const effAcc = THREE.MathUtils.clamp(bot.prof.acc * dm.acc, 0.22, 0.94);
      const dmgMult = (bot.quadTimer > 0 ? 4 : 1) * dm.damage;

      // Wybór i FIZYCZNA PODMIANA widocznej broni 3D w rękach bota!
      let weapon = 'mg';
      if (dist < 8.5) weapon = 'shotgun';
      else if (dist > 22.0 && (bot.prof.fav === 'rail' || Math.random() < 0.45)) weapon = 'rail';
      else if (dist > 11.0 && (bot.prof.fav === 'rocket' || Math.random() < 0.35)) weapon = 'rocket';
      else if (bot.prof.fav === 'plasma' || Math.random() < 0.35) weapon = 'plasma';

      sharedFactory.setHeldWeapon(bot.rig, weapon);
      sharedFactory.triggerMuzzle(bot.rig);

      if (this.audio && this.audio.play3D) {
        this.audio.play3D(weapon === 'rail' ? 'rail' : (weapon === 'rocket' ? 'rocket' : 'bot_shot'), bot.basePos, 0.65);
      }

      if (weapon === 'rail') {
        bot.fireCooldown = 1.65 * dm.cooldown;
        const spread = (1 - effAcc) * 0.08;
        const sd = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        const end = origin.clone().addScaledVector(sd, Math.min(dist + 4, 65));
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(origin, end, bot.quadTimer > 0 ? 0xc77dff : 0x44f0ff, 0.065, 0.35);
        }
        if (Math.random() < effAcc * 0.68) {
          this._applyBotHit(bot, targetObj, isTargetPlayer, 45 * dmgMult, 'Railgun', callbacks);
        }
      } else if (weapon === 'rocket') {
        bot.fireCooldown = 1.25 * dm.cooldown;
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xff6622 })
        );
        mesh.position.copy(origin);
        this.scene.add(mesh);
        this.projectiles.push({
          mesh, ownerBot: bot, pos: origin.clone(),
          vel: dir.clone().multiplyScalar(28.0),
          damage: 42 * dmgMult, splash: 4.8, color: 0xff5511, life: 3.0
        });
      } else if (weapon === 'shotgun') {
        bot.fireCooldown = 0.95 * dm.cooldown;
        for (let p = 0; p < 4; p++) {
          const sd = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.14)).normalize();
          if (this.particles && this.particles.spawnBeam) {
            this.particles.spawnBeam(origin, origin.clone().addScaledVector(sd, Math.min(dist + 1.5, 16)), 0xffaa33, 0.015, 0.08);
          }
        }
        if (Math.random() < effAcc * 0.80) {
          this._applyBotHit(bot, targetObj, isTargetPlayer, 22 * dmgMult, 'Strzelba', callbacks);
        }
      } else {
        bot.fireCooldown = 0.24 * dm.cooldown;
        const col = weapon === 'plasma' ? 0x38d4ff : 0xffcc44;
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(origin, origin.clone().addScaledVector(dir, Math.min(dist + 2, 35)), col, weapon === 'plasma' ? 0.032 : 0.018, 0.09);
        }
        if (Math.random() < effAcc * 0.58) {
          this._applyBotHit(bot, targetObj, isTargetPlayer, (weapon === 'plasma' ? 12 : 8) * dmgMult, weapon === 'plasma' ? 'Plazma' : 'Karabin', callbacks);
        }
      }
    }

    _applyBotHit(attackerBot, targetObj, isTargetPlayer, damage, weaponLabel, callbacks) {
      if (isTargetPlayer) {
        if (callbacks && callbacks.onPlayerDamaged) {
          callbacks.onPlayerDamaged(damage, attackerBot.nick, attackerBot.basePos, attackerBot);
        }
      } else {
        this.damageBot(targetObj, damage, attackerBot.id, attackerBot.nick, callbacks);
      }
    }

    update(dt, player, callbacks) {
      this.time += dt;
      const voidY = (this.map && typeof this.map.voidY === 'number') ? this.map.voidY : -18;
      const halfBound = ((this.map && this.map.mapSize) ? this.map.mapSize * 0.5 : 75) - 1.5;
      const isKosmos = Boolean(this.map && this.map.id === 'kosmos');

      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];

        if (!b.alive) {
          b.respawnTimer -= dt;
          // Animacja przewrócenia się pokonanego bota przed zniknięciem
          if (b.deathFallProgress < 1) {
            b.deathFallProgress = Math.min(1, (b.deathFallProgress || 0) + dt * 3.4);
            const ease = 1 - Math.pow(1 - b.deathFallProgress, 3);
            b.rig.bodyRoot.rotation.x = -ease * (Math.PI * 0.48);
            b.rig.bodyRoot.position.y = ease * 0.22;
          } else if (b.respawnTimer < 1.6) {
            b.mesh.visible = false;
          }

          if (b.respawnTimer <= 0) {
            const sp = this._pickSpawnPoint(i + Math.floor(this.time));
            b.basePos.copy(sp);
            b.pos.set(sp.x, sp.y + 1.0, sp.z);
            b.hp = 100; b.displayHp = 100; b.armor = 50; b.alive = true; b.airVel = null; b.fallVel = 0;
            b.rig.bodyRoot.rotation.set(0, 0, 0);
            b.rig.bodyRoot.position.set(0, 0, 0);
            if (b.rig.nameplate && b.rig.nameplate.sprite) b.rig.nameplate.sprite.visible = true;
            sharedFactory.updateNameplate(b.rig, 100, 100, 50, 100);
            b.mesh.position.copy(b.basePos);
            b.mesh.visible = true;
          }
          continue;
        }

        if (b.quadTimer > 0) b.quadTimer = Math.max(0, b.quadTimer - dt);
        if (b.displayHp > b.hp) {
          b.displayHp = Math.max(b.hp, b.displayHp - 85 * dt);
          sharedFactory.updateNameplate(b.rig, b.hp, b.maxHp, b.armor, b.displayHp);
        }

        // Upadek w otchłań
        if (b.basePos.y < voidY) {
          this.damageBot(b, 9999, null, 'Otchłań', callbacks);
          continue;
        }

        // 1. Paraboliczny lot ze skoczni (z płomieniami plecaka odrzutowego!)
        if (b.airVel) {
          b.airVel.y -= 26.0 * dt;
          b.basePos.addScaledVector(b.airVel, dt);
          const gY = this._findGroundY(b.basePos.x, b.basePos.y, b.basePos.z);
          if (b.airVel.y <= 0 && gY > -Infinity && b.basePos.y <= gY + 0.18) {
            b.basePos.y = gY;
            b.airVel = null;
          }
          b.pos.set(b.basePos.x, b.basePos.y + 1.0, b.basePos.z);
          b.mesh.position.copy(b.basePos);
          sharedFactory.animateRig(b.rig, dt, this.time, {
            speedNorm: 0.5, walkPhase: b.walkPhase, airborne: true, jetActive: true, hasQuad: b.quadTimer > 0
          });
          continue;
        }

        // 2. Sprawdzenie skoczni i bonusów na mapie!
        if (this.map && this.map.jumpPads) {
          for (const jp of this.map.jumpPads) {
            if (Math.hypot(b.basePos.x - jp.x, b.basePos.z - jp.z) < 1.55 && Math.abs(b.basePos.y - jp.y) < 1.2) {
              b.airVel = new THREE.Vector3(jp.boostX || 0, jp.boostY || 19, jp.boostZ || 0);
              b.basePos.y += 0.25;
              if (this.audio && this.audio.play3D) this.audio.play3D('jumppad', b.basePos, 0.55);
              break;
            }
          }
          if (b.airVel) continue;
        }

        if (this.map && this.map.pickups) {
          for (const p of this.map.pickups) {
            if (!p.active) continue;
            if (b.basePos.distanceTo(p.pos) < 2.1) {
              let took = false;
              if (p.type === 'health' && b.hp < b.maxHp) { b.hp = Math.min(b.maxHp, b.hp + p.value); b.displayHp = b.hp; took = true; }
              else if (p.type === 'armor' && b.armor < 100) { b.armor = Math.min(100, b.armor + p.value); took = true; }
              else if (p.type === 'quad') {
                b.quadTimer = p.value; took = true;
                if (callbacks && callbacks.onFeed) callbacks.onFeed(`${b.nick} ZDOBYŁ QUAD DAMAGE!`);
              }
              if (took) {
                sharedFactory.updateNameplate(b.rig, b.hp, b.maxHp, b.armor, b.displayHp);
                p.active = false; p.mesh.visible = false; p.timer = p.type === 'quad' ? 28 : 14;
              }
            }
          }
        }

        // 3. Wybór celu bojowego (najbliższy widoczny gracz lub inny bot!)
        let combatTarget = null;
        let isTargetPlayer = false;
        let bestCombatDist = 38.0;
        const myEye = b.pos.clone().add(new THREE.Vector3(0, 0.35, 0));

        if (player && player.alive) {
          const dP = b.basePos.distanceTo(player.pos);
          if (dP < bestCombatDist && this._hasLOS(myEye, player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)))) {
            bestCombatDist = dP;
            combatTarget = player;
            isTargetPlayer = true;
          }
        }
        for (const other of this.bots) {
          if (other === b || !other.alive) continue;
          const dO = b.basePos.distanceTo(other.basePos);
          if (dO < bestCombatDist && this._hasLOS(myEye, other.pos.clone().add(new THREE.Vector3(0, 0.2, 0)))) {
            bestCombatDist = dO;
            combatTarget = other;
            isTargetPlayer = false;
          }
        }

        // 4. Wybór celu nawigacji: Quad Damage / Apteczka (gdy mało HP) / Cel bojowy / Patrol
        let navDest = null;
        if (this.map && this.map.pickups) {
          let bestPickD = 32.0;
          for (const p of this.map.pickups) {
            if (!p.active || Math.abs(p.pos.y - b.basePos.y) > 2.2) continue;
            const wants = (p.type === 'quad') || (p.type === 'health' && b.hp < 65) || (p.type === 'armor' && b.armor < 30);
            if (!wants) continue;
            const dp = b.basePos.distanceTo(p.pos);
            if (dp < bestPickD) { bestPickD = dp; navDest = p.pos; }
          }
        }
        if (!navDest) {
          if (combatTarget) {
            navDest = isTargetPlayer ? combatTarget.pos : combatTarget.basePos;
          } else {
            b.roamTimer -= dt;
            if (!b.roamTarget || b.roamTimer <= 0 || b.basePos.distanceTo(b.roamTarget) < 3.5) {
              b.roamTarget = this._pickSpawnPoint(Math.floor(Math.random() * 14));
              b.roamTimer = 6.5;
            }
            navDest = b.roamTarget;
          }
        }

        // 5. Sterowanie z 7-kierunkowym omijaniem ścian + wykrywaniem zaklinowania
        b.stuckTimer += dt;
        if (b.stuckTimer >= 0.7) {
          if (Math.hypot(b.basePos.x - b.anchorX, b.basePos.z - b.anchorZ) < 0.55) {
            b.avoidAngle = (Math.random() - 0.5) * Math.PI * 1.4;
            b.avoidTimer = 1.0;
            b.roamTarget = this._pickSpawnPoint(Math.floor(Math.random() * 14));
          }
          b.anchorX = b.basePos.x; b.anchorZ = b.basePos.z; b.stuckTimer = 0;
        }

        const dx = navDest.x - b.basePos.x;
        const dz = navDest.z - b.basePos.z;
        let baseAng = Math.atan2(dz, dx);
        if (b.avoidTimer > 0) { b.avoidTimer -= dt; baseAng += b.avoidAngle; }

        let bestMoveX = Math.cos(baseAng), bestMoveZ = Math.sin(baseAng), bestScore = -1e9;
        for (const deg of [0, 32, -32, 68, -68, 110, -110]) {
          const rad = baseAng + deg * (Math.PI / 180);
          const cdx = Math.cos(rad), cdz = Math.sin(rad);
          let clear = 0;
          for (const dP of [1.2, 2.5, 3.8]) {
            const px = b.basePos.x + cdx * dP, pz = b.basePos.z + cdz * dP;
            if (this._isBlocked(px, b.basePos.y, pz, 0.62)) break;
            if (isKosmos && this._findGroundY(px, b.basePos.y, pz) === -Infinity) break;
            clear = dP;
          }
          const score = clear * 2.2 + Math.cos(deg * (Math.PI / 180)) * 2.5;
          if (score > bestScore) { bestScore = score; bestMoveX = cdx; bestMoveZ = cdz; }
        }

        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) { b.strafeDir *= -1; b.strafeTimer = 1.3 + Math.random() * 1.6; }

        let mx = bestMoveX, mz = bestMoveZ;
        if (combatTarget && bestCombatDist < 12.0) {
          mx = bestMoveX * 0.45 - bestMoveZ * b.strafeDir * 0.85;
          mz = bestMoveZ * 0.45 + bestMoveX * b.strafeDir * 0.85;
        }

        const bSpd = b.prof.speed * ((this.diffMods && this.diffMods.speed) || 1.0);
        b.basePos.x += (mx * bSpd + b.vel.x) * dt;
        b.basePos.z += (mz * bSpd + b.vel.z) * dt;
        b.vel.multiplyScalar(Math.pow(0.08, dt));

        this._resolveWallPush(b.basePos, b.radius);
        const gY = this._findGroundY(b.basePos.x, b.basePos.y, b.basePos.z);
        let falling = false;
        if (gY > -Infinity) {
          if (b.basePos.y > gY + 0.08) {
            falling = true;
            b.fallVel += 26.0 * dt;
            b.basePos.y = Math.max(gY, b.basePos.y - b.fallVel * dt);
          } else {
            b.basePos.y = Math.max(b.basePos.y, gY);
            b.fallVel = 0;
          }
        }
        if (!isKosmos) {
          b.basePos.x = THREE.MathUtils.clamp(b.basePos.x, -halfBound, halfBound);
          b.basePos.z = THREE.MathUtils.clamp(b.basePos.z, -halfBound, halfBound);
        }

        // Obrót twarzą w stronę celu lub kierunku biegu
        const lookX = combatTarget ? ((isTargetPlayer ? combatTarget.pos.x : combatTarget.basePos.x) - b.basePos.x) : mx;
        const lookZ = combatTarget ? ((isTargetPlayer ? combatTarget.pos.z : combatTarget.basePos.z) - b.basePos.z) : mz;
        const targetYaw = Math.atan2(lookX, lookZ);
        let dYaw = targetYaw - b.mesh.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        b.mesh.rotation.y += dYaw * Math.min(1, dt * 10);

        // Pełna 2-stawowa animacja Exo-Rangera!
        const spdNorm = Math.hypot(mx, mz);
        b.walkPhase += dt * (2.5 + spdNorm * 8.8);
        sharedFactory.animateRig(b.rig, dt, this.time, {
          speedNorm: spdNorm,
          walkPhase: b.walkPhase,
          airborne: falling,
          jetActive: false,
          hasQuad: b.quadTimer > 0
        });

        b.pos.set(b.basePos.x, b.basePos.y + 1.0, b.basePos.z);
        b.mesh.position.copy(b.basePos);

        // 6. Strzelanie do widocznego celu!
        if (b.fireCooldown > 0) b.fireCooldown -= dt;
        if (combatTarget && b.fireCooldown <= 0) {
          this._botShoot(b, combatTarget, isTargetPlayer, callbacks);
        }
      }

      // Aktualizacja rakiet wystrzelonych przez boty
      const pCenter = (player && player.alive) ? player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)) : null;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);

        let hit = this._isBlocked(p.pos.x, p.pos.y - 0.5, p.pos.z, 0.15);
        if (!hit && pCenter && p.pos.distanceTo(pCenter) < 1.1) hit = true;
        if (!hit) {
          for (const ob of this.bots) {
            if (!ob.alive || ob === p.ownerBot) continue;
            if (p.pos.distanceTo(ob.pos) < 1.1) { hit = true; break; }
          }
        }

        if (hit || p.life <= 0) {
          if (hit) {
            if (this.particles && this.particles.spawnExplosion) this.particles.spawnExplosion(p.pos, p.color, p.splash);
            if (this.audio && this.audio.playExplosion) this.audio.playExplosion(p.pos, 0.75);
            if (pCenter && p.pos.distanceTo(pCenter) < p.splash) {
              const dmg = Math.round(p.damage * (1 - p.pos.distanceTo(pCenter) / p.splash));
              if (dmg > 3 && callbacks && callbacks.onPlayerDamaged) {
                callbacks.onPlayerDamaged(dmg, p.ownerBot.nick, p.pos, p.ownerBot);
              }
            }
            for (const ob of this.bots) {
              if (!ob.alive || ob === p.ownerBot) continue;
              const d = p.pos.distanceTo(ob.pos);
              if (d < p.splash) {
                this.damageBot(ob, Math.round(p.damage * (1 - d / p.splash)), p.ownerBot.id, p.ownerBot.nick, callbacks);
              }
            }
          }
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }

    getRoster(playerProfile, playerScore, playerDeaths) {
      const list = [{
        id: 'player',
        nick: playerProfile.nick || 'Ranger',
        color: playerProfile.color || '#38d4ff',
        score: playerScore,
        deaths: playerDeaths,
        tag: 'Gracz'
      }];
      for (const b of this.bots) {
        list.push({
          id: b.id,
          nick: b.nick,
          color: b.colorHex,
          score: b.score,
          deaths: b.deaths,
          tag: 'Bot AI'
        });
      }
      return list;
    }
  }

  Quake.BotManager = BotManager;
})();
