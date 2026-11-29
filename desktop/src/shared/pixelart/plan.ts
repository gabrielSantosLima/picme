import {
  buildDglScript,
  type DglInputPaths,
  type DglMode,
  type DglModelPaths,
} from "./dgl";
import {
  resolveRecipe,
  type AssetType,
  type PixelArtRecipe,
} from "./recipes";

export type PixelAssetOverrides = {
  width?: number;
  height?: number;
  steps?: number;
  frames?: number;
  seed?: number;
};

export type PixelAssetRequest = {
  type: AssetType;
  prompt: string;
  negativePrompt?: string;
  seed: number;
  models: DglModelPaths;
  inputs?: DglInputPaths;
  outputDir: string;
  includeVideo?: boolean;
  overrides?: PixelAssetOverrides;
};

export type PixelAssetPlan = {
  recipe: PixelArtRecipe;
  mode: DglMode;
  script: string | null;
  prompt: string;
  negativePrompt: string;
  seed: number;
  width: number;
  height: number;
  frames: number;
  fps: number;
};

export function planPixelAsset(
  request: PixelAssetRequest,
): PixelAssetPlan {
  const base = resolveRecipe(request.type);
  const overrides = request.overrides ?? {};
  const recipe: PixelArtRecipe = {
    ...base,
    generation: {
      ...base.generation,
      width: positive(overrides.width, base.generation.width),
      height: positive(overrides.height, base.generation.height),
      steps: positive(overrides.steps, base.generation.steps),
      frames: positive(overrides.frames, base.generation.frames),
    },
  };

  const seed = Number.isFinite(request.seed)
    ? Math.trunc(request.seed)
    : -1;
  const prompt = buildPrompt(recipe, request.prompt);
  const negativePrompt = buildNegativePrompt(
    recipe,
    request.negativePrompt ?? "",
  );

  const { mode, script } = buildDglScript({
    recipe,
    prompt,
    negativePrompt,
    seed,
    models: request.models,
    inputs: request.inputs ?? {},
    outputDir: request.outputDir,
    includeVideo: request.includeVideo ?? recipe.generation.frames > 1,
  });

  return {
    recipe,
    mode,
    script,
    prompt,
    negativePrompt,
    seed,
    width: recipe.generation.width,
    height: recipe.generation.height,
    frames: recipe.generation.frames,
    fps: recipe.generation.fps,
  };
}

function positive(value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.trunc(value);
}

export function buildPrompt(
  recipe: PixelArtRecipe,
  prompt: string,
): string {
  const parts = [prompt.trim()];
  if (!/pixel art/i.test(parts[0])) parts.push("pixel art");

  if (recipe.assetType === "character") {
    parts.push("full body", "centered");
  }
  if (recipe.assetType === "creature") {
    parts.push("full body", "centered");
  }

  if (recipe.postprocess.background === "transparent") {
    parts.push("solid magenta background");
  }
  if (recipe.postprocess.background === "seamless") {
    parts.push("seamless tile");
  }

  return parts.filter(Boolean).join(", ");
}

export function buildNegativePrompt(
  recipe: PixelArtRecipe,
  negative: string,
): string {
  const parts = [negative.trim()];
  if (recipe.postprocess.background === "transparent") {
    parts.push("background, scenery, gradient, floor, shadow");
  }
  return parts.filter(Boolean).join(", ");
}
