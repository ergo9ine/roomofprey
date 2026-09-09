/** GAME-PACK 4 (RoP4) mobile dialogue/select registry pins (no browser).
 *
 *  Owns ONLY this file. Pins the three phone-profile dialogue/select cases
 *  the mobile job added to tests/headless/rop4-mobile.mjs — ids, titles,
 *  tags, layer, the full phone context profile, and the ordinary fallback
 *  budget (no declared timeoutMs, exactly like the four earlier mobile
 *  cases) — plus the module-wide mobile invariants, so a case that forgets
 *  the mobile tag or weakens its context fails fast here without launching
 *  Chromium. Never runs a game route, never touches product source.
 *
 *  What these cases now claim (dialogue-tap advance landed — see
 *  .analysis/rop4/spec-mobile/dialogue-tap-advance.md): a canvas tap while
 *  `wait === 'dialogue'` advances through the `onRoP4CanvasTap` dialogue
 *  branch (OK-advance `@0x85874`, host-owned page turns, whole-string
 *  `advanceDialogue` on the last page). Still unproven by touch: answering
 *  a select wait — `onRoP4CanvasTap` owns no select branch and the committed
 *  select layout carries no bar rects, so select-answer-by-touch stays out.
 *  These pins must keep failing if anyone re-titles a case into the quick
 *  filter or drops the touch profile.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { MOBILE_CONTEXT_OPTIONS, cases as rop4MobileCases } from './headless/rop4-mobile.mjs';

const NEW_IDS = [
  'rop4-mobile-dialogue-read',
  'rop4-mobile-dialogue-multipage',
  'rop4-mobile-select-timer-hold',
];

const byId = (id) => rop4MobileCases.find((c) => c.id === id);

test('rop4 mobile dialogue/select twins: the phone lane holds its exact ids and titles', () => {
  // Twenty now: the M1 phone lane (0dbb9945b) added eleven touch cases
  // between canvas-tap and the dialogue/select twins. The old note said
  // "nine" and kept saying it after the lane grew -- a count and a sentence
  // that disagree is how a pin starts lying.
  assert.equal(rop4MobileCases.length, 20, 'fifteen controls/M1 cases, three dialogue/select, audio-bgm, save-continue');
  assert.deepEqual(rop4MobileCases.map((c) => c.id), [
    'rop4-mobile-boot-fit',
    'rop4-mobile-menu-touch',
    'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap',
    'rop4-mobile-tap-lane',
    'rop4-mobile-select-touch',
    'rop4-mobile-route-touch',
    'rop4-mobile-item-popup-touch',
    'rop4-mobile-system-menu',
    'rop4-mobile-options',
    'rop4-mobile-ending-prompt',
    'rop4-mobile-countdown',
    'rop4-mobile-gallery',
    'rop4-mobile-battle',
    'rop4-mobile-qte',
    ...NEW_IDS,
    // Landed by a job that died without a transcript; its files were good.
    'rop4-mobile-audio-bgm',
    'rop4-mobile-save-continue',
  ]);
  // The title says "canvas caption pixels" and THIS test only pins the id and
  // title — the pixel claim is the browser case's, not this file's. A paint
  // coverage audit scored this row as pixel-covered off the name alone, which is
  // exactly the id-is-not-coverage trap. Pinning the title verbatim keeps the
  // claim visible; it does not make this a paint assertion.
  assert.equal(byId('rop4-mobile-dialogue-read').title,
    'Game pack 4 mobile: scene-53 entry line held on the phone with byte-exact CP949 caption, layout pages and canvas caption pixels');
  assert.equal(byId('rop4-mobile-dialogue-multipage').title,
    'Game pack 4 mobile: scene-53 two-page line reached on the phone with the pause page boundary pinned');
  assert.equal(byId('rop4-mobile-select-timer-hold').title,
    'Game pack 4 mobile: scene-60 10s select left untouched on the phone never starts its clock and never answers, then answers on demand');
});

test('rop4 mobile dialogue/select twins: browser-live touch cases on the fallback budget', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assert.equal(typeof c.run, 'function', `${id}: runnable`);
    assert.equal(c.timeoutMs, undefined, `${id}: ordinary fallback budget, no declared timeoutMs`);
  }
  assert.deepEqual(byId('rop4-mobile-dialogue-read').tags, ['mobile', 'touch', 'dialogue', 'text', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-dialogue-multipage').tags, ['mobile', 'touch', 'dialogue', 'paging', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-select-timer-hold').tags, ['mobile', 'touch', 'select', 'timer', 'choice', 'rop4', 'game4']);
  for (const id of NEW_IDS) {
    const haystack = `${byId(id).id} ${byId(id).title} ${byId(id).tags.join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `${id}: stays out of the quick filter`);
  }
});

test('rop4 mobile dialogue/select twins: full phone profile, never a weakened context', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.isMobile, true, `${id}: isMobile flag`);
    assert.equal(c.contextOptions.hasTouch, true, `${id}: hasTouch (touchscreen taps need it)`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${id}: UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${id}: UA names Mobile`);
  }
  assert.deepEqual(MOBILE_CONTEXT_OPTIONS.viewport, { width: 390, height: 844 }, 'shared profile stays 390x844');
});

test('rop4 mobile module: every case keeps the mobile tag and the full phone profile', () => {
  for (const c of rop4MobileCases) {
    assert.ok((c.tags ?? []).includes('mobile'), `${c.id}: tagged mobile`);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${c.id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${c.id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.hasTouch, true, `${c.id}: mobile hasTouch`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${c.id}: mobile UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${c.id}: mobile UA names Mobile`);
  }
});
