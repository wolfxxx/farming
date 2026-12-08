// Shared mutable game state.
export const W = 56, H = 44;
export const G = {
  scene: null, camera: null, renderer: null, composer: null,
  models: {},
  // time
  day: 1, season: 0, year: 1, minutes: 6 * 60, timeAcc: 0,
  weather: 'sun', tomorrow: 'sun',
  // player
  gold: 500, energy: 270, maxEnergy: 270, water: 40, waterMax: 40,
  inventory: [], invSize: 30, hot: 0, skills: {}, upgrades: {}, collection: {}, heartEvents: {}, met: {}, chatIdx: {}, dayStats: {}, talking: null, hitStop: 0, shake: 0,
  shipped: [], // {id,count}
  friendship: { hazel: 0, tobias: 0 }, talkedToday: {}, giftedToday: {},
  stats: {}, questsDone: {}, chickens: 3, mailRead: false,
  ui: null, // name of the open modal ui (blocks gameplay)
  title: true,
  started: false,
  settings: { music: 0.55, sfx: 0.85 },
  t: 0, // seconds since start (render clock)
};

export const idx = (x, z) => z * W + x;
export const inMap = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
