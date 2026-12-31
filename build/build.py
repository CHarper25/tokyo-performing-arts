"""Export step: turn the raw sheet dumps into the public data file the site reads.

This is where the public/private rules are applied:
  - the two private note columns are never copied
  - the working-notes column is only used to work out "verified", then dropped
"""
import json, re, sys, unicodedata, collections
from saledates import sales_for

RAW, OUT = sys.argv[1], sys.argv[2]

def load_values(name):
    return json.load(open(f"{RAW}/{name}.json", encoding="utf-8"))["values"]

def records(rows):
    head = rows[0]
    out = []
    for r in rows[1:]:
        r = list(r) + [""] * (len(head) - len(r))
        if not r[0].strip():
            continue
        out.append(dict(zip(head, [c.strip() for c in r])))
    return out

# fresh.json holds every tab as {tab name: rows}. Each art form has its own tabs with the same columns.
tabs = json.load(open(f"{RAW}/fresh.json", encoding="utf-8"))
def tab(name):
    return records(tabs.get(name) or [[]])
# A form's own Listings tab wins over an older copy of the same row left on the main Listings tab.
own = tab("Bunraku Listings") + tab("Kabuki Listings")
own_ids = {l["ID"] for l in own}
listings_raw = [l for l in tab("Listings") if l["ID"] not in own_ids] + own + tab("Other Forms Listings")

# Kabuki tabs name a few columns differently; rename them so one piece of code reads all three catalogues.
KAB_REP = {"Title (JA, formal 本名題)": "Title (JA)", "Common title and alternate titles (通称)": "Alternate titles and school variants",
           "Origin and source material": "Source material", "First performed": "First performed (Bunraku only)",
           "Stage devices and props": "Stage props (作り物)"}
KAB_PER = {"Name (JA, with generation)": "Name (JA)", "Yagō 屋号 (guild name)": "School", "Base (Tokyo / Kamigata)": "Association branch (base)",
           "Teacher and lineage (father, previous names)": "Teacher and lineage"}
def renamed(rows, names):
    return [{names.get(k, k): v for k, v in r.items()} for r in rows]
REP_COLS = tabs["Repertoire"][0] + tabs["Bunraku Repertoire"][0]
rep_raw = [dict({c: "" for c in REP_COLS}, **r) for r in
           tab("Repertoire") + tab("Bunraku Repertoire") + renamed(tab("Kabuki Repertoire"), KAB_REP)]
per_raw = ([dict(r, form="noh") for r in tab("Performers")] + [dict(r, form="bunraku") for r in tab("Bunraku Performers")] +
           [dict(r, form="kabuki") for r in renamed(tab("Kabuki Performers"), KAB_PER)])
plays_raw = records(tabs["Plays"])
venues_raw = records(tabs["Venues and Sources"])
forms_raw = records(tabs["Art Forms"])

PRIVATE = {"Minerva notes (private)", "Personal notes (private)"}
MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
ISO = re.compile(r"^\d{4}-\d{2}-\d{2}$")

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"\(.*?\)", "", s)
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60]

def yen(text):
    return [int(x.replace(",", "")) for x in re.findall(r"¥\s?([\d,]+)", text)]

FORM_KEYS = [("noh", "Noh"), ("kyogen", "Kyogen"), ("bunraku", "Bunraku"), ("gagaku", "Gagaku"),
             ("hogaku", "Hogaku"), ("butoh", "Butoh"), ("english", "English-language"), ("kabuki", "Kabuki")]

# Art forms added later are matched on the name before any bracket, e.g. "Opera (concert performance)" -> opera.
FORM_NAMES = {"Ballet": "ballet", "Nihon Buyo": "buyo", "Classical music": "classical", "Stand-up comedy": "comedy", "Live house": "livehouse",
              "Contemporary dance": "dance", "Drag and cabaret": "drag", "Folk performing arts and festivals": "folk",
              "Free public-space performances": "free", "Improv comedy": "improv", "Jazz": "jazz", "Kagura": "kagura",
              "Musical theatre": "musical", "Opera": "opera", "Behind the scenes": "backstage", "Puppet theatre": "puppet", "Circus and acrobatics": "circus", "Dance shows": "danceshow",
              "Rakugo": "rakugo", "Taiko": "taiko", "Takarazuka Revue": "takarazuka", "Theatre": "theatre",
              "University and conservatory concerts": "university", "Yose": "yose",
              "Wordless shows": "wordless", "Magic and illusion": "magic"}

def form_keys(text):
    base = text.split(" (")[0].strip()
    if base in FORM_NAMES:
        return [FORM_NAMES[base]]
    return [k for k, word in FORM_KEYS if word.lower() in text.lower()] or ["other"]

