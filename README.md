# 一绳到底

多人实时联机绳索协作平台游戏（2–6 人）。所有人被弹力绳依次相连，只有全员通过终点标牌才算过关。

## 本地运行

```bash
npm install
npm start          # 默认 http://localhost:3000
```

手机与电脑在同一网络时，用手机浏览器打开电脑的局域网地址即可。

## 部署（Render）

- Build Command：`npm install`
- Start Command：`npm start`
- 健康检查路径：`/healthz`
- 区域建议选择 Singapore（离马来西亚最近，延迟最低）

## 测试

```bash
npm test                       # 物理与联机测试
node test/run_level.js 0 4     # 用 4 个电脑角色实测第 1 关
```

## 目录

- `shared/` 物理、关卡、画面绘制（与平台无关，网页版与微信小游戏共用）
- `public/` 网页外壳（界面、触控、联机）
- `server.js` 联机服务器（60Hz 权威模拟）
- `WECHAT-PORT.md` 迁移到微信小游戏的方案

Designed by Jeremy
