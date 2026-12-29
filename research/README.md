# PicMe Research

Local/private research module for training and evaluating a custom SDXL
pixel-art LoRA based on a single SNES-era reference source (alias `source-b`).

The working plan lives in `research/PLAN.md` and is ignored by git.

## Layout

```
research/
  PLAN.md                  # local plan (ignored)
  README.md
  datasets/                # collection, curation and validation
    README.md
    raw/                   # source sheets (ignored)
    candidates/            # extracted candidate crops (ignored)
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
