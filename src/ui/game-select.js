// @ts-check
/** Series front door + coming-soon page (docs/MULTI_GAME.md §5).
 *
 * Entry UI for the 검은방 series on one site. src/entry.js (the page's only
 * script) mounts the chooser when the URL carries no canonical game choice
 * (bare URL, `?select=...`, or a `game` value that is not 1..99); a canonical
 * `?game=N` URL loads src/app.js and never touches this module's chooser.
 *
 * What the chooser loads: this module, src/entry.js and the import-free
 * display list src/game/series-list.js - no engine module, no registry, no
 * game data. What it does at run time: builds plain DOM, reads ONLY its own
 * last-choice key (`roomofprey.series.last`, never any game's profile/save),
 * and uses no fetch, XHR, IndexedDB or game storage. Pure decision helpers
 * (seriesRowHref, shouldShowFrontDoor, describeSeriesEntry, nextFocusIndex,
 * digit/storage helpers) run without a DOM.
 */

/** localStorage key remembering the last chosen series entry (selector-owned;
 *  no game namespace is read or written). */
export const LAST_GAME_KEY = 'roomofprey.series.last';

/** A `game` parameter is a game choice (boots the host, or the coming-soon
 *  page for an unregistered number) only in this canonical form: 1..99, no
 *  sign, no leading zero, no decimal/exponent/hex, no whitespace. */
const CANONICAL_GAME_PARAM = /^[1-9][0-9]?$/;

/** Viewport the chooser runs with: public/index.html pins the game's
 *  `maximum-scale=1, user-scalable=no` (the game page never zooms); the
 *  chooser is an ordinary text page, so pinch-zoom must work there. */
const CHOOSER_VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';

/**
 * @param {any} search
 * @returns {URLSearchParams}
 */
function paramsOf(search) {
  try {
    return new URLSearchParams(typeof search === 'string' ? search : '');
  } catch {
    return new URLSearchParams();
  }
}

/** Navigation target for one series row: `?game=N` (relative, so it works
 *  under the GitHub Pages sub-path), preserving an existing `?inspect=1`
 *  diagnostic flag. Pure; returns an href for the current page.
 *  @param {number | string} gameId
 *  @param {string} [search]
 *  @returns {string}
 */
export function seriesRowHref(gameId, search = '') {
  const params = paramsOf(search);
  const next = new URLSearchParams();
  next.set('game', String(gameId));
  if (params.has('inspect')) next.set('inspect', params.get('inspect') || '1');
  return `?${next.toString()}`;
}

/** True when `raw` (a decoded `game` parameter value) is a canonical game
 *  choice: exactly /^[1-9][0-9]?$/.
 *  @param {any} raw
 *  @returns {boolean}
 */
export function isCanonicalGameParam(raw) {
  return typeof raw === 'string' && CANONICAL_GAME_PARAM.test(raw);
}

/** Front-door decision: true when the page must show the series chooser.
 *  The chooser is the front door for everything that is not an unambiguous
 *  game choice:
 *   - any `select` parameter (`?select=1`, `?select=0`, `?select`) shows it;
 *   - a present `game` parameter is a game choice only when canonical
 *     (/^[1-9][0-9]?$/): `?game=1`..`?game=99` go to the game host (7..99 that
 *     are not registered get its coming-soon page); anything else - empty,
 *     abc, 0, 05, 0x3, 3.5, 1e0, -1, whitespace, huge numbers - shows it;
 *   - with no `game` parameter it shows it, except with `?inspect=1`, which
 *     keeps booting pack 1 directly for the diagnostics kit.
 *  (This supersedes the first version, which sent every non-empty `game`
 *  value to the host and so silently booted pack 1 for ?game=abc.) Pure over
 *  location.search. */
export function shouldShowFrontDoor(search = '') {
  const params = paramsOf(search);
  if (params.has('select')) return true;
  if (params.has('game')) return !isCanonicalGameParam(params.get('game'));
  return !params.has('inspect');
}

/** Coming-soon text for an unported pack (never a fake "play"); Korean only.
 *  Used as the page's live-region status line.
 *  @param {any} pack
 *  @returns {string}
 */
