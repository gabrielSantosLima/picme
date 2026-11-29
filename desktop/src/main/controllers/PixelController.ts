import { z } from "zod";
import type {
  GenerationError,
  GenerationProgress,
  PixelPackStatus,
  PixelResult,
} from "../../shared/types";
import { CancelledError } from "../domain/services/errors";
import type { GeneratePixelArt } from "../domain/useCases/GeneratePixelArt";
import type { EventSender } from "./events";

const assetTypes = [
  "character",
  "creature",
  "item",
  "effect",
  "scene",
  "tile",
  "ui",
] as const;

const pixelSchema = z
  .object({
    assetType: z.enum(assetTypes),
    prompt: z.string().trim().min(1).max(2000),
    negativePrompt: z.string().max(2000).default(""),
    width: z.number().int().min(256).max(768),
    height: z.number().int().min(256).max(768),
    steps: z.number().int().min(1).max(50).default(20),
    cfgScale: z.number().min(1).max(20).default(7),
    seed: z.number().int().min(-1).default(-1),
    sampler: z.string().min(1).max(50).default("euler_a"),
  })
  .strict();

const jobIdSchema = z.string().uuid();
const sessionIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

export type PixelPack = {
  status: () => Promise<PixelPackStatus>;
  download: (
    onProgress: (status: PixelPackStatus) => void,
    signal: AbortSignal,
  ) => Promise<void>;
};

export class PixelController {
  private active: {
    jobId: string;
    controller: AbortController;
  } | null = null;
  private pack: AbortController | null = null;

  constructor(
    private readonly deps: {
      generatePixelArt: GeneratePixelArt;
      pack: PixelPack;
      send: EventSender;
    },
  ) {}

  async start(
    params: unknown,
    jobId: string,
    sessionId: string,
  ): Promise<{ jobId: string }> {
    const parsed = pixelSchema.parse(params);
    const id = jobIdSchema.parse(jobId);
    const session = sessionIdSchema.parse(sessionId);

    if (this.active) {
      throw new Error("A generation is already running.");
    }

    const controller = new AbortController();
    this.active = { jobId: id, controller };
    void this.run(id, session, parsed, controller);
    return { jobId: id };
  }

  async cancel(): Promise<void> {
    this.active?.controller.abort();
  }

  packStatus(): Promise<PixelPackStatus> {
    return this.deps.pack.status();
  }

  async downloadPack(): Promise<void> {
    if (this.pack) return;
    const controller = new AbortController();
    this.pack = controller;
    void this.runPack(controller);
  }

  cancelPack(): void {
    this.pack?.abort();
  }

  private async run(
    jobId: string,
    sessionId: string,
    params: z.infer<typeof pixelSchema>,
    controller: AbortController,
  ): Promise<void> {
    const { send } = this.deps;
    send("pixel:progress", {
      jobId,
      stage: "starting",
      step: null,
      totalSteps: null,
      elapsedMs: 0,
    } satisfies GenerationProgress);

    try {
      const result = await this.deps.generatePixelArt.execute(
        sessionId,
        params,
        (progress) => {
          send("pixel:progress", {
            jobId,
            ...progress,
          } satisfies GenerationProgress);
        },
        controller.signal,
      );
      send("pixel:done", { jobId, result } satisfies {
        jobId: string;
        result: PixelResult;
      });
    } catch (error) {
      const cancelled =
        controller.signal.aborted || error instanceof CancelledError;
      send("pixel:error", {
        jobId,
        cancelled,
        message: cancelled
          ? "Generation cancelled."
          : error instanceof Error
            ? error.message
            : String(error),
      } satisfies GenerationError);
    } finally {
      if (this.active?.jobId === jobId) this.active = null;
    }
  }

  private async runPack(controller: AbortController): Promise<void> {
    const { send } = this.deps;
    try {
      await this.deps.pack.download((status) => {
        send("pixel:pack", status);
      }, controller.signal);
    } catch (error) {
      send("pixel:pack", {
        state: "error",
        downloaded: 0,
        total: 0,
        percent: 0,
        missing: [],
        error: error instanceof Error ? error.message : String(error),
      } satisfies PixelPackStatus);
    } finally {
      this.pack = null;
    }
  }
}
