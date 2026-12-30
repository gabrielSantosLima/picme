import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  PIXEL_STYLE_TRIGGER,
  planPixelArt,
} from "./plan";

const models = {
  weights: "C:/models/pixelartdiffusionxl_spriteShaper.safetensors",
  lora: "C:/models/pixel-art-xl.safetensors",
};

describe("planPixelArt", () => {
  it("builds the SDXL still program", () => {
    const plan = planPixelArt({
      prompt: "  a knight walking  ",
      negativePrompt: " blurry ",
      seed: 42.9,
      models,
      outputDir: "C:/out/job",
    });

    expect(plan.mode).toBe("sdxl");
    expect(plan.script).toContain("load_lora(lora)");
    expect(plan.script).toContain("conv_scale = 0.03125");
    expect(plan.script).not.toContain("animatediff");
    expect(plan.prompt).toBe("a knight walking, pixel art");
    expect(plan.negativePrompt).toBe(
      "blurry, photo, 3d render, antialiasing, smooth gradient, watermark, text",
    );
    expect(plan.dglPrompt).toContain(PIXEL_STYLE_TRIGGER);
    expect(plan.seed).toBe(42);
    expect(plan.width).toBe(1024);
    expect(plan.height).toBe(1024);
  });

  it("does not duplicate the pixel art term", () => {
    const plan = planPixelArt({
      prompt: "a slime, pixel art",
      seed: 1,
      models,
      outputDir: "C:/out/job",
    });
    expect(plan.prompt).toBe("a slime, pixel art");
  });

  it("applies step, cfg and sampler overrides", () => {
    const plan = planPixelArt({
      prompt: "slime",
      seed: 1,
      models,
      outputDir: "C:/out/job",
      overrides: { steps: 14, cfg: 5, sampler: "euler" },
    });

    expect(plan.recipe.generation.steps).toBe(14);
    expect(plan.recipe.generation.cfg).toBe(5);
    expect(plan.recipe.generation.sampler).toBe("euler");
    expect(plan.script).toContain("steps = 14");
    expect(plan.script).toContain("cfg_scale = 5");
    expect(plan.script).toContain('method = "euler"');
  });

  it("keeps a negative seed", () => {
    const plan = planPixelArt({
      prompt: "forest",
      seed: -1,
      models,
      outputDir: "C:/out/job",
    });
    expect(plan.seed).toBe(-1);
  });

  it("adds the LoRA trigger only to the DGL prompt", () => {
    const withLora = planPixelArt({
      prompt: "an explosion",
      seed: 1,
      models,
      outputDir: "C:/out/job",
    });
    expect(withLora.dglPrompt.endsWith(`, ${PIXEL_STYLE_TRIGGER}`)).toBe(true);
    expect(withLora.prompt).not.toMatch(
      new RegExp(`, ${PIXEL_STYLE_TRIGGER}$`),
    );

    const withoutLora = planPixelArt({
      prompt: "an explosion",
      seed: 1,
      models: { ...models, lora: undefined },
      outputDir: "C:/out/job",
    });
    expect(withoutLora.dglPrompt).not.toMatch(
      new RegExp(`, ${PIXEL_STYLE_TRIGGER}$`),
    );
  });

  it("adds the magenta background clause only when requested", () => {
    expect(buildPrompt("slime", { magentaBackground: true })).toBe(
      "slime, pixel art, plain solid magenta background",
    );
    expect(buildPrompt("slime", { magentaBackground: false })).toBe(
      "slime, pixel art",
    );

    const active = planPixelArt({
      prompt: "slime",
      seed: 1,
      models,
      outputDir: "C:/out/job",
      magentaBackground: true,
    });
    expect(active.prompt).toContain("plain solid magenta background");
    expect(active.dglPrompt).toContain("plain solid magenta background");

    const inactive = planPixelArt({
      prompt: "slime",
      seed: 1,
      models,
      outputDir: "C:/out/job",
    });
    expect(inactive.prompt).not.toContain("magenta");
  });
});
