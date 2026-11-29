import type { AssetType } from "./recipes";

const KEYWORDS: Record<AssetType, string[]> = {
  tile: ["tile", "tileset", "floor", "wall", "seamless", "texture"],
  ui: ["icon", "button", "frame", "panel", "cursor", "hud"],
  effect: [
    "explosion",
    "fire",
    "flame",
    "magic",
    "spell",
    "smoke",
    "spark",
    "lightning",
    "portal",
  ],
  scene: [
    "scene",
    "background",
    "landscape",
    "forest",
    "room",
    "sky",
    "cave",
    "dungeon",
    "city",
  ],
  creature: [
    "creature",
    "dragon",
    "bat",
    "spider",
    "wolf",
    "monster",
    "beast",
    "slime",
  ],
  item: [
    "item",
    "sword",
    "potion",
    "chest",
    "shield",
    "coin",
    "gem",
    "key",
    "weapon",
    "armor",
    "helmet",
  ],
  character: [
    "character",
    "knight",
    "mage",
    "wizard",
    "warrior",
    "hero",
    "walk",
    "run",
    "idle",
    "attack",
  ],
};

const ORDER: AssetType[] = [
  "tile",
  "ui",
  "effect",
  "scene",
  "creature",
  "item",
  "character",
];

export function inferAssetType(prompt: string): AssetType | null {
  const text = prompt.toLowerCase();
  for (const type of ORDER) {
    if (
      KEYWORDS[type].some((keyword) =>
        new RegExp(`\\b${keyword}\\b`).test(text),
      )
    ) {
      return type;
    }
  }
  return null;
}
