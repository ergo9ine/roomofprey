/** Headless scenario helpers (SCENARIOS owner).
 *
 * Shared by tests/headless/cases.mjs. All gameplay stays browser-live:
 * helpers only READ the inspector snapshot (?inspect=1, observation only)
 * and drive the app through real native input (native title-menu stage,
 * native Enter/Escape/i/* keys, in-frame semantic controls, canvas taps).
 * No legacy web-panel button gameplay, no global VM mutation, no injected
 * flags, no mocked fetch/assets.
 */
import assert from 'node:assert/strict';

/** Navigate a fresh case page to the app with the read-only inspector. */
export async function gotoInspect(ctx) {
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await ctx.page.goto(`${base}/?inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoInspect', url: `${base}/?inspect=1` });
}

/** Read the latest inspector snapshot (observation only, never a driver). */
export async function readSnapshot(page) {
  return page.evaluate(() => {
    const inspector = document.getElementById('inspector');
    if (!inspector) return { found: false, reason: 'no #inspector element' };
    const pre = inspector.querySelector('pre');
    if (!pre) {
      return {
        found: false,
        reason: 'no #inspector pre (session may still be on title)',
        body: String(inspector.textContent ?? '').slice(0, 200),
      };
    }
    try {
      return { found: true, snap: JSON.parse(pre.textContent) };
    } catch (error) {
      return { found: true, parseError: String(error), text: pre.textContent.slice(0, 500) };
    }
  });
}

/** Require a parsed snapshot; throw with diagnostics when unavailable. */
export async function needSnapshot(page, what) {
  const data = await readSnapshot(page);
  assert.equal(data.found, true, `${what}: inspector snapshot unavailable (${data.reason ?? data.parseError})`);
  assert.ok(!data.parseError, `${what}: inspector JSON unparsable: ${data.parseError}`);
  return data.snap;
}

/** Native 1-bit LSB-first event bank read (mirrors state.js getSwitchEvent). */
export function eventBit(snap, id) {
  const bytes = snap?.switches?.events ?? [];
  const byte = bytes[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

/** Room-idle predicate over an inspector snapshot (mirrors isRoomIdle). */
export function snapshotIdle(snap) {
  if (!snap || snap.error) return false;
  if (snap.wait !== null) return false;
  if (Array.isArray(snap.queue) && snap.queue.length > 0) return false;
  if (snap.pendingRequest !== null && snap.pendingRequest !== undefined) return false;
  return true;
}

/** Compact one-line snapshot key for stall/change detection. */
export function snapKey(snap) {
  if (!snap) return 'none';
  return [
    snap.mapId, snap.funcId, snap.pc, snap.wait,
    snap.dialogue ? `${snap.dialogue.profileId}:${snap.dialogue.textId}` : '-',
    snap.popup ? `${snap.popup.type}:${snap.popup.keywordId ?? ''}` : '-',
    Array.isArray(snap.queue) ? snap.queue.length : '?',
  ].join('|');
}

/** Generic bounded poll; predicate returns {ok, value?, detail?}. */
export async function poll(page, predicate, { timeoutMs = 30000, intervalMs = 250, describe = 'condition' } = {}) {
  const start = Date.now();
  let last = null;
  for (;;) {
    last = await predicate();
    if (last && last.ok) return last.value;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`timeout waiting for ${describe}: ${last?.detail ?? 'no detail'}`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Wait until boot reaches title-ready: native title stage mounted with
 *  host title status. Read-only observation only; readiness is the real
 *  original title control, never the legacy hidden #btn-start disabled
 *  flag. The inspector snapshot (?inspect=1) is observation only. */
export async function waitForBoot(page, { timeoutMs = 45000 } = {}) {
  return poll(page, async () => {
    const state = await page.evaluate(() => ({
      status: document.getElementById('status')?.textContent ?? null,
      titleStage: !!document.querySelector('div[data-native-title-menu]'),
      titleControls: [
        ...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? []),
      ].map((b) => b.getAttribute('data-control')),
    }));
    if (typeof state.status === 'string' && state.status.startsWith('오류')) {
      throw new Error(`boot failed in app: ${state.status}`);
    }
    // S06-V02/S15-01/S17-01: the splash handoff writes no #status sentence
    // in pack 1 (HandsOnFrame_Finalize 0x49098 is silent), so title-ready
    // is the mounted title controls below, not the status line. The
    // status read stays as an error-only oracle.
    if (!state.titleStage) return { ok: false, detail: 'native title stage not mounted' };
    if (!Array.isArray(state.titleControls) || state.titleControls.length === 0) {
      return { ok: false, detail: 'native title has no ready controls' };
    }
    return { ok: true, value: state };
  }, { timeoutMs, describe: 'title-ready boot' });
}

/** Count canvas pixels with visible (non-near-black) content. */
export async function canvasLitPixels(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no 2d context' };
    const w = canvas.width;
    const h = canvas.height;
    let data;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch (error) {
      return { ok: false, reason: `getImageData failed: ${String(error)}` };
    }
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    }
    return { ok: true, lit, w, h };
  });
}

/** Scenario-owned success screenshot at a meaningful checkpoint. */
export async function checkpointShot(ctx, name) {
  const file = `${ctx.artifactDir}/${name}.png`;
  await ctx.page.screenshot({ path: file });
  ctx.record({ checkpoint: name, file });
  return file;
}

/** Whether a selector is currently visible (real DOM visibility). */
export async function isVisible(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (el.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }, selector);
}

/** Current #status text. */
export async function statusText(page) {
  return page.evaluate(() => document.getElementById('status')?.textContent ?? '');
}

/** Native 2-bit MSB-first switch bank read (mirrors state.js char/keyword).
 *  bank is one of 'char', 'quest', 'keywords'. */
export function switch2bit(snap, bank, id) {
  const bytes = snap?.switches?.[bank] ?? [];
  const byte = bytes[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

/** Character rows with native unlocked value 1 (catalog-free scan). */
export function unlockedCharRows(snap, max = 64) {
  const rows = [];
  for (let row = 0; row < max; row++) {
    if (switch2bit(snap, 'char', row) === 1) rows.push(row);
  }
  return rows;
}

/** Keyword ids with native acquired value 2 (catalog-free scan). */
export function acquiredKeywordIds(snap, max = 64) {
  const ids = [];
  for (let id = 0; id < max; id++) {
    if (switch2bit(snap, 'keywords', id) === 2) ids.push(id);
  }
  return ids;
}

/** Inventory item types in slot order (compact, no holes). */
export function inventoryTypes(snap) {
  return (snap?.inventory ?? []).filter((t) => t !== null && t !== undefined);
}

/**
 * Convert a world point to browser pointer coordinates using the CURRENT
 * inspector camera/viewport (observation only). The transform mirrors the
 * product (`worldToScreen` over the renderer geometry, as used by
 * `eventWorldPoint` in app.js): screen = world + snapshot origin - live
 * camera scroll. The snapshot origin is the STATIC centering origin
 * (computeViewport: no camera term); the scroll lives only in
 * snapshot.camera. Never reuse fixed pixels after camera motion. Throws
 * when the point is outside the visible map viewport instead of forcing
 * an out-of-view click.
 */
export async function worldToBrowser(page, world, label) {
  const snap = await needSnapshot(page, `${label}:world-map`);
  const camera = snap.camera ?? { x: 0, y: 0 };
  const origin = snap.viewport?.origin ?? { x: 0, y: 0 };
  const native = {
    x: world.x - camera.x + origin.x,
    y: world.y - camera.y + origin.y,
  };
  // Button clicks auto-scroll controls into view, which can leave the
  // canvas above the viewport. Re-center it with a DOM scroll (layout
  // only, never VM state) and measure after the scroll settles.
  await page.evaluate(() => {
    document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
  });
  await page.waitForTimeout(150);
  const rect = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const box = canvas.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  });
  assert.ok(rect && rect.width > 0 && rect.height > 0, `${label}: canvas rect unreadable`);
  if (native.x < 0 || native.x > 240 || native.y < 52 || native.y > 348) {
    throw new Error(
      `${label}: world (${world.x},${world.y}) maps outside the map viewport `
      + `(${native.x.toFixed(1)},${native.y.toFixed(1)}) at camera (${camera.x},${camera.y}); `
      + 'keyboard cursor navigation or camera UI required, no forced click',
    );
  }
  const browser = {
    x: rect.left + (native.x * rect.width) / 240,
    y: rect.top + (native.y * rect.height) / 400,
  };
  const viewport = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  if (browser.x < 0 || browser.x > viewport.w || browser.y < 0 || browser.y > viewport.h) {
    throw new Error(
      `${label}: pointer (${browser.x.toFixed(1)},${browser.y.toFixed(1)}) outside viewport `
      + `(${viewport.w}x${viewport.h}); canvas rect (${rect.left.toFixed(1)},${rect.top.toFixed(1)},${rect.width.toFixed(1)}x${rect.height.toFixed(1)})`,
    );
  }
  return { native, browser, camera: { ...camera }, origin: { ...origin }, rect };
}

/** Real canvas click at a world point with full coordinate audit.
 *
 * The button click that precedes this may have left the canvas above the
 * viewport (worldToBrowser re-centers it with a layout-only DOM scroll).
 * The click itself runs through the host paint/input gate and may queue
 * behind an in-flight paint, so after the pointer event this awaits the
 * queued action START (snapshot key change or room leaving idle) with a
 * bounded 25ms poll before driveToIdle drains it. A click return alone
 * never proves VM observation.
 */
export async function clickWorld(ctx, world, label) {
  const before = await needSnapshot(ctx.page, `${label}:before-click`).catch(() => null);
  const beforeKey = before ? snapKey(before) : null;
  const mapped = await worldToBrowser(ctx.page, world, label);
  await ctx.page.mouse.click(mapped.browser.x, mapped.browser.y);
  ctx.record({
    click: label,
    world: { ...world },
    native: { x: +mapped.native.x.toFixed(1), y: +mapped.native.y.toFixed(1) },
    browser: { x: +mapped.browser.x.toFixed(1), y: +mapped.browser.y.toFixed(1) },
    camera: mapped.camera,
  });
  await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:action-start`);
    if (beforeKey !== null && snapKey(live) !== beforeKey) return { ok: true, value: true };
    if (!snapshotIdle(live)) return { ok: true, value: true };
    if (Array.isArray(live.queue) && live.queue.length > 0) return { ok: true, value: true };
    return { ok: false, detail: `no queued action start yet at ${snapKey(live)}` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} queued action start` });
  return mapped;
}

/**
 * Click a button inside a panel row identified by its strong-name prefix
 * (the selected marker appends ' [선택됨]', hence prefix match). Asserts
 * exactly one matching row and one exact-text button. Returns the full
 * row label actually picked (real UI proof of the selection).
 */
export async function clickPanelButton(page, panelId, rowName, buttonName, label) {
  const found = await page.evaluate(({ panelId, rowName, buttonName }) => {
    const panel = document.getElementById(panelId);
    if (!panel) return { ok: false, reason: `no #${panelId}` };
    const rows = [...panel.querySelectorAll('li')];
    const hits = [];
    for (let i = 0; i < rows.length; i++) {
      const strong = rows[i].querySelector('strong');
      if (strong && strong.textContent.startsWith(rowName)) hits.push({ index: i, label: strong.textContent });
    }
    if (hits.length === 0) {
      const names = rows.map((li) => li.querySelector('strong')?.textContent ?? '?');
      return { ok: false, reason: `no row starts with ${rowName} (rows: ${names.join('|')})` };
    }
    if (hits.length !== 1) {
      return { ok: false, reason: `ambiguous rows for ${rowName}: ${hits.map((h) => h.label).join('|')}` };
    }
    const buttons = [...rows[hits[0].index].querySelectorAll('button')].filter((b) => b.textContent === buttonName);
    if (buttons.length !== 1) {
      const texts = [...rows[hits[0].index].querySelectorAll('button')].map((b) => b.textContent);
      return { ok: false, reason: `no exact button ${buttonName} (buttons: ${texts.join('|')})` };
    }
    if (buttons[0].disabled || buttons[0].hidden) {
      return { ok: false, reason: `button ${buttonName} not operable (disabled/hidden)` };
    }
    return { ok: true, index: hits[0].index, label: hits[0].label };
  }, { panelId, rowName, buttonName });
  assert.equal(found.ok, true, `${label}: ${found.reason ?? 'panel lookup failed'}`);
  await page.click(`#${panelId} li >> nth=${found.index} >> button:text-is("${buttonName}")`);
  return found.label;
}

