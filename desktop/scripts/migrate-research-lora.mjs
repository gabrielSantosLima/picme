#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, open, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const DEFAULT_RELEASE_TAG = "desktop-lora-source-b-v1";
export const DEFAULT_ARTIFACT_NAME = "picme-lora-source-b.safetensors";
export const DEFAULT_TRIGGER = "pixme_srcb";
export const DEFAULT_WEIGHT = "1.0";
export const DEFAULT_REPO = "gabrielSantosLima/picme";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, "../..");

function normalizePath(value) {
  return value.replaceAll("\\", "/");
}

function parseStep(fileName) {
  const match = fileName.match(/step[_-]?(\d+)/i);
  return match ? Number.parseInt(match[1], 10) : null;
}

async function walkSafetensors(root, baseRoot, out) {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === "exports") continue;
    const full = join(root, entry.name);
    if (entry.isDirectory()) {
      await walkSafetensors(full, baseRoot, out);
    } else if (entry.isFile() && entry.name.endsWith(".safetensors")) {
      const info = await stat(full);
      out.push({
        absolutePath: resolve(full),
        relativePath: normalizePath(relative(baseRoot, full)),
        fileName: entry.name,
        size: info.size,
        mtimeMs: info.mtimeMs,
        step: parseStep(entry.name),
      });
    }
  }
}

export async function listCheckpoints(researchRoot) {
  const items = [];
  await walkSafetensors(researchRoot, researchRoot, items);
  items.sort((a, b) => {
    if (a.step !== b.step) {
      if (a.step === null) return 1;
      if (b.step === null) return -1;
      return a.step - b.step;
    }
    return a.relativePath.localeCompare(b.relativePath);
  });
  return items;
}

export function selectCheckpoint(checkpoints, selector) {
  const value = String(selector).trim();
  if (!value) throw new Error("Checkpoint selector is empty.");
  const normalized = normalizePath(value);
  const exact = checkpoints.filter(
    (item) =>
      item.relativePath === normalized ||
      item.absolutePath === normalizePath(resolve(value)) ||
      item.fileName === value,
  );
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    throw new Error(
      `Ambiguous checkpoint selector "${selector}": matches ${exact.map((i) => i.relativePath).join(", ")}`,
    );
  }
  if (/^\d+$/.test(value)) {
    const step = Number.parseInt(value, 10);
    const matches = checkpoints.filter((item) => item.step === step);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error(
        `Ambiguous step "${selector}": matches ${matches.map((i) => i.relativePath).join(", ")}. Pass a relative path instead.`,
      );
    }
  }
  throw new Error(
    `Checkpoint not found for "${selector}". Use --list to see available checkpoints.`,
  );
}

export async function inspectSafetensors(filePath) {
  const handle = await open(filePath, "r");
  try {
    const sizeBuffer = Buffer.alloc(8);
    const { bytesRead } = await handle.read(sizeBuffer, 0, 8, 0);
    if (bytesRead !== 8) throw new Error(`${filePath} is not a valid safetensors file.`);
    const headerLength = Number(sizeBuffer.readBigUInt64LE(0));
    if (!Number.isFinite(headerLength) || headerLength <= 0 || headerLength > 64 * 1024 * 1024) {
      throw new Error(`${filePath} has an invalid safetensors header length.`);
    }
    const headerBuffer = Buffer.alloc(headerLength);
    const headerRead = await handle.read(headerBuffer, 0, headerLength, 8);
    if (headerRead.bytesRead !== headerLength) {
      throw new Error(`${filePath} has a truncated safetensors header.`);
    }
    const header = JSON.parse(headerBuffer.toString("utf8"));
    const keys = Object.keys(header).filter((key) => key !== "__metadata__");
    const isLora = keys.some((key) =>
      /(^|[._])(lora_(down|up)|lora\.up|lora\.down)/i.test(key),
    );
    if (!isLora) {
      throw new Error(`${filePath} does not look like a LoRA safetensors file.`);
    }
    const metadata = header.__metadata__ ?? {};
    return {
      keyCount: keys.length,
      metadata: {
        architecture: metadata["modelspec.architecture"] ?? null,
        steps: metadata.ss_steps ?? null,
        networkDim: metadata.ss_network_dim ?? null,
        networkAlpha: metadata.ss_network_alpha ?? null,
      },
    };
  } finally {
    await handle.close();
  }
}

export function sha256File(filePath) {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolvePromise(hash.digest("hex")));
  });
}

