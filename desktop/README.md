# Flexis Desktop

A Windows tray app that shows a desktop notification when Flexis Mail Check labels a mail with one of
the labels you chose (default: Schedule and Availability). It pairs with your Flexis server, keeps a live
Server-Sent Events connection, and updates itself. The design is in
[ADR 060](../architecture/decisions/060-desktop-app.md).

- **Stack:** Tauri 2 (Rust core, WebView2) + React 19 + TypeScript + Vite + Fluent UI React v9.
- **Installer:** NSIS `setup.exe`, per-user install (no admin rights). Updates install in passive mode.

## How it is built

```
desktop/
  src/                  React UI (no network access, no secrets)
    lib/bridge.ts       Tauri invoke/listen, or the dev mock in a plain browser
    lib/mock.ts         dev-only mock core (never in production builds)
    screens/, pages/    First-run setup, Activity, Settings, Account, About
    popup/              the notification popup window (popup.html)
    theme/              Flexis brand theme for Fluent UI (ADR 062 tokens, Inter)
  src-tauri/            Rust core
    src/net.rs          the HTTP client: blocking ureq on plain sockets, TLS, proxy, phase logging
    src/api.rs          /api/desktop requests (URL rules, no redirects)
    src/session.rs      pairing, live SSE connection, feed, sign-out
    src/sse.rs          incremental SSE parser and the stream reader thread (unit tested)
    src/credentials.rs  device token in Windows Credential Manager
    src/updates.rs      self-update from the Flexis server (check, download, minisign check, NSIS)
    src/tray.rs         tray icon and menu
    src/popup.rs        Flexis notification popup window (placement, no-focus show/hide)
    src/notify.rs       routes notifications to the popup or Windows toasts
    src/commands.rs     the commands the UI may call
    tauri.conf.json     app, bundle, CSP, updater public key
    capabilities/       webview permissions (events only)
  app-icon.svg          source of the app icon (icons/ is generated from it)
```

Security, in short:

- All HTTP and the device token stay in Rust. The webview only calls commands (`commands.rs`) and
  listens to events; it has no other Tauri permissions, and the CSP allows only the app's own files.
- The server address must be `https://` (`http://` only for `localhost` / `127.0.0.1`). Certificates
  are checked against the Windows certificate store; there is no option to skip that. Redirects are not
  followed. The app checks `GET /api/desktop/info` before pairing.
- Pairing works like the OAuth device flow: the app shows a code, you approve it in the Flexis web app,
  and the app receives a device token. The token is stored in Windows Credential Manager
  (service `Flexis Desktop`, account = server origin) and sent as `Authorization: Device <token>`.
  A 401 or an SSE `revoked` event signs the app out.
- Updates are verified against the minisign public key in `tauri.conf.json`
  (`plugins.updater.pubkey`) before they are installed. `updates.rs` implements the same protocol
  as tauri-plugin-updater (which is not used: see below).
