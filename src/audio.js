// WebAudio sound manager: one-shot SFX, layered ambience (long beds + random one-shots),
// crossfading music, and synthesized dialogue blips.
import { G } from './state.js';

const SFX = ['pickup', 'hoe', 'water', 'axe', 'pickaxe', 'rockbreak', 'treefall', 'plant', 'harvest', 'coins', 'click',
  'scythe', 'door', 'rooster', 'chicken', 'cast', 'catch', 'bite', 'error', 'jingle', 'eat', 'step', 'step_path', 'step_wood',
  'bird1', 'bird2', 'bird3', 'crow', 'frog', 'owl', 'binlid', 'sparkle', 'levelup', 'thunk', 'whoosh', 'splash', 'page', 'thunder', 'sizzle', 'morning', 'pageturn', 'meow', 'purr', 'fanfare', 'drip', 'crystal', 'ore', 'confetti', 'ladder', 'step_snow', 'pop', 'hi_hazel', 'hi_tobias', 'hi_mira', 'hi_pip', 'hi_june', 'hi_felix', 'rockfall', 'bat', 'geode', 'heartbeat', 'leaves', 'shrine', 'ice', 'moo', 'milk'];
const AMB = ['amb_day', 'amb_night', 'amb_rain', 'fire', 'crowd', 'cave', 'cicadas', 'stream', 'amb_wind'];
const AMB_VARIANTS = { amb_day: ['amb_day', 'amb_day2', 'amb_day3'], amb_night: ['amb_night', 'amb_night2'], amb_rain: ['amb_rain', 'amb_rain2'] };
const MUSIC = { day: 'music_day', day2: 'music_day2', summer: 'music_summer', fall: 'music_fall', winter: 'music_winter', festival: 'music_festival', evening: 'music_evening', rain: 'music_rain', night: 'music_night', mine: 'music_mine', home: 'music_home', title: 'music_title' };

let ctx, master, sfxGain, ambGain, musicGain;
const buf = {};
const amb = {};
const music = {};
let currentMusic = null;

export async function initAudio(onProgress) {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
  comp.connect(master);
  // a touch of shared reverb for SFX so they sit in the world
  const rev = ctx.createConvolver(); rev.buffer = impulse(1.6); const revGain = ctx.createGain(); revGain.gain.value = 0.16;
  rev.connect(revGain); revGain.connect(comp);
  sfxGain = ctx.createGain(); sfxGain.connect(comp); sfxGain.connect(rev);
  ambGain = ctx.createGain(); ambGain.connect(comp);
  musicGain = ctx.createGain(); musicGain.connect(master);
  applyVolumes();
  const names = [...SFX, ...new Set([...AMB, ...Object.values(AMB_VARIANTS).flat()])];
  let done = 0;
  await Promise.all(names.map(async n => {
    try {
      const r = await fetch(`assets/audio/${n}.mp3`);
      buf[n] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) { console.warn('audio', n, e); }
    onProgress && onProgress(++done / names.length);
  }));
  for (const [k, n] of Object.entries(MUSIC)) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(musicGain);
    const els = [0, 1].map(j => {
      const el = new Audio(); el.preload = 'none'; el.crossOrigin = 'anonymous'; el.dataset.src = `assets/audio/${n}.mp3`;
      const src = ctx.createMediaElementSource(el); const eg = ctx.createGain(); eg.gain.value = j === 0 ? 1 : 0;
      src.connect(eg); eg.connect(g);
      return { el, g: eg };
    });
    music[k] = { g, els, cur: 0, playing: false };
  }
  for (const n of AMB) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(ambGain);
    amb[n] = { g, src: null };
  }
}
function impulse(sec) {
  const rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  return b;
}

export function resumeAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume();
  for (const n of AMB) {
    if (amb[n].src) continue;
    const vars = (AMB_VARIANTS[n] || [n]).filter(v => buf[v]);
    amb[n].vars = vars.map((v, k) => {
      const s = ctx.createBufferSource(); s.buffer = buf[v]; s.loop = true;
      // skip mp3 encoder padding at both ends so the loop point is seamless
      s.loopStart = 0.06; s.loopEnd = Math.max(0.5, buf[v].duration - 0.06);
      const g = ctx.createGain(); g.gain.value = k === 0 ? 1 : 0;
      s.connect(g); g.connect(amb[n].g); s.start(0, 0.06 + Math.random() * (buf[v].duration * 0.5));
      return { s, g };
    });
    amb[n].src = true; amb[n].cur = 0;
  }
}

export function applyVolumes() {
  if (!ctx) return;
  sfxGain.gain.value = G.settings.sfx;
  ambGain.gain.value = G.settings.sfx * 0.8;
  musicGain.gain.value = G.settings.music;
}

export function play(name, { vol = 1, rate = 1, vary = 0.07, pan = 0, delay = 0 } = {}) {
  if (!ctx || !buf[name] || ctx.state !== 'running') return;
  const s = ctx.createBufferSource();
  s.buffer = buf[name];
  s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  const g = ctx.createGain(); g.gain.value = vol;
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
  s.connect(g); node.connect(sfxGain);
  s.start(ctx.currentTime + delay);
  return s;
}

