// 联机人机测试：房主加两个人机 → 开始 → 房主一直往右走 → 人机应跟上
const { spawn } = require('child_process'); const WebSocket = require('ws');
const PORT = 3999, srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, CREATE_PASSWORD: 't', ENABLE_BOTS: '1' }, stdio: 'ignore' });
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
setTimeout(() => {
  const ws = new WebSocket('ws://localhost:' + PORT); let room, snap, me;
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'welcome') me = m.id; if (m.t === 'room') room = m; if (m.p) snap = m; });
  const tx = (m) => ws.send(JSON.stringify(m)), wait = (ms) => new Promise(r => setTimeout(r, ms));
  ws.on('open', async () => {
    tx({ t: 'hello', name: '我' }); await wait(200); tx({ t: 'create', pw: 't' }); await wait(200);
    tx({ t: 'bot', add: true }); tx({ t: 'bot', add: true }); tx({ t: 'bot', add: true }); await wait(200);
    ok(room.players.filter(p => p.bot).length === 3, '加三个人机');
    tx({ t: 'bot', add: false }); await wait(200);
    ok(room.players.length === 3 && room.players.filter(p => p.bot).every(p => p.online), '减一个，剩两个且显示在线');
    tx({ t: 'start', lv: 0 }); await wait(500);
    const x0 = snap.p.map(p => p[1]);
    tx({ t: 'in', r: 1 }); await wait(2500); tx({ t: 'in' }); await wait(1500);
    const x1 = snap.p.map(p => p[1]);
    console.log('x0', x0.map(v => (v / 32).toFixed(1)).join(' '), ' x1', x1.map(v => (v / 32).toFixed(1)).join(' '));
    ok(x1.slice(1).every((v, i) => v - x0[i + 1] > 64), '人机跟着走');
    tx({ t: 'leave' }); await wait(300); srv.kill(); process.exit();
  });
}, 700);
