(function () {
  window.Quake = window.Quake || {};

  // =========================================================
  // 1. KATALOG 8 PERKÓW (ROGUELITE — OPCJONALNE W TRYBIE SOLO)
  // =========================================================
  const PERKS_CATALOG = [
    {
      id: 'sapper',
      name: 'Saper',
      icon: '💥',
      accent: '#ff8822',
      maxStacks: 1,
      desc: 'Brak obrażeń od własnych rakiet i granatnika podlufowego. Darmowy i mocniejszy Rocket Jump.'
    },
    {
      id: 'double_jump',
      name: 'Podwójny Skok',
      icon: '🪽',
      accent: '#5ceeff',
      maxStacks: 1,
      desc: 'Dodatkowe wybicie w powietrzu (Spacja w locie). Idealne przeciw Gargulcom i na dachy.'
    },
    {
      id: 'vampirism',
      name: 'Wampiryzm',
      icon: '🩸',
      accent: '#ff3844',
      maxStacks: 2,
      desc: 'Odzyskujesz +8 HP za każdą eliminację (do 100 HP). Można wybrać dwukrotnie (+16 HP).'
    },
    {
      id: 'rapid_fire',
      name: 'Szybki Spust',
      icon: '⚡',
      accent: '#ffd238',
      maxStacks: 2,
      desc: '+22% szybkostrzelności wszystkich broni i krótszy czas ładowania Alt-Fire.'
    },
    {
      id: 'cryo_cool',
      name: 'Kriochłodzenie',
      icon: '❄️',
      accent: '#44d4ff',
      maxStacks: 2,
      desc: 'Plazma nagrzewa się o 35% wolniej, chłodzi o 40% szybciej, a impuls EMP ładuje się szybciej.'
    },
    {
      id: 'turbo_dash',
      name: 'Turbo Dash',
      icon: '💨',
      accent: '#66ff99',
      maxStacks: 2,
      desc: '+1 dodatkowy ładunek Dasha [Q] (do 3) oraz o 35% szybsza regeneracja ładunków.'
    },
    {
      id: 'heavy_armor',
      name: 'Ciężki Pancerz',
      icon: '🛡️',
      accent: '#38a6ff',
      maxStacks: 2,
      desc: 'Limit pancerza +50 (do 150), natychmiastowe +50 pancerza oraz +20 po każdej fali.'
    },
    {
      id: 'chain_blast',
      name: 'Łańcuchowa Detonacja',
      icon: '☢️',
      accent: '#c77dff',
      maxStacks: 1,
      desc: 'Wrogowie zabici Rakietą, Granatem, Railgunem lub wybuchem tworzą falę uderzeniową raniącą sąsiadów.'
    }
  ];

  // =========================================================
  // 2. KATALOG 5 PROCEDURALNYCH SKÓREK BRONI (ODBLOKOWYWANE)
  // =========================================================
  const WEAPON_SKINS = [
    {
      id: 'cnc',
      name: 'Stal CNC',
      swatch: '#525d6e',
      reqText: 'Odblokowana od startu',
      isUnlocked: () => true
    },
    {
      id: 'beton94',
      name: "Rdza / Beton '94",
      swatch: '#9c5228',
      reqText: "Fala 3 na Osiedlu Beton lub 25 eliminacji",
      isUnlocked: (p) => (p.stats.totalKills >= 25) || (p.records.blokowisko && Math.max(p.records.blokowisko.classic.wave, p.records.blokowisko.perks.wave) >= 3)
    },
    {
      id: 'metro_neon',
      name: 'Metro Neon',
      swatch: '#28c8ff',
      reqText: "Wygraj 1 mecz Skirmish lub Fala 3 w Metrze '96",
      isUnlocked: (p) => (p.stats.skirmishWins >= 1) || (p.records.metro && Math.max(p.records.metro.classic.wave, p.records.metro.perks.wave) >= 3)
    },
    {
      id: 'blood_chrome',
      name: 'Krwawy Chrom',
      swatch: '#c81e2b',
      reqText: '50 eliminacji łącznie lub 3 medale (Airshot / Multi-Kill)',
      isUnlocked: (p) => (p.stats.totalKills >= 50) || ((p.stats.airshots + p.stats.multiKills) >= 3)
    },
    {
      id: 'master_gold',
      name: 'Złoto Mistrza',
      swatch: '#eab328',
      reqText: 'Fala 6 na dowolnej arenie lub 5. ranga profilu',
      isUnlocked: (p) => {
        if (p.rankLevel >= 5) return true;
        for (const r of Object.values(p.records || {})) {
          if (Math.max(r.classic.wave || 0, r.perks.wave || 0) >= 6) return true;
        }
        return false;
      }
    }
  ];

  const RANKS = [
    { level: 1, xp: 0,     title: 'Rekrut' },
    { level: 2, xp: 250,   title: 'Żołdak' },
    { level: 3, xp: 700,   title: 'Szturmowiec' },
    { level: 4, xp: 1500,  title: 'Weteran Areny' },
    { level: 5, xp: 2800,  title: 'Pogromca' },
    { level: 6, xp: 4800,  title: 'Mistrz Railguna' },
    { level: 7, xp: 8000,  title: 'Legenda Zagłady' }
  ];

  const MAP_NAMES = {
    twierdza: 'Twierdza',
    kosmos: 'Kosmos',
    blokowisko: 'Osiedle Beton',
    metro: "Stacja Metra '96",
    huta: 'Huta / Elektrociepłownia',
    las: 'Prastary Las (Złota Polana)'
  };

  const STORAGE_KEY = 'cargo_zaglada_profile_v1';

  class ProgressionManager {
    constructor(audio) {
      this.audio = audio;
      this.profile = this._loadProfile();

      // Stan aktywnej rozgrywki (resetowany przy każdym starcie meczu)
      this.activePerks = {};
      this.runFirstBlood = false;
      this.killStreakNoDeath = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.railStreak = 0;
      this.medalQueue = [];
      this.activeMedalTimer = 0;

      // Stan wyboru perków między falami
      this.pickerVisible = false;
      this._pickerChoices = [];
      this._pickerCallback = null;

      this._ensureStyles();
    }

    _defaultProfile() {
      const mkRec = () => ({ classic: { wave: 0, score: 0 }, perks: { wave: 0, score: 0 } });
      return {
        xp: 0,
        rankLevel: 1,
        options: {
          perksEnabled: false,  // Opcjonalne! Domyślnie czysty klasyk — gracz włącza jednym kliknięciem
          medalsEnabled: true,  // Opcjonalne medale i combo
          selectedSkin: 'cnc'
        },
        stats: {
          totalKills: 0,
          wavesCleared: 0,
          skirmishWins: 0,
          airshots: 0,
          impressive: 0,
          demolitions: 0,
          multiKills: 0
        },
        records: {
          twierdza: mkRec(),
          kosmos: mkRec(),
          blokowisko: mkRec(),
          metro: mkRec(),
          huta: mkRec(),
          las: mkRec()
        },
        unlockedSkins: ['cnc']
      };
    }

    _loadProfile() {
      const def = this._defaultProfile();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return def;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return def;

        const merged = {
          xp: Number(parsed.xp) || 0,
          rankLevel: Number(parsed.rankLevel) || 1,
          options: Object.assign({}, def.options, parsed.options || {}),
          stats: Object.assign({}, def.stats, parsed.stats || {}),
          records: Object.assign({}, def.records, parsed.records || {}),
          unlockedSkins: Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : ['cnc']
        };
        for (const mId of Object.keys(def.records)) {
          if (!merged.records[mId]) merged.records[mId] = def.records[mId];
          if (!merged.records[mId].classic) merged.records[mId].classic = { wave: 0, score: 0 };
          if (!merged.records[mId].perks) merged.records[mId].perks = { wave: 0, score: 0 };
        }
        this._recalcRank(merged);
        return merged;
      } catch (e) {
        return def;
      }
    }

    save() {
      this._recalcRank(this.profile);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
      } catch (e) {}
    }

    resetProfile() {
      const keepOpts = Object.assign({}, this.profile.options, { selectedSkin: 'cnc' });
      this.profile = this._defaultProfile();
      this.profile.options = keepOpts;
      this.save();
    }

    _recalcRank(prof) {
      let cur = RANKS[0];
      for (const r of RANKS) {
        if (prof.xp >= r.xp) cur = r;
      }
      prof.rankLevel = cur.level;
      return cur;
    }

    getRankInfo() {
      const cur = this._recalcRank(this.profile);
      const next = RANKS.find((r) => r.level === cur.level + 1) || null;
      const pct = next
        ? THREE.MathUtils.clamp((this.profile.xp - cur.xp) / Math.max(1, next.xp - cur.xp), 0, 1)
        : 1.0;
      return { cur, next, pct, xp: this.profile.xp };
    }

    get options() {
      return this.profile.options;
    }

    setOption(key, value) {
      this.profile.options[key] = value;
      this.save();
    }

    isSkinUnlocked(skinId) {
      if (skinId === 'cnc') return true;
      if (this.profile.unlockedSkins.includes(skinId)) return true;
      const def = WEAPON_SKINS.find((s) => s.id === skinId);
      return Boolean(def && def.isUnlocked(this.profile));
    }

    checkSkinUnlocks(onNewUnlock) {
      for (const s of WEAPON_SKINS) {
        if (!this.profile.unlockedSkins.includes(s.id) && s.isUnlocked(this.profile)) {
          this.profile.unlockedSkins.push(s.id);
          this.save();
          if (onNewUnlock) onNewUnlock(s);
          this.queueMedal(`ODBLOKOWANO: ${s.name.toUpperCase()}`, 'NOWA SKÓRKA BRONI', '#ffd238', '🏆');
        }
      }
    }

    // =========================================================
    // 3. STAN PERKÓW AKTYWNEJ RUNDY SOLO
    // =========================================================
    resetRun() {
      this.activePerks = {};
      this.runFirstBlood = false;
      this.killStreakNoDeath = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.railStreak = 0;
      this.medalQueue = [];
      this.activeMedalTimer = 0;
      this.closePerkPicker();
      this.updateActivePerksHUD(false);
    }

    getPerkCount(id) {
      return this.activePerks[id] || 0;
    }

    addPerk(id) {
      const def = PERKS_CATALOG.find((p) => p.id === id);
      if (!def) return null;
      const cur = this.getPerkCount(id);
      if (cur >= def.maxStacks) return def;
      this.activePerks[id] = cur + 1;
      this.updateActivePerksHUD(true);
      return def;
    }

    getModifiers(perksActive = true) {
      if (!perksActive || !this.profile.options.perksEnabled) {
        return {
          noSelfBlastDamage: false,
          rocketJumpBoost: 1.0,
          extraAirJumps: 0,
          vampHeal: 0,
          fireRateMult: 1.0,
          plasmaHeatMult: 1.0,
          plasmaCoolMult: 1.0,
          empCdMult: 1.0,
          extraDashCharges: 0,
          dashRegenMult: 1.0,
          bonusMaxArmor: 0,
          waveArmorRefill: 0,
          chainBlast: false
        };
      }
      const rapid = this.getPerkCount('rapid_fire');
      const cryo = this.getPerkCount('cryo_cool');
      const dash = this.getPerkCount('turbo_dash');
      const heavy = this.getPerkCount('heavy_armor');
      const vamp = this.getPerkCount('vampirism');

      return {
        noSelfBlastDamage: this.getPerkCount('sapper') > 0,
        rocketJumpBoost: this.getPerkCount('sapper') > 0 ? 1.18 : 1.0,
        extraAirJumps: this.getPerkCount('double_jump') > 0 ? 1 : 0,
        vampHeal: vamp * 8,
        fireRateMult: Math.pow(0.81, rapid),
        plasmaHeatMult: Math.pow(0.65, cryo),
        plasmaCoolMult: 1.0 + cryo * 0.45,
        empCdMult: Math.pow(0.65, cryo),
        extraDashCharges: Math.min(2, dash),
        dashRegenMult: Math.pow(0.68, dash),
        bonusMaxArmor: heavy * 50,
        waveArmorRefill: heavy * 20,
        chainBlast: this.getPerkCount('chain_blast') > 0
      };
    }

    // =========================================================
    // 4. REKORDY, XP I MEDALE BOJOWE
    // =========================================================
    recordSoloProgress(mapId, wave, score, onNewUnlock) {
      if (!mapId) return;
      if (!this.profile.records[mapId]) {
        this.profile.records[mapId] = { classic: { wave: 0, score: 0 }, perks: { wave: 0, score: 0 } };
      }
      const bucket = this.profile.options.perksEnabled
        ? this.profile.records[mapId].perks
        : this.profile.records[mapId].classic;

      let changed = false;
      if (wave > bucket.wave) { bucket.wave = wave; changed = true; }
      if (score > bucket.score) { bucket.score = score; changed = true; }
      if (changed) {
        this.save();
        this.checkSkinUnlocks(onNewUnlock);
      }
    }

    recordWaveCleared(mapId, clearedWave, score, onNewUnlock) {
      this.profile.stats.wavesCleared += 1;
      this.profile.xp += 45 + clearedWave * 15;
      this.recordSoloProgress(mapId, clearedWave + 1, score, onNewUnlock);
      this.save();
      this.checkSkinUnlocks(onNewUnlock);
    }

    recordSkirmishWin(onNewUnlock) {
      this.profile.stats.skirmishWins += 1;
      this.profile.xp += 180;
      this.save();
      this.checkSkinUnlocks(onNewUnlock);
    }

    onPlayerDeath() {
      this.killStreakNoDeath = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.railStreak = 0;
    }

    registerRailShot(hitAnyTarget, onNewUnlock) {
      if (hitAnyTarget) {
        this.railStreak += 1;
        if (this.railStreak >= 2) {
          this.profile.stats.impressive += 1;
          this.profile.xp += 35;
          this.queueMedal('IMPRESSIVE!', '2X RAILGUN Z RZĘDU (+35 XP)', '#44f0ff', '🎯');
          this.save();
          this.checkSkinUnlocks(onNewUnlock);
        }
      } else {
        this.railStreak = 0;
      }
    }

    registerKill(info = {}, onNewUnlock = null) {
      this.profile.stats.totalKills += 1;
      this.profile.xp += info.isBot ? 25 : 15;
      this.killStreakNoDeath += 1;

      let bonusScore = 0;

      if (!this.runFirstBlood) {
        this.runFirstBlood = true;
        this.profile.xp += 20;
        bonusScore += 50;
        this.queueMedal('FIRST BLOOD', 'PIERWSZA ELIMINACJA (+50 PKT)', '#ff4d4d', '🩸');
      }

      if (this.comboTimer > 0) this.comboCount += 1;
      else this.comboCount = 1;
      this.comboTimer = 3.8;

      if (this.comboCount === 2) {
        bonusScore += 50;
        this.profile.xp += 20;
        this.queueMedal('DOUBLE KILL', '2 ELIMINACJE W SERII (+50 PKT)', '#ffaa28', '⚔️');
      } else if (this.comboCount >= 3) {
        this.profile.stats.multiKills += 1;
        bonusScore += 100;
        this.profile.xp += 40;
        this.queueMedal(`MULTI-KILL x${this.comboCount}!`, 'DOMINACJA NA ARENIE (+100 PKT)', '#ff5522', '🔥');
      }

      if (info.isAirborne) {
        this.profile.stats.airshots += 1;
        bonusScore += 75;
        this.profile.xp += 30;
        this.queueMedal('AIRSHOT!', 'TRAFIENIE W POWIETRZU (+75 PKT)', '#5ceeff', '🪽');
      }

      if (info.viaExplosionEnv) {
        this.profile.stats.demolitions += 1;
        bonusScore += 60;
        this.profile.xp += 25;
        this.queueMedal('WYBURZENIOWIEC', 'ELIMINACJA WYBUCHEM (+60 PKT)', '#ff8822', '💥');
      }

      if (this.killStreakNoDeath === 10 || (this.killStreakNoDeath > 10 && this.killStreakNoDeath % 10 === 0)) {
        bonusScore += 150;
        this.profile.xp += 60;
        this.queueMedal(`SERIA ${this.killStreakNoDeath}X!`, 'NIEPOWSTRZYMANY (+150 PKT)', '#c77dff', '👑');
      }

      this.save();
      this.checkSkinUnlocks(onNewUnlock);
      return bonusScore;
    }

    queueMedal(title, subtitle, colorHex = '#ffd238', icon = '🏅') {
      if (!this.profile.options.medalsEnabled) return;
      this.medalQueue.push({ title, subtitle, colorHex, icon });
      if (this.medalQueue.length > 4) this.medalQueue.shift();
    }

    _playMedalFanfare() {
      if (!this.audio || !this.audio.ctx || this.audio.sfxVol <= 0.01) return;
      try {
        const ctx = this.audio.ctx;
        const t = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t + idx * 0.055);
          g.gain.setValueAtTime(0.09 * this.audio.sfxVol, t + idx * 0.055);
          g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.22);
          osc.connect(g);
          g.connect(this.audio.master || ctx.destination);
          osc.start(t + idx * 0.055);
          osc.stop(t + idx * 0.055 + 0.24);
        });
      } catch (e) {}
    }

    update(dt) {
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer <= 0) this.comboCount = 0;
      }

      if (this.activeMedalTimer > 0) {
        this.activeMedalTimer -= dt;
        if (this.activeMedalTimer <= 0) {
          const el = document.getElementById('cz-medal-banner');
          if (el) el.classList.remove('show');
        }
      } else if (this.medalQueue.length > 0 && this.profile.options.medalsEnabled) {
        const next = this.medalQueue.shift();
        this._displayMedalBanner(next);
        this.activeMedalTimer = 2.05;
      }
    }

    _displayMedalBanner(m) {
      let el = document.getElementById('cz-medal-banner');
      if (!el) {
        el = document.createElement('div');
        el.id = 'cz-medal-banner';
        document.body.appendChild(el);
      }
      el.innerHTML = `
        <div class="cz-medal-icon">${m.icon}</div>
        <div class="cz-medal-text">
          <div class="cz-medal-title" style="color:${m.colorHex}">${m.title}</div>
          <div class="cz-medal-sub">${m.subtitle}</div>
        </div>
      `;
      el.style.borderColor = m.colorHex;
      el.style.boxShadow = `0 0 24px ${m.colorHex}66`;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      this._playMedalFanfare();
    }

    // =========================================================
    // 5. EKRAN WYBORU 3 KART PERKÓW MIĘDZY FALAMI
    // =========================================================
    openPerkPicker(waveJustCleared, onPicked) {
      const pool = PERKS_CATALOG.filter((p) => this.getPerkCount(p.id) < p.maxStacks);
      if (pool.length === 0) {
        if (onPicked) onPicked(null);
        return false;
      }

      // Wylosuj do 3 unikalnych perków
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const picks = shuffled.slice(0, Math.min(3, shuffled.length));
      this._pickerChoices = picks;
      this._pickerCallback = onPicked;
      this.pickerVisible = true;

      let overlay = document.getElementById('cz-perk-overlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'cz-perk-overlay';
        document.body.appendChild(overlay);
      }

      const cardsHtml = picks.map((p, idx) => {
        const cur = this.getPerkCount(p.id);
        const lvlBadge = p.maxStacks > 1 ? `POZIOM ${cur + 1}/${p.maxStacks}` : 'UNIKALNY';
        return `
          <div class="cz-perk-card" data-idx="${idx}" style="border-color:${p.accent}; box-shadow:0 0 24px ${p.accent}33">
            <div class="cz-perk-key">[${idx + 1}]</div>
            <div class="cz-perk-icon">${p.icon}</div>
            <div class="cz-perk-name" style="color:${p.accent}">${p.name}</div>
            <div class="cz-perk-lvl">${lvlBadge}</div>
            <div class="cz-perk-desc">${p.desc}</div>
          </div>
        `;
      }).join('');

      overlay.innerHTML = `
        <div class="cz-perk-panel">
          <div class="cz-perk-header">FALA ${waveJustCleared} WYCZYSZCZONA — WYBIERZ ULEPSZENIE</div>
          <div class="cz-perk-sub">Kliknij kartę lub wciśnij klawisz <strong>1</strong>, <strong>2</strong> albo <strong>3</strong></div>
          <div class="cz-perk-grid">${cardsHtml}</div>
        </div>
      `;
      overlay.classList.add('open');

      overlay.querySelectorAll('.cz-perk-card').forEach((card) => {
        card.addEventListener('mousedown', (ev) => {
          ev.stopPropagation();
        });
        card.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const i = Number(card.dataset.idx);
          this.choosePerkIndex(i);
        });
      });

      return true;
    }

    choosePerkIndex(idx) {
      if (!this.pickerVisible) return false;
      const picked = this._pickerChoices[idx];
      if (!picked) return false;
      const cb = this._pickerCallback;
      this.closePerkPicker();
      this.addPerk(picked.id);
      if (cb) cb(picked);
      return true;
    }

    closePerkPicker() {
      this.pickerVisible = false;
      this._pickerChoices = [];
      this._pickerCallback = null;
      const overlay = document.getElementById('cz-perk-overlay');
      if (overlay) overlay.classList.remove('open');
    }

    updateActivePerksHUD(visible) {
      let bar = document.getElementById('cz-active-perks-hud');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'cz-active-perks-hud';
        document.body.appendChild(bar);
      }
      const entries = Object.entries(this.activePerks).filter(([, c]) => c > 0);
      if (!visible || !this.profile.options.perksEnabled || entries.length === 0) {
        bar.style.display = 'none';
        return;
      }
      bar.style.display = 'flex';
      bar.innerHTML = entries.map(([id, cnt]) => {
        const def = PERKS_CATALOG.find((p) => p.id === id);
        if (!def) return '';
        return `<span class="cz-perk-chip" style="border-color:${def.accent}" title="${def.desc}">${def.icon} ${def.name}${cnt > 1 ? ' x' + cnt : ''}</span>`;
      }).join('');
    }

    // =========================================================
    // 6. MODAL PROFILU, REKORDÓW I SKÓREK BRONI W MENU
    // =========================================================
    openProfileModal(onSkinSelected) {
      let modal = document.getElementById('cz-profile-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'cz-profile-modal';
        document.body.appendChild(modal);
      }

      const render = () => {
        const rank = this.getRankInfo();
        const st = this.profile.stats;
        const rows = Object.keys(MAP_NAMES).map((mId) => {
          const rec = this.profile.records[mId] || { classic: { wave: 0, score: 0 }, perks: { wave: 0, score: 0 } };
          return `
            <tr>
              <td><strong>${MAP_NAMES[mId]}</strong></td>
              <td>Fala ${rec.classic.wave} / ${rec.classic.score} pkt</td>
              <td>Fala ${rec.perks.wave} / ${rec.perks.score} pkt</td>
            </tr>
          `;
        }).join('');

        const skinsHtml = WEAPON_SKINS.map((s) => {
          const unlocked = this.isSkinUnlocked(s.id);
          const equipped = this.profile.options.selectedSkin === s.id;
          return `
            <div class="cz-skin-card ${unlocked ? 'unlocked' : 'locked'} ${equipped ? 'equipped' : ''}" data-skin="${s.id}">
              <div class="cz-skin-swatch" style="background:${s.swatch}"></div>
              <div class="cz-skin-info">
                <div class="cz-skin-name">${s.name} ${equipped ? '✓' : (unlocked ? '' : '🔒')}</div>
                <div class="cz-skin-req">${unlocked ? (equipped ? 'Aktywna skórka' : 'Kliknij, aby założyć') : s.reqText}</div>
              </div>
            </div>
          `;
        }).join('');

        modal.innerHTML = `
          <div class="cz-prof-box">
            <div class="cz-prof-top">
              <div>
                <div class="cz-prof-rank">RANGA ${rank.cur.level}: ${rank.cur.title.toUpperCase()}</div>
                <div class="cz-prof-xp">${rank.xp} XP ${rank.next ? `/ ${rank.next.xp} XP do: ${rank.next.title}` : '(MAKSYMALNA RANGA)'}</div>
                <div class="cz-xp-bar"><div class="cz-xp-fill" style="width:${Math.round(rank.pct * 100)}%"></div></div>
              </div>
              <button id="cz-prof-close" class="cz-prof-btn">ZAMKNIJ [✕]</button>
            </div>

            <div class="cz-stat-grid">
              <div class="cz-stat-tile"><span>${st.totalKills}</span><small>Eliminacje</small></div>
              <div class="cz-stat-tile"><span>${st.wavesCleared}</span><small>Fale Solo</small></div>
              <div class="cz-stat-tile"><span>${st.skirmishWins}</span><small>Wygrane Skirmish</small></div>
              <div class="cz-stat-tile"><span>${st.airshots}</span><small>Airshoty</small></div>
              <div class="cz-stat-tile"><span>${st.impressive}</span><small>Impressive</small></div>
              <div class="cz-stat-tile"><span>${st.demolitions}</span><small>Wyburzenia</small></div>
            </div>

            <div class="cz-section-title">REKORDY AREN (ROZDZIELONE: KLASYCZNY VS Z PERKAMI)</div>
            <table class="cz-rec-table">
              <thead>
                <tr><th>Arena</th><th>Tryb Klasyczny (Bez perków)</th><th>Tryb z Perkami</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>

            <div class="cz-section-title">ODBLOKOWYWANE SKÓRKI BRONI (DZIAŁAJĄ WE WSZYSTKICH TRYBACH)</div>
            <div class="cz-skins-grid">${skinsHtml}</div>

            <div class="cz-prof-footer">
              <button id="cz-prof-reset" class="cz-prof-btn danger">Resetuj zapis lokalny</button>
            </div>
          </div>
        `;

        modal.querySelector('#cz-prof-close').addEventListener('click', () => modal.classList.remove('open'));
        modal.querySelector('#cz-prof-reset').addEventListener('click', () => {
          if (confirm('Na pewno wyzerować lokalne rekordy, XP i odblokowane skórki?')) {
            this.resetProfile();
            if (onSkinSelected) onSkinSelected('cnc');
            render();
          }
        });
        modal.querySelectorAll('.cz-skin-card.unlocked').forEach((card) => {
          card.addEventListener('click', () => {
            const sid = card.dataset.skin;
            this.setOption('selectedSkin', sid);
            if (onSkinSelected) onSkinSelected(sid);
            render();
          });
        });
      };

      render();
      modal.classList.add('open');
    }

    _ensureStyles() {
      if (document.getElementById('cz-progression-css')) return;
      const st = document.createElement('style');
      st.id = 'cz-progression-css';
      st.textContent = `
        #cz-medal-banner {
          position: fixed; top: 82px; left: 50%; transform: translateX(-50%) translateY(-18px) scale(0.92);
          display: flex; align-items: center; gap: 12px; padding: 10px 22px;
          background: rgba(8, 12, 20, 0.90); border: 2px solid #ffd238; border-radius: 8px;
          font-family: monospace, sans-serif; pointer-events: none; z-index: 65;
          opacity: 0; transition: opacity 0.22s ease, transform 0.25s ease;
        }
        #cz-medal-banner.show { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
        .cz-medal-icon { font-size: 28px; line-height: 1; }
        .cz-medal-title { font-size: 18px; font-weight: 900; letter-spacing: 1.4px; }
        .cz-medal-sub { font-size: 11px; color: #cfd8e6; letter-spacing: 0.7px; margin-top: 2px; }

        #cz-active-perks-hud {
          position: fixed; left: 18px; bottom: 138px; display: none; flex-wrap: wrap; gap: 6px;
          max-width: 360px; pointer-events: none; z-index: 42; font-family: monospace, sans-serif;
        }
        .cz-perk-chip {
          background: rgba(8, 12, 20, 0.80); border: 1px solid #5ceeff; border-radius: 4px;
          padding: 3px 8px; font-size: 11px; font-weight: bold; color: #eef6ff;
        }

        #cz-perk-overlay {
          position: fixed; inset: 0; background: rgba(4, 8, 15, 0.82); backdrop-filter: blur(4px);
          display: none; align-items: center; justify-content: center; z-index: 90; font-family: monospace, sans-serif;
        }
        #cz-perk-overlay.open { display: flex; }
        .cz-perk-panel { max-width: 880px; width: 92%; text-align: center; }
        .cz-perk-header { font-size: 26px; font-weight: 900; color: #ffd238; letter-spacing: 2px; text-shadow: 0 0 18px rgba(255,210,56,0.5); }
        .cz-perk-sub { font-size: 13px; color: #b8c7dc; margin: 6px 0 22px; }
        .cz-perk-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 16px; }
        .cz-perk-card {
          position: relative; background: linear-gradient(160deg, rgba(18,24,36,0.96), rgba(10,14,22,0.96));
          border: 2px solid #5ceeff; border-radius: 10px; padding: 22px 18px; cursor: pointer;
          transition: transform 0.16s ease, filter 0.16s ease;
        }
        .cz-perk-card:hover { transform: translateY(-6px) scale(1.02); filter: brightness(1.16); }
        .cz-perk-key { position: absolute; top: 10px; right: 12px; font-size: 13px; color: #9db0c9; font-weight: bold; }
        .cz-perk-icon { font-size: 42px; margin-bottom: 10px; }
        .cz-perk-name { font-size: 19px; font-weight: 900; letter-spacing: 1px; }
        .cz-perk-lvl { font-size: 11px; color: #90a4bd; margin: 4px 0 12px; letter-spacing: 1px; }
        .cz-perk-desc { font-size: 13px; color: #e2ebf5; line-height: 1.45; }

        #cz-profile-modal {
          position: fixed; inset: 0; background: rgba(4, 8, 16, 0.86); backdrop-filter: blur(5px);
          display: none; align-items: center; justify-content: center; z-index: 120; font-family: monospace, sans-serif;
        }
        #cz-profile-modal.open { display: flex; }
        .cz-prof-box {
          width: min(760px, 94vw); max-height: 88vh; overflow-y: auto;
          background: #101622; border: 2px solid #38a6ff; border-radius: 10px; padding: 22px 24px;
          color: #e6effa; box-shadow: 0 0 36px rgba(56, 166, 255, 0.25);
        }
        .cz-prof-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
        .cz-prof-rank { font-size: 20px; font-weight: 900; color: #ffd238; letter-spacing: 1px; }
        .cz-prof-xp { font-size: 12px; color: #9fb4cc; margin: 4px 0 8px; }
        .cz-xp-bar { width: 320px; max-width: 60vw; height: 10px; background: #1c2536; border-radius: 5px; overflow: hidden; }
        .cz-xp-fill { height: 100%; background: linear-gradient(90deg, #38a6ff, #66ff99); }
        .cz-prof-btn {
          background: #1c2738; color: #eef6ff; border: 1px solid #4e6b8f; border-radius: 5px;
          padding: 7px 14px; font-family: inherit; font-weight: bold; cursor: pointer;
        }
        .cz-prof-btn:hover { background: #283850; }
        .cz-prof-btn.danger { border-color: #c83e3e; color: #ff8e8e; font-size: 12px; }
        .cz-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr)); gap: 8px; margin-bottom: 16px; }
        .cz-stat-tile { background: #172030; border: 1px solid #2a3a52; border-radius: 6px; padding: 9px; text-align: center; }
        .cz-stat-tile span { display: block; font-size: 20px; font-weight: 900; color: #5ceeff; }
        .cz-stat-tile small { font-size: 11px; color: #9ab0c9; }
        .cz-section-title { font-size: 12px; font-weight: bold; color: #ffd238; letter-spacing: 1.2px; margin: 14px 0 8px; }
        .cz-rec-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
        .cz-rec-table th, .cz-rec-table td { border: 1px solid #26344a; padding: 7px 9px; text-align: left; }
        .cz-rec-table th { background: #172233; color: #9cc4e8; }
        .cz-skins-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 9px; }
        .cz-skin-card {
          display: flex; align-items: center; gap: 10px; padding: 9px 11px;
          background: #161f2e; border: 1px solid #2d3e56; border-radius: 6px;
        }
        .cz-skin-card.unlocked { cursor: pointer; }
        .cz-skin-card.unlocked:hover { border-color: #5ceeff; }
        .cz-skin-card.equipped { border: 2px solid #66ff99; background: #152925; }
        .cz-skin-card.locked { opacity: 0.62; }
        .cz-skin-swatch { width: 28px; height: 28px; border-radius: 5px; border: 1px solid rgba(255,255,255,0.4); flex-shrink: 0; }
        .cz-skin-name { font-size: 13px; font-weight: bold; color: #fff; }
        .cz-skin-req { font-size: 11px; color: #9db0c7; margin-top: 2px; }
        .cz-prof-footer { display: flex; justify-content: flex-end; margin-top: 14px; }

        .cz-opt-panel {
          margin-top: 10px; padding: 10px 12px; border-radius: 6px;
          background: rgba(12, 18, 28, 0.72); border: 1px solid rgba(92, 238, 255, 0.28);
          display: flex; flex-direction: column; gap: 8px;
        }
        .cz-opt-title { font-size: 11px; font-weight: bold; color: #5ceeff; letter-spacing: 1px; }
        .cz-toggle-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: #e2edf8; cursor: pointer; }
        .cz-toggle-row input[type="checkbox"] { width: 17px; height: 17px; accent-color: #38d46a; cursor: pointer; }
      `;
      document.head.appendChild(st);
    }
  }

  Quake.PERKS_CATALOG = PERKS_CATALOG;
  Quake.WEAPON_SKINS = WEAPON_SKINS;
  Quake.ProgressionManager = ProgressionManager;
})();
