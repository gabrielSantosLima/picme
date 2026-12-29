"""Extract image entries from local ZIP sheets as candidate crops."""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
from pathlib import Path

from PIL import Image

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_candidates as ec

ROOT = Path(__file__).resolve().parents[1]
CANDIDATES = ROOT / "candidates" / "candidates.json"
ARCHIVES = [
    (ROOT / "raw" / "sheets" / "raw-21.zip", "source-b", "tile"),
    (ROOT / "raw" / "sheets" / "raw-67.zip", "source-b", "scene"),
]


def main():
    records = json.loads(CANDIDATES.read_text(encoding="utf-8"))
    records = [
        r
        for r in records
        if not r["file"].startswith("candidates/source-b/tile/raw-21-")
        and not r["file"].startswith("candidates/source-b/scene/raw-67-")
    ]
    for archive, alias, category in ARCHIVES:
        if not archive.exists():
            continue
        outdir = ROOT / "candidates" / alias / category
        outdir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(archive) as z:
            names = [
                n
                for n in z.namelist()
                if n.lower().endswith((".png", ".bmp", ".gif"))
            ]
            for i, name in enumerate(names):
                im = Image.open(io.BytesIO(z.read(name))).convert("RGBA")
                if not im.getbbox() or im.width < 24 or im.height < 24:
                    continue
                if category != "scene":
                    im = ec.clean_border_background(im)
                    bbox = im.getbbox()
                    if not bbox:
                        continue
                    im = im.crop(bbox)
                target = outdir / f"{archive.stem}-z{i:03d}.png"
                im.save(target)
                records.append(
                    {
                        "file": target.relative_to(ROOT).as_posix(),
                        "sheet": archive.name,
                        "sheet_index": int(archive.stem.split("-")[1]),
                        "alias": alias,
                        "category": category,
                        "width": im.width,
                        "height": im.height,
                        "source_bbox": [0, 0, im.width, im.height],
                        "area": im.width * im.height,
                        "sha1": hashlib.sha1(im.tobytes()).hexdigest(),
                    }
                )
    CANDIDATES.write_text(json.dumps(records, indent=2), encoding="utf-8")
    print("total candidates", len(records))


if __name__ == "__main__":
    main()
