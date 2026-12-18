// Consolidated unit suite (2 source files): tests/unit/rop5/rop5-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { audioHandle, createRoP5Audio, ROP5_AUDIO_BUSES, ROP5_BUS_BGM, ROP5_BUS_FX, ROP5_BUS_VOICE, ROP5_DUCK_NUMERATOR, ROP5_LOOP_INFINITE, ROP5_LOOP_SINGLE, ROP5_MIX_BASE, ROP5_OPCODE_SOUND, ROP5_OPT_VOL_DEFAULTS, ROP5_TITLE_BGM_ID, ROP5_VOL_MAX, ROP5_VOL_MIN, rop5DuckVol, rop5MixVol, rop5SoundEventFromOpcode, rop5UiSoundFromEntry } from '../../../src/packs/rop5/core/audio.js';
import { rop5LockPickFormGeometry } from '../../../src/packs/rop5/host/boot.js';
import { createRoP5LockPick, failRoP5LockPick, ROP5_LOCKPICK_CYLINDER_SLOTS, ROP5_LOCKPICK_FORM, ROP5_LOCKPICK_OP, ROP5_LOCKPICK_PICK_HOME_DX, ROP5_LOCKPICK_SET, ROP5_LOCKPICK_SPEED_NUM, ROP5_LOCKPICK_STATE, roP5LockPickBoxesOverlap, roP5LockPickChangeState, roP5LockPickCylinders, roP5LockPickPlan, roP5LockPickProcDone, stepRoP5LockPick } from '../../../src/packs/rop5/core/minigames/lockpick.js';
import { answerRoP5Net, answerRoP5ScriptSaveNet, createRoP5HostProfile, createRoP5ServerData, findRoP5Net, loadRoP5HostProfile, ROP5_HOST_CHAPTER_COUNT, ROP5_HOST_PROFILE_DEFAULTS, ROP5_HOST_PROFILE_FORMAT, ROP5_HOST_PROFILE_KEY, ROP5_HOST_TOTAL_CAP, ROP5_NETCBS, ROP5_PRESENT_TABLE, ROP5_SCRIPT_SAVE_NET, rop5ProfileMaxPieces } from '../../../src/packs/rop5/core/net.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP5EandDPass, createRoP5EmptyPayload, createRoP5PlayPosition, decodeRoP5Payload, encodeRoP5Payload, installRoP5PlayPosition, installRoP5Save, isLegacyRoP5EandD, parseRoP5SfAEnvelope, patchRoP5SfA, readRoP5Dg, readRoP5Save, readRoP5SfA, ROP5_GS_SAVE_BLOCK_OFF, ROP5_GS_SAVE_DISABLE_OFF, ROP5_HOST_WRITE_POINTS, ROP5_LOAD_TYPES, ROP5_NATIVE_RESUME_LIMITATION, ROP5_PLAY_POS_FORMAT, ROP5_SAVE_FIELDS, ROP5_SAVE_FORMAT, ROP5_SAVE_NS, ROP5_SAVE_SIZES, ROP5_SAVE_TOMBSTONE_FORMAT, ROP5_SAVE_TYPES, ROP5_SAVED_LANES, ROP5_SFA_SUBKINDS, ROP5_SFA_SUBSIZES, rop5Int64FromLE, rop5Int64LE, rop5PlayPositionEdOverlay, rop5PlayPositionFromNativeLanes, rop5ReadPointsForScriptOpcode, rop5SaveFilesForType, rop5SaveKey, rop5SfAOffset, rop5SfASlot, rop5StorageDelete, rop5StorageSet, rop5WriteEnabled, rop5WritePointsForScriptOpcode, serializeRoP5PlayPosition, serializeRoP5Save, writeRoP5Agree, writeRoP5Dg, writeRoP5Save, writeRoP5SfA } from '../../../src/packs/rop5/core/save.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { mgU16, mgU32, minigameHost, readMinigameBytes } from '../../helpers/rop5-minigame-host.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-audio-save-net.test.js ---
await __suiteDescribe("rop5-audio-save-net", async () => {
/** Pack-5 audio host / save codec / net-stub proofs (P5-G).
 *
 * Owns ONLY this file + tests/fixtures/rop5-save/. Reads (never writes):
 * round-1's opcode table (cross-check only) and the save census fixture.
 * No binary reads here: every address below was sampled during the audit
 * (see .analysis/rop5/audit/G-audio-save.md) and is pinned as a constant.
 *
 * MOVE-BACK (P5-H shell): the `play/stop/vol/vib/duck/optVol` actions this
 * suite asserts are the exact execution contract — the shell must honor
 * every action's fields (bus/ch/id/vol/loop) and report stream ends back
 * as `ended` events, or fades/ducking/repeat visibly diverge from native.
 * MOVE-BACK (P5-H audio): the option-mix formula (`ChCalcOptVolAndRealVol`
 * @0x10ea0d tail) and the ChPlay loop-1 semantics are UNPROVEN — when the
 * shell picks them, pin the choice in its own test, not here.
 * MOVE-BACK (P5-F forms): `uiSound` needs the id->(ch,vol) table read at
 * `PlayUISoundFx` @0x10f768; until it is reversed the shell must pass
 * ch/vol/loop explicitly (this suite asserts the refusal).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-save', 'census.json'), 'utf8'));

const hexAt = (u8, off, n) => Buffer.from(u8.subarray(off, off + n)).toString('hex');
const sha256 = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
const FRESH_K_SHA = '752e60b930005c7611859cf5fe75de93e2e90689dc127da6df90c83abd896968';

const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
  };
};

// --- audio: buses, channels, volumes -------------------------------------

test('audio buses: 0/1/2 with 1/3/2 channels (ChGetVol* + ChStopAll)', () => {
  assert.equal(ROP5_BUS_BGM, 0);
  assert.equal(ROP5_BUS_FX, 1);
  assert.equal(ROP5_BUS_VOICE, 2);
  assert.deepEqual(ROP5_AUDIO_BUSES.map((b) => [b.name, b.channels]),
    [['bgm', 1], ['fx', 3], ['voice', 2]]);
  // Total six channels: ChStopAll @0x10f50d stops BGM(0) FX(0,1,2) V(0,1).
  assert.equal(ROP5_AUDIO_BUSES.reduce((n, b) => n + b.channels, 0), 6);
});

test('audio volumes clamp [0,100] with 40/60/100/1 defaults', () => {
  assert.equal(ROP5_VOL_MIN, 0);
  assert.equal(ROP5_VOL_MAX, 100); // CorrectVolValue @0x10ed78
  assert.deepEqual(ROP5_OPT_VOL_DEFAULTS, { bg: 40, eff: 60, voice: 100, vib: 1 });
  const s0 = createRoP5Audio({ soundCount: 4177 });
  assert.deepEqual(s0.opt, { bg: 40, eff: 60, voice: 100, vib: 1 });
  const hi = audioHandle(s0, { k: 'optVol', which: 'bg', value: 120 });
  assert.equal(hi.state.opt.bg, 100);
  const lo = audioHandle(s0, { k: 'optVol', which: 'eff', value: -5 });
  assert.equal(lo.state.opt.eff, 0);
  assert.deepEqual(hi.actions, [{ t: 'optVol', which: 'bg', value: 100 }]);
});

test('audio play replaces the channel (stop-first @0x10f6a2) and validates', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  assert.equal(r.actions.length, 1);
  assert.deepEqual(r.actions[0], { t: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  r = audioHandle(r.state, { k: 'play', bus: 0, ch: 0, id: 2, vol: 50, loop: 1 });
  assert.deepEqual(r.actions.map((a) => a.t), ['stop', 'play']); // stop-first
  assert.equal(r.state.ch[0].index, 2);
  assert.throws(() => audioHandle(s, { k: 'play', bus: 3, ch: 0, id: 1 }), /unknown bus 3/);
  assert.throws(() => audioHandle(s, { k: 'play', bus: 1, ch: 3, id: 1 }), /unknown channel 3 on bus fx/);
  assert.throws(() => audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 4177 }), /unknown sound id 4177/);
  assert.throws(() => audioHandle(s, { k: 'play', bus: 0, ch: 0, id: -2 }), /unknown sound id -2/);
});

test('audio id -1 stops, FREES the index, clears repeat (stop tails)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 1, ch: 1, id: 9, vol: 60, loop: 1 });
  r = audioHandle(r.state, { k: 'vol', bus: 1, ch: 1, vol: 10, frames: 8 });
  assert.ok(r.state.ch[2].fade.left > 0);
  r = audioHandle(r.state, { k: 'play', bus: 1, ch: 1, id: -1 });
  assert.deepEqual(r.actions, [{ t: 'stop', bus: 1, ch: 1 }]);
  assert.deepEqual(r.state.ch[2].fade, { target: 0, left: 0, interval: 0, step: 0 });
  // EvtPlaySound(-1) runs InitEvtValue (@0x10eba5) AND ChStopFx ->
  // ChFreeFx: index -1 (@0x10eb11), isLoop + guard cleared (@0x10eb4b/
  // @0x10eb4f). The round-2 "index survives" claim covered InitEvtValue
  // ONLY — the stop tail frees (MOVE-BACK P5-H: a -1 play really frees).
  assert.equal(r.state.ch[2].index, -1);
  assert.equal(r.state.ch[2].repeat.isLoop, 0);
  assert.equal(r.state.ch[2].repeat.guard, 0);
  assert.equal(r.state.ch[2].playing, false);
});

test('audio voice gates on ownership and ducks BGM (IsPlayableVoice/SetBgmVolDown)', () => {
  const s = createRoP5Audio({ soundCount: 4177, voiceOwned: false });
  const denied = audioHandle(s, { k: 'play', bus: 2, ch: 0, id: 100 });
  assert.deepEqual(denied.actions, [{ t: 'denied', reason: 'voice-not-owned', id: 100 }]);
  assert.equal(denied.state.ch[4].playing, false);
  // Duck numeric (P5-P): ChSetVolBgm writes 70% of the reference into the
  // event slot (@0x10f58d smulbb / @0x10f591 idiv 100), the original lives
  // in the +0x7c latch -> state.duckRef. bgm vol 40 -> ducked 28 (=2800/100).
  const owned = createRoP5Audio({ soundCount: 4177 });
  owned.firstPlayDone = true;
  let r = audioHandle(owned, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  assert.equal(r.state.ch[0].vol, 40);
  r = audioHandle(r.state, { k: 'play', bus: 2, ch: 0, id: 100, loop: 1, line: true });
  assert.deepEqual(r.actions.map((a) => a.t), ['play', 'duck']);
  assert.deepEqual(r.actions[1], { t: 'duck', on: true, vol: 28 });
  assert.equal(r.state.ducked, true);
  assert.equal(r.state.duckRef, 40);
  assert.equal(r.state.ch[0].vol, 28); // ducked volume IN the lane (mid-duck save persists it)
  assert.equal(r.state.voicePlaying, true); // this+0xbe (@0x10f637)
  assert.equal(r.state.voiceLine, true); // [ev+0x24] arm
  // SetBgmOriginVol @0x10f3df is GATED: while the voice-playing flag
  // this+0xbe is set (the line voice above), an unduck is a no-op — the
  // genuine release rides the voice stop/free tail (ChFreeVoice clears
  // +0xbe @0x10eb9f, then tails into SetBgmOriginVol @0x10f473).
  const und = audioHandle(r.state, { k: 'unduck' });
  assert.deepEqual(und.actions, []);
  assert.equal(und.state.ducked, true);
  assert.equal(und.state.duckRef, 40);
  assert.equal(und.state.ch[0].vol, 28); // still ducked
  const ended = audioHandle(r.state, { k: 'ended', bus: 2, ch: 0 });
  assert.deepEqual(ended.actions, [{ t: 'duck', on: false, vol: 40 }]);
  assert.equal(ended.state.ch[0].vol, 40);
  assert.equal(ended.state.ducked, false);
  // stopAll mirrors ChStopAll @0x10f50d: stops+frees all six AND releases
  // the duck (the two ChStopVoice tails b.w into SetBgmOriginVol @0x10f4f1
  // — the round-2 "zero bl sites" reading missed TAIL branches).
  const all = audioHandle(r.state, { k: 'stopAll' });
  assert.deepEqual(all.actions.map((a) => a.t), ['stop', 'stop', 'duck']); // bgm0, voice0 (only playing slots)
  assert.equal(all.state.ducked, false);
  assert.equal(all.state.ch[0].index, -1); // stop tails free
  assert.equal(all.state.ch[0].vol, 40); // duck restored before/despite freeing
});

test('audio fade: immediate, stepped, interval, snap (EvtChangeVol/ProcSound)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  // frames<=1: immediate ChSetVol (@0x10f0c2).
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40 });
  r = audioHandle(r.state, { k: 'vol', bus: 0, ch: 0, vol: 10, frames: 1 });
  assert.deepEqual(r.actions, [{ t: 'vol', bus: 0, ch: 0, vol: 10 }]);
  // |d|>=frames: step=trunc(d/frames), every tick but the last (@0x10f0a6).
  r = audioHandle(r.state, { k: 'vol', bus: 0, ch: 0, vol: 20, frames: 5 });
  assert.deepEqual(r.state.ch[0].fade, { target: 20, left: 5, interval: 0, step: 2 });
  assert.deepEqual(r.actions, []);
  const vols = [];
  for (let i = 0; i < 5; i += 1) {
    r = audioHandle(r.state, { k: 'tick' });
    vols.push(...r.actions.filter((a) => a.t === 'vol').map((a) => a.vol));
  }
  assert.deepEqual(vols, [12, 14, 16, 18, 20]); // 4 steps + exact snap
  assert.equal(r.state.ch[0].fade.left, 0);
  // |d|<frames: step=sign, interval=frames/|d| (@0x10f086).
  r = audioHandle(r.state, { k: 'vol', bus: 0, ch: 0, vol: 22, frames: 6 });
  assert.deepEqual(r.state.ch[0].fade, { target: 22, left: 6, interval: 3, step: 1 });
  // no-op when already there (@0x10f056).
  r = audioHandle(r.state, { k: 'vol', bus: 0, ch: 0, vol: 20, frames: 9 });
  assert.deepEqual(r.actions, []);
});

test('audio FX repeat: guard cycle, replay after end, no play-guard counting (ProcSound @0x10f114)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, {
    k: 'play', bus: 1, ch: 0, id: 7, vol: 60, isLoop: 1, repeatFrames: 3,
  });
  assert.deepEqual(r.actions.map((a) => a.t), ['play']);
  // P5-P: ChPlayFx arms guard=1 (@0x10eef7), so the counter stays dead
  // while the effect is sounding — even though isLoop != 0.
  assert.equal(r.state.ch[1].repeat.guard, 1);
  let t = audioHandle(r.state, { k: 'tick' });
  assert.equal(t.state.ch[1].repeat.counter, 0); // guarded: no counting
  // Natural end: ChFreeWithObject clears the guard (@0x10f451) — counting
  // starts; the replay at counter==repeat goes through ChPlayFx with loop
  // 1 (@0x10f14d `mov r3,r6`, r6=bus) and re-arms the guard.
  t = audioHandle(t.state, { k: 'ended', bus: 1, ch: 0 });
  assert.equal(t.state.ch[1].repeat.guard, 0);
  const plays = [];
  for (let i = 0; i < 4; i += 1) {
    t = audioHandle(t.state, { k: 'tick' });
    plays.push(t.actions.filter((a) => a.t === 'play').length);
  }
  assert.deepEqual(plays, [0, 0, 0, 1]); // OLD counter==repeat replays (@0x10f13e cmp before store): tick 4
  assert.equal(t.state.ch[1].repeat.guard, 1); // replayed through ChPlayFx (re-armed)
  assert.equal(t.state.ch[1].repeat.counter, 0); // counter reset at the replay (@0x10f157)
  // 10000-overflow reset (@0x10f16a): walk the counter past the repeat.
  let u = audioHandle({ ...t.state }, { k: 'stop', bus: 1, ch: 0 }); // guard free again
  u = audioHandle(u.state, { k: 'play', bus: 1, ch: 0, id: 9, isLoop: 1, repeatFrames: 20000 });
  u = audioHandle(u.state, { k: 'ended', bus: 1, ch: 0 });
  for (let i = 0; i < 10002; i += 1) u = audioHandle(u.state, { k: 'tick' });
  assert.equal(u.state.ch[1].repeat.counter <= 2, true); // reset at >10000, never replayed
});

test('audio first-play defers BGM until the gesture (@0x10f363)', () => {
  const s = createRoP5Audio({ soundCount: 4177 });
  const held = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, loop: -1 });
  assert.deepEqual(held.actions, []);
  assert.deepEqual(held.state.deferredBgm, { id: 1, loop: -1 });
  const go = audioHandle(held.state, { k: 'firstPlay' });
  assert.deepEqual(go.actions, [{ t: 'play', bus: 0, ch: 0, id: 1, vol: 0, loop: -1 }]);
  assert.equal(go.state.deferredBgm, null);
});

test('audio vib matrix (PlayVib @0x10e79d) and title BGM id', () => {
  assert.equal(ROP5_TITLE_BGM_ID, 1); // ChPlayBgm(1,·,-1) @0x15e418/@0x178d48
  assert.equal(ROP5_LOOP_INFINITE, -1);
  assert.equal(ROP5_LOOP_SINGLE, 1);
  const on = createRoP5Audio({ soundCount: 4177 }); // vib default 1
  assert.deepEqual(audioHandle(on, { k: 'vib', mode: 0 }).actions, [{ t: 'vibStop' }]);
  assert.deepEqual(audioHandle(on, { k: 'vib', mode: 1, p0: 5, p1: 6 }).actions,
    [{ t: 'vibStart', p0: 5, p1: 6 }]);
  assert.deepEqual(audioHandle(on, { k: 'vib', mode: 2 }).actions, []); // ignored @0x10e7d2
  const off = audioHandle(on, { k: 'optVol', which: 'voice', value: 50 }).state;
  off.opt.vib = 0;
  assert.deepEqual(audioHandle(off, { k: 'vib', mode: 0 }).actions, [{ t: 'vibStop' }]);
  assert.deepEqual(audioHandle(off, { k: 'vib', mode: 1, p0: 1, p1: 1 }).actions, []);
  // [p5-S10] P5-C57: optVib reducer event (GameSwitch+0x2c1c0, @0x14d5f8 / @0x11b2a4).
  const v0 = audioHandle(on, { k: 'optVib', value: 0 });
  assert.equal(v0.state.opt.vib, 0);
  assert.deepEqual(v0.actions, []);
  assert.deepEqual(audioHandle(v0.state, { k: 'vib', mode: 1, p0: 500, p1: 0 }).actions, []);
  assert.throws(() => audioHandle(on, { k: 'optVib', value: 2 }), /optVib must be 0 or 1/);
  const v1 = audioHandle(v0.state, { k: 'optVib', value: 1 });
  assert.equal(v1.state.opt.vib, 1);
  assert.deepEqual(v1.actions, []);
  assert.deepEqual(
    audioHandle(v1.state, { k: 'vib', mode: 1, p0: 500, p1: 0 }).actions,
    [{ t: 'vibStart', p0: 500, p1: 0 }],
  );
});

test('audio ended replays infinite loops, frees the rest (SoundCB @0x10f4a1)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, loop: -1 });
  r = audioHandle(r.state, { k: 'ended', bus: 0, ch: 0 });
  assert.equal(r.actions[0].t, 'play'); // infinite: replay
  assert.equal(r.state.ch[0].playing, true);
  r = audioHandle(r.state, { k: 'play', bus: 2, ch: 0, id: 9, loop: 1 });
  r = audioHandle(r.state, { k: 'ended', bus: 2, ch: 0 });
  // SetBgmVolDown @0x10f543 skips ducking when bgm.vol <= 0 (no duck was armed).
  assert.deepEqual(r.actions, []);
  assert.equal(r.state.ch[4].playing, false);
  assert.equal(r.state.ch[4].index, -1); // ChFreeVoice @0x10eb97
});

// --- audio: opcode -> bus against round-1's table --------------------------

test('opcode map pins: case addrs match opcodes.js, handlers match calls', () => {
  const VIA = {
    PlayVib: 'cSoundEngineController.PlayVib',
    ChPlayVoice: 'cSoundEngineController.ChPlayVoice',
    EvtPlaySound: 'cSoundEngineController.EvtPlaySound',
    EvtChangeVol: 'cSoundEngineController.EvtChangeVol',
  };
  for (const [op, role] of Object.entries(ROP5_OPCODE_SOUND)) {
    const row = ROP5_OPCODES[op];
    assert.ok(row, `op${op} missing from round-1 table`);
    assert.equal(row.cs, role.cs, `op${op} case drifted`);
    const calls = row.calls.map((c) => c[1]);
    assert.ok(calls.includes(VIA[role.via]), `op${op} lost ${role.via}`);
  }
  assert.equal(Object.keys(ROP5_OPCODE_SOUND).length, 11);
});

test('opcode events carry the proven bus/ch/arg wiring', () => {
  // op95 (case @0x111468, slots re-read at P5-P): EvtPlaySound(0, 0,
  // sxth@8 id, sxtb@14 vol, sxtb@10 LOOP, sxth@12 frames, 0). Real corpus
  // block 1003 command at stream 1448: [1,-1,10,40] — BGM id 1, infinite
  // loop, 10-frame crossfade to vol 40 (frames flow into the pre-play
  // EvtChangeVol @0x10f6cd; loop flows into ChPlayBgm r3).
  assert.deepEqual(rop5SoundEventFromOpcode(95, [1, -1, 10, 40]),
    { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1, frames: 10 });
  // op96: BGM fade vol=@10 frames=@8.
  assert.deepEqual(rop5SoundEventFromOpcode(96, [6, 50]),
    { k: 'vol', bus: 0, ch: 0, vol: 50, frames: 6 });
  // op97 (case @0x111514): @11 loop byte maps through EvtPlaySound FX
  // @0x10f6e8-@0x10f6ee: isLoop = (loopArg == -1) ? 1 : 0; continuous infinite
  // loop iff isLoop == 1 && rep <= 0 (otherwise single-pass, preserving rep).
  const once = rop5SoundEventFromOpcode(97, [40, 2, -1, 120, 9, 60]);
  assert.deepEqual(once, { k: 'play', bus: 1, ch: 2, id: 40, vol: 60, loop: 1, frames: 9, isLoop: 1, repeatFrames: 120 });
  const inf = rop5SoundEventFromOpcode(97, [38, 1, 0, 0, 1, 100]); // block 1001 @44 real args
  assert.equal(inf.loop, 1);
  assert.equal(inf.isLoop, 0);
  assert.equal(inf.repeatFrames, 0);
  const infNeg = rop5SoundEventFromOpcode(97, [40, 2, -1, 0, 9, 60]);
  assert.equal(infNeg.loop, -1);
  assert.equal(infNeg.isLoop, 1);
  assert.equal(infNeg.repeatFrames, 0);
  const rep = rop5SoundEventFromOpcode(97, [40, 2, 1, 120, 9, 60]);
  assert.equal(rep.loop, 1);
  assert.equal(rep.isLoop, 0);
  assert.equal(rep.repeatFrames, 120);
  // op98: FX fade ch=@8 vol=@12 frames=@10.
  assert.deepEqual(rop5SoundEventFromOpcode(98, [1, 8, 40]),
    { k: 'vol', bus: 1, ch: 1, vol: 40, frames: 8 });
  // op99/101: voice ch0/ch1 (r2=0 @0x1115b2 / r2=1 @0x111632).
  assert.deepEqual(rop5SoundEventFromOpcode(99, [50, 80]),
    { k: 'play', bus: 2, ch: 0, id: 50, vol: 80, loop: 1, frames: 0 });
  assert.equal(rop5SoundEventFromOpcode(101, [50, 80]).ch, 1);
  // op100: voice fade.
  assert.deepEqual(rop5SoundEventFromOpcode(100, [4, 90]),
    { k: 'vol', bus: 2, ch: 0, vol: 90, frames: 4 });
  // op65: voice id=arg1 + the `line` arm (ProcPrint tap-stops it,
  // @0x13e9c5); -1 or suppressed skips (@0x110d2c/@0x110d33).
  assert.deepEqual(rop5SoundEventFromOpcode(65, [1, 200, 0]),
    { k: 'play', bus: 2, ch: 0, id: 200, loop: 1, line: true });
  assert.equal(rop5SoundEventFromOpcode(65, [1, -1, 0]), null);
  assert.equal(rop5SoundEventFromOpcode(65, [1, 200, 0], { voiceSuppressed: true }), null);
  // op37/38 vibrate; op93 = the PlayVib(1,500,0) tail @0x1113c0-c4 (fires
  // only when s16(u16@8)==1, @0x11137c case); others rejected.
  assert.deepEqual(rop5SoundEventFromOpcode(37, [3, 4]), { k: 'vib', mode: 1, p0: 3, p1: 4 });
  assert.deepEqual(rop5SoundEventFromOpcode(38, []), { k: 'vib', mode: 0, p0: 0, p1: 0 });
  assert.deepEqual(rop5SoundEventFromOpcode(93, [1, 2]), { k: 'vib', mode: 1, p0: 500, p1: 0 });
  assert.equal(rop5SoundEventFromOpcode(93, [0, 2]), null); // @0x1113c4 bne: no PlayVib
  assert.throws(() => rop5SoundEventFromOpcode(64, [0]), /no sound role/);
});

// --- saves: census, tiling, round trip, namespace --------------------------

test('save census: sizes, slots, lanes, fields match the fixture', () => {
  assert.deepEqual(ROP5_SAVE_SIZES, CENSUS.files);
  assert.deepEqual(ROP5_SAVED_LANES, CENSUS.lanes);
  assert.equal(ROP5_SAVED_LANES.length, CENSUS.laneCount);
  assert.equal(ROP5_SAVE_FIELDS.length, CENSUS.fieldCount);
  assert.equal(ROP5_SAVE_FIELDS.filter((f) => f.c === 'ed').length, CENSUS.edFields);
  for (const row of CENSUS.sfaSlots) {
    assert.equal(rop5SfAOffset(row.sub), row.off, `SfA/${row.sub} offset`);
    assert.equal(1 + ROP5_SFA_SUBSIZES[row.sub], row.size, `SfA/${row.sub} size`);
    assert.equal(ROP5_SFA_SUBKINDS[row.sub], row.kind, `SfA/${row.sub} kind`);
  }
  assert.equal(rop5SfAOffset(15), ROP5_SAVE_SIZES.sfa); // GetSfFileSize(0)
  for (const f of ROP5_SAVE_FIELDS) {
    assert.ok(f.src && f.src.length > 0, `${f.lane}.${f.name} cites no source`);
  }
});

test('save maps tile their containers exactly (no gaps, no overlaps)', () => {
  const sizes = { ...CENSUS.containers };
  for (const [c, size] of Object.entries(sizes)) {
    const spans = ROP5_SAVE_FIELDS.filter((f) => f.c === c && f.off >= 0)
      .sort((a, b) => a.off - b.off);
    let cursor = 0;
    for (const f of spans) {
      assert.equal(f.off, cursor, `${c}.${f.name} starts at ${f.off}, want ${cursor}`);
      cursor += f.size;
    }
    assert.equal(cursor, size, `${c} ends at ${cursor}, want ${size}`);
  }
  // SfA file: flag + payload per sub-slot tiles 1702454.
  let file = 0;
  for (let sub = 0; sub <= 14; sub += 1) {
    assert.equal(rop5SfAOffset(sub), file, `SfA/${sub}`);
    file += 1 + ROP5_SFA_SUBSIZES[sub];
  }
  assert.equal(file, ROP5_SAVE_SIZES.sfa);
});

test('save payload codec: opt/dcompare/agree fields round-trip', () => {
  const opt = encodeRoP5Payload('sfa0', { vib: 1, bg: 40, eff: 60, voice: 100 });
  assert.deepEqual([...opt], [1, 40, 60, 100]);
  assert.deepEqual(decodeRoP5Payload('sfa0', opt), { vib: 1, bg: 40, eff: 60, voice: 100 });
  const dc = encodeRoP5Payload('sfa2', { chapter: 7, cmp: new Array(26).fill(3), clearFx: 1 });
  assert.equal(dc.length, 29);
  assert.deepEqual(decodeRoP5Payload('sfa2', dc).chapter, 7);
  const agree = encodeRoP5Payload('agree', { agree: 2 });
  assert.deepEqual([...agree], [2, 0, 0, 0]);
  assert.throws(() => encodeRoP5Payload('sfa0', { vib: 1 }), /sfa0.bg is missing/);
  assert.throws(() => decodeRoP5Payload('sfa0', new Uint8Array(3)), /wants 4 bytes/);
  assert.throws(() => encodeRoP5Payload('nope', {}), /unknown container/);
});

test('save round trip: serialize -> install -> deep-equal (sparse + full)', () => {
  const ed = createRoP5EmptyPayload('ed');
  ed.mainChar = 5;
  ed.scvars = Array.from({ length: 32 }, (_, i) => i * 100);
  ed.bgm = [{ idx: 1, vol: 40, loop: -1 }];
  ed.fx = [{ idx: 2, vol: 60, loop: 1 }, { idx: -1, vol: 0, loop: 1 }, { idx: -1, vol: 0, loop: 1 }];
  ed.item = Array.from({ length: 15 }, (_, i) => [i, i + 1]);
  ed.m12 = new Array(35000).fill(9);
  const kg = createRoP5EmptyPayload('sfa3');
  kg.k6 = new Array(504).fill(7);
  const state = {
    sfa: {
      0: { vib: 1, bg: 40, eff: 60, voice: 100 },
      2: { chapter: 3, cmp: new Array(26).fill(1), clearFx: 0 },
      3: kg,
      5: ed,
    },
    b: { 0: { stamp: [1, 2, 3, 4, 5, 6, 7, 8], ed } },
    dg: { 3: { stamp: new Array(8).fill(0), ed: createRoP5EmptyPayload('ed') } },
    agree: 2,
  };
  const back = installRoP5Save(serializeRoP5Save(state, 1234));
  assert.deepEqual(back, state);
  // Empty state: all flags 0, agree null.
  const bare = installRoP5Save(serializeRoP5Save({}));
  assert.deepEqual(bare, { sfa: {}, b: {}, dg: {}, agree: null });
  // Raw-bytes map installs too (native file bytes in, state out).
  const sfaBytes = new Uint8Array(ROP5_SAVE_SIZES.sfa);
  sfaBytes[0] = 1;
  sfaBytes.set([1, 40, 60, 100], 1);
  const raw = installRoP5Save({ sfa: sfaBytes });
  assert.deepEqual(raw.sfa[0], { vib: 1, bg: 40, eff: 60, voice: 100 });
  // Refusals name the offender.
  assert.throws(() => installRoP5Save({ format: 'bogus' }), /envelope format/);
  const bad = new Uint8Array(ROP5_SAVE_SIZES.sfa);
  bad[0] = 2;
  assert.throws(() => installRoP5Save({ sfa: bad }), /sfa\[0\]\.flag is 2/);
  assert.throws(() => serializeRoP5Save({ sfa: { 16: {} } }), /outside 0..14/);
});

test('save storage: roomofprey5.* keys, sparse chapters, foreign refusal', () => {
  assert.equal(ROP5_SAVE_NS, 'roomofprey5.');
  assert.equal(ROP5_SAVE_FORMAT, 'roomofprey5.save/1');
  assert.equal(rop5SaveKey('sfa'), 'roomofprey5.sfa');
  assert.equal(rop5SaveKey('b', 12), 'roomofprey5.b.12');
  assert.equal(rop5SaveKey('dg', 3), 'roomofprey5.dg.3');
  assert.equal(rop5SaveKey('agree'), 'roomofprey5.agree');
  assert.throws(() => rop5SaveKey('b', 1000), /outside 0\.\.999/);
  assert.throws(() => rop5SaveKey('zz'), /unknown save kind/);
  const storage = memStorage();
  const ed = createRoP5EmptyPayload('ed');
  const state = {
    sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
    b: {}, dg: { 1: { stamp: new Array(8).fill(0), ed } }, agree: 2,
  };
  const keys = writeRoP5Save(storage, state, 777);
  assert.deepEqual(keys, ['roomofprey5.sfa', 'roomofprey5.dg.1', 'roomofprey5.agree']);
  assert.ok(keys.every((k) => k.startsWith('roomofprey5.')));
  const { state: back, missing } = readRoP5Save(storage, [1]);
  assert.deepEqual(back, state);
  assert.deepEqual(missing, ['roomofprey5.b.1']); // never written
  storage.setItem('roomofprey5.sfa', '{"format":"roomofprey4.save/run"}');
  assert.throws(() => readRoP5Save(storage, []), /foreign/);
  storage.setItem('roomofprey5.sfa', 'not json{{{');
  assert.throws(() => readRoP5Save(storage, []), /not JSON/);
});

// --- net: the 50 answers + fail-closed unknown -----------------------------

test('net table: 50 symtab callbacks + 1 op-derived (0x4c) in 10 classes', () => {
  assert.equal(ROP5_NETCBS.length, 51);
  const counts = {};
  for (const row of ROP5_NETCBS) counts[row.cls] = (counts[row.cls] ?? 0) + 1;
  assert.deepEqual(counts, {
    router: 4, boot: 4, chapter: 2, purchase: 8, consumable: 3,
    shop: 7, social: 9, profile: 4, ad: 5, misc: 5,
  });
  // Spot request ids sampled at each head (`cmp r1,#imm`).
  const req = Object.fromEntries(ROP5_NETCBS.map((r) => [r.name, r.req]));
  assert.equal(req['cGameMainMenuIntro::NetCB_InitIntro'], 0x31);
  assert.equal(req['cGameMainMenuForm::NetCB_InitMainMenu'], 0x58);
  assert.equal(req['cGameMainMenuRouteMap::NetCB_ChapterOpen'], 0x37);
  assert.equal(req['cGameMainMenuRouteMap::NetCB_ChapterContinue'], 0x44);
  assert.equal(req['cGameUtil_NetProcHdr_UseFilm::NetCB_UseFilm'], 0x23);
  assert.equal(req['cGameScript::GameScript_NetCB'], 0x42);
  assert.equal(req['cGameTitleState::Title_NetCB'], 0x6e);
  // [p5-S07] op258 installs cGameScript::GameScript_NetCB @0x10fc79 (reply arm @0x10fd2e)
  // and sends the CONSTANT req 0x4c (@0x113a6a) = Present&itemIndex=%d.
  assert.equal(req['cGameScript::GameScript_NetCB#Present'], 0x4c);
  // Shared request ids are per-form by design (documented collisions).
  const byReq = {};
  for (const r of ROP5_NETCBS) {
    if (r.req === null) continue;
    (byReq[r.req] ??= []).push(r.name);
  }
  assert.equal(byReq[7].length, 4); // RechargeFilm x3 + MissionInit
  assert.equal(byReq[0x13].length, 3); // UseObserve/UseIntuition/InitShopMain
  assert.equal(byReq[0x58].length, 3); // InitMainMenu/CheckPayedGoal/SlotInfoInit
});

test('net policy: every callback answered, gates satisfied, classes shaped', () => {
  for (const row of ROP5_NETCBS) {
    const a = answerRoP5Net(row.name);
    assert.equal(a.req, row.req, row.name);
    if (row.gate === 'eq0only' || row.gate === 'eq0else') assert.equal(a.result, 0, row.name);
    else assert.equal(a.result, 1, row.name);
    if (row.gate.startsWith('sub3')) assert.equal(a.sub, 3, row.name);
  }
  // Class payload shapes (port policy §10).
  assert.deepEqual(answerRoP5Net('cGameMainMenuRouteMap::NetCB_ChapterOpen').data, { open: true });
  assert.deepEqual(answerRoP5Net('cGameMainMenuIntro::NetCB_BuyVoice').data,
    { owned: true, unlimited: true });
  assert.deepEqual(answerRoP5Net('cGameUtil_NetProcHdr_UseFilm::NetCB_UseFilm').data,
    { granted: true, unlimited: true });
  assert.deepEqual(answerRoP5Net('cGameMainMenuIntro::NetCB_InitIntro').data,
    { ok: true, local: true });
  assert.deepEqual(answerRoP5Net('cNewADHandler::NetCB_ReflashCPI').data, { vacant: true });
  assert.deepEqual(answerRoP5Net('cGameShopMenu_PointShop::NetCB_BuyGood').data, { noop: true });
  const social = answerRoP5Net('cGamePostBoxPopup::NetCB_ReceiveGift').data;
  assert.deepEqual([social.ok, social.friends, social.gifts], [true, [], []]);
});

test('net refusal: unknown callbacks throw with their own name', () => {
  assert.throws(() => answerRoP5Net('cGameShop::NetCB_NoSuchThing'),
    /unknown NetCB 'cGameShop::NetCB_NoSuchThing'/);
  assert.throws(() => answerRoP5Net('NetCB_InitIntro'), /unknown NetCB 'NetCB_InitIntro'/);
  assert.equal(findRoP5Net('cGameMainMenuIntro::NetCB_InitIntro').req, 0x31);
  assert.equal(findRoP5Net('bogus'), null);
});

// --- P5-P: in-play audio (running scene rules) -----------------------------

test('in-play audio: mix + duck arithmetic pinned to the bytes (@0x10ea3b/@0x10f58d)', () => {
  assert.equal(ROP5_MIX_BASE, 100);
  assert.equal(ROP5_DUCK_NUMERATOR, 70);
  assert.equal(createRoP5Audio({ soundCount: 1 }).duckLock, false); // this+0xae clear at init
  assert.equal(rop5MixVol(30000, 127), -27436); // sxth quotient wrap @0x10ea46
  assert.equal(rop5MixVol(55, 30), 16); // trunc(1650/100)
  assert.equal(rop5MixVol(40, 40), 16); // BGM default: opt 40 -> real 16
  assert.equal(rop5MixVol(100, 100), 100);
  assert.equal(rop5MixVol(-1, 100), -1); // native divides s16 verbatim
  assert.equal(rop5DuckVol(40), 28);
  assert.equal(rop5DuckVol(7), 4); // trunc(490/100)
  assert.throws(() => rop5MixVol(1.5, 1), /needs integers/);
});

test('in-play audio: play with frames>1 fades from the OLD volume (EvtPlaySound @0x10f6cd)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  assert.deepEqual(r.actions[0], { t: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  // Block 1003 @1448 real args [1,-1,10,40] -> then a NEW bgm id 2 vol 80
  // over 10 frames: starts AT 40, walks to 80 (|d|>=frames -> step 4,
  // interval 0 = every tick but the last + exact snap).
  r = audioHandle(r.state, { k: 'play', bus: 0, ch: 0, id: 2, vol: 80, loop: -1, frames: 10 });
  assert.deepEqual(r.actions.map((a) => a.t), ['stop', 'play']);
  assert.deepEqual(r.actions[1], { t: 'play', bus: 0, ch: 0, id: 2, vol: 40, loop: -1 }); // old vol!
  assert.deepEqual(r.state.ch[0].fade, { target: 80, left: 10, interval: 0, step: 4 });
  const vols = [];
  for (let i = 0; i < 10; i += 1) {
    r = audioHandle(r.state, { k: 'tick' });
    vols.push(...r.actions.filter((a) => a.t === 'vol').map((a) => a.vol));
  }
  assert.deepEqual(vols, [44, 48, 52, 56, 60, 64, 68, 72, 76, 80]); // crossfade to target
});
test('in-play audio: advance/skip cut the armed voice; ends and stopAll unduck', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  r = audioHandle(r.state, rop5SoundEventFromOpcode(65, [1, 200, 0])); // real-ish op65 voice
  assert.deepEqual(r.actions.map((a) => a.t), ['play', 'duck']);
  // ProcPrint ack path (block 1002 @420 op65 then the next tap):
  r = audioHandle(r.state, { k: 'advance' });
  assert.deepEqual(r.actions.map((a) => a.t), ['stop', 'duck']);
  assert.equal(r.state.ch[4].index, -1);
  assert.equal(r.state.ch[4].playing, false);
  assert.equal(r.state.ducked, false);
  assert.equal(r.state.voicePlaying, false); // op99 wait would release (@0x10ec7f ^1)
  assert.equal(r.state.ch[0].vol, 40); // ducked vol restored
  // A second advance with no armed line is silent (StopVoice guard [ev+0x24]):
  const quiet = audioHandle(r.state, { k: 'advance' });
  assert.deepEqual(quiet.actions, []);
  // skipStart cuts voice; when bgm.vol <= 0 no duck was armed:
  let t = audioHandle(s, { k: 'play', bus: 2, ch: 0, id: 9, loop: 1, line: true });
  t = audioHandle(t.state, { k: 'skipStart' });
  assert.deepEqual(t.actions.map((a) => a.t), ['stop']);
  // Natural voice end frees when bgm.vol <= 0 (no duck armed):
  let u = audioHandle(s, { k: 'play', bus: 2, ch: 0, id: 9, loop: 1 });
  u = audioHandle(u.state, { k: 'ended', bus: 2, ch: 0 });
  assert.deepEqual(u.actions.map((a) => a.t), []);
  assert.equal(u.state.ch[4].index, -1);
  assert.equal(u.state.ducked, false);
});

test('in-play audio: options overlay holds/resumes BGM, worldMap stops it (cited)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  // StartUp in-game: remember index (@0x14d859), ChStopBgm (@0x14d863):
  r = audioHandle(r.state, { k: 'optionsOpen' });
  assert.deepEqual(r.actions, [{ t: 'stop', bus: 0, ch: 0 }]);
  assert.equal(r.state.heldBgm, 1);
  assert.equal(r.state.ch[0].index, -1);
  // OnSpriteEnd resume: ChPlayBgm(id, 0, -1) @0x14dc97-@0x14dc9b:
  r = audioHandle(r.state, { k: 'optionsClose' });
  assert.deepEqual(r.actions, [{ t: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 }]);
  assert.equal(r.state.heldBgm, null);
  // Nothing held -> no-op:
  assert.deepEqual(audioHandle(r.state, { k: 'optionsClose' }).actions, []);
  // World map transition hard-stops the BGM (@0x17a7b3, no fade):
  const stop = audioHandle(r.state, { k: 'worldMapExit' });
  assert.deepEqual(stop.actions, [{ t: 'stop', bus: 0, ch: 0 }]);
  // Chapter boot: RealRunNewGame ChStopAll (@0x151829):
  let c = audioHandle(stop.state, { k: 'play', bus: 2, ch: 0, id: 5, loop: 1 });
  c = audioHandle(c.state, { k: 'chapterStart' });
  assert.deepEqual(c.actions.map((a) => a.t), ['stop', 'duck']); // voice stopped + duck released
  assert.equal(c.state.ch[4].index, -1);
});

test('in-play audio: voice1 play cuts voice0 (EvtPlaySound stop-first is CH0 @0x10f6bb)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 2, ch: 0, id: 9, vol: 100, loop: 1 });
  // stop-first (ch0 only) frees voice0, then ch1 plays (bgm.vol === 0 skips ducking).
  r = audioHandle(r.state, rop5SoundEventFromOpcode(101, [4033, 100]));
  assert.deepEqual(r.actions.map((a) => a.t), ['stop', 'play']);
  assert.equal(r.state.ch[4].index, -1);
  assert.equal(r.state.ch[5].index, 4033); // block 1013 @10716 real id
  assert.equal(r.state.ducked, false); // bgm.vol === 0 skips SetBgmVolDown @0x10f543
  // ch0 voice-playing flag: a ch1 play does NOT set it (cbnz r5 @0x10f62b)
  assert.equal(r.state.voicePlaying, false);
  // ... and a ch1 free ALWAYS clears it (@0x10eb9f):
  const e = audioHandle(r.state, { k: 'ended', bus: 2, ch: 1 });
  assert.equal(e.state.ch[5].index, -1);
  assert.equal(e.state.ducked, false); // SetBgmVolDown ran on the ch1 play -> tail release
});

test('in-play audio: ProcSound never ticks voice ch1 fades (@0x10f275 ch0-only)', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  // Arm a fade on voice ch1 through the raw vol event (only ch0 is ever
  // processed): tick must not move ch1.
  let r = audioHandle(s, { k: 'vol', bus: 2, ch: 1, vol: 50, frames: 4 });
  assert.deepEqual(r.state.ch[5].fade, { target: 50, left: 4, interval: 0, step: -12 });
  r = audioHandle(r.state, { k: 'tick' });
  assert.equal(r.state.ch[5].fade.left, 4); // frozen: ch1 never processed
  assert.deepEqual(r.actions, []);
});

test('in-play audio: uiSound entry shape proven, values still refused', () => {
  // PlayUISoundFx table @0x10f76b-@0x10f7a1: [idx s16, ch s8, loop u16,
  // vol s16]; loop 0 -> 1, 0xFFFF -> -1.
  const ev = rop5UiSoundFromEntry([18, 0, 0, 100]);
  assert.deepEqual(ev, { k: 'uiSound', id: 18, ch: 0, vol: 100, loop: 1 });
  assert.equal(rop5UiSoundFromEntry([18, 2, 0xffff, 60]).loop, -1);
  assert.throws(() => rop5UiSoundFromEntry([18, 2]), /entry needs/);
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  const r = audioHandle(s, ev);
  assert.deepEqual(r.actions, [{ t: 'play', bus: 1, ch: 0, id: 18, vol: 100, loop: 1 }]);
  assert.equal(r.state.ch[1].repeat.guard, 1); // ChPlayFx arms the guard
  assert.throws(() => audioHandle(s, { k: 'uiSound', id: 18 }), /explicit ch\/vol\/loop/);
});

// --- P5-P: save write points + play position --------------------------------

test('save write points: SaveDataType(0..6) file maps and the two gates', () => {
  assert.equal(ROP5_GS_SAVE_DISABLE_OFF, 0x27);
  assert.equal(ROP5_GS_SAVE_BLOCK_OFF, 0x2f);
  // Checkpoint = K + Dg(chapter) + DCompare + User (in that native order).
  assert.deepEqual(rop5SaveFilesForType(0, { chapter: 3 }).map((w) => w.key),
    ['roomofprey5.sfa', 'roomofprey5.dg.3', 'roomofprey5.sfa', 'roomofprey5.sfa']);
  assert.deepEqual(rop5SaveFilesForType(0, { chapter: 3 }).map((w) => w.sub ?? 'dg'),
    [3, 'dg', 2, 4]);
  assert.equal(ROP5_SAVE_TYPES[0].writes[2].arg, undefined);
  assert.equal(ROP5_SAVE_TYPES[5].writes[0].arg, undefined);
  assert.throws(() => rop5SaveFilesForType(0, {}), /needs ctx.chapter/);
  // Type 3 = EGame slot 5+chapter, chapter<=9 (@0x18b37b bhi return).
  assert.equal(rop5SaveFilesForType(3, { arg: 7 })[0].sub, 12);
  assert.throws(() => rop5SaveFilesForType(3, { arg: 10 }), /0\.\.9/);
  assert.throws(() => rop5SaveFilesForType(9), /unknown save type 9/);
  assert.equal(ROP5_SAVE_TYPES[1].writes[0].sub, 0);
  assert.equal(ROP5_SAVE_TYPES[6].writes[0].file, 'ua');
  // Gates: [GS+0x27]!=0 kills EVERYTHING (GetFileName NULL); [GS+0x2f]!=0
  // kills the gated types only (0/2/3/4/5), options + agreements survive.
  assert.equal(rop5WriteEnabled({ saveDisabled: 1, saveBlocked: 0 }, 1), false);
  assert.equal(rop5WriteEnabled({ saveDisabled: 1, saveBlocked: 0 }, 2), false);
  assert.equal(rop5WriteEnabled({ saveDisabled: 0, saveBlocked: 1 }, 1), true);
  assert.equal(rop5WriteEnabled({ saveDisabled: 0, saveBlocked: 1 }, 0), false);
  assert.equal(rop5WriteEnabled({ saveDisabled: 0, saveBlocked: 0 }, 0), true);
  assert.throws(() => rop5WriteEnabled({}, 0), /flags need integers/);
  // Load side: 1 = Dg(chapter), 4 = EGame slot (5+arg), 8 = agreements.
  assert.equal(ROP5_LOAD_TYPES[1].reads[0], 'dg(chapter)');
  assert.deepEqual(ROP5_LOAD_TYPES[1].reads, ['dg(chapter)', 'sfa/3']);
  assert.ok(ROP5_LOAD_TYPES[2].cite.startsWith('@0x18b4d4'));
  assert.ok(ROP5_LOAD_TYPES[3].cite.startsWith('@0x18b4dc'));
  assert.equal(ROP5_LOAD_TYPES[4].reads[0], 'sfa/(5+arg)');
  assert.ok(ROP5_LOAD_TYPES[5].cite.startsWith('@0x18b4ee'));
  assert.ok(ROP5_LOAD_TYPES[6].cite.startsWith('@0x18b4f4'));
  assert.equal(ROP5_LOAD_TYPES[8].reads[0], 'ua');
  assert.match(ROP5_HOST_WRITE_POINTS.mainMenuConstruct.via, /OnSpriteEnd_MainForm @0x16009e \(selector 1/);
});

test('save write points: script opcodes and host sites (op83/119/121/122/123 + menu)', () => {
  assert.deepEqual(rop5WritePointsForScriptOpcode(83), [
    { saveType: 5, onlyIfChanged: 'SetMainMenuClearEffect(1) @0x11116e -> @0x119fa4' },
    { saveType: 2 },
  ]);
  assert.deepEqual(rop5WritePointsForScriptOpcode(208), [
    { saveType: 5, onlyIfChanged: 'SetMainMenuClearEffect(1) @0x112dda -> @0x119fa4' },
    { saveType: 2 },
  ]);
  assert.deepEqual(rop5WritePointsForScriptOpcode(119),
    [{ saveType: 0, loadingView: true, net: 'save119', state0x11: 1 }]); // @0x11190b
  assert.deepEqual(rop5WritePointsForScriptOpcode(121),
    [{ saveType: 2, net: 'save121', state0x11: 1 }]); // @0x1119f5 (r2=[GS+0x27]=0 past the guard)
  assert.deepEqual(rop5WritePointsForScriptOpcode(122, [4]), [{ saveType: 3, arg: 4 }]); // ch = s8@8
  assert.throws(() => rop5WritePointsForScriptOpcode(96), /not a save point/);
  assert.deepEqual(rop5ReadPointsForScriptOpcode(120), [{ loadType: 1, loadingView: true }]); // @0x1119d9
  assert.deepEqual(rop5ReadPointsForScriptOpcode(123, [2]), [{ loadType: 4, arg: 2 }]); // @0x111ae9
  assert.throws(() => rop5ReadPointsForScriptOpcode(83), /not a load point/);
  assert.equal(ROP5_HOST_WRITE_POINTS.menuSave.saveType, 0); // @0x12e2f9
  assert.equal(ROP5_HOST_WRITE_POINTS.backToMain.saveType, 4); // @0x15242d
  assert.equal(ROP5_HOST_WRITE_POINTS.optionsClose.saveType, 1); // @0x14dc22
  assert.equal(ROP5_HOST_WRITE_POINTS.slmRandomToken.saveType, 0);
});

test('[p5-S08] SaveSfAFile resident patch (Unicorn vectors)', () => {
  const freshK = {
    k0: 0,
    k1: Array(104).fill(255),
    k2: Array(26).fill(255),
    k3: [0, 0],
    k4: Array(8).fill(255),
    k5: 0,
    k6: Array(504).fill(255),
    k7: Array(12).fill(0),
    k8: Array(144).fill(0),
    k9: Array(8).fill(0),
    k10: Array(188).fill(0),
  };
  const out1 = patchRoP5SfA(null, { 3: freshK });
  assert.equal(out1.length, 1702454);
  assert.equal(out1[rop5SfAOffset(3)], 1);
  const kPayload = out1.subarray(rop5SfAOffset(3) + 1, rop5SfAOffset(3) + 1 + 998);
  assert.equal(sha256(kPayload), FRESH_K_SHA);

  for (let i = 0; i < 153506; i += 1) assert.equal(out1[i], 0);
  for (let i = 154505; i < out1.length; i += 1) assert.equal(out1[i], 0);

  const resident = new Uint8Array(1702454);
  resident[0] = 1;
  resident.set([1, 40, 60, 100], 1);
  resident[154505] = 1;
  resident.set([0x11, 0x22, 0x33, 0x44], 154506);

  const residentCopy = new Uint8Array(resident);
  const out2 = patchRoP5SfA(resident, { 3: freshK });

  let firstDiff = -1;
  let lastDiff = -1;
  for (let i = 0; i < out2.length; i += 1) {
    if (out2[i] !== resident[i]) {
      if (firstDiff === -1) firstDiff = i;
      lastDiff = i;
    }
  }
  assert.equal(firstDiff, 153506);
  assert.equal(lastDiff, 154152);
  assert.equal(hexAt(out2, 0, 5), '0101283c64');
  assert.equal(hexAt(out2, 154505, 5), '0111223344');
  assert.deepEqual(resident, residentCopy);

  const dcFresh = patchRoP5SfA(null, { 2: { chapter: -1, cmp: Array(26).fill(0), clearFx: 0 } });
  assert.equal(hexAt(dcFresh, 153476, 30), '01ffff' + '00'.repeat(27));
  const dcClear = patchRoP5SfA(null, { 2: { chapter: 3, cmp: Array(26).fill(0), clearFx: 1 } });
  assert.equal(hexAt(dcClear, 153476, 30), '010300' + '00'.repeat(26) + '01');

  const optOut = patchRoP5SfA(null, { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } });
  assert.equal(hexAt(optOut, 0, 5), '0101283c64');

  const keepResident = patchRoP5SfA(resident, { 4: { keep: true } });
  assert.equal(hexAt(keepResident, 154505, 5), '0111223344');
  const keepNull = patchRoP5SfA(null, { 4: { keep: true } });
  assert.equal(keepNull[154505], 1);
  for (let i = 154506; i < 154506 + 13238; i += 1) assert.equal(keepNull[i], 0);

  const shortBuf = patchRoP5SfA(new Uint8Array(1000), { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } });
  assert.equal(shortBuf.length, 1702454);
});

test('[p5-S08] storage primitives and tombstones (P5-C11)', () => {
  const refuseStorage = { getItem: () => null, setItem: () => false };
  const rRefused = rop5StorageSet(refuseStorage, 'test.key', 'val');
  assert.equal(rRefused.ok, false);
  assert.match(rRefused.reason, /refused/);

  const throwStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
  const rThrew = rop5StorageSet(throwStorage, 'test.key', 'val');
  assert.equal(rThrew.ok, false);
  assert.match(rThrew.reason, /threw \(QuotaExceededError\)/);

  const mem = memStorage();
  const rOk = rop5StorageSet(mem, 'test.key', 'val');
  assert.equal(rOk.ok, true);
  assert.equal(rOk.key, 'test.key');

  const memWithRemove = memStorage();
  memWithRemove.setItem('key1', 'abc');
  const delRemove = rop5StorageDelete(memWithRemove, 'key1');
  assert.equal(delRemove.ok, true);
  assert.equal(delRemove.via, 'removeItem');
  assert.equal(memWithRemove.getItem('key1'), null);

  const mapNoRemove = {
    m: new Map([['key2', 'def']]),
    getItem(k) { return this.m.get(k) ?? null; },
    setItem(k, v) { this.m.set(k, String(v)); return true; },
  };
  const delTomb = rop5StorageDelete(mapNoRemove, 'key2');
  assert.equal(delTomb.ok, true);
  assert.equal(delTomb.via, 'tombstone');
  const tombParsed = JSON.parse(mapNoRemove.getItem('key2'));
  assert.equal(tombParsed.format, ROP5_SAVE_TOMBSTONE_FORMAT);

  const sTomb = memStorage();
  rop5StorageDelete(sTomb, rop5SaveKey('dg', 2));
  const readBack = readRoP5Save(sTomb, [2]);
  assert.equal(readBack.state.dg['2'], undefined);
  assert.ok(readBack.missing.includes('roomofprey5.dg.2'));

  const tombEnvStr = JSON.stringify({ format: ROP5_SAVE_TOMBSTONE_FORMAT, savedAtMs: 1234 });
  assert.deepEqual(parseRoP5SfAEnvelope(tombEnvStr), { bytes: null, refusal: null });
  assert.deepEqual(parseRoP5SfAEnvelope('not json{'), { bytes: null, refusal: 'rop5-save-sfa-not-json' });
  assert.deepEqual(parseRoP5SfAEnvelope(JSON.stringify({ format: 'foreign/1', sfa: 'abc' })), { bytes: null, refusal: 'rop5-save-sfa-foreign' });
  assert.deepEqual(parseRoP5SfAEnvelope(JSON.stringify({ format: ROP5_SAVE_FORMAT, sfa: 'not base64!!!' })), { bytes: null, refusal: 'rop5-save-sfa-base64' });
  assert.deepEqual(parseRoP5SfAEnvelope(JSON.stringify({ format: ROP5_SAVE_FORMAT, sfa: Buffer.from(new Uint8Array(100)).toString('base64') })), { bytes: null, refusal: 'rop5-save-sfa-size-100' });

  const patched = patchRoP5SfA(null, { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } });
  assert.deepEqual(rop5SfASlot(patched, 0), { vib: 1, bg: 40, eff: 60, voice: 100 });
  const zeroed = new Uint8Array(ROP5_SAVE_SIZES.sfa);
  assert.equal(rop5SfASlot(zeroed, 0), null);
});

test('[p5-S08] writeRoP5Save refuses by name', () => {
  assert.throws(
    () => writeRoP5Save({ getItem: () => null, setItem: () => false }, { sfa: {} }),
    /storage refused roomofprey5\.sfa/,
  );
});

// A REAL mid-chapter position: coordinates taken from the shipped script
// (chunk 2, block 1003, the op95 command at stream offset 1448), audio
// state straight out of a reducer run.
function firstChapterPosition() {
  const meta = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
  assert.ok(meta[2], 'chunk 2 (chapter scripts) must exist');
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  const r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  const r2 = audioHandle(r.state, { k: 'play', bus: 1, ch: 1, id: 38, vol: 100, loop: -1, isLoop: 1, repeatFrames: 0 });
  return createRoP5PlayPosition({
    vm: {
      block: 1003, cursor: 1448, state: 2, pump: 5, control: 0, chunk: 2, file: 1,
      tf: false, groupOpen: false, threadOps: [65], sametimeOps: [], netFlag: true,
      gmFired: true, flags: 2, pending: 0, queue: [], stacked: [], waiter: true,
      localsDepth: 1,
      stack: [{ cursor: 0, flag: 1, state: 2, pump: 7, tf: false, file: 0, block: 1, chunk: 1, control: 1 }],
      globals: Array.from({ length: 32 }, (_, i) => [i === 5 ? 120 : 0, i === 5 ? -1 : 0]),
      locals: [Array.from({ length: 8 }, () => [0, 0])],
    },
    game: {
      chapter: 1, mainChar: 3, loadNextMap: -1, defScriptOffset: -1, defLocked: false,
      ingameEvt: new Array(21).fill(0), slmBg: new Array(104).fill(0),
      screenFx: new Array(12).fill(0), item: Array.from({ length: 15 }, () => [0, 0]),
    },
    audio: {
      opt: { ...r2.state.opt }, channels: r2.state.ch, ducked: r2.state.ducked,
      duckRef: r2.state.duckRef, voicePlaying: r2.state.voicePlaying,
      voiceLine: r2.state.voiceLine, heldBgm: r2.state.heldBgm,
    },
    progress: { curChapter: 1, clearChapters: [], openChapters: [0, 1], completion: { 0: 100, 1: 5 } },
  });
}

test('play position: serialize -> JSON -> install -> deep-equal (real coords)', () => {
  const pos = firstChapterPosition();
  const env = serializeRoP5PlayPosition(pos, 1234);
  assert.equal(env.format, ROP5_PLAY_POS_FORMAT);
  const back = installRoP5PlayPosition(JSON.stringify(env));
  assert.deepEqual(back, pos);
  // The block/cursor ARE the interpreter position (PORT section — the
  // engine never stores these; see ROP5_NATIVE_RESUME_LIMITATION).
  assert.equal(back.vm.block, 1003);
  assert.equal(back.vm.cursor, 1448); // the op95 command (1,-1,10,40)
  assert.equal(back.vm.stack[0].block, 1); // boot push snapshot (block 1 -> 1001)
  assert.equal(back.audio.channels[0].index, 1); // BGM survives
  assert.equal(back.audio.channels[0].vol, 40);
  assert.equal(back.audio.channels[2].index, 38); // infinite FX survives (ch1 -> slot 2)
});

test('play position: refusals name the offender', () => {
  const base = firstChapterPosition();
  assert.throws(() => installRoP5PlayPosition({ format: 'bogus', pos: base }), /play position format bogus/);
  assert.throws(() => createRoP5PlayPosition({ vm: { block: 1 }, game: {}, audio: {}, progress: {} }),
    /vm section missing cursor/);
  assert.throws(() => createRoP5PlayPosition({
    vm: { ...base.vm, globals: [] }, game: base.game, audio: base.audio, progress: base.progress,
  }), /globals need 32 slots/);
  assert.throws(() => createRoP5PlayPosition({
    vm: { ...base.vm, tf: 0 }, game: base.game, audio: base.audio, progress: base.progress,
  }), /vm scalars have the wrong types/);
  assert.throws(() => createRoP5PlayPosition({
    vm: base.vm,
    game: { ...base.game, ingameEvt: [1, 2] },
    audio: base.audio, progress: base.progress,
  }), /game\.ingameEvt needs 21 byte values/);
  assert.throws(() => createRoP5PlayPosition({
    vm: base.vm, game: base.game, audio: base.audio,
    progress: { curChapter: 1, clearChapters: [], openChapters: [] },
  }), /play position progress needs/);
  assert.throws(() => installRoP5PlayPosition('not json{{{'), /not JSON|Unexpected/);
});

test('play position <-> native lanes: audio+vars survive, voice and PC never', () => {
  const pos = firstChapterPosition();
  const ed = rop5PlayPositionEdOverlay(createRoP5EmptyPayload('ed'), pos);
  // The lane values are exactly what SaveEandDGameData walks: scvars are
  // VALUE words only (signs are NOT persisted, @0x10c535 128 B @ +78).
  assert.equal(ed.scvars[5], 120);
  assert.equal(ed.state_loadNextMap, pos.game.loadNextMap); // @+0x18
  assert.equal(ed.state_defScriptOffset, pos.game.defScriptOffset); // @+0x20
  const bytes = encodeRoP5Payload('ed', ed);
  assert.equal(bytes.length, ROP5_SAVE_SIZES.eandd);
  const decoded = decodeRoP5Payload('ed', bytes);
  const opt = decodeRoP5Payload('sfa0', encodeRoP5Payload('sfa0', { vib: 1, bg: 40, eff: 60, voice: 100 }));
  const resumed = rop5PlayPositionFromNativeLanes({ ed: decoded, opt });
  assert.equal(resumed.audio.channels[0].index, 1); // BGM id/vol/loop survive
  assert.equal(resumed.audio.channels[0].vol, 40);
  assert.equal(resumed.audio.channels[0].loop, -1);
  assert.equal(resumed.audio.channels[2].index, 38); // FX survives (ch1 -> slot 2)
  assert.equal(resumed.audio.channels[2].repeat.isLoop, 1); // fxRepeat lane
  assert.equal(resumed.audio.channels[4].index, -1); // voice is NOT persisted
  assert.equal(resumed.audio.channels[5].index, -1);
  assert.equal(resumed.game.mainChar, 3);
  assert.equal(resumed.scvars.length, 32);
  // A DUCKED mid-scene save persists the ducked volume (ChSetVolBgm
  // @0x10ef45 overwrote the lane slot the save loop reads):
  let ducked = audioHandle({ ...createRoP5Audio({ soundCount: 4177 }), firstPlayDone: true },
    { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 });
  ducked = audioHandle(ducked.state, { k: 'play', bus: 2, ch: 0, id: 9, loop: 1 });
  const dpos = createRoP5PlayPosition({
    vm: JSON.parse(JSON.stringify(pos.vm)),
    game: pos.game,
    audio: {
      opt: ducked.state.opt, channels: ducked.state.ch, ducked: ducked.state.ducked,
      duckRef: ducked.state.duckRef, voicePlaying: ducked.state.voicePlaying,
      voiceLine: ducked.state.voiceLine, heldBgm: ducked.state.heldBgm,
    },
    progress: pos.progress,
  });
  const ded = rop5PlayPositionEdOverlay(createRoP5EmptyPayload('ed'), dpos);
  assert.equal(ded.bgm[0].vol, 28); // 40*70/100 — like the device
  // The lanes refuse a PC (the resume story is chapter replay):
  assert.match(ROP5_NATIVE_RESUME_LIMITATION, /never stores block\/cursor\/stack/);
  assert.throws(() => rop5PlayPositionEdOverlay(null, pos), /previous ed/);
  assert.throws(() => rop5PlayPositionFromNativeLanes({ ed: {} }), /needs \{ ed, opt \}/);
  assert.throws(
    () => rop5PlayPositionFromNativeLanes({ ed: { ...decoded, fx: [] }, opt }),
    /lanes malformed/,
  );
});
test('in-play audio: real first-chapter opcode sequence through the reducer', async () => {
  // Chunk 2 of the shipped stream (tests/fixtures/rop5-script), commands
  // decoded by `parseRoP5Script` exactly as the vm sees them.
  const { parseRoP5Script } = await import("../../../src/packs/rop5/core/script.js");
  const meta = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
  const bin = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.bin'));
  const e = meta[2];
  const { blocks } = parseRoP5Script(
    bin.subarray(e.streamOff, e.streamOff + e.streamLen),
    { bank: e.bank, count: e.hdrB, chunkIndex: 2 },
  );
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const cmd = (id, at) => {
    const c = byId.get(id).commands.find((x) => x.at === at);
    assert.ok(c, `block ${id} @${at} missing`);
    return c.args.argv.map((a) => a.raw);
  };
  assert.deepEqual(cmd(1001, 44), [38, 1, 0, 0, 1, 100]); // op97 real argv
  assert.deepEqual(cmd(1003, 1448), [1, -1, 10, 40]); // op95 real argv
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  // The scene opens on a BGM (device: op95 id 1 vol 40 somewhere ahead of
  // these commands); then the real sequence:
  s = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 40, loop: -1 }).state;
  // 1001@44 op97 [38,1,0,0,1,100]: single-pass FX on ch 1, vol 100,
  // frames 1 (@0x10f6e8: isLoop = (loopArg == -1) ? 1 : 0, so lp=0 -> loop: 1).
  let r = audioHandle(s, rop5SoundEventFromOpcode(97, cmd(1001, 44)));
  assert.deepEqual(r.actions, [{ t: 'play', bus: 1, ch: 1, id: 38, vol: 100, loop: 1 }]);
  // 1001@120 op65 [-1,-1,0]: voice -1 -> native SKIPS (no event, no stop).
  assert.equal(rop5SoundEventFromOpcode(65, cmd(1001, 120)), null);
  // 1002@448 op96 [5,0]: BGM fade to vol 0 over 5 frames (|d|=40>=5 ->
  // interval 0, step trunc(-40/5) = -8, @0x10f0a6).
  r = audioHandle(r.state, rop5SoundEventFromOpcode(96, cmd(1002, 448)));
  assert.deepEqual(r.state.ch[0].fade, { target: 0, left: 5, interval: 0, step: -8 });
  for (let i = 0; i < 2; i += 1) r = audioHandle(r.state, { k: 'tick' });
  assert.equal(r.state.ch[0].vol, 24); // mid-fade when the next scene's op95 lands
  // 1003@1448 op95 [1,-1,10,40]: BGM 1, infinite, 10-frame fade to 40 —
  // starts AT 24 (the old slot volume) and walks up: |d|=16>=10 -> step 1,
  // interval 0; snap on the final frame.
  const ev95 = rop5SoundEventFromOpcode(95, cmd(1003, 1448));
  assert.equal(ev95.loop, -1);
  assert.equal(ev95.frames, 10);
  r = audioHandle(r.state, ev95);
  assert.deepEqual(r.actions.map((a) => a.t), ['stop', 'play']);
  assert.deepEqual(r.actions[1], { t: 'play', bus: 0, ch: 0, id: 1, vol: 24, loop: -1 });
  assert.deepEqual(r.state.ch[0].fade, { target: 40, left: 10, interval: 0, step: 1 });
  for (let i = 0; i < 10; i += 1) r = audioHandle(r.state, { k: 'tick' });
  assert.equal(r.state.ch[0].vol, 40); // exact snap @0x10f20a
  assert.equal(r.state.ch[0].fade.left, 0);
});

test('net offline answer for the script save pseudo-requests (P5-P)', () => {
  assert.deepEqual(answerRoP5ScriptSaveNet('save119'),
    { req: 'save119', sub: 0, result: 1, data: { ok: true, local: true } });
  assert.deepEqual(answerRoP5ScriptSaveNet('save121'),
    { req: 'save121', sub: 0, result: 1, data: { ok: true, local: true } });
  assert.equal(Object.keys(ROP5_SCRIPT_SAVE_NET).length, 2);
  assert.throws(() => answerRoP5ScriptSaveNet('save666'), /unknown script-save request 'save666'/);
});

test('[p5-S07] P5-C52 host profile Present grants, caps, parse validation, and ServerData mirror', () => {
  const hp = createRoP5HostProfile();
  assert.equal(hp.refusal, null);
  assert.deepEqual(ROP5_HOST_PROFILE_DEFAULTS, {
    film: 5, token: 0, cash: 0, watch: 3, intuition: 3, gachaCoupon: 0, gachaRngState: 0x4d596354,
  });
  assert.equal(ROP5_PRESENT_TABLE.length, 5);

  // Claim in non-sorted order to verify lower_bound sorted insertion
  const g1388 = hp.present(1388);
  assert.equal(g1388.changed, true);
  assert.deepEqual(g1388.response, { RST: 1, ITEM_TYPE: 6, QTY: 1, TOTAL_QTY: 1, PROFILE_CARD_IDX: 0 });
  assert.equal(hp.data.gachaCoupon, 1);

  const g1222 = hp.present(1222);
  assert.equal(g1222.changed, true);
  assert.deepEqual(g1222.response, { RST: 1, ITEM_TYPE: 0, QTY: 10, TOTAL_QTY: 13, PROFILE_CARD_IDX: 0 });
  assert.equal(hp.data.intuition, 13);

  const g1218 = hp.present(1218);
  assert.equal(g1218.changed, true);
  assert.deepEqual(g1218.response, { RST: 1, ITEM_TYPE: 5, QTY: 10, TOTAL_QTY: 10, PROFILE_CARD_IDX: 0 });
  assert.equal(hp.data.cash, 10);

  const g1223 = hp.present(1223);
  assert.equal(g1223.changed, true);
  assert.deepEqual(g1223.response, { RST: 1, ITEM_TYPE: 3, QTY: 1, TOTAL_QTY: 1, PROFILE_CARD_IDX: 11 });
  assert.equal(hp.data.profilePieces[10], 1);

  const g1221 = hp.present(1221);
  assert.equal(g1221.changed, true);
  assert.deepEqual(g1221.response, { RST: 1, ITEM_TYPE: 1, QTY: 10, TOTAL_QTY: 13, PROFILE_CARD_IDX: 0 });
  assert.equal(hp.data.watch, 13);

  assert.deepEqual(hp.data.claimedPresents, [1218, 1221, 1222, 1223, 1388]);

  // Any repeat -> RST -2, changed false
  for (const id of [1218, 1221, 1222, 1223, 1388]) {
    const dup = hp.present(id);
    assert.deepEqual(dup, { response: { RST: -2 }, changed: false });
  }
  assert.equal(hp.data.cash, 10);
  assert.equal(hp.data.watch, 13);
  assert.equal(hp.data.intuition, 13);
  assert.equal(hp.data.profilePieces[10], 1);

  // Unknown index -> RST 0
  assert.deepEqual(hp.present(1219), { response: { RST: 0 }, changed: false });

  // Caps
  const capHp = createRoP5HostProfile();
  capHp.data.cash = 999999995;
  const capped = capHp.present(1218);
  assert.equal(capped.response.TOTAL_QTY, ROP5_HOST_TOTAL_CAP);
  assert.equal(capHp.data.cash, 1000000000);
  assert.equal(rop5ProfileMaxPieces(11), 1);
  assert.equal(rop5ProfileMaxPieces(21), 5);
  assert.equal(rop5ProfileMaxPieces(41), 5);
  assert.equal(rop5ProfileMaxPieces(42), 0);
  assert.equal(rop5ProfileMaxPieces(0), 0);

  // Parse and round-trip
  const rt = createRoP5HostProfile(hp.toJSON());
  assert.equal(rt.refusal, null);
  assert.deepEqual(rt.toJSON(), hp.toJSON());

  const overCap = createRoP5HostProfile({ format: ROP5_HOST_PROFILE_FORMAT, film: 1000000001, watch: 99 });
  assert.equal(overCap.data.film, 5, '1000000001 rejected -> default 5 kept');
  assert.equal(overCap.data.watch, 99);

  const badFmt = createRoP5HostProfile({ format: 'bad' });
  assert.equal(badFmt.refusal, 'rop5-host-profile-format');
  assert.equal(badFmt.data.film, 5);

  const st = memStorage();
  st.setItem(ROP5_HOST_PROFILE_KEY, JSON.stringify(hp.toJSON()));
  assert.deepEqual(loadRoP5HostProfile(st).toJSON(), hp.toJSON());

  // ServerData
  const sd = createRoP5ServerData(createRoP5HostProfile());
  assert.equal(sd.total(0), 3);
  assert.equal(sd.total(1), 3);
  assert.equal(sd.total(4), 5);
  sd.createItem(1);
  sd.getItem(0, 0, 10, 13, 0);
  assert.equal(sd.total(0), 13);
  assert.deepEqual(sd.item(0), { type: 0, qty: 10, card: 0 });
  sd.getItem(0, 0, 0, 99, 0);
  assert.equal(sd.item(0).type, -1);
  assert.equal(sd.total(0), 13, 'qty 0 returns before total write');
  sd.getItem(0, 3, 1, 1, 11);
  assert.equal(sd.pieces(11), 1);
  sd.getItem(0, 5, 10, 0, 0);
  assert.equal(sd.total(5), 0, 'total <= 0 skips total write');

  // [p5-S07-mfix] A-02: ServerData hydrates card pieces from host profile
  const seededHp = createRoP5HostProfile();
  seededHp.data.profilePieces[10] = 1;
  const seededSd = createRoP5ServerData(seededHp);
  assert.equal(seededSd.pieces(11), 1, 'ServerData initializes with persisted card pieces');
});

test('[p5-S08] P5-C10 bridge chapter lanes and the ServerData clear table', () => {
  const hp = createRoP5HostProfile();
  assert.equal(ROP5_HOST_CHAPTER_COUNT, 30);
  assert.deepEqual(hp.data.chapterComplete, new Array(30).fill(0));
  assert.deepEqual(hp.data.chapterStatus, [1, ...new Array(29).fill(0)]);
  assert.equal(hp.data.lastClearChapter, -1);
  assert.deepEqual(ROP5_HOST_PROFILE_DEFAULTS, { film: 5, token: 0, cash: 0, watch: 3, intuition: 3, gachaCoupon: 0, gachaRngState: 0x4d596354 });

  // clearChapter(3) -> changed, RST 1; complete string '000100000000000000000000000000', status '100010000000000000000000000000', last 3
  const r3 = hp.clearChapter(3);
  assert.equal(r3.changed, true);
  assert.deepEqual(r3.response, { RST: 1 });
  assert.equal(hp.data.chapterComplete.join(''), '0001' + '0'.repeat(26));
  assert.equal(hp.data.chapterStatus.join(''), '10001' + '0'.repeat(25));
  assert.equal(hp.data.lastClearChapter, 3);

  // clearChapter(1) -> complete '010100…', status '101010…', last 3
  const r1 = hp.clearChapter(1);
  assert.equal(r1.changed, true);
  assert.deepEqual(r1.response, { RST: 1 });
  assert.equal(hp.data.chapterComplete.join(''), '0101' + '0'.repeat(26));
  assert.equal(hp.data.chapterStatus.join(''), '10101' + '0'.repeat(25));
  assert.equal(hp.data.lastClearChapter, 3);

  // clearChapter(29) -> complete[29] = 1, last 29, status unchanged
  const prevStatus = hp.data.chapterStatus.join('');
  const r29 = hp.clearChapter(29);
  assert.equal(r29.changed, true);
  assert.deepEqual(r29.response, { RST: 1 });
  assert.equal(hp.data.chapterComplete[29], 1);
  assert.equal(hp.data.lastClearChapter, 29);
  assert.equal(hp.data.chapterStatus.join(''), prevStatus);

  // clearChapter(30) / (-1) -> {RST:1}, changed false, nothing changed (bridge @0x20dbb8)
  const snapBefore = hp.toJSON();
  const r30 = hp.clearChapter(30);
  assert.equal(r30.changed, false);
  assert.deepEqual(r30.response, { RST: 1 });
  assert.deepEqual(hp.toJSON(), snapBefore);

  const rm1 = hp.clearChapter(-1);
  assert.equal(rm1.changed, false);
  assert.deepEqual(rm1.response, { RST: 1 });
  assert.deepEqual(hp.toJSON(), snapBefore);

  // Parse: length 29 or a value 2 -> default kept per lane; lastClearChapter 30 / -2 -> -1; toJSON round-trip.
  const badLen = createRoP5HostProfile({ format: ROP5_HOST_PROFILE_FORMAT, chapterComplete: new Array(29).fill(0) });
  assert.deepEqual(badLen.data.chapterComplete, new Array(30).fill(0));

  const badVal = createRoP5HostProfile({ format: ROP5_HOST_PROFILE_FORMAT, chapterStatus: [2, ...new Array(29).fill(0)] });
  assert.deepEqual(badVal.data.chapterStatus, [1, ...new Array(29).fill(0)]);

  const badLast30 = createRoP5HostProfile({ format: ROP5_HOST_PROFILE_FORMAT, lastClearChapter: 30 });
  assert.equal(badLast30.data.lastClearChapter, -1);

  const badLastM2 = createRoP5HostProfile({ format: ROP5_HOST_PROFILE_FORMAT, lastClearChapter: -2 });
  assert.equal(badLastM2.data.lastClearChapter, -1);

  const jsonRoundTrip = createRoP5HostProfile(hp.toJSON());
  assert.deepEqual(jsonRoundTrip.toJSON(), hp.toJSON());

  // createRoP5ServerData(hp) with complete[0]=complete[5]=1, last=5 -> clearedChapters() [0,5], lastClear() 5
  const hpSeed = createRoP5HostProfile();
  hpSeed.clearChapter(0);
  hpSeed.clearChapter(5);
  const sdSeed = createRoP5ServerData(hpSeed);
  assert.deepEqual(sdSeed.clearedChapters(), [0, 5]);
  assert.equal(sdSeed.lastClear(), 5);

  // The (Unicorn) sequence on a fresh createRoP5ServerData(createRoP5HostProfile()):
  const sd = createRoP5ServerData(createRoP5HostProfile());
  sd.setSwitchClearChapter(3, 1);
  assert.deepEqual(sd.clearedChapters(), [3]);
  sd.setSwitchClearChapter(9, 1);
  assert.deepEqual(sd.clearedChapters(), [3, 9]);
  sd.setSwitchClearChapter(15, 1);
  assert.deepEqual(sd.clearedChapters(), [3, 9, 15]);
  sd.setSwitchClearChapter(3, 0);
  assert.deepEqual(sd.clearedChapters(), [9, 15]);
  sd.setSwitchClearChapter(9, 2);
  assert.deepEqual(sd.clearedChapters(), [15]);
  sd.setSwitchClearChapter(29, 1);
  assert.deepEqual(sd.clearedChapters(), [15, 29]);
  sd.setSwitchClearChapter(-1, 1);
  assert.deepEqual(sd.clearedChapters(), [15, 29]);

  assert.equal(sd.getSwitchClearChapter(-1), 0);
  assert.equal(sd.getSwitchClearChapter(200), 0);

  // noteLastClear(5) -> 5; noteLastClear(3) -> 5
  sd.noteLastClear(5);
  assert.equal(sd.lastClear(), 5);
  sd.noteLastClear(3);
  assert.equal(sd.lastClear(), 5);
});

test('[p5-S09] EandD pass-through sentinels, int64 LE codec, legacy detection, readRoP5Dg, and R1 hex layout', () => {
  const p = createRoP5EandDPass();
  assert.deepEqual(Array.from(p.m1), new Array(6).fill(0xff));
  assert.equal(p.m6.length, 4376);
  assert.ok(p.m6.every((b) => b === 0xff));
  assert.equal(p.m7.length, 8751);
  assert.ok(p.m7.every((b) => b === 0xaa));
  const zeroSizes = [
    ['m3', 751], ['m4', 188], ['m5', 63], ['m8', 4376], ['m9', 17501],
    ['m11', 4376], ['m12', 35000], ['m13', 35000], ['m14', 35000], ['m15', 4376],
    ['slmBg', 104], ['screenFx', 12], ['evFade', 16],
  ];
  for (const [k, sz] of zeroSizes) {
    assert.equal(p[k].length, sz, k);
    assert.ok(p[k].every((b) => b === 0), k);
  }
  assert.deepEqual(p.goal, [-1, -1, -1, -1]);
  assert.equal(p.gs28, -1);
  assert.equal(p.gs2a, -1);
  assert.deepEqual(p.initRgb, [0, 0, 0]);
  assert.equal(p.fightByte, 10);

  assert.deepEqual(rop5Int64LE(60000), [0x60, 0xea, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(rop5Int64LE(-1), new Array(8).fill(0xff));
  for (const v of [-1, 0, 60000, 90000]) {
    assert.equal(rop5Int64FromLE(rop5Int64LE(v)), v);
  }

  const emptyEd = createRoP5EmptyPayload('ed');
  assert.equal(isLegacyRoP5EandD(emptyEd), true);
  assert.equal(isLegacyRoP5EandD({ ...emptyEd, m1: new Array(6).fill(255) }), false);

  const st = memStorage();
  assert.deepEqual(readRoP5Dg(st, 3), { rec: null, refusal: null });
  writeRoP5Dg(st, 3, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), { ...emptyEd, mainChar: 7 }, 999);
  const got = readRoP5Dg(st, 3);
  assert.equal(got.refusal, null);
  assert.equal(got.rec.stamp.length, 8);
  assert.equal(got.rec.ed.mainChar, 7);
  rop5StorageDelete(st, rop5SaveKey('dg', 3));
  assert.deepEqual(readRoP5Dg(st, 3), { rec: null, refusal: null });
  st.setItem(rop5SaveKey('dg', 3), 'nope');
  assert.equal(readRoP5Dg(st, 3).refusal, 'rop5-save-dg-not-json');
  st.setItem(rop5SaveKey('dg', 3), '{"format":"x"}');
  assert.equal(readRoP5Dg(st, 3).refusal, 'rop5-save-dg-foreign');

  // Unicorn R1 codec <-> native layout
  const ed = createRoP5EmptyPayload('ed');
  ed.state_0x14 = 16;
  ed.state_loadNextMap = -1;
  ed.state_defScriptOffset = 17000;
  ed.state_0x1c = 0xffff;
  ed.state_0x1e = 0xffff;
  ed.u16_016 = 0xffff;
  ed.u16_018 = 0xffff;
  ed.u16_020 = 0xffff;
  ed.u16_022 = 0xffff;
  ed.mainChar = 3;
  ed.u16_026 = 0xffff;
  ed.u16_028 = 0xffff;
  ed.bgm = [{ idx: 7, vol: 28, loop: -1 }];
  ed.fx = [{ idx: 38, vol: 80, loop: -1 }, { idx: 40, vol: 60, loop: 1 }, { idx: -1, vol: 0, loop: 0 }];
  ed.fxRepeat = [{ frames: 0, isLoop: 1 }, { frames: 7, isLoop: 0 }, { frames: 0, isLoop: 0 }];
  ed.u8_077 = 2;
  ed.scvars[5] = -7;
  ed.scvars[12] = 99;
  ed.u8_206 = 1;
  ed.u8_207 = 3;
  ed.u8_208 = 3;
  ed.u8_209 = 1;
  ed.u16_210 = 501;
  ed.u16_212 = 14;
  ed.u8_214_5 = [1, 0, 0, 0, 0];
  ed.u8_219 = 1;
  ed.timerLimit1 = rop5Int64LE(60000);
  ed.u32_228 = 36015;
  ed.u64_232 = rop5Int64LE(-1);
  ed.u8_240 = 0;
  ed.u32_241 = 0xffffffff;
  ed.timerLimit2 = rop5Int64LE(-1);
  ed.u32_253 = 0xffffffff;
  ed.gs_2c1b0 = 10;
  ed.m1 = new Array(6).fill(0xff);
  ed.ingameEvt = [3, 2, 0, 1, 0, 100, 2, 10, 0, 20, 0, 30, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  ed.m10 = new Array(2000).fill(0xff);
  ed.m10.splice(64, 4, 0, 0, 0x2b, 0x6a);
  const e = encodeRoP5Payload('ed', ed);
  assert.equal(hexAt(e, 0, 30), '10000000ffffffff68420000ffffffffffffffffffffffff0300ffffffff');
  assert.equal(hexAt(e, 30, 41), '07001c000000ffff260050000000ffff28003c0000000100ffff000000000000000001070000000000');
  assert.equal(hexAt(e, 71, 7), '00000000000002');
  assert.equal(hexAt(e, 98, 4), 'f9ffffff');
  assert.equal(hexAt(e, 126, 4), '63000000');
  assert.equal(hexAt(e, 206, 51), '01030301f5010e0001000000000160ea000000000000af8c0000ffffffffffffffff00ffffffffffffffffffffffffffffffff');
  assert.equal(hexAt(e, 257, 7), '0affffffffffff');
  assert.equal(hexAt(e, 2454, 21), '030200010064020a0014001e000000000000000000');
  assert.equal(hexAt(e, 37542 + 64, 4), '00002b6a');
  assert.equal(hexAt(e, 37542, 4), 'ffffffff');
});

test('[p5-S09] SP-08 audio loadValues and initValues restore/reset saved BGM/FX/repeat', () => {
  const s = createRoP5Audio({ soundCount: 4177 });
  const loaded = audioHandle(s, {
    k: 'loadValues',
    bgm: [{ idx: 7, vol: 28, loop: -1 }],
    fx: [
      { idx: 38, vol: 80, loop: -1 },
      { idx: 40, vol: 60, loop: 1 },
      { idx: -1, vol: 0, loop: 0 },
    ],
    fxRepeat: [
      { frames: 0, isLoop: 1 },
      { frames: 7, isLoop: 2 }, // Unicorn R2: SetValueIsEffLoop(b == 1) -> 0
      { frames: 0, isLoop: 0 },
    ],
  });
  assert.deepEqual(loaded.actions, []);
  for (let i = 0; i < 6; i += 1) assert.equal(loaded.state.ch[i].playing, false);
  assert.deepEqual(
    { index: loaded.state.ch[0].index, vol: loaded.state.ch[0].vol, loop: loaded.state.ch[0].loop },
    { index: 7, vol: 28, loop: -1 },
  );
  assert.equal(loaded.state.ch[1].repeat.isLoop, 1);
  assert.equal(loaded.state.ch[2].repeat.frames, 7);
  assert.equal(loaded.state.ch[2].repeat.isLoop, 0);

  const reset = audioHandle(loaded.state, { k: 'initValues' });
  for (let i = 0; i < 4; i += 1) {
    assert.equal(reset.state.ch[i].index, -1);
    assert.equal(reset.state.ch[i].vol, 0);
    assert.equal(reset.state.ch[i].loop, 0);
  }
  assert.equal(reset.state.ch[2].repeat.frames, 7); // R3: repeat untouched
});
});

// --- tests/rop5-minigame-lockpick.test.js ---
await __suiteDescribe("rop5-minigame-lockpick", async () => {
/**
 * Pack-5 LockPick (op239, form 36) controller proofs — G-MG-2 / P5-C30.
 *
 * Every expectation is derived from the guest bytes re-read for this
 * batch (`libmyst.original.arm32`): Run @0x165624, SetLockPickParam
 * @0x16524c, __SetCylinderData @0x164b80, __ChangeState @0x164e98,
 * __Update @0x16504c, OnDraw @0x165380, Proc @0x164acc,
 * CheckCollision_BoxToBox @0x164a94. Shipped launcher witness:
 * block 16031 op239 (row 0, scrA 38, scrB 39).
 *
 * Suite by name: `node --test tests/rop5-minigame-lockpick.test.js`.
 * @module tests/rop5-minigame-lockpick
 */


// SET_27-shaped row: types [0,-1,2,5,...], periods in the second half.
const ROW = [0, -1, 2, 5, -1, -1, -1, -1, -1, -1, 300, 0, 60, 30, 0, 0, 0, 0, 0, 0];
const GEO = {
  pickHome: { x: 100, y: 200 },
  pickFrame: { x: 0, y: 0, w: 20, h: 10 },
  cylinders: {
    0: { x: 200, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
    2: { x: 300, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
    3: { x: 400, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
  },
  endBox: { x: 500, y: 190, w: 40, h: 30 },
  clipFrames: 2,
};

function liveGame(overrides = {}) {
  return createRoP5LockPick(
    { rowIndex: 0, successScript: 38, failScript: 39 },
    { row: ROW, rowCount: 4, geometry: GEO, ...overrides },
  );
}

function toPlay(game) {
  for (let i = 0; i < 12 && game.state !== ROP5_LOCKPICK_STATE.PLAY; i += 1) {
    stepRoP5LockPick(game, {});
  }
  assert.equal(game.state, ROP5_LOCKPICK_STATE.PLAY);
  return game;
}

test('op239 identity: form 36, SET_27, shipped (0,38,39) operands', () => {
  assert.equal(ROP5_LOCKPICK_OP, 239);
  assert.equal(ROP5_LOCKPICK_FORM, 36); // movs r1,#0x24 @0x165638
  assert.equal(ROP5_LOCKPICK_SET, 27); // GetXlsCount(0x1b) @0x165258
  const g = liveGame();
  assert.equal(g.successScript, 38); // [0x108] @0x165288
  assert.equal(g.failScript, 39); // [0x10c] @0x16528e
  assert.equal(g.state, ROP5_LOCKPICK_STATE.INTRO); // tail ChangeState(4)
  assert.equal(g.alpha, 100);
  assert.equal(g.pickX, 100 + ROP5_LOCKPICK_PICK_HOME_DX); // [0x234]=x+0x14
  assert.equal(g.pickY, 200); // [0x236]
});

test('cylinder decode: a<0 installs nothing, a>=3 stores type 1, speed 30/b', () => {
  const cyl = roP5LockPickCylinders(ROW);
  assert.equal(cyl.length, 3); // slots 1,4..9 have a<0 (@0x164b88)
  assert.deepEqual(cyl.map((c) => c.index), [0, 2, 3]);
  assert.equal(cyl[0].type, 0);
  assert.equal(cyl[1].type, 2);
  assert.equal(cyl[2].type, 1); // raw 5 -> 1 (@0x164c06)
  assert.equal(cyl[2].rawType, 5);
  assert.equal(cyl[0].speed, Math.fround(ROP5_LOCKPICK_SPEED_NUM / 300));
  assert.equal(cyl[1].speed, Math.fround(ROP5_LOCKPICK_SPEED_NUM / 60));
  assert.equal(ROP5_LOCKPICK_CYLINDER_SLOTS, 10); // cmp #0xa @0x165328
});

test('out-of-range row dies at once and never fires (SetDead leg)', () => {
  const g = createRoP5LockPick(
    { rowIndex: 9, successScript: 38, failScript: 39 },
    { rowCount: 4 },
  );
  assert.equal(g.dead, true);
  assert.equal(g.done, true);
  assert.equal(g.fired, null);
  assert.equal(roP5LockPickProcDone(g), true); // Proc @0x164acc
});

test('strict box overlap: touching edges do not collide (@0x164a94)', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 9, y: 0, w: 10, h: 10 }), true);
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 0, y: 10, w: 10, h: 10 }), false);
});

