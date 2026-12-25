"""Write the website's data as two files, so the first page appears sooner.

  data.json        what the first pages need: listings, venues, art forms, weekly picks, and the
                   name pairs the English view uses for readings (enNames)
  data-more.json   everything else: plays, performers, glossary, introductions and so on

The page reads data.json, draws, then fetches the file named in its "more" entry.
build.py calls write_split() itself. To split a data.json made before this script existed:

    python3 build/split.py docs/data.json
"""
import json, os, sys

FIRST = ("built", "stale", "listings", "venues", "forms", "picks", "enMap")
MORE_NAME = "data-more.json"


def write_split(data, out_path):
    data = {k: v for k, v in data.items() if k not in ("more", "enNames")}
    first = {k: v for k, v in data.items() if k in FIRST}
    more = {k: v for k, v in data.items() if k not in FIRST}
    # The English view puts readings beside Japanese names. It needs these pairs before the second file arrives.
    first["enNames"] = {
        "performers": [[p["ja"], p.get("romaji", "")] for p in data.get("performers", [])],
        "plays": [[p["ja"], p.get("romaji", "")] for p in data.get("plays", [])],
        "glossary": [[g["ja"], g.get("term", "")] for g in data.get("glossary", [])],
    }
    first["more"] = MORE_NAME
    sizes = []
    for path, part in ((out_path, first), (os.path.join(os.path.dirname(out_path), MORE_NAME), more)):
        blob = json.dumps(part, ensure_ascii=False, separators=(",", ":"))
        open(path, "w", encoding="utf-8").write(blob)
        sizes.append(f"{os.path.basename(path)} {len(blob.encode()) // 1024} KB")
    print("data written in two files:", ", ".join(sizes))


if __name__ == "__main__":
    path = sys.argv[1]
    data = json.load(open(path, encoding="utf-8"))
    if "more" in data:  # already split: put the two halves together first
        data.update(json.load(open(os.path.join(os.path.dirname(path), data["more"]), encoding="utf-8")))
    write_split(data, path)
