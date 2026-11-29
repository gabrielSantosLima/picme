import type {
  GeneratedImage,
  GenerationParams,
  GenerationProgress,
  PixelGenerationParams,
  PixelResult,
  Session,
  SessionMessage,
  SessionSummary,
} from "@shared/types";
import { create } from "zustand";
import { translate } from "../i18n";
import { useUiStore } from "./uiStore";

export type ChatMessage = SessionMessage & {
  progress?: GenerationProgress;
};

type ChatState = {
  sessions: SessionSummary[];
  activeSessionId: string | null;
  activeCreatedAt: number | null;
  messages: ChatMessage[];
  draft: string;
  initialized: boolean;
  init: () => Promise<void>;
  createSession: () => Promise<void>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  newChat: () => Promise<void>;
  setDraft: (draft: string) => void;
  addUser: (text: string) => string;
  addGeneration: (
    jobId: string,
    text: string,
    params: GenerationParams,
  ) => string;
  addPixelGeneration: (
    jobId: string,
    text: string,
    params: PixelGenerationParams,
  ) => string;
  updateProgress: (
    jobId: string,
    progress: GenerationProgress,
  ) => void;
  finishGeneration: (
    jobId: string,
    image: GeneratedImage,
  ) => void;
  finishPixel: (jobId: string, result: PixelResult) => void;
  failGeneration: (
    jobId: string,
    message: string,
    cancelled: boolean,
  ) => void;
};

function messageId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function titleFromText(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 56 ? `${clean.slice(0, 56)}…` : clean;
}

function summaryOf(session: Session): SessionSummary {
  const lastImage = [...session.messages]
    .reverse()
    .find((message) => message.image)?.image;
  return {
    id: session.id,
    title: session.title || "New chat",
    updatedAt: session.updatedAt,
    messageCount: session.messages.length,
    thumbnailUrl: lastImage?.url,
  };
}

function toSessionMessages(
  messages: ChatMessage[],
): SessionMessage[] {
  return messages.map(({ progress: _progress, ...message }) => message);
}

function normalizeMessages(
  messages: SessionMessage[],
): ChatMessage[] {
  const locale = useUiStore.getState().locale;
  return messages.map((message) =>
    message.kind === "generation" && !message.image
      ? {
          ...message,
          kind: "error",
          cancelled: true,
          text: translate(locale, "chat.interrupted"),
        }
      : message,
  );
}

