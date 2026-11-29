import {
  contextBridge,
  ipcRenderer,
  type IpcRendererEvent,
} from "electron";
import type {
  AppInfo,
  AppPaths,
  AppSettings,
  GenerationDone,
  GenerationError,
  GenerationParams,
  GenerationProgress,
  ImageSaveRequest,
  ModelProgress,
  PicmeApi,
  PixelGenerationParams,
  Session,
  SessionSummary,
  SystemStatus,
  UpdateStatus,
  PixelPackStatus,
  PixelResult,
} from "../shared/types";

function on<T>(
  channel: string,
  callback: (payload: T) => void,
): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => {
    callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: PicmeApi = {
  getAppInfo: () => ipcRenderer.invoke("app:info") as Promise<AppInfo>,
  getSystemStatus: () =>
    ipcRenderer.invoke("system:status") as Promise<SystemStatus>,
  downloadModel: () =>
    ipcRenderer.invoke("model:download") as Promise<void>,
  cancelModelDownload: () =>
    ipcRenderer.invoke("model:cancel") as Promise<void>,
  startGeneration: (
    params: GenerationParams,
    jobId: string,
    sessionId: string,
  ) =>
    ipcRenderer.invoke(
      "generation:start",
      params,
      jobId,
      sessionId,
    ) as Promise<{ jobId: string }>,
  cancelGeneration: () =>
    ipcRenderer.invoke("generation:cancel") as Promise<void>,
  listSessions: () =>
    ipcRenderer.invoke("session:list") as Promise<SessionSummary[]>,
  createSession: () =>
    ipcRenderer.invoke("session:create") as Promise<Session>,
  loadSession: (id: string) =>
    ipcRenderer.invoke("session:load", id) as Promise<Session | null>,
  saveSession: (session: Session) =>
    ipcRenderer.invoke("session:save", session) as Promise<void>,
  deleteSession: (id: string) =>
    ipcRenderer.invoke("session:delete", id) as Promise<void>,
  getSettings: () =>
    ipcRenderer.invoke("settings:get") as Promise<AppSettings>,
  saveSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke("settings:save", patch) as Promise<AppSettings>,
  getPaths: () =>
    ipcRenderer.invoke("diagnostics:paths") as Promise<AppPaths>,
  openLogsFolder: () =>
    ipcRenderer.invoke("diagnostics:openLogs") as Promise<void>,
  openDataFolder: () =>
    ipcRenderer.invoke("diagnostics:openData") as Promise<void>,
  copyDiagnostics: () =>
    ipcRenderer.invoke("diagnostics:copy") as Promise<void>,
  saveImage: (request: ImageSaveRequest) =>
    ipcRenderer.invoke("image:save", request) as Promise<string | null>,
  readImage: (request: ImageSaveRequest) =>
    ipcRenderer.invoke("image:read", request) as Promise<Uint8Array>,
  saveExport: (fileName: string, data: Uint8Array) =>
    ipcRenderer.invoke(
      "export:save",
      fileName,
      data,
    ) as Promise<string | null>,
  revealImage: (request: ImageSaveRequest) =>
    ipcRenderer.invoke("image:reveal", request) as Promise<void>,
  copyText: (text: string) =>
    ipcRenderer.invoke("clipboard:write", text) as Promise<void>,
  openExternal: (url) =>
    ipcRenderer.invoke("app:openExternal", url) as Promise<void>,
  getUpdateStatus: () =>
    ipcRenderer.invoke("update:status") as Promise<UpdateStatus>,
  checkForUpdates: () =>
    ipcRenderer.invoke("update:check") as Promise<UpdateStatus>,
  downloadUpdate: () =>
    ipcRenderer.invoke("update:download") as Promise<UpdateStatus>,
  installUpdate: () =>
    ipcRenderer.invoke("update:install") as Promise<void>,
  startPixelGeneration: (
    params: PixelGenerationParams,
    jobId: string,
    sessionId: string,
  ) =>
    ipcRenderer.invoke(
      "pixel:start",
      params,
      jobId,
      sessionId,
    ) as Promise<{ jobId: string }>,
  cancelPixelGeneration: () =>
    ipcRenderer.invoke("pixel:cancel") as Promise<void>,
  getPixelPackStatus: () =>
    ipcRenderer.invoke("pixel:packStatus") as Promise<PixelPackStatus>,
  downloadPixelPack: () =>
    ipcRenderer.invoke("pixel:packDownload") as Promise<void>,
  cancelPixelPack: () =>
    ipcRenderer.invoke("pixel:packCancel") as Promise<void>,
  onModelProgress: (callback: (progress: ModelProgress) => void) =>
    on("model:progress", callback),
  onGenerationProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => on("generation:progress", callback),
  onGenerationDone: (callback: (payload: GenerationDone) => void) =>
    on("generation:done", callback),
  onGenerationError: (callback: (error: GenerationError) => void) =>
    on("generation:error", callback),
  onUpdateStatus: (callback: (status: UpdateStatus) => void) =>
    on("update:status", callback),
  onPixelProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => on("pixel:progress", callback),
  onPixelDone: (
    callback: (payload: { jobId: string; result: PixelResult }) => void,
  ) => on("pixel:done", callback),
  onPixelError: (callback: (error: GenerationError) => void) =>
    on("pixel:error", callback),
  onPixelPack: (callback: (status: PixelPackStatus) => void) =>
    on("pixel:pack", callback),
};

contextBridge.exposeInMainWorld("picme", api);
