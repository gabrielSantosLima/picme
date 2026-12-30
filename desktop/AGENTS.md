# AGENTS.md

Guidance for agents working in `desktop/`.

## Project

PicMe Desktop is an Electron app that generates pixel art locally with Stable
Diffusion 1.5 through `stable-diffusion.cpp`. It is a separate product from the
web app at the repository root: never import from `../src`.

## Language

- Code, identifiers, comments, commit messages and docs are written in English.
- UI strings are localized in English and Portuguese in
  `src/renderer/src/i18n.ts`. This is the only exception to the
  repository-wide English rule.

## Architecture

```
entities <- services <- useCases <- controllers <- IPC/preload <- renderer
```

- `src/main/domain/entities` — domain data.
- `src/main/domain/services` — inference, storage, downloads.
- `src/main/domain/useCases` — one class, one `execute`, dependencies injected.
- `src/main/controllers` — thin IPC adapters.
- `src/preload` — typed `contextBridge` surface only.
- `src/renderer` — React UI; never touches Node, files or HTTP.
- `src/shared` — types and pure pixel-art helpers.

## Commands

```bash
npm install
npm run fetch:bin
npm run dev
npm run dev:beta
npm run build
npm run typecheck
npm run lint
npm test
npm run smoke:ui -- --fake
npm run smoke:ui -- --fake --options
npm run smoke:ui -- --error
npm run smoke:ui -- --cancel
npm run smoke:ui -- --generate --result
npm run smoke:ui -- --fake --sessions
npm run smoke:ui -- --fake --settings
npm run smoke:ui -- --fake --pixel
npm run smoke:ui -- --fake --asset=scene
node scripts/reference-generate.mjs --reference ref.png --prompt "..." --out out.png
npm run icons
npm run dist
npm run dist:beta
npm run dist:win
npm run dist:linux
```

Run `npm run typecheck`, `npm run lint` and `npm test` after changes.

## Local runtime

- `scripts/fetch-bin.mjs` downloads the pinned sd.cpp build into
  `resources/bin/<platform>-<arch>`. The folder is gitignored; `predev` and
  `prebuild` run the script automatically.
- The model is downloaded into the app's `userData/models/checkpoints` folder
  and verified with SHA-256 before it is marked ready.
- `PICME_FAKE_BACKEND=1` switches to a deterministic fake image, so the UI can
  be tested without the 1.76 GB model.
- `npm run smoke:ui -- --fake` prints the rendered UI text through the Electron
  debugging protocol. `--options` checks the generation settings modal,
  `--error` and `--cancel` check error/cancel with retry, `--download` checks
  the first-run download, `--generate --result` checks the result actions,
  `--sessions` checks creating and switching sessions, `--settings` checks the
  diagnostics and updates panels, `--pixel` runs the character asset flow, and
  `--packaged` tests `dist/win-unpacked/PicMe.exe`.
- `PICME_PIXEL_PACK_DIR` overrides the pixel-art model pack directory for
  development (default `userData/models/pixel`).
- `PICME_EXPORT_DIR` makes `export:save` write without a dialog (smoke tests).
- Services: `StableDiffusionBackend` (sd-server process and HTTP client),
  `ModelDownloader`, `HardwareProbe`, `ImageStore`, `SessionStore`,
  `SettingsStore`, `UpdateService` and `SdServerClient`.

## Persistence

- Sessions live in `userData/sessions/<id>.json` and are written atomically.
- Images live in `userData/images/<sessionId>/<imageId>.png`. Deleting a
  session removes its image folder.
- Settings live in `userData/settings.json` (locale, generation defaults and
  last session id).
- The Settings dialog opens the logs and data folders and copies a diagnostics
  summary.

## Channels

| Channel | appId | productName | userData |
| --- | --- | --- | --- |
| development | `com.picme.desktop.dev` | PicMe Dev | `PicMe-dev` |
| beta | `com.picme.desktop.beta` | PicMe Beta | `PicMe-beta` |
| production | `com.picme.desktop` | PicMe | `PicMe` |

`PICME_CHANNEL` overrides the channel. Unpackaged builds default to
development; packaged builds read `package.json.channel`.

