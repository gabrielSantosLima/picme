import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FiDownload,
  FiHash,
  FiMaximize2,
  FiSend,
  FiSliders,
  FiSquare,
  FiX,
} from "react-icons/fi";
import type { AssetType } from "@shared/pixelart/recipes";
import { resolveRecipe } from "@shared/pixelart/recipes";
import { inferAssetType } from "@shared/pixelart/heuristic";
import type { PixelPackStatus } from "@shared/types";
import { useI18n } from "../../hooks/useI18n";
import type { MessageKey } from "../../i18n";
import type { GenerationOptions } from "../../store/generationStore";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  generating: boolean;
  onCancel: () => void;
  options: GenerationOptions;
  onOptionsChange: (patch: Partial<GenerationOptions>) => void;
  onResetOptions: () => void;
  assetType: AssetType | "none" | "auto";
  onAssetTypeChange: (type: AssetType | "none" | "auto") => void;
  packStatus: PixelPackStatus | null;
  onDownloadPack: () => void;
};

const SIZES = ["256x256", "384x384", "512x512", "512x768", "768x512"];
const SAMPLERS = ["euler_a", "euler", "dpm++2m", "ddim"];
const ASSET_TYPES: (AssetType | "none" | "auto")[] = [
  "none",
  "auto",
  "character",
  "creature",
  "item",
  "effect",
  "scene",
  "tile",
  "ui",
];
const DGL_TYPES: (AssetType | "none")[] = [
  "character",
  "creature",
  "item",
  "effect",
  "scene",
  "tile",
  "ui",
];
const inputClass =
  "w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[13px] text-zinc-200 outline-none transition focus:border-violet-400/50";

