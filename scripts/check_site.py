"""Checks that must pass before anything is published to the public site.

Usage:  python3 scripts/check_site.py [--base <git ref>] [--dump <raw dump.json>] [--no-pages]

Run it from the repository folder, after the site and data files are built and BEFORE committing.
It exits with an error (and prints FAIL lines) when something is wrong; nothing should be published then.

What it checks, in four groups:
  1. Files and data   the site's files exist, the code and data files can be read, every listing has an ID,
                      a title, a date, a known art form and a known venue.
  2. Privacy          no private column, raw Sheet dump or uncleared picture is in the repository, and the
                      public site still hides unverified listings by default. With --dump (the publish run has
                      the raw dump), it also looks for the actual text of the private cells in the public files.
  3. Sudden drops     counts of listings, plays, performers and so on are compared with the last published
                      version (--base, default HEAD = the last commit). A count that falls by more than 10%
                      (and by 3 or more), or falls to zero, stops the publish.
                      An intended drop, such as an archived art form, gets through when it is written down in
                      scripts/expected_drops.json with a reason and an end date. See that file's README section.
  4. Pages            the site is opened in a real browser and every kind of page is drawn (scripts/check_pages.js).
"""
import argparse, csv, datetime, io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from export_csv import PUBLIC_TABS, is_private  # the one list of public tabs and the one privacy rule

DROP_SHARE = 0.10   # a fall of more than this share of the old count ...
DROP_MIN = 3        # ... and of at least this many items counts as a sudden drop
PRIVATE_WORDS = ("private", "minerva notes", "personal notes")
LISTING_FILES = ("listings", "kabuki_listings", "bunraku_listings", "other_forms_listings")
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".svg", ".bmp", ".tif", ".tiff", ".heic")
MORE_KEYS = ("plays", "performers", "glossary", "learn", "links", "authors", "works", "stages", "annual")

fails, notes, passed = [], [], []


def fail(msg):
    fails.append(msg)


def path(*parts):
    return os.path.join(REPO, *parts)


def read_json(rel):
    with open(path(rel), encoding="utf-8") as f:
        return json.load(f)


def git(*args):
    r = subprocess.run(["git", "-C", REPO] + list(args), capture_output=True, text=True, encoding="utf-8")
    return r.stdout if r.returncode == 0 else None


