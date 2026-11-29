import type { UpdateMode } from "../../../shared/types";

export type UpdateEnvironment = {
  platform: NodeJS.Platform;
  isPackaged: boolean;
  channel: "development" | "beta" | "production";
  portable: boolean;
  appImage: boolean;
};

export function resolveUpdateMode(
  environment: UpdateEnvironment,
): UpdateMode {
  if (!environment.isPackaged) return "disabled";
  if (environment.channel === "beta") return "manual";
  if (environment.channel !== "production") return "disabled";

  if (environment.platform === "win32") {
    return environment.portable ? "manual" : "auto";
  }
  if (environment.platform === "linux") {
    return environment.appImage ? "auto" : "manual";
  }
  return "manual";
}

export function resolveUpdateEnvironment(input: {
  platform: NodeJS.Platform;
  isPackaged: boolean;
  channel: "development" | "beta" | "production";
  env: NodeJS.ProcessEnv;
}): UpdateEnvironment {
  return {
    platform: input.platform,
    isPackaged: input.isPackaged,
    channel: input.channel,
    portable: Boolean(input.env.PORTABLE_EXECUTABLE_DIR),
    appImage: Boolean(input.env.APPIMAGE),
  };
}
