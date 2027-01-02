/** Legal browser-live route drivers (SCENARIOS owner).
 *
 * Every driver below starts fresh (title screen) and interacts only via
 * real native input: native title-menu stage buttons, focused native
 * Enter/Space advance, native inventory/minimap keys, in-frame semantic
 * controls and canvas taps.
 * Snapshots from ?inspect=1 are observation only. Single native Enter per
 * dialogue/popup is the valid advance; production cadence is never changed.
 */
import assert from 'node:assert/strict';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';
import {
  clickWorld,
  gotoInspect,
  inventoryTypes,
  isVisible,
  needSnapshot,
  poll,
  snapKey,
  snapshotIdle,
  waitForBoot,
} from './helpers.mjs';

/** Approved serve-time label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS in src/game/vm.js): shipped -> served; labels without a declared correction stay verbatim. */
export function servedChoiceLabel(mapId, shipped) {
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
    (c) => c.mapId === mapId && c.shipped === shipped,
  );
  return declared ? declared.served : shipped;
}
export function servedChoiceLabels(mapId, shippedLabels) {
  return shippedLabels.map((label) => servedChoiceLabel(mapId, label));
}

/** Type-appropriate popup identity: keywordId/itemId/characterRow per popup type. */
function popupKey(popup) {
  if (!popup) return '';
  const id = popup.keywordId ?? popup.itemId ?? popup.characterRow ?? '';
  return `${popup.type ?? ''}:${id}`;
}

/**
 * Native notebook drivers (first slice): the bag opens through the real
 * native inventory key (KeyI -> overview0 -> overview-confirm -> 15-slot
 * bag), slots/popup/recipients are chosen on the positioned
 * #native-menu-layer affordances with select-then-confirm taps, and the
 * menu is closed through its nested cancel chain before room input
 * resumes. Tuple/inventory oracles are unchanged. Never #btn-bag.
 */
export async function nativeBagOpen(ctx, label) {
  const { page } = ctx;
  const state = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return { open: false, slots: 0, overview: false };
    return {
      open: true,
      slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
      overview: layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0,
    };
  });
  if (!state.open) {
    await page.keyboard.press('i');
  } else if (state.slots !== 15 && !state.overview) {
    await closeNativeBag(ctx, `${label}:reset`);
    await page.keyboard.press('i');
  }
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false };
      return { open: true };
    });
    if (live.open) return { ok: true, value: live };
    return { ok: false, detail: 'native notebook not open' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native notebook open` });
  // Native overview comes first and persists until OK: confirm the
  // selected tab to enter the 15-slot bag before slot interaction.
  const mode = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return 'closed';
    if (layer.querySelectorAll('button[data-menu-action="slot"]').length === 15) return 'bag';
    return 'overview';
  });
  if (mode === 'overview') {
    await page.click('#native-menu-layer >> button[data-menu-action="overview-confirm"]');
  }
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false, slots: 0 };
      // Strict: null/empty/missing identity is rejected BEFORE Number
      // conversion (Number(null) === 0 would fake a match).
      const num = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v);
        if (s.trim() === '') return null;
        const n = Number(s);
        return Number.isInteger(n) ? n : null;
      };
      return {
        open: true,
        slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
        menuEpoch: num(layer.getAttribute('data-menu-epoch')),
        menuRev: num(layer.getAttribute('data-menu-rev')),
        paintEpoch: num(layer.getAttribute('data-paint-epoch')),
        paintRev: num(layer.getAttribute('data-paint-rev')),
        paintSeq: num(layer.getAttribute('data-paint-seq')),
      };
    });
    // DOM slots alone can precede the pending canvas paint: require the
    // committed paint identity to match the current menu owner, plus a
    // valid committed sequence (paintSeq >= 1: no commit yet at 0).
    if (live.open && live.slots === 15
      && live.menuEpoch !== null && live.menuEpoch === live.paintEpoch
      && live.menuRev !== null && live.menuRev === live.paintRev
      && Number.isInteger(live.paintSeq) && live.paintSeq >= 1) return { ok: true, value: live };
    return { ok: false, detail: `native bag not painted (slots=${live.slots} menu=${live.menuEpoch}/${live.menuRev} paint=${live.paintEpoch}/${live.paintRev}/${live.paintSeq})` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native bag open` });
}

export async function closeNativeBag(ctx, label) {
  for (let i = 0; i < 5; i++) {
    const hidden = await ctx.page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
    if (hidden) return;
    await ctx.page.keyboard.press('Escape');
    await ctx.page.waitForTimeout(300);
  }
  const hidden = await ctx.page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
  assert.equal(hidden, true, `${label}: native menu closes through nested cancel`);
}

/**
 * Owned inventory slot for a display name, read from the actual opened
 * native controls: transparent layer buttons carry the visible original
 * names on aria-labels (S08-01: the pack-1 name is the drawn item name only,
 * with no `슬롯 N:` prefix). The read-only inspector
 * snapshot remains the strict state oracle for the final tuple.
 *
 * Duplicate display names exist in the catalog (e.g. two `리모콘` 49/50,
 * two `드라이버` 52/53, many `칩` 56,58..68): a bare name search returns
 * the FIRST matching slot, which is the wrong item once duplicates are
 * co-owned (late routes 15/16 hold several `칩` at once). Pass `slotHint`
 * (the exact ordered-inventory index, see `slotIndexOf`) to verify the
 * button at that data-slot really carries the name and use it instead.
 */
export async function slotOfItemName(page, itemName, label, slotHint) {
  if (slotHint !== undefined && slotHint !== null) {
    return slotOfItemNameAt(page, slotHint, itemName, label);
  }
  const slot = await page.evaluate((wanted) => {
    const layer = document.getElementById('native-menu-layer');
    const btn = [...(layer?.querySelectorAll('button[data-menu-action="slot"]') ?? [])]
      .find((b) => (b.getAttribute('aria-label') ?? '') === wanted);
    return btn ? btn.getAttribute('data-slot') : null;
  }, itemName);
  assert.ok(slot !== null, `${label}: native slot names ${itemName}`);
  return Number(slot);
}

/**
 * Pure ordered-inventory slot of an item type (native compact store, no
 * holes): the index the data steps carry as `inv`. Late-route drivers
 * pass this as `slotHint` so duplicate display names resolve to the exact
 * owned copy instead of the first name match.
 */
export function slotIndexOf(inventory, itemId) {
  assert.ok(Array.isArray(inventory), 'slotIndexOf: ordered inventory required');
  const slot = inventory.indexOf(itemId);
  assert.ok(slot >= 0, `slotIndexOf: item ${itemId} not owned in [${inventory}]`);
  return slot;
}

/**
 * Verify the native bag button at an exact data-slot carries a display
 * name (genuine-control proof, never a blind index): the click below
 * still goes through the real painted button. Throws loudly on mismatch
 * instead of silently picking a same-named neighbour.
 */
export async function slotOfItemNameAt(page, slot, itemName, label) {
  assert.ok(Number.isInteger(slot) && slot >= 0, `${label}: exact slot required`);
  const actual = await page.evaluate((s) => {
    const layer = document.getElementById('native-menu-layer');
    const btn = layer && !layer.hidden
      ? layer.querySelector(`button[data-menu-action="slot"][data-slot="${s}"]`)
      : null;
    return btn ? btn.getAttribute('aria-label') : null;
  }, slot);
  // S08-01: match the pack-1 item name without an index prefix.
  assert.ok(
    actual === itemName,
    `${label}: slot ${slot} names ${itemName} (got ${actual ?? 'missing'})`,
  );
  return slot;
}

async function nativePopupVisible(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="popup"]').length === 4;
  });
}

/** Select-then-confirm tap on a bag slot; ensures the 2x2 popup is open. */
async function openPopupForSlot(ctx, slot, label) {
  await ctx.page.click(`#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slot}"]`);
  await ctx.page.waitForTimeout(300);
  if (!(await nativePopupVisible(ctx.page))) {
    await ctx.page.click(`#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slot}"]`);
    await ctx.page.waitForTimeout(300);
  }
  assert.equal(await nativePopupVisible(ctx.page), true, `${label}: 2x2 action popup open`);
}

/** Select-then-confirm tap on a 2x2 popup entry; second tap confirms. */
async function confirmPopupIndex(ctx, index, label) {
  await ctx.page.click(`#native-menu-layer >> button[data-menu-action="popup"][data-index="${index}"]`);
  await ctx.page.waitForTimeout(300);
}

/** Transfer-chooser rows visible in the native layer (draft open). */
async function nativeTransferVisible(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="transfer-row"]').length;
  });
}

/**
 * Visible popup acknowledgment controls (observation only). The
 * original type0 acquisition frame offers its positioned OK control
 * on #acquire-layer; every other popup advances through the focused
 * native Enter key for the current popup owner (never a legacy
 * #panel-popup fallback, never #btn-next). Priority is native first so
 * the ack path proves the genuine control.
 */
export async function popupControls(page) {
  return page.evaluate(() => {
    const isShown = (el) => {
      if (!el) return false;
      if (el.hidden) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const acquireEl = document.querySelector('#acquire-layer button[data-menu-action="acquire-ok"]');
    const acquire = (() => {
      const layer = document.getElementById('acquire-layer');
      if (!layer || layer.hidden || !acquireEl || acquireEl.disabled) return false;
      return isShown(acquireEl);
    })();
    return { acquire, nativeEnter: true };
  });
}

/**
 * Read the current acquisition queue and the OK button's center hit in
 * one DOM observation. The layer's menu and button can remount per output.
 */
export function observeAcquireOk(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('acquire-layer');
    const menu = document.getElementById('native-menu-layer');
    const active = layer !== null && !layer.hidden;
    const pending = active ? Number(layer.getAttribute('data-acquire-pending') ?? NaN) : 0;
    const button = active ? layer.querySelector('button[data-menu-action="acquire-ok"]') : null;
    const rect = button?.getBoundingClientRect();
    const point = button && !button.disabled && rect?.width > 0 && rect?.height > 0
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : null;
    const hit = point && document.elementFromPoint(point.x, point.y);
    const hitButton = hit ? hit.closest('button') : null;
    return {
      pending, point, ownsHit: !!button && !!hit && button.contains(hit),
      hitAction: hitButton?.getAttribute('data-menu-action') ?? null,
      hitLayer: hit ? hit.closest('#acquire-layer,#native-menu-layer')?.id ?? null : null,
      menuOpen: menu !== null && !menu.hidden,
    };
  });
}

/** Click the highest-priority visible popup control. Returns which one.
 *
 * Native acquire-OK remounts on a ~50ms cadence while the VM may already
 * acknowledge, so Playwright's repeated actionability/stability retries on
 * the selector race the replaced DOM node (detached-element timeout).
 * Observe the currently visible button rectangle once and deliver exactly
 * one genuine physical mouse click at its center — the same
 * any-canvas-touch / actual-button target the VM acknowledges. Otherwise
 * a single native Enter for the current popup owner. Never force, never
 * HTMLElement.click, never dispatched events, never direct app/VM
 * mutation, no retry loops, no legacy panel or #btn-next fallback.
 */
export async function clickPopupControl(page, controls) {
  if (controls.acquire) {
    const box = await page.locator('#acquire-layer >> button[data-menu-action="acquire-ok"]').boundingBox();
    if (!box || !Number.isFinite(box.x) || !Number.isFinite(box.y)
      || !Number.isFinite(box.width) || !Number.isFinite(box.height)
      || box.width <= 0 || box.height <= 0) {
      throw new Error('native acquire-ok has no finite positive rectangle; refusing blind click');
    }
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return 'acquire';
  }
  await page.keyboard.press('Enter');
  return 'native-enter';
}

/**
 * Send exactly one real Enter key press and guarantee the key is released
 * (observation-free driver primitive): keydown, then keyup; if keyup
 * fails, one more release is attempted before the original error
 * propagates, so Enter can never stay held into the next wait (e.g. a
 * choice screen the dialogue advance lands on). A failed keydown sends
 * nothing and needs no release.
 */
export async function pressEnterReleased(page) {
  assert.ok(page?.keyboard, 'pressEnterReleased: page keyboard required');
  await page.keyboard.down('Enter');
  try {
    await page.keyboard.up('Enter');
  } catch (error) {
    await page.keyboard.up('Enter').catch(() => {});
    throw error;
  }
}

/**
 * Record one visible terminal-text sighting with duplicate suppression.
 * Pure (testable): `seen` is the caller-owned array, `text` is already-read
 * DOM text, `pattern` is the exact terminal predicate. Returns the recorded
 * key or null. The text is sliced to the 120-char evidence key.
 */
export function noteTerminalSighting(seen, text, pattern) {
  const key = String(text ?? '').slice(0, 120);
  if (pattern.test(key) && !seen.includes(key)) {
    seen.push(key);
    return key;
  }
  return null;
}

/**
 * Record one visible ending-text sighting with duplicate suppression.
 * Pure (testable): `seen` is the caller-owned array, `text` is already-read
 * DOM text. Returns the recorded key or null. The ending source text is
 * original map109 text31 `}엔딩1 [종극]&`; matching on `엔딩1` observes the
 * real rendered line including its native framing bytes. Ending1-specific
 * by contract: ending2 routes must use noteEnding2Sighting, never this.
 */
export function noteEndingSighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩1/);
}

/**
 * Record one visible ending2-text sighting with duplicate suppression.
 * Pure (testable): same contract as noteEndingSighting but specific to the
 * original map110 text37 `}엔딩2 [시작되는 악몽]&`; matching on `엔딩2`
 * observes the real rendered line including its native framing bytes.
 */
export function noteEnding2Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩2/);
}

/**
 * Record one visible ending1-text sighting only for the FULL title
 * `엔딩1 [종극]` (map109 text31 `}엔딩1 [종극]&`). Pure (testable): same
 * dedup contract as noteEndingSighting, but the partial `/엔딩1/` pattern
 * would also admit 엔딩10..17 lines, which this evidence path must never
 * trust. `noteEndingSighting` keeps its historical contract for existing
 * callers; ending-1 evidence capture uses this exact-title noter.
 */
export function noteEnding1FullSighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩1 \[종극\]/);
}

/**
 * Snapshot identity of the waiting dialogue (pure, testable): map, func,
 * profile, and text id. Null unless the snapshot is actually waiting on
 * dialogue, so a stale pre-advance read can never masquerade as the live
 * dialogue identity.
 */
