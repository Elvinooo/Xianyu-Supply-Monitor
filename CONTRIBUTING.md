# 贡献指南

感谢你愿意参与改进这个项目。

## 开发环境

```powershell
npm.cmd install
npm.cmd start
```

如果 Electron 下载较慢，可以设置镜像源：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm.cmd install
```

## 提交代码前

请至少运行：

```powershell
node --check src/main.js
node --check src/preload.js
node --check src/monitor-preload.js
node --check src/xianyu-parser.js
node --check src/renderer/renderer.js
npm.cmd audit --omit=optional
```

## 代码风格

- 保持界面文案中文优先。
- 推送渠道尽量支持“完整 URL”和“只填 token/key”的两种配置方式。
- 闲鱼页面结构可能变化，解析逻辑应尽量容错，并在日志中给出可理解的提示。

## 提交 Pull Request

请在 PR 中说明：

- 修改了什么；
- 为什么要改；
- 如何测试；
- 是否影响已有配置。

## 合规提醒

请不要提交批量抓取、高频请求、绕过平台风控或泄露用户 Cookie 的代码。
