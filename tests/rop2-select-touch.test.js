/** Pack-2 select answered BY TOUCH: registry + corpus pins (no browser).
 *
 * Owns: this file. Reads: tests/headless/cases.mjs (registry shape),
 * tests/headless/rop2-select-touch.mjs (the case + its corpus oracle), the
 * analysed RoP2 corpus (live decode — never a re-typed operand).
 *
 * The browser-live proof itself runs under scripts/qa-headless.mjs by filter
 * (`--filter rop2-select-touch`); this file pins everything that can be
 * pinned without a browser so a stale registration or a drifted oracle fails
 * fast:
 *  - the `rop2-select-touch` case is registered with the FULL phone profile
 *    (viewport, dsf, isMobile, hasTouch, UA, mobile tag — the same shape
 *    tests/mobile-parity asserts), layer browser-live, and a function run;
 *  - the case's corpus oracle matches a LIVE decode of the scene-driven
 *    site (85/F1 op65 operands), including the trailing select-switch ids,
 *    so the answered row names the switch the native commit writes;
 *  - the staged labels resolve through the real scene-string catalog.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { cases } from './headless/cases.mjs';
import {
  ROP2_SELECT_TOUCH_EXPECT as EXPECT,
  ROP2_SELECT_TOUCH_PROFILE as PROFILE,
  rop2SelectTouch,
} from './headless/rop2-select-touch.mjs';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { roP2SceneString } from './headless/rop2-surface-menu.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
function loadCorpus() {
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    const abs = `${ROOT}/${p}`;
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return null;
}

test('rop2-select-touch is registered on the FULL phone profile (browser-live, touch)', () => {
  const live = cases.find((c) => c.id === 'rop2-select-touch');
  assert.ok(live, 'rop2-select-touch present in the registry');
  assert.equal(live, rop2SelectTouch, 'registry entry is the owned case object');
  assert.equal(live.layer, 'browser-live', 'browser-live layer');
  assert.equal(typeof live.run, 'function', 'run is a function');
  assert.deepEqual(live.contextOptions.viewport, { width: 390, height: 844 }, 'phone viewport');
  assert.equal(live.contextOptions.deviceScaleFactor, 3, 'dsf');
  assert.equal(live.contextOptions.isMobile, true, 'isMobile flag');
  assert.equal(live.contextOptions.hasTouch, true, 'hasTouch');
  const ua = String(live.contextOptions.userAgent ?? '');
  assert.ok(ua.includes('Android') && ua.includes('Mobile'), 'phone UA');
  for (const tag of ['mobile', 'touch', 'rop2', 'select']) {
    assert.ok(live.tags.includes(tag), `${tag} tag`);
  }
  assert.deepEqual(live.contextOptions, {
    ...PROFILE,
    viewport: { ...PROFILE.viewport },
  }, 'case profile equals the owned profile constant');
});

test('rop2-select-touch oracle matches the live corpus decode of the 85/F1 op65 site', () => {
  const json = loadCorpus();
  assert.ok(json, 'RoP2 corpus staged');
  const scenario = loadRoP2Scenario(json);
  const scene = scenario.byScene.get(EXPECT.scene);
  assert.ok(scene, `scene ${EXPECT.scene} present`);
  const f1 = scene.functions.chunks.find((c) => c.id === 1);
  assert.ok(f1, 'func 1 present');
  const ops = decodeRoP2Function(f1.hex, { mapId: EXPECT.scene, chunkId: 1 })
    .filter((i) => i.opcode === EXPECT.op);
  assert.equal(ops.length, 1, 'exactly one op65 in 85/F1');
  assert.deepEqual([...ops[0].operands], [...EXPECT.operands], 'site operands (timer, body, labels, switch ids)');
  const choiceCount = EXPECT.op === 64 ? 3 : 2;
  assert.equal(EXPECT.operands[0], EXPECT.timerSec, 'timer operand is the untimed 0 (no countdown race)');
  assert.equal(EXPECT.operands[1], EXPECT.bodyTextId, 'body text operand');
  assert.deepEqual([...EXPECT.operands.slice(2, 2 + choiceCount)], [...EXPECT.labelTextIds], 'label operands');
  assert.deepEqual([...EXPECT.operands.slice(2 + choiceCount)], [...EXPECT.selectIds], 'trailing select-switch ids');
  assert.equal(EXPECT.selectIds[EXPECT.answerRow], EXPECT.answerSwitchId,
    'the answered row names the committed switch');
});

test('rop2-select-touch staged labels resolve through the scene-string catalog', () => {
  const [l0, l1] = EXPECT.labelTextIds.map((id) => roP2SceneString(EXPECT.scene, id));
  assert.ok(l0 && l0.length > 0, 'option 0 label non-empty');
  assert.ok(l1 && l1.length > 0, 'option 1 label non-empty');
  assert.notEqual(l0, l1, 'two distinct staged options');
  assert.ok(EXPECT.answerRow === 0 || EXPECT.answerRow === 1, 'answer row is a real op65 row');
  assert.notEqual(EXPECT.answerRow, 0, 'the answered row is non-default (cursor must move)');
});
