# Hollowbrook

A cozy 3D farming and life game that runs in the browser, built with Three.js.

Grow crops through four seasons, raise hens and cows, fish the pond and the woods stream, explore a themed mine, cook, befriend six villagers through heart scenes, take part in seasonal festivals, and restore the valley with community projects.

## Play online

**https://wolfxxx.github.io/farming/** — works in Chrome or Edge, no install needed.

## Play locally

Requires [Node.js](https://nodejs.org/).

```bash
node server.js
```

(Three.js loads from a CDN; `npm install` is only needed if you want a local copy.)

Then open http://localhost:8080 in Chrome or Edge.

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD / arrow keys |
| Use tool | Left click / Space |
| Interact, talk, confirm | F / right click / Enter |
| Hotbar | 1–0 or mouse wheel |
| Inventory | E / I / Tab |
| Pause menu | Esc |

## Project layout

- `index.html`, `src/` — game code (ES modules)
- `assets/` — models (`world.glb`), audio, icons, art
- `tools/` — asset pipeline scripts (Blender model build, icon rendering, sound generation) and `smoke.js` in-browser smoke tests
- `server.js` — tiny static file server
