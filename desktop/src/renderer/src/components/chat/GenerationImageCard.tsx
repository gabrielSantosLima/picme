import type { GeneratedImage } from "@shared/types";
import type { AssetType } from "@shared/pixelart/recipes";
import { resolveRecipe } from "@shared/pixelart/recipes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FiArchive,
  FiCheck,
  FiCopy,
  FiDownload,
  FiFilm,
  FiFolder,
  FiGrid,
  FiRefreshCw,
} from "react-icons/fi";
import { useI18n } from "../../hooks/useI18n";
import type { MessageKey } from "../../i18n";
import {
  buildExport,
  type ExportFormat,
} from "../../export/assetExport";
import {
  encodePngCanvas,
  loadFrames,
} from "../../export/loadFrames";

type Props = {
  image: GeneratedImage;
  frames?: GeneratedImage[];
  assetType?: AssetType;
  warnings?: string[];
  mode?: string;
  onDownload: (image: GeneratedImage) => void;
  onRegenerate: (image: GeneratedImage) => void;
  onCopySeed: (image: GeneratedImage) => Promise<void>;
  onReveal: (image: GeneratedImage) => void;
};

export function GenerationImageCard({
  image,
  frames,
  assetType,
  warnings,
  mode,
  onDownload,
  onRegenerate,
  onCopySeed,
  onReveal,
}: Props) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const copySeed = async () => {
    await onCopySeed(image);
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  };

  const exportAsset = async (format: ExportFormat) => {
    if (!frames || frames.length === 0 || exporting) return;
    setExporting(format);
    setNotice(null);
    try {
      const recipe = resolveRecipe(assetType ?? "item");
      const files = await buildExport(format, {
        baseName: `picme-${assetType ?? "sprite"}`,
        assetType: assetType ?? "item",
        frames: await loadFrames(
          format === "tileset" ? [frames[0]] : frames,
        ),
        fps: Math.max(1, recipe.generation.fps || 8),
        encodePng: encodePngCanvas,
      });
      for (const file of files) {
        await window.picme.saveExport(file.name, file.data);
      }
      setNotice(t("export.saved"));
    } catch (error) {
      console.error("export", error);
      setNotice(t("export.failed"));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.03]">
      <img
        src={image.url}
        alt=""
        className="block max-h-[520px] w-full object-contain"
        style={{
          imageRendering: "pixelated",
          backgroundImage:
            "repeating-conic-gradient(#202030 0% 25%, #17171f 0% 50%)",
          backgroundSize: "16px 16px",
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-500">
          <span>
            {image.width}×{image.height}
          </span>
          <span>·</span>
          <span>seed {image.seed}</span>
          <span>·</span>
          <span>{image.params.steps} steps</span>
          <span>·</span>
          <span>{image.params.sampler}</span>
          {mode ? (
            <>
              <span>·</span>
              <span className="uppercase tracking-wide">{mode}</span>
            </>
          ) : null}
          {image.elapsedMs ? (
            <>
              <span>·</span>
              <span>
                {t("chat.elapsed", {
                  seconds: Math.max(
                    1,
                    Math.round(image.elapsedMs / 1000),
                  ),
                })}
              </span>
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {frames && frames.length > 1 ? (
            assetType === "tile" ? (
              <Action
                icon={<FiGrid />}
                label={t("export.tileset")}
                onClick={() => void exportAsset("tileset")}
              />
            ) : (
              <>
                <Action
                  icon={<FiGrid />}
                  label={t("export.sheet")}
                  onClick={() => void exportAsset("sheet")}
                />
                <Action
                  icon={<FiFilm />}
                  label={
                    exporting === "gif" ? "…" : t("export.gif")
                  }
                  onClick={() => void exportAsset("gif")}
                />
                <Action
                  icon={<FiArchive />}
                  label={t("export.zip")}
                  onClick={() => void exportAsset("zip")}
                />
              </>
            )
          ) : null}
          <Action
            icon={<FiDownload />}
            label={t("chat.download")}
            onClick={() => onDownload(image)}
          />
          <Action
            icon={<FiRefreshCw />}
            label={t("chat.regenerate")}
            onClick={() => onRegenerate(image)}
          />
          <Action
            icon={copied ? <FiCheck /> : <FiCopy />}
            label={copied ? t("chat.copied") : t("chat.copySeed")}
            onClick={() => void copySeed()}
          />
          <Action
            icon={<FiFolder />}
            label={t("chat.reveal")}
            onClick={() => onReveal(image)}
          />
        </div>
        {warnings && warnings.length > 0 ? (
          <div className="px-3 pb-2 text-[10px] text-amber-300/80">
            {warnings
              .map((warning) =>
                t(`warning.${warning}` as MessageKey),
              )
              .join(" · ")}
          </div>
        ) : null}
        {notice ? (
          <div className="px-3 pb-2 text-[10px] text-zinc-500">
            {notice}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Action({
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
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[10px] text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07]"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