# A musical or play whose Language access begins "Performed in English" (a touring cast from abroad, say)
# is also listed under English-language theatre, so that filter does not miss it. "Performed in English and
# Japanese" does not count, and neither do other art forms such as stand-up or rakugo.
STAGE_FORMS = {"musical", "theatre"}

def listing_forms(art_form, lang):
    keys = form_keys(art_form)
    low = lang.strip().lower()
    if (STAGE_FORMS & set(keys) and "english" not in keys
            and low.startswith("performed in english") and not low.startswith("performed in english and")):
        keys = keys + ["english"]
    return keys

# ---------- plays: Repertoire is the catalogue, the Plays tab adds synopses ----------
plays_by_id = {p["Play ID"]: p for p in plays_raw}
play_to_rep = {}
plays = []
SEASONS = [("newyear", "正月"), ("spring", "春"), ("summer", "夏"), ("autumn", "秋"), ("winter", "冬")]
NOH_THEMES = {"1": "noh-gods", "2": "noh-warriors", "3": "noh-women", "4": "noh-madness", "5": "noh-demons"}

def useful(v):
    low = v.lower()
    return "" if low in ("", "-", "to be written", "to research", "to be researched", "not yet translated", "n/a") or low.startswith(("n/a (", "not stated in source")) else v

for r in rep_raw:
    extra = plays_by_id.get(r["Plays tab ID"], {})
    if r["Plays tab ID"]:
        play_to_rep[r["Plays tab ID"]] = r["Repertoire ID"]
    form = form_keys(r["Art form"])[0]
    play_to_rep[r["Repertoire ID"]] = r["Repertoire ID"]
    seasons = [k for k, mark in SEASONS if mark in r["Season"]]
    if form == "noh":
        themes = [NOH_THEMES[c] for c in re.findall(r"[1-5]", r["Category (EN)"])]
    elif form == "kyogen":
        themes = ["kyogen-" + slug(r["Category (EN)"])] if r["Category (EN)"] else []
    else:
        themes = []
    schools = {}
    for col in r:
        m = re.match(r"(\w+) \S+( \(kyogen\))?$", col)
        if m and col.split()[0] in ("Kanze", "Hosho", "Komparu", "Kongo", "Kita", "Okura", "Izumi"):
            schools[col.split()[0]] = r[col]
    plays.append({
        "id": r["Repertoire ID"], "form": form, "ja": r["Title (JA)"], "kana": r["Reading (kana)"],
        "romaji": r["Reading (romaji)"],
        "en": useful(r["Title (EN)"]) or useful(extra.get("Play title (EN)", "")),
        "enOfficial": (r["EN title official?"] or extra.get("EN title official?", "")),
        "alt": r["Alternate titles and school variants"], "catJa": r["Category (JA)"], "catEn": r["Category (EN)"],
        "season": useful(r["Season"]), "seasons": seasons, "themes": themes,
        "schools": [k for k, v in schools.items() if v.upper().startswith("Y")],
        "schoolsKnown": any(v.upper()[:1] in ("Y", "N") for v in schools.values()),
        "status": "" if r["Repertoire status"].startswith("Current") else r["Repertoire status"],
        "sameAs": r["Same play as (ID)"],
        "learn": useful(r["Learn more link"]) or useful(extra.get("Learn more (synopsis and background links)", "")),
        "synEn": useful(r.get("Synopsis (EN)", "")) or useful(extra.get("Synopsis (EN)", "")),
        "synJa": useful(r.get("Synopsis (JA)", "")) or useful(extra.get("Synopsis (JA)", "")),
        "watchEn": useful(r.get("What to watch for (EN)", "")), "watchJa": useful(r.get("What to watch for (JA)", "")),
        "bgEn": useful(r.get("Background and history (EN)", "")), "bgJa": useful(r.get("Background and history (JA)", "")),
        "masks": useful(r.get("Masks", "")), "props": useful(r.get("Stage props (作り物)", "")),
        "time": useful(r.get("Running time", "")),
        "first": useful(r.get("First performed (Bunraku only)", "")), "scenes": useful(r.get("Scenes staged in 2027 (段)", "")),
        "famous": useful(r.get("Famous scenes and acts", "")), "music": useful(r.get("Music (竹本・長唄・常磐津・清元)", "")),
        "scriptOrig": useful(extra.get("Script in the original (link or edition)", "")),
        "scriptTrans": useful(extra.get("Script in translation (link or edition)", "")),
        "author": useful(r["Author (attributed)"]), "material": useful(r["Source material"]),
        "setting": useful(r["Setting"]), "roles": useful(r["Main roles"]),
        "src": "nohgaku" if "nohgaku.or.jp" in r["Source and last checked"] else
               "nipponica" if "Nipponica" in r["Source and last checked"] and form == "kyogen" else "",
        "unverified": "not yet checked against a source" in r["Source and last checked"],
        "srcText": re.sub(r"https?://\S+", "", r["Source and last checked"]).strip() if form in ("bunraku", "kabuki") else "",
    })
