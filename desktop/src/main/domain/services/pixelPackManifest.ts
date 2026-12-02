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
  {
    id: "lora",
    fileName: "pixel_f2_sd15.safetensors",
    url: "https://huggingface.co/zenafey/pixel_f2/resolve/main/pixel_f2.safetensors",
    size: 151129209,
    sha256:
      "dc9de8c8bae899466df0340a29ff79cf86765a8be77975ee57eb438bbcfea433",
  },
  {
    id: "motion",
    fileName: "mm_sd15_v3.safetensors",
    url: "https://huggingface.co/conrevo/AnimateDiff-A1111/resolve/main/motion_module/mm_sd15_v3.safetensors",
    size: 836618008,
    sha256:
      "a8ca0eadb18c6ad6652bca344a458f31780901a87f765bf95a81ef9c5be55f29",
  },
  {
    id: "clipVision",
    fileName: "clip_vision_h.safetensors",
    url: "https://huggingface.co/h94/IP-Adapter/resolve/main/models/image_encoder/model.safetensors",
    size: 2528373448,
    sha256:
      "6ca9667da1ca9e0b0f75e46bb030f7e011f44f86cbfb8d5a36590fcd7507b030",
  },
  {
    id: "ipAdapter",
    fileName: "ip-adapter_sd15.safetensors",
    url: "https://huggingface.co/h94/IP-Adapter/resolve/main/models/ip-adapter_sd15.safetensors",
    size: 44642768,
    sha256:
      "289b45f16d043d0bf542e45831f971dcdaabe18b656f11e86d9dfba7e9ee3369",
  },
  {
    id: "control",
    fileName: "control_openpose.safetensors",
    url: "https://huggingface.co/comfyanonymous/ControlNet-v1-1_fp16_safetensors/resolve/main/control_v11p_sd15_openpose_fp16.safetensors",
    size: 722601100,
    sha256:
      "4003c1da17b0e4ba444e02140e1c0d83bb24b79e4dcfd613c3a554d38f0f89c7",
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
