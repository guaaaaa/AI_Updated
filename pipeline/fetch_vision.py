"""Find and read the Vision page's sources without any AI usage (RUNBOOK_VISION.md, steps 1 to 3).

    python3 pipeline/fetch_vision.py list --date D [--days 7]     what the sources and the people published before D
    python3 pipeline/fetch_vision.py read URL [URL ...]           whole pages as plain text -> work/vision/text/
    python3 pipeline/fetch_vision.py x HANDLE [HANDLE ...] --date D     the picked people's own X posts -> work/vision/text/

`list` reads every feed in config/vision.json and, for the best-known people, Google News headlines about interviews,
talks and essays. It prints one dated line an item, marks what the pool already has, and names what must be opened by
hand (sources without a feed, feeds that failed). `read` never cuts a page: read the files it writes in parts.
`x` is for the people already picked, never for finding: X charges for every post read ($0.005) and account ($0.01), so it
reads at most X_MAX posts a person, and a second call for the same edition reads the saved file. The token is a network
secret of the cloud environment for api.x.com: it is never in the repo.
D is the edition's Sunday; the days before it count, D itself does not.
"""
import argparse
import datetime as dt
import json
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA, ROOT, config, http_get, load_json, parse_date  # noqa: E402
from fetch_news import parse_feed  # noqa: E402
from fetch_page import pdf_text, readable  # noqa: E402

C = config("vision")
TEXT = ROOT / "work" / "vision" / "text"
KNOWN = 8                    # position + fame from which a person is looked up by name
X_MAX = 100                  # posts read per person and edition ($0.50 at most)
WHOLE = 10 ** 9              # (words: no cut)


def feed(url):
    return parse_feed(http_get(url, timeout=30, retries=2))


def attempt(job):
    """(the job's name, its items or None, why it failed)"""
    name, url = job
    try:
        return name, feed(url), None
    except Exception as e:  # noqa: BLE001  (one dead feed must never stop the others)
        return name, None, str(e)[-120:]


def clean(url):
    return re.sub(r"[?&]utm_[^#]*", "", url or "")


def listing(d, days):
    first, last = d - dt.timedelta(days=days), d - dt.timedelta(days=1)
    inside = lambda it: it["time"] and first <= it["time"].date() <= last
    pool = {clean(i["url"]) for i in (load_json(DATA / "vision" / "pool.json") or {"items": []})["items"]}
    feeds = [(s["name"], u) for s in C["sources"] for u in ([s["feed"]] if isinstance(s.get("feed"), str) else s.get("feed", []))]
    who = {p["name"]: p for p in C["people"].values() if p["position"] + p["fame"] >= KNOWN}
    ask = lambda n: urllib.parse.quote(f'"{n}" (interview OR podcast OR keynote OR lecture OR essay) after:{first - dt.timedelta(days=1)} before:{d}')
    news = [(n, f"https://news.google.com/rss/search?q={ask(n)}&hl=en-US&gl=US&ceid=US:en") for n in who]
    with ThreadPoolExecutor(12) as ex:
        got, heads = list(ex.map(attempt, feeds)), list(ex.map(attempt, news))

    print(f"PUBLISHED {first} to {last}")
    failed = [f"{n} ({why})" for n, items, why in got if items is None]
    for s in C["sources"]:
        seen = set()
        for n, items, _ in got:
            for it in items or []:
                url = clean(it["url"])
                if n != s["name"] or not inside(it) or it["title"] in seen or "/shorts/" in url:
                    continue
                seen.add(it["title"])
                print(f"{it['time'].date()} | {n.split(' (')[0]} | {it['title']} | {url or 'no page: search the title'}{' | IN THE POOL' if url in pool else ''}")
    print("\nHEADLINES ABOUT PEOPLE (find the original talk, interview or essay)")
    for n, items, _ in heads:
        rows = [it for it in items or [] if inside(it) and re.search(rf"\b{re.escape(n.split()[-1])}\b", it["title"], re.I)]
        for it in sorted(rows, key=lambda x: x["time"])[:5]:
            print(f"{it['time'].date()} | {n} | {it['title']}")
    lost = [n for n, items, _ in heads if items is None]
    print("\nOPEN BY HAND (no feed)")
    for s in C["sources"]:
        if not s.get("feed"):
            print(f"{s['name']} | {s['find']} | {s.get('read', '')}")
    if failed:
        print("\nFAILED FEEDS (open their `find` page instead)\n" + "\n".join(failed))
    if lost:
        print(f"\nNO HEADLINES FOR {len(lost)} people (Google News failed): {', '.join(lost)}")
    return 1 if len(failed) > len(feeds) / 2 else 0


