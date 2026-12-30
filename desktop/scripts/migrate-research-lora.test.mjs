import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyMigration,
  buildDglContent,
  buildManifestContent,
  buildPlanContent,
  inspectSafetensors,
  listCheckpoints,
  releaseDownloadUrl,
  selectCheckpoint,
  sha256File,
  uploadToRelease,
} from "./migrate-research-lora.mjs";

const DESKTOP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = resolve(DESKTOP_DIR, "..");
const SOURCE_FILES = [
  "desktop/src/main/domain/services/pixelPackManifest.ts",
  "desktop/src/shared/pixelart/plan.ts",
  "desktop/src/shared/pixelart/dgl.ts",
];

let tempDir = null;

afterEach(async () => {
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
});

function loraBytes(label) {
  const header = JSON.stringify({
    __metadata__: {
      "modelspec.architecture": "stable-diffusion-xl-v1-base/lora",
      ss_steps: "500",
      ss_network_dim: "16",
    },
    "lora_unet_test.lora_down.weight": {
      dtype: "F16",
      shape: [1, 1],
      data_offsets: [0, 2],
    },
    "lora_unet_test.lora_up.weight": {
      dtype: "F16",
      shape: [1, 1],
      data_offsets: [2, 4],
    },
  });
  const payload = Buffer.from(label);
  const buffer = Buffer.alloc(8 + header.length + payload.length);
  buffer.writeBigUInt64LE(BigInt(header.length), 0);
  buffer.write(header, 8, "utf8");
  payload.copy(buffer, 8 + header.length);
  return buffer;
}

async function makeFixture(checkpoints) {
  tempDir = await mkdtemp(join(tmpdir(), "picme-migrate-"));
  for (const rel of SOURCE_FILES) {
    const target = join(tempDir, rel);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readFile(join(REPO_ROOT, rel)));
  }
  const outputs = join(tempDir, "research", "training", "outputs");
  for (const entry of checkpoints) {
    const target = join(outputs, entry.relativePath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, entry.bytes ?? loraBytes(entry.label ?? entry.relativePath));
  }
  return { repoRoot: tempDir, researchRoot: outputs };
}

