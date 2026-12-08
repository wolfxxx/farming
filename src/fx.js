// Visual effects: particles, item drops, rain, fireflies, butterflies, floating text.
import * as THREE from 'three';
import { G, W, H } from './state.js';
import { clone, U, POS, addRipple, T, isRipe, inPond, IO } from './world.js';
import { playAt } from './audio.js';

// ------------------------------------------------------------------ particles
const MAXP = 700;
let pMesh, gMesh, parts = [];
const dummy = new THREE.Object3D();
const col = new THREE.Color();
export function initFx() {
  const geo = new THREE.IcosahedronGeometry(0.06, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  pMesh = new THREE.InstancedMesh(geo, mat, MAXP);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.count = 0; pMesh.frustumCulled = false; pMesh.castShadow = false;
  pMesh.setColorAt(0, col.set('#fff'));
  G.scene.add(pMesh);
  gMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 300);
  gMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); gMesh.count = 0; gMesh.frustumCulled = false; gMesh.setColorAt(0, col.set('#fff'));
  G.scene.add(gMesh);
  initRain(); initFireflies(); initButterflies();
}

/** burst particles at world pos */
export function burst(pos, { n = 10, color = '#8a5c36', colors = null, speed = 2.2, up = 2.5, life = 0.7, size = 1, gravity = 9, spread = 1, shape = 'chunk', glow = false } = {}) {
  for (let i = 0; i < n; i++) {
    if (parts.length >= MAXP) parts.shift();
    const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
    parts.push({
      p: new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.3 * spread, pos.y + Math.random() * 0.1, pos.z + (Math.random() - 0.5) * 0.3 * spread),
      v: new THREE.Vector3(Math.cos(a) * s, up * (0.6 + Math.random() * 0.7), Math.sin(a) * s),
      life: life * (0.6 + Math.random() * 0.6), age: 0, size: size * (0.6 + Math.random() * 0.8), gravity,
      color: new THREE.Color(colors ? colors[i % colors.length] : color), spin: Math.random() * 10, shape, glow,
    });
  }
}

function updateParticles(dt) {
  let n = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.age += dt;
    if (q.age >= q.life) { parts.splice(i, 1); continue; }
    q.v.y -= q.gravity * dt;
    q.p.addScaledVector(q.v, dt);
    if (q.p.y < 0.02) { q.p.y = 0.02; q.v.multiplyScalar(0.4); q.v.y = Math.abs(q.v.y) * 0.3; }
  }
  let gn = 0;
  for (const q of parts) {
    const k = 1 - q.age / q.life;
    if (q.glow) {
      dummy.position.copy(q.p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(q.size * Math.min(1, k * 2.5)); dummy.updateMatrix();
      if (gn < 300) { gMesh.setMatrixAt(gn, dummy.matrix); gMesh.setColorAt(gn, q.color); gn++; }
      continue;
    }
    dummy.position.copy(q.p);
    dummy.rotation.set(q.spin * q.age, q.spin * q.age * 0.7, 0);
    const s = q.size * (q.shape === 'drop' ? Math.min(1, k * 2) : Math.min(1, k * 3));
    dummy.scale.set(s, q.shape === 'leaf' ? s * 0.25 : s, s);
    dummy.updateMatrix();
    pMesh.setMatrixAt(n, dummy.matrix);
    pMesh.setColorAt(n, q.color);
    n++;
  }
  pMesh.count = n;
  gMesh.count = gn; gMesh.instanceMatrix.needsUpdate = true; if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
  pMesh.instanceMatrix.needsUpdate = true;
  if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}

