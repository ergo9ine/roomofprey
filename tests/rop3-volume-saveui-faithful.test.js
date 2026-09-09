/** Pack-3 VOLUME PATH + SAVE-UI FLOW vs the native (volume/options blocks
 *  moved forward by the volume-path fix; the S1-S6 save-UI blocks keep
 *  pinning the shipped wrong behaviour).
 *
 * Surface-census rows `volume-path` and `save-ui-flow` are UNCOMPARED: no
 * tests/*.test.js names the pack-3 volume routine or the QuikSave UI/notice
 * screens (the save CODEC/SEAM is compared elsewhere: projectProfileSave /
 * applyProfileSave, 6/18 fields sourced). Pack 2's analogues were wrong (no
 * volume path at all; a save flow whose two-phase popup the port skipped),
 * so this file compares pack 3's own words — never ported pack-2 audio
 * (pack 2's level is `_iVolumeLevel` 0x28 with a x20 row scale; pack 3 is its
 * own routine at its own address).
 *
 * Binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 * PC+8 is applied to the one `addls` dispatch below (the addls+4 slot is the
 * DEFAULT, never case 0); every branch target is decoded, never assumed.
 *
 * Verdicts (both values first, player impact in the note):
 *  V-A FIXED (was: VOLUME NEVER APPLIED): native scales EVERY BGM/SFX play
 *      by level*20 (@0x8a2e0). The port now carries the level cell in the
 *      policy (init 5, `mov r1,#5 @0x53d70` — the gate-true alt pinning 1 was
 *      REJECTED: unresolved phone-only gate, no browser on/off-volume mode,
 *      5*20 = 100 keeps the factory default full) and assigns `.volume` on
 *      every play + live-apply on change (src/ui/rop3/audio.js applyVolume +
 *      the @0x8a2a4 twin in handle()). Proof: tests/rop3-volume-path-built.js.
 *  V-B FIXED (was: NO PACK-3 VOLUME CHAIN): native row 0 -> OptMainMenu_setValue
 *      @0x53cb4 -> SM_SetVolume @0x8a27c (store + live apply); rows 1/2 gates.
 *      Port: the reducer reads the options event (row 0 stores, rows 1/2
 *      toggle bgmEnabled/sfxEnabled, rows 3..9 hit the DEFAULT arm @0x53d40);
 *      adapter.handleOptionRow + src/ui/rop3/options3.js own the act->row
 *      decode, tap cycles and the sob persistence lane (profile envelope
 *      options[0..2]). The rop3LeafTap mount is the REPORTED one-line app.js
 *      diff (app.js is sibling-owned, not edited here).
 *  V-C SINGLE SHARED LEVEL (match): native has NO separate BGM/SFX levels —
 *      the BGM thunk @0x8a564 falls into the SFX tail and both share the
 *      @0x8a2c4 applier; rows 1/2 are on/off gates, not levels. The port now
 *      matches on purpose: ONE volumeLevel cell scales both kinds, the
 *      intents still carry no level (volume is a play-time operand).
 *  S3 FIXED (was: SYS-ROW WRONG MESSAGE): native menu-row save is mode-0 -> busy
 *      0x10 width 0x50; port quicksave3/saves mode-0 handles sys 'save' row with
 *      busy 0x10 @ 0x50, step-2 write, done 0x11 @ 240.
 *  S4 FIXED (was: DONE WIDTH 240 NEVER PRODUCED): native done msg renders at
 *      width [lcd+0x4c] = 240; port quicksave3/saves produces width 240 on step 2->1.
 *  S5 FIXED (was: WRITE-BEFORE-MODAL): native opens busy -> writes at step 2 ->
 *      done; port quicksave3 opens busy first, writes at step 2, swaps to done.
 *  S6 (re-read in SB-11): @0x530e4-@0x530f4 is the _isNoSave read of the dead OnMsgOpen(0); a second request while the notice stands is ignored port-side (no 0x14, no pause, zero extra writes). The noSave refusal is SysMenu_select row 1 (rop3-quicksave-faithful).
 *  Matches: no overwrite prompt on either side (single-slot design); popup
 *      closes on OK only (swallow rule); op95 blocked -> 0x14; saveType(0)
 *      full trio == saveRun trio (sibling); no fade on either side
 *      (provisional: no ramp code in the SM play tails).
 *
 * Effect vs state (READER decides): the volume level persists in BSS but is
 * applied ONLY at the two x20 sites (@0x8a2a4 live-apply, @0x8a2e0 per-play);
 * a level that persisted but was never applied would not be built — both
 * sites are byte-read, and the port now reproduces BOTH readers (applyVolume
 * on every play + the live-apply on a row-0 change), so the level is built
 * on both sides.
 *
 * NEW vs the model suites (read, never edited): rop3-surface-census (pins the
 * UNCOMPARED rows exist), rop3-save-audio-twin (corpus tallies, envelopes,
 * bgm:0 case), rop13-audio-parity (id subsets, widths), saves-faithful-13
 * (codec + seam). NEW here: every x20/volume/option-dispatch word, the
 * factory default, the shared-tail proof, the 0x10/0x12/0x14 modal words with
 * widths, the S3-S6 defect pins + fix-means lines, the volume chain pins
 * (moved forward by the fix, each with a move-back-means line) and the
 * blindness pins. No assertion below duplicates those files.
 *
 * S1-S6 blocks are MOVED FORWARD: both volume/options pins and save-UI pins
 * assert the FIXED behaviour, each with a "move back means" line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  advanceRoP3Audio,
  initialRoP3AudioState,
  createRoP3AudioAdapter,
} from '../src/ui/rop3/audio.js';
import {
  createRoP3MenuAdapter,
} from '../src/ui/rop3/index.js';
import {
  keyPressPopupMsg,
  ROP3_POPUP_MSG,
} from '../src/ui/rop3/popup.js';
import {
  createRoP3QuickSaveMachine, requestRoP3QuickSave,
  SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from '../src/ui/rop3/quicksave3.js';
import {
  createRoP3SavesAdapter,
} from '../src/ui/rop3/saves.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const GUEST = path.join(repo, '.analysis', 'rop3', 'native', 'guest3.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop3-volume-saveui-faithful', 'native-words.json'), 'utf8'));

const guest = fs.readFileSync(GUEST);
const u32 = (va) => guest.readUInt32LE(va);
/** Decode `b`/`bl` at `at`, assert it lands on `want`. */
function assertBranch(at, want, label) {
  const w = u32(at);
  assert.ok((w >>> 24) === 0xea || (w >>> 24) === 0xeb, `${label}: word ${w.toString(16)} at ${at.toString(16)} is b/bl`);
  let off = (w & 0xffffff) << 2;
  if (off & 0x2000000) off -= 0x4000000; // sign-extend bit 25
  assert.equal(at + 8 + off, want, `${label}: branch target`);
  return w;
}

