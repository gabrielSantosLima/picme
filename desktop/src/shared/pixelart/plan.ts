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
  dglPrompt: string;
  negativePrompt: string;
  seed: number;
  width: number;
  height: number;
  frames: number;
  fps: number;
};

export const PIXEL_STYLE_TRIGGER = "pixel";

const STYLE_NEGATIVE =
  "photo, 3d render, blurry, antialiasing, smooth gradient, watermark, text";
const SUBJECT_NEGATIVE =
  "scenery, landscape, floor, shadow, border, frame";
const SEAMLESS_NEGATIVE = "visible seams, border, frame, vignette";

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
      frames:
        base.engine === "sdxl"
          ? 1
          : positive(overrides.frames, base.generation.frames),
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
  const dglPrompt = request.models.lora
    ? `${prompt}, ${PIXEL_STYLE_TRIGGER}`
    : prompt;

  const { mode, script } = buildDglScript({
    recipe,
    prompt: dglPrompt,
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
    dglPrompt,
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
  if (!/pixel[\s-]?art/i.test(parts[0])) parts.push("pixel art");

  if (recipe.assetType === "character") {
    parts.push("game sprite", "full body", "centered");
  }
  if (recipe.assetType === "creature") {
    parts.push("game sprite", "full body", "centered");
  }
  if (recipe.assetType === "item") {
    parts.push("game item", "single object", "centered", "full object visible");
  }
  if (recipe.assetType === "effect") {
    parts.push("game effect sprite", "centered");
  }
  if (recipe.assetType === "ui") {
    parts.push("game ui icon", "centered");
  }

  if (recipe.postprocess.background === "transparent") {
    parts.push("isolated on a plain solid magenta background", "no scenery");
  }
  if (recipe.postprocess.background === "seamless") {
    parts.push("seamless tile", "tileable");
  }

  return joinUnique(parts);
}

export function buildNegativePrompt(
  recipe: PixelArtRecipe,
  negative: string,
): string {
  const parts = [negative.trim(), STYLE_NEGATIVE];
  if (recipe.postprocess.background === "transparent") {
    parts.push(SUBJECT_NEGATIVE);
  }
  if (recipe.postprocess.background === "seamless") {
    parts.push(SEAMLESS_NEGATIVE);
  }
  return joinUnique(parts);
}
