// Hollowbrook smoke test — paste into the page console (or run via a JS tool) on the title screen.
(async () => { try {
  const G = __G, Gm = __Game, W = __World, wait = ms => new Promise(r => setTimeout(r, ms));
  const res = window.__smokeRes = [];
  const ok = (name, cond, info = '') => res.push(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`);
  const move = async (key, n = 30) => { const a = G.player.pos.clone(); __keys[key] = true; __tick(n); __keys[key] = false; return a.distanceTo(G.player.pos); };
  localStorage.removeItem('hollowbrook_save_v2');
  document.getElementById('btn-new').click();
  if (document.getElementById('title-confirm').classList.contains('show')) document.getElementById('tc-yes').click();
  __tick(5); await wait(100);
  ok('naming screen', !!document.getElementById('nm-ok'));
  document.getElementById('nm-name').value = 'Smoke'; document.getElementById('nm-ok').click(); __tick(3);
  ok('new game started', !G.title && G.farmerName === 'Smoke' && !G.ui);
  G.minutes = 9 * 60;
  ok('can walk outdoors', (await move('KeyD', 20)) > 1);
  // farming
  G.player.pos.set(14.5, 0, 13.4); G.player.dir.set(0, 1); W.removeObj(14, 14);
  G.hot = 0; __tick(3); Gm.primaryAction(14, 14); __tick(25); await wait(20);
  ok('tilled', !!W.T.soil[14 * 56 + 14]);
  G.hot = 6; __tick(2); Gm.primaryAction(14, 14); __tick(20); await wait(20);
  ok('planted', !!W.T.crop[14 * 56 + 14]);
  G.hot = 1; __tick(2); Gm.primaryAction(14, 14); __tick(25); await wait(20);
  ok('watered', W.T.soil[14 * 56 + 14] && W.T.soil[14 * 56 + 14].wet);
  // house
  G.player.pos.set(13.5, 0, 9.9); G.player.dir.set(0, -1); __tick(3);
  Gm.interact(13, 8); await wait(700); __tick(5);
  ok('entered house', G.indoors && G.room === 'house');
  ok('can walk indoors', (await move('KeyW', 15)) > 0.5);
  Gm.addItem('egg', 1); G.player.pos.set(W.IO.x - 1.5, 0, W.IO.z - 1.4); __tick(3);
  Gm.cook({ id: 'omelet', needs: { egg: 1 } }); __tick(60); await wait(20);
  ok('cooked', Gm.count('omelet') >= 1);
  // sleep -> summary -> continue -> can move
  Gm.sleep(false); await wait(1300); __tick(5);
  const btn = document.getElementById('sum-ok'); ok('summary shown', !!btn);
  if (btn) btn.click(); await wait(900); __tick(10);
  ok('morning: ui free', !G.ui, String(G.ui));
  ok('morning: indoors', G.indoors && G.room === 'house');
  ok('morning: not inside a wall', !W.colliderAt(Math.floor(G.player.pos.x), Math.floor(G.player.pos.z)));
  ok('morning: can walk', (await move('KeyS', 20)) > 0.5, G.player.pos.toArray().map(v => v.toFixed(2)).join(','));
  ok('crop grew', W.T.crop[14 * 56 + 14] && W.T.crop[14 * 56 + 14].age >= 1);
  // leave the house
  G.player.pos.set(W.IO.x + 0.5, 0, W.IO.z + 2.5); __keys.KeyS = true; __tick(20); __keys.KeyS = false; await wait(700); __tick(5);
  ok('left house', !G.indoors);
  await wait(1500); __tick(40); G.minutes = 11 * 60;
  // mine floors
  G.player.pos.set(34.9, 0, 5.8); G.player.dir.set(0, -1); __tick(3); Gm.interact(34, 4); await wait(700); __tick(5);
  ok('entered mine', G.room === 'mine');
  const keys1 = [...W.MINE.objs.keys()].sort().join('|');
  const rock = [...W.MINE.objs.values()].find(o => o.kind === 'cave_rock') || { x: 0, z: 0 };
  ok('mine has rocks', rock.x !== 0, `room=${G.room} objs=${W.MINE.objs.size}`);
  G.hot = 3; G.player.pos.set(rock.x + 0.5, 0, rock.z + 1.3); G.player.dir.set(0, -1); __tick(3); Gm.primaryAction(rock.x, rock.z); __tick(30); await wait(20);
  ok('rock broken', !W.MINE.objs.has(`${rock.x - W.MO.x},${rock.z - W.MO.z}`));
  Gm.descendMine(2); await wait(700); __tick(10);
  ok('floor 2 layout differs', [...W.MINE.objs.keys()].sort().join('|') !== keys1);
  ok('slimes on floor 2', (G.slimes || []).length > 0);
  ok('can walk in mine', (await move('KeyS', 15)) > 0.3);
  Gm.exitMine(); await wait(700); __tick(5);
  G.player.pos.set(34.9, 0, 5.8); __tick(3); Gm.interact(34, 4); await wait(700); __tick(5);
  ok('mined rock stays mined', !W.MINE.objs.has(`${rock.x - W.MO.x},${rock.z - W.MO.z}`));
  Gm.exitMine(); await wait(700); __tick(5);
  // woods
  G.player.pos.set(4.5, 0, 23.0); __keys.KeyA = true; __tick(20); __keys.KeyA = false; await wait(700); __tick(5);
  ok('entered woods', G.room === 'woods' && G.indoors);
  ok('woods has forage', [...W.WOODS.objs.values()].some(o => o.kind === 'forage'));
  ok('can walk in woods', (await move('KeyA', 15)) > 0.5);
  G.player.pos.set(W.WO.x + 7.8, 0, W.WO.z); __keys.KeyD = true; __tick(25); __keys.KeyD = false; await wait(700); __tick(5);
  ok('left woods', !G.indoors && !G.room && G.player.pos.x < 8, G.player.pos.toArray().map(v => v.toFixed(1)).join(','));
  ok('can walk after woods', (await move('KeyD', 15)) > 0.5);
  // villager overlap
  const n = G.npcs.find(x => x.visible);
  if (n) { G.player.pos.copy(n.pos); G.player.pos.x += 0.05; __tick(10); ok('pushed out of villager', G.player.pos.distanceTo(n.pos) > 0.5); }
  // pass out -> continue -> can move
  G.minutes = 26 * 60 - 1; __tick(40); await wait(1300); __tick(5);
  const b2 = document.getElementById('sum-ok'); ok('pass-out summary', !!b2);
  if (b2) b2.click(); await wait(900); __tick(10);
  ok('after pass-out: can walk', (await move('KeyS', 20)) > 0.5);
  const errs = res.filter(r => r.startsWith('FAIL'));
  localStorage.removeItem('hollowbrook_save_v2');
  return `${res.length - errs.length}/${res.length} passed\n` + res.join('\n');
} catch (e) { return 'CRASH ' + e.stack + '\n' + (window.__smokeRes || []).join('\n'); } })();
