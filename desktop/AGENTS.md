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

## Pixel art (M5)

- Recipes: `src/shared/pixelart/recipes.ts` defines the seven asset types
  (character, creature, item, effect, scene, tile, ui) as plain data.
- Planning: `src/shared/pixelart/plan.ts` resolves overrides and the DGL
  fallback mode (full, controlled, identity, fast, seamless, img_gen). It builds
  the per-type positive and negative prompts: no duplicated `background` term,
  a magenta background clause only for transparent recipes, framing hints for
  item/UI/character/creature, and the `pixel` LoRA trigger only for DGL.
- DGL: `src/shared/pixelart/dgl.ts` generates the per-type program. Generated
  programs are compiled by the real `sd-cli --check` in a conditional test.
- Poses: `src/shared/pixelart/poses.ts` renders the COCO-18 OpenPose walk
  hint with the canonical limb colors and a profile stride
  (`renderOpenPoseWalk`); the older front-view `renderWalkPoses` stays for
  compatibility. `PoseHints` writes the COCO-18 hints per job. `GeneratePixelArt` uses it
  when the recipe asks for openpose and the ControlNet file exists, so the
  character recipe reaches `full` (reference + pose + motion).
- Post-processing: `src/shared/pixelart/postprocess.ts` contains pure
  functions for downscaling, palette extraction, ordered dithering, background
  keying, outlines, metrics, sheet composition and recipe-driven
  post-processing. `postProcessAll` extracts one palette for every frame of a
  generation and applies ordered dithering when the recipe asks for it.
- Execution: `DglRunner` submits to `/sdcpp/v1/dgl/jobs`, polls, cancels and
  reads the saved frames. `sd-server` runs with `--model-dir` so DGL can read
  the model pack.
- Pipeline: `GeneratePixelArt` generates a reference still with the DGL
  `buildStillScript` (LoRA included, same prompt and seed) when the recipe uses
  IP-Adapter, plans the DGL program, runs it, post-processes every frame with
  `pngjs` and saves the frames through `ImageStore`. Still types (item, scene,
  ui) keep using `img_gen`; animated and tile types use DGL.
- Model pack: `pixelPackManifest.ts` pins the pixel-art LoRA (Pixel F2 /
  `zenafey/pixel_f2`, MIT, trigger `pixel`, weight 0.5), the motion module,
  CLIP Vision, IP-Adapter and
  OpenPose ControlNet (URL, size, SHA-256); `PixelPackDownloader` reuses
  `ModelDownloader`. The composer downloads it on demand. The LoRA only applies
  to DGL runs (animated and tile recipes); still types keep using `img_gen`.
- Renderer: the composer asset picker selects the type (with an Auto heuristic)
  and shows a read-only recipe summary. Pixel results are persisted as `images`
  on the session message and shown as a frame strip.
- Export: `src/renderer/src/export/assetExport.ts` builds the sheet, GIF, ZIP
  and tileset with `gifenc`/`jszip`; frames are read through `image:read` and
  written through `export:save`.
- Validation: `validateFrames` applies per-type thresholds and returns warning
  keys; `validatePngs` runs it on encoded frames in the main process. Warnings
  and the fallback mode are stored on the session message and shown on the
  result card. Transparent recipes also remove fully isolated pixels after
  background keying, and the scene keeps ordered dithering off.
- Scene recipes export with a crisp 2x/4x nearest upscale; tile recipes blend
  opposing edges and save a 3x3 tileset atlas as the second image.
- Effects use the fast DGL mode, creatures default to identity (no pose), and
  UI icons are 16x16 stills with the fixed 8-color palette. Characters use the
  procedural walk poses when the ControlNet model is installed.
- Both modules are unit-tested and safe to import from the renderer.
- The M5.0 spike ran the full DGL combo on 8 GB with AnimateDiff v3 (the
  Lightning module is rejected), IP-Adapter, OpenPose ControlNet and LoRA. See
  `PLAN.md` section 13.7 for the findings and DGL constraints.
- Do not add DGL scripts to the repo; `DglScriptBuilder` generates them from
  the recipe.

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
