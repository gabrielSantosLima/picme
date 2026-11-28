export type Channel = "development" | "beta" | "production";

export type AppInfo = {
  name: string;
  version: string;
  channel: Channel;
  platform: string;
  arch: string;
  isPackaged: boolean;
};

export type PicmeApi = {
  getAppInfo: () => Promise<AppInfo>;
  openExternal: (url: string) => Promise<void>;
};
