// 把网页版共用的核心代码复制到微信小游戏目录 wechat/shared/。
// 用法：node tools/build-wechat.js
// 微信画布不一定认识 -apple-system 等字体名，这里统一换成系统默认的 sans-serif，其余代码原样不动。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'wechat', 'shared');
fs.mkdirSync(out, { recursive: true });
for (const f of ['sim.js', 'levels.js', 'levels_more.js', 'levels_hard.js', 'render.js']) {
  let s = fs.readFileSync(path.join(root, 'shared', f), 'utf8');
  s = s.replace(/-apple-system[^'`]*?sans-serif/g, 'sans-serif');
  fs.writeFileSync(path.join(out, f), '// 由 tools/build-wechat.js 从 shared/' + f + ' 生成，请修改 shared/ 里的原文件\n' + s);
  console.log('wechat/shared/' + f);
}
