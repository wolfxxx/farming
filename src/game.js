// Game rules: inventory, tools, farming, interaction, skills, time, days, saving, quests, fishing.
import * as THREE from 'three';
import { G, W, H, idx, inMap } from './state.js';
import { ITEMS, CROPS, SEASONS, SEASON_NAMES, DAYS_PER_SEASON, QUESTS, NPCS, FISH_TABLE, QUALITY, XP_LEVELS, SKILLS, UPGRADES, COLLECTION, COOKING, ANY, FESTIVALS, FESTIVAL_DAY } from './data.js';
import { WO, WOODS, woodsKey, woodsWater, genWoods } from './woods.js';
import { giftLine } from './gifts.js';
import { SCENES } from './scenes.js';
import { poolMaterial, wallMass } from './minefx.js';
import { PROJECTS, applyProjects, plantOrchard, isDock } from './projects.js';
export { PROJECTS };
import { ROOMS, isRoom, hostHere } from './rooms.js';
import { Cow, BARN } from './entities.js';
import { removeFader, T, placeObj, removeObj, setSoil, setCrop, isRipe, rng, POS, paintGround, OBJ_DEFS, clone, isWalkable, inPond, setLeafSeason, IO, interiorSpecial, setFestival, MO, MINE, mineKey, spawn } from './world.js';
import { burst, dropItem, floatText, waterSplash, squash, sparkleAt } from './fx.js';
export { colliderAt } from './world.js';
import { play, playAt, musicDuck } from './audio.js';
import * as UI from './ui.js';
import { Chicken } from './entities.js';

const SAVE_KEY = 'hollowbrook_save_v2';
export const hour = () => G.minutes / 60;
export const seasonName = () => SEASONS[G.season];
export const itemValue = (id, q = 0) => Math.round((ITEMS[id].sell || 0) * QUALITY[q || 0].mult);

// ------------------------------------------------------------------ inventory
export function addItem(id, n = 1, quiet = false, q = 0) {
  let left = n;
  q = q || 0;
  for (let i = 0; i < G.invSize && left > 0; i++) { const s = G.inventory[i]; if (s && s.id === id && (s.q || 0) === q) { s.count += left; left = 0; } }
  for (let i = 0; i < G.invSize && left > 0; i++) if (!G.inventory[i]) { G.inventory[i] = { id, count: left, q }; left = 0; }
  if (left < n) {
    if (!quiet) UI.pickupToast(id, n - left, q);
    if (id === 'wood') stat('woodGot', n - left);
  }
  if (left > 0) { UI.toast('Your backpack is full!', 'warn'); play('error'); }
  UI.renderHotbar();
  return left;
}
export function count(id) { return G.inventory.reduce((a, s, i) => a + (i < G.invSize && s && s.id === id ? s.count : 0), 0); }
export function removeItem(id, n = 1) {
  // remove lowest quality first
  for (const q of [0, 1, 2]) for (let i = G.invSize - 1; i >= 0 && n > 0; i--) {
    const s = G.inventory[i];
    if (s && s.id === id && (s.q || 0) === q) { const k = Math.min(n, s.count); s.count -= k; n -= k; if (s.count <= 0) G.inventory[i] = null; }
  }
  UI.renderHotbar();
}
export function selected() { return G.inventory[G.hot] || null; }
export function consumeSelected(n = 1) {
  const s = selected(); if (!s) return;
  s.count -= n; if (s.count <= 0) G.inventory[G.hot] = null;
  UI.renderHotbar();
}
function discover(id) {
  if (!COLLECTION.includes(id) || G.collection[id]) return;
  G.collection[id] = true;
  UI.toast(`New in your collection: ${ITEMS[id].name}!`, 'quest');
  play('sparkle', { vol: 0.5 });
  const fishKinds = COLLECTION.filter(c => ITEMS[c].type === 'fish' && G.collection[c]).length;
  stat('fishKinds', fishKinds, true);
  // collection milestones pay out
  const n = Object.keys(G.collection).filter(k => G.collection[k]).length;
  const MIL = { 10: ['fertilizer', 10, 300], 20: ['qsprinkler', 2, 800], 30: ['ruby', 2, 2000], 40: ['qsprinkler', 4, 5000] };
  if (MIL[n] && !(G.milestones || {})[n]) {
    (G.milestones || (G.milestones = {}))[n] = true;
    const [it, q, g] = MIL[n]; if (ITEMS[it]) addItem(it, q); G.gold += g;
    setTimeout(() => { play('levelup'); UI.toast(`📚 Collection milestone: ${n} discoveries! June sends ${g}g${ITEMS[it] ? ` and ${q}× ${ITEMS[it].name}` : ''}.`, 'quest'); }, 900);
  }
}

// ------------------------------------------------------------------ stats, quests, skills
export function stat(name, n = 1, set = false) {
  G.stats[name] = set ? n : (G.stats[name] || 0) + n;
  checkQuests();
}
export function activeQuests() { return QUESTS.filter(q => !G.questsDone[q.id] && !(q.id === 'eggs' && G.year === 1 && G.season === 0 && G.day === 1)).slice(0, 3); }
function checkQuests() {
  for (const q of activeQuests()) {
    if ((G.stats[q.stat] || 0) >= q.goal) {
      G.questsDone[q.id] = true;
      G.gold += q.reward;
      play('jingle', { vol: 0.8 });
      UI.toast(`Goal complete: ${q.title}! +${q.reward}g`, 'quest');
      checkQuests();
      break;
    }
  }
  UI.renderQuests();
}
export const level = sk => { const xp = G.skills[sk] || 0; let l = 0; while (l < XP_LEVELS.length && xp >= XP_LEVELS[l]) l++; return l; };
export function gainXP(sk, n) {
  const before = level(sk);
  G.skills[sk] = (G.skills[sk] || 0) + n;
  const after = level(sk);
  if (after > before) setTimeout(() => { play('levelup', { vol: 0.8 }); UI.levelUp(sk, after); }, 400);
}

// ------------------------------------------------------------------ energy
function spend(e) {
  if (G.energy <= 0) { UI.toast("You're too exhausted… eat something or get some sleep.", 'warn'); play('error'); return false; }
  G.energy = Math.max(0, G.energy - e);
  if (G.energy === 0) UI.toast('You feel completely exhausted.', 'warn');
  UI.renderHUD();
  return true;
}
function toolCost(tool) {
  const f = level('farming'), fo = level('foraging');
  if (tool === 'hoe' || tool === 'can') return f >= 5 ? 1 : 2;
  if (tool === 'axe') return (G.upgrades.axe3 ? 0.75 : G.upgrades.axe2 ? 1.5 : 2) - (fo >= 3 ? 0.5 : 0);
  if (tool === 'pickaxe') return (G.upgrades.pick3 ? 1 : G.upgrades.pick2 ? 1.5 : 2) - (level('mining') >= 3 ? 0.5 : 0);
  return 0;
}

// ------------------------------------------------------------------ juice helpers
function impact(strength = 1) { G.hitStop = Math.max(G.hitStop || 0, 0.045 * strength); G.shake = Math.max(G.shake || 0, 0.06 * strength); }

// ------------------------------------------------------------------ actions
const tileCenter = (x, z, y = 0.3) => new THREE.Vector3(x + 0.5, y, z + 0.5);
const TOOL_MODEL = { hoe: 'tool_hoe', can: 'tool_can', axe: 'tool_axe', pickaxe: 'tool_pickaxe', scythe: 'tool_scythe', rod: 'tool_rod' };

export function primaryAction(tx, tz) {
  const p = G.player;
  if (p.busy) { if (fishing) fishClick(); else if (p.action && p.action.type !== 'fish') G.buffered = { x: tx, z: tz }; return; }
  const s = selected();
  if (G.indoors && G.room === 'mine' && s && ITEMS[s.id].type === 'tool') {
    p.faceToward(tx + 0.5, tz + 0.5);
    const slimeNear = (G.slimes || []).some(sl => Math.hypot(sl.m.position.x - (tx + 0.5), sl.m.position.z - (tz + 0.5)) < 1.1);
    if (slimeNear && s.id !== 'can' && s.id !== 'rod') { play('whoosh', { vol: 0.4, delay: 0.2 }); p.startAction('swing', 0.45, 0.55, () => hitSlimeNear(tx + 0.5, tz + 0.5), TOOL_MODEL[s.id]); return; }
    if (s.id !== 'pickaxe') { UI.hint('Use the pickaxe down here.'); play('error', { vol: 0.35 }); return; }
    play('whoosh', { vol: 0.35, delay: 0.22 });
    p.startAction('swing', 0.5, 0.58, () => mineHit(s.id, tx, tz), TOOL_MODEL[s.id]);
    return;
  }
  if (G.room === 'woods' && s && s.id === 'rod') { p.faceToward(tx + 0.5, tz + 0.5); return startCast(); }
  if (!s || G.indoors) return interact(tx, tz, true);
  const def = ITEMS[s.id];
  p.faceToward(tx + 0.5, tz + 0.5);
  if (def.type === 'tool') return useTool(s.id, tx, tz);
  if (def.type === 'seed') return plant(s.id, tx, tz);
  if (def.type === 'place') return placeItem(s.id, tx, tz);
  if (def.type === 'fert') return fertilize(tx, tz);
  return interact(tx, tz, true);
}

function waterTile(x, z) {
  if (!inMap(x, z)) return;
  const i = idx(x, z);
  waterSplash(tileCenter(x, z));
  if (T.soil[i]) { if (!T.soil[i].wet) stat('watered'); setSoil(x, z, true, true); }
  if (T.crop[i] && T.crop[i].mesh) squash(T.crop[i].mesh, 0.18);
  if (T.soil[i]) burst({ x: x + 0.5, y: 0.1, z: z + 0.5 }, { n: 4, colors: ['#e8f6ff', '#bfe4ff'], speed: 0.6, up: 1.2, gravity: 1, life: 0.6, size: 0.35, glow: true });
}

function useTool(tool, tx, tz) {
  const p = G.player;
  if (!inMap(tx, tz)) return;
  const i = idx(tx, tz);
  if (tool === 'rod') return startCast();
  if (tool === 'can') {
    const refill = T.special[i] === 'water' || T.special[i] === 'well' || nearWater(p);
    if (refill && !T.soil[i]) {
      p.startAction('water', 0.6, 0.3, () => { G.water = G.waterMax; play('water', { rate: 0.8 }); waterSplash(tileCenter(tx, tz)); UI.toast('Watering can refilled.', ''); UI.renderHUD(); }, 'tool_can');
      return;
    }
    if (G.water <= 0) { UI.toast('Your watering can is empty. Refill it at the pond or well.', 'warn'); play('error'); return; }
    if (!spend(toolCost('can'))) return;
    p.startAction('water', 0.6, 0.35, () => {
      play('water', { vol: 0.8 });
      const tiles = [[tx, tz]];
      if (G.upgrades.can2) {
        const dx = Math.sign(Math.round(p.dir.x)), dz = Math.sign(Math.round(p.dir.y));
        const n = G.upgrades.can3 ? 4 : 2;
        if (dx || dz) for (let k = 1; k <= n; k++) tiles.push([tx + k * dx, tz + k * dz]);
      }
      for (const [x, z] of tiles) if (G.water > 0) { G.water--; waterTile(x, z); }
      UI.renderHUD();
    }, 'tool_can');
    return;
  }
  const o0 = T.obj[i];
  if (o0 && OBJ_DEFS[o0.kind].tool && OBJ_DEFS[o0.kind].tool !== tool && tool !== 'scythe') {
    const need = { pickaxe: 'Pickaxe', axe: 'Axe', scythe: 'Scythe' }[OBJ_DEFS[o0.kind].tool];
    UI.hint(`Try the ${need} on that.`); play('error', { vol: 0.35 }); shake(o0.mesh, 0.04);
    return;
  }
  if (tool === 'hoe' && (o0 || T.block[i])) { UI.hint('Clear this spot before tilling.'); play('error', { vol: 0.35 }); return; }
  const free = !o0 && tool !== 'hoe' && !(tool === 'pickaxe' && T.soil[i]) && !(tool === 'scythe');
  if (!free && !spend(toolCost(tool))) return;
  const type = tool === 'scythe' ? 'sweep' : 'swing';
  play('whoosh', { vol: 0.35, delay: tool === 'scythe' ? 0 : 0.22 });
  p.startAction(type, tool === 'scythe' ? 0.38 : 0.5, tool === 'scythe' ? 0.45 : 0.58, () => toolHit(tool, tx, tz), TOOL_MODEL[tool]);
  if (tool === 'scythe') play('scythe', { vol: 0.7 });
}

function toolHit(tool, tx, tz) {
  const i = idx(tx, tz);
  const o = T.obj[i];
  const c = tileCenter(tx, tz);
  if (tool === 'hoe') {
    if (o || T.block[i] || T.soil[i] || T.ground[i] !== 0) { play('hoe', { vol: 0.4, rate: 1.3 }); burst(c, { n: 4, color: '#9a7b55', speed: 1 }); return; }
    setSoil(tx, tz, true, G.weather === 'rain');
    if (G.upgrades.hoe2) {
      const p = G.player, dx = Math.sign(Math.round(p.dir.x)), dz = Math.sign(Math.round(p.dir.y));
      for (let k = 1; k <= 2 && (dx || dz); k++) { const x = tx + k * dx, z = tz + k * dz; if (!inMap(x, z)) break; const j = idx(x, z); if (T.obj[j] || T.block[j] || T.soil[j] || T.ground[j] !== 0) break; setSoil(x, z, true, G.weather === 'rain'); stat('tilled'); burst(tileCenter(x, z), { n: 8, colors: ['#8a5c36', '#6e4527'], speed: 1.2, up: 2 }); }
    }
    play('hoe', { vary: 0.15 }); play('step', { vol: 0.25, rate: 0.7, vary: 0.2 });
    impact(0.6);
    burst(c, { n: 14, colors: ['#8a5c36', '#6e4527', '#a77a4c'], speed: 1.6, up: 3 });
    stat('tilled');
    return;
  }
  if (tool === 'scythe') {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx, z = tz + dz;
      if (!inMap(x, z)) continue;
      const oo = T.obj[idx(x, z)];
      if (oo && oo.kind === 'weed') {
        removeObj(x, z);
        burst(tileCenter(x, z), { n: 10, colors: ['#6fae3f', '#3f9440', '#9cd060'], speed: 1.8, up: 2.5, shape: 'leaf' });
        if (Math.random() < 0.6) dropItem('fiber', 1, tileCenter(x, z), id => collect(id));
        stat('cleared'); gainXP('foraging', 1);
      }
      const cr = T.crop[idx(x, z)];
      if (cr && dx === 0 && dz === 0) {
        if (cr.dead) { setCrop(x, z, null); burst(tileCenter(x, z), { n: 8, color: '#5a3a1c', shape: 'leaf' }); }
        else if (isRipe(cr)) harvest(x, z);
      }
    }
    return;
  }
  if (tool === 'pickaxe' && !o && T.soil[i] && !T.crop[i]) {
    setSoil(tx, tz, false); play('hoe', { rate: 0.8 }); burst(c, { n: 8, color: '#8a5c36' }); return;
  }
  if (!o) { play(tool === 'axe' ? 'axe' : 'pickaxe', { vol: 0.35, rate: 1.2 }); return; }
  const def = OBJ_DEFS[o.kind];
  if (def.tool !== tool) { play(tool === 'axe' ? 'axe' : 'pickaxe', { vol: 0.5 }); shake(o.mesh, 0.06); UI.hint(`That needs the ${def.tool === 'pickaxe' ? 'pickaxe' : def.tool === 'axe' ? 'axe' : def.tool}.`); return; }
  const power = (tool === 'axe' && G.upgrades.axe3) || (tool === 'pickaxe' && G.upgrades.pick3) ? 3 : (tool === 'axe' && G.upgrades.axe2) || (tool === 'pickaxe' && G.upgrades.pick2) ? 2 : 1;
  o.hp -= power;
  const big = o.kind === 'tree' || o.kind === 'pine';
  shake(o.mesh, big ? 0.12 : 0.08);
  squash(o.mesh, big ? 0.06 : 0.18);
  impact(big ? 1 : 0.8);
  play('thunk', { vol: 0.35 });
  if (tool === 'axe') { play('axe'); burst({ x: c.x, y: 0.6, z: c.z }, { n: 8, colors: ['#c49a6c', '#9a6a3f'], speed: 2, up: 2.5 }); }
  else { play('pickaxe'); burst({ x: c.x, y: 0.4, z: c.z }, { n: 8, colors: ['#a8a59c', '#8d8a82'], speed: 2.2, up: 2.5 }); }
  if (big) burst({ x: c.x, y: 2.6, z: c.z }, { n: 6, colors: ['#5f9e3c', '#4f8a33', '#7cbf4a'], speed: 1.2, up: 0.5, gravity: 1.5, life: 1.8, shape: 'leaf', size: 1.3 });
  if (o.hp > 0) return;
  // destroyed
  const extraWood = level('foraging') >= 6 && Math.random() < 0.5 ? 5 : 0;
  const drops = {
    branch: [['wood', 2]], rock: [['stone', 2]], boulder: [['stone', 10]], stump: [['wood', 5]], tree: [['wood', 10 + extraWood]], pine: [['wood', 10 + extraWood]],
  }[o.kind] || [[def.item, 1]];
  const xp = { branch: 2, rock: 2, boulder: 10, stump: 6, tree: 14, pine: 14 }[o.kind] || 0;
  if (xp) gainXP('foraging', xp);
  if (big) {
    fellTree(o, tx, tz);
  } else {
    removeObj(tx, tz);
    if (o.kind === 'rock' || o.kind === 'boulder') { play('rockbreak'); burst(c, { n: 18, colors: ['#a8a59c', '#8d8a82', '#6f6d68'], speed: 2.6, up: 3.5, size: 1.4 }); }
    else burst(c, { n: 12, colors: ['#c49a6c', '#9a6a3f'], speed: 2.4, up: 3.2 });
  }
  if (['weed', 'branch', 'rock', 'stump', 'boulder'].includes(o.kind)) stat('cleared');
  setTimeout(() => { for (const [id, n] of drops) if (id) dropItem(id, n, tileCenter(tx, tz, 0.6), id2 => collect(id2)); }, big ? 900 : 0);
}

function fellTree(o, tx, tz) {
  T.obj[idx(tx, tz)] = null;
  if (o.fader) { removeFader(o.fader); for (const m of o.fader.mats) { m.opacity = m.userData.op0; m.depthWrite = true; } }
  play('treefall');
  const m = o.mesh;
  const dir = Math.sign(G.player.pos.x - (tx + 0.5)) || 1;
  const t0 = performance.now();
  const anim = () => {
    const t = (performance.now() - t0) / 900;
    m.rotation.z = -dir * Math.min(1, t * t) * 1.5;
    if (t < 1) requestAnimationFrame(anim);
    else {
      G.scene.remove(m);
      G.shake = 0.25;
      burst({ x: tx + 0.5 - dir * 2.5, y: 0.5, z: tz + 0.5 }, { n: 30, colors: ['#5f9e3c', '#4f8a33', '#7cbf4a', '#9a6a3f'], speed: 3, up: 3, size: 1.5, spread: 4 });
      placeObj('stump', tx, tz);
    }
  };
  anim();
}

function shake(mesh, amt) {
  if (!mesh) return;
  const x0 = mesh.position.x, t0 = performance.now();
  const f = () => { const t = (performance.now() - t0) / 250; mesh.position.x = x0 + Math.sin(t * 40) * amt * (1 - t); if (t < 1) requestAnimationFrame(f); else mesh.position.x = x0; };
  f();
}