export function dialogueIdentityOf(snap) {
  if (!snap || snap.wait !== 'dialogue') return null;
  return `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
}

/**
 * Pure settled check for the effect of ONE dialogue Enter (testable).
 * Settled means the Enter's effect was OBSERVED consumed by the host,
 * so a next Enter may be considered by the caller: either the
 * wait/identity moved on (next dialogue, popup, select, ... — the
 * caller re-reads and classifies that outcome itself), or the visible
 * `#dialogue-live` text changed from its pre-Enter value and then
 * stayed stable for 3 consecutive observations (the Enter completed
 * the typewriter reveal; text that merely keeps typing is not settled).
 * There is deliberately NO fixed poll-count fallback: an unchanged
 * snapshot/live text, however long it stays unchanged, never proves
 * the Enter was consumed (it may still be queued behind a paint), so
 * it never settles — the caller's bounded poll throws instead of
 * sending a second Enter from that stale/unchanged read. Never settles
 * on a missing snapshot.
 */
export function dialogueEnterSettledAfter({
  identity, snap, liveText, stableCount, sawLiveChange,
} = {}) {
  if (!snap) return false;
  if (snap.wait !== 'dialogue') return true;
  if (dialogueIdentityOf(snap) !== identity) return true;
  if (sawLiveChange && Number.isInteger(stableCount) && stableCount >= 3) return true;
  return false;
}

/** Read current visible dialogue-live text (observation only). */
async function readDialogueLive(page) {
  return page.evaluate(() => document.getElementById('dialogue-live')?.textContent ?? '');
}

/**
 * Advance the CURRENT dialogue identity with exactly ONE Enter, then
 * synchronize on that Enter's real effect before returning: poll the
 * inspector snapshot plus the visible `#dialogue-live` text until
 * `dialogueEnterSettledAfter` reports the effect consumed (identity/wait
 * moved on, or the revealed text changed and stabilized). Immediately
 * before pressing, the snapshot is re-read: if the wait/identity has
 * already moved on since the caller's read (e.g. a NEW choice is now
 * showing), NO Enter is sent from that stale snapshot — the fresh
 * snapshot is returned for the caller to classify instead. The caller
 * likewise re-reads and classifies the settled snapshot itself, so an
 * advance that lands on a choice is observed there — never crossed by
 * a queued or repeated Enter. No fixed sleep or poll count is the
 * synchronization (the 50ms poll only paces observations of the host's
 * own reveal/advance frames): throws (bounded) if the single Enter
 * produces no observed effect, instead of stacking more Enters.
 * `onEnterPressed`, when given, fires once only after the Enter was
 * actually sent, so callers count only real input (a pre-commit skip
 * sends none).
 */
export async function advanceDialogueEnterOnce(page, label, identity, { timeoutMs = 15000, intervalMs = 50, onEnterPressed = null } = {}) {
  assert.ok(typeof identity === 'string' && identity.length > 0, `${label}: dialogue identity required`);
  const beforeLiveText = await readDialogueLive(page);
  const commitSnap = await needSnapshot(page, `${label}:dialogue-enter-commit`);
  if (commitSnap.wait !== 'dialogue' || dialogueIdentityOf(commitSnap) !== identity) {
    return commitSnap;
  }
  await pressEnterReleased(page);
  onEnterPressed?.();
  let lastLiveText = null;
  let stableCount = 0;
  let sawLiveChange = false;
  return poll(page, async () => {
    const snap = await needSnapshot(page, `${label}:dialogue-enter-settled`);
    let liveText = null;
    if (snap.wait === 'dialogue' && dialogueIdentityOf(snap) === identity) {
      liveText = await readDialogueLive(page);
      if (liveText === lastLiveText) {
        stableCount += 1;
      } else {
        lastLiveText = liveText;
        stableCount = 1;
      }
      if (liveText !== beforeLiveText) sawLiveChange = true;
    }
    if (dialogueEnterSettledAfter({ identity, snap, liveText, stableCount, sawLiveChange })) {
      return { ok: true, value: snap };
    }
    return {
      ok: false,
      detail: `identity=${identity} wait=${snap.wait} stable=${stableCount} sawChange=${sawLiveChange} live=${JSON.stringify((liveText ?? '').slice(0, 60))}`,
    };
  }, { timeoutMs, intervalMs, describe: `${label} dialogue Enter effect settled` });
}

/**
 * Fail fast on a real host status error instead of timing out later on a
 * missing next button. Only the product's own reliable error surfaces are
 * observed: reportError notifies `오류: ...` and halt notifies
 * `미구현 구간에서 멈췄습니다` (same `오류` prefix precedent as waitForBoot).
 * Ordinary status text never matches; observation only, no state writes.
 */
async function throwOnStatusError(page, label) {
  const text = await page.evaluate(() => document.getElementById('status')?.textContent ?? '');
  if (text.startsWith('오류') || text.includes('미구현 구간에서 멈췄습니다')) {
    throw new Error(`${label}: host status error: ${text.slice(0, 300)}`);
  }
}

/** Minigame panel must be open (ordinary DOM, not a shadow root).
 *
 * Same-page frame observation: reads the REAL pending mini id from the
 * live snapshot (never the expected test id) plus read-only frame/canvas
 * geometry on this SAME page, asserts in-frame ownership, and records it
 * through ctx.record. Inspect-mode geometry is inspect-only (this chain
 * runs ?inspect=1 for read-only snapshots; never a normal-URL claim).
 */
export async function requireMinigamePanel(ctx, label) {
  const open = await ctx.page.evaluate(() => document.getElementById('panel-minigame')?.hidden === false);
  assert.equal(open, true, `${label}: minigame panel open`);
  const snap = await needSnapshot(ctx.page, `${label}:mini-id`).catch(() => null);
  const observedMini = snap?.pendingRequest?.type === 'minigame' && Number.isInteger(snap.pendingRequest.id)
    ? snap.pendingRequest.id
    : null;
  const { readMiniFrame, assertMiniFrameOwned } = await import('./mini-frame-observe.mjs');
  const obs = await readMiniFrame(ctx.page, { label: `${label}:mini-entry` });
  const checked = assertMiniFrameOwned(obs, { phase: 'entry', miniId: observedMini });
  ctx.record({
    miniFrame: label,
    phase: 'entry',
    observedMini,
    inspectOnly: checked.inspectOnly,
    frame: checked.frame,
    canvas: { width: checked.canvas.width, height: checked.canvas.height, hidden: checked.canvas.hidden },
    miniControls: checked.miniPanel.controls.length,
  });
}

/** Current minigame text line (.mg-text). */
export async function minigameText(page) {
  return page.evaluate(() => document.querySelector('#panel-minigame .mg-text')?.textContent ?? '');
}

/** Click the minigame panel's exact-name 확인 button (real input). */
export async function minigameConfirm(ctx, label) {
  await ctx.page.click('#panel-minigame >> button:text-is("확인")');
  ctx.record({ minigameConfirm: label });
}

/** Poll until the minigame panel closes (real exit/return completed).
 *
 * Same-page teardown observation: read-only frame/canvas geometry on this
 * SAME page proves the mini surface left and the room canvas restored.
 * Recorded through ctx.record; inspect-mode geometry stays inspect-only.
 */
export async function awaitMinigameClose(ctx, label) {
  await poll(ctx.page, async () => {
    const hidden = await ctx.page.evaluate(() => document.getElementById('panel-minigame')?.hidden !== false);
    if (hidden) return { ok: true, value: true };
    return { ok: false, detail: 'minigame panel still open' };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} minigame panel closes` });
  // The inspector <pre> is refreshed by the host frame loop, not by the
  // controller's synchronous exit. Reading it immediately after the panel
  // hides can return the previous `wait:'minigame'` snapshot even though
  // resolveMinigame already reserved the exit loader. Wait (bounded) for the
  // inspector to publish the post-handoff state; a genuinely still-pending or
  // newly requested minigame keeps wait='minigame' and fails here instead of
  // being mistaken for a transient by the next route step.
  const waitAfter = await poll(ctx.page, async () => {
    const snap = await needSnapshot(ctx.page, `${label}:exit-state`);
    if (snap.wait === 'minigame') {
      return { ok: false, detail: `still wait=minigame pending=${JSON.stringify(snap.pendingRequest)}` };
    }
    return { ok: true, value: snap.wait };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} minigame exit leaves the VM wait` });
  ctx.record({ minigameExit: label, wait: waitAfter });
  const { readMiniFrame, assertMiniFrameOwned } = await import('./mini-frame-observe.mjs');
  const obs = await readMiniFrame(ctx.page, { label: `${label}:mini-teardown` });
  const checked = assertMiniFrameOwned(obs, { phase: 'teardown', miniId: null });
  ctx.record({
    miniFrame: label,
    phase: 'teardown',
    inspectOnly: checked.inspectOnly,
    canvasVisible: checked.canvas.visible,
  });
}

/** Center of a minigame button in viewport pixels (scrolls into view first). */
export async function minigameButtonCenter(page, selector, nth) {
  const button = page.locator(selector).nth(nth);
  await button.waitFor({ state: 'visible', timeout: 30_000 });
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  assert.ok(box, `minigame button ${selector} nth=${nth} visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Break the six walls through the native key route and wait for each hit to render. */
export async function breakWallMini0(ctx, label) {
  const { page } = ctx;
  const grid = page.locator('#panel-minigame .mg-wall-grid.mg-wall-art');
  const region = (index) => grid.locator(`button[data-region="${index}"]`);
  await grid.waitFor({ state: 'visible', timeout: 30_000 });
  assert.equal(await grid.locator('button[data-region]').count(), 6, `${label}: six wall regions`);
  await region(0).focus();

  // Painted wall sprites overlap the DOM hit regions. The phone keys select
  // a single region without depending on the sprite under the cursor.
  const path = [[0, null], [1, 'ArrowRight'], [3, 'ArrowDown'], [2, 'ArrowLeft'],
    [4, 'ArrowDown'], [5, 'ArrowRight']];
  const waitOptions = (stage) => ({ timeoutMs: 3_000, intervalMs: 25, describe: `${label}: ${stage}` });
  for (const [index, key] of path) {
    const button = region(index);
    if (key) await page.keyboard.press(key);
    await poll(page, async () => ({ ok: (await button.getAttribute('aria-pressed')) === 'true' }),
      waitOptions(`wall ${index + 1} selected`));
    const target = index === 5 ? 14 : 15;
    for (let hits = 1; hits <= target; hits++) {
      const expected = `벽 ${index + 1}: ${hits}/15`;
      await page.keyboard.press('Enter');
      await poll(page, async () => {
        const text = await button.textContent();
        return { ok: text === expected, detail: text };
      }, waitOptions(expected));
    }
    ctx.record({ minigameWall: index, label, text: await button.textContent() });
  }

  assert.doesNotMatch(await minigameText(page), /문을 발견했다/, `${label}: no result before the final hit`);
  ctx.record({ minigameWall: 5, label, preFinal: '[15,15,15,15,15,14]' });
  await page.keyboard.press('Enter');
  return poll(page, async () => {
    const text = await minigameText(page);
    const gridGone = await grid.count() === 0;
    return { ok: /문을 발견했다/.test(text) && gridGone, value: text, detail: text };
  }, waitOptions('final wall result'));
}

/**
 * Steam minigame (ID1) via real pointer holds with the real rAF clock.
 * holds: [{index, ms}] heated in order; the final region holds until the
 * success text appears. No page.clock, no fake ticks, no session calls.
 * The shared 10-minute gas timer keeps running; it is never paused here.
 */
export async function driveMini1Steam(ctx, label, { holds, successText = '의문의 문자를 얻었다' } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(holds) && holds.length > 0, `${label}: holds required`);
  // Native steam surface: heat lives in the hold buttons' aria readout
  // (transparent cells over the mirror; no visible ms/stars leak).
  // aria-valuetext mirrors the legacy "<ms>ms[ (발견)]" label exactly.
  const readRows = () => page.evaluate(() => [...document.querySelectorAll('#panel-minigame button.mg-hold')].map((btn) => ({
    btn: btn.textContent ?? null,
    label: btn.getAttribute('aria-valuetext') ?? null,
  })));
  for (const [hi, hold] of holds.entries()) {
    const last = hi === holds.length - 1;
    const center = await minigameButtonCenter(page, '#panel-minigame button.mg-hold', hold.index);
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    ctx.record({ mini1HoldStart: `${label}:region${hold.index}` });
    let text = null;
    try {
      if (last) {
        text = await poll(page, async () => {
          const t = await minigameText(page);
          if (t.includes(successText)) return { ok: true, value: t };
          return { ok: false, detail: `mg-text: ${t}` };
        }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} steam success` });
      } else {
        // Stages recompute in didRender after the paint syncing aria heat
        // (session.js): require heat AND "(발견)" in one observation.
        await poll(page, async () => {
          const rows = await readRows();
          const rowLabel = String(rows[hold.index]?.label ?? '');
          const ms = Number.parseFloat(rowLabel.match(/([\d.]+)ms/)?.[1] ?? 'NaN');
          if (Number.isFinite(ms) && ms >= hold.ms && rowLabel.includes('(발견)')) return { ok: true, value: ms };
          return { ok: false, detail: `region ${hold.index} heat: ${rows[hold.index]?.label}` };
        }, { timeoutMs: 20000, intervalMs: 100, describe: `${label} region ${hold.index} heat` });
      }
    } finally {
      await page.mouse.up();
    }
    if (last) {
      ctx.record({ mini1HoldEnd: `${label}:region${hold.index}-success`, text });
    } else {
      const rows = await readRows();
      assert.match(String(rows[hold.index]?.label ?? ''), /\(발견\)/, `${label}: region ${hold.index} rendered stage 2`);
      ctx.record({ mini1HoldEnd: `${label}:region${hold.index}`, label: rows[hold.index]?.label });
    }
    await page.waitForTimeout(150);
  }
}

/**
 * Sliding-puzzle minigame (ID2) via native keys in handed order, then
 * a separate answer confirm and a separate result confirm.
 */
