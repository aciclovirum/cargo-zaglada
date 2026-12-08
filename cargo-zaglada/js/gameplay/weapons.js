(function () {
  window.Quake = window.Quake || {};

  class ParticleSystem {
    constructor(scene) {
      this.scene = scene;
      this.particles = [];
      this.beams = [];
      this.shockwaves = [];
      this.fireballs = [];

      // Współdzielone geometrie (zero alokacji podczas strzelania i wybuchów)
      this.geoBurst = new THREE.BoxGeometry(0.13, 0.13, 0.13);
      this.geoSmoke = new THREE.DodecahedronGeometry(0.24, 0);
      this.geoRing = new THREE.RingGeometry(0.35, 0.75, 20);
      this.geoSphereInner = new THREE.SphereGeometry(0.45, 10, 8);
      this.geoSphereOuter = new THREE.SphereGeometry(0.75, 12, 10);
      this.geoBeam = new THREE.CylinderGeometry(1, 1, 1, 8);
      this.geoBeam.rotateX(Math.PI / 2);

      // Pula stałych świateł dynamicznych w scenie (zapobiega rekompilacji shaderów WebGL!)
      this.lightPool = [];
      for (let i = 0; i < 4; i++) {
        const light = new THREE.PointLight(0xff6622, 0, 18);
        this.scene.add(light);
        this.lightPool.push({
          light,
          maxIntensity: 0,
          life: 0,
          maxLife: 0.25
        });
      }
      this._lightCursor = 0;

      // Pamięć podręczna materiałów dla iskier
      this._burstMats = new Map();
    }

    _getBurstMat(color) {
      let mat = this._burstMats.get(color);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color });
        this._burstMats.set(color, mat);
      }
      return mat;
    }

    _triggerFlashLight(pos, color, intensity = 3.5, distance = 16, duration = 0.25) {
      const slot = this.lightPool[this._lightCursor];
      this._lightCursor = (this._lightCursor + 1) % this.lightPool.length;
      slot.light.position.copy(pos);
      slot.light.color.setHex(color);
      slot.light.distance = distance;
      slot.light.intensity = intensity;
      slot.maxIntensity = intensity;
      slot.life = duration;
      slot.maxLife = duration;
    }

    spawnBurst(pos, color, count = 10, speed = 7) {
      const mat = this._getBurstMat(color);
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= 180) {
          const oldest = this.particles.shift();
          this.scene.remove(oldest.mesh);
          if (oldest.ownMat && oldest.mesh.material) oldest.mesh.material.dispose();
        }
        const m = new THREE.Mesh(this.geoBurst, mat);
        m.position.copy(pos);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * speed * 2,
          Math.random() * speed + 1.5,
          (Math.random() - 0.5) * speed * 2
        );
        m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          ownMat: false,
          vel,
          gravity: 18,
          drag: 0.98,
          scaleEnd: 0.2,
          life: 0.38 + Math.random() * 0.24,
          maxLife: 0.62
        });
      }
    }

    spawnSmoke(pos, color = 0x443c38, count = 3, speed = 1.6, size = 0.26) {
      const baseScale = size / 0.24;
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= 180) {
          const oldest = this.particles.shift();
          this.scene.remove(oldest.mesh);
          if (oldest.ownMat && oldest.mesh.material) oldest.mesh.material.dispose();
        }
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.42
        });
        const m = new THREE.Mesh(this.geoSmoke, mat);
        m.scale.setScalar(baseScale);
        m.position.copy(pos).add(new THREE.Vector3(
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25
        ));
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          0.9 + Math.random() * speed,
          (Math.random() - 0.5) * speed
        );
        this.scene.add(m);
        const life = 0.42 + Math.random() * 0.3;
        this.particles.push({
          mesh: m,
          ownMat: true,
          vel,
          gravity: -1.8,
          drag: 0.95,
          baseScale,
          scaleEnd: 2.1,
          life,
          maxLife: life
        });
      }
    }

    spawnShockwave(pos, color = 0xff6622, maxRadius = 5.0, duration = 0.32) {
      if (this.shockwaves.length >= 14) {
        const oldest = this.shockwaves.shift();
        this.scene.remove(oldest.mesh);
        oldest.mesh.material.dispose();
      }
      const mat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      });
      const ring = new THREE.Mesh(this.geoRing, mat);
      ring.position.copy(pos);
      ring.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.35;
      ring.rotation.y = (Math.random() - 0.5) * 0.35;
      this.scene.add(ring);

      this.shockwaves.push({
        mesh: ring,
        maxRadius,
        life: duration,
        maxLife: duration
      });
    }

    spawnExplosion(pos, color = 0xff5511, radius = 5.0) {
      const isCompact = radius <= 2.2;
      const scale = Math.max(0.45, radius / 5.0);

      // Kompaktowy wybuch (np. Plazma) bez ciężkich kul ognia i dymu przy szybkostrzelności
      if (isCompact) {
        this.spawnShockwave(pos, color, 1.85, 0.22);
        this.spawnBurst(pos, color, 7, 6.5);
        this._triggerFlashLight(pos, color, 2.2, 11, 0.14);
        return;
      }

      if (this.fireballs.length >= 8) {
        const oldest = this.fireballs.shift();
        this.scene.remove(oldest.inner);
        this.scene.remove(oldest.outer);
        oldest.inner.material.dispose();
        oldest.outer.material.dispose();
      }

      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95
      });
      const inner = new THREE.Mesh(this.geoSphereInner, innerMat);
      inner.scale.setScalar(scale);
      inner.position.copy(pos);
      this.scene.add(inner);

      const outerMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.78
      });
      const outer = new THREE.Mesh(this.geoSphereOuter, outerMat);
      outer.scale.setScalar(scale);
      outer.position.copy(pos);
      this.scene.add(outer);

      const dur = 0.28 + 0.08 * scale;
      this.fireballs.push({
        inner,
        outer,
        baseScale: scale,
        targetScale: 3.3 * scale,
        life: dur,
        maxLife: dur
      });

      this.spawnShockwave(pos, color, Math.max(2.0, radius * 0.95), 0.34);
      this._triggerFlashLight(pos, color, 4.5 * scale, 18 * scale, 0.3);
      this.spawnBurst(pos, color, Math.round(18 * scale), 10.5 * scale);
      this.spawnSmoke(pos, 0x2c2420, 4, 2.2, 0.34);
    }

    spawnBeam(start, end, color, thickness = 0.06, duration = 0.28) {
      const dist = start.distanceTo(end);
      if (dist < 0.1) return;

      if (this.beams.length >= 24) {
        const oldest = this.beams.shift();
        this.scene.remove(oldest.mesh);
        oldest.mesh.material.dispose();
      }

      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(this.geoBeam, mat);
      mesh.scale.set(thickness, thickness, dist);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.lookAt(end);
      this.scene.add(mesh);
      this.beams.push({ mesh, thickness, dist, life: duration, maxLife: duration });

      if (thickness >= 0.06) {
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
        const coreMesh = new THREE.Mesh(this.geoBeam, coreMat);
        const coreT = thickness * 0.38;
        coreMesh.scale.set(coreT, coreT, dist);
        coreMesh.position.copy(start).lerp(end, 0.5);
        coreMesh.lookAt(end);
        this.scene.add(coreMesh);
        this.beams.push({ mesh: coreMesh, thickness: coreT, dist, life: duration * 0.85, maxLife: duration * 0.85 });
      }
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.vel.y -= (p.gravity !== undefined ? p.gravity : 18) * dt;
        if (p.drag) {
          p.vel.multiplyScalar(p.drag);
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += dt * 4;
        p.mesh.rotation.y += dt * 5;

        const ratio = Math.max(0, p.life / (p.maxLife || 0.6));
        if (p.ownMat && p.mesh.material) {
          p.mesh.material.opacity = ratio * 0.45;
        }
        if (p.scaleEnd) {
          const s = (p.baseScale || 1.0) * THREE.MathUtils.lerp(p.scaleEnd, 1.0, ratio);
          p.mesh.scale.setScalar(s);
        }

        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          if (p.ownMat && p.mesh.material) p.mesh.material.dispose();
          this.particles.splice(i, 1);
        }
      }

      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        const ratio = Math.max(0, b.life / b.maxLife);
        b.mesh.material.opacity = ratio;
        b.mesh.scale.set(b.thickness * ratio, b.thickness * ratio, b.dist);
        if (b.life <= 0) {
          this.scene.remove(b.mesh);
          b.mesh.material.dispose();
          this.beams.splice(i, 1);
        }
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life -= dt;
        const progress = 1 - Math.max(0, sw.life / sw.maxLife);
        const s = 1 + progress * sw.maxRadius * 1.4;
        sw.mesh.scale.setScalar(s);
        sw.mesh.material.opacity = (1 - progress) * 0.8;
        if (sw.life <= 0) {
          this.scene.remove(sw.mesh);
          sw.mesh.material.dispose();
          this.shockwaves.splice(i, 1);
        }
      }

      for (let i = this.fireballs.length - 1; i >= 0; i--) {
        const fb = this.fireballs[i];
        fb.life -= dt;
        const progress = 1 - Math.max(0, fb.life / fb.maxLife);
        const ease = 1 - Math.pow(1 - progress, 3);
        const s = fb.baseScale * 0.5 + ease * fb.targetScale;

        fb.inner.scale.setScalar(s * 0.72);
        fb.outer.scale.setScalar(s);
        fb.inner.material.opacity = Math.max(0, 1 - progress * 1.35);
        fb.outer.material.opacity = Math.max(0, (1 - progress) * 0.78);

        if (fb.life <= 0) {
          this.scene.remove(fb.inner);
          this.scene.remove(fb.outer);
          fb.inner.material.dispose();
          fb.outer.material.dispose();
          this.fireballs.splice(i, 1);
        }
      }

      for (const fl of this.lightPool) {
        if (fl.life > 0) {
          fl.life -= dt;
          const ratio = Math.max(0, fl.life / fl.maxLife);
          fl.light.intensity = fl.maxIntensity * ratio * ratio;
        } else if (fl.light.intensity > 0) {
          fl.light.intensity = 0;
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
      this.recoilPitch = 0;
      this.switchAnim = 0;
      this.nailSpinSpeed = 0;
      this.flashTimer = 0;

      this.plasmaHeat = 0;
      this.plasmaOverheated = false;
      this.plasmaLockTimer = 0;

      // Współdzielone geometrie i materiały dla pocisków (zero narzutu przy szybkostrzelności!)
      const rocketBodyGeo = new THREE.CylinderGeometry(0.09, 0.10, 0.58, 10);
      rocketBodyGeo.rotateX(Math.PI / 2);
      const rocketNoseGeo = new THREE.ConeGeometry(0.095, 0.22, 10);
      rocketNoseGeo.rotateX(Math.PI / 2);
      const nailGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.36, 6);
      nailGeo.rotateX(Math.PI / 2);

      this.projAssets = {
        rocketBodyGeo,
        rocketNoseGeo,
        rocketFlameGeo: new THREE.SphereGeometry(0.11, 8, 8),
        rocketBodyMat: new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.75, roughness: 0.35 }),
        rocketNoseMat: new THREE.MeshBasicMaterial({ color: 0xff4518 }),
        rocketFlameMat: new THREE.MeshBasicMaterial({ color: 0xffcc44 }),
        plasmaCoreGeo: new THREE.SphereGeometry(0.11, 8, 8),
        plasmaAuraGeo: new THREE.SphereGeometry(0.22, 10, 10),
        plasmaCoreMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        plasmaAuraMat: new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.55 }),
        nailGeo,
        nailMat: new THREE.MeshBasicMaterial({ color: 0xffcc55 })
      };

      const W = Quake.CONFIG.WEAPONS;
      this.ammo = {
        1: W[1].startAmmo,
        2: W[2].startAmmo,
        3: W[3].startAmmo,
        4: W[4].startAmmo,
        5: W[5] ? W[5].startAmmo : 60
      };

      this.projectiles = [];
      this.weaponModels = {};
      this.muzzleOffsets = {
        1: new THREE.Vector3(0, 0.03, -0.78),
        2: new THREE.Vector3(0, 0.02, -0.80),
        3: new THREE.Vector3(0, 0.04, -0.86),
        4: new THREE.Vector3(0, 0.03, -0.88),
        5: new THREE.Vector3(0, 0.02, -0.78)
      };

      this._buildViewModel();
      this.selectWeapon(1);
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

      const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x252830, metalness: 0.82, roughness: 0.28 });
      const matGunmetal = new THREE.MeshStandardMaterial({ color: 0x454b56, metalness: 0.74, roughness: 0.36 });
      const matBrass = new THREE.MeshStandardMaterial({ color: 0xc28438, metalness: 0.80, roughness: 0.30 });
      const matWood = new THREE.MeshStandardMaterial({ color: 0x5c321c, metalness: 0.08, roughness: 0.75 });
      const matHazard = new THREE.MeshStandardMaterial({ color: 0xd9681e, metalness: 0.35, roughness: 0.45 });

      // 1. STRZELBA DWULUFOWA
      const g1 = new THREE.Group();
      const stock1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.34), matWood);
      stock1.position.set(0, -0.04, 0.12);
      stock1.rotation.x = 0.16;

      const receiver1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.24), matDarkSteel);
      receiver1.position.set(0, 0.01, -0.10);

      const breach1 = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.05, 0.08), matBrass);
      breach1.position.set(0, 0.04, -0.18);

      const barrelGeo1 = new THREE.CylinderGeometry(0.029, 0.032, 0.58, 12);
      barrelGeo1.rotateX(Math.PI / 2);
      const barrelL = new THREE.Mesh(barrelGeo1, matGunmetal);
      barrelL.position.set(-0.031, 0.035, -0.47);
      const barrelR = new THREE.Mesh(barrelGeo1, matGunmetal);
      barrelR.position.set(0.031, 0.035, -0.47);

      const pump1 = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.075, 0.24), matWood);
      pump1.position.set(0, -0.015, -0.40);

      const sight1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.02), matBrass);
      sight1.position.set(0, 0.072, -0.73);

      g1.add(stock1, receiver1, breach1, barrelL, barrelR, pump1, sight1);
      this.weaponModels[1] = g1;

      // 2. GWOŹDZIARKA ROTACYJNA
      const g2 = new THREE.Group();
      const body2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.38), matDarkSteel);
      body2.position.set(0, 0.0, -0.08);

      const handle2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.28), matGunmetal);
      handle2.position.set(0, 0.115, -0.08);

      const drumGeo2 = new THREE.CylinderGeometry(0.085, 0.085, 0.11, 14);
      drumGeo2.rotateZ(Math.PI / 2);
      const drum2 = new THREE.Mesh(drumGeo2, matBrass);
      drum2.position.set(-0.11, -0.02, -0.12);

      this.nailRotor = new THREE.Group();
      this.nailRotor.position.set(0, 0.02, -0.48);
      const subBarrelGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.56, 8);
      subBarrelGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const sb = new THREE.Mesh(subBarrelGeo, matGunmetal);
        sb.position.set(Math.cos(ang) * 0.036, Math.sin(ang) * 0.036, 0);
        this.nailRotor.add(sb);
      }
      const clampGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.035, 14);
      clampGeo.rotateX(Math.PI / 2);
      const clampFront = new THREE.Mesh(clampGeo, matDarkSteel);
      clampFront.position.z = -0.22;
      const clampMid = new THREE.Mesh(clampGeo, matBrass);
      clampMid.position.z = 0.04;
      this.nailRotor.add(clampFront, clampMid);

      g2.add(body2, handle2, drum2, this.nailRotor);
      this.weaponModels[2] = g2;

      // 3. RAKIETNICA
      const g3 = new THREE.Group();
      const tubeGeo3 = new THREE.CylinderGeometry(0.082, 0.086, 0.84, 16);
      tubeGeo3.rotateX(Math.PI / 2);
      const tube3 = new THREE.Mesh(tubeGeo3, matDarkSteel);
      tube3.position.set(0, 0.04, -0.34);

      const muzzleCollarGeo = new THREE.CylinderGeometry(0.098, 0.092, 0.11, 16);
      muzzleCollarGeo.rotateX(Math.PI / 2);
      const muzzleCollar3 = new THREE.Mesh(muzzleCollarGeo, matHazard);
      muzzleCollar3.position.set(0, 0.04, -0.76);

      const rearBellGeo = new THREE.CylinderGeometry(0.086, 0.105, 0.12, 16);
      rearBellGeo.rotateX(Math.PI / 2);
      const rearBell3 = new THREE.Mesh(rearBellGeo, matGunmetal);
      rearBell3.position.set(0, 0.04, 0.10);

      const magBox3 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.28), matHazard);
      magBox3.position.set(0.09, -0.02, -0.24);

      const scopeMount3 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.14), matGunmetal);
      scopeMount3.position.set(-0.04, 0.135, -0.26);
      const scopeLens3 = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.032, 0.02),
        new THREE.MeshBasicMaterial({ color: 0xff4518 })
      );
      scopeLens3.position.set(-0.04, 0.145, -0.20);

      g3.add(tube3, muzzleCollar3, rearBell3, magBox3, scopeMount3, scopeLens3);
      this.weaponModels[3] = g3;

      // 4. RAILGUN
      const g4 = new THREE.Group();
      const stock4 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.34), matDarkSteel);
      stock4.position.set(0, -0.01, -0.02);

      const topRail4 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.035, 0.66), matGunmetal);
      topRail4.position.set(0, 0.075, -0.48);
      const botRail4 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.66), matGunmetal);
      botRail4.position.set(0, -0.025, -0.48);

      this.railCoreMat = new THREE.MeshBasicMaterial({ color: 0x38d4ff });
      const railCore4 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.64), this.railCoreMat);
      railCore4.position.set(0, 0.025, -0.48);

      this.railRings = [];
      const ringGeo4 = new THREE.TorusGeometry(0.072, 0.011, 8, 18);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(ringGeo4, matDarkSteel);
        ring.position.set(0, 0.025, -0.34 - i * 0.19);
        g4.add(ring);
        this.railRings.push(ring);
      }

      const scope4 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.22), matDarkSteel);
      scope4.position.set(0, 0.12, -0.18);

      g4.add(stock4, topRail4, botRail4, railCore4, scope4);
      this.weaponModels[4] = g4;

      // 5. DZIAŁKO PLAZMOWE
      const g5 = new THREE.Group();
      const cowling5 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.56), matGunmetal);
      cowling5.position.set(0, 0.01, -0.24);

      const shroud5 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.24), matDarkSteel);
      shroud5.position.set(0, 0.015, -0.60);

      const emitterGeo5 = new THREE.CylinderGeometry(0.042, 0.052, 0.14, 12);
      emitterGeo5.rotateX(Math.PI / 2);
      const emitter5 = new THREE.Mesh(emitterGeo5, matDarkSteel);
      emitter5.position.set(0, 0.02, -0.73);

      this.plasmaCoreMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const plasmaCore5 = new THREE.Mesh(new THREE.BoxGeometry(0.162, 0.045, 0.44), this.plasmaCoreMat);
      plasmaCore5.position.set(0, 0.02, -0.26);

      this.plasmaFins = [];
      for (let i = 0; i < 5; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.032, 0.035), this.plasmaCoreMat);
        fin.position.set(0, 0.10, -0.14 - i * 0.095);
        g5.add(fin);
        this.plasmaFins.push(fin);
      }

      g5.add(cowling5, shroud5, emitter5, plasmaCore5);
      this.weaponModels[5] = g5;

      for (const slot of [1, 2, 3, 4, 5]) {
        this.weaponModels[slot].visible = (slot === 1);
        this.viewGroup.add(this.weaponModels[slot]);
      }

      // Rozbłysk wylotowy FPP + jedno stałe światło broni (zero zmian liczby świateł w scenie!)
      this.muzzleFlash = new THREE.Group();
      this.muzzleFlashMat = new THREE.MeshBasicMaterial({
        color: 0xffaa44,
        transparent: true,
        opacity: 0.95
      });
      const spikeA = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.muzzleFlashMat);
      spikeA.scale.set(1.6, 0.35, 0.35);
      const spikeB = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.muzzleFlashMat);
      spikeB.scale.set(0.35, 1.6, 0.35);
      const spikeC = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      this.muzzleFlash.add(spikeA, spikeB, spikeC);
      this.muzzleFlash.visible = false;
      this.viewGroup.add(this.muzzleFlash);

      this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 14);
      this.muzzleLight.position.set(0, 0.08, -0.95);
      this.viewGroup.add(this.muzzleLight);

      this.muzzleCore = { material: this.muzzleFlashMat };

      this.viewGroup.position.set(0.28, -0.26, -0.42);
      this.camera.add(this.viewGroup);
    }

    selectWeapon(slot) {
      const w = Quake.CONFIG.WEAPONS[slot];
      if (!w) return;
      if (this.currentSlot !== slot) {
        this.switchAnim = 1.0;
      }
      this.currentSlot = slot;
      for (const k of [1, 2, 3, 4, 5]) {
        if (this.weaponModels[k]) {
          this.weaponModels[k].visible = (k === slot);
        }
      }
      this.muzzleFlashMat.color.setHex(w.color);
      this.muzzleLight.color.setHex(w.color);
      const offset = this.muzzleOffsets[slot];
      if (offset) {
        this.muzzleFlash.position.copy(offset);
      }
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

      if (this.currentSlot === 1) {
        this.recoil = 0.18;
        this.recoilPitch = 0.16;
      } else if (this.currentSlot === 2) {
        this.recoil = 0.055;
        this.recoilPitch = 0.035;
        this.nailSpinSpeed = 24;
      } else if (this.currentSlot === 3) {
        this.recoil = 0.22;
        this.recoilPitch = 0.19;
      } else if (this.currentSlot === 4) {
        this.recoil = 0.20;
        this.recoilPitch = 0.15;
      } else {
        this.recoil = 0.065;
        this.recoilPitch = 0.04;
      }

      const flashColor = quadActive ? 0x4da6ff : w.color;
      this.muzzleFlashMat.color.setHex(flashColor);
      this.muzzleLight.color.setHex(flashColor);
      this.muzzleLight.intensity = 2.6;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      const flashScale = (this.currentSlot === 1 || this.currentSlot === 3) ? 1.35 : 0.9;
      this.muzzleFlash.scale.setScalar(flashScale * (0.85 + Math.random() * 0.35));
      this.flashTimer = 0.065;

      this.audio.playWeapon(this.currentSlot);

      const mult = quadActive ? 4 : 1;
      const muzzlePos = origin.clone().addScaledVector(forward, 0.75);
      muzzlePos.y -= 0.12;

      if (this.currentSlot === 5) {
        this.plasmaHeat = Math.min(1.0, this.plasmaHeat + (w.heatPerShot || 0.095));
        if (this.plasmaHeat >= 1.0) {
          this.plasmaOverheated = true;
          this.plasmaLockTimer = w.overheatLock || 1.4;
          if (this.audio.playOverheat) this.audio.playOverheat();
          this.particles.spawnBurst(muzzlePos, 0xff5522, 12, 4.5);
          this.particles.spawnSmoke(muzzlePos, 0xd9e8f5, 3, 1.5, 0.2);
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
        this.particles.spawnSmoke(muzzlePos, 0x8a7d72, 2, 1.2, 0.16);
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
        const beamCol = quadActive ? 0x4da6ff : w.color;
        const end = this._traceAndDamage(origin, forward, w.range, w.damage * mult, targets, onHitCallback, true);
        this.particles.spawnBeam(muzzlePos, end, beamCol, 0.09, 0.52);
        this.particles.spawnShockwave(end, beamCol, 1.8, 0.28);
        this.particles.spawnBurst(end, beamCol, 16, 6.5);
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
      const normDir = dir.clone().normalize();
      let projObj;

      if (w.id === 3) {
        const rocketGroup = new THREE.Group();
        const bodyMesh = new THREE.Mesh(this.projAssets.rocketBodyGeo, this.projAssets.rocketBodyMat);
        const noseMesh = new THREE.Mesh(this.projAssets.rocketNoseGeo, this.projAssets.rocketNoseMat);
        noseMesh.position.z = 0.38;
        const flameMesh = new THREE.Mesh(this.projAssets.rocketFlameGeo, this.projAssets.rocketFlameMat);
        flameMesh.position.z = -0.34;
        rocketGroup.add(bodyMesh, noseMesh, flameMesh);
        projObj = rocketGroup;
      } else if (w.id === 5) {
        const plasmaGroup = new THREE.Group();
        const core = new THREE.Mesh(this.projAssets.plasmaCoreGeo, this.projAssets.plasmaCoreMat);
        const aura = new THREE.Mesh(this.projAssets.plasmaAuraGeo, this.projAssets.plasmaAuraMat);
        plasmaGroup.add(core, aura);
        projObj = plasmaGroup;
      } else {
        projObj = new THREE.Mesh(this.projAssets.nailGeo, this.projAssets.nailMat);
      }

      projObj.position.copy(pos);
      projObj.lookAt(pos.clone().add(normDir));
      this.scene.add(projObj);

      this.projectiles.push({
        mesh: projObj,
        vel: normDir.multiplyScalar(w.speed),
        weapon: w,
        damage: w.damage * mult,
        isLocal,
        trailTimer: 0,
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
      if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 0.85);
      if (this.recoilPitch > 0) this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.9);
      if (this.switchAnim > 0) this.switchAnim = Math.max(0, this.switchAnim - dt * 4.5);

      if (this.flashTimer > 0) {
        this.flashTimer -= dt;
        if (this.flashTimer <= 0) {
          this.muzzleFlash.visible = false;
        }
      }
      if (this.muzzleLight.intensity > 0) {
        this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 28);
      }

      if (this.nailRotor && this.nailSpinSpeed > 0.05) {
        this.nailRotor.rotation.z += this.nailSpinSpeed * dt;
        this.nailSpinSpeed *= Math.pow(0.08, dt);
      }

      if (this.railRings && this.railRings.length > 0) {
        const chargeRatio = THREE.MathUtils.clamp(1 - (this.cooldown / 1.25), 0, 1);
        const spinRate = 1.5 + chargeRatio * 5.0;
        this.railRings.forEach((ring, idx) => {
          ring.rotation.z += (idx % 2 === 0 ? 1 : -1) * spinRate * dt;
        });
        if (this.railCoreMat) {
          this.railCoreMat.color.setHex(0x164a66).lerp(new THREE.Color(0x38d4ff), chargeRatio);
        }
      }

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

      if (this.plasmaCoreMat) {
        const heatColor = new THREE.Color(0x00f0ff).lerp(new THREE.Color(0xff2a00), this.plasmaHeat);
        this.plasmaCoreMat.color.copy(heatColor);
      }

      let strafeRoll = 0;
      let verticalLag = 0;
      if (playerVel && this.camera) {
        const yaw = this.camera.rotation.y || 0;
        const strafeVel = playerVel.x * Math.cos(yaw) - playerVel.z * Math.sin(yaw);
        strafeRoll = THREE.MathUtils.clamp(-strafeVel * 0.0055, -0.09, 0.09);
        verticalLag = THREE.MathUtils.clamp(-playerVel.y * 0.003, -0.04, 0.04);
      }

      const switchDrop = Math.sin(this.switchAnim * Math.PI * 0.5) * 0.16;

      this.viewGroup.position.set(
        0.28 + Math.cos(walkBob * 0.5) * 0.016,
        -0.26 + Math.abs(Math.sin(walkBob)) * 0.016 + verticalLag - switchDrop,
        -0.42 + this.recoil
      );
      this.viewGroup.rotation.set(
        this.recoilPitch - switchDrop * 1.8,
        Math.cos(walkBob * 0.5) * 0.015,
        strafeRoll
      );

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        p.trailTimer -= dt;

        if (p.trailTimer <= 0) {
          if (p.weapon.id === 3) {
            p.trailTimer = 0.035;
            this.particles.spawnSmoke(p.mesh.position, 0x5c534e, 1, 0.7, 0.18);
            this.particles.spawnBurst(p.mesh.position, 0xff8822, 1, 1.8);
          } else if (p.weapon.id === 5) {
            p.trailTimer = 0.06;
            this.particles.spawnBurst(p.mesh.position, p.weapon.color, 1, 1.2);
          }
        }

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
            this.particles.spawnExplosion(nextPos, p.weapon.color || 0xff5511, p.weapon.splash);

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
            this.particles.spawnBurst(nextPos, p.weapon.color, 7, 4.5);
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
