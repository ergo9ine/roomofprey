/** RoP4 function VM / condition VM / event dispatch parity lock (the pack-4 "vm" audit area).
 *
 *  Every rule is pinned to `.analysis/rop4/native/libroomofprey4.arm32` (the APK guest
 *  library, full symbols) in two independent ways:
 *
 *   1. native INSTRUCTION WORDS (symbol + address) read from the ELF (skipped when the
 *      binary is not staged; the literals below are the pins) — the dispatch tables, the
 *      default arms, the return epilogues, the MovieSkip / TickMovie / TickEvent /
 *      GameFrame::Process words every fix below leans on;
 *   2. GOLDEN VECTORS produced by running the real `EventMgr::onFunction`, `onCondition`,
 *      `Interpreter::DoEvent`, `TickMovie`, `MovieSkip`, `TickEvent`, `Process`,
 *      `Camera::ProcCamera` ... under unicorn (tools/rop-audit/rop4-vm-cpu.py, host
 *      tools/rop-audit/rop4vm_host.py: only the platform / presentation layer is stubbed,
 *      by symbol), replayed here through the real `RoP4GameSession`:
 *
 *        ops-vectors      every one of the 9,969 unique corpus function instructions x 4
 *                         pre-states (fresh new game + 3 seeded random fillings of every
 *                         banked GameData lane, the item bag and the cursor type) x skip
 *                         flag {0,1}: return class, operand width, GameData / item / cursor
 *                         diff;
 *        cond-vectors     all 23,404 (bank, chunk, state) condition runs (6 seeded states per bank,
 *                         8 on banks 467/469 whose cond 3 reads the ending bank): queued function
 *                         ids and the edge map;
 *        condfuzz-vectors EventMgr::onCondition itself, codes 0..18 x random operands x 60
 *                         random states;
 *        cond-alias-vectors cond 3 ids 1296..1391 (+3 mixed triples) past the event bank: the event
 *                         bank's last byte gd+0xff and the ending bank gd+0x100 under 9 writer-built
 *                         states;
 *        events-vectors   the function-chunk prefixes of the whole corpus (3,607) with the
 *                         real bank strings: the frame of every onFunction call and the end
 *                         frame;
 *        cam-vectors      the camera/cursor-effect ops' Camera::ProcCamera timelines;
 *        skip-vectors     the TickMovie / MovieSkip release sequences;
 *        chain-vectors    hand-built dispatch scenarios (op35 goto x the skip flag, the onFunction DEFAULT arm);
 *        curs-vectors     the scripted cursor ops 9..12 (MoveDirect / SetNextMove + ProcEvtCursor), 3,590 runs;
 *        cam-extra        the zero-site camera ops 8 / 84 / 87;
 *        ops-extra        the 19 zero-site opcodes (native return class / width / lanes on synthetic operands).
 *
 *  The fixtures regenerate with
 *      node tools/rop-audit/rop4-vm-cases.mjs /tmp/rop4-vm-cases
 *      python3 tools/rop-audit/rop4-vm-cpu.py /tmp/rop4-vm-cases tests/fixtures/rop4-parity-vm
 *  (no c++filt on PATH: run rop4-vm-cpu.py through a launcher that maps c++filt to the NDK's
 *  llvm-cxxfilt.exe, see the B-S01 design)
 *
 *  DISCLOSED ADAPTATIONS (proven against the vectors, kept on purpose, asserted below):
 *   - op22 is the EP purchase popup (EventMgr::Process @0x8adc8 ProcEpBuyPop): a retired
 *     online store, collapsed offline to a one-frame yield.
 *   - op60 (BattleStart) and op41 (route select) are HOST-OWNED parks: natively MovieSkip
 *     releases the SCRIPT wait (slots @0x86a64 / @0x86aa0) while the battle / route UI keeps
 *     running; the port's park IS the UI session, and the host skip button refuses both.
 *   - the cursor the scripted ops 9..12 move is the VM's own block (`cursorBlk4`, cursormove4.js layout,
 *     Cursor::InitValue at every scene load) or the host world session when one is adopted
 *     (`session.cursorSession4`); Cursor::CheckObject runs through `session.cursorCheck4` (host hook).
 *   - the zero-site ops/conds that are presentation-only on the native side stay fail-closed (ops
 *     8 30 31 32 62 70 83 84 85 86 87 96 98 99 100, conds 16 17); see the ops-extra and cam-extra tests.
 *   - cond 3 ids outside gd+0x5d..0x10a (>= 1392, or below -1) halt: natively ids >= 1392 read
 *     neighbouring GameData (the keyword bank gd+0x10b and beyond) and negative ids truncate toward
 *     zero (-2..-7 read gd+0x5d with an out-of-range shift, multiples of -8 read bit 0 of bytes below
 *     gd+0x5d); no shipped chunk carries one (corpus max 1310, the ending-0 alias the VM models).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { FUNCTION_WIDTHS_ROP4, CONDITION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { serializeItemBag4, installItemBag4 } from '../src/game/rop4/inventory4.js';
import { ROP4_BG_DIMS } from '../src/resources/rop4/bgdims.js';
import { setSwitchEvent } from '../src/game/state.js';
import { setSwitchKeyword4, setParamValue4, setSwitchSelect4, setSwitchSitu4 } from '../src/game/rop4/state4.js';
import { gainItem4 } from '../src/game/rop4/inventory4.js';
import { setSwitchEnd4 } from '../src/game/rop4/common4.js';
import { makeCursor4 } from '../src/game/rop4/cursor4.js';
import * as cam4 from '../src/game/rop4/camera4.js';
import { corpusOps, condCases, eventCases, loadScenario, extraOps, NON_CORPUS_OPS } from '../tools/rop-audit/rop4-vm-cases.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-vm');
const vec = (name) => JSON.parse(fs.readFileSync(path.join(FIX, name), 'utf8'));

// The first PT_LOAD maps VA == file offset below the RW segment (VA 0xf09a8).
const word = (va) => ELF.readUInt32LE(va);
const hex8 = (w) => `0x${(w >>> 0).toString(16).padStart(8, '0')}`;
const tableTarget = (base, i) => {
  const w = word(base + 4 * i);
  return base + 4 * i + 8 + (((w & 0xffffff) << 8) >> 6);
};

// ------------------------------------------------------------------------------------------
// 1. native words
// ------------------------------------------------------------------------------------------

/** [address, symbol, word, meaning] — read from the ELF in the test below. */
const WORD_PINS = [
  [0x8ade8, 'EventMgr::onFunction', 0xe1c41cb8, 'strh r1,[r4,#0xc8]: the TickMovie latch is stored on EVERY call'],
  [0x8ae08, 'EventMgr::onFunction', 0xe3560078, 'cmp r6,#0x78'],
  [0x8ae0c, 'EventMgr::onFunction', 0x908ff106, 'addls pc,pc,r6,lsl #2 (table @0x8ae14)'],
  [0x8ae10, 'EventMgr::onFunction', 0xea00007a, 'b 0x8b000: op > 0x78 reads no token and returns the skip flag'],
  [0x8b000, 'EventMgr::onFunction', 0xe5d457c5, 'ldrb r5,[r4,#0x7c5]: the S-class epilogue'],
  [0x8b040, 'EventMgr::onFunction op59', 0xebfffa19, 'bl EventMgr::BattleEnd'],
  [0x8b044, 'EventMgr::onFunction op59', 0xe5d457c5, 'ldrb r5,[r4,#0x7c5]: op59 returns the skip flag'],
  [0x8ba84, 'EventMgr::onCondition', 0xe3510012, 'cmp r1,#0x12'],
  [0x8ba88, 'EventMgr::onCondition', 0x908ff101, 'addls pc,pc,r1,lsl #2 (table @0x8ba90)'],
  [0x8ba8c, 'EventMgr::onCondition', 0xea00001b, 'b 0x8bb00: out-of-range code -> false'],
  [0x8bbdc, 'cond 0', 0xe2422001, 'sub r2,r2,#1: the bit index, LIVE'],
  [0x8bbe0, 'cond 0', 0xe3a01002, 'mov r1,#2: GetBuyItem bank id'],
  [0x8bbec, 'cond 0', 0xeb001604, 'bl GameData::GetBuyItem'],
  [0x91404, 'GameData::GetBuyItem', 0xe3510001, 'cmp r1,#1'],
  [0x91414, 'GameData::GetBuyItem', 0xe3510002, 'cmp r1,#2'],
  [0x9144c, 'GameData::GetBuyItem kind 2', 0xe2801d61, 'add r1,r0,#0x1840'],
  [0x91450, 'GameData::GetBuyItem kind 2', 0xe2811007, 'add r1,r1,#7: gd+0x1847'],
  [0x91454, 'GameData::GetBuyItem kind 2', 0xebfffaa8, 'bl GameData::GetBitSwitch(gd+0x1847, r2 = op-1)'],
  [0x8ff10, 'GameData::GetBitSwitch', 0xe7d101c0, 'ldrb r0,[r1,r0,asr #3]'],
  [0x8ff20, 'GameData::GetBitSwitch', 0xe1a00350, 'asr r0,r0,r3: LSB-first bit order'],
  [0x92f14, 'GameData::SetParamValue', 0xe374000a, 'cmn r4,#0xa: low clamp -10'],
  [0x92f38, 'GameData::SetParamValue', 0xc3a0200a, 'movgt r2,#0xa: high clamp 10'],
  [0x9371c, 'GameData::InitUseData', 0xe3a03d61, 'mov r3,#0x1840'],
  [0x93724, 'GameData::InitUseData', 0xe19020f3, 'ldrsh r2,[r0,r3]: the use cell is read BEFORE the clear'],
  [0x93754, 'GameData::InitUseData', 0xebff2e62, 'bl Cursor::SetItemCursor (only when armed)'],
  [0x93778, 'GameData::InitUseData', 0xe7c40001, 'strb r0,[r4,r1]: [gd+0x1854] := 0xff'],
  [0x9377c, 'GameData::InitUseData', 0xe7c4c002, 'strb ip,[r4,r2]: [gd+0x1855] := [gd] (the hero)'],
  [0x93780, 'GameData::InitUseData', 0xe18400b3, 'strh r0,[r4,r3]: [gd+0x1852] := -1'],
  [0x937b4, 'GameData::ChangeUseItem', 0xeb0040fe, 'bl Item::GetCountAll'],
  [0x937bc, 'GameData::ChangeUseItem', 0xe3500401, 'cmp r0,#0x1000000: bag count == 1 ?'],
  [0x937c8, 'GameData::ChangeUseItem', 0x15d52000, 'ldrbne r2,[r5]: the hero when the count != 1'],
  [0x937d8, 'GameData::ChangeUseItem', 0x17c52003, 'strbne r2,[r5,r3]: [gd+0x1855] := hero'],
  [0x5f0f8, 'Cursor::SetItemCursor', 0xe1c411b8, 'strh r1,[r4,#0x18]'],
  [0x5f10c, 'Cursor::SetItemCursor', 0xeb0112a8, 'bl Item::GetCountAll'],
  [0x5f164, 'Cursor::SetItemCursor', 0xe3a03000, 'mov r3,#0'],
  [0x5f168, 'Cursor::SetItemCursor', 0xe5c43014, 'strb r3,[r4,#0x14]: type 1 -> 0'],
  [0x5e250, 'Cursor::SetCursorMot', 0xe3510064, 'cmp r1,#0x64'],
  [0x5e258, 'Cursor::SetCursorMot', 0x15c01014, 'strbne r1,[r0,#0x14]: type := r1 (the hand, 0)'],
  [0x5f09c, 'Cursor::InitValue', 0xebfffc6b, 'bl Cursor::SetCursorMot(0,0,0)'],
  [0x886c0, 'EventMgr::SetItemScript op47', 0xebff5a87, 'bl Cursor::SetItemCursor(-1,0): UNCONDITIONAL'],
  [0x886cc, 'EventMgr::SetItemScript op47', 0xea002c12, 'b GameData::InitUseData'],
  [0x889ac, 'EventMgr::SetCursorType op15 deselect', 0xeb002b5a, 'bl GameData::InitUseData'],
  [0x889b4, 'EventMgr::SetCursorType op15 deselect', 0xebff569e, 'bl Cursor::DefTypeBefCursor'],
  [0x889c0, 'EventMgr::SetCursorType op15 deselect', 0xeaff5660, 'b Cursor::ChangeHandCursor'],
  [0x96964, 'GameFrame::ChangeLoadRes', 0xeb0052d4, 'bl Scene::LoadScene'],
  [0x9696c, 'GameFrame::ChangeLoadRes', 0xebff21ae, 'bl Cursor::InitValue (type := 0)'],
  [0x96980, 'GameFrame::ChangeLoadRes', 0xeafff365, 'b GameData::InitUseData'],
  [0x90ff4, 'op40 fill', 0xeaffffe4, 'b GameData::SetTimeLineSelect(0,0)'],
  [0x967c0, 'GameFrame::Process', 0xe3530003, 'cmp r3,#3'],
  [0x967c4, 'GameFrame::Process', 0x0a000019, 'beq 0x96830: state 3 only reaches the ProcCamera tail'],
  [0x967ec, 'GameFrame::Process', 0xebffd139, 'bl EventMgr::Process (state 2: an event)'],
  [0x9688c, 'GameFrame::Process', 0xea004751, 'b Camera::ProcCamera: the state-3 tail (not PreRender)'],
  [0x88efc, 'EventMgr::CheckAndDoEvent', 0xe3a01002, 'mov r1,#2'],
  [0x88f08, 'EventMgr::CheckAndDoEvent', 0xeb00377c, 'bl GameFrame::SetGFState(2)'],
  [0x84804, 'EventMgr::ChangeGameState', 0xe3a01003, 'mov r1,#3'],
  [0x87284, 'EventMgr::InitNewTemp', 0xebfff557, 'bl EventMgr::StopScript'],
  [0x872b0, 'EventMgr::InitNewTemp', 0xe5d437c5, 'ldrb r3,[r4,#0x7c5]'],
  [0x872c0, 'EventMgr::InitNewTemp', 0x15c437c5, 'strbne r3,[r4,#0x7c5]: the skip flag is cleared'],
  [0x893f4, 'EventMgr::TickEvent', 0xe3530023, 'cmp r3,#0x23 (op35 latch)'],
  [0x893fc, 'EventMgr::TickEvent', 0xe353002d, 'cmp r3,#0x2d (op45 latch)'],
  [0x89424, 'EventMgr::TickEvent', 0xebfff794, 'bl EventMgr::InitNewTemp BEFORE the dispatch'],
  [0x89434, 'EventMgr::TickEvent', 0xebfffe9f, 'bl EventMgr::CheckAndDoEvent'],
  [0x894b0, 'EventMgr::TickEvent', 0xeb003612, 'bl GameFrame::SetGFState (scene change)'],
  [0xa0014, 'Interpreter::DoEvent', 0xe590303c, 'ldr r3,[r0,#0x3c]: the live token'],
  [0xa0020, 'Interpreter::DoEvent', 0xe3530000, 'cmp r3,#0: busy -> returns 0'],
  [0x86ac8, 'EventMgr::TickMovie', 0xe5d037c5, 'ldrb r3,[r0,#0x7c5]'],
  [0x86ae0, 'EventMgr::TickMovie', 0x1a00009b, 'bne 0x86d54: skip flag -> MovieSkip first'],
  [0x86d54, 'EventMgr::TickMovie', 0xebfffe7f, 'bl EventMgr::MovieSkip'],
  [0x86d58, 'EventMgr::TickMovie', 0xe3500000, 'cmp r0,#0'],
  [0x86d5c, 'EventMgr::TickMovie', 0x0affff60, 'beq 0x86ae4: 0 = not handled, normal TickMovie'],
  [0x86d78, 'EventMgr::TickMovie', 0xe8bd8070, 'pop {r4,r5,r6,pc} with r0 = 0: nonzero MovieSkip = RELEASE'],
  [0x8695c, 'EventMgr::MovieSkip', 0xeb008418, 'bl Camera::IsEffOn (camera slot @0x86950)'],
  [0x86968, 'EventMgr::MovieSkip', 0xe3a00001, 'mov r0,#1: the camera slot always releases'],
  [0x86ab4, 'EventMgr::MovieSkip', 0xeb0086c7, 'bl Camera::ProcCamera: one pump while IsEffOn'],
  [0x8697c, 'EventMgr::MovieSkip', 0xe3a00000, 'mov r0,#0: the DEFAULT slot (not handled)'],
  [0x869d4, 'EventMgr::MovieSkip', 0xe3a03000, 'mov r3,#0 (ops 16/65 slot)'],
  [0x869d8, 'EventMgr::MovieSkip', 0xe58030c4, 'str r3,[r0,#0xc4]: the counter is zeroed'],
  [0x869ec, 'EventMgr::MovieSkip', 0xe5d000f7, 'ldrb r0,[r0,#0xf7]: op25 slot'],
  [0x86a64, 'EventMgr::MovieSkip', 0xe5d00320, 'ldrb r0,[r0,#0x320]: op60 slot'],
  [0x86a78, 'EventMgr::MovieSkip', 0xebfffb47, 'bl EventMgr::InitTextBox: ops 61..74 slot'],
  [0x86aa0, 'EventMgr::MovieSkip', 0xe5d001d8, 'ldrb r0,[r0,#0x1d8]: op41 slot'],
  [0x8715c, 'TickMovie class 38', 0xe5d430ba, 'ldrb r3,[r4,#0xba]: the QTE hold'],
  [0x871a0, 'TickMovie camera hold', 0xeb008207, 'bl Camera::IsEffOn'],
  [0x871c4, 'TickMovie camera hold', 0xeb008503, 'bl Camera::ProcCamera: ONE pump per held frame'],
  [0x8ad00, 'EventMgr::Process', 0xeb007331, 'bl Camera::IsCameraMoving'],
  [0x8ad40, 'EventMgr::Process', 0xeb0075e6, 'bl Camera::ProcMovingCamera'],
  [0x8adc8, 'EventMgr::Process', 0xebffd318, 'bl EventMgr::ProcEpBuyPop (latch 22 = the EP purchase popup)'],
  [0x877dc, 'EventMgr::LoadRouteSelect', 0xebffdc20, 'bl EventMgr::ChangeRouteSelState(0): [+0x1d8] := 0'],
  [0xa01b0, 'Interpreter::doScript', 0xe1a08c00, 'lsl r8,r0,#24: the opcode byte is sign-extended (asr r1,r8,#24 @0xa0168)'],
  [0xa01b4, 'Interpreter::doScript', 0xe35804ff, 'cmp r8,#0xff000000: byte 0xff takes the string-message arm, never onFunction'],
  [0x86af0, 'EventMgr::TickMovie', 0xe3530075, 'cmp r3,#0x75 (latch = the signed halfword)'],
  [0x86af8, 'EventMgr::TickMovie', 0xea00008c, 'b 0x86d30: a latch above 0x75 (or negative) = the release DEFAULT'],
  [0x86774, 'EventMgr::MovieSkip', 0xea000080, 'b 0x8697c: a latch above 0x75 (or negative) = the not-handled DEFAULT'],
  [0x8ae10, 'EventMgr::onFunction DEFAULT', 0xea00007a, 'b 0x8b000: reads no token, returns [+0x7c5]'],
  [0x8bbac, 'cond 18', 0xe3510001, 'cmp r1,#1 (the slot byte)'],
  [0x8bbb4, 'cond 18', 0x03a01001, 'moveq r1,#1: SetMapSetBack(slot == 1)'],
  [0x8bbb8, 'cond 18', 0xeb002095, 'bl GameFrame::SetMapSetBack @0x93e14'],
  [0x93e14, 'GameFrame::SetMapSetBack', 0xe5c01180, 'strb r1,[r0,#0x180]'],
  [0x96704, 'GameFrame::Process state 3', 0xe5d43180, 'ldrb r3,[r4,#0x180]: DrawMapSetBack is drawn while set'],
  [0x8be4c, 'cond 13', 0xe1d53cd0, 'ldrsb r3,[r5,#0xc0]: the trigger byte, signed'],
  [0x8be54, 'cond 13', 0xe1500003, 'cmp r0,r3: u8 operand vs s8 trigger'],
  [0x5fc98, 'Cursor::SetNextMove', 0xe5c01023, 'strb r1,[r0,#0x23]: busy := mode (1)'],
  [0x5fdb4, 'Cursor::SetNextMove', 0xe1c421b0, 'strh r2,[r4,#0x10]: target X'],
  [0x5fdb8, 'Cursor::SetNextMove', 0xe1c431b2, 'strh r3,[r4,#0x12]: target Y'],
  [0x5fdc0, 'Cursor::SetNextMove', 0xe5c47027, 'strb r7,[r4,#0x27]: step (replaced below by the frame step)'],
  [0x5fe20, 'Cursor::SetNextMove', 0xe5c49027, 'strb sb,[r4,#0x27]: the frame step'],
  [0x5fe2c, 'Cursor::SetNextMove', 0xeb011cb4, 'bl Camera::SetEffOn(true)'],
  [0x5fcbc, 'Cursor::SetNextMove', 0xe5d337c5, 'ldrb [evmgr+#0x7c5]: only a skipping run jumps to the target'],
  [0x5fb18, 'Cursor::ProcEvtCursor', 0xe5d03023, 'ldrb r3,[r0,#0x23]: only while busy'],
  [0x5fb90, 'Cursor::ProcEvtCursor', 0xe5c56023, 'strb r6,[r5,#0x23]: arrival clears busy'],
  [0x5fb98, 'Cursor::ProcEvtCursor', 0xe5c360c1, 'strb r6,[r3,#0xc1]: arrival clears camera effOn'],
  [0x5e3e8, 'Cursor::IsCursorMoving', 0xe5d00023, 'ldrb r0,[r0,#0x23]'],
  [0x8712c, 'EventMgr::TickMovie ops 9..12', 0xebff5cad, 'bl Cursor::IsCursorMoving'],
  [0x87150, 'EventMgr::TickMovie ops 9..12', 0xebff626f, 'bl Cursor::ProcEvtCursor (one per held frame)'],
  [0x869c8, 'EventMgr::MovieSkip ops 9..12', 0xebff6451, 'bl Cursor::ProcEvtCursor (skip byte set)'],
  [0x88c00, 'EventMgr::SetMovePos op 11/12', 0xebff5c22, 'bl Cursor::SetNextMove'],
  [0x88c70, 'EventMgr::SetMovePos op 9', 0xebff5e0c, 'bl Cursor::MoveDirectX'],
  [0x88c88, 'EventMgr::SetMovePos op 9', 0xeaff5afa, 'b Cursor::MoveDirectY'],
  [0x8b538, 'EventMgr::onFunction op14', 0xebff4e9d, 'bl Cursor::MoveCenter(false)'],
  [0x8be30, 'cond 12 mode 0', 0xe1550001, 'cmp r5,r1: threshold hi vs remain hi (threshold > remain)'],
  [0x8bec4, 'cond 12 mode != 0', 0xe1550001, 'cmp r5,r1 (threshold <= remain)'],
  [0x8bc74, 'EventMgr::onCondition cond 3', 0xeafff434, 'b EventMgr::OnCondDefaultSw @0x88d4c (tail call)'],
  [0x88da8, 'EventMgr::OnCondDefaultSw', 0xe3750001, 'cmn r5,#1: an id of -1 is skipped, never read'],
  [0x88dd0, 'EventMgr::OnCondDefaultSw', 0xeb001d94, 'bl GameData::GetSwitchEvent @0x90428'],
  [0x88dd8, 'EventMgr::OnCondDefaultSw', 0x0a00000b, 'beq 0x88e0c: a zero bit -> FALSE'],
  [0x88e08, 'EventMgr::OnCondDefaultSw', 0xe3a00001, 'mov r0,#1: TRUE after the third slot'],
  [0x9042c, 'GameData::GetSwitchEvent', 0xe280105d, 'add r1,r0,#0x5d: NO bounds check before GetBitSwitch'],
  [0x90430, 'GameData::GetSwitchEvent', 0xeafffeb1, 'b GameData::GetBitSwitch @0x8fefc'],
  [0x90444, 'GameData::SetSwitchEvent', 0xc12fff1e, 'bxgt lr: only the WRITER drops ids > 0x513'],
  [0x90460, 'GameData::GetSwitchEnd', 0xe2801c01, 'add r1,r0,#0x100: the ending bank starts 0xa3 bytes after gd+0x5d (cond-3 id 1304)'],
  [0x8fe94, 'GameData::Get2BitSwitch', 0xe2633003, 'rsb r3,r3,#3: 2-bit fields MSB first (ending 0 = bits 7..6 of gd+0x100)'],
  [0x93020, 'GameData::SetSwitchEndOn', 0xe3a02001, 'mov r2,#1: op111 writes field 1 (ending 0 -> bit 6 = cond-3 id 1310)'],
  [0xd4c74, 'ColEnd::onReleasedComponent', 0xe3a02002, 'mov r2,#2: an opened new ending becomes 2 (bit 6 clear)'],
  [0x53964, 'CollectDetail::PD_SetInfo', 0xe3a02002, 'mov r2,#2: same 1 -> 2 mark from the collection detail'],
];

