"""Build docs/museums.json from a dump of the museums Sheet.

  python3 build/museums.py <dump.json> docs/museums.json [docs/guides.json]

With a third argument it also writes the learning guides (art types, periods, people, key works, glossary,
further reading). Those tabs have no "verified" column; each guide keeps its "Entry status" (Reviewed or
Draft) so the site can label drafts. Image columns are not copied: no picture permission has been cleared.

The dump is {"ins": [[header...], [row...]...], "exh": [...]}: the Institutions and Exhibitions tabs as
read from the Sheet. It holds private columns, so it is never kept in the repository. This script copies
only the columns named below, and only rows marked "Yes" under "Verified on an official page?".
An exhibition is kept only when its museum is kept too. Group-booking columns are left out on purpose
(group booking is not shown on the site), and so are working notes and anything headed "private".
"""
import json, sys

INS = {  # key on the site: column heading in the Sheet
    "id": "Institution ID", "ja": "Name (JA)", "en": "Name (EN)", "kind": "Institution type", "runBy": "Run by",
    "area": "Area", "city": "City / ward", "station": "Nearest station", "stationJa": "Nearest station (JA)",
    "postal": "Postal code", "addrJa": "Address (JA)", "addrEn": "Address (EN)", "maps": "Google Maps link",
    "site": "Official site", "access": "Access page", "hours": "Opening hours (EN)", "hoursJa": "Opening hours (JA)",
    "closed": "Closed days (EN)", "closedJa": "Closed days (JA)", "late": "Late-opening days (EN)", "lateJa": "Late-opening days (JA)",
    "price": "Collection admission (EN)", "priceJa": "Collection admission (JA)", "adult": "Lowest adult price (¥)",
    "student": "Lowest student price (¥)", "free": "Free-entry rules", "freeJa": "Free-entry rules (JA)",
    "about": "Collection summary (EN)", "aboutJa": "Collection summary (JA)", "lang": "Language access", "langJa": "Language access (JA)",
    "accessib": "Accessibility", "accessibJa": "Accessibility (JA)", "photo": "Photography rules", "photoJa": "Photography rules (JA)",
    "facil": "Facilities", "facilJa": "Facilities (JA)", "timed": "Timed entry normally needed?",
    "notice": "Visitor notice (EN)", "noticeJa": "Visitor notice (JA)", "noticeEnds": "Notice ends", "closedUntil": "Closed until",
    "themes": "Theme IDs", "source": "Source link", "checked": "Last checked",
}
EXH = {
    "id": "Exhibition ID", "ja": "Title (JA)", "en": "Title (EN)", "enOfficial": "EN title official?", "kind": "Exhibition type",
    "ins": "Institution ID", "room": "Gallery or floor", "roomJa": "Gallery or floor (JA)", "artists": "Artists as listed (JA)",
    "about": "Period, medium or theme", "aboutJa": "Period, medium or theme (JA)", "start": "Opening date", "end": "Closing date",
    "hours": "Hours (EN)", "hoursJa": "Hours (JA)", "closed": "Closed days (EN)", "closedJa": "Closed days (JA)",
    "rotation": "Rotation dates", "rotationJa": "Rotation dates (JA)", "price": "Admission (EN)", "priceJa": "Admission (JA)",
    "adult": "Lowest adult price (¥)", "student": "Lowest student price (¥)", "timed": "Timed entry required?",
    "saleOpens": "Ticket sale opens", "booking": "Booking details", "bookingJa": "Booking details (JA)", "bookUrl": "Official booking link",
    "lang": "Language access", "langJa": "Language access (JA)", "note": "Note (EN)", "noteJa": "Note (JA)",
    "notice": "Visitor notice (EN)", "noticeJa": "Visitor notice (JA)", "noticeEnds": "Notice ends",
    "themes": "Theme IDs", "source": "Source link", "checked": "Last checked",
    "types": "Art type IDs", "periods": "Period IDs",
}
EVT = {  # talks, tours and workshops tied to an exhibition (the museums Sheet's Events tab, MEV- IDs)
    "id": "Event ID", "exh": "Exhibition ID", "ins": "Institution ID", "ja": "Title (JA)", "en": "Title (EN)", "kind": "Event type",
    "start": "Start date", "end": "End date", "times": "Times", "timesJa": "Times (JA)", "price": "Price", "priceJa": "Price (JA)",
    "booking": "Booking details", "bookingJa": "Booking details (JA)", "bookUrl": "Official booking link", "source": "Source link", "checked": "Last checked",
    # Fairs and tournaments have no museum: they carry their own venue, area, prices and themes.
    "venue": "Venue (EN)", "venueJa": "Venue (JA)", "area": "Area", "note": "Note (EN)", "noteJa": "Note (JA)",
    "adult": "Lowest adult price (¥)", "student": "Lowest student price (¥)", "themes": "Theme IDs",
}
VERIFIED = "Verified on an official page?"
NUMBERS = ("adult", "student")


