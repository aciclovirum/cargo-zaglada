(function () {
  window.Quake = window.Quake || {};

  Quake.CONFIG = {
    DEFAULT_ROOM: 'cargo-turniej',
    DEFAULT_SCORE_LIMIT: 10,
    DEFAULT_MAP: 'twierdza',

    MAPS: {
      twierdza: {
        id: 'twierdza',
        name: 'Sektor CARGO — Twierdza Lawy',
        minimapLabel: 'SEKTOR CARGO // 160×160',
        description: 'Rozległa twierdza 160×160 z jeziorem lawy, tunelami podziemnymi pod kalderą, kazamatami w murach i krużgankami.',
        skyType: 'hell',
        fogColor: 0x1f0d09,
        fogDensity: 0.0085,
        mapSize: 164,
        voidY: -14
      },
      kosmos: {
        id: 'kosmos',
        name: 'Orbita Zagłady — Kosmiczne Platformy',
        minimapLabel: 'ORBITA ZAGŁADY // 160×160',
        description: 'Powiększona arena orbitalna 160×160 z 12 platformami, 4 bastionami narożnymi, zewnętrznymi stacjami i kierunkowymi skoczniami.',
        skyType: 'space',
        fogColor: 0x050817,
        fogDensity: 0.0032,
        mapSize: 164,
        voidY: -16
      },
      blokowisko: {
        id: 'blokowisko',
        name: 'Osiedle Beton (Wielka Płyta)',
        description: 'Brutalistyczne blokowisko (160×160): 4 bloki z wielkiej płyty, po 1 dostępnym balkonie w każdym bloku, dachy z łącznikami, podwórko z fontanną, kioskiem RUCH i blaszakami oraz sieć piwnic C.O.',
        minimapLabel: 'OSIEDLE BETON — 160×160',
        mapSize: 160,
        voidY: -18,
        skyType: 'blokowisko',
        fogColor: 0x1e2530,
        fogDensity: 0.011
      }
    },

    PLAYER: {
      HEIGHT: 1.75,
      EYE_HEIGHT: 1.6,
      RADIUS: 0.45,
      MOVE_SPEED: 11.5,
      SPRINT_SPEED: 16.0,
      JUMP_FORCE: 10.2,
      GRAVITY: 26.0,
      MAX_HEALTH: 100,
      MAX_ARMOR: 100,
      RESPAWN_DELAY: 2.2
    },

    ARMOR_COLORS: [
      { name: 'Krwawy Szkarłat', hex: '#c83228' },
      { name: 'Stalowy Błękit',  hex: '#2b78c5' },
      { name: 'Złoto Run',       hex: '#d99b26' },
      { name: 'Toksyczna Zieleń',hex: '#36a84c' },
      { name: 'Fiolet Otchłani', hex: '#8842c7' },
      { name: 'Miedziany Rdzawy',hex: '#c45d27' }
    ],

    WEAPONS: {
      1: {
        id: 1,
        name: 'Strzelba',
        type: 'hitscan',
        pellets: 8,
        spread: 0.065,
        damage: 9,
        cooldown: 0.62,
        ammoCost: 1,
        startAmmo: 30,
        maxAmmo: 100,
        range: 70,
        color: 0xffaa44
      },
      2: {
        id: 2,
        name: 'Gwoździarka',
        type: 'projectile',
        speed: 48,
        damage: 14,
        cooldown: 0.13,
        ammoCost: 1,
        startAmmo: 80,
        maxAmmo: 200,
        radius: 0.12,
        splash: 0,
        color: 0xffcc55
      },
      3: {
        id: 3,
        name: 'Rakietnica',
        type: 'projectile',
        speed: 32,
        damage: 85,
        cooldown: 0.85,
        ammoCost: 1,
        startAmmo: 15,
        maxAmmo: 50,
        radius: 0.22,
        splash: 5.5,
        rocketJumpForce: 14.5,
        color: 0xff4518
      },
      4: {
        id: 4,
        name: 'Railgun',
        type: 'rail',
        damage: 90,
        cooldown: 1.25,
        ammoCost: 1,
        startAmmo: 10,
        maxAmmo: 30,
        range: 150,
        color: 0x38d4ff
      },
      5: {
        id: 5,
        name: 'Działko Plazmowe',
        type: 'projectile',
        speed: 62,
        damage: 18,
        cooldown: 0.10,
        ammoCost: 1,
        startAmmo: 60,
        maxAmmo: 150,
        radius: 0.17,
        splash: 1.85,
        rocketJumpForce: 3.8,
        selfSplashScale: 0.12,
        heatPerShot: 0.095,
        coolRate: 0.36,
        overheatLock: 1.4,
        color: 0x00f0ff
      }
    },

    ENEMIES: {
      grunt: {
        name: 'Żołdak',
        hp: 45,
        speed: 5.4,
        damage: 10,
        attackRange: 26,
        cooldown: 1.4,
        color: 0x6e4a32,
        scale: 1.0,
        score: 1
      },
      ogre: {
        name: 'Ogr',
        hp: 110,
        speed: 4.5,
        damage: 22,
        attackRange: 28,
        cooldown: 2.1,
        color: 0x5d6b38,
        scale: 1.28,
        score: 2
      },
      knight: {
        name: 'Rycerz Śmierci',
        hp: 150,
        speed: 6.4,
        damage: 18,
        attackRange: 30,
        cooldown: 1.8,
        color: 0x4b4f5c,
        scale: 1.18,
        score: 3
      },
      shambler: {
        name: 'Szambler',
        hp: 340,
        speed: 5.2,
        damage: 30,
        attackRange: 34,
        cooldown: 2.3,
        color: 0xd9d3c7,
        scale: 1.55,
        score: 5
      }
    }
  };
})();
