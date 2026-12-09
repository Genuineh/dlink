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

## 2026-12-03 screen switching update

- Rebuilt the debug APK from the current tree and installed it on the same
  vivo V2502A / Android 16 device.
- Top `HDMI-A-1` / `HDMI-A-2` tabs are now 34 CSS px high; both tabs still
  switch the active pane without reconnecting.
- The bottom-right `‹ 屏幕名 ›` switcher is visible in the viewer; physical
  prev/next taps switched both ways.
- Tapping the black letterbox above/below the remote canvas switched screens.
- Tapping the remote canvas itself did not switch screens, so remote mouse
  input still reaches noVNC.
- `pnpm test` (20 tests), `pnpm typecheck`, `pnpm build`, and the Android debug
  build passed after the change.

### Duplicate picture diagnosis

- The active tab changed while both RFB canvases had the same downsampled PNG
  hash (`4005198923`), so the client was not reusing one canvas node.
- `wayvncctl -S /run/user/1000/wayvncctl-local output-list` and the same command
  for `wayvncctl-hdmi2` both marked `HDMI-A-1` as the captured output.
- `wayvncctl -S /run/user/1000/wayvncctl-hdmi2 output-set HDMI-A-2` fixed the
  host: after the switch the two canvases hashed differently (`301013047` and
  `324165170`) and the visible canvas region differed by 332,631 of 882,000
  sampled pixels.
- Root cause: host configuration (both wayvnc instances captured one output),
  not the viewer's tab state or stream routing.

## 2026-12-04 local zoom

- Added a 1×–4× clipped viewport over noVNC's `Display` without changing the
  remote resolution or reconnecting.
- Unit tests cover zoom clamping, focal anchoring, and framebuffer edge
  clamping (24 total tests).
- On the vivo V2502A / Android 16 device:
  - The mobile dock **放大** button entered 2×; the badge showed `2.0×` and the
    active canvas became 180×285 framebuffer pixels scaled to 360×570 CSS.
  - A two-finger pinch changed the view to 3.3× (108×171 framebuffer pixels).
  - A one-finger drag changed the active canvas hash, confirming local panning.
  - A tap sent synthetic mouse down/up to noVNC and released its capture proxy,
    so subsequent taps and UI controls remained usable.
  - **适应** returned to 1× fit (1920×1080 backing canvas at 360×202.5 CSS);
    top tabs still switched screens at 1×.
- 1× leaves the existing noVNC touch path untouched; zoom gestures are only
  intercepted while zoomed in.

## 2026-12-05 Windows Mod substitute

- `localMod` setting and `localModMapping()` added with unit tests
  (`off` / `CapsLock` / right `Alt` / right `Ctrl`).
- The mapped key is forwarded as the configured remote Mod only while the
  remote canvas owns focus; DLink's own inputs are untouched.
- Web check: the settings dialog shows the new selector, persists the value,
  and simulated `CapsLock` events do not affect input fields.
- Not yet verified with a real Windows installation and physical keyboard.

## 2026-12-05 custom shortcut chords

- Added `lib/shortcuts.ts` with normalization (known keys only, max six, at
  least one non-modifier), sanitization (de-dupe by chord, cap 32), and
  upsert/remove helpers; covered by `tests/shortcuts.test.mjs`.
- Added a recorder that captures `KeyboardEvent.code` for modifiers first and
  finishes on the main key, maps the local Mod substitute to `Mod`, and offers
  Insert Mod / pause / clear.
- The editor is reachable from Settings and from the shortcut panel; saved
  chords appear in the ribbon (first four) and in a Custom group in the panel.
- Browser verification: recorded `Ctrl+Alt+Enter` and `Mod+Enter`, edited a
  chord to `Mod+T`, saw both in the ribbon and panel, and confirmed the toast
  when sending.
- Android verification with the virtual keyboard is still pending.

## 2026-12-07 input-method bridge

- Added `lib/textInput.ts` (`preferClipboard`, `inputChunks`) with tests: 34 tests
  pass, including newline splitting and CRLF normalization.
- Replaced the modal text entry with a persistent dock bar (`QuickInput`): the
  system IME composes in a focused `textarea`, Enter sends and clears, and
  `Shift+Enter` inserts a newline.
- Mode (auto/paste/type), terminal paste, and send-Enter are stored in settings
  and survive restarts; the segmented control and checkboxes keep IME focus.
- Multi-line paste sends one clipboard paste per line with remote Enters in
  between; `typeText` dropped its 6 ms per-character delay and now yields only
  every 48 keys.
- Browser verification at 390×844: panel renders below the viewer, typing then
  Enter clears the field, mode changes persist to localStorage, Shift+Enter
  inserts `\n`, and Escape closes the panel.
- Real-device IME verification on Android is still pending.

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

## 2026-12-09 performance baseline

Measured on the gateway host (Ryzen 7 5800H, Node 26, `ws` 8.23, loopback TLS).

| Path | Throughput | Small-message RTT (p50) |
|---|---|---|
| direct TCP | ~1.9 GiB/s | 0.021 ms |
| through the gateway (WSS) | ~0.39 GiB/s | 0.091 ms |
| gateway rewritten to message relay | ~0.43 GiB/s | 0.087 ms |

The rewrite gains ~10% throughput and 0.004 ms, so the stream bridge stays.

Encoding actually negotiated by wayvnc 0.10.2 for a 1920×1080 screen:

| Client advertises | Encoding chosen | First full frame |
|---|---|---|
| H.264 (WebCodecs available) | `H264` | 498 KB |
| no H.264 | `Tight` | 750 KB |

There is no `Raw` fallback, so a client without WebCodecs still gets a
compressed stream. On a static desktop a held session cost 0.3% of one host core
and delivered 0.43 Mbps.

The gateway service uses ~17 MB RSS and <0.1 s CPU after start; `kill -9` is
followed by an automatic restart within a few seconds.

## Remaining gaps

- Simple connect uses TOFU for the first certificate trust. Strict first-use
  trust is available through pairing.
- Windows installer and Android APK are unsigned/debug-signed.
- Physical Android Meta combinations may be swallowed by the system; the virtual
  Mod and niri shortcut ribbon are verified.
- No QR pairing or detached second-window panes yet.
