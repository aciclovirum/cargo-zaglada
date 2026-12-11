(function () {
  window.Quake = window.Quake || {};

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      if (this.canvas) {
        this.canvas.style.filter = '';
      }
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;

      const savedLight = parseFloat(localStorage.getItem('cargo_light_strength'));
      this.lightStrength = Number.isFinite(savedLight) ? THREE.MathUtils.clamp(savedLight, 0.10, 2.00) : 0.85;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x1f0d09, 0.014);

      this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.1, 360);
      this.scene.add(this.camera);

      // Oświetlenie globalne (wartości bazowe zależne od mapy)
      this.baseHemiIntensity = 0.95;
      this.baseDirIntensity = 0.90;
      this.mapLights = [];
      this.navGrid = null;
      this.navFlow = null;
      this.navFlowTimer = 0;

      this.hemiLight = new THREE.HemisphereLight(0xffcca3, 0x3d2116, this.baseHemiIntensity);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xffcf9e, this.baseDirIntensity);
      this.dirLight.position.set(38, 60, 28);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(2048, 2048);
      this.dirLight.shadow.bias = -0.0005;
      this.dirLight.shadow.normalBias = 0.04;
      this.dirLight.shadow.camera.near = 5;
      this.dirLight.shadow.camera.far = 180;
      const d = 75;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.scene.add(this.dirLight);

      // Mapa odbić środowiskowych (IBL / PMREMGenerator -> scene.environment)
      this.pmremGenerator = null;
      this.envRT = null;
      if (THREE.PMREMGenerator) {
        try {
          this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
          this.pmremGenerator.compileEquirectangularShader();
        } catch (e) {
          this.pmremGenerator = null;
        }
      }

      // Taktyczna latarka pod klawiszem F (THREE.SpotLight przypięty do kamery)
      this.flashlightOn = false;
      this.flashlightTarget = new THREE.Object3D();
      this.flashlightTarget.position.set(0, -0.04, -12);
      this.camera.add(this.flashlightTarget);
      this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 48, Math.PI * 0.22, 0.48, 1.25);
      this.flashlight.position.set(0.14, -0.12, -0.10);
      this.flashlight.target = this.flashlightTarget;
      this.camera.add(this.flashlight);

      // Post-processing HDR (UnrealBloomPass + końcowy ShaderPass: winieta, aberracja, tryb Retro)
      this.composer = null;
      this.bloomPass = null;
      this.postPass = null;
      this.bloomEnabled = true;
      this.currentQuality = 'high';
      this.chromaSpike = 0;
      this.hurtVignette = 0;
      this.crosshairSpread = 0;
      this.damageArcs = [];
      this.bloodDecals = [];
      this._bloodTex = null;
      this._initPostProcessing();

      // Atmosfera (żar nad lawą / pył kosmiczny / lekki śnieg na blokowisku)
      this.atmosphere = null;
      this.atmoSprite = this._createGlowSprite();
      this.snowSprite = this._createSnowSprite();

      // Podsystemy
      this.tex = new Quake.TextureFactory();
      this.audio = new Quake.AudioEngine();

      this.currentMapId = Quake.CONFIG.DEFAULT_MAP;
      this.skyDome = null;
      this.map = null;

      this.physics = new Quake.PhysicsWorld(null);
      this.particles = new Quake.ParticleSystem(this.scene);
      this.weapons = new Quake.WeaponSystem(this.scene, this.camera, this.physics, this.particles, this.audio);
      this.enemies = new Quake.EnemyManager(this.scene, null, this.physics, this.particles, this.audio);

      this._loadMap(this.currentMapId);

      this.remotePlayers = new Map();
      this.network = new Quake.NetworkManager({
        onStatus: (txt) => { document.getElementById('net-status').textContent = 'Status sieci: ' + txt; },
        onRosterUpdate: (players, limit, hostMapId) => {
          if (hostMapId && hostMapId !== this.currentMapId) {
            this._loadMap(hostMapId);
            document.getElementById('select-map').value = hostMapId;
            this._updateMapDesc(hostMapId);
            this._respawnPlayer();
            this._pushFeed(`Arena zsynchronizowana z Hostem: ${Quake.CONFIG.MAPS[hostMapId].name}`);
          }
          this._updateScoreboard(players, limit);
        },
        onRemoteState: (msg) => this._onRemoteState(msg),
        onRemoteShoot: (msg) => this._onRemoteShoot(msg),
        onLocalDamaged: (dmg, attackerId) => this._takeDamage(dmg, attackerId, true),
        onBarrelExplode: (idx) => this._detonateBarrel(idx, false),
        onPeerLeave: (peerId) => {
          const rp = this.remotePlayers.get(peerId);
          if (rp) {
            rp.dispose();
            this.remotePlayers.delete(peerId);
          }
        },
        onFeed: (text) => this._pushFeed(text),
        onVictory: (winnerNick, score) => this._showVictory(winnerNick, score),
        onRematch: () => this._handleRematch()
      });

      // Stan gracza i rozgrywki
      this.mode = 'none';
      this.isPlaying = false;
      this.paused = false;
      this.roundOver = false;

      this.profile = {
        nick: 'Ranger',
        color: Quake.CONFIG.ARMOR_COLORS[0].hex
      };

      this.player = {
        pos: new THREE.Vector3(0, 0.1, -28),
        vel: new THREE.Vector3(),
        yaw: 0,
        pitch: 0,
        hp: 100,
        armor: 50,
        score: 0,
        deaths: 0,
        alive: true,
        respawnTimer: 0,
        quadTimer: 0,
        grounded: false,
        walkBob: 0,
        lavaCooldown: 0,
        jumpPadTimer: 0
      };

      this.keys = {};
      this.mouseDown = false;
      this.sensitivity = 1.0;
      this.netSyncTimer = 0;

      this._initUI();
      this._bindEvents();
      this._respawnPlayer();

      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _collectMapLights() {
      this.mapLights = [];
      if (!this.map || !this.map.group) return;
      this.map.group.traverse((obj) => {
        if (obj.isLight) {
          obj.userData.baseIntensity = obj.intensity;
          this.mapLights.push(obj);
        }
      });
    }

    setLightStrength(val) {
      const parsed = parseFloat(val);
      if (!Number.isFinite(parsed)) return;
      this.lightStrength = THREE.MathUtils.clamp(parsed, 0.10, 2.00);

      // Skalowanie świateł globalnych (HemisphereLight + DirectionalLight)
      if (this.hemiLight) {
        this.hemiLight.intensity = this.baseHemiIntensity * this.lightStrength;
      }
      if (this.dirLight) {
        this.dirLight.intensity = this.baseDirIntensity * this.lightStrength;
      }

      // Skalowanie wszystkich świateł punktowych (PointLight) na aktualnej mapie
      for (const light of this.mapLights) {
        const base = typeof light.userData.baseIntensity === 'number' ? light.userData.baseIntensity : 1.0;
        light.intensity = base * this.lightStrength;
      }

      const label = document.getElementById('light-val');
      if (label) {
        label.textContent = Math.round(this.lightStrength * 100) + '%';
      }
      const slider = document.getElementById('input-light');
      if (slider && slider.value !== this.lightStrength.toFixed(2)) {
        slider.value = this.lightStrength.toFixed(2);
      }
      try {
        localStorage.setItem('cargo_light_strength', this.lightStrength.toFixed(2));
      } catch (e) {}
    }

    // =========================================================
    // ZAAWANSOWANA NAWIGACJA AI PRZECIWNIKÓW (FLOW FIELD + PIĘTRA + SKOCZNIE + KOLIZJE)
    // =========================================================
    _buildNavGrid() {
      this.navGrid = null;
      this.navFlow = null;
      this.navFlowTimer = 0;
      if (!this.map || !this.map.colliders) return;

      const mapSize = this.map.mapSize || 160;
      const half = mapSize * 0.5;
      const cell = 2.5;
      const n = Math.ceil(mapSize / cell);
      const colliders = this.map.colliders;
      const walkable = new Uint8Array(n * n);

      for (let gz = 0; gz < n; gz++) {
        for (let gx = 0; gx < n; gx++) {
          const wx = -half + (gx + 0.5) * cell;
          const wz = -half + (gz + 0.5) * cell;
          const blocked = this._isEnemySpotBlocked(wx, 0.0, wz, 0.72, colliders);
          const hasFloor = this._hasGroundNear(wx, 0.0, wz, colliders);
          walkable[gz * n + gx] = (!blocked && hasFloor) ? 1 : 0;
        }
      }

      // Wyznacz wejścia na rampy dla nawigacji wielopoziomowej
      const rampNodes = [];
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.isRamp) continue;
        const cx = (c.minX + c.maxX) * 0.5;
        const cz = (c.minZ + c.maxZ) * 0.5;
        let lowX = cx, lowZ = cz, highX = cx, highZ = cz;
        if (c.rampAxis === 'x') {
          lowX = c.rampDir > 0 ? (c.minX - 1.0) : (c.maxX + 1.0);
          highX = c.rampDir > 0 ? (c.maxX + 1.0) : (c.minX - 1.0);
        } else {
          lowZ = c.rampDir > 0 ? (c.minZ - 1.0) : (c.maxZ + 1.0);
          highZ = c.rampDir > 0 ? (c.maxZ + 1.0) : (c.minZ - 1.0);
        }
        rampNodes.push({
          lowX, lowY: c.minY, lowZ,
          highX, highY: c.maxY, highZ,
          collider: c
        });
      }

      this.navGrid = {
        half, cell, n, walkable, rampNodes,
        dist: new Int16Array(n * n),
        queueX: new Int16Array(n * n),
        queueZ: new Int16Array(n * n)
      };
    }

    _hasGroundNear(px, py, pz, colliders) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (px >= c.minX - 0.1 && px <= c.maxX + 0.1 && pz >= c.minZ - 0.1 && pz <= c.maxZ + 0.1) {
          if (c.isRamp) {
            if (py >= c.minY - 1.2 && py <= c.maxY + 1.2) return true;
          } else if (c.maxY >= py - 1.8 && c.maxY <= py + 0.65) {
            return true;
          }
        }
      }
      return false;
    }

    _findEnemyGroundY(px, py, pz, colliders) {
      let bestY = -Infinity;
      const probeTop = py + 0.60;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (px >= c.minX - 0.18 && px <= c.maxX + 0.18 && pz >= c.minZ - 0.18 && pz <= c.maxZ + 0.18) {
          if (c.isRamp) {
            const t = c.rampAxis === 'x'
              ? THREE.MathUtils.clamp((px - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1)
              : THREE.MathUtils.clamp((pz - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            const ry = c.rampDir > 0 ? c.minY + t * (c.maxY - c.minY) : c.maxY - t * (c.maxY - c.minY);
            if (ry <= probeTop + 0.25 && ry > bestY) {
              bestY = ry;
            }
          } else if (c.maxY <= probeTop && c.maxY > bestY) {
            bestY = c.maxY;
          }
        }
      }
      return bestY;
    }

    _worldToNavCell(wx, wz) {
      const g = this.navGrid;
      const gx = THREE.MathUtils.clamp(Math.floor((wx + g.half) / g.cell), 0, g.n - 1);
      const gz = THREE.MathUtils.clamp(Math.floor((wz + g.half) / g.cell), 0, g.n - 1);
      return [gx, gz];
    }

    _updateNavFlowField(dt) {
      if (!this.navGrid || !this.map || !this.map.colliders) return;
      this.navFlowTimer -= dt;
      if (this.navFlowTimer > 0 && this.navFlow) return;
      this.navFlowTimer = 0.24;

      const g = this.navGrid;
      const n = g.n;
      const dist = g.dist;
      const walkable = g.walkable;
      const colliders = this.map.colliders;
      dist.fill(-1);

      const qx = g.queueX;
      const qz = g.queueZ;
      let head = 0, tail = 0;

      const seedPoint = (wx, wz) => {
        const [gx, gz] = this._worldToNavCell(wx, wz);
        const idx = gz * n + gx;
        if (dist[idx] === -1) {
          dist[idx] = 0;
          qx[tail] = gx;
          qz[tail] = gz;
          tail++;
        }
      };

      const py = this.player.pos.y;
      if (py > 2.3) {
        // Gracz jest na balkonie, dachu lub podeście — kieruj wrogów z parteru do skoczni i wejść na rampy w górę
        if (this.map.jumpPads) {
          for (const jp of this.map.jumpPads) {
            if (jp.y >= -1.0 && jp.y <= 1.2) seedPoint(jp.x, jp.z);
          }
        }
        for (const r of g.rampNodes) {
          if (r.lowY >= -0.6 && r.lowY <= 0.8 && r.highY >= 1.2) seedPoint(r.lowX, r.lowZ);
        }
        seedPoint(this.player.pos.x, this.player.pos.z);
      } else if (py < -2.3) {
        // Gracz jest w piwnicy — kieruj wrogów z parteru do zejść w dół
        for (const r of g.rampNodes) {
          if (r.highY >= -0.6 && r.highY <= 0.8 && r.lowY <= -2.0) seedPoint(r.highX, r.highZ);
        }
        seedPoint(this.player.pos.x, this.player.pos.z);
      } else {
        seedPoint(this.player.pos.x, this.player.pos.z);
      }

      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < tail) {
        const cx = qx[head];
        const cz = qz[head];
        head++;
        const cd = dist[cz * n + cx];
        const cwx = -g.half + (cx + 0.5) * g.cell;
        const cwz = -g.half + (cz + 0.5) * g.cell;

        for (let d = 0; d < 4; d++) {
          const nx = cx + dirs[d][0];
          const nz = cz + dirs[d][1];
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
          const idx = nz * n + nx;
          if (dist[idx] !== -1 || !walkable[idx]) continue;
          const nwx = -g.half + (nx + 0.5) * g.cell;
          const nwz = -g.half + (nz + 0.5) * g.cell;
          // Sprawdź środek krawędzi, żeby przepływ nie przechodził przez cienką ścianę
          if (this._isEnemySpotBlocked((cwx + nwx) * 0.5, 0.0, (cwz + nwz) * 0.5, 0.45, colliders)) continue;
          dist[idx] = cd + 1;
          qx[tail] = nx;
          qz[tail] = nz;
          tail++;
        }
      }
      this.navFlow = dist;
    }

    _isSegmentClearForEnemy(x0, y, z0, x1, z1, r, colliders) {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(2, Math.ceil(dist / 0.65));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        if (this._isEnemySpotBlocked(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, r, colliders)) {
          return false;
        }
      }
      return true;
    }

    _snapshotEnemyPositions() {
      const snap = new Map();
      if (!this.enemies || !this.enemies.enemies) return snap;
      for (const e of this.enemies.enemies) {
        if (e && e.alive && e.basePos) {
          snap.set(e, {
            x: e.basePos.x,
            y: e.basePos.y,
            z: e.basePos.z,
            yOff: e.pos ? (e.pos.y - e.basePos.y) : 1.0
          });
        }
      }
      return snap;
    }

    _isEnemySpotBlocked(px, py, pz, r, colliders) {
      const stepH = 0.55;
      const enemyH = 1.75;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.isRamp) continue;
        if (px + r > c.minX && px - r < c.maxX && pz + r > c.minZ && pz - r < c.maxZ) {
          if (py + stepH < c.maxY && py + enemyH > c.minY + 0.05) {
            return true;
          }
        }
      }
      return false;
    }

    _resolveSingleEnemyAgainstColliders(pos, r, colliders) {
      const stepH = 0.55;
      const enemyH = 1.75;
      let hit = false;
      let hitNX = 0;
      let hitNZ = 0;

      for (let iter = 0; iter < 3; iter++) {
        let iterHit = false;
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          if (pos.x + r <= c.minX || pos.x - r >= c.maxX || pos.z + r <= c.minZ || pos.z - r >= c.maxZ) {
            continue;
          }

          if (c.isRamp) {
            let t = 0;
            if (c.rampAxis === 'x') {
              t = THREE.MathUtils.clamp((pos.x - c.minX) / Math.max(0.001, c.maxX - c.minX), 0, 1);
            } else {
              t = THREE.MathUtils.clamp((pos.z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ), 0, 1);
            }
            const rampY = c.rampDir > 0
              ? c.minY + t * (c.maxY - c.minY)
              : c.maxY - t * (c.maxY - c.minY);

            if (c.openUnderneath && pos.y + enemyH <= rampY - 0.15) continue;
            if (pos.y >= rampY - 0.95 && pos.y <= rampY + 0.55) {
              if (rampY > pos.y) pos.y = rampY;
              continue;
            }
            if (c.openUnderneath) continue;
            if (pos.y + stepH >= rampY) continue;
          }

          if (pos.y + enemyH <= c.minY + 0.05) continue;
          if (pos.y >= c.maxY - 0.02) continue;

          if (c.maxY - pos.y <= stepH && c.maxY > pos.y) {
            pos.y = c.maxY;
            continue;
          }

          const penL = (pos.x + r) - c.minX;
          const penR = c.maxX - (pos.x - r);
          const penF = (pos.z + r) - c.minZ;
          const penB = c.maxZ - (pos.z - r);
          const minXPen = Math.min(penL, penR);
          const minZPen = Math.min(penF, penB);

          if (minXPen < minZPen) {
            if (penL < penR) { pos.x = c.minX - r; hitNX -= 1; }
            else { pos.x = c.maxX + r; hitNX += 1; }
          } else {
            if (penF < penB) { pos.z = c.minZ - r; hitNZ -= 1; }
            else { pos.z = c.maxZ + r; hitNZ += 1; }
          }
          hit = true;
          iterHit = true;
        }
        if (!iterHit) break;
      }

      return { hit, hitNX, hitNZ };
    }

    _pickFlowWaypoint(ex, ey, ez, r, colliders) {
      if (!this.navGrid || !this.navFlow) return null;
      // Pole przepływu działa na głównym poziomie podwórka (Y blisko 0)
      if (ey < -1.6 || ey > 1.8) return null;

      const g = this.navGrid;
      const n = g.n;
      const flow = this.navFlow;
      const [gx, gz] = this._worldToNavCell(ex, ez);
      const curDist = flow[gz * n + gx];
      if (curDist === 0) return null;

      let bestD = curDist >= 0 ? curDist : 99999;
      let bestX = null;
      let bestZ = null;

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
          const dVal = flow[nz * n + nx];
          if (dVal < 0 || dVal >= bestD) continue;
          const nwx = -g.half + (nx + 0.5) * g.cell;
          const nwz = -g.half + (nz + 0.5) * g.cell;
          if (this._isSegmentClearForEnemy(ex, ey, ez, nwx, nwz, r * 0.78, colliders)) {
            bestD = dVal;
            bestX = nwx;
            bestZ = nwz;
          }
        }
      }
      return bestX !== null ? { x: bestX, z: bestZ } : null;
    }

    _pickVerticalTarget(e) {
      const dy = this.player.pos.y - e.basePos.y;
      if (Math.abs(dy) < 2.3) return null;

      let bestPt = null;
      let bestScore = Infinity;

      // Jeśli gracz jest wyżej -> sprawdź skocznie i wejścia ramp na poziomie wroga
      if (dy > 2.3) {
        if (this.map.jumpPads) {
          for (const jp of this.map.jumpPads) {
            if (Math.abs(jp.y - e.basePos.y) < 1.5) {
              const d = Math.hypot(jp.x - e.basePos.x, jp.z - e.basePos.z);
              if (d < 48 && d < bestScore) {
                bestScore = d;
                bestPt = { x: jp.x, z: jp.z, isPad: true };
              }
            }
          }
        }
        if (this.navGrid && this.navGrid.rampNodes) {
          for (const r of this.navGrid.rampNodes) {
            if (Math.abs(r.lowY - e.basePos.y) < 1.5 && r.highY > e.basePos.y + 1.0) {
              const d = Math.hypot(r.lowX - e.basePos.x, r.lowZ - e.basePos.z);
              if (d < 52 && d < bestScore) {
                bestScore = d;
                bestPt = { x: r.lowX, z: r.lowZ, isPad: false };
              }
            }
          }
        }
      } else if (dy < -2.3 && this.navGrid && this.navGrid.rampNodes) {
        // Gracz jest niżej (np. w piwnicy) -> szukaj górnego wejścia rampy w dół
        for (const r of this.navGrid.rampNodes) {
          if (Math.abs(r.highY - e.basePos.y) < 1.5 && r.lowY < e.basePos.y - 1.0) {
            const d = Math.hypot(r.highX - e.basePos.x, r.highZ - e.basePos.z);
            if (d < 52 && d < bestScore) {
              bestScore = d;
              bestPt = { x: r.highX, z: r.highZ, isPad: false };
            }
          }
        }
      }
      return bestPt;
    }

    _resolveEnemyCollisions(dt, prevSnap) {
      if (!this.map || !this.map.colliders || !this.enemies || !this.enemies.enemies) return;
      this._updateNavFlowField(dt);

      const colliders = this.map.colliders;
      const list = this.enemies.enemies;
      const halfBound = ((this.map.mapSize || 160) * 0.5) - 1.2;
      const isKosmos = this.currentMapId === 'kosmos';
      const G = 26.0;

      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || !e.alive || !e.basePos) continue;

        const r = Math.max(0.45, Math.min(1.02, (e.radius || 0.65) * 0.84));
        const prev = prevSnap.get(e);
        const yOff = prev ? prev.yOff : (e.pos ? (e.pos.y - e.basePos.y) : 1.0);
        e._cachedYOff = yOff;

        // 0. Lot wroga po wybiciu ze skoczni (paraboliczna trajektoria aż do lądowania)
        if (e._aiAirVel) {
          e._aiAirVel.y -= G * dt;
          e.basePos.x = (prev ? prev.x : e.basePos.x) + e._aiAirVel.x * dt;
          e.basePos.y = (prev ? prev.y : e.basePos.y) + e._aiAirVel.y * dt;
          e.basePos.z = (prev ? prev.z : e.basePos.z) + e._aiAirVel.z * dt;

          const gY = this._findEnemyGroundY(e.basePos.x, e.basePos.y, e.basePos.z, colliders);
          if (e._aiAirVel.y <= 0 && gY > -Infinity && e.basePos.y <= gY + 0.12) {
            e.basePos.y = gY;
            e._aiAirVel = null;
          } else if (e.basePos.y < (this.map.voidY || -20)) {
            e._aiAirVel = null;
          }
          continue;
        }

        const startX = prev ? prev.x : e.basePos.x;
        const startY = prev ? prev.y : e.basePos.y;
        const startZ = prev ? prev.z : e.basePos.z;
        const rawDX = e.basePos.x - startX;
        const rawDZ = e.basePos.z - startZ;
        const rawSpeed = Math.hypot(rawDX, rawDZ);

        // 1. Sprawdź czy wróg stanął na skoczni kierunkowej, gdy gracz jest wyżej (lub w pogoni)
        if (this.map.jumpPads && this.player.pos.y - startY > 1.8) {
          let launched = false;
          for (const jp of this.map.jumpPads) {
            if (Math.hypot(startX - jp.x, startZ - jp.z) < 1.65 && Math.abs(startY - jp.y) < 1.35) {
              e._aiAirVel = new THREE.Vector3(jp.boostX || 0, jp.boostY || 18, jp.boostZ || 0);
              e.basePos.set(jp.x, jp.y + 0.25, jp.z);
              launched = true;
              break;
            }
          }
          if (launched) continue;
        }

        // 2. Wybór inteligentnego kierunku marszu (Flow Field + przejścia między piętrami + omijanie przeszkód)
        const distToPlayer = Math.hypot(this.player.pos.x - startX, this.player.pos.z - startZ);
        let desiredDX = rawDX;
        let desiredDZ = rawDZ;

        if (rawSpeed > 0.004 && distToPlayer > 2.4) {
          // Zegarek wykrywający zaklinowanie (co 0.65 s sprawdza realny postęp)
          e._stuckTimer = (e._stuckTimer || 0) + dt;
          if (e._anchorX === undefined) { e._anchorX = startX; e._anchorZ = startZ; }
          if (e._stuckTimer >= 0.65) {
            const prog = Math.hypot(startX - e._anchorX, startZ - e._anchorZ);
            e._anchorX = startX;
            e._anchorZ = startZ;
            e._stuckTimer = 0;
            if (prog < 0.45 && distToPlayer > 3.6) {
              e._steerBias = -(e._steerBias || 1);
              // Wybierz najbardziej otwarty kierunek ucieczki z 8 azymutów
              let bestA = 0, bestClear = -1;
              for (let k = 0; k < 8; k++) {
                const ang = k * (Math.PI / 4);
                const cx = Math.cos(ang), cz = Math.sin(ang);
                let cl = 0;
                for (const dProbe of [1.2, 2.4, 3.6, 4.8]) {
                  const px = startX + cx * dProbe;
                  const pz = startZ + cz * dProbe;
                  if (this._isEnemySpotBlocked(px, startY, pz, r, colliders)) break;
                  if (isKosmos && !this._hasGroundNear(px, startY, pz, colliders)) break;
                  cl = dProbe;
                }
                if (cl > bestClear) { bestClear = cl; bestA = ang; }
              }
              e._escapeDX = Math.cos(bestA);
              e._escapeDZ = Math.sin(bestA);
              e._escapeTimer = 1.15;
            }
          }

          if (e._escapeTimer > 0) {
            e._escapeTimer = Math.max(0, e._escapeTimer - dt);
            desiredDX = e._escapeDX * rawSpeed;
            desiredDZ = e._escapeDZ * rawSpeed;
          } else {
            // Czy bezpośrednia linia do gracza (na tym samym piętrze) jest czysta?
            const sameFloor = Math.abs(this.player.pos.y - startY) < 2.2;
            const directClear = sameFloor && distToPlayer < 14.0 &&
              this._isSegmentClearForEnemy(startX, startY, startZ, this.player.pos.x, this.player.pos.z, r * 0.9, colliders);

            if (!directClear) {
              // Najpierw spróbuj globalnego Flow Field (idealnie obchodzi budynki, auta, płoty i pułapki)
              let navGoal = this._pickFlowWaypoint(startX, startY, startZ, r, colliders);
              if (!navGoal) {
                // Jeśli wróg jest na piętrze / dachu / w piwnicy -> szukaj najbliższej rampy lub skoczni
                navGoal = this._pickVerticalTarget(e);
              }

              const goalX = navGoal ? navGoal.x : this.player.pos.x;
              const goalZ = navGoal ? navGoal.z : this.player.pos.z;
              const gdx = goalX - startX;
              const gdz = goalZ - startZ;
              const gLen = Math.hypot(gdx, gdz) || 1;
              const baseAng = Math.atan2(gdz, gdx);

              // Lokalny wachlarz sond (whisker steering) dla płynnego omijania aut, słupów i skrzynek
              const bias = e._steerBias || (e._steerBias = (i % 2 === 0 ? 1 : -1));
              const candDegs = [0, 26, -26, 55, -55, 88, -88, 125, -125];
              let bestScore = -1e9;
              let bestDirX = gdx / gLen;
              let bestDirZ = gdz / gLen;

              for (let cIdx = 0; cIdx < candDegs.length; cIdx++) {
                const deg = candDegs[cIdx];
                const rad = baseAng + deg * (Math.PI / 180);
                const cdx = Math.cos(rad);
                const cdz = Math.sin(rad);

                let clearDist = 0;
                for (const dProbe of [1.1, 2.2, 3.4]) {
                  const px = startX + cdx * dProbe;
                  const pz = startZ + cdz * dProbe;
                  if (this._isEnemySpotBlocked(px, startY, pz, r * 0.92, colliders)) break;
                  if (isKosmos && !this._hasGroundNear(px, startY, pz, colliders)) break;
                  clearDist = dProbe;
                }
                const align = Math.cos(deg * (Math.PI / 180));
                const biasBonus = (deg * bias > 0) ? 0.22 : 0.0;
                const score = clearDist * 2.1 + align * 2.6 + biasBonus;
                if (score > bestScore) {
                  bestScore = score;
                  bestDirX = cdx;
                  bestDirZ = cdz;
                }
              }

              desiredDX = bestDirX * rawSpeed;
              desiredDZ = bestDirZ * rawSpeed;
            }
          }
        }

        // 3. Zastosuj docelowy krok z podkrokami przeciw przenikaniu cienkich ścian
        const moveLen = Math.hypot(desiredDX, desiredDZ);
        const steps = moveLen > 0.25 ? Math.min(4, Math.ceil(moveLen / 0.25)) : 1;
        e.basePos.x = startX;
        e.basePos.z = startZ;

        let hitAny = false;
        let sumNX = 0;
        let sumNZ = 0;
        for (let s = 0; s < steps; s++) {
          e.basePos.x += desiredDX / steps;
          e.basePos.z += desiredDZ / steps;
          const res = this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
          if (res.hit) {
            hitAny = true;
            sumNX += res.hitNX;
            sumNZ += res.hitNZ;
          }
        }

        if (hitAny && e.vel) {
          if (sumNX !== 0 && e.vel.x * sumNX < 0) e.vel.x = 0;
          if (sumNZ !== 0 && e.vel.z * sumNZ < 0) e.vel.z = 0;
        }

        // 4. Płynna grawitacja i trzymanie podłoża (zejście z ramp, fontanny, progów)
        const groundY = this._findEnemyGroundY(e.basePos.x, e.basePos.y, e.basePos.z, colliders);
        if (groundY > -Infinity) {
          if (e.basePos.y > groundY + 0.08) {
            e._aiFallVel = (e._aiFallVel || 0) + G * dt;
            e.basePos.y = Math.max(groundY, e.basePos.y - e._aiFallVel * dt);
          } else {
            e.basePos.y = Math.max(e.basePos.y, groundY);
            e._aiFallVel = 0;
          }
        }

        // Ograniczenie do murów obwodowych (poza Kosmosem)
        if (!isKosmos) {
          e.basePos.x = THREE.MathUtils.clamp(e.basePos.x, -halfBound, halfBound);
          e.basePos.z = THREE.MathUtils.clamp(e.basePos.z, -halfBound, halfBound);
        }

        // Naturalny obrót sylwetki wroga w kierunku marszu, gdy obchodzi przeszkodę
        const actDX = e.basePos.x - startX;
        const actDZ = e.basePos.z - startZ;
        if (e.mesh && Math.hypot(actDX, actDZ) > 0.02 && distToPlayer > 5.5) {
          const moveYaw = Math.atan2(actDX, actDZ);
          let diff = moveYaw - e.mesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.mesh.rotation.y += diff * Math.min(1, dt * 8.0);
        }
      }

      // 5. Miękka separacja między przeciwnikami (nie zlewają się w jeden punkt)
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a || !a.alive || !a.basePos || a._aiAirVel) continue;
        const rA = Math.max(0.45, Math.min(1.02, (a.radius || 0.65) * 0.84));
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (!b || !b.alive || !b.basePos || b._aiAirVel) continue;
          if (Math.abs(a.basePos.y - b.basePos.y) > 1.6) continue;
          const rB = Math.max(0.45, Math.min(1.02, (b.radius || 0.65) * 0.84));
          const minDist = rA + rB;
          const dx = b.basePos.x - a.basePos.x;
          const dz = b.basePos.z - a.basePos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const push = (minDist - dist) * 0.35;
            const nx = dx / dist;
            const nz = dz / dist;
            a.basePos.x -= nx * push;
            a.basePos.z -= nz * push;
            b.basePos.x += nx * push;
            b.basePos.z += nz * push;
          }
        }
      }

      // 6. Finalna korekta kolizji po separacji + synchronizacja hitboxa i modelu 3D
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || !e.alive || !e.basePos) continue;
        if (!e._aiAirVel) {
          const r = Math.max(0.45, Math.min(1.02, (e.radius || 0.65) * 0.84));
          this._resolveSingleEnemyAgainstColliders(e.basePos, r, colliders);
        }
        const yOff = typeof e._cachedYOff === 'number' ? e._cachedYOff : 1.0;
        if (e.pos) {
          e.pos.x = e.basePos.x;
          e.pos.y = e.basePos.y + yOff;
          e.pos.z = e.basePos.z;
        }
        if (e.mesh) {
          e.mesh.position.copy(e.basePos);
        }
      }
    }

    _loadScript(url) {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = false;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Nie udało się załadować: ' + url));
        document.head.appendChild(s);
      });
    }

    async _initPostProcessing() {
      try {
        if (!THREE.EffectComposer || !THREE.UnrealBloomPass) {
          const rev = THREE.REVISION || '128';
          const base = `https://cdn.jsdelivr.net/npm/three@0.${rev}.0/examples/js`;
          const addons = [
            `${base}/shaders/CopyShader.js`,
            `${base}/shaders/LuminosityHighPassShader.js`,
            `${base}/postprocessing/EffectComposer.js`,
            `${base}/postprocessing/RenderPass.js`,
            `${base}/postprocessing/ShaderPass.js`,
            `${base}/postprocessing/UnrealBloomPass.js`
          ];
          for (const url of addons) {
            await this._loadScript(url);
          }
        }

        if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
          const composer = new THREE.EffectComposer(this.renderer);
          const renderPass = new THREE.RenderPass(this.scene, this.camera);
          composer.addPass(renderPass);

          const bloomPass = new THREE.UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.55,
            0.48,
            0.84
          );
          composer.addPass(bloomPass);

          if (THREE.ShaderPass) {
            const finalShader = {
              uniforms: {
                tDiffuse: { value: null },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
                uVignette: { value: 0.34 },
                uContrast: { value: 1.06 },
                uSaturation: { value: 1.08 },
                uChroma: { value: 0.0 },
                uHurt: { value: 0.0 },
                uQuad: { value: 0.0 },
                uRetro: { value: 0.0 }
              },
              vertexShader: [
                'varying vec2 vUv;',
                'void main() {',
                '  vUv = uv;',
                '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
              ].join('\n'),
              fragmentShader: [
                'uniform sampler2D tDiffuse;',
                'uniform vec2 uResolution;',
                'uniform float uVignette;',
                'uniform float uContrast;',
                'uniform float uSaturation;',
                'uniform float uChroma;',
                'uniform float uHurt;',
                'uniform float uQuad;',
                'uniform float uRetro;',
                'varying vec2 vUv;',
                '',
                'float bayer4(vec2 p) {',
                '  vec2 f = mod(floor(p), 4.0);',
                '  float idx = f.x + f.y * 4.0;',
                '  float v = 0.0;',
                '  if (idx < 0.5) v = 0.0; else if (idx < 1.5) v = 8.0; else if (idx < 2.5) v = 2.0; else if (idx < 3.5) v = 10.0;',
                '  else if (idx < 4.5) v = 12.0; else if (idx < 5.5) v = 4.0; else if (idx < 6.5) v = 14.0; else if (idx < 7.5) v = 6.0;',
                '  else if (idx < 8.5) v = 3.0; else if (idx < 9.5) v = 11.0; else if (idx < 10.5) v = 1.0; else if (idx < 11.5) v = 9.0;',
                '  else if (idx < 12.5) v = 15.0; else if (idx < 13.5) v = 7.0; else if (idx < 14.5) v = 13.0; else v = 5.0;',
                '  return (v / 16.0) - 0.5;',
                '}',
                '',
                'void main() {',
                '  vec2 uv = vUv;',
                '  if (uRetro > 0.5) {',
                '    vec2 pxGrid = vec2(320.0, 200.0);',
                '    uv = (floor(uv * pxGrid) + 0.5) / pxGrid;',
                '  }',
                '  vec2 centered = uv - 0.5;',
                '  float dist = length(centered);',
                '  vec3 col;',
                '  if (uChroma > 0.0005) {',
                '    vec2 shift = centered * uChroma * 0.032;',
                '    float r = texture2D(tDiffuse, clamp(uv + shift, 0.001, 0.999)).r;',
                '    float g = texture2D(tDiffuse, uv).g;',
                '    float b = texture2D(tDiffuse, clamp(uv - shift, 0.001, 0.999)).b;',
                '    col = vec3(r, g, b);',
                '  } else {',
                '    col = texture2D(tDiffuse, uv).rgb;',
                '  }',
                '  // Korekta filmowa (kontrast + nasycenie)',
                '  col = (col - 0.5) * uContrast + 0.5;',
                '  float luma = dot(col, vec3(0.299, 0.587, 0.114));',
                '  col = mix(vec3(luma), col, uSaturation);',
                '  // Winieta brzegowa + pulsacja przy niskim HP / Quad Damage',
                '  float vig = smoothstep(0.32, 0.92, dist);',
                '  col *= 1.0 - vig * uVignette;',
                '  if (uHurt > 0.01) {',
                '    col = mix(col, vec3(0.85, 0.06, 0.04), vig * uHurt * 0.62);',
                '  }',
                '  if (uQuad > 0.01) {',
                '    col += vec3(0.38, 0.14, 0.72) * vig * uQuad * 0.45;',
                '  }',
                '  // Autentyczny dithering Bayera 4x4 i paletyzacja w trybie Retro',
                '  if (uRetro > 0.5) {',
                '    float d = bayer4(gl_FragCoord.xy * 0.5) / 14.0;',
                '    col = floor(clamp(col + d, 0.0, 1.0) * 14.0 + 0.5) / 14.0;',
                '  }',
                '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
                '}'
              ].join('\n')
            };
            const postPass = new THREE.ShaderPass(finalShader);
            composer.addPass(postPass);
            this.postPass = postPass;
          }

          this.composer = composer;
          this.bloomPass = bloomPass;
          this._applyQuality(this.currentQuality);
        }
      } catch (err) {
        console.warn('Tryb HDR Bloom niedostępny, używam standardowego renderera:', err);
        this.composer = null;
        this.bloomPass = null;
      }
    }

    // =========================================================
    // PROCEDURALNA MAPA ODBIĆ ŚRODOWISKOWYCH (IBL / PMREM)
    // =========================================================
    _updateEnvironmentMap(skyType) {
      if (!this.pmremGenerator) return;
      try {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const ctx = c.getContext('2d');

        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        if (skyType === 'space') {
          grad.addColorStop(0.0, '#0a1838');
          grad.addColorStop(0.42, '#224c8a');
          grad.addColorStop(0.55, '#4c3899');
          grad.addColorStop(0.70, '#182c56');
          grad.addColorStop(1.0, '#091124');
        } else if (skyType === 'blokowisko') {
          grad.addColorStop(0.0, '#1c2638');
          grad.addColorStop(0.38, '#3f4f66');
          grad.addColorStop(0.54, '#7d634b');
          grad.addColorStop(0.68, '#363b42');
          grad.addColorStop(1.0, '#1c2026');
        } else {
          grad.addColorStop(0.0, '#3a120a');
          grad.addColorStop(0.38, '#963112');
          grad.addColorStop(0.54, '#ff7722');
          grad.addColorStop(0.70, '#6e220c');
          grad.addColorStop(1.0, '#2a0c06');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 128);

        // Jasne źródła odbić na horyzoncie (lampy sodowe / gwiazdy / pochodnie i lawa)
        const spots = skyType === 'blokowisko'
          ? [
              [36, 56, 22, 'rgba(255, 165, 65, 0.90)'],
              [100, 58, 24, 'rgba(255, 150, 50, 0.85)'],
              [164, 56, 22, 'rgba(255, 165, 65, 0.90)'],
              [224, 58, 24, 'rgba(255, 150, 50, 0.85)'],
              [82, 26, 20, 'rgba(220, 238, 255, 0.80)']
            ]
          : (skyType === 'space'
            ? [
                [64, 34, 30, 'rgba(130, 225, 255, 0.92)'],
                [188, 42, 34, 'rgba(185, 120, 255, 0.85)'],
                [128, 72, 26, 'rgba(255, 210, 120, 0.72)']
              ]
            : [
                [128, 32, 32, 'rgba(255, 220, 145, 0.95)'],
                [56, 86, 36, 'rgba(255, 110, 25, 0.90)'],
                [200, 86, 36, 'rgba(255, 110, 25, 0.90)']
              ]);

        for (const [sx, sy, sr, col] of spots) {
          const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }

        const envTex = new THREE.CanvasTexture(c);
        envTex.mapping = THREE.EquirectangularReflectionMapping;
        envTex.needsUpdate = true;

        const rt = this.pmremGenerator.fromEquirectangular(envTex);
        envTex.dispose();

        if (this.envRT) {
          this.envRT.dispose();
        }
        this.envRT = rt;
        this.scene.environment = rt.texture;
      } catch (err) {
        console.warn('Mapa odbić IBL niedostępna:', err);
      }
    }

    // =========================================================
    // TAKTYCZNA LATARKA (KLAWISZ F)
    // =========================================================
    _toggleFlashlight() {
      this.flashlightOn = !this.flashlightOn;
      if (this.flashlight) {
        this.flashlight.intensity = this.flashlightOn ? 3.8 : 0;
      }
      // Subtelny klik przełącznika latarki przez WebAudio
      if (this.audio && this.audio.ctx) {
        try {
          const ctx = this.audio.ctx;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(this.flashlightOn ? 1150 : 760, ctx.currentTime);
          gain.gain.setValueAtTime(0.06, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.05);
        } catch (e) {}
      }
      this._updateFlashlightBadge();
      this._showPickupToast(this.flashlightOn ? 'LATARKA: WŁĄCZONA [F]' : 'LATARKA: WYŁĄCZONA [F]', this.flashlightOn ? '#ffe49e' : '#8a96a8');
    }

    _updateFlashlightBadge() {
      let badge = document.getElementById('flashlight-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'flashlight-badge';
        Object.assign(badge.style, {
          position: 'fixed',
          right: '20px',
          bottom: '22px',
          padding: '5px 12px',
          borderRadius: '4px',
          background: 'rgba(10, 14, 22, 0.78)',
          fontFamily: 'monospace, sans-serif',
          fontSize: '12px',
          fontWeight: 'bold',
          letterSpacing: '0.8px',
          pointerEvents: 'none',
          zIndex: '42'
        });
        document.body.appendChild(badge);
      }
      badge.style.display = this.isPlaying ? 'block' : 'none';
      badge.textContent = this.flashlightOn ? '[F] LATARKA: WŁ' : '[F] LATARKA: WYŁ';
      badge.style.color = this.flashlightOn ? '#ffe49e' : '#8592a6';
      badge.style.border = this.flashlightOn ? '1px solid #ffcc55' : '1px solid rgba(140,155,175,0.35)';
      badge.style.boxShadow = this.flashlightOn ? '0 0 12px rgba(255, 200, 90, 0.45)' : 'none';
    }

    // =========================================================
    // TRWAŁE PLAMY KRWI NA PODŁODZE PO TRAFIENIU WROGÓW
    // =========================================================
    _getBloodDecalTexture() {
      if (this._bloodTex) return this._bloodTex;
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
      g.addColorStop(0.0, 'rgba(92, 6, 8, 0.92)');
      g.addColorStop(0.55, 'rgba(128, 12, 14, 0.78)');
      g.addColorStop(1.0, 'rgba(85, 6, 8, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + Math.sin(i * 19.3) * 0.4;
        const d = 18 + (Math.abs(Math.sin(i * 31.7)) * 36);
        const r = 3 + (Math.abs(Math.cos(i * 47.1)) * 9);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 8, 10, 0.85)' : 'rgba(72, 4, 6, 0.75)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      this._bloodTex = tex;
      return tex;
    }

    _spawnBloodDecal(worldPos, size = 0.85) {
      if (!this.map || !this.map.group || !this.map.colliders) return;
      const gy = this._findEnemyGroundY(worldPos.x, worldPos.y + 0.5, worldPos.z, this.map.colliders);
      if (gy === -Infinity) return;

      if (this.bloodDecals.length >= 64) {
        const old = this.bloodDecals.shift();
        if (old.mesh.parent) old.mesh.parent.remove(old.mesh);
        old.mesh.geometry.dispose();
        old.mesh.material.dispose();
      }

      const mat = new THREE.MeshStandardMaterial({
        map: this._getBloodDecalTexture(),
        roughness: 0.14,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const geo = new THREE.PlaneGeometry(size, size);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.55,
        gy + 0.028 + Math.random() * 0.008,
        worldPos.z + (Math.random() - 0.5) * 0.55
      );
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.map.group.add(mesh);
      this.bloodDecals.push({ mesh });
    }

    // =========================================================
    // WSKAŹNIK KIERUNKU OBRAŻEŃ I DYNAMICZNY CELOWNIK (CANVAS OVERLAY)
    // =========================================================
    _initCombatOverlay() {
      let c = document.getElementById('combat-overlay-canvas');
      if (!c) {
        c = document.createElement('canvas');
        c.id = 'combat-overlay-canvas';
        c.width = 240;
        c.height = 240;
        Object.assign(c.style, {
          position: 'fixed',
          left: '50%',
          top: '50%',
          width: '240px',
          height: '240px',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: '44'
        });
        document.body.appendChild(c);
      }
      this.combatOverlay = c;
      this.combatCtx = c.getContext('2d');
    }

    _pushDamageDirection(sourcePos, sourceNameOrId, isNetworkPlayer) {
      let pos = sourcePos || null;
      if (!pos && isNetworkPlayer && this.remotePlayers && this.remotePlayers.has(sourceNameOrId)) {
        const rp = this.remotePlayers.get(sourceNameOrId);
        if (rp && rp.basePos) pos = rp.basePos;
      }
      if (!pos && this.mode === 'solo' && this.enemies && this.enemies.enemies) {
        let bestD = Infinity;
        for (const e of this.enemies.enemies) {
          if (!e.alive || !e.basePos) continue;
          if (e.def && e.def.name === sourceNameOrId) {
            const d = e.basePos.distanceTo(this.player.pos);
            if (d < bestD) { bestD = d; pos = e.basePos; }
          }
        }
      }
      if (!pos) return;

      const dx = pos.x - this.player.pos.x;
      const dz = pos.z - this.player.pos.z;
      if (dx * dx + dz * dz < 0.04) return;
      const worldAngle = Math.atan2(dx, -dz); // 0 = -Z (przód przy yaw=0)
      this.damageArcs.push({ worldAngle, life: 1.25, maxLife: 1.25 });
      if (this.damageArcs.length > 6) this.damageArcs.shift();
    }

    _drawCombatOverlay(dt) {
      if (!this.combatCtx) return;
      const ctx = this.combatCtx;
      ctx.clearRect(0, 0, 240, 240);
      if (!this.isPlaying || this.paused || this.roundOver) return;

      const cx = 120, cy = 120;

      // 1. Dynamiczne znaczniki celownika rozszerzające się przy strzale i w ruchu
      const moveSpeed = Math.hypot(this.player.vel.x, this.player.vel.z);
      const targetBaseSpread = Math.min(0.45, moveSpeed * 0.025) + (this.player.grounded ? 0 : 0.35);
      this.crosshairSpread = THREE.MathUtils.lerp(this.crosshairSpread, targetBaseSpread, Math.min(1, dt * 11));

      const gap = 11 + this.crosshairSpread * 20;
      const len = 7;
      ctx.save();
      ctx.strokeStyle = this.player.quadTimer > 0 ? 'rgba(205, 130, 255, 0.92)' : 'rgba(225, 245, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.shadowColor = this.player.quadTimer > 0 ? '#a84dff' : '#000000';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap);       ctx.lineTo(cx, cy + gap + len);
      ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy);       ctx.lineTo(cx + gap + len, cy);
      ctx.stroke();
      ctx.restore();

      // 2. Czerwone łuki kierunku otrzymanych obrażeń (obracają się razem z kamerą!)
      for (let i = this.damageArcs.length - 1; i >= 0; i--) {
        const a = this.damageArcs[i];
        a.life -= dt;
        if (a.life <= 0) {
          this.damageArcs.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, a.life / a.maxLife);
        // Relatywny kąt ekranu: -PI/2 to góra ekranu (przód gracza)
        const relAngle = a.worldAngle + this.player.yaw - Math.PI / 2;
        const arcSpan = 0.42;

        ctx.save();
        ctx.strokeStyle = `rgba(255, 42, 26, ${(alpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 20, 10, 0.95)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, cy, 78, relAngle - arcSpan, relAngle + arcSpan);
        ctx.stroke();

        // Mały grot strzałki na środku łuku
        const tipR = 88;
        ctx.fillStyle = `rgba(255, 145, 120, ${(alpha * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(relAngle) * tipR, cy + Math.sin(relAngle) * tipR, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _createGlowSprite() {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.35, 'rgba(255, 240, 210, 0.75)');
      grad.addColorStop(1.0, 'rgba(255, 200, 150, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    _createSnowSprite() {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.42, 'rgba(235, 244, 255, 0.78)');
      grad.addColorStop(0.75, 'rgba(210, 226, 248, 0.25)');
      grad.addColorStop(1.0, 'rgba(200, 220, 245, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    _rebuildAtmosphere(skyType) {
      if (this.atmosphere) {
        this.scene.remove(this.atmosphere.points);
        this.atmosphere.points.geometry.dispose();
        this.atmosphere.points.material.dispose();
        this.atmosphere = null;
      }

      const mode = skyType === 'blokowisko' ? 'snow' : (skyType === 'space' ? 'space' : 'lava');
      const count = mode === 'snow' ? 360 : (mode === 'space' ? 460 : 400);
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const meta = new Float32Array(count * 4);

      const col = new THREE.Color();

      for (let i = 0; i < count; i++) {
        if (mode === 'snow') {
          // Lekki, nie za gęsty śnieg nad podwórkiem i dachami (Y: 0.1..26.0, nie pada w piwnicach)
          positions[i * 3] = (Math.random() - 0.5) * 150;
          positions[i * 3 + 1] = 0.2 + Math.random() * 25.8;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 150;

          const pick = Math.random();
          if (pick < 0.55) col.setHex(0xf4f8ff);
          else if (pick < 0.85) col.setHex(0xdce8f7);
          else col.setHex(0xc2d5ec);

          meta[i * 4] = 0.35 + (Math.random() - 0.5) * 0.45;     // lekki wiatr X
          meta[i * 4 + 1] = -(1.35 + Math.random() * 1.35);      // spokojne opadanie Y
          meta[i * 4 + 2] = 0.20 + (Math.random() - 0.5) * 0.45; // lekki wiatr Z
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else if (mode === 'space') {
          positions[i * 3] = (Math.random() - 0.5) * 150;
          positions[i * 3 + 1] = -8 + Math.random() * 28;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 150;

          const pick = Math.random();
          if (pick < 0.45) col.setHex(0x66e0ff);
          else if (pick < 0.78) col.setHex(0xc480ff);
          else col.setHex(0xffffff);

          meta[i * 4] = (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 1] = (Math.random() - 0.5) * 0.25;
          meta[i * 4 + 2] = (Math.random() - 0.5) * 0.45;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        } else {
          const overLava = i < count * 0.65;
          if (overLava) {
            positions[i * 3] = (Math.random() - 0.5) * 24;
            positions[i * 3 + 1] = -1.1 + Math.random() * 14.5;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
          } else {
            positions[i * 3] = (Math.random() - 0.5) * 135;
            positions[i * 3 + 1] = -4.5 + Math.random() * 16.0;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 135;
          }

          const heat = Math.random();
          if (heat < 0.4) col.setHex(0xff5511);
          else if (heat < 0.8) col.setHex(0xffaa22);
          else col.setHex(0xffe680);

          meta[i * 4] = (Math.random() - 0.5) * 0.6;
          meta[i * 4 + 1] = 1.2 + Math.random() * 2.2;
          meta[i * 4 + 2] = (Math.random() - 0.5) * 0.6;
          meta[i * 4 + 3] = Math.random() * Math.PI * 2;
        }

        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const isSnow = mode === 'snow';
      const mat = new THREE.PointsMaterial({
        size: isSnow ? 0.21 : (mode === 'space' ? 0.24 : 0.26),
        map: isSnow ? this.snowSprite : this.atmoSprite,
        vertexColors: true,
        transparent: true,
        opacity: isSnow ? 0.78 : (mode === 'space' ? 0.72 : 0.88),
        blending: isSnow ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false
      });

      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.scene.add(points);

      this.atmosphere = {
        mode,
        count,
        points,
        positions,
        meta
      };
    }

    _updateAtmosphere(dt, time) {
      if (!this.atmosphere) return;
      const { mode, count, points, positions, meta } = this.atmosphere;

      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const mIdx = i * 4;
        const phase = meta[mIdx + 3];

        if (mode === 'snow') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 1.15 + phase) * 0.55) * dt;
          positions[idx + 1] += meta[mIdx + 1] * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 0.95 + phase) * 0.45) * dt;

          if (positions[idx + 1] < 0.05) {
            positions[idx] = (Math.random() - 0.5) * 150;
            positions[idx + 1] = 24.0 + Math.random() * 2.5;
            positions[idx + 2] = (Math.random() - 0.5) * 150;
          }
          if (positions[idx] > 76) positions[idx] = -76;
          else if (positions[idx] < -76) positions[idx] = 76;
          if (positions[idx + 2] > 76) positions[idx + 2] = -76;
          else if (positions[idx + 2] < -76) positions[idx + 2] = 76;
        } else if (mode === 'space') {
          positions[idx] += (meta[mIdx] + Math.sin(time * 0.6 + phase) * 0.18) * dt;
          positions[idx + 1] += (meta[mIdx + 1] + Math.cos(time * 0.8 + phase) * 0.14) * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 0.6 + phase) * 0.18) * dt;

          if (positions[idx] > 76) positions[idx] = -76;
          else if (positions[idx] < -76) positions[idx] = 76;
          if (positions[idx + 2] > 76) positions[idx + 2] = -76;
          else if (positions[idx + 2] < -76) positions[idx + 2] = 76;
          if (positions[idx + 1] > 20) positions[idx + 1] = -8;
          else if (positions[idx + 1] < -8) positions[idx + 1] = 20;
        } else {
          const overLava = i < count * 0.65;
          positions[idx] += (meta[mIdx] + Math.sin(time * 2.1 + phase) * 0.65) * dt;
          positions[idx + 1] += meta[mIdx + 1] * dt;
          positions[idx + 2] += (meta[mIdx + 2] + Math.cos(time * 1.9 + phase) * 0.65) * dt;

          if (overLava) {
            if (positions[idx + 1] > 13.5) {
              positions[idx] = (Math.random() - 0.5) * 23;
              positions[idx + 1] = -1.1;
              positions[idx + 2] = (Math.random() - 0.5) * 23;
            }
          } else if (positions[idx + 1] > 12.5) {
            positions[idx] = (Math.random() - 0.5) * 135;
            positions[idx + 1] = -4.5;
            positions[idx + 2] = (Math.random() - 0.5) * 135;
          }
        }
      }

      points.geometry.attributes.position.needsUpdate = true;
    }

    _loadMap(mapId) {
      const cfg = Quake.CONFIG.MAPS[mapId] || Quake.CONFIG.MAPS.twierdza;
      this.currentMapId = cfg.id;

      if (this.map && this.map.dispose) {
        this.map.dispose();
      }
      if (this.skyDome) {
        this.scene.remove(this.skyDome);
      }

      this.bloodDecals = [];
      this.skyDome = this.tex.createSkyDome(cfg.skyType);
      this.scene.add(this.skyDome);
      this._updateEnvironmentMap(cfg.skyType);
      this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

      if (cfg.skyType === 'space') {
        this.hemiLight.color.setHex(0xb8d8ff);
        this.hemiLight.groundColor.setHex(0x2a3e6b);
        this.baseHemiIntensity = 1.25;
        this.baseDirIntensity = 0.95;
      } else if (cfg.skyType === 'blokowisko') {
        this.hemiLight.color.setHex(0x88a4cc);
        this.hemiLight.groundColor.setHex(0x232830);
        this.baseHemiIntensity = 0.68;
        this.baseDirIntensity = 0.50;
      } else {
        this.hemiLight.color.setHex(0xffcca3);
        this.hemiLight.groundColor.setHex(0x3d2116);
        this.baseHemiIntensity = 0.95;
        this.baseDirIntensity = 0.90;
      }

      if (cfg.id === 'kosmos') {
        this.map = new Quake.MapKosmos(this.scene, this.tex);
      } else if (cfg.id === 'blokowisko' && Quake.MapBlokowisko) {
        this.map = new Quake.MapBlokowisko(this.scene, this.tex);
      } else {
        this.map = new Quake.MapTwierdza(this.scene, this.tex);
      }
      this.map.build();

      // Zbierz wszystkie światła punktowe na nowej mapie i zastosuj aktualną moc z suwaka
      this._collectMapLights();
      this._buildNavGrid();
      this.setLightStrength(this.lightStrength);

      this.physics.map = this.map;
      this.enemies.map = this.map;
      this._rebuildAtmosphere(cfg.skyType);

      const label = document.getElementById('minimap-label');
      if (label) label.textContent = cfg.minimapLabel;
    }

    _updateMapDesc(mapId) {
      const cfg = Quake.CONFIG.MAPS[mapId];
      const box = document.getElementById('map-desc');
      if (cfg && box) box.textContent = cfg.description;
    }

    _initUI() {
      const picker = document.getElementById('color-picker');
      Quake.CONFIG.ARMOR_COLORS.forEach((c, idx) => {
        const sw = document.createElement('div');
        sw.className = 'color-swatch' + (idx === 0 ? ' selected' : '');
        sw.style.background = c.hex;
        sw.title = c.name;
        sw.addEventListener('click', () => {
          document.querySelectorAll('.color-swatch').forEach((el) => el.classList.remove('selected'));
          sw.classList.add('selected');
          this.profile.color = c.hex;
        });
        picker.appendChild(sw);
      });

      this.setLightStrength(this.lightStrength);
      this._initCombatOverlay();
    }

    _bindEvents() {
      window.addEventListener('resize', () => this._onResize());

      document.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;
        if (e.code === 'Space' && this.isPlaying && !this.paused) {
          e.preventDefault();
        }
        if (e.code === 'KeyF' && !e.repeat && this.isPlaying && !this.paused) {
          this._toggleFlashlight();
        }
        if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
          const slot = Number(e.code.replace('Digit', ''));
          this.weapons.selectWeapon(slot);
          this._updateWeaponUI();
        }
        if (e.code === 'Tab' && this.isPlaying) {
          e.preventDefault();
          document.getElementById('scoreboard').classList.remove('hidden');
        }
      });

      document.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        if (e.code === 'Tab') {
          document.getElementById('scoreboard').classList.add('hidden');
        }
      });

      document.addEventListener('wheel', (e) => {
        if (!this.isPlaying || this.paused) return;
        let next = this.weapons.currentSlot + (e.deltaY > 0 ? 1 : -1);
        if (next > 5) next = 1;
        if (next < 1) next = 5;
        this.weapons.selectWeapon(next);
        this._updateWeaponUI();
      });

      document.addEventListener('mousedown', (e) => {
        if (e.button === 0 && this.isPlaying && !this.paused) {
          this.mouseDown = true;
          if (document.pointerLockElement !== this.canvas) {
            this.canvas.requestPointerLock();
          }
        }
      });

      document.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseDown = false;
      });

      document.addEventListener('mousemove', (e) => {
        if (document.pointerLockElement !== this.canvas || !this.isPlaying || this.paused) return;
        const factor = 0.0022 * this.sensitivity;
        this.player.yaw -= e.movementX * factor;
        this.player.pitch = THREE.MathUtils.clamp(
          this.player.pitch - e.movementY * factor,
          -Math.PI * 0.46,
          Math.PI * 0.46
        );
      });

      document.addEventListener('pointerlockchange', () => {
        const locked = document.pointerLockElement === this.canvas;
        if (!locked && this.isPlaying && !this.roundOver) {
          this.paused = true;
          this.mouseDown = false;
          document.getElementById('main-menu').classList.remove('hidden');
          document.getElementById('btn-resume').classList.remove('hidden');
        }
      });

      document.getElementById('select-map').addEventListener('change', (e) => {
        const selectedId = e.target.value;
        this._updateMapDesc(selectedId);
        this._loadMap(selectedId);
        this._respawnPlayer();
      });

      document.getElementById('input-sens').addEventListener('input', (e) => {
        this.sensitivity = parseFloat(e.target.value);
        document.getElementById('sens-val').textContent = this.sensitivity.toFixed(1);
      });

      const lightSlider = document.getElementById('input-light');
      if (lightSlider) {
        lightSlider.addEventListener('input', (e) => this.setLightStrength(e.target.value));
        lightSlider.addEventListener('change', (e) => this.setLightStrength(e.target.value));
      }

      document.getElementById('select-quality').addEventListener('change', (e) => {
        this._applyQuality(e.target.value);
      });

      document.getElementById('btn-solo').addEventListener('click', () => this._startSolo());
      document.getElementById('btn-host').addEventListener('click', () => this._startTurniej(true));
      document.getElementById('btn-join').addEventListener('click', () => this._startTurniej(false));
      document.getElementById('btn-resume').addEventListener('click', () => this._resumeGame());

      document.getElementById('btn-rematch').addEventListener('click', () => {
        if (this.network.isHost) {
          this.network.startRematch();
        } else {
          this._pushFeed('Oczekiwanie na rozpoczęcie nowej rundy przez Hosta...');
        }
      });

      document.getElementById('btn-victory-menu').addEventListener('click', () => {
        document.getElementById('victory-overlay').classList.add('hidden');
        document.getElementById('main-menu').classList.remove('hidden');
        this.isPlaying = false;
      });
    }

    _applyQuality(q) {
      this.currentQuality = q || 'high';
      this.canvas.classList.remove('pixelated');
      if (this.currentQuality === 'high') {
        this.renderer.shadowMap.enabled = true;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.bloomEnabled = true;
        if (this.bloomPass) { this.bloomPass.enabled = true; this.bloomPass.strength = 0.55; }
        if (this.postPass) this.postPass.uniforms.uRetro.value = 0.0;
      } else if (this.currentQuality === 'medium') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(1);
        this.bloomEnabled = true;
        if (this.bloomPass) { this.bloomPass.enabled = true; this.bloomPass.strength = 0.36; }
        if (this.postPass) this.postPass.uniforms.uRetro.value = 0.0;
      } else if (this.currentQuality === 'retro') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(1);
        this.bloomEnabled = true; // Composer renderuje autentyczny shader Retro z ditheringiem Bayera 4x4!
        if (this.bloomPass) this.bloomPass.enabled = false;
        if (this.postPass) this.postPass.uniforms.uRetro.value = 1.0;
        this.canvas.classList.add('pixelated');
      }
      this._onResize();
    }

    _onResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setSize(w, h);
      }
      if (this.bloomPass && this.bloomPass.resolution) {
        this.bloomPass.resolution.set(w, h);
      }
      if (this.postPass && this.postPass.uniforms && this.postPass.uniforms.uResolution) {
        this.postPass.uniforms.uResolution.value.set(w, h);
      }
    }

    _readProfile() {
      const nick = document.getElementById('input-nick').value.trim();
      this.profile.nick = nick || 'Ranger';
    }

    _startSolo() {
      this._readProfile();
      this.audio.init();
      this.network.disconnect();
      this._clearRemotePlayers();

      const chosenMap = document.getElementById('select-map').value || Quake.CONFIG.DEFAULT_MAP;
      if (chosenMap !== this.currentMapId) {
        this._loadMap(chosenMap);
      }

      this.mode = 'solo';
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();

      this.enemies.clear();
      this.enemies.spawnWave(1);
      this._announce(`FALA 1 — ${Quake.CONFIG.MAPS[this.currentMapId].name.toUpperCase()}`);
      this._enterArena();
    }

    async _startTurniej(asHost) {
      this._readProfile();
      this.audio.init();
      this.enemies.clear();
      this._clearRemotePlayers();

      const chosenMap = document.getElementById('select-map').value || Quake.CONFIG.DEFAULT_MAP;
      if (asHost && chosenMap !== this.currentMapId) {
        this._loadMap(chosenMap);
      }

      const room = document.getElementById('input-room').value.trim() || Quake.CONFIG.DEFAULT_ROOM;
      const limit = parseInt(document.getElementById('select-limit').value, 10) || 10;

      const ok = asHost
        ? await this.network.hostTurniej(room, limit, this.currentMapId, this.profile)
        : await this.network.joinTurniej(room, this.profile);

      if (!ok) return;

      this.mode = 'turniej';
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();
      this._announce(`TURNIEJ: ${this.network.roomName.toUpperCase()}`);
      this._enterArena();
    }

    _enterArena() {
      this.isPlaying = true;
      this.paused = false;
      document.getElementById('main-menu').classList.add('hidden');
      document.getElementById('victory-overlay').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      document.getElementById('crosshair').classList.remove('hidden');
      this.canvas.requestPointerLock();
      this._updateHUD();
    }

    _resumeGame() {
      this.paused = false;
      document.getElementById('main-menu').classList.add('hidden');
      this.canvas.requestPointerLock();
    }

    _clearRemotePlayers() {
      this.remotePlayers.forEach((rp) => rp.dispose());
      this.remotePlayers.clear();
    }

    _respawnPlayer() {
      const idx = Math.floor(Math.random() * this.map.spawnPoints.length);
      this.player.pos.copy(this.map.spawnPoints[idx]);
      this.player.vel.set(0, 0, 0);
      this.player.hp = Quake.CONFIG.PLAYER.MAX_HEALTH;
      this.player.armor = 50;
      this.player.alive = true;
      this.player.quadTimer = 0;
      this.player.jumpPadTimer = 0;
      this.weapons.resetAmmo();
      this._updateWeaponUI();
    }

    _flashScreen(rgba) {
      const el = document.getElementById('screen-flash');
      el.style.background = rgba;
      setTimeout(() => { el.style.background = 'transparent'; }, 140);
    }

    _triggerHitmarker() {
      this.audio.playHitmarker();
      const hm = document.getElementById('hitmarker');
      hm.classList.add('active');
      clearTimeout(this._hmTimer);
      this._hmTimer = setTimeout(() => hm.classList.remove('active'), 110);
    }

    _announce(text) {
      const el = document.getElementById('center-announce');
      el.textContent = text;
      el.classList.remove('hidden');
      clearTimeout(this._annTimer);
      this._annTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    }

    _showPickupToast(text, colorHex) {
      let el = document.getElementById('pickup-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'pickup-toast';
        Object.assign(el.style, {
          position: 'fixed',
          left: '50%',
          bottom: '108px',
          transform: 'translateX(-50%)',
          padding: '8px 20px',
          borderRadius: '6px',
          background: 'rgba(10, 14, 22, 0.86)',
          fontFamily: 'monospace, sans-serif',
          fontSize: '18px',
          fontWeight: 'bold',
          letterSpacing: '1px',
          pointerEvents: 'none',
          zIndex: '45',
          transition: 'opacity 0.22s ease, transform 0.22s ease',
          opacity: '0'
        });
        document.body.appendChild(el);
      }

      el.textContent = text;
      el.style.color = '#ffffff';
      el.style.border = `2px solid ${colorHex}`;
      el.style.boxShadow = `0 0 18px ${colorHex}88`;
      el.style.textShadow = `0 0 10px ${colorHex}`;
      el.style.opacity = '1';
      el.style.transform = 'translateX(-50%) translateY(0px)';

      clearTimeout(this._pickupToastTimer);
      this._pickupToastTimer = setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(-50%) translateY(8px)';
      }, 1500);
    }

    _pushFeed(text) {
      const feed = document.getElementById('event-feed');
      const div = document.createElement('div');
      div.className = 'feed-item';
      div.textContent = text;
      feed.prepend(div);
      while (feed.children.length > 5) {
        feed.removeChild(feed.lastChild);
      }
      setTimeout(() => {
        if (div.parentNode === feed) feed.removeChild(div);
      }, 5000);
    }

    _takeDamage(amount, sourceNameOrId, isNetworkPlayer = false, bypassArmor = false, sourcePos = null) {
      if (!this.player.alive || this.roundOver) return;
      this.audio.playHurt();
      this._flashScreen(bypassArmor ? 'rgba(56, 160, 255, 0.42)' : 'rgba(210, 25, 10, 0.36)');
      this.chromaSpike = Math.min(1.0, this.chromaSpike + 0.85);
      this.hurtVignette = Math.min(1.0, this.hurtVignette + 0.78);
      if (!bypassArmor) {
        this._pushDamageDirection(sourcePos, sourceNameOrId, isNetworkPlayer);
      }

      if (bypassArmor) {
        this.player.hp = 0;
      } else {
        const absorbed = Math.min(this.player.armor, Math.round(amount * 0.6));
        this.player.armor -= absorbed;
        this.player.hp -= (amount - absorbed);
      }

      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.player.alive = false;
        this.player.deaths += 1;
        this.player.respawnTimer = Quake.CONFIG.PLAYER.RESPAWN_DELAY;
        this._announce(bypassArmor ? 'SPADŁEŚ W OTCHŁAŃ KOSMOSU!' : 'ZOSTAŁEŚ WYELIMINOWANY!');

        if (this.mode === 'turniej') {
          const killerId = isNetworkPlayer ? sourceNameOrId : this.network.myId;
          this.network.reportElimination(killerId, this.network.myId);
        } else {
          this._pushFeed(`Pokonał Cię: ${sourceNameOrId}`);
        }
      }
    }

    _detonateBarrel(index, broadcast = true) {
      const b = this.map.barrels[index];
      if (!b || !b.alive) return;
      b.alive = false;
      b.mesh.visible = false;
      b.respawnTimer = 18;

      this.audio.playExplosion();
      if (this.particles.spawnExplosion) {
        this.particles.spawnExplosion(b.pos, 0xff5511, 6.5);
      } else {
        this.particles.spawnBurst(b.pos, 0xff5511, 26, 12);
      }

      if (broadcast && this.mode === 'turniej') {
        this.network.broadcast({ type: 'barrel', index });
      }

      const radius = 6.5;
      if (this.mode === 'solo') {
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const d = b.pos.distanceTo(e.pos);
          if (d <= radius) {
            const push = e.pos.clone().sub(b.pos).normalize();
            this.enemies.damageEnemy(e, Math.round(95 * (1 - d / radius)), (killed) => {
              this.player.score += killed.def.score;
              this._pushFeed(`Wybuch beczki zniszczył: ${killed.def.name} (+${killed.def.score} pkt)`);
            }, push);
          }
        }
      }

      const selfDist = b.pos.distanceTo(this.player.pos);
      if (selfDist <= radius) {
        this._takeDamage(Math.round(70 * (1 - selfDist / radius)), 'Wybuchowa Beczka', false, false, b.pos);
      }

      this.map.barrels.forEach((other, idx) => {
        if (idx !== index && other.alive && b.pos.distanceTo(other.pos) < 5.0) {
          setTimeout(() => this._detonateBarrel(idx, broadcast), 120);
        }
      });
    }

    _collectTargets() {
      const list = [];
      if (this.mode === 'solo') {
        for (const e of this.enemies.enemies) {
          if (e.alive) list.push(e);
        }
      } else if (this.mode === 'turniej') {
        this.remotePlayers.forEach((rp) => {
          if (rp.alive) list.push(rp);
        });
      }
      this.map.barrels.forEach((b, idx) => {
        if (b.alive) {
          list.push({
            kind: 'barrel',
            index: idx,
            pos: b.pos,
            radius: 0.75,
            alive: true
          });
        }
      });
      return list;
    }

    _onTargetHit(target, damage, hitPt) {
      this._triggerHitmarker();
      if (target.kind === 'barrel') {
        const b = this.map.barrels[target.index];
        if (b && b.alive) {
          b.hp -= damage;
          if (b.hp <= 0) this._detonateBarrel(target.index, true);
        }
      } else if (target.kind === 'enemy') {
        const knockDir = hitPt ? target.pos.clone().sub(hitPt).normalize() : null;
        if (target.basePos) {
          this._spawnBloodDecal(target.basePos, 0.65 + Math.random() * 0.45);
        }
        this.enemies.damageEnemy(target, damage, (killed) => {
          if (killed.basePos) {
            this._spawnBloodDecal(killed.basePos, 1.45 + Math.random() * 0.45);
          }
          this.player.score += killed.def.score;
          this._pushFeed(`Wyeliminowano: ${killed.def.name} (+${killed.def.score} pkt)`);
        }, knockDir);
      } else if (target.kind === 'player') {
        this.network.broadcast({
          type: 'hit',
          targetId: target.id,
          attackerId: this.network.myId,
          damage
        });
      }
    }

    _onRemoteState(msg) {
      let rp = this.remotePlayers.get(msg.id);
      if (!rp) {
        rp = new Quake.RemotePlayer(this.scene, msg.id, msg.nick, msg.color);
        this.remotePlayers.set(msg.id, rp);
      }
      rp.applyNetworkState(msg);
    }

    _onRemoteShoot(msg) {
      const rp = this.remotePlayers.get(msg.id);
      if (rp && rp.triggerShoot) rp.triggerShoot(msg.slot);

      const w = Quake.CONFIG.WEAPONS[msg.slot];
      if (!w) return;
      const orig = new THREE.Vector3().fromArray(msg.origin);
      const dir = new THREE.Vector3().fromArray(msg.dir);

      if (w.type === 'hitscan' || w.type === 'rail') {
        const end = msg.end ? new THREE.Vector3().fromArray(msg.end) : orig.clone().addScaledVector(dir, 30);
        this.particles.spawnBeam(orig, end, w.color, w.type === 'rail' ? 0.08 : 0.02, w.type === 'rail' ? 0.4 : 0.12);
      } else if (w.type === 'projectile') {
        this.weapons.spawnProjectile(orig, dir, w, 1, false);
      }
    }

    _updateScoreboard(players, limit) {
      const sorted = [...players].sort((a, b) => b.score - a.score || a.deaths - b.deaths);
      const tbody = document.getElementById('scoreboard-body');
      tbody.innerHTML = '';

      sorted.forEach((p, idx) => {
        if (p.id === this.network.myId) {
          this.player.score = p.score;
          this.player.deaths = p.deaths;
        }
        const tr = document.createElement('tr');
        if (p.id === this.network.myId) tr.className = 'sb-row-self';
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td><span class="player-dot" style="background:${p.color}"></span>${p.nick}</td>
          <td><strong>${p.score}</strong></td>
          <td>${p.deaths}</td>
          <td>Online P2P</td>
        `;
        tbody.appendChild(tr);
      });

      document.getElementById('sb-room-info').textContent =
        `POKÓJ: ${this.network.roomName} | LIMIT: ${limit || this.network.scoreLimit} PKT`;
    }

    _showVictory(winnerNick, score) {
      this.roundOver = true;
      this.mouseDown = false;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      document.getElementById('victory-title').textContent = `ZWYCIĘZCA: ${winnerNick.toUpperCase()}`;
      document.getElementById('victory-stats').textContent =
        `Osiągnięto limit ${score} Punktów w Turnieju "${this.network.roomName}".`;
      document.getElementById('victory-overlay').classList.remove('hidden');
    }

    _handleRematch() {
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();
      document.getElementById('victory-overlay').classList.add('hidden');
      this._announce('NOWA RUNDA TURNIEJU!');
      this.canvas.requestPointerLock();
    }

    _updateWeaponUI() {
      document.querySelectorAll('.weapon-slot').forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.slot) === this.weapons.currentSlot);
      });
    }

    _updateHUD() {
      document.getElementById('hud-health').textContent = Math.max(0, Math.ceil(this.player.hp));
      document.getElementById('hud-armor').textContent = Math.max(0, Math.ceil(this.player.armor));
      document.getElementById('hud-ammo').textContent = this.weapons.getCurrentAmmo();
      document.getElementById('hud-score').textContent = this.player.score;

      const badge = document.getElementById('mode-badge');
      if (this.mode === 'solo') {
        badge.textContent = `TRYB: SOLO (FALA ${this.enemies.wave})`;
      } else if (this.mode === 'turniej') {
        badge.textContent = `TURNIEJ: ${this.network.roomName} (CEL: ${this.network.scoreLimit} PKT)`;
      }

      const quadBanner = document.getElementById('quad-banner');
      if (this.player.quadTimer > 0) {
        quadBanner.classList.remove('hidden');
        document.getElementById('quad-timer').textContent = this.player.quadTimer.toFixed(1);
      } else {
        quadBanner.classList.add('hidden');
      }

      const heatWrap = document.getElementById('plasma-heat-wrap');
      if (heatWrap) {
        if (this.weapons.currentSlot === 5 || this.weapons.plasmaHeat > 0.01) {
          heatWrap.classList.remove('hidden');
          heatWrap.classList.toggle('overheated', this.weapons.plasmaOverheated);
          const pct = Math.round(this.weapons.plasmaHeat * 100);
          document.getElementById('plasma-heat-fill').style.width = pct + '%';
          document.getElementById('plasma-heat-label').textContent = this.weapons.plasmaOverheated
            ? `PRZEGRZANIE LUFY! CHŁODZENIE (${this.weapons.plasmaLockTimer.toFixed(1)}s)`
            : `TEMPERATURA PLAZMY: ${pct}%`;
        } else {
          heatWrap.classList.add('hidden');
        }
      }
    }

    _drawMinimap() {
      const mc = document.getElementById('minimap');
      const ctx = mc.getContext('2d');
      const w = mc.width;
      const mapSize = (this.map && this.map.mapSize) ? this.map.mapSize : 164;
      const half = mapSize / 2;
      const scale = w / mapSize;

      if (this.map && this.map.drawMinimap) {
        this.map.drawMinimap(ctx, w);
      } else {
        ctx.fillStyle = '#120a07';
        ctx.fillRect(0, 0, w, w);
      }

      if (this.mode === 'solo') {
        ctx.fillStyle = '#ff4422';
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          ctx.fillRect((e.basePos.x + half) * scale - 2, (e.basePos.z + half) * scale - 2, 4, 4);
        }
      } else if (this.mode === 'turniej') {
        this.remotePlayers.forEach((rp) => {
          if (!rp.alive) return;
          ctx.fillStyle = rp.colorHex;
          ctx.beginPath();
          ctx.arc((rp.basePos.x + half) * scale, (rp.basePos.z + half) * scale, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      const px = (this.player.pos.x + half) * scale;
      const pz = (this.player.pos.z + half) * scale;
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-this.player.yaw);
      ctx.fillStyle = '#7ae582';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _loop(now) {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const elapsed = now / 1000;

      if (this.map) {
        this.map.update(dt, elapsed, this.camera.position);
        // Zachowaj mnożnik siły oświetlenia również dla migoczących pochodni i latarń
        if (this.map.torchLights) {
          for (const t of this.map.torchLights) {
            if (t.light) t.light.intensity *= this.lightStrength;
          }
        }
        if (this.map.neonLights) {
          for (const n of this.map.neonLights) {
            if (n.light) n.light.intensity *= this.lightStrength;
          }
        }
      }

      this._updateAtmosphere(dt, elapsed);
      this.particles.update(dt);

      if (this.isPlaying && !this.paused && !this.roundOver) {
        if (!this.player.alive) {
          this.player.respawnTimer -= dt;
          if (this.player.respawnTimer <= 0) {
            this._respawnPlayer();
          }
        } else {
          this._updatePlayerMovement(dt);
          if (this.player.quadTimer > 0) {
            this.player.quadTimer = Math.max(0, this.player.quadTimer - dt);
          }

          if (this.mouseDown) {
            const eyePos = this.player.pos.clone().add(new THREE.Vector3(0, Quake.CONFIG.PLAYER.EYE_HEIGHT, 0));
            const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
            const targets = this._collectTargets();

            const fired = this.weapons.fire(
              eyePos,
              forward,
              this.player.quadTimer > 0,
              targets,
              (t, dmg, pt) => this._onTargetHit(t, dmg, pt),
              (netShot) => {
                if (this.mode === 'turniej') {
                  this.network.broadcast({ type: 'shoot', ...netShot });
                }
              }
            );
            if (fired) {
              const slotKick = (this.weapons.currentSlot === 2 || this.weapons.currentSlot === 3 || this.weapons.currentSlot === 4) ? 0.68 : 0.24;
              this.crosshairSpread = Math.min(1.0, this.crosshairSpread + slotKick);
            }
          }
        }

        const targets = this._collectTargets();
        this.weapons.update(
          dt,
          this.player.walkBob,
          targets,
          this.player.pos,
          this.player.vel,
          (t, dmg, pt) => this._onTargetHit(t, dmg, pt),
          (selfDmg) => {
            if (selfDmg > 0) this._takeDamage(selfDmg, 'Własna rakieta', false);
          }
        );

        if (this.mode === 'solo') {
          const enemyPrev = this._snapshotEnemyPositions();
          this.enemies.update(
            dt,
            this.player.pos,
            (dmg, src, srcPos) => this._takeDamage(dmg, src, false, false, srcPos),
            (nextWave) => {
              this.enemies.spawnWave(nextWave);
              this._announce(`FALA ${nextWave} NADCHODZI!`);
            },
            (killed, fellInVoid) => {
              this.player.score += killed.def.score;
              if (fellInVoid) {
                this._pushFeed(`${killed.def.name} spadł w otchłań kosmosu! (+${killed.def.score} pkt)`);
              }
            }
          );
          this._resolveEnemyCollisions(dt, enemyPrev);
        } else if (this.mode === 'turniej') {
          this.remotePlayers.forEach((rp) => rp.update(dt));
          this.netSyncTimer -= dt;
          if (this.netSyncTimer <= 0) {
            this.netSyncTimer = 0.05;
            this.network.broadcast({
              type: 'state',
              id: this.network.myId,
              nick: this.profile.nick,
              color: this.profile.color,
              pos: this.player.pos.toArray(),
              yaw: this.player.yaw,
              hp: Math.ceil(this.player.hp),
              alive: this.player.alive
            });
          }
        }

        this._updateHUD();
        this._drawMinimap();
      }

      // Aktualizacja uniformów filtra końcowego (aberracja chromatyczna, winieta, Quad, niskie HP)
      this.chromaSpike = Math.max(0, this.chromaSpike - dt * 2.4);
      this.hurtVignette = Math.max(0, this.hurtVignette - dt * 1.8);
      if (this.postPass && this.postPass.uniforms) {
        const quadOn = this.player.quadTimer > 0;
        const lowHpPulse = (this.isPlaying && this.player.alive && this.player.hp < 35)
          ? (0.35 + Math.sin(elapsed * 6.5) * 0.18)
          : 0.0;
        const quadPulse = quadOn ? (0.45 + Math.sin(elapsed * 5.0) * 0.15) : 0.0;
        this.postPass.uniforms.uChroma.value = this.chromaSpike * 0.85 + (quadOn ? 0.28 : 0.0);
        this.postPass.uniforms.uHurt.value = Math.max(this.hurtVignette, lowHpPulse);
        this.postPass.uniforms.uQuad.value = quadPulse;
      }

      this._drawCombatOverlay(dt);
      this._updateFlashlightBadge();

      if (this.composer && this.bloomEnabled) {
        this.composer.render(dt);
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      requestAnimationFrame((t) => this._loop(t));
    }

    _updatePlayerMovement(dt) {
      const cfg = Quake.CONFIG.PLAYER;
      const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
      const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));

      const moveDir = new THREE.Vector3();
      if (this.keys['KeyW'] || this.keys['ArrowUp']) moveDir.add(forward);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) moveDir.sub(forward);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) moveDir.add(right);
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveDir.sub(right);

      if (this.player.jumpPadTimer > 0) {
        this.player.jumpPadTimer = Math.max(0, this.player.jumpPadTimer - dt);
      }

      const speed = this.keys['ShiftLeft'] ? cfg.SPRINT_SPEED : cfg.MOVE_SPEED;
      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        if (this.player.grounded) {
          this.player.vel.x = moveDir.x * speed;
          this.player.vel.z = moveDir.z * speed;
          this.player.walkBob += dt * 13;
        } else if (this.player.jumpPadTimer <= 0) {
          this.player.vel.x = THREE.MathUtils.lerp(this.player.vel.x, moveDir.x * speed, dt * 3.0);
          this.player.vel.z = THREE.MathUtils.lerp(this.player.vel.z, moveDir.z * speed, dt * 3.0);
        }
      } else if (this.player.grounded) {
        this.player.vel.x *= 0.78;
        this.player.vel.z *= 0.78;
      } else if (this.player.jumpPadTimer <= 0) {
        const airDrag = Math.pow(0.85, dt);
        this.player.vel.x *= airDrag;
        this.player.vel.z *= airDrag;
      }

      if (this.keys['Space'] && this.player.grounded) {
        this.player.vel.y = cfg.JUMP_FORCE;
        this.player.grounded = false;
        this.audio.playJump();
      }

      if (this.player.lavaCooldown > 0) this.player.lavaCooldown -= dt;

      this.player.grounded = this.physics.resolvePlayer(this.player.pos, this.player.vel, dt, {
        onJumpPad: (jp) => {
          this.audio.playJumpPad();
          if (jp && (jp.boostX || jp.boostZ)) {
            this.player.jumpPadTimer = 2.0;
          }
        },
        onTeleport: () => {
          this.audio.playTeleport();
          this._flashScreen('rgba(56, 212, 255, 0.35)');
        },
        onLava: () => {
          if (this.player.lavaCooldown <= 0) {
            this.player.lavaCooldown = 0.45;
            this._takeDamage(18, 'Jezioro Lawy', false);
          }
        },
        onVoid: () => {
          this._takeDamage(9999, 'Otchłań Kosmosu', false, true);
        },
        onPickup: (p) => {
          let flashRgba = 'rgba(255, 200, 90, 0.24)';
          if (p.type === 'health') {
            if (this.player.hp >= cfg.MAX_HEALTH) return false;
            this.player.hp = Math.min(cfg.MAX_HEALTH, this.player.hp + p.value);
            flashRgba = 'rgba(56, 212, 106, 0.26)';
            this._showPickupToast(`+${p.value} ZDROWIA`, '#38d46a');
          } else if (p.type === 'armor') {
            if (this.player.armor >= cfg.MAX_ARMOR) return false;
            this.player.armor = Math.min(cfg.MAX_ARMOR, this.player.armor + p.value);
            flashRgba = 'rgba(56, 166, 255, 0.26)';
            this._showPickupToast(`+${p.value} PANCERZA`, '#38a6ff');
          } else if (p.type === 'ammo') {
            this.weapons.addAmmo(p.value);
            flashRgba = 'rgba(255, 190, 51, 0.26)';
            this._showPickupToast(`+${p.value} AMUNICJI`, '#ffbe33');
          } else if (p.type === 'quad') {
            this.player.quadTimer = p.value;
            flashRgba = 'rgba(199, 125, 255, 0.34)';
            this._announce('QUAD DAMAGE — 4X OBRAŻEŃ!');
            this._showPickupToast('QUAD DAMAGE — 4X OBRAŻEŃ!', '#c77dff');
          }
          this.audio.playPickup();
          this._flashScreen(flashRgba);
          return true;
        }
      });

      if (this.player.grounded) {
        this.player.jumpPadTimer = 0;
      }

      this.camera.position.copy(this.player.pos).add(new THREE.Vector3(0, cfg.EYE_HEIGHT, 0));
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.player.yaw;
      this.camera.rotation.x = this.player.pitch;
    }
  }

  window.addEventListener('DOMContentLoaded', async () => {
    try {
      await window.Quake._threeReady;
      window.Quake.game = new Game();
    } catch (err) {
      console.error(err);
    }
  });
})();
