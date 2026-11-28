import type {
  GeneratedImage,
  GenerationParams,
  GenerationProgress,
} from "@shared/types";
import { create } from "zustand";

export type ChatKind = "text" | "generation" | "error";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  kind: ChatKind;
  text: string;
  jobId?: string;
  progress?: GenerationProgress;
  image?: GeneratedImage;
  params?: GenerationParams;
  cancelled?: boolean;
};

type ChatState = {
  messages: ChatMessage[];
  draft: string;
  setDraft: (draft: string) => void;
  addUser: (text: string) => string;
  addGeneration: (
    jobId: string,
    text: string,
    params: GenerationParams,
  ) => string;
  updateGeneration: (jobId: string, patch: Partial<ChatMessage>) => void;
  newChat: () => void;
};

function messageId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  draft: "",
  setDraft: (draft) => set({ draft }),
  addUser: (text) => {
    const id = messageId();
    set((state) => ({
      draft: "",
      messages: [
        ...state.messages,
        { id, role: "user", kind: "text", text },
      ],
    }));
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
    return id;
  },
  updateGeneration: (jobId, patch) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.jobId === jobId ? { ...message, ...patch } : message,
      ),
    })),
  newChat: () => set({ messages: [], draft: "" }),
}));
