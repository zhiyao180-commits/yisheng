// 由 tools/build-wechat.js 从 shared/sim.js 生成，请修改 shared/ 里的原文件
// 游戏底层模拟：服务器与客户端（单机试玩）共用同一套代码，保证手感一致。
(function (root) {
  const C = {
    T: 32,            // 格子尺寸
    PW: 22, PH: 28,   // 角色碰撞盒
    GRAV: 1800,       // 重力
    JUMPV: 526,       // 起跳速度 → 最大跳高约 2.4 格
    SPEED: 200,       // 最大水平速度 → 助跑可跳过 4 格坑，5 格跳不过
    ACC_G: 2200, ACC_A: 1300, FRIC: 2600,
    MAXFALL: 900,
    ROPE_REST: 112,   // 弹力绳自然长度（3.5 格）：短于此长度时绳子松弛
    ROPE: 160,        // 弹力绳最大长度（5 格）：拉到这里就拉不动了
    ROPE_K: 22,       // 弹性系数：拉得越长，回拉越强
    ROPE_DAMP: 3.0,   // 阻尼：让回弹逐渐平息
    COYOTE: 0.09, JBUF: 0.12,
    DT: 1 / 60,
    MAX_PLAYERS: 6,
    SPRING_V: 900,    // 弹簧起跳速度 → 约弹起 7 格
    POP_WARN: 0.6,    // 弹出尖刺冒出前的预警时间（闪两下）
    CONVEYOR: 120,    // 传送带速度（像素/秒）
    MOVER_H: 14,      // 移动平台厚度
  };

  function required(req, n) { return n <= 1 ? 1 : Math.min(req, n - 1); }

  class Sim {
    constructor(levels) {
      this.levels = levels;
      this.players = [];      // 按加入顺序排列，即绳子连接顺序
      this.tick = 0;
      this.events = [];       // 一次性事件（音效/提示），由外部取走
      this.load(0);
    }

    load(idx) {
      const L = this.levels[idx];
      this.levelIdx = idx;
      this.L = L;
      this.grid = gridFor(L, this.players.length);
      const G = this.grid;
      this.plates = []; this.gates = {}; this.flags = []; this.key = null; this.door = null; this.goal = null;
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const c = G[y][x];
        if (c === 'K') { if (!this.key) this.key = { hx: x * C.T + 6, hy: y * C.T + 8, x: x * C.T + 6, y: y * C.T + 8, carrier: null }; }
        else if (c === 'D') { if (!this.door) this.door = { x: x * C.T, y: (y - 1) * C.T, w: C.T, h: C.T * 2, tx: x, ty: y }; }
        else if (c === 'G') this.goal = { x: x * C.T + C.T / 2, y: y * C.T, passed: new Set() };
        else if (c === 'F') this.flags.push({ x, y, on: false });
        else if (c >= 'a' && c <= 'z' && L.links[c]) this.plates.push({ x, y, ch: c, n: 0 });
      }
      // 动态机关：C 碎砖、H 隐形砖、P 弹出尖刺（按扫描顺序编号，客户端用同一顺序解析）
      this.dyn = []; this.dynAt = {};
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const c = G[y][x];
        if (c === 'C' || c === 'H' || c === 'P' || c === 'T' || c === 'X') { this.dynAt[y * L.w + x] = this.dyn.length; this.dyn.push({ x, y, c, s: 0, t: 0, fy: 0, vy: 0 }); }
      }
      // 承重平台：W 横向连续为一组
      this.wplat = []; this.wAt = {};
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        if (G[y][x] !== 'W' || (x > 0 && G[y][x - 1] === 'W')) continue;
        let x2 = x; while (x2 + 1 < L.w && G[y][x2 + 1] === 'W') x2++;
        const lim = (L.weights && L.weights[y * L.w + x]) || 2;
        for (let k = x; k <= x2; k++) this.wAt[y * L.w + k] = this.wplat.length;
        this.wplat.push({ x1: x, x2, y, lim, n: 0, down: false, t: 0 });
      }
      // 移动平台：往返运动（正弦缓动），只能从上方落上去
      this.movers = (L.movers || []).map(m => ({ x0: m.x * C.T, y0: m.y * C.T, w: m.w * C.T, dx: m.dx * C.T, dy: m.dy * C.T, period: m.period, phase: m.phase || 0, x: m.x * C.T, y: m.y * C.T, mdx: 0, mdy: 0 }));
      for (const ch in L.links) this.gates[ch] = { pressed: false, timer: 0, count: 0, req: L.links[ch].req || 1 };
      this.doorOpen = false;
      this.lockAt = {};
      if (this.goal && this.door) { this.lockAt[this.door.ty * L.w + this.door.tx] = 1; this.lockAt[(this.door.ty - 1) * L.w + this.door.tx] = 1; }
      this.cp = { x: L.spawn.x * C.T + 5, y: (L.spawn.y + 1) * C.T - C.PH };
      this.extLoad(L);
      this.phase = 'play';
      this.phaseT = 0;
      this.deaths = 0;
      this.time = 0;
      this.respawnAll();
      this.events.push({ e: 'level', i: idx });
    }

    addPlayer(id, name, look) {
      const p = { id, name, look, x: 0, y: 0, vx: 0, vy: 0, grounded: false, stand: null, face: 1,
        inp: { l: 0, r: 0, j: 0 }, jprev: 0, jbuf: 0, coyote: 0, lastDx: 0, emote: null, emoteT: 0 };
      this.players.push(p);
      this.placeAtCheckpoint(p, this.players.length - 1);
      return p;
    }
    removePlayer(id) {
      const p = this.players.find(q => q.id === id);
      if (this.key && this.key.carrier === id) this.dropKey();
      this.players = this.players.filter(q => q.id !== id);
      for (const q of this.players) if (q.stand === id) q.stand = null;
      return p;
    }
    setInput(id, inp) {
      const p = this.players.find(q => q.id === id);
      if (!p) return;
      p.inp.l = inp.l ? 1 : 0; p.inp.r = inp.r ? 1 : 0; p.inp.j = inp.j ? 1 : 0;
    }

    placeAtCheckpoint(p, i) {
      p.x = this.cp.x + (i % 5) * 6; p.y = this.cp.y; p.vx = 0; p.vy = 0; p.stand = null; p.grounded = true;
    }
    respawnAll() {
      if (this.dyn) this.resetTraps();
      if (this.ext) this.extReset();
      this.players.forEach((p, i) => this.placeAtCheckpoint(p, i));
      // 钥匙：存档点在钥匙原位之后时，钥匙留在持有者身上；否则放回原位
      if (this.key && !this.doorOpen) {
        const k = this.key;
        if (!(k.carrier && this.cp.x > k.hx && this.players.some(p => p.id === k.carrier))) this.dropKey();
      }
    }
    // 任何玩家都可以让全队回到存档点（被卡住时使用）
    requestRespawn() { if (this.phase === 'play') { this.phase = 'dead'; this.phaseT = 0.6; this.events.push({ e: 'reset' }); this._respawned = true; } }
    dropKey() { const k = this.key; k.carrier = null; k.x = k.hx; k.y = k.hy; }

    // ---------- 地形查询 ----------
    tile(tx, ty) {
      if (tx < 0 || tx >= this.L.w) return '#';
      if (ty < 0 || ty >= this.L.h) return '.';
      return this.grid[ty][tx];
    }
    solidAt(tx, ty) {
      const c = this.tile(tx, ty);
      if (this.ext) { const r = this.extSolid(c, tx, ty); if (r !== undefined) return r; }
      if (c === '#' || c === '<' || c === '>') return true;
      if (!this.doorOpen && this.lockAt && this.lockAt[ty * this.L.w + tx]) return true;
      if (c === 'T') return this.dyn[this.dynAt[ty * this.L.w + tx]].s < 2;
      if (c === 'C' || c === 'H') { const d = this.dyn[this.dynAt[ty * this.L.w + tx]]; return c === 'C' ? d.s !== 2 : d.s === 1; }
      if (c === 'W') return !this.wplat[this.wAt[ty * this.L.w + tx]].down;
      if (c === 'X' || c === 'P' || c === 'K' || c === 'D' || c === 'F') return false;
      if (c >= 'A' && c <= 'Z') {
        const ch = c.toLowerCase(), link = this.L.links[ch], g = this.gates[ch];
        if (!link) return false;
        return link.mode === 'bridge' ? g.pressed : !g.pressed;
      }
      return false;
    }
    boxSolid(x, y, w, h) {
      const T = C.T;
      const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.001) / T);
      const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.001) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.solidAt(tx, ty)) return true;
      return false;
    }

    // 沿单轴移动并与地形碰撞，返回是否被挡住
    moveX(p, dx) {
      let hit = false;
      while (Math.abs(dx) > 0.0001) {
        const s = Math.max(-8, Math.min(8, dx)); dx -= s;
        p.x += s;
        if (this.boxSolid(p.x, p.y, C.PW, C.PH)) {
          const T = C.T;
          if (s > 0) p.x = Math.floor((p.x + C.PW) / T) * T - C.PW - 0.001;
          else p.x = (Math.floor(p.x / T) + 1) * T + 0.001;
          if (this.boxSolid(p.x, p.y, C.PW, C.PH)) p.x -= s; // 兜底
          hit = true; break;
        }
        if (this.ext) {
          const r = this.rectHit(p.x, p.y, C.PW, C.PH, p);
          if (r) {
            if (r.box && !p.isBox && this.pushBox(r, s)) continue;
            if (s > 0) p.x = r.x - C.PW - 0.001; else p.x = r.x + r.w + 0.001;
            hit = true; break;
          }
        }
      }
      return hit;
    }
    moveY(p, dy, others) {
      let hit = 0;
      while (Math.abs(dy) > 0.0001) {
        const s = Math.max(-8, Math.min(8, dy)); dy -= s;
        const prevBottom = p.y + C.PH;
        p.y += s;
        if (s < 0) this.revealHidden(p);
        if (this.boxSolid(p.x, p.y, C.PW, C.PH)) {
          const T = C.T;
          if (s > 0) { p.y = Math.floor((p.y + C.PH) / T) * T - C.PH; hit = 1; }
          else { p.y = (Math.floor(p.y / T) + 1) * T; hit = -1; if (this.ext) this.extHeadHit(p); }
          break;
        }
        if (this.ext) {
          const r = this.rectHit(p.x, p.y, C.PW, C.PH, p);
          if (r) {
            if (s > 0) { p.y = r.y - C.PH; hit = 1; p.onRect = r; } else { p.y = r.y + r.h; hit = -1; }
            break;
          }
        }
        if (s > 0 && this.movers) {
          for (let i = 0; i < this.movers.length; i++) {
            const m = this.movers[i];
            if (p.x + C.PW <= m.x + 2 || p.x >= m.x + m.w - 2) continue;
            if (prevBottom <= m.y + 1 && p.y + C.PH > m.y) { p.y = m.y - C.PH; p.onMover = i; hit = 1; break; }
          }
          if (hit) break;
        }
        if (s > 0 && others) { // 踩在队友头上
          for (const q of others) {
            if (q === p) continue;
            if (p.x + C.PW <= q.x + 2 || p.x >= q.x + C.PW - 2) continue;
            if (prevBottom <= q.y + 0.5 && p.y + C.PH > q.y) {
              p.y = q.y - C.PH; p.stand = q.id; hit = 1; break;
            }
          }
          if (hit) break;
        }
      }
      return hit;
    }
    revealHidden(p) {
      const T = C.T, ty = Math.floor(p.y / T);
      for (let tx = Math.floor(p.x / T); tx <= Math.floor((p.x + C.PW - 0.001) / T); tx++) {
        if (this.tile(tx, ty) !== 'H') continue;
        const d = this.dyn[this.dynAt[ty * this.L.w + tx]];
        if (d.s === 0) { d.s = 1; this.events.push({ e: 'hidden', id: p.id }); }
      }
    }
    unstick(p) {
      if (!this.boxSolid(p.x, p.y, C.PW, C.PH)) return;
      for (let d = 1; d <= 96; d += 1) {
        if (!this.boxSolid(p.x, p.y - d, C.PW, C.PH)) { p.y -= d; p.vy = Math.min(p.vy, 0); return; }
        if (!this.boxSolid(p.x - d, p.y, C.PW, C.PH)) { p.x -= d; p.vx = 0; return; }
        if (!this.boxSolid(p.x + d, p.y, C.PW, C.PH)) { p.x += d; p.vx = 0; return; }
        if (!this.boxSolid(p.x, p.y + d, C.PW, C.PH)) { p.y += d; return; }
      }
    }

    // 绳子拉人：横向被墙挡住、且绳子向上拉时，把被挡住的部分转为向上攀爬（绳子绕过墙角）
    pull(p, mx, my) {
      const x0 = p.x;
      const blocked = this.moveX(p, mx);
      let extra = 0;
      if (blocked && my < 0) {
        extra = Math.max(0, Math.abs(mx) - Math.abs(p.x - x0));
        if (p.vy > 0) p.vy = 0;
      }
      this.moveY(p, my - extra, null);
    }

    // 弹力作用到人：横向被墙挡住、且绳子向上拉时，横向分量转为向上（顺着墙被拉上去）
    springPush(p, dvx, dvy) {
      const blocked = this.boxSolid(p.x + Math.sign(dvx) * 1.5, p.y, C.PW, C.PH);
      if (blocked && dvy < 0) { p.vy += dvy - Math.abs(dvx); if (p.vx * dvx > 0) p.vx = 0; }
      else { p.vx += dvx; p.vy += dvy; }
    }

    invMass(p) {
      if (!p.grounded) return 1;
      const moving = p.inp.l !== p.inp.r;
      return moving ? 0.3 : 0.1; // 站稳不动的人最能“扛住”绳子
    }

    // ---------- 主循环 ----------
    step() {
      const dt = C.DT;
      this.tick++;
      if (this.phase !== 'play') {
        this.phaseT -= dt;
        if (this.phaseT <= 0) {
          if (this.phase === 'dead') { this.phase = 'play'; this.respawnAll(); }
          else if (this.phase === 'clear') {
            const next = this.levelIdx + 1;
            if (next < this.levels.length) this.load(next); else { this.phase = 'done'; this.phaseT = 1e9; }
          }
        }
        return;
      }
      this.time += dt;
      const ps = this.players;
      const byId = {}; for (const p of ps) byId[p.id] = p;

      // 1. 输入与速度
      for (const p of ps) {
        const dir = p.inp.r - p.inp.l;
        if (dir) p.face = dir;
        const acc = p.grounded ? C.ACC_G : C.ACC_A;
        if (dir) p.vx += dir * acc * dt;
        else if (p.grounded) { const f = C.FRIC * dt; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
        else p.vx *= 0.99;
        p.vx = Math.max(-C.SPEED * 1.6, Math.min(C.SPEED * 1.6, p.vx));
        if (dir && Math.abs(p.vx) > C.SPEED) p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx) - C.SPEED, acc * dt);

        if (p.inp.j && !p.jprev) p.jbuf = C.JBUF;
        if (!p.inp.j && p.jprev && p.vy < -200) p.vy *= 0.55; // 松手跳得更低
        p.jprev = p.inp.j;
        p.jbuf = Math.max(0, p.jbuf - dt);
        p.coyote = p.grounded ? C.COYOTE : Math.max(0, p.coyote - dt);
        if (p.jbuf > 0 && p.coyote > 0) {
          p.vy = -C.JUMPV; p.jbuf = 0; p.coyote = 0; p.grounded = false; p.stand = null;
          this.events.push({ e: 'jump', id: p.id });
        }
        p.vy = Math.min(C.MAXFALL, p.vy + C.GRAV * dt);
      }

      // 1.5 弹力绳：超过自然长度后产生回拉力（带阻尼，会回弹）
      for (let i = 0; i + 1 < ps.length; i++) {
        const a = ps[i], b = ps[i + 1];
        const dx = (b.x - a.x), dy = (b.y - a.y), d = Math.hypot(dx, dy);
        if (d <= C.ROPE_REST || d < 0.001) continue;
        const nx = dx / d, ny = dy / d;
        const vrel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        const f = C.ROPE_K * (d - C.ROPE_REST) + C.ROPE_DAMP * vrel;
        if (f <= 0) continue;
        const wa = this.invMass(a), wb = this.invMass(b), ws = wa + wb;
        const ka = 2 * wa / ws, kb = 2 * wb / ws;
        this.springPush(a, nx * f * dt * ka, ny * f * dt * ka);
        this.springPush(b, -nx * f * dt * kb, -ny * f * dt * kb);
      }

      if (this.ext) this.extPre(ps, dt);

      // 1.8 移动平台运动，并带着站在上面的人一起走
      for (let i = 0; i < this.movers.length; i++) {
        const m = this.movers[i];
        // 往返一次：起点停 20% → 移动 30% → 终点停 20% → 返回 30%（移动段平滑加减速）
        const ph = ((this.time / m.period + m.phase) % 1 + 1) % 1, sm = (k) => k * k * (3 - 2 * k);
        const u = (m.cage || m.pillar) ? m.u : ph < 0.2 ? 0 : ph < 0.5 ? sm((ph - 0.2) / 0.3) : ph < 0.7 ? 1 : 1 - sm((ph - 0.7) / 0.3);
        const nx = m.x0 + m.dx * u, ny = m.y0 + m.dy * u;
        m.mdx = nx - m.x; m.mdy = ny - m.y; m.x = nx; m.y = ny; m.ph = ph; m.u = u;
        for (const p of ps) if (p.onMover === i) {
          this.moveX(p, m.mdx);
          if (m.mdy < 0) { p.y = m.y - C.PH; if (this.boxSolid(p.x, p.y, C.PW, C.PH)) this.unstick(p); }
          else p.y += m.mdy;
        }
      }

      // 2. 移动（自下而上处理，便于叠人）
      const order = ps.slice().sort((a, b) => b.y - a.y);
      for (const p of order) {
        const x0 = p.x;
        const base = p.stand != null ? byId[p.stand] : null;
        if (base) this.moveX(p, base.lastDx); // 被脚下的队友带着走
        if (p.grounded && p.onMover == null) {
          const ct = this.tile(Math.floor((p.x + C.PW / 2) / C.T), Math.floor((p.y + C.PH + 1) / C.T));
          if (ct === '>' || ct === '<') this.moveX(p, (ct === '>' ? 1 : -1) * C.CONVEYOR * dt);
        }
        p.onMover = null;
        if (this.moveX(p, p.vx * dt)) p.vx = 0;
        p.stand = null;
        const hit = this.moveY(p, p.vy * dt + (p.vy >= 0 ? 0.5 : 0), ps);
        if (hit === 1) { if (p.vy > 300) this.events.push({ e: 'land', id: p.id }); p.vy = 0; p.grounded = true; }
        else { if (hit === -1) p.vy = Math.max(0, p.vy); p.grounded = false; }
        p.lastDx = p.x - x0;
      }

      // 3. 绳索约束（相邻两人之间，只限最大长度）
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i + 1 < ps.length; i++) {
          const a = ps[i], b = ps[i + 1];
          const ax = a.x + C.PW / 2, ay = a.y + C.PH / 2, bx = b.x + C.PW / 2, by = b.y + C.PH / 2;
          const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
          if (d <= C.ROPE || d < 0.001) continue;
          const nx = dx / d, ny = dy / d, err = d - C.ROPE;
          const wa = this.invMass(a), wb = this.invMass(b), ws = wa + wb;
          const ka = wa / ws, kb = wb / ws;
          this.pull(a, nx * err * ka, ny * err * ka);
          this.pull(b, -nx * err * kb, -ny * err * kb);
          const vrel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vrel > 0) {
            a.vx += nx * vrel * ka; a.vy += ny * vrel * ka;
            b.vx -= nx * vrel * kb; b.vy -= ny * vrel * kb;
          }
        }
      }
      // 被绳子拉离地面后重新判定落地
      for (const p of ps) {
        if (p.grounded && p.onMover == null && !this.boxSolid(p.x, p.y + 1, C.PW, C.PH) && !this.onSomeone(p, ps) && !(this.ext && this.rectHit(p.x, p.y + 1, C.PW, C.PH, p))) p.grounded = false;
      }

      // 3.5 弹簧：站上去或落上去即被弹起
      for (const p of ps) {
        if (p.vy < 0) continue;
        const tx0 = Math.floor((p.x + 4) / C.T), tx1 = Math.floor((p.x + C.PW - 4) / C.T), ty = Math.floor((p.y + C.PH - 2) / C.T);
        for (let tx = tx0; tx <= tx1; tx++) if (this.tile(tx, ty) === 's') { p.vy = -C.SPRING_V; p.grounded = false; p.stand = null; p.coyote = 0; this.events.push({ e: 'spring', id: p.id }); break; }
      }

      // 4. 机关
      this.updateTraps(ps, dt);
      if (this.ext) this.extPost(ps, dt);

      // 5. 压板与闸门
      for (const ch in this.gates) this.gates[ch].count = 0;
      const who = {};   // 同一个字母的几块压板：每个人、每个箱子只算一次（跨在两块上不重复算）
      for (const pl of this.plates) {
        pl.n = 0;
        const px0 = pl.x * C.T, px1 = px0 + C.T, py = (pl.y + 1) * C.T;
        for (const p of ps) {
          if (!p.grounded) continue;
          // 直接踩在压板上，或叠在踩着压板的队友头上，都算人数
          let q = p, ok = false;
          for (let k = 0; k < 6 && q; k++) {
            if (Math.abs(q.y + C.PH - py) < 1.5) { ok = q.x + C.PW > px0 + 3 && q.x < px1 - 3; break; }
            const qq = q; q = ps.find(o => o !== qq && Math.abs(qq.y + C.PH - o.y) < 1.5 && qq.x + C.PW > o.x + 2 && qq.x < o.x + C.PW - 2);
          }
          if (ok) { pl.n++; (who[pl.ch] = who[pl.ch] || new Set()).add(p.id); }
        }
        if (this.ext) { const bs = this.boxesOnPlate(pl, true); pl.n += bs.length; for (const b of bs) (who[pl.ch] = who[pl.ch] || new Set()).add(b); }
      }
      for (const ch in who) if (this.gates[ch]) this.gates[ch].count = who[ch].size;
      for (const ch in this.gates) {
        const g = this.gates[ch], link = this.L.links[ch];
        if (link.mode === 'lever') continue;
        const was = g.pressed;
        if (link.mode === 'exact') {                       // 天平：人数正好才开
          const n = Math.min(6, Math.max(2, ps.length)); g.req = link.reqN[n] != null ? link.reqN[n] : link.reqN[String(n)];
          if (g.count === g.req) { g.pressed = true; g.timer = link.hold || 0; }        // 正好时打开，离开后再开 hold 秒
          else if (g.pressed) { g.timer -= dt; if (g.timer <= 0 || g.count > g.req) g.pressed = false; }
        } else if (link.mode === 'latch') {                // 踩一下就一直开着
          g.req = 1; if (g.count >= 1) g.latched = true; g.pressed = !!g.latched;
        } else {
          g.req = required(link.req, ps.length);
          if (g.count >= g.req) { g.pressed = true; g.timer = link.hold || 0; }
          else if (g.pressed) { g.timer -= dt; if (g.timer <= 0) g.pressed = false; }
        }
        if (was !== g.pressed) {
          this.events.push({ e: g.pressed ? 'gateOn' : 'gateOff', ch });
          for (const p of ps) this.unstick(p);
        }
      }

      // 6. 钥匙、存档、门、死亡
      const k = this.key;
      for (const p of ps) {
        if (k && !k.carrier && !this.doorOpen && overlap(p.x, p.y, C.PW, C.PH, k.x, k.y, 20, 16)) {
          k.carrier = p.id; this.events.push({ e: 'key', id: p.id });
        }
        for (const f of this.flags) {
          const fx = f.x * C.T, fy = f.y * C.T;
          if (!f.on && overlap(p.x, p.y, C.PW, C.PH, fx, fy - C.T, C.T, C.T * 2)) {
            const vert = this.L.h > this.L.w;   // 竖版关卡：按高度算进度
            for (const g of this.flags) if (vert ? g.y >= f.y : g.x <= f.x) g.on = true;
            this.cp = { x: fx + 5, y: (f.y + 1) * C.T - C.PH };
            this.events.push({ e: 'flag' });
          }
        }
      }
      if (k && k.carrier) {
        const c = byId[k.carrier];
        if (c) { k.x = c.x + 1; k.y = c.y - 18; }
        if (c && this.door && overlap(c.x, c.y, C.PW, C.PH, this.door.x - 6, this.door.y, this.door.w + 12, this.door.h)) {
          this.doorOpen = true; k.carrier = null; k.x = -999; this.events.push({ e: 'door' });
        }
      }
      if (this.goal && ps.length) {
        for (const p of ps) if (!this.goal.passed.has(p.id) && p.x + C.PW / 2 > this.goal.x) { this.goal.passed.add(p.id); this.events.push({ e: 'sign', id: p.id, left: ps.length - this.goal.passed.size }); }
        if (!this.predict && ps.every(p => this.goal.passed.has(p.id))) { this.phase = 'clear'; this.phaseT = 2.5; this.events.push({ e: 'clear', t: this.time }); }
      } else if (this.doorOpen && ps.length) {
        const d = this.door;
        const all = ps.every(p => overlap(p.x, p.y, C.PW, C.PH, d.x - C.T, d.y, d.w + C.T * 2, d.h));
        if (all) { this.phase = 'clear'; this.phaseT = 3; this.events.push({ e: 'clear', t: this.time }); }
      }
      if (!this.predict) for (const p of ps) {
        if (p.y > this.L.h * C.T + 40 || this.touchSpike(p) || this.crushed === p.id || (this.ext && this.extKill(p))) {
          this.phase = 'dead'; this.phaseT = 1.1; this.deaths++; this._respawned = true;
          this.events.push({ e: 'dead', id: p.id });
          break;
        }
      }
      // 安全网：任何人若与实心地块重叠，立即推到最近的空位
      for (const p of ps) if (this.boxSolid(p.x + 1, p.y + 1, C.PW - 2, C.PH - 2)) this.unstick(p);
      for (const p of ps) if (p.emoteT > 0) { p.emoteT -= dt; if (p.emoteT <= 0) p.emote = null; }
    }

    updateTraps(ps, dt) {
      const T = C.T;
      for (const d of this.dyn) {
        if (d.c === 'C') {
          if (d.s === 0) {
            for (const p of ps) if (p.grounded && Math.abs(p.y + C.PH - d.y * T) < 1.5 && p.x + C.PW > d.x * T + 1 && p.x < d.x * T + T - 1) { d.s = 1; d.t = 0.45; break; }
          } else if (d.s === 1) { d.t -= dt; if (d.t <= 0) { d.s = 2; d.t = 3.5; this.events.push({ e: 'crumble' }); } }
          else if (d.s === 2) { d.t -= dt; if (d.t <= 0 && !ps.some(p => overlap(p.x, p.y, C.PW, C.PH, d.x * T, d.y * T, T, T))) d.s = 0; }
        } else if (d.c === 'P') {
          if (d.s === 0) {
            const cx = d.x * T + T / 2, cy = d.y * T + T / 2;
            for (const p of ps) if (Math.abs(p.x + C.PW / 2 - cx) < 60 && Math.abs(p.y + C.PH / 2 - cy) < 48) { d.s = 1; d.t = C.POP_WARN; this.events.push({ e: 'warn' }); break; }
          } else if (d.s === 1) { d.t -= dt; if (d.t <= 0) { d.s = 2; this.events.push({ e: 'pop' }); } }
        } else if (d.c === 'X') {
          // 假地面：有人掉进去后显形（变成虚线框），之后大家都能看出这是陷阱
          if (d.s === 0 && ps.some(p => overlap(p.x, p.y, C.PW, C.PH, d.x * T, d.y * T, T, T))) {
            for (const e of this.dyn) if (e.c === 'X' && Math.abs(e.x - d.x) <= 2 && Math.abs(e.y - d.y) <= 10) e.s = 1;
            this.events.push({ e: 'fake' });
          }
        } else if (d.c === 'T') {
          const bx = d.x * T, by = d.y * T;
          if (d.s === 0) {
            for (const p of ps) if (p.y > by && Math.abs(p.x + C.PW / 2 - (bx + T / 2)) < T * 0.75) { d.s = 1; d.t = 0.45; this.events.push({ e: 'shake' }); break; }
          } else if (d.s === 1) { d.t -= dt; if (d.t <= 0) { d.s = 2; d.vy = 0; } }
          else if (d.s === 2) {
            d.vy = Math.min(1100, d.vy + C.GRAV * 1.2 * dt); d.fy += d.vy * dt;
            const yy = by + d.fy;
            for (const p of ps) if (overlap(p.x + 2, p.y, C.PW - 4, C.PH, bx + 2, yy, T - 4, T)) { this.crushed = p.id; }
            const ty = Math.floor((yy + T) / T);
            if (yy > this.L.h * T || this.boxSolid(bx + 4, yy + 2, T - 8, T - 2) && ty > d.y + 1) { d.s = 3; this.events.push({ e: 'thud' }); }
          }
        }
      }
      const n = ps.length;
      for (const w of this.wplat) {
        const x0 = w.x1 * T, x1 = (w.x2 + 1) * T, top = w.y * T;
        w.n = 0;
        if (!w.down) for (const p of ps) if (p.grounded && p.y + C.PH <= top + 1.5 && p.y + C.PH > top - C.PH * 4 - 2 && p.x + C.PW > x0 + 6 && p.x < x1 - 6 && this.restsOn(p, ps, top)) w.n++;
        const lim = Math.min(w.lim, n);
        if (!w.down && w.n > lim) { w.down = true; w.t = 3; this.events.push({ e: 'weight' }); }
        else if (w.down) { w.t -= dt; if (w.t <= 0 && !ps.some(p => overlap(p.x, p.y, C.PW, C.PH, x0, top, x1 - x0, T))) w.down = false; }
      }
    }
    // 是否（直接或踩着队友）压在某一高度的平台上
    restsOn(p, ps, top) {
      for (let k = 0, q = p; k < 6 && q; k++) {
        if (Math.abs(q.y + C.PH - top) < 1.5) return true;
        q = ps.find(o => o !== q && Math.abs(q.y + C.PH - o.y) < 1.5 && q.x + C.PW > o.x + 2 && q.x < o.x + C.PW - 2);
      }
      return false;
    }
    resetTraps() {
      for (const d of this.dyn) if (d.c !== 'H' && d.c !== 'X') { d.s = 0; d.t = 0; d.fy = 0; d.vy = 0; }
      this.crushed = null;
      if (this.goal) this.goal.passed.clear();
      for (const w of this.wplat) { w.down = false; w.t = 0; }
    }

    onSomeone(p, ps) {
      for (const q of ps) {
        if (q === p) continue;
        if (Math.abs(p.y + C.PH - q.y) < 1.5 && p.x + C.PW > q.x + 2 && p.x < q.x + C.PW - 2) return true;
      }
      return false;
    }
    touchSpike(p) {
      const T = C.T;
      const x0 = Math.floor(p.x / T), x1 = Math.floor((p.x + C.PW) / T);
      const y0 = Math.floor(p.y / T) - 1, y1 = Math.floor((p.y + C.PH) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++)
        {
          const c = this.tile(tx, ty);
          if ((c === '^' || (c === 'P' && this.dyn[this.dynAt[ty * this.L.w + tx]].s === 2)) && overlap(p.x + 3, p.y, C.PW - 6, C.PH, tx * T + 4, ty * T + 14, T - 8, 18)) return true;
          if (c === 'v' && overlap(p.x + 3, p.y, C.PW - 6, C.PH, tx * T + 4, ty * T, T - 8, 16)) return true;
        }
      return false;
    }

    dynStr() { let r = ''; for (const d of this.dyn) r += d.s; return r; }
    emote(id, i) { const p = this.players.find(q => q.id === id); if (p) { p.emote = i; p.emoteT = 2.2; } }

    // 网络快照（尽量精简）
    snapshot() {
      const g = {}; for (const ch in this.gates) g[ch] = [this.gates[ch].pressed ? 1 : 0, this.gates[ch].count, this.gates[ch].req];
      return {
        t: 's', k: this.tick, lv: this.levelIdx, ph: this.phase, pt: +this.phaseT.toFixed(2),
        tm: +this.time.toFixed(1), dn: this.deaths,
        p: this.players.map(p => [p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, p.face, p.grounded ? 1 : 0,
          Math.round(p.vx), p.emote == null ? -1 : p.emote, Math.round(p.vy)]),
        st: +this.time.toFixed(3),
        key: this.key ? [Math.round(this.key.x), Math.round(this.key.y), this.key.carrier] : null,
        g, d: this.doorOpen ? 1 : 0, dy: this.dynStr(), tr: this.dyn.map((d, i) => d.c === 'T' && d.s === 2 ? [i, Math.round(d.fy)] : null).filter(Boolean), gp: this.goal ? this.goal.passed.size : 0, mv: this.movers.map(m => [Math.round(m.x), Math.round(m.y)]), w: this.wplat.map(w => [w.n, Math.min(w.lim, this.players.length), w.down ? 1 : 0]), f: this.flags.map(f => f.on ? 1 : 0), pl: this.plates.map(p => p.n),
        x: this.ext ? this.extView() : undefined,
      };
    }
  }

  // ======================================================================
  // 第 7 关以后的新机制（只有关卡里用到时才启用；老关卡 this.ext 为 null，行为不变）
  // ======================================================================
  // 按人数生成本局地图：套用 team() 变体；塌陷段、假终点地板标成 Y；压顶区域的格子由移动方块代替
  function gridFor(L, n) {
    const hasExt = (L.variants && L.variants.length) || (L.collapses && L.collapses.length) || (L.fakegoals && L.fakegoals.length) || (L.crushes && L.crushes.length);
    if (!hasExt) return L.grid;
    L._gridN = L._gridN || {};
    const key = Math.max(1, n | 0);
    if (L._gridN[key]) return L._gridN[key];
    const g = L.grid.map(r => r.split(''));
    for (const v of L.variants || []) if (key >= v.min && key <= v.max) for (const [x, y, c] of v.cells) g[y][x] = c;
    for (const c of L.crushes || []) for (let y = c.y1; y <= c.y2; y++) for (let x = c.x1; x <= c.x2; x++) g[y][x] = '.';
    for (const c of L.collapses || []) for (let x = c.x1; x <= c.x2; x++) g[c.y][x] = 'Y';
    for (const f of L.fakegoals || []) for (let x = f.x1; x <= f.x2; x++) g[f.y + 1][x] = 'Y';
    return (L._gridN[key] = g.map(r => r.join('')));
  }

  const EXT = {
    extLoad(L) {
      const has = (k) => L[k] && (Array.isArray(L[k]) ? L[k].length : true);
      const uses = ['variants', 'drops', 'collapses', 'fakeflags', 'fakegoals', 'pistons', 'crushes', 'chasers', 'cages', 'balls', 'pillars', 'firebars', 'lava', 'sweeps'].some(has)
        || this.grid.some(r => /[!12Olu]/.test(r)) || (this.grid.join('').split('K').length > 2)
        || Object.values(L.links || {}).some(k => k.mode === 'exact' || k.mode === 'latch');
      if (!uses) { this.ext = null; return; }
      const T = C.T, n = Math.max(2, this.players.length), G = this.grid;
      const X = this.ext = { onoff: 0, cool: 0, solids: [], boxes: [], drops: [], cols: [], colAt: {}, keys: [], locks: [], lockAt: {}, levers: [], cages: [], pillars: [], fakeflags: [], balls: [], firebars: [], chasers: [], lava: null, n, sweeps: [], us: [], uAt: {} };
      // 身后塌陷：有人越过 trig 后，从 trig 左边 10 格起，地面一列一列往右塌
      X.sweeps = (L.sweeps || []).map(s => ({ trig: s.trig * T, y: s.y, x0: Math.max(0, s.trig - (s.back || 10)) * T, sp: Math.max(2.4, s.speed - 0.25 * (n - 2)) * T, front: -1e9, on: false, done: false }));
      // 一次性地砖：全队都踩过（或第一次踩上后过了 6 秒），并且上面没人时就碎
      // 同一行相连的几格算一块，一起碎
      for (let y = 0; y < G.length; y++) for (let x = 0; x < G[y].length; x++) if (G[y][x] === 'u') {
        if (x > 0 && G[y][x - 1] === 'u') { const i = X.uAt[y * L.w + x - 1]; X.uAt[y * L.w + x] = i; X.us[i].x2 = x; }
        else { X.uAt[y * L.w + x] = X.us.length; X.us.push({ x, x2: x, y, ids: new Set(), t0: -1, gone: false }); }
      }
      // 落刺
      for (const d of L.drops || []) {
        let wait = 0.3, mode = 'pass';
        if (d.trig === 'stand') { mode = 'stand'; wait = (L.standTimes && L.standTimes[Math.min(6, n)]) || 3; }
        else if (/^pass/.test(d.trig)) wait = parseFloat(d.trig.slice(4)) || 0.3;
        X.drops.push({ x1: d.x1, x2: d.x2, y: d.y, mode, wait, s: 0, t: 0, fy: 0, vy: 0, standT: 0 });
      }
      // 塌陷段与假终点
      const addCol = (x1, x2, y, trig, sign) => { const i = X.cols.length; X.cols.push({ x1, x2, y, trig, sign, s: 0, t: 0, fy: 0, vy: 0 }); for (let x = x1; x <= x2; x++) X.colAt[y * L.w + x] = i; };
      for (const c of L.collapses || []) addCol(c.x1, c.x2, c.y, c.trig, null);
      for (const f of L.fakegoals || []) addCol(f.x1, f.x2, f.y + 1, null, { x: f.x, y: f.y });
      // 假存档旗：旁边两格内的弹出尖刺只由它触发，并且不预警
      for (const f of L.fakeflags || []) {
        X.fakeflags.push({ x: f.x, y: f.y, used: false });
        for (const d of this.dyn) if (d.c === 'P' && Math.abs(d.x - f.x) <= 2 && Math.abs(d.y - f.y) <= 1) d.linked = true;
      }
      // 压顶（触发后整块往下压）
      for (const c of L.crushes || []) {
        const sp = (c.dy * T) / (2.6 + 0.5 * n);            // 人越多压得越慢
        X.solids.push({ kind: 'crush', x: c.x1 * T, y: c.y1 * T, w: (c.x2 - c.x1 + 1) * T, h: (c.y2 - c.y1 + 1) * T, y0: c.y1 * T, dy: c.dy * T, trig: c.trig * T, ret: c.ret !== false, sp, s: 0, t: 0 });
      }
      // 活塞（固定节奏往返）
      for (const p of L.pistons || []) X.solids.push({ kind: 'piston', x: p.x * T, y: p.y * T, w: p.w * T, h: p.h * T, x0: p.x * T, y0: p.y * T, dx: p.dx * T, dy: p.dy * T, period: p.period, phase: p.phase || 0 });
      // 箱子
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (G[y][x] === 'O') X.boxes.push({ box: true, isBox: true, x: x * T + 1, y: y * T, w: 30, h: 32, x0: x * T + 1, y0: y * T, vx: 0, vy: 0 });   // 高度正好一格：掉进一格深的坑后与地面齐平
      X.boxes.sort((a, b) => a.x0 - b.x0);
      // 第二把以后的钥匙与锁（第一组由原有逻辑处理）
      let kFirst = true, dFirst = true;
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const c = G[y][x];
        if (c === 'K') { if (kFirst) kFirst = false; else X.keys.push({ hx: x * T + 6, hy: y * T + 8, x: x * T + 6, y: y * T + 8, carrier: null, used: false }); }
        if (c === 'D') { if (dFirst) dFirst = false; else { const i = X.locks.length; X.locks.push({ tx: x, ty: y, open: false }); X.lockAt[y * L.w + x] = i; X.lockAt[(y - 1) * L.w + x] = i; } }
        if (c === 'l') X.levers.push({ x, y, ch: 'l', touching: new Set() });
      }
      // 吊篮与升柱：作为移动平台加入（只能从上方站上去）
      const need = (k) => k === 'all' ? n : k === 'half' ? Math.ceil(n / 2) : n - Math.ceil(n / 2);
      for (const c of L.cages || []) {
        const m = { x0: c.x * T, y0: (c.y + c.h) * T, w: c.w * T, dx: c.dx * T, dy: c.dy * T, x: c.x * T, y: (c.y + c.h) * T, mdx: 0, mdy: 0, cage: true, need: need(c.need), group: c.need === 'all' ? 'a' + X.cages.length : 'pair', u: 0, sp: 1 / Math.max(1.5, Math.hypot(c.dx, c.dy) / 3), go: false, cnt: 0, cw: c.w, ch: c.h, period: 1, phase: 0 };
        X.cages.push(m); this.movers.push(m);
      }
      for (const p of L.pillars || []) {
        const ch = Object.keys(L.links).find(k => L.links[k].mode === 'pillar');
        const m = { x0: (p.x - 1) * T, y0: p.y * T, w: 3 * T, dx: 0, dy: -p.h * T, x: (p.x - 1) * T, y: p.y * T, mdx: 0, mdy: 0, pillar: true, ch, u: 0, t: 0, ph: p.h, period: 1, phase: 0 };
        X.pillars.push(m); this.movers.push(m);
      }
      X.balls = (L.balls || []).map(b => ({ x: b.x * T + T / 2, y: b.y * T + T / 2 }));
      X.firebars = (L.firebars || []).map(f => ({ x: f.x * T + T / 2, y: f.y * T + T / 2, len: f.len, speed: f.speed }));
      X.chasers = (L.chasers || []).map(c => ({ trig: c.trig * T, x0: (c.trig - 12) * T, x: -1e9, sp: Math.max(2.2, c.speed - 0.3 * (n - 2)) * T, on: false }));
      if (L.lava) X.lava = { y: L.h * T, rate: L.lava.rate * T * (1.15 - 0.075 * n), surge: 0 };
      this.extReset(true);
    },

    extReset(first) {
      const X = this.ext, T = C.T;
      X.onoff = 0; X.cool = 0;
      for (const d of X.drops) { d.s = 0; d.t = 0; d.fy = 0; d.vy = 0; d.standT = 0; }
      for (const c of X.cols) { c.s = 0; c.t = 0; c.fy = 0; c.vy = 0; }
      for (const f of X.fakeflags) f.used = false;
      for (const s of X.solids) if (s.kind === 'crush') { s.y = s.y0; s.s = 0; s.t = 0; }
      for (const c of X.chasers) { c.on = false; c.x = -1e9; }
      if (X.lava) { X.lava.y = this.cp.y + C.PH + 7 * T; X.lava.surge = 0; }   // 熔岩从存档点下方 7 格开始涨
      const cpx = this.cp.x;
      for (const s of X.sweeps) { s.on = false; s.front = -1e9; s.done = !first && s.trig <= cpx; }
      for (const u of X.us) if (first || u.x * T > cpx) { u.gone = false; u.ids.clear(); u.t0 = -1; }
      for (const pl of this.plates) { const lk = this.L.links[pl.ch]; if (lk && lk.mode === 'latch' && (first || pl.x * T > cpx)) { this.gates[pl.ch].latched = false; this.gates[pl.ch].pressed = false; } }
      // 箱子、吊篮、钥匙：还在存档点前方的才复位，已经用过的留在原处
      for (const b of X.boxes) if (first || b.x0 > cpx) { b.x = b.x0; b.y = b.y0; b.vx = 0; b.vy = 0; }
      const vert = this.L.h > this.L.w;   // 竖版关卡按高度判断“在存档点前方”
      for (const m of X.cages) if (first || (vert ? m.y0 <= this.cp.y + C.PH + T : m.x0 + m.w > cpx)) { m.hold = 0; m.u = 0; m.go = false; m.x = m.x0; m.y = m.y0; }
      for (const m of X.pillars) { m.u = 0; m.t = 0; m.x = m.x0; m.y = m.y0; }
      for (const k of X.keys) if (!k.used && (first || !(k.carrier && cpx > k.hx && this.players.some(p => p.id === k.carrier)))) { k.carrier = null; k.x = k.hx; k.y = k.hy; }
      for (const lv of X.levers) lv.touching.clear();
      for (const ch in this.gates) if (this.L.links[ch].mode === 'lever') this.gates[ch].pressed = false;
    },

    extSolid(c, tx, ty) {
      const X = this.ext, k = ty * this.L.w + tx;
      for (const s of X.sweeps) if (s.on && (tx + 1) * C.T <= s.front && ty >= s.y - 2 && c !== '.') return false;
      if (c === 'u') return !X.us[X.uAt[k]].gone;
      if (X.lockAt[k] != null) return !X.locks[X.lockAt[k]].open;
      if (c === '!') return true;
      if (c === '1') return X.onoff === 0;
      if (c === '2') return X.onoff === 1;
      if (c === 'Y') return X.cols[X.colAt[k]].s < 2;
      if (c === 'Z' || c === 'O' || c === 'l') return false;
      if (c === 'L') return this.gates.l ? this.gates.l.pressed : false;
      return undefined;
    },

    // 移动方块与箱子：返回与给定矩形重叠的那一个
    rectHit(x, y, w, h, self) {
      const X = this.ext;
      for (const s of X.solids) if (x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y) return s;
      for (const b of X.boxes) if (b !== self && x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return b;
      return null;
    },
    // 推箱子：箱子跟着人走同样的距离；前面被挡住就推不动
    pushBox(b, s) {
      const x0 = b.x, y0 = b.y;
      b.x += s;
      if (this.boxSolid(b.x, b.y, b.w, b.h) || this.rectHit(b.x, b.y, b.w, b.h, b)) {
        // 箱子垫在坑里的箱子上时比地面低一点：推它时顺势抬上去
        let ok = false;
        const onBox = this.ext.boxes.some(o => o !== b && Math.abs(o.y - (y0 + b.h)) < 1 && o.x < x0 + b.w && o.x + o.w > x0);
        for (let up = 1; up <= 4 && !ok && onBox; up++) { b.y = y0 - up; ok = !this.boxSolid(b.x, b.y, b.w, b.h) && !this.rectHit(b.x, b.y, b.w, b.h, b); }
        if (!ok) { b.x = x0; b.y = y0; return false; }
      }
      b.pushT = 0.1;
      return true;
    },

    // 顶到开关砖
    extHeadHit(p) {
      const X = this.ext, T = C.T, ty = Math.floor((p.y - 1) / T);
      if (X.cool > 0) return;
      for (let tx = Math.floor((p.x + 2) / T); tx <= Math.floor((p.x + C.PW - 2) / T); tx++) {
        if (this.tile(tx, ty) !== '!') continue;
        X.onoff ^= 1; X.cool = 0.35; X.bump = { x: tx, y: ty, t: this.time };
        this.events.push({ e: 'switch' });
        if (X.lava) X.lava.surge += 3 * T;              // 熔岩塔：每顶一次开关，熔岩猛涨 3 格
        // 砖块出现在人身上：直接挤死
        for (const q of this.players) if (this.boxSolid(q.x + 2, q.y + 2, C.PW - 4, C.PH - 4)) { this.crushed = q.id; break; }
        return;
      }
    },

    extPre(ps, dt) {
      const X = this.ext, T = C.T;
      if (X.cool > 0) X.cool -= dt;
      // 吊篮：数人，够了就出发（成对的吊篮要两边都够）
      for (const m of X.cages) {
        m.cnt = 0;
        for (const p of ps) { const cx = p.x + C.PW / 2; if (p.grounded && cx > m.x + 4 && cx < m.x + m.w - 4 && this.restsOn(p, ps, m.y)) m.cnt++; }   // 身体中心在吊篮里才算
      }
      for (const m of X.cages) {
        if (m.go || m.u >= 1) continue;
        const grp = X.cages.filter(o => o.group === m.group);
        // 人数够了先等 0.6 秒、期间一直够才出发，免得最后一个人刚踩到边上就被丢下
        if (grp.every(o => o.cnt >= o.need)) { m.hold = (m.hold || 0) + dt; if (m.hold >= (grp.length > 1 ? 0 : 0.6)) for (const o of grp) o.go = true; } else m.hold = 0;
      }
      for (const m of X.cages) if (m.go && m.u < 1) m.u = Math.min(1, m.u + m.sp * dt);
      // 升柱：踩一下压板就锁定，1.5 秒后慢慢升起
      for (const m of X.pillars) {
        const g = this.gates[m.ch];
        if (m.t === 0 && g && g.pressed) m.t = 1e-6;
        if (m.t > 0) { m.t += dt; if (m.t > 1.5) m.u = Math.min(1, m.u + dt / 4); }
      }

      // 移动方块
      for (const s of X.solids) {
        let nx = s.x, ny = s.y;
        if (s.kind === 'piston') {
          const ph = ((this.time / s.period + s.phase) % 1 + 1) % 1, sm = (k) => k * k * (3 - 2 * k);
          const u = ph < 0.2 ? 0 : ph < 0.5 ? sm((ph - 0.2) / 0.3) : ph < 0.7 ? 1 : 1 - sm((ph - 0.7) / 0.3);
          nx = s.x0 + s.dx * u; ny = s.y0 + s.dy * u;
        } else if (s.kind === 'crush') {
          if (s.s === 0 && ps.some(p => p.x + C.PW / 2 > s.trig && p.x < s.x + s.w)) { s.s = 1; this.events.push({ e: 'rumble' }); }
          if (s.s === 1) { ny = Math.min(s.y0 + s.dy, s.y + s.sp * dt); if (ny >= s.y0 + s.dy) { s.s = 2; s.t = 1.2; } }
          else if (s.s === 2 && s.ret) { s.t -= dt; if (s.t <= 0) s.s = 3; }
          else if (s.s === 3) { ny = Math.max(s.y0, s.y - T * dt); if (ny <= s.y0) s.s = 0; }
        }
        const mdx = nx - s.x, mdy = ny - s.y;
        s.x = nx; s.y = ny;
        if (!mdx && !mdy) continue;
        for (const p of ps) {
          const on = mdy !== 0 && Math.abs(p.y + C.PH - (s.y - mdy)) < 2 && p.x + C.PW > s.x && p.x < s.x + s.w;   // 站在方块上面
          if (!overlap(p.x, p.y, C.PW, C.PH, s.x, s.y, s.w, s.h) && !(on && mdy < 0)) { if (on && mdy > 0) p.y += mdy; continue; }
          if (mdy < 0) { p.y = s.y - C.PH; p.vy = Math.min(p.vy, 0); p.grounded = true; }
          else if (mdy > 0) p.y = s.y + s.h + 0.01;
          if (mdx > 0) p.x = s.x + s.w + 0.01; else if (mdx < 0) p.x = s.x - C.PW - 0.01;
          if (this.boxSolid(p.x + 1, p.y + 1, C.PW - 2, C.PH - 2)) this.crushed = p.id;   // 被挤进墙里
        }
      }
      // 箱子：重力、落地、被移动平台带着走
      for (const b of X.boxes) {
        // 先跟着上一帧所在的移动平台走，再判断是否还在平台上
        if (b.onM) { const m = b.onM, x0 = b.x; b.x += m.mdx; if (this.boxSolid(b.x, b.y, b.w, b.h)) b.x = x0; if (b.x + b.w > m.x + 2 && b.x < m.x + m.w - 2) b.y = m.y - b.h; else b.onM = null; }
        b.vy = Math.min(C.MAXFALL, b.vy + C.GRAV * dt);
        let dy = b.vy * dt, landed = false; const wasOn = b.onM; b.onM = null;
        const step = Math.sign(dy) * Math.min(Math.abs(dy), 8);
        while (Math.abs(dy) > 0.001) {
          const s = Math.sign(dy) * Math.min(Math.abs(dy), 8); dy -= s;
          const prevB = b.y + b.h; b.y += s;
          if (this.boxSolid(b.x, b.y, b.w, b.h)) { b.y = s > 0 ? Math.floor((b.y + b.h) / T) * T - b.h : (Math.floor(b.y / T) + 1) * T; landed = s > 0; break; }
          const r = this.rectHit(b.x, b.y, b.w, b.h, b);
          if (r) { b.y = s > 0 ? r.y - b.h : r.y + r.h; landed = s > 0; break; }
          let onM = null;
          if (s > 0) for (const m of this.movers) if (b.x + b.w > m.x + 2 && b.x < m.x + m.w - 2 && prevB <= m.y + 1.5 && b.y + b.h > m.y - 0.5) { b.y = m.y - b.h; onM = m; break; }
          if (onM) { landed = true; b.onM = onM; break; }
        }
        if (landed) { if (b.vy > 250) this.events.push({ e: 'thud' }); b.vy = 0; }
        // 从高处掉下来的箱子砸到人
        if (b.vy > 200) for (const p of ps) if (overlap(p.x + 2, p.y, C.PW - 4, 10, b.x, b.y, b.w, b.h)) this.crushed = p.id;
      }
    },

    extPost(ps, dt) {
      const X = this.ext, T = C.T, L = this.L;
      for (const s of X.sweeps) {
        if (!s.on && !s.done && ps.some(p => p.x + C.PW / 2 > s.trig)) { s.on = true; s.front = s.x0; this.events.push({ e: 'collapse' }); }
        if (s.on) { const f0 = s.front; s.front += s.sp * dt; if (Math.floor(f0 / T) !== Math.floor(s.front / T)) for (const p of ps) this.unstick(p); }
      }
      for (const u of X.us) {
        if (u.gone) continue;
        const top = u.y * T, x0 = u.x * T, x1 = (u.x2 + 1) * T;
        let on = false;
        for (const p of ps) if (p.grounded && Math.abs(p.y + C.PH - top) < 1.5 && p.x + C.PW > x0 + 1 && p.x < x1 - 1) { on = true; u.ids.add(p.id); }
        if (on && u.t0 < 0) u.t0 = this.time;
        if (!on && u.ids.size && (u.ids.size >= ps.length || this.time - u.t0 > 6)) { u.gone = true; this.events.push({ e: 'crumble' }); }
      }
      // 落刺
      for (const d of X.drops) {
        const x0 = d.x1 * T, x1 = (d.x2 + 1) * T;
        if (d.s === 0) {
          if (d.mode === 'pass') { if (ps.some(p => p.x + C.PW / 2 > x1)) { d.s = 1; d.t = d.wait; } }
          else {
            const riding = (p) => { const m = p.onMover != null && this.movers[p.onMover]; return m && m.cage && m.go && m.u < 1; };   // 还在电梯上升中不算“停留”
            const under = ps.some(p => p.grounded && p.x + C.PW / 2 > x0 && p.x + C.PW / 2 < x1 && p.y > d.y * T && Math.abs(p.vx) < 30 && !riding(p));
            d.standT = under ? d.standT + dt : 0;
            if (d.standT >= d.wait) { d.s = 1; d.t = 0; }
          }
        } else if (d.s === 1) { d.t -= dt; if (d.t <= 0) { d.s = 2; d.vy = 250; this.events.push({ e: 'drop' }); } }
        else if (d.s === 2) {
          d.vy = Math.min(1300, d.vy + C.GRAV * 1.4 * dt); d.fy += d.vy * dt;
          const yy = d.y * T + d.fy;
          for (const p of ps) if (overlap(p.x + 3, p.y, C.PW - 6, C.PH, x0 + 4, yy + 4, x1 - x0 - 8, T - 8)) this.crushed = p.id;
          if (yy > L.h * T || this.boxSolid(x0 + 4, yy + T - 4, x1 - x0 - 8, 4)) d.s = 3;
        }
      }
      // 塌陷
      for (const c of X.cols) {
        if (c.s === 0) {
          let go = false;
          if (c.sign) go = ps.some(p => overlap(p.x, p.y, C.PW, C.PH, c.sign.x * T, (c.sign.y - 1) * T, T, T * 2));
          else if (typeof c.trig === 'string') { const g = this.gates[c.trig]; go = !!g && g.count > g.req; }   // 天平超重
          else if (c.trig != null) go = ps.some(p => p.x + C.PW / 2 > c.trig * T + T / 2);
          if (go) { c.s = 1; c.t = 0.12; this.events.push({ e: 'collapse' }); }
        } else if (c.s === 1) { c.t -= dt; if (c.t <= 0) { c.s = 2; for (const p of ps) this.unstick(p); } }
        else if (c.s === 2) { c.vy = Math.min(1000, c.vy + C.GRAV * dt); c.fy += c.vy * dt; }
      }
      // 假存档旗
      for (const f of X.fakeflags) if (!f.used && ps.some(p => overlap(p.x, p.y, C.PW, C.PH, f.x * T + 8, f.y * T - 14, 8, T + 14))) {   // 只有旗杆附近算碰到
        f.used = true;
        for (const d of this.dyn) if (d.linked) d.s = 2;
        this.events.push({ e: 'pop' });
      }
      // 拉杆：每个人碰到时扳一下
      for (const lv of X.levers) {
        for (const p of ps) {
          const t = overlap(p.x, p.y, C.PW, C.PH, lv.x * T + 6, lv.y * T, T - 12, T);
          if (t && !lv.touching.has(p.id)) { lv.touching.add(p.id); const g = this.gates[lv.ch]; g.pressed = !g.pressed; this.events.push({ e: g.pressed ? 'gateOn' : 'gateOff', ch: lv.ch }); for (const q of ps) this.unstick(q); }
          else if (!t) lv.touching.delete(p.id);
        }
      }
      // 第二把以后的钥匙
      for (const k of X.keys) {
        if (k.used) continue;
        if (!k.carrier) { for (const p of ps) if (!(this.key && this.key.carrier === p.id) && overlap(p.x, p.y, C.PW, C.PH, k.x, k.y, 20, 16)) { k.carrier = p.id; this.events.push({ e: 'key', id: p.id }); break; } }
        else {
          const c = ps.find(p => p.id === k.carrier);
          if (!c) { k.carrier = null; k.x = k.hx; k.y = k.hy; continue; }
          k.x = c.x + 1; k.y = c.y - 34;
          for (const lk of X.locks) if (!lk.open && overlap(c.x, c.y, C.PW, C.PH, lk.tx * T - 6, (lk.ty - 1) * T, T + 12, T * 2)) { lk.open = true; k.used = true; k.carrier = null; k.x = -999; this.events.push({ e: 'door' }); break; }
        }
      }
      // 追刺
      for (const c of X.chasers) {
        if (!c.on && ps.some(p => p.x + C.PW / 2 > c.trig)) { c.on = true; c.x = c.x0; this.events.push({ e: 'chase' }); }
        if (c.on) c.x += c.sp * dt;
      }
      // 熔岩
      if (X.lava) {
        const lv = X.lava, sv = Math.min(lv.surge, 6 * T * dt);
        lv.surge -= sv; lv.y -= lv.rate * dt + sv;
      }
    },

    extKill(p) {
      const X = this.ext;
      for (const c of X.chasers) if (c.on && p.x < c.x + 10) return true;
      if (X.lava && p.y + C.PH > X.lava.y + 4) return true;
      for (const b of X.balls) if (Math.hypot(p.x + C.PW / 2 - b.x, p.y + C.PH / 2 - b.y) < 9 + 12) return true;
      for (const f of X.firebars) {
        const a = this.time * f.speed;
        for (let k = 0; k <= f.len; k++) {
          const bx = f.x + Math.cos(a) * k * C.T * 0.9, by = f.y + Math.sin(a) * k * C.T * 0.9;
          if (Math.hypot(p.x + C.PW / 2 - bx, p.y + C.PH / 2 - by) < 7 + 11) return true;
        }
      }
      return false;
    },

    boxesOnPlate(pl, list) {
      const link = this.L.links[pl.ch]; if (!link || link.mode === 'lever') return list ? [] : 0;
      const px0 = pl.x * C.T, px1 = px0 + C.T, py = (pl.y + 1) * C.T;
      const r = [];
      for (const b of this.ext.boxes) if (Math.abs(b.y + b.h - py) < 2 && b.x + b.w > px0 + 4 && b.x < px1 - 4) r.push(b);
      return list ? r : r.length;
    },

    extView() {
      const X = this.ext;
      return {
        oo: X.onoff, bump: X.bump ? [X.bump.x, X.bump.y, +(this.time - X.bump.t).toFixed(2)] : null,
        dr: X.drops.map(d => [d.s, Math.round(d.fy)]), co: X.cols.map(c => [c.s, Math.round(c.fy)]),
        so: X.solids.map(s => [Math.round(s.x), Math.round(s.y), s.w, s.h, s.kind === 'crush' ? 1 : 0]),
        bx: X.boxes.map(b => [Math.round(b.x), Math.round(b.y)]),
        ks: X.keys.map(k => [Math.round(k.x), Math.round(k.y), k.carrier, k.used ? 1 : 0]), lk: X.locks.map(l => l.open ? 1 : 0),
        cg: X.cages.map(m => [Math.round(m.x), Math.round(m.y), m.cnt, m.need, m.cw, m.ch]),
        pi: X.pillars.map(m => [Math.round(m.x), Math.round(m.y), m.ph]),
        ch: X.chasers.map(c => c.on ? Math.round(c.x) : null), lv: X.lava ? Math.round(X.lava.y) : null,
        ff: X.fakeflags.map(f => f.used ? 1 : 0), t: +this.time.toFixed(2),
        sw: X.sweeps.map(s => s.on ? Math.round(s.front) : null), ug: X.us.map(u => u.gone ? 2 : u.ids.size ? 1 : 0).join(''),
      };
    },
  };
  Object.assign(Sim.prototype, EXT);

  function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  const api = { Sim, C, required, gridFor };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeSim = api;
})(this);
