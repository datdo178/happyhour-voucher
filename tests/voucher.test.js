import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDenominations, parseBrands, quote, perMember, voucherLabel } from '../lib/voucher.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('denominations accept k suffix and plain numbers', () => {
  assert.deepEqual(parseDenominations('50k 10k 20000'), [10000, 20000, 50000]);
  assert.throws(() => parseDenominations('10k abc'));
});

test('brands.csv in the repo parses', () => {
  const brands = parseBrands(readFileSync(join(root, 'brands.csv'), 'utf8'));
  assert.ok(brands.length > 0);
  assert.ok(brands.every((b) => b.type === 'flexible' || b.denominations.length > 0));
});

test('flexible brand rounds down to 1.000 đ', () => {
  assert.deepEqual(quote(57894, { type: 'flexible' }), { received: 57000, lost: 894, vouchers: [57000] });
});

test('fixed brand picks the best combination, fewest vouchers', () => {
  const shopee = { type: 'fixed', denominations: [10000, 20000, 50000, 100000] };
  assert.deepEqual(quote(57894, shopee), { received: 50000, lost: 7894, vouchers: [50000] });
  assert.deepEqual(quote(61904, shopee), { received: 60000, lost: 1904, vouchers: [50000, 10000] });
  const grab = { type: 'fixed', denominations: [50000, 100000] };
  assert.equal(quote(43478, grab).received, 0);
  const x = { type: 'fixed', denominations: [10000, 20000, 60000, 100000] };
  assert.deepEqual(quote(56521, x).vouchers, [20000, 20000, 10000]);
  assert.equal(voucherLabel([20000, 20000, 10000]), '2×20k + 10k');
});

test('per member amount is floored', () => {
  assert.equal(perMember({ prize: 1100000, receivers: 19 }), 57894);
});

test('published denominations are read from Got It terms text', async () => {
  const { parsePublishedDenominations: p } = await import('../lib/gotit-import.js');
  assert.deepEqual(p('10,000 - 20,000 - 50,000 - 100,000 - 200,000 - 500,000 - 1,000,000 VNĐ Mã Mua Sắm Điện Tử không'),
    [10000, 20000, 50000, 100000, 200000, 500000, 1000000]);
  assert.deepEqual(p('30,000VNĐ - 50,000VNĐ - 100,000VNĐ Mã Mua Sắm'), [30000, 50000, 100000]);
  assert.deepEqual(p('10.000, 15.000, 20.000 đồng - Hình thức thanh toán'), [10000, 15000, 20000]);
  assert.deepEqual(p('10k, 20k và hơn'), [10000, 20000]);
  assert.deepEqual(p(''), []);
});

test('merge keeps hand-edited rows and refreshes the rest', async () => {
  const { mergeBrands, GOTIT, AUTO_NOTE } = await import('../lib/gotit-import.js');
  const existing = [
    { brand: 'Thẻ cào Viettel', type: 'fixed', denominations: '10k 50k', checked: '', source: GOTIT + 'viettel.62', note: 'Đổi thật' },
    { brand: 'Shopee', type: 'fixed', denominations: '10k 20k', checked: '2026-11-01', source: GOTIT + 'shopee.348', note: AUTO_NOTE },
    { brand: 'Old Brand', type: 'flexible', denominations: '', checked: '', source: GOTIT + 'old.1', note: '' },
  ];
  const scraped = [
    { slug: 'viettel.62', name: 'Viettel', terms: '' },
    { slug: 'shopee.348', name: 'Shopee', terms: '10,000 - 20,000 - 50,000 VNĐ Mã' },
    { slug: 'winmart.611', name: 'WinMart', terms: '' },
    { slug: 'winmart.612', name: 'WinMart', terms: '' },
  ];
  const { rows, report } = mergeBrands(existing, scraped, '2026-11-27');
  const by = Object.fromEntries(rows.map((r) => [r.brand, r]));
  assert.equal(by['Thẻ cào Viettel'].denominations, '10k 50k');
  assert.equal(by.Shopee.denominations, '10k 20k 50k');
  assert.equal(by.Shopee.checked, '2026-11-27');
  assert.equal(by['WinMart (winmart.611)'].type, 'flexible');
  assert.ok(by['Old Brand']);
  assert.deepEqual(report.gone, ['Old Brand']);
  assert.deepEqual(report.keptHand, ['Thẻ cào Viettel']);
});

