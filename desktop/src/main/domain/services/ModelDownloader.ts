import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  createReadStream,
  createWriteStream,
  type WriteStream,
} from "node:fs";
import {
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from "node:fs/promises";
import { dirname } from "node:path";
import type { ModelStatus } from "../../../shared/types";
import { CancelledError } from "./errors";

export type DownloadProgress = {
  downloaded: number;
  total: number;
  percent: number;
  bytesPerSecond: number;
};

export type DownloadState = "downloading" | "verifying" | "ready";

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

export class ModelDownloader {
  private readonly partPath: string;
  private readonly markerPath: string;

  constructor(
    private readonly options: {
      path: string;
      url: string;
      size: number;
      sha256: string;
      fileName: string;
    },
  ) {
    this.partPath = `${options.path}.part`;
    this.markerPath = `${options.path}.verified`;
  }

  private get baseStatus(): ModelStatus {
    return {
      state: "missing",
      fileName: this.options.fileName,
      path: this.options.path,
      size: this.options.size,
      downloaded: 0,
    };
  }

  async status(): Promise<ModelStatus> {
    const final = await stat(this.options.path).catch(() => null);
    if (final) {
      if (final.size !== this.options.size) {
        return {
          ...this.baseStatus,
          state: "error",
          error: `Expected ${this.options.size} bytes, found ${final.size}.`,
        };
      }
      if (await this.isVerified()) {
        return {
          ...this.baseStatus,
          state: "ready",
          downloaded: this.options.size,
        };
      }
      const hash = await sha256File(this.options.path);
      if (hash !== this.options.sha256) {
        return {
          ...this.baseStatus,
          state: "error",
          error: "Model checksum mismatch.",
        };
      }
      await this.writeMarker();
      return {
        ...this.baseStatus,
        state: "ready",
        downloaded: this.options.size,
      };
    }

    const part = await stat(this.partPath).catch(() => null);
    return {
      ...this.baseStatus,
      downloaded: part?.size ?? 0,
    };
  }

  async download(
    onProgress: (progress: DownloadProgress) => void,
    onState: (state: DownloadState) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const current = await this.status();
    if (current.state === "ready") {
      onState("ready");
      return;
    }
    if (current.state === "error") {
      await rm(this.options.path, { force: true });
      await rm(this.partPath, { force: true });
      await rm(this.markerPath, { force: true });
    }

    await mkdir(dirname(this.options.path), { recursive: true });
    await this.assertDiskSpace();

    const part = await stat(this.partPath).catch(() => null);
    let start = part?.size ?? 0;
    if (start >= this.options.size) start = 0;

    const headers: Record<string, string> = {};
    if (start > 0) headers.Range = `bytes=${start}-`;

    const response = await fetch(this.options.url, {
      headers,
      signal,
      redirect: "follow",
    });

    if (!response.ok && response.status !== 416) {
      throw new Error(`Model download failed: HTTP ${response.status}.`);
    }

    const append = start > 0 && response.status === 206;
    const offset = append ? start : 0;
    let downloaded = offset;
    let stream: WriteStream | null = null;

    if (response.status !== 416) {
      stream = createWriteStream(this.partPath, {
        flags: append ? "a" : "w",
      });
    }

    onState("downloading");
    onProgress({
      downloaded,
      total: this.options.size,
      percent: Math.min(
        100,
        Math.round((downloaded / this.options.size) * 100),
      ),
      bytesPerSecond: 0,
    });

    let lastAt = Date.now();
    let lastBytes = downloaded;
    const emitProgress = (force = false) => {
      const now = Date.now();
      if (!force && now - lastAt < 250) return;
      const elapsed = now - lastAt;
      const speed =
        elapsed > 0 ? ((downloaded - lastBytes) * 1000) / elapsed : 0;
      lastAt = now;
      lastBytes = downloaded;
      onProgress({
        downloaded,
        total: this.options.size,
        percent: Math.min(
          100,
          Math.round((downloaded / this.options.size) * 100),
        ),
        bytesPerSecond: Math.max(0, speed),
      });
    };

    try {
      if (stream && response.body) {
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (signal.aborted) {
            throw new CancelledError();
          }
          downloaded += value.byteLength;
          if (!stream.write(Buffer.from(value))) {
            await once(stream, "drain");
          }
          emitProgress();
        }
        stream.end();
        await once(stream, "finish");
      }
    } catch (error) {
      stream?.destroy();
      if (signal.aborted) throw new CancelledError();
      throw error;
    }

    emitProgress(true);
    onState("verifying");
    const hash = await sha256File(this.partPath);
    if (hash !== this.options.sha256) {
      await rm(this.partPath, { force: true });
      throw new Error("Model checksum mismatch. The download will restart.");
    }

    await rename(this.partPath, this.options.path);
    await this.writeMarker();
    onState("ready");
  }

  private async isVerified(): Promise<boolean> {
    try {
      const raw = await readFile(this.markerPath, "utf8");
      const marker = JSON.parse(raw) as {
        sha256?: string;
        size?: number;
      };
      return (
        marker.sha256 === this.options.sha256 &&
        marker.size === this.options.size
      );
    } catch {
      return false;
    }
  }

  private async writeMarker(): Promise<void> {
    await writeFile(
      this.markerPath,
      JSON.stringify(
        {
          sha256: this.options.sha256,
          size: this.options.size,
          verifiedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
  }

  private async assertDiskSpace(): Promise<void> {
    try {
      const stats = await statfs(dirname(this.options.path));
      const free = Number(stats.bavail) * Number(stats.bsize);
      const needed = this.options.size + 500 * 1024 * 1024;
      if (free < needed) {
        throw new Error(
          `Not enough disk space: ${(free / 1024 ** 3).toFixed(1)} GB free, ${(needed / 1024 ** 3).toFixed(1)} GB needed.`,
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Not enough")) {
        throw error;
      }
    }
  }
}
