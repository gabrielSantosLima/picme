"""Extract candidate sprite crops from downloaded raw sheets.

Reads the local (ignored) selection manifest in research/datasets/raw/selection.json
and raw sheets in research/datasets/raw/sheets/, writes candidate crops to
research/datasets/candidates/ and a manifest JSON.
"""

from __future__ import annotations

import json
import hashlib
from collections import Counter, deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "raw" / "sheets"
SELECTION = ROOT / "raw" / "selection.json"
OUT_DIR = ROOT / "candidates"
MAX_PER_SHEET = 800
MIN_AREA = 18
MIN_SIDE = 4


def load_sheet(path: Path) -> Image.Image:
    im = Image.open(path)
    if getattr(im, "is_animated", False):
        im.seek(0)
    return im.convert("RGBA")


def background_mask(arr: np.ndarray) -> np.ndarray:
    """Return mask of background pixels (alpha zero or border-dominant color)."""
    h, w, _ = arr.shape
    alpha = arr[:, :, 3]
    transparent = alpha < 16

    border = np.concatenate(
        [arr[0], arr[-1], arr[:, 0], arr[:, -1]], axis=0
    )
    opaque_border = border[border[:, 3] >= 16]
    bg = None
    if len(opaque_border):
        keys = [tuple(int(v) for v in p[:3]) for p in opaque_border]
        bg = Counter(keys).most_common(1)[0][0]
    if bg is None:
        return transparent
    bg_arr = np.array(bg, dtype=np.int16)
    rgb = arr[:, :, :3].astype(np.int16)
    dist = np.max(np.abs(rgb - bg_arr), axis=2)
    near_bg = dist <= 10
    return transparent | near_bg


def components(mask: np.ndarray):
    """Yield bounding boxes and pixel lists for 8-connected foreground components."""
    h, w = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    ys, xs = np.nonzero(mask)
    coords = list(zip(ys.tolist(), xs.tolist()))
    for sy, sx in coords:
        if visited[sy, sx]:
            continue
        visited[sy, sx] = True
        q = deque([(sy, sx)])
        minx = maxx = sx
        miny = maxy = sy
        pixels: list[tuple[int, int]] = []
        while q:
            y, x = q.popleft()
            pixels.append((y, x))
            if x < minx:
                minx = x
            if x > maxx:
                maxx = x
            if y < miny:
                miny = y
            if y > maxy:
                maxy = y
            for dy in (-1, 0, 1):
                ny = y + dy
                if ny < 0 or ny >= h:
                    continue
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = x + dx
                    if nx < 0 or nx >= w or not mask[ny, nx] or visited[ny, nx]:
                        continue
                    visited[ny, nx] = True
                    q.append((ny, nx))
        yield (minx, miny, maxx + 1, maxy + 1), pixels


def clean_border_background(rgba: Image.Image) -> Image.Image:
    """Flood-fill remove border-connected flat backgrounds from a crop."""
    arr = np.asarray(rgba).copy()
    if arr.size == 0:
        return rgba
    h, w, _ = arr.shape
    border = np.concatenate([arr[0], arr[-1], arr[:, 0], arr[:, -1]], axis=0)
    border = border[border[:, 3] >= 16]
    if len(border) == 0:
        return rgba
    keys = [tuple(int(v) for v in p[:3]) for p in border]
    counts = Counter(keys)
    total = len(keys)
    bg_colors = [c for c, n in counts.most_common(3) if n / total >= 0.08]
    if not bg_colors:
        bg_colors = [counts.most_common(1)[0][0]]
    rgb = arr[:, :, :3].astype(np.int16)
    cand = np.zeros((h, w), dtype=bool)
    for bg in bg_colors:
        bg_arr = np.array(bg, dtype=np.int16)
        cand |= np.max(np.abs(rgb - bg_arr), axis=2) <= 6
    cand &= arr[:, :, 3] >= 16
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        arr[y, x, 3] = 0
        for dy in (-1, 0, 1):
            ny = y + dy
            if ny < 0 or ny >= h:
                continue
            for dx in (-1, 0, 1):
                nx = x + dx
                if nx < 0 or nx >= w or visited[ny, nx] or not cand[ny, nx]:
                    continue
                visited[ny, nx] = True
                q.append((ny, nx))
    return Image.fromarray(arr, "RGBA")


def extract_sheet(
    path: Path,
    alias: str,
    category: str,
    sheet_index: int,
):
    im = load_sheet(path)
    arr = np.asarray(im)
    h, w, _ = arr.shape
    bgmask = background_mask(arr)
    fg = ~bgmask
    comps = []
    for (x0, y0, x1, y1), pixels in components(fg):
        cw, ch = x1 - x0, y1 - y0
        area = len(pixels)
        if area < MIN_AREA or cw < MIN_SIDE or ch < MIN_SIDE:
            continue
        if cw > 1400 or ch > 1400:
            continue
        # skip huge full-sheet borders / composite panel artifacts for sprite categories
        if category not in ("scene", "tile"):
            if cw > w * 0.85 and ch > h * 0.5:
                continue
        comps.append((area, x0, y0, x1, y1))
    comps.sort(key=lambda c: (-c[0], c[2], c[1]))
    comps = comps[:MAX_PER_SHEET]

    out_dir = OUT_DIR / alias / category
    out_dir.mkdir(parents=True, exist_ok=True)
    records = []
    seen_hashes = set()
    for idx, (area, x0, y0, x1, y1) in enumerate(comps):
        crop = arr[y0:y1, x0:x1].copy()
        rgba = clean_border_background(Image.fromarray(crop, "RGBA"))
        # trim transparent margin
        bbox = rgba.getbbox()
        if not bbox:
            continue
        rgba = rgba.crop(bbox)
        buf = rgba.tobytes()
        digest = hashlib.sha1(
            f"{rgba.width}x{rgba.height}".encode() + buf
        ).hexdigest()
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)
        name = f"{path.stem}-c{idx:03d}.png"
        target = out_dir / name
        rgba.save(target)
        records.append(
            {
                "file": str(target.relative_to(ROOT)).replace("\\", "/"),
                "sheet": path.name,
                "sheet_index": sheet_index,
                "alias": alias,
                "category": category,
                "width": rgba.width,
                "height": rgba.height,
                "source_bbox": [x0, y0, x1, y1],
                "area": area,
                "sha1": digest,
            }
        )
    return records


def main():
    selection = json.loads(SELECTION.read_text(encoding="utf-8"))
    all_records = []
    for idx, entry in enumerate(selection):
        matches = list(RAW_DIR.glob(f"raw-{idx:02d}.*"))
        if not matches:
            print(f"missing raw sheet {idx}")
            continue
        path = matches[0]
        if path.suffix.lower() == ".zip":
            print(f"skip zip {path.name} (handled separately)")
            continue
        records = extract_sheet(
            path, entry["alias"], entry["category"], idx
        )
        print(
            f"{idx:02d} {entry['alias']:14s} {entry['category']:9s} "
            f"{path.name}: {len(records)} candidates"
        )
        all_records.extend(records)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "candidates.json").write_text(
        json.dumps(all_records, indent=2), encoding="utf-8"
    )
    print("total candidates", len(all_records))


if __name__ == "__main__":
    main()