// ------------------------------------------------------------------ item drops that fly to the player
const drops = [];
export function dropItem(id, count, from, onCollect, q = 0) {
  for (let k = 0; k < count; k++) {
    const m = clone('item_' + (id.startsWith('seed_') ? 'seeds' : id));
    m.scale.setScalar(1.1);
    m.traverse(o => { if (o.isMesh) o.castShadow = true; });
    m.position.copy(from);
    const a = Math.random() * Math.PI * 2, s = 0.8 + Math.random() * 1.2;
    G.scene.add(m);
    drops.push({ m, id, v: new THREE.Vector3(Math.cos(a) * s, 4 + Math.random() * 1.5, Math.sin(a) * s), t: 0, bounced: 0, onCollect, delay: k * 0.05 });
  }
}
function updateDrops(dt) {
  const pp = G.player.pos;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    if (d.delay > 0) { d.delay -= dt; continue; }
    d.t += dt;
    if (d.t < 0.75) {
      d.v.y -= 14 * dt;
      d.m.position.addScaledVector(d.v, dt);
      if (d.m.position.y < 0.05) { d.m.position.y = 0.05; d.v.y = Math.abs(d.v.y) * 0.45; d.v.x *= 0.6; d.v.z *= 0.6; }
      d.m.rotation.y += dt * 4;
    } else {
      const target = new THREE.Vector3(pp.x, 0.9, pp.z);
      const dir = target.sub(d.m.position);
      const dist = dir.length();
      const sp = 6 + (d.t - 0.75) * 30;
      if (dist < 0.35) {
        G.scene.remove(d.m); drops.splice(i, 1);
        d.onCollect && d.onCollect(d.id);
        continue;
      }
      d.m.position.addScaledVector(dir.normalize(), Math.min(dist, sp * dt));
      d.m.scale.setScalar(Math.max(0.5, 1.1 - (d.t - 0.75)));
    }
  }
}

// ------------------------------------------------------------------ rain
let rain, rainPos, rainVel;
const RAIN_N = 1800;
function initRain() {
  const g = new THREE.BufferGeometry();
  rainPos = new Float32Array(RAIN_N * 6); rainVel = new Float32Array(RAIN_N);
  for (let i = 0; i < RAIN_N; i++) resetDrop(i, true);
  g.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe0f0', transparent: true, opacity: 0.45 }));
  rain.frustumCulled = false; rain.visible = false;
  G.scene.add(rain);
  // splash rings pool
}
function resetDrop(i, init) {
  const c = G.player ? G.player.pos : { x: 20, z: 20 };
  const x = c.x + (Math.random() - 0.5) * 40, z = c.z + (Math.random() - 0.5) * 34 - 4;
  const y = init ? Math.random() * 14 : 12 + Math.random() * 3;
  rainPos.set([x, y, z, x - 0.06, y + 0.55, z - 0.03], i * 6);
  rainVel[i] = 15 + Math.random() * 5;
}
function updateRain(dt) {
  rain.visible = G.weather === 'rain' && !G.title && (!G.indoors || G.room === 'woods');
  if (!rain.visible) return;
  for (let i = 0; i < RAIN_N; i++) {
    const o = i * 6;
    const dy = rainVel[i] * dt;
    rainPos[o + 1] -= dy; rainPos[o + 4] -= dy; rainPos[o] -= dy * 0.1; rainPos[o + 3] -= dy * 0.1;
    if (rainPos[o + 1] < 0) {
      if (Math.random() < 0.08) burst({ x: rainPos[o], y: 0.05, z: rainPos[o + 2] }, { n: 2, color: '#d8e8f5', speed: 0.6, up: 1.2, life: 0.25, size: 0.4, gravity: 8 });
      resetDrop(i, false);
    }
  }
  rain.geometry.attributes.position.needsUpdate = true;
}

// ------------------------------------------------------------------ fireflies (night) & butterflies (day)
let flies, flyData;
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.25, 'rgba(255,240,140,0.8)'); g.addColorStop(1, 'rgba(255,220,80,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function initFireflies() {
  const N = 90;
  flyData = [];
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const nearPond = i < 40;
    const a = Math.random() * 6.28;
    const bx = nearPond ? POS.pond.x + Math.cos(a) * (POS.pond.rx + 1 + Math.random() * 3) : 4 + Math.random() * (W - 8);
    const bz = nearPond ? POS.pond.z + Math.sin(a) * (POS.pond.rz + 1 + Math.random() * 3) : (Math.random() < 0.5 ? 3.5 + Math.random() * 3 : H - 7 + Math.random() * 3);
    flyData.push({ bx, bz, ph: Math.random() * 100, sp: 0.3 + Math.random() * 0.5 });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  flies = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff3a0' }));
  flies.frustumCulled = false;
  G.scene.add(flies);
}
function updateFireflies(dt) {
  const night = U.uNight.value;
  flies.visible = night > 0.3 && G.weather !== 'rain';
  if (!flies.visible) return;
  flies.material.opacity = Math.min(1, (night - 0.3) * 2) * (0.75 + Math.sin(G.t * 3) * 0.1);
  const p = flies.geometry.attributes.position.array;
  flyData.forEach((f, i) => {
    const t = G.t * f.sp + f.ph;
    p[i * 3] = f.bx + Math.sin(t) * 1.5 + Math.sin(t * 2.3) * 0.4;
    p[i * 3 + 1] = 0.6 + Math.sin(t * 1.7) * 0.4 + 0.4;
    p[i * 3 + 2] = f.bz + Math.cos(t * 0.9) * 1.5;
  });
  flies.geometry.attributes.position.needsUpdate = true;
}

