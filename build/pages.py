"""Write one small web page per show, play, art form, venue, performer and famous stage.

The site is a single page that draws everything in the browser. That is fine for visitors, but a chat app
or a search engine that fetches a link does not run the site's code: it only reads the first lines of the
file it is given. So for each thing worth sharing we write a real file, for example

    docs/show/NOH-2027-01-05/index.html

It carries that show's title, a one-line description and a picture for the preview (the "share" lines),
a few plain lines of text for readers without scripts, and then loads the same site code as the front page.

build/split.py calls write_pages() every time the data is written, so the pages always match the data.
Nothing is written for a folder whose index.html has no "tsg-pages" line (the private preview).
All text comes from the public data files; nothing private can reach these pages.
"""
import html, os, re, shutil

SITE = "https://charper25.github.io/tokyo-performing-arts/"
NAME = "The Tokyo Stage Guide"
KINDS = ("show", "play", "art", "venue", "performer", "stage")  # folder names; app.js PAGED must list the same
SAFE_ID = re.compile(r"^[A-Za-z0-9_.-]+$")
MONTHS = "January February March April May June July August September October November December".split()

# The pages fetch the current version stamp themselves (docs/page.js), so they do not all change whenever
# app.js changes. Until the stylesheet arrives the page is kept blank rather than shown unstyled.
LOADER = '<style id="wait">body{visibility:hidden}</style>\n<script src="page.js"></script>'


def esc(s):
    return html.escape(str(s or ""), quote=True)


def clip(text, limit=190):
    """First part of a text, cut at a sentence or word end."""
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    stop = max(cut.rfind(". "), cut.rfind("。"))
    if stop > limit * 0.5:
        return cut[:stop + 1]
    return cut[:cut.rfind(" ")].rstrip(",;:") + "…"


def day(iso):
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})$", iso or "")
    return f"{int(m.group(3))} {MONTHS[int(m.group(2)) - 1]} {m.group(1)}" if m else ""


def dates(l):
    a, b = day(l.get("start")), day(l.get("end"))
    return a if not b or a == b else f"{a} to {b}"


def both(en, ja):
    en, ja = (en or "").strip(), (ja or "").strip()
    return en if not ja or ja == en else ja if not en else f"{en} ({ja})"


def entries(data):
    """Yield (kind, id, title, description, picture key, plain lines) for every page to write."""
    forms = {f["key"]: f for f in data.get("forms", [])}
    form_name = lambda k, fallback="": forms.get(k, {}).get("en") or fallback
    venues = {v["slug"]: v for v in data.get("venues", [])}
    for l in data.get("listings", []):
        if not l.get("verified"):
            continue  # not yet confirmed on an official page: hidden on the site, so no page and no preview
        key = (l.get("forms") or ["other"])[0]
        kind_of_show = form_name(key, l.get("formText", ""))
        where = ", ".join(x for x in (l.get("venueEn") or l.get("venueJa"), l.get("city")) if x)
        lead = " · ".join(x for x in (kind_of_show, dates(l), where) if x)
        lines = [("Art form", kind_of_show), ("Dates", dates(l)), ("Venue", both(l.get("venueEn"), l.get("venueJa"))), ("About", l.get("noteEn"))]
        yield "show", l["id"], both(l.get("en"), l.get("ja")), clip(lead + ". " + (l.get("noteEn") or "Dates, prices and the official booking link.")), key, lines, l.get("bookUrl")
    for p in data.get("plays", []):
        name = " ".join(x for x in (p.get("romaji"), p.get("ja")) if x)
        title = f"{name}: {p['en']}" if p.get("en") and p["en"] != p.get("romaji") else name
        kind = form_name(p.get("form"), "") + " play" if form_name(p.get("form"), "") else "Play"
        desc = clip(f"{kind}. " + (p.get("synEn") or "Story, background and upcoming performances."))
        yield "play", p["id"], title, desc, p.get("form") or "other", [("Art form", form_name(p.get("form"), "")), ("Story", p.get("synEn"))], None
    for f in data.get("forms", []):
        yield "art", f["key"], both(f.get("en"), f.get("ja")), clip(f.get("synEn") or "What it is, what to expect and where to see it in and around Tokyo."), f["key"], [("About", f.get("synEn"))], None
    for v in data.get("venues", []):
        lead = " in ".join(x for x in (v.get("kind"), v.get("city")) if x)
        yield "venue", v["slug"], both(v.get("en"), v.get("ja")), clip((lead + ". " if lead else "") + "What is on, how to get there and the official website."), "site", [("Kind", v.get("kind")), ("Address", v.get("addrEn")), ("Nearest station", v.get("station"))], v.get("site")
    for p in data.get("performers", []):
        lead = ", ".join(x for x in (p.get("roleEn"), p.get("school")) if x)
        desc = clip((lead + ". " if lead else "") + (p.get("profEn") or "Profile and upcoming performances."))
        yield "performer", p["id"], both(p.get("romaji"), p.get("ja")), desc, p.get("form") or "other", [("Role", p.get("roleEn")), ("Profile", p.get("profEn"))], None
    for s in data.get("stages", []):
        lead = ", ".join(x for x in (s.get("kind"), s.get("placeEn")) if x)
        yield "stage", s["id"], both(s.get("en"), s.get("ja")), clip((lead + ". " if lead else "") + (s.get("profEn") or "")), "site", [("Kind", s.get("kind")), ("Place", s.get("placeEn")), ("Profile", s.get("profEn"))], None


