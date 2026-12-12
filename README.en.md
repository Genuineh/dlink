# DLink

[简体中文](README.md) · [English](README.en.md)

[![Verify](https://github.com/Genuineh/dlink/actions/workflows/ci.yml/badge.svg)](https://github.com/Genuineh/dlink/actions/workflows/ci.yml)

A Tauri 2 + Next.js + noVNC remote desktop client built for **niri + wayvnc**, with
Windows and Android targets. Connecting a computer only needs **IP + access account +
password**; multiple physical displays on that computer switch instantly via tabs.

> Version: `0.1.0` preview. See [docs/verification.md](docs/verification.md) for the
> verified environment and artifacts.

## Core features

| Feature | Description |
|---|---|
| Simple connect | The home screen is just IP, port, DLink access account, password, and Connect; no manual WSS URL or certificate fingerprint entry |
| One computer, many screens | A computer appears once. After connecting, `HDMI-A-1` / `HDMI-A-2` tabs switch the visible display |
| Instant screen switching | Inactive screens keep their RFB sessions, so switching back does not reconnect |
| Local zoom | The mobile dock enters a local 1×–4× viewport; one-finger drag pans, pinch zooms, and a tap still clicks the remote |
| Input method bridge | The mobile dock's Text button or the virtual keyboard's Text button opens a persistent input bar; the system IME composes locally, Enter sends, and the mode and terminal toggle are remembered |
| IME toggle | The 中/英 button in the shortcut ribbon or the shortcut panel sends `Ctrl+Space` to the remote desktop (the default fcitx5/ibus trigger) |
| Windows Mod substitute | Settings can map local `CapsLock`, right `Alt`, or right `Ctrl` to the remote Mod, bypassing Windows interception of `Win+…` |
| Custom shortcuts | Record any chord, name it, and it appears in the shortcut ribbon and panel; tapping sends it to the active screen |
| Android PC keyboard | Full QWERTY, sticky `Mod/Ctrl/Shift/Alt`, F1–F12, arrows, symbols, Esc/Tab/Enter/Backspace |
| niri Mod key | Super by default, configurable to Alt/Ctrl; shortcuts for terminal, close, overview, fullscreen, focus, workspaces |
| Text / clipboard | CJK and emoji via clipboard + paste; `Ctrl+Shift+V` for terminals |
| Certificate pinning | The Rust layer records the gateway SHA-256 on first use (TOFU) and rejects later changes |
| Gateway access control | scrypt password hashing, failed-login rate limiting, per-screen random paths, approved loopback VNC ports only |
| Advanced pairing | `pairing.json` token-only import remains available for strict first-use trust or automation |

## Support matrix

### Platforms

| Platform | Status | Notes |
|---|---|---|
| Linux host gateway | ✅ Verified | Node gateway, TLS, access account, two wayvnc outputs tested |
| Android client | ✅ Real-device tested | vivo V2502A / Android 16 / arm64; debug APK; tab switching, saved-machine unlock, virtual/physical keyboard, back navigation verified |
| Windows client | ✅ CI build | Windows NSIS installer produced by GitHub Actions; no local Windows runtime regression; unsigned |
| Browser development | ⚠️ Partial | Useful for UI and pairing import; simple connect needs the Tauri Rust commands |
| Windows runtime | ⏳ Not locally verified | Requires installing the NSIS package on real Windows to verify WebView2, input, and pinning |

### Screens and input

| Capability | Status |
|---|---|
| Multi-screen switching | ✅ Verified with 2 screens; code allows up to 16 screens per machine and 16 Rust tunnels per app session |
| Saved computers | ✅ Up to 16 saved; one computer open at a time |
| Virtual keyboard chords | ✅ `Mod + A` produced real `Super_L` + `a` events in Xvnc on a phone |
| Physical keyboard | ✅ Android `keyevent 29` reached the remote; Windows pending runtime verification |
| niri shortcuts | ✅ Terminal shortcut produced `Super_L + Return`; Super/Alt/Ctrl remap supported |
| CJK / emoji input | ✅ Via clipboard + paste; per-character Unicode keysyms may not work in every Wayland app |
| Two-way clipboard | ✅ Implemented; depends on the target VNC/application supporting clipboard extensions |
| Mouse / touch | ✅ Handled by noVNC; touch maps to mouse |
| Remote audio | ❌ Not supported (VNC carries no audio) |

### VNC and networking

| Item | Support |
|---|---|
| wayvnc + niri | ✅ Recommended; one loopback wayvnc per output |
| Generic RFB VNC | ✅ Depending on the security types noVNC supports |
| VNC password auth | ✅ Classic VNC auth prompting is supported |
| VeNCrypt/TLS subtypes | ⚠️ Only some combinations work in noVNC; the current 5900 VeNCrypt/TLS config could not negotiate — keep VNC on loopback without auth and let the gateway authenticate |
| UDP/TCP | ✅ Clients connect only to the gateway over WSS; the gateway connects to VNC upstream |
| LAN | ✅ Any phone-reachable `192.168.x.x:6080` |
| Cross-internet | ⚠️ Put the gateway behind WireGuard/Tailscale/OpenVPN; do not expose it publicly |
| OpenVPN management | ❌ DLink does not manage OpenVPN; the VPN provides network reachability, DLink connects to the gateway address |

## Quick start

Requirements: **Node.js 24+**, **pnpm 12+**, OpenSSL 3+. Android builds also need SDK 36 / NDK 27 / JDK 17; Windows runtime needs WebView2.

### 1. Prepare wayvnc on the host

Start one **loopback-only** wayvnc per physical output:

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

Verify that each instance captures a different output:

```bash
wayvncctl -S /run/user/1000/wayvncctl-hdmi-a-1 output-list
wayvncctl -S /run/user/1000/wayvncctl-hdmi-a-2 output-list
```

The `*` marker must point at `HDMI-A-1` for the first instance and `HDMI-A-2`
for the second. If a display is hot-plugged after wayvnc starts, `-o` can fall
back to the first output; switch it with
`wayvncctl -S <socket> output-set HDMI-A-2`.

> Do not expose VNC directly to the LAN. The DLink gateway owns TLS, access
> authentication, and certificate pinning.

### 2. Generate the gateway configuration

```bash
pnpm install

pnpm gateway:setup -- \
  --ports 5901,5902 \
  --names HDMI-A-1,HDMI-A-2 \
  --host 192.168.0.110 \
  --user dlink
```

Options:

- `--password '...'` sets the access password; otherwise one is generated.
- `--gateway-port 6080` sets the gateway port.
- `--bind 0.0.0.0` sets the listen address.
- `--force` rotates route tokens; it does not change the access password.

Generated files:

```
gateway/.state/access.txt      # access account/password, mode 0600
gateway/.state/pairing.json    # advanced pairing document
gateway/.state/cert.pem        # TLS certificate
gateway/.state/key.pem         # TLS private key
```

### 3. Start the gateway

```bash
pnpm gateway
```

Clients use the TLS endpoint at `<host>:6080` (over `wss://`). Allow the port on the
firewall and only expose it on a trusted network or VPN.

### 4. Connect the client

1. Open DLink
2. Enter the computer IP, e.g. `192.168.0.110`
3. Port: `6080`
4. Account: `dlink`
5. Password: the value in `gateway/.state/access.txt`
6. Tap **Connect**

The computer is saved on the home screen. Afterwards, just tap Connect and enter the
access password; it is never written to localStorage and only lives in the current app
session memory.

### 5. Switch screens

After connecting, the top bar shows `HDMI-A-1` / `HDMI-A-2`:

- Tap a tab to switch the visible display
- Both screens stay connected, so switching back does not reconnect
- Keyboard, shortcuts, text, and clipboard apply to the active tab

### 6. Zoom into the terminal

On a phone, tap **Zoom** in the bottom dock to enter a 2× local viewport:

- One-finger drag pans the current viewport
- Pinch adjusts between 1× and 4×
- A tap still sends a remote left click; dragging does not click
- Tap **Fit** in the top-right badge, or tap the dock button again, to return to 1×
- Zoom changes only the local viewport; the remote resolution is unchanged, and
  1× restores normal remote touch input

## Security model

| Layer | Measure |
|---|---|
| Transport | TLS 1.2/1.3; VNC upstream limited to configured `127.0.0.1` ports |
| Client identity | Rust TOFU-pins the gateway SHA-256; later changes fail |
| Gateway auth | Access account + scrypt password hash; per-IP failed-login rate limiting |
| Routes | Random path per screen; the gateway cannot connect to arbitrary targets |
| Android local | Release allows cleartext only for `127.0.0.1`; other cleartext is disabled |
| Credentials | Access and VNC passwords exist only in the current session; not persisted |
| WebView | Tauri CSP restricts scripts, connections, and resources |

**Note**: Simple connect uses TOFU on first use and cannot prevent an active MITM during
that first handshake. Use the `pairing.json` advanced import when strict first-use trust
is required. VNC's own password auth is weak; keep VNC on loopback and let the gateway
authenticate.

## Keyboard, text, and niri

- **Virtual keyboard**: the bottom keyboard button opens a full PC layout; sticky
  modifiers make touch chords practical.
- **Physical keyboard**: click a pane to focus it; noVNC handles key events. Normal
  Android hardware keys were verified.
- **niri Mod**: sends `Super_L` by default. Windows reserves some `Win+…` combinations;
  switch Mod to Alt and update the niri configuration if needed.
- **Windows physical Mod**: Settings → Input → Local Mod key maps `CapsLock`, right
  `Alt`, or right `Ctrl` to the remote Mod, so chords never depend on the
  intercepted Win key. The mapped key is not forwarded itself while a screen is
  focused, and typing in DLink's own fields is unaffected.
- **Custom shortcuts**: Settings → Input → Edit shortcuts, or the shortcut panel's
  "Custom" button. Hold modifiers, then press the main key; name the chord, and it
  appears in the shortcut ribbon and panel. `Esc` cancels recording, and
  "Insert Mod" adds the remote Mod when recording on a keyboard that cannot send it.
- **Shortcut panel**: terminal, close, overview, fullscreen, maximize column, tabbed
  column, focus movement, workspaces, and more.
- **Text input**: use clipboard + paste for CJK/emoji; terminals can use `Ctrl+Shift+V`.
- **Input method bridge**: the mobile dock's Text button, the virtual keyboard's Text
  button, or the desktop header's input icon opens a persistent input bar. The system IME composes locally, Enter
  sends and clears, and `Shift+Enter` inserts a newline. Mode (auto/paste/type),
  terminal paste, and send-Enter persist; auto mode switches to clipboard paste as
  soon as the text contains CJK or emoji.
- **IME toggle**: the 中/英 button in the shortcut ribbon or the shortcut panel sends
  `Ctrl+Space` to the remote desktop, the default fcitx5/ibus trigger. If the remote
  IME uses another chord, record it with the panel's custom shortcut editor.
- **Android physical Meta**: may be swallowed by the OS; the built-in virtual Mod and
  shortcut ribbon were verified.

## Architecture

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

## Development

```bash
pnpm install
pnpm dev                 # browser UI development; simple connect needs Tauri
pnpm tauri dev           # recommended: real Rust tunnel
pnpm test                # gateway/auth/model/keys/layout
pnpm typecheck
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

## Build

### Keep the gateway running (systemd user service)

`pnpm gateway` is for debugging. For continuous use install it as a user service:
it comes back after the terminal closes, an SSH disconnect, or a crash.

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
Description=DLink TLS gateway (wayvnc to WSS)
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

Day to day:

```bash
systemctl --user status dlink-gateway.service    # state, memory, CPU
systemctl --user restart dlink-gateway.service   # restart
journalctl --user -u dlink-gateway.service -f    # logs
systemctl --user disable --now dlink-gateway.service  # stop being resident
```

The daemon runs from a **copy** under `~/.local/share/dlink/gateway`, so after
changing the repository you must copy `server.mjs` / `lib.mjs` / `setup.mjs`
again and restart. Certificates and routes live in `~/.config/dlink/gateway`;
reusing the existing `cert.pem` keeps already-pinned clients valid.

### Android

Requirements: Android SDK 36, NDK 27, JDK 17.

```bash
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/27.0.12077973
pnpm tauri android build --debug --apk --target aarch64 --ci
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

The current artifact is debug-signed; configure a release keystore for distribution.

### Windows

GitHub Actions runs `pnpm tauri build` on `windows-latest` and produces an unsigned NSIS
installer:

```
src-tauri/target/release/bundle/nsis/*.exe
```

Local Windows:

```powershell
pnpm install
pnpm tauri build
```

The installer is unsigned, so SmartScreen will warn. WebView2 is required at runtime.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Phone cannot reach 6080 | Confirm phone/host routing and firewall; `curl -k https://<IP>:6080/healthz` |
| Wrong access password | Check `gateway/.state/access.txt`, or run `gateway:setup --password 'new'` and restart the gateway |
| Certificate fingerprint changed | Remove and re-add the computer; or re-establish strict trust with `pairing.json` |
| Second screen fails | Check the matching wayvnc is running on 5902 (`ss -ltn`) |
| Both tabs show the same picture | Both wayvnc instances may capture one output; check `wayvncctl -S <socket> output-list` and `output-set HDMI-A-2` |
| VNC authentication fails | Prefer wayvnc on `127.0.0.1` with `enable_auth=false`; authenticate at the DLink gateway |
| CJK input fails | Use the text panel's clipboard + paste instead of Unicode keysyms |
| Physical Win key does nothing | Windows intercepts the combination; map Mod to Alt or use the shortcut ribbon |
| Changing the quality preset has no visible effect | With H.264 negotiated the picture quality is chosen by wayvnc; the preset only affects the Tight/JPEG fallback |
| Windows `Win+…` conflicts | In Settings → Input → Local Mod key, pick `CapsLock`, right `Alt`, or right `Ctrl`; holding it sends the remote `Mod` without the intercepted Win key |
| No screen tabs | The computer has only one configured screen, or `/api/info` returned fewer screens |

## Known limitations

- Windows installer and Android APK are not production-signed.
- The Windows client has CI build verification only, not a local runtime regression.
- Simple connect uses TOFU; use advanced pairing for strict first-use trust.
- Physical Android Meta combinations may be intercepted by the system.
- Background tabs remain connected for instant switching and consume some bandwidth.
- No QR pairing, audio, file transfer, or detached multi-window screens yet.
- Some VeNCrypt/TLS variants are not supported by noVNC.

## Repository layout

```
app/                  Next.js static UI
components/           Home, Viewer, Pane, virtual keyboard, dialogs
lib/                  Pairing, machine model, keys, transport, storage
gateway/              TLS gateway, access auth, certificate/pairing generation
src-tauri/            Tauri config + Rust pinning/discovery tunnel
tests/                Node tests
docs/                 ADRs, TODO, verification log
```

## Documentation

- [ADR: gateway residency and performance baseline](docs/decisions/0003-gateway-user-service.md)
- [ADR: simple login and screen tabs](docs/decisions/0002-simple-gateway-login.md)
- [Original architecture ADR](docs/decisions/0001-vnc-client-architecture.md)
- [Verification log](docs/verification.md)
- [TODO](docs/TODO.md)

## License

[MIT](LICENSE)
