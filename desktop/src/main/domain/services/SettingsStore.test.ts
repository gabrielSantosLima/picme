import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  DEFAULT_SETTINGS,
  SettingsStore,
} from "./SettingsStore";

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "picme-settings-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("SettingsStore", () => {
  it("returns defaults when the file is missing", async () => {
    const store = new SettingsStore(join(dir, "settings.json"));
    const settings = await store.load();

    expect(settings.locale).toBeNull();
    expect(settings.generation).toEqual(DEFAULT_SETTINGS.generation);
    expect(settings.lastSessionId).toBeNull();
  });

  it("merges patches and persists them", async () => {
    const store = new SettingsStore(join(dir, "settings.json"));
    await store.save({
      locale: "pt",
      generation: {
        ...DEFAULT_SETTINGS.generation,
        steps: 8,
        seed: 1234,
      },
      lastSessionId: "session-1",
    });

    const loaded = await store.load();
    expect(loaded.locale).toBe("pt");
    expect(loaded.generation.steps).toBe(8);
    expect(loaded.generation.seed).toBe(1234);
    expect(loaded.lastSessionId).toBe("session-1");
    expect(loaded.generation.sampler).toBe(
      DEFAULT_SETTINGS.generation.sampler,
    );
  });
});
