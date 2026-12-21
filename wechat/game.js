// 一绳到底 · 微信小游戏外壳
// 物理（sim.js）、关卡（levels*.js）、画面（render.js）与网页版完全共用，由 tools/build-wechat.js 复制到 shared/。
// 这里只负责微信平台的部分：画布界面、触控、联机（wx.connectSocket）、分享邀请、音效与震动。
'use strict';
const LEVELS = require('./shared/levels.js');
const { Sim, C } = require('./shared/sim.js');
const RopeRender = require('./shared/render.js');

const SERVER = 'wss://yisheng.onrender.com';
const T = C.T;
const EMOTES = RopeRender.EMOTES;

// ---------------- 配色（与微信一致） ----------------
const K = {
  bg: '#EDEDED', card: '#FFFFFF', text: '#191919', sub: 'rgba(0,0,0,0.5)', faint: 'rgba(0,0,0,0.3)',
  sep: 'rgba(0,0,0,0.08)', green: '#07C160', greenDown: '#06AD56', fill: 'rgba(0,0,0,0.05)', red: '#FA5151',
};
const FONT = 'sans-serif';

// ---------------- 画布与尺寸 ----------------
const canvas = wx.createCanvas();
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, SA = { l: 0, r: 0, t: 0, b: 0 };
function measure() {
  const s = wx.getSystemInfoSync();
  W = Math.max(s.windowWidth, s.windowHeight); H = Math.min(s.windowWidth, s.windowHeight);
  DPR = Math.min(2, s.pixelRatio || 1);
  const sa = s.safeArea;
  if (sa && sa.width > sa.height) SA = { l: sa.left, r: Math.max(0, W - sa.right), t: sa.top, b: Math.max(0, H - sa.bottom) };
  // 刘海在哪一侧会随手机方向变，两侧都留出同样的距离，画面更稳
  const side = Math.max(SA.l, SA.r);
  SA.l = SA.r = side;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
measure();
if (wx.onWindowResize) wx.onWindowResize(() => { measure(); state.cam.init = false; });

const now = () => Date.now();
const R = RopeRender.create({ createCanvas: (w, h) => { const c = wx.createCanvas(); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }, now });
const { LOOKS, COL } = R;
R.setContext(ctx);

// ---------------- 存储 ----------------
const store = {
  get(k, d) { try { const v = wx.getStorageSync(k); return v === '' || v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { wx.setStorageSync(k, v); } catch (e) {} },
};

// ---------------- 音效与震动 ----------------
let actx = null;
function unlockAudio() { if (actx || !wx.createWebAudioContext) return; try { actx = wx.createWebAudioContext(); } catch (e) { actx = null; } }
function beep(f, d = 0.08, type = 'square', v = 0.04, slide = 0) {
  if (!actx) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(f + slide, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const buzz = (type) => { try { wx.vibrateShort({ type }); } catch (e) {} };
function onEvents(list) {
  for (const e of list) {
    const mine = e.id === state.myId;
    if (e.e === 'jump' && mine) beep(420, 0.08, 'square', 0.03, 260);
    else if (e.e === 'key') { beep(880, 0.08); setTimeout(() => beep(1320, 0.12), 80); }
    else if (e.e === 'door') { beep(523, 0.1, 'triangle', 0.06); setTimeout(() => beep(784, 0.18, 'triangle', 0.06), 100); }
    else if (e.e === 'dead') { beep(220, 0.3, 'sawtooth', 0.04, -150); buzz('heavy'); }
    else if (e.e === 'flag') beep(660, 0.1, 'triangle', 0.05);
    else if (e.e === 'spring') beep(330, 0.16, 'sine', 0.06, 500);
    else if (e.e === 'sign') { state.signSpin = now() + 600; beep(988, 0.08, 'triangle', 0.05); }
    else if (e.e === 'gateOn') beep(500, 0.06, 'triangle', 0.04);
    else if (e.e === 'clear') { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.15, 'triangle', 0.06), i * 110)); buzz('medium'); }
  }
}

// ---------------- 全局状态 ----------------
const state = {
  screen: 'home',          // home | room | local | game
  mode: null,              // 'online' | 'local'
  name: store.get('ys_name', ''), pass: store.get('ys_pass', ''),
  myId: null, token: null, room: null,
  snaps: [], view: null, lastLv: -1, ping: 0, net: { off: null, jit: 0, lastK: 0 },
  local: null, localCount: 3, ctrl: 0, selLv: 0, localLv: 0,
  input: { l: 0, r: 0, j: 0 }, sentInput: '', inQ: 0,
  cam: { x: 0, y: 0, init: false },
  msg: '', msgOk: false, connecting: false, conn: false,
  menu: false, emotes: false, tut: false,
  toast: null, shake: 0, deadShown: false, signSpin: 0,
};
// 重新进入小游戏时可回到原房间：服务器 10 分钟内保留身份
(() => { const t = store.get('ys_tok', null); if (t && t.v && now() - t.at < 9 * 60000) state.token = t.v; })();
function setMsg(m, ok) { state.msg = m || ''; state.msgOk = !!ok; }
function go(screen) {
  state.screen = screen; state.menu = false; state.emotes = false;
  pointers.clear(); applyTouch();
  if (screen === 'game') { state.cam.init = false; if (!store.get('ys_tut2', '')) state.tut = true; }
  try { wx.setKeepScreenOn({ keepScreenOn: screen === 'game' }); } catch (e) {}
}

// ---------------- 键盘（文字输入） ----------------
let kb = null;
function ask(initial, maxLength, cb, onInput) {
  kb = { cb, onInput, val: initial || '' };
  wx.showKeyboard({ defaultValue: initial || '', maxLength, multiple: false, confirmHold: false, confirmType: 'done', fail() { kb = null; } });
}
function kbDone(v) { if (!kb) return; const k = kb; kb = null; k.cb(v == null ? k.val : v); }
wx.onKeyboardInput((r) => { if (kb) { kb.val = r.value; if (kb.onInput) kb.onInput(r.value); } });
wx.onKeyboardConfirm((r) => { kbDone(r.value); try { wx.hideKeyboard(); } catch (e) {} });
wx.onKeyboardComplete((r) => kbDone(r && r.value));
const myName = () => (state.name.trim() || '玩家').slice(0, 8);
function askName(after) {
  const old = state.name;
  ask(state.name, 8, (v) => { state.name = String(v || '').trim().slice(0, 8); store.set('ys_name', state.name); if (after) after(); },
    (v) => { state.name = String(v || '').slice(0, 8); });
  state.nameOld = old;
}

// ---------------- 联机 ----------------
let sock = null, sockOpen = false, retryT = 0, pendingAfterHello = null;
function connect(after) {
  if (after) pendingAfterHello = after;
  if (sock) { if (sockOpen && pendingAfterHello) { const f = pendingAfterHello; pendingAfterHello = null; f(); } return; }
  state.connecting = true;
  let s;
  try { s = wx.connectSocket({ url: SERVER, fail() { onSockClose(s); } }); } catch (e) { return; }
  sock = s; sockOpen = false;
  s.onOpen(() => { if (sock !== s) return; sockOpen = true; state.connecting = false; state.conn = false; send({ t: 'hello', name: myName(), token: state.token }); });
  s.onMessage((r) => { if (sock !== s) return; let m; try { m = JSON.parse(r.data); } catch (e) { return; } onMsg(m); });
  s.onClose(() => onSockClose(s));
  s.onError(() => onSockClose(s));
}
function onSockClose(s) {
  if (s && sock !== s) return;
  sock = null; sockOpen = false;
  if (state.mode === 'online') { state.conn = true; clearTimeout(retryT); retryT = setTimeout(() => connect(), 1500); }
  else state.connecting = false;
}
function disconnect() { const s = sock; sock = null; sockOpen = false; state.connecting = false; state.conn = false; clearTimeout(retryT); pendingAfterHello = null; if (s) try { s.close({}); } catch (e) {} }
function send(m) { if (sock && sockOpen) try { sock.send({ data: JSON.stringify(m) }); } catch (e) {} }
setInterval(() => { if (state.mode === 'online') send({ t: 'ping', c: now() }); }, 2000);
setInterval(() => { if (state.mode === 'online' && state.screen === 'game') send({ t: 'in', ...state.input, q: state.inQ }); }, 1000);

function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      state.myId = m.id; state.token = m.token; store.set('ys_tok', { v: m.token, at: now() });
      if (pendingAfterHello) { const f = pendingAfterHello; pendingAfterHello = null; f(); }
      break;
    case 'room': {
      if (state.pendingPass) { state.pass = state.pendingPass; store.set('ys_pass', state.pass); state.pendingPass = null; }
      const was = state.room && state.room.started;
      state.room = m; setMsg('');
      if (m.started) { if (!was || state.screen !== 'game') { state.snaps = []; state.lastLv = -1; go('game'); } }
      else if (state.screen !== 'room') go('room');
      break;
    }
    case 'err':
      if (state.pendingPass) { state.pendingPass = null; }
      setMsg(m.m);
      if (!state.room) { state.mode = null; disconnect(); }
      break;
    case 'left': state.room = null; state.mode = null; disconnect(); go('home'); break;
    case 'kicked': state.room = null; state.mode = null; disconnect(); store.set('ys_tok', ''); state.token = null; go('home'); setMsg('你已被房主移出房间'); break;
    case 's': {
      m.rt = now();
      const st = m.k * C.DT * 1000, off = m.rt - st, nc = state.net;
      if (nc.off == null || off < nc.off || m.k < nc.lastK) nc.off = off; else nc.off += (off - nc.off) * 0.002;
      const late = off - nc.off;
      nc.jit = late > nc.jit ? late : nc.jit * 0.997 + late * 0.003;
      nc.lastK = m.k; m.sk = st;
      state.snaps.push(m); if (state.snaps.length > 60) state.snaps.shift();
      break;
    }
    case 'ev': onEvents(m.l); break;
    case 'pong': state.ping = Math.round(now() - m.c); break;
  }
}
function goOnline(action) { state.mode = 'online'; setMsg('正在连接服务器…', true); connect(action); }
function createRoom() {
  const doIt = (pw) => { state.pendingPass = pw; goOnline(() => send({ t: 'create', pw })); };
  if (state.pass) return doIt(state.pass);
  ask('', 32, (v) => { v = String(v || '').trim(); if (!v) return setMsg('创建房间需要房卡密码；没有房卡可以加入好友的房间'); doIt(v); });
}
function joinRoom(code) {
  const doIt = (c) => {
    if (!/^\d{4}$/.test(c)) return setMsg('请输入四位房间号');
    goOnline(() => send({ t: 'join', code: c }));
  };
  if (code) return doIt(code);
  ask('', 4, (v) => doIt(String(v || '').trim()));
}
function leaveRoom() { send({ t: 'leave' }); state.mode = null; state.room = null; store.set('ys_tok', ''); setTimeout(disconnect, 200); go('home'); }

