import type { Channel } from "../shared/types";

export type ChannelConfig = {
  channel: Channel;
  name: string;
  appUserModelId: string;
  userData: string;
  icon: string;
  ico: string;
};

export const CHANNELS: Record<Channel, ChannelConfig> = {
  development: {
    channel: "development",
    name: "PicMe Dev",
    appUserModelId: "PicMe.Dev",
    userData: "PicMe-dev",
    icon: "icon-dev.png",
    ico: "icon-dev.ico",
  },
  beta: {
    channel: "beta",
    name: "PicMe Beta",
    appUserModelId: "PicMe.Beta",
    userData: "PicMe-beta",
    icon: "icon-beta.png",
    ico: "icon-beta.ico",
  },
  production: {
    channel: "production",
    name: "PicMe",
    appUserModelId: "PicMe",
    userData: "PicMe",
    icon: "icon.png",
    ico: "icon.ico",
  },
};

export function resolveChannel(input: {
  requested?: string;
  isPackaged: boolean;
  packageChannel?: string;
}): Channel {
  const requested = input.requested as Channel | undefined;
  if (requested && requested in CHANNELS) return requested;
  if (!input.isPackaged) return "development";
  if (input.packageChannel === "beta") return "beta";
  return "production";
}
