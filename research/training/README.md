# Training

LoRA training workspace for four SDXL SpriteShaper candidates: `source-a`,
`source-b`, `source-c` and a combined candidate.

- `configs/` — training configs
- `scripts/` — cache, smoke-test, training and sampling scripts
- `outputs/` — checkpoints and sample grids (ignored)

Tracking uses TensorBoard. The training environment is decided after dataset
curation with local smoke tests on the RTX 4060 Ti 8 GB.
