// Characters: rigged-part animation for player, villagers and chickens.
import * as THREE from 'three';
import { G, W, H } from './state.js';
import { clone, isWalkable, POS, colliderAt, findPath, ROOMS } from './world.js';
import { hostHere } from './rooms.js';

const tmp = new THREE.Vector3();
const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class Rig {
  constructor(modelName, prefix) {
    this.root = new THREE.Group();
    this.model = clone(modelName);
    this.root.add(this.model);
    const g = n => this.model.getObjectByName(`${prefix}_${n}`);
    this.body = g('body'); this.head = g('head'); this.armL = g('armL'); this.armR = g('armR'); this.legL = g('legL'); this.legR = g('legR');
    this.base = {};
    for (const k of ['body', 'head', 'armL', 'armR', 'legL', 'legR']) if (this[k]) this.base[k] = this[k].position.clone();
    this.phase = 0; this.facing = 0; this.moving = 0;
    this.shadow = blobShadow(0.45); this.root.add(this.shadow);
    const silMat = new THREE.ShaderMaterial({
      depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float r = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.42, 0.30, 0.14), vec3(1.0, 0.86, 0.45), smoothstep(0.25, 0.85, r)); gl_FragColor = vec4(c, 1.0); }',
    });
    const meshes = []; this.model.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) { o.renderOrder = 10; if (prefix !== 'player') continue; const sm = new THREE.Mesh(o.geometry, silMat); sm.renderOrder = 5; sm.castShadow = false; o.add(sm); }
    G.scene.add(this.root);
  }
  animate(dt, speed) {
    const st = this.style || { bounce: 0.05, swing: 0.7, sway: 0.04, lean: 0.06, cadence: 1 };
    this.moving += ((speed > 0.1 ? 1 : 0) - this.moving) * Math.min(1, dt * 10);
    this.phase += dt * (6 + speed * 1.9) * st.cadence;
    const s = Math.sin(this.phase), m = this.moving;
    const breathe = Math.sin(G.t * 2.2 + (this.seed || 0)) * 0.014 * (1 - m);
    if (this.legL) { this.legL.rotation.x = s * 0.75 * m; this.legR.rotation.x = -s * 0.75 * m; }
    if (this.body) {
      this.body.position.y = this.base.body.y + Math.abs(Math.cos(this.phase)) * st.bounce * m + breathe;
      this.body.rotation.z = Math.sin(this.phase) * st.sway * m + Math.sin(G.t * 0.9 + (this.seed || 0)) * 0.025 * (1 - m);
      this.body.rotation.x = st.lean * m;
      this.body.scale.y = 1 + Math.cos(this.phase * 2) * 0.03 * m * (st.bounce > 0.06 ? 1.6 : 1) + breathe * 0.8;
    }
    if (this.armL && !this.armLLock) { this.armL.rotation.x = -s * st.swing * m; this.armL.rotation.z = -0.08 - (1 - m) * 0.04 * Math.sin(G.t * 1.7); }
    if (this.armR && !this.armRLock) { this.armR.rotation.x = s * st.swing * m; this.armR.rotation.z = 0.08 + (1 - m) * 0.04 * Math.sin(G.t * 1.7); }
    if (this.head && !this.headLock) { this.head.rotation.y *= 0.9; this.head.rotation.x = 0; this.head.rotation.z = Math.sin(G.t * 1.3) * 0.03 * (1 - m); }
  }
}

