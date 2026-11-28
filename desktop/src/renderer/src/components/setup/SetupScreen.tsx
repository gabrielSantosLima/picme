import type { ModelProgress, SystemStatus } from "@shared/types";
import {
  FiCheck,
  FiCpu,
  FiDownload,
  FiExternalLink,
  FiHardDrive,
  FiRefreshCw,
  FiX,
} from "react-icons/fi";
import logo from "../../assets/logo.png";
import { useI18n } from "../../hooks/useI18n";

type Props = {
  status: SystemStatus | null;
  statusError: string | null;
  progress: ModelProgress | null;
  onDownload: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onRefresh: () => void;
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const decimals = index === 0 ? 0 : value < 10 ? 2 : value < 100 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[index]}`;
}

export function SetupScreen({
  status,
  statusError,
  progress,
  onDownload,
  onCancel,
  onRetry,
  onRefresh,
}: Props) {
  const { t } = useI18n();

  if (!status) {
    return (
      <section className="flex flex-1 items-center justify-center px-6">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[12px] text-zinc-400">
          {statusError ? (
            <>
              <span className="text-red-300">{statusError}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/20"
              >
                <FiRefreshCw className="h-3 w-3" />
                {t("setup.retry")}
              </button>
            </>
          ) : (
            <>
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-600 border-t-violet-400" />
              {t("setup.checking")}
            </>
          )}
        </div>
      </section>
    );
  }

  const binaryMissing = !status.binary.available && !status.fake;
  const downloading =
    progress?.state === "downloading" || progress?.state === "verifying";
  const verifying = progress?.state === "verifying";
  const modelready = status.model.state === "ready";
  const percent = modelready
    ? 100
    : (progress?.percent ??
      (status.model.size > 0
        ? Math.round((status.model.downloaded / status.model.size) * 100)
        : 0));
  const downloaded = progress?.downloaded ?? status.model.downloaded;
  const total = progress?.total || status.model.size;
  const speed = progress?.bytesPerSecond ?? 0;
  const error =
    (progress?.state === "error" ? progress.error : undefined) ??
    status.model.error;

  const hardware = status.hardware
    ? status.hardware.backend === "vulkan"
      ? `${t("setup.hardware.vulkan")} · ${status.hardware.gpu ?? ""}`
      : `${t("setup.hardware.cpu")} · ${status.hardware.cpu ?? ""}`
    : t("setup.hardware.detecting");

  return (
    <section className="flex flex-1 items-center justify-center overflow-y-auto px-5 py-8">
      <div className="w-full max-w-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 w-fit rounded-2xl bg-white p-2 shadow-xl shadow-black/40">
            <img
              src={logo}
              alt=""
              className="h-14 w-14 rounded-xl object-contain"
            />
          </div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.24em] text-violet-300/80">
            PicMe Desktop
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {t("setup.title")}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-[12px] leading-relaxed text-zinc-400 sm:text-[13px]">
            {t("setup.subtitle")}
          </p>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          <Step
            active={!status.hardware}
            done={Boolean(status.hardware)}
            label={t("setup.step.hardware")}
          />
          <Step
            active={Boolean(status.hardware) && !modelready}
            done={modelready}
            label={t("setup.step.model")}
          />
          <Step active={false} done={false} label={t("setup.step.chat")} />
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#11141c] shadow-2xl shadow-black/40">
          <div className="border-b border-white/5 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-zinc-400">
                  <FiCpu className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    {t("setup.step.hardware")}
                  </div>
                  <div className="truncate text-[13px] text-zinc-200">
                    {hardware}
                  </div>
                </div>
              </div>
              {status.hardware ? (
                <FiCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-400" />
              ) : null}
            </div>
          </div>

          <div className="px-5 py-5">
            <div className="flex items-start gap-3">
              <span className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-zinc-400">
                <FiHardDrive className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    {t("setup.step.model")}
                  </div>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-400">
                    {t("setup.model.license")}
                  </span>
                </div>
                <div className="mt-1 text-[14px] font-medium text-zinc-100">
                  {t("setup.model.title")}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                  {t("setup.model.description")}
                </p>

                {downloading ? (
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>
                        {verifying
                          ? t("setup.verifying")
                          : t("setup.downloaded", {
                              done: formatBytes(downloaded),
                              total: formatBytes(total),
                            })}
                      </span>
                      <span className="tabular-nums text-zinc-300">
                        {verifying
                          ? ""
                          : t("setup.progress", { percent })}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-500 to-pink-500 transition-[width] duration-300 ${
                          verifying ? "animate-pulse" : ""
                        }`}
                        style={{
                          width: verifying ? "100%" : `${percent}%`,
                        }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-600">
                      <span>
                        {verifying
                          ? t("setup.wait")
                          : t("setup.speed", {
                              speed: formatBytes(speed),
                            })}
                      </span>
                      {!verifying ? (
                        <button
                          type="button"
                          onClick={onCancel}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-300"
                        >
                          <FiX className="h-3 w-3" />
                          {t("setup.cancel")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4">
                    {error ? (
                      <div className="mb-3 rounded-xl border border-red-400/20 bg-red-400/5 px-3 py-2 text-[11px] leading-relaxed text-red-300">
                        {error}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={onDownload}
                        disabled={binaryMissing}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-sky-400 via-violet-500 to-pink-500 px-3.5 py-2 text-[12px] font-semibold text-white shadow-lg shadow-violet-900/30 transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <FiDownload className="h-3.5 w-3.5" />
                        {status.model.downloaded > 0
                          ? t("setup.resume")
                          : t("setup.download")}
                      </button>
                      {error ? (
                        <button
                          type="button"
                          onClick={onRetry}
                          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-zinc-300 transition hover:border-white/20"
                        >
                          <FiRefreshCw className="h-3.5 w-3.5" />
                          {t("setup.retry")}
                        </button>
                      ) : null}
                      <span className="text-[10px] text-zinc-600">
                        {t("setup.model.size")}
                      </span>
                    </div>
                  </div>
                )}

                {binaryMissing ? (
                  <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-[11px] leading-relaxed text-amber-300">
                    {t("setup.binary.missing")}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-5 py-3">
            <button
              type="button"
              onClick={() =>
                void window.picme.openExternal(
                  "https://huggingface.co/spaces/CompVis/stable-diffusion-license",
                )
              }
              className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500 transition hover:text-zinc-300"
            >
              <FiExternalLink className="h-3 w-3" />
              {t("setup.licenseLink")}
            </button>
            <span className="text-[10px] text-zinc-600">
              {t("setup.wait")}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Step({
  active,
  done,
  label,
}: {
  active: boolean;
  done: boolean;
  label: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] ${
        done
          ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-300"
          : active
            ? "border-violet-400/30 bg-violet-400/10 text-violet-200"
            : "border-white/5 bg-white/[0.02] text-zinc-600"
      }`}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
          done
            ? "border-emerald-400/30"
            : active
              ? "border-violet-400/40"
              : "border-white/10"
        }`}
      >
        {done ? <FiCheck className="h-3 w-3" /> : "•"}
      </span>
      <span className="truncate">{label}</span>
    </div>
  );
}
