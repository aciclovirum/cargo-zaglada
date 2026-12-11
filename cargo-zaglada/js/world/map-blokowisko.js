(function () {
  window.Quake = window.Quake || {};

  class MapBlokowisko {
    constructor(scene, texFactory) {
      this.scene = scene;
      this.tex = texFactory;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.id = 'blokowisko';
      this.mapSize = Quake.CONFIG.MAPS.blokowisko.mapSize;
      this.voidY = Quake.CONFIG.MAPS.blokowisko.voidY;
      this.colliders = [];
      this.jumpPads = [];
      this.teleporters = [];
      this.lavaZones = [];
      this.pickups = [];
      this.barrels = [];
      this.neonLights = [];
      this.swingPivots = [];
      this.puddleMats = [];
      this.roofBeacons = [];
      this.steamPuffs = [];
      this.destructibles = [];
      this.burningCars = [];

      // Punkty odradzania: podwórko, narożne dachy bloków oraz korytarze piwniczne
      this.spawnPoints = [
        new THREE.Vector3(-16, 0.1, -16),
        new THREE.Vector3(16, 0.1, -16),
        new THREE.Vector3(-16, 0.1, 16),
        new THREE.Vector3(16, 0.1, 16),
        new THREE.Vector3(0, 0.1, -38),
        new THREE.Vector3(0, 0.1, 38),
        new THREE.Vector3(-38, 0.1, 0),
        new THREE.Vector3(38, 0.1, 0),
        new THREE.Vector3(-58, 12.1, -58),
        new THREE.Vector3(58, 12.1, 58),
        new THREE.Vector3(-58, 12.1, 58),
        new THREE.Vector3(58, 12.1, -58),
        new THREE.Vector3(-44, -5.4, 20),
        new THREE.Vector3(44, -5.4, -20)
      ];
    }

    dispose() {
      this.scene.remove(this.group);
    }

    _hash(x, y, seed = 1) {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    _subtractRect(rects, hole) {
      const [hx0, hx1, hz0, hz1] = hole;
      const out = [];
      for (const [x0, x1, z0, z1] of rects) {
        if (x1 <= hx0 || x0 >= hx1 || z1 <= hz0 || z0 >= hz1) {
          out.push([x0, x1, z0, z1]);
          continue;
        }
        if (x0 < hx0) out.push([x0, hx0, z0, z1]);
        if (x1 > hx1) out.push([hx1, x1, z0, z1]);
        const ox0 = Math.max(x0, hx0);
        const ox1 = Math.min(x1, hx1);
        if (z0 < hz0) out.push([ox0, ox1, z0, hz0]);
        if (z1 > hz1) out.push([ox0, ox1, hz1, z1]);
      }
      return out;
    }

    _applyBoxUV(geo, w, h, d, mat, tileMeters = 4.0) {
      if (!mat || !mat.map) return;
      const uv = geo.attributes.uv;
      if (!uv) return;
      const rx = (mat.map.repeat && mat.map.repeat.x) ? mat.map.repeat.x : 1;
      const ry = (mat.map.repeat && mat.map.repeat.y) ? mat.map.repeat.y : 1;

      const faces = [
        [d, h], [d, h],
        [w, d], [w, d],
        [w, h], [w, h]
      ];

      for (let f = 0; f < 6; f++) {
        const su = faces[f][0] / (tileMeters * rx);
        const sv = faces[f][1] / (tileMeters * ry);
        for (let i = 0; i < 4; i++) {
          const idx = f * 4 + i;
          uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
        }
      }
      uv.needsUpdate = true;
    }

    _scaleExtrudeUV(geo, mat, tileMeters = 4.0) {
      if (!mat || !mat.map || !geo.attributes.uv) return;
      const uv = geo.attributes.uv;
      const rx = (mat.map.repeat && mat.map.repeat.x) ? mat.map.repeat.x : 1;
      const ry = (mat.map.repeat && mat.map.repeat.y) ? mat.map.repeat.y : 1;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) / (tileMeters * rx), uv.getY(i) / (tileMeters * ry));
      }
      uv.needsUpdate = true;
    }

    _toWorldPt(side, u, v) {
      if (side === 'north') return [u, -54.0 - v];
      if (side === 'south') return [-u, 54.0 + v];
      if (side === 'west') return [-54.0 - v, -u];
      return [54.0 + v, u];
    }

    _toWorldRect(side, u0, u1, v0, v1) {
      const [xA, zA] = this._toWorldPt(side, u0, v0);
      const [xB, zB] = this._toWorldPt(side, u1, v1);
      return [
        Math.min(xA, xB), Math.max(xA, xB),
        Math.min(zA, zB), Math.max(zA, zB)
      ];
    }

    _addLocalBox(side, u0, u1, y0, y1, v0, v1, mat, tileMeters = 4.0, hasCollider = true) {
      const [x0, x1, z0, z1] = this._toWorldRect(side, u0, u1, v0, v1);
      const w = x1 - x0;
      const h = y1 - y0;
      const d = z1 - z0;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const cz = (z0 + z1) / 2;
      return hasCollider
        ? this._addBox(cx, cy, cz, w, h, d, mat, tileMeters)
        : this._addVisualBox(cx, cy, cz, w, h, d, mat, tileMeters);
    }

    _addLocalRampU(side, uLow, uHigh, yLow, yHigh, v0, v1, mat, openUnderneath = false) {
      const [xLow, zLow] = this._toWorldPt(side, uLow, (v0 + v1) / 2);
      const [xHigh, zHigh] = this._toWorldPt(side, uHigh, (v0 + v1) / 2);
      const width = Math.abs(v1 - v0);

      if (side === 'north' || side === 'south') {
        const dir = xHigh > xLow ? 1 : -1;
        const len = Math.abs(xHigh - xLow);
        this._addRampX((xLow + xHigh) / 2, yLow, yHigh, zLow, len, width, dir, mat, openUnderneath);
      } else {
        const dir = zHigh > zLow ? 1 : -1;
        const len = Math.abs(zHigh - zLow);
        this._addRampZ(xLow, yLow, yHigh, (zLow + zHigh) / 2, width, len, dir, mat, openUnderneath);
      }
    }

    // Proceduralna tekstura błotnistej ziemi z nieregularnym brzegiem i rzadką trawą
    _createMudPatchTexture() {
      const size = 256;
      const cAlb = document.createElement('canvas');
      cAlb.width = size; cAlb.height = size;
      const ctxA = cAlb.getContext('2d');

      const cBmp = document.createElement('canvas');
      cBmp.width = size; cBmp.height = size;
      const ctxB = cBmp.getContext('2d');

      const cRgh = document.createElement('canvas');
      cRgh.width = size; cRgh.height = size;
      const ctxR = cRgh.getContext('2d');

      ctxA.clearRect(0, 0, size, size);
      ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, size, size);
      ctxR.fillStyle = '#dcdcdc'; ctxR.fillRect(0, 0, size, size);

      const cx = size / 2, cy = size / 2;

      // Nieregularna plama wilgotnego błota (miękkie przenikanie z asfaltem)
      for (let i = 0; i < 42; i++) {
        const ang = (i / 42) * Math.PI * 2;
        const dist = this._hash(i, 1, 17) * 56;
        const px = cx + Math.cos(ang) * dist;
        const py = cy + Math.sin(ang) * dist;
        const rad = 36 + this._hash(i, 2, 17) * 44;

        const gA = ctxA.createRadialGradient(px, py, rad * 0.25, px, py, rad);
        const darkTone = i % 3 === 0;
        gA.addColorStop(0.0, darkTone ? 'rgba(54, 41, 30, 0.96)' : 'rgba(72, 56, 40, 0.92)');
        gA.addColorStop(0.65, 'rgba(62, 48, 35, 0.72)');
        gA.addColorStop(1.0, 'rgba(52, 40, 30, 0.0)');
        ctxA.fillStyle = gA;
        ctxA.beginPath(); ctxA.arc(px, py, rad, 0, Math.PI * 2); ctxA.fill();

        const gR = ctxR.createRadialGradient(px, py, 2, px, py, rad * 0.85);
        gR.addColorStop(0.0, darkTone ? 'rgba(85, 85, 85, 0.65)' : 'rgba(185, 185, 185, 0.45)');
        gR.addColorStop(1.0, 'rgba(215, 215, 215, 0.0)');
        ctxR.fillStyle = gR;
        ctxR.beginPath(); ctxR.arc(px, py, rad, 0, Math.PI * 2); ctxR.fill();
      }

      // Koleiny, kamyki i rozjeżdżona glina
      for (let i = 0; i < 900; i++) {
        const ang = this._hash(i, 3, 29) * Math.PI * 2;
        const rad = Math.sqrt(this._hash(i, 4, 29)) * 102;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        const sz = 1.5 + this._hash(i, 5, 29) * 3.8;
        const pick = this._hash(i, 6, 29);

        if (pick < 0.45) {
          ctxA.fillStyle = 'rgba(36, 26, 18, 0.42)';
          ctxB.fillStyle = 'rgba(42, 42, 42, 0.45)';
        } else if (pick < 0.80) {
          ctxA.fillStyle = 'rgba(92, 74, 54, 0.34)';
          ctxB.fillStyle = 'rgba(210, 210, 210, 0.35)';
        } else {
          // Rzadkie kępki wydeptanej, przybrudzonej trawy w błocie
          ctxA.fillStyle = 'rgba(66, 86, 42, 0.72)';
          ctxB.fillStyle = 'rgba(235, 235, 235, 0.50)';
        }
        ctxA.fillRect(px, py, sz, sz);
        ctxB.fillRect(px, py, sz, sz);
      }

      // Kilka wyraźniejszych, drobnych kęp trawy przy krawędziach błota
      for (let i = 0; i < 28; i++) {
        const ang = this._hash(i, 8, 43) * Math.PI * 2;
        const dist = 28 + this._hash(i, 9, 43) * 66;
        const px = cx + Math.cos(ang) * dist;
        const py = cy + Math.sin(ang) * dist;
        const r = 6 + this._hash(i, 10, 43) * 12;
        const gG = ctxA.createRadialGradient(px, py, 1, px, py, r);
        gG.addColorStop(0.0, 'rgba(72, 96, 44, 0.85)');
        gG.addColorStop(0.6, 'rgba(58, 78, 36, 0.48)');
        gG.addColorStop(1.0, 'rgba(58, 78, 36, 0.0)');
        ctxA.fillStyle = gG;
        ctxA.beginPath(); ctxA.arc(px, py, r, 0, Math.PI * 2); ctxA.fill();
      }

      const map = new THREE.CanvasTexture(cAlb);
      const bumpMap = new THREE.CanvasTexture(cBmp);
      const roughnessMap = new THREE.CanvasTexture(cRgh);
      map.needsUpdate = true;
      bumpMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      return { map, bumpMap, roughnessMap };
    }

    // Tekstura miękkiego, pionowego stożka mgły sodowej pod latarnią
    _createLampConeTexture() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, 'rgba(255, 195, 110, 0.62)');
      g.addColorStop(0.22, 'rgba(255, 138, 34, 0.32)');
      g.addColorStop(0.65, 'rgba(255, 110, 18, 0.11)');
      g.addColorStop(1.0, 'rgba(255, 95, 10, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura słupa ogłoszeniowego oklejonego plakatami z lat 80./90.
    _createPosterPillarTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#585c62';
      ctx.fillRect(0, 0, 256, 256);

      const palette = ['#d94a38', '#e8c443', '#3b7bb8', '#e6dfd0', '#488c5a', '#c96d2b', '#b8427c'];
      for (let i = 0; i < 36; i++) {
        const px = this._hash(i, 1, 51) * 230 - 10;
        const py = this._hash(i, 2, 51) * 230 - 5;
        const pw = 28 + this._hash(i, 3, 51) * 44;
        const ph = 34 + this._hash(i, 4, 51) * 52;
        const col = palette[i % palette.length];
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        ctx.rotate((this._hash(i, 5, 51) - 0.5) * 0.22);
        ctx.fillStyle = col;
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
        ctx.fillStyle = 'rgba(20, 22, 26, 0.72)';
        ctx.fillRect(-pw / 2 + 4, -ph / 2 + 5, pw - 8, 5);
        ctx.fillRect(-pw / 2 + 4, -ph / 2 + 14, (pw - 10) * 0.75, 3);
        ctx.fillRect(-pw / 2 + 4, -ph / 2 + 20, (pw - 10) * 0.85, 3);
        ctx.restore();
      }
      // Brud i zacieki u dołu słupa
      const g = ctx.createLinearGradient(0, 190, 0, 256);
      g.addColorStop(0, 'rgba(30, 26, 22, 0)');
      g.addColorStop(1, 'rgba(30, 26, 22, 0.72)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 190, 256, 66);

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura popękanego asfaltu boiska z wyblakłymi liniami do koszykówki
    _createBasketballCourtTexture() {
      const w = 512, h = 512;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      ctx.fillStyle = '#363b42';
      ctx.fillRect(0, 0, w, h);

      // Spękania i plamy wyblakłej farby
      for (let i = 0; i < 1600; i++) {
        const px = this._hash(i, 1, 63) * w;
        const py = this._hash(i, 2, 63) * h;
        const sz = 1 + this._hash(i, 3, 63) * 3.5;
        ctx.fillStyle = this._hash(i, 4, 63) > 0.5 ? 'rgba(20,23,28,0.28)' : 'rgba(115,122,132,0.14)';
        ctx.fillRect(px, py, sz, sz);
      }

      // Wyblakłe białe linie boiska (kosz po prawej stronie / +X)
      ctx.strokeStyle = 'rgba(220, 224, 215, 0.52)';
      ctx.lineWidth = 5;
      ctx.strokeRect(28, 36, w - 56, h - 72);

      // Linia połowy i koło środkowe (po lewej)
      ctx.beginPath();
      ctx.moveTo(28, 36); ctx.lineTo(28, h - 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(28, h / 2, 62, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      // Trumna (pole 3 sekund) pod koszem po prawej stronie
      ctx.strokeRect(w - 196, h / 2 - 72, 168, 144);
      ctx.beginPath();
      ctx.arc(w - 196, h / 2, 54, 0, Math.PI * 2);
      ctx.stroke();

      // Łuk za 3 punkty
      ctx.beginPath();
      ctx.arc(w - 64, h / 2, 178, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();

      // Pęknięcia i przetarcia przecinające linie
      ctx.strokeStyle = 'rgba(24, 26, 28, 0.65)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        let sx = this._hash(i, 6, 63) * w;
        let sy = this._hash(i, 7, 63) * h;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        for (let s = 0; s < 5; s++) {
          sx += (this._hash(i * 10 + s, 8, 63) - 0.5) * 48;
          sy += (this._hash(i * 10 + s, 9, 63) - 0.5) * 48;
          ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura siatki piłkochwytu (przezroczysta siatka ogrodzeniowa)
    _createFenceMeshTexture() {
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(130, 138, 145, 0.78)';
      ctx.lineWidth = 2.2;
      const step = 16;
      for (let i = -size; i < size * 2; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i + size, 0); ctx.lineTo(i, size); ctx.stroke();
      }
      // Delikatne rdzawe plamy na drutach
      ctx.strokeStyle = 'rgba(140, 75, 38, 0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const rx = this._hash(i, 1, 88) * size;
        const ry = this._hash(i, 2, 88) * size;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 22, ry + 22); ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(14, 3);
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura białej kory brzozowej z ciemnymi prążkami
    _createBirchBarkTexture() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d4d0c5';
      ctx.fillRect(0, 0, 64, 256);

      // Ciemna kora u nasady pnia
      const baseG = ctx.createLinearGradient(0, 195, 0, 256);
      baseG.addColorStop(0, 'rgba(42, 38, 34, 0)');
      baseG.addColorStop(1, 'rgba(42, 38, 34, 0.92)');
      ctx.fillStyle = baseG;
      ctx.fillRect(0, 195, 64, 61);

      for (let i = 0; i < 65; i++) {
        const px = this._hash(i, 1, 93) * 54;
        const py = this._hash(i, 2, 93) * 246;
        const pw = 8 + this._hash(i, 3, 93) * 22;
        const ph = 1.5 + this._hash(i, 4, 93) * 3.5;
        ctx.fillStyle = i % 4 === 0 ? '#2b2824' : '#524e47';
        ctx.fillRect(px, py, pw, ph);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura kopca żwiru i kruszywa budowlanego
    _createGravelTexture() {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#736c62';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2600; i++) {
        const px = this._hash(i, 1, 79) * size;
        const py = this._hash(i, 2, 79) * size;
        const sz = 1.5 + this._hash(i, 3, 79) * 3.8;
        const pick = this._hash(i, 4, 79);
        if (pick < 0.35) ctx.fillStyle = '#4e4840';
        else if (pick < 0.72) ctx.fillStyle = '#8f877b';
        else ctx.fillStyle = '#aba396';
        ctx.fillRect(px, py, sz, sz);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura przyprószonego śniegu (lekki połysk kryształków)
    _createSnowCapTexture() {
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#dde6f0';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 650; i++) {
        const px = this._hash(i, 1, 101) * size;
        const py = this._hash(i, 2, 101) * size;
        const sz = 1 + this._hash(i, 3, 101) * 2.5;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(170, 188, 210, 0.35)';
        ctx.fillRect(px, py, sz, sz);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    }

    // Proceduralne osiedlowe graffiti z lat 90. (spray, kontur, zacieki farby)
    _createGraffitiTexture(text, fillHex, outlineHex, accentHex, seed = 1) {
      const w = 512, h = 192;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      // Mgiełka podkładowa ze sprayu
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 18, w * 0.5, h * 0.52, w * 0.44);
      bg.addColorStop(0.0, accentHex + '55');
      bg.addColorStop(0.6, outlineHex + '28');
      bg.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Dynamiczne podkreslenie / strzałka wildstyle
      ctx.save();
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(42, h * 0.80);
      ctx.quadraticCurveTo(w * 0.52, h * 0.68, w - 42, h * 0.82);
      ctx.stroke();

      // Napis graffiti lekko przekrzywiony, z grubym czarnym cieniem i konturem
      ctx.translate(w / 2, h * 0.48);
      ctx.rotate((this._hash(seed, 1, 33) - 0.5) * 0.14);
      const fontSize = text.length > 8 ? 66 : 82;
      ctx.font = `900 italic ${fontSize}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Cień 3D
      ctx.fillStyle = 'rgba(10, 12, 16, 0.85)';
      ctx.fillText(text, 7, 8);
      // Gruby kontur
      ctx.lineWidth = 14;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = outlineHex;
      ctx.strokeText(text, 0, 0);
      // Wypełnienie z gradientem
      const tGrad = ctx.createLinearGradient(0, -40, 0, 42);
      tGrad.addColorStop(0.0, '#ffffff');
      tGrad.addColorStop(0.32, fillHex);
      tGrad.addColorStop(1.0, accentHex);
      ctx.fillStyle = tGrad;
      ctx.fillText(text, 0, 0);
      ctx.restore();

      // Zacieki farby i drobny rozprysk sprayu
      for (let i = 0; i < 14; i++) {
        const dx = 70 + this._hash(i, 2, seed * 17) * (w - 140);
        const dy = h * 0.56 + this._hash(i, 3, seed * 17) * 18;
        const dl = 14 + this._hash(i, 4, seed * 17) * 38;
        ctx.strokeStyle = i % 2 === 0 ? fillHex : outlineHex;
        ctx.lineWidth = 2.5 + this._hash(i, 5, seed * 17) * 2;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx, dy + dl);
        ctx.stroke();
      }
      for (let i = 0; i < 220; i++) {
        const sx = 30 + this._hash(i, 6, seed * 23) * (w - 60);
        const sy = 20 + this._hash(i, 7, seed * 23) * (h - 40);
        ctx.fillStyle = i % 2 === 0 ? fillHex + '88' : accentHex + '77';
        ctx.fillRect(sx, sy, 2, 2);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    _createSteamTexture() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(225, 236, 248, 0.56)');
      g.addColorStop(0.48, 'rgba(185, 202, 222, 0.28)');
      g.addColorStop(1.0, 'rgba(155, 175, 198, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    // Tekstura radialnej łuny sodowej (halo wokół żarówki + ciepła plama na ziemi)
    _createSodiumGlowTexture() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0.0, 'rgba(255, 226, 160, 0.95)');
      g.addColorStop(0.25, 'rgba(255, 145, 38, 0.58)');
      g.addColorStop(0.62, 'rgba(255, 105, 16, 0.20)');
      g.addColorStop(1.0, 'rgba(255, 90, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    build() {
      const prefab = this.tex.getPrefabWallTextures(1, 1);
      const concrete = this.tex.getConcreteTextures(1, 1);
      const asphalt = this.tex.getAsphaltTextures(1, 1);
      const metal = this.tex.getMetalTextures(2, 2);
      const corrMetal = this.tex.getCorrugatedMetalTextures(1, 1);
      const glassBlock = this.tex.getGlassBlockTextures(1, 1);
      const woodSlat = this.tex.getWoodSlatTexture(1, 1);
      const rune = this.tex.getRuneWallTexture();

      this.matPrefab = new THREE.MeshStandardMaterial({
        map: prefab.map, bumpMap: prefab.bumpMap, bumpScale: 0.1,
        roughnessMap: prefab.roughnessMap, metalnessMap: prefab.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matConcrete = new THREE.MeshStandardMaterial({
        map: concrete.map, bumpMap: concrete.bumpMap, bumpScale: 0.09,
        roughnessMap: concrete.roughnessMap, metalnessMap: concrete.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matAsphalt = new THREE.MeshStandardMaterial({
        map: asphalt.map, bumpMap: asphalt.bumpMap, bumpScale: 0.07,
        roughnessMap: asphalt.roughnessMap, metalnessMap: asphalt.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matRoof = new THREE.MeshStandardMaterial({
        color: 0x3b3d42, map: asphalt.map, bumpMap: asphalt.bumpMap,
        bumpScale: 0.06, roughness: 0.88, metalness: 0.08
      });
      this.matMetal = new THREE.MeshStandardMaterial({
        map: metal.map, bumpMap: metal.bumpMap, bumpScale: 0.05,
        roughnessMap: metal.roughnessMap, metalnessMap: metal.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matCorrugated = new THREE.MeshStandardMaterial({
        map: corrMetal.map, bumpMap: corrMetal.bumpMap, bumpScale: 0.08,
        roughnessMap: corrMetal.roughnessMap, metalnessMap: corrMetal.metalnessMap,
        roughness: 1.0, metalness: 1.0
      });
      this.matGlassBlock = new THREE.MeshStandardMaterial({
        map: glassBlock.map, emissiveMap: glassBlock.emissiveMap,
        emissive: new THREE.Color(0x7be0cc), emissiveIntensity: 0.85,
        bumpMap: glassBlock.bumpMap, bumpScale: 0.05, roughness: 0.35, metalness: 0.1
      });
      this.matWoodSlat = new THREE.MeshStandardMaterial({
        map: woodSlat.map, bumpMap: woodSlat.bumpMap, bumpScale: 0.07,
        roughness: 0.85, metalness: 0.05
      });
      this.matDarkWindow = new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.22, metalness: 0.55 });
      this.matWarmWindow = new THREE.MeshStandardMaterial({
        color: 0xffd28a, emissive: new THREE.Color(0xffaa44), emissiveIntensity: 0.65, roughness: 0.3
      });
      this.matPipeIso = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.65, metalness: 0.35 });
      this.matPipeRed = new THREE.MeshStandardMaterial({ color: 0xb83227, roughness: 0.45, metalness: 0.45 });
      this.matPipeBlue = new THREE.MeshStandardMaterial({ color: 0x2a6fb8, roughness: 0.45, metalness: 0.45 });
      this.matFluorescent = new THREE.MeshBasicMaterial({ color: 0xd8f6ff });
      this.matSodiumBulb = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      this.matBrokenBulb = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85, metalness: 0.35 });
      this.matCharredWreck = new THREE.MeshStandardMaterial({ color: 0x1e1b19, roughness: 0.94, metalness: 0.25 });
      this.matSand = new THREE.MeshStandardMaterial({ color: 0xb89c6b, roughness: 0.95, metalness: 0.0 });
      this.matKioskWall = new THREE.MeshStandardMaterial({ color: 0x3b5875, roughness: 0.55, metalness: 0.35 });
      this.matRustRail = new THREE.MeshStandardMaterial({ color: 0x5c3c2e, roughness: 0.68, metalness: 0.55 });

      // Materiały dla huśtawek, błota, trawy i kałuż
      this.matSwingFrame = new THREE.MeshStandardMaterial({ color: 0x2e6478, roughness: 0.52, metalness: 0.48 });
      this.matSwingSeat = new THREE.MeshStandardMaterial({ color: 0x9e3b24, roughness: 0.72, metalness: 0.10 });
      this.matSwingChain = new THREE.MeshStandardMaterial({ color: 0x8e96a0, roughness: 0.35, metalness: 0.80 });
      this.matGrassBlade = new THREE.MeshStandardMaterial({
        color: 0x4f6833, roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide
      });
      this.matGrassDry = new THREE.MeshStandardMaterial({
        color: 0x6f6c3c, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide
      });

      // Zasoby współdzielone dla aut, kontenerów i worków na śmieci
      this.matCarTire = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.92, metalness: 0.05 });
      this.matCarHubcap = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.35, metalness: 0.75 });
      this.matCarGlass = new THREE.MeshStandardMaterial({ color: 0x15202b, roughness: 0.16, metalness: 0.68 });
      this.matCarBumper = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.65, metalness: 0.35 });
      this.matCarHeadlight = new THREE.MeshStandardMaterial({
        color: 0xfff0c2, emissive: new THREE.Color(0x554822), emissiveIntensity: 0.35, roughness: 0.25
      });
      this.matCarTaillight = new THREE.MeshStandardMaterial({
        color: 0xc2221a, emissive: new THREE.Color(0x5a0d08), emissiveIntensity: 0.45, roughness: 0.3
      });
      this.geoTrashBag = new THREE.DodecahedronGeometry(0.28, 1);
      this.geoBagKnot = new THREE.ConeGeometry(0.09, 0.14, 6);
      this.trashBagMats = [
        new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.28, metalness: 0.14 }),
        new THREE.MeshStandardMaterial({ color: 0x1c344f, roughness: 0.30, metalness: 0.12 }),
        new THREE.MeshStandardMaterial({ color: 0x1e3b27, roughness: 0.32, metalness: 0.10 }),
        new THREE.MeshStandardMaterial({ color: 0x878980, roughness: 0.42, metalness: 0.06 }),
        new THREE.MeshStandardMaterial({ color: 0xb08a24, roughness: 0.35, metalness: 0.10 })
      ];
      this.matCardboard = new THREE.MeshStandardMaterial({ color: 0x856442, roughness: 0.92, metalness: 0.02 });
      this.matBrick = new THREE.MeshStandardMaterial({ color: 0x993f2b, roughness: 0.88, metalness: 0.04 });
      this.matPallet = new THREE.MeshStandardMaterial({ color: 0x7d5d3b, roughness: 0.90, metalness: 0.02 });
      this.matRustSteel = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.72, metalness: 0.55 });
      this.matRocketBlue = new THREE.MeshStandardMaterial({ color: 0x2d648c, roughness: 0.48, metalness: 0.46 });
      this.matRocketRed = new THREE.MeshStandardMaterial({ color: 0xb83828, roughness: 0.48, metalness: 0.42 });
      this.matRocketCream = new THREE.MeshStandardMaterial({ color: 0xd4cab2, roughness: 0.56, metalness: 0.25 });
      this.matPhoneBlue = new THREE.MeshStandardMaterial({ color: 0x1e5394, roughness: 0.44, metalness: 0.52 });
      this.matBoothGlass = new THREE.MeshStandardMaterial({
        color: 0x8db6cc, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.36
      });
      this.matBirchBark = new THREE.MeshStandardMaterial({
        map: this._createBirchBarkTexture(), roughness: 0.88, metalness: 0.02
      });
      this.matPoplarBark = new THREE.MeshStandardMaterial({ color: 0x4b4740, roughness: 0.94, metalness: 0.02 });
      this.matFoliageBirch = new THREE.MeshStandardMaterial({ color: 0x787636, roughness: 0.92, metalness: 0.0 });
      this.matFoliagePoplar = new THREE.MeshStandardMaterial({ color: 0x495936, roughness: 0.92, metalness: 0.0 });
      this.matBeaconRed = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
      this.matGravel = new THREE.MeshStandardMaterial({
        map: this._createGravelTexture(), roughness: 0.94, metalness: 0.04
      });
      this.matGalvDuct = new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.38, metalness: 0.74 });
      this.matPingPong = new THREE.MeshStandardMaterial({ color: 0x2a6650, roughness: 0.76, metalness: 0.08 });
      this.matWhiteLine = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.80, metalness: 0.05 });
      this.matSnow = new THREE.MeshStandardMaterial({
        map: this._createSnowCapTexture(), roughness: 0.82, metalness: 0.06
      });

      this.runeTexData = rune;

      // 1. PŁYTA PODWÓRKA I PODŁOGA PARTERU (158x158, Y = -1.0 .. 0.0)
      let groundRects = [[-79, 79, -79, 79]];
      const groundCutouts = [
        [-2.6, 2.6, -27.5, -20.5],
        [-2.6, 2.6, 20.5, 27.5]
      ];
      for (const side of ['north', 'south', 'west', 'east']) {
        groundCutouts.push(this._toWorldRect(side, -10.0, 4.0, 18.0, 23.0));
      }
      for (const hole of groundCutouts) {
        groundRects = this._subtractRect(groundRects, hole);
      }
      for (const [x0, x1, z0, z1] of groundRects) {
        this._addBox((x0 + x1) / 2, -0.5, (z0 + z1) / 2, x1 - x0, 1.0, z1 - z0, this.matAsphalt, 5.0);
      }

      for (const zSign of [-1, 1]) {
        const zCenter = zSign * 24.0;
        this._addBox(-2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(2.85, 0.2, zCenter, 0.4, 0.4, 7.4, this.matConcrete, 3.0);
        this._addBox(0, 0.2, zCenter - zSign * 3.6, 6.1, 0.4, 0.4, this.matConcrete, 3.0);
      }

      this._addBox(0, 7.0, -79.5, 160, 26, 1.0, this.matConcrete, 5.0);
      this._addBox(0, 7.0, 79.5, 160, 26, 1.0, this.matConcrete, 5.0);
      this._addBox(-79.5, 7.0, 0, 1.0, 26, 160, this.matConcrete, 5.0);
      this._addBox(79.5, 7.0, 0, 1.0, 26, 160, this.matConcrete, 5.0);

      // 2. CZTERY BLOKI Z WIELKIEJ PŁYTY (KLATKI A-D) + 1 DOSTĘPNY BALKON W KAŻDYM BLOKU
      this._buildBlock('north', 'KLATKA A');
      this._buildBlock('south', 'KLATKA B');
      this._buildBlock('west', 'KLATKA C');
      this._buildBlock('east', 'KLATKA D');
      this._buildRooftopSkybridges();

      // 3. DETALE ARCHITEKTONICZNE NA PODWÓRKU (Y = 0.0)
      this._buildMudAndPuddleAreas();
      this._buildFountain();
      this._buildKioskRuch();
      this._buildGarages();
      this._buildTrafoStation();
      this._buildGarbageShed();
      this._buildSandboxAndTrzepak();
      this._buildSwings();
      this._buildPlaygroundRocket();
      this._buildCourtyardMicroArch();
      this._buildParkedCars();
      this._buildDumpsterZones();
      this._buildStreetlamps();
      this._buildCornerNW_ConstructionYard();
      this._buildCornerNE_BasketballCourt();
      this._buildCornerSW_RepairRampAndWreck();
      this._buildCornerSE_ShelterAndPipeArch();
      this._buildRooftopDetails();
      this._buildSnowDriftAccents();
      this._buildGraffitiArt();
      this._buildSteamVents();

      // 4. PIWNICE I KANAŁY CIEPŁOWNICZE (POZIOM Y = -5.5)
      this._buildBasement();

      // 5. WYRZUTNIE KIERUNKOWE (8 SZT.) I TELEPORTERY W SCHRONACH (2 SZT.)
      this._addJumpPad(7.5, 0.08, -36.5, 20.0, 0.0, -13.2, '#ff9914', '#ffcc55');
      this._addJumpPad(-7.5, 0.08, 36.5, 20.0, 0.0, 13.2, '#ff9914', '#ffcc55');
      this._addJumpPad(-36.5, 0.08, -7.5, 20.0, -13.2, 0.0, '#ff9914', '#ffcc55');
      this._addJumpPad(36.5, 0.08, 7.5, 20.0, 13.2, 0.0, '#ff9914', '#ffcc55');

      this._addJumpPad(-44.0, 0.08, -44.0, 27.5, -9.3, -9.3, '#a84dff', '#e0aaff');
      this._addJumpPad(44.0, 0.08, 44.0, 27.5, 9.3, 9.3, '#a84dff', '#e0aaff');

      this._addJumpPad(0.0, -5.42, -23.0, 20.0, 0.0, -6.4, '#38d4ff', '#99ecff');
      this._addJumpPad(0.0, -5.42, 23.0, 20.0, 0.0, 6.4, '#38d4ff', '#99ecff');

      this._addTeleporter(-57.0, -5.4, 0.0, new THREE.Vector3(58.0, 12.6, -58.0));
      this._addTeleporter(57.0, -5.4, 0.0, new THREE.Vector3(-58.0, 12.6, 58.0));

      // 6. BECZKI WYBUCHOWE I ZNAJDŹKI
      const barrelCoords = [
        [-31.5, 0, 34.0], [28.0, 0, 26.0], [15.0, 0, -18.0], [-22.0, 0, -24.0],
        [0, 12.0, -66.0], [0, 12.0, 66.0], [-10.0, -5.5, 8.0], [10.0, -5.5, -8.0],
        [-44.0, -5.5, -24.0], [44.0, -5.5, 24.0]
      ];
      barrelCoords.forEach(([bx, by, bz]) => this._addBarrel(bx, by, bz));

      this._addPickup('quad', 15, new THREE.Vector3(0, 1.85, 0));
      this._addPickup('armor', 50, new THREE.Vector3(7.5, 6.3, -52.1));
      this._addPickup('armor', 50, new THREE.Vector3(-7.5, 6.3, 52.1));
      this._addPickup('ammo', 25, new THREE.Vector3(-52.1, 6.3, -7.5));
      this._addPickup('ammo', 25, new THREE.Vector3(52.1, 6.3, 7.5));
      this._addPickup('health', 25, new THREE.Vector3(-33.5, 0.8, 34.0));
      this._addPickup('ammo', 25, new THREE.Vector3(28.0, 0.8, 29.0));
      this._addPickup('health', 25, new THREE.Vector3(22.0, 3.7, -20.0));
      this._addPickup('ammo', 25, new THREE.Vector3(-28.0, 4.8, -28.0));
      this._addPickup('armor', 50, new THREE.Vector3(-58.0, 12.8, -58.0));
      this._addPickup('health', 50, new THREE.Vector3(58.0, 12.8, 58.0));
      this._addPickup('ammo', 30, new THREE.Vector3(58.0, 12.8, -58.0));
      this._addPickup('ammo', 30, new THREE.Vector3(-58.0, 12.8, 58.0));
      this._addPickup('armor', 50, new THREE.Vector3(0.0, -4.7, 0.0));
      this._addPickup('health', 50, new THREE.Vector3(-44.0, -4.7, -44.0));
      this._addPickup('health', 50, new THREE.Vector3(44.0, -4.7, 44.0));
      this._addPickup('ammo', 30, new THREE.Vector3(-44.0, -4.7, 44.0));
      this._addPickup('ammo', 30, new THREE.Vector3(44.0, -4.7, -44.0));

      // Bonusy w każdym z 4 zagospodarowanych narożników
      this._addPickup('armor', 50, new THREE.Vector3(-67.0, 4.8, -67.0));   // NW: 2. piętro szkieletu budowy
      this._addPickup('ammo', 25, new THREE.Vector3(-57.2, 0.8, -66.5));    // NW: przy przejściowej rurze betonowej
      this._addPickup('health', 50, new THREE.Vector3(67.2, 0.8, -60.0));   // NE: pod koszem na boisku
      this._addPickup('armor', 50, new THREE.Vector3(-57.0, 2.05, 58.0));   // SW: na szczycie najazdu warsztatowego
      this._addPickup('ammo', 30, new THREE.Vector3(66.0, 0.8, 62.0));      // SE: pod bramą rur C.O. przy schronie
    }

    _buildBlock(side, labelText) {
      this._addLocalBox(side, -36, -10, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, 10, 36, 0, 12.0, 0, 24, this.matPrefab, 4.5);
      this._addLocalBox(side, -35.8, -10.2, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, 10.2, 35.8, 12.01, 12.06, 0.2, 23.8, this.matRoof, 5.0, false);
      this._addLocalBox(side, -10, 10, 0, 12.0, 23, 24, this.matConcrete, 4.0);

      this._addLocalBox(side, -10, -2.6, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -2.6, 2.6, 3.6, 5.5, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 2.6, 10, 0, 5.5, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, -10, 5.2, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);
      this._addLocalBox(side, 5.2, 9.2, 9.0, 12.0, 0, 1, this.matConcrete, 4.0);
      this._addLocalBox(side, 9.2, 10, 5.5, 12.0, 0, 1, this.matPrefab, 4.5);

      this._addLocalBox(side, -4.0, 3.0, 3.6, 4.0, -3.2, 0.0, this.matConcrete, 3.0);
      const signTex = this.tex.getStencilSignTexture(labelText, '#1e2733', '#eef4fa', '#d9862b');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this._addLocalBox(side, -2.0, 1.0, 3.62, 4.28, -3.28, -3.2, signMat, 0, false);

      this._addLocalBox(side, -6.4, -4.6, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);
      this._addLocalBox(side, 3.0, 4.4, 1.0, 11.2, -0.12, 0.08, this.matGlassBlock, 1.8, false);

      // DOSTĘPNY BALKON (1 na każdy blok, Y = 5.5)
      this._addLocalBox(side, 3.5, 11.5, 5.1, 5.5, -3.8, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 11.5, 5.5, 6.55, -3.8, -3.5, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.5, 3.8, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 11.2, 11.5, 5.5, 6.45, -3.5, 0.0, this.matConcrete, 3.5);
      this._addLocalBox(side, 3.45, 11.55, 6.55, 6.66, -3.82, -3.48, this.matRustRail, 2.0, false);
      this._addLocalBox(side, 6.6, 7.8, 8.75, 8.95, -0.25, 0.05, this.matFluorescent, 2.0, false);

      for (const bu of [-28, -17, 19, 30]) {
        for (const by of [4.8, 8.5]) {
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by, by + 0.35, -1.5, 0.0, this.matConcrete, 3.0, false);
          this._addLocalBox(side, bu - 2.6, bu + 2.6, by + 0.35, by + 1.3, -1.5, -1.25, this.matPrefab, 3.0, false);
          const isLit = ((bu + by) % 3 === 0);
          this._addLocalBox(side, bu - 1.8, bu + 1.8, by + 0.6, by + 2.5, -0.08, 0.05, isLit ? this.matWarmWindow : this.matDarkWindow, 2.0, false);
        }
        this._addLocalBox(side, bu - 1.8, bu + 1.8, 1.3, 3.2, -0.08, 0.05, this.matDarkWindow, 2.0, false);
      }

      this._addLocalBox(side, 4.0, 10.0, 5.0, 5.5, 1.0, 17.5, this.matConcrete, 4.0);
      this._addLocalRampU(side, -8.0, 4.0, 0.0, 5.5, 11.0, 17.0, this.matConcrete, false);
      this._addLocalRampU(side, 4.0, -10.0, 5.5, 12.0, 4.0, 10.0, this.matConcrete, true);
      this._addLocalBox(side, -10.0, 4.0, 0.0, 2.2, 17.0, 18.0, this.matConcrete, 4.0);
      this._addLocalRampU(side, -10.0, 4.0, -5.5, 0.0, 18.0, 23.0, this.matConcrete, false);

      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 0.0, 4.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 10.0, 11.5, 12.0, 10.0, 24.0, this.matRoof, 4.5);
      this._addLocalBox(side, 4.0, 10.0, 11.5, 12.0, 4.0, 10.0, this.matRoof, 4.5);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 3.7, 4.0, this.matConcrete, 3.0);
      this._addLocalBox(side, -10.0, 4.3, 12.0, 13.0, 10.0, 10.3, this.matConcrete, 3.0);
      this._addLocalBox(side, 4.0, 4.3, 12.0, 13.0, 4.0, 10.0, this.matConcrete, 3.0);

      this._addLocalBox(side, -36.0, -14.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);
      this._addLocalBox(side, 14.0, 36.0, 12.0, 12.95, 0.0, 0.5, this.matConcrete, 4.0);

      const [lx, lz] = this._toWorldPt(side, 2.0, 8.0);
      const stairLight = new THREE.PointLight(0xbbe6ff, 1.15, 24);
      stairLight.position.set(lx, 7.8, lz);
      this.group.add(stairLight);
      this._addLocalBox(side, -1.5, 1.5, 4.75, 4.9, 5.0, 5.25, this.matFluorescent, 2.0, false);
      this._addLocalBox(side, 5.5, 8.5, 11.2, 11.35, 11.0, 11.25, this.matFluorescent, 2.0, false);
    }

    _addAngledStrut(p0, p1, radius, mat) {
      const v0 = new THREE.Vector3(p0[0], p0[1], p0[2]);
      const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
      const seg = v1.clone().sub(v0);
      const len = seg.length();
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.15, len, 8), mat);
      mesh.position.copy(v0).addScaledVector(seg, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), seg.normalize());
      mesh.castShadow = true;
      this.group.add(mesh);
    }

    _buildRooftopSkybridges() {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addBox(sx * 58, 11.65, sz * 58, 12.0, 0.7, 12.0, this.matRoof, 4.5);
          this._addBox(sx * 44, 11.65, sz * 58, 16.0, 0.7, 5.2, this.matConcrete, 4.0);
          this._addBox(sx * 58, 11.65, sz * 44, 5.2, 0.7, 16.0, this.matConcrete, 4.0);
          this._addBox(sx * 44, 12.45, sz * 60.4, 16.0, 0.9, 0.35, this.matConcrete, 4.0);
          this._addBox(sx * 60.4, 12.45, sz * 44, 0.35, 0.9, 16.0, this.matConcrete, 4.0);

          // Lekkie, smukłe podpory i zastrzały (pokazują oparcie platform, nie zagracają rogów)
          // 1. Dwa smukłe słupy żelbetowo-stalowe ustawione z boku poza strefą zabudowy narożników
          const colA = [sx * 47.2, sz * 60.4];
          const colB = [sx * 60.4, sz * 47.2];
          for (const [cx, cz] of [colA, colB]) {
            this._addBox(cx, 0.32, cz, 1.05, 0.64, 1.05, this.matConcrete, 2.5); // Mała stopa fundamentowa
            this._addBox(cx, 5.98, cz, 0.62, 10.68, 0.62, this.matConcrete, 3.0); // Smukły filar
            this._addVisualBox(cx, 11.15, cz, 0.95, 0.32, 0.95, this.matMetal, 2.0); // Stalowa głowica
          }

          // 2. Zastrzały (ukośne belki stalowe) podpierające narożny taras z filarów oraz ze ścian sąsiednich bloków
          this._addAngledStrut([sx * 47.2, 7.6, sz * 60.4], [sx * 54.0, 11.3, sz * 60.4], 0.16, this.matMetal);
          this._addAngledStrut([sx * 60.4, 7.6, sz * 47.2], [sx * 60.4, 11.3, sz * 54.0], 0.16, this.matMetal);
          this._addAngledStrut([sx * 36.2, 7.2, sz * 58.0], [sx * 42.8, 11.3, sz * 58.0], 0.18, this.matMetal);
          this._addAngledStrut([sx * 58.0, 7.2, sz * 36.2], [sx * 58.0, 11.3, sz * 42.8], 0.18, this.matMetal);
          // Zastrzały do zewnętrznego muru obwodowego (od zewnętrznej krawędzi tarasu)
          this._addAngledStrut([sx * 79.0, 6.2, sz * 58.0], [sx * 63.8, 11.3, sz * 58.0], 0.18, this.matMetal);
          this._addAngledStrut([sx * 58.0, 6.2, sz * 79.0], [sx * 58.0, 11.3, sz * 63.8], 0.18, this.matMetal);

          // Oprawa przemysłowa pod spodem narożnego łącznika (oświetla strefę w rogu)
          this._addVisualBox(sx * 58, 11.24, sz * 58, 1.6, 0.14, 0.55, this.matMetal, 2.0);
          this._addVisualBox(sx * 58, 11.15, sz * 58, 1.4, 0.08, 0.36, this.matFluorescent, 2.0);
          const cornerLight = new THREE.PointLight(0xffb466, 1.85, 32);
          cornerLight.position.set(sx * 58, 10.6, sz * 58);
          this.group.add(cornerLight);
        }
      }
    }

    // =========================================================
    // OBSZARY BŁOTNISTEJ ZIEMI Z RZADKĄ TRAWĄ I KAŁUŻAMI WODY
    // =========================================================
    _buildMudAndPuddleAreas() {
      const mudTex = this._createMudPatchTexture();
      const mudMat = new THREE.MeshStandardMaterial({
        map: mudTex.map,
        bumpMap: mudTex.bumpMap,
        bumpScale: 0.08,
        roughnessMap: mudTex.roughnessMap,
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        depthWrite: false
      });

      // 6 rozjeżdżonych / wydeptanych stref błotnistych z rzadką trawą
      const mudZones = [
        // [x, z, sizeX, sizeZ, rotY, grassCount]
        [ 24.5,   9.8, 15.0, 16.5,  0.18, 18], // Plac zabaw (wokół piaskownicy i pod huśtawkami)
        [-24.5,  -2.5, 13.5, 16.0, -0.24, 16], // Pod trzepakiem i w stronę zaparkowanego sedana
        [-34.0, -34.0, 15.5, 13.5,  0.42, 14], // Rozjeżdżony skwer przy stacji Trafo i Ładzie
        [-39.0,  24.5, 12.5, 20.0,  0.08, 16], // Błotnisty pas między garażami a kontenerami Zachód
        [ 33.5, -28.0, 14.5, 17.5, -0.32, 15], // Błotniste pobocze między kioskiem, autami a kontenerami NE
        [ 21.0,  34.5, 15.5, 13.0,  0.27, 14], // Wydeptany trawnik za wiatą śmietnikową
        [ 16.5,   6.2,  8.5,  8.5,  0.15,  8], // Wydeptana ziemia pod Rakietą na placu zabaw
        [-64.0, -61.0, 22.0, 22.0, -0.18, 14], // Rozjeżdżone błoto na składzie budowlanym NW
        [-62.0,  63.0, 22.0, 20.0,  0.22, 12], // Zaolejona błotnista ziemia pod najazdem i wrakiem SW
        [ 62.0,  62.0, 20.0, 18.0, -0.35, 14]  // Chwasty i błoto wokół grzybków schronu SE
      ];

      const planeGeo = new THREE.PlaneGeometry(1, 1);
      planeGeo.rotateX(-Math.PI / 2);

      const bladeGeo = new THREE.PlaneGeometry(0.18, 0.28);

      mudZones.forEach(([mx, mz, sx, sz, rot, grassCount], zIdx) => {
        const patch = new THREE.Mesh(planeGeo, mudMat);
        patch.position.set(mx, 0.018 + zIdx * 0.001, mz);
        patch.scale.set(sx, 1, sz);
        patch.rotation.y = rot;
        patch.receiveShadow = true;
        this.group.add(patch);

        // Rzadkie kępki dzikiej trawy / chwastów (niskie, bez koliderów)
        for (let i = 0; i < grassCount; i++) {
          const ang = this._hash(zIdx * 50 + i, 1, 71) * Math.PI * 2;
          const r = 0.20 + Math.sqrt(this._hash(zIdx * 50 + i, 2, 71)) * 0.36;
          const gx = mx + Math.cos(ang) * sx * r;
          const gz = mz + Math.sin(ang) * sz * r;

          // Pomijamy wnętrze piaskownicy, żeby trawa nie rosła w piasku
          if (gx > 20.3 && gx < 27.7 && gz > 0.3 && gz < 7.7) continue;

          const tuft = new THREE.Group();
          const sc = 0.75 + this._hash(zIdx * 50 + i, 3, 71) * 0.7;
          tuft.position.set(gx, 0.11 * sc, gz);
          const gMat = (i % 3 === 0) ? this.matGrassDry : this.matGrassBlade;

          const b1 = new THREE.Mesh(bladeGeo, gMat);
          b1.rotation.y = ang;
          const b2 = new THREE.Mesh(bladeGeo, gMat);
          b2.rotation.y = ang + Math.PI / 3;
          const b3 = new THREE.Mesh(bladeGeo, gMat);
          b3.rotation.y = ang + (Math.PI * 2) / 3;
          tuft.add(b1, b2, b3);
          tuft.scale.setScalar(sc);
          this.group.add(tuft);
        }
      });

      // Kałuże wody (niska chropowatość -> odbijają pomarańczowe światło sodowe latarń!)
      const puddles = [
        // W błotnistych strefach:
        [ 22.8,  10.4, 2.3, 1.5,  0.3],  // Kałuża tuż przed huśtawkami
        [ 26.2,  14.2, 1.8, 1.3, -0.5],  // Kałuża za huśtawkami
        [-23.2,   1.8, 2.6, 1.7,  0.4],  // Duża kałuża przy trzepaku
        [-27.5,  -7.2, 2.0, 1.4, -0.2],  // Kałuża przy trzepaku NW
        [-36.0, -31.0, 2.8, 1.8,  0.6],  // Kałuża przy Trafo i Ładzie
        [-39.5,  21.5, 2.5, 1.6, -0.4],  // Kałuża przy kontenerach Zachód
        [-38.0,  29.5, 2.2, 1.5,  0.2],  // Kałuża przy blaszakach i latarni
        [ 34.5, -26.5, 2.7, 1.9,  0.5],  // Kałuża między kioskiem a kontenerami NE
        [ 32.0, -34.5, 2.1, 1.4, -0.3],  // Kałuża przy kontenerach NE
        [ 19.5,  33.0, 2.5, 1.7,  0.1],  // Kałuża przy wiacie śmietnikowej
        // Dodatkowe kałuże na asfalcie w zasięgu centralnych latarń sodowych:
        [-11.0, -14.2, 2.2, 1.5,  0.7],
        [ 13.5,  13.8, 2.4, 1.6, -0.6],
        [-13.8,  10.8, 1.9, 1.3,  0.2]
      ];

      const puddleMat = new THREE.MeshStandardMaterial({
        color: 0x1c2c3b,
        emissive: new THREE.Color(0x16110a),
        emissiveIntensity: 0.25,
        roughness: 0.05,
        metalness: 0.78,
        transparent: true,
        opacity: 0.84,
        depthWrite: false
      });
      this.puddleMats.push(puddleMat);

      const mudRimMat = new THREE.MeshStandardMaterial({
        color: 0x261d15,
        roughness: 0.45,
        metalness: 0.12,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });

      puddles.forEach(([px, pz, rx, rz, rot], idx) => {
        // Nieregularny kształt kałuży (wielokąt o lekko pofalowanym brzegu)
        const shape = new THREE.Shape();
        const pts = 14;
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2;
          const wobble = 0.78 + this._hash(idx * 20 + i, 5, 97) * 0.38;
          const vx = Math.cos(a) * rx * wobble;
          const vy = Math.sin(a) * rz * wobble;
          if (i === 0) shape.moveTo(vx, vy);
          else shape.lineTo(vx, vy);
        }
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);

        // Ciemna, mokra obwódka błota wokół kałuży
        const rim = new THREE.Mesh(geo, mudRimMat);
        rim.position.set(px, 0.029, pz);
        rim.scale.set(1.18, 1, 1.18);
        rim.rotation.y = rot;
        rim.receiveShadow = true;

        // Lustro wody odbijające sodowe światło
        const water = new THREE.Mesh(geo, puddleMat);
        water.position.set(px, 0.036, pz);
        water.rotation.y = rot;
        water.receiveShadow = true;

        this.group.add(rim, water);
      });
    }

    _buildFountain() {
      this._addBox(0, 0.175, 0, 14.0, 0.35, 14.0, this.matConcrete, 4.0);
      this._addBox(0, 0.525, 0, 10.0, 0.35, 10.0, this.matConcrete, 4.0);
      this._addBox(0, 0.875, 0, 4.0, 0.35, 4.0, this.matConcrete, 3.0);
      this._addVisualPlate(0, 1.07, 0, 2.8, 2.8, this._createRuneMat(1, 1));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addBox(sx * 5.8, 1.35, sz * 5.8, 1.1, 2.0, 1.1, this.matConcrete, 3.0);
        }
      }
    }

    _buildKioskRuch() {
      this._addBox(22, 1.45, -20, 7.5, 2.9, 4.6, this.matKioskWall, 3.5);
      // Kolider dachu równo z obrysem kiosku (7.5x4.6), a ozdobny okap (7.9x5.0) jest wizualny — nic nie blokuje głowy przy wskakiwaniu!
      this._addBox(22, 3.02, -20, 7.5, 0.26, 4.6, this.matConcrete, 3.5);
      this._addVisualBox(22, 3.02, -20, 7.9, 0.24, 5.0, this.matConcrete, 3.5);
      this._addVisualBox(22, 1.75, -17.64, 5.4, 1.3, 0.12, this.matWarmWindow, 2.0);
      this._addVisualBox(22, 1.05, -17.42, 5.6, 0.16, 0.45, this.matMetal, 2.0);

      const ruchTex = this.tex.getStencilSignTexture('RUCH', '#0e2238', '#44e5ff', '#ff9914');
      const ruchMat = new THREE.MeshBasicMaterial({ map: ruchTex });
      this._addVisualBox(22, 3.52, -17.55, 3.4, 0.78, 0.18, ruchMat, 0);
      this._addVisualBox(22, 3.52, -22.45, 3.4, 0.78, 0.18, ruchMat, 0);

      // Dwustopniowe skrzynki po wschodniej stronie poza obrysem okapu (1.0 m -> 2.05 m -> dach 3.15 m)
      this._addBox(27.85, 0.50, -20.0, 1.3, 1.00, 1.5, this.matPallet, 2.0);
      this._addBox(26.55, 1.025, -20.0, 1.25, 2.05, 1.5, this.matMetal, 2.0);
    }

    _buildGarages() {
      this._addBox(-32.0, 1.4, 28.0, 6.5, 2.8, 5.8, this.matCorrugated, 3.2);
      this._addBox(-32.0, 1.4, 40.0, 6.5, 2.8, 5.8, this.matCorrugated, 3.2);
      this._addBox(-35.0, 1.4, 34.0, 0.5, 2.8, 6.0, this.matCorrugated, 3.2);
      this._addBox(-32.0, 2.68, 34.0, 6.5, 0.24, 6.0, this.matCorrugated, 3.2);
      this._addBox(-28.75, 1.35, 31.3, 1.6, 2.7, 0.16, this.matCorrugated, 2.5);
      this._addBox(-28.75, 1.35, 36.7, 1.6, 2.7, 0.16, this.matCorrugated, 2.5);
    }

    _buildTrafoStation() {
      this._addBox(-28, 2.0, -28, 6.4, 4.0, 6.4, this.matConcrete, 3.5);
      // Dach równo z obrysem (bez wystającego okapu), żeby bez problemu wskoczyć po szafkach po skrzynię amunicji!
      this._addBox(-28, 4.12, -28, 6.4, 0.24, 6.4, this.matRoof, 3.5);
      this._addVisualBox(-24.75, 1.45, -28.0, 0.12, 2.5, 1.8, this.matMetal, 2.0);
      this._addVisualBox(-28.0, 2.9, -24.75, 2.4, 0.9, 0.12, this.matMetal, 2.0);

      const warnTex = this.tex.getStencilSignTexture('WYSOKIE NAPIĘCIE', '#e6b800', '#141414', '#141414');
      const warnMat = new THREE.MeshBasicMaterial({ map: warnTex });
      this._addVisualBox(-24.72, 2.1, -28.0, 0.08, 0.65, 1.5, warnMat, 0);
      this._addVisualBox(-28.0, 1.8, -24.72, 1.5, 0.65, 0.08, warnMat, 0);

      // 3-stopniowy ciąg skrzynek/rozdzielni przy południowej ścianie Trafo (1.05 m -> 2.10 m -> 3.15 m -> dach 4.24 m)
      this._addBox(-25.1, 0.525, -24.05, 1.4, 1.05, 1.4, this.matConcrete, 2.0);
      this._addBox(-26.6, 1.05,  -24.05, 1.6, 2.10, 1.4, this.matMetal, 2.0);
      this._addBox(-28.3, 1.575, -24.05, 1.8, 3.15, 1.4, this.matGalvDuct, 2.0);
    }

    _buildGarbageShed() {
      this._addBox(28.0, 2.55, 26.0, 8.2, 0.22, 6.6, this.matCorrugated, 3.5);
      this._addBox(24.1, 1.25, 26.0, 0.4, 2.5, 6.2, this.matConcrete, 3.0);
      this._addBox(31.9, 1.25, 26.0, 0.4, 2.5, 6.2, this.matConcrete, 3.0);
      this._addDumpster(25.7, 25.0, Math.PI / 2 + 0.08, 0x3b6e47, 1.25);
      this._addDumpster(30.3, 27.1, -Math.PI / 2 - 0.12, 0x4b545e, 1.65);
      this._addTrashBag(25.9, 26.2, 0.95, 0, 0.5);
      this._addTrashBag(26.5, 24.4, 0.85, 2, 1.2);
      this._addTrashBag(29.7, 27.5, 0.90, 1, 2.1);
      // Skrzynki przy wschodniej ścianie wiaty ułatwiające wskoczenie na daszek (0.95 m -> 1.85 m -> dach 2.66 m)
      this._addBox(32.8, 0.475, 26.2, 1.3, 0.95, 1.4, this.matPallet, 2.0);
      this._addBox(32.8, 0.925, 24.7, 1.3, 1.85, 1.5, this.matMetal, 2.0);
    }

    _buildSandboxAndTrzepak() {
      this._addVisualBox(24.0, 0.12, 4.0, 6.1, 0.24, 6.1, this.matSand, 3.0);
      this._addBox(24.0, 0.21, 0.85, 6.5, 0.42, 0.35, this.matConcrete, 3.0);
      this._addBox(24.0, 0.21, 7.15, 6.5, 0.42, 0.35, this.matConcrete, 3.0);
      this._addBox(20.85, 0.21, 4.0, 0.35, 0.42, 6.0, this.matConcrete, 3.0);
      this._addBox(27.15, 0.21, 4.0, 0.35, 0.42, 6.0, this.matConcrete, 3.0);

      const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.35, 8);
      for (const dz of [-2.2, 2.2]) {
        const post = new THREE.Mesh(postGeo, this.matRustRail);
        post.position.set(-24.0, 1.175, -4.0 + dz);
        this.group.add(post);
      }
      const barGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.4, 8);
      barGeo.rotateX(Math.PI / 2);
      const topBar = new THREE.Mesh(barGeo, this.matRustRail);
      topBar.position.set(-24.0, 2.32, -4.0);
      const midBar = new THREE.Mesh(barGeo, this.matRustRail);
      midBar.position.set(-24.0, 1.45, -4.0);
      this.group.add(topBar, midBar);
    }

    // =========================================================
    // DWIE HUŚTAWKI OBOK SIEBIE PRZY PIASKOWNICY (X = 23.5, Z = 12.6)
    // =========================================================
    _buildSwings() {
      const cx = 23.5, cz = 12.6;
      const topH = 2.65;
      const halfSpan = 2.45; // Całkowita szerokość 4.9 m (dwa stanowiska obok siebie)
      const legSpread = 0.85;
      const legLen = Math.hypot(topH, legSpread);
      const legTilt = Math.atan2(legSpread, topH);

      const setGroup = new THREE.Group();
      setGroup.position.set(cx, 0, cz);

      // Górna belka poprzeczna
      const topBarGeo = new THREE.CylinderGeometry(0.055, 0.055, halfSpan * 2 + 0.35, 10);
      topBarGeo.rotateZ(Math.PI / 2);
      const topBar = new THREE.Mesh(topBarGeo, this.matSwingFrame);
      topBar.position.set(0, topH, 0);
      topBar.castShadow = true;
      setGroup.add(topBar);

      // Trzy podpory w kształcie litery A (lewa, środkowa rozdzielająca 2 huśtawki, prawa)
      const legGeo = new THREE.CylinderGeometry(0.048, 0.048, legLen, 8);
      const braceGeo = new THREE.CylinderGeometry(0.032, 0.032, legSpread * 1.15, 6);
      braceGeo.rotateX(Math.PI / 2);

      for (const lx of [-halfSpan, 0, halfSpan]) {
        const legF = new THREE.Mesh(legGeo, this.matSwingFrame);
        legF.position.set(lx, topH / 2, legSpread / 2);
        legF.rotation.x = -legTilt;
        legF.castShadow = true;

        const legB = new THREE.Mesh(legGeo, this.matSwingFrame);
        legB.position.set(lx, topH / 2, -legSpread / 2);
        legB.rotation.x = legTilt;
        legB.castShadow = true;

        const brace = new THREE.Mesh(braceGeo, this.matRustRail);
        brace.position.set(lx, topH * 0.42, 0);
        setGroup.add(legF, legB, brace);
      }

      // Dwa podwieszone siedziska obok siebie (delikatnie kołyszące się na wietrze)
      const rodGeo = new THREE.CylinderGeometry(0.016, 0.016, 1.98, 6);
      const seatGeo = new THREE.BoxGeometry(0.62, 0.06, 0.30);
      const backGeo = new THREE.BoxGeometry(0.62, 0.22, 0.04);

      const swingSpecs = [
        { sx: -halfSpan / 2, phase: 0.0, amp: 0.11 },
        { sx:  halfSpan / 2, phase: 1.9, amp: 0.16 }
      ];

      for (const sw of swingSpecs) {
        const pivot = new THREE.Group();
        pivot.position.set(sw.sx, topH, 0);

        const rodL = new THREE.Mesh(rodGeo, this.matSwingChain);
        rodL.position.set(-0.27, -0.99, 0);
        const rodR = new THREE.Mesh(rodGeo, this.matSwingChain);
        rodR.position.set(0.27, -0.99, 0);

        const seat = new THREE.Mesh(seatGeo, this.matSwingSeat);
        seat.position.set(0, -1.98, 0);
        seat.castShadow = true;

        const backrest = new THREE.Mesh(backGeo, this.matSwingSeat);
        backrest.position.set(0, -1.86, -0.14);

        pivot.add(rodL, rodR, seat, backrest);
        setGroup.add(pivot);
        this.swingPivots.push({ pivot, phase: sw.phase, amp: sw.amp });
      }

      this.group.add(setGroup);

      // Kolider tylko dla skrajnych słupków stelaża (można strzelać między huśtawkami)
      for (const lx of [-halfSpan, halfSpan]) {
        this.colliders.push({
          minX: cx + lx - 0.18, maxX: cx + lx + 0.18,
          minY: 0, maxY: topH,
          minZ: cz - 0.45, maxZ: cz + 0.45,
          isRamp: false
        });
      }
    }

    // =========================================================
    // KLASYCZNA RAKIETA-DRABINKA NA PLACU ZABAW (X = 16.5, Z = 6.2)
    // =========================================================
    _buildPlaygroundRocket() {
      const cx = 16.5, cz = 6.2;
      const rocket = new THREE.Group();
      rocket.position.set(cx, 0, cz);
      rocket.rotation.y = -0.35;

      // 3 rozstawione stateczniki (spawane ramy z rur + blacha w kolorze PRL)
      const finMat = this.matRocketRed;
      const pipeMat = this.matRocketBlue;
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const finGroup = new THREE.Group();
        finGroup.rotation.y = ang;

        // Kształt statecznika z grubszej blachy + ramka z rurek
        const finShape = new THREE.Shape();
        finShape.moveTo(0.62, 0.65);
        finShape.lineTo(1.58, 0.0);
        finShape.lineTo(1.62, 0.42);
        finShape.lineTo(1.05, 1.85);
        finShape.lineTo(0.88, 1.85);
        finShape.closePath();

        const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: false });
        finGeo.translate(0, 0, -0.04);
        const finMesh = new THREE.Mesh(finGeo, finMat);
        finMesh.castShadow = true;
        finMesh.receiveShadow = true;
        finGroup.add(finMesh);

        // Noga podporowa rakiety wbita w ziemię
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.65, 8), pipeMat);
        foot.position.set(1.52, 0.32, 0);
        finGroup.add(foot);

        rocket.add(finGroup);
      }

      // Ażurowy kadłub z 6 profilowanych żeber z wygiętych rur stalowych
      const rings = [
        { y: 0.75, r: 0.76 },
        { y: 1.65, r: 1.02 },
        { y: 2.65, r: 1.04 },
        { y: 3.60, r: 0.84 },
        { y: 4.35, r: 0.56 }
      ];

      // Poziome obręcze stalowe
      for (let k = 0; k < rings.length; k++) {
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(rings[k].r, 0.042, 8, 24),
          k % 2 === 0 ? pipeMat : this.matRocketCream
        );
        torus.rotation.x = Math.PI / 2;
        torus.position.y = rings[k].y;
        torus.castShadow = true;
        rocket.add(torus);
      }

      // 6 pionowych żeber łączących obręcze (wygięty obrys rakiety)
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let k = 0; k < rings.length - 1; k++) {
          const p0 = new THREE.Vector3(ca * rings[k].r, rings[k].y, sa * rings[k].r);
          const p1 = new THREE.Vector3(ca * rings[k + 1].r, rings[k + 1].y, sa * rings[k + 1].r);
          const seg = p1.clone().sub(p0);
          const len = seg.length();
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, len, 6), pipeMat);
          bar.position.copy(p0).addScaledVector(seg, 0.5);
          bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), seg.normalize());
          bar.castShadow = true;
          rocket.add(bar);
        }
      }

      // 2 okrągłe podesty z drewnianych desek w środku kadłuba
      const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.08, 16), this.matPallet);
      deck1.position.y = 1.25;
      deck1.receiveShadow = true;
      const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.08, 16), this.matPallet);
      deck2.position.y = 2.65;
      deck2.receiveShadow = true;
      // Centralna rura zjazdowa w środku rakiety
      const slidePole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.35, 8), this.matSwingChain);
      slidePole.position.y = 2.18;
      rocket.add(deck1, deck2, slidePole);

      // Drabinka wejściowa z boku rakiety (szczebelki co 0.34 m)
      const ladderX = 0.0, ladderZ = 1.06;
      const railGeo = new THREE.CylinderGeometry(0.028, 0.028, 3.45, 6);
      const railL = new THREE.Mesh(railGeo, this.matRocketCream);
      railL.position.set(ladderX - 0.24, 1.72, ladderZ);
      const railR = new THREE.Mesh(railGeo, this.matRocketCream);
      railR.position.set(ladderX + 0.24, 1.72, ladderZ);
      rocket.add(railL, railR);

      const rungGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.48, 6);
      rungGeo.rotateZ(Math.PI / 2);
      for (let ry = 0.35; ry <= 3.35; ry += 0.34) {
        const rung = new THREE.Mesh(rungGeo, this.matRocketRed);
        rung.position.set(ladderX, ry, ladderZ);
        rocket.add(rung);
      }

      // Głowica / stożek dziobowy w pasy czerwono-kremowe + iglica antenowa na czubku
      const coneLow = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 0.65, 16), this.matRocketCream);
      coneLow.position.y = 4.68;
      coneLow.castShadow = true;
      const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 16), this.matRocketRed);
      coneTip.position.y = 5.31;
      coneTip.castShadow = true;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.032, 0.85, 6), this.matSwingChain);
      spire.position.y = 5.95;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), this.matRocketRed);
      orb.position.y = 6.38;
      rocket.add(coneLow, coneTip, spire, orb);

      this.group.add(rocket);

      // Kolider centralny rakiety (pozwala biegać wokół stateczników i osłaniać się przed ostrzałem)
      this.colliders.push({
        minX: cx - 0.95, maxX: cx + 0.95,
        minY: 0, maxY: 4.5,
        minZ: cz - 0.95, maxZ: cz + 0.95,
        isRamp: false
      });
    }

    // =========================================================
    // DROBNA ARCHITEKTURA NA PODWÓRKU: BUDKA TELEFONICZNA, SŁUP OGŁOSZENIOWY,
    // ŁAWKI, GAZONY I KRZYWE DRZEWA (BRZOZY I TOPOLE)
    // =========================================================
    _buildCourtyardMicroArch() {
      // 1. BUDKA TELEFONICZNA PRL / LATA 90. (X = 12.0, Z = -23.5)
      this._addPhoneBooth(12.0, -23.5, 0.06);

      // 2. OKRĄGŁY SŁUP OGŁOSZENIOWY Z PLAKATAMI (X = -13.5, Z = -2.5)
      this._addAdvertisingPillar(-13.5, -2.5);

      // 3. ŁAWKI OSIEDLOWE Z BETONOWYMI NOGAMI (4 szt.)
      this._addBench(-7.5, -10.6,  0.05);
      this._addBench( 7.5,  10.6,  Math.PI - 0.04);
      this._addBench(18.4,   1.9, -Math.PI / 2 + 0.06);
      this._addBench(-18.1, -8.1,  0.12);

      // 4. BETONOWE GAZONY Z KRZAKAMI (4 szt.)
      this._addPlanter(-8.3,   9.5);
      this._addPlanter( 8.3,  -9.5);
      this._addPlanter(16.9, -25.6);
      this._addPlanter(-15.6, 26.4);

      // 5. WYSOKIE, LEKKO KRZYWE BRZOZY I TOPOLE (6 szt.)
      this._addTree(-29.8, -12.8, 'birch',  9.4, 0.4);
      this._addTree( 31.4,  15.4, 'birch',  8.8, 1.7);
      this._addTree(-15.3, -29.3, 'poplar', 11.2, 2.5);
      this._addTree( 17.7,  30.7, 'poplar', 10.6, 0.9);
      this._addTree(-29.3,  18.7, 'birch',  9.0, 3.1);
      this._addTree( 32.2, -15.8, 'poplar', 10.8, 4.2);
    }

    _addPhoneBooth(x, z, rotY = 0) {
      const booth = new THREE.Group();
      booth.position.set(x, 0, z);
      booth.rotation.y = rotY;

      const W = 1.16, D = 1.16, H = 2.38;
      // Podstawa betonowa
      const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.10, D + 0.12), this.matConcrete);
      base.position.y = 0.05;
      booth.add(base);

      // 4 narożne profile stalowe niebieskie
      const postGeo = new THREE.BoxGeometry(0.08, H, 0.08);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = new THREE.Mesh(postGeo, this.matPhoneBlue);
          p.position.set(sx * (W / 2 - 0.04), H / 2 + 0.06, sz * (D / 2 - 0.04));
          p.castShadow = true;
          booth.add(p);
        }
      }

      // Dolne panele z blachy + przeszklenia na 3 ścianach (przód +Z otwarty)
      const lowBack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.62, 0.05), this.matPhoneBlue);
      lowBack.position.set(0, 0.41, -D / 2 + 0.04);
      const lowL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, D - 0.08), this.matPhoneBlue);
      lowL.position.set(-W / 2 + 0.04, 0.41, 0);
      const lowR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, D - 0.08), this.matPhoneBlue);
      lowR.position.set(W / 2 - 0.04, 0.41, 0);

      const glassBack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 1.48, 0.03), this.matBoothGlass);
      glassBack.position.set(0, 1.48, -D / 2 + 0.04);
      const glassL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.48, D - 0.14), this.matBoothGlass);
      glassL.position.set(-W / 2 + 0.04, 1.48, 0);
      const glassR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.48, D - 0.14), this.matBoothGlass);
      glassR.position.set(W / 2 - 0.04, 1.48, 0);
      booth.add(lowBack, lowL, lowR, glassBack, glassL, glassR);

      // Aparat telefoniczny na tylnej ściance + półka
      const phoneBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.18), this.matMetal);
      phoneBox.position.set(0, 1.44, -D / 2 + 0.16);
      const handset = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.06), this.matCarTire);
      handset.position.set(-0.18, 1.45, -D / 2 + 0.18);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.26), this.matPhoneBlue);
      shelf.position.set(0, 1.05, -D / 2 + 0.20);
      booth.add(phoneBox, handset, shelf);

      // Daszek + napis TELEFON + świecąca świetlówka wewnątrz pod Bloom
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.26, D + 0.16), this.matPhoneBlue);
      roof.position.set(0, H + 0.12, 0);
      roof.castShadow = true;
      const signTex = this.tex.getStencilSignTexture('TELEFON', '#144480', '#ffffff', '#63c5ff');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signF = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.20, 0.04), signMat);
      signF.position.set(0, H + 0.12, D / 2 + 0.09);
      const signB = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.20, 0.04), signMat);
      signB.position.set(0, H + 0.12, -D / 2 - 0.09);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.14), this.matFluorescent);
      tube.position.set(0, H - 0.04, 0);
      booth.add(roof, signF, signB, tube);

      this.group.add(booth);
      this.colliders.push({
        minX: x - 0.64, maxX: x + 0.64,
        minY: 0, maxY: H + 0.26,
        minZ: z - 0.64, maxZ: z + 0.64,
        isRamp: false
      });
    }

    _addAdvertisingPillar(x, z) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.90, 0.34, 16), this.matConcrete);
      plinth.position.y = 0.17;
      plinth.castShadow = true; plinth.receiveShadow = true;

      const posterMat = new THREE.MeshStandardMaterial({
        map: this._createPosterPillarTexture(), roughness: 0.72, metalness: 0.05
      });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.72, 18), posterMat);
      drum.position.y = 0.34 + 1.36;
      drum.castShadow = true; drum.receiveShadow = true;

      const capMat = new THREE.MeshStandardMaterial({ color: 0x354d3f, roughness: 0.58, metalness: 0.52 });
      const capRim = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.12, 16), capMat);
      capRim.position.y = 3.10;
      const capCone = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.52, 16), capMat);
      capCone.position.y = 3.42;
      capCone.castShadow = true;

      grp.add(plinth, drum, capRim, capCone);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.78, maxX: x + 0.78,
        minY: 0, maxY: 3.5,
        minZ: z - 0.78, maxZ: z + 0.78,
        isRamp: false
      });
    }

    _addBench(x, z, rotY = 0) {
      const b = new THREE.Group();
      b.position.set(x, 0, z);
      b.rotation.y = rotY;

      const legGeo = new THREE.BoxGeometry(0.14, 0.44, 0.56);
      for (const lx of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(legGeo, this.matConcrete);
        leg.position.set(lx, 0.22, 0);
        leg.castShadow = true;
        b.add(leg);
      }
      const slatGeo = new THREE.BoxGeometry(2.3, 0.055, 0.14);
      for (const sz of [-0.14, 0.04, 0.22]) {
        const slat = new THREE.Mesh(slatGeo, this.matPallet);
        slat.position.set(0, 0.47, sz);
        slat.castShadow = true; slat.receiveShadow = true;
        b.add(slat);
      }
      // Oparcie
      const postGeo = new THREE.BoxGeometry(0.06, 0.46, 0.06);
      for (const lx of [-0.95, 0.95]) {
        const bp = new THREE.Mesh(postGeo, this.matRustRail);
        bp.position.set(lx, 0.68, -0.24);
        bp.rotation.x = -0.18;
        b.add(bp);
      }
      for (const by of [0.68, 0.86]) {
        const bSlat = new THREE.Mesh(slatGeo, this.matPallet);
        bSlat.position.set(0, by, -0.26 - (by - 0.68) * 0.2);
        bSlat.rotation.x = Math.PI / 2 - 0.18;
        b.add(bSlat);
      }

      this.group.add(b);
      const ca = Math.abs(Math.cos(rotY)), sa = Math.abs(Math.sin(rotY));
      const hx = (ca * 2.3 + sa * 0.65) * 0.48;
      const hz = (sa * 2.3 + ca * 0.65) * 0.48;
      this.colliders.push({
        minX: x - hx, maxX: x + hx,
        minY: 0, maxY: 0.55,
        minZ: z - hz, maxZ: z + hz,
        isRamp: false
      });
    }

    _addPlanter(x, z) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.62, 0.56, 8), this.matConcrete);
      pot.position.y = 0.28;
      pot.castShadow = true; pot.receiveShadow = true;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 8), this.matPallet);
      soil.position.y = 0.54;

      // Rachityczny osiedlowy krzak
      const bushGeo = new THREE.DodecahedronGeometry(0.38, 0);
      const b1 = new THREE.Mesh(bushGeo, this.matFoliagePoplar);
      b1.position.set(0.0, 0.82, 0.0); b1.scale.set(1.2, 0.85, 1.1);
      const b2 = new THREE.Mesh(bushGeo, this.matFoliageBirch);
      b2.position.set(0.24, 0.72, 0.16); b2.scale.set(0.7, 0.65, 0.7);
      grp.add(pot, soil, b1, b2);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.72, maxX: x + 0.72,
        minY: 0, maxY: 0.60,
        minZ: z - 0.72, maxZ: z + 0.72,
        isRamp: false
      });
    }

    _addTree(x, z, kind = 'birch', height = 9.5, seed = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = seed;

      const isBirch = kind === 'birch';
      const barkMat = isBirch ? this.matBirchBark : this.matPoplarBark;
      const leafMat = isBirch ? this.matFoliageBirch : this.matFoliagePoplar;

      // Jeden prosty, ciągły pień dokładnie na osi (0, y, 0) — zero przesunięcia korony
      const trunkH = height * (isBirch ? 0.86 : 0.90);

      // Poszerzona nasada korzeniowa przy ziemi
      const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.40, 0.55, 8), barkMat);
      flare.position.y = 0.275;
      flare.receiveShadow = true;
      grp.add(flare);

      // Główny pień zwężający się ku czubkowi
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.27, trunkH, 10), barkMat);
      trunk.position.y = trunkH / 2;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      grp.add(trunk);

      // Konary rozchodzące się symetrycznie ze środka pnia (osobny pivot Y + przechył Z)
      const branchGeo = new THREE.CylinderGeometry(0.025, 0.065, 1.55, 6);
      branchGeo.translate(0, 0.775, 0);
      const branchHeights = isBirch ? [0.58, 0.68, 0.78] : [0.46, 0.60, 0.74];
      for (let tier = 0; tier < branchHeights.length; tier++) {
        const by = trunkH * branchHeights[tier];
        for (let b = 0; b < 3; b++) {
          const bPivot = new THREE.Group();
          bPivot.position.set(0, by, 0);
          bPivot.rotation.y = tier * 1.05 + b * ((Math.PI * 2) / 3);

          const branch = new THREE.Mesh(branchGeo, barkMat);
          branch.rotation.z = isBirch ? 0.62 : 0.42;
          branch.scale.setScalar(1.0 - tier * 0.16);
          bPivot.add(branch);
          grp.add(bPivot);
        }
      }

      // Korona z gładszych brył IcosahedronGeometry(1, 1) ułożonych idealnie symetrycznie wokół osi (0, y, 0)
      const crownGeo = new THREE.IcosahedronGeometry(1.0, 1);
      const puffs = isBirch
        ? [
            [ 0.00, trunkH * 0.96,  0.00, 1.38, 1.48, 1.38],
            [ 0.00, trunkH * 1.08,  0.00, 0.96, 1.08, 0.96],
            [ 0.95, trunkH * 0.80,  0.00, 1.05, 1.06, 1.05],
            [-0.95, trunkH * 0.82,  0.00, 1.05, 1.06, 1.05],
            [ 0.00, trunkH * 0.78,  0.95, 1.05, 1.06, 1.05],
            [ 0.00, trunkH * 0.84, -0.95, 1.05, 1.06, 1.05],
            [ 0.62, trunkH * 0.94,  0.62, 0.86, 0.96, 0.86],
            [-0.62, trunkH * 0.92, -0.62, 0.86, 0.96, 0.86]
          ]
        : [
            [ 0.00, trunkH * 0.56,  0.00, 1.25, 1.55, 1.25],
            [ 0.00, trunkH * 0.74,  0.00, 1.30, 1.65, 1.30],
            [ 0.00, trunkH * 0.90,  0.00, 1.05, 1.50, 1.05],
            [ 0.00, trunkH * 1.04,  0.00, 0.74, 1.25, 0.74],
            [ 0.58, trunkH * 0.65,  0.42, 0.86, 1.25, 0.86],
            [-0.58, trunkH * 0.67, -0.42, 0.86, 1.25, 0.86],
            [-0.42, trunkH * 0.80,  0.58, 0.80, 1.15, 0.80],
            [ 0.42, trunkH * 0.82, -0.58, 0.80, 1.15, 0.80]
          ];

      for (const [ox, oy, oz, sx, sy, sz] of puffs) {
        const puff = new THREE.Mesh(crownGeo, leafMat);
        puff.position.set(ox, oy, oz);
        puff.scale.set(sx, sy, sz);
        puff.rotation.set(ox * 0.7, oy * 0.4, oz * 0.7);
        puff.castShadow = true;
        puff.receiveShadow = true;
        grp.add(puff);
      }

      this.group.add(grp);
      this.colliders.push({
        minX: x - 0.34, maxX: x + 0.34,
        minY: 0, maxY: height * 0.8,
        minZ: z - 0.34, maxZ: z + 0.34,
        isRamp: false
      });
    }

    // =========================================================
    // NAROŻNIK NW: ROZBUDOWANY PLAC BUDOWY (2-PIĘTROWY SZKIELET BEZ DACHU,
    // PRZEJŚCIOWE RURY BETONOWE, PREFABRYKATY I KOPIEC ŻWIRU)
    // =========================================================
    _buildCornerNW_ConstructionYard() {
      // 1. Niska zabudowa w stanie surowym (X: -73..-61, Z: -73..-61):
      //    - 1. piętro (parter, Y: 0.0..3.6): pełne 4 ściany z drzwiami i wyciętymi oknami + strop Y=3.6..4.0
      //    - Rampa wewnętrzna prowadząca z parteru (Y=0) na 2. piętro (Y=4.0)
      //    - 2. piętro (Y: 4.0..7.2): częściowo wymurowane ściany z otworami okiennymi, BEZ DACHU, z wystającymi prętami zbrojeniowymi
      this._buildUnfinishedBuilding(-67.0, -67.0);

      // 2. Duże żelbetowe rury betonowe (średnica wew. ~2.3 m -> MOŻNA PRZEZ NIE PRZEJŚĆ!) rozmieszczone dookoła szkieletu
      this._addPassableConcretePipe(-57.2, -66.5, 4.0, 'z'); // Wschód od budynku (przejście N-S)
      this._addPassableConcretePipe(-66.5, -57.2, 4.0, 'x'); // Południe od budynku (przejście W-E)
      this._addPassableConcretePipe(-66.5, -75.8, 3.8, 'x'); // Północ od budynku (przejście W-E)
      this._addPassableConcretePipe(-75.8, -66.5, 3.8, 'z'); // Zachód od budynku (przejście N-S)

      // Dwa pionowe kręgi kanalizacyjne obok jako niska osłona
      const ringPts = [
        new THREE.Vector2(0.82, -0.58),
        new THREE.Vector2(1.02, -0.58),
        new THREE.Vector2(1.02,  0.58),
        new THREE.Vector2(0.82,  0.58),
        new THREE.Vector2(0.82, -0.58)
      ];
      const ringGeo = new THREE.LatheGeometry(ringPts, 18);
      for (const [rx, rz] of [[-58.5, -73.0], [-74.5, -59.0]]) {
        const m = new THREE.Mesh(ringGeo, this.matConcrete);
        m.position.set(rx, 0.58, rz);
        m.castShadow = true; m.receiveShadow = true;
        this.group.add(m);
        this.colliders.push({ minX: rx - 1.02, maxX: rx + 1.02, minY: 0, maxY: 1.16, minZ: rz - 1.02, maxZ: rz + 1.02, isRamp: false });
      }

      // 3. Betonowe prefabrykaty wielkiej płyty w okolicy budowy (2 stojaki + leżący stos płyt)
      this._addPrefabRack(-68.2, -50.0, 0.08);
      this._addPrefabRack(-51.8, -71.2, Math.PI / 2 - 0.08);
      // Stos leżących płasko prefabrykatów na przekładkach przy baraku
      this._addBox(-56.2, 0.35, -75.6, 4.2, 0.70, 2.2, this.matPrefab, 3.5);

      // 4. Niewielki kopiec żwiru z kamykami (X = -55.5, Z = -57.5, wys. ~1.5 m, można po nim biegać!)
      this._addGravelMound(-55.5, -57.5, 3.1, 1.55);

      // 5. Zardzewiały barak / kontener budowlany (X = -73.0, Z = -53.8) + palety z cegłami
      this._addBox(-73.0, 1.35, -53.8, 5.8, 2.7, 2.5, this.matRustSteel, 3.0);
      this._addVisualBox(-73.0, 2.74, -53.8, 6.0, 0.12, 2.7, this.matCorrugated, 3.0);
      this._addVisualBox(-70.06, 1.15, -53.8, 0.08, 2.1, 1.0, this.matMetal, 2.0);
      this._addVisualBox(-73.0, 1.65, -52.52, 1.5, 0.85, 0.08, this.matDarkWindow, 2.0);
      const budowaMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('BUDOWA', '#522c1b', '#f2d06b', '#f2d06b')
      });
      this._addVisualBox(-73.0, 2.25, -52.50, 2.2, 0.56, 0.06, budowaMat, 0);

      this._addBrickPallet(-56.5, -73.2, 0.18);
      this._addBrickPallet(-75.2, -74.5, -0.25);
    }

    _buildUnfinishedBuilding(cx, cz) {
      // Budynek 12x12 m: X in [cx-6..cx+6], Z in [cz-6..cz+6]
      const x0 = cx - 6.0, x1 = cx + 6.0;
      const z0 = cz - 6.0, z1 = cz + 6.0;
      const t = 0.55;

      // Pomocnik budujący ścianę z wyciętym oknem (lub drzwiami, jeśli sillH === 0)
      const addWallWithOpeningX = (wx0, wx1, wz, y0, y1, openX0, openX1, sillH, headH, mat) => {
        const lenL = openX0 - wx0;
        const lenR = wx1 - openX1;
        const openW = openX1 - openX0;
        const h = y1 - y0;
        if (lenL > 0.05) this._addBox(wx0 + lenL / 2, y0 + h / 2, wz, lenL, h, t, mat, 4.0);
        if (lenR > 0.05) this._addBox(openX1 + lenR / 2, y0 + h / 2, wz, lenR, h, t, mat, 4.0);
        if (sillH > 0.05) this._addBox((openX0 + openX1) / 2, y0 + sillH / 2, wz, openW, sillH, t, mat, 3.5);
        if (headH > 0.05) this._addBox((openX0 + openX1) / 2, y1 - headH / 2, wz, openW, headH, t, mat, 3.5);
      };
      const addWallWithOpeningZ = (wx, wz0, wz1, y0, y1, openZ0, openZ1, sillH, headH, mat) => {
        const lenL = openZ0 - wz0;
        const lenR = wz1 - openZ1;
        const openW = openZ1 - openZ0;
        const h = y1 - y0;
        if (lenL > 0.05) this._addBox(wx, y0 + h / 2, wz0 + lenL / 2, t, h, lenL, mat, 4.0);
        if (lenR > 0.05) this._addBox(wx, y0 + h / 2, openZ1 + lenR / 2, t, h, lenR, mat, 4.0);
        if (sillH > 0.05) this._addBox(wx, y0 + sillH / 2, (openZ0 + openZ1) / 2, t, sillH, openW, mat, 3.5);
        if (headH > 0.05) this._addBox(wx, y1 - headH / 2, (openZ0 + openZ1) / 2, t, headH, openW, mat, 3.5);
      };

      // --- 1. PIĘTRO (PARTER, Y = 0.0 .. 3.6 m) ---
      // Ściana Południowa (+Z, front): szerokie wejście (cx-1.6..cx+1.6) + okno po prawej
      addWallWithOpeningX(x0, cx + 2.2, z1 - t / 2, 0.0, 3.6, cx - 1.5, cx + 1.5, 0.0, 0.75, this.matPrefab);
      addWallWithOpeningX(cx + 2.2, x1, z1 - t / 2, 0.0, 3.6, cx + 3.0, cx + 5.0, 1.10, 0.90, this.matPrefab);

      // Ściana Wschodnia (+X): szerokie wejście (cz-1.5..cz+1.5) + okno od północy
      addWallWithOpeningZ(x1 - t / 2, cz - 2.2, z1, 0.0, 3.6, cz - 1.5, cz + 1.5, 0.0, 0.75, this.matPrefab);
      addWallWithOpeningZ(x1 - t / 2, z0, cz - 2.2, 0.0, 3.6, cz - 5.0, cz - 3.0, 1.10, 0.90, this.matPrefab);

      // Ściana Północna (-Z): 2 wycięte otwory okienne (można przez nie strzelać!)
      addWallWithOpeningX(x0, cx, z0 + t / 2, 0.0, 3.6, cx - 4.6, cx - 2.0, 1.10, 0.90, this.matConcrete);
      addWallWithOpeningX(cx, x1, z0 + t / 2, 0.0, 3.6, cx + 1.6, cx + 4.4, 1.10, 0.90, this.matConcrete);

      // Ściana Zachodnia (-X): 2 wycięte otwory okienne
      addWallWithOpeningZ(x0 + t / 2, z0, cz, 0.0, 3.6, cz - 4.5, cz - 1.8, 1.10, 0.90, this.matConcrete);
      addWallWithOpeningZ(x0 + t / 2, cz, z1, 0.0, 3.6, cz + 1.6, cz + 4.4, 1.10, 0.90, this.matConcrete);

      // Strop między 1. a 2. piętrem (Y = 3.6 .. 4.0) z otworem schodowym wzdłuż zachodniej ściany (x0+0.6..x0+3.6, cz-4.2..cz+3.2)
      this._addBox(cx + 1.5, 3.8, cz, 9.0, 0.40, 12.0, this.matConcrete, 4.0);
      this._addBox(x0 + 1.5, 3.8, z0 + 1.1, 3.0, 0.40, 2.2, this.matConcrete, 4.0);
      this._addBox(x0 + 1.5, 3.8, z1 - 1.4, 3.0, 0.40, 2.8, this.matConcrete, 4.0);

      // Betonowa rampa wewnątrz budynku (prowadzi z parteru Y=0.0 przy cz+3.2 na 2. piętro Y=4.0 przy cz-3.8)
      this._addRampZ(x0 + 2.0, 0.0, 4.0, cz - 0.3, 2.6, 7.2, -1, this.matConcrete, true);

      // --- 2. PIĘTRO (Y = 4.0 .. 7.2 m) — CZĘŚCIOWO ZABUDOWANE ŚCIANAMI Z OKNAMI, BEZ DACHU! ---
      // Ściana Północna (-Z): prawie skończona, z 2 otworami okiennymi (jedno jeszcze bez nadproża!)
      addWallWithOpeningX(x0, cx, z0 + t / 2, 4.0, 7.2, cx - 4.6, cx - 2.0, 1.05, 0.75, this.matConcrete);
      addWallWithOpeningX(cx, x1 - 1.4, z0 + t / 2, 4.0, 6.4, cx + 1.4, cx + 3.8, 1.05, 0.0, this.matBrick);

      // Ściana Zachodnia (-X): połowa ściany z otworem okiennym + niski parapet na reszcie
      addWallWithOpeningZ(x0 + t / 2, z0, cz + 0.8, 4.0, 7.2, cz - 4.2, cz - 1.4, 1.05, 0.70, this.matConcrete);
      this._addBox(x0 + t / 2, 4.55, cz + 3.4, t, 1.10, 5.2, this.matBrick, 3.5);

      // Ściana Południowa (+Z): tylko fragment narożny z jednym wyciętym oknem (reszta otwarta — świetny widok na plac!)
      addWallWithOpeningX(cx + 0.6, x1, z1 - t / 2, 4.0, 6.8, cx + 2.2, cx + 4.4, 1.05, 0.0, this.matPrefab);
      this._addBox(x0 + 2.4, 4.50, z1 - t / 2, 4.8, 1.00, t, this.matConcrete, 3.5);

      // Ściana Wschodnia (+X): tylko narożny filar + niski murek z cegieł (otwarte piętro bez dachu!)
      this._addBox(x1 - t / 2, 4.52, cz + 2.6, t, 1.04, 6.4, this.matBrick, 3.5);
      this._addBox(x1 - t / 2, 5.60, cz - 4.8, t, 3.20, 2.2, this.matConcrete, 3.5);

      // Pręty zbrojeniowe wystające pionowo z niedokończonych murów 2. piętra
      const rebarGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.15, 5);
      const rebarSpots = [
        [x0 + 0.3, 7.55, z0 + 0.3], [cx, 7.55, z0 + 0.3], [cx + 4.3, 6.75, z0 + 0.3],
        [x0 + 0.3, 7.55, cz + 0.5], [x1 - 0.3, 7.15, z1 - 0.3], [x1 - 0.3, 7.55, cz - 4.8]
      ];
      for (const [rx, ry, rz] of rebarSpots) {
        for (const off of [-0.14, 0.14]) {
          const rod = new THREE.Mesh(rebarGeo, this.matRustSteel);
          rod.position.set(rx + off, ry, rz);
          this.group.add(rod);
        }
      }

      // Świeża paleta z cegłami i rusztowanie kozłowe na 2. piętrze
      this._addBox(cx + 3.2, 4.45, cz - 3.0, 1.4, 0.90, 1.1, this.matBrick, 2.0);
    }

    // Duża żelbetowa rura, przez którą gracz (1.75 m) może swobodnie przejść środkiem!
    _addPassableConcretePipe(x, z, length = 4.0, axis = 'z') {
      const outerR = 1.42;
      const innerR = 1.18; // Średnica wewnętrzna 2.36 m -> swobodne przejście!
      const pts = [
        new THREE.Vector2(innerR, -length / 2),
        new THREE.Vector2(outerR, -length / 2),
        new THREE.Vector2(outerR,  length / 2),
        new THREE.Vector2(innerR,  length / 2),
        new THREE.Vector2(innerR, -length / 2)
      ];
      const geo = new THREE.LatheGeometry(pts, 20);
      if (axis === 'z') geo.rotateX(Math.PI / 2);
      else geo.rotateZ(Math.PI / 2);

      // Opuszczamy minimalnie w ziemię (-0.12 m), żeby rura wyglądała jak ciężko osiadła w błocie
      const cy = outerR - 0.14;
      const mesh = new THREE.Mesh(geo, this.matConcrete);
      mesh.position.set(x, cy, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);

      // Kolider dzielony na 2 boczne ścianki + górny łuk — środek (~2.0 m szer. x 2.15 m wys.) całkowicie otwarty!
      const wallT = 0.32;
      const halfL = length / 2;
      const topMinY = cy + innerR - 0.15;
      const topMaxY = cy + outerR;

      if (axis === 'z') {
        this.colliders.push({ minX: x - outerR, maxX: x - outerR + wallT, minY: 0, maxY: topMaxY, minZ: z - halfL, maxZ: z + halfL, isRamp: false });
        this.colliders.push({ minX: x + outerR - wallT, maxX: x + outerR, minY: 0, maxY: topMaxY, minZ: z - halfL, maxZ: z + halfL, isRamp: false });
        this.colliders.push({ minX: x - outerR, maxX: x + outerR, minY: topMinY, maxY: topMaxY, minZ: z - halfL, maxZ: z + halfL, isRamp: false });
      } else {
        this.colliders.push({ minX: x - halfL, maxX: x + halfL, minY: 0, maxY: topMaxY, minZ: z - outerR, maxZ: z - outerR + wallT, isRamp: false });
        this.colliders.push({ minX: x - halfL, maxX: x + halfL, minY: 0, maxY: topMaxY, minZ: z + outerR - wallT, maxZ: z + outerR, isRamp: false });
        this.colliders.push({ minX: x - halfL, maxX: x + halfL, minY: topMinY, maxY: topMaxY, minZ: z - outerR, maxZ: z + outerR, isRamp: false });
      }
    }

    // Niewielki kopiec żwiru (warstwowy stożek + niskie schodkowe kolidery pozwalające wbiec na górę)
    _addGravelMound(x, z, radius = 3.1, height = 1.55) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);

      const mainCone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 14), this.matGravel);
      mainCone.position.y = height / 2;
      mainCone.scale.set(1.08, 1.0, 0.94);
      mainCone.castShadow = true; mainCone.receiveShadow = true;

      const lobe1 = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.65, height * 0.72, 11), this.matGravel);
      lobe1.position.set(radius * 0.42, (height * 0.72) / 2, -radius * 0.25);
      lobe1.receiveShadow = true;

      const lobe2 = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.58, height * 0.62, 11), this.matGravel);
      lobe2.position.set(-radius * 0.38, (height * 0.62) / 2, radius * 0.30);
      lobe2.receiveShadow = true;

      grp.add(mainCone, lobe1, lobe2);
      this.group.add(grp);

      // 3 niskie tarasy kolizyjne (co ~0.45 m) — gracz płynnie wbiega na sam szczyt kopca żwiru!
      this.colliders.push({ minX: x - radius * 0.80, maxX: x + radius * 0.80, minY: 0, maxY: 0.45, minZ: z - radius * 0.80, maxZ: z + radius * 0.80, isRamp: false });
      this.colliders.push({ minX: x - radius * 0.52, maxX: x + radius * 0.52, minY: 0, maxY: 0.90, minZ: z - radius * 0.52, maxZ: z + radius * 0.52, isRamp: false });
      this.colliders.push({ minX: x - radius * 0.26, maxX: x + radius * 0.26, minY: 0, maxY: 1.32, minZ: z - radius * 0.26, maxZ: z + radius * 0.26, isRamp: false });
    }

    _addPrefabRack(x, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      for (const rx of [-2.2, 0, 2.2]) {
        const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.16), this.matRustSteel);
        bar1.position.set(rx, 1.42, -0.42); bar1.rotation.x = 0.28;
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.16), this.matRustSteel);
        bar2.position.set(rx, 1.42, 0.42); bar2.rotation.x = -0.28;
        grp.add(bar1, bar2);
      }

      for (const side of [-1, 1]) {
        const slabGeo = new THREE.BoxGeometry(5.8, 2.85, 0.28);
        this._applyBoxUV(slabGeo, 5.8, 2.85, 0.28, this.matPrefab, 3.8);
        const slab = new THREE.Mesh(slabGeo, this.matPrefab);
        slab.position.set(0, 1.44, side * 0.64);
        slab.rotation.x = -side * 0.22;
        slab.castShadow = true; slab.receiveShadow = true;
        grp.add(slab);

        for (const hx of [-2.0, 2.0]) {
          const loop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 10), this.matRustSteel);
          loop.position.set(hx, 2.88, side * 0.34);
          grp.add(loop);
        }
      }

      this.group.add(grp);
      const ca = Math.abs(Math.cos(rotY)), sa = Math.abs(Math.sin(rotY));
      const hx = (ca * 6.0 + sa * 2.1) * 0.48;
      const hz = (sa * 6.0 + ca * 2.1) * 0.48;
      this.colliders.push({
        minX: x - hx, maxX: x + hx, minY: 0, maxY: 2.85, minZ: z - hz, maxZ: z + hz, isRamp: false
      });
    }

    _addBrickPallet(x, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 1.3), this.matPallet);
      pallet.position.y = 0.09;
      const stack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.92, 1.12), this.matBrick);
      stack.position.y = 0.18 + 0.46;
      stack.castShadow = true; stack.receiveShadow = true;
      const topRow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.72), this.matBrick);
      topRow.position.set(-0.18, 1.22, 0.10);
      grp.add(pallet, stack, topRow);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.85, maxX: x + 0.85, minY: 0, maxY: 1.25, minZ: z - 0.85, maxZ: z + 0.85, isRamp: false
      });
    }

    // =========================================================
    // NAROŻNIK NE: ROZBUDOWANE BOISKO „KLATKA”, STÓŁ PING-PONGOWY,
    // TRYBUNA BETONOWA, DRĄŻKI GIMNASTYCZNE I PORZUCONY ŻUK
    // =========================================================
    _buildCornerNE_BasketballCourt() {
      // 1. Płyta boiska z wyblakłymi białymi liniami (X: 48..72, Z: -72..-48)
      const courtMat = new THREE.MeshStandardMaterial({
        map: this._createBasketballCourtTexture(), roughness: 0.90, metalness: 0.05
      });
      const courtGeo = new THREE.PlaneGeometry(24, 24);
      courtGeo.rotateX(-Math.PI / 2);
      const court = new THREE.Mesh(courtGeo, courtMat);
      court.position.set(60.0, 0.022, -60.0);
      court.receiveShadow = true;
      this.group.add(court);

      // 2. Kosz główny przy wschodniej linii (X = 70.2, Z = -60.0)
      const hoop = new THREE.Group();
      hoop.position.set(70.2, 0, -60.0);
      hoop.rotation.z = 0.06;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.85, 8), this.matRustSteel);
      pole.position.y = 1.925; pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), this.matRustSteel);
      arm.position.set(-0.45, 3.55, 0);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.15, 1.75), this.matRocketCream);
      board.position.set(-0.92, 3.58, 0); board.castShadow = true;
      const sqFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.62), this.matRocketRed);
      sqFrame.position.set(-0.92, 3.42, 0);
      const sqInner = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.36, 0.50), this.matRocketCream);
      sqInner.position.set(-0.92, 3.42, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 16), this.matRocketRed);
      rim.rotation.x = Math.PI / 2; rim.position.set(-1.22, 3.16, 0);

      hoop.add(pole, arm, board, sqFrame, sqInner, rim);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 4), this.matSwingChain);
        strand.position.set(-1.22 + Math.cos(a) * 0.21, 2.98, Math.sin(a) * 0.21);
        strand.rotation.z = (i % 2 === 0 ? 0.12 : -0.15);
        hoop.add(strand);
      }
      this.group.add(hoop);
      this.colliders.push({ minX: 69.9, maxX: 70.5, minY: 0, maxY: 3.8, minZ: -60.3, maxZ: -59.7, isRamp: false });

      // Zniszczona pomarańczowa piłka do kosza leżąca na boisku
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xc45a20, roughness: 0.78 })
      );
      ball.position.set(63.4, 0.16, -57.2);
      this.group.add(ball);

      // 3. Pogięty piłkochwyt (Północ Z=-72 i Wschód X=72)
      const fenceMat = new THREE.MeshStandardMaterial({
        map: this._createFenceMeshTexture(), transparent: true, alphaTest: 0.15,
        side: THREE.DoubleSide, roughness: 0.65, metalness: 0.55
      });
      const fenceN = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.8), fenceMat);
      fenceN.position.set(60.0, 2.0, -72.0);
      const fenceE = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.8), fenceMat);
      fenceE.rotation.y = Math.PI / 2; fenceE.position.set(72.0, 2.0, -60.0);
      this.group.add(fenceN, fenceE);

      const fPostGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.1, 6);
      for (let t = 0; t <= 24; t += 4) {
        const tilt = (t === 8 || t === 16) ? 0.09 : 0.0;
        const pN = new THREE.Mesh(fPostGeo, this.matRustRail);
        pN.position.set(48 + t, 2.05, -72.0); pN.rotation.x = tilt;
        this.group.add(pN);
        if (t > 0) {
          const pE = new THREE.Mesh(fPostGeo, this.matRustRail);
          pE.position.set(72.0, 2.05, -72 + t); pE.rotation.z = -tilt;
          this.group.add(pE);
        }
      }
      const railN = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.08, 0.08), this.matRustRail);
      railN.position.set(60.0, 4.02, -72.0);
      const railE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 24.2), this.matRustRail);
      railE.position.set(72.0, 4.02, -60.0);
      this.group.add(railN, railE);
      this.colliders.push({ minX: 48, maxX: 72.2, minY: 0, maxY: 4.1, minZ: -72.2, maxZ: -71.8, isRamp: false, noShotBlock: true });
      this.colliders.push({ minX: 71.8, maxX: 72.2, minY: 0, maxY: 4.1, minZ: -72, maxZ: -48, isRamp: false, noShotBlock: true });

      // 4. Ławka przy zachodniej linii + 2-stopniowa betonowa trybunka kibiców (X: 49..57, Z = -45)
      this._addBench(45.0, -60.0, Math.PI / 2 + 0.04);
      this._addBox(53.0, 0.24, -45.6, 8.0, 0.48, 0.95, this.matConcrete, 3.0);
      this._addBox(53.0, 0.50, -44.6, 8.0, 1.00, 0.95, this.matConcrete, 3.0);
      this._addVisualBox(53.0, 0.51, -45.6, 7.8, 0.06, 0.72, this.matPallet, 2.5);
      this._addVisualBox(53.0, 1.03, -44.6, 7.8, 0.06, 0.72, this.matPallet, 2.5);

      // 5. Betonowy stół do ping-ponga PRL (X = 43.5, Z = -52.5)
      this._addConcretePingPongTable(43.5, -52.5, 0.08);

      // 6. Zardzewiałe drążki gimnastyczne / drabinka za północną siatką (X = 55.0, Z = -75.0)
      const barPostGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6);
      for (const [dx, h] of [[-2.4, 2.45], [0.0, 2.45], [2.2, 1.85]]) {
        const p = new THREE.Mesh(barPostGeo, this.matSwingFrame);
        p.scale.y = h / 2.5;
        p.position.set(55.0 + dx, h / 2, -75.0);
        this.group.add(p);
      }
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.4, 6), this.matSwingChain);
      b1.rotation.z = Math.PI / 2; b1.position.set(53.8, 2.38, -75.0);
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.2, 6), this.matSwingChain);
      b2.rotation.z = Math.PI / 2; b2.position.set(56.1, 1.78, -75.0);
      this.group.add(b1, b2);

      // 7. Porzucony stary dostawczak (Żuk/Nysa) zaparkowany za wschodnią siatką (X = 75.4, Z = -56.5)
      this._addOldVan(75.4, -56.5, 0.08, 0x5c757d);
    }

    _addConcretePingPongTable(x, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      // Dwie ciężkie betonowe podstawy
      const legGeo = new THREE.BoxGeometry(0.24, 0.76, 1.20);
      const l1 = new THREE.Mesh(legGeo, this.matConcrete); l1.position.set(-0.95, 0.38, 0);
      const l2 = new THREE.Mesh(legGeo, this.matConcrete); l2.position.set(0.95, 0.38, 0);
      // Blat zielony z białą obwódką i stalową „siatką” po środku
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.10, 1.54), this.matPingPong);
      top.position.y = 0.81; top.castShadow = true; top.receiveShadow = true;
      const lineMid = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.015, 0.04), this.matWhiteLine);
      lineMid.position.y = 0.865;
      const net = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 1.62), this.matMetal);
      net.position.y = 0.94;
      grp.add(l1, l2, top, lineMid, net);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 1.42, maxX: x + 1.42, minY: 0, maxY: 0.90, minZ: z - 0.86, maxZ: z + 0.86, isRamp: false
      });
    }

    _addOldVan(x, z, rotY, colorHex) {
      const van = new THREE.Group();
      van.position.set(x, 0, z);
      van.rotation.y = rotY;

      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.32 });
      const W = 1.92, L = 4.65;
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, 1.68, L), bodyMat);
      body.position.y = 0.36 + 0.84; body.castShadow = true; body.receiveShadow = true;
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(W - 0.24, 0.56, 0.06), this.matCarGlass);
      windshield.position.set(0, 1.56, L / 2 + 0.01);
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.50, 1.35), this.matCarGlass);
      sideWin.position.set(0, 1.56, L / 2 - 0.85);
      const roofRack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.28, 0.12, L - 0.9), this.matRustSteel);
      roofRack.position.y = 2.10;
      van.add(body, windshield, sideWin, roofRack);

      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const w = new THREE.Mesh(wheelGeo, this.matCarTire);
          w.position.set(sx * (W / 2 - 0.05), 0.36, sz * 1.42);
          van.add(w);
        }
      }
      this.group.add(van);

      const ca = Math.abs(Math.cos(rotY)), sa = Math.abs(Math.sin(rotY));
      const hx = (ca * W + sa * L) * 0.48;
      const hz = (sa * W + ca * L) * 0.48;
      this.colliders.push({
        minX: x - hx, maxX: x + hx, minY: 0, maxY: 2.15, minZ: z - hz, maxZ: z + hz, isRamp: false
      });
    }

    // =========================================================
    // NAROŻNIK SW: NAJAZD WARSZTATOWY, WRAK NA CEGŁACH, OTWARTY GARAŻ
    // MECHANIKA I RDZEWIEJĄCA PRZYCZEPKA
    // =========================================================
    _buildCornerSW_RepairRampAndWreck() {
      // 1. Najazd warsztatowy (X: -61..-47, Z = 58, Y = 0..1.25 m)
      this._addRampX(-50.0, 0.0, 1.25, 57.15, 6.0, 0.72, -1, this.matRustSteel, true);
      this._addRampX(-50.0, 0.0, 1.25, 58.85, 6.0, 0.72, -1, this.matRustSteel, true);
      this.colliders.push({
        minX: -53.0, maxX: -47.0, minY: 0.0, maxY: 1.25,
        minZ: 56.75, maxZ: 59.25, isRamp: true, openUnderneath: true, rampAxis: 'x', rampDir: -1, noShotBlock: true
      });

      this._addBox(-57.0, 1.18, 57.15, 8.0, 0.14, 0.74, this.matRustSteel, 3.0);
      this._addBox(-57.0, 1.18, 58.85, 8.0, 0.14, 0.74, this.matRustSteel, 3.0);
      // Środkowa kładka serwisowa (żeby można było stać na środku najazdu po pancerz!)
      this._addBox(-57.0, 1.16, 58.0, 7.6, 0.10, 1.0, this.matMetal, 2.5);
      for (const px of [-53.2, -57.0, -60.6]) {
        this._addBox(px, 0.56, 57.15, 0.45, 1.12, 0.55, this.matConcrete, 2.5);
        this._addBox(px, 0.56, 58.85, 0.45, 1.12, 0.55, this.matConcrete, 2.5);
      }
      this._addVisualBox(-60.9, 1.40, 57.15, 0.18, 0.30, 0.76, this.matRocketRed, 2.0);
      this._addVisualBox(-60.9, 1.40, 58.85, 0.18, 0.30, 0.76, this.matRocketRed, 2.0);

      // 2. Rozebrany wrak auta na stosach cegieł bez kół (X = -66, Z = 68)
      const wx = -66.0, wz = 68.0, wRot = 0.52;
      const wreck = new THREE.Group();
      wreck.position.set(wx, 0, wz);
      wreck.rotation.y = wRot;

      const W = 1.66, L = 4.15, bodyH = 0.60, cabL = 1.90, cabH = 0.54;
      const wreckMat = new THREE.MeshStandardMaterial({ color: 0x6b7c74, roughness: 0.78, metalness: 0.28 });

      const brickPileGeo = new THREE.BoxGeometry(0.32, 0.34, 0.36);
      for (const sx of [-0.66, 0.66]) {
        for (const sz of [-1.25, 1.25]) {
          const pile = new THREE.Mesh(brickPileGeo, this.matBrick);
          pile.position.set(sx, 0.17, sz); pile.castShadow = true;
          wreck.add(pile);
        }
      }

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, L), wreckMat);
      chassis.position.set(0, 0.34 + bodyH / 2, 0); chassis.castShadow = true; chassis.receiveShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, cabH, cabL), wreckMat);
      cabin.position.set(0, 0.34 + bodyH + cabH / 2 - 0.02, -0.22); cabin.castShadow = true;
      const darkCav = new THREE.Mesh(new THREE.BoxGeometry(W - 0.10, cabH * 0.66, cabL - 0.22), this.matCarTire);
      darkCav.position.set(0, 0.34 + bodyH + cabH * 0.5, -0.22);
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.72), this.matRustSteel);
      engine.position.set(0, 0.34 + bodyH + 0.08, 1.38);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 0.07, 1.18), wreckMat);
      hood.position.set(0, 0.34 + bodyH + 0.44, 1.12); hood.rotation.x = -0.82; hood.castShadow = true;
      wreck.add(chassis, cabin, darkCav, engine, hood);
      this.group.add(wreck);

      this.colliders.push({ minX: wx - 2.0, maxX: wx + 2.0, minY: 0, maxY: 1.55, minZ: wz - 2.0, maxZ: wz + 2.0, isRamp: false });

      // 3. Otwarty blaszany warsztat osiedlowy z biurkiem narzędziowym i świetlówką (X: -77..-72, Z: 60.5..67.5)
      this._addBox(-76.9, 1.45, 64.0, 0.4, 2.9, 7.0, this.matCorrugated, 3.0);
      this._addBox(-74.5, 1.45, 60.6, 5.0, 2.9, 0.4, this.matCorrugated, 3.0);
      this._addBox(-74.5, 1.45, 67.4, 5.0, 2.9, 0.4, this.matCorrugated, 3.0);
      this._addBox(-74.5, 2.86, 64.0, 5.4, 0.24, 7.2, this.matCorrugated, 3.0);
      // Stół warsztatowy wewnątrz + zimna świetlówka pod dachem
      this._addBox(-75.9, 0.48, 64.0, 1.1, 0.96, 4.2, this.matPallet, 2.0);
      this._addVisualBox(-74.2, 2.68, 64.0, 0.20, 0.08, 2.2, this.matFluorescent, 2.0);
      const warsztatMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WARSZTAT', '#21272e', '#ffbe33', '#ffbe33')
      });
      this._addVisualBox(-71.82, 2.88, 64.0, 0.12, 0.62, 2.6, warsztatMat, 0);

      // 4. Stara przyczepka towarowa (Niewiadów) z drewnianą paką (X = -50.5, Z = 71.0)
      const tr = new THREE.Group();
      tr.position.set(-50.5, 0, 71.0);
      tr.rotation.y = -0.32;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.62, 2.45), this.matPallet);
      bed.position.y = 0.62; bed.castShadow = true; bed.receiveShadow = true;
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 1.35), this.matRustSteel);
      tongue.position.set(0, 0.36, 1.75);
      const twGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10);
      twGeo.rotateZ(Math.PI / 2);
      const twL = new THREE.Mesh(twGeo, this.matCarTire); twL.position.set(-0.82, 0.28, -0.1);
      const twR = new THREE.Mesh(twGeo, this.matCarTire); twR.position.set(0.82, 0.28, -0.1);
      tr.add(bed, tongue, twL, twR);
      this.group.add(tr);
      this.colliders.push({ minX: -51.8, maxX: -49.2, minY: 0, maxY: 0.95, minZ: 69.5, maxZ: 72.5, isRamp: false });

      // 5. Sterty starych opon i beczki po oleju
      const tireGeo = new THREE.TorusGeometry(0.32, 0.11, 8, 14);
      tireGeo.rotateX(Math.PI / 2);
      const tireStacks = [
        [-58.0, 69.8, 3], [-56.8, 70.4, 2], [-59.0, 70.9, 1],
        [-70.2, 55.8, 3], [-69.1, 56.5, 2]
      ];
      for (const [tx, tz, count] of tireStacks) {
        for (let k = 0; k < count; k++) {
          const tMesh = new THREE.Mesh(tireGeo, this.matCarTire);
          tMesh.position.set(tx + (k % 2) * 0.04, 0.11 + k * 0.21, tz - (k % 2) * 0.03);
          tMesh.castShadow = true;
          this.group.add(tMesh);
        }
      }

      const oilDrumGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.96, 12);
      for (const [dx, dz, mat] of [[-58.6, 68.8, this.matRustSteel], [-70.8, 54.4, this.matPhoneBlue], [-71.5, 55.2, this.matRustSteel]]) {
        const drum = new THREE.Mesh(oilDrumGeo, mat);
        drum.position.set(dx, 0.48, dz); drum.castShadow = true; drum.receiveShadow = true;
        this.group.add(drum);
      }
      this.colliders.push({ minX: -59.5, maxX: -56.4, minY: 0, maxY: 1.0, minZ: 68.3, maxZ: 71.2, isRamp: false });
      this.colliders.push({ minX: -72.0, maxX: -68.6, minY: 0, maxY: 1.0, minZ: 54.0, maxZ: 57.0, isRamp: false });
    }

    // =========================================================
    // NAROŻNIK SE: ZAPLECZE TECHNICZNE, GRZYBKI SCHRONU, BRAMA RUR C.O.,
    // HYDROFORNIA, ROZDZIELNIA GAZOWA I BĘBNY KABLOWE
    // =========================================================
    _buildCornerSE_ShelterAndPipeArch() {
      // 1. Trzy brutalistyczne „grzybki” wentylacyjne schronu
      for (const [mx, mz] of [[63.0, 50.0], [50.0, 63.0], [70.0, 70.0]]) {
        this._addShelterMushroom(mx, mz);
      }

      // 2. Brama kompensacyjna rur C.O. (X: 58..74, Z = 62, Y = 4.7 m)
      this._addBox(58.0, 0.45, 62.0, 1.8, 0.9, 2.0, this.matConcrete, 3.0);
      this._addBox(74.0, 0.45, 62.0, 1.8, 0.9, 2.0, this.matConcrete, 3.0);

      const vertGeo = new THREE.CylinderGeometry(0.28, 0.28, 4.1, 10);
      const horizGeo = new THREE.CylinderGeometry(0.28, 0.28, 16.4, 10);
      horizGeo.rotateZ(Math.PI / 2);
      const kneeGeo = new THREE.SphereGeometry(0.31, 10, 8);
      const bandGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.55, 10);
      bandGeo.rotateZ(Math.PI / 2);

      for (const [dz, bandMat] of [[-0.48, this.matPipeRed], [0.48, this.matPipeBlue]]) {
        const legW = new THREE.Mesh(vertGeo, this.matPipeIso); legW.position.set(58.0, 2.65, 62.0 + dz); legW.castShadow = true;
        const legE = new THREE.Mesh(vertGeo, this.matPipeIso); legE.position.set(74.0, 2.65, 62.0 + dz); legE.castShadow = true;
        const span = new THREE.Mesh(horizGeo, this.matPipeIso); span.position.set(66.0, 4.70, 62.0 + dz); span.castShadow = true;
        const kW = new THREE.Mesh(kneeGeo, bandMat); kW.position.set(58.0, 4.70, 62.0 + dz);
        const kE = new THREE.Mesh(kneeGeo, bandMat); kE.position.set(74.0, 4.70, 62.0 + dz);
        const bMid = new THREE.Mesh(bandGeo, bandMat); bMid.position.set(66.0, 4.70, 62.0 + dz);
        this.group.add(legW, legE, span, kW, kE, bMid);
      }
      this.colliders.push({ minX: 57.5, maxX: 58.5, minY: 0, maxY: 4.8, minZ: 61.1, maxZ: 62.9, isRamp: false });
      this.colliders.push({ minX: 73.5, maxX: 74.5, minY: 0, maxY: 4.8, minZ: 61.1, maxZ: 62.9, isRamp: false });

      // 3. Kryza wyjścia ewakuacyjnego schronu z pancernym włazem (X = 64, Z = 73.5)
      this._addBox(64.0, 0.55, 73.5, 4.2, 1.1, 3.0, this.matConcrete, 3.5);
      this._addVisualBox(64.0, 1.14, 73.5, 1.8, 0.12, 1.4, this.matMetal, 2.0);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 12), this.matRocketRed);
      wheel.rotation.x = Math.PI / 2; wheel.position.set(64.0, 1.26, 73.5);
      this.group.add(wheel);

      // 4. Hydrofornia / wymiennikownia C.O. (X = 73.0, Z = 54.2) połączona z bramą rur
      this._addBox(73.0, 1.65, 54.2, 6.2, 3.3, 5.6, this.matConcrete, 3.5);
      this._addBox(73.0, 3.40, 54.2, 6.2, 0.20, 5.6, this.matRoof, 3.5);
      this._addVisualBox(69.85, 1.25, 54.2, 0.10, 2.3, 1.6, this.matMetal, 2.0);
      const hydroMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('HYDROFORNIA', '#1f2833', '#66d9ff', '#66d9ff')
      });
      this._addVisualBox(69.84, 2.65, 54.2, 0.08, 0.58, 2.4, hydroMat, 0);
      // Połączenie rurami z hydroforni do wschodniego fundamentu bramy C.O.
      const connPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 5.6, 8), this.matPipeIso);
      connPipe.rotation.x = Math.PI / 2; connPipe.position.set(74.0, 0.85, 59.2);
      this.group.add(connPipe);

      // 5. Zespół skrzynek rozdzielni gazowej (żółte obudowy na cokoliku, X = 55.2, Z = 73.5)
      this._addBox(55.2, 0.20, 73.5, 5.6, 0.40, 2.4, this.matConcrete, 3.0);
      const gasMat = new THREE.MeshStandardMaterial({ color: 0xc99c1e, roughness: 0.48, metalness: 0.35 });
      this._addBox(53.8, 1.25, 73.5, 1.8, 1.70, 1.0, gasMat, 2.0);
      this._addBox(56.4, 1.25, 73.5, 2.2, 1.70, 1.0, this.matMetal, 2.0);
      const gazSign = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('GAZ — ZAKAZ PALENIA', '#e6b800', '#141414', '#b8241c')
      });
      this._addVisualBox(53.8, 1.45, 72.96, 1.4, 0.48, 0.06, gazSign, 0);

      // 6. Dwa wielkie drewniane bębny kablowe (świetna okrągła osłona!)
      this._addCableReel(63.5, 57.0, 0.35);
      this._addCableReel(57.0, 68.0, -0.48);
    }

    _addCableReel(x, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      const flangeGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.12, 14);
      flangeGeo.rotateZ(Math.PI / 2);
      const fL = new THREE.Mesh(flangeGeo, this.matPallet); fL.position.set(-0.52, 0.88, 0); fL.castShadow = true;
      const fR = new THREE.Mesh(flangeGeo, this.matPallet); fR.position.set(0.52, 0.88, 0); fR.castShadow = true;
      const coreGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.94, 14);
      coreGeo.rotateZ(Math.PI / 2);
      const core = new THREE.Mesh(coreGeo, this.matCarTire); core.position.set(0, 0.88, 0);
      grp.add(fL, fR, core);
      this.group.add(grp);

      this.colliders.push({
        minX: x - 0.88, maxX: x + 0.88, minY: 0, maxY: 1.76, minZ: z - 0.88, maxZ: z + 0.88, isRamp: false
      });
    }

    _addShelterMushroom(x, z) {
      this._addBox(x, 0.25, z, 2.4, 0.5, 2.4, this.matConcrete, 3.0);
      this._addVisualBox(x, 0.85, z, 1.75, 0.72, 1.75, this.matCarTire, 2.0);
      for (let ly = 0.60; ly <= 1.10; ly += 0.16) {
        this._addVisualBox(x, ly, z, 1.84, 0.05, 1.84, this.matMetal, 2.0);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.05, 0.62, 4), this.matConcrete);
      cap.position.set(x, 1.50, z); cap.rotation.y = Math.PI / 4;
      cap.castShadow = true; cap.receiveShadow = true;
      this.group.add(cap);

      this.colliders.push({
        minX: x - 1.25, maxX: x + 1.25, minY: 0, maxY: 1.75, minZ: z - 1.25, maxZ: z + 1.25, isRamp: false
      });
    }

    // =========================================================
    // ROZBUDOWANE DACHY WSZYSTKICH 4 BLOKÓW (Y = 12.0):
    // MASZYNOWNIE WIND + SKRZYNKI DO WSKOCZENIA NA BUDKI, KANAŁY WENTYLACYJNE,
    // TALERZE SATELITARNE, ŚWIETLIKI, ROLKI PAPY I ANTENY YAGI
    // =========================================================
    _buildRooftopDetails() {
      for (const side of ['north', 'south', 'west', 'east']) {
        // 1. Nadbudówka maszynowni windy (u: -7..-1, v: 14..21, Y: 12.0..15.1) — bez wystającego okapu blokującego skok!
        this._addLocalBox(side, -7.0, -1.0, 12.0, 15.1, 14.0, 21.0, this.matConcrete, 4.0);
        this._addLocalBox(side, -6.95, -1.05, 15.1, 15.16, 14.05, 20.95, this.matRoof, 4.0, false);
        this._addLocalBox(side, -5.2, -3.2, 12.05, 14.25, 13.9, 14.05, this.matMetal, 2.0, false);

        // SKRZYNKI / AGREGATY KLIMATYZACJI PRZY BUDCE WINDY -> łatwe wskoczenie na dach maszynowni (Y=15.1)!
        // Stopień 1 (drewniana skrzynia serwisowa, Y = 12.0..13.05, +1.05 m)
        this._addLocalBox(side, 0.5, 2.1, 12.0, 13.05, 15.6, 17.6, this.matPallet, 2.0);
        // Stopień 2 (stalowa centrala wentylacyjna tuż przy ściance budki, Y = 12.0..14.10, +1.05 m -> 1.00 m do 15.10!)
        this._addLocalBox(side, -1.0, 0.5, 12.0, 14.10, 15.6, 17.6, this.matGalvDuct, 2.0);
        // Kratka wentylatora na centrali
        this._addLocalBox(side, -0.7, 0.2, 12.6, 13.7, 15.52, 15.62, this.matCarTire, 2.0, false);

        // Czerwone światło ostrzegawcze lotnicze na maszynowni
        const [bx, bz] = this._toWorldPt(side, -4.0, 17.5);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.2, 6), this.matMetal);
        mast.position.set(bx, 15.8, bz);
        const beaconMat = this.matBeaconRed.clone();
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), beaconMat);
        beacon.position.set(bx, 16.45, bz);
        this.group.add(mast, beacon);
        this.roofBeacons.push({ mesh: beacon, phase: Math.random() * Math.PI * 2 });

        // 2. Cztery betonowe kominki wentylacyjne (wywiewki)
        for (const cu of [-29, -18, 18, 29]) {
          this._addLocalBox(side, cu - 1.1, cu + 1.1, 12.0, 13.35, 15.5, 17.5, this.matConcrete, 3.0);
          this._addLocalBox(side, cu - 1.25, cu + 1.25, 13.35, 13.55, 15.35, 17.65, this.matRoof, 3.0, false);
        }

        // 3. Ocynkowane kanały wentylacyjne (rury/koryta blaszane na obu skrzydłach dachu jako niskie osłony)
        this._addLocalBox(side, -30.5, -16.5, 12.0, 12.95, 7.2, 8.4, this.matGalvDuct, 3.0);
        this._addLocalBox(side, 16.5, 30.5, 12.0, 12.95, 7.2, 8.4, this.matGalvDuct, 3.0);
        // Zakończenia kolankowe kanałów
        this._addLocalBox(side, -31.2, -30.5, 12.0, 13.45, 7.1, 8.5, this.matMetal, 2.0);
        this._addLocalBox(side, 30.5, 31.2, 12.0, 13.45, 7.1, 8.5, this.matMetal, 2.0);

        // 4. Świetliki dachowe z półprzezroczystą kopułką (2 na dach)
        for (const su of [-23, 23]) {
          this._addLocalBox(side, su - 1.4, su + 1.4, 12.0, 12.55, 11.4, 13.6, this.matConcrete, 3.0);
          this._addLocalBox(side, su - 1.15, su + 1.15, 12.55, 12.78, 11.65, 13.35, this.matBoothGlass, 2.0, false);
        }

        // 5. Materiały dekarskie po remoncie (paleta + czarne rolki papy na wschodnim skrzydle)
        this._addLocalBox(side, 12.0, 14.0, 12.0, 12.22, 15.0, 16.8, this.matPallet, 2.0);
        const [rx, rz] = this._toWorldPt(side, 13.0, 15.9);
        const rollGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.05, 10);
        for (const [ox, oz] of [[-0.4, -0.3], [0.0, -0.25], [0.4, -0.3], [-0.2, 0.25], [0.25, 0.28]]) {
          const roll = new THREE.Mesh(rollGeo, this.matCarTire);
          roll.position.set(rx + ox, 12.74, rz + oz);
          this.group.add(roll);
        }

        // 6. Talerze anten satelitarnych z lat 90. (na maszynowni i przy krawędzi dachu)
        const [sat1x, sat1z] = this._toWorldPt(side, -6.2, 14.3);
        this._addSatelliteDish(sat1x, 15.1, sat1z, side === 'north' ? 0.2 : (side === 'south' ? Math.PI : 1.4));
        const [sat2x, sat2z] = this._toWorldPt(side, -13.0, 1.2);
        this._addSatelliteDish(sat2x, 12.0, sat2z, 0.8);

        // 7. Maszty zbiorczych anten telewizyjnych (Yagi)
        for (const [au, av, aRot] of [[-24, 19.5, 0.4], [25, 19.5, -0.7]]) {
          const [ax, az] = this._toWorldPt(side, au, av);
          this._addTvAntennaMast(ax, 12.0, az, aRot);
        }
      }
    }

    _addSatelliteDish(x, baseY, z, yaw = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, baseY, z);
      grp.rotation.y = yaw;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6), this.matMetal);
      pole.position.y = 0.575;
      // Wklęsły talerz satelitarny z LatheGeometry
      const dishPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.28, 0.04),
        new THREE.Vector2(0.54, 0.14),
        new THREE.Vector2(0.68, 0.26)
      ];
      const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 14), this.matRocketCream);
      dish.position.set(0, 1.10, 0.08);
      dish.rotation.x = 1.05;
      const lnbArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 5), this.matMetal);
      lnbArm.position.set(0, 1.05, 0.36);
      lnbArm.rotation.x = Math.PI / 2 - 0.35;
      const lnb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.14), this.matCarTire);
      lnb.position.set(0, 1.16, 0.65);

      grp.add(pole, dish, lnbArm, lnb);
      this.group.add(grp);
    }

    _addTvAntennaMast(x, baseY, z, rotY = 0) {
      const grp = new THREE.Group();
      grp.position.set(x, baseY, z);
      grp.rotation.y = rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 6.2, 6), this.matSwingChain);
      pole.position.y = 3.1;
      grp.add(pole);

      for (const [hy, ang, len] of [[4.6, 0.0, 2.2], [5.7, 0.85, 1.7]]) {
        const yagi = new THREE.Group();
        yagi.position.y = hy;
        yagi.rotation.y = ang;
        const boom = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), this.matSwingChain);
        yagi.add(boom);

        for (let dx = -len / 2 + 0.15; dx <= len / 2 - 0.1; dx += 0.34) {
          const elLen = 0.55 + (len / 2 - dx) * 0.35;
          const el = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, elLen), this.matSwingChain);
          el.position.x = dx;
          yagi.add(el);
        }
        grp.add(yagi);
      }

      this.group.add(grp);
    }

    // =========================================================
    // PRZYPRÓSZONE ŚNIEGIEM KRAWĘDZIE DACHÓW, AUT, KONTENERÓW I ZASPY
    // =========================================================
    _buildSnowDriftAccents() {
      // 1. Śnieg na attykach i daszkach wejść wszystkich 4 bloków + łącznikach dachowych
      for (const side of ['north', 'south', 'west', 'east']) {
        this._addLocalBox(side, -35.9, -14.1, 12.95, 13.08, 0.02, 0.48, this.matSnow, 3.0, false);
        this._addLocalBox(side,  14.1,  35.9, 12.95, 13.08, 0.02, 0.48, this.matSnow, 3.0, false);
        // Śnieg na daszku nad klatką schodową i poręczy balkonu
        this._addLocalBox(side, -3.9, 2.9, 4.00, 4.10, -3.1, -0.1, this.matSnow, 2.5, false);
        // Zaspa śniegu pod ścianą bloku na podwórku
        this._addLocalBox(side, -26.0, -14.0, 0.0, 0.22, -0.9, 0.0, this.matSnow, 3.0, false);
        this._addLocalBox(side,  16.0,  28.0, 0.0, 0.20, -0.8, 0.0, this.matSnow, 3.0, false);
      }

      // 2. Śnieg na krawędziach obiektów na podwórku (Kiosk, Trafo, Blaszaki, Wiata, Piaskownica, Grzybki)
      this._addVisualBox(22.0, 3.17, -20.0, 7.6, 0.08, 4.6, this.matSnow, 3.0);     // Kiosk RUCH
      this._addVisualBox(-28.0, 4.27, -28.0, 6.2, 0.08, 6.2, this.matSnow, 3.0);   // Stacja Trafo
      this._addVisualBox(-32.0, 2.84, 34.0, 6.3, 0.09, 17.6, this.matSnow, 3.5);   // Blaszaki
      this._addVisualBox(28.0, 2.70, 26.0, 8.0, 0.09, 6.3, this.matSnow, 3.5);     // Wiata śmietnikowa
      this._addVisualBox(73.0, 3.53, 54.2, 6.0, 0.08, 5.4, this.matSnow, 3.0);     // Hydrofornia SE
      this._addVisualBox(-73.0, 2.84, -53.8, 5.8, 0.08, 2.5, this.matSnow, 2.5);   // Barak budowy NW
      this._addVisualBox(-74.5, 3.01, 64.0, 5.2, 0.08, 7.0, this.matSnow, 3.0);    // Warsztat SW

      // Krawężniki piaskownicy + narożne pylony fontanny
      this._addVisualBox(24.0, 0.45, 0.85, 6.4, 0.07, 0.32, this.matSnow, 2.5);
      this._addVisualBox(24.0, 0.45, 7.15, 6.4, 0.07, 0.32, this.matSnow, 2.5);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._addVisualBox(sx * 5.8, 2.38, sz * 5.8, 1.05, 0.08, 1.05, this.matSnow, 2.0);
        }
      }

      // Śnieg na dachach zaparkowanych samochodów (lekkie białe czapy dopasowane do kąta auta)
      const snowCarTops = [
        [-14.5, -43.0,  0.26, 1.48, 1.85, 1.51],
        [ 33.0, -10.5, -1.28, 1.26, 1.45, 1.42],
        [-19.5,  31.0,  0.42, 1.50, 2.00, 1.48],
        [ 12.5,  43.5, -0.34, 1.26, 1.45, 1.42],
        [-43.5, -30.5,  1.32, 1.48, 1.85, 1.51],
        [ 42.5, -20.5,  1.88, 1.50, 2.00, 1.48],
        [-24.5, -44.0, -0.19, 1.26, 1.45, 1.42],
        [  4.5,  44.5,  0.18, 1.50, 2.00, 1.48],
        [ 43.0,  31.5, -1.42, 1.48, 1.85, 1.51]
      ];
      for (const [cx, cz, rotY, w, l, yTop] of snowCarTops) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, l), this.matSnow);
        cap.position.set(cx, yTop, cz);
        cap.rotation.y = rotY;
        cap.receiveShadow = true;
        this.group.add(cap);
      }

      // Kilka miękkich zasp śniegu przy murach, garażach i boisku (niskie, wizualne)
      const driftGeo = new THREE.SphereGeometry(1.0, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const drifts = [
        [-35.6, 25.0, 2.6, 0.42, 1.4],
        [-35.6, 42.5, 2.4, 0.38, 1.5],
        [ 32.0, 29.2, 2.2, 0.36, 1.2],
        [-31.2, -31.2, 2.4, 0.40, 1.4],
        [ 48.5, -71.2, 2.8, 0.45, 1.2],
        [ 71.2, -48.5, 1.4, 0.42, 2.6]
      ];
      for (const [dx, dz, sx, sy, sz] of drifts) {
        const dr = new THREE.Mesh(driftGeo, this.matSnow);
        dr.position.set(dx, 0.01, dz);
        dr.scale.set(sx, sy, sz);
        dr.receiveShadow = true;
        this.group.add(dr);
      }
    }

    // =========================================================
    // PROCEDURALNE GRAFFITI NA MURACH BLOKÓW, GARAŻACH, TRAFO I W PIWNICACH
    // =========================================================
    _addGraffitiPlane(x, y, z, w, h, rotY, text, fillHex, outlineHex, accentHex, seed) {
      const tex = this._createGraffitiTexture(text, fillHex, outlineHex, accentHex, seed);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        roughness: 0.78,
        metalness: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      this.group.add(mesh);
    }

    _buildGraffitiArt() {
      // Fasady 4 bloków (parter od strony podwórka)
      this._addGraffitiPlane(-22.0, 2.15, -53.94, 6.2, 2.3, 0,            'BETON 94',  '#ff6b2b', '#14161c', '#ffd23f', 1);
      this._addGraffitiPlane( 23.0, 2.10,  53.94, 6.4, 2.3, Math.PI,      'OSIEDLE',   '#44d9ff', '#121826', '#9b5cff', 2);
      this._addGraffitiPlane(-53.94, 2.15,  22.5, 6.0, 2.2, Math.PI / 2,  'ZAGŁADA',   '#ff3b3b', '#121216', '#ffae2b', 3);
      this._addGraffitiPlane( 53.94, 2.15, -22.5, 6.0, 2.2, -Math.PI / 2, 'BLOK CREW', '#5cff78', '#101c16', '#2bd4ff', 4);

      // Garaże blaszane, Stacja Trafo, Wiata śmietnikowa, Budowa NW i Piwnica C.O.
      this._addGraffitiPlane(-28.70, 1.50,  28.0, 3.8, 1.45, Math.PI / 2,  'NO FUTURE', '#ff4d88', '#141418', '#ffd84d', 5);
      this._addGraffitiPlane(-28.00, 1.85, -31.26, 4.4, 1.65, Math.PI,     'QUAKE III', '#c77dff', '#141020', '#44e5ff', 6);
      this._addGraffitiPlane( 23.86, 1.45,  26.0, 3.8, 1.45, -Math.PI / 2, '90s PUNK',  '#ff8a24', '#16161a', '#fff05c', 7);
      this._addGraffitiPlane(-67.00, 1.85, -60.94, 4.6, 1.70, 0,           'UWAGA!',    '#ffe038', '#181410', '#ff4422', 8);
      this._addGraffitiPlane(  0.00, -3.10, -14.92, 4.2, 1.55, 0,          'PODZIEMIE', '#38e0ff', '#0c1622', '#70ffaa', 9);
    }

    // =========================================================
    // OBŁOKI PARY Z KANAŁÓW CIEPŁOWNICZYCH (PODWÓRKO, SE I PIWNICE)
    // =========================================================
    _buildSteamVents() {
      const steamTex = this._createSteamTexture();
      const sources = [
        // 2 szyby wentylacyjne piwnic na podwórku
        { x:  0.0, y:  0.15, z: -24.0, maxH: 4.2, count: 7, scale: 1.5 },
        { x:  0.0, y:  0.15, z:  24.0, maxH: 4.2, count: 7, scale: 1.5 },
        // Kratki rewizyjne i bojler w piwnicach
        { x:  0.0, y: -5.35, z: -10.0, maxH: 3.2, count: 6, scale: 1.25 },
        { x:  0.0, y: -5.35, z:  10.0, maxH: 3.2, count: 6, scale: 1.25 },
        { x: -7.5, y: -1.65, z:   0.0, maxH: 1.2, count: 5, scale: 1.05 },
        // Brama rur C.O. i Hydrofornia w narożniku SE
        { x: 66.0, y:  4.50, z:  62.0, maxH: 3.0, count: 6, scale: 1.35 },
        { x: 74.0, y:  0.90, z:  59.2, maxH: 3.4, count: 6, scale: 1.30 }
      ];

      for (const src of sources) {
        for (let i = 0; i < src.count; i++) {
          const mat = new THREE.SpriteMaterial({
            map: steamTex,
            transparent: true,
            opacity: 0.0,
            depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          const phase = i / src.count;
          this.group.add(sprite);
          this.steamPuffs.push({
            sprite,
            mat,
            baseX: src.x,
            baseY: src.y,
            baseZ: src.z,
            maxH: src.maxH,
            baseScale: src.scale,
            phase,
            speed: 0.22 + this._hash(i, src.x + src.z, 19) * 0.14,
            driftX: (this._hash(i, 1, 57) - 0.35) * 0.85,
            driftZ: (this._hash(i, 2, 57) - 0.35) * 0.85
          });
        }
      }
    }

    // =========================================================
    // NIECHLUJNIE ZAPARKOWANE SAMOCHODY PRL / LAT 90. (13 SZT.)
    // =========================================================
    _buildParkedCars() {
      const carSpecs = [
        // 7 pierwotnych
        [-14.5, -43.0,  0.26, 0xc49a35, 'sedan',   0.04], // Żółty Fiat 125p krzywo pod Blokiem A
        [ 33.0, -10.5, -1.28, 0xa13329, 'maluch',  0.00], // Czerwony Maluch w poprzek przy piaskownicy
        [-19.5,  31.0,  0.42, 0x4b7496, 'polonez', 0.00], // Niebieski Polonez niechlujnie przed garażami
        [ 12.5,  43.5, -0.34, 0xc7be9e, 'maluch', -0.04], // Kremowy Maluch krzywo pod Blokiem B
        [-43.5, -30.5,  1.32, 0x5c7350, 'sedan',   0.00], // Oliwkowa Łada po skosie między Blokiem C a Trafo
        [ 42.5, -20.5,  1.88, 0x7a343b, 'polonez', 0.03], // Bordowy Polonez przy kiosku RUCH
        [ -9.5,  18.5, -0.58, 0xb8862e, 'maluch',  0.00], // Musztardowy Maluch porzucony krzywo na placu
        // 6 nowych aut
        [-24.5, -44.0, -0.19, 0x6f9e8c, 'maluch',  0.03], // Miętowy Maluch pod Blokiem A obok Fiata
        [ 16.5, -39.0,  0.38, 0xb8b4a8, 'sedan',   0.00], // Przyrdzewiały biały sedan na NE pod Blokiem A
        [  4.5,  44.5,  0.18, 0x2f5941, 'polonez', 0.00], // Ciemnozielony Polonez pod Blokiem B
        [ 43.0,  31.5, -1.42, 0xa89678, 'sedan',  -0.03], // Beżowy sedan przy wiacie i Bloku D
        [-43.5, -14.5,  1.72, 0xc96228, 'maluch',  0.00], // Pomarańczowy Maluch wzdłuż Bloku C
        [-24.0,  11.5, -0.45, 0x5d6775, 'sedan',   0.04]  // Szary sedan krzywo między trzepakiem a garażami
      ];
      for (const [cx, cz, rotY, colorHex, style, tiltZ] of carSpecs) {
        this._addParkedCar(cx, cz, rotY, colorHex, style, tiltZ);
      }
    }

    _addParkedCar(x, z, rotY, colorHex, style = 'sedan', tiltZ = 0) {
      const car = new THREE.Group();
      car.position.set(x, 0, z);
      car.rotation.y = rotY;
      car.rotation.z = tiltZ;

      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.35 });

      let W = 1.66, L = 4.20, bodyH = 0.64, cabL = 1.95, cabH = 0.56, cabZ = -0.15;
      if (style === 'maluch') {
        W = 1.44; L = 3.05; bodyH = 0.56; cabL = 1.55; cabH = 0.54; cabZ = -0.18;
      } else if (style === 'polonez') {
        W = 1.70; L = 4.30; bodyH = 0.62; cabL = 2.15; cabH = 0.54; cabZ = -0.25;
      }

      const baseY = 0.32;

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, L), bodyMat);
      chassis.position.set(0, baseY + bodyH / 2, 0);
      chassis.castShadow = true; chassis.receiveShadow = true;
      car.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, cabH, cabL), bodyMat);
      cabin.position.set(0, baseY + bodyH + cabH / 2 - 0.02, cabZ);
      cabin.castShadow = true; cabin.receiveShadow = true;
      car.add(cabin);

      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, cabH * 0.68, cabL - 0.24), this.matCarGlass);
      sideGlass.position.set(0, baseY + bodyH + cabH * 0.52, cabZ);
      const frontRearGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.30, cabH * 0.68, cabL + 0.03), this.matCarGlass);
      frontRearGlass.position.set(0, baseY + bodyH + cabH * 0.52, cabZ);
      car.add(sideGlass, frontRearGlass);

      if (style === 'polonez') {
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.14, 1.05), this.matCarGlass);
        hatch.position.set(0, baseY + bodyH + 0.24, cabZ - cabL / 2 - 0.35);
        hatch.rotation.x = -0.48;
        car.add(hatch);

        const rackBarGeo = new THREE.BoxGeometry(W - 0.24, 0.04, 0.06);
        for (const rz of [-0.55, 0.35]) {
          const rb = new THREE.Mesh(rackBarGeo, this.matCarBumper);
          rb.position.set(0, baseY + bodyH + cabH + 0.05, cabZ + rz);
          car.add(rb);
        }
      }

      const bumperGeo = new THREE.BoxGeometry(W + 0.08, 0.15, 0.16);
      const bumperF = new THREE.Mesh(bumperGeo, this.matCarBumper);
      bumperF.position.set(0, baseY + 0.10, L / 2 + 0.04);
      const bumperR = new THREE.Mesh(bumperGeo, this.matCarBumper);
      bumperR.position.set(0, baseY + 0.10, -L / 2 - 0.04);
      car.add(bumperF, bumperR);

      const lightGeo = new THREE.BoxGeometry(0.28, 0.16, 0.05);
      for (const sx of [-1, 1]) {
        const hl = new THREE.Mesh(lightGeo, this.matCarHeadlight);
        hl.position.set(sx * (W * 0.34), baseY + bodyH * 0.58, L / 2 + 0.01);
        const tl = new THREE.Mesh(lightGeo, this.matCarTaillight);
        tl.position.set(sx * (W * 0.34), baseY + bodyH * 0.56, -L / 2 - 0.01);
        car.add(hl, tl);
      }

      const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10);
      hubGeo.rotateZ(Math.PI / 2);
      const wheelX = W / 2 - 0.03;
      const wheelZ = L * 0.31;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const tire = new THREE.Mesh(wheelGeo, this.matCarTire);
          tire.position.set(sx * wheelX, 0.32, sz * wheelZ);
          const hub = new THREE.Mesh(hubGeo, this.matCarHubcap);
          hub.position.set(sx * wheelX, 0.32, sz * wheelZ);
          car.add(tire, hub);
        }
      }

      // Płomień pod maską (ukryty dopóki auto nie zostanie uszkodzone poniżej 50% HP)
      const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7718, transparent: true, opacity: 0.9 });
      const fireMesh = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.95, 7), fireMat);
      fireMesh.position.set(0, baseY + bodyH + 0.35, L * 0.30);
      fireMesh.visible = false;
      car.add(fireMesh);

      this.group.add(car);

      const cosA = Math.abs(Math.cos(rotY));
      const sinA = Math.abs(Math.sin(rotY));
      const halfX = (cosA * W + sinA * L) * 0.44;
      const halfZ = (sinA * W + cosA * L) * 0.44;
      this.colliders.push({
        minX: x - halfX, maxX: x + halfX,
        minY: 0, maxY: baseY + bodyH + cabH * 0.85,
        minZ: z - halfZ, maxZ: z + halfZ,
        isRamp: false
      });

      // Rejestruj auto jako cel niszczalny (dym -> ogień -> wielka eksplozja + osmalony wrak!)
      this.destructibles.push({
        kind: 'car',
        alive: true,
        hp: 95,
        maxHp: 95,
        state: 'intact',
        burnTimer: 0,
        smokeAcc: 0,
        pos: new THREE.Vector3(x, 0.95, z),
        radius: 1.85,
        carGroup: car,
        chassis,
        cabin,
        bodyMat,
        fireMesh
      });
    }

    // =========================================================
    // 2 MIEJSCA Z KONTENERAMI NA ŚMIECI, OTWARTYMI KLAPAMI I WORKAMI POD SPODEM
    // =========================================================
    _buildDumpsterZones() {
      this._addVisualBox(35.0, 0.04, -39.0, 8.6, 0.08, 4.4, this.matConcrete, 3.0);
      this._addDumpster(32.2, -39.6,  0.08, 0x356940, 1.35);
      this._addDumpster(35.0, -39.7, -0.06, 0x2c5c8a, 2.05);
      this._addDumpster(37.7, -39.4, -0.18, 0x5d646b, 1.15);

      const bagsZone1 = [
        [31.8, -39.0, 0.88, 0], [32.6, -38.9, 0.82, 2], [34.5, -39.0, 0.92, 1],
        [35.4, -39.1, 0.80, 0], [37.2, -38.8, 0.86, 4], [38.1, -38.7, 0.78, 3],
        [33.5, -38.4, 1.05, 0], [33.8, -37.9, 0.85, 3], [36.3, -38.2, 1.00, 1],
        [36.7, -37.7, 0.78, 4], [31.0, -38.5, 0.95, 2], [38.7, -38.3, 0.92, 0]
      ];
      bagsZone1.forEach(([bx, bz, sc, mi], idx) => this._addTrashBag(bx, bz, sc, mi, idx * 1.1));

      this._addVisualBox(-44.5, 0.04, 17.0, 4.4, 0.08, 8.6, this.matConcrete, 3.0);
      this._addDumpster(-45.1, 14.2, Math.PI / 2 - 0.10, 0x4c545c, 1.85);
      this._addDumpster(-45.2, 17.0, Math.PI / 2 + 0.07, 0x356940, 1.25);
      this._addDumpster(-44.9, 19.7, Math.PI / 2 + 0.22, 0xb88f24, 2.10);

      const bagsZone2 = [
        [-44.5, 13.9, 0.86, 0], [-44.4, 14.7, 0.80, 3], [-44.5, 16.6, 0.90, 2],
        [-44.6, 17.4, 0.84, 0], [-44.3, 19.3, 0.88, 4], [-44.2, 20.1, 0.78, 1],
        [-43.8, 15.5, 1.04, 0], [-43.3, 15.9, 0.86, 4], [-43.6, 18.4, 0.98, 2],
        [-43.2, 18.8, 0.82, 0], [-43.9, 13.1, 0.92, 1], [-43.7, 20.7, 0.96, 3]
      ];
      bagsZone2.forEach(([bx, bz, sc, mi], idx) => this._addTrashBag(bx, bz, sc, mi, idx * 0.9));
    }

    _addDumpster(x, z, rotY, colorHex, lidOpenAngle = 1.4) {
      const bin = new THREE.Group();
      bin.position.set(x, 0, z);
      bin.rotation.y = rotY;

      const W = 1.85, D = 1.15, H = 1.06, baseY = 0.16, t = 0.08;
      const binMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.42 });
      const lidMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.55, metalness: 0.35 });

      const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const w = new THREE.Mesh(wheelGeo, this.matCarTire);
          w.position.set(sx * (W / 2 - 0.18), 0.08, sz * (D / 2 - 0.16));
          bin.add(w);
        }
      }

      const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, t, D), binMat);
      bottom.position.set(0, baseY + t / 2, 0);
      const wallF = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), binMat);
      wallF.position.set(0, baseY + H / 2, D / 2 - t / 2);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), binMat);
      wallB.position.set(0, baseY + H / 2, -D / 2 + t / 2);
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(t, H, D - t * 2), binMat);
      wallL.position.set(-W / 2 + t / 2, baseY + H / 2, 0);
      const wallR = new THREE.Mesh(new THREE.BoxGeometry(t, H, D - t * 2), binMat);
      wallR.position.set(W / 2 - t / 2, baseY + H / 2, 0);
      for (const part of [bottom, wallF, wallB, wallL, wallR]) {
        part.castShadow = true; part.receiveShadow = true;
        bin.add(part);
      }

      const rimF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, 0.08), lidMat);
      rimF.position.set(0, baseY + H, D / 2);
      const rimB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, 0.08), lidMat);
      rimB.position.set(0, baseY + H, -D / 2);
      const handleGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6);
      handleGeo.rotateZ(Math.PI / 2);
      const hL = new THREE.Mesh(handleGeo, this.matMetal); hL.position.set(-W / 2 - 0.08, baseY + H * 0.72, 0);
      const hR = new THREE.Mesh(handleGeo, this.matMetal); hR.position.set(W / 2 + 0.08, baseY + H * 0.72, 0);
      bin.add(rimF, rimB, hL, hR);

      const insideOffsets = [
        [-0.45, 0.94, 0.08, 0], [0.05, 1.02, -0.05, 1],
        [0.48, 0.92, 0.10, 2], [-0.15, 0.88, 0.22, 3], [0.30, 0.98, -0.18, 4]
      ];
      for (const [ix, iy, iz, mi] of insideOffsets) {
        const clump = new THREE.Mesh(this.geoTrashBag, this.trashBagMats[mi % this.trashBagMats.length]);
        clump.position.set(ix, iy, iz);
        clump.scale.set(1.1, 0.82, 1.05);
        clump.rotation.set(ix * 2, iz * 3, iy);
        bin.add(clump);
      }
      const boxScrap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.36), this.matCardboard);
      boxScrap.position.set(-0.35, 1.06, -0.16);
      boxScrap.rotation.set(0.35, 0.5, -0.25);
      bin.add(boxScrap);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, baseY + H + 0.02, -D / 2);
      lidPivot.rotation.x = -lidOpenAngle;

      const lidSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.07, D + 0.06), lidMat);
      lidSlab.position.set(0, 0.035, D / 2);
      lidSlab.castShadow = true;
      const lidLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.36, 0.06, 0.08), this.matMetal);
      lidLip.position.set(0, 0.04, D + 0.05);
      lidPivot.add(lidSlab, lidLip);
      bin.add(lidPivot);

      this.group.add(bin);

      const cosA = Math.abs(Math.cos(rotY));
      const sinA = Math.abs(Math.sin(rotY));
      const halfX = (cosA * W + sinA * D) * 0.48;
      const halfZ = (sinA * W + cosA * D) * 0.48;
      this.colliders.push({
        minX: x - halfX, maxX: x + halfX,
        minY: 0, maxY: baseY + H + 0.06,
        minZ: z - halfZ, maxZ: z + halfZ,
        isRamp: false
      });
    }

    _addTrashBag(x, z, scale = 1.0, matIdx = 0, rotY = 0) {
      const mat = this.trashBagMats[matIdx % this.trashBagMats.length];
      const bagGroup = new THREE.Group();
      bagGroup.position.set(x, 0, z);
      bagGroup.rotation.y = rotY;

      const body = new THREE.Mesh(this.geoTrashBag, mat);
      body.scale.set(1.12 * scale, 0.78 * scale, 0.96 * scale);
      body.position.y = 0.20 * scale;
      body.castShadow = true; body.receiveShadow = true;

      const knot = new THREE.Mesh(this.geoBagKnot, mat);
      knot.position.set(0.02 * scale, 0.44 * scale, 0);
      knot.rotation.z = 0.22;
      knot.scale.setScalar(scale);

      bagGroup.add(body, knot);
      this.group.add(bagGroup);
    }

    // =========================================================
    // 12 LATARNI SODOWYCH („ŁYŻKI”) Z MOCNYM POMARAŃCZOWYM ŚWIATŁEM,
    // WOLUMETRYCZNYM STOŻKIEM MGŁY, HALO ŻARÓWKI I PLAMĄ ŚWIATŁA NA ZIEMI
    // =========================================================
    _buildStreetlamps() {
      const lamps = [
        // 4 wewnętrzne wokół centralnej fontanny i ścieżek (prawdziwe PointLight)
        { x: -12.2, z: -12.2, withLight: true },
        { x:  12.2, z: -12.2, withLight: true },
        { x: -12.2, z:  12.2, withLight: true },
        { x:  12.2, z:  12.2, withLight: true },
        // 4 strefowe (przy Trafo/autach, placu zabaw/huśtawkach, kontenerach NE i garażach)
        { x: -38.0, z: -21.0, withLight: true },
        { x:  38.0, z:  18.5, withLight: true },
        { x:  22.0, z: -43.5, withLight: true },
        { x: -21.5, z:  43.5, withLight: true },
        // 4 dodatkowe dopełniające (ze stożkiem mgły, halo i ciepłą plamą na asfalcie)
        { x: -38.5, z:  31.0, withLight: false },
        { x:  38.5, z: -29.5, withLight: false },
        { x:  -9.5, z: -33.5, withLight: false },
        { x:   9.5, z:  33.5, withLight: false }
      ];

      const poleGeo = new THREE.CylinderGeometry(0.11, 0.18, 7.2, 8);
      const armGeo = new THREE.BoxGeometry(1.4, 0.12, 0.14);
      const hoodGeo = new THREE.BoxGeometry(0.70, 0.18, 0.38);
      const bulbGeo = new THREE.BoxGeometry(0.56, 0.10, 0.28);

      const coneTex = this._createLampConeTexture();
      const glowTex = this._createSodiumGlowTexture();

      // Stożek wolumetryczny miękkiej sodowej mgły pod każdą oprawą
      const coneGeo = new THREE.ConeGeometry(4.4, 7.0, 14, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        map: coneTex,
        color: 0xff8424,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      // Plama pomarańczowego światła bezpośrednio na asfalcie / błocie pod latarnią
      const poolGeo = new THREE.PlaneGeometry(11.5, 11.5);
      poolGeo.rotateX(-Math.PI / 2);
      const poolMatLight = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0xff7b18,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const poolMatFill = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0xff7b18,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const haloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff9838,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      for (const l of lamps) {
        const pole = new THREE.Mesh(poleGeo, this.matConcrete);
        pole.position.set(l.x, 3.6, l.z);
        pole.castShadow = true;
        this.group.add(pole);

        const dirX = l.x > 0 ? -1 : 1;
        const bx = l.x + dirX * 1.25;
        const bz = l.z;

        const arm = new THREE.Mesh(armGeo, this.matMetal);
        arm.position.set(l.x + dirX * 0.65, 7.15, bz);
        const hood = new THREE.Mesh(hoodGeo, this.matMetal);
        hood.position.set(bx, 7.18, bz);
        const bulb = new THREE.Mesh(bulbGeo, this.matSodiumBulb);
        bulb.position.set(bx, 7.05, bz);
        this.group.add(arm, hood, bulb);

        // Żarzące się pomarańczowe halo wokół oprawy (mocno łapie Bloom)
        const halo = new THREE.Sprite(haloMat);
        halo.position.set(bx, 6.95, bz);
        halo.scale.set(2.8, 2.8, 1);
        this.group.add(halo);

        // Wolumetryczny stożek sodowego światła w wieczornym powietrzu
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(bx, 3.55, bz);
        this.group.add(cone);

        // Ciepła plama światła na podłożu pod latarnią
        const pool = new THREE.Mesh(poolGeo, l.withLight ? poolMatLight : poolMatFill);
        pool.position.set(bx, 0.044, bz);
        this.group.add(pool);

        let lampLight = null;
        let neonEntry = null;
        if (l.withLight) {
          // Głęboki sodowy bursztyn (0xff7a14), moc 3.2 i lekko obniżony punkt (y=6.2), żeby mocno oświetlał auta i asfalt
          lampLight = new THREE.PointLight(0xff7a14, 3.2, 30);
          lampLight.position.set(bx, 6.2, bz);
          this.group.add(lampLight);
          neonEntry = { light: lampLight, baseIntensity: 3.2, phase: Math.random() * 10, broken: false };
          this.neonLights.push(neonEntry);
        }

        // Zbijalna oprawa latarni sodowej — strzał gasi światło i tworzy strefę mroku pod latarkę [F]!
        this.destructibles.push({
          kind: 'lamp',
          alive: true,
          hp: 10,
          pos: new THREE.Vector3(bx, 7.02, bz),
          radius: 1.15,
          light: lampLight,
          neonEntry,
          bulbMesh: bulb,
          halo,
          cone,
          pool
        });
      }
    }

    damageDestructible(item, damage, particles, audio, onCarExplode) {
      if (!item || !item.alive) return false;
      item.hp -= damage;

      if (item.kind === 'lamp') {
        if (item.hp <= 0) {
          item.alive = false;
          if (item.neonEntry) {
            item.neonEntry.broken = true;
            item.neonEntry.baseIntensity = 0;
          }
          if (item.light) {
            item.light.intensity = 0;
            item.light.userData.baseIntensity = 0;
          }
          if (item.bulbMesh) item.bulbMesh.material = this.matBrokenBulb;
          if (item.halo) item.halo.visible = false;
          if (item.cone) item.cone.visible = false;
          if (item.pool) item.pool.visible = false;
          if (particles && particles.spawnBurst) {
            particles.spawnBurst(item.pos, 0xffaa38, 18, 9.0);
          }
          if (audio && audio.playGlassBreak) {
            audio.playGlassBreak(item.pos);
          }
          return true;
        }
        return false;
      }

      if (item.kind === 'car') {
        if (item.state === 'intact' && item.hp <= 48 && item.hp > 0) {
          item.state = 'burning';
          item.burnTimer = 4.2;
          if (item.fireMesh) item.fireMesh.visible = true;
          this.burningCars.push(item);
          if (audio && audio.playCarAlarm) audio.playCarAlarm(item.pos);
        }
        if (item.hp <= 0 && item.state !== 'wrecked') {
          this._explodeCar(item, particles, audio, onCarExplode);
          return true;
        }
      }
      return false;
    }

    _explodeCar(item, particles, audio, onCarExplode) {
      if (!item || item.state === 'wrecked') return;
      item.state = 'wrecked';
      item.alive = false;
      item.hp = 0;
      if (item.fireMesh) item.fireMesh.visible = false;

      // Zamień samochód w czarny, osmalony, lekko wgnieciony wrak
      if (item.chassis) item.chassis.material = this.matCharredWreck;
      if (item.cabin) {
        item.cabin.material = this.matCharredWreck;
        item.cabin.scale.y = 0.78;
        item.cabin.position.y -= 0.08;
      }
      if (item.carGroup) {
        item.carGroup.rotation.z += 0.08;
        item.carGroup.position.y = -0.06;
      }

      if (particles && particles.spawnExplosion) {
        particles.spawnExplosion(item.pos, 0xff5511, 8.5);
      } else if (particles && particles.spawnBurst) {
        particles.spawnBurst(item.pos, 0xff5511, 32, 14.0);
      }
      if (audio && audio.playExplosion) {
        audio.playExplosion(item.pos, 1.35);
      }
      if (onCarExplode) onCarExplode(item);
    }

    _buildBasement() {
      this._addBox(0, -5.9, 0, 156, 0.8, 156, this.matConcrete, 5.0);

      let ugSolid = [[-77.5, 77.5, -77.5, 77.5]];
      const ugCorridors = [
        [-15.0, 15.0, -15.0, 15.0],
        [-4.2, 4.2, -47.0, 47.0],
        [-60.0, 60.0, -4.2, 4.2],
        [-47.0, 47.0, -47.0, -41.0],
        [-47.0, 47.0, 41.0, 47.0],
        [-47.0, -41.0, -47.0, 47.0],
        [41.0, 47.0, -47.0, 47.0]
      ];
      for (const side of ['north', 'south', 'west', 'east']) {
        ugCorridors.push(this._toWorldRect(side, -10.2, 4.2, 17.8, 23.2));
        ugCorridors.push(this._toWorldRect(side, -15.5, -9.8, -10.0, 23.2));
      }
      for (const corr of ugCorridors) {
        ugSolid = this._subtractRect(ugSolid, corr);
      }
      for (const [x0, x1, z0, z1] of ugSolid) {
        this._addBox((x0 + x1) / 2, -3.25, (z0 + z1) / 2, x1 - x0, 4.5, z1 - z0, this.matConcrete, 4.0);
      }

      const boilerGeo = new THREE.CylinderGeometry(2.0, 2.0, 7.2, 16);
      boilerGeo.rotateX(Math.PI / 2);
      const ringGeo = new THREE.CylinderGeometry(2.08, 2.08, 0.35, 16);
      ringGeo.rotateX(Math.PI / 2);
      for (const bx of [-7.5, 7.5]) {
        const boiler = new THREE.Mesh(boilerGeo, this.matPipeIso);
        boiler.position.set(bx, -3.4, 0);
        const r1 = new THREE.Mesh(ringGeo, this.matPipeRed); r1.position.set(bx, -3.4, -2.0);
        const r2 = new THREE.Mesh(ringGeo, this.matPipeBlue); r2.position.set(bx, -3.4, 2.0);
        this.group.add(boiler, r1, r2);
        this.colliders.push({
          minX: bx - 2.05, maxX: bx + 2.05, minY: -5.5, maxY: -1.35, minZ: -3.65, maxZ: 3.65, isRamp: false
        });
      }

      this._addCeilingPipePair(0, -1.55, 0, 90, 'z');
      this._addCeilingPipePair(0, -1.55, 0, 110, 'x');

      const lockers = [
        [-41.4, -24, 0.35, 5.5], [-41.4, 24, 0.35, 5.5],
        [41.4, -24, 0.35, 5.5],  [41.4, 24, 0.35, 5.5],
        [-24, -41.4, 5.5, 0.35], [24, -41.4, 5.5, 0.35],
        [-24, 41.4, 5.5, 0.35],  [24, 41.4, 5.5, 0.35]
      ];
      for (const [lx, lz, lw, ld] of lockers) {
        this._addBox(lx, -3.85, lz, lw, 3.3, ld, this.matWoodSlat, 2.5);
      }

      for (const [gx, gz] of [[0, -10], [0, 10], [-24, 0], [24, 0], [-44, 0], [44, 0]]) {
        this._addVisualBox(gx, -5.47, gz, 2.2, 0.05, 2.2, this.matMetal, 1.5);
      }
      const shelterMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('SCHRON', '#2b323b', '#ffcc33', '#ffcc33')
      });
      this._addVisualBox(-59.8, -2.1, 0, 0.14, 0.75, 2.6, shelterMat, 0);
      this._addVisualBox(59.8, -2.1, 0, 0.14, 0.75, 2.6, shelterMat, 0);

      const coMat = new THREE.MeshBasicMaterial({
        map: this.tex.getStencilSignTexture('WĘZEŁ C.O.', '#252b33', '#ff6b38', '#ff6b38')
      });
      this._addVisualBox(0, -2.0, -14.9, 2.8, 0.72, 0.12, coMat, 0);
      this._addVisualBox(0, -2.0, 14.9, 2.8, 0.72, 0.12, coMat, 0);

      const tubes = [
        [0, -1.18, 0, 3.2, 0.25], [0, -1.18, -32, 0.25, 3.0], [0, -1.18, 32, 0.25, 3.0],
        [-32, -1.18, 0, 3.0, 0.25], [32, -1.18, 0, 3.0, 0.25], [-44, -1.18, -44, 2.4, 0.25],
        [44, -1.18, 44, 2.4, 0.25], [-44, -1.18, 44, 2.4, 0.25], [44, -1.18, -44, 2.4, 0.25]
      ];
      for (const [tx, ty, tz, tw, td] of tubes) {
        this._addVisualBox(tx, ty, tz, tw, 0.1, td, this.matFluorescent, 2.0);
      }
      for (const [lx, lz] of [[0, 0], [-44, -30], [44, 30], [30, -44]]) {
        const ugLight = new THREE.PointLight(0xa8dcff, 1.1, 34);
        ugLight.position.set(lx, -1.8, lz);
        this.group.add(ugLight);
      }
    }

    _addCeilingPipePair(cx, cy, cz, length, axis) {
      const geo = new THREE.CylinderGeometry(0.24, 0.24, length, 8);
      if (axis === 'z') geo.rotateX(Math.PI / 2);
      else geo.rotateZ(Math.PI / 2);

      const p1 = new THREE.Mesh(geo, this.matPipeIso);
      const p2 = new THREE.Mesh(geo, this.matPipeIso);
      if (axis === 'z') { p1.position.set(cx - 0.55, cy, cz); p2.position.set(cx + 0.55, cy, cz); }
      else { p1.position.set(cx, cy, cz - 0.55); p2.position.set(cx, cy, cz + 0.55); }
      this.group.add(p1, p2);

      const bandGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.6, 8);
      if (axis === 'z') bandGeo.rotateX(Math.PI / 2);
      else bandGeo.rotateZ(Math.PI / 2);

      for (let d = -length / 2 + 10; d <= length / 2 - 10; d += 14) {
        const b1 = new THREE.Mesh(bandGeo, this.matPipeRed);
        const b2 = new THREE.Mesh(bandGeo, this.matPipeBlue);
        if (axis === 'z') { b1.position.set(cx - 0.55, cy, cz + d); b2.position.set(cx + 0.55, cy, cz + d); }
        else { b1.position.set(cx + d, cy, cz - 0.55); b2.position.set(cx + d, cy, cz + 0.55); }
        this.group.add(b1, b2);
      }
    }

    _createRuneMat(rx, ry) {
      const mapClone = this.runeTexData.map.clone();
      mapClone.wrapS = THREE.RepeatWrapping; mapClone.wrapT = THREE.RepeatWrapping;
      mapClone.repeat.set(rx, ry); mapClone.needsUpdate = true;

      const emissiveClone = this.runeTexData.emissiveMap.clone();
      emissiveClone.wrapS = THREE.RepeatWrapping; emissiveClone.wrapT = THREE.RepeatWrapping;
      emissiveClone.repeat.set(rx, ry); emissiveClone.needsUpdate = true;

      return new THREE.MeshStandardMaterial({
        map: mapClone, emissiveMap: emissiveClone,
        emissive: new THREE.Color(0xc77dff), emissiveIntensity: 1.45
      });
    }

    _addVisualPlate(x, y, z, w, d, mat) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
      plate.position.set(x, y, z);
      plate.receiveShadow = true;
      this.group.add(plate);
    }

    _addVisualBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (mat && mat.map && tileMeters > 0) this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    }

    _addBox(x, y, z, w, h, d, mat, tileMeters = 4.0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      this._applyBoxUV(geo, w, h, d, mat, tileMeters);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2,
        isRamp: false
      });
      return mesh;
    }

    _addRampZ(centerX, yLow, yHigh, centerZ, width, length, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        geo.rotateY(-Math.PI / 2);
        this._scaleExtrudeUV(geo, this.matConcrete, 4.0);
        const mesh = new THREE.Mesh(geo, this.matConcrete);
        mesh.position.set(centerX + width / 2, yLow, centerZ);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.group.add(mesh);
      }

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.36 : 0.16;
      const deckGeo = new THREE.BoxGeometry(width + 0.04, deckH, hyp);
      this._applyBoxUV(deckGeo, width + 0.04, deckH, hyp, mat, 4.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.04), centerZ);
      deck.rotation.x = dir > 0 ? -angle : angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: centerX - width / 2, maxX: centerX + width / 2,
        minY: yLow, maxY: yHigh,
        minZ: centerZ - length / 2, maxZ: centerZ + length / 2,
        isRamp: true, openUnderneath, rampAxis: 'z', rampDir: dir
      });
    }

    _addRampX(centerX, yLow, yHigh, centerZ, length, width, dir, mat, openUnderneath = false) {
      const h = yHigh - yLow;
      if (!openUnderneath) {
        const shape = new THREE.Shape();
        shape.moveTo(-length / 2, 0);
        shape.lineTo(length / 2, 0);
        shape.lineTo(dir > 0 ? length / 2 : -length / 2, h);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
        this._scaleExtrudeUV(geo, this.matConcrete, 4.0);
        const mesh = new THREE.Mesh(geo, this.matConcrete);
        mesh.position.set(centerX, yLow, centerZ - width / 2);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.group.add(mesh);
      }

      const angle = Math.atan2(h, length);
      const hyp = Math.hypot(length, h);
      const deckH = openUnderneath ? 0.36 : 0.16;
      const deckGeo = new THREE.BoxGeometry(hyp, deckH, width + 0.04);
      this._applyBoxUV(deckGeo, hyp, deckH, width + 0.04, mat, 4.0);
      const deck = new THREE.Mesh(deckGeo, mat);
      deck.position.set(centerX, (yLow + yHigh) / 2 - (openUnderneath ? 0.14 : 0.04), centerZ);
      deck.rotation.z = dir > 0 ? angle : -angle;
      deck.receiveShadow = true;
      this.group.add(deck);

      this.colliders.push({
        minX: centerX - length / 2, maxX: centerX + length / 2,
        minY: yLow, maxY: yHigh,
        minZ: centerZ - width / 2, maxZ: centerZ + width / 2,
        isRamp: true, openUnderneath, rampAxis: 'x', rampDir: dir
      });
    }

    _addJumpPad(x, y, z, boostY, boostX = 0, boostZ = 0, borderHex = '#ff9914', arrowHex = '#ffcc55') {
      const isVertical = Math.hypot(boostX, boostZ) < 0.1;
      const tex = this.tex.getJumpPadTexture(borderHex, arrowHex, isVertical);
      const padGroup = new THREE.Group();
      padGroup.position.set(x, y, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.58, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0x2b313a, metalness: 0.65, roughness: 0.45 })
      );
      padGroup.add(base);

      const discGeo = new THREE.CircleGeometry(1.32, 20);
      discGeo.rotateX(-Math.PI / 2);
      discGeo.rotateY(Math.PI);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex }));
      disc.position.y = 0.10;
      padGroup.add(disc);

      if (!isVertical) {
        const tipGeo = new THREE.ConeGeometry(0.26, 0.5, 4);
        tipGeo.rotateX(Math.PI / 2);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshBasicMaterial({ color: arrowHex }));
        tip.position.set(0, 0.24, 1.25);
        padGroup.add(tip);
        padGroup.rotation.y = Math.atan2(boostX, boostZ);
      }

      this.group.add(padGroup);
      this.jumpPads.push({ x, y, z, radius: 1.5, boostY, boostX, boostZ });
    }

    _addTeleporter(x, y, z, dest) {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.24, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x333c47, metalness: 0.78, roughness: 0.35 })
      );
      gate.position.set(x, y + 1.6, z);
      gate.rotation.y = Math.PI / 2;
      this.group.add(gate);

      const portal = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshBasicMaterial({ color: 0x9b4dff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      portal.position.set(x, y + 1.6, z);
      portal.rotation.y = Math.PI / 2;
      this.group.add(portal);

      const light = new THREE.PointLight(0x9b4dff, 1.5, 14);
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
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.group.add(mesh);
      this.barrels.push({ mesh, pos: new THREE.Vector3(x, y + 0.75, z), hp: 30, alive: true, respawnTimer: 0 });
    }

    _findPickupFloorY(pos) {
      let bestY = -Infinity;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (c.isRamp) continue;
        if (pos.x >= c.minX && pos.x <= c.maxX && pos.z >= c.minZ && pos.z <= c.maxZ) {
          if (c.maxY <= pos.y + 0.05 && c.maxY > bestY) {
            bestY = c.maxY;
          }
        }
      }
      return bestY > -Infinity ? (bestY + 0.05) : (pos.y - 0.75);
    }

    _addPickup(type, value, pos) {
      const floorY = this._findPickupFloorY(pos);
      const vis = this.tex.createPickupVisual(type, value, pos, floorY);
      this.group.add(vis.mesh, vis.padRing);
      this.pickups.push({
        mesh: vis.mesh,
        padRing: vis.padRing,
        padMat: vis.padMat,
        labelSprite: vis.labelSprite,
        spinParts: vis.spinParts,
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
      ctx.fillStyle = '#181c22';
      ctx.fillRect(0, 0, w, w);

      // Obszary błotnisto-trawiaste
      ctx.fillStyle = 'rgba(72, 64, 44, 0.55)';
      ctx.fillRect((half + 17) * scale, (half + 2) * scale, 15 * scale, 16 * scale);
      ctx.fillRect((half - 31) * scale, (half - 10) * scale, 13 * scale, 16 * scale);
      ctx.fillRect((half - 42) * scale, (half - 41) * scale, 15 * scale, 13 * scale);
      ctx.fillRect((half - 45) * scale, (half + 15) * scale, 12 * scale, 20 * scale);
      ctx.fillRect((half + 26) * scale, (half - 37) * scale, 15 * scale, 17 * scale);
      ctx.fillRect((half + 13) * scale, (half + 28) * scale, 15 * scale, 13 * scale);

      ctx.fillStyle = '#4c545e';
      ctx.fillRect((half - 36) * scale, (half - 78) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 36) * scale, (half + 54) * scale, 72 * scale, 24 * scale);
      ctx.fillRect((half - 78) * scale, (half - 36) * scale, 24 * scale, 72 * scale);
      ctx.fillRect((half + 54) * scale, (half - 36) * scale, 24 * scale, 72 * scale);

      ctx.fillStyle = '#39404a';
      ctx.fillRect((half - 64) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half - 64) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half - 64) * scale, (half + 52) * scale, 12 * scale, 12 * scale);
      ctx.fillRect((half + 52) * scale, (half + 52) * scale, 12 * scale, 12 * scale);

      ctx.fillStyle = '#ffaa38';
      ctx.fillRect((half + 3.5) * scale, (half - 54) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 11.5) * scale, (half + 50.2) * scale, 8 * scale, 3.8 * scale);
      ctx.fillRect((half - 54) * scale, (half - 11.5) * scale, 3.8 * scale, 8 * scale);
      ctx.fillRect((half + 50.2) * scale, (half + 3.5) * scale, 3.8 * scale, 8 * scale);

      ctx.strokeStyle = 'rgba(85, 175, 235, 0.55)';
      ctx.lineWidth = Math.max(1.5, 4 * scale);
      ctx.strokeRect((half - 44) * scale, (half - 44) * scale, 88 * scale, 88 * scale);
      ctx.beginPath();
      ctx.moveTo((half - 56) * scale, half * scale); ctx.lineTo((half + 56) * scale, half * scale);
      ctx.moveTo(half * scale, (half - 44) * scale); ctx.lineTo(half * scale, (half + 44) * scale);
      ctx.stroke();

      ctx.fillStyle = '#2d6c9e';
      ctx.fillRect((half + 18.2) * scale, (half - 22.3) * scale, 7.5 * scale, 4.6 * scale);
      ctx.fillStyle = '#6c727a';
      ctx.fillRect((half - 35.2) * scale, (half + 25.0) * scale, 6.5 * scale, 18.0 * scale);
      ctx.fillRect((half - 31.2) * scale, (half - 31.2) * scale, 6.4 * scale, 6.4 * scale);
      ctx.fillRect((half + 23.9) * scale, (half + 22.7) * scale, 8.2 * scale, 6.6 * scale);
      ctx.fillStyle = '#7b828c';
      ctx.fillRect((half - 7) * scale, (half - 7) * scale, 14 * scale, 14 * scale);

      ctx.fillStyle = '#3c804c';
      ctx.fillRect((half + 30.7) * scale, (half - 41.2) * scale, 8.6 * scale, 4.4 * scale);
      ctx.fillRect((half - 46.7) * scale, (half + 12.7) * scale, 4.4 * scale, 8.6 * scale);

      // Boisko NE (klatka)
      ctx.strokeStyle = 'rgba(220, 224, 215, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect((half + 48) * scale, (half - 72) * scale, 24 * scale, 24 * scale);
      // Skład budowlany NW, najazd SW, rury C.O. SE oraz rakieta na placu zabaw
      ctx.fillStyle = '#75685d';
      ctx.fillRect((half - 73) * scale, (half - 73) * scale, 12 * scale, 12 * scale);
      ctx.fillStyle = '#8c5a3c';
      ctx.fillRect((half - 76) * scale, (half - 55) * scale, 5.8 * scale, 2.6 * scale);
      ctx.fillRect((half - 61) * scale, (half + 56.5) * scale, 14 * scale, 3 * scale);
      ctx.fillRect((half + 70) * scale, (half + 51.5) * scale, 6.2 * scale, 5.6 * scale);
      ctx.fillStyle = '#c94332';
      ctx.beginPath();
      ctx.arc((half + 16.5) * scale, (half + 6.2) * scale, Math.max(2, 1.8 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    update(dt, time, camPos = null, particles = null, audio = null, onCarExplode = null) {
      // Subtelne migotanie lamp sodowych (pomiń rozbite oprawy!)
      for (const n of this.neonLights) {
        if (n.broken) {
          n.light.intensity = 0;
        } else {
          n.light.intensity = n.baseIntensity + Math.sin(time * 5.2 + n.phase) * 0.14;
        }
      }
      // Płonące samochody — animacja ognia, iskry i samoczynny wybuch po kilku sekundach
      for (let i = this.burningCars.length - 1; i >= 0; i--) {
        const car = this.burningCars[i];
        if (!car.alive || car.state !== 'burning') {
          this.burningCars.splice(i, 1);
          continue;
        }
        car.burnTimer -= dt;
        if (car.fireMesh) {
          car.fireMesh.scale.set(
            0.85 + Math.sin(time * 22 + i) * 0.25,
            0.85 + Math.cos(time * 18 + i) * 0.35,
            0.85 + Math.sin(time * 20 + i) * 0.25
          );
        }
        car.smokeAcc += dt;
        if (car.smokeAcc >= 0.14) {
          car.smokeAcc = 0;
          if (particles && particles.spawnBurst) {
            particles.spawnBurst(car.pos.clone().add(new THREE.Vector3(0, 0.7, 0)), 0xff6b18, 3, 4.2);
          }
        }
        if (car.burnTimer <= 0) {
          this._explodeCar(car, particles, audio, onCarExplode);
          this.burningCars.splice(i, 1);
        }
      }
      // Delikatne bujanie dwóch huśtawek na wieczornym wietrze
      for (const sw of this.swingPivots) {
        sw.pivot.rotation.x = Math.sin(time * 1.35 + sw.phase) * sw.amp;
      }
      // Powolne pulsowanie czerwonych świateł lotniczych na dachach bloków
      for (const rb of this.roofBeacons) {
        rb.mesh.visible = Math.sin(time * 2.4 + rb.phase) > -0.25;
      }
      // Unoszące się obłoki pary z kratek i rur ciepłowniczych
      for (let i = 0; i < this.steamPuffs.length; i++) {
        const s = this.steamPuffs[i];
        s.phase = (s.phase + dt * s.speed) % 1.0;
        const p = s.phase;
        s.sprite.position.set(
          s.baseX + s.driftX * p + Math.sin(time * 1.4 + i) * 0.18 * p,
          s.baseY + p * s.maxH,
          s.baseZ + s.driftZ * p + Math.cos(time * 1.2 + i) * 0.18 * p
        );
        const sc = s.baseScale * (0.55 + p * 1.65);
        s.sprite.scale.set(sc, sc, 1);
        const fadeIn = Math.min(1, p * 4.0);
        const fadeOut = Math.max(0, 1 - p);
        s.mat.opacity = fadeIn * fadeOut * 0.42;
      }
      for (const tp of this.teleporters) {
        tp.portal.rotation.z = time * 2.2;
      }
      this.tex.updatePickups(this.pickups, dt, time, camPos);
      for (const b of this.barrels) {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) { b.alive = true; b.hp = 30; b.mesh.visible = true; }
        }
      }
    }
  }

  Quake.MapBlokowisko = MapBlokowisko;
})();
