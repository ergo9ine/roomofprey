/** Pack-2 AUDIO (@0x717dc) + TIMER DISPLAY (@0x45108) faithful pins — the first
 *  pack-2 audio guest-word set (census: ZERO reads before this file).
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour.
 *  DEFECT pins are GREEN by design (document the wrong behaviour so it cannot
 *  be re-discovered); fixes are DIFFs in
 *  `.analysis/rop2/audio-timerdisplay-faithful.md` — src/ is closed.
 *  No browser, no images: bytes, addresses, ids and counts only.
 *
 *  Native binary: `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 *  (VA == file offset). Pin words live in
 *  `tests/fixtures/rop2-audio-timerdisplay-faithful/words.json`.
 *  Provenance: `.analysis/rop2/spec-port/audio.md` + `timer.md`.
 *  PC+8 is applied to every dispatch below (the addls+4 slot is the DEFAULT,
 *  never case 0) — stated per assertion block.
 *
 *  What this suite does NOT own: timer start/stop/expiry LOGIC (sibling-owned,
 *  `tests/rop2-timer-faithful.test.js` — read for coupling only); the
 *  i/IMG_TIMER strip-geometry unit pins (`tests/rop2-render-room-timer.test.js`).
 *
 *  NEW vs those suites (read first): every audio guest word + dispatch slot +
 *  latch caller/callee split + port policy behaviour + volume-absence GREEN +
 *  room-paint-unwired GREEN + device-derived classifications + phone blindness.
 *  Neither suite reads one audio guest word (grep 717dc/7156c/3ee8c: no hits).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  advanceAudio, initialAudioState, BGM_OP, SFX_OP, BGM_RELEASE_OP,
  BGM_TRACK_COUNT, SFX_TRACK_COUNT, BGM_RECORD_NAMES, SFX_RECORD_NAMES,
  HOST_CUES, VOLUME_LEVEL_INIT,
} from '../src/game/rop2/audio.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc, sfxSrc } from '../src/resources/rop2/audio-manifest.js';
import { ROP2_TIMER_HUD, roP2TimerReadout, planTimerHud, timerHudOriginX, paintRoP2TimerHud } from '../src/render/rop2/room.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIX = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-audio-timerdisplay-faithful', 'words.json'), 'utf8'));
const BIN = fs.readFileSync(path.join(ROOT, FIX.binary));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const HOST_AUDIO_SRC = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'host', 'audio.js'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}
function countBytes(needle) {
  let n = 0;
  let at = BIN.indexOf(needle, 0);
  while (at !== -1) { n += 1; at = BIN.indexOf(needle, at + 1); }
  return n;
}
const step = (state, event) => advanceAudio(state, event);

/* ---------------- dispatch: PC+8 applied, DEFAULT is addls+4 ---------------- */

test('rop2 audio faithful: function dispatch PC+8, audio opcodes reach setParam1', () => {
  // PC+8 applied: base 0x3e9f0 == addls @0x3e9e8 + 8; op N = branch @0x3e9f0+4N.
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3e9e4', '0x3e9e8', '0x3e9ec', '0x3e9f0', '0x3ee8c', '0x3ee90', '0x3ee94'].includes(e.addr)), 'dispatch');
  assert.equal(branchTarget(parseInt('0x3e9ec', 16)), parseInt(FIX.audio.targets['0x3e9ec'], 16),
    'addls+4 slot is the DEFAULT (out-of-range), never case 0');
  for (const [slot, want] of [['0x5', '0x3ee8c'], ['0x1c', '0x3ee8c'], ['0x1d', '0x3ef08'], ['0x18', '0x3efc0'], ['0x42', '0x3ee8c'], ['0x43', '0x3ee8c']]) {
    const n = parseInt(slot, 16);
    assert.equal(branchTarget(0x3e9f0 + 4 * n), parseInt(want, 16), `op ${slot} slot -> ${want}`);
  }
  assert.equal(branchTarget(parseInt('0x3ee90', 16)), 0x3b0b0, 'trampoline tails into EventMgr_setParam1');
  assert.equal(BGM_OP, 0x42, 'port BGM opcode number');
  assert.equal(SFX_OP, 0x43, 'port SFX opcode number');
  assert.equal(BGM_RELEASE_OP, 0x18, 'port release opcode number');
});

