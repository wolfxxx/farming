// World: terrain, vegetation, water, lighting, tile map and object placement.
import * as THREE from 'three';
import { G, W, H, idx, inMap } from './state.js';
import { CROPS } from './data.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { popIn } from './fx.js';
import { WO, woodsWalkable, woodsSpecial, WOODS, woodsKey, buildWoods } from './woods.js';
export { WO, WOODS };
import { ROOMS, isRoom, buildRooms, roomWalkable, roomSpecial, lightRoom } from './rooms.js';
export { ROOMS, isRoom };

export const U = { uPlayer: { value: new THREE.Vector3(-999, 0, -999) }, uSoilMask: { value: null }, uWet: { value: 0 }, uTime: { value: 0 }, uWind: { value: 1 }, uCloud: { value: 1 }, uNight: { value: 0 }, uRim: { value: 0.35 }, uFall: { value: 0 }, uSnow: { value: 0 }, uIce: { value: 0 },
  uRipples: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) }, uSunDir: { value: new THREE.Vector3(0.3, 1, 0.4).normalize() } };
let rippleIdx = 0;
export function addRipple(x, z, strength = 1) { U.uRipples.value[rippleIdx].set(x, z, U.uTime.value, strength); rippleIdx = (rippleIdx + 1) % 6; }
const LEAF_MATS = new Set(['leaf', 'leaf2', 'leaf_hi', 'bush', 'bushhi']);
const SNOW_GLSL = `
  if (uSnow > 0.0) { vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float snK = smoothstep(0.3, 0.7, dot(normal, upV)) * uSnow; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), snK * 0.85); }`;
const RIM_GLSL = `
  float rimD = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  totalEmissiveRadiance += pow(rimD, 3.0) * diffuseColor.rgb * uRim;`;
const SNOW_SKIP = new Set(['skin', 'skin2', 'hair', 'shirt', 'overall', 'boot', 'eye', 'cheek', 'hat', 'hatband', 'npc_hair', 'npc_dress', 'apron', 'npc2_hair', 'npc2_shirt', 'npc2_pants',
  'mira_hair', 'teal', 'leather', 'cream', 'pip_hair', 'yellow', 'greyhair', 'beanie', 'auburn', 'jacket', 'scarf', 'glasslens', 'chicken', 'comb', 'beak', 'lamp', 'window', 'fire', 'screen',
  'leaf', 'leaf2', 'leaf_hi', 'bush', 'bushhi', 'leafpine', 'water2', 'skysun', 'quartz', 'amethyst', 'teal_crystal', 'ruby', 'copper']);
function rimPatch(sh, matName) {
  sh.uniforms.uRim = U.uRim; sh.uniforms.uFall = U.uFall; sh.uniforms.uSnow = U.uSnow;
  let seasonal = '';
  if (LEAF_MATS.has(matName)) seasonal = `
    float lumS = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    #ifdef HAS_SEED
      float fSeed = vSeed;
    #else
      float fSeed = 0.3;
    #endif
    vec3 fallC = vec3(lumS) * (fSeed < 0.45 ? vec3(2.3, 0.82, 0.2) : fSeed < 0.75 ? vec3(2.35, 0.42, 0.22) : vec3(2.15, 1.4, 0.22)) * 0.92;
    diffuseColor.rgb = mix(diffuseColor.rgb, fallC, uFall);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), uSnow * 0.7);`;
  else if (matName === 'leafpine') seasonal = `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), uSnow * 0.45);`;
  sh.fragmentShader = 'uniform float uRim; uniform float uFall; uniform float uSnow;\n' + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + seasonal + '\n')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (SNOW_SKIP.has(matName) ? '' : SNOW_GLSL) + RIM_GLSL + '\n');
}
export function stdPatch(m) {
  if (!m.isMeshStandardMaterial) return m;
  m.onBeforeCompile = sh => rimPatch(sh, m.name);
  m.customProgramCacheKey = () => 'rim:' + (LEAF_MATS.has(m.name) ? 'leaf' : m.name === 'leafpine' ? 'pine' : '') + (SNOW_SKIP.has(m.name) ? 'ns' : 'sn');
  return m;
}
export function setLeafSeason(season) {
  U.uFall.value = season === 2 ? 0.95 : 0;
  U.uSnow.value = season === 3 ? 1 : 0;
  U.uIce.value = season === 3 ? 1 : 0;
  const tintK = season === 3 ? '#a8a490' : season === 2 ? '#c8a860' : '#ffffff';
  for (const m of G.seasonTintMats || []) m.color.copy(m.userData.base).multiply(new THREE.Color(tintK));
  for (const m of G.flowerMeshes || []) m.visible = season !== 3;
  for (const m of G.deciduous || []) m.visible = season !== 3;
  for (const o of T.obj) if (o && (o.kind === 'tree' || o.kind === 'fruit') && o.mesh) o.mesh.traverse(m => { if (m.isMesh && (/leaves/.test(m.name) || /leaves/.test(m.parent && m.parent.name))) m.visible = season !== 3; });
  if (G.summerFlowers) G.summerFlowers.visible = season === 1;
  if (G.lilyGroup) G.lilyGroup.visible = season !== 3;
}

// ------------------------------------------------------------------ tiles
// ground: 0 grass, 1 path, 2 water, 3 shore, 5 forest
export const T = {
  ground: new Uint8Array(W * H),
  block: new Uint8Array(W * H), // static blockers (buildings, forest)
  special: new Array(W * H).fill(null),
  obj: new Array(W * H).fill(null),
  soil: new Array(W * H).fill(null),
  crop: new Array(W * H).fill(null),
};

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------ models
export function prepModel(root) {
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.name === 'window') { m.emissive = new THREE.Color('#ffb84d'); m.emissiveIntensity = 0; G.windowMat = m; }
        if (m.name === 'lamp') { G.lampMat = m; }
        if (['weed', 'stalk', 'reed', 'reeds', 'cattail'].includes(m.name) && !m.userData.base) { m.userData.base = m.color.clone(); (G.seasonTintMats || (G.seasonTintMats = [])).push(m); }
        if (m.name === 'glass') { m.transparent = true; m.opacity = 0.75; }
        m.roughness = Math.max(m.roughness ?? 0.8, 0.45);
        stdPatch(m);
      }
    }
  });
}

const SWAY_MATS = new Set(['leaf', 'leaf2', 'leafpine', 'bush', 'weed', 'cropleaf', 'cropleaf2', 'husk', 'stalk', 'stem', 'petal',
  'flower_r', 'flower_y', 'flower_b', 'flower_w', 'fiber', 'seedhead']);
const NO_FLIP = THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');
const swayCache = new Map();
export function swayMat(m, amp, unique = false) {
  const key = m.uuid + ':' + amp;
  if (!unique && swayCache.has(key)) return swayCache.get(key);
  const c = m.clone();
  c.userData.swayBase = m; c.userData.swayAmp = amp;
  c.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uPlayer = U.uPlayer;
    const occ = false; // occlusion is handled by faders + the player silhouette (no screen-door dither)
    sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec3 uPlayer; varying float vOcc; varying float vSeed;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 swW = modelMatrix * vec4(0.0,0.0,0.0,1.0);
      #ifdef USE_INSTANCING
        swW = modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      #endif
      vSeed = fract(sin(dot(floor(swW.xz * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
      float swH = max(position.y, 0.0);
      float swP = uTime * 1.7 + swW.x * 0.37 + swW.z * 0.23;
      float swA = ${amp.toFixed(4)} * uWind * swH;
      transformed.x += (sin(swP) * 0.7 + sin(swP * 2.3 + 1.3) * 0.3) * swA;
      transformed.z += cos(swP * 0.83) * swA * 0.5;
      float oz = swW.z - uPlayer.z;
      vOcc = ${occ ? '1.0' : '0.0'} * step(abs(swW.x - uPlayer.x), 2.1) * step(-0.9, oz) * step(oz, 3.9) * step(0.85, position.y * length(modelMatrix[1].xyz));`);
    sh.fragmentShader = '#define HAS_SEED\nvarying float vOcc; varying float vSeed;\n' + sh.fragmentShader.replace('void main() {', `void main() {
      if (vOcc > 0.5) { vec2 fc = floor(gl_FragCoord.xy); if (mod(fc.x, 2.0) + mod(fc.y, 2.0) > 0.5) discard; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NO_FLIP);
    rimPatch(sh, m.name);
  };
  c.customProgramCacheKey = () => 'sway' + amp + (LEAF_MATS.has(m.name) ? 'leaf' : m.name === 'leafpine' ? 'pine' : '');
  if (!unique) swayCache.set(key, c);
  return c;
}
export function applySway(root, amp) {
  root.traverse(o => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) o.material = o.material.map(m => SWAY_MATS.has(m.name) ? swayMat(m, amp) : m);
    else if (SWAY_MATS.has(o.material.name)) o.material = swayMat(o.material, amp);
  });
}

// ------------------------------------------------------------------ occlusion fading (things in front of the player)
export const FADERS = [];
export function makeFader(obj, zone, minOp = 0.28) {
  const mats = [];
  const cl = m => { const c = m.userData.swayBase ? swayMat(m.userData.swayBase, m.userData.swayAmp, true) : stdPatch(m.clone()); c.transparent = true; c.userData.op0 = m.opacity ?? 1; mats.push(c); if (m.name === 'lamp') (G.lampMats || (G.lampMats = [])).push(c); if (m.name === 'window') (G.windowMats || (G.windowMats = [])).push(c); return c; };
  obj.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material); });
  const f = { obj, mats, zone, cur: 1, minOp };
  FADERS.push(f);
  return f;
}
export function removeFader(f) { const i = FADERS.indexOf(f); if (i >= 0) FADERS.splice(i, 1); }
export function updateFaders(p, dt) {
  for (const f of FADERS) {
    const z = f.zone;
    const inside = (p.x > z[0] && p.x < z[1] && p.z > z[2] && p.z < z[3]) || (f.when && f.when());
    const target = inside ? f.minOp : 1;
    if (Math.abs(f.cur - target) < 0.01) continue;
    f.cur += (target - f.cur) * Math.min(1, dt * 8);
    for (const m of f.mats) { m.opacity = f.cur * m.userData.op0; m.depthWrite = f.cur > 0.95; }
  }
}

export function clone(name) {
  const t = G.models[name];
  if (!t) { console.warn('missing model', name); return new THREE.Group(); }
  const c = t.clone(true);
  c.position.set(0, 0, 0); c.rotation.set(0, 0, 0);
  return c;
}

