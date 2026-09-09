/** Fresh-restart acknowledgement boundary: seams + whole-helper doubles.
 *
 * Covers the repaired `restartFreshFromTitleMain` in
 * `tests/headless/routes.mjs` — the SINGLE implementation under test.
 * Pure tests pin the owner-aware classifier; whole-helper tests execute
 * the ACTUAL exported helper against a UI contract double (no browser)
 * for both real branches, the r1 stale-inspector repro shape, and
 * hidden/mismatched notices. A stale inspector pre with a still-owned
 * title fails closed; hidden/retired owners never authorize an ack.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFreshRestartState,
  isUsableFreshDeleteNotice,
  restartFreshFromTitleMain,
} from './headless/routes.mjs';

// --- Pure classifier controls (plain observations, no browser) ---

test('empty-origin control: parsed session with released ownership is a session', () => {
  assert.equal(
    classifyFreshRestartState({ controls: [], sessionLive: true, noticeVisible: false }),
    'session',
  );
  assert.equal(
    classifyFreshRestartState({ controls: null, sessionLive: true, noticeVisible: false }),
    'session',
  );
  assert.equal(isUsableFreshDeleteNotice({ present: false }), false);
});

test('represented-checkpoint control: owned notice with no session is a notice', () => {
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-delete-ok'],
      sessionLive: false,
      noticeVisible: true,
    }),
    'notice',
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: 240, height: 400 }),
    true,
  );
});

test('missing-notice negative: fresh menu with neither session nor notice is not terminal', () => {
  // The driver fails closed here (neither session nor notice); it never
  // swallows this as success and never force-clicks a missing control.
  assert.equal(
    classifyFreshRestartState({ controls: ['fresh-0', 'fresh-1'], sessionLive: false, noticeVisible: false }),
    'fresh-menu',
  );
  assert.equal(
    classifyFreshRestartState({ controls: ['main-0'], sessionLive: false, noticeVisible: false }),
    'unknown',
  );
});

test('stale-notice negatives: hidden/disabled/zero-rect controls are unusable', () => {
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: true, hidden: false, width: 240, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: true, width: 240, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: 0, height: 400 }),
    false,
  );
  assert.equal(
    isUsableFreshDeleteNotice({ present: true, disabled: false, hidden: false, width: NaN, height: 400 }),
    false,
  );
  assert.equal(isUsableFreshDeleteNotice(null), false);
});

test('stale/conflict/mismatch negatives fail closed instead of succeeding', () => {
  // Stale live flag with a still-owned fresh menu is never a session.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: true,
      noticeVisible: false,
    }),
    'stale',
  );
  // A stale non-session pre (receipt markup) with an owned title is stale.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: false,
      noticeVisible: false,
      stalePre: true,
    }),
    'stale',
  );
  // A live flag while the owned notice holds the staged run is a
  // conflict, never an ackable notice and never a session.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-delete-ok'],
      sessionLive: true,
      noticeVisible: true,
    }),
    'conflict',
  );
  // A usable rect without the current notice owner never authorizes ack.
  assert.equal(
    classifyFreshRestartState({
      controls: ['fresh-0', 'fresh-1', 'cancel'],
      sessionLive: false,
      noticeVisible: true,
    }),
    'mismatch',
  );
});

// --- Whole-helper UI contract double (models the native title owner) ---

const NOTICE_RECT = { x: 460, y: 12, width: 360, height: 600 };
const VIEW_CONTROLS = {
  main: ['main-0', 'main-1', 'main-2', 'main-3', 'main-4'],
  new: ['new-0', 'new-1', 'cancel'],
  fresh: ['fresh-0', 'fresh-1', 'cancel'],
  notice: ['fresh-delete-ok'],
  game: [],
};

function makeTitleDouble({ checkpoint, stalePreText = null, noticeMode = 'owned', stuckFresh = false } = {}) {
  const events = [];
  const clicks = [];
  const mouseClicks = [];
  const st = { view: 'main', freshSelected: false, session: null, acks: 0 };
  const controls = () => [...(VIEW_CONTROLS[st.view === 'notice-hidden' ? 'fresh' : st.view] ?? [])];
  const noticeObs = () => {
    const base = { present: false, disabled: false, hidden: false, width: 0, height: 0, x: 0, y: 0 };
    if (st.view === 'notice' && noticeMode === 'owned') {
      return { present: true, disabled: false, hidden: false, ...NOTICE_RECT };
    }
    if (st.view === 'notice' && noticeMode === 'hidden') {
      return { present: true, disabled: false, hidden: true, ...NOTICE_RECT };
    }
    if (noticeMode === 'mismatched' && (st.view === 'fresh' || st.view === 'notice')) {
      // Usable rect with no current notice owner: never ackable.
      return { present: true, disabled: false, hidden: false, ...NOTICE_RECT };
    }
    return base;
  };
  const preText = () => {
    if (st.session) return JSON.stringify({ mapId: 105, wait: 'dialogue', funcId: 1, pc: 0 });
    return stalePreText;
  };
  const page = {
    async evaluate(fn) {
      const seam = fn?.seam;
      if (seam === 'fresh-title-controls') return controls();
      if (seam === 'fresh-restart-state') {
        const text = preText();
        let snapOk = false;
        let snapMapId = null;
        const prePresent = text !== null && text !== undefined;
        if (prePresent) {
          try {
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object' && Number.isFinite(parsed.mapId)) {
              snapOk = true;
              snapMapId = parsed.mapId;
            }
          } catch { /* stale markup: never live */ }
        }
        return { controls: controls(), snapOk, snapMapId, prePresent, notice: noticeObs() };
      }
      if (seam === 'fresh-ack-point') {
        const n = noticeObs();
        if (!isUsableFreshDeleteNotice(n)) return null;
        return { x: n.x + n.width / 2, y: n.y + n.height / 2, w: n.width, h: n.height };
      }
      if (seam === 'fresh-status') return st.session ? '이야기를 재생 중입니다.' : '타이틀 화면입니다.';
      throw new Error(`contract double: unexpected evaluate seam ${String(seam)}`);
    },
    async click(selector) {
      const m = String(selector).match(/data-control="([^"]+)"/);
      if (!m) throw new Error(`contract double: unexpected selector ${selector}`);
      const id = m[1];
      clicks.push(id);
      if (id === 'title-any') { st.view = 'main'; return; }
      if (id === 'main-0') { st.view = 'new'; return; }
      if (id === 'new-0') { st.view = 'fresh'; st.freshSelected = false; return; }
      if (id === 'fresh-0') {
        if (!st.freshSelected) { st.freshSelected = true; return; }
        if (stuckFresh) return; // first tap only selected; confirm never advances
        if (checkpoint) { st.view = noticeMode === 'mismatched' ? 'fresh' : 'notice'; return; }
        st.session = { mapId: 105 };
        st.view = 'game';
        return;
      }
      if (id === 'fresh-delete-ok') throw new Error('contract double: helper must ack via mouse, never control click');
      // cancel / fresh-1 / new-1: inert for this boundary.
    },
    mouse: {
      async click(x, y) {
        mouseClicks.push({ x, y });
        if (st.view === 'notice' && noticeMode === 'owned'
          && x >= NOTICE_RECT.x && x <= NOTICE_RECT.x + NOTICE_RECT.width
          && y >= NOTICE_RECT.y && y <= NOTICE_RECT.y + NOTICE_RECT.height) {
          st.acks += 1;
          st.session = { mapId: 105 };
          st.view = 'game';
          return;
        }
        throw new Error(`contract double: stray physical click at ${x},${y} in view ${st.view}`);
      },
    },
    async waitForTimeout() { /* contract double: no sleeps */ },
  };
  const ctx = { page, record: (e) => { events.push(e); } };
  return {
    ctx, events, clicks, mouseClicks, st,
    routes: (name) => events.filter((e) => e.route === name),
  };
}

