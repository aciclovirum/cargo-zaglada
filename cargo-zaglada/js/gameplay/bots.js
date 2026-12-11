(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // MENEDŻER BOTÓW AI DO TRYBU SKIRMISH (FREE-FOR-ALL DEATHMATCH)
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
      this.time = 0;

      this.profiles = [
        { id: 'bot_viper',    nick: 'Viper',    color: '#38d4ff', fav: 'rail',    speed: 7.8, acc: 0.72 },
        { id: 'bot_kowalski', nick: 'Kowalski', color: '#ff8822', fav: 'rocket',  speed: 7.2, acc: 0.65 },
        { id: 'bot_razor',    nick: 'Razor',    color: '#5cff78', fav: 'plasma',  speed: 8.2, acc: 0.68 },
        { id: 'bot_sarge',    nick: 'Sarge',    color: '#e63946', fav: 'shotgun', speed: 7.4, acc: 0.70 },
        { id: 'bot_anarki',   nick: 'Anarki',   color: '#c77dff', fav: 'mg',      speed: 8.6, acc: 0.64 }
      ];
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
      const rig = this._buildBotMesh(prof);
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
        armor: 50,
        score: 0,
        deaths: 0,
        alive: true,
        respawnTimer: 0,
        quadTimer: 0,
        basePos: spawnPos.clone(),
        pos: new THREE.Vector3(spawnPos.x, spawnPos.y + 1.0, spawnPos.z),
        vel: new THREE.Vector3(),
        radius: 0.65,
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

    _buildBotMesh(prof) {
      const root = new THREE.Group();
      const armorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(prof.color),
        roughness: 0.36,
        metalness: 0.65
      });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.58, metalness: 0.68 });
      const visorMat = new THREE.MeshBasicMaterial({ color: 0x99f6ff });
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.38, metalness: 0.82 });

      // Cień kontaktowy pod stopami
      const shC = document.createElement('canvas');
      shC.width = 32; shC.height = 32;
      const shCtx = shC.getContext('2d');
      const g = shCtx.createRadialGradient(16, 16, 2, 16, 16, 15);
      g.addColorStop(0, 'rgba(0,0,0,0.68)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      shCtx.fillStyle = g; shCtx.fillRect(0, 0, 32, 32);
      const shGeo = new THREE.PlaneGeometry(1.5, 1.5); shGeo.rotateX(-Math.PI / 2);
      const shadowDisc = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(shC), transparent: true, opacity: 0.85, depthWrite: false
      }));
      shadowDisc.position.y = 0.04;
      root.add(shadowDisc);

      // Nogi
      const legGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.84, 8);
      const legL = new THREE.Group(); legL.position.set(-0.20, 0.86, 0);
      const legLM = new THREE.Mesh(legGeo, darkMat); legLM.position.y = -0.42; legLM.castShadow = true;
      const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.34), armorMat); bootL.position.set(0, -0.78, 0.05);
      legL.add(legLM, bootL);

      const legR = new THREE.Group(); legR.position.set(0.20, 0.86, 0);
      const legRM = new THREE.Mesh(legGeo, darkMat); legRM.position.y = -0.42; legRM.castShadow = true;
      const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.34), armorMat); bootR.position.set(0, -0.78, 0.05);
      legR.add(legRM, bootR);

      // Tułów + naramienniki w kolorze bota
      const torso = new THREE.Group(); torso.position.y = 0.90;
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.68, 0.38), armorMat);
      chest.position.y = 0.36; chest.castShadow = true;
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.42), darkMat);
      core.position.y = 0.42;
      torso.add(chest, core);

      for (const sx of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.36), armorMat);
        pad.position.set(sx * 0.44, 0.62, 0); pad.rotation.z = -sx * 0.28;
        torso.add(pad);
      }

      // Hełm z jarzącym się wizjerem
      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.36), armorMat);
      helm.position.set(0, 0.88, 0.02); helm.castShadow = true;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.06), visorMat);
      visor.position.set(0, 0.88, 0.19);
      torso.add(helm, visor);

      // Ręka z bronią i rozbłyskiem wylotowym
      const armR = new THREE.Group(); armR.position.set(0.42, 0.56, 0.06);
      const armRM = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.54, 7), darkMat);
      armRM.rotation.x = Math.PI / 2; armRM.position.z = 0.25;
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.64), gunMat);
      gun.position.set(0, 0.02, 0.56);
      const flash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffcc44 }));
      flash.position.set(0, 0.02, 0.92); flash.visible = false;
      armR.add(armRM, gun, flash);
      torso.add(armR);

      // Fioletowa poświata Quad Damage wokół bota (ukryta gdy brak Quada)
      const quadRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.04, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xc77dff, transparent: true, opacity: 0.85 })
      );
      quadRing.rotation.x = Math.PI / 2;
      quadRing.position.y = 1.05;
      quadRing.visible = false;

      // Tabliczka z nickiem nad głową bota
      const nc = document.createElement('canvas');
      nc.width = 256; nc.height = 48;
      const nctx = nc.getContext('2d');
      nctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
      nctx.fillRect(16, 4, 224, 40);
      nctx.strokeStyle = prof.color; nctx.lineWidth = 3;
      nctx.strokeRect(16, 4, 224, 40);
      nctx.fillStyle = '#ffffff';
      nctx.font = 'bold 22px monospace';
      nctx.textAlign = 'center'; nctx.textBaseline = 'middle';
      nctx.fillText(prof.nick.toUpperCase(), 128, 25);
      const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(nc), transparent: true, depthTest: false
      }));
      nameSprite.position.set(0, 2.28, 0);
      nameSprite.scale.set(1.65, 0.32, 1);

      root.add(legL, legR, torso, quadRing, nameSprite);
      return { root, legL, legR, torso, armR, flash, quadRing, shadowDisc, armorMat, flashTimer: 0 };
    }

    damageBot(bot, damage, attackerId, attackerName, callbacks) {
      if (!bot || !bot.alive) return;
      const absorbed = Math.min(bot.armor, Math.round(damage * 0.55));
      bot.armor -= absorbed;
      bot.hp -= (damage - absorbed);

      if (this.particles && this.particles.spawnBurst) {
        this.particles.spawnBurst(bot.pos, 0xff4422, 8, 6.0);
      }

      if (bot.hp <= 0) {
        bot.hp = 0;
        bot.alive = false;
        bot.deaths += 1;
        bot.respawnTimer = 3.2;
        bot.quadTimer = 0;
        bot.mesh.visible = false;

        if (this.particles && this.particles.spawnBurst) {
          this.particles.spawnBurst(bot.pos, new THREE.Color(bot.colorHex).getHex(), 20, 9.5);
        }
        if (this.audio && this.audio.play3D) {
          this.audio.play3D('kill', bot.basePos, 0.85);
        }

        // Przyznaj punkt zabójcy (graczowi lub innemu botowi)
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
      const origin = bot.pos.clone().add(new THREE.Vector3(0, 0.25, 0));
      const tPos = isTargetPlayer
        ? targetObj.pos.clone().add(new THREE.Vector3(0, 1.15, 0))
        : targetObj.pos.clone();
      const dir = tPos.clone().sub(origin);
      const dist = dir.length() || 1;
      dir.divideScalar(dist);

      const dmgMult = bot.quadTimer > 0 ? 4 : 1;
      bot.rig.flash.visible = true;
      bot.rig.flashTimer = 0.07;

      // Wybór broni bota w zależności od dystansu i preferencji
      let weapon = 'mg';
      if (dist < 8.5) weapon = 'shotgun';
      else if (dist > 22.0 && (bot.prof.fav === 'rail' || Math.random() < 0.45)) weapon = 'rail';
      else if (dist > 11.0 && (bot.prof.fav === 'rocket' || Math.random() < 0.35)) weapon = 'rocket';
      else if (bot.prof.fav === 'plasma' || Math.random() < 0.35) weapon = 'plasma';

      if (this.audio && this.audio.play3D) {
        this.audio.play3D(weapon === 'rail' ? 'rail' : (weapon === 'rocket' ? 'rocket' : 'bot_shot'), bot.basePos, 0.65);
      }

      if (weapon === 'rail') {
        bot.fireCooldown = 1.65;
        const spread = (1 - bot.prof.acc) * 0.08;
        const sd = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        const end = origin.clone().addScaledVector(sd, Math.min(dist + 4, 65));
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(origin, end, bot.quadTimer > 0 ? 0xc77dff : 0x44f0ff, 0.065, 0.35);
        }
        if (Math.random() < bot.prof.acc * 0.68) {
          this._applyBotHit(bot, targetObj, isTargetPlayer, 45 * dmgMult, 'Railgun', callbacks);
        }
      } else if (weapon === 'rocket') {
        bot.fireCooldown = 1.25;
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
        bot.fireCooldown = 0.95;
        for (let p = 0; p < 4; p++) {
          const sd = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.14)).normalize();
          if (this.particles && this.particles.spawnBeam) {
            this.particles.spawnBeam(origin, origin.clone().addScaledVector(sd, Math.min(dist + 1.5, 16)), 0xffaa33, 0.015, 0.08);
          }
        }
        if (Math.random() < bot.prof.acc * 0.80) {
          this._applyBotHit(bot, targetObj, isTargetPlayer, 22 * dmgMult, 'Strzelba', callbacks);
        }
      } else {
        bot.fireCooldown = 0.24;
        const col = weapon === 'plasma' ? 0x38d4ff : 0xffcc44;
        if (this.particles && this.particles.spawnBeam) {
          this.particles.spawnBeam(origin, origin.clone().addScaledVector(dir, Math.min(dist + 2, 35)), col, weapon === 'plasma' ? 0.032 : 0.018, 0.09);
        }
        if (Math.random() < bot.prof.acc * 0.58) {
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
          if (b.respawnTimer <= 0) {
            const sp = this._pickSpawnPoint(i + Math.floor(this.time));
            b.basePos.copy(sp);
            b.pos.set(sp.x, sp.y + 1.0, sp.z);
            b.hp = 100; b.armor = 50; b.alive = true; b.airVel = null; b.fallVel = 0;
            b.mesh.position.copy(b.basePos);
            b.mesh.visible = true;
          }
          continue;
        }

        if (b.quadTimer > 0) b.quadTimer = Math.max(0, b.quadTimer - dt);
        b.rig.quadRing.visible = b.quadTimer > 0;
        if (b.quadTimer > 0) b.rig.quadRing.rotation.z = this.time * 3.5;

        if (b.rig.flashTimer > 0) {
          b.rig.flashTimer -= dt;
          if (b.rig.flashTimer <= 0) b.rig.flash.visible = false;
        }

        // Upadek w otchłań
        if (b.basePos.y < voidY) {
          this.damageBot(b, 9999, null, 'Otchłań', callbacks);
          continue;
        }

        // 1. Paraboliczny lot ze skoczni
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
          b.rig.shadowDisc.visible = false;
          continue;
        }
        b.rig.shadowDisc.visible = true;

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
              if (p.type === 'health' && b.hp < b.maxHp) { b.hp = Math.min(b.maxHp, b.hp + p.value); took = true; }
              else if (p.type === 'armor' && b.armor < 100) { b.armor = Math.min(100, b.armor + p.value); took = true; }
              else if (p.type === 'quad') {
                b.quadTimer = p.value; took = true;
                if (callbacks && callbacks.onFeed) callbacks.onFeed(`${b.nick} ZDOBYŁ QUAD DAMAGE!`);
              }
              if (took) {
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

        b.basePos.x += (mx * b.prof.speed + b.vel.x) * dt;
        b.basePos.z += (mz * b.prof.speed + b.vel.z) * dt;
        b.vel.multiplyScalar(Math.pow(0.08, dt));

        this._resolveWallPush(b.basePos, b.radius);
        const gY = this._findGroundY(b.basePos.x, b.basePos.y, b.basePos.z);
        if (gY > -Infinity) {
          if (b.basePos.y > gY + 0.08) {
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

        // Animacja biegu
        b.walkPhase += dt * 10.5;
        b.rig.legL.rotation.x = Math.sin(b.walkPhase) * 0.65;
        b.rig.legR.rotation.x = -Math.sin(b.walkPhase) * 0.65;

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
