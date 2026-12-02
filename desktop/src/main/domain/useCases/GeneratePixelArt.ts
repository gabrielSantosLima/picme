import { randomInt, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PNG } from "pngjs";
import type {
  GeneratedImage,
  GenerationParams,
  PixelGenerationParams,
  PixelResult,
} from "../../../shared/types";
import {
  planPixelAsset,
  type PixelAssetPlan,
} from "../../../shared/pixelart/plan";
import { buildStillScript } from "../../../shared/pixelart/dgl";
import { resolveRecipe } from "../../../shared/pixelart/recipes";
import {
  postProcessPng,
  postProcessPngs,
  composeTilesetPng,
  validatePngs,
} from "../services/ImagePostProcess";
import { writeWalkPoseHints } from "../services/PoseHints";
import type {
  BackendProgress,
  ImageBackend,
} from "../services/ImageBackend";
import type { ImageStore } from "../services/ImageStore";

export type PixelArtModels = {
  weights: string;
  motion: string;
  lora: string;
  sdxl: string;
  xlLora: string;
  clipVision: string;
  ipAdapter: string;
  control: string;
  posesDir: string;
};

export type DglRun = (
  script: string,
  outputDir: string,
  onProgress: (progress: BackendProgress) => void,
  signal: AbortSignal,
) => Promise<{ frames: Buffer[]; elapsedMs: number }>;

export class GeneratePixelArt {
  constructor(
    private readonly deps: {
      backend: ImageBackend;
      runDgl: DglRun;
      images: ImageStore;
      models: PixelArtModels;
      outputRoot: string;
    },
  ) {}

