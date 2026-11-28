// Top links shared by index.html and setup.html, so nobody has to remember the addresses.

// owner/repo: from the GitHub Pages address, else from site.json (local preview).
export async function detectRepo() {
  const host = location.hostname;
  if (host.endsWith('.github.io')) {
    const first = location.pathname.split('/').filter(Boolean)[0];
    return `${host.replace('.github.io', '')}/${first || host}`;
  }
  try { return (await (await fetch('site.json')).json()).repo; } catch { return ''; }
}

export async function renderNav(active) {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const repo = await detectRepo();
  const links = [
    ['lookup', './', 'Tra cứu voucher'],
    ['setup', 'setup.html', 'Tạo đợt mới'],
    ...(repo ? [
      ['sync', `https://github.com/${repo}/actions/workflows/sync-brands.yml`, 'Đồng bộ brand ↗'],
      ['repo', `https://github.com/${repo}#readme`, 'Hướng dẫn ↗'],
    ] : []),
  ];
  nav.innerHTML = links.map(([key, href, label]) => {
    const ext = href.startsWith('http');
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}${key === active ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join(' ');
}
