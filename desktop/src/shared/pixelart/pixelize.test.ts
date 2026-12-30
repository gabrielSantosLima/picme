import { describe, expect, it } from "vitest";
import {
  countColors,
  createImage,
  getPixel,
  setPixel,
  transparency,
} from "./postprocess";
import { downscaleDominant, pixelizeImage } from "./pixelize";

function squareWithMagentaBackground(size = 64) {
  const image = createImage(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const inside = x >= 16 && x < 48 && y >= 16 && y < 48;
      setPixel(
        image,
        x,
        y,
        inside ? [60, 180, 90, 255] : [255, 0, 255, 255],
      );
    }
  }
  return image;
}

describe("pixelize", () => {
  it("downscales to the target size with hard transparency and palette", () => {
    const out = pixelizeImage(squareWithMagentaBackground(), {
      targetSize: 16,
      paletteSize: 4,
      backgroundKey: [255, 0, 255],
    });
    expect(out.width).toBe(16);
    expect(out.height).toBe(16);
    expect(transparency(out)).toBeGreaterThan(0.4);
    expect(countColors(out)).toBeLessThanOrEqual(4);
    expect(getPixel(out, 0, 0)[3]).toBe(0);
    expect(getPixel(out, 8, 8)[3]).toBe(255);
  });

  it("picks the dominant exact color in a cell", () => {
    const image = createImage(4, 4);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        setPixel(
          image,
          x,
          y,
          x < 2 && y < 2 ? [10, 20, 30, 255] : [40, 50, 60, 255],
        );
      }
    }
    const out = downscaleDominant(image, 2, 2);
    expect(getPixel(out, 0, 0)).toEqual([10, 20, 30, 255]);
    expect(getPixel(out, 1, 1)).toEqual([40, 50, 60, 255]);
  });

  it("can skip background keying", () => {
    const source = createImage(4, 4);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        setPixel(source, x, y, [255, 0, 255, 255]);
      }
    }
    const out = pixelizeImage(source, {
      targetSize: 2,
      paletteSize: 4,
      backgroundKey: null,
    });
    expect(transparency(out)).toBe(0);
  });
});
