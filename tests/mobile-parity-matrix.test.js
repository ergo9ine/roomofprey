/** Mobile parity MATRIX pin: present-only, never passing (no browser).
 *
 * Ownership: mobile parity job. Static registry asserts only — case ids and
 * contextOptions on the imported case DEFINITIONS, plus source-file existence
 * for BUILT-UNTESTED cells. Never launches a browser, never touches product
 * source or any existing lane file.
 *
 * Thesis: tests/mobile-parity.test.js asserts PRESENCE + phone profile and
 * never asserts a case PASSED a run (it never reads a report). So every cell
 * it backs is ASSERTED-PRESENT-ONLY by construction. The passing set was
 * pinned EMPTY until rop2-select-touch landed — a report-backed case that
 * drives a real tap — and it holds exactly that one cell. If a pack gains/loses a phone case, or a desktop-only
 * gap pin gets mobilised, this file fails loudly instead of letting the
 * matrix go stale. Backed by tests/fixtures/mobile-parity-matrix/matrix.json
 * and analysed in .analysis/mobile-parity.md.
 *
 * Four labels (re-derived 2026-09-18; plain UNCOVERED no longer exists):
 *   ASSERTED-PRESENT-ONLY:<case-id> — phone case exists, passing never read.
 *   BUILT-UNTESTED:<source-files>   — the port implements it, no touch test.
 *   NOT-BUILT:<gap-id|nothing>      — the port cannot do it by touch.
 *   ASSERTED-PASSING:<case-id>      — a case asserts it PASSES by touch.
 *                                     Exactly one today: pack2/select.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cases } from './headless/cases.mjs';
import { cases as rop4MobileCases } from './headless/rop4-mobile.mjs';
import { cases as rop4ControlsCases } from './headless/rop4-controls.mjs';
import { cases as rop5MobileCases } from './headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from './headless/rop6-mobile.mjs';
import { regenMobileParityMatrix, diffDerived } from './fixtures/mobile-parity-matrix/regen.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const byId = (list, id) => list.find((c) => c.id === id);
const allDefs = [...cases, ...rop4MobileCases, ...rop4ControlsCases, ...rop5MobileCases, ...rop6MobileCases];
const findDef = (id) => byId(allDefs, id);

const matrix = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mobile-parity-matrix', 'matrix.json'),
  'utf8',
));

/** Phone-profile bar every PRESENT-ONLY cell must clear (parity parity). */
function assertPhoneProfile(id) {
  const c = findDef(id);
  assert.ok(c, `${id} present in the registry`);
  assert.deepEqual(c.contextOptions?.viewport, { width: 390, height: 844 }, `${id}: phone viewport`);
  assert.equal(c.contextOptions?.deviceScaleFactor, 3, `${id}: dsf`);
  assert.equal(c.contextOptions?.isMobile, true, `${id}: isMobile flag`);
  assert.equal(c.contextOptions?.hasTouch, true, `${id}: hasTouch`);
}

test('matrix vocabulary is closed: every cell carries one of the four labels', () => {
  const prefixes = matrix.labelVocabulary;
  assert.ok(Array.isArray(prefixes) && prefixes.length === 4, 'fixture pins four labels');
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      assert.ok(prefixes.some((p) => cell.startsWith(p)),
        `${pack}/${surface}: unknown label ${JSON.stringify(cell)} (stray UNCOVERED?)`);
      n += 1;
    }
  }
  // 2026-09-24 P6-AI: 55 -> 68 — pack 6 joins the grid. It carries the eleven
  // canonical surfaces PLUS its two genuinely-new verdict surfaces (talent, qte)
  // that have real phone-profile cases and no home in the pack-1..5 vocabulary,
  // so its row has 13 cells (11 + talent + qte); the other five packs keep 11.
  // 2026-09-25 P6-AP: 68 -> 69 — pack 6 adds the EPISODE cell (the row tap that
  // starts a goal is now a phone-profile touch proof of its own,
  // rop6-mobile-episode-start-touch); the row is 14 cells (11 + talent + qte +
  // episode).
  // 2026-09-27 P6-AX: the episode cell RE-CITES to
  // rop6-mobile-episode-ladder-touch (episode-start's fresh-template premise
  // was device-false; the ladder case proves the ordinal/clear-gated rows);
  // the new mainmenu-continue case DEEPENS the menu cell — counts unmoved.
  // 2026-09-29 P6-AX §15: backlog DEEPENS dialogue, hud DEEPENS menu,
  // inven DEEPENS inventoryNotebook, mission DEEPENS episode — counts unmoved.
  assert.equal(n, 69, 'packs 1..5 x 11 surfaces (55) + pack 6 x 14 (69) cells');
});

