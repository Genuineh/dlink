# DLink

[![Verify](https://github.com/Genuineh/dlink/actions/workflows/ci.yml/badge.svg)](https://github.com/Genuineh/dlink/actions/workflows/ci.yml)

本机优先的多屏 VNC 控制台：Tauri 2 + Next.js + noVNC，运行于 Windows 与 Android。
面向 niri + wayvnc 的多输出工作流，也适用于任何提供 VNC 的主机。

## 特性

- **多屏墙**：每个 VNC 端点一个画面，可 1–9 屏同时显示，自动/横排/竖排/宫格布局。
- **真正的传输加密**：网关终止 TLS；Tauri 的 Rust 层按 SHA-256 固定证书后建立 WSS 隧道，只把回环 WebSocket 交给 noVNC。
- **Android 友好**：内建 PC 布局虚拟键盘、粘滞修饰键、F1–F12、方向键、触感反馈、文本/剪贴板输入。
- **niri Mod 键**：默认映射 Super；快捷键条覆盖终端、关闭、总览、全屏、焦点、工作区等常用绑定。
- **不改变习惯**：物理键盘、虚拟键盘、niri 快捷键共用同一套 RFB `sendKey`；VNC 密码只在会话内存中。
- **可验证**：单元/集成测试、静态导出、本地 Android APK、GitHub Actions 的 Windows NSIS 构建。

## 架构

```
┌─────────────── Tauri app (Windows / Android) ───────────────┐
│  Next.js 静态 UI + noVNC RFB                                 │
│        │ ws://127.0.0.1:<ephemeral>                          │
│        ▼                                                     │
│  Rust tunnel (rustls, SHA-256 certificate pin)               │
└────────┼─────────────────────────────────────────────────────┘
         │ wss://<gateway>:6080/<route-token>  (TLS 1.2/1.3)
         ▼
┌────────────── Node gateway (LAN host) ──────────────────────┐
│  token → approved loopback VNC port                          │
│  127.0.0.1:5900 / 5901 / …                                   │
└──────────────────────────────────────────────────────────────┘
```

- 网关只连接启动时列出的 VNC 端口，客户端无法让它连接任意地址。
- 浏览器开发模式可以直连 `wss://`；原生应用始终走证书固定的 Rust 隧道。
- 每个画面独立连接、独立重连、独立 VNC 认证。

## 快速开始

要求：**Node.js ≥ 24**、**pnpm 12+**、OpenSSL 3+。Windows 构建另需 WebView2（GitHub
`windows-latest` 已自带）。Android 构建另需 Android SDK 36、NDK 27、JDK 17。

```bash
pnpm install
```

### 1. 启动 wayvnc（每个输出一个）

niri 下通常每个输出启动一个 wayvnc：

```bash
wayvnc --output=DP-1 127.0.0.1 5900
wayvnc --output=HDMI-A-1 127.0.0.1 5901
```

确认这些端口只监听回环地址。DLink 网关会再次强制连接到 `127.0.0.1:<port>`。

### 2. 生成证书和配对

```bash
pnpm gateway:setup -- --ports 5900,5901 --names DP-1,HDMI-A-1 --host 192.168.1.20
```

- 证书、私钥、路由令牌和配对文件写入 `gateway/.state/`（权限 `0700/0600`）。
- `--host` 必须是 Windows/Android 能访问到的 LAN IP；省略时会自动选一个非回环 IPv4。
- 重新运行会保留令牌和证书；要轮换令牌/证书加 `--force`。
- `pairing.json` 含访问令牌，不要提交到 Git（`.state/` 已忽略）。

### 3. 启动网关

```bash
pnpm gateway
```

默认监听 `0.0.0.0:6080`（可在 `gateway:setup` 时用 `--bind`、`--gateway-port` 修改）。
网关启动后只打印证书指纹和画面名，不打印令牌。

### 4. 配对客户端

打开 DLink → **导入配对** → 选择 `gateway/.state/pairing.json`。
Windows 与 Android 使用同一份配对文件。选中多个画面 → **开始控制**。

### 网页 / Tauri 开发

```bash
pnpm dev                 # 浏览器预览（直连 wss，需要系统信任网关证书）
pnpm tauri dev           # 推荐：走 Rust 证书固定隧道
```

浏览器直连自签网关时，需要把 `gateway/.state/cert.pem` 作为受信任的证书导入系统，
并确保配对地址中的主机名/IP 与证书 SAN 一致。Android/Windows 应用不需要导入证书。

## 移动端键盘与 niri

- 底部 **键盘** 按钮打开完整 PC 布局。
- **粘滞修饰键**：点一下 `Mod` / `Ctrl` / `Shift`，再按目标键，自动完成按下/释放。
- 按键栏含 `F1–12`、符号、全键、文本输入、方向键、Esc/Tab/Backspace/Enter。
- `Mod` 默认发送 Super_L。若 Windows 拦截 `Win+…` 快捷键，在设置里把 Mod 改为 Alt，
  并同步修改 niri 的 `Mod` 绑定。
- niri 快捷键条/面板直接发送 chords，不依赖系统输入法。
- **文本** 面板用于中文/emoji：优先“剪贴板 + 粘贴”，再发 `Ctrl+V`；终端可选 `Ctrl+Shift+V`。

物理键盘由 noVNC 处理；点击画面即把键盘焦点交给该画面。开启“按键广播”后，虚拟键盘和
快捷键会发送到所有已连接画面；物理键盘仍只发往焦点画面。

## 安全模型

| 层 | 措施 |
|---|---|
| 传输 | TLS 1.2/1.3；Node 网关只监听回环 VNC 上游 |
| 身份 | 客户端固定网关证书 SHA-256；不匹配立刻失败 |
| 授权 | 每个画面对应 192-bit 随机路径令牌；令牌不写入日志 |
| 进程 | Android release 仅允许 `127.0.0.1` 明文回环；其他明文流量禁用 |
| 凭据 | VNC 密码仅保存在本次应用会话内存，不写 localStorage / 文件 |
| UI | Tauri CSP 限制脚本、连接目标和资源来源 |

**限制**：VNC 自身的密码认证（DES）不是强认证。网关保护传输和访问令牌，但不要将 VNC
端口直接暴露到公网。跨互联网使用时，请在 WireGuard/Tailscale 等加密网络之上运行网关。

## 构建

### Android（本地）

```bash
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/27.0.12077973
pnpm tauri android build --debug --apk --target aarch64 --ci
```

本仓库的本地验证使用 Android SDK 36 / NDK 27 / JDK 17。产物位于：

```
src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

安装：

```bash
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

发布签名：在 `src-tauri/gen/android/` 配置 `keystore.properties` 与 release signingConfig，
再运行不带 `--debug` 的构建。当前 CI 只产出 **debug 签名** APK。

### Windows

本机无法验证 Windows 时使用 GitHub Actions（`.github/workflows/ci.yml`）：

- `Windows NSIS installer` job 在 `windows-latest` 上运行 `pnpm tauri build`，上传
  `src-tauri/target/release/bundle/nsis/*.exe`。
- 安装包未签名；Windows SmartScreen 会提示未知发布者，正式分发应配置代码签名。

本地 Windows：

```powershell
pnpm install
pnpm tauri build
```

### 校验

```bash
pnpm test                 # 配对/按键/布局/网关 WSS 集成测试
pnpm typecheck
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

GitHub Actions 还会执行 `cargo fmt --check`、`cargo clippy -D warnings`、Android APK 与
Windows NSIS 构建。

## 目录

```
app/                  Next.js 静态 UI 与设计系统
components/           仪表盘、多屏 Viewer、Pane、虚拟键盘、弹窗
lib/                  纯逻辑：配对、按键、布局、模型、传输、存储
gateway/              TLS 网关、证书/配对生成、集成测试
src-tauri/            Tauri 配置 + Rust 证书固定 WSS 隧道
tests/                Node 测试（直接导入 TypeScript 纯逻辑）
docs/                 ADR 与 TODO
```

## 已知限制

- 配对需要粘贴/选择 JSON，暂无二维码扫描。
- VNC 密码不持久化，重开应用需要重新输入。
- Windows 会保留部分 `Win+…` 系统快捷键；可把 niri Mod 改为 Alt。
- 目前 9 屏上限，单网关每画面最多 4 个并发客户端。
- 多屏弹出到独立本地窗口（detached panes）在 backlog 中。
