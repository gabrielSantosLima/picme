import type { PicmeApi } from "@shared/types";

declare global {
  interface Window {
    picme: PicmeApi;
  }
}

export {};