let shadowTex;
export function blobShadow(r) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.position.y = 0.03; m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------------------ player
export class Player {
  constructor() {
    this.rig = new Rig('player', 'player');
    this.pos = new THREE.Vector3(POS.spawn.x, 0, POS.spawn.z);
    this.vel = new THREE.Vector3();
    this.facing = Math.PI; // facing +z is 0? model faces +Z at rot 0
    this.dir = new THREE.Vector2(0, 1);
    this.action = null; // {type, t, dur, onHit, hitAt, done}
    this.held = null; // Object3D in hand
    this.carry = null; // item shown above head
    this.stepT = 0;
    this.rig.root.position.copy(this.pos);
  }
  get busy() { return !!this.action; }
  facingTile() {
    const a = Math.round(Math.atan2(this.dir.x, this.dir.y) / (Math.PI / 4)) * (Math.PI / 4);
    let x = Math.floor(this.pos.x + Math.sin(a) * 0.9), z = Math.floor(this.pos.z + Math.cos(a) * 0.9);
    if (x === Math.floor(this.pos.x) && z === Math.floor(this.pos.z)) { x = Math.floor(this.pos.x + Math.sin(a) * 1.4); z = Math.floor(this.pos.z + Math.cos(a) * 1.4); }
    return { x, z };
  }
  tile() { return { x: Math.floor(this.pos.x), z: Math.floor(this.pos.z) }; }
  faceToward(x, z) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    if (Math.abs(dx) + Math.abs(dz) < 0.01) return;
    this.dir.set(dx, dz).normalize();
  }
  setHeldTool(name) {
    if (this.held) { this.held.parent.remove(this.held); this.held = null; }
    if (!name) return;
    const t = clone(name);
    t.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const holder = new THREE.Group();
    holder.add(t);
    // tool's handle runs along +Y; grip it near the lower part, pointing out of the fist
    t.position.y = -0.18;
    holder.position.set(0, -0.3, 0.02);
    holder.rotation.set(Math.PI / 2, 0, 0);
    if (name === 'tool_can') { t.position.set(0, 0, 0); holder.rotation.set(0, Math.PI / 2, 0); holder.position.set(0, -0.42, 0.05); t.scale.setScalar(0.9); }
    if (name === 'tool_rod') { t.position.y = -0.1; }
    this.rig.armR.add(holder);
    this.held = holder;
  }
  setCarry(itemModel) {
    if (this.carryName === itemModel) return;
    this.carryName = itemModel;
    if (this.carry) { this.rig.root.remove(this.carry); this.carry = null; }
    if (!itemModel) { this.rig.armLLock = this.rig.armRLock = false; return; }
    const c = clone(itemModel);
    c.scale.setScalar(1.3);
    c.position.set(0, 1.62, 0);
    this.rig.root.add(c);
    this.carry = c;
  }
  /** hold an item up overhead for a moment (cooking, special finds) */
  showOff(modelName, sec = 1.6) {
    if (this.shown) this.rig.root.remove(this.shown);
    const m = clone(modelName); m.scale.setScalar(1.6); m.position.set(0, 1.75, 0);
    this.rig.root.add(m); this.shown = m; this.shownT = sec;
  }
  startAction(type, dur, hitAt, onHit, tool) {
    this.action = { type, t: 0, dur, hitAt, onHit, hit: false };
    if (tool) this.setHeldTool(tool);
  }
  update(dt, input, speedMul = 1) {
    const r = this.rig;
    let speed = 0;
    if (!this.action) {
      const mv = new THREE.Vector2(input.x, input.z);
      if (mv.lengthSq() > 0) {
        mv.normalize();
        this.dir.copy(mv);
        const sp = 4.4 * speedMul;
        this.tryMove(mv.x * sp * dt, mv.y * sp * dt);
        speed = sp;
        this.stepT -= dt * speedMul;
        if (this.stepT <= 0) { this.stepT = 0.31; this.onStep && this.onStep(); }
      }
    }
    // rotate toward dir
    const target = Math.atan2(this.dir.x, this.dir.y);
    r.root.rotation.y = lerpAngle(r.root.rotation.y, target, Math.min(1, dt * 14));
    r.root.position.copy(this.pos);
    if (G.inBed) { r.root.rotation.set(-Math.PI / 2, 0, 0); r.root.position.y = 0.62; r.root.position.z += 0.55; r.animate(dt, 0); return; }
    if (r.root.rotation.x) { r.root.rotation.x = 0; r.root.rotation.z = 0; }
    r.animate(dt, speed);
    // carried item: arms up
    if (this.carry && !this.action) {
      r.armLLock = r.armRLock = true;
      r.armL.rotation.x = Math.PI * 0.92; r.armR.rotation.x = Math.PI * 0.92; r.armL.rotation.z = 0.25; r.armR.rotation.z = -0.25;
      this.carry.position.y = 1.62 + Math.abs(Math.cos(r.phase)) * 0.04 * r.moving;
      this.carry.rotation.y = -r.root.rotation.y + 0.6;
    }
    if (this.action) this.updateAction(dt);
    if (this.shown) {
      this.shownT -= dt;
      this.shown.rotation.y += dt * 2; this.shown.position.y = 1.75 + Math.sin(G.t * 4) * 0.05;
      r.armLLock = r.armRLock = true; r.armL.rotation.x = r.armR.rotation.x = Math.PI * 0.92;
      if (this.shownT <= 0) { this.rig.root.remove(this.shown); this.shown = null; r.armLLock = r.armRLock = false; }
    }
  }
  updateAction(dt) {
    const a = this.action, r = this.rig;
    a.t += dt;
    const p = Math.min(1, a.t / a.dur);
    r.armRLock = true; r.armLLock = true;
    if (this.carry) this.carry.visible = false;
    const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    if (a.type === 'swing' || a.type === 'chop') {
      // wind up overhead, strike down in front
      const up = -2.9, down = -0.5;
      let ang;
      if (p < 0.45) ang = THREE.MathUtils.lerp(-0.2, up, ease(p / 0.45));
      else if (p < 0.62) ang = THREE.MathUtils.lerp(up, down, (p - 0.45) / 0.17);
      else ang = THREE.MathUtils.lerp(down, -0.2, ease((p - 0.62) / 0.38));
      r.armR.rotation.x = ang; r.armL.rotation.x = ang * 0.9; r.armR.rotation.z = -0.15; r.armL.rotation.z = 0.15;
      r.body.rotation.x = p > 0.45 && p < 0.8 ? 0.2 : 0.02;
    } else if (a.type === 'sweep') {
      const ang = p < 0.35 ? THREE.MathUtils.lerp(0, -1.3, p / 0.35) : -1.3;
      r.armR.rotation.x = ang;
      r.armR.rotation.z = p < 0.35 ? THREE.MathUtils.lerp(0, 1.0, p / 0.35) : THREE.MathUtils.lerp(1.0, -1.2, ease((p - 0.35) / 0.65));
      r.body.rotation.y = p < 0.35 ? 0.3 * (p / 0.35) : THREE.MathUtils.lerp(0.3, -0.4, (p - 0.35) / 0.65);
      r.armL.rotation.x = 0.2;
    } else if (a.type === 'water') {
      r.armR.rotation.x = -1.2 + Math.sin(p * Math.PI) * 0.15; r.armR.rotation.z = 0;
      if (this.held) this.held.rotation.z = Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.9;
      r.armL.rotation.x = 0;
    } else if (a.type === 'cast') {
      const ang = p < 0.4 ? THREE.MathUtils.lerp(-0.4, -3.0, ease(p / 0.4)) : THREE.MathUtils.lerp(-3.0, -1.0, ease(Math.min(1, (p - 0.4) / 0.25)));
      r.armR.rotation.x = ang; r.armL.rotation.x = ang * 0.8;
    } else if (a.type === 'fish') {
      r.armR.rotation.x = -1.1 + Math.sin(G.t * 2) * 0.03; r.armL.rotation.x = -1.0;
      if (a.reel) { r.armR.rotation.x = -1.6 + Math.sin(G.t * 25) * 0.08; r.armL.rotation.x = -1.5; r.body.rotation.x = -0.15; }
    } else if (a.type === 'plant' || a.type === 'pick') {
      r.body.rotation.x = Math.sin(p * Math.PI) * 0.5;
      r.armR.rotation.x = -Math.sin(p * Math.PI) * 1.2; r.armL.rotation.x = -Math.sin(p * Math.PI) * 0.6;
    } else if (a.type === 'eat') {
      r.armR.rotation.x = -2.3 + Math.sin(p * 18) * 0.15; r.head.rotation.x = Math.sin(p * 18) * 0.1;
    } else if (a.type === 'dance') {
      const k = G.t * 6;
      r.armR.rotation.x = -2.6 + Math.sin(k) * 0.4; r.armL.rotation.x = -2.6 - Math.sin(k) * 0.4; r.armR.rotation.z = -0.3; r.armL.rotation.z = 0.3;
      r.root.position.y = Math.abs(Math.sin(k)) * 0.15; r.root.rotation.y += 0.06;
      r.legL.rotation.x = Math.sin(k) * 0.4; r.legR.rotation.x = -Math.sin(k) * 0.4;
    } else if (a.type === 'cook') {
      r.armR.rotation.x = -1.3 + Math.sin(p * 30) * 0.18; r.armR.rotation.z = 0.25 + Math.cos(p * 30) * 0.15;
      r.armL.rotation.x = -1.1; r.body.rotation.x = 0.12;
    } else if (a.type === 'stretch') {
      const k = Math.sin(p * Math.PI);
      r.armR.rotation.x = -2.9 * k; r.armL.rotation.x = -2.9 * k; r.armR.rotation.z = -0.4 * k; r.armL.rotation.z = 0.4 * k;
      r.body.rotation.x = -0.15 * k; r.head.rotation.x = -0.3 * k;
    } else if (a.type === 'pet') {
      r.body.rotation.x = 0.35; r.armR.rotation.x = -1.2; r.armR.rotation.z = Math.sin(p * 20) * 0.3;
    }
    if (!a.hit && p >= a.hitAt) { a.hit = true; a.onHit && a.onHit(); }
    if (a.type !== 'fish' && p >= 1) this.endAction();
  }
  endAction() {
    const r = this.rig;
    this.action = null;
    r.armRLock = r.armLLock = false; r.headLock = false;
    r.body.rotation.set(0, 0, 0); r.armR.rotation.z = 0.08; r.armL.rotation.z = -0.08;
    if (this.carry) this.carry.visible = true;
    this.setHeldTool(null);
    this.onActionEnd && this.onActionEnd();
  }
  tryMove(dx, dz) {
    // circle-vs-world collision with push-out: slides along walls and around posts/corners
    const R = 0.25;
    let nx = this.pos.x + dx, nz = this.pos.z + dz;
    for (let it = 0; it < 3; it++) {
      const bx = Math.floor(nx), bz = Math.floor(nz);
      let pondDone = false;
      for (let tz = bz - 1; tz <= bz + 1; tz++) for (let tx = bx - 1; tx <= bx + 1; tx++) {
        const c = colliderAt(tx, tz);
        if (!c) continue;
        if (c.pond) {
          if (pondDone) continue; pondDone = true;
          const P = POS.pond, ax = P.rx + 0.05 + R, az = P.rz + 0.05 + R;
          const ux = (nx - P.x) / ax, uz = (nz - P.z) / az, q = Math.hypot(ux, uz);
          if (q < 1 && q > 1e-4) { nx = P.x + ux / q * ax; nz = P.z + uz / q * az; }
          continue;
        }
        if (c.box) {
          const qx = Math.max(tx, Math.min(tx + 1, nx)), qz = Math.max(tz, Math.min(tz + 1, nz));
          const ex = nx - qx, ez = nz - qz, d = Math.hypot(ex, ez);
          if (d < R) {
            if (d > 1e-6) {
              nx += ex / d * (R - d); nz += ez / d * (R - d);
              // rounded-corner deflection so you glide past building corners
              const corner = (qx === tx || qx === tx + 1) && (qz === tz || qz === tz + 1) && (nx <= tx || nx >= tx + 1) && (nz <= tz || nz >= tz + 1);
              const ml = Math.hypot(dx, dz);
              if (corner && ml > 1e-6 && it === 0) {
                const head = -(ex * dx + ez * dz) / (d * ml);
                if (head > 0.6) { const ux = -ez / d, uz = ex / d; const sg = (ux * dx + uz * dz) >= 0 ? 1 : -1; nx += ux * sg * ml * 0.8; nz += uz * sg * ml * 0.8; }
              }
            }
            else { nx = this.pos.x; nz = this.pos.z; }
          }
        } else {
          const ex = nx - c.cx, ez = nz - c.cz, d = Math.hypot(ex, ez), rr = R + c.r;
          if (d < rr && d > 1e-6) {
            nx += ex / d * (rr - d); nz += ez / d * (rr - d);
            // deflect around round obstacles instead of stopping dead when walking straight at them
            const ml = Math.hypot(dx, dz);
            if (ml > 1e-6 && it === 0) {
              const head = -(ex * dx + ez * dz) / (d * ml);
              if (head > 0.6) { let tx = -ez / d, tz = ex / d; const sg = (tx * dx + tz * dz) >= 0 ? 1 : -1; const tsign = Math.abs(tx * dx + tz * dz) < 1e-4 ? 1 : sg; nx += tx * tsign * ml * 0.8; nz += tz * tsign * ml * 0.8; }
            }
          }
        }
      }
      for (const b of G.bodies || []) {
        if (b === this || b.visible === false) continue;
        const ex = nx - b.pos.x, ez = nz - b.pos.z, d = Math.hypot(ex, ez), rr = R + b.radius;
        if (d < rr && d > 1e-6) {
          nx += ex / d * (rr - d); nz += ez / d * (rr - d);
          const ml = Math.hypot(dx, dz);
          if (ml > 1e-6 && it === 0 && -(ex * dx + ez * dz) / (d * ml) > 0.5) { const ux = -ez / d, uz = ex / d; const sg = (ux * dx + uz * dz) >= 0 ? 1 : -1; nx += ux * sg * ml * 0.9; nz += uz * sg * ml * 0.9; }
        }
      }
    }
    // never move further than intended (prevents popping through thin gaps)
    const mx = nx - this.pos.x, mz = nz - this.pos.z, ml = Math.hypot(mx, mz), want = Math.hypot(dx, dz) * 1.2 + 0.001;
    if (ml > want) { nx = this.pos.x + mx / ml * want; nz = this.pos.z + mz / ml * want; }
    this.pos.x = nx; this.pos.z = nz;
    if (!G.indoors) { this.pos.x = Math.min(W - 0.5, Math.max(0.5, this.pos.x)); this.pos.z = Math.min(H - 0.5, Math.max(0.5, this.pos.z)); }
  }
}

