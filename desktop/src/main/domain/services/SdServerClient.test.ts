import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { SdServerClient } from "./SdServerClient";
import { FAKE_PNG_BASE64 } from "./fakeImage";

let server: Server | null = null;

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = null;
});

async function startServer() {
  server = createServer((request, response) => {
    if (request.headers.authorization !== "Bearer test-key") {
      response.writeHead(401);
      response.end();
      return;
    }

    if (request.url === "/sdcpp/v1/capabilities") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ model: { name: "sd15" } }));
      return;
    }

    if (request.url === "/sdcpp/v1/img_gen") {
      request.resume();
      response.writeHead(202, { "content-type": "application/json" });
      response.end(JSON.stringify({ id: "job-1", status: "queued" }));
      return;
    }

    if (request.url === "/sdcpp/v1/jobs/job-1") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          id: "job-1",
          status: "completed",
          result: { images: [{ b64_json: FAKE_PNG_BASE64 }] },
        }),
      );
      return;
    }

    if (request.url === "/sdcpp/v1/jobs/job-1/cancel") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end("{}");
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
  return new SdServerClient({
    baseUrl: `http://127.0.0.1:${port}`,
    apiKey: "test-key",
  });
}

describe("SdServerClient", () => {
  it("checks capabilities, submits, polls and cancels", async () => {
    const client = await startServer();

    const capabilities = await client.capabilities();
    expect(capabilities).toMatchObject({ model: { name: "sd15" } });

    const job = await client.submit({ prompt: "test" });
    expect(job.id).toBe("job-1");

    const status = await client.job("job-1");
    expect(status.status).toBe("completed");
    expect(status.result?.images?.[0]?.b64_json).toBe(
      FAKE_PNG_BASE64,
    );

    await expect(client.cancel("job-1")).resolves.toBeUndefined();
  });
});
