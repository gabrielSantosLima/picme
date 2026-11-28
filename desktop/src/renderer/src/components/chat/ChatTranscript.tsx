import { useEffect, useRef } from "react";
import logo from "../../assets/logo.png";
import type { ChatMessage } from "../../store/chatStore";

export function ChatTranscript({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md border border-white/10 bg-white/[0.08] px-4 py-3 text-[13px] leading-relaxed text-zinc-100">
                {message.text}
              </div>
            </div>
          ) : (
            <div key={message.id} className="flex gap-3">
              <img
                src={logo}
                alt=""
                className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-white object-contain p-0.5"
              />
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11px] font-medium text-zinc-500">
                  PicMe
                </div>
                <div className="whitespace-pre-wrap rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-zinc-300">
                  {message.text}
                </div>
              </div>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
