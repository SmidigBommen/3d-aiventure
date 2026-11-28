#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""Joins thumbnails into labelled contact sheets.

  contact_sheet.py THUMBDIR OUTPREFIX [--match REGEX] [--cols 8] [--per-sheet 48] [--strip PREFIX]

Writes OUTPREFIX-1.png, OUTPREFIX-2.png, ... Each cell shows the picture and its file name without --strip.
"""
import argparse, re, sys
from pathlib import Path
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("thumbs"); ap.add_argument("prefix")
ap.add_argument("--match", default=".*"); ap.add_argument("--cols", type=int, default=8)
ap.add_argument("--per-sheet", type=int, default=48); ap.add_argument("--strip", default="")
ap.add_argument("--format", default="png", choices=["png", "jpg"])
a = ap.parse_args()
files = sorted(p for p in Path(a.thumbs).glob("*.png") if re.search(a.match, p.name))
if not files:
    sys.exit("no thumbnails match")
for n in range(0, len(files), a.per_sheet):
    part = files[n:n + a.per_sheet]
    w, h = Image.open(part[0]).size
    rows = -(-len(part) // a.cols)
    sheet = Image.new("RGB", (a.cols * w, rows * (h + 14)), (20, 20, 24))
    draw = ImageDraw.Draw(sheet)
    for i, p in enumerate(part):
        x, y = (i % a.cols) * w, (i // a.cols) * (h + 14)
        sheet.paste(Image.open(p).convert("RGB"), (x, y))
        draw.text((x + 3, y + h + 1), p.stem.removeprefix(a.strip)[:int(w / 6)], fill=(230, 230, 230))
    out = f"{a.prefix}-{n // a.per_sheet + 1}.{a.format}"
    sheet.save(out); print(out, len(part))