/* ---------------- setParam1 selects + SFX never loops ---------------- */

test('rop2 audio faithful: op 0x42 BGM / op 0x43 SFX entries, SFX loop flag 0', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3b0e4', '0x3b0ec', '0x3b0f8', '0x3b104', '0x3b114', '0x3b120'].includes(e.addr)), 'setParam1');
  assert.equal(branchTarget(parseInt('0x3b104', 16)), 0x7156c, 'SFX tail -> SM_PlayEff');
  assert.equal(branchTarget(parseInt('0x3b120', 16)), 0x3aa50, 'BGM tail -> EventMgr_setPlayBg');
});

/* ---------------- setPlayBg rule + loop-always-1 ---------------- */

test('rop2 audio faithful: setPlayBg sentinels, dedupe, loop=1', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3aa58', '0x3aa70', '0x3aa74', '0x3aa78', '0x3aa80', '0x3aabc'].includes(e.addr)), 'setPlayBg');
});

/* ---------------- load bounds + format strings (no underscore) ---------------- */

test('rop2 audio faithful: 16 BGM / 28 SFX bounds and file templates', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x717d0', '0x717d8', '0x717dc', '0x717e0', '0x716d8', '0x716e8'].includes(e.addr)), 'bounds');
  const bgm = Buffer.from(FIX.audio.formatStrings.bgm.bytes, 'ascii');
  const sfx = Buffer.from(FIX.audio.formatStrings.sfx.bytes, 'ascii');
  const bgmAddr = parseInt(FIX.audio.formatStrings.bgm.addr, 16);
  const sfxAddr = parseInt(FIX.audio.formatStrings.sfx.addr, 16);
  assert.ok(BIN.subarray(bgmAddr, bgmAddr + bgm.length).equals(bgm), 'BGM template bytes at 0x86670');
  assert.ok(BIN.subarray(sfxAddr, sfxAddr + sfx.length).equals(sfx), 'SFX template bytes at 0x86648');
  assert.equal(countBytes(bgm), 1, 'BGM template occurs exactly once');
  assert.equal(countBytes(sfx), 1, 'SFX template occurs exactly once');
  assert.equal(BGM_TRACK_COUNT, 16, 'port BGM count matches cmp r5,#0xf @0x717dc');
  assert.equal(SFX_TRACK_COUNT, 28, 'port SFX count matches cmp r8,#0x1c @0x716e8');
  assert.equal(BGM_RECORD_NAMES.length, 16);
  assert.equal(SFX_RECORD_NAMES.length, 28);
  assert.ok(BGM_RECORD_NAMES.every((n) => n.startsWith('snd/S_BG_') && !n.includes('_S_BG_')),
    'pack-2 BGM names carry NO RoP1 underscore (do not port pack-1 table)');
  assert.ok(SFX_RECORD_NAMES.every((n) => n.startsWith('snd/S_EFF_') && !n.includes('_S_EFF_')),
    'pack-2 SFX names carry NO RoP1 underscore');
});

/* ---------------- play gates + menu SFX id ---------------- */

test('rop2 audio faithful: BGM option gate on play, menu SFX id 0', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x7158c', '0x71590', '0x71594', '0x71560'].includes(e.addr)), 'gates');
  assert.deepEqual({ ...HOST_CUES },
    { eventPopup: 0, increaseItem: 0, itemAcquired: 0, minigamePop: 0, optionsLR: 0 },
    'all five hard-coded host cues are SFX id 0 (never RoP1 menu-preview 4)');
});

/* ---------------- latch lives in the CALLER ---------------- */

test('rop2 audio faithful: title BGM 0 latched once by the caller, never the callee', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x38500', '0x38510', '0x387dc', '0x387e8', '0x387ec', '0x63bb8', '0x63fac'].includes(e.addr)), 'latch');
  // Pack-1 contrast pinned here (do not port): pack-1 title is track 8, pack-2 title is track 0.
  // Callee SM_PlayBg @0x71618 head runs straight through (ldr/ldr/mov/add...):
  // no compare, no store, no latch — identical shape to pack 3 (no callee latch there either).
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x71618', '0x7161c', '0x71620'].includes(e.addr)), 'callee-no-latch');
});

