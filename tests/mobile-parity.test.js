/** Mobile parity pins: which phone-profile cases exist per pack (no browser).
 *
 * Ownership: mobile parity job. Static registry asserts only — case ids, tags
 * and contextOptions on the imported case DEFINITIONS. Never asserts on
 * another file's source text, never launches a browser, never touches product
 * source or any existing lane file. Backs `.analysis/mobile/parity-matrix.md`:
 * if a pack gains/loses a phone case, or a desktop-only gap pin gets mobilised,
 * this file fails loudly instead of letting the matrix go stale.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { cases } from './headless/cases.mjs';
import { cases as rop4MobileCases } from './headless/rop4-mobile.mjs';
import { cases as rop4ControlsCases } from './headless/rop4-controls.mjs';
import { cases as rop5MobileCases } from './headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from './headless/rop6-mobile.mjs';

const byId = (list, id) => list.find((c) => c.id === id);

/** The full phone profile every mobile case must ride (packs 2/3 parity). */
function assertFullPhoneProfile(c) {
  assert.deepEqual(
    c.contextOptions.viewport, { width: 390, height: 844 },
    `${c.id}: phone viewport`,
  );
  assert.equal(c.contextOptions.deviceScaleFactor, 3, `${c.id}: dsf`);
  assert.equal(c.contextOptions.isMobile, true, `${c.id}: isMobile flag`);
  assert.equal(c.contextOptions.hasTouch, true, `${c.id}: hasTouch`);
  const ua = String(c.contextOptions.userAgent ?? '');
  assert.ok(ua.includes('Android') && ua.includes('Mobile'), `${c.id}: phone UA`);
  assert.ok(c.tags.includes('mobile'), `${c.id}: mobile tag`);
  // NOTE: no touch-tag requirement. rop3-world-tap-door-transition and
  // rop3-world-tap-edge-cross ride the full phone profile with mobile-only
  // tags; the frozen isMobile pin likewise guards flag-only, never touch.
}

test('pack 4: twenty phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {  const ids = [
    'rop4-mobile-boot-fit',
    'rop4-mobile-menu-touch',
    'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap',
    'rop4-mobile-dialogue-read',
    'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold',
    'rop4-mobile-audio-bgm',
    'rop4-mobile-save-continue',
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
  ];
  assert.equal(rop4MobileCases.length, 20, 'rop4-mobile.mjs holds twenty cases (nine + the eleven M1 touch surfaces, 2026-09-22)');
  for (const id of ids) {
    const c = byId(rop4MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
});

test('pack 4: four controls case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop4-controls-save-touch',
    'rop4-controls-ingame-menu-touch',
    'rop4-controls-ingame-skip-touch',
    'rop4-inventoryframe-open-touch',
  ];
  // Four now: the inventory frame landed and brought its own lane case. This
  // count moving UP means a pack-4 surface was served; moving DOWN would mean
  // one stopped being proven by touch.
  assert.equal(rop4ControlsCases.length, 4, 'rop4-controls.mjs holds four cases');
  for (const id of ids) {
    const c = byId(rop4ControlsCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
});

test('pack 1 has phone coverage: two phone-profile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  for (const id of ['mobile-touch-first-room', 'mobile-softkey-menu-skip']) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('pack 2 phone case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop2-mobile-softkey-menu-skip',
    'rop2-normal-touch-first-room',
    'rop2-save-continue-run',
    'rop2-minigame-touch-success',
    'rop2-world-tap-object-event',
    'rop2-world-tap-door-transition',
    'rop2-world-tap-banner-gate',
    'rop2-world-tap-edge-cross',
    'rop2-native-menu-leaves',
    'rop2-acquisition-popup',
  ];
  for (const id of ids) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('pack 3 phone case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop3-mobile-touch-newgame',
    'rop3-mobile-softkey-menu-skip',
    'rop3-world-tap-object-event',
    'rop3-world-tap-banner-gate',
    'rop3-world-tap-door-transition',
    'rop3-world-tap-edge-cross',
  ];
  for (const id of ids) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('known split: phone profile without the mobile tag (frozen-pin shape)', () => {
  // These run on the phone profile but carry no mobile tag, so a tag-based
  // listing misses them while the isMobile pin catches them. Pin the split.
  for (const id of [
    'rop2-collection-hub',
    'rop3-minigame-slot7-reached',
    'rop3-minigame-slot0-gate-live',
  ]) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions?.isMobile, true, `${id}: phone flag set`);
    assert.ok(!c.tags.includes('mobile'), `${id}: still untagged`);
  }
});

test('desktop-only gap pins: no phone profile where the matrix claims gaps', () => {
  // If any of these gains a phone profile, the matrix gap cells go stale and
  // this test fails on purpose. All verified desktop-only today.
  const desktopOnly = [
    'rop2-title-audio-bgm', // pack-2 BGM: adapter intent, no phone case
    'rop3-title-bgm', // pack-3 BGM: no phone case
    'rop3-save-continue-inventory', // pack-3 save: keyboard-only
    'rop2-select-choice', // pack-2 select: no phone timer hold
    'rop2-credits-roll', // pack-2 credits: no phone roll-skip
    'rop3-dialogue-glyphs', // pack-3 dialogue text: no phone content
    'save-reload-idle', // pack-1 save: no phone save
  ];
  for (const id of desktopOnly) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions, undefined, `${id}: desktop-only today`);
  }
});