test('intro fade: alpha -10 per frame, then play (@0x16548e)', () => {
  const g = liveGame();
  for (let i = 0; i < 10; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.alpha, 0);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.INTRO);
  stepRoP5LockPick(g, {});
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY);
});

test('touch grab, drag and release follow [0x238]/[0x23a]/[0x234]', () => {
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] }); // inside pick box (120..140)
  assert.equal(g.grabbed, true);
  assert.equal(g.grabOffset, 5);
  stepRoP5LockPick(g, { pointer: [165, 205] });
  assert.equal(g.pickX, 160);
  stepRoP5LockPick(g, { released: true });
  assert.equal(g.grabbed, false);
  // A press outside the pick box never grabs.
  stepRoP5LockPick(g, { press: [10, 10] });
  assert.equal(g.grabbed, false);
});

test('cylinder collision pushes back AND fails (ChangeState(2) @0x165196)', () => {
  // Audit A-01: the collide leg loads r1=2 and branches to the shared
  // ChangeState tail @0x165244 — it is FAIL_A, not a plain block. The
  // Unicorn vector on the original returns state 2 / result 39.
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [205, 205] }); // pick 200..220 vs cyl 200..210
  assert.equal(g.pickX, 180); // push-back @0x16518e-a2 still happens first
  assert.equal(g.progress, 0);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.FAIL_A);
  assert.equal(g.resultScript, 39); // [0x110]=[0x10c] @0x164fcc-d2
  stepRoP5LockPick(g, {}); // collision frame already drew cut 0; cut 1 ends now
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10);
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.fired, null);
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 39);
  assert.equal(g.done, true);
});

