import {
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  AppInfo,
  AppPaths,
  SystemStatus,
  UpdateStatus,
} from "@shared/types";
import {
  FiActivity,
  FiCopy,
  FiDownload,
  FiFolder,
  FiGithub,
  FiGlobe,
  FiRefreshCw,
  FiX,
} from "react-icons/fi";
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
  const [paths, setPaths] = useState<AppPaths | null>(null);
  const [copied, setCopied] = useState(false);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);

  useEffect(() => {
    void window.picme
      .getPaths()
      .then(setPaths)
      .catch((error) => console.error("diagnostics:paths", error));
  }, []);

  useEffect(() => {
    let active = true;
    void window.picme
      .getUpdateStatus()
      .then((status) => {
        if (active) setUpdate(status);
      })
      .catch((error) => console.error("update:status", error));
    const off = window.picme.onUpdateStatus((status) => {
      if (active) setUpdate(status);
    });
    return () => {
      active = false;
      off();
    };
  }, []);

  const checkForUpdates = async () => {
    setUpdate(await window.picme.checkForUpdates());
  };

  const downloadUpdate = async () => {
    setUpdate(await window.picme.downloadUpdate());
  };

  const copyDiagnostics = async () => {
    await window.picme.copyDiagnostics();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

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

  const updateMessage = !update
    ? "—"
    : update.state === "checking"
      ? t("settings.updates.checking")
      : update.state === "available"
        ? t("settings.updates.available", {
            version: update.availableVersion ?? "",
          })
        : update.state === "downloading"
          ? t("settings.updates.downloading", {
              percent: update.percent ?? 0,
            })
          : update.state === "downloaded"
            ? t("settings.updates.downloaded", {
                version: update.availableVersion ?? "",
              })
            : update.state === "up-to-date"
              ? t("settings.updates.upToDate")
              : update.state === "error"
                ? t("settings.updates.error", {
                    error: update.error ?? "",
                  })
                : update.mode === "manual"
                  ? t("settings.updates.manual")
                  : update.mode === "disabled"
                    ? t("settings.updates.disabled")
                    : t("settings.updates.idle");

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
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#12151d] shadow-2xl shadow-black/60"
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

          <section>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-500">
              <FiActivity className="h-3.5 w-3.5" />
              {t("settings.diagnostics")}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => void window.picme.openLogsFolder()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-2 text-[10px] text-zinc-300 transition hover:border-white/20"
              >
                <FiFolder className="h-3.5 w-3.5" />
                {t("settings.openLogs")}
              </button>
              <button
                type="button"
                onClick={() => void window.picme.openDataFolder()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-2 text-[10px] text-zinc-300 transition hover:border-white/20"
              >
                <FiFolder className="h-3.5 w-3.5" />
                {t("settings.openData")}
              </button>
              <button
                type="button"
                onClick={() => void copyDiagnostics()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-2 text-[10px] text-zinc-300 transition hover:border-white/20"
              >
                <FiCopy className="h-3.5 w-3.5" />
                {copied
                  ? t("settings.copied")
                  : t("settings.copyDiagnostics")}
              </button>
            </div>
            {paths ? (
              <p
                className="mt-2 truncate text-[10px] text-zinc-600"
                title={paths.userData}
              >
                {paths.userData}
              </p>
            ) : null}
          </section>

          {update ? (
            <section>
              <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                <FiRefreshCw className="h-3.5 w-3.5" />
                {t("settings.updates")}
              </div>
              <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[11px] leading-relaxed text-zinc-400">
                {updateMessage}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {update.mode === "auto" &&
                update.state !== "downloaded" ? (
                  <button
                    type="button"
                    onClick={() => void checkForUpdates()}
                    disabled={
                      update.state === "checking" ||
                      update.state === "downloading"
                    }
                    className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-300 transition hover:border-white/20 disabled:opacity-50"
                  >
                    <FiRefreshCw className="h-3.5 w-3.5" />
                    {t("settings.updates.check")}
                  </button>
                ) : null}
                {update.mode === "auto" &&
                update.state === "available" ? (
                  <button
                    type="button"
                    onClick={() => void downloadUpdate()}
                    className="flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-400/10 px-3 py-2 text-[11px] text-violet-200 transition hover:bg-violet-400/20"
                  >
                    <FiDownload className="h-3.5 w-3.5" />
                    {t("settings.updates.download")}
                  </button>
                ) : null}
                {update.mode === "auto" &&
                update.state === "downloaded" ? (
                  <button
                    type="button"
                    onClick={() => void window.picme.installUpdate()}
                    className="flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-400/10 px-3 py-2 text-[11px] text-violet-200 transition hover:bg-violet-400/20"
                  >
                    <FiDownload className="h-3.5 w-3.5" />
                    {t("settings.updates.install")}
                  </button>
                ) : null}
                {update.mode === "manual" ? (
                  <button
                    type="button"
                    onClick={() =>
                      void window.picme.openExternal(update.releaseUrl)
                    }
                    className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-300 transition hover:border-white/20"
                  >
                    <FiDownload className="h-3.5 w-3.5" />
                    {t("settings.updates.releases")}
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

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