export function collect(id, q = 0) {
  addItem(id, 1, true, q);
  if (q === 2) { burst(G.player.pos.clone().setY(1.6), { n: 10, colors: ['#ffd84a', '#fff6b0'], speed: 1, up: 1.5, gravity: 0, life: 0.8, size: 0.5, glow: true }); play('sparkle', { vol: 0.4, rate: 1.3 }); }
  UI.flyFromWorld(id, G.player.pos);
  UI.pickupToast(id, 1, q);
  play('pickup', { vol: 0.55, rate: 1 + Math.random() * 0.2 });
}

function plant(seedId, tx, tz) {
  const i = idx(tx, tz);
  const crop = ITEMS[seedId].crop;
  if (!inMap(tx, tz) || !T.soil[i] || T.crop[i] || T.obj[i]) { if (!T.soil[i]) UI.hint('Seeds must be planted in tilled soil — use the hoe first.'); return; }
  if (!CROPS[crop].seasons.includes(seasonName())) { UI.toast(`${ITEMS[CROPS[crop].item].name} won't grow in ${SEASON_NAMES[G.season]}.`, 'warn'); play('error'); return; }
  G.player.startAction('plant', 0.35, 0.5, () => {
    setCrop(tx, tz, { type: crop, age: 0 }, true);
    consumeSelected(1);
    play('plant');
    burst(tileCenter(tx, tz, 0.1), { n: 6, color: '#7a5434', speed: 0.8, up: 1.5 });
    stat('planted');
  });
}

function fertilize(tx, tz) {
  const i = idx(tx, tz);
  if (!inMap(tx, tz) || !T.soil[i]) { UI.hint('Use fertilizer on tilled soil.'); play('error'); return; }
  if (T.soil[i].fert) { UI.hint('This soil is already fertilized.'); return; }
  G.player.startAction('plant', 0.35, 0.5, () => {
    setSoil(tx, tz, true, T.soil[i].wet, true);
    consumeSelected(1);
    play('plant', { rate: 0.8 });
    burst(tileCenter(tx, tz, 0.15), { n: 12, colors: ['#5a3a1c', '#8fd16a', '#e1c46a'], speed: 0.9, up: 1.6 });
  });
}

function placeItem(id, tx, tz) {
  const i = idx(tx, tz);
  const kind = ITEMS[id].place;
  if (!inMap(tx, tz) || T.block[i] || T.obj[i] || T.crop[i] || T.ground[i] === 2) { play('error'); return; }
  const pp = G.player.tile();
  if (OBJ_DEFS[kind].solid && pp.x === tx && pp.z === tz) { play('error'); return; }
  if (kind === 'path_stone' && T.soil[i]) { play('error'); return; }
  if (T.soil[i]) setSoil(tx, tz, false);
  const o = placeObj(kind, tx, tz);
  squash(o.mesh, 0.3);
  consumeSelected(1);
  play('plant', { rate: 0.8 }); play('thunk', { vol: 0.3 });
  burst(tileCenter(tx, tz, 0.1), { n: 8, color: '#b9a27a', speed: 1, up: 2 });
}

function rollQuality(fert) {
  const l = level('farming');
  const r = Math.random();
  const gold = 0.02 + l * 0.025 + (fert ? 0.18 : 0), silver = 0.1 + l * 0.04 + (fert ? 0.3 : 0);
  return r < gold ? 2 : r < gold + silver ? 1 : 0;
}

export function harvest(tx, tz) {
  const i = idx(tx, tz);
  const c = T.crop[i];
  if (!isRipe(c)) return false;
  const def = CROPS[c.type];
  const n = def.yield[0] + Math.floor(Math.random() * (def.yield[1] - def.yield[0] + 1));
  const q = rollQuality(T.soil[i] && T.soil[i].fert);
  if (c.mesh) squash(c.mesh, 0.35);
  G.player.startAction('pick', 0.35, 0.4, () => {
    play('harvest'); play('pop', { vol: 0.6, vary: 0.15 });
    burst(tileCenter(tx, tz, 0.5), { n: 8, colors: ['#fff6b0', '#ffffff'], speed: 1.2, up: 2.2, gravity: 2, life: 0.6, size: 0.5, glow: true });
    if (q) play('sparkle', { vol: 0.45, rate: q === 2 ? 1.2 : 1 });
    burst(tileCenter(tx, tz, 0.3), { n: 10, colors: ['#58b045', def.tint, '#7a5434'], speed: 1.6, up: 3 });
    for (let k = 0; k < n; k++) dropItem(def.item, 1, tileCenter(tx, tz, 0.5), id => collect(id, k === 0 ? q : 0), k === 0 ? q : 0);
    stat('harvested', n);
    if (q === 2) stat('goldCrop');
    gainXP('farming', Math.max(4, Math.round(ITEMS[def.item].sell * 0.12)) * n);
    discover(def.item);
    if (def.regrow) setCrop(tx, tz, { type: c.type, age: def.days - def.regrow, regrown: true });
    else setCrop(tx, tz, null);
  });
  return true;
}

function nearWater(p) {
  const { x, z } = p.facingTile();
  return inMap(x, z) && (T.special[idx(x, z)] === 'water' || T.special[idx(x, z)] === 'well');
}