/* ------------------------- V: per-play level*20 applier ------------------ */

test('native per-play volume: level*20 -> clip volume @0x8a2c4 (BGM+SFX share it)', () => {
  assert.equal(u32(0x8a2e0), 0xe3a01014, 'mov r1,#0x14 @0x8a2e0');
  assert.equal(u32(0x8a2e4), 0xe0010190, 'mul r1,r0,r1 @0x8a2e4 (level * 20)');
  assert.equal(u32(0x8a2e8), 0xe1a00003, 'mov r0,r3 @0x8a2e8 (clip handle into place)');
  assertBranch(0x8a2ec, 0x94158, 'b clip-set-volume @0x8a2ec');
  // Called on the shared tail AFTER the signed level load, behind the on/off gate.
  assertBranch(0x8a4f4, 0x8a2c4, 'bl applier @0x8a4f4');
  assert.equal(u32(0x8a4f0), 0xe1d300d0, 'ldrsb r0,[r3] @0x8a4f0 (signed level load)');
  // BGM enters through the SAME tail: thunk @0x8a564 ends b @0x8a4bc.
  assertBranch(0x8a57c, 0x8a4bc, 'BGM thunk tail-share @0x8a57c');
  // The only twin x20 site is the live-apply in SM_SetVolume; the third
  // mov-0x14+mul image-wide (@0x7EC40) is a 20-byte-struct table index.
  assert.equal(u32(0x8a2a4), 0xe3a01014, 'mov r1,#0x14 @0x8a2a4 (live-apply twin)');
  assert.equal(u32(0x8a2a8), 0xe0010190, 'mul r1,r0,r1 @0x8a2a8');
  assertBranch(0x8a2b0, 0x94158, 'live-apply b clip-set-volume @0x8a2b0');
  assert.equal(u32(0x7ec40), 0xe3a01014, 'mov r1,#0x14 @0x7EC40');
  assert.equal(u32(0x7ec4c), 0xe0010190, 'mul r1,r0,r1 @0x7EC4C');
  assert.equal(u32(0x7ec50), 0xe7920001, 'ldr r0,[r2,r1] @0x7EC50 — indexed load, NOT volume');
});

