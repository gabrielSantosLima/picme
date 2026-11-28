import type { Channel } from "@shared/types";
import { useI18n } from "../../hooks/useI18n";

const styles: Record<Channel, string> = {
  development: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  beta: "border-violet-400/30 bg-violet-400/10 text-violet-300",
  production: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
};

export function ChannelBadge({ channel }: { channel?: Channel }) {
  const { t } = useI18n();
  if (!channel) return null;

  const label =
    channel === "development"
      ? t("channel.development")
      : channel === "beta"
        ? t("channel.beta")
        : t("channel.production");

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${styles[channel]}`}
    >
      {label}
    </span>
  );
}
