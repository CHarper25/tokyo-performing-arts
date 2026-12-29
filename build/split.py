"""Write the website's data as two files, so the first page appears sooner.

  data.json        what the first pages need: listings, venues, art forms, weekly picks, and the
                   name pairs the English view uses for readings (enNames)
  data-more.json   everything else: plays, performers, glossary, introductions and so on

The page reads data.json, draws, then fetches the file named in its "more" entry.
build.py calls write_split() itself. To split a data.json made before this script existed:

    python3 build/split.py docs/data.json
"""
import hashlib, json, os, re, sys

FIRST = ("built", "stale", "dataV", "listings", "venues", "forms", "picks", "enMap")
MORE_NAME = "data-more.json"


VERSION_NAME = "version.json"


def digest(blob):
    return hashlib.sha1(blob).hexdigest()[:10]


def code_stamp(folder):
    """A short fingerprint of app.js and style.css together, or '' when they are not beside the data."""
    blob = b""
    for name in ("app.js", "style.css"):
        p = os.path.join(folder, name)
        if not os.path.isfile(p):
            return ""
        blob += open(p, "rb").read()
    return digest(blob)


def stamp_index(folder, stamp):
    """Write the fingerprint into index.html, so a new publish is fetched under a new address."""
    p = os.path.join(folder, "index.html")
    if not stamp or not os.path.isfile(p):
        return
    html = open(p, encoding="utf-8").read()
    new = re.sub(r'(href="style\.css|src="app\.js)(\?v=[0-9a-f]*)?"', lambda m: f'{m.group(1)}?v={stamp}"', html)
    if new != html:
        open(p, "w", encoding="utf-8").write(new)


def write_split(data, out_path):
    data = {k: v for k, v in data.items() if k not in ("more", "enNames", "dataV")}
    first = {k: v for k, v in data.items() if k in FIRST}
    more = {k: v for k, v in data.items() if k not in FIRST}
    # The English view puts readings beside Japanese names. It needs these pairs before the second file arrives.
    first["enNames"] = {
        "performers": [[p["ja"], p.get("romaji", "")] for p in data.get("performers", [])],
        "plays": [[p["ja"], p.get("romaji", "")] for p in data.get("plays", [])],
        "glossary": [[g["ja"], g.get("term", "")] for g in data.get("glossary", [])],
    }
    first["more"] = MORE_NAME
    # Version stamps. version.json names the current code and data; the page fetches it afresh on every visit
    # and compares, so a browser never draws with files from two different publishes.
    folder = os.path.dirname(out_path)
    dump = lambda part: json.dumps(part, ensure_ascii=False, separators=(",", ":"))
    first["dataV"] = digest(dump(first).encode())
    version = {"app": code_stamp(folder), "data": first["dataV"], "more": digest(dump(more).encode()), "built": first.get("built", "")}
    if version["app"]:
        stamp_index(folder, version["app"])
        open(os.path.join(folder, VERSION_NAME), "w", encoding="utf-8").write(json.dumps(version) + "\n")
    sizes = []
    for path, part in ((out_path, first), (os.path.join(folder, MORE_NAME), more)):
        blob = dump(part)
        open(path, "w", encoding="utf-8").write(blob)
        sizes.append(f"{os.path.basename(path)} {len(blob.encode()) // 1024} KB")
    print("data written in two files:", ", ".join(sizes), "| version stamp", version["app"] or "none (no app.js beside the data)")
    # One small page per show, play, venue and so on, for link previews and search engines (see pages.py).
    try:
        from pages import write_pages
    except ImportError:
        write_pages = None
    if write_pages:
        n = write_pages(folder, data)
        if n:
            print(f"{n} pages with their own address written (show/, play/, art/, venue/, performer/, stage/) and sitemap.xml")


if __name__ == "__main__":
    path = sys.argv[1]
    data = json.load(open(path, encoding="utf-8"))
    if "more" in data:  # already split: put the two halves together first
        data.update(json.load(open(os.path.join(os.path.dirname(path), data["more"]), encoding="utf-8")))
    write_split(data, path)
