# Datasets

Dataset collection and curation for the research LoRA candidate.

- `raw/` — source sheets and local metadata (ignored)
- `candidates/` — extracted candidate crops and review sheets (ignored)
- `curated/` — approved sprites, manifests and captions (ignored)
- `reports/` — exploration reports and contact sheets (ignored)
- `scripts/` — collection, extraction, normalization and report scripts

Source: one SNES-era pixel-art reference (alias `source-b`). Initial target:
75 images balanced across `character`, `creature`, `item`, `effect`, `scene`
and `tile`.

Curation standard: every sprite asset must be complete (self-contained, no
partial pieces) and have a transparent background; prefer distinct
characters/subjects rather than repeated poses of a single subject.
