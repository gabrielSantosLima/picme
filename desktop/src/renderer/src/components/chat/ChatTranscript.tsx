import type { GeneratedImage } from "@shared/types";
import { FiRefreshCw } from "react-icons/fi";
import { useEffect, useRef } from "react";
import logo from "../../assets/logo.png";
import { useI18n } from "../../hooks/useI18n";
import type { MessageKey } from "../../i18n";
import type { ChatMessage } from "../../store/chatStore";
import { GenerationImageCard } from "./GenerationImageCard";

const STAGE_KEYS: Record<string, MessageKey> = {
  starting: "chat.stage.starting",
  waiting: "chat.stage.waiting",
  loading: "chat.stage.loading",
  preparing: "chat.stage.preparing",
  conditioning: "chat.stage.conditioning",
  sampling: "chat.stage.sampling",
  vae_decode: "chat.stage.vae_decode",
  encoding: "chat.stage.encoding",
  working: "chat.stage.working",
};

type Props = {
  messages: ChatMessage[];
  onDownload: (image: GeneratedImage) => void;
  onRegenerate: (image: GeneratedImage) => void;
  onCopySeed: (image: GeneratedImage) => Promise<void>;
  onReveal: (image: GeneratedImage) => void;
  onRetry: (message: ChatMessage) => void;
};

export function ChatTranscript({
  messages,
  onDownload,
  onRegenerate,
  onCopySeed,
  onReveal,
  onRetry,
}: Props) {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    });
    observer.observe(content);
    scroller.scrollTop = scroller.scrollHeight;
    return () => observer.disconnect();
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 64;
  };

  const stageLabel = (stage?: string) =>
    t(STAGE_KEYS[stage ?? "working"] ?? "chat.stage.working");

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
    >
      <div
        ref={contentRef}
        className="mx-auto flex w-full max-w-3xl flex-col gap-5"
      >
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
                <div className="mb-1 text-[13px] font-medium text-zinc-500">
                  PicMe
                </div>
                {message.kind === "error" ? (
                  <div
                    className={`whitespace-pre-wrap rounded-2xl rounded-tl-md border px-4 py-3 text-[13px] leading-relaxed ${
                      message.cancelled
                        ? "border-amber-400/20 bg-amber-400/5 text-amber-300"
                        : "border-red-400/20 bg-red-400/5 text-red-300"
                    }`}
                  >
                    <div>{message.text}</div>
                    {message.params ? (
                      <button
                        type="button"
                        onClick={() => onRetry(message)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[13px] text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07]"
                      >
                        <FiRefreshCw className="h-3 w-3" />
                        {t("chat.retry")}
                      </button>
                    ) : null}
                  </div>
                ) : message.image ? (
                  <div>
                    <GenerationImageCard
                      image={message.image}
                      frames={message.images}
                      assetType={message.assetType}
                      warnings={message.warnings}
                      mode={message.mode}
                      onDownload={onDownload}
                      onRegenerate={onRegenerate}
                      onCopySeed={onCopySeed}
                      onReveal={onReveal}
                    />
                    {message.images && message.images.length > 1 ? (
                      <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
                        <span className="shrink-0 text-[13px] text-zinc-500">
                          {["character", "creature", "effect"].includes(
                            message.assetType ?? "",
                          )
                            ? t("chat.frames", {
                                count: message.images.length,
                              })
                            : t("chat.images", {
                                count: message.images.length,
                              })}
                        </span>
                        {message.images.map((frame, index) => (
                          <button
                            key={frame.id}
                            type="button"
                            onClick={() => onDownload(frame)}
                            title={`${index + 1}`}
                            className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/20 transition hover:border-violet-400/40"
                          >
                            <img
                              src={frame.url}
                              alt=""
                              className="h-full w-full object-contain"
                              style={{ imageRendering: "pixelated" }}
                            />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.03] px-4 py-3">
                    {message.progress?.preview ? (
                      <div className="mb-3 overflow-hidden rounded-xl border border-white/10 bg-black/20">
                        <img
                          src={message.progress.preview}
                          alt=""
                          className="block max-h-[320px] w-full object-contain opacity-80 blur-[1px]"
                        />
                      </div>
                    ) : null}
                    <div className="flex items-center gap-2 text-[13px] text-zinc-300">
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-600 border-t-violet-400" />
                      {t("chat.generating")}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-zinc-500">
                      <span>{stageLabel(message.progress?.stage)}</span>
                      {message.progress?.step != null &&
                      message.progress.totalSteps ? (
                        <span>
                          {t("chat.step", {
                            step: message.progress.step,
                            total: message.progress.totalSteps,
                          })}
                        </span>
                      ) : null}
                      {message.progress?.elapsedMs ? (
                        <span>
                          {t("chat.elapsed", {
                            seconds: Math.round(
                              message.progress.elapsedMs / 1000,
                            ),
                          })}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-500 to-pink-500 ${
                          message.progress?.step != null &&
                          message.progress.totalSteps
                            ? ""
                            : "w-1/3 animate-pulse"
                        }`}
                        style={
                          message.progress?.step != null &&
                          message.progress.totalSteps
                            ? {
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (message.progress.step /
                                      message.progress.totalSteps) *
                                      100,
                                  ),
                                )}%`,
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
