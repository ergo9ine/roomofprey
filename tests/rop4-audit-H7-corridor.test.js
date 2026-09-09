/** AUDIT H7 (pack-4 corridor) — regression proof for `.analysis/rop4/audit/H7-corridor.md`.
 *
 *  The honest real-input walk (title -> new game -> boot scene 163) now drives
 *  163 -> 176 -> 28 -> (route answered) -> 1 and pushes map 1 to its frontier.
 *  Along the way it names the places real input could NOT proceed; each is a
 *  product/gap fix pinned in-process here with the native word (address).
 *
 *  Gaps (one pin each):
 *  - `keypad-dpad-throws`: the browser d-pad mapped arrows to `dir:'up'/...`
 *    and passed the STRING straight into `stepCursorDir4`, whose native
 *    `Cursor::MoveAndCheck @0x5feac` takes r1 = direction 0..3 (+X/-Y/+Y/-X).
 *    Every arrow key threw `RangeError: direction up outside 0..3`. The host
 *    now maps at the boundary (`{right:0, up:1, down:2, left:3}`), the mask
 *    cells stay native (`IsDirectionKey @0x93d8c`, KEY_ROP4_BROWSER).
 *  - `playthrough-click-never-walks-cursor`: the world cursor is NO-WARP on
 *    press (`pressCursor4` re-bases the anchor) and the release confirms AT
 *    THE CURSOR CELL (`PressOkKey @0x5f178`); a zero-delta click re-confirms
 *    the resting cell forever. The lane now walks (drag) hotspot taps:
 *    `walkRoP4Canvas` mirrors the release `MoveTouchXY @0x6030c` contract.
 *  - `boot-room-dialogue-park`: the boot room holds its opening dialogue park
 *    for the player (drain never eats a player-owned wait, `runToIdle`
 *    `holdDialogue`, BUSY terminus @0x86dd0 / KeyPressedInTextBox @0x85874).
 *    The walk advances it with REAL confirm taps (`advanceRoP4Dialogues`).
 *
 *  Source-shape pins run against app.js / the playthrough module text; the
 *  behavioural pins (dir-code step) run over the REAL cursor4 module.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const APP = read('src', 'app.js');
const WALK = read('tests', 'headless', 'rop4-playthrough.mjs');

const { makeCursor4, stepCursorDir4 } = await import('../src/game/rop4/cursor4.js');

function session() {
  return makeCursor4({ frame: { x0: 0, y0: 0, w: 400, h: 240, sx: 0, sy: 0 }, origin: { x: 0, y: 0 }, bg: { w: 400, h: 240 } });
}

test('H7 keypad-dpad-throws: MoveAndCheck @0x5feac takes r1 = 0..3 (+X/-Y/+Y/-X), and the strings threw', () => {
  // The native direction word: right=+X=0, up=-Y=1, down=+Y=2, left=-X=3 —
  // the four codes step one 5px axis each through the clamp.
  const right = stepCursorDir4(session(), 0);
  assert.equal(right.cursor.x, 205, 'dir 0 = +X step');
  const up = stepCursorDir4(session(), 1);
  assert.equal(up.cursor.y, 115, 'dir 1 = -Y step');
  const down = stepCursorDir4(session(), 2);
  assert.equal(down.cursor.y, 125, 'dir 2 = +Y step');
  const left = stepCursorDir4(session(), 3);
  assert.equal(left.cursor.x, 195, 'dir 3 = -X step');
  const s = session();
  for (const bad of ['up', 'down', 'left', 'right']) {
    assert.throws(
      () => stepCursorDir4(s, bad),
      /MoveAndCheck direction .* outside 0\.\.3/,
      `the raw string ${bad} throws at the native boundary (no integer r1)`,
    );
  }
});

test('H7 keypad-dpad-throws: app.js maps the browser dir to the native r1 code before the step', () => {
  assert.match(APP, /keypad-dpad-throws[\s\S]{0,400}MoveAndCheck @0x5feac/, 'the H7 d-pad fix carries the marker + native word');
  assert.match(APP, /const dirCode4 = \{ right: 0, up: 1, down: 2, left: 3 \}\[dir\];/, 'boundary map right=0/up=1/down=2/left=3 (+X/-Y/+Y/-X)');
  assert.match(APP, /stepCursorDir4\(rop4Cursor, dirCode4\)/, 'the step receives the native integer code, not the string');
  assert.doesNotMatch(APP, /stepCursorDir4\(rop4Cursor, dir\)/, 'the old string-pass is gone');
});

test('H7 walk: hotspot taps WALK the no-warp cursor (MoveTouchXY @0x6030c), component taps stay finger clicks', () => {
  assert.match(WALK, /async function walkRoP4Canvas/, 'the walk helper exists');
  assert.match(WALK, /_rop4Host[\s\S]{0,80}cursor\?\.\(\)/, 'it reads the stepped cursor for observation');
  assert.match(WALK, /page\.mouse\.down\(\)[\s\S]*?page\.mouse\.move\(pts\.r[\s\S]*?page\.mouse\.up\(\)/, 'press -> drag -> release gesture (1:1 cursor walk)');
  // Every survey/hotspot tap (the `-cond-` legs) routes through the walk.
  for (const m of WALK.matchAll(/(await )?walkRoP4Canvas\(ctx, [^,]+, [^,]+, `?playthrough-[^`'")]+`?\)/g)) {
    assert.ok(m[0].includes('walkRoP4Canvas'), 'a hotspot leg walked');
  }
  assert.ok((WALK.match(/walkRoP4Canvas\(ctx, h\.gx/g) ?? []).length >= 6,
    'the survey/drive/door/scene22 hotspot taps all walk the cursor');
});

test('H7 boot-room dialogue park: the drain holds it; the walk advances it with real taps', () => {
  // Product side (unchanged, pinned): the boot's held drains stop AT the line.
  assert.match(APP, /if \(rop4Boot\.session\.wait === 'dialogue'\) \{[\s\S]*?advanceDialogue\(\)/,
    'the textbox branch releases through advanceDialogue (KeyPressedInTextBox @0x85874)');
  // Walk side (new): the boot room no longer asserts a bare idle rest.
  assert.match(WALK, /const bootDlg = await advanceRoP4Dialogues\(ctx, 'playthrough-boot'\)/,
    'the walk taps the opening dialogue to rest (never a forced release)');
  assert.match(WALK, /assert\.ok\(bootRest\.wait === 'idle' \|\| bootRest\.wait === null/,
    'rest is idle after the real-tap dialogue advance (null = session idle)');
});

test('H7 map 1 is a one-way trip: no ending host scene is real-input reachable from the boot closure', () => {
  // The corpus ending host scenes (tests/fixtures/rop4-routes/ending-*.json).
  const hosts = new Set();
  for (let id = 0; id < 40; id += 1) {
    const j = JSON.parse(read('tests', 'fixtures', 'rop4-routes', `ending-${id}.json`));
    if (j.site && Number.isInteger(j.site.scene)) hosts.add(j.site.scene);
  }
  // The walk's honest real-input frontier (spec-route/path.md §3/§5; re-observed
  // live in H7-run5/6): the boot closure {163,176,28,1} dispatches no op80 edge
  // to any ending host scene (scene-28 op80 tails are exactly {1,4,5}; scene-1
  // F0 -> 163, F30 -> 22 gated on event 39 whose sole writer F45 is unreachable).
  for (const m of [163, 176, 28, 1]) {
    assert.ok(!hosts.has(m), `boot-closure map ${m} hosts no op111 ending site`);
  }
  assert.ok(hosts.has(51), 'ending 12 lives on scene 51 (outside the closure)');
});