def page(template, folder, kind, ident, title, desc, picture, lines, link):
    url = f"{SITE}{kind}/{ident}/"
    if not os.path.isfile(os.path.join(folder, "img", "share", picture + ".png")):
        picture = "site"
    share = f"""<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{NAME}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}img/share/{picture}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">"""
    plain = f"<h1>{esc(title)}</h1>\n" + "".join(f"<p><b>{esc(k)}:</b> {esc(clip(v, 500))}</p>\n" for k, v in lines if v)
    if link and re.match(r"https?://", link):
        plain += f'<p><a href="{esc(link)}" rel="noopener">Official page</a></p>\n'
    plain += f'<p>This page needs JavaScript for the full guide. <a href="{SITE}">{NAME}</a></p>'
    out = template
    swaps = [
        (r"<title>.*?</title>", f"<title>{esc(title)} · {NAME}</title>"),
        (r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{esc(desc)}">'),
        (r"<!-- share:start.*?-->.*?<!-- share:end -->", share),
        (r'<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../../">'),
        (r'<meta name="claude:search" content="[^"]*">\n?', ""),
        (r'<link rel="stylesheet" href="style\.css[^"]*">\n?', ""),
        (r'<script src="app\.js[^"]*"></script>', LOADER),
        (r'(<main id="app"[^>]*>)(.*?)(</main>)', lambda m: f"{m.group(1)}{m.group(2)}<noscript>\n{plain}\n</noscript>{m.group(3)}"),
    ]
    for pattern, new in swaps:
        out, n = re.subn(pattern, new if callable(new) else (lambda m, new=new: new), out, count=1, flags=re.S)
        if n != 1:
            raise SystemExit(f"build/pages.py: index.html no longer has the line matching {pattern!r}, so the pages cannot be written.")
    return out


def expected(folder, data):
    """Every file that should exist, as {path below folder: text}. Empty when real addresses are switched off."""
    index = os.path.join(folder, "index.html")
    if not os.path.isfile(index):
        return {}
    template = open(index, encoding="utf-8").read()
    if 'name="tsg-pages"' not in template:
        return {}
    files, urls = {}, [SITE]
    for kind, ident, title, desc, picture, lines, link in entries(data):
        if not SAFE_ID.match(str(ident)):
            continue  # an id that could not be a folder name keeps its # address
        files[f"{kind}/{ident}/index.html"] = page(template, folder, kind, ident, title, desc, picture, lines, link)
        urls.append(f"{SITE}{kind}/{ident}/")
    files["sitemap.xml"] = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                            + "".join(f"<url><loc>{u}</loc></url>\n" for u in urls) + "</urlset>\n")
    return files


def write_pages(folder, data):
    """Rewrite every page folder under `folder` from the data. Returns the number of pages written."""
    files = expected(folder, data)
    if not files:
        return 0
    for kind in KINDS:  # start clean, so a show that left the data loses its page
        shutil.rmtree(os.path.join(folder, kind), ignore_errors=True)
    for rel, text in files.items():
        target = os.path.join(folder, *rel.split("/"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(text)
    return len(files) - 1
