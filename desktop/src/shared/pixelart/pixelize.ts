import {
  applyPalette,
  createImage,
  extractPaletteMany,
  getPixel,
  removeBackground,
  removeIsolatedPixels,
  setPixel,
  type Rgb,
  type RgbaImage,
} from "./postprocess";

export type PixelizeOptions = {
  targetSize: number;
  paletteSize?: number;
  backgroundKey?: Rgb | null;
  backgroundTolerance?: number;
  cleanupIsolated?: boolean;
};

export function hardenAlpha(image: RgbaImage, threshold = 128): RgbaImage {
  const out = createImage(image.width, image.height);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const [r, g, b, a] = getPixel(image, x, y);
      if (a < threshold) setPixel(out, x, y, [0, 0, 0, 0]);
      else setPixel(out, x, y, [r, g, b, 255]);
    }
  }
  return out;
}

export function downscaleDominant(
  image: RgbaImage,
  width: number,
  height: number,
): RgbaImage {
  const out = createImage(width, height);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  for (let y = 0; y < height; y += 1) {
    const startY = Math.floor(y * scaleY);
    const endY = Math.max(startY + 1, Math.floor((y + 1) * scaleY));
    for (let x = 0; x < width; x += 1) {
      const startX = Math.floor(x * scaleX);
      const endX = Math.max(startX + 1, Math.floor((x + 1) * scaleX));
      const counts = new Map<number, { count: number; color: number[] }>();
      let total = 0;
      let opaque = 0;
      for (let sy = startY; sy < Math.min(endY, image.height); sy += 1) {
        for (let sx = startX; sx < Math.min(endX, image.width); sx += 1) {
          total += 1;
          const pixel = getPixel(image, sx, sy);
          if (pixel[3] === 0) continue;
          opaque += 1;
          const key = (pixel[0] << 16) | (pixel[1] << 8) | pixel[2];
          const current = counts.get(key);
          if (current) current.count += 1;
          else counts.set(key, { count: 1, color: pixel });
        }
      }
      if (opaque === 0 || opaque * 2 < total) {
        setPixel(out, x, y, [0, 0, 0, 0]);
        continue;
      }
      let winner: number[] = [0, 0, 0, 255];
      let best = 0;
      for (const entry of counts.values()) {
        if (entry.count > best) {
          best = entry.count;
          winner = entry.color;
        }
      }
      setPixel(out, x, y, [winner[0], winner[1], winner[2], 255]);
    }
  }
  return out;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function borderBackgroundColor(image: RgbaImage): Rgb | null {
  const reds: number[] = [];
  const greens: number[] = [];
  const blues: number[] = [];
  const sample = (x: number, y: number) => {
    const [r, g, b, a] = getPixel(image, x, y);
    if (a === 0) return;
    reds.push(r);
    greens.push(g);
    blues.push(b);
  };
  for (let x = 0; x < image.width; x += 1) {
    sample(x, 0);
    sample(x, image.height - 1);
  }
  for (let y = 1; y < image.height - 1; y += 1) {
    sample(0, y);
    sample(image.width - 1, y);
  }
  if (reds.length === 0) return null;
  return [median(reds), median(greens), median(blues)];
}

export function removeFlatBackground(
  image: RgbaImage,
  key: Rgb,
  tolerance = 80,
): RgbaImage {
  let out = image;
  const borderKey = borderBackgroundColor(image);
  if (borderKey) {
    out = removeBackground(out, {
      key: borderKey,
      tolerance: Math.max(30, tolerance - 10),
    });
  }
  out = removeBackground(out, {
    key,
    tolerance: Math.min(tolerance, 60),
  });
  return out;
}

export function pixelizeImage(
  image: RgbaImage,
  options: PixelizeOptions,
): RgbaImage {
  const target = Math.max(1, Math.trunc(options.targetSize));
  const paletteSize = Math.max(1, options.paletteSize ?? 16);
  let current = image;
  if (options.backgroundKey) {
    current = removeFlatBackground(
      current,
      options.backgroundKey,
      options.backgroundTolerance ?? 80,
    );
  }
  current = hardenAlpha(downscaleDominant(current, target, target));
  const palette = extractPaletteMany([current], paletteSize);
  if (palette.length > 0) current = applyPalette(current, palette);
  if (options.cleanupIsolated ?? true) {
    current = removeIsolatedPixels(current);
  }
  return current;
}
