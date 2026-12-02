import {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  shell,
} from "electron";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import log from "electron-log/main";
import type { AppInfo } from "../shared/types";
import { CHANNELS, resolveChannel } from "./channels";
import { GenerationController } from "./controllers/GenerationController";
import { ModelController } from "./controllers/ModelController";
import { PixelController, type PixelPack } from "./controllers/PixelController";
import { SessionController } from "./controllers/SessionController";
import { SettingsController } from "./controllers/SettingsController";
import { SystemController } from "./controllers/SystemController";
import { UpdateController } from "./controllers/UpdateController";
import { BinaryResolver } from "./domain/services/BinaryResolver";
import { FakeBackend } from "./domain/services/FakeBackend";
import { FAKE_PNG_BASE64 } from "./domain/services/fakeImage";
import { HardwareProbe } from "./domain/services/HardwareProbe";
import { ImageStore } from "./domain/services/ImageStore";
import { ModelDownloader } from "./domain/services/ModelDownloader";
import {
  PixelPackDownloader,
  createPixelPackItems,
} from "./domain/services/PixelPackDownloader";
import {
  PIXEL_PACK_ITEMS,
  PIXEL_PACK_SIZE,
  pixelPackDir,
  pixelPackPaths,
} from "./domain/services/pixelPackManifest";
import { SessionStore } from "./domain/services/SessionStore";
import { SettingsStore } from "./domain/services/SettingsStore";
import { StableDiffusionBackend } from "./domain/services/StableDiffusionBackend";
import { UpdateService, type UpdaterAdapter } from "./domain/services/UpdateService";
import {
  resolveUpdateEnvironment,
  resolveUpdateMode,
} from "./domain/services/updateCapability";
import { MODEL } from "./domain/services/modelManifest";
import { DownloadModel } from "./domain/useCases/DownloadModel";
import { GenerateImage } from "./domain/useCases/GenerateImage";
import { GeneratePixelArt } from "./domain/useCases/GeneratePixelArt";
import { GetSystemStatus } from "./domain/useCases/GetSystemStatus";
import { registerDomainIpc } from "./ipc";
import { registerImageProtocol } from "./protocol";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "picme",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

function readPackageChannel(): string | undefined {
  try {
    const raw = readFileSync(join(app.getAppPath(), "package.json"), "utf8");
    return (JSON.parse(raw) as { channel?: string }).channel;
  } catch {
    return undefined;
  }
}

const channel = resolveChannel({
  requested: process.env.PICME_CHANNEL,
  isPackaged: app.isPackaged,
  packageChannel: readPackageChannel(),
});
const channelConfig = CHANNELS[channel];
const RELEASE_URL = "https://github.com/gabrielSantosLima/picme/releases";

async function createUpdaterAdapter(): Promise<UpdaterAdapter | undefined> {
  try {
    const { autoUpdater } = await import("electron-updater");
    autoUpdater.logger = log;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    return autoUpdater as unknown as UpdaterAdapter;
  } catch (error) {
    log.error("update:init", error);
    return undefined;
  }
}

app.setName(channelConfig.name);
app.setPath("userData", join(app.getPath("appData"), channelConfig.userData));

log.transports.file.level = "info";
log.info(`Starting ${channelConfig.name} ${app.getVersion()} (${channel})`);

process.on("uncaughtException", (error) => log.error("uncaughtException", error));
process.on("unhandledRejection", (reason) => log.error("unhandledRejection", reason));

let mainWindow: BrowserWindow | null = null;

function emit(channelName: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channelName, payload);
  }
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: "#0b0d12",
    title: channelConfig.name,
    autoHideMenuBar: true,
    icon: app.isPackaged
      ? undefined
      : join(app.getAppPath(), "assets", channelConfig.icon),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });
  window.webContents.on("did-finish-load", () => log.info("renderer ready"));
  window.webContents.on(
    "did-fail-load",
    (_event, code, description, url) =>
      log.error("did-fail-load", code, description, url),
  );

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault();
  });

  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) {
    void window.loadURL(devUrl).catch((error) => log.error("loadURL", error));
  } else {
    void window
      .loadFile(join(__dirname, "../renderer/index.html"))
      .catch((error) => log.error("loadFile", error));
  }

  return window;
}