// ---------------- 分享邀请 ----------------
try { wx.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) {}
const shareInfo = () => state.room && state.mode === 'online'
  ? { title: `一起玩一绳到底，房间号 ${state.room.code}`, query: 'room=' + state.room.code }
  : { title: '一绳到底：所有人被一根绳子连在一起', query: '' };
wx.onShareAppMessage(shareInfo);
function invite() { try { wx.shareAppMessage(shareInfo()); } catch (e) {} }
function handleQuery(q) {
  const code = q && q.room && String(q.room);
  if (!code || !/^\d{4}$/.test(code)) return;
  if (state.room && state.room.code === code) return;
  if (state.screen === 'game' && state.mode === 'local') return;
  if (state.name) joinRoom(code); else askName(() => joinRoom(code));
}
wx.onShow((res) => {
  if (state.mode === 'online' && !sock) connect();
  handleQuery(res && res.query);
});
wx.onHide(() => { pointers.clear(); applyTouch(); });

// ---------------- 单机试玩 ----------------
function startLocal(lv) {
  state.mode = 'local';
  const sim = new Sim(LEVELS);
  for (let i = 0; i < state.localCount; i++) sim.addPlayer(i + 1, '角色' + (i + 1), i);
  sim.load(lv);
  state.local = { sim, acc: 0 };
  state.ctrl = 0; state.myId = 1; state.lastLv = -1;
  go('game');
}
function switchTo(i) { state.local.sim.setInput(state.myId, {}); state.ctrl = i; state.myId = i + 1; syncInput(); }

// ---------------- 输入 ----------------
const pointers = new Map();
function applyTouch() {
  let l = 0, r = 0, j = 0;
  for (const p of pointers.values()) {
    if (p.side === 'L') { if (p.dx < -12) l = 1; else if (p.dx > 12) r = 1; }
    else if (p.side === 'R') j = 1;
  }
  state.touchIn = { l, r, j }; syncInput();
}
function syncInput() {
  const t = state.touchIn || {};
  const inp = { l: t.l ? 1 : 0, r: t.r ? 1 : 0, j: t.j ? 1 : 0 };
  state.input = inp;
  const s = '' + inp.l + inp.r + inp.j;
  if (state.mode === 'online' && s !== state.sentInput) { state.sentInput = s; state.inQ++; send({ t: 'in', ...inp, q: state.inQ }); }
  if (state.mode === 'local' && state.local) state.local.sim.setInput(state.myId, inp);
}

// 界面按钮：每一帧重新登记位置，触摸时按位置查找
let buttons = [], press = new Map(), scrollers = {}, drag = null;
function hit(x, y) { for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; }
function inside(b, x, y) { return x >= b.x - 12 && x <= b.x + b.w + 12 && y >= b.y - 12 && y <= b.y + b.h + 12; }
const overlayOpen = () => state.menu || state.tut;
function controlsActive() { return state.screen === 'game' && !overlayOpen() && !(state.view && state.view.ph === 'done'); }

