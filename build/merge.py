"""Merge a saved Google Sheets grid-data response into raw/fresh.json ({tab name: rows})."""
import json, sys
src, dest = sys.argv[1], sys.argv[2]
tabs = json.load(open(dest, encoding="utf-8"))
for s in json.load(open(src, encoding="utf-8"))["content"]["sheets"]:
    rows = [[c.get("formattedValue", "") for c in r.get("values", [])] for r in s["data"][0].get("rowData", [])]
    while rows and not any(rows[-1]):
        rows.pop()
    tabs[s["properties"]["title"]] = rows
    print(s["properties"]["title"], len(rows))
json.dump(tabs, open(dest, "w", encoding="utf-8"), ensure_ascii=False)
