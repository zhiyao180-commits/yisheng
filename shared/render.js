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

  // ---------------- 每关的主题配色（多巴胺色；扁平分层，不用渐变和发光） ----------------
  // sky 天空  far/near 远近山  cl 云  gr 土  grd 土的暗部  top 地面顶边  topd 顶边暗部  acc 点缀色（存档旗等）
  const THEMES = [
    { kind: 'hills',  sky: '#8FD8FF', far: '#B8EBC9', near: '#7ED9A0', cl: '#FFFFFF', gr: '#E7965A', grd: '#C8753C', top: '#52D36B', topd: '#2FAE4C', acc: '#FF4F8B' },
    { kind: 'sunset', sky: '#FFC2D6', far: '#FFD6A5', near: '#FF9EBB', cl: '#FFF3E6', gr: '#9B7BFF', grd: '#7A5BE6', top: '#FFD23F', topd: '#EBB400', acc: '#00B8FF' },
    { kind: 'sea',    sky: '#7FDBFF', far: '#A6F0E0', near: '#55D6BE', cl: '#FFFFFF', gr: '#F4B97C', grd: '#D9945A', top: '#FFE27A', topd: '#E8C04E', acc: '#FF5A5F', water: '#2EC4E8', water2: '#7FE3F7' },
    { kind: 'factory',sky: '#FFEB80', far: '#FFD24D', near: '#FFC233', cl: '#FFF8D6', gr: '#5B74FF', grd: '#4259E0', top: '#9FB0FF', topd: '#7C8FF2', acc: '#FF4FA3' },
    { kind: 'crystal',sky: '#C9B8FF', far: '#B09BFF', near: '#957DFF', cl: '#EDE6FF', gr: '#33C4C9', grd: '#22A0A6', top: '#9EF2E8', topd: '#6CD9CF', acc: '#FFC93C', gem: '#7DF9FF' },
    { kind: 'night',  sky: '#3A2373', far: '#5A3393', near: '#7B3FAF', cl: '#4B2E86', gr: '#FF5E92', grd: '#D9426F', top: '#FFD0E1', topd: '#FFA3C3', acc: '#3FF0C0', star: '#FFF6C2' },
  ];
  let TH = THEMES[0];
  function themeOf(lv) { return THEMES[((lv | 0) % THEMES.length + THEMES.length) % THEMES.length]; }
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  // 背景：在屏幕坐标里画（调用前只设缩放、不平移），按相机位置做视差
  function drawBackground(lv, camX, camY, vw, vh, themeIdx) {
    const g = ctx, th = themeIdx != null ? THEMES[themeIdx] : themeOf(lv), t = env.now() / 1000;
    g.fillStyle = th.sky; g.fillRect(0, 0, vw, vh);
    if (th.kind === 'night') {                                   // 星星与月亮
      for (let i = 0; i < 60; i++) {
        const sx = ((hash(i) * 2000 - camX * 0.05) % vw + vw) % vw, sy = hash(i + 99) * vh * 0.6;
        g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * (0.6 + hash(i + 7)) + i));
        g.fillStyle = th.star; g.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
      g.globalAlpha = 1; g.fillStyle = th.star; g.beginPath(); g.arc(vw * 0.78, vh * 0.2, 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = th.sky; g.beginPath(); g.arc(vw * 0.78 + 9, vh * 0.2 - 6, 19, 0, Math.PI * 2); g.fill();
    }
    const base = vh * 0.78 - camY * 0.08;
    // 远山
    g.fillStyle = th.far; g.beginPath(); g.moveTo(0, vh);
    for (let x = 0; x <= vw + 8; x += 8) {
      const wx = x + camX * 0.15;
      const y = base - 70 - 45 * Math.sin(wx / 210) - 25 * Math.sin(wx / 87 + 1.3);
      g.lineTo(x, th.kind === 'factory' ? Math.round(y / 24) * 24 : y);
    }
    g.lineTo(vw, vh); g.closePath(); g.fill();
    // 主题点缀
    if (th.kind === 'factory') {                                 // 远处转动的齿轮
      for (let i = -1; i < 4; i++) {
        const k = Math.floor(camX * 0.25 / 300) + i, cx = k * 300 - camX * 0.25 + 150, cy = base - 150 + hash(k) * 40, r = 26 + hash(k + 3) * 18;
        g.save(); g.translate(cx, cy); g.rotate(t * (k % 2 ? 0.5 : -0.5)); g.fillStyle = th.near;
        for (let j = 0; j < 8; j++) { g.rotate(Math.PI / 4); g.fillRect(-5, -r - 7, 10, 10); }
        g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.fillStyle = th.far; g.beginPath(); g.arc(0, 0, r * 0.35, 0, Math.PI * 2); g.fill(); g.restore();
      }
    }
    if (th.kind === 'crystal') {                                 // 水晶簇
      for (let i = -1; i < 7; i++) {
        const k = Math.floor(camX * 0.3 / 160) + i, cx = k * 160 - camX * 0.3 + hash(k) * 80, h = 40 + hash(k + 1) * 60;
        g.fillStyle = hash(k + 2) > 0.5 ? th.gem : th.cl; g.globalAlpha = 0.7;
        g.beginPath(); g.moveTo(cx - 10, base); g.lineTo(cx, base - h); g.lineTo(cx + 10, base); g.fill();
        g.beginPath(); g.moveTo(cx + 6, base); g.lineTo(cx + 16, base - h * 0.6); g.lineTo(cx + 24, base); g.fill(); g.globalAlpha = 1;
      }
    }
    // 云
    if (th.kind !== 'night' && th.kind !== 'crystal') {
      for (let i = -1; i < 6; i++) {
        const k = Math.floor((camX * 0.3 + t * 6) / 240) + i, cx = k * 240 - (camX * 0.3 + t * 6) + hash(k) * 90, cy = 30 + hash(k + 5) * vh * 0.3;
        g.fillStyle = th.cl;
        g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.arc(cx + 16, cy - 7, 18, 0, Math.PI * 2); g.arc(cx + 34, cy, 13, 0, Math.PI * 2); g.fill();
        g.fillRect(cx, cy, 34, 14);
      }
    }
    // 近处小山 / 灌木
    g.fillStyle = th.near; g.beginPath(); g.moveTo(0, vh);
    for (let x = 0; x <= vw + 8; x += 8) {
      const wx = x + camX * 0.4;
      const y = base + 10 - 30 * Math.max(0, Math.sin(wx / 130)) - 12 * Math.sin(wx / 41 + 2);
      g.lineTo(x, th.kind === 'factory' ? Math.round(y / 16) * 16 : y);
    }
    g.lineTo(vw, vh); g.closePath(); g.fill();
    if (th.kind === 'sea') {                                     // 海面
      const wy = base + 24;
      g.fillStyle = th.water; g.fillRect(0, wy, vw, vh - wy);
      g.fillStyle = th.water2;
      for (let x = 0; x < vw + 24; x += 24) { const wx = x - ((camX * 0.5 + t * 20) % 24); g.fillRect(wx, wy + 6 + Math.round(Math.sin(t * 2 + x) * 1.5), 12, 3); }
    }
  }

  // 本局按人数生成的地图（第 7 关以后的草稿关卡会随人数变化）
  function viewLevel(L, n) {
    const G = RopeSim.gridFor ? RopeSim.gridFor(L, n) : L.grid;
    if (G === L.grid) return L;
    L._viewN = L._viewN || {};
    if (L._viewN[n]) return L._viewN[n];
    const V = Object.create(L); V.grid = G; V.colAt = {};
    (L.collapses || []).forEach((c, i) => { for (let x = c.x1; x <= c.x2; x++) V.colAt[c.y * L.w + x] = i; });
    const nc = (L.collapses || []).length;
    (L.fakegoals || []).forEach((f, i) => { for (let x = f.x1; x <= f.x2; x++) V.colAt[(f.y + 1) * L.w + x] = nc + i; });
    return (L._viewN[n] = V);
  }

  function drawLevel(v, L, x0, y0, x1, y1) {
    L = viewLevel(L, v.players.length);
    const XS = v.x || null;
    const g = ctx; TH = L.theme != null ? THEMES[L.theme] : themeOf(v.lv);
    const isG = (x, y) => { if (x < 0 || x >= L.w || y < 0 || y >= L.h) return false; const c = L.grid[y][x]; return c === '#' || c === 'X' || c === 'Y'; };
    const tx0 = Math.max(0, Math.floor(x0 / T)), tx1 = Math.min(L.w - 1, Math.floor(x1 / T));
    const ty0 = Math.max(0, Math.floor(y0 / T)), ty1 = Math.min(L.h - 1, Math.floor(y1 / T));
    // 身后塌陷：塌掉的列不画，塌陷前沿撒碎块
    const SW = XS && XS.sw ? XS.sw.map((f, i) => f == null ? null : { f, y: L.sweeps[i].y }) .filter(Boolean) : [];
    for (const s of SW) {
      const k = 'sw' + Math.floor(s.f / T);
      if (!fx.c[k]) { fx.c[k] = 1; for (let i = 0; i < 10; i++) parts.push({ x: s.f - Math.random() * T, y: s.y * T + Math.random() * T * 3, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 80, life: 0.9, t: 0, c: '156,118,86', s: 6, gr: 700 }); }
    }
    const UA = L._uAt || (L._uAt = (() => { const m = {}; let i = 0; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.grid[y][x] === 'u') m[y * L.w + x] = (x > 0 && L.grid[y][x - 1] === 'u') ? m[y * L.w + x - 1] : i++; return m; })());
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const c = L.grid[ty][tx], X = tx * T, Y = ty * T;
      if (SW.length && c !== '.' && SW.some(s => (tx + 1) * T <= s.f && ty >= s.y - 2)) continue;
      if (c === 'u') {
        const st = XS && XS.ug ? +XS.ug[UA[ty * L.w + tx]] : 0, k = 'u' + ty * L.w + tx;
        if (st === 2) { if (!fx.c[k]) { fx.c[k] = 1; for (let i = 0; i < 6; i++) parts.push({ x: X + Math.random() * T, y: Y + Math.random() * 10, vx: (Math.random() - 0.5) * 80, vy: -50 - Math.random() * 60, life: 0.7, t: 0, c: '255,140,60', s: 5, gr: 600 }); } continue; }
        fx.c[k] = 0;
        g.fillStyle = '#FFF4E8'; g.fillRect(X + 1, Y + 1, T - 2, T - 2);
        g.strokeStyle = '#FF8A3D'; g.lineWidth = 3; g.strokeRect(X + 2.5, Y + 2.5, T - 5, T - 5);
        if (st === 1) { g.strokeStyle = '#C0581A'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 7, Y + 6); g.lineTo(X + 15, Y + 15); g.lineTo(X + 11, Y + 26); g.moveTo(X + 15, Y + 15); g.lineTo(X + 25, Y + 19); g.stroke(); }
        continue;
      }
      const meta = metaOf(L);
      const ds = meta.dynIdx[ty * L.w + tx] != null && v.dy ? +v.dy[meta.dynIdx[ty * L.w + tx]] : 0;
      if (c === 'X' && ds === 1) {
        g.fillStyle = 'rgba(58,77,99,.12)'; g.fillRect(X, Y, T, T);
        g.strokeStyle = 'rgba(58,77,99,.45)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.strokeRect(X + 1, Y + 1, T - 2, T - 2); g.setLineDash([]);
      } else if (c === 'Y' && XS && XS.co[L.colAt[ty * L.w + tx]] && XS.co[L.colAt[ty * L.w + tx]][0] === 2) {
        // 塌陷：整段地面往下掉
        const fy = XS.co[L.colAt[ty * L.w + tx]][1];
        if (fy < 400) { g.globalAlpha = Math.max(0, 1 - fy / 400); g.fillStyle = TH.gr; g.fillRect(X, Y + fy, T, T); g.fillStyle = TH.top; g.fillRect(X, Y + fy, T, 7); g.globalAlpha = 1; }
      } else if (c === '#' || c === 'X' || c === 'Y') {
        // 马里奥式地面：顶上一条草边（带小草），下面是土，土里有零星石子，露出的侧面颜色更深
        g.fillStyle = TH.gr; g.fillRect(X - 0.5, Y - 0.5, T + 1, T + 1);
        const topOpen = !isG(tx, ty - 1);
        if (!isG(tx - 1, ty)) { g.fillStyle = TH.grd; g.fillRect(X, Y, 3, T); }
        if (!isG(tx + 1, ty)) { g.fillStyle = TH.grd; g.fillRect(X + T - 3, Y, 3, T); }
        if (!isG(tx, ty + 1) && ty + 1 < L.h) { g.fillStyle = TH.grd; g.fillRect(X, Y + T - 3, T, 3); }
        const r = hash(tx * 31 + ty * 17);
        if (!topOpen && r < 0.35) { g.fillStyle = TH.grd; g.fillRect(X + 6 + Math.floor(r * 40), Y + 8 + Math.floor(r * 30) % 14, 4, 4); g.fillRect(X + 20 - Math.floor(r * 20), Y + 20, 3, 3); }
        if (topOpen) {
          g.fillStyle = TH.top; g.fillRect(X - 0.5, Y, T + 1, 7);
          g.fillStyle = TH.topd; g.fillRect(X - 0.5, Y + 7, T + 1, 2);
          for (let k = 0; k < 3; k++) if (hash(tx * 7 + k) > 0.45) g.fillRect(X + 4 + k * 10, Y + 9, 4, 2);   // 草边下的锯齿
          if (r > 0.7) { g.fillStyle = TH.top; g.fillRect(X + 10, Y - 3, 2, 3); g.fillRect(X + 14, Y - 5, 2, 5); g.fillRect(X + 18, Y - 3, 2, 3); }  // 小草
        }
      } else if (c === 'C') {
        const k = ty * L.w + tx;
        if (ds === 2 && fx.c[k] !== 2) for (let i = 0; i < 6; i++) parts.push({ x: X + Math.random() * T, y: Y + Math.random() * 10, vx: (Math.random() - 0.5) * 80, vy: -60 - Math.random() * 60, life: 0.7, t: 0, c: '156,118,86', s: 5, gr: 600 });
        fx.c[k] = ds;
        if (ds !== 2) {
          const sx = ds === 1 ? Math.sin(env.now() / 25 + tx) * 1.5 : 0;
          g.fillStyle = '#9C7656'; g.fillRect(X + sx, Y, T, T);
          g.fillStyle = '#B8916F'; g.fillRect(X + sx, Y, T, 4);
          g.strokeStyle = '#5E4430'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + sx + 8, Y + 6); g.lineTo(X + sx + 15, Y + 16); g.lineTo(X + sx + 11, Y + 27); g.moveTo(X + sx + 15, Y + 16); g.lineTo(X + sx + 24, Y + 20); g.stroke();
        }
      } else if (c === 'H') {
        const k = ty * L.w + tx;
        if (ds === 1) {
          if (!fx.h[k]) { fx.h[k] = env.now(); spark(X + T / 2, Y, TH.acc, 8); }
          const e = (env.now() - fx.h[k]) / 1000, bump = e < 0.25 ? -Math.sin(e / 0.25 * Math.PI) * 7 : 0;
          g.fillStyle = '#C98A00'; g.fillRect(X, Y + bump, T, T);
          g.fillStyle = '#FFC62E'; g.fillRect(X + 2, Y + 2 + bump, T - 4, T - 4);
          g.fillStyle = '#FFE38A'; g.fillRect(X + 2, Y + 2 + bump, T - 4, 3);
          g.fillStyle = '#C98A00'; for (const [a, b] of [[5, 5], [T - 8, 5], [5, T - 8], [T - 8, T - 8]]) g.fillRect(X + a, Y + b + bump, 3, 3);
        } else delete fx.h[k];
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
      } else if (c === 'Z') {
        // 落刺：天花板上的一排尖刺，触发后直接掉下来
        const di = (L.drops || []).findIndex(d => ty === d.y && tx >= d.x1 && tx <= d.x2);
        const st = XS && XS.dr[di] ? XS.dr[di] : [0, 0];
        if (st[0] < 3) {
          const yy = Y + (st[0] === 2 ? st[1] : 0);
          g.fillStyle = '#8E8E93'; g.fillRect(X, yy, T, 6);
          g.fillStyle = COL.spike; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(X + i * 16 + 1, yy + 6); g.lineTo(X + i * 16 + 8, yy + 24); g.lineTo(X + i * 16 + 15, yy + 6); g.fill(); }
        }
      } else if (c === '!') {
        const b = XS && XS.bump && XS.bump[0] === tx && XS.bump[1] === ty && XS.bump[2] < 0.2 ? -Math.sin(XS.bump[2] / 0.2 * Math.PI) * 6 : 0;
        g.fillStyle = '#1C1C1E'; g.fillRect(X, Y + b, T, T); g.fillStyle = '#FFFFFF'; g.fillRect(X + 2, Y + 2 + b, T - 4, T - 4);
        g.fillStyle = XS && XS.oo ? '#9B6BFF' : '#FFC400'; g.fillRect(X + 13, Y + 6 + b, 6, 13); g.fillRect(X + 13, Y + 22 + b, 6, 5);
      } else if (c === '1' || c === '2') {
        const on = XS ? (c === '1' ? XS.oo === 0 : XS.oo === 1) : c === '1';
        const col = c === '1' ? '#FFC400' : '#9B6BFF', dk = c === '1' ? '#D99A00' : '#6E44D9';
        if (on) { g.fillStyle = dk; g.fillRect(X, Y, T, T); g.fillStyle = col; g.fillRect(X + 2, Y + 2, T - 4, T - 4); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(X + 2, Y + 2, T - 4, 4); }
        else { g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([4, 4]); g.strokeRect(X + 2, Y + 2, T - 4, T - 4); g.setLineDash([]); }
      } else if (c === 'l') {
        const on = v.g.l && v.g.l[0];
        g.fillStyle = '#48484A'; g.fillRect(X + 6, Y + T - 6, T - 12, 6);
        g.save(); g.translate(X + T / 2, Y + T - 6); g.rotate(on ? 0.7 : -0.7);
        g.fillStyle = '#8E8E93'; g.fillRect(-2, -20, 4, 20); g.fillStyle = on ? '#34C759' : '#FF3B30'; g.beginPath(); g.arc(0, -21, 5, 0, Math.PI * 2); g.fill(); g.restore();
      } else if (c >= 'A' && c <= 'Z' && L.links[c.toLowerCase()]) {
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
      const lk = L.links[pl.ch] || {}, exact = lk.mode === 'exact', over = exact && gs[1] > gs[2];
      g.fillStyle = over ? '#FF3B30' : gs[0] ? '#34C759' : exact ? '#30B0C7' : COL.plate; g.fillRect(X + 2, Y + T - (n ? 4 : 7), T - 4, n ? 4 : 7);
      if (lk.mode === 'latch') {                         // 踩一下就开：画一个小锁扣
        g.strokeStyle = gs[0] ? '#34C759' : 'rgba(28,28,30,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(X + T / 2, Y + T - 15, 4, Math.PI, 0); g.stroke();
      } else if (exact) {                                // 天平：直接写“现在/要求”
        g.font = '700 11px -apple-system, "PingFang SC", sans-serif'; g.textAlign = 'center';
        g.fillStyle = over ? '#FF3B30' : gs[0] ? '#34C759' : 'rgba(28,28,30,.7)'; g.fillText(gs[1] + '/' + gs[2], X + T / 2, Y + T - 10);
      } else {
        const need = gs[2] || 1;
        for (let k = 0; k < need; k++) {
          g.beginPath(); g.arc(X + T / 2 + (k - (need - 1) / 2) * 8, Y + T - 13, 2.5, 0, Math.PI * 2);
          g.fillStyle = gs[0] ? '#34C759' : 'rgba(28,28,30,.5)'; g.fill();
        }
      }
    });
    // 存档旗
    let fi = 0;
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) if (L.grid[ty][tx] === 'F') {
      const id = fi, on = v.f && v.f[fi++]; const X = tx * T, Y = ty * T;
      // 存档旗：没激活时旗子落在杆底、灰白；有人碰到后升到杆顶、换成主题色，并撒一把彩纸
      if (on && !fx.f[id]) { fx.f[id] = env.now(); if (fx.fReady) confetti(X + 16, Y - 28, 18); }
      if (!on) delete fx.f[id];
      if (X < x0 - T || X > x1 + T) continue;
      // 升旗：0.7 秒从杆底升到杆顶，到顶时轻轻回弹一下
      const e = on ? Math.min(1, (env.now() - fx.f[id]) / 700) : 0;
      const ease = e < 1 ? 1 - Math.pow(1 - e, 3) + Math.sin(e * Math.PI) * 0.06 : 1;
      const top = Y - 46, low = Y + T - 16, fy = low - (low - (top + 2)) * ease;
      g.fillStyle = '#FFFFFF'; g.fillRect(X + 9, top, 3, Y + T - top);
      g.fillStyle = on ? TH.acc : '#FFFFFF'; g.beginPath(); g.arc(X + 10.5, top, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X + 4, Y + T - 4, 13, 4);
      const wave = Math.sin(env.now() / 180 + tx) * (on ? 2 : 0.6);
      g.fillStyle = on ? TH.acc : 'rgba(255,255,255,.75)';
      g.beginPath(); g.moveTo(X + 12, fy); g.quadraticCurveTo(X + 20, fy + 2 + wave, X + 29, fy + 6 + wave); g.lineTo(X + 12, fy + 13); g.closePath(); g.fill();
      if (on) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(X + 18, fy + 6.5, 2, 0, Math.PI * 2); g.fill(); }
    }
    fx.fReady = true;
    const meta = metaOf(L);
    if (v.mv && L.movers) v.mv.forEach(([mx, my], i) => {
      if (!L.movers[i]) return;   // 吊篮、升柱等由 drawExt 画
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
      if (!left && !fx.goal) { fx.goal = 1; confetti(X, Y - 70, 40); } if (left) fx.goal = 0;
      const spin = opts.signSpin ? Math.max(0, opts.signSpin - env.now()) / 600 : 0;
      const sc = spin > 0 ? Math.cos(spin * Math.PI * 4) : 1;
      g.save(); g.translate(X, Y - 70); g.scale(Math.abs(sc) < 0.08 ? 0.08 : sc, 1);
      g.fillStyle = '#fff'; g.fillRect(-20, -18, 40, 36); g.strokeStyle = '#1C1C1E'; g.lineWidth = 2; g.strokeRect(-20, -18, 40, 36);
      g.fillStyle = left ? '#0A84FF' : '#34C759'; g.font = '700 22px -apple-system, "SF Pro Display", sans-serif'; g.textAlign = 'center';
      g.fillText(left ? String(left) : '✓', 0, 8);
      g.restore();
    }
    if (XS) drawExt(v, L, XS, x0, y0, x1, y1);
    // 门（旧式终点：没有终点标牌的关卡）
    const D = !meta.goal && (L._door || (L._door = doorOf(L)));
    if (D) {
      g.fillStyle = '#48484A'; g.fillRect(D.x - 3, D.y - 3, T + 6, T * 2 + 3);
      g.fillStyle = v.d ? '#FFF4C2' : COL.door; g.fillRect(D.x, D.y, T, T * 2);
      if (!v.d) { g.fillStyle = COL.key; g.fillRect(D.x + T / 2 - 3, D.y + T - 4, 6, 6); g.fillRect(D.x + T / 2 - 1, D.y + T + 2, 2, 6); }
    }
  }
  function drawSign(X, Y, left) {
    const g = ctx;
    g.fillStyle = '#8E8E93'; g.fillRect(X - 2, Y - 54, 4, 54);
    g.fillStyle = '#fff'; g.fillRect(X - 20, Y - 88, 40, 36); g.strokeStyle = '#1C1C1E'; g.lineWidth = 2; g.strokeRect(X - 20, Y - 88, 40, 36);
    g.fillStyle = '#0A84FF'; g.font = '700 22px -apple-system, "SF Pro Display", sans-serif'; g.textAlign = 'center'; g.fillText(String(left), X, Y - 62);
  }
  // 第 7 关以后的新机关
  function drawExt(v, L, XS, x0, y0, x1, y1) {
    const g = ctx, n = v.players.length;
    // 第二把以后的锁
    let li = 0, first = true;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.grid[y][x] === 'D') {
      if (first) { first = false; continue; }
      if (!XS.lk[li++]) {
        const X = x * T, Y = (y - 1) * T;
        g.fillStyle = '#48484A'; g.fillRect(X, Y, T, T * 2); g.fillStyle = '#5A5A5E'; g.fillRect(X + 3, Y + 3, T - 6, T * 2 - 6);
        g.fillStyle = COL.key; g.beginPath(); g.arc(X + T / 2, Y + T - 4, 5, 0, Math.PI * 2); g.fill(); g.fillRect(X + T / 2 - 2, Y + T - 2, 4, 10);
      }
    }
    for (const k of XS.ks) if (!k[3]) drawKey(k[0], k[1], env.now() / 1000);
    // 假存档旗：画得和真的一模一样
    for (const f of L.fakeflags || []) {
      const X = f.x * T, Y = f.y * T, top = Y - 46, fy = Y + T - 16;
      g.fillStyle = '#FFFFFF'; g.fillRect(X + 9, top, 3, Y + T - top);
      g.beginPath(); g.arc(X + 10.5, top, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X + 4, Y + T - 4, 13, 4);
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.moveTo(X + 12, fy); g.quadraticCurveTo(X + 20, fy + 2, X + 29, fy + 6); g.lineTo(X + 12, fy + 13); g.closePath(); g.fill();
    }
    // 假终点：和真终点一样，塌的时候一起掉下去
    const nc = (L.collapses || []).length;
    (L.fakegoals || []).forEach((f, i) => {
      const st = XS.co[nc + i] || [0, 0], fy = st[0] === 2 ? st[1] : 0;
      if (fy > 500) return;
      drawSign(f.x * T + T / 2, f.y * T + T + fy, Math.max(1, n - (v.gp || 0)));
    });
    // 移动方块
    for (const [x, y, w, h, crush] of XS.so) {
      if (x > x1 || x + w < x0 || y > y1 || y + h < y0) continue;
      if (crush) {
        g.fillStyle = TH.grd; g.fillRect(x, y, w, h); g.fillStyle = TH.gr; g.fillRect(x + 3, y, w - 6, h - 3);
        g.fillStyle = '#1C1C1E'; for (let k = 6; k < w - 6; k += 16) g.fillRect(x + k, y + h - 6, 8, 3);
      } else {
        g.fillStyle = '#5A6070'; g.fillRect(x, y, w, h); g.fillStyle = '#7C8496'; g.fillRect(x + 2, y + 2, w - 4, h - 4);
        g.fillStyle = '#FFD60A'; for (let k = 0; k < w; k += 12) g.fillRect(x + k, y + h - 5, 6, 3);
      }
    }
    // 箱子
    for (const [x, y] of XS.bx) {
      g.fillStyle = '#8A5A2B'; g.fillRect(x, y, 30, 30); g.fillStyle = '#C8874A'; g.fillRect(x + 2, y + 2, 26, 26);
      g.strokeStyle = '#8A5A2B'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + 27, y + 27); g.moveTo(x + 27, y + 3); g.lineTo(x + 3, y + 27); g.stroke();
    }
    // 升柱
    (XS.pi || []).forEach(([x, y, h], i) => {
      const base = L.pillars[i].y * T + T;
      g.fillStyle = '#5A6070'; g.fillRect(x, y, 3 * T, 10);
      g.strokeStyle = '#7C8496'; g.lineWidth = 3; g.beginPath();
      for (let yy = y + 10, k = 0; yy < base; yy += 8, k++) g.lineTo(x + 1.5 * T + (k % 2 ? 8 : -8), yy);
      g.stroke();
    });
    // 吊篮：红框 + 头上的数字（还差几个人）
    (XS.cg || []).forEach(([x, y, cnt, need, cw, ch]) => {
      const w = cw * T, h = ch * T, top = y - h;
      g.strokeStyle = 'rgba(200,200,210,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w / 2, top - 14); g.lineTo(x + w / 2, Math.min(top - 14, y0 - 10)); g.stroke();
      g.strokeStyle = '#E5392D'; g.lineWidth = 4; g.strokeRect(x + 2, top, w - 4, h);
      g.fillStyle = '#E5392D'; g.fillRect(x, y, w, C.MOVER_H);
      const left = Math.max(0, need - cnt);
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x + w / 2, top - 14, 12, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#E5392D'; g.lineWidth = 3; g.stroke();
      g.fillStyle = left ? '#E5392D' : '#34C759'; g.font = '700 15px -apple-system, "SF Pro Display", sans-serif'; g.textAlign = 'center'; g.fillText(left ? String(left) : '✓', x + w / 2, top - 9);
    });
    // 刺球
    for (const b of L.balls || []) {
      const cx = b.x * T + T / 2, cy = b.y * T + T / 2;
      g.fillStyle = '#6E6E78'; g.beginPath();
      for (let k = 0; k < 16; k++) { const r = k % 2 ? 6 : 12, a = k * Math.PI / 8 + env.now() / 900; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.closePath(); g.fill(); g.fillStyle = '#9A9AA4'; g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
    }
    // 旋转火棍
    for (const f of L.firebars || []) {
      const cx = f.x * T + T / 2, cy = f.y * T + T / 2, a = XS.t * f.speed;
      for (let k = 0; k <= f.len; k++) { const bx = cx + Math.cos(a) * k * T * 0.9, by = cy + Math.sin(a) * k * T * 0.9; g.fillStyle = '#FF7A00'; g.beginPath(); g.arc(bx, by, 7, 0, Math.PI * 2); g.fill(); g.fillStyle = '#FFD60A'; g.beginPath(); g.arc(bx, by, 3.5, 0, Math.PI * 2); g.fill(); }
    }
    // 追刺
    for (const cx of XS.ch || []) {
      if (cx == null) continue;
      g.fillStyle = '#D7263D'; g.fillRect(cx - 400, y0 - 20, 400, y1 - y0 + 40);
      g.fillStyle = '#FF4F5E'; for (let yy = Math.floor(y0 / 16) * 16; yy < y1 + 16; yy += 16) { g.beginPath(); g.moveTo(cx, yy); g.lineTo(cx + 12, yy + 8); g.lineTo(cx, yy + 16); g.fill(); }
    }
    // 熔岩
    if (XS.lv != null) {
      const ly = XS.lv, tt = env.now() / 1000;
      g.fillStyle = '#FF5A1F'; g.beginPath(); g.moveTo(x0 - 10, y1 + 20);
      for (let xx = x0 - 10; xx <= x1 + 10; xx += 8) g.lineTo(xx, ly + Math.sin(xx / 30 + tt * 3) * 3);
      g.lineTo(x1 + 10, y1 + 20); g.closePath(); g.fill();
      g.fillStyle = '#FFB020'; for (let xx = Math.floor(x0 / 40) * 40; xx < x1; xx += 40) g.fillRect(xx + ((tt * 20) % 40), ly + 6, 10, 3);
    }
  }
  function metaOf(L) {
    if (L._meta) return L._meta;
    const dynIdx = {}, wAt = {}, wplat = []; let n = 0, goal = null, lock = null;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const c = L.grid[y][x];
      if (c === 'C' || c === 'H' || c === 'P' || c === 'T' || c === 'X') dynIdx[y * L.w + x] = n++;
      if (c === 'G') goal = { x, y };
      if (c === 'D' && !lock) lock = { x, y };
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
  const fx = { h: {}, c: {}, f: {}, goal: 0, fReady: false };   // 画面特效用的状态（只在客户端）
  function dust(x, y, n, dirY) {
    for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 40 + dirY * 20, life: 0.35 + Math.random() * 0.2, t: 0 });
  }
  const CONF = ['#FF4F8B', '#FFD23F', '#3FD8FF', '#52D36B', '#B57BFF', '#FF8A3D'];
  function confetti(x, y, n) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 200, life: 1 + Math.random() * 0.6, t: 0, hex: CONF[i % CONF.length], s: 5, gr: 420 }); }
  function spark(x, y, hex, n) { for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n; parts.push({ x, y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110 - 40, life: 0.35, t: 0, hex, s: 3, gr: 200 }); } }
  function poof(x, y) { for (let i = 0; i < 14; i++) { const a = Math.PI * 2 * i / 14; parts.push({ x, y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.45, t: 0, hex: '#FFFFFF', s: 5, gr: 0 }); } }
  // 熄灯关：整屏盖一层黑，每个人身边、火棍、存档旗、终点各挖出一圈光（低分辨率蒙版，边缘自然发虚）
  let dk = null;
  function drawDark(v, L, x0, y0, x1, y1) {
    if (!L.dark) return;
    const Q = 4, w = Math.ceil((x1 - x0) / Q) + 2, h = Math.ceil((y1 - y0) / Q) + 2;
    if (!dk) dk = env.createCanvas(w, h);
    if (dk.width !== w || dk.height !== h) { dk.width = w; dk.height = h; }
    const m = dk.getContext('2d'), t = env.now() / 1000;
    m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, w, h);
    m.fillStyle = 'rgba(4,4,14,0.97)'; m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'destination-out';
    const hole = (cx, cy, r) => {
      const X = (cx - x0) / Q, Y = (cy - y0) / Q, Rr = r / Q;
      if (X < -Rr || Y < -Rr || X > w + Rr || Y > h + Rr) return;
      const gr = m.createRadialGradient(X, Y, Rr * 0.45, X, Y, Rr);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = gr; m.beginPath(); m.arc(X, Y, Rr, 0, Math.PI * 2); m.fill();
    };
    const r = (L.dark.r || 3.5) * T;
    for (const p of v.players) hole(p.x + C.PW / 2, p.y + C.PH / 2, r);
    if (!L._lights) {
      L._lights = [];
      L.grid.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'F' || row[x] === 'G') L._lights.push([x * T + T / 2, y * T + T / 2, row[x] === 'G' ? 2.2 : 1.4]); });
      for (const f of L.firebars || []) L._lights.push([f.x * T + T / 2, f.y * T + T / 2, f.len * 0.6 + 1.2, 1]);
    }
    for (const [lx, ly, lr, fl] of L._lights) hole(lx, ly, lr * T * (fl ? 0.93 + 0.07 * Math.sin(t * 9 + lx) : 1));
    const g = ctx, sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true;
    g.drawImage(dk, x0, y0, w * Q, h * Q); g.imageSmoothingEnabled = sm;
  }

  function drawParticles(dt) {
    const g = ctx;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.t += dt; if (q.t > q.life) { parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.gr || 120) * dt;
      const a = (1 - q.t / q.life) * (q.c ? 1 : 0.55), sz = q.s || 4;
      g.fillStyle = q.hex ? q.hex : `rgba(${q.c || '110,125,145'},${a})`;
      if (q.hex) g.globalAlpha = a;
      g.fillRect(q.x - sz / 2, q.y - sz / 2, sz, q.hex ? sz * 0.6 : sz); g.globalAlpha = 1;
    }
  }
  function drawPlayers(v, now) {
    const g = ctx;
    drawParticles(Math.min(0.05, Math.max(0, now / 1000 - (anim._pt || now / 1000)))); anim._pt = now / 1000;
    // 绳子（先画，人物在上）
    const ps = v.players;
    g.strokeStyle = TH.kind === 'night' ? '#FFE3EE' : COL.rope; g.lineCap = 'round';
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
      else if (p.name && opts.mode === 'online') { g.font = '500 9px -apple-system, "PingFang SC", sans-serif'; g.textAlign = 'center'; g.fillStyle = TH.kind === 'night' ? 'rgba(255,255,255,.6)' : 'rgba(28,28,30,.45)'; g.fillText(p.name, cx, p.y - 13); }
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
      drawLevel, drawKey, drawPlayers, drawRock, drawBackground, drawDark, themeOf, poof, confetti,
      resetFx() { fx.h = {}; fx.c = {}; fx.f = {}; fx.goal = 0; fx.fReady = false; parts.length = 0; },
    };
  }
  const api = { create, EMOTES };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeRender = api;
})(this);
