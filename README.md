# Tokyo Performing Arts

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
| `build/` | Scripts that turn the Sheet data into `docs/data.json`, the file the website reads. |

Do not edit the files in `data/` by hand. They are overwritten at every copy; change the Sheet instead.

## How the copy is made

Every Monday morning (Tokyo time), and whenever asked, a scheduled run reads the Google Sheet,
removes the private columns, rebuilds `data/` and `docs/data.json`, and saves the result as one commit.
The commit history is therefore a week-by-week record of how the listings changed.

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

## Accuracy

Listings are checked against official venue or presenter pages where possible.
The column "Verified on an official page?" says whether a row has been confirmed (Yes / Partly / No).
Always confirm dates and prices on the official booking page before you buy.
