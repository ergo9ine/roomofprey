/** Pack-1 chain PASS semantics (STATIC ONLY — never launches a browser,
 * never runs a pack-1 lane, chain or sweep, never touches src/ or headless/).
 *
 * Question: what does a pack-1 chain PASS actually assert? Answer, pinned:
 * every one of the 10 content-pinned lanes (of 12 certified — endings 4 and
 * 6 are certified browser-live lanes with hash-bound chain records, but this
 * file pins NO case-body assertions for them: their driver text was never
 * read here, so a 12-of-12 content claim would be fabricated) asserts the
 * ending screen mounted
 * (native canvas visible, generic panel hidden, zero manual offers), the
 * ending id observed live (exact ending-text sighting + terminal map +
 * pending gameover kind + inspector mapId/wait), and the profile/unlock bit
 * written (exact native bank transition, other bits preserved) — never just
 * "a walk completed without error". Ending 1's two known-weak spots — a
 * length-only sighting assert and a generic evidence readback — were pinned
 * here as found; both have since been FIXED in the driver, and those pins are
 * inverted below to prove the fix rather than the gap.
 *
 * Runner semantics pinned here: `observedEndingsLive` is COMPUTED by the
 * runner (union of validated-proven endings), never asserted by any case; a
 * case PASS is set before evidence validation and is never flipped by it;
 * the frozen pack-1 lanes do not pass `--require-ending`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cases } from './headless/cases.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(join(ROOT, rel), 'utf8');
const QUOTES = JSON.parse(
  fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'rop1-chain-asserts', 'quotes.json'), 'utf8'),
);

const PACK1 = [
  { ending: 0, lane: 'fresh-ending0-timeout-native', file: 'tests/headless/fresh-ending0-route.mjs' },
  { ending: 1, lane: 'fresh-ending1-native', file: 'tests/headless/fresh-ending1-driver.mjs' },
  { ending: 2, lane: 'fresh-chain-ending2-native', file: 'tests/headless/fresh-ending2-route.mjs' },
  { ending: 3, lane: 'fresh-chain-ending3-native', file: 'tests/headless/fresh-ending3-route.mjs' },
  { ending: 5, lane: 'fresh-chain-ending5-native', file: 'tests/headless/fresh-ending5-route.mjs' },
  { ending: 8, lane: 'fresh-ending8-timeout-native', file: 'tests/headless/fresh-ending8-route.mjs' },
  { ending: 14, lane: 'fresh-chain-ending14-native', file: 'tests/headless/fresh-ending14-route.mjs' },
  { ending: 15, lane: 'fresh-chain-ending15-native', file: 'tests/headless/fresh-ending15-route.mjs' },
  { ending: 16, lane: 'fresh-chain-ending16-native', file: 'tests/headless/fresh-ending16-route.mjs' },
  { ending: 17, lane: 'fresh-chain-ending17-native', file: 'tests/headless/fresh-ending17-route.mjs' },
];

test('all 10 content-pinned lanes are registered browser-live cases (12 certified; 4 and 6 uncontent-pinned)', () => {
  for (const { ending, lane } of PACK1) {
    const c = cases.find((x) => x.id === lane);
    assert.ok(c, `lane ${lane} (ending ${ending}) registered in cases.mjs`);
    assert.equal(c.layer, 'browser-live', `${lane} is browser-live`);
    assert.ok((c.tags ?? []).includes('ending'), `${lane} tagged ending`);
  }
  // Endings 4 and 6 are certified (hash-bound chain records in
  // tests/fixtures/certifications/chains/) and their lanes are registered
  // browser-live ending cases — pinned here as REGISTRATION ONLY. No
  // assertion below quotes their driver bodies; that would be fabricated.
  for (const [ending, lane] of [[4, 'fresh-chain-ending4-native'], [6, 'fresh-chain-ending6-native']]) {
    const c = cases.find((x) => x.id === lane);
    assert.ok(c, `lane ${lane} (ending ${ending}) registered in cases.mjs`);
    assert.equal(c.layer, 'browser-live', `${lane} is browser-live`);
    assert.ok((c.tags ?? []).includes('ending'), `${lane} tagged ending`);
  }
});

test('fixture quotes table covers the 10 content-pinned lanes; endings 4 and 6 are certified but uncontent-pinned', () => {
  assert.deepEqual(
    QUOTES.chains.map((c) => c.ending).sort((a, b) => a - b),
    [0, 1, 2, 3, 5, 8, 14, 15, 16, 17],
    'quotes.json covers the content-pinned set: 10 of the 12 certified endings, nothing else',
  );
  for (const q of QUOTES.chains) {
    const want = PACK1.find((p) => p.ending === q.ending);
    assert.equal(q.lane, want.lane, `ending ${q.ending} lane`);
    assert.equal(q.file, want.file, `ending ${q.ending} file`);
  }
});

test('every quoted assertion is present verbatim in its live source file', () => {
  for (const q of QUOTES.chains) {
    const src = read(q.file);
    for (const quote of q.asserts) {
      // Strip any trailing `//` annotation. These used to be `// NOTE` markers
      // on the documented weak spots; now that those are closed the same
      // mechanism carries "this is the gate that replaced them" notes, so the
      // stripper matches any comment rather than one magic word.
      const needle = quote.replace(/\s*\/\/.*$/, '');
      assert.ok(src.includes(needle), `ending ${q.ending} (${q.file}) contains: ${needle.slice(0, 90)}`);
    }
  }
});

test('each chain asserts a terminal map, a pending gameover kind, and an inspector readback', () => {
  const pins = [
    { ending: 0, map: '"mapId": 19' },
    { ending: 1, map: '"mapId": 109' },
    { ending: 2, map: '"mapId": 110' },
    { ending: 3, map: '"mapId": 107' },
    { ending: 5, map: '"mapId": 108' },
    { ending: 8, map: '"mapId": 21' },
    { ending: 14, map: '"mapId": 31' },
    { ending: 15, map: '"mapId": 33' },
    { ending: 16, map: '"mapId": 33' },
    { ending: 17, map: '"mapId": 50' },
  ];
  for (const { ending, map } of pins) {
    const { file } = PACK1.find((p) => p.ending === ending);
    const src = read(file);
    assert.ok(src.includes(map), `ending ${ending}: inspector map pin ${map}`);
    assert.ok(src.includes('"wait": "gameover"'), `ending ${ending}: inspector wait pin`);
    assert.ok(src.includes('canvasVisible, true'), `ending ${ending}: canvas-visible pin`);
    assert.ok(src.includes('endingSightings.length > 0'), `ending ${ending}: sighting pin`);
  }
});

test('each chain asserts an exact native profile-bank transition (not just truthiness)', () => {
  const banks = [
    { ending: 0, needle: 'ending0 bit0 newly set' },
    { ending: 1, needle: 'endings.0 is 2' },
    { ending: 2, needle: '[6,0,0]' },
    { ending: 3, needle: '[10,0,0]' },
    { ending: 5, needle: '[34,0,0]' },
    { ending: 8, needle: 'ending8 bit newly set' },
    { ending: 14, needle: '[2,64,0]' },
    { ending: 15, needle: '[2,128,0]' },
    { ending: 16, needle: '[2,0,1]' },
    { ending: 17, needle: '[2,0,2]' },
  ];
  for (const { ending, needle } of banks) {
    const { file } = PACK1.find((p) => p.ending === ending);
    assert.ok(read(file).includes(needle), `ending ${ending}: bank pin ${needle}`);
  }
});

test('endings 3 and 5 pin exact ending text (as ending 1 now does too)', () => {
  const e3 = read('tests/headless/fresh-ending3-route.mjs');
  assert.ok(e3.includes('terminal.endingSightings.some((s) => s.includes(ENDING3_TEXT))'), 'ending3 exact-text sighting');
  assert.ok(e3.includes("export const ENDING3_TEXT = '엔딩3 [남겨진 자]'"), 'ending3 exact text pinned');
  assert.ok(e3.includes("sighting: terminal.endingSightings.find((s) => s.includes(ENDING3_TEXT))"), 'ending3 evidence sighting is the exact text');
  const e5 = read('tests/headless/fresh-ending5-route.mjs');
  assert.ok(e5.includes('terminal.endingSightings.some((s) => s.includes(ENDING5_TEXT))'), 'ending5 exact-text sighting');
  assert.ok(e5.includes("export const ENDING5_TEXT = '엔딩5 [시체들의 방]'"), 'ending5 exact text pinned');
  assert.ok(e5.includes("sighting: terminal.endingSightings.find((s) => s.includes(ENDING5_TEXT))"), 'ending5 evidence sighting is the exact text');
});

test('ending 16 is the kind-2 terminal (not gameover 3 like its neighbours)', () => {
  const src = read('tests/headless/fresh-ending16-route.mjs');
  assert.ok(src.includes("{ type: 'gameover', id: 2 }"), 'ending16 pins pending gameover id 2');
  assert.ok(!src.includes("{ type: 'gameover', id: 3 }"), 'ending16 never pins gameover id 3');
});

test('observedEndingsLive is runner-computed from validated evidence, never case-asserted', () => {
  const runner = read('scripts/qa-headless.mjs');
  assert.ok(
    runner.includes('const observedEndingsLive = unionSorted([provenEndings]);'),
    'observedEndingsLive = union of proven only',
  );
  assert.ok(
    runner.includes('endingEvidence = validateEndingEvidence(details, observed);'),
    'evidence validated against runner-observed state after the run',
  );
  assert.ok(
    runner.includes('if (status === \'PASS\')') && runner.includes('// Ending proof is validated against runner-observed state'),
    'validation happens inside the PASS branch, post-hoc',
  );
  for (const { lane } of PACK1) {
    void lane;
  }
  const casesSrc = read('tests/headless/cases.mjs');
  assert.ok(!casesSrc.includes('observedEndingsLive'), 'no chain case references observedEndingsLive');
});

test('a PASS is set by not-throwing; unproven evidence never flips it (gate goes INCOMPLETE instead)', () => {
  const runner = read('scripts/qa-headless.mjs');
  // runBody throw -> FAIL is the only in-run status transition; evidence
  // validation assigns endingEvidence.{proven,unproven} with no status write.
  assert.ok(runner.includes("status = 'FAIL';\n          failure = error;"), 'throw flips PASS to FAIL');
  assert.ok(
    runner.includes('missing browser-live evidence for ending(s):'),
    'unproven endings surface as an INCOMPLETE gate note, not a FAIL',
  );
  assert.ok(runner.includes('INCOMPLETE, never PASS.'), 'gate language pinned');
});

test('frozen pack-1 lanes do not use --require-ending (sole mention is an ending8 comment)', () => {
  const casesSrc = read('tests/headless/cases.mjs');
  const hits = casesSrc.split('--require-ending').length - 1;
  assert.equal(hits, 2, 'two --require-ending mentions in cases.mjs (ending8 comment + pack-2 comment)');
  assert.ok(
    casesSrc.includes('--filter fresh-ending8-timeout-native --workers 1 --require-ending 8'),
    'the single pack-1 mention is the optional ending8 standalone command',
  );
  const flagged = casesSrc
    .split('\n')
    .filter((line) => line.includes('--require-ending'));
  assert.equal(flagged.length, 2, 'two --require-ending lines in cases.mjs');
  assert.ok(
    flagged.some((line) => line.includes('fresh-ending8-timeout-native')),
    'one is the optional ending8 standalone command',
  );
  assert.ok(
    flagged.some((line) => line.includes('--game 2 --require-ending all')),
    'the other is the pack-2 validator comment, out of scope',
  );
  assert.ok(
    !flagged.some((line) => /fresh-chain-ending\d+-native/.test(line)),
    'no fresh-chain lane command uses --require-ending',
  );
  const cert = JSON.parse(read('tests/fixtures/certifications/certified.json'));
  // e9ca16f61 (chore(rop1): remove historical validation evidence and start
  // fresh checklist) retired pack-1's historical criterion together with its
  // run records. Pack 1 now carries source lane definitions only; the live
  // no-ending-gate rule is pinned by the --require-ending checks above.
  assert.deepEqual(
    Object.keys(cert.pack1).sort(),
    ['laneByEnding', 'totalEndingLanes'],
    'pack 1 carries source lane definitions only, no stored criterion or certification claims',
  );
  assert.ok(
    cert.honesty.includes('Pack 1 contains source lane definitions only, with no historical validation claims or run records.'),
    'the fixture states the fresh-checklist scope for pack 1',
  );
});

test('ending1 two weak spots are CLOSED (this test used to pin them as open)', () => {
  // Written when the weak spots were real: ending 1's sighting assert only
  // checked that SOME ending text was seen (length-only), and its evidence
  // envelope read back a generic gameover-wait string. So a drain that
  // sighted a DIFFERENT ending's text would have passed. Both are fixed in
  // tests/headless/fresh-ending1-driver.mjs, so these pins are inverted
  // rather than deleted -- they now prove the fix is present.
  const driver = read('tests/headless/fresh-ending1-driver.mjs');
  assert.ok(driver.includes('visible ending1 text sighted during drain'), 'length assert kept as well');
  assert.ok(
    driver.includes("s.includes('엔딩1 [종극]')"),
    'exact-text sighting gate present (the length-only weak spot is closed)',
  );
  assert.ok(!/const readback = '"wait": "gameover"';/.test(driver), 'generic readback is gone');
  assert.ok(
    driver.includes('const readback = driven.terminal.sighting;'),
    'evidence readback is the exact sighted line, not a generic envelope string',
  );
  // A move back -- the generic readback returning, or the exact gate
  // vanishing -- means ending 1 can again pass on another ending's text.
});
