"""Find and read the Vision page's sources without any AI usage (RUNBOOK_VISION.md, steps 1 to 3).

    python3 pipeline/fetch_vision.py list --date D [--days 7]     what the sources and the people published before D
    python3 pipeline/fetch_vision.py read URL [URL ...]           whole pages as plain text -> work/vision/text/
    python3 pipeline/fetch_vision.py x HANDLE [HANDLE ...] --date D        the picked people's top X posts of the month

`list` reads every feed in config/vision.json and, for the best-known people, Google News headlines about interviews,
talks and essays. It prints one dated line an item, marks what the pool already has, and names what must be opened by
hand (sources without a feed, feeds that failed). `read` never cuts a page (and adds the subtitle file that a page links
to as its transcript): read the files it writes in parts.
`x` is for the people already picked, never for finding. It reads at most X_TOP posts a person, all from the 30 days before
D: the most liked ones, of which up to X_LINKS places go first to posts that link to a page outside X (often the
person's essay or talk; links are printed in full). Answers, reposts and the later parts of a thread are left out. X
charges $0.005 for every post it returns, at least X_PAGE a search if there are so many, but only $0.01 for a count of
any size. So it counts first ($0.01, and that is all for somebody who has not posted); if there are more than X_PAGE
posts it counts again with a floor of likes until 5 to 10 are left, since X's own "relevancy" order gives only the last
few days of somebody who posts a lot. That is $0.06 a person at most, $0.12 for one who posts a lot. A second call for
the same edition reads the saved file. The token is a network secret of the cloud environment for api.x.com: it is never
in the repo.
D is the edition's Sunday; the days before it count, D itself does not.
"""
import argparse
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA, ET, ROOT, config, http_get, load_json, parse_date  # noqa: E402
from fetch_news import parse_feed  # noqa: E402
from fetch_page import captions, pdf_text, whole  # noqa: E402

C = config("vision")
TEXT = ROOT / "work" / "vision" / "text"
KNOWN = 8                    # position + fame from which a person is looked up by name
X_TOP, X_LINKS = 5, 2        # posts read per person and edition; places that posts with a link outside X get first
X_PAGE, X_COUNTS = 10, 6     # the smallest page X's search gives; the most counts to find the floor of likes
TALK = re.compile(r"\b(interview|podcast|keynote|lecture|essay|talks?|speech|transcript|conversation|fireside|q&a|sits down|in depth)\b", re.I)


def feed(url):
    return parse_feed(http_get(url, timeout=30, retries=3))


def reason(e):
    """Why a request failed, without the address (http_get puts it first)."""
    return re.sub(r"^GET failed \S+ ", "", str(e))[:160]


def attempt(job):
    """(the job's name, its items or None, why it failed)"""
    name, url = job
    try:
        return name, feed(url), None
    except Exception as e:  # noqa: BLE001  (one dead feed must never stop the others)
        return name, None, reason(e)


def clean(url):
    return re.sub(r"[?&]utm_[^#]*", "", url or "")


def same(url):
    """What two addresses of one page share: www., a slash at the end and Lex Fridman's -transcript do not count."""
    return re.sub(r"^https?://(www\.)?|(-transcript)?/?$", "", clean(url).lower())


def day(t):
    """The date that the page shows: New York's, unless the feed gives a date without a time (midnight)."""
    return t.date() if (t.hour, t.minute, t.second) == (0, 0, 0) else t.astimezone(ET).date()


