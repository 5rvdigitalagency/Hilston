import json
import os
from http.server import BaseHTTPRequestHandler
from xml.sax.saxutils import escape

PAGES_FILE = os.path.join(os.path.dirname(__file__), "..", "pages.json")


def load_pages() -> list[dict]:
    with open(PAGES_FILE, encoding="utf-8") as f:
        return json.load(f)["pages"]


def build_sitemap_xml(pages: list[dict]) -> str:
    rows = []
    for p in sorted(pages, key=lambda p: -p["priority"]):
        rows.append(
            "  <url>\n"
            f"    <loc>{escape(p['loc'])}</loc>\n"
            f"    <lastmod>{escape(p['lastmod'])}</lastmod>\n"
            f"    <priority>{p['priority']:.4f}</priority>\n"
            "  </url>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(rows)
        + "\n</urlset>\n"
    )


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            xml = build_sitemap_xml(load_pages())
            status = 200
        except Exception:
            xml = '<?xml version="1.0" encoding="UTF-8"?>\n<error>sitemap unavailable</error>\n'
            status = 500

        body = xml.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/xml; charset=utf-8")
        # Cache at Vercel's edge for 1 hour, serve stale while refreshing for a day
        self.send_header(
            "Cache-Control",
            "public, s-maxage=3600, stale-while-revalidate=86400",
        )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)