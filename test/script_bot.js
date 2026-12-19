// 脚本机器人：按关卡写好的步骤操作，只用左、右、跳三个键（和真人一样受物理限制）
// 步骤格式：{ name, a: 指令, b: 指令, until(sim, A, B), t: 超时秒数 }
// 指令：{ to: 目标格（角色中心）, jumpAt: [经过这些格时起跳], hop: 短跳, hold: 原地不动, dir: 强制方向, jump: 立刻起跳, high: 跳满 }
(function (root) {
  const C = (typeof require !== 'undefined' ? require('../shared/sim.js') : root.RopeSim).C;
  const cx = (p) => (p.x + C.PW / 2) / C.T, fy = (p) => (p.y + C.PH) / C.T;
  function make(sim, steps, log) {
    let i = 0, t = 0;
    const st = {};
    const ctl = (p, cmd) => {
      const s = st[p.id] || (st[p.id] = { hold: 0, prevJ: 0, last: cx(p) });
      const inp = { l: 0, r: 0, j: 0 };
      if (!cmd || cmd.hold) return inp;
      let dir = cmd.dir || 0;
      if (cmd.to != null) { const d = cmd.to - cx(p); if (Math.abs(d) > (cmd.tol || 0.18)) dir = d > 0 ? 1 : -1; }
      if (dir > 0) inp.r = 1; else if (dir < 0) inp.l = 1;
      let want = !!cmd.jump;
      if (cmd.jumpAt) for (const x of cmd.jumpAt) { const c = cx(p); if (p.grounded && ((dir > 0 && c >= x && s.last < x + 0.6 && c < x + 0.6) || (dir < 0 && c <= x && c > x - 0.6))) want = true; }
      if (cmd.autoWall && p.grounded && dir) {
        const T = C.T, front = Math.floor((p.x + (dir > 0 ? C.PW + 3 : -3)) / T), row = Math.floor((p.y + C.PH - 4) / T);
        if (sim.solidAt(front, row) && !sim.solidAt(front, row - 2)) want = true;
      }
      if (want && p.grounded && !s.prevJ) s.hold = cmd.hop ? (typeof cmd.hop === 'number' ? cmd.hop : 5) : 16;
      if (s.hold > 0) { inp.j = 1; s.hold--; }
      s.prevJ = inp.j; s.last = cx(p);
      return inp;
    };
    const api = {
      tick() {
        const ps = sim.players, A = ps[0], B = ps[1];
        if (i >= steps.length || sim.phase !== 'play') { if (sim.phase !== 'play') for (const p of ps) sim.setInput(p.id, {}); return; }
        if (sim.deaths !== api._d) {   // 有人死了：回到最近的存档步骤
          api._d = sim.deaths; let k = Math.min(i, steps.length - 1); while (k > 0 && !steps[k].cp) k--;
          if (log) log(`${sim.time.toFixed(1)}s  ☠ 死亡，从「${steps[k].name}」重来`); i = k; t = 0;
        }
        const s = steps[i];
        if (t === 0 && log) log(`${sim.time.toFixed(1)}s  ▶ ${s.name}`);
        sim.setInput(A.id, ctl(A, typeof s.a === 'function' ? s.a(sim, A, B) : s.a));
        sim.setInput(B.id, ctl(B, typeof s.b === 'function' ? s.b(sim, A, B) : s.b));
        t += C.DT;
        if (s.until && s.until(sim, A, B, t)) { i++; t = 0; }
        else if (t > (s.t || 10)) { if (log) log(`${sim.time.toFixed(1)}s  ✗ 超时：${s.name}  A=${cx(A).toFixed(2)},${fy(A).toFixed(2)} B=${cx(B).toFixed(2)},${fy(B).toFixed(2)}`); api.failed = s.name; i = steps.length; }
      },
      get step() { return i; }, failed: null, _d: 0,
      restartFrom(k) { i = k; t = 0; },
    };
    return api;
  }
  const api = { make, cx, fy };
  if (typeof module !== 'undefined') module.exports = api; else root.ScriptBot = api;
})(this);
