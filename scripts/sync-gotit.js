// Fetch every Got It brand and the denominations its terms publish, without a browser.
// Run by .github/workflows/sync-brands.yml; writes the same JSON as scripts/gotit-scrape.browser.js:
//
//   node scripts/sync-gotit.js <out.json>
//
// Then scripts/merge-brands.js merges it into brands.csv.
// Stops with an error, writing nothing, when the result looks wrong (a block page, an outage),
// so a bad run never empties brands.csv.
import { writeFileSync } from 'node:fs';
import { slugsFromList, brandFromPage } from '../lib/gotit-import.js';

const BASE = 'https://www.gotit.vn';
const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/sync-gotit.js <out.json>'); process.exit(1); }

async function get(path, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(BASE + path, { headers: { 'User-Agent': 'happyhour-voucher-sync', 'Accept-Language': 'vi' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw new Error(`${path}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 1000 * i));
    }
  }
}

const slugs = slugsFromList(await get('/brands/all'));
if (slugs.length < 100) {
  console.error(`Chỉ thấy ${slugs.length} brand trên ${BASE}/brands/all; có thể trang bị đổi hoặc bị chặn. Không ghi gì.`);
  process.exit(1);
}

const brands = [];
let next = 0;
async function worker() {
  while (next < slugs.length) {
    const slug = slugs[next++];
    try { brands.push(brandFromPage(await get('/brands/' + slug), slug)); }
    catch (e) { brands.push({ slug, error: e.message }); }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
brands.sort((a, b) => a.slug.localeCompare(b.slug));

const failed = brands.filter((b) => b.error);
if (failed.length > slugs.length * 0.1) {
  console.error(`${failed.length}/${slugs.length} trang brand đọc lỗi, ví dụ: ${failed.slice(0, 3).map((b) => b.error).join('; ')}. Không ghi gì.`);
  process.exit(1);
}
const fetched = new Date().toISOString().slice(0, 10);
writeFileSync(out, JSON.stringify({ fetched, brands }, null, 1));
console.log(`${brands.length} brand, ${brands.filter((b) => b.terms).length} có công bố mệnh giá, ${failed.length} lỗi.`);
