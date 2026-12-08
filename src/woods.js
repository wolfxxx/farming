// The Whispering Woods: a small forest clearing off the west edge of the farm,
// with a stream (river fish), daily forage, berry bushes and a hidden shrine.
import * as THREE from 'three';
import { G } from './state.js';
import { instanceModel, spawn, rng, U, stdPatch } from './world.js';

export const WO = { x: 200, z: 20 };
export const WOODS = { objs: new Map(), day: null };
// local tile coords: x -8..7, z -5..4
const BLOCK = new Set();
const SPECIAL = {};
const key = (lx, lz) => `${lx},${lz}`;
export const woodsKey = (x, z) => key(x - WO.x, z - WO.z);
export const STREAM_X0 = 2, STREAM_X1 = 3; // local columns that are water
const BRIDGE_Z = [-1, 0];

function isStream(lx, lz) { return lx >= STREAM_X0 && lx <= STREAM_X1 && !BRIDGE_Z.includes(lz); }
export function woodsWater(x, z) { const lx = Math.floor(x) - WO.x, lz = Math.floor(z) - WO.z; return lx >= STREAM_X0 && lx <= STREAM_X1 && lz >= -5 && lz <= 4 && !BRIDGE_Z.includes(lz); }
export function woodsWalkable(x, z) {
  const lx = x - WO.x, lz = z - WO.z;
  if (lx === 8 && (lz === -1 || lz === 0)) return true; // exit trail
  if (lx < -8 || lx > 7 || lz < -5 || lz > 4) return false;
  if (isStream(lx, lz)) return false;
  if (BLOCK.has(key(lx, lz))) return false;
  const o = WOODS.objs.get(key(lx, lz));
  if (o && o.solid) return false;
  return true;
}
export function woodsSpecial(x, z) {
  const lx = x - WO.x, lz = z - WO.z;
  if (lx === 8 && (lz === -1 || lz === 0)) return 'exit';
  if (SPECIAL[key(lx, lz)]) return SPECIAL[key(lx, lz)];
  if (isStream(lx, lz)) return 'stream';
  return null;
}

function streamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uLight: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vWP; uniform float uTime; uniform float uLight;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
      void main(){
        float e = min(vUv.x, 1.0 - vUv.x) + (n(vec2(vWP.z * 1.3, vUv.x > 0.5 ? 3.0 : 9.0)) - 0.5) * 0.16 + (n(vec2(vWP.z * 4.0, vUv.x > 0.5 ? 1.0 : 5.0)) - 0.5) * 0.05 - 0.06;
        if (e < 0.0) discard;
        vec3 col = mix(vec3(0.28, 0.62, 0.66), vec3(0.10, 0.36, 0.50), smoothstep(0.0, 0.45, e));
        vec2 p = vWP.xz * vec2(1.6, 0.55) + vec2(0.0, uTime * 1.6);
        float w = n(p) * 0.6 + n(p * 2.3 + 3.1 + vec2(0.0, uTime * 0.7)) * 0.4;
        col += smoothstep(0.58, 0.8, w) * 0.28;
        float streak = smoothstep(0.7, 0.95, n(vWP.xz * vec2(6.0, 0.8) + vec2(0.0, uTime * 2.4)));
        col += streak * 0.22 * smoothstep(0.05, 0.3, e);
        float foam = (1.0 - smoothstep(0.0, 0.12, e + (n(vWP.xz * 3.0 + vec2(0.0, uTime * 1.8)) - 0.5) * 0.08));
        col = mix(col, vec3(0.94, 0.98, 1.0), foam * 0.8);
        col += pow(n(vWP.xz * 9.0 + vec2(uTime * 0.3, uTime * 2.0)), 14.0) * 1.5;
        col *= uLight;
        gl_FragColor = vec4(col, 0.88 * smoothstep(0.0, 0.03, e) + 0.1);
        #include <colorspace_fragment>
      }`,
  });
}

function groundTexture() {
  const PXW = 32, w = 40, h = 30;
  const c = document.createElement('canvas'); c.width = w * PXW; c.height = h * PXW;
  const g = c.getContext('2d');
  g.fillStyle = '#4d8a38'; g.fillRect(0, 0, c.width, c.height);
  const r = rng(77);
  for (let k = 0; k < 9000; k++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(90,150,60,0.35)' : v < 0.8 ? 'rgba(60,110,40,0.35)' : 'rgba(130,170,70,0.3)'; g.beginPath(); g.arc(r() * c.width, r() * c.height, 6 + r() * 26, 0, 7); g.fill(); }
  // dirt trail from the east exit, over the bridge, toward the shrine
  const toPx = (lx, lz) => [(lx + 20) * PXW, (lz + 15) * PXW];
  g.strokeStyle = '#b8935e'; g.lineWidth = PXW * 1.6; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); let p = toPx(9, 0); g.moveTo(...p);
  for (const [lx, lz] of [[5, 0], [3, 0], [0, 0.5], [-3, -1.5], [-6, -3.5]]) { p = toPx(lx, lz); g.lineTo(...p); }
  g.stroke();
  g.strokeStyle = 'rgba(160,120,70,0.5)'; g.lineWidth = PXW * 2.2; g.stroke();
  // stream bed
  const [sx] = toPx(STREAM_X0 - 0.3, 0); g.fillStyle = '#3c5e48'; g.fillRect(sx, 0, PXW * 2.6, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildWoods() {
  const scene = G.scene;
  const grp = new THREE.Group(); scene.add(grp); G.woodsGroup = grp;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 30).rotateX(-Math.PI / 2), stdPatch(new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 })));
  ground.position.set(WO.x, 0, WO.z); ground.receiveShadow = true; grp.add(ground);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 30).rotateX(-Math.PI / 2), streamMaterial());
  stream.position.set(WO.x + 3.0, 0.03, WO.z); stream.renderOrder = 2; grp.add(stream);
  G.streamMat = stream.material;
  // log bridge
  const wood = stdPatch(new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.8 }));
  for (let k = 0; k < 6; k++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 8), wood);
    log.rotation.z = Math.PI / 2; log.position.set(WO.x + 3.0, 0.12, WO.z - 1 + 0.17 + k * 0.33); log.castShadow = true; log.receiveShadow = true; grp.add(log);
  }
  for (const zz of [-1.05, 1.05]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), wood); rail.position.set(WO.x + 3.0, 0.6, WO.z + zz); grp.add(rail);
    for (const xx of [-0.95, 0.95]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood); post.position.set(WO.x + 3 + xx, 0.3, WO.z + zz); post.castShadow = true; grp.add(post); } }
  // tree walls around the clearing (+ a hidden gap to the shrine nook)
  const r = rng(303);
  const oaks = [], pines = [], bushes = [];
  for (let z = -16; z <= 16; z += 1.15) for (let x = -22; x <= 22; x += 1.15) {
    const jx = x + (r() - 0.5) * 0.9, jz = z + (r() - 0.5) * 0.9;
    const inside = jx > -8.6 && jx < 8.4 && jz > -5.6 && jz < 5.4;
    if (inside) continue;
    if (jx > 6.3 && Math.abs(jz) < 2.5) continue; // east exit trail
    if (jz > 5.4 && jz < 8.2) { if (r() < 0.55) bushes.push({ x: WO.x + jx, z: WO.z + jz, rot: r() * 6, scale: 0.75 + r() * 0.35 }); continue; } // low hedge on the camera side
    if (jz >= 8.2 && jz < 12.5) continue; // open meadow so trees never hide the clearing
    (r() < 0.45 ? oaks : r() < 0.7 ? pines : bushes).push({ x: WO.x + jx, z: WO.z + jz, rot: r() * 6, scale: 0.9 + r() * 0.5 });
  }
  // inner trees & bushes (block their tiles)
  const inner = [[-5, 2, 'oak'], [-2, 3, 'pine'], [5, -4, 'oak'], [6, 3, 'pine'], [-4, -1, 'bush'], [0, -4, 'bush'], [5, 2, 'bush'], [-6, 4, 'oak'],
    [-5, -4, 'bush'], [-4, -5, 'bush'], [-8, -2, 'bush']];
  for (const [lx, lz, kind] of inner) {
    BLOCK.add(key(lx, lz));
    (kind === 'oak' ? oaks : kind === 'pine' ? pines : bushes).push({ x: WO.x + lx + 0.5, z: WO.z + lz + 0.5, rot: r() * 6, scale: kind === 'bush' ? 1.1 : 1.0 });
  }
  grp.add(instanceModel('tree_oak', oaks, { sway: 0.012, deciduous: true }));
  grp.add(instanceModel('tree_pine', pines, { sway: 0.008 }));
  grp.add(instanceModel('bush', bushes, { sway: 0.03 }));
  // flowers, reeds, mushrooms, rocks
  const fl = { flowers_r: [], flowers_b: [], flowers_y: [] }, ks = Object.keys(fl);
  for (let k = 0; k < 80; k++) { const lx = -9 + r() * 18, lz = -5 + r() * 16; if (lx > 1.5 && lx < 4.5) continue; fl[ks[k % 3]].push({ x: WO.x + lx, z: WO.z + lz, rot: r() * 6, scale: 0.8 + r() * 0.4 }); }
  for (const k of ks) grp.add(instanceModel(k, fl[k], { sway: 0.08, shadow: false }));
  const reeds = []; for (let k = 0; k < 16; k++) { const side = k % 2 ? 1.85 : 4.15; const lz = -5 + r() * 10; if (lz > -1.4 && lz < 0.4) continue; reeds.push({ x: WO.x + side, z: WO.z + lz, rot: r() * 6, scale: 0.8 + r() * 0.5 }); }
  grp.add(instanceModel('reeds', reeds, { sway: 0.06 }));
  const bank = []; for (let k = 0; k < 26; k++) { const side = k % 2 ? 1.95 + r() * 0.15 : 4.05 - r() * 0.15; const lz = -14 + r() * 28; if (lz > -1.3 && lz < 0.3) continue; bank.push({ x: WO.x + side, z: WO.z + lz, rot: r() * 6, scale: 0.35 + r() * 0.3 }); }
  grp.add(instanceModel('rock', bank, { shadow: false }));
  grp.add(instanceModel('mushroom', [[-7, 3], [-6.4, 3.4], [6.6, -2.2], [-1.5, 4.2]].map(([x, z]) => ({ x: WO.x + x, z: WO.z + z, rot: x, scale: 1.2 })), { shadow: false }));
  grp.add(instanceModel('rock', [[4.6, -3.4], [1.4, 3.6], [-7.2, 1.2], [6.8, 4.2]].map(([x, z]) => ({ x: WO.x + x, z: WO.z + z, rot: x * 2, scale: 0.8 }))));
  // the hidden shrine (north-west nook behind the bushes)
  const stone = stdPatch(new THREE.MeshStandardMaterial({ color: '#a8a59c', roughness: 0.9 }));
  const moss = stdPatch(new THREE.MeshStandardMaterial({ color: '#6f9a45', roughness: 0.95 }));
  const sx = WO.x - 7.0, sz = WO.z - 4.5;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.3, 10), stone); base.position.set(sx, 0.15, sz); base.receiveShadow = true; base.castShadow = true; grp.add(base);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.9, 8), stone); ped.position.set(sx, 0.75, sz); ped.castShadow = true; grp.add(ped);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.14, 8), moss); cap.position.set(sx, 1.25, sz); grp.add(cap);
  for (const a of [0, 2.1, 4.2]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.4, 0.22), stone); st.position.set(sx + Math.cos(a) * 0.95, 0.7, sz + Math.sin(a) * 0.95); st.rotation.y = a; st.castShadow = true; grp.add(st); }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: '#8affd8', emissive: '#5ee0d0', emissiveIntensity: 2.2, roughness: 0.1 }));
  gem.position.set(sx, 1.6, sz); grp.add(gem); G.shrineGem = gem;
  const sl = new THREE.PointLight('#7affe0', 4, 6, 1.6); sl.position.set(sx, 1.8, sz); grp.add(sl);
  for (const [lx, lz] of [[-8, -5], [-7, -5], [-8, -4], [-7, -4]]) { BLOCK.add(key(lx, lz)); SPECIAL[key(lx, lz)] = 'shrine'; }
  // stream & shrine specials for interaction
  // grass blades
  if (G.grassMesh) {
    const pos = [];
    for (let k = 0; k < 2600; k++) { const lx = -8.5 + r() * 17, lz = -5.5 + r() * 11; if (lx > 1.6 && lx < 4.4) continue; pos.push([WO.x + lx, WO.z + lz, r() * 6.28, 0.7 + r() * 0.7]); }
    const im = new THREE.InstancedMesh(G.grassMesh.geometry, G.grassMesh.material, pos.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    pos.forEach(([x, z, rot, s], i) => { q.setFromAxisAngle(up, rot); m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m4); const v = 0.8 + r() * 0.3; c.setRGB(v * 0.95, v, v * 0.85); im.setColorAt(i, c); });
    im.receiveShadow = true; im.renderOrder = 20; im.frustumCulled = false; grp.add(im);
  }
}

/** spawn the day's forage & berry bushes */
export function genWoods(season, dayKey) {
  if (WOODS.day === dayKey) return;
  for (const o of WOODS.objs.values()) G.scene.remove(o.mesh);
  WOODS.objs.clear();
  const r = rng(dayKey.split('-').reduce((a, v) => a * 31 + (+v), 7));
  const FORAGE = [['mushroom', 'garlic', 'mushroom'], ['blueberry', 'mushroom', 'blueberry'], ['mushroom', 'apple', 'mushroom'], ['quartz', 'mushroom']][season];
  const free = [];
  for (let lz = -5; lz <= 4; lz++) for (let lx = -8; lx <= 7; lx++) if (woodsWalkable(WO.x + lx, WO.z + lz) && !(Math.abs(lz + 0.5) < 1.2 && lx > 4)) free.push([lx, lz]);
  const pick = () => free.splice(Math.floor(r() * free.length), 1)[0];
  for (let k = 0; k < 7 && free.length; k++) {
    const [lx, lz] = pick(); const item = FORAGE[k % FORAGE.length];
    const m = spawn('item_' + item, WO.x + lx + 0.5, WO.z + lz + 0.5, { rot: r() * 6, scale: 1.4 }); m.position.y = 0.02;
    WOODS.objs.set(key(lx, lz), { kind: 'forage', item, mesh: m, solid: false });
  }
  if (season !== 3) for (let k = 0; k < 2 && free.length; k++) {
    const [lx, lz] = pick();
    const m = spawn('crop_blueberry_3', WO.x + lx + 0.5, WO.z + lz + 0.5, { rot: r() * 6, scale: 2.4, sway: 0.03 });
    WOODS.objs.set(key(lx, lz), { kind: 'berrybush', mesh: m, solid: true, ripe: true });
  }
  WOODS.day = dayKey;
}
