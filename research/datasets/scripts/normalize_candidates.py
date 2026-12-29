"""Post-process candidate crops: remove border-connected flat backgrounds, trim."""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_candidates as ec

ROOT = Path(__file__).resolve().parents[1]
CANDIDATES = ROOT / "candidates" / "candidates.json"


def main():
    records = json.loads(CANDIDATES.read_text(encoding="utf-8"))
    changed = 0
    for rec in records:
        path = ROOT / rec["file"]
        if not path.exists() or rec["category"] == "scene":
            continue
        im = Image.open(path).convert("RGBA")
        cleaned = ec.clean_border_background(im)
        bbox = cleaned.getbbox()
        if not bbox:
            continue
        cleaned = cleaned.crop(bbox)
        if cleaned.size != im.size or cleaned.tobytes() != im.tobytes():
            cleaned.save(path)
            rec["width"], rec["height"] = cleaned.size
            rec["sha1"] = hashlib.sha1(cleaned.tobytes()).hexdigest()
            changed += 1
    CANDIDATES.write_text(json.dumps(records, indent=2), encoding="utf-8")
    print("normalized candidates", changed)


if __name__ == "__main__":
    main()
