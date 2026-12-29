# The Tokyo Stage Guide 東京舞台案内

Live site: https://charper25.github.io/tokyo-performing-arts/

A bilingual (English and Japanese) guide to live performing arts in the Tokyo area:
noh, kyogen, bunraku, kabuki and more, with dates, venues and official booking links.

## How this repository works

The master copy of the data is a Google Sheet, which is where editing happens.
This repository holds a **copy** of the public part of that Sheet, plus the website built from it.

| Folder | What is in it |
| --- | --- |
| `data/` | One CSV file per Sheet tab. Private note columns are removed before the copy is made. |
| `docs/` | The website (GitHub Pages serves this folder). |
| `scripts/export_csv.py` | Makes `data/` from a dump of the Sheet and applies the privacy rules. |
| `build/` | Scripts that turn the Sheet data into the files the website reads: `docs/data.json` (listings, venues and art forms, loaded first so the first page appears quickly) and `docs/data-more.json` (plays, performers, glossary and the rest, loaded straight after). `build/split.py` does the split. |

Do not edit the files in `data/` by hand. They are overwritten at every copy; change the Sheet instead.

## How the copy is made

Every Monday morning (Tokyo time), and whenever asked, a scheduled run reads the Google Sheet,
removes the private columns, rebuilds `data/` and `docs/data.json`, and saves the result as one commit.
The commit history is therefore a week-by-week record of how the listings changed.

## Checks before publishing

Nothing reaches the public site without passing one script, `scripts/check_site.py`. It looks for the three
things that would do real harm, and stops with a list of `FAIL` lines if it finds any.

| Group | What it catches |
|---|---|
| Files and data | A missing or unreadable file, a listing with no ID, title, date, art form or venue, the same ID twice |
| Privacy | A private column, a raw dump of the Sheet, a picture that is not in `scripts/cleared_images.json`, or a site that shows unverified listings by default |
| Sudden drops | A count (listings, listings per art form, plays, performers, venues and so on) that falls by more than 10% and by 3 or more, or falls to zero, since the last published version |
| Pages | Every kind of page is drawn in a real browser, in English, Japanese and at phone width (about 300 pages); a page that is empty, shows "Page not found" or throws an error fails |

It runs in two places:

- **On every pull request** (GitHub runs it; see the "Checks before publishing" line at the bottom of the pull request).
  A red cross means the change must not be merged.
- **In every copy from the Sheet**, after the files are built and before they are committed:
  `python3 scripts/check_site.py --dump <raw dump>`. With the raw dump at hand it also searches the public
  files for the actual text of every private cell. If it fails, nothing is committed.

GitHub runs it once more after each change to `main`, as an alarm in case a step was skipped.

### When a drop is intended

Counts sometimes fall on purpose, for example when an art form is archived. Write the drop down in
`scripts/expected_drops.json`, in the same pull request or copy, and the check lets exactly that drop through:

```json
[
  { "count": "listings: jazz", "lowest": 0,
    "reason": "Jazz listings archived", "asked_by": "Cole, 25 Dec 2026", "expires": "2027-01-08" }
]
```

`count` is the name printed in the `FAIL` line, `lowest` is how far it may fall, and after `expires` the entry
stops working, so an old permission can never excuse a new accident. One entry is needed for each count that
fails (an archived art form can also pull down `listings: all`). Only a person's request is a reason; "the
check was in the way" is not.

## Safeguards on the live site

Four small things keep the public site steady between publishes.

**Version stamps.** Browsers keep the site's files for a few minutes, so just after a publish a visitor could
hold code from one publish and data from another. `build/split.py` (which `build/build.py` calls) therefore
writes a fingerprint of `app.js` and `style.css` into `docs/index.html` (`app.js?v=...`) and into
`docs/version.json`, together with fingerprints of the two data files. The page fetches `version.json` afresh
on every visit: old data is fetched again, and old code reloads the page once. After changing `docs/app.js` or
`docs/style.css` by hand, run `python3 build/split.py docs/data.json` to renew the stamp; the checks fail
if it is out of date.

