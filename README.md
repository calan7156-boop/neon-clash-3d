# 霓虹对决 3D · NEON CLASH

[在线游玩](https://neon-clash-arcade-k8w3.whvian.chatgpt.site) · 人机对战 · 同屏双人 · 好友联机

![霓虹对决](dist/clash.jpg)

选好角色、装备和舞台后即可开赛。游戏支持键盘和触屏，顶部的「出招表」提供操作说明。可用 3D / 2D 按钮切换画面。

## 本地启动

Windows 用户可解压后双击 `launch.cmd`。安装了 Node.js 时，也可以在项目根目录运行以下命令，无需先安装依赖。

```sh
node serve.cjs --port 4173
```

用浏览器访问 [本机游戏](http://localhost:4173)。同一局域网的朋友可打开终端中显示的局域网地址。异地对战请用上面的在线版创建房间并复制邀请链接。

## 部署

- `dist/` 包含网页、3D 渲染、动作逻辑和美术资源，入口为 `dist/index.html`。静态托管时以此目录为站点根目录，保留 `vendor/` 和其中的第三方许可。
- `serve.cjs` 提供本地静态服务和局域网房间。
- `worker/relay.mjs` 提供在线房间中继，数据库结构及迁移见 `db/` 和 `drizzle/`。运行 `node build-worker.mjs` 会生成 `dist/server/index.js`。自行部署中继时需绑定 D1 数据库 `DB`、应用迁移并核对 `dist/relay.js` 中的站点地址。
- 静态托管不会运行中继服务。上传代码也不会自动更改现有在线版本。
