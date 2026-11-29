import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildDglScript } from "./dgl";
import { RECIPES } from "./recipes";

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
  it("accepts the full character program", () => {
    const { script } = buildDglScript({
      recipe: RECIPES.character,
      prompt: "a knight walking",
      negativePrompt: "",
      seed: 42,
      models: {
        weights:
          "C:/Users/limag/AppData/Roaming/PicMe-dev/models/checkpoints/stable-diffusion-v1-5-pruned-emaonly-Q8_0.gguf",
        motion: "C:/models/mm_sd15_v3.safetensors",
        lora: "C:/models/v3_sd15_adapter.ckpt",
        clipVision: "C:/models/clip_vision_h.safetensors",
        ipAdapter: "C:/models/ip-adapter_sd15.safetensors",
        control: "C:/models/control_openpose.safetensors",
      },
      inputs: {
        reference: "C:/input/reference.png",
        posesDir: "C:/input/walk",
      },
      outputDir: dir,
      includeVideo: true,
    });
    expect(compile(script as string)).toContain(
      "DGL syntax and types are valid",
    );
  });

  it("accepts the seamless tile program", () => {
    const { script } = buildDglScript({
      recipe: RECIPES.tile,
      prompt: "stone floor",
      negativePrompt: "",
      seed: 7,
      models: {
        weights: "C:/models/sd15.gguf",
        lora: "C:/models/pixel-art.safetensors",
      },
      inputs: {},
      outputDir: dir,
    });
    expect(compile(script as string)).toContain(
      "DGL syntax and types are valid",
    );
  });
});
