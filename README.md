# Updated

Daily digests of the most important news and research, curated and explained by Claude every morning
(Monday–Saturday): one tab per **domain**, each item explained in ~250–350 words, with tag and calendar filters.

| Domain | Daily items | Sources | Runbook |
|---|---|---|---|
| **AI** | ≤2 news + ≤5 papers | arXiv (alphaXiv Hot, Hugging Face), lab blogs, reputable press | [`RUNBOOK.md`](RUNBOOK.md) |
| **Business** | ≤5 news + ≤1 research | Fed, Bank of Canada, BEA, ECB, business press, NBER working papers | [`RUNBOOK_BUSINESS.md`](RUNBOOK_BUSINESS.md) |
| **Science** | ≤3 news + ≤3 papers | NASA, NSF, science press, Nature, Science, PNAS, Science Advances, Nature Physics/Astronomy (physical and Earth sciences only) | [`RUNBOOK_SCIENCE.md`](RUNBOOK_SCIENCE.md) |
| **Biology** | ≤3 news + ≤3 papers | FDA, WHO, NIH, STAT, medical and science press, NEJM, The Lancet, JAMA, Cell, Nature Medicine/Neuroscience/Genetics/Ecology & Evolution, and the biology papers of Nature, Science, PNAS and Science Advances | [`RUNBOOK_BIOLOGY.md`](RUNBOOK_BIOLOGY.md) |
| **Tech** (beyond AI) | ≤4 news + ≤1 research | Apple/Microsoft/Google newsrooms, The Verge, Ars Technica, The Register, IEEE Spectrum, security press, SpaceNews, press-covered arXiv systems/security papers | [`RUNBOOK_TECH.md`](RUNBOOK_TECH.md) |

Above the tabs, the weekly **Vision** page (`#/vision`) takes the long view: one person at the frontier, what they say
and do and what it implies, where things are going, and how to start practising it (see below).
Domains are listed in `config/domains.json`; each has its own sources and taxonomy in `config/domains/<id>/`
(AI keeps `config/*.json`) and its own data in `data/<id>/` (AI keeps `data/days/`). Every pipeline script takes
`--domain <id>` (default `ai`).

**Site:** https://guaaaaa.github.io/AI_Updated/ (`#/ai`, `#/business`, `#/science`, `#/biology`, `#/tech`)

Each domain has its own Claude Code cloud scheduled task (Mon–Sat, ET): Tech 6:43, AI 7:09, Business 7:41,
Science 8:17, Biology 8:49, staggered so their news searches never overlap.

If a tab has no digest by mid-morning (Mon–Sat), `.github/workflows/missing-digest.yml` opens an issue assigned to the
owner; `python3 pipeline/check_missing.py [FIRST [LAST]]` runs the same check by hand.

