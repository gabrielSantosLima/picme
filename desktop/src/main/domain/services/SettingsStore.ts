import {
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises";
import { dirname } from "node:path";
import type { AppSettings } from "../../../shared/types";

export const DEFAULT_SETTINGS: AppSettings = {
  locale: null,
  generation: {
    negativePrompt: "",
    width: 512,
    height: 512,
    steps: 20,
    cfgScale: 7,
    seed: -1,
    sampler: "euler_a",
    pixelSize: 0,
  },
  lastSessionId: null,
};

export class SettingsStore {
  constructor(private readonly filePath: string) {}

  async load(): Promise<AppSettings> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        generation: {
          ...DEFAULT_SETTINGS.generation,
          ...(parsed.generation ?? {}),
        },
      };
    } catch {
      return {
        ...DEFAULT_SETTINGS,
        generation: { ...DEFAULT_SETTINGS.generation },
      };
    }
  }

  async save(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.load();
    const next: AppSettings = {
      ...current,
      ...patch,
      generation: {
        ...current.generation,
        ...(patch.generation ?? {}),
      },
    };

    await mkdir(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    await writeFile(tempPath, JSON.stringify(next, null, 2));
    await rename(tempPath, this.filePath);
    return next;
  }
}
