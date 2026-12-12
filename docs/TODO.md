# DLink TODO

## Current Priorities

### [T1] Secure gateway and pairing format
- **ID**: T1
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: TLS gateway that proxies approved loopback VNC ports, persists route tokens, and emits a fingerprint-pinned pairing document.
- **Acceptance**:
  - [x] Gateway refuses plaintext and arbitrary upstream hosts
  - [x] Paired routes survive restart via a mode-0600 state file
  - [x] Node tests cover pairing parsing and live WSS proxying
- **Related**: `docs/decisions/0001-vnc-client-architecture.md`
- **Completed**: 2026-12-02
- **Summary**: Added `gateway/setup.mjs`, `gateway/server.mjs`, pairing validation, mode-0600 state, and a live TLS proxy integration test.

### [T2] Rust pinned tunnel for desktop and Android
- **ID**: T2
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: Tauri command that connects to the gateway with a pinned SHA-256 certificate and exposes a loopback WebSocket for noVNC.
- **Acceptance**:
  - [x] Fingerprint parsing and mismatch rejection are unit tested
  - [x] Works on Android (loopback cleartext allowed only for 127.0.0.1)
  - [x] Windows compilation is validated by CI
- **Depends on**: T1
- **Completed**: 2026-12-02
- **Summary**: Added rustls pinning, a TLS handshake accept/reject test, a path-gated loopback WebSocket, and passed Linux/Windows/Android builds.

### [T3] Multi-screen viewer and input UX
- **ID**: T3
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: Dashboard, wall layouts, per-pane RFB lifecycle, sticky-modifier PC keyboard, niri shortcut ribbon, clipboard and text input.
- **Acceptance**:
  - [x] Up to four panes connect independently and reconnect
  - [x] Virtual keyboard supports chords, repeat, and focused/broadcast routing
  - [x] niri `Mod` shortcuts are discoverable and send Super by default
- **Depends on**: T1
- **Completed**: 2026-12-02
- **Summary**: Verified two live noVNC panes over the TLS gateway, sticky Mod+A through the virtual keyboard in Xvnc (`Super_L` press/release), and responsive mobile layouts.

### [T4] Android and Windows build pipelines
- **ID**: T4
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: Local Android debug APK build plus GitHub Actions jobs for tests, Android and unsigned Windows NSIS.
- **Acceptance**:
  - [x] Android debug APK builds locally
  - [x] Windows job builds an installer on GitHub
  - [x] CI runs unit tests and static frontend build
- **Depends on**: T2, T3
- **Completed**: 2026-12-02
- **Summary**: GitHub run 46851878917 passed web, Rust, Android and Windows jobs for the simplified machine/tab flow. APK installed and verified on a real V2502A / Android 16 device (simple login, two HDMI tabs, saved-machine unlock, virtual Mod+A, physical A, back navigation). Windows installer: `DLink_0.1.0_x64-setup.exe`.

### [T5] Documentation and verification report
- **ID**: T5
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: Medium
- **Owner**: Agent
- **Description**: Setup, security model, niri/wayvnc multi-output guide and build instructions.
- **Acceptance**:
  - [x] README covers gateway setup, pairing, Android and Windows
  - [x] Security limits and Windows `Mod` tradeoff are explicit
- **Depends on**: T4
- **Completed**: 2026-12-02
- **Summary**: Added `README.md`, ADR, TODO and `docs/verification.md`.


### [T8] Simple gateway access and Rust discovery
- **ID**: T8
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: Replace pairing-first setup with a gateway access account: IP + user + password, `/api/info`, Basic-auth simple WSS paths, TOFU certificate pinning, and Rust discovery/auth commands.
- **Acceptance**:
  - [x] `/api/info` lists screens without exposing ports
  - [x] Simple WSS routes require Basic auth; wrong credentials fail and are rate limited
  - [x] Rust discovers the gateway, pins its certificate, verifies access, and injects auth without exposing it to the WebView
  - [x] Pairing token routes remain functional
- **Related**: `docs/decisions/0002-simple-gateway-login.md`
- **Completed**: 2026-12-02
- **Summary**: Added scrypt access accounts, `access.txt`, info/auth endpoints, per-screen simple paths, Rust `discover_gateway`/`verify_gateway_access`, and auth-aware tunnels. Node and Rust tests cover success/failure paths.

