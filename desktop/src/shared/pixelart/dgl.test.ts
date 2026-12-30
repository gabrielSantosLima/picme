import { describe, expect, it } from "vitest";
import {
  buildSdxlStillScript,
  PIXEL_LORA_WEIGHT,
  type SdxlStillRequest,
} from "./dgl";

const models = {
  weights: "C:\\models\\pixelartdiffusionxl_spriteShaper.safetensors",
  lora: "C:\\models\\pixel-art-xl.safetensors",
};

function request(
  overrides: Partial<SdxlStillRequest> = {},
): SdxlStillRequest {
  return {
    prompt: "a knight, pixel art, pixel",
    negativePrompt: "blurry",
    seed: 42,
    width: 1024,
    height: 1024,
    steps: 20,
    cfgScale: 7,
    sampler: "euler_a",
    models,
    outputDir: "C:\\out\\job-1",
    ...overrides,
  };
}

describe("buildSdxlStillScript", () => {
  it("emits the SDXL still program with the XL LoRA", () => {
    const source = buildSdxlStillScript(request());
    expect(source).toContain("load_lora(lora)");
    expect(source).toContain(
      `apply_lora(original_unet, lora_adapter, weight = ${PIXEL_LORA_WEIGHT})`,
    );
    expect(source).toContain("conv_scale = 0.03125");
    expect(source).toContain("image::save(out_00");
    expect(source).toContain("width = 1024");
    expect(source).not.toContain("animatediff");
    expect(source).not.toContain("ip_adapter");
    expect(source).not.toContain("controlnet");
    expect(source).not.toContain("out_01");
  });

  it("uses forward slashes and escapes prompt strings", () => {
    const source = buildSdxlStillScript(
      request({
        prompt: 'a "quoted" knight\\path\nsecond line',
        outputDir: "C:\\out\\job-2\\",
      }),
    );
    expect(source).toContain(
      'weights = "C:/models/pixelartdiffusionxl_spriteShaper.safetensors"',
    );
    expect(source).toContain('out_00 = "C:/out/job-2/frame-00.png"');
    expect(source).toContain(
      'prompt = "a \\"quoted\\" knight\\\\path\\nsecond line"',
    );
  });

  it("can omit the LoRA", () => {
    const source = buildSdxlStillScript(
      request({ models: { weights: models.weights } }),
    );
    expect(source).not.toContain("load_lora");
    expect(source).toContain("load_unet(weights");
  });
});