test('pack 5: six phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop5-mobile-boot-fit',
    'rop5-mobile-title-touch',
    'rop5-mobile-scene-touch',
    'rop5-mobile-save-reload',
    'rop5-mobile-gameover-touch',
    'rop5-mobile-worldmap-cross',
  ];
  assert.equal(
    rop5MobileCases.filter((c) => c.contextOptions?.isMobile).length, 6,
    'six pack-5 phone cases (the seam cases ride no profile)',
  );
  for (const id of ids) {
    const c = byId(rop5MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
  // The seam cases (no contextOptions by design): the choice-origin gap pin,
  // the settled choice placement answered by finger, the form router
  // enter/leave proof, the touch-save round trip, the finger-pageable
  // collection (P5-AC), the options-volume -> audio round trip (P5-AC), the
  // three investigation screens of P5-BC (inquiry / subs / insight), the
  // two popup variants of P5-CC (op204 char popup / op71 printpopup), and the
  // host-side frame teardown of P5-DC (router.closeForm / vmClose).
  for (const id of [
    'rop5-mobile-choice-touch-gap',
    'rop5-mobile-choice-touch',
    'rop5-mobile-router-touch',
    'rop5-mobile-save-touch',
    'rop5-mobile-collection-touch',
    'rop5-mobile-options-volume-audio',
    'rop5-mobile-inquiry-touch',
    'rop5-mobile-subs-touch',
    'rop5-mobile-insight-touch',
    'rop5-mobile-popup-char-touch',
    'rop5-mobile-printpopup-touch',
    'rop5-mobile-inquiry-host-close',
    'rop5-mobile-worldmap-cross-seam',
  ]) {
    const c = byId(rop5MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'runtime-seam', `${id} is a seam pin`);
    assert.equal(c.contextOptions, undefined, `${id} rides no phone profile`);
  }
  assert.equal(rop5MobileCases.length, 19, 'rop5-mobile.mjs holds nineteen cases (six phone + thirteen seam; the game-over popup and the world-map crossing pair added across rounds)');
});

test('pack 6: twenty-six phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop6-mobile-talk-touch',
    'rop6-mobile-choice-touch',
    'rop6-mobile-talent-touch',
    'rop6-mobile-costume-touch',
    'rop6-mobile-menu-touch',
    'rop6-mobile-qte-touch',
    'rop6-mobile-minigame-keypad-touch',
    'rop6-mobile-episode-touch',
    'rop6-mobile-menu-forms-touch',
    'rop6-mobile-talent-join-touch',
    'rop6-mobile-keypad-join-touch',
    'rop6-mobile-field-tap',
    'rop6-mobile-costume-catalog-touch',
    'rop6-mobile-episode-ladder-touch',
    'rop6-mobile-mainmenu-continue-touch',
    'rop6-mobile-ingamemenu-close-touch',
    'rop6-mobile-talent-finger-touch',
    'rop6-mobile-surface-router-touch',
    'rop6-mobile-screenrate-firstrun-touch',
    'rop6-mobile-backlog-touch',
    'rop6-mobile-hud-touch',
    'rop6-mobile-inven-touch',
    'rop6-mobile-mission-touch',
    'rop6-mobile-side-unlock-touch',
    'rop6-mobile-costume-buy-touch',
    'rop6-mobile-inven-drag-touch',
  ];
  assert.equal(
    rop6MobileCases.filter((c) => c.contextOptions?.isMobile).length, 26,
    'twenty-six pack-6 phone cases (the choice-vm seam rides no profile; P6-AM added the costume catalogue tap, P6-AP added episode-start + ingamemenu-close + talent-finger, P6-AX replaced episode-start with episode-ladder + mainmenu-continue, then added the surface router, then the screenrate first-run, then backlog + hud + inven + mission, then the round-10 side unlock, then the step-b fold-in costume-buy + inven-drag)',
  );
  for (const id of ids) {
    const c = byId(rop6MobileCases, id);
    assert.ok(c, `${id} present`);
    // pack 6 names its in-page touch lane 'render-fixture' (the real
    // src/ui/rop6 session runs inside the page); pack 5 called the same shape
    // 'browser-live'. Assert the shape, not the pack-5 string.
    assert.equal(c.layer, 'render-fixture', `${id}: render-fixture`);
    assertFullPhoneProfile(c);
  }
  // The one seam case (no contextOptions by design): the choice-vm, driving
  // real block 3010 to publish branch 11/12 by a row tap and refusing a bad
  // index without closing the select. NOTE pack 6's seam case carries the
  // 'mobile' tag (unlike pack 5's, which stayed untagged), so the tag-based
  // property scan in qa-headless-context-options exempts runtime-seam cases;
  // the seam contract here is contextOptions undefined + layer runtime-seam.
  for (const id of ['rop6-mobile-choice-vm']) {
    const c = byId(rop6MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'runtime-seam', `${id} is a seam pin`);
    assert.equal(c.contextOptions, undefined, `${id} rides no phone profile`);
  }
  assert.equal(rop6MobileCases.length, 27, 'rop6-mobile.mjs holds twenty-seven cases (twenty-six phone-profile render-fixture + one runtime-seam choice-vm; P6-AX §15: + backlog, hud, inven, mission; round 10: + side-unlock; step b fold-in: + costume-buy, inven-drag)');
});
