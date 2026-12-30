import { z } from "zod";
import type { AppSettings } from "../../shared/types";
import type { SettingsStore } from "../domain/services/SettingsStore";

const generationSchema = z
  .object({
    negativePrompt: z.string().max(2000).optional(),
    width: z
      .number()
      .int()
      .min(256)
      .max(768)
      .refine((value) => value % 8 === 0)
      .optional(),
    height: z
      .number()
      .int()
      .min(256)
      .max(768)
      .refine((value) => value % 8 === 0)
      .optional(),
    steps: z.number().int().min(1).max(50).optional(),
    cfgScale: z.number().min(1).max(20).optional(),
    seed: z.number().int().min(-1).optional(),
    sampler: z.string().min(1).max(50).optional(),
    pixelSize: z
      .union([
        z.literal(0),
        z.literal(16),
        z.literal(32),
        z.literal(64),
      ])
      .optional(),
  })
  .strict();

const settingsSchema = z
  .object({
    locale: z.enum(["en", "pt"]).nullable().optional(),
    generation: generationSchema.optional(),
    lastSessionId: z
      .string()
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/)
      .nullable()
      .optional(),
  })
  .strict();

export class SettingsController {
  constructor(private readonly settings: SettingsStore) {}

  get(): Promise<AppSettings> {
    return this.settings.load();
  }

  save(patch: Partial<AppSettings>): Promise<AppSettings> {
    const parsed = settingsSchema.parse(patch);
    return this.settings.save(parsed as Partial<AppSettings>);
  }
}
