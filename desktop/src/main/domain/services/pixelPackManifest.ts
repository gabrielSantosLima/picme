import { join } from "node:path";

export type PixelPackItem = {
  id:
    | "lora"
    | "motion"
    | "clipVision"
    | "ipAdapter"
    | "control"
    | "sdxl"
    | "xlLora";
  fileName: string;
  url: string;
  size: number;
  sha256: string;
};

export const PIXEL_PACK_ITEMS: PixelPackItem[] = [
  {
    id: "sdxl",
    fileName: "pixelartdiffusionxl_spriteShaper.safetensors",
    url: "https://huggingface.co/minhymh/PixelArtDiffusion/resolve/main/pixelArtDiffusionXL_spriteShaper.safetensors",
    size: 6938040682,
    sha256:
      "7adffa28d4003a773c2d4e5f10ae1ba63c33573967864a7f9a4a3be9c9f04a93",
  },
  {
    id: "xlLora",
    fileName: "pixel-art-xl.safetensors",
    url: "https://huggingface.co/nerijs/pixel-art-xl/resolve/main/pixel-art-xl.safetensors",
    size: 170543052,
    sha256:
      "4234637cb80c998f41e348e6a6cb6bc20d8d038b2b0f256b6129b3b5e353eef7",
  },
];

export const PIXEL_PACK_SIZE = PIXEL_PACK_ITEMS.reduce(
  (total, item) => total + item.size,
  0,
);

export function pixelPackDir(modelsDir: string): string {
  return join(modelsDir, "pixel");
}

export function pixelPackPaths(root: string): Record<
  PixelPackItem["id"] | "poses",
  string
> {
  return {
    sdxl: join(root, "pixelartdiffusionxl_spriteShaper.safetensors"),
    xlLora: join(root, "pixel-art-xl.safetensors"),
    lora: join(root, "pixel_f2_sd15.safetensors"),
    motion: join(root, "mm_sd15_v3.safetensors"),
    clipVision: join(root, "clip_vision_h.safetensors"),
    ipAdapter: join(root, "ip-adapter_sd15.safetensors"),
    control: join(root, "control_openpose.safetensors"),
    poses: join(root, "poses", "walk"),
  };
}
