"""Fetch a web page and print its readable text (fallback when WebFetch is unavailable).

Honest User-Agent; if a site answers with a bot check (403/429), it reports that and moves on:
do not try to get around it — use the site's RSS entry and other reputable coverage instead.

Usage: python pipeline/fetch_page.py URL [URL ...] [--max-words 1000]
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import ensure_bs4, http_get  # noqa: E402

BeautifulSoup = ensure_bs4()



def parts(page):
    """(the parsed page without its menus and scripts, its title, its meta tags)"""
    soup = BeautifulSoup(page, "html.parser")
    meta = {}
    for key in ("og:title", "article:published_time", "og:site_name", "description", "og:description"):
        tag = soup.find("meta", attrs={"property": key}) or soup.find("meta", attrs={"name": key})
        if tag and tag.get("content"):
            meta[key] = tag["content"].strip()
    title = meta.get("og:title") or (soup.title.get_text(strip=True) if soup.title else "")
    for junk in soup(["script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg", "iframe"]):
        junk.decompose()
    return soup, title, meta


def readable(page, max_words):
    soup, title, meta = parts(page)
    root = soup.find("article") or soup.find("main") or soup.body or soup
    paras = [" ".join(p.get_text(" ").split()) for p in root.find_all(["h1", "h2", "h3", "p", "li"])]
    paras = [p for p in paras if len(p.split()) > 3]
    text = "\n".join(paras) if paras else " ".join(root.get_text(" ").split())
    words = text.split(" ")
    if len(words) > max_words:
        text = " ".join(words[:max_words]) + " [...]"
    head = [f"TITLE: {title}"]
    if len(text.split()) < 80:
        head.append("NOTE: very little text extracted; the page probably renders with JavaScript. Use other sources.")
    if meta.get("article:published_time"):
        head.append(f"PUBLISHED: {meta['article:published_time']}")
    if meta.get("og:site_name"):
        head.append(f"SITE: {meta['og:site_name']}")
    return "\n".join(head) + "\n\n" + text


BLOCKS = ["address", "article", "blockquote", "dd", "div", "dl", "dt", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6",
          "hr", "li", "main", "ol", "p", "pre", "section", "table", "td", "th", "tr", "ul"]


def whole(page):
    """All the text of a page, one line a block, for texts that are read to the end (transcripts, essays). Unlike `readable`
    it keeps text that is in no paragraph (many transcripts are <div>s and <span>s) and short lines (the speakers' names)."""
    soup, title, meta = parts(page)
    for t in soup.select("[role=navigation], [role=complementary]"):   # a menu or a side column that is a <div>
        t.decompose()
    size = lambda t: len(t.get_text(" ").split())
    body = soup.body or soup
    # the smallest part that holds most of the page: the first <article> is often only a card that links to another page
    root = min((t for t in [body, *soup.find_all(["article", "main"])] if size(t) >= size(body) / 2), key=size)
    for t in root.find_all([*BLOCKS, "br"]):
        t.insert_before("\0")
        t.insert_after("\0")
    lines = [" ".join(line.split()) for line in root.get_text().split("\0")]
    head = [f"TITLE: {title}"] + [f"{name}: {meta[key]}" for name, key in (("PUBLISHED", "article:published_time"), ("SITE", "og:site_name")) if meta.get(key)]
    return "\n".join(head) + "\n\n" + "\n".join(line for line in lines if line)


def captions(text):
    """A transcript in a subtitle file (WebVTT, SRT), one line a cue with its start time."""
    lines = []
    for cue in re.split(r"\n\s*\n", text.replace("\r", "")):
        m = re.search(r"((?:\d+:)?\d+:\d+)[.,]\d+ --> [^\n]*\n(.+)", cue, re.S)
        if m:
            words = re.sub(r"<[^>]+>", "", re.sub(r"<v(?:\.\S+)? ([^>]+)>", r"\1: ", m[2]))
            lines.append(f"[{m[1]}] {' '.join(words.split())}")
    return "\n".join(lines)


def pdf_text(url, max_words, paragraphs=False):
    """The PDF's words as one line; with `paragraphs`, all of them in reading order, one line a paragraph."""
    import subprocess
    import tempfile
    import urllib.request
    req = urllib.request.Request(url, headers={"User-Agent": "ai-updated-digest/0.1"})
    data = urllib.request.urlopen(req, timeout=60).read()
    if not data.startswith(b"%PDF"):
        return None
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(data)
        f.flush()
        txt = subprocess.run(["pdftotext", *([] if paragraphs else ["-layout"]), f.name, "-"], capture_output=True, text=True).stdout
    if paragraphs:
        return "TITLE: (PDF document)\n\n" + "\n".join(" ".join(x.split()) for x in re.split(r"\n\s*\n|\f", txt) if x.strip())
    w = " ".join(txt.split()).split(" ")
    return "TITLE: (PDF document)\n\n" + " ".join(w[:max_words]) + (" [...]" if len(w) > max_words else "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--max-words", type=int, default=1000)
    a = ap.parse_args()
    for url in a.urls:
        print(f"\n==================== {url} ====================")
        try:
            if url.lower().split("?")[0].endswith(".pdf"):
                print(pdf_text(url, a.max_words) or "UNAVAILABLE (not a PDF)")
                continue
            page = http_get(url, headers={"Accept": "text/html"}, timeout=40, retries=2)
            if page.startswith("%PDF"):
                page = pdf_text(url, a.max_words)
                print(page or "UNAVAILABLE")
                continue
            print(readable(page, a.max_words))
        except Exception as e:
            msg = str(e)
            blocked = re.search(r"HTTP Error (403|429)", msg)
            print(f"UNAVAILABLE ({'blocked by the site; use its RSS entry / other coverage' if blocked else msg[:200]})")


if __name__ == "__main__":
    main()
