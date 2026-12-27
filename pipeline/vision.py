"""The Vision page's weekly edition: keep the pool of fresh talks, essays and posts, pick up to 3 people, publish.
No AI usage here: the run (RUNBOOK_VISION.md) finds and scores the items and writes the text; this script applies the
rules in config/vision.json, so the same scores always give the same picks.

    python3 pipeline/vision.py add FILE.json --date D     add this week's finds to the pool, drop the stale ones
    python3 pipeline/vision.py select --date D            rank the pool and pick -> work/vision/pick_D.json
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
    for k in ("vision", "evidence", "skill"):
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
    """Items by the same people become one candidate (a talk and the post that goes with it)."""
    out = []
    for it in sorted((x for x in pool if x["published"] <= window(d)[1] and not x.get("used")), key=lambda x: x["published"]):
        g = next((g for g in out if set(g["people"]) & set(it["people"]) and g["domain"] == it["domain"]), None)
        if g:
            g["items"].append(it)
            g["people"] += [p for p in it["people"] if p not in g["people"]]
        else:
            out.append({"people": list(it["people"]), "domain": it["domain"], "items": [it]})
    W, B = C["weights"], C["merge_bonus"]
    for g in out:
        lead = max(g["people"], key=lambda p: C["people"][p]["position"] + C["people"][p]["fame"])
        who = C["people"][lead]
        s = {"position": who["position"], "fame": who["fame"],
             **{k: max(i["scores"][k] for i in g["items"]) for k in ("vision", "evidence", "skill")}}
        g.update(id=g["items"][0]["id"], lead=lead, org=who["org"], themes=sorted({i["theme"] for i in g["items"]}), scores=s,
                 importance=min(100, sum(W[k] * s[k] for k in W) + min(B["max"], B["each"] * (len(g["items"]) - 1))))
    return out


def choose(cands, before):
    """The most important candidate always leads. Each further slot goes to the highest importance less a small cost for
    repeating what the edition (or the last ones) already shows. The cost is capped, so a candidate that is more than
    `cap` points more important always wins, whatever it repeats."""
    V = C["diversity"]
    last = {p["domain"] for p in before[0]["picks"]} if before else set()
    recent = {q["id"] for e in before[:V["person_recent_editions"]] for p in e["picks"] for q in p["people"]}
    left, picks = [], []
    for g in cands:
        s = g["scores"]
        if s["position"] + s["fame"] < C["person_floor"]:
            g["outcome"] = "Below the bar for fame and position"
        elif g["importance"] < C["bar"]:
            g["outcome"] = "Below the bar for importance"
        else:
            left.append(g)
    while left and len(picks) < C["picks"]:
        for g in left:
            cost = []
            if picks:
                if any(p["domain"] == g["domain"] for p in picks):
                    cost.append(("same field as another pick", V["same_domain"]))
                if any(set(p["themes"]) & set(g["themes"]) for p in picks):
                    cost.append(("same theme as another pick", V["same_theme"]))
                if g["domain"] in last:
                    cost.append(("field shown last week", V["domain_last_edition"]))
                if set(g["people"]) & recent:
                    cost.append(("person shown recently", V["person_recent"]))
            g["cost"], g["why_cost"] = min(V["cap"], sum(c for _, c in cost)), [t for t, _ in cost]
            g["score"] = g["importance"] - g["cost"]
        best = max(left, key=lambda g: (g["score"], g["importance"], g["items"][-1]["published"]))
        best["outcome"] = "Picked"
        picks.append(best)
        left.remove(best)
        if V["one_per_org"]:
            for g in [g for g in left if g["org"] == best["org"] != "Independent"]:
                g["outcome"] = f"One pick per organisation ({g['org']})"
                left.remove(g)
    for g in left:
        g["outcome"] = "Ranked lower" + (f": {', '.join(g['why_cost'])}" if g["why_cost"] else "")
    return picks


def select(d):
    pool = load_json(POOL, {"items": []})["items"]
    cands = groups_of(pool, d)
    picks = choose(cands, editions_before(d))
    order = picks + sorted((g for g in cands if g not in picks), key=lambda g: -g["importance"])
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
def words(p):
    text = " ".join([p["title"], p["gist"]] + [e["text"] for e in p["evidence"]] + [p["lesson"], p["vision"], p["why"]]
                    + [f"{s['title']} {s['text']}" for s in p["start"]])
    return len(re.sub(r"\[\d+(?:, ?\d+)*\]", "", text).split())


def check(e):
    bad = []
    if not 1 <= len(e["picks"]) <= C["picks"]:
        bad.append(f"{len(e['picks'])} picks (1-{C['picks']})")
    if not 4 <= len(e.get("headline", "").split()) <= 24:
        bad.append("headline: 4-24 words")
    for p in e["picks"]:
        w, n = p["id"], len(p["sources"])
        if not C["min_words"] <= words(p) <= C["max_words"]:
            bad.append(f"{w}: {words(p)} words ({C['min_words']}-{C['max_words']})")
        if len(p["start"]) != 3:
            bad.append(f"{w}: exactly 3 ways to start")
        if not 3 <= len(p["evidence"]) <= 6:
            bad.append(f"{w}: 3-6 evidence points")
        if {x["kind"] for x in p["evidence"]} - EVIDENCE:
            bad.append(f"{w}: evidence kinds are {sorted(EVIDENCE)}")
        cited = set()
        for x in p["evidence"]:
            refs = [int(r) for m in re.findall(r"\[([\d, ]+)\]", x["text"]) for r in m.split(",")]
            cited |= set(refs)
            if not refs:
                bad.append(f"{w}: evidence without a source: {x['text'][:50]}")
        cited |= {int(r) for m in re.findall(r"\[([\d, ]+)\]", p["vision"] + p["why"] + p["lesson"]) for r in m.split(",")}
        if cited - set(range(1, n + 1)):
            bad.append(f"{w}: cites a source that is not listed: {sorted(cited - set(range(1, n + 1)))}")
        if set(range(1, n + 1)) - cited:
            bad.append(f"{w}: never cites source {sorted(set(range(1, n + 1)) - cited)}")
        text = json.dumps([p["evidence"], p["lesson"], p["vision"], p["why"], p["start"], p["title"]], ensure_ascii=False)
        for rx, what in ((r"—", "em dash"), (r"\*\*|<[a-z/]", "markup")):
            if re.search(rx, text):
                bad.append(f"{w}: {what}")
        for s in p["sources"]:
            if s.get("read") not in READ:
                bad.append(f"{w}: source {s['title'][:40]}: read must be one of {sorted(READ)}")
            if not s["url"].startswith("https://") or not s["published"] < e["date"]:
                bad.append(f"{w}: source {s['title'][:40]} is not https or not from before the edition")
    return bad


def build(d):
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
                      "domain": g["domain"], "field": C["domains"][g["domain"]], "importance": g["importance"],
                      **{k: t[k] for k in ("title", "gist", "evidence", "lesson", "vision", "why", "start")}, "sources": srcs})
    first, last = window(d)
    e = {"date": d.isoformat(), "window": {"start": first, "end": last}, "headline": text["headline"],
         "generated_at": dt.datetime.now(UTC).isoformat(timespec="seconds"), "backfill": bool(text.get("backfill")),
         "picks": picks, "ranking": sel["ranking"]}
    bad = check(e)
    for p in picks:
        print(f"  {p['id']}: {words(p)} words")
    if bad:
        print("\n".join(f"ERROR {b}" for b in bad))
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
        out.append({"date": e["date"], "headline": e["headline"], "people": [p["people"][0]["name"] for p in e["picks"]]})
    save(BASE / "index.json", {"editions": out})


def validate(d):
    e = load_json(EDITIONS / f"{d}.json")
    if not e:
        raise SystemExit(f"no edition {d}")
    bad = check(e)
    print("\n".join(f"ERROR {b}" for b in bad) or f"OK: edition {d}, {len(e['picks'])} picks")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("command", choices=("add", "select", "build", "validate"))
    ap.add_argument("file", nargs="?")
    ap.add_argument("--date", required=True, type=parse_date)
    a = ap.parse_args()
    if a.date.weekday() != 6:
        raise SystemExit(f"{a.date} is not a Sunday")
    if a.command == "add":
        if not a.file:
            raise SystemExit("add needs a file of new items")
        sys.exit(add(a.date, a.file))
    sys.exit({"select": select, "build": build, "validate": validate}[a.command](a.date))


if __name__ == "__main__":
    main()
