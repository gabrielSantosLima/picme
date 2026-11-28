import { useEffect, type ReactNode } from "react";
import type { AppInfo, SystemStatus } from "@shared/types";
import { FiGithub, FiGlobe, FiX } from "react-icons/fi";
import { useI18n } from "../../hooks/useI18n";
import { ChannelBadge } from "../layout/ChannelBadge";

type Props = {
  appInfo: AppInfo | null;
  systemStatus: SystemStatus | null;
  onClose: () => void;
};

export function SettingsDialog({
  appInfo,
  systemStatus,
  onClose,
}: Props) {
  const { locale, setLocale, t } = useI18n();
  const modelLabel = !systemStatus
    ? "—"
    : systemStatus.model.state === "ready"
      ? t("settings.model.ready")
      : systemStatus.model.state === "downloading"
        ? t("settings.model.downloading")
        : systemStatus.model.state === "verifying"
          ? t("settings.model.verifying")
          : systemStatus.model.state === "error"
            ? t("settings.model.error")
            : t("settings.model.missing");
  const device =
    systemStatus?.hardware?.gpu ??
    systemStatus?.hardware?.cpu ??
    "—";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("settings.title")}
        onMouseDown={(event) => event.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#12151d] shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between border-b border-white/5 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-white">
              {t("settings.title")}
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {t("settings.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200"
          >
            <FiX className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <section>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-500">
              <FiGlobe className="h-3.5 w-3.5" />
              {t("settings.language")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LanguageButton
                active={locale === "en"}
                label={t("settings.language.en")}
                onClick={() => setLocale("en")}
              />
              <LanguageButton
                active={locale === "pt"}
                label={t("settings.language.pt")}
                onClick={() => setLocale("pt")}
              />
            </div>
          </section>

          <section>
            <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-500">
              {t("settings.about")}
            </div>
            <dl className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] text-[12px]">
              <Row
                label={t("settings.version")}
                value={appInfo ? `v${appInfo.version}` : "…"}
              />
              <Row
                label={t("settings.channel")}
                value={<ChannelBadge channel={appInfo?.channel} />}
              />
              <Row
                label={t("settings.platform")}
                value={
                  appInfo ? `${appInfo.platform} · ${appInfo.arch}` : "…"
                }
              />
              <Row
                label={t("settings.mode")}
                value={
                  appInfo
                    ? appInfo.isPackaged
                      ? t("settings.mode.packaged")
                      : t("settings.mode.development")
                    : "…"
                }
              />
              <Row
                label={t("settings.backend")}
                value={
                  systemStatus?.hardware?.backend === "vulkan"
                    ? "Vulkan"
                    : systemStatus?.hardware?.backend === "cpu"
                      ? "CPU"
                      : "—"
                }
              />
              <Row label={t("settings.device")} value={device} />
              <Row label={t("settings.model")} value={modelLabel} />
            </dl>
          </section>

          <button
            type="button"
            onClick={() =>
              void window.picme.openExternal(
                "https://github.com/gabrielSantosLima/picme",
              )
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[12px] text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.06]"
          >
            <FiGithub className="h-4 w-4" />
            {t("settings.github")}
          </button>

          <p className="text-center text-[10px] leading-relaxed text-zinc-600">
            {t("settings.logs")}
            <br />
            {t("settings.milestone")}
          </p>
        </div>
      </div>
    </div>
  );
}

function LanguageButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-2 text-left text-[12px] transition ${
        active
          ? "border-violet-400/50 bg-violet-400/10 text-white"
          : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20"
      }`}
    >
      {label}
    </button>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="min-w-0 text-right text-zinc-300">{value}</dd>
    </div>
  );
}