// ------------------------------------------------------------------ villagers
export class NPC {
  constructor(id, modelName, schedule) {
    this.id = id;
    this.rig = new Rig(modelName, modelName);
    const first = schedule.find(e => e.x !== undefined);
    this.pos = new THREE.Vector3(first.x, 0, first.z);
    this.dir = new THREE.Vector2(0, 1);
    this.schedule = schedule; // [{from, x, z, face, pose}]
    this.radius = 0.35;
    this.target = null;
    this.bubble = null;
    this.lookAtPlayer = 0;
    this.visible = false; this.rig.root.visible = false;
    this.pose = null;
    this.rig.root.position.copy(this.pos);
  }
  emote(text) {
    this.emoteT = 1.2;
    if (this.onEmote) this.onEmote(this, text);
  }
  currentSlot(hour) {
    if (hostHere(this.id)) { const R = ROOMS[G.room], s = R.hostSpot; return this.hostSlot || (this.hostSlot = { x: R.origin.x + s.x, z: R.origin.z + s.z, face: s.face, pose: s.pose }); }
    if (G.festivalActive && this.festSlot) return this.festSlot;
    if (G.summaryView) return { away: true };
    let s = null;
    for (const e of this.schedule) if (hour >= e.from) s = e;
    return s;
  }
  update(dt, hour, player) {
    if (this.hosted && !hostHere(this.id)) { this.hosted = false; this.hostSlot = null; this.visible = false; this.rig.root.visible = false; this.lastSlot = null; this.path = null; return; }
    if (!this.hosted && hostHere(this.id)) {
      this.hosted = true; this.hostSlot = null; const s = this.currentSlot(hour);
      this.pos.set(s.x, 0, s.z); this.visible = true; this.rig.root.visible = true; this.lastSlot = null; this.path = null; this.leaveSlot = null;
    }
    let slot = this.currentSlot(hour);
    const wantVis = !!slot && !slot.away;
    const snap = G.ui === 'sleep' || G.summaryView || G.festivalActive || !this.home;
    if (wantVis && !this.visible) {
      this.visible = true; this.rig.root.visible = true; this.leaveSlot = null; this.lastSlot = null;
      if (snap) this.pos.set(slot.x, 0, slot.z); else { this.pos.set(this.home.x, 0, this.home.z); this.onDoor && this.onDoor(this); }
    }
    if (!wantVis && this.visible) {
      if (snap) { this.visible = false; this.rig.root.visible = false; return; }
      slot = this.leaveSlot || (this.leaveSlot = { x: this.home.x, z: this.home.z });
      this.leaveT = (this.leaveT || 0) + dt;
      if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) < 0.25 || (this.leaveT > 1.8 && Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) < 1.4)) { this.leaveT = 0; this.visible = false; this.rig.root.visible = false; this.onDoor && this.onDoor(this); return; }
    }
    if (!this.visible) return;
    let speed = 0;
    // follow an A* path along walkable tiles to the current schedule spot
    if (slot !== this.lastSlot) {
      this.lastSlot = slot;
      this.path = Math.hypot(slot.x - this.pos.x, slot.z - this.pos.z) > 1.5 ? findPath(this.pos.x, this.pos.z, slot.x, slot.z) : null;
      if (this.path) { this.path.shift(); if (this.path.length) this.path[this.path.length - 1] = [slot.x, slot.z]; else this.path = null; }
    }
    let gx = slot.x, gz = slot.z;
    if (this.path && this.path.length) {
      [gx, gz] = this.path[0];
      if (Math.hypot(gx - this.pos.x, gz - this.pos.z) < 0.2 && this.path.length > 1) { this.path.shift(); [gx, gz] = this.path[0]; }
    }
    const dx = gx - this.pos.x, dz = gz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const remain = Math.hypot(slot.x - this.pos.x, slot.z - this.pos.z);
    const blocked = G.talking === this.id || (player.pos.distanceTo(this.pos) < 0.95 && ((player.pos.x - this.pos.x) * dx + (player.pos.z - this.pos.z) * dz) > 0);
    if (remain > 0.08 && dist > 0.01 && !blocked) {
      const sp = Math.min(2.2, remain * 4);
      const st = Math.min(dist, sp * dt);
      this.pos.x += dx / dist * st; this.pos.z += dz / dist * st;
      this.dir.lerp(new THREE.Vector2(dx, dz).normalize(), Math.min(1, dt * 10)).normalize(); speed = sp;
    } else if (slot.face !== undefined) {
      this.dir.set(Math.sin(slot.face), Math.cos(slot.face));
    }
    this.pose = remain < 0.2 ? slot.pose : null;
    // idle: glance around now and then
    this.idleT = (this.idleT || Math.random() * 6) - dt;
    if (this.idleT < 0) { this.idleT = 3 + Math.random() * 5; this.glance = (Math.random() - 0.5) * 1.4; }
    // look at player when near
    const pd = player.pos.distanceTo(this.pos);
    let target = Math.atan2(this.dir.x, this.dir.y);
    if ((pd < 3 && speed < 0.1 && this.pose !== 'fish') || G.talking === this.id) target = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    if (G.ceremony && this.id !== 'june' && speed < 0.1) { const j = G.npcs.find(n => n.id === 'june'); if (j) target = Math.atan2(j.pos.x - this.pos.x, j.pos.z - this.pos.z); }

    this.rig.root.rotation.y = lerpAngle(this.rig.root.rotation.y, target, Math.min(1, dt * 6));
    this.rig.root.position.copy(this.pos);
    if (this.emoteT > 0) { this.emoteT -= dt; this.rig.root.position.y = Math.abs(Math.sin(this.emoteT * 10)) * 0.1 * Math.min(1, this.emoteT); }
    this.rig.animate(dt, speed);
    if (speed < 0.1 && !G.talking && this.glance && pd > 3) { this.rig.headLock = true; this.rig.head.rotation.y += (this.glance - this.rig.head.rotation.y) * Math.min(1, dt * 3); }
    else this.rig.headLock = false;
    if (this.pose === 'fish') {
      this.rig.armRLock = this.rig.armLLock = true;
      this.rig.armR.rotation.x = -1.1 + Math.sin(G.t * 1.5) * 0.04; this.rig.armL.rotation.x = -1.0;
      if (!this.rod) { this.rod = clone('tool_rod'); const h = new THREE.Group(); h.add(this.rod); this.rod.position.y = -0.1; h.position.set(0, -0.3, 0.02); h.rotation.set(Math.PI / 2 - 0.5, 0, 0); this.rig.armR.add(h); this.rodHolder = h; }
      this.rodHolder.visible = true;
    } else {
      this.rig.armRLock = this.rig.armLLock = false;
      if (this.rodHolder) this.rodHolder.visible = false;
      if (this.pose === 'counter' && pd < 4) { this.rig.armRLock = true; this.rig.armR.rotation.x = -0.4 + Math.sin(G.t * 6) * 0.35; this.rig.armR.rotation.z = 0.5; }
    }
    // working at the bench (Mira) and dancing (festival)
    if (this.pose === 'work') {
      this.rig.armRLock = true; const k = Math.sin(G.t * 7);
      this.rig.armR.rotation.x = -1.7 + k * 0.7; this.rig.armR.rotation.z = 0.2; this.rig.body.rotation.x = 0.12;
      if (k > 0.97 && !this.hitLatch) { this.hitLatch = true; this.onWork && this.onWork(this); } else if (k < 0.5) this.hitLatch = false;
    } else if (this.pose === 'dance') {
      this.rig.armRLock = this.rig.armLLock = true;
      const k = G.t * 5 + this.id.length;
      this.rig.armR.rotation.x = -2.6 + Math.sin(k) * 0.4; this.rig.armL.rotation.x = -2.6 - Math.sin(k) * 0.4;
      this.rig.armR.rotation.z = -0.3; this.rig.armL.rotation.z = 0.3;
      this.rig.root.position.y = Math.abs(Math.sin(k)) * 0.14;
      this.rig.root.rotation.y += Math.sin(G.t * 1.3 + this.id.length) * 0.03;
      this.rig.legL.rotation.x = Math.sin(k) * 0.4; this.rig.legR.rotation.x = -Math.sin(k) * 0.4;
    }
    // lute playing
    if (this.pose === 'lute') {
      if (!this.lute) { this.lute = clone('lute'); this.lute.scale.setScalar(1.3); this.rig.body.add(this.lute); this.lute.position.set(0.05, 0.22, 0.2); this.lute.rotation.set(0.3, 0, -0.9); }
      this.lute.visible = true;
      this.rig.armRLock = this.rig.armLLock = true;
      this.rig.armR.rotation.x = -0.9 + Math.sin(G.t * 14) * 0.15; this.rig.armR.rotation.z = 0.5;
      this.rig.armL.rotation.x = -1.2; this.rig.armL.rotation.z = -0.6;
      this.rig.head.rotation.z = Math.sin(G.t * 3.2) * 0.12;
      this.rig.body.position.y += Math.abs(Math.sin(G.t * 3.2)) * 0.02;
      if (Math.random() < 0.02 && this.onNote) this.onNote(this);
    } else if (this.lute) { this.lute.visible = false;
    }
  }
}

