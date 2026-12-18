// 电脑角色：只通过“左/右/跳”三个输入操作，与真人完全相同的物理规则。
(function (root) {
const C = typeof require !== 'undefined' ? require('../shared/sim.js').C : root.RopeSim.C;
const T = C.T;

function makeBots(sim, cfg = {}) {
  const zones = (cfg.zones || (cfg.pillars ? [cfg.pillars] : [])).map(z => ({ ...z, cool: 0 }));
  let pz = null;
  const bridges = (cfg.bridges || []).map(b => ({ ...b, go: false }));
  const ferries = (cfg.ferries || []).map(f => ({ ...f, st: 'wait' }));
  const dz = cfg.dangle ? { ...cfg.dangle, st: 'lower' } : null;
  ferries.forEach((f, k) => { f.resetX = f.land != null ? f.land : (ferries[k + 1] && ferries[k + 1].land); });
  const mem = {};
  const known = new Set();   // 见过的弹出尖刺（像真人一样记住位置）
  for (const p of sim.players) mem[p.id] = { jumpHeld: 0, lastX: p.x, stuckT: 0, shortJ: false };

  const solid = (tx, ty) => sim.solidAt(tx, ty);
  const tileAt = (tx, ty) => sim.tile(tx, ty);
  const hazard = (tx, ty) => { const c = tileAt(tx, ty); return c === '^' || (c === 'P' && known.has(tx + ',' + ty)); };

  function feetRow(p) { return Math.round((p.y + C.PH) / T); }
  // 正前方墙高（格）
  function wallAhead(p) {
    const cx = Math.floor((p.x + C.PW + 3) / T), fr = feetRow(p);
    let h = 0;
    while (h < 8 && solid(cx, fr - 1 - h)) h++;
    return { h, cx };
  }
  // 前方是否需要跳（坑或尖刺）
  function gapAhead(p) {
    const fr = feetRow(p);
    const cx = Math.floor((p.x + C.PW + 6) / T);
    const onMv = (x) => (sim.movers || []).some(mv => x * T + T > mv.x + 2 && x * T < mv.x + mv.w - 2 && Math.abs(mv.y - fr * T) < 10);
    const ground = (x) => { if (onMv(x)) return true; for (let r = fr; r <= fr + 6; r++) { if (hazard(x, r)) return false; if (solid(x, r)) return true; } return false; };
    return !ground(cx);
  }
  function hazardAhead(p) {
    const fr = feetRow(p);
    for (let k = 1; k <= 2; k++) { const cx = Math.floor((p.x + C.PW) / T) + k; if (hazard(cx, fr - 1) || hazard(cx, fr)) return true; }
    return false;
  }
  // 起跳路径上方是否有障碍（决定跳低一点）
  function lowCeiling(p) {
    const fr = feetRow(p), cx = Math.floor((p.x + C.PW / 2) / T);
    // 正常跳的头顶最高约到 fr-3.15 行：实心块在 fr-4 及以下、倒刺在 fr-3 及以下才会撞到
    for (let k = 0; k <= 5; k++) {
      for (let r = fr - 2; r >= fr - 4; r--) if (solid(cx + k, r)) return true;
      for (let r = fr - 2; r >= fr - 3; r--) if (tileAt(cx + k, r) === 'v') return true;
    }
    return false;
  }
  function trapOverhead(p) {
    const cx = Math.floor((p.x + C.PW / 2) / T);
    for (const d of sim.dyn) if (d.c === 'T' && (d.s === 1 || d.s === 2) && d.x >= cx - 1 && d.x <= cx + 3) return d;
    return null;
  }
  function onPlayer(p) { return sim.players.some(q => q !== p && Math.abs(p.y + C.PH - q.y) < 1.5 && p.x + C.PW > q.x + 2 && p.x < q.x + C.PW - 2); }

  return function step() {
    const ps = sim.players, n = ps.length;
    for (const d of sim.dyn) if (d.c === 'P' && d.s === 2) known.add(d.x + ',' + d.y);
    if (sim.phase !== 'play') { for (const p of ps) sim.setInput(p.id, {}); return; }
    const sorted = ps.slice().sort((a, b) => b.x - a.x);
    const front = sorted[0];
    const gateX = (() => { for (let x = 0; x < sim.L.w; x++) for (let y = 0; y < sim.L.h; y++) if (sim.L.grid[y][x] === 'A') return x; return -1; })();
    const gate = sim.gates.a;
    const plates = sim.plates.filter(p => p.ch === 'a').map(p => p.x).sort((a, b) => a - b);

    // —— 独木桩：按绳子顺序，全员同时跳到下一根桩（前一人刚离开的那根）
    let hopNow = false;
    {
      const fc = (ps[ps.length - 1].x + C.PW / 2) / T, rc = Math.min(...ps.map(q => (q.x + C.PW / 2) / T));
      pz = zones.find(z => fc > z.edge - 1.5 && rc < z.end + 0.5) || null;
      if (sim._respawned) {
        for (const z of zones) { if (z.assign && z === pz) z.fails = (z.fails || 0) + 1; z.assign = null; }
        const cpx = sim.cp.x / T;
        for (const f of ferries) if ((f.resetX || 1e9) > cpx) f.st = 'wait';
        if (dz && !(sim.key && sim.key.carrier) && !sim.doorOpen) { dz.st = 'lower'; dz.active = false; }   // 存档点之后的渡船重新排队
        sim._respawned = false;
      }
    }
    const all = pz ? [pz.edge, ...pz.slots, pz.end - 0.1, pz.end + 0.7, pz.end + 1.5, pz.end + 2.3, pz.end + 3.1, pz.end + 3.9] : [];
    const lastPillar = pz ? pz.slots.length : 0;            // all[lastPillar] 是最后一根桩
    if (pz) {
      if (!pz.assign) { pz.assign = {}; for (const q of ps) pz.assign[q.id] = (q.x + C.PW / 2) / T > pz.end - 0.5 ? all.length - 1 : -1; }
      pz.cool = Math.max(0, pz.cool - C.DT);
      const at = (q) => { const a = pz.assign[q.id]; return a < 0 ? q.grounded : (q.grounded && Math.abs(q.vx) < 40 && Math.abs((q.x + C.PW / 2) / T - all[a]) < 0.4); };
      const front = ps[ps.length - 1];
      const done = ps.every(q => pz.assign[q.id] > lastPillar);
      const started = (front.x + C.PW / 2) / T > pz.edge - 1.2;
      const rockBusy = sim.dyn.some(d => d.c === 'T' && (d.s === 1 || d.s === 2) && d.x >= pz.edge - 1 && d.x <= pz.end + 1);
      if (!done && started && pz.cool === 0 && !rockBusy && ps.every(at)) {
        const prev = { ...pz.assign };
        for (let i = ps.length - 1; i >= 0; i--) {
          const q = ps[i], ahead = ps[i + 1];
          let a = prev[q.id] + 1;
          if (ahead) a = Math.min(a, pz.assign[ahead.id] - 1);
          a = Math.min(a, all.length - 1);
          pz.assign[q.id] = Math.max(prev[q.id], a);
        }
        hopNow = true; pz.cool = 0.35 + 0.35 * Math.min(4, pz.fails || 0); pz.prev = prev;
      }
    }

    // 有人吊在半空太久（上不来也掉不下去）：使用“全员回到存档点”
    const dangling = dz && dz.st !== 'done' && dz.active;
    for (const q of ps) { const mm = mem[q.id]; mm.airT = q.grounded ? 0 : (mm.airT || 0) + C.DT; if (mm.airT > (dangling ? 14 : 5)) { sim.requestRespawn(); for (const k in mem) mem[k].airT = 0; break; } }

    for (let idx = 0; idx < ps.length; idx++) {
      const p = ps[idx];
      const m = mem[p.id];
      let l = 0, r = 1, j = 0;
      const cxTile = (p.x + C.PW / 2) / T;
      const behind = ps[idx - 1];   // 绳子上身后的人

      if (pz && pz.assign && !(pz.assign[p.id] < 0 && pz.queueMin != null && cxTile < pz.queueMin - 0.3) && ps.some(q => pz.assign[q.id] <= lastPillar) && (ps[ps.length - 1].x + C.PW / 2) / T > pz.edge - 1.2 && Math.min(...ps.map(q => (q.x + C.PW / 2) / T)) < pz.end + 0.5) {
        const a = pz.assign[p.id];
        if (a < 0) {
          // 还在岸上：跟到起跳点后面排队
          const ahead = ps[idx + 1];
          let tgt = ahead ? Math.min(pz.edge - 0.7 * (ps.length - 1 - idx), (ahead.x + C.PW / 2) / T - 0.7) : pz.edge;
          if (pz.queueMin != null) tgt = Math.max(tgt, pz.queueMin + 0.12 * (ps.length - 1 - idx));
          const d = tgt - cxTile; r = d > 0.1 ? 1 : 0; l = 0;   // 排队只往前靠，不后退
        } else {
          const tgt = all[a], d = tgt - cxTile;
          r = d > 0.06 ? 1 : 0; l = d < -0.06 ? 1 : 0;
          if (hopNow && pz.prev[p.id] >= 0 && a > pz.prev[p.id] && p.grounded) j = 1;
        }
        if (j && !m.prevJ) m.jumpHeld = 22;
        const jh = m.jumpHeld > 0; if (m.jumpHeld > 0) m.jumpHeld--; m.prevJ = jh;
        sim.setInput(p.id, { l, r, j: jh });
        continue;
      }
      // —— 不把身后的人甩开：身后的人还在独木桩区或悬空时，前面的人等一等
      if (behind && pz) {
        const bc = (behind.x + C.PW / 2) / T;
        if (bc < pz.end - 0.3 && cxTile - bc > 2.6 && cxTile > pz.end) r = 0;
      }

      // —— 吊人取钥匙：绳子最前面的人下井，其余人站稳当锚；拿到钥匙后锚往回走把他拉上来
      let dangleCtl = false;
      if (dz && dz.st !== 'done') {
        const ctr = (q) => (q.x + C.PW / 2) / T, front = Math.max(...ps.map(ctr));
        if (front > dz.anchor - 4) dz.active = true;
        if (dz.active) {
          dangleCtl = true;
          const dangler = ps[ps.length - 1], anchors = ps.slice(0, -1);
          const got = sim.key && sim.key.carrier != null;
          if (!got && dz.st === 'lower') {
            if (p === dangler) { const d = dz.keyX - cxTile; r = d > 0.05 ? 1 : 0; l = d < -0.05 ? 1 : 0; }
            else { const k = anchors.length - 1 - anchors.indexOf(p); const d = (dz.anchor - k * 0.5) - cxTile; r = d > 0.1 ? 1 : 0; l = d < -0.1 ? 1 : 0; }
          } else {
            dz.st = 'pull';
            if (p === dangler) { l = 1; r = 0; }
            else { const k = anchors.length - 1 - anchors.indexOf(p); const d = (dz.anchor - 3 - k * 0.5) - cxTile; r = d > 0.1 ? 1 : 0; l = d < -0.1 ? 1 : 0; }
            if (dangler.grounded && feetRow(dangler) <= dz.topRow + 1 && ctr(dangler) < dz.wallX) dz.st = 'done';
          }
        }
      }
      // —— 渡船 / 电梯：岸边集合 → 平台停靠时全员上船 → 站稳不动 → 到站全员下船
      const fz = ferries.find(f => f.st !== 'done');
      let ferryCtl = false;
      if (fz) {
        const mv = sim.movers[fz.i], ctr = (q) => (q.x + C.PW / 2) / T;
        const front = Math.max(...ps.map(ctr));
        const near = fz.from != null ? ps.some(q => q.onMover === fz.from || q.onMover === fz.i) || fz.st !== 'wait' : front > fz.wait - 4;
        if (near) {
          ferryCtl = true;
          const atStart = mv.u === 0 && mv.ph > 0.01 && mv.ph < 0.14, atEnd = mv.u === 1 && mv.ph > 0.5 && mv.ph < 0.64;
          const fromReady = fz.from == null || (sim.movers[fz.from].u === 1);
          if (fz.st === 'wait') {
            if (fz.from == null) { const tgt = fz.wait - 0.25 * (ps.length - 1 - idx); const d = tgt - cxTile; r = d > 0.1 ? 1 : 0; l = d < -0.1 ? 1 : 0; }
            else { r = 0; l = 0; }
            const ready = ps.every(q => q.grounded && (fz.from != null ? q.onMover === fz.from : ctr(q) > fz.wait - 2.2));
            if (ready && atStart && fromReady) fz.st = 'board';
          }
          if (fz.st === 'board') {
            const tgt = (mv.x + mv.w / 2) / T + (idx - (ps.length - 1) / 2) * 0.12; const d = tgt - cxTile; r = d > 0.08 ? 1 : 0; l = d < -0.08 ? 1 : 0;
            if (ps.every(q => q.onMover === fz.i)) fz.st = 'ride';
            else if (mv.ph > 0.2 && mv.ph < 0.5) fz.st = 'wait';                // 没赶上：等下一班
          }
          if (fz.st === 'ride') {
            const tgt = (mv.x + mv.w / 2) / T; const d = tgt - cxTile; r = d > 0.15 ? 1 : 0; l = d < -0.15 ? 1 : 0;
            if (atEnd) fz.st = fz.land != null ? 'land' : 'done';
          }
          if (fz.st === 'land') {
            const d = fz.land - cxTile; r = d > 0.1 ? 1 : 0; l = d < -0.1 ? 1 : 0;
            if (ps.every(q => q.grounded && q.onMover == null && ctr(q) > fz.land - 1.2)) fz.st = 'done';
            if (ps.some(q => q.onMover === fz.i) && mv.ph > 0.7) fz.st = 'wait';
          }
        }
      }
      // —— 锁：没钥匙的人在锁前停下
      if (sim.door && sim.goal && !sim.doorOpen) {
        const carrier = sim.key && sim.key.carrier === p.id;
        if (!carrier && cxTile > sim.door.tx - 1.6 && cxTile < sim.door.tx) r = 0;
      }
      // —— 双侧压板闸门：留够人数踩住压板，其余人逐个通过
      if (gateX > 0 && gate && plates.length === 2) {
        const ctr = (q) => (q.x + C.PW / 2) / T;
        const behindG = ps.filter(q => ctr(q) < gateX);
        if (behindG.length) {
          const req = gate.req;
          const onLeft = (q) => Math.abs(ctr(q) - (plates[0] + 0.5)) < 0.75 && q.grounded;
          let target = null;
          if (ctr(p) > gateX + 0.4) target = plates[1] + 0.25;
          else if (ctr(p) > gateX - 0.6) target = gateX + 1.2;                       // 正在穿过闸门
          else if (cxTile > plates[0] - 4) {
            const leavers = behindG.filter(q => gate.pressed && gate.count - (onLeft(q) ? 1 : 0) >= req).sort((a, b) => b.x - a.x);
            target = (leavers[0] === p) ? gateX + 1.2 : plates[0] + 0.6;
          }
          if (target != null) { const d = target - cxTile; r = d > 0.12 ? 1 : 0; l = d < -0.12 ? 1 : 0; }
        }
      }
      // —— 限时桥：最后几人踩压板，其余人在坑边等；全员就位后一起冲过去
      for (const br of (dangleCtl ? [] : bridges)) {
        const g2 = sim.gates[br.ch]; if (!g2) continue;
        const ctr = (q) => (q.x + C.PW / 2) / T;
        if (ps.every(q => ctr(q) > br.pitEnd + 0.6)) { br.go = false; continue; }
        if (Math.max(...ps.map(ctr)) < br.plate - 3) continue;
        if (ctr(p) > br.pitEnd + 0.6) { if (!br.go) { r = 0; } continue; }
        const holders = ps.slice(0, g2.req);                        // 绳子最后面的几个人
        if (br.go && !g2.pressed && ps.some(q => ctr(q) < br.pitStart && ctr(q) > br.plate + 1.5)) br.go = false;
        if (!br.go) {
          let tgt;
          if (holders.includes(p)) tgt = br.plate + 0.5 + (holders.indexOf(p) - (holders.length - 1) / 2) * 0.3;
          else { const others = ps.filter(q => !holders.includes(q)).sort((a, b) => ps.indexOf(b) - ps.indexOf(a)); tgt = br.pitStart - 0.6 - others.indexOf(p) * 0.45; }
          const d = tgt - ctr(p); r = d > 0.1 ? 1 : 0; l = d < -0.1 ? 1 : 0;
          const ready = g2.pressed && ps.every(q => q.grounded && (holders.includes(q) ? Math.abs(ctr(q) - br.plate - 0.5) < 0.6 : ctr(q) > br.pitStart - 2.6));
          if (ready) br.go = true;
        } else { r = 1; l = 0; }
      }
      // —— 落石：头顶石块在晃或在落，原地等
      const tr = trapOverhead(p);
      if (tr && !(Math.abs((p.x + C.PW / 2) / T - (tr.x + 0.5)) < 0.9)) { r = 0; l = 0; }
      // —— 承重平台：按顺序上，上面满员就在边上等
      for (const w of sim.wplat) {
        const lim = Math.min(w.lim, n);
        const ctr = (q) => (q.x + C.PW / 2) / T;
        const committed = ps.filter(q => ctr(q) >= w.x1 - 0.4 && ctr(q) <= w.x2 + 1.4 && Math.abs(feetRow(q) - w.y) < 1.5);
        // 按绳子顺序排队：绳子上越靠前的人越先上
        const waiting = ps.filter(q => !committed.includes(q) && ctr(q) >= w.x1 - 4 && ctr(q) < w.x1 - 0.4 && Math.abs(feetRow(q) - w.y) < 1.5).sort((a, b) => ps.indexOf(b) - ps.indexOf(a));
        if (waiting.includes(p)) {
          let slots = lim - committed.length, ok = false;
          for (const q of waiting) { if (slots <= 0) break; if (q === p) { ok = true; break; } slots--; }
          if (!ok) { const d = (w.x1 - 0.9 - waiting.indexOf(p) * 0.7) - cxTile; r = d > 0.1 ? 1 : 0; l = 0; }   // 等待时站稳，不往回走
        }
      }
      // —— 站在高处时，若还有队友在身后低处没上来，先别往下走
      if (!ferryCtl && !dangleCtl) {
        const fr = feetRow(p);
        const dropAhead = !solid(Math.floor((p.x + C.PW + 3) / T), fr);
        const lowerBehind = ps.some(q => q !== p && (q.x + C.PW / 2) < p.x && feetRow(q) > fr + 0.5);
        if (dropAhead && lowerBehind && p.grounded && !onPlayer(p) && !(pz && cxTile < pz.end + 1 && cxTile > pz.edge - 1)) r = 0;
      }
      // —— 站在往前推的传送带上：不要停下等人
      {
        const under = tileAt(Math.floor((p.x + C.PW / 2) / T), feetRow(p));
        if (under === '>' && p.grounded && !(gateX > 0 && Math.abs(cxTile - gateX) < 8)) r = 1;
      }
      // —— 跳跃判断（上船、乘船时不跳）
      const noJump = dangleCtl || (ferryCtl && fz && (fz.st === 'board' || fz.st === 'ride' || (fz.st === 'wait' && fz.from != null)));
      if (p.grounded && r && !noJump) {
        const wa = wallAhead(p);
        const near = (p.x + C.PW + 3) > wa.cx * T - 4;
        if (wa.h > 0 && near) {
          if (wa.h <= 2) j = 1;
          else if (wa.h >= 4) { j = 0; }                             // 高墙只能靠弹簧：继续往前踩弹簧
          else if (onPlayer(p)) j = 1;                               // 站在队友头上：起跳翻墙
          else {
            // 墙脚的人里，绳子顺序最靠前的当底座不动；其他人依次跳到他头上
            const someoneUp = ps.some(q => feetRow(q) <= feetRow(p) - wa.h);
            const atWall = ps.filter(q => q.grounded && !onPlayer(q) && feetRow(q) === feetRow(p) && Math.abs(q.x - p.x) < 40);
            const base = atWall.reduce((b, q) => (!b || ps.indexOf(q) > ps.indexOf(b) ? q : b), null);
            const climbing = ps.some(q => q !== base && !q.grounded && Math.abs(q.x - p.x) < 40);
            if (base === p) { r = 1; j = 0; }
            else if (!someoneUp && base && !climbing) j = 1;
            if (someoneUp) j = 0;                                      // 已有人上去：顶着墙等着被拉
          }
        } else if (hazardAhead(p)) {
          // 尖刺：贴着尖刺边缘再起跳
          const fr = feetRow(p); let hx = null;
          for (let k = 0; k <= 3 && hx == null; k++) { const cx = Math.floor((p.x + C.PW) / T) + k; if (hazard(cx, fr - 1) || hazard(cx, fr)) hx = cx; }
          if (hx != null && p.x + C.PW >= hx * T - 22) {
            // 身后的人离得远，跳出去会被绳子拽回尖刺：离尖刺还有一段距离时先等他靠近；已经贴边就直接跳
            const bh = behind && behind.grounded ? (cxTile - (behind.x + C.PW / 2) / T) : 0;
            const nearEdge = p.x + C.PW >= hx * T - 5;
            if (bh > 1.1 && !nearEdge) r = 0; else if (nearEdge) { j = 1; m.shortJ = lowCeiling(p); }
          }
        } else if (gapAhead(p) && !onPlayer(p)) {
          const fr = feetRow(p);
          if (!solid(Math.floor((p.x + C.PW + 2) / T), fr)) {
            // 弹力绳会把跳远的人往回拽：身后的人靠近了再跳
            const bh = behind && behind.grounded ? (cxTile - (behind.x + C.PW / 2) / T) : 0;
            const onFwd = tileAt(Math.floor((p.x + C.PW / 2) / T), fr) === '>';
            if (bh > 1.2 && !onFwd) r = 0; else { j = 1; m.shortJ = lowCeiling(p); }
          }
        } else if (gapAhead(p) && onPlayer(p)) j = 1;
      }
      // 卡住检测：2 秒没前进就跳一下
      if (r && Math.abs(p.x - m.lastX) < 0.5 && p.grounded) m.stuckT += C.DT; else m.stuckT = 0;
      m.lastX = p.x;
      if (m.stuckT > 2.0) { if (!lowCeiling(p)) j = 1; m.stuckT = 0; }

      // 跳跃键按住时长：短跳 4 帧，正常 22 帧
      if (j && p.grounded && !m.prevJ && m.jumpHeld === 0) m.jumpHeld = m.shortJ ? 9 : 22;
      const jh = m.jumpHeld > 0; if (m.jumpHeld > 0) m.jumpHeld--;
      m.prevJ = jh;
      if (!p.grounded && !jh) m.shortJ = false;
      sim.setInput(p.id, { l, r, j: jh });
    }
  };
}
const CFG = {
 5: { zones: [{ edge: 10.5, slots: [13.5, 16.5, 19.5], end: 22.6, queueMin: 6 }],
      ferries: [{ i: 0, wait: 44.3, land: 64.5 }, { i: 1, wait: 152.3, land: 157.5 }],
      dangle: { anchor: 133.3, keyX: 136.75, wallX: 135.9, topRow: 14 },
      bridges: [{ ch: 'b', plate: 128, pitStart: 136, pitEnd: 141 }] },
 4: { dangle: { anchor: 38.3, keyX: 41.75, wallX: 40.9, topRow: 7 },
      bridges: [{ ch: 'b', plate: 33, pitStart: 41, pitEnd: 46 }],
      ferries: [{ i: 0, wait: 70.3, land: 75.5 }] },
 2: { ferries: [
      { i: 0, wait: 12.3, land: 34.5 },
      { i: 1, wait: 40.3, land: 45.5 },
      { i: 2, wait: 64.3 },
      { i: 3, from: 2, land: 96.5 },
      { i: 4, wait: 130.3, land: 135.5 },
    ], bridges: [{ ch: 'b', plate: 108, pitStart: 111, pitEnd: 116 }] },
 1: { zones: [{ edge: 38.5, slots: [41.5, 44.5, 47.5, 50.5], end: 53.6, queueMin: 34 }],
      bridges: [{ ch: 'b', plate: 60, pitStart: 63, pitEnd: 69 }] },
 0: { zones: [
  { edge: 62.5, slots: [65.5, 68.5, 71.5, 74.5, 77.5], end: 80.6, queueMin: 58.5 },
  { edge: 111.4, slots: [115.0, 119.0], end: 122.8, queueMin: 110.5 },
] } };
if (typeof module !== 'undefined') module.exports = { makeBots, CFG }; else root.RopeBots = { makeBots, CFG };
})(this);
