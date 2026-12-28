# PicMe Research

Local/private research module for training and evaluating custom SDXL pixel-art
LoRAs based on three SNES-era pixel-art reference sources (aliases `source-a`,
`source-b` and `source-c`).

The working plan lives in `research/PLAN.md` and is ignored by git.

## Layout

```
research/
  PLAN.md                  # local plan (ignored)
  README.md
  datasets/                # collection, curation and validation
    README.md
    raw/                   # source sheets (ignored)
    curated/               # approved dataset (ignored)
    reports/               # contact sheets and reports (ignored)
  training/                # configs, scripts and outputs
    configs/
    scripts/
    outputs/               # checkpoints and samples (ignored)
  evaluation/              # prompts, metrics, reports
    prompts/
    metrics/
    results/               # generated evaluation output (ignored)
```

No copyrighted sprites, datasets, checkpoints or generated evaluation images
are committed to the repository.