/** Click an exact-text button directly inside a panel (e.g. transfer-cancel). */
export async function clickPanelAction(page, panelId, buttonName, label) {
  const found = await page.evaluate(({ panelId, buttonName }) => {
    const panel = document.getElementById(panelId);
    if (!panel) return { ok: false, reason: `no #${panelId}` };
    if (panel.hidden) return { ok: false, reason: `#${panelId} hidden` };
    const buttons = [...panel.querySelectorAll('button')].filter((b) => b.textContent === buttonName);
    if (buttons.length !== 1) {
      return { ok: false, reason: `expected 1 ${buttonName}, found ${buttons.length}` };
    }
    if (buttons[0].disabled || buttons[0].hidden) return { ok: false, reason: `${buttonName} not operable` };
    const rect = buttons[0].getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { ok: false, reason: `${buttonName} not visible` };
    return { ok: true };
  }, { panelId, buttonName });
  assert.equal(found.ok, true, `${label}: ${found.reason ?? 'panel action lookup failed'}`);
  await page.click(`#${panelId} >> button:text-is("${buttonName}")`);
}

/** List exact button texts in the inventory panel (transfer-UI probe). */
export async function inventoryButtonTexts(page) {
  return page.evaluate(() => {
    const panel = document.getElementById('panel-inventory');
    if (!panel) return null;
    return [...panel.querySelectorAll('button')].map((b) => b.textContent);
  });
}

