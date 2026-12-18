// 联机测试：启动服务器，两个客户端建房、加入、开始，验证快照与输入生效、断线重连
const { spawn } = require('child_process');
const WebSocket = require('ws');
const PORT = 3999;
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, CREATE_PASSWORD: 'test-pass' }, stdio: 'inherit' });
const wait = ms => new Promise(r => setTimeout(r, ms));
function client(name, token) {
  const ws = new WebSocket('ws://localhost:' + PORT);
  const c = { ws, msgs: [], last: {}, snap: null };
  ws.on('message', d => { const m = JSON.parse(d); c.last[m.t] = m; if (m.t === 's') c.snap = m; });
  c.ready = new Promise(r => ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', name, token })); r(); }));
  c.send = m => ws.send(JSON.stringify(m));
  return c;
}
let ok = true; const check = (n, c, i = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, i); if (!c) ok = false; };
(async () => {
  await wait(500);
  const a = client('甲'); await a.ready; await wait(100);
  a.send({ t: 'create', pw: 'wrong' }); await wait(150);
  check('密码错误不能建房', a.last.err && !a.last.room);
  a.send({ t: 'create', pw: 'test-pass' }); await wait(150);
  const code = a.last.room && a.last.room.code;
  check('建房返回四位房间号', /^\d{4}$/.test(code), code);
  const b = client('乙'); await b.ready; await wait(100);
  b.send({ t: 'join', code }); await wait(150);
  check('第二人加入', a.last.room.players.length === 2);
  b.send({ t: 'start', lv: 0 }); await wait(150);
  check('非房主不能开始', !a.last.room.started);
  a.send({ t: 'start', lv: 0 }); await wait(400);
  check('开始后双方都收到快照', a.snap && b.snap && a.snap.p.length === 2);
  const id = b.last.welcome.id, x0 = b.snap.p.find(p => p[0] === id)[1];
  b.send({ t: 'in', r: 1 }); await wait(600); b.send({ t: 'in' }); await wait(100);
  const x1 = a.snap.p.find(p => p[0] === id)[1];
  check('乙的输入在甲的画面中生效', x1 > x0 + 20, `${x0} → ${x1}`);
  const t0 = Date.now(); let n0 = a.snap.k; await wait(1000);
  const rate = (a.snap.k - n0);
  check('服务器约 60Hz 模拟', rate > 54 && rate < 66, rate + ' tick/s');
  const tok = b.last.welcome.token; b.ws.close(); await wait(200);
  check('断线后显示离线', a.last.room.players.some(p => !p.online));
  const b2 = client('乙', tok); await b2.ready; await wait(300);
  check('重连回到原房间', a.last.room.players.every(p => p.online) && b2.snap && b2.snap.p.length === 2);
  srv.kill(); process.exit(ok ? 0 : 1);
})();
