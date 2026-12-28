'use strict';

/* Lines (groups) in display order. Change names, blurbs or colours here. */
const LINES = [
  { id: 'everyday', name: 'Everyday', blurb: 'Handy apps for travel, shopping, planning and day-to-day life.' },
  { id: 'turkish', name: 'Turkish community', blurb: 'For Turkish people living in the UK.' },
  { id: 'tabletennis', name: 'Table tennis', blurb: 'For my league, my club mates and the wider table-tennis world.' },
  { id: 'maps', name: 'Community maps', blurb: 'Shared Google Maps lists I curate with the community.' },
];

const all = (window.TOOLS || []).map((t, i) => ({ ...t, id: 't' + i }));
const tools = all.filter((t) => t.line !== 'extras');
const extras = all.filter((t) => t.line === 'extras');
const state = { line: 'all', query: '' };

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) node.append(c);
  return node;
};
const svgEl = (tag, attrs = {}) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const prettyUrl = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const countLabel = (n) => n + (n === 1 ? ' stop' : ' stops');


/* ---------- line map (hero) ---------- */

function drawMap() {
  hideTip();
  const svg = $('#map-svg');
  const box = svg.parentElement.getBoundingClientRect();
  const W = Math.max(320, Math.round(box.width));
  const narrow = W < 640;
  const gap = narrow ? 40 : 46, top = narrow ? 30 : 34;
  const H = top * 2 + gap * (LINES.length - 1);
  const hub = { x: narrow ? 14 : 26, y: H / 2 };
  const runStart = narrow ? 92 : 190;
  const maxStops = Math.max(...LINES.map((l) => tools.filter((t) => t.line === l.id).length));
  const step = Math.min(narrow ? 999 : 96, (W - runStart - 24) / Math.max(1, maxStops - 1));

  svg.textContent = '';
  const title = svgEl('title', { id: 'map-title' });
  title.textContent = 'One coloured line per group of tools; each stop is a tool';
  svg.append(title);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);

  LINES.forEach((line, i) => {
    const y = top + i * gap;
    const stops = tools.filter((t) => t.line === line.id);
    const bendX = hub.x + (narrow ? 26 : 40);
    const runX = runStart - (narrow ? 22 : 40);
    const lastX = runStart + step * (stops.length - 1);
    const g = svgEl('g', { class: 'map-line', 'data-line': line.id, style: `--c: var(--line-${line.id})` });

    const d = `M ${hub.x} ${hub.y} L ${bendX} ${hub.y} L ${runX} ${y} L ${lastX} ${y}`;
    g.append(svgEl('path', { d, class: 'track', pathLength: 1 }));

    const label = svgEl('text', { x: runStart - (narrow ? 8 : 12), y: y - (narrow ? 10 : 13), class: 'map-label' });
    label.textContent = line.name;
    g.append(label);

    stops.forEach((t, j) => {
      const x = runStart + j * step;
      const terminus = j === stops.length - 1;
      const a = svgEl('a', { href: '#' + t.id, class: 'stop' + (terminus ? ' is-terminus' : ''), 'aria-label': t.name + ', ' + line.name + ', stop ' + (j + 1) + ' of ' + stops.length });
      const c = svgEl('circle', { cx: x, cy: y, r: terminus ? 9 : (narrow ? 6 : 7.5) });
      a.append(c);
      a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showTip(t, line, j, stops.length, c); });
      a.addEventListener('pointerleave', hideTip);
      a.addEventListener('focus', () => showTip(t, line, j, stops.length, c));
      a.addEventListener('blur', hideTip);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        setLine('all', false);
        focusTool(t.id);
      });
      g.append(a);
    });

    g.addEventListener('pointerenter', () => svg.classList.add('is-hovering'));
    g.addEventListener('pointerleave', () => svg.classList.remove('is-hovering'));
    if (state.line === line.id) g.classList.add('is-active');
    svg.append(g);
  });

  const hubG = svgEl('g', { class: 'map-hub' });
  hubG.append(svgEl('circle', { cx: hub.x, cy: hub.y, r: narrow ? 11 : 15 }));
  svg.append(hubG);
}

/* ---------- stop tooltip ---------- */

let tip;
function tipEl() {
  if (tip) return tip;
  tip = el('div', { class: 'map-tip', role: 'presentation', 'aria-hidden': 'true' });
  $('#map-svg').parentElement.append(tip);
  return tip;
}

