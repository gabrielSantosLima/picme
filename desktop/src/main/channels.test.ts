import { describe, expect, it } from "vitest";
import { resolveChannel } from "./channels";

describe("resolveChannel", () => {
  it("uses an explicit channel", () => {
    expect(
      resolveChannel({ requested: "beta", isPackaged: true }),
    ).toBe("beta");
  });

  it("ignores an unknown channel", () => {
    expect(
      resolveChannel({ requested: "nightly", isPackaged: true }),
    ).toBe("production");
  });

  it("uses development when the app is not packaged", () => {
    expect(resolveChannel({ isPackaged: false })).toBe("development");
  });

  it("uses beta from package metadata", () => {
    expect(
      resolveChannel({ isPackaged: true, packageChannel: "beta" }),
    ).toBe("beta");
  });

  it("defaults to production", () => {
    expect(resolveChannel({ isPackaged: true })).toBe("production");
  });
});
