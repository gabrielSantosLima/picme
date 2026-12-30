"""Generate candidate LoRA checkpoint images for the frozen evaluation suite."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_baseline as rb

ROOT = rb.ROOT
TRAIN = ROOT / "training" / "outputs" / "source-b-512"
CHECKPOINTS = {
    "100": TRAIN / "run" / "source-b-lora-v1-step00000100.safetensors",
    "200": TRAIN / "run" / "source-b-lora-v1-step00000200.safetensors",
    "300": TRAIN / "run" / "source-b-lora-v1-step00000300.safetensors",
    "400": TRAIN / "run" / "source-b-lora-v1-step00000400.safetensors",
    "500": TRAIN / "run" / "source-b-lora-v1-step00000500.safetensors",
    "550": TRAIN / "run-cont" / "source-b-lora-v1-step00000050.safetensors",
    "600": TRAIN / "run-cont" / "source-b-lora-v1-step00000100.safetensors",
}
TRIGGER = "pixme_srcb"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", default="300,400,500,550,600")
    ap.add_argument("--weight", type=float, default=1.0)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default="")
    ap.add_argument("--seeds", default="")
    args = ap.parse_args()

    suite = json.loads(rb.SUITE.read_text(encoding="utf-8"))
    seeds = [int(x) for x in args.seeds.split(",")] if args.seeds else suite["seeds"]
    prompts = suite["prompts"]
    if args.only:
        prompts = [p for p in prompts if p["id"] == args.only]
    steps_list = [s.strip() for s in args.steps.split(",") if s.strip()]
    for step in steps_list:
        if step not in CHECKPOINTS or not CHECKPOINTS[step].exists():
            raise SystemExit(f"missing checkpoint for step {step}")

    for step in steps_list:
        variant = f"lora-step{step}-w{str(args.weight).replace('.', '_')}"
        lora = CHECKPOINTS[step]
        out_root = ROOT / "evaluation" / "results" / "candidates" / variant
        out_root.mkdir(parents=True, exist_ok=True)
        server = rb.Server(out_root, model_dirs=[TRAIN])
        try:
            server.wait_ready()
            total = len(prompts) * len(seeds)
            done = 0
            for entry in prompts:
                for seed in seeds:
                    if args.limit and done >= args.limit:
                        break
                    out_dir = out_root / entry["category"]
                    out_dir.mkdir(parents=True, exist_ok=True)
                    out_file = out_dir / f"{entry['id']}-seed{seed}.png"
                    if out_file.exists():
                        print("skip existing", out_file.name, flush=True)
                        done += 1
                        continue
                    prompt = f"{entry['prompt']}, pixel art, {TRIGGER}"
                    script = rb.dgl_script(
                        prompt,
                        suite["negative_prompt"],
                        seed,
                        out_file,
                        lora,
                        lora_weight=args.weight,
                    )
                    started = time.time()
                    server.generate(script, out_file)
                    meta_dir = out_root / "meta"
                    meta_dir.mkdir(exist_ok=True)
                    (meta_dir / f"{entry['id']}-seed{seed}.json").write_text(
                        json.dumps(
                            {
                                "variant": variant,
                                "checkpoint": str(lora),
                                "step": int(step),
                                "id": entry["id"],
                                "category": entry["category"],
                                "prompt": prompt,
                                "negative_prompt": suite["negative_prompt"],
                                "seed": seed,
                                "width": 1024,
                                "height": 1024,
                                "steps": 20,
                                "cfg": 7,
                                "method": "euler_a",
                                "scheduler": "discrete",
                                "lora": str(lora),
                                "lora_weight": args.weight,
                                "elapsed_s": round(time.time() - started, 2),
                            },
                            indent=2,
                        ),
                        encoding="utf-8",
                    )
                    print(
                        f"[{step}] [{done+1}/{total}] {entry['id']} seed={seed} "
                        f"in {time.time()-started:.1f}s",
                        flush=True,
                    )
                    done += 1
        finally:
            server.stop()


if __name__ == "__main__":
    main()
