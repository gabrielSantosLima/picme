import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  GenerationParams,
  PixelGenerationParams,
} from "../../../shared/types";
import { RECIPES } from "../../../shared/pixelart/recipes";
import { ImageStore } from "../services/ImageStore";
import type { BackendProgress } from "../services/ImageBackend";
import { GeneratePixelArt } from "./GeneratePixelArt";

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "picme-pixel-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function framePng(): Buffer {
  const png = new PNG({ width: 512, height: 512 });
  for (let y = 0; y < 512; y += 1) {
    for (let x = 0; x < 512; x += 1) {
      const at = (y * 512 + x) * 4;
      const inside = x > 128 && x < 384 && y > 128 && y < 384;
      png.data[at] = inside ? 220 : 255;
      png.data[at + 1] = inside ? 30 : 255;
      png.data[at + 2] = inside ? 30 : 255;
      png.data[at + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

function params(
  overrides: Partial<PixelGenerationParams> = {},
): PixelGenerationParams {
  return {
    prompt: "a knight",
    negativePrompt: "",
    width: 512,
    height: 512,
    steps: 20,
    cfgScale: 7,
    seed: 42,
    sampler: "euler_a",
    assetType: "character",
    ...overrides,
  };
}

function setup(frameCount = 2) {
  writeFileSync(join(dir, "control.safetensors"), "stub");
  const images = new ImageStore(join(dir, "images"));
  const backend = {
    generate: vi.fn(
      async (_params: GenerationParams) => ({
        png: framePng(),
        seed: 42,
        elapsedMs: 100,
      }),
    ),
  };
  const runDgl = vi.fn(
    async (
      _script: string,
      _outputDir: string,
      _onProgress: (progress: BackendProgress) => void,
    ) => ({
      frames: Array.from({ length: frameCount }, () => framePng()),
      elapsedMs: 500,
    }),
  );
  const useCase = new GeneratePixelArt({
    backend: backend as never,
    runDgl,
    images,
    models: {
      weights: "C:/models/base.gguf",
      motion: "C:/models/mm_sd15_v3.safetensors",
      lora: "C:/models/pixel-art.safetensors",
      clipVision: "C:/models/clip.safetensors",
      ipAdapter: "C:/models/ip.safetensors",
      control: join(dir, "control.safetensors"),
      posesDir: join(dir, "missing-poses"),
    },
    outputRoot: join(dir, "out"),
  });
  return { useCase, backend, runDgl, images };
}

describe("GeneratePixelArt", () => {
  it("generates a reference and runs the character DGL", async () => {
    const { useCase, backend, runDgl, images } = setup(8);

    const result = await useCase.execute(
      "session-1",
      params(),
      () => undefined,
      new AbortController().signal,
    );

    expect(backend.generate).not.toHaveBeenCalled();
    expect(runDgl).toHaveBeenCalledTimes(2);
    expect(result.mode).toBe("full");
    expect(result.images).toHaveLength(8);

    const referenceScript = runDgl.mock.calls[0][0] as string;
    expect(referenceScript).toContain("apply_lora");
    expect(referenceScript).toContain("reference/frame-00.png");

    const script = runDgl.mock.calls[1][0] as string;
    expect(script).toContain("ip_adapter::apply");
    expect(script).toContain("controlnet::load");
    expect(script).toContain("apply_lora");
    expect(script).toContain("reference.png");

    const jobDirs = readdirSync(join(dir, "out"));
    const poseFile = jobDirs
      .map((folder) =>
        join(dir, "out", folder, "poses", "pose-00.png"),
      )
      .find(existsSync);
    expect(poseFile).toBeTruthy();
    expect(result.images[0].width).toBe(64);
    expect(result.images[0].height).toBe(64);
    expect(result.images[0].elapsedMs).toBe(500);

    const stored = await images.resolve(
      "session-1",
      result.images[0].id,
    );
    expect(stored).toBeTruthy();
  });

  it("generates a still item without DGL", async () => {
    const { useCase, backend, runDgl } = setup();

    const result = await useCase.execute(
      "session-2",
      params({ assetType: "item", prompt: "a potion" }),
      () => undefined,
      new AbortController().signal,
    );

    expect(backend.generate).toHaveBeenCalledOnce();
    expect(runDgl).not.toHaveBeenCalled();
    expect(result.mode).toBe("none");
    expect(result.images).toHaveLength(1);
    expect(result.images[0].width).toBe(
      RECIPES.item.postprocess.grid.width,
    );
  });

  it("resolves a random seed before planning", async () => {
    const { useCase, runDgl } = setup(1);

    const result = await useCase.execute(
      "session-3",
      params({ seed: -1 }),
      () => undefined,
      new AbortController().signal,
    );

    expect(result.images[0].seed).toBeGreaterThanOrEqual(0);
    const script = runDgl.mock.calls[0][0] as string;
    expect(script).toContain(`seed = ${result.images[0].seed}`);
  });

  it("adds a tileset atlas for tile recipes", async () => {
    const { useCase, runDgl } = setup(1);

    const result = await useCase.execute(
      "session-tile",
      params({ assetType: "tile", prompt: "stone floor" }),
      () => undefined,
      new AbortController().signal,
    );

    expect(runDgl).toHaveBeenCalledOnce();
    expect(result.images).toHaveLength(2);
    expect(result.images[0].width).toBe(32);
    expect(result.images[1].width).toBe(96);
  });

  it("propagates DGL failures", async () => {
    const { useCase, runDgl } = setup();
    runDgl.mockRejectedValue(new Error("out of memory"));

    await expect(
      useCase.execute(
        "session-4",
        params(),
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow("out of memory");
  });
});
