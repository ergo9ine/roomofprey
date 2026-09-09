/** Focused orchestration probes for long-case run budgets (no browser).
 *
 * Ownership: runner/maintenance budget integration. Covers only deterministic
 * command-planning arithmetic: per-case effective budgets, maintenance argv
 * planning, and the finite outer headless stage bound. Never launches a
 * browser, never runs a game route, never touches product source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseArgs,
  loadCases,
  effectiveCaseTimeoutMs,
  DEFAULT_CASE_TIMEOUT_MS,
} from '../scripts/qa-headless.mjs';
import {
  PRESETS,
  STAGE_TIMEOUTS,
  stageCommand,
  effectiveBudgetMs,
  computeHeadlessOuterMs,
  loadHeadlessPlan,
} from '../scripts/qa-maintain.mjs';
import { cases } from './headless/cases.mjs';
import { cases as rop4MobileCases } from './headless/rop4-mobile.mjs';
import { cases as rop5MobileCases } from './headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from './headless/rop6-mobile.mjs';
/** The fast-lane case set is NOT 0..29 and must not be hardcoded as such. All
 *  thirty endings now derive — ending 19 came back in `4451216`, ending 9 in
 *  `2e7397a`, ending 16 in `d310fb3` — so the fast embeds legitimately carry
 *  30. Deriving the ids from the embed keeps this test pinned to what actually
 *  ships while still failing loudly if a case silently disappears: the count
 *  below is asserted against the embed, not a literal. */
import { ROP2_FAST_ENDINGS } from './headless/rop2-fast-routes-data.mjs';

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
  // (the name keeps its historical count; the pin below is 218 since rop3-shell2-front-net landed on the 217 of the series chooser + pack-4 collection cases)
  const { cases: loaded, schemaErrors } = await loadCases();
  assert.deepEqual(schemaErrors, []);
  // 208 tracked: 202 (below) + the concurrent sibling lane's cases.mjs +6,
  // now in the tree (pack-1/pack-2 registry additions).
  // 217 tracked: 209 + the four front-door chooser cases (series-select-portrait-click /
  // -landscape-keys / -short-viewports / -invalid-game: the bare URL lists 검은방 1-6) + the four
  // pack-4 collection-screen cases (rop4-collection-title / -ingame, each desktop + phone:
  // the native CharMenu / ColEnd / notebook frames driven by real input). A move back
  // means the chooser or the collection frames lost their live proof.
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
  assert.equal(loaded.length, 218);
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
  // 284 = 283 + rop3-shell2-front-net (P3-SB-19, the front/NetMenu live proof). A move back means that proof was lost.
  assert.equal(all.length, 284);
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
  // 218 tracked + 20 pack-4 lane + 19 pack-5 lane + 27 pack-6 lane = 284
  // combined (218 = 217 + rop3-shell2-front-net, P3-SB-19; P6-AX §15: +4; the live pack-1 choice proof: +1 tracked;
  // P6-AX round 10: + side-unlock; step b fold-in: + costume-buy, inven-drag).
  // The pack-6 lane is the rop6-mobile.mjs phone module; the pack-6 desktop
  // and pages lanes stay out (loaded via QA_HEADLESS_CASES, not cases.mjs).
  assert.equal(expectedIds.length, 284);
  assert.deepEqual([...all.map((c) => c.id)].sort(), [...expectedIds].sort());
  // The lane-owned ids are hand-guarded here (cases.mjs ids deliberately are
  // NOT pinned): a rename or a dropped mobile case fails this, never the count.
  assert.ok(expectedIds.includes('rop5-mobile-worldmap-cross'), 'the world-map crossing browser case is registered');
  assert.ok(expectedIds.includes('rop5-mobile-worldmap-cross-seam'), 'the world-map crossing seam case is registered');
  assert.deepEqual(
    rop5MobileCases.map((c) => c.id),
    [
      'rop5-mobile-boot-fit', 'rop5-mobile-title-touch', 'rop5-mobile-scene-touch',
      'rop5-mobile-save-reload', 'rop5-mobile-choice-touch-gap', 'rop5-mobile-choice-touch',
      'rop5-mobile-router-touch', 'rop5-mobile-save-touch', 'rop5-mobile-collection-touch',
      'rop5-mobile-options-volume-audio', 'rop5-mobile-inquiry-touch', 'rop5-mobile-subs-touch',
      'rop5-mobile-insight-touch', 'rop5-mobile-popup-char-touch', 'rop5-mobile-printpopup-touch',
      'rop5-mobile-inquiry-host-close', 'rop5-mobile-gameover-touch',
      'rop5-mobile-worldmap-cross', 'rop5-mobile-worldmap-cross-seam',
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
  // 218 tracked: 217 + rop3-shell2-front-net (P3-SB-19, the front/NetMenu live proof). A move back means that proof was lost.
  assert.equal(plan.budgets.length, 218);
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
  // 284 = 218 tracked (217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + 4 chooser + 4 pack-4 collection) + 20 pack-4 + 19 pack-5 + 27 pack-6 lane cases
  // (275 = 209 tracked + the same lanes) (P6-AX §15: +4;
  // the live pack-1 choice proof: +1 tracked; P6-AX round 10: + side-unlock;
  // step b fold-in: + costume-buy, inven-drag).
  // (247 before the pack-6 phone lane [P6-AI]; 241 before the world-map pair, etc.)
  assert.equal(combined.length, 284);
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
  // Per-case envelope 5000 + 3*45000 + 30000 = 170000; 284 cases = 48280000
  // (rop3-shell2-front-net, P3-SB-19: net +1 x 170000 over 283 = 48110000)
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
  // Additive base 218 (217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + 4 chooser + 4 pack-4 collection) +
  // 20 pack-4 + 19 pack-5 + 27 pack-6 = 284 cases; re-pin if cases.mjs moves.
  // (P6-AM's 120000-ms costume-catalogue case rides the same 170_000 tier: +170_000;
  // P6-AP adds three more 170_000-tier cases: +510_000; P6-AX nets one more: +170_000;
  // P6-AX adds the surface-router case: +170_000; P6-AX §12 the screenrate first-run: +170_000;
  // P6-AX §15 backlog + hud + inven + mission: +680_000; rop1-choice-touch-live: +170_000;
  // P6-AX round 10 the side-unlock case: +170_000; step b fold-in: +340_000.)
  assert.equal(outer1, 600_000 + 48_280_000 + 170_000);
  const outer4 = computeHeadlessOuterMs({ budgets, workers: 4 });
  // ceil(48280000/4) + 170000 + 600000: past the fixed floor, so the
  // packing math itself holds - and still covers the parallel need.
  assert.equal(outer4, 600_000 + Math.ceil(48_280_000 / 4) + 170_000);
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