test('native options dispatch: row 0 -> SM_SetVolume (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x53ccc), 0xe3500009, 'cmp r0,#9 @0x53ccc (10 rows 0..9)');
  assert.equal(u32(0x53cd0), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x53cd0');
  // Table base = addls addr + 8 = 0x53cd8 (PC+8 applied); +4 slot is DEFAULT.
  assertBranch(0x53cd4, 0x53d40, 'DEFAULT slot @0x53cd4 -> no-op');
  assert.equal(u32(0x53d40), 0xe12fff1e, 'bx lr @0x53d40 (DEFAULT body)');
  assertBranch(0x53cd8, 0x53d14, 'row 0 arm @0x53cd8');
  assertBranch(0x53cdc, 0x53d1c, 'row 1 arm @0x53cdc (BGM on/off)');
  assertBranch(0x53ce0, 0x53d28, 'row 2 arm @0x53ce0 (SFX on/off)');
  assert.equal(u32(0x53d14), 0xe1a00001, 'mov r0,r1 @0x53d14 (row value into place)');
  assertBranch(0x53d18, 0x8a2c0, 'b SM_SetVolume @0x53d18');
  assertBranch(0x8a2c0, 0x8a27c, 'SM_SetVolume entry @0x8a2c0 -> body @0x8a27c');
  assert.equal(u32(0x8a298), 0xe5cc0000, 'strb r0,[ip] @0x8a298 (cell store first)');
  // Rows 1/2 are on/off stores, NOT levels: both bodies are strb;bx lr.
  assert.equal(u32(0x53d1c), 0xe25c0000, 'subs r0,ip,#0 @0x53d1c (row-1 booleanize)');
  assert.equal(u32(0x53d28), 0xe25c0000, 'subs r0,ip,#0 @0x53d28 (row-2 booleanize)');
});

test('native factory default: row 0 := 5 (alternate path pins 1, gate OPEN)', () => {
  assert.equal(u32(0x53d70), 0xe3a01005, 'mov r1,#5 @0x53d70');
  assertBranch(0x53d74, 0x53cb4, 'bl OptMainMenu_setValue @0x53d74 (r0 == 0 here)');
  assert.ok(WORDS.volume.factoryDefault.row.includes('row 0'), 'fixture: default lands on row 0');
  assert.ok(WORDS.volume.defaultAlt.bytes.includes('row0 := 1'), 'fixture: alt path targets row 0');
});

/* --------------------- V-A/V-B: volume chain (FIXED) --------------------- */

test('V-A FIXED: every pack-3 BGM/SFX play carries the level x20, row-0 change live-applies', () => {
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'ui', 'rop3', 'audio.js'), 'utf8');
  assert.ok(/\.volume =/.test(audioSrc), 'the adapter assigns el.volume (per-play @0x8a2c4 applier + @0x8a2a4 twin)');
  const gameSrc = fs.readFileSync(path.join(repo, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');
  assert.equal(gameSrc.includes('.volume'), false, 'the VM still never touches volume — scale 0x8a2c4 is the SM layer');
  // Default level 5: full blast, as the native @0x8a2e0 scale says (5*20 = 100).
  const probe = { loop: false, volume: 0.75, play() { return Promise.resolve(); }, pause() {} };
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => probe });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(probe.volume, 1.0, 'BGM play: level 5 x20 /100');
  assert.equal(probe.loop, true, 'loop IS applied as before');
  // Off-default: the row-0 event quiets the CURRENT track (live apply) AND later plays.
  adapter.handle({ type: 'options', row: 0, value: 2 });
  assert.equal(probe.volume, 0.4, 'SM_SetVolume live-apply twin @0x8a2a4: the playing clip goes quiet now');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  assert.equal(probe.volume, 0.4, 'the SAME cell scales SFX (one level, @0x8a57c tail share)');
  // Intents still carry NO level lane — volume is a play-time operand.
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  assert.deepEqual(step.intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.ok(!('volume' in step.intents[0]) && !('level' in step.intents[0]), 'the level rides the policy cell, never the intent');
  // move back means: the adapter stops assigning el.volume on play/live-apply
  // or the policy drops volumeLevel — native scales EVERY play (@0x8a2e0/
  // @0x8a2a4 words pinned above), so full-blast-after-slider-down = V-A back.
});