# plays that exist only on the Plays tab (for example Bunraku)
for p in plays_raw:
    if p["Play ID"] in play_to_rep:
        continue
    play_to_rep[p["Play ID"]] = p["Play ID"]
    plays.append({
        "id": p["Play ID"], "form": form_keys(p["Art form"])[0], "ja": p["Play title (JA)"], "kana": "",
        "romaji": p["Reading (romaji)"], "en": useful(p["Play title (EN)"]), "enOfficial": p["EN title official?"],
        "alt": "", "catJa": "", "catEn": "", "season": "", "seasons": [], "themes": [], "schools": [], "schoolsKnown": False,
        "status": p["Art form"], "sameAs": "", "learn": useful(p.get("Learn more (synopsis and background links)", "")),
        "synEn": useful(p.get("Synopsis (EN)", "")), "synJa": useful(p.get("Synopsis (JA)", "")),
        "scriptOrig": "", "scriptTrans": "", "src": "", "author": "", "material": "", "setting": "", "roles": "",
    })

title_index = collections.defaultdict(list)
for p in plays:
    title_index[p["ja"]].append(p["id"])
play_form = {p["id"]: p["form"] for p in plays}

# ---------- performers ----------
performers = []
for r in per_raw:
    photo = r.get("Photo URL", "")
    performers.append({
        "form": r["form"], "photo": photo if photo.startswith("https://") else "", "mask": photo.startswith("placeholder-noh-mask"), "photoCredit": r.get("Photo credit", ""),
        "link": next((u for u in r.get("Other links", "").split() if u.startswith("https://")), ""),
        "id": r["Performer ID"], "ja": r["Name (JA)"], "kana": r["Reading (kana)"], "romaji": r["Name (romaji)"],
        "roleJa": r["Role type (JA)"], "roleEn": r["Role type (EN)"], "school": "" if r["School"].lower().startswith("n/a") else r["School"],
        "group": r["Family or group"], "born": r["Born (year)"], "branch": r["Association branch (base)"],
        "honours": r["Titles and honours"], "lineage": r["Teacher and lineage"],
        "profEn": useful(r["Profile (EN)"]), "profJa": useful(r["Profile (JA)"]),
        "site": r["Official site"], "source": re.sub(r"https?://\S+", "", r["Source and last checked"]).replace(" ,", ",").strip(),
    })
def bare(name):  # 松本 白鸚（二代目） -> 松本白鸚
    return re.sub(r"[（(].*?[）)]|\s+", "", name)
name_index = [(bare(p["ja"]), p["id"]) for p in performers if len(bare(p["ja"])) >= 3]

# ---------- venues: built from the listings, enriched from the Venues tab ----------
def area_of(city):
    c = city.lower()
    if "(nationwide)" in c: return "nationwide"  # beyond the day-trip area; the site keeps these out of the Tokyo-area date views
    if "day trip" in c: return "daytrip"
    if "kanagawa" in c or "yokohama" in c: return "kanagawa"
    if "saitama" in c: return "saitama"
    if "chiba" in c: return "chiba"
    if "-ku" in c: return "central"
    return "tama"

# The Venues tab gives each building one ID. Listings point to it through their "Venue ID" column.
def not_yet(v):
    return "" if v.lower().startswith(("not yet", "not on")) else v
old_links = {v["Venue or presenter (JA)"]: v for v in venues_raw}
venue_tab = {}
for v in tab("Venues"):
    link = next((o for k, o in old_links.items() if v["Venue (JA)"][:5] in k), {})
    venue_tab[v["Venue ID"]] = {
        "slug": v["Venue ID"], "en": v["Venue (EN)"], "ja": v["Venue (JA)"], "city": v["City / ward"], "station": v["Nearest station"],
        "area": area_of(v["City / ward"]), "kind": v["Kind of venue"], "postal": not_yet(v["Postal code"]),
        "addrJa": not_yet(v["Address (JA)"]), "addrEn": not_yet(v["Address (EN)"]).replace(" (our romanisation)", ""),
        "maps": v["Google Maps link"], "site": v["Official site"] or link.get("Official site", ""),
        "schedule": link.get("Schedule page", ""), "ticketing": link.get("Ticketing page", ""),
    }