**A message instead of a blank page.** If the code for one page fails, the visitor sees "Something went wrong
on this page" with a way back to the home page, and the rest of the site keeps working. The page test treats
that message as a failure, so it cannot slip through a publish unnoticed.

**Site watch** (`scripts/watch_site.py`, run daily by `.github/workflows/watch.yml`). Fetches the live site
and opens an issue, "The site needs attention", assigned to the owner, when a file cannot be fetched or read,
when code and data come from different publishes, or when the data is seven or more days old (the weekly
copy from the Sheet did not run). The issue closes itself when the site is well again.

**Link check** (`scripts/check_links.py`, run weekly by `.github/workflows/links.yml`). Tests the booking and
source links of verified listings still to come, and keeps one issue, "Broken links report", listing those
that answer "not found" or whose website no longer exists. Sites that merely refuse automatic visitors are
counted but never reported as broken. Nothing is changed automatically: the links are corrected in the Sheet.

Both can be run by hand from the repository's Actions tab ("Run workflow").

### Undoing a bad publish

The Sheet is the master copy and a publish never changes it, so undoing a publish loses no data.

1. Find the publish on the [commits page](https://github.com/CHarper25/tokyo-performing-arts/commits/main)
   and note its short code (seven letters and digits, for example `ea47b45`).
2. Undo it with a *revert*: a new commit that puts every file back as it was before. Nothing is erased from
   the history, so the undo can itself be undone.
   - If the change came through a pull request: open that pull request and press **Revert**, then merge the
     pull request GitHub creates.
   - If it was a copy from the Sheet: `git revert <code>`, then `python3 scripts/check_site.py`, then `git push`.
     (Asking Claude in the project to "undo the last publish" does these three steps.)
3. Wait about a minute and reload the site. The Actions tab should show a green "pages build and deployment".
4. Correct the cause in the Sheet or the code, and publish again.

Never undo by force-pushing or by deleting commits: that erases the record of what happened.

## Page addresses and link previews

Every confirmed show, and every play, art form, venue, performer and famous stage, has an address of its own:

| What | Address |
|---|---|
| A show | `show/NOH-2027-01-05/` |
| A play | `play/REP-NOH-0004/` |
| An art form | `art/noh/` |
| A venue | `venue/VEN-0051/` |
| A performer | `performer/PER-0004/` |
| A famous stage | `stage/STG-0001/` |

**Why.** The site is one page that draws everything in the browser, and until now a show's address was the front
page plus a `#` part (`#listing-NOH-2027-01-05`). A chat app or search engine that fetches a link never sees the
`#` part and does not run the site's code, so every shared link looked like the front page. Each address above is
now a real small file holding that page's title, a one-line description and a preview picture (the Open Graph
lines that chat apps read), a few plain lines of text, and then the same site code as the front page.

**How it stays up to date.** `build/pages.py` writes the files (and `docs/sitemap.xml`, a list of all addresses
for search engines). `build/split.py` calls it every time the data is written, so the normal build and
`python3 build/split.py docs/data.json` both refresh them. The checks fail if a page does not match the data.
Do not edit files under `docs/show/`, `docs/play/` and the other four folders by hand: they are rewritten.

**Older links keep working.** `#listing-ID` and the other `#` addresses still open the right page; the address
bar then changes to the new form. List pages such as the calendar keep their `#` address. An address with no
file (a show that is no longer listed) lands on `docs/404.html`, which hands it to the guide.

**Preview pictures.** `scripts/make_share_images.py` draws one card per art form and one for the site in
`docs/img/share/`, plus the site icon. They are our own drawings. The art form photographs are not used in
previews, because their licences ask for a credit line and a chat preview has no room for one. Run the script
again when an art form is added.