function registerAppIpc(): void {
  ipcMain.handle("app:info", (): AppInfo => {
    log.info("app:info requested");
    return {
      name: app.getName(),
      version: app.getVersion(),
      channel,
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
    };
  });

  ipcMain.handle("app:openExternal", async (_event, url: unknown) => {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId(channelConfig.appUserModelId);
    registerAppIpc();

    const updateMode = resolveUpdateMode(
      resolveUpdateEnvironment({
        platform: process.platform,
        isPackaged: app.isPackaged,
        channel,
        env: process.env,
      }),
    );
    const updateService = new UpdateService({
      mode: updateMode,
      currentVersion: app.getVersion(),
      releaseUrl: RELEASE_URL,
      updater:
        updateMode === "auto" ? await createUpdaterAdapter() : undefined,
      onChange: (status) => {
        log.info(
          "update:status",
          status.state,
          status.availableVersion ?? "",
        );
        emit("update:status", status);
      },
    });
    const updateController = new UpdateController(updateService);

    const userData = app.getPath("userData");
    const fake = process.env.PICME_FAKE_BACKEND === "1";
    const modelPath = join(
      userData,
      "models",
      "checkpoints",
      MODEL.fileName,
    );
    const binaryResolver = new BinaryResolver();
    const hardwareProbe = new HardwareProbe();
    const images = new ImageStore(join(userData, "images"));
    const sessions = new SessionStore(join(userData, "sessions"));
    const settings = new SettingsStore(join(userData, "settings.json"));
    const modelDownloader = new ModelDownloader({
      path: modelPath,
      url: MODEL.url,
      size: MODEL.size,
      sha256: MODEL.sha256,
      fileName: MODEL.fileName,
    });
    const packRoot =
      process.env.PICME_PIXEL_PACK_DIR ??
      pixelPackDir(join(userData, "models"));
    const packPaths = pixelPackPaths(packRoot);
    const backend = fake
      ? new FakeBackend()
      : new StableDiffusionBackend({
          binaryResolver,
          hardwareProbe,
          modelPath,
          modelDirs: [join(userData, "models"), packRoot],
          outputDir: join(userData, "server-output"),
          log,
        });

    const pack = new PixelPackDownloader(
      createPixelPackItems(
        PIXEL_PACK_ITEMS.map(
          (item) =>
            new ModelDownloader({
              path: join(packRoot, item.fileName),
              url: item.url,
              size: item.size,
              sha256: item.sha256,
              fileName: item.fileName,
            }),
        ),
      ),
    );
    const generatePixelArt = new GeneratePixelArt({
      backend,
      runDgl: (script, outputDir, onProgress, signal) => {
        if (backend instanceof StableDiffusionBackend) {
          return backend.runDgl(script, outputDir, onProgress, signal);
        }
        const png = Buffer.from(FAKE_PNG_BASE64, "base64");
        return Promise.resolve({
          frames: [png, png],
          elapsedMs: 50,
        });
      },
      images,
      models: {
        weights: modelPath,
        motion: packPaths.motion,
        lora: packPaths.lora,
        sdxl: packPaths.sdxl,
        xlLora: packPaths.xlLora,
        clipVision: packPaths.clipVision,
        ipAdapter: packPaths.ipAdapter,
        control: packPaths.control,
        posesDir: packPaths.poses,
      },
      outputRoot: join(userData, "server-output"),
    });

    const getSystemStatus = new GetSystemStatus({
      binaryResolver,
      hardwareProbe,
      modelDownloader,
      fake,
    });
    const downloadModel = new DownloadModel(modelDownloader);
    const generateImage = new GenerateImage({ backend, images });

    const systemController = new SystemController({
      getSystemStatus,
      images,
    });
    const modelController = new ModelController({
      downloadModel,
      send: emit,
    });
    const generationController = new GenerationController({
      generateImage,
      send: emit,
    });
    const sessionController = new SessionController({
      sessions,
      images,
    });
    const settingsController = new SettingsController(settings);
    const pixelPack: PixelPack = fake
      ? {
          status: async () => ({
            state: "ready",
            downloaded: PIXEL_PACK_SIZE,
            total: PIXEL_PACK_SIZE,
            percent: 100,
            missing: [],
          }),
          download: async () => undefined,
        }
      : pack;
    const pixelController = new PixelController({
      generatePixelArt,
      pack: pixelPack,
      send: emit,
    });

    registerDomainIpc({
      system: systemController,
      model: modelController,
      generation: generationController,
      sessions: sessionController,
      settings: settingsController,
      updates: updateController,
      pixels: pixelController,
    });
    registerImageProtocol(images);

    mainWindow = createWindow();

    if (updateMode === "auto") {
      const timer = setTimeout(() => {
        void updateService.check();
      }, 8000);
      timer.unref();
    }

    app.on("before-quit", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.session.flushStorageData();
      }
      void backend.stop();
    });
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow();
      }
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
