// Consolidated unit suite (8 source files): tests/unit/platform/platform-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { checkInvariants, hashSnapshot, mulberry32, stableStringify } from '../../../scripts/qa-fuzz.mjs';
import { applyStorageBudget, captureContextStorage, DEFAULT_CASE_TIMEOUT_MS, DEFAULT_CONTEXT_OPTIONS, effectiveCaseTimeoutMs, isMobileCase, loadCases, parseArgs, resolveContextOptions, selectOriginStorage, STORAGE_SNAPSHOT_BUDGET } from '../../../scripts/qa-headless.mjs';
import { computeHeadlessOuterMs, effectiveBudgetMs, loadHeadlessPlan, PRESETS, STAGE_TIMEOUTS, stageCommand } from '../../../scripts/qa-maintain.mjs';
import { resolveRelative } from '../../../scripts/qa-static.mjs';
import { handleSaveApi, SAVE_API_LIMITS } from '../../../server/save-api.js';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, ROP3_PACK } from '../../../src/game/registry.js';
import { CONDITION_WIDTHS, FUNCTION_WIDTHS } from '../../../src/platform/classic/script.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { cameraForCenter, screenToWorld, VIEWPORT, viewportGeometry, worldToScreen } from '../../../src/platform/classic/viewport.js';
import { applyEndingUnlock, canStartNewCycle, createProfile, DEFAULT_OPTIONS, ENDING_IDS, isEndingUnlocked, loadProfile, mergeProfile, NEW_CYCLE_ENDING, normalizeProfile, PROFILE_FORMAT, PROFILE_KEY as __imp_0_PROFILE_KEY, PROFILE_VERSION, storeProfile, unlockedEndingIds, unlockEnding } from '../../../src/storage/profile.js';
import { cases } from '../../headless/cases.mjs';
import { ROP2_FAST_ENDINGS } from '../../headless/rop2-fast-routes-data.mjs';
import { cases as rop4MobileCases } from '../../headless/rop4-mobile.mjs';
import { cases as rop5MobileCases } from '../../headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from '../../headless/rop6-mobile.mjs';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/profile.test.js ---
await __suiteDescribe("profile", async () => {
  const PROFILE_KEY = __imp_0_PROFILE_KEY;
/** Independent persistent profile: options, ending bank, new-cycle gate. */

const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

test('fresh profile holds defaults and a cleared bank', () => {
  const profile = createProfile();
  assert.equal(profile.format, PROFILE_FORMAT);
  assert.equal(profile.version, PROFILE_VERSION);
  assert.deepEqual([...profile.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(unlockedEndingIds(profile), []);
  assert.equal(canStartNewCycle(profile), false);
  assert.equal(ENDING_IDS.length, 18);
  assert.equal(NEW_CYCLE_ENDING, 1);
});

test('LSB-first bit packing across the 3-byte bank', () => {
  const profile = createProfile();
  assert.equal(unlockEnding(profile, 0), true);
  assert.equal(unlockEnding(profile, 0), false); // already set: no rewrite
  assert.equal(unlockEnding(profile, 8), true);
  assert.equal(unlockEnding(profile, 17), true);
  assert.deepEqual(profile.endings, [1, 1, 2]);
  assert.deepEqual(unlockedEndingIds(profile), [0, 8, 17]);
  assert.ok(isEndingUnlocked(profile, 17));
  assert.ok(!isEndingUnlocked(profile, 16));
  assert.throws(() => isEndingUnlocked(profile, 24), RangeError);
  assert.throws(() => isEndingUnlocked(profile, -1), RangeError);
});

test('unlock persists immediately and survives older run data', () => {
  const storage = memStorage();
  assert.deepEqual(loadProfile(storage).endings, [0, 0, 0]); // absent -> defaults
  const first = applyEndingUnlock(storage, 1);
  assert.equal(first.unlocked, true);
  assert.ok(canStartNewCycle(loadProfile(storage)));
  const second = applyEndingUnlock(storage, 1);
  assert.equal(second.unlocked, false); // immediate re-read: already set
  // An older run payload never relocks: merge unions bits, keeps options.
  const older = {
    format: PROFILE_FORMAT,
    version: PROFILE_VERSION,
    options: [9, 9, 9, 9, 9],
    endings: [0b100, 0, 0],
  };
  const merged = mergeProfile(loadProfile(storage), older);
  assert.deepEqual(unlockedEndingIds(merged).sort((a, b) => a - b), [1, 2]);
  storeProfile(storage, merged);
  assert.ok(canStartNewCycle(loadProfile(storage)));
  // Low-level bit API spans the full 24-bit bank: id 18 is a valid
  // reserved bit (no content row), only out-of-bank ids reject.
  assert.equal(applyEndingUnlock(storage, 18).unlocked, true);
  assert.throws(() => applyEndingUnlock(storage, 24), RangeError);
  assert.throws(() => applyEndingUnlock(storage, -1), RangeError);
});

test('reserved bank bits persist in storage but never enumerate as content', () => {
  const profile = createProfile();
  assert.equal(unlockEnding(profile, 20), true); // reserved bit, no catalog row
  assert.deepEqual(profile.endings, [0, 0, 16]);
  assert.deepEqual(unlockedEndingIds(profile), []); // not content: not shown
  assert.ok(isEndingUnlocked(profile, 20)); // low-level read still sees it
  const storage = memStorage();
  storeProfile(storage, profile);
  const reloaded = loadProfile(storage);
  assert.deepEqual(reloaded.endings, [0, 0, 16]); // preserved across round-trip
  assert.deepEqual(unlockedEndingIds(reloaded), []);
});

test('stored profile validates format, version, and key', () => {
  const storage = memStorage();
  storeProfile(storage, createProfile());
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));
  // Move-back-means line: native OptionMenu_ReadFile 0x5b3f0 on read failure
  // calls OptionMenu_FirstSetting 0x5b370 and immediately rewrites OptionMenu_SaveFile 0x5b0bc.
  // The port previously threw on bad format/version and left the profile unhealed.
  // If loadProfile ever throws /bad format/ or /incompatible version/ on corrupt data,
  // profile self-healing regressed.
  storage.setItem(PROFILE_KEY, JSON.stringify({ format: 'other', version: 1, options: [0, 0, 0, 0, 0], endings: [0, 0, 0] }));
  const healed1 = loadProfile(storage);
  assert.deepEqual([...healed1.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(healed1.endings, [0, 0, 0]);
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));

  storage.setItem(PROFILE_KEY, JSON.stringify({ format: PROFILE_FORMAT, version: 999, options: [0, 0, 0, 0, 0], endings: [0, 0, 0] }));
  const healed2 = loadProfile(storage);
  assert.deepEqual([...healed2.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(healed2.endings, [0, 0, 0]);
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));
  assert.throws(() => normalizeProfile(null), TypeError);
  assert.throws(() => storeProfile(null, createProfile()), TypeError);
});
});

// --- tests/qa-headless-context-options.test.js ---
await __suiteDescribe("qa-headless-context-options", async () => {
/** Focused probes for per-case browser context emulation (no browser).
 *
 * Ownership: runner context-options integration. Covers only the pure
 * validator/merger (`resolveContextOptions`) and the listing flag
 * (`isMobileCase`) exported by scripts/qa-headless.mjs, plus the registry
 * shape of the mobile case. Never launches a browser, never runs a game
 * route, never touches product source.
 */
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
});

