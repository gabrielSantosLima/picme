import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { CancelledError } from "./errors";
import type { SdServerClient } from "./SdServerClient";
import type { BackendProgress } from "./ImageBackend";

export type DglRunResult = {
  frames: Buffer[];
  elapsedMs: number;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class DglRunner {
  constructor(
    private readonly deps: {
      client: SdServerClient;
      pollMs?: number;
      timeoutMs?: number;
    },
  ) {}

  async run(
    script: string,
    outputDir: string,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<DglRunResult> {
    const job = await this.deps.client.submitDgl(script);
    const started = Date.now();
    const pollMs = this.deps.pollMs ?? 300;
    const timeoutMs = this.deps.timeoutMs ?? 20 * 60_000;

    while (Date.now() - started < timeoutMs) {
      if (signal.aborted) {
        await this.deps.client.cancel(job.id);
        throw new CancelledError();
      }

      const status = await this.deps.client.job(job.id);

      if (status.status === "completed") {
        const frames = await readFrames(outputDir);
        if (frames.length === 0) {
          throw new Error("DGL generation produced no frames.");
        }
        return { frames, elapsedMs: Date.now() - started };
      }
      if (status.status === "failed") {
        throw new Error(
          status.error?.message ?? "DGL generation failed.",
        );
      }
      if (status.status === "cancelled") {
        throw new CancelledError();
      }

      onProgress({
        stage: status.progress?.stage ?? "working",
        step: status.progress?.completed ?? null,
        totalSteps: status.progress?.total ?? null,
        elapsedMs: status.progress?.elapsed_ms ?? 0,
      });
      await delay(pollMs);
    }
    throw new Error("DGL generation timed out.");
  }
}

async function readFrames(outputDir: string): Promise<Buffer[]> {
  let names: string[];
  try {
    names = await readdir(outputDir);
  } catch {
    return [];
  }

  const frames = names
    .filter((name) => /^frame-\d+\.png$/.test(name))
    .sort();
  return Promise.all(
    frames.map((name) => readFile(join(outputDir, name))),
  );
}
