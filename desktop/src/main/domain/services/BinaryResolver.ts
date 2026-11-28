import { existsSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";

export class BinaryResolver {
  private readonly platformKey = `${process.platform}-${process.arch}`;

  get root(): string {
    return app.isPackaged
      ? join(process.resourcesPath, "bin")
      : join(app.getAppPath(), "resources", "bin", this.platformKey);
  }

  get serverPath(): string {
    return join(
      this.root,
      process.platform === "win32" ? "sd-server.exe" : "sd-server",
    );
  }

  get available(): boolean {
    return existsSync(this.serverPath);
  }
}
