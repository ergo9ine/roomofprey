// Wave 4 policy gating: catalog integrity (403/403 + 126/126) and genuine
// runtime `patched` vs `strict-original` divergence across modular host lanes.
// Pure Node (`node:test` + `node:assert/strict`); no browser or Playwright paths.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { savePopupArmedTuple } from '../../../src/packs/rop1/application/player-actions.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { createPatchPolicy } from '../../../src/platform/contracts/patch-policy.js';
import { chooseTitleCheckpoint } from '../../../src/packs/rop1/adapters/title-front.js';
import { QUICK_SLOT, createEnvelope, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { createRop1HostContext, disposeRop1HostContext } from '../../helpers/rop1-host-test-harness.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CATALOG_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/rewrite/rop1-b-catalog.json'), 'utf8'));

// ---------------------------------------------------------------------------
// Shared policy-pair helpers (mirrors the Wave 3.5 suite style)
// ---------------------------------------------------------------------------

/** Build a matched patched/strict policy pair with captured telemetry. */
function makePolicies() {
  const patchedEvents = [];
  const strictEvents = [];
  return {
    patched: createPatchPolicy({ mode: 'patched', onPatchFired: (event) => patchedEvents.push(event) }),
    strict: createPatchPolicy({ mode: 'strict-original', onPatchFired: (event) => strictEvents.push(event) }),
    patchedEvents,
    strictEvents,
  };
}

/** Assert strict-original fired nothing and patched fired every expected id. */
function assertOnlyPatched(pair, expectedIds) {
  assert.deepEqual(pair.strictEvents.map((event) => event.id), [], 'strict-original fires 0 patchFired events');
  const patchedIds = pair.patchedEvents.map((event) => event.id);
  for (const id of expectedIds) {
    assert.ok(patchedIds.includes(id), `patched mode fires ${id} (saw ${patchedIds.join(', ') || 'none'})`);
  }
  for (const event of pair.patchedEvents) assert.match(event.id, /^ROP1-B\d+$/, 'canonical ROP1-B<digits> telemetry id');
}

/** Create a real Pack-1 host context bound to `policy` (plus extra seams). */
function makeHost(policy, extra = {}) {
  return createRop1HostContext({ patchPolicy: policy, GAME_PACK: { id: 1 }, ...extra });
}

/** Run `fn(host)` on a real host context and always dispose the stack. */
function withHost(policy, extra, fn) {
  const host = makeHost(policy, extra);
  try {
    return fn(host);
  } finally {
    disposeRop1HostContext(host);
  }
}

// ---------------------------------------------------------------------------
// Part 1 — Wave 4 catalog & modular host integrity (403/403 + 126/126)
// ---------------------------------------------------------------------------

/** Recursively collect every `.js` file under `dir`. */
function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(abs, out);
    else if (entry.name.endsWith('.js')) out.push(abs);
  }
  return out;
}

/** Distinct `ROP1-B*` literals appearing anywhere under `src/`. */
function rop1IdsInSource() {
  const ids = new Set();
  for (const file of walkJsFiles(path.join(ROOT, 'src'))) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/ROP1-B[0-9A-Za-z_-]+/g)) ids.add(match[0]);
  }
  return ids;
}

/** True when `id` appears single-, double-, or backtick-quoted in `text`. */
function quotedIn(text, id) {
  return text.includes(`'${id}'`) || text.includes(`"${id}"`) || text.includes(`\`${id}\``);
}

/** Catalog totals, on-disk legacy-file absence, and 126/126 host quoting. */
function checkCatalogIntegrity() {
  for (const legacy of ['src/app.js', 'tests/helpers/host-input-source.js', 'tests/helpers/s07-host.js']) {
    assert.equal(fs.existsSync(path.join(ROOT, legacy)), false, `${legacy} must not exist on disk`);
  }
  const entries = CATALOG_JSON.entries;
  const catalogIds = new Set(entries.map((entry) => entry.id));
  assert.equal(entries.length, 403, 'catalog lists 403 entries');
  assert.equal(catalogIds.size, 403, 'catalog has 403 distinct ROP1-B IDs');
  const byCategory = (category) => entries.filter((entry) => entry.category === category);
  assert.equal(byCategory('ungated_non_app_js').length, 88, '88 ungated_non_app_js entries');
  assert.equal(byCategory('ungated_app_js').length, 126, '126 ungated_app_js entries');
  assert.equal(byCategory('already_gated_overlay_or_vm').length, 189, '189 already_gated_overlay_or_vm entries');
  const sourceIds = rop1IdsInSource();
  assert.equal(sourceIds.size, 403, 'src contains 403 distinct ROP1-B literals');
  assert.deepEqual([...catalogIds].filter((id) => !sourceIds.has(id)).sort(), [], '0 catalog IDs missing from src');
  assert.deepEqual([...sourceIds].filter((id) => !catalogIds.has(id)).sort(), [], '0 extra ROP1-B literals in src');
  const hostText = walkJsFiles(path.join(ROOT, 'src/packs/rop1/adapters'))
    .map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const unquoted = byCategory('ungated_app_js').filter((entry) => !quotedIn(hostText, entry.id));
  assert.deepEqual(unquoted.map((entry) => entry.id), [], 'all 126 ungated_app_js IDs are quoted in src/packs/rop1/adapters/*.js');
}