export function comingSoonMessage(pack) {
  const title = typeof pack?.title === 'string' && pack.title ? pack.title : '검은방';
  return `${title}: 준비 중인 시리즈입니다.`;
}

const SERIES_NAME = '검은방';

/** Display model of one series row, derived from the pack's own fields
 *  (a registry pack or a src/game/series-list.js entry). The series number
 *  is always explicit ("검은방 5"). The caption is the pack's product name
 *  when its title is one (a title that is not just the series name, e.g.
 *  회색도시 / 회색도시 2), otherwise its subtitle. The data does not tell
 *  games 1-4 apart (each is titled 검은방[ N] with the same subtitle
 *  밀실탈출), so those four honestly share the caption 밀실탈출 - no
 *  per-game blurb is invented. The 검은방 시리즈 subtitle of 5/6 is a
 *  series-membership descriptor; as a caption it would only repeat the
 *  numeral above it, so the product name is shown instead. The orientation
 *  tag comes from the pack's orientation. `last` marks the remembered entry
 *  (spoken as part of the accessible name).
 *  @param {any} pack
 *  @param {{ last?: boolean }} [options]
 */
export function describeSeriesEntry(pack, { last = false } = {}) {
  const id = pack?.id;
  const landscape = pack?.orientation === 'landscape';
  const title = typeof pack?.title === 'string' ? pack.title : '';
  const subtitle = typeof pack?.subtitle === 'string' ? pack.subtitle : '';
  const productName = title && !title.startsWith(SERIES_NAME) ? title : '';
  const caption = productName || subtitle;
  const orientationLabel = landscape ? '가로 화면' : '세로 화면';
  const label = `${SERIES_NAME} ${id}`;
  return {
    id,
    numeral: String(id),
    label,
    caption,
    product: productName !== '',
    landscape,
    orientationLabel,
    playable: pack?.playable === true,
    last: last === true,
    ariaLabel: [label, caption, orientationLabel, last === true ? '최근 플레이' : '']
      .filter(Boolean).join(', '),
  };
}

/** `1`..`6` (no modifiers) -> series id, otherwise null.
 *  @param {any} event
 *  @param {readonly number[]} [ids]
 *  @returns {number | null}
 */
