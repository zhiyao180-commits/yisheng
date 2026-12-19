(function (root) {
  function build(name, sub, w, h, fn) {
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill('.'));
    const L = { name, sub, w, h, spawn: { x: 2, y: 2 }, signs: [], links: {}, weights: {}, movers: [], minPlayers: 1,
      variants: [], firebars: [], drops: [], collapses: [], fakeflags: [], fakegoals: [], pistons: [], crushes: [], chasers: [], cages: [], balls: [], pillars: [], lava: null, core: '' };
    let cur = null;
    const put = (x, y, c) => { if (x < 0 || x >= w || y < 0 || y >= h) throw new Error(name + ': 越界 ' + x + ',' + y); if (cur) cur.cells.push([x, y, c]); else g[y][x] = c; };
    const api = {
      rect(x1, y1, x2, y2, c = '#') { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) put(x, y, c); },
      set(x, y, c) { put(x, y, c); },
      spawn(x, y) { L.spawn = { x, y }; },
      sign(x, y, text) { L.signs.push({ x, y, text }); },
      link(ch, cfg) { L.links[ch] = cfg; },
      weight(x1, x2, y, lim) { for (let x = x1; x <= x2; x++) put(x, y, 'W'); L.weights[y * w + x1] = lim; },
      mover(x, y, mw, dx, dy, period, phase = 0) { L.movers.push({ x, y, w: mw, dx, dy, period, phase }); },
      team(min, max, f) { cur = { min, max, cells: [] }; f(); L.variants.push(cur); cur = null; },
      firebar(x, y, len, speed) { L.firebars.push({ x, y, len, speed }); },
      drop(x1, x2, y, trig) { for (let x = x1; x <= x2; x++) put(x, y, 'Z'); L.drops.push({ x1, x2, y, trig }); },
      collapse(x1, x2, y, trig) { L.collapses.push({ x1, x2, y, trig }); },
      fakeflag(x, y) { L.fakeflags.push({ x, y }); },
      fakegoal(x, y, x1 = x - 2, x2 = x + 2) { L.fakegoals.push({ x, y, x1, x2 }); },
      piston(x, y, pw, ph, dx, dy, period, phase = 0) { L.pistons.push({ x, y, w: pw, h: ph, dx, dy, period, phase }); },
      crush(x1, x2, y1, y2, dy, trig, ret = true) { L.crushes.push({ x1, x2, y1, y2, dy, trig, ret }); },
      chaser(x, trig, speed) { L.chasers.push({ x, trig, speed }); },
      stand(t) { L.standTimes = t; },
      cage(x, y, cw, ch, dx, dy, need) { L.cages.push({ x, y, w: cw, h: ch, dx, dy, need }); },
      ball(x, y) { L.balls.push({ x, y }); },
      pillar(x, y, ph, plate) { L.pillars.push({ x, y, h: ph, plate }); },
      lava(rate) { L.lava = { rate }; },
      core(t) { L.core = t; },
      theme(i) { L.theme = i; },
    };
    fn(api);
    L.grid = g.map(r => r.join(''));
    return L;
  }

  // 第 14–23 关草稿：高难度。人数分档用 team()；每关至多 1–2 个存档点
  const HARD = [
    // ───────── 14 一步不停 ─────────
    build('一步不停', '追刺开局 · 碎砖跑道 · 假存档旗 · 塌桥 · 假终点', 176, 24, (m) => {
      m.theme(0); m.core('追刺从开局就追，脚下几乎全是碎砖，停下来就会死');
      m.rect(0, 14, 9, 23); m.rect(10, 23, 175, 23, '^');
      m.chaser(0, 6, 4.6);
      m.rect(10, 14, 16, 14, 'C'); m.rect(20, 14, 25, 14, 'C'); m.rect(29, 14, 33, 14, 'C');
      m.rect(34, 12, 38, 12, 'C'); m.rect(42, 14, 47, 14, 'C');
      m.rect(48, 14, 58, 22); m.rect(48, 0, 58, 10); m.rect(48, 11, 58, 11, 'v');
      m.sign(53, 8, '矮走廊：头顶是倒刺，不能跳');
      m.rect(59, 14, 70, 22); m.fakeflag(61, 13); m.set(60, 13, 'P'); m.set(62, 13, 'P');
      m.sign(61, 10, '★意外：假存档旗，要跳过去，碰到旗杆两边冒刺');
      m.set(67, 13, 'F');
      m.chaser(0, 72, 5.0);
      m.rect(73, 12, 75, 12, 'C'); m.rect(78, 10, 80, 10, 'C'); m.rect(83, 8, 85, 8, 'C'); m.rect(88, 10, 90, 10, 'C');
      m.rect(93, 14, 99, 22); m.rect(100, 11, 102, 22);
      m.sign(101, 8, '3 格高墙：追刺到之前叠罗汉翻过去');
      m.rect(103, 14, 120, 14); m.collapse(103, 120, 14, 112);
      m.sign(112, 11, '★意外：跑到桥中间，整座桥一起塌');
      m.rect(121, 14, 150, 22); m.rect(131, 15, 135, 22, '.'); m.fakegoal(133, 13, 131, 135);
      m.sign(133, 9, '★意外：假终点');
      m.rect(154, 14, 156, 14, 'C'); m.rect(160, 14, 162, 14, 'C');
      m.rect(166, 14, 175, 22); m.set(172, 13, 'G');
      m.spawn(3, 13);
      m.team(4, 6, () => { m.rect(42, 14, 47, 14, '#'); });
    }),

    // ───────── 15 双轨 ─────────
    build('双轨', '上下两条轨道 · 开关砖接力 · 一顶全换', 150, 24, (m) => {
      m.theme(1); m.core('上下两条轨道由黄砖紫砖拼成，顶一次开关两条一起变；队伍要分成上下两组交替前进');
      m.rect(0, 14, 13, 23); m.rect(14, 22, 149, 23, '^');
      m.rect(10, 12, 11, 12); m.rect(14, 10, 15, 10);
      // 上轨 row 9：安全岛 # + 交替的 1/2 段；下轨 row 14：错开半段
      let ux = 16, ut = '1';
      while (ux < 128) { m.rect(ux, 9, ux + 1, 9); m.set(ux, 4, '!'); m.rect(ux + 2, 9, ux + 4, 9, ut); ux += 5; ut = ut === '1' ? '2' : '1'; }
      let lx = 14, lt = '2';
      while (lx < 128) { m.rect(lx, 14, lx + 2, 14, lt); m.rect(lx + 3, 14, lx + 4, 14); m.set(lx + 3, 10, '!'); lx += 5; lt = lt === '1' ? '2' : '1'; }
      m.sign(30, 2, '★意外：上轨的开关就在起跳高度，跳一下就会把下面队友脚下的砖换掉');
      m.rect(128, 9, 149, 9); m.rect(128, 10, 133, 21);
      m.sign(138, 6, '下轨尽头是墙：下面的人只能靠上面的人用绳子拉上来');
      m.rect(134, 14, 149, 21); m.set(146, 8, 'G');
      m.spawn(3, 13);
      m.team(4, 6, () => { for (let x = 16; x < 128; x += 5) m.set(x + 2, 9, '#'); });
    }),

    // ───────── 16 三口井 ─────────
    build('三口井', '三把钥匙 · 压顶井 · 火棍井 · 七格深井', 176, 24, (m) => {
      m.theme(4); m.core('三口井各有一把钥匙，三把都拿到才能出去；最深的那口要两个人一起吊下去');
      m.rect(0, 10, 175, 23);
      m.rect(20, 10, 22, 16, '.'); m.rect(20, 17, 22, 17, '^'); m.set(21, 15, 'K'); m.set(19, 10, 'C'); m.set(23, 10, 'C');
      m.set(35, 9, 'D'); m.rect(34, 0, 36, 7);
      m.rect(50, 10, 52, 17, '.'); m.rect(50, 18, 52, 18, '^'); m.set(51, 16, 'K');
      m.firebar(51, 13, 1, 1.6);
      m.rect(46, 0, 56, 3); m.crush(46, 56, 0, 3, 5, 49);
      m.sign(51, 6, '★意外：有人走到井口，天花板开始往下压，留给你的时间只有几秒');
      m.set(65, 9, 'D'); m.rect(64, 0, 66, 7);
      m.rect(84, 10, 87, 18, '.'); m.rect(84, 19, 87, 19, '^');
      m.team(1, 3, () => { m.set(85, 14, 'K'); });
      m.team(4, 6, () => { m.set(85, 17, 'K'); });
      m.set(82, 9, 'P'); m.set(89, 9, 'P');
      m.sign(86, 6, '人多时钥匙在井底，要两个人一前一后吊下去');
      m.set(100, 9, 'D'); m.rect(99, 0, 101, 7);
      m.set(108, 9, 'F');
      m.rect(115, 10, 129, 23, '.'); m.rect(115, 23, 129, 23, '^'); m.rect(115, 10, 129, 10, 'C');
      m.rect(135, 7, 137, 9);
      m.rect(145, 10, 149, 20, '.'); m.rect(145, 21, 149, 21, '^'); m.fakegoal(147, 9, 145, 149);
      m.rect(160, 7, 162, 9); m.set(170, 9, 'G');
      m.spawn(3, 9);
    }),

    // ───────── 17 箱子工厂 ─────────
    build('箱子工厂', '活塞下推箱 · 两箱叠台阶 · 拉杆桥 · 双压板', 170, 24, (m) => {
      m.theme(3); m.core('箱子是唯一的工具：要垫脚、要压板、还会砸死人');
      m.rect(0, 14, 169, 23);
      m.set(10, 13, 'O'); m.set(24, 13, 'a'); m.link('a', { req: 1 }); m.rect(30, 0, 31, 13, 'A');
      m.piston(22, 4, 5, 2, 0, 7, 3.0); m.rect(20, 0, 28, 3);
      m.sign(24, 10, '把箱子推到活塞正下方的压板上；★意外：活塞压下来会把站在压板上的人压扁');
      m.set(40, 13, 'O'); m.set(46, 13, 'O'); m.rect(54, 10, 57, 13);
      m.sign(55, 7, '4 格高墙：两个箱子叠起来再叠罗汉');
      m.rect(58, 10, 75, 13); m.set(62, 9, 'O'); m.rect(76, 14, 79, 20, '.'); m.rect(76, 21, 79, 21, '^');
      m.sign(70, 6, '★意外：把高台上的箱子推下去时，下面有人就会被砸死');
      m.rect(80, 14, 84, 14); m.set(82, 13, 'l'); m.rect(85, 14, 95, 20, '.'); m.rect(85, 21, 95, 21, '^'); m.rect(85, 14, 95, 14, 'L');
      m.sign(90, 11, '拉杆在桥这头：碰一下开，再碰一下关；人多走过拉杆会把桥关掉');
      m.set(104, 13, 'O'); m.set(110, 13, 'O'); m.set(118, 13, 'e'); m.set(132, 13, 'e'); m.link('e', { req: 2, hold: 1.5 }); m.rect(140, 0, 141, 13, 'E');
      m.sign(125, 9, '两块压板相距 14 格，超过绳长：只能用两个箱子压住');
      m.rect(146, 14, 156, 20, '.'); m.rect(146, 21, 156, 21, '^'); m.mover(146, 14, 3, 8, 0, 6); m.rect(146, 0, 156, 10); m.rect(146, 11, 156, 11, 'v');
      m.set(165, 13, 'G');
      m.spawn(3, 13);
    }),

    // ───────── 18 对重吊篮 ─────────
    build('对重吊篮', '一半人坐左篮一半人坐右篮 · 刺球 · 竖井压顶', 170, 34, (m) => {
      m.theme(4); m.core('两个吊篮互相配重：两边人数都要对，才一起动；动的时候不能换篮');
      m.rect(0, 14, 11, 33); m.rect(12, 33, 169, 33, '^');
      m.cage(13, 12, 4, 2, 0, 10, 'half'); m.cage(19, 12, 4, 2, 0, 10, 'rest');
      m.rect(13, 27, 30, 33); m.ball(18, 20); m.ball(24, 18);
      m.rect(31, 20, 46, 33); m.cage(47, 18, 6, 2, 26, 0, 'all'); m.ball(58, 15); m.ball(64, 19); m.ball(70, 15);
      m.sign(60, 12, '★意外：吊篮横着走，刺球挡在篮子高度，篮里的人要提前躲到没有刺球的一侧');
      m.rect(79, 20, 92, 33); m.cage(93, 18, 6, 2, 0, -12, 'all'); m.rect(99, 4, 103, 33); m.rect(93, 0, 98, 3); m.crush(93, 98, 0, 3, 4, 95);
      m.sign(96, 2, '★意外：吊篮一动，头顶也开始往下压');
      m.rect(104, 8, 118, 33); m.set(110, 7, 'F');
      m.cage(119, 6, 4, 2, 0, 14, 'half'); m.cage(125, 6, 4, 2, 0, 14, 'rest'); m.rect(129, 22, 169, 33); m.ball(121, 16); m.ball(127, 13);
      m.set(165, 21, 'G');
      m.spawn(3, 13);
    }),

    // ───────── 19 活塞工厂 ─────────
    build('活塞工厂', '活塞波浪 · 限重台 · 渡船倒刺 · 终点压顶', 170, 24, (m) => {
      m.theme(3); m.core('一排活塞按波浪节奏下压，限重台一次只能站一个人');
      m.rect(0, 14, 169, 23); m.rect(10, 0, 50, 3);
      for (let i = 0; i < 8; i++) m.piston(12 + i * 5, 4, 3, 2, 0, 8, 2.0, i * 0.12);
      m.sign(30, 1, '波浪活塞：跟着波走，别停');
      m.rect(55, 14, 64, 21, '.'); m.rect(55, 22, 64, 22, '^'); m.weight(57, 58, 11, 1); m.weight(61, 62, 9, 1);
      m.sign(60, 6, '限重台一次只承重一人；★意外：两人同时站上去，台子直接掉');
      m.rect(68, 14, 90, 21, '.'); m.rect(68, 22, 90, 22, '^'); m.mover(68, 14, 3, 19, 0, 7); m.rect(68, 0, 90, 10); m.rect(68, 11, 90, 11, 'v');
      m.team(4, 6, () => { m.rect(68, 10, 90, 10, 'v'); });
      m.set(95, 13, 'F');
      m.piston(100, 14, 4, 1, 0, -5, 2.6); m.rect(100, 15, 103, 21); m.rect(100, 0, 103, 6); m.rect(100, 7, 103, 7, 'v');
      m.sign(102, 4, '★意外：脚下的活塞把人顶进倒刺');
      m.rect(108, 9, 112, 13); m.piston(113, 4, 3, 2, 0, 8, 1.6); m.piston(118, 4, 3, 2, 0, 8, 1.6, 0.5); m.rect(112, 0, 123, 3);
      m.rect(128, 0, 160, 9); m.crush(128, 160, 0, 9, 3, 128, false);
      m.sign(144, 12, '压顶从入口开始往下压，全员必须一口气冲到终点');
      m.set(166, 13, 'G');
      m.spawn(3, 13);
    }),

    // ───────── 20 熔岩竖井 ─────────
    build('熔岩竖井', '竖版 · 熔岩更快 · 开关猛涨 · 火棍 · 吊篮', 36, 92, (m) => {
      m.theme(5); m.core('比熔岩塔更高、熔岩涨得更快；每顶一次开关熔岩就猛涨');
      m.lava(0.75);
      m.rect(0, 90, 35, 91);
      const ledge = (x1, x2, y, c = '#') => m.rect(x1, y, x2, y, c);
      ledge(6, 12, 88); ledge(15, 21, 86, 'C'); ledge(24, 31, 84); ledge(14, 20, 82, 'C'); ledge(3, 10, 80); m.set(6, 79, 'F');
      ledge(12, 18, 78); m.firebar(22, 75, 3, 1.8); m.set(22, 75, '#'); ledge(24, 32, 76);
      ledge(26, 33, 74, '2'); m.set(29, 70, '!'); ledge(16, 22, 72, '1'); ledge(6, 12, 70, '2'); m.set(9, 66, '!'); ledge(2, 6, 68, '1');
      ledge(8, 15, 66); m.drop(8, 15, 62, 'stand'); m.rect(8, 61, 15, 61); m.stand({ 2: 1.6, 3: 1.6, 4: 1.4, 5: 1.2, 6: 1.2 });
      ledge(18, 24, 64, 'C'); ledge(27, 34, 62); m.set(30, 61, 'F');
      m.cage(20, 58, 4, 2, 0, -8, 'all'); ledge(25, 34, 60); m.rect(19, 59, 19, 60);
      ledge(10, 16, 50); m.firebar(13, 46, 3, -2.0); m.set(13, 46, '#'); ledge(2, 8, 48); ledge(10, 17, 46, 'C'); ledge(19, 26, 44);
      m.fakeflag(23, 43); m.set(22, 43, 'P'); m.set(24, 43, 'P');
      ledge(28, 35, 42); m.set(31, 41, 'F'); ledge(18, 25, 40, '1'); m.set(21, 36, '!'); ledge(8, 15, 38, '2'); ledge(0, 5, 36);
      ledge(7, 14, 34, 'C'); ledge(16, 22, 32); m.cage(2, 30, 4, 2, 0, -8, 'all'); ledge(6, 13, 32);
      m.fakegoal(4, 21, 0, 8); ledge(0, 8, 22);
      ledge(24, 31, 30); ledge(16, 22, 28); ledge(25, 33, 26); ledge(14, 22, 24, 'C'); ledge(24, 35, 22); m.set(32, 21, 'G');
      m.spawn(3, 89);
      m.set(8, 87, 'F');
    }),

    // ───────── 21 幻象 ─────────
    build('幻象', '假旗 · 假地 · 假终点 · 真路在假终点下面', 176, 30, (m) => {
      m.theme(2); m.core('这一关看起来对的都是错的；最后的真路藏在假终点塌下去的坑底');
      m.rect(0, 14, 175, 29); m.rect(0, 0, 175, 0);
      m.rect(16, 14, 22, 14); m.collapse(16, 22, 14, 16); m.rect(16, 15, 22, 21, '.'); m.rect(16, 22, 22, 22, '^');
      m.sign(19, 11, '★意外：看起来是实地，一踩整段塌');
      m.fakeflag(32, 13); m.set(31, 13, 'P'); m.set(33, 13, 'P'); m.set(40, 13, 'F');
      m.rect(48, 1, 60, 6); m.drop(48, 60, 7, 'pass0.2');
      m.sign(54, 9, '★意外：落刺在最后一个人通过时掉');
      m.rect(66, 14, 72, 21, '.'); m.rect(66, 22, 72, 22, '^'); m.rect(68, 11, 70, 11); m.set(69, 8, 'H');
      m.rect(80, 14, 86, 14); m.collapse(80, 86, 14, 78); m.rect(80, 15, 86, 21, '.'); m.rect(80, 22, 86, 22, '^');
      m.sign(83, 11, '★意外：还没踩上去就塌（有人走到前一格就触发）');
      m.fakeflag(95, 13); m.set(94, 13, 'P'); m.set(96, 13, 'P'); m.fakeflag(101, 13); m.set(100, 13, 'P'); m.set(102, 13, 'P'); m.set(108, 13, 'F');
      m.sign(98, 9, '两面旗都是假的，真旗在后面');
      m.rect(120, 15, 128, 26, '.'); m.fakegoal(124, 13, 120, 128);
      m.rect(129, 15, 169, 26, '.'); m.rect(120, 27, 169, 27, '#'); m.rect(129, 15, 169, 15, '#');
      m.rect(135, 26, 137, 26, '^'); m.rect(147, 26, 149, 26, '^'); m.rect(159, 26, 161, 26, '^');
      m.sign(140, 18, '★反转：假终点塌下去，坑底不是刺，是去真终点的隧道');
      m.rect(150, 0, 175, 13); m.set(168, 26, 'G');
      m.rect(170, 14, 175, 26);
      m.spawn(3, 13);
    }),

    // ───────── 22 钟摆走廊 ─────────
    build('钟摆走廊', '多根火棍 · 刺球窄道 · 低矮天花板 · 结尾追刺', 172, 24, (m) => {
      m.theme(5); m.core('一串转速不同的火棍，绳子会把队友甩进火里');
      m.rect(0, 14, 171, 23); m.rect(10, 0, 160, 3);
      m.firebar(16, 9, 4, 1.4); m.firebar(26, 9, 4, -1.4); m.firebar(36, 9, 4, 1.9); m.firebar(46, 9, 4, -1.0);
      for (const x of [16, 26, 36, 46]) m.set(x, 9, '#');
      m.sign(31, 5, '四根火棍，转向相反；★意外：绳子绷紧时，后面的人会被甩进火棍');
      m.rect(55, 4, 75, 10); m.rect(55, 11, 75, 11, 'v'); m.ball(60, 13); m.ball(66, 12); m.ball(72, 13);
      m.sign(65, 2, '刺球窄道：头顶倒刺，不能跳，只能从刺球之间的缝走');
      m.set(80, 13, 'F');
      m.rect(86, 14, 96, 21, '.'); m.rect(86, 22, 96, 22, '^'); m.rect(90, 9, 91, 9); m.firebar(91, 9, 3, 2.2);
      m.sign(91, 5, '跳过坑的同时躲中间的火棍');
      m.piston(102, 4, 4, 2, 0, 8, 1.8); m.firebar(110, 9, 3, -2.4); m.set(110, 9, '#'); m.piston(116, 4, 4, 2, 0, 8, 1.8, 0.5);
      m.set(124, 13, 'F');
      m.chaser(0, 128, 5.2); m.rect(132, 11, 134, 13); m.rect(140, 14, 143, 21, '.'); m.rect(140, 22, 143, 22, '^'); m.firebar(150, 10, 3, 1.6); m.set(150, 10, '#');
      m.rect(156, 11, 158, 13); m.set(167, 13, 'G');
      m.spawn(3, 13);
    }),

    // ───────── 23 一绳到底 ─────────
    build('一绳到底', '终章：前面所有机关连在一起 · 两个存档点', 230, 30, (m) => {
      m.theme(1); m.core('终章：深井、开关砖、箱子、吊篮、压顶、追刺、假终点，一关打完');
      m.rect(0, 16, 229, 29);
      m.rect(14, 16, 16, 24, '.'); m.rect(14, 25, 16, 25, '^'); m.set(15, 22, 'K'); m.set(13, 16, 'C'); m.set(17, 16, 'C');
      m.set(26, 15, 'D'); m.rect(25, 0, 27, 13);
      m.rect(34, 16, 60, 24, '.'); m.rect(34, 25, 60, 25, '^');
      m.rect(34, 16, 38, 16, '1'); m.rect(39, 16, 41, 16); m.set(40, 12, '!'); m.rect(42, 16, 46, 16, '2'); m.rect(47, 16, 49, 16); m.set(48, 12, '!'); m.rect(50, 16, 54, 16, '1'); m.rect(55, 16, 57, 16); m.set(56, 12, '!'); m.rect(58, 16, 60, 16, '2');
      m.set(66, 15, 'F');
      m.set(72, 15, 'O'); m.set(84, 15, 'b'); m.link('b', { req: 1 }); m.rect(90, 0, 91, 15, 'B'); m.rect(78, 0, 88, 5); m.crush(78, 88, 0, 5, 7, 82);
      m.sign(84, 8, '★意外：箱子推上压板的同时，压顶开始下压');
      m.rect(96, 16, 120, 29, '.'); m.rect(96, 29, 120, 29, '^'); m.cage(96, 14, 5, 2, 18, 0, 'all'); m.ball(104, 11); m.ball(112, 12);
      m.rect(121, 16, 229, 29);
      m.set(126, 15, 'F');
      m.chaser(0, 130, 5.0);
      m.rect(134, 13, 136, 15); m.rect(140, 16, 143, 16, 'C'); m.rect(140, 17, 143, 28, '.'); m.rect(140, 29, 143, 29, '^');
      m.rect(148, 12, 150, 15); m.rect(156, 16, 172, 16); m.collapse(156, 172, 16, 164); m.rect(156, 17, 172, 28, '.'); m.rect(156, 29, 172, 29, '^');
      m.rect(180, 17, 186, 28, '.'); m.fakegoal(183, 15, 180, 186); m.rect(180, 29, 186, 29, '^');
      m.rect(196, 13, 198, 15); m.firebar(206, 11, 3, 2.0); m.set(206, 11, '#');
      m.rect(214, 12, 216, 15); m.set(225, 15, 'G');
      m.spawn(3, 15);
    }),
  ];
  HARD.forEach((L, i) => { L._no = 14 + i; });
  if (typeof module !== 'undefined') module.exports = HARD; else root.LEVELS_HARD = HARD;
})(this);
