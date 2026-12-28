import type { Backend } from "../../../shared/types";

export type BackendProgress = {
  stage: string;
  step: number | null;
  totalSteps: number | null;
  elapsedMs: number;
  preview?: string;
};

export type BackendStatus = {
  running: boolean;
  backend: Backend;
  port: number | null;
};

export type ImageBackend = {
  start: () => Promise<void>;
  cancel: () => Promise<void>;
  stop: () => Promise<void>;
  status: () => BackendStatus;
};
