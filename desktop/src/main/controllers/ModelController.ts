import type { ModelProgress } from "../../shared/types";
import { CancelledError } from "../domain/services/errors";
import type { DownloadModel } from "../domain/useCases/DownloadModel";
import type { EventSender } from "./events";

export class ModelController {
  private running = false;

  constructor(
    private readonly deps: {
      downloadModel: DownloadModel;
      send: EventSender;
    },
  ) {}

  async download(): Promise<void> {
    if (this.running) return;
    this.running = true;
    void this.run();
  }

  private async run(): Promise<void> {
    const { send } = this.deps;
    let last: Omit<ModelProgress, "state" | "error"> = {
      downloaded: 0,
      total: 0,
      percent: 0,
      bytesPerSecond: 0,
    };

    try {
      await this.deps.downloadModel.execute(
        (progress) => {
          last = progress;
          send("model:progress", {
            state: "downloading",
            ...progress,
          } satisfies ModelProgress);
        },
        (state) => {
          if (state === "verifying") {
            send("model:progress", {
              state: "verifying",
              ...last,
            } satisfies ModelProgress);
            return;
          }
          if (state === "ready") {
            send("model:progress", {
              state: "ready",
              ...last,
              percent: 100,
            } satisfies ModelProgress);
          }
        },
      );
    } catch (error) {
      if (error instanceof CancelledError) {
        send("model:progress", {
          state: "cancelled",
          ...last,
        } satisfies ModelProgress);
      } else {
        send("model:progress", {
          state: "error",
          ...last,
          error: error instanceof Error ? error.message : String(error),
        } satisfies ModelProgress);
      }
    } finally {
      this.running = false;
    }
  }

  cancel(): void {
    this.deps.downloadModel.cancel();
  }
}