export async function driveMini2Slide(ctx, label, { cells, successText = '배경 완성' } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(cells) && cells.length > 0, `${label}: cells required`);
  const buttons = page.locator('#panel-minigame .mg-grid.c3 > button');
  await buttons.nth(8).waitFor({ state: 'visible', timeout: 30_000 });
  const readBoard = async () => (await buttons.allTextContents()).slice(0, 9);
  let board = await readBoard();
  const keypad = '789456123';
  for (const [mi, cell] of cells.entries()) {
    const empty = board.indexOf('빈칸');
    const distance = Math.abs(empty % 3 - cell % 3) + Math.abs(Math.floor(empty / 3) - Math.floor(cell / 3));
    assert.ok(empty >= 0 && keypad[cell] && distance === 1, `${label}: tile ${cell} is adjacent to the blank`);
    const expected = [...board];
    [expected[empty], expected[cell]] = [expected[cell], expected[empty]];
    await page.keyboard.press(keypad[cell]);
    board = await poll(page, async () => {
      const visible = await readBoard();
      return { ok: visible.length === 9 && visible.every((tile, i) => tile === expected[i]), value: visible,
        detail: visible.join(',') };
    }, { timeoutMs: 3_000, intervalMs: 25, describe: `${label}: tile move ${mi + 1}` });
    if ((mi + 1) % 6 === 0) ctx.record({ mini2Moves: `${label}:${mi + 1}/${cells.length}` });
  }
  assert.deepEqual(board, ['0', '1', '2', '3', '4', '5', '6', '7', '빈칸'], `${label}: solved board before answer confirm`);
  ctx.record({ mini2Solved: label, board });
  await page.keyboard.press('Enter');
  const text = await poll(page, async () => {
    const t = await minigameText(page);
    if (t.includes(successText)) return { ok: true, value: t };
    return { ok: false, detail: `mg-text: ${t}` };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} slide success` });
  await minigameConfirm(ctx, `${label}:result`);
  await awaitMinigameClose(ctx, label);
  ctx.record({ mini2Success: label, text });
}

/**
 * Slate minigame (ID3, clue viewer) via native layer keys and picture taps
 * in handed order, then the native Escape return (ID3 has no
 * success flag; outcome must be return with no 107 bit).
 */
export async function driveMini3Slate(ctx, label, { layers } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(layers) && layers.length === 3, `${label}: 3 slate layers required`);
  const panel = page.locator('#panel-minigame');
  const frame = panel.locator('canvas.mg-slate');
  const note = panel.locator('.mg-note').filter({ hasText: /^L1\(/ });
  await note.waitFor({ state: 'attached', timeout: 30_000 });
  await frame.scrollIntoViewIfNeeded();
  const box = await frame.boundingBox();
  assert.ok(box, `${label}: slate frame`);
  const layerKeys = ['NumpadMultiply', '0', 'NumpadSubtract'];
  const waitOptions = (stage) => ({ timeoutMs: 3_000, intervalMs: 25, describe: `${label}: ${stage}` });
  for (const { layer } of layers) {
    await page.keyboard.press(layerKeys[layer]);
    const selected = panel.locator('.mg-ghost[aria-pressed="true"]').filter({ hasText: `네모 ${layer + 1}` });
    await selected.waitFor({ state: 'attached', timeout: 3_000 });
    // Near the picture's (60,127) origin, centering any piece clamps it to (0,0).
    await page.mouse.click(box.x + 62 * box.width / 240, box.y + 129 * box.height / 400);
    const pos = await poll(page, async () => {
      const text = await note.textContent();
      return { ok: text.includes(`L${layer + 1}(0,0)`), value: text, detail: text };
    }, waitOptions(`slate layer ${layer + 1} at origin`));
    ctx.record({ mini3Layer: `${label}:layer${layer}`, pos });
  }
  const pos = await note.textContent();
  assert.equal(pos, 'L1(0,0) L2(0,0) L3(0,0)', `${label}: all slate layers at origin`);
  ctx.record({ mini3Origin: label, pos });
  await page.keyboard.press('Escape');
  await awaitMinigameClose(ctx, label);
}

/**
 * Digit-lock minigame (ID4/5/6) via native digit selection and up/down edits,
 * then a separate answer confirm and a separate result confirm.
 */
export async function driveLockDigits(ctx, label, { edits, answer, successText } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(edits) && edits.length > 0, `${label}: digit edits required`);
  const panel = page.locator('#panel-minigame');
  const cells = panel.locator('.mg-hit > button');
  const waitForSelection = (index) => panel.getByRole('button', { name: `자릿수 ${index + 1} 올리기`, exact: true })
    .waitFor({ state: 'visible', timeout: 3_000 });
  let selected = 0;
  await waitForSelection(selected);
  for (const edit of edits) {
    const direction = Math.sign(edit.index - selected);
    for (let n = Math.abs(edit.index - selected); n > 0; n--) {
      await page.keyboard.press(direction > 0 ? 'ArrowRight' : 'ArrowLeft');
      selected += direction;
      await waitForSelection(selected);
    }
    const cell = cells.nth(edit.index);
    let digit = Number(await cell.textContent());
    const down = edit.dir === 'down';
    for (let n = 0; n < edit.count; n++) {
      digit = (digit + (down ? 9 : 1)) % 10;
      await page.keyboard.press(down ? 'ArrowDown' : 'ArrowUp');
      await poll(page, async () => {
        const text = await cell.textContent();
        return { ok: text === String(digit), detail: text };
      }, { timeoutMs: 3_000, intervalMs: 25, describe: `${label}: digit ${edit.index + 1} becomes ${digit}` });
    }
  }
  // Native lock surface: the first three hit children are the digit cells.
  const digits = (await cells.allTextContents()).slice(0, 3);
  assert.deepEqual(digits, answer.map(String), `${label}: digits before answer confirm`);
  ctx.record({ lockDigits: label, digits });
  await page.keyboard.press('Enter');
  const text = await poll(page, async () => {
    const t = await minigameText(page);
    const solved = successText === undefined ? /도어[록락] 해제/.test(t) : t.includes(successText);
    if (solved) return { ok: true, value: t };
    return { ok: false, detail: `mg-text: ${t}` };
  }, { timeoutMs: 30000, intervalMs: 100, describe: `${label} lock success` });
  await minigameConfirm(ctx, `${label}:result`);
  await awaitMinigameClose(ctx, label);
  ctx.record({ lockSuccess: label, text });
}

/** Clear a retained item selection via the real Escape path (사용 해제). */
export async function clearUseViaEscape(ctx, label) {
  const isCleared = (snap) => snap.useData?.every((part) => part === -1) && snap.useData.length === 3;
  const before = await needSnapshot(ctx.page, `${label}:before clear`);
  // Map reload and minigame return can clear the tuple themselves. In that
  // state Escape opens the notebook, so there is no cancel input to send.
  if (isCleared(before)) {
    ctx.record({ clearUse: label, useData: [...before.useData], via: 'already-clear' });
    return before;
  }
  await focusGame(ctx, `${label}:focus`);
  await ctx.page.keyboard.press('Escape');
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:cleared`);
    if (isCleared(live)) return { ok: true, value: live };
    return { ok: false, detail: `useData [${[...(live.useData ?? [])]}]` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} use cleared` });
  ctx.record({ clearUse: label, useData: [...(snap.useData ?? [])] });
  return snap;
}

/**
 * Drain dialogue/popups until the EXPECTED native gameover boundary (never
 * force idle, never auto-acknowledge the terminal). Captures visible
 * dialogue-live sightings of the ending text via `noteSighting` (defaults
 * to the ending1-specific noter; ending2 routes pass noteEnding2Sighting
 * so the ending1 predicate stays specific). Unexpected minigame/select/
 * credits or a different gameover id throw.
 */
export async function driveToGameoverBoundary(ctx, { timeoutMs = 300000, intervalMs = 50, label = 'drive', expectId = 1, noteSighting = noteEndingSighting } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const dialogueIdSet = new Set();
  const popupIdSet = new Set();
  const endingSightings = [];
  let dialogueClicks = 0;
  let popupClicks = 0;
  let steps = 0;
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
    }
  };
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps (mapsSeen: ${mapsSeen.join(',')})`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary at map ${snap.mapId}: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      throw new Error(`${label}: BLOCKED at unexpected choice: ${options} [map ${snap.mapId}]`);
    }
    if (snap.wait === 'minigame' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at unexpected ${snap.wait} handoff [map ${snap.mapId}]`);
    }
    if (snap.wait === 'gameover') {
      const pending = snap.pendingRequest ?? null;
      assert.deepEqual(pending, { type: 'gameover', id: expectId }, `${label}: terminal gameover id`);
      ctx.record({
        route: label, terminal: 'gameover', gameoverId: pending?.id ?? null,
        steps, dialogueClicks, popupClicks, mapsSeen,
        endingSightings, dialogueIds: [...dialogueIdSet], popupIds: [...popupIdSet],
      });
      return {
        stopped: 'gameover', snap, mapsSeen, dialogueIds: [...dialogueIdSet], popupIds: [...popupIdSet],
        endingSightings, dialogueClicks, popupClicks, steps,
      };
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the expected gameover boundary`);
    }
    if (snap.wait === 'dialogue' || snap.wait === 'popup') {
      if (snap.wait === 'dialogue') {
        // Pre-barrier sighting: text visible for the loop-entry snapshot.
        // The snapshot can advance before async host render, so this read
        // alone cannot prove the clicked dialogue; the commit branch below
        // re-captures the actually visible text for the same fresh identity.
        const sightedPre = noteSighting(endingSightings, await readDialogueLive(page));
        if (sightedPre) ctx.record({ endingTextSighting: label, text: sightedPre, at: 'pre-barrier' });
        const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
        const deadline = Date.now() + 2000;
        let clicked = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:dialogue-barrier`);
          noteMap(live.mapId);
          const liveIdentity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
          if (live.wait !== 'dialogue' || liveIdentity !== identity) break;
          if (true) { // native Enter owns dialogue advance (no #btn-next gate)
            const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
            noteMap(fresh.mapId);
            const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
            if (fresh.wait !== 'dialogue' || freshIdentity !== identity) break;
            // Commit-branch capture: same fresh identity, next visible —
            // record the text actually on screen immediately BEFORE the
            // click, so a newly rendered ending is never clicked unrecorded.
            const sightedCommit = noteSighting(endingSightings, await readDialogueLive(page));
            if (sightedCommit) ctx.record({ endingTextSighting: label, text: sightedCommit, at: 'commit' });
            await page.keyboard.press('Enter');
            dialogueClicks += 1;
            // Post-commit capture: pressing OK during typing COMPLETES the
            // whole page first (app.js runAction('dialogue'): `revealShown =
            // total`; the native fast-forwards the reveal the same way), so
            // the full visible line — trailing native framing glyph included —
            // appears only AFTER the pre-click read above. Under load the
            // pre-click read can land on the partial typewriter frame and the
            // dialogue identity can advance before the full line is read
            // again, losing the exact ending text (chain-ending10 flake at
            // fe1-155). Re-read here, and once more a tick later in case the
            // completing action was queued behind an in-flight paint.
            // Additive only: sightings are deduped and every assertion that
            // uses them requires the exact string, so this can never turn a
            // real miss into a pass.
            const sightedPost = noteSighting(endingSightings, await readDialogueLive(page));
            if (sightedPost) ctx.record({ endingTextSighting: label, text: sightedPost, at: 'post-commit' });
            await page.waitForTimeout(80);
            const sightedPostLate = noteSighting(endingSightings, await readDialogueLive(page));
            if (sightedPostLate) ctx.record({ endingTextSighting: label, text: sightedPostLate, at: 'post-commit-late' });
            if (fresh.dialogue) dialogueIdSet.add(`${fresh.mapId}:${fresh.funcId}:${fresh.dialogue.textId}`);
            clicked = true;
            break;
          }
          if (Date.now() > deadline) {
            assert.fail(`${label}: 다음 button still not visible after 2s (map ${live.mapId} identity ${identity})`);
          }
          await page.waitForTimeout(25);
        }
        if (clicked) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      }
      const identity = `${snap.mapId}:${snap.funcId}:${popupKey(snap.popup)}`;
      const deadline = Date.now() + 2000;
      let clicked = false;
      for (;;) {
        const live = await needSnapshot(page, `${label}:popup-barrier`);
        noteMap(live.mapId);
        if (live.wait !== 'popup' || `${live.mapId}:${live.funcId}:${popupKey(live.popup)}` !== identity) break;
        const controls = await popupControls(page);
        if (controls.acquire || controls.nativeEnter) {
          const fresh = await needSnapshot(page, `${label}:popup-commit`);
          noteMap(fresh.mapId);
          if (fresh.wait !== 'popup' || `${fresh.mapId}:${fresh.funcId}:${popupKey(fresh.popup)}` !== identity) break;
          if (fresh.popup) popupIdSet.add(popupKey(fresh.popup));
          const via = await clickPopupControl(page, controls);
          ctx.record({ popupAck: label, via, popup: popupKey(fresh.popup) });
          popupClicks += 1;
          clicked = true;
          break;
        }
        if (Date.now() > deadline) {
          assert.fail(`${label}: no popup control visible after 2s (map ${live.mapId} identity ${identity})`);
        }
        await page.waitForTimeout(25);
      }
      if (clicked) steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/**
 * Terminal game-over readiness over one observed UI state (pure, testable).
 * Native canvas owns the screen: requires an ACTUALLY VISIBLE `#game`
 * canvas plus the exact source snapshot (map109 / wait gameover /
 * `{type:gameover,id:1}`) AND one actual successful current paint receipt
 * validated against the readonly current terminal identity captured on
 * the same observation. The obsolete generic HTML panel stays hidden;
 * hidden DOM text alone never counts; planned/stale/failed paints never
 * produce receipts.
 */
export function isTerminalGameoverReady(ui) {
  if (!ui || typeof ui !== 'object') return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== 109) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === 1)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isTerminalReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === 1 && ui.identity.mapId === 109 && ui.identity.wait === 'gameover';
}

/**
 * Typed terminal game-over readiness over one observed UI state (pure,
 * testable). Same native-canvas contract as isTerminalGameoverReady but
 * for an arbitrary native kind: ACTUALLY VISIBLE canvas, hidden obsolete
 * panel with ZERO manual buttons, the expected map / wait gameover AND
 * the exact pending `{type:gameover,id:expectId}` request AND one actual
 * successful current paint receipt validated against the same-observation
 * terminal identity. Invalid/zero-paint/wrong-kind/stale/foreign/missing
 * receipts fail; legacy identity-free matches fail.
 */
export function isTerminalGameoverKindReady(ui, { expectId, mapId } = {}) {
  if (!ui || typeof ui !== 'object') return false;
  if (!Number.isInteger(expectId) || !Number.isInteger(mapId)) return false;
  if (ui.canvasVisible !== true) return false;
  if (ui.panelVisible !== false) return false;
  if (Array.isArray(ui.buttons) && ui.buttons.length !== 0) return false;
  if (ui.mapId !== mapId) return false;
  if (ui.wait !== 'gameover') return false;
  if (!ui.pending || typeof ui.pending !== 'object') return false;
  if (!(ui.pending.type === 'gameover' && ui.pending.id === expectId)) return false;
  if (!ui.identity || typeof ui.identity !== 'object') return false;
  return isTerminalReceiptCurrent(ui.receipt, ui.identity)
    && ui.identity.kind === expectId && ui.identity.mapId === mapId && ui.identity.wait === 'gameover';
}

/**
 * Pure receipt check (testable): one actual successful current canvas
 * presentation receipt matching the live terminal identity observed on
 * the same poll. `live` is the readonly current identity
 * `{ revision, generation, sessionToken, request, occurrence,
 *   paintSerial, kind?, wait?, mapId?, pending? }`.
 * Rejects wrong/empty pending, negative revision, foreign
 * generation/sessionToken/request/occurrence, missing paintedAt,
 * zero/failed paint (paintSerial < 1, bad nativeState), stale
 * (old occurrence/paintSerial before the new owner's first paint),
 * wrong-kind, and map/wait mismatches. No legacy fallback: every live
 * identity field must be present and exact.
 */
