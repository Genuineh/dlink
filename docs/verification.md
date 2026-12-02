# Verification Log

Date: 2026-12-02

## GitHub Actions

Run 46851878917 (commit 59a0889) passed all jobs:

- Web and gateway: tests, typecheck, static export
- Rust tunnel: fmt, clippy, tests
- Android: clean debug APK artifact
- Windows: unsigned NSIS installer artifact

Run: <https://github.com/Genuineh/dlink/actions/runs/46851878917>

## Local checks

| Command | Result |
|---|---|
| `pnpm test` | 19 tests passed |
| `pnpm typecheck` | passed |
| `pnpm build` | static export produced in `out/` |
| `pnpm audit` | no known vulnerabilities (PostCSS overridden to 8.5.34) |
| `cargo fmt --check` | passed |
| `cargo clippy --all-targets -- -D warnings` | passed |
| `cargo test --lib` | 7 tests passed, including TLS pin accept/reject and TOFU fingerprint |
| Android debug build | clean `app-universal-debug.apk` produced |

## Simple-connect tests

- Gateway `/api/info` lists two screens without exposing VNC ports.
- `/api/auth` rejects missing credentials with 401 and accepts the configured
  account with 204.
- Simple WSS routes reject missing auth and proxy only after Basic auth.
- Pairing token routes remain accessible without Basic auth.
- Wrong password is rejected; consecutive failures are rate limited.
- Rust discovers the gateway, returns the observed certificate fingerprint, and
  verifies the gateway access account.
- A changed certificate fingerprint fails instead of silently re-pinning.

## Real Android device test

Device: vivo V2502A, Android 16, arm64-v8a, 1260×2800.

- Clean APK installed with `adb install -r`.
- The simplified home screen rendered: IP, port, access account, access password,
  connect button, and saved computers only.
- Two local wayvnc outputs were configured behind the gateway:
  `HDMI-A-1:5901`, `HDMI-A-2:5902`.
- Entering `192.168.0.110`, `6080`, `dlink`, and the gateway password connected
  through the real Tauri Rust tunnel and reached both screens.
- One saved computer contains both screens.
- Viewer showed `HDMI-A-1` / `HDMI-A-2` tabs; both streams stayed `已连接`.
- Switching to `HDMI-A-2` changed the visible active pane while both connections
  remained alive.
- After an app reload, tapping the saved computer prompted only for the access
  password; the machine/screen list persisted.
- Back returned from viewer to home without killing the app.
- The old pairing card was removed from the device after migration; pairing
  remains available through the advanced import.

## End-to-end input test

- Virtual keyboard rendered 51 keys at 369 CSS px viewport width.
- Sticky `Mod` + `A` from the virtual keyboard produced real X11 events in
  `xev`: `Super_L` press, `a` press/release, `Super_L` release.
- Physical Android `keyevent 29` reached Xvnc as `a` press/release.
- niri terminal shortcut produced `Super_L` + `Return` press/release in reverse
  release order.

## Android artifact details

- package `io.github.genuineh.dlink`
- minSdk 24, targetSdk 36, compileSdk 36
- `INTERNET`, `VIBRATE`, `ACCESS_LOCAL_NETWORK`
- `networkSecurityConfig` present; cleartext is limited to loopback in release
- debug-signed; release signing still needs a keystore
- local artifact: `dist/android/app-universal-debug.apk`
- sha256: `b9f2d39f2d700ecb6935a9772ebb9b5bf34db36c804f1b634ab581f2ea56518d`

## Windows artifact

- `dist/windows/DLink_0.1.0_x64-setup.exe` (from CI run 46851878917)
- sha256: `82983923376fe79222f0a4a09f29086ae8b8534be592c955bca8b1fe692e8c5f`
- unsigned; SmartScreen will warn

## Remaining gaps

- Simple connect uses TOFU for the first certificate trust. Strict first-use
  trust is available through pairing.
- Windows installer and Android APK are unsigned/debug-signed.
- Physical Android Meta combinations may be swallowed by the system; the virtual
  Mod and niri shortcut ribbon are verified.
- No QR pairing or detached second-window panes yet.
