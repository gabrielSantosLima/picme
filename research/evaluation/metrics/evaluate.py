"""Compute evaluation metrics for generated variant images."""

from __future__ import annotations

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]  # research/
SUITE = ROOT / "evaluation" / "prompts" / "suite.json"
CURATED = ROOT / "datasets" / "curated"
MANIFEST = CURATED / "manifest.json"
RESULTS = ROOT / "evaluation" / "results"


def load_rgb(path: Path, size: int | None = None) -> Image.Image:
    im = Image.open(path).convert("RGB")
    if size is not None:
        im = im.resize((size, size), Image.BILINEAR)
    return im


def histogram(im: Image.Image, bins: int = 4) -> np.ndarray:
    arr = np.asarray(im).astype(np.float32) / 255.0
    q = np.minimum((arr * bins).astype(np.int32), bins - 1)
    idx = (q[:, :, 0] * bins + q[:, :, 1]) * bins + q[:, :, 2]
    hist = np.bincount(idx.ravel(), minlength=bins ** 3).astype(np.float64)
    s = hist.sum()
    return hist / s if s else hist


def cosine(a: np.ndarray, b: np.ndarray) -> float:
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    return float(np.dot(a, b) / denom) if denom > 0 else 0.0


def quality_metrics(im: Image.Image) -> dict:
    arr = np.asarray(im).astype(np.float32)
    # palette colors at 5 bits/channel
    q = (arr.astype(np.int32) >> 3)
    keys = (q[:, :, 0] << 10) | (q[:, :, 1] << 5) | q[:, :, 2]
    palette_colors = int(len(np.unique(keys)))
    # blockiness: adjacent equal pairs
    eq_h = (arr[:, 1:, :] == arr[:, :-1, :]).all(axis=2).mean()
    eq_v = (arr[1:, :, :] == arr[:-1, :, :]).all(axis=2).mean()
    blockiness = float((eq_h + eq_v) / 2)
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    edge = (
        np.abs(np.diff(lum, axis=1)).mean() + np.abs(np.diff(lum, axis=0)).mean()
    ) / 2 / 255.0
    lap = (
        lum[:-2, 1:-1]
        + lum[2:, 1:-1]
        + lum[1:-1, :-2]
        + lum[1:-1, 2:]
        - 4 * lum[1:-1, 1:-1]
    )
    sharpness = float(np.var(lap) / (255.0 * 255.0))
    magenta = np.max(
        np.abs(arr - np.array([255.0, 0.0, 255.0], dtype=np.float32)), axis=2
    ) <= 60
    return {
        "palette_colors": palette_colors,
        "blockiness": blockiness,
        "edge_density": float(edge),
        "magenta_ratio": float(magenta.mean()),
        "sharpness": sharpness,
    }


def nearest_originality(im: Image.Image, ref_hist: list[tuple[str, np.ndarray]]):
    h = histogram(im)
    best_id, best_sim = None, -1.0
    for item_id, ref in ref_hist:
        sim = cosine(h, ref)
        if sim > best_sim:
            best_sim, best_id = sim, item_id
    return {
        "originality": float(1.0 - best_sim),
        "max_similarity": float(best_sim),
        "nearest_dataset_id": best_id,
    }


class ClipScorer:
    def __init__(self, model_id: str):
        import torch
        from transformers import CLIPModel, CLIPProcessor

        self.torch = torch
        device = "cuda" if torch.cuda.is_available() else "cpu"
        self.device = device
        self.model = CLIPModel.from_pretrained(model_id).to(device).eval()
        self.processor = CLIPProcessor.from_pretrained(model_id)

    def encode_images(self, images: list[Image.Image]) -> np.ndarray:
        import torch

        inputs = self.processor(images=images, return_tensors="pt").to(self.device)
        with torch.no_grad():
            feats = self.model.get_image_features(**inputs)
            if hasattr(feats, "pooler_output"):
                feats = feats.pooler_output
            feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.cpu().numpy()

    def encode_texts(self, texts: list[str]) -> np.ndarray:
        import torch

        inputs = self.processor(
            text=texts, return_tensors="pt", padding=True, truncation=True
        ).to(self.device)
        with torch.no_grad():
            feats = self.model.get_text_features(**inputs)
            if hasattr(feats, "pooler_output"):
                feats = feats.pooler_output
            feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.cpu().numpy()