wx.onTouchStart((e) => {
  unlockAudio();
  for (const t of e.changedTouches) {
    const x = t.clientX, y = t.clientY, b = hit(x, y);
    if (b) {
      press.set(t.identifier, { id: b.id, x, y });
      if (b.scroll) drag = { tid: t.identifier, key: b.scroll, x0: x, s0: scrollers[b.scroll].sx, last: x, lt: now(), v: 0, moved: false };
      continue;
    }
    const sc = Object.values(scrollers).find(s => s.live && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
    if (sc) { drag = { tid: t.identifier, key: sc.key, x0: x, s0: sc.sx, last: x, lt: now(), v: 0, moved: false }; continue; }
    if (state.emotes) { state.emotes = false; continue; }
    if (controlsActive()) {
      const left = x < W * 0.45;
      pointers.set(t.identifier, { side: left ? 'L' : 'R', ox: x, oy: y, dx: 0 });
      applyTouch();
    }
  }
});
wx.onTouchMove((e) => {
  for (const t of e.changedTouches) {
    const x = t.clientX;
    if (drag && drag.tid === t.identifier) {
      const s = scrollers[drag.key];
      if (Math.abs(x - drag.x0) > 8) { drag.moved = true; press.delete(t.identifier); }
      if (drag.moved && s) {
        s.sx = Math.max(0, Math.min(s.max, drag.s0 - (x - drag.x0)));
        const tn = now(), dtm = Math.max(1, tn - drag.lt); drag.v = (drag.last - x) / dtm; drag.last = x; drag.lt = tn;
      }
      continue;
    }
    const p = pointers.get(t.identifier);
    if (p && p.side === 'L') {
      let dx = x - p.ox;
      if (Math.abs(dx) > 56) { p.ox = x - Math.sign(dx) * 56; dx = Math.sign(dx) * 56; }   // 摇杆跟随手指
      p.dx = dx; p.y = t.clientY; applyTouch();
    }
  }
});
function touchEnd(e, cancel) {
  for (const t of e.changedTouches) {
    const pr = press.get(t.identifier); press.delete(t.identifier);
    if (drag && drag.tid === t.identifier) { const s = scrollers[drag.key]; if (s && drag.moved) s.vel = drag.v * 16; drag = null; }
    if (pr && !cancel) {
      const b = buttons.find(q => q.id === pr.id);
      if (b && !b.disabled && inside(b, t.clientX, t.clientY)) { try { b.fn(); } catch (err) { console.error(err); } }
    }
    if (pointers.delete(t.identifier)) applyTouch();
  }
}
wx.onTouchEnd((e) => touchEnd(e, false));
wx.onTouchCancel((e) => touchEnd(e, true));

// ---------------- 绘制工具 ----------------
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function font(size, weight = 400) { ctx.font = `${weight} ${size}px ${FONT}`; }
function text(s, x, y, size, color, weight = 400, align = 'left', base = 'middle') {
  font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
}
function fit(s, maxW) {
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}
function wrap(s, maxW, size, weight = 400) {
  font(size, weight); const lines = []; let cur = '';
  for (const ch of s) { if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
  if (cur) lines.push(cur); return lines;
}
const isDown = (id) => { for (const p of press.values()) if (p.id === id) return true; return false; };
// 按钮：kind = primary | secondary | plain | danger
function button(id, x, y, w, h, label, kind, fn, opt = {}) {
  const down = isDown(id), dis = !!opt.disabled;
  ctx.save(); if (dis) ctx.globalAlpha = 0.4;
  if (kind === 'primary') { ctx.fillStyle = down ? K.greenDown : K.green; rr(x, y, w, h, 8); ctx.fill(); }
  else if (kind === 'secondary') { ctx.fillStyle = down ? 'rgba(0,0,0,0.1)' : K.fill; rr(x, y, w, h, 8); ctx.fill(); }
  else if (down) { ctx.fillStyle = K.fill; rr(x, y, w, h, 8); ctx.fill(); }
  const col = kind === 'primary' ? '#FFFFFF' : kind === 'danger' ? K.red : kind === 'plain' ? K.text : K.green;
  text(label, x + w / 2, y + h / 2 + 0.5, opt.size || 17, col, kind === 'plain' && !opt.bold ? 400 : 600, 'center');
  ctx.restore();
  buttons.push({ id, x, y, w, h, fn, disabled: dis, scroll: opt.scroll });
}
function card(x, y, w, h, r = 12) { ctx.fillStyle = K.card; rr(x, y, w, h, r); ctx.fill(); }
const avCache = {};
function avatarAt(look, x, y, size) {
  const key = look + '_' + size;
  let c = avCache[key];
  if (!c) c = avCache[key] = R.avatar(look, Math.round(size * DPR));
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, x, y, size, size); ctx.restore();
}
function label(s, x, y) { text(s, x, y, 13, K.sub, 400, 'left', 'alphabetic'); }

// 关卡选择：横向滑动的两行卡片
function levelGrid(key, x, y, w, h, sel, enabled, onPick) {
  const rows = h >= 104 ? 2 : 1, gap = 8, ch = Math.min(64, (h - gap * (rows - 1)) / rows), cw = 136;
  const cols = Math.ceil(LEVELS.length / rows);
  const s = scrollers[key] || (scrollers[key] = { key, sx: 0, vel: 0 });
  Object.assign(s, { x, y, w, h, live: true, max: Math.max(0, cols * (cw + gap) - gap - w) });
  if (!drag || drag.key !== key) { if (Math.abs(s.vel) > 0.05) { s.sx += s.vel; s.vel *= 0.92; } else s.vel = 0; s.sx = Math.max(0, Math.min(s.max, s.sx)); }
  ctx.save(); ctx.beginPath(); ctx.rect(x - 2, y - 2, w + 4, h + 4); ctx.clip();
  LEVELS.forEach((L, i) => {
    const c = Math.floor(i / rows), r = i % rows;
    const bx = x + c * (cw + gap) - s.sx, by = y + r * (ch + gap);
    if (bx > x + w || bx + cw < x) return;
    const on = i === sel, down = isDown('lv' + key + i);
    ctx.globalAlpha = enabled ? 1 : 0.5;
    ctx.fillStyle = on ? 'rgba(7,193,96,0.08)' : down ? '#F2F2F2' : K.card; rr(bx, by, cw, ch, 10); ctx.fill();
    if (on) { ctx.strokeStyle = K.green; ctx.lineWidth = 1.5; rr(bx + 0.75, by + 0.75, cw - 1.5, ch - 1.5, 9.5); ctx.stroke(); }
    font(15, 600); ctx.fillStyle = on ? K.green : K.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(fit(`${i + 1}  ${L.name}`, cw - 22), bx + 12, by + ch / 2 - 9);
    font(11); ctx.fillStyle = K.sub; ctx.fillText(fit(L.sub, cw - 22), bx + 12, by + ch / 2 + 11);
    ctx.globalAlpha = 1;
    const vx = Math.max(bx, x), vw = Math.min(bx + cw, x + w) - vx;
    if (vw > 0) buttons.push({ id: 'lv' + key + i, x: vx, y: by, w: vw, h: ch, fn: () => onPick(i), disabled: !enabled, scroll: key });
  });
  ctx.restore();
  if (s.max > 0) {                      // 滚动位置指示
    const tw = w * w / (w + s.max), tx = x + (w - tw) * (s.sx / s.max);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; rr(tx, y + h + 6, tw, 3, 1.5); ctx.fill();
  }
}

// ---------------- 首页 ----------------
function drawHome() {
  ctx.fillStyle = K.bg; ctx.fillRect(0, 0, W, H);
  const pl = SA.l + 28, pr = SA.r + 28;
  const cw = Math.min(380, (W - pl - pr) * 0.5), cx = W - pr - cw;
  const u = Math.max(40, Math.min(46, (H - 40) / 7.4));
  const ch = u * 4 + 10 * 3 + 32, cy = Math.max(12, (H - ch) / 2 - 8);
  // 左侧：标题与绳子连着的四个小人
  const lw = cx - pl - 24, mid = H / 2;
  text('一绳到底', pl, mid - 52, 34, K.text, 700, 'left');
  const sub = wrap('所有人被一根绳子连在一起，只有全员到达，才算过关。', Math.min(lw, 300), 15);
  sub.forEach((l, i) => text(l, pl, mid - 14 + i * 22, 15, K.sub));
  const ay = mid + 30 + sub.length * 22, n = 4, gapX = Math.min(64, (lw - 44) / (n - 1)), t = now() / 1000;
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([pl + i * gapX + 22, ay + Math.sin(t * 2 + i * 1.3) * 3 + (i % 2 ? 8 : 0)]);
  ctx.strokeStyle = K.text; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i + 1 < n; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    ctx.beginPath(); ctx.moveTo(x1, y1 + 6); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 18, x2, y2 + 6); ctx.stroke();
  }
  pts.forEach(([x, y], i) => avatarAt(i, x - 22, y - 26, 44));
  text('Designed by Jeremy', pl, H - SA.b - 18, 12, K.faint);

  // 右侧：操作卡片
  card(cx, cy, cw, ch);
  const ix = cx + 16, iw = cw - 32;
  let y = cy + 16;
  const row = (id, title, value, placeholder, fn) => {
    const down = isDown(id);
    if (down) { ctx.fillStyle = 'rgba(0,0,0,0.04)'; rr(cx + 4, y - 4, cw - 8, u + 8, 8); ctx.fill(); }
    text(title, ix, y + u / 2, 17, K.text);
    font(17); const vw = iw - 90 - 16;
    text(value ? fit(value, vw) : placeholder, ix + iw - 16, y + u / 2, 17, value ? K.text : K.faint, 400, 'right');
    ctx.strokeStyle = K.faint; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(ix + iw - 6, y + u / 2 - 5); ctx.lineTo(ix + iw - 1, y + u / 2); ctx.lineTo(ix + iw - 6, y + u / 2 + 5); ctx.stroke();
    buttons.push({ id, x: cx, y: y - 5, w: cw, h: u + 10, fn });
    y += u;
  };
  row('name', '昵称', state.name, '点击输入', () => askName());
  ctx.fillStyle = K.sep; ctx.fillRect(ix, y + 4, iw, 1); y += 10;
  row('pass', '房卡密码', state.pass ? '••••••' : '', '仅创建房间需要', () =>
    ask('', 32, (v) => { v = String(v || '').trim(); state.pass = v; store.set('ys_pass', v); }));
  y += 10;
  const busy = state.mode === 'online';
  button('create', ix, y, iw, u, busy ? '正在连接…' : '创建房间', 'primary', createRoom, { disabled: busy }); y += u + 10;
  const half = (iw - 10) / 2;
  button('join', ix, y, half, u, '加入房间', 'secondary', () => joinRoom(), { disabled: busy });
  button('local', ix + half + 10, y, half, u, '单机试玩', 'secondary', () => { state.localScroll = 0; go('local'); }, { disabled: busy });
  if (state.msg) {
    const lines = wrap(state.msg, cw, 13);
    lines.slice(0, 2).forEach((l, i) => text(l, cx + cw / 2, cy + ch + 18 + i * 18, 13, state.msgOk ? K.sub : K.red, 400, 'center'));
  }
  if (busy) button('cancel', cx + cw / 2 - 40, cy + ch + (state.msg ? 50 : 14), 80, 30, '取消', 'plain', () => { state.mode = null; disconnect(); setMsg(''); }, { size: 14 });
}