export function spawn(name, x, z, { rot = 0, scale = 1, sway = 0, parent = null } = {}) {
  const o = clone(name);
  o.position.set(x, 0, z); o.rotation.y = rot; o.scale.setScalar(scale);
  if (sway) applySway(o, sway);
  (parent || G.scene).add(o);
  return o;
}

/** Build instanced meshes for many copies of one model. placements: [{x,z,rot,scale}] */
export function instanceModel(name, placements, { sway = 0, shadow = true, deciduous = false } = {}) {
  const t = G.models[name];
  const group = new THREE.Group();
  if (!t || !placements.length) return group;
  t.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(t.matrixWorld).invert();
  const meshes = [];
  t.traverse(o => { if (o.isMesh) meshes.push(o); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (const mesh of meshes) {
    const local = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    let mat = mesh.material;
    if (sway && SWAY_MATS.has(mat.name)) mat = swayMat(mat, sway);
    const im = new THREE.InstancedMesh(mesh.geometry, mat, placements.length);
    placements.forEach((pl, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.rot || 0);
      s.setScalar(pl.scale || 1); p.set(pl.x, pl.y || 0, pl.z);
      m4.compose(p, q, s).multiply(local);
      im.setMatrixAt(i, m4);
    });
    im.castShadow = shadow; im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    if (deciduous && /leaves/.test(mesh.name || mesh.parent?.name || '')) (G.deciduous || (G.deciduous = [])).push(im);
  }
  G.scene.add(group);
  if (/^flowers/.test(name)) (G.flowerMeshes || (G.flowerMeshes = [])).push(group);
  return group;
}

// ------------------------------------------------------------------ map layout
export const POS = {
  house: { x: 13, z: 7 }, door: { x: 13, z: 9.6 }, bin: { x: 17.5, z: 9.5 }, mail: { x: 10.5, z: 10.4 },
  coop: { x: 27, z: 6.5 }, well: { x: 35.5, z: 8.5 }, stall: { x: 48, z: 8 }, hazel: { x: 48, z: 6.85 },
  pond: { x: 41, z: 27, rx: 6.8, rz: 4.6 }, tobias: { x: 33.6, z: 26.5 }, spawn: { x: 13.5, z: 11 },
  pen: { x0: 23, x1: 31, z0: 8, z1: 9.6 },
  workshop: { x: 40.5, z: 5.9 }, mira: { x: 37.7, z: 7.75 }, board: { x: 45.5, z: 13.4 }, junehouse: { x: 40.5, z: 16.9 }, cottage: { x: 51, z: 16.5 }, fountain: { x: 46.5, z: 16.5 }, bench: { x: 44.5, z: 18.5 },
};
export const LAMPS = [[20.5, 10.4], [33.5, 10.4], [43.5, 10.4], [52.5, 10.4], [35.5, 20.5], [11.2, 10.3], [44.4, 14.6], [49.5, 21.5]];

function setSpecial(x0, z0, x1, z1, kind) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = idx(x, z); T.block[i] = 1; T.special[i] = kind; }
}

export function inPond(x, z, pad = 0) {
  const p = POS.pond; const dx = (x - p.x) / (p.rx + pad), dz = (z - p.z) / (p.rz + pad);
  return dx * dx + dz * dz < 1;
}

export function genLayout() {
  T.ground.fill(0); T.block.fill(0); T.special.fill(null);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const i = idx(x, z);
    if (x < 3 || z < 3 || x >= W - 3 || z >= H - 3) { T.ground[i] = 5; T.block[i] = 1; T.special[i] = 'forest'; }
    const cx = x + 0.5, cz = z + 0.5;
    if (inPond(cx, cz, -0.35)) { T.ground[i] = 2; T.block[i] = 1; T.special[i] = 'water'; }
    else if (inPond(cx, cz, 1.0)) T.ground[i] = 3;
  }
  const path = (x0, z0, x1, z1) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (T.ground[idx(x, z)] === 0) T.ground[idx(x, z)] = 1; };
  path(12, 9, 14, 12); path(12, 11, W - 3, 12); path(16, 9, 18, 10); path(36, 12, 37, 21); path(26, 10, 27, 10);
  path(46, 9, 50, 10); path(34, 9, 36, 10); path(39, 8, 41, 10);
  path(47, 13, 48, 19); path(38, 19, 52, 20); path(40, 18, 41, 18); path(34, 5, 35, 8);
  setSpecial(10, 5, 15, 8, 'house');
  T.special[idx(12, 8)] = 'door'; T.special[idx(13, 8)] = 'door'; T.special[idx(14, 8)] = 'door';
  setSpecial(17, 9, 17, 9, 'bin');
  setSpecial(10, 10, 10, 10, 'mail');
  setSpecial(26, 5, 28, 7, 'coop');
  setSpecial(35, 8, 35, 8, 'well');
  setSpecial(46, 6, 49, 8, 'stall');
  setSpecial(45, 10, 45, 10, 'sign');
  setSpecial(37, 4, 43, 7, 'workshop');
  setSpecial(49, 15, 52, 17, 'cottage');
  setSpecial(45, 15, 47, 17, 'fountain');
  setSpecial(43, 18, 45, 18, 'bench');
  setSpecial(44, 13, 46, 13, 'board');
  setSpecial(38, 15, 42, 17, 'junehouse');
  setSpecial(33, 3, 36, 4, 'mine');
  setSpecial(0, 22, 2, 23, 'woods');
  path(3, 22, 7, 23);
  setSpecial(49, 13, 49, 13, 'planter'); setSpecial(10, 5, 11, 5, 'planter');
  setSpecial(25, 6, 25, 7, 'coop');
  for (const [x, z] of LAMPS) setSpecial(Math.floor(x), Math.floor(z), Math.floor(x), Math.floor(z), 'lamp');
  // chicken pen fences
  for (let x = 22; x <= 32; x++) if (x < 26 || x > 28) setSpecial(x, 10, x, 10, 'fence');
  for (let z = 3; z <= 9; z++) { setSpecial(22, z, 22, z, 'fence'); setSpecial(32, z, 32, z, 'fence'); }
  for (const [x, z] of [[44, 7], [44, 8], [51, 7], [52, 8], [36, 6], [43, 4], [53, 14], [52, 13], [48, 21]]) setSpecial(x, z, x, z, 'crate');
  for (const x of [37, 38]) setSpecial(x, 18, x, 18, 'fence');
}

// ------------------------------------------------------------------ farmhouse interior (a room placed off-map)
export const IO = { x: 120, z: 20 };
const IN_BLOCK = new Set(['2,-1', '-4,-3', '-3,-3', '-2,-3', '-1,-3', '0,-3', '1,-3', '2,-3', '3,-3', '2,-2', '3,-2', '-3,0', '1,-1', '-4,2', '3,2']);
const IN_SPECIAL = { '-4,-3': 'kitchen', '-3,-3': 'kitchen', '-2,-3': 'kitchen', '-1,-3': 'calendar', '0,-3': 'tv', '1,-3': 'fireplace', '2,-3': 'bed', '3,-3': 'bed', '2,-2': 'bed', '3,-2': 'bed', '-3,0': 'table', '-1,3': 'exit', '0,3': 'exit' };
export const MO = { x: 160, z: 20 };
export const MINE = { objs: new Map(), day: null };
const MINE_BLOCK = new Set(['2,0', '3,0', '2,1', '3,1', '-4,2', '-5,2', '-5,-4', '4,-4', '-5,3', '4,3', '2,-4']);
export function mineKey(x, z) { return `${x - MO.x},${z - MO.z}`; }
function mineWalkable(x, z) {
  const lx = x - MO.x, lz = z - MO.z;
  if (lx < -5 || lx > 4 || lz < -4 || lz > 3) return false;
  if (MINE_BLOCK.has(`${lx},${lz}`)) return false;
  return true;
}
export function interiorSpecial(x, z) {
  if (isRoom(G.room)) return roomSpecial(x, z);
  if (G.room === 'woods') { const o = WOODS.objs.get(woodsKey(x, z)); if (o) return o.kind; return woodsSpecial(x, z); }
  if (G.room === 'mine') { const lx = x - MO.x, lz = z - MO.z; if (G.mineHole && G.mineHole.x === x && G.mineHole.z === z) return 'hole'; if (G.mineChest && G.mineChest.x === x && G.mineChest.z === z) return 'chest'; if (G.mineHeart && Math.abs(x + 0.5 - G.mineHeart.x) < 1.1 && Math.abs(z + 0.5 - G.mineHeart.z) < 1.1) return 'heart'; return (lz === -4 && (lx === -1 || lx === 0)) ? 'ladder' : null; }
  return IN_SPECIAL[`${x - IO.x},${z - IO.z}`] || null;
}
function interiorWalkable(x, z) {
  if (G.room === 'mine') return mineWalkable(x, z);
  if (isRoom(G.room)) return roomWalkable(x, z);
  if (G.room === 'woods') return woodsWalkable(x, z);
  const lx = x - IO.x, lz = z - IO.z;
  if ((lz === 3) && (lx === -1 || lx === 0)) return true;
  if (lx < -4 || lx > 3 || lz < -3 || lz > 2) return false;
  return !IN_BLOCK.has(`${lx},${lz}`);
}

// colliders: buildings/water/forest are boxes; thin props & objects are circles so the player slides around them
const CIRCLE_SPECIAL = { lamp: 0.22, sign: 0.24, mail: 0.2, well: 0.85, planter: 0.5 };
const OBJ_R = { rock: 0.36, boulder: 0.58, weed: 0.28, branch: 0.3, stump: 0.4, tree: 0.46, pine: 0.5, fruit: 0.38, sprinkler: 0.26, qsprinkler: 0.28,
  scarecrow: 0.22, lamp_post: 0.22, flantern: 0.22, bushdeco: 0.52 };
