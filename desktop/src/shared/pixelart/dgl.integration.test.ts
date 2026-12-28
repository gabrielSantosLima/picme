import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildSdxlStillScript } from "./dgl";

const binary = join(
  process.cwd(),
  "resources",
  "bin",
  `${process.platform}-${process.arch}`,
  process.platform === "win32" ? "sd-cli.exe" : "sd-cli",
);
const dir = mkdtempSync(join(tmpdir(), "picme-dgl-"));

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

function compile(script: string): string {
  const file = join(dir, `${Math.random().toString(36).slice(2)}.dgl`);
  writeFileSync(file, script);
  try {
    return execFileSync(binary, ["-M", "dgl", "--script", file, "--check"], {
      encoding: "utf8",
      timeout: 120_000,
      windowsHide: true,
    });
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string };
    throw new Error(`${failure.stdout ?? ""}${failure.stderr ?? ""}`);
  }
}

describe.skipIf(!existsSync(binary))("DGL compiler", () => {
  it("accepts the SDXL still program", () => {
    const script = buildSdxlStillScript({
      prompt: "a knight, pixel art, pixel",
      negativePrompt: "",
      seed: 42,
      width: 1024,
      height: 1024,
      steps: 20,
      cfgScale: 7,
      sampler: "euler_a",
      models: {
        weights: "C:/models/pixelartdiffusionxl_spriteShaper.safetensors",
        lora: "C:/models/pixel-art-xl.safetensors",
      },
      outputDir: dir,
    });
    expect(compile(script)).toContain(
      "DGL syntax and types are valid",
    );
  });
});
