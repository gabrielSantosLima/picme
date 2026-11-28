#!/usr/bin/env node
import { createHash } from "node:crypto";
import { chmodSync, createWriteStream, existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import AdmZip from "adm-zip";

const RELEASE = "master-1147-3b0426f";
const BINARIES = {
  "win32-x64": {
    asset: "sd-master-3b0426f-bin-win-vulkan-x64.zip",
    sha256:
      "34b19c7ece4778c7eb92563b5dbdb7b1b67e7d2b27e16944ef05791bf9a14c96",
    size: 31104857,
  },
  "linux-x64": {
    asset: "sd-master-3b0426f-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip",
    sha256:
      "a13dadbe327415b6c9440d506d68aad0e6c71ea8d1d65b2cb6d3e95396d0eb3b",
    size: 44077342,
  },
};

const key = `${process.platform}-${process.arch}`;
const manifest = BINARIES[key];

if (!manifest) {
  throw new Error(`Unsupported platform for sd.cpp binaries: ${key}`);
}

const force = process.argv.includes("--force");
const target = resolve("resources", "bin", key);
const markerPath = join(target, ".ready");
const cacheDir = resolve(".cache", "bin", RELEASE);
const zipPath = join(cacheDir, manifest.asset);

async function sha256(file) {
  const hash = createHash("sha256");
  const data = await readFile(file);
  hash.update(data);
  return hash.digest("hex");
}

async function isReady() {
  if (force || !existsSync(markerPath)) return false;
  try {
    const marker = JSON.parse(await readFile(markerPath, "utf8"));
    return marker.release === RELEASE && marker.sha256 === manifest.sha256;
  } catch {
    return false;
  }
}

async function download() {
  await mkdir(cacheDir, { recursive: true });

  if (!force && existsSync(zipPath)) {
    const info = await stat(zipPath);
    if (info.size === manifest.size && (await sha256(zipPath)) === manifest.sha256) {
      console.log(`Using cached ${manifest.asset}`);
      return;
    }
    await rm(zipPath, { force: true });
  }

  const url = `https://github.com/leejet/stable-diffusion.cpp/releases/download/${RELEASE}/${manifest.asset}`;
  console.log(`Downloading ${manifest.asset} (${(manifest.size / 1024 / 1024).toFixed(1)} MB)`);

  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed: HTTP ${response.status}`);
  }

  const partPath = `${zipPath}.part`;
  await pipeline(
    Readable.fromWeb(response.body),
    createWriteStream(partPath),
  );

  const info = await stat(partPath);
  if (info.size !== manifest.size) {
    await rm(partPath, { force: true });
    throw new Error(
      `Unexpected size for ${manifest.asset}: ${info.size} != ${manifest.size}`,
    );
  }
  if ((await sha256(partPath)) !== manifest.sha256) {
    await rm(partPath, { force: true });
    throw new Error(`Checksum mismatch for ${manifest.asset}`);
  }

  await rename(partPath, zipPath);
}

async function install() {
  const temp = resolve("resources", "bin", `.tmp-${key}`);
  await rm(temp, { recursive: true, force: true });
  await mkdir(temp, { recursive: true });
  new AdmZip(zipPath).extractAllTo(temp, true);

  await rm(target, { recursive: true, force: true });
  await mkdir(dirname(target), { recursive: true });
  await rename(temp, target);

  if (process.platform !== "win32") {
    for (const name of ["sd-server", "sd-cli"]) {
      const binary = join(target, name);
      if (existsSync(binary)) chmodSync(binary, 0o755);
    }
  }

  await writeFile(
    markerPath,
    JSON.stringify(
      { release: RELEASE, asset: manifest.asset, sha256: manifest.sha256 },
      null,
      2,
    ),
  );
  console.log(`sd.cpp ready at resources/bin/${key}`);
}

if (await isReady()) {
  console.log(`sd.cpp already present at resources/bin/${key}`);
} else {
  await download();
  await install();
}