export function isTerminalReceiptCurrent(receipt, live) {
  if (!receipt || typeof receipt !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  if (!Number.isInteger(receipt.revision) || receipt.revision < 0) return false;
  if (!Number.isInteger(receipt.generation) || receipt.generation < 0) return false;
  if (!Number.isInteger(receipt.sessionToken)) return false;
  if (!Number.isInteger(receipt.request)) return false;
  if (!Number.isInteger(receipt.occurrence) || receipt.occurrence < 0) return false;
  if (!Number.isInteger(receipt.paintSerial) || receipt.paintSerial < 1) return false;
  if (typeof receipt.paintedAt !== 'number' || !Number.isFinite(receipt.paintedAt) || receipt.paintedAt <= 0) return false;
  if (!receipt.pending || typeof receipt.pending !== 'object' || Array.isArray(receipt.pending)) return false;
  if (receipt.family !== 'gameover' && receipt.family !== 'credits' && receipt.family !== 'network') return false;
  if (live.family !== 'gameover' && live.family !== 'credits' && live.family !== 'network') return false;
  if (receipt.family !== live.family) return false;
  if (!Number.isInteger(live.revision) || !Number.isInteger(live.generation)) return false;
  if (!Number.isInteger(live.sessionToken) || !Number.isInteger(live.request)) return false;
  if (!Number.isInteger(live.occurrence) || !Number.isInteger(live.paintSerial)) return false;
  if (live.mapId === undefined || live.wait === undefined || live.pending === undefined) return false;
  if (!live.pending || typeof live.pending !== 'object' || Array.isArray(live.pending)) return false;
  if (receipt.revision !== live.revision) return false;
  if (receipt.generation !== live.generation) return false;
  if (receipt.sessionToken !== live.sessionToken) return false;
  if (receipt.request !== live.request) return false;
  if (receipt.occurrence !== live.occurrence) return false;
  if (receipt.paintSerial !== live.paintSerial) return false;
  if (receipt.mapId !== live.mapId) return false;
  if (receipt.wait !== live.wait) return false;
  if (receipt.kind !== live.kind) return false;
  if (receipt.family === 'gameover') {
    if (!Number.isInteger(receipt.kind) || receipt.kind < 0 || receipt.kind > 3) return false;
    if (!Number.isInteger(live.kind) || live.kind < 0 || live.kind > 3) return false;
    if (!Number.isInteger(receipt.nativeState) || receipt.nativeState < 0 || receipt.nativeState > 12) return false;
    if (receipt.wait !== 'gameover' || live.wait !== 'gameover') return false;
    if (receipt.pending.type !== 'gameover' || receipt.pending.id !== receipt.kind) return false;
    if (live.pending.type !== 'gameover' || live.pending.id !== receipt.kind) return false;
    if (receipt.pending.type !== live.pending.type || receipt.pending.id !== live.pending.id) return false;
  } else if (receipt.family === 'credits') {
    if (receipt.kind !== null || live.kind !== null) return false;
    if (receipt.wait !== 'credits' || live.wait !== 'credits') return false;
    if (receipt.pending.type !== 'credits') return false;
    if (live.pending.type !== 'credits') return false;
    if (receipt.pending.gameOverId !== 2) return false;
    if (live.pending.gameOverId !== 2) return false;
    if (receipt.pending.gameOverId !== live.pending.gameOverId) return false;
  } else {
    if (receipt.pending.type !== 'network') return false;
    if (live.pending.type !== 'network') return false;
    if (receipt.pending.netState !== live.pending.netState) return false;
    if (receipt.pending.sel !== live.pending.sel) return false;
  }
  return true;
}

/**
 * Wait boundedly for the real visible terminal game-over UI plus a matching
 * current inspector snapshot. Visibility is proven per element (own hidden
 * flag, computed display/visibility, nonzero box — hidden ancestors collapse
 * the box to zero, so they cannot pass), never inferred from textContent.
 * The fresh inspector snapshot must parse to map109 / wait gameover with the
 * exact pending `{type:gameover,id:1}` on the same poll. No fixed sleeps, no
 * clicks at the terminal, no forced state — observation only. Returns the
 * observed UI + full inspector text for assertions/evidence capture.
 */
/**
 * Wait boundedly for the native terminal game-over: ACTUALLY VISIBLE
 * `#game` canvas plus a matching current inspector snapshot AND one
 * actual successful current paint receipt validated against the readonly
 * current terminal identity captured on the SAME observation (snapshot,
 * receipts, and identity read in one evaluate). The obsolete generic
 * HTML panel stays hidden with ZERO manual buttons; the native sequence
 * auto-resolves (kind1 → 105/newcycle automatically, never an invisible
 * retired control click). `offerButton` is retained as an optional
 * retired-control canary: when supplied it must NOT be visible.
 * Observation only.
 */
export async function awaitTerminalGameoverKindUi(ctx, label, { timeoutMs = 30000, expectId, mapId, offerButton } = {}) {
  assert.ok(Number.isInteger(expectId), `${label}: expectId required`);
  assert.ok(Number.isInteger(mapId), `${label}: mapId required`);
  const state = await poll(ctx.page, async () => {
    const ui = await ctx.page.evaluate(() => {
      const isShown = (el) => {
        if (!el) return false;
        if (el.hidden) return false;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const notice = document.getElementById('panel-notice');
      const headingEl = notice?.querySelector('h2') ?? null;
      const buttons = [...(notice?.querySelectorAll('button') ?? [])].map((b) => b.textContent);
      const canvas = document.getElementById('game');
      const root = document.getElementById('inspector');
      const pre = root?.querySelector('pre');
      const inspectorFull = pre ? pre.innerText : root?.innerText ?? '';
      let parsedMapId = null;
      let wait = null;
      let pending = null;
      try {
        const snap = pre ? JSON.parse(pre.textContent) : null;
        parsedMapId = snap?.mapId ?? null;
        wait = snap?.wait ?? null;
        pending = snap?.pendingRequest ?? null;
      } catch {
        parsedMapId = null;
        wait = null;
        pending = null;
      }
      let identity = null;
      try {
        const identityPre = root?.querySelector('pre[data-terminal-identity]');
        identity = identityPre ? JSON.parse(identityPre.textContent) : null;
      } catch {
        identity = null;
      }
      let receipt = null;
      try {
        const receiptPre = root?.querySelector('pre[data-terminal-receipts]');
        const list = receiptPre ? JSON.parse(receiptPre.textContent) : [];
        const matches = Array.isArray(list) ? list.filter((r) => r && r.family === 'gameover'
          && r.kind === (pending?.id ?? null) && r.mapId === parsedMapId && r.wait === wait) : [];
        receipt = matches.length > 0 ? matches[matches.length - 1] : null;
      } catch {
        receipt = null;
      }
      return {
        canvasVisible: isShown(canvas),
        panelVisible: isShown(notice),
        heading: headingEl?.textContent ?? null,
        buttons,
        inspectorFull,
        mapId: parsedMapId,
        wait,
        pending,
        identity,
        receipt,
      };
    });
    if (offerButton !== undefined && Array.isArray(ui.buttons) && ui.buttons.includes(offerButton)) {
      return { ok: false, detail: `retired manual offer still visible: ${offerButton} (buttons=${ui.buttons.join('|')})` };
    }
    if (isTerminalGameoverKindReady(ui, { expectId, mapId })) return { ok: true, value: ui };
    return { ok: false, detail: `canvas=${ui.canvasVisible} panel=${ui.panelVisible} heading=${ui.heading} buttons=${JSON.stringify(ui.buttons)} map=${ui.mapId} wait=${ui.wait} pending=${JSON.stringify(ui.pending)} identity=${JSON.stringify(ui.identity)} receipt=${JSON.stringify(ui.receipt)}` };
  }, { timeoutMs, intervalMs: 100, describe: `${label} terminal gameover UI` });
  ctx.record({ terminalUi: label, canvasVisible: state.canvasVisible, receipt: state.receipt, identity: state.identity });
  return state;
}

export async function awaitTerminalGameoverUi(ctx, label, { timeoutMs = 30000 } = {}) {
  const state = await awaitTerminalGameoverKindUi(ctx, label, {
    timeoutMs, expectId: 1, mapId: 109,
  });
  assert.deepEqual(state.buttons, [], `${label}: no retired manual offer visible`);
  assert.equal(state.panelVisible, false, `${label}: obsolete generic panel hidden`);
  assert.equal(state.canvasVisible, true, `${label}: native canvas actually visible`);
  return state;
}

/** Fresh boot on the title screen; asserts title-ready state. */
export async function bootToTitle(ctx) {
  await gotoInspect(ctx);
  const boot = await waitForBoot(ctx.page);
  ctx.record({ route: 'bootToTitle', status: boot.status });
  await waitTitleGate(ctx.page, 'bootToTitle');
  return boot;
}

/**
 * Bounded wait for the native title input gate (R48,
 * TITLE_INPUT_GATE_MS from handoff) to open. The stage exposes the
 * real wall-clock gate as `data-title-gate="open|closed"`
 * (observation only); while closed the caller must not tap. Real
 * waiting only — no shortcut, no injected state, no weakened oracle.
 */
export async function waitTitleGate(page, label = 'title-gate') {
  await poll(page, async () => {
    const gate = await page.evaluate(() => document.querySelector('div[data-native-title-menu]')
      ?.getAttribute('data-title-gate') ?? null);
    if (gate === 'open') return { ok: true, value: gate };
    return { ok: false, detail: `native title gate not open (data-title-gate=${gate})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native title gate open` });
}

/**
 * Bounded wait for one genuine native title control to mount, proving
 * the previous tap actually advanced the title (never a blind click).
 */
async function waitTitleControl(page, controlId, label) {
  await poll(page, async () => {
    const controls = await titleControls(page);
    if (controls && controls.includes(controlId)) return { ok: true, value: controls };
    return { ok: false, detail: `native title control ${controlId} not mounted (${(controls ?? []).join(',')})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native title ${controlId}` });
}

/**
 * Native title-menu controls on the stage (genuine visible controls,
 * observation only). Null while the stage is not mounted.
 */
export async function titleControls(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('div[data-native-title-menu]');
    if (!stage) return null;
    return [...stage.querySelectorAll('button[data-control]')].map((b) => b.getAttribute('data-control'));
  });
}

/** Begin a new game through the original title rows (route 0).
 *
 * Native title path: splash any-tap -> main 게임시작 -> new 처음부터
 * -> fresh 예. Fresh case contexts hold no checkpoint, so the fresh
 * default is 예 with no replacement. The fresh tap retries once in
 * case select-then-confirm only selected first (a checkpoint must
 * exist for that, which fresh contexts never have).
 *
 * Fresh replacement boundary: when the fresh confirm replaces a
 * represented checkpoint, the host stages the new run UNPUBLISHED
 * behind the real `#title-layer [data-control="fresh-delete-ok"]`
 * notice and the title stays until a NEW real input acknowledges it
 * (never the initiating Fresh Yes click, never injected state).
 * Empty-origin Fresh shows no notice. The helper probes the real
 * visible control and, only when present with no session yet running,
 * clicks it once as the new acknowledgement before waiting for the
 * game session.
 *
 * After the taps, wait for the inspector session snapshot to exist:
 * enterGame builds it synchronously, so its absence means the taps did
 * not start a session (real failure, never papered over).
 */
export async function startNewGame(ctx) {
  const { page } = ctx;
  // Entry is splash on a clean boot, but a case may already have
  // dismissed it through genuine any-key input (R49: the original
  // advances the splash on any key after the gate, so e.g. a minimap
  // '*' probe lands on main). Both entries are proven by the genuine
  // mounted controls below; only genuine gated input can produce the
  // main view on a fresh boot, so continuing from main-0 weakens
  // nothing. Anything else (nogame leaf, missing stage) fails loudly.
  const entry = await poll(page, async () => {
    const controls = await titleControls(page);
    if (controls && controls.includes('title-any')) return { ok: true, value: { view: 'splash', controls } };
    if (controls && controls.includes('main-0')) return { ok: true, value: { view: 'main', controls } };
    return { ok: false, detail: `native title on neither splash nor main (${(controls ?? []).join(',')})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: 'native title splash-or-main entry' });
  if (entry.view === 'splash') {
    // R48 gate: the splash tap before the wall-clock gate opens is
    // dropped by the original (stays on splash), so wait for the real
    // gate with a bounded poll, then prove every advance by waiting for
    // the next genuine control instead of clicking blindly.
    await waitTitleGate(page, 'startNewGame');
    await page.click('div[data-native-title-menu] >> button[data-control="title-any"]');
    await waitTitleControl(page, 'main-0', 'startNewGame');
  } else {
    ctx.record({ route: 'startNewGame-entered-on-main', note: 'splash already dismissed by genuine any-key input' });
  }
  await page.click('div[data-native-title-menu] >> button[data-control="main-0"]');
  await waitTitleControl(page, 'new-0', 'startNewGame');
  await page.click('div[data-native-title-menu] >> button[data-control="new-0"]');
  await waitTitleControl(page, 'fresh-0', 'startNewGame');
  await page.click('div[data-native-title-menu] >> button[data-control="fresh-0"]');
  await page.waitForTimeout(800);
  const started = await page.evaluate(() => !!document.querySelector('#inspector pre'));
  if (!started) {
    // A visible delete notice means the title is holding the staged run
    // for explicit acknowledgement: never re-tap the initiating fresh
    // control, acknowledge through the real notice control below.
    const noticeHolding = await page.evaluate(() => {
      const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
      if (!btn || btn.disabled || btn.hidden) return false;
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (!noticeHolding) {
      await page.click('div[data-native-title-menu] >> button[data-control="fresh-0"]');
    }
  }
  // Fresh-replacement acknowledgement: title must stay on the notice
  // until a NEW input arrives. Only when no session runs yet, probe the
  // real visible control boundedly (empty-origin Fresh never shows it
  // and keeps its fast path); when it holds with no session yet, click
  // it once as the new acknowledgement.
  const sessionLive = await page.evaluate(() => !!document.querySelector('#inspector pre'));
  let notice = null;
  if (!sessionLive) {
    notice = await poll(page, async () => {
      const state = await page.evaluate(() => {
        const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
        const live = !!document.querySelector('#inspector pre');
        if (!btn || btn.disabled || btn.hidden) return { visible: false, sessionLive: live };
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return { visible: false, sessionLive: live };
        return { visible: true, sessionLive: live };
      });
      if (state.visible) return { ok: true, value: state };
      return { ok: false, detail: 'no fresh-delete notice' };
    }, { timeoutMs: 5000, intervalMs: 100, describe: 'fresh-delete notice probe' }).catch(() => null);
  }
  if (notice) {
    assert.equal(notice.sessionLive, false, 'title holds the staged run until the notice is acknowledged');
    ctx.record({ route: 'startNewGame-fresh-delete-notice' });
    await page.click('#title-layer >> button[data-control="fresh-delete-ok"]');
    ctx.record({ route: 'startNewGame-fresh-delete-ack' });
  }
  await poll(page, async () => {
    const present = await page.evaluate(() => !!document.querySelector('#inspector pre'));
    if (present) return { ok: true, value: true };
    const status = await page.evaluate(() => document.getElementById('status')?.textContent ?? null);
    return { ok: false, detail: `no session snapshot after start (status: ${status})` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: 'session start after native title fresh' });
  ctx.record({ route: 'startNewGame' });
}

/**
 * Drive dialogue/popup waits through real native input until the room is
 * idle. Dialogue advances via focused native Enter; acquisition popups
 * prefer their own native acquire-ok control (verifies original popup
 * UI wiring), else a single native Enter for the current popup owner.
 * Non-advancing waits (select/minigame/gameover/credits) and halt
 * boundaries throw with explicit diagnostics instead of being
 * auto-answered or faked. Dialogue text advances count every native
 * advance; dialogueIds returns the DISTINCT model dialogue set observed,
 * so reveal/page advances never inflate the count.
 */
export async function driveToIdle(ctx, { timeoutMs = 300000, intervalMs = 50, label = 'drive' } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const dialogueIdSet = new Set();
  const popupIdSet = new Set();
  let dialogueClicks = 0;
  let popupClicks = 0;
  let popupViaNextFallback = 0;
  let steps = 0;
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
    }
  };

  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps (mapsSeen: ${mapsSeen.join(',')})`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);

    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(
        `${label}: halt boundary at map ${snap.mapId} func ${snap.funcId} `
        + `opcode ${detail.opcode ?? '?'}: ${detail.message ?? 'blocked'}`,
      );
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      throw new Error(`${label}: BLOCKED at choice (no autoselect): ${options} [map ${snap.mapId}]`);
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff (no fake resolve) [map ${snap.mapId}]`);
    }

    if (snapshotIdle(snap)) {
      const dialogueIds = [...dialogueIdSet];
      const popupIds = [...popupIdSet];
      ctx.record({
        route: label, idle: true, steps,
        dialogueClicks, popupClicks, popupViaNextFallback,
        distinctDialogues: dialogueIds.length, distinctPopups: popupIds.length,
        mapsSeen,
      });
      return { dialogues: dialogueClicks, popups: popupClicks, dialogueIds, popupIds, steps, mapsSeen, snap };
    }

    if (snap.wait === 'dialogue' || snap.wait === 'popup') {
      if (snap.wait === 'dialogue') {
        // One Enter per identity, synchronized on its published effect
        // (advanceDialogueEnterOnce): a stale snapshot can never send a
        // second Enter after the advance already landed (which would
        // confirm at the idle cursor). Counts/ids only for a real press.
        const identity = dialogueIdentityOf(snap);
        let clicked = false;
        const live = await needSnapshot(page, `${label}:dialogue-barrier`);
        noteMap(live.mapId);
        if (dialogueIdentityOf(live) === identity) {
          const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
          noteMap(fresh.mapId);
          if (dialogueIdentityOf(fresh) === identity) {
            let pressed = false;
            const settledSnap = await advanceDialogueEnterOnce(page, label, identity, {
              onEnterPressed: () => { pressed = true; },
            });
            noteMap(settledSnap.mapId);
            if (pressed) {
              dialogueClicks += 1;
              if (fresh.dialogue) dialogueIdSet.add(`${fresh.mapId}:${fresh.funcId}:${fresh.dialogue.textId}`);
              clicked = true;
            }
          }
        }
        if (clicked) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      } else {
        if (!snap.popup) {
          // Descriptor closed, advance deferred to next frame: never send
          // input on a null pending descriptor; just observe.
          await page.waitForTimeout(intervalMs);
          continue;
        }
        // Same observer barrier for the popup fallback path. Identity
        // includes pc: a real next popup may repeat type/id at a new pc.
        const identityOf = (s) => `${s.mapId}:${s.funcId}:${s.pc}:${popupKey(s.popup)}`;
        const identity = identityOf(snap);
        const deadline = Date.now() + 2000;
        let clicked = false;
        let barrierSnap = snap;
        // Acquisition latch: a later acquire=false re-read on the same
        // popup must never fall through to Enter.
        let sawAcquire = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:popup-barrier`);
          noteMap(live.mapId);
          if (live.wait !== 'popup' || identityOf(live) !== identity) break;
          barrierSnap = live;
          // Prefer the popup's own confirmation button (UI wiring proof).
          const controls = await popupControls(page);
          if (controls.acquire) sawAcquire = true;
          if (controls.acquire || controls.nativeEnter) {
            const fresh = await needSnapshot(page, `${label}:popup-commit`);
            noteMap(fresh.mapId);
            if (fresh.wait !== 'popup' || identityOf(fresh) !== identity) break;
            barrierSnap = fresh;
            let via;
            if (sawAcquire) {
              // One DOM observation: finite owned point or no action at
              // all (no click/count/id); keep observing until transition
              // or the deadline fails closed on the identical popup.
              const observed = await observeAcquireOk(page);
              const usable = observed.point
                && Number.isFinite(observed.point.x) && Number.isFinite(observed.point.y)
                && observed.ownsHit;
              if (!usable) {
                if (Date.now() > deadline) {
                  assert.fail(
                    `${label}: acquisition OK lacking a usable owned target after 2s during SAME popup `
                    + `(map ${barrierSnap.mapId} func ${barrierSnap.funcId} identity ${identity} point=${JSON.stringify(observed.point)} ownsHit=${observed.ownsHit})`,
                  );
                }
                await page.waitForTimeout(25);
                continue;
              }
              await page.mouse.click(observed.point.x, observed.point.y);
              via = 'acquire';
            } else {
              via = await clickPopupControl(page, controls);
            }
            // The ack is physical, but inspector publication lags the
            // deferred next-frame advance (transient popup=null): wait
            // bounded for it to leave THIS identity before any new action.
            await poll(page, async () => {
              const after = await needSnapshot(page, `${label}:popup-settled`);
              noteMap(after.mapId);
              return identityOf(after) !== identity
                ? { ok: true, value: after }
                : { ok: false, detail: `still ${after.wait} popup=${popupKey(after.popup)} pc=${after.pc}` };
            }, { timeoutMs: 5000, intervalMs: 25, describe: `${label} popup acknowledgement published` });
            if (fresh.popup) popupIdSet.add(popupKey(fresh.popup));
            if (via === 'native-enter') popupViaNextFallback += 1; // primary native Enter ack
            popupClicks += 1;
            clicked = true;
            break;
          }
          if (Date.now() > deadline) {
            assert.fail(
              `${label}: no popup control (확인/next) visible after 2s during SAME popup `
              + `(map ${barrierSnap.mapId} func ${barrierSnap.funcId} identity ${identity} wait=${barrierSnap.wait})`,
            );
          }
          await page.waitForTimeout(25);
        }
        if (clicked) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      }
    }

    // Non-blocking waits (delay/image/fade/camera/switch/scene/animation/
    // cursor/title): the host frame loop advances on its own; only observe.
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Full legal opening: title -> new game -> maps 105->106->0 room idle. */
export async function playOpeningToMap0(ctx, opts = {}) {
  await bootToTitle(ctx);
  await startNewGame(ctx);
  return driveToIdle(ctx, { ...opts, label: 'opening' });
}

/**
 * Investigate a world point through a real canvas click, then drain the
 * resulting dialogue/popups to idle. Records before/after map, inventory
 * types, and useData tuple (item-transfer audit trail).
 */
export async function investigateWorld(ctx, record, label) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before investigation (wait=${before.wait})`);
  assert.equal(before.mapId, record.mapId, `${label}: expected map ${record.mapId}, on ${before.mapId}`);
  await clickWorld(ctx, record.world, label);
  const result = await driveToIdle(ctx, { label });
  const after = result.snap;
  ctx.record({
    investigate: label,
    eventId: record.eventId,
    beforeMap: before.mapId,
    afterMap: after.mapId,
    beforeInventory: inventoryTypes(before),
    afterInventory: inventoryTypes(after),
    beforeUse: [...(before.useData ?? [])],
    afterUse: [...(after.useData ?? [])],
  });
  return result;
}

/**
 * Arm an owned inventory item through the native bag (slot tap ->
 * 2x2 popup -> 사용 confirm; ItemPopupList select + setUseItem). The
 * click runs through the host paint/input gate and may queue behind an
 * in-flight paint, so the FULL tuple [type, slot, 0] is awaited with a
 * bounded 25ms predicate wait (never a blind sleep). Native normal 使用
 * clears the old tuple (initUseData) and selects protagonist actor 0
 * (setUseChar(0)), so a stale [pin, slot, 2] must never pass: only the
 * exact triple resolves.
 * expect is [type, slot] or the full [type, slot, 0] (actor must be 0).
 * `slotHint` (optional exact inventory index) disambiguates duplicate
 * display names (see `slotOfItemName`); omit it while names stay unique.
 */
export async function armItemUse(ctx, itemName, label, expect, slotHint) {
  assert.ok(Array.isArray(expect) && (expect.length === 2 || expect.length === 3), `${label}: expect [type, slot] or [type, slot, 0]`);
  const want = expect.length === 3 ? [...expect] : [expect[0], expect[1], 0];
  assert.equal(want[2], 0, `${label}: normal use must select protagonist actor 0`);
  await nativeBagOpen(ctx, label);
  const slot = await slotOfItemName(ctx.page, itemName, label, slotHint);
  await openPopupForSlot(ctx, slot, label);
  await confirmPopupIndex(ctx, 0, `${label}:use`);
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:armed`);
    const use = [...(live.useData ?? [])];
    if (use[0] === want[0] && use[1] === want[1] && use[2] === want[2]) return { ok: true, value: live };
    return { ok: false, detail: `useData [${use}] (want [${want}])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} arm tuple` });
  const closed = await ctx.page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
  assert.equal(closed, true, `${label}: use returns to the room`);
  ctx.record({ armItem: label, picked: itemName, slot, useData: [...(snap.useData ?? [])] });
  return { picked: itemName, snap };
}

