"""Write the sale-date calendar feed (docs/sale-dates.ics) from the site's data file.

Usage:  python3 build/ics.py docs/data.json docs/sale-dates.ics [today as YYYY-MM-DD]

An .ics file is a plain-text calendar. Calendar apps that "subscribe" to its address fetch it
again every few hours to a day, so each weekly copy of the Sheet updates everyone's calendar.

What goes in:
  - only listings marked Verified (the same rule as the website);
  - not listings that are Ended, Sold out or Cancelled;
  - one event when each presale, lottery or general sale opens;
  - one more on the last day of a lottery or application window, since that is the deadline;
  - dates from two weeks ago onward, so a calendar keeps a little history.
A sale date the Sheet does not state in full is left out (see saledates.py).

Each event keeps the same UID from week to week (listing ID + kind + date), which is how a
calendar app knows to update an event in place instead of adding a duplicate.
"""
import datetime, json, re, sys

SRC, OUT = sys.argv[1], sys.argv[2]
SITE = "https://charper25.github.io/tokyo-performing-arts/"
JST = datetime.timezone(datetime.timedelta(hours=9))
TODAY = sys.argv[3] if len(sys.argv) > 3 else datetime.datetime.now(JST).strftime("%Y-%m-%d")
SINCE = (datetime.date.fromisoformat(TODAY) - datetime.timedelta(days=14)).isoformat()
SKIP_STATUS = ("ended", "sold out", "cancelled", "canceled")
DEADLINE = re.compile(r"lotter|抽選|appl|申込|応募", re.I)

OPENS = {"presale": ("Presale opens", "先行販売開始"), "lottery": ("Lottery entry opens", "抽選受付開始"),
         "general": ("General sale", "一般発売")}
APPLY_OPENS = ("Applications open", "申込受付開始")  # a presale cell that is really an application window
CLOSES = ("Last day to apply", "申込締切")
APPLY = re.compile(r"appl|申込|応募", re.I)


def esc(text):
    """Escape text for an .ics value (RFC 5545 section 3.3.11)."""
    return (text or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r", "").replace("\n", "\\n")


def fold(line):
    """Lines may be at most 75 bytes; longer ones continue on a new line that starts with a space."""
    out, cur = [], b""
    for ch in line:
        b = ch.encode("utf-8")
        if len(cur) + len(b) > (75 if not out else 74):
            out.append(cur)
            cur = b""
        cur += b
    out.append(cur)
    return "\r\n ".join(x.decode("utf-8") for x in out)


def day_after(iso):
    return (datetime.date.fromisoformat(iso) + datetime.timedelta(days=1)).strftime("%Y%m%d")


def when(date, time):
    """All-day event when no time is published; otherwise a 30-minute event at the Tokyo time, written in UTC."""
    if not time:
        return [f"DTSTART;VALUE=DATE:{date.replace('-', '')}", f"DTEND;VALUE=DATE:{day_after(date)}"]
    start = datetime.datetime.fromisoformat(f"{date}T{time}:00").replace(tzinfo=JST).astimezone(datetime.timezone.utc)
    end = start + datetime.timedelta(minutes=30)
    return [f"DTSTART:{start:%Y%m%dT%H%M%SZ}", f"DTEND:{end:%Y%m%dT%H%M%SZ}"]


def run_dates(l):
    return l["start"] if l["end"] in ("", l["start"]) else f"{l['start']} to {l['end']}"


def describe(l, s, closing):
    page = f"{SITE}#listing-{l['id']}"
    lines = [f"{l['en']} / {l['ja']}",
             f"Performance 公演日: {run_dates(l)}",
             f"Venue 会場: {l['venueEn']} / {l['venueJa']}"]
    if closing:
        lines.append(f"Window 受付期間: {s['date']} to {s['end']}")
    if s.get("text"):
        lines.append(f"Presale and lottery 先行・抽選: {s['text']}")
    if l.get("general"):
        lines.append(f"General sale 一般発売: {l['general']}")
    if l.get("prices"):
        lines.append("Prices 料金: " + "; ".join(x.strip() for x in l["prices"].splitlines() if x.strip()))
    if l.get("where"):
        lines.append(f"Where to book 購入先: {l['where']}")
    if l.get("bookUrl", "").startswith("http"):
        lines.append(f"Official booking page 公式: {l['bookUrl']}")
    lines.append(f"Full listing 詳細: {page}")
    lines.append(f"Details last checked {l['checked']}. Sale dates can change, so confirm on the official page. "
                 f"最終確認日 {l['checked']}。発売日は変更されることがあります。公式ページでご確認ください。")
    return "\n".join(lines)


def event(l, s, closing, stamp):
    label = CLOSES if closing else OPENS[s["kind"]]
    if not closing and s["kind"] == "presale" and APPLY.search(s.get("text", "")):
        label = APPLY_OPENS
    date = s["end"] if closing else s["date"]
    uid = f"{l['id']}-{'close' if closing else s['kind']}-{date}@tokyo-performing-arts"
    out = ["BEGIN:VEVENT", f"UID:{uid}", f"DTSTAMP:{stamp}"]
    out += when(date, "" if closing else s.get("time", ""))
    summary = f"{label[0]}: {l['en']} ｜ {label[1]}：{l['ja']}"
    out += [f"SUMMARY:{esc(summary)}",
            f"DESCRIPTION:{esc(describe(l, s, closing))}",
            f"URL:{l['bookUrl'] if l.get('bookUrl', '').startswith('http') else SITE + '#listing-' + l['id']}",
            "TRANSP:TRANSPARENT",  # does not mark the person as busy
            "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{esc(label[0] + ': ' + l['en'])}",
            # all-day events: 09:00 the day before; timed events: one hour before
            "TRIGGER:-PT15H" if (closing or not s.get("time")) else "TRIGGER:-PT1H", "END:VALARM",
            "END:VEVENT"]
    return date, uid, out


data = json.load(open(SRC, encoding="utf-8"))
stamp = data["built"].replace("-", "") + "T000000Z"
events = {}
for l in data["listings"]:
    if not l.get("verified") or l["status"].lower().startswith(SKIP_STATUS):
        continue
    for s in l["sales"]:
        if s["date"] >= SINCE:
            date, uid, lines = event(l, s, False, stamp)
            events[uid] = (date, lines)
        if s.get("end") and s["end"] >= SINCE and DEADLINE.search(s.get("text", "")):
            date, uid, lines = event(l, s, True, stamp)
            events[uid] = (date, lines)

cal = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tokyo Stage Guide//Ticket sale dates//EN", "CALSCALE:GREGORIAN",
       "METHOD:PUBLISH", "X-WR-CALNAME:The Tokyo Stage Guide: ticket sale dates 発売日",
       "X-WR-CALDESC:Presale\\, lottery and general sale dates for verified listings in The Tokyo Stage Guide. "
       "Times are Tokyo time. Confirm on the official page before booking.",
       "X-WR-TIMEZONE:Asia/Tokyo", "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D"]
for uid in sorted(events, key=lambda u: (events[u][0], u)):
    cal += events[uid][1]
cal.append("END:VCALENDAR")
with open(OUT, "w", encoding="utf-8", newline="") as f:
    f.write("\r\n".join(fold(x) for x in cal) + "\r\n")
print(f"{OUT}: {len(events)} sale-date events from {SINCE} onward (verified listings only).")
