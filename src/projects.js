// Valley Projects: a long-term goal. Fund each project with materials and gold at the notice board;
// each one visibly changes Hollowbrook. Finish all four to restore the valley.
import * as THREE from 'three';
import { G, W } from './state.js';
import { T, placeObj, removeObj, POS, stdPatch, makeFader, removeFader } from './world.js';

export const PROJECTS = [
  { id: 'orchard', name: "Odell's Orchard", icon: '🍎', needs: { wood: 40, fiber: 30, fertilizer: 5 }, gold: 800, by: 'hazel',
    desc: 'Replant three fruit trees on the east edge of your farm. Apples every season but winter.' },
  { id: 'dock', name: 'Pond Dock', icon: '🎣', needs: { wood: 60, stone: 30 }, gold: 1500, by: 'tobias',
    desc: 'A little wooden dock out into the pond. Fish bite faster from the end of it — and the rare koi come closer.' },
  { id: 'fountain', name: 'Fountain Lights', icon: '⛲', needs: { copper: 10, quartz: 5 }, gold: 1200, by: 'june',
    desc: 'Crystal lamps set into the town fountain, glowing every night.' },
  { id: 'bandstand', name: "Felix's Bandstand", icon: '🎵', needs: { wood: 80, stone: 40, copper: 8 }, gold: 2500, by: 'felix',
    desc: 'A proper stage by the square. Felix plays there every evening, and the whole town gathers round.' },
];

const DOCK_TILES = [[35, 25], [36, 25], [37, 25]];
export const isDock = (x, z) => G.projects && G.projects.dock && DOCK_TILES.some(([dx, dz]) => dx === x && dz === z);