venues = {}
venue_by_ja = {}
def venue_for(l):
    vid = l.get("Venue ID", "")
    if vid in venue_tab:
        venues[vid] = venue_tab[vid]
        return vid
    en = l["Venue (EN)"]
    base = re.split(r",| \(", en)[0].strip() or en
    ja_base = re.split(r"[（(〈]", l["Venue (JA)"])[0].strip()
    first = re.split(r"[ 　]", ja_base)[0]
    if len(first) >= 5:
        ja_base = first
    s = venue_by_ja.setdefault(ja_base, slug(base) or slug(en) or "venue")
    if s not in venues:
        link = next((v for v in venues_raw if ja_base and ja_base in v["Venue or presenter (JA)"] and v["Official site"]), {})
        venues[s] = {
            "slug": s, "en": base, "ja": ja_base or l["Venue (JA)"], "city": l["City / ward"],
            "station": l["Nearest station"], "area": area_of(l["City / ward"]),
            "site": link.get("Official site", ""), "schedule": link.get("Schedule page", ""),
            "ticketing": link.get("Ticketing page", ""),
            "kind": "", "postal": "", "addrJa": "", "addrEn": "", "maps": "",
        }
    return s

# ---------- join tables: which pieces are on each listing, and who performs ----------
person_ids = {p["id"] for p in performers}
prog_by_listing = collections.defaultdict(list)
cast_by_listing = collections.defaultdict(list)
for c in tab("Listing Cast"):
    cast_by_listing[c["Listing ID"]].append({
        "id": c["Performer ID"] if c["Performer ID"] in person_ids else "", "name": c["Name as listed"], "role": c["Role as listed (JA)"],
        "roleEn": c["Role type (EN)"], "school": c["School as listed"], "shows": c["Which shows (if not all)"], "item": c["Programme item ID"]})
for p in tab("Listing Programme"):
    text = " ".join(x for x in (p["Kind (JA)"], p["Title as listed"], p["Variant or scenes (小書・段)"]) if x) or p["Note"] or p["Kind (EN)"]
    prog_by_listing[p["Listing ID"]].append({
        "text": text, "play": play_to_rep.get(p["Repertoire ID"], ""), "part": p["Part or session"], "kind": p["Kind (EN)"],
        "full": p["Full play or excerpt"], "note": p["Note"] if p["Title as listed"] else "",
        "cast": [{k: c[k] for k in ("id", "name", "role", "shows")} for c in cast_by_listing[p["Listing ID"]] if c["item"] == p["Item ID"]]})

# ---------- listings ----------
# Open-ended series write a date followed by a note in brackets, e.g. "2026-12-01 (open-ended series)".
# The date is kept as the date; the note is kept separately so the row is not dropped.
def lead_date(text):
    m = re.match(r"\d{4}-\d{2}-\d{2}", text or "")
    return m.group(0) if m else (text or "")
def date_note(text):
    m = re.match(r"\d{4}-\d{2}-\d{2}\s*\(?(.*?)\)?$", text or "", re.S)
    return m.group(1).strip() if m else ""
# Which days of a run have a performance (listings columns BC and BD; the Field Guide explains them).
# "all" = every day from Run start to Run end except the "off" dates; a list = exactly those dates;
# "none" = no fixed days; "" = not on record, and the site then says the days are not confirmed. Never filled by guessing.
def iso_list(text):
    return sorted(set(re.findall(r"\d{4}-\d{2}-\d{2}", text or "")))
def perf_days(text):
    t = (text or "").strip().lower()
    return "all" if t.startswith("every day") else "none" if t.startswith("no fixed") else (iso_list(text) or "")
# Practical details that have a Japanese twin column in the Sheet: site field name -> English column header.
JA_DETAIL = {"city": "City / ward", "station": "Nearest station", "times": "Performance times", "runtime": "Running time",
             "prices": "Ticket prices by seat class", "student": "Student / under-25 prices",
             "presale": "Presale and lottery windows", "general": "General sale date", "where": "Where to book",
             "lang": "Language access", "group": "Group booking"}