def table(rows, cols):
    head = rows[0]
    for name in list(cols.values()) + [VERIFIED]:
        if name not in head:
            sys.exit(f"Column missing from the dump: {name}")
    for name in cols.values():
        if "private" in name.lower():
            sys.exit(f"A private column is on the copy list: {name}")
    at = {name: head.index(name) for name in list(cols.values()) + [VERIFIED]}
    out = []
    for r in rows[1:]:
        r = r + [""] * (len(head) - len(r))
        if not r[0].strip() or r[at[VERIFIED]].strip() != "Yes":
            continue
        rec = {}
        for key, name in cols.items():
            v = r[at[name]].strip()
            if not v:
                continue
            if key in NUMBERS:
                try:
                    v = int(float(v.replace(",", "")))
                except ValueError:
                    continue
            elif key == "themes":
                v = [t for t in v.split("|") if t.startswith("THM-")]
            elif key in ("types", "periods"):
                v = [t for t in v.split("|") if t]
            elif key == "enOfficial":
                v = v == "Yes"
            rec[key] = v
        out.append(rec)
    return out


def main(src, dest):
    dump = json.load(open(src, encoding="utf-8"))
    ins = table(dump["ins"], INS)
    keep = {i["id"] for i in ins}
    exh = [e for e in table(dump["exh"], EXH) if e.get("ins") in keep and e.get("start") and e.get("end")]
    exh.sort(key=lambda e: (e["end"], e["id"]))
    evs = [e for e in table(dump["events"], EVT) if (e.get("ins") in keep or (not e.get("ins") and e.get("venue"))) and e.get("start")] if dump.get("events") else []
    evs.sort(key=lambda e: (e["start"], e["id"]))
    text = json.dumps({"museums": ins, "exhibitions": exh, "events": evs}, ensure_ascii=False, separators=(",", ":"))
    if "private" in text.lower() and "(private)" in text.lower():
        sys.exit("The word '(private)' is in the output; stopping.")
    open(dest, "w", encoding="utf-8").write(text)
    print(f"{len(ins)} museums, {len(exh)} exhibitions and {len(evs)} museum events written to {dest}")