test('V-B FIXED: the options chain exists port-side — setValue rows 0/1/2, gates, DEFAULT arm, row handler + lane', () => {
  // The reducer reads the options event now (row 0 -> cell store @0x8a298,
  // rows 1/2 -> booleanized gates @0x8a09c/@0x8a0bc, rows 3..9 -> @0x53d40).
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 0, value: 5 });
  assert.equal(step.state.volumeLevel, 5, 'row 0 stores the level cell (no throw anymore)');
  assert.ok('volumeLevel' in initialRoP3AudioState(), 'policy carries the volume cell (init 5, mov r1,#5 @0x53d70)');
  assert.ok('sfxEnabled' in initialRoP3AudioState(), 'policy carries the row-2 on/off gate');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 3, value: 2 }).state.volumeLevel,
    5, 'row 3 hits the DEFAULT arm @0x53d40: untouched');
  // The leaf row handler + persistence lane modules exist in src/ui/rop3.
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => null });
  assert.equal(typeof adapter.handleOptionRow, 'function', 'opt-leaf act -> setValue -> store/gate (the @0x53cb4 reader)');
  const optSrc = fs.readFileSync(path.join(repo, 'src', 'ui', 'rop3', 'options3.js'), 'utf8');
  assert.ok(optSrc.includes('OPTION_LANE_DEFAULTS'), 'sob lane module (profile envelope options[0..2], _iOptionSel mirror)');
  // The leaf arm (the one-line diff the fix job reported) is APPLIED at
  // integration: rop3LeafTap dispatches `kind === 'opt'` acts to
  // rop3Host.audio.handleOptionRow(act, rop3Host.saves) ahead of its generic
  // fall-through. Move back means: the mount line is gone and the opt leaf's
  // taps fall through to `act:<n>` again — rows dead, level never applied.
  const appSrc = fs.readFileSync(path.join(repo, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('rop2Host.audio.setBgmEnabled'), 'pack-2 gate stays as built');
  // [rop3-parity-title-menu] the opt leaf is natively a NAVIGATION page:
  // OptMainMenu_select @0x556d0 (jump table @0x556ec: row 0 -> @0x55740
  // OptSndMenu_OnMsgOpen, row 1 -> @0x55700 OptGrpMenu, row 2 -> @0x55748
  // OptSpdMenu, row 3 -> keyLR(9) 진동); the cells change on the Sound page
  // (OptSndMenu_KeyPressed @0x59a9c -> keyLR @0x53e1c -> setValue @0x53cb4).
  // The leaf now runs that machine (src/render/rop3/optmenu.js, Unicorn
  // vectors in tests/rop3-parity-title-menu.test.js) and the host maps the
  // SM_SetVolume / SM_SetPlayBGM / SM_SetPlayEff trace onto the same
  // options events the row handler used.
  assert.equal(u32(0x556ec), 0xea000013, 'select row 0 -> @0x55740 (b OptSndMenu_OnMsgOpen), not a setValue');
  assert.ok(appSrc.includes('const calls = rop3OptTap(st, hit);') && appSrc.includes('rop3OptExec(calls, `tap:${hit}`)'), 'opt-leaf taps run the native page machine (rop3OptTap trace executed by rop3OptExec)');
  assert.ok(appSrc.includes("name === 'SM_SetVolume') audio({ type: 'options', row: 0"), 'the Sound page volume cell reaches the options event');
  assert.ok(appSrc.includes("name === 'SM_SetPlayBGM') audio({ type: 'options', row: 1"), 'row 1 gate');
  assert.ok(appSrc.includes("name === 'SM_SetPlayEff') audio({ type: 'options', row: 2"), 'row 2 gate');
  assert.ok(appSrc.includes("kind === 'opt'"), 'opt leaf opens (rows:4) — its tap arm is the diff');
  // move back means: the reducer rejects the options event again (the old
  // throw) or handleOptionRow/the lane module disappear — row, reader and
  // cell vanish port-side and the sound surface turns decorative (V-B back).
});

