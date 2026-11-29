import { randomUUID } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type {
  Session,
  SessionSummary,
} from "../../../shared/types";

const SAFE_ID = /^[a-zA-Z0-9_-]+$/;

export class SessionStore {
  constructor(private readonly root: string) {}

  async create(title = "New chat"): Promise<Session> {
    const now = Date.now();
    const session: Session = {
      id: randomUUID(),
      title,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.save(session);
    return session;
  }

  async save(session: Session): Promise<void> {
    if (!SAFE_ID.test(session.id)) {
      throw new Error("Invalid session id.");
    }
    await mkdir(this.root, { recursive: true });
    const filePath = this.path(session.id);
    const tempPath = `${filePath}.tmp`;
    await writeFile(tempPath, JSON.stringify(session, null, 2));
    await rename(tempPath, filePath);
  }

  async load(id: string): Promise<Session | null> {
    if (!SAFE_ID.test(id)) return null;
    try {
      const raw = await readFile(this.path(id), "utf8");
      const session = JSON.parse(raw) as Session;
      if (!session?.id || !Array.isArray(session.messages)) {
        return null;
      }
      return session;
    } catch {
      return null;
    }
  }

  async list(): Promise<SessionSummary[]> {
    await mkdir(this.root, { recursive: true });
    const files = await readdir(this.root);
    const summaries: SessionSummary[] = [];

    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      try {
        const raw = await readFile(join(this.root, file), "utf8");
        const session = JSON.parse(raw) as Session;
        if (!session?.id || !Array.isArray(session.messages)) {
          continue;
        }
        const lastImage = [...session.messages]
          .reverse()
          .find((message) => message.image)?.image;
        summaries.push({
          id: session.id,
          title: session.title || "New chat",
          updatedAt: session.updatedAt ?? 0,
          messageCount: session.messages.length,
          thumbnailUrl: lastImage?.url,
        });
      } catch {
        // Ignore corrupt session files.
      }
    }

    return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async delete(id: string): Promise<void> {
    if (!SAFE_ID.test(id)) return;
    await rm(this.path(id), { force: true });
  }

  private path(id: string): string {
    return join(this.root, `${id}.json`);
  }
}
