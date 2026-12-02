# Verification Log

Date: 2026-12-02

## Local checks

| Command | Result |
|---|---|
| `pnpm test` | 15 tests passed |
| `pnpm typecheck` | passed |
| `pnpm build` | static export produced in `out/` |
| `pnpm audit` | no known vulnerabilities (PostCSS overridden to 8.5.34) |
| `cargo fmt --check` | passed |
| `cargo clippy --all-targets -- -D warnings` | passed |
| `cargo test --lib` | 5 tests passed, including TLS pin accept/reject |
| Android debug build | `app-universal-debug.apk` produced |

## GitHub Actions

Run: <https://github.com/Genuineh/dlink/actions/runs/46833280712>

All four jobs passed:

- Web and gateway: tests, typecheck, static export
- Rust tunnel: fmt, clippy, tests
- Android: SDK 36 / NDK 27 / JDK 17, debug APK uploaded
- Windows: unsigned NSIS installer uploaded

Windows installer (downloaded from CI):

```
dist/windows/DLink_0.1.0_x64-setup.exe
sha256 baeb47b732693910ae58c3d4b256042c97bd9f45a3a2d7eb9c79c98906cf6eff
```

Android debug APK (clean rebuild, single native library entry):

```
dist/android/app-universal-debug.apk
sha256 b94c13f99e09c70ecc1b88ec2f6dc4421c6e98898bdd68d370de57fb87d49723
```

## End-to-end browser test

Environment: two local TigerVNC servers (`:10` → 5910, `:11` → 5911), local TLS
gateway, Chrome with certificate errors ignored for the self-signed test gateway.

- Pairing document imported into a real app build via localStorage.
- One-pane and two-pane walls reached `已连接`; both noVNC canvases were live.
- Responsive checks at 1440×1000 and an emulated 390×844 touch viewport.
- Virtual keyboard rendered 51 keys at 390 px width without horizontal overflow.
- Sticky `Mod` + `A` from the virtual keyboard produced actual X11 events in
  `xev`: `Super_L` press, `a` press/release, `Super_L` release.
- Clicking the niri “终端” shortcut produced `Super_L` + `Return` press/release
  in reverse release order.
- No browser console errors in the final run (favicon added).

## Android artifact details

- package `io.github.genuineh.dlink`
- minSdk 24, targetSdk 36, compileSdk 36
- `INTERNET`, `VIBRATE`, `ACCESS_LOCAL_NETWORK`
- `networkSecurityConfig` present; cleartext is limited to loopback in release

The attached physical Android device was locked at the keyguard, so the APK was
not launched on-device. UI behavior was exercised with mobile Chrome emulation
instead. Android runtime remains the main unverified platform.

## Remaining gaps

- On-device Android launch/input test (requires an unlocked device or emulator
  matching the built ABI).
- Windows installer is unsigned, so SmartScreen will warn until code signing is
  configured.
- No QR pairing or detached second-window panes yet (backlog T6/T7).