test('form 36 / SET_40 / sprite 449 publish native per-cut geometry and art', async () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const getGeometry = await rop5LockPickFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const geo = getGeometry({ row: 0 });
  assert.deepEqual(geo.pickHome, { x: 132, y: 332, w: 746, h: 82 });
  assert.deepEqual(geo.pickHitFrame, { x: -734, y: 23, w: 734, h: 36 });
  assert.deepEqual(geo.pickGrabFrame, { x: -733, y: -85, w: 732, h: 266 });
  assert.deepEqual(geo.endBox, { x: 834, y: 347, w: 26, h: 49 });
  assert.equal(geo.endCapCentre, 839); // parent, not overlap box (centre 847)
  assert.deepEqual(geo.endClipHome, { x: 834, y: 372 });
  assert.deepEqual(Object.entries(geo.cylinders).map(([i, c]) => [Number(i), c.x, c.y, c.cuts]),
    [[1, 208, 154, [30, 4, 6]], [4, 403, 154, [30, 4, 6]], [8, 663, 154, [30, 4, 6]]]);
  assert.notDeepEqual(geo.cylinders[1].frames[0][0], geo.cylinders[1].frames[0][1], 'area changes with cut');
  const game = createRoP5LockPick({ rowIndex: 0, successScript: 38, failScript: 39 },
    { row: [ -1, 0, -1, -1, 0, -1, -1, -1, 0, -1, 0, 100, 0, 0, 100, 0, 0, 0, 100, 0 ], geometry: geo });
  assert.deepEqual(game.refusals, []);
  toPlay(game);
  assert.deepEqual(game.sounds, [37]);
  const ops = roP5LockPickPlan(game, 960, 640);
  assert.ok(ops.some((p) => p.role === 'lockpick-pick' && p.sprite.dataIdx === 4));
  assert.ok(ops.some((p) => p.role === 'lockpick-finger' && p.sprite.dataIdx === 8));
  game.cylinders[0].subState = 1; game.cylinders[0].cut = 3; game.progress = 1;
  stepRoP5LockPick(game);
  assert.equal(game.cylinders[0].speed, 0, 'compact slot 0 is already passed despite row index 1');
});

