import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { ModelDownloader } from "./ModelDownloader";

const payload = Buffer.from("picme model payload for tests");
const sha256 = createHash("sha256").update(payload).digest("hex");

let server: Server | null = null;
let dir = "";
let sawRange: string | null = null;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "picme-model-"));
  sawRange = null;
});

afterEach(async () => {
  server?.closeAllConnections();
  server?.close();
  server = null;
  await rm(dir, { recursive: true, force: true });
});

async function startServer(): Promise<string> {
  server = createServer((request, response) => {
    const range = request.headers.range;
    sawRange = typeof range === "string" ? range : null;

    if (typeof range === "string" && range.startsWith("bytes=")) {
      const start = Number(range.slice(6).split("-")[0]);
      response.writeHead(206, {
        "content-type": "application/octet-stream",
        "content-range": `bytes ${start}-${payload.length - 1}/${payload.length}`,
        "content-length": payload.length - start,
      });
      response.end(payload.subarray(start));
      return;
    }

    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": payload.length,
    });
    response.end(payload);
  });

  await new Promise<void>((resolve) => {
    server?.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port =
    typeof address === "object" && address ? address.port : 0;
  return `http://127.0.0.1:${port}/model.bin`;
}

function makeDownloader(url: string, checksum = sha256) {
  return new ModelDownloader({
    path: join(dir, "model.bin"),
    url,
    size: payload.length,
    sha256: checksum,
    fileName: "model.bin",
  });
}

describe("ModelDownloader", () => {
  it("downloads, verifies and marks the model ready", async () => {
    const url = await startServer();
    const downloader = makeDownloader(url);
    const states: string[] = [];

    await downloader.download(
      () => {},
      (state) => states.push(state),
      new AbortController().signal,
    );

    expect(states).toContain("downloading");
    expect(states).toContain("verifying");
    expect(states.at(-1)).toBe("ready");
    expect(await readFile(join(dir, "model.bin"))).toEqual(payload);
    expect((await downloader.status()).state).toBe("ready");
  });

  it("resumes a partial download with a Range request", async () => {
    const partPath = join(dir, "model.bin.part");
    await writeFile(partPath, payload.subarray(0, 5));
    const url = await startServer();
    const downloader = makeDownloader(url);

    await downloader.download(
      () => {},
      () => {},
      new AbortController().signal,
    );

    expect(sawRange).toBe("bytes=5-");
    expect(await readFile(join(dir, "model.bin"))).toEqual(payload);
  });

  it("rejects a checksum mismatch and removes the part file", async () => {
    const url = await startServer();
    const downloader = makeDownloader(url, "0".repeat(64));

    await expect(
      downloader.download(
        () => {},
        () => {},
        new AbortController().signal,
      ),
    ).rejects.toThrow("checksum");

    expect(existsSync(join(dir, "model.bin.part"))).toBe(false);
  });
});