/* ---------------- port policy behaves like the native rule ---------------- */

test('rop2 audio faithful: port policy replays the native decisions', () => {
  let s = initialAudioState();
  // Title enter: BGM 0 loop=1 once; repeat enter coalesces (caller latch + dedupe agree).
  let r = step(s, { type: 'title', phase: 'enter' });
  assert.deepEqual([...r.intents], [{ play: 'bgm', id: 0, loop: 1 }], 'title plays BGM 0 loop=1');
  s = r.state;
  assert.deepEqual([...step(s, { type: 'title', phase: 'enter' }).intents], [], 'repeat title enter is silent');
  // Scene default 255 (-1) releases; re-request of the loaded id stays silent (CheckReload rule).
  s = step(s, { type: 'map', music: 255 }).state;
  assert.equal(s.sceneBgmIdx, -1, 'scene default latched');
  assert.equal(s.loadedBgmIdx, 0, 'release preserves loadedBgmIdx (_iBgIdx unwritten)');
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 0 });
  assert.deepEqual([...r.intents], [], 'same-id BGM after release stays silent (native no-op)');
  // Sentinel 100 resolves to the scene default; -1 releases.
  s = step(initialAudioState(), { type: 'map', music: 5 }).state;
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 100 });
  assert.deepEqual([...r.intents], [], '100 re-asserts the already-loaded scene default silently');
  s = step(initialAudioState(), { type: 'map', music: 5 }).state;
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 255 });
  assert.deepEqual([...r.intents], [{ stop: 'bgm' }], 'op 0x42 -1 releases');
  // SFX carries no loop field; op 0x18 takes zero operands.
  r = step(initialAudioState(), { type: 'opcode', opcode: 0x43, operand: 8 });
  assert.deepEqual([...r.intents], [{ play: 'sfx', id: 8 }], 'SFX 8 plays loop-less');
  assert.throws(() => step(initialAudioState(), { type: 'opcode', opcode: 0x18, operand: 0 }),
    /ZERO operands/, 'op 0x18 rejects operands');
  // Served files: title BGM 0 and most-scripted SFX 8 land on manifest hashes.
  assert.equal(bgmSrc(0), '/assets2/audio/b547cbbe.ogg', 'BGM 0 served hash');
  assert.equal(sfxSrc(8), '/assets2/audio/05f9562e.ogg', 'SFX 8 served hash');
});

/* ---------------- D1 FIXED: port carries _iVolumeLevel and applies it on every play ---------------- */

