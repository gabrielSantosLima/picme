import { describe, expect, it } from "vitest";
import {
  PIXEL_PACK_ITEMS,
  PIXEL_PACK_SIZE,
  pixelPackPaths,
} from "./pixelPackManifest";

describe("pixel pack manifest", () => {
  it("pins every asset with a URL, size and checksum", () => {
    expect(PIXEL_PACK_ITEMS.map((item) => item.id)).toEqual([
      "sdxl",
      "xlLora",
      "lora",
      "motion",
      "clipVision",
      "ipAdapter",
      "control",
    ]);
    for (const item of PIXEL_PACK_ITEMS) {
      expect(item.url.startsWith("https://")).toBe(true);
      expect(item.size).toBeGreaterThan(0);
      expect(item.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(item.fileName).toMatch(/\.safetensors$/);
    }
    expect(PIXEL_PACK_SIZE).toBe(
      PIXEL_PACK_ITEMS.reduce((total, item) => total + item.size, 0),
    );
  });

  it("resolves paths inside the pack root", () => {
    const paths = pixelPackPaths("C:/models/pixel");
    expect(paths.sdxl.endsWith("pixelartdiffusionxl_spriteShaper.safetensors")).toBe(
      true,
    );
    expect(paths.xlLora.endsWith("pixel-art-xl.safetensors")).toBe(true);
    expect(paths.lora.endsWith("pixel_f2_sd15.safetensors")).toBe(
      true,
    );
    expect(paths.motion).toContain("pixel");
    expect(paths.motion.endsWith("mm_sd15_v3.safetensors")).toBe(true);
    expect(paths.poses).toContain("poses");
  });
});