def read(urls):
    TEXT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for url in urls:
        try:
            text = pdf_text(url, WHOLE) if url.lower().split("?")[0].endswith(".pdf") else None
            text = text or readable(http_get(url, headers={"Accept": "text/html"}, timeout=60, retries=2), WHOLE)
        except Exception as e:  # noqa: BLE001
            bad += 1
            print(f"UNAVAILABLE {url}: {str(e)[-160:]}")
            continue
        f = TEXT / (re.sub(r"[^a-z0-9]+", "-", re.sub(r"^https?://(www\.)?", "", url.lower())).strip("-")[:80] + ".txt")
        f.write_text(f"{url}\n{text}\n", encoding="utf-8")
        lines = text.split("\n")
        print(f"{f.relative_to(ROOT)}: {len(text.split())} words, {len(lines) + 1} lines\n  starts: {lines[0][:160]}\n  ends:   {lines[-1][-160:]}")
    return 1 if bad else 0


def x_get(path, **query):
    """One call to the X API. The proxy replaces the placeholder with the token saved as a network secret."""
    url = f"https://api.x.com/2/{path}?{urllib.parse.urlencode(query)}"
    return json.loads(http_get(url, headers={"Authorization": "Bearer network-secret"}, timeout=30, retries=2))


def x_posts(handle, d):
    """The person's own posts and threads of the window, oldest first, without reposts and answers to others."""
    user = x_get(f"users/by/username/{handle}", **{"user.fields": "description"})["data"]
    first = d - dt.timedelta(days=C["window_days"])
    got = x_get(f"users/{user['id']}/tweets", max_results=X_MAX, exclude="retweets", start_time=f"{first}T00:00:00Z", end_time=f"{d}T00:00:00Z",
                **{"tweet.fields": "created_at,note_tweet,in_reply_to_user_id,public_metrics"}).get("data", [])
    own = [t for t in got if t.get("in_reply_to_user_id") in (None, user["id"])]
    lines = [f"@{handle}: {user['name']}. {' '.join(user.get('description', '').split())}",
             f"{len(own)} own posts from {first} to {d - dt.timedelta(days=1)} (of {len(got)} read{', the newest only' if len(got) >= X_MAX else ''})"]
    for t in sorted(own, key=lambda t: t["created_at"]):
        text = (t.get("note_tweet") or {}).get("text") or t["text"]
        lines.append(f"\n{t['created_at'][:16]} | https://x.com/{handle}/status/{t['id']} | {t['public_metrics']['like_count']} likes\n{text}")
    return "\n".join(lines) + "\n"


def x(handles, d):
    TEXT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for handle in (h.lstrip("@") for h in handles):
        f = TEXT / f"x-{handle.lower()}-{d}.txt"
        if not f.exists():
            try:
                f.write_text(x_posts(handle, d), encoding="utf-8")
            except Exception as e:  # noqa: BLE001
                bad += 1
                why = str(e)[-160:]
                print(f"UNAVAILABLE @{handle}: {why}\n  " + ("no working X token in this environment" if re.search(r"HTTP Error 40[123]|Tunnel", why) else "X did not answer as expected")
                      + ": use write-ups that quote the posts and set read to reported")
                continue
        print(f"{f.relative_to(ROOT)}\n  " + "\n  ".join(f.read_text(encoding="utf-8").split("\n")[:2]))
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="command", required=True)
    p = sub.add_parser("list")
    p.add_argument("--date", required=True, type=parse_date)
    p.add_argument("--days", type=int, default=7)
    sub.add_parser("read").add_argument("urls", nargs="+")
    p = sub.add_parser("x")
    p.add_argument("handles", nargs="+")
    p.add_argument("--date", required=True, type=parse_date)
    a = ap.parse_args()
    if a.command == "list":
        sys.exit(listing(a.date, a.days))
    sys.exit(read(a.urls) if a.command == "read" else x(a.handles, a.date))


if __name__ == "__main__":
    main()
