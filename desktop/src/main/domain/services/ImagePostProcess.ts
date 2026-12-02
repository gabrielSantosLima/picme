import { PNG } from "pngjs";
import {
  composeTileset,
  postProcess,
  postProcessAll,
  validateFrames,
  type RgbaImage,
} from "../../../shared/pixelart/postprocess";
import type { PixelArtRecipe } from "../../../shared/pixelart/recipes";

function decodePng(png: Buffer): RgbaImage {
  const decoded = PNG.sync.read(png);
  return {
    width: decoded.width,
    height: decoded.height,
    data: new Uint8ClampedArray(
      decoded.data.buffer,
      decoded.data.byteOffset,
      decoded.data.byteLength,
    ),
  };
}

function encodePng(image: RgbaImage): Buffer {
  const output = new PNG({
    width: image.width,
    height: image.height,
  });
  output.data = Buffer.from(
    image.data.buffer,
    image.data.byteOffset,
    image.data.byteLength,
  );
  return PNG.sync.write(output);
}

export function postProcessPng(
  png: Buffer,
  recipe: PixelArtRecipe,
): Buffer {
  return encodePng(postProcess(decodePng(png), recipe));
}

export function postProcessPngs(
  pngs: Buffer[],
  recipe: PixelArtRecipe,
): Buffer[] {
  return postProcessAll(pngs.map(decodePng), recipe).map(encodePng);
}

export function composeTilesetPng(png: Buffer): Buffer {
  return encodePng(composeTileset(decodePng(png)));
}

export function validatePngs(
  pngs: Buffer[],
  recipe: PixelArtRecipe,
): string[] {
  return validateFrames(pngs.map(decodePng), recipe).warnings;
}