// ------------------------------------------------------------------ chickens
export class Chicken {
  constructor(x, z) {
    this.rig = { root: new THREE.Group() };
    this.model = clone('chicken');
    this.rig.root.add(this.model);
    this.body = this.model.getObjectByName('chicken_body');
    this.head = this.model.getObjectByName('chicken_head');
    this.legL = this.model.getObjectByName('chicken_legL');
    this.legR = this.model.getObjectByName('chicken_legR');
    this.rig.root.add(blobShadow(0.3));
    this.rig.root.scale.setScalar(1.15);
    G.scene.add(this.rig.root);
    this.pos = new THREE.Vector3(x, 0, z);
    this.target = null; this.wait = Math.random() * 3; this.peck = 0; this.phase = Math.random() * 10;
    this.radius = 0.25; this.heading = Math.random() * 6;
    this.happy = 0;
  }
  update(dt) {
    const pen = POS.pen;
    const night = G.minutes >= 19 * 60 || G.minutes < 6 * 60 + 20;
    if (night && !this.asleep) {
      const door = new THREE.Vector3(27.6, 0, 8.1), d = door.clone().sub(this.pos); d.y = 0;
      if (d.length() < 0.25) { this.asleep = true; this.rig.root.visible = false; return; }
      d.normalize(); this.pos.addScaledVector(d, dt * 1.4); this.heading = lerpAngle(this.heading, Math.atan2(d.x, d.z), Math.min(1, dt * 8));
      this.phase += dt * 16; this.legL.rotation.x = Math.sin(this.phase) * 0.7; this.legR.rotation.x = -Math.sin(this.phase) * 0.7;
      this.rig.root.position.x = this.pos.x; this.rig.root.position.z = this.pos.z; this.rig.root.rotation.y = this.heading;
      return;
    }
    if (this.asleep) { if (night) return; this.asleep = false; this.rig.root.visible = true; this.pos.set(27.6, 0, 8.3); }
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.peck > 0) { this.peck -= dt; this.head.rotation.x = Math.abs(Math.sin(this.peck * 14)) * 0.9; this.body.rotation.x = 0.25; }
      else { this.head.rotation.x *= 0.8; this.body.rotation.x *= 0.8; }
      if (this.wait <= 0) { this.target = new THREE.Vector3(pen.x0 + Math.random() * (pen.x1 - pen.x0), 0, 3.6 + Math.random() * (pen.z1 - 3.6)); if (Math.random() < 0.3) this.onCluck && this.onCluck(this); }
    } else if (this.target) {
      const d = tmp.copy(this.target).sub(this.pos); d.y = 0;
      const dist = d.length();
      if (dist < 0.1) { this.target = null; this.wait = 1 + Math.random() * 4; if (Math.random() < 0.6) this.peck = 1.2; }
      else {
        d.normalize();
        const nx = this.pos.x + d.x * 1.3 * dt, nz = this.pos.z + d.z * 1.3 * dt;
        if (isWalkable(Math.floor(nx), Math.floor(nz))) { this.pos.x = nx; this.pos.z = nz; } else { this.target = null; this.wait = 1; }
        this.heading = lerpAngle(this.heading, Math.atan2(d.x, d.z), Math.min(1, dt * 8));
        this.phase += dt * 16;
        this.legL.rotation.x = Math.sin(this.phase) * 0.7; this.legR.rotation.x = -Math.sin(this.phase) * 0.7;
        this.body.position.y = 0.3 + Math.abs(Math.sin(this.phase)) * 0.03;
      }
    }
    if (this.happy > 0) { this.happy -= dt; this.rig.root.position.y = Math.abs(Math.sin(this.happy * 12)) * 0.15; }
    this.rig.root.position.x = this.pos.x; this.rig.root.position.z = this.pos.z;
    this.rig.root.rotation.y = this.heading;
  }
  dispose() { G.scene.remove(this.rig.root); }
}