test('shipped app host geometry makes op239 playable through boot, paint, touch and fail release', async () => {
  const { play, sounds } = await minigameHost(239, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], async (boot) => ({
    lockpickGeometry: await rop5LockPickFormGeometry(readMinigameBytes, boot.tables, boot.surface),
  }));
  let frame = play.frame();
  for (let n = 0; n < 12 && frame.lockpick.state !== 0; n += 1) frame = play.frame();
  assert.equal(frame.phase, 'scene');
  assert.ok(frame.ops.filter((kind) => kind === 'sprite').length >= 5, 'original rail, pins, end and pick enter the scene plan');
  assert.deepEqual(sounds, [37]);
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 100, y: 355 });
  frame = play.frame();
  for (let n = 0; n < 200 && !(frame.lockpick.pins[0].subState === 0 && frame.lockpick.pins[0].cut < 4); n += 1) frame = play.frame();
  assert.ok(frame.lockpick.pins[0].subState === 0 && frame.lockpick.pins[0].cut < 4);
  play.handleTouch({ seq: 2, kind: 'touch', phase: 'moved', x: 200, y: 355 });
  for (let n = 0; n < 80 && !play.status().events.includes('lockpick:1507'); n += 1) frame = play.frame();
  assert.ok(play.status().events.includes('lockpick:1507'));
  assert.ok(sounds.includes(39));
  assert.equal(frame.lockpick, null);
  play.frame(); // native Proc observes the dead form on its next poll
  assert.ok(!play.status().waits.includes('minigame-lockpick'));
});

