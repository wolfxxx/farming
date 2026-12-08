// DOM user interface.
import * as THREE from 'three';
import { G } from './state.js';
import { FESTIVAL_STOCK, ITEMS, CROPS, SEASON_NAMES, WEEKDAYS, NPCS, RECIPES, SHOP_SEEDS, SHOP_EXTRA, SEASONS, QUALITY, SKILLS, XP_LEVELS, UPGRADES, COLLECTION, COOKING, FESTIVALS, FESTIVAL_DAY, TV_TIPS, DAYS_PER_SEASON } from './data.js';
import * as Game from './game.js';
import { SCENES } from './scenes.js';
import { play, applyVolumes, blip, musicDuck } from './audio.js';
export { ripple } from './fx.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const STAR = ['', '<span class="qstar silver">★</span>', '<span class="qstar gold">★</span>'];

export function iconHTML(id, big = false, q = 0) {
  const it = ITEMS[id];
  const icon = it ? it.icon : id;
  const star = STAR[q || 0] || '';
  if (it && it.type === 'seed') {
    const crop = CROPS[it.crop];
    return `<span class="ic seed${big ? ' big' : ''}"><img src="assets/icons/seeds.png" draggable="false"><span class="seed-band" style="background:${crop.tint}"></span><img class="seed-mini" src="assets/icons/${crop.item}.png" draggable="false"></span>`;
  }
  const tint = it && it.tint ? ' ' + it.tint + '-tint' : '';
  return `<span class="ic${big ? ' big' : ''}${tint}"><img src="assets/icons/${icon}.png" draggable="false" onerror="this.style.display='none'">${star}</span>`;
}
const qname = q => q ? QUALITY[q].name + ' ' : '';

// ------------------------------------------------------------------ HUD
const WEATHER_SVG = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#ffd34d" stroke="#e8a31c" stroke-width="1.2"/><g stroke="#f5b82e" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#f3efd2" stroke="#b9b48a" stroke-width="1.2"/><circle cx="18.5" cy="5" r="0.9" fill="#fff6b0"/><circle cx="21" cy="9" r="0.6" fill="#fff6b0"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M7 12a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17.5 12z" fill="#dfe3e8" stroke="#9aa4b0" stroke-width="1.2"/><g stroke="#b8c0ca" stroke-width="1.8" stroke-linecap="round"><path d="M4 15h16M6 18.5h12M8 22h8"/></g></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M7 14a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17.5 14z" fill="#e6edf5" stroke="#8a9bb0" stroke-width="1.2"/><g fill="#ffffff" stroke="#9ab4d0" stroke-width="0.6"><circle cx="8" cy="18" r="1.4"/><circle cx="12.5" cy="20" r="1.4"/><circle cx="16.5" cy="17.5" r="1.4"/></g></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17.5 15z" fill="#c9d6e3" stroke="#8a9bb0" stroke-width="1.2"/><g stroke="#4f8fd8" stroke-width="1.8" stroke-linecap="round"><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/></g></svg>',
};
const SEASON_COLOR = ['#7cc35a', '#f2b632', '#e07a3a', '#8ab4e0'];
let shownGold = null;

// soft tick when hovering buttons and slots
let hoverT = 0;
document.addEventListener('mouseover', e => {
  const t = e.target.closest && e.target.closest('.btn, .slot, .tab, .shop-row, .craft-row');
  if (!t || t === document._lastHover) return;
  document._lastHover = t;
  const now = performance.now(); if (now - hoverT < 60) return; hoverT = now;
  if (!t.classList.contains('dim') && !t.disabled) play('click', { vol: 0.07, rate: 2.2, vary: 0.1 });
});
export function buildHUD() {
  const hud = $('#hud');
  hud.innerHTML = `
    <div id="clock" class="panel wood">
      <div class="clock-top"><span id="c-date"></span><span id="c-weather"></span></div>
      <div class="clock-season"><span id="c-season"></span></div>
      <div class="clock-time" id="c-time"></div>
      <div class="sundial"><div id="c-sun"></div></div>
      <div class="gold"><span class="coin"></span><span id="c-gold"></span></div>
    </div>
    <div id="quests" class="panel paper"></div>
    <div id="bars">
      <div class="bar-wrap" title="Watering can"><div class="bar water"><div id="b-water"></div></div><span>💧</span></div>
      <div class="bar-wrap" title="Energy"><div class="bar energy"><div id="b-energy"></div></div><span class="e-label">E</span></div>
    </div>
    <div id="hotbar" class="panel wood"></div>
    <div id="hint"></div>
    <div id="target-label"></div>
    <div id="toasts"></div>
    <div id="pickups"></div>
    <div id="npc-tags"></div>
    <div id="controls-tip" class="panel paper small">WASD move · Click use tool · Right-click / F interact · E inventory · 1-0 / wheel select · Esc menu</div>`;
  shownGold = G.gold;
  renderHUD(); renderHotbar(); renderQuests();
}

export function tickGold(dt) {
  if (shownGold === null || !$('#c-gold')) return;
  if (shownGold === G.gold) return;
  const diff = G.gold - shownGold;
  const step = Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 6)));
  shownGold = Math.abs(step) >= Math.abs(diff) ? G.gold : shownGold + step;
  const g = $('#c-gold');
  g.textContent = shownGold.toLocaleString() + 'g';
  g.classList.toggle('counting', shownGold !== G.gold);
}

