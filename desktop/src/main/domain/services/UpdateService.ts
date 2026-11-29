import type {
  UpdateMode,
  UpdateState,
  UpdateStatus,
} from "../../../shared/types";

export type UpdaterAdapter = {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
  on(event: "checking-for-update", listener: () => void): unknown;
  on(
    event: "update-available",
    listener: (info: { version: string }) => void,
  ): unknown;
  on(
    event: "update-not-available",
    listener: (info: unknown) => void,
  ): unknown;
  on(
    event: "download-progress",
    listener: (progress: { percent: number }) => void,
  ): unknown;
  on(
    event: "update-downloaded",
    listener: (info: { version: string }) => void,
  ): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
};

export type UpdateServiceDeps = {
  mode: UpdateMode;
  currentVersion: string;
  releaseUrl: string;
  updater?: UpdaterAdapter;
  onChange?: (status: UpdateStatus) => void;
};

export class UpdateService {
  private status: UpdateStatus;

  constructor(private readonly deps: UpdateServiceDeps) {
    this.status = {
      mode: deps.mode,
      state: deps.mode === "disabled" ? "disabled" : "idle",
      currentVersion: deps.currentVersion,
      releaseUrl: deps.releaseUrl,
    };
    this.wire();
  }

  getStatus(): UpdateStatus {
    return { ...this.status };
  }

  async check(): Promise<UpdateStatus> {
    if (this.status.mode !== "auto" || !this.deps.updater) {
      return this.getStatus();
    }
    try {
      await this.deps.updater.checkForUpdates();
    } catch (error) {
      this.set({
        state: "error",
        error: toMessage(error),
      });
    }
    return this.getStatus();
  }

  async download(): Promise<UpdateStatus> {
    if (this.status.mode !== "auto" || !this.deps.updater) {
      return this.getStatus();
    }
    if (this.status.state !== "available") {
      return this.getStatus();
    }
    this.set({ state: "downloading", percent: 0, error: undefined });
    try {
      await this.deps.updater.downloadUpdate();
    } catch (error) {
      this.set({ state: "error", error: toMessage(error) });
    }
    return this.getStatus();
  }

  install(): void {
    if (this.status.mode !== "auto" || !this.deps.updater) return;
    if (this.status.state !== "downloaded") return;
    this.deps.updater.quitAndInstall();
  }

  private wire(): void {
    const updater = this.deps.updater;
    if (!updater) return;

    updater.on("checking-for-update", () => {
      this.set({ state: "checking", error: undefined });
    });
    updater.on("update-available", (info) => {
      this.set({
        state: "available",
        availableVersion: info.version,
        error: undefined,
      });
    });
    updater.on("update-not-available", () => {
      this.set({ state: "up-to-date", error: undefined });
    });
    updater.on("download-progress", (progress) => {
      this.set({
        state: "downloading",
        percent: Math.max(0, Math.min(100, Math.round(progress.percent))),
      });
    });
    updater.on("update-downloaded", (info) => {
      this.set({
        state: "downloaded",
        availableVersion: info.version,
        percent: 100,
        error: undefined,
      });
    });
    updater.on("error", (error) => {
      this.set({ state: "error", error: toMessage(error) });
    });
  }

  private set(patch: Partial<UpdateStatus>): void {
    const state = (patch.state ?? this.status.state) as UpdateState;
    this.status = { ...this.status, ...patch, state };
    this.deps.onChange?.(this.getStatus());
  }
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