### [T9] One-machine home and screen tabs
- **ID**: T9
- **Status**: Completed
- **Started**: 2026-12-02
- **Priority**: High
- **Owner**: Agent
- **Description**: Collapse the dashboard to a simple connect form and saved computers; represent one remote computer with multiple screens and switch them with tabs in the viewer.
- **Acceptance**:
  - [x] Home contains only IP, port, access account, access password, connect, and saved computers
  - [x] One computer appears once regardless of screen count
  - [x] Viewer tabs switch screens without reconnecting; both stay connected
  - [x] Saved computers prompt only for the access password after app restart
- **Depends on**: T8
- **Completed**: 2026-12-02
- **Summary**: Added Machine storage/migration, simple Home, saved-machine unlock, and viewer screen tabs. Verified on a real Android device with two live wayvnc outputs.

### [T10] Android screen switching affordances
- **ID**: T10
- **Status**: Completed
- **Started**: 2026-12-03
- **Priority**: High
- **Owner**: Agent
- **Description**: Make multi-screen switching reachable from the Android viewer without relying only on the small top tabs.
- **Acceptance**:
  - [x] On-screen prev/next switcher changes the active pane without reconnecting
  - [x] Taps on the letterboxed background switch screens; taps on the remote canvas stay remote
  - [x] Top tabs have a larger touch target and `touch-action: manipulation`
  - [x] Verified on the vivo Android device
- **Related**: `components/Viewer.tsx`, `components/Pane.tsx`, `app/style.css`
- **Depends on**: T9
- **Completed**: 2026-12-03
- **Summary**: Added a bottom-right `‹ 屏幕名 ›` switcher, made letterbox taps switch screens while canvas taps stay remote, enlarged the top tabs to 34px on mobile, and added a wrap-around index helper test.

### [T11] Diagnose duplicate screen pictures
- **ID**: T11
- **Status**: Completed
- **Started**: 2026-12-03
- **Priority**: High
- **Owner**: Agent
- **Description**: Screen tabs changed the active pane but both canvases showed the same picture. Identify whether the client reuses a stream or the host exposes the same output twice.
- **Acceptance**:
  - [x] Both noVNC canvases had identical downsampled PNG hashes while tabs switched
  - [x] Confirmed both wayvnc instances were capturing HDMI-A-1
  - [x] `output-set HDMI-A-2` on the 5902 instance made the canvas hashes and visible screenshots differ
  - [x] Documented `output-list` / `output-set` verification in both READMEs
- **Related**: `README.md`, `README.en.md`, `docs/verification.md`
- **Depends on**: T10
- **Completed**: 2026-12-03
- **Summary**: The client was switching correctly; the host's 5902 wayvnc was still capturing HDMI-A-1, so both RFB streams carried the same desktop. Switched the running instance to HDMI-A-2 and added per-instance `-S` plus output verification instructions.

### [T12] Android local zoom for the remote screen
- **ID**: T12
- **Status**: Completed
- **Started**: 2026-12-04
- **Priority**: High
- **Owner**: Agent
- **Description**: Terminal text is unreadable when a 1920×1080 desktop is fit into a phone viewport. Add a session zoom that enlarges a local region without changing the remote resolution.
- **Acceptance**:
  - [x] Clipped viewport math is unit tested, including focal anchoring and edge clamping
  - [x] Mobile dock enters/leaves zoom; the badge shows the current factor
  - [x] One-finger drag pans, two-finger pinch changes 1×–4×, and a tap sends a remote click
  - [x] At 1× the existing remote touch and screen-switch behavior is unchanged
  - [x] Verified on the vivo Android device
- **Related**: `lib/zoom.ts`, `components/Pane.tsx`, `components/Viewer.tsx`, `app/style.css`
- **Depends on**: T10
- **Completed**: 2026-12-04
- **Summary**: Added a 1×–4× clipped local viewport on noVNC's Display, a dock zoom toggle, a factor badge with Fit, pinch-to-zoom anchored at the gesture midpoint, one-finger panning, and tap-to-click synthesis. Verified 2× entry, 3.3× pinch, panning, remote taps, Fit reset, and unchanged 1× tab switching on the vivo device.