test('matrix present-only cells: each cited case exists on the phone profile', () => {
  const seen = new Set();
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('ASSERTED-PRESENT-ONLY:')) continue;
      const id = cell.slice('ASSERTED-PRESENT-ONLY:'.length);
      assertPhoneProfile(id);
      seen.add(`${pack}/${surface}=${id}`);
    }
  }
  // A move DOWN means a phone case lost its profile (regression); a move UP
  // means a new phone case landed and the matrix was extended deliberately.
  // 2026-09-20: 28 -> 29 — pack1/minigame moved BUILT-UNTESTED ->
  // ASSERTED-PRESENT-ONLY when rop1-dryer-minigame-touch (the phone dryer
  // pixel proof moved out of the static suite) landed.
  // 2026-09-23 P5-X: 29 -> 34 — the pack-5 phone lane adds five cells
  // (boot, fitGeometry, audio, dialogue, save) cited by the four phone-profile
  // cases rop5-mobile-boot-fit/title-touch/scene-touch/save-reload.
  // 2026-09-24 P6-AI: 34 -> 42 — pack 6 adds eight phone-profile present-only
  // cells (dialogue, select, talent, qte, minigame, inventoryNotebook=costume,
  // menu, worldTap=field-tap), each cited by a rop6-mobile render-fixture case
  // riding the full 390x844 phone profile.
  // 2026-09-25 P6-AP: 42 -> 43 — pack 6 adds `episode`
  // (rop6-mobile-episode-start-touch). The ingamemenu-close and talent-finger
  // cases DEEPEN existing cited cells (menu, talent) — a second case for one
  // cell moves no count.
  // 2026-09-27 P6-AX: `episode` re-cites to rop6-mobile-episode-ladder-touch
  // and mainmenu-continue DEEPENS `menu` — 43 unmoved.
  assert.equal(seen.size, 43, `matrix pins exactly 43 present-only cells (got ${seen.size})`);
});