GUIDES = {
    "types": ("types", {"id": "Art type ID", "order": "Order", "en": "Name (EN)", "ja": "Name (JA)", "kana": "Reading (kana)", "group": "Group",
              "intro": "Introduction (EN)", "introJa": "Introduction (JA)", "history": "History in brief (EN)", "historyJa": "History in brief (JA)",
              "making": "Materials and making (EN)", "makingJa": "Materials and making (JA)", "look": "How to look (EN)", "lookJa": "How to look (JA)",
              "notice": "What to notice in a gallery (EN)", "noticeJa": "What to notice in a gallery (JA)", "where": "Where to see it",
              "status": "Entry status", "source": "Source link", "checked": "Last checked"}),
    "periods": ("periods", {"id": "Period or school ID", "kind": "Kind", "en": "Name (EN)", "ja": "Name (JA)", "kana": "Reading (kana)", "dates": "Dates",
                "from": "Start year", "to": "End year", "traits": "Traits (EN)", "traitsJa": "Traits (JA)", "names": "Key names", "types": "Art type IDs", "source": "Source link"}),
    "eras": ("pguides", {"id": "Period ID", "status": "Entry status", "intro": "Introduction (EN)", "introJa": "Introduction (JA)",
             "history": "History in brief (EN)", "historyJa": "History in brief (JA)", "lived": "How people lived (EN)", "livedJa": "How people lived (JA)",
             "look": "How to look (EN)", "lookJa": "How to look (JA)", "notice": "What to notice in a history museum (EN)", "noticeJa": "What to notice in a history museum (JA)",
             "where": "Where to see it", "source": "Source link", "checked": "Last checked"}),
    "people": ("people", {"id": "Person ID", "ja": "Name (JA)", "en": "Name (EN)", "kana": "Reading (kana)", "born": "Born", "died": "Died",
               "role": "Role (EN)", "roleJa": "Role (JA)", "periods": "Period IDs", "profile": "Profile (EN)", "profileJa": "Profile (JA)", "source": "Source link"}),
    "works": ("works", {"id": "Work ID", "ja": "Title (JA)", "en": "Title (EN)", "artist": "Artist ID", "type": "Art type ID", "period": "Period or school ID",
              "ins": "Holding institution ID", "holder": "Holder in words", "date": "Date made", "rank": "Designation", "why": "Why it matters (EN)", "whyJa": "Why it matters (JA)",
              "shown": "How often shown", "source": "Source link"}),
    "glossary": ("gloss", {"id": "Glossary ID", "en": "Term (EN)", "ja": "Term (JA)", "kana": "Reading (kana)", "cat": "Category",
                 "def": "Definition (EN)", "defJa": "Definition (JA)", "types": "Art type IDs", "periods": "Period IDs", "source": "Source link"}),
    "links": ("links", {"id": "Link ID", "about": "About ID", "title": "Title", "by": "Author or publisher", "kind": "Kind", "lang": "Language",
              "url": "Web address", "why": "Why it helps (EN)", "whyJa": "Why it helps (JA)"}),
}
LISTS = ("where", "types", "periods")


def plain(rows, cols):
    head = rows[0]
    for name in cols.values():
        if name not in head:
            sys.exit(f"Column missing from the dump: {name}")
        if "private" in name.lower() or "image" in name.lower():
            sys.exit(f"A column that must not be copied is on the list: {name}")
    out = []
    for r in rows[1:]:
        r = r + [""] * (len(head) - len(r))
        if not r[0].strip():
            continue
        rec = {}
        for key, name in cols.items():
            v = r[head.index(name)].strip()
            if v:
                rec[key] = [x for x in v.split("|") if x] if key in LISTS else v
        out.append(rec)
    return out


def guides(src, dest):
    dump = json.load(open(src, encoding="utf-8"))
    out = {key: plain(dump[tab], cols) for key, (tab, cols) in GUIDES.items()}
    names = {r[0]: [r[1], r[3]] for r in dump.get("artists", [])[1:] if r and len(r) > 3}
    for w in out["works"]:
        if w.get("artist") in names:
            w["artistJa"], w["artistEn"] = names[w["artist"]]
        w.pop("artist", None)
    for w in out["links"]:
        if not w.get("url", "").startswith("http"):
            w.pop("url", None)
    open(dest, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(", ".join(f"{len(v)} {k}" for k, v in out.items()), "written to", dest)


if __name__ == "__main__":
    main(*sys.argv[1:3])
    if len(sys.argv) > 3:
        guides(sys.argv[1], sys.argv[3])