test('rop2 audio D1 FIXED: volume path built — policy byte + per-play .volume + options row-0 reader', () => {
  // MOVE-BACK-MEANS: restore this block to GREEN (assert NO .volume path and
  // no volumeLevel) only if the adapter stops assigning el.volume on play or
  // the policy drops the _iVolumeLevel byte — a silent row is a loud bug.
  // Native words (unchanged): SFX preload 100 (mov r1,#0x64 @0x716d8, pinned
  // above), SetBgmVolume @0x715a4 / SetEffectVolume @0x7152c on every play,
  // _iVolumeLevel init 0x28 (@0x710b0), row-0 slider*20 (@0x467cc).
  assert.equal(VOLUME_LEVEL_INIT, 0x28, 'native init byte');
  assert.equal(initialAudioState().volumeLevel, 0x28, 'policy carries _iVolumeLevel');
  // Options row-0 reader (sourced: OptMenu_setValue row 0 @0x46788/@0x467cc via
  // OptMenu_keyLR @0x46970; options.js cycleOption feeds it upstream):
  let s = initialAudioState();
  s = step(s, { type: 'options', row: 0, value: 2 }).state;
  assert.equal(s.volumeLevel, 40, 'slider 2 -> byte 40 (init round-trips)');
  s = step(s, { type: 'options', row: 0, value: 0 }).state;
  assert.equal(s.volumeLevel, 0, 'slider 0 mutes');
  s = step(s, { type: 'options', row: 0, value: 5 }).state;
  assert.equal(s.volumeLevel, 100, 'slider 5 -> byte 100');
  assert.throws(() => step(initialAudioState(), { type: 'options', row: 0, value: 6 }), /outside 0\.\.5/,
    'slider domain is 0..5 (_iOptionMaxSel[0] = 6 @0x8d324)');
  assert.throws(() => step(initialAudioState(), { type: 'options', row: 1, value: 1 }), /row 0/,
    'rows 1+ keep their own readers (bgmEnabled/inert/non-audio)');
  // The adapter IS the reader: .volume follows _iVolumeLevel on every play.
  assert.ok(/\.volume\s*=/.test(HOST_AUDIO_SRC), 'host adapter assigns .volume (SetBgmVolume/SetEffectVolume step)');
  const els = [];
  const ctx2 = {
    createPlayer: (src) => {
      const el = { src, loop: false, onended: null, onerror: null, volume: -1, play: () => undefined };
      els.push(el);
      return el;
    },
  };
  const a2 = createRoP2AudioAdapter(ctx2);
  a2.mount();
  a2.handle({ type: 'title', phase: 'enter' }); // BGM 0 at init byte 0x28
  assert.equal(els.length, 1, 'one BGM element');
  // Device scale (tests/rop2-parity-saves-lifecycle.test.js pins the words):
  // MC_mdaClipSetVolume gets level*0x14 (@0x7139c), AudioBridge.volume clamps
  // it to 0..100 and outputGain returns v/100 — 0x28 plays at full gain.
  assert.equal(els[0].volume, Math.min(0x28 * 20, 100) / 100, 'BGM .volume = min(_iVolumeLevel*20,100)/100 on play');
  a2.handle({ type: 'cue', cue: 'eventPopup' }); // SFX 0
  assert.equal(els.length, 2, 'SFX element created');
  assert.equal(els[1].volume, Math.min(0x28 * 20, 100) / 100, 'SFX .volume = min(_iVolumeLevel*20,100)/100 on play');
  a2.handle({ type: 'options', row: 0, value: 1 }); // on/off-mode "on" (level 20)
  a2.handle({ type: 'cue', cue: 'eventPopup' });
  assert.equal(els[els.length - 1].volume, 1, 'the on/off "on" byte 20 is full gain on the device (400 clamps to 100)');
  a2.handle({ type: 'options', row: 0, value: 5 });
  a2.handle({ type: 'title', phase: 'exit' });
  a2.handle({ type: 'minigame', phase: 'pop' }); // SFX 0 after slider 5
  assert.equal(els[els.length - 1].volume, 1, 'SFX .volume follows the options row (full at slider 5)');
  a2.handle({ type: 'options', row: 0, value: 0 });
  a2.handle({ type: 'title', phase: 'enter' }); // BGM 0 after slider 0
  assert.equal(els[els.length - 1].volume, 0, 'BGM .volume mutes at slider 0');
});

/* ---------------- timer display: native words ---------------- */

test('rop2 timer display faithful: drawTimer readout words with addresses', () => {
  checkWords(FIX.timerDisplay.sites.filter((e) =>
    ['0x45140', '0x45190', '0x451cc', '0x45200', '0x45254', '0x4525c', '0x4530c', '0x453e8'].includes(e.addr)),
  'readout');
  const img = Buffer.from('i/IMG_TIMER', 'ascii');
  const at = parseInt('0x86090', 16);
  assert.ok(BIN.subarray(at, at + img.length).equals(img), 'HUD strip record at 0x86090');
  // 8 digit/colon cells, all through one draw routine:
  const draws = [0x4533c, 0x453dc, 0x45460, 0x454fc, 0x45594, 0x4560c, 0x456a8, 0x4573c];
  assert.equal(draws.length, FIX.timerDisplay.drawCalls.count, '8 GM_DrawEffectClip sites');
  for (const a of draws) {
    assert.equal(branchTarget(a), parseInt(FIX.timerDisplay.drawCalls.target, 16), `draw call @${a.toString(16)} -> 0x4bcc0`);
  }
  // No colour/blink thresholds exist: alpha is a constant 255 and remain<=0
  // clamps every field to 0 (logic sibling owns expiry).
  assert.equal(FIX.timerDisplay.thresholds.slice(0, 4), 'NONE');
});

