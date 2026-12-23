# Changelog

All notable changes to Flexis Desktop. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html):

- **MAJOR** (2.0.0): breaking changes, such as needing a newer Flexis server or dropping a setting.
- **MINOR** (1.3.0): new features that keep working with the same server.
- **PATCH** (1.2.4): bug fixes and small polish only.
- **Pre-release** (1.3.0-beta.1): test builds. Only apps already on a beta get them.
- **[CRITICAL]** next to a version: installed right away, even when automatic updates are off.

Write changes under **Unreleased** as you go; `npm run release -- patch|minor|major` turns that section into the
new version's notes (shown in the app's "What's new").

## [Unreleased]

## [0.2.1] - 2026-12-23

### Fixed
- Flexis no longer closes when connecting on PCs with certain VPN or network-filter software installed (for example Astrill VPN). This also applies to checking for and downloading updates.

## [0.2.0] - 2026-12-22

### Added
- Flexis notification popups: new mail now appears as a branded card in the bottom-right corner, with the label's icon, sender, subject and buttons to open the mail or dismiss it. Click a card to jump to that mail in Activity. Up to three cards show at once ("+N more" for the rest); they hide on their own after a few seconds, wait while the pointer is over them, and never take focus from what you're typing.
- Settings › Notification style: keep the new Flexis popups (default) or use standard Windows notifications. Also choose how long popups stay, or keep them until you dismiss them.
- Quiet hours: mute notifications every day at set times (e.g. overnight); mail still appears in Activity.
- Theme: follow Windows, or always use light or dark.
- Activity shows which mail you haven't seen yet: unread count in the menu, an Unread filter, "Mark all as read" and search.
- A guided first-run setup: welcome, connect to your server (with clearer messages when an address doesn't work), approve this computer, then pick your notification style and labels.
- About › Troubleshooting: reconnect now and send a test notification, next to Open logs.

### Changed
- New Flexis logo and app icon.
- A fresh design in the Flexis brand colors with the Inter font: a new menu with your connection, name and group at a glance, a timeline view of Activity grouped by day, and clearer Settings and About pages, with gentle animations (reduced when Windows asks for less motion).

## [0.1.1] - 2026-12-22

### Added
- "Open logs" on the first screen and in About › Troubleshooting. Flexis.log records start-up, connections and errors; crash.log records any crash with its exact location.

### Fixed
- An internal error no longer closes the app; it is logged and shown as an error instead.

## [0.1.0] - 2026-12-22

### Added
- Windows notifications when Mail Check labels a mail Schedule or Availability (labels can be changed in Settings).
- Secure sign-in: approve a one-time code in Flexis; the app never sees your password.
- Activity feed, quiet hours / pause, tray icon, start with Windows.
- Automatic, signed updates from your Flexis server.