// --- tests/qa-long-budgets.test.js ---
await __suiteDescribe("qa-long-budgets", async () => {
/** Focused orchestration probes for long-case run budgets (no browser).
 *
 * Ownership: runner/maintenance budget integration. Covers only deterministic
 * command-planning arithmetic: per-case effective budgets, maintenance argv
 * planning, and the finite outer headless stage bound. Never launches a
 * browser, never runs a game route, never touches product source.
 */
/** The fast-lane case set is NOT 0..29 and must not be hardcoded as such. All
 *  thirty endings now derive — ending 19 came back in `4451216`, ending 9 in
 *  `2e7397a`, ending 16 in `d310fb3` — so the fast embeds legitimately carry
 *  30. Deriving the ids from the embed keeps this test pinned to what actually
 *  ships while still failing loudly if a case silently disappears: the count
 *  below is asserted against the embed, not a literal. */

const byId = (id) => cases.find((c) => c.id === id);

/** The quick tier runs every selected case at the 120s fallback, with ONE
 *  pinned exception: rop3-boot-first-room declares 240s because the native
 *  pack-3 opening alone is >= 70.9 s of NATIVE time (1305 self-paced frames
 *  + 112 drained text boxes at 50 ms, see its timeoutMs comment) — 120s left
 *  no browser margin. Any other quick case drifting off 120s still fails. */
const QUICK_DECLARED = Object.freeze({ 'rop3-boot-first-room': 240_000 });
const quickBudgetOk = (b) => b.runBudgetMs === (QUICK_DECLARED[b.id] ?? 120_000);

test('long cases declare validated default run budgets; all metadata valid', () => {
  assert.equal(byId('first-chapter-minigame0').timeoutMs, 900_000);
  assert.equal(byId('fresh-ending1-native').timeoutMs, 1_800_000);
  assert.equal(byId('fresh-chain-ending2-native').timeoutMs, 2_100_000);
  assert.equal(byId('fresh-ending0-timeout-native').timeoutMs, 1_800_000);
  assert.equal(byId('fresh-ending8-timeout-native').timeoutMs, 1_800_000);
  assert.equal(byId('fresh-chain-ending3-native').timeoutMs, 2_100_000);
  assert.equal(byId('fresh-chain-ending4-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending6-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending7-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending9-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending10-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending5-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending12-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending11-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending16-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending13-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending14-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending15-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending17-native').timeoutMs, 3_600_000);
  for (const c of cases) {
    assert.ok(
      c.timeoutMs === undefined || (Number.isInteger(c.timeoutMs) && c.timeoutMs >= 5000),
      `case ${c.id}: timeoutMs must be an integer >= 5000 when present`,
    );
  }
});

test('runner loads all 209 tracked cases with no schema errors under the new rule', async () => {
  // (the name keeps its historical count; the pin below is 245 = 218 + the 27 pack-2 ending
  // canvas cases fresh-chain-rop2-ending0..26 added by fd787ac3e)
  const { cases: loaded, schemaErrors } = await loadCases();
  assert.deepEqual(schemaErrors, []);
  // 208 tracked: 202 (below) + the concurrent sibling lane's cases.mjs +6,
  // now in the tree (pack-1/pack-2 registry additions).
  // 217 tracked: 209 + the four front-door chooser cases (series-select-portrait-click /
  // -landscape-keys / -short-viewports / -invalid-game: the bare URL lists 검은방 1-6) + the four
  // pack-4 collection-screen cases (rop4-collection-title / -ingame, each desktop + phone:
  // the native CharMenu / ColEnd / notebook frames driven by real input). A move back
  // means the chooser or the collection frames lost their live proof.
  // 245 tracked: 218 + the 27 pack-2 ending canvas cases (fresh-chain-rop2-ending0..26, fd787ac3e).
  // 218 tracked: 217 + rop3-shell2-front-net (P3-SB-19, the front/NetMenu live proof). A move back means that proof was lost.
  // 209 tracked: 208 + rop1-choice-touch-live (P1-CHOICE-TOUCH, 2026-09-28:
  // the production phone canvas-tap choice proof). A move back to 208 means
  // the live choice proof was lost.
  // 202 tracked: 201 (below) + rop4-timed-chapter-countdown (audit H5,
  // 2026-09-22: the live pump hands the wall clock to the VM and a timed
  // chapter counts down on the page).
  // 201 tracked: 198 (below) + the 2026-09-21 evening trio — the pack-1
  // rop1-skip-tap-during-transition freeze regression (6153078) and the two
  // title drawBack cases rop2-title-options-backdrop-live /
  // rop2-title-start-backdrop-live (GameMenu_drawBack repaints the title
  // backdrop under the blend every frame; the _iSlowLineY sweep moves).
  // 198 tracked: the four headless-upgrades pack-2 surface cases
  // (rop2-gameover-script-resume, rop2-quit-to-main-menu, rop2-minigame-timer,
  // rop2-timer-hud-visible), the options-leaf round's rop2-options-leaf-rows,
  // +5 pack-3 phone cases (rop3-keyword-list-open,
  // rop3-item-use-touch, rop3-minigame-clock, rop3-collection-ending-grid,
  // rop3-char-list-taps), and the pack-2 headless-integration round's two
  // (rop2-title-rows, rop2-options-audio-roundtrip), and the pack-1 dryer
  // pixel pair (rop1-dryer-minigame-touch + rop1-dryer-minigame-touch-desktop;
  // the browser proof moved out of the static suite). A move back to 196 means
  // the dryer pair was lost.
  assert.equal(loaded.length, 245);
  // The lane-owned pack-4 phone-profile module rides the same schema (the
  // runner loads it directly via QA_HEADLESS_CASES with no schema errors);
  // the registry under test is the tracked 182 plus these 9.
  for (const c of rop4MobileCases) {
    assert.equal(typeof c.id, 'string');
    assert.equal(typeof c.title, 'string');
    assert.equal(c.layer, 'browser-live');
    assert.ok(Array.isArray(c.tags) && c.tags.includes('mobile'), `${c.id}: mobile tag`);
    assert.equal(typeof c.run, 'function');
    assert.equal(c.timeoutMs, undefined, `${c.id}: ordinary fallback budget, no declared timeoutMs`);
  }
  const all = [...loaded, ...rop4MobileCases, ...rop5MobileCases, ...rop6MobileCases];
  // 211 = 202 tracked + 9 lane-owned pack-4 phone cases. A move back to 210
  // means the H5 countdown case was dropped; 209 one of the 2026-09-21 trio;
  // 206 the pack-2 integration pair or the dryer pair.
  // 222 = 202 tracked + 20 lane-owned pack-4 phone cases (audit M1, 2026-09-22: +11 touch surfaces).
  // 230 = +8 pack-5 lane cases (P5-S four phone-profile + P5-X four runtime-seam,
  // X-touch.md). 232 = +2 pack-5 P5-AC runtime-seam cases (finger-pageable
  // collection + options-volume -> audio). The concurrent sibling lane's
  // cases.mjs +6 (202->208) is now in the tree, reflected in the 208 base.
  // 235 = 232 + 3 pack-5 P5-BC investigation seam cases (inquiry/subs/insight).
  // 237 = 235 + 2 pack-5 P5-CC popup seam cases (popup-char / printpopup
  // by touch, CC-forms.md). 238 = 237 + 1 pack-5 P5-DC host frame-close seam
  // case (router.closeForm / vmClose, DC-forms2.md). 239 = 238 + 1 pack-5
  // P5-FC game-over phone case (the op255 popup answered by a real NO tap,
  // FC-gameover.md). 241 = +2 pack-5 P5-GC world-map crossing (the browser
  // finger tap + its runtime-seam twin, GC-worldmap.md). 247 = 241 + the
  // sibling's cases.mjs +6 now committed in the tree. 261 = 247 + 14 pack-6
  // phone lane cases (P6-AI, 2026-09-24: twelve render-fixture + the choice-vm
  // seam; P6-AM 2026-09-25: + the costume catalogue tap). The pack-6 DESKTOP lane (rop6-cases.mjs) and built-site lane
  // (rop6-pages.mjs) load via QA_HEADLESS_CASES and are NOT in the tracked
  // cases.mjs, exactly like pack 5's desktop lane is not. 264 = 261 + 3 pack-6
  // P6-AP phone cases (episode-start, ingamemenu-close, talent-finger).
  // 265 = 264 - episode-start + episode-ladder + mainmenu-continue (P6-AX
  // 2026-09-27: the fresh-template premise was device-false).
  // 266 = 265 + surface-router (P6-AX router round, 2026-09-28).
  // 267 = 266 + screenrate-firstrun (P6-AX §12, 2026-09-28).
  // 271 = 267 + backlog + hud + inven + mission (P6-AX §15, 2026-09-29).
  // 272 = 271 + rop1-choice-touch-live (P1-CHOICE-TOUCH, 2026-09-28: the
  // tracked cases.mjs grew 208 -> 209 on master while pack 6 grew in its worktree).
  // 273 = 272 + rop6-mobile-side-unlock-touch (P6-AX round 10: the side-story
  // unlock by real finger — Unlock buys task 22 at bridge price 0, Start
  // publishes {epiNum:6, goalIdx:-1}, the loop runs first block 113000).
  // 275 = 273 + rop6-mobile-costume-buy-touch + rop6-mobile-inven-drag-touch
  // (P6-AX round 10 step b fold-in: P6-AM buy at price 0 + P6-CH drag lane).
  // 283 = 275 + the eight tracked cases the series chooser (4) and the pack-4 collection screens (4) added.
  // 245 tracked + 20 pack-4 + 6 pack-5 + 27 pack-6 = 298 (245 tracked = 218 + the 27 pack-2 ending canvas cases fresh-chain-rop2-ending0..26, fd787ac3e; 218 = 217 + rop3-shell2-front-net, P3-SB-19, the front/NetMenu live proof; 6 pack-5 = the remaining browser-live lane after the 13 pure-Node seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js).
  assert.equal(all.length, 298);
  for (const c of rop5MobileCases) {
    assert.equal(typeof c.id, 'string');
    assert.equal(typeof c.title, 'string');
    assert.ok(Array.isArray(c.tags));
    assert.equal(typeof c.run, 'function');
    assert.equal(c.timeoutMs, undefined, `${c.id}: ordinary fallback budget`);
  }
  assert.equal(rop5MobileCases.filter((c) => c.tags.includes('mobile')).length, 6,
    'the six browser-live pack-5 cases carry the mobile tag (boot/title/scene/save + the game-over popup + the world-map crossing tap)');
  // Pack 6 declares its own per-case budgets (90000/120000/180000; the seam
  // rides the fallback), so - unlike pack 5 - timeoutMs is NOT undefined on the
  // phone cases. Guard the shape: string id/title, array tags, function run, and
  // a timeoutMs that is undefined or an integer >= 5000 (the runner rule).
  for (const c of rop6MobileCases) {
    assert.equal(typeof c.id, 'string');
    assert.equal(typeof c.title, 'string');
    assert.ok(Array.isArray(c.tags));
    assert.equal(typeof c.run, 'function');
    assert.ok(
      c.timeoutMs === undefined || (Number.isInteger(c.timeoutMs) && c.timeoutMs >= 5000),
      `${c.id}: timeoutMs undefined or an integer >= 5000`,
    );
  }
  // All twenty-seven rop6-mobile cases carry the 'mobile' tag (twenty-six
  // phone-profile render-fixture + the choice-vm seam); twenty-six ride the
  // isMobile profile (P6-AX §15: + backlog, hud, inven, mission; round 10:
  // + side-unlock; step b fold-in: + costume-buy, inven-drag).
  assert.equal(rop6MobileCases.filter((c) => c.tags.includes('mobile')).length, 27,
    'every rop6-mobile case carries the mobile tag');
  assert.equal(rop6MobileCases.filter((c) => c.contextOptions?.isMobile).length, 26,
    'twenty-six rop6-mobile cases ride the phone profile (the seam rides none)');
  const expectedIds = [
    // The cases.mjs ids belong to another lane and churn - never pin them
    // by name here. Fold them in from the loaded registry, and hand-enumerate
    // only the lane-owned (pack-4 / pack-5 mobile) ids this test must guard.
    ...loaded.map((c) => c.id),
    ...rop4MobileCases.map((c) => c.id),
    ...rop5MobileCases.map((c) => c.id),
    ...rop6MobileCases.map((c) => c.id),
  ];
  // 245 tracked + 20 pack-4 + 6 pack-5 + 27 pack-6 = 298
  // combined (6 pack-5 = the remaining browser-live lane after the 13 pure-Node seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js; 245 = 218 + the 27 pack-2 ending canvas cases fresh-chain-rop2-ending0..26, fd787ac3e;
  // 218 = 217 + rop3-shell2-front-net, P3-SB-19; P6-AX §15: +4; the live pack-1 choice proof: +1 tracked;
  // P6-AX round 10: + side-unlock; step b fold-in: + costume-buy, inven-drag).
  // The pack-6 lane is the rop6-mobile.mjs phone module; the pack-6 desktop
  // and pages lanes stay out (loaded via QA_HEADLESS_CASES, not cases.mjs).
  assert.equal(expectedIds.length, 298);
  assert.deepEqual([...all.map((c) => c.id)].sort(), [...expectedIds].sort());
  // The lane-owned ids are hand-guarded here (cases.mjs ids deliberately are
  // NOT pinned): a rename or a dropped mobile case fails this, never the count.
  assert.ok(expectedIds.includes('rop5-mobile-worldmap-cross'), 'the world-map crossing browser case is registered');
  assert.deepEqual(
    rop5MobileCases.map((c) => c.id),
    [
      'rop5-mobile-boot-fit', 'rop5-mobile-title-touch', 'rop5-mobile-scene-touch',
      'rop5-mobile-save-reload', 'rop5-mobile-gameover-touch', 'rop5-mobile-worldmap-cross',
    ],
    'the pack-5 mobile lane registry, in order',
  );
  assert.ok(expectedIds.includes('rop6-mobile-talk-touch'), 'the pack-6 talk phone case is registered');
  assert.ok(expectedIds.includes('rop6-mobile-field-tap'), 'the pack-6 field-tap phone case is registered');
  assert.ok(expectedIds.includes('rop6-mobile-choice-vm'), 'the pack-6 choice-vm seam case is registered');
  assert.deepEqual(
    rop6MobileCases.map((c) => c.id),
    [
      'rop6-mobile-talk-touch', 'rop6-mobile-choice-touch', 'rop6-mobile-talent-touch',
      'rop6-mobile-choice-vm', 'rop6-mobile-costume-touch', 'rop6-mobile-menu-touch',
      'rop6-mobile-qte-touch', 'rop6-mobile-minigame-keypad-touch', 'rop6-mobile-episode-touch',
      'rop6-mobile-menu-forms-touch', 'rop6-mobile-talent-join-touch', 'rop6-mobile-keypad-join-touch',
      'rop6-mobile-field-tap', 'rop6-mobile-costume-catalog-touch',
      'rop6-mobile-episode-ladder-touch', 'rop6-mobile-mainmenu-continue-touch', 'rop6-mobile-ingamemenu-close-touch', 'rop6-mobile-talent-finger-touch',
      'rop6-mobile-surface-router-touch', 'rop6-mobile-screenrate-firstrun-touch',
      'rop6-mobile-backlog-touch', 'rop6-mobile-hud-touch', 'rop6-mobile-inven-touch', 'rop6-mobile-mission-touch',
      'rop6-mobile-side-unlock-touch',
      'rop6-mobile-costume-buy-touch', 'rop6-mobile-inven-drag-touch',
    ],
    'the pack-6 mobile lane registry, in order (twenty-six render-fixture phone cases + the choice-vm seam at index 3)',
  );
});

test('mobile-touch-first-room participates as an ordinary fallback-budget case inside quick via boot', async () => {
  const mobile = byId('mobile-touch-first-room');
  assert.ok(mobile, 'mobile-touch-first-room case present');
  assert.equal(mobile.layer, 'browser-live');
  assert.equal(mobile.timeoutMs, undefined, 'touch first-room walk uses the ordinary fallback, not a declared long budget');
  assert.deepEqual(mobile.tags, ['mobile', 'touch', 'boot', 'first-room']);
  assert.deepEqual(mobile.contextOptions, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: mobile.contextOptions.userAgent,
  });
  assert.equal(typeof mobile.contextOptions.userAgent, 'string');
  assert.ok(mobile.contextOptions.userAgent.length > 0, 'mobile case declares a UA string');
  const haystack = `${mobile.id} ${mobile.title} ${(mobile.tags || []).join(' ')}`;
  assert.ok(
    new RegExp(PRESETS.quick.sequential[0].filter).test(haystack),
    `quick filter "${PRESETS.quick.sequential[0].filter}" must select the mobile case via boot (got: ${haystack})`,
  );
  const quick = await loadHeadlessPlan({ filter: PRESETS.quick.sequential[0].filter, override: null, fallback: 120_000 });
  assert.ok(quick.budgets.some((b) => b.id === 'mobile-touch-first-room'), 'quick subset includes the mobile case');
  assert.ok(quick.budgets.every(quickBudgetOk), 'quick subset keeps the 120s fallback (sole pinned exception: rop3-boot-first-room 240s)');
  const regression = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  assert.equal(regression.budgets.find((b) => b.id === 'mobile-touch-first-room')?.runBudgetMs, 300_000);
});

test('native-menu-smoke participates as an ordinary fallback-budget case outside quick', async () => {
  const smoke = byId('native-menu-smoke');
  assert.ok(smoke, 'native-menu-smoke case present');
  assert.equal(smoke.layer, 'browser-live');
  assert.equal(smoke.timeoutMs, undefined, 'bounded menu walk uses the ordinary fallback, not a declared long budget');
  const haystack = `${smoke.id} ${smoke.title} ${(smoke.tags || []).join(' ')}`;
  assert.ok(
    !new RegExp(PRESETS.quick.sequential[0].filter).test(haystack),
    `quick filter "${PRESETS.quick.sequential[0].filter}" must not select the bounded menu case (got: ${haystack})`,
  );
  const quick = await loadHeadlessPlan({ filter: PRESETS.quick.sequential[0].filter, override: null, fallback: 120_000 });
  assert.ok(!quick.budgets.some((b) => b.id === 'native-menu-smoke'), 'quick subset excludes the bounded menu case');
  assert.ok(quick.budgets.every(quickBudgetOk), 'quick subset keeps the 120s fallback (sole pinned exception: rop3-boot-first-room 240s)');
  const regression = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  const entry = regression.budgets.find((b) => b.id === 'native-menu-smoke');
  assert.ok(entry, 'regression/release selection includes the bounded menu case');
  assert.equal(entry.runBudgetMs, 300_000, 'bounded menu case runs under the ordinary 300s fallback');
});

test('effective budget: override wins, else declared default, else fallback', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.caseTimeoutMs, null);
  assert.equal(defaults.defaultCaseTimeoutMs, DEFAULT_CASE_TIMEOUT_MS);
  assert.equal(DEFAULT_CASE_TIMEOUT_MS, 120_000);
  assert.equal(effectiveCaseTimeoutMs({}, defaults), 120_000);
  assert.equal(effectiveCaseTimeoutMs({ timeoutMs: 900_000 }, defaults), 900_000);
  assert.equal(effectiveCaseTimeoutMs({ timeoutMs: 1_800_000 }, defaults), 1_800_000);
  const overridden = parseArgs(['--case-timeout-ms', '60000']);
  assert.equal(overridden.caseTimeoutMs, 60_000);
  assert.equal(effectiveCaseTimeoutMs({ timeoutMs: 1_800_000 }, overridden), 60_000);
  assert.equal(effectiveCaseTimeoutMs({}, overridden), 60_000);
  const fallback = parseArgs(['--default-case-timeout-ms', '300000']);
  assert.equal(effectiveCaseTimeoutMs({}, fallback), 300_000);
  assert.equal(effectiveCaseTimeoutMs({ timeoutMs: 900_000 }, fallback), 900_000);
});