# ---------- 1. files and data ----------
def check_files_and_data():
    before = len(fails)
    for rel in ("docs/index.html", "docs/app.js", "docs/style.css", "docs/data.json", "docs/sale-dates.ics"):
        if not os.path.isfile(path(rel)) or os.path.getsize(path(rel)) == 0:
            fail(f"{rel} is missing or empty.")
    if len(fails) > before:
        return None, None
    r = subprocess.run(["node", "--check", path("docs/app.js")], capture_output=True, text=True)
    if r.returncode != 0:
        fail("docs/app.js has a syntax error, so no page would draw:\n" + r.stderr.strip()[:600])
    try:
        data = read_json("docs/data.json")
    except ValueError as e:
        fail(f"docs/data.json cannot be read as JSON: {e}")
        return None, None
    for key in ("listings", "venues", "forms"):
        if not isinstance(data.get(key), list) or not data[key]:
            fail(f"docs/data.json has no '{key}'.")
    if len(fails) > before:
        return data, None
    more = {}
    if data.get("more"):
        rel = "docs/" + data["more"]
        if not os.path.isfile(path(rel)):
            fail(f"docs/data.json points to {rel}, which is missing.")
        else:
            try:
                more = read_json(rel)
            except ValueError as e:
                fail(f"{rel} cannot be read as JSON: {e}")
    else:
        more = data  # a single unsplit file
    for key in MORE_KEYS:
        if not isinstance(more.get(key), list):
            fail(f"The site data has no '{key}' list (plays, performers and guides come from the second data file).")
    if "listings" in more and more is not data:
        fail("The second data file also holds listings: docs/data.json and docs/data-more.json were not built together.")

    js = open(path("docs/app.js"), encoding="utf-8").read()
    m = re.search(r"const FORMS = \{(.*?)\};", js, re.S)
    named = set(re.findall(r"([A-Za-z_][\w-]*): \[", m.group(1))) if m else set()
    if not named:
        fail("Could not find the art form names (FORMS) in docs/app.js.")
    form_keys = {f.get("key") for f in data["forms"]}
    venues = {v.get("slug") for v in data["venues"]}
    seen, bad = set(), []
    for l in data["listings"]:
        i = l.get("id") or ""
        if not i:
            bad.append("a listing has no ID")
            continue
        if i in seen:
            bad.append(f"{i}: the same ID appears twice")
        seen.add(i)
        if not (l.get("ja") or l.get("en")):
            bad.append(f"{i}: no title")
        if not re.fullmatch(r"\d{4}-\d\d-\d\d", l.get("start") or ""):
            bad.append(f"{i}: start date {l.get('start')!r} is not a date")
        elif not valid_date(l["start"]) or (l.get("end") and not valid_date(l["end"])):
            bad.append(f"{i}: start or end date is not a real date")
        if not l.get("forms"):
            bad.append(f"{i}: no art form")
        for f in l.get("forms") or []:
            if named and f not in named:
                bad.append(f"{i}: art form '{f}' has no name in docs/app.js (add it to FORMS and GLYPH)")
        if l.get("venue") and l["venue"] not in venues:
            bad.append(f"{i}: venue {l['venue']} is not in the venues list")
    for b in bad[:15]:
        fail("Listing problem: " + b)
    if len(bad) > 15:
        fail(f"... and {len(bad) - 15} more listing problems.")
    for key in ("plays", "performers"):
        ids = [x.get("id") for x in more.get(key) or []]
        dup = sorted({i for i in ids if ids.count(i) > 1})[:5] if len(ids) != len(set(ids)) else []
        if dup:
            fail(f"The same ID appears twice in {key}: {dup}")
    # Once build.py knows the freshness limits (STALE_DAYS), the site data must carry them, or stale listings stop being hidden.
    if "STALE_DAYS" in open(path("build/build.py"), encoding="utf-8").read():
        st = data.get("stale")
        if not (isinstance(st, dict) and isinstance(st.get("label"), int) and isinstance(st.get("hide"), int)):
            fail("docs/data.json has no 'stale' limits, so listings that were not rechecked would no longer be labelled or hidden.")
    ics = open(path("docs/sale-dates.ics"), encoding="utf-8").read()
    if not ics.startswith("BEGIN:VCALENDAR") or "END:VCALENDAR" not in ics:
        fail("docs/sale-dates.ics is not a complete calendar file.")
    for name in PUBLIC_TABS.values():
        rel = f"data/{name}.csv"
        if not os.path.isfile(path(rel)):
            fail(f"{rel} is missing.")
            continue
        with open(path(rel), encoding="utf-8", newline="") as f:
            rows = list(csv.reader(f))
        if not rows or not rows[0] or not rows[0][0].strip():
            fail(f"{rel} has no header row.")
        elif any(len(r) != len(rows[0]) for r in rows[1:]):
            fail(f"{rel} has rows with a different number of columns from its header.")
    check_version_stamp(data)
    check_own_pages(data)
    if len(fails) == before:
        passed.append(f"Files and data: {len(data['listings'])} listings, {len(data['venues'])} venues, "
                      f"{len(more.get('plays') or [])} plays, {len(more.get('performers') or [])} performers, all readable.")
    return data, more


def check_version_stamp(data):
    """The stamp in index.html and version.json must be the fingerprint of the app.js and style.css beside them.

    A stale stamp would let browsers keep old code after a publish, or send visitors round a needless reload."""
    sys.path.insert(0, path("build"))
    try:
        from split import code_stamp, digest
    except ImportError:
        return  # a version of the site from before version stamps existed
    fix = "Run: python3 build/split.py docs/data.json"
    stamp = code_stamp(path("docs"))
    try:
        ver = read_json("docs/version.json")
    except (OSError, ValueError):
        fail("docs/version.json is missing or unreadable, so visitors' browsers cannot tell a new publish from an old one. " + fix)
        return
    html = open(path("docs/index.html"), encoding="utf-8").read()
    in_html = set(re.findall(r'(?:style\.css|app\.js)\?v=([0-9a-f]+)"', html))
    if ver.get("app") != stamp or in_html != {stamp} or len(re.findall(r'(?:style\.css|app\.js)\?v=', html)) != 2:
        fail("The version stamp is out of date: docs/app.js or docs/style.css changed after docs/index.html and docs/version.json were stamped. " + fix)
    if ver.get("data") != data.get("dataV") or not data.get("dataV"):
        fail("docs/version.json does not match docs/data.json: the two were not written together. " + fix)
    if data.get("more"):
        try:
            raw = open(path("docs/" + data["more"]), "rb").read()
        except OSError:
            return
        if ver.get("more") != digest(raw):
            fail(f"docs/version.json does not match docs/{data['more']}: the two were not written together. " + fix)


