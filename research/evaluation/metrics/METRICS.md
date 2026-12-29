# Evaluation Metrics (frozen for Phase 4)

Applies to every variant (baseline `no-lora`, baseline `pixel-art-xl`, future
`source-b` LoRA) generated from the frozen prompt suite in
`research/evaluation/prompts/suite.json`.

## Automated metrics

1. **Prompt adherence** (`clip_prompt_adherence`):
   - CLIP image-text cosine similarity between generated image and its full
     positive prompt.
   - Reported per image; aggregated as mean per variant and per category.

2. **Style fidelity** (`clip_style_fidelity`):
   - CLIP image embedding cosine similarity to the mean embedding of the curated
     `source-b` reference images.
   - Higher means closer to the target visual style.

3. **Pixel-art quality** (pure image metrics, no model required):
   - `palette_colors`: distinct RGB colors after 5-bit-per-channel quantization
     (lower is more pixel-art-like; target ~8–64).
   - `blockiness`: mean fraction of equal-color adjacent pixel pairs (horizontal
     and vertical). Higher means flatter, crisper pixel blocks.
   - `edge_density`: mean absolute neighbor luminance difference / 255.
   - `magenta_ratio`: fraction of pixels within tolerance 60 of #ff00ff,
     measuring compatibility with the app's background-key workflow.
   - `sharpness`: variance of the 4-neighbor Laplacian on luminance, normalized
     by 255^2.

4. **Originality** (`originality`):
   - Color-histogram cosine similarity (4 bins/channel, 64 bins) between the
     generated image and every curated image; take the maximum similarity.
   - `originality = 1 - max_similarity`; higher is better (less memorization).
   - Also report `nearest_dataset_id`.

5. **Consistency** (`seed_consistency`):
   - Mean pairwise cosine similarity of color histograms between different seeds
     for the same prompt; higher means more stable outputs.

6. **Training telemetry** (future LoRA runs):
   - loss curves from TensorBoard, seconds per step, peak VRAM.

## Human review

- Blind side-by-side gallery per category: all variants for the same prompt/seed
  randomized by variant label.
- Criteria (1–5 each): style fidelity, prompt adherence, pixel-art cleanliness,
  originality.
- Final score balances automated metrics and human review; each category is
  reported separately.

## Gate 4

Prompt suite and metric definitions are frozen before candidate training.