**Merging two changes to the site code.** The generated pages do not carry the code's version stamp (they ask
`version.json` for it through `docs/page.js`), so they only change when the data or `docs/index.html` changes.
If a merge does conflict inside those folders, take either side and run `python3 build/split.py docs/data.json`.

**The private preview** has no `tsg-pages` line in its `index.html`, so it stays on `#` addresses.
`scripts/sync_site.py` adds that line for the public site.

## Sale-date calendar feed

`docs/sale-dates.ics` is a calendar anyone can subscribe to, so ticket sale dates show up in their own calendar app:
`webcal://charper25.github.io/tokyo-performing-arts/sale-dates.ics` (the Book soon page on the site has one-click buttons).

- `build/saledates.py` reads the dates out of the two sale columns. A date is used only when it is stated in full; it never guesses a year.
- `build/ics.py` writes the feed from `docs/data.json`: verified listings only, one event when each presale, lottery or general sale opens, and one on the last day of a lottery or application window.
- It is rebuilt with every copy of the Sheet. Calendar apps re-fetch a subscribed feed about once a day, so changes arrive without anyone doing anything.

## "This week" page

`docs/#this-week` is a short digest in English and Japanese: a few picks, tickets going on sale, what opens in the next
two weeks, and last chances. Two kinds of information feed it:

- **Worked out by the page itself** from `docs/data.json` each time it opens: sale dates, openings and closing runs in the
  next 14 days, counted from today's date in Tokyo. Nothing has to be rewritten each week for these to stay right.
- **Written by hand each week:** the picks. They live in the Sheet's "Weekly Picks" tab (one row per pick: the Monday that
  starts the week, the listing ID, and a line on why in each language) and are copied to `data/weekly_picks.csv` and into
  `data.json` by `build/build.py`. The page shows the newest week's picks that have not ended yet.

Only listings confirmed on an official page appear, and a pick that points to an unknown or unverified listing is left out
with a warning when the site is built.

## Related plays

Many Kabuki plays were taken from a Noh play, a Kyogen or a puppet play, and several plays are scenes of a longer work.
The Sheet's "Play Links" tab (copied to `data/play_links.csv`) records these connections, one row per link:
the ID of one play, the kind of relation, the ID of the other play, a short note in each language, and the source.

- A link is written once and the site shows it on both plays' pages under "Related works", so the two pages can never disagree.
- The link is made with the plays' IDs, never their titles. Titles vary between art forms and schools; IDs do not. The title columns are there only to make the tab readable.
- Relations: `adapted-from`, `draws-on`, `scene-of`, `version-of`, `same-work` (the same work in Kabuki and Bunraku, where no source has yet been checked for which came first) and `same-legend`.
- A row needs a source. `build/build.py` leaves out, with a warning, any row whose IDs are not in the catalogue.

Plays named inside a text are linked too. In Japanese a title is linked only when it stands in quotation brackets
(「鉄輪」『勧進帳』), which is how the texts mark a play, so a character or place of the same name is left alone. In English a
title is linked when the Japanese version of the same passage names that play, or when it follows words such as "the Noh play".

## Playwrights and source works

The Sheet's "Authors" and "Source Works" tabs (copied to `data/authors.csv` and `data/source_works.csv`) give each main
playwright and each major source, such as The Tale of Genji, a page of its own with a short biography or summary in both
languages and a link to an outside reference.

The Sheet's "Famous Stages" tab (copied to `data/famous_stages.csv`) holds profiles of historic stages and theatres
anywhere in Japan, such as the Noh stage over the sea at Itsukushima Shrine. Each profile is written only from the pages
named in its "Sources (pages read)" column; "Notes and conflicts" records where sources disagree. A stage that is also
one of our venues carries that venue's ID, and the two pages link to each other.

