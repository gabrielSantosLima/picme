import type { PixelArtRecipe } from "./recipes";

export type Rgb = readonly [number, number, number];
export type RgbaImage = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type FrameMetrics = {
  frameCount: number;
  paletteSize: number;
  transparency: number;
  bounds: Bounds | null;
  orphanPixels: number;
  seamScore: number | null;
};

export type FrameValidation = {
  frames: FrameMetrics[];
  bboxStability: number;
  paletteSize: number;
  warnings: string[];
};

export const TRANSPARENT_PALETTE: Rgb[] = [
  [24, 20, 37],
  [63, 63, 116],
  [116, 116, 168],
  [228, 228, 228],
  [255, 205, 117],
  [234, 97, 83],
  [89, 193, 101],
  [93, 158, 255],
];

export function createImage(width: number, height: number): RgbaImage {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  };
}

export function cloneImage(image: RgbaImage): RgbaImage {
  return {
    width: image.width,
    height: image.height,
    data: new Uint8ClampedArray(image.data),
  };
}

function offset(image: RgbaImage, x: number, y: number): number {
  return (y * image.width + x) * 4;
}

export function getPixel(image: RgbaImage, x: number, y: number): number[] {
  const at = offset(image, x, y);
  return [
    image.data[at],
    image.data[at + 1],
    image.data[at + 2],
    image.data[at + 3],
  ];
}

export function setPixel(
  image: RgbaImage,
  x: number,
  y: number,
  color: readonly number[],
): void {
  const at = offset(image, x, y);
  image.data[at] = color[0];
  image.data[at + 1] = color[1];
  image.data[at + 2] = color[2];
  image.data[at + 3] = color[3] ?? 255;
}

export function downscaleNearest(
  image: RgbaImage,
  width: number,
  height: number,
): RgbaImage {
  const out = createImage(width, height);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(
      image.height - 1,
      Math.floor((y * image.height) / height),
    );
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(
        image.width - 1,
        Math.floor((x * image.width) / width),
      );
      setPixel(out, x, y, getPixel(image, sourceX, sourceY));
    }
  }
  return out;
}

export function downscaleArea(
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

      let alpha = 0;
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;

      for (let sy = startY; sy < Math.min(endY, image.height); sy += 1) {
        for (let sx = startX; sx < Math.min(endX, image.width); sx += 1) {
          const at = offset(image, sx, sy);
          const a = image.data[at + 3] / 255;
          alpha += a;
          red += image.data[at] * a;
          green += image.data[at + 1] * a;
          blue += image.data[at + 2] * a;
          count += 1;
        }
      }

      if (count === 0 || alpha === 0) {
        setPixel(out, x, y, [0, 0, 0, 0]);
        continue;
      }

      setPixel(out, x, y, [
        Math.round(red / alpha),
        Math.round(green / alpha),
        Math.round(blue / alpha),
        Math.round((alpha / count) * 255),
      ]);
    }
  }

  return out;
}

export function downscaleMajority(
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
      const counts = new Map<number, { count: number; pixel: number[] }>();

      for (let sy = startY; sy < Math.min(endY, image.height); sy += 1) {
        for (let sx = startX; sx < Math.min(endX, image.width); sx += 1) {
          const pixel = getPixel(image, sx, sy);
          const key =
            ((pixel[0] >> 3) << 27) |
            ((pixel[1] >> 3) << 18) |
            ((pixel[2] >> 3) << 9) |
            (pixel[3] >> 7);
          const current = counts.get(key);
          if (current) current.count += 1;
          else counts.set(key, { count: 1, pixel });
        }
      }

      let winner: number[] = [0, 0, 0, 0];
      let best = 0;
      for (const entry of counts.values()) {
        if (entry.count > best) {
          best = entry.count;
          winner = entry.pixel;
        }
      }
      setPixel(out, x, y, winner);
    }
  }

  return out;
}

export function downscale(
  image: RgbaImage,
  width: number,
  height: number,
  mode: "area" | "nearest" | "majority",
): RgbaImage {
  if (mode === "nearest") return downscaleNearest(image, width, height);
  if (mode === "majority") return downscaleMajority(image, width, height);
  return downscaleArea(image, width, height);
}

export function upscaleNearest(
  image: RgbaImage,
  factor: number,
): RgbaImage {
  const scale = Math.max(1, Math.trunc(factor));
  if (scale === 1) return cloneImage(image);

  const out = createImage(image.width * scale, image.height * scale);
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      setPixel(
        out,
        x,
        y,
        getPixel(
          image,
          Math.floor(x / scale),
          Math.floor(y / scale),
        ),
      );
    }
  }
  return out;
}