test('native words: every pinned instruction word (symbol + address) matches the guest binary', (t) => {
  if (!ELF) return t.skip('libroomofprey4.arm32 not staged');
  const bad = [];
  for (const [addr, sym, w, note] of WORD_PINS) {
    if (word(addr) !== w) bad.push(`${sym} @0x${addr.toString(16)} ${note}: want ${hex8(w)} got ${hex8(word(addr))}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(WORD_PINS.length, 134);
});

test('native words: the onFunction / MovieSkip / TickMovie jump tables route the audited ops', (t) => {
  if (!ELF) return t.skip('libroomofprey4.arm32 not staged');
  // EventMgr::onFunction table @0x8ae14 (PC+8 of the addls @0x8ae0c).
  const FN = 0x8ae14;
  const fnTargets = { 15: 0x8b540, 47: 0x8b09c, 58: 0x8b04c, 59: 0x8b028, 40: 0x8b770, 119: 0x8b12c, 120: 0x8b770 };
  for (const [op, target] of Object.entries(fnTargets)) {
    if (Number(op) === 120) continue; // op120 shares the SetSwitch arm via its own tier-2 slot
    assert.equal(tableTarget(FN, Number(op)), target, `onFunction op${op}`);
  }
  // EventMgr::onCondition table @0x8ba90: code 0 -> @0x8bbc4 (getBuyItem).
  assert.equal(tableTarget(0x8ba90, 0), 0x8bbc4);
  assert.equal(tableTarget(0x8ba90, 18), 0x8bb88, 'cond 18 setEdgeMap');
  // EventMgr::MovieSkip table @0x86778 (the slot decides release vs refuse).
  const MS = 0x86778;
  const camera = [0, 2, 4, 5, 6, 8, 84, 87, 89, 91, 92, 99, 101, 102, 103];
  for (const op of camera) assert.equal(tableTarget(MS, op), 0x86950, `MovieSkip camera slot op${op}`);
  assert.equal(tableTarget(MS, 1), 0x86984, 'ops 1/3: ProcMovingCamera slot');
  assert.equal(tableTarget(MS, 3), 0x86984);
  for (const op of [35, 43, 45]) assert.equal(tableTarget(MS, op), 0x86968, `MovieSkip op${op}: immediate release`);
  for (const op of [16, 65]) assert.equal(tableTarget(MS, op), 0x869d4, `MovieSkip op${op}: counter zeroed`);
  assert.equal(tableTarget(MS, 25), 0x869ec);
  assert.equal(tableTarget(MS, 41), 0x86aa0);
  for (const op of [9, 10, 11, 12]) assert.equal(tableTarget(MS, op), 0x869ac, `MovieSkip op${op}: IsEffOn -> ProcEvtCursor (skip byte set), release`);
  // EventMgr::SetMovePos table @0x88b30 (PC+8 of the addls @0x88b28): ops 9..12 are the cursor arms
  assert.deepEqual([9, 10, 11, 12].map((op) => 0x88b30 + 4 * op + 8 + (((word(0x88b30 + 4 * op) & 0xffffff) << 8) >> 6)),
    [0x88c5c, 0x88cc0, 0x88bd4, 0x88cc0]);
  assert.equal(tableTarget(MS, 60), 0x86a64);
  for (const op of [61, 63, 64, 66, 67, 69, 70, 71, 72, 73, 74, 78]) assert.equal(tableTarget(MS, op), 0x86a78, `MovieSkip op${op}`);
  for (const op of [22, 38, 34, 26, 80, 82, 7, 59]) assert.equal(tableTarget(MS, op), 0x8697c, `MovieSkip op${op}: default slot (refuse / normal flow)`);
});

// ------------------------------------------------------------------------------------------
// shared port-side harness
// ------------------------------------------------------------------------------------------

const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const banks = new Map([...scenario.byScene.values(), ...scenario.bySystem.values()].map((b) => [b.id, b]));
const hex = (a) => Buffer.from(a).toString('hex');
const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16le = (b, o) => ((b[o] | (b[o + 1] << 8)) << 16) >> 16;
const DIMS = new Map([[0, { w: 275, h: 206 }]]);

function session(map) {
  return new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
}
/** A one-function map: cond chunk 0 (entry) is empty, chunk 1 runs function 0. */
function synth(funcHex, extra = {}) {
  return {
    id: 920, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
    ...extra,
  };
}
function started(funcHex, extra) {
  const s = session(synth(funcHex, extra));
  s.loadMap(920);
  s.dispatchEvent(255, 1);
  return s;
}
/** Run `hexChunk` as an event; returns [session, ops] with ops = [[frame, opcode]]. */
function runEvent(funcHex, { frames = 60, extra, prep } = {}) {
  const s = session(synth(funcHex, extra));
  s.loadMap(920);
  if (prep) prep(s);
  const ops = [];
  let frame = 0;
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
  s.dispatchEvent(255, 1);
  for (let f = 1; f <= frames; f += 1) {
    if (s.wait === null && s.funcQueue.length === 0) break;
    frame = f;
    s.tick();
    if (s.blocked) break;
  }
  return [s, ops];
}
const idle = (s) => s.wait === null && s.funcQueue.length === 0;

// GameData lanes (names / offsets as written by tools/rop-audit/rop4-vm-cpu.py)
function applyRawState(s, st) {
  const g = s.game;
  g.heroChar = st.hero[0];
  g.charBytes4 = [...st.char]; g.passCharBytes4 = [...st.passc]; g.charMirrorBytes4 = [...st.charm];
  g.eventBytes = [...st.event]; s.profile.endings = [...st.end];
  g.keywordBytes4 = [...st.kw]; g.profileBytes4 = [...st.prof]; g.paramBytes4 = st.param.map(s8);
  g.selectBytes4 = [...st.select]; g.situBytes4 = [...st.situ]; g.situBBytes4 = [...st.situb];
  g.missionBytes4 = [...st.mission];
  const p = [];
  for (let i = 0; i < 165; i += 1) p.push(((st.pass16[2 * i] | (st.pass16[2 * i + 1] << 8)) << 16) >> 16);
  g.passChar4 = p;
  g.useData[0] = ((st.useitem[0] | (st.useitem[1] << 8)) << 16) >> 16;
  g.contextByte = s8(st.ctx[0]);
  g.menuFlags4 = [...st.menu]; g.timelineSel4 = [st.tlsel[0], st.tlsel[1]];
  g.menuByte4 = st.menub[0]; g.saveByte4 = st.saveb[0];
  installItemBag4(g, st.items);
  g.cursorType = st.cursorType;
}
function laneImage(s) {
  const g = s.game;
  const img = new Map();
  const put = (off, arr) => (arr || []).forEach((v, i) => img.set(off + i, v & 0xff));
  img.set(0, (g.heroChar | 0) & 0xff);
  put(2, g.charBytes4); put(0x50, g.charMirrorBytes4); put(5, g.passCharBytes4);
  put(0x5d, g.eventBytes); put(0x100, s.profile.endings);
  put(0x10b, g.keywordBytes4); put(0x2ce, g.profileBytes4); put(0x2fa, g.paramBytes4);
  put(0x309, g.selectBytes4); put(0x36e, g.situBytes4); put(0x376, g.situBBytes4); put(0x167a, g.missionBytes4);
  (g.passChar4 || []).forEach((v, i) => { img.set(0x16b8 + 2 * i, v & 0xff); img.set(0x16b8 + 2 * i + 1, (v >> 8) & 0xff); });
  put(0x1878, g.menuFlags4); img.set(0x187b, (g.menuByte4 | 0) & 0xff); img.set(0x187e, (g.saveByte4 | 0) & 0xff);
  put(0x187c, g.timelineSel4 || [0, 0]);
  const u = g.useData?.[0] ?? -1;
  img.set(0x1852, u & 0xff); img.set(0x1853, (u >> 8) & 0xff);
  img.set(0x1855, (g.contextByte | 0) & 0xff);
  return img;
}

// ------------------------------------------------------------------------------------------
// 2. vectors: ops
// ------------------------------------------------------------------------------------------

/** The map an op runs in. The native harness runs every op inside scene 0's EventMgr (its
 *  cond / function / text banks, `Scene::LoadScene(0)`); only BattleEnd (op59 and the op58
 *  gauge win) dispatches a result chunk inline (`CheckAndDoEvent @0x89928`), so those two get
 *  scene 0's banks (the op's own bank strings are merged in for the text lookup). */
function opsMap(bank, op, mapFile) {
  if (op !== 58 && op !== 59) {
    return { id: bank.id, imageId: 0, doors: [], functions: bank.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: bank.strings, mapFile };
  }
  const base = banks.get(0);
  const have = new Set(base.strings.entries.map((e) => e.id));
  return {
    id: bank.id, imageId: 0, doors: [],
    functions: base.functions,
    conditions: { count: base.conditions.count, chunks: base.conditions.chunks.map((c) => (c.id === 0 ? { ...c, hex: '' } : c)) },
    strings: { count: base.strings.count, entries: [...base.strings.entries, ...bank.strings.entries.filter((e) => !have.has(e.id))] },
    mapFile,
  };
}

test('ops vectors: every corpus instruction (4 pre-states x skip 0/1) — return class, width, lanes, bag, cursor', () => {
  const { states, rows } = vec('ops-vectors.json');
  const corpus = corpusOps();
  assert.equal(rows.length, corpus.length, 'the vector set is the whole corpus');
  assert.equal(rows.length, 9969);
  const mapFile = banks.get(0).header.mapFile;
  const bad = [];
  let compared = 0;
  rows.forEach(([op, operands, per], i) => {
    const e = corpus[i];
    assert.equal(e.op, op);
    assert.deepEqual(e.operands, operands);
    const bank = banks.get(e.at[0]);
    const instr = decodeRoP4Function(hex([op, ...operands]), { mapId: bank.id, chunkId: e.at[1] });
    let k = 0;
    for (let si = -1; si < 3; si += 1) {
      for (const skip of [0, 1]) {
        const n = per[k]; k += 1;
        const map = opsMap(bank, op, mapFile);
        const s = session(map);
        s.loadMap(bank.id);
        s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
        if (si >= 0) applyRawState(s, states[si]);
        const before = laneImage(s);
        const bagBefore = serializeItemBag4(s.game).slice();
        const entry = { id: e.at[1], pc: 0, instructions: instr };
        s.funcQueue.push(entry);
        s.skipping = skip === 1;
        let cls;
        try {
          s.execute(entry, instr[0]);
          cls = s.blocked ? 'H' : (s.wait === null ? 'C' : 'Y');
        } catch (err) { cls = `T:${String(err.message).slice(0, 40)}`; }
        compared += 1;
        const [nret, npos, ngd, nit, ncur] = n;
        const why = [];
        if (cls !== (nret === 1 ? 'C' : 'Y')) why.push(`ret native=${nret === 1 ? 'C' : 'Y'} port=${cls}`);
        if (npos !== FUNCTION_WIDTHS_ROP4[op]) why.push(`width native=${npos} table=${FUNCTION_WIDTHS_ROP4[op]}`);
        const after = laneImage(s);
        const pgd = {};
        // an array the op grows (a short fresh-game lane) reads as zero before the write
        for (const [off, v] of after) if ((before.get(off) ?? 0) !== v) pgd[off] = v;
        if (JSON.stringify(Object.entries(ngd).sort()) !== JSON.stringify(Object.entries(pgd).map(([a, b]) => [a, b]).sort())) why.push(`gd native=${JSON.stringify(ngd)} port=${JSON.stringify(pgd)}`);
        const bag = serializeItemBag4(s.game);
        const pit = {};
        bag.forEach((v, c) => { if (v !== bagBefore[c]) pit[c] = v; });
        if (JSON.stringify(nit) !== JSON.stringify(pit)) why.push(`bag native=${JSON.stringify(nit)} port=${JSON.stringify(pit)}`);
        if (ncur !== (s.game.cursorType & 0xff)) why.push(`cursor native=${ncur} port=${s.game.cursorType}`);
        if (why.length) bad.push(`op${op}[${operands}] state ${si} skip ${skip}: ${why.join('; ')}`);
      }
    }
  });
  assert.equal(compared, 9969 * 8);
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} mismatching runs`);
  assert.equal(bad.length, 0);
});

// ------------------------------------------------------------------------------------------
// vectors: conditions
// ------------------------------------------------------------------------------------------

function applyCondState(s, st) {
  const g = s.game;
  for (const [id, v] of st.event) setSwitchEvent(g, id, v);
  for (const [id, v] of st.keyword) setSwitchKeyword4(g, id, v);
  for (const [id, v] of st.param) setParamValue4(g, id, v);
  for (const [id, v] of st.select) setSwitchSelect4(g, id, v);
  for (const [id, v] of st.situ) setSwitchSitu4(g, id, v);
  for (const [id, v] of st.end) setSwitchEnd4(s.profile.endings, g.missionBytes4, id, v); // GameData::SetSwitchEnd(id, v) @0x92f7c, the harness's writer
  for (const id of st.items) gainItem4(g, id);
  g.cursorType = st.cursorType; g.useData[0] = st.useItem;
  g.contextByte = s8(st.contextByte); g.contextFlag = st.contextFlag;
}

test('cond vectors: all 311 banks x 6 seeded states (+2 ending-alias states on banks 467/469) — queued functions and the edge map equal the real DoEvent', () => {
  const { banks: nat } = vec('cond-vectors.json');
  const cases = condCases();
  assert.equal(nat.length, cases.length);
  let total = 0;
  const bad = [];
  cases.forEach((c, bi) => {
    const b = banks.get(c.bank);
    c.states.forEach((st, k) => {
      const map = { id: b.id, imageId: 0, doors: [], functions: b.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: b.strings, mapFile: b.header.mapFile };
      const s = session(map);
      s.loadMap(b.id);
      s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
      applyCondState(s, st);
      c.chunks.forEach((cid, ci) => {
        const ch = b.conditions.chunks.find((x) => x.id === cid);
        s.game.edgeMap = [-1, -1, -1, -1];
        s.funcQueue.length = 0;
        const got = s.evaluateAndQueue(map, ch, cid).map((x) => x.id);
        const edge = s.game.edgeMap.map((v) => (v < 0 ? 0 : v));
        const [fs, edges = [0, 0, 0, 0]] = nat[bi][k][ci];
        total += 1;
        if (JSON.stringify(got) !== JSON.stringify(fs) || JSON.stringify(edge) !== JSON.stringify(edges)) {
          bad.push(`bank ${c.bank} state ${k} chunk ${cid}: native ${JSON.stringify(fs)}/${edges} port ${JSON.stringify(got)}/${edge}`);
        }
      });
    });
  });
  assert.equal(total, 23404);
  assert.deepEqual(bad.slice(0, 8), []);
});

test('condfuzz vectors: every onCondition code x random operands x 60 states (in the corpus operand domain)', () => {
  const { widths, cases } = vec('condfuzz-vectors.json');
  assert.deepEqual(widths, [...CONDITION_WIDTHS_ROP4], 'the condition width table is the one the real onCondition consumes');
  const map = synth('11');
  const s16 = (a, b) => ((a | (b << 8)) << 16) >> 16;
  // Out of the corpus domain (and so unreachable): negative event ids other than -1 (cond 3),
  // end ids past the 44-ending bank (cond 5), situ ids past the 64-bit bank (cond 11), the
  // zero-site map-reload codes 16/17 (presentation-only native arms, the port halts) and edge slots past 3 (cond 18).
  const inDomain = (code, o) => {
    if (code === 3) return [0, 2, 4].every((i) => s16(o[i], o[i + 1]) >= -1);
    if (code === 5) return o[0] <= 43;
    if (code === 11) return o[0] <= 63;
    if (code === 16 || code === 17) return false;
    if (code === 18) return o[0] <= 3;
    return true;
  };
  let compared = 0;
  const bad = [];
  for (const c of cases) {
    const st = c.state;
    const s = session(map);
    s.loadMap(920);
    s.wait = null; s.funcQueue.length = 0;
    const g = s.game;
    for (const [id, v] of st.event) setSwitchEvent(g, id, v);
    for (const [id, v] of st.keyword) setSwitchKeyword4(g, id, v);
    for (const [id, v] of st.param) setParamValue4(g, id, Math.min(v, 10));
    for (const [id, v] of st.select) setSwitchSelect4(g, id, v);
    for (const [id, v] of st.situ) setSwitchSitu4(g, id, v);
    for (const [id, v] of st.end) setSwitchEnd4(s.profile.endings, g.missionBytes4, id, v); // GameData::SetSwitchEnd(id, v) @0x92f7c, the harness's writer
    for (const id of st.items) gainItem4(g, id);
    g.cursorType = st.cursorType; g.useData[0] = st.useItem;
    g.contextByte = s8(st.contextByte); g.contextFlag = st.contextFlag;
    g.buyItems = [st.buy & 1, (st.buy >> 1) & 1];
    // cond 13 reads the trigger byte CheckAndDoEvent stores; cond 12 the chapter timer cells at the clock `now`
    g.triggerType = st.trigger;
    s.nowMs4 = 1_000_000;
    Object.assign(g.insTimer4, { accMs: st.timer.limit, baseMs: st.timer.stamp, elapsedMs: st.timer.elapsed, paused: st.timer.pause });
    for (const [code, ops, r, edge, pos] of c.rows) {
      assert.equal(pos, CONDITION_WIDTHS_ROP4[code], `cond ${code} native token width`);
      if (!inDomain(code, ops)) continue;
      g.edgeMap = [-1, -1, -1, -1];
      const got = s.evaluateCondition({ code, operands: Uint8Array.from(ops), offset: 0 }, 0) ? 1 : 0;
      const pe = g.edgeMap.map((v) => (v < 0 ? 0 : v));
      compared += 1;
      if (got !== r || JSON.stringify(pe) !== JSON.stringify(edge)) bad.push(`cond ${code}[${ops}] native ${r}/${edge} port ${got}/${pe}`);
    }
  }
  assert.ok(compared > 10000, `compared ${compared} in-domain evaluations`);
  assert.deepEqual(bad.slice(0, 8), []);
});

// ------------------------------------------------------------------------------------------
// cond 3 past the event bank (P4-C09, VM-COND-01): OnCondDefaultSw @0x88d4c -> GetSwitchEvent
// @0x90428 = GetBitSwitch(gd+0x5d, id) with NO guard. Expected values: the real onCondition /
// DoEvent under unicorn (design B-S01 §1.4; the cond-alias vectors replay the same reads).
// ------------------------------------------------------------------------------------------

function c3Session() {
  const s = session(synth('11'));
  s.loadMap(920);
  s.wait = null; s.funcQueue.length = 0;
  const c3 = (a, b = -1, c = -1) => (s.evaluateCondition({
    code: 3, operands: Uint8Array.from([a, b, c].flatMap((x) => [x & 0xff, (x >> 8) & 0xff])), offset: 0,
  }, 0) ? 1 : 0);
  // GameData::SetSwitchEnd(id, v) @0x92f7c: op111 writes 1, ColEnd / CollectDetail write 2
  const end = (id, v) => setSwitchEnd4(s.profile.endings, s.game.missionBytes4, id, v);
  return { s, c3, end };
}

test('fix: cond 3 reads the raw GameData bit past the event bank — ids 1304..1391 are the ending bank (1310 = ending 0 low field bit)', () => {
  const { s, c3, end } = c3Session();
  assert.equal(c3(1310), 0, 'fresh');
  setSwitchEvent(s.game, 1310, 1); // natively dropped (SetSwitchEvent bxgt @0x90444); never read for ids >= 1304
  assert.equal(c3(1310), 0, 'an event-bank write of 1310 is dead');
  end(0, 1); // op111 SetSwitchEndOn(0): field 1 -> gd+0x100 = 0x40
  assert.equal(s.profile.endings[0], 0x40);
  assert.deepEqual([c3(1310), c3(-1, 1310), c3(-1, -1, 1310), c3(1310, 1299), c3(1311)], [1, 1, 1, 0, 0]);
  end(0, 2); // ColEnd @0xd4c74 / CollectDetail @0x53964: the opened ending -> 2
  assert.deepEqual([s.profile.endings[0], c3(1310), c3(1311)], [0x80, 0, 1]);
  end(0, 1); // reached again: op111 rewrites the field unconditionally
  assert.equal(c3(1310), 1);
  setSwitchEvent(s.game, 1299, 1);
  assert.deepEqual([c3(1310, 1299), c3(1299, 1310, 1311)], [1, 0]);
  setSwitchEvent(s.game, 1296, 1); // gd+0xff = 9: the event bank's last byte; 1300..1303 have no writer
  assert.deepEqual([1296, 1297, 1298, 1299, 1300, 1301, 1302, 1303].map((i) => c3(i)), [1, 0, 0, 1, 0, 0, 0, 0]);
  end(39, 1); // field 39 = gd+0x109 bits 1..0 -> id 1376
  assert.deepEqual([1376, 1377, 1378, 1379, 1380, 1381, 1382, 1383].map((i) => c3(i)), [1, 0, 0, 0, 0, 0, 0, 0]);
  end(1, 2); // gd+0x100 = 0x60
  assert.equal(s.profile.endings[0], 0x60);
  assert.deepEqual([1304, 1305, 1306, 1307, 1308, 1309, 1310, 1311].map((i) => c3(i)), [0, 0, 0, 0, 0, 1, 1, 0]);
});

test('fix: cond 3 ids outside gd+0x5d..0x10a halt (native neighbour reads, no shipped site); -1 slots are skips', () => {
  for (const id of [1392, 0x7fff, -2, -0x8000]) {
    const { s, c3 } = c3Session();
    assert.throws(() => c3(id), /cond 3 event id/, `id ${id}`);
    assert.equal(s.wait, 'blocked', `id ${id} blocks the session`);
  }
  const { c3 } = c3Session();
  assert.equal(c3(-1, -1, -1), 1, 'three skipped slots = TRUE (mov r0,#1 @0x88e08)');
});

test('fix: maps 295/297 (banks 467/469) entry C0 — F1 while ending 0 is new (field 1), F0 at field 0 / 2 (the real DoEvent)', () => {
  // [label, writes, native queue bank 467, native queue bank 469]
  const rows = [
    ['fresh', [], [0], [0]],
    ['ending 0 new (op111)', [['end', 0, 1]], [1], [1]],
    ['ending 0 = 2', [['end', 0, 2]], [0], [0]],
    ['ending 0 opened in ColEnd (1 -> 2)', [['end', 0, 1], ['end', 0, 2]], [0], [0]],
    ['event 1310 written (dropped natively)', [['event', 1310, 1]], [0], [0]],
    ['ending 0 new + event 302', [['end', 0, 1], ['event', 302, 1]], [2], [1]],
    ['ending 0 new + param 6 = 3', [['end', 0, 1], ['param', 6, 3]], [3], [2]],
    ['ending 0 new + param 8 = 1', [['end', 0, 1], ['param', 8, 1]], [1], [1]],
  ];
  for (const [label, writes, want467, want469] of rows) {
    for (const [bankId, want] of [[467, want467], [469, want469]]) {
      const b = banks.get(bankId);
      const map = { id: b.id, imageId: 0, doors: [], functions: b.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: b.strings, mapFile: b.header.mapFile };
      const s = session(map);
      s.loadMap(b.id);
      s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
      for (const [kind, id, v] of writes) {
        if (kind === 'end') setSwitchEnd4(s.profile.endings, s.game.missionBytes4, id, v);
        else if (kind === 'event') setSwitchEvent(s.game, id, v);
        else setParamValue4(s.game, id, v);
      }
      const got = s.evaluateAndQueue(map, b.conditions.chunks.find((c) => c.id === 0), 0).map((x) => x.id);
      assert.deepEqual(got, want, `bank ${bankId}: ${label}`);
    }
  }
});

test('condalias vectors: cond 3 ids 1296..1391 (+3 mixed triples) read the raw GameData past the event bank under the real SetSwitchEnd / SetSwitchEvent writers', () => {
  const { ids, combos, states } = vec('cond-alias-vectors.json');
  assert.deepEqual([ids[0], ids.length, combos.length, states.length], [1296, 96, 3, 9]);
  const bad = [];
  let compared = 0;
  for (const st of states) {
    const { s, c3 } = c3Session();
    for (const [kind, id, v] of st.writes) {
      if (kind === 'end') setSwitchEnd4(s.profile.endings, s.game.missionBytes4, id, v);
      else setSwitchEvent(s.game, id, v); // every event write here is <= 0x513 (inside the native writer guard)
    }
    assert.deepEqual(s.profile.endings, st.end, 'the port ending bank equals gd+0x100..0x10a');
    assert.equal(s.game.eventBytes[0xa2] ?? 0, st.tail, 'event byte 162 equals gd+0xff');
    [...ids.map((i) => [i, -1, -1]), ...combos].forEach((t, k) => {
      const [r, pos] = st.rows[k];
      assert.equal(pos, CONDITION_WIDTHS_ROP4[3]);
      const got = c3(...t);
      compared += 1;
      if (got !== r) bad.push(`${JSON.stringify(st.writes).slice(0, 40)} (${t}): native ${r} port ${got}`);
    });
  }
  assert.equal(compared, 9 * 99);
  assert.deepEqual(bad.slice(0, 8), []);
});

test('bank vectors: the committed scenario decode equals the real Interpreter::open / Scripts::init / Strings::init parse of every scene blob', () => {
  const { rows } = vec('bank-vectors.json');
  assert.equal(rows.length, 311);
  const digest = (chunks) => {
    const sha = crypto.createHash('sha1');
    for (const c of chunks) { sha.update(Buffer.from(c)); sha.update('|'); }
    return sha.digest('hex');
  };
  const bad = [];
  for (const row of rows) {
    const b = banks.get(row.bank);
    const got = {
      cond: [b.conditions.chunks.length, digest(b.conditions.chunks.map((c) => Buffer.from(c.hex, 'hex')))],
      func: [b.functions.chunks.length, digest(b.functions.chunks.map((c) => Buffer.from(c.hex, 'hex')))],
      text: [b.strings.entries.length, digest(b.strings.entries.map((e) => Buffer.from(e.hex, 'hex')))],
    };
    for (const k of ['cond', 'func', 'text']) {
      if (JSON.stringify(got[k]) !== JSON.stringify(row[k])) bad.push(`bank ${row.bank} ${k}: native ${JSON.stringify(row[k])} port ${JSON.stringify(got[k])}`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
});

// ------------------------------------------------------------------------------------------
// vectors: events, cameras, skips, chains
// ------------------------------------------------------------------------------------------

test('events vectors: 3,607 corpus function prefixes — the frame of every op and the end frame equal the real EventMgr', () => {
  const { rows } = vec('events-vectors.json');
  const cases = eventCases();
  assert.equal(rows.length, cases.length);
  assert.equal(rows.length, 3607);
  const bad = [];
  cases.forEach((c, i) => {
    const nv = rows[i];
    ROP4_BG_DIMS.set(250, [nv.img[0], nv.img[1]]);
    const map = {
      id: 920, imageId: 0, bg: 250, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: c.hex }] },
      conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
      strings: { count: c.strings.length, entries: c.strings.map((h, id) => ({ id, hex: h, text: '' })) },
    };
    const s = session(map);
    s.objectPos4 = (kind, evt) => { const p = nv.pos[`${kind & 0xff},${evt}`]; return p ? { x: p[0], y: p[1] } : null; };
    s.loadMap(920);
    const ops = [];
    let frame = 0;
    let end = null;
    const orig = s.execute.bind(s);
    s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
    s.dispatchEvent(255, 1);
    if (idle(s)) end = 0;
    else {
      for (let f = 1; f <= 100; f += 1) {
        if (c.stalls && ops.length >= c.nops) break;
        frame = f;
        s.tick();
        if (idle(s)) { end = f; break; }
        if (s.blocked) break;
      }
    }
    if (JSON.stringify(ops) !== JSON.stringify(nv.ops) || (!c.stalls && end !== nv.end)) {
      bad.push(`bank ${c.bank} chunk ${c.chunk}: native ${JSON.stringify(nv.ops)} end ${nv.end}; port ${JSON.stringify(ops)} end ${end}`);
    }
  });
  ROP4_BG_DIMS.delete(250);
  assert.deepEqual(bad.slice(0, 5), []);
});

function camRows(rows) {
  const bad = [];
  for (const r of rows) {
    ROP4_BG_DIMS.set(250, r.img);
    const map = synth(hex([r.op, ...r.operands]), { bg: 250 });
    const s = session(map);
    if (r.pos) s.objectPos4 = () => ({ x: r.pos[0], y: r.pos[1] });
    s.loadMap(920);
    const tl = [];
    const sample = () => { const f = s.game.cameraFx4; tl.push([f.state & 0xff, f.effOn, f.count, f.cursorBusy]); };
    s.dispatchEvent(255, 1);
    sample();
    let end = null;
    if (idle(s)) end = 0;
    else {
      for (let f = 1; f <= 60; f += 1) {
        s.tick(); sample();
        if (idle(s)) { end = f; break; }
      }
    }
    if (end !== r.end || JSON.stringify(tl) !== JSON.stringify(r.tl)) bad.push(`op${r.op}[${r.operands}] native end ${r.end} port ${end}`);
  }
  ROP4_BG_DIMS.delete(250);
  assert.deepEqual(bad.slice(0, 6), []);
}

test('cam vectors: the camera/cursor-effect ops walk the real Camera::ProcCamera timeline (state, IsEffOn, count, cursor-moving) per frame', () => {
  const { rows } = vec('cam-vectors.json');
  assert.equal(rows.length, 382);
  camRows(rows);
});

test('cam-extra vectors: camera4.js\'s setFlashLightZoom4 / setCircleOnOff4 / changeToneAlpha4 (ops 8 / 84 / 87: zero corpus sites, fail-closed in the VM) walk the real Camera::ProcCamera timeline', () => {
  // Native: tools/rop-audit/rop4-vm-cpu.py camx runs the REAL SetMovePos-less onFunction arms (SetFlashLightZoom
  // @0xa7928 / SetCircleOnOff @0xa783c / ChangeToneAlpha @0xa77b0) and then TickMovie's IsEffOn hold arm @0x87194
  // (ONE ProcCamera per held frame, release the frame it reads effOn == 0). The port setters are driven directly.
  const { rows } = vec('cam-extra-vectors.json');
  assert.equal(rows.length, 22);
  const bad = [];
  for (const r of rows) {
    ROP4_BG_DIMS.set(250, r.img);
    const s = session(synth('11', { bg: 250 }));
    s.loadMap(920);
    const fx = s.game.cameraFx4;
    const env = s.cameraEnv4();
    const [a, b2, c] = r.operands;
    if (r.op === 8) cam4.setFlashLightZoom4(fx, env, a === 1, s8(b2));
    else if (r.op === 84) cam4.setCircleOnOff4(fx, env, a === 1);
    else cam4.changeToneAlpha4(fx, env, s8(a), s8(b2), s8(c));
    const tl = [];
    const sample = () => tl.push([fx.state & 0xff, fx.effOn, fx.count, fx.cursorBusy]);
    sample();
    let end = null;
    for (let f = 1; f <= 60; f += 1) {
      if (fx.effOn !== 0) { cam4.procCamera4(fx, env); sample(); continue; }
      sample();
      end = f;
      break;
    }
    if (end !== r.end || JSON.stringify(tl) !== JSON.stringify(r.tl)) bad.push(`op${r.op}[${r.operands}] native end ${r.end} port ${end}`);
  }
  ROP4_BG_DIMS.delete(250);
  assert.deepEqual(bad.slice(0, 6), []);
});

/** Waits the port deliberately keeps (see the file header): op22 (offline EP purchase popup),
 *  op41 (host-owned route select), op60 (host-owned battle), op80 (consumes its transition). */
const SKIP_ADAPTATIONS = new Set([22, 41, 60, 80]);

test('skip vectors: MovieSkip / TickMovie release sequences with the skip flag set after the op armed its wait', () => {
  const { rows } = vec('skip-vectors.json');
  const lookup = new Map(corpusOps().map((e) => [`${e.op}:${e.operands.join(',')}`, e]));
  const bad = [];
  let compared = 0;
  for (const [op, operands, , seq] of rows) {
    if (seq === null || SKIP_ADAPTATIONS.has(op)) continue;
    const e = lookup.get(`${op}:${operands.join(',')}`);
    const b = banks.get(e.at[0]);
    const map = { id: b.id, imageId: 0, doors: [], functions: b.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: b.strings, mapFile: b.header.mapFile };
    const s = session(map);
    s.loadMap(b.id);
    const instr = decodeRoP4Function(hex([op, ...operands]), { mapId: b.id, chunkId: e.at[1] });
    const entry = { id: e.at[1], pc: 0, instructions: instr };
    s.wait = null; s.funcQueue.length = 0; s.funcQueue.push(entry); s.effects.length = 0; s.skipping = false;
    s.execute(entry, instr[0]);
    if (s.wait === null || s.blocked) continue;
    s.skipping = true;
    const got = [];
    for (let i = 0; i < 6; i += 1) {
      s.tick();
      if (s.blocked) { got.push('H'); break; }
      const rel = s.wait === null;
      got.push(rel ? 0 : 1);
      if (rel) break;
    }
    compared += 1;
    if (JSON.stringify(got) !== JSON.stringify(seq)) bad.push(`op${op}[${operands}] native ${JSON.stringify(seq)} port ${JSON.stringify(got)}`);
  }
  assert.ok(compared > 1000, `compared ${compared} release sequences`);
  assert.deepEqual(bad.slice(0, 8), []);
});

test('skip adaptations: op41 stays a host-owned park under a skip pulse; op60 releases in the intro states (MovieSkip-60 @0x86a64); op22 releases offline', () => {
  const route = started('2909');
  assert.equal(route.wait, 'route');
  route.setSkipEvent(true); route.tick(); route.setSkipEvent(false);
  assert.equal(route.wait, 'route', 'native MovieSkip-41 @0x86aa0 releases the script wait, the port keeps the route menu as the park (host contract)');
  const battle = started('3c0806000805');
  assert.equal(battle.wait, 'battle');
  battle.setSkipEvent(true); battle.tick(); battle.setSkipEvent(false);
  assert.equal(battle.wait, null, 'native MovieSkip-60 @0x86a64 releases while [+0x320] <= 1 (skipBattle: the battle lane is the native event frame now, src/game/rop4/battle4.js)');
  const ep = started('160003061100'.slice(0, 8));
  assert.equal(ep.wait, 'yield', 'op22 (EP purchase popup, retired online store) collapses to a one-frame yield offline');
});

test('chain vectors: op35 goto / op16 / op90 dispatch scenarios — the op schedule equals the real TickEvent', () => {
  const { rows } = vec('chain-vectors.json');
  assert.equal(rows.length, 85);
  assert.ok(rows.some((r) => r.name.startsWith('unknown-')), 'the onFunction DEFAULT arm scenarios');
  for (const r of rows) {
    const map = {
      id: 920, imageId: 0, doors: [],
      functions: { count: r.funcs.length, chunks: r.funcs.map((h, id) => ({ id, hex: h })) },
      conditions: { count: r.conds.length, chunks: r.conds.map((h, id) => ({ id, hex: h })) },
      strings: { count: 0, entries: [] },
    };
    const s = session(map);
    s.loadMap(920);
    let frame = 0;
    const ops = [];
    const orig = s.execute.bind(s);
    s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
    if (r.skipAt === 'pre') s.setSkipEvent(true);
    s.dispatchEvent(255, 1);
    if (r.skipAt === 0) s.setSkipEvent(true);
    for (let f = 1; f < 14; f += 1) {
      frame = f;
      s.tick();
      if (r.skipAt === f) s.setSkipEvent(true);
    }
    assert.deepEqual(ops, r.ops, `${r.name} skipAt=${r.skipAt}`);
  }
});

// ------------------------------------------------------------------------------------------
// 3. regression tests, one per proven mismatch
// ------------------------------------------------------------------------------------------

test('fix: a camera-effect park pumps ProcCamera ONCE per frame (the @0x9688c tail is GameFrame::Process state 3 only)', () => {
  // op91[1,0,5] fade: real TickEvent ends it on frame 7 (cam vectors); the old double pump ended it on 4.
  const [, ops] = runEvent('5b010005');
  assert.deepEqual(ops, [[0, 91]]);
  let n = 0;
  const s2 = started('5b010005');
  while (!idle(s2) && n < 20) { s2.tick(); n += 1; }
  assert.equal(n, 7);
  // op89[0,3,5] cover-in: frame 7 too; op92[5,1] flash: frame 7; op4 zoom (flag 5): frame 8.
  for (const [h, want] of [['59000305', 7], ['5c0501', 7], ['042301a00005', 8], ['6505', 7]]) {
    const q = started(h);
    let k = 0;
    while (!idle(q) && k < 30) { q.tick(); k += 1; }
    assert.equal(k, want, `chunk ${h}`);
  }
});

test('fix: the ProcCamera tail still ramps an effect left running in the idle room (state 3)', () => {
  const s = started('11'); // an idle room
  s.game.cameraFx4.state = 5; s.game.cameraFx4.effOn = 1; s.game.cameraFx4.count = 3;
  s.tick();
  assert.equal(s.game.cameraFx4.count, 2, 'one pump per idle tick');
  s.tick(); s.tick();
  assert.equal(s.game.cameraFx4.count, 0);
});

test('fix: EventMgr::Process walks a cursor-driven camera move on every event frame, not only in the idle room', () => {
  // op1 starts the walk (cursor-moving flag), op16[5] keeps the event alive; native: the walk
  // runs frames 1..4 while the delay counts (events vector bank 137 chunk 25).
  ROP4_BG_DIMS.set(250, [421, 240]);
  const s = started('01010105' + '1005', { bg: 250 });
  ROP4_BG_DIMS.delete(250);
  assert.equal(s.game.cameraFx4.cursorBusy, 1);
  const f = s.game.cameraFx4;
  const before = f.curX;
  s.tick();
  assert.notEqual(f.curX, before, 'the camera walked during the delay frame');
});

test('fix: cond 0 reads bit (operand-1) of gd+0x1847 — operands 1 and 2 are different cells', () => {
  const s = started('11');
  const c = (o) => s.evaluateCondition({ code: 0, operands: Uint8Array.from([o]), offset: 0 }, 0);
  s.game.buyItems = [1, 0];
  assert.deepEqual([c(0), c(1), c(2), c(3)], [false, true, false, false]);
  s.game.buyItems = [0, 1];
  assert.deepEqual([c(0), c(1), c(2), c(3)], [false, false, true, false]);
});

test('fix: op47 calls Cursor::SetItemCursor(-1,0) unconditionally (type 1 -> 0 even with no armed item)', () => {
  const s = started('11');
  s.game.cursorType = 1; s.game.useData[0] = -1; s.game.itemSlots = [7];
  const ins = decodeRoP4Function('2f07', { mapId: 920, chunkId: 0 });
  const entry = { id: 0, pc: 0, instructions: ins };
  s.funcQueue.push(entry);
  s.execute(entry, ins[0]);
  assert.equal(s.game.cursorType, 0);
  s.game.cursorType = 2;
  s.execute(entry, ins[0]);
  assert.equal(s.game.cursorType, 2, 'types 2/3 are left alone (@0x5f154)');
});

test('fix: op15 deselect = InitUseData + ChangeHandCursor: use := -1, context := hero, cursor type := 0 for every type', () => {
  for (const type of [0, 1, 2, 3]) {
    const s = started('11');
    s.game.heroChar = 2; s.game.contextByte = 5; s.game.useData[0] = 12; s.game.cursorType = type;
    const ins = decodeRoP4Function('0f0000', { mapId: 920, chunkId: 0 });
    const entry = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(entry);
    s.execute(entry, ins[0]);
    assert.deepEqual([s.game.useData[0], s.game.contextByte, s.game.cursorType], [-1, 2, 0], `type ${type}`);
  }
});

test('fix: item select re-mirrors the use char to the hero unless the bag holds exactly one item (ChangeUseItem @0x937bc)', () => {
  for (const [bag, want] of [[[12], 5], [[12, 13], 2]]) {
    const s = started('11');
    s.game.heroChar = 2; s.game.contextByte = 5; s.game.itemSlots = [...bag]; s.game.useData[0] = -1;
    const ins = decodeRoP4Function('0f010c', { mapId: 920, chunkId: 0 });
    const entry = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(entry);
    s.execute(entry, ins[0]);
    assert.deepEqual([s.game.useData[0], s.game.cursorType, s.game.contextByte], [12, 1, want]);
  }
});

test('fix: every scene load resets the cursor type to 0 (Cursor::InitValue) and re-initialises the use cell + use char', () => {
  const a = synth('11');
  const b = { ...synth('11'), id: 921 };
  const s = session(a);
  s.maps = undefined;
  const s2 = new RoP4GameSession({ maps: [a, b], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s2.loadMap(920);
  s2.game.heroChar = 3; s2.game.contextByte = 6; s2.game.useData[0] = 9; s2.game.cursorType = 2;
  s2.enterMap(921);
  assert.deepEqual([s2.game.cursorType, s2.game.useData[0], s2.game.contextByte], [0, -1, 3]);
});

test('fix: op40 also resets the timeline select cells (SetTimeLineSelect(0,0) tail) and op120 stores the s16 of bytes 2..3', () => {
  const s = started('11');
  s.game.timelineSel4 = [4, 9];
  const ins40 = decodeRoP4Function('28', { mapId: 920, chunkId: 0 });
  const e40 = { id: 0, pc: 0, instructions: ins40 };
  s.funcQueue.push(e40);
  s.execute(e40, ins40[0]);
  assert.deepEqual(s.game.timelineSel4, [0, 0]);
  assert.equal(s.game.passChar4.every((v) => v === -1), true);
  const ins120 = decodeRoP4Function('7801172100', { mapId: 920, chunkId: 0 });
  const e120 = { id: 0, pc: 0, instructions: ins120 };
  s.funcQueue.push(e120);
  s.execute(e120, ins120[0]);
  assert.equal(s.game.passChar4[5 * 23 + 1], 33, 'cell 5*col+row = s16(bytes 2..3)');
  assert.deepEqual(s.game.timelineSel4, [1, 23]);
});

test('fix: op59 BattleEnd and the op58 gauge win return the skip flag (one-frame yield unless skipping)', () => {
  const s = started('3b05');
  assert.equal(s.wait, 'yield');
  assert.equal(s.game.battleBusy4, 0xff, 'ReleaseBattle @0x80ca0 left 0xff in [+0x320]');
  const k = session(synth('11'));
  k.loadMap(920);
  k.setSkipEvent(true);
  const ins = decodeRoP4Function('3b05', { mapId: 920, chunkId: 0 });
  const entry = { id: 0, pc: 0, instructions: ins };
  k.funcQueue.push(entry);
  k.execute(entry, ins[0]);
  assert.equal(k.wait, null, 'skipping continues');
  // op58 with the battle gauge one step from 10: the win arm yields too.
  const w = session(synth('11', { strings: { count: 1, entries: [{ id: 0, hex: '6100', text: 'a' }] } }));
  w.loadMap(920);
  w.game.paramBytes4[0] = 9;
  const i58 = decodeRoP4Function('3a01080802000001', { mapId: 920, chunkId: 0 });
  const e58 = { id: 0, pc: 0, instructions: i58 };
  w.funcQueue.push(e58);
  w.execute(e58, i58[0]);
  assert.equal(w.wait, 'yield');
});

test('fix: a skip pulse releases the camera parks, the cut-in and the compare card; a QTE keeps holding', () => {
  // camera: one pump, then release in the same tick (MovieSkip slot @0x86950)
  const cam = started('5b010005');
  assert.equal(cam.wait, 'camera');
  cam.setSkipEvent(true); cam.tick();
  assert.equal(cam.wait, null, 'op91 released by the skip flag');
  // op82 (SetBlind) is the DEFAULT slot: the hold arm eats the flag and keeps holding
  const blind = started('520102');
  assert.equal(blind.wait, 'camera');
  blind.setSkipEvent(true); blind.tick();
  assert.equal(blind.wait, 'camera');
  assert.equal(blind.skipping, false, 'TickMovie @0x87194 hold arm clears the skip flag');
  // cut-in (op64): InitTextBox slot releases at once whatever the counter
  const cut = started('400105');
  assert.equal(cut.wait, 'cutin');
  cut.setSkipEvent(true); cut.tick();
  assert.equal(cut.wait, null, 'MovieSkip-64 @0x86a78 releases the cut-in');
  // compare card (op25): the hold byte is cleared on release
  const chk = started('3c08060008051908');
  chk.resolveBattle(2);
  assert.equal(chk.wait, 'battleCheck');
  chk.setSkipEvent(true); chk.tick();
  assert.equal(chk.wait, null, 'MovieSkip-25 @0x869ec releases');
  assert.equal(chk.game.battleCheckHold4, 0);
  // QTE (op38): MovieSkip-38 is the default slot, TickMovie-38 holds while [+0xba] != 0
  const qte = started('261e3203021011');
  assert.equal(qte.wait, 'qte');
  qte.setSkipEvent(true); qte.tick();
  assert.equal(qte.wait, 'qte');
  assert.notEqual(qte.qte, null);
});

test('fix: the deferred latch dispatches (op35 goto) clear the skip flag first (InitNewTemp @0x89424)', () => {
  const conds = ['', '00'];
  for (let i = 2; i < 24; i += 1) conds.push('00');
  conds.push('02');
  const map = {
    id: 920, imageId: 0, doors: [],
    functions: { count: 3, chunks: [{ id: 0, hex: '2318' }, { id: 1, hex: '11' }, { id: 2, hex: '100511' }] },
    conditions: { count: 25, chunks: conds.map((h, id) => ({ id, hex: h })) },
    strings: { count: 0, entries: [] },
  };
  const s = session(map);
  s.loadMap(920);
  let frame = 0;
  const ops = [];
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
  s.dispatchEvent(255, 1);
  s.setSkipEvent(true);
  for (let f = 1; f < 10; f += 1) { frame = f; s.tick(); }
  assert.deepEqual(ops, [[0, 35], [1, 16], [6, 17]], 'op16[5] still counts 5 frames after the goto');
});

test('fix: op74 stops the skip first; ops 75/77/79 and op114 token0==0 return the skip flag / yield per the real onFunction', () => {
  const run = (h, skip) => {
    const s = session(synth('11', { strings: { count: 4, entries: [0, 1, 2, 3].map((id) => ({ id, hex: '6100', text: 'a' })) } }));
    s.loadMap(920);
    s.skipping = skip;
    const ins = decodeRoP4Function(h, { mapId: 920, chunkId: 0 });
    const entry = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(entry);
    s.execute(entry, ins[0]);
    return s;
  };
  // op75/op77/op79 are S-class: continue while skipping, yield otherwise
  for (const h of ['4b0137004200', '4d0c', '4f0114']) {
    assert.equal(run(h, false).wait, 'yield', h);
    assert.equal(run(h, true).wait, null, h);
  }
  // op114 with token0 == 0 yields unconditionally, even while skipping
  assert.equal(run('72000b01', true).wait, 'yield');
  assert.equal(run('72000b01', false).wait, 'yield');
});

test('fix: op74 stops the skip first (@0x8b9dc) and always shows its popup; op58 clamps the battle gauge (CalcBattleParam @0x89b44)', () => {
  const strings = { count: 4, entries: [0, 1, 2, 3].map((id) => ({ id, hex: '6100', text: 'a' })) };
  const s74 = session(synth('11', { strings }));
  s74.loadMap(920);
  s74.skipping = true;
  const i74 = decodeRoP4Function('4a0001', { mapId: 920, chunkId: 0 });
  const e74 = { id: 0, pc: 0, instructions: i74 };
  s74.funcQueue.push(e74);
  s74.execute(e74, i74[0]);
  assert.equal(s74.skipping, false, 'StopSkip ran before the text');
  assert.equal(s74.wait, 'dialogue', 'the popup is shown even though the flag was set');
  // op58 [.., string 0, delta]: the gauge is param cell 0; < 0 clamps to 0, >= 10 wins (mission 12 + BattleEnd 20)
  for (const [start, delta, want, win] of [[3, -5, 0, false], [3, 2, 5, false], [9, 1, 10, true], [4, 100, 10, true]]) {
    const s = session(synth('11', { strings }));
    s.loadMap(920);
    s.game.paramBytes4[0] = start;
    const ins = decodeRoP4Function(`3a010808020000${(delta & 0xff).toString(16).padStart(2, '0')}`, { mapId: 920, chunkId: 0 });
    const entry = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(entry);
    s.execute(entry, ins[0]);
    assert.equal(s.game.paramBytes4[0], want, `gauge ${start} ${delta >= 0 ? '+' : ''}${delta}`);
    assert.equal(s.effects.some((e) => e.type === 'battleTeardown' && e.result === 20), win, `win arm for ${start}/${delta}`);
    assert.equal(s.wait, win ? 'yield' : 'dialogue');
  }
});

test('fix: bytes 0x79..0xfe take the native onFunction DEFAULT arm — no token, no effect, one-frame yield (continue while skipping)', () => {
  // Native (@0x8ae08-0x8ae10 + @0x8b000, words pinned above): the op is the sign-extended byte, the
  // table covers 0..0x78 only, the DEFAULT arm returns `ldrb [evmgr+#0x7c5]` = the skip flag and
  // TickMovie / MovieSkip route the latch to their DEFAULT slots (release next frame, not handled).
  // The old port halted ("unsupported function opcode"). The real EventMgr schedules are the
  // chain-vectors `unknown-*` rows (replayed above); here the arm is also pinned unit-wise.
  for (const op of [0x79, 0x7f, 0x80, 0xc8, 0xfe]) {
    const [s, ops] = runEvent(`${op.toString(16)}11`);
    assert.ok(!s.blocked, `op${op} must not halt`);
    assert.deepEqual(ops, [[0, op], [1, 17]], `op${op}: yields exactly one frame, no operand byte is consumed`);
    const k = started(`${op.toString(16)}11`);
    assert.equal(k.error ?? null, null);
  }
  // while skipping the arm returns 1: the next op runs in the same pump
  const [, skipOps] = runEvent('c811', { prep: (s) => s.setSkipEvent(true) });
  assert.deepEqual(skipOps, [[0, 200], [0, 17]]);
  // byte 0xff is NOT an opcode (doScript string-message arm): still fail closed
  assert.throws(() => started('ff'), /unsupported function opcode 255/);
});

test('ops-extra vectors: the 19 opcodes no shipped chunk carries — native return class / width / lanes; port halts only on the 15 with a presentation-only native arm', () => {
  // Zero corpus sites (tools/rop-audit/rop4-vm-cases.mjs NON_CORPUS_OPS): scripts are fixed APK data, so these
  // arms are unreachable in the shipped build. The native arm is still run under unicorn on synthetic operand
  // sets (all-zero / all-one / ascending / mixed / 0xff): every one consumes exactly its table width, returns the
  // skip flag (op32/op62/op70/op83-87/op96/op98-100/op8 = `ldrb r5,[+0x7c5]`) or 1, and touches no GameData lane,
  // item cell or cursor type. Ops 9/11/14/53 are implemented in the port and replay exactly.
  const { states, rows } = vec('ops-extra-vectors.json');
  const extra = extraOps();
  assert.equal(rows.length, extra.length);
  assert.deepEqual([...new Set(rows.map((r) => r[0]))], [...NON_CORPUS_OPS]);
  const halts = new Set();
  const bad = [];
  const mapFile = banks.get(0).header.mapFile;
  rows.forEach(([op, operands, per]) => {
    const bank = banks.get(0);
    const instr = decodeRoP4Function(hex([op, ...operands]), { mapId: 0, chunkId: 0 });
    let k = 0;
    for (let si = -1; si < 3; si += 1) {
      for (const skip of [0, 1]) {
        const n = per[k]; k += 1;
        if (!Array.isArray(n)) continue; // the unicorn harness hit an unmodelled instruction (op30 negative / 0xff delta)
        const s = session(opsMap(bank, op, mapFile));
        s.loadMap(0);
        s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
        const entry = { id: 0, pc: 0, instructions: instr };
        s.funcQueue.push(entry);
        s.skipping = skip === 1;
        let cls;
        try { s.execute(entry, instr[0]); cls = s.blocked ? 'H' : (s.wait === null ? 'C' : 'Y'); } catch (err) { cls = 'T'; }
        const [nret, npos, ngd, nit, ncur] = n;
        assert.equal(npos, FUNCTION_WIDTHS_ROP4[op], `op${op} native width`);
        assert.deepEqual([ngd, nit, ncur], [{}, {}, si < 0 ? 0 : states[si].cursorType], `op${op} touches no lane / bag / cursor type natively`);
        if (cls === 'H' || cls === 'T') { halts.add(op); continue; }
        if (cls !== (nret === 1 ? 'C' : 'Y')) bad.push(`op${op}[${operands}] skip ${skip}: native ${nret} port ${cls}`);
      }
    }
  });
  assert.deepEqual(bad.slice(0, 6), []);
  assert.deepEqual([...halts].sort((a, b) => a - b), [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100],
    'fail-closed set: each of these is a presentation-only native arm (camera / tone / blur / map-distort / particle effect, '
    + 'ins-timer adjust, text op with no string-bank reader) with zero corpus sites');
});

test('fix: every cond-18 evaluation overwrites the GameFrame map-set-back flag with (slot == 1) (SetMapSetBack @0x93e14)', () => {
  const s = started('11');
  const ev = (slot, id) => s.evaluateCondition({ code: 18, operands: Uint8Array.from([slot, id]), offset: 0 }, 0);
  assert.equal(s.game.mapSetBack4 ?? 0, 0);
  assert.equal(ev(1, 3), true);
  assert.equal(s.game.mapSetBack4, 1, 'slot 1 arms DrawMapSetBack');
  assert.equal(ev(2, 1), true);
  assert.equal(s.game.mapSetBack4, 0, 'any other slot clears it again (the last cond 18 decides)');
  assert.equal(ev(1, 2), true);
  assert.equal(ev(3, 2), true);
  assert.equal(s.game.mapSetBack4, 0);
});

test('curs vectors: the scripted cursor moves (ops 9..12) walk the real SetMovePos / SetNextMove / ProcEvtCursor timeline (cursor, busy byte, effOn, camera scroll per frame)', () => {
  // Native: tools/rop-audit/rop4-vm-cpu.py curs — Scene::LoadScene + Cursor::InitValue (ChangeLoadRes
  // @0x96964-0x9696c), then the real EventMgr frames: SetMovePos @0x88a74 -> MoveDirectX/Y (ops 9/10) or
  // SetNextMove @0x5fc90 (ops 11/12), TickMovie hold @0x87120 -> ProcEvtCursor @0x5fb14, MovieSkip slot @0x869ac.
  const { rows } = vec('curs-vectors.json');
  assert.ok(rows.length > 3000, `${rows.length} scenarios`);
  const bad = [];
  for (const r of rows) {
    ROP4_BG_DIMS.set(250, r.img);
    const map = synth(hex([r.op, ...r.operands, 17, 17]), { bg: 250 });
    const s = session(map);
    if (r.pos) s.objectPos4 = () => ({ x: r.pos[0], y: r.pos[1] });
    s.loadMap(920);
    const ops = [];
    let frame = 0;
    const orig = s.execute.bind(s);
    s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
    const tl = [];
    const sample = () => {
      const fx = s.game.cameraFx4;
      const c = s.cursorBlk4;
      tl.push([s16le(c, 0xc), s16le(c, 0xe), c[0x23], fx.effOn, fx.curX, fx.curY]);
    };
    if (r.skipAt === 'pre') s.setSkipEvent(true);
    s.dispatchEvent(255, 1);
    if (r.skipAt === 0) s.setSkipEvent(true);
    sample();
    let end = null;
    if (idle(s)) end = 0;
    else {
      for (let f = 1; f < 80; f += 1) {
        frame = f;
        s.tick();
        sample();
        if (r.skipAt === f) s.setSkipEvent(true);
        if (idle(s)) { end = f; break; }
      }
    }
    if (end !== r.end || JSON.stringify(ops) !== JSON.stringify(r.ops) || JSON.stringify(tl) !== JSON.stringify(r.tl)) {
      bad.push(`bank ${r.bank} op${r.op}[${r.operands}] skip ${r.skipAt}: native end ${r.end} ${JSON.stringify(r.ops)} ${JSON.stringify(r.tl.slice(0, 4))}; port end ${end} ${JSON.stringify(ops)} ${JSON.stringify(tl.slice(0, 4))}`);
    }
  }
  ROP4_BG_DIMS.delete(250);
  assert.deepEqual(bad.slice(0, 5), []);
  assert.equal(bad.length, 0);
});

test('fix: a host world cursor adopted through session.cursorSession4 is THE cursor the scripted ops 9..12 move (scene-load InitValue included)', () => {
  ROP4_BG_DIMS.set(250, [600, 300]);
  const s = session(synth('0b900150000511', { bg: 250 })); // op11 (x=400, y=80, dur 5), then op17
  const host = makeCursor4({
    frame: { x0: 0, y0: 0, w: 360, h: 240 }, bg: { w: 600, h: 300 },
    world: { camera: () => s.game.cameraFx4, map: () => ({ imgW: 600, imgH: 300 }), canMoveMap: () => 0 },
  });
  s.cursorSession4 = host;
  s.loadMap(920); // Cursor::InitValue runs on the adopted block (the centre of the 324/360 wide room view)
  const centre = { x: host.cursor.x, y: host.cursor.y };
  assert.notDeepEqual(centre, { x: 0, y: 0 });
  s.dispatchEvent(255, 1);
  assert.equal(s.wait, 'cursor', 'op11 parks on the SetNextMove glide');
  assert.equal(host.blk[0x23], 1, 'the busy byte lives in the host block');
  let frames = 0;
  while (!idle(s) && frames < 200) { s.tick(); frames += 1; }
  assert.ok(idle(s) && frames > 1, 'the park lasts the glide, not one frame');
  assert.deepEqual({ x: host.cursor.x, y: host.cursor.y }, { x: 400, y: 80 }, 'the host cursor ends on the target');
  assert.equal(host.blk[0x23], 0);
  ROP4_BG_DIMS.delete(250);
});

// ------------------------------------------------------------------------------------------
// [P4-C10] the op77 caption plate (EventMgr::onFunction cases @0x8b35c / @0x8b39c)
// ------------------------------------------------------------------------------------------

/** [address, word, meaning]: op77 / op76, the cells they write and the readers of those cells. */
const PLATE_PINS = [
  [0x8b368, 0xebfff04d, 'op77: bl GetFuncByteToken(1) (token byte 0 -> [+0xd6])'],
  [0x8b36c, 0xe3a03001, 'op77: mov r3,#1'],
  [0x8b370, 0xe5c43328, 'op77: strb r3,[r4,#0x328] (the plate flag := 1, before the box)'],
  [0x8b37c, 0xe3a02002, 'op77: mov r2,#2 (mode 2)'],
  [0x8b380, 0xebffd497, 'op77: bl SetTextBox(token0, 2)'],
  [0x8b384, 0xe3a03005, 'op77: mov r3,#5'],
  [0x8b388, 0xe5843354, 'op77: str r3,[r4,#0x354] (maxLines 5)'],
  [0x8b390, 0xebffe54b, 'op77: bl SetCurLineLength'],
  [0x8b394, 0xe5d457c5, 'op77: ldrb r5,[r4,#0x7c5] (continue while skipping, else a yield)'],
  [0x8b39c, 0xe3a05000, 'op76: mov r5,#0 (a yield, skip flag or not)'],
  [0x8b3a0, 0xe5c45328, 'op76: strb r5,[r4,#0x328] (the plate flag := 0)'],
  [0x8b3a8, 0xebffe8fb, 'op76: bl InitTextBox'],
  [0x8b3ac, 0xeaffff14, 'op76: b 0x8b004 (the epilogue returns r5)'],
  [0x80170, 0xea00002b, 'RemoveUI slot 0x4c -> 0x80224'],
  [0x80174, 0xea00002a, 'RemoveUI slot 0x4d -> 0x80224'],
  [0x80224, 0xe8bd8010, 'RemoveUI: pop {r4,pc} (the plate outlives its op release)'],
  [0x8060c, 0xe5840330, 'SetTextBox: str r0,[r4,#0x330] (null for an id outside the bank)'],
  [0x80614, 0x0a000048, 'SetTextBox: beq 0x8073c (no string: +0x32a := -1, no box)'],
  [0x8066c, 0xe5d43328, 'SetTextBox: ldrb r3,[r4,#0x328]'],
  [0x80674, 0x1afffff5, 'SetTextBox: bne 0x80650 (the plate wraps at viewW - 0x28)'],
  [0x84978, 0xe5d43328, 'SetCurLineLength: ldrb r3,[r4,#0x328]'],
  [0x84980, 0x1afffff6, 'SetCurLineLength: bne 0x84960 (cur := plen, the whole page at once)'],
  [0x858dc, 0xe5d53328, 'KeyPressedInTextBox: ldrb r3,[r5,#0x328]'],
  [0x858e4, 0x1affffe9, 'KeyPressedInTextBox: bne 0x85890 (an OK release on the last page is swallowed, the box stays)'],
  [0x857ec, 0xe18430b2, 'InitTextBox: strh r3(-1),[r4,r2(0x32a)] (the box closes; +0x328 is not written)'],
  [0x85800, 0xe5842354, 'InitTextBox: str r2(2),[r4,#0x354]'],
  [0x87310, 0xebfff921, 'InitTemp (the script end): bl InitTextBox'],
  [0x872d8, 0xebfff92f, 'InitNewTemp: bl InitTextBox'],
  [0x873cc, 0xebfff8f2, 'InitValue (every scene load): bl InitTextBox'],
  [0x8c15c, 0xe5c45328, 'EventMgr::C1: strb r5,[r4,#0x328]'],
  [0x8c638, 0xe5c45328, 'EventMgr::C2: strb r5,[r4,#0x328]'],
  [0x8a468, 0xe5d030bb, 'PostRender: ldrb r3,[r0,#0xbb] (a script runs)'],
  [0x8a488, 0xe5d037c5, 'PostRender: ldrb r3,[r0,#0x7c5] (nothing is drawn while skipping)'],
  [0x8a674, 0xebffd012, 'PostRender: bl IsTalkState'],
  [0x8a688, 0xebffe704, 'PostRender: bl DrawText (every frame the box is up)'],
  [0x8a55c, 0xe5d4375c, 'PostRender: ldrb r3,[r4,#0x75c] (the palette tone, drawn after DrawText)'],
];

test('[P4-C10] native words: op77 / op76 write the plate flag and the box; only they and the constructors store +0x328; the op release keeps the box', (t) => {
  if (!ELF) return t.skip('libroomofprey4.arm32 not staged');
  for (const [va, w, meaning] of PLATE_PINS) assert.equal(hex8(word(va)), hex8(w), `${hex8(va)} ${meaning}`);
  assert.equal(tableTarget(0x8ae14, 76), 0x8b39c, 'onFunction op76');
  assert.equal(tableTarget(0x8ae14, 77), 0x8b35c, 'onFunction op77');
  assert.equal(tableTarget(0x86afc, 76), 0x86d30, 'TickMovie op76: the release DEFAULT');
  assert.equal(tableTarget(0x86afc, 77), 0x86d30, 'TickMovie op77: the release DEFAULT');
  assert.equal(tableTarget(0x86778, 76), 0x8697c, 'MovieSkip op76: not handled');
  assert.equal(tableTarget(0x86778, 77), 0x8697c, 'MovieSkip op77: not handled');
  assert.equal(tableTarget(0x80128, 0x4c - 0x3a), 0x80224, 'RemoveUI 0x4c');
  assert.equal(tableTarget(0x80128, 0x4d - 0x3a), 0x80224, 'RemoveUI 0x4d');
  // every immediate store (STR / STRB, any addressing) with offset 0x328 in the code
  const stores = [];
  for (let va = 0x3000; va < 0xf0000; va += 4) {
    const w = word(va);
    if (((w >>> 26) & 3) === 1 && ((w >>> 25) & 1) === 0 && ((w >>> 20) & 1) === 0 && (w & 0xfff) === 0x328) stores.push(va);
  }
  assert.deepEqual(stores, [0x8b370, 0x8b3a0, 0x8c15c, 0x8c638]);
});

/** Scene 163 with its real banks (the opening of a fresh install: entry C0 -> F0). */
function scene163() {
  const b = banks.get(163);
  return session({ id: 163, imageId: 0, doors: [], functions: b.functions, conditions: b.conditions, strings: b.strings, mapFile: b.header.mapFile });
}
/** [the string id of the box op77 raised (null: none), the +0x328 flag]. */
const plateOf = (s) => [s.plate4 === null ? null : s.plate4.textId, s.f328_4];

test('[P4-C10] scene 163 F0: op77 raises the caption plate, it stays up through ops 97 / 16 / 97, op76 closes it — frame for frame as the original', () => {
  // unicorn (the shipped opening of a fresh install, no input; EventMgr cells after each frame): op77(0) f12 (+0x328 1, +0x32a 0),
  // op77(1) f13 (+0x32a 1), DrawText every frame f12..f97 while op97 (f14), op16(60) (f26) and op97 (f86) run, op76 f98 (+0x328 0,
  // +0x32a -1). The port counts frames from the scene load: op77 at 9 / 10, op76 at 95 (the same intervals).
  const s = scene163();
  const ops = [];
  let frame = 0;
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { if (ins.opcode === 76 || ins.opcode === 77) ops.push([frame, ins.opcode]); return orig(e, ins); };
  s.loadMap(163);
  const seen = [];
  let hex1 = null;
  for (let f = 1; f <= 100; f += 1) {
    frame = f;
    s.tick();
    seen.push(plateOf(s));
    if (f === 10) hex1 = s.plate4?.hex ?? null;
  }
  assert.deepEqual(ops, [[9, 77], [10, 77], [95, 76]]);
  assert.ok(seen.slice(0, 8).every(([id, flag]) => id === null && flag === 0), 'no plate before op77');
  const runs = [];
  for (const v of seen.slice(8)) {
    const k = JSON.stringify(v);
    if (runs.length > 0 && runs[runs.length - 1][0] === k) runs[runs.length - 1][1] += 1;
    else runs.push([k, 1]);
  }
  assert.deepEqual(runs, [['[0,1]', 1], ['[1,1]', 85], ['[null,0]', 6]],
    'string 0 for one frame (f12), string 1 for 85 frames (f13..f97), closed from the op76 frame on (f98)');
  assert.equal(hex1, banks.get(163).strings.entries.find((e) => e.id === 1).hex, 'the plate is the bank string of token byte 0');
  assert.deepEqual(s.effects.filter((e) => e.type === 'plate').map((e) => [e.opcode, e.textId, e.up]),
    [[77, 0, true], [77, 1, true], [76, null, false]]);
});

test('[P4-C10] a skip pulse inside the plate window: MovieSkip releases the delay, op97 and op76 run in that frame and the plate closes (unicorn: the same frame, f31)', () => {
  // unicorn: the skip key released before f31 (18 frames after op77(1), inside op16(60)): in f31 MovieSkip(16) releases, op97 and op76
  // (+ InitTextBox) run; +0x328 0, +0x32a -1; nothing is drawn (the skip flag gates PostRender @0x8a488)
  const s = scene163();
  const ops = [];
  let frame = 0;
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
  s.loadMap(163);
  for (let f = 1; f <= 27; f += 1) { frame = f; s.tick(); }
  assert.equal(s.wait, 'delay');
  assert.deepEqual(plateOf(s), [1, 1]);
  frame = 28;
  s.setSkipEvent(true);
  s.tick();
  s.setSkipEvent(false);
  assert.deepEqual(ops.filter(([f]) => f === 28).map(([, op]) => op), [97, 76]);
  assert.deepEqual(plateOf(s), [null, 0]);
  assert.equal(s.wait, 'yield', 'op76 yields even while skipping (r5 = 0 @0x8b39c)');
});

test('[P4-C10] op77 / op76 units: no skip check guards the box, a string the bank lacks raises none, every InitTextBox path and a replacing box close it, only op76 clears the flag', () => {
  const strings = { count: 2, entries: [{ id: 0, hex: '6100', text: 'a' }, { id: 1, hex: '6200', text: 'b' }] };
  // op77 [1] then op76: the plate and a one-frame yield, then the close and another yield
  let s = started('4d014c', { strings });
  assert.deepEqual([plateOf(s), s.wait, s.plate4.hex, s.plate4.mapId], [[1, 1], 'yield', '6200', 920]);
  s.tick();
  assert.deepEqual([plateOf(s), s.wait], [[null, 0], 'yield']);
  // under the skip flag op77 raises the box all the same (no skip check before SetTextBox @0x8b380) and the script runs into op76
  s = session(synth('4d014c', { strings }));
  s.loadMap(920);
  s.skipping = true;
  s.dispatchEvent(255, 1);
  assert.deepEqual(s.effects.filter((e) => e.type === 'plate').map((e) => [e.opcode, e.textId, e.up]), [[77, 1, true], [76, null, false]]);
  assert.deepEqual([plateOf(s), s.wait], [[null, 0], 'yield']);
  // a string the bank does not hold: Strings::getString answers null (@0xa00e0), SetTextBox closes the box (@0x80614 -> @0x8073c)
  s = started('4d0c', { strings });
  assert.deepEqual([plateOf(s), s.wait], [[null, 1], 'yield']);
  assert.deepEqual(s.effects.filter((e) => e.type === 'plate').map((e) => [e.opcode, e.textId, e.up]), [[77, 12, false]]);
  // a replacing display op: op73 [255, 0] writes the one box; the flag stays
  s = started('4d0149ff00', { strings });
  s.tick();
  assert.deepEqual([plateOf(s), s.wait], [[null, 1], 'dialogue']);
  // InitTemp at the script end (@0x87310): the plate closes, the flag stays
  s = started('4d01', { strings });
  s.tick();
  assert.equal(idle(s), true);
  assert.deepEqual(plateOf(s), [null, 1]);
  // InitValue at a scene load (@0x873cc; a load happens with the room idle, so the plate is put up by hand here)
  s = session(synth('11', { strings }));
  s.loadMap(920);
  s.plate4 = { textId: 1, hex: '6200', mapId: 920 };
  s.f328_4 = 1;
  s.loadMap(920);
  assert.deepEqual(plateOf(s), [null, 1]);
  // InitNewTemp before a deferred dispatch (@0x872d8)
  s = session(synth('11', { strings }));
  s.loadMap(920);
  s.plate4 = { textId: 1, hex: '6200', mapId: 920 };
  s.f328_4 = 1;
  s.dispatchDynamicEvent(255, 1, { initNewTemp: true });
  assert.deepEqual(plateOf(s), [null, 1]);
});

test('[P4-C10] census: 5 op77 / 4 op76 sites; every plate is closed by an op76 of its own chunk with only ops 16 / 77 / 91 / 97 between', () => {
  const sites = [];
  const between = new Set();
  for (const bank of banks.values()) {
    for (const ch of bank.functions.chunks) {
      const ins = decodeRoP4Function(ch.hex, { mapId: bank.id, chunkId: ch.id });
      let open = -1;
      ins.forEach((i, k) => {
        if (i.opcode === 77) {
          sites.push([bank.id, ch.id, i.offset, 77, i.operands[0]]);
          if (open < 0) open = k;
        } else if (i.opcode === 76) {
          sites.push([bank.id, ch.id, i.offset, 76]);
          assert.ok(open >= 0, `bank ${bank.id} chunk ${ch.id}: op76 @${i.offset} closes no plate`);
          for (const j of ins.slice(open + 1, k)) between.add(j.opcode);
          open = -1;
        }
      });
      assert.equal(open, -1, `bank ${bank.id} chunk ${ch.id}: a plate is left up at the chunk end`);
    }
  }
  assert.deepEqual(sites, [
    [47, 0, 102, 77, 12], [47, 0, 124, 76], [47, 0, 125, 77, 13], [47, 0, 147, 76],
    [163, 0, 25, 77, 0], [163, 0, 27, 77, 1], [163, 0, 49, 76],
    [348, 0, 115, 77, 10], [348, 0, 141, 76],
  ]);
  assert.deepEqual([...between].sort((a, b) => a - b), [16, 77, 91, 97], 'no text op, choice, scene change or goto inside a plate window');
});