listings = []
for l in listings_raw:
    notes = l.get("Source conflicts / open questions", "")
    presale = l["Presale and lottery windows"]
    sales = sales_for(presale, l["General sale date"])  # see saledates.py
    prices = yen(l["Ticket prices by seat class"])
    student_text = l["Student / under-25 prices"]
    has_student = bool(student_text) and not re.match(r"(none|no (separate |other )?student|not )", student_text.lower())
    student = yen(student_text) if has_student else []
    lang = l["Language access"]
    low = lang.lower()
    english = "english" in low and not re.search(
        r"no english|english not stated|english: not|english is not|nothing stated|in english only|normally provides|does not state", low)
    group = l["Group booking"]
    group_ok = bool(re.match(r"yes|group rate|\d+ or more", group.lower()))
    tag_text = " ".join([l["Title (JA)"], l["Title (EN)"], l["Venue (EN)"], l["Venue (JA)"]]).lower()
    outdoor = any(w in tag_text for w in ["薪能", "takigi", "outdoor", "temple", "shrine", "夜桜", "museum"])
    prog = []
    for line in l.get("Programme (Play IDs and titles, one per line)", "").split("\n"):
        line = line.strip()
        if not line:
            continue
        m = re.search(r"(?:PLAY|REP)-[A-Z]+-\d+", line)
        text = re.sub(r"(?:PLAY|REP)-[A-Z]+-\d+\s*", "", line).strip() or line
        play = play_to_rep.get(m.group(0), "") if m else ""
        if not play and not m:
            # no ID on the line: link it only when the text is exactly one catalogue title of this listing's art form
            hits = [pid for pid in title_index.get(text, []) if play_form[pid] in form_keys(l["Art form"])]
            play = hits[0] if len(hits) == 1 else ""
        prog.append({"text": text, "play": play})
    comp = re.sub(r"\s+", "", l["Company / artists (JA)"])
    linked = l["ID"] in prog_by_listing or l["ID"] in cast_by_listing
    if l["ID"] in prog_by_listing:
        prog = prog_by_listing[l["ID"]]
    cast = cast_by_listing.get(l["ID"], [])
    vflag = l.get("Verified on an official page?", "")
    col_min = l.get("Lowest full price (¥)", "")
    img = (l.get("Flyer/poster image URL", "").split() or [""])[0]  # a cell can hold "front URL, new line, Flyer back: URL"; the link uses the front
    rec = {
        "id": l["ID"], "formText": l["Art form"], "forms": listing_forms(l["Art form"], lang),
        "ja": l["Title (JA)"], "en": l["Title (EN)"], "enOfficial": l["EN title official?"].lower().startswith("yes"),
        "compJa": l["Company / artists (JA)"], "compEn": l["Company / artists (EN)"],
        "venue": venue_for(l), "venueJa": l["Venue (JA)"], "venueEn": l["Venue (EN)"],
        "city": l["City / ward"], "station": l["Nearest station"],
        "start": lead_date(l["Run start"]), "end": lead_date(l["Run end"]) or lead_date(l["Run start"]),
        "runNote": " ".join(x for x in (date_note(l["Run start"]), date_note(l["Run end"])) if x), "times": l["Performance times"],
        "days": perf_days(l.get("Performance days", "")), "off": iso_list(l.get("No performance on", "")),
        # Yes = Run end is only the last date on sale or seen, not a closing date (open-ended long runs, continuing series).
        "open": l.get("No closing date announced?", "").strip().lower().startswith("yes"),
        "runtime": l["Running time"], "prices": l["Ticket prices by seat class"], "student": student_text,
        "presale": presale, "general": l["General sale date"], "where": l["Where to book"],
        "bookUrl": l["Official booking link"] if l["Official booking link"].startswith("http") else "",
        # Japanese wording of the practical details, from the "... (JA)" columns at the end of each listings tab.
        # An empty cell is left empty here; the site then shows the English text instead.
        **{key + "Ja": l.get(col + " (JA)", "") for key, col in JA_DETAIL.items()},
        "lang": lang, "group": group, "family": "family" in l["Audience flags"].lower(),
        "status": "Running" if l["Status"].startswith("Running") else l["Status"], "source": l["Source link"] if l["Source link"].startswith("http") else "",
        "checked": l["Last checked"], "noteEn": l["Note (EN)"], "noteJa": l["Note (JA)"],
        "prog": prog, "img": img if img.startswith("http") else "", "credit": l.get("Image credit", ""),
        "verified": vflag == "Yes" if vflag else "SECONDARY" not in notes.upper(),
        "partly": vflag == "Partly", "checkedAgainst": l.get("What it was checked against", ""),
        "minPrice": int(col_min) if col_min.isdigit() else (min(prices) if prices else None),
        "maxPrice": int(l.get("Highest full price (¥)", "")) if l.get("Highest full price (¥)", "").isdigit() else None,
        "cast": [{k: c[k] for k in ("id", "name", "role", "roleEn", "school", "shows")} for c in cast if not c["item"]],
        "studentMin": min(student) if student else None, "hasStudent": has_student,
        "english": english, "groupOk": group_ok, "outdoor": outdoor, "sales": sales,
        # whole-name match only: 野村萬 must not match inside 野村萬斎
        # from the Listing Cast tab when the listing has rows there; the old name search is the fallback
        "people": list(dict.fromkeys(c["id"] for c in cast if c["id"])) if linked else
                  [pid for name, pid in name_index
                   if re.search(r"(?<![\u4e00-\u9fff々])" + re.escape(name) + r"(?![\u4e00-\u9fff々])", comp)],
    }
    assert not PRIVATE & set(rec), "private column leaked"
    if ISO.match(rec["start"]):
        listings.append(rec)
