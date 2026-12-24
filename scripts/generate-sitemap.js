const fs = require('fs');
const path = require('path');

const SITE = 'https://www.hilston-park.co.uk'; // replace with your real domain
const root = path.join(__dirname, '..');

const SKIP_DIRS = new Set([
  'node_modules', '.vercel', '.git', 'scripts', 'api', 'seo',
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

function toUrlPath(file) {
  let rel = path.relative(root, file).split(path.sep).join('/').replace(/\.html$/, '');
  if (rel === 'index') return '';
  if (rel.endsWith('/index')) rel = rel.slice(0, -'/index'.length);
  return rel;
}

// Returns null if the page should be left out
function getInfo(file) {
  const html = fs.readFileSync(file, 'utf8');
  if (/<meta\s+name="robots"[^>]*noindex/i.test(html)) return null;
  const m = html.match(/<meta\s+name="date"\s+content="([^"]+)"/i);
  return { lastmod: m ? m[1] : null }; // no date tag: omit lastmod rather than guess
}

const urls = [];
const skipped = [];

for (const file of walk(root).sort()) {
  const rel = path.relative(root, file).split(path.sep).join('/');
  if (/\s/.test(rel)) { skipped.push(rel + ' (space in path)'); continue; }
  const info = getInfo(file);
  if (!info) { skipped.push(rel + ' (noindex)'); continue; }
  urls.push({ loc: `${SITE}/${toUrlPath(file)}`, lastmod: info.lastmod });
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}
  </url>`).join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(root, 'sitemap.xml'), xml);
console.log(`Wrote ${urls.length} URLs to sitemap.xml`);
if (skipped.length) console.log('Skipped:\n  ' + skipped.join('\n  '));