import { randomUUID } from "node:crypto";
import type {
  GeneratedImage,
  GenerationParams,
} from "../../../shared/types";
import type {
  BackendProgress,
  ImageBackend,
} from "../services/ImageBackend";
import type { ImageStore } from "../services/ImageStore";

export class GenerateImage {
  constructor(
    private readonly deps: {
      backend: ImageBackend;
      images: ImageStore;
    },
  ) {}

  async execute(
    params: GenerationParams,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<GeneratedImage> {
    const result = await this.deps.backend.generate(
      params,
      onProgress,
      signal,
    );
    const id = randomUUID();
    const sessionId = "default";
    const filePath = await this.deps.images.save(
      sessionId,
      id,
      result.png,
    );

    return {
      id,
      sessionId,
      filePath,
      url: this.deps.images.toUrl(sessionId, id),
      width: params.width,
      height: params.height,
      seed: result.seed,
      params,
      elapsedMs: result.elapsedMs,
      createdAt: Date.now(),
    };
  }
}