export function buildManifestContent(content, metadata) {
  const itemPattern =
    /(id:\s*"xlLora",[\s\S]*?fileName:\s*")([^"]+)("[\s\S]*?url:\s*")([^"]+)("[\s\S]*?size:\s*)(\d+)([\s\S]*?sha256:\s*")([a-f0-9]{64})(")/;
  if (!itemPattern.test(content)) {
    throw new Error("Could not locate the xlLora entry in pixelPackManifest.ts.");
  }
  let next = content.replace(
    itemPattern,
    (_m, prefix, _file, mid1, _url, mid2, _size, mid3, _sha, suffix) =>
      `${prefix}${metadata.fileName}${mid1}${metadata.url}${mid2}${metadata.size}${mid3}${metadata.sha256}${suffix}`,
  );
  const pathPattern = /(xlLora:\s*join\(root,\s*")([^"]+)("\))/;
  if (!pathPattern.test(next)) {
    throw new Error("Could not locate the xlLora path in pixelPackManifest.ts.");
  }
  next = next.replace(
    pathPattern,
    (_m, prefix, _file, suffix) => `${prefix}${metadata.fileName}${suffix}`,
  );
  return next;
}

export function buildPlanContent(content, trigger) {
  const pattern = /(export const PIXEL_STYLE_TRIGGER = ")([^"]*)(";)/;
  if (!pattern.test(content)) {
    throw new Error("Could not locate PIXEL_STYLE_TRIGGER in plan.ts.");
  }
  return content.replace(pattern, (_m, prefix, _old, suffix) => `${prefix}${trigger}${suffix}`);
}

export function formatWeight(weight) {
  const value = Number(weight);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid LoRA weight: ${weight}`);
  }
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

export function buildDglContent(content, weight) {
  const pattern = /(export const PIXEL_LORA_WEIGHT = )([0-9.]+)(;)/;
  if (!pattern.test(content)) {
    throw new Error("Could not locate PIXEL_LORA_WEIGHT in dgl.ts.");
  }
  return content.replace(
    pattern,
    (_m, prefix, _old, suffix) => `${prefix}${formatWeight(weight)}${suffix}`,
  );
}

export function releaseDownloadUrl({
  repo = DEFAULT_REPO,
  releaseTag,
  artifactName,
}) {
  return `https://github.com/${repo}/releases/download/${encodeURIComponent(releaseTag)}/${encodeURIComponent(artifactName)}`;
}

function defaultRunner(command, args) {
  if (process.platform === "win32" && command === "npm") {
    return execFileSync(
      process.env.ComSpec ?? "cmd.exe",
      ["/d", "/s", "/c", "npm", ...args],
      { stdio: "inherit" },
    );
  }
  return execFileSync(command, args, { stdio: "inherit" });
}

export async function uploadToRelease({
  tag,
  filePath,
  runner = defaultRunner,
}) {
  try {
    runner("gh", ["release", "view", tag]);
    runner("gh", ["release", "upload", tag, filePath, "--clobber"]);
  } catch {
    runner("gh", [
      "release",
      "create",
      tag,
      filePath,
      "--title",
      tag,
      "--notes",
      "PicMe desktop LoRA artifact",
    ]);
  }
}

export async function applyMigration({
  repoRoot = DEFAULT_REPO_ROOT,
  checkpointSelector,
  checkpoint,
  releaseTag = DEFAULT_RELEASE_TAG,
  artifactName = DEFAULT_ARTIFACT_NAME,
  trigger = DEFAULT_TRIGGER,
  weight = DEFAULT_WEIGHT,
  uploadRelease = false,
  dryRun = false,
  verify = true,
  repo = DEFAULT_REPO,
  log = console.log,
  runner = defaultRunner,
  researchRoot = join(repoRoot, "research", "training", "outputs"),
}) {
  const checkpoints = await listCheckpoints(researchRoot);
  const selected =
    checkpoint && typeof checkpoint === "object"
      ? checkpoint
      : selectCheckpoint(checkpoints, checkpointSelector);
  await inspectSafetensors(selected.absolutePath);
  const sha256 = await sha256File(selected.absolutePath);
  if (!artifactName.endsWith(".safetensors")) {
    throw new Error("Artifact name must end with .safetensors.");
  }
  const url = releaseDownloadUrl({ repo, releaseTag, artifactName });

  const manifestPath = join(
    repoRoot,
    "desktop",
    "src",
    "main",
    "domain",
    "services",
    "pixelPackManifest.ts",
  );
  const planPath = join(
    repoRoot,
    "desktop",
    "src",
    "shared",
    "pixelart",
    "plan.ts",
  );
  const dglPath = join(
    repoRoot,
    "desktop",
    "src",
    "shared",
    "pixelart",
    "dgl.ts",
  );

  const [manifestContent, planContent, dglContent] = await Promise.all([
    readFile(manifestPath, "utf8"),
    readFile(planPath, "utf8"),
    readFile(dglPath, "utf8"),
  ]);
  const metadata = {
    fileName: artifactName,
    url,
    size: selected.size,
    sha256,
  };
  const nextManifest = buildManifestContent(manifestContent, metadata);
  const nextPlan = buildPlanContent(planContent, trigger);
  const nextDgl = buildDglContent(dglContent, weight);

  const summary = {
    checkpoint: selected.relativePath,
    artifactName,
    url,
    size: selected.size,
    sha256,
    trigger,
    weight: formatWeight(weight),
    dryRun,
  };
  if (dryRun) {
    log("[dry-run] LoRA migration plan:");
    log(JSON.stringify(summary, null, 2));
    return summary;
  }

  const exportsDir = join(researchRoot, "exports");
  await mkdir(exportsDir, { recursive: true });
  const stagedPath = join(exportsDir, artifactName);
  await copyFile(selected.absolutePath, stagedPath);

  if (uploadRelease) {
    log(`Uploading ${artifactName} to GitHub release ${releaseTag}...`);
    await uploadToRelease({ tag: releaseTag, filePath: stagedPath, runner });
  }

  await writeFile(manifestPath, nextManifest, "utf8");
  await writeFile(planPath, nextPlan, "utf8");
  await writeFile(dglPath, nextDgl, "utf8");
  log("Updated desktop pixel pack manifest, LoRA trigger and LoRA weight.");
  log(JSON.stringify(summary, null, 2));

  if (verify) {
    const desktopDir = join(repoRoot, "desktop");
    for (const script of ["typecheck", "lint", "test"]) {
      log(`Running desktop npm run ${script}...`);
      runner("npm", ["run", script], { cwd: desktopDir });
    }
  }
  return summary;
}

async function promptSelection(checkpoints) {
  console.log("Available checkpoints:");
  checkpoints.forEach((item, index) => {
    const step = item.step === null ? "-" : item.step;
    console.log(
      `  [${index + 1}] step=${step} size=${item.size} ${item.relativePath}`,
    );
  });
  const readline = await import("node:readline/promises");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = (await rl.question("Select checkpoint number: ")).trim();
    const index = Number.parseInt(answer, 10) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= checkpoints.length) {
      throw new Error("Invalid selection.");
    }
    return checkpoints[index];
  } finally {
    rl.close();
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      list: { type: "boolean", default: false },
      checkpoint: { type: "string" },
      "release-tag": { type: "string", default: DEFAULT_RELEASE_TAG },
      "artifact-name": { type: "string", default: DEFAULT_ARTIFACT_NAME },
      trigger: { type: "string", default: DEFAULT_TRIGGER },
      weight: { type: "string", default: DEFAULT_WEIGHT },
      "upload-release": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "skip-verify": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) {
    console.log(`Usage: node scripts/migrate-research-lora.mjs [options]

Options:
  --list                     List safetensors checkpoints in research/training/outputs
  --checkpoint <selector>   Checkpoint step number, filename, relative or absolute path
  --release-tag <tag>       GitHub release tag (default: ${DEFAULT_RELEASE_TAG})
  --artifact-name <name>    Release asset filename (default: ${DEFAULT_ARTIFACT_NAME})
  --trigger <word>          LoRA trigger word (default: ${DEFAULT_TRIGGER})
  --weight <number>         LoRA inference weight (default: ${DEFAULT_WEIGHT})
  --upload-release          Upload staged artifact with gh before updating desktop files
  --dry-run                 Print planned changes without writing
  --skip-verify             Skip desktop typecheck/lint/test after updating
  --help                    Show this help`);
    return;
  }
  const researchRoot = join(
    DEFAULT_REPO_ROOT,
    "research",
    "training",
    "outputs",
  );
  if (values.list) {
    const items = await listCheckpoints(researchRoot);
    if (items.length === 0) {
      console.log("No safetensors checkpoints found.");
      return;
    }
    items.forEach((item, index) => {
      console.log(
        `[${index + 1}] step=${item.step ?? "-"} size=${item.size} ${item.relativePath}`,
      );
    });
    return;
  }
  let checkpoint;
  let checkpointSelector = values.checkpoint;
  if (!checkpointSelector) {
    if (!process.stdin.isTTY) {
      throw new Error(
        "No checkpoint selected. Pass --checkpoint <selector> or run interactively with --list.",
      );
    }
    checkpoint = await promptSelection(await listCheckpoints(researchRoot));
  }
  await applyMigration({
    checkpoint,
    checkpointSelector,
    releaseTag: values["release-tag"],
    artifactName: values["artifact-name"],
    trigger: values.trigger,
    weight: values.weight,
    uploadRelease: values["upload-release"],
    dryRun: values["dry-run"],
    verify: !values["skip-verify"],
  });
}

const invokedDirectly =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
