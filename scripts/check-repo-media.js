#!/usr/bin/env node
/**
 * Fails if shipped media violates the demo budget or local intermediates could
 * leak into a deployment artifact.
 */
const { execFileSync, execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const ffmpeg = require("ffmpeg-static");

const ROOT = path.join(__dirname, "..");
const MAX_TRACKED_DEMO_MB = 80;
const LOCALES = ["en", "fr"];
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

function durationSeconds(file) {
  if (!ffmpeg) throw new Error("ffmpeg-static did not provide a binary");
  let stderr = "";
  try {
    execFileSync(ffmpeg, ["-i", file], {
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch (error) {
    stderr = error.stderr?.toString() || "";
  }
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  if (!match) throw new Error(`Could not read media duration: ${file}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function timestampSeconds(value) {
  const match = value.match(/(\d+):(\d+):(\d+\.\d+)/);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function lastCaptionEnd(vtt) {
  const timestamps = [...vtt.matchAll(/-->\s*(\d+:\d+:\d+\.\d+)/g)];
  return timestamps.length
    ? timestampSeconds(timestamps[timestamps.length - 1][1])
    : null;
}

// Portrait "on the job" stories (src/components/demo-video/stories.ts): each needs
// its MP4, WebVTT captions that end inside the video (the end card runs a little
// past the last spoken line) and a poster. Captions are spoken-word only, so the
// honesty label is checked in the message files by tests/demo-and-pilot.spec.ts.
for (const story of ["under-the-sink"]) {
  const base = path.join(ROOT, "public/demo-video/stories");
  const poster = path.join(base, `${story}-poster.jpg`);
  if (!fs.existsSync(poster)) errors.push(`${story}: poster is missing`);
  for (const locale of LOCALES) {
    const label = `story ${story} ${locale.toUpperCase()}`;
    try {
      const videoDuration = durationSeconds(path.join(base, `${story}-${locale}.mp4`));
      const captions = fs.readFileSync(
        path.join(base, "captions", `${story}-${locale}.vtt`),
        "utf8",
      );
      if (!captions.replace(/^﻿/, "").startsWith("WEBVTT")) {
        errors.push(`${label} captions do not start with WEBVTT`);
      }
      const captionEnd = lastCaptionEnd(captions);
      if (
        captionEnd === null ||
        captionEnd > videoDuration + 0.05 ||
        videoDuration - captionEnd > 3
      ) {
        errors.push(
          `${label} captions end at ${captionEnd ?? "unknown"}s but the MP4 is ${videoDuration.toFixed(2)}s`,
        );
      }
    } catch (error) {
      errors.push(
        `${label}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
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