export function makeSeamless(
  image: RgbaImage,
  radius = 2,
): RgbaImage {
  const out = cloneImage(image);
  const band = Math.max(1, Math.min(radius, Math.floor(image.width / 4)));

  for (let y = 0; y < image.height; y += 1) {
    for (let d = 0; d < band; d += 1) {
      const left = getPixel(out, d, y);
      const right = getPixel(out, image.width - 1 - d, y);
      const mixed = [
        Math.round((left[0] + right[0]) / 2),
        Math.round((left[1] + right[1]) / 2),
        Math.round((left[2] + right[2]) / 2),
        Math.round((left[3] + right[3]) / 2),
      ];
      setPixel(out, d, y, mixed);
      setPixel(out, image.width - 1 - d, y, mixed);
    }
  }

  for (let x = 0; x < image.width; x += 1) {
    for (let d = 0; d < band; d += 1) {
      const top = getPixel(out, x, d);
      const bottom = getPixel(out, x, image.height - 1 - d);
      const mixed = [
        Math.round((top[0] + bottom[0]) / 2),
        Math.round((top[1] + bottom[1]) / 2),
        Math.round((top[2] + bottom[2]) / 2),
        Math.round((top[3] + bottom[3]) / 2),
      ];
      setPixel(out, x, d, mixed);
      setPixel(out, x, image.height - 1 - d, mixed);
    }
  }

  return out;
}

export function composeTileset(
  tile: RgbaImage,
  options: {
    columns?: number;
    rows?: number;
    spacing?: number;
    margin?: number;
  } = {},
): RgbaImage {
  const columns = Math.max(1, options.columns ?? 3);
  const rows = Math.max(1, options.rows ?? 3);
  const spacing = Math.max(0, options.spacing ?? 0);
  const margin = Math.max(0, options.margin ?? 0);
  const width =
    margin * 2 + columns * tile.width + (columns - 1) * spacing;
  const height =
    margin * 2 + rows * tile.height + (rows - 1) * spacing;
  const sheet = createImage(width, height);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offsetX =
        margin + column * (tile.width + spacing);
      const offsetY = margin + row * (tile.height + spacing);
      for (let y = 0; y < tile.height; y += 1) {
        for (let x = 0; x < tile.width; x += 1) {
          setPixel(
            sheet,
            offsetX + x,
            offsetY + y,
            getPixel(tile, x, y),
          );
        }
      }
    }
  }

  return sheet;
}

export function tilesetMetadata(tile: RgbaImage, spacing = 0, margin = 0) {
  return {
    tileSize: tile.width,
    spacing,
    margin,
    columns: 3,
    rows: 3,
  };
}

export function extractPalette(
  image: RgbaImage,
  maxColors: number,
  alphaThreshold = 128,
): Rgb[] {
  return extractPaletteMany([image], maxColors, alphaThreshold);
}

export function extractPaletteMany(
  images: RgbaImage[],
  maxColors: number,
  alphaThreshold = 128,
): Rgb[] {
  const pixels: number[][] = [];
  const total = images.reduce(
    (sum, image) => sum + image.width * image.height,
    0,
  );
  const step = Math.max(1, Math.floor(total / 20000));

  for (const image of images) {
    for (let i = 0; i < image.data.length; i += 4 * step) {
      if (image.data[i + 3] < alphaThreshold) continue;
      pixels.push([
        image.data[i],
        image.data[i + 1],
        image.data[i + 2],
      ]);
    }
  }

  if (pixels.length === 0) return [];

  let buckets: number[][][] = [pixels];
  while (buckets.length < maxColors) {
    let splitIndex = -1;
    let splitRange = 0;
    let splitChannel = 0;

    for (let i = 0; i < buckets.length; i += 1) {
      const bucket = buckets[i];
      if (bucket.length < 2) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        let min = 255;
        let max = 0;
        for (const pixel of bucket) {
          if (pixel[channel] < min) min = pixel[channel];
          if (pixel[channel] > max) max = pixel[channel];
        }
        const range = max - min;
        if (range > splitRange) {
          splitRange = range;
          splitIndex = i;
          splitChannel = channel;
        }
      }
    }

    if (splitIndex < 0 || splitRange === 0) break;

    const bucket = buckets[splitIndex];
    bucket.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const middle = Math.floor(bucket.length / 2);
    buckets = [
      ...buckets.slice(0, splitIndex),
      bucket.slice(0, middle),
      bucket.slice(middle),
      ...buckets.slice(splitIndex + 1),
    ];
  }

  const palette: Rgb[] = [];
  const seen = new Set<number>();
  for (const bucket of buckets) {
    if (bucket.length === 0) continue;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (const pixel of bucket) {
      red += pixel[0];
      green += pixel[1];
      blue += pixel[2];
    }
    const color: Rgb = [
      Math.round(red / bucket.length),
      Math.round(green / bucket.length),
      Math.round(blue / bucket.length),
    ];
    const key = (color[0] << 16) | (color[1] << 8) | color[2];
    if (seen.has(key)) continue;
    seen.add(key);
    palette.push(color);
  }

  return palette;
}