// ---------------------------------------------------------------------------
// Part 2 — runtime divergence per Wave 4 host lane
// ---------------------------------------------------------------------------

/** Fresh one-line laid-out page for the dialogue-reveal slice check. */
function makeRevealPage() {
  return { lines: [{ items: [{ x: 0, advance: 10 }, { x: 10, advance: 10 }, { x: 20, advance: 10 }] }] };
}

/** dialogue-reveal.js (ROP1-B299): right-aligned reveal measures the
 *  revealed prefix when patched, the full line under strict-original. */
function checkDialogueReveal(pair) {
  const layout = { align: 'right', rightEdge: 100 };
  const sliceX = (policy) => withHost(policy, {}, (host) => (
    host.api.slicePageForReveal(makeRevealPage(), 1, layout).lines[0].items[0].x
  ));
  assert.equal(sliceX(pair.patched), 89, 'patched sums only the revealed glyph (shift 89)');
  assert.equal(sliceX(pair.strict), 69, 'strict-original sums the full line (shift 69)');
}

/** world-input.js (ROP1-B92/B259): left softkey falls through to OK and the
 *  grown right zone starts skip when patched; strict keeps both native. */
function checkWorldInput(pair) {
  const snap = {
    wait: 'dialogue', error: null, queue: [], dialogue: { mode: 1 }, popup: null, select: null, skipping: false,
  };
  const decide = (policy, logical) => withHost(policy, {}, (host) => (
    host.api.eventZoneTapDecision(logical, snap, 1, {})
  ));
  assert.equal(decide(pair.patched, { x: 10, y: 390 }), null, 'patched left-softkey tap falls through to OK');
  assert.equal(decide(pair.strict, { x: 10, y: 390 }), 'consume', 'strict-original swallows the left-softkey tap');
  assert.equal(decide(pair.patched, { x: 185, y: 390 }), 'start-skip', 'patched grown right zone starts skip');
  assert.equal(decide(pair.strict, { x: 185, y: 390 }), null, 'strict-original right zone misses x=185');
}

/** Storage holding one valid Pack-1 checkpoint (saved route 1). */
function makeTitleStorage() {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
  storage.setItem(slotKey(QUICK_SLOT), JSON.stringify(createEnvelope({
    slot: QUICK_SLOT,
    kind: 'quick',
    checkpoint: { kind: 'room-checkpoint', version: 1, mapId: 105, route: 1 },
    savedAt: '2026-09-01T00:00:00.000Z',
    playtimeMs: 3723000,
    mapTitle: 'fixture room',
  })));
  return storage;
}

/** title-front.js (ROP1-B50/B78/B54): patched formats saved playtime and
 *  freezes the saved route; strict previews blank time and the live route. */
function checkTitleFront(pair) {
  const patched = chooseTitleCheckpoint(makeTitleStorage(), { policy: pair.patched, liveRoute: 0 });
  const strict = chooseTitleCheckpoint(makeTitleStorage(), { policy: pair.strict, liveRoute: 0 });
  assert.deepEqual(patched.preview, { mapTitle: 'fixture room', playtime: '1:02:03', route: 1 });
  assert.deepEqual(strict.preview, { mapTitle: 'fixture room', playtime: '', route: 0 });
}

/** Profile storage double; the failing variant throws on every write. */
function makeProfileStorage(failWrites) {
  const data = new Map([['roomofprey.profile', JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0],
  })]]);
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('quota');
      data.set(key, String(value));
    },
    removeItem: (key) => { data.delete(key); },
  };
}

/** options-saves.js (ROP1-B10/B149): a failed write reports failure when
 *  patched (native RAM kept) but exits ok:true under strict-original; a
 *  successful defined-record commit fires B149 only when patched. */
