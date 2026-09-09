// Controlled actual app functions and actual menu receipt producer.
// This does not execute the APK or claim pixel/physical-timer parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(resolve(import.meta.dirname, '../src/app.js'), 'utf8');
const actual = extractHostFunctions(source, ['quitMenuSave', 'ensureSavingCommit',
  'processNativeQuitSaveRender', 'renderGame', 'composeMenuFrame', 'commitMenuComposition',
  'commitSecondaryRenderPoint']).source;
const noop = () => {};
function fixture(pack = 1) {
  const nativeMenu = createNativeMenu(); nativeMenu.open(4);
  const logs = { writes: [], paints: [], notices: [] }, sleepers = [];
  const control = { failPaint: false, failWrite: false, busy: false, beforeCommit: null };
  let now = 1000;
  const snap = { mapId: 0, wait: null, error: null, skipping: false };
  const session = { gamePack: { id: pack }, snapshot: () => ({ ...snap }), nativeCursorInput: false,
    hasPendingNativeWaitAck: () => false,
    didRender: () => { throw new Error('Quit Render must not advance VM'); } };
  const c = vm.createContext({ console: { error: noop }, session, nativeMenu, request: 7,
    screen: 'game', paused: false, mg: null, halt: null, GAME_PACK: { id: pack },
    minimapController: { isOpen: () => false },
    secondary: { kind: 'quit', owner: {} }, quitSaveGen: 0, pendingNativeQuitSave: null,
    playtimeMs: 359999001, fingerprint: 'unit', QUICK_SLOT: 'quick', localStorage: {},
    timerRun: { running: false }, Date: { now: () => now },
    sleepMs: () => new Promise(resolve => sleepers.push(resolve)),
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null, lastGeometry: null,
    lastSnap: session.snapshot(), gameFrame: 8, quickSaveState: null, pendingActions: [],
    gate: { isCurrent: token => token === c.request },
    canSaveAt: () => ({ ok: true }), menuUiText: (_id, fallback) => fallback,
    pauseTimer: noop, syncChrome: noop, requestMenuPaint: noop, timerRemainingMs: () => 0,
    mapTitleText: () => 'unit room', notify: message => logs.notices.push(message),
    saveGame: (_storage, _slot, savedSession, options) => {
      logs.writes.push({ savedSession, options, frame: c.gameFrame, livePlaytime: c.playtimeMs });
      if (control.failWrite) throw new Error('controlled I/O failure');
    },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    buildSceneState: () => ({ map: null, face: null, timer: null, placedAdvances: [] }),
    nativeMenuArtAvailable: () => true, syncChoiceOwner: () => null, INSPECT: false,
    paintOwner: { busy: () => control.busy,
      begin: () => { if (control.busy) return false; control.busy = true; return true; },
      isOwner: token => token === c.request && control.busy,
      finish: () => { control.busy = false; } },
    renderer: { render: async () => ({ status: 'painted' }), present: noop },
    preflightMenuComposition: async (_token, menu) => ({ status: 'ready', prepared: {
      epoch: menu.epoch, rev: menu.rev, tab: menu.tab, acquireGen: 0, acquireHead: null,
      secondary: c.secondary, notice: { text: menu.notice }, ops: {}, assets: {}, texts: {},
    } }),
    paintNativeMenu: () => {
      if (control.beforeCommit) control.beforeCommit();
      if (control.failPaint) throw new Error('controlled paint failure');
    },
    paintCommonNotice: (_renderer, notice) => logs.paints.push({ text: notice.text, frame: c.gameFrame }),
    stampMenuPaintIdentity: noop,
  });
  vm.runInContext(actual, c);
  return { c, logs, control, session, nativeMenu, snap, sleepers,
    start: () => c.quitMenuSave(),
    async frame(scheduled = true) {
      if (scheduled) c.gameFrame++;
      await c.renderGame(c.request, null, scheduled);
    },
    wake: () => { assert.equal(sleepers.length, 1); sleepers.shift()(); },
    timeout: () => { now += 2100; assert.equal(sleepers.length, 1); sleepers.shift()(); },
  };
}

