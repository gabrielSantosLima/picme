import { createServer, type Server } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FAKE_PNG_BASE64 } from "./fakeImage";
import { DglRunner } from "./DglRunner";
import { SdServerClient } from "./SdServerClient";

let server: Server | null = null;
let dir = "";

afterEach(async () => {
  server?.closeAllConnections();
  server?.close();
  server = null;
  if (dir) await rm(dir, { recursive: true, force: true });
});

type Scenario = "completed" | "failed" | "cancelled";

async function startServer(scenario: Scenario, outputDir: string) {
  let polls = 0;
  const calls: string[] = [];

  server = createServer((request, response) => {
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };

    if (request.url === "/sdcpp/v1/dgl/jobs") {
      request.resume();
      calls.push("submit");
      json(202, { id: "dgl-1", status: "queued" });
      return;
    }

    if (request.url === "/sdcpp/v1/jobs/dgl-1") {
      polls += 1;
      calls.push(`poll-${polls}`);

      if (scenario === "failed") {
        json(200, {
          id: "dgl-1",
          status: "failed",
          error: { message: "out of memory" },
        });
        return;
      }
      if (scenario === "cancelled") {
        json(200, { id: "dgl-1", status: "cancelled" });
        return;
      }
      if (polls < 2) {
        json(200, {
          id: "dgl-1",
          status: "running",
          progress: { stage: "sampling", completed: 4, total: 8 },
        });
        return;
      }

      void (async () => {
        const png = Buffer.from(FAKE_PNG_BASE64, "base64");
        await writeFile(join(outputDir, "frame-00.png"), png);
        await writeFile(join(outputDir, "frame-01.png"), png);
        await writeFile(join(outputDir, "notes.txt"), "ignored");
        json(200, { id: "dgl-1", status: "completed" });
      })();
      return;
    }

    if (request.url === "/sdcpp/v1/jobs/dgl-1/cancel") {
      request.resume();
      calls.push("cancel");
      json(200, { id: "dgl-1", status: "cancelled" });
      return;
    }

    response.writeHead(404);
    response.end();
  });

  await new Promise<void>((resolve) => {
    server?.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port =
    typeof address === "object" && address ? address.port : 0;

  return {
    client: new SdServerClient({
      baseUrl: `http://127.0.0.1:${port}`,
      apiKey: "test-key",
    }),
    calls,
  };
}

describe("DglRunner", () => {
  it("polls progress and reads saved frames", async () => {
    dir = await mkdtemp(join(tmpdir(), "picme-dgl-run-"));
    const { client, calls } = await startServer("completed", dir);
    const progress: number[] = [];

    const result = await new DglRunner({
      client,
      pollMs: 5,
    }).run(
      "# version: 0.0.0\nfn main() { return 1 }\n",
      dir,
      (event) => progress.push(event.step ?? -1),
      new AbortController().signal,
    );

    expect(result.frames).toHaveLength(2);
    expect(result.frames[0].subarray(0, 8)).toEqual(
      Buffer.from(FAKE_PNG_BASE64, "base64").subarray(0, 8),
    );
    expect(progress).toContain(4);
    expect(calls).toEqual(["submit", "poll-1", "poll-2"]);
  });

  it("surfaces job failures", async () => {
    dir = await mkdtemp(join(tmpdir(), "picme-dgl-run-"));
    const { client } = await startServer("failed", dir);

    await expect(
      new DglRunner({ client, pollMs: 5 }).run(
        "# version: 0.0.0\nfn main() { return 1 }\n",
        dir,
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow("out of memory");
  });

  it("cancels the job when the signal is aborted", async () => {
    dir = await mkdtemp(join(tmpdir(), "picme-dgl-run-"));
    const { client, calls } = await startServer("cancelled", dir);
    const controller = new AbortController();
    controller.abort();

    await expect(
      new DglRunner({ client, pollMs: 5 }).run(
        "# version: 0.0.0\nfn main() { return 1 }\n",
        dir,
        () => undefined,
        controller.signal,
      ),
    ).rejects.toThrow(/cancelled/i);
    expect(calls).toContain("cancel");
  });

  it("fails when no frames were written", async () => {
    dir = await mkdtemp(join(tmpdir(), "picme-dgl-run-"));
    const empty = await mkdtemp(join(tmpdir(), "picme-dgl-empty-"));
    const { client } = await startServer("completed", dir);

    try {
      await expect(
        new DglRunner({ client, pollMs: 5 }).run(
          "# version: 0.0.0\nfn main() { return 1 }\n",
          empty,
          () => undefined,
          new AbortController().signal,
        ),
      ).rejects.toThrow(/no frames/i);
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });
});
