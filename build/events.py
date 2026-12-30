#!/usr/bin/env python3
"""Build docs/events.json (talks and events in English) from a dump of the "Tokyo English Talks and
Events Tracker" Sheet.

    python3 build/events.py <dump.json> docs/events.json

The dump is {"events": rows, "venues": rows} with the header row first. It holds private columns, so
it is never committed. Only the columns named below are copied: the list says what may go public,
so a new column in the Sheet stays out until it is added here. Left out on purpose: every "(private)"
column ("For Cole? (private)", "Private notes"), the Minerva columns ("For Minerva?", "Group notes
for Minerva", "Student value") and "For general public?".

Rows kept: "Verified?" is "Yes", not ended or cancelled, and held online or in the Tokyo area.
"""
import json
import sys

COLS = {
    "id": "Event ID", "record": "Record type", "series": "Series ID", "title": "Title", "en": "English title (unofficial)",
    "kind": "Event type", "subject": "Subject area", "org": "Organiser (fills itself)", "host": "Host institution",
    "speakers": "Speakers and affiliations", "venueId": "Venue ID", "venue": "Venue (fills itself)", "city": "City or ward (fills itself)",
    "start": "Start date", "end": "End date", "from": "Start time (JST)", "to": "End time (JST)", "lang": "Language", "format": "Format",
    "cost": "Cost", "student": "Student price", "reg": "Registration required?", "deadline": "Registration deadline", "capacity": "Capacity",
    "regUrl": "Registration link", "who": "Who may attend", "details": "Attendance details", "status": "Status",
    "source": "Source link", "checked": "Last checked", "note": "Note",
}
VENUE = {"addr": "Address", "station": "Nearest station", "access": "Access notes"}
# PROPOSED theme tags (Claude, 30 Dec 2026; not yet confirmed by Cole). The Sheet has no theme column,
# so each subject area maps to one of the site's themes, with a few events tagged by hand below.
SUBJECT = {
    "Technology and AI": ["THM-07"], "Startups and venture": ["THM-06"], "Finance and business": ["THM-06"],
    "Science and medicine": ["THM-08"], "Policy and international relations": ["THM-05"],
    "History and culture": ["THM-03"], "Sustainability and cities": ["THM-05"], "Careers and life in Japan": [], "Mixed": [],
}
BY_ID = {
    "EVT-2027-0007": ["THM-01"], "EVT-2027-0014": ["THM-01"], "EVT-2027-0017": ["THM-01"],  # design talks, artist talk
    "EVT-2027-0012": ["THM-04", "THM-07"],  # AI in Buddhist studies
    "EVT-2027-0024": ["THM-01", "THM-07"], "EVT-2027-0032": ["THM-01", "THM-07"], "EVT-2027-0060": ["THM-01", "THM-07"],  # design of digital products
    "EVT-2027-0086": ["THM-02"],  # writers' workshop
    "EVT-2027-0001": ["THM-05"], "EVT-2027-0008": ["THM-03", "THM-05"],  # anthropology of daily life; disaster history
}
BLANK = ("", "not announced")


def table(rows):
    head = rows[0]
    return [dict(zip(head, r + [""] * (len(head) - len(r)))) for r in rows[1:] if r and r[0].strip()]


def main(src, dest):
    dump = json.load(open(src, encoding="utf-8"))
    for name in list(COLS.values()) + ["Verified?"]:
        if name not in dump["events"][0]:
            sys.exit(f"Column missing from the dump: {name}")
    for name in list(COLS.values()) + list(VENUE.values()):
        if "private" in name.lower() or "cole" in name.lower():
            sys.exit(f"A private column is on the copy list: {name}")
    venues = {v["Venue ID"]: v for v in table(dump.get("venues") or [["Venue ID"]])}
    out = []
    for row in table(dump["events"]):
        if row["Verified?"].strip() != "Yes" or row["Status"].strip() in ("Ended", "Cancelled"):
            continue
        if "outside tokyo area" in row["City or ward (fills itself)"].lower():
            continue
        o = {}
        for key, col in COLS.items():
            v = str(row.get(col, "")).strip()
            if v and v.lower() not in BLANK:
                o[key] = v
        if not o.get("start"):
            continue
        v = venues.get(o.get("venueId"), {})
        for key, col in VENUE.items():
            t = str(v.get(col, "")).strip()
            if t and t.lower() not in BLANK:
                o[key] = t
        o["themes"] = BY_ID.get(o["id"], SUBJECT.get(o.get("subject"), []))
        out.append(o)
    out.sort(key=lambda e: (e["start"], e.get("from", ""), e["id"]))
    text = json.dumps({"events": out}, ensure_ascii=False, separators=(",", ":"))
    for bad in ("(private)", "Private notes", "For Cole", "For Minerva", "Minerva group", "fellowship"):
        if bad.lower() in text.lower():
            sys.exit(f"Refusing to write: the output mentions '{bad}'")
    open(dest, "w", encoding="utf-8").write(text)
    print(f"{len(out)} events written to {dest}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
