"""Build the link tables (Venues, Listing Programme, Listing Cast) and the new Listings columns
from the sheet dump raw/fresh.json. Writes out/*.json as row arrays ready for the Sheets connector."""
import json, re, collections, sys, urllib.parse

t = json.load(open("raw/fresh.json", encoding="utf-8"))
LTABS = ["Listings", "Kabuki Listings", "Bunraku Listings", "Other Forms Listings"]
def recs(name):
    h = t[name][0]
    return [dict(zip(h, r + [""] * (len(h) - len(r)))) for r in t[name][1:] if r and r[0].strip()]
L = {n: recs(n) for n in LTABS}
PROG = "Programme (Play IDs and titles, one per line)"
NOTES = "Source conflicts / open questions"

# ------------------------------------------------------------------ venues
MULTI = ["武蔵野大学 武蔵野キャンパス", "小金井 宮地楽器ホール", "MOA美術館", "Dance Base Yokohama", "LINE CUBE SHIBUYA",
         "スタジオ サン・アンド・ムーン", "Our Space", "浅草ビューホテル アネックス六区"]
SAME = {"喜多六平太記念能楽堂": "十四世喜多六平太記念能楽堂", "浄土宗大本山": "増上寺", "大駱駝艦スタジオ「壺中天」": "大駱駝艦スタジオ 壺中天",
        "高崎芸術劇場": "高崎芸術劇場", "コピスみよし": "コピスみよし（三芳町文化会館）", "鴻巣市文化センター": "鴻巣市文化センター（クレアこうのす）",
        "きゅりあん": "きゅりあん（品川区立総合区民会館）", "水性": "水性", "Our Space": "Our Space", "LINE CUBE SHIBUYA": "LINE CUBE SHIBUYA（渋谷公会堂）"}
def venue_key(ja):
    for m in MULTI:
        if ja.startswith(m):
            return SAME.get(m, m)
    if ja.startswith("浄土宗大本山"):
        return "増上寺"
    base = re.split(r"[（(〈]", ja)[0].strip()
    first = re.split(r"[ 　]", base)[0]
    return SAME.get(first, first)
def vtype(ja):
    if "能楽堂" in ja or "能舞台" in ja or "能楽研修所" in ja or "能楽学院" in ja or "修能館" in ja: return "Noh theatre or Noh stage"
    if "美術館" in ja: return "Museum"
    if "神社" in ja: return "Shrine"
    if "寺" in ja and "寺" != ja: return "Temple"
    if "大学" in ja: return "University hall"
    if "ホテル" in ja: return "Hotel venue"
    return "Theatre or hall"
ven = collections.OrderedDict()
for n in LTABS:
    for l in L[n]:
        k = venue_key(l["Venue (JA)"])
        v = ven.setdefault(k, {"ja": k, "en": set(), "city": collections.Counter(), "st": collections.Counter(), "as": set(), "n": 0, "forms": set()})
        v["n"] += 1; v["as"].add(l["Venue (JA)"]); v["en"].add(l["Venue (EN)"])
        v["city"][l["City / ward"]] += 1; v["st"][l["Nearest station"]] += 1; v["forms"].add(l["Art form"].split(" (")[0])
        l["_vkey"] = k
order = sorted(ven.values(), key=lambda v: (-v["n"], v["ja"]))
vs = {r["Venue or presenter (JA)"]: r for r in recs("Venues and Sources")}
def en_base(names):
    names = sorted(names, key=len)
    return re.split(r",| \(", names[0])[0].strip()
for i, v in enumerate(order, 1):
    v["id"] = f"VEN-{i:04d}"
VEN_HEAD = ["Venue ID", "Venue (JA)", "Venue (EN)", "Also written as (in listings)", "Kind of venue", "City / ward", "Nearest station",
            "Postal code", "Address (JA)", "Address (EN)", "Google Maps link", "Official site", "Access page (address source)",
            "Address last checked", "Listings (count, formula)", "Notes"]
