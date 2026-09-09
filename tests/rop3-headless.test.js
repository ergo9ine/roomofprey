/** Unit coverage for the RoP3 proof-lane Node-side helpers that are pure and
 *  browser-independent: the pack-3 save/BGM contract constants, the title/menu
 *  tap geometry decoded from the served td/ bank, and the run-envelope refusal
 *  behaviour. The browser assertions themselves live in the cases.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  ROP3_PROFILE_KEY, ROP3_RUN_FORMAT, ROP3_RUN_KEY, ROP3_TITLE_BGM_ID,
  decodeRoP3RunStorage, rop3ItemBagIds, rop3MainMenuStartPoint,
  rop3StartMenuRowPoint, rop3TitleBgmUrl,
} from './headless/rop3-host-play.mjs';
import { rop3WaitVerdictKind } from './helpers/rop3-wait-walk.js';

test('rop3 proof lane uses the pack-3 storage namespace', () => {
  assert.equal(ROP3_RUN_KEY, 'roomofprey3.save.run');
  assert.equal(ROP3_PROFILE_KEY, 'roomofprey3.profile');
  assert.equal(ROP3_RUN_FORMAT, 'roomofprey3-native-save-v1');
});

test('title BGM is native track 0 served from assets3', () => {
  assert.equal(ROP3_TITLE_BGM_ID, 0);
  assert.match(rop3TitleBgmUrl(), /^\/assets3\/audio\/[0-9a-f]+\.ogg$/);
});

test('main-menu start point is the committed row-0 centre (82+76/2, 140+26/2)', () => {
  assert.deepEqual(rop3MainMenuStartPoint(), { x: 120, y: 153 });
});

test('start-menu rows decode distinct in-frame points from td/T_D_MM page 4', () => {
  const points = [0, 1, 2, 3, 4].map((row) => rop3StartMenuRowPoint(row));
  for (const p of points) {
    assert.ok(Number.isInteger(p.x) && p.x >= 0 && p.x <= 240, `row point x in frame (${p.x})`);
    assert.ok(Number.isInteger(p.y) && p.y >= 0 && p.y <= 400, `row point y in frame (${p.y})`);
  }
  assert.equal(new Set(points.map((p) => `${p.x},${p.y}`)).size, 5, 'five distinct start-menu row points');
});

test('decodeRoP3RunStorage refuses absent/corrupt/foreign envelopes', () => {
  assert.equal(decodeRoP3RunStorage(null), null);
  assert.equal(decodeRoP3RunStorage(''), null);
  assert.throws(() => decodeRoP3RunStorage('not-json'), /JSON|Unexpected/i);
  assert.throws(() => decodeRoP3RunStorage(JSON.stringify({ format: 'other' })), /corrupt\/foreign/);
});

test('rop3ItemBagIds reads the decoded item slots and tolerates null', () => {
  assert.deepEqual(rop3ItemBagIds({ item: { itemSlots: [54, 0] } }), [54, 0]);
  assert.deepEqual(rop3ItemBagIds({ item: { itemSlots: [] } }), []);
  assert.deepEqual(rop3ItemBagIds(null), []);
});

test('[P3-C20] rop3WaitVerdictKind classifies every literal producer', () => {
  const table = {
    'key:OK:advance': 'close',
    'key:OK:advance-page': 'page',
    'key:OK:advance:reveal': 'reveal',
    'key:OK:advance:dwell': 'dwell',
    'key:OK:skip:consume': 'skip',
    'key:down:select:shift:first': 'select-move',
    'key:down:select:shift:1': 'select-move',
    'key:OK:select:confirm': 'select-confirm',
    'key:OK:select:ignored': 'select-ignored',
    'key:OK:popup': 'popup',
    '120,200:advance': 'advance-tap',
    '120,200:advance-page': 'page',
    '120,200:popup': 'popup',
    '120,200:closeUp': 'closeUp',
    '96,331:select:move': 'select-move',
    '96,331:select:confirm': 'select-confirm',
    '25,389:skip:0x23': 'skip-arm',
    x: 'other',
  };
  for (const [input, expected] of Object.entries(table)) {
    assert.equal(rop3WaitVerdictKind(input), expected, `rop3WaitVerdictKind(${input})`);
  }
});

test('[P3-C20] app.js still publishes the exact softkey verdict literals the walker classifies', () => {
  const source = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(source.includes('canvas.dataset.rop3SoftkeyTap = `key:${mapped}:${verdict}`'), 'the keydown verdict producer');
  assert.ok(source.includes("'advance-page'"), 'the page verdict literal');
});