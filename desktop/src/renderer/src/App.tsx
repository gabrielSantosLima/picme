import { useEffect, useState } from "react";
import type {
  AppInfo,
  GeneratedImage,
  ModelProgress,
} from "@shared/types";
import { ChatTranscript } from "./components/chat/ChatTranscript";
import { Composer } from "./components/chat/Composer";
import { EmptyState } from "./components/chat/EmptyState";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { SettingsDialog } from "./components/settings/SettingsDialog";
import { SetupScreen } from "./components/setup/SetupScreen";
import { useI18n } from "./hooks/useI18n";
import { useSystemStatus } from "./hooks/useSystemStatus";
import { translate } from "./i18n";
import { useChatStore } from "./store/chatStore";
import { useUiStore } from "./store/uiStore";

const DEFAULT_PARAMS = {
  negativePrompt: "",
  width: 512,
  height: 512,
  steps: 20,
  cfgScale: 7,
  seed: -1,
  sampler: "euler_a",
};

export default function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [modelProgress, setModelProgress] =
    useState<ModelProgress | null>(null);
  const [generating, setGenerating] = useState(false);
  const { status, error: statusError, refresh, setStatus } =
    useSystemStatus();
  const { t } = useI18n();
  const messages = useChatStore((state) => state.messages);
  const draft = useChatStore((state) => state.draft);
  const setDraft = useChatStore((state) => state.setDraft);
  const addUser = useChatStore((state) => state.addUser);
  const addGeneration = useChatStore((state) => state.addGeneration);
  const newChat = useChatStore((state) => state.newChat);
  const settingsOpen = useUiStore((state) => state.settingsOpen);
  const setSettingsOpen = useUiStore((state) => state.setSettingsOpen);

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
        .updateGeneration(progress.jobId, { progress });
    });

    const offDone = window.picme.onGenerationDone(({ jobId, image }) => {
      useChatStore.getState().updateGeneration(jobId, {
        kind: "generation",
        image,
        progress: undefined,
        text: "",
      });
      setGenerating(false);
    });

    const offError = window.picme.onGenerationError((error) => {
      const locale = useUiStore.getState().locale;
      useChatStore.getState().updateGeneration(error.jobId, {
        kind: error.cancelled ? "text" : "error",
        text: error.cancelled
          ? translate(locale, "chat.cancelled")
          : error.message,
        progress: undefined,
      });
      setGenerating(false);
    });

    return () => {
      offModel();
      offProgress();
      offDone();
      offError();
    };
  }, [refresh, setStatus]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || generating) return;

    const jobId = crypto.randomUUID();
    addUser(text);
    addGeneration(jobId, t("chat.generating"));
    setGenerating(true);

    try {
      await window.picme.startGeneration(
        { ...DEFAULT_PARAMS, prompt: text },
        jobId,
      );
    } catch (error) {
      useChatStore.getState().updateGeneration(jobId, {
        kind: "error",
        text: error instanceof Error ? error.message : String(error),
        progress: undefined,
      });
      setGenerating(false);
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

  return (
    <div className="relative flex h-screen overflow-hidden bg-ink text-zinc-100">
      <div className="app-glow pointer-events-none absolute inset-0" />
      <Sidebar
        appInfo={appInfo}
        onNewChat={newChat}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <main className="relative flex min-w-0 flex-1 flex-col">
        <TopBar
          appInfo={appInfo}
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
              />
            )}
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={handleSend}
              generating={generating}
              onCancel={handleCancel}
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
