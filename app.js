// Wiki Élyra FA — rendu des pages Markdown (pages/*.md) listées dans pages.json.
(function () {
  const $ = (s) => document.querySelector(s);
  let index = null; let flat = []; const cache = new Map();

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u.startsWith('http') ? u : `#/${u.replace(/^#?\/?/, '')}`}"${u.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>');
  }

  function markdown(src) {
    const lines = src.replace(/\r/g, '').split('\n');
    const out = []; let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (line.startsWith('```')) { const buf = []; i++; while (i < lines.length && !lines[i].startsWith('```')) buf.push(esc(lines[i++])); i++; out.push(`<pre><code>${buf.join('\n')}</code></pre>`); continue; }
      const hm = /^(#{1,3})\s+(.*)$/.exec(line);
      if (hm) { const id = hm[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'); out.push(`<h${hm[1].length} id="${id}">${inline(hm[2])}</h${hm[1].length}>`); i++; continue; }
      if (/^---+$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^!\[hero\]\(/.test(line)) { const u = /\(([^)]+)\)/.exec(line)[1]; out.push(`<div class="hero"><img src="${esc(u)}" alt=""></div>`); i++; continue; }
      if (line.startsWith(':::cards')) {
        const cards = []; i++;
        while (i < lines.length && !lines[i].startsWith(':::')) { const [icon, title, desc, link] = lines[i].replace(/^-\s*/, '').split('|').map((x) => x.trim()); if (title) cards.push(`<a href="#/${esc(link)}"><span>${icon}</span><strong>${inline(title)}</strong><small>${inline(desc ?? '')}</small></a>`); i++; }
        i++; out.push(`<div class="cards">${cards.join('')}</div>`); continue;
      }
      if (line.startsWith('>')) {
        const buf = []; while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
        let kind = ''; const m = /^\[!(\w+)\]\s*/.exec(buf[0] ?? '');
        if (m) { kind = { INFO: '', NOTE: '', ATTENTION: 'warn', WARNING: 'warn', DANGER: 'danger', INTERDIT: 'danger', OK: 'ok', ASTUCE: 'ok' }[m[1].toUpperCase()] ?? ''; buf[0] = buf[0].slice(m[0].length); }
        out.push(`<div class="callout ${kind}">${buf.filter(Boolean).map((b) => `<p>${inline(b)}</p>`).join('')}</div>`); continue;
      }
      if (line.startsWith('|')) {
        const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
        const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const body = rows.filter((r, n) => !(n === 1 && /^[\s|:-]+$/.test(r)));
        out.push(`<table><thead><tr>${cells(body[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s/.test(line)) {
        const ordered = /^\s*\d+\./.test(line); const items = [];
        while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s/, ''));
        out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`); continue;
      }
      const buf = []; while (i < lines.length && lines[i].trim() && !/^(#|>|\||```|:::|---|\s*([-*]|\d+\.)\s)/.test(lines[i])) buf.push(lines[i++]);
      out.push(`<p>${buf.map(inline).join('<br>')}</p>`);
    }
    return out.join('\n');
  }

  async function getPage(slug) {
    if (!cache.has(slug)) cache.set(slug, fetch(`pages/${slug}.md`, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : null)));
    return cache.get(slug);
  }

  function drawSidebar(current) {
    $('#sidebar').innerHTML = index.sections.map((s) => `<h4>${esc(s.name)}</h4>${s.pages.map((p) => `<a href="#/${p.slug}" class="${p.slug === current ? 'active' : ''}"><span>${p.icon ?? '📄'}</span>${esc(p.title)}</a>`).join('')}`).join('');
  }

  async function show() {
    const slug = decodeURIComponent(location.hash.replace(/^#\/?/, '').split('#')[0]) || flat[0]?.slug;
    const meta = flat.find((p) => p.slug === slug);
    document.body.className = meta?.theme ?? '';
    drawSidebar(slug);
    $('#sidebar').classList.remove('open');
    const md = meta && await getPage(slug);
    const page = $('#page');
    if (!md) { page.innerHTML = '<h1>Page introuvable</h1><p>Cette page n\'existe pas (ou plus). <a href="#/accueil">Retour à l\'accueil</a></p>'; return; }
    const section = index.sections.find((s) => s.pages.some((p) => p.slug === slug));
    const n = flat.indexOf(meta); const prev = flat[n - 1]; const next = flat[n + 1];
    page.innerHTML = `<div class="crumbs">${esc(section?.name ?? '')}</div>${markdown(md)}
      <div class="pager">${prev ? `<a href="#/${prev.slug}"><small>← Précédent</small>${prev.icon ?? ''} ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="#/${next.slug}"><small>Suivant →</small>${next.icon ?? ''} ${esc(next.title)}</a>` : ''}</div>`;
    document.title = `${meta.title} — Wiki Élyra FA`;
    window.scrollTo(0, 0);
  }

  async function search(q) {
    const box = $('#results');
    q = q.trim().toLowerCase();
    if (q.length < 2) { box.style.display = 'none'; return; }
    const hits = [];
    for (const p of flat) {
      const text = (await getPage(p.slug)) ?? '';
      const at = text.toLowerCase().indexOf(q);
      if (p.title.toLowerCase().includes(q) || at >= 0) hits.push({ p, snippet: at >= 0 ? text.slice(Math.max(0, at - 40), at + 80).replace(/[#*>|\n]/g, ' ') : '' });
    }
    box.innerHTML = hits.slice(0, 8).map(({ p, snippet }) => `<a href="#/${p.slug}">${p.icon ?? ''} ${esc(p.title)}<small>…${esc(snippet)}…</small></a>`).join('') || '<a>Aucun résultat</a>';
    box.style.display = 'block';
  }

  $('#burger').onclick = () => $('#sidebar').classList.toggle('open');
  let t; $('#search').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => search(e.target.value), 200); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) $('#results').style.display = 'none'; });
  window.addEventListener('hashchange', show);

  fetch('pages.json', { cache: 'no-cache' }).then((r) => r.json()).then((data) => {
    index = data; flat = data.sections.flatMap((s) => s.pages);
    show();
  }).catch(() => { $('#page').innerHTML = '<h1>Wiki indisponible</h1><p>Impossible de charger le sommaire.</p>'; });
})();
