import type { ModelProgress } from "../../shared/types";
import { CancelledError } from "../domain/services/errors";
import type { PixelPackSource } from "../domain/services/PixelPackDownloader";
import type { EventSender } from "./events";

export class ModelController {
  private running = false;
  private controller: AbortController | null = null;

  constructor(
    private readonly deps: {
      pack: PixelPackSource;
      send: EventSender;
    },
  ) {}

  async download(): Promise<void> {
    if (this.running) return;
    this.running = true;
    void this.run();
  }

  private async run(): Promise<void> {
    const { send, pack } = this.deps;
    const controller = new AbortController();
    this.controller = controller;
    let last: Omit<ModelProgress, "state" | "error"> = {
      downloaded: 0,
      total: 0,
      percent: 0,
      bytesPerSecond: 0,
    };
    let lastAt = Date.now();
    let lastDownloaded = 0;

    try {
      await pack.download((status) => {
        const now = Date.now();
        const elapsed = Math.max(1, now - lastAt);
        const speed =
          status.downloaded >= lastDownloaded
            ? ((status.downloaded - lastDownloaded) * 1000) / elapsed
            : 0;
        lastAt = now;
        lastDownloaded = status.downloaded;
        last = {
          downloaded: status.downloaded,
          total: status.total,
          percent: status.percent,
          bytesPerSecond: Math.round(speed),
        };
        send("model:progress", {
          state: "downloading",
          ...last,
        } satisfies ModelProgress);
      }, controller.signal);

      if (controller.signal.aborted) {
        send("model:progress", {
          state: "cancelled",
          ...last,
        } satisfies ModelProgress);
        return;
      }

      const status = await pack.status();
      send("model:progress", {
        state: status.state === "ready" ? "ready" : "downloading",
        downloaded: status.downloaded,
        total: status.total,
        percent: status.percent,
        bytesPerSecond: 0,
        ...(status.error ? { error: status.error } : {}),
      } satisfies ModelProgress);
    } catch (error) {
      if (error instanceof CancelledError || controller.signal.aborted) {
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
      if (this.controller === controller) this.controller = null;
      this.running = false;
    }
  }

  cancel(): void {
    this.controller?.abort();
  }
}
