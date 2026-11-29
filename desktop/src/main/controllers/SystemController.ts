import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  app,
  clipboard,
  dialog,
  shell,
} from "electron";
import type {
  AppPaths,
  ImageSaveRequest,
  SystemStatus,
} from "../../shared/types";
import type { ImageStore } from "../domain/services/ImageStore";
import type { GetSystemStatus } from "../domain/useCases/GetSystemStatus";

export class SystemController {
  constructor(
    private readonly deps: {
      getSystemStatus: GetSystemStatus;
      images: ImageStore;
    },
  ) {}

  async status(): Promise<SystemStatus> {
    return this.deps.getSystemStatus.execute();
  }

  async saveImage(request: ImageSaveRequest): Promise<string | null> {
    const source = this.deps.images.resolve(
      request.sessionId,
      request.imageId,
    );
    if (!source || !existsSync(source)) {
      throw new Error("Image not found.");
    }

    const result = await dialog.showSaveDialog({
      title: "Save image",
      defaultPath: `picme-${request.imageId.slice(0, 8)}.png`,
      filters: [{ name: "PNG image", extensions: ["png"] }],
    });
    if (result.canceled || !result.filePath) return null;

    await copyFile(source, result.filePath);
    return result.filePath;
  }

  async readImage(request: ImageSaveRequest): Promise<Uint8Array> {
    const source = this.deps.images.resolve(
      request.sessionId,
      request.imageId,
    );
    if (!source || !existsSync(source)) {
      throw new Error("Image not found.");
    }
    return new Uint8Array(await readFile(source));
  }

  async saveExport(
    fileName: string,
    data: Uint8Array,
  ): Promise<string | null> {
    if (!(data instanceof Uint8Array) || data.byteLength > 128 * 1024 * 1024) {
      throw new Error("Invalid export payload.");
    }
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]+/g, "-");
    const override = process.env.PICME_EXPORT_DIR;
    if (override) {
      await mkdir(override, { recursive: true });
      const target = join(override, safeName || "picme-export");
      await writeFile(target, data);
      return target;
    }
    const result = await dialog.showSaveDialog({
      title: "Save export",
      defaultPath: safeName || "picme-export",
    });
    if (result.canceled || !result.filePath) return null;
    await writeFile(result.filePath, data);
    return result.filePath;
  }

  async revealImage(request: ImageSaveRequest): Promise<void> {
    const target = this.deps.images.resolve(
      request.sessionId,
      request.imageId,
    );
    if (!target || !existsSync(target)) {
      throw new Error("Image not found.");
    }
    shell.showItemInFolder(target);
  }

  getPaths(): AppPaths {
    const userData = app.getPath("userData");
    return {
      userData,
      logs: join(userData, "logs"),
      models: join(userData, "models"),
      images: join(userData, "images"),
      sessions: join(userData, "sessions"),
      settings: join(userData, "settings.json"),
    };
  }

  async openLogsFolder(): Promise<void> {
    const paths = this.getPaths();
    await mkdir(paths.logs, { recursive: true });
    await shell.openPath(paths.logs);
  }

  async openDataFolder(): Promise<void> {
    await shell.openPath(this.getPaths().userData);
  }

  async copyDiagnostics(): Promise<void> {
    const status = await this.deps.getSystemStatus.execute();
    const paths = this.getPaths();
    clipboard.writeText(
      [
        `PicMe Desktop ${app.getVersion()}`,
        `name: ${app.getName()}`,
        `platform: ${process.platform} ${process.arch}`,
        `packaged: ${app.isPackaged}`,
        `backend: ${status.hardware?.backend ?? "unknown"}`,
        `device: ${
          status.hardware?.gpu ??
          status.hardware?.cpu ??
          "unknown"
        }`,
        `model: ${status.model.state}`,
        `userData: ${paths.userData}`,
      ].join("\n"),
    );
  }
}