# The Venues tab holds the area and station in English only, so a venue borrows the Japanese wording
# from one of its listings whose English text is the same.
ja_place = {(col, l[col]): l.get(col + " (JA)", "") for l in listings_raw for col in ("City / ward", "Nearest station") if l.get(col + " (JA)")}
for v in venues.values():
    v["cityJa"] = ja_place.get(("City / ward", v["city"]), "")
    v["stationJa"] = ja_place.get(("Nearest station", v["station"]), "")
listings.sort(key=lambda r: (r["start"], r["id"]))

forms = [{"key": form_keys(f["Art form (EN)"])[0], "en": f["Art form (EN)"], "ja": f["Art form (JA)"],
          "synEn": f["Synopsis (EN)"], "synJa": f["Synopsis (JA)"],
          # advice on enjoying the form without understanding Japanese, with the pages it was drawn from
          "easyEn": f.get("Enjoying it without Japanese (EN)", ""), "easyJa": f.get("Enjoying it without Japanese (JA)", ""),
          "easySrc": re.findall(r"https?://\S+", f.get("Sources for that advice", "")), "easyRead": f.get("Advice sources read on", ""),
          # etiquette and dress code for the form, with the pages it was drawn from
          "etqEn": f.get("Etiquette and dress code (EN)", ""), "etqJa": f.get("Etiquette and dress code (JA)", ""),
          "etqSrc": re.findall(r"https?://\S+", f.get("Sources for etiquette", "")), "etqRead": f.get("Etiquette sources read on", "")}
         for f in forms_raw]

glossary = [{"form": form, "id": g["Glossary ID"], "term": g["Term (romaji)"], "ja": g["Term (JA)"], "kana": g["Reading (kana)"],
             "catEn": g["Category (EN)"], "catJa": g["Category (JA)"], "defEn": g["Definition (EN)"], "defJa": g["Definition (JA)"],
             "words": [w.strip() for w in re.split(r"[|;]", g["Link words (text the app turns into a link, separated by |)"]) if w.strip() and (form == "noh" or len(w.strip()) > 2 or not w.strip().isascii())],
             "source": g["Source"], "checked": g["Last checked"]}
            for form, name in (("noh", "Glossary"), ("bunraku", "Bunraku Glossary"), ("kabuki", "Kabuki Glossary")) for g in tab(name)]

# Introduction chapters (Learn tab). Related pages are written as "address=EN label=JA label".
# Media (videos and pictures to link to) is one item per line: kind | address | EN label | JA label | credit.
MEDIA_COL = "Media (one per line: kind | address | EN label | JA label | credit)"
def media_items(cell, chapter):
    out = []
    for line in (cell or "").splitlines():
        if not line.strip():
            continue
        parts = [x.strip() for x in line.split(" | ")]
        assert len(parts) == 5 and parts[0] in ("video", "photo") and parts[1].startswith("https://"), f"Learn chapter {chapter}: media line not understood: {line}"
        out.append(dict(zip(("kind", "url", "en", "ja", "credit"), parts)))
    return out

play_ids = {p["id"] for p in plays}
learn = []
for c in records(tabs.get("Learn", [[]])):
    pages = [x.split("=") for x in c["Related pages (app address=EN label=JA label, separated by |)"].split("|") if x.count("=") == 2]
    rel = [x for x in c["Related plays (Repertoire IDs separated by |)"].split("|") if x]
    missing = [x for x in rel if x not in play_ids]
    assert not missing, f"Learn chapter {c['Chapter ID']} points to unknown plays {missing}"
    learn.append({"form": c.get("Module (art form)", "") or "noh", "id": c["Chapter ID"], "n": int(c["Order"]), "en": c["Title (EN)"], "ja": c["Title (JA)"],
                  "sumEn": c["Summary (EN)"], "sumJa": c["Summary (JA)"],
                  "bodyEn": c["Body (EN, blank line between paragraphs)"], "bodyJa": c["Body (JA)"],
                  "plays": rel, "pages": [{"to": a, "en": b, "ja": j} for a, b, j in pages],
                  "sources": c["Sources"], "checked": c["Last checked"], "media": media_items(c.get(MEDIA_COL, ""), c["Chapter ID"])})