test('whole helper: empty-origin publishes a parsed session with no ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: false });
  await restartFreshFromTitleMain(dbl.ctx, { label: 'empty' });
  assert.ok(dbl.st.session && dbl.st.session.mapId === 105, 'actual session created');
  assert.equal(dbl.st.acks, 0, 'empty origin needs no acknowledgement');
  assert.deepEqual(dbl.mouseClicks, [], 'no physical click on the fast path');
  assert.ok(dbl.routes('empty-empty-origin-no-notice').length >= 1, 'empty-origin path recorded');
  assert.equal(dbl.routes('empty-fresh-delete-ack').length, 0, 'no ack recorded');
  assert.deepEqual(dbl.clicks, ['main-0', 'new-0', 'fresh-0', 'fresh-0'], 'select-then-confirm taps only');
});

test('whole helper: represented checkpoint stages notice, then exactly one physical ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'owned' });
  await restartFreshFromTitleMain(dbl.ctx, { label: 'staged' });
  assert.ok(dbl.st.session && dbl.st.session.mapId === 105, 'staged run published after ack');
  assert.equal(dbl.st.acks, 1, 'exactly one NEW trusted acknowledgement');
  assert.deepEqual(dbl.mouseClicks, [{ x: 640, y: 312 }], 'one physical click at the rect center');
  assert.ok(!dbl.clicks.includes('fresh-delete-ok'), 'never re-clicks the held fresh control');
  const observed = dbl.routes('staged-fresh-confirm-observed');
  assert.ok(observed.some((e) => e.sessionLive === false && e.noticeVisible === true),
    'no-session-before-ack observed on the notice');
  assert.equal(dbl.routes('staged-fresh-delete-notice').length, 1, 'notice recorded once');
  assert.equal(dbl.routes('staged-fresh-delete-ack').length, 1, 'ack recorded once');
});

