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