// ---------------- 房间 ----------------
function header(title, sub, right) {
  const pl = SA.l + 24, top = Math.max(10, SA.t + 8);
  if (sub) { text(sub, pl, top + 22, 13, K.sub); text(title, pl + 36, top + 22, 28, K.text, 700); }
  else text(title, pl, top + 22, 22, K.text, 700);
  let x = W - SA.r - 24;
  for (const b of right) { x -= b.w; button(b.id, x, top + 4, b.w, 36, b.label, b.kind, b.fn, { size: 15 }); x -= 8; }
  return top + 52;
}
function drawRoom() {
  ctx.fillStyle = K.bg; ctx.fillRect(0, 0, W, H);
  const r = state.room; if (!r) return;
  const host = r.host === state.myId;
  const top = header(r.code, '房间', [
    { id: 'leave', w: 88, label: '离开房间', kind: 'danger', fn: leaveRoom },
    { id: 'invite', w: 96, label: '邀请好友', kind: 'secondary', fn: invite },
  ]);
  const pl = SA.l + 24, pr = SA.r + 24, bottom = H - Math.max(12, SA.b + 8);
  const lw = Math.min(300, (W - pl - pr) * 0.4);
  // 左：队员
  label('队员 · 按加入顺序用绳子相连', pl, top + 4);
  const ly = top + 14, lh = bottom - ly, rh = Math.min(44, (lh - 16) / 6);
  card(pl, ly, lw, Math.max(rh * r.players.length + 16, rh + 16));
  r.players.forEach((p, i) => {
    const y = ly + 8 + i * rh;
    if (i) { ctx.fillStyle = K.sep; ctx.fillRect(pl + 52, y, lw - 64, 1); }
    avatarAt(p.look, pl + 12, y + (rh - 30) / 2, 30);
    font(16); const tag = p.bot ? '人机' : !p.online ? '离线' : p.id === r.host ? '房主' : '';
    const canKick = host && p.id !== state.myId, nmW = lw - 64 - (tag ? 40 : 0) - (canKick ? 52 : 0);
    text(fit(p.name + (p.id === state.myId ? '（我）' : ''), nmW), pl + 52, y + rh / 2, 16, p.online ? K.text : K.faint);
    let tx = pl + lw - 12;
    if (canKick) {
      button('kick' + p.id, tx - 44, y + (rh - 28) / 2, 44, 28, '移出', 'danger', () => {
        wx.showModal({ title: '移出队员', content: `将「${p.name}」移出房间？`, confirmText: '移出', confirmColor: K.red,
          success(res) { if (res.confirm) send({ t: 'kick', id: p.id }); } });
      }, { size: 14 });
      tx -= 52;
    }
    if (tag) text(tag, tx, y + rh / 2, 12, K.sub, 400, 'right');
  });
  // 右：角色、关卡、开始
  const rx = pl + lw + 20, rw = W - pr - rx;
  label('角色', rx, top + 4);
  const me = r.players.find(p => p.id === state.myId), as = Math.min(44, rh + 4);
  LOOKS.forEach((L, i) => {
    const x = rx + i * (as + 10), y = top + 14, taken = r.players.some(p => p.look === i && p.id !== state.myId), on = me && me.look === i;
    ctx.globalAlpha = taken ? 0.35 : 1;
    card(x, y, as, as, 10);
    if (on) { ctx.strokeStyle = K.green; ctx.lineWidth = 2; rr(x + 1, y + 1, as - 2, as - 2, 9); ctx.stroke(); }
    avatarAt(i, x + 4, y + 4, as - 8); ctx.globalAlpha = 1;
    buttons.push({ id: 'look' + i, x, y, w: as, h: as, fn: () => send({ t: 'look', i }), disabled: taken });
  });
  const gy = top + 14 + as + 34;
  label(host ? '关卡' : '关卡 · 由房主选择', rx, gy - 10);
  const gh = bottom - 44 - 22 - gy;
  levelGrid('room', rx, gy, rw, gh, state.selLv, host, (i) => { state.selLv = i; });
  if (host) button('start', rx, bottom - 44, rw, 44, `开始第 ${state.selLv + 1} 关`, 'primary', () => send({ t: 'start', lv: state.selLv }));
  else text('等待房主开始游戏', rx + rw / 2, bottom - 22, 15, K.sub, 400, 'center');
  if (state.conn) text('正在重新连接…', rx + rw / 2, gy - 10, 13, K.red, 400, 'center');
}