function showTip(t, line, index, count, circle) {
  const node = tipEl();
  node.textContent = '';
  node.style.setProperty('--c', 'var(--line-' + line.id + ')');
  const thumb = t.img ? el('img', { class: 'tip-shot', src: t.img, alt: '', width: '640', height: '430' }) : null;
  node.append(
    thumb,
    el('div', { class: 'tip-body' }, [
      el('p', { class: 'tip-line' }, [el('span', { class: 'tip-dot' }), el('span', { text: line.name + ' · stop ' + (index + 1) + ' of ' + count })]),
      el('p', { class: 'tip-name', text: t.name }),
      el('p', { class: 'tip-desc', text: t.desc || '' }),
      el('p', { class: 'tip-url', text: prettyUrl(t.url) }),
      el('p', { class: 'tip-hint', text: 'Click to jump to it in the list' }),
    ])
  );
  node.classList.add('is-on');

  // place the card above the stop (below if there is no room), kept inside the map's width
  const fig = node.parentElement.getBoundingClientRect();
  const r = circle.getBoundingClientRect();
  const w = node.offsetWidth, h = node.offsetHeight;
  const cx = r.left + r.width / 2 - fig.left;
  const left = Math.min(Math.max(cx - w / 2, 0), Math.max(0, fig.width - w));
  const above = r.top - h - 14 > 8;
  node.style.left = left + 'px';
  node.style.top = (above ? r.top - fig.top - h - 12 : r.bottom - fig.top + 12) + 'px';
  node.dataset.side = above ? 'above' : 'below';
}

function hideTip() { if (tip) tip.classList.remove('is-on'); }

let mapW = 0;
window.addEventListener('resize', () => {
  const w = Math.round($('#map-svg').parentElement.getBoundingClientRect().width);
  if (Math.abs(w - mapW) > 4) { mapW = w; drawMap(); }
});


/* ---------- filters ---------- */

function buildFilters() {
  const wrap = $('#line-filters');
  const make = (id, name, count) => {
    const b = el('button', {
      type: 'button', class: 'chip', 'data-line': id, 'aria-pressed': String(state.line === id),
      style: id === 'all' ? '' : `--c: var(--line-${id})`,
    }, [el('span', { class: 'chip-dot', 'aria-hidden': 'true' }), el('span', { text: name }), el('span', { class: 'chip-count', text: String(count) })]);
    b.addEventListener('click', () => setLine(id));
    return b;
  };
  wrap.append(make('all', 'All lines', tools.length));
  LINES.forEach((l) => wrap.append(make(l.id, l.name, tools.filter((t) => t.line === l.id).length)));
}

function setLine(id, scroll = true) {
  state.line = id;
  document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.line === id)));
  const svg = $('#map-svg');
  svg.classList.toggle('has-active', id !== 'all');
  svg.querySelectorAll('.map-line').forEach((g) => g.classList.toggle('is-active', g.dataset.line === id));
  render();
  if (scroll && id !== 'all') $('#lines').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}


/* ---------- tool list ---------- */

function matches(t) {
  if (state.line !== 'all' && t.line !== state.line) return false;
  if (!state.query) return true;
  const q = state.query.toLowerCase();
  return (t.name + ' ' + t.desc + ' ' + t.url).toLowerCase().includes(q);
}

const ICON = {
  copy: 'M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z',
  check: 'M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z',
};
const icon = (name) => {
  const svg = svgEl('svg', { viewBox: '0 0 256 256', class: 'ico', 'aria-hidden': 'true' });
  svg.append(svgEl('path', { d: ICON[name] }));
  return svg;
};

function toolRow(t) {
  const open = el('a', { class: 'btn btn-open', href: t.url, target: '_blank', rel: 'noopener' }, ['Open']);
  const copy = el('button', { type: 'button', class: 'addr-copy', 'data-url': t.url, 'aria-label': 'Copy link to ' + t.name, title: 'Copy link' }, [icon('copy')]);
  copy.addEventListener('click', () => copyLink(t, copy));
  const field = el('input', { class: 'addr-input', type: 'text', readonly: '', value: prettyUrl(t.url), 'aria-label': 'Address of ' + t.name, spellcheck: 'false' });
  field.addEventListener('focus', () => field.select());

  return el('li', { class: 'tool', id: t.id }, [
    el('span', { class: 'tool-stop', 'aria-hidden': 'true' }),
    el('a', { class: 'tool-shot', href: t.url, target: '_blank', rel: 'noopener', tabindex: '-1', 'aria-hidden': 'true' }, [
      el('img', { src: t.img, alt: '', loading: 'lazy', width: '640', height: '430' }),
    ]),
    el('div', { class: 'tool-main' }, [
      el('h3', { class: 'tool-name' }, [el('a', { href: t.url, target: '_blank', rel: 'noopener', text: t.name })]),
      el('p', { class: 'tool-desc', text: t.desc }),
      el('div', { class: 'tool-foot' }, [
        el('div', { class: 'addr' }, [field, copy]),
        open,
      ]),
    ]),
  ]);
}