def generate_gallery(variant_dirs: dict[str, Path], out_path: Path):
    suite = json.loads(SUITE.read_text(encoding="utf-8"))
    lines = [
        "<!doctype html><meta charset='utf-8'>",
        "<title>PicMe Research — Evaluation Gallery</title>",
        "<style>body{background:#12121a;color:#e8e8f0;font-family:sans-serif;margin:20px}"
        "table{border-collapse:collapse}td,th{border:1px solid #333;padding:6px;text-align:center}"
        "img{width:256px;height:256px;object-fit:contain;image-rendering:pixelated;background:#222}"
        "th{font-size:12px}.p{font-size:11px;color:#aaa;max-width:300px}</style>",
        "<h1>Evaluation Gallery</h1>",
    ]
    for entry in suite["prompts"]:
        lines.append(f"<h2>{entry['category']} — {entry['id']}: {entry['prompt']}</h2>")
        for seed in suite["seeds"]:
            lines.append("<table><tr><th>variant</th><th>image</th></tr>")
            for variant, base in sorted(variant_dirs.items()):
                img = base / entry["category"] / f"{entry['id']}-seed{seed}.png"
                if img.exists():
                    import os

                    rel = os.path.relpath(img, out_path.parent).replace("\\", "/")
                    lines.append(
                        f"<tr><td>{variant}<br><span class='p'>{entry['prompt']}, seed {seed}</span></td>"
                        f"<td><img src='{rel}'></td></tr>"
                    )
            lines.append("</table>")
    out_path.write_text("\n".join(lines), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variants", default="no-lora,pixel-art-xl")
    ap.add_argument("--clip", action="store_true")
    ap.add_argument("--clip-model", default="openai/clip-vit-large-patch14")
    ap.add_argument("--gallery", action="store_true")
    args = ap.parse_args()

    suite = json.loads(SUITE.read_text(encoding="utf-8"))
    prompts = {p["id"]: p for p in suite["prompts"]}
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    ref_hist = []
    for row in manifest:
        img = load_rgb(ROOT / "datasets" / row["file"])
        ref_hist.append((row["id"], histogram(img)))

    if args.variants == "all":
        variant_dirs = {}
        for base_name in ("baseline", "candidates"):
            root = RESULTS / base_name
            if not root.exists():
                continue
            for d in sorted(root.iterdir()):
                if d.is_dir() and any(d.rglob("*.png")):
                    variant_dirs[d.name] = d
    else:
        variants = [v.strip() for v in args.variants.split(",") if v.strip()]
        variant_dirs = {}
        for v in variants:
            for base_name in ("baseline", "candidates"):
                p = RESULTS / base_name / v
                if p.exists():
                    variant_dirs[v] = p
                    break

    clip = ClipScorer(args.clip_model) if args.clip else None
    ref_clip = None
    if clip:
        ref_images = [
            load_rgb(ROOT / "datasets" / row["file"], size=224) for row in manifest
        ]
        ref_feats = clip.encode_images(ref_images)
        ref_clip = ref_feats.mean(axis=0)
        ref_clip = ref_clip / (np.linalg.norm(ref_clip) + 1e-8)

    rows = []
    hist_by_variant_prompt = defaultdict(list)
    for variant, base in variant_dirs.items():
        for entry in suite["prompts"]:
            for seed in suite["seeds"]:
                path = base / entry["category"] / f"{entry['id']}-seed{seed}.png"
                if not path.exists():
                    continue
                im = load_rgb(path)
                rec = {
                    "variant": variant,
                    "id": entry["id"],
                    "category": entry["category"],
                    "seed": seed,
                    "prompt": entry["prompt"],
                }
                rec.update(quality_metrics(im))
                rec.update(nearest_originality(im, ref_hist))
                hist_by_variant_prompt[(variant, entry["id"])].append(histogram(im))
                if clip:
                    img224 = im.resize((224, 224), Image.BILINEAR)
                    feats = clip.encode_images([img224])
                    text = f"{entry['prompt']}, pixel art"
                    tfeat = clip.encode_texts([text])[0]
                    rec["clip_prompt_adherence"] = float(feats[0] @ tfeat)
                    rec["clip_style_fidelity"] = float(feats[0] @ ref_clip)
                rows.append(rec)

    # seed consistency
    for variant, base in variant_dirs.items():
        for entry in suite["prompts"]:
            hists = hist_by_variant_prompt.get((variant, entry["id"]), [])
            if len(hists) >= 2:
                sims = [
                    cosine(hists[i], hists[j])
                    for i in range(len(hists))
                    for j in range(i + 1, len(hists))
                ]
                consistency = float(np.mean(sims))
            else:
                consistency = 1.0
            for row in rows:
                if row["variant"] == variant and row["id"] == entry["id"]:
                    row["seed_consistency"] = consistency

    out_dir = RESULTS / "metrics"
    out_dir.mkdir(parents=True, exist_ok=True)
    if rows:
        keys = list(rows[0].keys())
        for row in rows:
            for k in keys:
                row.setdefault(k, "")
        with (out_dir / "per_image.csv").open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=keys)
            w.writeheader()
            w.writerows(rows)
        (out_dir / "per_image.json").write_text(
            json.dumps(rows, indent=2), encoding="utf-8"
        )
        # aggregate by variant/category
        agg = defaultdict(lambda: defaultdict(list))
        numeric = [
            "palette_colors", "blockiness", "edge_density", "magenta_ratio",
            "sharpness", "originality", "max_similarity", "seed_consistency",
            "clip_prompt_adherence", "clip_style_fidelity",
        ]
        for row in rows:
            key = (row["variant"], row["category"])
            for m in numeric:
                if m in row and row[m] != "":
                    agg[key][m].append(float(row[m]))
        summary = []
        for (variant, category), vals in sorted(agg.items()):
            entry = {"variant": variant, "category": category}
            for m, arr in vals.items():
                entry[m] = round(float(np.mean(arr)), 4)
            summary.append(entry)
        (out_dir / "summary.json").write_text(
            json.dumps(summary, indent=2), encoding="utf-8"
        )
        print(json.dumps(summary[:8], indent=2))
    if args.gallery:
        generate_gallery(variant_dirs, RESULTS / "gallery.html")


if __name__ == "__main__":
    main()
