import {
  mkdtemp,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import type { Session } from "../../../shared/types";
import { SessionStore } from "./SessionStore";

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "picme-sessions-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("SessionStore", () => {
  it("creates, saves, loads and lists sessions", async () => {
    const store = new SessionStore(dir);
    const created = await store.create();

    expect(created.title).toBe("New chat");

    const session: Session = {
      ...created,
      title: "A slime",
      messages: [
        {
          id: "m1",
          role: "user",
          kind: "text",
          text: "a slime",
        },
      ],
      updatedAt: Date.now(),
    };
    await store.save(session);

    const loaded = await store.load(session.id);
    expect(loaded?.title).toBe("A slime");
    expect(loaded?.messages).toHaveLength(1);

    const list = await store.list();
    expect(list[0]).toMatchObject({
      id: session.id,
      title: "A slime",
      messageCount: 1,
    });
  });

  it("skips corrupt files and deletes sessions", async () => {
    const store = new SessionStore(dir);
    const created = await store.create();
    await writeFile(join(dir, "broken.json"), "{not json");
    await writeFile(join(dir, "ignore.txt"), "x");

    const list = await store.list();
    expect(list.map((session) => session.id)).toEqual([
      created.id,
    ]);

    await store.delete(created.id);
    expect(await store.load(created.id)).toBeNull();
  });
});
