import { describe, expect, it } from "vitest";
import { PIXEL_ART_RECIPE } from "./recipes";

describe("pixel art recipe", () => {
  it("defines a single SDXL still recipe", () => {
    expect(PIXEL_ART_RECIPE.generation).toMatchObject({
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      upscale: "none",
    });
  });
});
