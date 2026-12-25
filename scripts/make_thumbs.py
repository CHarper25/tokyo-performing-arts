"""Make small copies of the cleared art-form pictures for cards and tiles.

Cards show a picture about 70 px wide and tiles about 350 px wide, so sending the full-size file
(up to 265 KB each) wastes most of the download. This writes a 360 px wide copy of every picture in
scripts/cleared_images.json to docs/img/thumb/. Art form pages keep using the full-size file.

Usage:  python3 scripts/make_thumbs.py          (run again whenever a picture is added or replaced)
Needs Pillow:  pip install pillow
"""
import json, os
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "..", "docs")
WIDTH = 360

for e in json.load(open(os.path.join(HERE, "cleared_images.json"), encoding="utf-8")):
    src = os.path.join(DOCS, e["file"])
    out = os.path.join(DOCS, "img", "thumb", os.path.splitext(os.path.basename(e["file"]))[0] + ".jpg")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    if im.width > WIDTH:
        im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    im.save(out, "JPEG", quality=78, progressive=True)
    print(f"{e['file']} {os.path.getsize(src) // 1024} KB -> thumb {os.path.getsize(out) // 1024} KB")