function checkOptionsSaves(pair) {
  const commit = (policy, failWrites) => {
    const storage = makeProfileStorage(failWrites);
    const result = withHost(policy, { storage }, (host) => (
      host.commitOptionsTransaction([0, 1, 1, 4, 1], [0, 0, 0])
    ));
    return { result, stored: JSON.parse(storage.getItem('roomofprey.profile')) };
  };
  const patchedFail = commit(pair.patched, true);
  assert.equal(patchedFail.result.ok, false, 'patched reports the failed option write');
  assert.equal(patchedFail.result.error.message, 'quota');
  assert.deepEqual(patchedFail.stored.options, [5, 0, 0, 3, 0], 'failed write leaves storage untouched');
  const strictFail = commit(pair.strict, true);
  assert.equal(strictFail.result.ok, true, 'strict-original ignores the write outcome and exits normally');
  assert.equal('error' in strictFail.result, false, 'strict-original result carries no error');
  const patchedOk = commit(pair.patched, false);
  const strictOk = commit(pair.strict, false);
  assert.equal(patchedOk.result.ok, true);
  assert.equal(strictOk.result.ok, true);
  assert.deepEqual(patchedOk.stored.options, [0, 1, 1, 4, 1], 'successful commit persists the new options');
  assert.deepEqual(strictOk.stored.options, [0, 1, 1, 4, 1], 'strict-original successful commit also persists');
}

/** Minimal Pack-1 session double for the armed-tuple restore seam. */
function makeTransferSession() {
  return {
    gamePack: { id: 1 },
    game: { useData: [5, 2, -1], useCursorIdx: 5, cursorType: 1 },
    nativeCursorInput: null,
    snapshot: () => ({ mapId: 1 }),
    setUseCursorIndex(value) { this.game.useCursorIdx = value; },
    setCursorType(value) { this.game.cursorType = value; },
    clearUseData() { this.game.useData = [-1, -1, -1]; },
  };
}

/** session-actions.js (ROP1-B166): cancelling the transfer picker restores
 *  the pre-transfer armed tuple when patched; strict leaves the stale one. */
function checkSessionActions(pair) {
  const cancel = (policy) => {
    const session = makeTransferSession();
    return withHost(policy, {}, (host) => {
      savePopupArmedTuple(session, { armedUseSlot: 7, useCursorArmed: true });
      session.game.useData = [9, 3, -1];
      session.game.useCursorIdx = 9;
      host.state.session.session = session;
      host.state.menu.transferDraft = { slot: 3 };
      host.state.menu.armedUseSlot = null;
      host.state.menu.useCursorArmed = false;
      host.cancelTransfer();
      return {
        useData: [...session.game.useData],
        useCursorIdx: session.game.useCursorIdx,
        armedUseSlot: host.state.menu.armedUseSlot,
        useCursorArmed: host.state.menu.useCursorArmed,
        transferDraft: host.state.menu.transferDraft,
      };
    });
  };
  assert.deepEqual(cancel(pair.patched), {
    useData: [5, 2, -1], useCursorIdx: 5, armedUseSlot: 7, useCursorArmed: true, transferDraft: null,
  });
  assert.deepEqual(cancel(pair.strict), {
    useData: [9, 3, -1], useCursorIdx: 9, armedUseSlot: null, useCursorArmed: false, transferDraft: null,
  });
}

/** frame-loop.js (ROP1-B66): one pumped frame samples the monotonic clock
 *  when patched (5000) and the wall clock under strict-original (9000). */
function checkFrameLoop(pair) {
  const poll = (policy) => withHost(
    policy,
    { performance: { now: () => 5000 }, Date: { now: () => 9000 } },
    (host) => {
      host.screen = 'loading';
      host.frameLoop.nativeTimer = { period: 50, deadline: 999999, busy: false, epoch: 0 };
      host.frameLoop(1234);
      return [...host.frameLoop.nativeTimer.polls];
    },
  );
  assert.deepEqual(poll(pair.patched), [5000], 'patched frame entry uses the monotonic clock');
  assert.deepEqual(poll(pair.strict), [9000], 'strict-original frame entry uses wall-clock ftime');
}

// ---------------------------------------------------------------------------
// Tests — Part 1: catalog & modular host integrity
// ---------------------------------------------------------------------------

test('Wave 4 catalog integrity: 403/403 literals and 126/126 ungated_app_js quoted in host lanes', () => {
  checkCatalogIntegrity();
});

// ---------------------------------------------------------------------------
// Tests — Part 2: per-lane patched vs strict-original divergence
// ---------------------------------------------------------------------------

test('Wave 4 dialogue-reveal lane: ROP1-B299 right-reveal width diverges', () => {
  const pair = makePolicies();
  checkDialogueReveal(pair);
  assertOnlyPatched(pair, ['ROP1-B299']);
});

