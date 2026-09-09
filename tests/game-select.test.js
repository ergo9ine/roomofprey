/** Series front door (src/entry.js + src/ui/game-select.js): pure helpers,
 * a DOM mount test over a minimal DOM shim, and the page-contract pins
 * (index.html entry, no game imports, sub-path safe relative hrefs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { SERIES_PACKS, parseGameSelection } from '../src/game/registry.js';
import { SERIES_LIST } from '../src/game/series-list.js';
import {
  LAST_GAME_KEY,
  comingSoonMessage,
  describeSeriesEntry,
  isCanonicalGameParam,
  mountComingSoon,
  mountSeriesSelector,
  nextFocusIndex,
  readLastGame,
  seriesIdFromKey,
  seriesRowHref,
  shouldShowFrontDoor,
  unmountSeriesSelector,
  writeLastGame,
} from '../src/ui/game-select.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('front door decision: bare / select / non-canonical game values show it; canonical game choices and bare inspect do not', () => {
  assert.equal(shouldShowFrontDoor(''), true);
  assert.equal(shouldShowFrontDoor('?'), true);
  assert.equal(shouldShowFrontDoor('?select=1'), true);
  assert.equal(shouldShowFrontDoor('?select=0'), true, 'any select parameter shows the chooser');
  assert.equal(shouldShowFrontDoor('?select'), true);
  assert.equal(shouldShowFrontDoor('?select=1&game=2'), true);
  assert.equal(shouldShowFrontDoor('?game='), true);
  // Canonical game choices (1..99) go to the game host; 7..99 reach its
  // coming-soon page when no pack is registered.
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 10, 42, 99]) assert.equal(shouldShowFrontDoor(`?game=${n}`), false, `?game=${n}`);
  assert.equal(shouldShowFrontDoor('?game=2&inspect=1'), false);
  assert.equal(shouldShowFrontDoor('?inspect=1'), false, 'diagnostics kit keeps booting pack 1');
  assert.equal(shouldShowFrontDoor('?inspect'), false);
  // SUPERSEDES the first selector version, which pinned `?game=abc` -> false
  // ("the game host's default-1 path, unchanged") and so silently booted pack 1
  // for garbage, 0x3 -> pack 3, 05 -> pack 5 and 99999999999999999999 -> a
  // "검은방 100000000000000000000" coming-soon page. The chooser is now the
  // front door for EVERY non-canonical game value.
  for (const raw of ['abc', '0', '-1', '3.5', '3abc', '%20', '1e0', '0x3', '05', '00', '100', '+3', '1%202', '99999999999999999999', '%0A3']) {
    assert.equal(shouldShowFrontDoor(`?game=${raw}`), true, `?game=${raw} shows the chooser`);
  }
  assert.equal(shouldShowFrontDoor('?game=3\n'), true, 'a trailing newline is not canonical');
  assert.equal(shouldShowFrontDoor('?game=abc&inspect=1'), true, 'a bad game value is not rescued by inspect');
  assert.equal(shouldShowFrontDoor('?game=&inspect=1'), true);
  assert.equal(shouldShowFrontDoor('?game=2&game=abc'), false, 'first game value wins, like parseGameSelection');
  assert.equal(shouldShowFrontDoor(null), true);
  assert.equal(isCanonicalGameParam('1'), true);
  assert.equal(isCanonicalGameParam('99'), true);
  assert.equal(isCanonicalGameParam('100'), false);
  assert.equal(isCanonicalGameParam(null), false);
  // The engine-side parse is untouched: a missing parameter still resolves to pack 1.
  assert.deepEqual(parseGameSelection(''), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=7'), { gameId: 7, selector: false });
});

test('seriesRowHref stays relative (GitHub Pages sub-path) and keeps inspect', () => {
  for (let n = 1; n <= 6; n += 1) assert.equal(seriesRowHref(n), `?game=${n}`);
  assert.equal(seriesRowHref(4, '?select=1&inspect=1'), '?game=4&inspect=1');
});

test('describeSeriesEntry: explicit numerals, product-name captions from pack data, landscape marks', () => {
  const rows = SERIES_PACKS.map(describeSeriesEntry);
  assert.deepEqual(rows.map((r) => r.label), ['검은방 1', '검은방 2', '검은방 3', '검은방 4', '검은방 5', '검은방 6']);
  assert.deepEqual(rows.map((r) => r.numeral), ['1', '2', '3', '4', '5', '6']);
  // Games 1-4 share the caption 밀실탈출 because the registry data (title
  // 검은방[ N], subtitle 밀실탈출) does not distinguish them; 5/6 show their
  // product-name title. Nothing is keyed on the numeral itself.
  assert.deepEqual(rows.map((r) => r.caption), ['밀실탈출', '밀실탈출', '밀실탈출', '밀실탈출', '회색도시', '회색도시 2']);
  assert.deepEqual(rows.map((r) => r.product), [false, false, false, false, true, true]);
  assert.deepEqual(rows.map((r) => r.landscape), [false, false, false, true, true, true]);
  assert.equal(rows[3].orientationLabel, '가로 화면');
  assert.equal(rows[4].ariaLabel, '검은방 5, 회색도시, 가로 화면');
  assert.ok(rows.every((r) => r.playable));
  // Data-driven, not id-driven: a pack with a product-name title at any id
  // gets it as its caption; a series-named one falls back to its subtitle.
  assert.equal(describeSeriesEntry({ id: 2, title: '다른 이름', subtitle: 'x', orientation: 'portrait' }).caption, '다른 이름');
  assert.equal(describeSeriesEntry({ id: 9, title: '검은방 9', subtitle: '준비 중' }).caption, '준비 중');
  assert.equal(describeSeriesEntry({ id: 9 }).caption, '');
  assert.equal(describeSeriesEntry({ id: 9 }).orientationLabel, '세로 화면');
  assert.equal(describeSeriesEntry({ id: 9 }).playable, false);
  // The remembered entry is part of its spoken name.
  assert.equal(describeSeriesEntry(SERIES_PACKS[4], { last: true }).ariaLabel, '검은방 5, 회색도시, 가로 화면, 최근 플레이');
  assert.equal(describeSeriesEntry(SERIES_PACKS[0], { last: true }).ariaLabel, '검은방 1, 밀실탈출, 세로 화면, 최근 플레이');
  assert.equal(describeSeriesEntry(SERIES_PACKS[0]).ariaLabel, '검은방 1, 밀실탈출, 세로 화면');
});

test('series list mirrors the registry packs (the chooser reads series-list.js, never registry.js)', () => {
  assert.equal(SERIES_LIST.length, SERIES_PACKS.length);
  for (const [i, entry] of SERIES_LIST.entries()) {
    const pack = SERIES_PACKS[i];
    for (const field of ['id', 'title', 'subtitle', 'orientation', 'playable']) {
      assert.equal(entry[field], pack[field], `series-list entry ${entry.id}: ${field} matches the registry pack (update src/game/series-list.js together with registry.js)`);
    }
  }
  assert.deepEqual(SERIES_LIST.map(describeSeriesEntry), SERIES_PACKS.map(describeSeriesEntry));
});

test('chooser import graph: entry.js + game-select.js + series-list.js only (no registry, no engine, no app host)', () => {
  const seen = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const text = readFileSync(join(ROOT, rel), 'utf8');
    // static imports only; entry.js's dynamic import('./app.js') is the game branch.
    for (const m of text.matchAll(/^import[^'"]*from\s+'([^']+)'/gm)) {
      const target = join(dirname(rel), m[1]).split('\\').join('/');
      walk(target);
    }
  };
  walk('src/entry.js');
  assert.deepEqual([...seen].sort(), ['src/entry.js', 'src/game/series-list.js', 'src/ui/game-select.js']);
  const entry = readFileSync(join(ROOT, 'src', 'entry.js'), 'utf8');
  assert.ok(!/^import .*registry\.js/m.test(entry), 'entry.js does not pull registry.js (and so no engine module)');
});

test('coming-soon text is Korean only and not stale', () => {
  const message = comingSoonMessage({ title: '검은방 9' });
  assert.equal(message, '검은방 9: 준비 중인 시리즈입니다.');
  assert.ok(!/[A-Za-z]/.test(message), 'no English');
  assert.ok(!message.includes('지금 플레이'), 'no stale "game 1 is playable now" sentence');
  assert.equal(comingSoonMessage(null), '검은방: 준비 중인 시리즈입니다.');
});

test('digit keys 1-6 (no modifiers) map to entries; everything else does not', () => {
  for (let n = 1; n <= 6; n += 1) assert.equal(seriesIdFromKey({ key: String(n) }), n);
  for (const key of ['0', '7', '9', 'a', 'Enter']) assert.equal(seriesIdFromKey({ key }), null, key);
  assert.equal(seriesIdFromKey({ key: '2', ctrlKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', metaKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', altKey: true }), null);
  assert.equal(seriesIdFromKey({ key: '2', repeat: true }), null);
  assert.equal(seriesIdFromKey(null), null);
});

test('nextFocusIndex: roving focus over a 3-column and a 1-column grid', () => {
  const m = (index, key, columns) => nextFocusIndex({ index, count: 6, columns, key });
  assert.equal(m(0, 'ArrowRight', 3), 1);
  assert.equal(m(5, 'ArrowRight', 3), 5);
  assert.equal(m(0, 'ArrowLeft', 3), 0);
  assert.equal(m(1, 'ArrowDown', 3), 4);
  assert.equal(m(4, 'ArrowUp', 3), 1);
  assert.equal(m(4, 'ArrowDown', 3), 4);
  assert.equal(m(0, 'ArrowUp', 3), 0);
  assert.equal(m(2, 'ArrowDown', 1), 3);
  assert.equal(m(3, 'ArrowUp', 1), 2);
  assert.equal(m(3, 'Home', 3), 0);
  assert.equal(m(3, 'End', 3), 5);
  assert.equal(m(3, 'x', 3), null);
  assert.equal(nextFocusIndex({ index: 0, count: 0, columns: 1, key: 'End' }), null);
});

test('last-choice storage: validated, and every access guarded', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(readLastGame(storage), null);
  assert.equal(writeLastGame(storage, 5), true);
  assert.equal(store.get(LAST_GAME_KEY), '5');
  assert.equal(readLastGame(storage), 5);
  store.set(LAST_GAME_KEY, '9');
  assert.equal(readLastGame(storage), null, 'out-of-range value ignored');
  store.set(LAST_GAME_KEY, 'x');
  assert.equal(readLastGame(storage), null);
  const throwing = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  assert.equal(readLastGame(throwing), null);
  assert.equal(writeLastGame(throwing, 2), false);
  assert.equal(readLastGame(null), null);
  assert.equal(writeLastGame(undefined, 2), false);
  assert.ok(!/^roomofprey\d*\.(profile|save)/.test(LAST_GAME_KEY), 'selector key never shadows a game namespace');
});

// ---- minimal DOM shim (just the surface the mounter touches) ----
class FakeEl {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.doc = doc;
    this.children = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.style = {};
    this.parent = null;
    this.textContent = '';
    this.id = '';
    this.className = '';
    this.focused = 0;
    this.clicked = 0;
    const classes = new Set();
    this.classList = {
      add: (c) => { classes.add(c); },
      remove: (c) => { classes.delete(c); this.className = this.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
      contains: (c) => classes.has(c) || this.className.split(/\s+/).includes(c),
    };
    this.rect = { top: 0 };
    this.focusOpts = null;
  }

  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'href') this.href = String(v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(t, fn) { this.listeners.set(t, [...(this.listeners.get(t) ?? []), fn]); }
  removeEventListener(t, fn) { this.listeners.set(t, (this.listeners.get(t) ?? []).filter((f) => f !== fn)); }
  focus(opts) { this.focused += 1; this.focusOpts = opts ?? null; this.doc.activeElement = this; }
  click() { this.clicked += 1; for (const fn of this.listeners.get('click') ?? []) fn({ target: this }); }
  getBoundingClientRect() { return this.rect; }
  walk(fn) { fn(this); for (const c of this.children) c.walk(fn); }
}

function makeDoc({ viewport = null } = {}) {
  const win = {
    innerHeight: 0,
    scrolled: [],
    listeners: new Map(),
    scrollBy(x, y) { win.scrolled.push([x, y]); },
    addEventListener(t, fn) { win.listeners.set(t, [...(win.listeners.get(t) ?? []), fn]); },
    removeEventListener(t, fn) { win.listeners.set(t, (win.listeners.get(t) ?? []).filter((f) => f !== fn)); },
    dispatch(t, ev) { for (const fn of win.listeners.get(t) ?? []) fn(ev); },
  };
  const meta = viewport === null ? null : new FakeEl('meta', null);
  if (meta) meta.setAttribute('content', viewport);
  const doc = {
    activeElement: null,
    defaultView: win,
    viewportMeta: meta,
    listeners: new Map(),
    createElement: (tag) => new FakeEl(tag, doc),
    getElementById: (id) => { let hit = null; doc.body.walk((n) => { if (n.id === id) hit = n; }); return hit; },
    querySelector: (sel) => (sel === 'meta[name="viewport"]' ? meta : null),
    addEventListener(t, fn) { doc.listeners.set(t, [...(doc.listeners.get(t) ?? []), fn]); },
    removeEventListener(t, fn) { doc.listeners.set(t, (doc.listeners.get(t) ?? []).filter((f) => f !== fn)); },
    dispatch(t, ev) { for (const fn of doc.listeners.get(t) ?? []) fn(ev); },
  };
  doc.body = new FakeEl('body', doc);
  doc.documentElement = new FakeEl('html', doc);
  return doc;
}

function withDoc(fn, opts) {
  const prev = globalThis.document;
  const doc = makeDoc(opts);
  globalThis.document = doc;
  try { return fn(doc); } finally { globalThis.document = prev; }
}

const cardsOf = (doc) => { const out = []; doc.body.walk((n) => { if (n.tagName === 'A') out.push(n); }); return out; };

test('mount: six real links in order, root flag set, first card focused, no storage needed', () => {
  withDoc((doc) => {
    const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage: throwing });
    assert.equal(root.id, 'series-select');
    assert.equal(doc.documentElement.getAttribute('data-series-select'), '1');
    const cards = cardsOf(doc);
    assert.deepEqual(cards.map((a) => a.getAttribute('href')), ['?game=1', '?game=2', '?game=3', '?game=4', '?game=5', '?game=6']);
    assert.deepEqual(cards.map((a) => a.getAttribute('aria-label')).map((t) => t.split(',')[0]),
      ['검은방 1', '검은방 2', '검은방 3', '검은방 4', '검은방 5', '검은방 6']);
    assert.equal(doc.activeElement, cards[0]);
    assert.deepEqual(cards[0].focusOpts, { preventScroll: true }, 'the initial focus never scrolls the page');
    assert.equal(cards.filter((a) => a.classList.contains('is-last')).length, 0);
    assert.ok(cards.every((a) => !a.getAttribute('aria-label').includes('최근 플레이')), 'nothing remembered -> no spoken marker');
    // a click with blocked storage must not throw
    cards[1].click();
  });
});

test('mount: remembered game is focused and highlighted; click/digit write it back', () => {
  withDoc((doc) => {
    const store = new Map([[LAST_GAME_KEY, '5']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const cards = cardsOf(doc);
    assert.equal(doc.activeElement, cards[4]);
    assert.equal(cards[4].classList.contains('is-last'), true);
    assert.equal(cards[4].getAttribute('aria-label'), '검은방 5, 회색도시, 가로 화면, 최근 플레이',
      'screen readers hear the remembered marker that sighted users see');
    assert.ok(cards.filter((a) => a !== cards[4]).every((a) => !a.getAttribute('aria-label').includes('최근 플레이')));
    let visibleTags = 0;
    cards[4].walk((n) => { if (n.textContent === '최근 플레이' && n.className.includes('series-tag-last')) visibleTags += 1; });
    assert.equal(visibleTags, 1, 'one visible 최근 플레이 tag on the remembered card');
    // digit key "3" activates card 3 through its click handler (native nav)
    let prevented = false;
    doc.dispatch('keydown', { key: '3', preventDefault() { prevented = true; } });
    assert.equal(cards[2].clicked, 1);
    assert.equal(prevented, true);
    assert.equal(store.get(LAST_GAME_KEY), '3');
    // modifier digit is ignored (browser shortcuts stay intact)
    doc.dispatch('keydown', { key: '4', ctrlKey: true, preventDefault() {} });
    assert.equal(cards[3].clicked, 0);
  });
});

test('mount: arrows move focus (3 columns), Space activates, unmount leaves nothing behind', () => {
  withDoc((doc) => {
    const storage = { getItem: () => null, setItem() {} };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '?select=1', storage });
    const cards = cardsOf(doc);
    cards.forEach((a, i) => { a.rect = { top: i < 3 ? 0 : 100 }; });
    const press = (key) => doc.dispatch('keydown', { key, preventDefault() {} });
    press('ArrowRight');
    assert.equal(doc.activeElement, cards[1]);
    press('ArrowDown');
    assert.equal(doc.activeElement, cards[4]);
    press('Home');
    assert.equal(doc.activeElement, cards[0]);
    press('End');
    assert.equal(doc.activeElement, cards[5]);
    assert.equal(root.getAttribute('data-keyboard'), '1', 'the first key press marks a keyboard (reveals the hint on touch-first devices)');
    press(' ');
    assert.equal(cards[5].clicked, 1);
    // Held keys activate once, like the digit keys: Space repeat does nothing,
    // Enter repeat is swallowed (preventDefault stops native re-clicking).
    let enterPrevented = 0;
    doc.dispatch('keydown', { key: ' ', repeat: true, preventDefault() {} });
    doc.dispatch('keydown', { key: 'Enter', repeat: true, preventDefault() { enterPrevented += 1; } });
    assert.equal(cards[5].clicked, 1, 'auto-repeat never re-activates the card');
    assert.equal(enterPrevented, 1);
    doc.dispatch('keydown', { key: 'Enter', preventDefault() { enterPrevented += 1; } });
    assert.equal(enterPrevented, 1, 'a first Enter press keeps the browser\'s native link activation');
    unmountSeriesSelector(root);
    assert.equal(doc.getElementById('series-select'), null);
    assert.equal(doc.documentElement.getAttribute('data-series-select'), null);
    assert.equal((doc.listeners.get('keydown') ?? []).length, 0, 'no global listener left behind');
    unmountSeriesSelector(root); // idempotent
  });
});

test('mount: bfcache restore (pageshow persisted) refreshes the marker, the spoken name and the focus from storage', () => {
  withDoc((doc) => {
    const store = new Map([[LAST_GAME_KEY, '2']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const cards = cardsOf(doc);
    assert.equal(doc.activeElement, cards[1]);
    // The player picks 5 (click writes storage), the page goes into bfcache, then Back restores this DOM.
    cards[4].click();
    assert.equal(store.get(LAST_GAME_KEY), '5');
    doc.defaultView.dispatch('pageshow', { persisted: false });
    assert.equal(cards[1].classList.contains('is-last'), true, 'a non-persisted pageshow changes nothing');
    doc.defaultView.dispatch('pageshow', { persisted: true });
    assert.equal(cards[1].classList.contains('is-last'), false);
    assert.equal(cards[4].classList.contains('is-last'), true);
    assert.equal(cards[1].getAttribute('aria-label'), '검은방 2, 밀실탈출, 세로 화면');
    assert.equal(cards[4].getAttribute('aria-label'), '검은방 5, 회색도시, 가로 화면, 최근 플레이');
    assert.equal(doc.activeElement, cards[4]);
    let lastTags = 0;
    root.walk((n) => { if (n.className.includes('series-tag-last')) lastTags += 1; });
    assert.equal(lastTags, 1, 'exactly one marker after the refresh');
    unmountSeriesSelector(root);
    assert.equal((doc.defaultView.listeners.get('pageshow') ?? []).length, 0, 'pageshow listener removed on unmount');
  });
});

test('mount: the chooser allows pinch-zoom while mounted and unmount restores the game viewport', () => {
  const GAME_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  withDoc((doc) => {
    const storage = { getItem: () => null, setItem() {} };
    const root = mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    const during = doc.viewportMeta.getAttribute('content');
    assert.ok(!/maximum-scale|user-scalable/.test(during), `zoom allowed while the chooser is up (got ${during})`);
    assert.match(during, /width=device-width/);
    unmountSeriesSelector(root);
    assert.equal(doc.viewportMeta.getAttribute('content'), GAME_VIEWPORT, 'unmount restores the original viewport');
  }, { viewport: GAME_VIEWPORT });
  // no meta in the document: a no-op, never a throw
  withDoc((doc) => { unmountSeriesSelector(mountSeriesSelector({ packs: SERIES_PACKS, search: '' , storage: null })); assert.equal(doc.viewportMeta, null); });
});

test('mount: remembered card is scrolled into view only when off-screen and never at the heading\'s expense', () => {
  // On-screen card: no scroll at all.
  withDoc((doc) => {
    doc.defaultView.innerHeight = 600;
    const store = new Map([[LAST_GAME_KEY, '6']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem() {} };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    assert.deepEqual(doc.defaultView.scrolled, []);
  });
  // Off-screen card with room above the heading: scroll just enough.
  const offscreen = (headingTop, cardBottom) => withDoc((doc) => {
    doc.defaultView.innerHeight = 600;
    const realCreate = doc.createElement;
    doc.createElement = (tag) => {
      const el = realCreate(tag);
      if (tag === 'h1') el.rect = { top: headingTop, bottom: headingTop + 30 };
      if (tag === 'a') el.rect = { top: cardBottom - 80, bottom: cardBottom };
      return el;
    };
    const store = new Map([[LAST_GAME_KEY, '6']]);
    const storage = { getItem: (k) => store.get(k) ?? null, setItem() {} };
    mountSeriesSelector({ packs: SERIES_PACKS, search: '', storage });
    return doc.defaultView.scrolled;
  });
  assert.deepEqual(offscreen(120, 650), [[0, 50]], 'scrolls by the missing 50px: the heading (top 120) stays on screen');
  assert.deepEqual(offscreen(20, 700), [], 'would push the heading off-screen (needs 100px, heading top 20): stays put');
});

test('coming-soon page: Korean only, centred chooser styling, one way back, unmountable', () => {
  const GAME_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  withDoc((doc) => {
    const statusEl = { textContent: '' };
    const root = mountComingSoon({ statusEl, pack: { id: 9, title: '검은방 9' }, search: '?game=9' });
    assert.equal(root.id, 'series-select');
    assert.ok(root.className.includes('series-select') && root.className.includes('series-soon'));
    assert.equal(doc.documentElement.getAttribute('data-series-select'), '1', 'game shell hidden like behind the chooser');
    const texts = [];
    root.walk((n) => { if (n.textContent) texts.push(n.textContent); });
    assert.ok(texts.includes('검은방 9'));
    assert.ok(texts.includes('준비 중인 시리즈입니다'));
    assert.ok(texts.includes('← 시리즈 선택으로'));
    assert.ok(!texts.some((t) => /[A-Za-z]/.test(t)), `no English anywhere: ${JSON.stringify(texts)}`);
    assert.ok(!texts.some((t) => t.includes('지금 플레이') || t.includes('돌아가기')), 'no stale text / second link');
    const links = cardsOf(doc);
    assert.deepEqual(links.map((a) => a.getAttribute('href')), ['?select=1']);
    assert.equal(doc.activeElement, links[0], 'the way back is focused');
    assert.equal(statusEl.textContent, '검은방 9: 준비 중인 시리즈입니다.');
    assert.ok(!/maximum-scale|user-scalable/.test(doc.viewportMeta.getAttribute('content')));
    // a second mount replaces the first
    mountComingSoon({ statusEl, pack: { id: 10, title: '검은방 10' } });
    assert.equal(cardsOf(doc).length, 1);
    unmountSeriesSelector(doc.getElementById('series-select'));
    assert.equal(doc.getElementById('series-select'), null);
    assert.equal(doc.documentElement.getAttribute('data-series-select'), null);
    assert.equal(doc.viewportMeta.getAttribute('content'), GAME_VIEWPORT);
  }, { viewport: GAME_VIEWPORT });
});

test('page contract: entry.js is the page script, imports no game host, tokens stay in the dark theme', () => {
  const html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /<script type="module" src="src\/entry\.js"><\/script>/);
  assert.ok(!html.includes('src/app.js'), 'index.html never loads the game host directly');
  const entry = readFileSync(join(ROOT, 'src', 'entry.js'), 'utf8');
  assert.ok(!/^import .*app\.js/m.test(entry), 'app.js is only dynamically imported for a game URL');
  assert.match(entry, /await import\('\.\/app\.js'\)/);
  assert.match(entry, /shouldShowFrontDoor\(location\.search\)/);
  const css = readFileSync(join(ROOT, 'public', 'styles.css'), 'utf8');
  assert.match(css, /html\[data-series-select\] main\.stage \{\s*display: none;/);
  assert.match(css, /\.series-select \.series-card:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  const chooserCss = css.slice(css.indexOf('Series front door'));
  // Short landscape phones (568x320) get the 3-column grid, not one scrolling column.
  assert.match(chooserCss, /@media \(min-width: 640px\), \(orientation: landscape\) and \(min-width: 480px\) \{[\s\S]*?\.series-select \.series-list \{\s*grid-template-columns: repeat\(3, 1fr\)/);
  // The chooser is a text page: selection allowed (the shell's none is relaxed), hint shown for a fine pointer / first key.
  assert.match(chooserCss, /html\[data-series-select\] body \{\s*-webkit-user-select: auto;\s*user-select: auto;/);
  assert.match(chooserCss, /@media \(any-pointer: fine\) \{\s*\.series-select \.series-hint \{\s*display: flex;/);
  assert.match(chooserCss, /\.series-select\[data-keyboard\] \.series-hint \{\s*display: flex;/);
  assert.ok(!chooserCss.includes('(hover: none)'), 'the keyboard hint is not hidden on every touch-capable device');
  assert.ok(!chooserCss.includes('[data-game='), 'card styling is driven by data-derived classes, not hard-coded numerals');
  assert.match(chooserCss, /\.series-select \.series-soon-back:focus-visible/);
  // The game page itself keeps its no-zoom viewport; only the mounted chooser relaxes it.
  assert.match(html, /maximum-scale=1, user-scalable=no/);
});