/* ---------------- timer display: call sites + port readout ---------------- */

test('rop2 timer display faithful: room arg 0 / minigame arg 1 call sites, port readout', () => {
  checkWords(FIX.timerDisplay.sites.filter((e) =>
    ['0x4587c', '0x45880', '0x6879c', '0x687a8'].includes(e.addr)), 'callsites');
  assert.equal(branchTarget(0x45880), 0x45108, 'room HUD calls drawTimer');
  assert.equal(branchTarget(0x687a8), 0x45108, 'minigame HUD calls drawTimer');
  // Port readout mirrors the native field math (hours discarded, clamp at 0):
  assert.equal(roP2TimerReadout(600000).minutes, 10, '10 min reads 10');
  assert.deepEqual({ ...roP2TimerReadout(0) }.minutes, 0, 'zero clamps');
  assert.equal(roP2TimerReadout(-5).seconds, 0, 'negative clamps');
  assert.equal(roP2TimerReadout(3660000).minutes, 1, 'whole hours discarded (MM:SS:CC)');
  assert.equal(ROP2_TIMER_HUD.colonCell, 10, 'separator cell (mov r1,#0xa @0x453e8)');
  assert.equal(ROP2_TIMER_HUD.alpha, 255, 'alpha (mov lr,#0xff @0x4530c)');
  assert.deepEqual([...ROP2_TIMER_HUD.cellXOffsets], [0, 8, 16, 20, 28, 36, 40, 48], 'cell x offsets');
  const ops = planTimerHud({ readout: roP2TimerReadout(600000), showY: 100 });
  assert.equal(ops.length, 8, '8 cells planned');
  assert.ok(ops.every((o) => o.srcX % 9 === 0 && o.record === 'i/IMG_TIMER'), 'cells resolve to 9px strip frames');
  assert.ok(ops.every((o) => o.y === 100 - ROP2_TIMER_HUD.originYdy), 'y = showY - 0x13 (not baked)');
});

/* ---------------- D2 FIXED: room render path calls planTimerHud with live originX ---------------- */

