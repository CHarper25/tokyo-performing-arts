"""Say what a fresh export changed, so a publish can be checked before it goes out.

Usage:  python3 scripts/what_changed.py          (run in the repo AFTER export_csv.py, BEFORE committing)

Compares every data/*.csv with the last commit and prints, per file, the rows added, removed and changed,
and which columns changed. New listing rows are also checked for empty required cells (INCOMPLETE lines),
which is how a half-written listing shows up. It only reads; it changes nothing.
"""
import collections, csv, glob, io, os, subprocess

REQUIRED = ["Art form", "Title (JA)", "Title (EN)", "Venue (JA)", "Venue (EN)", "City / ward", "Run start", "Status",
            "Source link", "Last checked", "Note (EN)", "Note (JA)", "Verified on an official page?", "Venue ID"]

def rows(text):
    r = list(csv.reader(io.StringIO(text)))
    return (r[0], {x[0]: x for x in r[1:]}) if r else ([], {})

for path in sorted(glob.glob("data/*.csv")):
    name = os.path.basename(path)
    shown = subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, text=True)
    old_head, old = rows(shown.stdout if shown.returncode == 0 else "")
    new_head, new = rows(open(path, encoding="utf-8").read())
    added = [k for k in new if k not in old]
    removed = [k for k in old if k not in new]
    cols = collections.Counter()
    changed = 0
    for k, r in new.items():
        if k in old:
            o = dict(zip(old_head, old[k]))
            d = [h for h, v in zip(new_head, r) if h in o and o[h] != v]
            changed += bool(d)
            cols.update(d)
    new_cols = [h for h in new_head if h not in old_head]
    gone_cols = [h for h in old_head if h not in new_head]
    if not (added or removed or changed or new_cols or gone_cols):
        continue
    print(f"{name}: {len(new)} rows, +{len(added)} added, -{len(removed)} removed, {changed} changed")
    if new_cols or gone_cols:
        print(f"   columns added {new_cols} removed {gone_cols}")
    if removed:
        print(f"   REMOVED {removed[:40]}")
    if added:
        print(f"   added {added[:60]}")
    if cols:
        print(f"   changed columns {cols.most_common(8)}")
    if name.endswith("listings.csv"):
        for k in added:
            r = dict(zip(new_head, new[k]))
            miss = [c for c in REQUIRED if c in r and not r[c].strip()]
            if miss:
                print(f"   INCOMPLETE {k}: empty {miss}")