const BOX = { box: true };
const POND = { pond: true };
export function colliderAt(x, z) {
  if (G.room === 'woods') { if (!woodsWalkable(x, z)) return BOX; return null; }
  if (G.indoors && G.room === 'mine') {
    if (!mineWalkable(x, z)) return BOX;
    const o = MINE.objs.get(mineKey(x, z));
    if (G.mineChest && G.mineChest.x === x && G.mineChest.z === z) return BOX;
    if (G.mineHeart && Math.hypot(x + 0.5 - G.mineHeart.x, z + 0.5 - G.mineHeart.z) < 0.8) return { r: 0.7, cx: G.mineHeart.x, cz: G.mineHeart.z };
    if (o && (o.kind === 'pool' || o.kind === 'wall')) return BOX;
    return o ? { r: 0.34, cx: x + 0.5, cz: z + 0.5 } : null;
  }
  if (G.indoors) return interiorWalkable(x, z) ? null : BOX;
  if (!inMap(x, z)) return BOX;
  const i = idx(x, z);
  if (T.block[i]) {
    const sp = T.special[i];
    if (sp === 'fountain') return { r: 1.3, cx: POS.fountain.x, cz: POS.fountain.z };
    if (sp === 'water') return POND;
    if (sp === 'dock') return null;
    if (CIRCLE_SPECIAL[sp]) return { r: CIRCLE_SPECIAL[sp], cx: x + 0.5, cz: z + 0.5 };
    return BOX;
  }
  const o = T.obj[i];
  if (o && o.solid) return OBJ_R[o.kind] ? { r: OBJ_R[o.kind], cx: x + 0.5, cz: z + 0.5 } : BOX;
  return null;
}

// ------------------------------------------------------------------ A* pathfinding for villagers
export function findPath(sx, sz, gx, gz) {
  const ok = (x, z) => inMap(x, z) && !T.block[idx(x, z)] && !(T.obj[idx(x, z)] && T.obj[idx(x, z)].solid);
  sx = Math.floor(sx); sz = Math.floor(sz); gx = Math.floor(gx); gz = Math.floor(gz);
  if (!inMap(sx, sz) || !inMap(gx, gz)) return null;
  const start = idx(sx, sz), goal = idx(gx, gz);
  const g = new Map([[start, 0]]), came = new Map(), open = [[start, 0]], closed = new Set();
  const hcost = i => Math.abs((i % W) - gx) + Math.abs(Math.floor(i / W) - gz);
  let iter = 0;
  while (open.length && iter++ < 4000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][1] < open[bi][1]) bi = k;
    const [cur] = open.splice(bi, 1)[0];
    if (cur === goal) {
      const path = []; let c = cur;
      while (c !== undefined) { path.push([c % W + 0.5, Math.floor(c / W) + 0.5]); c = came.get(c); }
      return path.reverse();
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cx = cur % W, cz = Math.floor(cur / W);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, nz = cz + dz, ni = idx(nx, nz);
      if (!ok(nx, nz) && ni !== goal) continue;
      if (dx && dz && (!ok(cx + dx, cz) || !ok(cx, cz + dz))) continue;
      const pathBonus = T.ground[ni] === 1 ? 0.7 : 1;
      const ng = g.get(cur) + (dx && dz ? 1.414 : 1) * pathBonus;
      if (ng < (g.get(ni) ?? Infinity)) { g.set(ni, ng); came.set(ni, cur); open.push([ni, ng + hcost(ni)]); }
    }
  }
  return null;
}

export function isWalkable(x, z) {
  if (G.indoors) return interiorWalkable(x, z);
  if (!inMap(x, z)) return false;
  const i = idx(x, z);
  if (T.block[i]) return false;
  const o = T.obj[i];
  if (o && o.solid) return false;
  return true;
}

// ------------------------------------------------------------------ ground texture
const PX = 20;
let groundCanvas, groundTex, groundMat;
function hash(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15; }
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const PALETTES = {
  spring: { g1: hex('#6fb347'), g2: hex('#8cc957'), g3: hex('#5a9d3c'), forest: hex('#4a7d36'), blade: '#86c955' },
  summer: { g1: hex('#5fa63e'), g2: hex('#7dbd4a'), g3: hex('#4d8f35'), forest: hex('#3f7131'), blade: '#74b846' },
  fall: { g1: hex('#958a46'), g2: hex('#ab9a4e'), g3: hex('#736a36'), forest: hex('#5e5428'), blade: '#a89440' },
  winter: { g1: hex('#e9eef3'), g2: hex('#f7f9fb'), g3: hex('#d5dee8'), forest: hex('#cfd8e2'), blade: '#e8eef4' },
};
const DIRT = hex('#c9a46c'), DIRT2 = hex('#b38d58'), SAND = hex('#dcc896'), MUD = hex('#4f6b55'), PATH_FALL = hex('#c4a070'), PATH_FALL2 = hex('#a8865a'), PATH_WIN = hex('#a39486'), PATH_WIN2 = hex('#8e8074');
let curPal = PALETTES.spring;
const SOIL_DRY = hex('#946a45'), SOIL_WET = hex('#5a3d2a'), SOIL_DRY_F = hex('#8a6a58'), SOIL_WET_F = hex('#4f3830');
const typeAt = (fx, fz) => { const x = Math.floor(fx), z = Math.floor(fz); if (!inMap(x, z)) return 5; return T.ground[idx(x, z)]; };
const soilAt = (fx, fz) => { const x = Math.floor(fx), z = Math.floor(fz); if (!inMap(x, z)) return null; return T.soil[idx(x, z)]; };
function groundPixel(px, py, d, o) {
  const P = curPal;
  const fx = px / PX, fz = py / PX;
  const ox = (vnoise(fx * 1.7, fz * 1.7) - 0.5) * 0.7, oz = (vnoise(fx * 1.7 + 31, fz * 1.7 + 17) - 0.5) * 0.7;
  let t = typeAt(fx + ox * 0.55, fz + oz * 0.55);
  if (t === 2 || t === 3) { t = inPond(fx + ox * 0.4, fz + oz * 0.4, 0.15) ? 2 : (inPond(fx + ox * 0.5, fz + oz * 0.5, 1.0) ? 3 : 0); }
  const n = fbm(fx * 0.35, fz * 0.35), n2 = vnoise(fx * 3.1, fz * 3.1), sp = hash(px, py);
  let c;
  // tilled soil: connected beds with soft, slightly ragged edges and furrows
  const so = soilAt(fx + ox * 0.32, fz + oz * 0.32);
  if (so) {
    const base = so.wet ? (so.fert ? SOIL_WET_F : SOIL_WET) : (so.fert ? SOIL_DRY_F : SOIL_DRY);
    const fr = (fz * 3 + vnoise(fx * 4, fz * 4) * 0.25) % 1;
    const furrow = fr < 0.14 ? 0.86 : fr < 0.26 ? 0.94 : fr > 0.9 ? 1.06 : 1.0;
    const edge = (soilAt(fx + ox * 0.32 + 0.13, fz + oz * 0.32) && soilAt(fx + ox * 0.32 - 0.13, fz + oz * 0.32) && soilAt(fx + ox * 0.32, fz + oz * 0.32 + 0.13) && soilAt(fx + ox * 0.32, fz + oz * 0.32 - 0.13)) ? 1 : 0.8;
    const lfx = fx - Math.floor(fx), lfz = fz - Math.floor(fz);
    const mound = 1.1 - Math.max(Math.abs(lfx - 0.5), Math.abs(lfz - 0.5)) * 0.45;
    const eg = Math.min(lfx, 1 - lfx, lfz, 1 - lfz) + (vnoise(fx * 9, fz * 9) - 0.5) * 0.03;
    const groove = eg < 0.04 ? 0.8 : eg < 0.09 ? 0.9 : 1;
    const clod = vnoise(fx * 11, fz * 11) > 0.72 ? 1.12 : vnoise(fx * 13 + 5, fz * 13) < 0.22 ? 0.88 : 1;
    const k = furrow * edge * mound * groove * clod * (0.9 + n2 * 0.2);
    c = base.map(v => v * k);
    if (sp > 0.97) c = c.map(v => v * 1.25);
    if (so.fert && sp < 0.04) c = [200, 210, 140];
    if (so.wet && sp > 0.992) c = c.map(v => v * 1.6);
  } else if (t === 0 || t === 5) {
    const base = t === 5 ? P.forest : P.g1;
    const k = Math.min(1, Math.max(0, (n - 0.35) * 2.2));
    c = [0, 1, 2].map(j => base[j] + (P.g2[j] - base[j]) * k * (t === 5 ? 0.4 : 1));
    const dk = n2 * 0.25; c = c.map((v, j) => v * (1 - dk * 0.35) + P.g3[j] * dk * 0.35);
    if (sp > 0.985) c = c.map(v => v * 1.12);
  } else if (t === 1) {
    const D1 = curPal === PALETTES.fall ? PATH_FALL : curPal === PALETTES.winter ? PATH_WIN : DIRT, D2 = curPal === PALETTES.fall ? PATH_FALL2 : curPal === PALETTES.winter ? PATH_WIN2 : DIRT2;
    const k = n2; c = [0, 1, 2].map(j => D1[j] * (1 - k * 0.4) + D2[j] * k * 0.4);
    if (sp > 0.975) c = c.map(v => v * 1.18); else if (sp < 0.02) c = c.map(v => v * 0.85);
  } else if (t === 3) {
    c = SAND.map(v => v * (0.93 + n2 * 0.1));
  } else {
    c = MUD.map(v => v * (0.8 + n2 * 0.2));
  }
  d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
}