test('Wave 4 world-input lane: ROP1-B92/B259 softkey zones diverge', () => {
  const pair = makePolicies();
  checkWorldInput(pair);
  assertOnlyPatched(pair, ['ROP1-B92', 'ROP1-B259']);
});

test('Wave 4 title-front lane: ROP1-B50/B78/B54 checkpoint preview diverges', () => {
  const pair = makePolicies();
  checkTitleFront(pair);
  assertOnlyPatched(pair, ['ROP1-B50', 'ROP1-B78', 'ROP1-B54']);
});

test('Wave 4 title-front override: disabling ROP1-B54 keeps sibling B50/B78 patches', () => {
  const events = [];
  const policy = createPatchPolicy({
    mode: 'patched',
    overrides: { 'ROP1-B54': false },
    onPatchFired: (event) => events.push(event),
  });
  const choice = chooseTitleCheckpoint(makeTitleStorage(), { policy, liveRoute: 0 });
  assert.equal(choice.preview.route, 0, 'overridden B54 falls back to the live route');
  assert.equal(choice.preview.playtime, '1:02:03', 'sibling B50/B78 playtime preview is preserved');
  const ids = events.map((event) => event.id);
  assert.ok(ids.includes('ROP1-B50') && ids.includes('ROP1-B78'), `siblings still fire (saw ${ids.join(', ')})`);
  assert.equal(ids.includes('ROP1-B54'), false, 'overridden B54 fires no telemetry');
  for (const event of events) assert.match(event.id, /^ROP1-B\d+$/, 'canonical ROP1-B<digits> telemetry id');
});

test('Wave 4 options-saves lane: ROP1-B10 write failure and ROP1-B149 record diverge', () => {
  const pair = makePolicies();
  checkOptionsSaves(pair);
  assertOnlyPatched(pair, ['ROP1-B10', 'ROP1-B149']);
});

test('Wave 4 session-actions lane: ROP1-B166 transfer cancel restores the armed tuple', () => {
  const pair = makePolicies();
  checkSessionActions(pair);
  assertOnlyPatched(pair, ['ROP1-B166']);
});

test('Wave 4 frame-loop lane: ROP1-B66 monotonic frame clock diverges from wall clock', () => {
  const pair = makePolicies();
  checkFrameLoop(pair);
  assertOnlyPatched(pair, ['ROP1-B66']);
});

// ---------------------------------------------------------------------------
// Part 3 — Pack 1 follow-ups: wall-clock gating, generic notice, exit order
// ---------------------------------------------------------------------------

/** Native-wall-clock dryer session (interaction popup) bound to `policy`. */
function makeDryerSession(policy) {
  const session = new MiniGameSession({ id: 1, patchPolicy: policy });
  session.nativeWallClock = true;
  session.dispatch({ type: 'confirm' });
  return session;
}

/** minigames/session.js (ROP1-B70/B83): a backward decay span clamps to 0
 *  (and fires) when patched, but keeps the APK's signed subtraction —
 *  heat grows by the negative span — under strict-original. */
