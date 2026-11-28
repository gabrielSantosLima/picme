import { useEffect, useState } from "react";
import type { AppInfo } from "@shared/types";
import { ChatTranscript } from "./components/chat/ChatTranscript";
import { Composer } from "./components/chat/Composer";
import { EmptyState } from "./components/chat/EmptyState";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { SettingsDialog } from "./components/settings/SettingsDialog";
import { useI18n } from "./hooks/useI18n";
import { useChatStore } from "./store/chatStore";
import { useUiStore } from "./store/uiStore";

export default function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const { t } = useI18n();
  const messages = useChatStore((state) => state.messages);
  const draft = useChatStore((state) => state.draft);
  const setDraft = useChatStore((state) => state.setDraft);
  const send = useChatStore((state) => state.send);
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

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    send(text, t("chat.placeholderReply"));
  };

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
        {messages.length === 0 ? (
          <EmptyState onPick={setDraft} />
        ) : (
          <ChatTranscript messages={messages} />
        )}
        <Composer value={draft} onChange={setDraft} onSend={handleSend} />
      </main>
      {settingsOpen ? (
        <SettingsDialog
          appInfo={appInfo}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