def check_own_pages(data):
    """Each show, play, venue and so on has a small page of its own (build/pages.py). They must match the data."""
    sys.path.insert(0, path("build"))
    try:
        from pages import expected, KINDS
    except ImportError:
        return  # a version of the site from before these pages existed
    full = dict(data)
    if data.get("more"):
        try:
            full.update(read_json("docs/" + data["more"]))
        except (OSError, ValueError):
            return
    want = expected(path("docs"), full)
    have = set()
    for kind in KINDS:
        for root, _, files in os.walk(path("docs", kind)):
            have |= {os.path.relpath(os.path.join(root, f), path("docs")).replace(os.sep, "/") for f in files}
    stale = [rel for rel, text in want.items() if not os.path.isfile(path("docs", rel)) or open(path("docs", rel), encoding="utf-8").read() != text]
    extra = sorted(have - set(want))
    if stale or extra:
        fail(f"The pages with their own address do not match the data ({len(stale)} missing or out of date, {len(extra)} left over"
             f"{', for example ' + (stale + extra)[0] if stale or extra else ''}). Run: python3 build/split.py docs/data.json")


def valid_date(s):
    try:
        datetime.date.fromisoformat(s)
        return True
    except ValueError:
        return False


# ---------- 2. privacy ----------
def walk_repo():
    for root, dirs, files in os.walk(REPO):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "__pycache__")]
        for name in files:
            full = os.path.join(root, name)
            yield os.path.relpath(full, REPO).replace(os.sep, "/"), full


