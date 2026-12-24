import json
import re
import sys
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

SITE = "https://hilstonpark.com"
BLOG_DIR = Path("blog")                # one HTML file per post
BLOG_FILE = Path("blog_posts.json")    # fallback list for posts without a file
STATIC_FILE = Path("static_pages.json")
OUT_FILE = Path("sitemap.xml")
BLOG_PRIORITY = 0.64


def meta_value(html: str, names: list[str]) -> str | None:
    for name in names:
        m = re.search(
            rf'<meta\s+(?:name|property)="{name}"\s+content="([^"]+)"',
            html,
            re.IGNORECASE,
        )
        if m:
            return m.group(1).strip()
    return None


def html_posts() -> dict[str, dict]:
    posts = {}
    if not BLOG_DIR.exists():
        return posts
    for path in sorted(BLOG_DIR.glob("*.html")):
        if path.stem == "index":  # the blog listing page, not a post
            continue
        html = path.read_text(encoding="utf-8")
        published = meta_value(html, ["published"])
        if published and published.lower() == "false":
            continue
        date_str = meta_value(html, ["article:published_time", "date"])
        if not date_str:
            print(f"Warning: no date in {path}, skipped", file=sys.stderr)
            continue
        updated = meta_value(html, ["article:modified_time"]) or date_str
        posts[path.stem] = {
            "date": date_str[:10],
            "updated": updated[:10],
        }
    return posts


def json_posts() -> dict[str, dict]:
    if not BLOG_FILE.exists():
        return {}
    posts = {}
    for post in json.loads(BLOG_FILE.read_text(encoding="utf-8")):
        if not post.get("published", True):
            continue
        posts[post["slug"]] = {
            "date": post["date"],
            "updated": post.get("updated", post["date"]),
        }
    return posts


def blog_entries(today: date) -> list[dict]:
    # Posts with an HTML file win over the JSON fallback for the same slug
    merged = json_posts()
    merged.update(html_posts())

    entries = []
    for slug, post in merged.items():
        if date.fromisoformat(post["date"]) > today:
            continue  # scheduled for a future date
        entries.append({
            "loc": f"{SITE}/blog/{slug}",
            "lastmod": post["updated"],
            "priority": BLOG_PRIORITY,
        })
    return entries


def static_entries() -> list[dict]:
    pages = json.loads(STATIC_FILE.read_text(encoding="utf-8"))
    return [
        {
            "loc": f"{SITE}{p['path']}",
            "lastmod": p["lastmod"],
            "priority": p["priority"],
        }
        for p in pages
        if not p["path"].startswith("/blog/")
    ]


def build_xml(entries: list[dict]) -> str:
    entries.sort(key=lambda e: -e["priority"])
    rows = "\n".join(
        "  <url>\n"
        f"    <loc>{escape(e['loc'])}</loc>\n"
        f"    <lastmod>{e['lastmod']}</lastmod>\n"
        f"    <priority>{e['priority']:.4f}</priority>\n"
        "  </url>"
        for e in entries
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{rows}\n"
        "</urlset>\n"
    )


def main():
    entries = static_entries() + blog_entries(date.today())
    OUT_FILE.write_text(build_xml(entries), encoding="utf-8")
    print(f"Wrote {len(entries)} URLs to {OUT_FILE}")


if __name__ == "__main__":
    main()