export const useChatStore = create<ChatState>((set, get) => {
  let writeChain = Promise.resolve();

  const saveNow = async (): Promise<void> => {
    const state = get();
    if (!state.activeSessionId || state.activeCreatedAt === null) return;

    const title =
      state.sessions.find(
        (session) => session.id === state.activeSessionId,
      )?.title ?? "New chat";
    const session: Session = {
      id: state.activeSessionId,
      title,
      messages: toSessionMessages(state.messages),
      createdAt: state.activeCreatedAt,
      updatedAt: Date.now(),
    };

    try {
      await window.picme.saveSession(session);
      const summary = summaryOf(session);
      set((current) => ({
        sessions: [
          summary,
          ...current.sessions.filter(
            (item) => item.id !== summary.id,
          ),
        ],
      }));
    } catch (error) {
      console.error("saveSession", error);
    }
  };

  const enqueueSave = (): Promise<void> => {
    writeChain = writeChain.then(saveNow).catch((error) => {
      console.error("saveSession", error);
    });
    return writeChain;
  };

  const flushSave = (): Promise<void> => enqueueSave();

  return {
    sessions: [],
    activeSessionId: null,
    activeCreatedAt: null,
    messages: [],
    draft: "",
    initialized: false,

    init: async () => {
      if (get().initialized) return;
      set({ initialized: true });
      try {
        const [summaries, settings] = await Promise.all([
          window.picme.listSessions(),
          window.picme.getSettings(),
        ]);

        const preferred =
          summaries.find(
            (session) => session.id === settings.lastSessionId,
          ) ?? summaries[0];

        if (preferred) {
          const session = await window.picme.loadSession(
            preferred.id,
          );
          if (session) {
            set({
              sessions: summaries,
              activeSessionId: session.id,
              activeCreatedAt: session.createdAt,
              messages: normalizeMessages(session.messages),
            });
            void window.picme.saveSettings({
              lastSessionId: session.id,
            });
            return;
          }
        }

        const session = await window.picme.createSession();
        set({
          sessions: [summaryOf(session), ...summaries],
          activeSessionId: session.id,
          activeCreatedAt: session.createdAt,
          messages: [],
        });
        void window.picme.saveSettings({
          lastSessionId: session.id,
        });
      } catch (error) {
        console.error("init sessions", error);
        set({ initialized: false });
      }
    },

    createSession: async () => {
      await flushSave();
      const session = await window.picme.createSession();
      set((state) => ({
        sessions: [summaryOf(session), ...state.sessions],
        activeSessionId: session.id,
        activeCreatedAt: session.createdAt,
        messages: [],
        draft: "",
      }));
      void window.picme.saveSettings({
        lastSessionId: session.id,
      });
    },

    selectSession: async (id) => {
      if (id === get().activeSessionId) return;
      await flushSave();
      const session = await window.picme.loadSession(id);
      if (!session) return;
      set((state) => ({
        sessions: state.sessions.map((item) =>
          item.id === session.id ? summaryOf(session) : item,
        ),
        activeSessionId: session.id,
        activeCreatedAt: session.createdAt,
        messages: normalizeMessages(session.messages),
        draft: "",
      }));
      void window.picme.saveSettings({ lastSessionId: session.id });
    },

    deleteSession: async (id) => {
      await flushSave();
      await window.picme.deleteSession(id);
      const remaining = get().sessions.filter(
        (session) => session.id !== id,
      );
      const wasActive = get().activeSessionId === id;
      set({
        sessions: remaining,
        ...(wasActive
          ? {
              activeSessionId: null,
              activeCreatedAt: null,
              messages: [],
              draft: "",
            }
          : {}),
      });
      if (wasActive) {
        if (remaining.length) {
          await get().selectSession(remaining[0].id);
        } else {
          await get().createSession();
        }
      }
    },

    newChat: () => get().createSession(),

    setDraft: (draft) => set({ draft }),

    addUser: (text) => {
      const state = get();
      const id = messageId();
      const firstUser = !state.messages.some(
        (message) => message.role === "user",
      );
      const title = firstUser ? titleFromText(text) : null;
      set({
        messages: [
          ...state.messages,
          { id, role: "user", kind: "text", text },
        ],
        draft: "",
        ...(title
          ? {
              sessions: state.sessions.map((session) =>
                session.id === state.activeSessionId
                  ? { ...session, title, updatedAt: Date.now() }
                  : session,
              ),
            }
          : {}),
      });
      void enqueueSave();
      return id;
    },

    addGeneration: (jobId, text, params) => {
      const id = messageId();
      set((state) => ({
        messages: [
          ...state.messages,
          {
            id,
            role: "assistant",
            kind: "generation",
            text,
            jobId,
            params,
          },
        ],
      }));
      void enqueueSave();
      return id;
    },

    addPixelGeneration: (jobId, text, params) => {
      const id = messageId();
      const { assetType, ...generation } = params;
      set((state) => ({
        messages: [
          ...state.messages,
          {
            id,
            role: "assistant",
            kind: "generation",
            text,
            jobId,
            assetType,
            params: generation,
          },
        ],
      }));
      void enqueueSave();
      return id;
    },

    updateProgress: (jobId, progress) => {
      set((state) => ({
        messages: state.messages.map((message) =>
          message.jobId === jobId ? { ...message, progress } : message,
        ),
      }));
    },

    finishGeneration: (jobId, image) => {
      set((state) => ({
        messages: state.messages.map((message) =>
          message.jobId === jobId
            ? {
                ...message,
                kind: "generation",
                image,
                progress: undefined,
                text: "",
              }
            : message,
        ),
      }));
      void enqueueSave();
    },

    finishPixel: (jobId, result) => {
      const first = result.images[0];
      if (!first) return;
      set((state) => ({
        messages: state.messages.map((message) =>
          message.jobId === jobId
            ? {
                ...message,
                kind: "generation",
                image: first,
                images: result.images,
                warnings: result.warnings,
                mode: result.mode,
                params: first.params,
                progress: undefined,
                text: "",
              }
            : message,
        ),
      }));
      void enqueueSave();
    },

    failGeneration: (jobId, message, cancelled) => {
      set((state) => ({
        messages: state.messages.map((item) =>
          item.jobId === jobId
            ? {
                ...item,
                kind: "error",
                cancelled,
                text: message,
                progress: undefined,
              }
            : item,
        ),
      }));
      void enqueueSave();
    },
  };
});