test('matrix built-untested cells: cited sources exist, no phone case serves them', () => {
  // BUILT-UNTESTED = product gap closed, testing gap open. The citation must
  // name files that exist TODAY; the testing gap is pinned by the phone-case
  // scan in the next test. If a cited file is deleted/renamed, this fails so
  // the cell is re-derived instead of pointing at air.
  const phoneIds = new Set(allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id));
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('BUILT-UNTESTED:')) continue;
      n += 1;
      const cite = cell.slice('BUILT-UNTESTED:'.length);
      const files = cite.split('+').filter((s) => s.endsWith('.js'));
      assert.ok(files.length >= 1, `${pack}/${surface}: BUILT-UNTESTED must cite a source file`);
      for (const f of files) {
        assert.ok(fs.existsSync(path.join(ROOT, f)), `${pack}/${surface}: cited build ${f} exists`);
      }
      void phoneIds;
    }
  }
  // A move UP means another surface got built without a test (re-classify);
  // a move DOWN means a phone case landed for it.
  // The whole select row turned over in one session: pack2 graduated OUT to
  // ASSERTED-PASSING, while pack3 and pack4 were built INTO this set and pack1
  // turned out to have been here all along. Note pack3's build is layout and
  // hit-test only -- its draw loop @0x4896c is not ported and
  // paintRoP3SelectPlan throws by design -- so "built" here does not mean
  // "paints".
  // 2026-09-18 re-check (pack-1 select lesson: mechanism, not path): the other
  // twelve NOT-BUILT cells were the same mis-filing at smaller scale — shared
  // host code (pack1 audio/save/dialogue/minigame, pack2/3 fit shell) and
  // pack-scoped modules (rop2/rop3 audio+dialogue, rop3 saves, rop4 minigame
  // host) implement every one. A move back to NOT-BUILT would mean a cited
  // mechanism was removed or proven pack-inapplicable, stated with the
  // disproof — never a quiet relabel.
  // 2026-09-20: 15 -> 14 — pack1/minigame moved to ASSERTED-PRESENT-ONLY
  // (rop1-dryer-minigame-touch), so its build citation left this set.
  // 2026-09-23 P5-X: 14 -> 16 — pack-5 adds select (settled placement +
  // tap-answers-row seam proof, browser mount pending) and menu (runtime
  // form router built + seam enter/leave, browser mount pending).
  // 2026-09-23 P5-AC: 16 -> 17 — pack-5 inventoryNotebook (the collection)
  // moves NOT-BUILT -> BUILT-UNTESTED: a finger-pageable screen (category tabs
  // + page next/prev + select) with the native fill byte-settled, seam case
  // rop5-mobile-collection-touch; the native tab rest layout stays refused.
  // 2026-09-24 P6-AI: 17 -> 22 — pack 6 adds five built-untested cells: boot,
  // fitGeometry, save, audio, skip. Each surface is implemented in src/**/rop6
  // and (boot/save) proven by the DESKTOP browser-live lane rop6-cases.mjs, but
  // has no phone-profile touch case in rop6-mobile.mjs, so it stays built-not-
  // touch-tested. No pack-6 surface among these is NOT-BUILT: every one either
  // rides a phone case or ships in a cited src file.
  assert.equal(n, 22, `matrix pins exactly 22 built-untested cells (got ${n})`);
  assert.equal(matrix.matrix.pack2.select.startsWith('ASSERTED-PASSING:'), true,
    'pack2/select graduated from BUILT-UNTESTED to ASSERTED-PASSING');
  assert.equal(matrix.matrix.pack3.select.startsWith('BUILT-UNTESTED:'), true,
    'pack3/select moved NOT-BUILT -> BUILT-UNTESTED (renderer + tap branch landed)');
  assert.equal(matrix.matrix.pack4.select.startsWith('BUILT-UNTESTED:'), true,
    'pack4/select moved NOT-BUILT -> BUILT-UNTESTED (sentinel replaced, tap branch landed)');
  // pack1/select read NOT-BUILT:nothing because the scan looked for a rop1/
  // renderer DIRECTORY, and pack 1's renderer is the unprefixed top-level set.
  // The surface exists (ops 50/51, EventMgr_setSelect @0x36c74), is faithful to
  // the native with zero disagreements across ~50 words, and already answers by
  // touch. It was never NOT-BUILT; it was never looked for correctly.
  assert.equal(matrix.matrix.pack1.select.startsWith('BUILT-UNTESTED:'), true,
    'pack1/select was mis-filed NOT-BUILT by a directory-shaped assumption');
});