/**
 * Transfer-UI kind probe: 'explicit' when an owned inventory row offers
 * a real 전달 action (or a recipient chooser exists), else 'legacy'.
 * Read-only; the caller decides whether absence blocks or warns.
 */
export async function transferUiKind(page) {
  const texts = await inventoryButtonTexts(page);
  if (texts && texts.includes('전달')) return 'explicit';
  const chooser = await page.evaluate(() => {
    for (const el of document.querySelectorAll('section, div')) {
      const head = el.querySelector('h2');
      if (head && /전달/.test(head.textContent)) return true;
    }
    return false;
  });
  return chooser ? 'explicit' : 'legacy';
}

/** Inventory row display names in slot order (selected marker stripped). */
export async function inventoryNames(page) {
  return page.evaluate(() => {
    const panel = document.getElementById('panel-inventory');
    if (!panel) return null;
    return [...panel.querySelectorAll('li')].map((li) => {
      const strong = li.querySelector('strong');
      return strong ? strong.textContent.replace(/ \[선택됨\]$/, '') : null;
    });
  });
}

/** Wait for the rendered inventory mirror to commit the observed VM item changes. */
export function waitForInventoryNames(page, expected, label) {
  const expectedItems = JSON.stringify(expected);
  return poll(page, async () => {
    const actual = JSON.stringify(await inventoryNames(page));
    return actual === expectedItems
      ? { ok: true }
      : { ok: false, detail: `expected ${expectedItems}, saw ${actual}` };
  }, { timeoutMs: 5000, intervalMs: 25, describe: `${label} inventory names` });
}

