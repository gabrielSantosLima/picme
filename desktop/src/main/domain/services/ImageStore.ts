import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SAFE_ID = /^[a-zA-Z0-9_-]+$/;

export class ImageStore {
  constructor(private readonly root: string) {}

  async save(sessionId: string, imageId: string, png: Buffer): Promise<string> {
    if (!SAFE_ID.test(sessionId) || !SAFE_ID.test(imageId)) {
      throw new Error("Invalid image identifier.");
    }
    const dir = join(this.root, sessionId);
    await mkdir(dir, { recursive: true });
    const filePath = join(dir, `${imageId}.png`);
    await writeFile(filePath, png);
    return filePath;
  }

  resolve(sessionId: string, imageId: string): string | null {
    if (!SAFE_ID.test(sessionId) || !SAFE_ID.test(imageId)) return null;
    return join(this.root, sessionId, `${imageId}.png`);
  }

  toUrl(sessionId: string, imageId: string): string {
    return `picme://images/${sessionId}/${imageId}.png`;
  }

  async removeSession(sessionId: string): Promise<void> {
    if (!SAFE_ID.test(sessionId)) return;
    await rm(join(this.root, sessionId), {
      recursive: true,
      force: true,
    });
  }
}
