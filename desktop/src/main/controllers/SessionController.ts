import { z } from "zod";
import type { Session } from "../../shared/types";
import type { ImageStore } from "../domain/services/ImageStore";
import type { SessionStore } from "../domain/services/SessionStore";

const idSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

const messageSchema = z.object({
  id: z.string().min(1).max(128),
  role: z.enum(["user", "assistant"]),
  kind: z.enum(["text", "generation", "error"]),
  text: z.string().max(20_000),
  jobId: z.string().max(128).optional(),
  image: z.unknown().optional(),
  images: z.unknown().optional(),
  assetType: z
    .enum([
      "character",
      "creature",
      "item",
      "effect",
      "scene",
      "tile",
      "ui",
    ])
    .optional(),
  warnings: z.array(z.string()).optional(),
  mode: z.string().max(32).optional(),
  params: z.unknown().optional(),
  cancelled: z.boolean().optional(),
});

const sessionSchema = z.object({
  id: idSchema,
  title: z.string().max(120),
  messages: z.array(messageSchema).max(500),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export class SessionController {
  constructor(
    private readonly deps: {
      sessions: SessionStore;
      images: ImageStore;
    },
  ) {}

  list() {
    return this.deps.sessions.list();
  }

  create() {
    return this.deps.sessions.create();
  }

  load(id: string) {
    return this.deps.sessions.load(idSchema.parse(id));
  }

  async save(input: Session): Promise<void> {
    const session = sessionSchema.parse(input) as Session;
    await this.deps.sessions.save({
      ...session,
      updatedAt: Date.now(),
    });
  }

  async delete(id: string): Promise<void> {
    const sessionId = idSchema.parse(id);
    await this.deps.sessions.delete(sessionId);
    await this.deps.images.removeSession(sessionId);
  }
}