def listing(d, days):
    first, last = d - dt.timedelta(days=days), d - dt.timedelta(days=1)
    inside = lambda it: it["time"] and first <= day(it["time"]) <= last
    pool = {same(i["url"]) for i in (load_json(DATA / "vision" / "pool.json") or {"items": []})["items"]}
    urls = lambda s: [s["feed"]] if isinstance(s.get("feed"), str) else s.get("feed", [])
    # a source's second page is asked for after everybody's first: The Singju Post cuts connections that come together
    feeds = [(s["name"], u) for k in range(max(len(urls(s)) for s in C["sources"])) for s in C["sources"] for u in urls(s)[k:k + 1]]
    who = {p["name"]: p for p in C["people"].values() if p["position"] + p["fame"] >= KNOWN}
    ask = lambda n: urllib.parse.quote(f'"{n}" (interview OR podcast OR keynote OR lecture OR essay) after:{first - dt.timedelta(days=1)} before:{d}')
    news = [(n, f"https://news.google.com/rss/search?q={ask(n)}&hl=en-US&gl=US&ceid=US:en") for n in who]
    with ThreadPoolExecutor(16) as ex:
        done = list(ex.map(attempt, feeds + news))
    got, heads = [(n, items or None, why or "no entries") for n, items, why in done[:len(feeds)]], done[len(feeds):]

    print(f"PUBLISHED {first} to {last}")
    failed = [f"{n} | {u} | {why}" for (n, items, why), (_, u) in zip(got, feeds) if items is None]
    for s in C["sources"]:
        seen = set()
        for n, items, _ in got:
            for it in items or []:
                url = clean(it["url"])
                if n != s["name"] or not inside(it) or it["title"] in seen or "/shorts/" in url:
                    continue
                seen.add(it["title"])
                print(f"{day(it['time'])} | {n.split(' (')[0]} | {it['title']} | {url or 'no page: search the title'}{' | IN THE POOL' if url and same(url) in pool else ''}")
    print("\nHEADLINES ABOUT PEOPLE (find the original talk, interview or essay)")
    for n, items, _ in heads:
        rows = [it for it in items or [] if inside(it) and re.search(rf"\b{re.escape(n.split()[-1])}\b", it["title"], re.I)]
        # five a person: those that name a talk and the whole name first, then in Google's order (the most relevant first)
        rows.sort(key=lambda it: -bool(TALK.search(it["title"])) - (n.lower() in it["title"].lower()))
        for it in sorted(rows[:5], key=lambda x: x["time"]):
            print(f"{day(it['time'])} | {n} | {' '.join(it['title'].split())[:200]}")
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


def page_text(url):
    """The whole text of a web page (with the subtitle file that it links to as its transcript), a PDF or a subtitle file."""
    page = "%PDF" if url.lower().split("?")[0].endswith(".pdf") else http_get(url, headers={"Accept": "text/html"}, timeout=60, retries=2)
    if page.startswith("%PDF"):
        text = pdf_text(url, 0, paragraphs=True)
        if not text:
            raise ValueError("not a PDF")
        return text
    if page.lstrip("\ufeff").startswith("WEBVTT") or re.search(r"\.(vtt|srt)(\?|$)", url):
        return captions(page)
    text, linked = whole(page), re.search(r'href="(https?://[^"]+\.(?:vtt|srt)(?:\?[^"]*)?)"', page)
    if linked:
        file = html.unescape(linked[1])
        text += f"\n\nTRANSCRIPT {file}\n{captions(http_get(file, timeout=60, retries=2))}"
    return text


def read(urls):
    TEXT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for url in urls:
        try:
            text = page_text(url)
        except Exception as e:  # noqa: BLE001
            bad += 1
            print(f"UNAVAILABLE {url}: {reason(e)}")
            continue
        f = TEXT / (re.sub(r"[^a-z0-9]+", "-", re.sub(r"^https?://(www\.)?", "", url.lower())).strip("-")[:150] + ".txt")
        f.write_text(f"{url}\n{text}\n", encoding="utf-8")
        lines = [url] + text.split("\n")
        # the last whole sentences: what follows them is links to other pages
        ends = [k for k, line in enumerate(lines) if re.search(r"[.!…][\"'”’)\]]*$", line)][-3:] or [len(lines) - 1]
        print(f"{f.relative_to(ROOT)}: {len(text.split())} words, {len(lines)} lines\n  starts: {lines[1][:160]}\n"
              f"  ends:   (line {ends[-1] + 1}) {' / '.join(lines[k] for k in ends)[-400:]}")
    return 1 if bad else 0


