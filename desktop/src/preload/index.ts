import { contextBridge, ipcRenderer } from "electron";
import type { AppInfo, PicmeApi } from "../shared/types";

const api: PicmeApi = {
  getAppInfo: () => ipcRenderer.invoke("app:info") as Promise<AppInfo>,
  openExternal: (url) =>
    ipcRenderer.invoke("app:openExternal", url) as Promise<void>,
};

contextBridge.exposeInMainWorld("picme", api);
