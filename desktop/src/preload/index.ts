import {
  contextBridge,
  ipcRenderer,
  type IpcRendererEvent,
} from "electron";
import type {
  AppInfo,
  GenerationDone,
  GenerationError,
  GenerationParams,
  GenerationProgress,
  ImageSaveRequest,
  ModelProgress,
  PicmeApi,
  SystemStatus,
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
  startGeneration: (params: GenerationParams, jobId: string) =>
    ipcRenderer.invoke(
      "generation:start",
      params,
      jobId,
    ) as Promise<{ jobId: string }>,
  cancelGeneration: () =>
    ipcRenderer.invoke("generation:cancel") as Promise<void>,
  saveImage: (request: ImageSaveRequest) =>
    ipcRenderer.invoke("image:save", request) as Promise<string | null>,
  revealImage: (request: ImageSaveRequest) =>
    ipcRenderer.invoke("image:reveal", request) as Promise<void>,
  copyText: (text: string) =>
    ipcRenderer.invoke("clipboard:write", text) as Promise<void>,
  openExternal: (url) =>
    ipcRenderer.invoke("app:openExternal", url) as Promise<void>,
  onModelProgress: (callback: (progress: ModelProgress) => void) =>
    on("model:progress", callback),
  onGenerationProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => on("generation:progress", callback),
  onGenerationDone: (callback: (payload: GenerationDone) => void) =>
    on("generation:done", callback),
  onGenerationError: (callback: (error: GenerationError) => void) =>
    on("generation:error", callback),
};

contextBridge.exposeInMainWorld("picme", api);
