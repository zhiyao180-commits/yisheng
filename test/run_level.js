const LEVELS = require('../shared/levels.js');
const { Sim } = require('../shared/sim.js');
const { makeBots, CFG } = require('./bot.js');
const lv = +(process.argv[2] || 0), n = +(process.argv[3] || 4), secs = +(process.argv[4] || 240);
const sim = new Sim(LEVELS); for (let i = 0; i < n; i++) sim.addPlayer(i + 1, 'P' + (i + 1), i); sim.load(lv);
const bot = makeBots(sim, CFG[lv] || {});
const log = [];
let deathsAt = [];
for (let f = 0; f < secs * 60; f++) {
  bot(); sim.step();
  for (const e of sim.events) if (e.e === 'dead') deathsAt.push([(f / 60).toFixed(1), Math.round(Math.max(...sim.players.map(p => p.x)) / 32)]);
  if (sim.events.some(e => e.e === 'clear')) { console.log('CLEAR at', (f / 60).toFixed(1), 's'); break; }
  sim.events = [];
  if (f % 300 === 0) console.log((f / 60).toFixed(0) + 's', sim.phase, 'x:', sim.players.map(p => (p.x / 32).toFixed(1) + '/' + ((p.y + 28) / 32).toFixed(1)).join(' '), 'key', sim.key && sim.key.carrier, 'door', sim.doorOpen);
}
console.log('deaths', sim.deaths, JSON.stringify(deathsAt.slice(0, 20)));
