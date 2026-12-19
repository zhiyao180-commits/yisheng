// 房主踢人：踢在线玩家（对方收到 kicked）、踢离线占位的人、踢人机
const { spawn } = require('child_process'); const WebSocket = require('ws');
const PORT = 3997, srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, CREATE_PASSWORD: 't', ENABLE_BOTS: '1' }, stdio: 'ignore' });
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m), wait = (ms) => new Promise(r => setTimeout(r, ms));
function cli(name) { const ws = new WebSocket('ws://localhost:' + PORT); const c = { ws, room: null, got: [], tx: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', d => { const m = JSON.parse(d); c.got.push(m.t); if (m.t === 'room') c.room = m; }); return new Promise(r => ws.on('open', () => { c.tx({ t: 'hello', name }); r(c); })); }
setTimeout(async () => {
  const h = await cli('主'); await wait(150); h.tx({ t: 'create', pw: 't' }); await wait(200);
  const a = await cli('甲'), b = await cli('乙'); await wait(150);
  a.tx({ t: 'join', code: h.room.code }); b.tx({ t: 'join', code: h.room.code }); h.tx({ t: 'bot', add: true }); await wait(300);
  ok(h.room.players.length === 4, '四人入房');
  a.tx({ t: 'kick', id: h.room.players[0].id }); await wait(200); ok(h.room.players.length === 4, '非房主不能踢人');
  const idA = h.room.players[1].id, idB = h.room.players[2].id, idBot = h.room.players[3].id;
  h.tx({ t: 'kick', id: idA }); await wait(300);
  ok(a.got.includes('kicked') && !h.room.players.some(p => p.id === idA), '踢在线玩家');
  b.ws.terminate(); await wait(300); ok(h.room.players.find(p => p.id === idB).online === false, '乙离线占位');
  h.tx({ t: 'kick', id: idB }); h.tx({ t: 'kick', id: idBot }); await wait(300);
  ok(h.room.players.length === 1, '踢离线的人和人机');
  srv.kill(); process.exit();
}, 700);
