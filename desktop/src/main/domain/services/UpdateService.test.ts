import { describe, expect, it, vi } from "vitest";
import type { UpdateStatus } from "../../../shared/types";
import {
  UpdateService,
  type UpdaterAdapter,
} from "./UpdateService";

type Listener = (...args: never[]) => void;

function createUpdater() {
  const listeners = new Map<string, Listener[]>();
  const update: UpdaterAdapter = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    checkForUpdates: vi.fn(async () => null),
    downloadUpdate: vi.fn(async () => null),
    quitAndInstall: vi.fn(),
    on: ((event: string, listener: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      return update;
    }) as UpdaterAdapter["on"],
  };

  const emit = (event: string, payload?: unknown) => {
    for (const listener of listeners.get(event) ?? []) {
      (listener as (value: unknown) => void)(payload);
    }
  };

  return { update, emit };
}

function setup(
  mode: "auto" | "manual" | "disabled" = "auto",
  withUpdater = true,
) {
  const { update, emit } = createUpdater();
  const changes: UpdateStatus[] = [];
  const service = new UpdateService({
    mode,
    currentVersion: "0.1.0",
    releaseUrl: "https://example.com/releases",
    updater: withUpdater ? update : undefined,
    onChange: (status) => changes.push(status),
  });
  return { service, update, emit, changes };
}

describe("UpdateService", () => {
  it("starts idle for auto builds and disabled for dev builds", () => {
    expect(setup("auto").service.getStatus()).toMatchObject({
      mode: "auto",
      state: "idle",
      currentVersion: "0.1.0",
    });
    expect(setup("disabled", false).service.getStatus().state).toBe(
      "disabled",
    );
  });

  it("tracks checking, available, download progress and installed state", async () => {
    const { service, update, emit, changes } = setup();

    const checking = service.check();
    emit("checking-for-update");
    expect(service.getStatus().state).toBe("checking");
    await checking;
    expect(update.checkForUpdates).toHaveBeenCalledOnce();

    emit("update-available", { version: "0.2.0" });
    expect(service.getStatus()).toMatchObject({
      state: "available",
      availableVersion: "0.2.0",
    });

    const downloading = service.download();
    expect(service.getStatus().state).toBe("downloading");
    emit("download-progress", { percent: 42.4 });
    expect(service.getStatus().percent).toBe(42);
    await downloading;
    expect(update.downloadUpdate).toHaveBeenCalledOnce();

    emit("update-downloaded", { version: "0.2.0" });
    expect(service.getStatus()).toMatchObject({
      state: "downloaded",
      percent: 100,
    });

    service.install();
    expect(update.quitAndInstall).toHaveBeenCalledOnce();
    expect(changes.length).toBeGreaterThan(4);
  });

  it("reports up-to-date and error states", async () => {
    const { service, emit } = setup();
    emit("update-not-available", {});
    expect(service.getStatus().state).toBe("up-to-date");

    emit("error", new Error("network down"));
    expect(service.getStatus()).toMatchObject({
      state: "error",
      error: "network down",
    });
  });

  it("captures a rejected check", async () => {
    const { service, update } = setup();
    (update.checkForUpdates as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("offline"),
    );

    const status = await service.check();
    expect(status).toMatchObject({ state: "error", error: "offline" });
  });

  it("ignores actions in manual and disabled builds", async () => {
    for (const mode of ["manual", "disabled"] as const) {
      const { service, update } = setup(mode);

      const status = await service.check();
      expect(status.state).toBe(
        mode === "disabled" ? "disabled" : "idle",
      );
      expect((await service.download()).state).toBe(
        mode === "disabled" ? "disabled" : "idle",
      );
      service.install();

      expect(update.checkForUpdates).not.toHaveBeenCalled();
      expect(update.downloadUpdate).not.toHaveBeenCalled();
      expect(update.quitAndInstall).not.toHaveBeenCalled();
    }
  });

  it("does not download unless an update is available", async () => {
    const { service, update } = setup();
    await service.download();
    expect(update.downloadUpdate).not.toHaveBeenCalled();
  });
});
