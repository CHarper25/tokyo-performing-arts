"""Copy the site from the private preview folder into docs/ and switch it to its public settings.

Usage:  python3 scripts/sync_site.py <preview folder holding site/ and build/> .

Public settings (the preview keeps its own):
  1. Unverified listings are hidden unless the visitor ticks the box.
  2. Only art-form pictures listed in scripts/cleared_images.json are shown, each with its credit and
     licence. The preview's own img/ folder is never copied; cleared files live in docs/img/.
     Cards and tiles use the small copies in docs/img/thumb/ (scripts/make_thumbs.py makes them).
  3. The "Look" design switch is removed; the site uses the chosen look.
  4. Real page addresses are switched on (a "tsg-pages" line in index.html): each show, play, venue and so on
     gets a page of its own, written by build/pages.py. The preview stays on # links.
Each change must match the source exactly once, otherwise the script stops, so a change in
the preview code can never silently skip a public setting.
"""
import re, shutil, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cleared_images import form_img_js

src, repo = sys.argv[1], sys.argv[2]
for name in ("style.css", "index.html", "data.json", "placeholder-noh-mask.svg"):
    shutil.copy(os.path.join(src, "site", name), os.path.join(repo, "docs", name))
for name in ("build.py", "saledates.py", "ics.py", "split.py", "pages.py"):  # build.py imports saledates.py and split.py (which uses pages.py); ics.py writes the calendar feed
    shutil.copy(os.path.join(src, "build", name), os.path.join(repo, "build", name))

page = os.path.join(repo, "docs", "index.html")
html = open(page, encoding="utf-8").read()
mark = '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
if html.count(mark) != 1:
    sys.exit("Stopped: index.html no longer has the viewport line that the real-addresses switch is placed after.")
if 'name="tsg-pages"' not in html:
    open(page, "w", encoding="utf-8").write(html.replace(mark, mark + '<meta name="tsg-pages" content="on">\n'))

js = open(os.path.join(src, "site", "app.js"), encoding="utf-8").read()

def swap(pattern, new, text, flags=0):
    out, n = re.subn(pattern, lambda m: new, text, flags=flags)
    if n != 1:
        sys.exit(f"Stopped: expected exactly one match for {pattern!r}, found {n}")
    return out

js = swap(r"preview: true", "preview: false", js)
js = swap(r"localStorage\.getItem\('tsg-preview'\) !== '0'", "localStorage.getItem('tsg-preview') === '1'", js)
js = swap(r"const FORM_IMG = \{.*?\} \};", form_img_js(), js, re.S)
js = swap(r"\n\s*<label>\$\{T\('Look', 'デザイン'\)\}.*?</select></label>", "", js)
# the public site always uses the print look, whatever was stored or put in the address
js = swap(r"S\.look = localStorage\.getItem\('tsg-look2'\) \|\| 'print';", "S.look = 'print';", js)
js = swap(r"if \(q\) S\.look = q;", "", js)
open(os.path.join(repo, "docs", "app.js"), "w", encoding="utf-8").write(js)
print("docs/ updated with public settings.")
print("Now run build/build.py: it writes docs/data.json and docs/data-more.json together. The data.json just copied")
print("from the preview is a single unsplit file and must not be published beside an older data-more.json.")
