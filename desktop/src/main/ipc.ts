import { clipboard, ipcMain } from "electron";
import type {
  GenerationParams,
  ImageSaveRequest,
} from "../shared/types";
import type { GenerationController } from "./controllers/GenerationController";
import type { ModelController } from "./controllers/ModelController";
import type { SystemController } from "./controllers/SystemController";

export function registerDomainIpc(deps: {
  system: SystemController;
  model: ModelController;
  generation: GenerationController;
}): void {
  ipcMain.handle("system:status", () => deps.system.status());
  ipcMain.handle("model:download", () => deps.model.download());
  ipcMain.handle("model:cancel", () => deps.model.cancel());
  ipcMain.handle(
    "generation:start",
    (_event, params: GenerationParams, jobId: string) =>
      deps.generation.start(params, jobId),
  );
  ipcMain.handle("generation:cancel", () => deps.generation.cancel());
  ipcMain.handle("image:save", (_event, request: ImageSaveRequest) =>
    deps.system.saveImage(request),
  );
  ipcMain.handle("image:reveal", (_event, request: ImageSaveRequest) =>
    deps.system.revealImage(request),
  );
  ipcMain.handle("clipboard:write", (_event, text: unknown) => {
    if (typeof text === "string") clipboard.writeText(text);
  });
}
