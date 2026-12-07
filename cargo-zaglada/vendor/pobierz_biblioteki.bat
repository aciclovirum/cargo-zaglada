@echo off
echo Pobieranie lokalnych bibliotek Three.js oraz PeerJS do folderu vendor...
curl -L -o "%~dp0three.min.js" "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"
curl -L -o "%~dp0peerjs.min.js" "https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js"
echo Gotowe! Gra dziala teraz w 100%% offline bez dostepu do internetu.
pause
