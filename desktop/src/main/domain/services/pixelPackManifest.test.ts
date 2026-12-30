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
    const lora = PIXEL_PACK_ITEMS.find((item) => item.id === "xlLora");
    const sdxl = PIXEL_PACK_ITEMS.find((item) => item.id === "sdxl");
    expect(paths.sdxl.endsWith(sdxl!.fileName)).toBe(true);
    expect(paths.xlLora.endsWith(lora!.fileName)).toBe(true);
    expect(Object.keys(paths).sort()).toEqual(["sdxl", "xlLora"]);
  });
});
