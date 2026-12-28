"""Tests the outside links of upcoming listings and writes a short report of the broken ones.

Usage:  python3 scripts/check_links.py [--data docs/data.json] [--report links.md]

GitHub runs this once a week (.github/workflows/links.yml) and keeps one issue, "Broken links report",
up to date with the result. It changes nothing on the site: a person or the weekly refresh fixes the links.

What counts as broken: the address answers "not found" (404) or "gone" (410), or the website's name no
longer exists. Everything else that is not a clear success (a site that refuses robots, is slow, or has a
passing fault) is counted as "could not be tested" and never reported as broken, so the report stays short
and trustworthy. A broken link is tried twice before it is reported.

Only verified listings that are still to come are tested: those are the links visitors are sent to.
Exit code: 0 no broken links, 1 broken links found, 2 the test itself could not run.
"""
import argparse, collections, concurrent.futures, datetime, json, re, socket, sys, time
import urllib.error, urllib.parse, urllib.request

AGENT = "Mozilla/5.0 (compatible; link-check)"
TIMEOUT = 25        # seconds to wait for one address
PAUSE = 1.5         # seconds between two addresses on the same website, to be polite
BROKEN_CODES = (404, 410)
URL_RE = re.compile(r"https?://[^\s,;<>\"）)]+")


def fetch(url):
    """Returns ('ok' | 'broken' | 'unknown', short reason)."""
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "text/html,*/*", "Accept-Language": "ja,en;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            r.read(2048)
            return "ok", str(r.status)
    except urllib.error.HTTPError as e:
        return ("broken", f"page not found ({e.code})") if e.code in BROKEN_CODES else ("unknown", f"answered {e.code}")
    except urllib.error.URLError as e:
        if isinstance(e.reason, socket.gaierror):
            return "broken", "the website's name was not found"
        return "unknown", str(e.reason)[:80]
    except Exception as e:  # timeouts, odd encodings, broken connections
        return "unknown", type(e).__name__


def test_site(urls):
    """All addresses of one website, one after the other."""
    out = {}
    for i, u in enumerate(urls):
        if i:
            time.sleep(PAUSE)
        state, why = fetch(u)
        if state == "broken":
            time.sleep(PAUSE * 2)
            state, why = fetch(u)
        out[u] = (state, why)
    return out


def links_to_test(data, today):
    wanted = collections.defaultdict(list)  # address -> [(listing id, title, which link)]
    for l in data.get("listings", []):
        if not l.get("verified") or (l.get("end") or l.get("start") or "") < today:
            continue
        for key, label in (("bookUrl", "booking link"), ("source", "source link")):
            for u in URL_RE.findall(l.get(key) or ""):
                wanted[u.rstrip(".")].append((l.get("id", ""), l.get("en") or l.get("ja") or "", label))
    return wanted


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="docs/data.json")
    ap.add_argument("--report", default="")
    ap.add_argument("--site", default="https://charper25.github.io/tokyo-performing-arts/")
    a = ap.parse_args()
    try:
        data = json.load(open(a.data, encoding="utf-8"))
    except (OSError, ValueError) as e:
        print("Could not read", a.data, e)
        return 2
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")  # Japan time
    wanted = links_to_test(data, today)
    by_site = collections.defaultdict(list)
    for u in sorted(wanted):
        by_site[urllib.parse.urlsplit(u).hostname or ""].append(u)
    results = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for part in pool.map(test_site, by_site.values()):
            results.update(part)
    count = collections.Counter(s for s, _ in results.values())
    broken = sorted(u for u, (s, _) in results.items() if s == "broken")
    lines = [f"Tested on {today} (Japan time): {len(results)} links from upcoming verified listings. "
             f"{count['ok']} worked, **{len(broken)} broken**, {count['unknown']} could not be tested "
             f"(sites that refuse automatic visitors or were slow; these are not reported as broken).", ""]
    if broken:
        lines += ["| Listing | Which link | Problem | Address |", "|---|---|---|---|"]
        for u in broken:
            for lid, title, label in wanted[u]:
                lines.append(f"| [{lid}]({a.site}#listing-{lid}) {title[:60].replace('|', '/')} | {label} | {results[u][1]} | {u} |")
        lines += ["", "To fix: find the show's current official page, correct the link in the Sheet, and publish. "
                  "This issue is rewritten every week and closes itself when no link is broken."]
    else:
        lines.append("No broken links.")
    text = "\n".join(lines) + "\n"
    if a.report:
        open(a.report, "w", encoding="utf-8").write(text)
    print(text)
    # If nearly nothing could be reached, the fault is the test's own network, not the links.
    if results and count["ok"] < len(results) * 0.2:
        print("Fewer than a fifth of the links could be reached, so this run is not trustworthy.")
        return 2
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
