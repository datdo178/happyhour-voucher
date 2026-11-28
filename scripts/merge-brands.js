// Merge a gotit-brands.json (from scripts/gotit-scrape.browser.js) into brands.csv.
//
//   node scripts/merge-brands.js <gotit-brands.json> [--dry-run]
//
// Rows someone edited by hand (their own note or check) are kept as they are.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, parseBrands } from '../lib/voucher.js';
import { mergeBrands, toCsv } from '../lib/gotit-import.js';

const [input, flag] = process.argv.slice(2);
if (!input) {
  console.error('Usage: node scripts/merge-brands.js <gotit-brands.json> [--dry-run]');
  process.exit(1);
}
const csvPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'brands.csv');
const { fetched, brands } = JSON.parse(readFileSync(input, 'utf8'));
const before = parseCsv(readFileSync(csvPath, 'utf8'));
const { rows, report } = mergeBrands(before, brands, fetched);
const csv = toCsv(rows);
parseBrands(csv); // throws if a row is invalid, before anything is written

console.log(`brands.csv: ${before.length} -> ${rows.length} rows (Got It list of ${fetched}: ${brands.length} brands)`);
console.log(`fixed: ${rows.filter((r) => r.type === 'fixed').length}, flexible: ${rows.filter((r) => r.type === 'flexible').length}`);
for (const [key, label] of [
  ['added', 'Thêm mới'], ['updated', 'Đổi loại hoặc mệnh giá'], ['keptHand', 'Giữ nguyên (sửa tay)'],
  ['handDiffers', 'Sửa tay khác số Got It công bố'], ['gone', 'Không còn trên Got It (vẫn giữ)'], ['errors', 'Lỗi khi đọc'],
]) {
  const list = report[key];
  if (!list.length) continue;
  console.log(`\n${label} (${list.length}):`);
  console.log(key === 'added' && list.length > 20 ? `  ${list.slice(0, 20).join(', ')}, …` : list.map((x) => `  ${x}`).join('\n'));
}
if (flag !== '--dry-run') {
  writeFileSync(csvPath, csv);
  // The lookup page shows this date in its footer.
  writeFileSync(join(dirname(csvPath), 'data', 'sync.json'), JSON.stringify({ brands: fetched }, null, 2) + '\n');
}
