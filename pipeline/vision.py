"""The Vision page's weekly edition: keep the pool of fresh talks, essays and posts, pick the person, publish.
No AI usage here: the run (RUNBOOK_VISION.md) finds and scores the items and writes the text; this script applies the
rules in config/vision.json, so the same scores always give the same picks.

    python3 pipeline/vision.py add FILE.json --date D     add this week's finds to the pool, drop the stale ones
    python3 pipeline/vision.py select --date D            rank the pool and pick -> work/vision/pick_D.json
    python3 pipeline/vision.py count --date D             words in each part of work/vision/write_D.json, and its errors
    python3 pipeline/vision.py build --date D             work/vision/write_D.json + the picks -> the edition
    python3 pipeline/vision.py validate --date D          check a published edition

D is the edition's Sunday. An item belongs to D's window if it came out in the 30 days before D (D itself is excluded:
the edition is made that morning). An item leaves the pool when it turns stale, and is never used twice.
Files: data/vision/pool.json (the live pool), data/vision/editions/D.json, data/vision/index.json (generated).
"""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CONFIG, DATA, ROOT, UTC, load_json, parse_date  # noqa: E402

C = json.loads((CONFIG / "vision.json").read_text(encoding="utf-8"))
BASE = DATA / "vision"
POOL, EDITIONS, WORK = BASE / "pool.json", BASE / "editions", ROOT / "work" / "vision"
KINDS = {"interview", "talk", "essay", "report", "post"}
READ = {"full", "partial", "reported"}          # reported: read only as others quote it (X posts)
ITEM_SCORES = ("vision", "evidence", "skill")      # scored once an item; position and fame once a person
STAGES = ("idea", "asking", "finding", "making", "checking", "handing over", "learning", "long view")
VIEWS = ("person", "system", "direction")
UNCHANGED = {"same as elsewhere", "not in the source"}
EVIDENCE = {"opinion", "fact", "practice"}      # what they think, what they report, what they do


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def window(d):
    return (d - dt.timedelta(days=C["window_days"])).isoformat(), (d - dt.timedelta(days=1)).isoformat()


def editions_before(d):
    """Earlier editions, newest first."""
    fs = sorted((f for f in EDITIONS.glob("*.json") if f.stem < d.isoformat()), reverse=True)
    return [json.loads(f.read_text(encoding="utf-8")) for f in fs]


# ---------------------------------------------------------------- the pool
def problems_of(it, d):
    bad, (first, last) = [], window(d)
    for k in ("id", "published", "outlet", "title", "url", "kind", "people", "domain", "theme", "scores", "gist"):
        if not it.get(k):
            bad.append(f"no {k}")
    if bad:
        return bad
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", it["published"]):
        bad.append("published must be YYYY-MM-DD (leave out an item whose date is unknown)")
    elif not first <= it["published"] <= last:
        bad.append(f"published {it['published']} is outside {first}..{last}")
    if not it["url"].startswith("https://"):
        bad.append("url must be https")
    if it["kind"] not in KINDS:
        bad.append(f"kind {it['kind']} not in {sorted(KINDS)}")
    if it.get("read", "full") not in READ:
        bad.append(f"read {it['read']} not in {sorted(READ)}")
    if it["domain"] not in C["domains"]:
        bad.append(f"domain {it['domain']} not in config/vision.json")
    bad += [f"person {p} not in config/vision.json (add them with position and fame)" for p in it["people"] if p not in C["people"]]
    for k in ITEM_SCORES:
        if not isinstance(it["scores"].get(k), int) or not 0 <= it["scores"][k] <= 5:
            bad.append(f"score {k} must be a whole number 0-5")
    return bad


def add(d, path):
    pool = load_json(POOL, {"items": []})["items"]
    ids, urls = {x["id"] for x in pool}, {x["url"] for x in pool}
    for e in editions_before(d):                 # (an item that already ran and has left the pool)
        urls |= {s["url"] for p in e["picks"] for s in p["sources"]}
    added, failed = 0, False
    for it in json.loads(Path(path).read_text(encoding="utf-8")):
        bad = problems_of(it, d)
        if bad:
            failed = True
            print(f"REJECTED {it.get('id')}: {'; '.join(bad)}")
        elif it["id"] in ids or it["url"] in urls:
            print(f"already known: {it['id']}")
        else:
            pool.append({**it, "read": it.get("read", "full"), "added": d.isoformat()})
            ids.add(it["id"])
            urls.add(it["url"])
            added += 1
    first = window(d)[0]
    stale = [x["id"] for x in pool if x["published"] < first]
    pool = sorted((x for x in pool if x["published"] >= first), key=lambda x: (x["published"], x["id"]))
    save(POOL, {"date": d.isoformat(), "items": pool})
    print(f"pool {d}: +{added} new, -{len(stale)} stale ({', '.join(stale) or 'none'}), {len(pool)} in all, "
          f"{sum(1 for x in pool if x.get('used'))} already used")
    return 1 if failed else 0