test('Pack1 callback3 / first scheduled Render2 / next Render1 writes once using actual paint receipt', async () => {
  const h = fixture(), pending = h.start();
  assert.equal(h.c.pendingNativeQuitSave.phase, 3); assert.equal(h.logs.writes.length, 0);
  await h.frame(false); assert.equal(h.c.pendingNativeQuitSave.phase, 3);
  await h.frame();
  assert.equal(h.c.pendingNativeQuitSave.phase, 2); assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.menuPaintIdentity.seq, 1, 'actual commitMenuComposition stamped the receipt');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.equal(h.logs.paints[0].text, '저장 중');
  h.wake(); await pending;
  assert.equal(h.logs.writes.length, 0, 'same-Render async receipt completion never writes');
  await h.frame(false); assert.equal(h.logs.writes.length, 0);
  await h.frame();
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].frame, 10);
  assert.equal(h.logs.writes[0].livePlaytime, 359999000);
  assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
  assert.equal(h.c.pendingNativeQuitSave, null);
  await h.frame(); assert.equal(h.logs.writes.length, 1);
});

test('Pack1 next Render can commit before watchdog wakes; retired waiter cannot acknowledge DONE', async () => {
  const h = fixture(), pending = h.start(); await h.frame(); await h.frame();
  assert.equal(h.logs.writes.length, 1); h.wake(); await pending;
  assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
});

test('repeat save callback and busy/non-scheduled paints do not consume native save phase', async () => {
  const h = fixture(), pending = h.start(), owner = h.c.pendingNativeQuitSave;
  await h.start(); assert.equal(h.c.pendingNativeQuitSave, owner);
  h.control.busy = true; await h.frame(); assert.equal(owner.phase, 3);
  h.control.busy = false; await h.frame(false); assert.equal(owner.phase, 3);
  await h.frame(); h.wake(); await pending; await h.frame();
  assert.equal(h.logs.writes.length, 1);
});

test('failed SAVING paint creates no receipt; two-second watchdog preserves RAM and storage', async () => {
  const h = fixture(), pending = h.start(); h.control.failPaint = true;
  await h.frame(); await h.frame();
  assert.equal(h.c.menuPaintIdentity.seq, 0); assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.playtimeMs, 359999001); h.timeout(); await pending;
  assert.equal(h.c.pendingNativeQuitSave, null);
  assert.equal(h.logs.writes.length, 0); assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  assert.ok(h.logs.notices.some(x => x.includes('저장 화면을 표시하지 못했습니다')));
});

test('failed first paint followed by successful saving paint still waits for a later scheduled Render', async () => {
  const h = fixture(), pending = h.start(); h.control.failPaint = true; await h.frame();
  h.control.failPaint = false; await h.frame();
  assert.equal(h.logs.writes.length, 0); assert.equal(h.c.menuPaintIdentity.seq, 1);
  h.wake(); await pending; await h.frame(); assert.equal(h.logs.writes.length, 1);
});

for (const [name, change] of [
  ['request', h => { h.c.request++; }],
  ['generation', h => { h.c.quitSaveGen++; }],
  ['session', h => { h.c.session = { ...h.session }; }],
  ['Quit owner', h => { h.c.secondary = { kind: 'quit', owner: {} }; }],
  ['epoch', h => { h.nativeMenu.close(); h.nativeMenu.open(4); }],
  ['revision', h => h.nativeMenu.showNotice('replacement', 'leaf', 'general', 80)],
  ['map', h => { h.snap.mapId = 1; }],
  ['timer', h => { h.c.timerRun = { running: false }; }],
]) test(`stale ${name} cannot write or let the old watchdog alter its replacement`, async () => {
  const h = fixture(), pending = h.start(); await h.frame(); change(h);
  const before = h.nativeMenu.snapshot();
  h.c.processNativeQuitSaveRender(h.c.request); h.wake(); await pending;
  assert.equal(h.logs.writes.length, 0); assert.equal(h.c.playtimeMs, 359999001);
  assert.deepEqual(h.nativeMenu.snapshot(), before);
});

test('storage failure caps RAM before I/O, consumes once, and cannot show false DONE', async () => {
  const h = fixture(), pending = h.start(); await h.frame(); h.wake(); await pending;
  h.control.failWrite = true; await h.frame(); await h.frame();
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].livePlaytime, 359999000);
  assert.equal(h.c.playtimeMs, 359999000); assert.equal(h.c.pendingNativeQuitSave, null);
  assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  assert.ok(h.logs.notices.some(x => x.includes('controlled I/O failure')));
});

test('other pack retains async receipt-driven save without a second scheduled Render or cap', async () => {
  const h = fixture(2), pending = h.start();
  assert.equal(h.c.pendingNativeQuitSave, null); await h.frame();
  assert.equal(h.logs.writes.length, 0); h.wake(); await pending;
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].frame, 9);
  assert.equal(h.logs.writes[0].livePlaytime, 359999001);
});
