(function () {
  window.Quake = window.Quake || {};

  class EnemyManager {
    constructor(scene, map, particles, audio) {
      this.scene = scene;
      this.map = map;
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
        this._createEnemy(typeKey, sp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)));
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
        hp: def.hp,
        radius: 0.85 * def.scale,
        alive: true,
        cooldown: 1.0 + Math.random()
      });
    }

    damageEnemy(enemy, amount, onEnemyKilled) {
      if (!enemy.alive) return;
      enemy.hp -= amount;
      if (enemy.hp <= 0) {
        enemy.alive = false;
        this.particles.spawnBurst(enemy.pos, 0xb81d13, 18, 7);
        this.scene.remove(enemy.mesh);
        if (onEnemyKilled) onEnemyKilled(enemy);
      }
    }

    update(dt, playerPos, onPlayerDamaged, onWaveCleared) {
      let aliveCount = 0;

      for (const e of this.enemies) {
        if (!e.alive) continue;
        aliveCount++;

        const toPlayer = playerPos.clone().sub(e.basePos);
        const horizDist = Math.hypot(toPlayer.x, toPlayer.z);
        e.mesh.lookAt(playerPos.x, e.basePos.y, playerPos.z);

        if (horizDist > 2.4) {
          const dirX = toPlayer.x / horizDist;
          const dirZ = toPlayer.z / horizDist;
          const nextX = e.basePos.x + dirX * e.def.speed * dt;
          const nextZ = e.basePos.z + dirZ * e.def.speed * dt;

          if (!(Math.abs(nextX) < 10.5 && Math.abs(nextZ) < 10.5 && e.basePos.y < 1)) {
            e.basePos.x = THREE.MathUtils.clamp(nextX, -43, 43);
            e.basePos.z = THREE.MathUtils.clamp(nextZ, -43, 43);
          }
        }

        e.mesh.position.copy(e.basePos);
        e.pos.copy(e.basePos).add(new THREE.Vector3(0, 1.0 * e.def.scale, 0));

        e.cooldown -= dt;
        if (e.cooldown <= 0 && horizDist <= e.def.attackRange) {
          e.cooldown = e.def.cooldown;
          if (horizDist < 2.8) {
            onPlayerDamaged(e.def.damage, e.def.name);
          } else {
            const shotDir = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)).sub(e.pos).normalize();
            const proj = new THREE.Mesh(
              new THREE.SphereGeometry(0.22, 6, 6),
              new THREE.MeshBasicMaterial({ color: e.typeKey === 'shambler' ? 0x66ccff : 0xff6611 })
            );
            proj.position.copy(e.pos);
            this.scene.add(proj);
            this.enemyShots.push({
              mesh: proj,
              vel: shotDir.multiplyScalar(22),
              damage: e.def.damage,
              sourceName: e.def.name,
              life: 3.0
            });
          }
        }
      }

      for (let i = this.enemyShots.length - 1; i >= 0; i--) {
        const s = this.enemyShots[i];
        s.life -= dt;
        s.mesh.position.addScaledVector(s.vel, dt);

        if (s.mesh.position.distanceTo(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0))) < 1.1) {
          onPlayerDamaged(s.damage, s.sourceName);
          this.scene.remove(s.mesh);
          this.enemyShots.splice(i, 1);
          continue;
        }

        if (s.life <= 0 || Math.abs(s.mesh.position.x) > 45 || Math.abs(s.mesh.position.z) > 45) {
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