test('whole helper: stale inspector with current fresh owner fails without session', async () => {
  // Exact r1 repro shape: owner stays fresh, an old session pre lingers,
  // the first fresh-0 only selects. Previously accepted as success with
  // actualSessionCreated=false; now it must fail closed.
  const dbl = makeTitleDouble({
    checkpoint: false,
    stuckFresh: true,
    stalePreText: JSON.stringify({ mapId: 0, wait: 'dialogue', funcId: 9, pc: 3 }),
  });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'stale-inspector-negative' }),
    /genuine parsed session/,
    'stale snapshot with owned title fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session invented from the stale pre');
  assert.equal(dbl.st.acks, 0, 'no acknowledgement on the stale path');
  assert.equal(dbl.routes('stale-inspector-negative-empty-origin-no-notice').length, 0, 'no false success recorded');
  assert.equal(dbl.routes('stale-inspector-negative-fresh-delete-ack').length, 0, 'no ack recorded');
});

test('whole helper: hidden notice never authorizes an ack', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'hidden', stuckFresh: true });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'hidden-notice-negative' }),
    /genuine parsed session/,
    'hidden notice fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session without a usable owned notice');
  assert.equal(dbl.st.acks, 0, 'hidden control never acked');
  assert.deepEqual(dbl.mouseClicks, [], 'no physical click at a hidden control');
});

test('whole helper: mismatched notice rect without current owner fails', async () => {
  const dbl = makeTitleDouble({ checkpoint: true, noticeMode: 'mismatched' });
  await assert.rejects(
    restartFreshFromTitleMain(dbl.ctx, { label: 'mismatch-negative' }),
    /genuine parsed session/,
    'owner mismatch fails for the intended behavioral reason',
  );
  assert.equal(dbl.st.session, null, 'no session published off-owner');
  assert.equal(dbl.st.acks, 0, 'mismatched rect never acked');
});
