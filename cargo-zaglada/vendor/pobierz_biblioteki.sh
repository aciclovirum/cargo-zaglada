#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "Pobieranie lokalnych bibliotek Three.js oraz PeerJS do folderu vendor..."
curl -L -o "$DIR/three.min.js" "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"
curl -L -o "$DIR/peerjs.min.js" "https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js"
echo "Gotowe! Gra dziala teraz w 100% offline."
