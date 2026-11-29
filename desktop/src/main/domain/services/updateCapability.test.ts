import { describe, expect, it } from "vitest";
import {
  resolveUpdateEnvironment,
  resolveUpdateMode,
  type UpdateEnvironment,
} from "./updateCapability";

const base: UpdateEnvironment = {
  platform: "win32",
  isPackaged: true,
  channel: "production",
  portable: false,
  appImage: false,
};

describe("resolveUpdateMode", () => {
  it("disables updates in unpackaged builds", () => {
    expect(resolveUpdateMode({ ...base, isPackaged: false })).toBe(
      "disabled",
    );
    expect(
      resolveUpdateMode({ ...base, channel: "development" }),
    ).toBe("disabled");
  });

  it("uses manual updates for beta builds", () => {
    expect(resolveUpdateMode({ ...base, channel: "beta" })).toBe(
      "manual",
    );
  });

  it("auto-updates NSIS installs and AppImages", () => {
    expect(resolveUpdateMode(base)).toBe("auto");
    expect(
      resolveUpdateMode({
        ...base,
        platform: "linux",
        appImage: true,
      }),
    ).toBe("auto");
  });

  it("falls back to manual for portable and deb builds", () => {
    expect(resolveUpdateMode({ ...base, portable: true })).toBe(
      "manual",
    );
    expect(
      resolveUpdateMode({ ...base, platform: "linux" }),
    ).toBe("manual");
  });
});

describe("resolveUpdateEnvironment", () => {
  it("reads portable and AppImage markers", () => {
    expect(
      resolveUpdateEnvironment({
        platform: "win32",
        isPackaged: true,
        channel: "production",
        env: { PORTABLE_EXECUTABLE_DIR: "C:\\PicMe" },
      }),
    ).toMatchObject({ portable: true, appImage: false });

    expect(
      resolveUpdateEnvironment({
        platform: "linux",
        isPackaged: true,
        channel: "production",
        env: { APPIMAGE: "/tmp/PicMe.AppImage" },
      }),
    ).toMatchObject({ portable: false, appImage: true });
  });
});
