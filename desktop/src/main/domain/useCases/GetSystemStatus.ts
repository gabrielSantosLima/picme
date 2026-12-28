import type {
  ModelStatus,
  SystemStatus,
} from "../../../shared/types";
import type { BinaryResolver } from "../services/BinaryResolver";
import type { HardwareProbe } from "../services/HardwareProbe";
import type { PixelPackSource } from "../services/PixelPackDownloader";
import { SD_COMMIT } from "../services/modelManifest";

export class GetSystemStatus {
  constructor(
    private readonly deps: {
      binaryResolver: BinaryResolver;
      hardwareProbe: HardwareProbe;
      pack: PixelPackSource;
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

    let model: ModelStatus;
    if (this.deps.fake) {
      model = {
        state: "ready",
        fileName: "fake-backend",
        path: "",
        size: 0,
        downloaded: 0,
      };
    } else {
      const status = await this.deps.pack.status();
      model = {
        state:
          status.state === "ready"
            ? "ready"
            : status.state === "error"
              ? "error"
              : status.state === "downloading"
                ? "downloading"
                : "missing",
        fileName: "SDXL SpriteShaper + pixel-art-xl",
        path: "",
        size: status.total,
        downloaded: status.downloaded,
        ...(status.error ? { error: status.error } : {}),
      };
    }

    return {
      fake: this.deps.fake,
      binary,
      hardware,
      model,
    };
  }
}