export function renderHUD() {
  if (!$('#c-time')) return;
  const h = Math.floor(G.minutes / 60) % 24, m = Math.floor((G.minutes % 60) / 10) * 10;
  const ampm = h < 12 ? 'am' : 'pm', h12 = ((h + 11) % 12) + 1;
  $('#c-time').textContent = `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  $('#c-date').textContent = `${WEEKDAYS[(G.day - 1) % 7]}. ${G.day}`;
  $('#c-season').textContent = `${SEASON_NAMES[G.season]} · Year ${G.year}`;
  $('#c-season').style.color = SEASON_COLOR[G.season];
  $('#c-weather').innerHTML = G.weather === 'rain' ? WEATHER_SVG.rain : G.weather === 'snow' ? WEATHER_SVG.snow : G.weather === 'fog' && G.minutes < 11.5 * 60 ? WEATHER_SVG.fog : (G.minutes >= 18.5 * 60 || G.minutes < 5.5 * 60 ? WEATHER_SVG.moon : WEATHER_SVG.sun);
  const f = Math.min(1, Math.max(0, (G.minutes - 360) / (20 * 60)));
  $('#c-sun').style.left = `${f * 100}%`;
  $('#c-sun').className = G.minutes > 19.5 * 60 ? 'moon' : '';
  if (shownGold === null) shownGold = G.gold;
  $('#c-gold').textContent = shownGold.toLocaleString() + 'g';
  const e = G.energy / G.maxEnergy;
  const be = $('#b-energy'); be.style.height = `${Math.min(1, e) * 100}%`;
  be.style.background = e > 0.5 ? 'linear-gradient(#8fe36a,#4fae3a)' : e > 0.2 ? 'linear-gradient(#ffe066,#e6a92e)' : 'linear-gradient(#ff8a6a,#d9452e)';
  $('#b-water').style.height = `${(G.water / G.waterMax) * 100}%`;
}

export function renderHotbar() {
  const hb = $('#hotbar'); if (!hb) return;
  hb.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const s = G.inventory[i];
    const slot = el('div', 'slot' + (i === G.hot ? ' sel' : ''));
    slot.innerHTML = `<span class="key">${(i + 1) % 10}</span>${s ? iconHTML(s.id, false, s.q) + (s.count > 1 ? `<span class="cnt">${s.count}</span>` : '') : ''}`;
    slot.onmousedown = e => { e.stopPropagation(); G.hot = i; play('click', { vol: 0.4 }); renderHotbar(); };
    if (s) slot.title = qname(s.q) + ITEMS[s.id].name + (ITEMS[s.id].sell && ITEMS[s.id].type !== 'tool' ? ` — sells ${Game.itemValue(s.id, s.q)}g` : '');
    hb.appendChild(slot);
  }
  const s = G.inventory[G.hot];
  const name = s ? qname(s.q) + ITEMS[s.id].name : '';
  let lab = $('#held-name');
  if (!lab) { lab = el('div', '', ''); lab.id = 'held-name'; $('#hud').appendChild(lab); }
  if (lab.dataset.n !== name) { lab.dataset.n = name; lab.textContent = name; lab.classList.remove('show'); void lab.offsetWidth; if (name) lab.classList.add('show'); }
  const bw = $('#bars .bar-wrap'); if (bw) bw.style.opacity = s && s.id === 'can' ? 1 : 0.35;
}

export function renderQuests() {
  const q = $('#quests'); if (!q) return;
  const list = Game.activeQuests();
  q.innerHTML = `<div class="q-title">📜 Goals</div>` + (list.length ? list.map(x => {
    const v = Math.min(x.goal, G.stats[x.stat] || 0);
    return `<div class="q"><div class="q-name">${x.title}</div><div class="q-desc">${x.desc}</div><div class="q-bar"><div style="width:${(v / x.goal) * 100}%"></div></div><div class="q-prog">${v.toLocaleString()}/${x.goal.toLocaleString()} · ${x.reward}g</div></div>`;
  }).join('') : '<div class="q-desc">All goals complete! You are a true Hollowbrook farmer.</div>');
}

export function toast(text, kind = '') {
  const box = $('#toasts'); if (!box) return;
  const same = [...box.children].find(c => c.dataset.txt === text && !c.classList.contains('out'));
  if (same) {
    same.dataset.n = (+same.dataset.n || 1) + 1; same.innerHTML = text + ` <span class="tx-n">×${same.dataset.n}</span>`;
    same.classList.remove('bump'); void same.offsetWidth; same.classList.add('bump');
    clearTimeout(same._t1); clearTimeout(same._t2);
    same._t1 = setTimeout(() => same.classList.add('out'), 3400); same._t2 = setTimeout(() => same.remove(), 4000);
    return;
  }
  const t = el('div', 'toast ' + kind, text); t.dataset.txt = text;
  box.appendChild(t);
  while (box.children.length > 4) box.firstElementChild.remove();
  t._t1 = setTimeout(() => t.classList.add('out'), 3400);
  t._t2 = setTimeout(() => t.remove(), 4000);
}
const pickupMap = new Map();
export function pickupToast(id, n, q = 0) {
  const box = $('#pickups'); if (!box) return;
  const key = id + ':' + (q || 0);
  let p = pickupMap.get(key);
  if (p && p.el.isConnected) { p.n += n; clearTimeout(p.timer); }
  else { p = { n, el: el('div', 'pickup' + (q ? ' q' + q : '')) }; box.appendChild(p.el); pickupMap.set(key, p); }
  p.el.innerHTML = `${iconHTML(id, false, q)}<span>${qname(q)}${ITEMS[id].name}</span><b>+${p.n}</b>`;
  p.el.classList.remove('pop'); void p.el.offsetWidth; p.el.classList.add('pop');
  p.timer = setTimeout(() => { p.el.classList.add('out'); setTimeout(() => { p.el.remove(); pickupMap.delete(key); }, 500); }, 2400);
}
let hintTimer;
export function hint(text) {
  const h = $('#hint'); if (!h) return; h.textContent = text; h.classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.remove('show'), 2600);
}
// the "F" prompt glides smoothly to its target instead of snapping or jittering
const lbl = { x: 0, y: 0, shown: false, text: '' };
export function setTargetLabel(text, x, y, dt = 1 / 60) {
  const t = $('#target-label'); if (!t) return;
  if (!text || G.ui) { if (lbl.shown) { t.style.opacity = 0; t.classList.remove('show'); lbl.shown = false; } return; }
  if (!lbl.shown) { lbl.x = x; lbl.y = y; lbl.shown = true; t.style.opacity = 1; t.classList.add('show'); }
  else { const k = 1 - Math.exp(-dt * 14); lbl.x += (x - lbl.x) * k; lbl.y += (y - lbl.y) * k; }
  if (text !== lbl.text) { lbl.text = text; t.innerHTML = `<b>F</b> ${text}`; }
  t.style.transform = `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px, 0) translate(-50%, -100%)`;
}
/** speech/emote bubbles over villagers */
const tags = {};
export function npcTag(id, text, x, y, show) {
  const box = $('#npc-tags'); if (!box) return;
  let t = tags[id];
  if (!t || !t.isConnected) { t = tags[id] = el('div', 'npc-tag'); box.appendChild(t); }
  y = Math.max(40, Math.min(innerHeight - 140, y)); x = Math.max(20, Math.min(innerWidth - 20, x));
  for (const sel of ['#clock', '#quests']) { const r = $(sel)?.getBoundingClientRect(); if (r && x > r.left - 20 && x < r.right + 20 && y > r.top - 10 && y < r.bottom + 30) { show = false; break; } }
  t.style.display = show && !G.ui ? 'block' : 'none';
  if (!show) return;
  if (t.dataset.txt !== text) { t.dataset.txt = text; t.innerHTML = text; t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
  t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}
/** an item icon arcs from a screen rect into its hotbar/backpack slot */
export function flyIcon(id, from) {
  const idx = G.inventory.findIndex((s, i) => i < G.invSize && s && s.id === id);
  const hb = document.querySelectorAll('#hotbar .slot')[idx >= 0 && idx < 10 ? idx : 9];
  if (!hb || !ITEMS[id]) return;
  const to = hb.getBoundingClientRect();
  const f = el('div', 'fly-icon', iconHTML(id));
  document.body.appendChild(f);
  const sx = from.left + from.width / 2, sy = from.top, tx = to.left + to.width / 2, ty = to.top + to.height / 2;
  f.animate([{ transform: `translate(${sx}px, ${sy}px) scale(1)` }, { transform: `translate(${(sx + tx) / 2}px, ${Math.min(sy, ty) - 120}px) scale(1.3)`, offset: 0.45 }, { transform: `translate(${tx}px, ${ty}px) scale(0.6)` }],
    { duration: 700, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => { f.remove(); play('pickup', { vol: 0.4, rate: 1.3 }); hb.classList.remove('bump'); void hb.offsetWidth; hb.classList.add('bump'); };
}
export function flyFromWorld(id, pos) {
  if (!G.camera) return;
  const v = new THREE.Vector3(pos.x, 1.4, pos.z).project(G.camera);
  const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
  flyIcon(id, { left: x - 10, top: y, width: 20, height: 20 });
}
export function renderFloor(n) {
  let h = $('#floor'); if (!h && n) { h = el('div', 'panel wood', ''); h.id = 'floor'; $('#hud').appendChild(h); }
  if (!h) return;
  h.style.display = n ? 'flex' : 'none';
  if (n) h.innerHTML = `<span class="ic"><img src="assets/icons/tool_pickaxe.png"></span><b>Mine · Floor ${n}</b>${(G.deepest || 1) > 1 ? `<span>deepest ${G.deepest}</span>` : ''}`;
}
export function renderHunt(st) {
  let h = $('#hunt'); if (!h && st) { h = el('div', 'panel wood', ''); h.id = 'hunt'; $('#hud').appendChild(h); }
  if (!h) return;
  h.style.display = st && !G.indoors ? 'flex' : 'none';
  if (st) { const fi = Game.festInfo(); h.innerHTML = `<span class="ic" style="font-size:24px;display:flex;align-items:center;justify-content:center">${fi.icon}</span><b>${st.found}/${st.total}</b><span>${fi.tokens}</span>`; }
}
export function coinBurst(worldPos, n = 5) {
  const goldEl = $('#c-gold'); if (!goldEl) return;
  const v = worldPos.clone().project(G.camera);
  const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
  const r = goldEl.getBoundingClientRect(), tx = r.left + 12, ty = r.top + r.height / 2;
  for (let k = 0; k < n; k++) {
    const c = el('div', 'fly-coin');
    document.body.appendChild(c);
    const ox = (Math.random() - 0.5) * 80, oy = -40 - Math.random() * 60;
    c.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(0.6)`, opacity: 0 },
      { transform: `translate(${sx + ox}px, ${sy + oy}px) scale(1.1)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${tx}px, ${ty}px) scale(0.7)`, opacity: 1 },
    ], { duration: 750 + k * 90, easing: 'cubic-bezier(.5,0,.6,1)' }).onfinish = () => { c.remove(); if (k === n - 1) { play('coins', { vol: 0.25, rate: 1.5 }); const g = $('#c-gold'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); } };
  }
}

