import { z } from "zod";
import type {
  GenerationError,
  GenerationParams,
  GenerationProgress,
} from "../../shared/types";
import { CancelledError } from "../domain/services/errors";
import type { GenerateImage } from "../domain/useCases/GenerateImage";
import type { EventSender } from "./events";

const generationSchema = z
  .object({
    prompt: z.string().trim().min(1).max(2000),
    negativePrompt: z.string().max(2000).default(""),
    width: z
      .number()
      .int()
      .min(256)
      .max(768)
      .refine((value) => value % 8 === 0, "must be a multiple of 8")
      .default(512),
    height: z
      .number()
      .int()
      .min(256)
      .max(768)
      .refine((value) => value % 8 === 0, "must be a multiple of 8")
      .default(512),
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

export class GenerationController {
  private active: {
    jobId: string;
    controller: AbortController;
  } | null = null;

  constructor(
    private readonly deps: {
      generateImage: GenerateImage;
      send: EventSender;
    },
  ) {}

  async start(
    params: GenerationParams,
    jobId: string,
    sessionId: string,
  ): Promise<{ jobId: string }> {
    const parsed = generationSchema.parse(params);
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

  private async run(
    jobId: string,
    sessionId: string,
    params: z.infer<typeof generationSchema>,
    controller: AbortController,
  ): Promise<void> {
    const { send } = this.deps;

    send("generation:progress", {
      jobId,
      stage: "starting",
      step: null,
      totalSteps: null,
      elapsedMs: 0,
    } satisfies GenerationProgress);

    try {
      const image = await this.deps.generateImage.execute(
        sessionId,
        params,
        (progress) => {
          send("generation:progress", {
            jobId,
            ...progress,
          } satisfies GenerationProgress);
        },
        controller.signal,
      );
      send("generation:done", { jobId, image });
    } catch (error) {
      const cancelled =
        controller.signal.aborted || error instanceof CancelledError;
      send("generation:error", {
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

  cancel(): void {
    this.active?.controller.abort();
  }
}
