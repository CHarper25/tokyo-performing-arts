#!/usr/bin/env python3
"""Build docs/sites.json (historic sites) from a dump of the "Tokyo Historic Sites Guide" Sheet.

    python3 build/sites.py <dump.json> docs/sites.json

The dump is {"sites": rows} with the header row first. It holds private columns, so it is
never committed. Only the columns named below are copied, and only rows whose
"Verified on an official page?" is "Yes". Left out on purpose: every "(private)" column,
the group visit columns (group booking is not shown on the site), "Works for Minerva groups?",
audience flags, "Facts still missing" and "Source conflicts / open questions".
"""
import json
import sys

COLS = {
    "id": "Site ID", "ja": "Name (JA)", "en": "Name (EN)", "kana": "Reading (kana)", "kind": "Site type", "types": "Site type IDs",
    "area": "Area", "city": "City / ward", "station": "Nearest station (EN)", "stationJa": "Nearest station (JA)",
    "travel": "Travel from central Tokyo (EN)", "travelJa": "Travel from central Tokyo (JA)",
    "postal": "Postal code", "addrJa": "Address (JA)", "addrEn": "Address (EN)", "maps": "Google Maps link", "site": "Official site", "access": "Access page",
    "built": "Founded or built (EN)", "builtJa": "Founded or built (JA)", "history": "History summary (EN)", "historyJa": "History summary (JA)",
    "legend": "Legend or tradition (EN)", "legendJa": "Legend or tradition (JA)", "desig": "Designations (EN)", "desigJa": "Designations (JA)",
    "survives": "What survives", "see": "What you can see today (EN)", "seeJa": "What you can see today (JA)", "open": "Public access",
    "grounds": "Grounds hours (EN)", "groundsJa": "Grounds hours (JA)", "hours": "Paid-area hours (EN)", "hoursJa": "Paid-area hours (JA)",
    "last": "Last entry (EN)", "lastJa": "Last entry (JA)", "closed": "Closed days (EN)", "closedJa": "Closed days (JA)",
    "season": "Seasonal limits (EN)", "seasonJa": "Seasonal limits (JA)", "price": "Admission (EN)", "priceJa": "Admission (JA)",
    "adult": "Lowest adult price (¥)", "student": "Lowest student price (¥)", "free": "Free-entry rules (EN)", "freeJa": "Free-entry rules (JA)",
    "terrain": "Terrain and steps (EN)", "terrainJa": "Terrain and steps (JA)", "wheel": "Wheelchair access (EN)", "wheelJa": "Wheelchair access (JA)",
    "toilets": "Toilets?", "lang": "Language access (EN)", "langJa": "Language access (JA)", "tours": "Tours and volunteer guides (EN)", "toursJa": "Tours and volunteer guides (JA)",
    "booking": "Booking needed?", "bookHow": "Booking details (EN)", "bookHowJa": "Booking details (JA)",
    "photo": "Photography rules (EN)", "photoJa": "Photography rules (JA)", "manners": "Visitor manners (EN)", "mannersJa": "Visitor manners (JA)",
    "stamp": "Goshuin or castle stamp?", "stampHow": "Stamp details (EN)", "stampHowJa": "Stamp details (JA)", "museums": "Museum tracker IDs",
    "notice": "Visitor notice (EN)", "noticeJa": "Visitor notice (JA)", "noticeEnds": "Notice ends", "closedUntil": "Closed until",
    "source": "Source link", "checked": "Last checked",
}
# The Sheet has no theme column yet. Places of worship go under Faith and Ideas, everything else under
# History and Memory, with the other of the two as a second theme for temples and shrines.
THEMES = {"Temple": ["THM-04", "THM-03"], "Shrine": ["THM-04", "THM-03"]}


def main(src, dest):
    rows = json.load(open(src, encoding="utf-8"))["sites"]
    head = rows[0]
    out = []
    for r in rows[1:]:
        r = r + [""] * (len(head) - len(r))
        row = dict(zip(head, r))
        if row.get("Verified on an official page?") != "Yes" or not row.get("Site ID"):
            continue
        o = {}
        for key, col in COLS.items():
            v = str(row.get(col, "")).strip()
            if not v:
                continue
            if key in ("adult", "student"):
                try:
                    v = int(float(v.replace(",", "")))
                except ValueError:
                    continue
            elif key in ("types", "museums"):
                v = [x for x in v.split("|") if x]
                if key == "museums":
                    v = [x for x in v if x.startswith("INS-")]
            o[key] = v
        # Cole, 30 Dec 2026: where the grounds and main halls are free and only some parts charge, say so.
        # The Admission text of such a row begins "Grounds ... free"; the price numbers are then for the paid areas.
        first = o.get("price", "").split(".")[0].lower()
        if first.startswith("grounds") and "free" in first:
            o["freeGrounds"] = True
        o["themes"] = THEMES.get(o.get("kind"), ["THM-03"])
        out.append(o)
    json.dump({"sites": out}, open(dest, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(out)} historic sites written to {dest}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
