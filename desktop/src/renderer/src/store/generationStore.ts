import type { GenerationOptions } from "@shared/types";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type { GenerationOptions } from "@shared/types";

export const DEFAULT_GENERATION_OPTIONS: GenerationOptions = {
  negativePrompt: "",
  width: 512,
  height: 512,
  steps: 20,
  cfgScale: 7,
  seed: -1,
  sampler: "euler_a",
  pixelSize: 0,
};

type GenerationState = {
  options: GenerationOptions;
  setOptions: (patch: Partial<GenerationOptions>) => void;
  reset: () => void;
};

export const useGenerationStore = create<GenerationState>()(
  persist(
    (set) => ({
      options: { ...DEFAULT_GENERATION_OPTIONS },
      setOptions: (patch) =>
        set((state) => ({
          options: { ...state.options, ...patch },
        })),
      reset: () => set({ options: { ...DEFAULT_GENERATION_OPTIONS } }),
    }),
    {
      name: "picme.generation",
      merge: (persisted, current) => {
        const saved = persisted as
          | Partial<GenerationState>
          | undefined;
        return {
          ...current,
          ...saved,
          options: {
            ...current.options,
            ...(saved?.options ?? {}),
          },
        };
      },
    },
  ),
);