# ---------------------------------------------------------------- importance first, then diversity
def groups_of(pool, d):
    """Items by the same person become one candidate: the main item first, then those that add most to it."""
    out = []
    for it in sorted((x for x in pool if x["published"] <= window(d)[1] and not x.get("used")), key=lambda x: x["published"]):
        mine = [g for g in out if set(g["people"]) & set(it["people"])]
        g = {"people": sorted({p for x in [*mine, it] for p in x["people"]}), "items": [i for x in mine for i in x["items"]] + [it]}
        out = [x for x in out if x not in mine] + [g]
    W, B = C["weights"], C["merge_bonus"]
    known = lambda p: C["people"][p]["position"] + C["people"][p]["fame"]
    own = lambda i: sum(W[k] * i["scores"][k] for k in ITEM_SCORES)
    for g in out:
        # the main item: the strongest one that can be read whole, by its own scores and its best-known speaker
        g["items"].sort(key=lambda i: (i["read"] == "full", own(i) + 4 * max(map(known, i["people"])), i["published"]), reverse=True)
        g["people"] = sorted(g["items"][0]["people"], key=known, reverse=True)
        # what goes with it must be readable (a post may be known through quotes)
        g["items"] = [i for n, i in enumerate(g["items"]) if not n or set(i["people"]) & set(g["people"]) and i["read"] != "partial"][:C["max_sources"]]
        main, who = g["items"][0], C["people"][g["people"][0]]
        s = {"position": who["position"], "fame": who["fame"], **{k: max(i["scores"][k] for i in g["items"]) for k in ITEM_SCORES}}
        g.update(id=main["id"], domain=main["domain"], org=who["org"], themes=sorted({i["theme"] for i in g["items"]}), scores=s,
                 importance=min(100, sum(W[k] * s[k] for k in W) + min(B["max"], B["each"] * (len(g["items"]) - 1))))
    return out


def choose(cands, before):
    """The highest importance wins, less a small cost for repeating what the last editions showed. The cost is capped, so
    a candidate that is more than `cap` points more important always wins, whatever it repeats."""
    V = C["diversity"]
    recent = lambda what: [p for e in before[:V[f"{what}_recent_editions"]] for p in e["picks"]]
    fields = {p["domain"] for p in recent("field")}
    themes = {t for p in recent("theme") for t in p.get("themes", [])}
    orgs = {p.get("org") for p in recent("org")} - {"Independent"}
    people = {q["id"] for p in recent("person") for q in p["people"]}
    left = []
    for g in cands:
        s = g["scores"]
        cost = [(name, V[key]) for name, key, hit in (
            ("field shown recently", "field_recent", g["domain"] in fields), ("theme shown recently", "theme_recent", set(g["themes"]) & themes),
            ("organisation shown last week", "org_recent", g["org"] in orgs), ("person shown recently", "person_recent", set(g["people"]) & people)) if hit]
        g["cost"], g["why_cost"] = min(V["cap"], sum(c for _, c in cost)), [t for t, _ in cost]
        g["score"] = g["importance"] - g["cost"]
        if s["position"] + s["fame"] < C["person_floor"]:
            g["outcome"] = "Below the bar for fame and position"
        elif g["importance"] < C["bar"]:
            g["outcome"] = "Below the bar for importance"
        else:
            g["outcome"] = "Ranked lower" + (f": {', '.join(g['why_cost'])}" if g["why_cost"] else "")
            left.append(g)
    left.sort(key=lambda g: (g["score"], g["importance"], g["items"][0]["published"]), reverse=True)
    for g in left[:C["picks"]]:
        g["outcome"] = "Picked"
    return left[:C["picks"]]