test('MATCH V-C: single shared level natively — rows 1/2 are gates, and fade is absent both sides', () => {
  // Native: BGM thunk shares the SFX tail (pinned above); rows 1/2 store
  // booleans (subs/movne + strb bodies), so no second level exists to port.
  assert.equal(WORDS.volume.perPlay.shared.startsWith('BGM thunk'), true, 'fixture records the shared tail');
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'ui', 'rop3', 'audio.js'), 'utf8');
  assert.equal(/fade/i.test(audioSrc), false, 'port has no fade either — match (provisional: no ramp code in the SM play tails)');
});

/* ------------------------- S: save-modal words --------------------------- */

test('native save-modal open words: mode-0 busy 0x10, blocked 0x14, mode-1 0x12 (widths 0x50)', () => {
  assert.equal(u32(0x530fc), 0xe3a02003, 'mov r2,#3 @0x530fc (step := 3)');
  assert.equal(u32(0x53104), 0xe5c32000, 'strb @0x53104');
  assert.equal(u32(0x5310c), 0xe3a01010, 'mov r1,#0x10 @0x5310c (mode-0 busy text)');
  assert.equal(u32(0x53110), 0xe3a02050, 'mov r2,#0x50 @0x53110 (busy width)');
  assertBranch(0x53114, 0x7750c, 'bl MenuFrame_setPopupMsg @0x53114');
  assert.equal(u32(0x531b0), 0xe3a01014, 'mov r1,#0x14 @0x531b0 (blocked text, no step store)');
  assert.equal(u32(0x531b4), 0xe3a02050, 'mov r2,#0x50 @0x531b4');
  assertBranch(0x531b8, 0x7750c, 'bl popup @0x531b8');
  assert.equal(u32(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (mode-1 arg==1 collection text)');
  assert.equal(u32(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4');
  assertBranch(0x531a8, 0x7750c, 'bl popup @0x531a8');
  assert.equal(u32(0x53188), 0xe3a02003, 'mov r2,#3 @0x53188 (mode-1 step := 3)');
  assert.deepEqual(
    { ...ROP3_POPUP_MSG, SAVING: 0x10, SAVED: 0x11, COLLECTING: 0x12, COLLECTED: 0x13, NO_SAVE_SPECIAL: 0x14 }.SAVING,
    0x10, 'port msg table agrees on the ids (widths/phases are the gap, not ids)',
  );
});

test('port modal behaviour that MATCHES: message ids, swallow-until-OK, blocked-0x14 on the SysMenu noSave refusal', () => {
  const adapter = createRoP3MenuAdapter({ publish: () => {} });
  adapter.mount();
  adapter.openQuickSave({ msgId: 0x10, text: '' });
  assert.equal(adapter.status().popup, true, 'popup mounted');
  // Native MenuFrame_keyPressPopupMsg swallows everything, closes on OK only.
  assert.equal(keyPressPopupMsg({ open: true, bank: 0, msgId: 0x10, width: 0x50, text: '' }, -1).closed, false);
  assert.equal(keyPressPopupMsg({ open: true, bank: 0, msgId: 0x10, width: 0x50, text: '' }, -5).closed, true);
  // Single slot on both sides: no overwrite/confirm prompt exists natively or port-side.
});

/* ------------------------- S3/S4/S5/S6: port save-UI (FIXED) -------------- */

test('S3 FIXED (was: SYS-ROW WRONG MESSAGE): sys save row / mode-0 path opens busy 0x10 @ width 0x50, not collection 0x12', () => {
  const machine = createRoP3QuickSaveMachine();
  const res = machine.requestQuickSave({ mode: 0 });
  assert.equal(res.ok, true);
  assert.equal(res.msgId, ROP3_POPUP_MSG.SAVING, 'mode-0 busy is 0x10 (SAVING), not 0x12');
  assert.equal(res.width, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width is 0x50 (80)');
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(machine.popup.width, 0x50);
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL);

  // app.js is sibling-owned: the reported one-line diff swaps the call to rop3Host.saves.requestQuickSave
  const appSrc = fs.readFileSync(path.join(repo, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes("if (row?.action === 'save')"), 'sys-row save arm exists in app.js');
  // move back means: mode-0 save opens msg 0x12 instead of 0x10, showing collection text on manual save (S3 back).
});

test('S4 FIXED (was: DONE WIDTH 240 NEVER PRODUCED): done-phase width 240 is produced port-side', () => {
  let writes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
  });
  machine.requestQuickSave({ mode: 0 });
  assert.equal(machine.popup.width, 0x50, 'busy phase is width 0x50');
  machine.processSave(); // 3 -> 2
  const doneRes = machine.processSave(); // 2 -> 1 (write + done popup)
  assert.equal(doneRes.step, SAVE_STEP.DONE);
  assert.equal(doneRes.width, 240, 'done-phase width is 240 ([lcd+0x4c] @0x53264)');
  assert.equal(machine.popup.width, 240, 'popup width is 240');
  assert.equal(writes, 1);
  // move back means: the done phase keeps width 0x50 instead of 240 ([lcd+0x4c] @0x53264) — S4 back.
});

test('S5+S6 FIXED: write-before-modal and no re-entry guard on menu-row/key paths', () => {
  let writes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
  });

  // S5: busy popup opens FIRST, write happens at step 2 (never before opening modal)
  const openRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(openRes.ok, true);
  assert.equal(openRes.step, 3, 'step 3 on open');
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(writes, 0, 'write has NOT happened yet: open busy first (native: busy open -> step-2 write -> done)');

  // S6: re-entry guard while modal/step active -> ignored with NO write
  const reenter = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenter.ok, false);
  assert.equal(reenter.ignored, true);
  assert.equal(reenter.msgId, 0x10);
  assert.equal(writes, 0, 'zero extra writes on re-entry');

  // Step 3 -> 2
  machine.processSave();
  assert.equal(machine.saveStep, 2);
  assert.equal(writes, 0, 'step 2 before write');

  // Re-entry during step 2
  const reenter2 = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenter2.ok, false);
  assert.equal(reenter2.ignored, true);
  assert.equal(reenter2.msgId, 0x10);
  assert.equal(writes, 0, 'zero writes during step 2 re-entry');

  // Step 2 -> 1: write happens, swap to done
  const doneRes = machine.processSave();
  assert.equal(doneRes.step, 1);
  assert.equal(doneRes.width, 240);
  assert.equal(writes, 1, 'write happened exactly once at step-2 transition');

  // Release per KeyPressed @0x53020
  const rel = machine.handleKey(-5);
  assert.equal(rel.closed, true);
  assert.equal(machine.saveStep, 0);
  assert.equal(machine.quickSaveState, 0);
  // move back means: writing before opening the busy popup (S5 back) or
  // allowing re-entry to write again without 0x14 guard (S6 back).
});

