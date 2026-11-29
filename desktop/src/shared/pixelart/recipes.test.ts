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
    expect(RECIPES.character.generation.motion).toBe("animatediff");
    expect(RECIPES.character.generation.control).toBe("openpose");
    expect(RECIPES.character.generation.reference).toBe("ip-adapter");
    expect(RECIPES.creature.generation.control).toBe("none");
    expect(RECIPES.effect.generation.motion).toBe("animatediff");
    expect(RECIPES.effect.generation.reference).toBe("none");
    expect(RECIPES.scene.generation.motion).toBe("none");
    expect(RECIPES.scene.generation.upscale).toBe("2x");
    expect(RECIPES.tile.generation.tiling).toBe("seamless");
    expect(RECIPES.ui.postprocess.palette).toEqual({
      size: 8,
      mode: "fixed",
    });
  });

  it("classifies animation and DGL usage", () => {
    expect(isAnimated(RECIPES.character)).toBe(true);
    expect(isAnimated(RECIPES.item)).toBe(false);
    expect(usesDgl(RECIPES.character)).toBe(true);
    expect(usesDgl(RECIPES.tile)).toBe(true);
    expect(usesDgl(RECIPES.scene)).toBe(false);
    expect(usesDgl(RECIPES.item)).toBe(false);
  });

  it("validates asset types", () => {
    expect(isAssetType("character")).toBe(true);
    expect(isAssetType("background")).toBe(false);
    expect(isAssetType(3)).toBe(false);
  });
});