/** positional-ish: volume & pan from a world position relative to the player */
export function playAt(name, pos, opts = {}) {
  const p = G.player ? G.player.pos : pos;
  const dx = pos.x - p.x, dz = pos.z - p.z, d = Math.hypot(dx, dz);
  const vol = (opts.vol ?? 1) * Math.max(0, 1 - d / 18);
  if (vol < 0.02) return;
  play(name, { ...opts, vol, pan: dx / 10 });
}

/** synthesized dialogue blip (Animal-Crossing-ish chirp), pitch per character */
export function blip(freq) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = 'triangle';
  const fr = freq * (0.9 + Math.random() * 0.25);
  o.frequency.setValueAtTime(fr, t); o.frequency.exponentialRampToValueAtTime(fr * 1.15, t + 0.05);
  f.type = 'lowpass'; f.frequency.value = 2400;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  o.connect(f); f.connect(g); g.connect(sfxGain);
  o.start(t); o.stop(t + 0.08);
}

/** levels: {amb_day, amb_night, amb_rain} 0..1 */
let ambCycle = 0;
export function setAmbience(levels) {
  if (!ctx) return;
  // slowly rotate between recorded variants so beds never audibly repeat
  if (++ambCycle % 50 === 0) for (const n of AMB) {
    const a = amb[n]; if (!a.vars || a.vars.length < 2) continue;
    a.cur = (a.cur + 1) % a.vars.length;
    a.vars.forEach((v, k) => v.g.gain.setTargetAtTime(k === a.cur ? 1 : 0, ctx.currentTime, 2.5));
  }
  for (const n of AMB) amb[n].g.gain.setTargetAtTime(levels[n] || 0, ctx.currentTime, 1.2);
}

// random one-shot critters layered on top of the beds so ambience never feels looped
let critterT = 3;
export function updateCritters(dt, hour, rain, title) {
  if (!ctx || ctx.state !== 'running') return;
  critterT -= dt;
  if (critterT > 0) return;
  critterT = 3 + Math.random() * 7;
  if (G.indoors && G.room === 'mine') { play('drip', { vol: 0.25, pan: Math.random() * 1.6 - 0.8, vary: 0.2 }); critterT = 1.5 + Math.random() * 3; return; }
  if (G.indoors) return;
  if (rain) { if (Math.random() < 0.25) play('frog', { vol: 0.12, pan: Math.random() * 2 - 1 }); return; }
  const pan = Math.random() * 1.6 - 0.8;
  if (hour >= 5.5 && hour < 19.5) {
    const r = Math.random();
    const n = r < 0.33 ? 'bird1' : r < 0.66 ? 'bird2' : r < 0.9 ? 'bird3' : 'crow';
    play(n, { vol: (n === 'crow' ? 0.1 : 0.16) * (title ? 0.7 : 1), pan, vary: 0.12 });
  } else {
    play(Math.random() < 0.7 ? 'frog' : 'owl', { vol: 0.13, pan, vary: 0.1 });
  }
}

function startEl(e) { if (!e.el.src) e.el.src = e.el.dataset.src; e.el.play().catch(() => {}); }
/** which: key of MUSIC or null */
export function setMusic(which, vol = 1) {
  if (!ctx) return;
  for (const [k, m] of Object.entries(music)) {
    const target = k === which ? 0.75 * vol : 0;
    m.g.gain.setTargetAtTime(target, ctx.currentTime, 1.8);
    if (k === which && !m.playing) { m.playing = true; const e = m.els[m.cur]; e.g.gain.value = 1; startEl(e); }
  }
  if (which !== currentMusic) {
    const prev = currentMusic;
    currentMusic = which;
    if (prev && music[prev]) setTimeout(() => { if (currentMusic !== prev) { music[prev].playing = false; music[prev].els.forEach(e => e.el.pause()); } }, 8000);
  }
  // seamless looping: crossfade into the second copy a few seconds before the end
  for (const m of Object.values(music)) {
    if (!m.playing) continue;
    const a = m.els[m.cur], b = m.els[1 - m.cur];
    if (a.el.duration && a.el.currentTime > a.el.duration - 4.5) {
      b.el.currentTime = 0; startEl(b);
      const now = ctx.currentTime;
      b.g.gain.cancelScheduledValues(now); b.g.gain.setValueAtTime(0, now); b.g.gain.linearRampToValueAtTime(1, now + 4);
      a.g.gain.cancelScheduledValues(now); a.g.gain.setValueAtTime(1, now); a.g.gain.linearRampToValueAtTime(0, now + 4);
      m.cur = 1 - m.cur;
      const old = a.el; setTimeout(() => old.pause(), 4600);
    }
  }
}

export function musicDuck(v) { if (musicGain) musicGain.gain.setTargetAtTime(G.settings.music * v, ctx.currentTime, 0.3); }