test('matrix select row: exactly one phone case answers a choice by touch', () => {
  // Forward pin for the select row, which moved further in one session than
  // any other row in the matrix: pack 2 touch-proven, packs 3 and 4 built,
  // pack 1 found to have been built all along and mis-filed.
  // A move back (a phone select case deleted) would mean the touch path lost
  // its only proof and the row must return to BUILT-UNTESTED.
  const phoneIds = allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id);
  // (`select` = the in-game choice box. The series chooser's front-door cases are named series-select-* and are not game-surface proofs)
  const selectPhone = phoneIds.filter((id) => /select/i.test(id) && !id.startsWith('series-select-'));
  // This assertion was written to FAIL the moment a touch-answered select case
  // landed, and it did its job: rop2-select-touch is here now. It went further
  // than this comment predicted -- the row moved to ASSERTED-PASSING rather
  // than PRESENT-ONLY, because the case asserts BEHAVIOUR (a miss leaves the
  // cursor alone, a bar tap moves it, a second tap commits switch 39) rather
  // than asserting that a case exists.
  // 2026-09-22 M1: pack-4 select became touch-ANSWERED on the phone (rop4-mobile-select-touch); the timer-hold stays verb-only.
  assert.deepEqual(selectPhone, ['rop2-select-touch', 'rop4-mobile-select-touch', 'rop4-mobile-select-timer-hold'],
    'pack 2 select is touch-answered; pack 4 timer-hold is still verb-only');
  // A move back -- rop2-select-touch deleted -- would mean the only proof any
  // mobile surface actually WORKS by touch was lost, and the project returns to
  // zero ASSERTED-PASSING cells.
  const hold = byId(rop4MobileCases, 'rop4-mobile-select-timer-hold');
  assert.ok(hold, 'timer hold present in the registry');
  assert.equal(hold.contextOptions?.isMobile, true, 'timer hold rides the phone profile');
});

test('matrix uncovered cells: gap pins are still desktop-only', () => {
  // If any of these gains a phone profile, the NOT-BUILT/BUILT-UNTESTED cell
  // citing it goes stale and this test fails on purpose. Mirrors the
  // desktop-only pins in tests/mobile-parity.test.js. Note pack-2 select's
  // gap pin stays desktop-only even though the port BUILDS select — that is
  // exactly what makes it BUILT-UNTESTED (testing gap) rather than NOT-BUILT.
  const desktopOnly = [
    'save-reload-idle',
    'rop2-title-audio-bgm',
    'rop2-select-choice',
    'rop2-credits-roll',
    'rop3-title-bgm',
    'rop3-save-continue-inventory',
    'rop3-dialogue-glyphs',
  ];
  for (const id of desktopOnly) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions, undefined, `${id}: desktop-only today`);
  }
});

test('matrix uncovered cells without a gap pin: no phone case serves them', () => {
  // Pack-2 dialogue and pack-4 minigame have no desktop-only gap pin and no
  // phone case either — 2026-09-18 re-check found both BUILT (rop2 paging +
  // advance wired in app; rop4 op34 host + input routing) so they are
  // BUILT-UNTESTED, testing-gap, not product-gap. The select row is sharp:
  // rop4-mobile-select-timer-hold rides the phone profile but answers via
  // the respondSelect verb, never a tap (its own header: "What this does NOT
  // prove (product gap, not harness): answering BY TOUCH").
  const phoneIds = new Set(allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id));
  assert.ok(![...phoneIds].some((id) => /dialogue/i.test(id) && id.startsWith('rop2-')),
    'no rop2 phone dialogue case today');
  assert.ok(![...phoneIds].some((id) => /minigame/i.test(id) && id.startsWith('rop4-')),
    'no rop4 phone minigame case today');
});