export function nearestColor(pixel: readonly number[], palette: Rgb[]): Rgb {
  let best = palette[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of palette) {
    const dr = pixel[0] - color[0];
    const dg = pixel[1] - color[1];
    const db = pixel[2] - color[2];
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = color;
    }
  }
  return best;
}

export function applyPalette(image: RgbaImage, palette: Rgb[]): RgbaImage {
  const out = cloneImage(image);
  if (palette.length === 0) return out;

  const cache = new Map<number, Rgb>();
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] === 0) continue;
    const key =
      (out.data[i] << 16) | (out.data[i + 1] << 8) | out.data[i + 2];
    let color = cache.get(key);
    if (!color) {
      color = nearestColor(
        [out.data[i], out.data[i + 1], out.data[i + 2]],
        palette,
      );
      cache.set(key, color);
    }
    out.data[i] = color[0];
    out.data[i + 1] = color[1];
    out.data[i + 2] = color[2];
  }
  return out;
}

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

export function applyPaletteOrdered(
  image: RgbaImage,
  palette: Rgb[],
  strength = 24,
): RgbaImage {
  const out = cloneImage(image);
  if (palette.length === 0) return out;

  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const at = offset(out, x, y);
      if (out.data[at + 3] === 0) continue;
      const bias =
        (BAYER_4X4[y % 4][x % 4] / 16 - 0.5) * strength;
      const color = nearestColor(
        [
          clampByte(out.data[at] + bias),
          clampByte(out.data[at + 1] + bias),
          clampByte(out.data[at + 2] + bias),
        ],
        palette,
      );
      out.data[at] = color[0];
      out.data[at + 1] = color[1];
      out.data[at + 2] = color[2];
    }
  }
  return out;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function colorDistance(a: readonly number[], b: readonly number[]): number {
  return Math.max(
    Math.abs(a[0] - b[0]),
    Math.abs(a[1] - b[1]),
    Math.abs(a[2] - b[2]),
  );
}

export function removeChroma(
  image: RgbaImage,
  key: Rgb,
  tolerance = 90,
): RgbaImage {
  const out = cloneImage(image);
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] === 0) continue;
    const distance = Math.max(
      Math.abs(out.data[i] - key[0]),
      Math.abs(out.data[i + 1] - key[1]),
      Math.abs(out.data[i + 2] - key[2]),
    );
    if (distance <= tolerance) out.data[i + 3] = 0;
  }
  return out;
}

export function removeBackground(
  image: RgbaImage,
  options: { key?: Rgb; tolerance?: number } = {},
): RgbaImage {
  const out = cloneImage(image);
  const tolerance = options.tolerance ?? 32;
  const fixedKey = options.key ?? null;
  const visited = new Uint8Array(out.width * out.height);
  const queue: {
    x: number;
    y: number;
    key: Rgb;
  }[] = [];

  const push = (x: number, y: number, key: Rgb) => {
    const index = y * out.width + x;
    if (visited[index]) return;
    visited[index] = 1;
    const pixel = getPixel(out, x, y);
    if (pixel[3] === 0) return;
    if (colorDistance(pixel, key) > tolerance) return;
    out.data[index * 4 + 3] = 0;
    queue.push({ x, y, key });
  };

  for (let x = 0; x < out.width; x += 1) {
    for (const y of [0, out.height - 1]) {
      const pixel = getPixel(out, x, y);
      if (pixel[3] === 0) continue;
      push(
        x,
        y,
        fixedKey ?? [pixel[0], pixel[1], pixel[2]],
      );
    }
  }
  for (let y = 1; y < out.height - 1; y += 1) {
    for (const x of [0, out.width - 1]) {
      const pixel = getPixel(out, x, y);
      if (pixel[3] === 0) continue;
      push(
        x,
        y,
        fixedKey ?? [pixel[0], pixel[1], pixel[2]],
      );
    }
  }

  while (queue.length > 0) {
    const current = queue.pop() as { x: number; y: number; key: Rgb };
    const { x, y, key } = current;
    if (x > 0) push(x - 1, y, key);
    if (x < out.width - 1) push(x + 1, y, key);
    if (y > 0) push(x, y - 1, key);
    if (y < out.height - 1) push(x, y + 1, key);
  }

  return out;
}