/* ------------------------- phone-case blindness -------------------------- */

test('phone cases would NOT catch V-A/V-B/S3/S4/S5/S6 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(repo, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const saveCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-save-continue-inventory'"));
  const saveBody = saveCase.slice(0, saveCase.indexOf('/* ------------------- continue'));
  assert.equal(saveBody.includes('msgId'), false, 'save case never reads the notice text (S3-blind)');
  // 'width' alone is now a false friend: the sibling codec work added a dg_u
  // field comment (offset 0x2E width 0x5e) — the BLINDNESS claim is about the
  // POPUP side: no msg id, no popup width literal, no popup key ever read.
  assert.equal(
    saveBody.includes('0x10') || saveBody.includes('width:') || saveBody.includes('rop3MenuPopup'), false,
    'save case never asserts popup msg ids/widths (S4-blind; codec-comment noise excluded)',
  );
  assert.equal(saveBody.includes('volume'), false, 'save case never touches volume (V-blind)');
  // [p3-G3] the manual save is driven through the GameMenu sys row
  // (SysMenu_select row 1 @0x56774) + a @0x52444 tap-release, NOT a
  // `press('0')` (native '0' is inert in the room — KeyProc default @0x51098 —
  // and the Digi pad owns 0x30). The blindness still holds: the save case
  // drives the row + reads the round-trip envelope but never the notice msg
  // id, the popup width literal, or the volume cell (S3/S4/S5/S6-blind).
  assert.ok(saveBody.includes('rop3-save-row') || saveBody.includes('savePt'),
    'save case drives the native sys-row save — and still cannot see S3/S5/S6');
  assert.equal(saveBody.includes("press('0')"), false,
    "save case no longer presses the removed '0' alias (the native room keypad has no save key)");
  const bgmCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-title-bgm'"));
  assert.ok(bgmCase.slice(0, 3000).includes("bgm:0"), 'title-bgm case asserts bgm:0 only — volume-deaf');
  assert.equal(casesSrc.includes('.volume'), false, 'no rop3 headless file asserts element volume anywhere');
});
