import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { G, W, H, idx, inMap } from './state.js';
import { ITEMS } from './data.js';
import * as World from './world.js';
import { T, U, POS } from './world.js';
import { Player, NPC, Cat } from './entities.js';
import { initFx, updateFx } from './fx.js';
import * as Game from './game.js';
import * as UI from './ui.js';
import { updateProjects, resetProjects, applyProjects } from './projects.js';
import { initAudio, resumeAudio, play, playAt, setAmbience, setMusic, applyVolumes, updateCritters } from './audio.js';
import { floatText, burst } from './fx.js';
import { NPCS } from './data.js';

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('game').appendChild(renderer.domElement);
G.renderer = renderer;

const scene = new THREE.Scene();
G.scene = scene;
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 220);
G.camera = camera;
const CAM_OFF = new THREE.Vector3(0, 15.8, 16.2);
const camOff = new THREE.Vector3();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.55, 0.92);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uTilt: { value: 2.2 }, uSat: { value: 1.12 }, uWarm: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTilt; uniform float uSat; uniform float uWarm; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = abs(vUv.y - 0.48);
      float b = smoothstep(0.2, 0.5, d) * uTilt;
      if (b > 0.05) {
        vec4 acc = vec4(0.0); float w = 0.0;
        for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
          vec2 o = vec2(float(i), float(j)) * b / uRes;
          float k = exp(-float(i*i + j*j) / 8.0);
          acc += texture2D(tDiffuse, vUv + o) * k; w += k;
        }
        c = acc / w;
      }
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb *= mix(vec3(1.0), vec3(1.06, 1.0, 0.92), uWarm);
      vec2 q = (vUv - 0.5) * vec2(1.0, 1.15);
      c.rgb *= 1.0 - dot(q, q) * 0.55;
      gl_FragColor = c;
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());
G.composer = composer;
window.__G = G; window.__Game = Game; window.__UI = UI; window.__World = World;

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  grade.uniforms.uRes.value.set(innerWidth, innerHeight);
});

// ------------------------------------------------------------------ target highlight
function makeCursor() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = 7; x.lineJoin = 'round';
  const r = 18, s = 10, e = 118;
  x.beginPath(); x.moveTo(s + r, s); x.lineTo(e - r, s); x.quadraticCurveTo(e, s, e, s + r); x.lineTo(e, e - r); x.quadraticCurveTo(e, e, e - r, e);
  x.lineTo(s + r, e); x.quadraticCurveTo(s, e, s, e - r); x.lineTo(s, s + r); x.quadraticCurveTo(s, s, s + r, s); x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.12)'; x.fill();
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: '#ffffff' }));
  m.renderOrder = 3; m.position.y = 0.09;
  return m;
}

// ------------------------------------------------------------------ input
const keys = {};
let mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, moved: 0 };
let mouseTile = null, mouseGround = new THREE.Vector3();
let repeatT = 0;
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
  keys[e.code] = true;
  if (G.title) return;
  if (e.code === 'Escape') {
    if (G.ui === 'fishing' || G.ui === 'sleep') return;
    if (G.ui) UI.closeModal(); else UI.openPause(quitToTitle);
    return;
  }
  if (G.ui && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'KeyF') && !['fishing', 'sleep', 'transition', 'naming'].includes(G.ui)) {
    if (UI.modalKey()) { e.preventDefault(); play('click', { vol: 0.35 }); }
    return;
  }
  if (G.ui && G.ui !== 'inventory') return;
  if (e.code === 'KeyE' || e.code === 'Tab' || e.code === 'KeyI') { e.preventDefault(); if (G.ui === 'inventory') UI.closeModal(); else if (!G.player.busy) UI.openInventory(); return; }
  if (G.ui) return;
  if (/^Digit\d$/.test(e.code)) { const n = +e.code.slice(5); G.hot = (n + 9) % 10; play('click', { vol: 0.3 }); UI.renderHotbar(); }
  if (e.code === 'Space') { e.preventDefault(); act(); }
  if (e.code === 'KeyF' || e.code === 'Enter') { const t = target(); Game.interact(t.x, t.z); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
const canvas = renderer.domElement;
canvas.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = performance.now(); });
canvas.addEventListener('mousedown', e => {
  if (G.title || G.ui) return;
  if (e.button === 0) { mouse.down = true; repeatT = 0.32; act(); }
  if (e.button === 2) { const t = target(); Game.interact(t.x, t.z); }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => {
  if (G.title || G.ui) return;
  G.hot = (G.hot + (e.deltaY > 0 ? 1 : 9)) % 10; UI.renderHotbar();
}, { passive: true });

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function updateMouseTile() {
  ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(plane, mouseGround)) mouseTile = { x: Math.floor(mouseGround.x), z: Math.floor(mouseGround.z) };
}
function target() {
  const p = G.player, pt = p.tile();
  // a hovered interactable within reach always wins, so the prompt matches what F / right-click does
  if (mouseTile && performance.now() - mouse.moved < 4000 && Math.abs(mouseTile.x - pt.x) <= 2 && Math.abs(mouseTile.z - pt.z) <= 2 && Game.isInteractable(mouseTile.x, mouseTile.z)) return mouseTile;
  if (mouseTile && performance.now() - mouse.moved < 4000 && Math.abs(mouseTile.x - pt.x) <= 1 && Math.abs(mouseTile.z - pt.z) <= 1 && !(mouseTile.x === pt.x && mouseTile.z === pt.z && isTool())) return mouseTile;
  if (mouseTile && performance.now() - mouse.moved < 4000 && mouseTile.x === pt.x && mouseTile.z === pt.z) return mouseTile;
  return p.facingTile();
}
function isTool() { const s = Game.selected(); return s && ITEMS[s.id].type === 'tool'; }
function act() {
  if (G.ui || G.title) return;
  const s = Game.selected();
  if (s && s.id === 'rod' && !G.player.busy && performance.now() - mouse.moved < 4000) G.player.faceToward(mouseGround.x, mouseGround.z);
  const t = target();
  Game.primaryAction(t.x, t.z);
}

