import type { AppSettings } from "@shared/types";
import { useEffect } from "react";
import { useChatStore } from "../store/chatStore";
import { useGenerationStore } from "../store/generationStore";
import { useUiStore } from "../store/uiStore";

export function useSettingsSync(): void {
  useEffect(() => {
    let cancelled = false;

    void window.picme
      .getSettings()
      .then((settings) => {
        if (cancelled) return;
        if (settings.locale) {
          useUiStore.getState().setLocale(settings.locale);
        }
        useGenerationStore
          .getState()
          .setOptions(settings.generation);
      })
      .catch((error) => console.error("settings:get", error));

    let pending: Partial<AppSettings> = {};
    let timer: number | null = null;

    const queue = (patch: Partial<AppSettings>) => {
      pending = { ...pending, ...patch };
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = pending;
        pending = {};
        timer = null;
        void window.picme
          .saveSettings(next)
          .catch((error) => console.error("settings:save", error));
      }, 300);
    };

    const unsubUi = useUiStore.subscribe((state, previous) => {
      if (state.locale !== previous.locale) {
        queue({ locale: state.locale });
      }
    });

    const unsubGeneration = useGenerationStore.subscribe(
      (state, previous) => {
        if (state.options !== previous.options) {
          queue({ generation: state.options });
        }
      },
    );

    const unsubChat = useChatStore.subscribe((state, previous) => {
      if (
        state.activeSessionId !== previous.activeSessionId &&
        state.activeSessionId
      ) {
        queue({ lastSessionId: state.activeSessionId });
      }
    });

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      unsubUi();
      unsubGeneration();
      unsubChat();
    };
  }, []);
}