/** Transfer-chooser rows on the CURRENT native page: [{name, row, index}]. */
async function nativeTransferRows(page) {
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
 * Absolute selected index of the open chooser from the actually focused
 * row control (owner focus tracks the selected row). Native Down first
 * moves WITHIN the page, so page-content equality must never end the
 * search: only a full selected-index cycle or the press bound does.
 */
async function nativeTransferSelected(page) {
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

/**
 * Page the native chooser until a row matches (legitimate native paging
 * via ArrowDown, never hidden legacy controls). Native Down wraps the
 * absolute selected index modulo the recipient count, so the search
 * traverses selected-index progress until the target page is reached:
 * it ends on a match, on a full selected-index cycle back to the
 * starting selection, or on the bounded press guard. Throws when no
 * match is offered. Returns the matched {name, row, index}.
 */
/**
 * Wait for the CURRENT successful paint receipt after a selection/page
 * transition: later-page DOM rows must match the current committed
 * epoch/revision/sequence, not just the initial chooser opening. DOM
 * rows printed for a newer revision while the canvas still shows the
 * older one never count as painted readiness.
 */
async function awaitTransferPaint(ctx, label) {
  await poll(ctx.page, async () => {
    const state = await ctx.page.evaluate(() => {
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
        rows: layer.querySelectorAll('button[data-menu-action="transfer-row"]').length,
        menuEpoch: num(layer.getAttribute('data-menu-epoch')),
        menuRev: num(layer.getAttribute('data-menu-rev')),
        paintEpoch: num(layer.getAttribute('data-paint-epoch')),
        paintRev: num(layer.getAttribute('data-paint-rev')),
        paintSeq: num(layer.getAttribute('data-paint-seq')),
      };
    });
    if (state && state.rows > 0
      && state.menuEpoch !== null && state.menuEpoch === state.paintEpoch
      && state.menuRev !== null && state.menuRev === state.paintRev
      && Number.isInteger(state.paintSeq) && state.paintSeq >= 1) {
      return { ok: true, value: state };
    }
    return { ok: false, detail: `transfer page not painted (rows=${state?.rows} menu=${state?.menuEpoch}/${state?.menuRev} paint=${state?.paintEpoch}/${state?.paintRev}/${state?.paintSeq})` };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} transfer page paint` });
}
async function findNativeTransferRow(ctx, predicate, label) {
  const startSel = await nativeTransferSelected(ctx.page);
  const maxMoves = 60;
  let moves = 0;
  for (;;) {
    // Every page read used as visible evidence waits for its own
    // current successful receipt first (genuine ArrowDown traversal:
    // one native move per loop, exact row/profile/name matching, and
    // the bounded full-cycle stop below are preserved).
    await awaitTransferPaint(ctx, `${label}:page-${moves}`);
    const rows = await nativeTransferRows(ctx.page);
    assert.ok(rows, `${label}: native chooser must stay open while paging`);
    const hit = rows.find(predicate);
    if (hit) return hit;
    if (moves >= maxMoves) {
      assert.fail(`${label}: no matching recipient within ${maxMoves} native downs`);
    }
    await ctx.page.keyboard.press('ArrowDown');
    moves += 1;
    const live = await nativeTransferRows(ctx.page);
    assert.ok(live, `${label}: native chooser must stay open while paging`);
    const sel = await nativeTransferSelected(ctx.page);
    if (startSel !== null && sel !== null && moves > 0 && sel === startSel) {
      assert.fail(`${label}: full recipient cycle without a match (start index ${startSel})`);
    }
  }
}

/** Native menu closed (room owner restored). */
async function nativeMenuHidden(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
}

/** Native bag grid showing (chooser left, slots present). */
async function nativeGridShowing(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="slot"]').length === 15
      && layer.querySelectorAll('button[data-menu-action="transfer-row"]').length === 0;
  });
}

/**
 * Open the explicit 전달 recipient chooser through the native bag
 * (slot tap -> 2x2 popup -> 전달 confirm; no VM effects yet). Readiness
 * is the actually PAINTED native owner: transfer-row controls present
 * on the layer, no paint-failure notice, AND the host's committed paint
 * identity matching the current menu owner identity (the host stamps
 * the painted epoch/revision only after a real composed canvas commit,
 * so DOM rows pending a paint can never pass). Standalone character
 * panel selection is NOT a transfer and must never substitute here.
 * `slotHint` (optional exact inventory index) disambiguates duplicate
 * display names (see `slotOfItemName`); omit it while names stay unique.
 */
export async function openTransfer(ctx, itemName, label, slotHint) {
  await nativeBagOpen(ctx, label);
  const slot = await slotOfItemName(ctx.page, itemName, label, slotHint);
  await openPopupForSlot(ctx, slot, label);
  await confirmPopupIndex(ctx, 3, `${label}:transfer-select`);
  if ((await nativeTransferVisible(ctx.page)) === 0) {
    await confirmPopupIndex(ctx, 3, `${label}:transfer-confirm`);
  }
  const ready = await poll(ctx.page, async () => {
    const state = await ctx.page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      const rows = layer && !layer.hidden
        ? layer.querySelectorAll('button[data-menu-action="transfer-row"]').length : 0;
      // Strict: null/empty/missing identity is rejected BEFORE Number
      // conversion (Number(null) === 0 would fake a match on absent
      // fields). A valid committed sequence is required.
      const num = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v);
        if (s.trim() === '') return null;
        const n = Number(s);
        return Number.isInteger(n) ? n : null;
      };
      return {
        rows,
        status: document.getElementById('status')?.textContent ?? '',
        menuEpoch: num(layer?.getAttribute('data-menu-epoch')),
        menuRev: num(layer?.getAttribute('data-menu-rev')),
        paintEpoch: num(layer?.getAttribute('data-paint-epoch')),
        paintRev: num(layer?.getAttribute('data-paint-rev')),
        paintSeq: num(layer?.getAttribute('data-paint-seq')),
      };
    });
    if (state.rows > 0 && !/수첩 화면 자료가 부족합니다/.test(state.status)
      && state.menuEpoch !== null && state.menuEpoch === state.paintEpoch
      && state.menuRev !== null && state.menuRev === state.paintRev
      && Number.isInteger(state.paintSeq) && state.paintSeq >= 1) {
      return { ok: true, value: state };
    }
    return { ok: false, detail: `native chooser not painted (rows=${state.rows} menu=${state.menuEpoch}/${state.menuRev} paint=${state.paintEpoch}/${state.paintRev}/${state.paintSeq})` };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} transfer chooser` });
  ctx.record({ openTransfer: label, picked: itemName, slot, rows: ready.rows });
  return { picked: itemName, slot };
}

/**
 * Confirm a recipient inside the native chooser (CharSelMenu path:
 * row -> mapped profile). expect is the REQUIRED full
 * [type, slot, profile] tuple, awaited with a bounded 25ms predicate
 * wait AFTER the chooser closes: a click return plus chooser-hidden
 * alone never proves the final VM observation because the action
 * callback can queue behind painting while the chooser closes before
 * the inspector lastSnap refreshes. There is no null-expect path;
 * every callsite supplies the exact tuple with the inventory slot freshly
 * resolved after compaction. Returns the picked row label and snapshot.
 */
export async function confirmTransferRecipient(ctx, charName, label, expect) {
  assert.ok(Array.isArray(expect) && expect.length === 3, `${label}: explicit full [type, slot, profile] expect required`);
  // Recipient identity comes from the native chooser control itself: the
  // transparent row button's accessible name is the visible original name
  // and data-row is the native RDI5 row (never the profile id). Later
  // pages are reached through legitimate native Down paging.
  const hit = await findNativeTransferRow(ctx,
    (r) => (r.name ?? '').startsWith(charName), label);
  assert.ok(hit, `${label}: native chooser offers ${charName}`);
  const row = Number(hit.row);
  const picked = await clickNativeTransferRow(ctx, row, charName, label);
  await poll(ctx.page, async () => {
    if (await nativeMenuHidden(ctx.page)) return { ok: true, value: true };
    return { ok: false, detail: 'chooser still open after confirm' };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} chooser closes` });
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:confirmed`);
    const use = [...(live.useData ?? [])];
    if (use[0] === expect[0] && use[1] === expect[1] && use[2] === expect[2]) return { ok: true, value: live };
    return { ok: false, detail: `useData [${use}] (want [${expect}])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} transfer tuple` });
  ctx.record({ confirmTransfer: label, picked, row, useData: [...(snap.useData ?? [])] });
  return { picked, row, snap };
}

/** Select-then-confirm tap on a native chooser row (selected-row confirms). */
async function clickNativeTransferRow(ctx, row, charName, label) {
  const target = `#native-menu-layer >> button[data-menu-action="transfer-row"][data-row="${row}"]`;
  await ctx.page.click(target);
  await ctx.page.waitForTimeout(300);
  if (!(await nativeMenuHidden(ctx.page)) && (await nativeTransferVisible(ctx.page)) > 0) {
    await ctx.page.click(target);
    await ctx.page.waitForTimeout(300);
  }
  return charName;
}

/**
 * Confirm an EXACT chooser row by its RDI5 data-row (known-recipient legs).
 * Same close-then-await-exact-tuple barrier contract as
 * confirmTransferRecipient; used when the row identity is known and must
 * not be re-searched by name (e.g. wrong-recipient row 2).
 */
export async function confirmTransferByRow(ctx, row, label, expect) {
  assert.ok(Number.isInteger(row) && row >= 0, `${label}: exact RDI5 row required`);
  assert.ok(Array.isArray(expect) && expect.length === 3, `${label}: explicit full [type, slot, profile] expect required`);
  const hit = await findNativeTransferRow(ctx, (r) => Number(r.row) === row, label);
  assert.ok(hit, `${label}: chooser must offer data-row='${row}'`);
  await clickNativeTransferRow(ctx, row, `row ${row}`, label);
  await poll(ctx.page, async () => {
    if (await nativeMenuHidden(ctx.page)) return { ok: true, value: true };
    return { ok: false, detail: 'chooser still open after confirm' };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} chooser closes` });
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:confirmed`);
    const use = [...(live.useData ?? [])];
    if (use[0] === expect[0] && use[1] === expect[1] && use[2] === expect[2]) return { ok: true, value: live };
    return { ok: false, detail: `useData [${use}] (want [${expect}])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} transfer tuple` });
  ctx.record({ confirmTransfer: label, row, useData: [...(snap.useData ?? [])] });
  return { row, snap };
}

/**
 * Cancel the native chooser via its positioned 취소 control (native
 * cancel path: back to the same bag slot, no selection finalized).
 * Return is observed on the native grid itself, then the bag closes
 * through its nested cancel chain so room input resumes.
 */
export async function cancelTransferMenu(ctx, label) {
  await ctx.page.click('#native-menu-layer >> button[data-menu-action="cancel"]');
  await ctx.page.waitForTimeout(300);
  await poll(ctx.page, async () => {
    if (await nativeGridShowing(ctx.page)) return { ok: true, value: true };
    return { ok: false, detail: 'native grid not showing after cancel' };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} chooser returns to grid on cancel` });
  await closeNativeBag(ctx, label);
  const snap = await needSnapshot(ctx.page, `${label}:cancelled`);
  ctx.record({ cancelTransfer: label, useData: [...(snap.useData ?? [])] });
  return snap;
}

/**
 * Drain the menu-owned acquisition queue (one OK per output): the
 * combine/disassembly success frames show the original type0 popup
 * over the bag and Escape never bypasses them. Each output is
 * acknowledged once through its genuine OK control. Returns outputs
 * acked.
 */
async function ackMenuAcquisitions(ctx, label) {
  const { page } = ctx;
  let current = await poll(page, async () => {
    const state = await observeAcquireOk(page);
    return state.menuOpen && Number.isInteger(state.pending) && state.pending > 0 && state.point
      ? { ok: true, value: state }
      : { ok: false, detail: JSON.stringify(state) };
  }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} acquisition OK appears above the open bag` });
  const count = current.pending;
  assert.ok(count <= 10, `${label}: unexpected acquisition queue depth ${count}`);
  while (current.pending > 0) {
    assert.ok(current.point && current.ownsHit,
      `${label}: acquisition OK center hits ${current.hitLayer ?? 'no layer'}/${current.hitAction ?? 'no action'}`);
    const before = current;
    await page.mouse.click(before.point.x, before.point.y);
    current = await poll(page, async () => {
      const state = await observeAcquireOk(page);
      assert.ok(state.menuOpen, `${label}: the bag stays open during acknowledgment`);
      if (state.pending === before.pending) {
        return { ok: false, detail: `still holding ${state.pending} outputs` };
      }
      assert.equal(state.pending, before.pending - 1, `${label}: one real OK click consumes one output`);
      return state.pending === 0 || state.point
        ? { ok: true, value: state }
        : { ok: false, detail: 'next acquisition OK has not mounted' };
    }, { timeoutMs: 10000, intervalMs: 25, describe: `${label} acquisition acknowledged` });
    ctx.record({
      menuAcquireAck: label, via: 'mouse', point: before.point,
      hit: before.hitAction, layer: before.hitLayer, before: before.pending, after: current.pending,
    });
  }
  return count;
}

/**
 * Combine two owned items through the native bag (first slot -> 조합
 * arm -> second slot confirm). Names resolve afresh at click time
 * (native slots compact on success); the resulting inventory is awaited
 * (host gate may queue the action). The success acquisition frame is
 * acknowledged once, then the bag closes afterwards.
 * `slots` (optional [slotA, slotB]) disambiguates duplicate display
 * names (see `slotOfItemName`); omit it while names stay unique.
 */