ven_rows = [VEN_HEAD]
for v in order:
    site = next((r["Official site"] for k, r in vs.items() if v["ja"][:5] in k and r["Official site"]), "")
    q = urllib.parse.quote(v["ja"] + " " + v["city"].most_common(1)[0][0].split(" (")[0])
    alts = sorted(a for a in v["as"] if a != v["ja"])
    ven_rows.append([v["id"], v["ja"], en_base(v["en"]), " | ".join(alts), vtype(v["ja"]), v["city"].most_common(1)[0][0],
                     v["st"].most_common(1)[0][0], "not yet looked up", "not yet looked up", "not yet looked up",
                     f"https://www.google.com/maps/search/?api=1&query={q}", site, "", "", "", ""])
vid = {v["ja"]: v["id"] for v in order}

# ------------------------------------------------------------------ catalogues
rep = recs("Repertoire"); kab = recs("Kabuki Repertoire"); bun = recs("Bunraku Repertoire")
by_id = {}; play_to_rep = {}; titles = collections.defaultdict(list)   # titles[(form, title)] -> [(id, how)]
def cjk_tokens(s):
    return re.findall(r"[\u3040-\u30ff\u4e00-\u9fff々ヶ]+", s)
for r in rep:
    form = "kyogen" if r["Repertoire ID"].startswith("REP-KYO") else "noh"
    by_id[r["Repertoire ID"]] = (form, r["Title (JA)"])
    if r["Plays tab ID"]:
        play_to_rep[r["Plays tab ID"]] = r["Repertoire ID"]
    titles[(form, r["Title (JA)"])].append((r["Repertoire ID"], "Exact title"))
    for a in cjk_tokens(r["Alternate titles and school variants"]):
        if len(a) >= 2 and a != r["Title (JA)"]:
            titles[(form, a)].append((r["Repertoire ID"], "Alternate title in Repertoire"))
for r in kab:
    by_id[r["Repertoire ID"]] = ("kabuki", r["Title (JA, formal 本名題)"])
for r in bun:
    by_id[r["Repertoire ID"]] = ("bunraku", r["Title (JA)"])
plays_tab = {r["Play ID"]: r for r in recs("Plays")}
# Different ways of writing the same play that the Repertoire tab does not list as alternates.
# Only well-known spelling or school variants; anything doubtful is left unmatched.
SPELL = {"noh": {"当麻": "當麻", "禅師曽我": "禅師曾我", "海人": "海士", "玄象": "絃上", "舟弁慶": "船弁慶", "湯谷": "熊野", "八島": "屋島", "百萬": "百万",
                 "土蜘": "土蜘蛛", "経政": "経正", "善界": "是界", "賀茂": "加茂", "攝待": "摂待", "半蔔": "半蔀", "玉蔓": "玉鬘",
                 "鍾駗": "鍾馗", "千寿": "千手", "海女": "海士", "卒塔婆小町": "卒都婆小町"},
         "kyogen": {"茶壷": "茶壺", "末広": "末広がり", "末広かり": "末広がり", "しびり": "痿痢", "魚説経": "魚説法"}}

# ------------------------------------------------------------------ performers
per = []; raw_name = {}
for tab, form in (("Performers", "noh"), ("Kabuki Performers", "kabuki"), ("Bunraku Performers", "bunraku")):
    for r in recs(tab):
        name = r.get("Name (JA)") or r.get("Name (JA, with generation)")
        bare = re.sub(r"[（(].*?[）)]|\s+", "", name)
        per.append((bare, r["Performer ID"], form)); raw_name[r["Performer ID"]] = name
pidx = collections.defaultdict(list)
for bare, pid_, form in per:
    pidx[bare].append((pid_, form))
def find_person(name, forms):
    name = re.sub(r"\s+", "", name)
    gen = re.match(r"^([初二三四五六七八九十]+代目)", name)
    name = re.sub(r"^[初二三四五六七八九十]+代目", "", name)
    hits = [p for p, f in pidx.get(name, []) if f in forms] or [p for p, f in pidx.get(name, [])]
    if gen and len(hits) > 1:
        hits = [p for p in hits if gen.group(1) in raw_name[p]] or hits
    return (hits[0] if len(hits) == 1 else ""), (gen.group(1) if gen else "") + name

