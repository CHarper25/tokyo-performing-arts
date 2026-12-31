"""Turn a dump of the Google Sheet into the public CSV files in data/.

Usage:  python3 scripts/export_csv.py <dump.json> data

<dump.json> holds every tab as {"tab name": [[row], [row], ...]}, first row = headers.
The dump itself is never put in the repository, because it still has the private columns.

Privacy rules, applied here and nowhere else:
  1. Only tabs named in PUBLIC_TABS are exported. A new tab stays out until it is added here.
  2. Any column whose header contains the word "private" is dropped, wherever it sits.
  3. After writing, every file is checked again; if a private header slipped through,
     the script stops with an error instead of finishing quietly.
"""
import csv, json, os, sys

# tab name in the Sheet -> file name in data/
PUBLIC_TABS = {
    "Listings": "listings",
    "Kabuki Listings": "kabuki_listings",
    "Bunraku Listings": "bunraku_listings",
    "Other Forms Listings": "other_forms_listings",
    "Listing Programme": "listing_programme",
    "Listing Cast": "listing_cast",
    "Venues": "venues",
    "Repertoire": "repertoire",
    "Kabuki Repertoire": "kabuki_repertoire",
    "Bunraku Repertoire": "bunraku_repertoire",
    "Performers": "performers",
    "Kabuki Performers": "kabuki_performers",
    "Bunraku Performers": "bunraku_performers",
    "Glossary": "glossary",
    "Kabuki Glossary": "kabuki_glossary",
    "Bunraku Glossary": "bunraku_glossary",
    "Plays": "plays",
    "Art Forms": "art_forms",
    "Learn": "learn",
    "Weekly Picks": "weekly_picks",
    "Play Links": "play_links",
    "Authors": "authors",
    "Source Works": "source_works",
    "English Lookup": "english_lookup",
    "Visitor Guides": "visitor_guides",
    "Famous Stages": "famous_stages",
    "Annual Outdoor Noh": "annual_outdoor_noh",
    "Field Guide": "field_guide",
}
# Left out on purpose: Changelog, Validation, Refresh Sources, Lookup the-noh,
# Venues and Sources (working tabs) and the two Archived tabs.


def is_private(header):
    return "private" in header.lower()


def export(dump_path, out_dir):
    tabs = json.load(open(dump_path, encoding="utf-8"))
    os.makedirs(out_dir, exist_ok=True)
    missing = [t for t in PUBLIC_TABS if t not in tabs]
    if missing:
        sys.exit(f"Stopped: these tabs are not in the dump: {missing}")
    for tab, name in PUBLIC_TABS.items():
        rows = tabs[tab]
        head = rows[0]
        while head and not head[-1].strip():      # trim empty header cells at the right edge
            head = head[:-1]
        keep = [i for i, h in enumerate(head) if h.strip() and not is_private(h)]
        dropped = [h for h in head if is_private(h)]
        out_rows = []
        for r in rows[1:]:
            r = list(r) + [""] * (len(head) - len(r))
            if not r[0].strip():                  # a row with no ID in column A is not a record
                continue
            out_rows.append([r[i] for i in keep])
        path = os.path.join(out_dir, name + ".csv")
        with open(path, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow([head[i] for i in keep])
            w.writerows(out_rows)
        print(f"{name}.csv: {len(out_rows)} rows, {len(keep)} columns"
              + (f", dropped {dropped}" if dropped else ""))
    # Rule 3: check what was actually written.
    for name in PUBLIC_TABS.values():
        with open(os.path.join(out_dir, name + ".csv"), encoding="utf-8", newline="") as f:
            head = next(csv.reader(f))
        bad = [h for h in head if is_private(h)]
        if bad:
            sys.exit(f"Stopped: private column {bad} found in {name}.csv")
    print("Privacy check passed: no private columns in data/.")


if __name__ == "__main__":
    export(sys.argv[1], sys.argv[2])
