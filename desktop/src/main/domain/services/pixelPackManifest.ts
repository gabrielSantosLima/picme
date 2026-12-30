import { join } from "node:path";

export type PixelPackItem = {
  id: "sdxl" | "xlLora";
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
    fileName: "picme-lora-source-b.safetensors",
    url: "https://github.com/gabrielSantosLima/picme/releases/download/desktop-lora-source-b-v1/picme-lora-source-b.safetensors",
    size: 85425644,
    sha256:
      "ae249fa32c5d5686f9b7a95f48b9e826bc5a8af025347faa52d2c05c15ad7ebf",
  },
];

export const PIXEL_PACK_SIZE = PIXEL_PACK_ITEMS.reduce(
  (total, item) => total + item.size,
  0,
);

export function pixelPackDir(modelsDir: string): string {
  return join(modelsDir, "pixel");
}

export function pixelPackPaths(
  root: string,
): Record<PixelPackItem["id"], string> {
  return {
    sdxl: join(root, "pixelartdiffusionxl_spriteShaper.safetensors"),
    xlLora: join(root, "picme-lora-source-b.safetensors"),
  };
}
