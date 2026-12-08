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
  const DOTS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

  // ---------- state ----------
  const UI_KEY = 'basketcase:ui';
  const state = { view: 'meals', store: 'All', sort: 0, trayOpen: true };
  let products = [];
  let byId = {};
  let config = { gbpHuf: 420, categories: [], updated: '' };
  let imgStatus = {};
  let plan = { titles: [] };
  let openId = null;
  let lastFocus = null;
  let dialog = null;
  let dragging = false;
  let sortables = [];

  const app = document.getElementById('app');
  const root = document.getElementById('sheet-root');

  // ---------- small helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 8);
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
    const k = s < 1 ? 100 : 10;
    const t = unit === 'kcal' ? String(Math.round(s)) : String(Math.round(s * k) / k);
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

  let toastTimer = null;
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 2400);
  }

  // ---------- saved plan (this phone's browser) ----------
  const PLAN_KEY = 'basketcase:plan:v1';

  function normalizePlan(o) {
    if (!o || !Array.isArray(o.titles)) return null;
    const str = (s) => String(s == null ? '' : s).trim().slice(0, 80);
    const ids = (a) => Array.isArray(a) ? Array.from(new Set(a.filter((x) => typeof x === 'string'))) : [];
    return {
      titles: o.titles.map((t) => ({
        id: str(t && t.id) || uid(),
        name: str(t && t.name) || 'Untitled',
        items: ids(t && t.items),
        subs: (Array.isArray(t && t.subs) ? t.subs : []).map((s) => ({
          id: str(s && s.id) || uid(),
          name: str(s && s.name) || 'Untitled',
          items: ids(s && s.items)
        }))
      }))
    };
  }
  function loadPlan() {
    try {
      const raw = localStorage.getItem(PLAN_KEY);
      if (raw) { const p = normalizePlan(JSON.parse(raw)); if (p) return p; }
    } catch (e) { /* fall through */ }
    return { titles: [] };
  }
  function savePlan() {
    try { localStorage.setItem(PLAN_KEY, JSON.stringify({ titles: plan.titles })); }
    catch (e) { toast('Could not save the plan on this device.'); }
  }
  function loadUi() {
    try {
      const u = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
      if (u.view === 'meals' || u.view === 'cats') state.view = u.view;
    } catch (e) { /* ignore */ }
  }
  function saveUi() {
    try { localStorage.setItem(UI_KEY, JSON.stringify({ view: state.view })); } catch (e) { /* ignore */ }
  }

  // ---------- plan helpers ----------
  const findTitle = (tid) => plan.titles.find((t) => t.id === tid);
  function listFor(key) {
    if (!key || key === 'tray') return null;
    const parts = key.split(':');
    const t = findTitle(parts[0]);
    if (!t) return null;
    if (parts[1] === 'd') return t.items;
    const s = t.subs.find((x) => x.id === parts[1]);
    return s ? s.items : null;
  }
  function zoneLabel(key) {
    const parts = String(key).split(':');
    const t = findTitle(parts[0]);
    if (!t) return 'that section';
    if (parts[1] === 'd') return t.name;
    const s = t.subs.find((x) => x.id === parts[1]);
    return s ? t.name + ' › ' + s.name : t.name;
  }
  function placedIds() {
    const set = new Set();
    plan.titles.forEach((t) => {
      t.items.forEach((i) => set.add(i));
      t.subs.forEach((s) => s.items.forEach((i) => set.add(i)));
    });
    return set;
  }
  function destinations() {
    const out = [];
    plan.titles.forEach((t) => {
      if (!t.subs.length || t.items.length) out.push({ key: t.id + ':d', label: t.name + (t.subs.length ? ' (no subtitle)' : '') });
      t.subs.forEach((s) => out.push({ key: t.id + ':' + s.id, label: t.name + ' › ' + s.name }));
    });
    return out;
  }
  function commit() { savePlan(); render(); }
  function addTo(key, id) {
    const list = listFor(key);
    if (!list) return false;
    if (list.indexOf(id) >= 0) { toast('Already in ' + zoneLabel(key)); return false; }
    list.push(id);
    return true;
  }
  function removeFrom(key, id) {
    const list = listFor(key);
    if (!list) return;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
  }
  function swap(arr, i, j) {
    if (i < 0 || j < 0 || i >= arr.length || j >= arr.length) return;
    const x = arr[i]; arr[i] = arr[j]; arr[j] = x;
  }

  // ---------- sorting and filtering ----------
  function sortValue(p, key) {
    if (key === 'price') return priceOf(p);
    return num(basisOf(p).n[key]);
  }
  function arrange(list) {
    let out = list.filter((p) => state.store === 'All' || p.store === state.store);
    const mode = SORTS[state.sort];
    if (mode.key) {
      out = out.map((p, i) => ({ p, i })).sort((a, b) => {
        const va = sortValue(a.p, mode.key);
        const vb = sortValue(b.p, mode.key);
        if (va == null && vb == null) return a.i - b.i;
        if (va == null) return 1;
        if (vb == null) return -1;
        return (va - vb) * mode.dir || a.i - b.i;
      }).map((x) => x.p);
    }
    return out;
  }

  // ---------- cards ----------
  function imgTag(p) {
    const src = imageSrc(p);
    return src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
  }
  function macro(kind, label, v) {
    return '<span class="m">' + ICONS[kind] + '<span>' + (v == null ? '–' : esc(v)) +
      '</span><span class="sr">grams of ' + label + '</span></span>';
  }
  function card(p, zone) {
    const b = basisOf(p);
    const price = priceOf(p);
    return '<div class="card" data-id="' + esc(p.id) + '">' +
      '<button class="cardmain" data-open="' + esc(p.id) + '">' +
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
      '</div></button>' +
      '<button class="cardmenu" data-menu="' + esc(p.id) + '" data-zone="' + esc(zone || '') + '" aria-label="Options for ' + esc(p.name) + '"><span>' + DOTS + '</span></button>' +
      '</div>';
  }
  const zoneHtml = (key, list) =>
    '<div class="zone grid" data-zone="' + esc(key) + '">' + arrange(list).map((p) => card(p, key)).join('') + '</div>';

  // ---------- views ----------
  function mealsHtml() {
    const placed = placedIds();
    const unsorted = products.filter((p) => !placed.has(p.id));
    let h = '';
    if (!plan.titles.length) {
      h += '<p class="note">Add a meal title, then drag products into it. Press and hold a card to drag it, or tap the ⋯ on a card to move or copy it.</p>';
    }
    plan.titles.forEach((t) => {
      h += '<section class="meal"><div class="mealhead"><h2>' + esc(t.name) + '</h2>' +
        '<button class="mbtn" data-tmenu="' + esc(t.id) + '" aria-label="Options for ' + esc(t.name) + '">' + DOTS + '</button></div>';
      if (!t.subs.length || t.items.length) {
        h += zoneHtml(t.id + ':d', t.items.map((i) => byId[i]).filter(Boolean));
      }
      t.subs.forEach((s) => {
        h += '<div class="subhead"><h3>' + esc(s.name) + '</h3>' +
          '<button class="mbtn" data-smenu="' + esc(t.id + ':' + s.id) + '" aria-label="Options for ' + esc(s.name) + '">' + DOTS + '</button></div>' +
          zoneHtml(t.id + ':' + s.id, s.items.map((i) => byId[i]).filter(Boolean));
      });
      h += '</section>';
    });
    h += '<button class="addtitle" data-addtitle>+ Add meal title</button>';
    h += '<details class="tray"' + (state.trayOpen ? ' open' : '') + '><summary>Unsorted (' + unsorted.length + ')</summary>' +
      zoneHtml('tray', unsorted) + '</details>';
    return h;
  }

  function catsHtml() {
    const order = (config.categories || []).slice();
    products.forEach((p) => { if (p.category && order.indexOf(p.category) < 0) order.push(p.category); });
    let h = '';
    order.forEach((c) => {
      const list = arrange(products.filter((p) => p.category === c));
      if (!list.length) return;
      h += '<section class="catsec"><h2 class="cathead">' + esc(c) + ' <span>' + list.length + '</span></h2>' +
        '<div class="grid">' + list.map((p) => card(p, '')).join('') + '</div></section>';
    });
    return h || '<p class="empty">Nothing here yet.</p>';
  }

  function render() {
    destroySortables();
    const stores = ['All'].concat(Array.from(new Set(products.map((p) => p.store))));
    const mode = SORTS[state.sort];
    app.innerHTML =
      '<div><h1>basketcase</h1><p class="sub">Easy things to cook from the shelves. Check the date on each price.</p></div>' +
      '<div class="seg" role="group" aria-label="View">' +
      '<button data-view="meals" aria-pressed="' + (state.view === 'meals') + '">Meals</button>' +
      '<button data-view="cats" aria-pressed="' + (state.view === 'cats') + '">Categories</button></div>' +
      '<div class="chips">' +
      stores.map((s) => '<button class="chip store" data-store="' + esc(s) + '" aria-pressed="' + (state.store === s) + '">' + (s === 'All' ? 'All stores' : esc(s)) + '</button>').join('') +
      '</div>' +
      '<button class="sort" data-sort data-active="' + (state.sort !== 0) + '" aria-label="Sort order: ' + esc(mode.label) + '. Tap to change.">' + CYCLE + '<span>Sort: ' + esc(mode.label) + '</span></button>' +
      (state.view === 'meals' ? mealsHtml() : catsHtml()) +
      '<p class="note">Forint amounts are rough, at about ' + esc(config.gbpHuf) + ' Ft per £1. Prices come from store pages and may be out of date. Always check the pack for allergens.' +
      (config.updated ? ' List updated ' + esc(dateText(config.updated)) + '.' : '') + '</p>' +
      (state.view === 'meals' ? '<div class="backup"><button class="chip" data-export>Export plan</button><button class="chip" data-import>Import plan</button>' +
        '<input id="importfile" type="file" accept=".json,application/json" hidden></div>' : '');
    const tray = app.querySelector('.tray');
    if (tray) tray.addEventListener('toggle', () => { state.trayOpen = tray.open; });
    if (state.view === 'meals') initSortables();
  }

  // ---------- drag and drop ----------
  function destroySortables() {
    sortables.forEach((s) => { try { s.destroy(); } catch (e) { /* ignore */ } });
    sortables = [];
  }
  function initSortables() {
    if (typeof Sortable === 'undefined') return;
    app.querySelectorAll('.zone').forEach((el) => {
      sortables.push(Sortable.create(el, {
        group: 'plan',
        sort: el.dataset.zone !== 'tray',
        animation: 150,
        delay: 220,
        delayOnTouchOnly: true,
        touchStartThreshold: 6,
        forceFallback: true,
        fallbackOnBody: true,
        filter: '.cardmenu',
        preventOnFilter: false,
        ghostClass: 'ghost',
        onStart: () => { dragging = true; },
        onEnd: onDragEnd
      }));
    });
  }
  function onDragEnd(evt) {
    setTimeout(() => { dragging = false; }, 60);
    const id = evt.item.dataset.id;
    const from = evt.from.dataset.zone;
    const to = evt.to.dataset.zone;
    const reorderable = state.sort === 0 && state.store === 'All';
    if (from === to) {
      if (to !== 'tray' && reorderable && evt.oldIndex !== evt.newIndex) {
        const l = listFor(to);
        if (l) { const i = l.indexOf(id); if (i >= 0) { l.splice(i, 1); l.splice(evt.newIndex, 0, id); } }
        commit();
      } else { render(); }
      return;
    }
    if (to === 'tray') {
      removeFrom(from, id);
      commit();
      return;
    }
    const tl = listFor(to);
    if (!tl) { render(); return; }
    if (tl.indexOf(id) >= 0) { toast('Already in ' + zoneLabel(to)); render(); return; }
    if (reorderable) tl.splice(Math.min(evt.newIndex, tl.length), 0, id); else tl.push(id);
    removeFrom(from, id);
    commit();
  }

  // ---------- dialogs ----------
  function openModal(inner, label) {
    if (dialog) { const d = dialog; dialog = null; d.resolve(null); }
    lastFocus = document.activeElement;
    root.innerHTML = '<div class="overlay"><button class="backdrop" data-close aria-label="Close"></button>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + inner + '</div></div>';
    document.body.style.overflow = 'hidden';
  }
  function closeSheet(result) {
    const d = dialog;
    dialog = null;
    openId = null;
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
    if (d) d.resolve(result === undefined ? null : result);
  }
  function choose(title, options) {
    return new Promise((resolve) => {
      openModal('<div class="shead"><h2>' + esc(title) + '</h2><button class="closebtn" data-close aria-label="Close">' + CLOSE + '</button></div>' +
        '<div class="opts">' + options.map((o, i) =>
          '<button class="opt' + (o.danger ? ' danger' : '') + '" data-opt="' + i + '">' + esc(o.label) + '</button>').join('') + '</div>', title);
      dialog = { resolve, options };
      const first = root.querySelector('.opt');
      if (first) first.focus();
    });
  }
  function askText(title, value) {
    return new Promise((resolve) => {
      openModal('<form data-form><div class="shead"><h2>' + esc(title) + '</h2><button type="button" class="closebtn" data-close aria-label="Close">' + CLOSE + '</button></div>' +
        '<label class="field"><span class="sr">Name</span><input id="textin" type="text" maxlength="80" value="' + esc(value || '') + '" autocomplete="off"></label>' +
        '<div class="row"><button type="button" class="opt" data-close>Cancel</button><button type="submit" class="opt primary">Save</button></div></form>', title);
      dialog = { resolve };
      const i = document.getElementById('textin');
      if (i) { i.focus(); i.select(); }
    });
  }

  // ---------- menus ----------
  async function cardMenu(id, key) {
    const p = byId[id];
    if (!p) return;
    const inGroup = key && key !== 'tray' && listFor(key);
    const opts = inGroup
      ? [{ label: 'Move to…', value: 'move' }, { label: 'Copy to…', value: 'copy' }, { label: 'Remove from here', value: 'remove' }]
      : [{ label: 'Add to a meal…', value: 'copy' }];
    opts.push({ label: 'Open details', value: 'open' });
    const a = await choose(p.name, opts);
    if (!a) return;
    if (a === 'open') { openSheet(id); return; }
    if (a === 'remove') { removeFrom(key, id); commit(); return; }
    const dests = destinations().filter((d) => d.key !== key);
    if (!dests.length) { toast('Add a meal title first.'); return; }
    const dest = await choose(a === 'move' ? 'Move to' : 'Add to', dests.map((d) => ({ label: d.label, value: d.key })));
    if (!dest) return;
    if (!addTo(dest, id)) return;
    if (a === 'move' && inGroup) removeFrom(key, id);
    commit();
    toast((a === 'move' ? 'Moved to ' : 'Added to ') + zoneLabel(dest));
  }
  async function titleMenu(tid) {
    const t = findTitle(tid);
    if (!t) return;
    const a = await choose(t.name, [
      { label: 'Add subtitle', value: 'sub' }, { label: 'Rename', value: 'rename' },
      { label: 'Move up', value: 'up' }, { label: 'Move down', value: 'down' },
      { label: 'Delete title', value: 'del', danger: true }]);
    if (!a) return;
    const i = plan.titles.indexOf(t);
    if (a === 'sub') {
      const n = await askText('New subtitle');
      if (n) { t.subs.push({ id: uid(), name: n, items: [] }); commit(); }
    } else if (a === 'rename') {
      const n = await askText('Rename title', t.name);
      if (n) { t.name = n; commit(); }
    } else if (a === 'up') { swap(plan.titles, i, i - 1); commit(); }
    else if (a === 'down') { swap(plan.titles, i, i + 1); commit(); }
    else if (a === 'del') {
      const ok = await choose('Delete "' + t.name + '"?', [
        { label: 'Delete it and its subtitles', value: 'y', danger: true }, { label: 'Cancel', value: null }]);
      if (ok === 'y') { plan.titles.splice(i, 1); commit(); }
    }
  }
  async function subMenu(key) {
    const parts = key.split(':');
    const t = findTitle(parts[0]);
    const s = t && t.subs.find((x) => x.id === parts[1]);
    if (!s) return;
    const a = await choose(t.name + ' › ' + s.name, [
      { label: 'Rename', value: 'rename' }, { label: 'Move up', value: 'up' }, { label: 'Move down', value: 'down' },
      { label: 'Delete subtitle', value: 'del', danger: true }]);
    if (!a) return;
    const i = t.subs.indexOf(s);
    if (a === 'rename') {
      const n = await askText('Rename subtitle', s.name);
      if (n) { s.name = n; commit(); }
    } else if (a === 'up') { swap(t.subs, i, i - 1); commit(); }
    else if (a === 'down') { swap(t.subs, i, i + 1); commit(); }
    else if (a === 'del') {
      const ok = await choose('Delete "' + s.name + '"?', [
        { label: 'Delete subtitle', value: 'y', danger: true }, { label: 'Cancel', value: null }]);
      if (ok === 'y') { t.subs.splice(i, 1); commit(); }
    }
  }
  async function addTitle() {
    const n = await askText('New meal title');
    if (n) { plan.titles.push({ id: uid(), name: n, items: [], subs: [] }); commit(); }
  }

  // ---------- backup ----------
  function exportPlan() {
    const blob = new Blob([JSON.stringify({ version: 1, titles: plan.titles }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'basketcase-plan.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importPlanFile(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      let np = null;
      try { np = normalizePlan(JSON.parse(reader.result)); } catch (e) { np = null; }
      if (!np) { toast('That file is not a basketcase plan.'); return; }
      const ok = await choose('Replace your current plan?', [
        { label: 'Replace with the imported plan', value: 'y', danger: true }, { label: 'Cancel', value: null }]);
      if (ok === 'y') { plan = np; commit(); toast('Plan imported.'); }
    };
    reader.readAsText(file);
  }

  // ---------- product pop-up ----------
  function sheetHtml(p) {
    const hasServing = !!p.perServing;
    const price = priceOf(p);
    const checked = p.price && p.price.asOf ? 'Price checked ' + dateText(p.price.asOf) + ' (copy of the store page).' : 'Price check date unknown.';
    const rows = ROWS.map((r) =>
      '<tr><td>' + r[1] + '</td>' +
      (hasServing ? '<td class="strong">' + fmtRaw(p.perServing[r[0]], r[2]) + '</td>' : '') +
      '<td>' + fmtRaw(p.per100[r[0]], r[2]) + '</td>' +
      '<td class="custom" data-key="' + r[0] + '" data-unit="' + r[2] + '"></td></tr>').join('');
    return '<div class="shead"><div>' +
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
      '<p class="small"><a href="' + esc(p.url) + '" target="_blank" rel="noopener">Open on the store site</a> for today\'s price. Always check the pack for allergens.</p>';
  }
  function updateCustom(p) {
    const input = document.getElementById('grams');
    if (!input || !p) return;
    const g = Math.max(0, parseFloat(input.value) || 0);
    root.querySelectorAll('.custom').forEach((td) => {
      td.textContent = scale(p.per100[td.dataset.key], td.dataset.unit, g);
    });
  }
  function openSheet(id) {
    const p = byId[id];
    if (!p) return;
    openModal(sheetHtml(p), p.name);
    openId = id;
    updateCustom(p);
    const c = document.getElementById('sheet-close');
    if (c) c.focus();
  }

  // ---------- events ----------
  app.addEventListener('click', (e) => {
    if (dragging) return;
    const t = e.target.closest('[data-view],[data-store],[data-sort],[data-open],[data-menu],[data-tmenu],[data-smenu],[data-addtitle],[data-export],[data-import]');
    if (!t) return;
    if (t.hasAttribute('data-view')) { state.view = t.dataset.view; saveUi(); render(); }
    else if (t.hasAttribute('data-store')) { state.store = t.dataset.store; render(); }
    else if (t.hasAttribute('data-sort')) { state.sort = (state.sort + 1) % SORTS.length; render(); }
    else if (t.hasAttribute('data-open')) { openSheet(t.dataset.open); }
    else if (t.hasAttribute('data-menu')) { cardMenu(t.dataset.menu, t.dataset.zone); }
    else if (t.hasAttribute('data-tmenu')) { titleMenu(t.dataset.tmenu); }
    else if (t.hasAttribute('data-smenu')) { subMenu(t.dataset.smenu); }
    else if (t.hasAttribute('data-addtitle')) { addTitle(); }
    else if (t.hasAttribute('data-export')) { exportPlan(); }
    else if (t.hasAttribute('data-import')) { const f = document.getElementById('importfile'); if (f) f.click(); }
  });
  app.addEventListener('change', (e) => {
    if (e.target.id === 'importfile' && e.target.files && e.target.files[0]) {
      importPlanFile(e.target.files[0]);
      e.target.value = '';
    }
  });
  root.addEventListener('click', (e) => {
    const o = e.target.closest('[data-opt]');
    if (o && dialog && dialog.options) { closeSheet(dialog.options[Number(o.dataset.opt)].value); return; }
    if (e.target.closest('[data-close]')) closeSheet(null);
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const i = document.getElementById('textin');
    const v = i ? i.value.trim().slice(0, 80) : '';
    closeSheet(v || null);
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'grams') updateCustom(byId[openId]);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.firstChild) closeSheet(null);
  });
  // A hotlinked image that fails to load just disappears, leaving the plate.
  document.addEventListener('error', (e) => {
    if (e.target && e.target.tagName === 'IMG') e.target.remove();
  }, true);

  // ---------- start ----------
  const getJson = (url, fallback) =>
    fetch(url).then((r) => r.ok ? r.json() : fallback).catch(() => fallback);

  Promise.all([
    getJson('data/products.json', null),
    getJson('data/config.json', config),
    getJson('data/image-status.json', {})
  ]).then(([prods, cfg, st]) => {
    if (!prods) { app.innerHTML = '<p class="empty">Could not load the product list.</p>'; return; }
    products = prods;
    byId = {};
    products.forEach((p) => { byId[p.id] = p; });
    config = Object.assign(config, cfg);
    imgStatus = st || {};
    loadUi();
    plan = loadPlan();
    render();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
