(function () {
  window.Quake = window.Quake || {};

  class EnemyManager {
    constructor(scene, map, physics, particles, audio) {
      this.scene = scene;
      this.map = map;
      this.physics = physics;
      this.particles = particles;
      this.audio = audio;
      this.enemies = [];
      this.enemyShots = [];
      this.wave = 1;
      this.waveTimer = 0;

      // Współdzielone geometrie pocisków wrogów (zero alokacji podczas walki)
      this.shotCoreGeo = new THREE.SphereGeometry(0.14, 8, 8);
      this.shotAuraGeo = new THREE.SphereGeometry(0.26, 10, 10);
      this.shotCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.shotAuraFireMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.65 });
      this.shotAuraLightningMat = new THREE.MeshBasicMaterial({ color: 0x38d4ff, transparent: true, opacity: 0.7 });

      // Współdzielone geometrie pasków zdrowia
      this.hpBgGeo = new THREE.PlaneGeometry(1.15, 0.14);
      this.hpFillGeo = new THREE.PlaneGeometry(1.07, 0.08);
      this.hpBgMat = new THREE.MeshBasicMaterial({
        color: 0x0b0e14,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      });
    }

    clear() {
      for (const e of this.enemies) {
        if (e.mesh) {
          this.scene.remove(e.mesh);
          this._disposeEnemyMaterials(e);
        }
      }
      for (const s of this.enemyShots) {
        if (s.mesh) this.scene.remove(s.mesh);
      }
      this.enemies = [];
      this.enemyShots = [];
      this.wave = 1;
    }

    _disposeEnemyMaterials(enemy) {
      if (enemy.armorMat) enemy.armorMat.dispose();
      if (enemy.hpFillMat) enemy.hpFillMat.dispose();
    }

    spawnWave(waveNum) {
      this.wave = waveNum;
      const count = 3 + waveNum * 2;
      const types = ['grunt'];
      if (waveNum >= 1) types.push('ogre');
      if (waveNum >= 2) types.push('knight');
      if (waveNum >= 3) types.push('shambler');

      for (let i = 0; i < count; i++) {
        const typeKey = (waveNum >= 3 && i === 0)
          ? 'shambler'
          : types[i % types.length];
        const sp = this.map.spawnPoints[(i + waveNum) % this.map.spawnPoints.length];
        const offsetX = (Math.random() - 0.5) * 2.2;
        const offsetZ = (Math.random() - 0.5) * 2.2;
        const spawnPos = sp.clone();
        if (this.physics.hasGroundAt(sp.x + offsetX, sp.y, sp.z + offsetZ, 1.5)) {
          spawnPos.x += offsetX;
          spawnPos.z += offsetZ;
        }
        this._createEnemy(typeKey, spawnPos);
      }
    }

    _buildEnemyRig(typeKey, def) {
      const s = def.scale;
      const root = new THREE.Group();

      // Główny materiał pancerza/skóry (klonowany na wroga, aby błyskał przy trafieniu)
      const armorMat = new THREE.MeshStandardMaterial({
        color: def.color,
        roughness: typeKey === 'knight' ? 0.35 : 0.65,
        metalness: typeKey === 'knight' ? 0.72 : 0.25,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0
      });

      const darkMetalMat = new THREE.MeshStandardMaterial({
        color: 0x22262e,
        roughness: 0.4,
        metalness: 0.78
      });

      const trimMat = new THREE.MeshStandardMaterial({
        color: typeKey === 'shambler' ? 0x6ea8d9 : (typeKey === 'knight' ? 0x8f2d2d : 0x7a5c38),
        roughness: 0.45,
        metalness: 0.55
      });

      const eyeColor = typeKey === 'shambler' ? 0x38d4ff : (typeKey === 'knight' ? 0xd938ff : 0xff3311);
      const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

      // 1. NOGI (animowane wahadłowo przy marszu)
      const legGeo = new THREE.BoxGeometry(0.28 * s, 0.72 * s, 0.30 * s);
      const bootGeo = new THREE.BoxGeometry(0.30 * s, 0.16 * s, 0.38 * s);

      const legL = new THREE.Group();
      legL.position.set(-0.22 * s, 0.72 * s, 0);
      const legMeshL = new THREE.Mesh(legGeo, armorMat);
      legMeshL.position.y = -0.36 * s;
      legMeshL.castShadow = true;
      const bootL = new THREE.Mesh(bootGeo, darkMetalMat);
      bootL.position.set(0, -0.66 * s, 0.04 * s);
      legL.add(legMeshL, bootL);

      const legR = new THREE.Group();
      legR.position.set(0.22 * s, 0.72 * s, 0);
      const legMeshR = new THREE.Mesh(legGeo, armorMat);
      legMeshR.position.y = -0.36 * s;
      legMeshR.castShadow = true;
      const bootR = new THREE.Mesh(bootGeo, darkMetalMat);
      bootR.position.set(0, -0.66 * s, 0.04 * s);
      legR.add(legMeshR, bootR);

      // 2. TUŁÓW + OPANCERZENIE KLASY
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 0.72 * s, 0);

      const torsoW = (typeKey === 'shambler' || typeKey === 'ogre') ? 1.05 * s : 0.86 * s;
      const torsoH = 0.88 * s;
      const torsoD = (typeKey === 'shambler') ? 0.72 * s : 0.56 * s;
      const chest = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), armorMat);
      chest.position.y = torsoH / 2;
      chest.castShadow = true;
      torsoGroup.add(chest);

      // Pas taktyczny
      const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.05 * s, 0.14 * s, torsoD + 0.05 * s), darkMetalMat);
      belt.position.y = 0.08 * s;
      torsoGroup.add(belt);

      // Naramienniki
      const pauldronGeo = new THREE.BoxGeometry(0.36 * s, 0.28 * s, 0.44 * s);
      const pauldronL = new THREE.Mesh(pauldronGeo, trimMat);
      pauldronL.position.set(-(torsoW / 2 + 0.12 * s), torsoH - 0.06 * s, 0);
      const pauldronR = new THREE.Mesh(pauldronGeo, trimMat);
      pauldronR.position.set(torsoW / 2 + 0.12 * s, torsoH - 0.06 * s, 0);
      torsoGroup.add(pauldronL, pauldronR);

      // Detale charakterystyczne dla klasy
      if (typeKey === 'knight') {
        const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * s, 0), eyeMat);
        coreCrystal.position.set(0, torsoH * 0.58, torsoD / 2 + 0.04 * s);
        torsoGroup.add(coreCrystal);
      } else if (typeKey === 'shambler') {
        // Kryształy wyładowań łukowych na plecach Szamblera
        const spireGeo = new THREE.ConeGeometry(0.10 * s, 0.45 * s, 6);
        const spireL = new THREE.Mesh(spireGeo, eyeMat);
        spireL.position.set(-0.26 * s, torsoH + 0.12 * s, -0.18 * s);
        spireL.rotation.x = -0.35;
        const spireR = new THREE.Mesh(spireGeo, eyeMat);
        spireR.position.set(0.26 * s, torsoH + 0.12 * s, -0.18 * s);
        spireR.rotation.x = -0.35;
        torsoGroup.add(spireL, spireR);
      }

      // 3. GŁOWA, HEŁM I ŚWIECĄCY WIZJER
      const headGroup = new THREE.Group();
      headGroup.position.set(0, torsoH + 0.22 * s, 0);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.44 * s, 0.46 * s), darkMetalMat);
      head.castShadow = true;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.10 * s, 0.06 * s), eyeMat);
      visor.position.set(0, 0.03 * s, 0.22 * s);
      headGroup.add(head, visor);

      if (typeKey === 'knight' || typeKey === 'shambler') {
        const hornGeo = new THREE.ConeGeometry(0.06 * s, 0.28 * s, 6);
        const hornL = new THREE.Mesh(hornGeo, trimMat);
        hornL.position.set(-0.22 * s, 0.26 * s, 0.04 * s);
        hornL.rotation.z = 0.35;
        const hornR = new THREE.Mesh(hornGeo, trimMat);
        hornR.position.set(0.22 * s, 0.26 * s, 0.04 * s);
        hornR.rotation.z = -0.35;
        headGroup.add(hornL, hornR);
      } else {
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.10 * s, 0.48 * s), trimMat);
        crest.position.set(0, 0.24 * s, 0);
        headGroup.add(crest);
      }
      torsoGroup.add(headGroup);

      // 4. RAMIONA I UZBROJENIE KLASY
      const armGeo = new THREE.BoxGeometry(0.24 * s, 0.64 * s, 0.24 * s);
      const armL = new THREE.Group();
      armL.position.set(-(torsoW / 2 + 0.15 * s), torsoH - 0.14 * s, 0);
      const armMeshL = new THREE.Mesh(armGeo, armorMat);
      armMeshL.position.y = -0.26 * s;
      armL.add(armMeshL);

      const armR = new THREE.Group();
      armR.position.set(torsoW / 2 + 0.15 * s, torsoH - 0.14 * s, 0);
      const armMeshR = new THREE.Mesh(armGeo, armorMat);
      armMeshR.position.y = -0.26 * s;
      armR.add(armMeshR);

      if (typeKey === 'grunt') {
        // Karabin energetyczny
        const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.14 * s, 0.62 * s), darkMetalMat);
        gun.position.set(0, -0.46 * s, 0.28 * s);
        const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.08 * s, 0.10 * s), eyeMat);
        muzzle.position.set(0, -0.46 * s, 0.60 * s);
        armR.add(gun, muzzle);
      } else if (typeKey === 'ogre') {
        // Granatnik + Piła łańcuchowa
        const launcher = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.12 * s, 0.68 * s, 10), darkMetalMat);
        launcher.rotation.x = Math.PI / 2;
        launcher.position.set(0, -0.46 * s, 0.30 * s);
        const saw = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.16 * s, 0.64 * s), trimMat);
        saw.position.set(0, -0.48 * s, 0.28 * s);
        armR.add(launcher);
        armL.add(saw);
      } else if (typeKey === 'knight') {
        // Miecz runiczny + tarcza
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.14 * s, 0.85 * s), eyeMat);
        blade.position.set(0, -0.46 * s, 0.42 * s);
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.10 * s, 0.72 * s, 0.48 * s), darkMetalMat);
        shield.position.set(-0.10 * s, -0.34 * s, 0.18 * s);
        armR.add(blade);
        armL.add(shield);
      } else if (typeKey === 'shambler') {
        // Błyskawicowe szpony na obu łapach
        const clawGeo = new THREE.ConeGeometry(0.08 * s, 0.36 * s, 5);
        clawGeo.rotateX(Math.PI / 2);
        const clawL = new THREE.Mesh(clawGeo, eyeMat);
        clawL.position.set(0, -0.52 * s, 0.24 * s);
        const clawR = new THREE.Mesh(clawGeo, eyeMat);
        clawR.position.set(0, -0.52 * s, 0.24 * s);
        armL.add(clawL);
        armR.add(clawR);
      }

      root.add(legL, legR, torsoGroup);
      torsoGroup.add(armL, armR);

      // 5. PASEK ZDROWIA NAD GŁOWĄ PRZECIWNIKA
      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, (torsoH + 1.32 * s), 0);

      const hpBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
      const hpFillMat = new THREE.MeshBasicMaterial({ color: 0x38d46a, side: THREE.DoubleSide });
      const hpFill = new THREE.Mesh(this.hpFillGeo, hpFillMat);
      hpFill.position.z = 0.01;

      hpBarGroup.add(hpBg, hpFill);
      hpBarGroup.visible = false;
      root.add(hpBarGroup);

      return {
        root,
        armorMat,
        legL,
        legR,
        armL,
        armR,
        torsoGroup,
        hpBarGroup,
        hpFill,
        hpFillMat
      };
    }

    _createEnemy(typeKey, pos) {
      const def = Quake.CONFIG.ENEMIES[typeKey];
      const rig = this._buildEnemyRig(typeKey, def);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);

      this.enemies.push({
        id: 'enemy_' + Math.random().toString(36).slice(2, 8),
        kind: 'enemy',
        typeKey,
        def,
        mesh: rig.root,
        armorMat: rig.armorMat,
        legL: rig.legL,
        legR: rig.legR,
        armL: rig.armL,
        armR: rig.armR,
        torsoGroup: rig.torsoGroup,
        hpBarGroup: rig.hpBarGroup,
        hpFill: rig.hpFill,
        hpFillMat: rig.hpFillMat,
        pos: pos.clone().add(new THREE.Vector3(0, 1.0 * def.scale, 0)),
        basePos: pos.clone(),
        vel: new THREE.Vector3(),
        hp: def.hp,
        maxHp: def.hp,
        radius: 0.85 * def.scale,
        alive: true,
        walkPhase: Math.random() * 6.28,
        hitFlash: 0,
        attackAnim: 0,
        cooldown: 1.0 + Math.random()
      });
    }

    damageEnemy(enemy, amount, onEnemyKilled, knockbackDir = null) {
      if (!enemy.alive) return;
      enemy.hp -= amount;
      enemy.hitFlash = 0.14;

      if (enemy.armorMat) {
        enemy.armorMat.emissive.setHex(0xff3b1f);
        enemy.armorMat.emissiveIntensity = 1.4;
      }

      // Aktualizacja paska zdrowia nad głową wroga
      if (enemy.hpBarGroup && enemy.hpFill && enemy.hpFillMat) {
        const ratio = THREE.MathUtils.clamp(enemy.hp / enemy.maxHp, 0, 1);
        enemy.hpBarGroup.visible = true;
        enemy.hpFill.scale.x = Math.max(0.01, ratio);
        enemy.hpFill.position.x = -(1 - ratio) * 0.535;
        if (ratio > 0.5) {
          enemy.hpFillMat.color.setHex(0x38d46a);
        } else if (ratio > 0.25) {
          enemy.hpFillMat.color.setHex(0xffbe33);
        } else {
          enemy.hpFillMat.color.setHex(0xff3311);
        }
      }

      if (knockbackDir) {
        enemy.vel.addScaledVector(knockbackDir, Math.min(12, amount * 0.14));
      }
      if (enemy.hp <= 0) {
        enemy.alive = false;
        this.particles.spawnBurst(enemy.pos, 0xb81d13, 18, 7);
        this.scene.remove(enemy.mesh);
        this._disposeEnemyMaterials(enemy);
        if (onEnemyKilled) onEnemyKilled(enemy);
      }
    }

    // Sprawdza, czy pomiędzy przeciwnikiem a graczem nie ma ściany, kolumny, stropu ani muru labiryntu
    _hasLineOfSight(fromPos, targetPos) {
      const toTarget = targetPos.clone().sub(fromPos);
      const dist = toTarget.length();
      if (dist < 0.15) return true;
      const dir = toTarget.divideScalar(dist);
      const wallDist = this.physics.raycastWorld(fromPos, dir, dist);
      return wallDist >= dist - 0.35;
    }

    update(dt, playerPos, onPlayerDamaged, onWaveCleared, onEnemyKilled) {
      let aliveCount = 0;
      const voidLimit = typeof this.map.voidY === 'number' ? this.map.voidY : -14;
      const halfBound = ((this.map && this.map.mapSize ? this.map.mapSize : 164) * 0.5) - 2;
      const playerTargetPt = playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));

      for (const e of this.enemies) {
        if (!e.alive) continue;
        aliveCount++;

        const toPlayer = playerPos.clone().sub(e.basePos);
        const horizDist = Math.hypot(toPlayer.x, toPlayer.z);
        e.mesh.lookAt(playerPos.x, e.basePos.y, playerPos.z);

        // Wygaśnięcie rozbłysku trafienia
        if (e.hitFlash > 0) {
          e.hitFlash -= dt;
          if (e.hitFlash <= 0 && e.armorMat) {
            e.armorMat.emissive.setHex(0x000000);
            e.armorMat.emissiveIntensity = 0;
          }
        }

        if (e.attackAnim > 0) {
          e.attackAnim = Math.max(0, e.attackAnim - dt * 4.5);
        }

        e.basePos.addScaledVector(e.vel, dt);
        e.vel.x *= 0.86;
        e.vel.z *= 0.86;

        const hasFloor = this.physics.hasGroundAt(e.basePos.x, e.basePos.y, e.basePos.z, 1.2);
        if (!hasFloor) {
          e.vel.y -= 24 * dt;
          e.basePos.y += e.vel.y * dt;
        } else {
          e.vel.y = 0;
        }

        if (e.basePos.y < voidLimit) {
          e.alive = false;
          this.particles.spawnBurst(e.pos, 0x38d4ff, 14, 6);
          this.scene.remove(e.mesh);
          this._disposeEnemyMaterials(e);
          if (onEnemyKilled) onEnemyKilled(e, true);
          aliveCount--;
          continue;
        }

        let isMoving = false;
        if (hasFloor && horizDist > 2.4) {
          const dirX = toPlayer.x / horizDist;
          const dirZ = toPlayer.z / horizDist;
          const nextX = e.basePos.x + dirX * e.def.speed * dt;
          const nextZ = e.basePos.z + dirZ * e.def.speed * dt;

          const safeAhead = this.physics.hasGroundAt(nextX, e.basePos.y, nextZ, 2.5);
          const inLava = this.map.id === 'twierdza'
            && Math.abs(nextX) < 12.2
            && Math.abs(nextZ) < 12.2
            && e.basePos.y > -2.5
            && e.basePos.y < 1.0;

          if (safeAhead && !inLava) {
            e.basePos.x = THREE.MathUtils.clamp(nextX, -halfBound, halfBound);
            e.basePos.z = THREE.MathUtils.clamp(nextZ, -halfBound, halfBound);
            isMoving = true;
          }
        }

        // Proceduralna animacja nóg, ramion i tułowia
        if (isMoving) {
          e.walkPhase += dt * e.def.speed * 1.9;
          const swing = Math.sin(e.walkPhase) * 0.55;
          e.legL.rotation.x = swing;
          e.legR.rotation.x = -swing;
          e.armL.rotation.x = -swing * 0.45;
          e.torsoGroup.position.y = (0.72 + Math.abs(Math.cos(e.walkPhase)) * 0.045) * e.def.scale;
        } else {
          e.legL.rotation.x *= 0.82;
          e.legR.rotation.x *= 0.82;
          e.armL.rotation.x *= 0.82;
          e.torsoGroup.position.y = 0.72 * e.def.scale;
        }

        // Animacja zamachu / odrzutu broni przy ataku
        e.armR.rotation.x = -0.25 - Math.sin(e.attackAnim * Math.PI) * 0.75;

        // Pasek zdrowia obraca się w stronę gracza (widoczny po trafieniu lub z bliska)
        if (e.hpBarGroup) {
          if (e.hp < e.maxHp || horizDist < 20) {
            e.hpBarGroup.visible = true;
            e.hpBarGroup.lookAt(playerPos.x, e.basePos.y + 2.2 * e.def.scale, playerPos.z);
          } else {
            e.hpBarGroup.visible = false;
          }
        }

        e.mesh.position.copy(e.basePos);
        e.pos.copy(e.basePos).add(new THREE.Vector3(0, 1.0 * e.def.scale, 0));

        e.cooldown -= dt;
        if (e.cooldown <= 0 && horizDist <= e.def.attackRange) {
          if (!this._hasLineOfSight(e.pos, playerTargetPt)) {
            e.cooldown = 0.25;
            continue;
          }

          e.cooldown = e.def.cooldown;
          e.attackAnim = 1.0;

          if (horizDist < 2.8) {
            onPlayerDamaged(e.def.damage, e.def.name);
          } else {
            const shotDir = playerTargetPt.clone().sub(e.pos).normalize();
            const isLightning = e.typeKey === 'shambler';
            const shotColor = isLightning ? 0x38d4ff : 0xff6611;

            const projGroup = new THREE.Group();
            const core = new THREE.Mesh(this.shotCoreGeo, this.shotCoreMat);
            const aura = new THREE.Mesh(
              this.shotAuraGeo,
              isLightning ? this.shotAuraLightningMat : this.shotAuraFireMat
            );
            projGroup.add(core, aura);
            projGroup.position.copy(e.pos);
            this.scene.add(projGroup);

            this.enemyShots.push({
              mesh: projGroup,
              vel: shotDir.multiplyScalar(22),
              damage: e.def.damage,
              sourceName: e.def.name,
              color: shotColor,
              life: 3.5
            });
          }
        }
      }

      // Pociski wrogów — sprawdzają kolizje ze ścianami i rozbijają się o osłony
      const shotBound = halfBound + 20;
      for (let i = this.enemyShots.length - 1; i >= 0; i--) {
        const s = this.enemyShots[i];
        s.life -= dt;

        const stepVec = s.vel.clone().multiplyScalar(dt);
        const stepLen = stepVec.length();
        if (stepLen > 0.001) {
          const stepDir = stepVec.clone().normalize();
          const hitWallDist = this.physics.raycastWorld(s.mesh.position, stepDir, stepLen + 0.15);
          if (hitWallDist <= stepLen + 0.1) {
            const impactPos = s.mesh.position.clone().addScaledVector(stepDir, hitWallDist);
            this.particles.spawnBurst(impactPos, s.color || 0xff6611, 6, 4);
            this.scene.remove(s.mesh);
            this.enemyShots.splice(i, 1);
            continue;
          }
        }

        s.mesh.position.add(stepVec);

        if (s.mesh.position.distanceTo(playerTargetPt) < 0.95) {
          onPlayerDamaged(s.damage, s.sourceName);
          this.scene.remove(s.mesh);
          this.enemyShots.splice(i, 1);
          continue;
        }

        if (s.life <= 0 || Math.abs(s.mesh.position.x) > shotBound || Math.abs(s.mesh.position.z) > shotBound) {
          this.scene.remove(s.mesh);
          this.enemyShots.splice(i, 1);
        }
      }

      if (aliveCount === 0 && this.enemies.length > 0) {
        this.enemies = [];
        if (onWaveCleared) onWaveCleared(this.wave + 1);
      }
    }
  }

  Quake.EnemyManager = EnemyManager;
})();
