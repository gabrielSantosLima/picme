import { describe, expect, it } from "vitest";
import type { GenerationParams } from "../../../shared/types";
import { FakeBackend } from "./FakeBackend";

const params: GenerationParams = {
  prompt: "a test sprite",
  negativePrompt: "",
  width: 512,
  height: 512,
  steps: 4,
  cfgScale: 7,
  seed: -1,
  sampler: "euler_a",
};

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

describe("FakeBackend", () => {
  it("emits progress and returns a PNG", async () => {
    const backend = new FakeBackend();
    const stages: string[] = [];

    const result = await backend.generate(
      params,
      (progress) => stages.push(progress.stage),
      new AbortController().signal,
    );

    expect(stages).toEqual([
      "preparing",
      "conditioning",
      "sampling",
      "sampling",
      "sampling",
      "sampling",
      "vae_decode",
      "encoding",
    ]);
    expect(result.png.subarray(0, 8)).toEqual(PNG_SIGNATURE);
    expect(result.seed).toBe(424242);
  });

  it("stops when the signal is aborted", async () => {
    const backend = new FakeBackend();
    const controller = new AbortController();
    const promise = backend.generate(
      params,
      () => {},
      controller.signal,
    );

    controller.abort();

    await expect(promise).rejects.toThrow("Generation cancelled.");
  });
});
