import { describe, expect, it } from "vitest";
import { planPixelAsset } from "./plan";

const models = {
  weights: "C:/models/sd15.gguf",
  motion: "C:/models/mm_sd15_v3.safetensors",
  lora: "C:/models/pixel-art.safetensors",
  clipVision: "C:/models/clip_vision_h.safetensors",
  ipAdapter: "C:/models/ip-adapter_sd15.safetensors",
  control: "C:/models/control_openpose.safetensors",
};

const inputs = {
  reference: "C:/input/reference.png",
  posesDir: "C:/input/walk",
};

describe("planPixelAsset", () => {
  it("plans a full character animation", () => {
    const plan = planPixelAsset({
      type: "character",
      prompt: "  a knight walking  ",
      negativePrompt: " blurry ",
      seed: 42.9,
      models,
      inputs,
      outputDir: "C:/out/job",
    });

    expect(plan.mode).toBe("full");
    expect(plan.script).toContain("animatediff::apply");
    expect(plan.prompt).toContain("a knight walking");
    expect(plan.prompt).toContain("pixel art");
    expect(plan.prompt).toContain("plain solid magenta background");
    expect(plan.prompt).toContain("no scenery");
    expect(plan.negativePrompt).toBe(
      "blurry, photo, 3d render, antialiasing, smooth gradient, watermark, text, scenery, landscape, floor, shadow, border, frame",
    );
    expect(plan.negativePrompt).not.toMatch(/(^|, )background(,|$)/);
    expect(plan.dglPrompt.endsWith(", pixel")).toBe(true);
    expect(plan.script).toContain("apply_lora");
    expect(plan.seed).toBe(42);
    expect(plan.frames).toBe(8);
    expect(plan.fps).toBe(8);
  });

  it("plans a still item without a script", () => {
    const plan = planPixelAsset({
      type: "item",
      prompt: "a potion",
      seed: 7,
      models: { weights: models.weights },
      outputDir: "C:/out/job",
    });

    expect(plan.mode).toBe("none");
    expect(plan.script).toBeNull();
    expect(plan.width).toBe(512);
    expect(plan.frames).toBe(1);
  });

  it("applies valid overrides and ignores invalid ones", () => {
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
    expect(plan.height).toBe(512);
    expect(plan.recipe.generation.steps).toBe(20);
    expect(plan.frames).toBe(4);
  });

  it("plans creature identity, effect motion and ui stills", () => {
    const creature = planPixelAsset({
      type: "creature",
      prompt: "a dragon",
      seed: 1,
      models,
      inputs: { reference: inputs.reference },
      outputDir: "C:/out/creature",
    });
    expect(creature.mode).toBe("identity");
    expect(creature.script).toContain("ip_adapter::apply");
    expect(creature.script).not.toContain("controlnet::load");

    const effect = planPixelAsset({
      type: "effect",
      prompt: "an explosion",
      seed: 2,
      models,
      outputDir: "C:/out/effect",
    });
    expect(effect.mode).toBe("fast");
    expect(effect.script).toContain("animatediff::load");

    const ui = planPixelAsset({
      type: "ui",
      prompt: "a potion icon",
      seed: 3,
      models: { weights: models.weights },
      outputDir: "C:/out/ui",
    });
    expect(ui.mode).toBe("none");
    expect(ui.script).toBeNull();
    expect(ui.recipe.postprocess.grid).toEqual({
      width: 16,
      height: 16,
    });
    expect(ui.prompt).toContain("plain solid magenta background");
    expect(ui.prompt).not.toMatch(/, pixel$/);
  });

  it("keeps a negative seed", () => {
    const plan = planPixelAsset({
      type: "scene",
      prompt: "forest",
      seed: -1,
      models: { weights: models.weights },
      outputDir: "C:/out/job",
    });
    expect(plan.seed).toBe(-1);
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

  it("frames items as a single centered object", () => {
    const plan = planPixelAsset({
      type: "item",
      prompt: "a sword",
      seed: 1,
      models: { weights: models.weights },
      outputDir: "C:/out/job",
    });
    expect(plan.prompt).toContain("single object");
    expect(plan.prompt).toContain("full object visible");
    expect(plan.prompt).toContain("centered");
  });
});