export async function combinePair(ctx, nameA, nameB, label, expect, slots) {
  await nativeBagOpen(ctx, label);
  const hintA = slots !== undefined && slots !== null
    ? (Array.isArray(slots) ? slots[0] : slots.slotA)
    : undefined;
  const hintB = slots !== undefined && slots !== null
    ? (Array.isArray(slots) ? slots[1] : slots.slotB)
    : undefined;
  const slotA = await slotOfItemName(ctx.page, nameA, `${label}:first`, hintA);
  await openPopupForSlot(ctx, slotA, `${label}:first`);
  await confirmPopupIndex(ctx, 1, `${label}:arm-select`);
  await confirmPopupIndex(ctx, 1, `${label}:arm-confirm`);
  // Arming raises the native instruction notice, which owns input
  // until acknowledged once (model blocks slot input beneath it).
  const armNotice = await ctx.page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="notice-ok"]').length > 0;
  });
  if (armNotice) {
    await ctx.page.click('#native-menu-layer >> button[data-menu-action="notice-ok"]');
    await ctx.page.waitForTimeout(300);
  }
  const slotB = await slotOfItemName(ctx.page, nameB, `${label}:second`, hintB);
  // Select-then-confirm observes actual owner state instead of assuming
  // identical click counts: an already-selected second slot confirms on
  // the first click (native select-then-confirm), and the resulting
  // acquisition itself owns input under the any-game-frame touch rule —
  // a blind second slot click would legitimately acknowledge it before
  // the controlled acquire-ok below, breaking the exactly-one-ack proof.
  const slotBSelected = await ctx.page.evaluate((slot) => {
    const layer = document.getElementById('native-menu-layer');
    const btn = layer && !layer.hidden
      ? layer.querySelector(`button[data-menu-action="slot"][data-slot="${slot}"]`)
      : null;
    return btn !== null && btn.getAttribute('aria-pressed') === 'true';
  }, slotB);
  await ctx.page.click(`#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slotB}"]`);
  await ctx.page.waitForTimeout(300);
  if (!slotBSelected) {
    // Needed selection first: this second click is the confirm.
    await ctx.page.click(`#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slotB}"]`);
    await ctx.page.waitForTimeout(300);
  }
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:combined`);
    const types = inventoryTypes(live);
    if (JSON.stringify(types) === JSON.stringify(expect)) return { ok: true, value: live };
    return { ok: false, detail: `inventory [${types}] (want [${expect}])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} combine result` });
  const acked = await ackMenuAcquisitions(ctx, `${label}:acquire`);
  assert.equal(acked, 1, `${label}: exactly one acquisition ack for the combine output`);
  await closeNativeBag(ctx, label);
  ctx.record({ combine: label, first: nameA, second: nameB, inventory: inventoryTypes(snap) });
  return snap;
}

/**
 * Disassemble an owned item through the native bag (slot -> 분해
 * confirm; native RDI3 row). The resulting inventory is awaited; slots
 * compact natively. The bag closes afterwards.
 * `slotHint` (optional exact inventory index) disambiguates duplicate
 * display names (see `slotOfItemName`); omit it while names stay unique.
 */
export async function disassembleByName(ctx, itemName, label, expect, slotHint) {
  await nativeBagOpen(ctx, label);
  const slot = await slotOfItemName(ctx.page, itemName, label, slotHint);
  await openPopupForSlot(ctx, slot, label);
  await confirmPopupIndex(ctx, 2, `${label}:disasm-select`);
  await confirmPopupIndex(ctx, 2, `${label}:disasm-confirm`);
  const snap = await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:disassembled`);
    const types = inventoryTypes(live);
    if (JSON.stringify(types) === JSON.stringify(expect)) return { ok: true, value: live };
    return { ok: false, detail: `inventory [${types}] (want [${expect}])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} disassemble result` });
  // One OK per RDI3 output in original order; Escape never bypasses.
  const acked = await ackMenuAcquisitions(ctx, `${label}:acquire`);
  assert.ok(acked >= 1, `${label}: disassembly outputs acked one by one (got ${acked})`);
  await closeNativeBag(ctx, label);
  ctx.record({ disassemble: label, item: itemName, inventory: inventoryTypes(snap) });
  return snap;
}

/**
 * Settle like driveToIdle but STOPS at an expected minigame handoff
 * instead of throwing. All other blocking waits (select/gameover/credits/
 * blocked/error) still throw. Returns { stopped: 'idle'|'minigame', ... }.
 */
export async function driveToIdleAllowMinigame(ctx, { timeoutMs = 300000, intervalMs = 50, label = 'drive' } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const dialogueIdSet = new Set();
  const popupIdSet = new Set();
  let dialogueClicks = 0;
  let popupClicks = 0;
  let popupViaNextFallback = 0;
  let steps = 0;
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
    }
  };

  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps (mapsSeen: ${mapsSeen.join(',')})`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);

    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(
        `${label}: halt boundary at map ${snap.mapId} func ${snap.funcId} `
        + `opcode ${detail.opcode ?? '?'}: ${detail.message ?? 'blocked'}`,
      );
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      throw new Error(`${label}: BLOCKED at choice (no autoselect): ${options} [map ${snap.mapId}]`);
    }
    if (snap.wait === 'minigame') {
      ctx.record({
        route: label, stopped: 'minigame', steps,
        dialogueClicks, popupClicks, mapsSeen,
        pendingRequest: snap.pendingRequest ?? null,
      });
      return {
        stopped: 'minigame', dialogues: dialogueClicks, popups: popupClicks,
        dialogueIds: [...dialogueIdSet], popupIds: [...popupIdSet],
        steps, mapsSeen, snap,
      };
    }
    if (snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff (no fake resolve) [map ${snap.mapId}]`);
    }

    if (snapshotIdle(snap)) {
      ctx.record({
        route: label, idle: true, steps,
        dialogueClicks, popupClicks, popupViaNextFallback,
        distinctDialogues: dialogueIdSet.size, distinctPopups: popupIdSet.size,
        mapsSeen,
      });
      return {
        stopped: 'idle', dialogues: dialogueClicks, popups: popupClicks,
        dialogueIds: [...dialogueIdSet], popupIds: [...popupIdSet],
        steps, mapsSeen, snap,
      };
    }

    if (snap.wait === 'dialogue' || snap.wait === 'popup') {
      if (snap.wait === 'dialogue') {
        const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
        const deadline = Date.now() + 2000;
        let clicked = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:dialogue-barrier`);
          noteMap(live.mapId);
          const liveIdentity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
          if (live.wait !== 'dialogue' || liveIdentity !== identity) break;
          if (true) { // native Enter owns dialogue advance (no #btn-next gate)
            const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
            noteMap(fresh.mapId);
            const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
            if (fresh.wait !== 'dialogue' || freshIdentity !== identity) break;
            await page.keyboard.press('Enter');
            dialogueClicks += 1;
            if (fresh.dialogue) dialogueIdSet.add(`${fresh.mapId}:${fresh.funcId}:${fresh.dialogue.textId}`);
            clicked = true;
            break;
          }
          if (Date.now() > deadline) {
            assert.fail(
              `${label}: 다음 button still not visible after 2s during SAME dialogue `
              + `(map ${live.mapId} func ${live.funcId} identity ${identity} wait=${live.wait})`,
            );
          }
          await page.waitForTimeout(25);
        }
        if (clicked) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      } else {
        const identity = `${snap.mapId}:${snap.funcId}:${popupKey(snap.popup)}`;
        const deadline = Date.now() + 2000;
        let clicked = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:popup-barrier`);
          noteMap(live.mapId);
          const liveIdentity = `${live.mapId}:${live.funcId}:${popupKey(live.popup)}`;
          if (live.wait !== 'popup' || liveIdentity !== identity) break;
          const controls = await popupControls(page);
          if (controls.acquire || controls.nativeEnter) {
            const fresh = await needSnapshot(page, `${label}:popup-commit`);
            noteMap(fresh.mapId);
            const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${popupKey(fresh.popup)}`;
            if (fresh.wait !== 'popup' || freshIdentity !== identity) break;
            if (fresh.popup) popupIdSet.add(popupKey(fresh.popup));
            const via = await clickPopupControl(page, controls);
            if (via === 'native-enter') popupViaNextFallback += 1; // primary native Enter ack
            popupClicks += 1;
            clicked = true;
            break;
          }
          if (Date.now() > deadline) {
            assert.fail(
              `${label}: no popup control (확인/next) visible after 2s during SAME popup `
              + `(map ${live.mapId} func ${live.funcId} identity ${identity} wait=${live.wait})`,
            );
          }
          await page.waitForTimeout(25);
        }
        if (clicked) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      }
    }

    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Focus the game canvas for keyboard input (layout only, no VM write). */
export async function focusGame(ctx, label) {
  await ctx.page.evaluate(() => {
    document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
    document.getElementById('game')?.focus?.() ?? document.body.focus();
  });
  await ctx.page.waitForTimeout(150);
  ctx.record({ focusGame: label });
}

/**
 * Visibility of a validated world point from a fresh snapshot (observation
 * only): native = world - camera + viewport origin must lie inside the map
 * viewport (240 wide, y 52..348). Mirrors helpers.worldToBrowser bounds
 * without performing a click.
 */
function worldVisibleInSnap(snap, world) {
  const camera = snap.camera ?? { x: 0, y: 0 };
  const origin = snap.viewport?.origin ?? { x: 0, y: 0 };
  const native = { x: world.x - camera.x + origin.x, y: world.y - camera.y + origin.y };
  const visible = native.x >= 0 && native.x <= 240 && native.y >= 52 && native.y <= 348;
  return { visible, native };
}

/**
 * Navigate with real arrow keys until the ORIGINAL validated world point
 * becomes canvas-visible, then return for an exact clickWorld on that
 * point. Never presses 5 near an unverified cursor position (narrow
 * target rects can be missed by tolerance stops). Rejects any map change
 * or busy wait during navigation.
 */
export async function navigateUntilVisible(ctx, world, label, { maxSteps = 200 } = {}) {
  await focusGame(ctx, `${label}:focus`);
  const startMap = (await needSnapshot(ctx.page, `${label}:nav-start`)).mapId;
  let visibleCamera = null;
  let visibleStable = 0;
  for (let i = 0; i < maxSteps; i++) {
    const snap = await needSnapshot(ctx.page, `${label}:nav-${i}`);
    assert.ok(snapshotIdle(snap), `${label}: room busy during navigation (wait=${snap.wait})`);
    assert.equal(snap.mapId, startMap, `${label}: map changed during navigation`);
    const { visible, native } = worldVisibleInSnap(snap, world);
    const cameraKey = snap.camera ? `${snap.camera.x},${snap.camera.y}` : 'none';
    if (visible) {
      // Camera follow can still be settling when the point first enters the
      // view. A click sent now is re-mapped by the live camera while it
      // scrolls, so the same world target drifts by the remaining delta.
      // Wait for three identical camera samples (and keep the point visible)
      // before handing the exact click to the caller; never press more keys.
      if (cameraKey === visibleCamera) visibleStable += 1;
      else {
        visibleCamera = cameraKey;
        visibleStable = 0;
      }
      if (visibleStable >= 2) {
        ctx.record({ navigate: label, steps: i, native, camera: { ...snap.camera } });
        return { steps: i, native };
      }
      await ctx.page.waitForTimeout(150);
      continue;
    }
    visibleCamera = null;
    visibleStable = 0;
    // Move toward the target in world space so camera follow reveals it.
    const dx = world.x - snap.cursor.x;
    const dy = world.y - snap.cursor.y;
    const far = Math.max(Math.abs(dx), Math.abs(dy)) > 30;
    let key;
    if (Math.abs(dx) >= Math.abs(dy)) key = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
    else key = dy > 0 ? 'ArrowDown' : 'ArrowUp';
    if (far) await ctx.page.keyboard.down('Shift');
    await ctx.page.keyboard.press(key);
    if (far) await ctx.page.keyboard.up('Shift');
    await ctx.page.waitForTimeout(200);
  }
  throw new Error(`${label}: world (${world.x},${world.y}) never became visible within ${maxSteps} keys`);
}

/**
 * Legal world investigation with offscreen fallback: try a real canvas
 * click on the EXACT validated point first; when it maps outside the
 * visible viewport, navigate with real arrow keys until that same point
 * is visible (fresh snapshot + recomputed camera/viewport geometry), then
 * real-click the exact point. Never clicks outside canvas, never sets
 * camera/cursor directly, never confirms an unverified nearby cursor.
 */
export async function investigateWorldLegal(ctx, record, label) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before investigation (wait=${before.wait})`);
  assert.equal(before.mapId, record.mapId, `${label}: expected map ${record.mapId}, on ${before.mapId}`);
  let via = 'click';
  try {
    await clickWorld(ctx, record.world, label);
  } catch (error) {
    const msg = String(error?.message ?? error);
    if (!/outside.*viewport|outside the map viewport/i.test(msg)) throw error;
    via = 'keyboard-reveal-click';
    ctx.record({ investigateFallback: label, reason: msg.slice(0, 220), world: { ...record.world } });
    await navigateUntilVisible(ctx, record.world, label);
    await clickWorld(ctx, record.world, `${label}:revealed`);
    ctx.record({ revealedClick: label, world: { ...record.world } });
  }
  const allowMini = record.allowMinigame === true;
  const stopGameover = record.stopAtGameover === true;
  assert.ok(!(allowMini && stopGameover), `${label}: allowMinigame and stopAtGameover are exclusive`);
  const result = allowMini
    ? await driveToIdleAllowMinigame(ctx, { label })
    : stopGameover
      ? await driveToGameoverBoundary(ctx, {
        label,
        expectId: record.gameoverId ?? 1,
        // Optional caller noter (e.g. the exact-title ending-1 noter);
        // absent keeps the historical default ending-1 noter.
        ...(typeof record.noteSighting === 'function' ? { noteSighting: record.noteSighting } : {}),
      })
      : await driveToIdle(ctx, { label });
  const after = result.snap;
  ctx.record({
    investigate: label,
    via,
    eventId: record.eventId,
    beforeMap: before.mapId,
    afterMap: after.mapId,
    beforeInventory: inventoryTypes(before),
    afterInventory: inventoryTypes(after),
    beforeUse: [...(before.useData ?? [])],
    afterUse: [...(after.useData ?? [])],
    stopped: result.stopped ?? 'idle',
  });
  return { ...result, via };
}

/**
 * Legal world investigation that STOPS at an expected blocking choice
 * instead of draining to idle. Clicks the EXACT validated world point
 * (with the same offscreen keyboard-reveal fallback as
 * investigateWorldLegal), then drains dialogue/popups through real buttons
 * until `wait === 'select'`. Room idle, minigame, gameover, or credits
 * instead of the choice throw loudly — the caller asserts the exact
 * options and answers through the real choice UI. Returns the select
 * snapshot plus drain diagnostics.
 */
