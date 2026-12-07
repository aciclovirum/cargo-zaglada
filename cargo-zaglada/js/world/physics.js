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

      // Ruch poziomy X (z tolerancją 0.28 m na płynne wejście z rampy na krawędź platformy)
      pos.x += vel.x * dt;
      for (const c of this.map.colliders) {
        if (c.isRamp) continue;
        if (pos.y < c.maxY - 0.28 && pos.y + h > c.minY) {
          if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
            if (vel.x > 0) pos.x = c.minX - r;
            else if (vel.x < 0) pos.x = c.maxX + r;
            vel.x = 0;
          }
        }
      }

      // Ruch poziomy Z
      pos.z += vel.z * dt;
      for (const c of this.map.colliders) {
        if (c.isRamp) continue;
        if (pos.y < c.maxY - 0.28 && pos.y + h > c.minY) {
          if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
            if (vel.z > 0) pos.z = c.minZ - r;
            else if (vel.z < 0) pos.z = c.maxZ + r;
            vel.z = 0;
          }
        }
      }

      // Ruch pionowy Y + rampy (X lub Z)
      pos.y += vel.y * dt;
      let grounded = false;

      for (const c of this.map.colliders) {
        if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
          if (c.isRamp) {
            const t = c.rampAxis === 'z'
              ? THREE.MathUtils.clamp((pos.z - c.minZ) / (c.maxZ - c.minZ), 0, 1)
              : THREE.MathUtils.clamp((pos.x - c.minX) / (c.maxX - c.minX), 0, 1);
            const ratio = c.rampDir > 0 ? t : 1 - t;
            const surfaceY = c.minY + ratio * (c.maxY - c.minY);
            if (pos.y <= surfaceY + 0.4 && pos.y >= c.minY - 0.5 && vel.y <= 3.0) {
              pos.y = surfaceY;
              vel.y = 0;
              grounded = true;
            }
          } else {
            if (vel.y <= 0 && pos.y <= c.maxY + 0.05 && pos.y >= c.maxY - 0.85) {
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

      // Jump Pads (pionowe i kierunkowe)
      for (const jp of this.map.jumpPads) {
        const dist = Math.hypot(pos.x - jp.x, pos.z - jp.z);
        if (dist < jp.radius && Math.abs(pos.y - jp.y) < 1.1) {
          vel.y = jp.boostY;
          if (jp.boostX || jp.boostZ) {
            vel.x = jp.boostX || 0;
            vel.z = jp.boostZ || 0;
          }
          grounded = false;
          if (callbacks && callbacks.onJumpPad) callbacks.onJumpPad(jp);
        }
      }

      // Teleportery (Slipgate)
      for (const tp of this.map.teleporters) {
        const dist = Math.hypot(pos.x - tp.x, pos.z - tp.z);
        if (dist < tp.radius && Math.abs(pos.y - tp.y) < 2.2) {
          pos.copy(tp.dest);
          vel.set(0, 1, 0);
          if (callbacks && callbacks.onTeleport) callbacks.onTeleport();
        }
      }

      // Lawa
      for (const lz of this.map.lavaZones) {
        if (pos.x > lz.minX && pos.x < lz.maxX && pos.z > lz.minZ && pos.z < lz.maxZ && pos.y < lz.maxY) {
          if (callbacks && callbacks.onLava) callbacks.onLava(dt);
        }
      }

      // Próżnia kosmiczna / przepaść
      const voidLimit = typeof this.map.voidY === 'number' ? this.map.voidY : -12;
      if (pos.y < voidLimit) {
        if (callbacks && callbacks.onVoid) callbacks.onVoid();
      }

      // Znajdźki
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

    hasGroundAt(x, y, z, maxDrop = 2.6) {
      for (const c of this.map.colliders) {
        if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
          if (c.maxY <= y + 0.6 && c.maxY >= y - maxDrop) {
            return true;
          }
        }
      }
      return false;
    }

    raycastWorld(origin, dir, maxDist) {
      let closest = maxDist;
      const step = 0.25;
      const p = origin.clone();
      const bound = (this.map && this.map.mapSize ? this.map.mapSize : 164) * 0.65;

      for (let d = 0.4; d <= maxDist; d += step) {
        p.copy(origin).addScaledVector(dir, d);
        if (Math.abs(p.x) > bound || Math.abs(p.z) > bound || p.y < -30 || p.y > 45) {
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
