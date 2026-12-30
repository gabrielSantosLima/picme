import { PNG } from "pngjs";
import type { PixelSize } from "../../../shared/types";
import { pixelizeImage } from "../../../shared/pixelart/pixelize";
import type { RgbaImage } from "../../../shared/pixelart/postprocess";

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
  const output = new PNG({ width: image.width, height: image.height });
  output.data = Buffer.from(
    image.data.buffer,
    image.data.byteOffset,
    image.data.byteLength,
  );
  return PNG.sync.write(output);
}

export function postProcessPng(
  png: Buffer,
  targetSize: PixelSize,
): Buffer {
  const image = decodePng(png);
  const pixelized = pixelizeImage(image, {
    targetSize,
    paletteSize: 16,
    backgroundKey: [255, 0, 255],
    backgroundTolerance: 80,
    cleanupIsolated: true,
  });
  return encodePng(pixelized);
}
