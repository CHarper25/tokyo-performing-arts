"""Draw the pictures used in link previews, and the site icon.

When a link to the guide is pasted into a chat, the chat app shows a picture beside the title. The art form
photos on the site are used under licences that require a credit line, and a chat preview has no room for
one, so previews use these cards instead: our own drawing, one per art form (its sign, colour and name)
plus one for the site as a whole. Nothing here needs a credit.

    python3 scripts/make_share_images.py <NotoSerifJP-Bold.ttf>

Writes docs/img/share/<art form>.png (1200 x 630), docs/img/share/site.png and docs/img/icon-32/180/192.png.
Run again when an art form is added to FORMS in docs/app.js. Needs Pillow (pip install pillow) and the
Noto Serif JP Bold font file, which is not kept in the repository (download it from Google Fonts).
"""
import os, re, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "..", "docs")
FONT = sys.argv[1]
js = open(os.path.join(DOCS, "app.js"), encoding="utf-8").read()
css = open(os.path.join(DOCS, "style.css"), encoding="utf-8").read()
look = css[css.index(':root[data-look="print"]'):]
look = look[:look.index("}")]
var = lambda name, default=None: (re.search(r"--%s:\s*(#[0-9a-fA-F]{6})" % re.escape(name), look) or [None, default])[1]
PAPER, INK, MUTED, LINE, SHU = var("paper"), var("ink"), var("muted"), var("line"), var("shu")
forms = dict((k, (en, ja)) for k, en, ja in re.findall(r"(\w+): \['([^']+)', '([^']+)'\]", js[js.index("const FORMS = {"):js.index("const GLYPH")]))
glyphs = dict(re.findall(r"(\w+): '(.)'", js[js.index("const GLYPH = {"):js.index("const formName")]))
font = lambda size: ImageFont.truetype(FONT, size)


def wrap(draw, text, f, width):
    lines, line = [], ""
    for word in text.split(" "):
        trial = (line + " " + word).strip()
        if draw.textlength(trial, font=f) <= width or not line:
            line = trial
        else:
            lines.append(line); line = word
    return lines + [line]


def tile(draw, box, colour, glyph, radius):
    draw.rounded_rectangle(box, radius=radius, fill=colour)
    x0, y0, x1, y1 = box
    inset = (x1 - x0) * 0.06
    draw.rounded_rectangle((x0 + inset, y0 + inset, x1 - inset, y1 - inset), radius=radius * 0.7, outline=(255, 255, 255, 140), width=max(1, round((x1 - x0) * 0.012)))
    f = font(round((x1 - x0) * 0.62))
    draw.text(((x0 + x1) / 2, (y0 + y1) / 2), glyph, font=f, fill="#ffffff", anchor="mm")


def card(path, colour, glyph, title, sub):
    im = Image.new("RGB", (1200, 630), PAPER)
    d = ImageDraw.Draw(im, "RGBA")
    d.rectangle((0, 0, 1200, 14), fill=colour)
    d.rectangle((28, 42, 1172, 602), outline=LINE, width=3)
    tile(d, (90, 145, 430, 485), colour, glyph, 26)
    size = 84
    while True:
        f = font(size); lines = wrap(d, title, f, 640)
        if len(lines) <= 3 or size <= 52:
            break
        size -= 8
    step = round(size * 1.18)
    height = step * len(lines) + (70 if sub else 0)
    y = 315 - height / 2 - 20
    for line in lines:
        d.text((490, y), line, font=f, fill=INK); y += step
    if sub:
        d.text((490, y + 14), sub, font=font(50), fill=MUTED)
    tile(d, (490, 512, 538, 560), SHU, "舞", 7)
    d.text((554, 536), "The Tokyo Stage Guide  東京舞台案内", font=font(30), fill=INK, anchor="lm")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, "PNG", optimize=True)


for key, (en, ja) in forms.items():
    card(os.path.join(DOCS, "img", "share", key + ".png"), var("f-" + key, var("f-other")), glyphs.get(key, glyphs["other"]), en, ja)
card(os.path.join(DOCS, "img", "share", "site.png"), SHU, "舞", "The Tokyo Stage Guide", "東京舞台案内")
for size in (32, 180, 192):
    big = Image.new("RGBA", (size * 4, size * 4), (0, 0, 0, 0))
    tile(ImageDraw.Draw(big, "RGBA"), (0, 0, size * 4, size * 4), SHU, "舞", size * 4 * 0.16)
    big.resize((size, size), Image.LANCZOS).save(os.path.join(DOCS, "img", f"icon-{size}.png"), "PNG", optimize=True)
print(len(forms) + 1, "preview cards and 3 icons written")