test('maintenance presets keep short fallbacks and the full case selection', () => {
  assert.equal(PRESETS.quick.defaultCaseTimeoutMs, 120_000);
  assert.equal(PRESETS.regression.defaultCaseTimeoutMs, 300_000);
  assert.equal(PRESETS.release.defaultCaseTimeoutMs, 300_000);
  assert.equal(PRESETS.quick.sequential[0].filter, 'boot|remount|fixture');
  assert.equal(PRESETS.regression.sequential.at(-1).filter, null);
  assert.equal(PRESETS.release.sequential.at(-1).requireEnding, 'all');
  assert.ok(!('caseTimeoutMs' in PRESETS.regression), 'fallback must not masquerade as a uniform override');
});

test('headless argv carries the fallback by default and the override only when supplied', () => {
  const fallback = { workers: 4, defaultCaseTimeoutMs: 300_000, caseTimeoutMsOverride: null, filter: null, requireEnding: null };
  const plain = stageCommand('headless', fallback);
  assert.ok(plain.argv.includes('--default-case-timeout-ms'));
  assert.equal(plain.argv[plain.argv.indexOf('--default-case-timeout-ms') + 1], '300000');
  assert.ok(!plain.argv.includes('--case-timeout-ms'));
  const over = stageCommand('headless', { ...fallback, caseTimeoutMsOverride: 60_000 });
  assert.equal(over.argv[over.argv.indexOf('--case-timeout-ms') + 1], '60000');
  assert.equal(over.argv[over.argv.indexOf('--default-case-timeout-ms') + 1], '300000');
  const release = stageCommand('headless', { ...fallback, requireEnding: 'all' });
  assert.ok(release.argv.includes('--require-ending'));
  assert.equal(release.argv[release.argv.indexOf('--require-ending') + 1], 'all');
});

