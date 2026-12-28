import { describe, expect, it } from "vitest";
import {
  addOutline,
  applyPalette,
  applyPaletteOrdered,
  bounds,
  composeSheet,
  composeTileset,
  countColors,
  createImage,
  downscaleArea,
  downscaleMajority,
  downscaleNearest,
  extractPalette,
  getPixel,
  makeSeamless,
  measureFrame,
  postProcess,
  postProcessAll,
  removeBackground,
  removeChroma,
  removeIsolatedPixels,
  seamScore,
  setPixel,
  tilesetMetadata,
  transparency,
  upscaleNearest,
  validateFrames,
} from "./postprocess";
import { PIXEL_ART_RECIPE } from "./recipes";

function image(
  width: number,
  height: number,
  painter: (x: number, y: number) => readonly number[],
) {
  const out = createImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      setPixel(out, x, y, painter(x, y));
    }
  }
  return out;
}

const RED = [255, 0, 0, 255] as const;
const GREEN = [0, 255, 0, 255] as const;
const BLUE = [0, 0, 255, 255] as const;
const CLEAR = [0, 0, 0, 0] as const;

describe("downscale", () => {
  it("averages a solid block with area sampling", () => {
    const source = image(4, 4, () => RED);
    const out = downscaleArea(source, 2, 2);
    expect(out.width).toBe(2);
    expect(getPixel(out, 1, 1)).toEqual([255, 0, 0, 255]);
  });

  it("does not darken edges from transparent pixels", () => {
    const source = image(2, 1, (x) => (x === 0 ? RED : CLEAR));
    const out = downscaleArea(source, 1, 1);
    expect(getPixel(out, 0, 0)).toEqual([255, 0, 0, 128]);
  });

  it("keeps the first pixel with nearest sampling", () => {
    const source = image(2, 2, (x, y) =>
      x === 0 && y === 0 ? RED : BLUE,
    );
    expect(getPixel(downscaleNearest(source, 1, 1), 0, 0)).toEqual([
      255, 0, 0, 255,
    ]);
  });

  it("picks the most frequent color with majority sampling", () => {
    const source = image(2, 2, (x, y) =>
      x === 1 && y === 1 ? BLUE : RED,
    );
    expect(getPixel(downscaleMajority(source, 1, 1), 0, 0)).toEqual([
      255, 0, 0, 255,
    ]);
  });
});

describe("palette", () => {
  it("extracts distinct colors and applies the nearest one", () => {
    const source = image(3, 1, (x) => [RED, GREEN, BLUE][x]);
    const palette = extractPalette(source, 3);
    expect(palette).toHaveLength(3);

    const near = image(2, 1, (x) =>
      x === 0 ? [250, 4, 4, 255] : [4, 250, 4, 255],
    );
    const mapped = applyPalette(near, palette);
    expect(getPixel(mapped, 0, 0).slice(0, 3)).toEqual([255, 0, 0]);
    expect(getPixel(mapped, 1, 0).slice(0, 3)).toEqual([0, 255, 0]);
    expect(countColors(mapped)).toBe(2);
  });

  it("keeps transparency untouched", () => {
    const source = image(1, 1, () => CLEAR);
    expect(getPixel(applyPalette(source, [[1, 2, 3]]), 0, 0)).toEqual([
      0, 0, 0, 0,
    ]);
  });
});

describe("background and outline", () => {
  it("removes the background flood but keeps enclosed regions", () => {
    const source = image(5, 5, (x, y) => {
      if (x === 0 || y === 0 || x === 4 || y === 4) return RED;
      if (x === 2 && y === 2) return RED;
      return BLUE;
    });
    const out = removeBackground(source, { key: [255, 0, 0] });
    expect(getPixel(out, 0, 0)[3]).toBe(0);
    expect(getPixel(out, 1, 1)[3]).toBe(255);
    expect(getPixel(out, 2, 2)[3]).toBe(255);
    expect(transparency(out)).toBeCloseTo(16 / 25);
  });

  it("removes chroma-keyed pixels globally", () => {
    const source = image(3, 1, (x) =>
      x === 1 ? RED : [255, 20, 255, 255],
    );
    const out = removeChroma(source, [255, 0, 255], 90);
    expect(getPixel(out, 0, 0)[3]).toBe(0);
    expect(getPixel(out, 2, 0)[3]).toBe(0);
    expect(getPixel(out, 1, 0)).toEqual([255, 0, 0, 255]);
  });

  it("removes a soft background from every border seed", () => {
    const source = image(6, 6, (x, y) => {
      if (x >= 2 && x <= 3 && y >= 2 && y <= 3) return RED;
      const shade = 200 + ((x + y) % 4) * 3;
      return [shade, shade, shade, 255];
    });
    const out = removeBackground(source);
    expect(getPixel(out, 0, 0)[3]).toBe(0);
    expect(getPixel(out, 5, 5)[3]).toBe(0);
    expect(getPixel(out, 2, 2)[3]).toBe(255);
  });

  it("wraps opaque pixels with an outline", () => {
    const source = image(3, 3, (x, y) =>
      x === 1 && y === 1 ? RED : CLEAR,
    );
    const out = addOutline(source);
    expect(getPixel(out, 0, 1)).toEqual([0, 0, 0, 255]);
    expect(getPixel(out, 1, 0)).toEqual([0, 0, 0, 255]);
    expect(getPixel(out, 0, 0)[3]).toBe(0);
  });
});

