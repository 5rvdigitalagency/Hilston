import json
import re
from pathlib import Path

BLOG_DIR = Path("blog")
BLOG_FILE = Path("blog_posts.json")
TAG = '<meta property="article:published_time" content="{d}">'

posts = json.loads(BLOG_FILE.read_text(encoding="utf-8"))
dates = {p["slug"]: p["date"] for p in posts}

for slug, d in dates.items():
    path = BLOG_DIR / f"{slug}.html"
    if not path.exists():
        print(f"Missing file: {path}")
        continue

    html = path.read_text(encoding="utf-8")
    if "article:published_time" in html:
        print(f"Already tagged: {path.name}")
        continue

    m = re.search(r"<head[^>]*>", html, re.IGNORECASE)
    if not m:
        print(f"No <head> tag in {path.name}, skipped")
        continue

    html = html[:m.end()] + "\n  " + TAG.format(d=d) + html[m.end():]
    path.write_text(html, encoding="utf-8")
    print(f"Tagged {path.name} with {d}")

untagged = [
    p.name for p in sorted(BLOG_DIR.glob("*.html"))
    if p.stem not in dates and p.stem != "index"
]
print("\nNot in blog_posts.json (not in sitemap yet):")
for name in untagged:
    print(f"  {name}")