test('native geometry succeeds with timed drags, freezes passed slots and plays success 40', async () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const getGeometry = await rop5LockPickFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const sheet = tables.sheets.SET_27;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const row = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
  const g = toPlay(createRoP5LockPick({ rowIndex: 0, successScript: 38, failScript: 39 },
    { row, geometry: getGeometry({ row: 0 }) }));
  stepRoP5LockPick(g, { press: [100, 355] });
  assert.equal(g.grabbed, true);
  for (let n = 0; n < 1000 && g.state === 0; n += 1) {
    const c = g.cylinders[g.progress];
    const pin = c && g.geometry.cylinders[c.index];
    if (!c) stepRoP5LockPick(g, { pointer: [835 + g.grabOffset, 355] });
    else if (c.subState === 1) {
      stepRoP5LockPick(g, { pointer: [pin.x + pin.frames[1][c.cut].x + 1 + g.grabOffset, 355] });
    } else stepRoP5LockPick(g);
  }
  assert.equal(g.state, 1);
  assert.equal(g.progress, 3);
  assert.ok(g.sounds.includes(40));
  assert.ok(roP5LockPickPlan(g, 960, 640).some((p) => p.role === 'lockpick-success' && p.sprite.dataIdx === 18));
  for (let n = 0; n < 40 && !g.done; n += 1) stepRoP5LockPick(g);
  assert.equal(g.fired, 38);
});

