# 0002: Simple gateway login and per-machine screen tabs

## Status
Accepted

## Context
The pairing-file-first dashboard exposed transport concepts (WSS URL,
fingerprint, per-screen profiles, wall layout) before the user could connect.
Users with one remote computer and two physical outputs had to pair and select
two separate cards, then manage a wall. The primary job is simpler: enter the
computer address and access credentials, connect, then switch displays.

## Decision
Add a simple access account to the DLink gateway. The gateway publishes
`GET /api/info` over TLS with the screen names and simple-connect paths. Those
paths require HTTP Basic auth using the configured gateway user/password; the
Tauri Rust tunnel adds the header and pins the gateway certificate on first use
(TOFU), rejecting later changes.

Represent one remote computer as a `Machine` with one or more screens. Simple
connect and pairing both create machines. The viewer opens one machine and
shows one screen at a time, with tabs for the machine's screens; inactive
screens stay mounted so switching is immediate. Pairing remains an advanced
option, and VNC should stay on loopback without VNC-level auth behind the
gateway.

## Consequences
### Positive
- The home screen becomes one IP/user/password form plus saved computers.
- One computer appears once, regardless of output count; switching is a tab.
- The gateway-owned account avoids relying on VNC's weak auth, while the
  gateway password is always sent inside TLS.
- Pairing files remain usable and are not broken by the new mode.

### Negative
- First simple connection trusts the gateway certificate on first use; an active
  MITM during that exact first handshake is not detected. Pairing remains the
  strict option.
- The gateway stores a scrypt hash and requires a one-time access-password setup.
- Inactive screen sessions remain connected for instant switching and consume
  some bandwidth.

## Alternatives Considered

### Alternative 1: Keep pairing only, just simplify the layout
**Pros**: No new auth surface.
**Cons**: Still requires a pairing token and two screen cards; does not satisfy
the IP + account/password mental model.
**Why Rejected**: It leaves the main usability complaint unresolved.

### Alternative 2: SSH password login and port forwarding
**Pros**: Uses the remote computer's own account and one encrypted transport.
**Cons**: Requires SSH enabled and a large SSH client integration; authentication
and host-key UX add another security model.
**Why Rejected**: Too large a change for the current need; the gateway already
serves the transport role.

### Alternative 3: wayvnc `--desktop` combined output
**Pros**: One RFB stream and no switching UI.
**Cons**: Two displays become one 3840×1080 desktop; cannot switch independently
or show one screen at full phone size.
**Why Rejected**: The user explicitly wants to switch between outputs.

## Notes
- Gateway access credentials are created by `gateway/setup.mjs`; the password
  hash is stored in `routes.json` and the one-time password in `access.txt`.
- Simple routes use Basic auth at the WebSocket upgrade; pairing routes keep
  their high-entropy path capability and do not require Basic auth.
- Certificate pinning state is stored with each machine; a changed pin fails
  instead of silently trusting a replacement.
