import {
  buildSdxlStillScript,
  type DglModelPaths,
} from "./dgl";
import {
  PIXEL_ART_RECIPE,
  type PixelArtRecipe,
} from "./recipes";

export type PixelArtOverrides = {
  steps?: number;
  cfg?: number;
  sampler?: string;
};

export type PixelArtPlanRequest = {
  prompt: string;
  negativePrompt?: string;
  seed: number;
  models: DglModelPaths;
  outputDir: string;
  overrides?: PixelArtOverrides;
  magentaBackground?: boolean;
};

export type PixelArtPlan = {
  recipe: PixelArtRecipe;
  mode: "sdxl";
  script: string;
  prompt: string;
  dglPrompt: string;
  negativePrompt: string;
  seed: number;
  width: number;
  height: number;
};

export const PIXEL_STYLE_TRIGGER = "pixme_srcb";

const STYLE_NEGATIVE =
  "photo, 3d render, blurry, antialiasing, smooth gradient, watermark, text";

function joinUnique(parts: string[]): string {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of parts) {
    for (const token of part.split(",")) {
      const value = token.trim();
      if (!value) continue;
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tokens.push(value);
    }
  }
  return tokens.join(", ");
}

export function planPixelArt(
  request: PixelArtPlanRequest,
): PixelArtPlan {
  const base = PIXEL_ART_RECIPE;
  const overrides = request.overrides ?? {};
  const recipe: PixelArtRecipe = {
    ...base,
    generation: {
      ...base.generation,
      steps: positive(overrides.steps, base.generation.steps, true),
      cfg: positive(overrides.cfg, base.generation.cfg, false),
      sampler: overrides.sampler?.trim() || base.generation.sampler,
    },
  };

  const seed = Number.isFinite(request.seed)
    ? Math.trunc(request.seed)
    : -1;
  const prompt = buildPrompt(request.prompt, {
    magentaBackground: request.magentaBackground,
  });
  const negativePrompt = buildNegativePrompt(
    request.negativePrompt ?? "",
  );
  const dglPrompt = request.models.lora
    ? `${prompt}, ${PIXEL_STYLE_TRIGGER}`
    : prompt;

  const script = buildSdxlStillScript({
    prompt: dglPrompt,
    negativePrompt,
    seed,
    width: recipe.generation.width,
    height: recipe.generation.height,
    steps: recipe.generation.steps,
    cfgScale: recipe.generation.cfg,
    sampler: recipe.generation.sampler,
    models: request.models,
    outputDir: request.outputDir,
  });

  return {
    recipe,
    mode: "sdxl",
    script,
    prompt,
    dglPrompt,
    negativePrompt,
    seed,
    width: recipe.generation.width,
    height: recipe.generation.height,
  };
}

function positive(
  value: number | undefined,
  fallback: number,
  truncate: boolean,
): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return truncate ? Math.trunc(value) : value;
}

export function buildPrompt(
  prompt: string,
  options: { magentaBackground?: boolean } = {},
): string {
  const parts = [prompt.trim()];
  if (!/pixel[\s-]?art/i.test(parts[0])) parts.push("pixel art");
  if (options.magentaBackground) {
    parts.push("plain solid magenta background");
  }
  return joinUnique(parts);
}

export function buildNegativePrompt(negative: string): string {
  return joinUnique([negative.trim(), STYLE_NEGATIVE]);
}