def check_privacy(dump_path):
    before = len(fails)
    ignored = set((git("ls-files", "--others", "--ignored", "--exclude-standard") or "").splitlines())
    allowed_csv = {f"data/{n}.csv" for n in PUBLIC_TABS.values()}
    cleared = {"docs/" + e["file"] for e in read_json("scripts/cleared_images.json")}
    cleared |= {os.path.dirname(c) + "/thumb/" + os.path.basename(c) for c in cleared}
    cleared.add("docs/placeholder-noh-mask.svg")
    # our own drawings (scripts/make_share_images.py): the site icon and the cards shown in link previews
    cleared |= {f"docs/img/icon-{n}.png" for n in (32, 180, 192)}
    own_drawings = "docs/img/share/"
    public_text = {}
    for rel, full in walk_repo():
        if rel in ignored or any(rel.startswith(i) for i in ignored if i.endswith("/")):
            continue  # git will never commit these (for example raw/)
        low = rel.lower()
        if rel.startswith("data/") and rel not in allowed_csv:
            fail(f"{rel} is not on the list of public tabs in scripts/export_csv.py, so it must not be in data/.")
        if low.endswith(IMAGE_EXT) and rel not in cleared and not (rel.startswith(own_drawings) and low.endswith(".png")):
            fail(f"Picture {rel} is not listed in scripts/cleared_images.json, so it is not cleared for the public site.")
        if low.endswith(".csv"):
            with open(full, encoding="utf-8", newline="") as f:
                head = next(csv.reader(f), [])
            bad = [h for h in head if is_private(h) or any(w in h.lower() for w in PRIVATE_WORDS)]
            if bad:
                fail(f"Private column {bad} is in {rel}.")
        if low.endswith(".json") and os.path.getsize(full) < 60_000_000:
            try:
                with open(full, encoding="utf-8") as f:
                    top = json.load(f)
            except (ValueError, UnicodeDecodeError):
                top = None
            if isinstance(top, dict) and ("Listings" in top or "Changelog" in top):
                fail(f"{rel} looks like a raw dump of the Sheet, which holds the private columns. Move it out of the repository.")
        if rel.startswith(("docs/", "data/")) and low.endswith((".json", ".csv", ".ics", ".js", ".html")):
            public_text[rel] = open(full, encoding="utf-8").read()
    for rel, text in public_text.items():
        if rel == "data/field_guide.csv":
            continue  # the field guide names the private columns in order to say they are never published
        for w in ("Minerva notes", "Personal notes"):
            if w.lower() in text.lower():
                fail(f"The words '{w}' appear in {rel}: a private column may have been copied in.")
    js = public_text.get("docs/app.js", "")
    if "preview: false" not in js or "getItem('tsg-preview') === '1'" not in js:
        fail("docs/app.js is not on its public settings: unverified listings would be shown by default. Run scripts/sync_site.py.")
    if "S.look = 'print'" not in js:
        fail("docs/app.js still has the design switch from the preview. Run scripts/sync_site.py.")

    if dump_path:
        tabs = json.load(open(dump_path, encoding="utf-8"))
        secret = {}
        for tab, rows in tabs.items():
            if not rows:
                continue
            for c, h in enumerate(rows[0]):
                if not (is_private(h or "") or any(w in (h or "").lower() for w in PRIVATE_WORDS)):
                    continue
                for r in rows[1:]:
                    v = (r[c] if c < len(r) else "") or ""
                    v = v.strip()
                    if len(v) >= 20:
                        secret[v] = f"{tab} / {h} / {r[0] if r else ''}"
        # a private note that merely repeats a public cell of the same sheet is not a leak
        hits = []
        for v, where in secret.items():
            for form in (v, json.dumps(v, ensure_ascii=False)[1:-1]):
                found = [rel for rel, text in public_text.items() if form in text]
                if found:
                    hits.append((where, found[0]))
                    break
        for where, rel in hits[:10]:
            fail(f"The text of a private cell ({where}) appears in {rel}.")
        if len(hits) > 10:
            fail(f"... and {len(hits) - 10} more private cells found in public files.")
        notes.append(f"Private cells looked for in the public files: {len(secret)}.")
    else:
        notes.append("No raw dump given (--dump), so the private cells' own text was not searched for. "
                     "Column names, file names and pictures were checked.")
    if len(fails) == before:
        passed.append("Privacy: no private columns, raw dumps or uncleared pictures; unverified listings hidden by default.")


# ---------- 3. sudden drops ----------
def counts_of(get_text):
    """Counts for one version of the site. get_text(rel) returns a file's text or None."""
    out = {}
    raw = get_text("docs/data.json")
    if raw is None:
        return None
    data = json.loads(raw)
    more = data
    if data.get("more"):
        t = get_text("docs/" + data["more"])
        more = json.loads(t) if t else {}
    ls = data.get("listings") or []
    out["listings: all"] = len(ls)
    out["listings: shown on the site (verified)"] = sum(1 for l in ls if l.get("verified"))
    for l in ls:
        for f in l.get("forms") or []:
            out[f"listings: {f}"] = out.get(f"listings: {f}", 0) + 1
    out["venues"] = len(data.get("venues") or [])
    out["art form pages"] = len(data.get("forms") or [])
    out["name readings"] = len(data.get("enMap") or {})
    for key in ("plays", "performers"):
        items = more.get(key) or []
        out[f"{key}: all"] = len(items)
        for x in items:
            k = f"{key}: {x.get('form') or 'other'}"
            out[k] = out.get(k, 0) + 1
    out["plays: with a synopsis"] = sum(1 for p in more.get("plays") or [] if p.get("synEn") or p.get("synopsisEn") or p.get("syn"))
    names = {"glossary": "glossary terms", "learn": "introduction chapters", "links": "play links",
             "authors": "authors", "works": "source works", "stages": "famous stages", "annual": "annual outdoor noh events"}
    for key, label in names.items():
        out[label] = len(more.get(key) or [])
    for name in sorted(set(PUBLIC_TABS.values())):
        t = get_text(f"data/{name}.csv")
        if t is not None:
            out[f"rows in data/{name}.csv"] = max(0, sum(1 for _ in csv.reader(io.StringIO(t, newline=""))) - 1)
    return out


