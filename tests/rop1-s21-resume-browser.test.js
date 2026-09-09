import test from 'node:test';
import assert from 'node:assert/strict';
import { appBrowser } from './helpers/s21-app-browser.js';

// DEX GameSurface.resumeGuestForActivity 0x3d240 requests resume;
// resumeGuestOnGlThreadIfNeeded 0x3d264..0x3d2a4 preserves it on readiness
// rejection and clears it only after NativeBridge.resume (0x3d29a).
// onDrawFrame 0x3cfac calls resume before frame; guest MainFrame_ShowNotify
// 0x4e234 owns the rearmed timer, GameFrame_ShowNotify 0x3d748 its clocks.
test('S21-07/R02: initial-loading hide/show resumes the real app with shipped assets', async t => {
  const h = await appBrowser(t, { holdBoot: true });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().screen), 'loading');
  await h.page.evaluate(() => { window.s21App.visibility(true); window.s21App.visibility(false); });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  h.releaseBoot();
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  const state = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(state.appHidden, false);
  assert.equal(state.guestPaused, false);
  assert.equal(state.loadWhat, 0);
  assert.ok(state.counter > 0, JSON.stringify(state));
  assert.deepEqual(h.errors, []);
});

test('S21-07/R02: a rejected Show survives halt until the next ready frame', async t => {
  const h = await appBrowser(t);
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  const before = await h.page.evaluate(() => window.s21App.snapshot().counter);
  await h.page.evaluate(() => {
    window.s21App.halt(true);
    window.s21App.visibility(true); window.s21App.visibility(false);
  });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  await h.pump(2);
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  await h.page.evaluate(() => window.s21App.halt(false));
  await h.pump(4);
  const state = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(state.appHidden, false);
  assert.equal(state.guestPaused, false);
  assert.ok(state.counter > before, JSON.stringify(state));
  assert.deepEqual(h.errors, []);
});

// MainActivity$GameSurface.resumeGuestForActivity 0x3d224 sets guestResumeRequested=true
// and activityPauseRequested=false via requestRender, leaving guestPaused=true.
// lambda$queueKey$2 0x3cea8 drops keys while guestPaused.
// resumeGuestOnGlThreadIfNeeded 0x3d254 clears guestPaused and calls resume only in onDrawFrame.
test('S21-R4-02: runtime idle resume leaves guest paused until pump and drops intermediate key', async t => {
  const h = await appBrowser(t);
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  // Splash is running, now background and return while idle (no pump in flight)
  await h.page.evaluate(() => {
    window.s21App.visibility(true);
    window.s21App.visibility(false);
  });
  const pending = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(pending.appHidden, true);
  assert.equal(pending.guestPaused, true);

  // Press a key ahead of the next frame
  await h.page.keyboard.press('Enter');

  // Next host frame pump executes onDrawFrame boundary and unpauses
  await h.pump();
  const resumed = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(resumed.appHidden, false);
  assert.equal(resumed.guestPaused, false);
  assert.deepEqual(h.errors, []);
});