export function nearbyNPC(range = 2.6) {
  let best = null, bd = range;
  if (G.indoors) return null;
  for (const n of G.npcs) {
    if (!n.visible) continue;
    const d = n.pos.distanceTo(G.player.pos);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function nearbyChicken() {
  let best = null, bd = 1.4;
  for (const c of G.chickenList) { const d = c.pos.distanceTo(G.player.pos); if (d < bd) { bd = d; best = c; } }
  return best;
}

// ------------------------------------------------------------------ the mine
const dayKey = () => `${G.year}-${G.season}-${G.day}`;
function mineRemoved() {
  if (!G.mineMem || G.mineMem.day !== dayKey()) G.mineMem = { day: dayKey(), floors: {} };
  const L = G.mineLevel || 1;
  return G.mineMem.floors[L] || (G.mineMem.floors[L] = []);
}
function genMine() {
  for (const o of MINE.objs.values()) G.scene.remove(o.mesh);
  MINE.objs.clear();
  for (const sl of G.slimes || []) G.scene.remove(sl.m); G.slimes = [];
  if (G.mineChest) { G.scene.remove(G.mineChest.mesh); G.mineChest = null; }
  const removed = new Set(mineRemoved());
  const r = rng(G.day * 131 + G.season * 17 + G.year * 7 + (G.mineLevel || 1) * 9173);
  const free = [];
  for (let lz = -3; lz <= 3; lz++) for (let lx = -5; lx <= 4; lx++) {
    const x = MO.x + lx, z = MO.z + lz;
    if (Math.abs(lx + 0.5) < 2 && lz <= -2) continue; // keep the ladder area clear
    if (isWalkable(x, z)) free.push([x, z]);
  }
  const pick = () => free.splice(Math.floor(r() * free.length), 1)[0];
  const add = (kind, n) => { for (let k = 0; k < n && free.length; k++) { const [x, z] = pick(); const rot = r() * 6.28, sc = 0.9 + r() * 0.3; if (removed.has(mineKey(x, z))) continue; const m = spawn(kind, x + 0.5, z + 0.5, { rot, scale: sc }); if (kind === 'cave_rock') m.traverse(o => { if (o.isMesh) o.material = rockMat(o.material); }); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); MINE.objs.set(mineKey(x, z), { kind, hp: kind === 'ore_gold' ? 3 : kind === 'ore_copper' || kind === 'ore_iron' || kind === 'node_amethyst' || kind === 'node_geode' ? 2 : 1, mesh: m, x, z }); } };
  const L = G.mineLevel || 1;
  const theme = L <= 2 ? 'earth' : L <= 4 ? 'frost' : L <= 7 ? 'magma' : L <= 10 ? 'crystal' : ['crystal', 'magma', 'frost'][(L - 11) % 3];
  const apron = (x, z) => { const lx = x - MO.x, lz = z - MO.z; return lz === -1 && lx >= -2 && lx <= 1; };
  const wallAt = (x, z) => {
    if (apron(x, z)) return false;
    const fi = free.findIndex(([fx, fz]) => fx === x && fz === z); if (fi < 0) return false;
    free.splice(fi, 1);
    const m = wallMass(theme, r); m.position.set(x + 0.5, 0, z + 0.5); G.scene.add(m);
    MINE.objs.set(mineKey(x, z), { kind: 'wall', hp: 999, mesh: m, x, z });
    return true;
  };
  // irregular cave outline: rock masses bite into the room from the sides and front
  const bites = 3 + Math.floor(r() * 4);
  for (let b = 0; b < bites; b++) {
    const side = Math.floor(r() * 3);
    let lx, lz, dx, dz;
    if (side === 0) { lx = -5; lz = -2 + Math.floor(r() * 6); dx = 1; dz = 0; }
    else if (side === 1) { lx = 4; lz = -2 + Math.floor(r() * 6); dx = -1; dz = 0; }
    else { lx = -5 + Math.floor(r() * 10); lz = 3; dx = 0; dz = -1; if (Math.abs(lx + 0.5) < 2) continue; }
    const depth = 1 + Math.floor(r() * 2), wide = r() < 0.5 ? 2 : 1;
    for (let d = 0; d < depth; d++) for (let w = 0; w < wide; w++) wallAt(MO.x + lx + dx * d + (dz ? w : 0), MO.z + lz + dz * d + (dx ? w : 0));
  }
  // a pool feature reshapes the floor: water (earth), ice sheet (frost) or lava (magma)
  G.minePoolMat = null; G.minePoolTheme = null;
  if (r() < (theme === 'earth' ? 0.65 : 0.85)) {
    const w = 2 + Math.floor(r() * 2), h = 2, ax = -4 + Math.floor(r() * (7 - w)), az = Math.floor(r() * 2);
    const tiles = [];
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) tiles.push([MO.x + ax + dx, MO.z + az + dz]);
    const ok = tiles.every(([x, z]) => !apron(x, z) && free.some(([fx, fz]) => fx === x && fz === z));
    if (ok) {
      const mat = poolMaterial(theme === 'crystal' ? 'frost' : theme);
      const rim = new THREE.MeshStandardMaterial({ color: theme === 'magma' ? '#2a1a18' : theme === 'frost' ? '#8a9ab8' : '#4a4652', roughness: 0.95, flatShading: true });
      G.minePoolMat = mat; G.minePoolTheme = theme;
      const g = new THREE.Group();
      const cx = MO.x + ax + w / 2, cz = MO.z + az + h / 2;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.15, h + 0.15).rotateX(-Math.PI / 2), mat); pl.position.set(cx, theme === 'frost' ? 0.05 : 0.03, cz); pl.renderOrder = 3; g.add(pl);
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * Math.PI * 2 + r() * 0.3;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + r() * 0.1, 0), rim);
        st.position.set(cx + Math.cos(a) * (w / 2 + 0.02), 0.05, cz + Math.sin(a) * (h / 2 + 0.02)); st.scale.y = 0.55; st.rotation.y = r() * 3; st.castShadow = true; g.add(st);
      }
      if (theme !== 'frost') { const l = new THREE.PointLight(theme === 'magma' ? '#ff6a2a' : '#4ac8e8', theme === 'magma' ? 5 : 1.4, 5, 1.6); l.position.set(cx, 0.8, cz); g.add(l); }
      G.scene.add(g);
      for (const [x, z] of tiles) { const fi = free.findIndex(([fx, fz]) => fx === x && fz === z); free.splice(fi, 1); MINE.objs.set(mineKey(x, z), { kind: 'pool', hp: 999, mesh: g, x, z }); }
      G.minePoolTiles = tiles;
    }
  }
  const shape = ['lines', 'pillars', 'open', 'open'][Math.floor(r() * 4)];
  G.mineShape = shape;
  if (shape === 'pillars') { for (const [px, pz] of [[-4, -1], [3, -1], [-3, 2], [2, 2]]) wallAt(MO.x + px, MO.z + pz); }
  else if (shape === 'lines') {
    const nWalls = 1 + Math.floor(r() * 2);
    for (let w = 0; w < nWalls && free.length; w++) {
      let [x, z] = pick(); free.push([x, z]); const horiz = r() < 0.5, len = 2 + Math.floor(r() * 2);
      for (let k = 0; k < len; k++) { wallAt(x, z); if (horiz) x++; else z++; }
    }
  }
  // keep only tiles reachable from the ladder so every rock can actually be mined
  {
    const open = new Set(free.map(([x, z]) => `${x},${z}`));
    const seen = new Set(), q = [];
    for (let lx = -2; lx <= 1; lx++) for (let lz = -3; lz <= -2; lz++) { const s = [MO.x + lx, MO.z + lz]; seen.add(`${s[0]},${s[1]}`); q.push(s); }
    while (q.length) {
      const [x, z] = q.pop();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${z + dz}`;
        if (seen.has(k) || !open.has(k)) continue;
        seen.add(k); q.push([x + dx, z + dz]);
      }
    }
    for (let i = free.length - 1; i >= 0; i--) if (!seen.has(`${free[i][0]},${free[i][1]}`)) free.splice(i, 1);
  }
  // slimes first so small cave layouts always get some
  if (L >= 2) for (let k = 0; k < Math.min(4, L - 1) && free.length; k++) { const [x, z] = pick(); spawnSlime(x + 0.5, z + 0.5); }
  add('cave_rock', 13 - Math.min(4, L)); add('ore_copper', 4 + L + Math.floor(r() * 2)); if (L >= 4) add('ore_iron', 2 + Math.floor(r() * 2) + (L >= 6 ? 1 : 0)); if (L >= 7) add('ore_gold', 1 + Math.floor(r() * 2) + (L >= 9 ? 1 : 0) + (L > 10 ? 2 : 0));
  add('node_quartz', Math.min(2, 1 + Math.floor(L / 3))); add('node_geode', L >= 3 ? 1 : 0);
  if (r() < Math.min(0.75, 0.2 + L * 0.08)) add('node_amethyst', 1);
  if (L >= 5 && r() < 0.55) add('node_ruby', 1);
  MINE.day = `${G.year}-${G.season}-${G.day}`;
  if (G.mineHole) { G.scene.remove(G.mineHole.mesh); G.mineHole = null; }
  G.rocksBroken = 0; hazT = 8;
  // slimes from floor 2 down, and a one-time treasure chest on floor 5
  if (L === 5 && !G.chest5 && free.length) { const [x, z] = pick(); const m = spawn('crate', x + 0.5, z + 0.5, { scale: 1.1 }); G.mineChest = { x, z, mesh: m }; }
  G.hemiTint = ['#9aa4d8', '#9aa4d8', '#a49ad8', '#9ac8e8', '#b8d8f0', '#e89a7a', '#e88a6a', '#e88a6a', '#c8a8f0', '#c8a8f0', '#d8b8ff'][Math.min(10, L)];
  applyMineTheme(L <= 2 ? 'earth' : L <= 4 ? 'frost' : L <= 7 ? 'magma' : L <= 10 ? 'crystal' : ['crystal', 'magma', 'frost'][(L - 11) % 3], r);
  // the bottom of the mine: the Heart of the Mountain
  if (G.mineHeart) { G.scene.remove(G.mineHeart.mesh); G.mineHeart = null; }
  if (L === 10) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: G.heartClaimed ? '#8a7aa8' : '#d8b0ff', emissive: '#a060ff', emissiveIntensity: G.heartClaimed ? 0.4 : 2.0, roughness: 0.15, metalness: 0.1, flatShading: true });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat); core.scale.y = 1.7; core.position.y = 1.1; g.add(core);
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat); c.scale.y = 2.2; c.position.set(Math.cos(a) * 0.6, 0.45, Math.sin(a) * 0.6); c.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); g.add(c); }
    const l = new THREE.PointLight('#b070ff', G.heartClaimed ? 2 : 7, 8, 1.4); l.position.y = 1.4; g.add(l);
    g.position.set(MO.x + 0.0, 0, MO.z + 1.0); G.scene.add(g);
    G.mineHeart = { mesh: g, core, x: MO.x, z: MO.z + 1 };
    for (const k of [mineKey(MO.x, MO.z + 1), mineKey(MO.x - 1, MO.z + 1)]) { const o = MINE.objs.get(k); if (o && o.kind !== 'wall' && o.kind !== 'pool') { G.scene.remove(o.mesh); MINE.objs.delete(k); } }
  }
}
const THEMES = {
  crystal: { name: 'Crystal Hollow', floor: '#d8ccff', prop: 'crystal' },
  earth: { name: 'Earthen Tunnels', floor: '#ffffff', prop: null },
  frost: { name: 'Frostvein Caverns', floor: '#bcd4ff', prop: 'ice' },
  magma: { name: 'Ember Depths', floor: '#ffb08a', prop: 'lava' },
};
let themeProps = [];
function applyMineTheme(theme, r) {
  const T0 = THEMES[theme]; G.mineTheme = theme;
  if (G.mineShells) { const want = theme === 'magma' ? 'basalt' : theme === 'earth' ? 'earth' : 'ice'; for (const [k, sh] of Object.entries(G.mineShells)) sh.visible = k === want; G.mineRoom = G.mineShells[want]; }
  for (const p of themeProps) G.scene.remove(p); themeProps = [];
  if (G.mineRoom) G.mineRoom.traverse(o => {
    if (!o.isMesh) return;
    if (!o.userData.baseMat) { o.userData.baseMat = o.material; o.material = o.material.clone(); }
    o.material.color.copy(o.userData.baseMat.color).multiply(new THREE.Color(T0.floor));
    if (/amethyst|teal_crystal|quartz/.test(o.userData.baseMat.name)) {
      const cc = { earth: null, frost: '#a8dcff', magma: '#ff8a3a', crystal: null }[theme];
      if (cc) { o.material.color.set(cc); o.material.emissive = new THREE.Color(cc); o.material.emissiveIntensity = 0.9; }
      else if (o.userData.baseMat.emissive) { o.material.emissive.copy(o.userData.baseMat.emissive); o.material.emissiveIntensity = o.userData.baseMat.emissiveIntensity; }
    }
  });
  if (T0.prop === 'ice') {
    const mat = new THREE.MeshStandardMaterial({ color: '#bfe8ff', emissive: '#6ab8ff', emissiveIntensity: 0.9, roughness: 0.15, transparent: true, opacity: 0.88 });
    for (let k = 0; k < 14; k++) {
      const side = k % 4, t = r();
      const x = side === 0 ? -5.6 : side === 1 ? 4.6 : -5.5 + t * 10, z = side < 2 ? -3.8 + t * 7 : side === 2 ? -4.6 : 3.7;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.12 + r() * 0.12, 0.6 + r() * 0.9, 5), mat);
      c.position.set(MO.x + x + 0.5, 0.3, MO.z + z + 0.5); c.rotation.set((r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6);
      G.scene.add(c); themeProps.push(c);
    }
    const l = new THREE.PointLight('#7ac8ff', 3, 9, 1.5); l.position.set(MO.x, 2.5, MO.z); G.scene.add(l); themeProps.push(l);
  } else if (T0.prop === 'crystal') {
    const cols = ['#c890ff', '#80e0ff', '#ff90d0'];
    for (let k = 0; k < 18; k++) {
      const c0 = cols[k % 3], mat = new THREE.MeshStandardMaterial({ color: c0, emissive: c0, emissiveIntensity: 1.4, roughness: 0.1, flatShading: true });
      const side = k % 4, t = r();
      const x = side === 0 ? -5.6 : side === 1 ? 4.6 : -5.5 + t * 10, z = side < 2 ? -3.8 + t * 7 : side === 2 ? -4.6 : 3.7;
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 + r() * 0.14, 0), mat); c.scale.y = 2.4 + r() * 1.5;
      c.position.set(MO.x + x + 0.5, 0.4, MO.z + z + 0.5); c.rotation.set((r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6);
      G.scene.add(c); themeProps.push(c);
    }
    const l = new THREE.PointLight('#b080ff', 4, 11, 1.4); l.position.set(MO.x, 2.4, MO.z); G.scene.add(l); themeProps.push(l);
  } else if (T0.prop === 'lava') {
    const mat = new THREE.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < 8; k++) {
      let x = MO.x - 5 + r() * 10, z = MO.z - 3.5 + r() * 7, ang = r() * 6.28;
      for (let seg = 0; seg < 4; seg++) {
        const len = 0.25 + r() * 0.35, w = 0.05 + r() * 0.05 * (seg === 1 || seg === 2 ? 1.5 : 0.6);
        const crack = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), mat);
        crack.position.set(x + Math.sin(ang) * len / 2, 0.035, z + Math.cos(ang) * len / 2); crack.rotation.y = ang;
        G.scene.add(crack); themeProps.push(crack);
        x += Math.sin(ang) * len; z += Math.cos(ang) * len; ang += (r() - 0.5) * 1.6;
      }
    }
    const l = new THREE.PointLight('#ff6a2a', 4, 10, 1.4); l.position.set(MO.x, 1.2, MO.z + 1); G.scene.add(l); themeProps.push(l);
    G.lavaLight = l;
  }
}
export function clearMineTheme() { for (const p of themeProps) G.scene.remove(p); themeProps = []; G.lavaLight = null; }
/** brief invulnerability after any hit, with a blink */
function hurt(n, why) {
  if ((G.iframes || 0) > 0) return false;
  G.iframes = 1.1;
  G.energy = Math.max(0, G.energy - n); floatText('-' + n, G.player.pos, 'bad'); G.shake = Math.max(G.shake || 0, 0.15);
  if (why) UI.toast(why, 'warn');
  return true;
}
let hazT = 6, glintT = 0;
const rockMats = new Map();
function rockMat(m) { if (!rockMats.has(m)) { const c = m.clone(); c.color.multiplyScalar(1.45); c.emissive = new THREE.Color('#3a3440'); c.emissiveIntensity = 0.35; rockMats.set(m, c); } return rockMats.get(m); }
const hazards = [];
let bats = [];
function spawnBats() {
  for (const b of bats) G.scene.remove(b.root); bats = [];
  const n = (G.mineLevel || 1) >= 2 ? 2 + Math.min(3, G.mineLevel) : 0;
  for (let k = 0; k < n; k++) {
    const root = clone('bat'); root.scale.setScalar(1.6); root.position.set(MO.x, 2, MO.z);
    G.scene.add(root);
    bats.push({ root, wl: root.getObjectByName('bat_wingL'), wr: root.getObjectByName('bat_wingR'), a: Math.random() * 6.28, r: 2 + Math.random() * 2.5, sp: 0.6 + Math.random() * 0.6, h: 1.6 + Math.random() * 0.8, cx: MO.x + (Math.random() - 0.5) * 4, cz: MO.z + (Math.random() - 0.5) * 3 });
  }
}
export function updateMine(dt) {
  if (!G.indoors || G.room !== 'mine') { if (G.mineLamp) G.mineLamp.intensity = 0; if (G.iframes) { G.iframes = 0; G.player.rig.root.visible = true; } if (bats.length) { for (const b of bats) G.scene.remove(b.root); bats = []; } return; }
  updateSlimes(dt);
  if (G.iframes > 0) { G.iframes -= dt; G.player.rig.root.visible = G.iframes <= 0 || Math.floor(G.iframes * 14) % 4 !== 0; }
  if (G.lavaLight) G.lavaLight.intensity = 3.4 + Math.sin(G.t * 2.3) * 0.8 + Math.sin(G.t * 7.1) * 0.3;
  // the farmer carries a lantern underground, and rocks in front of them turn see-through
  if (!G.mineLamp) { G.mineLamp = new THREE.PointLight('#ffd9a0', 0, 6.5, 1.5); G.scene.add(G.mineLamp); }
  G.mineLamp.intensity = 1.5; G.mineLamp.distance = 7; G.mineLamp.position.set(G.player.pos.x, 3.2, G.player.pos.z - 0.6);
  for (const o of MINE.objs.values()) {
    if (!o.mesh || o.kind === 'pool' || o.kind === 'light') continue;
    const dz = o.z + 0.5 - G.player.pos.z, dx = Math.abs(o.x + 0.5 - G.player.pos.x);
    const want = dz > 0.2 && dz < 2.4 && dx < 1.3 ? 0.3 : 1;
    if (want < 1 && !o.mesh.userData.fadeMats) { o.mesh.userData.fadeMats = []; o.mesh.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; o.mesh.userData.fadeMats.push(m.material); } }); }
    for (const m of o.mesh.userData.fadeMats || []) { m.opacity += (want - m.opacity) * Math.min(1, dt * 8); m.depthWrite = m.opacity > 0.95; }
  }
  // ores and gems glint so they stand out from plain rock
  glintT -= dt;
  if (glintT <= 0) {
    glintT = 0.25;
    const gems = [...MINE.objs.values()].filter(o => o.kind.startsWith('ore_') || o.kind.startsWith('node_'));
    if (gems.length) {
      const o = gems[Math.floor(Math.random() * gems.length)];
      const col = { ore_iron: '#e0e8f0', ore_gold: '#ffe060', ore_copper: '#ffb060', node_quartz: '#ffffff', node_amethyst: '#e0a0ff', node_ruby: '#ff6a80', node_geode: '#a0e8ff' }[o.kind] || '#fff';
      burst({ x: o.x + 0.3 + Math.random() * 0.4, y: 0.35 + Math.random() * 0.3, z: o.z + 0.3 + Math.random() * 0.4 }, { n: 1, color: col, speed: 0.05, up: 0.2, gravity: 0, life: 0.6, size: 0.55, glow: true });
    }
  }
  if (G.minePoolTheme === 'magma' && Math.random() < dt * 3) { const pool = [...MINE.objs.values()].filter(o => o.kind === 'pool'); if (pool.length) { const o = pool[Math.floor(Math.random() * pool.length)]; burst({ x: o.x + 0.2 + Math.random() * 0.6, y: 0.1, z: o.z + 0.2 + Math.random() * 0.6 }, { n: 2, colors: ['#ffb84a', '#ff6a2a'], speed: 0.4, up: 1.6, gravity: 1, life: 0.9, size: 0.35, glow: true }); } }
  for (const b of bats) {
    b.cd = (b.cd || 3 + Math.random() * 3) - dt;
    if (!b.dive && b.cd <= 0 && !G.ui && b.root.position.distanceTo(G.player.pos) < 5.5) { b.dive = { t: 0, from: b.root.position.clone(), to: G.player.pos.clone().setY(0.9) }; playAt('bat', b.root.position, { vol: 0.7, rate: 1.3 }); }
    if (b.dive) {
      const dv = b.dive; dv.t += dt;
      const k = Math.min(1, dv.t / 0.7);
      const pos = dv.t < 0.7 ? dv.from.clone().lerp(dv.to, k * k) : dv.to.clone().lerp(dv.from, Math.min(1, (dv.t - 0.7) / 0.8));
      if (dv.t < 0.7) pos.y = dv.from.y + (dv.to.y - dv.from.y) * k;
      b.root.rotation.y = Math.atan2(pos.x - b.root.position.x, pos.z - b.root.position.z);
      b.root.position.copy(pos);
      if (!dv.hit && dv.t > 0.55 && dv.t < 0.8 && b.root.position.distanceTo(G.player.pos.clone().setY(0.9)) < 0.7) { dv.hit = true; if (hurt(4)) play('bat', { vol: 0.8, rate: 0.8 }); }
      if (dv.t > 1.5) { b.dive = null; b.cd = 4 + Math.random() * 4; }
      const f = Math.sin(G.t * 34 + b.a * 5) * 0.9; if (b.wl) { b.wl.rotation.z = f; b.wr.rotation.z = -f; }
      continue;
    }
    b.a += dt * b.sp;
    const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a * 1.3) * b.r * 0.6;
    b.root.rotation.y = Math.atan2(x - b.root.position.x, z - b.root.position.z);
    b.root.position.lerp(new THREE.Vector3(x, b.h + Math.sin(G.t * 3 + b.a) * 0.2, z), Math.min(1, dt * 4));
    const f = Math.sin(G.t * 26 + b.a * 5) * 0.9; if (b.wl) { b.wl.rotation.z = f; b.wr.rotation.z = -f; }
    if (Math.random() < dt * 0.06) playAt('bat', b.root.position, { vol: 0.4 });
  }
  // falling-rock hazard on deeper floors
  if ((G.mineLevel || 1) >= 2 && !G.ui) {
    hazT -= dt;
    if (hazT <= 0) {
      hazT = 7 + Math.random() * 6 - Math.min(3, G.mineLevel * 0.5);
      const x = Math.floor(G.player.pos.x + (Math.random() - 0.5) * 3), z = Math.floor(G.player.pos.z + (Math.random() - 0.5) * 3);
      if (isWalkable(x, z) && !MINE.objs.get(mineKey(x, z))) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.45, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, opacity: 0.6, depthWrite: false }));
        ring.position.set(x + 0.5, 0.05, z + 0.5); G.scene.add(ring);
        hazards.push({ x, z, t: 0, ring, rock: null });
        playAt('rockfall', { x: x + 0.5, z: z + 0.5 }, { vol: 0.35, rate: 1.4 });
      }
    }
  }
  for (let k = hazards.length - 1; k >= 0; k--) {
    const h = hazards[k]; h.t += dt;
    h.ring.scale.setScalar(0.6 + Math.sin(h.t * 14) * 0.08 + h.t * 0.3); h.ring.material.opacity = 0.35 + Math.sin(h.t * 14) * 0.25;
    if (h.t > 1.3 && !h.rock) {
      h.rock = clone('cave_rock'); h.rock.position.set(h.x + 0.5, 4, h.z + 0.5); G.scene.add(h.rock);
    }
    if (h.rock) {
      h.rock.position.y = Math.max(0, 4 - (h.t - 1.3) * 16);
      if (h.rock.position.y <= 0) {
        G.scene.remove(h.ring); G.scene.remove(h.rock); hazards.splice(k, 1);
        play('rockfall', { vol: 0.7 }); G.shake = 0.2;
        burst({ x: h.x + 0.5, y: 0.2, z: h.z + 0.5 }, { n: 16, colors: ['#6e6a78', '#5c5864', '#8a8694'], speed: 2.2, up: 2.5, size: 1.2 });
        if (G.player.pos.distanceTo(new THREE.Vector3(h.x + 0.5, 0, h.z + 0.5)) < 0.8) { hurt(12, 'Ouch! A rock fell on you. (-12 energy)'); }
        else if (!MINE.objs.get(mineKey(h.x, h.z)) && !(Math.floor(G.player.pos.x) === h.x && Math.floor(G.player.pos.z) === h.z)) {
          const m = spawn('cave_rock', h.x + 0.5, h.z + 0.5, { rot: Math.random() * 6 }); MINE.objs.set(mineKey(h.x, h.z), { kind: 'cave_rock', hp: 1, mesh: m, x: h.x, z: h.z });
        }
      }
    }
  }
}
function spawnSlime(x, z) {
  const g = new THREE.Group();
  const col = ['#7ad860', '#60c8d8', '#d86ab8'][Math.floor(Math.random() * 3)];
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, emissive: col, emissiveIntensity: 0.25 }));
  body.scale.set(1, 0.75, 1); body.position.y = 0.22; body.castShadow = true; g.add(body);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' }), dark = new THREE.MeshBasicMaterial({ color: '#1a1420' });
  for (const ex of [-0.1, 0.1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), white); e.position.set(ex, 0.08, 0.255); e.scale.z = 0.6; body.add(e);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), dark); pu.position.set(ex, 0.075, 0.29); body.add(pu);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI), dark); mouth.position.set(0, -0.03, 0.292); mouth.rotation.z = Math.PI; body.add(mouth);
  g.position.set(x, 0, z); G.scene.add(g);
  G.slimes.push({ m: g, body, hp: 2, t: Math.random() * 2, cd: 0, col });
}
function hitSlimeNear(x, z) {
  for (let k = (G.slimes || []).length - 1; k >= 0; k--) {
    const sl = G.slimes[k];
    if (Math.hypot(sl.m.position.x - x, sl.m.position.z - z) < 1.1) {
      sl.hp--; squash(sl.body, 0.4); play('thunk', { vol: 0.6, rate: 1.4 }); impact(0.8);
      burst(sl.m.position.clone().setY(0.3), { n: 12, color: sl.col, speed: 2, up: 2.5, size: 0.9 });
      const d = sl.m.position.clone().sub(G.player.pos).setY(0).normalize(); sl.m.position.addScaledVector(d, 0.8);
      if (sl.hp <= 0) { G.scene.remove(sl.m); G.slimes.splice(k, 1); play('pop', { vol: 0.7, rate: 0.7 }); gainXP('mining', 8); if (Math.random() < 0.35) dropItem('quartz', 1, sl.m.position.clone().setY(0.4), id => { collect(id); discover(id); }); }
      return true;
    }
  }
  return false;
}
function updateSlimes(dt) {
  for (const sl of G.slimes || []) {
    sl.t += dt; sl.cd -= dt;
    const d = G.player.pos.clone().sub(sl.m.position).setY(0), dist = d.length();
    const hop = Math.abs(Math.sin(sl.t * 4));
    sl.body.position.y = 0.22 + hop * 0.25; sl.body.scale.set(1 + (1 - hop) * 0.15, 0.75 - (1 - hop) * 0.15, 1 + (1 - hop) * 0.15);
    const step = (sp) => { const nx = sl.m.position.x + sl.dir.x * dt * sp, nz = sl.m.position.z + sl.dir.z * dt * sp;
      if (isWalkable(Math.floor(nx), Math.floor(nz)) && !MINE.objs.get(mineKey(Math.floor(nx), Math.floor(nz)))) { sl.m.position.x = nx; sl.m.position.z = nz; return true; } return false; };
    sl.dir = sl.dir || new THREE.Vector3();
    if (sl.state === 'windup') {
      // telegraph: squash down, tremble and flash before leaping
      sl.st -= dt; const k = 1 - sl.st / 0.6;
      sl.body.scale.set(1.25 + k * 0.15, 0.45, 1.25 + k * 0.15); sl.body.position.y = 0.16; sl.m.position.x += (Math.random() - 0.5) * 0.02;
      sl.body.material.emissiveIntensity = 0.25 + (Math.floor(sl.st * 14) % 2) * 0.9;
      if (sl.st <= 0) { sl.state = 'lunge'; sl.st = 0.32; sl.hit = false; play('whoosh', { vol: 0.3, rate: 1.6 }); }
      continue;
    }
    if (sl.state === 'lunge') {
      sl.st -= dt; step(5.2);
      const k = sl.st / 0.32; sl.body.position.y = 0.22 + Math.sin(k * Math.PI) * 0.55; sl.body.scale.set(0.9, 0.95, 0.9); sl.body.material.emissiveIntensity = 0.25;
      if (!sl.hit && dist < 0.6 && !G.ui) { sl.hit = true; if (hurt(4)) play('pop', { vol: 0.6, rate: 0.5 }); const push = G.player.pos.clone().sub(sl.m.position).setY(0).normalize(); G.player.tryMove(push.x * 0.6, push.z * 0.6); }
      if (sl.st <= 0) { sl.state = null; sl.cd = 1.8 + Math.random(); }
      continue;
    }
    if (dist < 5 && dist > 0.45) {
      sl.dir.copy(d).normalize(); step(1.0 * hop);
      sl.m.rotation.y = Math.atan2(sl.dir.x, sl.dir.z);
      if (dist < 1.6 && sl.cd <= 0 && !G.ui) { sl.state = 'windup'; sl.st = 0.6; play('pop', { vol: 0.3, rate: 1.6 }); }
    }
  }
}
export function mineGate(level) {
  if (level >= 8 && !G.upgrades.pick3) return 'The crystal below is harder than steel. Mira could forge a Gold Pickaxe…';
  if (level >= 6 && !G.upgrades.pick2) return 'The rock below is too hard for a copper pick. Ask Mira about a Steel Pickaxe.';
  return null;
}
export function descendMine(target) {
  if (G.ui || G.room !== 'mine') return;
  { const gate = mineGate(target || (G.mineLevel || 1) + 1); if (gate) { play('pickaxe', { vol: 0.5, rate: 0.7 }); return UI.message(`⛏ ${gate}`); } }
  play('ladder', { vol: 0.6, rate: 0.9 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.mineLevel = target || (G.mineLevel || 1) + 1;
    G.deepest = Math.max(G.deepest || 1, G.mineLevel);
    genMine(); spawnBats(); hazT = 8; UI.renderFloor(G.mineLevel);
    for (const h of hazards) { G.scene.remove(h.ring); if (h.rock) G.scene.remove(h.rock); } hazards.length = 0;
    G.player.pos.set(MO.x + 0.0, 0, MO.z - 2.6); G.player.dir.set(0, 1);
    G.ui = null; UI.fadeIn();
    if (G.mineLevel === 10) UI.toast(G.heartClaimed ? '⛏ Level 10 — the Heart hums softly. A new shaft leads deeper…' : '⛏ Level 10 — the bottom of the mine. Something glows in the dark…', 'quest'); else if (G.mineLevel > 10) UI.toast(`⛏ The Deep Hollow · level ${G.mineLevel}. Richer ore — and tougher slimes.`, 'quest'); else UI.toast(`⛏ Level ${G.mineLevel} · ${THEMES[G.mineTheme].name}${G.mineLevel === 3 ? ' — rubies glint in the ice!' : G.mineLevel === 5 ? ' — the air shimmers with heat!' : ''}`, 'quest');
  }, 450);
}
export function enterMine() {
  if (G.ui) return;
  play('ladder', { vol: 0.6 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = true; G.room = 'mine';
    G.mineLevel = 1; genMine(); spawnBats(); hazT = 8;
    G.player.pos.set(MO.x + 0.0, 0, MO.z - 2.6); G.player.dir.set(0, 1);
    G.ui = null; UI.fadeIn();
    if (!G.stats.enteredMine) { stat('enteredMine'); setTimeout(() => UI.toast('The old Hollowbrook mine! Break rocks with your pickaxe — copper ore, quartz and rare amethyst await.', 'quest'), 700); }
  }, 450);
}
export function exitMine() {
  if (G.ui) return;
  play('ladder', { vol: 0.6, rate: 1.1 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = false; G.room = null; clearMineTheme(); G.iframes = 0; G.player.rig.root.visible = true;
    G.player.pos.set(34.9, 0, 5.6); G.player.dir.set(0, 1);
    G.ui = null; UI.fadeIn();
  }, 450);
}
function mineHit(tool, tx, tz) {
  const o = MINE.objs.get(mineKey(tx, tz));
  const c = new THREE.Vector3(tx + 0.5, 0.4, tz + 0.5);
  if (!o) { play('pickaxe', { vol: 0.35, rate: 1.2 }); return; }
  if (o.kind === 'pool') { play(G.minePoolTheme === 'frost' ? 'ice' : 'splash', { vol: 0.5 }); UI.hint(G.minePoolTheme === 'magma' ? 'Molten rock! Better keep your distance.' : G.minePoolTheme === 'frost' ? 'A sheet of ancient ice, hard as stone.' : 'A still underground pool. The water is ice-cold.'); return; }
  if (o.kind === 'wall') { play('pickaxe', { vol: 0.6, rate: 0.8 }); shake(o.mesh, 0.03); burst(c, { n: 4, colors: ['#6e6a78'], speed: 1.2, up: 1.5 }); UI.hint('That rock wall is far too hard to break.'); return; }
  if (tool !== 'pickaxe') { play('axe', { vol: 0.4 }); shake(o.mesh, 0.06); UI.hint('That needs the pickaxe.'); return; }
  if (!spend(toolCost('pickaxe'))) return;
  o.hp -= G.upgrades.pick3 ? 3 : G.upgrades.pick2 ? 2 : 1;
  if (o.kind === 'node_geode' && o.hp > 0) play('geode', { vol: 0.4, rate: 1.3 });
  shake(o.mesh, 0.08); squash(o.mesh, 0.2); impact(0.8);
  play('pickaxe');
  const cols = o.kind === 'ore_iron' ? ['#b8c0c8', '#5c5864'] : o.kind === 'ore_gold' ? ['#ffd84a', '#fff0a0'] : o.kind === 'ore_copper' ? ['#d9853b', '#5c5864'] : o.kind === 'node_ruby' ? ['#e8324a', '#ff9aa8'] : o.kind === 'node_amethyst' ? ['#b46ee8', '#e0b0ff'] : o.kind === 'node_quartz' ? ['#e8f4ff', '#bcd8f0'] : ['#6e6a78', '#5c5864'];
  burst(c, { n: 10, colors: cols, speed: 2.2, up: 2.6, size: 1.1 });
  if (o.hp > 0) return;
  G.scene.remove(o.mesh); MINE.objs.delete(mineKey(tx, tz));
  mineRemoved().push(mineKey(tx, tz));
  if (o.kind === 'cave_rock') {
    G.rocksBroken = (G.rocksBroken || 0) + 1;
    if (!G.mineHole && ((G.mineLevel || 1) !== 10 || G.heartClaimed) && (Math.random() < 0.14 || G.rocksBroken >= 7)) {
      const m = spawn('mine_hole', tx + 0.5, tz + 0.5); G.mineHole = { x: tx, z: tz, mesh: m };
      setTimeout(() => { play('sparkle', { vol: 0.5 }); UI.toast('You uncovered a ladder leading deeper!', 'quest'); }, 300);
    }
  }
  const ml = level('mining');
  const geo = Math.random(); const gem = (G.mineLevel || 1) >= 5 && geo < 0.06 + ml * 0.01 ? 'ruby' : geo < 0.35 ? 'amethyst' : 'quartz';
  const drops = { ore_iron: [['iron', 1 + (Math.random() < 0.3 ? 1 : 0)]], ore_gold: [['gold', 1]], cave_rock: [['stone', 1 + Math.floor(Math.random() * 2)]], ore_copper: [['copper', 1 + (Math.random() < 0.3 + ml * 0.05 ? 1 : 0)]], node_quartz: [['quartz', 1]], node_amethyst: [['amethyst', 1]], node_ruby: [['ruby', 1]], node_geode: [[gem, 1], ['stone', 1]] }[o.kind];
  if (o.kind === 'cave_rock' && Math.random() < 0.12) drops.push(['copper', 1]);
  play(o.kind === 'cave_rock' ? 'rockbreak' : o.kind.startsWith('ore_') ? 'ore' : o.kind === 'node_geode' ? 'geode' : 'crystal', { vol: 0.8 });
  if (o.kind !== 'cave_rock') burst(c, { n: 16, colors: cols, speed: 1.4, up: 3, life: 0.9, size: 0.6, glow: true });
  gainXP('mining', { ore_iron: 10, ore_gold: 16, cave_rock: 3, ore_copper: 7, node_quartz: 9, node_amethyst: 15, node_ruby: 25, node_geode: 12 }[o.kind]);
  for (const [id, n] of drops) dropItem(id, n, c.clone().setY(0.6), id2 => { collect(id2); if (id2 === 'copper') stat('copperGot'); discover(id2); });
  if (![...MINE.objs.values()].some(o => !['pool', 'wall', 'light'].includes(o.kind))) setTimeout(() => UI.toast('You cleared the whole mine! It will refill tomorrow.', 'quest'), 900);
}

// ------------------------------------------------------------------ farmhouse interior
export function enterHouse() {
  if (G.ui) return;
  play('door', { vol: 0.6 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = true; G.room = 'house';
    G.player.pos.set(IO.x + 0.5, 0, IO.z + 2.4); G.player.dir.set(0, -1);
    G.ui = null; UI.fadeIn();
    if (!G.stats.enteredHouse) { stat('enteredHouse'); setTimeout(() => UI.toast('Home sweet home! Cook at the stove, check the calendar and TV, and sleep in your bed.', 'quest'), 700); }
  }, 450);
}
export function exitHouse() {
  if (G.ui) return;
  play('door', { vol: 0.6, rate: 1.1 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = false; G.room = null;
    G.player.pos.set(POS.door.x + 0.5, 0, POS.door.z + 0.7); G.player.dir.set(0, 1);
    G.ui = null; UI.fadeIn();
  }, 450);
}
// ------------------------------------------------------------------ village interiors
export function enterRoom(id) {
  const R = ROOMS[id];
  if (G.ui) return;
  if (!R.open(hour())) { play('door', { vol: 0.4, rate: 1.2 }); return UI.message(R.closed); }
  play('door', { vol: 0.6 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = true; G.room = id;
    G.player.pos.set(R.origin.x + R.spawn.x, 0, R.origin.z + R.spawn.z); G.player.dir.set(0, -1);
    G.ui = null; UI.fadeIn();
    const k = 'visited_' + id;
    if (!G.stats[k]) {
      stat(k);
      setTimeout(() => UI.toast({ workshop: "🔨 Mira's Workshop — the forge never quite goes out. Use the workbench to craft, and talk to Mira about upgrades.", junehouse: "🏡 Mayor June's House — cosy, crowded with books, and smelling of chamomile.", cottage: "🐸 Pip's Cottage — crayons, frogs and a bunk bed. Pip's home in the evenings." }[id], 'quest'), 700);
    }
  }, 450);
}
export function exitRoom() {
  if (G.ui) return;
  const R = ROOMS[G.room]; if (!R) return;
  play('door', { vol: 0.6, rate: 1.1 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = false; G.room = null;
    G.player.pos.set(R.exitTo.x, 0, R.exitTo.z); G.player.dir.set(0, 1);
    G.ui = null; UI.fadeIn();
  }, 450);
}
const LORE = [
  '<b>"A Short History of Hollowbrook"</b><br>"The valley was settled by three families who followed the brook down from the hills. They planted turnips, because turnips forgive everything."',
  '<b>"The Old Mine — A Warning"</b><br>"The lower tunnels run warm. Miners swore the deepest rock glowed like embers. Take water, take a lamp, and take your time."',
  '<b>"Wildflowers of the Valley"</b> (pressed flowers between every page)<br>"The blue ones by the woods only open after rain."',
  '<b>"Odell\'s Almanac"</b>, annotated in two hands<br>"Plant early. Water daily. Fertilize for gold. And always — always — say hello to your neighbours."',
  '<b>"The Whispering Woods"</b><br>"Folk say the old shrine was built by the first farmers, as thanks to the forest. The gem, they say, remembers kindness."',
];
function roomLabel(sp) {
  const here = G.npcs.some(n => n.hosted && n.visible);
  return { exit: 'Go outside', forge: 'Forge', anvil: here ? 'Anvil (upgrades)' : 'Anvil', workbench: 'Workbench (craft)', barrel: (selected() || {}).id === 'can' ? 'Refill can' : 'Quench barrel', lumber: 'Lumber pile', crates: 'Crates',
    bunk: 'Bunk bed', frog: 'Frog tank', drawings: 'Drawings', crayons: 'Crayons', knitting: 'Knitting chair', toys: 'Toy chest',
    books: 'Bookshelf', desk: 'Town ledger', hearth: 'Warm up', clock: 'Grandfather clock', tea: here ? 'Have tea with June' : 'Teapot', basket: 'Cat basket' }[sp] || null;
}
function roomInteract(sp) {
  const h = hour();
  if (sp === 'exit') return exitRoom();
  if (sp === 'forge' || sp === 'hearth') {
    play('fire', { vol: 0.5 });
    const gain = Math.min(G.maxEnergy - G.energy, 10);
    if (gain > 0 && !G.warmedToday) { G.warmedToday = true; G.energy += gain; floatText(`+${gain}`, G.player.pos, 'energy'); }
    return UI.message(sp === 'forge' ? 'The coals glow white-hot and the air shimmers. ' + (gain > 0 ? 'You warm your hands — a little more rested.' : 'Toasty.') : 'June\'s fire crackles under the kettle. ' + (gain > 0 ? 'You warm up a little.' : 'Cosy.'));
  }
  if (sp === 'anvil') { if (hostHere('mira')) return UI.openMira(); play('pickaxe', { vol: 0.4, rate: 1.4 }); return UI.message('A battered old anvil, polished bright on top from years of work.'); }
  if (sp === 'workbench') { play('page', { vol: 0.5 }); return UI.openInventory('craft'); }
  if (sp === 'barrel') {
    const s = selected();
    if (s && s.id === 'can') { G.water = G.waterMax; play('water', { rate: 0.8 }); UI.renderHUD(); return UI.toast('Watering can refilled from the quench barrel.', ''); }
    play('sizzle', { vol: 0.4 }); return UI.message('A barrel of cold water for quenching hot metal. It still smells faintly of steam.');
  }
  if (sp === 'lumber') {
    const today = dayKey();
    if (G.offcutsDay !== today) { G.offcutsDay = today; addItem('wood', 5); play('pickup'); UI.pickupToast && UI.pickupToast('wood', 5); return UI.message('Mira\'s lumber pile. A note is pinned to it: <i>"Offcuts — help yourself. One armful a day. — M"</i><br><b>+5 Wood</b>'); }
    return UI.message('<i>"One armful a day!"</i> the note insists.');
  }
  if (sp === 'crates') return UI.message('Crates of iron nails and copper fittings, labelled in Mira\'s blocky handwriting: <i>NAILS. MORE NAILS. DO NOT TOUCH, PIP.</i>');
  if (sp === 'books') { play('pageturn', { vol: 0.7 }); G.loreIdx = ((G.loreIdx ?? -1) + 1) % LORE.length; return UI.message(LORE[G.loreIdx]); }
  if (sp === 'desk') {
    play('page', { vol: 0.6 });
    const st = G.stats, friends = Object.keys(G.friendship).filter(id => hearts(id) >= 2).length;
    const days = (G.year - 1) * 112 + G.season * 28 + G.day;
    return UI.message(`<b>The Hollowbrook Ledger</b><br><span class="muted">June keeps a page for every farm in the valley.</span><br><br><b>${G.farmName || 'Your'} Farm</b> · farmer ${G.farmerName || 'you'}<br>Days in the valley: <b>${days}</b><br>Gold earned: <b>${(st.earned || 0).toLocaleString()}g</b><br>Crops harvested: <b>${st.harvested || 0}</b> · Fish caught: <b>${st.fish || 0}</b><br>Good friends (2+ hearts): <b>${friends}</b> of 6<br>Deepest mine level: <b>${G.deepest || 0}</b>`);
  }
  if (sp === 'clock') { play('click', { vol: 0.5, rate: 0.6 }); const hh = Math.floor(h % 24), mm = Math.floor((G.minutes % 60) / 10) * 10; return UI.message(`<i>Tick… tock…</i> The old clock reads ${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}.`); }
  if (sp === 'tea') {
    if (!hostHere('june')) return UI.message('A teapot under a knitted cosy. Still warm.');
    if (G.teaDay === dayKey()) return UI.openNPC('june', "Another cup, dear? Ha! You'll float away. Come back tomorrow evening.");
    G.teaDay = dayKey(); addFriend('june', 25);
    const gain = Math.min(G.maxEnergy - G.energy, 30); G.energy += gain; if (gain) floatText(`+${gain}`, G.player.pos, 'energy');
    play('water', { vol: 0.4, rate: 1.6 }); play('jingle', { vol: 0.4, delay: 0.4 });
    const n = G.npcs.find(x => x.id === 'june'); if (n) n.emote('♥');
    return UI.openNPC('june', ['Sit, sit! Chamomile, two sugars — I remembered. Tell me everything about the farm.', 'Odell and I used to sit right here every evening. It\'s nice to have company again, dear.', 'This blend is from the Harvest Fair. Mira says it tastes like hay. Mira is wrong.'][Math.floor(Math.random() * 3)], '☕ Tea time', 'joy');
  }
  if (sp === 'basket') return UI.message('A cat basket with a knitted blanket. Empty — the town cat must be out patrolling the square.');
  if (sp === 'bunk') return UI.message('A bunk bed. A sign on the top bunk reads <b>PIP ONLY. NO GROWN-UPS. (EXCEPT ' + (hearts('pip') >= 2 ? (G.farmerName || 'YOU').toUpperCase() : 'NOBODY') + ')</b>');
  if (sp === 'frog') { play('frog', { vol: 0.6 }); return UI.message(`A fat green frog blinks at you from its tank. The label says <b>${G.heartEvents.pip1 ? `"${G.farmerName || 'FARMER'} THE FROG"` : '"MR. HOPS"'}</b> in wobbly crayon.`); }
  if (sp === 'drawings') return UI.message(hearts('pip') >= 4 ? 'Dozens of crayon drawings. One shows you, a really big chicken, and a sun wearing sunglasses. You are holding hands with the chicken.' : 'Crayon drawings cover the wall: frogs, dragons, the mine, and a very lopsided Hollowbrook.');
  if (sp === 'crayons') return UI.message('A half-finished drawing of the old mine. There is definitely a dragon in it. And a ladder made of carrots.');
  if (sp === 'knitting') return UI.message("Pip's mum's knitting chair. Something long and stripy is taking shape — a scarf? A very thin blanket? A snake?");
  if (sp === 'toys') {
    if (!hostHere('pip')) return UI.message('A toy chest, overflowing. A wooden sword, a ball, three different hats.');
    if (G.pipToyDay === dayKey()) return UI.openNPC('pip', "That's all my treasure for today! Come back tomorrow, I'll find more!");
    G.pipToyDay = dayKey(); addFriend('pip', 20);
    const gift = ['quartz', 'apple', 'mushroom', 'quartz', 'amethyst'][Math.floor(Math.random() * 5)];
    addItem(gift, 1); play('sparkle', { vol: 0.5 });
    return UI.openNPC('pip', `Okay okay okay — you can have ONE thing from my treasure chest. Here! A ${ITEMS[gift].name}! Don't tell Mum.`, '🎁 Pip\'s treasure', 'joy');
  }
}
// ------------------------------------------------------------------ the Whispering Woods
export function enterWoods() {
  if (G.ui) return;
  play('leaves', { vol: 0.7 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = true; G.room = 'woods';
    genWoods(G.season, `${G.year}-${G.season}-${G.day}`);
    G.player.pos.set(WO.x + 7.6, 0, WO.z + 0.0); G.player.dir.set(-1, 0);
    G.ui = null; UI.fadeIn();
    if (!G.stats.enteredWoods) { stat('enteredWoods'); setTimeout(() => UI.toast('🌲 The Whispering Woods! Forage grows here every day and river fish swim in the stream. Some say a shrine hides among the trees…', 'quest'), 700); }
  }, 450);
}
export function exitWoods() {
  if (G.ui) return;
  play('leaves', { vol: 0.6, rate: 1.1 });
  G.ui = 'transition';
  UI.fadeOut(() => {
    G.indoors = false; G.room = null;
    G.player.pos.set(4.3, 0, 23.0); G.player.dir.set(1, 0);
    G.ui = null; UI.fadeIn();
  }, 450);
}
function woodsInteract(sp, tx, tz) {
  const k = woodsKey(tx, tz), o = WOODS.objs.get(k);
  const c = new THREE.Vector3(tx + 0.5, 0.5, tz + 0.5);
  if (sp === 'exit') return exitWoods();
  if (sp === 'stream') {
    const s = selected();
    if (s && s.id === 'can') { G.water = G.waterMax; play('water', { rate: 0.8 }); waterSplash(c); UI.renderHUD(); return UI.toast('Watering can refilled from the stream.', ''); }
    return UI.hint('A clear, cold stream. Select your rod to fish here — trout love it.');
  }
  if (sp === 'forage' && o) {
    G.player.faceToward(c.x, c.z);
    G.player.startAction('pick', 0.4, 0.2, () => {
      if (!WOODS.objs.has(k)) return;
      G.scene.remove(o.mesh); WOODS.objs.delete(k);
      play('pickup'); burst(c, { n: 8, colors: ['#c8f08a', '#fff2b0'], speed: 1, up: 1.8, size: 0.5, glow: true });
      dropItem(o.item, 1, c, id => { collect(id); discover(id); stat('foraged'); });
      gainXP('foraging', 6);
    });
    return;
  }
  if (sp === 'berrybush' && o) {
    if (!o.ripe) return UI.hint('The berries will grow back tomorrow.');
    G.player.faceToward(c.x, c.z);
    G.player.startAction('pick', 0.45, 0.25, () => {
      o.ripe = false; o.mesh.scale.multiplyScalar(0.85); shake(o.mesh, 0.08);
      play('leaves', { vol: 0.6 });
      const n = 2 + Math.floor(Math.random() * 2);
      dropItem('blueberry', n, c, id => { collect(id); discover(id); });
      gainXP('foraging', 8);
    });
    return;
  }
  if (sp === 'shrine') {
    const today = `${G.year}-${G.season}-${G.day}`;
    if (G.shrineDay === today) return UI.message("The shrine's glow is calm. <span class=\"muted\">Come back tomorrow for another blessing.</span>");
    G.shrineDay = today;
    const first = !G.stats.shrine; stat('shrine');
    play('shrine', { vol: 0.8 });
    if (G.shrineGem) burst(G.shrineGem.position.clone(), { n: 30, colors: ['#8affd8', '#e0fff6', '#ffffff'], speed: 2, up: 3, life: 1.2, size: 0.6, glow: true });
    if (first) { G.maxEnergy += 20; G.energy = G.maxEnergy; }
    const gain = first ? 0 : Math.min(G.maxEnergy - G.energy, 40);
    G.energy += gain; floatText(first ? 'Max energy +20' : `+${gain}`, G.player.pos, 'energy'); UI.renderHUD();
    if (first) return UI.message('<b>The Forest Shrine</b><br>You found a hidden shrine! The gem pulses warmly as you touch it.<br><br>✨ <b>Max energy +20</b>, fully restored. Return once a day for a small blessing.');
    return UI.message(`<b>The Forest Shrine</b><br>A gentle warmth washes over you. <b>+${gain} energy</b>.`);
  }
}
function interiorLabel(sp) {
  if (isRoom(G.room)) return roomLabel(sp);
  if (G.room === 'woods') return { exit: 'Back to the farm', stream: (selected() || {}).id === 'can' ? 'Refill can' : 'Stream', forage: 'Forage', berrybush: 'Pick berries', shrine: 'Forest shrine' }[sp] || null;
  if (sp === 'ladder') return 'Climb out';
  if (sp === 'hole') return `Climb down to level ${(G.mineLevel || 1) + 1}`;
  if (sp === 'chest') return 'Open treasure chest';
  if (sp === 'heart') return G.heartClaimed ? 'Heart of the Mountain' : 'Touch the Heart of the Mountain';
  return { kitchen: 'Cook', calendar: 'Calendar', tv: 'Watch TV', fireplace: 'Warm up', bed: 'Sleep', table: 'Table', exit: 'Go outside' }[sp] || null;
}
function interiorInteract(sp) {
  if (sp === 'ladder') {
    { const lift = Math.min(G.deepest || 1, G.upgrades.pick3 ? 99 : G.upgrades.pick2 ? 7 : 5); if (lift >= 3 && (G.mineLevel || 1) < lift) return UI.choice('The old mine lift creaks invitingly.', [['⬆ Climb out', () => exitMine()], [`⬇ Lift to level ${lift}`, () => descendMine(lift)]]); }
    return exitMine();
  }
  if (sp === 'hole') return descendMine();
  if (sp === 'heart') {
    if (G.heartClaimed) return UI.message('<b>The Heart of the Mountain</b><br>It hums softly, its glow calm now. The bottom of the old mine — you made it.');
    G.heartClaimed = true; stat('mineHeart');
    play('shrine', { vol: 0.9 }); play('fanfare', { vol: 0.6, delay: 0.6 }); G.gold += 1500; G.maxEnergy += 30; G.energy = G.maxEnergy; UI.coinBurst(G.player.pos.clone().setY(1.5), 8);
    if (G.mineHeart) { G.mineHeart.core.material.emissiveIntensity = 0.4; burst(G.mineHeart.mesh.position.clone().setY(1.2), { n: 40, colors: ['#d8b0ff', '#80e0ff', '#ffffff'], speed: 2.4, up: 3, life: 1.4, size: 0.7, glow: true }); }
    addItem('ruby', 1);
    for (const id of Object.keys(NPCS)) addFriend(id, 60);
    return UI.message('<b>The Heart of the Mountain</b><br>At the very bottom of the old Hollowbrook mine, a crystal the size of a person pulses with violet light. As you touch it, warmth floods through you.<br><br>✨ <b>Max energy +30</b>, +1,500g and a ruby. Word spreads through the valley — everyone is talking about you!');
  }
  if (sp === 'chest' && G.mineChest) {
    G.chest5 = true; G.scene.remove(G.mineChest.mesh);
    const c = new THREE.Vector3(G.mineChest.x + 0.5, 0.6, G.mineChest.z + 0.5); G.mineChest = null;
    play('levelup'); play('coins', { delay: 0.3 }); G.gold += 1000; UI.coinBurst(c, 10);
    burst(c, { n: 24, colors: ['#ffd84a', '#fff6b0'], speed: 2, up: 3, life: 1, size: 0.6, glow: true });
    dropItem('ruby', 2, c, id => { collect(id); discover(id); });
    return UI.toast('🎁 You found the old miners\' treasure chest! +1,000g and two rubies!', 'quest');
  }
  if (sp === 'kitchen') return UI.openCooking();
  if (sp === 'calendar') { play('pageturn', { vol: 0.7 }); return UI.openCalendar(); }
  if (sp === 'tv') return UI.openTV();
  if (sp === 'bed') return UI.confirm('Go to sleep and end the day?', ok => {
    if (!ok) return;
    G.player.pos.set(IO.x + 3.0, 0, IO.z - 2.1); G.inBed = true;
    floatText('Z', G.player.pos, 'note'); setTimeout(() => floatText('z', G.player.pos, 'note'), 350); setTimeout(() => floatText('Z', G.player.pos, 'note'), 700);
    setTimeout(() => sleep(false), 600);
  });
  if (sp === 'exit') return exitHouse();
  if (sp === 'fireplace') {
    const gain = Math.min(G.maxEnergy - G.energy, 10);
    if (gain > 0 && !G.warmedToday) { G.warmedToday = true; G.energy += gain; floatText(`+${gain}`, G.player.pos, 'energy'); }
    return UI.message('The fire crackles warmly. ' + (gain > 0 ? 'You feel a little more rested.' : 'Cozy.'));
  }
  if (sp === 'table') return UI.message('A little table with a vase of wildflowers. Hazel left them as a housewarming gift.');
}

