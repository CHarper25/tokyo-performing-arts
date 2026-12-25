"""Art-form pictures that are cleared for the public site.

scripts/cleared_images.json lists every picture that may be shown publicly, with its creator,
licence and source page. Only pictures in that list reach docs/: the files live in docs/img/ and
this script writes the matching FORM_IMG table into the public app.js, with a visible credit.

Usage:  python3 scripts/cleared_images.py docs/app.js     (rewrite the table in place)
"""
import html, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def _credit(e, lang):
    creator = html.escape(e["creator_" + lang])
    who = f'<a href="{html.escape(e["source"])}" rel="noopener">{creator}</a>'
    lic = html.escape(e["licence"])
    if e["licence_url"]:
        lic = f'<a href="{html.escape(e["licence_url"])}" rel="noopener license">{lic}</a>'
    via = e.get("via")  # where the picture was found, when not Wikimedia Commons
    if lang == "en":
        return f"Image: {who}, {lic}, via {html.escape(via or 'Wikimedia Commons')}. Resized."
    lic = lic.replace("Public domain", "パブリックドメイン").replace("Unsplash License", "Unsplashライセンス")
    return f"画像：{who}、{lic}（{html.escape(via or 'ウィキメディア・コモンズ')}より）。サイズを変更。"


def form_img_js():
    """The JavaScript line that defines FORM_IMG for the public site."""
    entries = json.load(open(os.path.join(HERE, "cleared_images.json"), encoding="utf-8"))
    table = {}
    for e in entries:
        if not os.path.exists(os.path.join(HERE, "..", "docs", e["file"])):
            sys.exit(f"Stopped: {e['file']} is listed as cleared but is not in docs/")
        table[e["key"]] = {"src": e["file"], "pos": e["pos"], "alt": [e["alt_en"], e["alt_ja"]],
                           "credit": [_credit(e, "en"), _credit(e, "ja")]}
        # Small copy for cards and tiles, made by scripts/make_thumbs.py. Without one the full-size file is used.
        thumb = "img/thumb/" + os.path.splitext(os.path.basename(e["file"]))[0] + ".jpg"
        if os.path.exists(os.path.join(HERE, "..", "docs", thumb)):
            table[e["key"]]["thumb"] = thumb
    return "const FORM_IMG = " + json.dumps(table, ensure_ascii=False) + ";"


if __name__ == "__main__":
    path = sys.argv[1]
    js = open(path, encoding="utf-8").read()
    new = form_img_js()
    js, n = re.subn(r"const FORM_IMG = \{.*?\};(?=\n)", lambda m: new, js, flags=re.S)
    if n != 1:
        sys.exit(f"Stopped: expected exactly one FORM_IMG table in {path}, found {n}")
    open(path, "w", encoding="utf-8").write(js)
    print("FORM_IMG rewritten from cleared_images.json")
