import { clipboard, ipcMain } from "electron";
import type {
  AppSettings,
  GenerationParams,
  ImageSaveRequest,
  Session,
} from "../shared/types";
import type { GenerationController } from "./controllers/GenerationController";
import type { ModelController } from "./controllers/ModelController";
import type { PixelController } from "./controllers/PixelController";
import type { SessionController } from "./controllers/SessionController";
import type { SettingsController } from "./controllers/SettingsController";
import type { SystemController } from "./controllers/SystemController";
import type { UpdateController } from "./controllers/UpdateController";

export function registerDomainIpc(deps: {
  system: SystemController;
  model: ModelController;
  generation: GenerationController;
  sessions: SessionController;
  settings: SettingsController;
  updates: UpdateController;
  pixels: PixelController;
}): void {
  ipcMain.handle("system:status", () => deps.system.status());
  ipcMain.handle("model:download", () => deps.model.download());
  ipcMain.handle("model:cancel", () => deps.model.cancel());
  ipcMain.handle(
    "generation:start",
    (
      _event,
      params: GenerationParams,
      jobId: string,
      sessionId: string,
    ) => deps.generation.start(params, jobId, sessionId),
  );
  ipcMain.handle("generation:cancel", () => deps.generation.cancel());
  ipcMain.handle("image:save", (_event, request: ImageSaveRequest) =>
    deps.system.saveImage(request),
  );
  ipcMain.handle("image:reveal", (_event, request: ImageSaveRequest) =>
    deps.system.revealImage(request),
  );
  ipcMain.handle("image:read", (_event, request: ImageSaveRequest) =>
    deps.system.readImage(request),
  );
  ipcMain.handle(
    "export:save",
    (_event, fileName: string, data: Uint8Array) =>
      deps.system.saveExport(fileName, data),
  );
  ipcMain.handle("clipboard:write", (_event, text: unknown) => {
    if (typeof text === "string") clipboard.writeText(text);
  });

  ipcMain.handle("session:list", () => deps.sessions.list());
  ipcMain.handle("session:create", () => deps.sessions.create());
  ipcMain.handle("session:load", (_event, id: string) =>
    deps.sessions.load(id),
  );
  ipcMain.handle("session:save", (_event, session: Session) =>
    deps.sessions.save(session),
  );
  ipcMain.handle("session:delete", (_event, id: string) =>
    deps.sessions.delete(id),
  );

  ipcMain.handle("settings:get", () => deps.settings.get());
  ipcMain.handle(
    "settings:save",
    (_event, patch: Partial<AppSettings>) => deps.settings.save(patch),
  );

  ipcMain.handle("diagnostics:paths", () => deps.system.getPaths());
  ipcMain.handle("diagnostics:openLogs", () =>
    deps.system.openLogsFolder(),
  );
  ipcMain.handle("diagnostics:openData", () =>
    deps.system.openDataFolder(),
  );
  ipcMain.handle("diagnostics:copy", () =>
    deps.system.copyDiagnostics(),
  );

  ipcMain.handle("update:status", () => deps.updates.status());
  ipcMain.handle("update:check", () => deps.updates.check());
  ipcMain.handle("update:download", () => deps.updates.download());
  ipcMain.handle("update:install", () => deps.updates.install());

  ipcMain.handle(
    "pixel:start",
    (
      _event,
      params: unknown,
      jobId: string,
      sessionId: string,
    ) => deps.pixels.start(params, jobId, sessionId),
  );
  ipcMain.handle("pixel:cancel", () => deps.pixels.cancel());
  ipcMain.handle("pixel:packStatus", () => deps.pixels.packStatus());
  ipcMain.handle("pixel:packDownload", () => deps.pixels.downloadPack());
  ipcMain.handle("pixel:packCancel", () => deps.pixels.cancelPack());
}
