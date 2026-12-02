import {
  createImage,
  setPixel,
  type Rgb,
  type RgbaImage,
} from "./postprocess";

const COLORS: Record<string, Rgb> = {
  nose: [255, 0, 0],
  neck: [255, 136, 0],
  rightArm: [255, 255, 0],
  leftArm: [0, 255, 0],
  rightLeg: [0, 255, 255],
  leftLeg: [0, 0, 255],
  eye: [255, 0, 255],
};

const BLACK: Rgb = [0, 0, 0];

function paint(image: RgbaImage, x: number, y: number, color: Rgb): void {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  setPixel(image, x, y, [color[0], color[1], color[2], 255]);
}

function disc(
  image: RgbaImage,
  cx: number,
  cy: number,
  radius: number,
  color: Rgb,
): void {
  const minX = Math.floor(cx - radius);
  const maxX = Math.ceil(cx + radius);
  const minY = Math.floor(cy - radius);
  const maxY = Math.ceil(cy + radius);
  const limit = radius * radius;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= limit) paint(image, x, y, color);
    }
  }
}

function line(
  image: RgbaImage,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  color: Rgb,
): void {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(length));
  const radius = width / 2;
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    disc(
      image,
      x1 + (x2 - x1) * t,
      y1 + (y2 - y1) * t,
      radius,
      color,
    );
  }
}

export function renderWalkPoses(
  size = 512,
  frames = 8,
): RgbaImage[] {
  const scale = size / 512;
  const poses: RgbaImage[] = [];

  for (let frame = 0; frame < frames; frame += 1) {
    const image = createImage(size, size);
    image.data.fill(0);
    for (let i = 3; i < image.data.length; i += 4) {
      image.data[i] = 255;
    }

    const phase = (frame / frames) * Math.PI * 2;
    const bob = Math.sin(phase * 2) * 8 * scale;
    const hipX = 256 * scale;
    const hipY = 300 * scale + bob;
    const neckX = 256 * scale;
    const neckY = 200 * scale + bob;
    const headY = 160 * scale + bob;

    disc(image, neckX, headY, 26 * scale, COLORS.neck);
    disc(image, neckX, headY, 20 * scale, BLACK);
    disc(image, neckX - 9 * scale, headY - 4 * scale, 4 * scale, COLORS.eye);
    disc(image, neckX + 9 * scale, headY - 4 * scale, 4 * scale, COLORS.eye);

    line(
      image,
      neckX,
      neckY - 10 * scale,
      hipX,
      hipY,
      10 * scale,
      COLORS.neck,
    );

    const swing = Math.sin(phase) * 44 * scale;
    line(
      image,
      neckX,
      neckY,
      190 * scale - swing,
      neckY + 70 * scale,
      9 * scale,
      COLORS.leftArm,
    );
    line(
      image,
      190 * scale - swing,
      neckY + 70 * scale,
      176 * scale - swing * 1.2,
      neckY + 140 * scale,
      9 * scale,
      COLORS.leftArm,
    );
    line(
      image,
      neckX,
      neckY,
      322 * scale + swing,
      neckY + 70 * scale,
      9 * scale,
      COLORS.rightArm,
    );
    line(
      image,
      322 * scale + swing,
      neckY + 70 * scale,
      338 * scale + swing * 1.2,
      neckY + 140 * scale,
      9 * scale,
      COLORS.rightArm,
    );

    const stride = Math.sin(phase) * 26 * scale;
    line(
      image,
      hipX,
      hipY,
      hipX - 34 * scale - stride,
      hipY + 90 * scale,
      10 * scale,
      COLORS.leftLeg,
    );
    line(
      image,
      hipX - 34 * scale - stride,
      hipY + 90 * scale,
      hipX - 44 * scale - stride,
      hipY + 180 * scale,
      10 * scale,
      COLORS.leftLeg,
    );
    line(
      image,
      hipX,
      hipY,
      hipX + 34 * scale + stride,
      hipY + 90 * scale,
      10 * scale,
      COLORS.rightLeg,
    );
    line(
      image,
      hipX + 34 * scale + stride,
      hipY + 90 * scale,
      hipX + 44 * scale + stride,
      hipY + 180 * scale,
      10 * scale,
      COLORS.rightLeg,
    );

    poses.push(image);
  }

  return poses;
}
