import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';

// QuitMenu_Select0x5b980..9e4, ProcessSave0x5b8e8..924 and
// HideNotify0x4e294: state3 survives any wall-clock dwell without Render.
test('S21-31: a suspended Quit save resumes its two Render passes after2100ms', async () => {
  let now = 1000, noticeKind = null, writes = 0;
  const c = hostContext(['quitMenuSave', 'ensureSavingCommit', 'processNativeQuitSaveRender'], {
    secondary: { kind: 'quit', owner: {} }, request: 1, screen: 'game', halt: null,
    paused: false, mg: null, session: { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17 }) },
    timerRun: {}, QUICK_SLOT: 'xk', quitSaveGen: 0, pendingNativeQuitSave: null,
    menuPaintIdentity: { epoch: 1, rev: 2, seq: 0 }, playtimeMs: 0,
    canSaveAt: () => ({ ok: true }), pauseTimer() {}, menuUiText: id => String(id),
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 2, noticeKind }),
      showNotice(_text, _return, kind) { noticeKind = kind; }, ackNotice() { noticeKind = null; } },
    gate: { isCurrent: () => true }, syncChrome() {}, requestMenuPaint() {},
    notify() {}, lastPanelSig: null, Date: { now: () => now },
    sleepMs: async ms => { now += ms; }, localStorage: {}, fingerprint: '',
    saveGame() { writes += 1; }, timerRemainingMs: () => 60000, mapTitleText: () => '',
  });
  await c.quitMenuSave(); now += 2100;
  assert.equal(c.pendingNativeQuitSave?.phase, 3, 'wall time cannot retire a valid Render owner');
  assert.equal(writes, 0);
  c.processNativeQuitSaveRender(1); assert.equal(c.pendingNativeQuitSave.phase, 2);
  c.menuPaintIdentity.seq += 1;
  c.processNativeQuitSaveRender(1);
  assert.equal(writes, 1); assert.equal(noticeKind, 'save-done');
  c.processNativeQuitSaveRender(1); assert.equal(writes, 1);
});
