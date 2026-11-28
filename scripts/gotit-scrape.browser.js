// Collects every Got It brand and the denominations its terms publish.
//
// How to run: open https://www.gotit.vn/brands/all in a browser, open the developer console,
// paste this whole file and press Enter. After about a minute the browser saves
// gotit-brands.json. Then, in the repo:
//
//   node scripts/merge-brands.js ~/Downloads/gotit-brands.json
//
// It only reads public pages of gotit.vn, a few at a time.
// For each brand it keeps the raw text after "mệnh giá ...:" in the brand's terms
// ("Điều khoản chi tiết"); scripts/merge-brands.js turns that text into numbers.
(async (download = true) => {
  const html = await (await fetch('/brands/all')).text();
  const slugs = [...new Set([...html.matchAll(/\/brands\/([a-z0-9-]+\.\d+)/g)].map((m) => m[1]))];
  const out = [];
  let next = 0;
  async function worker() {
    while (next < slugs.length) {
      const slug = slugs[next++];
      try {
        const page = await (await fetch('/brands/' + slug)).text();
        const doc = new DOMParser().parseFromString(page, 'text/html');
        const name = (doc.title.match(/Got It tại\s+(.+)$/) || [])[1]
          || (doc.querySelector('h1') || {}).textContent || slug;
        const text = doc.body.textContent.replace(/\s+/g, ' ');
        const start = Math.max(0, text.search(/ĐIỀU KHOẢN CHI TIẾT/i));
        const m = text.slice(start).match(/mệnh giá[^:.]{0,40}:\s*(.{0,300})/i);
        out.push({ slug, name: name.trim(), terms: m ? m[1] : '' });
      } catch (e) {
        out.push({ slug, error: String(e) });
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  out.sort((a, b) => a.slug.localeCompare(b.slug));
  const json = JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), brands: out }, null, 1);
  if (download) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = 'gotit-brands.json';
    a.click();
  }
  console.log(`${out.length} brands, ${out.filter((b) => b.terms).length} with published denominations`);
  return json;
})();
