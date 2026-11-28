import { create } from "zustand";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
};

type ChatState = {
  messages: ChatMessage[];
  draft: string;
  setDraft: (draft: string) => void;
  send: (userText: string, replyText: string) => void;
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
  send: (userText, replyText) =>
    set((state) => ({
      draft: "",
      messages: [
        ...state.messages,
        { id: messageId(), role: "user", text: userText },
        { id: messageId(), role: "assistant", text: replyText },
      ],
    })),
  newChat: () => set({ messages: [], draft: "" }),
}));
