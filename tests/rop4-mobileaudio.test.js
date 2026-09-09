/** GAME-PACK 4 (RoP4) mobile audio/save registry pins (no browser).
 *
 *  Owns ONLY this file. Pins the two phone-profile audio/save cases the
 *  mobile job added to tests/headless/rop4-mobile.mjs — ids, titles, tags,
 *  layer, the full phone context profile, and the ordinary fallback budget
 *  (no declared timeoutMs, exactly like the seven earlier mobile cases) —
 *  plus the module-wide mobile invariants, so a case that forgets the mobile
 *  tag or weakens its context fails fast here without launching Chromium.
 *  Never runs a game route, never touches product source.
 *
 *  What these cases claim: scene-163 entry BGM 6 produces sound through a
 *  live element (staged asset, full gain, loop wrap) with the SFX tail
 *  staged and voiced, backgrounding leaves pack-4 elements untouched
 *  (described, never decided); save by touch + reload + Continue resumes
 *  scene 163 with drift none and a lane-identical checkpoint. These pins
 *  must keep failing if anyone re-titles a case into the quick filter or
 *  drops the touch profile.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { MOBILE_CONTEXT_OPTIONS, cases as rop4MobileCases } from './headless/rop4-mobile.mjs';

const NEW_IDS = [
  'rop4-mobile-audio-bgm',
  'rop4-mobile-save-continue',
];

const byId = (id) => rop4MobileCases.find((c) => c.id === id);

test('rop4 mobile audio/save twins: two cases land with exact ids and titles', () => {
  // Twenty now: the M1 phone lane (0dbb9945b) added eleven touch cases
  // between canvas-tap and dialogue-read; this pin kept saying nine.
  assert.equal(rop4MobileCases.length, 20, 'eighteen earlier cases plus two audio/save cases');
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
    'rop4-mobile-dialogue-read',
    'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold',
    ...NEW_IDS,
  ]);
  assert.equal(byId('rop4-mobile-audio-bgm').title,
    'Game pack 4 mobile: scene-163 entry BGM 6 plays audibly on the phone with the staged asset, full gain and loop wrap, SFX tail staged and voiced');
  assert.equal(byId('rop4-mobile-save-continue').title,
    'Game pack 4 mobile: save by touch, reload and Continue resumes scene 163 with drift none');
});

test('rop4 mobile audio/save twins: browser-live touch cases on the fallback budget', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assert.equal(typeof c.run, 'function', `${id}: runnable`);
    assert.equal(c.timeoutMs, undefined, `${id}: ordinary fallback budget, no declared timeoutMs`);
  }
  assert.deepEqual(byId('rop4-mobile-audio-bgm').tags, ['mobile', 'touch', 'audio', 'bgm', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-save-continue').tags, ['mobile', 'touch', 'save', 'continue', 'rop4', 'game4']);
  for (const id of NEW_IDS) {
    const haystack = `${byId(id).id} ${byId(id).title} ${byId(id).tags.join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `${id}: stays out of the quick filter`);
  }
});

test('rop4 mobile audio/save twins: full phone profile, never a weakened context', () => {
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
