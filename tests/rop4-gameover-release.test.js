/** RoP4 gameover-park release (RoP4 job): why fifteen routes park one instruction
 * short of their ending, and which side owns the fix.
 *
 * Verdict: REPLAY LIMITATION. The port implements the release
 * (`RoP4GameSession.resolveGameOver`, modelled on `FreeGameOver @0x809a0`);
 * the route replay's drain stops at the `gameover` wait and never calls it
 * (see `tests/fixtures/rop4-routes/_replay.mjs`:156 — `gameover` returns
 * instead of resolving — plus the stale header there claiming resolution is
 * "unmapped"). The VM + host path already walks past the park live (proved
 * below and in `tests/rop4-gameover.test.js`).
 *
 * Release chain (address per step; VA == file offset):
 * - ARM: op26 body `@0x8b1fc` -> `bl LoadGameOver @0x80f6c` (`@0x8b208`, sole
 *   caller binary-wide) writes busy `[EventMgr+0x141] := 0` (`@0x809e4`,
 *   mode r1 = 0 `@0x80fa0`), column `+0x143` := 0 (`@0x80fa8`), frame
 *   `+0x184` := 0 (`@0x809e0`). Argless — no ending id exists at the park.
 * - HOLD: `TickMovie` case 26 `@0x870c0` stays BUSY while `+0x141 != 0xFF`
 *   (`ldrb @0x870c0; cmp #0xff @0x870c4; bne HOLD` via `@0x86d88`).
 * - PUMP (host/render side): `DrawGameOver @0x81864` paints column `+0x143`,
 *   bumps frame (`@0x81904`), rolls past `SP_GetMaxFrame @0xc993c`
 *   (`bl @0x81914`; roll `@0x81920-938`).
 * - CLEAR: column > 3 tails to `FreeGameOver @0x809a0` (`b @0x809a0`
 *   `@0x8196c`/`@0x819a4`), which is the SOLE `0xFF` writer: `+0x141 := 0xFF`
 *   (`@0x809b8` = the TickMovie-26 release), `+0x143` cleared (`@0x809bc`).
 *   The only other `+0x141` writer binary-wide is the mode store `@0x809e4`;
 *   the mode-2 immediate-free arm (`b @0x809a0 @0x809ec`) is unreachable
 *   from LoadGameOver. So: who writes 0xFF is FreeGameOver, when is after
 *   the column pump rolls past 3.
 * - PORT: `resolveGameOver` (`src/game/rop4/vm-rop4.js`) models exactly that
 *   release (busy := 0xFF, column cleared, `gameoverResolve` effect, same
 *   chunk resumes so the scripted op111 unlock runs live). Host callers:
 *   `resolveGameover` (`src/game/rop4/boot.js`:753) and `confirmGameOver`
 *   (`src/app.js`:9352).
 *
 * Control group (the three that arrive — endings 37/38/39): gallery chunks
 * whose op111 site has NO op26 predecessor (e.g. ending 37 F1:
 * `op16@0, op115@2, op72@4, op16@8, op111@10, ...`), so the drain never
 * parks. Every parked death chunk scripts `[..., 26, 111(id), 72, 72, ...]`
 * (e.g. ending 7: `op26@92`, site `op111[7]@93`).
 *
 * No image is ever opened here (ids, effects, state writes only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { ROP4_GAMEOVER_RELEASED } from '../src/render/rop4/endingscreen.js';

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Death shape `[26, 111(7)]` (op26 `1a`, op111[7] `6f07`) — the parked pattern. */
const DEATH_HEX = '1a6f07';
/** Gallery shape `[111(37)]` (`6f25`) — no op26 predecessor, the control group. */
const GALLERY_HEX = '6f25';

test('rop4 park: death chunk parks with op111 as the very next instruction', () => {
  const session = freshSession([synthMap(201, DEATH_HEX)]);
  const snap = session.loadMap(201);
  assert.equal(snap.wait, 'gameover');
  const head = session.funcQueue[0];
  assert.ok(head && head.pc < head.instructions.length, 'chunk is held mid-run, not drained');
  assert.equal(head.instructions[head.pc].opcode, 111, 'the next instruction is the op111 site');
  assert.equal(head.instructions[head.pc - 1].opcode, 26, 'the executed one is the op26 park');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.some((e) => e.type === 'ending'), false, 'no unlock fires at the park');
});

test('rop4 park: resolveGameOver releases the hold and the scripted op111 runs live', () => {
  const session = freshSession([synthMap(202, DEATH_HEX)]);
  session.loadMap(202);
  const mark = session.effects.length;
  session.resolveGameOver();
  // FreeGameOver release word, modelled (busy +0x141 := 0xFF @0x809b8).
  assert.equal(session.gameoverHold.busy, ROP4_GAMEOVER_RELEASED);
  const fresh = session.effects.slice(mark).map((e) => e.type);
  assert.deepEqual(
    fresh,
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
    'release, then the scripted unlock + quicksave tail — the replay arrival criteria',
  );
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.equal(ending.endingId, 7);
  assert.equal(getSwitchEnd(session.profile, 7, ROP4_ENDING_LAYOUT), 1, 'profile end-bit set');
});

test('rop4 park: control group — gallery chunk with no op26 arrives with no resolve', () => {
  const session = freshSession([synthMap(203, GALLERY_HEX)]);
  session.loadMap(203);
  session.tick();
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual(
    ending ? { endingId: ending.endingId, unlocked: ending.unlocked } : null,
    { endingId: 37, unlocked: true },
    'endings 37/38/39 arrive because nothing parks ahead of their site',
  );
  assert.equal(getSwitchEnd(session.profile, 37, ROP4_ENDING_LAYOUT), 1);
  assert.notEqual(session.snapshot().wait, 'gameover', 'no gameover wait ever armed');
});

test('rop4 park: the replay drain arm stops at gameover without resolving (harness, not VM)', () => {
  // Mirrors tests/fixtures/rop4-routes/_replay.mjs drainSession:156
  // (`gameover` -> return) without importing sibling-owned harness code.
  const session = freshSession([synthMap(204, DEATH_HEX)]);
  session.loadMap(204);
  let stopped = null;
  for (let steps = 0; steps < 9000; steps += 1) {
    if (session.error) { stopped = 'halt'; break; }
    const snap = session.snapshot();
    if (snap.wait === null && (snap.queue ?? []).length === 0) { stopped = 'idle'; break; }
    if (snap.wait === 'gameover') { stopped = 'gameover'; break; }
    session.tick();
  }
  assert.equal(stopped, 'gameover', 'the harness arm parks exactly where the 15+11 routes park');
  assert.equal(session.effects.some((e) => e.type === 'ending'), false, 'stopping there never runs the site');
  // Same session, one host call later: the site runs. The park was releasable.
  session.resolveGameOver();
  assert.equal(session.effects.some((e) => e.type === 'ending' && e.endingId === 7), true);
});
