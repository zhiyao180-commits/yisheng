// 测试用人机：自动跟随最近的真人玩家。只读模拟状态、只输出左右跳三个按键，与真人遵守同一套物理。
(function (root) {
  function create(sim, botIds) {
    const st = {};                                   // 每个人机的记忆
    const T = 32;
    return function tick() {
      const C = sim.constructor.C || { PW: 22, PH: 28 };
      const PW = C.PW || 22, PH = C.PH || 28;
      const humans = sim.players.filter(p => !botIds.has(p.id));
      for (const b of sim.players) {
        if (!botIds.has(b.id)) continue;
        const s = st[b.id] || (st[b.id] = { hold: 0, stuck: 0, lastX: b.x, cool: 0, pull: 0, air: 0 });
        const inp = { l: 0, r: 0, j: 0 };
        if (!humans.length) { sim.setInput(b.id, inp); continue; }
        let h = humans[0];
        for (const q of humans) if (Math.abs(q.x - b.x) < Math.abs(h.x - b.x)) h = q;

        const bx = b.x + PW / 2, by = b.y + PH, hx = h.x + PW / 2, hy = h.y + PH;
        const dx = hx - bx, dy = hy - by;              // dy < 0：真人在上面
        const dir = dx > 0 ? 1 : -1;
        const col = Math.floor(bx / T), row = Math.floor((by - 1) / T);   // 脚所在格
        const front = Math.floor((bx + dir * (PW / 2 + 6)) / T);
        let move = 0, jump = false;

        const far = Math.abs(dx) > 40, above = dy < -20 && Math.abs(dx) < 4 * T;
        if (far || above) move = dir;
        if (b.grounded && b.stand == null) s.air = 0;
        const hDir = h.inp.r ? 1 : h.inp.l ? -1 : 0;
        // 站在别人头上、底下的人正往前顶 → 顺着他的方向起跳，翻上高台
        let boost = false;
        if (b.stand != null && hDir) { move = hDir; boost = true; s.air = hDir; }
        else if (!b.grounded && s.air) move = s.air;          // 空中保持起跳方向
        // 真人在下方、正朝我这边使劲（或跳）→ 往反方向走，用绳子把他拉上来
        else if (b.grounded && dy > 20 && Math.abs(dx) < 6 * T) {
          if (dy > 40 && (hDir === -dir || h.inp.j || !h.grounded)) s.pull = 90;   // 触发后持续拉 1.5 秒
          if (s.pull > 0) { move = -dir; s.pull--; }
        } else s.pull = 0;
        // 头顶有落石（还没落下）的那一列不能停：往真人那边多走一步，走不了就后退
        const rockAbove = (cx) => { for (let y = row - 1; y >= 0; y--) { const c = sim.tile(cx, y);
          if (c === 'T') return sim.dyn[sim.dynAt[y * sim.L.w + cx]].s < 2; if (sim.solidAt(cx, y)) return false; } return false; };
        const cols = [Math.floor((b.x + 1) / T), Math.floor((b.x + PW - 1) / T)];
        if (!move && b.grounded && cols.some(rockAbove)) move = rockAbove(col + dir) || rockAbove(col + 2 * dir) ? -dir : dir;

        if (move && b.grounded) {
          const tile = (x, y) => sim.tile(x, y);
          const deadly = (x, y) => { const c = tile(x, y); if (c === '^') return true;
            if (c === 'P') { const d = sim.dyn[sim.dynAt[y * sim.L.w + x]]; return d && d.s >= 1; } return false; };
          const wall = sim.solidAt(front, row) || sim.solidAt(front, row - 1);
          const onMover = (tx) => (sim.movers || []).some(m => tx * T + T > m.x && tx * T < m.x + m.w && Math.abs(m.y - (row + 1) * T) < 10);
          const ground = sim.solidAt(front, row + 1) || sim.solidAt(front + dir, row + 1) || onMover(front) || onMover(front + dir);
          let ceil = false;                                      // 头顶三格内有倒刺 → 不能跳
          for (let y = row - 3; y < row; y++) for (const x of [col, front, front + dir]) if (sim.tile(x, y) === 'v') ceil = true;
          const spike = deadly(front, row) || deadly(front + dir, row) || deadly(front, row + 1);
          // 真人明显在下方且就在坑里 → 直接走下去，不跳
          const goDown = dy > 20 && Math.abs(dx) < 3 * T;
          if (wall && !sim.solidAt(front, row - 2)) jump = true;
          else if (!ground && !goDown) jump = true;
          if (spike) jump = true;
          if (above && Math.abs(dx) < 2.5 * T) jump = true;
          if (boost) jump = true;
          if (s.pull > 0) jump = jump && (wall || spike);
          if (ceil && jump) { jump = false; if (!ground) move = 0; }   // 等平台过来，或等真人带路   // 拉人时不乱跳
          // 卡住了：按着方向却没动
          if (Math.abs(b.x - s.lastX) < 0.3) s.stuck += 1; else s.stuck = 0;
          if (s.stuck > 25) { jump = true; s.stuck = 0; }
        } else s.stuck = 0;
        s.lastX = b.x;

        // 跳跃需要"按下"的瞬间：起跳后在上升中保持按住，落地后松开一帧
        if (s.cool > 0) s.cool--;
        if (jump && s.cool === 0 && !b.inp.j) { s.hold = 18; s.cool = 20; }
        if (s.hold > 0) { inp.j = 1; s.hold--; if (b.vy > 0) s.hold = 0; }

        if (move > 0) inp.r = 1; else if (move < 0) inp.l = 1;
        // 吊在半空时朝真人方向使劲
        if (!b.grounded && !move && Math.abs(dx) > 20) { if (dx > 0) inp.r = 1; else inp.l = 1; }
        sim.setInput(b.id, inp);
      }
    };
  }
  const api = { create };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeFollow = api;
})(this);