test('default regression plan: 247 cases, ordinary 300s, long 900s/1800s/2100s/2400s plus 180s overview/legal-map1 and 600s choice', async () => {
  const plan = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  assert.equal(plan.note, null);
  // 198 tracked (196 plus the pack-1 dryer pixel pair moved out of the static
  // suite; before that the pack-2 headless-integration round added
  // rop2-title-rows + rop2-options-audio-roundtrip on top of the options-leaf
  // round's rop2-options-leaf-rows and the +4 pack-2 / +5 pack-3
  // headless-upgrades surface cases).
  // A move back means a surface proof was removed. 209 = 208 + the live
  // pack-1 choice proof (rop1-choice-touch-live); 208 was 202 (198 + the
  // 2026-09-21 trio + the H5 countdown case) + the concurrent sibling's
  // cases.mjs +6 now in the tree. Re-pin this whenever cases.mjs (NOT this
  // lane) changes count.
  // 245 tracked: 218 + the 27 pack-2 ending canvas cases (fresh-chain-rop2-ending0..26, fd787ac3e).
  // 218 tracked: 217 + rop3-shell2-front-net (P3-SB-19, the front/NetMenu live proof). A move back means that proof was lost.
  assert.equal(plan.budgets.length, 245);
  // The phone-profile lane module declares no timeoutMs, so each of its
  // cases rides the 300s regression fallback exactly like the pack-4 block.
  const combined = [
    ...plan.budgets,
    ...rop4MobileCases.map((c) => ({ id: c.id, runBudgetMs: 300_000 })),
    ...rop5MobileCases.map((c) => ({ id: c.id, runBudgetMs: 300_000 })),
    // Pack 6 declares a per-case timeoutMs, which WINS over the 300s regression
    // fallback (effectiveCaseTimeoutMs: override > declared > fallback). Fold the
    // declared value, else the seam's fallback - never a flattened 300s.
    ...rop6MobileCases.map((c) => ({ id: c.id, runBudgetMs: c.timeoutMs ?? 300_000 })),
  ];
  // 245 tracked + 20 pack-4 + 6 pack-5 + 27 pack-6 = 298 (245 tracked = 218 + the 27 pack-2 ending canvas cases fresh-chain-rop2-ending0..26, fd787ac3e;
  // 218 = 217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + 4 chooser + 4 pack-4 collection; 6 pack-5 = the remaining browser-live lane after the 13 pure-Node seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js)
  // (275 = 209 tracked + the same lanes) (P6-AX §15: +4;
  // the live pack-1 choice proof: +1 tracked; P6-AX round 10: + side-unlock;
  // step b fold-in: + costume-buy, inven-drag).
  // (247 before the pack-6 phone lane [P6-AI]; 241 before the world-map pair, etc.)
  assert.equal(combined.length, 298);
  const budget = Object.fromEntries(combined.map((b) => [b.id, b.runBudgetMs]));
  assert.equal(budget['first-chapter-minigame0'], 900_000);
  assert.equal(budget['fresh-ending1-native'], 1_800_000);
  assert.equal(budget['fresh-chain-ending2-native'], 2_100_000);
  assert.equal(budget['fresh-ending0-timeout-native'], 1_800_000);
  assert.equal(budget['fresh-ending8-timeout-native'], 1_800_000);
  assert.equal(budget['fresh-chain-ending3-native'], 2_100_000);
  assert.equal(budget['fresh-chain-ending4-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending6-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending7-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending9-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending10-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending5-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending12-native'], 3_600_000);
  assert.equal(budget['fresh-chain-ending11-native'], 2_400_000);
  assert.equal(budget['fresh-chain-ending16-native'], 3_600_000);
  assert.equal(budget['fresh-chain-ending13-native'], 3_600_000);
  assert.equal(budget['fresh-chain-ending14-native'], 3_600_000);
  assert.equal(budget['fresh-chain-ending15-native'], 3_600_000);
  assert.equal(budget['fresh-chain-ending17-native'], 3_600_000);
  assert.equal(budget['native-overview-lifecycle'], 180_000);
  assert.equal(budget['native-choice-menu'], 600_000);
  assert.equal(budget['rop1-choice-touch'], 600_000);
  assert.equal(budget['rop1-choice-touch-live'], 600_000);
  assert.equal(budget['fresh-chain-rop2-nav'], 600_000);
  assert.equal(budget['fresh-chain-rop2-hubopen'], 600_000);
  assert.equal(budget['rop2-native-disassemble-menu'], 600_000);
  assert.equal(budget['rop2-native-menu-content-leaves'], 300_000);
  assert.equal(budget['rop2-credits-roll'], 300_000);
  assert.equal(budget['rop2-collection-hub'], 300_000);
  assert.equal(budget['legal-map1-combine-map2'], 180_000);
  for (const id of ['fresh-chain-rop2-ending21-native', 'fresh-chain-rop2-ending22-native', 'fresh-chain-rop2-ending24-native', 'fresh-chain-rop2-ending25-native', 'fresh-chain-rop2-ending26-native', 'fresh-chain-rop2-ending27-native']) {
    assert.equal(budget[id], 600_000, id);
  }
  // G6/G7 fast full-playthrough cases: one per FROZEN route (30 — every ending
  // derives; 9/16/19 were the last to land), 600s boot-slack budget each.
  assert.equal(Object.keys(budget).filter((k) => k.startsWith('fresh-chain-rop2-fast-ending')).length, ROP2_FAST_ENDINGS.length);
  for (const id of ROP2_FAST_ENDINGS) {
    assert.equal(budget[`fresh-chain-rop2-fast-ending${id}`], 600_000, `fast ending ${id} budget`);
  }
  // Pack-3 registry: every rop3-* case carries an exact pinned budget under the
  // 300s regression fallback (declared timeoutMs wins, else the 300s fallback).
  // rop3-boot-first-room rides the loop above no longer (prefix exclusion), so
  // it is pinned here too; the size check keeps a future rop3 case from
  // slipping past without an exact entry.
  const rop3Want = {
    'rop3-boot-first-room': 240_000, // declared: native opening >= 70.9 s
    'rop3-boot-title-native': 300_000,
    'rop3-newgame-first-room': 240_000, // declared: player-walked opening (SB-07 mfix A-02)
    'rop3-vm-opening-idle': 240_000,
    'rop3-first-room-sprites': 240_000,
    'rop3-dialogue-glyphs': 300_000,
    'rop3-title-bgm': 300_000,
    'rop3-mobile-touch-newgame': 240_000, // declared: player-walked touch opening (SB-07 mfix A-02)
    'rop3-mobile-softkey-menu-skip': 300_000,
    'rop3-save-continue-inventory': 300_000,
    'rop3-world-tap-object-event': 300_000,
    'rop3-world-tap-banner-gate': 300_000,
    'rop3-world-tap-door-transition': 180_000,
    'rop3-world-tap-edge-cross': 180_000,
    'rop3-shell-hud-six-zones': 240_000,
    'rop3-shell-credits-wait': 300_000,
    'rop3-shell2-menu-tabs-paper': 240_000,
    'rop3-shell2-menu-leaves': 240_000,
    'rop3-shell2-hud-leaves': 240_000,
    'rop3-shell2-collection': 240_000,
    'rop3-shell2-front-net': 240_000, // declared: front/NetMenu live proof (P3-SB-19)
    'rop3-shell2-gameover-art': 300_000,
    'rop3-shell2-pump-resync': 180_000,
    'rop3-surface-title-main-start': 240_000,
    'rop3-minigame-corpus-scan': 180_000,
    'rop3-minigame-slot7-reached': 240_000,
    'rop3-minigame-slot7-played': 240_000,
    'rop3-battle-lifecycle': 180_000,
    'rop3-minigame-slot0-gate-live': 240_000,
    'rop3-minigame-blockers': 240_000,
    // Headless-upgrades pack-3 phone cases (each declares its own 240s budget,
    // which wins over the 300s regression fallback).
    'rop3-keyword-list-open': 240_000,
    'rop3-item-use-touch': 240_000,
    'rop3-minigame-clock': 240_000,
    'rop3-collection-ending-grid': 240_000,
    'rop3-char-list-taps': 240_000,
  };
  assert.equal(Object.keys(rop3Want).length, plan.budgets.filter((b) => b.id.startsWith('rop3-')).length);
  for (const [id, want] of Object.entries(rop3Want)) {
    assert.equal(budget[id], want, id);
  }
  // Pack-4 registry: every case declares no timeoutMs, so each rides the
  // 300s regression fallback (declared timeoutMs wins, else the 300s fallback).
  // These sizes are the plan's actual arithmetic for these cases, verified via
  // loadHeadlessPlan — not a copy of another pack's budgets. The size check
  // keeps a future rop4 case from slipping past without an exact entry.
  const rop4Want = {
    'rop4-scene-boot': 300_000,
    'rop4-door-transition': 300_000,
    'rop4-dialogue-line': 300_000,
    'rop4-choice-answer-0': 300_000,
    'rop4-choice-answer-1': 300_000,
    'rop4-boot-funnel': 300_000,
    'rop4-save-continue': 300_000,
    'rop4-choice-53-answer-0': 300_000,
    'rop4-choice-53-answer-1': 300_000,
    'rop4-choice-86-entry': 300_000,
    'rop4-select-timer-no-auto-answer': 300_000,
    'rop4-first-playthrough': 300_000,
    'rop4-ending-walk-39': 300_000,
    'rop4-ending-walk-01': 300_000,
    'rop4-ending-walk-00': 300_000,
    'rop4-ending-walk-03': 300_000,
    'rop4-ending-walk-04': 300_000,
    'rop4-ending-walk-10': 300_000,
    'rop4-ending-walk-33': 300_000,
    'rop4-ending-walk-34': 300_000,
    'rop4-audio-bgm': 300_000,
    'rop4-ending-walk-15': 300_000,
    'rop4-ending-walk-19': 300_000,
    'rop4-ending-walk-20': 300_000,
    'rop4-ending-walk-21': 300_000,
    'rop4-ending-walk-27': 300_000,
    'rop4-ending-walk-28': 300_000,
    'rop4-ending-walk-02': 300_000,
    'rop4-ending-walk-07': 300_000,
    'rop4-ending-walk-08': 300_000,
    'rop4-ending-walk-09': 300_000,
    'rop4-ending-walk-11': 300_000,
    'rop4-ending-walk-13': 300_000,
    'rop4-ending-walk-14': 300_000,
    'rop4-ending-walk-16': 300_000,
    'rop4-ending-walk-17': 300_000,
    'rop4-ending-walk-26': 300_000,
    'rop4-ending-walk-29': 300_000,
    'rop4-ending-walk-31': 300_000,
    'rop4-ending-walk-32': 300_000,
    'rop4-credits-35': 300_000,
    'rop4-credits-absent': 300_000,
    'rop4-mobile-boot-fit': 300_000,
    'rop4-mobile-menu-touch': 300_000,
    'rop4-mobile-skip-touch': 300_000,
    'rop4-mobile-canvas-tap': 300_000,
    'rop4-mobile-dialogue-read': 300_000,
    'rop4-mobile-dialogue-multipage': 300_000,
    'rop4-mobile-select-timer-hold': 300_000,
    'rop4-mobile-audio-bgm': 300_000,
    'rop4-mobile-save-continue': 300_000,
    'rop4-timed-chapter-countdown': 300_000, // audit H5: the live clock countdown (ordinary fallback)
    'rop4-mobile-tap-lane': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-select-touch': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-route-touch': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-item-popup-touch': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-system-menu': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-options': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-ending-prompt': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-countdown': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-gallery': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-battle': 300_000, // audit M1 phone lane (ordinary fallback)
    'rop4-mobile-qte': 300_000, // audit M1 phone lane (ordinary fallback)
    // the pack-4 collection screens by real input (native CharMenu / ColEnd / notebook frames): each declares its own 360 s, which
    // wins over the fallback (desktop + phone twin for the title walk and for the in-game walk)
    'rop4-collection-ingame': 360_000,
    'rop4-collection-title': 360_000,
    'rop4-collection-ingame-phone': 360_000,
    'rop4-collection-title-phone': 360_000,
  };
  assert.equal(Object.keys(rop4Want).length, combined.filter((b) => b.id.startsWith('rop4-')).length);
  for (const [id, want] of Object.entries(rop4Want)) {
    assert.equal(budget[id], want, id);
  }
  // Pack-6 registry (P6-AI): every case declares its OWN timeoutMs, which wins
  // over the 300s regression fallback, so these budgets are the declared
  // values (not 300s), except the choice-vm runtime-seam case which declares
  // none and rides the fallback. Derived from the rop6-mobile.mjs array by
  // effectiveCaseTimeoutMs precedence - the same rule pack 4 uses for its
  // declared budgets (there pack 4 declares none, so all fall to 300s).
  const rop6Want = {
    'rop6-mobile-talk-touch': 90_000,
    'rop6-mobile-choice-touch': 90_000,
    'rop6-mobile-talent-touch': 90_000,
    'rop6-mobile-choice-vm': 300_000, // runtime-seam: no declared budget
    'rop6-mobile-costume-touch': 120_000,
    'rop6-mobile-menu-touch': 90_000,
    'rop6-mobile-qte-touch': 90_000,
    'rop6-mobile-minigame-keypad-touch': 90_000,
    'rop6-mobile-episode-touch': 120_000,
    'rop6-mobile-menu-forms-touch': 180_000,
    'rop6-mobile-talent-join-touch': 90_000,
    'rop6-mobile-keypad-join-touch': 90_000,
    'rop6-mobile-field-tap': 90_000,
    'rop6-mobile-costume-catalog-touch': 120_000,
    'rop6-mobile-episode-ladder-touch': 180_000, // P6-AX (declared timeoutMs)
    'rop6-mobile-mainmenu-continue-touch': 120_000, // P6-AX
    'rop6-mobile-ingamemenu-close-touch': 90_000, // P6-AP
    'rop6-mobile-talent-finger-touch': 90_000, // P6-AP
    'rop6-mobile-surface-router-touch': 120_000, // P6-AX router round (declared timeoutMs)
    'rop6-mobile-screenrate-firstrun-touch': 120_000, // P6-AX §12 (declared timeoutMs)
    'rop6-mobile-backlog-touch': 120_000, // P6-AX §15 (declared timeoutMs)
    'rop6-mobile-hud-touch': 120_000, // P6-AX §15 (declared timeoutMs)
    'rop6-mobile-inven-touch': 120_000, // P6-AX §15 (declared timeoutMs)
    'rop6-mobile-mission-touch': 180_000, // P6-AX §15 (declared timeoutMs: the 2009 walk)
    'rop6-mobile-side-unlock-touch': 120_000, // P6-AX round 10 (declared timeoutMs: unlock + Start + the 113000 drive)
    'rop6-mobile-costume-buy-touch': 180_000, // P6-AM fold-in (declared timeoutMs: question + task 23 + repaint + preview)
    'rop6-mobile-inven-drag-touch': 180_000, // P6-CH fold-in (declared timeoutMs: select + drags + pass + frames)
  };
  assert.equal(Object.keys(rop6Want).length, combined.filter((b) => b.id.startsWith('rop6-')).length);
  for (const [id, want] of Object.entries(rop6Want)) {
    assert.equal(budget[id], want, id);
  }
  // The series chooser's front-door cases declare their own budgets (they boot real packs by clicking the entries), which win over the
  // 300s fallback; none of them rides the quick tier (their tags avoid boot|remount|fixture).
  const seriesWant = {
    'series-select-portrait-click': 360_000, // clicks each of the six entries: boots packs 1-4, observes 5/6 navigation
    'series-select-landscape-keys': 360_000,
    'series-select-short-viewports': 120_000,
    'series-select-invalid-game': 180_000,
  };
  assert.equal(Object.keys(seriesWant).length, combined.filter((b) => b.id.startsWith('series-select-')).length);
  for (const [id, want] of Object.entries(seriesWant)) {
    assert.equal(budget[id], want, id);
  }
  for (const b of combined) {
    if (b.id !== 'first-chapter-minigame0' && b.id !== 'fresh-ending1-native' && b.id !== 'fresh-chain-ending2-native' && b.id !== 'fresh-ending0-timeout-native' && b.id !== 'fresh-ending8-timeout-native' && b.id !== 'fresh-chain-ending3-native' && b.id !== 'fresh-chain-ending4-native' && b.id !== 'fresh-chain-ending6-native' && b.id !== 'fresh-chain-ending7-native' && b.id !== 'fresh-chain-ending9-native' && b.id !== 'fresh-chain-ending10-native' && b.id !== 'fresh-chain-ending5-native' && b.id !== 'fresh-chain-ending12-native' && b.id !== 'fresh-chain-ending11-native' && b.id !== 'fresh-chain-ending16-native' && b.id !== 'fresh-chain-ending13-native' && b.id !== 'fresh-chain-ending14-native' && b.id !== 'fresh-chain-ending15-native' && b.id !== 'fresh-chain-ending17-native' && b.id !== 'native-overview-lifecycle' && b.id !== 'native-choice-menu' && b.id !== 'rop1-choice-touch' && b.id !== 'rop1-choice-touch-live' && b.id !== 'rop1-skip-tap-during-transition' && b.id !== 'legal-map1-combine-map2' && b.id !== 'rop2-native-disassemble-menu' && !b.id.startsWith('fresh-chain-rop2-') && !b.id.startsWith('rop3-') && !b.id.startsWith('rop4-') && !b.id.startsWith('rop6-') && !b.id.startsWith('series-select-') && !b.id.startsWith('probe-')) {
      assert.equal(b.runBudgetMs, 300_000);
    }
  }
  const overview = byId('native-overview-lifecycle');
  assert.ok(overview, 'native-overview-lifecycle case present');
  assert.equal(overview.layer, 'browser-live');
  assert.equal(overview.timeoutMs, 180_000);
  const choice = byId('native-choice-menu');
  assert.ok(choice, 'native-choice-menu case present');
  assert.equal(choice.layer, 'browser-live');
  assert.equal(choice.timeoutMs, 600_000);
  const choiceTouch = byId('rop1-choice-touch');
  assert.ok(choiceTouch, 'rop1-choice-touch case present');
  assert.equal(choiceTouch.layer, 'browser-live');
  assert.equal(choiceTouch.timeoutMs, 600_000, 'touch choice declares the same 600s as its desktop sentinel');
  const choiceTouchLive = byId('rop1-choice-touch-live');
  assert.ok(choiceTouchLive, 'rop1-choice-touch-live case present');
  assert.equal(choiceTouchLive.layer, 'browser-live');
  assert.equal(choiceTouchLive.timeoutMs, 600_000, 'live touch choice declares the same 600s as its siblings');
  const legal = byId('legal-map1-combine-map2');
  assert.ok(legal, 'legal-map1-combine-map2 case present');
  assert.equal(legal.layer, 'browser-live');
  assert.equal(legal.timeoutMs, 180_000);
  const skip = byId('rop1-skip-multi-press');
  assert.ok(skip, 'rop1-skip-multi-press case present');
  assert.equal(skip.layer, 'browser-live');
  assert.equal(skip.timeoutMs, undefined, 'skip freeze regression uses the ordinary fallback, not a declared long budget');
  assert.deepEqual([...skip.tags].sort(), ['menu', 'skip']);
  assert.equal(plan.budgets.find((b) => b.id === 'rop1-skip-multi-press')?.runBudgetMs, 300_000, 'skip regression runs under the ordinary 300s regression fallback');
  const quick = await loadHeadlessPlan({ filter: PRESETS.quick.sequential[0].filter, override: null, fallback: 120_000 });
  assert.ok(!quick.budgets.some((b) => b.id === 'rop1-skip-multi-press'), 'quick subset excludes the skip freeze regression by id/title/tags');
  assert.ok(!new RegExp(PRESETS.quick.sequential[0].filter).test(`${skip.id} ${skip.title} ${skip.tags.join(' ')}`), 'skip freeze regression stays out of the quick filter');
  assert.ok(!quick.budgets.some((b) => b.id === 'native-overview-lifecycle'), 'quick subset excludes the overview lifecycle case');
  assert.ok(!quick.budgets.some((b) => b.id === 'native-choice-menu'), 'quick subset excludes the choice menu case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-ending0-timeout-native'), 'quick subset excludes the ending0 timeout case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-ending8-timeout-native'), 'quick subset excludes the ending8 timeout case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-chain-ending3-native'), 'quick subset excludes the ending3 chain case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-chain-ending4-native' || b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'quick subset excludes the ending4 chain case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'quick subset excludes the ending6 chain case');
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'quick subset excludes the ending7 chain case');
  assert.ok(plan.budgets.some((b) => b.id === 'native-overview-lifecycle'), 'regression/release selection includes the overview lifecycle case');
  assert.ok(plan.budgets.some((b) => b.id === 'native-choice-menu'), 'regression/release selection includes the choice menu case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-ending0-timeout-native'), 'regression/release selection includes the ending0 timeout case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-ending8-timeout-native'), 'regression/release selection includes the ending8 timeout case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-chain-ending3-native'), 'regression/release selection includes the ending3 chain case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-chain-ending4-native' || b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'regression/release selection includes the ending4 chain case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'regression/release selection includes the ending6 chain case');
  assert.ok(plan.budgets.some((b) => b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'regression/release selection includes the ending7 chain case');
});

