import { GIFEncoder, applyPalette, quantize } from "gifenc";
import JSZip from "jszip";
import {
  composeSheet,
  composeTileset,
  tilesetMetadata,
  type RgbaImage,
} from "../../../shared/pixelart/postprocess";
import type { AssetType } from "../../../shared/pixelart/recipes";

export type ExportFormat = "png" | "sheet" | "gif" | "zip" | "tileset";

export type ExportFile = {
  name: string;
  data: Uint8Array;
};

export type ExportOptions = {
  baseName: string;
  assetType: AssetType;
  frames: RgbaImage[];
  fps: number;
  encodePng: (image: RgbaImage) => Promise<Uint8Array>;
};

export async function buildExport(
  format: ExportFormat,
  options: ExportOptions,
): Promise<ExportFile[]> {
  const { baseName, frames, assetType, fps, encodePng } = options;
  if (frames.length === 0) return [];

  if (format === "png") {
    return [{ name: `${baseName}.png`, data: await encodePng(frames[0]) }];
  }

  if (format === "sheet") {
    const sheet = composeSheet(frames, "horizontal");
    return [
      {
        name: `${baseName}-sheet.png`,
        data: await encodePng(sheet),
      },
    ];
  }

  if (format === "gif") {
    return [
      {
        name: `${baseName}.gif`,
        data: encodeGif(frames, fps),
      },
    ];
  }

  if (format === "tileset") {
    const tile = frames[0];
    const atlas = composeTileset(tile);
    const zip = new JSZip();
    zip.file("tile.png", await encodePng(tile));
    zip.file("tileset.png", await encodePng(atlas));
    zip.file(
      "tileset.json",
      JSON.stringify(
        {
          ...tilesetMetadata(tile),
          atlasSize: atlas.width,
        },
        null,
        2,
      ),
    );
    return [
      {
        name: `${baseName}-tileset.zip`,
        data: await zip.generateAsync({ type: "uint8array" }),
      },
    ];
  }

  const zip = new JSZip();
  for (let index = 0; index < frames.length; index += 1) {
    zip.file(
      `frame-${String(index).padStart(2, "0")}.png`,
      await encodePng(frames[index]),
    );
  }
  zip.file(
    "sprite.json",
    JSON.stringify(
      {
        width: frames[0].width,
        height: frames[0].height,
        frames: frames.length,
        fps,
        assetType,
      },
      null,
      2,
    ),
  );
  return [
    {
      name: `${baseName}.zip`,
      data: await zip.generateAsync({ type: "uint8array" }),
    },
  ];
}

export function encodeGif(
  frames: RgbaImage[],
  fps: number,
): Uint8Array {
  const gif = GIFEncoder();
  const delay = Math.max(20, Math.round(1000 / Math.max(1, fps)));

  for (const frame of frames) {
    const rgba = frame.data;
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, frame.width, frame.height, {
      palette,
      delay,
    });
  }
  gif.finish();
  return gif.bytes();
}