## Pixel art

- Single generation engine: SDXL `SpriteShaper` plus the `pixel-art-xl`
  LoRA. Every chat message generates pixel art; there is no asset-type
  classification or picker.
- Recipe: `src/shared/pixelart/recipes.ts` defines one `PIXEL_ART_RECIPE`
  (1024x1024, 20 steps, cfg 7, `euler_a`, LoRA `pixel-art-xl`).
- Planning: `src/shared/pixelart/plan.ts` appends the `pixel art` term, the
  `pixel` LoRA trigger and the style negative prompt, and forwards step, cfg
  and sampler overrides from the composer.
- DGL: `src/shared/pixelart/dgl.ts` emits the SDXL still program
  (`buildSdxlStillScript`: UNet, LoRA, text encoder, VAE
  `conv_scale = 0.03125`). There is no SD1.5, animation, pose, reference,
  ControlNet or IP-Adapter path.
- Execution: `DglRunner` submits to `/sdcpp/v1/dgl/jobs`, polls, cancels and
  reads the saved frame. `sd-server` runs with `--model-dir` so DGL can read
  the model pack.
- Pipeline: `GeneratePixelArt` plans the SDXL script, runs DGL, saves the
  still through `ImageStore` and returns one image.
- Model pack: `pixelPackManifest.ts` pins SpriteShaper (6.9 GB) and the
  `pixel-art-xl` LoRA as the only pixel-art models. `PixelPackDownloader`
  reuses `ModelDownloader`; the composer downloads the pack on demand.
- Renderer: the composer has no asset picker; results are persisted as
  `images` on the session message and shown as an image card. The existing
  pure post-processing helpers remain in `shared/pixelart/postprocess.ts` but
  are not applied to the generated still.
- Export: `src/renderer/src/export/assetExport.ts` keeps the sheet/GIF/ZIP/
  tileset helpers for future multi-frame use; single images download as PNG.
- Pixel post-processing (optional): composer toggle cycles off → 64×64 → 32×32
  → 16×16 → off; state persists and starts off. When active, `plan.ts` adds
  `plain solid magenta background`, `ImagePostProcess` applies the dominant-cell
  pixelize pipeline from `shared/pixelart/pixelize.ts` (magenta/border key,
  hard alpha, 16-color palette, no dithering/outline, orphan cleanup) and saves
  the final PNG at the chosen target size. Toggle applies only to new
  generations.
- Research LoRA migration: `npm run migrate:lora -- --list` lists checkpoints
  under `research/training/outputs/`; pass `--checkpoint <step|path>` to select
  one, optionally `--dry-run`, `--release-tag`, `--artifact-name`, `--trigger`,
  `--weight`, and `--upload-release`. The script updates the `xlLora` entry in
  `pixelPackManifest.ts`, `PIXEL_STYLE_TRIGGER` in `plan.ts`, and
  `PIXEL_LORA_WEIGHT` in `dgl.ts`, stages the artifact under
  `research/training/outputs/exports/`, and runs desktop typecheck, lint and
  tests unless `--skip-verify` is passed. No checkpoint is hardcoded in the app.

## Updates

- `electron-updater` runs only in packaged production builds on Windows NSIS
  and Linux AppImage.
- Beta, portable and `.deb` builds show a link to the release page; development
  builds show the section as disabled.
- `autoDownload` is off: the user confirms the download and the restart.
- Update state flows through `update:status` events and the `update:*` IPC.

## Milestones

See `PLAN.md`. M0 is the scaffold, M1 the local inference core, M2 the chat UX,
M3 persistence, M4 packaging and updates, and M5.0 the recipe schema plus the
DGL spike. The pixel-art pipeline continues in M5.1; do not add M5 pipeline
code before its milestone.

## Releases

Desktop releases use `desktop-v<version>` tags so they do not collide with the
web app's `v<version>` tags. Use the `Desktop Release` or
`Desktop Release Beta` workflow at the repository root.

## Commits

Use `feat:`, `fix:`, `refactor:` or `chore:`. Do not add AI attribution or
co-author trailers.
