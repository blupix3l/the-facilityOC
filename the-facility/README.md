# THE FACILITY
No audio, by design.

## Run
ES modules need a local server (Three.js is bundled in vendor/):

    python3 -m http.server 8000   # open http://localhost:8000
    # or: npm start

## Controls
WASD move, Shift sprint, mouse look, F flashlight, E open/close door, Esc pause.

## Files
index.html, style.css, js/map.js (static layout, doors, BFS), js/main.js (everything else), vendor/three.module.min.js (r154).

## Tuning
1 real second = 0.2 in-game minutes (night ~30 real minutes): `gm+=dt*.2` in update().
