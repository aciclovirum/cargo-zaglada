(function () {
  window.Quake = window.Quake || {};

  class RemotePlayer {
    constructor(scene, id, nick, colorHex) {
      this.scene = scene;
      this.id = id;
      this.kind = 'player';
      this.nick = nick || 'Ranger';
      this.colorHex = colorHex || '#c83228';

      this.basePos = new THREE.Vector3(0, 0, 0);
      this.targetPos = new THREE.Vector3(0, 0, 0);
      this.pos = new THREE.Vector3(0, 1.0, 0); // Środek kapsuły trafienia (hitbox)
      this.yaw = 0;
      this.targetYaw = 0;

      this.hp = 100;
      this.maxHp = 100;
      this.alive = true;
      this.radius = 0.85;

      this.walkPhase = Math.random() * Math.PI * 2;
      this.hitFlash = 0;
      this.shootAnim = 0;
      this.hasInitializedPos = false;
      this._lastDrawnHp = -1;
      this._lastDrawnNick = '';

      this._buildRig();
      this.scene.add(this.mesh);
    }

    _buildRig() {
      this.mesh = new THREE.Group();

      // Materiały PBR dopasowane do koloru pancerza wybranego przez gracza
      this.armorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.colorHex),
        roughness: 0.38,
        metalness: 0.58,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0
      });

      this.darkSteelMat = new THREE.MeshStandardMaterial({
        color: 0x22262f,
        roughness: 0.35,
        metalness: 0.80
      });

      this.gunmetalMat = new THREE.MeshStandardMaterial({
        color: 0x4b5260,
        roughness: 0.42,
        metalness: 0.72
      });

      this.visorMat = new THREE.MeshBasicMaterial({
        color: 0x38d4ff
      });

      this.muzzleMat = new THREE.MeshBasicMaterial({
        color: 0xffaa33,
        transparent: true,
        opacity: 0.9
      });

      // 1. NOGI (animowane wahadłowo podczas biegu)
      const legGeo = new THREE.BoxGeometry(0.26, 0.74, 0.28);
      const bootGeo = new THREE.BoxGeometry(0.28, 0.16, 0.36);

      this.legL = new THREE.Group();
      this.legL.position.set(-0.20, 0.74, 0);
      const legMeshL = new THREE.Mesh(legGeo, this.darkSteelMat);
      legMeshL.position.y = -0.37;
      legMeshL.castShadow = true;
      const bootL = new THREE.Mesh(bootGeo, this.armorMat);
      bootL.position.set(0, -0.68, 0.04);
      this.legL.add(legMeshL, bootL);

      this.legR = new THREE.Group();
      this.legR.position.set(0.20, 0.74, 0);
      const legMeshR = new THREE.Mesh(legGeo, this.darkSteelMat);
      legMeshR.position.y = -0.37;
      legMeshR.castShadow = true;
      const bootR = new THREE.Mesh(bootGeo, this.armorMat);
      bootR.position.set(0, -0.68, 0.04);
      this.legR.add(legMeshR, bootR);

      // 2. TUŁÓW + PANCERZ TAKTYCZNY RANGERA
      this.torsoGroup = new THREE.Group();
      this.torsoGroup.position.set(0, 0.74, 0);

      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.86, 0.50), this.armorMat);
      chest.position.y = 0.43;
      chest.castShadow = true;
      this.torsoGroup.add(chest);

      // Płyta piersiowa i pas
      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.54), this.darkSteelMat);
      chestPlate.position.y = 0.52;
      const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.56), this.visorMat);
      chestCore.position.y = 0.54;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.13, 0.54), this.darkSteelMat);
      belt.position.y = 0.07;
      this.torsoGroup.add(chestPlate, chestCore, belt);

      // Plecak odrzutowy / zasobnik energii na plecach
      const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.24), this.darkSteelMat);
      backpack.position.set(0, 0.48, -0.32);
      const packVent = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.26), this.visorMat);
      packVent.position.set(0, 0.62, -0.32);
      this.torsoGroup.add(backpack, packVent);

      // Naramienniki w kolorze gracza
      const pauldronGeo = new THREE.BoxGeometry(0.34, 0.26, 0.42);
      const pauldronL = new THREE.Mesh(pauldronGeo, this.armorMat);
      pauldronL.position.set(-0.52, 0.78, 0);
      const pauldronR = new THREE.Mesh(pauldronGeo, this.armorMat);
      pauldronR.position.set(0.52, 0.78, 0);
      this.torsoGroup.add(pauldronL, pauldronR);

      // 3. HEŁM BOJOWY Z WIZJEREM
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.08, 0);

      const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.46), this.armorMat);
      helmet.castShadow = true;
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.48), this.darkSteelMat);
      crest.position.set(0, 0.24, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), this.visorMat);
      visor.position.set(0, 0.03, 0.22);
      headGroup.add(helmet, crest, visor);
      this.torsoGroup.add(headGroup);

      // 4. RAMIONA I KARABIN BOJOWY W RĘKU
      const armGeo = new THREE.BoxGeometry(0.22, 0.60, 0.22);

      this.armL = new THREE.Group();
      this.armL.position.set(-0.54, 0.72, 0);
      const armMeshL = new THREE.Mesh(armGeo, this.darkSteelMat);
      armMeshL.position.y = -0.24;
      this.armL.add(armMeshL);

      this.armR = new THREE.Group();
      this.armR.position.set(0.54, 0.72, 0);
      const armMeshR = new THREE.Mesh(armGeo, this.darkSteelMat);
      armMeshR.position.y = -0.24;
      this.armR.add(armMeshR);

      // Model karabinu w prawej ręce
      const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.66), this.gunmetalMat);
      gunBody.position.set(-0.04, -0.44, 0.30);
      const gunCore = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.42), this.visorMat);
      gunCore.position.set(-0.04, -0.42, 0.32);

      this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.muzzleMat);
      this.muzzleFlash.position.set(-0.04, -0.44, 0.68);
      this.muzzleFlash.visible = false;

      this.armR.add(gunBody, gunCore, this.muzzleFlash);
      this.armR.rotation.x = -0.35;

      this.torsoGroup.add(this.armL, this.armR);
      this.mesh.add(this.legL, this.legR, this.torsoGroup);

      // 5. ETYKIETA Z NICKIEM I PASKIEM ZDROWIA NAD GŁOWĄ GRACZA
      this.nameCanvas = document.createElement('canvas');
      this.nameCanvas.width = 256;
      this.nameCanvas.height = 64;
      this.nameCtx = this.nameCanvas.getContext('2d');
      this.nameTex = new THREE.CanvasTexture(this.nameCanvas);
      this.nameTex.needsUpdate = true;

      this.nameMat = new THREE.SpriteMaterial({
        map: this.nameTex,
        transparent: true,
        depthTest: false
      });
      this.nameSprite = new THREE.Sprite(this.nameMat);
      this.nameSprite.position.set(0, 2.35, 0);
      this.nameSprite.scale.set(2.1, 0.52, 1);
      this.mesh.add(this.nameSprite);

      this._redrawNameplate(true);
    }

    _redrawNameplate(force = false) {
      const hpInt = Math.max(0, Math.round(this.hp));
      if (!force && hpInt === this._lastDrawnHp && this.nick === this._lastDrawnNick) {
        return;
      }
      this._lastDrawnHp = hpInt;
      this._lastDrawnNick = this.nick;

      const ctx = this.nameCtx;
      const w = this.nameCanvas.width;
      const h = this.nameCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Tło plakietki
      ctx.fillStyle = 'rgba(10, 14, 22, 0.76)';
      ctx.fillRect(16, 6, w - 32, h - 12);
      ctx.strokeStyle = this.colorHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 6, w - 32, h - 12);

      // Nick gracza
      ctx.fillStyle = '#f2f6ff';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.nick.slice(0, 16), w / 2, 23);

      // Pasek HP
      const barX = 32;
      const barY = 39;
      const barW = w - 64;
      const barH = 10;
      ctx.fillStyle = '#1b2230';
      ctx.fillRect(barX, barY, barW, barH);

      const ratio = THREE.MathUtils.clamp(hpInt / this.maxHp, 0, 1);
      ctx.fillStyle = ratio > 0.5 ? '#38d46a' : (ratio > 0.25 ? '#ffbe33' : '#ff3311');
      ctx.fillRect(barX, barY, barW * ratio, barH);

      this.nameTex.needsUpdate = true;
    }

    applyNetworkState(msg) {
      if (msg.nick && msg.nick !== this.nick) {
        this.nick = msg.nick;
      }

      if (msg.color && msg.color !== this.colorHex) {
        this.colorHex = msg.color;
        this.armorMat.color.set(this.colorHex);
        this._redrawNameplate(true);
      }

      if (typeof msg.hp === 'number') {
        if (msg.hp < this.hp && this.alive) {
          this.hitFlash = 0.16;
          this.armorMat.emissive.setHex(0xff3b1f);
          this.armorMat.emissiveIntensity = 1.4;
        }
        this.hp = msg.hp;
      }

      if (typeof msg.alive === 'boolean') {
        this.alive = msg.alive;
        this.mesh.visible = this.alive;
      }

      if (Array.isArray(msg.pos) && msg.pos.length === 3) {
        this.targetPos.fromArray(msg.pos);
        if (!this.hasInitializedPos || this.basePos.distanceToSquared(this.targetPos) > 144) {
          this.basePos.copy(this.targetPos);
          this.hasInitializedPos = true;
        }
      }

      if (typeof msg.yaw === 'number') {
        // W Three.js lokalna oś +Z modelu patrzy do przodu, więc obracamy o yaw + PI
        this.targetYaw = msg.yaw + Math.PI;
      }

      this._redrawNameplate(false);
    }

    triggerShoot(slot = 1) {
      this.shootAnim = 1.0;
      const w = Quake.CONFIG.WEAPONS[slot];
      if (w && this.muzzleMat) {
        this.muzzleMat.color.setHex(w.color);
      }
      if (this.muzzleFlash) {
        this.muzzleFlash.visible = true;
      }
    }

    update(dt) {
      if (!this.alive) return;

      // Płynna interpolacja pozycji i obrotu
      const prevX = this.basePos.x;
      const prevZ = this.basePos.z;
      const lerpAlpha = Math.min(1, dt * 16);
      this.basePos.lerp(this.targetPos, lerpAlpha);

      // Najkrótszy obrót kątowy do targetYaw
      let diff = this.targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 18);

      this.mesh.position.copy(this.basePos);
      this.mesh.rotation.y = this.yaw;
      this.pos.copy(this.basePos).add(new THREE.Vector3(0, 1.0, 0));

      // Prędkość pozioma do animacji kroku
      const moveDist = Math.hypot(this.basePos.x - prevX, this.basePos.z - prevZ);
      const speed = dt > 0.0001 ? moveDist / dt : 0;

      if (speed > 0.6) {
        this.walkPhase += dt * Math.min(18, speed * 1.35);
        const swing = Math.sin(this.walkPhase) * 0.62;
        this.legL.rotation.x = swing;
        this.legR.rotation.x = -swing;
        this.armL.rotation.x = -swing * 0.5;
        this.torsoGroup.position.y = 0.74 + Math.abs(Math.cos(this.walkPhase)) * 0.045;
      } else {
        this.legL.rotation.x *= 0.8;
        this.legR.rotation.x *= 0.8;
        this.armL.rotation.x *= 0.8;
        this.torsoGroup.position.y = 0.74;
      }

      // Animacja odrzutu broni przy strzale
      if (this.shootAnim > 0) {
        this.shootAnim = Math.max(0, this.shootAnim - dt * 7.5);
        this.armR.rotation.x = -0.35 - Math.sin(this.shootAnim * Math.PI) * 0.45;
        if (this.shootAnim < 0.45 && this.muzzleFlash) {
          this.muzzleFlash.visible = false;
        }
      } else {
        this.armR.rotation.x = -0.35;
      }

      // Wygaśnięcie rozbłysku trafienia
      if (this.hitFlash > 0) {
        this.hitFlash -= dt;
        if (this.hitFlash <= 0) {
          this.armorMat.emissive.setHex(0x000000);
          this.armorMat.emissiveIntensity = 0;
        }
      }
    }

    dispose() {
      this.scene.remove(this.mesh);
      if (this.armorMat) this.armorMat.dispose();
      if (this.darkSteelMat) this.darkSteelMat.dispose();
      if (this.gunmetalMat) this.gunmetalMat.dispose();
      if (this.visorMat) this.visorMat.dispose();
      if (this.muzzleMat) this.muzzleMat.dispose();
      if (this.nameTex) this.nameTex.dispose();
      if (this.nameMat) this.nameMat.dispose();
    }
  }

  Quake.RemotePlayer = RemotePlayer;
})();