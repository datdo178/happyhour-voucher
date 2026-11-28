// Merge the Got It brand list (from scripts/gotit-scrape.browser.js) into brands.csv rows.
// Node only; used by scripts/merge-brands.js and the tests.

export const GOTIT = 'https://www.gotit.vn/brands/';
export const AUTO_NOTE = 'Theo điều khoản Got It';
const COLUMNS = ['brand', 'type', 'denominations', 'checked', 'source', 'note'];

// Raw text after "mệnh giá ...:" -> sorted amounts in đồng. Reads numbers separated by
// commas, dashes, slashes or spaces, with an optional currency word, and stops at the
// first other word ("10,000 - 20,000 - 50,000 VNĐ Mã Mua Sắm..." -> [10000, 20000, 50000]).
export function parsePublishedDenominations(raw) {
  const found = new Set();
  // \b is ASCII-only in JS ("VNĐ" ends in a non-ASCII letter), so use a Unicode lookahead.
  const token = /\s*(?:(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(k(?!\p{L}))?|(vnđ|vnd|đồng|đ)(?!\p{L})|([,;\-–/]))/iyu;
  let m;
  token.lastIndex = 0;
  const text = String(raw || '');
  while (token.lastIndex < text.length && (m = token.exec(text))) {
    if (m[1]) {
      const n = Number(m[1].replace(/[.,]/g, '')) * (m[2] ? 1000 : 1);
      if (n >= 1000) found.add(n);
    }
  }
  return [...found].sort((a, b) => a - b);
}

const kList = (ns) => ns.map((n) => (n % 1000 === 0 ? n / 1000 + 'k' : String(n))).join(' ');

// A row is maintained by this import when nobody wrote their own note or check on it.
const isAuto = (row) => (!row.note || row.note === AUTO_NOTE) && (!row.checked || row.note === AUTO_NOTE);

// existing: rows from parseCsv(brands.csv); scraped: [{ slug, name, terms }].
// Returns { rows, report }. Rows someone edited by hand are kept as they are.
export function mergeBrands(existing, scraped, today) {
  const bySource = new Map(existing.filter((r) => r.source).map((r) => [r.source, r]));
  const seen = new Set();
  const report = { added: [], updated: [], keptHand: [], handDiffers: [], gone: [], errors: [] };
  const rows = [];
  for (const s of scraped) {
    if (s.error) { report.errors.push(`${s.slug}: ${s.error}`); continue; }
    const source = GOTIT + s.slug;
    seen.add(source);
    const old = bySource.get(source);
    const published = parsePublishedDenominations(s.terms);
    if (old && !isAuto(old)) {
      rows.push(old);
      report.keptHand.push(old.brand);
      if (published.length && kList(published) !== old.denominations)
        report.handDiffers.push(`${old.brand}: tay "${old.denominations || 'bội số 1.000 đ'}", Got It "${kList(published)}"`);
      continue;
    }
    const row = published.length
      ? { brand: old ? old.brand : s.name, type: 'fixed', denominations: kList(published), checked: today, source, note: AUTO_NOTE }
      : { brand: old ? old.brand : s.name, type: 'flexible', denominations: '', checked: '', source, note: '' };
    if (old && old.type === 'fixed' && row.type === 'fixed' && old.denominations === row.denominations) row.checked = old.checked;
    if (!old) report.added.push(row.brand);
    else if (old.type !== row.type || old.denominations !== row.denominations) report.updated.push(row.brand);
    rows.push(row);
  }
  for (const r of existing) {
    if (!r.source || !seen.has(r.source)) { rows.push(r); report.gone.push(r.brand); }
  }
  // Two Got It pages can share a display name; the dropdown needs unique names.
  const count = new Map();
  rows.forEach((r) => count.set(r.brand, (count.get(r.brand) || 0) + 1));
  for (const r of rows) {
    if (count.get(r.brand) > 1 && r.source) r.brand = `${r.brand} (${r.source.slice(GOTIT.length)})`;
  }
  rows.sort((a, b) => a.brand.localeCompare(b.brand, 'vi'));
  return { rows, report };
}

const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows) =>
  [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c] || '')).join(','))].join('\n') + '\n';

// --- Reading gotit.vn pages without a browser (used by scripts/sync-gotit.js on GitHub) ---

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decodeHtml = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

// The brand list page -> unique slugs ("shopee.348").
export const slugsFromList = (html) => [...new Set([...html.matchAll(/\/brands\/([a-z0-9-]+\.\d+)/g)].map((m) => m[1]))];

// One brand page -> { slug, name, terms }, the same shape scripts/gotit-scrape.browser.js produces.
export function brandFromPage(html, slug) {
  const title = decodeHtml((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '').trim();
  const name = (title.match(/Got It tại\s+(.+)$/) || [])[1] || slug;
  const text = decodeHtml(html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const start = Math.max(0, text.search(/ĐIỀU KHOẢN CHI TIẾT/i));
  const m = text.slice(start).match(/mệnh giá[^:.]{0,40}:\s*(.{0,300})/i);
  return { slug, name: name.trim(), terms: m ? m[1] : '' };
}
