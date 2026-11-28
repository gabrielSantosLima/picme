import { create } from "zustand";
import { detectLocale, type Locale } from "../i18n";

type UiState = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  locale: detectLocale(),
  setLocale: (locale) => {
    window.localStorage.setItem("picme.locale", locale);
    set({ locale });
  },
  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
}));