# ------------------------------------------------------------------ programme parsing
KINDS = [("新作狂言", "New Kyogen", "Full"), ("フランス語狂言", "Kyogen in French", "Full"), ("子ども復曲能", "Revived Noh (children)", "Full"),
         ("能狂言", "Noh-Kyogen crossover", "Full"), ("狂言小舞謡", "Kyogen dance songs", "Excerpt"), ("狂言一調", "Kyogen itchō (chant with one drum)", "Excerpt"),
         ("狂言", "Kyogen", "Full"), ("能", "Noh", "Full"),
         ("仕舞", "Shimai (dance excerpt)", "Excerpt"), ("舞囃子", "Maibayashi (dance with music)", "Excerpt"), ("素謡", "Su-utai (chant)", "Excerpt"),
         ("一調", "Itchō (chant with one drum)", "Excerpt"), ("一管", "Ikkan (flute solo)", "Excerpt"), ("独吟", "Dokugin (solo chant)", "Excerpt"),
         ("小舞", "Komai (Kyogen dance)", "Excerpt"), ("素囃子", "Subayashi (instrumental)", "Excerpt"), ("神歌", "Kamiuta (chant from Okina)", "Excerpt"),
         ("新作謡", "New chant", "Excerpt"), ("替謡", "Parody chant", "Excerpt"), ("附祝言", "Closing chant", "Excerpt"),
         ("解説", "Talk", "Talk"), ("お話", "Talk", "Talk"), ("おはなし", "Talk", "Talk"), ("トークコーナー", "Talk", "Talk"), ("トーク", "Talk", "Talk"), ("対談", "Talk", "Talk"),
         ("アフタートーク", "Talk", "Talk"), ("ご挨拶及び演目紹介", "Talk", "Talk"), ("ご挨拶", "Talk", "Talk"), ("お年玉〈年始ご挨拶〉", "Greeting", "Talk")]
EN_KINDS = [(r"^(?:plus )?(?:dance excerpts?|shimai(?: excerpts?)?)\b:?\s*", "仕舞", "Shimai (dance excerpt)", "Excerpt"),
            (r"^(?:plus )?(?:dances? with music|maibayashi|dance pieces)\b:?\s*", "舞囃子", "Maibayashi (dance with music)", "Excerpt"),
            (r"^chant:\s*", "素謡", "Su-utai (chant)", "Excerpt"), (r"^short pieces:\s*", "", "Short pieces (kind not stated)", "Excerpt")]
PAREN_KIND = [("dance excerpt", "仕舞", "Shimai (dance excerpt)", "Excerpt"), ("dance with music", "舞囃子", "Maibayashi (dance with music)", "Excerpt"),
              ("chant", "素謡", "Su-utai (chant)", "Excerpt"), ("half-length", "能", "Noh (half-length)", "Excerpt")]
IDRE = re.compile(r"(?:PLAY|REP)-[A-Z]+-\d+")
PART = re.compile(r"^(Part \d+|Session \d+|Day \d+|Matinee(?: \([^)]*\))?|Evening|Morning|Afternoon|\d{1,2} [A-Z][a-z]{2}):\s*(.*)$")
JPART = re.compile(r"^(第[一二三四1-4１-４]部|午前|午後|[AB])\s+(.*)$")
ACT = re.compile(r"^(序幕|二幕目|三幕目|四幕目|大喜利)")

def split_top(s, seps):
    """Split on separators that are outside brackets."""
    out, depth, cur, i = [], 0, "", 0
    while i < len(s):
        ch = s[i]
        if ch in "(（〈「": depth += 1
        if ch in ")）〉」": depth = max(0, depth - 1)
        hit = next((sp for sp in seps if depth == 0 and s.startswith(sp, i)), None)
        if hit:
            out.append(cur); cur = ""; i += len(hit); continue
        cur += ch; i += 1
    out.append(cur)
    return [x.strip() for x in out if x.strip()]

