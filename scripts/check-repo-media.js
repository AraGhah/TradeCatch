#!/usr/bin/env node
/**
 * Fails if shipped media violates the demo budget or local intermediates could
 * leak into a deployment artifact.
 */
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const MAX_TRACKED_DEMO_MB = 80;
// Prefer CDN/object-storage + modern WebM/AV1 variants for delivery; keep
// git-tracked MP4s under this budget for repo size only.

function trackedFiles() {
  try {
    return execSync("git ls-files -z", { cwd: ROOT, encoding: "buffer" })
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
  } catch {
    return [];
  }
}

const files = trackedFiles();
const errors = [];
const forbidden = [
  /^public\/demo-video\/exports\//,
  /\.wav$/i,
  /\/\.tmp\//,
  /^TradeCatch-(Demo|Platform|MissedCall)-.*\.(mp4|webm)$/,
  /^public\/demo-video\/.*\.webm$/i,
];

let demoBytes = 0;
for (const rel of files) {
  if (forbidden.some((re) => re.test(rel.replace(/\\/g, "/")))) {
    errors.push(`Tracked forbidden media path: ${rel}`);
  }
  const norm = rel.replace(/\\/g, "/");
  if (norm.startsWith("public/demo-video/")) {
    try {
      demoBytes += fs.statSync(path.join(ROOT, rel)).size;
    } catch {
      // missing blob
    }
  }
}

function containsFiles(directory) {
  if (!fs.existsSync(directory)) return false;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    if (entry.isFile() || (entry.isDirectory() && containsFiles(child))) {
      return true;
    }
  }
  return false;
}

const legacyExportDir = path.join(ROOT, "public/demo-video/exports");
if (containsFiles(legacyExportDir)) {
  errors.push(
    "Local demo exports exist under public/demo-video/exports and would be copied into the deployment. Move them to .artifacts/demo-video/exports.",
  );
}

if (containsFiles(path.join(ROOT, "public/demo-video/stories"))) {
  errors.push("Retired demo videos must stay outside the public directory.");
}

const demoMb = demoBytes / (1024 * 1024);
if (demoMb > MAX_TRACKED_DEMO_MB) {
  errors.push(
    `Tracked public/demo-video is ${demoMb.toFixed(1)} MB (max ${MAX_TRACKED_DEMO_MB}). Keep one optimized EN + FR MP4 per demo cut.`,
  );
}

if (errors.length) {
  console.error("Repository media check failed:");
  for (const e of errors) console.error(` - ${e}`);
  process.exit(1);
}

console.log(
  `Media check OK (tracked public/demo-video ≈ ${demoMb.toFixed(1)} MB)`,
);
