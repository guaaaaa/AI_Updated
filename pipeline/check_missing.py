"""List the digests that should exist but do not: one per tab for every digest day (Mon-Sat).

Usage: python pipeline/check_missing.py                          (today, New York time)
       python pipeline/check_missing.py 2026-12-12               (one day)
       python pipeline/check_missing.py 2026-11-04 2026-12-26    (a range, both ends included)
Exit code 1 if any digest is missing. A tab is only expected from the day of its first digest.
.github/workflows/missing-digest.yml runs it after the last daily run and opens an issue on a gap.
"""
import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DOMAINS, domain_paths, is_digest_day, parse_date, today_et  # noqa: E402


def missing(first, last):
    """[(day, tab name)] for every expected digest that has no file."""
    published = {d["name"]: {p.stem for p in domain_paths(d["id"])["days"].glob("????-??-??.json")} for d in DOMAINS}
    gaps = []
    for n in range((last - first).days + 1):
        day = first + dt.timedelta(days=n)
        if is_digest_day(day):
            iso = day.isoformat()
            gaps += [(iso, name) for name, days in published.items() if iso not in days and iso >= min(days, default="")]
    return gaps


def main():
    if len(sys.argv) > 3:
        raise SystemExit(__doc__)
    first = parse_date(sys.argv[1]) if len(sys.argv) > 1 else today_et()
    last = parse_date(sys.argv[2]) if len(sys.argv) > 2 else first
    if last < first:
        raise SystemExit("the range ends before it starts")
    gaps = missing(first, last)
    for iso, name in gaps:
        print(f"MISSING {iso} {name}")
    if gaps:
        raise SystemExit(1)
    print(f"OK: no digest missing, {first} to {last}")


if __name__ == "__main__":
    main()
