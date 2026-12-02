import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  GenerationParams,
  PixelGenerationParams,
} from "../../../shared/types";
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
    width: 1024,
    height: 1024,
    steps: 20,
    cfgScale: 7,
    seed: 42,
    sampler: "euler_a",
    assetType: "character",
    ...overrides,
  };
}

function setup(frameCount = 1) {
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
      sdxl: "C:/models/sdxl-spriteShaper.safetensors",
      xlLora: "C:/models/pixel-art-xl.safetensors",
      clipVision: "C:/models/clip.safetensors",
      ipAdapter: "C:/models/ip.safetensors",
      control: "C:/models/control.safetensors",
      posesDir: join(dir, "missing-poses"),
    },
    outputRoot: join(dir, "out"),
  });
  return { useCase, backend, runDgl, images };
}

describe("GeneratePixelArt", () => {
  it("generates a still with the SDXL engine", async () => {
    const { useCase, backend, runDgl, images } = setup(1);

    const result = await useCase.execute(
      "session-1",
      params(),
      () => undefined,
      new AbortController().signal,
    );

    expect(backend.generate).not.toHaveBeenCalled();
    expect(runDgl).toHaveBeenCalledOnce();
    expect(result.mode).toBe("sdxl");
    expect(result.images).toHaveLength(1);

    const script = runDgl.mock.calls[0][0] as string;
    expect(script).toContain("load_lora");
    expect(script).toContain("conv_scale = 0.03125");
    expect(script).not.toContain("ip_adapter");
    expect(script).not.toContain("controlnet");
    expect(script).toContain("out_00");
    expect(result.images[0].width).toBe(512);
    expect(result.images[0].elapsedMs).toBe(500);

    const stored = await images.resolve(
      "session-1",
      result.images[0].id,
    );
    expect(stored).toBeTruthy();
  });

  it("routes item stills through SDXL too", async () => {
    const { useCase, backend, runDgl } = setup(1);

    const result = await useCase.execute(
      "session-2",
      params({ assetType: "item", prompt: "a potion" }),
      () => undefined,
      new AbortController().signal,
    );

    expect(backend.generate).not.toHaveBeenCalled();
    expect(runDgl).toHaveBeenCalledOnce();
    expect(result.mode).toBe("sdxl");
    expect(result.images).toHaveLength(1);
    expect(result.images[0].width).toBe(512);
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

  it("saves the raw tile without a composite atlas", async () => {
    const { useCase, runDgl } = setup(1);

    const result = await useCase.execute(
      "session-tile",
      params({ assetType: "tile", prompt: "stone floor" }),
      () => undefined,
      new AbortController().signal,
    );

    expect(runDgl).toHaveBeenCalledOnce();
    expect(result.images).toHaveLength(1);
    expect(result.images[0].width).toBe(512);
  });

  it("propagates DGL failures", async () => {
    const { useCase, runDgl } = setup(1);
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
