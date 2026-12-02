import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PNG } from "pngjs";
import { renderOpenPoseWalk } from "../../../shared/pixelart/poses";

export async function writeWalkPoseHints(
  dir: string,
  size: number,
  frames: number,
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const poses = renderOpenPoseWalk(size, frames);
  await Promise.all(
    poses.map(async (image, index) => {
      const png = new PNG({ width: image.width, height: image.height });
      png.data = Buffer.from(image.data);
      await writeFile(
        join(dir, `pose-${String(index).padStart(2, "0")}.png`),
        PNG.sync.write(png),
      );
    }),
  );
}
