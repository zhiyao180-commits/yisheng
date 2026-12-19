// 打印第一次死亡前的轨迹：node test/trace_script.js 关卡名 [人数] [第几次死亡]
const D = require('../shared/levels_more.js').concat(require('../shared/levels_hard.js')), { Sim } = require('../shared/sim.js'), SB = require('./script_bot.js'), S = Object.assign({}, require('./scripts.js'), require('./scripts_hard.js'));
const name = process.argv[2], n = +(process.argv[3] || 2), which = +(process.argv[4] || 1);
const L = D.find(l => l.name === name); const sim = new Sim([L]);
for (let k = 0; k < n; k++) sim.addPlayer(k + 1, 'P' + (k + 1), k); sim.load(0);
const bot = SB.make(sim, S[name], () => {}); const H = []; let c = 0;
for (let f = 0; f < 60 * 240; f++) {
  bot.tick(); sim.step();
  const ev = sim.events.map(e => e.e).filter(e => e !== 'jump').join(',');
  H.push(`${sim.time.toFixed(2)} 步${bot.step} ` + sim.players.map(p => `${SB.cx(p).toFixed(2)}/${SB.fy(p).toFixed(2)}${p.inp.l ? 'L' : ''}${p.inp.r ? 'R' : ''}${p.inp.j ? 'J' : ''}${p.grounded ? 'g' : ''}`).join(' | ') + ' ' + ev);
  const d = sim.events.find(e => e.e === 'dead'); sim.events = [];
  if (d && ++c >= which) { const p = sim.players.find(q => q.id === d.id); console.log('死者', d.id, 'spike', sim.touchSpike(p), 'crushed', sim.crushed, 'ext', sim.ext && sim.extKill(p)); console.log(H.slice(-70).filter((_, i) => i % 5 === 4).join('\n')); break; }
  if (sim.phase === 'clear') { console.log('CLEAR'); break; }
}
