import type { GenerationParams } from "../../../shared/types";
import { CancelledError } from "./errors";
import { FAKE_PNG_BASE64 } from "./fakeImage";
import type {
  BackendProgress,
  BackendResult,
  BackendStatus,
  ImageBackend,
} from "./ImageBackend";

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new CancelledError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new CancelledError());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

const STAGES: Omit<BackendProgress, "elapsedMs">[] = [
  { stage: "preparing", step: null, totalSteps: null },
  { stage: "conditioning", step: null, totalSteps: null },
  { stage: "sampling", step: 1, totalSteps: 4 },
  { stage: "sampling", step: 2, totalSteps: 4 },
  { stage: "sampling", step: 3, totalSteps: 4 },
  { stage: "sampling", step: 4, totalSteps: 4 },
  { stage: "vae_decode", step: null, totalSteps: null },
  { stage: "encoding", step: null, totalSteps: null },
];

const FAKE_PREVIEW = `data:image/png;base64,${FAKE_PNG_BASE64}`;

export class FakeBackend implements ImageBackend {
  private failedOnce = false;

  async start(): Promise<void> {}

  async generate(
    params: GenerationParams,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<BackendResult> {
    const started = Date.now();
    const slow = process.env.PICME_FAKE_SLOW === "1";
    const alwaysFail = process.env.PICME_FAKE_FAIL === "1";
    const failOnce = process.env.PICME_FAKE_FAIL_ONCE === "1";
    const promptFails = params.prompt.includes("[fail]");
    const shouldFail =
      alwaysFail ||
      (promptFails && (!failOnce || !this.failedOnce));

    for (const stage of STAGES) {
      if (
        shouldFail &&
        stage.stage === "sampling" &&
        stage.step === 2
      ) {
        this.failedOnce = true;
        throw new Error("Simulated generation failure.");
      }

      await sleep(slow ? 800 : 180, signal);
      onProgress({
        ...stage,
        elapsedMs: Date.now() - started,
        ...(stage.stage === "sampling" && stage.step === 2
          ? { preview: FAKE_PREVIEW }
          : {}),
      });
    }

    return {
      png: Buffer.from(FAKE_PNG_BASE64, "base64"),
      seed: params.seed >= 0 ? params.seed : 424242,
      elapsedMs: Date.now() - started,
    };
  }

  async cancel(): Promise<void> {}

  async stop(): Promise<void> {}

  status(): BackendStatus {
    return { running: true, backend: "cpu", port: null };
  }
}