learn.sort(key=lambda c: (c["form"] != "noh", c["form"], c["n"]))

# ---------- related plays (Play Links tab) ----------
# One row per link: "this play" -> relation -> "that play". The site shows a link on both plays' pages, so it is
# stored once. A row is left out, with a warning, if either ID is not in the catalogue or the relation is unknown.
RELATIONS = {"adapted-from", "draws-on", "scene-of", "version-of", "same-work", "same-legend"}
links = []
for r in tab("Play Links"):
    f, t, rel = r["From play (Repertoire ID)"], r["To play (Repertoire ID)"], r["Relation"]
    if f not in play_ids or t not in play_ids or f == t or rel not in RELATIONS:
        print("WARNING: play link left out:", r["Link ID"], f, rel, t)
        continue
    links.append({"from": f, "to": t, "rel": rel, "en": r["Note (EN)"], "ja": r["Note (JA)"], "src": r["Source"]})

# ---------- authors and source works (Authors and Source Works tabs) ----------
# A page each for the main playwrights and for the older books the plays draw on. "Link words" are the spellings that
# stand for the person or work; the site uses them to connect plays and to link the name inside texts.
def split_words(v):
    return [w.strip() for w in v.split("|") if w.strip()]
authors = [{"id": r["Author ID"], "ja": r["Name (JA)"], "kana": r["Reading (kana)"], "en": r["Name (EN)"], "dates": r["Dates"],
            "forms": r["Art forms"], "words": split_words(r["Link words (text the site turns into a link, separated by |)"]),
            "bioEn": r["Biography (EN)"], "bioJa": r["Biography (JA)"], "learn": r["Learn more link"], "src": r["Source"]}
           for r in tab("Authors") if r["Author ID"] and r["Biography (EN)"] and r["Biography (JA)"]]
works = [{"id": r["Work ID"], "ja": r["Title (JA)"], "kana": r["Reading (kana)"], "en": r["Title (EN)"],
          "byEn": r["Author and date (EN)"], "byJa": r["Author and date (JA)"],
          "words": split_words(r["Link words (text the site turns into a link, separated by |)"]),
          "sumEn": r["Summary (EN)"], "sumJa": r["Summary (JA)"], "learn": r["Learn more link"], "src": r["Source"]}
         for r in tab("Source Works") if r["Work ID"] and r["Summary (EN)"] and r["Summary (JA)"]]

# ---------- outdoor Noh across Japan (Annual Outdoor Noh tab) ----------
# Recurring takigi, shrine, temple, castle and garden Noh anywhere in Japan, most of them not yet dated for the coming
# year. The site shows the 2027 date where the tab has one and otherwise the date last held; nothing is worked out here.
annual = [{"id": r["ID"], "ja": r["Event (JA)"], "en": r["Event (EN)"], "kind": r["Kind"], "venue": r["Venue (JA)"],
           "place": r["Place (EN)"], "region": r["Region"], "last": r["Last held"],
           "rule": r["Usual timing (as a source states it)"], "date27": r["2027 date"], "status": r["2027 status"],
           "listing": r["Listing ID"], "url": r["Where to look for the date"], "note": r["Note"]}
          for r in tab("Annual Outdoor Noh") if r["ID"] and r["Event (JA)"] and r["Event (EN)"]]

# ---------- famous stages (Famous Stages tab) ----------
# Profiles of historic stages and theatres anywhere in Japan, not only where we list performances. A row is shown only
# when both profile texts are written. "Venue ID" ties a stage to one of our venues; an unknown ID is dropped with a warning.
stages = []
for r in tab("Famous Stages"):
    if not (r["Stage ID"] and r["Profile (EN)"] and r["Profile (JA)"]):
        continue
    vid = r.get("Venue ID (if the stage is in the Venues tab)", "")
    if vid and vid not in venues:
        print("WARNING: famous stage", r["Stage ID"], "names a venue with no listings or no row:", vid)
        vid = ""
    stages.append({"id": r["Stage ID"], "ja": r["Name (JA)"], "kana": r["Reading (kana)"], "en": r["Name (EN)"], "kind": r["Kind of stage"],
                   "forms": split_words(r["Art forms"]), "placeEn": r["Place (EN)"], "placeJa": r["Place (JA)"], "venue": vid,
                   "built": r["Built"], "desigEn": r["Designation (EN)"], "desigJa": r["Designation (JA)"],
                   "profEn": r["Profile (EN)"], "profJa": r["Profile (JA)"],
                   "seeEn": r["Seeing a performance there (EN)"], "seeJa": r["Seeing a performance there (JA)"],
                   "site": r["Official or organiser page"], "src": r["Sources (pages read)"], "read": r["Sources read on"]})

