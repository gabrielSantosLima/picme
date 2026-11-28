import type {
  Backend,
  GenerationParams,
} from "../../../shared/types";

export type BackendProgress = {
  stage: string;
  step: number | null;
  totalSteps: number | null;
  elapsedMs: number;
};

export type BackendResult = {
  png: Buffer;
  seed: number;
};

export type BackendStatus = {
  running: boolean;
  backend: Backend;
  port: number | null;
};

export type ImageBackend = {
  start: () => Promise<void>;
  generate: (
    params: GenerationParams,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ) => Promise<BackendResult>;
  cancel: () => Promise<void>;
  stop: () => Promise<void>;
  status: () => BackendStatus;
};
