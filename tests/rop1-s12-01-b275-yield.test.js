/**
 * S12-01: Approved ROP1-B275 keeps the keyword write corrected in the first
 * cycle but must keep every removed op56 instruction's frame yield.
 * Native evidence: EventMgr_onFunctions 0x388a0, op56 entry at 0x389fc
 * (bl EventMgr_setSwitch 0x380fc, then b 0x389bc returning !!_bSkipEvent),
 * EventMgr_setSwitch 0x380fc op56 arm at 0x381b0 (getSwitchKeyword, bgt
 * return without a write when old > 1, else setSwitchKeyword), and
 * EventMgr_doInterpreteScrit 0x39024 (0x39064 bl EventMgr_onFunctions,
 * cmp r0,#0 at 0x39068, bne next opcode else pop): a 0 return ends the
 * frame, so every op56(id,1) costs one frame in both cycles regardless of
 * the keyword store.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchKeyword } from '../src/game/state.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function firstEntryFrames(mapId, clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(mapId);
  const frameSeq = [];
  function note() {
    const s = session.snapshot();
    frameSeq.push(`${s.wait}:${s.funcId}:${s.pc}`);
    return s;
  }
  let s = note();
  let guard = 0;
  while (s.status === 'waiting' && guard++ < 2000) {
    if (s.wait === 'dialogue') { session.advanceDialogue(); s = note(); }
    else if (s.wait === 'popup') { session.dismissPopup(); s = note(); }
    else if (s.wait === 'select') { session.respondSelect(0); s = note(); }
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); s = note(); }
    session.tick();
    s = note();
  }
  assert.equal(s.status, 'done', `map ${mapId} first entry finishes at clear count ${clearCount}`);
  return { session, frameSeq };
}

test('S12-01: first-cycle first entry matches the second cycle frame for frame while B275 stays corrected', () => {
  const expected = new Map([
    [27, [45]], [28, [74]], [30, [75]], [31, [76, 77]],
  ]);
  for (const [mapId, ids] of expected) {
    const first = firstEntryFrames(mapId, 0);
    const second = firstEntryFrames(mapId, 1);
    assert.deepEqual(first.frameSeq, second.frameSeq,
      `map ${mapId}: first-cycle and second-cycle first-entry frames (yields included) are identical`);
    for (const id of ids) {
      assert.equal(getSwitchKeyword(first.session.game, id), 0,
        `map ${mapId} keyword ${id} stays unwritten at clear count 0 (B275 kept)`);
      assert.equal(getSwitchKeyword(second.session.game, id), 1,
        `map ${mapId} keyword ${id} registers at clear count 1`);
    }
  }
});
