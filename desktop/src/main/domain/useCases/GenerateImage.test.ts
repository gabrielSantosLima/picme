import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { GenerationParams } from "../../../shared/types";
import { FakeBackend } from "../services/FakeBackend";
import { ImageStore } from "../services/ImageStore";
import { GenerateImage } from "./GenerateImage";

const params: GenerationParams = {
  prompt: "a test sprite",
  negativePrompt: "",
  width: 512,
  height: 512,
  steps: 4,
  cfgScale: 7,
  seed: 1234,
  sampler: "euler_a",
};

let dir: string | null = null;

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = null;
});

describe("GenerateImage", () => {
  it("saves the image and returns its url", async () => {
    dir = await mkdtemp(join(tmpdir(), "picme-generate-"));
    const useCase = new GenerateImage({
      backend: new FakeBackend(),
      images: new ImageStore(dir),
    });

    const image = await useCase.execute(
      "test-session",
      params,
      () => {},
      new AbortController().signal,
    );

    expect(image.url).toBe(
      `picme://images/test-session/${image.id}.png`,
    );
    expect(image.seed).toBe(1234);
    const data = await readFile(image.filePath);
    expect(data.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
  });
});