test('leftward drag re-anchors the grab offset and never retreats (@0x16512e)', () => {
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [165, 205] });
  assert.equal(g.pickX, 160);
  stepRoP5LockPick(g, { pointer: [125, 205] }); // leftward sample
  assert.equal(g.pickX, 160); // pick does not move
  assert.equal(g.grabOffset, -35); // [0x23a] = curX - pickX = 125-160
  stepRoP5LockPick(g, { pointer: [130, 205] }); // rightward again, no jump
  assert.equal(g.pickX, 165);
});

test('passing the last pin can succeed on the same frame (@0x1651be)', () => {
  const g = toPlay(liveGame());
  for (const c of g.cylinders) c.subState = 1;
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [225, 205] });
  stepRoP5LockPick(g, { pointer: [325, 205] });
  assert.equal(g.progress, 2);
  stepRoP5LockPick(g, { pointer: [525, 205] }); // passes pin 3 + overlaps end
  assert.equal(g.progress, 3);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.SUCCESS); // same step, not +1 frame
});

test('pin cycle: cut clamps, sub-state moves only at clip end, speeds swap', () => {
  const g = liveGame();
  const cyl = g.cylinders[1]; // slot index 2, period 60 -> speed 0.5
  cyl.cuts = [3, 2, 2];
  cyl.speed = 1; // drive deterministically: 1 cut per frame at speed 1
  stepRoP5LockPick(g, {}); // INTRO frame still draws pins (@0x165392)
  assert.equal(cyl.cut, 1);
  assert.equal(cyl.subState, 0);
  stepRoP5LockPick(g, {});
  assert.equal(cyl.cut, 2);
  assert.equal(cyl.subState, 0); // transition needs PREVIOUS cut == last
  stepRoP5LockPick(g, {});
  assert.equal(cyl.subState, 1); // 0->1 @0x164d3e
  assert.equal(cyl.cut, 0);
  assert.equal(cyl.speed, 1.0);
  // Passed pins freeze retracted at speed 0 (@0x164d64-70).
  const passed = g.cylinders[0];
  passed.cuts = [2, 2, 2];
  passed.subState = 1;
  passed.cut = 1;
  passed.speed = 1;
  g.progress = 3; // every pin passed
  stepRoP5LockPick(g, {});
  assert.equal(passed.subState, 1);
  assert.equal(passed.speed, 0);
});