export function removeIsolatedPixels(image: RgbaImage): RgbaImage {
  const out = cloneImage(image);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const at = offset(image, x, y);
      if (image.data[at + 3] === 0) continue;
      let neighbours = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= image.width || ny >= image.height) {
            continue;
          }
          if (image.data[offset(image, nx, ny) + 3] > 0) {
            neighbours += 1;
          }
        }
      }
      if (neighbours === 0) {
        out.data[at + 3] = 0;
      }
    }
  }
  return out;
}

export function addOutline(
  image: RgbaImage,
  color: readonly number[] = [0, 0, 0, 255],
  alphaThreshold = 128,
): RgbaImage {
  const out = cloneImage(image);
  const opaque = new Uint8Array(out.width * out.height);
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      if (getPixel(out, x, y)[3] >= alphaThreshold) {
        opaque[y * out.width + x] = 1;
      }
    }
  }

  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      if (opaque[y * out.width + x]) continue;
      const near =
        (x > 0 && opaque[y * out.width + x - 1]) ||
        (x < out.width - 1 && opaque[y * out.width + x + 1]) ||
        (y > 0 && opaque[(y - 1) * out.width + x]) ||
        (y < out.height - 1 && opaque[(y + 1) * out.width + x]);
      if (near) setPixel(out, x, y, color);
    }
  }

  return out;
}

export function bounds(image: RgbaImage): Bounds | null {
  let minX = image.width;
  let minY = image.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (getPixel(image, x, y)[3] === 0) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export function countColors(image: RgbaImage, alphaThreshold = 128): number {
  const colors = new Set<number>();
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] < alphaThreshold) continue;
    colors.add(
      (image.data[i] << 16) |
        (image.data[i + 1] << 8) |
        image.data[i + 2],
    );
  }
  return colors.size;
}

export function transparency(image: RgbaImage): number {
  let transparent = 0;
  const pixels = image.width * image.height;
  for (let i = 3; i < image.data.length; i += 4) {
    if (image.data[i] === 0) transparent += 1;
  }
  return pixels === 0 ? 0 : transparent / pixels;
}

export function seamScore(image: RgbaImage): number {
  let total = 0;
  let samples = 0;

  for (let y = 0; y < image.height; y += 1) {
    const left = getPixel(image, 0, y);
    const right = getPixel(image, image.width - 1, y);
    total +=
      Math.abs(left[0] - right[0]) +
      Math.abs(left[1] - right[1]) +
      Math.abs(left[2] - right[2]);
    samples += 3;
  }
  for (let x = 0; x < image.width; x += 1) {
    const top = getPixel(image, x, 0);
    const bottom = getPixel(image, x, image.height - 1);
    total +=
      Math.abs(top[0] - bottom[0]) +
      Math.abs(top[1] - bottom[1]) +
      Math.abs(top[2] - bottom[2]);
    samples += 3;
  }

  return samples === 0 ? 0 : total / samples;
}

export function composeSheet(
  frames: RgbaImage[],
  layout: "horizontal" | "grid" = "horizontal",
): RgbaImage {
  if (frames.length === 0) return createImage(1, 1);

  const frameWidth = frames[0].width;
  const frameHeight = frames[0].height;
  const columns =
    layout === "horizontal"
      ? frames.length
      : Math.ceil(Math.sqrt(frames.length));
  const rows = Math.ceil(frames.length / columns);
  const sheet = createImage(frameWidth * columns, frameHeight * rows);

  frames.forEach((frame, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        const pixel = getPixel(frame, x, y);
        setPixel(
          sheet,
          column * frameWidth + x,
          row * frameHeight + y,
          pixel,
        );
      }
    }
  });

  return sheet;
}

export function measureFrame(image: RgbaImage): FrameMetrics {
  return {
    frameCount: 1,
    paletteSize: countColors(image),
    transparency: transparency(image),
    bounds: bounds(image),
    orphanPixels: countOrphans(image),
    seamScore: seamScore(image),
  };
}

function countOrphans(image: RgbaImage): number {
  let orphans = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (getPixel(image, x, y)[3] === 0) continue;
      const neighbors =
        (x > 0 ? 1 : 0) +
        (x < image.width - 1 ? 1 : 0) +
        (y > 0 ? 1 : 0) +
        (y < image.height - 1 ? 1 : 0);
      if (neighbors === 0) orphans += 1;
    }
  }
  return orphans;
}