Shared science outlets and multidisciplinary journals are split by subject (`common.life_science`): items about living
things go to Biology, the rest to Science. Each story and paper appears on one tab only: the candidate lists show what
other tabs ran in the last 3 days, and the validator flags repeats. News needs a primary source or two independent
outlets, and every run checks its draft against its sources sentence by sentence before publishing. Every tab has an
automatic Week in review (most-covered stories and what the tab featured; AI's also lists the most-upvoted papers).
Colours come from one generated scheme (`pipeline/make_themes.py`): light "Spring garden" (light green, sky blue,
lilac, blossom pink, peach) and dark "Night sky" (indigo galaxy, aurora, dusk rose, moonlight, stars). The backdrop
follows the clock (dawn, day, golden hour, blue hour; dusk, night, pre-dawn), leans toward each tab's own colour, and
carries a fingerprint of the day's stories, so every edition looks a little different. The layout follows Apple's
design guidelines: a glass sidebar (on phones, a floating tab bar with a search button) and cards of translucent glass
tinted with each tab's colour. The site opens on a **Today** page with every tab's latest highlights, and each tab has an RSS feed
(`data/feeds/<tab>.xml`, plus `all.xml`). `.claude/settings.json` turns off Claude Code features the runs never use, which cuts each run's starting context
from about 40k to 22k tokens.

## How it works (AI; the other domains follow the same steps with `fetch_research.py` for papers)

1. A Claude Code **cloud scheduled task** starts a fresh session every Monday–Saturday at 7:30 ET (no laptop
   needed) and follows [`RUNBOOK.md`](RUNBOOK.md).
2. `pipeline/fetch_papers.py` scans every paper announced on arXiv in the window (cs.AI, cs.LG, cs.CL,
   cs.CV, cs.RO, cs.MA, cs.NE, stat.ML), attaches signals — alphaXiv Hot rank (MCP), Hugging Face upvotes,
   notable authors/labs, released code — and shortlists ~40.
3. `pipeline/fetch_news.py` collects headlines from official lab blogs, reputable press (via Google News
   search) and Hacker News for the last 72 hours.
4. Claude screens, reads the finalists in full from arXiv, selects with the rubric in `RUNBOOK.md`
   (importance + diversity), writes the summaries, and `pipeline/assemble.py` + `pipeline/validate.py`
   enforce the format, word counts, tag taxonomy, time windows and de-duplication.
5. `pipeline/publish.py` pushes to `master` and waits until GitHub Pages serves the new digest.

**Windows:** papers announced in the last 72 hours (Saturday: best of the past 7 days); news from the last
72 hours. Nothing is repeated within 7 days.

## Vision

One edition a week, dated on a Sunday, on **one person** (or a few who spoke together), in up to 1,500 words: *Evidence*
(each point: what happened, then what it implies), *Vision* (where it leads), *Why it matters*, *Reasons for doubt* and
*Get started* (three concrete steps). Runbook: [`RUNBOOK_VISION.md`](RUNBOOK_VISION.md), written for a Claude Sonnet run.

- **Sources** (`config/vision.json`): podcasts, talks, transcripts, essays, blogs and company research. `python3
  pipeline/fetch_vision.py list --date D` prints everything their feeds published in the week, `read URL` saves whole
  pages. New finds go into `data/vision/pool.json`; an item leaves it after 30 days and is used once.
- **Selection** (`pipeline/vision.py`, no AI usage): importance out of 100 = fame and position 40, strength of the vision
  25, lasting skill 20, evidence 15. People need a combined fame and position of at least 6 of 10. Diversity only breaks
  near ties: repeating a recent person, field, theme or organisation costs up to 12 points. Several works by one person
  become one candidate. The scores stay out of the page: `select` prints them.
- **X** is read for the picked people only, after the pick (`fetch_vision.py x HANDLE --date D`): it
  counts first and reads at most the top 5 posts of the last 30 days, at most $0.06 a person ($0.12 for one who posts a lot). It needs a read-only token as a network secret for `api.x.com`; without one, write-ups are used.
- **Editions** are in `data/vision/editions/DATE.json`. The four of December 2026 were back-filled on December 27.

The automatic **Week in review** (`pipeline/week_review.py`, no AI usage) is a separate page in every tab
(`#/<tab>/week/<id>`).

## Customize

- Tags and news categories: `config/taxonomy.json`
- Feeds, search queries, arXiv categories: `config/sources.json`
- Notable researchers/labs (a tiebreaker signal): `config/notable.json`
- Selection and writing rules: `RUNBOOK.md` (digests), `RUNBOOK_VISION.md` (Vision; its two test readers: `RUNBOOK_VISION_READER.md`, `RUNBOOK_VISION_NEWCOMER.md`)
- Vision's people, sources, weights and freshness window: `config/vision.json`

## Run locally

```bash
pip install beautifulsoup4
python3 pipeline/fetch_papers.py --date 2026-11-02   # needs ALPHAXIV_API_KEY for the Hot feed
python3 pipeline/fetch_news.py --date 2026-11-02
python3 pipeline/build_index.py                      # regenerate index and page data
python3 -m http.server   # then open http://localhost:8000
```
