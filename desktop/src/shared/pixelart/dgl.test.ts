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

const legacyCharacter = {
  ...RECIPES.character,
  engine: "sd15" as const,
  generation: {
    ...RECIPES.character.generation,
    width: 512,
    height: 512,
    cfg: 8,
    sampler: "euler",
    lora: "pixel-art",
    reference: "ip-adapter" as const,
    control: "openpose" as const,
    motion: "animatediff" as const,
    frames: 8,
    fps: 8,
  },
};

const legacyTile = {
  ...RECIPES.tile,
  engine: "sd15" as const,
  generation: {
    ...RECIPES.tile.generation,
    width: 512,
    height: 512,
    motion: "none" as const,
  },
};

const legacyStill = {
  ...RECIPES.item,
  engine: "sd15" as const,
  generation: {
    ...RECIPES.item.generation,
    motion: "none" as const,
    tiling: "none" as const,
    frames: 1,
  },
};

function request(
  overrides: Partial<DglBuildRequest> = {},
): DglBuildRequest {
  return {
    recipe: legacyCharacter,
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
  it("routes every current recipe to the SDXL still engine", () => {
    for (const type of ["character", "item", "scene", "tile", "ui"] as const) {
      expect(resolveDglMode(RECIPES[type], models, inputs)).toBe("sdxl");
    }
  });

  it("keeps the legacy SD1.5 fallbacks", () => {
    expect(resolveDglMode(legacyCharacter, models, inputs)).toBe("full");
    expect(
      resolveDglMode(legacyCharacter, models, { reference: inputs.reference }),
    ).toBe("identity");
    expect(
      resolveDglMode(legacyCharacter, models, { posesDir: inputs.posesDir }),
    ).toBe("controlled");
    expect(resolveDglMode(legacyCharacter, models, {})).toBe("fast");
    expect(
      resolveDglMode(legacyCharacter, { weights: models.weights }, {}),
    ).toBe("none");
    expect(resolveDglMode(legacyTile, { weights: "x" }, {})).toBe("seamless");
    expect(resolveDglMode(legacyStill, models, inputs)).toBe("none");
  });
});

describe("buildDglScript", () => {
  it("emits the SDXL still program with the XL LoRA", () => {
    const { mode, script } = buildDglScript(
      request({ recipe: RECIPES.character }),
    );
    expect(mode).toBe("sdxl");
    const source = script as string;
    expect(source).toContain("load_lora(lora)");
    expect(source).toContain(
      "apply_lora(original_unet, lora_adapter, weight = 0.5)",
    );
    expect(source).toContain('conv_scale = 0.03125');
    expect(source).toContain("image::save(out_00");
    expect(source).toContain("width = 1024");
    expect(source).not.toContain("animatediff");
    expect(source).not.toContain("ip_adapter");
    expect(source).not.toContain("controlnet");
    expect(source).not.toContain("out_01");
  });

  it("uses circular VAE for seamless tiles", () => {
    const { script } = buildDglScript(
      request({ recipe: RECIPES.tile, includeVideo: false }),
    );
    const source = script as string;
    expect(source).toContain("circular_x = true, circular_y = true");
    expect(source).not.toContain("out_01");
  });

  it("uses forward slashes and escapes prompt strings", () => {
    const { script } = buildDglScript(
      request({
        recipe: RECIPES.character,
        prompt: 'a "quoted" knight\\path\nsecond line',
        outputDir: "C:\\out\\job-2\\",
      }),
    );
    const source = script as string;
    expect(source).toContain('weights = "C:/models/sd15.gguf"');
    expect(source).toContain('out_00 = "C:/out/job-2/frame-00.png"');
    expect(source).toContain(
      'prompt = "a \\"quoted\\" knight\\\\path\\nsecond line"',
    );
  });

  it("keeps the legacy SD1.5 full program", () => {
    const { mode, script } = buildDglScript(
      request({ recipe: legacyCharacter, models: { ...models, lora: undefined } }),
    );
    expect(mode).toBe("full");
    const source = script as string;
    expect(source).toContain("animatediff::load(motion");
    expect(source).toContain("ip_adapter::load(ip_adapter");
    expect(source).toContain("controlnet::load(control");
    expect(source).toContain("image::save(out_07");
    expect(source).toContain("video::save(out_video");
  });

  it("omits the motion module for legacy seamless tiles", () => {
    const { mode, script } = buildDglScript(
      request({ recipe: legacyTile, includeVideo: false }),
    );
    expect(mode).toBe("seamless");
    const source = script as string;
    expect(source).toContain("circular_x = true, circular_y = true");
    expect(source).not.toContain("animatediff");
    expect(source).not.toContain("out_01");
  });

  it("can omit the LoRA", () => {
    const { script } = buildDglScript(
      request({
        recipe: RECIPES.character,
        models: { ...models, lora: undefined },
      }),
    );
    const source = script as string;
    expect(source).not.toContain("load_lora");
    expect(source).toContain("load_unet(weights");
  });
});
