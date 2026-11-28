// Voucher logic for the lookup page. Dependency-free, so tests import it as is in Node.

export const fmt = (n) => n.toLocaleString('vi-VN') + ' đ';
export const fmtK = (n) => (n % 1000 === 0 ? n / 1000 + 'k' : fmt(n));

// "10k 20k 50000" -> [10000, 20000, 50000]
export function parseDenominations(text) {
  return String(text || '')
    .split(/[\s|;/]+/)
    .filter(Boolean)
    .map((t) => {
      const m = t.trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)(k?)$/);
      if (!m) throw new Error(`Mệnh giá không hợp lệ: "${t}"`);
      const n = Number(m[1].replace(',', '.'));
      return Math.round(m[2] ? n * 1000 : n);
    })
    .sort((a, b) => a - b);
}

// Minimal CSV parser (handles quoted fields with commas and "" escapes).
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  const [header, ...body] = rows;
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

// brands.csv text -> [{ name, type: 'flexible'|'fixed', denominations, checked, source, note }]
export function parseBrands(csvText) {
  return parseCsv(csvText).map((r, i) => {
    const type = r.type.toLowerCase();
    if (!r.brand) throw new Error(`brands.csv dòng ${i + 2}: thiếu tên brand`);
    if (type !== 'flexible' && type !== 'fixed')
      throw new Error(`brands.csv dòng ${i + 2}: type phải là flexible hoặc fixed`);
    const denominations = type === 'fixed' ? parseDenominations(r.denominations) : [];
    if (type === 'fixed' && denominations.length === 0)
      throw new Error(`brands.csv dòng ${i + 2}: brand fixed cần ít nhất một mệnh giá`);
    return { name: r.brand, type, denominations, checked: r.checked || '', source: r.source || '', note: r.note || '' };
  });
}

export const perMember = (team) => Math.floor(team.prize / team.receivers);

// How much a member actually receives for `amount` at `brand`.
// flexible: rounded down to 1.000 đ. fixed: best combination of denominations
// not above amount, fewest vouchers on a tie.
export function quote(amount, brand) {
  if (brand.type === 'flexible') {
    const received = Math.floor(amount / 1000) * 1000;
    return { received, lost: amount - received, vouchers: received ? [received] : [] };
  }
  const unit = 1000;
  const units = Math.floor(amount / unit);
  const ds = brand.denominations.map((d) => d / unit).filter((d) => Number.isInteger(d) && d > 0);
  const best = new Array(units + 1).fill(null);
  best[0] = [];
  for (let u = 1; u <= units; u++) {
    for (const d of ds) {
      if (d <= u && best[u - d]) {
        const cand = [...best[u - d], d];
        if (!best[u] || cand.length < best[u].length) best[u] = cand;
      }
    }
  }
  let u = units;
  while (u > 0 && !best[u]) u--;
  const vouchers = best[u].map((d) => d * unit).sort((a, b) => b - a);
  const received = u * unit;
  return { received, lost: amount - received, vouchers };
}

// "50k + 10k" style label of a voucher list.
export const voucherLabel = (vs) => {
  const counts = new Map();
  vs.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  return [...counts].map(([v, n]) => (n > 1 ? `${n}×${fmtK(v)}` : fmtK(v))).join(' + ');
};

// Event in the lookup link, so no file has to be written per event:
//   ?e=Happy+Hour+%2338&t=1_600k_12.4_900k_11
// Only team names, prizes and receiver counts: never member names. Kept short to fit a chat message:
// t joins teams with ".", each "<name>_<prize>_<receivers>"; "Team 1" is written "1", 600000 is "600k".
// Links in the older long format (one t per team, "Team 1|600000|12") still open; their s (sheet) is ignored.
const shortTeam = (name) => name.replace(/^Team\s+(\d+)$/i, '$1').replace(/[_.]/g, ' ');
const longTeam = (name) => (/^\d+$/.test(name) ? `Team ${name}` : name);
const shortMoney = (n) => (n % 1000 === 0 ? `${n / 1000}k` : String(n));
const longMoney = (s) => (/^\d+k$/i.test(s) ? Number(s.slice(0, -1)) * 1000 : Number(s));

export function eventToParams({ title, teams }) {
  const p = new URLSearchParams();
  p.set('e', title);
  p.set('t', teams.map((t) => [shortTeam(t.name), shortMoney(t.prize), t.receivers].join('_')).join('.'));
  return p;
}

export function eventFromParams(params) {
  const title = params.get('e');
  const raw = params.getAll('t');
  const parts = raw.some((s) => s.includes('|'))
    ? raw.map((s) => s.split('|'))
    : raw.join('.').split('.').map((s) => s.split('_'));
  const teams = parts.map(([name, prize, receivers]) => (
    { name: longTeam((name || '').trim()), prize: longMoney(prize || ''), receivers: Number(receivers) }
  )).filter((t) => t.name && t.prize > 0 && Number.isInteger(t.receivers) && t.receivers > 0);
  return title && teams.length ? { title, open: true, draft: false, teams } : null;
}

// Pasted team list -> [{ name, members }]. Accepts the organizers' message format:
//   Team 1 (12)
//   1) Nguyen Van A
// A heading is a line starting with "Team"; member lines may or may not be numbered.
export function parseRoster(text) {
  const teams = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^-{3,}/.test(line) || /^-+\s*các team\s*-+$/i.test(line)) continue;
    const head = line.match(/^(team\s*[^()]*?)\s*(?:\(\s*\d+\s*\))?\s*:?$/i);
    if (head) { teams.push({ name: head[1].replace(/\s+/g, ' ').trim(), members: [] }); continue; }
    if (!teams.length) continue;
    const name = line.replace(/^\d+\s*[).:-]\s*/, '').trim();
    if (name) teams.at(-1).members.push(name);
  }
  return teams.filter((t) => t.members.length);
}