export function paintGround(seasonName) {
  curPal = PALETTES[seasonName];
  const w = W * PX, h = H * PX;
  if (!groundCanvas) { groundCanvas = document.createElement('canvas'); groundCanvas.width = w; groundCanvas.height = h; }
  const ctx = groundCanvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) groundPixel(px, py, d, (py * w + px) * 4);
  // soften hard edges (paths against snow/grass) with a 5x5 blur applied only where the colour jumps
  const src = new Uint8ClampedArray(d);
  const lum = o => src[o] * 0.3 + src[o + 1] * 0.59 + src[o + 2] * 0.11;
  for (let py = 2; py < h - 2; py++) for (let px = 2; px < w - 2; px++) {
    const o = (py * w + px) * 4, l0 = lum(o);
    if (Math.abs(l0 - lum(o + 8)) < 28 && Math.abs(l0 - lum(o - 8)) < 28 && Math.abs(l0 - lum(o + w * 8)) < 28 && Math.abs(l0 - lum(o - w * 8)) < 28) continue;
    let r = 0, g = 0, b = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = o + (dy * w + dx) * 4; r += src[q]; g += src[q + 1]; b += src[q + 2]; }
    d[o] = r / 25; d[o + 1] = g / 25; d[o + 2] = b / 25;
  }
  ctx.putImageData(img, 0, 0);
  if (groundTex) groundTex.needsUpdate = true;
  if (G.outerGround) G.outerGround.material.color.setRGB(...curPal.forest.map(v => (v / 255) ** 2.2));
  if (G.grassMesh) G.grassMesh.material.color.set(curPal.blade);
  if (G.grassMesh) G.grassMesh.visible = seasonName !== 'winter';
  soilDirty.clear();
}
const soilDirty = new Set();
const SM = 2; // soil mask pixels per tile
const soilMaskData = new Uint8Array(W * SM * H * SM);
const soilMaskTex = new THREE.DataTexture(soilMaskData, W * SM, H * SM, THREE.RedFormat, THREE.UnsignedByteType);
soilMaskTex.magFilter = THREE.LinearFilter; soilMaskTex.minFilter = THREE.LinearFilter; soilMaskTex.needsUpdate = true;
U.uSoilMask.value = soilMaskTex;
function markSoil(x, z) {
  soilDirty.add(idx(x, z));
  const v = T.soil[idx(x, z)] ? 255 : 0;
  for (let dz = 0; dz < SM; dz++) for (let dx = 0; dx < SM; dx++) soilMaskData[(z * SM + dz) * W * SM + x * SM + dx] = v;
  soilMaskTex.needsUpdate = true;
}
/** repaint any tiles whose soil changed (called once per frame) */
export function flushSoil() {
  if (!soilDirty.size || !groundCanvas) return;
  const ctx = groundCanvas.getContext('2d');
  for (const i of soilDirty) {
    const x = i % W, z = Math.floor(i / W);
    const x0 = Math.max(0, Math.floor((x - 0.6) * PX)), z0 = Math.max(0, Math.floor((z - 0.6) * PX));
    const x1 = Math.min(W * PX, Math.ceil((x + 1.6) * PX)), z1 = Math.min(H * PX, Math.ceil((z + 1.6) * PX));
    const img = ctx.createImageData(x1 - x0, z1 - z0);
    for (let py = z0; py < z1; py++) for (let px = x0; px < x1; px++) groundPixel(px, py, img.data, ((py - z0) * (x1 - x0) + (px - x0)) * 4);
    ctx.putImageData(img, x0, z0);
  }
  soilDirty.clear();
  groundTex.needsUpdate = true;
}

const GLSL_NOISE = `
float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(gHash(i), gHash(i+vec2(1,0)), u.x), mix(gHash(i+vec2(0,1)), gHash(i+vec2(1,1)), u.x), u.y); }
`;

function groundMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uCloud = U.uCloud; sh.uniforms.uWet = U.uWet;
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWP; uniform float uTime; uniform float uCloud; uniform float uWet;\n' + GLSL_NOISE + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float gd = gNoise(vWP.xz * 7.0) * 0.6 + gNoise(vWP.xz * 23.0) * 0.4;
      diffuseColor.rgb *= 0.9 + gd * 0.2;
      vec2 cp = vWP.xz * 0.045 + vec2(uTime * 0.012, uTime * 0.006);
      float cl = gNoise(cp) * 0.6 + gNoise(cp * 2.3) * 0.4;
      diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.78, cl) * 0.26 * uCloud;
      diffuseColor.rgb *= 1.0 - uWet * (0.16 + gNoise(vWP.xz * 1.3) * 0.12);`);
  };
  return m;
}

// ------------------------------------------------------------------ grass blades
function grassGeometry() {
  const pos = [], col = [], r = rng(99);
  for (let b = 0; b < 5; b++) {
    const a = r() * Math.PI * 2, h = 0.18 + r() * 0.22, wdt = 0.035 + r() * 0.02;
    const ox = (r() - 0.5) * 0.25, oz = (r() - 0.5) * 0.25, lean = (r() - 0.5) * 0.15;
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = (u, v) => [ox + ca * u + Math.cos(a + 1.57) * lean * v, v, oz + sa * u + Math.sin(a + 1.57) * lean * v];
    const v0 = P(-wdt, 0), v1 = P(wdt, 0), v2 = P(-wdt * 0.55, h * 0.55), v3 = P(wdt * 0.55, h * 0.55), v4 = P(0, h);
    const c0 = 0.45, c1 = 0.8, c2 = 1.15;
    pos.push(...v0, ...v1, ...v3, ...v0, ...v3, ...v2, ...v2, ...v3, ...v4);
    col.push(c0, c0, c0, c0, c0, c0, c1, c1, c1, c0, c0, c0, c1, c1, c1, c1, c1, c1, c1, c1, c1, c1, c1, c1, c2, c2, c2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // normals pointing up look softer for grass
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
const grassRanges = new Map(); // tile index -> [start, count]
let grassMatrices = null;
export function buildGrass() {
  const r = rng(5);
  const list = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const g = T.ground[idx(x, z)];
    if (g !== 0 && g !== 5) continue;
    const n = g === 5 ? 3 : (r() < 0.6 ? 2 : 4);
    const start = list.length;
    for (let k = 0; k < n; k++) list.push({ x: x + r(), z: z + r(), rot: r() * 6.28, s: 0.7 + r() * 0.7 });
    grassRanges.set(idx(x, z), [start, n]);
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: PALETTES.spring.blade });
  mat.name = 'grassblade';
  const swayed = mat.clone();
  swayed.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uSoilMask = U.uSoilMask;
    sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform sampler2D uSoilMask;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 gw = modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float gp = uTime * 2.2 + gw.x * 0.5 + gw.z * 0.3;
      float gs = position.y * position.y * 2.2 * uWind;
      vec4 gwv = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      float soilM = texture2D(uSoilMask, gwv.xz / vec2(${W}.0, ${H}.0)).r;
      transformed.y *= 1.0 - smoothstep(0.25, 0.6, soilM);
      transformed.x += (sin(gp) * 0.55 + sin(gp * 2.7) * 0.2) * gs;
      transformed.z += cos(gp * 0.7) * gs * 0.35;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NO_FLIP);
  };
  const im = new THREE.InstancedMesh(grassGeometry(), swayed, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  list.forEach((b, i) => {
    q.setFromAxisAngle(up, b.rot);
    m4.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.s, b.s * (0.8 + r() * 0.5), b.s));
    im.setMatrixAt(i, m4);
    const v = 0.82 + r() * 0.34, pn = vnoise(b.x * 0.18, b.z * 0.18);
    const warm = Math.max(0, pn - 0.55) * 1.6, cool = Math.max(0, 0.45 - pn) * 1.6;
    c.setRGB(v * (1 + warm * 0.18 - cool * 0.12), v * (0.97 + r() * 0.08), v * (0.88 - warm * 0.2 + cool * 0.1)); im.setColorAt(i, c);
  });
  im.receiveShadow = true; im.castShadow = false;
  im.frustumCulled = false; im.renderOrder = 20;
  grassMatrices = new Float32Array(im.instanceMatrix.array);
  G.scene.add(im);
  G.grassMesh = im;
}
export function setGrassVisible(x, z, vis) {
  const rg = grassRanges.get(idx(x, z));
  if (!rg || !G.grassMesh) return;
  const arr = G.grassMesh.instanceMatrix.array;
  for (let k = rg[0]; k < rg[0] + rg[1]; k++) {
    for (let j = 0; j < 16; j++) arr[k * 16 + j] = vis ? grassMatrices[k * 16 + j] : 0;
  }
  G.grassMesh.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ water
function waterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uLight: { value: 1 }, uSky: { value: new THREE.Color('#9fd2f0') }, uSun: { value: new THREE.Color('#fff4dd') }, uRipples: U.uRipples, uSunDir: U.uSunDir, uIce: U.uIce },
    vertexShader: `varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: GLSL_NOISE + `
      varying vec2 vUv; varying vec3 vWP; uniform float uTime; uniform float uLight; uniform vec3 uSky; uniform vec3 uSun; uniform vec4 uRipples[6]; uniform vec3 uSunDir; uniform float uIce;
      float waves(vec2 p, float t) { return gNoise(p * 1.1 + vec2(t * 0.15, t * 0.07)) * 0.6 + gNoise(p * 2.6 - vec2(t * 0.11, -t * 0.17)) * 0.4; }
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        vec3 shallow = vec3(0.26, 0.66, 0.70), deep = vec3(0.05, 0.25, 0.44);
        vec3 col = mix(shallow, deep, smoothstep(0.05, 0.85, 1.0 - d));
        vec2 p = vWP.xz; float t = uTime;
        float h0 = waves(p, t), hx = waves(p + vec2(0.07, 0.0), t), hz = waves(p + vec2(0.0, 0.07), t);
        float ring = 0.0;
        for (int k = 0; k < 6; k++) {
          vec4 r = uRipples[k];
          float age = t - r.z;
          if (age < 0.0 || age > 3.0) continue;
          float rd = distance(p, r.xy);
          ring += exp(-pow((rd - age * 1.1) * 7.0, 2.0)) * exp(-age * 1.3) * r.w;
        }
        vec3 N = normalize(vec3((h0 - hx) * 3.5, 1.0, (h0 - hz) * 3.5 + ring * 0.4));
        vec3 V = normalize(cameraPosition - vWP);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col = mix(col, uSky, 0.1 + fres * 0.5);
        float rip = abs(sin((h0 * 5.0 + hx * 3.0) * 3.14159));
        col += (1.0 - smoothstep(0.0, 0.1, rip)) * 0.06 * (1.0 - d * 0.5);
        vec3 Hh = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, Hh), 0.0), 140.0);
        col += uSun * spec * 1.4;
        col += ring * 0.22;
        float foam = smoothstep(0.86, 0.97, d + (hx - 0.5) * 0.12);
        foam *= 0.75 + 0.25 * sin(t * 2.0 + atan(vUv.y - 0.5, vUv.x - 0.5) * 9.0);
        col = mix(col, vec3(0.93, 0.97, 1.0), foam * 0.65);
        if (uIce > 0.0) {
          float cr = gNoise(p * 1.7) * 0.6 + gNoise(p * 4.3) * 0.4;
          float crack = 1.0 - smoothstep(0.0, 0.035, abs(cr - 0.5));
          float frost = gNoise(p * 0.6);
          vec3 ice = mix(vec3(0.36, 0.56, 0.70), vec3(0.72, 0.84, 0.92), smoothstep(0.45, 1.0, d) * 0.9 + frost * 0.3);
          ice = mix(ice, vec3(0.92, 0.97, 1.0), crack * 0.7);
          vec3 Ni = normalize(vec3(0.0, 1.0, 0.0) + vec3(cr - 0.5, 0.0, frost - 0.5) * 0.15);
          ice += uSun * pow(max(dot(Ni, Hh), 0.0), 60.0) * 0.8;
          col = mix(col, ice, uIce);
        }
        col *= uLight * uLight * 0.85 + 0.15 * uLight;
        float a = mix(0.82, 0.95, 1.0 - d) * (1.0 - smoothstep(0.985, 1.0, d));
        a = mix(a, 0.98 * (1.0 - smoothstep(0.985, 1.0, d)), uIce);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  });
}

// ------------------------------------------------------------------ build static world
export function buildStatic() {
  const scene = G.scene;
  // ground
  paintGround('spring');
  groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 8;
  groundMat = groundMaterial(groundTex);
  const gg = new THREE.PlaneGeometry(W, H);
  gg.rotateX(-Math.PI / 2); gg.translate(W / 2, 0, H / 2);
  const ground = new THREE.Mesh(gg, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const og = new THREE.PlaneGeometry(260, 260); og.rotateX(-Math.PI / 2); og.translate(W / 2, -0.02, H / 2);
  const outerMat = groundMaterial(null); outerMat.color = new THREE.Color('#3f6f2f');
  G.outerGround = new THREE.Mesh(og, outerMat); G.outerGround.receiveShadow = true; scene.add(G.outerGround);
  paintGround('spring');

  buildGrass();

  // pond
  const p = POS.pond;
  const wg = new THREE.CircleGeometry(1, 72); wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, waterMaterial());
  water.scale.set(p.rx + 0.35, 1, p.rz + 0.35); water.position.set(p.x, 0.04, p.z);
  water.renderOrder = 2;
  scene.add(water); G.waterMesh = water;
  // pond bed (darker dish under water)
  const bed = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2f5547', roughness: 1 }));
  bed.scale.set(p.rx - 0.4, 1, p.rz - 0.4); bed.position.set(p.x, 0.01, p.z); scene.add(bed);

  // buildings & props
  const H_ = POS.house;
  makeFader(spawn('house', H_.x, H_.z), [9.6, 16.4, 2.2, 7.2], 0.32);
  const bin = spawn('shipping_bin', POS.bin.x, POS.bin.z);
  G.binLid = bin.getObjectByName('shipping_bin_lid');
  makeFader(spawn('workshop', POS.workshop.x, POS.workshop.z), [37.2, 44.0, 1.6, 5.4], 0.32);
  makeFader(spawn('cottage', POS.cottage.x, POS.cottage.z), [48.4, 54.0, 12.4, 15.8], 0.32);
  spawn('fountain', POS.fountain.x, POS.fountain.z);
  spawn('notice_board', POS.board.x, POS.board.z);
  spawn('mine_entrance', 34.9, 4.0);
  spawn('signpost', 4.4, 21.3, { rot: 0.3 });
  buildWoods();
  document.fonts.ready.then(() => makeSign('Whispering Woods', 0.92, 0.36, 4.4 + Math.sin(0.3) * 0.1, 1.05, 21.3 + Math.cos(0.3) * 0.1, 0.3, { bg: '#b9773e', fg: '#fff1d0', size: 52, wood: true }));

  G.mineRoom = spawn('mine_room', MO.x, MO.z);
  spawn('crate', MO.x - 4.0, MO.z + 2.8, { rot: 0.3 }); spawn('barrel', MO.x - 4.6, MO.z + 2.0); spawn('crate', MO.x - 4.7, MO.z + 2.9, { rot: 1.1, scale: 0.8 });
  G.mineShells = { earth: G.mineRoom, ice: spawn('mine_room_ice', MO.x, MO.z), basalt: spawn('mine_room_basalt', MO.x, MO.z) };
  for (const sh of Object.values(G.mineShells)) sh.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } });
  G.mineShells.ice.visible = false; G.mineShells.basalt.visible = false;
  G.mineLights = [];
  for (const [x, y, z, c, d, i] of [[-3.5, 2.0, -4.0, '#ffc47a', 9, 6], [0, 2.0, -4.0, '#ffc47a', 9, 6], [3.5, 2.0, -4.0, '#ffc47a', 9, 6], [-5.2, 0.6, -3.6, '#c07aff', 6, 5], [5.1, 0.6, -3.5, '#5ee0d0', 6, 5],
    [-5.3, 0.6, 3.2, '#5ee0d0', 5, 4], [5.2, 0.6, 3.0, '#c07aff', 5, 4], [0, 4, 3, '#8aa0ff', 12, 2]]) {
    const l = new THREE.PointLight(c, 0, d, 1.5); l.position.set(MO.x + x, y, MO.z + z); l.userData.base = i; scene.add(l); G.mineLights.push(l);
  }
  const voidPlane2 = new THREE.Mesh(new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#08070a' })); voidPlane2.position.set(MO.x, -0.07, MO.z); scene.add(voidPlane2);
  makeFader(spawn('june_house', POS.junehouse.x, POS.junehouse.z), [38.2, 42.8, 12.7, 15.6], 0.34).when = () => Math.abs(G.player.pos.x - 40.5) < 1.4 && G.player.pos.z > 18.2 && G.player.pos.z < 19.4 && !G.indoors;
  for (const [x, z, r] of [[43.0, 4.6, 1], [53.0, 14.2, 0.2]]) spawn('barrel', x, z, { rot: r });
  for (const [x, z, r] of [[36.9, 6.6, 0.2], [52.9, 13.2, 0.7], [48.4, 21.6, 1.2]]) spawn('crate', x, z, { rot: r });
  instanceModel('fence', [[37.5, 18.9], [38.5, 18.9]].map(([x, z]) => ({ x, z, rot: 0 })));
  instanceModel('flowers_r', [[38.3, 19.6], [42.6, 19.7], [52.1, 21.4], [53.0, 19.9]].map(([x, z]) => ({ x, z, rot: x })), { sway: 0.08, shadow: false });
  instanceModel('bush', [[37.4, 15.3, 0.8], [43.5, 13.2, 0.7], [53.2, 15.2, 0.9], [36.8, 3.7, 1]].map(([x, z, s]) => ({ x, z, rot: x, scale: s })), { sway: 0.03 });
  for (const [x, z] of [[49.5, 13.4], [11.3, 5.3]]) spawn('planter', x, z, { rot: 0 });
  // farmhouse interior, placed off-map
  G.interior = spawn('interior', IO.x, IO.z);
  G.interior.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = true; o.castShadow = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    o.material = ms.map(m => m.name === 'skysun' ? (G.inWindow = stdPatch(m.clone())) : m);
    if (o.material.length === 1) o.material = o.material[0];
  });
  buildRooms(spawn, stdPatch);
  G.inLights = [];
  for (const [x, y, z, c, d] of [[1.5, 0.6, -2.4, '#ff9a4a', 7], [0.5, 2.0, 0, '#ffd59a', 10], [-1.5, 0.4, -2.0, '#ff8a3a', 3]]) {
    const l = new THREE.PointLight(c, 0, d, 1.4); l.position.set(IO.x + x, y, IO.z + z); scene.add(l); G.inLights.push(l);
  }
  const roomShadow = new THREE.PointLight('#ffcf8a', 0, 9, 1.2); roomShadow.position.set(IO.x + 0.5, 2.3, IO.z + 0.5); roomShadow.castShadow = true;
  roomShadow.shadow.mapSize.set(1024, 1024); roomShadow.shadow.bias = -0.002; scene.add(roomShadow); G.inLights.push(roomShadow);
  const voidMat = new THREE.MeshBasicMaterial({ color: '#120d0a' });
  const voidPlane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), voidMat); voidPlane.position.set(IO.x, -0.06, IO.z); scene.add(voidPlane);
  document.fonts.ready.then(() => {
    makeSign("Hazel's Market", 1.2, 0.3, POS.stall.x, 2.95, POS.stall.z + 0.2 + 0.8, 0, { bg: '#f3e2b8', fg: '#8a3a22', size: 52 });
    makeSign("Mira's Workshop", 1.45, 0.34, POS.workshop.x, 2.95, POS.workshop.z + 2.04, 0, { bg: '#e6d3a3', fg: '#3c4a56', size: 52 });
    makeSign('Hollowbrook', 0.92, 0.42, 45.5 + Math.sin(0.15) * 0.1, 1.05, 10.5 + Math.cos(0.15) * 0.1, 0.15, { bg: '#b9773e', fg: '#fff1d0', size: 60, wood: true });
    makeSign('Notice Board', 1.0, 0.2, POS.board.x, 1.72, POS.board.z + 0.07, 0, { bg: '#7a4520', fg: '#ffe9b0', size: 40, wood: true });
  });
  buildFestivalDeco();
  spawn('bench', POS.bench.x, POS.bench.z);
  const fl2 = [];
  for (const [x, z] of [[43.3, 17.6], [49.6, 18.5], [52.5, 18.6], [45.2, 14.3], [48.1, 14.4], [37.3, 8.6], [42.7, 3.6]]) fl2.push({ x, z, rot: x * 3 });
  G.townFlowers = fl2;
  spawn('mailbox', POS.mail.x, POS.mail.z, { rot: 0.2 });
  makeFader(spawn('coop', POS.coop.x, POS.coop.z), [25.2, 28.8, 0, 6.2]);
  spawn('well', POS.well.x, POS.well.z);
  makeFader(spawn('shop_stall', POS.stall.x, POS.stall.z + 0.2), [45.6, 50.4, 3.4, 7.4], 0.32).when = () => !!(G.cutscene && G.cutscene.npc && G.cutscene.npc.id === 'hazel');
  spawn('signpost', 45.5, 10.5, { rot: 0.15 });
  for (const [x, z] of [[44.5, 7.5], [44.5, 8.6]]) spawn('crate', x, z, { rot: Math.random() });
  spawn('barrel', 51.5, 7.5); spawn('barrel', 52.4, 8.5); spawn('haybale', 29.8, 4.4, { rot: 0.4 }); spawn('haybale', 24.5, 4.2, { rot: 1.4 });
  G.lamps = [];
  for (const [x, z] of LAMPS) {
    makeFader(spawn('lamp_post', x, z), [x - 0.8, x + 0.8, z - 2.4, z + 0.1], 0.25);
    const l = new THREE.PointLight('#ffb85c', 0, 9, 1.6); l.position.set(x, 2.5, z); scene.add(l); G.lamps.push(l);
  }
  // window glow light for the house
  const wl = new THREE.PointLight('#ffb050', 0, 7, 1.6); wl.position.set(H_.x, 1.8, H_.z + 3.0); scene.add(wl); G.lamps.push(wl);

  // fences of the chicken pen
  const fences = [];
  for (let x = 22; x <= 32; x++) if (x < 26 || x > 28) fences.push({ x: x + 0.5, z: 10.5, rot: 0 });
  for (let z = 3; z <= 9; z++) { fences.push({ x: 22.5, z: z + 0.5, rot: Math.PI / 2 }); fences.push({ x: 32.5, z: z + 0.5, rot: Math.PI / 2 }); }
  instanceModel('fence', fences);

  // forest border + beyond the map
  const r = rng(42);
  const oaks = [], oaks2 = [], pines = [], bushes = [];
  for (let z = -10; z < H + 10; z += 1.25) for (let x = -12; x < W + 12; x += 1.25) {
    const inside = x >= 2.6 && z >= 2.6 && x <= W - 2.6 && z <= H - 2.6;
    if (inside) continue;
    if (x > -3 && x < 3.2 && z > 21.4 && z < 24.6) continue; // the trail into the woods
    const jx = x + (r() - 0.5) * 1.1, jz = z + (r() - 0.5) * 1.1;
    const pl = { x: jx, z: jz, rot: r() * 6.28, scale: 0.85 + r() * 0.55 };
    const k = (jz > H - 3.2 && jz < H + 2.5 && jx > 2 && jx < W - 2) ? 0.95 : r();
    if (k === 0.95) pl.scale *= 1.25;
    (k < 0.4 ? oaks : k < 0.62 ? oaks2 : k < 0.92 ? pines : bushes).push(pl);
  }
  instanceModel('tree_oak', oaks, { sway: 0.012, deciduous: true });
  instanceModel('tree_oak2', oaks2, { sway: 0.012, deciduous: true });
  instanceModel('tree_pine', pines, { sway: 0.008 });
  instanceModel('bush', bushes, { sway: 0.03 });

  // pond decoration
  const reeds = [], lilies = [], shoreRocks = [];
  for (let a = 0; a < Math.PI * 2; a += 0.22) {
    const rr = 1.0 + (r() - 0.5) * 0.12;
    const x = p.x + Math.cos(a) * (p.rx + 0.15) * rr, z = p.z + Math.sin(a) * (p.rz + 0.15) * rr;
    if (Math.abs(x - POS.tobias.x) < 2 && Math.abs(z - POS.tobias.z) < 2) continue;
    if (r() < 0.45) reeds.push({ x, z, rot: r() * 6, scale: 0.8 + r() * 0.6 });
    else if (r() < 0.3) shoreRocks.push({ x, z, rot: r() * 6, scale: 0.5 + r() * 0.5 });
  }
  for (let k = 0; k < 9; k++) {
    const a = r() * 6.28, d = 0.3 + r() * 0.55;
    lilies.push({ x: p.x + Math.cos(a) * p.rx * d, z: p.z + Math.sin(a) * p.rz * d, y: 0.05, rot: r() * 6, scale: 0.8 + r() * 0.6 });
  }
  instanceModel('reeds', reeds, { sway: 0.06 });
  G.lilyGroup = instanceModel('lilypad', lilies, { shadow: false }); G.lilies = lilies;
  // summer wildflower meadows
  const sf = { flowers_r: [], flowers_b: [], flowers_y: [] }, sk = Object.keys(sf);
  for (let k = 0; k < 140; k++) {
    const x = 3.5 + r() * (W - 7), z = 3.5 + r() * (H - 7), tx = Math.floor(x), tz = Math.floor(z);
    if (T.ground[idx(tx, tz)] !== 0 || T.block[idx(tx, tz)] || (x > 6 && x < 33 && z > 13 && z < 39)) continue;
    sf[sk[k % 3]].push({ x, z, rot: r() * 6, scale: 0.7 + r() * 0.5 });
  }
  G.summerFlowers = new THREE.Group(); G.scene.add(G.summerFlowers);
  for (const k of sk) G.summerFlowers.add(instanceModel(k, sf[k], { sway: 0.08, shadow: false }));
  G.summerFlowers.visible = false;
  instanceModel('rock', shoreRocks);

  // decorative flowers in the meadow / around house
  const fl = { flowers_r: [], flowers_b: [], flowers_y: [] };
  const keys = Object.keys(fl);
  for (let k = 0; k < 70; k++) {
    const x = 3.5 + r() * (W - 7), z = 3.5 + r() * (H - 7);
    const tx = Math.floor(x), tz = Math.floor(z);
    if (T.ground[idx(tx, tz)] !== 0 || T.block[idx(tx, tz)]) continue;
    if (x > 6 && x < 33 && z > 13 && z < 39) continue; // keep farm field clear
    fl[keys[k % 3]].push({ x, z, rot: r() * 6, scale: 0.8 + r() * 0.5 });
  }
  for (const k of keys) instanceModel(k, fl[k], { sway: 0.08, shadow: false });
  const houseFlowers = [{ x: 9.2, z: 9.6 }, { x: 16.6, z: 8.8 }, { x: 15.6, z: 9.6 }, { x: 10.3, z: 9.3 }].map(o => ({ ...o, rot: r() * 6 }));
  instanceModel('flowers_r', houseFlowers.slice(0, 2), { sway: 0.08 });
  instanceModel('flowers_y', G.townFlowers.filter((_, k) => k % 2), { sway: 0.08 }); instanceModel('flowers_b', G.townFlowers.filter((_, k) => !(k % 2)), { sway: 0.08 }); instanceModel('flowers_y', houseFlowers.slice(2), { sway: 0.08 });
  instanceModel('bush', [{ x: 9.3, z: 5.3, rot: 1 }, { x: 16.4, z: 4.9, rot: 2, scale: 0.9 }, { x: 25.2, z: 8.2, rot: 0.3, scale: 0.7 }], { sway: 0.03 });
}

// ------------------------------------------------------------------ signs & festival decorations
function makeSign(text, w, h, x, y, z, rot, { bg = '#f3e2b8', fg = '#4a2e1a', size = 48, wood = false } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  if (wood) for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(60,30,10,${0.08 + Math.random() * 0.08})`; g.fillRect(0, (k / 9) * c.height + Math.random() * 6, c.width, 2 + Math.random() * 3); }
  g.strokeStyle = 'rgba(60,30,10,0.35)'; g.lineWidth = 6; g.strokeRect(6, 6, c.width - 12, c.height - 12);
  let fs = size * (c.height / 128); g.font = `${fs}px 'Lilita One', 'Fredoka', sans-serif`;
  while (g.measureText(text).width > c.width * 0.86 && fs > 10) { fs -= 2; g.font = `${fs}px 'Lilita One', 'Fredoka', sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillText(text, c.width / 2 + 2, c.height / 2 + 4);
  g.fillStyle = fg; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stdPatch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })));
  m.position.set(x, y, z); m.rotation.y = rot; m.receiveShadow = true;
  G.scene.add(m);
  return m;
}

function buildFestivalDeco() {
  const grp = new THREE.Group(); grp.visible = false; G.scene.add(grp); G.festivalDeco = grp;
  const cols = ['#e74c5a', '#f2c94c', '#4fa3e0', '#7cc35a', '#f08a3a', '#c86ad8'];
  const flagGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.13, 0, 0), new THREE.Vector3(0.13, 0, 0), new THREE.Vector3(0, -0.3, 0)]);
  flagGeo.computeVertexNormals();
  const flagMats = cols.map(c => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }));
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb347', emissiveIntensity: 2.5 });
  G.festivalBulbs = bulbMat;
  const poleMat = new THREE.MeshStandardMaterial({ color: '#6b4528', roughness: 0.8 });
  const poles = [[43.5, 14.5, 2.6], [49.4, 13.0, 2.6], [43.6, 21.2, 2.6], [49.5, 21.5, 2.6], [52.6, 18.0, 2.6]];
  for (const [x, z, h] of poles) { if ((x === 43.5 && z === 14.5) || (x === 49.5 && z === 21.5)) continue; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, h, 6), poleMat); p.position.set(x, h / 2, z); p.castShadow = true; grp.add(p); }
  const lines = [[0, 1], [0, 2], [2, 3], [3, 4], [1, 4], [0, 3]];
  const lineMat = new THREE.LineBasicMaterial({ color: '#5a3a22' });
  for (const [a, b] of lines) {
    const A = new THREE.Vector3(poles[a][0], 2.5, poles[a][1]), Bv = new THREE.Vector3(poles[b][0], 2.5, poles[b][1]);
    const pts = [];
    const n = Math.round(A.distanceTo(Bv) * 3);
    for (let k = 0; k <= n; k++) { const t = k / n; const p = A.clone().lerp(Bv, t); p.y -= Math.sin(t * Math.PI) * 0.55; pts.push(p); }
    grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    pts.forEach((p, k) => {
      if (k === 0 || k === n) return;
      if (k % 2) { const f = new THREE.Mesh(flagGeo, flagMats[k % cols.length]); f.position.copy(p); f.lookAt(p.x + (Bv.z - A.z), p.y, p.z - (Bv.x - A.x)); grp.add(f); }
      else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat); b.position.copy(p); b.position.y -= 0.05; grp.add(b); }
    });
  }
  // a long table with treats
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.8), new THREE.MeshStandardMaterial({ color: '#f6efe0', roughness: 0.9 }));
  table.position.set(50.6, 0.75, 20.0); table.castShadow = true; table.receiveShadow = true; grp.add(table);
  for (const x of [49.6, 51.6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.6), poleMat); leg.position.set(x, 0.37, 20.0); grp.add(leg); }
  ['item_berrytart', 'item_pumpkinsoup', 'item_salad', 'item_omelet', 'item_bakedpotato'].forEach((n, k) => { const m = clone(n); m.position.set(49.7 + k * 0.45, 0.79, 20.0 + (k % 2 ? 0.15 : -0.15)); m.scale.setScalar(0.9); grp.add(m); });
  for (const [x, z] of [[44.2, 16.9], [52.2, 20.4]]) { const pl = clone('planter'); pl.position.set(x, 0, z); pl.rotation.y = 0.4; grp.add(pl); }
  for (const [x, z, r] of [[52.4, 21.6, -0.5], [41.6, 20.9, 0.45]]) { const st = clone('shop_stall'); st.position.set(x, 0, z); st.rotation.y = r; st.scale.setScalar(0.62); st.traverse(o => { if (o.isMesh) o.castShadow = true; }); grp.add(st); }
}
let seasonDeco = null;
export function setFestival(on) {
  if (G.festivalDeco) G.festivalDeco.visible = on;
  if (seasonDeco) { G.scene.remove(seasonDeco); seasonDeco = null; G.starLights = null; }
  if (G.treeFader) { removeFader(G.treeFader); G.treeFader = null; }
  if (!on) return;
  seasonDeco = new THREE.Group(); G.scene.add(seasonDeco);
  const s = G.season;
  if (s === 3) {
    // the Starfest tree, lit with ornaments and a star on top
    const tree = clone('tree_pine'); tree.position.set(43.5, 0, 16.4); tree.scale.setScalar(1.7); tree.traverse(o => { if (o.isMesh) o.castShadow = true; }); seasonDeco.add(tree); G.treeFader = makeFader(tree, [41.6, 45.4, 11.8, 16.6], 0.25);
    const cols = ['#ff4a4a', '#ffd84a', '#4ac8ff', '#9be36a', '#ff8ad8'];
    G.starLights = [];
    for (let k = 0; k < 26; k++) {
      const h = 0.8 + (k / 26) * 3.4, rr = (1 - k / 26) * 1.75 + 0.3, a = k * 2.399;
      const c = cols[k % cols.length];
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5, roughness: 0.3 });
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), m); b.position.set(43.5 + Math.cos(a) * rr, h, 16.4 + Math.sin(a) * rr); seasonDeco.add(b); G.starLights.push(m);
    }
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.14 : 0.34; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#ffe27a', emissive: '#ffc030', emissiveIntensity: 2.4 }));
    star.position.set(43.5, 4.55, 16.36); seasonDeco.add(star);
    const l = new THREE.PointLight('#ffd27a', 6, 9, 1.6); l.position.set(43.5, 3, 16.8); seasonDeco.add(l);
    for (const [x, z] of [[42.9, 17.3], [44.3, 17.1], [44.2, 15.9]]) { const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: ['#c83a3a', '#3a7ac8', '#3a9a4a'][Math.floor(x) % 3] })); box.position.set(x, 0.15, z); box.rotation.y = x; box.castShadow = true; seasonDeco.add(box);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: '#ffd84a' })); rib.position.set(x, 0.31, z); rib.rotation.y = x; seasonDeco.add(rib); }
  } else if (s === 2) {
    for (const [x, z, k] of [[43.2, 15.0, 1.6], [43.9, 15.5, 1.2], [49.8, 14.6, 1.5], [50.4, 15.2, 1.1], [44.2, 21.6, 1.4], [48.6, 21.5, 1.3]]) { const m = clone('item_pumpkin'); m.position.set(x, 0, z); m.scale.setScalar(k * 1.6); m.rotation.y = x; seasonDeco.add(m); }
    for (const [x, z, r] of [[42.9, 15.8, 0.4], [50.2, 14.0, 1.2]]) { const h = clone('haybale'); h.position.set(x, 0, z); h.rotation.y = r; seasonDeco.add(h); }
  } else if (s === 1) {
    const cols = ['#ff5a4a', '#ffb84a', '#ff7ab8', '#ffd84a'];
    G.starLights = [];
    for (let k = 0; k < 10; k++) {
      const c = cols[k % 4], m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 });
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), m); lan.scale.y = 1.2;
      lan.position.set(43 + k * 0.8, 2.55 + Math.sin(k * 0.7) * 0.12, 13.4); seasonDeco.add(lan); G.starLights.push(m);
    }
  }
}
export function updateFestivalDeco(t) { if (G.starLights) G.starLights.forEach((m, k) => { m.emissiveIntensity = 1.1 + Math.sin(t * 2.2 + k * 1.7) * 0.7; }); }

// ------------------------------------------------------------------ dynamic objects
export const OBJ_DEFS = {
  weed: { model: 'weed', solid: true, hp: 1, tool: 'scythe', sway: 0.12 },
  branch: { model: 'branch', solid: true, hp: 1, tool: 'axe' },
  rock: { model: 'rock', solid: true, hp: 1, tool: 'pickaxe' },
  boulder: { model: 'boulder', solid: true, hp: 6, tool: 'pickaxe' },
  stump: { model: 'stump', solid: true, hp: 4, tool: 'axe' },
  tree: { model: 'tree_oak', solid: true, hp: 8, tool: 'axe', sway: 0.012 },
  pine: { model: 'tree_pine', solid: true, hp: 8, tool: 'axe', sway: 0.008 },
  fruit: { model: 'tree_fruit', solid: true, hp: 999, sway: 0.01 },
  sprinkler: { model: 'item_sprinkler', solid: true, hp: 1, tool: 'pickaxe', item: 'sprinkler' },
  qsprinkler: { model: 'item_sprinkler', solid: true, hp: 1, tool: 'pickaxe', item: 'qsprinkler' },
  fence: { model: 'fence', solid: true, hp: 1, tool: 'axe', item: 'fence' },
  path_stone: { model: 'path_stone', solid: false, hp: 1, tool: 'pickaxe', item: 'path' },
  scarecrow: { model: 'scarecrow', solid: true, hp: 1, tool: 'axe', item: 'scarecrow' },
  flantern: { model: 'lamp_post', solid: true, hp: 1, tool: 'pickaxe', item: 'flantern' },
  lamp_post: { model: 'lamp_post', solid: true, hp: 1, tool: 'pickaxe', item: 'lamp' },
  forage: { model: null, solid: false, hp: 1 },
  bushdeco: { model: 'bush', solid: true, hp: 999, sway: 0.03 },
};

export function placeObj(kind, x, z, extra = {}) {
  const def = OBJ_DEFS[kind];
  const i = idx(x, z);
  const o = { kind, x, z, hp: def.hp, solid: def.solid, ...extra };
  const model = kind === 'forage' ? 'item_' + o.item : def.model;
  const r = rng(i * 7 + 3);
  o.rot = extra.rot ?? (kind === 'fence' ? 0 : r() * 6.28);
  o.scale = extra.scale ?? (kind === 'tree' || kind === 'pine' ? 0.8 + r() * 0.35 : kind === 'weed' ? 1.2 + r() * 0.4 : 1);
  o.mesh = spawn(model, x + 0.5, z + 0.5, { rot: o.rot, scale: o.scale * (kind === 'forage' ? 1.4 : 1), sway: def.sway || 0 });
  if (kind === 'forage') o.mesh.position.y = 0.02;
  if (kind === 'tree' || kind === 'pine' || kind === 'fruit') o.fader = makeFader(o.mesh, [x - 0.9, x + 1.9, z - 2.6, z + 0.6], 0.35);
  if (kind === 'sprinkler') o.mesh.scale.setScalar(1.6);
  if (kind === 'qsprinkler') { o.mesh.scale.setScalar(1.9); o.mesh.traverse(m => { if (m.isMesh && m.material.name === 'metal') { m.material = m.material.clone(); m.material.color.set('#e8b84a'); stdPatch(m.material); } }); }
  if (kind === 'fruit') { o.apples = o.mesh.getObjectByName('tree_fruit_apples'); if (o.apples) o.apples.visible = !!o.ripe; }
  if (kind === 'flantern') { o.mesh.traverse(m => { if (m.isMesh && m.material.name === 'lamp') { m.material = m.material.clone(); m.material.color.set('#ff8ad8'); m.material.emissive = new THREE.Color('#ff6ac8'); m.material.emissiveIntensity = 4; } }); const l = new THREE.PointLight('#ff8ad8', 0, 8, 1.6); l.position.set(x + 0.5, 2.5, z + 0.5); G.scene.add(l); G.lamps.push(l); o.light = l; }
  if (kind === 'lamp_post') { const l = new THREE.PointLight('#ffb85c', 0, 9, 1.6); l.position.set(x + 0.5, 2.5, z + 0.5); G.scene.add(l); G.lamps.push(l); o.light = l; }
  T.obj[i] = o;
  if (kind !== 'forage') setGrassVisible(x, z, kind === 'tree' || kind === 'pine' || kind === 'fruit' || kind === 'bushdeco' || kind === 'weed');
  return o;
}

export function removeObj(x, z) {
  const i = idx(x, z);
  const o = T.obj[i];
  if (!o) return;
  G.scene.remove(o.mesh);
  if (o.fader) removeFader(o.fader);
  if (o.light) { G.scene.remove(o.light); G.lamps = G.lamps.filter(l => l !== o.light); }
  T.obj[i] = null;
  if (!T.soil[i] && T.ground[i] === 0) setGrassVisible(x, z, true);
}

// ------------------------------------------------------------------ soil & crops
export function setSoil(x, z, on, wet = false, fert = undefined) {
  const i = idx(x, z);
  if (on && !T.soil[i]) {
    T.soil[i] = { wet: false, fert: false };
    setGrassVisible(x, z, false);
  } else if (!on && T.soil[i]) {
    T.soil[i] = null;
    if (T.crop[i]) setCrop(x, z, null);
    if (T.ground[i] === 0 && !T.obj[i]) setGrassVisible(x, z, true);
    markSoil(x, z);
    return;
  }
  if (T.soil[i]) {
    const s0 = T.soil[i];
    const f = fert !== undefined ? !!fert : s0.fert;
    if (s0.wet !== wet || s0.fert !== f || !s0.painted) { s0.wet = wet; s0.fert = f; s0.painted = true; markSoil(x, z); }
  }
}

const TAG_MATS = {};
function tagMat(m, type) { if (!TAG_MATS[type]) { TAG_MATS[type] = m.clone(); TAG_MATS[type].color.set(CROPS[type].tint); } return TAG_MATS[type]; }
export function cropStageModel(c) {
  const def = CROPS[c.type];
  if (c.dead) return 'crop_dead';
  if (c.age >= def.days) return `crop_${c.type}_3`;
  const f = c.age / def.days;
  if (c.age === 0 && !c.regrown) return 'crop_seed';
  if (c.regrown) return `crop_${c.type}_2`;
  if (f < 0.3) return 'crop_sprout';
  if (f < 0.65) return `crop_${c.type}_1`;
  return `crop_${c.type}_2`;
}

export function setCrop(x, z, c, pop = false) {
  const i = idx(x, z);
  const old = T.crop[i];
  const oldModel = old && old.model;
  if (old && old.mesh) G.scene.remove(old.mesh);
  T.crop[i] = c;
  if (!c) return;
  const name = cropStageModel(c);
  if (oldModel && oldModel !== name) pop = true;
  c.model = name;
  const r = rng(i * 13 + c.age);
  c.mesh = spawn(name, x + 0.5, z + 0.5, { rot: c.type === 'sunflower' ? (r() - 0.5) * 0.8 : r() * 6.28, sway: 0.05 });
  c.mesh.position.y = 0.01;
  if (name === 'crop_seed') c.mesh.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; o.material = ms.map(m => m.name === 'seedtag' ? tagMat(m, c.type) : m); if (o.material.length === 1) o.material = o.material[0]; } });
  const tall = (c.type === 'corn' || c.type === 'sunflower') && !name.endsWith('_1');
  c.mesh.scale.setScalar(name === 'crop_seed' ? 2.2 : name === 'crop_sprout' ? 2.3 : tall ? 1.05 : 1.4);
  if (pop) popIn(c.mesh);
}

export function isRipe(c) { return c && !c.dead && c.age >= CROPS[c.type].days; }

// ------------------------------------------------------------------ lighting & sky
const KEYS = [
  // hour, sun color, sun intensity, hemi sky, hemi ground, hemi int, background, water light, window glow
  [5.0, '#5866a8', 0.22, '#33478a', '#1c1e30', 0.28, '#18224a', 0.33, 0.9],
  [6.0, '#ffb07a', 1.1, '#ffc9a8', '#5a4636', 0.7, '#f0b08e', 0.75, 0],
  [7.5, '#ffe2bd', 2.3, '#d6e9ff', '#6a5a42', 0.95, '#a8d5ef', 0.95, 0],
  [12, '#fff6e8', 2.9, '#d2e8ff', '#6c5c44', 1.05, '#9fd2f0', 1.0, 0],
  [16.5, '#ffe6c0', 2.6, '#dde6f5', '#6c5a42', 0.98, '#a9d2ea', 1.0, 0],
  [18.5, '#ff9a5c', 1.6, '#f3b39a', '#5a4038', 0.8, '#f09a74', 0.85, 0.5],
  [19.6, '#d66a6a', 0.7, '#a07aa8', '#3a2e3a', 0.55, '#7a5a8a', 0.6, 1],
  [20.8, '#6a86ee', 0.22, '#2e4290', '#151a30', 0.22, '#111a40', 0.3, 1],
  [26.5, '#5e7ee0', 0.2, '#2a3c82', '#12152a', 0.2, '#0d1533', 0.28, 1],
];
const cA = new THREE.Color(), cB = new THREE.Color();
function lerpKey(h) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let k = 0; k < KEYS.length - 1; k++) if (h >= KEYS[k][0] && h <= KEYS[k + 1][0]) { a = KEYS[k]; b = KEYS[k + 1]; break; }
  const t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
  const col = j => cA.set(a[j]).lerp(cB.set(b[j]), t).clone();
  const num = j => a[j] + (b[j] - a[j]) * t;
  return { sun: col(1), sunI: num(2), sky: col(3), gnd: col(4), hemiI: num(5), bg: col(6), water: num(7), glow: num(8) };
}

export function setupLights() {
  G.hemi = new THREE.HemisphereLight('#d2e8ff', '#6c5c44', 1.0); G.scene.add(G.hemi);
  const sun = new THREE.DirectionalLight('#fff6e8', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 24; Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  G.scene.add(sun); G.scene.add(sun.target); G.sun = sun;
  G.scene.background = new THREE.Color('#9fd2f0');
}

export function updateLighting(hour, focus) {
  const k = lerpKey(hour);
  lightRoom(U.uTime.value);
  G.scene.fog = null;
  const rain = G.weather === 'rain';
  const grey = new THREE.Color('#8f9aa6');
  if (G.weather === 'fog' && !G.title) { const fk = Math.min(1, Math.max(0, (11.5 - hour) / 3.5)); k.sunI *= 1 - 0.55 * fk; k.sun.lerp(new THREE.Color('#e8e4dc'), 0.5 * fk); k.hemiI *= 1 + 0.15 * fk; }
  if (rain && G.storm) { k.sunI *= 0.7; k.bg.lerp(new THREE.Color('#3e4650'), 0.4); }
  if (rain) { k.sun.lerp(grey, 0.7); k.sunI *= 0.22; k.sky.lerp(new THREE.Color('#9fb0c4'), 0.6); k.gnd.lerp(new THREE.Color('#3f4a50'), 0.5); k.hemiI *= 1.05; k.bg.lerp(new THREE.Color('#5d6874'), 0.7); k.water *= 0.8; }
  if (G.season === 3 && !G.title && hour < 9) { const dk = Math.min(1, Math.max(0, (9 - hour) / 3)); k.sun.lerp(new THREE.Color('#e2e6f4'), 0.6 * dk); k.sky.lerp(new THREE.Color('#d4def0'), 0.55 * dk); k.bg.lerp(new THREE.Color('#c4d0e4'), 0.6 * dk); k.gnd.lerp(new THREE.Color('#7a8494'), 0.5 * dk); }
  if (G.weather === 'snow' && !G.title) { k.sun.lerp(new THREE.Color('#dfe6f0'), 0.5); k.sunI *= 0.5; k.sky.lerp(new THREE.Color('#e4ecf6'), 0.5); k.bg.lerp(new THREE.Color('#c8d2de'), 0.6); k.hemiI *= 1.12; }
  U.uWet.value += ((rain ? 1 : 0) - U.uWet.value) * 0.02;
  if (G.flash > 0) { k.hemiI += G.flash * 2.5; k.sky.lerp(new THREE.Color('#e8f0ff'), G.flash); G.flash = Math.max(0, G.flash - 0.06); }
  G.sun.color.copy(k.sun); G.sun.intensity = k.sunI;
  if (G.indoors && G.room === 'mine') {
    G.sun.intensity = 0; G.hemi.color.set(G.hemiTint || '#9aa4d8'); G.hemi.groundColor.set('#3a3442'); G.hemi.intensity = 0.85; G.scene.background.set('#08070a');
    for (const l of G.lamps || []) l.intensity = 0;
    if (G.inLights) for (const l of G.inLights) l.intensity = 0;
    const fl = 0.9 + Math.sin(U.uTime.value * 7) * 0.05;
    for (const l of G.mineLights) l.intensity = l.userData.base * fl;
    if (G.outerGround) G.outerGround.visible = false;
    return { glow: 0.8, night: false };
  }
  if (G.mineLights) for (const l of G.mineLights) l.intensity = 0;
  if (G.indoors && isRoom(G.room)) {
    G.sun.intensity = 0; G.hemi.color.set(G.room === 'workshop' ? '#ffcfa0' : '#ffd8b0'); G.hemi.groundColor.set('#4a3222'); G.hemi.intensity = 0.6; G.scene.background.set('#120d0a');
    if (G.inLights) for (const l of G.inLights) l.intensity = 0;
    for (const l of G.lamps || []) l.intensity = 0;
    if (G.outerGround) G.outerGround.visible = false;
    return { glow: 0.6, night: false };
  }
  if (G.indoors && G.room === 'house') {
    const k2 = lerpKey(hour); k.glow = k2.glow;
    G.sun.intensity = 0; G.hemi.color.set('#ffd8a8'); G.hemi.groundColor.set('#4a3222'); G.hemi.intensity = 0.55; G.scene.background.set('#120d0a');
    const fl = 0.85 + Math.sin(U.uTime.value * 9) * 0.06 + Math.sin(U.uTime.value * 23) * 0.04;
    G.inLights[0].intensity = 9 * fl; G.inLights[1].intensity = 7; G.inLights[2].intensity = 2.5 * fl; G.inLights[3].intensity = 6;
    for (const l of G.lamps || []) l.intensity = 0;
    if (G.outerGround) G.outerGround.visible = false;
    if (G.inWindow) { const nightK = Math.min(1, Math.max(0, k.glow)); G.inWindow.color.set('#bfe6ff').lerp(new THREE.Color('#1a2550'), nightK); G.inWindow.emissive.copy(G.inWindow.color); G.inWindow.emissiveIntensity = 1.2 - nightK * 0.9; }
    return { glow: 0.6, night: false };
  }
  if (G.inLights) for (const l of G.inLights) l.intensity = 0;
  if (G.mineLights) for (const l of G.mineLights) l.intensity = 0;
  if (G.outerGround) G.outerGround.visible = true;
  G.hemi.color.copy(k.sky); G.hemi.groundColor.copy(k.gnd); G.hemi.intensity = k.hemiI;
  G.scene.background.copy(k.bg);
  // sun arc
  const day = Math.min(1, Math.max(0, (hour - 6) / 14));
  const ang = Math.PI * (0.15 + 0.7 * day);
  const night = hour > 20.3 || hour < 5.6;
  const dir = night ? new THREE.Vector3(-0.35, 1, 0.45) : new THREE.Vector3(Math.cos(ang) * 0.9, 0.45 + Math.sin(ang) * 0.75, 0.55);
  dir.normalize();
  U.uSunDir.value.copy(dir);
  U.uRim.value = (rain ? 0.2 : 0.32) * (night ? 0.5 : 1);
  // snap the shadow camera to texels to avoid shimmering
  const fx = Math.round(focus.x * 2) / 2, fz = Math.round(focus.z * 2) / 2;
  G.sun.position.set(fx + dir.x * 40, dir.y * 40, fz + dir.z * 40);
  G.sun.target.position.set(fx, 0, fz);
  if (G.streamMat) G.streamMat.uniforms.uLight.value = k.water;
  if (G.waterMesh) { G.waterMesh.material.uniforms.uLight.value = k.water; G.waterMesh.material.uniforms.uSky.value.copy(k.bg).lerp(new THREE.Color('#ffffff'), 0.15); }
  const glow = k.glow;
  U.uNight.value = glow;
  for (const l of G.lamps || []) l.intensity = glow * 14;
  if (G.windowMat) G.windowMat.emissiveIntensity = glow * 2.2;
  if (G.lampMat) G.lampMat.emissiveIntensity = 0.12 + glow * 5;
  for (const m of G.lampMats || []) m.emissiveIntensity = 0.12 + glow * 5;
  for (const m of G.windowMats || []) m.emissiveIntensity = glow * 2.2;
  if (G.festivalBulbs) G.festivalBulbs.emissiveIntensity = 0.6 + glow * 3;
  U.uCloud.value = rain ? 0.3 : 1;
  U.uWind.value = rain ? (G.storm ? 3.0 : 1.8) : G.weather === 'snow' ? 1.4 : 1;
  // morning fog that burns off by late morning
  const fogK = G.weather === 'fog' && !G.title && !(G.indoors && G.room !== 'woods') ? Math.min(1, Math.max(0, (11.5 - hour) / 3.5)) : 0;
  if (fogK > 0.01) {
    if (!G.fogObj) G.fogObj = new THREE.Fog('#c8ccd0', 10, 40);
    G.scene.fog = G.fogObj;
    G.fogObj.color.copy(k.bg).lerp(new THREE.Color('#d6dade'), 0.6);
    G.fogObj.near = 21 - 3 * fogK; G.fogObj.far = 95 - 47 * fogK;
  } else G.scene.fog = null;
  return { glow, night };
}