// ---------------- 单机试玩设置 ----------------
function drawLocal() {
  ctx.fillStyle = K.bg; ctx.fillRect(0, 0, W, H);
  const top = header('单机试玩', null, [{ id: 'back', w: 64, label: '返回', kind: 'secondary', fn: () => go('home') }]);
  const pl = SA.l + 24, pr = SA.r + 24, bottom = H - Math.max(12, SA.b + 8), w = W - pl - pr;
  text('一台手机操作多个角色，点击画面顶部的头像切换当前角色。', pl, top + 2, 13, K.sub);
  label('角色数量', pl, top + 32);
  const sw = Math.min(w, 360), seg = sw / 5, sy = top + 42;
  ctx.fillStyle = 'rgba(0,0,0,0.06)'; rr(pl, sy, sw, 36, 9); ctx.fill();
  for (let n = 1; n <= 5; n++) {
    const x = pl + (n - 1) * seg, on = n === state.localCount;
    if (on) { ctx.fillStyle = K.card; rr(x + 2, sy + 2, seg - 4, 32, 7); ctx.fill(); }
    text(n + ' 人', x + seg / 2, sy + 18, 15, K.text, on ? 600 : 400, 'center');
    buttons.push({ id: 'cnt' + n, x, y: sy, w: seg, h: 36, fn: () => { state.localCount = n; } });
  }
  for (let i = 0; i < state.localCount; i++) avatarAt(i, pl + sw + 16 + i * 30, sy + 3, 30);
  const gy = sy + 36 + 30;
  label('关卡', pl, gy - 10);
  levelGrid('local', pl, gy, w, bottom - 44 - 22 - gy, state.localLv, true, (i) => { state.localLv = i; });
  button('lstart', pl, bottom - 44, w, 44, `开始第 ${state.localLv + 1} 关`, 'primary', () => startLocal(state.localLv));
}