describe("metrics", () => {
  it("measures bounds and transparency", () => {
    const source = image(4, 4, (x, y) =>
      x >= 1 && x <= 2 && y >= 1 && y <= 2 ? RED : CLEAR,
    );
    expect(bounds(source)).toEqual({ x: 1, y: 1, width: 2, height: 2 });
    expect(transparency(source)).toBeCloseTo(12 / 16);
    expect(measureFrame(source)).toMatchObject({
      paletteSize: 1,
      orphanPixels: 0,
    });
  });

  it("scores matching opposite edges as seamless", () => {
    const seamless = image(4, 4, (x) => (x < 2 ? RED : GREEN));
    const shifted = image(4, 4, (x, y) =>
      x === 0 || y === 0 ? BLUE : RED,
    );
    expect(seamScore(seamless)).toBeGreaterThan(0);
    const mirrored = image(4, 4, (x) => (x % 2 === 0 ? RED : GREEN));
    expect(seamScore(mirrored)).toBeLessThan(
      seamScore(shifted) + Number.EPSILON,
    );
  });

  it("flags palette, transparency and seam warnings", () => {
    const frame = image(4, 4, (x, y) => [RED, GREEN, BLUE][(x + y) % 3]);
    const validation = validateFrames([frame], {
      ...PIXEL_ART_RECIPE,
      postprocess: {
        ...PIXEL_ART_RECIPE.postprocess,
        palette: { size: 2, mode: "adaptive" },
      },
    });
    expect(validation.paletteSize).toBe(3);
    expect(validation.warnings).toContain("palette");
    expect(validation.warnings).toContain("transparency");
    expect(validation.bboxStability).toBe(1);
  });

  it("warns when the character bounding box jumps", () => {
    const small = image(8, 8, (x, y) =>
      x === 3 && y === 3 ? RED : CLEAR,
    );
    const large = image(8, 8, (x, y) =>
      x >= 1 && x <= 6 && y >= 1 && y <= 6 ? RED : CLEAR,
    );
    const validation = validateFrames([small, large], PIXEL_ART_RECIPE);
    expect(validation.bboxStability).toBeLessThan(0.8);
    expect(validation.warnings).toContain("bbox");
  });

  it("keeps bounding boxes stable across frames", () => {    const first = image(4, 4, (x, y) => (x === 1 && y === 1 ? RED : CLEAR));
    const second = image(4, 4, (x, y) =>
      x === 2 && y === 2 ? RED : CLEAR,
    );
    const validation = validateFrames(
      [first, second],
      PIXEL_ART_RECIPE,
    );
    expect(validation.bboxStability).toBe(1);
    expect(validation.frames[0].frameCount).toBe(2);
  });
});

