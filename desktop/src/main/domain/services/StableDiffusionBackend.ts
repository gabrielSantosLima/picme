import { randomBytes } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:net";
import type {
  Backend,
  GenerationParams,
} from "../../../shared/types";
import { BinaryResolver } from "./BinaryResolver";
import { HardwareProbe } from "./HardwareProbe";
import { SdServerClient } from "./SdServerClient";
import { DglRunner, type DglRunResult } from "./DglRunner";
import {
  BinaryMissingError,
  CancelledError,
  SdHttpError,
} from "./errors";
import type {
  BackendProgress,
  BackendResult,
  BackendStatus,
  ImageBackend,
} from "./ImageBackend";

type Logger = {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (typeof address !== "object" || !address) {
        server.close();
        reject(new Error("Could not allocate a local port."));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}

export class StableDiffusionBackend implements ImageBackend {
  private child: ChildProcess | null = null;
  private client: SdServerClient | null = null;
  private port: number | null = null;
  private apiKey: string | null = null;
  private backend: Backend = "cpu";
  private backendDevice = "cpu";
  private previewMode: "none" | "proj" | "tae" | "vae" = "none";
  private running = false;
  private stopping = false;
  private activeJobId: string | null = null;
  private lastPreviewAt = 0;
  private readonly logs: string[] = [];

  constructor(
    private readonly options: {
      binaryResolver: BinaryResolver;
      hardwareProbe: HardwareProbe;
      modelPath: string;
      modelDirs?: string[];
      outputDir: string;
      log: Logger;
    },
  ) {}

  async start(): Promise<void> {
    if (this.running) return;

    const binaryPath = this.options.binaryResolver.serverPath;
    if (!this.options.binaryResolver.available) {
      throw new BinaryMissingError();
    }

    const hardware = await this.options.hardwareProbe.probe(binaryPath);
    this.backend = hardware.backend;
    this.backendDevice =
      hardware.backend === "vulkan"
        ? (hardware.devices.find((device) =>
            device.name.toLowerCase().startsWith("vulkan"),
          )?.name ?? "vulkan0")
        : "cpu";

    this.port = await getFreePort();
    this.apiKey = randomBytes(24).toString("hex");
    await mkdir(this.options.outputDir, { recursive: true });

    const args = [
      "-m",
      this.options.modelPath,
      "--listen-ip",
      "127.0.0.1",
      "--listen-port",
      String(this.port),
      "--backend",
      this.backendDevice,
      "--api-key",
      this.apiKey,
      "--no-media-view",
      "--output-dir",
      this.options.outputDir,
      ...(this.options.modelDirs ?? []).flatMap((dir) => [
        "--model-dir",
        dir,
      ]),
      "--log-level",
      "info",
    ];

    this.options.log.info(
      `Starting sd-server (${this.backend}, port ${this.port})`,
    );

    const child = spawn(binaryPath, args, {
      cwd: this.options.outputDir,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.child = child;

    const collect = (chunk: Buffer) => {
      for (const raw of chunk.toString().split(/[\r\n]+/)) {
        const text = raw.trim();
        if (!text || text.startsWith("|") || text.includes("[K")) {
          continue;
        }
        this.logs.push(text);
        if (this.logs.length > 40) this.logs.shift();
        this.options.log.info(`[sd-server] ${text}`);
      }
    };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    child.on("exit", (code, signal) => {
      this.options.log.warn(
        `sd-server exited (code ${String(code)}, signal ${String(signal)})`,
      );
      this.running = false;
      this.client = null;
      this.child = null;
      this.port = null;
    });

    this.client = new SdServerClient({
      baseUrl: `http://127.0.0.1:${this.port}`,
      apiKey: this.apiKey,
    });

    try {
      await this.waitForReady();
      this.running = true;
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  private async waitForReady(): Promise<void> {
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      if (this.child?.exitCode !== null) {
        throw new Error(
          `sd-server exited before becoming ready.\n${this.logs.slice(-8).join("\n")}`,
        );
      }
      try {
        const capabilities = (await this.client?.capabilities()) as
          | { preview_modes?: string[] }
          | undefined;
        const modes = capabilities?.preview_modes ?? [];
        this.previewMode = modes.includes("proj") ? "proj" : "none";
        this.options.log.info(
          `sd-server is ready (preview ${this.previewMode})`,
        );
        return;
      } catch {
        await delay(1000);
      }
    }
    throw new Error(
      `sd-server did not become ready in time.\n${this.logs.slice(-8).join("\n")}`,
    );
  }

  private async submit(params: GenerationParams): Promise<string> {
    const client = this.client;
    if (!client) throw new Error("sd-server is not running.");

    const body = {
      prompt: params.prompt,
      negative_prompt: params.negativePrompt,
      width: params.width,
      height: params.height,
      seed: params.seed,
      batch_count: 1,
      sample_params: {
        scheduler: "discrete",
        sample_method: params.sampler || "euler_a",
        sample_steps: params.steps,
        guidance: { txt_cfg: params.cfgScale },
      },
      preview: this.previewMode,
      preview_interval: 1,
      output_format: "png",
      embed_image_metadata: true,
    };

    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      try {
        const job = await client.submit(body);
        return job.id;
      } catch (error) {
        if (error instanceof SdHttpError && error.status === 503) {
          await delay(2000);
          continue;
        }
        throw error;
      }
    }
    throw new Error("The model is not ready on sd-server.");
  }

  async generate(
    params: GenerationParams,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<BackendResult> {
    await this.start();
    const client = this.client;
    if (!client) throw new Error("sd-server is not running.");

    const jobId = await this.submit(params);
    this.activeJobId = jobId;
    this.lastPreviewAt = 0;
    const started = Date.now();

    try {
      while (Date.now() - started < 10 * 60_000) {
        if (signal.aborted) {
          await this.cancel();
          throw new CancelledError();
        }

        const job = await client.job(jobId);

        if (job.status === "completed") {
          const base64 = job.result?.images?.[0]?.b64_json;
          if (!base64) {
            throw new Error("sd-server returned no image.");
          }
          return {
            png: Buffer.from(base64, "base64"),
            seed: job.result?.seed ?? params.seed,
            elapsedMs: Date.now() - started,
          };
        }
        if (job.status === "failed") {
          throw new Error(job.error?.message ?? "Generation failed.");
        }
        if (job.status === "cancelled") {
          throw new CancelledError();
        }

        const now = Date.now();
        const preview =
          job.preview?.b64_json && now - this.lastPreviewAt > 700
            ? `data:image/png;base64,${job.preview.b64_json}`
            : undefined;
        if (preview) this.lastPreviewAt = now;

        onProgress({
          stage: job.progress?.stage ?? "working",
          step: job.progress?.completed ?? null,
          totalSteps: job.progress?.total ?? null,
          elapsedMs: job.progress?.elapsed_ms ?? 0,
          ...(preview ? { preview } : {}),
        });
        await delay(300);
      }
      throw new Error("Generation timed out.");
    } finally {
      this.activeJobId = null;
    }
  }

  async runDgl(
    script: string,
    outputDir: string,
    onProgress: (progress: BackendProgress) => void,
    signal: AbortSignal,
  ): Promise<DglRunResult> {
    await this.start();
    const client = this.client;
    if (!client) throw new Error("sd-server is not running.");
    return new DglRunner({ client }).run(
      script,
      outputDir,
      onProgress,
      signal,
    );
  }

  async cancel(): Promise<void> {
    const jobId = this.activeJobId;
    this.activeJobId = null;
    if (!jobId || !this.client) return;
    try {
      await this.client.cancel(jobId);
    } catch (error) {
      this.options.log.warn("Cancel request failed", error);
    }
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.running = false;
    this.client = null;
    this.port = null;

    const child = this.child;
    this.child = null;
    if (!child) {
      this.stopping = false;
      return;
    }

    child.kill();
    if (child.exitCode === null) {
      await Promise.race([once(child, "exit"), delay(3000)]);
    }
    if (child.exitCode === null) {
      if (process.platform === "win32" && child.pid) {
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        });
      } else {
        child.kill("SIGKILL");
      }
    }
    this.stopping = false;
  }

  status(): BackendStatus {
    return {
      running: this.running,
      backend: this.backend,
      port: this.port,
    };
  }
}