// ------------------------------------------------------------------ cooking
const ingredientCount = key => key.startsWith('any:') ? ANY[key.slice(4)].reduce((a, id) => a + count(id), 0) : count(key);
export function canCook(r) { return Object.entries(r.needs).every(([k, v]) => ingredientCount(k) >= v); }
export function ingredientLabel(key) { return key.startsWith('any:') ? { veg: 'Any vegetable', fish: 'Any fish', berry: 'Any berries' }[key.slice(4)] : ITEMS[key].name; }
export function ingredientIcon(key) { return key.startsWith('any:') ? { veg: 'carrot', fish: 'fish_a', berry: 'strawberry' }[key.slice(4)] : key; }
export function cook(r) {
  if (!canCook(r)) { play('error'); return false; }
  for (const [k, v] of Object.entries(r.needs)) {
    if (k.startsWith('any:')) { let n = v; for (const id of ANY[k.slice(4)]) { const c = Math.min(n, count(id)); if (c) { removeItem(id, c); n -= c; } if (!n) break; } }
    else removeItem(k, v);
  }
  stat('cooked'); discover(r.id); gainXP('farming', 8);
  const p = G.player;
  p.pos.set(IO.x - 1.5, 0, IO.z - 1.45); p.dir.set(0, -1);
  play('sizzle', { vol: 0.8 });
  const steam = setInterval(() => burst({ x: IO.x - 1.6 + Math.random() * 0.3, y: 1.0, z: IO.z - 2.4 }, { n: 2, colors: ['#ffffff', '#e8eef4'], speed: 0.15, up: 0.7, gravity: -0.6, life: 1.2, size: 1.1 }), 90);
  p.startAction('cook', 1.5, 0.98, () => {
    clearInterval(steam);
    addItem(r.id, 1);
    p.showOff('item_' + r.id, 1.8);
    play('jingle', { vol: 0.5, rate: 1.3 }); play('sparkle', { vol: 0.5 });
    burst({ x: p.pos.x, y: 2.0, z: p.pos.z }, { n: 10, colors: ['#fff6b0', '#ffe066'], speed: 0.8, up: 1.5, gravity: 0, life: 0.9, size: 0.6, glow: true });
    UI.toast(`You cooked ${ITEMS[r.id].name}! 🍳`, 'quest');
  });
  return true;
}

