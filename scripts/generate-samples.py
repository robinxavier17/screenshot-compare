#!/usr/bin/env python3
"""
Recreate the example screenshots in public/samples. Requires Pillow.

Draws a realistic account-settings page in two versions. The After version
contains a deliberate mix of changes, so the example shows every kind of
result:
  text changed   price £9.99 -> £12.99, "5 team members" -> "10 team members",
                 Copyright 2019 -> 2026, Cancel -> Discard
  replaced       "Postal address" field -> "Phone number" field, in the same
                 place (reported as Changed, matched by position: ACC-01)
  removed        the user's name "Alex M." in the header
  added          "Team" menu item, info banner
                 (placed so nothing shifts: the pixel layer stays focused)
  visual only    plan badge colour, primary button colour
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "samples"
WIDTH, HEIGHT = 1280, 800
# Drawn at 2x, like a screenshot from a Retina/HiDPI display: crisper text,
# which is also what real users' screenshots look like.
SCALE = 2
REGULAR = (
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "C:/Windows/Fonts/arial.ttf",
)
BOLD = (
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
)

INK = "#111827"
MUTED = "#4b5563"
LINE = "#e5e7eb"
FIELD = "#d1d5db"


def font(size, bold=False):
    for path in BOLD if bold else REGULAR:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    raise RuntimeError("Install Arial or DejaVu Sans, or update the font paths.")


class Scaled:
    """ImageDraw wrapper: callers use 1x layout coordinates, pixels are drawn at SCALE."""

    def __init__(self, draw: ImageDraw.ImageDraw):
        self.d = draw

    @staticmethod
    def _box(box):
        return [v * SCALE for v in box]

    def rectangle(self, box, **kw):
        self.d.rectangle(self._box(box), **kw)

    def rounded_rectangle(self, box, radius, **kw):
        self.d.rounded_rectangle(self._box(box), radius=radius * SCALE, width=SCALE, **kw)

    def line(self, box, fill):
        self.d.line(self._box(box), fill=fill, width=SCALE)

    def ellipse(self, box, **kw):
        self.d.ellipse(self._box(box), **kw)


def draw_page(after: bool) -> Image.Image:
    img = Image.new("RGB", (WIDTH * SCALE, HEIGHT * SCALE), "#f3f4f6")
    raw = ImageDraw.Draw(img)
    d = Scaled(raw)
    text = lambda xy, s, size=14, fill=INK, bold=False: raw.text(
        (xy[0] * SCALE, xy[1] * SCALE), s, font=font(size * SCALE, bold), fill=fill
    )
    width = lambda s, size=14, bold=False: raw.textlength(s, font=font(size * SCALE, bold)) / SCALE

    # Top navigation
    d.rectangle((0, 0, WIDTH, 60), fill="white")
    d.line((0, 60, WIDTH, 60), fill=LINE)
    d.rounded_rectangle((24, 16, 52, 44), radius=7, fill="#4f46e5")
    text((64, 19), "Northwind", 18, bold=True)
    x = 240
    for item in ["Dashboard", "Orders", "Customers", "Settings"]:
        active = item == "Settings"
        text((x, 21), item, 15, INK if active else MUTED, bold=active)
        if active:
            d.rectangle((x, 56, x + width(item, 15, True), 60), fill="#4f46e5")
        x += width(item, 15, active) + 40
    d.ellipse((1150, 16, 1178, 44), fill="#c7d2fe")
    if not after:
        text((1188, 21), "Alex M.", 15)

    # Sidebar
    d.rectangle((0, 61, 220, HEIGHT), fill="white")
    d.line((220, 61, 220, HEIGHT), fill=LINE)
    text((24, 84), "ACCOUNT", 12, MUTED, bold=True)
    menu = ["Profile", "Billing", "Notifications", "Security"] + (["Team"] if after else [])
    for i, item in enumerate(menu):
        y = 112 + i * 40
        if item == "Profile":
            d.rounded_rectangle((12, y - 8, 208, y + 26), radius=6, fill="#eef2ff")
        text((28, y), item, 15, "#4338ca" if item == "Profile" else INK, bold=item == "Profile")

    # Page title; the After version adds a banner beside it without moving
    # anything, so the pixel layer highlights real changes, not a layout shift.
    top = 148
    text((252, 92), "Profile settings", 24, bold=True)
    if after:
        d.rounded_rectangle((560, 86, 1248, 128), radius=8, fill="#eff6ff", outline="#bfdbfe")
        text((580, 98), "New: two-factor sign-in is now available in Security.", 14, "#1e40af")

    # Profile card
    d.rounded_rectangle((252, top, 852, top + 560), radius=10, fill="white", outline=LINE)
    text((280, top + 26), "Account details", 22, bold=True)
    text((280, top + 60), "Update your personal information.", 14, MUTED)
    fields = [
        ("Full name", "Alex Morgan"),
        ("Email address", "alex@northwind.co"),
        ("Phone number", "+44 20 7946 0000") if after else ("Postal address", "12 Market Street, Leeds"),
    ]
    for i, (label, value) in enumerate(fields):
        y = top + 104 + i * 86
        text((280, y), label, 14, bold=True)
        d.rounded_rectangle((280, y + 24, 824, y + 62), radius=6, fill="white", outline=FIELD)
        text((294, y + 35), value, 14, "#374151")
    by = top + 380
    d.rounded_rectangle((280, by, 420, by + 40), radius=6, fill="#4f46e5" if not after else "#2563eb")
    text((300, by + 11), "Save changes", 14, "white", bold=True)
    d.rounded_rectangle((432, by, 532, by + 40), radius=6, fill="white", outline=FIELD)
    label = "Discard" if after else "Cancel"
    text((482 - width(label, 14, True) / 2, by + 11), label, 14, INK, bold=True)
    d.line((280, by + 76, 824, by + 76), fill=LINE)
    text((280, by + 96), "Signed in with Google", 14, MUTED)

    # Plan card
    d.rounded_rectangle((876, top, 1248, top + 360), radius=10, fill="white", outline=LINE)
    text((900, top + 26), "Current plan", 14, MUTED, bold=True)
    text((900, top + 54), "Pro", 26, bold=True)
    badge = "#d97706" if after else "#059669"
    bx = 900 + width("Pro", 26, True) + 12
    d.rounded_rectangle((bx, top + 60, bx + width("Popular", 13, True) + 24, top + 84), radius=12, fill=badge)
    text((bx + 12, top + 63), "Popular", 13, "white", bold=True)
    price = "£12.99" if after else "£9.99"
    text((900, top + 104), price, 30, bold=True)
    text((900 + width(price, 30, True) + 8, top + 118), "per month", 14, MUTED)
    for i, item in enumerate(["Unlimited projects", "Priority support", "10 team members" if after else "5 team members"]):
        y = top + 166 + i * 32
        d.ellipse((900, y + 3, 912, y + 15), fill="#4f46e5")
        text((924, y), item, 14)
    d.rounded_rectangle((900, top + 284, 1224, top + 324), radius=6, fill="white", outline=FIELD)
    text((1062 - width("Change plan", 14, True) / 2, top + 295), "Change plan", 14, INK, bold=True)

    # Footer
    text((252, HEIGHT - 36), f"Copyright {'2026' if after else '2019'} Northwind Ltd", 13, MUTED)
    return img


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    draw_page(False).save(OUT / "before.png", optimize=True)
    draw_page(True).save(OUT / "after.png", optimize=True)
    print(f"Wrote {OUT / 'before.png'} and {OUT / 'after.png'}")
