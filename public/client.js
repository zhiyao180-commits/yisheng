// 一绳到底 · 客户端（渲染、触控、联机、单机试玩、教学）
(function () {
  'use strict';
  const { Sim, C } = window.RopeSim;
  const LEVELS = window.LEVELS;
  const T = C.T;
  const STANDALONE = !!window.STANDALONE;   // 打包的单机页面：无服务器
  const $ = (id) => document.getElementById(id);
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!isTouch) document.body.classList.add('no-touch');

  const R = window.RopeRender.create({ createCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, now: () => performance.now() });
  const { LOOKS, sprite, avatar, COL, metaOf } = R;

  // ---------------- 音效（极简） ----------------
  let actx = null;
  function beep(f, d = 0.08, type = 'square', v = 0.04, slide = 0) {
    if (!actx) return;
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(f + slide, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  }
  function unlockAudio() { if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} if (actx && actx.state === 'suspended') actx.resume(); }
  addEventListener('pointerdown', unlockAudio, { capture: true });
  const buzz = (ms) => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
  function onEvents(list) {
    for (const e of list) {
      const mine = e.id === state.myId;
      if (e.e === 'jump' && mine) { beep(420, 0.08, 'square', 0.03, 260); buzz(6); }
      else if (e.e === 'key') { beep(880, 0.08); setTimeout(() => beep(1320, 0.12), 80); }
      else if (e.e === 'door') { beep(523, 0.1, 'triangle', 0.06); setTimeout(() => beep(784, 0.18, 'triangle', 0.06), 100); }
      else if (e.e === 'dead') { beep(220, 0.3, 'sawtooth', 0.04, -150); buzz(40); }
      else if (e.e === 'flag') beep(660, 0.1, 'triangle', 0.05);
      else if (e.e === 'spring') beep(330, 0.16, 'sine', 0.06, 500);
      else if (e.e === 'sign') { state.signSpin = performance.now() + 600; beep(988, 0.08, 'triangle', 0.05); }
      else if (e.e === 'gateOn') beep(500, 0.06, 'triangle', 0.04);
      else if (e.e === 'clear') { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.15, 'triangle', 0.06), i * 110)); }
    }
  }

  // ---------------- 全局状态 ----------------
  const EMOTES = ['等一下', '跳！', '往左', '往右', '我先走', '拉我上去', '三、二、一', '好！'];
  const state = {
    mode: null,             // 'online' | 'local'
    myId: null, token: sessionStorage.getItem('ys_token'), room: null,
    snaps: [], view: null, lastLv: -1, ping: 0, net: { off: null, jit: 0, lastK: 0 },
    local: null, localCount: 3, localLv: 0, ctrl: 0, selLv: 0,
    input: { l: 0, r: 0, j: 0 }, sentInput: '',
    cam: { x: 0, y: 0, init: false },
  };

  // ---------------- 页面切换 ----------------
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    document.body.classList.toggle('in-game', id === 'game');
    if (id === 'game') { resize(); maybeTutorial(); } else if (land.on) resize();
  }

  // 安卓微信的内置浏览器常常不跟着手机旋转：手机已经横过来，页面却还是竖的，
  // 原来的“请将手机横过来”提示因此一直挡着。现在页面是竖的时，直接把游戏画面整体转 90° 横着显示，
  // 再用重力方向判断该往哪边转；能正常旋转的浏览器（页面本身变成横的）不受影响。
  const land = { on: false, dir: 1 };
  if (isTouch) addEventListener('devicemotion', (e) => {
    const gx = e.accelerationIncludingGravity && e.accelerationIncludingGravity.x;
    if (gx == null) return;
    const v = /iPhone|iPad|iPod/.test(navigator.userAgent) ? -gx : gx;
    const d = v > 6 ? 1 : v < -6 ? -1 : land.dir;
    if (d !== land.dir) { land.dir = d; if (land.on) resize(); }
  });
  function updateLand() {
    const on = isTouch && document.body.classList.contains('in-game') && innerHeight > innerWidth;
    land.on = on;
    document.body.classList.toggle('force-land', on);
    const g = $('game');
    if (on) {
      g.style.width = innerHeight + 'px'; g.style.height = innerWidth + 'px';
      g.style.transform = land.dir > 0 ? `translateX(${innerWidth}px) rotate(90deg)` : `translateY(${innerHeight}px) rotate(-90deg)`;
    } else { g.style.width = ''; g.style.height = ''; g.style.transform = ''; }
  }
  // 屏幕坐标 → 游戏画面坐标（画面转了 90° 时要换算）
  function toGame(e) {
    if (!land.on) return { x: e.clientX, y: e.clientY };
    return land.dir > 0 ? { x: e.clientY, y: innerWidth - e.clientX } : { x: innerHeight - e.clientY, y: e.clientX };
  }
  const gameW = () => land.on ? innerHeight : innerWidth;
  const nameInput = $('name');
  nameInput.value = localStorage.getItem('ys_name') || '';
  const myName = () => (nameInput.value.trim() || '玩家').slice(0, 8);
  nameInput.addEventListener('change', () => localStorage.setItem('ys_name', nameInput.value.trim()));
  if (STANDALONE) document.querySelectorAll('.online-only').forEach(e => e.classList.add('hidden'));

  function levelButtons(el, sel, onPick, enabled = true) {
    el.innerHTML = '';
    LEVELS.forEach((L, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<b>${i + 1}. ${L.name}</b><span>${L.sub}</span>`;
      b.className = i === sel ? 'sel' : ''; b.disabled = !enabled;
      b.onclick = () => onPick(i);
      el.appendChild(b);
    });
  }

  // ---------------- 联机 ----------------
  let ws = null, wsTimer = null, pendingAfterHello = null;
  function connect(after) {
    pendingAfterHello = after || pendingAfterHello;
    if (ws && ws.readyState <= 1) { if (ws.readyState === 1 && after) { after(); pendingAfterHello = null; } return; }
    const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
    ws = new WebSocket(url);
    ws.onopen = () => { $('conn').classList.add('hidden'); wsSend({ t: 'hello', name: myName(), token: state.token }); };
    ws.onmessage = (ev) => onMsg(JSON.parse(ev.data));
    ws.onclose = () => {
      if (state.mode === 'online') { $('conn').classList.remove('hidden'); clearTimeout(wsTimer); wsTimer = setTimeout(() => connect(), 1500); }
    };
  }
  function wsSend(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  setInterval(() => { if (state.mode === 'online') wsSend({ t: 'ping', c: performance.now() }); }, 2000);

  function onMsg(m) {
    switch (m.t) {
      case 'welcome':
        state.myId = m.id; state.token = m.token; sessionStorage.setItem('ys_token', m.token);
        if (pendingAfterHello) { const f = pendingAfterHello; pendingAfterHello = null; f(); }
        break;
      case 'room': {
        if (state.pendingPass) { try { localStorage.setItem('ys_pass', state.pendingPass); } catch (e) {} state.pendingPass = null; }
        const wasStarted = state.room && state.room.started;
        state.room = m;
        if (m.started) { if (!wasStarted || !$('game').classList.contains('active')) { state.snaps = []; state.lastLv = -1; state.cam.init = false; show('game'); } }
        else { renderRoom(); if (!$('room').classList.contains('active')) show('room'); }
        updateHud();
        break;
      }
      case 'err': state.pendingPass = null; $('homeMsg').style.color = ''; $('homeMsg').textContent = m.m; $('roomMsg').textContent = m.m; break;
      case 'left': state.room = null; state.mode = null; show('home'); break;
      case 'kicked': state.room = null; state.mode = null; if (typeof stopGame === 'function') stopGame(); show('home'); $('homeMsg') && ($('homeMsg').textContent = '你已被房主移出房间'); break;
      case 's': {
        m.rt = performance.now();
        // 用服务器帧号对时：offset 取“到达时间 - 服务器时间”的下包络，抖动 = 超出下包络的部分
        const st = m.k * C.DT * 1000, off = m.rt - st, nc = state.net;
        if (nc.off == null || off < nc.off || m.k < nc.lastK) nc.off = off; else nc.off += (off - nc.off) * 0.002;
        const late = off - nc.off;
        nc.jit = late > nc.jit ? late : nc.jit * 0.997 + late * 0.003;
        nc.lastK = m.k; m.sk = st;
        state.snaps.push(m); if (state.snaps.length > 60) state.snaps.shift();
        break;
      }
      case 'ev': onEvents(m.l); break;
      case 'pong': state.ping = Math.round(performance.now() - m.c); break;
    }
  }

  const passInput = $('pass');
  try { passInput.value = localStorage.getItem('ys_pass') || ''; } catch (e) {}
  $('btnCreate').onclick = () => {
    const pw = passInput.value;
    if (!pw) { $('homeMsg').style.color = ''; $('homeMsg').textContent = '创建房间需要房卡密码；没有房卡请输入房间号加入'; return; }
    localStorage.setItem('ys_name', nameInput.value.trim());
    state.mode = 'online'; state.pendingPass = pw;
    connect(() => wsSend({ t: 'create', pw }));
  };
  $('btnJoin').onclick = () => {
    const code = $('joinCode').value.trim();
    if (!/^\d{4}$/.test(code)) { $('homeMsg').textContent = '请输入四位房间号'; return; }
    localStorage.setItem('ys_name', nameInput.value.trim()); state.mode = 'online'; connect(() => wsSend({ t: 'join', code }));
  };
  $('btnLeave').onclick = () => { wsSend({ t: 'leave' }); state.mode = null; state.room = null; show('home'); };
  $('btnInvite').onclick = async () => {
    const link = location.origin + location.pathname + '?room=' + state.room.code;
    try { await navigator.clipboard.writeText(link); $('roomMsg').style.color = '#34C759'; $('roomMsg').textContent = '邀请链接已复制'; }
    catch (e) { prompt('复制下面的链接发给队友：', link); }
    setTimeout(() => { $('roomMsg').textContent = ''; $('roomMsg').style.color = ''; }, 2000);
  };
  $('btnStart').onclick = () => wsSend({ t: 'start', lv: state.selLv });

  function renderRoom() {
    const r = state.room; if (!r) return;
    $('roomCode').textContent = r.code;
    const ul = $('playerList'); ul.innerHTML = '';
    r.players.forEach((p, i) => {
      const li = document.createElement('li');
      li.appendChild(avatar(p.look, 36));
      const s = document.createElement('span'); s.textContent = `${i + 1}. ${p.name}` + (p.id === state.myId ? '（我）' : ''); li.appendChild(s);
      const tag = document.createElement('span'); tag.className = 'tag' + (p.online ? '' : ' off');
      tag.textContent = p.bot ? '人机' : !p.online ? '离线' : (p.id === r.host ? '房主' : ''); li.appendChild(tag);
      if (r.host === state.myId && p.id !== state.myId) {
        const k = document.createElement('button'); k.className = 'kick'; k.textContent = '移出';
        k.setAttribute('aria-label', '移出 ' + p.name);
        k.onclick = () => { if (p.bot || confirm('将「' + p.name + '」移出房间？')) wsSend({ t: 'kick', id: p.id }); };
        li.appendChild(k);
      }
      ul.appendChild(li);
    });
    const lp = $('lookPicker'); lp.innerHTML = '';
    const me = r.players.find(p => p.id === state.myId);
    LOOKS.forEach((L, i) => {
      const b = document.createElement('button');
      const taken = r.players.some(p => p.look === i && p.id !== state.myId);
      b.disabled = taken; b.className = me && me.look === i ? 'sel' : '';
      b.appendChild(avatar(i, 36)); b.onclick = () => wsSend({ t: 'look', i });
      lp.appendChild(b);
    });
    const host = r.host === state.myId;
    levelButtons($('levelPicker'), state.selLv, (i) => { state.selLv = i; renderRoom(); }, host);
    $('btnStart').classList.toggle('hidden', !host);
    if (!host) $('roomMsg').textContent = '等待房主开始游戏';
    else if ($('roomMsg').textContent === '等待房主开始游戏') $('roomMsg').textContent = '';
  }

  // ---------------- 单机试玩 ----------------
  $('btnLocal').onclick = () => { renderLocalSetup(); show('localSetup'); };
  $('btnLocalBack').onclick = () => show('home');
  function renderLocalSetup() {
    const seg = $('countPicker'); seg.innerHTML = '';
    for (let n = 1; n <= 5; n++) {
      const b = document.createElement('button'); b.textContent = n + ' 人';
      b.className = n === state.localCount ? 'sel' : ''; b.onclick = () => { state.localCount = n; renderLocalSetup(); };
      seg.appendChild(b);
    }
    levelButtons($('localLevelPicker'), state.localLv, (i) => { state.localLv = i; renderLocalSetup(); });
  }
  $('btnLocalStart').onclick = () => startLocal(state.localLv);
  function startLocal(lv) {
    state.mode = 'local';
    const sim = new Sim(LEVELS);
    for (let i = 0; i < state.localCount; i++) sim.addPlayer(i + 1, '角色' + (i + 1), i);
    sim.load(lv);
    state.local = { sim, acc: 0 };
    state.ctrl = 0; state.myId = 1; state.lastLv = -1; state.cam.init = false;
    renderSwitcher();
    show('game');
  }
  function renderSwitcher() {
    const el = $('switcher'); el.innerHTML = '';
    if (state.mode !== 'local' || state.localCount < 2) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const box = document.createElement('div'); box.className = 'switch';
    for (let i = 0; i < state.localCount; i++) {
      const b = document.createElement('button'); b.className = i === state.ctrl ? 'sel' : '';
      b.appendChild(avatar(i, 30));
      b.onclick = () => { state.local.sim.setInput(state.myId, {}); state.ctrl = i; state.myId = i + 1; renderSwitcher(); };
      box.appendChild(b);
    }
    el.appendChild(box);
  }

  // ---------------- 输入：触控与键盘 ----------------
  const touchEl = $('touch'), stick = $('stick'), knob = stick.firstElementChild, jumpBtn = $('jumpBtn');
  const pointers = new Map();
  touchEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); touchEl.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') return;
    const q = toGame(e), left = q.x < gameW() * 0.45;
    pointers.set(e.pointerId, { side: left ? 'L' : 'R', ox: q.x, oy: q.y, dx: 0 });
    if (left) { stick.style.left = q.x + 'px'; stick.style.top = q.y + 'px'; stick.classList.remove('hidden'); knob.style.transform = ''; }
    applyTouch();
  });
  touchEl.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (p.side === 'L') {
      const qx = toGame(e).x;
      let dx = qx - p.ox;
      if (Math.abs(dx) > 56) { p.ox = qx - Math.sign(dx) * 56; dx = Math.sign(dx) * 56; stick.style.left = p.ox + 'px'; } // 摇杆跟随手指
      p.dx = dx; knob.style.transform = `translateX(${dx * 0.7}px)`;
    }
    applyTouch();
  });
  const endPointer = (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    pointers.delete(e.pointerId);
    if (p.side === 'L' && ![...pointers.values()].some(q => q.side === 'L')) stick.classList.add('hidden');
    applyTouch();
  };
  touchEl.addEventListener('pointerup', endPointer); touchEl.addEventListener('pointercancel', endPointer);
  function applyTouch() {
    let l = 0, r = 0, j = 0;
    for (const p of pointers.values()) {
      if (p.side === 'L') { if (p.dx < -12) l = 1; else if (p.dx > 12) r = 1; }
      else j = 1;
    }
    jumpBtn.classList.toggle('on', !!j);
    state.touchIn = { l, r, j }; syncInput();
  }
  const keys = new Set();
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    keys.add(e.code); syncInput();
    if (/^Digit[1-8]$/.test(e.code) && state.mode) sendEmote(+e.code.slice(5) - 1);
    if (e.code === 'Tab' && state.mode === 'local') { e.preventDefault(); const n = (state.ctrl + 1) % state.localCount; state.local.sim.setInput(state.myId, {}); state.ctrl = n; state.myId = n + 1; renderSwitcher(); }
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); syncInput(); });
  addEventListener('blur', () => { keys.clear(); pointers.clear(); applyTouch(); });
  function syncInput() {
    const t = state.touchIn || {};
    const inp = {
      l: (t.l || keys.has('ArrowLeft') || keys.has('KeyA')) ? 1 : 0,
      r: (t.r || keys.has('ArrowRight') || keys.has('KeyD')) ? 1 : 0,
      j: (t.j || keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) ? 1 : 0,
    };
    state.input = inp;
    const s = inp.l + '' + inp.r + inp.j;
    if (state.mode === 'online' && s !== state.sentInput) { state.sentInput = s; state.inQ = (state.inQ || 0) + 1; wsSend({ t: 'in', ...inp, q: state.inQ }); }
    if (state.mode === 'local' && state.local) state.local.sim.setInput(state.myId, inp);
  }
  setInterval(() => { if (state.mode === 'online') wsSend({ t: 'in', ...state.input, q: state.inQ || 0 }); }, 1000);

  // 防止 iOS 双指缩放、长按菜单
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('contextmenu', e => e.preventDefault());

  // ---------------- 喊话与菜单 ----------------
  const emBox = $('emotes');
  EMOTES.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { sendEmote(i); emBox.classList.add('hidden'); }; emBox.appendChild(b); });
  $('btnEmote').onclick = () => emBox.classList.toggle('hidden');
  function sendEmote(i) {
    if (state.mode === 'online') wsSend({ t: 'emote', i });
    else if (state.local) state.local.sim.emote(state.myId, i);
  }
  const menu = $('menu');
  $('btnMenu').onclick = () => {
    const host = state.mode === 'online' && state.room && state.room.host === state.myId;
    $('mLobby').classList.toggle('hidden', !(host || state.mode === 'local'));
    $('mLobby').textContent = state.mode === 'local' ? '选择关卡' : '返回房间';
    $('mRestart').classList.toggle('hidden', !(host || state.mode === 'local'));
    $('mFull').classList.toggle('hidden', !document.documentElement.requestFullscreen);
    menu.classList.remove('hidden');
  };
  $('mResume').onclick = () => menu.classList.add('hidden');
  $('mReset').onclick = () => {
    menu.classList.add('hidden');
    if (state.mode === 'local' && state.local) state.local.sim.requestRespawn(); else wsSend({ t: 'reset' });
  };
  $('mHelp').onclick = () => { menu.classList.add('hidden'); startTutorial(); };
  $('mFull').onclick = async () => {
    menu.classList.add('hidden');
    try { await document.documentElement.requestFullscreen(); if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) {}
  };
  $('mRestart').onclick = () => {
    menu.classList.add('hidden');
    if (state.mode === 'local') startLocal(state.local.sim.levelIdx); else wsSend({ t: 'start', lv: state.view ? state.view.lv : 0 });
  };
  $('mLobby').onclick = () => {
    menu.classList.add('hidden');
    if (state.mode === 'local') { state.mode = null; state.local = null; renderLocalSetup(); show('localSetup'); }
    else wsSend({ t: 'lobby' });
  };
  $('mQuit').onclick = () => {
    menu.classList.add('hidden');
    if (state.mode === 'online') wsSend({ t: 'leave' });
    state.mode = null; state.local = null; state.room = null; show('home');
  };

  // ---------------- 教学引导 ----------------
  // 操作说明：一页说完。左右两块区域直接标出移动和跳跃
  function maybeTutorial() { if (!localStorage.getItem('ys_tut2')) startTutorial(); }
  function startTutorial() {
    $('tutorial').classList.remove('hidden');
    $('tutText').textContent = isTouch ? '踩在队友头上能跳得更高；先上去的人往前走，就能把队友拉上来。' : '方向键移动，空格跳跃。踩在队友头上能跳得更高；先上去的人往前走，就能把队友拉上来。';
    document.querySelectorAll('.tut-zone').forEach(z => z.classList.toggle('show', isTouch));
  }
  const endTut = () => { $('tutorial').classList.add('hidden'); localStorage.setItem('ys_tut2', '1'); };
  $('tutNext').onclick = endTut;

  // ---------------- 视图状态 ----------------
  function membersById() {
    const m = {};
    if (state.room) for (const p of state.room.players) m[p.id] = p;
    return m;
  }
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
  // ---------------- 客户端预测 ----------------
  // 自己的角色在本机先动：拿到服务器快照后，从快照状态出发，把服务器还没收到的自己的按键（约一个往返时间）重放一遍。
  // 队友仍按服务器数据插值显示。预测结果与服务器有出入时，用一个逐渐衰减的偏移平滑过去，不会突然跳动。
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
    // 重放服务器还没收到的自己的按键
    // 要重放几帧：用服务器回传的“最后收到的按键序号 + 收到时的帧号”精确计算；找不到时沿用上次的结果
    let n = pred.lagN != null ? pred.lagN : Math.round(state.ping / 1000 / C.DT);
    const ack = L.a && L.a[state.myId];
    if (ack) {
      const i0 = pred.hist.findIndex(h => h.q === ack[0]);
      if (i0 >= 0 && (i0 > 0 || pred.hist.length < 240)) {
        const done = L.k - ack[1];                       // 服务器收到这次按键后已经模拟的帧数
        n = Math.max(0, pred.hist.length - i0 - done);
        pred.lagN = n;
      }
    }
    n = Math.max(0, Math.min(60, n));
    const h = pred.hist.slice(-n);
    const me = byId[state.myId];
    if (me) me.jprev = h.length ? h[0].j : state.input.j ? 1 : 0;
    for (const inp of h) { sim.setInput(state.myId, inp); sim.step(); }
    sim.events = [];
  }
  function predStep(dt) {
    const S = state.snaps; if (!S.length) return;
    const L = S[S.length - 1];
    if (L.ph !== 'play' || L.x) { pred.me = null; return; }
    const prev = pred.me ? { x: pred.me.x, y: pred.me.y } : null;
    if (L.k !== pred.k) { pred.k = L.k; predSync(L); }
    pred.acc += dt;
    while (pred.acc >= C.DT) {
      pred.acc -= C.DT;
      const inp = { l: state.input.l ? 1 : 0, r: state.input.r ? 1 : 0, j: state.input.j ? 1 : 0 };
      pred.hist.push({ ...inp, q: state.inQ || 0 }); if (pred.hist.length > 240) pred.hist.shift();
      pred.sim.setInput(state.myId, inp); pred.sim.step(); pred.sim.events = [];
    }
    const me = pred.sim.players.find(p => p.id === state.myId);
    if (!me) { pred.me = null; return; }
    // 校正时的跳变变成偏移，逐渐衰减
    if (prev && pred.lastShown) {
      const jx = pred.lastShown.x - (me.x + pred.off.x), jy = pred.lastShown.y - (me.y + pred.off.y);
      if (Math.hypot(jx, jy) < 64) { pred.off.x += jx; pred.off.y += jy; } else { pred.off.x = 0; pred.off.y = 0; }
    }
    const kd = Math.exp(-dt * 10); pred.off.x *= kd; pred.off.y *= kd;
    pred.me = { x: me.x + pred.off.x, y: me.y + pred.off.y, face: me.face, gr: me.grounded, vx: me.vx };
  }

  // 插值延迟随网络抖动自动调整：网络稳定时约 70 毫秒，抖动大时最多 400 毫秒，换来别人的角色动作连贯
  function interpDelay() { return Math.max(70, Math.min(400, 45 + state.net.jit * 1.3)); }
  function viewFromSnaps() {
    const S = state.snaps; if (!S.length) return null;
    const nc = state.net;
    const t = nc.off == null ? Infinity : performance.now() - nc.off - interpDelay();   // 换算成服务器时间
    let a = S[S.length - 1], b = a;
    for (let i = S.length - 1; i > 0; i--) if (S[i - 1].sk <= t) { a = S[i - 1]; b = S[i]; break; }
    const k = b === a ? 1 : Math.max(0, Math.min(1, (t - a.sk) / (b.sk - a.sk)));
    const L = S[S.length - 1], mem = membersById();
    const pa = {}; for (const p of a.p) pa[p[0]] = p;
    const players = b.p.map(p => {
      const q = (a.lv === b.lv && pa[p[0]]) || p;
      const info = mem[p[0]] || {};
      return { id: p[0], x: q[1] + (p[1] - q[1]) * k, y: q[2] + (p[2] - q[2]) * k, face: p[3], gr: p[4], vx: p[5], em: p[6] < 0 ? null : p[6], look: info.look || 0, name: info.name || '' };
    });
    let key = b.key;
    if (a.key && b.key) key = [a.key[0] + (b.key[0] - a.key[0]) * k, a.key[1] + (b.key[1] - a.key[1]) * k, b.key[2]];
    if (pred.me) {                                  // 自己用预测位置
      const i = players.findIndex(p => p.id === state.myId);
      if (i >= 0) { Object.assign(players[i], pred.me); pred.lastShown = { x: pred.me.x, y: pred.me.y }; if (key && key[2] === state.myId) key = [pred.me.x + 1, pred.me.y - 18, key[2]]; }
    } else pred.lastShown = null;
    return { lv: L.lv, ph: L.ph, pt: L.pt, tm: L.tm, dn: L.dn, players, key, g: L.g, d: L.d, f: L.f, pl: L.pl, dy: L.dy, tr: L.tr, w: L.w, gp: L.gp, x: L.x || null, mv: (a.mv && b.mv && a.lv === b.lv) ? b.mv.map((m, i) => [a.mv[i][0] + (m[0] - a.mv[i][0]) * k, a.mv[i][1] + (m[1] - a.mv[i][1]) * k]) : L.mv };
  }

  // ---------------- 渲染 ----------------
  const cv = $('cv'), ctx = cv.getContext('2d');
  R.setContext(ctx);
  let W = 0, H = 0, DPR = 1, zoom = 1;
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    updateLand();
    W = land.on ? innerHeight : innerWidth; H = land.on ? innerWidth : innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    zoom = H / (9 * T);                       // 纵向约显示 9 格，手机上角色更清楚
    if (W / zoom < 16 * T) zoom = W / (16 * T); // 窄屏时保证横向至少 16 格
  }
  addEventListener('resize', resize);

  let toastT = 0;
  function showToast(text, sub = '') { const b = $('banner'); b.innerHTML = `${sub ? `<span>${sub}</span>` : ''}<b>${text}</b>`; b.classList.remove('hidden'); toastT = performance.now() + 1800; }
  const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function updateHud() {
    const v = state.view; if (!v) return;
    const L = LEVELS[v.lv];
    $('hudLevel').innerHTML = `<span class="lvno">${v.lv + 1}</span>${L.name}<span class="sep"></span><span class="tm">${fmtT(v.tm)}</span>`;
    // 延迟正常时不显示；超过 150 毫秒才提示
    $('hudStats').textContent = state.mode === 'online' && state.ping > 150 ? `${state.ping} ms` : '';
    $('hudStats').classList.toggle('hidden', !(state.mode === 'online' && state.ping > 150));
  }

  function centerCard(v) {
    const el = $('center');
    const host = state.mode === 'local' || (state.room && state.room.host === state.myId);
    let html = '';
    if (v.ph === 'clear') html = `<h3>${LEVELS[v.lv].name}</h3><p class="big">${fmtT(v.tm)}</p><p>重来 ${v.dn} 次</p>`;
    else if (v.ph === 'done') html = `<h3>全部通关</h3><p>${LEVELS.length} 关全部完成</p>` + (host ? `<button class="btn primary" id="cDone">${state.mode === 'local' ? '选择关卡' : '返回房间'}</button>` : '<p>等待房主操作</p>');
    if (el.dataset.html !== html) {
      el.dataset.html = html; el.innerHTML = html; el.classList.toggle('hidden', !html);
      const b = $('cDone'); if (b) b.onclick = () => $('mLobby').onclick();
    }
  }

  // ---------------- 主循环 ----------------
  let lastT = performance.now(), hudT = 0;
  function frame(now, manual) {
    if (!manual) requestAnimationFrame(frame);
    if (state.demoManual && !manual) return;     // 录制时由外部逐帧调用
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    if (!$('game').classList.contains('active')) return;

    let v = null;
    if (state.demo) {
      v = viewFromSim(state.local.sim);
    } else if (state.mode === 'local' && state.local) {
      const L = state.local; L.acc += dt;
      const paused = !menu.classList.contains('hidden') || !$('tutorial').classList.contains('hidden');
      while (!paused && L.acc >= C.DT) { L.sim.step(); L.acc -= C.DT; }
      if (paused) L.acc = 0;
      if (L.sim.events.length) { onEvents(L.sim.events); L.sim.events = []; }
      v = viewFromSim(L.sim);
    } else if (state.mode === 'online') { predStep(dt); v = viewFromSnaps(); }
    if (!v) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    state.view = v;
    const L = LEVELS[v.lv];
    if (v.lv !== state.lastLv) { state.lastLv = v.lv; state.cam.init = false; R.resetFx(); showToast(L.name, `第 ${v.lv + 1} 关`); }
    if (v.ph === 'dead' && !state.deadShown) {        // 有人死了：屏幕抖一下，每个人原地"噗"一团白烟
      state.deadShown = true; state.shake = now + 280;
      for (const p of v.players) R.poof(p.x + C.PW / 2, p.y + C.PH / 2);
    }
    if (v.ph !== 'dead') state.deadShown = false;
    if (toastT && now > toastT) { $('banner').classList.add('hidden'); toastT = 0; }
    if (now > hudT) { updateHud(); hudT = now + 250; }
    centerCard(v);

    // 相机：以自己为主，兼顾全队
    const ps = v.players; if (!ps.length) return;
    const me = state.demo ? null : (ps.find(p => p.id === state.myId) || ps[0]);
    let ax = 0, ay = 0; for (const p of ps) { ax += p.x; ay += p.y; } ax /= ps.length; ay /= ps.length;
    const vw = W / zoom, vh = H / zoom;
    let tx = (me ? me.x * 0.6 + ax * 0.4 : ax) + C.PW / 2 - vw / 2, ty = (me ? me.y * 0.6 + ay * 0.4 : ay) - vh * 0.55;
    tx = Math.max(0, Math.min(L.w * T - vw, tx)); ty = Math.max(Math.min(0, L.h * T - vh), Math.min(L.h * T - vh, ty));
    if (L.w * T < vw) tx = (L.w * T - vw) / 2;
    const cam = state.cam;
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.init = true; }
    const k = 1 - Math.pow(0.0015, dt);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;

    const s = zoom * DPR;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    R.drawBackground(v.lv, cam.x, cam.y, vw, vh, L.theme);
    const sh = state.shake && now < state.shake ? (state.shake - now) / 280 * 4 : 0;
    const shx = sh ? (Math.random() - 0.5) * 2 * sh : 0, shy = sh ? (Math.random() - 0.5) * 2 * sh : 0;
    ctx.setTransform(s, 0, 0, s, -Math.round((cam.x + shx) * s), -Math.round((cam.y + shy) * s));
    ctx.imageSmoothingEnabled = false;
    R.opts.myId = state.myId; R.opts.mode = state.mode; R.opts.signSpin = state.signSpin || 0;
    R.drawLevel(v, L, cam.x, cam.y, cam.x + vw, cam.y + vh);
    if (v.key && v.key[0] > -500) R.drawKey(v.key[0], v.key[1], now / 1000);
    R.drawPlayers(v, now);
    R.drawDark(v, L, cam.x, cam.y, cam.x + vw, cam.y + vh);
    if (v.ph === 'dead') { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, cv.width, cv.height); }
  }
  requestAnimationFrame(frame);

  // ---------------- 邀请链接自动加入 ----------------
  const qRoom = new URLSearchParams(location.search).get('room');
  if (qRoom && !STANDALONE) {
    $('joinCode').value = qRoom;
    if (nameInput.value.trim()) $('homeMsg').textContent = '';
    $('homeMsg').style.color = '#6E6E73'; $('homeMsg').textContent = '已填入房间号，填写昵称后点“加入”';
  }
  // 刷新页面后自动回到原房间
  if (state.token && !STANDALONE && !qRoom) { state.mode = 'online'; connect(() => {}); }

  window.__game = state; // 调试用
  // 演示录制：外部逐帧推进，由电脑角色操作
  window.__demo = {
    start(n, lv) {
      state.localCount = n; startLocal(lv || 0); state.demo = true; state.myId = -1;
      endTut(); $('switcher').classList.add('hidden');
      state.bot = window.RopeBots.makeBots(state.local.sim, window.RopeBots.CFG[lv || 0] || {});
    },
    // 用脚本机器人（test/script_bot.js + test/scripts.js）演示草稿关卡
    startScript(n, lv) {
      state.localCount = n; startLocal(lv || 0); state.demo = true; state.myId = -1;
      endTut(); $('switcher').classList.add('hidden');
      const sb = window.ScriptBot.make(state.local.sim, window.LEVEL_SCRIPTS[LEVELS[lv || 0].name]);
      state.bot = () => sb.tick(); state.sb = sb; state.sbSteps = window.LEVEL_SCRIPTS[LEVELS[lv || 0].name];
      state.demoManual = true;
    },
    renderAt(t, caption) {
      frame(t, true);
      if (caption && state.sb) {                   // 演示视频：底部写出当前这一步在做什么
        const st = state.sbSteps[Math.min(state.sb.step, state.sbSteps.length - 1)], txt = state.local.sim.phase === 'clear' ? '通关' : st ? st.name : '';
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = '600 26px -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif';
        const w = ctx.measureText(txt).width + 44, x = (cv.width - w) / 2, y = cv.height - 70;
        ctx.fillStyle = 'rgba(28,28,30,.78)'; ctx.beginPath(); ctx.roundRect(x, y, w, 46, 23); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, cv.width / 2, y + 24);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      }
      return true;
    },
    advance(frames) {
      const sim = state.local.sim;
      for (let i = 0; i < frames; i++) { state.bot(); sim.step(); if (sim.events.length) { onEvents(sim.events); state.demoEvents = (state.demoEvents || []).concat(sim.events); sim.events = []; } }
      return { phase: sim.phase, time: sim.time, deaths: sim.deaths, level: sim.levelIdx };
    },
  };
})();
