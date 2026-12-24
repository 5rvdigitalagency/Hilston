const fs = require('fs');
const path = require('path');

const SITE = 'https://www.hilston-park.co.uk'; // your real domain
const ROOT = path.join(__dirname, '..');

const SKIP_DIRS = new Set([
  'node_modules', '.vercel', '.git', 'api', 'scripts', 'seo', 'event',
  'Chnages', 'New Updates',
]);
const SKIP_FILES = new Set(['event-detail.html', '404.html', '500.html']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walk(full, out);
    } else if (entry.name.endsWith('.html') && !SKIP_FILES.has(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function toUrl(file) {
  let rel = path.relative(ROOT, file).split(path.sep).join('/').replace(/\.html$/, '');
  if (rel === 'index') return SITE + '/';
  if (rel.endsWith('/index')) rel = rel.slice(0, -'/index'.length);
  return `${SITE}/${rel}`;
}

function getPage(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (/\s/.test(rel)) return null; // skip paths with spaces
  const html = fs.readFileSync(file, 'utf8');
  if (/<meta\s+name="robots"[^>]*noindex/i.test(html)) return null;
  const m = html.match(/<meta\s+name="date"\s+content="([^"]+)"/i);
  return { loc: toUrl(file), lastmod: m ? m[1] : null };
}

module.exports = (req, res) => {
  const urls = walk(ROOT).sort().map(getPage).filter(Boolean);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}
  </url>`).join('\n')}
</urlset>
`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.statusCode = 200;
  res.end(xml);
};