- Each row has a "Link words" cell: the spellings that stand for that person or work, separated by `|`
  (for example `Tale of the Heike|Heike Monogatari|平家物語`). The site uses them twice. A play is listed on an author's
  page when its own author field holds one of the words (on a work's page, its source field), and the first mention of
  the name in any text becomes a link to the page.
- Nothing is copied: the plays stay in the repertoire tabs and the pages are worked out from them, so a correction to a
  play's author shows up on the author's page at the next publish. Each play is listed with its own author or source line,
  word for word, so "attributed to" and "by tradition" stay visible.
- To add a person or a work, add a row with the next ID (`AUT-0017`, `SRC-0013`), both texts, the link words and the source.
  A row without both texts is left out of the site.
- A word is not linked when it belongs to someone else of the same stage name (`五世鶴屋南北`, "Tsuruya Nanboku V") or sits
  inside a longer title (`碁太平記白石噺`).

Record IDs written inside a note (for example "see YOS-2027-01-01") are shown on the site as a link carrying the title, never as the bare ID.

## Accuracy

Listings are checked against official venue or presenter pages where possible.
The column "Verified on an official page?" says whether a row has been confirmed (Yes / Partly / No).
Always confirm dates and prices on the official booking page before you buy.

## Image credits

The art form pictures in `docs/img/` come from Wikimedia Commons and were approved for the site on 22 Dec 2026. Each one is resized from the original. Pictures under a CC BY-SA licence stay under that licence here. The list is kept in `scripts/cleared_images.json`; a picture that is not in that list is never copied to the public site.

| Art form | File | Creator | Licence | Source |
| --- | --- | --- | --- | --- |
| Noh | `docs/img/noh.jpg` | Jim Epler | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Noh_Man.jpg) |
| Kyogen | `docs/img/kyogen.jpg` | lienyuan lee | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:%E7%A5%87%E5%9C%92%E8%A7%92%E7%8B%82%E8%A8%80%E8%A1%A8%E6%BC%94_Kyogen_Performance_at_Goin_Corner_-_panoramio.jpg) |
| Kabuki | `docs/img/kabuki.jpg` | Actor print, 1862. Bibliothèque nationale de France (Gallica) | Public domain | [Commons page](https://commons.wikimedia.org/wiki/File:Acteur_de_kabuki_Ichimura_Uzaemon_-_btv1b10053465g.jpg) |
| Bunraku | `docs/img/bunraku.jpg` | 氏子 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:%E6%96%87%E6%A8%82%E4%B8%89%E7%95%AA%E5%8F%9F%E6%88%B2%E5%81%B6.jpg) |
| Gagaku and Bugaku | `docs/img/gagaku.jpg` | Josep Panadero | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Manyo_Gagaku_Performance_Festival_at_the_Manyo_Botanical_Garden%2C_Nara_-_P1580485_DATE_2019-11-03.jpg) |
| Hogaku | `docs/img/hogaku.jpg` | U.S. Air Force photo by Staff Sgt. Josh Voyles | Public domain | [Commons page](https://commons.wikimedia.org/wiki/File:Kin-Yu-Kai_koto_player.JPG) |
| Nihon Buyo | `docs/img/buyo.jpg` | Stéphane Gallay | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Nihon-Buyo_Gen%C3%A8ve_2018_%2844870171094%29.jpg) |
| Kagura | `docs/img/kagura.jpg` | Ka23 13 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Matsudo_20151017_165906.jpg) |
| Folk performing arts and festivals | `docs/img/folk.jpg` | Takashi Hososhima | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Koenji_Awaodori_%289588929561%29.jpg) |
| Taiko | `docs/img/taiko.jpg` | Syced | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Taiko_stage_after_Futako-Tamagawa_fireworks_2.jpg) |
| Rakugo | `docs/img/rakugo.jpg` | vera46 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Rakugo-sanmafestival.jpg) |
| Yose | `docs/img/yose.jpg` | Kentin | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Shinjuku_suehirotei.jpg) |
| Ballet | `docs/img/ballet.jpg` | Edgar Degas, c. 1876 | Public domain | [Commons page](https://commons.wikimedia.org/wiki/File:Edgar_Degas_-_Ballet_%28L%27%C3%89toile%29.jpg) |
| Classical music | `docs/img/classical.jpg` | Nick-D | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Main_hall_of_Suntory_Hall_before_a_concert_in_November_2023.jpg) |
| University and conservatory concerts | `docs/img/university.jpg` | hatch.m | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Interior_of_Sogakudo_Concert_Hall%2C_Tokyo_University_of_the_Arts_-_Sep_9%2C_2006.jpg) |
| Live houses | `docs/img/livehouse.jpg` | Masao Nakagami | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:The_50kaitenz_%2847569994221%29.jpg) |
| Takarazuka Revue | `docs/img/takarazuka.jpg` | 663highland | [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/) | [Commons page](https://commons.wikimedia.org/wiki/File:Takarazuka_grand_theater03s3200.jpg) |
| Free public-space performances | `docs/img/free.jpg` | Yoshikazu TAKADA | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Street_Performer_%2810491956056%29.jpg) |
| Butoh | `docs/img/butoh.jpg` | Kyu3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:%E5%A4%A7%E9%A7%B1%E9%A7%9D%E8%89%A6%E3%81%AE%E9%87%91%E7%B2%89%E3%82%B7%E3%83%A7%E3%82%A6%EF%BC%88%E5%A4%A7%E9%A0%88%E5%A4%A7%E9%81%93%E7%94%BA%E4%BA%BA%E7%A5%AD%EF%BC%89_-_12.jpg) |
| Contemporary dance | `docs/img/dance.jpg` | Rojan Maharjan | [Unsplash License](https://unsplash.com/license) | [Unsplash page](https://unsplash.com/photos/j-7qHj6_GKs) |
| Opera | `docs/img/opera.jpg` | Masahide Kanzaki | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Flickr page](https://www.flickr.com/photos/masaka/3800467073/) |
| Jazz | `docs/img/jazz.jpg` | Tristan Ferne | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Shinjuku_jazz_-_Playing_Caravan_(2009-05-16_12.27.44_by_Tristan_Ferne).jpg) |
| Theatre | `docs/img/theatre.jpg` | Kamemaru2000 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Honda_theater_shimokitazawa_2009.JPG) |
| Musical theatre | `docs/img/musical.jpg` | Dick Thomas Johnson | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Shibuya_Hikarie_Tokyu_Theatre_Orb_(49333555166).jpg) |
| Puppet theatre | `docs/img/puppet.jpg` | Boonrock | Public domain | [Commons page](https://commons.wikimedia.org/wiki/File:Imada_Puppet_Troupe_performance_at_Princeton_University.jpg) |
| Drag and cabaret | `docs/img/drag.jpg` | Rob Young | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Tokyo_2013_Rainbow_Pride_(9409312304).jpg) |
| Behind the scenes | `docs/img/backstage.jpg` | Asturio Cantabrio | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons page](https://commons.wikimedia.org/wiki/File:Yachiyoza_backyard_ac_(3).jpg) |

## "Report a mistake" and "Suggest a show" links

Every listing page and the footer of every page carry a "Report a mistake" link, and the footer and the About page carry a "Suggest a show" link (English and Japanese). A mistake report passes along the listing ID and the page address, so it says exactly which record it is about.

By default each link opens a new GitHub issue using a form in `.github/ISSUE_TEMPLATE/`. The form asks the right questions and adds a label: `mistake report` or `show suggestion`. The visitor needs a GitHub account. The Monday refresh reads the open issues with those labels; a suggested show is checked against the organiser's official page before it is added to the Sheet.

To take reports without a GitHub account, set a Google Form link near the top of `app.js` (edit the preview copy, then run `scripts/sync_site.py`):

- `REPORT_FORM`: the form's "pre-filled link", made by typing `LISTING_ID` in its "Listing ID" question and `PAGE_URL` in its "Page address" question; the site swaps those two words for the real values.
- `SUGGEST_FORM`: the plain link to a suggestion form.
