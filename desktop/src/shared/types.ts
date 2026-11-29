export type Channel = "development" | "beta" | "production";

import type { AssetType } from "./pixelart/recipes";


export type AppInfo = {
  name: string;
  version: string;
  channel: Channel;
  platform: string;
  arch: string;
  isPackaged: boolean;
};

export type Backend = "vulkan" | "cpu";

export type HardwareDevice = {
  name: string;
  description: string;
};

export type HardwareInfo = {
  backend: Backend;
  devices: HardwareDevice[];
  gpu?: string;
  cpu?: string;
};

export type ModelState =
  | "missing"
  | "downloading"
  | "verifying"
  | "ready"
  | "error";

export type ModelStatus = {
  state: ModelState;
  fileName: string;
  path: string;
  size: number;
  downloaded: number;
  error?: string;
};

export type SystemStatus = {
  fake: boolean;
  binary: {
    available: boolean;
    path: string;
    version: string;
  };
  hardware: HardwareInfo | null;
  model: ModelStatus;
};

export type GenerationParams = {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  seed: number;
  sampler: string;
};

export type GenerationOptions = Omit<GenerationParams, "prompt">;

export type GenerationProgress = {
  jobId: string;
  stage: string;
  step: number | null;
  totalSteps: number | null;
  elapsedMs: number;
  preview?: string;
};

export type GeneratedImage = {
  id: string;
  sessionId: string;
  filePath: string;
  url: string;
  width: number;
  height: number;
  seed: number;
  params: GenerationParams;
  assetType?: AssetType;
  elapsedMs: number;
  createdAt: number;
};

export type SessionMessage = {
  id: string;
  role: "user" | "assistant";
  kind: "text" | "generation" | "error";
  text: string;
  jobId?: string;
  image?: GeneratedImage;
  images?: GeneratedImage[];
  assetType?: AssetType;
  warnings?: string[];
  mode?: string;
  params?: GenerationParams;
  cancelled?: boolean;
};

export type Session = {
  id: string;
  title: string;
  messages: SessionMessage[];
  createdAt: number;
  updatedAt: number;
};

export type SessionSummary = {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  thumbnailUrl?: string;
};

export type AppSettings = {
  locale: "en" | "pt" | null;
  generation: GenerationOptions;
  lastSessionId: string | null;
};

export type AppPaths = {
  userData: string;
  logs: string;
  models: string;
  images: string;
  sessions: string;
  settings: string;
};

export type GenerationError = {
  jobId: string;
  message: string;
  cancelled: boolean;
};

export type GenerationDone = {
  jobId: string;
  image: GeneratedImage;
};

export type ModelProgress = {
  state: "downloading" | "verifying" | "ready" | "cancelled" | "error";
  downloaded: number;
  total: number;
  percent: number;
  bytesPerSecond: number;
  error?: string;
};

export type ImageSaveRequest = {
  sessionId: string;
  imageId: string;
};

export type UpdateMode = "auto" | "manual" | "disabled";

export type UpdateState =
  | "disabled"
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "up-to-date"
  | "error";

export type UpdateStatus = {
  mode: UpdateMode;
  state: UpdateState;
  currentVersion: string;
  availableVersion?: string;
  percent?: number;
  error?: string;
  releaseUrl: string;
};

export type PixelGenerationParams = GenerationParams & {
  assetType: AssetType;
};

export type PixelResult = {
  mode: string;
  images: GeneratedImage[];
  elapsedMs: number;
  warnings: string[];
};

export type PixelPackStatus = {
  state: "missing" | "downloading" | "ready" | "error";
  downloaded: number;
  total: number;
  percent: number;
  missing: string[];
  current?: string;
  error?: string;
};

export type PicmeApi = {
  getAppInfo: () => Promise<AppInfo>;
  getSystemStatus: () => Promise<SystemStatus>;
  downloadModel: () => Promise<void>;
  cancelModelDownload: () => Promise<void>;
  startGeneration: (
    params: GenerationParams,
    jobId: string,
    sessionId: string,
  ) => Promise<{ jobId: string }>;
  cancelGeneration: () => Promise<void>;
  listSessions: () => Promise<SessionSummary[]>;
  createSession: () => Promise<Session>;
  loadSession: (id: string) => Promise<Session | null>;
  saveSession: (session: Session) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (
    patch: Partial<AppSettings>,
  ) => Promise<AppSettings>;
  getPaths: () => Promise<AppPaths>;
  openLogsFolder: () => Promise<void>;
  openDataFolder: () => Promise<void>;
  copyDiagnostics: () => Promise<void>;
  saveImage: (request: ImageSaveRequest) => Promise<string | null>;
  readImage: (request: ImageSaveRequest) => Promise<Uint8Array>;
  saveExport: (
    fileName: string,
    data: Uint8Array,
  ) => Promise<string | null>;
  revealImage: (request: ImageSaveRequest) => Promise<void>;
  copyText: (text: string) => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  getUpdateStatus: () => Promise<UpdateStatus>;
  checkForUpdates: () => Promise<UpdateStatus>;
  downloadUpdate: () => Promise<UpdateStatus>;
  installUpdate: () => Promise<void>;
  startPixelGeneration: (
    params: PixelGenerationParams,
    jobId: string,
    sessionId: string,
  ) => Promise<{ jobId: string }>;
  cancelPixelGeneration: () => Promise<void>;
  getPixelPackStatus: () => Promise<PixelPackStatus>;
  downloadPixelPack: () => Promise<void>;
  cancelPixelPack: () => Promise<void>;
  onModelProgress: (callback: (progress: ModelProgress) => void) => () => void;
  onGenerationProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => () => void;
  onGenerationDone: (callback: (payload: GenerationDone) => void) => () => void;
  onGenerationError: (
    callback: (error: GenerationError) => void,
  ) => () => void;
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void;
  onPixelProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => () => void;
  onPixelDone: (
    callback: (payload: { jobId: string; result: PixelResult }) => void,
  ) => () => void;
  onPixelError: (
    callback: (error: GenerationError) => void,
  ) => () => void;
  onPixelPack: (
    callback: (status: PixelPackStatus) => void,
  ) => () => void;
};