// ------------------------------------------------------------------ notice board requests
function newRequest() {
  const season = seasonName();
  const crops = Object.entries(CROPS).filter(([, c]) => c.seasons.includes(season)).map(([, c]) => c.item);
  const early = G.year === 1 && G.season === 0 && G.day <= 4;
  const pool = (early ? ['wood', 'stone', 'fiber', 'fish_a', ...(G.day > 1 ? ['egg', 'egg'] : []), 'apple'] : [...crops, ...crops, 'egg', 'fish_a', 'perch', 'mushroom', 'apple', 'wood', 'stone']).filter(id => ITEMS[id]);
  if (!pool.length) return null;
  const item = pool[Math.floor(Math.random() * pool.length)];
  const qty = ['wood', 'stone', 'fiber'].includes(item) ? (early ? 10 : 20) + Math.floor(Math.random() * 10) : early ? 1 + Math.floor(Math.random() * 2) : ITEMS[item].sell > 150 ? 1 : 2 + Math.floor(Math.random() * 4);
  const npcs = Object.keys(NPCS);
  const npc = npcs[Math.floor(Math.random() * npcs.length)];
  return { npc, item, qty, reward: Math.round(ITEMS[item].sell * qty * 1.35 + 40), done: false };
}
export function deliverRequest() {
  const r = G.request;
  if (!r || r.done) return false;
  if (count(r.item) < r.qty) { play('error'); return false; }
  removeItem(r.item, r.qty);
  r.done = true;
  G.gold += r.reward; addFriend(r.npc, 80);
  stat('requests');
  play('coins'); play('jingle', { vol: 0.6 });
  UI.coinBurst(new THREE.Vector3(POS.board.x, 1.2, POS.board.z), 8);
  UI.toast(`Request complete! ${NPCS[r.npc].name} sends ${r.reward}g and a warm thank-you.`, 'quest');
  return true;
}

// ------------------------------------------------------------------ festival
export const isFestivalDay = () => G.day === FESTIVAL_DAY;
export const festivalName = () => FESTIVALS[G.season];
export const festivalOn = () => isFestivalDay() && G.minutes >= 9 * 60 && G.minutes < 17 * 60;
export function enterContest(slot = G.hot) {
  const s = G.inventory[slot];
  if (G.contestDone) return { line: "You've already entered this year's contest, dear. The ribbons are handed out!", ok: false };
  if (!s || !festInfo().types.includes(ITEMS[s.id].type)) return { line: `This contest is for ${festInfo().what}, dear!`, ok: false };
  const score = itemValue(s.id, s.q);
  const place = score >= 260 ? 1 : score >= 110 ? 2 : 3;
  const prize = [0, 1000, 450, 150][place];
  s.count--; if (s.count <= 0) G.inventory[slot] = null; UI.renderHotbar();
  G.contestDone = true; G.gold += prize;
  for (const id of Object.keys(NPCS)) addFriend(id, 40);
  play('levelup', { vol: 0.8 }); play('coins', { delay: 0.4 });
  UI.coinBurst(G.player.pos.clone().setY(1.5), 10);
  const shown = clone('item_' + (ITEMS[s.id].type === 'seed' ? 'seeds' : ITEMS[s.id].icon));
  shown.position.set(51.6, 0.8, 19.75); shown.scale.setScalar(1.5); G.festivalDeco && G.festivalDeco.add(shown);
  const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), new THREE.MeshStandardMaterial({ color: ['', '#3f6fd8', '#c0c6cc', '#cd7f32'][place], emissive: ['', '#3f6fd8', '#c0c6cc', '#cd7f32'][place], emissiveIntensity: 0.4 }));
  rib.rotation.x = Math.PI / 2; rib.position.set(51.6, 1.25, 19.6); G.festivalDeco && G.festivalDeco.add(rib);
  floatText(['', '🥇', '🥈', '🥉'][place], new THREE.Vector3(51.6, 0.8, 19.75), 'alert');
  return { ok: true, line: `${['', 'Magnificent! First place — the blue ribbon is yours!', 'Wonderful work! Second place!', 'A fine effort! Third place!'][place]} (Prize: ${prize}g, and the whole town is a little fonder of you.)` };
}

const INTERACT_SPECIALS = new Set(['barn', 'bin', 'door', 'stall', 'workshop', 'cottage', 'mail', 'sign', 'bench', 'board', 'junehouse', 'mine', 'woods', 'coop']);
/** a villager standing on (or right by) this tile, within reach of the player */
export function npcOnTile(x, z) {
  for (const n of G.npcs || []) {
    if (!n.visible || (G.indoors && !n.hosted)) continue;
    if (Math.hypot(n.pos.x - (x + 0.5), n.pos.z - (z + 0.5)) < 0.75 && n.pos.distanceTo(G.player.pos) < 2.4) return n;
  }
  return null;
}
export function isInteractable(x, z) { return !!npcOnTile(x, z) || interactableAt(x, z); }
function interactableAt(x, z) {
  if (G.indoors) return !!interiorSpecial(x, z);
  if (!inMap(x, z)) return false;
  const i = idx(x, z), o = T.obj[i];
  if (INTERACT_SPECIALS.has(T.special[i])) return true;
  if (T.special[i] === 'well' && selected() && selected().id === 'can') return true;
  if (isRipe(T.crop[i])) return true;
  if (o && (o.kind === 'forage' || o.kind === 'fruit')) return true;
  return false;
}
/** the faced/clicked tile if it is interactable, else the nearest interactable tile within reach */
function clearLine(x, z) {
  // no fences/walls between the player and the tile centre
  const p = G.player.pos, ex = x + 0.5, ez = z + 0.5;
  const n = Math.ceil(Math.hypot(ex - p.x, ez - p.z) / 0.2);
  for (let k = 1; k < n; k++) {
    const sx = p.x + (ex - p.x) * k / n, sz = p.z + (ez - p.z) * k / n;
    const tx = Math.floor(sx), tz = Math.floor(sz);
    if (tx === x && tz === z) continue;
    if (inMap(tx, tz) && (T.special[idx(tx, tz)] === 'fence' || (T.obj[idx(tx, tz)] && T.obj[idx(tx, tz)].kind === 'fence'))) return false;
  }
  return true;
}
export function resolveTarget(tx, tz) {
  if (interactableAt(tx, tz) && (G.indoors || clearLine(tx, tz))) return { x: tx, z: tz };
  const p = G.player.pos;
  let best = null, bd = 1.65;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = Math.floor(p.x) + dx, z = Math.floor(p.z) + dz;
    if (!interactableAt(x, z) || (!G.indoors && !clearLine(x, z))) continue;
    // distance from player to the tile's nearest edge
    const qx = Math.max(x, Math.min(x + 1, p.x)), qz = Math.max(z, Math.min(z + 1, p.z));
    const d = Math.hypot(p.x - qx, p.z - qz);
    if (d < bd) { bd = d; best = { x, z }; }
  }
  return best || { x: tx, z: tz };
}

const HUNT_N = 10;
const EGG_COLS = ['#ff7aa8', '#7ac8ff', '#ffd84a', '#9be36a', '#c89aff', '#ff9a4a'];
// every festival has its own hunt, contest category and opening speech
export const FEST_INFO = [
  { token: 'painted egg', tokens: 'painted eggs', icon: '🥚', contest: 'produce', types: ['crop', 'animal', 'forage'], what: 'your finest crop, egg or forage',
    speech: 'Welcome to the Blossom Fair! I\'ve hidden {n} painted eggs around town — find them all for a prize. And bring me your finest crop for the contest!' },
  { token: 'paper lantern', tokens: 'paper lanterns', icon: '🏮', contest: 'fishing', types: ['fish'], what: 'your biggest, finest fish',
    speech: 'Happy Midsummer! The wind scattered our {n} paper lanterns all over town — find them for a prize. And bring your best catch to the Fish-Off!' },
  { token: 'lucky pumpkin', tokens: 'lucky pumpkins', icon: '🎃', contest: 'harvest', types: ['crop'], what: 'your most impressive crop',
    speech: 'Welcome to the Harvest Fair! Pip has hidden {n} lucky pumpkins around town. And the Grand Harvest Contest awaits your best crop!' },
  { token: 'star ornament', tokens: 'star ornaments', icon: '⭐', contest: 'cooking', types: ['food'], what: 'your most delicious home-cooked dish',
    speech: 'Welcome to the Winter Starfest! Our {n} star ornaments are lost in the snow — find them for the tree. And bring your best dish to the Bake-Off!' },
];
export const festInfo = () => FEST_INFO[G.season];
function makeToken(k) {
  const s = G.season;
  if (s === 0) {
    const m = clone('item_egg');
    const mat = new THREE.MeshStandardMaterial({ color: EGG_COLS[k % EGG_COLS.length], roughness: 0.35, emissive: EGG_COLS[k % EGG_COLS.length], emissiveIntensity: 0.25 });
    m.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; } });
    m.scale.setScalar(1.6); return m;
  }
  if (s === 2) { const m = clone('item_pumpkin'); m.scale.setScalar(1.9); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); return m; }
  const g = new THREE.Group();
  if (s === 1) {
    const col = ['#ff5a4a', '#ffb84a', '#ff7ab8'][k % 3];
    const paper = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.6 }));
    paper.scale.set(1, 1.15, 1); paper.position.y = 0.2; paper.castShadow = true; g.add(paper);
    const capM = new THREE.MeshStandardMaterial({ color: '#3a2a1a' });
    for (const y of [0.02, 0.39]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), capM); cap.position.y = y; g.add(cap); }
    for (let r = 0; r < 4; r++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.006, 4, 20), capM); rib.position.y = 0.2; rib.rotation.y = r * Math.PI / 4; g.add(rib); }
  } else {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.09 : 0.22; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }),
      new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb020', emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.3 }));
    star.position.y = 0.3; star.castShadow = true; g.add(star);
  }
  return g;
}
function spawnHunt() {
  G.festTokens = [];
  const r = rng(G.day * 977 + G.season * 31 + G.year);
  let tries = 0;
  while (G.festTokens.length < HUNT_N && tries++ < 800) {
    const x = Math.floor(33 + r() * 20), z = Math.floor(9 + r() * 13);
    if (!inMap(x, z) || T.block[idx(x, z)] || T.obj[idx(x, z)] || T.ground[idx(x, z)] === 2) continue;
    if (G.festTokens.some(t => Math.abs(t.x - x) + Math.abs(t.z - z) < 3)) continue;
    const m = makeToken(G.festTokens.length);
    m.position.set(x + 0.3 + r() * 0.4, 0.02, z + 0.3 + r() * 0.4);
    if ((G.festFoundKeys || []).includes(`${x},${z}`)) continue;
    G.scene.add(m);
    G.festTokens.push({ m, x, z, ph: r() * 6 });
  }
}
function clearHunt() { for (const t of G.festTokens || []) G.scene.remove(t.m); G.festTokens = []; }
export function danceWithFelix() {
  const p = G.player;
  if (G.dancedToday) return { line: "Ha! My feet need a rest. Maybe later, partner!" };
  G.dancedToday = true;
  for (const id of Object.keys(NPCS)) addFriend(id, 25);
  setTimeout(() => {
    p.startAction('dance', 4.5, 9, null);
    play('jingle', { vol: 0.6 });
    for (const n of G.npcs) if (n.visible) n.emote('♪');
    const conf = setInterval(() => burst({ x: p.pos.x, y: 2.2, z: p.pos.z }, { n: 6, colors: ['#ff7aa8', '#7ac8ff', '#ffd84a', '#9be36a'], speed: 1.4, up: 2, gravity: 2, life: 1.4, size: 0.6, shape: 'leaf' }), 400);
    setTimeout(() => clearInterval(conf), 4400);
  }, 250);
  return { line: "Yes! Let's go — one, two, three, spin! (The whole square claps along.)" };
}
export function nearToken() { return (G.festTokens || []).find(t => !t.grab && Math.hypot(t.m.position.x - G.player.pos.x, t.m.position.z - G.player.pos.z) < 1.35) || null; }
export const huntStatus = () => festivalOn() ? { found: G.festFound || 0, total: HUNT_N } : null;
export function updateFestival(dt) {
  const on = festivalOn();
  if (isFestivalDay() && G.minutes >= 16.5 * 60 && G.minutes < 17 * 60 && !G.closingDone && !G.indoors && Math.hypot(G.player.pos.x - POS.fountain.x, G.player.pos.z - POS.fountain.z) < 14) {
    G.closingDone = true;
    play('confetti', { vol: 0.8 }); play('fanfare', { vol: 0.6, delay: 0.5 });
    UI.toast(`🎉 June: "Thank you all for a wonderful ${festivalName()}! See you next season!"`, 'quest');
    for (let k = 0; k < 6; k++) setTimeout(() => {
      const x = POS.fountain.x + (Math.random() - 0.5) * 8, z = POS.fountain.z + (Math.random() - 0.5) * 6;
      burst({ x, y: 3.5, z }, { n: 26, colors: ['#ff7aa8', '#7ac8ff', '#ffd84a', '#9be36a', '#c89aff'], speed: 2.6, up: 2.5, gravity: 2.2, life: 2.2, size: 0.7, shape: 'leaf' });
      burst({ x, y: 3.5, z }, { n: 12, colors: ['#fff6b0', '#ffd84a'], speed: 2, up: 1.5, gravity: 1, life: 1, size: 0.5, glow: true });
    }, k * 350);
    for (const n of G.npcs) if (n.visible) n.emote('🎉');
  }
  if (!on) { if (G.festTokens && G.festTokens.length) clearHunt(); return; }
  if (!G.festTokens || (!G.festTokens.length && !G.huntDone && G.festFound < HUNT_N)) { if (!G.festSpawned) { G.festSpawned = true; spawnHunt(); } }
  for (let k = (G.festTokens || []).length - 1; k >= 0; k--) {
    const t = G.festTokens[k];
    t.m.rotation.y += dt * 1.5; t.m.position.y = 0.05 + Math.abs(Math.sin(G.t * 2 + t.ph)) * 0.08;
    if (t.grab) {
      G.scene.remove(t.m); G.festTokens.splice(k, 1);
      G.festFound = (G.festFound || 0) + 1; (G.festFoundKeys || (G.festFoundKeys = [])).push(`${t.x},${t.z}`);
      play('sparkle', { vol: 0.7 }); play('pickup', { vol: 0.5, rate: 1.3 });
      burst(t.m.position, { n: 14, colors: EGG_COLS, speed: 1.4, up: 3, life: 0.7 });
      if (G.festFound >= HUNT_N) {
        G.huntDone = true; G.gold += 500; for (const id of Object.keys(NPCS)) addFriend(id, 30);
        play('levelup'); UI.coinBurst(G.player.pos.clone().setY(1.5), 10);
        UI.toast(`${festInfo().icon} You found every ${festInfo().token}! June awards you 500g!`, 'quest');
      } else UI.toast(`${festInfo().icon} ${festInfo().token[0].toUpperCase() + festInfo().token.slice(1)} found! ${G.festFound}/${HUNT_N}`, '');
    }
  }
  // opening ceremony the first time you arrive at the square
  const june = G.npcs.find(n => n.id === 'june');
  const juneNear = june && june.visible && june.pos.distanceTo(G.player.pos) < 6.5 && Math.hypot(june.pos.x - june.festSlot.x, june.pos.z - june.festSlot.z) < 0.6;
  if (!G.festSpeech && !G.ui && !G.indoors && !G.player.busy && juneNear) {
    G.festSpeech = true; G.ceremony = true;
    play('fanfare', { vol: 0.8 });
    G.player.faceToward(june.pos.x, june.pos.z);
    for (const n of G.npcs) if (n.visible) n.emote('🎉');
    UI.openNPC('june', `${['Good morning, everyone!', 'Gather round, friends!', 'Hello, hello, everybody!', 'Bundle up and gather close!'][G.season]} ${festInfo().speech.replace('{n}', HUNT_N)}`, '🎉 ' + festivalName());
  }
}

