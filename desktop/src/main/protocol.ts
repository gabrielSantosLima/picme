import { readFile } from "node:fs/promises";
import { protocol } from "electron";
import type { ImageStore } from "./domain/services/ImageStore";

export function registerImageProtocol(images: ImageStore): void {
  protocol.handle("picme", async (request) => {
    const url = new URL(request.url);
    if (url.host !== "images") {
      return new Response("Not found", { status: 404 });
    }

    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 2) {
      return new Response("Not found", { status: 404 });
    }

    const [sessionId, fileName] = segments;
    if (!fileName.toLowerCase().endsWith(".png")) {
      return new Response("Not found", { status: 404 });
    }

    const imageId = fileName.slice(0, -4);
    const filePath = images.resolve(sessionId, imageId);
    if (!filePath) {
      return new Response("Forbidden", { status: 403 });
    }

    try {
      const data = await readFile(filePath);
      return new Response(new Uint8Array(data), {
        headers: {
          "content-type": "image/png",
          "cache-control": "no-store",
        },
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}
