# DLink

[![Verify](https://github.com/Genuineh/dlink/actions/workflows/ci.yml/badge.svg)](https://github.com/Genuineh/dlink/actions/workflows/ci.yml)

本机优先的远程桌面客户端：Tauri 2 + Next.js + noVNC，运行于 Windows 与 Android。
连接一台电脑，只需输入 **IP + 访问账号 + 密码**；一台电脑的多个屏幕用顶部标签切换。

## 使用方式

### 电脑端（一次性设置）

要求：**Node.js ≥ 24**、**pnpm 12+**、OpenSSL 3+。

```bash
pnpm install

# 每个物理输出一个 wayvnc，只监听回环
# ~/.config/wayvnc/hdmi-a-2.conf:
#   address=127.0.0.1
#   port=5902
#   enable_auth=false
wayvnc -C ~/.config/wayvnc/local.conf
wayvnc -C ~/.config/wayvnc/hdmi-a-2.conf -o HDMI-A-2

# 生成 TLS 证书、访问账号、配对和画面路由
pnpm gateway:setup -- \
  --ports 5901,5902 \
  --names HDMI-A-1,HDMI-A-2 \
  --host 192.168.0.110 \
  --user dlink

# 启动网关
pnpm gateway
```

`gateway:setup` 会生成：

- `gateway/.state/access.txt`：简单连接用的账号和密码（权限 0600）
- `gateway/.state/pairing.json`：高级配对文件（旧流程）
- `gateway/.state/cert.pem` / `key.pem`：TLS 证书

把 `access.txt` 里的密码填到客户端即可。VNC 建议保持 `127.0.0.1` + `enable_auth=false`，
由 DLink 网关负责 TLS、访问密码和证书固定。

### 手机 / Windows 客户端

1. 打开 DLink
2. 输入电脑 IP（例如 `192.168.0.110`）
3. 端口默认 `6080`
4. 访问账号默认 `dlink`
5. 输入 `access.txt` 里的访问密码
6. 点 **连接**

连接成功后这台电脑会保存到首页。下次只需点 **连接** 并输入访问密码。

一台电脑有两个屏幕时：

- 只出现一张电脑卡片
- 控制台顶部显示 `HDMI-A-1` / `HDMI-A-2` 标签
- 点击标签即时切换；后台画面保持连接
- 不需要为两个屏幕分别建立/选择连接

## 特性

- **简单连接**：IP + 访问账号 + 密码，不暴露 WSS、令牌或证书指纹。
- **单电脑多屏**：一台电脑一个条目，屏幕标签切换。
- **Android 友好**：内建 PC 布局虚拟键盘、粘滞修饰键、F1–F12、方向键、触感反馈、文本/剪贴板输入。
- **niri Mod 键**：默认映射 Super；快捷键条覆盖终端、关闭、总览、全屏、焦点、工作区等。
- **传输安全**：TLS 1.2/1.3；Rust 层固定网关证书；网关访问密码使用 scrypt 哈希；失败登录限流。
- **高级兼容**：仍支持 `pairing.json` 导入已有配对，不影响旧的 token-only 路由。

## 架构

```
┌─────────────── Tauri app (Windows / Android) ───────────────┐
│  Next.js 静态 UI + noVNC RFB                                 │
│        │ ws://127.0.0.1:<ephemeral>                          │
│        ▼                                                     │
│  Rust tunnel (rustls, TOFU pin, Basic auth)                  │
└────────┼─────────────────────────────────────────────────────┘
         │ wss://<gateway>:6080/<simple-path> (TLS 1.2/1.3)
         ▼
┌────────────── Node gateway (LAN host) ──────────────────────┐
│  GET /api/info  → screen names + simple paths                │
│  Basic auth     → access account/password                    │
│  simple path    → 127.0.0.1:5901 / 5902 / …                  │
└──────────────────────────────────────────────────────────────┘
```

- `/api/info` 只公开画面名称和路径；连接需要 Basic 认证。
- 网关只连接启动时列出的回环 VNC 端口，不能作为任意代理。
- 每个屏幕独立 RFB 连接、独立重连；标签切换不重连。
- 首次简单连接采用 TOFU：客户端记住网关证书 SHA-256，以后变化会拒绝。
  需要严格首次信任时，使用高级配对文件。

## 安全模型

| 层 | 措施 |
|---|---|
| 传输 | TLS 1.2/1.3；VNC 上游仅回环 |
| 身份 | 首次连接固定网关证书 SHA-256；后续不匹配即失败 |
| 授权 | DLink 访问账号 + scrypt 密码哈希；失败登录按 IP 限流 |
| 路由 | 每块屏幕一条随机路径；不支持任意目标 |
| 本地 | Android release 仅允许 `127.0.0.1` 明文回环 |
| 凭据 | 访问密码与 VNC 密码只存本次会话内存，不写 localStorage |
| UI | Tauri CSP 限制脚本、连接目标和资源来源 |

**限制**：简单连接首次启动信任网关证书（TOFU）；配对模式提供更严格的首次信任。
VNC 自身密码认证较弱，推荐让 VNC 保持回环、由网关做访问控制。跨公网使用时请在
WireGuard/Tailscale 等加密网络之上运行网关。

## 高级：配对文件

如果不想在客户端输入网关访问密码，可以继续使用 token-only 配对：

1. 首页点 **导入配对文件**
2. 选择 `gateway/.state/pairing.json`
3. 导入后同样会归并为“一台电脑 + 多个屏幕标签”

配对路径不要求 Basic 认证，依靠 192-bit 随机路径；适合可信设备。

## 开发

```bash
pnpm dev                 # 浏览器预览（简单连接需 Tauri；配对可浏览器预览）
pnpm tauri dev           # 推荐：走 Rust 证书固定隧道
```

## 构建

### Android（本地）

```bash
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/27.0.12077973
pnpm tauri android build --debug --apk --target aarch64 --ci
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

当前产物为 debug 签名；发布签名需在 `src-tauri/gen/android/` 配置 keystore。

### Windows

GitHub Actions 的 `Windows NSIS installer` job 会运行 `pnpm tauri build` 并上传
`src-tauri/target/release/bundle/nsis/*.exe`。安装包未签名，SmartScreen 会提示未知发布者。

本地 Windows：

```powershell
pnpm install
pnpm tauri build
```

### 校验

```bash
pnpm test
pnpm typecheck
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml --lib
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

## 目录

```
app/                  Next.js 静态 UI 与设计系统
components/           Home、Viewer、Pane、虚拟键盘、弹窗
lib/                  纯逻辑：配对、按键、机器模型、传输、存储
gateway/              TLS 网关、访问账号、证书/配对生成、集成测试
src-tauri/            Tauri 配置 + Rust 证书固定 / 发现认证 WSS 隧道
tests/                Node 测试
docs/                 ADR、TODO、验证记录
```

## 已知限制

- 首次简单连接使用 TOFU；严格首次信任请使用配对文件。
- Windows 会保留部分 `Win+…` 系统快捷键；可把 niri Mod 改为 Alt。
- Android 物理 Meta 组合可能被系统拦截；虚拟 Mod 已验证可用。
- 后台标签会保持连接以支持即时切换，消耗一定带宽。
- 暂无二维码配对和独立窗口多屏。