// ---------------- 游戏：视图状态 ----------------
function membersById() { const m = {}; if (state.room) for (const p of state.room.players) m[p.id] = p; return m; }
function viewFromSim(sim) {
  const g = {}; for (const ch in sim.gates) g[ch] = [sim.gates[ch].pressed ? 1 : 0, sim.gates[ch].count, sim.gates[ch].req];
  return {
    lv: sim.levelIdx, ph: sim.phase, pt: sim.phaseT, tm: sim.time, dn: sim.deaths,
    players: sim.players.map(p => ({ id: p.id, x: p.x, y: p.y, face: p.face, gr: p.grounded, vx: p.vx, em: p.emote, look: p.look, name: p.name })),
    key: sim.key ? [sim.key.x, sim.key.y, sim.key.carrier] : null, g, d: sim.doorOpen, f: sim.flags.map(f => f.on), pl: sim.plates.map(p => p.n),
    dy: sim.dynStr(), tr: sim.dyn.map((d, i) => d.c === 'T' && d.s === 2 ? [i, d.fy] : null).filter(Boolean),
    w: sim.wplat.map(w => [w.n, Math.min(w.lim, sim.players.length), w.down ? 1 : 0]), gp: sim.goal ? sim.goal.passed.size : 0, mv: sim.movers.map(m => [m.x, m.y]),
    x: sim.ext ? sim.extView() : null,
  };
}
// 客户端预测：与网页版相同。自己的角色先动，拿到服务器快照后重放服务器尚未收到的按键
const pred = { sim: null, key: '', lv: -1, hist: [], acc: 0, k: -1, off: { x: 0, y: 0 }, me: null };
function predSync(L) {
  const ids = L.p.map(p => p[0]).join(',');
  if (!pred.sim || pred.key !== ids || pred.lv !== L.lv) {
    const sim = new Sim(LEVELS); sim.predict = true;
    for (const p of L.p) sim.addPlayer(p[0], '', 0);
    sim.load(L.lv); sim.events = [];
    pred.sim = sim; pred.key = ids; pred.lv = L.lv; pred.k = -1;
  }
  const sim = pred.sim, byId = {};
  for (const p of sim.players) byId[p.id] = p;
  for (const a of L.p) {
    const p = byId[a[0]]; if (!p) continue;
    p.x = a[1]; p.y = a[2]; p.face = a[3]; p.grounded = !!a[4]; p.vx = a[5]; p.vy = a[7] || 0;
    p.stand = null; p.onMover = null; p.jbuf = 0; p.coyote = p.grounded ? C.COYOTE : 0;
    if (a[0] !== state.myId) { const d = Math.abs(p.vx) > 20 ? Math.sign(p.vx) : 0; sim.setInput(p.id, { l: d < 0, r: d > 0 }); }
  }
  sim.time = L.st != null ? L.st : L.tm; sim.phase = 'play';
  for (const ch in L.g) if (sim.gates[ch]) { sim.gates[ch].pressed = !!L.g[ch][0]; sim.gates[ch].timer = (sim.L.links[ch] && sim.L.links[ch].hold) || 0; }
  sim.doorOpen = !!L.d;
  if (L.dy) for (let i = 0; i < sim.dyn.length && i < L.dy.length; i++) sim.dyn[i].s = +L.dy[i];
  if (L.tr) for (const [i, fy] of L.tr) if (sim.dyn[i]) sim.dyn[i].fy = fy;
  if (L.w) L.w.forEach((w, i) => { if (sim.wplat[i]) sim.wplat[i].down = !!w[2]; });
  if (sim.key && L.key) { sim.key.x = L.key[0]; sim.key.y = L.key[1]; sim.key.carrier = L.key[2]; }
  let n = pred.lagN != null ? pred.lagN : Math.round(state.ping / 1000 / C.DT);
  const ack = L.a && L.a[state.myId];
  if (ack) {
    const i0 = pred.hist.findIndex(h => h.q === ack[0]);
    if (i0 >= 0 && (i0 > 0 || pred.hist.length < 240)) { n = Math.max(0, pred.hist.length - i0 - (L.k - ack[1])); pred.lagN = n; }
  }
  n = Math.max(0, Math.min(60, n));
  const h = pred.hist.slice(-n), me = byId[state.myId];
  if (me) me.jprev = h.length ? h[0].j : state.input.j ? 1 : 0;
  for (const inp of h) { sim.setInput(state.myId, inp); sim.step(); }
  sim.events = [];
}
function predStep(dt) {
  const S = state.snaps; if (!S.length) return;
  const L = S[S.length - 1];
  if (L.ph !== 'play' || L.x) { pred.me = null; return; }
  const prev = pred.me;
  if (L.k !== pred.k) { pred.k = L.k; predSync(L); }
  pred.acc += dt;
  while (pred.acc >= C.DT) {
    pred.acc -= C.DT;
    const inp = { l: state.input.l, r: state.input.r, j: state.input.j };
    pred.hist.push({ ...inp, q: state.inQ }); if (pred.hist.length > 240) pred.hist.shift();
    pred.sim.setInput(state.myId, inp); pred.sim.step(); pred.sim.events = [];
  }
  const me = pred.sim.players.find(p => p.id === state.myId);
  if (!me) { pred.me = null; return; }
  if (prev && pred.lastShown) {
    const jx = pred.lastShown.x - (me.x + pred.off.x), jy = pred.lastShown.y - (me.y + pred.off.y);
    if (Math.hypot(jx, jy) < 64) { pred.off.x += jx; pred.off.y += jy; } else { pred.off.x = 0; pred.off.y = 0; }
  }
  const kd = Math.exp(-dt * 10); pred.off.x *= kd; pred.off.y *= kd;
  pred.me = { x: me.x + pred.off.x, y: me.y + pred.off.y, face: me.face, gr: me.grounded, vx: me.vx };
}
function interpDelay() { return Math.max(70, Math.min(400, 45 + state.net.jit * 1.3)); }
function viewFromSnaps() {
  const S = state.snaps; if (!S.length) return null;
  const nc = state.net;
  const t = nc.off == null ? Infinity : now() - nc.off - interpDelay();
  let a = S[S.length - 1], b = a;
  for (let i = S.length - 1; i > 0; i--) if (S[i - 1].sk <= t) { a = S[i - 1]; b = S[i]; break; }
  const k = b === a ? 1 : Math.max(0, Math.min(1, (t - a.sk) / (b.sk - a.sk)));
  const L = S[S.length - 1], mem = membersById();
  const pa = {}; for (const p of a.p) pa[p[0]] = p;
  const players = b.p.map(p => {
    const q = (a.lv === b.lv && pa[p[0]]) || p, info = mem[p[0]] || {};
    return { id: p[0], x: q[1] + (p[1] - q[1]) * k, y: q[2] + (p[2] - q[2]) * k, face: p[3], gr: p[4], vx: p[5], em: p[6] < 0 ? null : p[6], look: info.look || 0, name: info.name || '' };
  });
  let key = b.key;
  if (a.key && b.key) key = [a.key[0] + (b.key[0] - a.key[0]) * k, a.key[1] + (b.key[1] - a.key[1]) * k, b.key[2]];
  if (pred.me) {
    const i = players.findIndex(p => p.id === state.myId);
    if (i >= 0) { Object.assign(players[i], pred.me); pred.lastShown = { x: pred.me.x, y: pred.me.y }; if (key && key[2] === state.myId) key = [pred.me.x + 1, pred.me.y - 18, key[2]]; }
  } else pred.lastShown = null;
  return { lv: L.lv, ph: L.ph, pt: L.pt, tm: L.tm, dn: L.dn, players, key, g: L.g, d: L.d, f: L.f, pl: L.pl, dy: L.dy, tr: L.tr, w: L.w, gp: L.gp, x: L.x || null,
    mv: (a.mv && b.mv && a.lv === b.lv) ? b.mv.map((m, i) => [a.mv[i][0] + (m[0] - a.mv[i][0]) * k, a.mv[i][1] + (m[1] - a.mv[i][1]) * k]) : L.mv };
}

// ---------------- 游戏：画面与界面 ----------------
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const isHost = () => state.mode === 'local' || (state.room && state.room.host === state.myId);
function sendEmote(i) { if (state.mode === 'online') send({ t: 'emote', i }); else if (state.local) state.local.sim.emote(state.myId, i); }
function respawn() { if (state.mode === 'local' && state.local) state.local.sim.requestRespawn(); else send({ t: 'reset' }); }
function restartLevel() { if (state.mode === 'local') startLocal(state.local.sim.levelIdx); else send({ t: 'start', lv: state.view ? state.view.lv : 0 }); }
function toLobby() {
  if (state.mode === 'local') { state.mode = null; state.local = null; go('local'); }
  else send({ t: 'lobby' });
}
function quit() {
  if (state.mode === 'online') { leaveRoom(); return; }
  state.mode = null; state.local = null; go('home');
}

