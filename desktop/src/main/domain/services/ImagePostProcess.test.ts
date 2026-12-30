import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { postProcessPng } from "./ImagePostProcess";

function framePng(size = 64): Buffer {
  const png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = (y * size + x) * 4;
      const inside = x >= 16 && x < 48 && y >= 16 && y < 48;
      png.data[at] = inside ? 70 : 255;
      png.data[at + 1] = inside ? 190 : 0;
      png.data[at + 2] = inside ? 90 : 255;
      png.data[at + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

describe("postProcessPng", () => {
  it("pixelizes to the target size with transparent background", () => {
    const out = PNG.sync.read(postProcessPng(framePng(), 16));
    expect(out.width).toBe(16);
    expect(out.height).toBe(16);
    let transparent = 0;
    const colors = new Set<number>();
    for (let i = 0; i < out.data.length; i += 4) {
      if (out.data[i + 3] === 0) transparent += 1;
      else {
        colors.add(
          (out.data[i] << 16) |
            (out.data[i + 1] << 8) |
            out.data[i + 2],
        );
      }
    }
    expect(transparent).toBeGreaterThan(0);
    expect(colors.size).toBeLessThanOrEqual(16);
  });
});
