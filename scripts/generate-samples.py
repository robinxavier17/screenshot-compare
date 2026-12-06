#!/usr/bin/env python3
"""Recreate the two demonstration screenshots. Requires Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent.parent / "public" / "samples"
FONT_PATHS = (
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "C:/Windows/Fonts/arial.ttf",
)


def font(size):
    for path in FONT_PATHS:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    raise RuntimeError("Install Arial or DejaVu Sans, or update FONT_PATHS.")


def draw_sample(new):
    image = Image.new("RGB", (1100, 740), "#eaf1f8" if new else "#f4f6f9")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((45, 35, 1055, 705), radius=16, fill="white", outline="#d1d9e3", width=2)
    if new:
        draw.rectangle((45, 35, 1055, 43), fill="#2457a7")
    draw.text((90, 75), "Account details", font=font(36), fill="#17243a")
    draw.text((90, 142), "Update your information", font=font(24), fill="#46566c")
    fields = ["Full name", "Email address", "Phone number" if new else "Postal address"]
    for index, label in enumerate(fields):
        y = 205 + index * 110
        draw.text((90, y), label, font=font(25), fill="#17243a")
        draw.rounded_rectangle((90, y + 38, 690, y + 88), radius=5, outline="#aab8c8", width=2)
    draw.rounded_rectangle((90, 550, 265, 607), radius=6, fill="#475569")
    draw.text((132, 563), "Submit", font=font(25), fill="white")
    draw.rounded_rectangle((290, 550, 450, 607), radius=6, outline="#aab8c8", width=2)
    draw.text((310, 563), "Close" if new else "Cancel", font=font(25), fill="#334155")
    draw.text((90, 655), "Copyright 2026" if new else "Copyright 2019", font=font(22), fill="#46566c")
    image.save(HERE / ("new.png" if new else "old.png"))


if __name__ == "__main__":
    draw_sample(False)
    draw_sample(True)
