(function () {
  window.Quake = window.Quake || {};

  class MapTwierdza {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'twierdza';
      this.mapSize = Quake.CONFIG.MAPS.twierdza.mapSize;
      this.voidY = Quake.CONFIG.MAPS.twierdza.voidY;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.torchLights = [];
      this.lavaMesh = null;

      this.spawnPoints = [
        new THREE.Vector3(-28, 0.1, -28),
        new THREE.Vector3(28, 0.1, -28),
        new THREE.Vector3(-28, 0.1, 28),
        new THREE.Vector3(28, 0.1, 28),
        new THREE.Vector3(0, 0.1, -34),
        new THREE.Vector3(0, 0.1, 34),
        new THREE.Vector3(-32, 6.1, 0),
        new THREE.Vector3(32, 6.1, 0)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    build() {
      const stone1 = this.tex.getStoneTextures(1, 1);
      const stone4 = this.tex.getStoneTextures(6, 6);
      const metal = this.tex.getMetalTextures(2, 2);
      const rune = this.tex.getRuneWallTexture();

      this.matFloor = new THREE.MeshStandardMaterial({
        map: stone4.map,
        bumpMap: stone4.bumpMap,
        bumpScale: 0.08,
        roughness: 0.85
      });
      this.matWall = new THREE.MeshStandardMaterial({
        map: stone1.map,
        bumpMap: stone1.bumpMap,
        bumpScale: 0.1,
        roughness: 0.8
      });
      this.matMetal = new THREE.MeshStandardMaterial({
        map: metal.map,
        bumpMap: metal.bumpMap || null,
        bumpScale: 0.05,
        roughness: 0.55,
        metalness: 0.45
      });

      this.runeTexData = rune;
      this.matRune = this._createRuneMat(1, 1);

      // Główna podłoga areny 90x90 (z wycięciem na lawę w środku)
      this._addBox(0, -0.5, -27.5, 90, 1, 35, this.matFloor);
      this._addBox(0, -0.5, 27.5, 90, 1, 35, this.matFloor);
      this._addBox(-27.5, -0.5, 0, 35, 1, 20, this.matFloor);
      this._addBox(27.5, -0.5, 0, 35, 1, 20, this.matFloor);

      // Misa lawy w centrum (20x20)
      this._addBox(0, -2.5, 0, 22, 1, 22, this.matFloor);
      const lavaTex = this.tex.getLavaTexture();
      const lavaMat = new THREE.MeshBasicMaterial({ map: lavaTex });
      this.lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), lavaMat);
      this.lavaMesh.rotation.x = -Math.PI / 2;
      this.lavaMesh.position.y = -1.1;
      this.group.add(this.lavaMesh);
      this.lavaZones.push({ minX: -9.8, maxX: 9.8, minZ: -9.8, maxZ: 9.8, maxY: -0.4 });

      // Mosty nad lawą + centralny ołtarz Quad Damage
      this._addBox(0, -0.25, 0, 4.2, 0.5, 20, this.matMetal);
      this._addBox(0, -0.25, 0, 20, 0.5, 4.2, this.matMetal);
      this._addBox(0, 0.25, 0, 5.2, 0.5, 5.2, this.matMetal);
      this._addVisualPlate(0, 0.52, 0, 2.6, 2.6, this._createRuneMat(1, 1));

      // Zewnętrzne mury kompleksu (90x90, wysokość 14)
      this._addBox(0, 7, -45.5, 92, 14, 1, this.matWall);
      this._addBox(0, 7, 45.5, 92, 14, 1, this.matWall);
      this._addBox(-45.5, 7, 0, 1, 14, 92, this.matWall);
      this._addBox(45.5, 7, 0, 1, 14, 92, this.matWall);

      // Kolumny katedry
      const pillars = [
        [-14, -14], [14, -14], [-14, 14], [14, 14],
        [-24, 0], [24, 0], [0, -24], [0, 24]
      ];
      pillars.forEach(([px, pz], idx) => {
        if (idx % 2 === 0) {
          this._addRunePillar(px, pz);
        } else {
          this._addBox(px, 5.5, pz, 2.4, 11, 2.4, this.matWall);
        }
        if (idx < 4) {
          this._addTorch(px * 0.85, 3.6, pz * 0.85);
        }
      });

      // Górne Krużganki (2. piętro, Y = 6.0)
      // Zachód: x = -43..-25, Z: -28..+28
      // Wschód: x = +25..+43, Z: -28..+28
      // Północ: x = -25..+25, Z: -43..-29
      // Południe: x = -25..+25, Z: +29..+43
      this._addBox(-34, 5.75, 0, 18, 0.5, 56, this.matMetal);
      this._addBox(34, 5.75, 0, 18, 0.5, 56, this.matMetal);
      this._addBox(0, 5.75, -36, 50, 0.5, 14, this.matMetal);
      this._addBox(0, 5.75, 36, 50, 0.5, 14, this.matMetal);

      // Rampy prowadzące dokładnie do krawędzi krużganków (z = -29 oraz z = +29)
      this._addRampZ(-18, 0, 6.0, -23.0, 5.0, 12.0, -1, this.matMetal); // z = -17 (Y=0) -> z = -29 (Y=6)
      this._addRampZ(18, 0, 6.0, 23.0, 5.0, 12.0, 1, this.matMetal);   // z = +17 (Y=0) -> z = +29 (Y=6)

      // 4 Skocznie pionowe wyrzucające na krużganki
      this._addJumpPad(-22, 0.08, -20, 18.5);
      this._addJumpPad(22, 0.08, -20, 18.5);
      this._addJumpPad(-22, 0.08, 20, 18.5);
      this._addJumpPad(22, 0.08, 20, 18.5);

      // Wieża Obserwacyjna (3. poziom, Y = 11.5) w narożniku NW + Teleport Slipgate w SE
      this._addBox(-36, 11.25, -36, 14, 0.5, 14, this.matWall);
      this._addVisualPlate(-36, 11.52, -36, 4.8, 4.8, this._createRuneMat(2, 2));
      this._addTeleporter(36, 0.1, 36, new THREE.Vector3(-36, 12.1, -36));

      // Osłony taktyczne
      this._addBox(-14, 1.2, -33, 4, 2.4, 1.5, this.matMetal);
      this._addBox(14, 1.2, 33, 4, 2.4, 1.5, this.matMetal);
      this._addBox(-30, 1.2, 14, 1.5, 2.4, 4, this.matMetal);
      this._addBox(30, 1.2, -14, 1.5, 2.4, 4, this.matMetal);

      // Wybuchowe beczki
      const barrelCoords = [
        [-11, 0, -30], [-9.5, 0, -31],
        [11, 0, 30], [9.5, 0, 31],
        [-28, 6.0, -12], [28, 6.0, 12],
        [0, 0, -18], [0, 0, 18]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      // Znajdźki
      this._addPickup('quad', 15, new THREE.Vector3(0, 1.3, 0));
      this._addPickup('health', 25, new THREE.Vector3(-20, 0.8, 0));
      this._addPickup('health', 25, new THREE.Vector3(20, 0.8, 0));
      this._addPickup('armor', 50, new THREE.Vector3(0, 6.8, -36));
      this._addPickup('armor', 50, new THREE.Vector3(0, 6.8, 36));
      this._addPickup('ammo', 20, new THREE.Vector3(-34, 6.8, 16));
      this._addPickup('ammo', 20, new THREE.Vector3(34, 6.8, -16));
      this._addPickup('ammo', 20, new THREE.Vector3(-36, 12.3, -36));
      this._addPickup('health', 50, new THREE.Vector3(-34, 12.3, -34));
    }

    _createRuneMat(rx, ry) {
      const mapClone = this.runeTexData.map.clone();
      mapClone.wrapS = THREE.RepeatWrapping;
      mapClone.wrapT = THREE.RepeatWrapping;
      mapClone.repeat.set(rx, ry);
      mapClone.needsUpdate = true;

      const emissiveClone = this.runeTexData.emissiveMap.clone();
      emissiveClone.wrapS = THREE.RepeatWrapping;
      emissiveClone.wrapT = THREE.RepeatWrapping;
      emissiveClone.repeat.set(rx, ry);
      emissiveClone.needsUpdate = true;

      const matOpts = {
        map: mapClone,
        emissiveMap: emissiveClone,
        emissive: new THREE.Color(0xe6c2ff),
        emissiveIntensity: 1.5
      };

      if (this.runeTexData.bumpMap) {
        const bumpClone = this.runeTexData.bumpMap.clone();
        bumpClone.wrapS = THREE.RepeatWrapping;
        bumpClone.wrapT = THREE.RepeatWrapping;
        bumpClone.repeat.set(rx, ry);
        bumpClone.needsUpdate = true;
        matOpts.bumpMap = bumpClone;
        matOpts.bumpScale = 0.08;
      }

      return new THREE.MeshStandardMaterial(matOpts);
    }

    _addVisualPlate(x, y, z, w, d, mat) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
      plate.position.set(x, y, z);
      plate.receiveShadow = true;
      this.group.add(plate);
    }

    _addRunePillar(x, z) {
      const matTiled = this._createRuneMat(1, 4);

      const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.7, 2.7), this.matWall);
      base.position.set(x, 0.35, z);
      base.castShadow = true;
      base.receiveShadow = true;

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.6, 2.4), matTiled);
      shaft.position.set(x, 5.5, z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;

      const band = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.28, 2.56), this.matMetal);
      band.position.set(x, 5.5, z);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.7, 2.7), this.matWall);
      cap.position.set(x, 10.65, z);
      cap.castShadow = true;
      cap.receiveShadow = true;

      this.group.add(base, shaft, band, cap);

      this.colliders.push({
        minX: x - 1.2,
        maxX: x + 1.2,
        minY: 0,
        maxY: 11,
        minZ: z - 1.2,
        maxZ: z + 1.2,
        isRamp: false
      });
    }

    _addBox(x, y, z, w, h, d, mat) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        isRamp: false
      });
      return mesh;
    }

    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat) {
      const h = yHigh - yLow;
      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, hyp), mat);
      mesh.position.set(centerX, (yLow + yHigh) / 2 - 0.12, centerZ);
      mesh.rotation.x = dir > 0 ? -angle : angle;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: centerX - width / 2,
        maxX: centerX + width / 2,
        minY: yLow,
        maxY: yHigh,
        minZ: centerZ - length / 2,
        maxZ: centerZ + length / 2,
        isRamp: true,
        rampAxis: 'z',
        rampDir: dir
      });
    }

    _addTorch(x, y, z) {
      const light = new THREE.PointLight(0xff6b24, 1.4, 24);
      light.position.set(x, y, z);
      this.group.add(light);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: 0xffaa33 })
      );
      flame.position.set(x, y, z);
      this.group.add(flame);

      this.torchLights.push({ light, flame, baseY: y, phase: Math.random() * 10 });
    }

    _addJumpPad(x, y, z, boostY) {
      const tex = this.tex.getJumpPadTexture('#ff9914', '#ffbb33', true);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.6, 0.2, 16),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      mesh.position.set(x, y, z);
      this.group.add(mesh);

      this.jumpPads.push({ x, y, z, radius: 1.55, boostY, boostX: 0, boostZ: 0 });
    }

    _addTeleporter(x, y, z, dest) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.22, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x3b2a22, metalness: 0.7, roughness: 0.4 })
      );
      gate.position.set(x, y + 1.6, z);
      gate.rotation.y = Math.PI / 4;
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x8a38ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      portal.position.set(x, y + 1.6, z);
      portal.rotation.y = Math.PI / 4;
      this.group.add(portal);

      const light = new THREE.PointLight(0x9d4edd, 1.6, 14);
      light.position.set(x, y + 1.8, z);
      this.group.add(light);

      this.teleporters.push({ x, y, z, radius: 1.5, dest, portal });
    }

    _addBarrel(x, y, z) {
      const tex = this.tex.getBarrelTexture();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.5, 14),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
      );
      mesh.position.set(x, y + 0.75, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.barrels.push({
        mesh,
        pos: new THREE.Vector3(x, y + 0.75, z),
        hp: 30,
        alive: true,
        respawnTimer: 0
      });
    }

    _addPickup(type, value, pos) {
      let color = 0x38d46a;
      let geo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
      if (type === 'armor') {
        color = 0x3399ff;
        geo = new THREE.OctahedronGeometry(0.55, 0);
      } else if (type === 'ammo') {
        color = 0xffbe33;
        geo = new THREE.BoxGeometry(0.85, 0.5, 0.55);
      } else if (type === 'quad') {
        color = 0x4da6ff;
        geo = new THREE.OctahedronGeometry(0.75, 1);
      }

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: type === 'quad' ? 0.9 : 0.45,
          roughness: 0.3
        })
      );
      mesh.position.copy(pos);
      this.group.add(mesh);

      this.pickups.push({
        mesh,
        type,
        value,
        pos: pos.clone(),
        active: true,
        timer: 0
      });
    }

    drawMinimap(ctx, w) {
      const half = this.mapSize / 2;
      const scale = w / this.mapSize;
      ctx.fillStyle = '#120a07';
      ctx.fillRect(0, 0, w, w);

      // Misa lawy
      ctx.fillStyle = '#a82808';
      ctx.fillRect((half - 10) * scale, (half - 10) * scale, 20 * scale, 20 * scale);

      // Górne krużganki
      ctx.fillStyle = '#3b2419';
      ctx.fillRect((half - 43) * scale, (half - 28) * scale, 18 * scale, 56 * scale);
      ctx.fillRect((half + 25) * scale, (half - 28) * scale, 18 * scale, 56 * scale);
      ctx.fillRect((half - 25) * scale, (half - 43) * scale, 50 * scale, 14 * scale);
      ctx.fillRect((half - 25) * scale, (half + 29) * scale, 50 * scale, 14 * scale);
    }

    update(dt, time) {
      if (this.lavaMesh) {
        this.lavaMesh.material.map.offset.x = Math.sin(time * 0.25) * 0.15;
        this.lavaMesh.material.map.offset.y = time * 0.06;
      }

      for (const t of this.torchLights) {
        t.light.intensity = 1.25 + Math.sin(time * 9 + t.phase) * 0.25;
        t.flame.rotation.y = time * 3 + t.phase;
      }

      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.2;
      }

      for (const p of this.pickups) {
        if (p.active) {
          p.mesh.rotation.y = time * 2.2;
          p.mesh.position.y = p.pos.y + Math.sin(time * 3.5 + p.pos.x) * 0.14;
        } else {
          p.timer -= dt;
          if (p.timer <= 0) {
            p.active = true;
            p.mesh.visible = true;
          }
        }
      }

      for (const b of this.barrels) {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.alive = true;
            b.hp = 30;
            b.mesh.visible = true;
          }
        }
      }
    }
  }

  Quake.MapTwierdza = MapTwierdza;
})();
