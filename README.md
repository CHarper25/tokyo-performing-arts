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

## Accuracy

Listings are checked against official venue or presenter pages where possible.
The column "Verified on an official page?" says whether a row has been confirmed (Yes / Partly / No).
Always confirm dates and prices on the official booking page before you buy.
