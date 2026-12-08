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
    }

    clear() {
      for (const e of this.enemies) {
        if (e.mesh) this.scene.remove(e.mesh);
      }
      for (const s of this.enemyShots) {
        if (s.mesh) this.scene.remove(s.mesh);
      }
      this.enemies = [];
      this.enemyShots = [];
      this.wave = 1;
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

    _createEnemy(typeKey, pos) {
      const def = Quake.CONFIG.ENEMIES[typeKey];
      const group = new THREE.Group();

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.95 * def.scale, 1.3 * def.scale, 0.65 * def.scale),
        new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.7 })
      );
      body.position.y = 1.05 * def.scale;
      body.castShadow = true;

      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.55 * def.scale, 0.5 * def.scale, 0.55 * def.scale),
        new THREE.MeshStandardMaterial({ color: 0x2b1d18 })
      );
      head.position.y = 1.92 * def.scale;

      const eyes = new THREE.Mesh(
        new THREE.BoxGeometry(0.36 * def.scale, 0.1 * def.scale, 0.58 * def.scale),
        new THREE.MeshBasicMaterial({ color: 0xff3311 })
      );
      eyes.position.y = 1.94 * def.scale;

      group.add(body, head, eyes);
      group.position.copy(pos);
      this.scene.add(group);

      this.enemies.push({
        id: 'enemy_' + Math.random().toString(36).slice(2, 8),
        kind: 'enemy',
        typeKey,
        def,
        mesh: group,
        pos: pos.clone().add(new THREE.Vector3(0, 1.0 * def.scale, 0)),
        basePos: pos.clone(),
        vel: new THREE.Vector3(),
        hp: def.hp,
        radius: 0.85 * def.scale,
        alive: true,
        cooldown: 1.0 + Math.random()
      });
    }

    damageEnemy(enemy, amount, onEnemyKilled, knockbackDir = null) {
      if (!enemy.alive) return;
      enemy.hp -= amount;
      if (knockbackDir) {
        enemy.vel.addScaledVector(knockbackDir, Math.min(12, amount * 0.14));
      }
      if (enemy.hp <= 0) {
        enemy.alive = false;
        this.particles.spawnBurst(enemy.pos, 0xb81d13, 18, 7);
        this.scene.remove(enemy.mesh);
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
          if (onEnemyKilled) onEnemyKilled(e, true);
          aliveCount--;
          continue;
        }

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
          }
        }

        e.mesh.position.copy(e.basePos);
        e.pos.copy(e.basePos).add(new THREE.Vector3(0, 1.0 * e.def.scale, 0));

        e.cooldown -= dt;
        if (e.cooldown <= 0 && horizDist <= e.def.attackRange) {
          // Przeciwnik atakuje tylko wtedy, gdy ma czystą linię wzroku (bez przeszkód po drodze)
          if (!this._hasLineOfSight(e.pos, playerTargetPt)) {
            e.cooldown = 0.25;
            continue;
          }

          e.cooldown = e.def.cooldown;
          if (horizDist < 2.8) {
            onPlayerDamaged(e.def.damage, e.def.name);
          } else {
            const shotDir = playerTargetPt.clone().sub(e.pos).normalize();
            const shotColor = e.typeKey === 'shambler' ? 0x66ccff : 0xff6611;
            const proj = new THREE.Mesh(
              new THREE.SphereGeometry(0.22, 6, 6),
              new THREE.MeshBasicMaterial({ color: shotColor })
            );
            proj.position.copy(e.pos);
            this.scene.add(proj);
            this.enemyShots.push({
              mesh: proj,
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