describe("scene and tile helpers", () => {
  it("upscales with nearest neighbor", () => {
    const source = image(2, 1, (x) => (x === 0 ? RED : GREEN));
    const out = upscaleNearest(source, 2);
    expect(out.width).toBe(4);
    expect(getPixel(out, 1, 0)).toEqual([255, 0, 0, 255]);
    expect(getPixel(out, 2, 0)).toEqual([0, 255, 0, 255]);
  });

  it("blends opposing edges into a seamless tile", () => {
    const source = image(8, 8, (x) => (x < 4 ? RED : GREEN));
    expect(seamScore(source)).toBeGreaterThan(0);

    const out = makeSeamless(source, 1);
    expect(getPixel(out, 0, 3)).toEqual(getPixel(out, 7, 3));
    expect(seamScore(out)).toBeLessThan(seamScore(source));
  });

  it("composes a 3x3 tileset with spacing and margin", () => {
    const tile = image(4, 4, () => RED);
    const sheet = composeTileset(tile, { spacing: 2, margin: 3 });
    expect(sheet.width).toBe(3 + 3 * 4 + 2 * 2 + 3);
    expect(sheet.height).toBe(sheet.width);
    expect(getPixel(sheet, 3, 3)).toEqual([255, 0, 0, 255]);
    expect(getPixel(sheet, 0, 0)[3]).toBe(0);
    expect(tilesetMetadata(tile, 2, 3)).toMatchObject({
      tileSize: 4,
      spacing: 2,
      margin: 3,
      columns: 3,
      rows: 3,
    });
  });

  it("exports a scene with a 2x upscale", () => {
    const source = image(512, 512, (x, y) =>
      (x >> 4) % 2 === (y >> 4) % 2 ? RED : GREEN,
    );
    const out = postProcess(source, {
      ...PIXEL_ART_RECIPE,
      generation: { ...PIXEL_ART_RECIPE.generation, upscale: "2x" },
      postprocess: {
        ...PIXEL_ART_RECIPE.postprocess,
        grid: { width: 192, height: 128 },
        palette: { size: 32, mode: "adaptive" },
        background: "keep",
        outline: false,
        dither: "ordered",
      },
    });
    expect(out.width).toBe(384);
    expect(out.height).toBe(256);
    expect(countColors(out)).toBeLessThanOrEqual(32);
  });

  it("exports a seamless tile", () => {
    const source = image(256, 256, (x) => (x < 128 ? RED : GREEN));
    const out = postProcess(source, {
      ...PIXEL_ART_RECIPE,
      postprocess: {
        ...PIXEL_ART_RECIPE.postprocess,
        grid: { width: 32, height: 32 },
        downscale: "majority",
        background: "seamless",
        outline: false,
        dither: "none",
      },
    });
    expect(out.width).toBe(32);
    expect(out.height).toBe(32);
    expect(seamScore(out)).toBeLessThan(5);
    expect(countColors(out)).toBeLessThanOrEqual(16);
  });
});

describe("compose", () => {  it("lays frames side by side or in a grid", () => {
    const a = image(2, 2, () => RED);
    const b = image(2, 2, () => GREEN);
    const c = image(2, 2, () => BLUE);

    const horizontal = composeSheet([a, b, c], "horizontal");
    expect(horizontal.width).toBe(6);
    expect(horizontal.height).toBe(2);
    expect(getPixel(horizontal, 5, 0)).toEqual([0, 0, 255, 255]);

    const grid = composeSheet([a, b, c], "grid");
    expect(grid.width).toBe(4);
    expect(grid.height).toBe(4);
    expect(getPixel(grid, 0, 2)).toEqual([0, 0, 255, 255]);
  });
});

describe("removeIsolatedPixels", () => {
  it("clears lone pixels and keeps clusters", () => {
    const source = image(5, 5, (x, y) =>
      x === 0 && y === 0
        ? RED
        : x >= 2 && x <= 3 && y >= 2 && y <= 3
          ? BLUE
          : CLEAR,
    );
    const out = removeIsolatedPixels(source);
    expect(getPixel(out, 0, 0)[3]).toBe(0);
    expect(getPixel(out, 2, 2)[3]).toBe(255);
  });
});

describe("postProcess", () => {
  it("downscales to the recipe grid", () => {
    const source = image(256, 256, (x, y) =>
      (x >> 4) % 2 === (y >> 4) % 2 ? RED : GREEN,
    );
    const out = postProcess(source, PIXEL_ART_RECIPE);
    expect(out.width).toBe(64);
    expect(out.height).toBe(64);
    expect(countColors(out)).toBeLessThanOrEqual(16);
  });

  it("shares one palette across every frame", () => {
    const red = image(8, 8, (x) => [x * 16, 0, 0, 255] as const);
    const blue = image(8, 8, (x) => [0, 0, x * 16, 255] as const);
    const recipe = {
      ...PIXEL_ART_RECIPE,
      postprocess: {
        ...PIXEL_ART_RECIPE.postprocess,
        outline: false,
        palette: { size: 4, mode: "shared" as const },
        grid: { width: 8, height: 8 },
      },
    };

    const frames = postProcessAll([red, blue], recipe);
    const colors = new Set<number>();
    for (const frame of frames) {
      for (let i = 0; i < frame.data.length; i += 4) {
        if (frame.data[i + 3] === 0) continue;
        colors.add(
          (frame.data[i] << 16) |
            (frame.data[i + 1] << 8) |
            frame.data[i + 2],
        );
      }
    }
    expect(colors.size).toBeLessThanOrEqual(4);
  });

  it("dithers when mapping to a small palette", () => {
    const source = image(8, 8, () => [128, 128, 128, 255] as const);
    const out = applyPaletteOrdered(source, [
      [0, 0, 0],
      [255, 255, 255],
    ]);
    const colors = new Set<number>();
    for (let i = 0; i < out.data.length; i += 4) {
      colors.add(
        (out.data[i] << 16) | (out.data[i + 1] << 8) | out.data[i + 2],
      );
    }
    expect(colors.size).toBe(2);
  });
});