test('grab and hit boxes are different sprite frames (frame=1 vs frame=0)', () => {
  const geo = {
    ...GEO,
    pickGrabFrame: { x: 0, y: -80, w: 20, h: 100 }, // tall grab area
    pickHitFrame: { x: 0, y: 0, w: 20, h: 10 }, // thin hit area
  };
  const g = toPlay(liveGame({ geometry: geo }));
  // A press in the grab-only band (above the thin hit box) still grabs.
  stepRoP5LockPick(g, { press: [125, 150] });
  assert.equal(g.grabbed, true);
});

test('retracted pin (sub-state 1) is skipped and can be passed', () => {
  const g = toPlay(liveGame());
  g.cylinders[0].subState = 1; // [slot+6]==1 leg @0x165180
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [215, 205] });
  assert.equal(g.progress, 1); // right edge past cylinder left @0x1651b4
});

test('passing every cylinder and reaching the end zone fires scrA 38', () => {
  const g = toPlay(liveGame());
  for (const c of g.cylinders) c.subState = 1; // pins retracted: timing window
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [225, 205] });
  stepRoP5LockPick(g, { pointer: [325, 205] });
  stepRoP5LockPick(g, { pointer: [425, 205] });
  assert.equal(g.progress, 3);
  stepRoP5LockPick(g, { pointer: [525, 205] }); // overlaps end box
  assert.equal(g.state, ROP5_LOCKPICK_STATE.SUCCESS);
  assert.equal(g.resultScript, 38); // [0x110]=[0x108] @0x164f8c
  // The success frame already drew the clip once (OnDraw draws the
  // new [0x244] sprite in the same call that ran __Update), so one
  // more frame ends the 2-cut clip.
  stepRoP5LockPick(g, {}); // clip end -> OUTRO
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10, 'OnDraw falls through on the clip-end frame');
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.alpha, 100);
  assert.equal(g.fired, null); // fires only at the alpha-100 frame
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 38); // RunEventScript([0x110]) @0x1654c0
  assert.equal(g.done, true);
  assert.equal(roP5LockPickProcDone(g), true);
});