export function validateFrames(
  frames: RgbaImage[],
  recipe: PixelArtRecipe,
): FrameValidation {
  const metrics = frames.map((frame) => ({
    ...measureFrame(frame),
    frameCount: frames.length,
    seamScore:
      recipe.postprocess.background === "seamless"
        ? seamScore(frame)
        : null,
  }));

  const widths = metrics
    .map((metric) => metric.bounds?.width ?? 0)
    .filter((value) => value > 0);
  const heights = metrics
    .map((metric) => metric.bounds?.height ?? 0)
    .filter((value) => value > 0);
  const widthStability =
    widths.length < 2
      ? 1
      : Math.max(
          0,
          1 - variation(widths) / Math.max(1, average(widths)),
        );
  const heightStability =
    heights.length < 2
      ? 1
      : Math.max(
          0,
          1 - variation(heights) / Math.max(1, average(heights)),
        );
  const bboxStability = (widthStability + heightStability) / 2;

  const warnings: string[] = [];
  const maxPalette = Math.max(
    recipe.postprocess.palette.size,
    ...metrics.map((metric) => metric.paletteSize),
  );
  if (maxPalette > recipe.postprocess.palette.size) {
    warnings.push("palette");
  }
  if (
    recipe.postprocess.background === "transparent" &&
    metrics.some((metric) => metric.transparency < 0.05)
  ) {
    warnings.push("transparency");
  }
  if (metrics.some((metric) => metric.orphanPixels > 0)) {
    warnings.push("orphans");
  }
  if (
    (recipe.assetType === "character" ||
      recipe.assetType === "creature") &&
    frames.length > 1 &&
    bboxStability < 0.8
  ) {
    warnings.push("bbox");
  }
  if (
    recipe.assetType === "ui" &&
    metrics.some((metric) => metric.transparency < 0.3)
  ) {
    warnings.push("transparency");
  }
  if (
    recipe.postprocess.background === "seamless" &&
    metrics.some((metric) => (metric.seamScore ?? 0) > 24)
  ) {
    warnings.push("seam");
  }

  return {
    frames: metrics,
    bboxStability: Math.max(0, Math.min(1, bboxStability)),
    paletteSize: maxPalette,
    warnings,
  };
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function variation(values: number[]): number {
  const mean = average(values);
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
      values.length,
  );
}

export function postProcess(
  image: RgbaImage,
  recipe: PixelArtRecipe,
): RgbaImage {
  return postProcessAll([image], recipe)[0];
}

export function postProcessAll(
  images: RgbaImage[],
  recipe: PixelArtRecipe,
): RgbaImage[] {
  const prepared = images.map((image) => prepareImage(image, recipe));
  const palette = resolvePalette(prepared, recipe);
  return prepared.map((image) => finishImage(image, recipe, palette));
}

function prepareImage(
  image: RgbaImage,
  recipe: PixelArtRecipe,
): RgbaImage {
  const { postprocess } = recipe;
  let result = downscale(
    image,
    postprocess.grid.width,
    postprocess.grid.height,
    postprocess.downscale,
  );

  if (postprocess.background === "transparent") {
    result = removeChroma(result, [255, 0, 255], 90);
    result = removeBackground(result);
    result = removeIsolatedPixels(result);
  }

  if (postprocess.background === "seamless") {
    result = makeSeamless(result, 2);
  }

  return result;
}

function resolvePalette(
  images: RgbaImage[],
  recipe: PixelArtRecipe,
): Rgb[] {
  const paletteSize = Math.max(
    1,
    recipe.postprocess.palette.size - (recipe.postprocess.outline ? 1 : 0),
  );
  if (recipe.postprocess.palette.mode === "fixed") {
    return TRANSPARENT_PALETTE.slice(0, paletteSize);
  }
  return extractPaletteMany(images, paletteSize);
}

function finishImage(
  image: RgbaImage,
  recipe: PixelArtRecipe,
  palette: Rgb[],
): RgbaImage {
  let result =
    recipe.postprocess.dither === "ordered"
      ? applyPaletteOrdered(image, palette)
      : applyPalette(image, palette);

  if (recipe.postprocess.outline) {
    result = addOutline(result);
  }

  if (recipe.generation.upscale !== "none") {
    result = upscaleNearest(
      result,
      recipe.generation.upscale === "4x" ? 4 : 2,
    );
  }

  return result;
}
