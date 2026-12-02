import type { AppInfo } from "@shared/types";
import { FiSettings } from "react-icons/fi";
import logo from "../../assets/logo.png";
import { useI18n } from "../../hooks/useI18n";
import { ChannelBadge } from "./ChannelBadge";

type Props = {
  appInfo: AppInfo | null;
  title?: string;
  onOpenSettings: () => void;
};

export function TopBar({
  appInfo,
  title,
  onOpenSettings,
}: Props) {
  const { t } = useI18n();

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/5 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={logo}
          alt=""
          className="h-8 w-8 rounded-lg bg-white object-contain p-0.5 md:hidden"
        />
        <div className="truncate text-[13px] font-medium text-zinc-300">
          {title ?? t("topBar.workspace")}
        </div>
        <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium tracking-wide text-zinc-400 sm:inline">
          {t("topBar.status")}
        </span>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <span className="hidden max-w-[180px] truncate text-[12px] text-zinc-500 lg:inline">
          {appInfo?.name ?? "PicMe Desktop"}
        </span>
        <ChannelBadge channel={appInfo?.channel} />
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t("topBar.settings")}
          className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-zinc-400 transition hover:border-white/20 hover:text-zinc-100"
        >
          <FiSettings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
