import { PNG } from "pngjs";
import { postProcess, type RgbaImage } from "../../../shared/pixelart/postprocess";
import type { PixelArtRecipe } from "../../../shared/pixelart/recipes";

export function postProcessPng(
  png: Buffer,
  recipe: PixelArtRecipe,
): Buffer {
  const decoded = PNG.sync.read(png);
  const source: RgbaImage = {
    width: decoded.width,
    height: decoded.height,
    data: new Uint8ClampedArray(
      decoded.data.buffer,
      decoded.data.byteOffset,
      decoded.data.byteLength,
    ),
  };

  const processed = postProcess(source, recipe);
  const output = new PNG({
    width: processed.width,
    height: processed.height,
  });
  output.data = Buffer.from(
    processed.data.buffer,
    processed.data.byteOffset,
    processed.data.byteLength,
  );
  return PNG.sync.write(output);
}
