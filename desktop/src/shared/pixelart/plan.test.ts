import { describe, expect, it } from "vitest";
import { planPixelAsset } from "./plan";

const models = {
  weights: "C:/models/sd15.gguf",
  lora: "C:/models/pixel-art-xl.safetensors",
  motion: "C:/models/mm_sd15_v3.safetensors",
  clipVision: "C:/models/clip_vision_h.safetensors",
  ipAdapter: "C:/models/ip-adapter_sd15.safetensors",
  control: "C:/models/control_openpose.safetensors",
};

const inputs = {
  reference: "C:/input/reference.png",
  posesDir: "C:/input/walk",
};

describe("planPixelAsset", () => {
  it("plans every type through the SDXL still engine", () => {
    for (const type of ["character", "creature", "item", "effect", "scene", "tile", "ui"] as const) {
      const plan = planPixelAsset({
        type,
        prompt: "a subject",
        seed: 1,
        models,
        inputs,
        outputDir: "C:/out/job",
      });
      expect(plan.mode).toBe("sdxl");
      expect(plan.script).toContain("conv_scale = 0.03125");
      expect(plan.script).not.toContain("animatediff");
      expect(plan.frames).toBe(1);
    }
  });

  it("plans a character still with framing and a transparent prompt", () => {
    const plan = planPixelAsset({
      type: "character",
      prompt: "  a knight walking  ",
      negativePrompt: " blurry ",
      seed: 42.9,
      models,
      inputs,
      outputDir: "C:/out/job",
    });

    expect(plan.mode).toBe("sdxl");
    expect(plan.script).toContain("load_lora(lora)");
    expect(plan.prompt).toContain("a knight walking");
    expect(plan.prompt).toContain("pixel art");
    expect(plan.prompt).toContain("plain solid magenta background");
    expect(plan.prompt).toContain("no scenery");
    expect(plan.negativePrompt).toBe(
      "blurry, photo, 3d render, antialiasing, smooth gradient, watermark, text, scenery, landscape, floor, shadow, border, frame",
    );
    expect(plan.negativePrompt).not.toMatch(/(^|, )background(,|$)/);
    expect(plan.dglPrompt).toContain("pixel");
    expect(plan.seed).toBe(42);
    expect(plan.width).toBe(1024);
    expect(plan.height).toBe(1024);
    expect(plan.frames).toBe(1);
    expect(plan.fps).toBe(0);
  });

  it("keeps the requested size but forces one frame for SDXL", () => {
    const plan = planPixelAsset({
      type: "character",
      prompt: "slime",
      seed: 1,
      models,
      inputs,
      outputDir: "C:/out/job",
      overrides: {
        width: 384,
        height: 0,
        steps: -5,
        frames: 4.8,
      },
    });

    expect(plan.width).toBe(384);
    expect(plan.height).toBe(1024);
    expect(plan.recipe.generation.steps).toBe(20);
    expect(plan.frames).toBe(1);
  });

  it("frames items and UI icons", () => {
    const item = planPixelAsset({
      type: "item",
      prompt: "a sword",
      seed: 1,
      models,
      outputDir: "C:/out/item",
    });
    expect(item.prompt).toContain("single object");
    expect(item.prompt).toContain("full object visible");
    expect(item.prompt).toContain("centered");

    const ui = planPixelAsset({
      type: "ui",
      prompt: "a potion icon",
      seed: 3,
      models,
      outputDir: "C:/out/ui",
    });
    expect(ui.mode).toBe("sdxl");
    expect(ui.recipe.postprocess.grid).toEqual({ width: 16, height: 16 });
    expect(ui.prompt).toContain("plain solid magenta background");
    expect(ui.prompt).not.toMatch(/, pixel$/);
  });

  it("keeps a negative seed", () => {
    const plan = planPixelAsset({
      type: "scene",
      prompt: "forest",
      seed: -1,
      models,
      outputDir: "C:/out/job",
    });
    expect(plan.seed).toBe(-1);
    expect(plan.mode).toBe("sdxl");
  });

  it("adds the lora trigger only to the dgl prompt", () => {
    const withLora = planPixelAsset({
      type: "effect",
      prompt: "an explosion",
      seed: 1,
      models,
      outputDir: "C:/out/job",
    });
    expect(withLora.dglPrompt.endsWith(", pixel")).toBe(true);
    expect(withLora.prompt).not.toMatch(/, pixel$/);

    const withoutLora = planPixelAsset({
      type: "effect",
      prompt: "an explosion",
      seed: 1,
      models: { ...models, lora: undefined },
      outputDir: "C:/out/job",
    });
    expect(withoutLora.dglPrompt).not.toMatch(/, pixel$/);
  });
});