# Weekly picks for the site's "This week" page (Weekly Picks tab): hand-chosen listings with a line on why.
# A pick is left out, with a warning, if its week is not a date, its listing ID is unknown, or the listing is not verified.
by_id = {l["id"]: l for l in listings}
picks = []
for p in tab("Weekly Picks"):
    week, lid = p["Week starting (Monday, yyyy-mm-dd)"], p["Listing ID"]
    if not ISO.match(week) or lid not in by_id or not by_id[lid]["verified"] or not p["Why (EN)"] or not p["Why (JA)"]:
        print("WARNING: weekly pick left out:", week, lid)
        continue
    picks.append({"week": week, "id": lid, "en": p["Why (EN)"], "ja": p["Why (JA)"]})

# English readings for Japanese text (English Lookup tab): one row per Japanese word, name or phrase, with the
# romanised or translated form the English view shows in front of it. One place for each reading, so a term such
# as シテ is translated once and reused on every page. Rows with an empty reading are skipped.
en_map = {}
for r in tab("English Lookup"):
    ja, en = r["Japanese"], r.get("English or reading", "")
    if en and ja in en_map and en_map[ja] != en:
        print("WARNING: English Lookup has two readings for", ja)
    if en:
        en_map.setdefault(ja, en)
print("English Lookup entries", len(en_map))

# ---------- visitor guides: one per venue, for people who do not read Japanese ----------
# A guide is labelled "not yet checked by a person" on the site until the "Checked by" cell names who vetted it.
for g in tab("Visitor Guides"):
    v = venues.get(g.get("Venue ID", ""))
    if not v or not g.get("Guide (EN)"):
        continue
    by = next((g[k] for k in g if k.startswith("Checked by")), "")
    v["guide"] = {"id": g["Guide ID"], "en": g["Guide (EN)"], "ja": g.get("Guide (JA)", ""),
                  "sources": re.findall(r"https?://\S+", g.get("Sources (official pages)", "")),
                  "read": g.get("Sources read on", ""), "by": by, "on": g.get("Checked on", "")}

# Freshness limits for the site, in days since "Last checked". Past "label" an upcoming listing shows "Please confirm";
# past "hide" it is left out of the lists until it is rechecked. Ended listings are never affected. Change them here only.
STALE_DAYS = {"label": 45, "hide": 60}
data = {"stale": STALE_DAYS, "enMap": en_map, "learn": learn, "picks": picks, "links": links, "authors": authors, "works": works, "stages": stages, "annual": annual, "glossary": glossary, "built": max(l["checked"] for l in listings if ISO.match(l["checked"])),
        "listings": listings, "plays": plays, "performers": performers,
        "venues": sorted(venues.values(), key=lambda v: v["en"]), "forms": forms}
blob = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
for word in ("Minerva notes", "Personal notes"):
    assert word not in blob
from split import write_split  # data.json for the first pages, data-more.json for the rest
write_split(data, OUT)

# ---------- report ----------
c = collections.Counter
print("play links", len(links))
print("authors", len(authors), "source works", len(works), "famous stages", len(stages), "annual outdoor noh", len(annual))
print("weekly picks", len(picks), "latest week", max((p["week"] for p in picks), default="none"))
print("listings", len(listings), "verified", sum(l["verified"] for l in listings), "bytes", len(blob.encode()))
print("prog linked", sum(1 for l in listings for p in l["prog"] if p["play"]), "unlinked", sum(1 for l in listings for p in l["prog"] if not p["play"]))
print("people links", sum(len(l["people"]) for l in listings), "listings with people", sum(bool(l["people"]) for l in listings))
print("venues", len(venues), "with address", sum(bool(v["addrJa"] or v["addrEn"]) for v in venues.values()))
print("cast rows with a role", sum(bool(c["role"]) for l in listings for c in l["cast"] + [x for p in l["prog"] for x in p.get("cast", [])]))
print("venue sites", sum(bool(v["site"]) for v in venues.values()))
print("plays", len(plays), "syn", sum(bool(p["synEn"]) for p in plays), "en", sum(bool(p["en"]) for p in plays))
print("plays by form", c(p["form"] for p in plays), "performers", c(p["form"] for p in performers), "photos", sum(bool(p["photo"]) for p in performers))
print("listings by form", c(f for l in listings for f in l["forms"]), "glossary", c(g["form"] for g in glossary), "learn", c(x["form"] for x in learn))
print("schools sample", plays[0]["schools"], "forms", [f["key"] for f in forms])