// ------------------------------------------------------------------ boot
let cursor;
async function boot() {
  UI.showLoading(0.05);
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('assets/models/world.glb', e => e.total && UI.showLoading(0.05 + 0.45 * e.loaded / e.total));
  for (const c of [...gltf.scene.children]) { World.prepModel(c); G.models[c.name] = c; }
  UI.showLoading(0.55);
  await initAudio(p => UI.showLoading(0.55 + p * 0.4));
  applyVolumes();
  World.setupLights();
  World.genLayout();
  World.buildStatic();
  initFx();
  cursor = makeCursor(); scene.add(cursor);
  G.player = new Player();
  G.player.onStep = () => {
    const pp = G.player.pos, t = G.player.tile(); const i = inMap(t.x, t.z) ? idx(t.x, t.z) : 0;
    const g = T.ground[i];
    const porch = G.indoors || (pp.x > 11.8 && pp.x < 14.2 && pp.z > 9 && pp.z < 10.3);
    if (porch) play('step_wood', { vol: 0.3, vary: 0.1 });
    else if (g === 1 || (T.obj[i] && T.obj[i].kind === 'path_stone')) play('step_path', { vol: 0.28, vary: 0.12 });
    else if (G.season === 3 && !G.indoors) play('step_snow', { vol: 0.3, vary: 0.12 });
    else if (T.soil[i]) play('step', { vol: 0.16, rate: 0.8, vary: 0.1 });
    else play('step', { vol: 0.13, rate: 0.95, vary: 0.12 });
  };
  const S = (from, x, z, extra = {}) => ({ from, x, z, ...extra });
  G.npcs = [
    new NPC('hazel', 'npc_hazel', [{ from: 0, away: true }, S(8, 45.85, 8.95, { face: 0.35 }), { from: 18, away: true }]),
    new NPC('tobias', 'npc_tobias', [{ from: 0, away: true }, S(7, POS.tobias.x, POS.tobias.z, { face: Math.PI / 2, pose: 'fish' }), S(17.5, 34.6, 21.2), S(17.9, 36.5, 12.6),
      S(18.3, POS.bench.x + 0.9, POS.bench.z + 0.9, { face: 0 }), { from: 20.5, away: true }]),
    new NPC('mira', 'npc_mira', [{ from: 0, away: true }, { from: 9, away: true }, S(17, 44.5, 12.2), S(17.3, 43.3, 19.9, { face: 1.1 }),
      S(20, 44.5, 12.2), { from: 20.4, away: true }]),
    new NPC('pip', 'npc_pip', [{ from: 0, away: true }, S(8, 51, 19), S(8.4, 47.6, 12.4), S(9, 27.5, 11.7, { face: Math.PI }), S(10.5, 36.5, 12.4), S(11, 36.5, 21.0, { face: 0 }),
      S(12.5, 36.6, 12.4), S(13, 47.5, 12.4), S(13.3, 47.2, 18.9, { face: Math.PI }), S(15, 47.6, 12.4), S(15.6, 19, 12.6), S(16, 18.5, 14.6, { face: 0 }),
      S(17.4, 19.5, 12.4), S(18.2, 47.6, 12.4), S(18.6, 51, 19), { from: 18.9, away: true }]),
    new NPC('june', 'npc_june', [{ from: 0, away: true }, S(8.5, 40.5, 19.4), S(9, POS.bench.x + 0.2, POS.bench.z + 0.9, { face: 0 }), S(11, 47.5, 12.3), S(11.4, 46.4, 9.9, { face: Math.PI }),
      S(13, 46.3, 12.3), S(13.3, POS.board.x, POS.board.z + 1.0, { face: Math.PI }), S(16, 47.6, 13.2), S(16.4, 40.5, 19.4, { face: Math.PI }), { from: 17, away: true }]),
    new NPC('felix', 'npc_felix', [{ from: 0, away: true }, S(10.5, 53.5, 12.4), S(11, 36.5, 12.4), S(11.5, 34.8, 10.0, { face: 0 }), S(14, 36.5, 12.4), S(14.5, 32.5, 20.5, { face: 0.6 }),
      S(16, 36.5, 13), S(16.5, 47.6, 13.5), S(16.8, 48.7, 15.6, { face: -Math.PI / 2, pose: 'lute' }), { from: 21, away: true }]),
  ];
  // festival gathering spots around the town square
  const FEST = { hazel: [50.6, 19.3, Math.PI], tobias: [44.6, 19.4, 0.4], mira: [44.6, 17.2, -Math.PI / 2, 'dance'], pip: [44.7, 15.6, -Math.PI / 2, 'dance'], june: [46.9, 18.7, 0], felix: [43.3, 16.4, Math.PI / 2, 'lute'] };
  for (const n of G.npcs) { const f = FEST[n.id]; n.festSlot = { from: 0, x: f[0], z: f[1], face: f[2], pose: f[3] }; }
  const HOMES = { hazel: [53.4, 11.6], tobias: [53.4, 12.2], mira: [40.5, 8.0], pip: [51, 18.8], june: [40.5, 18.9], felix: [53.4, 11.9] };
  const STYLES = { hazel: { bounce: 0.06, swing: 0.75, sway: 0.05, lean: 0.06, cadence: 1.05 }, tobias: { bounce: 0.025, swing: 0.35, sway: 0.07, lean: 0.14, cadence: 0.8 },
    mira: { bounce: 0.05, swing: 0.9, sway: 0.03, lean: 0.08, cadence: 1.05 }, pip: { bounce: 0.11, swing: 1.0, sway: 0.06, lean: 0.05, cadence: 1.35 },
    june: { bounce: 0.02, swing: 0.3, sway: 0.05, lean: 0.12, cadence: 0.75 }, felix: { bounce: 0.07, swing: 0.6, sway: 0.1, lean: 0.02, cadence: 0.95 } };
  G.npcs.forEach((n, k) => { n.home = { x: HOMES[n.id][0], z: HOMES[n.id][1] }; n.rig.style = STYLES[n.id]; n.rig.seed = k * 1.7; n.onDoor = npc => { if (npc.pos.distanceTo(G.player.pos) < 10 && (npc.id === 'pip' || npc.id === 'june' || npc.id === 'mira')) playAt('door', npc.pos, { vol: 0.4, rate: 1.15 }); }; });
  G.player.rig.style = { bounce: 0.06, swing: 0.75, sway: 0.04, lean: 0.07, cadence: 1 };
  G.player.onActionEnd = () => { if (G.buffered) { const b = G.buffered; G.buffered = null; setTimeout(() => Game.primaryAction(b.x, b.z), 0); } };
  for (const n of G.npcs) n.onEmote = (npc, text) => floatText(text, npc.pos.clone().setY(0.9), 'heart');
  for (const n of G.npcs) n.onNote = npc => { if (!G.indoors && npc.pos.distanceTo(G.player.pos) < 12) floatText(Math.random() < 0.5 ? '♪' : '♫', npc.pos.clone().setY(1.2), 'note'); };
  G.bodies = G.npcs;
  for (const n of G.npcs) n.onWork = npc => { if (G.indoors) return; playAt('thunk', npc.pos, { vol: 0.5 }); burst({ x: npc.pos.x, y: 0.75, z: npc.pos.z - 0.5 }, { n: 3, colors: ['#c49a6c', '#e0c08a'], speed: 0.8, up: 1.5, size: 0.5, life: 0.5 }); };
  G.cat = new Cat(46.5, 12.4);
  try { const st = JSON.parse(localStorage.getItem('hollowbrook_settings')); if (st) Object.assign(G.settings, st); applyVolumes(); } catch { }
  G.applyQuality = () => {
    const low = G.settings.quality === 'low';
    renderer.shadowMap.enabled = !low; G.sun.castShadow = !low;
    bloom.enabled = !low; grade.uniforms.uTilt.value = low ? 0 : 2.2;
    renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 2)); composer.setSize(innerWidth, innerHeight);
    scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } });
  };
  if (G.settings.quality === 'low') G.applyQuality();
  UI.applyUIScale();
  // a showcase farm behind the title screen (cleared when a game starts)
  const types = ['pumpkin', 'sunflower', 'corn', 'tomato', 'melon', 'cauliflower', 'strawberry', 'turnip'];
  types.forEach((t, r) => { for (let x = 9; x < 21; x++) { const z = 14 + r; if (r % 3 === 2) continue; World.setSoil(x, z, true, (x + r) % 2 === 0); World.setCrop(x, z, { type: t, age: 99 }); } });
  for (const [x, z] of [[23, 15], [7, 20], [24, 19]]) World.placeObj('tree', x, z);
  World.placeObj('scarecrow', 21, 16);
  worldReady = true;
  UI.showLoading(1);
  showTitle();
  document.getElementById('loading').classList.add('done'); document.body.classList.add('ready');
  requestAnimationFrame(loop);
}

