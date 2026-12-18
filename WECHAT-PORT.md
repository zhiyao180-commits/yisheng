# 迁移到微信小游戏的预留方案

本项目从一开始就按“核心与平台分离”组织代码，网页版跑通后可迁移到微信小游戏，核心玩法代码无需改写。

## 代码分层

| 层 | 文件 | 平台依赖 | 迁移时 |
|---|---|---|---|
| 物理与规则 | `shared/sim.js` | 无（纯 JavaScript） | 原样复用 |
| 关卡数据 | `shared/levels.js` | 无 | 原样复用 |
| 画面绘制 | `shared/render.js` | 仅 Canvas 2D 接口 | 原样复用，注入微信的画布 |
| 联机服务器 | `server.js` | Node.js | 原样复用（部署位置需调整，见下） |
| 网页外壳 | `public/` | DOM、浏览器 WebSocket、触控事件 | 改写为微信版外壳 |

## 微信版外壳需要替换的部分

1. **画布**：`render.js` 通过 `env.createCanvas(w, h)` 创建离屏画布。网页版传入 `document.createElement('canvas')`，微信版传入 `wx.createCanvas()`；主画布同样用 `wx.createCanvas()`。
2. **时钟**：`env.now()` 网页版为 `performance.now()`，微信版为 `Date.now()` 或 `wx.getPerformance().now()`。
3. **触控**：网页版监听 `pointerdown/move/up`；微信版改为 `wx.onTouchStart / onTouchMove / onTouchEnd`。左半屏拖动移动、右半屏跳跃的逻辑不变。
4. **网络**：网页版用浏览器 `WebSocket`；微信版用 `wx.connectSocket`。消息格式（JSON）与服务器协议不变。
5. **界面**：首页、房间、菜单目前是 HTML。微信小游戏没有 DOM，这些界面需要在画布上绘制，或改用微信开放数据域与原生按钮。
6. **字体与声音**：声音改用 `wx.createInnerAudioContext`；字体使用系统字体即可。

## 联机服务器的上线条件

- 微信小游戏只允许连接在后台登记过的“合法域名”，且必须是 `wss://`（HTTPS 证书）。
- 合法域名一般需要完成 ICP 备案，因此 Render 这类境外免费服务的默认域名无法直接用于微信版。上线前需要准备一个已备案的域名和对应服务器。
- 网页版不受这一限制，可继续使用 GitHub + Render 部署，供朋友测试。

## 上线前的版权处理

当前关卡布局参考了《SONIC PICO PARK》，仅用于自己测试。上架微信前需要：

- 重新设计原创关卡（机关可以保留，布局需原创）；
- 确认角色、名称、配色均为原创（当前角色为原创像素小人）。
