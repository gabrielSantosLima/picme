import { describe, expect, it } from "vitest";
import { inferAssetType } from "./heuristic";

describe("inferAssetType", () => {
  it("maps keywords to asset types", () => {
    expect(inferAssetType("a knight walking")).toBe("character");
    expect(inferAssetType("an explosion")).toBe("effect");
    expect(inferAssetType("a misty forest background")).toBe("scene");
    expect(inferAssetType("a health potion")).toBe("item");
    expect(inferAssetType("a dragon")).toBe("creature");
    expect(inferAssetType("a seamless stone floor tile")).toBe("tile");
    expect(inferAssetType("a potion icon")).toBe("ui");
  });

  it("prefers the specific type over a generic word", () => {
    expect(inferAssetType("a tile icon")).toBe("tile");
    expect(inferAssetType("a character icon")).toBe("ui");
    expect(inferAssetType("a slime creature")).toBe("creature");
  });

  it("returns null when nothing matches", () => {
    expect(inferAssetType("something abstract")).toBeNull();
    expect(inferAssetType("")).toBeNull();
  });

  it("matches whole words only", () => {
    expect(inferAssetType("firefly")).toBeNull();
  });
});
