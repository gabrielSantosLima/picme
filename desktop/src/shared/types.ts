export type Channel = "development" | "beta" | "production";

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
  elapsedMs: number;
  createdAt: number;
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

export type PicmeApi = {
  getAppInfo: () => Promise<AppInfo>;
  getSystemStatus: () => Promise<SystemStatus>;
  downloadModel: () => Promise<void>;
  cancelModelDownload: () => Promise<void>;
  startGeneration: (
    params: GenerationParams,
    jobId: string,
  ) => Promise<{ jobId: string }>;
  cancelGeneration: () => Promise<void>;
  saveImage: (request: ImageSaveRequest) => Promise<string | null>;
  revealImage: (request: ImageSaveRequest) => Promise<void>;
  copyText: (text: string) => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  onModelProgress: (callback: (progress: ModelProgress) => void) => () => void;
  onGenerationProgress: (
    callback: (progress: GenerationProgress) => void,
  ) => () => void;
  onGenerationDone: (callback: (payload: GenerationDone) => void) => () => void;
  onGenerationError: (
    callback: (error: GenerationError) => void,
  ) => () => void;
};
