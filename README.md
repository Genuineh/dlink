# DLink

[简体中文](README.md) · [English](README.en.md)

[![Verify](https://github.com/Genuineh/dlink/actions/workflows/ci.yml/badge.svg)](https://github.com/Genuineh/dlink/actions/workflows/ci.yml)

Tauri 2 + Next.js + noVNC 的远程桌面客户端，面向 **niri + wayvnc**，同时适用于
Windows 和 Android。连接一台电脑只需要 **IP + 访问账号 + 密码**；一台电脑的多个
物理屏幕用顶部标签即时切换。

> 当前版本：`0.3.0` preview。已验证环境与产物见 [docs/verification.md](docs/verification.md)。

## 核心功能

| 功能 | 说明 |
|---|---|
| 简单连接 | 首页只保留 IP、端口、DLink 访问账号、密码和连接按钮；不再需要手动粘贴 WSS 地址或证书指纹 |
| 单电脑多屏 | 一台电脑只出现一张卡片；连接后顶部显示 `HDMI-A-1` / `HDMI-A-2` 标签，手机还可点画面黑边或右下角切换条 |
| 局部放大 | 手机端底部“放大”进入缩放；单指拖动平移，双指捏合 1×–4×，轻点仍发送远端点击 |
| 输入法直连 | 底部“文本”或虚拟键盘顶部“文本”一键打开常驻输入条；系统输入法本地组词，回车即发，可切自动/粘贴/键入并记住偏好 |
| 中/英切换 | 键盘上方快捷条或快捷键面板的“中/英”按钮向远端发送 `Ctrl+Space`（fcitx5/ibus 默认切换键） |
| Windows Mod 替代键 | 设置里可把本地 `CapsLock` / 右 `Alt` / 右 `Ctrl` 当作远端 Mod，绕开系统对 `Win+…` 的拦截 |
| 自定义快捷键 | 设置或快捷键面板里录制任意按键组合，命名后出现在快捷键条和面板中，点击即发送 |
| 后台连接 | 未激活的屏幕保持 RFB 连接，切回时不重连；适合两块物理输出来回操作 |
| Android PC 键盘 | 完整 QWERTY、粘滞 `Mod/Ctrl/Shift/Alt`、F1–F12、方向键、符号、Esc/Tab/Enter/Backspace |
| niri Mod 键 | 默认 Super；可切换 Alt/Ctrl；内置终端、关闭、总览、全屏、焦点、工作区等快捷键 |
| 文本/剪贴板 | 中文/emoji 可通过剪贴板 + 粘贴输入；支持终端 `Ctrl+Shift+V` |
| 本地证书固定 | Rust 层首次连接以 TOFU 记住网关 SHA-256，后续证书变化直接拒绝 |
| 网关访问控制 | scrypt 密码哈希、失败登录限流、每块屏幕随机路径、只代理已批准的回环 VNC 端口 |
| 高级配对 | 保留 `pairing.json` token-only 导入，适合需要严格首次信任或自动化部署的场景 |

## 支持情况

### 平台

| 平台 | 状态 | 说明 |
|---|---|---|
| Linux 主机网关 | ✅ 已验证 | Node gateway、TLS、访问账号、两台 wayvnc 双屏实测 |
| Android 客户端 | ✅ 真机验证 | vivo V2502A / Android 16 / arm64；debug APK；已测试双屏切换、保存电脑解锁、虚拟/物理键盘、返回键 |
| Windows 客户端 | ✅ CI 构建通过 | Windows NSIS 安装包由 GitHub Actions 产出；本机未做 Windows 运行时回归；安装包未签名 |
| 浏览器开发模式 | ⚠️ 部分支持 | 可用于 UI 开发与配对文件；简单连接依赖 Tauri Rust 命令，浏览器不可用 |
| Windows 运行时 | ⏳ 未本地验证 | 需要在实际 Windows 上安装 NSIS 包验证 WebView2、输入和证书固定 |

### 画面与输入

| 能力 | 状态 |
|---|---|
| 多屏切换 | ✅ 2 屏真机实测；代码支持单机最多 16 屏、应用会话最多 16 条 Rust 隧道 |
| 多台电脑保存 | ✅ 首页最多保存 16 台；一次打开一台电脑 |
| 虚拟键盘组合键 | ✅ 真机 `Mod + A` 在 Xvnc 中产生真实 `Super_L` + `a` 事件 |
| 物理键盘 | ✅ Android `keyevent 29` 实测到达远端；Windows 待运行时验证 |
| niri 快捷键 | ✅ “终端”产生 `Super_L + Return`；支持 Super/Alt/Ctrl 重映射 |
| 中文/emoji 输入 | ✅ 通过剪贴板 + 粘贴；逐字 Unicode keysym 在部分 Wayland 应用可能不生效 |
| 剪贴板双向 | ✅ 已实现；依赖目标 VNC/应用是否支持剪贴板扩展 |
| 鼠标/触控 | ✅ noVNC RFB 原生处理；Android 触控映射为鼠标 |
| 远程音频 | ❌ 不支持（VNC 不承载音频） |

### VNC / 网络

| 项目 | 支持情况 |
|---|---|
| wayvnc + niri | ✅ 推荐；每个输出一个回环 wayvnc |
| 通用 RFB VNC | ✅ 取决于 noVNC 支持的安全类型 |
| VNC 密码认证 | ✅ classic VNC auth 可提示输入 |
| VeNCrypt/TLS 子类型 | ⚠️ noVNC 仅支持部分组合；当前 5900 的 VeNCrypt/TLS 配置无法协商，推荐 VNC 回环无认证、网关做认证 |
| UDP/TCP 传输 | ✅ 客户端只连接网关 WSS；上游由网关连接 VNC |
| 局域网 | ✅ 手机可达 `192.168.x.x:6080` 即可 |
| 跨公网 | ⚠️ 建议放在 WireGuard/Tailscale/OpenVPN 等加密网络后，不要直接暴露网关 |
| OpenVPN 管理 | ❌ DLink 不管理 OpenVPN；VPN 负责网络可达性，DLink 只连接网关地址 |

## 快速开始

环境要求：**Node.js ≥ 24**、**pnpm 12+**、OpenSSL 3+。Android 构建另需 SDK 36 / NDK 27 / JDK 17；Windows 运行时需 WebView2。

### 1. 电脑端准备 wayvnc

每个物理输出启动一个 **只监听回环** 的 wayvnc：

```ini
# ~/.config/wayvnc/hdmi-a-1.conf
address=127.0.0.1
port=5901
enable_auth=false
```

```ini
# ~/.config/wayvnc/hdmi-a-2.conf
address=127.0.0.1
port=5902
enable_auth=false
```

```bash
wayvnc -C ~/.config/wayvnc/hdmi-a-1.conf -o HDMI-A-1 -S /run/user/1000/wayvncctl-hdmi-a-1
wayvnc -C ~/.config/wayvnc/hdmi-a-2.conf -o HDMI-A-2 -S /run/user/1000/wayvncctl-hdmi-a-2
```

启动后确认两个实例抓取的是不同输出：

```bash
wayvncctl -S /run/user/1000/wayvncctl-hdmi-a-1 output-list
wayvncctl -S /run/user/1000/wayvncctl-hdmi-a-2 output-list
```

两次输出里带 `*` 的应分别是 `HDMI-A-1` 和 `HDMI-A-2`。如果显示器在 wayvnc
启动后才热插拔，`-o` 可能回退到第一个输出；用
`wayvncctl -S <socket> output-set HDMI-A-2` 手动切换。

> VNC 不直接暴露到局域网。DLink 网关负责 TLS、访问账号和证书固定。

### 2. 生成网关配置

```bash
pnpm install

pnpm gateway:setup -- \
  --ports 5901,5902 \
  --names HDMI-A-1,HDMI-A-2 \
  --host 192.168.0.110 \
  --user dlink
```

可选参数：

- `--password '...'`：指定访问密码；省略时自动生成。
- `--gateway-port 6080`：网关端口。
- `--bind 0.0.0.0`：监听地址。
- `--force`：轮换路径令牌（不会改访问密码）。

生成文件：

```
gateway/.state/access.txt      # 简单连接账号/密码，0600
gateway/.state/pairing.json    # 高级配对文件
gateway/.state/cert.pem        # TLS 证书
gateway/.state/key.pem         # TLS 私钥
```

### 3. 启动网关

```bash
pnpm gateway
```

客户端连接 `192.168.0.110:6080`（实际为 `wss://`）。确保防火墙允许该端口，且只在可信网络/VPN 内开放。

### 4. 客户端连接

1. 打开 DLink
2. 输入电脑 IP：`192.168.0.110`
3. 端口：`6080`
4. 账号：`dlink`
5. 密码：`gateway/.state/access.txt` 中的密码
6. 点 **连接**

连接成功后电脑会出现在“已保存的电脑”。之后只需点连接并输入访问密码；密码不会
写入 localStorage，只保存在当前应用会话内存。

### 5. 双屏切换

连接后顶部出现 `HDMI-A-1` / `HDMI-A-2` 标签：

- 点击标签切换当前屏幕
- 手机端也可点画面黑边或右下角的 `‹ 屏幕名 ›` 切换条；点远程画面本身仍发送鼠标点击
- 两块屏幕都保持连接，切回不重连
- 键盘、快捷键、文本和剪贴板只作用于当前标签

### 6. 放大终端画面

手机上看 1920×1080 终端时，底部点 **放大** 进入 2× 缩放：

- 单指拖动平移当前视口
- 双指捏合在 1×–4× 之间缩放
- 轻点发送远端左键点击；拖动不会误点
- 右上角徽标点 **适应**，或再次点底部按钮，恢复 1×
- 缩放只改变本地视口，不修改远端分辨率；1× 时恢复原有远端触控

## 安全模型

| 层 | 措施 |
|---|---|
| 传输 | TLS 1.2/1.3；VNC 上游只允许 `127.0.0.1` 已配置端口 |
| 客户端身份 | Rust 首次 TOFU 固定网关证书 SHA-256；后续不匹配即失败 |
| 网关认证 | 访问账号 + scrypt 密码哈希；每 IP 失败限流 |
| 路由 | 每块屏幕随机路径；网关不能连接任意目标 |
| Android 本地 | release 只允许 `127.0.0.1` 明文回环，其他明文禁用 |
| 凭据 | 访问密码与 VNC 密码只存在当前会话内存，不写入本地存储 |
| WebView | Tauri CSP 限制脚本、连接和资源来源 |

**注意**：首次简单连接使用 TOFU，无法防御首次握手时的主动 MITM。需要更严格的首次
信任时使用 `pairing.json` 高级导入。VNC 自身密码认证较弱，推荐保持回环、由网关认证。

## 键盘、文本与 niri

- **虚拟键盘**：底部键盘按钮打开完整 PC 布局；粘滞修饰键适合触屏组合键。
- **物理键盘**：点击画面聚焦后由 noVNC 处理；Android 硬件键盘已验证普通按键。
- **niri Mod**：默认发送 `Super_L`。Windows 会拦截部分 `Win+…`，可在设置改为 Alt 并同步 niri 配置。
- **Windows 物理键盘 Mod**：在设置 → 输入 → 本地 Mod 替代键选择 `CapsLock`、右 `Alt` 或右 `Ctrl`；按住该键即向远端发送 `Mod`，不再经过被系统拦截的 `Win` 组合。
- **自定义组合键**：设置 → 输入 → 编辑组合，或快捷键面板底部“自定义组合”。按修饰键再按主键即可录入，可命名、编辑、删除；保存后出现在快捷键条前部与面板“自定义”分组，点击即发送到当前画面。录入时 `Esc` 取消，`Mod` 可用“插入 Mod”按钮添加。
- **快捷键面板**：终端、关闭、总览、全屏、最大化列、标签列、焦点移动、工作区等。
- **文本输入**：中文/emoji 优先使用“剪贴板 + 粘贴”；终端可切换 `Ctrl+Shift+V`。
- **输入法直连**：点底部“文本”、虚拟键盘顶部“文本”或桌面顶部输入图标打开常驻输入条。系统输入法在本地组词，提交后才发到远端，回车即发送并清空；`Shift+Enter` 换行。面板内可切换自动/粘贴/键入、终端模式、发送后回车，偏好会保存。自动模式遇到中文或 emoji 自动改用剪贴板粘贴。
- **中/英切换**：键盘上方快捷条或快捷键面板的“中/英”按钮向远端发送 `Ctrl+Space`，用于切换远端桌面的输入法（fcitx5/ibus 默认）。若远端配置了其他切换键，可在快捷键面板用“自定义组合”录入。
- **Android 物理 Meta**：可能被系统拦截；内建虚拟 Mod 和快捷键条已验证可用。

## 架构

```
┌─────────────── Tauri app (Windows / Android) ───────────────┐
│  Next.js static UI + noVNC RFB                               │
│        │ ws://127.0.0.1:<ephemeral>                          │
│        ▼                                                     │
│  Rust tunnel (rustls, TOFU pin, Basic auth)                  │
└────────┼─────────────────────────────────────────────────────┘
         │ wss://<gateway>:6080/<screen-path>   TLS 1.2/1.3
         ▼
┌────────────── Node gateway (LAN host) ──────────────────────┐
│  GET /api/info   → screen names + simple paths               │
│  GET /api/auth   → validate access account                   │
│  screen path     → 127.0.0.1:5901 / 5902 / …                 │
└──────────────────────────────────────────────────────────────┘
```

## 开发

```bash
pnpm install
pnpm dev                 # 浏览器 UI 开发；简单连接需 Tauri
pnpm tauri dev           # 推荐：真实 Rust 隧道
pnpm test                # 网关/认证/模型/键盘/布局
pnpm typecheck
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

## 构建

### 网关常驻（systemd 用户服务）

`pnpm gateway` 适合调试；长期运行请装成用户服务，终端关闭、SSH 断开或进程崩溃后都会自动拉起。

```bash
DATA=$HOME/.local/share/dlink/gateway
STATE=$HOME/.config/dlink/gateway

install -d -m 0755 "$DATA" && install -d -m 0700 "$STATE"
install -m 0644 gateway/server.mjs gateway/lib.mjs gateway/setup.mjs "$DATA/"
install -m 0644 gateway/.state/cert.pem "$STATE/cert.pem"
install -m 0600 gateway/.state/key.pem gateway/.state/routes.json gateway/.state/pairing.json "$STATE/"
printf '{"name":"dlink-gateway-runtime","private":true,"type":"module","dependencies":{"ws":"^8.18.0"}}\n' > "$DATA/package.json"
(cd "$DATA" && pnpm install --prod --ignore-scripts)

install -d -m 0755 "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/dlink-gateway.service" <<'UNIT'
[Unit]
Description=DLink TLS 网关（wayvnc → WSS）
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
WorkingDirectory=%h/.local/share/dlink/gateway
ExecStart=/usr/bin/env node %h/.local/share/dlink/gateway/server.mjs --state %h/.config/dlink/gateway
Restart=always
RestartSec=3
LogRateLimitIntervalSec=30s
LogRateLimitBurst=200
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only

[Install]
WantedBy=default.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now dlink-gateway.service
loginctl enable-linger "$USER"
```

日常操作：

```bash
systemctl --user status dlink-gateway.service    # 状态与内存/CPU
systemctl --user restart dlink-gateway.service   # 重启
journalctl --user -u dlink-gateway.service -f    # 日志
systemctl --user disable --now dlink-gateway.service  # 停止常驻
```

运行时是 `~/.local/share/dlink/gateway` 下的**副本**，改完仓库代码后需要重新拷贝
`server.mjs` / `lib.mjs` / `setup.mjs` 再 restart，服务不会跟随工作区变化。
证书与路由放在 `~/.config/dlink/gateway`；复用原来的 `cert.pem` 可让客户端已固定的
指纹继续有效。

### Android

要求：Android SDK 36、NDK 27、JDK 17。

```bash
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/27.0.12077973
pnpm tauri android build --debug --apk --target aarch64 --ci
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

当前产物为 debug 签名；发布需要配置 release keystore。

### Windows

GitHub Actions 在 `windows-latest` 上运行 `pnpm tauri build`，生成未签名 NSIS 安装包：

```
src-tauri/target/release/bundle/nsis/*.exe
```

本地 Windows：

```powershell
pnpm install
pnpm tauri build
```

Windows 安装包未签名，SmartScreen 会提示未知发布者。运行时需要 WebView2。

## 故障排查

| 现象 | 处理 |
|---|---|
| 手机连不上 6080 | 确认手机和电脑网络互通；检查防火墙；`curl -k https://<IP>:6080/healthz` |
| 访问密码错误 | 重新查看 `gateway/.state/access.txt`，或运行 `gateway:setup --password '新密码'` 后重启网关 |
| 证书指纹变化 | 删除该电脑重新添加；或使用 `pairing.json` 重新建立严格信任 |
| 第二个屏幕打不开 | 检查对应的 wayvnc 是否在 5902 端口运行，`ss -ltn` |
| 切换标签后画面一样 | 两个 wayvnc 可能都抓取了同一个输出；用 `wayvncctl -S <socket> output-list` 看 `*`，再用 `output-set HDMI-A-2` 切到不同输出 |
| VNC 认证失败 | 建议 wayvnc 使用 `127.0.0.1` + `enable_auth=false`，由 DLink 网关认证 |
| 中文输入无效 | 使用文本面板的“剪贴板 + 粘贴”，不要逐字 keysym |
| 物理 Win 键无反应 | Windows 系统快捷键拦截；改用 Alt 映射或屏幕快捷键条 |
| 调整“质量预设”看不出变化 | 协商到 H.264 时画质由 wayvnc 决定；质量预设只影响 Tight/JPEG 回退路径 |
| 没有画面标签 | 该电脑只配置了一块屏幕，或 `/api/info` 返回不足 |

## 已知限制

- Windows 安装包/Android APK 未做正式代码签名。
- Windows 客户端尚未在实际 Windows 机器上做运行时回归，仅 CI 构建验证。
- 首次简单连接使用 TOFU；严格首次信任请用高级配对。
- 物理 Android Meta 组合可能被系统吞掉。
- 后台标签保持连接会消耗一定带宽。
- 暂无二维码配对、音频、文件传输、独立窗口多屏。
- VNC 的 VeNCrypt/TLS 部分组合不被 noVNC 支持。

## 目录

```
app/                  Next.js 静态 UI
components/           Home、Viewer、Pane、虚拟键盘、弹窗
lib/                  配对、机器模型、按键、传输、存储
gateway/              TLS 网关、访问认证、证书/配对生成
src-tauri/            Tauri 配置 + Rust 证书固定/发现认证隧道
tests/                Node 测试
docs/                 ADR、TODO、验证记录
```

## 文档

- [架构决策：网关常驻与性能基线](docs/decisions/0003-gateway-user-service.md)
- [架构决策：简单登录与屏幕标签](docs/decisions/0002-simple-gateway-login.md)
- [原架构决策](docs/decisions/0001-vnc-client-architecture.md)
- [验证记录](docs/verification.md)
- [TODO](docs/TODO.md)

## 许可证

[MIT](LICENSE)
