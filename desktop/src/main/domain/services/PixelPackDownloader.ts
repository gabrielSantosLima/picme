import type { PixelPackStatus } from "../../../shared/types";
import type {
  DownloadProgress,
  DownloadState,
  ModelDownloader,
} from "./ModelDownloader";
import {
  PIXEL_PACK_ITEMS,
  PIXEL_PACK_SIZE,
  type PixelPackItem,
} from "./pixelPackManifest";

export type PixelPackDeps = {
  item: PixelPackItem;
  downloader: ModelDownloader;
};

export type PixelPackSource = {
  status: () => Promise<PixelPackStatus>;
  download: (
    onProgress: (status: PixelPackStatus) => void,
    signal: AbortSignal,
  ) => Promise<void>;
};

export class PixelPackDownloader {
  private cached: PixelPackStatus | null = null;

  constructor(private readonly items: PixelPackDeps[]) {}

  async status(): Promise<PixelPackStatus> {
    if (this.cached?.state === "ready") return this.cached;

    const statuses = await Promise.all(
      this.items.map(({ item, downloader }) =>
        downloader.status().then((status) => ({ item, status })),
      ),
    );
    const downloaded = statuses.reduce(
      (total, entry) => total + entry.status.downloaded,
      0,
    );
    const missing = statuses
      .filter((entry) => entry.status.state !== "ready")
      .map((entry) => entry.item.id);
    const failed = statuses.find(
      (entry) => entry.status.state === "error",
    );

    this.cached = {
      state: failed
        ? "error"
        : missing.length === 0
          ? "ready"
          : "missing",
      downloaded,
      total: PIXEL_PACK_SIZE,
      percent: Math.round((downloaded / PIXEL_PACK_SIZE) * 100),
      missing,
      ...(failed?.status.error ? { error: failed.status.error } : {}),
    };
    return this.cached;
  }

  async download(
    onProgress: (status: PixelPackStatus) => void,
    signal: AbortSignal,
  ): Promise<void> {
    this.cached = null;
    let completed = 0;

    for (const { item, downloader } of this.items) {
      if (signal.aborted) break;

      const current = await downloader.status();
      if (current.state === "ready") {
        completed += item.size;
        continue;
      }

      const before = completed;
      await downloader.download(
        (progress: DownloadProgress) => {
          const downloaded = before + progress.downloaded;
          onProgress({
            state: "downloading",
            downloaded,
            total: PIXEL_PACK_SIZE,
            percent: Math.round((downloaded / PIXEL_PACK_SIZE) * 100),
            missing: [],
            current: item.id,
          });
        },
        (_state: DownloadState) => undefined,
        signal,
      );
      completed += item.size;
    }

    this.cached = null;
    const status = await this.status();
    onProgress(status);
  }
}

export function createPixelPackItems(
  downloaders: ModelDownloader[],
): PixelPackDeps[] {
  return PIXEL_PACK_ITEMS.map((item, index) => ({
    item,
    downloader: downloaders[index],
  }));
}
