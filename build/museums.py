"""Build docs/museums.json from a dump of the museums Sheet.

  python3 build/museums.py <dump.json> docs/museums.json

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
    text = json.dumps({"museums": ins, "exhibitions": exh}, ensure_ascii=False, separators=(",", ":"))
    if "private" in text.lower() and "(private)" in text.lower():
        sys.exit("The word '(private)' is in the output; stopping.")
    open(dest, "w", encoding="utf-8").write(text)
    print(f"{len(ins)} museums and {len(exh)} exhibitions written to {dest}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