test('rop2 timer display D2 FIXED: chapter digits reach the room canvas at lcdW-derived x', () => {
  // MOVE-BACK-MEANS: restore this block to GREEN (assert NO caller + baked 90)
  // only if the room render path stops calling planTimerHud or x stops
  // tracking the live lcd width — a missing countdown is a loud bug.
  // Native words (unchanged): room drawTimer(0) @0x4587c/@0x45880, minigame
  // arg-1 @0x6879c/@0x687a8 (sibling-owned placeholder — timer LOGIC, expiry,
  // alarms untouched here), origin _lcdG+0x48 minus 0x1e (@0x45174-0x45184).
  // Production caller: src/app.js startRoP2 paintRoP2RoomTimerHud, driven per
  // pump frame from the room render path (mirrors per-GameFrame_Render).
  assert.ok(APP_SRC.includes('paintRoP2RoomTimerHud'), 'room HUD caller lives in the pack-2 render path');
  assert.ok(APP_SRC.includes('lcdW: canvas.width'), 'caller reads the LIVE canvas width (never a baked constant)');
  assert.ok(APP_SRC.includes('timer2.loaded'), 'caller keeps the G+0x44 loaded guard (@0x45140)');
  assert.ok(APP_SRC.includes('limitMs > 0'), 'caller keeps the limit!=0 guard (@0x4514c)');
  for (const f of ['src/render/renderer.js', 'src/ui/rop2/host/index.js', 'src/ui/rop2/host/title.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!src.includes('planTimerHud'), `${f} still never calls planTimerHud (caller is unique)`);
  }
  // Classifications: ROP2_TIMER_HUD.originX stays 90 ONLY as the reference
  // value the formula yields at the 240-wide device — paint never reads it.
  assert.equal(ROP2_TIMER_HUD.originX, 90, 'reference value at 240 (timerHudOriginX(240))');
  assert.equal(timerHudOriginX(240), 90, 'live formula yields 90 at the reference width');
  assert.equal(timerHudOriginX(320), 130, 'live formula tracks width (320/2-30, never 90 baked)');
  assert.equal(timerHudOriginX(480), 210, 'live formula tracks width (480/2-30)');
  // Proof: a room frame with N ms remaining paints 8 digit cells at
  // originX+offsets for two lcd widths; a blank canvas scores 0.
  const scorePaint = (lcdW) => {
    const calls = [];
    const fakeCtx = { drawImage: (...args) => { calls.push(args); } };
    const ops = planTimerHud({ readout: roP2TimerReadout(595750), showY: 50, lcdW });
    assert.equal(ops.length, 8, '8 cells planned');
    const audit = paintRoP2TimerHud(fakeCtx, ops, { width: 99, height: 13 });
    assert.equal(audit.painted, 8, '8 cells painted');
    return { ops, calls };
  };
  const at240 = scorePaint(240);
  assert.deepEqual(at240.ops.map((o) => o.x), [90, 98, 106, 110, 118, 126, 130, 138], 'x at reference width');
  assert.deepEqual(at240.calls.map((c) => c[5]), [90, 98, 106, 110, 118, 126, 130, 138], 'digits painted at reference x');
  const at320 = scorePaint(320);
  assert.deepEqual(at320.ops.map((o) => o.x), [130, 138, 146, 150, 158, 166, 170, 178], 'x tracks live width');
  assert.deepEqual(at320.calls.map((c) => c[5]), [130, 138, 146, 150, 158, 166, 170, 178], 'digits painted at live x');
  assert.ok(at320.calls.every((c) => c[1] % 9 === 0 && c[6] === 50 - 19), 'strip cells + y = showY-0x13');
  const blank = [];
  const blankCtx = { drawImage: (...args) => { blank.push(args); } };
  assert.deepEqual(paintRoP2TimerHud(blankCtx, [], { width: 99, height: 13 }), { painted: 0 }, 'off timer paints nothing');
  assert.equal(blank.length, 0, 'blank canvas scores 0');
  assert.ok(APP_SRC.length > 0, 'app read (scope marker)');
});

/* ---------------- phone-case blindness ---------------- */

test('rop2 audio/timer phone cases: title-BGM-only audio, zero timer-display coverage', () => {
  assert.ok(CASES_SRC.includes("id: 'rop2-title-audio-bgm'"), 'phone case pins title BGM 0 intent');
  // Blindness (READ ONLY): that case asserts bgm:0 + loop:1 on title and a
  // scene-0 re-decide — it would NOT catch a wrong track file, a wrong SFX id,
  // a dead volume row, a broken 100/-1 sentinel, or a release/same-id defect.
  // Timer-display blindness CLOSED (same day): the pack-2 headless job added
  // `rop2-timer-hud-visible`, which drives the scene-17 gas timer and asserts
  // the room HUD painted through paintRoP2RoomTimerHud — the production
  // caller the audio/HUD fix landed. Move-back-means: if these two lines fail,
  // the case or the caller was dropped, not that coverage was never needed.
  assert.ok(CASES_SRC.includes("id: 'rop2-timer-hud-visible'"), 'timer-HUD phone case exists');
  assert.ok(CASES_SRC.includes('rop2TimerHud') || CASES_SRC.includes('planTimerHud') || CASES_SRC.includes('paintRoP2RoomTimerHud'),
    'the timer-HUD case observes the planner/caller');
  // The pack-2 headless job later added `rop2-options-audio-roundtrip` (the
  // D-D2 options silence + D-E row-0 SFX ping round trip) — subtract the two
  // KNOWN audio cases; a THIRD audio-named case id without its own blindness
  // audit here is still caught.
  const known = CASES_SRC
    .replace("id: 'rop2-title-audio-bgm'", '')
    .replace("id: 'rop2-options-audio-roundtrip'", '');
  assert.ok(!/id: '[^']*audio[^']*'/.test(known),
    'no audio phone case beyond title-BGM + options-roundtrip (SFX-table/volume-rows/sentinels otherwise uncaught)');
});
