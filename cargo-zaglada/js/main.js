(function () {
  window.Quake = window.Quake || {};

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x1f0d09, 0.014);

      this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.1, 220);
      this.scene.add(this.camera);

      // Oświetlenie globalne
      const hemi = new THREE.HemisphereLight(0xffb48a, 0x26140e, 0.72);
      this.scene.add(hemi);

      const dirLight = new THREE.DirectionalLight(0xffcf9e, 0.85);
      dirLight.position.set(28, 46, 22);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.set(1024, 1024);
      dirLight.shadow.camera.near = 5;
      dirLight.shadow.camera.far = 130;
      const d = 48;
      dirLight.shadow.camera.left = -d;
      dirLight.shadow.camera.right = d;
      dirLight.shadow.camera.top = d;
      dirLight.shadow.camera.bottom = -d;
      this.scene.add(dirLight);

      // Podsystemy
      this.tex = new Quake.TextureFactory();
      this.scene.add(this.tex.createSkyDome());

      this.audio = new Quake.AudioEngine();
      this.map = new Quake.MapTwierdza(this.scene, this.tex);
      this.map.build();

      this.physics = new Quake.PhysicsWorld(this.map);
      this.particles = new Quake.ParticleSystem(this.scene);
      this.weapons = new Quake.WeaponSystem(this.scene, this.camera, this.physics, this.particles, this.audio);
      this.enemies = new Quake.EnemyManager(this.scene, this.map, this.particles, this.audio);

      this.remotePlayers = new Map();
      this.network = new Quake.NetworkManager({
        onStatus: (txt) => { document.getElementById('net-status').textContent = 'Status sieci: ' + txt; },
        onRosterUpdate: (players, limit) => this._updateScoreboard(players, limit),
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
      this.mode = 'none'; // 'solo' | 'turniej'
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
        lavaCooldown: 0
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
    }

    _bindEvents() {
      window.addEventListener('resize', () => this._onResize());

      document.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;
        if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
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
        if (next > 4) next = 1;
        if (next < 1) next = 4;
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

      // Kontrolki menu
      document.getElementById('input-sens').addEventListener('input', (e) => {
        this.sensitivity = parseFloat(e.target.value);
        document.getElementById('sens-val').textContent = this.sensitivity.toFixed(1);
      });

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
      this.canvas.classList.remove('pixelated');
      if (q === 'high') {
        this.renderer.shadowMap.enabled = true;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      } else if (q === 'medium') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(1);
      } else if (q === 'retro') {
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(0.45);
        this.canvas.classList.add('pixelated');
      }
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    _onResize() {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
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

      this.mode = 'solo';
      this.roundOver = false;
      this.player.score = 0;
      this.player.deaths = 0;
      this._respawnPlayer();

      this.enemies.clear();
      this.enemies.spawnWave(1);
      this._announce('FALA 1 — OCZYŚĆ SEKTOR CARGO!');
      this._enterArena();
    }

    async _startTurniej(asHost) {
      this._readProfile();
      this.audio.init();
      this.enemies.clear();
      this._clearRemotePlayers();

      const room = document.getElementById('input-room').value.trim() || Quake.CONFIG.DEFAULT_ROOM;
      const limit = parseInt(document.getElementById('select-limit').value, 10) || 10;

      const ok = asHost
        ? await this.network.hostTurniej(room, limit, this.profile)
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

    _takeDamage(amount, sourceNameOrId, isNetworkPlayer = false) {
      if (!this.player.alive || this.roundOver) return;
      this.audio.playHurt();
      this._flashScreen('rgba(210, 25, 10, 0.36)');

      const absorbed = Math.min(this.player.armor, Math.round(amount * 0.6));
      this.player.armor -= absorbed;
      this.player.hp -= (amount - absorbed);

      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.player.alive = false;
        this.player.deaths += 1;
        this.player.respawnTimer = Quake.CONFIG.PLAYER.RESPAWN_DELAY;
        this._announce('ZOSTAŁEŚ WYELIMINOWANY!');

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
      this.particles.spawnBurst(b.pos, 0xff5511, 26, 12);

      if (broadcast && this.mode === 'turniej') {
        this.network.broadcast({ type: 'barrel', index });
      }

      const radius = 6.5;
      if (this.mode === 'solo') {
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const d = b.pos.distanceTo(e.pos);
          if (d <= radius) {
            this.enemies.damageEnemy(e, Math.round(95 * (1 - d / radius)), (killed) => {
              this.player.score += killed.def.score;
              this._pushFeed(`Wybuch beczki zniszczył: ${killed.def.name} (+${killed.def.score} pkt)`);
            });
          }
        }
      }

      const selfDist = b.pos.distanceTo(this.player.pos);
      if (selfDist <= radius) {
        this._takeDamage(Math.round(70 * (1 - selfDist / radius)), 'Wybuchowa Beczka', false);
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

    _onTargetHit(target, damage) {
      this._triggerHitmarker();
      if (target.kind === 'barrel') {
        const b = this.map.barrels[target.index];
        if (b && b.alive) {
          b.hp -= damage;
          if (b.hp <= 0) this._detonateBarrel(target.index, true);
        }
      } else if (target.kind === 'enemy') {
        this.enemies.damageEnemy(target, damage, (killed) => {
          this.player.score += killed.def.score;
          this._pushFeed(`Wyeliminowano: ${killed.def.name} (+${killed.def.score} pkt)`);
        });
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
    }

    _drawMinimap() {
      const mc = document.getElementById('minimap');
      const ctx = mc.getContext('2d');
      const w = mc.width;
      const scale = w / 92;

      ctx.fillStyle = '#120a07';
      ctx.fillRect(0, 0, w, w);

      ctx.fillStyle = '#a82808';
      ctx.fillRect((46 - 10) * scale, (46 - 10) * scale, 20 * scale, 20 * scale);

      ctx.fillStyle = '#3b2419';
      ctx.fillRect((46 - 43) * scale, (46 - 28) * scale, 18 * scale, 56 * scale);
      ctx.fillRect((46 + 25) * scale, (46 - 28) * scale, 18 * scale, 56 * scale);

      if (this.mode === 'solo') {
        ctx.fillStyle = '#ff4422';
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          ctx.fillRect((e.basePos.x + 46) * scale - 2, (e.basePos.z + 46) * scale - 2, 4, 4);
        }
      } else if (this.mode === 'turniej') {
        this.remotePlayers.forEach((rp) => {
          if (!rp.alive) return;
          ctx.fillStyle = rp.colorHex;
          ctx.beginPath();
          ctx.arc((rp.basePos.x + 46) * scale, (rp.basePos.z + 46) * scale, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      const px = (this.player.pos.x + 46) * scale;
      const pz = (this.player.pos.z + 46) * scale;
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

      this.map.update(dt, elapsed);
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

            this.weapons.fire(
              eyePos,
              forward,
              this.player.quadTimer > 0,
              targets,
              (t, dmg) => this._onTargetHit(t, dmg),
              (netShot) => {
                if (this.mode === 'turniej') {
                  this.network.broadcast({ type: 'shoot', ...netShot });
                }
              }
            );
          }
        }

        const targets = this._collectTargets();
        this.weapons.update(
          dt,
          this.player.walkBob,
          targets,
          this.player.pos,
          this.player.vel,
          (t, dmg) => this._onTargetHit(t, dmg),
          (selfDmg) => {
            if (selfDmg > 0) this._takeDamage(selfDmg, 'Własna rakieta', false);
          }
        );

        if (this.mode === 'solo') {
          this.enemies.update(
            dt,
            this.player.pos,
            (dmg, src) => this._takeDamage(dmg, src, false),
            (nextWave) => {
              this.enemies.spawnWave(nextWave);
              this._announce(`FALA ${nextWave} NADCHODZI!`);
            }
          );
        } else if (this.mode === 'turniej') {
          this.remotePlayers.forEach((rp) => rp.update(dt));
          this.netSyncTimer -= dt;
          if (this.netSyncTimer <= 0) {
            this.netSyncTimer = 0.05; // 20 Hz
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

      this.renderer.render(this.scene, this.camera);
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

      const speed = this.keys['ShiftLeft'] ? cfg.SPRINT_SPEED : cfg.MOVE_SPEED;
      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        this.player.vel.x = moveDir.x * speed;
        this.player.vel.z = moveDir.z * speed;
        if (this.player.grounded) this.player.walkBob += dt * 13;
      } else {
        this.player.vel.x *= 0.78;
        this.player.vel.z *= 0.78;
      }

      if (this.keys['Space'] && this.player.grounded) {
        this.player.vel.y = cfg.JUMP_FORCE;
        this.player.grounded = false;
        this.audio.playJump();
      }

      if (this.player.lavaCooldown > 0) this.player.lavaCooldown -= dt;

      this.player.grounded = this.physics.resolvePlayer(this.player.pos, this.player.vel, dt, {
        onJumpPad: () => this.audio.playJumpPad(),
        onTeleport: () => {
          this.audio.playTeleport();
          this._flashScreen('rgba(145, 65, 255, 0.35)');
        },
        onLava: () => {
          if (this.player.lavaCooldown <= 0) {
            this.player.lavaCooldown = 0.45;
            this._takeDamage(18, 'Jezioro Lawy', false);
          }
        },
        onPickup: (p) => {
          if (p.type === 'health') {
            if (this.player.hp >= cfg.MAX_HEALTH) return false;
            this.player.hp = Math.min(cfg.MAX_HEALTH, this.player.hp + p.value);
          } else if (p.type === 'armor') {
            if (this.player.armor >= cfg.MAX_ARMOR) return false;
            this.player.armor = Math.min(cfg.MAX_ARMOR, this.player.armor + p.value);
          } else if (p.type === 'ammo') {
            this.weapons.addAmmo(p.value);
          } else if (p.type === 'quad') {
            this.player.quadTimer = p.value;
            this._announce('QUAD DAMAGE — 4X OBRAŻEŃ!');
          }
          this.audio.playPickup();
          this._flashScreen('rgba(255, 200, 90, 0.22)');
          return true;
        }
      });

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
