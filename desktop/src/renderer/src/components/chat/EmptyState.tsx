import type { MessageKey } from "../../i18n";
import logo from "../../assets/logo.png";
import { useI18n } from "../../hooks/useI18n";

const chips: MessageKey[] = [
  "empty.chip.slime",
  "empty.chip.knight",
  "empty.chip.chest",
  "empty.chip.forest",
  "empty.chip.tile",
  "empty.chip.potion",
];

export function EmptyState({ onPick }: { onPick: (value: string) => void }) {
  const { t } = useI18n();

  return (
    <section className="flex flex-1 items-center justify-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-3xl text-center">
        <div className="mx-auto mb-7 w-fit rounded-[30px] bg-white p-3 shadow-2xl shadow-black/50 ring-1 ring-white/20">
          <img
            src={logo}
            alt=""
            className="h-24 w-24 rounded-[22px] object-contain"
          />
        </div>
        <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.24em] text-violet-300/80">
          PicMe Desktop
        </p>
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-white sm:text-[40px] sm:leading-[1.1]">
          {t("empty.title")}
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-pretty text-[13px] leading-relaxed text-zinc-400 sm:text-sm">
          {t("empty.subtitle")}
        </p>
        <div className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-2">
          {chips.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onPick(t(key))}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-left text-[12px] text-zinc-400 transition hover:border-violet-400/40 hover:bg-violet-400/10 hover:text-zinc-200"
            >
              {t(key)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