/** returns a short label describing what interact would do (for hints) */
/** the villager hosting this room, if the player is facing / next to them */
function roomHost(tx, tz) {
  if (!isRoom(G.room)) return null;
  const hn = G.npcs.find(n => n.hosted && n.visible);
  if (!hn) return null;
  const d = hn.pos.distanceTo(G.player.pos);
  if (d < 1.0 || (d < 1.7 && Math.floor(hn.pos.x) === tx && Math.floor(hn.pos.z) === tz) || (d < 1.7 && !interiorSpecial(tx, tz))) return hn;
  return null;
}
export function describeTarget(tx, tz) {
  if (G.player.busy) return null;
  { const on = npcOnTile(tx, tz); if (on) return `Talk to ${NPCS[on.id].name}`; }
  { const hn = roomHost(tx, tz); if (hn) return `Talk to ${NPCS[hn.id].name}`; }
  ({ x: tx, z: tz } = resolveTarget(tx, tz));
  if (G.indoors) return interiorLabel(interiorSpecial(tx, tz));
  if (!inMap(tx, tz)) return null;
  const i = idx(tx, tz), sp = T.special[i], o = T.obj[i], c = T.crop[i];
  if (nearToken()) return `Pick up ${festInfo().token}`;
  const npc = nearbyNPC(1.25);
  if (npc) return `Talk to ${NPCS[npc.id].name}`;
  if (c && isRipe(c)) return `Harvest ${ITEMS[CROPS[c.type].item].name}`;
  if (o && o.kind === 'forage') return `Pick up ${ITEMS[o.item].name}`;
  if (o && o.kind === 'fruit' && o.ripe) return 'Shake tree';
  if (sp === 'bin') return selected() && ITEMS[selected().id].sell && ITEMS[selected().id].type !== 'tool' ? `Ship ${ITEMS[selected().id].name}` : 'Shipping Bin';
  if (sp === 'door') return 'Enter house';
  if (sp === 'board') return 'Notice board';
  if (sp === 'mine') return 'Enter the mine';
  if (sp === 'woods') return 'Whispering Woods';
  if (nearbyCow()) return (G.milked || {})[G.cowList.indexOf(nearbyCow())] ? 'Pet the cow' : 'Milk the cow';
  if (sp === 'barn') return 'Barn';
  if (sp === 'coop' && !nearbyChicken()) return 'Chicken coop';
  if (sp === 'junehouse') return ROOMS.junehouse.open(hour()) ? "Visit Mayor June's house" : "Mayor June's house";
  if (sp === 'cottage') return ROOMS.cottage.open(hour()) ? "Visit Pip's cottage" : "Pip's cottage";
  if (sp === 'stall') { const hz = G.npcs.find(n => n.id === 'hazel'); return hz && hz.visible ? "Hazel's Market" : 'Market (closed)'; }
  if (sp === 'workshop') return ROOMS.workshop.open(hour()) ? "Enter Mira's Workshop" : "Mira's Workshop";
  if (sp === 'cottage') return 'Knock on door';
  if (sp === 'mail') return 'Mailbox';
  if (sp === 'sign') return 'Read sign';
  if (sp === 'bench') return 'Sit and rest';
  if (sp === 'well' && selected() && selected().id === 'can') return 'Refill can';
  if (nearbyChicken()) return 'Pet chicken';
  if (nearbyCat()) return 'Pet the cat';
  return null;
}
function nearbyCat() { return G.cat && !G.indoors && G.cat.pos.distanceTo(G.player.pos) < 1.4 ? G.cat : null; }

export function interact(tx, tz, fromPrimary = false) {
  const p = G.player;
  if (p.busy || G.ui) return;
  { const on = npcOnTile(tx, tz); if (on) { p.faceToward(on.pos.x, on.pos.z); return UI.openNPC(on.id); } }
  { const hn = roomHost(tx, tz); if (hn) { p.faceToward(hn.pos.x, hn.pos.z); return UI.openNPC(hn.id); } }
  ({ x: tx, z: tz } = resolveTarget(tx, tz));
  if (G.indoors) {
    const isp = interiorSpecial(tx, tz);
    if (isp && G.room === 'woods') return woodsInteract(isp, tx, tz);
    if (isRoom(G.room)) { if (isp) return roomInteract(isp); return; }
    if (isp) return interiorInteract(isp);
    const s0 = selected();
    if (s0 && ITEMS[s0.id].energy) return UI.confirm(`Eat ${ITEMS[s0.id].name}? (+${ITEMS[s0.id].energy} energy)`, ok => { if (ok) eat(); });
    return;
  }
  const i = inMap(tx, tz) ? idx(tx, tz) : -1;
  const sp = i >= 0 ? T.special[i] : null, o = i >= 0 ? T.obj[i] : null, c = i >= 0 ? T.crop[i] : null;
  const s = selected();
  const tok = nearToken();
  if (tok) { p.faceToward(tok.m.position.x, tok.m.position.z); p.startAction('pick', 0.4, 0.2, () => { tok.grab = true; }); return; }
  const npc = nearbyNPC(1.25);
  if (npc && !(sp && INTERACT_SPECIALS.has(sp))) { p.faceToward(npc.pos.x, npc.pos.z); return UI.openNPC(npc.id); }
  if (c && isRipe(c)) { p.faceToward(tx + 0.5, tz + 0.5); return harvest(tx, tz); }
  if (o && o.kind === 'forage') {
    p.startAction('pick', 0.3, 0.4, () => {
      removeObj(tx, tz); collect(o.item, level('foraging') >= 4 && Math.random() < 0.3 ? 1 : 0);
      if (o.item === 'egg') stat('eggs');
      gainXP('foraging', o.item === 'egg' ? 3 : 7); discover(o.item);
    });
    return;
  }
  if (o && o.kind === 'fruit') {
    shake(o.mesh, 0.1);
    play('treefall', { vol: 0.25, rate: 1.8 });
    if (o.ripe) { o.ripe = false; if (o.apples) o.apples.visible = false; dropItem('apple', 1 + Math.floor(Math.random() * 3), tileCenter(tx, tz, 2), id => { collect(id); discover(id); }); gainXP('foraging', 5); }
    burst({ x: tx + 0.5, y: 2.4, z: tz + 0.5 }, { n: 6, colors: ['#5f9e3c', '#7cbf4a'], speed: 1, up: 0.3, gravity: 1.5, life: 1.6, shape: 'leaf', size: 1.3 });
    return;
  }
  if (sp === 'bin') { openLid(); return UI.openBin(); }
  if (sp === 'junehouse') return enterRoom('junehouse');
  if (sp === 'junehouse_old') { play('door', { vol: 0.4, rate: 1.2 }); return UI.message(hour() >= 17 || hour() < 8.5 ? 'A warm light glows through the curtains. You hear a kettle whistling inside.' : 'A brass plaque reads: <b>Hollowbrook Mayor\'s Office</b>. June is out and about in town.'); }
  if (sp === 'door') return enterHouse();
  if (sp === 'board') { play('page', { vol: 0.6 }); return UI.openBoard(); }
  if (sp === 'mine') return enterMine();
  if (sp === 'woods') return enterWoods();
  if (sp === 'barn' && !nearbyCow()) { play('moo', { vol: 0.5 }); return UI.message(`<b>The Red Barn</b><br>Your two cows live here. ${G.minutes < 19 * 60 && G.minutes >= 6.5 * 60 ? 'They graze in the paddock by day — milk each one once a day.' : 'They are asleep in the hay. Shh!'}<br><span class="muted">Milk makes cheese and custard at your stove.</span>`); }
  if (sp === 'coop' && !nearbyChicken()) {
    const awake = G.minutes < 19 * 60 && G.minutes >= 6 * 60 + 20;
    play('chicken', { vol: 0.6 });
    return UI.message(`<b>Chicken Coop</b><br>${G.chickens} happy hen${G.chickens > 1 ? 's' : ''} live here. ${awake ? 'They wander the pen by day and lay an egg each morning in front of the coop.' : 'They are all tucked up asleep inside. Shhh!'}<br><span class="muted">Pet them daily to keep them happy. Hazel sells more hens.</span>`);
  }
  if (sp === 'stall') {
    const hz = G.npcs.find(n => n.id === 'hazel');
    if (hz && hz.visible) return UI.openNPC('hazel');
    return UI.message("A little chalkboard reads: <b>Hazel's Market</b> — Open 8am to 6pm daily.");
  }
  if (sp === 'workshop') return enterRoom('workshop');
  if (sp === 'cottage') return enterRoom('cottage');
  if (sp === 'mail') return UI.openMail();
  if (sp === 'sign') return UI.message('<b>Hollowbrook</b><br>← Farm &nbsp;·&nbsp; Market ↑ &nbsp;·&nbsp; Town square ↓<br><i>"Grow slow, live well."</i>');
  if (sp === 'bench') {
    const gain = Math.min(G.maxEnergy - G.energy, 15);
    if (gain > 0 && !G.restedToday) { G.restedToday = true; G.energy += gain; floatText(`+${gain}`, p.pos, 'energy'); play('sparkle', { vol: 0.3 }); }
    return UI.message('You sit for a while and listen to the fountain. ' + (gain > 0 ? 'You feel a little rested.' : 'Lovely.'));
  }
  if (sp === 'well' && s && s.id === 'can') return useTool('can', tx, tz);
  const cw = nearbyCow();
  if (cw) {
    p.faceToward(cw.pos.x, cw.pos.z);
    const k = G.cowList.indexOf(cw);
    G.milked = G.milked || {};
    if (!G.milked[k]) {
      p.startAction('pick', 0.9, 0.5, () => {
        G.milked[k] = true; cw.happy = 0.8; cw.wait = 2; cw.target = null;
        play('milk', { vol: 0.7 }); play('moo', { vol: 0.5, delay: 0.4 });
        const q = level('farming') >= 4 && Math.random() < 0.3 ? 1 : 0;
        addItem('milk', 1, false, q); discover('milk'); stat('milked'); gainXP('farming', 6);
      });
    } else {
      p.startAction('pet', 0.6, 0.3, () => { cw.happy = 0.8; play('moo', { vol: 0.4, rate: 1.1 }); floatText('♥', cw.pos.clone().setY(1.2), 'heart'); });
    }
    return;
  }
  const ch = nearbyChicken();
  if (ch) {
    p.faceToward(ch.pos.x, ch.pos.z);
    p.startAction('pet', 0.5, 0.3, () => {
      play('chicken', { vol: 0.7, rate: 1.1 });
      ch.happy = 0.8; ch.wait = 1.5; ch.target = null;
      floatText('♥', ch.pos.clone().setY(0.2), 'heart');
      if (!G.pettedToday) { G.pettedToday = true; stat('pets'); }
    });
    return;
  }
  const cat = nearbyCat();
  if (cat) {
    p.faceToward(cat.pos.x, cat.pos.z);
    p.startAction('pet', 0.6, 0.3, () => {
      play('purr', { vol: 0.7 }); play('meow', { vol: 0.5, delay: 0.5 });
      cat.happy = 1; cat.sleep = 0; cat.wait = 3; cat.target = null;
      floatText('♥', cat.pos.clone().setY(0.4), 'heart');
    });
    return;
  }
  if (s && ITEMS[s.id].energy && fromPrimary !== 'auto') return UI.confirm(`Eat ${ITEMS[s.id].name}? (+${ITEMS[s.id].energy} energy)`, ok => { if (ok) eat(); });
}

function eat() {
  const s = selected(); if (!s) return;
  const e = Math.round(ITEMS[s.id].energy * (1 + (s.q || 0) * 0.4));
  G.player.setCarry(null);
  G.player.startAction('eat', 0.9, 0.2, () => {
    play('eat');
    G.energy = Math.min(G.maxEnergy, G.energy + e);
    floatText(`+${e}`, G.player.pos, 'energy');
    consumeSelected(1); UI.renderHUD();
  });
}

export function shipSlot(i, n) {
  const s = G.inventory[i];
  if (!s || ITEMS[s.id].type === 'tool' || !ITEMS[s.id].sell) { play('error'); return false; }
  n = Math.min(n || s.count, s.count);
  const e = G.shipped.find(x => x.id === s.id && (x.q || 0) === (s.q || 0));
  if (e) e.count += n; else G.shipped.push({ id: s.id, count: n, q: s.q || 0 });
  G.lastShip = { id: s.id, count: n, q: s.q || 0 };
  stat('shipped', n);
  play('coins', { vol: 0.5 }); play('pickup', { vol: 0.4, rate: 0.8 });
  discover(s.id);
  UI.coinBurst(new THREE.Vector3(POS.bin.x, 1, POS.bin.z), 3);
  s.count -= n; if (s.count <= 0) G.inventory[i] = null;
  UI.renderHotbar();
  return true;
}
export function takeBackLast() {
  const l = G.lastShip; if (!l) return false;
  const e = G.shipped.find(x => x.id === l.id && (x.q || 0) === l.q);
  if (!e) return false;
  const n = Math.min(e.count, l.count);
  e.count -= n; if (e.count <= 0) G.shipped.splice(G.shipped.indexOf(e), 1);
  G.stats.shipped = Math.max(0, (G.stats.shipped || 0) - n);
  addItem(l.id, n, true, l.q);
  G.lastShip = null; play('pickup');
  return true;
}
export const shippedTotal = () => G.shipped.reduce((a, x) => a + itemValue(x.id, x.q) * x.count, 0);
function ship() {
  const s = selected();
  if (!s || ITEMS[s.id].type === 'tool' || !ITEMS[s.id].sell) {
    const total = G.shipped.reduce((a, x) => a + itemValue(x.id, x.q) * x.count, 0);
    openLid();
    return UI.message(total ? `The shipping bin holds items worth <b>${total}g</b>. They'll be collected overnight.` : 'Hold an item and use the bin to ship it. Shipments are paid overnight.');
  }
  const e = G.shipped.find(x => x.id === s.id && (x.q || 0) === (s.q || 0));
  if (e) e.count += s.count; else G.shipped.push({ id: s.id, count: s.count, q: s.q || 0 });
  stat('shipped', s.count);
  const v = itemValue(s.id, s.q) * s.count;
  floatText(`+${v}g`, new THREE.Vector3(POS.bin.x, 0.6, POS.bin.z), 'gold');
  openLid();
  play('coins', { vol: 0.6, delay: 0.15 });
  discover(s.id);
  // item flies into the bin
  const m = clone('item_' + (ITEMS[s.id].type === 'seed' ? 'seeds' : ITEMS[s.id].icon));
  m.position.set(G.player.pos.x, 1.6, G.player.pos.z); G.scene.add(m);
  const t0 = performance.now(), from = m.position.clone(), to = new THREE.Vector3(POS.bin.x, 0.9, POS.bin.z);
  const fly = () => { const t = Math.min(1, (performance.now() - t0) / 350); m.position.lerpVectors(from, to, t); m.position.y += Math.sin(t * Math.PI) * 0.8; m.scale.setScalar(1.2 - t * 0.6); if (t < 1) requestAnimationFrame(fly); else G.scene.remove(m); };
  fly();
  UI.coinBurst(new THREE.Vector3(POS.bin.x, 1, POS.bin.z), 5);
  G.inventory[G.hot] = null;
  UI.renderHotbar();
}
function openLid() {
  const lid = G.binLid; if (!lid) return;
  play('binlid', { vol: 0.5 });
  const t0 = performance.now();
  const f = () => { const t = (performance.now() - t0) / 900; lid.rotation.x = -Math.sin(Math.min(1, t) * Math.PI) * 1.15; if (t < 1) requestAnimationFrame(f); else lid.rotation.x = 0; };
  f();
}

// ------------------------------------------------------------------ fishing
let fishing = null; // {state, t, bobber, line, tx, tz}
function startCast() {
  const p = G.player;
  const a0 = Math.atan2(p.dir.x, p.dir.y);
  let spot = null;
  // forgiving aim: try straight ahead first, then fan out to either side
  for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
    const a = a0 + off;
    for (let d = 1.2; d <= 5.5; d += 0.5) {
      const x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      const wet = G.room === 'woods' ? woodsWater(x, z) && woodsWater(x + 0.3, z) && woodsWater(x - 0.3, z) : !G.indoors && inPond(x, z, -0.6) && !(G.lilies || []).some(l => Math.hypot(l.x - x, l.z - z) < 0.6);
      if (wet) { spot = new THREE.Vector3(x, 0.06, z); if (d >= 3.2 || G.room === 'woods') break; }
    }
    if (spot) { if (off) p.faceToward(spot.x, spot.z); break; }
  }
  if (spot && G.season === 3 && G.room !== 'woods') { play('ice', { vol: 0.7 }); UI.hint('The pond is frozen solid! The stream in the Whispering Woods still runs.'); return; }
  if (!spot) { UI.hint(G.room === 'woods' ? 'Face the stream to cast your line.' : 'Face the pond to cast your line.'); return; }
  if (!spend(3)) return;
  p.startAction('cast', 0.7, 0.55, () => {
    play('cast');
    const bob = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: '#e0412f' }));
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    bob.add(top); bob.add(bot); bob.position.copy(spot);
    G.scene.add(bob);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#f5f5f5', transparent: true, opacity: 0.7 }));
    G.scene.add(line);
    const h = hour();
    const onDock = isDock(Math.floor(p.pos.x), Math.floor(p.pos.z));
    const wait = (1.8 + Math.random() * 5) * (G.weather === 'rain' ? 0.6 : 1) * (h > 17 ? 0.8 : 1) * (onDock ? 0.65 : 1);
    fishing = { state: 'wait', t: 0, wait, bob, line, spot, nibble: 0 };
    UI.ripple(spot);
    burst(spot, { n: 10, color: '#cfe8ff', speed: 0.9, up: 1.5, life: 0.4, size: 0.5 });
    p.action = { type: 'fish', t: 0, dur: 1, hitAt: 2, hit: true };
    p.setHeldTool('tool_rod');
  }, 'tool_rod');
}

