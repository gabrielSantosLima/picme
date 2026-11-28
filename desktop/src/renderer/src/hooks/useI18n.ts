import { translate, type MessageKey } from "../i18n";
import { useUiStore } from "../store/uiStore";

export function useI18n() {
  const locale = useUiStore((state) => state.locale);
  const setLocale = useUiStore((state) => state.setLocale);
  const t = (
    key: MessageKey,
    params?: Record<string, string | number>,
  ) => translate(locale, key, params);

  return { locale, setLocale, t };
}