export function seriesIdFromKey(event, ids = [1, 2, 3, 4, 5, 6]) {
  if (!event || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return null;
  const key = event.key;
  if (typeof key !== 'string' || !/^[0-9]$/.test(key)) return null;
  const id = Number(key);
  return ids.includes(id) ? id : null;
}

/** Roving-focus target for an arrow/Home/End key over a grid of `count`
 *  cards laid out `columns` per row; null when the key is not a move.
 *  @param {{ index: number, count: number, columns: number, key: string }} options
 *  @returns {number | null}
 */
export function nextFocusIndex({ index, count, columns, key }) {
  if (!(count > 0)) return null;
  const cols = Math.max(1, Math.min(count, Number.isInteger(columns) ? columns : 1));
  const at = Number.isInteger(index) && index >= 0 && index < count ? index : 0;
  const clamp = (/** @type {number} */ n) => Math.max(0, Math.min(count - 1, n));
  switch (key) {
    case 'ArrowRight': return clamp(at + 1);
    case 'ArrowLeft': return clamp(at - 1);
    case 'ArrowDown': return at + cols <= count - 1 ? at + cols : at;
    case 'ArrowUp': return at - cols >= 0 ? at - cols : at;
    case 'Home': return 0;
    case 'End': return count - 1;
    default: return null;
  }
}

/** Validated last-chosen id from a Storage-like object; every access is
 *  guarded so a blocked/absent storage just yields null.
 *  @param {any} storage
 *  @param {readonly number[]} [ids]
 *  @returns {number | null}
 */
export function readLastGame(storage, ids = [1, 2, 3, 4, 5, 6]) {
  try {
    const raw = storage?.getItem?.(LAST_GAME_KEY);
    const id = Number(raw);
    return Number.isInteger(id) && ids.includes(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * @param {any} storage
 * @param {number | string} id
 * @returns {boolean}
 */
export function writeLastGame(storage, id) {
  try {
    if (typeof storage?.setItem !== 'function') return false;
    storage.setItem(LAST_GAME_KEY, String(id));
    return true;
  } catch {
    return false;
  }
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Let the page zoom while the chooser/coming-soon page is up: swap the
 *  game's no-zoom viewport meta for CHOOSER_VIEWPORT and return the function
 *  that puts the original content back. Best-effort; a missing meta or DOM
 *  gives a no-op restore. (The body's `user-select: none` is relaxed by the
 *  html[data-series-select] rule in public/styles.css, which unmount removes.)
 *  @param {any} doc
 *  @returns {() => void}
 */
function allowPageZoom(doc) {
  try {
    const meta = doc.querySelector?.('meta[name="viewport"]');
    if (!meta) return () => {};
    const original = meta.getAttribute('content');
    meta.setAttribute('content', CHOOSER_VIEWPORT);
    return () => {
      try {
        if (original === null) meta.removeAttribute('content');
        else meta.setAttribute('content', original);
      } catch { /* best-effort */ }
    };
  } catch {
    return () => {};
  }
}

/**
 * @param {any} el
 * @returns {void}
 */
function focusWithoutScroll(el) {
  try {
    el.focus({ preventScroll: true });
  } catch {
    try { el.focus(); } catch { /* best-effort */ }
  }
}

/** After a programmatic focus on load: bring `card` into view only when it is
 *  actually (partly) off-screen, and never by scrolling the heading away - if
 *  the needed scroll would push `heading` above the viewport, stay put.
 *  @param {any} win
 *  @param {any} card
 *  @param {any} heading
 *  @returns {void}
 */
function revealIfOffscreen(win, card, heading) {
  try {
    const viewH = win?.innerHeight;
    if (!(viewH > 0) || typeof win.scrollBy !== 'function') return;
    const box = card.getBoundingClientRect();
    let dy = 0;
    if (box.bottom > viewH) dy = box.bottom - viewH;
    else if (box.top < 0) dy = box.top;
    if (!dy) return;
    if (dy > 0 && heading && heading.getBoundingClientRect().top - dy < 0) return;
    win.scrollBy(0, dy);
  } catch { /* best-effort */ }
}

const cleanups = new WeakMap();

/** Remove a mounted chooser / coming-soon page and everything it attached
 *  (document keydown listener, pageshow listener, root attribute, viewport
 *  override, DOM). Idempotent.
 *  @param {any} section
 *  @returns {void}
 */
export function unmountSeriesSelector(section) {
  const cleanup = cleanups.get(section);
  if (cleanup) cleanup();
}

/** Toggle the `data-series-select` attribute on `document.documentElement`.
 *  @param {any} doc
 *  @param {boolean} active
 *  @returns {void}
 */
function setSeriesSelectFlag(doc, active) {
  try {
    if (active) doc.documentElement.setAttribute('data-series-select', '1');
    else doc.documentElement.removeAttribute('data-series-select');
  } catch { /* expected: documentElement may be absent or read-only in unit shims */ }
}

/** Create an empty decorative span hidden from assistive tech (no textContent
 *  so coming-soon's Korean-only walk stays free of ASCII).
 *  @param {any} doc
 *  @param {string} className
 *  @returns {any}
 */
function createOrnament(doc, className) {
  const el = doc.createElement('span');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** Build the series header shared by the chooser and coming-soon pages.
 *  @param {any} doc
 *  @param {{ nameText?: string, headingText: string, leadText: string }} options
 *  @returns {{ header: any, heading: any }}
 */
function createSeriesHeader(doc, { nameText = '', headingText, leadText }) {
  const header = doc.createElement('header');
  header.className = 'series-head';
  const crest = createOrnament(doc, 'series-crest');
  const heading = doc.createElement('h1');
  heading.id = 'series-select-title';
  heading.textContent = headingText;
  const divider = createOrnament(doc, 'series-divider');
  const lead = doc.createElement('p');
  lead.className = 'series-lead';
  lead.textContent = leadText;
  if (nameText) {
    const name = doc.createElement('p');
    name.className = 'series-soon-name';
    name.textContent = nameText;
    header.append(crest, name, heading, divider, lead);
  } else {
    header.append(crest, heading, divider, lead);
  }
  return { header, heading };
}

/** Build one series card link and its descriptor entry.
 *  @param {any} doc
 *  @param {any} pack
 *  @param {string} search
 *  @param {any} storage
 *  @returns {{ item: any, card: any }}
 */
function createSeriesCard(doc, pack, search, storage) {
  const entry = describeSeriesEntry(pack);
  const item = doc.createElement('li');
  const link = doc.createElement('a');
  link.className = entry.product ? 'series-card series-card-product' : 'series-card';
  link.setAttribute('href', seriesRowHref(entry.id, search));
  link.setAttribute('data-game', String(entry.id));
  link.setAttribute('aria-label', entry.ariaLabel);
  const numeral = doc.createElement('span');
  numeral.className = 'series-num';
  numeral.setAttribute('aria-hidden', 'true');
  numeral.textContent = entry.numeral;
  const body = doc.createElement('span');
  body.className = 'series-body';
  const name = doc.createElement('span');
  name.className = 'series-name';
  name.textContent = entry.label;
  const caption = doc.createElement('span');
  caption.className = entry.product ? 'series-caption series-caption-product' : 'series-caption';
  caption.textContent = entry.caption;
  const tags = doc.createElement('span');
  tags.className = 'series-tags';
  const orient = doc.createElement('span');
  orient.className = entry.landscape ? 'series-tag series-tag-landscape' : 'series-tag';
  orient.textContent = entry.orientationLabel;
  tags.append(orient);
  body.append(name, caption, tags);
  link.append(numeral, body, createOrnament(doc, 'series-play'));
  link.addEventListener('click', () => { writeLastGame(storage, entry.id); });
  item.append(link);
  return { item, card: { id: entry.id, pack, link, tags, lastTag: null } };
}

/** Mark the remembered entry and keep its spoken aria-label in sync.
 *  @param {any} doc
 *  @param {any[]} cards
 *  @param {number | null} id
 *  @returns {void}
 */
function applyLastSelection(doc, cards, id) {
  for (const card of cards) {
    const isLast = card.id === id;
    if (isLast) card.link.classList.add('is-last');
    else card.link.classList.remove('is-last');
    card.link.setAttribute('aria-label', describeSeriesEntry(card.pack, { last: isLast }).ariaLabel);
    if (isLast && !card.lastTag) {
      const tag = doc.createElement('span');
      tag.className = 'series-tag series-tag-last';
      tag.textContent = '최근 플레이';
      card.tags.append(tag);
      card.lastTag = tag;
    } else if (!isLast && card.lastTag) {
      card.lastTag.remove();
      card.lastTag = null;
    }
  }
}

/** Keyboard hint: three whole phrases (wrapping happens between them).
 *  @param {any} doc
 *  @param {readonly number[]} ids
 *  @returns {any}
 */
function createSeriesHint(doc, ids) {
  const hint = doc.createElement('p');
  hint.className = 'series-hint';
  const firstId = ids[0];
  const lastNumber = ids[ids.length - 1];
  for (const phrase of [`숫자키 ${firstId}~${lastNumber}으로 바로 시작`, '방향키로 이동', 'Enter/Space로 시작']) {
    const span = doc.createElement('span');
    span.textContent = phrase;
    hint.append(span);
  }
  return hint;
}

/** Pointer-reactive Liquid Glass specular for the chooser cards: tracks the
 *  pointer over the card list and publishes --mx/--my/--lg-spot for the
 *  .series-card::after caustic. Inert under reduced motion or a coarse
 *  pointer, and safe on shims without matchMedia/style methods. Returns the
 *  detach function (registered in cleanups by the mounter).
 *  @param {any} list
 *  @param {any[]} cards
 *  @param {any} win
 *  @returns {() => void}
 */
function attachGlassSpecular(list, cards, win) {
  if (win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return () => {};
  if (win?.matchMedia?.('(pointer: coarse)')?.matches) return () => {};
  if (typeof list?.addEventListener !== 'function') return () => {};
  /** @type {any} */
  let activeCard = null;
  const clearSpecular = (/** @type {any} */ card) => {
    card?.link?.style?.removeProperty?.('--lg-spot');
    card?.link?.style?.removeProperty?.('--mx');
    card?.link?.style?.removeProperty?.('--my');
  };
  const findCard = (/** @type {any} */ target) =>
    cards.find((c) => c.link === target || target?.closest?.('a.series-card') === c.link) ?? null;
  const onPointerMove = (/** @type {any} */ event) => {
    if (!event || event.pointerType === 'touch') return;
    const card = findCard(event.target);
    if (activeCard && activeCard !== card) clearSpecular(activeCard);
    activeCard = card ?? null;
    if (!card) return;
    const rect = card.link.getBoundingClientRect?.();
    if (!(rect && rect.width > 0 && rect.height > 0)) return;
    const px = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const py = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
    card.link.style?.setProperty?.('--mx', `${px.toFixed(1)}%`);
    card.link.style?.setProperty?.('--my', `${py.toFixed(1)}%`);
    card.link.style?.setProperty?.('--lg-spot', '0.34');
  };
  const onPointerLeave = () => {
    if (activeCard) clearSpecular(activeCard);
    activeCard = null;
  };
  list.addEventListener('pointermove', onPointerMove);
  list.addEventListener('pointerleave', onPointerLeave);
  return () => {
    if (typeof list.removeEventListener === 'function') {
      list.removeEventListener('pointermove', onPointerMove);
      list.removeEventListener('pointerleave', onPointerLeave);
    }
    if (activeCard) clearSpecular(activeCard);
    activeCard = null;
  };
}

/** Series front door: one real link per pack, 검은방 1..6 in series order.
 *  Entries navigate by plain `<a href="?game=N">`, so Back returns here and
 *  the sub-path keeps working. Mounts into `document.body` and hides the
 *  game shell (html[data-series-select]); nothing is fetched.
 *  @param {{
 *    statusEl?: HTMLElement | null,
 *    packs?: readonly { id: number, title?: string, subtitle?: string, orientation?: string, playable?: boolean }[],
 *    search?: string,
 *    storage?: Storage | null,
 *  }} options
 *  @returns {HTMLElement}
 */
export function mountSeriesSelector({
  statusEl, packs, search = '', storage = defaultStorage(),
}) {
  const doc = document;
  const win = doc.defaultView ?? null;
  const stale = doc.getElementById('series-select');
  if (stale) unmountSeriesSelector(stale);
  const packList = (packs ?? []).filter((pack) => Number.isInteger(pack?.id));
  const ids = packList.map((pack) => pack.id);
  let lastId = readLastGame(storage, ids);

  const root = doc.createElement('main');
  root.id = 'series-select';
  root.className = 'series-select';
  root.setAttribute('aria-labelledby', 'series-select-title');

  const { header, heading } = createSeriesHeader(doc, {
    headingText: '검은방 시리즈',
    leadText: '플레이할 작품을 선택하세요',
  });

  const nav = doc.createElement('nav');
  nav.setAttribute('aria-label', '검은방 1~6 선택');
  const list = doc.createElement('ol');
  list.className = 'series-list';
  /** @type {any[]} */
  const cards = [];
  for (const pack of packList) {
    const { item, card } = createSeriesCard(doc, pack, search, storage);
    list.append(item);
    cards.push(card);
  }
  nav.append(list);

  // "최근 플레이" marker + the spoken name that includes it; re-run on bfcache
  // restore, when the DOM is stale relative to storage.
  const applyLast = (/** @type {number | null} */ id) => {
    lastId = id;
    applyLastSelection(doc, cards, id);
  };
  applyLast(lastId);

  const hint = createSeriesHint(doc, ids);

  root.append(header, nav, hint);
  doc.body.append(root);
  setSeriesSelectFlag(doc, true);
  const restoreViewport = allowPageZoom(doc);

  const columnCount = () => {
    try {
      const tops = cards.map(({ link }) => Math.round(link.getBoundingClientRect().top));
      const first = tops.findIndex((t) => t !== tops[0]);
      return first === -1 ? tops.length : first;
    } catch { /* expected: stubbed DOM elements in unit tests may omit rect */
      return 1;
    }
  };

  const onKeyDown = (/** @type {any} */ event) => {
    // A keyboard exists: reveal the hint on devices that would hide it.
    if (root.getAttribute('data-keyboard') === null) root.setAttribute('data-keyboard', '1');
    const digit = seriesIdFromKey(event, ids);
    if (digit !== null) {
      const target = cards.find((c) => c.id === digit);
      if (target) {
        event.preventDefault?.();
        target.link.click();
      }
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const active = cards.findIndex((c) => c.link === doc.activeElement);
    const isEnter = event.key === 'Enter';
    const isSpace = event.key === ' ' || event.key === 'Spacebar';
    if (isEnter || isSpace) {
      // Like the digit keys, a held key activates once: auto-repeat is
      // swallowed (preventDefault also stops the browser re-clicking a
      // focused link on every repeat of Enter).
      if (event.repeat) {
        if (active !== -1) event.preventDefault?.();
        return;
      }
      if (isSpace && active !== -1) {
        event.preventDefault?.();
        cards[active].link.click();
      }
      return;
    }
    const next = nextFocusIndex({
      index: active, count: cards.length, columns: columnCount(), key: event.key,
    });
    if (next === null) return;
    event.preventDefault?.();
    // Nothing focused yet: the first arrow press lands on the highlighted
    // (last-chosen) card instead of skipping past it.
    const to = active === -1 ? Math.max(0, cards.findIndex((c) => c.id === lastId)) : next;
    cards[to].link.focus();
  };
  doc.addEventListener('keydown', onKeyDown);
  const detachGlassSpecular = attachGlassSpecular(list, cards, win);

  const focusRemembered = () => {
    const initial = cards.find((c) => c.id === lastId) ?? cards[0];
    if (!initial) return;
    focusWithoutScroll(initial.link);
    revealIfOffscreen(win, initial.link, heading);
  };

  // bfcache: coming Back from a game restores this very DOM (the click
  // handler has since written the new choice), so re-read storage and move
  // the marker + focus; a normal load already mounted from fresh storage.
  const onPageShow = (/** @type {any} */ event) => {
    if (!event?.persisted) return;
    applyLast(readLastGame(storage, ids));
    focusRemembered();
  };
  win?.addEventListener?.('pageshow', onPageShow);

  focusRemembered();
  if (statusEl) statusEl.textContent = '플레이할 시리즈를 선택하세요.';

  cleanups.set(root, () => {
    detachGlassSpecular();
    doc.removeEventListener('keydown', onKeyDown);
    win?.removeEventListener?.('pageshow', onPageShow);
    setSeriesSelectFlag(doc, false);
    restoreViewport();
    root.remove();
  });
  return root;
}

/** Coming-soon page for a selected but unregistered pack number (?game=7..99):
 *  Korean text only, the series chooser's centred layout and styling, one
 *  clear way back to the chooser. No fetches, no storage reads.
 *  @param {{
 *    statusEl?: HTMLElement | null,
 *    pack?: { id?: number, title?: string, subtitle?: string, playable?: boolean } | null,
 *    search?: string,
 *  }} options
 *  @returns {HTMLElement}
 */
export function mountComingSoon({ statusEl, pack }) {
  const doc = document;
  const stale = doc.getElementById('series-select');
  if (stale) unmountSeriesSelector(stale);

  const root = doc.createElement('main');
  root.id = 'series-select';
  root.className = 'series-select series-soon';
  root.setAttribute('aria-labelledby', 'series-select-title');

  const nameText = typeof pack?.title === 'string' && pack.title ? pack.title : SERIES_NAME;
  const { header } = createSeriesHeader(doc, {
    nameText,
    headingText: '준비 중인 시리즈입니다',
    leadText: '플레이할 수 있는 작품을 시리즈 선택에서 골라 주세요',
  });

  const back = doc.createElement('a');
  back.className = 'series-soon-back';
  back.setAttribute('href', '?select=1');
  back.textContent = '← 시리즈 선택으로';

  root.append(header, back);
  doc.body.append(root);
  setSeriesSelectFlag(doc, true);
  const restoreViewport = allowPageZoom(doc);
  focusWithoutScroll(back);
  if (statusEl) statusEl.textContent = comingSoonMessage(pack);

  cleanups.set(root, () => {
    setSeriesSelectFlag(doc, false);
    restoreViewport();
    root.remove();
  });
  return root;
}
