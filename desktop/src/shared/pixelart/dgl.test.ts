import { describe, expect, it } from "vitest";
import {
  buildDglScript,
  resolveDglMode,
  type DglBuildRequest,
} from "./dgl";
import { RECIPES } from "./recipes";

const models = {
  weights: "C:\\models\\sd15.gguf",
  motion: "C:\\models\\mm_sd15_v3.safetensors",
  lora: "C:\\models\\pixel-art.safetensors",
  clipVision: "C:\\models\\clip_vision_h.safetensors",
  ipAdapter: "C:\\models\\ip-adapter_sd15.safetensors",
  control: "C:\\models\\control_openpose.safetensors",
};

const inputs = {
  reference: "C:\\input\\reference.png",
  posesDir: "C:\\input\\walk",
};

function request(
  overrides: Partial<DglBuildRequest> = {},
): DglBuildRequest {
  return {
    recipe: RECIPES.character,
    prompt: "a knight walking",
    negativePrompt: "blurry",
    seed: 42,
    models,
    inputs,
    outputDir: "C:\\out\\job-1",
    includeVideo: true,
    ...overrides,
  };
}

describe("resolveDglMode", () => {
  it("uses the full combo when every asset is present", () => {
    expect(resolveDglMode(RECIPES.character, models, inputs)).toBe(
      "full",
    );
  });

  it("falls back deterministically", () => {
    expect(
      resolveDglMode(RECIPES.character, models, {
        reference: inputs.reference,
      }),
    ).toBe("identity");
    expect(
      resolveDglMode(RECIPES.character, models, {
        posesDir: inputs.posesDir,
      }),
    ).toBe("controlled");
    expect(resolveDglMode(RECIPES.character, models, {})).toBe("fast");
    expect(
      resolveDglMode(RECIPES.character, { weights: models.weights }, {}),
    ).toBe("none");
  });

  it("routes tiles to seamless and stills to img_gen", () => {
    expect(resolveDglMode(RECIPES.tile, { weights: "x" }, {})).toBe(
      "seamless",
    );
    expect(resolveDglMode(RECIPES.scene, models, inputs)).toBe("none");
    expect(resolveDglMode(RECIPES.item, models, inputs)).toBe("none");
    expect(resolveDglMode(RECIPES.ui, models, inputs)).toBe("none");
  });
});

describe("buildDglScript", () => {
  it("emits the full character program", () => {
    const { mode, script } = buildDglScript(request());
    expect(mode).toBe("full");
    expect(script).toBeTruthy();
    const source = script as string;

    expect(source).toContain("animatediff::load(motion");
    expect(source).toContain("animatediff::apply(base_unet, motion_module)");
    expect(source).toContain(
      "apply_lora(original_unet, lora_adapter, weight = 0.5)",
    );
    expect(source).toContain("ip_adapter::load(ip_adapter");
    expect(source).toContain("controlnet::load(control");
    expect(source).toContain("tensor::concat(hint_frames, axis = 3)");
    expect(source).toContain("image::save(out_00");
    expect(source).toContain("image::save(out_07");
    expect(source).toContain("video::save(out_video");
    expect(source).toContain("width = 512");
    expect(source).toContain("height = 512");
    expect(source).toContain("frames = 8");
  });

  it("uses forward slashes and escapes prompt strings", () => {
    const { script } = buildDglScript(
      request({
        prompt: 'a "quoted" knight\\path\nsecond line',
        outputDir: "C:\\out\\job-2\\",
      }),
    );
    const source = script as string;
    expect(source).toContain("weights = \"C:/models/sd15.gguf\"");
    expect(source).toContain("out_00 = \"C:/out/job-2/frame-00.png\"");
    expect(source).toContain(
      'prompt = "a \\"quoted\\" knight\\\\path\\nsecond line"',
    );
  });

  it("drops IP-Adapter in controlled mode", () => {
    const { mode, script } = buildDglScript(
      request({ inputs: { posesDir: inputs.posesDir } }),
    );
    expect(mode).toBe("controlled");
    const source = script as string;
    expect(source).not.toContain("ip_adapter::load");
    expect(source).not.toContain("clip_vision");
    expect(source).toContain("controlnet::apply");
  });

  it("drops ControlNet in identity mode", () => {
    const { mode, script } = buildDglScript(
      request({ inputs: { reference: inputs.reference } }),
    );
    expect(mode).toBe("identity");
    const source = script as string;
    expect(source).toContain("ip_adapter::apply");
    expect(source).not.toContain("controlnet::load");
    expect(source).not.toContain("to_hint");
  });

  it("keeps only AnimateDiff and LoRA in fast mode", () => {
    const { mode, script } = buildDglScript(request({ inputs: {} }));
    expect(mode).toBe("fast");
    const source = script as string;
    expect(source).toContain("animatediff::apply");
    expect(source).not.toContain("ip_adapter");
    expect(source).not.toContain("controlnet");
    expect(source).toContain("apply_lora");
  });

  it("omits the motion module for seamless tiles", () => {
    const { mode, script } = buildDglScript(
      request({
        recipe: RECIPES.tile,
        includeVideo: false,
      }),
    );
    expect(mode).toBe("seamless");
    const source = script as string;
    expect(source).toContain("circular_x = true, circular_y = true");
    expect(source).not.toContain("animatediff");
    expect(source).not.toContain("video::save");
    expect(source).toContain("image::save(out_00, pixels)");
    expect(source).not.toContain("out_01");
  });

  it("returns no script for img_gen assets", () => {
    const result = buildDglScript(request({ recipe: RECIPES.item }));
    expect(result).toEqual({ mode: "none", script: null });
  });

  it("can omit the LoRA", () => {
    const { script } = buildDglScript(
      request({ models: { ...models, lora: undefined } }),
    );
    expect(script).not.toContain("load_lora");
    expect(script).toContain("load_unet(weights");
  });
});
