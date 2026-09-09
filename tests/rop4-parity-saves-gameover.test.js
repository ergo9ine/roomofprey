/** Pack-4 native parity (`[rop4-parity-saves]`): the DEATH ROLL (op26) and the activity LIFECYCLE words.
 *
 *  Vectors: `tools/rop-audit/rop4-gameover-cpu.py` runs the REAL `EventMgr::DrawGameOver @0x81864` (and its
 *  tail `FreeGameOver @0x809a0`) under Unicorn with only the sprite-engine leaves stubbed (SP_DrawSprite_Res
 *  records its arguments, SP_GetMaxFrame returns the staged def's per-action sequence counts) and writes
 *  `tests/fixtures/rop4-parity-saves/gameover-vectors.json`. Replayed here against
 *  `src/render/rop4/gameover.js`.
 *
 *  The lifecycle half pins `GameFrame::Pause/Resume`, the char-menu family, `Inventory::Pause/Resume` and
 *  `BaseFrame::Pause/Resume` words (disassembly-only: the frame-stack virtuals reach the live SoundMgr and are
 *  not Unicorn-practical; the classification they imply is exercised host-level in
 *  tests/rop4-parity-saves-host-flow.test.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_GAMEOVER_PUMPS, rop4GameOverMaxFrames, startRoP4GameOverRoll, stepRoP4GameOverRoll, resolveRoP4GameOverFrame,
} from '../src/render/rop4/gameover.js';
import { loadRoP4SpriteDef } from '../src/render/rop4/spritedef.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const hex = (n) => n.toString(16).padStart(8, '0');
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'gameover-vectors.json'), 'utf8'));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, String(p).replace(/^\/assets4\//, '')), 'utf8'));

/* ================================ the death roll ================================ */

test('native words: DrawGameOver draws at the display centre with leaf 0x12, bumps the frame, rolls the column, frees past column 3', () => {
  assert.equal(hex(u32(0x81868)), 'e5d03141', 'ldrb r3,[r0,#0x141] — the hold byte gates the whole routine');
  assert.equal(hex(u32(0x818b8)), 'e08cc0ce', 'x = [disp+0xa] + ([disp+0xe] >> 1)');
  assert.equal(hex(u32(0x818d0)), 'e088e0ce', 'y = [disp+0xc] + ([disp+0x10] >> 1)');
  assert.equal(hex(u32(0x818d8)), 'e3a0e012', 'mov lr,#0x12 — the centre anchor leaf');
  assert.equal(branchTarget(0x818e8), 0xca404, 'bl SpriteMgr::SP_DrawSprite_Res');
  assert.equal(hex(u32(0x818f8)), 'e2837001', 'add r7,r3,#1 — frame + 1');
  assert.equal(hex(u32(0x81904)), 'e5c47184', 'strb r7,[r4,#0x184] — the frame counter is bumped AFTER the draw');
  assert.equal(branchTarget(0x81914), 0xc993c, 'bl SP_GetMaxFrame');
  assert.equal(hex(u32(0x81934)), 'c5c45184', 'strbgt r5,[r4,#0x184] — frame := 0 on overflow');
  assert.equal(hex(u32(0x81938)), 'c5c42143', 'strbgt r2,[r4,#0x143] — column + 1');
  assert.equal(hex(u32(0x81950)), 'e3530403', 'cmp r3,#0x3000000 — column > 3');
  assert.equal(hex(u32(0x81954)), 'ca000001', 'bgt');
  assert.equal(branchTarget(0x8196c), 0x809a0, 'b EventMgr::FreeGameOver');
  assert.equal(hex(u32(0x809b8)), 'e5c10141', 'strb 0xFF,[+0x141] — FreeGameOver sets the release byte');
  assert.equal(hex(u32(0x809c0)), 'e5c10143', 'column := 0');
});

test('Unicorn vectors: the roll draws 68 times, releases on the 68th pump, never draws after the release', () => {
  assert.deepEqual(fx.maxFrames, [6, 15, 39, 4]);
  assert.equal(fx.releasedAtPump, 68);
  assert.equal(fx.totalDraws, 68);
  assert.equal(ROP4_GAMEOVER_PUMPS, 68);
  let roll = startRoP4GameOverRoll();
  for (const rec of fx.pumps) {
    if (!rec.drew) { assert.equal(rec.released, false, `pump ${rec.pump} after the release does nothing`); continue; }
    assert.deepEqual([roll.column, roll.frame], [rec.draw.column, rec.draw.frame], `pump ${rec.pump}: the (column, frame) that is drawn`);
    roll = stepRoP4GameOverRoll(roll, fx.maxFrames);
    assert.equal(roll.released, rec.released, `pump ${rec.pump}: release flag`);
    assert.equal(roll.pumps, rec.pump);
    if (!rec.released) assert.deepEqual([roll.column, roll.frame], [rec.column, rec.frame], `pump ${rec.pump}: counters after the bump`);
  }
});

