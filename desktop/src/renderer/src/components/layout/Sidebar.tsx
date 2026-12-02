import type { AppInfo, SessionSummary } from "@shared/types";
import {
  FiMessageSquare,
  FiPlus,
  FiSettings,
  FiTrash2,
} from "react-icons/fi";
import logo from "../../assets/logo.png";
import { useI18n } from "../../hooks/useI18n";
import { ChannelBadge } from "./ChannelBadge";

type Props = {
  appInfo: AppInfo | null;
  sessions: SessionSummary[];
  activeSessionId: string | null;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenSettings: () => void;
};

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

function formatDate(value: number): string {
  return value ? dateFormatter.format(new Date(value)) : "";
}

export function Sidebar({
  appInfo,
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onOpenSettings,
}: Props) {
  const { t } = useI18n();

  return (
    <aside className="relative hidden w-[276px] shrink-0 flex-col border-r border-white/5 bg-white/[0.02] md:flex">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <img
          src={logo}
          alt=""
          className="h-10 w-10 rounded-xl bg-white object-contain p-1 shadow-lg shadow-black/30"
        />
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight text-white">
            PicMe
          </div>
          <div className="truncate text-[12px] text-zinc-500">
            {t("app.tagline")}
          </div>
        </div>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left text-[13px] font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.07]"
        >
          <FiPlus className="h-4 w-4" />
          {t("sidebar.newChat")}
        </button>
      </div>

      <div className="mt-7 flex-1 overflow-y-auto px-3">
        <div className="px-2 text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-600">
          {t("sidebar.sessions")}
        </div>

        {sessions.length === 0 ? (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-3 py-4 text-[13px] leading-relaxed text-zinc-500">
            <FiMessageSquare className="h-4 w-4 shrink-0" />
            <span>{t("sidebar.noSessions")}</span>
          </div>
        ) : (
          <div className="mt-3 space-y-1">
            {sessions.map((session) => {
              const active = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`group flex items-center gap-1 rounded-xl border transition ${
                    active
                      ? "border-violet-400/30 bg-violet-400/10"
                      : "border-transparent hover:bg-white/[0.04]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
                  >
                    {session.thumbnailUrl ? (
                      <img
                        src={session.thumbnailUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-md border border-white/10 bg-black/20 object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-zinc-500">
                        <FiMessageSquare className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-zinc-200">
                        {session.title}
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        {formatDate(session.updatedAt)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    title={t("sidebar.delete")}
                    aria-label={t("sidebar.delete")}
                    className="mr-1 rounded-md p-1 text-zinc-600 opacity-0 transition hover:bg-white/5 hover:text-red-300 focus:opacity-100 group-hover:opacity-100"
                  >
                    <FiTrash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-white/5 px-4 py-4">
        <div className="flex items-center justify-between text-[12px] text-zinc-500">
          <span>{t("sidebar.footer")}</span>
          <span className="tabular-nums">
            {appInfo ? `v${appInfo.version}` : "…"}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 text-[11px] text-zinc-500">
          <ChannelBadge channel={appInfo?.channel} />
          <span className="truncate">
            {appInfo ? `${appInfo.platform} · ${appInfo.arch}` : "…"}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="ml-auto rounded-md p-1 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-300"
            aria-label={t("topBar.settings")}
          >
            <FiSettings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