// world state is (re)built on new game / continue
let worldReady = false;
function resetDynamic() {
  resetProjects();
  for (let i = 0; i < W * H; i++) {
    if (T.obj[i]) World.removeObj(i % W, Math.floor(i / W));
    if (T.soil[i]) World.setSoil(i % W, Math.floor(i / W), false);
    if (T.crop[i]) World.setCrop(i % W, Math.floor(i / W), null);
  }
}
function startGame(cont) {
  resumeAudio();
  if (worldReady) resetDynamic();
  if (cont && Game.hasSave()) { Game.newGameState(); Game.loadSave(); }
  else { Game.newGameState(); Game.genDebris(); Game.deleteSave(); }
  worldReady = true;
  if (!cont) { World.paintGround('spring'); World.setLeafSeason(0); }
  G.player.pos.set(cont ? 13.5 : POS.spawn.x, 0, cont ? 10.2 : POS.spawn.z);
  if (cont && G.loadPos) G.player.pos.set(G.loadPos[0], 0, G.loadPos[1]);
  if (!cont) G.indoors = false;
  G.started = true;
  G.player.dir.set(0, 1);
  Game.spawnChickens(); Game.buildBarn(); Game.spawnCows();
  G.title = false; G.ui = null;
  document.getElementById('title').classList.add('hide');
  UI.buildHUD();
  applyVolumes();
  const begin = () => {
    UI.dayCard();
    play('rooster', { vol: 0.45 });
    if (!cont) setTimeout(() => UI.toast(`Welcome to ${G.farmName} Farm, ${G.farmerName}! Check your mailbox by the porch. 📬`, 'quest'), 1800);
  };
  if (!cont || !G.farmerName) UI.openNaming(begin); else begin();
}
function quitToTitle() { Game.save(); showTitle(); }
function showTitle() {
  G.title = true; G.ui = null;
  const t = document.getElementById('title');
  t.classList.remove('hide');
  document.getElementById('hud').innerHTML = '';
  const cont = document.getElementById('btn-continue');
  cont.style.display = Game.hasSave() ? '' : 'none';
  t.onclick = () => resumeAudio();
  document.getElementById('btn-new').onclick = e => {
    e.stopPropagation(); play('click');
    if (Game.hasSave()) {
      const box = document.getElementById('title-confirm');
      box.classList.add('show'); document.getElementById('title').classList.add('confirming');
      document.getElementById('tc-yes').onclick = ev => { ev.stopPropagation(); box.classList.remove('show'); document.getElementById('title').classList.remove('confirming'); play('click'); startGame(false); };
      document.getElementById('tc-no').onclick = ev => { ev.stopPropagation(); box.classList.remove('show'); document.getElementById('title').classList.remove('confirming'); play('click'); };
      return;
    }
    startGame(false);
  };
  cont.onclick = e => { e.stopPropagation(); play('click'); startGame(true); };
  document.getElementById('btn-settings').onclick = e => { e.stopPropagation(); resumeAudio(); play('click'); UI.openSettings(); };
}