def load_expected():
    rel = "scripts/expected_drops.json"
    if not os.path.isfile(path(rel)):
        return {}
    today = datetime.date.today()
    ok = {}
    for e in read_json(rel):
        name = e.get("count", "")
        if not e.get("reason") or not e.get("asked_by") or not valid_date(e.get("expires") or "x") \
                or not isinstance(e.get("lowest"), int):
            fail(f"{rel}: the entry for '{name}' needs 'count', 'lowest' (a number), 'reason', 'asked_by' and 'expires' (yyyy-mm-dd).")
            continue
        if datetime.date.fromisoformat(e["expires"]) < today:
            notes.append(f"Expected drop for '{name}' ran out on {e['expires']} and no longer applies; remove it from {rel}.")
            continue
        ok[name] = e
    return ok


def check_drops(base):
    before = len(fails)
    old = counts_of(lambda rel: git("show", f"{base}:{rel}"))
    if old is None:
        notes.append(f"Nothing to compare with: docs/data.json does not exist at '{base}'. Drop check skipped.")
        return
    new = counts_of(lambda rel: open(path(rel), encoding="utf-8").read() if os.path.isfile(path(rel)) else None)
    if new is None:
        return
    expected = load_expected()
    falls, used = [], []
    for name, was in sorted(old.items()):
        now = new.get(name, 0)
        lost = was - now
        if lost <= 0:
            continue
        sudden = (now == 0) or (lost >= DROP_MIN and lost > was * DROP_SHARE)
        if not sudden:
            falls.append(f"{name} {was} to {now}")
            continue
        e = expected.get(name)
        if e and now >= e["lowest"]:
            used.append(f"{name} {was} to {now} (expected: {e['reason']}; asked by {e['asked_by']})")
            continue
        why = f" An expected drop is on file but only down to {e['lowest']}." if e else ""
        fail(f"Sudden drop: {name} fell from {was} to {now}.{why}")
    if len(fails) > before:
        fail("If these drops are intended, add each one to scripts/expected_drops.json (see README, 'Checks before "
             "publishing') and run the checks again. If not, something went wrong in the copy from the Sheet: do not publish.")
    for u in used:
        notes.append("Drop allowed: " + u)
    if falls:
        notes.append("Small falls (allowed): " + "; ".join(falls))
    grew = [f"{n} {old.get(n, 0)} to {v}" for n, v in sorted(new.items())
            if v > old.get(n, 0) and n in ("listings: all", "listings: shown on the site (verified)", "plays: all", "performers: all", "venues")]
    if grew:
        notes.append("Grew: " + "; ".join(grew))
    if len(fails) == before:
        passed.append(f"Sudden drops: none against '{base}' ({old['listings: all']} listings then, {new['listings: all']} now).")


# ---------- 4. pages ----------
def check_pages():
    r = subprocess.run(["node", os.path.join(HERE, "check_pages.js"), path("docs")], capture_output=True, text=True, encoding="utf-8")
    lines = [x for x in (r.stdout + r.stderr).strip().splitlines() if x.strip()]
    if r.returncode != 0:
        for x in lines[-25:]:
            fail("Pages: " + x)
        if not lines:
            fail("Pages: the browser test stopped without saying why.")
    else:
        passed.append("Pages: " + (lines[-1] if lines else "all drawn."))


def main():
    ap = argparse.ArgumentParser(description="Checks before publishing.")
    ap.add_argument("--base", default="HEAD", help="git ref of the last published version to compare counts with")
    ap.add_argument("--dump", help="raw dump of the Sheet (publish run only); never commit it")
    ap.add_argument("--no-pages", action="store_true", help="skip the browser test")
    a = ap.parse_args()
    data, _ = check_files_and_data()
    check_privacy(a.dump)
    if data is not None:
        check_drops(a.base)
        if a.no_pages:
            notes.append("Browser test skipped (--no-pages).")
        elif not any(f.startswith("docs/app.js has a syntax") for f in fails):
            check_pages()
    for p in passed:
        print("PASS  " + p)
    for n in notes:
        print("NOTE  " + n)
    for f in fails:
        print("FAIL  " + f)
    if fails:
        print(f"\nChecks FAILED ({len(fails)} problems). Do not publish.")
        sys.exit(1)
    print("\nAll checks passed. Safe to publish.")


if __name__ == "__main__":
    main()
