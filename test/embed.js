// 嵌入检测：每一帧检查是否有角色与实心地块重叠
const LEVELS = require('../shared/levels.js');
const { Sim, C } = require('../shared/sim.js');
const { makeBots, CFG } = require('./bot.js');
let total = 0;
for (const lv of [0, 1]) for (let n = 2; n <= 6; n++) {
  const sim = new Sim(LEVELS); for (let i = 0; i < n; i++) sim.addPlayer(i + 1, 'P', i); sim.load(lv);
  const bot = makeBots(sim, CFG[lv] || {});
  const hits = {};
  for (let f = 0; f < 60 * 90; f++) {
    bot();
    const before = sim.players.map(p => ({ id: p.id, x: p.x, y: p.y, st: p.stand }));
    sim.step(); sim.events = [];
    if (sim.phase !== 'play') continue;
    for (const p of sim.players) if (sim.boxSolid(p.x + 1, p.y + 1, C.PW - 2, C.PH - 2)) {
      const k = Math.floor(p.x / 32) + ',' + Math.floor(p.y / 32);
      if (!hits[k]) { hits[k] = 1; total++; const b = before.find(q => q.id === p.id);
        console.log(`第${lv + 1}关 ${n}人 帧${f} 角色${p.id} 位置(${(p.x / 32).toFixed(2)},${((p.y + 28) / 32).toFixed(2)}) 上一帧(${(b.x / 32).toFixed(2)},${((b.y + 28) / 32).toFixed(2)}) grounded=${p.grounded} 脚下=${b.st}`); }
    }
  }
}
console.log('嵌入次数', total);