// ------------------------------------------------------------------ goal marker: points at where the current goal happens
let goalEl = null;
function goalTarget() {
  if (!G.mailRead) return { x: POS.mail.x, z: POS.mail.z, y: 1.7, t: 'Mailbox' };
  for (const q of Game.activeQuests()) {
    switch (q.id) {
      case 'clear': case 'till': case 'plant': case 'water': case 'harvest':
        if (Math.hypot(G.player.pos.x - 17, G.player.pos.z - 17) > 10) return { x: 17, z: 17, y: 0.6, t: 'Your fields' };
        continue;
      case 'meet': return { x: 45.85, z: 8.95, y: 2.4, t: 'Hazel' };
      case 'eggs': return { x: 27.5, z: 9.0, y: 1.0, t: 'Eggs' };
      case 'ship': return { x: POS.bin.x, z: POS.bin.z, y: 1.6, t: 'Shipping bin' };
      case 'cook': return { x: 13.0, z: 8.8, y: 2.4, t: 'Your kitchen' };
      case 'request': return { x: POS.board.x, z: POS.board.z, y: 2.4, t: 'Notice board' };
      case 'fish': return { x: 35.2, z: 27.2, y: 0.8, t: 'Fishing spot' };
      case 'mine': return { x: 34.9, z: 4.4, y: 2.6, t: 'The mine' };
      case 'upgrade': return { x: 40.5, z: 8.0, y: 2.6, t: "Mira's Workshop" };
      case 'neighbors': {
        const n = G.npcs.filter(n => n.visible && !G.met[n.id]).sort((a, b) => a.pos.distanceTo(G.player.pos) - b.pos.distanceTo(G.player.pos))[0];
        if (n) return { x: n.pos.x, z: n.pos.z, y: 2.5, t: NPCS[n.id].name };
        break;
      }
      default: break;
    }
  }
  return null;
}
function updateGoalMarker() {
  if (!goalEl) { goalEl = document.createElement('div'); goalEl.id = 'goal-mark'; document.body.appendChild(goalEl); }
  const tgt = !G.indoors && !G.ui && !G.cutscene && !G.summaryView && G.settings.markers !== false ? goalTarget() : null;
  if (!tgt) { goalEl.style.opacity = 0; return; }
  const d = Math.hypot(tgt.x - G.player.pos.x, tgt.z - G.player.pos.z);
  if (d < 1.6) { goalEl.style.opacity = 0; return; }
  v.set(tgt.x, tgt.y + Math.sin(G.t * 4) * 0.12, tgt.z).project(camera);
  let sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
  const m = 70, on = v.z < 1 && sx > m && sx < innerWidth - m && sy > m + 40 && sy < innerHeight - m - 60;
  let rot = 0;
  if (!on) {
    const cx = innerWidth / 2, cy = innerHeight / 2;
    let dx = sx - cx, dy = sy - cy; if (v.z > 1) { dx = -dx; dy = -dy; }
    const k = Math.min((cx - m) / Math.abs(dx || 1e-3), (cy - m - 50) / Math.abs(dy || 1e-3));
    sx = cx + dx * k; sy = cy + dy * k; rot = Math.atan2(dy, dx) * 180 / Math.PI - 90;
    const qp = document.getElementById('quests')?.getBoundingClientRect();
    if (qp && sx < qp.right + 40 && sy < qp.bottom + 30) { if (sy < 90) sx = qp.right + 60; else sy = qp.bottom + 50; }
    const cp = document.getElementById('clock')?.getBoundingClientRect();
    if (cp && sx > cp.left - 60 && sy < cp.bottom + 40) { if (sy < 90) sx = cp.left - 70; else sy = cp.bottom + 60; }
    if (sx < 360 && sy > innerHeight - 260) sy = innerHeight - 270;
  }
  goalEl.className = on ? 'on' : 'edge';
  goalEl.innerHTML = `<div class="gm-arrow" style="transform: rotate(${rot}deg)">▼</div><div class="gm-label">${tgt.t}</div>`;
  goalEl.style.opacity = 1;
  goalEl.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
}

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3(20, 0, 14);
let audioT = 0, labelT = 0, hudT = 0;
const v = new THREE.Vector3();
function loop() {
  requestAnimationFrame(loop);
  frame(Math.min(0.05, clock.getDelta()), true);
}
// debug/test hook: advance the simulation n frames (renders the last one)
window.__tick = (n = 30, dt = 1 / 30) => { for (let k = 0; k < n; k++) frame(dt, k === n - 1); return G.player.pos.toArray(); };
window.__keys = keys;
addEventListener('pagehide', () => { if (!G.title && G.started && G.ui !== 'sleep') Game.save(); });
addEventListener('visibilitychange', () => { if (document.hidden && !G.title && G.started && G.ui !== 'sleep') Game.save(); });
let autosaveT = 60;
function frame(dt, draw) {
  G.t += dt; U.uTime.value = G.t;
  // hit-stop: freeze gameplay for a few frames on impacts
  let gdt = dt;
  if (G.hitStop > 0) { G.hitStop -= dt; gdt = dt * 0.05; }
  const p = G.player;
  const h = G.minutes / 60;

  if (!G.title) {
    const input = { x: 0, z: 0 };
    if (!G.ui) {
      if (keys.KeyW || keys.ArrowUp) input.z -= 1;
      if (keys.KeyS || keys.ArrowDown) input.z += 1;
      if (keys.KeyA || keys.ArrowLeft) input.x -= 1;
      if (keys.KeyD || keys.ArrowRight) input.x += 1;
    }
    p.update(gdt, input, G.energy <= 0 ? 0.6 : 1);
    if (G.indoors && G.room === 'house' && !G.ui && p.pos.z > World.IO.z + 3.05) Game.exitHouse();
    if (G.room === 'woods' && !G.ui && p.pos.x > World.WO.x + 8.55) Game.exitWoods();
    if (World.isRoom(G.room) && !G.ui && p.pos.z > World.ROOMS[G.room].origin.z + 3.05) Game.exitRoom();
    if (!G.indoors && !G.ui && p.pos.x < 3.42 && p.pos.z > 22 && p.pos.z < 24 && input.x < 0) Game.enterWoods();
    // never overlap villagers
    for (const n of G.npcs) {
      if (!n.visible || (G.indoors && !n.hosted)) continue;
      const ex = p.pos.x - n.pos.x, ez = p.pos.z - n.pos.z, d = Math.hypot(ex, ez);
      if (d < 0.8 && d > 1e-4) { p.pos.x += ex / d * (0.8 - d); p.pos.z += ez / d * (0.8 - d); }
    }
    // chickens step out of the farmer's way
    for (const c of G.chickenList || []) {
      if (G.indoors || c.asleep) continue;
      const ex = c.pos.x - p.pos.x, ez = c.pos.z - p.pos.z, d = Math.hypot(ex, ez);
      if (d < 0.55 && d > 1e-4) { c.pos.x += ex / d * (0.55 - d); c.pos.z += ez / d * (0.55 - d); }
    }
    G.festivalActive = Game.festivalOn();
    World.flushSoil();
    // thunder & lightning in rainstorms
    if (G.weather === 'rain' && (!G.indoors || G.room === 'woods')) {
      G.thunderT = (G.thunderT ?? 15) - dt;
      if (G.thunderT <= 0) { G.thunderT = G.storm ? 5 + Math.random() * 9 : 18 + Math.random() * 35; G.flash = 0.9; play('thunder', { vol: 0.6, delay: 0.6 + Math.random() * 1.4, vary: 0.15 }); }
    }
    if (mouse.down && !G.ui && !p.busy) { repeatT -= dt; if (repeatT <= 0) { repeatT = 0.12; act(); } }
    Game.updateTime(dt);
    Game.updateFishing(dt);
    for (const n of G.npcs) n.update(dt, h, p);
    for (const c of G.chickenList || []) c.update(dt);
    for (const c of G.cowList || []) c.update(dt);
    if (G.cat) G.cat.update(dt);
    Game.updateFestival(dt); World.updateFestivalDeco(G.t);
    Game.updateMine(dt);
    Game.updateWilt(dt);
    World.updateFaders(p.pos, dt);
    Game.updateCrows(dt);
    UI.tickGold(dt);
    autosaveT -= dt; if (autosaveT <= 0) { autosaveT = 90; if (!G.ui) Game.save(); }
    // villager tags: "!" when they have something new to say
    for (const n of G.npcs) {
      const near = n.visible && !G.indoors && n.pos.distanceTo(p.pos) < 10 && n !== Game.nearbyNPC();
      let tag = '';
      if (near && n.id === 'june' && G.festivalActive && !G.contestDone) tag = '🏆';
      else if (near && Game.isBirthday(n.id)) tag = '🎂';
      else if (near && Game.heartEvent(n.id)) tag = '💛';
      else if (near && !G.talkedToday[n.id] && !G.festivalActive) tag = '💬';
      if (tag) { v.set(n.pos.x, n.id === 'pip' ? 1.75 : 2.2, n.pos.z).project(camera); UI.npcTag(n.id, tag, (v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, true); }
      else UI.npcTag(n.id, '', 0, 0, false);
    }
    // carried item above head
    const s = Game.selected();
    const it = s && ITEMS[s.id];
    p.setCarry(it && it.type !== 'tool' && !p.busy ? 'item_' + (it.type === 'seed' ? 'seeds' : it.icon) : null);
    // cursor
    updateMouseTile();
    const t = target();
    cursor.visible = !G.ui && inMap(t.x, t.z);
    cursor.position.set(t.x + 0.5, 0.09, t.z + 0.5);
    const pulse = 0.85 + Math.sin(G.t * 5) * 0.08;
    cursor.scale.setScalar(pulse + 0.1);
    const label = Game.describeTarget(t.x, t.z);
    if (label) { const rt = Game.resolveTarget(t.x, t.z); cursor.position.set(rt.x + 0.5, 0.09, rt.z + 0.5); t.x = rt.x; t.z = rt.z; }
    cursor.material.color.set(label ? '#ffe680' : '#ffffff');
    v.set(t.x + 0.5, 1.4, t.z + 0.5).project(camera);
    UI.setTargetLabel(label, (v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, dt);
    updateGoalMarker(dt);
    const RC = G.room === 'mine' ? World.MO : G.room === 'woods' ? World.WO : World.isRoom(G.room) ? World.ROOMS[G.room].origin : World.IO;
    if (G.room === 'woods') camTarget.lerp(new THREE.Vector3(Math.min(World.WO.x + 3.5, Math.max(World.WO.x - 3.5, p.pos.x)), 0, Math.min(World.WO.z + 1.6, Math.max(World.WO.z - 1.2, p.pos.z))), Math.min(1, dt * 5));
    else if (G.indoors) camTarget.lerp(new THREE.Vector3(RC.x + 0.2 + (p.pos.x - RC.x) * (G.room === 'mine' ? 0.45 : 0.25), 0, RC.z + 0.1 + (p.pos.z - RC.z) * (G.room === 'mine' ? 0.3 : 0.12)), Math.min(1, dt * 6));
    else camTarget.lerp(new THREE.Vector3(Math.min(W - 8, Math.max(8, p.pos.x)), 0, Math.min(H - 5, Math.max(6.5, p.pos.z))), Math.min(1, dt * 5));
    if (G.indoors && camTarget.distanceTo(p.pos) > 12) camTarget.set(RC.x, 0, RC.z + 0.6);
    if (!G.indoors && camTarget.x > 80) camTarget.copy(p.pos);
    hudT -= dt; if (hudT <= 0) {
      hudT = 0.5; UI.renderHUD(); UI.renderHunt(Game.huntStatus()); UI.renderFloor(G.indoors && G.room === 'mine' ? (G.mineLevel || 1) : 0);
      // safety net: never leave the player standing inside a solid tile
      if (!G.ui && !p.busy && !G.summaryView && World.colliderAt(Math.floor(p.pos.x), Math.floor(p.pos.z))?.box) {
        outer: for (let r = 1; r <= 3; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          const tx = Math.floor(p.pos.x) + dx, tz = Math.floor(p.pos.z) + dz;
          if (!World.colliderAt(tx, tz)) { p.pos.set(tx + 0.5, 0, tz + 0.5); break outer; }
        }
      }
    }
  } else {
    // slow title flyover across the valley
    const a = G.t * 0.03;
    camTarget.set(29 + Math.sin(a) * 9, 0, 15 + Math.sin(a * 1.3) * 3);
    cursor && (cursor.visible = false);
  }
  if (G.cutscene) { const c = G.cutscene; camTarget.lerp(new THREE.Vector3((p.pos.x + c.npc.pos.x) / 2, 0, (p.pos.z + c.npc.pos.z) / 2), Math.min(1, dt * 4)); }
  if (G.summaryView && !G.indoors) { camTarget.set(13.5, 0, 12.8); }
  if (G.summaryView && G.indoors) { camTarget.set(World.IO.x + 0.2, 0, World.IO.z + 0.1); }
  document.body.classList.toggle('summary-view', !!G.summaryView);
  const hideOcc = (G.indoors && G.room !== 'woods') || G.title || G.summaryView;
  U.uPlayer.value.set(hideOcc ? -999 : p.pos.x, 0, hideOcc ? -999 : p.pos.z);
  camOff.copy(CAM_OFF).multiplyScalar(G.cutscene ? 0.62 : G.title ? 2.35 : G.summaryView && !G.indoors ? 1.25 : G.room === 'woods' ? 0.92 : G.indoors ? (G.room === 'mine' ? 0.85 : 0.74) : (G.festivalActive && Math.hypot(p.pos.x - 47, p.pos.z - 17) < 10 ? 1.18 : 1));
  camera.position.copy(camTarget).add(camOff);
  camera.lookAt(camTarget.x, 0.4, camTarget.z);
  if (G.shake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * G.shake; camera.position.y += (Math.random() - 0.5) * G.shake;
    G.shake *= Math.pow(0.0005, dt);
  }

  // snow only falls on the outdoors: never inside rooms or down the mine
  U.uSnow.value = G.season === 3 && !G.title && !(G.indoors && G.room !== 'woods') ? 1 : G.title ? U.uSnow.value : 0;
  const light = World.updateLighting(G.title ? 18.1 : G.summaryView ? 22.4 : h, camTarget);
  updateProjects(G.indoors && G.room !== 'woods' ? 0 : light.glow, G.t);
  grade.uniforms.uWarm.value = Math.max(0, 1 - Math.abs(h - 18.3) / 1.6) * (G.title ? 0 : G.season === 3 ? 0.35 : 1) + (G.title ? 0.6 : 0);
  bloom.strength = 0.22 + light.glow * 0.35;

  audioT -= dt;
  if (audioT <= 0) {
    audioT = 0.5;
    const rain = G.weather === 'rain' && !G.title;
    const hh = G.title ? 12 : h;
    const woods = G.room === 'woods' && !G.title;
    const ins = G.indoors && !G.title && !woods ? 0.25 : 1;
    const nearSquare = !G.title && !G.indoors && G.festivalActive && Math.hypot(p.pos.x - 47, p.pos.z - 17) < 18;
    setAmbience({ amb_day: (!rain && hh >= 5.5 && hh < 19.5 ? 0.35 : 0) * ins, amb_night: (!rain && (hh >= 19.5 || hh < 5.5) ? 0.45 : 0) * ins, amb_rain: (rain ? 0.55 : 0) * (G.indoors ? 0.45 : 1),
      fire: G.indoors && (G.room === 'house' || G.room === 'workshop' || G.room === 'junehouse') && !G.title ? (G.room === 'workshop' ? 0.7 : 0.5) : 0, crowd: nearSquare ? 0.35 : 0, cave: G.indoors && G.room === 'mine' ? 0.6 : 0, stream: woods ? 0.55 : 0, amb_wind: !G.title && G.season === 3 && (!G.indoors || woods) ? (G.weather === 'snow' ? 0.5 : 0.28) : 0,
      cicadas: !G.indoors && !rain && G.season === 1 && hh >= 10 && hh < 18 ? 0.3 : 0 });
    const dayTrack = ['day', 'summer', 'fall', 'winter'][G.season];
    if (G.title) setMusic('title', 0.9);
    else if (G.ui === 'sleep') setMusic(null);
    else if (nearSquare) setMusic('festival');
    else if (G.indoors && G.room === 'mine') setMusic('mine', 0.8);
    else if (woods && hh < 19 && !rain) setMusic(dayTrack, 0.45);
    else if (G.indoors && G.room === 'house' && hh < 22.5) setMusic('home', 0.75);
    else if (G.room === 'junehouse' || G.room === 'cottage') setMusic('home', 0.6);
    else if (G.room === 'workshop') setMusic(dayTrack, 0.4);
    else if (rain && hh < 22) setMusic('rain', 0.9);
    else if (hh < 17) setMusic(G.season === 0 && G.day % 2 === 0 ? 'day2' : dayTrack);
    else if (hh < 21.5) setMusic('evening');
    else setMusic('night', 0.7);
  }
  updateCritters(dt, G.title ? 9 : h, G.weather === 'rain' && !G.title, G.title);
  updateFx(dt);
  if (draw) composer.render(dt);
}

boot().catch(e => { console.error(e); document.getElementById('load-text').textContent = 'Failed to load: ' + e.message; });