### [T13] Windows local Mod substitute
- **ID**: T13
- **Status**: Completed
- **Started**: 2026-12-05
- **Priority**: High
- **Owner**: Agent
- **Description**: Windows reserves `Win+…` combinations, so physical-keyboard niri chords never reach the remote desktop. Add a configurable local key that is forwarded as the remote Mod.
- **Acceptance**:
  - [x] Settings stores `localMod` with validation and a safe default
  - [x] `localModMapping()` is unit tested for every option
  - [x] Mapped key sends the configured remote Mod while the remote canvas has focus
  - [x] Inputs in DLink dialogs are not intercepted
  - [ ] Verified with a physical keyboard on Windows
- **Related**: `lib/keys.ts`, `lib/model.ts`, `components/Pane.tsx`, `components/SettingsDialog.tsx`, `README.md`
- **Depends on**: T12
- **Completed**: 2026-12-05
- **Summary**: Added `localMod` settings, a `localModMapping()` helper, focus-scoped key remapping in `Pane`, a Settings selector, viewer status text, and docs. Windows CI build passed and the installer was published; local physical-keyboard verification on Windows is still open.

### [T14] User-defined shortcut chords
- **ID**: T14
- **Status**: Completed
- **Started**: 2026-12-05
- **Priority**: High
- **Owner**: Agent
- **Description**: Let users record, name, edit, and send arbitrary key chords instead of being limited to the built-in niri list.
- **Acceptance**:
  - [x] Recording accepts modifiers then a main key, and supports Mod insertion
  - [x] Chords require a non-modifier key, reject unknown keys, and cap at six keys
  - [x] Stored list is validated, de-duplicated, and capped at 32 entries
  - [x] Editor is reachable from Settings and from the shortcut panel
  - [x] Custom chords appear in the shortcut ribbon and panel and send on tap
  - [x] Unit tests cover normalization, sanitization, and upsert/remove
  - [ ] Verified on the Android device with the virtual keyboard
- **Related**: `lib/shortcuts.ts`, `components/ShortcutRecorder.tsx`, `components/ShortcutEditor.tsx`, `components/ShortcutSheet.tsx`, `components/Viewer.tsx`
- **Depends on**: T13

### [T15] Fast input-method bridge
- **ID**: T15
- **Status**: Completed
- **Started**: 2026-12-06
- **Priority**: High
- **Owner**: Agent
- **Description**: Typing CJK through the virtual keyboard required opening a modal, toggling a mode, and submitting; add a persistent input bar where the system IME composes locally and Enter sends.
- **Acceptance**:
  - [x] Dock entry toggles a persistent input bar instead of a modal
  - [x] IME composition is never interrupted; Enter sends, Shift+Enter inserts a newline
  - [x] Mode (auto/paste/type), terminal paste, and send-Enter persist in settings
  - [x] Multi-line paste sends one paste per line with remote Enter presses
  - [x] Per-character typing no longer sleeps 6 ms between keys
  - [x] Unit tests cover chunking and mode sanitization
  - [ ] Verified on the Android device with a real IME
- **Related**: `components/QuickInput.tsx`, `lib/textInput.ts`, `components/Pane.tsx`, `lib/model.ts`
- **Depends on**: T14

### [T16] Input toolbar cleanup and IME toggle
- **ID**: T16
- **Status**: Completed
- **Started**: 2026-12-07
- **Priority**: Medium
- **Owner**: Agent
- **Description**: The keyboard ribbon was crowded with fixed niri shortcuts, the dock repeated input and clipboard entries, and there was no one-tap way to switch the remote input method between Chinese and English.
- **Acceptance**:
  - [x] A 中/英 button in the dock and the ribbon sends `Ctrl+Space` to the active screen
  - [x] The ribbon shows only the IME toggle and user-defined chords
  - [x] The mobile dock drops the duplicate input-method and clipboard entries
  - [x] Unit tests cover the IME chord
  - [ ] Verified on the Android device
- **Related**: `lib/keys.ts`, `components/Viewer.tsx`, `components/ShortcutBar.tsx`, `tests/keys.test.mjs`
- **Depends on**: T15
- **Completed**: 2026-12-07
- **Summary**: Added `IME_TOGGLE` (`Ctrl+Space`), replaced the fixed niri chips above the virtual keyboard with the IME toggle plus custom chords, and replaced the dock's input-method/clipboard buttons with 中/英. The full input bar stays reachable from the virtual keyboard's Text button, and the clipboard sheet from the desktop header.

