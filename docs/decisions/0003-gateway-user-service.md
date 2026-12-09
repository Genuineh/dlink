# 0003: Run the gateway as a systemd user service

## Status
Accepted

## Context
The gateway was started by hand with `pnpm gateway` in a terminal. When that
terminal closed, the service stopped, and the phone lost its connection until
the host was attended again. Two stale user units existed but pointed at
`~/.local/share/dlink/gateway` and `~/.config/dlink/gateway`, neither of which
was populated, so `dlink-gateway.service` was disabled and inactive.

Before changing the proxy for speed, we measured it. On the target host
(Ryzen 7 5800H, loopback TLS, Node 26, `ws` 8.23):

| Path | Throughput | Small-message RTT (p50) |
|---|---|---|
| direct TCP | ~1.9 GiB/s | 0.021 ms |
| through the gateway (WSS) | ~0.39 GiB/s | 0.091 ms |
| stream-to-message rewrite | ~0.43 GiB/s | 0.087 ms |

A 1920×1080 screen at 30 fps needs single-digit MiB/s after VNC encoding, so the
gateway has roughly two orders of magnitude of headroom. The measured proxy
cost is ~0.07 ms of added round-trip latency, which is below the LAN jitter. A
message-based rewrite of the bridge improved throughput by roughly 10% and RTT
by 0.004 ms; that is not user-visible, so the stream implementation stays.

## Decision
Pack the gateway as a systemd **user** service. The runtime is a copy at
`~/.local/share/dlink/gateway` and the state (certificate, key, routes,
pairing) lives at `~/.config/dlink/gateway`, so the daemon never runs from a
working tree that the developer is editing.

The unit restarts on any failure (`Restart=always`, `RestartSec=3`), rate-limits
its own journal output to survive reconnect storms, drops privileges
(`NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, read-only home), and
is enabled into `default.target`. Linger is already enabled for the account, so
the gateway also starts at boot without a graphical login.

The VNC backends stay out of this decision: `wayvnc.service` (LAN 5900 with
authentication) and `wayvnc-local.service` (loopback 5901) belong to the host
owner, and the gateway only proxies the approved loopback ports.

## Consequences
### Positive
- The gateway survives terminal exits, SSH disconnects and crashes.
- Memory footprint is small: ~17 MB RSS, <0.1 s CPU after start.
- Restart is automatic and observable (`systemctl --user status`, `journalctl`).
- The certificate is reused, so existing client TOFU pins keep working.

### Negative
- Updating the gateway code requires copying `gateway/*.mjs` into the runtime
  directory and restarting the unit; a `git pull` alone does not take effect.
- Two copies of the same three files exist (repo and runtime), and they can drift.

### Alternatives
- **Run from the repository working tree.** Simplest, but a broken checkout or an
  in-progress edit takes the daemon down and `Restart=always` turns it into a
  restart loop.
- **System service.** Needs root; the gateway reads the user's certificate and
  state and has no reason to run as root.
- **Container or systemd socket activation.** Adds an abstraction with one
  consumer and no measured benefit.
