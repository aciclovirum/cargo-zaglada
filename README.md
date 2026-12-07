# CARGO Zagłada — Turniej 3D WebGL P2P

## Struktura katalogów

```text
cargo-zaglada/
├── index.html                  # Główny plik startowy (GitHub Pages lub przeglądarka lokalna)
├── css/
│   └── style.css               # Interfejs HUD, celownik, tabela punktów (TAB), menu
├── vendor/
│   ├── three.min.js            # Moduł Three.js (z automatycznym fallbackiem sieciowym)
│   ├── peerjs.min.js           # Moduł PeerJS (z automatycznym fallbackiem sieciowym)
│   ├── pobierz_biblioteki.bat  # Skrypt Windows pobierający pełne pliki do gry 100% offline
│   └── pobierz_biblioteki.sh   # Skrypt Linux/macOS pobierający pełne pliki do gry 100% offline
└── js/
    ├── config.js               # Balans broni, wrogów, domyślny pokój i kolory pancerzy
    ├── assets/
    │   ├── textures.js         # Proceduralne tekstury 256x256 (ziarno PRNG, pory, spękania, fioletowy Obelisk)
    │   └── audio.js            # Synteza dźwięków Web Audio API (bronie, skocznie, teleport)
    ├── world/
    │   ├── map-twierdza.js     # Geometria 90x90, Katedra Lawy, 4-modułowe filary, Slipgate, beczki
    │   └── physics.js          # Kolizje AABB, rampy, skocznie, teleportery, raycasting
    ├── gameplay/
    │   ├── weapons.js          # Strzelba, Gwoździarka, Rakietnica (rocket jump), Railgun
    │   ├── enemies.js          # AI przeciwników i fale (tryb Solo)
    │   └── remote-player.js    # Modele 3D graczy w Turnieju, animacja biegu, paski HP
    ├── network.js              # Sieć P2P PeerJS (Host/Klient, pokój Turnieju, punkty)
    └── main.js                 # Główna pętla gry, HUD, minimapa i sterowanie
```

## Uruchomienie na GitHub Pages
1. Utwórz publiczne repozytorium o nazwie `cargo-zaglada` na swoim koncie GitHub.
2. Wgraj zawartość folderu `cargo-zaglada` (`index.html`, `css/`, `js/`, `vendor/`, `README.md`).
3. Włącz **Settings → Pages → Branch: main / (root)**.
4. Pierwsza osoba w grze klika **STWÓRZ TURNIEJ (HOST)**, a pozostali klikają **DOŁĄCZ DO TURNIEJU** (domyślny pokój: `cargo-turniej`).

https://aciclovirum.github.io/cargo-zaglada/cargo-zaglada/
