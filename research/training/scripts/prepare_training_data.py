"""Prepare normalized RGB training copies from the curated dataset.

For each selected sprite: integer nearest-neighbor upscale to fit inside the
target canvas, centered on a solid magenta background (matching the app's
background-key strategy), plus a template caption file.
"""

from __future__ import annotations

import argparse
import json
import shutil
from collections import defaultdict
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]  # research/
CURATED = ROOT / "datasets" / "curated"
MANIFEST = CURATED / "manifest.json"


def normalize_image(src: Path, size: int, margin: int, bg=(255, 0, 255)) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    max_side = size - margin * 2
    factor = max(1, max_side // max(im.width, im.height))
    scaled = im.resize((im.width * factor, im.height * factor), Image.NEAREST)
    canvas = Image.new("RGB", (size, size), bg)
    x = (size - scaled.width) // 2
    y = (size - scaled.height) // 2
    canvas.paste(scaled, (x, y), scaled)
    return canvas


def build_caption(caption: str) -> str:
    return caption.replace(
        "transparent background", "plain solid magenta background"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--margin", type=int, default=16)
    ap.add_argument("--per-category", type=int, default=4)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--out", type=Path, default=ROOT / "training" / "outputs" / "smoke" / "dataset")
    args = ap.parse_args()

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    by_cat = defaultdict(list)
    for row in manifest:
        by_cat[row["category"]].append(row)

    selected = []
    if args.all:
        selected = manifest
    else:
        for cat in ("character", "creature", "item", "effect", "scene", "tile"):
            selected.extend(by_cat[cat][: args.per_category])

    if args.out.exists():
        shutil.rmtree(args.out)
    args.out.mkdir(parents=True, exist_ok=True)
    image_dir = args.out / "1_source-b"
    image_dir.mkdir(parents=True, exist_ok=True)

    for row in selected:
        src = ROOT / "datasets" / row["file"]
        dst = image_dir / f"{row['id']}.png"
        img = normalize_image(src, args.size, args.margin)
        img.save(dst)
        (image_dir / f"{row['id']}.txt").write_text(
            build_caption(row["caption"]) + "\n", encoding="utf-8"
        )
    print(f"prepared {len(selected)} images at {args.size}x{args.size} in {args.out}")


if __name__ == "__main__":
    main()