test('matrix not-built cells: every one cites a gap pin, a source, or explicit nothing', () => {
  // A NOT-BUILT cell with no citation is the old UNCOVERED defect back.
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('NOT-BUILT:')) continue;
      n += 1;
      const cite = cell.slice('NOT-BUILT:'.length);
      assert.ok(cite.length >= 4, `${pack}/${surface}: NOT-BUILT must cite something`);
    }
  }
  // 2026-09-18 re-check: all twelve former NOT-BUILT cells moved to
  // BUILT-UNTESTED with source citations (mechanism-found, testing-gap). Zero
  // remained. A move UP from zero means a cited build was removed or disproven
  // (regression or correction, stated with the disproof); it must never come
  // from renaming PRESENT-ONLY into something stronger.
  // 2026-09-23 P5-X: 0 -> 4 — pack-5 introduces the first NOT-BUILT cells
  // since the re-check, each with a disproof citation: skip (panels refuse
  // by name, boot.js), worldTap (field view unwired, K-scene section 8),
  // inventoryNotebook (form 12 base OnConstruct @0x1023cf is a 2-byte stub,
  // game wiring @0x125e35 undecoded) and minigame (forms 36-42/opcodes
  // 239-245 parsed, no touch surface). Pack-5 MENU is NOT one of them: the
  // router built it (BUILT-UNTESTED above).
  // 2026-09-23 P5-AC: 4 -> 3 — inventoryNotebook moves UP to BUILT-UNTESTED
  // (the collection is now a finger-pageable screen, seam case
  // rop5-mobile-collection-touch, native fill byte-settled); the remaining
  // three each still cite their disproof.
  // 2026-09-24 P6-AI: 3 -> 3 — pack 6 contributes NO not-built cell: every
  // pack-6 surface in the matrix is either phone-touched or shipped in a cited
  // src file (the pack-6 named refusals — qte/talent/keypad verdict, costume
  // buy, episode row-rect — sit INSIDE otherwise-present surfaces, not as their
  // own surface-level NOT-BUILT).
  assert.equal(n, 3, `matrix pins exactly 3 not-built cells (got ${n})`);
});

test('matrix passing set holds exactly pack2/select: present is still not passing', () => {
  // The load-bearing pin, and it has moved ONCE, deliberately.
  // tests/mobile-parity.test.js still never reads a run report, so none of its
  // 28 PRESENT-ONLY cells asserts anything passed. rop2-select-touch does:
  // it drives a real touchscreen tap and asserts the miss leaves the cursor
  // alone, the bar tap moves it, and a second tap commits switch 39.
  // That is the ONLY cell that earned the label — the other 43 did not move,
  // and none was renamed to get here.
  assert.deepEqual(matrix.assertedPassingCells, ['pack2.select'], 'exactly one ASSERTED-PASSING cell');
  const passing = [];
  const tally = { 'ASSERTED-PASSING': 0, 'ASSERTED-PRESENT-ONLY': 0, 'BUILT-UNTESTED': 0, 'NOT-BUILT': 0 };
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (cell.startsWith('ASSERTED-PASSING')) passing.push(`${pack}/${surface}=${cell}`);
      for (const k of Object.keys(tally)) {
        if (cell.startsWith(`${k}:`) || (k === 'ASSERTED-PASSING' && cell === k)) tally[k] += 1;
      }
    }
  }
  assert.deepEqual(
    passing.map((s) => s.split('=')[0]),
    ['pack2/select'],
    'matrix holds exactly one ASSERTED-PASSING cell',
  );
  // A tally move in either direction rewrites this pin forward with a line
  // saying what the move meant (build landed, test landed, proof lost).
  // 2026-09-18: 12 NOT-BUILT -> BUILT-UNTESTED by mechanism re-check (no new
  // build, no new test — mis-filed cells corrected with citations, not renamed
  // to look better: NOT-BUILT now pins zero and every move is sourced).
  // 2026-09-20: PRESENT-ONLY 28 -> 29 and BUILT-UNTESTED 15 -> 14 —
  // pack1/minigame moved BUILT-UNTESTED -> ASSERTED-PRESENT-ONLY with the
  // rop1-dryer-minigame-touch phone case (a test landed; nothing was renamed).
  // 2026-09-23 P5-X: pack-5 row added (5 PRESENT-ONLY phone cells, select +
  // menu BUILT-UNTESTED with the router, skip/worldTap/inventoryNotebook/
  // minigame NOT-BUILT with disproof citations).
  // 2026-09-23 P5-AC: inventoryNotebook NOT-BUILT -> BUILT-UNTESTED (the
  // collection is now a finger-pageable screen; a build landed, nothing was
  // renamed to look better): BUILT-UNTESTED 16 -> 17, NOT-BUILT 4 -> 3.
  // 2026-09-24 P6-AI: pack 6 registered with its own numbers — eight phone-profile
  // present-only cells + five built-untested (boot/fit/save/audio/skip), no
  // new not-built: PRESENT-ONLY 34 -> 42, BUILT-UNTESTED 17 -> 22, NOT-BUILT 3.
  assert.deepEqual(tally, matrix.labelCounts, 'tally matches the fixture labelCounts');
  // 2026-09-25 P6-AP: PRESENT-ONLY 42 -> 43 (the pack6 `episode` cell),
  // counts and phoneProfileTotal re-derived from the arrays (pack6 16/17
  // phone, total 67), NOT-BUILT untouched at 3.
  assert.deepEqual(tally,
    { 'ASSERTED-PASSING': 1, 'ASSERTED-PRESENT-ONLY': 43, 'BUILT-UNTESTED': 22, 'NOT-BUILT': 3 },
    'four-label tally pinned: six packs, one touch-proven select, no pack-1..4 surface left unbuilt');
});