def parse_programme(l, tab):
    form_default = {"Kabuki Listings": "kabuki", "Bunraku Listings": "bunraku"}.get(tab)
    cell = l[PROG].strip()
    cell = re.sub(r"(\S+) and (\S+) \(dance excerpts\)", r"\1 (dance excerpt), \2 (dance excerpt)", cell)
    items = []
    if not cell or cell.lower() == "not announced":
        return items
    part = ""; last_id = ""
    lines = []
    for raw in cell.split("\n"):
        lines += split_top(raw, [" / "]) if tab == "Listings" else [raw.strip()]
    for line in lines:
        if not line:
            continue
        m = PART.match(line) or (JPART.match(line) if tab == "Listings" else None)
        if m:
            part, line = m.group(1), m.group(2).strip()
            if not line:
                continue
        if tab == "Other Forms Listings":
            items.append(dict(part=part, kja="", ken="Piece (as listed)", title=line, var="", rid="", how="Not a catalogued play", full="", note="", roles=""))
            continue
        segs = split_top(line, [";"]) if tab == "Listings" else [line]
        for seg in segs:
            kja = ken = full = ""
            mj = JPART.match(seg) if tab == "Listings" else None
            if mj:
                part, seg = mj.group(1), mj.group(2).strip()
            low = seg.lower()
            mp = re.search(r"\((dance excerpts|chants)\)\s*$", low)
            if mp and not IDRE.search(seg[:mp.start()].rsplit(",", 1)[0] if "," in seg else ""):
                pass
            if mp and "," not in seg:   # "A and B (dance excerpts)": the remark covers every title in the segment
                kja, ken, full = ("仕舞", "Shimai (dance excerpt)", "Excerpt") if "dance" in mp.group(1) else ("素謡", "Su-utai (chant)", "Excerpt")
                seg = seg[:mp.start()].strip(); low = seg.lower()
            for pat, a, b, c in EN_KINDS:
                mm = re.match(pat, low)
                if mm:
                    kja, ken, full = a, b, c; seg = seg[mm.end():].strip(); break
            else:
                for a, b, c in KINDS:
                    if seg == a or seg.startswith(a + " ") or seg.startswith(a + "　"):
                        kja, ken, full = a, b, c; seg = seg[len(a):].strip(); break
            if seg.lower().startswith("plus ") and not kja:
                seg = seg[5:]
            if not seg and kja:
                items.append(dict(part=part, kja=kja, ken=ken, title="", var="", rid="", how="Not a play" if full == "Talk" else "No title given", full=full, note="", roles=""))
                continue
            # one segment can list several titles (shimai lists, or "A, B (ID), C")
            has_ja = bool(re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", seg))
            if tab == "Listings" and not has_ja:
                low2 = seg.lower()
                if low2.startswith("kyogen"):
                    items.append(dict(part=part, kja="狂言", ken="Kyogen", title="", var="", rid="", how="No title given", full="Full", note=seg, roles=""))
                else:
                    talk = "talk" in low2
                    items.append(dict(part=part, kja=kja, ken="Talk" if talk else (ken or "Short pieces (titles not listed)"), title="", var="", rid="",
                                      how="Not a play" if talk else "No title given", full="Talk" if talk else "Excerpt", note=seg, roles=""))
                continue
            pieces = split_top(seg, ["、", ", ", " and "]) if tab == "Listings" else [seg]
            for pn, pc in enumerate(pieces):
                rid = ""; how = ""; note = ""; roles = ""; k1, k2, k3 = kja, ken, full
                if tab == "Listings" and (pn > 0 or not kja):
                    for a, b, c in KINDS:
                        if pc == a or pc.startswith(a + " "):
                            kja, ken, full = a, b, c; pc = pc[len(a):].strip(); break
                    else:
                        if full != "Excerpt" and pn > 0:
                            kja = ken = full = ""
                    k1, k2, k3 = kja, ken, full
                    if not pc:
                        items.append(dict(part=part, kja=k1, ken=k2, title="", var="", rid="", how="Not a play" if k3 == "Talk" else "No title given", full=k3, note="", roles=""))
                        continue
                ids = IDRE.findall(pc)
                text = IDRE.sub("", pc).strip()
                # trailing bracket: roles (Kabuki), scenes (Bunraku) or a remark
                paren = ""
                mm = re.search(r"\s*[(（]([^()（）]*(?:（[^（）]*）[^()（）]*)*)[)）]?\s*$", text)
                if mm and (text.endswith(")") or text.endswith("）") or tab == "Kabuki Listings"):
                    paren = mm.group(1).strip(); text = text[:mm.start()].strip()
                text = text.strip("() ")
                if tab == "Kabuki Listings":
                    roles = paren
                elif tab == "Bunraku Listings":
                    pass
                elif paren:
                    pl = paren.lower()
                    for key, a, b, c in PAREN_KIND:
                        if key in pl:
                            k1, k2, k3 = a, b, c
                    note = paren
                if ids:
                    rid = play_to_rep.get(ids[0], ids[0] if ids[0] in by_id else "")
                    how = "ID written in the listing" if rid else "Plays tab ID with no Repertoire row"
                    if not rid:
                        note = (note + "; " if note else "") + ids[0]
                    last_id = rid
                if tab == "Kabuki Listings" and not ids and ACT.match(text):
                    rid, how, k2 = last_id, "Act of the play on the line above", "Act of a full-length play"
                # title and variant
                title, var = text, ""
                if rid and by_id[rid][1] and text.startswith(by_id[rid][1]):
                    title, var = by_id[rid][1], text[len(by_id[rid][1]):].strip()
                elif tab == "Bunraku Listings" and paren:
                    var = paren
                elif tab == "Listings":
                    toks = text.split()
                    if len(toks) > 1 and re.search(r"[\u4e00-\u9fff]", toks[0]):
                        title, var = toks[0], " ".join(toks[1:])
                if tab == "Bunraku Listings" and paren and not var:
                    var = paren
                # match by title when the listing gives no ID
                if not rid and tab == "Listings" and re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", title) and k3 != "Talk":
                    forms = ["kyogen"] if "Kyogen" in k2 or "Komai" in k2 else ["noh"] if k1 in ("能", "仕舞", "舞囃子", "素謡", "一調", "独吟") else ["noh", "kyogen"]
                    if l["Art form"] == "Kyogen" and not k1:
                        forms = ["kyogen"]
                    cands = []
                    for f in forms:
                        tt = SPELL[f].get(title, title)
                        for rid_, how_ in titles.get((f, tt), []):
                            cands.append((rid_, how_ if tt == title else "Spelling variant of the Repertoire title"))
                    exact = [c for c in cands if c[1] == "Exact title"] or cands
                    uniq = sorted(set(c[0] for c in exact))
                    if len(uniq) == 1:
                        rid, how = uniq[0], [c[1] for c in exact if c[0] == uniq[0]][0]
                    elif len(uniq) > 1:
                        how = "Ambiguous: " + " or ".join(uniq)
                    else:
                        how = "No Repertoire row with this title"
                if not rid and not how:
                    how = "Not a catalogued play" if k3 in ("Talk",) else "No Repertoire row with this title"
                if not k1 and rid and tab == "Listings":
                    f = by_id[rid][0]
                    k1, k2, k3 = ("狂言", "Kyogen", "Full") if f == "kyogen" else ("能", "Noh", "Full")
                if tab == "Kabuki Listings" and not k2:
                    k2, k3 = ("Kabuki", "Full") if rid else ("Not stated", "")
                if tab == "Bunraku Listings" and not k2:
                    k2, k3 = "Bunraku", "Scenes" if var else "Full"
                items.append(dict(part=part, kja=k1, ken=k2 or "Not stated", title=title, var=var, rid=rid, how=how, full=k3, note=note, roles=roles))
    return items

PROG_HEAD = ["Item ID", "Listing ID", "Listings tab", "Part or session", "Order", "Kind (JA)", "Kind (EN)", "Title as listed",
             "Variant or scenes (小書・段)", "Repertoire ID", "How the play was matched", "Full play or excerpt", "Note"]
CAST_HEAD = ["Cast ID", "Listing ID", "Listings tab", "Programme item ID", "Performer ID", "Name as listed", "Role as listed (JA)",
             "Role type (EN)", "School as listed", "Which shows (if not all)", "Where this came from", "Note"]
prog_rows = [PROG_HEAD]; cast_rows = [CAST_HEAD]
unmatched_titles = collections.Counter(); unmatched_people = collections.Counter(); skipped_tokens = collections.Counter()
ROLE_LABELS = {"太夫": "Chanter (tayu)", "浄瑠璃": "Chanter (tayu)", "三味線": "Shamisen", "人形": "Puppeteer", "事前解説": "Pre-show talk"}
ORG = re.compile(r"^(原作|脚本|演出|主催)|(家|狂言|会|會|座|協会|劇場|能楽堂|財団|松竹|社中|技芸員|実行委員会|委員会|事業団|研究会|大学|市|区|町|館|ホール|未発表|主催|公演)$")
NOT_CAST = {"葛西聖司", "黒柳徹子", "三浦裕子", "金子直樹", "竹内晶子"}  # presenters and speakers named in the cell, not performers

def nogen(n):
    return re.sub(r"^[初二三四五六七八九十]+代目", "", re.sub(r"\s+", "", n))
def add_cast(l, tab, n, item, name, role, school, shows, src, note=""):
    forms = {"Kabuki Listings": ["kabuki"], "Bunraku Listings": ["bunraku"]}.get(tab, ["noh"])
    pid_, clean = find_person(name, forms)
    if not pid_:
        unmatched_people[clean] += 1
    cast_rows.append([f"{l['ID']}-C{n:02d}", l["ID"], tab, item, pid_, clean, role, ROLE_LABELS.get(role, ""), school, shows, src,
                      note or ("" if pid_ else "No row in the Performers tabs yet")])

for tab in LTABS:
    for l in L[tab]:
        items = parse_programme(l, tab)
        cn = 0; seen = set()
        for i, it in enumerate(items, 1):
            iid = f"{l['ID']}-P{i:02d}"
            prog_rows.append([iid, l["ID"], tab, it["part"], i, it["kja"], it["ken"], it["title"], it["var"], it["rid"], it["how"], it["full"], it["note"]])
            if it["how"].startswith(("No Repertoire", "Ambiguous", "Plays tab ID")) and it["title"]:
                unmatched_titles[(it["title"], it["how"])] += 1
            if it["roles"]:
                for chunk in split_top(it["roles"], ["、"]):
                    chunk = re.sub(r"\s*ほか.*$", "", chunk).strip()
                    if " " in chunk:
                        role, people = chunk.split(" ", 1)
                    else:
                        role, people = "", chunk
                    for p in re.split(r"[・／]", people):
                        p = p.strip()
                        if not p:
                            continue
                        nm, _, shows = p.partition(" ")
                        cn += 1; seen.add(nogen(nm))
                        add_cast(l, tab, cn, iid, nm, role, "", shows, "Programme cell (roles published by the organiser)")
        if tab == "Other Forms Listings":
            continue
        done = []
        comp = l["Company / artists (JA)"]
        comp = re.sub(r"\s*(ほか|他)\s*(?=／|$|　)", "", comp)
        for seg in comp.split("／"):
            seg = seg.strip()
            if not seg:
                continue
            groups = re.split(r"[　]", seg)
            for g in groups:
                g = g.strip(); role = ""; part_label = ""
                pending = []
                for tok in split_top(g, ["、"]):
                    school = ""
                    m = re.match(r"^([^：、（）]{1,12})：(.*)$", tok)
                    if m:
                        label, tok = m.group(1), m.group(2)
                        role = label if label in ROLE_LABELS else ""
                        part_label = "" if role else label
                    mm = re.search(r"[（(]([^（）()]*)[）)]\s*$", tok)
                    if mm:
                        school = mm.group(1); tok = tok[:mm.start()].strip()
                    tok = re.sub(r"\s*(ほか|他)$", "", tok).strip()
                    pid_, clean = find_person(tok, {"Kabuki Listings": ["kabuki"], "Bunraku Listings": ["bunraku"]}.get(tab, ["noh"]))
                    looks_person = bool(re.fullmatch(r"[\u4e00-\u9fff々ヶ\u3040-\u30ff]{3,7}", clean)) and not ORG.search(clean)
                    if clean in NOT_CAST or (not pid_ and (not looks_person or ("、" not in g and not role and not school))):
                        skipped_tokens[tok] += 1
                        continue
                    pending.append([tok, school, role, part_label])
                    if school and "流" in school:   # a school in brackets applies to the names listed before it
                        for p in pending:
                            p[1] = p[1] or school
                    if school:
                        done += pending; pending = []
                done += pending
        for p in done:
            if tab == "Kabuki Listings" and nogen(p[0]) in seen:
                continue
            cn += 1
            add_cast(l, tab, cn, "", p[0], p[2], p[1], p[3], "Company / artists cell" + ("" if p[2] else " (no role given)"))

# ------------------------------------------------------------------ new Listings columns
MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
def presale(text):
    m = re.search(r"(\d{1,2})(?:\s*(?:to|-|–)\s*(\d{1,2}))?\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})", text)
    if not m or m.group(3).lower() not in MONTHS:
        return "", ""
    mon = MONTHS[m.group(3).lower()]
    return f"{m.group(4)}-{mon:02d}-{int(m.group(1)):02d}", (f"{m.group(4)}-{mon:02d}-{int(m.group(2)):02d}" if m.group(2) else "")
def yen(text):
    # skip surcharges and discounts such as "adds ¥1,000", "¥1,000 extra", "¥500 more", "¥1,000 off"
    text = re.sub(r"(adds|add|plus)\s+¥\s?[\d,]+|¥\s?[\d,]+\s+(extra|more|off)", "", text)
    return [int(x.replace(",", "")) for x in re.findall(r"¥\s?([\d,]+)", text)]
NEW_HEAD = ["Venue ID", "Verified on an official page?", "What it was checked against", "Presale start (date)", "Presale end (date)",
            "Lowest full price (¥)", "Highest full price (¥)", "Lowest student or youth price (¥)"]
PARTLY = {"NOH-2027-01-21": "The temple's own page confirms the date; the other details come from the fan-run schedule site",
          "NOH-2027-02-18": "The organiser's site shows the series but not this date; details come from the fan-run schedule site"}
SECOND = ("nohgaku.fan.coocan.jp", "hinoki-shoten", "sankyoku")
new_cols = {}; stats = collections.Counter(); mism = []
for tab in LTABS:
    rows = [NEW_HEAD]
    for l in L[tab]:
        notes = l[NOTES]; src = l["Source link"]
        sec_note = "SECONDARY" in notes.upper()
        sec_link = any(s in src for s in SECOND)
        if sec_note != sec_link:
            mism.append((l["ID"], src[:60], notes[:90]))
        verified = "No" if (sec_note or sec_link or not src.startswith("http")) else "Yes"
        if l["ID"] in PARTLY:
            verified = "Partly"
        basis = PARTLY[l["ID"]] if l["ID"] in PARTLY else ("Secondary listing site only (fan-run schedule site or publisher's list)" if verified == "No" and src.startswith("http")
                 else "No source link" if verified == "No" else "Organiser, venue or official ticketing page (the Source link)")
        ps, pe = presale(l["Presale and lottery windows"])
        full = [] if l["Ticket prices by seat class"].lower().startswith("not found") else yen(l["Ticket prices by seat class"])
        st = l["Student / under-25 prices"]
        stu = [] if re.search(r"\boff\b|discount|half price", st.lower()) else yen(st)
        rows.append([vid[l["_vkey"]], verified, basis, ps, pe, min(full) if full else "", max(full) if full else "", min(stu) if stu else ""])
        stats[(tab, verified)] += 1
    new_cols[tab] = rows

import os
os.makedirs("out", exist_ok=True)
json.dump({"venues": ven_rows, "programme": prog_rows, "cast": cast_rows, "new_cols": new_cols}, open("out/links.json", "w", encoding="utf-8"), ensure_ascii=False)
print("venues", len(ven_rows) - 1, "programme items", len(prog_rows) - 1, "cast rows", len(cast_rows) - 1)
c = collections.Counter(r[10].split(":")[0] for r in prog_rows[1:]); print(c)
print("cast linked", sum(1 for r in cast_rows[1:] if r[4]), "unlinked", sum(1 for r in cast_rows[1:] if not r[4]), "with role", sum(1 for r in cast_rows[1:] if r[6]))
print(stats)
if "-v" in sys.argv:
    print("\nUNMATCHED TITLES", len(unmatched_titles)); print(dict(unmatched_titles))
    print("\nUNMATCHED PEOPLE", len(unmatched_people)); print(dict(unmatched_people))
    print("\nSKIPPED", dict(skipped_tokens))
    print("\nMISMATCH", mism)
    for v in ven_rows[1:]: print(v[0], v[1], "|", v[2], "|", v[3], "|", v[4], "|", v[5], "|", v[6], "|", v[11])
