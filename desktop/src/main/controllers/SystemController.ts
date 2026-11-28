import { copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dialog, shell } from "electron";
import type {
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
}