test('the staged def reproduces the native column bound [6,15,39,4] (SP_GetMaxFrame @0xc993c)', async () => {
  const { def } = await loadRoP4SpriteDef(fetchJson, 'df1535_0');
  assert.deepEqual(rop4GameOverMaxFrames(def), fx.maxFrames);
});

test('every vector draw lands on the display centre (anchor 0x12), the port resolves the same anchor', async () => {
  const { def } = await loadRoP4SpriteDef(fetchJson, 'df1535_0');
  const pixels = await fetchJson('images/df1499_0.json');
  const { x: dx, y: dy, w, h } = fx.display;
  for (const rec of fx.pumps.filter((p) => p.drew)) {
    assert.equal(rec.draw.x, dx + (w >> 1), 'x = disp.x + width/2');
    assert.equal(rec.draw.y, dy + (h >> 1), 'y = disp.y + height/2');
    assert.equal(rec.draw.anchor, 0x12);
    assert.equal(rec.draw.sub, 0, 'action sub 0');
  }
  const frame = resolveRoP4GameOverFrame({ def, children: pixels.children, column: 0, frame: 0, w, h });
  assert.deepEqual({ ...frame.anchor }, { x: w >> 1, y: h >> 1 }, 'the port anchors at the same centre (display origin is 0 on the device)');
});

/* ================================ the lifecycle words ================================ */

test('native words: GameFrame::Pause acts on states 2/3 only; state 3 opens the system menu (SelectMenu(6,0)), then SoundPause(1)', () => {
  assert.equal(hex(u32(0x976e0)), 'e1d039d9', 'ldrsb r3,[r0,#0x99] — GameFrame state');
  assert.equal(hex(u32(0x976e8)), 'e2432002', 'sub r2,r3,#2');
  assert.equal(hex(u32(0x976ec)), 'e3520001', 'cmp r2,#1');
  assert.equal(hex(u32(0x976f0)), '9a000000', 'bls — states 2 and 3 act, everything else (incl. 4) returns');
  assert.equal(hex(u32(0x976f8)), 'e3530003', 'cmp r3,#3');
  assert.equal(hex(u32(0x97710)), 'e3a01006', 'mov r1,#6');
  assert.equal(hex(u32(0x97714)), 'e3a02000', 'mov r2,#0');
  assert.equal(branchTarget(0x97718), 0x9727c, 'bl GameFrame::SelectMenu(6,0) — the system menu opens');
  assert.equal(hex(u32(0x97704)), 'e3a01001', 'mov r1,#1');
  assert.equal(branchTarget(0x9770c), 0x95f88, 'b GameFrame::SoundPause(1)');
  assert.equal(branchTarget(0x95fb4), 0xc93fc, 'SoundPause(1) = SoundMgr::SM_Pause');
  assert.equal(branchTarget(0x95fa4), 0xc9380, 'SoundPause(0) = SoundMgr::SM_Resume');
});

test('native words: GameFrame::Resume resumes the sound for states 2/3 only (a paused idle room is state 4: no resume)', () => {
  assert.equal(hex(u32(0x95fc0)), 'e1d039d9', 'ldrsb r3,[r0,#0x99]');
  assert.equal(hex(u32(0x95fc4)), 'e2433002', 'sub r3,r3,#2');
  assert.equal(hex(u32(0x95fc8)), 'e3530001', 'cmp r3,#1');
  assert.equal(hex(u32(0x95fcc)), '812fff1e', 'bxhi lr — state 4 returns');
  assert.equal(hex(u32(0x95fd0)), 'e3a01000', 'mov r1,#0');
  assert.equal(branchTarget(0x95fd4), 0x95f88, 'b SoundPause(0)');
});

