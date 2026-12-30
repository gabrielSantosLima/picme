import { randomInt, randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { PNG } from "pngjs";
import type {
  GeneratedImage,
  GenerationParams,
  PixelResult,
  PixelSize,
} from "../../../shared/types";
import { planPixelArt } from "../../../shared/pixelart/plan";
import type {
  BackendProgress,
} from "../services/ImageBackend";
import { postProcessPng } from "../services/ImagePostProcess";
import type { ImageStore } from "../services/ImageStore";

export type PixelArtModels = {
  weights: string;
  lora: string;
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
      runDgl: DglRun;
      images: ImageStore;
      models: PixelArtModels;
      outputRoot: string;
    },
  ) {}

  async execute(
    sessionId: string,
    params: GenerationParams,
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

    const plan = planPixelArt({
      prompt: params.prompt,
      negativePrompt: params.negativePrompt,
      seed,
      models: {
        weights: this.deps.models.weights,
        lora: this.deps.models.lora,
      },
      outputDir: jobDir,
      overrides: {
        steps: params.steps,
        cfg: params.cfgScale,
        sampler: params.sampler,
      },
      magentaBackground: Boolean(params.pixelSize),
    });

    const result = await this.deps.runDgl(
      plan.script,
      jobDir,
      onProgress,
      signal,
    );
    const images: GeneratedImage[] = [];
    for (const frame of result.frames) {
      const processed = params.pixelSize
        ? postProcessPng(frame, params.pixelSize)
        : frame;
      images.push(
        await this.saveFrame(
          sessionId,
          processed,
          plan,
          seed,
          result.elapsedMs,
          params.pixelSize,
        ),
      );
    }
    return {
      mode: plan.mode,
      images,
      elapsedMs: result.elapsedMs,
      warnings: [],
    };
  }

  private async saveFrame(
    sessionId: string,
    png: Buffer,
    plan: ReturnType<typeof planPixelArt>,
    seed: number,
    elapsedMs: number,
    pixelSize?: PixelSize,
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
        width: plan.width,
        height: plan.height,
        steps: plan.recipe.generation.steps,
        cfgScale: plan.recipe.generation.cfg,
        seed,
        sampler: plan.recipe.generation.sampler,
        ...(pixelSize ? { pixelSize } : {}),
      },
      elapsedMs,
      createdAt: Date.now(),
    };
  }
}