// ------------------------------------------------------------------ modal helpers
function openModal(name, html, cls = '') {
  const same = G.ui === name;
  closeModal(true);
  G.ui = name;
  const m = $('#modal');
  m.className = 'show ' + cls + (same ? ' instant' : '');
  m.innerHTML = `<div class="dialog-wrap">${html}</div>`;
  if (!same) play('click', { vol: 0.5 });
  return m;
}
export function closeModal(silent) {
  const m = $('#modal');
  if (!silent) { G.talking = null; G.ceremony = false; if (G.cutscene) { G.cutscene = null; G.cutsceneShown = false; document.body.classList.remove('letterbox'); musicDuck(1); } }
  if (!m.classList.contains('show')) { if (!silent) G.ui = null; return; }
  m.className = ''; m.innerHTML = '';
  if (!silent) { G.ui = null; play('click', { vol: 0.35, rate: 0.9 }); }
  renderHotbar(); renderHUD();
}
/** new-game onboarding: name your farmer and farm */
export function openNaming(cb) {
  const FN = ['Robin', 'Sage', 'Ash', 'Wren', 'Rowan', 'Juniper', 'Quinn', 'Clover'], FM = ['Sunny Acre', 'Willow Patch', 'Bramble Hill', 'Honeydew', 'Little Fern', 'Maple Hollow'];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const m = openModal('naming', `<div class="panel wood naming">
    <h2>A letter from Grandpa Odell</h2>
    <div class="panel paper nm-letter"><i>"If you're reading this, the old farm in Hollowbrook is yours now. The fields have gone a bit wild, but the soil is good and the neighbours are better. Plant something. Say hello. Make it your own."</i></div>
    <label>Your name <input id="nm-name" maxlength="14" value="${pick(FN)}" autocomplete="off"></label>
    <label>Farm name <input id="nm-farm" maxlength="18" value="${pick(FM)}" autocomplete="off"><span class="muted">&nbsp;Farm</span></label>
    <div class="row"><button class="btn" id="nm-ok">🌱 Begin my new life</button></div></div>`);
  const n = m.querySelector('#nm-name'), f = m.querySelector('#nm-farm');
  setTimeout(() => { n.focus(); n.select(); }, 50);
  const go = () => {
    G.farmerName = (n.value.trim() || 'Robin').replace(/[<>&"]/g, '');
    G.farmName = (f.value.trim() || 'Sunny Acre').replace(/[<>&"]/g, '').replace(/\s*farm$/i, '');
    play('jingle', { vol: 0.6 });
    closeModal(); cb && cb();
  };
  m.querySelector('#nm-ok').onclick = go;
  for (const i of [n, f]) i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') go(); };
}
export function message(html, cb) {
  const m = openModal('message', `<div class="panel paper msg"><div class="msg-body">${html}</div><button class="btn" id="m-ok">OK</button></div>`);
  m.querySelector('#m-ok').onclick = () => { closeModal(); cb && cb(); };
}
export function choice(text, options) {
  const m = openModal('choice', `<div class="panel paper msg"><div class="msg-body">${text}</div><div class="row" id="ch-row"></div></div>`);
  const row = m.querySelector('#ch-row');
  for (const [label, fn] of options) { const b = el('button', 'btn', label); b.onclick = () => { closeModal(); fn(); }; row.appendChild(b); }
  const c = el('button', 'btn alt', 'Cancel'); c.onclick = () => closeModal(); row.appendChild(c);
}
export function confirm(text, cb) {
  const m = openModal('confirm', `<div class="panel paper msg"><div class="msg-body">${text}</div><div class="row"><button class="btn" id="c-yes">Yes</button><button class="btn alt" id="c-no">No</button></div></div>`);
  m.querySelector('#c-yes').onclick = () => { closeModal(); cb(true); };
  m.querySelector('#c-no').onclick = () => { closeModal(); cb(false); };
}

// ------------------------------------------------------------------ inventory, crafting, skills, collection, relations
let held = null;
export function openInventory(tab = 'items') {
  const m = openModal('inventory', `<div class="panel wood big-panel inv-panel">
    <div class="tabs"><button data-t="items" class="tab">🎒 Items</button><button data-t="craft" class="tab">🔨 Crafting</button><button data-t="skills" class="tab">⭐ Skills</button><button data-t="collection" class="tab">📖 Collection</button><button data-t="friends" class="tab">💛 Relations</button></div>
    <div id="inv-body"></div><div id="inv-tip" class="panel paper tip"></div><button class="close-x" id="inv-close">✕</button></div>`);
  m.querySelectorAll('.tab').forEach(b => { b.classList.toggle('on', b.dataset.t === tab); b.onclick = () => { play('click', { vol: 0.4 }); openInventory(b.dataset.t); }; });
  m.querySelector('#inv-close').onclick = () => closeModal();
  const body = m.querySelector('#inv-body');
  body.classList.toggle('items', tab === 'items');
  if (tab === 'items') {
    body.innerHTML = `<div class="inv-grid"></div><div class="inv-side">
      <div class="stat-line"><span class="coin"></span> <b>${G.gold.toLocaleString()}g</b></div>
      <div class="stat-line">⚡ Energy ${Math.round(G.energy)}/${G.maxEnergy}</div>
      <div class="stat-line">💧 Water ${G.water}/${G.waterMax}</div>
      <div class="stat-line">🐔 Hens ${G.chickens}${G.upgrades.barn ? ' · 🐄 Cows 2' : ''}</div>
      ${Object.entries(SKILLS).map(([k, sk]) => `<div class="stat-line mini-skill">${iconHTML(sk.icon)}<span>${sk.name} <b>Lv ${Game.level(k)}</b></span></div>`).join('')}
      <p class="muted">Click a slot to pick it up, click another to swap. The <b>top row</b> is your hotbar.</p></div>`;
    const grid = body.querySelector('.inv-grid');
    for (let i = 0; i < G.invSize; i++) {
      const s = G.inventory[i];
      const slot = el('div', 'slot' + (i < 10 ? ' hot' : '') + (held === i ? ' moving' : ''));
      slot.innerHTML = (i < 10 ? `<span class="key">${(i + 1) % 10}</span>` : '') + (s ? iconHTML(s.id, false, s.q) + (s.count > 1 ? `<span class="cnt">${s.count}</span>` : '') : '');
      slot.onclick = () => {
        if (held === null) { if (s) { held = i; play('click', { vol: 0.4 }); } }
        else { const a = G.inventory[held]; G.inventory[held] = G.inventory[i]; G.inventory[i] = a; held = null; play('click', { vol: 0.4, rate: 1.2 }); }
        openInventory('items');
      };
      slot.onmouseenter = () => showTip(s, slot);
      slot.onmouseleave = () => showTip(null);
      grid.appendChild(slot);
    }
  } else if (tab === 'craft') {
    body.innerHTML = `<div class="craft-list"></div>`;
    const list = body.querySelector('.craft-list');
    for (const r of RECIPES) {
      const ok = Game.canCraft(r);
      const locked = r.skill && Game.level(r.skill[0]) < r.skill[1];
      const row = el('div', 'craft-row' + (ok ? '' : ' no'));
      row.innerHTML = `${iconHTML(r.id, true)}<div class="cr-info"><b>${ITEMS[r.id].name}${r.count > 1 ? ' ×' + r.count : ''}</b><div class="muted">${ITEMS[r.id].desc}</div>
        <div class="needs">${Object.entries(r.needs).map(([k, v]) => `<span class="need ${Game.count(k) >= v ? 'ok' : ''}">${iconHTML(k)} ${Game.count(k)}/${v}</span>`).join('')}${locked ? `<span class="need">🔒 ${SKILLS[r.skill[0]].name} lv ${r.skill[1]}</span>` : ''}</div></div>
        <button class="btn">Craft</button>`;
      if (!ok) row.querySelector('.btn').disabled = true;
      row.querySelector('.btn').onclick = () => { if (Game.craft(r)) toast(`Crafted ${ITEMS[r.id].name}!`, 'quest'); openInventory('craft'); };
      list.appendChild(row);
    }
  } else if (tab === 'skills') {
    body.innerHTML = `<div class="skills">${Object.entries(SKILLS).map(([k, sk]) => {
      const lv = Game.level(k), xp = G.skills[k] || 0, prev = lv ? XP_LEVELS[lv - 1] : 0, next = XP_LEVELS[lv] || XP_LEVELS[9];
      const pct = lv >= 10 ? 100 : ((xp - prev) / (next - prev)) * 100;
      return `<div class="skill-row">${iconHTML(sk.icon, true)}<div class="cr-info"><b>${sk.name}</b> <span class="lv">Lv ${lv}</span>
        <div class="xpbar"><div style="width:${pct}%"></div></div><div class="muted small">${lv >= 10 ? 'Mastered!' : `${xp} / ${next} XP`} · ${sk.perks.join(' · ')}</div></div></div>`;
    }).join('')}</div>`;
  } else if (tab === 'collection') {
    const got = COLLECTION.filter(c => G.collection[c]).length;
    body.innerHTML = `<div class="collection"><div class="muted">Discovered ${got} / ${COLLECTION.length} — harvest, forage, catch or ship things to fill your journal.</div><div class="col-grid"></div></div>`;
    const grid = body.querySelector('.col-grid');
    for (const id of COLLECTION) {
      const have = G.collection[id];
      const c = el('div', 'col-item' + (have ? '' : ' unknown'));
      c.innerHTML = `${iconHTML(id, true)}<span>${have ? ITEMS[id].name : '???'}</span>`;
      c.onmouseenter = () => have && showTip({ id, q: 0 }, c);
      c.onmouseleave = () => showTip(null);
      grid.appendChild(c);
    }
  } else {
    body.innerHTML = `<div class="friends">${Object.keys(NPCS).map(id => {
      const n = NPCS[id], h = Game.hearts(id);
      return `<div class="friend-row"><img src="assets/art/${n.portrait}.png"><div><b>${n.name}</b> <span class="muted">${n.title}</span>${Game.isBirthday(id) ? ' 🎂' : ''}
        <div class="hearts">${heartRow(h, id)}</div><div class="muted small">Birthday: ${SEASON_NAMES[n.birthday[0]]} ${n.birthday[1]} · Loves: ${n.loves.map(x => (G.knownLoves && (G.knownLoves[id] || []).includes(x)) ? ITEMS[x].name : '???').join(', ')}</div></div></div>`;
    }).join('')}</div>`;
  }
}
function heartRow(h, id) {
  const pts = id ? (G.friendship[id] || 0) : h * 250;
  let s = '';
  for (let i = 0; i < 10; i++) {
    const f = Math.max(0, Math.min(1, (pts - i * 250) / 250));
    s += f >= 1 ? '<span class="heart on">♥</span>' : f > 0 ? `<span class="heart part" style="--f:${Math.round(f * 100)}%">♥</span>` : '<span class="heart">♥</span>';
  }
  return s;
}
function showTip(s, anchor) {
  const t = $('#inv-tip'); if (!t) return;
  if (!s) { t.style.display = 'none'; return; }
  const it = ITEMS[s.id];
  const val = it.sell && it.type !== 'tool' ? Game.itemValue(s.id, s.q) : 0;
  const seedInfo = it.type === 'seed' ? `<div class="muted">Buy ${it.price}g · grows in ${CROPS[it.crop].days} days${CROPS[it.crop].regrow ? `, regrows every ${CROPS[it.crop].regrow}` : ''} · crop sells ${ITEMS[CROPS[it.crop].item].sell}g</div>` : '';
  const lovers = Object.keys(NPCS).filter(n => ((G.knownLoves || {})[n] || []).includes(s.id)).map(n => NPCS[n].name);
  t.innerHTML = `<b>${qname(s.q)}${it.name}</b><div class="muted">${it.desc || ''}</div>${seedInfo}${lovers.length ? `<div class="lovedby">💖 Loved by ${lovers.join(', ')}</div>` : ''}${val ? `<div class="sellp"><span class="coin"></span> sells ${val}g</div>` : ''}${it.energy ? `<div class="energyp">⚡ +${it.energy} energy</div>` : ''}`;
  const r = anchor.getBoundingClientRect();
  t.style.display = 'block'; t.style.left = `${Math.min(innerWidth - 260, r.right + 8)}px`; t.style.top = `${r.top}px`;
}

// ------------------------------------------------------------------ NPC dialogue
let typer;
let typing = false;
function typeText(node, text, voice, done) {
  clearInterval(typer);
  let i = 0, finished = false; node.innerHTML = ''; typing = true;
  const finish = () => { if (finished) return; finished = true; typing = false; clearInterval(typer); node.textContent = text; done && done(); };
  typer = setInterval(() => {
    i += 2; node.textContent = text.slice(0, i);
    if (i % 4 === 0 && /\w/.test(text[i] || '')) blip(voice);
    if (i >= text.length) finish();
  }, 24);
  node.onclick = finish;
}
/** keyboard for open windows: Enter / Space / F finish typing, then press the main button */
export function modalKey() {
  const m = $('#modal'); if (!m || !m.classList.contains('show')) return false;
  if (typing) { const t = m.querySelector('#d-text'); if (t && t.onclick) { t.onclick(); return true; } }
  const byId = m.querySelector('#m-ok, #sum-ok, #c-yes, #st-ok, #j-go');
  if (byId) { byId.click(); return true; }
  const btns = [...m.querySelectorAll('button')].filter(x => !x.disabled && x.offsetParent !== null);
  for (const want of ['OK', '▶ Continue', 'Goodbye', 'Back', 'Close']) { const hit = btns.find(x => x.textContent.trim().startsWith(want)); if (hit) { hit.click(); return true; } }
  return false;
}
const portrait = (id, expr = 'happy') => `assets/art/portraits/${id}_${expr}.png`;
export function openNPC(id, line, special = false, expr = 'happy') {
  const n = NPCS[id];
  G.talking = id;
  { const nn = G.npcs.find(x => x.id === id); if (nn && nn.visible && G.player && nn.pos.distanceTo(G.player.pos) < 4) G.player.faceToward(nn.pos.x, nn.pos.z); }
  if (special && expr === 'happy') expr = 'joy';
  let ev = null;
  if (!line) { ev = Game.heartEvent(id); if (ev) { line = ev.text; special = true; expr = 'joy'; } }
  if (ev && !G.cutsceneShown) {
    const npc = G.npcs.find(x => x.id === id);
    G.cutsceneShown = true; G.ui = 'cutscene'; G.cutscene = { npc };
    document.body.classList.add('letterbox');
    play('heartbeat', { vol: 0.8 }); musicDuck(0.5);
    if (npc) { npc.emote('💛'); setTimeout(() => npc.emote('♥'), 600); }
    setTimeout(() => { G.ui = null; openNPC(id, null, true, 'joy'); }, 1700);
    return;
  }

  if (ev && SCENES[id] && SCENES[id][ev.h]) return playScene(id, ev, SCENES[id][ev.h]);
  if (!line && Game.isBirthday(id)) expr = 'joy';
  if (!line) { line = Game.talkLine(id); play('hi_' + id, { vol: 0.55, vary: 0.05 }); }
  if (ev) Game.claimHeartEvent(id, ev);
  const m = openModal('dialog', `<div class="dialog panel wood ${special ? 'event' : ''}">
      <div class="portrait"><img src="${portrait(id, expr)}" onerror="this.src='assets/art/${n.portrait}.png'"><div class="nameplate">${n.name}</div></div>
      <div class="dlg-right"><div class="dlg-text panel paper" id="d-text"></div>
      <div class="dlg-meta">${special ? `<span class="ev-tag">${special === true ? '💛 Heart event' : special}</span>` : ''}${Game.isBirthday(id) ? '<span class="ev-tag">🎂 Birthday</span>' : ''}<span class="hearts">${heartRow(Game.hearts(id), id)}</span></div>
      <div class="dlg-opts" id="d-opts"></div></div></div>`, 'bottom');
  typeText(m.querySelector('#d-text'), line, n.blip);
  const opts = m.querySelector('#d-opts');
  const add = (label, fn, cls = '') => { const b = el('button', 'btn ' + cls, label); b.onclick = fn; opts.appendChild(b); };
  if (id === 'hazel') add('🛒 Shop', () => openShop());
  if (id === 'felix' && Game.festivalOn()) add('💃 Dance!', () => { const r = Game.danceWithFelix(); openNPC('felix', r.line, false, 'joy'); setTimeout(() => { if (G.ui === 'dialog') closeModal(); }, 1600); });
  if (id === 'mira') add('🔨 Upgrades', () => openMira());
  const s = Game.selected();
  const fi = Game.festInfo();
  const produce = x => x && fi.types.includes(ITEMS[x.id].type);
  const cname = { produce: 'Blossom produce contest', fishing: 'Midsummer Fish-Off', harvest: 'Grand Harvest Contest', cooking: 'Starfest Bake-Off' }[fi.contest];
  if (id === 'june' && Game.festivalOn() && !G.contestDone) add(`🏆 Enter the ${cname}`, () => pickItem(`Choose ${fi.what} for the ${cname}`, produce, i => judge(i)));
  if (!G.giftedToday[id] && G.inventory.some((x, i) => i < G.invSize && x && ITEMS[x.id].type !== 'tool')) add('🎁 Give a gift…', () => pickItem(`Choose a gift for ${n.name}`, x => x && ITEMS[x.id].type !== 'tool', i => { const r = Game.giveGift(id, i); openNPC(id, r.line, false, r.mood === 'love' || r.mood === 'like' ? 'joy' : r.mood === 'dislike' ? 'sad' : 'happy'); }, id));
  add('💬 Chat', () => openNPC(id, Game.talkLine(id, true)));
  add('Goodbye', () => closeModal(), 'alt');
}

/** a staged heart-event scene: several lines, then a choice with a reply */
const fillName = t => t.replace(/\{name\}/g, G.farmerName || 'farmer');
function playScene(id, ev, sc) {
  const n = NPCS[id];
  G.talking = id;
  const m = openModal('dialog', `<div class="dialog panel wood event">
      <div class="portrait"><img id="sc-por" src="${portrait(id, 'joy')}" onerror="this.src='assets/art/${n.portrait}.png'"><div class="nameplate">${n.name}</div></div>
      <div class="dlg-right"><div class="dlg-text panel paper" id="d-text"></div>
      <div class="dlg-meta"><span class="ev-tag">💛 ${['', 'One', 'Two', '', 'Four', '', 'Six', '', 'Eight', '', 'Ten'][ev.h]}-heart event</span><span class="sc-step muted" id="sc-step"></span><span class="hearts">${heartRow(Game.hearts(id), id)}</span></div>
      <div class="dlg-opts" id="d-opts"></div></div></div>`, 'bottom');
  const txt = m.querySelector('#d-text'), opts = m.querySelector('#d-opts'), step = m.querySelector('#sc-step'), por = m.querySelector('#sc-por');
  const btn = (label, fn, cls = '') => { const b = el('button', 'btn ' + cls, label); b.onclick = () => { play('click', { vol: 0.4 }); fn(); }; opts.appendChild(b); return b; };
  let k = 0;
  const next = () => {
    opts.innerHTML = '';
    if (k < sc.lines.length) {
      step.textContent = `${k + 1} / ${sc.lines.length}`;
      por.src = portrait(id, k === sc.lines.length - 1 ? 'joy' : 'happy');
      const line = fillName(sc.lines[k++]);
      typeText(txt, line, n.blip, () => { if (!opts.children.length) btn('▶ Continue', next); });
      return;
    }
    step.textContent = '';
    txt.innerHTML = `<i>${fillName(sc.choice.q)}</i>`;
    for (const [label, reply, bonus] of sc.choice.opts) btn(fillName(label), () => {
      opts.innerHTML = '';
      Game.addFriend(id, bonus);
      Game.claimHeartEvent(id, { h: ev.h, gift: sc.gift, xp: sc.xp, energy: sc.energy, gold: sc.gold, restore: sc.restore });
      por.src = portrait(id, 'joy');
      const npc = G.npcs.find(x => x.id === id); if (npc) npc.emote(bonus >= 50 ? '💖' : '♥');
      const reward = sc.gift ? `Received ${sc.gift[1] > 1 ? sc.gift[1] + '× ' : ''}${ITEMS[sc.gift[0]].name}!` : sc.xp ? `+${sc.xp[1]} ${SKILLS[sc.xp[0]] ? SKILLS[sc.xp[0]].name : sc.xp[0]} XP` : sc.energy ? `Max energy +${sc.energy}!` : sc.gold ? `+${sc.gold}g!` : sc.restore ? 'You feel refreshed.' : '';
      typeText(txt, fillName(reply), n.blip, () => {
        if (reward) txt.insertAdjacentHTML('beforeend', `<div class="sc-reward">🎁 ${reward}</div>`);
        m.querySelector('.hearts').innerHTML = heartRow(Game.hearts(id), id);
        btn('Goodbye', () => closeModal(), 'alt');
      });
    });
  };
  next();
}

/** inventory item picker; cb(slotIndex) */
export function pickItem(title, filter, cb, npcId) {
  const m = openModal('pick', `<div class="panel wood picker"><h2>${title}</h2><div class="inv-grid"></div><div id="inv-tip" class="panel paper tip"></div>
    <div class="row"><button class="btn alt" id="pk-cancel">Back</button></div></div>`);
  const grid = m.querySelector('.inv-grid');
  let shown = 0;
  for (let i = 0; i < G.invSize; i++) {
    const s = G.inventory[i], ok = filter(s);
    if (!ok) continue;
    shown++;
    const slot = el('div', 'slot');
    let tag = '';
    if (ok && npcId) { tag = ((G.knownLoves || {})[npcId] || []).includes(s.id) ? '<span class="sell-tag love">♥</span>' : ''; }
    slot.innerHTML = s ? iconHTML(s.id, false, s.q) + (s.count > 1 ? `<span class="cnt">${s.count}</span>` : '') + tag + `<span class="pk-name">${ITEMS[s.id].name}</span>` : '';
    if (ok) slot.onclick = () => { play('click', { vol: 0.5 }); cb(i); };
    if (s) { slot.onmouseenter = () => showTip(s, slot); slot.onmouseleave = () => showTip(null); }
    grid.appendChild(slot);
  }
  if (!shown) grid.appendChild(el('div', 'muted empty-note', 'You have nothing suitable to offer.'));
  m.querySelector('#pk-cancel').onclick = () => { if (npcId) openNPC(npcId, '…'); else closeModal(); };
}
function judge(i) {
  const s = G.inventory[i];
  const n = NPCS.june;
  G.talking = 'june';
  const m = openModal('dialog', `<div class="dialog panel wood event">
      <div class="portrait"><img src="${portrait('june', 'happy')}" onerror="this.src='assets/art/june.png'"><div class="nameplate">${n.name}</div></div>
      <div class="dlg-right"><div class="dlg-text panel paper" id="d-text"></div>
      <div class="dlg-meta"><span class="ev-tag">🏆 Judging</span></div>
      <div class="dlg-opts"><button class="btn" id="j-go">🥁 Reveal the result!</button></div></div></div>`, 'bottom');
  typeText(m.querySelector('#d-text'), `Ooh, a ${qname(s.q)}${ITEMS[s.id].name}! *June turns it over, holds it up to the light, sniffs it… and scribbles a long note on her clipboard.* Hmm. Hmmmm!`, n.blip);
  play('page', { vol: 0.6 });
  m.querySelector('#j-go').onclick = () => { const r = Game.enterContest(i); openNPC('june', r.line, '🏆 Results', 'joy'); };
}

// ------------------------------------------------------------------ shops
export function openShop(tab = 'buy') {
  const season = SEASONS[G.season];
  const m = openModal('shop', `<div class="panel wood big-panel shop">
    <div class="shop-head"><img src="assets/art/hazel.png"><div><h2>Hazel's Market</h2><div class="muted">"Everything a growing farm needs!"</div></div><div class="shop-gold"><span class="coin"></span> <b>${G.gold.toLocaleString()}g</b></div></div>
    <div class="tabs"><button data-t="buy" class="tab">Buy</button><button data-t="sell" class="tab">Sell</button></div>
    <div id="shop-body"></div><button class="close-x" id="s-close">✕</button></div>`);
  m.querySelectorAll('.tab').forEach(b => { b.classList.toggle('on', b.dataset.t === tab); b.onmousedown = e => { e.preventDefault(); play('click', { vol: 0.4 }); openShop(b.dataset.t); }; });
  m.querySelector('#s-close').onclick = () => closeModal();
  const body = m.querySelector('#shop-body');
  if (tab === 'buy') {
    const rows = [];
    for (const id of SHOP_SEEDS) {
      const it = ITEMS[id], c = CROPS[it.crop];
      if (!c.seasons.includes(season)) continue;
      rows.push({ id, name: it.name, desc: it.desc, price: it.price, icon: iconHTML(id, true), multi: true });
    }
    for (const x of SHOP_EXTRA) rows.push({ id: x.id, name: x.name, desc: x.desc, price: x.price, icon: iconHTML(x.icon, true), multi: x.multi });
    if (Game.festivalOn()) for (const x of FESTIVAL_STOCK) rows.unshift({ id: x.id, name: '🎉 ' + x.name, desc: x.desc, price: x.price, icon: iconHTML(x.id, true), multi: x.multi });
    const list = el('div', 'shop-list');
    if (!rows.some(r => r.id.startsWith('seed_'))) list.appendChild(el('div', 'muted', 'No seeds grow in winter… come back in spring!'));
    for (const r of rows) {
      const row = el('div', 'shop-row' + (G.gold < r.price ? ' poor' : ''));
      row.innerHTML = `${r.icon}<div class="cr-info"><b>${r.name}</b><div class="muted">${r.desc}</div></div><div class="price"><span class="coin"></span>${r.price}</div>
        <button class="btn b1" ${G.gold < r.price ? 'disabled' : ''}>Buy</button>${r.multi ? `<button class="btn b5" ${G.gold < r.price * 5 ? 'disabled' : ''}>×5</button>` : ''}`;
      row.querySelector('.b1').onclick = e => { const from = e.target.getBoundingClientRect(); if (Game.buy(r.id, r.price, 1)) { toast(`Bought ${r.name}`, ''); flyIcon(r.id, from); } openShop('buy'); };
      if (r.multi) row.querySelector('.b5').onclick = e => { const from = e.target.getBoundingClientRect(); if (Game.buy(r.id, r.price, 5)) { toast(`Bought 5 × ${r.name}`, ''); flyIcon(r.id, from); } openShop('buy'); };
      list.appendChild(row);
    }
    body.appendChild(list);
  } else {
    body.innerHTML = `<p class="muted">Click an item to sell the whole stack. (The shipping bin pays the same, overnight.)</p><div class="inv-grid"></div>`;
    const grid = body.querySelector('.inv-grid');
    for (let i = 0; i < G.invSize; i++) {
      const s = G.inventory[i];
      const ok = s && ITEMS[s.id].type !== 'tool' && ITEMS[s.id].sell;
      const slot = el('div', 'slot' + (ok ? '' : ' dim'));
      slot.innerHTML = s ? iconHTML(s.id, false, s.q) + (s.count > 1 ? `<span class="cnt">${s.count}</span>` : '') + (ok ? `<span class="sell-tag">${Game.itemValue(s.id, s.q) * s.count}g</span>` : '') : '';
      if (ok) slot.onclick = () => confirm(`Sell ${s.count} × ${qname(s.q)}${ITEMS[s.id].name} for <b>${Game.itemValue(s.id, s.q) * s.count}g</b>?`, yes => { if (yes) Game.sell(i); openShop('sell'); });
      grid.appendChild(slot);
    }
  }
}
export function openMira() {
  const m = openModal('mira', `<div class="panel wood big-panel shop">
    <div class="shop-head"><img src="assets/art/mira.png"><div><h2>Mira's Workshop</h2><div class="muted">"Better tools, bigger dreams."</div></div><div class="shop-gold"><span class="coin"></span> <b>${G.gold.toLocaleString()}g</b></div></div>
    <div class="shop-list" id="m-list"></div><button class="close-x" id="m-close">✕</button></div>`);
  m.querySelector('#m-close').onclick = () => closeModal();
  const list = m.querySelector('#m-list');
  for (const u of UPGRADES) {
    const owned = G.upgrades[u.id], pend = Game.upgradePending(u.id);
    const row = el('div', 'shop-row' + (owned ? ' owned' : pend ? ' owned' : Game.canUpgrade(u) ? '' : ' poor'));
    const lock = u.requires && !G.upgrades[u.requires] ? `<div class="lock">🔒 Requires ${UPGRADES.find(x => x.id === u.requires).name}</div>` : '';
    row.innerHTML = `${iconHTML(u.icon, true)}<div class="cr-info"><b>${u.name}</b><div class="muted">${u.desc}</div>${lock}
      <div class="needs">${Object.entries(u.needs || {}).map(([k, v]) => `<span class="need ${Game.count(k) >= v ? 'ok' : ''}">${iconHTML(k)} ${Game.count(k)}/${v}</span>`).join('')}</div></div>
      <div class="price"><span class="coin"></span>${u.price}</div><button class="btn" ${owned || pend || !Game.canUpgrade(u) ? 'disabled' : ''}>${owned ? 'Owned ✓' : pend ? `⏳ ${pend} day${pend > 1 ? 's' : ''}` : 'Buy'}</button>`;
    row.querySelector('.btn').onclick = () => { if (!owned) { Game.buyUpgrade(u); openMira(); } };
    list.appendChild(row);
  }
}

// ------------------------------------------------------------------ home: cooking, calendar, tv
export function openCooking() {
  const m = openModal('cook', `<div class="panel wood big-panel shop">
    <div class="shop-head"><span class="ic big"><img src="assets/icons/omelet.png"></span><div><h2>Kitchen</h2><div class="muted">Cooked meals restore lots of energy — and sell well.</div></div></div>
    <div class="shop-list" id="cook-list"></div><button class="close-x" id="ck-close">✕</button></div>`);
  m.querySelector('#ck-close').onclick = () => closeModal();
  const list = m.querySelector('#cook-list');
  for (const r of COOKING) {
    const ok = Game.canCook(r), it = ITEMS[r.id];
    const row = el('div', 'craft-row' + (ok ? '' : ' no'));
    row.innerHTML = `${iconHTML(r.id, true)}<div class="cr-info"><b>${it.name}</b> <span class="muted">⚡ +${it.energy} · sells ${it.sell}g</span><div class="muted">${it.desc}</div>
      <div class="needs">${Object.entries(r.needs).map(([k, v]) => `<span class="need ${ok ? 'ok' : ''}">${iconHTML(Game.ingredientIcon(k))} ${Game.ingredientLabel(k)} ×${v}</span>`).join('')}</div></div>
      <button class="btn">Cook</button>`;
    if (!ok) row.querySelector('.btn').disabled = true;
    row.querySelector('.btn').onclick = () => { closeModal(); Game.cook(r); };
    list.appendChild(row);
  }
}
export function openCalendar() {
  const cells = [];
  for (let d = 1; d <= DAYS_PER_SEASON; d++) {
    const marks = [];
    for (const [id, n] of Object.entries(NPCS)) if (n.birthday[0] === G.season && n.birthday[1] === d) marks.push(`<img class="cal-face" src="assets/art/${n.portrait}.png" title="${n.name}'s birthday">`);
    if (d === FESTIVAL_DAY) marks.push('<span class="cal-fest" title="Festival">🎉</span>');
    cells.push(`<div class="cal-day ${d === G.day ? 'today' : ''} ${d < G.day ? 'past' : ''}"><span class="cal-n">${d}</span>${marks.join('')}</div>`);
  }
  const bdays = Object.values(NPCS).filter(n => n.birthday[0] === G.season).map(n => `${n.name} (${n.birthday[1]})`).join(', ') || 'none';
  const m = openModal('calendar', `<div class="panel paper calendar">
    <h2>${SEASON_NAMES[G.season]} · Year ${G.year}</h2>
    <div class="cal-head">${WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
    <div class="muted">🎉 Day ${FESTIVAL_DAY}: <b>${FESTIVALS[G.season]}</b> in the town square (9am–5pm) · 🎂 Birthdays: ${bdays}</div>
    <button class="btn" id="cal-ok">Close</button></div>`);
  m.querySelector('#cal-ok').onclick = () => closeModal();
}
export function openTV() {
  const tip = TV_TIPS[(G.day + G.season * 3) % TV_TIPS.length];
  const tw = G.tomorrow === 'rain' ? '🌧 Rain all day — no need to water!' : '☀ Clear and sunny.';
  const m = openModal('tv', `<div class="panel wood tv"><div class="tv-screen">
    <div class="tv-chan">📺 Channel 3 — Valley Weather</div>
    <div class="tv-weather">Tomorrow: <b>${tw}</b></div>
    <div class="tv-tip">${tip}</div></div>
    <button class="btn" id="tv-ok">Turn off</button></div>`);
  m.querySelector('#tv-ok').onclick = () => closeModal();
  play('click', { vol: 0.4, rate: 0.6 });
}
export function openBin() {
  const m = openModal('bin', `<div class="panel wood big-panel shop auto">
    <div class="shop-head"><span class="ic big"><img src="assets/icons/wood.png"></span><div><h2>Shipping Bin</h2><div class="muted">Click items to ship them. Payment arrives overnight.</div></div>
    <div class="shop-gold">Today: <span class="coin"></span> <b>${Game.shippedTotal().toLocaleString()}g</b></div></div>
    <div class="row-left"><button class="btn" id="bin-crops">Ship all crops & forage</button><button class="btn alt" id="bin-undo" ${G.lastShip ? '' : 'disabled'}>↩ Take back ${G.lastShip ? G.lastShip.count + ' × ' + ITEMS[G.lastShip.id].name : 'last'}</button></div>
    <div class="inv-grid"></div><button class="close-x" id="bin-close">✕</button></div>`);
  m.querySelector('#bin-close').onclick = () => closeModal();
  const grid = m.querySelector('.inv-grid');
  const shippable = s => s && ITEMS[s.id].type !== 'tool' && ITEMS[s.id].sell;
  for (let i = 0; i < G.invSize; i++) {
    const s = G.inventory[i];
    const ok = shippable(s);
    const slot = el('div', 'slot' + (ok ? '' : ' dim') + (i < 10 ? ' hot' : ''));
    slot.innerHTML = s ? iconHTML(s.id, false, s.q) + (s.count > 1 ? `<span class="cnt">${s.count}</span>` : '') + (ok ? `<span class="sell-tag">${Game.itemValue(s.id, s.q) * s.count}g</span>` : '') : '';
    if (ok) slot.onclick = () => {
      if (s.count === 1) { Game.shipSlot(i); openBin(); return; }
      choice(`Ship how many ${qname(s.q)}${ITEMS[s.id].name}? (${Game.itemValue(s.id, s.q)}g each)`, [
        ['1', () => { Game.shipSlot(i, 1); openBin(); }], [`Half (${Math.ceil(s.count / 2)})`, () => { Game.shipSlot(i, Math.ceil(s.count / 2)); openBin(); }], [`All ${s.count}`, () => { Game.shipSlot(i); openBin(); }]]);
    };
    if (s) { slot.onmouseenter = () => showTip(s, slot); slot.onmouseleave = () => showTip(null); }
    grid.appendChild(slot);
  }
  m.querySelector('.big-panel').appendChild(el('div', 'panel paper tip', '')).id = 'inv-tip';
  m.querySelector('#bin-undo').onclick = () => { if (Game.takeBackLast()) openBin(); };
  m.querySelector('#bin-crops').onclick = () => {
    let n = 0;
    for (let i = 0; i < G.invSize; i++) { const s = G.inventory[i]; if (s && ['crop', 'animal', 'forage'].includes(ITEMS[s.id].type)) { Game.shipSlot(i); n++; } }
    if (!n) play('error');
    openBin();
  };
}
export function openBoard() {
  const r = G.request;
  let body;
  if (!r) body = '<p class="muted">No requests today.</p>';
  else {
    const n = NPCS[r.npc], have = Game.count(r.item);
    body = `<div class="req ${r.done ? 'done' : ''}"><img src="assets/art/${n.portrait}.png"><div class="cr-info">
      <b>${n.name}</b> <span class="muted">${n.title}</span>
      <p>"${({ hazel: 'Running low at the stall! Could someone bring me <b>{q}</b>? I’ll pay well!', tobias: 'Need <b>{q}</b>. Don’t ask why. Leave it by the bench.', mira: 'Workshop needs <b>{q}</b>. Fast. Don’t make me come find you.', pip: 'HELP!! I need <b>{q}</b> for a SECRET PROJECT!!', june: 'Would a kind neighbour bring me <b>{q}</b>? I’d be ever so grateful, dear.', felix: 'Hey, anyone got <b>{q}</b>? Inspiration strikes in strange ways!' }[r.npc] || 'Could someone bring me <b>{q}</b>?').replace('{q}', `${r.qty} × ${ITEMS[r.item].name}`)}"</p>
      <div class="needs"><span class="need ${have >= r.qty ? 'ok' : ''}">${iconHTML(r.item)} ${have}/${r.qty}</span><span class="need ok"><span class="coin"></span> ${r.reward}g</span><span class="need ok">💛 +friendship</span></div></div></div>
      ${r.done ? '<div class="stamp">COMPLETED</div>' : `<button class="btn" id="b-deliver" ${have >= r.qty ? '' : 'disabled'}>Deliver</button>`}`;
  }
  const P = G.projects || {}, nDone = Game.PROJECTS.filter(x => P[x.id]).length;
  const proj = `<h3 class="pj-head">🌱 Valley Projects <span class="muted">${nDone}/${Game.PROJECTS.length} complete</span></h3><div class="pj-list">` + Game.PROJECTS.map(pr => {
    const done = P[pr.id], ok = Game.canFund(pr);
    return `<div class="pj ${done ? 'done' : ''}"><div class="pj-ic">${pr.icon}</div><div class="cr-info"><b>${pr.name}</b> <span class="muted">· ${NPCS[pr.by].name}'s idea</span><div class="muted">${pr.desc}</div>
      ${done ? '<div class="stamp small">BUILT</div>' : `<div class="needs">${Object.entries(pr.needs).map(([k, v]) => `<span class="need ${Game.count(k) >= v ? 'ok' : ''}">${iconHTML(k)} ${Game.count(k)}/${v}</span>`).join('')}<span class="need ${G.gold >= pr.gold ? 'ok' : ''}"><span class="coin"></span> ${pr.gold}g</span></div>`}</div>
      ${done ? '' : `<button class="btn pj-btn" data-id="${pr.id}" ${ok ? '' : 'disabled'}>Fund</button>`}</div>`;
  }).join('') + '</div>';
  const m = openModal('board', `<div class="panel wood board-panel"><h2>📌 Notice Board</h2><div class="muted">A new request is pinned up every morning.</div>${body}${proj}<button class="close-x" id="b-close">✕</button></div>`);
  m.querySelector('#b-close').onclick = () => closeModal();
  m.querySelectorAll('.pj-btn').forEach(b => b.onclick = () => { if (Game.fundProject(b.dataset.id)) openBoard(); });
  const d = m.querySelector('#b-deliver'); if (d) d.onclick = () => { if (Game.deliverRequest()) openBoard(); };
}

// ------------------------------------------------------------------ mail
export function openMail() {
  if (G.mailRead) return message('The mailbox is empty.');
  G.mailRead = true;
  play('page', { vol: 0.7 });
  Game.addItem('seed_strawberry', 3);
  Game.addItem('fertilizer', 5);
  message(`<div class="letter"><p>Dear new neighbour,</p>
    <p>Welcome to <b>Hollowbrook</b>! Old Odell's farm has been quiet for years — it'll be lovely to see it bloom again.</p>
    <p>Clear weeds with your <b>scythe</b>, till with the <b>hoe</b>, plant, and <b>water every day</b>. Ship your harvest in the <b>bin</b> and I'll pay you overnight. Watch out for crows — a scarecrow keeps them honest!</p>
    <p>I've tucked in some strawberry seeds and fertilizer. Come say hi at the market — and meet Mira at the workshop, old Tobias at the pond, and little Pip!</p><p class="sig">— Hazel 🌻</p></div>`);
}

// ------------------------------------------------------------------ fishing minigame
export function startFishing(fish, fishLevel, cb) {
  const m = openModal('fishing', `<div class="fishing panel wood">
    <div class="fish-track"><div class="fish-zone" id="f-zone"></div><div class="fish-icon" id="f-fish"><img src="assets/icons/${fish.id}.png"></div></div>
    <div class="fish-prog"><div id="f-prog"></div></div>
    <div class="fish-help"><b>${fish.difficulty > 0.7 ? 'A big one!' : 'Fish on!'}</b>Hold <b>click</b> / <b>Space</b> to lift the bar. Keep the fish inside it!</div></div>`, 'side');
  const track = 320, zoneH = 84 - fish.difficulty * 30 + fishLevel * 4;
  let zone = 0, zv = 0, fishY = 150, fishT = 150, prog = 0.3, done = false, holding = false, last = performance.now(), tPick = 0, perfect = true;
  const zoneEl = m.querySelector('#f-zone'), fishEl = m.querySelector('#f-fish'), progEl = m.querySelector('#f-prog');
  zoneEl.style.height = zoneH + 'px';
  const down = e => { if (e.type === 'keydown' && e.code !== 'Space') return; holding = true; e.preventDefault && e.preventDefault(); };
  const up = e => { if (e.type === 'keyup' && e.code !== 'Space') return; holding = false; };
  window.addEventListener('mousedown', down); window.addEventListener('mouseup', up);
  window.addEventListener('keydown', down); window.addEventListener('keyup', up);
  G.fishHold = v => { holding = v; };
  let reelT = 0;
  const step = () => {
    if (done) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    zv += (holding ? 900 : -700) * dt; zv *= Math.pow(0.94, dt * 60);
    zone += zv * dt;
    if (zone < 0) { zone = 0; zv = Math.abs(zv) * 0.3; } if (zone > track - zoneH) { zone = track - zoneH; zv = -Math.abs(zv) * 0.2; }
    tPick -= dt;
    if (tPick <= 0) { fishT = 10 + Math.random() * (track - 40); tPick = 0.5 + Math.random() * (1.6 - fish.difficulty); }
    fishY += (fishT - fishY) * Math.min(1, dt * (1.5 + fish.difficulty * 4));
    const fy = track - fishY;
    const inZone = fy >= zone - 6 && fy <= zone + zoneH + 6;
    if (!inZone) perfect = false;
    prog += (inZone ? 0.28 : -0.2) * dt;
    reelT -= dt; if (inZone && reelT <= 0) { reelT = 0.12; play('click', { vol: 0.1, rate: 2.6, vary: 0.2 }); }
    zoneEl.style.bottom = zone + 'px'; zoneEl.classList.toggle('on', inZone);
    fishEl.style.bottom = (fy - 16) + 'px';
    fishEl.style.transform = `rotate(${Math.sin(now / 90) * 12}deg)`;
    progEl.style.height = `${Math.max(0, Math.min(1, prog)) * 100}%`;
    progEl.style.background = prog > 0.66 ? '#5fd06a' : prog > 0.33 ? '#f2c94c' : '#ef6a4a';
    if (prog >= 1 || prog <= 0) {
      done = true; G.fishHold = null;
      window.removeEventListener('mousedown', down); window.removeEventListener('mouseup', up);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      setTimeout(() => { closeModal(); cb(prog >= 1, perfect && prog >= 1); }, 250);
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------ skills
export function levelUp(sk, lvl) {
  const b = el('div', 'levelup', `${iconHTML(SKILLS[sk].icon, true)}<div><div class="lu-title">${SKILLS[sk].name} Level ${lvl}!</div><div class="lu-sub">${SKILLS[sk].perks[lvl % 2]}</div></div>`);
  document.body.appendChild(b);
  setTimeout(() => b.classList.add('out'), 3200);
  setTimeout(() => b.remove(), 3800);
}

// ------------------------------------------------------------------ day transitions
export function fadeOut(cb, ms = 900) { const f = $('#fade'); f.style.transitionDuration = ms + 'ms'; f.classList.add('on'); setTimeout(cb, ms); }
export function fadeIn() { $('#fade').classList.remove('on'); }
export function showSummary(r, cb) {
  const rows = r.shipped.map(x => `<div class="sum-row">${iconHTML(x.id, false, x.q)}<span>${qname(x.q)}${ITEMS[x.id].name} ×${x.count}</span><b>${Game.itemValue(x.id, x.q) * x.count}g</b></div>`).join('');
  const xpGains = Object.keys(SKILLS).map(k => [k, (G.skills[k] || 0) - (r.skillsBefore[k] || 0)]).filter(([, v]) => v > 0);
  const lvOf = xp => { let l = 0; while (l < XP_LEVELS.length && xp >= XP_LEVELS[l]) l++; return l; };
  const lvUps = Object.keys(SKILLS).filter(k => lvOf(G.skills[k] || 0) > lvOf(r.skillsBefore[k] || 0));
  const fr = Object.keys(NPCS).map(k => [k, (r.friendAfter[k] || 0) - (r.friendBefore[k] || 0)]).filter(([, v]) => v !== 0);
  const m = $('#modal');
  m.className = 'show over-fade live-night';
  m.innerHTML = `<div class="dialog-wrap"><div class="panel wood summary">
    <h2>${r.passedOut ? 'You passed out…' : 'Sweet dreams'}</h2>
    ${r.passedOut ? `<p class="muted">${r.exhausted && !r.late ? 'You collapsed from exhaustion.' : 'You stayed up until 2am and fell asleep right where you stood.'} A kind neighbour carried you home${r.lost ? ` — the doctor charged <b>${r.lost}g</b>` : ''}.</p>` : ''}
    <div class="sum-list">${rows || '<div class="muted">Nothing was shipped today.</div>'}</div>
    <div class="sum-total">Earnings <b><span class="coin"></span> <span id="sum-count">0</span>g</b></div>
    <div class="sum-stats">
      <span>🌱 ${r.grown} crops grew</span><span>✨ ${r.ripe} ready</span>
      ${xpGains.map(([k, v]) => `<span>⭐ +${v} ${SKILLS[k].name} XP</span>`).join('')}
      ${lvUps.map(k => `<span class="good">🎉 ${SKILLS[k].name} level ${lvOf(G.skills[k])}!</span>`).join('')}
      ${fr.map(([k, v]) => `<span class="${v > 0 ? 'good' : 'bad'}"><img class="sum-face" src="assets/art/${NPCS[k].portrait}.png">${v > 0 ? '+' : ''}${v} ${NPCS[k].name}</span>`).join('')}
      ${r.crowLost ? '<span class="bad">🐦 Crows visited</span>' : ''}
    </div>
    <div class="forecast">${SEASON_NAMES[G.season]} ${G.day} forecast: ${G.weather === 'rain' ? '🌧 Rain — your crops will be watered' : G.weather === 'snow' ? '❄ Snow — bundle up!' : G.weather === 'fog' ? '🌫 Morning fog, clearing by noon' : '☀ Sunny skies'}</div>
    <button class="btn" id="sum-ok">Start ${SEASON_NAMES[G.season]} ${G.day} ${G.weather === 'rain' ? (G.storm ? '⛈' : '🌧') : G.weather === 'snow' ? '❄' : G.weather === 'fog' ? '🌫' : '☀'}</button></div></div>`;
  setTimeout(() => play('jingle', { vol: 0.5, rate: 0.9 }), 300);
  if (lvUps.length) setTimeout(() => play('levelup', { vol: 0.6 }), 900);
  if (r.earned) {
    const sc = m.querySelector('#sum-count'), t0 = performance.now();
    const f = () => { const k = Math.min(1, (performance.now() - t0) / 1200); sc.textContent = Math.round(r.earned * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(f); };
    setTimeout(() => { play('coins'); f(); }, 400);
  }
  m.querySelector('#sum-ok').onclick = () => { m.className = ''; m.innerHTML = ''; play('click'); shownGold = G.gold; cb(); };
}
export function dayCard() {
  const c = $('#daycard');
  const w = G.weather === 'rain' ? (G.storm ? '⛈ Thunderstorm — crops watered, stay safe!' : '🌧 Rainy — your crops are watered!') : G.weather === 'snow' ? '❄ Snowy' : G.weather === 'fog' ? '🌫 Foggy morning' : '☀ Sunny';
  c.innerHTML = `<div class="dc-season" style="color:${SEASON_COLOR[G.season]}">${SEASON_NAMES[G.season]} ${G.day}</div><div class="dc-sub">Year ${G.year} · ${w} · Tomorrow: ${G.tomorrow === 'rain' ? '🌧 Rain' : G.tomorrow === 'snow' ? '❄ Snow' : G.tomorrow === 'fog' ? '🌫 Fog' : '☀ Sun'}</div>`;
  c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
  renderHUD(); renderHotbar(); renderQuests();
}

// ------------------------------------------------------------------ pause menu
export function openSettings() {
  const m = openModal('settings', `<div class="panel wood pause">
    <h2>Settings</h2>
    <label>Music <input type="range" id="v-music" min="0" max="1" step="0.05" value="${G.settings.music}"></label>
    <label>Sound <input type="range" id="v-sfx" min="0" max="1" step="0.05" value="${G.settings.sfx}"></label>
    <label>UI scale <input type="range" id="v-ui" min="0.8" max="1.3" step="0.05" value="${G.settings.ui || 1}"></label>
    <label>Graphics <select id="v-q"><option value="high">High (shadows, bloom, depth of field)</option><option value="low">Performance</option></select></label>
    <div class="controls">
      <div><b>WASD / Arrows</b> Move</div><div><b>Left click / Space</b> Use tool or item</div><div><b>Right click / F</b> Interact, talk, harvest</div>
      <div><b>1-0 / Mouse wheel</b> Select hotbar slot</div><div><b>E / Tab</b> Inventory, crafting, skills</div><div><b>Esc</b> Menu</div></div>
    <div class="row"><button class="btn" id="st-ok">Done</button></div></div>`);
  m.style.zIndex = 60;
  m.querySelector('#v-music').oninput = e => { G.settings.music = +e.target.value; applyVolumes(); saveSettings(); };
  m.querySelector('#v-sfx').oninput = e => { G.settings.sfx = +e.target.value; applyVolumes(); saveSettings(); play('pickup', { vol: 0.5 }); };
  m.querySelector('#st-ok').onclick = () => { m.style.zIndex = ''; closeModal(); };
  m.querySelector('#v-ui').oninput = e => { G.settings.ui = +e.target.value; applyUIScale(); saveSettings(); };
  const q = m.querySelector('#v-q'); q.value = G.settings.quality || 'high'; q.onchange = () => { G.settings.quality = q.value; G.applyQuality && G.applyQuality(); saveSettings(); };
}
export function applyUIScale() { const s = G.settings.ui || 1; for (const id of ['hud', 'modal']) { const e = document.getElementById(id); if (e) e.style.zoom = s; } }
function saveSettings() { try { localStorage.setItem('hollowbrook_settings', JSON.stringify(G.settings)); } catch { } }
export function openPause(onQuit) {
  const m = openModal('pause', `<div class="panel wood pause">
    <h2>Paused</h2>
    <label>Music <input type="range" id="v-music" min="0" max="1" step="0.05" value="${G.settings.music}"></label>
    <label>Sound <input type="range" id="v-sfx" min="0" max="1" step="0.05" value="${G.settings.sfx}"></label>
    <div class="controls">
      <div><b>WASD / Arrows</b> Move</div><div><b>Left click / Space</b> Use tool or item</div><div><b>Right click / F</b> Interact, talk, harvest, ship</div>
      <div><b>1-0 / Mouse wheel</b> Select hotbar slot</div><div><b>E / Tab</b> Inventory, crafting, skills</div><div><b>Esc</b> Menu</div></div>
    <div class="row"><button class="btn" id="p-resume">Resume</button><button class="btn alt" id="p-set">⚙ Settings</button><button class="btn alt" id="p-fs">⛶ Fullscreen</button><button class="btn alt" id="p-quit">Save & Quit</button></div></div>`);
  m.querySelector('#p-set').onclick = () => openSettings();
  m.querySelector('#p-fs').onclick = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { /* not allowed */ } };
  m.querySelector('#v-music').oninput = e => { G.settings.music = +e.target.value; applyVolumes(); };
  m.querySelector('#v-sfx').oninput = e => { G.settings.sfx = +e.target.value; applyVolumes(); play('pickup', { vol: 0.5 }); };
  m.querySelector('#p-resume').onclick = () => closeModal();
  m.querySelector('#p-quit').onclick = () => { closeModal(); onQuit(); };
}

export function showLoading(p) { const b = $('#load-bar'); if (b) b.style.width = `${Math.round(p * 100)}%`; }
void THREE;
