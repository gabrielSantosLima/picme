export type AssetType =
  | "character"
  | "creature"
  | "item"
  | "effect"
  | "scene"
  | "tile"
  | "ui";

export type RecipeReference = "none" | "image" | "ip-adapter";
export type RecipeControl = "none" | "openpose" | "canny" | "depth";
export type RecipeMotion = "none" | "animatediff";
export type RecipeTiling = "none" | "seamless";
export type RecipeUpscale = "none" | "2x" | "4x";
export type RecipeDownscale = "area" | "nearest" | "majority";
export type RecipePaletteMode = "shared" | "fixed" | "adaptive";
export type RecipeBackground = "transparent" | "keep" | "seamless";
export type RecipeDither = "none" | "ordered" | "error-diffusion";
export type RecipeFormat = "png" | "gif" | "sheet" | "tileset" | "zip";

export type RecipeEngine = "sdxl" | "sd15";

export type PixelArtRecipe = {
  id: AssetType;
  engine: RecipeEngine;
  label: string;
  assetType: AssetType;
  generation: {
    width: number;
    height: number;
    steps: number;
    cfg: number;
    sampler: string;
    lora?: string;
    reference: RecipeReference;
    control: RecipeControl;
    motion: RecipeMotion;
    frames: number;
    fps: number;
    tiling: RecipeTiling;
    upscale: RecipeUpscale;
  };
  postprocess: {
    grid: { width: number; height: number };
    downscale: RecipeDownscale;
    palette: { size: number; mode: RecipePaletteMode };
    background: RecipeBackground;
    outline: boolean;
    dither: RecipeDither;
  };
  export: {
    formats: RecipeFormat[];
    sheetLayout?: "horizontal" | "grid";
    tileSize?: number;
  };
};

export const RECIPES: Record<AssetType, PixelArtRecipe> = {
  character: {
    id: "character",
    label: "Character",
    assetType: "character",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 64, height: 64 },
      downscale: "area",
      palette: { size: 16, mode: "shared" },
      background: "transparent",
      outline: true,
      dither: "none",
    },
    export: {
      formats: ["png"],
      sheetLayout: "horizontal",
    },
  },
  creature: {
    id: "creature",
    label: "Creature",
    assetType: "creature",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 64, height: 64 },
      downscale: "area",
      palette: { size: 16, mode: "shared" },
      background: "transparent",
      outline: true,
      dither: "none",
    },
    export: {
      formats: ["png"],
      sheetLayout: "horizontal",
    },
  },
  item: {
    id: "item",
    label: "Item",
    assetType: "item",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 64, height: 64 },
      downscale: "area",
      palette: { size: 16, mode: "shared" },
      background: "transparent",
      outline: true,
      dither: "none",
    },
    export: { formats: ["png"] },
  },
  effect: {
    id: "effect",
    label: "Effect",
    assetType: "effect",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 64, height: 64 },
      downscale: "area",
      palette: { size: 16, mode: "shared" },
      background: "transparent",
      outline: false,
      dither: "none",
    },
    export: {
      formats: ["png"],
      sheetLayout: "horizontal",
    },
  },
  scene: {
    id: "scene",
    label: "Scene",
    assetType: "scene",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 768,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "2x",
    },
    postprocess: {
      grid: { width: 192, height: 128 },
      downscale: "area",
      palette: { size: 32, mode: "adaptive" },
      background: "keep",
      outline: false,
      dither: "none",
    },
    export: { formats: ["png"] },
  },
  tile: {
    id: "tile",
    label: "Seamless tile",
    assetType: "tile",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "seamless",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 32, height: 32 },
      downscale: "majority",
      palette: { size: 16, mode: "shared" },
      background: "seamless",
      outline: false,
      dither: "none",
    },
    export: { formats: ["png", "tileset"], tileSize: 32 },
  },
  ui: {
    id: "ui",
    label: "UI icon",
    assetType: "ui",
    engine: "sdxl",
    generation: {
      width: 1024,
      height: 1024,
      steps: 20,
      cfg: 7,
      sampler: "euler_a",
      lora: "pixel-art-xl",
      reference: "none",
      control: "none",
      motion: "none",
      frames: 1,
      fps: 0,
      tiling: "none",
      upscale: "none",
    },
    postprocess: {
      grid: { width: 16, height: 16 },
      downscale: "nearest",
      palette: { size: 8, mode: "fixed" },
      background: "transparent",
      outline: false,
      dither: "none",
    },
    export: { formats: ["png"] },
  },
};

export const ASSET_TYPES = Object.keys(RECIPES) as AssetType[];

export function isAssetType(value: unknown): value is AssetType {
  return (
    typeof value === "string" &&
    (ASSET_TYPES as string[]).includes(value)
  );
}

export function resolveRecipe(type: AssetType): PixelArtRecipe {
  return RECIPES[type];
}

export function isAnimated(recipe: PixelArtRecipe): boolean {
  return recipe.generation.frames > 1;
}

export function usesDgl(recipe: PixelArtRecipe): boolean {
  return (
    recipe.engine === "sdxl" ||
    recipe.generation.motion !== "none" ||
    recipe.generation.tiling === "seamless"
  );
}