export function Composer({
  value,
  onChange,
  onSend,
  generating,
  onCancel,
  options,
  onOptionsChange,
  onResetOptions,
  assetType,
  onAssetTypeChange,
  packStatus,
  onDownloadPack,
}: Props) {
  const { t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const effectiveAsset =
    assetType === "auto"
      ? (inferAssetType(value) ?? "none")
      : assetType;
  const needsPack = DGL_TYPES.includes(effectiveAsset);
  const recipe =
    effectiveAsset === "none" ? null : resolveRecipe(effectiveAsset);
  const summary = recipe
    ? recipe.engine === "sdxl"
      ? `${recipe.generation.width}×${recipe.generation.height} raw · ${recipe.export.formats.join("/")}`
      : `${recipe.generation.width}×${recipe.generation.height} gen · ${recipe.postprocess.grid.width}px · ${recipe.postprocess.palette.size} colors · ${recipe.export.formats.join("/")}`
    : null;
  const packReady = packStatus?.state === "ready";
  const packDownloading = packStatus?.state === "downloading";
  const canSend =
    value.trim().length > 0 &&
    !generating &&
    (!needsPack || packReady);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [value]);

  useEffect(() => {
    if (optionsOpen) panelRef.current?.scrollTo({ top: 0 });
  }, [optionsOpen]);

  const send = () => {
    if (!canSend) return;
    setOptionsOpen(false);
    onSend();
  };

  return (
    <div className="shrink-0 px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="relative mx-auto w-full max-w-3xl">
        {optionsOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onMouseDown={() => setOptionsOpen(false)}
          >
            <div
              ref={panelRef}
              onMouseDown={(event) => event.stopPropagation()}
              className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#11141c] p-4 shadow-2xl shadow-black/60"
            >
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[12px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                {t("composer.options")}
              </div>
              <button
                type="button"
                onClick={() => setOptionsOpen(false)}
                aria-label={t("composer.close")}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200"
              >
                <FiX className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("composer.size")}>
                <select
                  value={`${options.width}x${options.height}`}
                  onChange={(event) => {
                    const [width, height] = event.target.value
                      .split("x")
                      .map(Number);
                    onOptionsChange({ width, height });
                  }}
                  className={inputClass}
                >
                  {SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size.replace("x", " × ")}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label={`${t("composer.steps")} · ${options.steps}`}
              >
                <input
                  type="range"
                  min={4}
                  max={30}
                  step={1}
                  value={options.steps}
                  onChange={(event) =>
                    onOptionsChange({
                      steps: Number(event.target.value),
                    })
                  }
                  className="w-full accent-violet-500"
                />
              </Field>

              <Field label={`${t("composer.cfg")} · ${options.cfgScale}`}>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={options.cfgScale}
                  onChange={(event) =>
                    onOptionsChange({
                      cfgScale: Number(event.target.value),
                    })
                  }
                  className="w-full accent-violet-500"
                />
              </Field>

              <Field label={t("composer.sampler")}>
                <select
                  value={options.sampler}
                  onChange={(event) =>
                    onOptionsChange({ sampler: event.target.value })
                  }
                  className={inputClass}
                >
                  {SAMPLERS.map((sampler) => (
                    <option key={sampler} value={sampler}>
                      {sampler}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={t("composer.seed")}>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={-1}
                    value={options.seed}
                    onChange={(event) =>
                      onOptionsChange({
                        seed:
                          event.target.value === ""
                            ? -1
                            : Number(event.target.value),
                      })
                    }
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => onOptionsChange({ seed: -1 })}
                    className="shrink-0 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[12px] text-zinc-300 transition hover:border-white/20"
                  >
                    {t("composer.random")}
                  </button>
                </div>
              </Field>

              <Field label={t("composer.negative")}>
                <input
                  type="text"
                  value={options.negativePrompt}
                  onChange={(event) =>
                    onOptionsChange({
                      negativePrompt: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={onResetOptions}
                className="rounded-lg px-1.5 py-1 text-[12px] text-zinc-500 transition hover:text-zinc-300"
              >
                {t("composer.reset")}
              </button>
              <button
                type="button"
                onClick={() => setOptionsOpen(false)}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12px] text-zinc-300 transition hover:border-white/20"
              >
                {t("composer.close")}
              </button>
            </div>
            </div>
          </div>
        ) : null}

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-2 shadow-2xl shadow-black/30 backdrop-blur">
          <div className="flex items-center gap-1 overflow-x-auto px-1 pb-1.5 pt-0.5">
            {ASSET_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onAssetTypeChange(type)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[12px] transition ${
                  assetType === type
                    ? "border-violet-400/50 bg-violet-400/15 text-violet-100"
                    : "border-transparent text-zinc-500 hover:border-white/10 hover:text-zinc-300"
                }`}
              >
                {t(`asset.${type}` as MessageKey)}
              </button>
            ))}
          </div>

          {effectiveAsset !== "none" ? (
            <div className="px-2 pb-1.5 text-[12px] leading-relaxed text-zinc-600">
              {t(`asset.desc.${effectiveAsset}` as MessageKey)}
              {summary ? (
                <span className="text-zinc-500"> · {summary}</span>
              ) : null}
            </div>
          ) : null}

          {needsPack && !packReady ? (
            <div className="mx-1 mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 px-2.5 py-1.5 text-[12px] text-amber-200">
              <span className="truncate">
                {packDownloading
                  ? t("pack.downloading", {
                      percent: packStatus?.percent ?? 0,
                    })
                  : packStatus?.state === "error"
                    ? t("pack.failed")
                    : t("pack.required")}
              </span>
              {!packDownloading ? (
                <button
                  type="button"
                  onClick={onDownloadPack}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/30 px-2 py-1 text-[12px] text-amber-100 transition hover:bg-amber-300/10"
                >
                  <FiDownload className="h-3 w-3" />
                  {t("pack.download")}
                </button>
              ) : null}
            </div>
          ) : null}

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
                send();
              }
            }}
            placeholder={t("composer.placeholder")}
            className="max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-3 py-3 text-[14px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600"
          />
          <div className="flex items-center gap-2 px-1 pb-1 pt-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
              <OptionButton
                icon={<FiMaximize2 />}
                label={`${options.width}×${options.height}`}
                onClick={() => setOptionsOpen((open) => !open)}
              />
              <OptionButton
                icon={<FiSliders />}
                label={t("composer.stepsValue", {
                  steps: options.steps,
                })}
                onClick={() => setOptionsOpen((open) => !open)}
              />
              <OptionButton
                icon={<FiHash />}
                label={
                  options.seed < 0
                    ? t("composer.random")
                    : String(options.seed)
                }
                onClick={() => setOptionsOpen((open) => !open)}
              />
            </div>
            {generating ? (
              <button
                type="button"
                onClick={onCancel}
                className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2 text-[13px] font-semibold text-red-300 transition hover:bg-red-400/20"
              >
                <FiSquare className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("chat.cancel")}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={send}
                disabled={!canSend}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-sky-400 via-violet-500 to-pink-500 px-3.5 py-2 text-[13px] font-semibold text-white shadow-lg shadow-violet-900/30 transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FiSend className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("composer.send")}</span>
              </button>
            )}
          </div>
        </div>
        <div className="mt-2 text-center text-[12px] text-zinc-600">
          {t("composer.hint")}
        </div>
      </div>
    </div>
  );
}

function OptionButton({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/5 bg-white/[0.02] px-2 py-1 text-[12px] text-zinc-500 transition hover:border-white/15 hover:text-zinc-300"
    >
      {icon}
      {label}
    </button>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium uppercase tracking-[0.12em] text-zinc-500">
        {label}
      </span>
      {children}
    </label>
  );
}
