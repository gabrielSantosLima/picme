import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Session } from "../../shared/types";
import { ImageStore } from "../domain/services/ImageStore";
import { SessionStore } from "../domain/services/SessionStore";
import { SessionController } from "./SessionController";

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "picme-session-controller-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("SessionController", () => {
  it("keeps pixel frame metadata when saving", async () => {
    const controller = new SessionController({
      sessions: new SessionStore(join(dir, "sessions")),
      images: new ImageStore(join(dir, "images")),
    });

    const session: Session = {
      id: "session-1",
      title: "slime",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        {
          id: "m1",
          role: "assistant",
          kind: "generation",
          text: "",
          assetType: "character",
          warnings: ["palette"],
          mode: "identity",
          images: [
            {
              id: "img-1",
              sessionId: "session-1",
              filePath: join(dir, "frame.png"),
              url: "picme://images/session-1/img-1.png",
              width: 64,
              height: 64,
              seed: 1,
              params: {
                prompt: "slime",
                negativePrompt: "",
                width: 512,
                height: 512,
                steps: 20,
                cfgScale: 7,
                seed: 1,
                sampler: "euler",
              },
              elapsedMs: 100,
              createdAt: Date.now(),
              assetType: "character",
            },
          ],
        },
      ],
    };

    await controller.save(session);
    const loaded = await controller.load("session-1");

    expect(loaded?.messages[0].assetType).toBe("character");
    expect(loaded?.messages[0].mode).toBe("identity");
    expect(loaded?.messages[0].warnings).toEqual(["palette"]);
    expect(loaded?.messages[0].images).toHaveLength(1);
  });
});
