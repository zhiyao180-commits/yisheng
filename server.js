// 一绳到底 · 联机服务器
// 服务器以 60Hz 运行权威物理模拟，每秒 30 次向房间内所有人广播快照。
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const LEVELS = require('./shared/levels.js');
const { Sim, C } = require('./shared/sim.js');
const Follow = require('./shared/follow.js');

const PORT = process.env.PORT || 3000;
// 房卡：创建房间需要密码（与大富翁相同，仓库里只存哈希值）。想换密码：在 Render 的环境变量里设置 CREATE_PASSWORD
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const PASS_HASH = process.env.CREATE_PASSWORD ? sha(process.env.CREATE_PASSWORD) : 'f21ce2390cc90e663ac24786ff3591e1b015daf8fc12ff9cdaefca5f8fd6b384';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (url === '/') url = '/index.html';
  const base = url.startsWith('/shared/') ? __dirname : path.join(__dirname, 'public');
  const file = path.normalize(path.join(base, url));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const rooms = new Map();      // code -> room
let nextId = 1;

function code4() {
  let c; do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c));
  return c;
}
// LAG_MS：仅用于本地测试，模拟往返延迟（一半在发出、一半在收到时）
const LAG = +process.env.LAG_MS || 0, JIT = +process.env.JITTER_MS || 0;
function send(ws, msg) {
  const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
  if (LAG || JIT) {
    // 模拟：固定延迟 + 偶发卡顿（TCP 重传时数据先堵住再一起到），保持先后顺序
    const now = Date.now();
    if (JIT && Math.random() < 0.03) ws._stallUntil = now + JIT * (0.5 + Math.random());
    const due = Math.max(now + LAG / 2 + Math.random() * JIT * 0.15, ws._stallUntil || 0, ws._lastDue || 0);
    ws._lastDue = due;
    return setTimeout(() => { if (ws && ws.readyState === 1) ws.send(data); }, due - now);
  }
  if (ws && ws.readyState === 1) ws.send(data);
}
function roomInfo(r) {
  return { t: 'room', code: r.code, host: r.host, started: r.started, lv: r.sim ? r.sim.levelIdx : r.lv,
    players: r.members.map(m => ({ id: m.id, name: m.name, look: m.look, online: !!(m.ws || m.bot), bot: !!m.bot })) };
}
function broadcast(r, msg) { const s = JSON.stringify(msg); for (const m of r.members) send(m.ws, s); }
function freeLook(r) { for (let i = 0; i < C.MAX_PLAYERS; i++) if (!r.members.some(m => m.look === i)) return i; return 0; }

function leaveRoom(m, hard) {
  const r = m.room; if (!r) return;
  if (hard) {
    r.members = r.members.filter(x => x !== m);
    if (r.sim) r.sim.removePlayer(m.id);
    const humans = r.members.filter(x => !x.bot);
    if (r.host === m.id && humans.length) r.host = humans[0].id;
    m.room = null;
    if (!humans.length) rooms.delete(r.code); else broadcast(r, roomInfo(r));
  } else {
    m.ws = null; m.offlineAt = Date.now();
    if (r.sim) r.sim.setInput(m.id, {});
    broadcast(r, roomInfo(r));
  }
}

const members = new Map();    // token -> member