def select(d):
    pool = load_json(POOL, {"items": []})["items"]
    cands = groups_of(pool, d)
    picks = choose(cands, editions_before(d))
    order = picks + sorted((g for g in cands if g not in picks), key=lambda g: -g["score"])
    rows = [{"id": g["id"], "name": " and ".join(C["people"][p]["name"] for p in g["people"][:2]), "title": g["items"][0]["title"],
             "domain": g["domain"], "importance": g["importance"], "scores": g["scores"], "cost": g.get("cost", 0),
             "outcome": g["outcome"]} for g in order]
    save(WORK / f"pick_{d}.json", {"date": d.isoformat(), "picks": picks, "ranking": rows})
    print(f"{d}: {len(cands)} candidates from {len(pool)} items")
    for g, r in zip(order, rows):
        s = r["scores"]
        print(f"  {r['importance']:3d} -{r['cost']:2d}  {r['id']:26s} {r['name'][:34]:34s} pos {s['position']} fame {s['fame']} "
              f"vis {s['vision']} evi {s['evidence']} skill {s['skill']}  {r['outcome']}")
        if g in picks:
            for i in g["items"]:
                print(f"            {i['published']} {i['outlet']}: {i['url']} ({i['read']})")
    return 0


# ---------------------------------------------------------------- the edition
CITE = r"\[(\d+(?:, ?\d+)*)\]"


def parts(p):
    """The reader's text, part by part."""
    return {"opening": [p["title"], p["gist"]],
            "evidence": [t for x in p["evidence"] for t in (x["label"], x["what"], x["implies"])],
            "vision": [t for x in p["vision"] for t in (x["title"], x["text"])],
            "why": [t for x in p["why"] for t in (x["title"], x["text"])],
            "doubt": [p["doubt"]],
            "start": [t for x in p["start"] for t in (x["title"], x["text"])]}


def words(texts):
    return len(re.sub(CITE, "", " ".join(texts)).split())


def total(p):
    return sum(words(t) for t in parts(p).values())


def cites(texts):
    return {int(r) for t in texts for m in re.findall(CITE, t) for r in m.split(",")}


def check(e):
    bad = []
    if not 1 <= len(e["picks"]) <= C["picks"]:
        bad.append(f"{len(e['picks'])} picks (1-{C['picks']})")
    if not 4 <= len(e.get("headline", "").split()) <= 24:
        bad.append("headline: 4-24 words")
    for p in e["picks"]:
        w, n, text = p["id"], len(p["sources"]), parts(p)
        if not C["min_words"] <= total(p) <= C["max_words"]:
            bad.append(f"{w}: {total(p)} words ({C['min_words']}-{C['max_words']})")
        for key, low, high in (("evidence", 6, 12), ("vision", 3, 4), ("why", 2, 3), ("start", 3, 3)):
            if not low <= len(p[key]) <= high:
                bad.append(f"{w}: {len(p[key])} in {key} ({low}-{high})")
        for x in p["evidence"]:
            if x["kind"] not in EVIDENCE:
                bad.append(f"{w}: evidence kinds are {sorted(EVIDENCE)}")
            if not cites([x["what"]]):
                bad.append(f"{w}: evidence without a source: {x['label']}")
            if len(x["label"].split()) > 18:
                bad.append(f"{w}: label over 18 words: {x['label']}")
        every = [t for ts in text.values() for t in ts]
        if any(not t.strip() for t in every):
            bad.append(f"{w}: an empty text")
        cited, listed = cites(every), set(range(1, n + 1))
        if cited - listed:
            bad.append(f"{w}: cites a source that is not listed: {sorted(cited - listed)}")
        if listed - cited:
            bad.append(f"{w}: never cites source {sorted(listed - cited)}")
        for rx, what in ((r"—", "em dash"), (r"\*\*|<[a-z/]", "markup")):
            bad += [f"{w}: {what}: {t[:60]}" for t in every if re.search(rx, t)]
        for s in p["sources"]:
            if s.get("read") not in READ:
                bad.append(f"{w}: source {s['title'][:40]}: read must be one of {sorted(READ)}")
            if not s["url"].startswith("https://") or not s["published"] < e["date"]:
                bad.append(f"{w}: source {s['title'][:40]} is not https or not from before the edition")
    return bad


