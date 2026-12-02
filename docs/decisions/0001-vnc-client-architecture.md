# 0001: Tauri + noVNC multi-screen client architecture

## Status
Accepted

## Context
DLink needs one client for Windows and Android that controls local VNC servers
(wayvnc on niri) with multiple outputs, keyboard-heavy workflows and a LAN
threat model. Android WebView does not trust an arbitrary self-signed gateway
certificate, and plain `ws://` VNC would expose credentials and screen data.
The UI must remain usable in a normal browser for development.

## Decision
Use Next.js static export inside Tauri 2, render each VNC stream through noVNC
(RFB over WebSocket), and terminate TLS in a small Node gateway that only
proxies approved loopback VNC ports. Bind the certificate by SHA-256 fingerprint:
desktop and Android builds open the tunnel in Rust, verify the gateway
certificate against the pinned fingerprint, and expose only a loopback WebSocket
to the WebView. Browser development may connect directly to `wss://` with an
explicitly trusted certificate.

A "wall" is a set of independent endpoints (one wayvnc instance per output),
not one RFB stream pretending to contain several displays. Each wall pane keeps
its own connection, focus and credential prompt; virtual-keyboard input targets
the focused pane by default with an optional broadcast mode. Android uses an
in-app PC-layout keyboard with sticky modifiers plus a niri shortcut ribbon;
native IME composition is handled through a text/clipboard composer.

## Consequences
### Positive
- Android and Windows share one UI and one noVNC core; patches apply to both.
- Certificate pinning works without installing a private CA in Android's trust
  store, and the gateway cannot be swapped by another LAN host.
- Multiple outputs map naturally to multiple wayvnc processes and can be laid
  out independently.
- The web build remains useful for fast UI iteration and gateway testing.

### Negative
- The Rust tunnel is an extra moving part that must be compiled and tested per
  target; Windows is validated in CI rather than on the development host.
- Users must paste a pairing document containing the gateway pin and route
  tokens; there is no camera QR flow in this iteration.
- VNC password persistence is intentionally session-only to avoid storing
  secrets in WebView storage.
- Windows reserves some `Win+…` combinations, so niri `Mod` can be remapped to
  Alt for physical keyboards; the shortcut ribbon always works.

## Alternatives Considered

### Alternative 1: Direct WebView WSS to the gateway
**Pros**: No Rust tunnel; fewer moving parts.
**Cons**: Self-signed certificates are not trusted by Android WebView; shipping
a private CA or asking users to install one is worse UX and weaker.
**Why Rejected**: It cannot meet the Android security requirement cleanly.

### Alternative 2: Bundle a Go/Rust VNC client and render natively
**Pros**: Full control over input, codecs and multi-window behaviour.
**Cons**: Reimplements RFB, clipboard, resize and authentication; far larger
scope and loses noVNC's mature protocol handling.
**Why Rejected**: noVNC covers the protocol; the missing pieces are transport
security and input UX.

### Alternative 3: One RFB connection with noVNC screen switching
**Pros**: Single connection and credential prompt.
**Cons**: wayvnc exposes one output per instance; noVNC's screen switching is
not simultaneous and does not solve multi-output presentation.
**Why Rejected**: It does not provide a visible multi-screen wall.

## Notes
- Gateway setup and pairing format: `README.md`.
- Input model and niri defaults: `lib/keys.mjs`.
- The native tunnel lives in `src-tauri/src/tunnel.rs`.