test('native words: the char-menu family pauses ONLY the play time (GameFrame::PlayTimePause), no sound call', () => {
  // CharMenu @0x50a6c / @0x50a3c, Mission @0x52e48 / @0x52e18, CollectDetail @0x5435c / @0x5432c, Keyword
  // @0xa6c88 / @0xa6c58, ColEnd @0xd4ce8 / @0xd4cb8, CostumePageBase @0x58588 / @0x58558 ... all share the
  // shape: `ldrb r3,[_cGVar+0xa]; cmp r3,#0; bxeq lr` (in-game flag) then `ldr r0,[r2,#0xc0]; mov r1,#N; b PlayTimePause`.
  const PLAYTIME = 0x95eac;
  const family = [
    ['CharMenu', 0x50a8c, 0x50a90, 0x50a5c, 0x50a60],
    ['Mission', 0x52e68, 0x52e6c, 0x52e38, 0x52e3c],
    ['Keyword', 0xa6ca8, 0xa6cac, 0xa6c78, 0xa6c7c],
    ['ColEnd', 0xd4d08, 0xd4d0c, 0xd4cd8, 0xd4cdc],
  ];
  for (const [name, pauseMov, pauseB, resumeMov, resumeB] of family) {
    assert.equal(hex(u32(pauseMov)), 'e3a01001', `${name}::Pause mov r1,#1`);
    assert.equal(branchTarget(pauseB), PLAYTIME, `${name}::Pause tails into GameFrame::PlayTimePause`);
    assert.equal(hex(u32(resumeMov)), 'e3a01000', `${name}::Resume mov r1,#0`);
    assert.equal(branchTarget(resumeB), PLAYTIME, `${name}::Resume tails into GameFrame::PlayTimePause`);
  }
  // MiniMap / Timeline do it unconditionally
  assert.equal(branchTarget(0xb435c), PLAYTIME, 'MiniMap::Pause');
  assert.equal(branchTarget(0xb4338), PLAYTIME, 'MiniMap::Resume');
  assert.equal(branchTarget(0xcc710), PLAYTIME, 'Timeline::Pause');
  assert.equal(branchTarget(0xcc6ec), PLAYTIME, 'Timeline::Resume');
});

test('native words: Inventory stops the sound on pause and restarts the BGM on resume; every other frame is BaseFrame (SM_Pause / SM_Resume)', () => {
  assert.equal(branchTarget(0xa1ee8), 0xc9570, 'Inventory::Pause bl SoundMgr::StopSound');
  assert.equal(hex(u32(0xa1ef0)), 'e3a01001', 'mov r1,#1');
  assert.equal(branchTarget(0xa1ef8), 0x919ac, 'b GameData::PausePlayTime(1)');
  assert.equal(branchTarget(0xa1eb4), 0x945ec, 'Inventory::Resume bl GameFrame::PlayGameBgMusic');
  assert.equal(hex(u32(0xa1ebc)), 'e3a01000', 'mov r1,#0');
  assert.equal(branchTarget(0xa1ec4), 0x919ac, 'b GameData::PausePlayTime(0)');
  assert.equal(branchTarget(0x49b64), 0xc93fc, 'BaseFrame::Pause b SM_Pause');
  assert.equal(branchTarget(0x49b44), 0xc9380, 'BaseFrame::Resume b SM_Resume');
});

test('native words: the activity pause hands the CURRENT frame its Pause virtual and stops the main timer', () => {
  assert.equal(branchTarget(0x3cad0), 0x741b0, 'pauseClet bl onPauseApp');
  assert.equal(branchTarget(0x3cad8), 0x3ca6c, 'then CUSTOM_onPauseClet');
  assert.equal(branchTarget(0x74184), 0xd887c, 'SDKMIDlet::pauseApp stamps MC_knlCurrentTime');
  assert.equal(hex(u32(0x7419c)), 'e1a0e00f', 'mov lr,pc');
  assert.equal(hex(u32(0x741a0)), 'e593f014', 'ldr pc,[r3,#0x14] — the frame stack Pause virtual');
  assert.equal(hex(u32(0x743a8)), 'e593f018', 'resumeApp ldr pc,[r3,#0x18] — the frame stack Resume virtual');
  assert.equal(branchTarget(0x3ca90), 0xd75c4, 'CUSTOM_onPauseClet b MC_knlUnsetTimer (the pump stops)');
  assert.equal(branchTarget(0x3c900), 0xd888c, 'CUSTOM_onResumeClet bl MC_knlSetTimer (the pump restarts)');
});