export async function investigateWorldToSelect(ctx, record, label, { timeoutMs = 300000, intervalMs = 50 } = {}) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before investigation (wait=${before.wait})`);
  assert.equal(before.mapId, record.mapId, `${label}: expected map ${record.mapId}, on ${before.mapId}`);
  let via = 'click';
  try {
    await clickWorld(ctx, record.world, label);
  } catch (error) {
    const msg = String(error?.message ?? error);
    if (!/outside.*viewport|outside the map viewport/i.test(msg)) throw error;
    via = 'keyboard-reveal-click';
    ctx.record({ investigateFallback: label, reason: msg.slice(0, 220), world: { ...record.world } });
    await navigateUntilVisible(ctx, record.world, label);
    await clickWorld(ctx, record.world, `${label}:revealed`);
    ctx.record({ revealedClick: label, world: { ...record.world } });
  }
  const mapsSeen = [];
  const dialogueIdSet = new Set();
  const popupIdSet = new Set();
  let dialogueClicks = 0;
  let popupClicks = 0;
  let steps = 0;
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
    }
  };
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps without reaching the choice`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary at map ${snap.mapId}: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      ctx.record({
        investigate: label, via, eventId: record.eventId, stopped: 'select',
        options, steps, dialogueClicks, popupClicks, mapsSeen,
      });
      return {
        stopped: 'select', snap, via, mapsSeen,
        dialogueIds: [...dialogueIdSet], popupIds: [...popupIdSet],
        dialogueClicks, popupClicks, steps,
      };
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff instead of the expected choice [map ${snap.mapId}]`);
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the expected choice`);
    }
    if (snap.wait === 'dialogue') {
      const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
      const deadline = Date.now() + 2000;
      let clicked = false;
      for (;;) {
        const live = await needSnapshot(page, `${label}:dialogue-barrier`);
        noteMap(live.mapId);
        const liveIdentity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
        if (live.wait === 'select') break;
        if (live.wait !== 'dialogue' || liveIdentity !== identity) break;
        if (true) { // native Enter owns dialogue advance (no #btn-next gate)
          const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
          noteMap(fresh.mapId);
          const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
          if (fresh.wait === 'select') break;
          if (fresh.wait !== 'dialogue' || freshIdentity !== identity) break;
          // One Enter, synchronized on its real reveal/advance effect:
          // a second Enter is never queued from this stale read, so an
          // advance landing on the expected choice cannot be crossed.
          await advanceDialogueEnterOnce(page, label, identity);
          dialogueClicks += 1;
          if (fresh.dialogue) dialogueIdSet.add(`${fresh.mapId}:${fresh.funcId}:${fresh.dialogue.textId}`);
          clicked = true;
          break;
        }
        if (Date.now() > deadline) {
          assert.fail(`${label}: 다음 button still not visible after 2s (map ${live.mapId} identity ${identity})`);
        }
        await page.waitForTimeout(25);
      }
      if (clicked) steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    if (snap.wait === 'popup') {
      const identity = `${snap.mapId}:${snap.funcId}:${popupKey(snap.popup)}`;
      const deadline = Date.now() + 2000;
      let clicked = false;
      for (;;) {
        const live = await needSnapshot(page, `${label}:popup-barrier`);
        noteMap(live.mapId);
        if (live.wait === 'select') break;
        if (live.wait !== 'popup' || `${live.mapId}:${live.funcId}:${popupKey(live.popup)}` !== identity) break;
        const controls = await popupControls(page);
        if (controls.acquire || controls.nativeEnter) {
          const fresh = await needSnapshot(page, `${label}:popup-commit`);
          noteMap(fresh.mapId);
          if (fresh.wait === 'select') break;
          if (fresh.wait !== 'popup' || `${fresh.mapId}:${fresh.funcId}:${popupKey(fresh.popup)}` !== identity) break;
          if (fresh.popup) popupIdSet.add(popupKey(fresh.popup));
          const via = await clickPopupControl(page, controls);
          ctx.record({ popupAck: label, via, popup: popupKey(fresh.popup) });
          popupClicks += 1;
          clicked = true;
          break;
        }
        if (Date.now() > deadline) {
          assert.fail(`${label}: no popup control visible after 2s (map ${live.mapId} identity ${identity})`);
        }
        await page.waitForTimeout(25);
      }
      if (clicked) steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/**
 * Answer an already-waiting blocking choice through the REAL native choice
 * owner. `expectLabels` is the exact option text array in order (derived
 * from the current snapshot, never guessed); `pickText` is the exact label
 * to answer. Asserts the snapshot options match the VISIBLE native row
 * controls exactly (count, order, per-row aria-labels, owner identity),
 * operates the actual select-then-confirm semantics (a tap on a different
 * row selects only; a tap on the selected row confirms — never assumed as
 * one click), then waits for the actual current 8..0 completion until the
 * wait leaves `select` exactly once. If the observed labels differ, this
 * throws and reports the discrepancy instead of picking an arbitrary
 * option. The retired legacy `#panel-choice` is never touched and must
 * stay hidden throughout.
 */
export async function chooseExactOption(ctx, label, { expectLabels, pickText } = {}) {
  const { page } = ctx;
  assert.ok(Array.isArray(expectLabels) && expectLabels.length > 0, `${label}: exact expectLabels required`);
  assert.ok(typeof pickText === 'string' && pickText.length > 0, `${label}: exact pickText required`);
  assert.ok(expectLabels.includes(pickText), `${label}: pickText must be one of expectLabels`);
  const snap = await needSnapshot(page, `${label}:before-choice`);
  assert.equal(snap.wait, 'select', `${label}: room must wait on a choice (wait=${snap.wait})`);
  // Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS
  // in src/game/vm.js): the shipped expectLabels map to their declared
  // served strings; every other label must match verbatim.
  const servedExpect = servedChoiceLabels(snap.mapId, expectLabels);
  const servedPick = servedChoiceLabel(snap.mapId, pickText);
  const snapLabels = (snap.select?.options ?? []).map((o) => o.labelText);
  assert.deepEqual(snapLabels, servedExpect, `${label}: snapshot choice labels`);
  const choiceId = snap.select?.id;
  assert.ok(typeof choiceId === 'string' && choiceId.length > 0, `${label}: pending select id`);
  const readNativeChoice = () => page.evaluate(() => {
    const layer = document.getElementById('native-choice-layer');
    if (!layer || layer.hidden) return null;
    return {
      choiceId: layer.getAttribute('data-choice-id') ?? null,
      rows: [...layer.querySelectorAll('button[data-choice-action="row"]')].map((b) => ({
        index: b.getAttribute('data-index'),
        pressed: b.getAttribute('aria-pressed'),
        aria: b.getAttribute('aria-label') ?? '',
        disabled: !!b.disabled,
      })),
    };
  });
  const state = await poll(page, async () => {
    const live = await readNativeChoice();
    if (!live) return { ok: false, detail: 'native choice layer not visible' };
    return { ok: true, value: live };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native choice visible` });
  assert.equal(state.choiceId, choiceId, `${label}: native layer owns the pending select id`);
  assert.equal(state.rows.length, servedExpect.length, `${label}: native row count matches options`);
  state.rows.forEach((row, i) => {
    assert.equal(row.index, String(i), `${label}: native row order ${i}`);
    assert.ok(row.aria.includes(servedExpect[i]), `${label}: native row ${i} aria names the exact label`);
    assert.equal(row.disabled, false, `${label}: native row ${i} enabled in phase 9`);
  });
  const legacyHidden = await page.evaluate(() => document.getElementById('panel-choice')?.hidden !== false);
  assert.equal(legacyHidden, true, `${label}: retired legacy choice panel stays hidden`);
  const pickIndex = servedExpect.indexOf(servedPick);
  const selectedIndex = async () => {
    const live = await readNativeChoice();
    if (!live) return null;
    const hit = live.rows.find((r) => r.pressed === 'true');
    return hit ? Number(hit.index) : null;
  };
  // Explicit select step: a tap on a different row selects only (no quest
  // commit, same pending id). Skipped when the row is already selected —
  // never assumed as a combined select+confirm click.
  if ((await selectedIndex()) !== pickIndex) {
    await page.click(`#native-choice-layer >> button[data-choice-action="row"][data-index="${pickIndex}"]`);
    await poll(page, async () => {
      if ((await selectedIndex()) === pickIndex) return { ok: true, value: true };
      return { ok: false, detail: 'selection did not move to the picked row' };
    }, { timeoutMs: 10000, intervalMs: 50, describe: `${label} native row selected` });
    const selectedOnly = await needSnapshot(page, `${label}:selected-not-confirmed`);
    assert.equal(selectedOnly.wait, 'select', `${label}: select-only tap keeps the wait`);
    assert.equal(selectedOnly.select?.id, choiceId, `${label}: same pending id after select`);
    assert.equal(selectedOnly.select?.confirmed ?? false, false, `${label}: no quest commit on select`);
  }
  // Re-bind the target immediately before confirming: the native layer
  // must still own THIS pending select and the picked row must still be
  // the enabled selected row. A select already crossed by stray input
  // (changed owner, released row) fails here instead of clicking a
  // detached or wrong-branch target.
  const preConfirm = await readNativeChoice();
  assert.ok(preConfirm, `${label}: native choice layer still open before confirm`);
  assert.equal(preConfirm.choiceId, choiceId, `${label}: native layer still owns the pending select before confirm`);
  const preRow = preConfirm.rows[pickIndex];
  assert.ok(
    preRow && preRow.index === String(pickIndex) && preRow.disabled === false && preRow.aria.includes(servedPick),
    `${label}: picked row ${pickIndex} is the enabled ${servedPick} row before confirm`,
  );
  assert.equal(await selectedIndex(), pickIndex, `${label}: picked row still selected before confirm`);
  // Explicit confirm step on the selected row, then the actual current
  // 8..0 completion barrier: the wait leaves `select` exactly once.
  const tChoice = Date.now();
  await page.click(`#native-choice-layer >> button[data-choice-action="row"][data-index="${pickIndex}"]`);
  ctx.record({ choiceClick: label, picked: servedPick, t: tChoice, options: [...servedExpect], via: 'native-choice-layer' });
  await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:answered`);
    if (live.wait !== 'select') return { ok: true, value: live };
    return { ok: false, detail: 'choice still pending' };
  }, { timeoutMs: 60000, intervalMs: 50, describe: `${label} choice answered` });
  return { tChoice };
}
/** Legacy alias for the native blocking-choice driver above. */
export async function answerBlockingChoice(ctx, label, opts) {
  return chooseExactOption(ctx, label, opts);
}

/**
 * Native edge-2 (DOWN) crossing via real input.
 * All 12 route edges are proved native edge 2 = DOWN (Cursor_CheckMapEdge):
 * 15px inclusive band y >= mapH-15 with the signed-positive gate at
 * edgeMap index 1 (values 1..127; -1/0/128..255 disabled). Move legally
 * DOWN with real ArrowDown keys into that band — movement alone must not
 * change the map — then press one real Numpad5 confirm, which dispatches
 * the eligible edge. Never tries other sides, never warps map or injects
 * save/flags. Asserts the actual destination.
 *
 * An edge script may stage mid-script modal waits on the START map before
 * the room changes (ending-16 map 24 edge 2 runs chunk 15: dialogue text
 * 48, then the item-41 acquire popup, then blind/yield/fade into map 22).
 * The single Numpad5 above only DISPATCHES the edge; while still on the
 * start map, genuine dialogue/popup waits are acknowledged below with the
 * same real input driveToIdle uses (Enter / popup control), each guarded
 * by a fresh identity re-read so a raced transition never fires a stray
 * confirm into the idle room (which would re-dispatch the edge). Pure
 * map-change scripts cross before any ack is ever sent, so the
 * already-passing edges behave exactly as before. Other waits
 * (mapEffect/yield/fade/delay/title/animation) drain on the host frame
 * loop; select/minigame/gameover/credits still time out below (no
 * autoselect, no fake resolve).
 * An optional preparation action runs after edge contact and before OK.
 */
export async function driveEdgeToMap(ctx, expectedMap, label, startMap, { prepareConfirm } = {}) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before edge (wait=${before.wait})`);
  if (startMap !== undefined) assert.equal(before.mapId, startMap, `${label}: expected map ${startMap}, on ${before.mapId}`);
  const edgeMap = [...(before.edgeMap ?? [])];
  const gate = edgeMap[1];
  assert.ok(Number.isInteger(gate) && gate > 0 && gate <= 127,
    `${label}: edge2 gate must be signed-positive on map ${before.mapId} (edgeMap [${edgeMap}])`);
  const mapH = before.viewport?.dims?.h;
  assert.ok(Number.isFinite(mapH) && mapH > 15, `${label}: map height unreadable`);
  const band = mapH - 15;
  ctx.record({ edgeBefore: label, map: before.mapId, edgeMap, band, cursor: { ...before.cursor }, camera: { ...before.camera } });
  await focusGame(ctx, `${label}:focus`);
  // Legal DOWN movement into the 15px band; any map change here is the
  // known host auto-exit defect (movement must not dispatch), reported
  // explicitly instead of being accepted as a valid exit.
  let entered = false;
  for (let i = 0; i < 120; i++) {
    const live = await needSnapshot(page, `${label}:edge-down-${i}`);
    assert.ok(snapshotIdle(live), `${label}: room busy during edge move (wait=${live.wait})`);
    if (live.mapId !== before.mapId) {
      throw new Error(`${label}: PRODUCT auto-exit during DOWN movement (map ${before.mapId}->${live.mapId} without confirm); native requires confirm at the down band`);
    }
    if (live.cursor.y >= band) {
      entered = true;
      ctx.record({ edgeBand: label, steps: i, cursor: { ...live.cursor }, band });
      break;
    }
    const far = (band - live.cursor.y) > 30;
    if (far) await page.keyboard.down('Shift');
    await page.keyboard.press('ArrowDown');
    if (far) await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
  }
  assert.ok(entered, `${label}: cursor never entered down band y>=${band} on map ${before.mapId}`);
  await prepareConfirm?.();
  await focusGame(ctx, `${label}:confirm-focus`);
  await page.keyboard.press('Numpad5');
  ctx.record({ edgeConfirm: label, key: 'Numpad5', band });
  // Bounded post-confirm wait for the map change. Dialogue/popup waits
  // observed while still on the start map are mid-script edge waits (see
  // above) and get one guarded real ack each; anything else just waits
  // for the host frame loop. Timeout shape matches the old poll exactly.
  const edgeDeadline = Date.now() + 30000;
  let crossed = null;
  let lastDetail = '';
  let edgeDialogueAcks = 0;
  let edgePopupAcks = 0;
  for (;;) {
    const live = await needSnapshot(page, `${label}:edge-crossed`);
    if (live.mapId !== before.mapId) { crossed = live; break; }
    lastDetail = `still on ${live.mapId} at y=${live.cursor.y} (band ${band})`;
    if (Date.now() > edgeDeadline) break;
    if (live.wait === 'dialogue') {
      const identity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
      const fresh = await needSnapshot(page, `${label}:edge-dialogue-commit`);
      if (fresh.mapId !== before.mapId) { crossed = fresh; break; }
      const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
      if (fresh.wait === 'dialogue' && freshIdentity === identity) {
        await page.keyboard.press('Enter');
        edgeDialogueAcks += 1;
        ctx.record({ edgeDialogueAck: label, identity });
      }
      await page.waitForTimeout(50);
      continue;
    }
    if (live.wait === 'popup') {
      const identity = `${live.mapId}:${live.funcId}:${popupKey(live.popup)}`;
      const controls = await popupControls(page);
      const fresh = await needSnapshot(page, `${label}:edge-popup-commit`);
      if (fresh.mapId !== before.mapId) { crossed = fresh; break; }
      const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${popupKey(fresh.popup)}`;
      if (fresh.wait === 'popup' && freshIdentity === identity && (controls.acquire || controls.nativeEnter)) {
        const via = await clickPopupControl(page, controls);
        edgePopupAcks += 1;
        ctx.record({ edgePopupAck: label, identity, via });
      }
      await page.waitForTimeout(50);
      continue;
    }
    await page.waitForTimeout(50);
  }
  if (!crossed) throw new Error(`timeout waiting for ${label} edge confirm dispatch: ${lastDetail}`);
  if (edgeDialogueAcks > 0 || edgePopupAcks > 0) {
    ctx.record({ edgeMidScriptAcks: label, dialogueAcks: edgeDialogueAcks, popupAcks: edgePopupAcks });
  }
  assert.equal(crossed.mapId, expectedMap, `${label}: edge destination ${crossed.mapId} (want ${expectedMap}) via DOWN+confirm`);
  const settled = await driveToIdle(ctx, { label: `${label}:settle` });
  ctx.record({
    edgeCross: label, dir: 'down', from: before.mapId, to: settled.snap.mapId,
    mapsSeen: settled.mapsSeen,
  });
  return { ...settled, dir: 'down', from: before.mapId };
}

/* Secondary native leaves (character/keyword/options/quit/help).
 *
 * Overview-first like the bag: the notebook opens on the overview,
 * the tab is selected, overview-confirm enters the leaf, and the
 * leaf lives on #secondary-menu-layer (the overview layer hides
 * beneath it). Details open select-then-confirm and close back to
 * the same list; Escape walks the nested cancel chain.
 */

/** Secondary leaf menu name on the layer (null while closed). */
export async function secondaryMenuName(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('secondary-menu-layer');
    if (!layer || layer.hidden) return null;
    return layer.querySelector('div[data-menu]')?.getAttribute('data-menu') ?? null;
  });
}

/** Open the notebook on its overview (no leaf entered). */
export async function openNotebookOverview(ctx, label) {
  const { page } = ctx;
  const state = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return 'closed';
    if (layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0) return 'overview';
    return 'leaf';
  });
  if (state === 'leaf') {
    await closeNativeBag(ctx, `${label}:reset`);
    await page.keyboard.press('i');
  } else if (state === 'closed') {
    await page.keyboard.press('i');
  }
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false };
      return {
        open: true,
        overview: layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0,
      };
    });
    if (live.open && live.overview) return { ok: true, value: live };
    return { ok: false, detail: 'native overview not showing' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native overview` });
}

const SECONDARY_MENU_BY_TAB = {
  1: 'native-character-list',
  2: 'native-keyword-menu',
  3: 'native-options-menu',
  4: 'native-quit-menu',
};

/**
 * Enter one notebook tab leaf from the overview (tab 0 = item bag,
 * tabs 1..4 = secondary leaves). Returns the leaf evidence.
 *
 * Tapping the already-selected tab confirms it straight into the
 * leaf (native select-then-confirm), so the overview-confirm tap is
 * only needed when the overview is still showing afterwards.
 */
export async function enterNotebookTab(ctx, tab, label) {
  const { page } = ctx;
  await openNotebookOverview(ctx, label);
  await page.click(`#native-menu-layer >> button[data-menu-action="tab"][data-tab="${tab}"]`);
  await page.waitForTimeout(300);
  const entered = await tabLeafEntered(page, tab);
  if (!entered) {
    await page.click('#native-menu-layer >> button[data-menu-action="overview-confirm"]');
  }
  if (tab === 0) {
    await poll(page, async () => {
      const live = await page.evaluate(() => {
        const layer = document.getElementById('native-menu-layer');
        if (!layer || layer.hidden) return { open: false, slots: 0 };
        return { open: true, slots: layer.querySelectorAll('button[data-menu-action="slot"]').length };
      });
      if (live.open && live.slots === 15) return { ok: true, value: live };
      return { ok: false, detail: `native bag not open (slots=${live.slots})` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native bag open` });
    return { tab, leaf: 'bag' };
  }
  const want = SECONDARY_MENU_BY_TAB[tab];
  const name = await poll(page, async () => {
    const live = await secondaryMenuName(page);
    if (live === want) return { ok: true, value: live };
    return { ok: false, detail: `secondary leaf ${live} (want ${want})` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} secondary leaf ${want}` });
  ctx.record({ secondaryLeaf: label, tab, menu: name });
  return { tab, leaf: name };
}

/** True when the tab leaf already owns input (same-tab confirm case). */
async function tabLeafEntered(page, tab) {
  return page.evaluate((t) => {
    if (t === 0) {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return false;
      return layer.querySelectorAll('button[data-menu-action="slot"]').length === 15;
    }
    const layer = document.getElementById('secondary-menu-layer');
    return !!layer && !layer.hidden && !!layer.querySelector('div[data-menu]');
  }, tab);
}

/** Walk the nested cancel chain until the room owns input again. */
export async function closeNotebookFully(ctx, label) {
  await closeNativeBag(ctx, label);
  const hidden = await ctx.page.evaluate(() => (
    (document.getElementById('native-menu-layer')?.hidden !== false)
    && (document.getElementById('secondary-menu-layer')?.hidden !== false)
  ));
  assert.equal(hidden, true, `${label}: all menu layers closed`);
}

/** Resume the latest checkpoint through the original native title
 *  Continue path (route: splash any -> main-0 -> new-1 -> continue-0
 *  with select-then-confirm taps). No injected state, no direct VM calls.
 *  Fails honestly when Continue is not offered (empty/corrupt store).
 */
export async function continueSavedGame(ctx, { label = 'continue' } = {}) {
  const { page } = ctx;
  await poll(page, async () => {
    const controls = await titleControls(page);
    if (controls && controls.includes('title-any')) return { ok: true, value: controls };
    return { ok: false, detail: 'native title splash not mounted' };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native title splash` });
  const tapUntilGone = async (selector, probe, step) => {
    await page.click(selector);
    await page.waitForTimeout(400);
    if (await probe()) return;
    await page.click(selector);
    await page.waitForTimeout(400);
    assert.ok(await probe(), `${label}: ${step} advances the title after select-then-confirm`);
  };
  await page.click('div[data-native-title-menu] >> button[data-control="title-any"]');
  await page.waitForTimeout(300);
  await page.click('div[data-native-title-menu] >> button[data-control="main-0"]');
  await page.waitForTimeout(300);
  // With a checkpoint present the new view defaults to row 1 (Continue);
  // select-then-confirm taps handle both default states.
  await tapUntilGone(
    'div[data-native-title-menu] >> button[data-control="new-1"]',
    () => page.evaluate(() => {
      const stage = document.querySelector('div[data-native-title-menu]');
      if (!stage) return false;
      const ids = [...stage.querySelectorAll('button[data-control]')].map((b) => b.getAttribute('data-control'));
      return ids.includes('continue-0') || !!document.querySelector('#inspector pre');
    }),
    'new-1',
  );
  const sessionLive = await page.evaluate(() => !!document.querySelector('#inspector pre'));
  if (!sessionLive) {
    await tapUntilGone(
      'div[data-native-title-menu] >> button[data-control="continue-0"]',
      () => page.evaluate(() => !!document.querySelector('#inspector pre')),
      'continue-0',
    );
  }
  await poll(page, async () => {
    const present = await page.evaluate(() => !!document.querySelector('#inspector pre'));
    if (present) return { ok: true, value: true };
    const status = await page.evaluate(() => document.getElementById('status')?.textContent ?? null);
    return { ok: false, detail: `no session snapshot after continue (status: ${status})` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} session resume after native continue` });
  ctx.record({ route: `${label}-native-continue` });
}

/** Return to the title through the original native in-game Quit flow
 *  (notebook overview -> tab 4 quit leaf -> row 3 게임종료, select-then-
 *  confirm), never the external title handler. Fails honestly when the
 *  quit leaf or its four rows are absent.
 */
export async function quitToTitleViaNativeMenu(ctx, { label = 'quit-to-title' } = {}) {
  const { page } = ctx;
  const quit = await enterNotebookTab(ctx, 4, `${label}-quit`);
  assert.equal(quit.leaf, 'native-quit-menu', `${label}: quit leaf open`);
  const rows = await page.evaluate(() => (
    [...document.querySelectorAll('div[data-menu="native-quit-menu"] button[data-row]')]
      .map((b) => b.textContent)
  ));
  assert.equal(rows.length, 4, `${label}: quit offers four original rows`);
  ctx.record({ nativeInput: `${label}:quit-rows`, rows });
  // Row 3 (게임종료) is select-then-confirm: first tap selects, the second
  // confirms. Never an implicit save on this path by product contract.
  await page.click('div[data-menu="native-quit-menu"] >> button[data-row="3"]');
  await page.waitForTimeout(400);
  const boot = await poll(page, async () => {
    const state = await page.evaluate(() => ({
      status: document.getElementById('status')?.textContent ?? null,
      controls: [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control')),
    }));
    // S06-V02/S15-01/S17-01: the title return writes no #status sentence
    // in pack 1; the mounted main menu is the return.
    if (state.controls.includes('main-0')) return { ok: true, value: state };
    return { ok: false, detail: `status=${state.status} controls=${state.controls}` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native quit returns to title` }).catch(() => null);
  if (!boot) {
    // First tap only selected: confirm with the second tap.
    await page.click('div[data-menu="native-quit-menu"] >> button[data-row="3"]');
    await page.waitForTimeout(400);
  }
  const done = boot ?? await poll(page, async () => {
    const state = await page.evaluate(() => ({
      status: document.getElementById('status')?.textContent ?? null,
      controls: [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control')),
    }));
    // S06-V02/S15-01/S17-01: the title return writes no #status sentence
    // in pack 1; the mounted main menu is the return.
    if (state.controls.includes('main-0')) return { ok: true, value: state };
    return { ok: false, detail: `status=${state.status} controls=${state.controls}` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native quit returns to title` });
  ctx.record({ route: `${label}-native-quit-title`, controls: done.controls });
  return done;
}

/** Pure seam for the fresh-restart acknowledgement boundary (unit-tested).
 *
 * `notice` is a plain observation `{ present, disabled, hidden, width,
 * height }` of `#title-layer [data-control="fresh-delete-ok"]`. Only a
 * currently mounted, enabled, visible control with a positive finite
 * rectangle counts as an owned notice. Hidden/disabled/zero-rect or
 * missing controls are absent (fail closed, never an ack target). This
 * is the SINGLE notice-usability implementation: the live helper routes
 * through it, never a duplicate inline check.
 */
export function isUsableFreshDeleteNotice(notice) {
  if (!notice || typeof notice !== 'object') return false;
  if (!notice.present) return false;
  if (notice.disabled || notice.hidden) return false;
  const w = Number(notice.width);
  const h = Number(notice.height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return false;
  if (!(w > 0 && h > 0)) return false;
  return true;
}

/** DOM probes for the fresh-restart boundary. Each probe is
 *  self-contained (document/JSON/Number only) so `page.evaluate` can
 *  serialize it into the real browser. The `.seam` marker lets
 *  whole-helper contract doubles route each read to the modeled owner
 *  state; the live helper below is the single implementation under test.
 */
export function freshTitleControlsProbe() {
  const stage = document.querySelector('div[data-native-title-menu]');
  if (!stage) return null;
  return [...stage.querySelectorAll('button[data-control]')].map((b) => b.getAttribute('data-control'));
}
freshTitleControlsProbe.seam = 'fresh-title-controls';

export function freshRestartStateProbe() {
  const stage = document.querySelector('div[data-native-title-menu]');
  const controls = stage
    ? [...stage.querySelectorAll('button[data-control]')].map((b) => b.getAttribute('data-control'))
    : null;
  // Real parsed session snapshot: the first inspector pre counts as a
  // live session ONLY when it parses with a finite mapId. Receipt pres,
  // identity pres, and stale/unparsable markup never qualify — pre
  // existence alone is never liveness.
  let snapOk = false;
  let snapMapId = null;
  let prePresent = false;
  const pre = document.querySelector('#inspector pre');
  if (pre) {
    prePresent = true;
    try {
      const parsed = JSON.parse(pre.textContent);
      if (parsed && typeof parsed === 'object' && Number.isFinite(parsed.mapId)) {
        snapOk = true;
        snapMapId = parsed.mapId;
      }
    } catch { /* unparsable markup is never a live session */ }
  }
  const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
  const notice = { present: false, disabled: false, hidden: false, width: 0, height: 0, x: 0, y: 0 };
  if (btn) {
    notice.present = true;
    notice.disabled = btn.disabled === true;
    notice.hidden = btn.hidden === true;
    try {
      const r = btn.getBoundingClientRect();
      notice.width = r.width;
      notice.height = r.height;
      notice.x = r.x;
      notice.y = r.y;
    } catch { /* no rect: stays unusable */ }
  }
  return { controls, snapOk, snapMapId, prePresent, notice };
}
freshRestartStateProbe.seam = 'fresh-restart-state';

export function freshAckPointProbe() {
  const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
  if (!btn || btn.disabled || btn.hidden) return null;
  const r = btn.getBoundingClientRect();
  if (!Number.isFinite(r.x + r.y + r.width + r.height)) return null;
  if (!(r.width > 0 && r.height > 0)) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
}
freshAckPointProbe.seam = 'fresh-ack-point';

export function freshStatusProbe() {
  return document.getElementById('status')?.textContent ?? null;
}
freshStatusProbe.seam = 'fresh-status';

/** Reader seams: the single implementation the helper routes through. */
export async function readFreshTitleControls(page) {
  return page.evaluate(freshTitleControlsProbe);
}
export async function readFreshRestartState(page) {
  const s = await page.evaluate(freshRestartStateProbe);
  const noticeVisible = isUsableFreshDeleteNotice(s.notice);
  const rect = noticeVisible
    ? {
      x: s.notice.x, y: s.notice.y, width: s.notice.width, height: s.notice.height,
      cx: s.notice.x + s.notice.width / 2, cy: s.notice.y + s.notice.height / 2,
    }
    : null;
  return {
    controls: s.controls,
    sessionLive: s.snapOk,
    snapMapId: s.snapMapId,
    stalePre: s.prePresent && !s.snapOk,
    noticeVisible,
    rect,
  };
}
export async function readFreshAckPoint(page) {
  return page.evaluate(freshAckPointProbe);
}
export async function readFreshStatus(page) {
  return page.evaluate(freshStatusProbe);
}

/** Classify the owner-aware restart state after a fresh confirm tap.
 *
 * Inputs are plain observations: `controls` (current native title-menu
 * control ids, possibly null), `sessionLive` (a real PARSED inspector
 * session snapshot with finite mapId — never mere pre existence),
 * `noticeVisible` (usable owned `fresh-delete-ok` per the single seam
 * above), `stalePre` (a non-session pre lingering while owned).
 * A stale inspector element alone never invents a live session: any
 * still-owned title state plus a live flag (or a stale pre) fails
 * closed as `stale`; a usable rect without the current notice owner is
 * `mismatch`; a live flag while the notice holds is `conflict`. Only a
 * parsed snapshot with released title ownership is `session`.
 */
export function classifyFreshRestartState({ controls, sessionLive, noticeVisible, stalePre = false } = {}) {
  const owned = Array.isArray(controls) ? controls : null;
  const holdsNotice = !!owned && owned.includes('fresh-delete-ok');
  const holdsFresh = !!owned && (owned.includes('fresh-0') || owned.includes('fresh-1'));
  if (noticeVisible) {
    if (!holdsNotice) return 'mismatch';
    if (sessionLive) return 'conflict';
    return 'notice';
  }
  if (sessionLive) {
    if (owned && owned.length > 0) return 'stale';
    return 'session';
  }
  if (stalePre && owned && owned.length > 0) return 'stale';
  if (holdsFresh) return 'fresh-menu';
  return 'unknown';
}

/** Start a fresh run from the title MAIN menu (no splash: the splash plays
 *  once per boot, so Quit-returns land directly on the main rows).
 *  main-0 -> new-0 -> fresh-0 with select-then-confirm tolerance plus the
 *  same fresh-delete acknowledgement boundary as startNewGame. No injected
 *  state, no direct VM calls; absence of a session afterwards is a real
 *  failure, never papered over.
 *
 *  Owner-aware fresh step: after the initiating fresh-0 tap, read the
 *  CURRENT native title owner (parsed snapshot + controls + owned
 *  notice) and stop selecting/confirming fresh-0 once the owner leaves
 *  the fresh menu. A stale inspector pre with a still-owned title never
 *  invents a live session (fails closed); a live flag while the notice
 *  holds is a conflict (fails closed); no live session is allowed before
 *  the notice acknowledgement. The acknowledgement is exactly one NEW
 *  trusted physical mouse click at the control's current positive finite
 *  rectangle (avoids the native 50ms button-remount retry window);
 *  never a forced/hidden click and never dispatchEvent. A hidden/retired
 *  title owner or mismatched notice never authorizes the ack; all other
 *  non-terminal states fail closed.
 */
export async function restartFreshFromTitleMain(ctx, { label = 'restart-fresh' } = {}) {
  const { page } = ctx;
  const controlsOf = () => readFreshTitleControls(page);
  // A splash stage may still precede the main menu on some returns.
  const initial = await controlsOf();
  if (initial && initial.includes('title-any')) {
    await page.click('div[data-native-title-menu] >> button[data-control="title-any"]');
    await page.waitForTimeout(300);
  }
  await poll(page, async () => {
    const controls = await controlsOf();
    if (controls && controls.includes('main-0')) return { ok: true, value: controls };
    return { ok: false, detail: `no main menu (controls=${controls})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} title main menu` });
  const tapUntilGone = async (selector, probe, step) => {
    await page.click(selector);
    await page.waitForTimeout(400);
    if (await probe()) return;
    await page.click(selector);
    await page.waitForTimeout(400);
    assert.ok(await probe(), `${label}: ${step} advances the title after select-then-confirm`);
  };
  await page.click('div[data-native-title-menu] >> button[data-control="main-0"]');
  await page.waitForTimeout(300);
  await tapUntilGone(
    'div[data-native-title-menu] >> button[data-control="new-0"]',
    async () => (await controlsOf() ?? []).some((c) => c === 'fresh-0' || c === 'fresh-1'),
    'new-0',
  );
  // Owner-aware fresh confirm: one initiating tap, then read the CURRENT
  // native title owner (parsed snapshot + controls + owned notice).
  // Select-then-confirm retries fresh-0 ONLY while the owner still shows
  // the fresh menu with neither a genuine parsed session nor the owned
  // delete notice. Never re-clicks the now-absent fresh-0 once the notice
  // holds the staged replacement. A stale inspector pre with a still-owned
  // title never counts as live (fails closed below).
  const readRestartState = () => readFreshRestartState(page);
  const observe = async () => {
    const st = await readRestartState();
    ctx.record({
      route: `${label}-fresh-confirm-observed`,
      controls: st.controls,
      sessionLive: st.sessionLive,
      noticeVisible: st.noticeVisible,
    });
    return st;
  };
  await page.click('div[data-native-title-menu] >> button[data-control="fresh-0"]');
  await page.waitForTimeout(800);
  let freshState = await observe();
  if (classifyFreshRestartState(freshState) === 'fresh-menu') {
    // Genuine select-then-confirm second tap: the owner is still on the
    // fresh menu (no parsed session, no owned notice, no stale pre), so
    // the first tap only selected.
    await page.click('div[data-native-title-menu] >> button[data-control="fresh-0"]');
    await page.waitForTimeout(800);
    freshState = await observe();
  }
  const outcome = classifyFreshRestartState(freshState);
  assert.ok(outcome === 'notice' || outcome === 'session',
    `${label}: fresh confirm must reach a genuine parsed session with released title ownership `
    + `or the owned delete notice (got ${outcome}; controls=${JSON.stringify(freshState.controls)} `
    + `sessionLive=${freshState.sessionLive} notice=${freshState.noticeVisible} stalePre=${freshState.stalePre})`);
  // Fresh-replacement acknowledgement boundary (same as startNewGame):
  // the title holds a staged run behind the real notice control until a
  // NEW input acknowledges it. Empty origin shows no notice (fast path).
  if (outcome === 'notice') {
    assert.equal(freshState.sessionLive, false, 'title holds the staged run until the notice is acknowledged');
    assert.equal(freshState.stalePre, false, 'no stale snapshot may ride along the staged notice');
    assert.ok(Array.isArray(freshState.controls) && freshState.controls.includes('fresh-delete-ok'),
      `delete notice owned by the current title menu (controls=${JSON.stringify(freshState.controls)})`);
    ctx.record({ route: `${label}-fresh-delete-notice` });
    // Exactly one NEW trusted input: a single physical mouse click at the
    // control's current positive finite rectangle. Re-read the rectangle
    // at ack time so a remounted, hidden, or retired button cannot be
    // acknowledged blindly; a hidden/retired owner or mismatched notice
    // never authorizes the ack.
    const ackPoint = await readFreshAckPoint(page);
    assert.ok(ackPoint && Number.isFinite(ackPoint.x) && Number.isFinite(ackPoint.y)
      && ackPoint.w > 0 && ackPoint.h > 0,
      `${label}: current owned fresh-delete-ok has a positive finite rectangle`);
    await page.mouse.click(ackPoint.x, ackPoint.y);
    ctx.record({ route: `${label}-fresh-delete-ack`, ackPoint });
  } else {
    ctx.record({ route: `${label}-empty-origin-no-notice` });
  }
  await poll(page, async () => {
    const st = await readFreshRestartState(page);
    if (classifyFreshRestartState(st) === 'session') return { ok: true, value: st.snapMapId };
    const status = await readFreshStatus(page);
    return { ok: false, detail: `no genuine parsed session after restart (status: ${status})` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} session start after native restart` });
  ctx.record({ route: label });
}
