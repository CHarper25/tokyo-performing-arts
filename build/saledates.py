"""Read ticket sale dates out of the free text in the Sheet's two sale columns.

Used by build.py (for the site's Book soon page) and ics.py (for the calendar feed), so both
always agree. The rule throughout: a date is only used when the text states it in full.
A day and month with no year is skipped rather than guessed, unless it opens a window whose
closing date carries the year ("15 Jan 09:00 to 20 Jan 2027").
"""
import re

MON = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
MONTHS = {m.lower(): i + 1 for i, m in enumerate(MON.split("|"))}

# "22 Dec 2026, 10:00", "15 Jan 09:00", "8 Jan 2027", "5 January"
FULL = rf"(?P<d>\d{{1,2}})\s+(?P<m>{MON})[a-z]*\.?(?:\s+(?P<y>\d{{4}}))?(?:,?\s*(?:at\s+)?(?P<t>\d{{1,2}}:\d{{2}}))?"
# the "21" in "21 to 26 Dec 2026": a bare day that opens a window
BARE = rf"(?P<bd>\d{{1,2}})(?=\s*(?:to|-|–)\s*\d{{1,2}}\s+(?:{MON}))"
TOKEN = re.compile(rf"(?<![\d:,.¥])(?:{FULL}|{BARE})")
JOIN = re.compile(r"^\s*(?:\([A-Za-z]{3}\))?\s*(?:to|until|through|-|–|~|〜)\s*$")
ISO_LEAD = re.compile(r"^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}:\d{2}))?")


def _valid(y, m, d):
    return 1 <= m <= 12 and 1 <= d <= [31, 29 if y % 4 == 0 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]


def _iso(y, m, d):
    return f"{y:04d}-{m:02d}-{d:02d}" if _valid(y, m, d) else ""


def _clock(t):
    if not t:
        return ""
    h, mi = t.split(":")
    return f"{int(h):02d}:{mi}" if int(h) < 24 and int(mi) < 60 else ""


def presale_dates(text):
    """Return [{"date", "end", "time"}] for each sale date or window stated in the text."""
    toks = []
    for m in TOKEN.finditer(text or ""):
        if m.group("bd"):
            toks.append({"bare": True, "d": int(m.group("bd")), "m": None, "y": None, "t": "", "s": m.start(), "e": m.end()})
        else:
            toks.append({"bare": False, "d": int(m.group("d")), "m": MONTHS[m.group("m").lower()],
                         "y": int(m.group("y")) if m.group("y") else None, "t": _clock(m.group("t")),
                         "s": m.start(), "e": m.end()})
    found, i = [], 0
    while i < len(toks):
        a = toks[i]
        b = toks[i + 1] if i + 1 < len(toks) else None
        joined = b is not None and not b["bare"] and JOIN.match(text[a["e"]:b["s"]])
        if joined and b["y"]:
            month = a["m"] or b["m"]
            year = a["y"] or (b["y"] - 1 if month > b["m"] else b["y"])  # "14 Dec 10:00 to 14 Jan 2027"
            start, end = _iso(year, month, a["d"]), _iso(b["y"], b["m"], b["d"])
            if start and end and start <= end:
                found.append({"date": start, "end": end if end != start else "", "time": a["t"]})
            i += 2
            continue
        if not a["bare"] and a["y"]:
            start = _iso(a["y"], a["m"], a["d"])
            if start:
                found.append({"date": start, "end": "", "time": a["t"]})
        i += 1
    seen, out = set(), []
    for f in found:  # the same date written twice in one cell is one reminder
        key = (f["date"], f["end"])
        if key not in seen:
            seen.add(key)
            out.append(f)
    return out


def general_date(text):
    """Return {"date", "time"} for the general sale date, or None when no full date is stated."""
    text = (text or "").strip()
    m = ISO_LEAD.match(text)
    if m:
        date = _iso(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        return {"date": date, "time": _clock(m.group(4))} if date else None
    m = re.search(rf"\bopens?\s+(?:on\s+)?{FULL}", text)  # "booking opens 18 Jan 2027 10:00"
    if m and m.group("y"):
        date = _iso(int(m.group("y")), MONTHS[m.group("m").lower()], int(m.group("d")))
        return {"date": date, "time": _clock(m.group("t"))} if date else None
    return None


def sales_for(presale_text, general_text):
    """The list build.py stores on each listing as "sales"."""
    # A cell can hold several windows separated by ";" (a lottery, then a first-come presale),
    # so each part is labelled on its own words.
    sales = []
    for part in (presale_text or "").split(";"):
        kind = "lottery" if "lotter" in part.lower() or "抽選" in part else "presale"
        sales += [dict(d, kind=kind, text=presale_text) for d in presale_dates(part)]
    g = general_date(general_text)
    if g:
        sales.append({"date": g["date"], "end": "", "time": g["time"], "kind": "general", "text": ""})
    return sales
