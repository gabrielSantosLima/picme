export type Locale = "en" | "pt";

const en = {
  "app.tagline": "Local pixel art, generated on your machine.",
  "topBar.workspace": "Workspace",
  "topBar.shell": "Shell · M0",
  "topBar.settings": "Settings",
  "sidebar.newChat": "New chat",
  "sidebar.sessions": "Sessions",
  "sidebar.noSessions": "No sessions yet. Start a new chat.",
  "sidebar.footer": "Local · offline",
  "empty.title": "Describe what you want to create.",
  "empty.subtitle":
    "Characters, creatures, items, effects, scenes, tiles and UI icons — generated locally with Stable Diffusion 1.5.",
  "empty.chip.slime": "a green slime, pixel art, transparent background",
  "empty.chip.knight": "a knight helmet, 16-bit style",
  "empty.chip.chest": "a treasure chest, isometric",
  "empty.chip.forest": "a misty forest clearing, pixel art background",
  "empty.chip.tile": "a seamless stone floor tile",
  "empty.chip.potion": "a small health potion icon",
  "composer.placeholder": "Describe a sprite, scene or tile…",
  "composer.send": "Generate",
  "composer.hint": "Enter to send · Shift+Enter for a new line",
  "composer.size": "512 × 512",
  "composer.steps": "20 steps",
  "composer.seed": "Random seed",
  "chat.placeholderReply":
    "The chat shell is ready. Image generation arrives in M1.",
  "settings.title": "Settings",
  "settings.subtitle": "PicMe Desktop",
  "settings.language": "Language",
  "settings.language.en": "English",
  "settings.language.pt": "Português",
  "settings.about": "About",
  "settings.version": "Version",
  "settings.channel": "Channel",
  "settings.platform": "Platform",
  "settings.mode": "Build",
  "settings.mode.development": "Development",
  "settings.mode.packaged": "Packaged",
  "settings.github": "Project on GitHub",
  "settings.close": "Close",
  "settings.logs": "Logs live in the app data folder.",
  "settings.milestone": "Milestone M0 · chat shell only",
  "channel.development": "Dev",
  "channel.beta": "Beta",
  "channel.production": "Stable",
} as const;

export type MessageKey = keyof typeof en;

const pt: Record<MessageKey, string> = {
  "app.tagline": "Pixel art local, gerada na sua máquina.",
  "topBar.workspace": "Workspace",
  "topBar.shell": "Shell · M0",
  "topBar.settings": "Configurações",
  "sidebar.newChat": "Novo chat",
  "sidebar.sessions": "Sessões",
  "sidebar.noSessions": "Nenhuma sessão ainda. Comece um novo chat.",
  "sidebar.footer": "Local · offline",
  "empty.title": "Descreva o que você quer criar.",
  "empty.subtitle":
    "Personagens, criaturas, itens, efeitos, cenários, tiles e ícones de UI — gerados localmente com Stable Diffusion 1.5.",
  "empty.chip.slime": "um slime verde, pixel art, fundo transparente",
  "empty.chip.knight": "um elmo de cavaleiro, estilo 16-bit",
  "empty.chip.chest": "um baú de tesouro, isométrico",
  "empty.chip.forest": "uma clareira de floresta com névoa, cenário pixel art",
  "empty.chip.tile": "um tile de piso de pedra sem emendas",
  "empty.chip.potion": "um ícone de poção de vida",
  "composer.placeholder": "Descreva um sprite, cenário ou tile…",
  "composer.send": "Gerar",
  "composer.hint": "Enter envia · Shift+Enter quebra a linha",
  "composer.size": "512 × 512",
  "composer.steps": "20 steps",
  "composer.seed": "Seed aleatória",
  "chat.placeholderReply":
    "O shell do chat está pronto. A geração de imagens chega no M1.",
  "settings.title": "Configurações",
  "settings.subtitle": "PicMe Desktop",
  "settings.language": "Idioma",
  "settings.language.en": "English",
  "settings.language.pt": "Português",
  "settings.about": "Sobre",
  "settings.version": "Versão",
  "settings.channel": "Canal",
  "settings.platform": "Plataforma",
  "settings.mode": "Build",
  "settings.mode.development": "Desenvolvimento",
  "settings.mode.packaged": "Empacotado",
  "settings.github": "Projeto no GitHub",
  "settings.close": "Fechar",
  "settings.logs": "Os logs ficam na pasta de dados do app.",
  "settings.milestone": "Marco M0 · apenas o shell do chat",
  "channel.development": "Dev",
  "channel.beta": "Beta",
  "channel.production": "Estável",
};

const messages: Record<Locale, Record<MessageKey, string>> = { en, pt };

export function translate(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}

export function detectLocale(): Locale {
  const stored = window.localStorage.getItem("picme.locale");
  if (stored === "en" || stored === "pt") return stored;
  return navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
}
