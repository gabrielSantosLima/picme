import type { SystemStatus } from "../../../shared/types";
import type { BinaryResolver } from "../services/BinaryResolver";
import type { HardwareProbe } from "../services/HardwareProbe";
import type { ModelDownloader } from "../services/ModelDownloader";
import { SD_COMMIT } from "../services/modelManifest";

export class GetSystemStatus {
  constructor(
    private readonly deps: {
      binaryResolver: BinaryResolver;
      hardwareProbe: HardwareProbe;
      modelDownloader: ModelDownloader;
      fake: boolean;
    },
  ) {}

  async execute(): Promise<SystemStatus> {
    const binary = {
      available: this.deps.binaryResolver.available,
      path: this.deps.binaryResolver.serverPath,
      version: SD_COMMIT,
    };

    let hardware = null;
    if (binary.available) {
      try {
        hardware = await this.deps.hardwareProbe.probe(binary.path);
      } catch {
        hardware = null;
      }
    }

    const model = this.deps.fake
      ? {
          state: "ready" as const,
          fileName: "fake-backend",
          path: "",
          size: 0,
          downloaded: 0,
        }
      : await this.deps.modelDownloader.status();

    return {
      fake: this.deps.fake,
      binary,
      hardware,
      model,
    };
  }
}