/** Character row display names in panel order (selected marker stripped). */
export async function charRowNames(page) {
  return page.evaluate(() => {
    const panel = document.getElementById('panel-chars');
    if (!panel) return null;
    return [...panel.querySelectorAll('li')].map((li) => {
      const strong = li.querySelector('strong');
      return strong ? strong.textContent.replace(/ \[선택됨\]$/, '') : null;
    });
  });
}

/**
 * Read open native chooser rows as [{name, row, index}]: the transparent
 * row button's accessible name is the visible original recipient name,
 * data-row is the native RDI5 row, and data-index is the absolute
 * selected-index address (page*5+position). Null while the native
 * chooser is not open; current page only (page with ArrowDown).
 */
export async function transferRecipientRows(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return null;
    return [...layer.querySelectorAll('button[data-menu-action="transfer-row"]')].map((b) => ({
      name: b.getAttribute('aria-label') ?? null,
      row: b.getAttribute('data-row'),
      index: b.getAttribute('data-index'),
    }));
  });
}

/**
 * Current native menu paint identity (truthful readback, observation
 * only). The host stamps `data-menu-epoch/rev` for the current owner
 * whenever the layer syncs, and stamps `data-paint-epoch/rev/seq` ONLY
 * after an actual successful composed canvas commit. Readers must wait
 * for paint == menu before treating DOM rows as painted readiness;
 * row presence alone can precede a pending canvas paint. Null fields
 * while the layer is closed or before the first commit.
 */