test('quick plan keeps its subset at the 120s fallback and excludes long cases', async () => {
  const plan = await loadHeadlessPlan({ filter: 'boot|remount|fixture', override: null, fallback: 120_000 });
  assert.equal(plan.note, null);
  assert.ok(plan.budgets.length > 0 && plan.budgets.length < 40);
  assert.ok(plan.budgets.some((b) => b.id === 'mobile-touch-first-room'), 'quick subset includes the mobile boot case');
  assert.ok(plan.budgets.every(quickBudgetOk));
  assert.ok(plan.budgets.some((b) => b.id === 'rop3-boot-first-room' && b.runBudgetMs === 240_000), 'the one declared quick budget is the native-opening rop3 boot case');
  assert.ok(!plan.budgets.some((b) => b.id === 'first-chapter-minigame0' || b.id === 'fresh-ending1-native' || b.id === 'fresh-chain-ending2-native' || b.id === 'fresh-ending0-timeout-native' || b.id === 'fresh-ending8-timeout-native' || b.id === 'fresh-chain-ending3-native' || b.id === 'fresh-chain-ending4-native' || b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native' || b.id === 'native-overview-lifecycle' || b.id === 'native-choice-menu'));
});

test('chained ending2 case stays out of the quick tier by id/title/tags', async () => {
  const chained = byId('fresh-chain-ending2-native');
  assert.ok(chained, 'chained case present');
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('new ending0/ending8 timeout and ending3/ending4/ending6/ending7/ending9/ending10/ending5/ending12/ending11/ending16/ending13/ending14/ending15/ending17 chain cases stay out of the quick tier by id/title/tags', async () => {
  for (const id of ['fresh-ending0-timeout-native', 'fresh-ending8-timeout-native', 'fresh-chain-ending3-native', 'fresh-chain-ending4-native', 'fresh-chain-ending6-native', 'fresh-chain-ending7-native', 'fresh-chain-ending9-native', 'fresh-chain-ending10-native', 'fresh-chain-ending5-native', 'fresh-chain-ending12-native', 'fresh-chain-ending11-native', 'fresh-chain-ending16-native', 'fresh-chain-ending13-native', 'fresh-chain-ending14-native', 'fresh-chain-ending15-native', 'fresh-chain-ending17-native']) {
    const c = byId(id);
    assert.ok(c, `${id} case present`);
    assert.equal(c.layer, 'browser-live');
    const haystack = `${c.id} ${c.title} ${(c.tags || []).join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
  }
  assert.equal(byId('fresh-ending0-timeout-native').timeoutMs, 1_800_000);
  assert.equal(byId('fresh-ending8-timeout-native').timeoutMs, 1_800_000);
  assert.equal(byId('fresh-chain-ending3-native').timeoutMs, 2_100_000);
  assert.equal(byId('fresh-chain-ending4-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending6-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending7-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending9-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending10-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending5-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending12-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending11-native').timeoutMs, 2_400_000);
  assert.equal(byId('fresh-chain-ending16-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending13-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending14-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending15-native').timeoutMs, 3_600_000);
  assert.equal(byId('fresh-chain-ending17-native').timeoutMs, 3_600_000);
  const quick = await loadHeadlessPlan({ filter: PRESETS.quick.sequential[0].filter, override: null, fallback: 120_000 });
  assert.ok(!quick.budgets.some((b) => b.id === 'fresh-ending0-timeout-native' || b.id === 'fresh-ending8-timeout-native' || b.id === 'fresh-chain-ending3-native' || b.id === 'fresh-chain-ending4-native' || b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native'), 'quick subset excludes both new long cases');
  const regression = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-ending0-timeout-native')?.runBudgetMs, 1_800_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-ending8-timeout-native')?.runBudgetMs, 1_800_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending3-native')?.runBudgetMs, 2_100_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending16-native')?.runBudgetMs, 3_600_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending13-native')?.runBudgetMs, 3_600_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending14-native')?.runBudgetMs, 3_600_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending15-native')?.runBudgetMs, 3_600_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending17-native')?.runBudgetMs, 3_600_000);
  assert.equal(regression.budgets.find((b) => b.id === 'fresh-chain-ending4-native' || b.id === 'fresh-chain-ending6-native' || b.id === 'fresh-chain-ending7-native' || b.id === 'fresh-chain-ending9-native' || b.id === 'fresh-chain-ending10-native' || b.id === 'fresh-chain-ending5-native' || b.id === 'fresh-chain-ending12-native' || b.id === 'fresh-chain-ending11-native' || b.id === 'fresh-chain-ending16-native' || b.id === 'fresh-chain-ending13-native' || b.id === 'fresh-chain-ending14-native' || b.id === 'fresh-chain-ending15-native' || b.id === 'fresh-chain-ending17-native')?.runBudgetMs, 2_400_000);
});

test('explicit override wins for every selected case including long ones', async () => {
  const plan = await loadHeadlessPlan({ filter: null, override: 60_000, fallback: 300_000 });
  assert.ok(plan.budgets.every((b) => b.runBudgetMs === 60_000));
  assert.equal(effectiveBudgetMs({ timeoutMs: 1_800_000 }, { override: 60_000, fallback: 300_000 }), 60_000);
});

test('outer bound covers the longest case suite-wide and scales with workers', async () => {
  const plan = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  const budgets = plan.budgets.map((b) => b.runBudgetMs);
  const outer4 = computeHeadlessOuterMs({ budgets, workers: 4 });
  const outer1 = computeHeadlessOuterMs({ budgets, workers: 1 });
  for (const outer of [outer1, outer4]) {
    assert.ok(Number.isFinite(outer));
    assert.ok(outer >= STAGE_TIMEOUTS.headless);
    // Must outlast the longest single case envelope (run+3*cleanup+slack:
    // post-envelope failure artifacts and close can re-spend cleanup twice).
    assert.ok(outer > 2_400_000 + 3 * 45_000 + 30_000);
  }
  assert.ok(outer1 > outer4, 'fewer lanes need a larger outer bound');
});

test('low-override arithmetic: workers1 covers all envelopes, parallel keeps the packing bound', async () => {
  const plan = await loadHeadlessPlan({ filter: null, override: 5_000, fallback: 300_000 });
  assert.ok(plan.budgets.every((b) => b.runBudgetMs === 5_000));
  const budgets = [
    ...plan.budgets.map((b) => b.runBudgetMs),
    ...rop4MobileCases.map(() => 5_000),
    ...rop5MobileCases.map(() => 5_000),
    ...rop6MobileCases.map(() => 5_000),
  ];
  // Per-case envelope 5000 + 3*45000 + 30000 = 170000; 298 cases = 50660000 (the 13 pure-Node pack-5 seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js: net -13 x 170000 = -2210000 from the former combined envelope)
  // (the 27 pack-2 ending canvas cases fresh-chain-rop2-ending0..26, fd787ac3e: net +27 x 170000 over 284 = 4590000)
  // (284 = 48280000; rop3-shell2-front-net, P3-SB-19: net +1 x 170000 over 283 = 48110000)
  // (the four chooser + four pack-4 collection cases: net +8 x 170000 over 275 = 46750000)
  // (P6-AX round 10 step b fold-in: + costume-buy + inven-drag = net +2 x 170000;
  // round 10: + rop6-mobile-side-unlock-touch = net +1 x 170000;
  // 272 before: 271 + the live pack-1 choice proof rop1-choice-touch-live;
  // 267 before P6-AX §15: + backlog, hud, inven, mission = +4 x 170000;
  // 266 before the P6-AX §12 case: + screenrate-firstrun = net +1 x 170000;
  // 265 before the P6-AX router round: + surface-router = net +1 x 170000;
  // 264 before the P6-AX round: - episode-start + episode-ladder +
  // mainmenu-continue = net +1 x 170000; 261 before the P6-AP round);
  // (247 before the pack-6 phone lane [P6-AI, 2026-09-24: twelve render-fixture
  // + the choice-vm seam];
  // (245 before the pack-5 P5-GC world-map crossing pair [browser + seam];
  // 239 before the sibling's pack-1/2 cases.mjs +6 (202 base -> 208);
  // 238 before the pack-5 P5-FC game-over popup case;
  // 237 before the pack-5 P5-DC host frame-close case;
  // 235 before the pack-5 P5-CC popup pair;
  // 232 before the pack-5 P5-BC investigation trio;
  // 230 before the pack-5 P5-AC collection + options-volume seam pair;
  // 222 before the pack-5 lane's eight cases, X-touch.md;
  // 211 before audit M1's eleven pack-4 phone cases, 2026-09-22)
  // (210 before the H5 countdown case of 2026-09-22)
  // (207 before the 2026-09-21 trio: rop1-skip-tap-during-transition + the
  // two title drawBack cases).
  // 207 = 198 tracked (incl. the twelve headless-upgrades/options-leaf/
  // integration surface cases: seven pack-2 ? gameover-resume, quit,
  // minigame-timer, timer-hud, options-leaf-rows, title-rows,
  // options-audio-roundtrip ? and five pack-3, plus the pack-1 dryer pixel
  // pair) + 9 lane-owned pack-4 phone-profile (isolated lane module, same
  // fallback). A move back to 206/35020000 means the dryer pair was removed;
  // 204/34680000 means one of the pack-2 integration pair was removed;
  // 202/34340000 means the options-leaf surface proof was removed.
  const outer1 = computeHeadlessOuterMs({ budgets, workers: 1 });
  // Additive base 245 (218 + the 27 pack-2 ending canvas cases fresh-chain-rop2-ending0..26, fd787ac3e;
  // 218 = 217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + 4 chooser + 4 pack-4 collection) +
  // 20 pack-4 + 6 pack-5 + 27 pack-6 = 298 cases (245 tracked + 20 pack-4 + 6 pack-5 + 27 pack-6 = 298; the 13 pure-Node pack-5 seam cases now live in tests/unit/rop5/rop5-mobile-seam.test.js, not here); re-pin if cases.mjs moves.
  // (P6-AM's 120000-ms costume-catalogue case rides the same 170_000 tier: +170_000;
  // P6-AP adds three more 170_000-tier cases: +510_000; P6-AX nets one more: +170_000;
  // P6-AX adds the surface-router case: +170_000; P6-AX §12 the screenrate first-run: +170_000;
  // P6-AX §15 backlog + hud + inven + mission: +680_000; rop1-choice-touch-live: +170_000;
  // P6-AX round 10 the side-unlock case: +170_000; step b fold-in: +340_000.)
  assert.equal(outer1, 600_000 + 50_660_000 + 170_000);
  const outer4 = computeHeadlessOuterMs({ budgets, workers: 4 });
  // ceil(50660000/4) + 170000 + 600000: past the fixed floor, so the
  // packing math itself holds - and still covers the parallel need.
  assert.equal(outer4, 600_000 + Math.ceil(50_660_000 / 4) + 170_000);
  assert.ok(outer4 >= STAGE_TIMEOUTS.headless);
  assert.ok(Math.ceil(30_600_000 / 4) + 170_000 + 600_000 >= STAGE_TIMEOUTS.headless);
});

test('outer bound honors a large explicit override', async () => {
  const plan = await loadHeadlessPlan({ filter: null, override: 3_600_000, fallback: 300_000 });
  const outer = computeHeadlessOuterMs({ budgets: plan.budgets.map((b) => b.runBudgetMs), workers: 4 });
  const plain = await loadHeadlessPlan({ filter: null, override: null, fallback: 300_000 });
  const plainOuter = computeHeadlessOuterMs({ budgets: plain.budgets.map((b) => b.runBudgetMs), workers: 4 });
  assert.ok(outer > plainOuter, 'a larger uniform override must grow the outer deadline');
});

test('fresh ending8 timeout case declares the 1800s budget for its first-cycle gas wait', async () => {
  const fresh = byId('fresh-ending8-timeout-native');
  assert.ok(fresh, 'fresh ending8 case present');
  assert.equal(fresh.layer, 'browser-live');
  assert.deepEqual([...fresh.tags].sort(), ['ending', 'ending8', 'extended', 'first-cycle', 'timeout'].sort());
  assert.equal(fresh.timeoutMs, 1_800_000);
  const haystack = `${fresh.id} ${fresh.title} ${(fresh.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending6 case declares the 2400s budget for its 99-action second cycle', async () => {
  const chained = byId('fresh-chain-ending6-native');
  assert.ok(chained, 'chained ending6 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending6', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 2_400_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending12 case declares the 3600s budget for its 174-action second cycle', async () => {
  const chained = byId('fresh-chain-ending12-native');
  assert.ok(chained, 'chained ending12 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending12', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending12 case declares the 3600s budget for its 174-action second cycle', async () => {
  const chained = byId('fresh-chain-ending12-native');
  assert.ok(chained, 'chained ending12 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending12', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending11 case declares the 2400s budget for its 174-action second cycle', async () => {
  const chained = byId('fresh-chain-ending11-native');
  assert.ok(chained, 'chained ending11 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending11', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 2_400_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending16 case declares the 3600s budget for its 289-action second cycle', async () => {
  const chained = byId('fresh-chain-ending16-native');
  assert.ok(chained, 'chained ending16 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending16', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending13 case declares the 3600s budget for its 261-action second cycle', async () => {
  const chained = byId('fresh-chain-ending13-native');
  assert.ok(chained, 'chained ending13 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending13', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending14 case declares the 3600s budget for its 262-action second cycle', async () => {
  const chained = byId('fresh-chain-ending14-native');
  assert.ok(chained, 'chained ending14 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending14', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending15 case declares the 3600s budget for its 281-action second cycle', async () => {
  const chained = byId('fresh-chain-ending15-native');
  assert.ok(chained, 'chained ending15 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending15', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});

test('chained ending17 case declares the 3600s budget for its 316-action second cycle', async () => {
  const chained = byId('fresh-chain-ending17-native');
  assert.ok(chained, 'chained ending17 case present');
  assert.equal(chained.layer, 'browser-live');
  assert.deepEqual([...chained.tags].sort(), ['chain', 'ending', 'ending17', 'extended', 'second-cycle'].sort());
  assert.equal(chained.timeoutMs, 3_600_000);
  const haystack = `${chained.id} ${chained.title} ${(chained.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
});

// --- tests/qa-maintenance.test.js ---
await __suiteDescribe("qa-maintenance", async () => {
/** Focused tests for the permanent maintenance tools.
 *
 * Ownership: maintenance-tools. Covers only the deterministic primitives
 * and invariant properties exported by scripts/qa-fuzz.mjs, local ESM
 * resolution in scripts/qa-static.mjs, plus one real
 * checkpoint roundtrip at legal idle. Never touches product source, never
 * duplicates the orchestrator, no wall-clock or random seeds.
 */

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

test('static linkage resolves existing URL query and fragment module instances', () => {
  const from = fileURLToPath(__TESTS_URL);
  const expected = fileURLToPath(new URL('../scripts/qa-static.mjs', __TESTS_URL));
  for (const suffix of ['', '?inert-synthetic-control', '#control', '?control=1#instance']) {
    assert.equal(resolveRelative(from, '../scripts/qa-static.mjs' + suffix), expected);
  }
});

test('static linkage decodes URL path escapes without treating encoded delimiters as queries', () => {
  const from = fileURLToPath(__TESTS_URL);
  const expected = fileURLToPath(new URL('../scripts/qa-static.mjs', __TESTS_URL));
  assert.equal(resolveRelative(from, '../scripts/qa%2Dstatic.mjs?control#instance'), expected);
  assert.equal(resolveRelative(from, '../scripts/qa-static.mjs%3Fcontrol'), null);
  assert.equal(resolveRelative(from, '../scripts/qa-static.mjs%23instance'), null);
  assert.equal(resolveRelative(from, '../scripts/qa%2Fstatic.mjs'), null);
});

test('static linkage still rejects missing targets with URL query or fragment', () => {
  const from = fileURLToPath(__TESTS_URL);
  for (const suffix of ['', '?control', '#instance', '?control#instance']) {
    assert.equal(resolveRelative(from, '../scripts/qa-static-missing-target.mjs' + suffix), null);
  }
});

function freshSession() {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0 });
  session.startNewGame();
  return session;
}

/** Ordinary input only: dialogue/popup/animation/title/select. */
function driveToIdle(session, maxSteps = 30000) {
  for (let step = 0; step < maxSteps; step += 1) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive: budget exceeded before room idle');
}

test('mulberry32 is deterministic per seed and varies across seeds', () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  const c = mulberry32(8);
  const seqA = [a(), a(), a()];
  const seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual([c(), c(), c()], seqA);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
});

test('stableStringify ignores key order; hashSnapshot is stable and sensitive', () => {
  assert.equal(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }] }), stableStringify({ a: [2, { c: 3, d: 4 }], b: 1 }));
  const snap = freshSession().snapshot();
  assert.equal(hashSnapshot(snap), hashSnapshot(JSON.parse(JSON.stringify(snap))));
  assert.notEqual(hashSnapshot(snap), hashSnapshot({ ...snap, mapId: (snap.mapId ?? 0) + 1 }));
});

test('checkInvariants passes a live snapshot and flags each corruption shape', () => {
  const session = freshSession();
  const snap = { ...session.snapshot(), profileEndings: [...session.getProfile().endings] };
  const clean = checkInvariants(snap, null);
  assert.deepEqual(clean.issues, []);
  assert.deepEqual(clean.endings, [0, 0, 0]);

  assert.match(checkInvariants({ ...snap, error: { message: 'boom' } }, null).issues.join(), /vm-error/);
  assert.match(checkInvariants({ ...snap, inventory: [1, null, 2] }, null).issues.join(), /inventory-hole/);
  assert.match(checkInvariants({ ...snap, inventory: new Array(16).fill(0) }, null).issues.join(), /inventory-shape/);
  const badBanks = { ...snap.switches, events: [...snap.switches.events] };
  badBanks.events[0] = 999;
  assert.match(checkInvariants({ ...snap, switches: badBanks }, null).issues.join(), /bank-width/);
  assert.match(
    checkInvariants({ ...snap, camera: { x: Number.NaN, y: 0 } }, null).issues.join(), /camera-nonfinite/);
  // Unlocks only ever turn on: a cleared bit is a finding, a kept bit is not.
  assert.match(
    checkInvariants({ ...snap, profileEndings: [0, 0, 0] }, [1, 0, 0]).issues.join(), /profile-relock/);
  assert.deepEqual(checkInvariants({ ...snap, profileEndings: [1, 0, 0] }, [1, 0, 0]).issues, []);
});

test('checkpoint roundtrip at legal idle preserves run and outside profile', () => {
  const session = freshSession();
  driveToIdle(session);
  const before = session.snapshot();
  const profileBefore = JSON.stringify(session.exportProfile());
  const checkpoint = session.exportCheckpoint({});
  const restored = GameSession.importCheckpoint(JSON.parse(JSON.stringify(checkpoint)), {
    mapsJson, spritesJson,
  });
  driveToIdle(restored);
  const after = restored.snapshot();
  assert.equal(after.mapId, before.mapId);
  assert.deepEqual(after.inventory, before.inventory);
  assert.deepEqual(after.switches, before.switches);
  assert.equal(JSON.stringify(session.exportProfile()), profileBefore);
});

test('corrupted checkpoint/serialize copies are atomically rejected; live run untouched', () => {
  const session = freshSession();
  driveToIdle(session);
  const liveHash = hashSnapshot({ ...session.snapshot(), profileEndings: [...session.getProfile().endings] });
  const badCheckpoint = JSON.parse(JSON.stringify(session.exportCheckpoint({})));
  badCheckpoint.inventory = [999];
  assert.throws(() => GameSession.importCheckpoint(badCheckpoint, { mapsJson, spritesJson }), /outside 0\.\.99/);
  const badSer = JSON.parse(JSON.stringify(session.serialize()));
  badSer.funcQueue.push({ id: 424242, pc: 0 });
  assert.throws(() => GameSession.deserialize(badSer, { mapsJson, spritesJson }), /missing function chunk/);
  assert.equal(
    hashSnapshot({ ...session.snapshot(), profileEndings: [...session.getProfile().endings] }),
    liveHash,
  );
});
});

// --- tests/qa-storage-origin.test.js ---
await __suiteDescribe("qa-storage-origin", async () => {
/** Focused probes for storage-origin snapshot collection (no browser).
 *
 * Ownership: runner storage-origin evidence. Covers only the deterministic
 * pure helpers plus captureContextStorage against fake contexts: exact
 * origin selection, cross-origin exclusion, malformed/duplicate rejection,
 * 1MB budget semantics, and null-on-failure (never a forged empty map).
 * Real-Chrome behavior is probed separately by the bounded analysis canary.
 */

const ORIGIN = 'http://127.0.0.1:4173';

function stateWith(origins) {
  return { cookies: [], origins };
}

test('empty origins list is a valid observed absence', () => {
  const sel = selectOriginStorage(stateWith([]), ORIGIN);
  assert.equal(sel.ok, true);
  assert.deepEqual(sel.data, {});
  assert.equal(sel.originPresent, false);
});

test('exact origin selected; other scheme/port/host never leak in', () => {
  const target = [{ name: 'roomofprey.profile', value: '{"endings":[2,0,0]}' }];
  const sel = selectOriginStorage(stateWith([
    { origin: 'http://127.0.0.1:9999', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[255,255,255]}' }] },
    { origin: 'https://127.0.0.1:4173', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[1,1,1]}' }] },
    { origin: 'http://example.com:4173', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[3,3,3]}' }] },
    { origin: ORIGIN, localStorage: target },
    { origin: 'http://127.0.0.1:4173.evil.test', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[7,7,7]}' }] },
  ]), ORIGIN);
  assert.equal(sel.ok, true);
  assert.equal(sel.originPresent, true);
  assert.deepEqual(sel.data, { 'roomofprey.profile': '{"endings":[2,0,0]}' });
});

test('duplicate exact-origin entries are ambiguous and reject', () => {
  const sel = selectOriginStorage(stateWith([
    { origin: ORIGIN, localStorage: [] },
    { origin: ORIGIN, localStorage: [] },
  ]), ORIGIN);
  assert.equal(sel.ok, false);
  assert.match(sel.reason, /duplicate/);
});

test('malformed shapes reject: origins, localStorage, entries', () => {
  assert.equal(selectOriginStorage(null, ORIGIN).ok, false);
  assert.equal(selectOriginStorage({}, ORIGIN).ok, false);
  assert.equal(selectOriginStorage({ origins: {} }, ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN }]), ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [{ name: 'k' }] }]), ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [{ name: 'k', value: 7 }] }]), ORIGIN).ok, false);
});

test('malformed records never become observed absence, even off-target', () => {
  for (const origins of [
    [null],
    [{ localStorage: [] }],
    [{ origin: 7, localStorage: [] }],
    [{ origin: null, localStorage: [] }],
    [{ origin: 'http://127.0.0.1:9999', localStorage: [{ name: 'k' }] }],
    [{ origin: 'http://127.0.0.1:9999', localStorage: 'nope' }],
  ]) {
    const sel = selectOriginStorage(stateWith(origins), ORIGIN);
    assert.equal(sel.ok, false, `origins=${JSON.stringify(origins)}`);
    assert.match(sel.reason, /malformed/);
  }
});

test('duplicate target keys reject instead of overwriting a preloaded bit', () => {
  const bits = (b) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: b });
  const sel = selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [
    { name: 'roomofprey.profile', value: bits([2, 0, 0]) },
    { name: 'roomofprey.profile', value: bits([0, 0, 0]) },
  ] }]), ORIGIN);
  assert.equal(sel.ok, false);
  assert.match(sel.reason, /duplicate localStorage key/);
});

test('budget keeps first-fit values with an explicit truncation flag', () => {
  assert.deepEqual(applyStorageBudget({}), { data: {}, truncated: false });
  const big = 'x'.repeat(STORAGE_SNAPSHOT_BUDGET - 3);
  const capped = applyStorageBudget({ a: big, b: 'overflow-bytes' });
  assert.equal(capped.truncated, true);
  assert.deepEqual(Object.keys(capped.data), ['a']);
  const room = applyStorageBudget({ a: '1', b: '2' });
  assert.equal(room.truncated, false);
  assert.deepEqual(room.data, { a: '1', b: '2' });
});

test('capture succeeds on fresh empty context without touching the page', async () => {
  let called = 0;
  const fake = { storageState: async () => { called += 1; return stateWith([]); } };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(called, 1);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.method, 'context.storageState');
  assert.equal(snap.origin, ORIGIN);
  assert.equal(snap.originPresent, false);
  assert.deepEqual(snap.data, {});
  assert.equal(snap.truncated, false);
});

test('capture preserves target values with the 1MB semantics', async () => {
  const raw = JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [2, 0, 0] });
  const fake = { storageState: async () => stateWith([{ origin: ORIGIN, localStorage: [{ name: 'roomofprey.profile', value: raw }] }]) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.originPresent, true);
  assert.deepEqual(snap.data, { 'roomofprey.profile': raw });
});

test('rejection stays null/unavailable, never a forged empty map', async () => {
  const fake = { storageState: async () => { throw new Error('SecurityError: Access is denied for this document'); } };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'unavailable');
  assert.match(snap.error, /SecurityError/);
});

test('malformed state stays null/error with an explicit reason', async () => {
  const fake = { storageState: async () => ({ cookies: [] }) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'error');
  assert.match(snap.error, /malformed/);
});

test('duplicate target keys through the API stay null/error', async () => {
  const fake = { storageState: async () => stateWith([{ origin: ORIGIN, localStorage: [
    { name: 'roomofprey.profile', value: '{"endings":[2,0,0]}' },
    { name: 'roomofprey.profile', value: '{"endings":[0,0,0]}' },
  ] }]) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'error');
  assert.match(snap.error, /duplicate localStorage key/);
});

test('opaque expected origin stays null/unavailable without calling the API', async () => {
  let called = 0;
  const fake = { storageState: async () => { called += 1; return stateWith([]); } };
  for (const origin of [null, undefined, 'null', '']) {
    const snap = await captureContextStorage(fake, origin);
    assert.equal(snap.data, null);
    assert.equal(snap.status, 'unavailable');
  }
  assert.equal(called, 0);
});
});

// --- tests/rop13-audio-parity.test.js ---
await __suiteDescribe("rop13-audio-parity", async () => {
/** Pack-1 vs pack-3 audio parity (twin job, owns this file only).
 *
 *  Re-measures the series audio census from the committed manifests (the
 *  "180 tracks" mis-record — pack 1's 20 were omitted — must never recur:
 *  20 + 44 + 49 + 87 = 200), pins the pack-1/pack-3 namespace split
 *  (pack 1's leading-underscore names vs pack 3's), the opcode renumbering
 *  (pack-1 SFX op52 / cond-1 BGM vs pack-3 op92 / op91 / op28), and the
 *  pack-1 corpus at honest depth (328 op52 sites all 0..10, 71 map musicIds).
 *  No browser, no images: ids, counts, byte lengths only.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const TALLIES = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-save-audio', 'tallies.json'), 'utf8'),
);
const man1 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'manifest.json'), 'utf8'));
const man2 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets2', 'manifest.json'), 'utf8'));
const man3 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'manifest.json'), 'utf8'));
const audio4 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'audio.json'), 'utf8'));
const maps1 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'maps.json'), 'utf8'));

/* ------------------------------------------------- census, re-measured -- */

test('parity: series audio census is 20 + 44 + 49 + 87 = 200 tracks', () => {
  assert.equal(man1.audio.length, 20, 'pack 1: 20 served tracks');
  assert.equal(man2.audio.length, 44, 'pack 2: 44 served tracks');
  assert.equal(man3.audio.length, 49, 'pack 3: 49 served tracks');
  assert.equal(audio4.tracks.length, 87, 'pack 4: 87 served tracks');
  assert.equal(20 + 44 + 49 + 87, 200);
  assert.equal(TALLIES.totalTracks, 200);
  assert.equal(TALLIES.pack1.tracks.total, 20);
  assert.equal(TALLIES.pack3.tracks.total, 49);
  const bgm1 = man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_'));
  const sfx1 = man1.audio.filter((a) => a.name.startsWith('snd/_S_EFF_'));
  assert.equal(bgm1.length, 9, 'pack-1 BGM 00..08');
  assert.equal(sfx1.length, 11, 'pack-1 SFX 00..10');
  const bgm3 = man3.audio.filter((a) => a.name.startsWith('snd/S_BG_'));
  const sfx3 = man3.audio.filter((a) => a.name.startsWith('snd/S_EFF_'));
  assert.equal(bgm3.length, 16, 'pack-3 BGM 00..15');
  assert.equal(sfx3.length, 33, 'pack-3 SFX 00..32');
});

/* ------------------------------------------- namespace split (the _ gap) -- */

test('parity: pack-1 names carry the leading underscore pack 3 dropped', () => {
  // Twin of the rop2-audio "NO RoP1 leading underscore" pin, both directions.
  assert.equal(ROP1_PACK.audio.bgmPrefix, 'snd/_S_BG_');
  assert.equal(ROP1_PACK.audio.sfxPrefix, 'snd/_S_EFF_');
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  for (const a of man1.audio) assert.ok(!a.name.startsWith('snd/S_BG_') && !a.name.startsWith('snd/S_EFF_'),
    `pack-1 track without underscore would collide: ${a.name}`);
  for (const a of man3.audio) assert.ok(!a.name.includes('_S_'),
    `pack-3 track with underscore would miss its resolver: ${a.name}`);
  assert.deepEqual(
    man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_')).map((a) => a.name),
    Array.from({ length: 9 }, (_, i) => `snd/_S_BG_${String(i).padStart(2, '0')}.ogg`),
  );
});

/* ------------------------------------------------- id subset relations -- */

test('parity: pack-1 BGM ids 0..8 are a strict subset of pack-3 ids 0..15', () => {
  const ids1 = man1.audio
    .filter((a) => a.name.startsWith('snd/_S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  const ids3 = man3.audio
    .filter((a) => a.name.startsWith('snd/S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  assert.deepEqual(ids1, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(ids3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  for (const id of ids1) assert.ok(ids3.includes(id), `pack-1 BGM ${id} resolves in the pack-3 namespace`);
  assert.deepEqual(ids3.filter((id) => !ids1.includes(id)), [9, 10, 11, 12, 13, 14, 15]);
});

test('parity: pack-1 SFX ids 0..10 are a strict subset of pack-3 ids 0..32', () => {
  const ids1 = man1.audio
    .filter((a) => a.name.startsWith('snd/_S_EFF_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  const ids3 = man3.audio
    .filter((a) => a.name.startsWith('snd/S_EFF_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  assert.deepEqual(ids1, [...Array(11).keys()]);
  assert.deepEqual(ids3, [...Array(33).keys()]);
  for (const id of ids1) assert.ok(ids3.includes(id), `pack-1 SFX ${id} resolves in the pack-3 namespace`);
});

/* ------------------------------------------------------- opcode geometry -- */

test('parity: SFX stays width-1 across the renumber (op52 -> op92); BGM moves cond-1 -> op91', () => {
  assert.equal(FUNCTION_WIDTHS.length, 60, 'pack-1 function space');
  assert.equal(FUNCTION_WIDTHS[52], 1, 'pack-1 effect sound op52 takes one byte');
  assert.equal(CONDITION_WIDTHS[1], 2, 'pack-1 BGM selection cond-1 takes (bgmId, enabled)');
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107, 'pack-3 function space');
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1, 'pack-3 set-BGM op91 takes one byte');
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1, 'pack-3 SFX op92 takes one byte');
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0, 'pack-3 release op28 takes none');
});

/* --------------------------------------------- pack-1 corpus, measured -- */

test('parity: pack-1 corpus — 328 op52 sites over 1017 chunks, ids exactly 0..10', () => {
  assert.equal(maps1.mapCount, 71);
  assert.equal(maps1.maps.length, 71);
  let chunks = 0;
  let c52 = 0;
  const h52 = {};
  for (const mp of maps1.maps) {
    for (const ch of mp.functions.chunks) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = FUNCTION_WIDTHS[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 52) {
          c52 += 1;
          h52[ops[0]] = (h52[ops[0]] || 0) + 1;
        }
      }
    }
  }
  assert.equal(chunks, 1017);
  assert.equal(c52, 328);
  assert.equal(TALLIES.pack1.op52Sites, 328);
  // Every served pack-1 SFX is referenced; nothing referenced is unserved —
  // compare pack 3 (27/30 dead weight) and pack 4 (40/50/53/64 dead weight).
  assert.deepEqual(Object.keys(h52).map(Number).sort((a, b) => a - b), [...Array(11).keys()]);
  assert.deepEqual(h52, Object.fromEntries(
    Object.entries(TALLIES.pack1.op52).map(([k, v]) => [Number(k), v]),
  ));
});

test('parity: pack-1 map musicIds — 71 maps, BGM 7 never a scene default', () => {
  const hist = {};
  for (const mp of maps1.maps) hist[mp.musicId] = (hist[mp.musicId] || 0) + 1;
  assert.deepEqual(hist, { 0: 6, 1: 3, 2: 32, 3: 24, 4: 1, 5: 2, 6: 2, 8: 1 });
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(TALLIES.pack1.musicHist).map(([k, v]) => [Number(k), v]),
  ));
  // Scene-default claim only (cond-1 scripted selections are a separate
  // mechanism): every map default lands on a served pack-1 BGM track.
  const served = new Set(man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4))));
  for (const id of Object.keys(hist).map(Number)) assert.ok(served.has(id), `musicId ${id} served`);
});
});

// --- tests/save-api.test.js ---
await __suiteDescribe("save-api", async () => {
const ORIGIN = 'https://roomofprey.example';
const QUICK_KEY = 'roomofprey.save.quick:0';
const PROFILE_KEY = 'roomofprey.profile';

function database(t) {
  const sqlite = new DatabaseSync(':memory:');
  if (t) t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../server/migrations/0000_cloud_saves.sql', __TESTS_URL), 'utf8'));
  let failBatchAt = -1;
  return {
    sqlite,
    setFailure(index) { failBatchAt = index; },
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...this.values) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((statement, index) => {
          if (index === failBatchAt) throw new Error('Injected database failure');
          const result = sqlite.prepare(statement.sql).run(...statement.values);
          return { success: true, meta: { changes: Number(result.changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function request(path = '/api/saves', { user = 'alice', method = 'GET', body, headers = {} } = {}) {
  const identity = user ? { 'oai-authenticated-user-id': user, 'oai-authenticated-user-email': `${user}@example.com` } : {};
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { ...identity, ...(method === 'PUT' ? { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Save-User-Id': user ?? '' } : {}), ...headers },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
}

async function put(db, changes, baseRevision = 0, options = {}) {
  return handleSaveApi(request('/api/saves', { method: 'PUT', body: { baseRevision, changes }, ...options }), { DB: db });
}

test('session exposes dispatch identity, encoded name, safe platform auth URLs, and no cache', async () => {
  const response = await handleSaveApi(request('/api/session?returnTo=%2Fplay%3Fgame%3D5', {
    headers: { 'oai-authenticated-user-full-name': '%ED%99%8D%EA%B8%B8%EB%8F%99', 'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8' },
  }));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    user: { id: 'alice', email: 'alice@example.com', name: '홍길동' },
    loginUrl: '/signin-with-chatgpt?return_to=%2Fplay%3Fgame%3D5',
    logoutUrl: '/signout-with-chatgpt?return_to=%2Fplay%3Fgame%3D5',
  });
  for (const value of ['https://evil.example/', '//evil.example/', '/\\evil.example/', '/\nunsafe', 'relative', '/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']) {
    const session = await handleSaveApi(request(`/api/session?returnTo=${encodeURIComponent(value)}`, { user: null }));
    assert.equal((await session.json()).loginUrl, '/signin-with-chatgpt?return_to=%2F');
  }
});

test('anonymous requests and partial or malformed identity cannot access saves', async (t) => {
  const db = database(t);
  assert.equal((await handleSaveApi(request('/api/saves?userId=alice', { user: null }), { DB: db })).status, 401);
  assert.equal((await put(db, { [PROFILE_KEY]: 'private' }, 0, { user: null })).status, 401);
  const missingEmail = request('/api/saves', { user: null, headers: { 'oai-authenticated-user-id': 'alice' } });
  assert.equal((await handleSaveApi(missingEmail, { DB: db })).status, 401);
  const rawIdentity = request('/api/session', { headers: { 'oai-authenticated-user-id': '%ZZ', 'oai-authenticated-user-full-name': '%ZZ', 'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8' } });
  assert.deepEqual((await (await handleSaveApi(rawIdentity)).json()).user, { id: '%ZZ', email: 'alice@example.com', name: 'alice@example.com' });
});

test('save reads and writes are isolated by trusted account ID', async (t) => {
  const db = database(t);
  const fresh = await handleSaveApi(request(), { DB: db });
  assert.deepEqual(await fresh.json(), { revision: 0, entries: {} });
  assert.equal((await put(db, { [QUICK_KEY]: '{"slot":1}', [PROFILE_KEY]: 'profile' })).status, 200);
  const own = await handleSaveApi(request('/api/saves?userId=bob'), { DB: db });
  assert.deepEqual(await own.json(), { revision: 1, entries: { [PROFILE_KEY]: 'profile', [QUICK_KEY]: '{"slot":1}' } });
  const other = await handleSaveApi(request('/api/saves', { user: 'bob' }), { DB: db });
  assert.deepEqual(await other.json(), { revision: 0, entries: {} });
  assert.equal((await put(db, { [PROFILE_KEY]: 'spoofed' }, 0, { body: { baseRevision: 0, changes: { [PROFILE_KEY]: 'spoofed' }, userId: 'bob' } })).status, 400);
});

test('a tab initialized under another account cannot read or upload private state', async (t) => {
  const db = database(t);
  assert.equal((await put(db, { [PROFILE_KEY]: 'alice save' })).status, 200);
  const staleTab = await put(db, { [PROFILE_KEY]: 'alice local cache' }, 0, {
    user: 'bob', headers: { 'X-Save-User-Id': 'alice' },
  });
  assert.equal(staleTab.status, 401);
  assert.equal((await staleTab.json()).error, 'account_changed');
  const staleRead = await handleSaveApi(request('/api/saves', { user: 'bob', headers: { 'X-Save-User-Id': 'alice' } }), { DB: db });
  assert.equal(staleRead.status, 401);
  assert.equal((await put(db, { [PROFILE_KEY]: 'no initialized account' }, 0, { headers: { 'X-Save-User-Id': '' } })).status, 401);
  assert.deepEqual(await (await handleSaveApi(request('/api/saves', { user: 'bob' }), { DB: db })).json(), { revision: 0, entries: {} });
});

test('revision checks prevent stale deletes and simultaneous writes from overwriting saves', async (t) => {
  const db = database(t);
  assert.equal((await put(db, { [PROFILE_KEY]: 'first' })).status, 200);
  assert.equal((await put(db, { [PROFILE_KEY]: null })).status, 409);
  const responses = await Promise.all([
    put(db, { [PROFILE_KEY]: 'second', [QUICK_KEY]: 'A' }, 1),
    put(db, { [PROFILE_KEY]: 'third', [QUICK_KEY]: 'B' }, 1),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  const saved = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(saved.revision, 2);
  assert.ok((saved.entries[PROFILE_KEY] === 'second' && saved.entries[QUICK_KEY] === 'A')
    || (saved.entries[PROFILE_KEY] === 'third' && saved.entries[QUICK_KEY] === 'B'));
  assert.equal((await put(db, { [QUICK_KEY]: null }, 2)).status, 200);
  const deleted = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(deleted.revision, 3);
  assert.equal(Object.hasOwn(deleted.entries, QUICK_KEY), false);
  assert.deepEqual(await (await put(db, {}, 3)).json(), { revision: 3 });
});

test('a database batch failure rolls back entries and revision', async (t) => {
  const db = database(t);
  await put(db, { [PROFILE_KEY]: 'first', [QUICK_KEY]: 'old' });
  db.setFailure(2);
  assert.equal((await put(db, { [PROFILE_KEY]: 'changed', [QUICK_KEY]: null }, 1)).status, 503);
  assert.deepEqual(await (await handleSaveApi(request(), { DB: db })).json(), {
    revision: 1, entries: { [PROFILE_KEY]: 'first', [QUICK_KEY]: 'old' },
  });
});

test('mutations require a matching origin and JSON content type', async (t) => {
  const db = database(t);
  for (const origin of ['https://evil.example', 'null', '']) {
    assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { Origin: origin } })).status, 403);
  }
  assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, 0, { headers: { 'Content-Type': 'application/json; charset=utf-8' } })).status, 200);
});

test('invalid keys, values, revisions, and malformed JSON leave the database empty', async (t) => {
  const db = database(t);
  for (const key of ['token', 'roomofprey.series.last', 'roomofprey2.save.qa', 'roomofprey6.probe', '__proto__']) {
    assert.equal((await put(db, Object.fromEntries([[key, 'x']]))).status, 400, key);
  }
  for (const value of [3, false, {}, []]) assert.equal((await put(db, { [PROFILE_KEY]: value })).status, 400);
  for (const baseRevision of [-1, 0.5, '0', null, Number.MAX_SAFE_INTEGER]) {
    assert.equal((await put(db, { [PROFILE_KEY]: 'x' }, baseRevision)).status, 400);
  }
  assert.equal((await put(db, {}, 0, { body: '{invalid' })).status, 400);
  assert.deepEqual(await (await handleSaveApi(request(), { DB: db })).json(), { revision: 0, entries: {} });
});

test('UTF-8 value, request body, change count, and account quotas are bounded', async (t) => {
  const db = database(t);
  const oversized = '한'.repeat(Math.floor(SAVE_API_LIMITS.valueBytes / 3) + 1);
  assert.equal((await put(db, { [PROFILE_KEY]: oversized })).status, 413);
  assert.equal((await put(db, {}, 0, { headers: { 'Content-Length': String(SAVE_API_LIMITS.bodyBytes + 1) } })).status, 413);
  assert.equal((await put(db, {}, 0, { body: ' '.repeat(SAVE_API_LIMITS.bodyBytes + 1) })).status, 413);
  const tooMany = Object.fromEntries(Array.from({ length: SAVE_API_LIMITS.changes + 1 }, (_, index) => [`roomofprey5.b.${index}`, 'x']));
  assert.equal((await put(db, tooMany)).status, 413);
  const largeValue = 'x'.repeat(SAVE_API_LIMITS.valueBytes);
  for (let index = 0; index < 10; index += 1) {
    assert.equal((await put(db, { [`roomofprey5.b.${index}`]: largeValue }, index)).status, 200);
  }
  assert.equal((await put(db, { 'roomofprey5.b.10': largeValue }, 10)).status, 413);
  const saved = await (await handleSaveApi(request(), { DB: db })).json();
  assert.equal(saved.revision, 10);
  assert.equal(Object.keys(saved.entries).length, 10);
});

test('unconfigured or unavailable databases fail explicitly and routes remain additive', async () => {
  assert.equal((await handleSaveApi(request())).status, 503);
  assert.equal((await handleSaveApi(request('/api/session'))).status, 200);
  assert.equal(await handleSaveApi(request('/assets/map.json')), null);
  const methodResponse = await handleSaveApi(request('/api/saves', { method: 'POST' }));
  assert.equal(methodResponse.status, 405);
  assert.equal(methodResponse.headers.get('Allow'), 'GET, PUT');
  const unavailable = { prepare() { throw new Error('missing table'); }, batch() {} };
  assert.equal((await handleSaveApi(request(), { DB: unavailable })).status, 503);
});
});

// --- tests/viewport.test.js ---
await __suiteDescribe("viewport", async () => {
test('viewport is the native display window', () => {
  assert.deepEqual({ ...VIEWPORT }, { x: 0, y: 52, w: 240, h: 296 });
});

test('275x206 opening map centers vertically with left camera', () => {
  const geo = viewportGeometry(275, 206);
  assert.deepEqual(
    { cam: [geo.camX, geo.camY], origin: [geo.originX, geo.originY], shown: [geo.displayedW, geo.displayedH] },
    { cam: [17, 0], origin: [-17, 97], shown: [240, 206] },
  );
});

test('small maps center with zero camera', () => {
  const geo = viewportGeometry(100, 100);
  assert.deepEqual(
    { cam: [geo.camX, geo.camY], origin: [geo.originX, geo.originY], shown: [geo.displayedW, geo.displayedH] },
    { cam: [0, 0], origin: [70, 150], shown: [100, 100] },
  );
});

test('large maps clamp the camera on both axes', () => {
  const geo = viewportGeometry(480, 600, 999, 999);
  assert.deepEqual([geo.camX, geo.camY], [240, 304]);
  assert.deepEqual([geo.originX, geo.originY], [-240, -252]);
  assert.deepEqual([geo.displayedW, geo.displayedH], [240, 296]);
});

test('camera targets world center minus half displayed size', () => {
  assert.deepEqual(cameraForCenter(200, 150, 275, 206), { x: 35, y: 0 });
  assert.deepEqual(cameraForCenter(50, 50, 100, 100), { x: 0, y: 0 });
});

test('world and screen transforms round-trip through the same origin', () => {
  const geo = viewportGeometry(275, 206);
  const screen = worldToScreen(69, 84, geo);
  assert.deepEqual(screen, { x: 52, y: 181 });
  assert.deepEqual(screenToWorld(screen.x, screen.y, geo), { x: 69, y: 84 });
});

test('invalid sizes fail explicitly', () => {
  assert.throws(() => viewportGeometry(-1, 10), RangeError);
  assert.throws(() => viewportGeometry(10.5, 10), RangeError);
});
});