describe("research LoRA migration script", () => {
  it("discovers checkpoints recursively and parses step numbers", async () => {
    const fixture = await makeFixture([
      { relativePath: "run/source-b-lora-v1-step00000200.safetensors" },
      { relativePath: "run-cont/source-b-lora-v1-step00000050.safetensors" },
      { relativePath: "run-cont/source-b-lora-v1-step00000100.safetensors" },
    ]);
    const items = await listCheckpoints(fixture.researchRoot);
    expect(items.map((item) => item.step)).toEqual([50, 100, 200]);
    expect(
      selectCheckpoint(items, "100").relativePath.endsWith(
        "run-cont/source-b-lora-v1-step00000100.safetensors",
      ),
    ).toBe(true);
    expect(selectCheckpoint(items, "200").fileName).toBe(
      "source-b-lora-v1-step00000200.safetensors",
    );
    expect(() => selectCheckpoint(items, "999")).toThrow("not found");
  });

  it("rejects ambiguous step selectors", async () => {
    const fixture = await makeFixture([
      { relativePath: "a/model-step00000100.safetensors" },
      { relativePath: "b/other-step00000100.safetensors" },
    ]);
    const items = await listCheckpoints(fixture.researchRoot);
    expect(() => selectCheckpoint(items, "100")).toThrow("Ambiguous");
    expect(
      selectCheckpoint(items, "a/model-step00000100.safetensors").relativePath,
    ).toBe("a/model-step00000100.safetensors");
  });

  it("validates safetensors LoRA headers", async () => {
    const fixture = await makeFixture([
      { relativePath: "run/model-step00000100.safetensors" },
    ]);
    const items = await listCheckpoints(fixture.researchRoot);
    const info = await inspectSafetensors(items[0].absolutePath);
    expect(info.keyCount).toBe(2);
    expect(info.metadata.networkDim).toBe("16");

    const invalidPath = join(fixture.researchRoot, "invalid.safetensors");
    const json = JSON.stringify({ "model.weight": {} });
    const invalid = Buffer.alloc(8 + json.length);
    invalid.writeBigUInt64LE(BigInt(json.length), 0);
    invalid.write(json, 8, "utf8");
    await writeFile(invalidPath, invalid);
    await expect(inspectSafetensors(invalidPath)).rejects.toThrow(
      "does not look like a LoRA",
    );
  });

  it("builds updated manifest, trigger and weight content", () => {
    const manifest = `export const X = {
  id: "xlLora",
  fileName: "old.safetensors",
  url: "https://old",
  size: 1,
  sha256:
    "${"a".repeat(64)}",
};
xlLora: join(root, "old.safetensors"),`;
    const updated = buildManifestContent(manifest, {
      fileName: "new.safetensors",
      url: "https://github.com/x/y/releases/download/tag/new.safetensors",
      size: 123,
      sha256: "b".repeat(64),
    });
    expect(updated).toContain('fileName: "new.safetensors"');
    expect(updated).toContain("size: 123");
    expect(updated).toContain(`sha256:\n    "${"b".repeat(64)}"`);
    expect(updated).toContain('xlLora: join(root, "new.safetensors")');
    expect(buildPlanContent('export const PIXEL_STYLE_TRIGGER = "pixel";', "pixme_srcb")).toBe(
      'export const PIXEL_STYLE_TRIGGER = "pixme_srcb";',
    );
    expect(buildDglContent("export const PIXEL_LORA_WEIGHT = 0.5;", "1.0")).toBe(
      "export const PIXEL_LORA_WEIGHT = 1.0;",
    );
    expect(releaseDownloadUrl({ releaseTag: "tag", artifactName: "a b.safetensors" })).toBe(
      "https://github.com/gabrielSantosLima/picme/releases/download/tag/a%20b.safetensors",
    );
  });

  it("supports dry-run without mutating files or staging artifacts", async () => {
    const fixture = await makeFixture([
      { relativePath: "run/source-b-lora-v1-step00000500.safetensors" },
    ]);
    const manifestPath = join(
      fixture.repoRoot,
      "desktop/src/main/domain/services/pixelPackManifest.ts",
    );
    const before = await readFile(manifestPath, "utf8");
    const summary = await applyMigration({
      ...fixture,
      checkpointSelector: "500",
      dryRun: true,
      verify: false,
      log: () => undefined,
    });
    expect(summary.checkpoint).toBe(
      "run/source-b-lora-v1-step00000500.safetensors",
    );
    expect(summary.trigger).toBe("pixme_srcb");
    expect(summary.weight).toBe("1.0");
    expect(await readFile(manifestPath, "utf8")).toBe(before);
  });

  it("applies the migration to manifest, prompt trigger and LoRA weight", async () => {
    const fixture = await makeFixture([
      { relativePath: "run-cont/source-b-lora-v1-step00000100.safetensors" },
    ]);
    const checkpoint = join(
      fixture.researchRoot,
      "run-cont/source-b-lora-v1-step00000100.safetensors",
    );
    const expectedSha = await sha256File(checkpoint);
    const summary = await applyMigration({
      ...fixture,
      checkpointSelector: "100",
      releaseTag: "desktop-lora-v1",
      artifactName: "custom-lora.safetensors",
      verify: false,
      log: () => undefined,
    });
    expect(summary.sha256).toBe(expectedSha);
    expect(summary.url).toBe(
      "https://github.com/gabrielSantosLima/picme/releases/download/desktop-lora-v1/custom-lora.safetensors",
    );

    const manifest = await readFile(
      join(fixture.repoRoot, "desktop/src/main/domain/services/pixelPackManifest.ts"),
      "utf8",
    );
    expect(manifest).toContain('fileName: "custom-lora.safetensors"');
    expect(manifest).toContain(
      "https://github.com/gabrielSantosLima/picme/releases/download/desktop-lora-v1/custom-lora.safetensors",
    );
    expect(manifest).toContain(expectedSha);
    expect(manifest).toContain('xlLora: join(root, "custom-lora.safetensors")');

    const plan = await readFile(
      join(fixture.repoRoot, "desktop/src/shared/pixelart/plan.ts"),
      "utf8",
    );
    expect(plan).toContain('export const PIXEL_STYLE_TRIGGER = "pixme_srcb";');

    const dgl = await readFile(
      join(fixture.repoRoot, "desktop/src/shared/pixelart/dgl.ts"),
      "utf8",
    );
    expect(dgl).toContain("export const PIXEL_LORA_WEIGHT = 1.0;");

    const staged = await readFile(
      join(fixture.researchRoot, "exports", "custom-lora.safetensors"),
    );
    expect(createHash("sha256").update(staged).digest("hex")).toBe(expectedSha);
  });

  it("uploads to an existing release with gh or creates one when missing", async () => {
    const calls = [];
    const successRunner = (command, args) => {
      calls.push([command, ...args]);
    };
    await uploadToRelease({
      tag: "tag",
      filePath: "file.safetensors",
      runner: successRunner,
    });
    expect(calls).toEqual([
      ["gh", "release", "view", "tag"],
      ["gh", "release", "upload", "tag", "file.safetensors", "--clobber"],
    ]);

    const createCalls = [];
    const createRunner = (command, args) => {
      createCalls.push([command, ...args]);
      if (args[1] === "view") throw new Error("missing");
    };
    await uploadToRelease({
      tag: "tag",
      filePath: "file.safetensors",
      runner: createRunner,
    });
    expect(createCalls.at(-1)).toEqual([
      "gh",
      "release",
      "create",
      "tag",
      "file.safetensors",
      "--title",
      "tag",
      "--notes",
      "PicMe desktop LoRA artifact",
    ]);
  });
});
