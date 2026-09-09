/** Focused probes for per-case browser context emulation (no browser).
 *
 * Ownership: runner context-options integration. Covers only the pure
 * validator/merger (`resolveContextOptions`) and the listing flag
 * (`isMobileCase`) exported by scripts/qa-headless.mjs, plus the registry
 * shape of the mobile case. Never launches a browser, never runs a game
 * route, never touches product source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONTEXT_OPTIONS,
  isMobileCase,
  loadCases,
  resolveContextOptions,
} from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';
import { cases as rop4MobileCases } from './headless/rop4-mobile.mjs';
import { cases as rop5MobileCases } from './headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from './headless/rop6-mobile.mjs';
// The registry under test is the tracked cases.mjs plus the lane-owned
// pack-4 phone-profile module (isolated runner module, same schema).

test('defaults resolve to the desktop viewport with no extra keys', () => {
  assert.deepEqual(DEFAULT_CONTEXT_OPTIONS, { viewport: { width: 1280, height: 800 } });
  for (const meta of [undefined, null, {}, { id: 'x' }]) {
    assert.deepEqual(resolveContextOptions(meta), { viewport: { width: 1280, height: 800 } });
  }
  const resolved = resolveContextOptions({});
  assert.notEqual(resolved.viewport, DEFAULT_CONTEXT_OPTIONS.viewport, 'viewport is deep-copied, never shared');
  resolved.viewport.width = 1;
  assert.equal(DEFAULT_CONTEXT_OPTIONS.viewport.width, 1280, 'resolving never mutates the defaults');
});

test('allowlisted keys merge over the defaults', () => {
  const merged = resolveContextOptions({
    contextOptions: {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Mobile Safari/537.36',
      locale: 'ko-KR',
      colorScheme: 'dark',
      reducedMotion: 'reduce',
    },
  });
  assert.deepEqual(merged, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Mobile Safari/537.36',
    locale: 'ko-KR',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const partial = resolveContextOptions({ contextOptions: { hasTouch: true } });
  assert.deepEqual(partial, { viewport: { width: 1280, height: 800 }, hasTouch: true });
  const viewportOnly = resolveContextOptions({ contextOptions: { viewport: { width: 390, height: 844 } } });
  assert.deepEqual(viewportOnly, { viewport: { width: 390, height: 844 } });
});

test('unknown keys reject', () => {
  for (const contextOptions of [
    { geolocation: { latitude: 1, longitude: 2 } },
    { permissions: ['camera'] },
    { storageState: 'state.json' },
    { viewport: { width: 390, height: 844 }, proxy: { server: 'x' } },
  ]) {
    assert.throws(() => resolveContextOptions({ contextOptions }), /unknown key/, `rejects ${JSON.stringify(contextOptions)}`);
  }
});

test('wrong shapes reject', () => {
  const bad = [
    null,
    [],
    'mobile',
    true,
    42,
    { viewport: null },
    { viewport: { width: 390 } },
    { viewport: { width: 390, height: 844, extra: 1 } },
    { viewport: { width: 390.5, height: 844 } },
    { viewport: { width: 0, height: 844 } },
    { viewport: { width: '390', height: 844 } },
    { deviceScaleFactor: 0 },
    { deviceScaleFactor: -1 },
    { deviceScaleFactor: Number.NaN },
    { deviceScaleFactor: '3' },
    { isMobile: 'yes' },
    { isMobile: 1 },
    { hasTouch: 'yes' },
    { userAgent: '' },
    { userAgent: 42 },
    { locale: '' },
    { colorScheme: 'blue' },
    { colorScheme: '' },
    { reducedMotion: true },
    { reducedMotion: 'no-preference-please' },
  ];
  for (const contextOptions of bad) {
    assert.throws(() => resolveContextOptions({ contextOptions }), Error, `rejects ${JSON.stringify(contextOptions)}`);
  }
});

test('isMobile listing flag marks only the mobile cases', () => {
  assert.equal(isMobileCase({ contextOptions: { isMobile: true } }), true);
  assert.equal(isMobileCase({ contextOptions: { isMobile: false } }), false);
  assert.equal(isMobileCase({ contextOptions: { viewport: { width: 390, height: 844 } } }), false);
  assert.equal(isMobileCase({}), false);
  assert.equal(isMobileCase(null), false);
  assert.equal(isMobileCase(undefined), false);
  const mobile = [...cases, ...rop4MobileCases, ...rop5MobileCases, ...rop6MobileCases].filter(isMobileCase).map((c) => c.id);
  // The cases.mjs mobile ids (RoP1/RoP2/RoP3 phone proofs + any short-lived
  // probe-* case another lane lands) churn out-of-lane, so they are folded from
  // the loaded registry rather than pinned by name here; only this lane's mobile
  // ids are hand-enumerated. Compared as sets, so lane-module order is free.
  const expectedMobile = [
    ...cases.filter(isMobileCase).map((c) => c.id),
    ...rop4MobileCases.filter(isMobileCase).map((c) => c.id),
    // P5 phone lane (browser-live only; runtime-seam cases carry no profile).
    'rop5-mobile-boot-fit',
    'rop5-mobile-title-touch',
    'rop5-mobile-scene-touch',
    'rop5-mobile-save-reload',
    'rop5-mobile-gameover-touch',
    'rop5-mobile-worldmap-cross',
    // P6 phone lane (render-fixture only; the choice-vm runtime-seam carries no
    // profile). All twenty-six spread the 390x844 / dsf 3 / touch /
    // Android-Mobile UA profile from rop6-mobile.mjs MOBILE_CONTEXT_OPTIONS
    // (P6-AP round: + episode-start, ingamemenu-close, talent-finger = 13 -> 16;
    // P6-AX: episode-start replaced by episode-ladder + mainmenu-continue = 16 -> 17;
    // P6-AX router round: + surface-router = 17 -> 18;
    // P6-AX §12: + screenrate-firstrun = 18 -> 19;
    // P6-AX §15: + backlog, hud, inven, mission = 19 -> 23;
    // P6-AX round 10: + side-unlock = 23 -> 24;
    // step b fold-in: + costume-buy, inven-drag = 24 -> 26).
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
  assert.deepEqual([...mobile].sort(), [...expectedMobile].sort());
  // Property half (the frozen list above cannot see these failures):
  // (a) every case tagged for a mobile surface carries the flag, so a NEW
  // mobile case that forgets contextOptions fails here even though the
  // frozen list stays green. Exception: a runtime-seam case rides no profile BY
  // DESIGN (contextOptions undefined, guarded in tests/mobile-parity.test.js).
  // Pack-5's seam cases stayed untagged so the scan never saw them; pack 6's
  // one seam case (rop6-mobile-choice-vm) carries the 'mobile' tag, so the seam
  // is exempted by layer here rather than by an absent tag.
  for (const c of [...cases, ...rop4MobileCases, ...rop5MobileCases, ...rop6MobileCases]) {
    if ((c.tags ?? []).includes('mobile') && c.layer !== 'runtime-seam') {
      assert.equal(isMobileCase(c), true, `${c.id}: tagged mobile but missing the isMobile context flag`);
    }
  }
  // (b) every flagged case declares the FULL phone profile, so a case that
  // silently weakens its context (drops hasTouch, the UA, the viewport)
  // short of full dropout still fails.
  // The pins below are the STANDARD 390x844 / dsf 3 / Android-Mobile profile. Cases that probe a layout the standard phone cannot show
  // declare a different phone ON PURPOSE: the series chooser's front-door cases (portrait 390x844 at dsf 2, the 568x320 short landscape)
  // and the pack-4 collection phone twins (844x390 landscape, the shell's own orientation). Each alternate is pinned EXACTLY (viewport,
  // dsf, isMobile, hasTouch, UA expectation), so one of them silently weakening its context still fails like a standard case would.
  const ANDROID_UA = (u) => String(u ?? '').includes('Android') && String(u ?? '').includes('Mobile');
  const ALTERNATE_PHONES = {
    'series-select-portrait-click': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ua: false },
    'series-select-short-viewports': { viewport: { width: 568, height: 320 }, deviceScaleFactor: 2, ua: false },
    'series-select-invalid-game': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ua: false },
    'rop4-collection-ingame-phone': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, ua: true },
    'rop4-collection-title-phone': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, ua: true },
  };
  const flagged = [...cases, ...rop4MobileCases, ...rop5MobileCases, ...rop6MobileCases].filter(isMobileCase);
  assert.deepEqual(Object.keys(ALTERNATE_PHONES).filter((id) => !flagged.some((c) => c.id === id)), [], 'every alternate-phone entry names a flagged case');
  for (const c of flagged) {
    const o = c.contextOptions ?? {};
    const alt = ALTERNATE_PHONES[c.id];
    if (alt) {
      assert.deepEqual(o.viewport, alt.viewport, `${c.id}: alternate phone viewport`);
      assert.equal(o.deviceScaleFactor, alt.deviceScaleFactor, `${c.id}: alternate phone deviceScaleFactor`);
      assert.equal(o.isMobile, true, `${c.id}: alternate phone isMobile`);
      assert.equal(o.hasTouch, true, `${c.id}: alternate phone hasTouch`);
      if (alt.ua) assert.ok(ANDROID_UA(o.userAgent), `${c.id}: alternate phone UA names Android Mobile`);
      continue;
    }
    assert.deepEqual(o.viewport, { width: 390, height: 844 }, `${c.id}: mobile viewport`);
    assert.equal(o.deviceScaleFactor, 3, `${c.id}: mobile deviceScaleFactor`);
    assert.equal(o.hasTouch, true, `${c.id}: mobile hasTouch`);
    assert.ok(String(o.userAgent ?? '').includes('Android'), `${c.id}: mobile UA names Android`);
    assert.ok(String(o.userAgent ?? '').includes('Mobile'), `${c.id}: mobile UA names Mobile`);
  }
});

test('registry mobile case declares valid emulation accepted by the runner', async () => {
  const { cases: loaded, schemaErrors } = await loadCases();
  assert.deepEqual(schemaErrors, []);
  const entry = loaded.find((c) => c.id === 'mobile-touch-first-room');
  assert.ok(entry, 'mobile case loads without schema errors');
  assert.deepEqual(resolveContextOptions(entry), {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: entry.contextOptions.userAgent,
  });
  assert.ok(entry.contextOptions.userAgent.includes('Android'), 'mobile UA names Android');
  assert.ok(entry.contextOptions.userAgent.includes('Mobile'), 'mobile UA names Mobile');
});