// ------------------------------------------------------------------ dairy cows
export const BARN = { x: 5.5, z: 14.5, door: { x: 5.5, z: 16.6 }, pad: { x0: 3.8, x1: 9.2, z0: 17.2, z1: 20.6 } };
export class Cow {
  constructor(x, z) {
    this.rig = { root: new THREE.Group() };
    this.model = clone('cow'); this.rig.root.add(this.model);
    this.body = this.model.getObjectByName('cow_body'); this.head = this.model.getObjectByName('cow_head');
    this.legs = [0, 1, 2, 3].map(k => this.model.getObjectByName('cow_leg' + k));
    this.rig.root.add(blobShadow(0.6));
    G.scene.add(this.rig.root);
    this.pos = new THREE.Vector3(x, 0, z); this.target = null; this.wait = Math.random() * 3; this.phase = Math.random() * 10; this.heading = Math.random() * 6; this.graze = 0; this.happy = 0; this.radius = 0.5;
  }
  update(dt) {
    const pad = BARN.pad, night = G.minutes >= 19 * 60 || G.minutes < 6 * 60 + 30;
    if (night && !this.asleep) {
      const d = new THREE.Vector3(BARN.door.x, 0, BARN.door.z).sub(this.pos); d.y = 0;
      if (d.length() < 0.3) { this.asleep = true; this.rig.root.visible = false; return; }
      d.normalize(); this.pos.addScaledVector(d, dt * 1.0); this.heading = lerpAngle(this.heading, Math.atan2(d.x, d.z), Math.min(1, dt * 5)); this.walk(dt, 1);
      this.place(); return;
    }
    if (this.asleep) { if (night) return; this.asleep = false; this.rig.root.visible = true; this.pos.set(BARN.door.x, 0, BARN.door.z + 0.4); }
    if (this.wait > 0) {
      this.wait -= dt;
      this.graze += ((this.grazing ? 1 : 0) - this.graze) * Math.min(1, dt * 3);
      if (this.head) this.head.rotation.x = this.graze * 0.7;
      this.walk(dt, 0);
      if (this.wait <= 0) { this.grazing = false; this.target = new THREE.Vector3(pad.x0 + Math.random() * (pad.x1 - pad.x0), 0, pad.z0 + Math.random() * (pad.z1 - pad.z0)); if (Math.random() < 0.25) this.onMoo && this.onMoo(this); }
    } else if (this.target) {
      const d = tmp.copy(this.target).sub(this.pos); d.y = 0;
      if (d.length() < 0.15) { this.target = null; this.wait = 3 + Math.random() * 6; this.grazing = Math.random() < 0.7; }
      else {
        d.normalize();
        const nx = this.pos.x + d.x * 0.7 * dt, nz = this.pos.z + d.z * 0.7 * dt;
        if (isWalkable(Math.floor(nx), Math.floor(nz))) { this.pos.x = nx; this.pos.z = nz; } else { this.target = null; this.wait = 2; }
        this.heading = lerpAngle(this.heading, Math.atan2(d.x, d.z), Math.min(1, dt * 3));
        this.walk(dt, 1);
      }
    }
    if (this.happy > 0) { this.happy -= dt; this.rig.root.position.y = Math.abs(Math.sin(this.happy * 9)) * 0.08; }
    this.place();
  }
  walk(dt, m) {
    this.phase += dt * 7 * m;
    this.legs.forEach((l, k) => { if (l) l.rotation.x = Math.sin(this.phase + (k % 2 ? Math.PI : 0) + (k > 1 ? Math.PI : 0)) * 0.45 * m; });
    if (this.body) this.body.position.y = 0.62 + Math.abs(Math.sin(this.phase)) * 0.02 * m;
  }
  place() { this.rig.root.position.x = this.pos.x; this.rig.root.position.z = this.pos.z; this.rig.root.rotation.y = this.heading; }
  dispose() { G.scene.remove(this.rig.root); }
}

