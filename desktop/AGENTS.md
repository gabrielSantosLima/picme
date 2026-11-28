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
npm run dev
npm run dev:beta
npm run build
npm run typecheck
npm run lint
npm test
npm run icons
npm run dist:win
npm run dist:linux
```

Run `npm run typecheck`, `npm run lint` and `npm test` after changes.

## Channels

| Channel | appId | productName | userData |
| --- | --- | --- | --- |
| development | `com.picme.desktop.dev` | PicMe Dev | `PicMe-dev` |
| beta | `com.picme.desktop.beta` | PicMe Beta | `PicMe-beta` |
| production | `com.picme.desktop` | PicMe | `PicMe` |

`PICME_CHANNEL` overrides the channel. Unpackaged builds default to
development; packaged builds read `package.json.channel`.

## Milestones

See `PLAN.md`. M0 is the scaffold and chat shell. The pixel-art pipeline is M5;
do not add inference before M1.

## Releases

Desktop releases use `desktop-v<version>` tags so they do not collide with the
web app's `v<version>` tags. Use the `Desktop Release` or
`Desktop Release Beta` workflow at the repository root.

## Commits

Use `feat:`, `fix:`, `refactor:` or `chore:`. Do not add AI attribution or
co-author trailers.
