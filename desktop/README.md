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
    screens/, pages/    Connect / Pair, Activity, Settings, Account, About
  src-tauri/            Rust core
    src/api.rs          HTTP client for /api/desktop (URL rules, no redirects)
    src/session.rs      pairing, live SSE connection, feed, sign-out
    src/sse.rs          incremental SSE parser (unit tested)
    src/credentials.rs  device token in Windows Credential Manager
    src/updates.rs      self-update from the Flexis server
    src/tray.rs         tray icon and menu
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
  (`plugins.updater.pubkey`) before they are installed.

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
`?scenario=main&update=available`, `?scenario=main&empty=1`.

For a local Flexis API, enter `http://localhost:<port>` on the Connect screen.

To change the icon, edit `app-icon.svg`, export a 1024×1024 PNG to `app-icon.png`, and run
`npx tauri icon app-icon.png -o src-tauri/icons` (then delete the generated `android/` and `ios/` folders).

## Releasing

Releases are built on GitHub Actions (`.github/workflows/desktop-release.yml`, Windows runner) and uploaded
to the Flexis server, which then offers them to installed apps.

1. Push a tag. The tag message becomes the release notes shown in the app:

   ```bash
   git tag -a desktop-v0.2.0 -m "• Quiet hours
   • Faster reconnects after sleep"
   git push origin desktop-v0.2.0
   ```

   Or run the workflow manually (Actions → Desktop release → Run workflow) with a version and notes.

2. The workflow sets the version in `tauri.conf.json` and `Cargo.toml`, builds
   `Flexis_<version>_x64-setup.exe` plus its `.sig`, keeps both as a workflow artifact, and posts them to
   `POST {FLEXIS_SERVER_URL}/api/desktop/releases` with `Authorization: Publish <token>`.

3. Installed apps check `GET /api/desktop/updates/{target}/{arch}/{currentVersion}` on start and every
   6 hours, and offer the update (or install it automatically if the user turned that on in About).

The first install: download the installer from the Flexis web app, or from
`{server}/api/desktop/download`, or from the workflow artifact.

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
