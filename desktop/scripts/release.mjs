#!/usr/bin/env node
// Flexis Desktop release: bump the version (semantic versioning), date the changelog, commit and tag.
//
//   npm run release -- patch                 bug fixes            1.2.3 -> 1.2.4
//   npm run release -- minor                 new features         1.2.3 -> 1.3.0
//   npm run release -- major                 breaking changes     1.2.3 -> 2.0.0
//   npm run release -- minor --beta          start a beta         1.2.3 -> 1.3.0-beta.1
//   npm run release -- beta                  next beta            1.3.0-beta.1 -> 1.3.0-beta.2
//   npm run release -- stable                finish the beta      1.3.0-beta.2 -> 1.3.0
//   npm run release -- 2.0.0                 an exact version
//
// Options:
//   --critical   apps install it right away, even with automatic updates off (security fixes)
//   --dry-run    show what would change, write nothing
//
// It never pushes. Afterwards: `git push origin HEAD desktop-vX.Y.Z` (GitHub Actions builds and publishes),
// or `npm run publish:local` (build on this machine and upload).
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  packageJson: join(root, "package.json"),
  packageLock: join(root, "package-lock.json"),
  tauriConf: join(root, "src-tauri", "tauri.conf.json"),
  cargoToml: join(root, "src-tauri", "Cargo.toml"),
  cargoLock: join(root, "src-tauri", "Cargo.lock"),
  changelog: join(root, "CHANGELOG.md"),
};
const semver = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

function parse(version) {
  const m = semver.exec(version);
  if (!m) fail(`"${version}" is not a version (expected MAJOR.MINOR.PATCH or MAJOR.MINOR.PATCH-beta.N)`);
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null };
}

function compare(a, b) {
  const x = parse(a);
  const y = parse(b);
  for (const key of ["major", "minor", "patch"]) if (x[key] !== y[key]) return x[key] - y[key];
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; // 1.3.0 > 1.3.0-beta.2
  if (!y.pre) return -1;
  const xs = x.pre.split(".");
  const ys = y.pre.split(".");
  for (let i = 0; i < Math.max(xs.length, ys.length); i++) {
    if (xs[i] === undefined) return -1;
    if (ys[i] === undefined) return 1;
    const xn = /^\d+$/.test(xs[i]);
    const yn = /^\d+$/.test(ys[i]);
    if (xn && yn && +xs[i] !== +ys[i]) return +xs[i] - +ys[i];
    if (xn !== yn) return xn ? -1 : 1;
    if (xs[i] !== ys[i]) return xs[i] < ys[i] ? -1 : 1;
  }
  return 0;
}

function next(current, step, beta) {
  const v = parse(current);
  const core = (major, minor, patch) => `${major}.${minor}.${patch}`;
  switch (step) {
    case "major":
      return core(v.major + 1, 0, 0) + (beta ? "-beta.1" : "");
    case "minor":
      return core(v.major, v.minor + 1, 0) + (beta ? "-beta.1" : "");
    case "patch":
      return core(v.major, v.minor, v.patch + 1) + (beta ? "-beta.1" : "");
    case "beta": {
      const m = /^beta\.(\d+)$/.exec(v.pre ?? "");
      if (!m) fail(`${current} is not a beta. Start one with: npm run release -- minor --beta`);
      return `${core(v.major, v.minor, v.patch)}-beta.${+m[1] + 1}`;
    }
    case "stable":
      if (!v.pre) fail(`${current} is already a stable version.`);
      return core(v.major, v.minor, v.patch);
    default:
      parse(step);
      return step;
  }
}

function git(...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const step = args.find((a) => !a.startsWith("--"));
const dryRun = flags.has("--dry-run");
const critical = flags.has("--critical");
for (const flag of flags) {
  if (!["--dry-run", "--critical", "--beta"].includes(flag)) fail(`unknown option ${flag}`);
}
if (!step) fail("say which kind of release: patch | minor | major | beta | stable | X.Y.Z (see the top of scripts/release.mjs)");

const pkg = JSON.parse(readFileSync(files.packageJson, "utf8"));
const current = pkg.version;
const version = next(current, step, flags.has("--beta"));
if (compare(version, current) <= 0) fail(`${version} is not newer than the current ${current}`);
const tag = `desktop-v${version}`;

// The changelog's "Unreleased" section becomes this version's notes.
const changelog = readFileSync(files.changelog, "utf8");
const unreleased = /^## \[Unreleased\][^\n]*\n([\s\S]*?)(?=^## \[|(?![\s\S]))/m.exec(changelog);
if (!unreleased) fail("CHANGELOG.md has no '## [Unreleased]' section");
const notes = unreleased[1].trim();
if (!notes) fail("the Unreleased section of CHANGELOG.md is empty: write what changed first");

const today = new Date().toISOString().slice(0, 10);
const heading = `## [${version}] - ${today}${critical ? " [CRITICAL]" : ""}`;

console.log(`Flexis Desktop ${current} -> ${version}${critical ? " (critical)" : ""}${version.includes("-") ? " (beta channel)" : ""}`);
console.log(`tag ${tag}\n\n${heading}\n${notes}\n`);
if (dryRun) process.exit(0);

if (git("status", "--porcelain", "--", ".")) fail("desktop/ has uncommitted changes: commit or stash them first");
if (git("tag", "--list", tag)) fail(`tag ${tag} already exists`);

// Version lives in five files; all must agree.
pkg.version = version;
writeFileSync(files.packageJson, `${JSON.stringify(pkg, null, 2)}\n`);
const lock = JSON.parse(readFileSync(files.packageLock, "utf8"));
lock.version = version;
if (lock.packages?.[""]) lock.packages[""].version = version;
writeFileSync(files.packageLock, `${JSON.stringify(lock, null, 2)}\n`);
const conf = JSON.parse(readFileSync(files.tauriConf, "utf8"));
conf.version = version;
writeFileSync(files.tauriConf, `${JSON.stringify(conf, null, 2)}\n`);
writeFileSync(files.cargoToml, readFileSync(files.cargoToml, "utf8").replace(/^version = ".*"$/m, `version = "${version}"`));
writeFileSync(
  files.cargoLock,
  readFileSync(files.cargoLock, "utf8").replace(/(name = "flexis-desktop"\nversion = )".*"/, `$1"${version}"`),
);
writeFileSync(
  files.changelog,
  changelog.replace(unreleased[0], `## [Unreleased]\n\n${heading}\n\n${notes}\n\n`),
);

git("add", "--", ".");
git("commit", "-m", `[RELEASE]: Flexis Desktop v${version}`);
git("tag", "-a", tag, "-m", `${critical ? "[CRITICAL]\n" : ""}${notes}`);

console.log(`Committed and tagged ${tag}. Nothing was pushed.`);
console.log("Next, either:");
console.log(`  git push origin HEAD ${tag}     # GitHub Actions builds, signs and publishes`);
console.log("  npm run publish:local             # build here and upload to the server");