wss.on('connection', (ws) => {
  let me = null;
  ws.on('message', (raw0) => { if (LAG) return setTimeout(() => onMsg(raw0), LAG / 2); onMsg(raw0); });
  const onMsg = (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.t === 'ping') return send(ws, { t: 'pong', c: msg.c });

    if (msg.t === 'hello') {
      const name = String(msg.name || '玩家').slice(0, 8);
      if (msg.token && members.has(msg.token)) {         // 断线重连
        me = members.get(msg.token);
        if (me.ws && me.ws !== ws) try { me.ws.close(); } catch {}
        me.ws = ws; me.name = name; me.offlineAt = 0;
      } else {
        me = { id: nextId++, token: crypto.randomBytes(12).toString('hex'), name, ws, room: null, look: 0, offlineAt: 0 };
        members.set(me.token, me);
      }
      send(ws, { t: 'welcome', id: me.id, token: me.token });
      if (me.room) {
        const p = me.room.sim && me.room.sim.players.find(q => q.id === me.id);
        if (p) p.name = name;
        broadcast(me.room, roomInfo(me.room));
      }
      return;
    }
    if (!me) return;
    const r = me.room;

    switch (msg.t) {
      case 'create': {
        // 防止暴力猜密码：每个连接每分钟最多尝试 5 次
        const now = Date.now(); me.tries = (me.tries || []).filter(t => now - t < 60000);
        if (me.tries.length >= 5) return send(ws, { t: 'err', m: '尝试次数过多，请一分钟后再试' });
        if (sha(msg.pw || '') !== PASS_HASH) { me.tries.push(now); return send(ws, { t: 'err', m: '房卡密码不正确。没有房卡的玩家可以输入房间号加入' }); }
        if (r) leaveRoom(me, true);
        const room = { code: code4(), host: me.id, members: [], started: false, sim: null, lv: 0, acc: 0 };
        rooms.set(room.code, room);
        me.room = room; me.look = 0; room.members.push(me);
        send(ws, roomInfo(room));
        break;
      }
      case 'join': {
        const room = rooms.get(String(msg.code));
        if (!room) return send(ws, { t: 'err', m: '房间不存在，请核对房间号' });
        if (room === r) return send(ws, roomInfo(room));
        if (room.members.length >= C.MAX_PLAYERS) return send(ws, { t: 'err', m: '房间已满（最多 6 人）' });
        if (r) leaveRoom(me, true);
        me.room = room; me.look = freeLook(room); room.members.push(me);
        if (room.sim) room.sim.addPlayer(me.id, me.name, me.look);
        broadcast(room, roomInfo(room));
        break;
      }
      case 'leave': leaveRoom(me, true); send(ws, { t: 'left' }); break;
      case 'look': {
        if (!r) return;
        const i = msg.i | 0;
        if (i < 0 || i >= C.MAX_PLAYERS || r.members.some(m => m !== me && m.look === i)) return;
        me.look = i;
        if (r.sim) { const p = r.sim.players.find(q => q.id === me.id); if (p) p.look = i; }
        broadcast(r, roomInfo(r));
        break;
      }
      case 'kick': {                                      // 房主把某人移出房间（离线占位的人也能移出）
        if (!r || r.host !== me.id) return;
        const t = r.members.find(x => x.id === (msg.id | 0));
        if (!t || t === me) return;
        if (t.bot) { r.members = r.members.filter(x => x !== t); if (r.sim) r.sim.removePlayer(t.id); broadcast(r, roomInfo(r)); return; }
        const tws = t.ws; leaveRoom(t, true);
        if (tws) send(tws, { t: 'kicked' });
        return;
      }
      case 'bot': {                                       // 测试人机：已下线（ENABLE_BOTS=1 时才可用）
        if (!process.env.ENABLE_BOTS || !r || r.host !== me.id || r.started) return;
        if (msg.add) {
          if (r.members.length >= C.MAX_PLAYERS) return send(ws, { t: 'err', m: '房间已满（最多 6 人）' });
          const n = r.members.filter(x => x.bot).length + 1;
          r.members.push({ id: nextId++, name: '人机' + n, look: freeLook(r), ws: null, bot: true, room: r });
        } else {
          const i = r.members.map(x => !!x.bot).lastIndexOf(true);
          if (i >= 0) r.members.splice(i, 1);
        }
        broadcast(r, roomInfo(r));
        break;
      }
      case 'start': {
        if (!r || r.host !== me.id) return;
        const lv = Math.max(0, Math.min(LEVELS.length - 1, msg.lv | 0));
        r.sim = new Sim(LEVELS); for (const m of r.members) m.inQ = null;
        for (const m of r.members) r.sim.addPlayer(m.id, m.name, m.look);
        r.sim.load(lv);
        r.follow = Follow.create(r.sim, new Set(r.members.filter(m => m.bot).map(m => m.id)));
        r.started = true; r.lv = lv;
        broadcast(r, roomInfo(r));
        break;
      }
      case 'lobby': {
        if (!r || r.host !== me.id) return;
        r.started = false; r.sim = null; r.follow = null;
        broadcast(r, roomInfo(r));
        break;
      }
      case 'in': if (r && r.sim) { r.sim.setInput(me.id, msg); if (msg.q != null && msg.q !== me.inQ) { me.inQ = msg.q; me.inK = r.sim.tick; } } break;
      case 'reset': if (r && r.sim) r.sim.requestRespawn(); break;
      case 'emote': if (r && r.sim) r.sim.emote(me.id, Math.max(0, Math.min(7, msg.i | 0))); break;
    }
  };
  ws.on('close', () => { if (me && me.ws === ws) { if (me.room) leaveRoom(me, false); else { me.ws = null; me.offlineAt = Date.now(); } } });
});

// 主循环：固定步长 60Hz，30Hz 广播
let last = process.hrtime.bigint();
setInterval(() => {
  const now = process.hrtime.bigint();
  const dt = Math.min(0.25, Number(now - last) / 1e9); last = now;
  for (const r of rooms.values()) {
    if (!r.sim) continue;
    r.acc += dt;
    let n = 0;
    while (r.acc >= C.DT && n < 8) { if (r.follow) r.follow(); r.sim.step(); r.acc -= C.DT; n++; }
    if (n && r.sim.tick % 2 === 0 || n > 1) {
      const snap = r.sim.snapshot();
      snap.a = {}; for (const m of r.members) if (m.inQ != null) snap.a[m.id] = [m.inQ, m.inK];   // 每人最后收到的按键序号与帧号，供客户端预测对齐
      broadcast(r, snap);
      if (r.sim.events.length) { broadcast(r, { t: 'ev', l: r.sim.events }); r.sim.events = []; }
    }
  }
}, 1000 / 120);

// 清理：离线 30 秒移出房间；空房间删除；离线成员 10 分钟后注销
setInterval(() => {
  const t = Date.now();
  for (const m of members.values()) {
    if (!m.ws && m.offlineAt && m.room && t - m.offlineAt > 30000) leaveRoom(m, true);
    if (!m.ws && m.offlineAt && !m.room && t - m.offlineAt > 600000) members.delete(m.token);
  }
}, 5000);

server.listen(PORT, () => console.log(`一绳到底 服务器已启动：http://localhost:${PORT}`));