  async execute(
    sessionId: string,
    params: PixelGenerationParams,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<PixelResult> {
    const seed =
      params.seed >= 0 ? params.seed : randomInt(0, 2 ** 31 - 1);
    const jobDir = join(
      this.deps.outputRoot,
      `pixel-${sessionId}-${Date.now()}-${randomUUID().slice(0, 8)}`,
    );
    await rm(jobDir, { recursive: true, force: true });
    await mkdir(jobDir, { recursive: true });

    const basePlan = this.plan(params, seed, jobDir);
    const started = Date.now();

    if (basePlan.mode === "sdxl") {
      if (!basePlan.script) {
        throw new Error("The SDXL recipe did not produce a DGL program.");
      }
      const result = await this.deps.runDgl(
        basePlan.script,
        jobDir,
        onProgress,
        signal,
      );
      const processed = result.frames;
      const warnings: string[] = [];
      const images: GeneratedImage[] = [];
      for (const frame of processed) {
        images.push(
          await this.saveFrame(
            sessionId,
            frame,
            basePlan,
            seed,
            result.elapsedMs,
          ),
        );
      }
      return {
        mode: basePlan.mode,
        images,
        elapsedMs: result.elapsedMs,
        warnings,
      };
    }

    if (basePlan.mode === "none") {
      const still = await this.generateStill(
        basePlan.prompt,
        basePlan.negativePrompt,
        params,
        seed,
        onProgress,
        signal,
      );
      const processed = postProcessPng(still.png, basePlan.recipe);
      const image = await this.saveFrame(
        sessionId,
        processed,
        basePlan,
        still.seed,
        Date.now() - started,
      );
      return {
        mode: basePlan.mode,
        images: [image],
        elapsedMs: image.elapsedMs,
        warnings: validatePngs([processed], basePlan.recipe),
      };
    }

    let reference: string | undefined;
    if (basePlan.recipe.generation.reference === "ip-adapter") {
      const still = await this.generateReference(
        basePlan,
        seed,
        jobDir,
        onProgress,
        signal,
      );
      reference = join(jobDir, "reference.png");
      await writeFile(reference, still);
    }

    const posesDir = await this.preparePoses(jobDir, basePlan.recipe);
    const plan = this.plan(params, seed, jobDir, reference, posesDir);
    if (!plan.script) {
      throw new Error("The pixel-art recipe did not produce a DGL program.");
    }

    const result = await this.deps.runDgl(
      plan.script,
      jobDir,
      onProgress,
      signal,
    );
    const processed = postProcessPngs(result.frames, plan.recipe);
    const warnings = validatePngs(processed, plan.recipe);
    const images: GeneratedImage[] = [];
    for (const frame of processed) {
      images.push(
        await this.saveFrame(
          sessionId,
          frame,
          plan,
          seed,
          result.elapsedMs,
        ),
      );
    }

    if (plan.recipe.assetType === "tile" && images.length > 0) {
      images.push(
        await this.saveFrame(
          sessionId,
          composeTilesetPng(processed[0]),
          plan,
          seed,
          result.elapsedMs,
        ),
      );
    }

    return { mode: plan.mode, images, elapsedMs: result.elapsedMs, warnings };
  }

  private async preparePoses(
    jobDir: string,
    recipe: PixelAssetPlan["recipe"],
  ): Promise<string | undefined> {
    if (recipe.generation.control !== "openpose") return undefined;
    if (!existsSync(this.deps.models.control)) return undefined;
    const dir = join(jobDir, "poses");
    await writeWalkPoseHints(
      dir,
      recipe.generation.width,
      recipe.generation.frames,
    );
    return dir;
  }

  private plan(
    params: PixelGenerationParams,
    seed: number,
    jobDir: string,
    reference?: string,
    posesDir?: string,
  ): PixelAssetPlan {
    const recipe = resolveRecipe(params.assetType);
    const sdxl = recipe.engine === "sdxl";
    return planPixelAsset({
      type: params.assetType,
      prompt: params.prompt,
      negativePrompt: params.negativePrompt,
      seed,
      models: {
        weights: sdxl ? this.deps.models.sdxl : this.deps.models.weights,
        motion: sdxl ? undefined : this.deps.models.motion,
        lora: sdxl ? this.deps.models.xlLora : this.deps.models.lora,
        clipVision: sdxl ? undefined : this.deps.models.clipVision,
        ipAdapter: sdxl ? undefined : this.deps.models.ipAdapter,
        control: sdxl ? undefined : this.deps.models.control,
      },
      inputs: {
        reference: sdxl ? undefined : reference,
        posesDir: sdxl
          ? undefined
          : (posesDir ??
            (existsSync(this.deps.models.posesDir)
              ? this.deps.models.posesDir
              : undefined)),
      },
      outputDir: jobDir,
      includeVideo: false,
      overrides: {
        width: sdxl ? undefined : params.width,
        height: sdxl ? undefined : params.height,
        steps: params.steps,
      },
    });
  }

  private async generateReference(
    plan: PixelAssetPlan,
    seed: number,
    jobDir: string,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<Buffer> {
    const referenceDir = join(jobDir, "reference");
    const script = buildStillScript({
      prompt: plan.dglPrompt,
      negativePrompt: plan.negativePrompt,
      seed,
      width: plan.recipe.generation.width,
      height: plan.recipe.generation.height,
      steps: plan.recipe.generation.steps,
      cfgScale: plan.recipe.generation.cfg,
      sampler: plan.recipe.generation.sampler,
      models: {
        weights: this.deps.models.weights,
        lora: this.deps.models.lora,
      },
      outputDir: referenceDir,
    });
    const result = await this.deps.runDgl(
      script,
      referenceDir,
      onProgress,
      signal,
    );
    const frame = result.frames[0];
    if (!frame) {
      throw new Error("The reference generation produced no frame.");
    }
    return frame;
  }

  private async generateStill(
    prompt: string,
    negativePrompt: string,
    params: PixelGenerationParams,
    seed: number,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<{ png: Buffer; seed: number }> {
    const still: GenerationParams = {
      prompt,
      negativePrompt,
      width: params.width,
      height: params.height,
      steps: Math.max(20, params.steps),
      cfgScale: 7,
      seed,
      sampler: "euler_a",
    };
    return this.deps.backend.generate(still, onProgress, signal);
  }

  private async saveFrame(
    sessionId: string,
    png: Buffer,
    plan: PixelAssetPlan,
    seed: number,
    elapsedMs: number,
  ): Promise<GeneratedImage> {
    const id = randomUUID();
    const filePath = await this.deps.images.save(sessionId, id, png);
    const decoded = PNG.sync.read(png);
    return {
      id,
      sessionId,
      filePath,
      url: this.deps.images.toUrl(sessionId, id),
      width: decoded.width,
      height: decoded.height,
      seed,
      params: {
        prompt: plan.prompt,
        negativePrompt: plan.negativePrompt,
        width: plan.recipe.generation.width,
        height: plan.recipe.generation.height,
        steps: plan.recipe.generation.steps,
        cfgScale: plan.recipe.generation.cfg,
        seed,
        sampler: plan.recipe.generation.sampler,
      },
      elapsedMs,
      createdAt: Date.now(),
      assetType: plan.recipe.assetType,
    };
  }
}
