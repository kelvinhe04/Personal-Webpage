"""Puts a screenshot inside the browser window of the project thumbnails.

    python tools/video/make_thumbnail.py screen.png kelvinhe04.github.io/x out.webp

The window (and so the place where the clip plays, see motion.css) is taken
from an existing thumbnail, so every card keeps the same geometry.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BASE = Path(__file__).resolve().parents[2] / "assets/img/proyectos/v2/IntelliDocs.webp"
SCREEN = (168, 83, 944, 590)  # left, top, width, height


def main():
    shot, url, out = sys.argv[1], sys.argv[2], sys.argv[3]
    card = Image.open(BASE).convert("RGB")
    left, top, w, h = SCREEN

    screen = Image.open(shot).convert("RGB").resize((w, h), Image.LANCZOS)
    # square on top, rounded like the window at the bottom; drawn 4x to be smooth
    mask = Image.new("L", (w * 4, h * 4), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, w * 4 - 1, h * 4 - 1), radius=60, fill=255)
    d.rectangle((0, 0, w * 4 - 1, h * 2), fill=255)
    card.paste(screen, (left, top), mask.resize((w, h), Image.LANCZOS))

    # the address: wipe the old text with the pill's own colour and write ours
    d = ImageDraw.Draw(card)
    pill = card.getpixel((420, 65))
    d.rectangle((420, 55, 862, 75), fill=pill)
    font = ImageFont.truetype("consola.ttf", 14)
    d.text((641, 65), url, font=font, fill=(168, 184, 200), anchor="mm")
    card.save(out, "WEBP", quality=86, method=6)


if __name__ == "__main__":
    main()
