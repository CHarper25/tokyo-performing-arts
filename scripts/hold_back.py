"""Hold back rows that look half-written, so a publish never shows unfinished text.

Usage:  python3 scripts/hold_back.py <dump.json> <repo folder>     (run BEFORE build.py and export_csv.py)

Catalogue tabs (plays and performers) are compared with the last published CSV in git.
A changed row looks half-written when a long text cell
  - has an English or Japanese twin column ("... (EN)" / "... (JA)") and only one of the two is filled, or
  - ends on a heading such as 【...】 or on a colon, with nothing after it.
Such a row is put back to its last published version in the dump (new rows get the unfinished cells blanked).
The Sheet itself is never touched. Every held row is printed so it can be reported.
"""
import csv, io, json, re, subprocess, sys

dump_path, repo = sys.argv[1], sys.argv[2]
TABS = {"Repertoire": "repertoire", "Kabuki Repertoire": "kabuki_repertoire", "Bunraku Repertoire": "bunraku_repertoire",
        "Performers": "performers", "Kabuki Performers": "kabuki_performers", "Bunraku Performers": "bunraku_performers"}
tabs = json.load(open(dump_path, encoding="utf-8"))
held = 0
for tab, name in TABS.items():
    rows = tabs[tab]
    head = rows[0]
    shown = subprocess.run(["git", "-C", repo, "show", f"HEAD:data/{name}.csv"], capture_output=True, text=True)
    old = {r[next(iter(r))]: r for r in csv.DictReader(io.StringIO(shown.stdout))} if shown.returncode == 0 else {}
    col = {h: i for i, h in enumerate(head)}
    pairs = [(h, h.replace("(EN)", "(JA)")) for h in head if h.endswith("(EN)") and h.replace("(EN)", "(JA)") in col]
    for n, r in enumerate(rows[1:], 1):
        r = list(r) + [""] * (len(head) - len(r))
        if not r[0].strip():
            continue
        before = old.get(r[0])
        changed = lambda h: before is None or before.get(h, "") != r[col[h]]
        bad = []
        for en, ja in pairs:
            a, b = r[col[en]].strip(), r[col[ja]].strip()
            if bool(a) != bool(b) and (changed(en) or changed(ja)) and max(len(a), len(b)) > 80:
                bad += [en, ja]
        for h in head:
            v = r[col[h]].strip()
            if len(v) > 80 and changed(h) and re.search(r"(】|[:：])$", v):
                bad.append(h)
        if not bad:
            continue
        held += 1
        if before is not None:
            rows[n] = [before.get(h, "") for h in head]
            print(f"HELD {tab} {r[0]} {r[2] if len(r) > 2 else ''}: kept last published version ({sorted(set(bad))})")
        else:
            for h in set(bad):
                r[col[h]] = ""
            rows[n] = r
            print(f"HELD {tab} {r[0]} {r[2] if len(r) > 2 else ''}: new row, unfinished cells left blank ({sorted(set(bad))})")
json.dump(tabs, open(dump_path, "w", encoding="utf-8"), ensure_ascii=False)
print(f"{held} rows held back.")