test('host fail entry writes scrB 39 and fires it after the outro', () => {
  const g = toPlay(liveGame());
  failRoP5LockPick(g, ROP5_LOCKPICK_STATE.FAIL_B);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.FAIL_B);
  assert.equal(g.resultScript, 39); // [0x110]=[0x10c] @0x164fd2
  stepRoP5LockPick(g, {});
  stepRoP5LockPick(g, {});
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10);
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.fired, null);
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 39);
  assert.equal(g.done, true);
});

test('ChangeState same-state is a no-op and result survives (@0x164ea6)', () => {
  const g = toPlay(liveGame());
  roP5LockPickChangeState(g, ROP5_LOCKPICK_STATE.PLAY);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY);
  assert.equal(g.resultScript, null);
});

test('missing host art is named, never guessed', () => {
  const g = createRoP5LockPick(
    { rowIndex: 0, successScript: 38, failScript: 39 },
    { row: ROW, rowCount: 4 },
  );
  assert.ok(g.refusals.some((r) => r.includes('pick-frame')));
  assert.ok(g.refusals.some((r) => r.includes('endbox')));
  toPlay(g);
  stepRoP5LockPick(g, { press: [1, 1], pointer: [999, 1] });
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY); // no verdict from absent art
  assert.equal(g.fired, null);
});
});
