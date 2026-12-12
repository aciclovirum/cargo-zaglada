(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // MODUŁ STEROWANIA DOTYKOWEGO (TELEFONY / TABLETY) + OPCJONALNY AUTO-FIRE
  // Ładowany automatycznie przez js/main.js (bez zmian w index.html)
  // =========================================================
  class MobileControls {
    constructor(game) {
      this.game = game;

      // Wykrywanie ekranu dotykowego (telefony, tablety, urządzenia hybrydowe)
      this.isTouchDevice = Boolean(
        ('ontouchstart' in window) ||
        (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
      );

      // Tryb: 'auto' (domyślnie na ekranach dotykowych), 'on' (zawsze), 'off' (wyłączone)
      const savedMode = localStorage.getItem('cargo_touch_mode');
      this.mode = (savedMode === 'on' || savedMode === 'off' || savedMode === 'auto') ? savedMode : 'auto';
      this.enabled = this._computeEnabled();

      // Opcjonalny Auto-Fire (DOMYŚLNIE WYŁĄCZONY — gracz włącza jako opcję w menu lub na HUD!)
      const savedAuto = localStorage.getItem('cargo_autofire');
      this.autoFire = savedAuto === 'true';

      // Czułość rozglądania dotykiem
      const savedSens = parseFloat(localStorage.getItem('cargo_touch_sens'));
      this.touchSensitivity = Number.isFinite(savedSens)
        ? THREE.MathUtils.clamp(savedSens, 0.3, 3.0)
        : 1.2;

      // Stan wejścia analogowego i przycisków (czytany co klatkę przez Game)
      this.state = {
        moveX: 0,           // -1..1 (prawo = +1)
        moveY: 0,           // -1..1 (przód = +1)
        autoSprint: false,  // pełne wychylenie gałki w przód
        firing: false,
        altFiring: false,
        jumping: false,
        scoreboardOpen: false
      };

      // Śledzenie wielu palców jednocześnie (multi-touch)
      this._moveTouchId = null;
      this._moveOriginX = 0;
      this._moveOriginY = 0;
      this._joyMaxR = 54;

      this._lookTouchId = null;
      this._lookLastX = 0;
      this._lookLastY = 0;

      this._fireTouchId = null;
      this._fireLastX = 0;
      this._fireLastY = 0;

      this._altTouchId = null;
      this._jumpTouchId = null;

      this._autoFireHoldTimer = 0;
      this._portraitDismissed = false;
      this._activeSlotCache = -1;

      this._injectStyles();
      this._buildDOM();
      this._bindTouchEvents();
      this._applyBodyState();
      this._checkOrientation();
    }

    _computeEnabled() {
      if (this.mode === 'on') return true;
      if (this.mode === 'off') return false;
      return this.isTouchDevice;
    }

    isActive() {
      return this.enabled;
    }

    setMode(mode) {
      if (mode !== 'auto' && mode !== 'on' && mode !== 'off') return;
      this.mode = mode;
      this.enabled = this._computeEnabled();
      try { localStorage.setItem('cargo_touch_mode', mode); } catch (e) {}
      this.resetInput();
      this._applyBodyState();
      this.updateVisibility();
    }

    setAutoFire(flag) {
      this.autoFire = Boolean(flag);
      try { localStorage.setItem('cargo_autofire', String(this.autoFire)); } catch (e) {}
      this._syncAutoFireUI();
      if (this.game && this.game.isPlaying && !this.game.paused && this.game._showPickupToast) {
        this.game._showPickupToast(
          this.autoFire ? 'AUTO-FIRE: WŁĄCZONY' : 'AUTO-FIRE: WYŁĄCZONY',
          this.autoFire ? '#66ff99' : '#9ab0c9'
        );
      }
    }

    setTouchSensitivity(val) {
      const v = parseFloat(val);
      if (!Number.isFinite(v)) return;
      this.touchSensitivity = THREE.MathUtils.clamp(v, 0.3, 3.0);
      try { localStorage.setItem('cargo_touch_sens', this.touchSensitivity.toFixed(2)); } catch (e) {}
    }

    resetInput() {
      this._moveTouchId = null;
      this._lookTouchId = null;
      this._fireTouchId = null;
      this._altTouchId = null;
      this._jumpTouchId = null;
      this._autoFireHoldTimer = 0;
      this.state.moveX = 0;
      this.state.moveY = 0;
      this.state.autoSprint = false;
      this.state.firing = false;
      this.state.altFiring = false;
      this.state.jumping = false;
      if (this.game && this.game.weapons && this.game.weapons.setZoom) {
        this.game.weapons.setZoom(false);
      }
      if (this._joyBase) {
        this._joyBase.classList.remove('active', 'sprinting');
        this._joyKnob.style.transform = 'translate(-50%, -50%)';
      }
      if (this._btnFire) this._btnFire.classList.remove('pressed');
      if (this._btnAlt) this._btnAlt.classList.remove('pressed');
      if (this._btnJump) this._btnJump.classList.remove('pressed');
    }

    _applyBodyState() {
      document.body.classList.toggle('cz-touch-active', this.enabled);
      if (this.game && this.game.canvas) {
        this.game.canvas.style.touchAction = this.enabled ? 'none' : '';
      }
      this._syncAutoFireUI();
    }

    _syncAutoFireUI() {
      const cb = document.getElementById('opt-autofire');
      if (cb && cb.checked !== this.autoFire) cb.checked = this.autoFire;
      if (this._btnAuto) {
        this._btnAuto.classList.toggle('on', this.autoFire);
        this._btnAuto.textContent = this.autoFire ? 'AUTO: WŁ' : 'AUTO: WYŁ';
      }
    }

    // =========================================================
    // OPCJONALNY AUTO-FIRE (STRZAŁ GDY WRÓG / BOT / GRACZ JEST NA CELOWNIKU)
    // =========================================================
    shouldAutoFire(dt, eyePos, forward, targets) {
      if (!this.autoFire) {
        this._autoFireHoldTimer = 0;
        return false;
      }
      const g = this.game;
      if (!g || !g.weapons || !g.player || !g.player.alive) return false;
      if (!targets || targets.length === 0) {
        this._autoFireHoldTimer = Math.max(0, this._autoFireHoldTimer - dt);
        return false;
      }

      const role = g.weapons.slotRoles ? g.weapons.slotRoles[g.weapons.currentSlot] : 'machinegun';
      const maxRange = role === 'shotgun' ? 32.0 : (role === 'rail' ? 140.0 : 95.0);

      // Sprawdź odległość do pierwszej przeszkody (ściany/drzewa), aby NIE strzelać przez ściany!
      const wall = g.weapons._raycastWorld ? g.weapons._raycastWorld(eyePos, forward, maxRange) : { dist: maxRange };
      const maxDist = Math.min(maxRange, wall.dist);

      // Szukaj wyłącznie żywych przeciwników bojowych (wrogowie Solo, Boty Skirmish, gracze Turnieju)
      // Ignorujemy szyby, lampy, auta i beczki, żeby Auto-Fire nie marnował amunicji ani nie wysadzał gracza
      let lockedTarget = null;
      let bestDist = maxDist;
      const aimPad = (role === 'rail') ? 1.05 : 1.32;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t || !t.alive || !t.pos) continue;
        if (t.kind !== 'enemy' && t.kind !== 'bot' && t.kind !== 'player') continue;

        const ocX = t.pos.x - eyePos.x;
        const ocY = t.pos.y - eyePos.y;
        const ocZ = t.pos.z - eyePos.z;
        const proj = ocX * forward.x + ocY * forward.y + ocZ * forward.z;
        if (proj < 0.8 || proj >= bestDist) continue;

        const perpSq = (ocX * ocX + ocY * ocY + ocZ * ocZ) - proj * proj;
        const hitR = (t.radius || 0.72) * aimPad + Math.min(0.32, proj * 0.012);
        if (perpSq <= hitR * hitR) {
          bestDist = proj;
          lockedTarget = t;
        }
      }

      // Bezpieczeństwo dla Wyrzutni Rakiet: nie strzelaj z bliska (< 3.8 m), chyba że gracz ma perk Saper
      if (lockedTarget && role === 'rocket') {
        const noSelfDmg = g.weapons.perkMods && g.weapons.perkMods.noSelfBlastDamage;
        if (!noSelfDmg && bestDist < 3.8) {
          lockedTarget = null;
        }
      }

      if (lockedTarget) {
        this._autoFireHoldTimer = 0.11;
        return true;
      }
      if (this._autoFireHoldTimer > 0) {
        this._autoFireHoldTimer = Math.max(0, this._autoFireHoldTimer - dt);
        return this._autoFireHoldTimer > 0;
      }
      return false;
    }

    // =========================================================
    // BUDOWA NAKŁADKI DOTYKOWEJ (HUD MULTI-TOUCH)
    // =========================================================
    _buildDOM() {
      if (document.getElementById('cz-mobile-hud')) return;

      const root = document.createElement('div');
      root.id = 'cz-mobile-hud';
      root.innerHTML = `
        <div id="cz-touch-left-zone" class="cz-touch-zone left">
          <div id="cz-joy-base" class="cz-joy-base">
            <div class="cz-joy-ring-sprint"></div>
            <div id="cz-joy-knob" class="cz-joy-knob"></div>
          </div>
        </div>
        <div id="cz-touch-right-zone" class="cz-touch-zone right"></div>

        <div class="cz-mob-topbar">
          <button type="button" id="cz-mob-menu" class="cz-mob-pill">⏸ MENU</button>
          <button type="button" id="cz-mob-full" class="cz-mob-pill">⛶ PEŁNY</button>
          <button type="button" id="cz-mob-auto" class="cz-mob-pill">AUTO: WYŁ</button>
          <button type="button" id="cz-mob-flash" class="cz-mob-pill">🔦</button>
          <button type="button" id="cz-mob-cam" class="cz-mob-pill">👁 3.OS</button>
          <button type="button" id="cz-mob-tab" class="cz-mob-pill">📊</button>
        </div>

        <div class="cz-mob-actions">
          <button type="button" id="cz-mob-fire" class="cz-mob-btn fire">🔥<span>OGIEŃ</span></button>
          <button type="button" id="cz-mob-alt" class="cz-mob-btn alt">ALT<span>PPM</span></button>
          <button type="button" id="cz-mob-jump" class="cz-mob-btn jump">⬆<span>SKOK</span></button>
          <button type="button" id="cz-mob-dash" class="cz-mob-btn dash">💨<span>DASH</span></button>
          <button type="button" id="cz-mob-crouch" class="cz-mob-btn crouch">⬇<span>KUC</span></button>
        </div>

        <div class="cz-mob-weapons" id="cz-mob-weapons">
          <button type="button" class="cz-mob-wbtn" data-slot="1"><b>1</b><span>KM</span></button>
          <button type="button" class="cz-mob-wbtn" data-slot="2"><b>2</b><span>STRZ</span></button>
          <button type="button" class="cz-mob-wbtn" data-slot="3"><b>3</b><span>RAK</span></button>
          <button type="button" class="cz-mob-wbtn" data-slot="4"><b>4</b><span>RAIL</span></button>
          <button type="button" class="cz-mob-wbtn" data-slot="5"><b>5</b><span>PLZ</span></button>
        </div>

        <div id="cz-portrait-hint" class="cz-portrait-hint">
          <span>📱 Obróć telefon poziomo, aby grać wygodniej</span>
          <button type="button" id="cz-portrait-close">✕</button>
        </div>
      `;
      document.body.appendChild(root);

      this.root = root;
      this._leftZone = root.querySelector('#cz-touch-left-zone');
      this._rightZone = root.querySelector('#cz-touch-right-zone');
      this._joyBase = root.querySelector('#cz-joy-base');
      this._joyKnob = root.querySelector('#cz-joy-knob');

      this._btnMenu = root.querySelector('#cz-mob-menu');
      this._btnFull = root.querySelector('#cz-mob-full');
      this._btnAuto = root.querySelector('#cz-mob-auto');
      this._btnFlash = root.querySelector('#cz-mob-flash');
      this._btnCam = root.querySelector('#cz-mob-cam');
      this._btnTab = root.querySelector('#cz-mob-tab');

      this._btnFire = root.querySelector('#cz-mob-fire');
      this._btnAlt = root.querySelector('#cz-mob-alt');
      this._btnJump = root.querySelector('#cz-mob-jump');
      this._btnDash = root.querySelector('#cz-mob-dash');
      this._btnCrouch = root.querySelector('#cz-mob-crouch');

      this._weaponBtns = Array.from(root.querySelectorAll('.cz-mob-wbtn'));
      this._portraitHint = root.querySelector('#cz-portrait-hint');
      root.querySelector('#cz-portrait-close').addEventListener('click', () => {
        this._portraitDismissed = true;
        this._portraitHint.classList.remove('show');
      });
    }

    _canControl() {
      const g = this.game;
      return Boolean(this.enabled && g && g.isPlaying && !g.paused && !g.roundOver && !g.perkChoosing);
    }

    _applyLookDelta(dx, dy) {
      const g = this.game;
      if (!g || !g.player || !this._canControl()) return;
      const zoomScale = (g.weapons && g.weapons.zoomFactor) ? (1 - g.weapons.zoomFactor * 0.55) : 1.0;
      const factor = 0.0052 * this.touchSensitivity * zoomScale;
      g.player.yaw -= dx * factor;
      g.player.pitch = THREE.MathUtils.clamp(
        g.player.pitch - dy * factor,
        -Math.PI * 0.46,
        Math.PI * 0.46
      );
    }

    _updateJoystick(clientX, clientY) {
      const dx = clientX - this._moveOriginX;
      const dy = clientY - this._moveOriginY;
      const dist = Math.hypot(dx, dy);
      const maxR = this._joyMaxR;
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;

      this._joyKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;

      const normX = kx / maxR;
      const normY = -ky / maxR; // w górę = +1 (przód)
      const mag = Math.hypot(normX, normY);
      if (mag < 0.12) {
        this.state.moveX = 0;
        this.state.moveY = 0;
        this.state.autoSprint = false;
      } else {
        this.state.moveX = normX;
        this.state.moveY = normY;
        this.state.autoSprint = (mag > 0.84 && normY > 0.45);
      }
      this._joyBase.classList.toggle('sprinting', this.state.autoSprint);
    }

    _bindTouchEvents() {
      const opts = { passive: false };

      // 1) LEWA STREFA — Pływający wirtualny joystick
      this._leftZone.addEventListener('touchstart', (e) => {
        if (!this._canControl()) return;
        e.preventDefault();
        if (this.game.audio && this.game.audio.init) this.game.audio.init();
        if (this._moveTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this._moveTouchId = t.identifier;
        const rect = this._leftZone.getBoundingClientRect();
        const pad = 64;
        this._moveOriginX = THREE.MathUtils.clamp(t.clientX, rect.left + pad, rect.right - pad);
        this._moveOriginY = THREE.MathUtils.clamp(t.clientY, rect.top + pad, rect.bottom - pad);
        this._joyBase.style.left = `${this._moveOriginX - rect.left}px`;
        this._joyBase.style.top = `${this._moveOriginY - rect.top}px`;
        this._joyBase.classList.add('active');
        this._updateJoystick(t.clientX, t.clientY);
      }, opts);

      this._leftZone.addEventListener('touchmove', (e) => {
        if (this._moveTouchId === null) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this._moveTouchId) {
            this._updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      }, opts);

      const endMove = (e) => {
        if (this._moveTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._moveTouchId) {
            this._moveTouchId = null;
            this.state.moveX = 0;
            this.state.moveY = 0;
            this.state.autoSprint = false;
            this._joyBase.classList.remove('active', 'sprinting');
            this._joyKnob.style.transform = 'translate(-50%, -50%)';
            break;
          }
        }
      };
      this._leftZone.addEventListener('touchend', endMove, opts);
      this._leftZone.addEventListener('touchcancel', endMove, opts);

      // 2) PRAWA STREFA — Rozglądanie się i celowanie palcem
      this._rightZone.addEventListener('touchstart', (e) => {
        if (!this._canControl()) return;
        e.preventDefault();
        if (this.game.audio && this.game.audio.init) this.game.audio.init();
        if (this._lookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this._lookTouchId = t.identifier;
        this._lookLastX = t.clientX;
        this._lookLastY = t.clientY;
      }, opts);

      this._rightZone.addEventListener('touchmove', (e) => {
        if (this._lookTouchId === null) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this._lookTouchId) {
            this._applyLookDelta(t.clientX - this._lookLastX, t.clientY - this._lookLastY);
            this._lookLastX = t.clientX;
            this._lookLastY = t.clientY;
            break;
          }
        }
      }, opts);

      const endLook = (e) => {
        if (this._lookTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._lookTouchId) {
            this._lookTouchId = null;
            break;
          }
        }
      };
      this._rightZone.addEventListener('touchend', endLook, opts);
      this._rightZone.addEventListener('touchcancel', endLook, opts);

      // 3) PRZYCISK OGIEŃ — przytrzymaj i jednocześnie przesuwaj kciukiem, żeby celować w trakcie strzelania!
      this._btnFire.addEventListener('touchstart', (e) => {
        if (!this._canControl()) return;
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t) return;
        this._fireTouchId = t.identifier;
        this._fireLastX = t.clientX;
        this._fireLastY = t.clientY;
        this.state.firing = true;
        this._btnFire.classList.add('pressed');
      }, opts);

      this._btnFire.addEventListener('touchmove', (e) => {
        if (this._fireTouchId === null) return;
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this._fireTouchId) {
            this._applyLookDelta(t.clientX - this._fireLastX, t.clientY - this._fireLastY);
            this._fireLastX = t.clientX;
            this._fireLastY = t.clientY;
            break;
          }
        }
      }, opts);

      const endFire = (e) => {
        if (this._fireTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._fireTouchId) {
            this._fireTouchId = null;
            this.state.firing = false;
            this._btnFire.classList.remove('pressed');
            break;
          }
        }
      };
      this._btnFire.addEventListener('touchend', endFire, opts);
      this._btnFire.addEventListener('touchcancel', endFire, opts);

      // 4) PRZYCISK ALT-FIRE / ZOOM (PPM)
      this._btnAlt.addEventListener('touchstart', (e) => {
        if (!this._canControl()) return;
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t) return;
        this._altTouchId = t.identifier;
        this.state.altFiring = true;
        this._btnAlt.classList.add('pressed');
        if (this.game.triggerAltFire) this.game.triggerAltFire();
      }, opts);

      const endAlt = (e) => {
        if (this._altTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._altTouchId) {
            this._altTouchId = null;
            this.state.altFiring = false;
            this._btnAlt.classList.remove('pressed');
            if (this.game && this.game.weapons && this.game.weapons.setZoom) {
              this.game.weapons.setZoom(false);
            }
            break;
          }
        }
      };
      this._btnAlt.addEventListener('touchend', endAlt, opts);
      this._btnAlt.addEventListener('touchcancel', endAlt, opts);

      // 5) SKOK (wspiera Podwójny Skok w powietrzu i Bunny-Hop!)
      this._btnJump.addEventListener('touchstart', (e) => {
        if (!this._canControl()) return;
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t) return;
        this._jumpTouchId = t.identifier;
        this.state.jumping = true;
        this._btnJump.classList.add('pressed');
        if (this.game.triggerAirJump) this.game.triggerAirJump();
      }, opts);

      const endJump = (e) => {
        if (this._jumpTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._jumpTouchId) {
            this._jumpTouchId = null;
            this.state.jumping = false;
            this._btnJump.classList.remove('pressed');
            break;
          }
        }
      };
      this._btnJump.addEventListener('touchend', endJump, opts);
      this._btnJump.addEventListener('touchcancel', endJump, opts);

      // 6) DASH, KUCANIE (przełącznik)
      const bindTap = (el, fn) => {
        el.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          el.classList.add('pressed');
          fn();
        }, opts);
        el.addEventListener('touchend', () => el.classList.remove('pressed'), opts);
        el.addEventListener('touchcancel', () => el.classList.remove('pressed'), opts);
        el.addEventListener('click', (e) => {
          // Wsparcie także przy testowaniu myszką w trybie "Sterowanie dotykowe: Włączone"
          if (e.detail > 0) {
            e.preventDefault();
            e.stopPropagation();
            fn();
          }
        });
      };

      bindTap(this._btnDash, () => {
        if (this._canControl() && this.game.player.alive && this.game._triggerDash) {
          this.game._triggerDash();
        }
      });

      bindTap(this._btnCrouch, () => {
        if (this._canControl() && this.game.player.alive) {
          this.game.player.crouchToggle = !this.game.player.crouchToggle;
          this._btnCrouch.classList.toggle('active-toggle', this.game.player.crouchToggle);
        }
      });

      // 7) GÓRNY PASEK NARZĘDZIOWY (MENU, PEŁNY EKRAN, AUTO-FIRE, LATARKA, 3.OS, TABELA)
      bindTap(this._btnMenu, () => {
        if (this.game && this.game.openPauseMenu) this.game.openPauseMenu();
      });

      bindTap(this._btnFull, () => this._toggleFullscreen());

      bindTap(this._btnAuto, () => this.setAutoFire(!this.autoFire));

      bindTap(this._btnFlash, () => {
        if (this._canControl() && this.game._toggleFlashlight) this.game._toggleFlashlight();
      });

      bindTap(this._btnCam, () => {
        if (this._canControl() && this.game._toggleThirdPerson) this.game._toggleThirdPerson();
      });

      bindTap(this._btnTab, () => {
        this.state.scoreboardOpen = !this.state.scoreboardOpen;
        const sb = document.getElementById('scoreboard');
        if (sb) sb.classList.toggle('hidden', !this.state.scoreboardOpen);
        this._btnTab.classList.toggle('on', this.state.scoreboardOpen);
      });

      // 8) PASEK WYBORU BRONI 1-5
      this._weaponBtns.forEach((btn) => {
        const slot = Number(btn.dataset.slot);
        bindTap(btn, () => {
          if (!this._canControl() || !this.game.weapons) return;
          this.game.weapons.selectWeapon(slot);
          if (this.game._updateWeaponUI) this.game._updateWeaponUI();
        });
      });

      window.addEventListener('resize', () => this._checkOrientation());
      window.addEventListener('orientationchange', () => setTimeout(() => this._checkOrientation(), 150));
    }

    _toggleFullscreen() {
      try {
        if (!document.fullscreenElement) {
          const el = document.documentElement;
          const req = el.requestFullscreen || el.webkitRequestFullscreen;
          if (req) {
            const p = req.call(el);
            if (p && p.then) {
              p.then(() => {
                if (screen.orientation && screen.orientation.lock) {
                  screen.orientation.lock('landscape').catch(() => {});
                }
              }).catch(() => {});
            }
          }
        } else {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) ex.call(document);
        }
      } catch (e) {}
    }

    _checkOrientation() {
      if (!this._portraitHint) return;
      const isPortrait = window.innerHeight > window.innerWidth;
      const show = this.enabled && isPortrait && !this._portraitDismissed && this._canControl();
      this._portraitHint.classList.toggle('show', show);
    }

    updateVisibility() {
      if (!this.root) return;
      const show = this._canControl();
      this.root.style.display = show ? 'block' : 'none';
      if (!show) {
        this.resetInput();
        if (this.state.scoreboardOpen) {
          this.state.scoreboardOpen = false;
          const sb = document.getElementById('scoreboard');
          if (sb) sb.classList.add('hidden');
          if (this._btnTab) this._btnTab.classList.remove('on');
        }
      }
      this._checkOrientation();
    }

    update() {
      this.updateVisibility();
      if (!this._canControl() || !this.game) return;

      // Podświetlenie aktywnej broni, latarki, kucania i kamery 3. osoby
      const slot = this.game.weapons ? this.game.weapons.currentSlot : 1;
      if (slot !== this._activeSlotCache) {
        this._activeSlotCache = slot;
        this._weaponBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.slot) === slot));
      }
      if (this._btnCrouch && this.game.player) {
        this._btnCrouch.classList.toggle('active-toggle', Boolean(this.game.player.crouching));
      }
      if (this._btnFlash) {
        this._btnFlash.classList.toggle('on', Boolean(this.game.flashlightOn));
      }
      if (this._btnCam) {
        this._btnCam.classList.toggle('on', Boolean(this.game.thirdPerson));
        this._btnCam.textContent = this.game.thirdPerson ? '👁 FPS' : '👁 3.OS';
      }
    }

    _injectStyles() {
      if (document.getElementById('cz-mobile-css')) return;
      const st = document.createElement('style');
      st.id = 'cz-mobile-css';
      st.textContent = `
        body.cz-touch-active {
          user-select: none;
          -webkit-user-select: none;
          -webkit-touch-callout: none;
          overscroll-behavior: none;
        }
        /* Ukryj zbędne podpowiedzi klawiatury PC na telefonie */
        body.cz-touch-active #flashlight-badge,
        body.cz-touch-active #dash-speed-badge,
        body.cz-touch-active .cz-keys-strip {
          display: none !important;
        }
        /* Kompaktowy HUD na małych ekranach dotykowych */
        body.cz-touch-active #minimap {
          width: 92px !important;
          height: 92px !important;
        }
        body.cz-touch-active #hud .weapon-bar,
        body.cz-touch-active #weapon-bar {
          display: none !important;
        }

        #cz-mobile-hud {
          position: fixed;
          inset: 0;
          z-index: 48;
          display: none;
          pointer-events: none;
          touch-action: none;
          font-family: monospace, sans-serif;
        }
        .cz-touch-zone {
          position: absolute;
          top: 52px;
          bottom: 0;
          pointer-events: auto;
          touch-action: none;
        }
        .cz-touch-zone.left {
          left: 0;
          width: 46%;
        }
        .cz-touch-zone.right {
          right: 0;
          width: 54%;
        }

        /* Pływający wirtualny joystick */
        .cz-joy-base {
          position: absolute;
          left: 96px;
          bottom: 92px;
          width: 118px;
          height: 118px;
          margin-left: -59px;
          margin-top: -59px;
          border-radius: 50%;
          background: rgba(14, 22, 36, 0.34);
          border: 2px solid rgba(120, 220, 255, 0.38);
          box-shadow: inset 0 0 18px rgba(56, 212, 255, 0.16);
          opacity: 0.52;
          pointer-events: none;
          transition: opacity 0.14s ease, border-color 0.14s ease;
        }
        .cz-joy-base.active {
          opacity: 0.96;
          border-color: rgba(92, 238, 255, 0.85);
          background: rgba(14, 24, 40, 0.48);
        }
        .cz-joy-base.sprinting {
          border-color: #66ff99;
          box-shadow: 0 0 20px rgba(102, 255, 153, 0.48), inset 0 0 18px rgba(102, 255, 153, 0.28);
        }
        .cz-joy-ring-sprint {
          position: absolute;
          inset: 8px;
          border-radius: 50%;
          border: 1px dashed rgba(255, 255, 255, 0.22);
        }
        .cz-joy-knob {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 48px;
          height: 48px;
          border-radius: 50%;
          transform: translate(-50%, -50%);
          background: radial-gradient(circle at 35% 35%, #99f3ff, #2690c9);
          border: 2px solid #ffffffcc;
          box-shadow: 0 0 14px rgba(56, 212, 255, 0.65);
        }
        .cz-joy-base.sprinting .cz-joy-knob {
          background: radial-gradient(circle at 35% 35%, #b8ffd0, #2eb860);
          box-shadow: 0 0 16px rgba(102, 255, 153, 0.8);
        }

        /* Górny pasek narzędziowy */
        .cz-mob-topbar {
          position: absolute;
          top: 8px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          gap: 6px;
          pointer-events: auto;
          touch-action: none;
          flex-wrap: nowrap;
          max-width: 96vw;
        }
        .cz-mob-pill {
          background: rgba(10, 16, 26, 0.72);
          color: #dbe9f8;
          border: 1px solid rgba(130, 175, 220, 0.45);
          border-radius: 7px;
          padding: 6px 9px;
          font-family: inherit;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.4px;
          white-space: nowrap;
          touch-action: none;
        }
        .cz-mob-pill.on {
          background: rgba(24, 92, 54, 0.85);
          border-color: #66ff99;
          color: #eafff2;
          box-shadow: 0 0 10px rgba(102, 255, 153, 0.45);
        }
        .cz-mob-pill.pressed {
          transform: scale(0.93);
          filter: brightness(1.25);
        }

        /* Prawa grupa ergonomicznych przycisków bojowych */
        .cz-mob-actions {
          position: absolute;
          right: 14px;
          bottom: 22px;
          width: 214px;
          height: 214px;
          pointer-events: none;
        }
        .cz-mob-btn {
          position: absolute;
          border-radius: 50%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          font-family: inherit;
          font-weight: 900;
          color: #ffffff;
          background: rgba(12, 20, 32, 0.68);
          border: 2px solid rgba(125, 195, 255, 0.65);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
          pointer-events: auto;
          touch-action: none;
          line-height: 1.05;
          transition: transform 0.08s ease, background 0.1s ease;
        }
        .cz-mob-btn span {
          font-size: 9px;
          letter-spacing: 0.5px;
          opacity: 0.9;
          margin-top: 2px;
        }
        .cz-mob-btn.pressed {
          transform: scale(0.91);
          filter: brightness(1.3);
        }
        .cz-mob-btn.fire {
          right: 6px;
          bottom: 44px;
          width: 84px;
          height: 84px;
          font-size: 24px;
          background: radial-gradient(circle, rgba(235, 72, 28, 0.82), rgba(130, 24, 14, 0.78));
          border-color: #ff9a52;
          box-shadow: 0 0 22px rgba(255, 92, 34, 0.55);
        }
        .cz-mob-btn.alt {
          right: 100px;
          bottom: 102px;
          width: 60px;
          height: 60px;
          font-size: 13px;
          border-color: #c77dff;
          background: rgba(64, 24, 96, 0.74);
        }
        .cz-mob-btn.jump {
          right: 104px;
          bottom: 24px;
          width: 64px;
          height: 64px;
          font-size: 18px;
          border-color: #5ceeff;
          background: rgba(16, 62, 92, 0.74);
        }
        .cz-mob-btn.dash {
          right: 22px;
          bottom: 142px;
          width: 56px;
          height: 56px;
          font-size: 16px;
          border-color: #66ff99;
          background: rgba(16, 76, 48, 0.74);
        }
        .cz-mob-btn.crouch {
          right: 166px;
          bottom: 66px;
          width: 50px;
          height: 50px;
          font-size: 14px;
          border-color: #ffd238;
          background: rgba(74, 58, 18, 0.72);
        }
        .cz-mob-btn.crouch.active-toggle {
          background: rgba(215, 160, 28, 0.88);
          color: #10141c;
          box-shadow: 0 0 14px rgba(255, 210, 56, 0.75);
        }

        /* Dolny kompaktowy pasek broni 1-5 */
        .cz-mob-weapons {
          position: absolute;
          left: 50%;
          bottom: 8px;
          transform: translateX(-50%);
          display: flex;
          gap: 5px;
          pointer-events: auto;
          touch-action: none;
        }
        .cz-mob-wbtn {
          width: 44px;
          height: 38px;
          border-radius: 6px;
          background: rgba(10, 16, 26, 0.74);
          border: 1px solid rgba(120, 165, 210, 0.45);
          color: #c8daee;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          font-family: inherit;
          padding: 0;
          touch-action: none;
        }
        .cz-mob-wbtn b { font-size: 12px; line-height: 1; color: #ffd238; }
        .cz-mob-wbtn span { font-size: 9px; line-height: 1.1; }
        .cz-mob-wbtn.active {
          background: rgba(34, 110, 170, 0.88);
          border: 2px solid #5ceeff;
          color: #ffffff;
          box-shadow: 0 0 12px rgba(92, 238, 255, 0.6);
        }

        /* Podpowiedź obrotu telefonu w pionie */
        .cz-portrait-hint {
          position: absolute;
          top: 52px;
          left: 50%;
          transform: translateX(-50%);
          display: none;
          align-items: center;
          gap: 10px;
          padding: 7px 12px;
          border-radius: 7px;
          background: rgba(12, 20, 32, 0.90);
          border: 1px solid #ffd238;
          color: #ffe8a8;
          font-size: 11px;
          pointer-events: auto;
          white-space: nowrap;
        }
        .cz-portrait-hint.show { display: flex; }
        .cz-portrait-hint button {
          background: transparent;
          border: none;
          color: #fff;
          font-weight: bold;
          font-size: 13px;
          padding: 0 4px;
        }

        @media (max-height: 440px) {
          .cz-mob-actions { transform: scale(0.84); transform-origin: bottom right; right: 8px; bottom: 8px; }
          .cz-joy-base { transform: scale(0.86); }
          .cz-mob-wbtn { width: 38px; height: 32px; }
        }
      `;
      document.head.appendChild(st);
    }
  }

  Quake.MobileControls = MobileControls;
})();
