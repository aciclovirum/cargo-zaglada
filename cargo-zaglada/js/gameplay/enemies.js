(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // GENERATOR PROCEDURALNYCH TEKSTUR PBR DLA PRZECIWNIKÓW
  // =========================================================
  class EnemyAssetFactory {
    constructor() {
      this._cache = new Map();
      this._mats = new Map();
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
      t.needsUpdate = true;
      return t;
    }

    getBlobShadowTexture() {
      if (this._cache.has('blob_shadow')) return this._cache.get('blob_shadow');
      const c = this._makeCanvas(64, 64);
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._cache.set('blob_shadow', tex);
      return tex;
    }

    // 1. Pancerz taktyczny Żołdaka (oliwkowa stal, nity, zarysowania)
    getGruntArmorMaterial(industrial = false) {
      const key = industrial ? 'grunt_armor_ind' : 'grunt_armor_std';
      if (this._mats.has(key)) return this._mats.get(key);

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const cR = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      const ctxR = cR.getContext('2d');

      ctxA.fillStyle = industrial ? '#474f48' : '#4a5743';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#888888';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#a8a8a8';
      ctxR.fillRect(0, 0, size, size);

      // Płyty pancerza + szwy
      ctxA.strokeStyle = '#20261e';
      ctxA.lineWidth = 4;
      ctxB.strokeStyle = '#2a2a2a';
      ctxB.lineWidth = 4;
      for (let g = 0; g <= size; g += 64) {
        ctxA.strokeRect(g + 2, 2, 60, size - 4);
        ctxB.strokeRect(g + 2, 2, 60, size - 4);
      }

      // Nity i otarcia na krawędziach
      for (let i = 0; i < 600; i++) {
        const px = this._hash(i, 1, 11) * size;
        const py = this._hash(i, 2, 11) * size;
        const sz = 1 + this._hash(i, 3, 11) * 3.2;
        const bright = this._hash(i, 4, 11) > 0.72;
        ctxA.fillStyle = bright ? 'rgba(190, 200, 185, 0.24)' : 'rgba(22, 26, 20, 0.25)';
        ctxA.fillRect(px, py, sz, sz);
        ctxB.fillStyle = bright ? 'rgba(225, 225, 225, 0.28)' : 'rgba(45, 45, 45, 0.25)';
        ctxB.fillRect(px, py, sz, sz);
        if (bright) {
          ctxR.fillStyle = 'rgba(55, 55, 55, 0.35)';
          ctxR.fillRect(px, py, sz * 1.4, sz);
        }
      }

      // Ślady rdzy w wariancie przemysłowym (Osiedle Beton)
      if (industrial) {
        for (let i = 0; i < 28; i++) {
          const rx = this._hash(i, 5, 19) * size;
          const ry = this._hash(i, 6, 19) * size;
          const rr = 5 + this._hash(i, 7, 19) * 16;
          ctxA.fillStyle = 'rgba(135, 62, 28, 0.26)';
          ctxA.beginPath();
          ctxA.arc(rx, ry, rr, 0, Math.PI * 2);
          ctxA.fill();
        }
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.06,
        roughnessMap: this._tex(cR),
        roughness: 0.78,
        metalness: 0.42
      });
      this._mats.set(key, mat);
      return mat;
    }

    // 2. Zbliznowacona skóra Ogra PBR
    getOgreSkinMaterial() {
      if (this._mats.has('ogre_skin')) return this._mats.get('ogre_skin');

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');

      ctxA.fillStyle = '#9e755c';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#909090';
      ctxB.fillRect(0, 0, size, size);

      // Plamy cieniowania skóry i brud
      for (let i = 0; i < 70; i++) {
        const px = this._hash(i, 1, 23) * size;
        const py = this._hash(i, 2, 23) * size;
        const rad = 10 + this._hash(i, 3, 23) * 28;
        const dark = i % 2 === 0;
        const g = ctxA.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, dark ? 'rgba(84, 54, 40, 0.35)' : 'rgba(195, 152, 126, 0.25)');
        g.addColorStop(1, 'rgba(120, 85, 68, 0)');
        ctxA.fillStyle = g;
        ctxA.beginPath();
        ctxA.arc(px, py, rad, 0, Math.PI * 2);
        ctxA.fill();
      }

      // Wyraźne blizny i zadrapania
      for (let i = 0; i < 16; i++) {
        const sx = this._hash(i, 4, 27) * size;
        const sy = this._hash(i, 5, 27) * size;
        const len = 18 + this._hash(i, 6, 27) * 34;
        const ang = (this._hash(i, 7, 27) - 0.5) * 1.4;
        ctxA.strokeStyle = 'rgba(128, 42, 34, 0.55)';
        ctxA.lineWidth = 2.5;
        ctxA.beginPath();
        ctxA.moveTo(sx, sy);
        ctxA.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctxA.stroke();

        ctxB.strokeStyle = '#383838';
        ctxB.lineWidth = 3;
        ctxB.beginPath();
        ctxB.moveTo(sx, sy);
        ctxB.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctxB.stroke();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.07,
        roughness: 0.84,
        metalness: 0.05
      });
      this._mats.set('ogre_skin', mat);
      return mat;
    }

    // 3. Zardzewiała, nitowana stal (maska i pancerz Ogra)
    getRustedIronMaterial() {
      if (this._mats.has('rusted_iron')) return this._mats.get('rusted_iron');

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const cR = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      const ctxR = cR.getContext('2d');

      ctxA.fillStyle = '#47423e';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#989898';
      ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#888888';
      ctxR.fillRect(0, 0, size, size);

      for (let i = 0; i < 65; i++) {
        const px = this._hash(i, 1, 31) * size;
        const py = this._hash(i, 2, 31) * size;
        const rr = 6 + this._hash(i, 3, 31) * 22;
        const isRust = i % 3 !== 0;
        ctxA.fillStyle = isRust ? 'rgba(138, 60, 26, 0.34)' : 'rgba(28, 26, 24, 0.34)';
        ctxA.beginPath();
        ctxA.arc(px, py, rr, 0, Math.PI * 2);
        ctxA.fill();
        ctxR.fillStyle = isRust ? 'rgba(225, 225, 225, 0.5)' : 'rgba(65, 65, 65, 0.35)';
        ctxR.beginPath();
        ctxR.arc(px, py, rr, 0, Math.PI * 2);
        ctxR.fill();
      }

      // Pasy nitów
      for (let x = 16; x < size; x += 32) {
        for (const y of [16, 128, 240]) {
          ctxA.fillStyle = '#8b837b';
          ctxA.beginPath(); ctxA.arc(x, y, 3.5, 0, Math.PI * 2); ctxA.fill();
          ctxB.fillStyle = '#ffffff';
          ctxB.beginPath(); ctxB.arc(x, y, 3.5, 0, Math.PI * 2); ctxB.fill();
        }
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.08,
        roughnessMap: this._tex(cR),
        roughness: 0.85,
        metalness: 0.68
      });
      this._mats.set('rusted_iron', mat);
      return mat;
    }

    // 4. Pasy ostrzegawcze (obudowa piły łańcuchowej Ogra)
    getHazardMetalMaterial() {
      if (this._mats.has('hazard_metal')) return this._mats.get('hazard_metal');
      const size = 128;
      const c = this._makeCanvas(size, size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d49a1e';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#1c1d20';
      for (let x = -128; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 15, 0);
        ctx.lineTo(x + 55, size); ctx.lineTo(x + 40, size);
        ctx.closePath();
        ctx.fill();
      }
      // Brud i smar
      for (let i = 0; i < 180; i++) {
        ctx.fillStyle = 'rgba(20, 15, 10, 0.25)';
        ctx.fillRect(this._hash(i, 1, 41) * size, this._hash(i, 2, 41) * size, 3, 3);
      }
      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(c),
        roughness: 0.58,
        metalness: 0.55
      });
      this._mats.set('hazard_metal', mat);
      return mat;
    }

    // 5. Gotycki ciemny pancerz z runami (Rycerz Śmierci)
    getKnightPlateMaterial() {
      if (this._mats.has('knight_plate')) return this._mats.get('knight_plate');

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const cE = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      const ctxE = cE.getContext('2d');

      ctxA.fillStyle = '#232730';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#909090';
      ctxB.fillRect(0, 0, size, size);
      ctxE.fillStyle = '#000000';
      ctxE.fillRect(0, 0, size, size);

      // Kute zbrojenia i brązowe zdobienia krawędzi
      ctxA.strokeStyle = '#7a5c38';
      ctxA.lineWidth = 6;
      ctxA.strokeRect(8, 8, size - 16, size - 16);
      ctxB.strokeStyle = '#e5e5e5';
      ctxB.lineWidth = 6;
      ctxB.strokeRect(8, 8, size - 16, size - 16);

      // Rysy bojowe na stali
      for (let i = 0; i < 320; i++) {
        const px = this._hash(i, 1, 51) * size;
        const py = this._hash(i, 2, 51) * size;
        ctxA.fillStyle = i % 3 === 0 ? 'rgba(160, 175, 200, 0.16)' : 'rgba(10, 12, 18, 0.30)';
        ctxA.fillRect(px, py, 2 + this._hash(i, 3, 51) * 6, 1.5);
      }

      // Świecące szkarłatne runy na pancerzu
      ctxE.strokeStyle = '#ff3b1f';
      ctxE.lineWidth = 5;
      ctxE.shadowColor = '#ff2200';
      ctxE.shadowBlur = 10;
      ctxA.strokeStyle = '#ff5a2a';
      ctxA.lineWidth = 4;

      const drawRune = (ctx) => {
        ctx.beginPath();
        ctx.moveTo(128, 42); ctx.lineTo(128, 214);
        ctx.moveTo(92, 86); ctx.lineTo(128, 56); ctx.lineTo(164, 86);
        ctx.moveTo(96, 152); ctx.lineTo(160, 118);
        ctx.moveTo(106, 188); ctx.lineTo(150, 188);
        ctx.stroke();
      };
      drawRune(ctxA);
      drawRune(ctxE);

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.07,
        emissiveMap: this._tex(cE),
        emissive: new THREE.Color(0xff3814),
        emissiveIntensity: 1.1,
        roughness: 0.42,
        metalness: 0.78
      });
      this._mats.set('knight_plate', mat);
      return mat;
    }

    // 6. Zmierzwione jasnoszare futro Szamblera PBR
    getShamblerFurMaterial() {
      if (this._mats.has('shambler_fur')) return this._mats.get('shambler_fur');

      const size = 256;
      const cA = this._makeCanvas(size, size);
      const cB = this._makeCanvas(size, size);
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');

      ctxA.fillStyle = '#aba69c';
      ctxA.fillRect(0, 0, size, size);
      ctxB.fillStyle = '#707070';
      ctxB.fillRect(0, 0, size, size);

      // Pasma długiej sierści + przybrudzenia i ślady krwi na dole
      for (let i = 0; i < 1400; i++) {
        const px = this._hash(i, 1, 67) * size;
        const py = this._hash(i, 2, 67) * size;
        const len = 8 + this._hash(i, 3, 67) * 18;
        const shade = Math.round(138 + this._hash(i, 4, 67) * 85);
        ctxA.strokeStyle = `rgba(${shade}, ${shade - 4}, ${shade - 12}, 0.65)`;
        ctxA.lineWidth = 1.6;
        ctxA.beginPath();
        ctxA.moveTo(px, py);
        ctxA.lineTo(px + (this._hash(i, 5, 67) - 0.5) * 4, py + len);
        ctxA.stroke();

        const bVal = Math.round(90 + this._hash(i, 4, 67) * 155);
        ctxB.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
        ctxB.lineWidth = 1.6;
        ctxB.beginPath();
        ctxB.moveTo(px, py);
        ctxB.lineTo(px, py + len);
        ctxB.stroke();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._tex(cA),
        bumpMap: this._tex(cB),
        bumpScale: 0.11,
        roughness: 0.94,
        metalness: 0.02
      });
      this._mats.set('shambler_fur', mat);
      return mat;
    }

    getCommonMaterials() {
      if (this._mats.has('common_pack')) return this._mats.get('common_pack');
      const pack = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.45, metalness: 0.78 }),
        gunMetal: new THREE.MeshStandardMaterial({ color: 0x3b414d, roughness: 0.36, metalness: 0.82 }),
        leather: new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.86, metalness: 0.08 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xc99c38, roughness: 0.30, metalness: 0.86 }),
        bone: new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.55, metalness: 0.05 }),
        bloodClaw: new THREE.MeshStandardMaterial({ color: 0x781814, roughness: 0.38, metalness: 0.12 }),
        capeRed: new THREE.MeshStandardMaterial({
          color: 0x6b1414, roughness: 0.88, metalness: 0.05, side: THREE.DoubleSide
        }),
        mawDark: new THREE.MeshStandardMaterial({ color: 0x2b0a0c, roughness: 0.72, metalness: 0.05 }),
        glowRed: new THREE.MeshBasicMaterial({ color: 0xff2e1a }),
        glowAmber: new THREE.MeshBasicMaterial({ color: 0xffaa28 }),
        glowCyan: new THREE.MeshBasicMaterial({ color: 0x66e8ff }),
        bladeHot: new THREE.MeshStandardMaterial({
          color: 0xff7722, emissive: new THREE.Color(0xff4400), emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.75
        }),
        shadow: new THREE.MeshBasicMaterial({
          map: this.getBlobShadowTexture(),
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      };
      this._mats.set('common_pack', pack);
      return pack;
    }
  }

  // =========================================================
  // MENEDŻER PRZECIWNIKÓW (4 KLASY, ANIMACJE, TELEGRAFOWANIE, GIBS, HP BARY)
  // =========================================================
  class EnemyManager {
    constructor(scene, map, physics, particles, audio) {
      this.scene = scene;
      this.map = map;
      this.physics = physics;
      this.particles = particles;
      this.audio = audio;

      this.assets = new EnemyAssetFactory();
      this.enemies = [];
      this.projectiles = [];
      this.corpses = [];
      this.gibs = [];

      this.wave = 1;
      this.waveTimer = 0;
      this.wavePending = false;
      this.time = 0;

      // Domyślne definicje 4 klas wrogów (łączone z Quake.CONFIG.ENEMIES jeśli istnieje)
      this.defaultDefs = {
        grunt: {
          id: 'grunt',
          name: 'Żołdak',
          hp: 65,
          speed: 5.5,
          damage: 9,
          range: 28,
          meleeRange: 2.2,
          fireRate: 1.25,
          windup: 0.32,
          score: 100,
          radius: 0.62,
          height: 1.85,
          projColor: 0xffaa33
        },
        ogre: {
          id: 'ogre',
          name: 'Ogr',
          hp: 155,
          speed: 4.1,
          damage: 22,
          range: 25,
          meleeRange: 3.1,
          fireRate: 2.05,
          windup: 0.52,
          score: 220,
          radius: 0.84,
          height: 2.15,
          projColor: 0xff6b22
        },
        knight: {
          id: 'knight',
          name: 'Rycerz Śmierci',
          hp: 135,
          speed: 4.9,
          damage: 14,
          range: 26,
          meleeRange: 2.9,
          fireRate: 1.75,
          windup: 0.48,
          score: 200,
          radius: 0.72,
          height: 2.05,
          projColor: 0xff4414
        },
        shambler: {
          id: 'shambler',
          name: 'Szambler',
          hp: 310,
          speed: 3.8,
          damage: 24,
          range: 29,
          meleeRange: 3.4,
          fireRate: 2.55,
          windup: 0.68,
          score: 450,
          radius: 0.98,
          height: 2.55,
          projColor: 0x66e8ff
        }
      };
    }

    _getDef(type) {
      const base = this.defaultDefs[type] || this.defaultDefs.grunt;
      const cfgAll = (Quake.CONFIG && Quake.CONFIG.ENEMIES) ? Quake.CONFIG.ENEMIES : null;
      let cfg = null;
      if (cfgAll) {
        if (cfgAll[type]) cfg = cfgAll[type];
        else if (type === 'knight' && cfgAll.deathKnight) cfg = cfgAll.deathKnight;
        else if (type === 'knight' && cfgAll.death_knight) cfg = cfgAll.death_knight;
      }
      return Object.assign({}, base, cfg || {});
    }

    clear() {
      for (const e of this.enemies) {
        if (e.mesh) this.scene.remove(e.mesh);
      }
      this.enemies = [];

      for (const p of this.projectiles) {
        if (p.mesh) this.scene.remove(p.mesh);
      }
      this.projectiles = [];

      for (const c of this.corpses) {
        if (c.mesh) this.scene.remove(c.mesh);
      }
      this.corpses = [];

      for (const g of this.gibs) {
        if (g.mesh) this.scene.remove(g.mesh);
      }
      this.gibs = [];

      this.wavePending = false;
      this.waveTimer = 0;
    }

    spawnWave(waveNum) {
      this.wave = waveNum || 1;
      this.wavePending = false;
      this.waveTimer = 0;

      // Skład fali skalowany do numeru fali
      const types = [];
      const gruntCount = Math.min(8, 3 + this.wave);
      const ogreCount = this.wave >= 2 ? Math.min(4, Math.floor(this.wave / 2) + 1) : 1;
      const knightCount = this.wave >= 2 ? Math.min(4, Math.floor((this.wave + 1) / 2)) : 0;
      const shamblerCount = this.wave >= 3 ? Math.min(3, Math.floor((this.wave - 1) / 2)) : 0;

      for (let i = 0; i < gruntCount; i++) types.push('grunt');
      for (let i = 0; i < ogreCount; i++) types.push('ogre');
      for (let i = 0; i < knightCount; i++) types.push('knight');
      for (let i = 0; i < shamblerCount; i++) types.push('shambler');

      const spawns = (this.map && this.map.spawnPoints && this.map.spawnPoints.length)
        ? this.map.spawnPoints
        : [new THREE.Vector3(0, 0.1, 20)];

      types.forEach((type, idx) => {
        const sp = spawns[(idx * 3 + this.wave) % spawns.length];
        const jitterX = (Math.random() - 0.5) * 3.0;
        const jitterZ = (Math.random() - 0.5) * 3.0;
        const spawnPos = new THREE.Vector3(sp.x + jitterX, sp.y, sp.z + jitterZ);
        this._spawnEnemy(type, spawnPos);
      });
    }

    _spawnEnemy(type, pos) {
      const def = this._getDef(type);
      const hpScale = 1 + Math.max(0, this.wave - 1) * 0.08;
      const maxHp = Math.round(def.hp * hpScale);

      const rig = this._buildEnemyMesh(type, def);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);

      const yOff = def.height * 0.54;
      const hpBar = this._createHealthBar(def.name, def.height + 0.45);
      rig.root.add(hpBar.sprite);

      const enemy = {
        kind: 'enemy',
        type,
        def,
        hp: maxHp,
        maxHp,
        displayHp: maxHp,
        alive: true,
        basePos: pos.clone(),
        pos: new THREE.Vector3(pos.x, pos.y + yOff, pos.z),
        yOff,
        vel: new THREE.Vector3(),
        radius: def.radius,
        mesh: rig.root,
        rig,
        hpBar,
        attackCooldown: 0.7 + Math.random() * 1.1,
        windupTimer: 0,
        windupDuration: def.windup,
        windingUp: false,
        pendingMelee: false,
        flinchTimer: 0,
        hitFlashTimer: 0,
        recentHitTimer: 0,
        smokeTimer: 0,
        walkPhase: Math.random() * Math.PI * 2,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 2.0
      };

      this._redrawHealthBar(enemy);
      this.enemies.push(enemy);
      return enemy;
    }

    // =========================================================
    // BUDOWA SZCZEGÓŁOWYCH MODELI 3D WSZYSTKICH 4 KLAS PRZECIWNIKÓW
    // (Wszystkie modele patrzą w stronę +Z dla zgodności z main.js)
    // =========================================================
    _buildEnemyMesh(type, def) {
      const root = new THREE.Group();
      const common = this.assets.getCommonMaterials();
      const isBlok = Boolean(this.map && this.map.id === 'blokowisko');

      // Cień kontaktowy pod stopami (Blob Shadow)
      const shadowSize = def.radius * 2.55;
      const shadowGeo = new THREE.PlaneGeometry(shadowSize, shadowSize);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowDisc = new THREE.Mesh(shadowGeo, common.shadow);
      shadowDisc.position.y = 0.04;
      root.add(shadowDisc);

      // Materiał ciała klonowany per-wróg, żeby błysk obrażeń nie migał na wszystkich naraz
      let primaryMat;
      if (type === 'grunt') primaryMat = this.assets.getGruntArmorMaterial(isBlok).clone();
      else if (type === 'ogre') primaryMat = this.assets.getOgreSkinMaterial().clone();
      else if (type === 'knight') primaryMat = this.assets.getKnightPlateMaterial().clone();
      else primaryMat = this.assets.getShamblerFurMaterial().clone();

      const rustMat = this.assets.getRustedIronMaterial();
      const hazardMat = this.assets.getHazardMetalMaterial();

      const bodyRoot = new THREE.Group();
      root.add(bodyRoot);

      const rig = {
        root,
        bodyRoot,
        shadowDisc,
        primaryMat,
        baseEmissiveHex: primaryMat.emissive ? primaryMat.emissive.getHex() : 0x000000,
        baseEmissiveInt: primaryMat.emissiveIntensity || 0,
        legL: null, kneeL: null,
        legR: null, kneeR: null,
        torsoPivot: null,
        headPivot: null,
        armL: null, elbowL: null,
        armR: null, elbowR: null,
        muzzleGlow: null,
        chainsawTeeth: [],
        capeSegments: [],
        swordBladeMat: null,
        lightningArcs: []
      };

      const makeLeg = (hipX, hipY, thighLen, shinLen, radius, thighMat, shinMat, bootMat, kneePadMat) => {
        const hip = new THREE.Group();
        hip.position.set(hipX, hipY, 0);

        const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.05, 8, 6), thighMat);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.88, thighLen, 8), thighMat);
        thigh.position.y = -thighLen / 2;
        thigh.castShadow = true;
        hip.add(hipJoint, thigh);

        const knee = new THREE.Group();
        knee.position.y = -thighLen;
        const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.92, 8, 6), kneePadMat || shinMat);
        const kneePad = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.45, radius * 1.2, radius * 0.8), kneePadMat || common.darkSteel);
        kneePad.position.set(0, 0, radius * 0.68);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 0.72, shinLen, 8), shinMat);
        shin.position.y = -shinLen / 2;
        shin.castShadow = true;
        const boot = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.85, radius * 1.05, radius * 2.75), bootMat);
        boot.position.set(0, -shinLen + radius * 0.35, radius * 0.45);
        boot.castShadow = true;
        knee.add(kneeJoint, kneePad, shin, boot);
        hip.add(knee);
        return { hip, knee };
      };

      // =====================================================
      // 1. ŻOŁDAK (GRUNT) — Taktyczny żołnierz z hełmem, plecakiem i karabinem
      // =====================================================
      if (type === 'grunt') {
        const hipY = 0.88;
        const legL = makeLeg(-0.20, hipY, 0.44, 0.44, 0.125, common.leather, primaryMat, common.darkSteel, common.darkSteel);
        const legR = makeLeg(0.20, hipY, 0.44, 0.44, 0.125, common.leather, primaryMat, common.darkSteel, common.darkSteel);
        bodyRoot.add(legL.hip, legR.hip);
        rig.legL = legL.hip; rig.kneeL = legL.knee;
        rig.legR = legR.hip; rig.kneeR = legR.knee;

        const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.34), common.darkSteel);
        pelvis.position.y = hipY + 0.04;
        bodyRoot.add(pelvis);

        const torso = new THREE.Group();
        torso.position.y = hipY + 0.14;
        bodyRoot.add(torso);
        rig.torsoPivot = torso;

        // Kamizelka bojowa + ładownice + pas
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.64, 0.38), primaryMat);
        chest.position.y = 0.34; chest.castShadow = true;
        const vestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.44), common.darkSteel);
        vestPlate.position.y = 0.36;
        torso.add(chest, vestPlate);

        for (const px of [-0.18, 0, 0.18]) {
          const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.09), common.leather);
          pouch.position.set(px, 0.18, 0.24);
          torso.add(pouch);
        }

        // Plecak radiowy z anteną
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.22), common.darkSteel);
        pack.position.set(0, 0.38, -0.26);
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.62, 5), common.gunMetal);
        ant.position.set(0.14, 0.85, -0.28);
        torso.add(pack, ant);

        // Głowa w zaokrąglonym hełmie + świecący wizjer (i filtr maski p-gaz na Osiedlu Beton)
        const head = new THREE.Group();
        head.position.set(0, 0.72, 0.02);
        torso.add(head);
        rig.headPivot = head;

        const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), common.darkSteel);
        skull.position.y = 0.16;
        const helmet = new THREE.Mesh(
          new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
          primaryMat
        );
        helmet.position.y = 0.18;
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.08), common.glowAmber);
        visor.position.set(0, 0.17, 0.17);
        head.add(skull, helmet, visor);

        if (isBlok) {
          const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 8), common.gunMetal);
          snout.rotation.x = Math.PI / 2 + 0.25;
          snout.position.set(0, 0.07, 0.22);
          head.add(snout);
        }

        // Ramiona + naramienniki
        const armL = new THREE.Group();
        armL.position.set(-0.40, 0.58, 0.02);
        armL.add(
          new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 6), primaryMat),
          (() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.36, 8), primaryMat); m.position.y = -0.18; return m; })()
        );
        const elbowL = new THREE.Group();
        elbowL.position.y = -0.36;
        elbowL.rotation.x = -0.75;
        const faL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.34, 8), common.darkSteel);
        faL.position.y = -0.17;
        elbowL.add(faL);
        armL.add(elbowL);
        torso.add(armL);
        rig.armL = armL; rig.elbowL = elbowL;

        const armR = new THREE.Group();
        armR.position.set(0.40, 0.58, 0.02);
        armR.rotation.x = -0.55;
        armR.add(
          new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 6), primaryMat),
          (() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.34, 8), primaryMat); m.position.y = -0.17; return m; })()
        );
        const elbowR = new THREE.Group();
        elbowR.position.y = -0.34;
        elbowR.rotation.x = -0.85;
        const faR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.30, 8), common.darkSteel);
        faR.position.y = -0.15;
        elbowR.add(faR);

        // Szczegółowy karabin szturmowy
        const rifle = new THREE.Group();
        rifle.position.set(0, -0.28, 0.14);
        rifle.rotation.x = Math.PI / 2;
        const rec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.56), common.gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.48, 8), common.darkSteel);
        barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, 0.44);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.11), common.darkSteel);
        mag.position.set(0, -0.16, 0.08); mag.rotation.x = 0.22;
        const muzzleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), common.glowAmber.clone());
        muzzleGlow.position.set(0, 0.02, 0.70);
        muzzleGlow.visible = false;
        rifle.add(rec, barrel, mag, muzzleGlow);
        elbowR.add(rifle);
        armR.add(elbowR);
        torso.add(armR);
        rig.armR = armR; rig.elbowR = elbowR; rig.muzzleGlow = muzzleGlow;
      }

      // =====================================================
      // 2. OGR (OGRE) — Przygarbiony olbrzym z maską, pasem granatów,
      //    piłą łańcuchową w prawej ręce i granatnikiem bębnowym w lewej
      // =====================================================
      else if (type === 'ogre') {
        const hipY = 0.94;
        const legL = makeLeg(-0.30, hipY, 0.47, 0.47, 0.175, common.leather, common.leather, common.darkSteel, rustMat);
        const legR = makeLeg(0.30, hipY, 0.47, 0.47, 0.175, common.leather, common.leather, common.darkSteel, rustMat);
        bodyRoot.add(legL.hip, legR.hip);
        rig.legL = legL.hip; rig.kneeL = legL.knee;
        rig.legR = legR.hip; rig.kneeR = legR.knee;

        // Ciężki pas z klamrą i pancerną przepaską
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.56), common.leather);
        belt.position.y = hipY + 0.06;
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.60), rustMat);
        buckle.position.y = hipY + 0.06;
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.08), rustMat);
        flap.position.set(0, hipY - 0.18, 0.28);
        bodyRoot.add(belt, buckle, flap);

        const torso = new THREE.Group();
        torso.position.set(0, hipY + 0.16, 0);
        torso.rotation.x = 0.18; // Charakterystyczne przygarbienie
        bodyRoot.add(torso);
        rig.torsoPivot = torso;

        // Masywny tors + stalowy napierśnik z nitami
        const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.40, 0.86, 10), primaryMat);
        belly.position.y = 0.44; belly.scale.set(1.12, 1.0, 0.82); belly.castShadow = true;
        const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.48), rustMat);
        breastplate.position.set(0, 0.52, 0.06); breastplate.castShadow = true;
        torso.add(belly, breastplate);

        // Ukośny pas (bandolier) z 7 mosiężnymi granatami na klacie!
        const bandolier = new THREE.Group();
        bandolier.position.set(0, 0.48, 0.29);
        bandolier.rotation.z = 0.58;
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.11, 0.05), common.leather);
        bandolier.add(strap);
        const grenGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.14, 6);
        const capGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 6);
        for (let g = -3; g <= 3; g++) {
          const shell = new THREE.Mesh(grenGeo, common.darkSteel);
          shell.position.set(g * 0.125, 0, 0.04);
          const cap = new THREE.Mesh(capGeo, common.brass);
          cap.position.set(g * 0.125, 0.07, 0.04);
          bandolier.add(shell, cap);
        }
        torso.add(bandolier);

        // Głowa Ogra: łysa czaszka + zardzewiała maska/szczęka + jarząca się czerwona szczelina wizjera!
        const head = new THREE.Group();
        head.position.set(0, 0.90, 0.12);
        torso.add(head);
        rig.headPivot = head;

        const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), primaryMat);
        cranium.position.y = 0.20; cranium.scale.set(0.96, 1.06, 1.04);
        const maskJaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.34), rustMat);
        maskJaw.position.set(0, 0.12, 0.12);
        const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.075, 0.07), common.glowRed);
        visorSlit.position.set(0, 0.20, 0.27);
        head.add(cranium, maskJaw, visorSlit);

        // Kolce na karku / barkach
        const spikeGeo = new THREE.ConeGeometry(0.05, 0.22, 6);
        for (const sx of [-0.46, 0.46]) {
          const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), rustMat);
          pauldron.position.set(sx, 0.80, 0); pauldron.scale.set(1.15, 0.75, 1.05);
          const sp = new THREE.Mesh(spikeGeo, common.darkSteel);
          sp.position.set(sx * 1.08, 0.98, 0);
          torso.add(pauldron, sp);
        }

        // PRAWA RĘKA: ZMOTORYZOWANA PIŁA ŁAŃCUCHOWA z animowanymi zębami!
        const armR = new THREE.Group();
        armR.position.set(0.58, 0.74, 0.04);
        armR.rotation.x = -0.35;
        const bicepR = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.46, 8), primaryMat);
        bicepR.position.y = -0.23; bicepR.castShadow = true;
        armR.add(bicepR);

        const elbowR = new THREE.Group();
        elbowR.position.y = -0.46;
        elbowR.rotation.x = -0.55;
        const foreR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.38, 8), primaryMat);
        foreR.position.y = -0.19;
        elbowR.add(foreR);

        const chainsaw = new THREE.Group();
        chainsaw.position.set(0.04, -0.36, 0.20);
        chainsaw.rotation.x = Math.PI / 2 - 0.15;
        const engineBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.42), hazardMat);
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 6), rustMat);
        exhaust.position.set(0.12, 0.18, -0.05); exhaust.rotation.z = -0.35;
        const sawBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.92), common.gunMetal);
        sawBar.position.set(0, -0.02, 0.62);
        const sawTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.055, 10), common.gunMetal);
        sawTip.rotation.z = Math.PI / 2; sawTip.position.set(0, -0.02, 1.08);
        chainsaw.add(engineBox, exhaust, sawBar, sawTip);

        // Animowane zęby łańcucha krążące wzdłuż prowadnicy
        const toothGeo = new THREE.BoxGeometry(0.065, 0.055, 0.065);
        for (let t = 0; t < 10; t++) {
          const tooth = new THREE.Mesh(toothGeo, common.bone);
          chainsaw.add(tooth);
          rig.chainsawTeeth.push({ mesh: tooth, phase: t / 10 });
        }
        elbowR.add(chainsaw);
        armR.add(elbowR);
        torso.add(armR);
        rig.armR = armR; rig.elbowR = elbowR;

        // LEWA RĘKA: GRANATNIK BĘBNOWY
        const armL = new THREE.Group();
        armL.position.set(-0.58, 0.74, 0.04);
        armL.rotation.x = -0.45;
        const bicepL = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.46, 8), primaryMat);
        bicepL.position.y = -0.23; bicepL.castShadow = true;
        armL.add(bicepL);

        const elbowL = new THREE.Group();
        elbowL.position.y = -0.46;
        elbowL.rotation.x = -0.75;
        const foreL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.36, 8), primaryMat);
        foreL.position.y = -0.18;
        elbowL.add(foreL);

        const launcher = new THREE.Group();
        launcher.position.set(0, -0.34, 0.18);
        launcher.rotation.x = Math.PI / 2;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 10), common.gunMetal);
        drum.rotation.x = Math.PI / 2;
        const lBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.46, 10), rustMat);
        lBarrel.rotation.x = Math.PI / 2; lBarrel.position.z = 0.32;
        const muzzleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), common.glowAmber.clone());
        muzzleGlow.position.z = 0.56; muzzleGlow.visible = false;
        launcher.add(drum, lBarrel, muzzleGlow);
        elbowL.add(launcher);
        armL.add(elbowL);
        torso.add(armL);
        rig.armL = armL; rig.elbowL = elbowL; rig.muzzleGlow = muzzleGlow;
      }

      // =====================================================
      // 3. RYCERZ ŚMIERCI (KNIGHT) — Rogaty hełm, runiczna zbroja,
      //    falująca peleryna i jarzący się dwuręczny miecz
      // =====================================================
      else if (type === 'knight') {
        const hipY = 0.96;
        const legL = makeLeg(-0.22, hipY, 0.48, 0.48, 0.135, primaryMat, common.darkSteel, common.darkSteel, common.brass);
        const legR = makeLeg(0.22, hipY, 0.48, 0.48, 0.135, primaryMat, common.darkSteel, common.darkSteel, common.brass);
        bodyRoot.add(legL.hip, legR.hip);
        rig.legL = legL.hip; rig.kneeL = legL.knee;
        rig.legR = legR.hip; rig.kneeR = legR.knee;

        const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.24, 0.38), primaryMat);
        pelvis.position.y = hipY + 0.05;
        bodyRoot.add(pelvis);

        const torso = new THREE.Group();
        torso.position.y = hipY + 0.16;
        bodyRoot.add(torso);
        rig.torsoPivot = torso;

        // Runiczny napierśnik
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), primaryMat);
        chest.position.y = 0.38; chest.castShadow = true;
        torso.add(chest);

        // Falująca, wielosegmentowa postrzępiona peleryna na plecach!
        let capeParent = torso;
        let capeY = 0.68;
        let capeZ = -0.23;
        for (let s = 0; s < 3; s++) {
          const segPivot = new THREE.Group();
          segPivot.position.set(0, capeY, capeZ);
          const segMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66 - s * 0.05, 0.44, 0.04), common.capeRed);
          segMesh.position.y = -0.22;
          segPivot.add(segMesh);
          capeParent.add(segPivot);
          rig.capeSegments.push(segPivot);
          capeParent = segPivot;
          capeY = -0.42;
          capeZ = 0;
        }

        // Wielowarstwowe naramienniki z kolcami
        const spikeGeo = new THREE.ConeGeometry(0.05, 0.28, 6);
        for (const sx of [-0.46, 0.46]) {
          const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.46), primaryMat);
          p1.position.set(sx, 0.68, 0); p1.rotation.z = sx > 0 ? -0.28 : 0.28;
          const sp = new THREE.Mesh(spikeGeo, common.brass);
          sp.position.set(sx * 1.15, 0.88, 0); sp.rotation.z = sx > 0 ? -0.45 : 0.45;
          torso.add(p1, sp);
        }

        // Gotycki hełm wielki z zakrzywionymi rogami i świecącą szkarłatną szczeliną
        const head = new THREE.Group();
        head.position.set(0, 0.78, 0.02);
        torso.add(head);
        rig.headPivot = head;

        const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.42, 8), primaryMat);
        helm.position.y = 0.21; helm.castShadow = true;
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.18, 8), common.darkSteel);
        crown.position.y = 0.50;
        const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.08), common.glowRed);
        eyeSlit.position.set(0, 0.23, 0.18);
        head.add(helm, crown, eyeSlit);

        // Zakrzywione rogi na hełmie
        const hornGeo = new THREE.ConeGeometry(0.055, 0.46, 7);
        for (const sx of [-1, 1]) {
          const horn = new THREE.Mesh(hornGeo, common.bone);
          horn.position.set(sx * 0.24, 0.42, 0.04);
          horn.rotation.z = -sx * 0.68;
          horn.rotation.x = 0.25;
          head.add(horn);
        }

        // Lewa ręka z płytową tarczą naramienną
        const armL = new THREE.Group();
        armL.position.set(-0.46, 0.64, 0);
        const upL = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.40, 8), primaryMat);
        upL.position.y = -0.20;
        const elbowL = new THREE.Group();
        elbowL.position.y = -0.40; elbowL.rotation.x = -0.45;
        const faL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.36, 8), common.darkSteel);
        faL.position.y = -0.18;
        elbowL.add(faL); armL.add(upL, elbowL);
        torso.add(armL);
        rig.armL = armL; rig.elbowL = elbowL;

        // Prawa ręka z wielkim, jarzącym się mieczem runicznym
        const armR = new THREE.Group();
        armR.position.set(0.46, 0.64, 0);
        armR.rotation.x = -0.35;
        const upR = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.40, 8), primaryMat);
        upR.position.y = -0.20;
        const elbowR = new THREE.Group();
        elbowR.position.y = -0.40; elbowR.rotation.x = -0.65;
        const faR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.36, 8), common.darkSteel);
        faR.position.y = -0.18;
        elbowR.add(faR);

        const sword = new THREE.Group();
        sword.position.set(0, -0.34, 0.14);
        sword.rotation.x = Math.PI * 0.38;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 6), common.leather);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.10), common.brass);
        guard.position.y = 0.18;
        const bladeMat = common.bladeHot.clone();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.38, 0.045), bladeMat);
        blade.position.y = 0.88;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 4), bladeMat);
        tip.position.y = 1.68; tip.rotation.y = Math.PI / 4;
        sword.add(hilt, guard, blade, tip);
        elbowR.add(sword);
        armR.add(upR, elbowR);
        torso.add(armR);
        rig.armR = armR; rig.elbowR = elbowR; rig.swordBladeMat = bladeMat;
      }

      // =====================================================
      // 4. SZAMBLER (SHAMBLER) — Futrzana bestia bez oczu z paszczą pełną kłów,
      //    zakrwawionymi szponami i wyładowaniami błyskawic między łapami
      // =====================================================
      else {
        const hipY = 1.04;
        const legL = makeLeg(-0.38, hipY, 0.52, 0.52, 0.22, primaryMat, primaryMat, common.mawDark, primaryMat);
        const legR = makeLeg(0.38, hipY, 0.52, 0.52, 0.22, primaryMat, primaryMat, common.mawDark, primaryMat);
        bodyRoot.add(legL.hip, legR.hip);
        rig.legL = legL.hip; rig.kneeL = legL.knee;
        rig.legR = legR.hip; rig.kneeR = legR.knee;

        const torso = new THREE.Group();
        torso.position.y = hipY + 0.12;
        torso.rotation.x = 0.16;
        bodyRoot.add(torso);
        rig.torsoPivot = torso;

        // Ogromny futrzany tułów + grube kępy sierści na barach i plecach
        const chest = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), primaryMat);
        chest.position.y = 0.58; chest.scale.set(1.18, 1.15, 0.92); chest.castShadow = true;
        const hunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.50, 1), primaryMat);
        hunch.position.set(0, 1.02, -0.18); hunch.scale.set(1.32, 0.78, 0.96);
        torso.add(chest, hunch);

        // Bezoka głowa z szeroką, rozwartą paszczą pełną białych kłów!
        const head = new THREE.Group();
        head.position.set(0, 1.14, 0.24);
        torso.add(head);
        rig.headPivot = head;

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), primaryMat);
        dome.position.y = 0.22; dome.scale.set(1.06, 0.96, 1.08);
        const maw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.22), common.mawDark);
        maw.position.set(0, 0.12, 0.25);
        head.add(dome, maw);

        const fangGeo = new THREE.ConeGeometry(0.032, 0.13, 5);
        for (let f = -2; f <= 2; f++) {
          const topF = new THREE.Mesh(fangGeo, common.bone);
          topF.position.set(f * 0.088, 0.20, 0.34);
          topF.rotation.x = Math.PI;
          const botF = new THREE.Mesh(fangGeo, common.bone);
          botF.position.set(f * 0.082, 0.04, 0.33);
          head.add(topF, botF);
        }

        // Dwie potężne łapy z długimi, zakrwawionymi szponami
        const makeClawArm = (side) => {
          const arm = new THREE.Group();
          arm.position.set(side * 0.74, 0.92, 0.06);
          arm.rotation.x = -0.32;
          const sh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), primaryMat);
          const up = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.56, 8), primaryMat);
          up.position.y = -0.28; up.castShadow = true;
          arm.add(sh, up);

          const elbow = new THREE.Group();
          elbow.position.y = -0.56; elbow.rotation.x = -0.58;
          const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.52, 8), primaryMat);
          fa.position.y = -0.26;
          const paw = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), common.bloodClaw);
          paw.position.y = -0.54;
          elbow.add(fa, paw);

          const clawGeo = new THREE.ConeGeometry(0.038, 0.32, 6);
          for (const cx of [-0.09, 0, 0.09]) {
            const cl = new THREE.Mesh(clawGeo, common.bloodClaw);
            cl.position.set(cx, -0.70, 0.08);
            cl.rotation.x = Math.PI + 0.35;
            elbow.add(cl);
          }
          arm.add(elbow);
          return { arm, elbow };
        };

        const aL = makeClawArm(-1);
        const aR = makeClawArm(1);
        torso.add(aL.arm, aR.arm);
        rig.armL = aL.arm; rig.elbowL = aL.elbow;
        rig.armR = aR.arm; rig.elbowR = aR.elbow;

        // 3 zygzaki błyskawic między uniesionymi łapami podczas ładowania ataku!
        for (let k = 0; k < 3; k++) {
          const pts = [];
          for (let p = 0; p < 6; p++) pts.push(new THREE.Vector3());
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x80f2ff }));
          line.visible = false;
          torso.add(line);
          rig.lightningArcs.push(line);
        }
      }

      return rig;
    }

    // =========================================================
    // CZYTELNY PASEK HP Z NAZWĄ I BIAŁYM ŚLADEM OBRAŻEŃ
    // =========================================================
    _createHealthBar(name, yPos) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 56;
      const ctx = c.getContext('2d');
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;

      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        depthTest: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(0, yPos, 0);
      sprite.scale.set(1.75, 0.38, 1);

      return { canvas: c, ctx, tex, sprite, name, lastRatio: -1, lastTrail: -1 };
    }

    _redrawHealthBar(e) {
      const bar = e.hpBar;
      if (!bar) return;
      const ratio = THREE.MathUtils.clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
      const trail = THREE.MathUtils.clamp(e.displayHp / Math.max(1, e.maxHp), ratio, 1);

      if (Math.abs(ratio - bar.lastRatio) < 0.006 && Math.abs(trail - bar.lastTrail) < 0.006) return;
      bar.lastRatio = ratio;
      bar.lastTrail = trail;

      const ctx = bar.ctx;
      ctx.clearRect(0, 0, 256, 56);

      // Nazwa wroga nad paskiem
      ctx.font = 'bold 17px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(bar.name.toUpperCase(), 129, 15);
      ctx.fillStyle = '#eef4ff';
      ctx.fillText(bar.name.toUpperCase(), 128, 14);

      // Tło i ramka paska
      const bx = 18, by = 28, bw = 220, bh = 16;
      ctx.fillStyle = 'rgba(12, 16, 22, 0.86)';
      ctx.fillRect(bx, by, bw, bh);

      // Biały pasek opóźnionego spadku obrażeń
      if (trail > ratio) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.fillRect(bx + 2, by + 2, Math.round((bw - 4) * trail), bh - 4);
      }

      // Właściwy pasek HP (zmienia kolor na krytyczny poniżej 35%)
      ctx.fillStyle = ratio > 0.35 ? '#e8382c' : '#ff7b14';
      ctx.fillRect(bx + 2, by + 2, Math.round((bw - 4) * ratio), bh - 4);

      ctx.strokeStyle = 'rgba(220, 230, 245, 0.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);

      bar.tex.needsUpdate = true;
    }

    // =========================================================
    // OBRAŻENIA, FLINCH, ANIMACJA ŚMIERCI I ROZPAD (GIBS)
    // =========================================================
    damageEnemy(enemy, damage, onKill, knockDir = null) {
      if (!enemy || !enemy.alive) return;

      enemy.hp -= damage;
      enemy.flinchTimer = 0.22;
      enemy.hitFlashTimer = 0.12;
      enemy.recentHitTimer = 4.0;

      if (knockDir) {
        const force = enemy.type === 'shambler' ? 4.5 : (enemy.type === 'ogre' ? 6.5 : 9.0);
        enemy.vel.x += knockDir.x * force;
        enemy.vel.z += knockDir.z * force;
      }

      if (this.particles && this.particles.spawnBurst) {
        this.particles.spawnBurst(enemy.pos, 0xc81812, 7, 5.5);
      }

      if (enemy.hp <= 0) {
        const overkill = damage >= 52 || enemy.hp <= -32;
        this._killEnemy(enemy, onKill, overkill, knockDir);
      } else {
        this._redrawHealthBar(enemy);
      }
    }

    _killEnemy(e, onKill, overkill = false, knockDir = null) {
      if (!e.alive) return;
      e.alive = false;
      e.hp = 0;

      if (e.hpBar && e.hpBar.sprite) e.hpBar.sprite.visible = false;
      if (e.rig && e.rig.muzzleGlow) e.rig.muzzleGlow.visible = false;
      if (e.rig && e.rig.lightningArcs) {
        for (const l of e.rig.lightningArcs) l.visible = false;
      }

      if (overkill) {
        // Spektakularny rozpad na odbijające się kawałki (gibs)!
        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(e.pos, 0xb81410, 22, 9.5);
          this.particles.spawnBurst(e.pos, 0xffaa33, 10, 8.0);
        }
        this._spawnGibs(e, knockDir);
        this.scene.remove(e.mesh);
      } else {
        // Animacja przewrócenia się ciała na ziemię
        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(e.pos, 0x9c1410, 12, 6.0);
        }
        if (e.rig && e.rig.shadowDisc) e.rig.shadowDisc.visible = false;
        this.corpses.push({
          mesh: e.mesh,
          bodyRoot: e.rig.bodyRoot,
          fallDir: Math.random() > 0.5 ? 1 : -1,
          fallProgress: 0,
          life: 4.8,
          baseY: e.basePos.y
        });
      }

      if (onKill) onKill(e);
    }

    _spawnGibs(e, knockDir) {
      const common = this.assets.getCommonMaterials();
      const count = e.type === 'shambler' ? 10 : 7;
      const mats = [e.rig.primaryMat, common.bloodClaw, common.darkSteel];
      const baseOrigin = e.pos.clone();

      for (let i = 0; i < count; i++) {
        const size = 0.14 + Math.random() * 0.18;
        const geo = (i % 3 === 0)
          ? new THREE.DodecahedronGeometry(size, 0)
          : new THREE.BoxGeometry(size * 1.4, size * 0.85, size);
        const mesh = new THREE.Mesh(geo, mats[i % mats.length]);
        mesh.position.set(
          baseOrigin.x + (Math.random() - 0.5) * 0.6,
          baseOrigin.y + (Math.random() - 0.3) * 0.7,
          baseOrigin.z + (Math.random() - 0.5) * 0.6
        );
        mesh.castShadow = true;
        this.scene.add(mesh);

        const vx = (Math.random() - 0.5) * 10 + (knockDir ? knockDir.x * 5 : 0);
        const vy = 4.5 + Math.random() * 6.5;
        const vz = (Math.random() - 0.5) * 10 + (knockDir ? knockDir.z * 5 : 0);

        this.gibs.push({
          mesh,
          vel: new THREE.Vector3(vx, vy, vz),
          rotVel: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
          floorY: e.basePos.y + size * 0.5,
          life: 5.0
        });
      }
    }

    // =========================================================
    // SPRAWDZANIE LINII WZROKU (PRZECIWNIK NIE STRZELA PRZEZ ŚCIANY)
    // =========================================================
    _hasLineOfSight(fromPos, toPos) {
      if (!this.map || !this.map.colliders) return true;
      const dir = toPos.clone().sub(fromPos);
      const dist = dir.length();
      if (dist < 0.8) return true;
      const steps = Math.min(28, Math.max(4, Math.ceil(dist / 1.1)));
      const colliders = this.map.colliders;

      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const px = fromPos.x + dir.x * t;
        const py = fromPos.y + dir.y * t;
        const pz = fromPos.z + dir.z * t;
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          if (c.isRamp) continue;
          if (px > c.minX && px < c.maxX && py > c.minY && py < c.maxY && pz > c.minZ && pz < c.maxZ) {
            return false;
          }
        }
      }
      return true;
    }

    // =========================================================
    // ATAKI PRZECIWNIKÓW (STRZAŁ, GRANAT, SALWA OGNIA, BŁYSKAWICA)
    // =========================================================
    _executeAttack(e, playerPos, onPlayerDamage) {
      const origin = e.pos.clone().add(new THREE.Vector3(0, 0.15, 0));
      const target = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
      const dir = target.clone().sub(origin);
      const dist = dir.length() || 1;
      dir.divideScalar(dist);

      // Atak w zwarciu (piła Ogra, miecz Rycerza, szpony Szamblera)
      if (dist <= e.def.meleeRange + 0.5) {
        onPlayerDamage(Math.round(e.def.damage * 1.15), e.def.name);
        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(target, e.def.projColor, 10, 6);
        }
        return;
      }

      if (e.type === 'grunt') {
        // Krótka seria karabinowa (hitscan z rozrzutem)
        const spread = new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.08);
        const shotDir = dir.clone().add(spread).normalize();
        const end = origin.clone().addScaledVector(shotDir, Math.min(dist + 2, 34));
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(origin, end, 0xffbb44, 0.025, 0.11);
        }
        if (Math.random() < 0.72) {
          onPlayerDamage(e.def.damage, e.def.name);
        }
      } else if (e.type === 'ogre') {
        // Granat balistyczny z granatnika bębnowego
        const lobVel = dir.clone().multiplyScalar(19.5);
        lobVel.y += 4.2 + dist * 0.12;
        this._spawnProjectile(origin, lobVel, 0xff7722, e.def.damage, e.def.name, true, 0.22);
      } else if (e.type === 'knight') {
        // Wachlarz 3 ognistych kul z runicznego miecza!
        for (const yawOff of [-0.14, 0, 0.14]) {
          const dShot = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yawOff);
          this._spawnProjectile(origin, dShot.multiplyScalar(18.5), 0xff4414, e.def.damage, e.def.name, false, 0.20);
        }
      } else if (e.type === 'shambler') {
        // Potężna wiązka błyskawic (błękitny promień z losowym przeskokiem)
        if (this.particles && this.particles.spawnBeam) {
          const mid = origin.clone().lerp(target, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.9));
          this.particles.spawnBeam(origin, mid, 0x80f2ff, 0.09, 0.26);
          this.particles.spawnBeam(mid, target, 0xd8fbff, 0.08, 0.26);
        }
        onPlayerDamage(e.def.damage, e.def.name);
      }
    }

    _spawnProjectile(origin, vel, colorHex, damage, sourceName, hasGravity = false, radius = 0.2) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 8, 6),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      mesh.position.copy(origin);
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        pos: origin.clone(),
        vel: vel.clone(),
        colorHex,
        damage,
        sourceName,
        hasGravity,
        life: 3.5
      });
    }

    // =========================================================
    // GŁÓWNA PĘTLA AKTUALIZACJI PRZECIWNIKÓW, ANIMACJI, POCISKÓW I GIBSÓW
    // =========================================================
    update(dt, playerPos, onPlayerDamage, onWaveCleared, onEnemyKilled) {
      this.time += dt;
      const voidY = (this.map && typeof this.map.voidY === 'number') ? this.map.voidY : -20;

      let aliveCount = 0;

      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;

        // Sprawdzenie upadku w otchłań (np. mapa Kosmos)
        if (e.basePos.y < voidY) {
          e.alive = false;
          this.scene.remove(e.mesh);
          if (onEnemyKilled) onEnemyKilled(e, true);
          continue;
        }

        aliveCount++;

        // Opóźniony biały pasek obrażeń na HP barze
        if (e.displayHp > e.hp) {
          e.displayHp = Math.max(e.hp, e.displayHp - e.maxHp * 0.85 * dt);
          this._redrawHealthBar(e);
        }
        if (e.recentHitTimer > 0) e.recentHitTimer = Math.max(0, e.recentHitTimer - dt);

        // Dystans i wektor do gracza
        const toP = new THREE.Vector3(playerPos.x - e.basePos.x, 0, playerPos.z - e.basePos.z);
        const horizDist = toP.length();
        const totalDist = playerPos.distanceTo(e.basePos);
        const dirXZ = horizDist > 0.001 ? toP.clone().divideScalar(horizDist) : new THREE.Vector3(0, 0, 1);

        // Widoczność paska HP (z bliska lub tuż po trafieniu)
        if (e.hpBar && e.hpBar.sprite) {
          const showBar = totalDist < 32.0 || e.recentHitTimer > 0;
          e.hpBar.sprite.visible = showBar;
          if (showBar) {
            const fade = e.recentHitTimer > 0 ? 1.0 : THREE.MathUtils.clamp((32.0 - totalDist) / 8.0, 0, 1);
            e.hpBar.sprite.material.opacity = fade * 0.94;
          }
        }

        // Obrót twarzą do gracza
        const targetYaw = Math.atan2(dirXZ.x, dirXZ.z);
        let diffYaw = targetYaw - e.mesh.rotation.y;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        e.mesh.rotation.y += diffYaw * Math.min(1, dt * 8.5);

        // Ruch w stronę gracza + boczny strafe na optymalnym dystansie
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeDir *= -1;
          e.strafeTimer = 1.6 + Math.random() * 2.2;
        }

        const preferDist = e.type === 'grunt' ? 8.5 : (e.type === 'shambler' ? 9.5 : 4.5);
        const moveVec = new THREE.Vector3();
        if (!e.windingUp) {
          if (horizDist > preferDist) {
            moveVec.addScaledVector(dirXZ, e.def.speed);
          } else if (horizDist < preferDist * 0.55 && e.type === 'grunt') {
            moveVec.addScaledVector(dirXZ, -e.def.speed * 0.45);
          }
          if (horizDist < 16.0 && horizDist > 2.5) {
            const rightXZ = new THREE.Vector3(-dirXZ.z, 0, dirXZ.x);
            moveVec.addScaledVector(rightXZ, e.strafeDir * e.def.speed * 0.36);
          }
        }

        // Dodaj odrzut od trafień i wygaszaj go tarciem
        e.basePos.x += (moveVec.x + e.vel.x) * dt;
        e.basePos.z += (moveVec.z + e.vel.z) * dt;
        const damp = Math.pow(0.06, dt);
        e.vel.x *= damp;
        e.vel.z *= damp;

        e.pos.set(e.basePos.x, e.basePos.y + e.yOff, e.basePos.z);
        e.mesh.position.copy(e.basePos);

        // =====================================================
        // TELEGRAFOWANIE ATAKU I ODDANIE STRZAŁU
        // =====================================================
        if (e.attackCooldown > 0) e.attackCooldown -= dt;

        const eyeFrom = e.pos.clone().add(new THREE.Vector3(0, 0.25, 0));
        const eyeTo = playerPos.clone().add(new THREE.Vector3(0, 1.25, 0));
        const inRange = totalDist <= e.def.range;

        if (e.windingUp) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            e.windingUp = false;
            e.attackCooldown = e.def.fireRate * (0.85 + Math.random() * 0.3);
            if (e.rig.muzzleGlow) e.rig.muzzleGlow.visible = false;
            if (e.rig.lightningArcs) e.rig.lightningArcs.forEach((l) => { l.visible = false; });

            if (totalDist <= e.def.meleeRange + 0.6 || this._hasLineOfSight(eyeFrom, eyeTo)) {
              this._executeAttack(e, playerPos, onPlayerDamage);
            }
          }
        } else if (e.attackCooldown <= 0 && inRange && this._hasLineOfSight(eyeFrom, eyeTo)) {
          e.windingUp = true;
          e.windupTimer = e.windupDuration;
          e.pendingMelee = totalDist <= e.def.meleeRange;
        }

        // =====================================================
        // ANIMACJA SYLWETKI (DWUSTAWOWE NOGI, TUŁÓW, PIŁA, PELERYNA, BŁYSKAWICE)
        // =====================================================
        const speedNorm = Math.min(1, moveVec.length() / Math.max(0.1, e.def.speed));
        e.walkPhase += dt * (2.6 + speedNorm * 7.8);
        this._animateRig(e, dt, speedNorm);

        // Dym / iskry poniżej 35% HP (stan krytyczny)
        if (e.hp < e.maxHp * 0.35) {
          e.smokeTimer -= dt;
          if (e.smokeTimer <= 0) {
            e.smokeTimer = 0.28 + Math.random() * 0.22;
            if (this.particles && this.particles.spawnBurst) {
              const col = (e.type === 'grunt' || e.type === 'knight') ? 0xff8833 : 0x552222;
              this.particles.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), col, 2, 2.2);
            }
          }
        }
      }

      // Aktualizacja pocisków przeciwników
      this._updateProjectiles(dt, playerPos, onPlayerDamage);

      // Aktualizacja ciał po śmierci i odłamków (gibs)
      this._updateCorpsesAndGibs(dt);

      // Sprawdzenie wyczyszczenia fali
      if (aliveCount === 0 && this.enemies.length > 0 && !this.wavePending) {
        this.wavePending = true;
        this.waveTimer = 2.2;
      }
      if (this.wavePending) {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) {
          this.wavePending = false;
          this.enemies = [];
          if (onWaveCleared) onWaveCleared(this.wave + 1);
        }
      }
    }

    _animateRig(e, dt, speedNorm) {
      const rig = e.rig;
      const ph = e.walkPhase;
      const swing = Math.sin(ph) * 0.62 * speedNorm;
      const oppSwing = Math.sin(ph + Math.PI) * 0.62 * speedNorm;

      // Dwustawowy krok (udo + ugięcie kolana przy wymachu)
      if (rig.legL && rig.kneeL) {
        rig.legL.rotation.x = swing;
        rig.kneeL.rotation.x = Math.max(0, Math.sin(ph - 0.8)) * 0.65 * speedNorm;
      }
      if (rig.legR && rig.kneeR) {
        rig.legR.rotation.x = oppSwing;
        rig.kneeR.rotation.x = Math.max(0, Math.sin(ph + Math.PI - 0.8)) * 0.65 * speedNorm;
      }

      // Subtelne unoszenie ciała przy kroku + oddech w bezruchu
      rig.bodyRoot.position.y = Math.abs(Math.sin(ph)) * 0.07 * speedNorm + Math.sin(this.time * 2.4 + ph) * 0.015;

      // Flinch przy trafieniu + skręt tułowia przy biegu
      let flinchX = 0;
      if (e.flinchTimer > 0) {
        e.flinchTimer = Math.max(0, e.flinchTimer - dt);
        flinchX = -Math.sin((e.flinchTimer / 0.22) * Math.PI) * 0.32;
      }
      const baseLean = (e.type === 'ogre' || e.type === 'shambler') ? 0.16 : 0.04;
      if (rig.torsoPivot) {
        rig.torsoPivot.rotation.x = baseLean + flinchX;
        rig.torsoPivot.rotation.y = Math.sin(ph) * 0.12 * speedNorm;
      }

      // Błysk materiału przy trafieniu
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        if (rig.primaryMat && rig.primaryMat.emissive) {
          rig.primaryMat.emissive.setHex(0xffffff);
          rig.primaryMat.emissiveIntensity = 0.75;
        }
      } else if (rig.primaryMat && rig.primaryMat.emissive) {
        rig.primaryMat.emissive.setHex(rig.baseEmissiveHex);
        rig.primaryMat.emissiveIntensity = rig.baseEmissiveInt;
      }

      // Ukryj cień pod stopami, gdy wróg leci ze skoczni
      if (rig.shadowDisc) {
        rig.shadowDisc.visible = !e._aiAirVel;
      }

      // Animacje specyficzne dla klasy i telegrafowanie ataku
      const windFrac = e.windingUp ? (1 - e.windupTimer / Math.max(0.05, e.windupDuration)) : 0;

      if (e.type === 'grunt') {
        if (rig.armR) rig.armR.rotation.x = -0.55 - windFrac * 0.45 + oppSwing * 0.15;
        if (rig.armL) rig.armL.rotation.x = -0.35 + swing * 0.35;
        if (rig.muzzleGlow) {
          rig.muzzleGlow.visible = e.windingUp;
          if (e.windingUp) rig.muzzleGlow.scale.setScalar(0.7 + windFrac * 0.9);
        }
      } else if (e.type === 'ogre') {
        // Animowany łańcuch piły (przyspiesza podczas telegrafowania ataku!)
        const chainSpeed = e.windingUp ? 4.8 : 1.7;
        for (const tooth of rig.chainsawTeeth) {
          tooth.phase = (tooth.phase + dt * chainSpeed) % 1.0;
          const p = tooth.phase;
          let ty, tz;
          if (p < 0.45) {
            ty = 0.085;
            tz = 0.18 + (p / 0.45) * 0.92;
          } else if (p < 0.55) {
            const a = ((p - 0.45) / 0.10) * Math.PI;
            ty = Math.cos(a) * 0.085;
            tz = 1.10 + Math.sin(a) * 0.08;
          } else {
            ty = -0.085;
            tz = 1.10 - ((p - 0.55) / 0.45) * 0.92;
          }
          tooth.mesh.position.set(0, ty - 0.02, tz);
        }
        if (rig.armR) rig.armR.rotation.x = -0.35 - (e.pendingMelee ? windFrac * 0.95 : 0) + oppSwing * 0.22;
        if (rig.armL) rig.armL.rotation.x = -0.45 - (!e.pendingMelee ? windFrac * 0.65 : 0) + swing * 0.22;
        if (rig.muzzleGlow) {
          rig.muzzleGlow.visible = e.windingUp && !e.pendingMelee;
        }
      } else if (e.type === 'knight') {
        // Falująca peleryna na plecach
        for (let s = 0; s < rig.capeSegments.length; s++) {
          rig.capeSegments[s].rotation.x = 0.12 + speedNorm * 0.28 + Math.sin(this.time * 5.2 - s * 1.1) * (0.10 + speedNorm * 0.12);
        }
        // Uniesienie runicznego miecza i rozbłysk ostrza przed salwą
        if (rig.armR) rig.armR.rotation.x = -0.35 - windFrac * 1.35 + oppSwing * 0.22;
        if (rig.armL) rig.armL.rotation.x = swing * 0.35;
        if (rig.swordBladeMat) {
          rig.swordBladeMat.emissiveIntensity = e.windingUp ? (1.15 + windFrac * 2.2) : 1.15;
        }
      } else if (e.type === 'shambler') {
        if (e.windingUp) {
          // Unosi obie łapy wysoko i iskrzy błyskawicami między szponami!
          const lift = -0.32 - windFrac * 1.85;
          if (rig.armL) { rig.armL.rotation.x = lift; rig.armL.rotation.z = -0.35 * windFrac; }
          if (rig.armR) { rig.armR.rotation.x = lift; rig.armR.rotation.z = 0.35 * windFrac; }

          for (const line of rig.lightningArcs) {
            line.visible = true;
            const attr = line.geometry.attributes.position;
            const yArc = 1.45 + windFrac * 0.45;
            for (let k = 0; k < 6; k++) {
              const frac = k / 5;
              const lx = THREE.MathUtils.lerp(-0.62, 0.62, frac);
              const jitter = (k === 0 || k === 5) ? 0 : 0.24;
              attr.setXYZ(
                k,
                lx,
                yArc + (Math.random() - 0.5) * jitter,
                0.55 + (Math.random() - 0.5) * jitter
              );
            }
            attr.needsUpdate = true;
          }
        } else {
          if (rig.armL) { rig.armL.rotation.x = -0.32 + swing * 0.35; rig.armL.rotation.z = 0; }
          if (rig.armR) { rig.armR.rotation.x = -0.32 + oppSwing * 0.35; rig.armR.rotation.z = 0; }
          for (const line of rig.lightningArcs) line.visible = false;
        }
      }
    }

    _updateProjectiles(dt, playerPos, onPlayerDamage) {
      const colliders = (this.map && this.map.colliders) ? this.map.colliders : [];
      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.05, 0));

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        if (p.hasGravity) p.vel.y -= 18.5 * dt;

        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);

        let hit = false;
        if (p.pos.distanceTo(playerCenter) < 1.05) {
          onPlayerDamage(p.damage, p.sourceName);
          hit = true;
        }

        if (!hit) {
          for (let cIdx = 0; cIdx < colliders.length; cIdx++) {
            const c = colliders[cIdx];
            if (p.pos.x > c.minX && p.pos.x < c.maxX && p.pos.y > c.minY && p.pos.y < c.maxY && p.pos.z > c.minZ && p.pos.z < c.maxZ) {
              hit = true;
              break;
            }
          }
        }

        if (hit || p.life <= 0) {
          if (hit && this.particles && this.particles.spawnBurst) {
            this.particles.spawnBurst(p.pos, p.colorHex, 10, 6.5);
          }
          if (hit && p.hasGravity && p.pos.distanceTo(playerCenter) < 4.0) {
            const splash = Math.round(p.damage * (1 - p.pos.distanceTo(playerCenter) / 4.0));
            if (splash > 3) onPlayerDamage(splash, p.sourceName);
          }
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }

    _updateCorpsesAndGibs(dt) {
      // Przewracanie i stopniowe znikanie ciał
      for (let i = this.corpses.length - 1; i >= 0; i--) {
        const c = this.corpses[i];
        c.life -= dt;
        if (c.fallProgress < 1) {
          c.fallProgress = Math.min(1, c.fallProgress + dt * 3.1);
          const ease = 1 - Math.pow(1 - c.fallProgress, 3);
          c.bodyRoot.rotation.x = -ease * (Math.PI * 0.48);
          c.bodyRoot.rotation.z = c.fallDir * ease * 0.22;
          c.bodyRoot.position.y = ease * 0.22;
        } else if (c.life < 1.2) {
          c.mesh.position.y -= dt * 0.55;
        }
        if (c.life <= 0) {
          this.scene.remove(c.mesh);
          this.corpses.splice(i, 1);
        }
      }

      // Fizyka odbijających się kawałków (gibs)
      for (let i = this.gibs.length - 1; i >= 0; i--) {
        const g = this.gibs[i];
        g.life -= dt;
        g.vel.y -= 24.0 * dt;
        g.mesh.position.addScaledVector(g.vel, dt);
        g.mesh.rotation.x += g.rotVel.x * dt;
        g.mesh.rotation.y += g.rotVel.y * dt;
        g.mesh.rotation.z += g.rotVel.z * dt;

        if (g.mesh.position.y < g.floorY) {
          g.mesh.position.y = g.floorY;
          g.vel.y = Math.abs(g.vel.y) * 0.38;
          g.vel.x *= 0.65;
          g.vel.z *= 0.65;
          g.rotVel.multiplyScalar(0.65);
        }
        if (g.life < 1.0) {
          g.mesh.scale.setScalar(Math.max(0.01, g.life));
        }
        if (g.life <= 0) {
          this.scene.remove(g.mesh);
          this.gibs.splice(i, 1);
        }
      }
    }
  }

  Quake.EnemyManager = EnemyManager;
})();