def x_get(path, **query):
    """One call to the X API. The proxy replaces the placeholder with the token saved as a network secret."""
    url = f"https://api.x.com/2/{path}?{urllib.parse.urlencode(query)}"
    time.sleep(1)   # X allows one full-archive request a second
    return json.loads(http_get(url, headers={"Authorization": "Bearer network-secret"}, timeout=30, retries=2))


def x_links(t):
    """The post's short links with the addresses they stand for."""
    urls = ((t.get("note_tweet") or {}).get("entities") or {}).get("urls", []) + (t.get("entities") or {}).get("urls", [])
    return {u["url"]: u.get("unwound_url") or u.get("expanded_url") or u["url"] for u in urls}


def x_text(t):
    """A post's whole text with its links in full."""
    text = (t.get("note_tweet") or {}).get("text") or t["text"]
    for short, full in x_links(t).items():
        text = text.replace(short, full)
    return html.unescape(text)


def x_top(posts):
    """The X_TOP most liked posts; the X_LINKS most liked ones with a link outside X have their places first."""
    outside = lambda t: any(not re.match(r"https?://([\w-]+\.)?(x|twitter|t)\.(com|co)(/|$)", u) for u in x_links(t).values())
    posts = sorted(posts, key=lambda t: -t["public_metrics"]["like_count"])
    first = [t for t in posts if outside(t)][:X_LINKS]
    return first + [t for t in posts if t not in first][:X_TOP - len(first)]


def x_posts(handle, d):
    """The person's top posts of the window, without reposts and answers; counts come first."""
    span = {"start_time": f"{d - dt.timedelta(days=C['window_days'])}T00:00:00Z", "end_time": f"{d}T00:00:00Z"}
    query = f"from:{handle} -is:retweet -is:reply"
    count = lambda q: x_get("tweets/counts/all", query=q, granularity="day", **span)
    got = count(query)
    total, days = got["meta"]["total_tweet_count"], [b["start"][:10] for b in got["data"] if b["tweet_count"]]
    spent, posts = 0.01, []
    if total > X_PAGE:
        low, high, floor = 1, None, 1000
        for _ in range(X_COUNTS):
            n = count(f"{query} min_likes:{floor}")["meta"]["total_tweet_count"]
            spent += 0.01
            if n >= X_TOP:
                low = floor
            else:
                high = floor
            if X_TOP <= n <= X_PAGE:
                break
            floor = round((low * high) ** 0.5) if high else floor * 8
        query += f" min_likes:{low}"
    if total:
        posts = x_get("tweets/search/all", query=query, max_results=X_PAGE, sort_order="relevancy", **span,
                      **{"tweet.fields": "created_at,note_tweet,public_metrics,entities"}).get("data", [])
        spent += 0.005 * len(posts)
    top = x_top(posts)
    lines = [f"@{handle}: {total} own posts in {C['window_days']} days" + (f", the last on {max(days)}" if days else "")
             + f"; top {len(top)} read, about ${spent:.2f}"]
    for t in sorted(top, key=lambda t: int(t["id"])):
        lines.append(f"\n{t['created_at'][:16]} | https://x.com/{handle}/status/{t['id']} | {t['public_metrics']['like_count']} likes\n{x_text(t)}")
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
                why = reason(e)
                print(f"UNAVAILABLE @{handle}: {why}\n  " + ("no working X token in this environment" if re.search(r"HTTP Error 40[123]|Tunnel", why) else "X did not answer as expected")
                      + ": use write-ups that quote the posts and set read to reported")
                continue
        print(f"{f.relative_to(ROOT)}\n  " + "\n  ".join(f.read_text(encoding="utf-8").split("\n")[:1]))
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
