import type {
  BackendStatus,
  ImageBackend,
} from "./ImageBackend";

export class FakeBackend implements ImageBackend {
  async start(): Promise<void> {}

  async cancel(): Promise<void> {}

  async stop(): Promise<void> {}

  status(): BackendStatus {
    return { running: true, backend: "cpu", port: null };
  }
}
