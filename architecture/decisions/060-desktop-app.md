# ADR 060: Flexis Desktop (Windows notification app)

Status: accepted (2026-12-22)

## Context

The user wants a standalone, installable Windows app that shows a desktop notification when Mail Check labels a mail
Schedule or Availability (the default; which labels notify is chosen in the app). It must update itself when a new
version is released, talk to the user's own Flexis server (URL entered in the app), and be secure. It starts as a
notification app and will grow later.

## Decision

### Stack

- **Tauri 2** (Rust core + WebView2) with **React 19 + TypeScript + Vite** and **Fluent UI React v9**
  (`@fluentui/react-components`) for a native Windows / enterprise look. Installer: NSIS `setup.exe`, about 5-10 MB.
- All network calls and the device token live in the **Rust core**. The webview never sees the token; it calls Tauri
  commands and receives Tauri events.
- Live updates: **Server-Sent Events** from the API (one long-lived HTTPS response), reconnecting with backoff.
- Plugins: notification, updater, autostart, single-instance, opener, process (relaunch). Tray icon; closing the window
  keeps the app running in the tray.
- Code: `desktop/` in this repo. Builds: GitHub Actions on Windows (`.github/workflows/desktop-release.yml`), on a tag
  `desktop-vX.Y.Z`.

### Security

- Server URL: `https://` only (plain `http://` allowed for `localhost` / `127.0.0.1` during development). Normal OS
  certificate validation; no "ignore certificate errors" option. The app checks `GET /api/desktop/info` returns
  `product: "Flexis"` before pairing, and shows the host it will connect to.
- **Pairing, not passwords** (modelled on the OAuth device authorization grant, RFC 8628): the app asks the server for a
  pairing; the server returns a secret `deviceCode` (kept by the app) and a short `userCode` (shown to the user). The
  user approves the code in the Flexis web app while signed in (`/devices/pair?code=…`). The app polls with the
  `deviceCode` and receives a **device token** once, on approval.
- Device token: `fxd_` + 32 random bytes (base64url). The server stores only its SHA-256 hash. It is accepted only by
  the `Device` authentication scheme (`Authorization: Device <token>`) on `/api/desktop/*` device endpoints; it cannot
  call any other API (they use the JWT scheme). Revocable per device in Settings → Devices; a revoked device gets an
  SSE `revoked` event / 401 and returns to the Connect screen.
- The app stores the token in **Windows Credential Manager** (keyring crate), keyed by the server origin.
- Pairing codes expire after 10 minutes; user codes use an unambiguous alphabet (`XXXX-XXXX`); polling faster than the
  interval returns `slow_down`; a code is single use.
- Updates: Tauri updater with a **minisign signature** checked against the public key built into the app; the private
  key is only in GitHub Actions secrets (and the server owner's backup). Releases are uploaded to the server by CI with a
  separate **publish token** (`Authorization: Publish <token>`; the server compares SHA-256 hashes from config
  `Desktop:PublishTokenSha256`).
- Tauri CSP restricted to the app itself; capabilities limited to the plugins above.

### API (`/api/desktop`)

Anonymous:

| Method | Path | Result |
|---|---|---|
| GET | `info` | `{ product: "Flexis", apiVersion: 1, serverName, latestVersion }` |
| POST | `pair/start` `{ deviceName, platform, appVersion }` | `{ deviceCode, userCode, verificationUri, verificationUriComplete, expiresIn, interval }` (seconds) |
| POST | `pair/poll` `{ deviceCode }` | `{ status: "pending" \| "slow_down" \| "denied" \| "expired" \| "approved", token?, deviceId?, userName? }` |
| GET | `updates/{target}/{arch}/{currentVersion}` | 204 when up to date, else Tauri dynamic-update JSON `{ version, notes, pub_date, url, signature }` |
| GET | `releases/{version}/{file}` | The installer file |
| GET | `download` | 302 to the latest installer (404 when none) |

Device (`Authorization: Device <token>`):

| Method | Path | Result |
|---|---|---|
| GET | `me` | `{ deviceId, deviceName, userName, labels: [{ slug, name }], defaultLabels: ["schedule", "availability"] }` |
| GET | `recent?take=30` | `{ items: MailEvent[], cursor }` newest first |
| GET | `events?since=<cursor>` (or `Last-Event-ID`) | `text/event-stream`; see below |
| DELETE | `me` | Unpairs this device (sign out) |

Events are written when Mail Check labels new mail (not when the user relabels a mail in the reader).

`MailEvent`: `{ id, cursor, mailboxId, mailboxEmail, messageId, label, labelName, subject, from, receivedAt, labeledAt, openUrl }`
(`label` is the slug, e.g. `schedule`; `openUrl` opens the mail in the Flexis web app).

Event stream: on connect `event: ready` `data: { cursor }`. With `since`, mail labelled after that cursor (at most 50)
is sent first, so a reconnect misses nothing. Then `event: mail` `id: <cursor>` `data: MailEvent` as Mail Check labels
mail; `: ping` comments every 20 s; `event: revoked` when the device is revoked (then the stream ends). The app
filters by the labels the user chose; the server sends every label.

User (JWT, the web app):

| Method | Path | Result |
|---|---|---|
| GET | `pair/{userCode}` | The pending request: device name, platform, app version, IP, times |
| POST | `pair/{userCode}/approve`, `pair/{userCode}/deny` | 204 |
| GET | `devices` | Paired devices: name, platform, app version, paired, last seen, last IP |
| DELETE | `devices/{id}` | Revoke |
| GET | `releases` | Published versions with download links |

CI (`Authorization: Publish <token>`): `POST releases` multipart `version`, `notes`, `installer` (file),
`signature` (text). Files are stored under `Desktop:ReleasesPath`.

### Versioning

- Semantic Versioning `MAJOR.MINOR.PATCH[-pre]`: MAJOR for breaking changes (a newer server API, removed settings),
  MINOR for features, PATCH for fixes. Pre-releases (`-beta.N`) sort below their release.
- One release flow: `desktop/CHANGELOG.md` (Keep a Changelog) → `npm run release` (bumps every version file, dates
  the changelog section, commits and tags `desktop-vX.Y.Z` with the notes as the tag message) → CI or
  `npm run publish:local` uploads installer + minisign signature.
- Server rules (`DesktopService.CheckUpdateAsync`): no downgrades; a version number is immutable once published (a
  different signature for the same number is rejected); stable installs see only stable releases, pre-release
  installs see both; the web download serves the newest stable.
- `critical` (publish form field, stored in `release.json`): the update response says `critical: true` when any
  release newer than the running version is critical, or the running version is below `Desktop:MinimumVersion`.
  The app then installs without waiting for the user, even with automatic updates off. The response also returns
  `channel` and `minimumVersion`; the app shows the bump type (major / minor / patch / beta) next to the notes.
- The web app advertises the download in a card at the bottom of the left menu; once a device is paired, the card
  shrinks to a "Connected" status row.

## Consequences

- Windows only for now (the app code is cross-platform; macOS/Linux need their own signing and CI jobs later).
- Notifications arrive when Mail Check labels mail (auto-check interval), within a second or two of that.
- The user must add GitHub secrets once: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`,
  `FLEXIS_SERVER_URL`, `FLEXIS_PUBLISH_TOKEN`.