export function updateFishing(dt) {
  if (!fishing) return;
  const f = fishing, p = G.player;
  f.t += dt;
  const tip = new THREE.Vector3(Math.sin(p.rig.root.rotation.y) * 1.2, 1.7, Math.cos(p.rig.root.rotation.y) * 1.2).add(p.pos);
  if (p.held) { p.held.updateMatrixWorld(true); const rodTip = new THREE.Vector3(0, 1.1, 0); p.held.children[0].localToWorld(rodTip); tip.copy(rodTip); }
  const pts = f.line.geometry.attributes.position;
  pts.setXYZ(0, tip.x, tip.y, tip.z); pts.setXYZ(1, f.bob.position.x, f.bob.position.y + 0.05, f.bob.position.z); pts.needsUpdate = true;
  f.bob.position.y = 0.06 + Math.sin(G.t * 3) * 0.02;
  if (f.state === 'wait') {
    f.nibble -= dt;
    if (f.nibble <= 0 && f.t < f.wait - 0.6) { f.nibble = 0.8 + Math.random() * 1.5; f.bob.position.y -= 0.03; UI.ripple(f.spot, 0.5); }
    if (f.t > f.wait) {
      f.state = 'bite'; f.t = 0; play('bite'); floatText('!', p.pos, 'alert'); UI.ripple(f.spot, 1.4);
      burst(f.spot, { n: 8, color: '#cfe8ff', speed: 0.7, up: 1.2, life: 0.4, size: 0.5 });
    }
  }
  if (f.state === 'bite') {
    f.bob.position.y = 0.0 - Math.abs(Math.sin(G.t * 18)) * 0.06;
    if (f.t > 1.2) { endFishing(); UI.toast('It got away… click as soon as you see the "!"', ''); }
  }
}
function pickFish() {
  const h = hour(), rain = G.weather === 'rain', season = seasonName();
  if (G.room === 'woods') {
    const RIVER = [{ id: 'trout', weight: season === 'winter' ? 10 : 40, difficulty: 0.55 }, { id: 'perch', weight: 30, difficulty: 0.4 }, { id: 'catfish', weight: rain ? 40 : 12, difficulty: 0.75 }, { id: 'fish_a', weight: 15, difficulty: 0.3 },
      { id: 'pike', weight: season === 'spring' || season === 'fall' ? 18 : 0, difficulty: 0.7 }, { id: 'icefish', weight: season === 'winter' ? 40 : 0, difficulty: 0.55 }].filter(x => x.weight > 0);
    let t2 = RIVER.reduce((a, x) => a + x.weight, 0), r2 = Math.random() * t2;
    for (const x of RIVER) { r2 -= x.weight; if (r2 <= 0) return x; }
    return RIVER[0];
  }
  const dockBoost = isDock(Math.floor(G.player.pos.x), Math.floor(G.player.pos.z));
  const pool = FISH_TABLE.map(x => dockBoost && x.id === 'koi' ? { ...x, weight: x.weight * 3, hours: [17, 26] } : x).filter(x => (!x.hours || (h >= x.hours[0] && h < x.hours[1])) && (!x.rain || rain) && (!x.seasons || x.seasons.includes(season)));
  let tot = pool.reduce((a, x) => a + x.weight, 0), r = Math.random() * tot;
  for (const x of pool) { r -= x.weight; if (r <= 0) return x; }
  return pool[0];
}
function fishClick() {
  const f = fishing;
  if (!f) return;
  if (f.state === 'wait') { endFishing(); return; }
  if (f.state === 'bite') {
    f.state = 'game';
    const pick = pickFish();
    G.player.action.reel = true;
    musicDuck(0.4);
    UI.startFishing(pick, level('fishing'), (ok, perfect) => {
      musicDuck(1);
      const spot = f.spot.clone();
      endFishing();
      if (ok) {
        play('catch'); play('splash', { vol: 0.5 });
        UI.ripple(spot, 1.6);
        burst(spot, { n: 20, color: '#cfe8ff', speed: 1.5, up: 3, life: 0.6 });
        const fl = level('fishing');
        const q = perfect ? 2 : Math.random() < 0.15 + fl * 0.05 ? 1 : 0;
        dropItem(pick.id, 1, spot.setY(0.4), id => collect(id, q), q);
        stat('fish');
        gainXP('fishing', Math.round(12 + pick.difficulty * 35 + (perfect ? 10 : 0)));
        discover(pick.id);
        UI.toast(`You caught a ${q ? QUALITY[q].name + ' ' : ''}${ITEMS[pick.id].name}!${perfect ? ' Perfect catch!' : ''}`, 'quest');
      } else UI.toast('The fish slipped away…', '');
    });
  }
}
function endFishing() {
  if (!fishing) return;
  G.scene.remove(fishing.bob); G.scene.remove(fishing.line);
  fishing = null;
  G.player.endAction();
}
export const isFishing = () => !!fishing;

// ------------------------------------------------------------------ crafting & shops
export function canCraft(r) { return Object.entries(r.needs).every(([k, v]) => count(k) >= v) && (!r.skill || level(r.skill[0]) >= r.skill[1]); }
export function craft(r) {
  if (!canCraft(r)) { play('error'); return false; }
  for (const [k, v] of Object.entries(r.needs)) removeItem(k, v);
  addItem(r.id, r.count);
  play('jingle', { vol: 0.5, rate: 1.2 });
  if (r.id === 'sprinkler') stat('craftSprinkler');
  return true;
}
export function buy(id, price, qty = 1) {
  const cost = price * qty;
  if (G.gold < cost) { play('error'); UI.toast("You can't afford that.", 'warn'); return false; }
  if (id === 'chicken') {
    const max = G.upgrades.coop2 ? 10 : 6;
    if (G.chickens >= max) { UI.toast(G.upgrades.coop2 ? 'The coop is full!' : 'The coop is full! Mira could extend it.', 'warn'); play('error'); return false; }
    G.gold -= cost; G.chickens++; spawnChickens(); play('chicken'); play('coins');
    UI.toast('A new hen has moved into your coop!', 'quest'); return true;
  }
  const left = addItem(id, qty, true);
  if (left === qty) return false;
  G.gold -= price * (qty - left);
  play('coins', { vol: 0.6 });
  UI.renderHUD();
  return true;
}
const TIMED = new Set(['can2', 'axe2', 'pick2', 'hoe2', 'pick3', 'axe3', 'can3', 'barn']);
export const upgradePending = id => (G.upgradesPending || {})[id] || 0;
export const miraBusy = () => Object.keys(G.upgradesPending || {}).length > 0;
export function canUpgrade(u) { return !G.upgrades[u.id] && !upgradePending(u.id) && !(TIMED.has(u.id) && miraBusy()) && (!u.requires || G.upgrades[u.requires]) && G.gold >= u.price && Object.entries(u.needs || {}).every(([k, v]) => count(k) >= v); }
export function buyUpgrade(u) {
  if (G.upgrades[u.id]) return false;
  if (!canUpgrade(u)) { play('error'); UI.toast('You need more gold or materials.', 'warn'); return false; }
  G.gold -= u.price;
  for (const [k, v] of Object.entries(u.needs || {})) removeItem(k, v);
  if (TIMED.has(u.id)) {
    (G.upgradesPending || (G.upgradesPending = {}))[u.id] = 2;
    play('coins', { vol: 0.5 }); play('pickaxe', { vol: 0.5, rate: 0.8, delay: 0.3 });
    UI.toast(`Mira gets to work on your ${u.name}. "Come back in two days!"`, 'quest');
    return true;
  }
  G.upgrades[u.id] = true;
  applyUpgrades();
  if (u.id !== 'backpack' && u.id !== 'coop2') stat('upgrades');
  play('levelup', { vol: 0.7 }); play('coins', { vol: 0.5 });
  UI.toast(`${u.name} acquired!`, 'quest');
  return true;
}
function applyUpgrades() {
  G.waterMax = G.upgrades.can3 ? 160 : G.upgrades.can2 ? 80 : 40;
  G.invSize = G.upgrades.backpack ? 40 : 30;
}
export function sell(slotIndex) {
  const s = G.inventory[slotIndex];
  if (!s || ITEMS[s.id].type === 'tool' || !ITEMS[s.id].sell) { play('error'); return; }
  const v = itemValue(s.id, s.q) * s.count;
  G.gold += v; stat('earned', v);
  discover(s.id);
  G.inventory[slotIndex] = null;
  play('coins', { vol: 0.6 });
  UI.renderHotbar(); UI.renderHUD();
}

// ------------------------------------------------------------------ friendship
export const hearts = id => Math.floor((G.friendship[id] || 0) / 250);
export const isBirthday = id => NPCS[id].birthday[0] === G.season && NPCS[id].birthday[1] === G.day;
export function addFriend(id, v) {
  G.friendship[id] = Math.max(0, Math.min(2500, (G.friendship[id] || 0) + v));
  stat('maxHearts', Math.max(...Object.keys(G.friendship).map(hearts)), true);
}
export function giveGift(id, slot = G.hot) {
  const s = G.inventory[slot];
  const npc = NPCS[id];
  if (!s || ITEMS[s.id].type === 'tool') return { line: "Hold an item in your hands to offer it as a gift.", ok: false };
  if (G.giftedToday[id]) return { line: `${npc.name} has already received a gift from you today.`, ok: false };
  let line = npc.neutralLine, v = 30, mood = 'neutral';
  if (npc.loves.includes(s.id)) { line = npc.loveLine; v = 120; mood = 'love'; G.knownLoves[id] = [...new Set([...(G.knownLoves[id] || []), s.id])]; }
  else if (npc.likes.includes(s.id)) { line = npc.likeLine; v = 60; mood = 'like'; }
  else if (npc.dislikes.includes(s.id)) { line = npc.dislikeLine; v = -30; mood = 'dislike'; }
  line = giftLine(id, s.id, ITEMS[s.id], mood) || line;
  if (v > 0) v = Math.round(v * (1 + (s.q || 0) * 0.15));
  if (isBirthday(id)) { v *= 8; line = (mood === 'dislike' ? line : line + " And on my birthday, too!"); }
  G.giftedToday[id] = true;
  addFriend(id, v);
  s.count--; if (s.count <= 0) G.inventory[slot] = null; UI.renderHotbar();
  play(mood === 'dislike' ? 'error' : 'jingle', { vol: 0.6, rate: mood === 'love' ? 1.15 : 1 });
  const n = G.npcs.find(x => x.id === id);
  if (n) n.emote(mood === 'love' ? '💖' : mood === 'like' ? '♥' : mood === 'dislike' ? '💢' : '…');
  return { line, ok: true, mood };
}
// ------------------------------------------------------------------ valley projects (long-term goal)
export const canFund = pr => !(G.projects || {})[pr.id] && G.gold >= pr.gold && Object.entries(pr.needs).every(([k, v]) => count(k) >= v);
export function fundProject(id) {
  const pr = PROJECTS.find(x => x.id === id);
  if (!pr || !canFund(pr)) { play('error'); return false; }
  G.gold -= pr.gold;
  for (const [k, v] of Object.entries(pr.needs)) removeItem(k, v);
  (G.projects || (G.projects = {}))[id] = true;
  applyProjects(); buildBarn(); if (id === 'orchard') plantOrchard();
  addFriend(pr.by, 120); for (const n of Object.keys(NPCS)) addFriend(n, 25);
  stat('projects');
  play('fanfare', { vol: 0.7 }); play('confetti', { vol: 0.7, delay: 0.3 });
  for (const n of G.npcs) if (n.visible) n.emote('🎉');
  const done = PROJECTS.filter(x => G.projects[x.id]).length;
  UI.toast(`${pr.icon} ${pr.name} is complete! The whole town is talking about it.`, 'quest');
  if (done === PROJECTS.length && !G.valleyRestored) {
    G.valleyRestored = true; G.gold += 3000;
    setTimeout(() => { play('levelup'); UI.message(`<b>🌄 Hollowbrook Restored!</b><br>Every project is finished. The orchard blooms, lanterns glow in the fountain, boats bob at the dock and music drifts from the bandstand every evening.<br><br>June has declared a valley holiday in your honour — and sent <b>3,000g</b> from the town purse.<br><i>"Odell would be so proud, ${G.farmerName || 'dear'}."</i>`); }, 1200);
  }
  return true;
}
/** a pending heart event, if any */
export function heartEvent(id) {
  const ev = NPCS[id].events || {};
  for (const h of [1, 2, 4, 6, 8, 10]) if (hearts(id) >= h && (ev[h] || (SCENES[id] || {})[h]) && !G.heartEvents[id + h]) return { h, ...(ev[h] || {}) };
  return null;
}
export function claimHeartEvent(id, e) {
  G.heartEvents[id + e.h] = true;
  if (e.gift) addItem(e.gift[0], e.gift[1]);
  if (e.xp) gainXP(e.xp[0], e.xp[1]);
  if (e.energy) { G.maxEnergy += e.energy; G.energy += e.energy; }
  if (e.gold) { G.gold += e.gold; UI.coinBurst(G.player.pos.clone().setY(1.5), 10); }
  if (e.restore) { G.energy = Math.min(G.maxEnergy, G.energy + e.restore); }
  play('levelup', { vol: 0.6, rate: 1.1 });
}
export function talkLine(id, again = false) {
  const npc = NPCS[id];
  if (!G.met[id] && npc.intro && !again) {
    G.met[id] = true; stat('metAll', Object.keys(G.met).length, true);
    if (!G.talkedToday[id]) { G.talkedToday[id] = true; addFriend(id, 25); if (id === 'hazel') stat('talkHazel'); }
    if (id === 'june' && isFestivalDay()) return "Welcome, welcome! I'm June, the mayor. What perfect timing — today is our " + festivalName() + "! Enjoy yourself, dear, and do enter the produce contest.";
    return npc.intro;
  }
  if (festivalOn() && npc.festival && !again) { if (!G.talkedToday[id]) { G.talkedToday[id] = true; addFriend(id, 25); } return npc.festival[Math.floor(Math.random() * npc.festival.length)]; }
  let pool = [...npc.greet, ...(G.weather === 'rain' ? npc.rain : npc.sunny), ...((npc.seasons || {})[seasonName()] || []), ...((npc.seasons || {})[seasonName()] || [])];
  { const hr = hour(); pool = pool.filter(l => !(hr >= 17 && /good (morning|day|afternoon)|this morning/i.test(l)) && !(hr < 12 && /good (afternoon|evening)|tonight/i.test(l)) && !(hr >= 12 && /good morning/i.test(l))); if (!pool.length) pool = [hr >= 17 ? 'Evening! Lovely night for it.' : 'Hello there!']; }
  const h = hearts(id);
  if (h >= 1) pool = pool.concat(npc.hearts.slice(0, Math.min(npc.hearts.length, h)));
  const k = (G.chatIdx[id] = (G.chatIdx[id] ?? Math.floor(rng(G.day * 31 + id.length)() * pool.length)) + (again ? 1 : 0));
  let line = pool[((k % pool.length) + pool.length) % pool.length];
  if (isBirthday(id) && !again) line = "It's my birthday today! …Not that I'm expecting anything. Ahem.";
  if (!G.talkedToday[id]) {
    G.talkedToday[id] = true; addFriend(id, 25);
    if (id === 'hazel') stat('talkHazel');
    G.met[id] = true; stat('metAll', Object.keys(G.met).length, true);
  }
  const n = G.npcs.find(x => x.id === id);
  if (n) n.emote(h >= 4 ? '♥' : '♪');
  return line;
}

// ------------------------------------------------------------------ chickens & crows
let barnMesh = null;
export function buildBarn() {
  if (barnMesh) { G.scene.remove(barnMesh); barnMesh = null; }
  if (!G.upgrades.barn) return;
  barnMesh = spawn('barn', BARN.x, BARN.z, { rot: 0 });
  barnMesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  for (let z = 13; z <= 15; z++) for (let x = 3; x <= 7; x++) { const i = idx(x, z); if (T.obj[i]) removeObj(x, z); T.block[i] = 1; T.special[i] = 'barn'; }
  for (let z = 16; z <= 21; z++) for (let x = 3; x <= 9; x++) { const o = T.obj[idx(x, z)]; if (o && ['tree', 'pine', 'weed', 'rock', 'branch', 'stump', 'boulder'].includes(o.kind)) removeObj(x, z); }
}
export function spawnCows() {
  for (const c of G.cowList || []) c.dispose();
  G.cowList = [];
  if (!G.upgrades.barn) return;
  for (let k = 0; k < 2; k++) {
    const c = new Cow(BARN.pad.x0 + 1 + k * 2.5, BARN.pad.z0 + 1 + k);
    c.onMoo = cw => { if (cw.pos.distanceTo(G.player.pos) < 12) play('moo', { vol: 0.35, rate: 0.9 + Math.random() * 0.2 }); };
    G.cowList.push(c);
  }
}
function nearbyCow() { let best = null, bd = 1.6; for (const c of G.cowList || []) { if (c.asleep) continue; const d = c.pos.distanceTo(G.player.pos); if (d < bd) { bd = d; best = c; } } return best; }
export function spawnChickens() {
  for (const c of G.chickenList || []) c.dispose();
  G.chickenList = [];
  for (let k = 0; k < G.chickens; k++) {
    const c = new Chicken(POS.pen.x0 + 1 + Math.random() * 6, 5 + Math.random() * 4);
    c.onCluck = ch => { if (ch.pos.distanceTo(G.player.pos) < 9) play('chicken', { vol: 0.25, rate: 0.9 + Math.random() * 0.3 }); };
    G.chickenList.push(c);
  }
}
G.crows = [];
function spawnCrow(x, z) {
  const m = clone('crow');
  m.position.set(x + 0.5, 0.05, z + 0.5); m.rotation.y = Math.random() * 6.28; m.scale.setScalar(1.3);
  G.scene.add(m);
  G.crows.push({ m, t: Math.random() * 5, fly: 0, v: new THREE.Vector3() });
}
let wiltT = 0;
export function updateWilt(dt) {
  wiltT -= dt; if (wiltT > 0 || G.indoors) return; wiltT = 0.25;
  const dryHour = G.minutes >= 12 * 60 && G.weather !== 'rain';
  const px = Math.floor(G.player.pos.x), pz = Math.floor(G.player.pos.z);
  for (let z = Math.max(0, pz - 9); z < Math.min(H, pz + 10); z++) for (let x = Math.max(0, px - 13); x < Math.min(W, px + 14); x++) {
    const i = idx(x, z), c = T.crop[i]; if (!c || !c.mesh || c.dead) continue;
    const wilt = dryHour && T.soil[i] && !T.soil[i].wet && !isRipe(c) && c.model !== 'crop_seed';
    const tgt = wilt ? 0.28 : 0;
    c.wiltK = (c.wiltK || 0) + (tgt - (c.wiltK || 0)) * 0.3;
    c.mesh.rotation.x = c.wiltK * 0.6; c.mesh.rotation.z = c.wiltK * 0.25;
  }
}
export function updateCrows(dt) {
  for (let k = G.crows.length - 1; k >= 0; k--) {
    const c = G.crows[k];
    c.t += dt;
    if (!c.fly) {
      c.m.rotation.x = Math.max(0, Math.sin(c.t * 7)) * 0.5 * (Math.sin(c.t * 0.7) > 0 ? 1 : 0);
      if (c.m.position.distanceTo(G.player.pos) < 4) {
        c.fly = 1; playAt('crow', c.m.position, { vol: 0.6 });
        const a = Math.atan2(c.m.position.x - G.player.pos.x, c.m.position.z - G.player.pos.z);
        c.v.set(Math.sin(a) * 4, 3, Math.cos(a) * 4); c.m.rotation.y = a - Math.PI / 2;
      }
    } else {
      c.fly += dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.z = Math.sin(c.fly * 30) * 0.3;
      if (c.fly > 3) { G.scene.remove(c.m); G.crows.splice(k, 1); }
    }
  }
}

