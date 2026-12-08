(() => {
  'use strict';

  const SORTS = [
    { label: 'Default order', key: null, dir: 1 },
    { label: 'Calories, low to high', key: 'kcal', dir: 1 },
    { label: 'Protein, high to low', key: 'protein', dir: -1 },
    { label: 'Carbs, low to high', key: 'carbs', dir: 1 },
    { label: 'Fat, low to high', key: 'fat', dir: 1 },
    { label: 'Fibre, high to low', key: 'fibre', dir: -1 },
    { label: 'Price, low to high', key: 'price', dir: 1 }
  ];
  const ROWS = [
    ['kcal', 'Energy', 'kcal'], ['fat', 'Fat', 'g'], ['sat', 'of which saturates', 'g'],
    ['carbs', 'Carbohydrate', 'g'], ['sugars', 'of which sugars', 'g'], ['fibre', 'Fibre', 'g'],
    ['protein', 'Protein', 'g'], ['salt', 'Salt', 'g']
  ];
  const icon = (color, paths) =>
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="' + color +
    '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  const ICONS = {
    protein: icon('#A8402F', '<path d="M5 10c0-3 3-6 7-6 5 0 8 3 8 7 0 5-4 9-9 9-4 0-6-3-6-6z"/><circle cx="13" cy="11" r="2.4"/>'),
    fat: icon('#6F6A12', '<path d="M10 2h4v3l1.5 3v12a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V8L10 5z"/><path d="M8.5 12h7M8.5 17h7"/>'),
    carbs: icon('#8A5A1C', '<path d="M4 10a3 3 0 0 1 2-5h12a3 3 0 0 1 2 5v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M9 11v4M15 11v4"/>'),
    fibre: icon('#3A7A33', '<path d="M5 19C5 10 10 4 20 4c0 10-5 16-13 16"/><path d="M5 19c3-4 6-7 10-9"/>')
  };
  const PLATE = '<svg width="68" height="68" viewBox="0 0 72 72" aria-hidden="true"><ellipse cx="36" cy="46" rx="30" ry="12" fill="#CFC5AE" opacity=".55"/><path d="M8 40a28 22 0 0 0 56 0z" fill="#CFC5AE"/><circle cx="26" cy="30" r="5" fill="#CFC5AE" opacity=".7"/><circle cx="40" cy="26" r="6" fill="#CFC5AE" opacity=".7"/></svg>';
  const CYCLE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14-4M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14 4M20 20v-4h-4"/></svg>';
  const CLOSE = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15" stroke="#1F2A24" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';

  const state = { cat: 'All', store: 'All', sort: 0 };
  let products = [];
  let config = { gbpHuf: 420, categories: [], updated: '' };
  let imgStatus = {};
  let openId = null;
  let lastFocus = null;

  const app = document.getElementById('app');
  const root = document.getElementById('sheet-root');

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => {
    if (v == null) return null;
    const n = parseFloat(String(v).replace('<', ''));
    return isNaN(n) ? null : n;
  };
  const gbp = (v) => '£' + v.toFixed(2);
  const huf = (v) => v == null ? '' : '≈ ' + (Math.round(v * (config.gbpHuf || 420) / 5) * 5) + ' Ft';
  const fmtRaw = (raw, unit) => raw == null ? '–' : esc(raw) + (unit === 'kcal' ? ' kcal' : ' g');
  const scale = (raw, unit, g) => {
    const v = num(raw);
    if (v == null) return '–';
    const s = v * g / 100;
    const t = unit === 'kcal' ? String(Math.round(s)) : String(Math.round(s * (s < 1 ? 100 : 10)) / (s < 1 ? 100 : 10));
    return (String(raw).startsWith('<') ? '<' : '') + t + (unit === 'kcal' ? ' kcal' : ' g');
  };
  const basisOf = (p) => p.perServing
    ? { n: p.perServing, label: (p.servingLabel || 'Per serving').toLowerCase() }
    : { n: p.per100, label: 'per 100 g' };
  const priceOf = (p) => (p.price && p.price.gbp != null) ? p.price.gbp : null;
  const imageSrc = (p) => {
    const st = imgStatus[p.id];
    if (st && st.ok) return st.file;
    return (p.image && p.image.remote) || null;
  };
  const dateText = (iso) => {
    if (!iso) return null;
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  function sortValue(p, key) {
    if (key === 'price') return priceOf(p);
    return num(basisOf(p).n[key]);
  }

  function visibleProducts() {
    let list = products.filter((p) =>
      (state.cat === 'All' || p.category === state.cat) &&
      (state.store === 'All' || p.store === state.store));
    const mode = SORTS[state.sort];
    if (mode.key) {
      list = list.map((p, i) => ({ p, i })).sort((a, b) => {
        const va = sortValue(a.p, mode.key);
        const vb = sortValue(b.p, mode.key);
        if (va == null && vb == null) return a.i - b.i;
        if (va == null) return 1;
        if (vb == null) return -1;
        return (va - vb) * mode.dir || a.i - b.i;
      }).map((x) => x.p);
    }
    return list;
  }

  function imgTag(p) {
    const src = imageSrc(p);
    return src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
  }

  function macro(kind, label, v) {
    return '<span class="m">' + ICONS[kind] + '<span>' + (v == null ? '–' : esc(v)) +
      '</span><span class="sr">grams of ' + label + '</span></span>';
  }

  function card(p) {
    const b = basisOf(p);
    const price = priceOf(p);
    return '<button class="card" data-id="' + esc(p.id) + '">' +
      '<div class="photo">' + PLATE + imgTag(p) + '</div>' +
      '<div class="cbody">' +
      '<span class="tag ' + (p.store === 'M&S' ? 'ms' : 'sb') + '">' + esc(p.store) + '</span>' +
      '<span class="name">' + esc(p.name) + '</span>' +
      '<span class="size">' + esc(p.size) + '</span>' +
      '<div class="priceRow"><span class="price' + (price == null ? ' unk' : '') + '">' +
      (price == null ? 'Price unknown' : gbp(price)) + '</span><span class="huf">' + huf(price) + '</span></div>' +
      '<div class="macros"><div class="kcal"><b>' + fmtRaw(b.n.kcal, 'kcal') + '</b><small>' + esc(b.label) + '</small></div>' +
      '<div class="mrow">' + macro('protein', 'protein', b.n.protein) + macro('fat', 'fat', b.n.fat) +
      macro('carbs', 'carbohydrate', b.n.carbs) + macro('fibre', 'fibre', b.n.fibre) + '</div></div>' +
      '</div></button>';
  }

  function render() {
    const stores = ['All'].concat(Array.from(new Set(products.map((p) => p.store))));
    const cats = ['All'].concat((config.categories || []).filter((c) => products.some((p) => p.category === c)));
    const extra = Array.from(new Set(products.map((p) => p.category))).filter((c) => c && cats.indexOf(c) < 0);
    const allCats = cats.concat(extra);
    const mode = SORTS[state.sort];
    const list = visibleProducts();
    app.innerHTML =
      '<div><h1>basketcase</h1><p class="sub">Easy things to cook from the shelves. Check the date on each price.</p></div>' +
      '<div class="filters"><div class="chips">' +
      stores.map((s) => '<button class="chip store" data-store="' + esc(s) + '" aria-pressed="' + (state.store === s) + '">' + (s === 'All' ? 'All stores' : esc(s)) + '</button>').join('') +
      '</div><div class="chips">' +
      allCats.map((c) => '<button class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (state.cat === c) + '">' + esc(c) + '</button>').join('') +
      '</div></div>' +
      '<button class="sort" data-sort data-active="' + (state.sort !== 0) + '" aria-label="Sort order: ' + esc(mode.label) + '. Tap to change.">' + CYCLE + '<span>Sort: ' + esc(mode.label) + '</span></button>' +
      (list.length ? '<div class="grid">' + list.map(card).join('') + '</div>' : '<p class="empty">Nothing here yet.</p>') +
      '<p class="note">Forint amounts are rough, at about ' + esc(config.gbpHuf) + ' Ft per £1. Prices come from store pages and may be out of date. Always check the pack for allergens.' +
      (config.updated ? ' List updated ' + esc(dateText(config.updated)) + '.' : '') + '</p>';
  }

  function sheetHtml(p) {
    const hasServing = !!p.perServing;
    const price = priceOf(p);
    const checked = p.price && p.price.asOf ? 'Price checked ' + dateText(p.price.asOf) + ' (copy of the store page).' : 'Price check date unknown.';
    const rows = ROWS.map((r) =>
      '<tr><td>' + r[1] + '</td>' +
      (hasServing ? '<td class="strong">' + fmtRaw(p.perServing[r[0]], r[2]) + '</td>' : '') +
      '<td>' + fmtRaw(p.per100[r[0]], r[2]) + '</td>' +
      '<td class="custom" data-key="' + r[0] + '" data-unit="' + r[2] + '"></td></tr>').join('');
    return '<div class="overlay"><button class="backdrop" data-close aria-label="Close"></button>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(p.name) + '">' +
      '<div class="shead"><div>' +
      '<span class="tag ' + (p.store === 'M&S' ? 'ms' : 'sb') + '" style="align-self:flex-start">' + esc(p.store) + '</span>' +
      '<h2>' + esc(p.name) + '</h2><span class="size">' + esc(p.size) + '</span>' +
      '<div class="priceRow"><span class="price' + (price == null ? ' unk' : '') + '" style="font-size:18px">' + (price == null ? 'Price unknown' : gbp(price)) + '</span>' +
      '<span class="huf" style="font-size:14px">' + huf(price) + '</span></div>' +
      '<span class="small">' + esc(checked) + '</span></div>' +
      '<button class="closebtn" data-close aria-label="Close" id="sheet-close">' + CLOSE + '</button></div>' +
      '<details open><summary>Nutrition</summary><table><thead><tr><th></th>' +
      (hasServing ? '<th>' + esc(p.servingLabel || 'Per serving') + '</th>' : '') +
      '<th>Per 100 g</th><th class="cust"><label><span class="sr">Amount in grams</span>' +
      '<input id="grams" type="number" inputmode="decimal" min="0" value="200">g</label></th></tr></thead><tbody>' + rows + '</tbody></table></details>' +
      '<details open><summary>Ingredients</summary><p>' + (p.ingredients ? esc(p.ingredients) : 'Not listed on the store page.') + '</p>' +
      (p.allergens ? '<p><b>Allergens:</b> ' + esc(p.allergens) + '</p>' : '') + '</details>' +
      '<details open><summary>How to cook it</summary>' +
      (p.prep && p.prep.length ? '<ol>' + p.prep.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '<p>No cooking instructions on the store page.</p>') +
      (p.storage ? '<p><b>Storage:</b> ' + esc(p.storage) + '</p>' : '') + '</details>' +
      '<p class="small"><a href="' + esc(p.url) + '" target="_blank" rel="noopener">Open on the store site</a> for today\'s price. Always check the pack for allergens.</p>' +
      '</div></div>';
  }

  function updateCustom(p) {
    const input = document.getElementById('grams');
    if (!input) return;
    const g = Math.max(0, parseFloat(input.value) || 0);
    root.querySelectorAll('.custom').forEach((td) => {
      td.textContent = scale(p.per100[td.dataset.key], td.dataset.unit, g);
    });
  }

  function openSheet(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    openId = id;
    lastFocus = document.activeElement;
    root.innerHTML = sheetHtml(p);
    document.body.style.overflow = 'hidden';
    updateCustom(p);
    const c = document.getElementById('sheet-close');
    if (c) c.focus();
  }

  function closeSheet() {
    openId = null;
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-store],[data-cat],[data-sort],[data-id]');
    if (!t) return;
    if (t.hasAttribute('data-store')) { state.store = t.dataset.store; render(); }
    else if (t.hasAttribute('data-cat')) { state.cat = t.dataset.cat; render(); }
    else if (t.hasAttribute('data-sort')) { state.sort = (state.sort + 1) % SORTS.length; render(); }
    else if (t.hasAttribute('data-id')) { openSheet(t.dataset.id); }
  });

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeSheet();
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'grams') updateCustom(products.find((x) => x.id === openId));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openId) closeSheet();
  });
  // A hotlinked image that fails to load just disappears, leaving the plate.
  document.addEventListener('error', (e) => {
    if (e.target && e.target.tagName === 'IMG') e.target.remove();
  }, true);

  const getJson = (url, fallback) =>
    fetch(url).then((r) => r.ok ? r.json() : fallback).catch(() => fallback);

  Promise.all([
    getJson('data/products.json', null),
    getJson('data/config.json', config),
    getJson('data/image-status.json', {})
  ]).then(([prods, cfg, st]) => {
    if (!prods) { app.innerHTML = '<p class="empty">Could not load the product list.</p>'; return; }
    products = prods;
    config = Object.assign(config, cfg);
    imgStatus = st || {};
    render();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