let lastT = now();
function drawGame(t, dt) {
  let v = null;
  if (state.mode === 'local' && state.local) {
    const L = state.local; L.acc += dt;
    const paused = overlayOpen();
    while (!paused && L.acc >= C.DT) { L.sim.step(); L.acc -= C.DT; }
    if (paused) L.acc = 0;
    if (L.sim.events.length) { onEvents(L.sim.events); L.sim.events = []; }
    v = viewFromSim(L.sim);
  } else if (state.mode === 'online') { predStep(dt); v = viewFromSnaps(); }
  if (!v) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    text(state.conn ? '正在重新连接…' : '正在载入…', W / 2, H / 2, 15, K.sub, 400, 'center');
    gameHud(null); return;
  }
  state.view = v;
  const L = LEVELS[v.lv];
  if (v.lv !== state.lastLv) { state.lastLv = v.lv; state.cam.init = false; R.resetFx(); state.toast = { a: `第 ${v.lv + 1} 关`, b: L.name, until: t + 1800 }; }
  if (v.ph === 'dead' && !state.deadShown) { state.deadShown = true; state.shake = t + 280; for (const p of v.players) R.poof(p.x + C.PW / 2, p.y + C.PH / 2); }
  if (v.ph !== 'dead') state.deadShown = false;

  let zoom = H / (9 * T); if (W / zoom < 16 * T) zoom = W / (16 * T);
  const ps = v.players;
  if (ps.length) {
    const me = ps.find(p => p.id === state.myId) || ps[0];
    let ax = 0, ay = 0; for (const p of ps) { ax += p.x; ay += p.y; } ax /= ps.length; ay /= ps.length;
    const vw = W / zoom, vh = H / zoom;
    let tx = me.x * 0.6 + ax * 0.4 + C.PW / 2 - vw / 2, ty = me.y * 0.6 + ay * 0.4 - vh * 0.55;
    tx = Math.max(0, Math.min(L.w * T - vw, tx)); ty = Math.max(Math.min(0, L.h * T - vh), Math.min(L.h * T - vh, ty));
    if (L.w * T < vw) tx = (L.w * T - vw) / 2;
    const cam = state.cam;
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.init = true; }
    const kk = 1 - Math.pow(0.0015, dt);
    cam.x += (tx - cam.x) * kk; cam.y += (ty - cam.y) * kk;
    const s = zoom * DPR;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    R.drawBackground(v.lv, cam.x, cam.y, vw, vh, L.theme);
    const sh = state.shake && t < state.shake ? (state.shake - t) / 280 * 4 : 0;
    const shx = sh ? (Math.random() - 0.5) * 2 * sh : 0, shy = sh ? (Math.random() - 0.5) * 2 * sh : 0;
    ctx.setTransform(s, 0, 0, s, -Math.round((cam.x + shx) * s), -Math.round((cam.y + shy) * s));
    ctx.imageSmoothingEnabled = false;
    R.opts.myId = state.myId; R.opts.mode = state.mode; R.opts.signSpin = state.signSpin || 0;
    R.drawLevel(v, L, cam.x, cam.y, cam.x + vw, cam.y + vh);
    if (v.key && v.key[0] > -500) R.drawKey(v.key[0], v.key[1], t / 1000);
    R.drawPlayers(v, t);
    R.drawDark(v, L, cam.x, cam.y, cam.x + vw, cam.y + vh);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (v.ph === 'dead') { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, W, H); }
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  gameHud(v, t);
}