test('event round-trips through the lookup link', async () => {
  const { eventToParams, eventFromParams } = await import('../lib/voucher.js');
  const ev = { title: 'Happy Hour #38', teams: [{ name: 'Team 1', prize: 600000, receivers: 12 }, { name: 'Team 4', prize: 900000, receivers: 11 }] };
  const back = eventFromParams(new URLSearchParams(eventToParams(ev).toString()));
  assert.deepEqual(back.teams, ev.teams);
  assert.equal(back.title, 'Happy Hour #38');
  assert.equal(eventFromParams(new URLSearchParams('e=x&t=Team|abc|3')), null);
  assert.equal(eventToParams(ev).get('t'), '1_600k_12.4_900k_11');
  const odd = [{ name: 'Team Kaze', prize: 650500, receivers: 3 }];
  assert.deepEqual(eventFromParams(new URLSearchParams(eventToParams({ title: 'x', teams: odd }).toString())).teams, odd);
});

test('a link in the older long format still opens', async () => {
  const { eventFromParams } = await import('../lib/voucher.js');
  const old = 'e=HH&t=Team+1%7C600000%7C12&t=Team+4%7C900000%7C11&s=https%3A%2F%2Fdocs.google.com%2Fspreadsheets%2Fd%2Fabc%2Fedit%3Fusp%3Dsharing';
  const ev = eventFromParams(new URLSearchParams(old));
  assert.deepEqual(ev.teams, [{ name: 'Team 1', prize: 600000, receivers: 12 }, { name: 'Team 4', prize: 900000, receivers: 11 }]);
});

test('roster parses the organizers message format', async () => {
  const { parseRoster } = await import('../lib/voucher.js');
  const text = '-------------- Các team -------------------\n\nTeam 1 (2)\n1) Nguyen Van A\n2) Tran Thi B\n\nTeam 4 (1)\n1) Le Van C\nTeam 5\nPham Thi D\n';
  assert.deepEqual(parseRoster(text), [
    { name: 'Team 1', members: ['Nguyen Van A', 'Tran Thi B'] },
    { name: 'Team 4', members: ['Le Van C'] },
    { name: 'Team 5', members: ['Pham Thi D'] },
  ]);
});

test('a Got It brand page is read without a browser', async () => {
  const { brandFromPage, slugsFromList, parsePublishedDenominations } = await import('../lib/gotit-import.js');
  const page = `<html><head><title>Sử dụng thẻ quà tặng Got It tại Highlands &amp; Co</title>
    <script>var x = "mệnh giá: 1";</script></head><body><h2>ĐIỀU KHOẢN CHI TIẾT</h2>
    <p>Áp dụng cho các <b>mệnh giá</b>: 10,000 - 20,000&nbsp;- 50,000 VNĐ</p><p>Mã không đổi trả.</p></body></html>`;
  const b = brandFromPage(page, 'x.1');
  assert.equal(b.name, 'Highlands & Co');
  assert.deepEqual(parsePublishedDenominations(b.terms), [10000, 20000, 50000]);
  assert.equal(brandFromPage('<title>Got It tại A</title><p>Không có gì</p>', 'a.2').terms, '');
  assert.deepEqual(slugsFromList('<a href="/brands/a.1">A</a><a href="https://www.gotit.vn/brands/b-c.22">B</a><a href="/brands/a.1">'), ['a.1', 'b-c.22']);
});
