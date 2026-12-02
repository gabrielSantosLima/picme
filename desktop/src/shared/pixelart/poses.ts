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

export const OPENPOSE_COLORS: Rgb[] = [
  [255, 0, 0],
  [255, 85, 0],
  [255, 170, 0],
  [255, 255, 0],
  [170, 255, 0],
  [85, 255, 0],
  [0, 255, 0],
  [0, 255, 85],
  [0, 255, 170],
  [0, 255, 255],
  [0, 170, 255],
  [0, 85, 255],
  [0, 0, 255],
  [85, 0, 255],
  [170, 0, 255],
  [255, 0, 255],
  [255, 0, 170],
  [255, 0, 85],
];

type Joint = { x: number; y: number };

const OPENPOSE_LIMBS: [number, number][] = [
  [1, 2],
  [1, 5],
  [2, 3],
  [3, 4],
  [5, 6],
  [6, 7],
  [1, 8],
  [8, 9],
  [9, 10],
  [1, 11],
  [11, 12],
  [12, 13],
  [1, 0],
  [0, 14],
  [14, 16],
  [0, 15],
  [15, 17],
];

function extend(base: Joint, angle: number, length: number): Joint {
  return {
    x: base.x + Math.sin(angle) * length,
    y: base.y + Math.cos(angle) * length,
  };
}

export function renderOpenPoseWalk(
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
    const bob = Math.sin(phase * 2) * 4 * scale;
    const neck: Joint = { x: 262 * scale, y: 190 * scale + bob };
    const nose: Joint = { x: 300 * scale, y: 154 * scale + bob };
    const rightShoulder: Joint = { x: 258 * scale, y: 196 * scale + bob };
    const leftShoulder: Joint = { x: 266 * scale, y: 194 * scale + bob };
    const rightHip: Joint = { x: 254 * scale, y: 292 * scale + bob };
    const leftHip: Joint = { x: 262 * scale, y: 290 * scale + bob };

    const arm = (shoulder: Joint, legPhase: number) => {
      const swing = Math.sin(legPhase) * 0.55;
      const bend = 0.3 + Math.max(0, -Math.sin(legPhase)) * 0.3;
      const elbow = extend(shoulder, swing, 55 * scale);
      const wrist = extend(elbow, swing - bend, 55 * scale);
      return [elbow, wrist];
    };
    const [rightElbow, rightWrist] = arm(rightShoulder, phase + Math.PI);
    const [leftElbow, leftWrist] = arm(leftShoulder, phase);

    const leg = (hip: Joint, legPhase: number) => {
      const thigh = Math.sin(legPhase) * 0.7;
      const bend = 0.2 + Math.max(0, -Math.sin(legPhase)) * 0.55;
      const knee = extend(hip, thigh, 70 * scale);
      const ankle = extend(knee, thigh - bend, 70 * scale);
      return [knee, ankle];
    };
    const [rightKnee, rightAnkle] = leg(rightHip, phase);
    const [leftKnee, leftAnkle] = leg(leftHip, phase + Math.PI);

    const joints: Joint[] = [
      nose,
      neck,
      rightShoulder,
      rightElbow,
      rightWrist,
      leftShoulder,
      leftElbow,
      leftWrist,
      rightHip,
      rightKnee,
      rightAnkle,
      leftHip,
      leftKnee,
      leftAnkle,
      { x: nose.x - 6 * scale, y: nose.y - 4 * scale },
      { x: nose.x + 2 * scale, y: nose.y - 4 * scale },
      { x: nose.x - 14 * scale, y: nose.y },
      { x: nose.x - 8 * scale, y: nose.y },
    ];

    OPENPOSE_LIMBS.forEach(([from, to], index) => {
      const color = OPENPOSE_COLORS[index];
      line(
        image,
        joints[from].x,
        joints[from].y,
        joints[to].x,
        joints[to].y,
        6 * scale,
        color,
      );
    });
    joints.forEach((joint, index) => {
      disc(
        image,
        joint.x,
        joint.y,
        4 * scale,
        OPENPOSE_COLORS[index % OPENPOSE_COLORS.length],
      );
    });

    poses.push(image);
  }

  return poses;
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