function iconBtn(id, x, y, draw, fn) {
  const s = 38, down = isDown(id);
  ctx.fillStyle = down ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.92)'; rr(x, y, s, s, 10); ctx.fill();
  ctx.strokeStyle = K.text; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  draw(x + s / 2, y + s / 2);
  buttons.push({ id, x: x - 4, y: y - 4, w: s + 8, h: s + 8, fn });
}
function gameHud(v, t) {
  const pl = SA.l + 14, pr = SA.r + 14, top = Math.max(10, SA.t + 8), bottom = H - Math.max(10, SA.b + 6);
  // 左上：关卡与用时
  if (v) {
    const L = LEVELS[v.lv];
    font(14, 600); const nameW = ctx.measureText(L.name).width; font(14, 500); const tmW = ctx.measureText(fmtT(v.tm)).width;
    const no = String(v.lv + 1); font(14, 600); const noW = ctx.measureText(no).width;
    const w = 12 + noW + 8 + nameW + 17 + tmW + 12;
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(pl, top, w, 32, 10); ctx.fill();
    let x = pl + 12;
    text(no, x, top + 16.5, 14, K.sub, 600); x += noW + 8;
    text(L.name, x, top + 16.5, 14, K.text, 600); x += nameW + 8;
    ctx.fillStyle = K.sep; ctx.fillRect(x, top + 10, 1, 12); x += 9;
    text(fmtT(v.tm), x, top + 16.5, 14, K.sub, 500);
    if (state.mode === 'online' && state.ping > 150) {
      const s = state.ping + ' ms'; font(12, 500); const pw = ctx.measureText(s).width + 20;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(pl + w + 8, top + 4, pw, 24, 8); ctx.fill();
      text(s, pl + w + 18, top + 16.5, 12, K.sub, 500);
    }
  }
  // 右上：喊话、菜单
  const bx = W - pr - 38;
  iconBtn('menu', bx, top - 3, (cx, cy) => { ctx.beginPath(); ctx.moveTo(cx - 7, cy - 4); ctx.lineTo(cx + 7, cy - 4); ctx.moveTo(cx - 7, cy + 4); ctx.lineTo(cx + 7, cy + 4); ctx.stroke(); },
    () => { state.menu = true; state.emotes = false; pointers.clear(); applyTouch(); });
  iconBtn('emote', bx - 46, top - 3, (cx, cy) => {
    ctx.beginPath(); ctx.arc(cx, cy - 1, 7.5, Math.PI * 0.7, Math.PI * 2.45); ctx.lineTo(cx - 7, cy + 7); ctx.closePath(); ctx.stroke();
  }, () => { state.emotes = !state.emotes; });
  // 顶部中间：单机切换角色
  if (state.mode === 'local' && state.localCount > 1) {
    const s = 34, n = state.localCount, w = n * (s + 6) + 6, x0 = (W - w) / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(x0, top - 3, w, s + 6, 12); ctx.fill();
    for (let i = 0; i < n; i++) {
      const x = x0 + 6 + i * (s + 6), y = top;
      if (i === state.ctrl) { ctx.fillStyle = 'rgba(7,193,96,0.15)'; rr(x, y, s, s, 8); ctx.fill(); ctx.strokeStyle = K.green; ctx.lineWidth = 1.5; rr(x + 0.75, y + 0.75, s - 1.5, s - 1.5, 7.5); ctx.stroke(); }
      avatarAt(i, x + 2, y + 2, s - 4);
      buttons.push({ id: 'sw' + i, x, y: y - 4, w: s, h: s + 8, fn: () => switchTo(i) });
    }
  }
  // 喊话面板
  if (state.emotes) {
    const cw = 92, chh = 36, cols = 2, x0 = W - pr - cols * (cw + 6) + 6, y0 = top + 44;
    EMOTES.forEach((e, i) => {
      const x = x0 + (i % cols) * (cw + 6), y = y0 + Math.floor(i / cols) * (chh + 6), id = 'em' + i;
      ctx.fillStyle = isDown(id) ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.95)'; rr(x, y, cw, chh, 10); ctx.fill();
      text(e, x + cw / 2, y + chh / 2 + 0.5, 14, K.text, 500, 'center');
      buttons.push({ id, x, y, w: cw, h: chh, fn: () => { sendEmote(i); state.emotes = false; } });
    });
  }
  // 操作：摇杆与跳跃键
  if (!overlayOpen()) {
    for (const p of pointers.values()) if (p.side === 'L') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.ox, p.oy, 56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(p.ox + p.dx * 0.7, p.oy, 22, 0, Math.PI * 2); ctx.fill();
    }
    const jr = 42, jx = W - pr - 26 - jr, jy = bottom - 20 - jr, on = state.input.j;
    ctx.fillStyle = on ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.3)'; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(jx, jy, jr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(25,25,25,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(jx - 9, jy + 4); ctx.lineTo(jx, jy - 5); ctx.lineTo(jx + 9, jy + 4); ctx.stroke();
  }
  // 关卡名提示
  if (state.toast && t < state.toast.until) {
    const a = Math.min(1, (state.toast.until - t) / 300);
    ctx.save(); ctx.globalAlpha = a;
    text(state.toast.a, W / 2, H * 0.22, 13, K.sub, 500, 'center');
    text(state.toast.b, W / 2, H * 0.22 + 28, 28, K.text, 700, 'center');
    ctx.restore();
  }
  // 通关卡片
  if (v && (v.ph === 'clear' || v.ph === 'done')) {
    const w = 260, done = v.ph === 'done', h = done ? 170 : 140, x = (W - w) / 2, y = (H - h) / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.97)'; rr(x, y, w, h, 16); ctx.fill();
    if (!done) {
      text(LEVELS[v.lv].name, W / 2, y + 32, 17, K.sub, 600, 'center');
      text(fmtT(v.tm), W / 2, y + 74, 34, K.text, 700, 'center');
      text(`重来 ${v.dn} 次`, W / 2, y + 112, 15, K.sub, 400, 'center');
    } else {
      text('全部通关', W / 2, y + 34, 17, K.sub, 600, 'center');
      text(`${LEVELS.length} 关全部完成`, W / 2, y + 70, 20, K.text, 600, 'center');
      if (isHost()) button('done', x + 24, y + h - 64, w - 48, 44, state.mode === 'local' ? '选择关卡' : '返回房间', 'primary', toLobby);
      else text('等待房主操作', W / 2, y + h - 42, 15, K.sub, 400, 'center');
    }
  }
  if (state.conn) {
    const s = '正在重新连接…'; font(13, 500); const w = ctx.measureText(s).width + 28;
    ctx.fillStyle = 'rgba(25,25,25,0.8)'; rr((W - w) / 2, bottom - 34, w, 30, 15); ctx.fill();
    text(s, W / 2, bottom - 19, 13, '#FFFFFF', 500, 'center');
  }
  if (state.menu) drawMenu();
  if (state.tut) drawTutorial();
}
function drawMenu() {
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 0, W, H);
  buttons.length = 0;     // 菜单打开时，底下的按钮都不响应
  const host = isHost(), items = [
    ['mReset', '全员回到存档点', () => { state.menu = false; respawn(); }],
    ['mHelp', '操作说明', () => { state.menu = false; state.tut = true; }],
  ];
  if (host) items.push(['mRestart', '重新开始本关', () => { state.menu = false; restartLevel(); }], ['mLobby', state.mode === 'local' ? '选择关卡' : '返回房间', () => { state.menu = false; toLobby(); }]);
  const w = Math.min(440, W - 48), bh = 44, gap = 10, rows = Math.ceil(items.length / 2);
  const h = 20 + bh + gap + rows * (bh + gap) + bh + 16, x = (W - w) / 2, y = (H - h) / 2;
  card(x, y, w, h, 16);
  let yy = y + 20; const ix = x + 20, iw = w - 40, half = (iw - gap) / 2;
  button('mResume', ix, yy, iw, bh, '继续游戏', 'primary', () => { state.menu = false; }); yy += bh + gap;
  items.forEach((it, i) => button(it[0], ix + (i % 2) * (half + gap), yy + Math.floor(i / 2) * (bh + gap), items.length % 2 && i === items.length - 1 ? iw : half, bh, it[1], 'secondary', it[2]));
  yy += rows * (bh + gap);
  button('mQuit', ix, yy, iw, bh, state.mode === 'online' ? '退出房间' : '退出', 'danger', () => { state.menu = false; quit(); });
}
function drawTutorial() {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
  buttons.length = 0;
  const zone = (x, w, a, b) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; if (ctx.setLineDash) ctx.setLineDash([6, 6]);
    rr(x + 12, 12, w - 24, H - 24, 16); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
    text(a, x + w / 2, H - 70, 17, '#FFFFFF', 600, 'center'); text(b, x + w / 2, H - 46, 13, 'rgba(255,255,255,0.75)', 400, 'center');
  };
  zone(0, W * 0.45, '左右拖动', '移动'); zone(W * 0.45, W * 0.55, '轻点', '跳跃');
  const w = Math.min(340, W - 80), lines = wrap('踩在队友头上能跳得更高；先上去的人往前走，就能把队友拉上来。', w - 48, 15);
  const h = 56 + lines.length * 22 + 20 + 44 + 20, x = (W - w) / 2, y = (H - h) / 2 - 20;
  card(x, y, w, h, 16);
  text('一起到终点', W / 2, y + 32, 17, K.text, 600, 'center');
  lines.forEach((l, i) => text(l, W / 2, y + 62 + i * 22, 15, K.sub, 400, 'center'));
  button('tutOk', x + 24, y + h - 64, w - 48, 44, '开始', 'primary', () => { state.tut = false; store.set('ys_tut2', '1'); });
}

// ---------------- 主循环 ----------------
function loop() {
  requestAnimationFrame(loop);
  const t = now(), dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)); lastT = t;
  buttons = [];
  for (const k in scrollers) scrollers[k].live = false;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
  try {
    if (state.screen === 'home') drawHome();
    else if (state.screen === 'room') drawRoom();
    else if (state.screen === 'local') drawLocal();
    else if (state.screen === 'game') drawGame(t, dt);
  } catch (e) { console.error(e); }
}
requestAnimationFrame(loop);

// 从好友分享的卡片进入：自动加入对应房间；重新进入时回到原房间
(() => {
  let q = null; try { q = wx.getLaunchOptionsSync().query; } catch (e) {}
  if (q && q.room) handleQuery(q);
  else if (state.token) {
    state.mode = 'online';
    connect(() => setTimeout(() => { if (!state.room && state.screen === 'home' && !state.pendingPass && state.mode === 'online' && state.msg === '') { state.mode = null; disconnect(); } }, 2500));
  }
})();

module.exports = { state, _test: { buttons: () => buttons, startLocal, go, onMsg } };
