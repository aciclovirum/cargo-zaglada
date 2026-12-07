(function () {
  window.Quake = window.Quake || {};

  class RemotePlayer {
    constructor(scene, peerId, nick, colorHex) {
      this.scene = scene;
      this.id = peerId;
      this.kind = 'player';
      this.nick = nick || 'Wojownik';
      this.colorHex = colorHex || '#c83228';

      this.hp = 100;
      this.alive = true;
      this.radius = 0.85;
      this.score = 0;
      this.deaths = 0;

      this.basePos = new THREE.Vector3(0, 0, 0);
      this.targetPos = new THREE.Vector3(0, 0, 0);
      this.pos = new THREE.Vector3(0, 1.0, 0);
      this.targetYaw = 0;
      this.walkPhase = 0;

      this._buildMesh();
    }

    _buildMesh() {
      this.group = new THREE.Group();
      const armorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.colorHex),
        roughness: 0.45,
        metalness: 0.35
      });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.7 });

      this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.95, 0.48), armorMat);
      this.torso.position.y = 1.15;
      this.torso.castShadow = true;

      this.head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), armorMat);
      this.head.position.y = 1.88;
      this.head.castShadow = true;

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.14, 0.48),
        new THREE.MeshBasicMaterial({ color: 0x66e0ff })
      );
      visor.position.y = 1.9;

      this.legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.32), darkMat);
      this.legL.position.set(-0.22, 0.36, 0);
      this.legR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.32), darkMat);
      this.legR.position.set(0.22, 0.36, 0);

      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.7), darkMat);
      gun.position.set(0.46, 1.25, -0.25);

      this.group.add(this.torso, this.head, visor, this.legL, this.legR, gun);

      this.labelCanvas = document.createElement('canvas');
      this.labelCanvas.width = 256;
      this.labelCanvas.height = 64;
      this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
      const spriteMat = new THREE.SpriteMaterial({ map: this.labelTex, transparent: true });
      this.sprite = new THREE.Sprite(spriteMat);
      this.sprite.scale.set(2.2, 0.55, 1);
      this.sprite.position.y = 2.45;
      this.group.add(this.sprite);

      this._redrawLabel();
      this.scene.add(this.group);
    }

    _redrawLabel() {
      const ctx = this.labelCanvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 64);

      ctx.fillStyle = 'rgba(12, 8, 6, 0.72)';
      ctx.fillRect(16, 8, 224, 46);

      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#f5dec2';
      ctx.textAlign = 'center';
      ctx.fillText(this.nick, 128, 30);

      const ratio = Math.max(0, Math.min(1, this.hp / 100));
      ctx.fillStyle = '#331610';
      ctx.fillRect(36, 38, 184, 8);
      ctx.fillStyle = ratio > 0.35 ? '#ff5733' : '#ff1e00';
      ctx.fillRect(36, 38, 184 * ratio, 8);

      this.labelTex.needsUpdate = true;
    }

    applyNetworkState(data) {
      if (data.nick && data.nick !== this.nick) {
        this.nick = data.nick;
        this._redrawLabel();
      }
      if (data.color && data.color !== this.colorHex) {
        this.colorHex = data.color;
        this.torso.material.color.set(this.colorHex);
        this.head.material.color.set(this.colorHex);
      }
      if (typeof data.hp === 'number' && data.hp !== this.hp) {
        this.hp = data.hp;
        this._redrawLabel();
      }
      if (typeof data.alive === 'boolean') {
        this.alive = data.alive;
        this.group.visible = this.alive;
      }
      if (Array.isArray(data.pos)) {
        this.targetPos.fromArray(data.pos);
      }
      if (typeof data.yaw === 'number') {
        this.targetYaw = data.yaw;
      }
    }

    update(dt) {
      const moveDist = this.basePos.distanceTo(this.targetPos);
      this.basePos.lerp(this.targetPos, Math.min(1, dt * 14));
      this.group.position.copy(this.basePos);
      this.pos.copy(this.basePos).add(new THREE.Vector3(0, 1.0, 0));

      this.group.rotation.y = this.targetYaw;

      if (moveDist > 0.03) {
        this.walkPhase += dt * 12;
        this.legL.rotation.x = Math.sin(this.walkPhase) * 0.55;
        this.legR.rotation.x = -Math.sin(this.walkPhase) * 0.55;
      } else {
        this.legL.rotation.x *= 0.8;
        this.legR.rotation.x *= 0.8;
      }
    }

    dispose() {
      this.scene.remove(this.group);
    }
  }

  Quake.RemotePlayer = RemotePlayer;
})();
