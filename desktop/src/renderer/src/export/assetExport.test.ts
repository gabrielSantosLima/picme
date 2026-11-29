import JSZip from "jszip";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import type { RgbaImage } from "../../../shared/pixelart/postprocess";
import { buildExport, encodeGif } from "./assetExport";

function frame(color: [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = color[0];
    data[i + 1] = color[1];
    data[i + 2] = color[2];
    data[i + 3] = 255;
  }
  return { width: 4, height: 4, data };
}

const encodePng = async (image: RgbaImage) => {
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(
    image.data.buffer,
    image.data.byteOffset,
    image.data.byteLength,
  );
  return new Uint8Array(PNG.sync.write(png));
};

const frames = [frame([255, 0, 0]), frame([0, 255, 0])];

const options = {
  baseName: "slime",
  assetType: "character" as const,
  frames,
  fps: 8,
  encodePng,
};

describe("assetExport", () => {
  it("encodes an animated GIF", () => {
    const gif = encodeGif(frames, 8);
    expect(Buffer.from(gif.subarray(0, 3)).toString("ascii")).toBe(
      "GIF",
    );
    expect(gif.byteLength).toBeGreaterThan(20);
  });

  it("builds a horizontal sheet", async () => {
    const files = await buildExport("sheet", options);
    expect(files).toHaveLength(1);
    const png = PNG.sync.read(Buffer.from(files[0].data));
    expect(png.width).toBe(8);
    expect(png.height).toBe(4);
  });

  it("zips every frame with metadata", async () => {
    const files = await buildExport("zip", options);
    const zip = await JSZip.loadAsync(files[0].data);
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining([
        "frame-00.png",
        "frame-01.png",
        "sprite.json",
      ]),
    );
    const meta = JSON.parse(
      await zip.file("sprite.json")!.async("string"),
    );
    expect(meta).toMatchObject({ width: 4, frames: 2, fps: 8 });
  });

  it("builds a tileset zip with atlas and metadata", async () => {
    const files = await buildExport("tileset", {
      ...options,
      assetType: "tile",
      frames: [frame([0, 0, 255])],
    });
    const zip = await JSZip.loadAsync(files[0].data);
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining(["tile.png", "tileset.png", "tileset.json"]),
    );
    const meta = JSON.parse(
      await zip.file("tileset.json")!.async("string"),
    );
    expect(meta).toMatchObject({
      tileSize: 4,
      columns: 3,
      rows: 3,
      atlasSize: 12,
    });
  });
});