let built = {}, objs = [];
/** build the world changes for every finished project (called on load and when a project completes) */
export function applyProjects() {
  const P = G.projects || {};
  if (P.dock && !built.dock) {
    built.dock = true;
    const g = new THREE.Group();
    const wood = stdPatch(new THREE.MeshStandardMaterial({ color: '#9a6a3f', roughness: 0.85 })), dark = stdPatch(new THREE.MeshStandardMaterial({ color: '#6b4528', roughness: 0.9 }));
    for (let k = 0; k < 11; k++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 1.0), k % 3 ? wood : dark); pl.position.set(34.6 + k * 0.29, 0.14, 25.5); pl.rotation.y = (k % 2 ? 0.02 : -0.02); pl.castShadow = true; pl.receiveShadow = true; g.add(pl); }
    for (const [x, z] of [[34.7, 25.05], [34.7, 25.95], [36.3, 25.05], [36.3, 25.95], [37.85, 25.05], [37.85, 25.95]]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 6), dark); post.position.set(x, 0.05, z); post.castShadow = true; g.add(post); }
    G.scene.add(g); objs.push(g);
    for (const [x, z] of DOCK_TILES) { const i = z * W + x; T.block[i] = 0; T.special[i] = 'dock'; }
  }
  if (P.fountain && !built.fountain) {
    built.fountain = true;
    G.fountainLights = [];
    const cols = ['#7ad8ff', '#ff8ad8', '#ffd84a'];
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2;
      const m = new THREE.MeshStandardMaterial({ color: cols[k], emissive: cols[k], emissiveIntensity: 0.3, roughness: 0.1, flatShading: true });
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), m); c.scale.y = 1.8;
      c.position.set(POS.fountain.x + Math.cos(a) * 1.05, 0.62, POS.fountain.z + Math.sin(a) * 1.05); G.scene.add(c); objs.push(c);
      const l = new THREE.PointLight(cols[k], 0, 5, 1.6); l.position.copy(c.position).setY(0.9); G.scene.add(l); objs.push(l);
      G.fountainLights.push({ m, l });
    }
  }
  if (P.bandstand && !built.bandstand) {
    built.bandstand = true;
    const g = new THREE.Group(), cx = 50.5, cz = 24.5;
    const wood = stdPatch(new THREE.MeshStandardMaterial({ color: '#b07a48', roughness: 0.8 })), white = stdPatch(new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.7 })), roof = stdPatch(new THREE.MeshStandardMaterial({ color: '#b9624c', roughness: 0.8, flatShading: true }));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.12, 8), wood); deck.position.set(cx, 0.06, cz); deck.receiveShadow = true; deck.castShadow = true; g.add(deck);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), white); p.position.set(cx + Math.cos(a) * 1.4, 1.2, cz + Math.sin(a) * 1.4); p.castShadow = true; g.add(p);
      if (k !== 2) { const rail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.06), white); const a2 = a + Math.PI / 8; rail.position.set(cx + Math.cos(a2) * 1.3, 0.55, cz + Math.sin(a2) * 1.3); rail.rotation.y = -a2 + Math.PI / 2; g.add(rail); } }
    const rf = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.9, 8), roof); rf.position.set(cx, 2.7, cz); rf.rotation.y = Math.PI / 8; rf.castShadow = true; g.add(rf);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: '#ffd84a', metalness: 0.6, roughness: 0.3 })); top.position.set(cx, 3.2, cz); g.add(top);
    const bunt = ['#ff7aa8', '#7ac8ff', '#ffd84a', '#9be36a'];
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 3), new THREE.MeshStandardMaterial({ color: bunt[k % 4], side: THREE.DoubleSide })); f.position.set(cx + Math.cos(a) * 1.5, 2.1, cz + Math.sin(a) * 1.5); f.rotation.x = Math.PI; g.add(f); }
    const l = new THREE.PointLight('#ffc070', 0, 7, 1.5); l.position.set(cx, 2.1, cz); g.add(l); G.bandLight = l;
    G.scene.add(g); objs.push(g); G.bandFader = makeFader(g, [48.6, 52.4, 21.2, 25.2], 0.3); G.bandFader.when = () => G.minutes >= 16.8 * 60 && G.minutes < 21.5 * 60;
    // Felix plays here in the evenings now
    const fel = (G.npcs || []).find(n => n.id === 'felix');
    if (fel) for (const s of fel.schedule) if (s.pose === 'lute') { s.x = cx; s.z = cz + 0.35; s.face = 0; }
  }
}
/** places the orchard trees once, when the project completes (they are saved as farm objects afterwards) */
export function plantOrchard() {
  let n = 0;
  for (const [x, z] of [[31, 14], [31, 17], [31, 20], [29, 14], [29, 17], [29, 20], [27, 14]]) {
    if (n >= 3) break;
    const i = z * W + x;
    if (T.block[i] || T.soil[i] || T.crop[i]) continue;
    if (T.obj[i]) removeObj(x, z);
    placeObj('fruit', x, z, { ripe: G.season !== 3 }); n++;
  }
}
/** nightly glow for the fountain crystals & the bandstand lamp */
export function updateProjects(glow, t) {
  for (const f of G.fountainLights || []) { f.m.emissiveIntensity = 0.3 + glow * 2.2 + Math.sin(t * 2) * 0.15 * glow; f.l.intensity = glow * 3.5; }
  if (G.bandLight) G.bandLight.intensity = glow * 6;
}
export function resetProjects() {
  for (const o of objs) G.scene.remove(o); objs = []; built = {}; G.fountainLights = []; G.bandLight = null; if (G.bandFader) { removeFader(G.bandFader); G.bandFader = null; }
  for (const [x, z] of DOCK_TILES) { const i = z * W + x; if (T.special[i] === 'dock') { T.block[i] = 1; T.special[i] = 'water'; } }
  const fel = (G.npcs || []).find(n => n.id === 'felix');
  if (fel) for (const s of fel.schedule) if (s.pose === 'lute') { s.x = 48.7; s.z = 15.6; s.face = -Math.PI / 2; }
}