/**
 * Strict paint-identity read: null/empty/missing metadata is rejected
 * BEFORE Number conversion (Number(null) === 0 would fake a match), so
 * an all-missing identity never compares equal to zero/ready. A valid
 * committed sequence (paintSeq >= 1) is required: DOM-row presence
 * alone can precede the first composed canvas commit.
 */
export function strictPaintNum(v) {
  if (v === null || v === undefined) return null;
  const s = String(v);
  if (s.trim() === '') return null;
  const n = Number(s);
  return Number.isInteger(n) ? n : null;
}
export async function nativeMenuPaintState(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return null;
    const num = (v) => {
      if (v === null || v === undefined) return null;
      const s = String(v);
      if (s.trim() === '') return null;
      const n = Number(s);
      return Number.isInteger(n) ? n : null;
    };
    return {
      menuEpoch: num(layer.getAttribute('data-menu-epoch')),
      menuRev: num(layer.getAttribute('data-menu-rev')),
      paintEpoch: num(layer.getAttribute('data-paint-epoch')),
      paintRev: num(layer.getAttribute('data-paint-rev')),
      paintSeq: num(layer.getAttribute('data-paint-seq')),
      rows: layer.querySelectorAll('button[data-menu-action="transfer-row"]').length,
    };
  });
}

/**
 * Absolute selected index of the open native transfer chooser, read
 * from the actually focused row control (the owner's focus always
 * tracks the selected row). Null when focus is elsewhere or the
 * chooser is closed.
 */
export async function nativeTransferSelectedIndex(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return null;
    const active = document.activeElement;
    if (!active || !layer.contains(active)) return null;
    if (active.getAttribute('data-menu-action') !== 'transfer-row') return null;
    const raw = active.getAttribute('data-index');
    if (raw === null || raw === undefined || String(raw).trim() === '') return null;
    const idx = Number(String(raw));
    return Number.isInteger(idx) ? idx : null;
  });
}

/** Fixture-page state (?inspect unused there): poll window.__qa.done. */
export async function qaDone(page, { timeoutMs = 60000 } = {}) {
  return poll(page, async () => {
    const state = await page.evaluate(() => {
      const qa = window.__qa;
      if (!qa) return { present: false };
      if (qa.error) return { present: true, error: String(qa.error) };
      if (qa.done === true) return { present: true, done: true };
      return { present: true, done: false, phase: qa.phase ?? null };
    });
    if (!state.present) return { ok: false, detail: 'no window.__qa (fixture page not loaded?)' };
    if (state.error) throw new Error(`fixture page error: ${state.error}`);
    if (state.done) return { ok: true, value: true };
    return { ok: false, detail: `fixture phase: ${state.phase}` };
  }, { timeoutMs, describe: 'fixture scene render' });
}

/** Read the fixture page report (observation of an owned page). */
export async function readQa(page) {
  return page.evaluate(() => window.__qa ?? null);
}
