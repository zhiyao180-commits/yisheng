// 第 14–23 关的两人通关脚本（A 是绳子第一个人，B 是第二个）
(function (root) {
  const SB = typeof require !== 'undefined' ? require('./script_bot.js') : root.ScriptBot;
  const { cx, fy } = SB;
  const near = (p, x, tol = 0.3) => Math.abs(cx(p) - x) < tol;
  const still = (p) => p.grounded && Math.abs(p.vx) < 5;
  const onIsland = (p, x1, x2, row) => p.grounded && cx(p) > x1 && cx(p) < x2 && Math.abs(fy(p) - row) < 0.06;
  const both = (x1, x2, row) => (s, A, B) => onIsland(A, x1, x2, row) && onIsland(B, x1, x2, row);
  // 叠罗汉翻墙：A 站墙根，B 踩头上墙，再把 A 拽上去
  const climb = (wallX, baseRow, topRow, aStand, past) => [
    { name: 'B 踩 A 的头', a: { to: aStand }, b: { to: aStand, jumpAt: [aStand - 1] }, until: (s, A, B) => B.stand === A.id || (B.grounded && fy(B) < baseRow - 0.8), t: 4 },
    { name: 'B 翻上墙', a: { to: aStand }, b: { to: wallX + 1.5, jump: true }, until: (s, A, B) => B.grounded && fy(B) <= topRow + 0.05 && cx(B) > wallX + 0.3, t: 4 },
    { name: 'B 往前走，把 A 拽上墙', a: { to: wallX + 1, autoWall: true }, b: { to: past }, until: (s, A) => A.grounded && fy(A) <= topRow + 0.05 && cx(A) > wallX + 0.3, t: 6 },
  ];
  const S = {};
  S['身后塌陷'] = [
    { name: '出发：身后的地开始塌，一路跳过碎砖', a: { to: 51, jumpAt: [16.5, 25.5, 33.4, 38.5] }, b: { to: 49.6, jumpAt: [16.5, 25.5, 33.4, 38.5] }, until: (s, A, B) => cx(B) > 49 && B.grounded, t: 14, cp: true },
    { name: '矮走廊里不跳，出来后跳过假存档旗', a: { to: 67.5, jumpAt: [59.4] }, b: { to: 66.3, jumpAt: [59.4] }, until: (s, A, B) => cx(B) > 66 && B.grounded && fy(B) < 14.05, t: 8 },
    { name: '第二段塌陷开始，跳碎砖台阶', a: { to: 99.3, jumpAt: [70.5, 75.5, 80.5, 85.6, 90.5] }, b: { to: 97.8, jumpAt: [70.5, 75.5, 80.5, 85.6, 90.5] }, until: (s, A, B) => near(A, 99.3, 0.25) && still(A) && cx(B) > 96.5 && B.grounded, t: 14, cp: true },
    ...climb(100, 14, 11, 99.3, 104.4),
    { name: '冲过塌桥：A 先下桥，B 掉下去被拽上来', a: { to: 125, autoWall: true }, b: { to: 124, autoWall: true }, until: (s, A, B) => cx(B) > 122 && B.grounded && fy(B) < 14.05, t: 10 },
    { name: '跳过假终点的旗杆', a: { to: 148, jumpAt: [131.6] }, b: { to: 146.6, jumpAt: [131.6] }, until: (s, A, B) => cx(B) > 145 && B.grounded, t: 10 },
    { name: '跳过最后三块碎砖，到终点', a: { to: 174, jumpAt: [150.5, 156.5, 162.5] }, b: { to: 174, jumpAt: [150.5, 156.5, 162.5] }, until: (s) => s.phase === 'clear', t: 12 },
  ];
  S['双轨'] = (() => {
    const st = [
      { name: 'A 上台阶到上轨，B 走到下轨起点', a: { to: 19.3, jumpAt: [9.6, 12.4] }, b: { to: 18.6 }, until: (s, A, B) => onIsland(A, 14, 20, 11) && near(A, 19.3, 0.3) && onIsland(B, 17, 20, 14), t: 8, cp: true },
    ];
    for (let k = 0; k < 20; k++) {
      const x = 20 + 4 * k, want = k % 2 ? 0 : 1;   // A 顶完开关后应处的状态
      st.push({ name: `第 ${k + 1} 格：B 走下轨段`, a: { to: x + 0.5 }, b: { to: x + 2.5 }, until: (s, A, B) => onIsland(B, x + 2, x + 4, 14) && near(B, x + 2.5, 0.35) && onIsland(A, x - 1, x + 2, 11), t: 6 });
      st.push({ name: `第 ${k + 1} 格：A 顶开关`, a: (s) => s.ext.onoff !== want ? { to: x + 0.5, jump: true } : { to: x + 0.5 }, b: { to: x + 2.5 }, until: (s, A) => s.ext.onoff === want && A.grounded, t: 4 });
      st.push({ name: `第 ${k + 1} 格：A 走上轨段`, a: { to: x + 4.5 }, b: { to: x + 2.5 }, until: (s, A) => onIsland(A, x + 4, x + 6, 11) && near(A, x + 4.5, 0.35), t: 6 });
    }
    st.push({ name: 'A 再顶一次开关，让 B 头顶的上轨段消失', a: (s) => s.ext.onoff !== 1 ? { to: 100.5, jump: true } : { to: 100.5 }, b: { to: 99 }, until: (s, A) => s.ext.onoff === 1 && A.grounded, t: 4 });
    st.push({ name: 'A 往前走，把 B 拉上墙', a: { to: 110 }, b: { to: 105, autoWall: true }, until: (s, A, B) => B.grounded && fy(B) <= 11.05 && cx(B) > 100.3, t: 10 });
    st.push({ name: '到终点', a: { to: 128 }, b: { to: 127 }, until: (s) => s.phase === 'clear', t: 10 });
    return st;
  })();
  S['三口井'] = [
    { name: 'A 站在碎砖外当绳桩，B 下第一口井拿钥匙', a: { to: 18.3 }, b: { to: 21.5 }, until: (s, A, B) => s.key && s.key.carrier === B.id, t: 12, cp: true },
    { name: 'A 往回拉，B 爬出井', a: { to: 12 }, b: { to: 17, autoWall: true }, until: (s, A, B) => fy(B) <= 10.05 && cx(B) < 19 && B.grounded, t: 8 },
    { name: '等井口碎砖长回来，退后助跑', a: { to: 13 }, b: { to: 11.5 }, until: (s, A, B, t) => t > 3.8, t: 5 },
    { name: '一起跳过第一口井，开门', a: { to: 46, jumpAt: [19.3] }, b: { to: 44.6, jumpAt: [19.3] }, until: (s, A, B) => s.doorOpen && cx(B) > 44, t: 12 },
    { name: 'A 停在石板外，B 下第二口井（石板开始压）', a: { to: 48.5 }, b: { to: 50.6 }, until: (s, A, B) => s.ext.keys.some(k => k.hx < 60 * 32 && k.carrier === B.id), t: 12, cp: true },
    { name: '等石板升回去', a: { to: 48.5 }, b: { to: 50.6 }, until: (s) => { const c = s.ext.solids.find(o => o.kind === 'crush'); return c.s === 3 && c.y + c.h < 8.5 * 32; }, t: 14 },
    { name: 'A 往左拉，B 爬出井', a: { to: 44 }, b: { to: 47, autoWall: true }, until: (s, A, B) => fy(B) <= 10.05 && cx(B) < 49.5 && B.grounded, t: 8 },
    { name: '退后助跑，一起跳过第二口井', a: { to: 58, jumpAt: [49.4] }, b: { to: 56.6, jumpAt: [49.4] }, until: (s, A, B) => cx(B) > 55 && B.grounded && fy(B) <= 10.05, t: 10 },
    { name: '开第二把锁', a: { to: 72 }, b: { to: 70 }, until: (s, A, B) => s.ext.locks[0].open && cx(B) > 67, t: 10 },
    { name: 'B 退后，A 走到前面', a: { to: 79.3 }, b: { to: 77.5 }, until: (s, A, B) => near(A, 79.3, 0.3) && cx(B) < 78.2, t: 8 },
    { name: 'A 跳过弹出尖刺和第三口井，站到刺和井之间', a: { to: 87.6, jumpAt: [80.3, 83.6] }, b: { to: 82.6, jumpAt: [80.3] }, until: (s, A, B) => A.grounded && near(A, 87.6, 0.3) && fy(A) <= 10.05 && B.grounded && cx(B) > 81.8, t: 10, cp: true },
    { name: 'B 下第三口井拿钥匙', a: { to: 87.6 }, b: { to: 85 }, until: (s, A, B) => s.ext.keys.some(k => k.hx > 80 * 32 && k.carrier === B.id), t: 8 },
    { name: 'A 越过尖刺往右拉，B 爬出井停在刺前', a: { to: 94 }, b: { to: 88.8, autoWall: true }, until: (s, A, B) => B.grounded && fy(B) <= 10.05 && cx(B) > 87.5, t: 10 },
    { name: '一起往前走', a: { to: 95 }, b: { to: 93 }, until: (s, A, B) => cx(B) > 90.5 && B.grounded && fy(B) <= 10.05, t: 8 },
    { name: '开第三把锁，到存档旗', a: { to: 109 }, b: { to: 108 }, until: (s, A, B) => s.ext.locks[1].open && cx(B) > 107, t: 10 },
    { name: '跑过碎砖桥（后面的人掉下去就被拽上来）', a: { to: 133.6, autoWall: true }, b: { to: 134.3, autoWall: true }, until: (s, A, B) => A.grounded && B.grounded && fy(A) <= 10.05 && fy(B) <= 10.05 && cx(A) > 130.5 && cx(B) > 130.5, t: 12, cp: true },
    { name: 'A 站到台子下', a: { to: 134.3 }, b: { to: 132.6 }, until: (s, A, B) => near(A, 134.3, 0.25) && still(A) && near(B, 132.6, 0.4), t: 6 },
    ...climb(135, 10, 7, 134.3, 139.4),
    { name: '下台子，B 去碰终点……是假的', a: { to: 143.4 }, b: { to: 147.4 }, until: (s) => s.ext.cols.some(c => c.sign && c.s === 2), t: 10 },
    { name: 'A 拉住，把 B 拽回来', a: { to: 141 }, b: { to: 144, autoWall: true }, until: (s, A, B) => fy(B) <= 10.05 && cx(B) < 145.6 && B.grounded, t: 8 },
    { name: '退后助跑', a: { to: 140.6 }, b: { to: 142.2 }, until: (s, A, B) => near(B, 142.2, 0.3) && near(A, 140.6, 0.4), t: 5 },
    { name: '一起跳过塌掉的坑', a: { to: 153, jumpAt: [145.4] }, b: { to: 154, jumpAt: [145.4] }, until: (s, A, B) => cx(A) > 150 && A.grounded && fy(A) <= 10.05, t: 8 },
    { name: 'A 站到第二个台子下', a: { to: 159.3 }, b: { to: 158 }, until: (s, A, B) => near(A, 159.3, 0.25) && still(A) && cx(B) > 156.5, t: 8 },
    ...climb(160, 10, 7, 159.3, 164.4),
    { name: '到终点', a: { to: 173 }, b: { to: 173 }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  const box = (s, i) => s.ext.boxes.slice().sort((p, q) => p.x0 - q.x0)[i];
  const bx = (b) => (b.x + b.w / 2) / 32, byr = (b) => (b.y + b.h) / 32;
  S['推箱华容道'] = [
    { name: '上台阶，走到 29 号洞上方', a: { to: 26, jumpAt: [9.4, 11.6] }, b: { to: 24.6, jumpAt: [9.4, 11.6] }, until: (s, A, B) => cx(B) > 24 && fy(B) <= 10.05 && B.grounded, t: 10, cp: true },
    { name: '从 29 号洞跳下，落在两个箱子中间', a: { to: 29.5 }, b: { to: 29.5 }, until: (s, A, B) => fy(A) >= 13.95 && fy(B) >= 13.95 && A.grounded && B.grounded, t: 8 },
    { name: '往左推箱子，推进一格深的坑当桥', a: { to: 20.6 }, b: { to: 22 }, until: (s) => byr(box(s, 0)) > 14.9, t: 10 },
    { name: '回头跳过右边的箱子', a: { to: 32, jumpAt: [29.2] }, b: { to: 32.6, jumpAt: [29.2] }, until: (s, A, B) => cx(A) > 31.4 && cx(B) > 31.4 && A.grounded && B.grounded && fy(A) >= 13.95, t: 8 },
    { name: '把右边的箱子推过桥、推上压板', a: { to: 17.5 }, b: { to: 19 }, until: (s) => s.gates.i && s.gates.i.pressed, t: 12 },
        { name: '跳上悬台', a: { to: 46.5, jumpAt: [43.2] }, b: { to: 45.2, jumpAt: [43.2] }, until: (s, A, B) => onIsland(A, 44, 51, 12) && onIsland(B, 44, 51, 12), t: 8 },
    { name: '把台上的箱子推下去', a: { to: 50.85 }, b: { to: 49.2 }, until: (s) => byr(box(s, 2)) > 13.95, t: 8 },
    { name: '从悬台左边下去，从台下走到箱子左边', a: (s, A) => (fy(A) < 12.5 ? { to: 42.8 } : { to: 49.6 }), b: (s, A, B) => (fy(B) < 12.5 ? { to: 42.8 } : { to: 48.2 }), until: (s, A, B) => A.grounded && fy(A) >= 13.95 && cx(A) < 50.2 && B.grounded && fy(B) >= 13.95, t: 8 },
    { name: '把箱子推到墙脚', a: { to: 52.2 }, b: { to: 50.6 }, until: (s) => bx(box(s, 2)) > 52.4, t: 8 },
    { name: 'A 退到悬台外', a: { to: 51.45 }, b: { to: 49.8 }, until: (s, A) => near(A, 51.5, 0.2) && still(A), t: 4 },
    { name: 'A 站上箱子', a: (s, A) => (A.grounded && fy(A) > 13.5 ? { to: 52.3, jump: true } : { to: 52.3 }), b: { to: 50.4 }, until: (s, A) => A.grounded && fy(A) < 13.1 && near(A, 52.3, 0.35), t: 6 },
    ...climb(53, 13, 10, 52.3, 58),
    { name: '沿上层走廊走到 67 号洞', a: { to: 66.4 }, b: { to: 64.6 }, until: (s, A, B) => cx(B) > 64 && fy(B) <= 10.05, t: 10, cp: true },
    { name: '从 67 号洞跳下，落在两个箱子中间', a: { to: 67.5 }, b: { to: 67.5 }, until: (s, A, B) => fy(A) >= 13 && fy(B) >= 13 && A.grounded && B.grounded, t: 8 },
    { name: '把右边的箱子推上左压板', a: { to: 70.3 }, b: { to: 69 }, until: (s) => s.gates.m && s.gates.m.pressed, t: 8 },
    { name: '跳过压板上的箱子，走到下一个箱子左边', a: { to: 75.3, jumpAt: [69.9] }, b: { to: 73.8, jumpAt: [69.9] }, until: (s, A, B) => near(A, 75.3, 0.3) && A.grounded && fy(A) >= 13.95 && cx(B) > 72.3 && B.grounded, t: 8 },
    { name: '把箱子推上右压板', a: { to: 85.3 }, b: { to: 84 }, until: (s) => s.gates.n && s.gates.n.pressed, t: 10 },
    { name: '两道闸门都开了，到终点', a: { to: 120, jumpAt: [85.9] }, b: { to: 119, jumpAt: [85.9] }, until: (s) => s.phase === 'clear', t: 14 },
  ];
  S['人数天平'] = [
    { name: '把箱子推上左边天平的第一格（人别踩上去）', a: { to: 16.45 }, b: { to: 15 }, until: (s, A) => s.gates.q.count === 1 && near(A, 16.45, 0.15), t: 10, cp: true },
    { name: '退后助跑', a: { to: 13.6 }, b: { to: 12.2 }, until: (s, A) => near(A, 13.6, 0.3), t: 4 },
    { name: '跳过箱子和空着的那格，两人站上右边天平', a: { to: 23.2, jumpAt: [16.2] }, b: { to: 22.3, jumpAt: [16.2] }, until: (s) => s.gates.q.pressed && s.gates.r.pressed, t: 8 },
    { name: '两道门开了，过去', a: { to: 39 }, b: { to: 37.6 }, until: (s, A, B) => cx(B) > 37 && B.grounded, t: 8 },
    { name: '走到坑边', a: { to: 46.6 }, b: { to: 45.3 }, until: (s, A, B) => near(A, 46.6, 0.3) && cx(B) > 44.7, t: 6, cp: true },
    { name: 'B 先跳上第一块', a: { to: 46.4 }, b: { to: 50.5, jumpAt: [47.2] }, until: (s, A, B) => B.grounded && near(B, 50.5, 0.3) && fy(B) <= 14.05, t: 6 },
    { name: 'B 跳过中间那块，落在第三块', a: { to: 47.3 }, b: { to: 52.5, jumpAt: [50.6] }, until: (s, A, B) => B.grounded && near(B, 52.5, 0.3) && fy(B) <= 14.05, t: 6 },
    { name: 'A 跳上第一块', a: { to: 50.4, jumpAt: [47.4] }, b: { to: 52.5 }, until: (s) => s.gates.i.pressed && s.gates.n.pressed && s.gates.m.pressed, t: 6 },
    { name: '门开了，跳过去', a: { to: 70, jumpAt: [50.2] }, b: { to: 69, jumpAt: [52.6] }, until: (s, A, B) => cx(A) > 66.5 && cx(B) > 66.5 && A.grounded && B.grounded, t: 8 },
    { name: '跳上台阶和承重台，两人站上台上的天平', a: { to: 85.2, jumpAt: [77.3, 81.0] }, b: { to: 84.4, jumpAt: [77.3, 81.0] }, until: (s) => s.gates.b.pressed, t: 10, cp: true },
    { name: '门开了，过去', a: { to: 103 }, b: { to: 101.6 }, until: (s, A, B) => cx(B) > 100 && B.grounded, t: 8 },
    { name: '把箱子推上最后一块天平的右格，A 站左格', a: { to: 112.45 }, b: { to: 110.6 }, until: (s, A) => near(A, 112.45, 0.15) && still(A), t: 8 },
    { name: 'B 跳到 A 头上', a: { to: 112.45 }, b: { to: 112.45, jumpAt: [111.4] }, until: (s) => s.gates.j.pressed, t: 6 },
    { name: '到终点', a: { to: 136 }, b: { to: 136 }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // 一格一格跳：A 跳到下一块的同时 B 跳到 A 刚离开的那块
  // 一格一格跳：B 先跳到 A 站的那块（两人挤一块），A 再跳下一块——这样绳子永远够长
  const hops = (path, label) => {
    const st = [];
    for (let k = 0; k + 1 < path.length; k++) {
      const [ax0, ar] = path[k], [ax1, ar1] = path[k + 1];
      const pb = k > 0 ? path[k - 1] : null;
      if (pb) st.push({ name: `${label}：B 跳到第 ${k} 块`, a: { to: ax0 + (ax1 > ax0 ? 1.45 : 0.55) }, b: { to: ax0 + (ax1 > ax0 ? 0.55 : 1.45), jumpAt: [ax0 > pb[0] ? pb[0] + 1.6 : pb[0] + 0.15] }, until: (s, A, B) => onIsland(B, ax0, ax0 + 2, ar) && onIsland(A, ax0, ax0 + 2, ar), t: 6 });
      const ja = ax1 > ax0 ? ax0 + 1.6 : ax0 + 0.4;
      st.push({ name: `${label}：A 跳到第 ${k + 1} 块`, a: { to: ax1 + 1, jumpAt: [ja] }, b: { to: ax0 + (ax1 > ax0 ? 0.55 : 1.45) }, until: (s, A) => onIsland(A, ax1, ax1 + 2, ar1), t: 6 });
    }
    return st;
  };
  S['一次性地砖'] = [
    { name: '走到起点边上', a: { to: 6.6 }, b: { to: 5.2 }, until: (s, A, B) => near(A, 6.6, 0.3) && cx(B) > 4.6, t: 6, cp: true },
    ...hops([[5.6, 14], [9, 14], [13, 12], [17, 10], [21, 12], [25, 10], [29, 12], [25, 14], [29, 16], [33, 14], [37, 12], [41, 10], [45, 12]], '砖阵'),
    { name: 'B 也跳上岸', a: { to: 48 }, b: { to: 46.4, jumpAt: [42.6] }, until: (s, A, B) => onIsland(B, 45, 53, 12), t: 6 },
    { name: '三道门开了，到存档旗', a: { to: 60 }, b: { to: 58.6 }, until: (s, A, B) => s.gates.m.pressed && s.gates.n.pressed && s.gates.q.pressed && cx(B) > 58, t: 10 },
    { name: '一起走过一次性桥，A 跳上对岸', a: { to: 77.3, jumpAt: [60.6, 73.4] }, b: { to: 72.6, jumpAt: [60.6] }, until: (s, A, B) => A.grounded && cx(A) > 76.5 && fy(A) <= 14.05 && onIsland(B, 64, 74, 14), t: 10, cp: true },
    { name: 'B 从桥头吊下去踩柱子上的压板', a: { to: 77.3 }, b: { to: 74.8 }, until: (s) => s.gates.r.pressed, t: 8 },
    { name: 'A 往右拉，B 爬上岸', a: { to: 84 }, b: { to: 80, autoWall: true }, until: (s, A, B) => cx(B) > 76.3 && B.grounded && fy(B) <= 14.05, t: 10 },
    { name: '到第二面存档旗', a: { to: 87 }, b: { to: 85.6 }, until: (s, A, B) => cx(B) > 85.2, t: 8 },
    { name: '走到岸边', a: { to: 89.6 }, b: { to: 88.2 }, until: (s, A, B) => near(A, 89.6, 0.3) && cx(B) > 87.6, t: 6 },
    ...hops([[89.1, 14], [93, 12], [97, 10], [101, 12]], '压顶下'),
    { name: 'B 也跳到第 3 块，等压顶升起来', a: { to: 102.45 }, b: { to: 101.55, jumpAt: [98.6] }, until: (s, A, B) => { const c = s.ext.solids.find(o => o.kind === 'crush'); return onIsland(B, 101, 103, 12) && c.s === 3 && c.y + c.h < 8.6 * 32; }, t: 14 },
    ...hops([[101, 12], [105, 10], [109, 12], [113, 14]], '压顶下').slice(0),
    { name: '到终点', a: { to: 136 }, b: { to: 136, jumpAt: [110.6] }, until: (s) => s.phase === 'clear', t: 10 },
  ];
  // 竖版爬台：ls 是一串 [x1, x2, 行]。每层：B 先跳到 A 所在的这一层，A 再跳上下一层。
  // fast 里的层是碎砖，不能停：两人一口气跳过它，直接到再上一层
  const ledges = (ls, label, extra = {}, fast = []) => {
    const st = [];
    const jump = (from, to) => { const d = to[0] > from[0] ? 1 : -1; const gap = d > 0 ? to[0] - from[1] - 1 : from[0] - to[1] - 1; const e = gap <= 0 ? 1.0 : 0.35; return { d, at: d > 0 ? from[1] + 1 - e : from[0] + e, land: d > 0 ? to[0] + 1.4 : to[1] - 0.4 }; };
    const stand = (cur, nxt) => { const d = nxt[0] > cur[0] ? 1 : -1; const w = cur[1] - cur[0]; const r = Math.min(1.4, w * 0.25); return { a: d > 0 ? cur[1] + 0.45 - r : cur[0] + 0.55 + r, b: d > 0 ? cur[1] - 0.7 - r : cur[0] + 1.7 + r }; };
    let bOn = 0;   // B 当前所在层
    for (let k = 0; k + 1 < ls.length; k++) {
      const cur = ls[k];
      if (fast.includes(k + 1) && k + 2 < ls.length) {
        const mid = ls[k + 1], nxt = ls[k + 2], j1 = jump(cur, mid), j2 = jump(mid, nxt), sd = stand(nxt, ls[k + 3] || nxt);
        const sc = stand(cur, mid);
        if (bOn < k) { const j0 = jump(ls[k - 1], cur); st.push({ name: `${label}：B 跳上第 ${k} 层`, a: { to: sc.a }, b: { to: sc.b, jumpAt: [j0.at] }, until: (s, A, B) => onIsland(B, cur[0], cur[1] + 1, cur[2]) && Math.abs(cx(B) - sc.b) < 0.7 && Math.abs(cx(A) - sc.a) < 0.4, t: 6 }); }
        else st.push({ name: `${label}：退到起跳点`, a: { to: sc.a }, b: { to: sc.b }, until: (s, A, B) => Math.abs(cx(A) - sc.a) < 0.35 && Math.abs(cx(B) - sc.b) < 0.7 && A.grounded && B.grounded, t: 6 });
        st.push({ name: `${label}：两人一口气跳过第 ${k + 1} 层碎砖`, a: { to: sd.a, jumpAt: [j1.at, j2.at] }, b: { to: sd.b, jumpAt: [j1.at, j2.at] }, until: (s, A, B) => onIsland(A, nxt[0], nxt[1] + 1, nxt[2]) && onIsland(B, nxt[0], nxt[1] + 1, nxt[2]), t: 8 });
        bOn = k + 2; k++; continue;
      }
      const nxt = ls[k + 1], j1 = jump(cur, nxt), sc = stand(cur, nxt);
      if (bOn < k) {
        const j0 = jump(ls[k - 1], cur);
        st.push({ name: `${label}：B 跳上第 ${k} 层`, a: { to: sc.a }, b: { to: sc.b, jumpAt: [j0.at] }, until: (s, A, B) => onIsland(B, cur[0], cur[1] + 1, cur[2]) && onIsland(A, cur[0], cur[1] + 1, cur[2]) && Math.abs(cx(B) - sc.b) < 0.7, t: 6 });
        bOn = k;
      } else st.push({ name: `${label}：走到边上`, a: { to: sc.a }, b: { to: sc.b }, until: (s, A, B) => Math.abs(cx(A) - sc.a) < 0.35 && A.grounded && B.grounded && Math.abs(cx(B) - sc.b) < 0.7, t: 6 });
      if (extra['pre' + k]) st.push(extra['pre' + k]);
      const bEdge = j1.d > 0 ? cur[1] + 0.3 : cur[0] + 0.7;   // A 起跳后 B 跟到边上，绳子别拽住 A
      st.push({ name: `${label}：A 跳上第 ${k + 1} 层`, a: { to: j1.land, jumpAt: [j1.at] }, b: { to: bEdge }, until: (s, A) => onIsland(A, nxt[0], nxt[1] + 1, nxt[2]), t: 6 });
    }
    const last = ls[ls.length - 1], prev = ls[ls.length - 2];
    if (bOn < ls.length - 1) { const jl = jump(prev, last); st.push({ name: `${label}：B 跳上最后一层`, a: { to: jl.land + (jl.d > 0 ? 1.2 : -1.2) }, b: { to: jl.land, jumpAt: [jl.at] }, until: (s, A, B) => onIsland(B, last[0], last[1] + 1, last[2]), t: 6 }); }
    return st;
  };
  const sw = (x, want, bx) => ({ name: '顶开关（熔岩猛涨）', a: (s, A) => s.ext.onoff !== want && Math.abs(cx(A) - x) < 0.3 && still(A) ? { to: x, jump: true } : { to: x }, b: { to: bx }, until: (s, A) => s.ext.onoff === want && A.grounded, t: 6 });
  const A_ = [4, 11], B_ = [14, 21], C_ = [24, 31];
  const lv = (z, r) => [z[0], z[1], r];
  const mark = (st, names) => st.map(x => names.includes(x.name) ? Object.assign({}, x, { cp: true }) : x);
  S['熔岩竖井'] = mark([
    ...ledges([[0, 2, 90], lv(A_, 88), lv(B_, 86), lv(C_, 84), lv(B_, 82), lv(A_, 80), lv(B_, 78), lv(C_, 76), lv(B_, 74), lv(A_, 72), lv(B_, 70), lv(C_, 68), lv(B_, 66), lv(A_, 64), lv(B_, 62), [22, 25, 60]], '下半段', {
      pre7: sw(31.4, 1, 28.6), pre9: sw(4.5, 0, 7.4),
    }, [2, 4, 12]),
    { name: '两人都进电梯（靠右站），等它升到顶', a: { to: 24.8 }, b: { to: 23.6 }, until: (s) => s.ext.cages[0].u >= 1, t: 12 },
    ...ledges([[22, 25, 52], lv(B_, 50), lv(A_, 48), lv(B_, 46), lv(C_, 44), lv(B_, 42), lv(A_, 40), lv(B_, 38), lv(C_, 36), lv(B_, 34), lv(C_, 32), lv(B_, 30), [24, 33, 28]], '上半段', {
      pre2: sw(4.5, 1, 7.4), pre4: sw(31.4, 0, 28.6),
    }, [1, 7]),
    { name: '到终点', a: { to: 32.8 }, b: { to: 32 }, until: (s) => s.phase === 'clear', t: 8 },
  ], ['下半段：两人一口气跳过第 4 层碎砖', '下半段：B 跳上第 11 层', '上半段：B 跳上第 4 层']);
  S['幻象'] = [
    { name: '走过“实地”：A 一过去身后就塌，B 被拽上来', a: { to: 27.5, autoWall: true }, b: { to: 26.2, autoWall: true }, until: (s, A, B) => cx(B) > 23.5 && B.grounded && fy(B) <= 14.05, t: 10, cp: true },
    { name: '跳过假存档旗的旗杆，到真存档旗', a: { to: 41, jumpAt: [30.3] }, b: { to: 39.8, jumpAt: [30.3] }, until: (s, A, B) => cx(B) > 39.4 && B.grounded, t: 8 },
    { name: '两人贴紧冲过落刺区', a: { to: 46.6 }, b: { to: 46.0 }, until: (s, A, B) => near(A, 46.6, 0.3) && near(B, 46.0, 0.35), t: 6, cp: true },
    { name: '冲！', a: { to: 64.6 }, b: { to: 64.0 }, until: (s, A, B) => cx(B) > 62 && B.grounded, t: 6 },
    { name: '跳上坑中间的小台', a: { to: 69.6, jumpAt: [65.6] }, b: { to: 64.6 }, until: (s, A) => onIsland(A, 68, 71, 12), t: 6 },
    { name: 'B 也跳上小台', a: { to: 70.4 }, b: { to: 69.2, jumpAt: [65.6] }, until: (s, A, B) => onIsland(B, 68, 71, 12), t: 6 },
    { name: '跳过去', a: { to: 76, jumpAt: [70.6] }, b: { to: 75, jumpAt: [70.6] }, until: (s, A, B) => cx(B) > 73.5 && B.grounded && fy(B) <= 14.05, t: 8 },
    { name: '走近会提前塌的地面（它先塌了）', a: { to: 78.8 }, b: { to: 77.4 }, until: (s) => s.ext.cols.some(c => c.trig === 78 && c.s >= 1), t: 6 },
    { name: '退后助跑', a: { to: 76.6 }, b: { to: 75.4 }, until: (s, A) => near(A, 76.6, 0.3), t: 4 },
    { name: '跳过塌掉的坑', a: { to: 86, jumpAt: [79.4] }, b: { to: 85, jumpAt: [79.4] }, until: (s, A, B) => cx(B) > 83.5 && B.grounded && fy(B) <= 14.05, t: 8 },
    { name: '连跳两面假存档旗，到真存档旗', a: { to: 109, jumpAt: [93.3, 99.3] }, b: { to: 107.8, jumpAt: [93.3, 99.3] }, until: (s, A, B) => cx(B) > 107.4 && B.grounded, t: 10 },
    { name: 'A 去碰终点……是假的，全队掉进下面', a: { to: 124.4 }, b: { to: 122 }, until: (s, A, B) => A.grounded && B.grounded && fy(A) > 26.5 && fy(B) > 26.5, t: 10, cp: true },
    { name: '坑底是隧道：跳过三排地刺，到真终点', a: { to: 170, jumpAt: [134.2, 146.2, 158.2] }, b: { to: 169, jumpAt: [134.2, 146.2, 158.2] }, until: (s) => s.phase === 'clear', t: 14 },
  ];
  S['熄灯'] = [
    { name: '黑暗里往前走，跳过两个看不见的坑', a: { to: 53, jumpAt: [20.4, 40.4] }, b: { to: 51.6, jumpAt: [20.4, 40.4] }, until: (s, A, B) => cx(B) > 51 && B.grounded, t: 14, cp: true },
    { name: '矮走廊：只在没顶的地方跳过刺球', a: { to: 79, jumpAt: [59.4, 66.4] }, b: { to: 77.8, jumpAt: [59.4, 66.4] }, until: (s, A, B) => cx(B) > 77 && B.grounded, t: 12 },
    { name: '到存档旗，走到坑边', a: { to: 85.3 }, b: { to: 84 }, until: (s, A, B) => near(A, 85.3, 0.3) && cx(B) > 83.4, t: 8, cp: true },
    { name: '跳上坑中间的小台，再跳过去（躲火棍）', a: { to: 96, jumpAt: [85.6, 90.6] }, b: { to: 95, jumpAt: [85.6, 90.6] }, until: (s, A, B) => cx(B) > 93.5 && B.grounded && fy(B) <= 14.05, t: 10 },
    { name: '穿过活塞和火棍，到存档旗', a: { to: 125 }, b: { to: 124 }, until: (s, A, B) => cx(B) > 123.6 && B.grounded, t: 14 },
    { name: '追刺开始：跳过台子、坑、台子，到终点', a: { to: 169, jumpAt: [131.4, 139.4, 155.4] }, b: { to: 169, jumpAt: [131.4, 139.4, 155.4] }, until: (s) => s.phase === 'clear', t: 14 },
  ];
  const swHit = (x, want, ax, bx) => ({ name: '顶开关', a: (s, A) => s.ext.onoff !== want && Math.abs(cx(A) - x) < 0.3 && still(A) ? { to: x, jump: true } : { to: x }, b: { to: bx }, until: (s, A, B) => s.ext.onoff === want && A.grounded && B.grounded, t: 6 });
  S['一绳到底'] = [
    { name: 'A 当绳桩，B 下井拿钥匙', a: { to: 12.3 }, b: { to: 15.5 }, until: (s, A, B) => s.key && s.key.carrier === B.id, t: 12, cp: true },
    { name: 'A 往回拉，B 爬出井', a: { to: 7 }, b: { to: 12, autoWall: true }, until: (s, A, B) => fy(B) <= 16.05 && cx(B) < 13 && B.grounded, t: 8 },
    { name: '等井口碎砖长回来，退后助跑', a: { to: 8 }, b: { to: 6.5 }, until: (s, A, B, t) => t > 3.8, t: 5 },
    { name: '跳过井，开门，走到开关桥前', a: { to: 33.3, jumpAt: [13.4] }, b: { to: 32, jumpAt: [13.4] }, until: (s, A, B) => s.doorOpen && near(A, 33.3, 0.3) && cx(B) > 31.4, t: 12 },
    { name: '走过黄砖，到第一个安全岛', a: { to: 40.5 }, b: { to: 39.4 }, until: (s, A, B) => onIsland(A, 39, 42, 16) && onIsland(B, 39, 42, 16) && near(A, 40.5, 0.3), t: 8 },
    swHit(40.5, 1, 40.5, 39.4),
    { name: '走过紫砖，到第二个安全岛', a: { to: 48.5 }, b: { to: 47.4 }, until: (s, A, B) => onIsland(A, 47, 50, 16) && onIsland(B, 47, 50, 16) && near(A, 48.5, 0.3), t: 8 },
    swHit(48.5, 0, 48.5, 47.4),
    { name: '走过黄砖，到第三个安全岛', a: { to: 56.5 }, b: { to: 55.4 }, until: (s, A, B) => onIsland(A, 55, 58, 16) && onIsland(B, 55, 58, 16) && near(A, 56.5, 0.3), t: 8 },
    swHit(56.5, 1, 56.5, 55.4),
    { name: '走过紫砖，到存档旗', a: { to: 67 }, b: { to: 65.8 }, until: (s, A, B) => cx(B) > 65.4 && B.grounded && fy(B) <= 16.05, t: 8 },
    { name: '把箱子推上天平（压顶开始往下压）', a: { to: 82.95 }, b: { to: 81.5 }, until: (s, A) => s.gates.b.pressed && near(A, 82.95, 0.2), t: 10, cp: true },
    { name: '跳过箱子（别踩天平），冲出压顶，过门', a: { to: 95, jumpAt: [83.1] }, b: { to: 94, jumpAt: [83.1] }, until: (s, A, B) => cx(B) > 92.5 && B.grounded, t: 8 },
    { name: '两人站进吊篮（别跳），跟着吊篮走', a: (s) => ({ to: s.ext.cages[0].x / 32 + 3.4 }), b: (s) => ({ to: s.ext.cages[0].x / 32 + 1.8 }), until: (s) => s.ext.cages[0].u >= 1, t: 14 },
    { name: '跳上对岸，到存档旗', a: { to: 127, jumpAt: [118.6] }, b: { to: 126, jumpAt: [118.6] }, until: (s, A, B) => cx(B) > 125.6 && B.grounded && fy(B) <= 16.05, t: 8 },
    { name: '身后塌陷：一路冲，跳过台子和碎砖', a: { to: 175.5, jumpAt: [133.4, 147.4], autoWall: true }, b: { to: 174.3, jumpAt: [133.4, 147.4], autoWall: true }, until: (s, A, B) => cx(B) > 173.4 && B.grounded && fy(B) <= 16.05, t: 16, cp: true },
    { name: '跳过假终点的旗杆，再跳过两座台子，到终点', a: { to: 228, jumpAt: [181.2, 195.4, 213.4] }, b: { to: 228, jumpAt: [181.2, 195.4, 213.4] }, until: (s) => s.phase === 'clear', t: 16 },
  ];
  if (typeof module !== 'undefined') module.exports = S; else root.HARD_SCRIPTS = S;
})(this);