function render() {
  const wrap = $('#lines');
  wrap.textContent = '';
  let shown = 0;

  LINES.forEach((line) => {
    const list = tools.filter((t) => t.line === line.id && matches(t));
    if (!list.length) return;
    shown += list.length;
    const section = el('section', { class: 'line', 'data-line': line.id, style: `--c: var(--line-${line.id})`, 'aria-labelledby': 'h-' + line.id }, [
      el('header', { class: 'line-head' }, [
        el('span', { class: 'line-terminus', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('h2', { class: 'line-name', id: 'h-' + line.id }, [line.name, el('span', { class: 'line-count', text: countLabel(list.length) })]),
          el('p', { class: 'line-blurb', text: line.blurb }),
        ]),
      ]),
      el('ol', { class: 'line-stops' }, list.map(toolRow)),
    ]);
    wrap.append(section);
  });

  // curated directories use the same section and row format as the lines above
  const ex = extras.filter((t) => state.line === 'all' && matches(t));
  if (ex.length) {
    wrap.append(el('section', { class: 'line line-curated', 'data-line': 'curated', style: '--c: var(--ink)', 'aria-labelledby': 'h-curated' }, [
      el('header', { class: 'line-head' }, [
        el('span', { class: 'line-terminus', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('h2', { class: 'line-name', id: 'h-curated' }, ['Curated directories', el('span', { class: 'line-count', text: countLabel(ex.length) })]),
          el('p', { class: 'line-blurb', text: 'Hand-picked lists of the best content and resources, which I keep up to date.' }),
        ]),
      ]),
      el('ol', { class: 'line-stops' }, ex.map(toolRow)),
    ]));
  }

  $('#empty').hidden = shown + ex.length > 0;
}

function focusTool(id) {
  render();
  const row = document.getElementById(id);
  if (!row) return;
  row.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  row.classList.remove('is-flash'); void row.offsetWidth; row.classList.add('is-flash');
  const link = row.querySelector('.tool-name a');
  if (link) link.focus({ preventScroll: true });
}


/* ---------- copy link ---------- */

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const ta = el('textarea', { readonly: '' }); ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    ok ? resolve() : reject(new Error('copy failed'));
  });
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 1800);
}

function copyLink(tool, btn) {
  const iconBtn = btn.classList.contains('addr-copy');
  copyText(tool.url).then(() => {
    if (iconBtn) {
      btn.classList.add('is-done');
      btn.replaceChildren(icon('check'));
      toast('Link to ' + tool.name + ' copied');
      setTimeout(() => { btn.classList.remove('is-done'); btn.replaceChildren(icon('copy')); }, 1600);
      return;
    }
    btn.textContent = 'Copied';
    btn.classList.add('is-done');
    toast('Link to ' + tool.name + ' copied');
    setTimeout(() => { btn.textContent = 'Copy link'; btn.classList.remove('is-done'); }, 1600);
  }).catch(() => {
    // Clipboard blocked: select the address on the page so it can be copied by hand.
    const field = btn.closest('.tool-main') && btn.closest('.tool-main').querySelector('.addr-input');
    if (field) field.select();
    const urlEl = !field && btn.closest('.tool-main') && btn.closest('.tool-main').querySelector('.tool-url');
    if (urlEl) { const r = document.createRange(); r.selectNodeContents(urlEl); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    toast("Couldn't copy the link. It's selected, so you can copy it by hand.");
  });
}


/* ---------- search ---------- */

function initSearch() {
  const input = $('#search');
  input.addEventListener('input', () => { state.query = input.value.trim(); render(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
      e.preventDefault(); input.focus();
    }
    if (e.key === 'Escape' && document.activeElement === input) { input.value = ''; state.query = ''; render(); input.blur(); }
  });
  $('#clear').addEventListener('click', () => { input.value = ''; state.query = ''; setLine('all', false); input.focus(); });
}


/* ---------- boot ---------- */

drawMap();
mapW = Math.round($('#map-svg').parentElement.getBoundingClientRect().width);
buildFilters();
render();
initSearch();

// Sections rise and fade in once as they scroll into view. Only the first render is revealed, so filtering never hides content.
(function () {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.line, .support').forEach(function (el) { el.classList.add('reveal'); io.observe(el); });
})();
requestAnimationFrame(() => document.documentElement.classList.add('is-ready'));
