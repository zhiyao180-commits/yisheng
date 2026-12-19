// 用法：node test/run_script.js 关卡名 [人数=2]
const D = require('../shared/levels_more.js').concat(require('../shared/levels_hard.js')), { Sim } = require('../shared/sim.js'), SB = require('./script_bot.js'), S = Object.assign({}, require('./scripts.js'), require('./scripts_hard.js'));
const name = process.argv[2], n = +(process.argv[3] || 2);
const L = D.find(l => l.name === name); const sim = new Sim([L]);
for (let k = 0; k < n; k++) sim.addPlayer(k + 1, 'P' + (k + 1), k); sim.load(0);
const bot = SB.make(sim, S[name], (m) => console.log(m));
for (let f = 0; f < 60 * 240; f++) { bot.tick(); sim.step(); if (sim.phase === 'clear') { console.log(`CLEAR ${sim.time.toFixed(1)}s 死亡 ${sim.deaths}`); process.exit(0); } if (bot.failed) break; sim.events = []; }
console.log('未通关', bot.failed || '超时'); process.exit(1);