let flutters = [];
function initButterflies() {
  const colors = ['#ffffff', '#ffd84a', '#ff9ec4', '#9ec8ff'];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(0.16, 0.12); wingGeo.translate(0.08, 0, 0);
    const mat = new THREE.MeshLambertMaterial({ color: colors[i % 4], side: THREE.DoubleSide });
    const l = new THREE.Mesh(wingGeo, mat), r = new THREE.Mesh(wingGeo, mat);
    r.scale.x = -1;
    g.add(l); g.add(r);
    g.userData = { l, r, home: new THREE.Vector3(5 + Math.random() * (W - 10), 0, 5 + Math.random() * (H - 10)), ph: Math.random() * 50 };
    G.scene.add(g); flutters.push(g);
  }
}
function updateButterflies(dt) {
  const day = U.uNight.value < 0.3 && G.weather !== 'rain';
  for (const b of flutters) {
    b.visible = day;
    if (!day) continue;
    const u = b.userData, t = G.t * 0.35 + u.ph;
    const x = u.home.x + Math.sin(t) * 3 + Math.sin(t * 2.7) * 0.8, z = u.home.z + Math.cos(t * 0.8) * 3;
    const nx = u.home.x + Math.sin(t + 0.05) * 3 + Math.sin((t + 0.05) * 2.7) * 0.8, nz = u.home.z + Math.cos((t + 0.05) * 0.8) * 3;
    b.position.set(x, 0.7 + Math.sin(t * 5) * 0.25, z);
    b.rotation.y = Math.atan2(nx - x, nz - z);
    const flap = Math.sin(G.t * 22 + u.ph) * 1.1;
    u.l.rotation.z = flap; u.r.rotation.z = -flap;
    u.l.rotation.x = u.r.rotation.x = -Math.PI / 2;
  }
}

// ------------------------------------------------------------------ water arc while watering
export function waterSplash(pos) {
  burst({ x: pos.x, y: 0.5, z: pos.z }, { n: 18, color: '#9fd6ff', speed: 1.1, up: 2.0, life: 0.55, size: 0.6, gravity: 10, shape: 'drop' });
}

