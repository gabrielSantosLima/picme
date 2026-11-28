import type {
  DownloadProgress,
  DownloadState,
  ModelDownloader,
} from "../services/ModelDownloader";

export class DownloadModel {
  private controller: AbortController | null = null;

  constructor(private readonly downloader: ModelDownloader) {}

  get active(): boolean {
    return this.controller !== null;
  }

  async execute(
    onProgress: (progress: DownloadProgress) => void,
    onState: (state: DownloadState) => void,
  ): Promise<void> {
    if (this.controller) {
      throw new Error("A model download is already running.");
    }
    const controller = new AbortController();
    this.controller = controller;
    try {
      await this.downloader.download(onProgress, onState, controller.signal);
    } finally {
      this.controller = null;
    }
  }

  cancel(): void {
    this.controller?.abort();
  }
}
