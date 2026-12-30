import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerationParams } from "../../../shared/types";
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
  overrides: Partial<GenerationParams> = {},
): GenerationParams {
  return {
    prompt: "a knight",
    negativePrompt: "",
    width: 1024,
    height: 1024,
    steps: 20,
    cfgScale: 7,
    seed: 42,
    sampler: "euler_a",
    ...overrides,
  };
}

function setup(frameCount = 1) {
  const images = new ImageStore(join(dir, "images"));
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
    runDgl,
    images,
    models: {
      weights: "C:/models/sdxl-spriteShaper.safetensors",
      lora: "C:/models/pixel-art-xl.safetensors",
    },
    outputRoot: join(dir, "out"),
  });
  return { useCase, runDgl, images };
}

describe("GeneratePixelArt", () => {
  it("generates a still with the SDXL engine", async () => {
    const { useCase, runDgl, images } = setup(1);

    const result = await useCase.execute(
      "session-1",
      params(),
      () => undefined,
      new AbortController().signal,
    );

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

  it("passes generation options to the DGL program", async () => {
    const { useCase, runDgl } = setup(1);

    await useCase.execute(
      "session-2",
      params({ steps: 12, cfgScale: 5.5, sampler: "euler" }),
      () => undefined,
      new AbortController().signal,
    );

    const script = runDgl.mock.calls[0][0] as string;
    expect(script).toContain("steps = 12");
    expect(script).toContain("cfg_scale = 5.5");
    expect(script).toContain('method = "euler"');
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

  it("post-processes to the requested pixel size and magenta prompt", async () => {
    const { useCase, runDgl } = setup(1);

    const result = await useCase.execute(
      "session-pixel",
      params({ prompt: "slime", pixelSize: 32 }),
      () => undefined,
      new AbortController().signal,
    );

    const script = runDgl.mock.calls[0][0] as string;
    expect(script).toContain("plain solid magenta background");
    expect(result.images[0].width).toBe(32);
    expect(result.images[0].height).toBe(32);
    expect(result.images[0].params.pixelSize).toBe(32);
  });

  it("keeps the raw resolution when pixel post-processing is off", async () => {
    const { useCase, runDgl } = setup(1);
    const result = await useCase.execute(
      "session-raw",
      params({ prompt: "slime" }),
      () => undefined,
      new AbortController().signal,
    );
    const script = runDgl.mock.calls[0][0] as string;
    expect(script).not.toContain("plain solid magenta background");
    expect(result.images[0].width).toBe(512);
    expect(result.images[0].params.pixelSize).toBeUndefined();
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
