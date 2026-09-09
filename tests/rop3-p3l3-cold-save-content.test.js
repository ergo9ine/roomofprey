/** Reachable pre-game save after the shipped introduction.
 *
 * Cold Options digit 3 is GameMenu_select(1) @0x55cc4, which tails to
 * KeywordMenu_OnMsgOpen @0x6c94c. CollMain_loadRes @0x8dcfc is what loads
 * item slot 6. CSV_getByte @0x6a6e0 then faults on the null slot, so the old
 * Options → KeywordMenu → TimeLine → SysMenu save is not a route.
 *
 * This file plays through to map 1, quits from System, opens pre-game
 * SysMenu without selecting tab 1, and saves. playTimeMs is that intro.
 * It is not the cold TimeLine epoch clamp 0x15752618. ORIGINAL-BUG
 * P3-P3L3-01 still sits on the timeline arm, and ORIGINAL-BUG P3-S07-19
 * still sits on the save arm. The marker test checks both comments.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { decodeProfileSave, decodeRunSave } from '../src/game/rop3/saves3.js';
import { bootRoP3 } from './helpers/rop3-s12-boot.js';
import { reachPregameLeaf } from './helpers/rop3-s07-pregame-route.js';

const CLAMPED_PLAYTIME_MS = 0x15752618; // GameFrame_PlaytimeForRank @0x4f7c4

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

async function driveReachedSave() {
  const app = await bootRoP3();
  await reachPregameLeaf(app, 'sys', { titleSkip: 'corner' });
  const { flushFrames, key, ds, store } = app;
  key('ArrowDown');
  key('Enter');
  await flushFrames(20);
  if (ds().rop3Quicksave !== 'saved') {
    throw new Error(`save did not finish (quicksave=${ds().rop3Quicksave} popup=${ds().rop3MenuPopup})`);
  }
  const raw = store.get('roomofprey3.save.run');
  if (!raw) throw new Error('roomofprey3.save.run was not written');
  return JSON.parse(raw);
}

test('played intro save writes map 1 and the intro playtime, not the cold TimeLine epoch clamp', async () => {
  const out = await driveReachedSave();
  assert.equal(out.format, 'roomofprey3-native-save-v1');
  const dg = decodeRunSave(fromHex(out.dg_u));
  const kg = decodeProfileSave(fromHex(out.kg_h));
  assert.equal(dg.mapId, 1, 'the played room is map 1');
  assert.ok(kg.saveCnt >= 1, `GameData_incSaveCnt, got ${kg.saveCnt}`);
  assert.equal(kg.timeLCnt, 0, 'this route never opens TimeLine');
  assert.equal(kg.clearCnt, 0);
  assert.equal(kg.rankTimeMs, CLAMPED_PLAYTIME_MS, 'fresh _lRankTime stays at the init value');
  assert.equal(kg.missionSwitchBytes[1] & 0x02, 0, 'mission 9 is only the cold TimeLine epoch side effect');
  assert.ok(
    kg.playTimeMs > 0 && kg.playTimeMs < CLAMPED_PLAYTIME_MS,
    `intro playtime must not be the epoch clamp, got ${kg.playTimeMs}`,
  );
});

test('rop3OpenLeaf timeline arm and rop3SysActivate save arm carry ORIGINAL-BUG P3-P3L3-01 and P3-S07-19 markers', () => {
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

  const leafStart = appSrc.indexOf('function rop3OpenLeaf(');
  const leafEnd = appSrc.indexOf('function rop3SysActivate(', leafStart);
  assert.ok(leafStart >= 0 && leafEnd > leafStart, 'rop3OpenLeaf slice located');
  const leafBlock = appSrc.slice(leafStart, leafEnd);
  const tlIdx = leafBlock.indexOf("else if (kind === 'timeline')");
  const sysIdx = leafBlock.indexOf("else if (kind === 'sys')", tlIdx);
  assert.ok(tlIdx >= 0 && sysIdx > tlIdx, 'timeline arm located');
  assert.match(
    leafBlock.slice(tlIdx, sysIdx),
    /rop3PauseForTitleTimeline\(g\)/,
    'cold-route timeline arm calls the marked PlaytimePause(1) helper',
  );
  const pauseStart = appSrc.indexOf('function rop3PauseForTitleTimeline(g) {');
  const pauseEnd = appSrc.indexOf('function rop3PlaytimeSlice(dtMs) {', pauseStart);
  assert.ok(pauseStart >= 0 && pauseEnd > pauseStart, 'rop3PauseForTitleTimeline located');
  assert.match(
    appSrc.slice(pauseStart, pauseEnd),
    /\/\/\s*ORIGINAL-BUG\s+P3-P3L3-01:/,
    'cold-route helper carries ORIGINAL-BUG P3-P3L3-01 marker',
  );

  const start = appSrc.indexOf('function rop3SysActivate(r) {');
  const end = appSrc.indexOf('function rop3HelpLines(page) {', start);
  assert.ok(start >= 0 && end > start, 'rop3SysActivate slice located');
  const block = appSrc.slice(start, end);
  const saveIdx = block.indexOf("if (row?.action === 'save')");
  const saveEnd = block.indexOf("if (row?.action === 'help')", saveIdx);
  assert.ok(saveIdx >= 0 && saveEnd > saveIdx, 'save arm located');
  assert.match(
    block.slice(saveIdx, saveEnd),
    /\/\/\s*ORIGINAL-BUG\s+P3-S07-19:/,
    'cold-route save row carries ORIGINAL-BUG P3-S07-19 marker',
  );
});
