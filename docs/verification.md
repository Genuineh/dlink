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

## Android artifact

```
src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

- package `io.github.genuineh.dlink`
- minSdk 24, targetSdk 36, compileSdk 36
- `INTERNET`, `VIBRATE`, `ACCESS_LOCAL_NETWORK`
- `networkSecurityConfig` present; cleartext is limited to loopback in release

The attached physical Android device was locked at the keyguard, so the APK was
not launched on-device. UI behavior was exercised with mobile Chrome emulation
instead. Android runtime remains the main unverified platform.

## Pending

- GitHub Actions Windows NSIS build (unsigned) and Android CI artifact.
- On-device Android launch/input test (requires an unlocked device or emulator
  matching the built ABI).
