(function () {
  window.Quake = window.Quake || {};

  class ParticleSystem {
    constructor(scene) {
      this.scene = scene;
      this.particles = [];
      this.beams = [];
    }

    spawnBurst(pos, color, count = 10, speed = 7) {
      const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
      const mat = new THREE.MeshBasicMaterial({ color });
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(pos);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * speed * 2,
          Math.random() * speed + 1.5,
          (Math.random() - 0.5) * speed * 2
        );
        this.scene.add(m);
        this.particles.push({ mesh: m, vel, life: 0.45 + Math.random() * 0.25 });
      }
    }

    spawnBeam(start, end, color, thickness = 0.06, duration = 0.28) {
      const dist = start.distanceTo(end);
      if (dist < 0.1) return;
      const geo = new THREE.CylinderGeometry(thickness, thickness, dist, 6);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.lookAt(end);
      this.scene.add(mesh);
      this.beams.push({ mesh, life: duration, maxLife: duration });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.vel.y -= 18 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          this.particles.splice(i, 1);
        }
      }

      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        b.mesh.material.opacity = Math.max(0, b.life / b.maxLife);
        if (b.life <= 0) {
          this.scene.remove(b.mesh);
          this.beams.splice(i, 1);
        }
      }
    }
  }

  class WeaponSystem {
    constructor(scene, camera, physics, particles, audio) {
      this.scene = scene;
      this.camera = camera;
      this.physics = physics;
      this.particles = particles;
      this.audio = audio;

      this.currentSlot = 1;
      this.cooldown = 0;
      this.recoil = 0;
      this.plasmaHeat = 0;
      this.plasmaOverheated = false;
      this.plasmaLockTimer = 0;

      const W = Quake.CONFIG.WEAPONS;
      this.ammo = {
        1: W[1].startAmmo,
        2: W[2].startAmmo,
        3: W[3].startAmmo,
        4: W[4].startAmmo,
        5: W[5] ? W[5].startAmmo : 60
      };

      this.projectiles = [];
      this._buildViewModel();
    }

    resetAmmo() {
      const W = Quake.CONFIG.WEAPONS;
      for (const k of [1, 2, 3, 4, 5]) {
        if (W[k]) {
          this.ammo[k] = W[k].startAmmo;
        }
      }
      this.plasmaHeat = 0;
      this.plasmaOverheated = false;
      this.plasmaLockTimer = 0;
      this.selectWeapon(1);
    }

    _buildViewModel() {
      this.viewGroup = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, metalness: 0.7, roughness: 0.35 });
      const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7a4828, metalness: 0.6, roughness: 0.4 });

      this.gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), bodyMat);
      this.gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.52, 8), barrelMat);
      this.gunBarrel.rotation.x = Math.PI / 2;
      this.gunBarrel.position.set(0, 0.04, -0.35);

      this.muzzleCore = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.09, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xffaa44 })
      );
      this.muzzleCore.position.set(0, 0.04, -0.58);

      this.viewGroup.add(this.gunBody, this.gunBarrel, this.muzzleCore);
      this.viewGroup.position.set(0.28, -0.26, -0.45);
      this.camera.add(this.viewGroup);
    }

    selectWeapon(slot) {
      const w = Quake.CONFIG.WEAPONS[slot];
      if (!w) return;
      this.currentSlot = slot;
      this.muzzleCore.material.color.setHex(w.color);
      this.gunBarrel.scale.set(
        slot === 3 ? 1.5 : (slot === 5 ? 1.25 : 1),
        slot === 5 ? 1.25 : 1,
        slot === 4 ? 1.35 : 1
      );
    }

    getCurrentAmmo() {
      return this.ammo[this.currentSlot] || 0;
    }

    addAmmo(amount) {
      const W = Quake.CONFIG.WEAPONS;
      for (const k of [1, 2, 3, 4, 5]) {
        const w = W[k];
        if (!w) continue;
        const add = (k === 2 || k === 5) ? amount * 2 : Math.max(4, Math.round(amount * 0.6));
        this.ammo[k] = Math.min(w.maxAmmo, this.ammo[k] + add);
      }
    }

    fire(origin, forward, quadActive, targets, onHitCallback, onNetworkShoot) {
      const w = Quake.CONFIG.WEAPONS[this.currentSlot];
      if (!w) return false;
      if (this.currentSlot === 5 && this.plasmaOverheated) return false;
      if (this.cooldown > 0 || this.ammo[this.currentSlot] < w.ammoCost) return false;

      this.ammo[this.currentSlot] -= w.ammoCost;
      this.cooldown = w.cooldown;
      this.recoil = this.currentSlot === 5 ? 0.08 : 0.14;
      this.audio.playWeapon(this.currentSlot);

      const mult = quadActive ? 4 : 1;
      const muzzlePos = origin.clone().addScaledVector(forward, 0.7);
      muzzlePos.y -= 0.12;

      if (this.currentSlot === 5) {
        this.plasmaHeat = Math.min(1.0, this.plasmaHeat + (w.heatPerShot || 0.095));
        if (this.plasmaHeat >= 1.0) {
          this.plasmaOverheated = true;
          this.plasmaLockTimer = w.overheatLock || 1.4;
          if (this.audio.playOverheat) this.audio.playOverheat();
          this.particles.spawnBurst(muzzlePos, 0xff5522, 12, 4);
        }
      }

      if (w.type === 'hitscan') {
        const rays = [];
        for (let i = 0; i < w.pellets; i++) {
          const dir = forward.clone();
          dir.x += (Math.random() - 0.5) * w.spread;
          dir.y += (Math.random() - 0.5) * w.spread;
          dir.z += (Math.random() - 0.5) * w.spread;
          dir.normalize();

          const end = this._traceAndDamage(origin, dir, w.range, w.damage * mult, targets, onHitCallback);
          this.particles.spawnBeam(muzzlePos, end, w.color, 0.018, 0.12);
          rays.push(end);
        }
        if (onNetworkShoot) {
          onNetworkShoot({
            slot: this.currentSlot,
            origin: origin.toArray(),
            dir: forward.toArray(),
            end: rays[0].toArray(),
            quad: quadActive
          });
        }
      } else if (w.type === 'rail') {
        const end = this._traceAndDamage(origin, forward, w.range, w.damage * mult, targets, onHitCallback, true);
        this.particles.spawnBeam(muzzlePos, end, quadActive ? 0x4da6ff : w.color, 0.085, 0.48);
        this.particles.spawnBurst(end, w.color, 14, 6);
        if (onNetworkShoot) {
          onNetworkShoot({
            slot: this.currentSlot,
            origin: origin.toArray(),
            dir: forward.toArray(),
            end: end.toArray(),
            quad: quadActive
          });
        }
      } else if (w.type === 'projectile') {
        this.spawnProjectile(muzzlePos, forward, w, mult, true);
        if (onNetworkShoot) {
          onNetworkShoot({
            slot: this.currentSlot,
            origin: muzzlePos.toArray(),
            dir: forward.toArray(),
            quad: quadActive
          });
        }
      }

      return true;
    }

    spawnProjectile(pos, dir, w, mult = 1, isLocal = true) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(w.radius, 8, 8),
        new THREE.MeshBasicMaterial({ color: w.color })
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        vel: dir.clone().normalize().multiplyScalar(w.speed),
        weapon: w,
        damage: w.damage * mult,
        isLocal,
        life: 4.5
      });
    }

    _traceAndDamage(origin, dir, maxDist, damage, targets, onHitCallback, piercing = false) {
      const wallDist = this.physics.raycastWorld(origin, dir, maxDist);
      let hitPos = origin.clone().addScaledVector(dir, wallDist);
      let bestDist = wallDist;

      for (const t of targets) {
        if (!t.alive) continue;
        const toTarget = t.pos.clone().sub(origin);
        const proj = toTarget.dot(dir);
        if (proj < 0 || proj > (piercing ? wallDist : bestDist)) continue;

        const closestPt = origin.clone().addScaledVector(dir, proj);
        const distToCenter = closestPt.distanceTo(t.pos);
        if (distToCenter <= t.radius) {
          if (!piercing) {
            bestDist = proj;
            hitPos = closestPt;
          }
          this.particles.spawnBurst(closestPt, 0xff3311, 8, 5);
          if (onHitCallback) onHitCallback(t, damage, closestPt);
        }
      }

      this.particles.spawnBurst(hitPos, 0xffaa44, 4, 3.5);
      return hitPos;
    }

    update(dt, walkBob, targets, playerPos, playerVel, onHitCallback, onSelfSplash) {
      if (this.cooldown > 0) this.cooldown -= dt;
      if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 0.8);

      // Chłodzenie Działka Plazmowego
      const plasmaCfg = Quake.CONFIG.WEAPONS[5] || { coolRate: 0.36 };
      if (this.plasmaOverheated) {
        this.plasmaLockTimer -= dt;
        this.plasmaHeat = Math.max(0, this.plasmaHeat - plasmaCfg.coolRate * 1.2 * dt);
        if (this.plasmaLockTimer <= 0) {
          this.plasmaOverheated = false;
        }
      } else if (this.plasmaHeat > 0) {
        this.plasmaHeat = Math.max(0, this.plasmaHeat - plasmaCfg.coolRate * dt);
      }

      if (this.currentSlot === 5) {
        const c = new THREE.Color(0x00f0ff).lerp(new THREE.Color(0xff3311), this.plasmaHeat);
        this.muzzleCore.material.color.copy(c);
      }

      this.viewGroup.position.set(
        0.28 + Math.cos(walkBob * 0.5) * 0.015,
        -0.26 + Math.abs(Math.sin(walkBob)) * 0.015,
        -0.45 + this.recoil
      );

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        const stepVec = p.vel.clone().multiplyScalar(dt);
        const nextPos = p.mesh.position.clone().add(stepVec);

        let exploded = p.life <= 0;
        let hitTarget = null;

        const dist = stepVec.length();
        if (dist > 0.001) {
          const hitD = this.physics.raycastWorld(p.mesh.position, stepVec.clone().normalize(), dist + 0.15);
          if (hitD <= dist + 0.1) exploded = true;
        }

        if (!exploded) {
          for (const t of targets) {
            if (!t.alive) continue;
            if (nextPos.distanceTo(t.pos) <= t.radius + p.weapon.radius) {
              exploded = true;
              hitTarget = t;
              break;
            }
          }
        }

        p.mesh.position.copy(nextPos);

        if (exploded) {
          if (p.weapon.splash > 0) {
            this.audio.playExplosion();
            this.particles.spawnBurst(nextPos, p.weapon.color || 0xff5511, 20, 10);

            if (p.isLocal) {
              for (const t of targets) {
                if (!t.alive) continue;
                const d = nextPos.distanceTo(t.pos);
                if (d <= p.weapon.splash) {
                  const ratio = 1 - d / p.weapon.splash;
                  if (onHitCallback) onHitCallback(t, Math.round(p.damage * Math.max(0.25, ratio)), nextPos);
                }
              }
              const selfDist = nextPos.distanceTo(playerPos.clone().add(new THREE.Vector3(0, 0.9, 0)));
              if (selfDist <= p.weapon.splash) {
                const ratio = 1 - selfDist / p.weapon.splash;
                const push = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)).sub(nextPos).normalize();
                playerVel.addScaledVector(push, p.weapon.rocketJumpForce * Math.max(0.35, ratio));
                playerVel.y = Math.max(playerVel.y, p.weapon.rocketJumpForce * 0.85 * Math.max(0.4, ratio));
                const selfScale = typeof p.weapon.selfSplashScale === 'number' ? p.weapon.selfSplashScale : 0.35;
                if (onSelfSplash) onSelfSplash(Math.round(p.damage * selfScale * ratio));
              }
            }
          } else {
            this.particles.spawnBurst(nextPos, p.weapon.color, 6, 4);
            if (p.isLocal && hitTarget && onHitCallback) {
              onHitCallback(hitTarget, p.damage, nextPos);
            }
          }

          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  Quake.ParticleSystem = ParticleSystem;
  Quake.WeaponSystem = WeaponSystem;
})();