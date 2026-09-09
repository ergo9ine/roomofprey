/** Pack-1 minigame 3 (slate) success flag: the FIXED native table entry.
 *
 * The native MINIGAME_SUC_SWITCH table at 0x6e6a4 in libroomofprey1.arm32
 * is [104, 105, 106, 107, 108, 109, 109] (raw bytes, verified here). The
 * port used to carry `null` at index 3 and a VM guard that threw on an
 * id-3 success; both are gone, so id 3 latches 107 through the SAME writer
 * the other six ids use (vm.js resolveMinigame -> setSwitchEvent).
 *
 * The slate's own interaction loop still has no success path (session.js
 * never opens the success popup for ID3), so real play is unchanged: this
 * only makes the DATA match the native bytes and the completion arm
 * uniform. A move back to `null`/a throw-at-id-3 fails here.
 *
 * Native words: table @0x6e6a4; ExitMiniGame indexed write @0x54260 ->
 * setSwitchEvent @0x3b884. See .analysis/rop1/minigame3-flag-fix.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GameSession, MINIGAME_SUCCESS_FLAGS } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { SUCCESS_FLAGS, successFlagFor } from '../src/minigames/constants.js';
import { buildHostResolution } from '../src/minigames/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const NATIVE = [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)];

/* ---------------- the table equals the native seven bytes ---------------- */
test('rop1 minigame3: both flag tables equal the native bytes @0x6e6a4', () => {
  // The audit prose once mistyped this table as [105,106,106,107,108,109,110];
  // the raw binary offset is the ground truth.
  assert.deepEqual(NATIVE, [104, 105, 106, 107, 108, 109, 109], 'native SUC table bytes');
  assert.equal(BIN.readUInt8(0x6e6a4 + 3), 107, 'native SUC[3] is 107');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], NATIVE, 'vm.js MINIGAME_SUCCESS_FLAGS equals native');
  assert.deepEqual([...SUCCESS_FLAGS], NATIVE, 'minigame module SUCCESS_FLAGS equals native');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'index 3 is 107, never null');
});

/* ------------- the module's public completion path raises 107 ------------- */
test('rop1 minigame3: module completion path grants 107 with no special case', () => {
  assert.equal(successFlagFor(3, 'success'), 107, 'successFlagFor id 3 returns the native bit');
  assert.equal(successFlagFor(3, 'return'), null, 'return still grants nothing');
  assert.equal(successFlagFor(3, 'timeout'), null, 'timeout still grants nothing');
  const res = buildHostResolution({ id: 3, outcome: 'success' });
  assert.equal(res.successFlag, 107, 'buildHostResolution carries 107');
  assert.equal(res.setFlag, 107, 'the host/core is told to write 107');
});

/* --------------- the VM completion arm writes 107 and does not throw ------ */
test('rop1 minigame3: completing id 3 through resolveMinigame sets 107', () => {
  // Lean synthetic seam (same shape as tests/rop1-slate-success.test.js):
  // entry condition chunk dispatches func 1 = op19(gameIdx 3) + op55.
  const synthMap = {
    id: 900,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '370501' }, { id: 1, hex: '1303370601' }] },
    strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [synthMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.inspect(1), true, 'inspect dispatch accepted');
  session.tick();
  assert.equal(session.snapshot().wait, 'loader', 'old event retires into loader8 without a mini yet');
  session.tick();
  assert.equal(session.snapshot().pendingRequest.id, 3, 'pending minigame is id 3');
  assert.equal(getSwitchEvent(session.game, 107), 0, 'bit 107 clear before completion');

  // No throw: id 3 shares the exact writer the other six ids use.
  session.resolveMinigame({ id: 3, outcome: 'success' });

  assert.equal(getSwitchEvent(session.game, 107), 1, 'bit 107 latched');
  const flagEffects = session.drainEffects().filter((e) => e.type === 'minigameResult');
  assert.equal(flagEffects.length, 1, 'one minigameResult effect');
  assert.equal(flagEffects[0].outcome, 'success');
  assert.equal(flagEffects[0].flagSet, 107, 'effect reports the native bit');
});

/* ---------------------- the route gate reader sees it --------------------- */
test('rop1 minigame3: a cond-11 gate on 107 now reads the latched bit', () => {
  const reader = { kind: 'cond', code: 11, operands: [107, 255, 255], offset: 0 };
  const session = new GameSession({
    mapsJson: { maps: [] },
    spritesJson: { sprites: [] },
    imageDimensions: {},
  });
  assert.equal(session.evaluateCondition(reader, 0), false, 'gate closed while bit 107 is clear');

  // Raise it the way the fixed completion arm does, then re-read.
  setSwitchEvent(session.game, 107, 1);
  assert.equal(session.evaluateCondition(reader, 0), true, 'gate opens once 107 is latched');
  // The corpus itself has no cond-11 gate on 107 (the raw scan is pinned in
  // the analysis doc); this synthetic reader is the canonical native gate
  // shape and proves the writer/reader contract end to end.
});