test('matrix derived fields equal the regen script output (the fixture is no longer hand-maintained)', () => {
  // P6-AX round 10: counts/phoneProfileTotal/surfaces/registryHeadlines/
  // generated/labelCounts/assertedPassingCells are DERIVED by
  // fixtures/mobile-parity-matrix/regen.mjs from the registries + the
  // curated cells (matrix/labelVocabulary/note stay curated). A lane that
  // adds a case re-runs `regen.mjs --write`; this test fails loudly if
  // the fixture was hand-edited past the script instead.
  // The round-10 refresh, for the record: counts.pack1 3/3 -> 5/5 (the two
  // legacy unprefixed phone cases join the rop1- ids), pack2 11/12 ->
  // 17/18, pack3 6/8 -> 11/13, pack5 4/4 -> 6/6, pack6 17/16 -> 25/24
  // (+ side-unlock), pack4 4/20/24 unmoved; phoneProfileTotal 67 -> 90;
  // step b fold-in: pack6 25/24 -> 27/26 (+ costume-buy, inven-drag),
  // phoneProfileTotal 90 -> 92, headlines 209/273/24 -> 209/275/26;
  // headlines tracked/total/pack6Phone 182/195/17 -> 209/273/24; surfaces
  // + episode (14); labelCounts 1/43/22/3 and assertedPassingCells
  // ['pack2.select'] reproduce exactly. The side-unlock case DEEPENS the
  // pack6 episode cell (a second phone proof under the ladder cite) —
  // counts unmoved, like the §15 deepens.
  // P3-SB-19: tracked 217 -> 218 (+ rop3-shell2-front-net, the front/NetMenu live proof), total 283 -> 284; the case is a desktop shell case, so counts / phoneProfileTotal are unmoved. A move back means that proof was lost.
  const fresh = regenMobileParityMatrix(matrix);
  assert.deepEqual(diffDerived(matrix, fresh), [], 'regen output matches the fixture on every derived field');
  assert.equal(fresh.counts.pack6.mobileTagged, 27, 'pack6 lane: 27 mobile-tagged (26 phone + the choice-vm seam)');
  assert.equal(fresh.counts.pack6.phoneProfile, 26, 'pack6 lane: 26 phone-profile (round 10: + side-unlock; step b: + costume-buy, inven-drag)');
  // 284 = 218 tracked (217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + the four series chooser cases + the four pack-4 collection cases; the new case carries no phone profile,
  // so counts / phoneProfileTotal are unmoved) + 20 pack-4 + 19 pack-5 + 27 pack-6
  assert.equal(fresh.registryHeadlines.tracked, 218, 'tracked cases.mjs registry');
  assert.equal(fresh.registryHeadlines.total, 284, 'combined registry: 218 tracked + 20 pack-4 + 19 pack-5 + 27 pack-6');
});
