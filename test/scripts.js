// 各草稿关卡的两人通关脚本（A 是绳子第一个人，B 是第二个）
(function (root) {
  const SB = typeof require !== 'undefined' ? require('./script_bot.js') : root.ScriptBot;
  const { cx, fy } = SB;
  const near = (p, x, tol = 0.3) => Math.abs(cx(p) - x) < tol;
  const still = (p) => p.grounded && Math.abs(p.vx) < 5;
  const S = {};
  // ───── 第 7 关 深井 ─────
  S['深井'] = [
    { name: 'A 站到井边当绳桩，B 下井', a: { to: 12.3 }, b: { to: 15.5 }, until: (s, A, B) => s.key && s.key.carrier === B.id, t: 12, cp: true },
    { name: 'A 往回拉，B 爬出井', a: { to: 7 }, b: { to: 12, autoWall: true }, until: (s, A, B) => fy(B) <= 10.05 && cx(B) < 13 && B.grounded, t: 8 },
    { name: '等井口碎砖长回来，退后助跑', a: { to: 8 }, b: { to: 5.5 }, until: (s, A, B, t) => t > 3.8, t: 5 },
    { name: '一起跳过井口，开锁', a: { to: 33, jumpAt: [13.4] }, b: { to: 31, jumpAt: [13.4] }, until: (s, A, B) => s.doorOpen && cx(B) > 28, t: 10 },
    { name: 'A 先跳过浅井', a: { to: 39.3, jumpAt: [35.8] }, b: { to: 35.3 }, until: (s, A) => A.grounded && cx(A) > 38.9 && fy(A) <= 10.05, t: 8, cp: true },
    { name: 'B 跳进浅井踩压板', a: { to: 39.3 }, b: { to: 37.4 }, until: (s) => s.gates.j.pressed, t: 8 },
    { name: 'A 走上桥', a: { to: 40.6 }, b: { hold: true }, until: (s, A) => cx(A) > 40.2 && A.grounded, t: 5 },
    { name: 'B 离开压板，A 把他拽上来一起过桥', a: { to: 52 }, b: { to: 52, autoWall: true }, until: (s, A, B) => cx(B) > 49 && fy(B) <= 10.05, t: 8 },
    { name: 'A 先跳过井', a: { to: 61.85, jumpAt: [57.6] }, b: { to: 56.9 }, until: (s, A) => A.grounded && cx(A) > 61.4 && fy(A) <= 10.05, t: 8, cp: true },
    { name: 'B 下井踩压板开门，A 在右边当绳桩', a: { to: 61.85 }, b: { to: 59 }, until: (s) => s.gates.b.pressed, t: 8 },
    { name: 'B 爬出来，一起冲过门', a: { to: 76 }, b: { to: 75, autoWall: true }, until: (s, A, B) => cx(B) > 73.5, t: 8 },
    { name: 'A 先过弹出尖刺，B 等它冒出来', a: { to: 87.4 }, b: { to: 83.5 }, until: (s, A) => { const d = s.dyn.find(e => e.c === 'P'); return d && d.s === 2 && near(A, 87.4, 0.25); }, t: 8, cp: true },
    { name: 'A 短跳到井壁右侧的台子上', a: { to: 91.6, jumpAt: [87.0], hop: true }, b: { to: 84.5 }, until: (s, A) => A.grounded && fy(A) > 12.9 && fy(A) < 13.1, t: 5 },
    { name: 'B 跳过尖刺，也跳到台子上', a: { to: 92.3 }, b: { to: 91.2, jumpAt: [85.0, 87.0], hop: true }, until: (s, A, B) => B.grounded && fy(B) > 12.9 && fy(B) < 13.1, t: 6 },
    { name: 'A 当绳桩，B 下到深处拿钥匙', a: { to: 92.4 }, b: { to: 89.4 }, until: (s, A, B) => s.ext.keys[0].carrier === B.id, t: 8 },
    { name: 'A 把 B 拽回台子', a: { dir: 1 }, b: { to: 91.3, autoWall: true }, until: (s, A, B) => B.grounded && fy(B) < 13.1 && cx(B) > 90.8, t: 8 },
    { name: 'B 踩 A 的头', a: { to: 92.4 }, b: { to: 92.3, jumpAt: [91.4] }, until: (s, A, B) => B.stand === A.id || (B.grounded && fy(B) < 12.2), t: 4 },
    { name: 'B 从 A 头上跳出井口', a: { to: 92.4 }, b: { to: 94, jump: true }, until: (s, A, B) => B.grounded && fy(B) <= 10.05 && cx(B) > 93, t: 4 },
    { name: 'B 往右拉，A 爬出井', a: { to: 95, autoWall: true }, b: { to: 98 }, until: (s, A) => fy(A) <= 10.05 && cx(A) > 93, t: 8 },
    { name: '开锁', a: { to: 108 }, b: { to: 107 }, until: (s, A, B) => s.ext.locks[0].open && cx(B) > 105, t: 10, cp: true },
    { name: '一起跳过碎砖桥', a: { to: 118.6, jumpAt: [111.6] }, b: { to: 117, jumpAt: [111.6] }, until: (s, A, B) => cx(B) > 116.5 && B.grounded, t: 8 },
    { name: 'A 去碰终点……是假的', a: { to: 122.5 }, b: { to: 118.6 }, until: (s) => s.ext.cols.some(c => c.sign && c.s === 2), t: 6, cp: true },
    { name: 'B 拉住，把 A 拽回来', a: { to: 119, autoWall: true }, b: { to: 116 }, until: (s, A) => fy(A) <= 10.05 && cx(A) < 120.6 && A.grounded, t: 8 },
    { name: '一起跳过塌掉的坑', a: { to: 128.4, jumpAt: [120.7] }, b: { to: 127, jumpAt: [120.7] }, until: (s, A, B) => cx(B) > 125.5 && B.grounded, t: 8 },
    { name: '跳过假地面，到真终点', a: { to: 139, jumpAt: [129.6] }, b: { to: 139, jumpAt: [129.6] }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  if (typeof module !== 'undefined') module.exports = S; else root.LEVEL_SCRIPTS = S;
})(this);
