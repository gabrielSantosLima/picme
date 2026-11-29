import { useEffect, useState } from "react";
import type {
  AppInfo,
  GeneratedImage,
  GenerationParams,
  ModelProgress,
  PixelGenerationParams,
  PixelPackStatus,
} from "@shared/types";
import type { AssetType } from "@shared/pixelart/recipes";
import { inferAssetType } from "@shared/pixelart/heuristic";
import { ChatTranscript } from "./components/chat/ChatTranscript";
import { Composer } from "./components/chat/Composer";
import { EmptyState } from "./components/chat/EmptyState";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { SettingsDialog } from "./components/settings/SettingsDialog";
import { SetupScreen } from "./components/setup/SetupScreen";
import { useI18n } from "./hooks/useI18n";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { useSystemStatus } from "./hooks/useSystemStatus";
import { translate } from "./i18n";
import { useChatStore, type ChatMessage } from "./store/chatStore";
import { useGenerationStore } from "./store/generationStore";
import { useUiStore } from "./store/uiStore";

export default function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [modelProgress, setModelProgress] =
    useState<ModelProgress | null>(null);
  const [generating, setGenerating] = useState(false);
  const [assetType, setAssetType] = useState<
    AssetType | "none" | "auto"
  >("none");
  const [packStatus, setPackStatus] = useState<PixelPackStatus | null>(
    null,
  );
  const { status, error: statusError, refresh, setStatus } =
    useSystemStatus();
  const { t } = useI18n();
  const messages = useChatStore((state) => state.messages);
  const draft = useChatStore((state) => state.draft);
  const setDraft = useChatStore((state) => state.setDraft);
  const sessions = useChatStore((state) => state.sessions);
  const activeSessionId = useChatStore(
    (state) => state.activeSessionId,
  );
  const init = useChatStore((state) => state.init);
  const newChat = useChatStore((state) => state.newChat);
  const selectSession = useChatStore(
    (state) => state.selectSession,
  );
  const deleteSession = useChatStore(
    (state) => state.deleteSession,
  );
  const addUser = useChatStore((state) => state.addUser);
  const addGeneration = useChatStore(
    (state) => state.addGeneration,
  );
  const addPixelGeneration = useChatStore(
    (state) => state.addPixelGeneration,
  );
  const options = useGenerationStore((state) => state.options);
  const setOptions = useGenerationStore((state) => state.setOptions);
  const resetOptions = useGenerationStore((state) => state.reset);
  const settingsOpen = useUiStore((state) => state.settingsOpen);
  const setSettingsOpen = useUiStore(
    (state) => state.setSettingsOpen,
  );

  useSettingsSync();

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    let cancelled = false;
    window.picme
      .getAppInfo()
      .then((info) => {
        if (!cancelled) setAppInfo(info);
      })
      .catch((error) => console.error("app:info", error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    window.picme
      .getPixelPackStatus()
      .then(setPackStatus)
      .catch((error) => console.error("pixel:pack", error));

    const offProgress = window.picme.onPixelProgress((progress) => {
      useChatStore.getState().updateProgress(progress.jobId, progress);
    });
    const offDone = window.picme.onPixelDone(({ jobId, result }) => {
      useChatStore.getState().finishPixel(jobId, result);
      setGenerating(false);
    });
    const offError = window.picme.onPixelError((error) => {
      useChatStore.getState().failGeneration(
        error.jobId,
        error.cancelled
          ? translate(useUiStore.getState().locale, "chat.cancelled")
          : error.message,
        error.cancelled,
      );
      setGenerating(false);
    });
    const offPack = window.picme.onPixelPack(setPackStatus);

    return () => {
      offProgress();
      offDone();
      offError();
      offPack();
    };
  }, []);

  useEffect(() => {
    const offModel = window.picme.onModelProgress((progress) => {
      setModelProgress(progress);
      if (progress.state === "ready") {
        setStatus((current) =>
          current
            ? {
                ...current,
                model: {
                  ...current.model,
                  state: "ready",
                  downloaded: current.model.size,
                },
              }
            : current,
        );
        void refresh();
      }
    });

    const offProgress = window.picme.onGenerationProgress((progress) => {
      useChatStore
        .getState()
        .updateProgress(progress.jobId, progress);
    });

    const offDone = window.picme.onGenerationDone(({ jobId, image }) => {
      useChatStore.getState().finishGeneration(jobId, image);
      setGenerating(false);
    });

    const offError = window.picme.onGenerationError((error) => {
      const locale = useUiStore.getState().locale;
      useChatStore.getState().failGeneration(
        error.jobId,
        error.cancelled
          ? translate(locale, "chat.cancelled")
          : error.message,
        error.cancelled,
      );
      setGenerating(false);
    });

    return () => {
      offModel();
      offProgress();
      offDone();
      offError();
    };
  }, [refresh, setStatus]);

  const runGeneration = async (params: GenerationParams) => {
    if (generating || !activeSessionId) return;
    const jobId = crypto.randomUUID();
    addGeneration(jobId, t("chat.generating"), params);
    setGenerating(true);

    try {
      await window.picme.startGeneration(
        params,
        jobId,
        activeSessionId,
      );
    } catch (error) {
      useChatStore.getState().failGeneration(
        jobId,
        error instanceof Error ? error.message : String(error),
        false,
      );
      setGenerating(false);
    }
  };

  const runPixelGeneration = async (params: PixelGenerationParams) => {
    if (generating || !activeSessionId) return;
    const jobId = crypto.randomUUID();
    addPixelGeneration(jobId, t("chat.generating"), params);
    setGenerating(true);

    try {
      await window.picme.startPixelGeneration(
        params,
        jobId,
        activeSessionId,
      );
    } catch (error) {
      useChatStore.getState().failGeneration(
        jobId,
        error instanceof Error ? error.message : String(error),
        false,
      );
      setGenerating(false);
    }
  };

  const handleAssetTypeChange = (
    type: AssetType | "none" | "auto",
  ) => {
    setAssetType(type);
    if (type === "scene") {
      setOptions({ width: 768, height: 512 });
    } else {
      setOptions({ width: 512, height: 512 });
    }
  };

  const handleSend = () => {
    const text = draft.trim();
    if (!text || generating || !activeSessionId) return;
    const resolved =
      assetType === "auto"
        ? (inferAssetType(text) ?? "none")
        : assetType;
    addUser(text);
    if (resolved === "none") {
      void runGeneration({ ...options, prompt: text });
    } else {
      void runPixelGeneration({
        ...options,
        ...(resolved === "scene"
          ? { width: 768, height: 512 }
          : {}),
        prompt: text,
        assetType: resolved,
      });
    }
  };

  const handleCancel = () => {
    void window.picme.cancelGeneration();
  };

  const handleDownload = (image: GeneratedImage) => {
    void window.picme.saveImage({
      sessionId: image.sessionId,
      imageId: image.id,
    });
  };

  const handleRegenerate = (image: GeneratedImage) => {
    if (generating) return;
    if (image.assetType) {
      void runPixelGeneration({
        ...image.params,
        seed: -1,
        assetType: image.assetType,
      });
      return;
    }
    void runGeneration({ ...image.params, seed: -1 });
  };

  const handleCopySeed = (image: GeneratedImage) =>
    window.picme.copyText(String(image.seed));

  const handleReveal = (image: GeneratedImage) => {
    void window.picme.revealImage({
      sessionId: image.sessionId,
      imageId: image.id,
    });
  };

  const handleRetry = (message: ChatMessage) => {
    if (!message.params || generating) return;
    void runGeneration(message.params);
  };

  const handleDeleteSession = (id: string) => {
    if (!window.confirm(t("sidebar.deleteConfirm"))) return;
    void deleteSession(id);
  };

  const handleDownloadModel = () => {
    if (!status) return;
    setModelProgress({
      state: "downloading",
      downloaded: status.model.downloaded,
      total: status.model.size,
      percent:
        status.model.size > 0
          ? Math.round(
              (status.model.downloaded / status.model.size) * 100,
            )
          : 0,
      bytesPerSecond: 0,
    });
    void window.picme.downloadModel().catch((error) => {
      setModelProgress({
        state: "error",
        downloaded: status.model.downloaded,
        total: status.model.size,
        percent: 0,
        bytesPerSecond: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  };

  const handleRetryModel = () => {
    setModelProgress(null);
    handleDownloadModel();
  };

  const handleCancelModel = () => {
    void window.picme.cancelModelDownload();
    void refresh();
  };

  const ready = Boolean(
    status && (status.fake || status.model.state === "ready"),
  );
  const activeSession = sessions.find(
    (session) => session.id === activeSessionId,
  );

  return (
    <div className="relative flex h-screen overflow-hidden bg-ink text-zinc-100">
      <div className="app-glow pointer-events-none absolute inset-0" />
      <Sidebar
        appInfo={appInfo}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onNewChat={() => void newChat()}
        onSelectSession={(id) => void selectSession(id)}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <main className="relative flex min-w-0 flex-1 flex-col">
        <TopBar
          appInfo={appInfo}
          title={activeSession?.title}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        {ready ? (
          <>
            {messages.length === 0 ? (
              <EmptyState onPick={setDraft} />
            ) : (
              <ChatTranscript
                messages={messages}
                onDownload={handleDownload}
                onRegenerate={handleRegenerate}
                onCopySeed={handleCopySeed}
                onReveal={handleReveal}
                onRetry={handleRetry}
              />
            )}
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={handleSend}
              generating={generating}
              onCancel={handleCancel}
              options={options}
              onOptionsChange={setOptions}
              onResetOptions={resetOptions}
              assetType={assetType}
              onAssetTypeChange={handleAssetTypeChange}
              packStatus={packStatus}
              onDownloadPack={() => void window.picme.downloadPixelPack()}
            />
          </>
        ) : (
          <SetupScreen
            status={status}
            statusError={statusError}
            progress={modelProgress}
            onDownload={handleDownloadModel}
            onCancel={handleCancelModel}
            onRetry={handleRetryModel}
            onRefresh={() => void refresh()}
          />
        )}
      </main>
      {settingsOpen ? (
        <SettingsDialog
          appInfo={appInfo}
          systemStatus={status}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