### [T17] Gateway residency and measured proxy baseline
- **ID**: T17
- **Status**: Completed
- **Started**: 2026-12-09
- **Priority**: High
- **Owner**: Agent
- **Description**: The gateway only lived as long as the terminal that started it, and the existing user units pointed at directories that were never populated. Before changing the proxy, measure whether it is actually the bottleneck.
- **Acceptance**:
  - [x] Gateway runs from a stable runtime copy under `~/.local/share/dlink/gateway`
  - [x] State (cert, key, routes, pairing) served from `~/.config/dlink/gateway`; client pin unchanged
  - [x] `dlink-gateway.service` is enabled, restarts after `kill -9`, and survives logout via linger
  - [x] Authenticated WSS handshake reaches wayvnc and returns the RFB banner
  - [x] Proxy throughput and round-trip overhead measured against direct TCP
  - [x] Optional: add a unit that owns an HDMI-A-2 backend, or drop the dead 5902 route
- **Related**: `docs/decisions/0003-gateway-user-service.md`, `README.md`, `README.en.md`
- **Completed**: 2026-12-09
- **Summary**: Installed the gateway as a hardened systemd user service (17 MB RSS, `Restart=always`, journal rate limit, read-only home). Measured ~0.39 GiB/s throughput and ~0.07 ms added RTT, which is far beyond what VNC needs, so the proxy implementation was left unchanged.
- **Follow-up**: the 5902 route was dead. Added `wayvnc@HDMI-A-2.service` (loopback 5902, captures `HDMI-A-2`) and fixed the `wayvnc@.service` template, which used `%I` and turned `HDMI-A-2` into `HDMI/A/2`. Both screen routes now answer with an RFB banner through authenticated WSS.

### [T18] Staggered screen connection for a faster first frame
- **ID**: T18
- **Status**: Completed
- **Started**: 2026-12-09
- **Priority**: Medium
- **Owner**: Agent
- **Description**: Every screen opened its RFB session at once, so two 1080p keyframes competed for the same Wi-Fi link and the visible screen painted roughly twice as late.
- **Acceptance**:
  - [x] The visible screen connects first; background screens wait for it or 1.5 s
  - [x] Switching to a waiting screen starts its connection immediately
  - [x] A slow or failing visible screen never blocks the others (timeout)
  - [ ] Verified on the Android device
- **Related**: `components/Viewer.tsx`, `components/Pane.tsx`
- **Depends on**: T17
- **Completed**: 2026-12-09
- **Summary**: Added an `available` gate to `Pane` and a `connectAll` release in `Viewer`. Background screens now join after the active screen reports `connected`, or after 1.5 s, and connect at once when they become active.

### [T19] Mobile dock quick input entry
- **ID**: T19
- **Status**: Completed
- **Started**: 2026-12-12
- **Priority**: Medium
- **Owner**: Agent
- **Description**: The mobile dock's 中/英 button duplicated the shortcut ribbon and shortcut panel, while the persistent text input bar stayed two taps away.
- **Acceptance**:
  - [x] The mobile dock opens the persistent input bar with one tap
  - [x] 中/英 stays available in the shortcut ribbon and shortcut panel
  - [x] Tests, typecheck, and static build pass
  - [ ] Verified visually on the Android device
- **Related**: `components/Viewer.tsx`, `README.md`, `README.en.md`
- **Depends on**: T16
- **Completed**: 2026-12-12
- **Summary**: Replaced the mobile dock's 中/英 button with 文本, which closes the virtual keyboard and opens QuickInput. The remote IME toggle remains in the keyboard shortcut ribbon and the shortcut panel.

## Backlog

### [T6] QR pairing and certificate rotation
- **ID**: T6
- **Status**: Pending
- **Priority**: Low
- **Owner**: Agent
- **Description**: Scan pairing QR on Android; rotate gateway tokens without re-pairing every screen.
- **Acceptance**:
  - [ ] Camera pairing imports the same pairing document
  - [ ] Token rotation preserves screen labels and pins

### [T7] Detached pane windows
- **ID**: T7
- **Status**: Pending
- **Priority**: Low
- **Owner**: Agent
- **Description**: Pop one wall pane into a second native window placed on another local monitor.
- **Acceptance**:
  - [ ] Desktop-only detach keeps an independent RFB session
  - [ ] Closing the detached window does not close the main wall

## Completed