function checkDryerWallClock(pair) {
  const decay = (policy) => {
    const session = makeDryerSession(policy);
    session.heat[0] = 500;
    session.releasedAt[0] = 10000;
    session.decayDelay[0] = 0;
    session.updateHeat(9000);
    return { heat: session.heat[0], releasedAt: session.releasedAt[0] };
  };
  assert.deepEqual(
    decay(pair.patched),
    { heat: 500, releasedAt: 10000 },
    'patched excludes the negative decay span and keeps the high-water stamp',
  );
  assert.deepEqual(
    decay(pair.strict),
    { heat: 1500, releasedAt: 9000 },
    'strict-original preserves the signed span (500 - (-1000)) without throwing',
  );
  const hold = (policy) => {
    const session = new MiniGameSession({ id: 1 });
    session.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(session, {
      nativeDryerInput: true, patchPolicy: policy, now: () => 9000, autoStart: false,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      assert.equal(session.patchPolicy, policy, 'controller propagates its policy to the session');
      assert.equal(session.nativeWallClock, true, 'native dryer input marks the wall clock');
      session.holding = { index: 0, startMs: 10000 };
      assert.doesNotThrow(() => session.updateHeat(9000), 'backward hold span never throws');
      return session.heat[0];
    } finally {
      ctl.destroy();
    }
  };
  assert.equal(hold(pair.patched), 0, 'patched hold stays at zero heat');
  assert.equal(hold(pair.strict), 0, 'strict-original hold stays at zero heat');
}

test('Wave 4 minigame lane: ROP1-B70/B83 dryer wall clock diverges patched vs strict-original', () => {
  const pair = makePolicies();
  checkDryerWallClock(pair);
  assertOnlyPatched(pair, ['ROP1-B70', 'ROP1-B83']);
});

/** Set the host snapshot/screen/halt triple the chrome sync reads. */
function setChromeSnap(host, wait, mapId) {
  host.state.screen.screen = 'game';
  host.state.session.halt = null;
  host.state.session.lastSnap = { error: null, wait, queue: [], mapId };
}

/** chrome-frame.js (P1-G03): a generic notice issued outside room idle (or
 *  before a settled map change) clears when syncChrome returns to idle,
 *  while halt, active-notebook, and active-quicksave notices survive. */
function checkGenericNoticeClear(pair) {
  const statusEl = { textContent: '' };
  withHost(pair.patched, { dom: { status: statusEl } }, (host) => {
    const sync = () => host.api.syncChrome();
    setChromeSnap(host, 'dialogue', 105);
    host.api.showNotice('전체화면을 사용할 수 없습니다.', null);
    assert.equal(statusEl.textContent, '전체화면을 사용할 수 없습니다.');
    setChromeSnap(host, null, 105);
    sync();
    assert.equal(statusEl.textContent, '', 'generic notice clears on return to room idle');
    // Issued while idle: survives same-map idle, clears after a map change.
    host.api.showNotice('stale generic', null);
    sync();
    assert.equal(statusEl.textContent, 'stale generic', 'same-map idle does not retire a fresh notice');
    setChromeSnap(host, null, 106);
    sync();
    assert.equal(statusEl.textContent, '', 'settled map change retires the generic notice');
    // Halt guard: the generic notice survives while a halt is present.
    setChromeSnap(host, 'dialogue', 106);
    host.api.showNotice('generic before halt', null);
    host.state.session.halt = { message: 'halted' };
    setChromeSnap(host, null, 106);
    host.state.session.halt = { message: 'halted' };
    sync();
    assert.equal(statusEl.textContent, 'generic before halt', 'halt presence blocks the generic clear');
    host.state.session.halt = null;
    sync();
    assert.equal(statusEl.textContent, '', 'generic notice clears once the halt is gone and idle returns');
    // Quicksave guard: an active quicksave owner keeps the notice.
    setChromeSnap(host, 'dialogue', 106);
    host.api.showNotice('generic before quicksave', null);
    host.state.quicksave.pendingNativeQuickSave = { token: 1 };
    setChromeSnap(host, null, 106);
    sync();
    assert.equal(statusEl.textContent, 'generic before quicksave', 'active quicksave blocks the generic clear');
    host.state.quicksave.pendingNativeQuickSave = null;
    sync();
    assert.equal(statusEl.textContent, '', 'generic notice clears after the quicksave owner retires');
    // Notebook owner: its own lifecycle (snapshot notice) still governs.
    setChromeSnap(host, null, 106);
    host.api.nativeMenuSnapshot = () => ({ notice: { id: 1 } });
    host.api.showNotice('notebook notice', 'notebook');
    sync();
    assert.equal(statusEl.textContent, 'notebook notice', 'generic clear never touches a notebook notice');
    host.api.nativeMenuSnapshot = () => ({ notice: null });
    sync();
    assert.equal(statusEl.textContent, '', 'notebook notice still clears via its snapshot lifecycle');
  });
}

test('P1-G03 chrome lane: stale generic #status clears at room idle without touching halt/notebook/quicksave', () => {
  checkGenericNoticeClear(makePolicies());
});

/** choice-terminal.js (P1-G05): with no `location.assign`, the exit path
 *  still records `roomofprey.series.last` before falling back locally. */
function checkExitWriteBeforeFallback(pair) {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
  const hadLocation = 'location' in globalThis;
  const hadStorage = 'localStorage' in globalThis;
  const savedLocation = globalThis.location;
  const savedStorage = globalThis.localStorage;
  try {
    globalThis.localStorage = storage;
    globalThis.location = { pathname: '/game' }; // no assign: fallback environment
    withHost(pair.patched, {}, (host) => {
      host.state.screen.screen = 'title';
      host.api.openExitOverlay();
    });
    assert.equal(data.get('roomofprey.series.last'), '1', 'writeLastGame runs before the assign check');
  } finally {
    if (hadLocation) globalThis.location = savedLocation;
    else delete globalThis.location;
    if (hadStorage) globalThis.localStorage = savedStorage;
    else delete globalThis.localStorage;
  }
}

test('P1-G05 exit lane: writeLastGame persists before the location.assign fallback', () => {
  checkExitWriteBeforeFallback(makePolicies());
});
