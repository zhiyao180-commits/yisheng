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
    { name: 'A 先过弹出尖刺，B 等它冒出来', a: { to: 87.4 }, b: { to: 81.6 }, until: (s, A) => { const d = s.dyn.find(e => e.c === 'P'); return d && d.s === 2 && near(A, 87.4, 0.25); }, t: 8, cp: true },
    { name: 'B 跳过冒出来的尖刺', a: { to: 87.6 }, b: { to: 86.0, jumpAt: [83.2] }, until: (s, A, B) => B.grounded && near(B, 86.0, 0.25) && fy(B) <= 10.05, t: 6 },
    { name: 'A 退后助跑', a: { to: 86.1 }, b: { to: 86.0 }, until: (s, A) => near(A, 86.1, 0.2), t: 4 },
    { name: 'A 跳过井口（不能跳太高），B 跟到井边', a: { to: 92.2, jumpAt: [87.5] }, b: { to: 87.6 }, until: (s, A) => A.grounded && cx(A) > 91.2 && fy(A) <= 10.05, t: 5 },
    { name: 'A 当绳桩，B 下井拿钥匙', a: { to: 91.5 }, b: { to: 89.4 }, until: (s, A, B) => s.ext.keys[0].carrier === B.id, t: 8 },
    { name: 'A 往右拉，B 爬出井', a: { to: 98 }, b: { to: 96, autoWall: true }, until: (s, A, B) => fy(B) <= 10.05 && cx(B) > 91 && B.grounded, t: 8 },
    { name: '开锁', a: { to: 108 }, b: { to: 107 }, until: (s, A, B) => s.ext.locks[0].open && cx(B) > 105, t: 10, cp: true },
    { name: '一起跳过碎砖桥', a: { to: 118.6, jumpAt: [111.6] }, b: { to: 117, jumpAt: [111.6] }, until: (s, A, B) => cx(B) > 116.5 && B.grounded, t: 8 },
    { name: 'A 去碰终点……是假的', a: { to: 123.4 }, b: { to: 119.6 }, until: (s) => s.ext.cols.some(c => c.sign && c.s === 2), t: 6, cp: true },
    { name: 'B 拉住，把 A 拽回来', a: { to: 119.5, autoWall: true }, b: { to: 116 }, until: (s, A) => fy(A) <= 10.05 && cx(A) < 121.6 && A.grounded, t: 8 },
    { name: '退后助跑', a: { to: 117.5 }, b: { to: 115.5 }, until: (s, A) => near(A, 117.5, 0.25), t: 4 },
    { name: '一起跳过塌掉的坑', a: { to: 128.4, jumpAt: [121.5] }, b: { to: 127, jumpAt: [121.5] }, until: (s, A, B) => cx(B) > 125.5 && B.grounded, t: 8 },
    { name: '跳过假地面，到真终点', a: { to: 139, jumpAt: [129.6] }, b: { to: 139, jumpAt: [129.6] }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // ───── 第 8 关 开关砖 ─────
  const onIsland = (p, x1, x2, row) => p.grounded && cx(p) > x1 && cx(p) < x2 && Math.abs(fy(p) - row) < 0.06;
  S['开关砖'] = [
    { name: '走过黄砖，挤到安全岛上（别站最右格）', a: { to: 23.4 }, b: { to: 24.3 }, until: (s, A, B) => onIsland(A, 23.1, 24.9, 14) && onIsland(B, 23.1, 24.9, 14), t: 10, cp: true },
    { name: 'A 顶开关：黄砖消失，紫砖出现', a: { to: 23.4, jump: true }, b: { to: 24.3 }, until: (s, A) => s.ext.onoff === 1 && onIsland(A, 23.1, 24.9, 14), t: 3 },
    { name: '跳过冒出来的紫砖（别在开关下面跳），走紫色桥', a: { to: 33.6, jumpAt: [24.5] }, b: { to: 32.8, jumpAt: [24.5] }, until: (s, A, B) => onIsland(A, 32.1, 34.9, 14) && onIsland(B, 32.1, 34.9, 14), t: 8 },
    { name: 'A 再顶一次：换回黄砖', a: { to: 33.4, jump: true }, b: { to: 32.6 }, until: (s, A) => s.ext.onoff === 0 && onIsland(A, 32.1, 34.9, 14), t: 3 },
    { name: '走过黄色长桥', a: { to: 55 }, b: { to: 53 }, until: (s, A, B) => cx(B) > 48 && B.grounded, t: 10, cp: true },
    { name: '跳上第一级台阶', a: { to: 65.4, jumpAt: [63.0] }, b: { to: 64.5, jumpAt: [62.8] }, until: (s, A, B) => onIsland(A, 64, 66, 12) && onIsland(B, 64, 66, 12), t: 8 },
    { name: 'A 顶开关：下一级紫色台阶出现', a: { to: 64.4, jump: true }, b: { to: 65.5 }, until: (s, A) => s.ext.onoff === 1 && onIsland(A, 64, 66, 12), t: 3 },
    { name: '爬上紫色台阶，再上一级台阶', a: { to: 71.4, jumpAt: [66.2, 69.0] }, b: { to: 70.5, jumpAt: [66.0, 69.0] }, until: (s, A, B) => onIsland(A, 70, 72, 8) && onIsland(B, 70, 72, 8), t: 8 },
    { name: 'A 顶开关：最后一级黄色台阶出现', a: { to: 71.4, jump: true }, b: { to: 70.4 }, until: (s, A) => s.ext.onoff === 0 && onIsland(A, 70, 72, 8), t: 3 },
    { name: '爬上黄色台阶到高台', a: { to: 79, jumpAt: [72.2, 75.0] }, b: { to: 78, jumpAt: [72.0, 75.0] }, until: (s, A, B) => A.grounded && B.grounded && fy(A) < 4.1 && fy(B) < 4.1 && cx(B) > 76, t: 8 },
    { name: '跳下高台，在低矮通道里只走不跳', a: { to: 116 }, b: { to: 114 }, until: (s, A, B) => cx(B) > 113 && B.grounded && fy(B) > 13.9, t: 14, cp: true },
    { name: 'A 顶开关：终点前的紫色地面出现', a: { to: 127.4, jump: true }, b: { to: 124 }, until: (s, A) => s.ext.onoff === 1 && A.grounded, t: 8 },
    { name: '走过紫色地面到终点', a: { to: 148 }, b: { to: 148 }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // ───── 第 9 关 推箱子 ─────
  const bx = (s, i) => s.ext.boxes[i].x / 32, by = (s, i) => s.ext.boxes[i].y / 32;
  const pushTo = (i, x) => (s, A) => bx(s, i) < x ? { dir: 1 } : { hold: true };
  const follow = (d) => (s, A) => ({ to: cx(A) - d });
  S['推箱子'] = [
    { name: 'A 把箱子推到压板上，门一直开着', a: pushTo(0, 19.75), b: follow(1.6), until: (s) => s.gates.a.pressed && bx(s, 0) >= 19.75, t: 12, cp: true },
    { name: '退后一点', a: { to: 17 }, b: { to: 15.5 }, until: (s, A) => near(A, 17, 0.25), t: 4 },
    { name: '跳过压板上的箱子，穿过门', a: { to: 30.5, jumpAt: [18.5] }, b: { to: 28.8, jumpAt: [18.5] }, until: (s, A, B) => cx(B) > 26 && B.grounded && cx(A) > 30, t: 8 },
    { name: 'A 把第二个箱子推进浅坑', cp: true, a: (s, A) => bx(s, 1) < 38.02 ? { dir: 1 } : { hold: true }, b: follow(1.6), until: (s) => by(s, 1) > 13.95 && s.ext.boxes[1].vy === 0, t: 12 },
    { name: '退后助跑', a: { to: 35 }, b: { to: 33 }, until: (s, A) => near(A, 35, 0.25), t: 5 },
    { name: '踩着箱子跳过剩下的 3 格坑', a: { to: 46, jumpAt: [38.7] }, b: { to: 44.5, jumpAt: [38.7] }, until: (s, A, B) => cx(B) > 42.5 && B.grounded && fy(B) < 14.05, t: 8 },
    { name: 'A 站到高台下面', a: { to: 47.4 }, b: { to: 45.5 }, until: (s, A) => near(A, 47.4, 0.2) && still(A), t: 5 },
    { name: 'B 踩 A 的头', a: { to: 47.4 }, b: { to: 47.4, jumpAt: [46.3] }, until: (s, A, B) => B.stand === A.id || (B.grounded && fy(B) < 13.2), t: 4 },
    { name: 'B 从 A 头上跳上高台', a: { to: 47.4 }, b: { to: 49.5, jump: true }, until: (s, A, B) => B.grounded && fy(B) < 11.05 && cx(B) > 48.3, t: 4 },
    { name: 'B 推箱子，同时把 A 拽上高台；箱子掉进浅坑', a: { to: 51, autoWall: true }, b: (s) => bx(s, 2) < 54.02 ? { dir: 1 } : { hold: true }, until: (s) => by(s, 2) > 13.95 && s.ext.boxes[2].vy === 0, t: 8 },
    { name: 'B 往前走，把 A 拽上高台', a: { to: 49.5, autoWall: true }, b: { to: 53.5 }, until: (s, A) => A.grounded && fy(A) < 11.05 && cx(A) > 48.3, t: 6 },
    { name: '在高台上退后助跑', a: { to: 49.6 }, b: { to: 48.7 }, until: (s, A, B) => near(A, 49.6, 0.25) && near(B, 48.7, 0.3), t: 5 },
    { name: '从高台跳过刺坑', a: { to: 61, jumpAt: [53.4] }, b: { to: 60, jumpAt: [53.4] }, until: (s, A, B) => cx(B) > 58.4 && B.grounded, t: 8, cp: true },
    { name: 'A 把箱子推到墙根', a: (s) => bx(s, 3) < 67.9 ? { dir: 1 } : { hold: true }, b: follow(1.6), until: (s) => bx(s, 3) >= 67.9, t: 10 },
    { name: 'B 踩着箱子翻上高墙', a: { to: 67.3 }, b: { to: 70.4, jumpAt: [67.5, 68.6] }, until: (s, A, B) => B.grounded && fy(B) < 11.05 && cx(B) > 69.5, t: 8 },
    { name: 'A 也踩箱子上来，B 拉一把', a: { to: 71, autoWall: true }, b: { to: 72.6 }, until: (s, A) => A.grounded && fy(A) < 11.05 && cx(A) > 69.3, t: 8 },
    { name: 'A 碰拉杆放桥，B 跳过拉杆（再碰一下桥就收回）', a: { to: 79.3 }, b: { to: 78.3, jumpAt: [76.3] }, until: (s, A, B) => s.gates.l.pressed && cx(B) > 78 && B.grounded, t: 10, cp: true },
    { name: '过桥，两人都跳过对面的拉杆', a: { to: 93, jumpAt: [89.3] }, b: { to: 92, jumpAt: [89.3] }, until: (s, A, B) => cx(B) > 91 && B.grounded, t: 10 },
    { name: 'A 把箱子推到压板上开门', a: pushTo(4, 101.9), b: follow(1.6), until: (s) => s.gates.e.pressed && bx(s, 4) >= 101.9, t: 10, cp: true },
    { name: '退后一点', a: { to: 99.5 }, b: { to: 98 }, until: (s, A) => near(A, 99.5, 0.25), t: 4 },
    { name: '跳过压板上的箱子，穿过门', a: { to: 112.6, jumpAt: [100.9] }, b: { to: 111, jumpAt: [100.9] }, until: (s, A, B) => cx(B) > 110.6 && B.grounded, t: 8 },
    { name: '走到渡口，等渡船靠岸', cp: true, a: (s) => bx(s, 5) < 118.6 ? { dir: 1 } : { hold: true }, b: follow(1.6), until: (s) => bx(s, 5) >= 118.6 && s.movers[0].u === 0 && s.movers[0].ph < 0.05, t: 20 },
    { name: 'A 把箱子推上渡船，两人也上船', a: (s, A) => bx(s, 5) < 120.4 ? { dir: 1 } : { to: 121.3 }, b: { to: 120.4 }, until: (s, A, B) => bx(s, 5) >= 120.4 && A.onMover === 0 && B.onMover === 0, t: 4 },
    { name: '坐船过河（船上不能跳）', a: (s, A) => ({ to: s.movers[0].x / 32 + 1.4 }), b: (s, A) => ({ to: s.movers[0].x / 32 + 0.5 }), until: (s) => s.movers[0].u >= 1, t: 6 },
    { name: '把箱子推下船，推到压板上开门', a: pushTo(5, 139.9), b: follow(1.6), until: (s) => s.gates.b.pressed && bx(s, 5) >= 139.9, t: 12, cp: true },
    { name: '退后一点', a: { to: 137.6 }, b: { to: 136.2 }, until: (s, A) => near(A, 137.6, 0.25), t: 4 },
    { name: '跳过压板上的箱子，穿过门到终点', a: { to: 149, jumpAt: [138.9] }, b: { to: 149, jumpAt: [138.9] }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // ───── 吊篮 ─────
  const cg = (s, i) => s.ext.cages[i];
  const inCage = (i, dx) => (s2) => ({ to: cg(s2, i).x / 32 + dx });
  S['吊篮'] = [
    { name: '两人走进吊篮，人齐了才开', a: { to: 19.6 }, b: { to: 17.4 }, until: (s) => cg(s, 0).go, t: 10, cp: true },
    { name: '坐吊篮过刺坑（站一层，别叠）', a: inCage(0, 4.6), b: inCage(0, 2.4), until: (s) => cg(s, 0).u >= 1, t: 15 },
    { name: '下篮，走进竖井吊篮', a: { to: 65.4 }, b: { to: 62.6 }, until: (s) => cg(s, 1).go, t: 12, cp: true },
    { name: '吊篮往上升（篮里不能跳）', a: inCage(1, 4.4), b: inCage(1, 1.6), until: (s) => cg(s, 1).u >= 1, t: 12 },
    { name: '出竖井', a: { to: 76 }, b: { to: 74 }, until: (s, A, B) => cx(B) > 71.5 && B.grounded && fy(B) < 11.05, t: 8, cp: true },
    { name: '跳进两个并排的吊篮，一边一人', a: { to: 99.8, jumpAt: [90.5] }, b: { to: 95.6, jumpAt: [90.5] }, until: (s) => cg(s, 2).go && cg(s, 3).go, t: 10 },
    { name: '两个吊篮一起下降', a: inCage(3, 1.8), b: inCage(2, 1.6), until: (s) => cg(s, 2).u >= 1 && cg(s, 3).u >= 1, t: 10 },
    { name: '爬上右边的台子', a: { to: 106, autoWall: true }, b: { to: 104, autoWall: true }, until: (s, A, B) => A.grounded && B.grounded && cx(B) > 102.4 && fy(B) < 20.05, t: 8, cp: true },
    { name: 'A 踩压板，柱子 1.5 秒后升起', a: { to: 114.5 }, b: { to: 113 }, until: (s) => s.ext.pillars[0].t > 0, t: 6 },
    { name: '两人都站到柱子右侧（正中上方有刺球）', a: { to: 120.6, autoWall: true }, b: { to: 120.6, autoWall: true }, until: (s, A, B) => A.onMover != null && B.onMover != null, t: 6 },
    { name: '柱子升到顶', a: { to: 120.6 }, b: { to: 120.6 }, until: (s) => s.ext.pillars[0].u >= 1, t: 8 },
    { name: '走上高台，跳过假地面到终点', a: { to: 148, jumpAt: [137.5] }, b: { to: 148, jumpAt: [137.5] }, until: (s) => s.phase === 'clear', t: 12 },
  ];
  // ───── 熔岩塔 ─────
  const on2 = (x1, x2, row) => (s, A, B) => onIsland(A, x1, x2, row) && onIsland(B, x1, x2, row);
  const on2at = (ax, bx, x1, x2, row) => (s, A, B) => on2(x1, x2, row)(s, A, B) && near(A, ax, 0.4) && near(B, bx, 0.5);
  S['熔岩塔'] = [
    { name: '跳上第一层', a: { to: 11.5, jumpAt: [6.4] }, b: { to: 10, jumpAt: [6.4] }, until: on2at(11.5, 10, 8, 15, 68), t: 8, cp: true },
    { name: '第二层', a: { to: 21, jumpAt: [14.5] }, b: { to: 19.4, jumpAt: [14.5] }, until: on2at(21, 19.4, 17, 25, 66), t: 8 },
    { name: '第三层（存档）', a: { to: 31, jumpAt: [24.5] }, b: { to: 29.4, jumpAt: [24.5] }, until: on2at(31, 29.4, 27, 36, 64), t: 8 },
    { name: '往左跳上碎砖，不停脚再跳上去', a: { to: 14.3, jumpAt: [27.5, 18.5] }, b: { to: 15.4, jumpAt: [27.5, 18.5] }, until: on2at(14.3, 15.4, 13.6, 16, 60), t: 10, cp: true },
    { name: '踩弹簧，往左落到落刺平台', a: (s, A) => (A.grounded && fy(A) > 59) ? { to: 13.5 } : { to: 7 }, b: (s, A, B) => (B.grounded && fy(B) > 59) ? { to: 13.5 } : { to: 9.5 }, until: on2(2, 13, 54), t: 8 },
    { name: '马上跳到右边（落刺 2 秒）', a: { to: 19.5, jumpAt: [11.5] }, b: { to: 18, jumpAt: [11.5] }, until: on2at(19.5, 18, 15, 23, 52), t: 6 },
    { name: '跳上火棍平台（不要在火棍下面跳）', a: { to: 30.5, jumpAt: [22.5] }, b: { to: 28.6, jumpAt: [22.5] }, until: on2at(30.5, 28.6, 24, 34, 50), t: 8, cp: true },
    { name: '往左跳回上一层', a: { to: 20.4, jumpAt: [24.7] }, b: { to: 21.8, jumpAt: [24.7] }, until: on2at(20.4, 21.8, 17, 24, 48), t: 8 },
    { name: 'A 顶开关：紫砖出现', a: (s) => s.ext.onoff === 0 ? { to: 20.4, jump: true } : { to: 20.4 }, b: { to: 22 }, until: (s, A) => s.ext.onoff === 1 && A.grounded, t: 4 },
    { name: '跳上紫砖', a: { to: 10, jumpAt: [17.5] }, b: { to: 11.6, jumpAt: [17.5] }, until: on2at(10, 11.6, 8, 15, 46), t: 8 },
    { name: '跳上左边小台', a: { to: 3.6, jumpAt: [8.5] }, b: { to: 5.2, jumpAt: [8.5] }, until: on2at(3.6, 5.2, 2, 7, 44), t: 8, cp: true },
    { name: 'A 顶开关：黄砖出现（熔岩猛涨）', a: (s) => s.ext.onoff === 1 ? { to: 4.5, jump: true } : { to: 4.5 }, b: { to: 3 }, until: (s, A) => s.ext.onoff === 0 && A.grounded, t: 4 },
    { name: '跳上黄砖', a: { to: 12.5, jumpAt: [6.5] }, b: { to: 11, jumpAt: [6.5] }, until: on2at(12.5, 11, 8, 16, 42), t: 8 },
    { name: '往右一层', a: { to: 22, jumpAt: [15.5] }, b: { to: 20.4, jumpAt: [15.5] }, until: on2at(22, 20.4, 18, 27, 40), t: 8 },
    { name: '再往右（存档）', a: { to: 32, jumpAt: [26.5] }, b: { to: 30.4, jumpAt: [26.5] }, until: on2at(32, 30.4, 28, 36, 38), t: 8, cp: true },
    { name: '往左回跳', a: { to: 21, jumpAt: [28.5] }, b: { to: 22.6, jumpAt: [28.5] }, until: on2at(21, 22.6, 16, 26, 36), t: 8 },
    { name: '再往左（左边弹簧是假的）', a: { to: 8.5, jumpAt: [16.5] }, b: { to: 10, jumpAt: [16.5] }, until: on2at(8.5, 10, 4, 14, 34), t: 8, cp: true },
    { name: '往右跳上弹簧台', a: { to: 19, jumpAt: [13.5] }, b: { to: 17.6, jumpAt: [13.5] }, until: on2at(19, 17.6, 16, 25, 32), t: 8 },
    { name: '踩右边弹簧，落到终点平台', a: (s, A) => (A.grounded && fy(A) > 31) ? { to: 24.5 } : { to: 33, autoWall: true }, b: (s, A, B) => (B.grounded && fy(B) > 31) ? { to: 24.5 } : { to: 34.5 }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // ───── 陷阱屋 ─────
  S['陷阱屋'] = [
    { name: 'A 在落刺前等 B 贴上来', a: { to: 9.4 }, b: { to: 9.0 }, until: (s, A, B) => near(A, 9.4, 0.3) && near(B, 9.0, 0.35), t: 6, cp: true },
    { name: '两人贴紧一起冲过落刺区（落刺 0.3 秒后掉）', a: { to: 25 }, b: { to: 24.5 }, until: (s, A, B) => cx(B) > 23 && B.grounded, t: 6 },
    { name: '跳过假存档旗（碰到它两边冒尖刺）', a: { to: 33, jumpAt: [26.6] }, b: { to: 32, jumpAt: [26.6] }, until: (s, A, B) => cx(B) > 31 && B.grounded, t: 8, cp: true },
    { name: '走到塌陷段前，等 B 跟紧', a: { to: 46.6 }, b: { to: 45.4 }, until: (s, A, B) => near(A, 46.6, 0.3) && cx(B) > 44.6, t: 10 },
    { name: '一起往前走（身后的地面塌了）', a: { to: 52 }, b: { to: 50.5 }, until: (s, A, B) => cx(B) > 49.5, t: 6, cp: true },
    { name: '冲过会压下来的天花板', a: { to: 70.5 }, b: { to: 69.3 }, until: (s, A, B) => cx(B) > 68 && B.grounded, t: 8, cp: true },
    { name: '跳过弹簧（上面是倒刺），A 站到墙根', a: { to: 77.3, jumpAt: [73.2] }, b: { to: 76, jumpAt: [73.2] }, until: (s, A, B) => near(A, 77.3, 0.2) && still(A) && cx(B) > 75.3 && B.grounded, t: 8 },
    { name: 'B 踩 A 的头', a: { to: 77.3 }, b: { to: 77.3, jumpAt: [76.4] }, until: (s, A, B) => B.stand === A.id || (B.grounded && fy(B) < 13.2), t: 4 },
    { name: 'B 翻上墙', a: { to: 77.3 }, b: { to: 79.5, jump: true }, until: (s, A, B) => B.grounded && fy(B) < 11.05 && cx(B) > 78.3, t: 4 },
    { name: 'B 往前走，把 A 拽上墙', a: { to: 80, autoWall: true }, b: { to: 82.6 }, until: (s, A) => A.grounded && fy(A) < 11.05 && cx(A) > 78.3, t: 6 },
    { name: '跳下墙；过第 88 格后尖刺墙从后面追来', a: { to: 92.4 }, b: { to: 91 }, until: (s, A, B) => cx(A) > 92 && B.grounded && fy(B) > 13.9, t: 8 },
    { name: '跳过碎砖坑', a: { to: 99.3, jumpAt: [92.5] }, b: { to: 98, jumpAt: [92.5] }, until: (s, A, B) => near(A, 99.3, 0.25) && cx(B) > 96.4 && B.grounded, t: 6 },
    { name: 'B 踩 A 的头', a: { to: 99.3 }, b: { to: 99.3, jumpAt: [98.3] }, until: (s, A, B) => B.stand === A.id || (B.grounded && fy(B) < 13.2), t: 4 },
    { name: 'B 翻上墙', a: { to: 99.3 }, b: { to: 101.5, jump: true }, until: (s, A, B) => B.grounded && fy(B) < 11.05 && cx(B) > 100.3, t: 4 },
    { name: 'B 往前走，把 A 拽上墙', a: { to: 102, autoWall: true }, b: { to: 104.4 }, until: (s, A) => A.grounded && fy(A) < 11.05 && cx(A) > 100.3, t: 6 },
    { name: '跳下墙，跳过第二个碎砖坑', a: { to: 114, jumpAt: [107.5] }, b: { to: 113, jumpAt: [107.5] }, until: (s, A, B) => cx(B) > 111.5 && B.grounded && fy(B) > 13.9, t: 8 },
    { name: '跳过看着像地面的假地面', a: { to: 126, jumpAt: [119.4] }, b: { to: 125, jumpAt: [119.4] }, until: (s, A, B) => cx(B) > 123.4 && B.grounded, t: 8, cp: true },
    { name: 'A 去碰终点……是假的', a: { to: 134.4 }, b: { to: 130.6 }, until: (s) => s.ext.cols.some(c => c.sign && c.s === 2), t: 8, cp: true },
    { name: 'B 拉住，把 A 拽回来', a: { to: 130.5, autoWall: true }, b: { to: 128 }, until: (s, A) => fy(A) <= 14.05 && cx(A) < 132.6 && A.grounded, t: 8 },
    { name: '退后助跑', a: { to: 129.5 }, b: { to: 127.5 }, until: (s, A) => near(A, 129.5, 0.25), t: 4 },
    { name: '跳过塌掉的坑', a: { to: 140, jumpAt: [132.5] }, b: { to: 139, jumpAt: [132.5] }, until: (s, A, B) => cx(B) > 136.5 && B.grounded, t: 8 },
    { name: '跳过最后的假地面，到真终点', a: { to: 158, jumpAt: [145.4] }, b: { to: 158, jumpAt: [145.4] }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // ───── 挤压 ─────
  const pph = (s, i) => { const o = s.ext.solids[i]; return ((s.time / o.period + o.phase) % 1 + 1) % 1; };
  const win = (i, a, b) => (s) => { const p = pph(s, i); return p >= a && p < b; };
  S['挤压'] = [
    { name: '在第一台活塞前等它抬起', a: { to: 12.6 }, b: { to: 11.5 }, until: win(1, 0.78, 0.82), t: 6, cp: true },
    { name: '冲过第一台，停在空档里', a: { to: 18.6 }, b: { to: 17.6 }, until: (s, A, B) => cx(B) > 17.15 && cx(A) > 17.6, t: 4 },
    { name: '等第二台抬起', a: { to: 18.6 }, b: { to: 17.6 }, until: win(2, 0.78, 0.82), t: 6 },
    { name: '冲过第二台', a: { to: 24.6 }, b: { to: 23.6 }, until: (s, A, B) => cx(B) > 23.15 && cx(A) > 23.6, t: 4 },
    { name: '等第三台抬起', a: { to: 24.6 }, b: { to: 23.6 }, until: win(3, 0.78, 0.82), t: 6 },
    { name: '冲过第三台', a: { to: 33 }, b: { to: 32 }, until: (s, A, B) => cx(B) > 29.5, t: 4, cp: true },
    { name: '在会顶起来的地板前等它落下（头顶是倒刺，不能跳）', a: { to: 40.2 }, b: { to: 39.3 }, until: win(4, 0.97, 1.0), t: 8 },
    { name: '趁地板没顶起来冲过去', a: { to: 50 }, b: { to: 49 }, until: (s, A, B) => cx(B) > 47.4, t: 4, cp: true },
    { name: '在渡口等船', a: { to: 57.4 }, b: { to: 56.3 }, until: (s) => s.movers[0].ph < 0.04, t: 12 },
    { name: '上船', a: { to: 61.2 }, b: { to: 59.6 }, until: (s, A, B) => A.onMover === 0 && B.onMover === 0, t: 3 },
    { name: '坐船过河（船上不能跳）', a: (s) => ({ to: s.movers[0].x / 32 + 3.2 }), b: (s) => ({ to: s.movers[0].x / 32 + 1.6 }), until: (s) => s.movers[0].u >= 1, t: 6 },
    { name: '下船', a: { to: 80 }, b: { to: 79 }, until: (s, A, B) => cx(B) > 76.5 && B.grounded, t: 5, cp: true },
    { name: '等活塞电梯落到底', a: { to: 82.6 }, b: { to: 81.6 }, until: win(5, 0.0, 0.04), t: 8 },
    { name: '站上电梯，一直往右顶着墙', a: { to: 91.5 }, b: { to: 90.4 }, until: (s, A, B) => cx(A) > 90 && cx(B) > 89.5 && fy(B) < 8.05 && B.grounded, t: 6, cp: true },
    { name: '等承重平台上方的活塞抬起', a: { to: 99.6 }, b: { to: 98.8 }, until: win(6, 0.84, 0.88), t: 8 },
    { name: '跳上承重平台冲过去', a: { to: 113, jumpAt: [100.4] }, b: { to: 112, jumpAt: [100.4] }, until: (s, A, B) => cx(B) > 109.4 && B.grounded && fy(B) < 6.05, t: 5, cp: true },
    { name: '下高台，走过会下压的走廊（别叠着）', a: { to: 140 }, b: { to: 139 }, until: (s, A, B) => cx(B) > 138.6 && B.grounded, t: 10, cp: true },
    { name: '跳过假地面到终点', a: { to: 149, jumpAt: [141.4] }, b: { to: 149, jumpAt: [141.4] }, until: (s) => s.phase === 'clear', t: 8 },
  ];
  if (typeof module !== 'undefined') module.exports = S; else root.LEVEL_SCRIPTS = S;
})(this);
