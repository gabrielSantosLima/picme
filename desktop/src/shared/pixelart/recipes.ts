export type RecipeDownscale = "area" | "nearest" | "majority";
export type RecipePaletteMode = "shared" | "fixed" | "adaptive";
export type RecipeBackground = "transparent" | "keep" | "seamless";
export type RecipeDither = "none" | "ordered" | "error-diffusion";

export type PixelArtRecipe = {
  generation: {
    width: number;
    height: number;
    steps: number;
    cfg: number;
    sampler: string;
    lora: string;
    upscale: "none" | "2x" | "4x";
  };
  postprocess: {
    grid: { width: number; height: number };
    downscale: RecipeDownscale;
    palette: { size: number; mode: RecipePaletteMode };
    background: RecipeBackground;
    outline: boolean;
    dither: RecipeDither;
  };
};

export const PIXEL_ART_RECIPE: PixelArtRecipe = {
  generation: {
    width: 1024,
    height: 1024,
    steps: 20,
    cfg: 7,
    sampler: "euler_a",
    lora: "pixel-art-xl",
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
};
