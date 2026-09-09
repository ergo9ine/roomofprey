/** S24-V02: skipping into a chapter-title opcode releases the event one guest
 *  frame early in the port.
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_onFunctions case 48 @0x3ec18: step := 0 at 0x3ec20,
 *     GameFrame_loadTitleImg @0x3ec24, `mov r0, r5` (r5 = 0) at 0x3ec28 —
 *     the handler returns 0.
 *   - EventMgr_doInterpreteScript @0x3f170 bl handler; 0x3f174 cmp r0,#0;
 *     0x3f178 bne loop; otherwise pops (returns 0) at 0x3f17c.
 *   - EventMgr_tick @0x3f8a4 bl doInterpreteScript; 0x3f8ac beq 0x3f928
 *     returns 1 (busy), so EventMgr_tickEvent @0x3fa94/0x3fa98 also returns 1
 *     before initTemp/world handoff.
 *   - The NEXT frame's movie title wait arm @0x3b620 calls
 *     GameFrame_freeTitleImg @0x43d0c, sets [em+0x370] := -1 @0x3b630 and
 *     returns 1, which is the "handled" edge that lets the script drain.
 *
 *  Shipped scene 1 function 0 ends `... 43 ff09 47 140001 30`: the dialogue at
 *  byte 66, switch opcode 71 at 69 and title opcode 48 at 73. A skip raised on
 *  that dialogue must leave wait='title', skipping=true and step=0 for one
 *  guest frame; the following frame frees the title and hands back to the
 *  world. The port used to pump the freshly created title in the same tick.
 *
 *  Shipped scene 1 function 1 (selected on revisit after f0's opcode 71 sets
 *  event 20) is `21 01000301 36 000005 30`: opcode 54 at byte 5 then title
 *  opcode 48 at byte 9. A skip raised during that Map_isEffOn fade must
 *  likewise leave the newly created title owning the guest frame:
 *  EventMgr_movieSkip case 54 @0x3b568 -> @0x3b644 returns 1, tickMovie
 *  @0x3dee4 clears the old opcode and returns 0, EventMgr_tick then
 *  dispatches op48 which returns 0, so EventMgr_tickEvent stays busy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const ELF_PATH = locatePack2Elf(ROOT);

test('S24-V02 native words: op48 returns 0 and the title wait clears on the next frame', () => {
  if (!fs.existsSync(ELF_PATH)) return; // ordinary checkout without the staged APK
  const buf = fs.readFileSync(ELF_PATH);
  // Table arm 0x48 -> case body @0x3ec18.
  assert.equal(branchTarget(buf, 0x3eab0), 0x3ec18, 'case 0x48 arm @0x3eab0');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3ec20)), 0xe5c35370, 'strb r5, [r3, #0x370] (step 0) @0x3ec20');
  assert.equal(branchTarget(buf, 0x3ec24), 0x442fc, 'bl GameFrame_loadTitleImg @0x3ec24');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3ec28)), 0xe1a00005, 'mov r0, r5 (0) @0x3ec28');
  // doInterpreteScript stops on a zero handler return.
  assert.equal(branchTarget(buf, 0x3f170), 0x3e9c0, 'bl EventMgr_onFunctions @0x3f170');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3f174)), 0xe3500000, 'cmp r0, #0 @0x3f174');
  assert.equal(branchTarget(buf, 0x3f178), 0x3f140, 'bne handler loop @0x3f178');
  // EventMgr_tick reports busy for that frame; tickEvent returns before initTemp.
  assert.equal(branchTarget(buf, 0x3f8a4), 0x3f120, 'bl EventMgr_doInterpreteScript @0x3f8a4');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3f8a8)), 0xe3500000, 'cmp r0, #0 @0x3f8a8');
  assert.equal(branchTarget(buf, 0x3f8ac), 0x3f928, 'beq busy return @0x3f8ac');
  assert.equal(branchTarget(buf, 0x3fa90), 0x3f868, 'bl EventMgr_tick @0x3fa90');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fa94)), 0xe3500000, 'cmp r0, #0 @0x3fa94');
  assert.equal(branchTarget(buf, 0x3fa98), 0x3fa44, 'bne busy return @0x3fa98');
  // Next frame: the movie title arm frees the art and sets the banner step -1.
  assert.equal(branchTarget(buf, 0x3b620), 0x43d0c, 'bl GameFrame_freeTitleImg @0x3b620');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3b630)), 0xe5c32370, 'strb r2(-1), [r3, #0x370] @0x3b630');
  // Skip during opcode 54: movieSkip table slot 0x36 @0x3b568 -> Map_isEffOn
  // arm @0x3b644 returns 1; tickMovie then clears the opcode and returns 0
  // so EventMgr_tick dispatches the next opcode in THIS tickEvent.
  assert.equal(branchTarget(buf, 0x3b568), 0x3b644, 'case 0x36 (op54) arm @0x3b568');
  assert.equal(branchTarget(buf, 0x3b644), 0x5cfc8, 'bl Map_isEffOn @0x3b644');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3b654)), 0xe3a00001, 'mov r0, #1 @0x3b654');
  assert.equal(branchTarget(buf, 0x3ded8), 0x3b46c, 'bl EventMgr_movieSkip @0x3ded8');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3dee4)), 0xe3e03000, 'mvn r3, #0 @0x3dee4');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3deec)), 0xe3a00000, 'mov r0, #0 (resume script) @0x3deec');
});

function sceneOneSession() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  // Only camera bounds are read from these dimensions here; the script path
  // itself is the shipped scene 1 data.
  const imageDimensions = new Map(Array.from({ length: 400 }, (_, i) => [i, { w: 275, h: 206 }]));
  return new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

function serviceNonTitleWait(session) {
  if (session.wait === 'dialogue') {
    while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) {
      session.completeDialogueReveal?.();
    }
    session.requestDialogueAdvance(() => true);
  } else if (session.wait === 'popup') session.dismissPopup();
  else if (session.wait === 'select') session.respondSelect(0);
  else if (session.wait === 'delay') session.cutDelay?.();
}

function advanceToSceneOneTitleDialogue(session) {
  let guard = 0;
  while (guard++ < 4000) {
    if (session.wait === 'dialogue') {
      const queue = session.funcQueue[0];
      const previous = queue?.instructions[queue.pc - 1];
      if (previous?.opcode === 43 && previous?.offset === 66) return true;
    }
    serviceNonTitleWait(session);
    session.tick(50);
  }
  return false;
}

function finishSceneOneIntroBySkip(session) {
  assert.equal(advanceToSceneOneTitleDialogue(session), true,
    'reached scene 1 f0 dialogue at byte 66 through the shipped script');
  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'f0 skip parks on the newly created title');
  session.tick(50);
  assert.equal(session.wait, null, 'f0 title releases on the next guest frame');
}

function advanceToSceneOneRevisitFade(session) {
  let guard = 0;
  while (guard++ < 4000) {
    if (session.wait === 'screenFx' && session.mapFadeWait) return true;
    serviceNonTitleWait(session);
    session.tick(50);
  }
  return false;
}

test('S24-V02 shipped scene 1: skip stops at the newly created title for one guest frame', () => {
  const session = sceneOneSession();
  session.loadMap(1);
  assert.equal(advanceToSceneOneTitleDialogue(session), true,
    'reached scene 1 f0 dialogue at byte 66 through the shipped script');

  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'the title wait created by op48 owns this frame');
  assert.equal(session.skipping, true, 'skip stays set while the title waits');
  assert.equal(session.game.titleBannerStep, 0, 'op48 stored step 0 @0x3ec20');
  assert.ok((session.funcQueue?.length ?? 0) > 0, 'the script is still parked at op48');
  assert.equal(session.effects.filter((e) => e.type === 'titleImg' && e.bannerStart === true).length, 1,
    'the banner was started this frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 0,
    'the freshly created title is not released in the same frame');

  session.tick(50);
  assert.equal(session.wait, null, 'the next frame releases the title and hands back to the world');
  assert.equal(session.skipping, false, 'the event terminus clears skip');
  assert.equal(session.game.titleBannerStep, -1, 'the title release stores -1 @0x3b630');
  assert.equal((session.funcQueue?.length ?? 0), 0, 'the script drained on the second frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 1, 'the title is freed on frame 2');
});

test('S24-V02 shipped scene 1 revisit: skip during the entry fade parks on the newly created title', () => {
  const session = sceneOneSession();
  session.loadMap(1);
  finishSceneOneIntroBySkip(session);

  session.loadMap(1);
  assert.equal(advanceToSceneOneRevisitFade(session), true,
    'reached scene 1 f1 Map_isEffOn fade through the shipped condition table');
  const queue = session.funcQueue[0];
  assert.equal(queue?.id, 1, 'actual condition table selects f1');
  assert.equal(queue?.instructions[queue.pc - 1]?.opcode, 54, 'parked after opcode 54 at byte 5');
  assert.equal(queue?.instructions[queue.pc]?.opcode, 48, 'next opcode is title 48 at byte 9');
  assert.equal(session.wait, 'screenFx');
  assert.equal(session.mapFadeWait, true);

  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'fresh title after the entry fade must own this guest frame');
  assert.equal(session.skipping, true, 'skip stays set while the title waits');
  assert.equal(session.game.titleBannerStep, 0, 'op48 stored step 0 @0x3ec20');
  assert.ok((session.funcQueue?.length ?? 0) > 0, 'the script is still parked at op48');
  assert.equal(session.effects.filter((e) => e.type === 'titleImg' && e.bannerStart === true).length, 2,
    'f0 and f1 each started a banner');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 1,
    'the freshly created f1 title is not released in the same frame');

  session.tick(50);
  assert.equal(session.wait, null, 'the next frame releases the title and hands back to the world');
  assert.equal(session.skipping, false, 'the event terminus clears skip');
  assert.equal(session.game.titleBannerStep, -1, 'the title release stores -1 @0x3b630');
  assert.equal((session.funcQueue?.length ?? 0), 0, 'the script drained on the second frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 2, 'the f1 title is freed on frame 2');
});
