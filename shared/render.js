// 画面绘制（与平台无关）：只依赖 Canvas 2D 接口。
// 网页版与将来的微信小游戏共用这一份代码；平台差异（创建离屏画布、时钟）由 env 注入：
//   网页：createCanvas = document.createElement('canvas')；微信小游戏：createCanvas = wx.createCanvas()
(function (root) {
  const RopeSim = typeof require !== 'undefined' ? require('./sim.js') : root.RopeSim;
  const { C } = RopeSim;
  const T = C.T;
  const EMOTES = ['等一下', '跳！', '往左', '往右', '我先走', '拉我上去', '三、二、一', '好！'];

  function create(env) {
    const popWarn = {};   // 弹出尖刺开始预警的时刻（客户端本地计时，用于闪烁）
    let ctx = null;
    const opts = { myId: null, mode: null, signSpin: 0 };
    const state = { get signSpin() { return opts.signSpin; } };
  // ---------------- 角色像素图（原创） ----------------
  const LOOKS = [
    { name: '蓝', c: '#0A84FF', d: '#0059C7', acc: 'cap' },
    { name: '橙', c: '#FF9F0A', d: '#C77700', acc: 'beanie' },
    { name: '绿', c: '#30D158', d: '#1E9A3E', acc: 'phones' },
    { name: '粉', c: '#FF375F', d: '#C81E44', acc: 'bow' },
    { name: '紫', c: '#BF5AF2', d: '#8E3CC0', acc: 'sprout' },
  ];
  const BODY = [
    '...XXXXX...', '..XXXXXXX..', '.XXXXXXXXX.', '.XXXXXXXXX.', 'XXXXXXXXXXX', 'XXXXXWBXXWB',
    'XXXXXWBXXWB', 'XXXXXXXXXXX', '.XXXXXXXXX.', '.XXXXXXXXX.', '..XXXXXXX..', '..XXXXXXX..',
  ];
  const FEET = { idle: ['..DDD.DDD..', '..DD...DD..'], walk: ['.DDD...DDD.', '.DD.....DD.'], walk2: ['...DD.DD...', '...DD.DD...'], jump: ['...DDDDD...', '...........'], hang: ['...D...D...', '...D...D...'] };
  const ACC = {
    cap: { '-1': '...DDDDD...', '0': '..DDDDDDD..', '1': '..DDDDDDDDD' },
    beanie: { '-3': '.....W.....', '-2': '....WWW....', '-1': '..DDDDDDD..', '0': '.DDDDDDDDD.', '1': '.DLDLDLDLD.' },
    phones: { '-1': '..KKKKKKK..', '0': '.K.......K.', '1': 'K.........K', '4': 'K..........', '5': 'K..........', '6': 'K..........' },
    bow: { '-2': '..YY.YY....', '-1': '..YYYYY....', '0': '...YYY.....' },
    sprout: { '-3': '......GG...', '-2': '.....GG....', '-1': '.....G.....' },
  };
  const HEAD = 4, SW = 11, SH = 18; // 精灵：11×18 像素（含 4 行头饰空间），绘制时放大 2 倍
  const spriteCache = {};
  function sprite(look, frame, blink) {
    const key = look + frame + (blink ? 'b' : '');
    if (spriteCache[key]) return spriteCache[key];
    const L = LOOKS[look % LOOKS.length];
    const cv = env.createCanvas(SW + 2, SH + 2);
    const g = cv.getContext('2d');
    const px = Array.from({ length: SH }, () => new Array(SW).fill(null));
    const pal = { X: L.c, D: L.d, W: '#FFFFFF', B: '#1C1C1E', L: '#FFFFFF', K: '#2C2C2E', Y: '#FFD60A', G: '#1E9A3E' };
    BODY.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      let c = ch;
      if (blink && (c === 'W' || c === 'B')) c = y === 6 ? 'B' : 'X';   // 闭眼：只留一道眼线
      px[y + HEAD][x] = pal[c];
    }));
    FEET[frame].forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') px[y + HEAD + BODY.length][x] = pal[ch]; }));
    const acc = ACC[L.acc];
    for (const k in acc) [...acc[k]].forEach((ch, x) => { if (ch !== '.') px[+k + HEAD][x] = pal[ch]; });
    // 描边
    g.fillStyle = 'rgba(28,28,30,.9)';
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      if (px[y][x]) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => px[y + dy] && px[y + dy][x + dx]);
      if (n) g.fillRect(x + 1, y + 1, 1, 1);
    }
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (px[y][x]) { g.fillStyle = px[y][x]; g.fillRect(x + 1, y + 1, 1, 1); }
        return (spriteCache[key] = cv);
  }
  function avatar(look, size = 40) {
    const cv = env.createCanvas(size, size);
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const s = sprite(look, 'idle'); const k = Math.floor(size / (SH + 2));
    g.drawImage(s, (size - s.width * k) / 2, (size - s.height * k) / 2, s.width * k, s.height * k);
    return cv;
  }


  const COL = { bg: '#DCE7F5', solid: '#3A4D63', top: '#6F87A3', inner: '#34465A', spike: '#FF453A', key: '#FFCC00', plate: '#FF9F0A', gate: '#8E8E93', rope: '#22344A', door: '#1C1C1E', text: '#1C1C1E' };

  function drawLevel(v, L, x0, y0, x1, y1) {
    const g = ctx;
    const tx0 = Math.max(0, Math.floor(x0 / T)), tx1 = Math.min(L.w - 1, Math.floor(x1 / T));
    const ty0 = Math.max(0, Math.floor(y0 / T)), ty1 = Math.min(L.h - 1, Math.floor(y1 / T));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const c = L.grid[ty][tx], X = tx * T, Y = ty * T;
      const meta = metaOf(L);
      const ds = meta.dynIdx[ty * L.w + tx] != null && v.dy ? +v.dy[meta.dynIdx[ty * L.w + tx]] : 0;
      if (c === 'X' && ds === 1) {
        g.fillStyle = 'rgba(58,77,99,.12)'; g.fillRect(X, Y, T, T);
        g.strokeStyle = 'rgba(58,77,99,.45)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.strokeRect(X + 1, Y + 1, T - 2, T - 2); g.setLineDash([]);
      } else if (c === '#' || c === 'X') {
        g.fillStyle = COL.solid; g.fillRect(X - 0.5, Y - 0.5, T + 1, T + 1);
        const above = ty > 0 ? L.grid[ty - 1][tx] : '.';
        if (above !== '#' && above !== 'X') { g.fillStyle = COL.top; g.fillRect(X, Y, T, 4); }
        if ((tx * 7 + ty * 13) % 5 === 0 && above === '#') { g.fillStyle = COL.inner; g.fillRect(X + 8, Y + 10, 6, 4); }
      } else if (c === 'C') {
        if (ds !== 2) {
          const sx = ds === 1 ? Math.sin(env.now() / 25 + tx) * 1.5 : 0;
          g.fillStyle = '#9C7656'; g.fillRect(X + sx, Y, T, T);
          g.fillStyle = '#B8916F'; g.fillRect(X + sx, Y, T, 4);
          g.strokeStyle = '#5E4430'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + sx + 8, Y + 6); g.lineTo(X + sx + 15, Y + 16); g.lineTo(X + sx + 11, Y + 27); g.moveTo(X + sx + 15, Y + 16); g.lineTo(X + sx + 24, Y + 20); g.stroke();
        }
      } else if (c === 'H') {
        if (ds === 1) { g.fillStyle = '#5E5CE6'; g.fillRect(X, Y, T, T); g.fillStyle = '#7D7AFF'; g.fillRect(X, Y, T, 4); }
      } else if (c === 'P') {
        const k = ty * L.w + tx;
        if (ds === 1) { if (!popWarn[k]) popWarn[k] = env.now(); } else delete popWarn[k];
        if (ds === 2) {
          g.fillStyle = COL.spike;
          for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(X + i * 16 + 1, Y + T); g.lineTo(X + i * 16 + 8, Y + T - 18); g.lineTo(X + i * 16 + 15, Y + T); g.fill(); }
        } else if (ds === 1 && Math.floor((env.now() - popWarn[k]) / 150) % 2 === 0) {
          // 预警：尖刺从地缝里闪两下（亮 0.15 秒、灭 0.15 秒，共两次）再冒出
          g.fillStyle = COL.spike;
          g.fillRect(X + 2, Y + T - 3, T - 4, 3);
          for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(X + i * 16 + 3, Y + T - 2); g.lineTo(X + i * 16 + 8, Y + T - 9); g.lineTo(X + i * 16 + 13, Y + T - 2); g.fill(); }
        }
      } else if (c === 'v') {
        g.fillStyle = COL.spike;
        for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(X + i * 16 + 1, Y); g.lineTo(X + i * 16 + 8, Y + 18); g.lineTo(X + i * 16 + 15, Y); g.fill(); }
      } else if (c === 'W') {
        const wi = meta.wAt[ty * L.w + tx], ws = v.w ? v.w[wi] : [0, 2, 0];
        if (!ws[2]) { g.fillStyle = ws[0] >= ws[1] ? '#E8A33D' : '#7FA6C4'; g.fillRect(X, Y, T, 10); g.fillStyle = '#4F7590'; g.fillRect(X, Y + 10, T, 2); if (tx % 2) { g.fillRect(X + T - 2, Y, 2, 10); } }
      } else if (c === 'T') {
        if (ds < 2) { const sx = ds === 1 ? Math.sin(env.now() / 20) * 2 : 0; drawRock(X + sx, Y); }
      } else if (c === '<' || c === '>') {
        g.fillStyle = '#3A3A3C'; g.fillRect(X, Y, T, T);
        const off = ((env.now() / 1000) * C.CONVEYOR * (c === '>' ? 1 : -1)) % 16;
        g.save(); g.beginPath(); g.rect(X, Y, T, 8); g.clip();
        g.fillStyle = '#FFD60A';
        for (let k = -16; k < T + 16; k += 16) {
          const bx = X + k + off;
          g.beginPath();
          if (c === '>') { g.moveTo(bx, Y); g.lineTo(bx + 5, Y + 4); g.lineTo(bx, Y + 8); g.lineTo(bx + 3, Y + 8); g.lineTo(bx + 8, Y + 4); g.lineTo(bx + 3, Y); }
          else { g.moveTo(bx + 8, Y); g.lineTo(bx + 3, Y + 4); g.lineTo(bx + 8, Y + 8); g.lineTo(bx + 5, Y + 8); g.lineTo(bx, Y + 4); g.lineTo(bx + 5, Y); }
          g.fill();
        }
        g.restore();
        g.fillStyle = '#48484A'; g.fillRect(X, Y + 8, T, 2);
      } else if (c === 's') {
        g.fillStyle = '#8E8E93'; g.fillRect(X + 4, Y + T - 6, T - 8, 6);
        g.fillStyle = '#C7C7CC'; for (let k = 0; k < 3; k++) g.fillRect(X + 9, Y + T - 12 - k * 4, T - 18, 2);
        g.fillStyle = '#FF3B30'; g.fillRect(X + 2, Y + T - 22, T - 4, 7); g.fillStyle = '#fff'; g.fillRect(X + 2, Y + T - 22, T - 4, 2);
      } else if (c === '^') {
        g.fillStyle = COL.spike;
        for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(X + i * 16 + 1, Y + T); g.lineTo(X + i * 16 + 8, Y + 14); g.lineTo(X + i * 16 + 15, Y + T); g.fill(); }
      } else if (c === 'A' || c === 'B') {
        const ch = c.toLowerCase(), link = L.links[ch], gs = v.g[ch] || [0, 0, 1];
        const solid = link.mode === 'bridge' ? gs[0] : !gs[0];
        if (link.mode === 'bridge') {
          if (solid) { g.fillStyle = '#C77700'; g.fillRect(X, Y, T, 10); g.fillStyle = COL.plate; g.fillRect(X + 1, Y + 1, T - 2, 7); }
          else { g.strokeStyle = 'rgba(255,159,10,.55)'; g.setLineDash([4, 4]); g.lineWidth = 2; g.strokeRect(X + 1, Y + 1, T - 2, 8); g.setLineDash([]); }
        } else {
          if (solid) {
            g.fillStyle = COL.gate; g.fillRect(X + 6, Y, T - 12, T);
            g.fillStyle = '#6C6C70'; for (let k = 0; k < T; k += 8) g.fillRect(X + 6, Y + k, T - 12, 3);
          } else { g.strokeStyle = 'rgba(142,142,147,.5)'; g.lineWidth = 2; g.setLineDash([4, 4]); g.strokeRect(X + 7, Y, T - 14, T); g.setLineDash([]); }
        }
      }
    }
    // 压板
    const sim0 = L._plates || (L._plates = platesOf(L));
    sim0.forEach((pl, i) => {
      const X = pl.x * T, Y = pl.y * T, gs = v.g[pl.ch] || [0, 0, 1], n = v.pl ? v.pl[i] : 0;
      g.fillStyle = gs[0] ? '#34C759' : COL.plate; g.fillRect(X + 2, Y + T - (n ? 4 : 7), T - 4, n ? 4 : 7);
      g.fillStyle = gs[0] ? '#34C759' : 'rgba(28,28,30,.55)'; g.font = '600 11px -apple-system, "SF Pro Text", sans-serif'; g.textAlign = 'center';
      g.fillText(String(gs[2]), X + T / 2, Y + T - 11);
    });
    // 存档旗
    let fi = 0;
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) if (L.grid[ty][tx] === 'F') {
      const on = v.f && v.f[fi++]; const X = tx * T, Y = ty * T;
      if (X < x0 - T || X > x1 + T) continue;
      g.fillStyle = '#48484A'; g.fillRect(X + 8, Y - T + 4, 3, T * 2 - 4);
      g.fillStyle = on ? '#34C759' : '#C7C7CC'; g.beginPath(); g.moveTo(X + 11, Y - T + 4); g.lineTo(X + 28, Y - T + 11); g.lineTo(X + 11, Y - T + 18); g.fill();
    }
    const meta = metaOf(L);
    if (v.mv && L.movers) v.mv.forEach(([mx, my], i) => {
      const w = L.movers[i].w * T;
      g.fillStyle = '#2C7BE5'; g.fillRect(mx, my, w, C.MOVER_H);
      g.fillStyle = '#6EA8F5'; g.fillRect(mx, my, w, 3);
      g.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 8; k < w - 4; k += 16) g.fillRect(mx + k, my + 6, 6, 3);
    });
    if (v.tr) for (const [i, fy] of v.tr) { for (const k in meta.dynIdx) if (meta.dynIdx[k] === i) { const tx = k % L.w, ty = Math.floor(k / L.w); drawRock(tx * T, ty * T + fy); } }
    meta.wplat.forEach((w, i) => {
      const ws = v.w ? v.w[i] : null; if (!ws || ws[2]) return;
      const cx = (w.x1 + w.x2 + 1) / 2 * T, Y = w.y * T;
      for (let k = 0; k < ws[1]; k++) {
        const px = cx + (k - (ws[1] - 1) / 2) * 10;
        g.beginPath(); g.arc(px, Y - 9, 3, 0, Math.PI * 2);
        if (k < ws[0]) { g.fillStyle = ws[0] >= ws[1] ? '#FF9F0A' : '#3A5A73'; g.fill(); } else { g.strokeStyle = 'rgba(58,90,115,.6)'; g.lineWidth = 1.2; g.stroke(); }
      }
    });
    if (meta.lock && !v.d) {
      const X = meta.lock.x * T, Y = (meta.lock.y - 1) * T;
      g.fillStyle = '#48484A'; g.fillRect(X, Y, T, T * 2); g.fillStyle = '#5A5A5E'; g.fillRect(X + 3, Y + 3, T - 6, T * 2 - 6);
      g.fillStyle = COL.key; g.beginPath(); g.arc(X + T / 2, Y + T - 4, 5, 0, Math.PI * 2); g.fill(); g.fillRect(X + T / 2 - 2, Y + T - 2, 4, 10);
    }
    if (meta.goal) {
      const X = meta.goal.x * T + T / 2, Y = meta.goal.y * T + T;
      g.fillStyle = '#8E8E93'; g.fillRect(X - 2, Y - 54, 4, 54);
      const left = Math.max(0, v.players.length - (v.gp || 0));
      const spin = opts.signSpin ? Math.max(0, opts.signSpin - env.now()) / 600 : 0;
      const sc = spin > 0 ? Math.cos(spin * Math.PI * 4) : 1;
      g.save(); g.translate(X, Y - 70); g.scale(Math.abs(sc) < 0.08 ? 0.08 : sc, 1);
      g.fillStyle = '#fff'; g.fillRect(-20, -18, 40, 36); g.strokeStyle = '#1C1C1E'; g.lineWidth = 2; g.strokeRect(-20, -18, 40, 36);
      g.fillStyle = left ? '#0A84FF' : '#34C759'; g.font = '700 22px -apple-system, "SF Pro Display", sans-serif'; g.textAlign = 'center';
      g.fillText(left ? String(left) : '✓', 0, 8);
      g.restore();
    }
    // 门（旧式终点：没有终点标牌的关卡）
    const D = !meta.goal && (L._door || (L._door = doorOf(L)));
    if (D) {
      g.fillStyle = '#48484A'; g.fillRect(D.x - 3, D.y - 3, T + 6, T * 2 + 3);
      g.fillStyle = v.d ? '#FFF4C2' : COL.door; g.fillRect(D.x, D.y, T, T * 2);
      if (!v.d) { g.fillStyle = COL.key; g.fillRect(D.x + T / 2 - 3, D.y + T - 4, 6, 6); g.fillRect(D.x + T / 2 - 1, D.y + T + 2, 2, 6); }
    }
  }
  function metaOf(L) {
    if (L._meta) return L._meta;
    const dynIdx = {}, wAt = {}, wplat = []; let n = 0, goal = null, lock = null;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const c = L.grid[y][x];
      if (c === 'C' || c === 'H' || c === 'P' || c === 'T' || c === 'X') dynIdx[y * L.w + x] = n++;
      if (c === 'G') goal = { x, y };
      if (c === 'D') lock = { x, y };
      if (c === 'W' && !(x > 0 && L.grid[y][x - 1] === 'W')) { let x2 = x; while (x2 + 1 < L.w && L.grid[y][x2 + 1] === 'W') x2++; for (let k = x; k <= x2; k++) wAt[y * L.w + k] = wplat.length; wplat.push({ x1: x, x2, y }); }
    }
    return (L._meta = { dynIdx, wAt, wplat, goal, lock: goal ? lock : null });
  }
  function platesOf(L) { const r = []; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const c = L.grid[y][x]; if (c >= 'a' && c <= 'z' && L.links[c]) r.push({ x, y, ch: c }); } return r; }
  function doorOf(L) { for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.grid[y][x] === 'D') return { x: x * T, y: (y - 1) * T }; return null; }
  function drawRock(X, Y) {
    const g = ctx; g.fillStyle = '#636366'; g.fillRect(X, Y, T, T - 6); g.fillStyle = '#7C7C80'; g.fillRect(X, Y, T, 4);
    g.fillStyle = COL.spike; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X + i * 11, Y + T - 6); g.lineTo(X + i * 11 + 5, Y + T + 2); g.lineTo(X + i * 11 + 10, Y + T - 6); g.fill(); }
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function drawKey(x, y, t) {
    const g = ctx; const b = Math.sin(t * 4) * 2;
    g.fillStyle = '#B38F00'; g.fillRect(x - 1, y + b - 1, 22, 12);
    g.fillStyle = COL.key;
    g.fillRect(x, y + b, 10, 10); g.fillRect(x + 10, y + b + 3, 10, 4); g.fillRect(x + 15, y + b + 7, 2, 3); g.fillRect(x + 18, y + b + 7, 2, 3);
    g.fillStyle = '#B38F00'; g.fillRect(x + 3, y + b + 3, 4, 4);
  }

  const anim = {}, parts = [];
  function dust(x, y, n, dirY) {
    for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 40 + dirY * 20, life: 0.35 + Math.random() * 0.2, t: 0 });
  }
  function drawParticles(dt) {
    const g = ctx;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.t += dt; if (q.t > q.life) { parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 120 * dt;
      g.fillStyle = `rgba(110,125,145,${(1 - q.t / q.life) * 0.55})`; g.fillRect(q.x - 2, q.y - 2, 4, 4);
    }
  }
  function drawPlayers(v, now) {
    const g = ctx;
    drawParticles(Math.min(0.05, Math.max(0, now / 1000 - (anim._pt || now / 1000)))); anim._pt = now / 1000;
    // 绳子（先画，人物在上）
    const ps = v.players;
    g.strokeStyle = COL.rope; g.lineCap = 'round';
    for (let i = 0; i + 1 < ps.length; i++) {
      const a = ps[i], b = ps[i + 1];
      const ax = a.x + C.PW / 2, ay = a.y + C.PH / 2 + 2, bx = b.x + C.PW / 2, by = b.y + C.PH / 2 + 2;
      const d = Math.hypot(bx - ax, by - ay), sag = Math.min(Math.max(0, C.ROPE_REST - d) * 0.6, 10 + d * 0.25);
      if (d < 10) continue;
      const stretch = Math.max(0, d - C.ROPE_REST) / (C.ROPE - C.ROPE_REST);   // 0 松弛 → 1 拉满
      g.lineWidth = 2.8 - stretch * 1.4;
      g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by); g.stroke();
    }
    const nowS = now / 1000, dt = Math.min(0.05, Math.max(0.001, nowS - (anim._t || nowS))); anim._t = nowS;
    for (const p of ps) {
      let a = anim[p.id];
      if (!a) a = anim[p.id] = { gr: p.gr, y: p.y, vy: 0, sq: 0, sv: 0, air: 0, blinkAt: nowS + 1 + Math.random() * 3 };
      // 由位置变化估算竖直速度（联机快照里没有 vy）
      const vyRaw = (p.y - a.y) / dt; a.vy += (vyRaw - a.vy) * Math.min(1, dt * 20); if (Math.abs(p.y - a.y) > 64) a.vy = 0; a.y = p.y;
      if (!a.gr && p.gr && a.vyPrev > 220) { a.sv -= Math.min(5.5, a.vyPrev / 140); dust(p.x + C.PW / 2, p.y + C.PH, 5, 0); }   // 落地压扁
      if (a.gr && !p.gr && a.vy < -150) { a.sv += a.vy < -700 ? 7 : 4.5; dust(p.x + C.PW / 2, p.y + C.PH, 3, -1); }        // 起跳拉长
      a.air = p.gr ? 0 : a.air + dt;
      a.gr = p.gr; a.vyPrev = a.vy;
      // 弹簧阻尼：让形变回弹几下再停
      const target = p.gr ? 0 : Math.max(-0.08, Math.min(0.14, -a.vy / 4500));
      a.sv += ((target - a.sq) * 260 - a.sv * 16) * dt; a.sq += a.sv * dt; a.sq = Math.max(-0.32, Math.min(0.32, a.sq));
      if (nowS > a.blinkAt + 0.13) a.blinkAt = nowS + 2.2 + Math.random() * 3.5;
      const blink = nowS > a.blinkAt;

      const moving = Math.abs(p.vx) > 20;
      const step = Math.floor(now / 110 + p.id) % 2;
      const hanging = !p.gr && a.air > 0.35 && Math.abs(a.vy) < 90;
      const frame = !p.gr ? (hanging ? 'hang' : 'jump') : moving ? (step ? 'walk' : 'walk2') : 'idle';
      const s = sprite(p.look, frame, blink);
      const bob = p.gr && moving && step ? -2 : 0;
      const sw = s.width * 2, sh = s.height * 2;
      const sx = 1 - a.sq * 0.55, sy = 1 + a.sq;
      const footX = p.x + C.PW / 2, footY = p.y + C.PH + 2 + bob;
      g.save();
      g.translate(footX, footY); g.scale(sx * (p.face < 0 ? -1 : 1), sy);
      g.drawImage(s, -sw / 2 + (p.face < 0 ? -1 : 1) * 0, -sh, sw, sh);
      g.restore();
      const cx = p.x + C.PW / 2;
      if (p.id === opts.myId) { g.fillStyle = '#1C1C1E'; g.beginPath(); g.moveTo(cx - 5, p.y - 22); g.lineTo(cx + 5, p.y - 22); g.lineTo(cx, p.y - 16); g.fill(); }
      else if (p.name && opts.mode === 'online') { g.font = '500 9px -apple-system, "PingFang SC", sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(28,28,30,.45)'; g.fillText(p.name, cx, p.y - 13); }
      if (p.em != null) {
        const text = EMOTES[p.em] || ''; g.font = '600 13px -apple-system, "PingFang SC", sans-serif';
        const w = g.measureText(text).width + 14, by = p.y - 46;
        g.fillStyle = '#fff'; roundRect(g, cx - w / 2, by, w, 22, 8); g.fill();
        g.beginPath(); g.moveTo(cx - 4, by + 22); g.lineTo(cx + 4, by + 22); g.lineTo(cx, by + 27); g.fill();
        g.fillStyle = COL.text; g.textAlign = 'center'; g.fillText(text, cx, by + 15);
      }
    }
  }


    return {
      LOOKS, EMOTES, COL, sprite, avatar, metaOf, opts,
      setContext(c) { ctx = c; },
      drawLevel, drawKey, drawPlayers, drawRock,
    };
  }
  const api = { create, EMOTES };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeRender = api;
})(this);