// ------------------------------------------------------------------ town cat
export class Cat {
  constructor(x, z) {
    this.root = new THREE.Group();
    this.model = clone('cat'); this.root.add(this.model);
    this.body = this.model.getObjectByName('cat_body'); this.head = this.model.getObjectByName('cat_head');
    this.root.add(blobShadow(0.3)); G.scene.add(this.root);
    this.pos = new THREE.Vector3(x, 0, z); this.target = null; this.wait = 2; this.heading = 0; this.phase = 0; this.sleep = 0; this.radius = 0.2;
  }
  update(dt) {
    if (G.indoors) { this.root.visible = false; return; }
    this.root.visible = true;
    const near = G.player.pos.distanceTo(this.pos);
    if (this.sleep > 0) { this.sleep -= dt; this.body.scale.y = 0.85 + Math.sin(G.t * 2) * 0.03; this.head.rotation.x = 0.5; }
    else { this.body.scale.y = 1; this.head.rotation.x *= 0.9; }
    if (this.wait > 0) {
      this.wait -= dt;
      if (near < 4) this.head.rotation.y = Math.atan2(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z) - this.heading;
      if (this.wait <= 0) {
        for (let k = 0; k < 10; k++) {
          const tx = 36 + Math.random() * 17, tz = 9 + Math.random() * 12;
          if (isWalkable(Math.floor(tx), Math.floor(tz))) { this.target = new THREE.Vector3(tx, 0, tz); break; }
        }
        if (Math.random() < 0.3) { this.sleep = 6 + Math.random() * 8; this.target = null; this.wait = this.sleep; }
      }
    } else if (this.target) {
      const d = tmp.copy(this.target).sub(this.pos); d.y = 0;
      const dist = d.length();
      if (dist < 0.1) { this.target = null; this.wait = 2 + Math.random() * 6; }
      else {
        d.normalize();
        const nx = this.pos.x + d.x * 1.6 * dt, nz = this.pos.z + d.z * 1.6 * dt;
        if (isWalkable(Math.floor(nx), Math.floor(nz))) { this.pos.x = nx; this.pos.z = nz; } else { this.target = null; this.wait = 1; }
        this.heading = lerpAngle(this.heading, Math.atan2(d.x, d.z), Math.min(1, dt * 8));
        this.phase += dt * 14; this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.025;
      }
    }
    if (this.happy > 0) { this.happy -= dt; this.root.position.y = Math.abs(Math.sin(this.happy * 10)) * 0.08; } else this.root.position.y = 0;
    this.root.position.x = this.pos.x; this.root.position.z = this.pos.z;
    this.root.rotation.y = this.heading;
  }
}