// ------------------------------------------------------------------ world generation (new game)
export function genDebris() {
  const r = rng(1234);
  const nearPath = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (inMap(xx, zz) && (T.ground[idx(xx, zz)] === 1 || (T.special[idx(xx, zz)] && T.special[idx(xx, zz)] !== 'forest'))) return true; } return false; };
  const free = (x, z) => inMap(x, z) && !T.block[idx(x, z)] && !T.obj[idx(x, z)] && T.ground[idx(x, z)] === 0 && !nearPath(x, z);
  const starter = (x, z) => (x >= 9 && x <= 19 && z >= 12 && z <= 17) || (x >= 42 && z <= 22);
  const field = () => ({ x: 6 + Math.floor(r() * 27), z: 14 + Math.floor(r() * 25) });
  const meadow = () => ({ x: 33 + Math.floor(r() * 20), z: 13 + Math.floor(r() * 28) });
  const put = (kind, gen, n, extra) => { let tries = 0; while (n > 0 && tries++ < 3000) { const p = gen(); if (free(p.x, p.z) && !starter(p.x, p.z)) { placeObj(kind, p.x, p.z, extra); n--; } } };
  put('weed', field, 70); put('rock', field, 34); put('branch', field, 28); put('stump', field, 7); put('boulder', field, 4); put('tree', field, 6);
  put('tree', meadow, 10); put('pine', meadow, 7); put('weed', meadow, 16); put('rock', meadow, 8); put('branch', meadow, 6); put('bushdeco', meadow, 5);
  put('weed', () => ({ x: 4 + Math.floor(r() * 18), z: 3 + Math.floor(r() * 9) }), 8);
  for (const [x, z] of [[4, 5], [5, 13], [19, 4], [4, 9], [20, 15], [6, 18]]) if (free(x, z)) placeObj('tree', x, z);
  placeObj('fruit', 8, 7, { ripe: true }); placeObj('fruit', 18, 6, { ripe: true });
  put('forage', meadow, 4, { item: 'mushroom' });
}

// ------------------------------------------------------------------ time & days
export function updateTime(dt) {
  if (G.ui || G.title) return;
  G.timeAcc += dt;
  const step = 0.7;
  while (G.timeAcc >= step) {
    G.timeAcc -= step;
    G.minutes++;
    if (G.minutes % 10 === 0) UI.renderHUD();
    if (G.minutes === 24 * 60) UI.toast("It's getting very late… you should head to bed.", 'warn');
    if (G.minutes >= 26 * 60) { sleep(true); break; }
  }
}

export function sleep(passedOut) {
  if (G.ui === 'sleep') return;
  G.ui = 'sleep';
  const earned = G.shipped.reduce((a, x) => a + itemValue(x.id, x.q) * x.count, 0);
  const report = { shipped: G.shipped.slice(), earned, passedOut, lost: 0, skillsBefore: { ...(G.skillsAtDayStart || G.skills) }, friendBefore: { ...(G.friendAtDayStart || G.friendship) }, friendAfter: { ...G.friendship }, skillsNow: { ...G.skills }, statsBefore: { ...G.dayStats }, late: G.minutes >= 26 * 60, exhausted: G.energy <= 0 };
  if (passedOut) { report.lost = Math.min(500, Math.floor(G.gold * 0.1)); G.gold -= report.lost; }
  UI.fadeOut(() => {
    G.gold += earned; if (earned) stat('earned', earned);
    G.shipped = [];
    const night = newDay(passedOut);
    Object.assign(report, night);
    G.summaryView = true; G.wasIndoors = G.indoors; G.wasRoom = G.room;
    G.indoors = !passedOut; G.room = passedOut ? null : 'house';
    if (!passedOut) { G.player.pos.set(IO.x + 3.0, 0, IO.z - 2.1); G.inBed = true; }
    UI.fadeIn();
    UI.showSummary(report, () => UI.fadeOut(() => {
      G.summaryView = false; G.indoors = true; G.room = 'house'; G.inBed = false;
      G.player.pos.set(IO.x + 3.5, 0, IO.z - 0.7); G.player.dir.set(0, 1);
      G.ui = null;
      UI.fadeIn();
      play('rooster', { vol: 0.45 }); play('morning', { vol: 0.6, delay: 0.6 });
      if (report.seasonDied) setTimeout(() => UI.toast(`🍂 ${report.seasonDied} crop${report.seasonDied > 1 ? 's' : ''} withered — they can't grow in ${SEASON_NAMES[G.season]}. Clear them with the scythe.`, 'warn'), 1200);
      if (G.day >= DAYS_PER_SEASON - 2) { const left = DAYS_PER_SEASON - G.day + 1; let n = 0; for (let i = 0; i < W * H; i++) { const c = T.crop[i]; if (c && !c.dead && !CROPS[c.type].seasons.includes(SEASONS[(G.season + 1) % 4])) n++; } if (n) setTimeout(() => UI.toast(`⏳ ${SEASON_NAMES[G.season]} ends in ${left} day${left > 1 ? 's' : ''}! ${n} crop${n > 1 ? 's' : ''} won't survive into ${SEASON_NAMES[(G.season + 1) % 4]}.`, 'warn'), 3000); }
      if (report.died) setTimeout(() => UI.toast(`🥀 ${report.died} crop${report.died > 1 ? 's' : ''} withered after three days without water.`, 'warn'), 1600);
      if (report.upgraded) setTimeout(() => UI.toast(`🔨 Mira: "Your ${report.upgraded} is ready! Already in your hands."`, 'quest'), 2400);
      setTimeout(() => { if (!G.player.busy) G.player.startAction('stretch', 1.3, 2, null); }, 500);
      UI.dayCard();
      if (isFestivalDay()) setTimeout(() => UI.toast(`🎉 Today is the ${festivalName()}! Head to the town square between 9am and 5pm.`, 'quest'), 4200);
      else if (G.day === FESTIVAL_DAY - 1) setTimeout(() => UI.toast(`Tomorrow is the ${festivalName()} in the town square!`, ''), 4200);
      for (const c of report.crowTiles || []) spawnCrow(c[0], c[1]);
      if (report.crowLost) setTimeout(() => { UI.toast(`Crows pecked at your field overnight! Lost: ${report.crowLost}. A scarecrow would help.`, 'warn'); play('crow', { vol: 0.6 }); }, 1600);
      if (report.ripe) setTimeout(() => { UI.toast(`${report.ripe} crop${report.ripe > 1 ? 's are' : ' is'} ready to harvest! ✨`, 'quest'); play('sparkle', { vol: 0.5 }); }, 2600);
      for (const id of Object.keys(NPCS)) if (isBirthday(id)) setTimeout(() => UI.toast(`🎂 It's ${NPCS[id].name}'s birthday today! Gifts mean extra.`, 'quest'), 3600);
    }, 500));
  });
}

function newDay(passedOut) {
  const lateBed = G.minutes > 24 * 60;
  const out = { grown: 0, ripe: 0, crowTiles: [], crowLost: '' };
  G.day++;
  let seasonChanged = false;
  if (G.day > DAYS_PER_SEASON) { G.day = 1; G.season = (G.season + 1) % 4; if (G.season === 0) G.year++; seasonChanged = true; }
  G.weather = G.tomorrow;
  if (G.day === FESTIVAL_DAY) G.weather = 'sun';
  if (G.season === 3 && G.weather === 'rain') G.weather = 'snow';
  if (G.season !== 3 && G.weather === 'snow') G.weather = 'rain';
  if (G.season === 3 && G.weather === 'fog') G.weather = 'snow';
  const nextSeason = G.day + 1 > DAYS_PER_SEASON ? (G.season + 1) % 4 : G.season, nextDay = G.day + 1 > DAYS_PER_SEASON ? 1 : G.day + 1;
  const wr = Math.random();
  G.tomorrow = nextDay === FESTIVAL_DAY ? 'sun' : nextSeason === 3 ? (wr < 0.3 ? 'snow' : 'sun') : wr < 0.24 ? 'rain' : (nextSeason === 0 || nextSeason === 2) && wr < 0.36 ? 'fog' : 'sun';
  G.storm = G.weather === 'rain' && Math.random() < 0.35;
  G.minutes = 6 * 60; G.timeAcc = 0;
  G.energy = passedOut ? Math.floor(G.maxEnergy * 0.5) : lateBed ? Math.floor(G.maxEnergy * 0.75) : G.maxEnergy;
  G.water = G.waterMax;
  G.talkedToday = {}; G.giftedToday = {}; G.pettedToday = false; G.restedToday = false; G.warmedToday = false; G.chatIdx = {};
  G.friendAtDayStart = { ...G.friendship }; G.skillsAtDayStart = { ...G.skills }; G.lastShip = null;
  for (const [id, d] of Object.entries(G.upgradesPending || {})) {
    if (d > 1) G.upgradesPending[id] = d - 1;
    else { delete G.upgradesPending[id]; G.upgrades[id] = true; applyUpgrades(); stat('upgrades'); if (id === 'barn') { buildBarn(); spawnCows(); } out.upgraded = (UPGRADES.find(u => u.id === id) || {}).name; }
  }
  G.milked = {};
  G.request = newRequest(); G.contestDone = false; G.closingDone = false; G.dancedToday = false; G.festSpeech = false; G.festFound = 0; G.festFoundKeys = []; G.huntDone = false; G.festSpawned = false; clearHunt();
  setFestival(isFestivalDay());
  G.dayStats = {};
  for (const c of G.crows) G.scene.remove(c.m); G.crows = [];
  // crops grow when watered
  for (let i = 0; i < W * H; i++) {
    const c = T.crop[i], s = T.soil[i];
    const x = i % W, z = Math.floor(i / W);
    if (c && !c.dead) {
      if (seasonChanged && !CROPS[c.type].seasons.includes(seasonName())) { c.dead = true; setCrop(x, z, c); out.seasonDied = (out.seasonDied || 0) + 1; }
      else if (s && !s.wet && !isRipe(c) && c.age > 0) {
        c.dry = (c.dry || 0) + 1;
        if (c.dry >= 3) { c.dead = true; setCrop(x, z, c); out.died = (out.died || 0) + 1; }
      }
      else if (s && s.wet && !isRipe(c)) {
        c.dry = 0;
        c.age = Math.min(c.age + 1, CROPS[c.type].days); out.grown++;
        if (c.age >= CROPS[c.type].days) { c.regrown = false; out.ripe++; }
        setCrop(x, z, c);
      }
    }
    if (s) {
      if (!c && Math.random() < 0.06 && !s.wet && !s.fert) { setSoil(x, z, false); continue; }
      setSoil(x, z, true, G.weather === 'rain', s.fert);
    }
  }
  // sprinklers
  const spr = [];
  for (let i = 0; i < W * H; i++) {
    const o = T.obj[i];
    if (o && (o.kind === 'sprinkler' || o.kind === 'qsprinkler')) {
      const nb = o.kind === 'sprinkler' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dx, dz] of nb) { const x = o.x + dx, z = o.z + dz; if (inMap(x, z) && T.soil[idx(x, z)]) setSoil(x, z, true, true, T.soil[idx(x, z)].fert); }
    }
    if (o && o.kind === 'scarecrow') spr.push(o);
    if (o && o.kind === 'fruit' && G.season !== 3) { o.ripe = true; if (o.apples) o.apples.visible = true; }
    else if (o && o.kind === 'fruit') { o.ripe = false; if (o.apples) o.apples.visible = false; }
  }
  // crows raid unprotected crops
  const unprot = [];
  for (let i = 0; i < W * H; i++) {
    const c = T.crop[i]; if (!c || c.dead) continue;
    const x = i % W, z = Math.floor(i / W);
    if (!spr.some(o => Math.hypot(o.x - x, o.z - z) <= 8)) unprot.push([x, z, c]);
  }
  if (unprot.length >= 12 && Math.random() < 0.38 && !(G.year === 1 && G.season === 0 && G.day <= 7)) {
    const n = 1 + (Math.random() < 0.4 ? 1 : 0), lost = [];
    for (let k = 0; k < n; k++) {
      const [x, z, c] = unprot.splice(Math.floor(Math.random() * unprot.length), 1)[0];
      lost.push(ITEMS[CROPS[c.type].item].name); setCrop(x, z, null); out.crowTiles.push([x, z]);
    }
    out.crowLost = lost.join(', ');
  }
  // spawn weeds & forage (gently — a tidy farm should stay mostly tidy)
  const r = Math.random;
  let debrisN = 0; for (let i = 0; i < W * H; i++) { const o = T.obj[i]; if (o && (o.kind === 'weed' || o.kind === 'rock' || o.kind === 'branch')) debrisN++; }
  for (let k = 0; k < (debrisN > 40 ? 0 : 2); k++) {
    const x = 5 + Math.floor(r() * 46), z = 13 + Math.floor(r() * 27);
    const i = idx(x, z);
    if (!T.block[i] && !T.obj[i] && !T.soil[i] && T.ground[i] === 0 && !(x >= 42 && z <= 22)) placeObj('weed', x, z);
  }
  const FORAGE = [['mushroom', 'garlic'], ['blueberry', 'mushroom'], ['mushroom', 'apple'], ['quartz']][G.season];
  for (let k = 0; k < 4; k++) {
    const x = 33 + Math.floor(r() * 20), z = 13 + Math.floor(r() * 28), i = idx(x, z);
    if (!T.block[i] && !T.obj[i] && !T.soil[i] && T.ground[i] === 0) placeObj('forage', x, z, { item: FORAGE[k % FORAGE.length] });
  }
  // eggs (uncollected eggs don't pile up forever)
  let eggsOut = 0; for (let i = 0; i < W * H; i++) if (T.obj[i] && T.obj[i].kind === 'forage' && T.obj[i].item === 'egg') eggsOut++;
  for (let k = 0; k < Math.min(G.chickens, G.chickens * 2 - eggsOut); k++) {
    for (let t = 0; t < 20; t++) {
      const x = 23 + Math.floor(r() * 9), z = 8 + Math.floor(r() * 2), i = idx(x, z);
      if (!T.block[i] && !T.obj[i]) { placeObj('forage', x, z, { item: 'egg' }); break; }
    }
  }
  if (seasonChanged) { paintGround(seasonName()); setLeafSeason(G.season); UI.toast(`${SEASON_NAMES[G.season]} has arrived!`, 'quest'); }
  G.indoors = true; G.room = 'house';
  G.player.pos.set(IO.x + 3.5, 0, IO.z - 0.7);
  G.player.dir.set(0, 1);
  spawnChickens();
  save();
  return out;
}

// ------------------------------------------------------------------ save / load
export function save() {
  if (!G.player || G.title && !G.started) return;
  const soil = [], crops = [], objs = [];
  for (let i = 0; i < W * H; i++) {
    if (T.soil[i]) soil.push([i, T.soil[i].wet ? 1 : 0, T.soil[i].fert ? 1 : 0]);
    const c = T.crop[i]; if (c) crops.push([i, c.type, c.age, c.regrown ? 1 : 0, c.dead ? 1 : 0]);
    const o = T.obj[i]; if (o) objs.push([i, o.kind, o.hp, o.item || 0, o.ripe ? 1 : 0]);
  }
  const data = {
    v: 2, day: G.day, season: G.season, year: G.year, minutes: G.minutes, gold: G.gold, energy: G.energy, maxEnergy: G.maxEnergy, water: G.water,
    inventory: G.inventory, invSize: G.invSize, friendship: G.friendship, stats: G.stats, questsDone: G.questsDone,
    chickens: G.chickens, weather: G.weather, tomorrow: G.tomorrow, mailRead: G.mailRead, settings: G.settings, shipped: G.shipped,
    talkedToday: G.talkedToday, giftedToday: G.giftedToday, pettedToday: G.pettedToday, restedToday: G.restedToday,
    skills: G.skills, upgrades: G.upgrades, collection: G.collection, heartEvents: G.heartEvents, met: G.met,
    request: G.request, contestDone: G.contestDone, warmedToday: G.warmedToday, indoors: !!G.indoors && G.room === 'house', knownLoves: G.knownLoves,
    shrineDay: G.shrineDay, farmerName: G.farmerName, farmName: G.farmName, festFound: G.festFound, festFoundKeys: G.festFoundKeys, upgradesPending: G.upgradesPending, milestones: G.milestones, storm: G.storm, heartClaimed: G.heartClaimed, projects: G.projects, valleyRestored: G.valleyRestored, deepest: G.deepest, chest5: G.chest5, milked: G.milked, pipToyDay: G.pipToyDay, teaDay: G.teaDay, offcutsDay: G.offcutsDay, huntDone: G.huntDone, festSpeech: G.festSpeech,
    player: isRoom(G.room) ? [ROOMS[G.room].exitTo.x, ROOMS[G.room].exitTo.z] : G.room === 'woods' ? [4.3, 23.0] : G.room === 'mine' ? [34.9, 5.6] : [G.player.pos.x, G.player.pos.z], soil, crops, objs,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn(e); }
}
export function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }
export function loadSave() {
  let d;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return false; }
  if (!d) return false;
  const keys = ['day', 'season', 'year', 'minutes', 'gold', 'energy', 'maxEnergy', 'water', 'invSize', 'friendship', 'stats', 'questsDone', 'chickens', 'weather', 'tomorrow', 'mailRead',
    'shipped', 'talkedToday', 'giftedToday', 'pettedToday', 'restedToday', 'skills', 'upgrades', 'collection', 'heartEvents', 'met', 'request', 'contestDone', 'warmedToday', 'indoors', 'knownLoves', 'shrineDay', 'farmerName', 'farmName', 'festFound', 'festFoundKeys', 'huntDone', 'festSpeech', 'upgradesPending', 'teaDay', 'offcutsDay', 'milestones', 'storm', 'heartClaimed', 'projects', 'valleyRestored', 'deepest', 'chest5', 'milked', 'pipToyDay'];
  for (const k of keys) if (d[k] !== undefined) G[k] = d[k];
  G.inventory = new Array(40).fill(null); d.inventory.forEach((s, i) => { if (i < 40) G.inventory[i] = s; });
  if (d.settings) G.settings = d.settings;
  applyUpgrades();
  for (const [i, kind, hp, item, ripe] of d.objs) placeObj(kind, i % W, Math.floor(i / W), { hp, item: item || undefined, ripe: !!ripe });
  for (const [i, wet, fert] of d.soil) setSoil(i % W, Math.floor(i / W), true, !!wet, !!fert);
  for (const [i, type, age, regrown, dead] of d.crops) setCrop(i % W, Math.floor(i / W), { type, age, regrown: !!regrown, dead: !!dead });
  if (d.player) G.loadPos = d.player;
  applyProjects();
  paintGround(seasonName()); setLeafSeason(G.season); setFestival(isFestivalDay());
  G.room = G.indoors ? 'house' : null; G.knownLoves = G.knownLoves || {};
  return true;
}
export function deleteSave() { try { localStorage.removeItem(SAVE_KEY); } catch { } }

export function newGameState() {
  G.inventory = new Array(40).fill(null);
  const start = [['hoe', 1], ['can', 1], ['axe', 1], ['pickaxe', 1], ['scythe', 1], ['rod', 1], ['seed_turnip', 15], ['seed_potato', 5]];
  start.forEach(([id, n], i) => G.inventory[i] = { id, count: n, q: 0 });
  Object.assign(G, {
    day: 1, season: 0, year: 1, gold: 500, energy: 270, maxEnergy: 270, water: 40, invSize: 30, friendship: { hazel: 0, tobias: 0, mira: 0, pip: 0, june: 0, felix: 0 }, stats: {}, questsDone: {}, chickens: 3,
    weather: 'sun', tomorrow: 'sun', mailRead: false, shipped: [], talkedToday: {}, giftedToday: {}, pettedToday: false, restedToday: false, chatIdx: {},
    skills: { farming: 0, foraging: 0, fishing: 0 }, upgrades: {}, collection: {}, heartEvents: {}, met: {}, dayStats: {}, loadPos: null,
    request: null, contestDone: false, warmedToday: false, indoors: false, room: null, knownLoves: {},
    friendshipInit: true,
  });
  applyUpgrades();
  G.minutes = 6 * 60;
  G.request = newRequest();
  G.friendAtDayStart = { ...G.friendship }; G.skillsAtDayStart = { ...G.skills };
  setFestival(false);
}
export { isWalkable };
export { SKILLS, UPGRADES };
void sparkleAt;
