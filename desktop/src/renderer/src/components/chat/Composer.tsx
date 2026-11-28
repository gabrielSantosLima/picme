import { useEffect, useRef, type ReactNode } from "react";
import {
  FiHash,
  FiMaximize2,
  FiSend,
  FiSliders,
  FiSquare,
} from "react-icons/fi";
import { useI18n } from "../../hooks/useI18n";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  generating: boolean;
  onCancel: () => void;
};

export function Composer({
  value,
  onChange,
  onSend,
  generating,
  onCancel,
}: Props) {
  const { t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !generating;

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [value]);

  return (
    <div className="shrink-0 px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-2 shadow-2xl shadow-black/30 backdrop-blur">
          <textarea
            ref={textareaRef}
            value={value}
            rows={1}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                !generating
              ) {
                event.preventDefault();
                if (canSend) onSend();
              }
            }}
            placeholder={t("composer.placeholder")}
            className="max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-3 py-3 text-[13px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600"
          />
          <div className="flex items-center gap-2 px-1 pb-1 pt-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
              <Option icon={<FiMaximize2 />} label={t("composer.size")} />
              <Option icon={<FiSliders />} label={t("composer.steps")} />
              <Option icon={<FiHash />} label={t("composer.seed")} />
            </div>
            {generating ? (
              <button
                type="button"
                onClick={onCancel}
                className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2 text-[12px] font-semibold text-red-300 transition hover:bg-red-400/20"
              >
                <FiSquare className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("chat.cancel")}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (canSend) onSend();
                }}
                disabled={!canSend}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-sky-400 via-violet-500 to-pink-500 px-3.5 py-2 text-[12px] font-semibold text-white shadow-lg shadow-violet-900/30 transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FiSend className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("composer.send")}</span>
              </button>
            )}
          </div>
        </div>
        <div className="mt-2 text-center text-[10px] text-zinc-600">
          {t("composer.hint")}
        </div>
      </div>
    </div>
  );
}

function Option({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/5 bg-white/[0.02] px-2 py-1 text-[10px] text-zinc-500">
      {icon}
      {label}
    </span>
  );
}