def spread(p):
    """Does the evidence look at the person, the system and the direction, and cover every stage of the work that
    changed? (`views` and `stages` in the written text; never published.)"""
    st, vw, n, bad = p.get("stages") or {}, p.get("views") or {}, len(p["evidence"]), []
    bad += [f"views: {k} needs at least three evidence points" for k in VIEWS if len(vw.get(k) or []) < 3]
    if sorted(i for k in VIEWS for i in vw.get(k) or []) != list(range(1, n + 1)):
        bad.append("views: each evidence point must stand there exactly once")
    for k in STAGES:
        v = st.get(k)
        if isinstance(v, list) and v and all(isinstance(i, int) and 1 <= i <= n for i in v):
            continue
        if v not in UNCHANGED or k == "long view":
            bad.append(f"stages: {k} needs the numbers of its evidence points" + ("" if k == "long view" else f", or one of {sorted(UNCHANGED)}"))
    return bad


def edition(d):
    """The edition as the picks and the written text make it."""
    sel, text = load_json(WORK / f"pick_{d}.json"), load_json(WORK / f"write_{d}.json")
    if not sel or not text:
        raise SystemExit("run select, then write work/vision/write_<date>.json")
    by_id, picks = {p["id"]: p for p in text["picks"]}, []
    for g in sel["picks"]:
        t = by_id.get(g["id"])
        if not t:
            raise SystemExit(f"write_{d}.json has no text for {g['id']}")
        srcs = [{k: i[k] for k in ("title", "outlet", "url", "published", "kind", "read")} for i in g["items"]] + t.get("more_sources", [])
        for s, r in zip(srcs, t.get("read", [])):    # (how much was read can only be known once the text is written)
            s["read"] = r
        picks.append({"id": g["id"], "people": [{"id": p, "name": C["people"][p]["name"], "role": C["people"][p]["role"]} for p in g["people"]],
                      "org": g["org"], "domain": g["domain"], "field": C["domains"][g["domain"]], "themes": g["themes"],
                      **{k: t[k] for k in ("title", "gist", "evidence", "vision", "why", "doubt", "start")}, "sources": srcs})
    first, last = window(d)
    return sel, {"date": d.isoformat(), "window": {"start": first, "end": last}, "headline": text["headline"],
                 "generated_at": dt.datetime.now(UTC).isoformat(timespec="seconds"), "backfill": bool(text.get("backfill")), "picks": picks}


def report(e, extra=()):
    for p in e["picks"]:
        print(f"  {p['id']}: {total(p)} words ({', '.join(f'{k} {words(t)}' for k, t in parts(p).items())})")
    bad = check(e) + list(extra)
    print("\n".join(f"ERROR {b}" for b in bad) or "  no errors")
    return 1 if bad else 0


def count(d):
    e = edition(d)[1]
    return report(e, [b for p in load_json(WORK / f"write_{d}.json")["picks"] for b in spread(p)])


def build(d):
    sel, e = edition(d)
    if count(d):
        return 1
    save(EDITIONS / f"{d}.json", e)
    pool = load_json(POOL)
    used = {i["id"] for g in sel["picks"] for i in g["items"]}
    for it in pool["items"]:
        if it["id"] in used:
            it["used"] = d.isoformat()
    save(POOL, pool)
    index()
    print(f"OK {EDITIONS.relative_to(ROOT)}/{d}.json")
    return 0


def index():
    out = []
    for f in sorted(EDITIONS.glob("*.json"), reverse=True):
        e = json.loads(f.read_text(encoding="utf-8"))
        out.append({"date": e["date"], "headline": e["headline"], "people": [q["name"] for p in e["picks"] for q in p["people"]]})
    save(BASE / "index.json", {"editions": out})


def validate(d):
    e = load_json(EDITIONS / f"{d}.json")
    if not e:
        raise SystemExit(f"no edition {d}")
    bad = check(e)
    print("\n".join(f"ERROR {b}" for b in bad) or f"OK: edition {d}")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("command", choices=("add", "select", "count", "build", "validate"))
    ap.add_argument("file", nargs="?")
    ap.add_argument("--date", required=True, type=parse_date)
    a = ap.parse_args()
    if a.date.weekday() != 6:
        raise SystemExit(f"{a.date} is not a Sunday")
    if a.command == "add":
        if not a.file:
            raise SystemExit("add needs a file of new items")
        sys.exit(add(a.date, a.file))
    sys.exit({"select": select, "count": count, "build": build, "validate": validate}[a.command](a.date))


if __name__ == "__main__":
    main()
