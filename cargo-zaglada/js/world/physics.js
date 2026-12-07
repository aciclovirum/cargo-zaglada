(function () {
  window.Quake = window.Quake || {};

  class PhysicsWorld {
    constructor(map) {
      this.map = map;
    }

    resolvePlayer(pos, vel, dt, callbacks) {
      const cfg = Quake.CONFIG.PLAYER;
      const r = cfg.RADIUS;
      const h = cfg.HEIGHT;

      vel.y -= cfg.GRAVITY * dt;

      pos.x += vel.x * dt;
      for (const c of this.map.colliders) {
        if (c.isRamp) continue;
        if (pos.y < c.maxY - 0.15 && pos.y + h > c.minY) {
          if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
            if (vel.x > 0) pos.x = c.minX - r;
            else if (vel.x < 0) pos.x = c.maxX + r;
            vel.x = 0;
          }
        }
      }

      pos.z += vel.z * dt;
      for (const c of this.map.colliders) {
        if (c.isRamp) continue;
        if (pos.y < c.maxY - 0.15 && pos.y + h > c.minY) {
          if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
            if (vel.z > 0) pos.z = c.minZ - r;
            else if (vel.z < 0) pos.z = c.maxZ + r;
            vel.z = 0;
          }
        }
      }

      pos.y += vel.y * dt;
      let grounded = false;

      for (const c of this.map.colliders) {
        if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
          if (c.isRamp) {
            const t = THREE.MathUtils.clamp((pos.x - c.minX) / (c.maxX - c.minX), 0, 1);
            const ratio = c.rampDir > 0 ? t : 1 - t;
            const surfaceY = c.minY + ratio * (c.maxY - c.minY);
            if (pos.y <= surfaceY + 0.35 && pos.y >= c.minY - 0.5 && vel.y <= 2) {
              pos.y = surfaceY;
              vel.y = 0;
              grounded = true;
            }
          } else {
            if (vel.y <= 0 && pos.y <= c.maxY && pos.y >= c.maxY - 0.85) {
              pos.y = c.maxY;
              vel.y = 0;
              grounded = true;
            } else if (vel.y > 0 && pos.y + h >= c.minY && pos.y < c.minY) {
              pos.y = c.minY - h;
              vel.y = 0;
            }
          }
        }
      }

      for (const jp of this.map.jumpPads) {
        const dist = Math.hypot(pos.x - jp.x, pos.z - jp.z);
        if (dist < jp.radius && Math.abs(pos.y - jp.y) < 1.1) {
          vel.y = jp.boostY;
          grounded = false;
          if (callbacks && callbacks.onJumpPad) callbacks.onJumpPad();
        }
      }

      for (const tp of this.map.teleporters) {
        const dist = Math.hypot(pos.x - tp.x, pos.z - tp.z);
        if (dist < tp.radius && Math.abs(pos.y - tp.y) < 2.2) {
          pos.copy(tp.dest);
          vel.set(0, 1, 0);
          if (callbacks && callbacks.onTeleport) callbacks.onTeleport();
        }
      }

      for (const lz of this.map.lavaZones) {
        if (pos.x > lz.minX && pos.x < lz.maxX && pos.z > lz.minZ && pos.z < lz.maxZ && pos.y < lz.maxY) {
          if (callbacks && callbacks.onLava) callbacks.onLava(dt);
        }
      }

      for (const p of this.map.pickups) {
        if (!p.active) continue;
        const dist = pos.distanceTo(p.pos);
        if (dist < 1.65) {
          const picked = callbacks && callbacks.onPickup ? callbacks.onPickup(p) : false;
          if (picked) {
            p.active = false;
            p.mesh.visible = false;
            p.timer = p.type === 'quad' ? 25 : 12;
          }
        }
      }

      return grounded;
    }

    raycastWorld(origin, dir, maxDist) {
      let closest = maxDist;
      const step = 0.25;
      const p = origin.clone();
      for (let d = 0.4; d <= maxDist; d += step) {
        p.copy(origin).addScaledVector(dir, d);
        if (Math.abs(p.x) > 45 || Math.abs(p.z) > 45 || p.y < -1.2 || p.y > 22) {
          closest = d;
          break;
        }
        let hit = false;
        for (const c of this.map.colliders) {
          if (c.isRamp) continue;
          if (p.x >= c.minX && p.x <= c.maxX && p.y >= c.minY && p.y <= c.maxY && p.z >= c.minZ && p.z <= c.maxZ) {
            hit = true;
            break;
          }
        }
        if (hit) {
          closest = d;
          break;
        }
      }
      return closest;
    }
  }

  Quake.PhysicsWorld = PhysicsWorld;
})();
