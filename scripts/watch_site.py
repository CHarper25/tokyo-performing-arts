"""Looks at the live site the way a visitor's browser does, and says whether anything needs attention.

Usage:  python3 scripts/watch_site.py [--site <address>] [--max-age 7] [--report alarm.md]

GitHub runs this every day (.github/workflows/watch.yml). When it finds a problem it opens an issue,
"The site needs attention", assigned to the owner, so GitHub sends an email. It changes nothing.

It checks that:
  - the page, its code, its style sheet and both data files can be fetched;
  - the data holds listings and can be read;
  - the code and data on the site belong to the same publish (the stamps in version.json);
  - the data is not older than --max-age days (the weekly copy from the Sheet did not run or did not finish).
Each fetch is tried three times, a minute apart, so a passing network fault raises no alarm.
Exit code: 0 all well, 1 something needs attention.
"""
import argparse, datetime, json, re, sys, time, urllib.request

AGENT = "Mozilla/5.0 (compatible; site-watch)"


def get(url, tries=3, wait=60):
    last = ""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Cache-Control": "no-cache"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read(), ""
        except Exception as e:
            last = f"{type(e).__name__}: {e}"[:120]
            if i + 1 < tries:
                time.sleep(wait)
    return None, last


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default="https://charper25.github.io/tokyo-performing-arts/")
    ap.add_argument("--max-age", type=int, default=7, help="alarm when the data is this many days old or older")
    ap.add_argument("--wait", type=int, default=60)
    ap.add_argument("--report", default="")
    a = ap.parse_args()
    site = a.site.rstrip("/") + "/"
    bust = "?watch=" + str(int(time.time()))  # a new address each time, so no stored copy answers for the site
    problems, facts = [], []

    def need(name, with_bust=True):
        body, err = get(site + name + (bust if with_bust else ""), wait=a.wait)
        if body is None:
            problems.append(f"`{name or 'the home page'}` could not be fetched ({err}).")
        return body

    html = need("")
    ver_raw = need("version.json")
    data_raw = need("data.json")
    ver = data = None
    if ver_raw:
        try:
            ver = json.loads(ver_raw)
        except ValueError:
            problems.append("`version.json` is not readable.")
    if data_raw:
        try:
            data = json.loads(data_raw)
        except ValueError:
            problems.append("`data.json` is not readable, so no page can be drawn.")
    if html:
        stamps = set(re.findall(r'(?:style\.css|app\.js)\?v=([0-9a-f]+)"', html.decode("utf-8", "replace")))
        if ver and stamps != {ver.get("app")}:
            problems.append("The page and `version.json` name different versions of the code: the last publish did not finish cleanly.")
        for name in ("app.js", "style.css"):
            body, err = get(site + name + ("?v=" + ver["app"] if ver and ver.get("app") else bust), wait=a.wait)
            if not body:
                problems.append(f"`{name}` could not be fetched ({err}).")
    if data:
        n = len(data.get("listings") or [])
        facts.append(f"{n} listings")
        if n == 0:
            problems.append("`data.json` holds no listings.")
        if ver and ver.get("data") != data.get("dataV"):
            problems.append("`data.json` and `version.json` do not belong to the same publish.")
        more = data.get("more")
        if more:
            body, err = get(site + more + bust, wait=a.wait)
            if body is None:
                problems.append(f"`{more}` (plays, performers, guides) could not be fetched ({err}).")
            else:
                try:
                    json.loads(body)
                except ValueError:
                    problems.append(f"`{more}` is not readable.")
        built = str(data.get("built", ""))[:10]
        try:
            today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()  # Japan time
            age = (today - datetime.date.fromisoformat(built)).days
            facts.append(f"data copied from the Sheet on {built} ({age} days ago)")
            if age >= a.max_age:
                problems.append(f"The data was last copied from the Sheet on {built}, {age} days ago. The weekly copy has not run or did not finish.")
        except ValueError:
            problems.append("`data.json` does not say when it was built.")

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    if problems:
        text = f"Checked {site} at {now}.\n\n" + "\n".join("- " + p for p in problems) + \
               ("\n\nAlso seen: " + ", ".join(facts) + "." if facts else "") + \
               "\n\nHow to undo a bad publish is in the README, section \"Undoing a bad publish\". " \
               "This issue closes itself when the site is well again.\n"
    else:
        text = f"All well at {now}: " + ", ".join(facts) + ".\n"
    if a.report:
        open(a.report, "w", encoding="utf-8").write(text)
    print(text)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
