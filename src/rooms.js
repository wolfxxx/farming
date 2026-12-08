// Enterable village buildings: Mira's workshop and Mayor June's house.
// Each is an 8x6 room placed off-map, like the farmhouse, with its own lights, blockers and specials.
import * as THREE from 'three';
import { G } from './state.js';

export const ROOMS = {
  workshop: {
    name: "Mira's Workshop", origin: { x: 120, z: 45 }, model: 'workshop_interior', host: 'mira',
    exitTo: { x: 40.5, z: 8.6 }, spawn: { x: 0.5, z: 2.4 },
    hostSpot: { x: -0.55, z: -0.55, face: -Math.PI / 2, pose: 'work' },
    hostHours: [9, 17],
    block: ['-4,-3', '-3,-3', '-2,-3', '0,-3', '1,-3', '-2,-1', '-4,-1', '3,-3', '3,-2', '3,-1', '3,1'],
    special: { '-4,-3': 'forge', '-3,-3': 'forge', '-2,-3': 'forge', '0,-3': 'workbench', '1,-3': 'workbench', '-2,-1': 'anvil', '-4,-1': 'barrel', '3,-3': 'lumber', '3,-2': 'lumber', '3,-1': 'lumber', '3,1': 'crates', '-1,3': 'exit', '0,3': 'exit' },
    lights: [[-3.1, 1.2, -2.3, '#ff7a2a', 7, 9], [0.0, 2.1, 0.0, '#ffd59a', 9, 6], [1.0, 1.6, -2.2, '#ffe2b0', 5, 2.5]],
    open: h => h >= 9 && h < 17,
    closed: "A sign on the door: <b>Mira's Workshop</b> — Tools, upgrades & carpentry. Open 9am to 5pm.",
  },
  junehouse: {
    name: "Mayor June's House", origin: { x: 140, z: 45 }, model: 'june_interior', host: 'june',
    exitTo: { x: 40.5, z: 19.3 }, spawn: { x: 0.5, z: 2.4 },
    hostSpot: { x: -0.45, z: 0.55, face: 0 },
    hostHours: [17, 22],
    block: ['-4,-3', '-3,-3', '-2,-3', '-1,-3', '1,-3', '2,-3', '3,-3', '0,-1', '1,-1', '-1,-1', '-1,-2', '-4,-1', '2,0', '-4,2', '3,2'],
    special: { '-4,-3': 'books', '-3,-3': 'books', '-2,-3': 'desk', '-1,-3': 'desk', '1,-3': 'hearth', '2,-3': 'hearth', '3,-3': 'clock', '0,-1': 'tea', '1,-1': 'tea', '-1,-1': 'tea', '-1,-2': 'desk', '-4,-1': 'basket', '-1,3': 'exit', '0,3': 'exit' },
    lights: [[1.6, 0.6, -2.4, '#ff9a4a', 7, 7], [0.5, 2.0, -0.5, '#ffd59a', 9, 6], [-3.2, 1.6, -2.0, '#ffe2b0', 4, 2]],
    open: h => h >= 8 && h < 22,
    closed: "The windows are dark. A brass plaque reads: <b>Hollowbrook Mayor's Office</b> — visiting hours 8am to 10pm.",
  },
  cottage: {
    name: "Pip's Cottage", origin: { x: 180, z: 45 }, model: 'pip_interior', host: 'pip',
    exitTo: { x: 51, z: 19.3 }, spawn: { x: 0.5, z: 2.4 },
    hostSpot: { x: -0.6, z: 0.6, face: 0 },
    hostHours: [18.9, 21.5],
    block: ['2,-3', '3,-3', '2,-2', '3,-2', '-1,-3', '-4,-3', '-3,-3', '-3,0', '0,-1', '1,-1', '-4,2', '3,2'],
    special: { '2,-3': 'bunk', '3,-3': 'bunk', '2,-2': 'bunk', '3,-2': 'bunk', '-1,-3': 'frog', '-4,-3': 'toys', '-3,-3': 'toys', '-4,-2': 'drawings', '-4,-1': 'drawings', '0,-1': 'crayons', '1,-1': 'crayons', '-3,0': 'knitting', '-1,3': 'exit', '0,3': 'exit' },
    lights: [[-0.6, 1.2, -2.5, '#9affc0', 3, 1.5], [0.2, 2.0, 0.4, '#ffd59a', 9, 6], [2.9, 1.6, -2.3, '#ffe2b0', 4, 2]],
    open: h => h >= 8 && h < 21.5,
    closed: "You hear soft snoring through the door. Pip is fast asleep.",
  },
};

export const isRoom = r => !!ROOMS[r];
const key = (R, x, z) => `${x - R.origin.x},${z - R.origin.z}`;

export function buildRooms(spawn, stdPatch) {
  for (const [id, R] of Object.entries(ROOMS)) {
    R.block = new Set(R.block);
    const m = spawn(R.model, R.origin.x, R.origin.z);
    m.traverse(o => {
      if (!o.isMesh) return;
      o.receiveShadow = true; o.castShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      o.material = ms.map(mm => mm.name === 'fire' ? (R.fireMat = R.fireMat || stdPatch(mm.clone())) : mm);
      if (o.material.length === 1) o.material = o.material[0];
    });
    R.mesh = m;
    R.lightObjs = R.lights.map(([x, y, z, c, d, base], k) => {
      const l = new THREE.PointLight(c, 0, d, 1.4); l.position.set(R.origin.x + x, y, R.origin.z + z); l.userData.base = base;
      if (k === 1) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; }
      l.visible = false; G.scene.add(l); return l;
    });
  }
}
export function roomWalkable(x, z) {
  const R = ROOMS[G.room]; const lx = x - R.origin.x, lz = z - R.origin.z;
  if (lz === 3 && (lx === -1 || lx === 0)) return true;
  if (lx < -4 || lx > 3 || lz < -3 || lz > 2) return false;
  return !R.block.has(`${lx},${lz}`);
}
export function roomSpecial(x, z) { const R = ROOMS[G.room]; return R.special[key(R, x, z)] || null; }

/** called from updateLighting while inside a room */
export function lightRoom(t) {
  for (const [id, R] of Object.entries(ROOMS)) {
    const on = G.room === id && G.indoors;
    for (const l of R.lightObjs || []) {
      l.visible = on;
      if (on) { const fl = l.userData.base > 6 ? 0.86 + Math.sin(t * 9 + l.position.x) * 0.06 + Math.sin(t * 23) * 0.04 : 1; l.intensity = l.userData.base * fl; }
    }
    if (on && R.fireMat) R.fireMat.emissiveIntensity = 1.6 + Math.sin(t * 8) * 0.3;
  }
}
export const hostHere = id => { const R = ROOMS[G.room]; if (!R || !G.indoors) return false; const h = G.minutes / 60; return R.host === id && h >= R.hostHours[0] && h < R.hostHours[1]; };
