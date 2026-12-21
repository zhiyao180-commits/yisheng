// 由 tools/build-wechat.js 从 shared/levels.js 生成，请修改 shared/ 里的原文件
// 关卡定义（坐标单位：格，1 格 = 32 像素；y 向下）。全部关卡均为绳索模式：所有人按顺序被绳子依次相连。
// 图例：
//  #  地面          ^  地刺            v  倒刺（天花板）     C  碎砖（踩上片刻即塌）
//  X  假地面（看着是地，实际踩空）     H  隐形砖（起跳撞头才出现）
//  P  弹出尖刺（有人靠近才冒出）       W  承重平台（超过人数上限即塌）
//  s  弹簧          T  坠落陷阱块      < >  传送带（向左/向右推）
//  a/b 压板  A 闸门  B 临时桥   K 钥匙   D 锁（挡路，用钥匙打开）   G 终点标牌   F 存档旗
//  移动平台不占格子，写在 movers 里：{ x, y, w, dx, dy, period }（格；往返一次的秒数）
(function (root) {
  function build(name, sub, w, h, fn) {
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill('.'));
    const L = { name, sub, w, h, spawn: { x: 2, y: 2 }, signs: [], links: {}, weights: {}, movers: [], minPlayers: 1 };
    const api = {
      rect(x1, y1, x2, y2, c = '#') {
        for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++)
          if (y >= 0 && y < h && x >= 0 && x < w) g[y][x] = c;
      },
      set(x, y, c) { if (x < 0 || x >= w || y < 0 || y >= h) throw new Error(name + ': 越界 ' + x + ',' + y); g[y][x] = c; },
      spawn(x, y) { L.spawn = { x, y }; },
      sign(x, y, text) { L.signs.push({ x, y, text }); },
      link(ch, cfg) { L.links[ch] = cfg; },
      weight(x1, x2, y, lim) { for (let x = x1; x <= x2; x++) g[y][x] = 'W'; L.weights[y * w + x1] = lim; },
      mover(x, y, mw, dx, dy, period, phase = 0) { L.movers.push({ x, y, w: mw, dx, dy, period, phase }); },
      min(n) { L.minPlayers = n; },
    };
    fn(api);
    L.grid = g.map(r => r.join(''));
    return L;
  }

  const LEVELS = [
    // 1 一根绳：走跳 → 叠人拉人 → 断崖 → 碎砖桥 → 独木桩 → 承重平台 → 取钥匙 → 隐形砖尖刺 → 下坡跳石 → 低矮通道 → 爬出 → 开锁 → 双侧压板 → 终点标牌
    build('一根绳', '叠人 · 碎砖 · 独木桩 · 承重 · 低矮通道', 190, 22, (m) => {
      m.rect(0, 13, 10, 21); m.rect(13, 13, 34, 21); m.rect(18, 11, 22, 12); m.rect(27, 10, 34, 12);
      m.rect(17, 0, 23, 4); m.set(20, 5, 'T');                       // 台阶上方的落石
      m.set(37, 7, 'H');                                             // 断崖起跳点上方的隐形砖：跳太高会撞头掉坑
      m.rect(39, 13, 48, 21);
      m.rect(49, 13, 54, 13, 'C'); m.rect(49, 20, 54, 20, '^'); m.rect(49, 21, 54, 21);
      m.rect(55, 13, 62, 21); m.set(57, 12, 'P');
      m.rect(65, 12, 65, 21); m.rect(68, 12, 68, 21); m.set(71, 12, 'X'); m.rect(71, 13, 71, 21);
      m.rect(74, 12, 74, 21); m.rect(77, 12, 77, 21);
      m.rect(64, 0, 79, 4); m.set(70, 5, 'T'); m.set(76, 5, 'T');
      m.rect(80, 13, 84, 21); m.weight(85, 90, 13, 2); m.rect(91, 13, 111, 21);
      m.rect(95, 10, 101, 12);
      m.set(108, 12, '^'); m.set(108, 9, 'H');
      // 下坡跳石
      m.rect(114, 14, 115, 21); m.rect(118, 15, 119, 21); m.rect(115, 0, 120, 8); m.set(117, 9, 'T');
      // 低矮通道：顶上倒刺不能跳，地面有碎砖与承重平台
      m.rect(122, 16, 131, 21); m.rect(128, 0, 156, 12); m.rect(128, 13, 156, 13, 'v');
      m.rect(132, 16, 137, 16, 'C'); m.rect(132, 20, 137, 20, '^'); m.rect(132, 21, 137, 21);
      m.rect(138, 16, 142, 21); m.weight(143, 148, 16, 2); m.rect(149, 16, 159, 21);
      // 爬出：三格高墙
      m.rect(160, 13, 189, 21);
      m.set(172, 12, 'D'); m.rect(171, 0, 173, 10);
      m.set(175, 12, 'a'); m.set(179, 12, 'a'); m.rect(177, 6, 177, 12, 'A'); m.rect(176, 0, 178, 5);
      m.link('a', { req: 2, mode: 'open', hold: 1.0 });
      m.spawn(3, 12);
      m.set(24, 12, 'F'); m.set(41, 12, 'F'); m.set(60, 12, 'F'); m.set(81, 12, 'F'); m.set(92, 12, 'F'); m.set(104, 12, 'F');
      m.set(124, 15, 'F'); m.set(140, 15, 'F'); m.set(163, 12, 'F');
      m.set(99, 9, 'K'); m.set(184, 12, 'G');
      m.rect(181, 13, 182, 21, 'X');                                  // 终点前的假地面
    }),
    // 2 排队：一个一个来。弹簧墙 → 独木桩 → 限时桥 → 单人平台 → 落石走廊（钥匙）→ 碎砖台阶 → 开锁 → 高弹簧墙 → 终点
    build('排队', '弹簧 · 限时桥 · 单人平台 · 落石', 178, 20, (m) => {
      m.rect(0, 14, 15, 19); m.set(15, 13, 's'); m.rect(16, 9, 30, 19);
      m.rect(31, 14, 38, 19);
      m.rect(41, 13, 41, 19); m.rect(44, 13, 44, 19); m.rect(47, 13, 47, 19); m.rect(50, 13, 50, 19);
      m.rect(40, 0, 52, 5); m.set(42, 6, 'T'); m.set(48, 6, 'T');
      m.rect(53, 14, 62, 19); m.set(56, 13, 'P');
      m.set(60, 13, 'b'); m.rect(63, 14, 69, 14, 'B'); m.rect(63, 18, 69, 18, '^'); m.rect(63, 19, 69, 19);
      m.link('b', { req: 2, mode: 'bridge', hold: 2.5 });
      m.rect(70, 14, 82, 19);
      m.weight(83, 85, 14, 1); m.rect(86, 14, 88, 19); m.weight(89, 91, 14, 1);
      m.rect(92, 14, 126, 19);
      m.rect(98, 0, 112, 6); m.set(101, 7, 'T'); m.set(105, 7, 'T'); m.set(109, 7, 'T');
      m.rect(115, 12, 126, 13); m.set(115, 12, 'C'); m.set(116, 12, 'C');
      m.rect(118, 10, 126, 11); m.set(118, 10, 'C'); m.set(119, 10, 'C');
      m.rect(121, 8, 126, 9); m.set(121, 8, 'C'); m.set(122, 8, 'C');
      m.rect(127, 14, 177, 19);
      m.set(135, 13, 'D'); m.rect(134, 0, 136, 11);
      m.set(140, 13, 's'); m.rect(141, 8, 152, 13); m.set(147, 7, 'P');
      m.rect(160, 14, 161, 19, 'X');
      m.spawn(3, 13);
      m.set(18, 8, 'F'); m.set(35, 13, 'F'); m.set(54, 13, 'F'); m.set(72, 13, 'F'); m.set(94, 13, 'F');
      m.set(129, 13, 'F'); m.set(143, 7, 'F'); m.set(155, 13, 'F');
      m.set(111, 13, 'K'); m.set(172, 13, 'G');
    }),
    // 3 渡口：渡船 → 电梯 → 双船换乘 → 叠人取钥匙 → 限时桥 → 开锁 → 下降电梯 → 终点
    build('渡口', '渡船 · 电梯 · 换乘', 156, 22, (m) => {
      m.rect(0, 14, 12, 21);
      m.mover(13, 14, 4, 14, 0, 9); m.rect(15, 9, 29, 9, 'v');
      m.rect(31, 14, 40, 21); m.rect(31, 14, 32, 21, 'X');
      m.mover(41, 14, 3, 0, -8, 8);
      m.rect(44, 6, 60, 21); m.set(47, 5, 'P');
      m.rect(61, 10, 64, 21);
      m.mover(65, 10, 4, 12, 0, 10); m.mover(81, 10, 4, 10, 0, 10, 0.5); m.rect(81, 7, 94, 7, 'v');
      m.rect(95, 10, 110, 21); m.rect(99, 7, 105, 9);
      m.set(108, 9, 'b'); m.link('b', { req: 2, mode: 'bridge', hold: 2.0 });
      m.rect(111, 10, 116, 10, 'B');
      m.rect(117, 10, 130, 21);
      m.set(122, 9, 'D'); m.rect(121, 0, 123, 7);
      m.mover(131, 10, 3, 0, 6, 8);
      m.rect(134, 16, 155, 21); m.set(144, 15, 'P');
      m.spawn(3, 13);
      m.set(35, 13, 'F'); m.set(50, 5, 'F'); m.set(62, 9, 'F'); m.set(96, 9, 'F'); m.set(119, 9, 'F'); m.set(137, 15, 'F');
      m.set(102, 6, 'K'); m.set(151, 15, 'G');
    }),
    // 4 传送带：加速跑道 → 低矮逆行隧道 → 传送带上的压板 → 弹簧高台（钥匙）→ 碎砖桥 → 承重 → 开锁 → 倒刺隧道 → 终点
    build('传送带', '加速 · 逆行 · 压板', 151, 20, (m) => {
      m.rect(0, 14, 8, 19);
      m.rect(9, 14, 28, 14, '>'); m.rect(9, 15, 28, 19); m.rect(17, 0, 23, 6); m.set(20, 7, 'T');
      m.rect(29, 10, 30, 10, 'v');
      m.rect(31, 14, 40, 19);
      m.rect(41, 0, 63, 11);
      m.rect(41, 14, 47, 14, '<'); m.rect(41, 15, 47, 19); m.rect(48, 14, 50, 14, 'C');
      m.rect(51, 14, 57, 14, '<'); m.rect(51, 15, 63, 19); m.rect(58, 14, 63, 14);
      m.rect(64, 14, 80, 19); m.rect(64, 14, 68, 14, '<'); m.rect(72, 14, 76, 14, '>');
      m.set(68, 13, 'a'); m.set(72, 13, 'a'); m.rect(70, 6, 70, 13, 'A'); m.rect(69, 0, 71, 5);
      m.link('a', { req: 2, mode: 'open', hold: 1.0 });
      m.rect(81, 14, 84, 19); m.set(84, 13, 's');
      m.rect(85, 8, 100, 19); m.rect(85, 8, 92, 8, '<');
      m.rect(101, 14, 104, 19); m.rect(105, 14, 110, 14, 'C'); m.rect(111, 14, 116, 19);
      m.weight(117, 122, 14, 2); m.rect(123, 14, 150, 19);
      m.set(128, 13, 'D'); m.rect(127, 0, 129, 11);
      m.rect(131, 14, 142, 14, '<'); m.rect(131, 0, 142, 10); m.rect(131, 11, 142, 11, 'v');
      m.rect(145, 14, 146, 19, 'X');
      m.spawn(3, 13);
      m.set(34, 13, 'F'); m.set(59, 13, 'F'); m.set(78, 13, 'F'); m.set(102, 13, 'F'); m.set(112, 13, 'F'); m.set(125, 13, 'F');
      m.set(97, 7, 'K'); m.set(148, 13, 'G');
    }),
    // 5 深井取钥：弹簧墙 → 高原 → 把一个人吊进井里取钥匙、其余人拉住 → 限时桥过井 → 开锁 → 电梯下降 → 落石逆行走廊 → 弹簧高台终点
    build('深井取钥', '吊人 · 配重 · 限时桥', 121, 24, (m) => {
      m.rect(0, 12, 13, 23); m.set(13, 11, 's');
      m.rect(14, 7, 38, 23); m.set(39, 7, 'C'); m.set(40, 7, 'C'); m.rect(39, 8, 40, 23);
      m.set(28, 6, 'P');
      m.rect(41, 22, 46, 22, '^'); m.rect(41, 23, 46, 23);
      m.set(33, 6, 'b'); m.link('b', { req: 2, mode: 'bridge', hold: 2.5 }); m.rect(41, 7, 46, 7, 'B');
      m.rect(47, 7, 70, 23);
      m.set(52, 6, 'D'); m.rect(51, 0, 53, 4);
      m.mover(71, 7, 3, 0, 10, 8);
      m.rect(74, 17, 120, 23); m.rect(76, 0, 100, 12);
      m.rect(78, 17, 92, 17, '<'); m.set(83, 13, 'T'); m.set(90, 13, 'T');
      m.set(104, 16, 's'); m.rect(105, 11, 120, 23); m.rect(109, 11, 110, 23, 'X');
      m.spawn(3, 11);
      m.set(17, 6, 'F'); m.set(48, 6, 'F'); m.set(75, 16, 'F'); m.set(95, 16, 'F'); m.set(106, 10, 'F');
      m.set(41, 10, 'K'); m.set(116, 10, 'G');
    }),
    // 6 大考：前五关所有机关串成一条长路
    build('大考', '前六关机关汇总', 208, 24, (m) => {
      m.rect(0, 14, 10, 23);
      m.rect(13, 13, 13, 23); m.rect(16, 13, 16, 23); m.rect(19, 13, 19, 23);
      m.rect(12, 0, 21, 6); m.set(15, 7, 'T'); m.set(18, 7, 'T');
      m.rect(22, 14, 30, 23); m.set(30, 13, 's'); m.rect(31, 9, 44, 23);
      m.mover(45, 9, 4, 14, 0, 9); m.rect(47, 5, 60, 5, 'v');
      m.rect(63, 9, 72, 23);
      m.rect(73, 14, 76, 23); m.rect(77, 14, 92, 14, '>'); m.rect(77, 15, 92, 23);
      m.rect(82, 0, 88, 6); m.set(85, 7, 'T'); m.rect(93, 10, 94, 10, 'v');
      m.rect(95, 14, 104, 23);
      m.weight(105, 110, 14, 2); m.rect(111, 14, 114, 23);
      m.rect(115, 14, 120, 14, 'C'); m.rect(115, 22, 120, 22, '^'); m.rect(115, 23, 120, 23);
      m.rect(121, 14, 135, 23); m.set(134, 14, 'C'); m.set(135, 14, 'C'); m.set(126, 13, 'P');
      m.rect(136, 22, 141, 22, '^'); m.rect(136, 23, 141, 23);
      m.set(128, 13, 'b'); m.link('b', { req: 2, mode: 'bridge', hold: 2.5 }); m.rect(136, 14, 141, 14, 'B');
      m.rect(142, 14, 152, 23);
      m.mover(153, 14, 3, 0, -7, 8);
      m.rect(156, 7, 207, 23);
      m.set(164, 6, '^'); m.set(164, 3, 'H'); m.set(158, 6, 'P');
      m.rect(172, 0, 185, 4); m.rect(172, 5, 185, 5, 'v'); m.rect(172, 7, 185, 7, '<');
      m.set(188, 6, 'D'); m.rect(187, 0, 189, 4);
      m.set(191, 6, 'a'); m.set(195, 6, 'a'); m.rect(193, 0, 193, 6, 'A');
      m.link('a', { req: 2, mode: 'open', hold: 1.0 });
      m.rect(199, 7, 200, 23, 'X');
      m.spawn(3, 13);
      m.set(24, 13, 'F'); m.set(33, 8, 'F'); m.set(65, 8, 'F'); m.set(96, 13, 'F'); m.set(112, 13, 'F'); m.set(123, 13, 'F');
      m.set(144, 13, 'F'); m.set(156, 6, 'F'); m.set(186, 6, 'F'); m.set(197, 6, 'F');
      m.set(136, 17, 'K'); m.set(204, 6, 'G');
    }),
  ];

  // 第 7 关起是扩展机关关卡（levels_more.js）
  const MORE = typeof module !== 'undefined' ? require('./levels_more.js').concat(require('./levels_hard.js')) : (root.LEVELS_MORE || []).concat(root.LEVELS_HARD || []);
  const ALL = LEVELS.concat(MORE);
  if (typeof module !== 'undefined') module.exports = ALL; else root.LEVELS = ALL;
})(this);
