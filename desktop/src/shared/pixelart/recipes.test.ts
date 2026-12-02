import { describe, expect, it } from "vitest";
import {
  ASSET_TYPES,
  RECIPES,
  isAnimated,
  isAssetType,
  resolveRecipe,
  usesDgl,
} from "./recipes";

describe("recipes", () => {
  it("defines the seven asset types", () => {
    expect(ASSET_TYPES).toEqual([
      "character",
      "creature",
      "item",
      "effect",
      "scene",
      "tile",
      "ui",
    ]);
    for (const type of ASSET_TYPES) {
      expect(RECIPES[type].id).toBe(type);
      expect(RECIPES[type].assetType).toBe(type);
      expect(resolveRecipe(type)).toBe(RECIPES[type]);
    }
  });

  it("exposes the per-type pipeline intent", () => {
    for (const type of ASSET_TYPES) {
      expect(RECIPES[type].engine).toBe("sdxl");
      expect(RECIPES[type].generation.motion).toBe("none");
      expect(RECIPES[type].generation.reference).toBe("none");
      expect(RECIPES[type].generation.control).toBe("none");
      expect(RECIPES[type].generation.frames).toBe(1);
    }
    expect(RECIPES.scene.generation.upscale).toBe("2x");
    expect(RECIPES.tile.generation.tiling).toBe("seamless");
    expect(RECIPES.ui.postprocess.palette).toEqual({
      size: 8,
      mode: "fixed",
    });
  });

  it("classifies animation and DGL usage", () => {
    for (const type of ASSET_TYPES) {
      expect(isAnimated(RECIPES[type])).toBe(false);
      expect(usesDgl(RECIPES[type])).toBe(true);
    }
  });

  it("validates asset types", () => {
    expect(isAssetType("character")).toBe(true);
    expect(isAssetType("background")).toBe(false);
    expect(isAssetType(3)).toBe(false);
  });
});