// ------------------------------------------------------------------ floating text (DOM)
const floats = [];
export function floatText(text, pos, cls = '') {
  const el = document.createElement('div');
  el.className = 'float-text ' + cls; el.textContent = text;
  document.getElementById('floats').appendChild(el);
  floats.push({ el, pos: pos.clone ? pos.clone() : new THREE.Vector3(pos.x, pos.y, pos.z), t: 0 });
}
const v3 = new THREE.Vector3();
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > 1.4) { f.el.remove(); floats.splice(i, 1); continue; }
    v3.copy(f.pos); v3.y += 1.2 + f.t * 0.8; v3.project(G.camera);
    f.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * innerWidth}px, ${(-v3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${Math.min(1, f.t * 6)})`;
    f.el.style.opacity = f.t > 1 ? (1.4 - f.t) / 0.4 : 1;
  }
}

// ------------------------------------------------------------------ tweens (squash & pop)
const tweens = [];
export function squash(mesh, amt = 0.2) {
  if (!mesh) return;
  const base = mesh.userData.baseScale || (mesh.userData.baseScale = mesh.scale.clone());
  tweens.push({ mesh, t: 0, dur: 0.35, f: k => { const e = Math.sin(k * Math.PI * 2.5) * Math.exp(-k * 4) * amt; mesh.scale.set(base.x * (1 + e * 0.6), base.y * (1 - e), base.z * (1 + e * 0.6)); } });
}
export function popIn(mesh) {
  const base = mesh.scale.clone();
  mesh.scale.multiplyScalar(0.3);
  tweens.push({ mesh, t: 0, dur: 0.5, f: k => { const e = 1 - Math.cos(k * Math.PI * 3) * Math.exp(-k * 5); mesh.scale.set(base.x * e, base.y * e, base.z * e); } });
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.f(k);
    if (k >= 1) tweens.splice(i, 1);
  }
}
export function sparkleAt(x, y, z) {
  burst({ x, y, z }, { n: 2, colors: ['#fff6b0', '#ffffff', '#ffe066'], speed: 0.3, up: 0.8, gravity: -0.4, life: 0.9, size: 0.45, glow: true });
}
export function ripple(spot, strength = 1) { addRipple(spot.x, spot.z, strength); }

// ripe crops twinkle; fish occasionally jump in the pond
let twinkleT = 0, jumpT = 6;
function ambientLife(dt) {
  twinkleT -= dt;
  if (twinkleT <= 0 && G.player) {
    twinkleT = 0.25;
    const px = Math.floor(G.player.pos.x), pz = Math.floor(G.player.pos.z);
    for (let k = 0; k < 6; k++) {
      const x = px + Math.floor(Math.random() * 21) - 10, z = pz + Math.floor(Math.random() * 15) - 7;
      if (x < 0 || z < 0 || x >= W || z >= H) continue;
      const c = T.crop[z * W + x];
      if (c && isRipe(c)) { sparkleAt(x + 0.3 + Math.random() * 0.4, 0.5 + Math.random() * 0.4, z + 0.3 + Math.random() * 0.4); break; }
    }
  }
  if (G.weather === 'rain' && !G.indoors && Math.random() < dt * 8) {
    const a = Math.random() * 6.28, d = Math.random() * 0.85;
    addRipple(POS.pond.x + Math.cos(a) * POS.pond.rx * d, POS.pond.z + Math.sin(a) * POS.pond.rz * d, 0.35);
  }
  jumpT -= dt;
  if (jumpT <= 0) {
    jumpT = 7 + Math.random() * 14;
    const a = Math.random() * 6.28, d = Math.random() * 0.7;
    const x = POS.pond.x + Math.cos(a) * POS.pond.rx * d, z = POS.pond.z + Math.sin(a) * POS.pond.rz * d;
    if (inPond(x, z, -0.8)) {
      addRipple(x, z, 1.2);
      burst({ x, y: 0.1, z }, { n: 12, color: '#d8ecff', speed: 0.9, up: 2.6, life: 0.6, size: 0.5 });
      playAt('splash', { x, z }, { vol: 0.5 });
    }
  }
}

// ------------------------------------------------------------------ fireplace flames, rain splash rings, pond fish
let flameT = 0;
function flames(dt) {
  if (!G.indoors || G.room !== 'house') return;
  flameT -= dt;
  if (flameT > 0) return;
  flameT = 0.05;
  burst({ x: IO.x + 1.5 + (Math.random() - 0.5) * 0.3, y: 0.22, z: IO.z - 2.35 }, { n: 1, colors: ['#ffcf4a', '#ff8a2a', '#ff5a1a'], speed: 0.08, up: 0.9, gravity: -1.2, life: 0.55, size: 0.9, glow: true });
  if (Math.random() < 0.3) burst({ x: IO.x - 1.5 + (Math.random() - 0.5) * 0.2, y: 0.32, z: IO.z - 2.0 }, { n: 1, colors: ['#ffb04a', '#ff6a2a'], speed: 0.05, up: 0.4, gravity: -0.6, life: 0.35, size: 0.5, glow: true });
  if (Math.random() < 0.08) burst({ x: IO.x + 1.5, y: 0.5, z: IO.z - 2.35 }, { n: 1, color: '#ffe08a', speed: 0.2, up: 1.6, gravity: -0.4, life: 1.2, size: 0.25, glow: true });
}
const rings = [];
let ringGeo, ringT = 0;
function rainRings(dt) {
  if (!ringGeo) ringGeo = new THREE.RingGeometry(0.06, 0.085, 16).rotateX(-Math.PI / 2);
  const on = G.weather === 'rain' && !G.indoors && !G.title;
  ringT -= dt;
  if (on && ringT <= 0 && G.player) {
    ringT = 0.03;
    let r = rings.find(q => !q.m.visible);
    if (!r && rings.length < 40) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#dfe9f5', transparent: true, depthWrite: false })); m.renderOrder = 3; G.scene.add(m); r = { m, t: 0 }; rings.push(r); }
    if (r) { r.m.visible = true; r.t = 0; r.m.position.set(G.player.pos.x + (Math.random() - 0.5) * 22, 0.06, G.player.pos.z + (Math.random() - 0.5) * 16); }
  }
  for (const r of rings) {
    if (!r.m.visible) continue;
    r.t += dt;
    const k = r.t / 0.55;
    if (k >= 1) { r.m.visible = false; continue; }
    r.m.scale.setScalar(1 + k * 3.5); r.m.material.opacity = 0.55 * (1 - k);
  }
}
const fishes = [];
function pondFish(dt) {
  if (!fishes.length) {
    const mat = new THREE.MeshBasicMaterial({ color: '#163844', transparent: true, opacity: 0.4, depthWrite: false });
    for (let k = 0; k < 6; k++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12).rotateX(-Math.PI / 2), mat); body.scale.set(0.5, 1, 1.3); g.add(body);
      const tail = new THREE.Mesh(new THREE.CircleGeometry(0.1, 3).rotateX(-Math.PI / 2), mat); tail.position.z = -0.27; g.add(tail);
      g.position.set(POS.pond.x, 0.025, POS.pond.z); g.userData = { tail, a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.45, sp: (0.15 + Math.random() * 0.2) * (Math.random() < 0.5 ? 1 : -1), wob: Math.random() * 9 };
      g.renderOrder = 1; G.scene.add(g); fishes.push(g);
    }
  }
  for (const f of fishes) {
    const u = f.userData;
    u.a += u.sp * dt; u.wob += dt;
    const rr = u.r + Math.sin(u.wob * 0.4) * 0.08;
    const x = POS.pond.x + Math.cos(u.a) * POS.pond.rx * rr, z = POS.pond.z + Math.sin(u.a) * POS.pond.rz * rr;
    f.rotation.y = Math.atan2(x - f.position.x, z - f.position.z) || f.rotation.y;
    f.position.x = x; f.position.z = z;
    u.tail.rotation.y = Math.sin(u.wob * 8) * 0.5;
  }
}

// drifting petals (spring), leaves (fall) and snow (winter)
let driftT = 0;
function drift(dt) {
  if ((G.indoors && G.room !== 'woods') || G.title || !G.player || G.weather === 'rain' || G.summaryView) return;
  driftT -= dt;
  if (driftT > 0) return;
  const s = G.season;
  if (s === 1) return;
  const snowing = G.weather === 'snow';
  driftT = snowing ? 0.012 : s === 3 ? 0.05 : s === 2 ? 0.14 : 0.22;
  const cols = s === 0 ? ['#ffc6d9', '#fff0f5', '#ffb0c8'] : s === 2 ? ['#e0782a', '#c94a2a', '#e8b03a'] : ['#ffffff', '#eef4ff'];
  const p = G.player.pos;
  burst({ x: p.x + (Math.random() - 0.5) * 20, y: 4 + Math.random() * 2, z: p.z + (Math.random() - 0.5) * 14 - 2 },
    { n: s === 2 ? 2 : snowing ? 3 : 1, colors: cols, speed: snowing ? 0.9 : 0.6, up: 0, gravity: snowing ? 0.5 : 0.35, life: 7, size: s === 3 ? (snowing ? 0.5 : 0.4) : 0.8, shape: s === 3 ? 'drop' : 'leaf', glow: false });
}

// fountain water jets
let jetT = 0;
function fountain(dt) {
  if (G.indoors || !G.player || G.player.pos.distanceTo({ x: POS.fountain.x, y: 0, z: POS.fountain.z }) > 18) return;
  jetT -= dt; if (jetT > 0) return; jetT = 0.04;
  const a = Math.random() * 6.28;
  burst({ x: POS.fountain.x, y: 1.5, z: POS.fountain.z }, { n: 1, colors: ['#cfe8ff', '#ffffff', '#a8d8ff'], speed: 0.9, up: 2.2, gravity: 7, life: 0.7, size: 0.45 });
  if (Math.random() < 0.3) burst({ x: POS.fountain.x + Math.cos(a) * 0.5, y: 1.2, z: POS.fountain.z + Math.sin(a) * 0.5 }, { n: 1, color: '#e8f4ff', speed: 0.6, up: 0.8, gravity: 6, life: 0.5, size: 0.35 });
  if (Math.random() < 0.06) addRipple(POS.fountain.x + Math.cos(a) * 0.8, POS.fountain.z + Math.sin(a) * 0.8, 0.4);
}

export function updateFx(dt) {
  drift(dt); flames(dt); fountain(dt); rainRings(dt); pondFish(dt);
  updateParticles(dt); updateDrops(dt); updateRain(dt); updateFireflies(dt); updateButterflies(dt); updateFloats(dt); updateTweens(dt); ambientLife(dt);
}
