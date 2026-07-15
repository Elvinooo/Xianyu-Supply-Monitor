# 闲鱼货源监控

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![Electron](https://img.shields.io/badge/Electron-desktop-47848f)

一个本地运行的闲鱼 / Goofish 新上架货源监控桌面软件。支持多关键词、筛选条件、去重、桌面通知，以及 Telegram、钉钉、Bark、Server 酱等推送渠道。

> 说明：闲鱼没有公开稳定的搜索 API，且网页结构可能变化。本项目通过内置浏览器窗口监听搜索接口响应，复用你已登录的网页会话，不要求用户复制 Cookie。

## 功能特性

- 多关键词监控：每行一个关键词。
- 新上架提醒：首次扫描建立基线，之后只推送新增商品。
- 去重记录：同一商品默认只通知一次。
- 筛选条件：
  - 最低价格 / 最高价格
  - 必须包含词
  - 排除词
  - 地区包含 / 地区排除
- 推送渠道：
  - 桌面通知
  - 通用 JSON Webhook
  - Bark
  - Server 酱
  - 息知 / XXTui
  - Telegram
  - 钉钉机器人
- 内置闲鱼登录窗口：无需手动复制 Cookie。
- 中文应用菜单。
- Windows 安装包打包。

## 截图

> TODO：发布到 GitHub 前可以在这里放软件截图，例如 `docs/screenshot.png`。

## 快速开始

### 使用安装包

从 GitHub Releases 下载 Windows 安装包：

```text
闲鱼货源监控 Setup 0.1.0.exe
```

安装后启动软件，先点击“打开闲鱼登录窗口”登录闲鱼，再回到主窗口配置关键词并开始监控。

### 从源码运行

```powershell
git clone https://github.com/你的用户名/你的仓库名.git
cd 你的仓库名
npm.cmd install
npm.cmd start
```

如果 Electron 下载较慢，可以设置镜像源：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm.cmd install
npm.cmd start
```

如果 PowerShell 提示 `npm.ps1 cannot be loaded`，请使用 `npm.cmd`。

## 打包 Windows exe

```powershell
npm.cmd run dist
```

打包产物会输出到：

```text
release/
```

通常会生成：

```text
release/闲鱼货源监控 Setup 0.1.0.exe
release/win-unpacked/
```

## 使用方法

1. 启动软件。
2. 点击“打开闲鱼登录窗口”并登录账号。
3. 回到主窗口，在“关键词”中每行输入一个关键词，例如：

   ```text
   iPhone 15 Pro
   索尼 A7C2
   露营车
   ```

4. 设置轮询间隔。建议 60 秒或更长。
5. 按需设置筛选条件。
6. 选择推送渠道。
7. 点击“开始监控”。

首次扫描默认只记录当前搜索结果，避免旧商品刷屏。之后出现的新商品才会触发通知。

## 筛选条件

筛选条件在新增商品通知前生效：

- `最低价格` / `最高价格`：按解析到的商品价格过滤。
- `必须包含`：标题/文本里至少命中一个词才推送。
- `排除词`：标题/文本里命中任意词就不推送。
- `地区包含`：地区里至少命中一个词才推送。
- `地区排除`：地区里命中任意词就不推送。

多个词可以用逗号、中文逗号、竖线或换行分隔。

## 推送配置

### 通用 JSON Webhook

需要填写完整 `http/https` URL。软件会 POST JSON：

```json
{
  "title": "闲鱼新货源：关键词",
  "body": "商品信息",
  "item": {
    "id": "商品ID",
    "keyword": "关键词",
    "title": "商品标题",
    "price": "价格",
    "area": "地区",
    "url": "商品链接"
  }
}
```

### Bark

可填写完整地址：

```text
https://api.day.app/你的Key
```

也可以只填 Bark Key。

### Server 酱

可填写完整推送 URL，也可以只填 SendKey。

### Telegram

两种写法任选一种：

```text
botToken#chatId
```

或：

```text
https://api.telegram.org/bot<botToken>/sendMessage?chat_id=<chatId>
```

### 钉钉机器人

可填写完整机器人 Webhook：

```text
https://oapi.dingtalk.com/robot/send?access_token=xxx
```

也可以只填 `access_token`。

如果开启了加签：

```text
access_token#secret=SECxxx
```

或：

```text
https://oapi.dingtalk.com/robot/send?access_token=xxx#secret=SECxxx
```

## 数据保存位置

软件配置保存在 Windows 用户数据目录：

```text
C:\Users\<你的用户名>\AppData\Roaming\xianyu-supply-monitor
```

常见文件：

- `config.json`：关键词、推送方式、筛选条件等配置。
- `seen.json`：已见过商品的去重记录。
- `Partitions/`、`Local Storage/`：内置浏览器登录态和缓存。

删除整个目录会清空配置、去重记录和登录态。

## 开发

安装依赖：

```powershell
npm.cmd install
```

启动开发版：

```powershell
npm.cmd start
```

语法检查：

```powershell
node --check src/main.js
node --check src/preload.js
node --check src/monitor-preload.js
node --check src/xianyu-parser.js
node --check src/renderer/renderer.js
```

依赖安全检查：

```powershell
npm.cmd audit --omit=optional
```

## GitHub 发布

本项目包含 GitHub Actions：

- `.github/workflows/ci.yml`：PR / push 时做语法检查和 audit。
- `.github/workflows/release.yml`：推送 tag 时构建 Windows 安装包并发布到 GitHub Release。

发布版本示例：

```powershell
git tag v0.1.0
git push origin v0.1.0
```

## 常见问题

### 为什么第一次没有推送？

第一次扫描会把当前搜索结果记为“已见过”，避免大量旧商品刷屏。想测试推送可以点击“测试通知”，或者勾选“首次扫描也推送”。

### 为什么需要登录闲鱼？

闲鱼网页版的搜索数据和风控通常依赖登录态。软件会使用内置浏览器会话保存登录状态，不需要复制 Cookie。

### 如果闲鱼改版后失效怎么办？

如果运行日志一直显示“未解析到商品”，大概率是搜索接口或页面参数变了。可以在 issue 中提交日志、页面链接或截图，但请隐藏账号、token、Cookie 等敏感信息。

## 合规提醒

请合理设置轮询间隔，不要高频请求或批量抓取。本软件只适合个人低频提醒使用。

## 贡献

欢迎提交 issue 和 PR。请阅读：

- [CONTRIBUTING.md](./CONTRIBUTING.md)
- [SECURITY.md](./SECURITY.md)
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)

## 许可证

[MIT License](./LICENSE)