- Network I/O uses only plain blocking sockets (`ureq`, on worker threads), never tokio/mio
  sockets: some Winsock layered service providers (for example Astrill VPN's `ASProxy64.dll`)
  crash the process on mio's socket ioctls. Don't add `reqwest`, `tokio::net` or plugins that use
  them. Each network step (resolving host, connecting, TLS handshake, request sent, response) is
  logged for the first request and after failures, so Flexis.log shows where a connection stopped.
  The system proxy is used (environment variables and the Windows Internet Settings proxy).

Files on Windows:

| What | Where |
|---|---|
| Settings | `%APPDATA%\com.flexis.desktop\settings.json` |
| Recent activity | `%LOCALAPPDATA%\com.flexis.desktop\feed.json` |
| Logs | `%LOCALAPPDATA%\com.flexis.desktop\logs\` |
| Device token | Windows Credential Manager → Generic credentials → `Flexis Desktop` |

## Development

Prerequisites: Node.js 22, Rust (stable, via rustup), and on Windows the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (Microsoft C++ Build Tools, WebView2).
On Ubuntu: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev libxdo-dev build-essential pkg-config`.

```bash
cd desktop
npm install

npm run tauri dev        # the real app (Rust core + UI)
npm run dev              # UI only, in a browser at http://127.0.0.1:1420 with a mock core
npm run typecheck        # TypeScript
npm run build            # production UI build
(cd src-tauri && cargo test && cargo clippy --all-targets)
```

The browser mock takes query parameters to show each state, for example
`?scenario=connect`, `?scenario=connect-reason`, `?scenario=main&conn=offline&paused=1`,
`?scenario=main&update=available`, `?scenario=main&empty=1`, `?scenario=main&page=settings&theme=dark`,
`?scenario=connect&step=server`, `?scenario=main&step=setup`. The popup page is at `/popup.html?toasts=3` (0–6 sample toasts).

For a local Flexis API, enter `http://localhost:<port>` on the Connect screen.

To change the icon, edit `app-icon.svg`, export a 1024×1024 PNG to `app-icon.png`, and run
`npx tauri icon app-icon.png -o src-tauri/icons` (then delete the generated `android/` and `ios/` folders).

## Versioning

Flexis Desktop uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH[-beta.N]`.

| Change | Bump | Example | What users see |
| --- | --- | --- | --- |
| Bug fixes, polish | `patch` | 1.2.3 → 1.2.4 | "Bug fixes" update |
| New features, same server | `minor` | 1.2.3 → 1.3.0 | "New features" update |
| Breaking: needs a newer server, settings removed, big redesign | `major` | 1.2.3 → 2.0.0 | "Major update" |
| Test build | `minor --beta`, then `beta` | 1.3.0-beta.1, -beta.2 | Only apps already on a beta |
| Security fix / server can't support old apps | add `--critical` | any | Installs at once, even with auto-update off |

Rules the server enforces (ADR 060, Versioning):

- Never offers a downgrade. A published version number can't be replaced with a different build: release a new one.
- Stable apps only get stable versions. Beta apps get the newest of beta or stable, so a beta naturally ends on the
  final release. The web download button always gives the newest stable.
- An update is critical when any version between the running one and the newest is marked critical (so skipping
  versions can't skip a security fix), or when the running version is below `Desktop:MinimumVersion` in the server
  config (set that when a server change breaks old apps).

The version lives in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and
`Cargo.lock`. Don't edit them by hand: `npm run release` keeps them in sync.

## Releasing

1. Write what changed under `## [Unreleased]` in `CHANGELOG.md` as you work (Added / Changed / Fixed / Security).
2. Cut the release (from `desktop/`, with a clean tree):

   ```bash
   npm run release -- patch            # or minor | major | minor --beta | beta | stable | 2.0.0
   npm run release -- patch --critical # security fix
   npm run release -- minor --dry-run  # preview only
   ```

   It bumps all version files, turns Unreleased into `## [X.Y.Z] - date`, commits `[RELEASE]: Flexis Desktop vX.Y.Z`
   and creates the annotated tag `desktop-vX.Y.Z` whose message is the release notes. It never pushes.

3. Build and publish, either way:

   - **GitHub Actions:** `git push origin HEAD desktop-vX.Y.Z`. The workflow (`.github/workflows/desktop-release.yml`,
     Windows runner) builds `Flexis_<version>_x64-setup.exe` plus its `.sig`, keeps both as a workflow artifact,
     and posts them to `POST {FLEXIS_SERVER_URL}/api/desktop/releases` (`Authorization: Publish <token>`).
   - **This server:** `FLEXIS_SERVER_URL=https://… npm run publish:local` cross-compiles with mingw + NSIS and
     uploads the same way. Needs the signing key and publish token in `~/.tauri/`.

4. Installed apps check `GET /api/desktop/updates/{target}/{arch}/{currentVersion}` about 20 seconds after start and
   every 6 hours. About shows the update with its type and notes; it installs automatically if the user turned that
   on, or if it is critical.

First install: the **Download** card at the bottom of the Flexis web app's left menu, Settings → Devices, or
`{server}/api/desktop/download` (newest stable).

### Required GitHub secrets

| Secret | Value |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Contents of the updater private key file (`flexis-updater.key`) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Its password |
| `FLEXIS_SERVER_URL` | Your server, e.g. `https://flexis.example.com` (must be https) |
| `FLEXIS_PUBLISH_TOKEN` | A random publish token. The server stores only its SHA-256 in `Desktop:PublishTokenSha256` |

The updater public key is committed in `src-tauri/tauri.conf.json`. If the key pair is ever replaced,
update `plugins.updater.pubkey` and ship that version with the old key first, otherwise installed apps
will reject the update.

Windows SmartScreen may warn about the installer until it is code-signed with an Authenticode
certificate (not set up yet; the updater signature is separate from that).
