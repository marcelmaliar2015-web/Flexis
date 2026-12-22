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

### Changed
- New Flexis logo and app icon.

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
