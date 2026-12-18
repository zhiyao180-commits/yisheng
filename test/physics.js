const { Sim, C } = require('../shared/sim.js');
const T = C.T;
function mk(grid, spawn) {
  const h = grid.length, w = grid[0].length;
  return [{ name: 't', sub: '', w, h, grid, spawn, signs: [], links: {} }];
}
function run(s, n, f) { for (let i = 0; i < n; i++) { if (f) f(i); s.step(); } }
let ok = true; const check = (name, c, info = '') => { console.log((c ? 'PASS ' : 'FAIL ') + name, info); if (!c) ok = false; };

// 1 跳高
{ const g = Array(12).fill('.'.repeat(30)); g[10] = '#'.repeat(30); g[11] = g[10];
  const s = new Sim(mk(g, { x: 5, y: 9 })); const p = s.addPlayer(1);
  run(s, 5); const y0 = p.y; let minY = y0;
  run(s, 60, i => { s.setInput(1, { j: i < 40 }); minY = Math.min(minY, p.y); });
  const h = (y0 - minY) / T; check('跳高在 2~3 格之间', h > 2.05 && h < 2.9, h.toFixed(2) + ' 格'); }

// 2/3 跳坑：4 格可过，5 格不可过
for (const gap of [4, 5]) {
  const row = '#'.repeat(10) + '.'.repeat(gap) + '#'.repeat(15);
  const g = Array(12).fill('.'.repeat(row.length)); g[10] = row; g[11] = row;
  const s = new Sim(mk(g, { x: 1, y: 9 })); const p = s.addPlayer(1);
  let jumped = false;
  run(s, 200, () => { const front = p.x + C.PW; const jj = !jumped && front > 10 * T + 18; if (jj) jumped = true; s.setInput(1, { r: 1, j: jj || (jumped && p.vy < 0) }); });
  const passed = p.x > (10 + gap) * T && s.phase === 'play';
  check(`${gap} 格坑${gap === 4 ? '可' : '不可'}跳过`, gap === 4 ? passed : !passed, 'x=' + (p.x / T).toFixed(1));
}

// 4 叠人登 3 格墙；单人登不上
{ const W = 30; const g = Array(14).fill('.'.repeat(W)).map((r, y) => y >= 12 ? '#'.repeat(W) : (y >= 9 ? '.'.repeat(15) + '#'.repeat(15) : r));
  const s = new Sim(mk(g, { x: 12, y: 11 })); const a = s.addPlayer(1), b = s.addPlayer(2);
  a.x = 13 * T + 4; b.x = 13 * T + 4; b.y = a.y - C.PH - 10; // b 落在 a 头上
  run(s, 30);
  check('能站在队友头上', Math.abs(b.y + C.PH - a.y) < 1, (b.y + C.PH - a.y).toFixed(2));
  run(s, 50, i => s.setInput(2, { r: 1, j: i < 35 }));
  check('叠人可登上三格墙', b.y + C.PH <= 9 * T + 1 && b.x > 15 * T, `b=(${(b.x / T).toFixed(1)},${((b.y + C.PH) / T).toFixed(1)})`);
  // 5 上去的人往前走把队友拽上来
  run(s, 200, () => { s.setInput(2, { r: 1 }); s.setInput(1, { r: 1 }); });
  check('先上去的人能把队友拽上墙', a.y + C.PH <= 9 * T + 1, `a 脚底=${((a.y + C.PH) / T).toFixed(2)} 格`);
  const s2 = new Sim(mk(g, { x: 12, y: 11 })); const c = s2.addPlayer(1);
  run(s2, 80, i => s2.setInput(1, { r: 1, j: i % 40 < 30 }));
  check('单人登不上三格墙', c.y + C.PH > 9 * T + 1);
}

// 6 吊人：站稳者能扛住悬空的队友一段时间
{ const W = 30; const g = Array(16).fill('.'.repeat(W)).map((r, y) => y >= 10 ? '#'.repeat(12) + '.'.repeat(18) : r);
  const s = new Sim(mk(g, { x: 8, y: 9 })); const a = s.addPlayer(1), b = s.addPlayer(2);
  b.x = 13 * T; b.y = 9 * T;
  run(s, 120); // 2 秒
  check('站稳的人能吊住队友 2 秒', s.phase === 'play' && a.y + C.PH <= 10 * T + 1, `a.x=${(a.x / T).toFixed(2)} b 深度=${((b.y - 9 * T) / T).toFixed(1)} 格`);
  run(s, 120, () => s.setInput(1, { l: 1 }));
  check('往回走能把悬空队友拉上来', b.y + C.PH <= 10 * T + 1 && s.phase === 'play', `b.x=${(b.x / T).toFixed(1)} 脚底=${((b.y + C.PH) / T).toFixed(2)}`);
}
// 7 所有关卡：出生点不卡墙、无 NaN
{ const LV = require('../shared/levels.js');
  LV.forEach((l, i) => { const s = new Sim(LV); s.load(i); for (let k = 0; k < 5; k++) s.addPlayer(k);
    run(s, 120); const bad = s.players.some(p => isNaN(p.x) || s.boxSolid(p.x, p.y, C.PW, C.PH));
    check(`关卡 ${i + 1}「${l.name}」出生稳定`, !bad && s.phase === 'play', s.phase); });
}
process.exit(ok ? 0 : 1);
