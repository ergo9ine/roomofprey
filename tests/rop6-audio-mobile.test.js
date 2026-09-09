/** RoP6 (회색도시 2) [p6-AUA] the phone player HEARS the game: the sound controller's device rules and the phone audio
 *  host, proved on shipped bytes. Every device rule is read on the THEATER guest (libmyst2.theater.5579f076.arm32, the
 *  build the device runs; PT_LOAD-mapped reads via Tat) and pinned by its bytes; the controller runs over the staged
 *  xlsx/script/gameui containers; the host (src/game/rop6/audiohost.js) runs over a recording document/window.
 *  Record: .analysis/rop6/audit/AUA1-audio-apply.md. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_BUSES, ROP6_VOLUME_DEFAULTS, rop6ChannelOk, rop6MixVol, rop6ElementVolume, rop6SoundAction,
  rop6LinkedUiSounds, rop6TheaterSoundAction, rop6QteTouchSeId, createRoP6AudioController,
} from '../src/game/rop6/audio.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { decodeRoP6File } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { createRoP6Boot, createRoP6TitleHosts, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6Stepper, ROP6_FRAME_PERIOD_MS } from '../src/game/rop6/stepper.js';
import { createRoP6AudioHost, rop6AudioChannelOf, ROP6_AUDIO_CHANNEL_IDS, ROP6_SILENT_WAV } from '../src/game/rop6/audiohost.js';
import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { createRoP6OptionScreen, ROP6_OPTION_BUTTONS, ROP6_OPTION_TABS } from '../src/ui/rop6/options.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs/xlsx.png/container.bin'))));
const AUDIO_FILES = new Set(fs.readdirSync(path.join(A6, 'audio')));
const hex = (b) => b.toString('hex');
// THEATER blob: VA != file offset, reads go through the PT_LOAD map.
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TSEGS = (() => {
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const segs = [];
  for (let i = 0; i < dv.getUint16(0x2c, true); i += 1) {
    const o = phoff + i * dv.getUint16(0x2a, true);
    if (dv.getUint32(o, true) === 1) segs.push([dv.getUint32(o + 0x8, true), dv.getUint32(o + 0x10, true), dv.getUint32(o + 0x4, true)]);
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const [v, m, o] of TSEGS) if (va >= v && va + n <= v + m) return Buffer.from(TBIN.subarray(o + (va - v), o + (va - v) + n));
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};

/** Recording channel elements (key = the controller's bus:slot key). */
function recorder() {
  const byKey = new Map();
  const log = [];
  const factory = ({ key }) => {
    const el = {
      key, src: '', loop: false, volume: 1, playing: false, plays: 0, pauses: 0, vols: [],
      play() { this.playing = true; this.plays += 1; log.push(`${key}:play`); },
      pause() { this.playing = false; this.pauses += 1; log.push(`${key}:pause`); },
    };
    const proxy = new Proxy(el, { set(t, p, v) { if (p === 'volume') t.vols.push(v); t[p] = v; return true; } });
    byKey.set(key, proxy);
    return proxy;
  };
  return { byKey, log, factory };
}
const seeded = (rec, vols = ROP6_VOLUME_DEFAULTS) => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec ? rec.factory : null });
  ctl.initFirstVolValue(vols);
  return ctl;
};
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------------------------------------------------------------
// gates
test('AUA gates: BGM{0} FX{0,1,2} VOICE{0,1} — the THEATER IsNotUseChannel + the inline FX gate, in both executors', () => {
  assert.deepEqual(ROP6_BUSES.map((b) => b.slots), [1, 3, 2]);
  const ok = [];
  for (let bus = 0; bus < 3; bus += 1) for (let slot = 0; slot < 4; slot += 1) if (rop6ChannelOk(bus, slot)) ok.push(`${bus}:${slot}`);
  assert.deepEqual(ok, ['0:0', '1:0', '1:1', '1:2', '2:0', '2:1']);
  assert.equal(hex(Tat(0x18dabc, 20)), 'a1f10200414241eb0001012ad4bf002001f00100', 'IsNotUseChannel second term = bus==2 && slot>1 @T 0x18dabc-0x18dacc');
  assert.equal(hex(Tat(0x18e5fa, 14)), '022ad4bf00230cf00103002b35d1', 'EvtPlaySound: cmp slot,#2 / ite le — FX slot>2 refused @T 0x18e5fa-0x18e606');
  const ctl = seeded(recorder());
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 2, id: 346, target: 100, loop: 1, frames: 0 }).op, 'play', 'FX slot 2 plays (78 shipped commands)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 3, id: 423, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'FX slot 3 refused (1 shipped command)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 2, id: 578, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'VOICE slot 2 refused');
  assert.equal(ctl.chPlaySound(2, 2, 578, 1).op, 'play-silent', 'the host verb refuses VOICE slot 2 by name');
});

// ---------------------------------------------------------------------------------------------------------------------
// mix + InitFirstVolValue + device defaults
test('AUA mix: real = trunc(s8 opt * vol / 100), element = real/100 clamped; InitFirstVolValue seeds slot 0 of each bus (THEATER bytes)', () => {
  assert.equal(rop6MixVol(50, 50), 25);
  assert.equal(rop6MixVol(60, 100), 60);
  assert.equal(rop6MixVol(-56, 100), -56, 's8 option byte (corrupt save)');
  assert.equal(rop6ElementVolume(127), 1, 'an element throws IndexSizeError above 1: clamp (the bridge caps at 1.0f)');
  assert.equal(rop6ElementVolume(-56), 0);
  // InitFirstVolValue T @0x18e914: movw r2,#0x29e2 (BGM byte) @0x18e91a, bl ChSetVol @0x18e92e, movw r3,#0x29e3 @0x18e934,
  // ldrsb.w r2,[r3,#0x1e4] (GS+0x32800+0x1e4 = VOICE byte) @0x18e952 — three ChSetVol(bus, opt, SLOT 0)
  assert.equal(hex(Tat(0x18e91a, 4)), '42f6e212');
  assert.equal(hex(Tat(0x18e92e, 4)), 'fff77ffa');
  assert.equal(hex(Tat(0x18e934, 4)), '42f6e313');
  assert.equal(hex(Tat(0x18e952, 4)), '93f9e421');
  // InitBgmFxVoice T @0x18dd00 (ctor): stored vol 0 (`str r0,[r7,#4]!` @0x18dd42) and id -1 (@0x18dd48) for BGM0, FX0..2, VOICE0
  assert.equal(hex(Tat(0x18dd42, 4)), '47f8040f');
  assert.equal(hex(Tat(0x18dd48, 4)), 'a3f88810');
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.deepEqual(ctl.channelState().map((b) => b.map((c) => c.vol)), [[0], [0, 0, 0], [0, 0]], 'the ctor zeroes every stored vol');
  const opts = ctl.initFirstVolValue(ROP6_VOLUME_DEFAULTS);
  assert.deepEqual(opts, { bgm: 50, eff: 60, voice: 100 }, 'device defaults (SetOptDefVal SET_07 50/60/100)');
  assert.deepEqual(ctl.channelState().map((b) => b.map((c) => c.vol)), [[50], [60, 0, 0], [100, 0]], 'slot 0 of each bus only — FX 1/2 keep the ctor 0');
});

test('AUA levels at the device defaults: title/hub BGM 0.25, script BGM 0.5, SE 0.6, ambience 60 -> 0.36, voice 1.0, ducked BGM 0.35', () => {
  const rec = recorder();
  const ctl = seeded(rec);
  // TitleMenu::__Init / MainMenuState::__CreateNextMenu: ChSetVol(0, opt, 0) + ChPlaySound(0, id, 0, -1)
  ctl.chSetVol(0, 0, ctl.getBusOption(0));
  ctl.chPlaySound(0, 0, 471, -1);
  assert.equal(rec.byKey.get('bgm').volume, 0.25, 'mix(50, 50)');
  ctl.execute(rop6SoundAction(93, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0xd8, 0x01, 0xff, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0]))); // op93 472, target 100
  assert.equal(rec.byKey.get('bgm').volume, 0.5, 'op93 target 100 at opt 50');
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 1 });
  assert.equal(rec.byKey.get('1:1').volume, 0.6, 'SE target 100 at EFF 60');
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 27, target: 60, loop: -1, frames: 1 });
  assert.equal(rec.byKey.get('1:0').volume, 0.36, 'ambience target 60 at EFF 60');
  ctl.chPlaySound(2, 0, 1361, 1); // a dialogue voice: no volume leg, the STORED voice vol (100) is programmed
  assert.equal(rec.byKey.get('2:0').volume, 1);
  assert.equal(rec.byKey.get('bgm').volume, 0.35, 'duck: trunc(100*70/100) = 70 -> mix(50, 70)');
});

// ---------------------------------------------------------------------------------------------------------------------
// duck latch + release gate
test('AUA duck: SetBgmVolDown latches before the voice starts; SetBgmOriginVol releases only with FX slot 1 idle and IsPlayingVoice clear', () => {
  // ChPlaySound: cmp r6,#2 @T 0x18e378 -> bl SetBgmVolDown @T 0x18e418 (BEFORE playSoundImpl), latch store `str r5,[r4,#0x3c]` @T 0x18e2ee
  assert.equal(hex(Tat(0x18e378, 2)), '022e');
  assert.equal(hex(Tat(0x18e418, 4)), 'fff744ff');
  assert.equal(hex(Tat(0x18e2ee, 2)), 'e563');
  // SetBgmOriginVol @T 0x18e014: ldrb [+0xfc] (FX slot 1 playing) / ldrb [+0xfe] (IsPlayingVoice) gates, latch := -1 @0x18e030-0x18e034
  assert.equal(hex(Tat(0x18e014, 4)), '90f8fc30');
  assert.equal(hex(Tat(0x18e01e, 4)), '90f8fe10');
  assert.equal(hex(Tat(0x18e030, 4)) + hex(Tat(0x18e034, 2)), '4ff0ff33e363');
  // ChFreeWithObject: FX slot 1 end tail-calls SetBgmOriginVol (cmp r7,#1 @T 0x18e08e, b.w @T 0x18e0a0); ChStopSound VOICE tail @T 0x18e1c4
  assert.equal(hex(Tat(0x18e08e, 2)), '012f');
  assert.equal(hex(Tat(0x18e0a0, 4)), 'fff7b8bf');
  assert.equal(hex(Tat(0x18e1c4, 4)), 'fff726bf');
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.volume, 0.5);
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 0 });
  const n0 = ctl.callsOf().length;
  ctl.chPlaySound(2, 0, 1361, 1);
  const seg = ctl.callsOf().slice(n0).map((c) => c.op);
  assert.deepEqual(seg, ['duck', 'play'], 'the duck precedes the voice play (device order)');
  assert.equal(bgm.volume, 0.35);
  assert.equal(ctl.isPlayingVoice(), true);
  ctl.channelEnded(2, 0); // the voice ends first while FX slot 1 still plays
  assert.equal(bgm.volume, 0.35, '[+0xfc] gate: FX slot 1 playing holds the duck');
  assert.equal(ctl.callsOf().at(-1).op, 'unduck-skipped');
  ctl.channelEnded(1, 1); // FX slot 1 ends: ChFreeWithObject tail -> SetBgmOriginVol releases
  assert.equal(bgm.volume, 0.5, 'released to the latched vol');
  // IsPlayingVoice gate: an SE ending while the slot-0 voice plays keeps the duck
  ctl.chPlaySound(2, 0, 1362, 1);
  assert.equal(bgm.volume, 0.35);
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 0 });
  ctl.channelEnded(1, 1);
  assert.equal(bgm.volume, 0.35, '[+0xfe] gate: the voice still plays');
  ctl.stopChannel(2, 0); // skip's ChStopSound(2,0): the VOICE tail releases
  assert.equal(bgm.volume, 0.5);
  assert.equal(ctl.isPlayingVoice(), false);
});

test('AUA duck quirks kept: the latch survives a BGM change; a slot-1 voice end clears IsPlayingVoice; ChStopAll releases through its VOICE stop', () => {
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  ctl.chPlaySound(2, 0, 1361, 1); // latch 100, BGM stored 70
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 489, target: 60, loop: -1, frames: 0 }); // a new track while ducked
  assert.equal(bgm.volume, 0.3, 'the new track starts at its own target (mix(50, 60))');
  ctl.channelEnded(2, 0);
  assert.equal(bgm.volume, 0.5, 'the release restores the OLD latch (100) over the new track — device-true (latch only written by InitBgmFxVoice / SetBgmVolDown / SetBgmOriginVol)');
  ctl.chPlaySound(2, 0, 1361, 1);
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 1, id: 578, target: 100, loop: 1, frames: 0 });
  ctl.channelEnded(2, 1); // ChFreeSound(2, any slot) clears [+0xfe] (@T 0x18dc48-0x18dc4e) -> the duck releases although slot 0 still plays
  assert.equal(ctl.isPlayingVoice(), false);
  assert.equal(bgm.volume, 0.5);
  ctl.chPlaySound(2, 0, 1362, 1);
  assert.equal(bgm.volume, 0.35);
  ctl.stopAll(); // IngameMain::StartGame -> ChStopAll @T 0x1c8e6a
  assert.equal(bgm.volume, 0.5, 'ChStopAll: FX stops clear [+0xfc], the VOICE0 stop releases');
  assert.ok(ctl.channelState().every((b) => b.every((c) => c.id === -1)));
});

// ---------------------------------------------------------------------------------------------------------------------
// fades + retrigger in guest ticks
test('AUA fades: EvtChangeVol ramps step once per ProcSound tick (IngameMain::Run calls ProcSound() last @T 0x1c776e)', () => {
  assert.equal(hex(Tat(0x1c776e, 4)), 'c6f7fdfe', 'bl ProcSound() @T 0x1c776e, the last call of IngameMain::Run');
  assert.equal(hex(Tat(0x18e48e, 4)), 'b8f1010f', 'cmp r8,#1 @T 0x18e48e: the last frame snaps to the target');
  const rec = recorder();
  const ctl = seeded(rec, { bgm: 100, eff: 100, voice: 100 });
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  // |diff| >= frames: step trunc(diff/frames) every tick
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 0, frames: 30 });
  assert.equal(bgm.volume, 1, 'nothing moves before the first tick');
  const seen = [];
  for (let i = 0; i < 30; i += 1) { ctl.tick(); seen.push(Math.round(bgm.volume * 100)); }
  assert.deepEqual(seen.slice(0, 4), [97, 94, 91, 88], 'step trunc(-100/30) = -3 per guest tick');
  assert.equal(seen[28], 13);
  assert.equal(seen[29], 0, 'the 30th tick snaps to the target');
  ctl.tick();
  assert.equal(bgm.volume, 0, 'the ramp is done');
  // |diff| < frames: +-1 every trunc(frames/|diff|) ticks
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 3, frames: 12 });
  const slow = [];
  for (let i = 0; i < 12; i += 1) { ctl.tick(); slow.push(Math.round(bgm.volume * 100)); }
  assert.deepEqual(slow, [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3], '+1 when left % 4 == 0, snap on the last');
  // equal target: skipped (nothing armed); frames <= 1: immediate
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 3, frames: 10 });
  ctl.tick();
  assert.equal(Math.round(bgm.volume * 100), 3);
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 80, frames: 1 });
  assert.equal(bgm.volume, 0.8);
});

test('AUA fades follow the stepped 30 fps guest tick, not the display refresh (60 / 120 / 144 Hz rAF)', () => {
  const at = (hz, wallMs) => {
    const rec = recorder();
    const ctl = seeded(rec, { bgm: 100, eff: 100, voice: 100 });
    ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
    ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 0, frames: 30 });
    const stepper = createRoP6Stepper();
    let ticks = 0;
    for (let f = 0; (f * 1000) / hz <= wallMs; f += 1) { const n = stepper.step((f * 1000) / hz); for (let i = 0; i < n; i += 1) { ctl.tick(); ticks += 1; } }
    return { ticks, vol: Math.round(rec.byKey.get('bgm').volume * 100) };
  };
  const half = [60, 120, 144].map((hz) => at(hz, 500));
  assert.ok(half.every((r) => r.ticks === half[0].ticks), `same guest ticks at every refresh: ${JSON.stringify(half)}`);
  assert.equal(half[0].ticks, Math.floor(500 / ROP6_FRAME_PERIOD_MS) + 1, 'one tick per 33 ms period (+ the anchor tick)');
  assert.ok(half.every((r) => r.vol === 100 - 3 * r.ticks), `the 30-frame fade is mid-way at 0.5 s whatever the refresh: ${JSON.stringify(half)}`);
  const full = [60, 144].map((hz) => at(hz, 1000));
  assert.ok(full.every((r) => r.vol === 0), 'done after ~1 s (30 guest ticks)');
});

test('AUA periodic retrigger: op95 loop 0xFF with period P plays once, then ChPlaySound re-fires every P+1 guest ticks after the clip ends', () => {
  // op95 operand fetch @T 0x199c7c (s16@12 -> period) / @T 0x199c8c (s16@14 -> frames)
  const a = new Uint8Array(24);
  a.set([0xa9, 0x01, 1, 0xff, 10, 0, 1, 0, 100], 8); // id 425 (0x1a9), slot 1, loop 0xFF, period 10, frames 1, target 100
  const act = rop6SoundAction(95, a);
  assert.deepEqual([act.id, act.slot, act.loop, act.period, act.frames, act.target], [425, 1, -1, 10, 1, 100]);
  const rec = recorder();
  const ctl = seeded(rec);
  const p = ctl.execute(act);
  assert.equal(p.loop, false, 'the retrigger leg plays ONE-SHOT (loop 1 @T 0x18e6ca-0x18e6de)');
  const el = rec.byKey.get('1:1');
  for (let i = 0; i < 20; i += 1) ctl.tick();
  assert.equal(el.plays, 1, 'no replay while the clip still plays ([+0xfb] set)');
  ctl.channelEnded(1, 1); // the clip ended: ChFreeWithObject keeps the FX id cell
  let replayAt = -1;
  for (let i = 1; i <= 30 && replayAt < 0; i += 1) { ctl.tick(); if (el.plays === 2) replayAt = i; }
  assert.equal(replayAt, 11, 'counter 0..10 then ChPlaySound(1, id, slot, 1) on the 11th tick (@T 0x18e504-0x18e564)');
  ctl.stopChannel(1, 1); // ChStopSound clears the loop flag [+0xf8] (@T 0x18e1d2)
  for (let i = 0; i < 30; i += 1) ctl.tick();
  assert.equal(el.plays, 2, 'a stopped channel never retriggers');
});

// ---------------------------------------------------------------------------------------------------------------------
// option volume mapping
test('AUA option volumes: out of game the setters store the byte (BGM/VOICE slot 0, EFF slots 0..2); in game the stored vols are kept', () => {
  // SetBGSndVol @T 0x1a3ef4: bl IngameMain::GetInstance @T 0x1a3f02; out of game ldrsb r2 (the byte) @T 0x1a3f1e -> ChSetVol(0, byte, 0)
  assert.equal(hex(Tat(0x1a3f02, 4)), '24f09bfb');
  assert.equal(hex(Tat(0x1a3f1e, 2)), '2a57');
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.chSetVol(0, 0, 50);
  ctl.chPlaySound(0, 0, 472, -1);
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.volume, 0.25);
  ctl.setVolumes({ bgm: 80 }, { inGame: false }); // the hub options screen
  assert.equal(bgm.volume, 0.64, 'hub: stored := 80, mix(80, 80)');
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 489, target: 100, loop: -1, frames: 0 });
  assert.equal(bgm.volume, 0.8);
  ctl.setVolumes({ bgm: 40 }, { inGame: true }); // the in-game options screen
  assert.equal(bgm.volume, 0.4, 'in game: ChApplyOptionValueInGame keeps stored 100, mix(40, 100)');
  ctl.setVolumes({ bgm: 127 }, { inGame: true });
  assert.equal(bgm.volume, 1, 'a corrupt s8 byte above 100 clamps at the element (never IndexSizeError)');
  const fresh = seeded(recorder());
  fresh.setVolumes({ eff: 30, voice: 70 }, { inGame: false });
  assert.deepEqual(fresh.channelState()[1].map((c) => c.vol), [30, 30, 30], 'SetEffSndVol out of game loops FX slots 0..2 (@T 0x1a3f72-0x1a3f86)');
  assert.deepEqual(fresh.channelState()[2].map((c) => c.vol), [70, 0], 'SetVoiceSndVol out of game: slot 0 only (@T 0x1a3fb8-0x1a3fca)');
});

// ---------------------------------------------------------------------------------------------------------------------
// UI sounds
test('AUA UI sounds: the generic linked sprite-group sound (hub twins) and the center popup show aliasing VOICE slot 0', () => {
  // cflUiElement::__ChangeLinkedSpriteGroupState_byInput: movs r1,#5 + bl ChangeState @T 0x246f64; ChangeState(5) -> PlayUISoundFx @T 0x246d06;
  // cflUiSpriteGroup::Construct memcpy of the record's 0x30 bytes @T 0x247034
  assert.equal(hex(Tat(0x246f64, 4)), '0521fff7');
  assert.equal(hex(Tat(0x246d06, 4)), '47f735fd');
  assert.equal(hex(Tat(0x247034, 4)), '01f7f2e9');
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers/gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const files = new Map();
  const walk = (l) => { for (const e of l) { if (e.file) files.set(e.path, e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const info = decodeFttEntry(bytes, files.get('/0'), { name: 'gameui.png' }).data;
  const formOf = (idx) => { const b = decodeFttEntry(bytes, files.get(`/1/${idx}`), { name: 'gameui.png' }).data; return { form: parseRoP6Form(b, { formIndex: idx }), b }; };
  const hub = formOf(24);
  const m = rop6LinkedUiSounds(hub.form, hub.b, info);
  assert.equal(m.get('m_pnlTouch_EpisodeSelectBtn'), 'main_menu_episode_btn');
  assert.equal(m.get('m_pnlTouch_OptionBtn'), 'main_menu_option_btn');
  assert.equal(m.get('m_pnlTouch_MistTheaterBtn'), 'main_menu_theater_btn');
  const sr = formOf(30);
  assert.equal(rop6LinkedUiSounds(sr.form, sr.b, info).get('m_pnlTouch_DecisionBtn'), 'screenrate_menu_decision_btn');
  const rec = recorder();
  const ctl = seeded(rec, { bgm: 50, eff: 60, voice: 50 });
  const play = ctl.playUISound(m.get('m_pnlTouch_EpisodeSelectBtn'));
  assert.deepEqual([play.op, play.id, play.slot], ['ui-play', 450, 2], 'SET_03 main_menu_episode_btn = s450 on FX slot 2');
  assert.equal(rec.byKey.get('1:2').volume, 0.6);
  // CommonPop::SetPopupValue tail PlayUISoundFx("popup_center_show") @T 0x1e0366: id -1 slot 3 — silent, but ChSetVol(1,100,3) has no
  // gate (ChSetVol @T 0x18de30-0x18de76) and lands on cell 3*1+3 = VOICE slot 0, programmed with the FX option
  ctl.chPlaySound(2, 0, 1361, 1);
  const voice = rec.byKey.get('2:0');
  assert.equal(voice.volume, 0.25, 'voice: mix(VOICE 50, stored 50)');
  const show = ctl.playUISound('popup_center_show');
  assert.equal(show.op, 'ui-silent');
  assert.equal(voice.volume, 0.6, 'the playing voice is re-programmed with mix(FX 60, 100)');
  assert.equal(ctl.channelState()[2][0].vol, 100, 'VOICE slot 0 stored vol := 100');
});

test('AUA UI sounds (O-11): every wired screen twin resolves its linked group; every direct name resolves its SET_03 row; silent twins stay silent', () => {
  // --- byte pins: the direct call sites (each ldr-literal + add was verified by whole-segment scan to
  // materialize its claimed string; the PlayUISoundFx BL follows the standard 8-byte shape) ---
  // inven [+0x476]==0 gate: ldrsb.w r3,[r4,#0x476] @T 0x1aa502; cmp r3,#0 @T 0x1aa506; bl @T 0x1aa516
  assert.equal(hex(Tat(0x1aa502, 4)), '94f97634');
  assert.equal(hex(Tat(0x1aa506, 4)), '002b7ff4');
  assert.equal(hex(Tat(0x1aa516, 4)), 'e4f72df9');
  // backbtn (BackButtonProcManager::ProcBackButton, dynsym — refused: the hardware key has no web tap site)
  assert.equal(hex(Tat(0x1a6074, 4)), 'e8f77efb');
  // talent press (Talent::SelectTrueLieBut): ldr @T 0x1ac246
  assert.equal(hex(Tat(0x1ac246, 8)), '14497b441b687944');
  // keypad keys: number/back/enter @T 0x1fef3a/0x1ff004/0x1ff1ae; passDecode @T 0x1fd570/0x1fd5aa/0x1fd594
  assert.equal(hex(Tat(0x1fef3a, 8)), '13497b441b687944');
  assert.equal(hex(Tat(0x1ff004, 8)), '09497b441b687944');
  assert.equal(hex(Tat(0x1ff1ae, 8)), '1c497b441b687944');
  assert.equal(hex(Tat(0x1fd570, 8)), '1549e35879441868');
  assert.equal(hex(Tat(0x1fd5aa, 8)), '0949e35879441868');
  assert.equal(hex(Tat(0x1fd594, 8)), '0d49e35879441868');
  // terminal states: dial success/fail, pass success/fail, lockpick success
  assert.equal(hex(Tat(0x1faefc, 8)), '1b497b441b687944');
  assert.equal(hex(Tat(0x1faf36, 8)), '0f497b441b687944');
  assert.equal(hex(Tat(0x1fcd20, 8)), '2f49f35879441868');
  assert.equal(hex(Tat(0x1fcd64, 8)), '1f49f35879441868');
  assert.equal(hex(Tat(0x1f6b6c, 8)), '3749c4f830317944');
  // terminal states (AUA3 M1): keypad success/fail + roll/scratch/jigsaw success — the ldr windows and
  // the PlayUISoundFx BL encodings (targets decoded to 0x18e774 in the M2 test's blTargetsIn sanity leg)
  assert.equal(hex(Tat(0x1ff0ce, 8)), '254900227b441b68');
  assert.equal(hex(Tat(0x1ff11e, 8)), '134900227b441b68');
  assert.equal(hex(Tat(0x1fe10e, 8)), '144900227b441b68');
  assert.equal(hex(Tat(0x1f9752, 8)), '104900227b441b68');
  assert.equal(hex(Tat(0x1f548c, 8)), '0e497b441b68a0f8');
  assert.equal(hex(Tat(0x1ff0de, 4)), '8ff749fb');
  assert.equal(hex(Tat(0x1ff12e, 4)), '8ff721fb');
  assert.equal(hex(Tat(0x1fe11e, 4)), '90f729fb');
  assert.equal(hex(Tat(0x1f9762, 4)), '95f707f8');
  assert.equal(hex(Tat(0x1f54a0, 4)), '99f768f9');
  // dial commit-match (AUA4 MF1): ldr r1,[pc] @T 0x1fb0ee + add r1,pc @T 0x1fb0f2 feeding the tail b.w
  // @T 0x1fb0fa (its target decodes to 0x18e774 in the M1/M2 test below); wheels-remain blt @T 0x1fb02a
  assert.equal(hex(Tat(0x1fb0ee, 8)), '0a49f35879441868');
  assert.equal(hex(Tat(0x1fb0fa, 4)), '93f73bbb');
  assert.equal(hex(Tat(0x1fb02a, 2)), '4adb');
  // collection tab/mode (BLs @T 0x1bb7b4/0x1bb930), title tap (BL @T 0x1cf37a), ExtraPop show (BL @T 0x1e0cd6)
  assert.equal(hex(Tat(0x1bb7aa, 8)), '05497b441b687944');
  assert.equal(hex(Tat(0x1bb926, 8)), '05497b441b687944');
  assert.equal(hex(Tat(0x1cf370, 8)), '09497b441b687944');
  assert.equal(hex(Tat(0x1e0cce, 8)), '7a49e35879441868');
  // --- linked maps over the staged gameui container ---
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers/gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const files = new Map();
  const walk = (l) => { for (const e of l) { if (e.file) files.set(e.path, e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const info = decodeFttEntry(bytes, files.get('/0'), { name: 'gameui.png' }).data;
  const linked = (idx) => {
    const b = decodeFttEntry(bytes, files.get(`/1/${idx}`), { name: 'gameui.png' }).data;
    return rop6LinkedUiSounds(parseRoP6Form(b, { formIndex: idx }), b, info);
  };
  // form 22 (options): rows, default, mainmenu, cancel, copy, CS, withdraw, Set — List3/tabs/inputs unlinked
  const o22 = linked(21);
  assert.equal(o22.get('m_pnlTouch_GameOp_List0_LBtn'), 'option_menu_ingame_vib_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List1_RBtn'), 'option_menu_ingame_msg_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List2_LBtn'), 'option_menu_ingame_screen_btn');
  assert.equal(o22.get('m_pnlTouch_SoundOp_List0_RBtn'), 'option_menu_sound_bgm_btn');
  assert.equal(o22.get('m_pnlTouch_SoundOp_List2_LBtn'), 'option_menu_sound_voice_btn');
  assert.equal(o22.get('m_pnlTouch_DefaultBtn'), 'option_menu_default_set_btn');
  assert.equal(o22.get('m_pnlTouch_MainMenuBtn'), 'option_menu_main_menu_btn');
  assert.equal(o22.get('m_pnlTouch_CancelBtn'), 'option_menu_close_btn');
  assert.equal(o22.get('m_pnlTouchUserID_CopyBtn'), 'option_menu_account_id_copy_btn');
  assert.equal(o22.get('m_pnlTouch_Account_ID_CopyBtn'), 'option_menu_account_id_copy_btn');
  assert.equal(o22.get('m_pnlTouch_NetworkOp_CSBtn'), 'option_menu_network_cs_btn');
  assert.equal(o22.get('m_pnlTouch_NetworkOp_WithdrawBtn'), 'option_menu_network_drapout_btn');
  assert.equal(o22.get('m_pnlTouch_Account_SetBtn'), 'option_menu_account_set_btn');
  assert.equal(o22.get('m_pnlTouch_CollaboBtn'), 'option_menu_collabo_mv_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List3_LBtn'), undefined);
  assert.equal(o22.get('m_pnlTouch_TabBtn0'), undefined);
  assert.equal(o22.get('m_pnlTouch_Account_Mail_InputBtn'), undefined);
  // form 19 (summary): scroll + cancel; bookmarks unlinked (tab taps are device-silent)
  const s19 = linked(18);
  assert.equal(s19.get('m_pnlTouch_ScrollPrevBtn'), 'summary_menu_scroll_btn');
  assert.equal(s19.get('m_pnlTouch_ScrollNextBtn'), 'summary_menu_scroll_btn');
  assert.equal(s19.get('m_pnlTouch_CancelBtn'), 'summary_menu_close_btn');
  assert.equal(s19.get('m_pnlTouch_BookmarkBtn0'), undefined);
  // form 20 (costume): arrows/default/cashshop/scroll/cancel; tabs/character/areas unlinked
  const c20 = linked(19);
  assert.equal(c20.get('m_pnlTouch_Costume_Head_LeftBtn'), 'character_menu_costume_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_Body_RightBtn'), 'character_menu_costume_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_DefaultBtn'), 'character_menu_costume_default_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_CashShopBtn'), 'character_menu_costume_cashshop_btn');
  assert.equal(c20.get('m_pnlTouch_CharacterList_LeftBtn'), 'character_menu_bottom_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_CancelBtn'), 'character_menu_close_btn');
  assert.equal(c20.get('m_pnlTouch_CostumeTabBtn'), undefined);
  assert.equal(c20.get('m_pnlTouch_CharacterBtn'), undefined);
  // form 21 (collection): cancel only — tabs/modes/rows sound direct or not at all
  const c21 = linked(20);
  assert.equal(c21.get('m_pnlTouch_CancelBtn'), 'collection_menu_close_btn');
  assert.equal(c21.get('m_pnlTouch_TabBtn0'), undefined);
  assert.equal(c21.get('m_pnlTouch_SoundBtn'), undefined);
  assert.equal(c21.get('m_pnlTouch_ArtSoundFile_PlayBtn'), undefined);
  // form 30 (shop): buy/link/cashbuy/close; slots/banner unlinked (slots play shop_menu_item_slot direct)
  const s30 = linked(29);
  assert.equal(s30.get('m_pnlTouch_BuyBtn'), 'shop_menu_buy_btn');
  assert.equal(s30.get('m_pnlTouch_LinkBtn'), 'shop_menu_link_btn');
  assert.equal(s30.get('m_pnlCashBuyBtn'), 'shop_menu_cashshop_btn');
  assert.equal(s30.get('m_pnlTouch_CloseBtn'), 'shop_menu_close_btn');
  assert.equal(s30.get('m_pnlTouch_Slot0'), undefined);
  // form 26 (cashshop): all eleven twins linked
  const c26 = linked(25);
  assert.equal(c26.size, 11);
  assert.equal(c26.get('m_pnlTouch_Slot0_BuyBtn'), 'cash_shop_slot_btn');
  assert.equal(c26.get('m_pnlTouch_CouponBtn'), 'cash_shop_coupon_btn');
  assert.equal(c26.get('m_pnlTouch_HelpBtn'), 'cash_shop_help_btn');
  assert.equal(c26.get('m_pnlTouch_CloseBtn'), 'cash_shop_close_btn');
  // form 27 (postbox): close + receive-all; the single receive twin is unlinked (no direct call derived)
  const p27 = linked(26);
  assert.equal(p27.get('m_pnlTouch_CloseBtn'), 'postbox_close_btn');
  assert.equal(p27.get('m_pnlTouch_ReceiveAllBtn'), 'postbox_receive_all_btn');
  assert.equal(p27.get('m_pnlTouch_ListItem_ReceiveBtn'), undefined);
  // minigame cancels: jigsaw/scratch/keypad/roll/dial; lockpick (form 8) binds no twins at all
  assert.equal(linked(8).get('m_pnlTouch_CancelBtn'), 'minigame_jigsaw_close_btn');
  assert.equal(linked(9).get('m_pnlTouch_CancelBtn'), 'minigame_scratch_close_btn');
  assert.equal(linked(10).get('m_pnlTouch_CancelBtn'), 'minigame_keypad_close_btn');
  assert.equal(linked(10).get('m_pnlTouch_Key1'), undefined);
  assert.equal(linked(11).get('m_pnlTouch_CancelBtn'), 'minigame_rolllock_close_btn');
  assert.equal(linked(12).get('m_pnlTouch_CancelBtn'), 'minigame_diallock_close_btn');
  assert.equal(linked(7).size, 0);
  // theater: every form 43-56 carries linked groups (spot: form 44 cancel + slotbuy)
  for (let idx = 42; idx <= 55; idx += 1) assert.ok(linked(idx).size > 0, `theater form ${idx + 1} has linked twins`);
  assert.equal(linked(43).get('m_pnlTopBar_Touch_CancelBtn'), 'theater_cancel_common');
  assert.equal(linked(43).get('m_pnlTouch_SlotBuyBtn'), 'theater_decision_common');
  // form 39 (AccountRegister): twins exist but the screen is refused (server-fed) — no port tap site
  assert.equal(linked(38).get('m_pnlTouch_CloseBtn'), 'option_menu_close_btn');
  // form 28 (episode entries): the twins sit at negative design coords in this build (unreachable by a real
  // canvas tap) but resolve their linked groups for the shell verb path
  const e28 = linked(27);
  assert.equal(e28.get('m_pnlTouch_NewStartBtn'), 'episode_menu_start_btn');
  assert.equal(e28.get('m_pnlTouch_ContinueBtn'), 'episode_menu_continue_btn');
  // --- every direct name resolves to its played row (id, FX slot 2) ---
  const ctl = seeded(null);
  const ui = (name) => { const r = ctl.playUISound(name); return [r.op, r.id, r.slot]; };
  const rows = [
    ['shop_menu_item_slot', 446], ['collection_menu_tab_btn', 445], ['collection_menu_mode_btn', 445],
    ['screenrate_menu_oriscreen_btn', 446], ['screenrate_menu_fullscreen_btn', 446], ['option_menu_tab_btn', 445],
    ['title_menu_screen_tap', 450], ['popup_up_show', 449], ['inven_press_cancel_btn', 457],
    ['talent_press_select_btn', 450], ['minigame_keypad_number_btn', 204], ['minigame_keypad_back_btn', 204],
    ['minigame_keypad_enter_btn', 204], ['minigame_passdecoder_number_btn', 204], ['minigame_passdecoder_back_btn', 204],
    ['minigame_passdecoder_enter_btn', 204], ['minigame_diallock_success', 87], ['minigame_diallock_fail', 88],
    ['minigame_diallock_dial_match', 148],
    ['minigame_passdecoder_success', 200], ['minigame_passdecoder_fail', 203], ['minigame_lockpick_success', 140],
    ['minigame_keypad_success', 200], ['minigame_keypad_fail', 203], ['minigame_rolllock_success', 87],
    ['minigame_scratch_success', 87], ['minigame_jigsaw_success', 87],
    ['backbtn_common', 457], ['talent_start_restart', 88], ['talent_start_success', 87],
    ['talent_start_talkstop', 94], ['talent_start_talkattack', 466], ['talent_stop_talk', 101],
  ];
  for (const [name, id] of rows) assert.deepEqual(ui(name), ['ui-play', id, 2], `SET_03 ${name} = s${id} on FX slot 2`);
  // --- options.js: refused intents carry the blob (Set @6584 sounds, the @6488/6520/6552 inputs stay silent) ---
  const opt = createRoP6OptionScreen({
    mode: 'standalone', option9: [1, 1, 0, 1, 50, 60, 100, 0, 0],
    strings: {
      tab: ['g', 's', 'n', 'a'], gameTitle: ['v', 'p', 's'], gameLabels: [['a', 'b'], ['a', 'b'], ['a', 'b']],
      soundTitle: ['b', 'e', 'v'], soundZero: 'off', accountTitle: ['i', 'm', 'p', 'r'],
      defaultGame: 'd', defaultSound: 'd', exit: 'e',
    },
  });
  const at = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
  const tab2 = ROP6_OPTION_TABS[2].rect;
  assert.equal(opt.tap(...at(tab2))[0].type, 'option-tab');
  const cs = opt.tap(...at(ROP6_OPTION_BUTTONS.cs))[0];
  assert.deepEqual([cs.type, cs.name, cs.blob], ['option-refused', 'option-cs-webview', 3604]);
  const tab3 = ROP6_OPTION_TABS[3].rect;
  assert.equal(opt.tap(...at(tab3))[0].type, 'option-tab');
  const set = opt.tap(...at(ROP6_OPTION_BUTTONS.accountSet))[0];
  assert.deepEqual([set.type, set.name, set.blob], ['option-refused', 'option-account-server', 6584]);
  const mail = opt.tap(...at(ROP6_OPTION_BUTTONS.accountMail))[0];
  assert.deepEqual([mail.type, mail.name, mail.blob], ['option-refused', 'option-account-server', 6488]);
  const copy = opt.tap(...at(ROP6_OPTION_BUTTONS.accountIdCopy))[0];
  assert.deepEqual([copy.type, copy.field], ['option-copy', 'account-id']);
});

test('AUA minigame terminals (M1/M2): a cancel quiets the terminal on every armed game; earned win/lose still sound', async () => {
  // --- byte proof: no cancel leg carries a PlayUISoundFx BL (decoded targets, not fingerprints) ---
  const blTargetsIn = (lo, hi) => {
    const out = [];
    for (let va = lo; va + 4 <= hi; va += 2) {
      const b = Tat(va, 4);
      const hw1 = b[0] | (b[1] << 8);
      const hw2 = b[2] | (b[3] << 8);
      if ((hw1 & 0xf800) !== 0xf000 || (hw2 & 0xd000) !== 0xd000) continue; // not a 32-bit BL (B.W / blx / mov.w excluded)
      const S = (hw1 >> 10) & 1;
      const I1 = (~(((hw2 >> 13) & 1) ^ S)) & 1;
      const I2 = (~(((hw2 >> 11) & 1) ^ S)) & 1;
      let imm = (S << 24) | (I1 << 23) | (I2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
      if (S) imm -= 0x2000000;
      out.push((va + 4 + imm) >>> 0);
    }
    return out;
  };
  assert.deepEqual(blTargetsIn(0x1ff0de, 0x1ff0e2), [0x18e774], 'the decoder resolves a known M1 BL to PlayUISoundFx');
  // dial commit-match (AUA4 MF1): the tail b.w @T 0x1fb0fa decodes to PlayUISoundFx with the same S:I1:I2
  // form; its ldr literal resolves to the dial_match string; the wheels-remain blt lands on @T 0x1fb0c2
  const bwTargetAt = (va) => {
    const b = Tat(va, 4);
    const hw1 = b[0] | (b[1] << 8);
    const hw2 = b[2] | (b[3] << 8);
    const S = (hw1 >> 10) & 1;
    const I1 = (~(((hw2 >> 13) & 1) ^ S)) & 1;
    const I2 = (~(((hw2 >> 11) & 1) ^ S)) & 1;
    let imm = (S << 24) | (I1 << 23) | (I2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
    if (S) imm -= 0x2000000;
    return (va + 4 + imm) >>> 0;
  };
  assert.equal(bwTargetAt(0x1fb0fa), 0x18e774, 'dial commit-match tail b.w @T 0x1fb0fa resolves to PlayUISoundFx');
  assert.equal((0x1fb0f2 + 4 + Tat(0x1fb118, 4).readUInt32LE(0)) >>> 0, 0x85c14c, 'commit-match ldr literal resolves to VA 0x85c14c');
  const matchStr = Tat(0x85c14c, 29);
  assert.equal(matchStr.subarray(0, 28).toString('latin1'), 'minigame_diallock_dial_match', 'VA 0x85c14c carries the dial_match string');
  assert.equal(matchStr[28], 0, 'the dial_match string is NUL-terminated');
  assert.equal(Tat(0x1fb02a, 2)[1] & 0xf, 0xb, 'the wheels-remain branch is a blt (cond LT)');
  assert.equal(0x1fb02a + 4 + Tat(0x1fb02a, 2)[0] * 2, 0x1fb0c2, 'blt @T 0x1fb02a lands on the @T 0x1fb0c2 leg');
  // [cancel-thunk movs VA, state, TBB VA, table len, table index, cancel-leg VA, leg end, the leg's only BLs]
  const cancelLegs = [
    ['dialLock', 0x1fb5d8, 4, 0x1fae7a, 5, 4, 0x1fae80, 0x1fae9a, [0x246c68]],
    ['keypad', 0x1ff178, 4, 0x1ff046, 5, 4, 0x1ff04c, 0x1ff074, [0x246c68]],
    ['rollNumber', 0x1fe390, 3, 0x1fe0be, 4, 3, 0x1fe0c2, 0x1fe0de, [0x246c68]],
    ['scratch', 0x1f97a0, 5, 0x1f9704, 5, 4, 0x1f970a, 0x1f9722, [0x246c68]], // TBB over r1-1
    ['jigsaw', 0x1f54d4, 4, 0x1f5432, 5, 4, 0x1f5438, 0x1f5450, [0x246c68]],
    ['passDecode', 0x1fcdf4, 5, 0x1fcc5e, 6, 5, 0x1fccc4, 0x1fcce8, [0x246c68, 0x246c68]],
  ];
  for (const [game, movVa, imm, tbbVa, tbbLen, idx, legVa, legEnd, bls] of cancelLegs) {
    assert.equal(hex(Tat(movVa, 2)), `0${imm}21`, `${game} cancel passes state ${imm}`);
    assert.equal(tbbVa + 2 * Tat(tbbVa, tbbLen)[idx], legVa, `${game} TBB sends state ${imm} to the cancel leg`);
    assert.deepEqual(blTargetsIn(legVa, legEnd), bls, `${game} cancel leg carries no success/fail BL`);
  }
  // (lockpick has no MiniGame_Lockpick cancel thunk in dynsym at all — its cancel is a non-action, pinned below.)
  // --- behavior: every armed game through the real loop (shipped blocks, MG-lane keys) ---
  const uiSince = (hosts, mark) => hosts.audio.callsOf().slice(mark).filter((c) => c.op === 'ui-play').map((c) => c.name);
  const park = (loop, block) => {
    assert.equal(loop.startBlock(block).status, 'running', `block ${block} runs`);
    for (let i = 0; i < 4000; i += 1) {
      const vs = loop.verdictState();
      if (vs.minigame && vs.minigame.game) {
        assert.equal(vs.minigame.refused, null, `block ${block} parks playable (${vs.minigame.game})`);
        return vs.minigame.game;
      }
      const r = loop.tick();
      const waits = r.waits || [];
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('choice')) loop.answerChoice(0);
      assert.ok(r.status !== 'done' && r.status !== 'refused', `block ${block} reaches its park (status ${r.status})`);
    }
    assert.fail(`block ${block} never parked a minigame`);
  };
  const releaseOf = (r) => (r.resolved || []).find((e) => e && e.kind === 'minigame') || null;
  const drainTicks = (loop, max = 150) => {
    for (let i = 0; i < max; i += 1) {
      const hit = releaseOf(loop.minigameInput('tick'));
      if (hit) return hit;
      if (loop.verdictState().minigame === null) return { kind: 'minigame', scp: null, refusal: 'released-unseen' };
    }
    return null;
  };
  const terminalOf = (loop, acted) => releaseOf(acted) || drainTicks(loop);
  const PAD = '0123456789*#';
  // keypad 9400 ("1189", win 25 / lose 26)
  {
    const { hosts, loop } = await loopRig();
    const type = (code) => { for (const ch of code) loop.minigameInput('digit', PAD.indexOf(ch)); };
    const ticks = (n) => { for (let i = 0; i < n; i += 1) loop.minigameInput('tick'); };
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2); // intro mode 3 -> 0
    let mark = hosts.audio.callsOf().length;
    type('1189');
    const w = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(w && w.scp === 25, 'keypad win fires scp 25');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_success'], 'the win sounds minigame_keypad_success once');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2);
    mark = hosts.audio.callsOf().length;
    type('1188');
    const l = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(l && l.scp === 26, 'keypad wrong code fires scp 26');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_fail'], 'the loss sounds minigame_keypad_fail once');
    assert.equal(park(loop, 9400), 'keypad');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 26, 'keypad cancel fires scp 26 (the lose script still runs)');
    assert.deepEqual(uiSince(hosts, mark), [], 'cancel plays nothing loop-side (close-only: the router owns minigame_keypad_close_btn)');
    assert.equal(park(loop, 9400), 'keypad');
    loop.minigameInput('cancel');
    type('1189'); // no input gate on mode: a fresh judgment after cancel re-arms the terminal sound
    mark = hosts.audio.callsOf().length;
    const rj = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(rj && rj.scp === 25, 're-ENTER after cancel wins (scp 25)');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_success'], 'the re-judged win sounds');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2);
    type('1188');
    loop.minigameInput('enter'); // mode 2 (pause); the harvest has not run yet
    mark = hosts.audio.callsOf().length;
    const cp = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(cp && cp.scp === 26, 'pause-cancel still fires scp 26');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_fail'], 'the earned fail is not swallowed by a pause-cancel');
  }
  // rollNumber 8021/8022 (key 3195, win 23 / lose 24)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 8021), 'rollNumber');
    let mark = hosts.audio.callsOf().length;
    let w = null;
    for (let i = 0; i < 4; i += 1) { const r = loop.minigameInput('roll', i, [3, 1, 9, 5][i]); w = releaseOf(r) || w; }
    assert.ok(w && w.scp === 23, 'roll win fires scp 23');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_rolllock_success'], 'the win sounds minigame_rolllock_success once');
    assert.equal(park(loop, 8022), 'rollNumber');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 24, 'roll cancel fires scp 24');
    assert.deepEqual(uiSince(hosts, mark), [], 'roll cancel plays nothing loop-side (close-only)');
  }
  // scratch 178301 (win 302 / lose 303)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 178301), 'scratch');
    let mark = hosts.audio.callsOf().length;
    let w = null; // [p6-C24] rub both FG tiles full (coordinate API; avg >= 80 wins)
    for (const x0 of [0, 448]) {
      for (let y = -10; y <= 310 && !w; y += 35) {
        loop.minigameInput('scratchPress', x0 - 20, y);
        w = terminalOf(loop, loop.minigameInput('scratchMove', x0 + 120, y));
      }
    }
    assert.ok(w && w.scp === 302, 'scratch 80% fires scp 302');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_scratch_success'], 'the win sounds minigame_scratch_success once');
    assert.equal(park(loop, 178301), 'scratch');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 303, 'scratch cancel fires scp 303');
    assert.deepEqual(uiSince(hosts, mark), [], 'scratch cancel plays nothing loop-side (close-only)');
  }
  // passDecode 357037 ("962", maxTries 6, win 35 / lose 36)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 357037), 'passDecode');
    for (let i = 0; i < 11; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    let mark = hosts.audio.callsOf().length;
    for (const ch of '962') loop.minigameInput('keyPress', PAD.indexOf(ch));
    const w = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(w && w.scp === 35, 'passDecode win fires scp 35');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_passdecoder_success'], 'the win sounds minigame_passdecoder_success once');
    assert.equal(park(loop, 357037), 'passDecode');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 36, 'passDecode cancel fires scp 36');
    assert.deepEqual(uiSince(hosts, mark), [], 'passDecode cancel plays nothing loop-side (close-only)');
  }
  // dialLock 222075 (key 6/33/35, win 76 / lose 77)
  {
    const { hosts, loop } = await loopRig();
    const mgR5 = () => loop.minigameInput(function () { return this.preview(); }).out;
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    let mark = hosts.audio.callsOf().length;
    const dialTo = (target) => {
      loop.minigameInput('press');
      const r0 = mgR5(); // probe the shed sign once per wheel, then step closed-loop to the target
      loop.minigameInput('rotate', -7.3);
      const step = ((mgR5() - r0 + 50) % 50) === 1 ? -7.3 : 7.3;
      for (let g = 0; g < 60 && mgR5() !== target; g += 1) loop.minigameInput('rotate', step);
      assert.equal(mgR5(), target, `dial wheel reaches r5 ${target}`);
      return loop.minigameInput('enter').out;
    };
    // AUA4 MF1: wheels-remain commits play dial_match (tail b.w @T 0x1fb0fa); the final-wheel commit
    // plays nothing itself — the win harvest below is the only terminal sound
    for (let wi = 0; wi < 3; wi += 1) {
      const wmark = hosts.audio.callsOf().length;
      const e = dialTo([6, 33, 35][wi]);
      assert.equal(e.committed, true, 'the wheel commits');
      if (wi < 2) {
        assert.equal(e.matched, null, `wheel ${wi} of 3 commits with wheels left (matched:null)`);
        assert.deepEqual(uiSince(hosts, wmark), ['minigame_diallock_dial_match'], `wheel ${wi} of 3 commit plays dial_match once`);
      } else {
        assert.equal(e.matched, true, 'the final-wheel commit judges the code');
        assert.deepEqual(uiSince(hosts, wmark), [], 'the final-wheel commit plays nothing itself');
      }
    }
    const w = drainTicks(loop);
    assert.ok(w && w.scp === 76, 'dial win fires scp 76');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_diallock_dial_match', 'minigame_diallock_dial_match', 'minigame_diallock_success'], 'two commit matches then the win harvest, in order');
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick');
    mark = hosts.audio.callsOf().length;
    for (let wi = 0; wi < 3; wi += 1) {
      const e = dialTo(wi < 2 ? [6, 33][wi] : 34); // wrong last wheel: 6/33/34 != 6/33/35
      assert.equal(e.committed, true, 'the wheel commits');
      if (wi === 2) assert.equal(e.matched, false, 'the final-wheel commit misjudges the code');
    }
    const l = drainTicks(loop);
    assert.ok(l && l.scp === 77, 'dial loss fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_diallock_dial_match', 'minigame_diallock_dial_match', 'minigame_diallock_fail'], 'two commit matches then the fail harvest, in order');
    assert.equal(park(loop, 222075), 'dialLock');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 77, 'dial cancel fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), [], 'dial cancel plays nothing loop-side (close-only)');
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick');
    loop.minigameInput('cancel');
    assert.equal(loop.minigameInput('press').out.armed, false, 'press during the cancel outro refuses (mode 4)');
    assert.equal(loop.minigameInput('enter').out.committed, false, 'commit during the cancel outro refuses (mode 4)');
    mark = hosts.audio.callsOf().length;
    const c2 = drainTicks(loop);
    assert.ok(c2 && c2.scp === 77, 'the outro still fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), [], 'refused outro hands keep the cancel silent');
  }
  // lockpick 36025: no cancel button exists — cancel is a non-action (no sound, game stays live)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 36025), 'lockpick');
    const mark = hosts.audio.callsOf().length;
    const r = loop.minigameInput('cancel');
    assert.equal(r.status, 'input', 'cancel routes');
    assert.equal(releaseOf(r), null, 'lockpick cancel resolves nothing');
    const vs = loop.verdictState();
    assert.ok(vs.minigame && vs.minigame.done === false, 'the game stays live');
    assert.deepEqual(uiSince(hosts, mark), [], 'lockpick cancel plays nothing at all');
  }
  // jigsaw never arms (op226 ships 0 commands): byte pins + SET_03 row pins above are the whole proof.
});

test('AUA theater sounds (MF4): every theater-play sound event maps to the EvtPlaySound/EvtChangeVol call the shipped cmd.m2t Lua makes', () => {
  // the derivation source itself: the seven Lua bodies in the shipped theater command script.
  const lua = fs.readFileSync(path.join(A6, 'blobs/cmd.png/container.bin'), 'utf8').split('\r\n');
  const line = (n) => lua[n - 1].trim();
  assert.equal(line(182), 'SoundEngineControllerInstance:EvtPlaySound(0, 0, a, d, b, c, 0)');
  assert.equal(line(188), 'SoundEngineControllerInstance:EvtChangeVol(0, 0, b, a)');
  assert.equal(line(199), 'SoundEngineControllerInstance:EvtPlaySound(1, b, a, f, set_c, e, d)');
  assert.equal(line(205), 'SoundEngineControllerInstance:EvtChangeVol(1, a, c, b)');
  assert.equal(line(211), 'SoundEngineControllerInstance:EvtPlaySound(2, 0, a, b, 1, 0, 0)');
  assert.equal(line(217), 'SoundEngineControllerInstance:EvtChangeVol(2, 0, b, a)');
  assert.equal(line(223), 'SoundEngineControllerInstance:EvtPlaySound(2, 1, a, b, 1, 0, 0)');
  // EvtPlaySound(bus, slot, id, target, loop, frames, period) per its own body (r1/r2/r3/[sp+0]/[sp+4]/[sp+8]/[sp+12]).
  assert.deepEqual(rop6TheaterSoundAction('bgm', ['471', '-1', '30', '80']),
    { k: 'EvtPlaySound', bus: 0, slot: 0, id: 471, target: 80, loop: -1, frames: 30, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '-1', '5', '10', '90']),
    { k: 'EvtPlaySound', bus: 1, slot: 2, id: 450, target: 90, loop: -1, frames: 10, period: 5 });
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '0', '0', '0', '90']).loop, 1, 'set_c = 1 unless tonumber(c) == -1');
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '', '0', '0', '90']).loop, 1, "tonumber('') is nil, not -1");
  assert.deepEqual(rop6TheaterSoundAction('voice', ['1361', '100']),
    { k: 'EvtPlaySound', bus: 2, slot: 0, id: 1361, target: 100, loop: 1, frames: 0, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('reaction', ['1361', '100']),
    { k: 'EvtPlaySound', bus: 2, slot: 1, id: 1361, target: 100, loop: 1, frames: 0, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('bgmVol', ['12', '70']), { k: 'EvtChangeVol', bus: 0, slot: 0, target: 70, frames: 12 });
  assert.deepEqual(rop6TheaterSoundAction('sfxVol', ['1', '8', '60']), { k: 'EvtChangeVol', bus: 1, slot: 1, target: 60, frames: 8 });
  assert.deepEqual(rop6TheaterSoundAction('voiceVol', ['6', '90']), { k: 'EvtChangeVol', bus: 2, slot: 0, target: 90, frames: 6 });
  assert.equal(rop6TheaterSoundAction('talk', ['1', '2', 'hi']), null, 'a non-sound event sounds nothing');
  assert.deepEqual(rop6TheaterSoundAction('bgm', []),
    { k: 'EvtPlaySound', bus: 0, slot: 0, id: 0, target: 0, loop: 0, frames: 0, period: 0 }, 'missing params read 0 (lua nil -> 0)');
});

test('AUA QTE touch SE (O-2): every QTE op maps to its Play_* touch-SE operand; the corpus census pins each offset', () => {
  // the mechanism bytes: the <0 gate, the FX2 stop/set/play legs, the base-ctor 4th-arg store.
  assert.equal(hex(Tat(0x1f7fb8, 2)), '4369', 'ldr r3,[r0,#0x14] @T 0x1f7fb8');
  assert.equal(hex(Tat(0x1f7fbe, 4)), '002b17db', 'cmp r3,#0 / blt @T 0x1f7fbe-0x1f7fc0 (silent iff [this+0x14] < 0)');
  assert.equal(hex(Tat(0x1f8844, 4)), 'c4f814e0', 'str.w lr,[r4,#0x14] @T 0x1f8844 (the base ctor 4th arg)');
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs/script000.png/container.bin')));
  const FILE = decodeRoP6File(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const got = { 135: [], 136: [], 137: [], 138: [], 140: [], 141: [] };
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (Object.prototype.hasOwnProperty.call(got, cmd.op)) got[cmd.op].push(rop6QteTouchSeId(cmd.op, cmd.args));
  }
  const sort = (a) => a.sort((x, y) => x - y);
  assert.deepEqual(sort(got[135]), [0, 55, 75, 75, 104, 104, 104, 107, 108, 109, 115, 171, 173, 175], 'op135 rush: u32@16');
  assert.deepEqual(sort(got[136]), [104, 104, 104, 104, 104, 106, 108, 218, 230, 499, 499, 499, 499, 499, 499, 6403], 'op136 release: u32@16');
  assert.deepEqual(sort(got[137]), [-1, 0, 104, 147, 170, 236, 293, 293, 293, 293, 294, 294, 295, 295, 295, 295, 302, 319, 321, 321, 325, 331, 499], 'op137 timing: i32@24');
  assert.deepEqual(sort(got[138]), [55, 293, 293, 293, 293, 293, 293, 293, 293, 293, 294, 294, 295, 300, 321, 331, 341, 343], 'op138 slide: i32@20');
  assert.deepEqual(sort(got[140]), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 104, 104, 230, 230, 288, 288, 288, 288, 312, 325, 327, 327, 328, 329], 'op140 tabRush node: u32@16');
  assert.deepEqual(sort(got[141]), [74, 251, 321, 499], 'op141 tab: u32@20');
  assert.equal(rop6QteTouchSeId(139, new Uint8Array(12)), -1, 'op139 tabRush head: silent by construction');
  assert.equal(rop6QteTouchSeId(64, new Uint8Array(12)), null, 'a non-QTE op maps to nothing');
});

test('AUA talent voice (O-3): no writer of a real id to [Talent+0x24] exists — the only store is the StopVoice -1', () => {
  // Talent::PlayVoice @T 0x1abb30 plays [Talent+0x24] on VOICE0 iff != -1; Talent::StopVoice @T 0x1abb80 stops
  // VOICE0 and clears it. The Talent singleton slot is derived from PlayVoice's own literal, then EVERY +0x24
  // word store in the executable is resolved against it: the clearer must be the only hit.
  assert.equal(hex(Tat(0x1abb3c, 2)), '5a6a', 'ldr r2,[r3,#0x24] @T 0x1abb3c (PlayVoice reads the talent voice)');
  assert.equal(hex(Tat(0x1abb54, 4)), 'e2f7e0fb', 'bl ChPlaySound @T 0x1abb54 (2, id, 0, loop 1)');
  assert.equal(hex(Tat(0x1abb9e, 2)), '5a62', 'str r2,[r3,#0x24] @T 0x1abb9e (StopVoice clears it)');
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const segs = [];
  for (let i = 0; i < dv.getUint16(0x2c, true); i++) {
    const o = phoff + i * dv.getUint16(0x2a, true);
    if (dv.getUint32(o, true) !== 1) continue;
    segs.push([dv.getUint32(o + 8, true), dv.getUint32(o + 16, true), dv.getUint32(o + 4, true), dv.getUint32(o + 24, true)]);
  }
  const at = (va, n) => { for (const s of segs) if (va >= s[0] && va + n <= s[0] + s[1]) return s[2] + (va - s[0]); return -1; };
  const u32 = (va) => { const f = at(va, 4); return f < 0 ? null : (((TBIN[f] | (TBIN[f + 1] << 8) | (TBIN[f + 2] << 16) | (TBIN[f + 3] << 24)) >>> 0)); };
  const slot = (((u32(0x1abb5c) + 0x1abb38) >>> 0)); // PlayVoice's literal + its `add r3,pc` (@T 0x1abb34 uses pc+4)
  assert.equal(slot, 0x9ef7cc, 'the Talent singleton slot');
  const fedBySlot = (S, f, k) => {
    for (let b = 2; b <= 60; b += 2) {
      const L = S - b, g = f + k - b;
      if (g < f) break;
      const lh = TBIN[g] | (TBIN[g + 1] << 8);
      const lits = [];
      if ((lh & 0xf800) === 0x4800) lits.push([(((L + 4) & ~3) + (lh & 0xff) * 4) >>> 0, [L + 2, L + 4, L + 6, L + 8, L + 10]]);
      if (TBIN[g] === 0xdf && TBIN[g + 1] === 0xf8) lits.push([(((L + 4) & ~3) + ((TBIN[g + 2] << 8) | TBIN[g + 3])) >>> 0, [L + 4, L + 6, L + 8, L + 10]]);
      for (const [litVA, adds] of lits) {
        const add = u32(litVA);
        if (add === null) continue;
        for (const A of adds) if ((((add + A + 4) >>> 0) === slot)) return true;
      }
    }
    return false;
  };
  const hits = [];
  for (const s of segs) {
    if (!(s[3] & 1)) continue;
    for (let k = 0; k + 4 < s[1]; k += 2) {
      const h = TBIN[s[2] + k] | (TBIN[s[2] + k + 1] << 8);
      if ((h & 0xffc0) === 0x6240 && fedBySlot(s[0] + k, s[2], k)) hits.push((s[0] + k).toString(16));
    }
  }
  assert.deepEqual(hits, ['1abb9e'], 'the ONLY Talent-singleton-fed +0x24 store in the executable is the clearer');
});

// ---------------------------------------------------------------------------------------------------------------------
// the real boot loop: dialogue voice, skip, ProcSound per loop tick
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const S = { width: 1280, height: 768 };
async function loopRig() {
  const rec = recorder();
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: S });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: S, createAudioElement: ({ key }) => rec.factory({ key }) });
  hosts.audio.initFirstVolValue(ROP6_VOLUME_DEFAULTS);
  let audioTicks = 0;
  const audio = { ...hosts.audio, tick: () => { audioTicks += 1; return hosts.audio.tick(); } };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: S, audio });
  return { rec, hosts, loop, ticks: () => audioTicks };
}
const voices = (hosts) => hosts.audio.callsOf().filter((c) => c.op === 'play' && c.bus === 2);
const pump = (loop, pred, max = 4000) => {
  for (let i = 0; i < max; i += 1) {
    const r = loop.tick();
    if (pred()) return true;
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') return pred();
    if ((r.waits || []).includes('text')) loop.advanceText();
  }
  return pred();
};

test('AUA voice: a voiced line starts its dialogue voice on VOICE slot 0 (PrintTextStart -> ChPlaySound @T 0x1b4f48), ducks the BGM, SetSkip(1) cuts it', async () => {
  assert.equal(hex(Tat(0x1b4f48, 4)), 'd9f7e6f9', 'bl ChPlaySound @T 0x1b4f48 (bus 2, slot 0, loop 1)');
  assert.equal(hex(Tat(0x1b02a8, 4)), 'ddf73cff', 'SetSkip(1): bl ChStopSound(2,0) @T 0x1b02a8');
  const { rec, hosts, loop, ticks } = await loopRig();
  loop.startBlock(2009);
  assert.ok(pump(loop, () => voices(hosts).length >= 1), 'a dialogue voice was requested');
  const v = voices(hosts)[0];
  assert.deepEqual([v.bus, v.slot, v.loop], [2, 0, false]);
  const log = hosts.audio.callsOf();
  const iv = log.findIndex((c) => c.op === 'play' && c.bus === 2);
  assert.equal(log[iv - 1].op, 'duck', 'SetBgmVolDown ran right before the voice started (@T 0x18e416)');
  assert.deepEqual([log[iv - 1].from, log[iv - 1].to], [50, 35], 'the latch takes the seeded BGM stored vol (InitFirstVolValue 50) -> trunc(50*70/100)');
  const el = rec.byKey.get('2:0');
  assert.ok(el.playing && /\/audio\/.+\.mp3$/.test(el.src), `the VOICE element plays ${el.src}`);
  assert.equal(el.volume, 1, 'voice at mix(100, 100)');
  assert.equal(hosts.audio.isPlayingVoice(), true);
  assert.ok(ticks() > 0, 'the loop ran ProcSound');
  loop.setSkip(1);
  assert.equal(el.playing, false, 'skip cut the voice');
  assert.equal(hosts.audio.isPlayingVoice(), false);
  const n0 = voices(hosts).length;
  for (let i = 0; i < 300; i += 1) { const r = loop.tick(); if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break; if ((r.waits || []).includes('text')) loop.advanceText(); loop.setSkip(1); }
  assert.equal(voices(hosts).length, n0, 'no voice while skip is held ([IngameEvent+5] gate @T 0x1b4f2a-0x1b4f2e)');
});

test('AUA voice-stop (MF1): advancing a voiced line runs PrintTalk::StopVoice — ChStopSound(2,0) and the duck release', async () => {
  // ProcPrint reads the [+0x11] advance flag and calls StopVoice @T 0x1b1c00; StopVoice stops VOICE0 when
  // [PrintTalk+0x24] (stored @T 0x1b4f34) != -1 and always clears it; the VOICE tail @T 0x18e1c4 releases the duck.
  assert.equal(hex(Tat(0x1b1d74, 4)), '467c3eb9', 'ldrb r6,[r0,#0x11] / cbnz r6 @T 0x1b1d74-0x1b1d76');
  assert.equal(hex(Tat(0x1b1d88, 4)), 'fff73aff', 'bl StopVoice @T 0x1b1d88');
  assert.equal(hex(Tat(0x1b1c04, 6)), '436a013307d0', 'ldr [r0,#0x24] / adds #1 / beq @T 0x1b1c04-0x1b1c08 (skip iff -1)');
  assert.equal(hex(Tat(0x1b1c16, 4)), 'dcf785fa', 'bl ChStopSound(2,0) @T 0x1b1c16');
  assert.equal(hex(Tat(0x1b4f34, 4)), 'c5f82480', 'str.w r8,[r5,#0x24] @T 0x1b4f34 (the line-voice store)');
  assert.equal(hex(Tat(0x18e1c4, 4)), 'fff726bf', 'VOICE tail b.w SetBgmOriginVol @T 0x18e1c4');
  const { rec, hosts, loop } = await loopRig();
  loop.startBlock(2009);
  assert.ok(pump(loop, () => voices(hosts).length >= 1), 'a dialogue voice was requested');
  const vel = rec.byKey.get('2:0');
  assert.equal(vel.playing, true, 'the voice element plays');
  // s255 on FX1 ends first: its ChFreeWithObject leg tails the release, which the playing voice still holds
  // ([this+0xfe] gate @T 0x18e01e-0x18e022), so the latch survives for the advance to release.
  hosts.audio.channelEnded(1, 1);
  assert.match(hosts.audio.callsOf().at(-1).why, /IsPlayingVoice/, 'FX1 end: unduck-skipped while the voice plays');
  const n0 = hosts.audio.callsOf().length;
  loop.advanceText();
  const added = hosts.audio.callsOf().slice(n0);
  assert.equal(added[0].op, 'stop', 'the advance opens with the StopVoice leg');
  assert.deepEqual([added[0].bus, added[0].slot], [2, 0], 'ChStopSound(2,0) @T 0x1b1c16');
  assert.equal(added[1].op, 'unduck', 'the VOICE tail @T 0x18e1c4 releases the duck');
  assert.deepEqual([added[1].from, added[1].to], [35, 50], 'stored BGM 35 -> latched 50');
  assert.equal(vel.playing, false, 'the voice element stopped');
  assert.equal(hosts.audio.isPlayingVoice(), false);
  const n1 = hosts.audio.callsOf().length;
  loop.advanceText();
  assert.ok(!hosts.audio.callsOf().slice(n1).some((c) => c.op === 'stop' && c.bus === 2), 'no second voice stop: [PrintTalk+0x24] was cleared (@T 0x1b1c1a-0x1b1c1e)');
});

test('AUA vibration: PlayVib swallows a start while the vib option byte is 0 and always runs a stop (THEATER @0x18d970); the host gets ms clamped 0..5000', async () => {
  assert.equal(hex(Tat(0x18d972, 4)), '42f6de15', 'movw r5,#0x29de @T 0x18d972: the THEATER vib byte (GS option[0])');
  const { hosts } = await loopRig();
  const pulses = [];
  hosts.audio.setVibHost((ms) => { pulses.push(ms); return null; });
  hosts.audio.onVib({ k: 'vib', on: true, a: 500 }, { enabled: true });
  hosts.audio.onVib({ k: 'vib', on: true, a: 500 }, { enabled: false }); // cbnz r4 / cbz r1 @T 0x18d984-0x18d986: swallowed
  hosts.audio.onVib({ k: 'vib', on: false, a: 0 }, { enabled: false }); // the stop leg runs (vtbl+0x2c @T 0x18d98c-0x18d992)
  hosts.audio.onVib({ k: 'vib', on: true, a: 9000 }, { enabled: true });
  hosts.audio.onVib({ k: 'vib', on: true, a: 0 }, { enabled: true });
  assert.deepEqual(pulses, [500, 0, 5000, 500], 'start 500, (swallowed), stop 0, clamp 5000, default 500');
});

test('AUA facade: every audio verb the host (app.js) and the play loop (boot.js) call exists on the title-hosts facade', async () => {
  const { hosts } = await loopRig();
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const boot = fs.readFileSync(path.join(ROOT, 'src/game/rop6/boot.js'), 'utf8');
  const verbs = new Set();
  for (const m of app.matchAll(/\b(?:titleHosts|play)\.audio\.([A-Za-z]\w*)/g)) verbs.add(m[1]);
  for (const m of boot.matchAll(/\baudio\?\.([A-Za-z]\w*)\?\.\(/g)) verbs.add(m[1]);
  for (const m of boot.matchAll(/\baudio\.(on[A-Z]\w*)\(/g)) verbs.add(m[1]);
  assert.ok(verbs.has('chPlaySound') && verbs.has('initFirstVolValue') && verbs.has('tick'), `scan found the AUA verbs (${[...verbs].join(',')})`);
  const missing = [...verbs].filter((v) => typeof hosts.audio[v] !== 'function');
  assert.deepEqual(missing, [], 'no host call can hit an undefined facade verb');
});

test('AUA loop: ProcSound runs exactly once per loop tick, i.e. once per stepped guest tick', async () => {
  const { loop, ticks } = await loopRig();
  loop.startBlock(2009);
  const before = ticks();
  for (let i = 0; i < 25; i += 1) loop.tick();
  assert.equal(ticks() - before, 25);
});

// ---------------------------------------------------------------------------------------------------------------------
// the phone audio host (src/game/rop6/audiohost.js) over a recording document/window
function fakeEnv({ volumeReadOnly = false } = {}) {
  const byId = new Map();
  const docL = new Map();
  const winL = new Map();
  const on = (m, t, f) => { if (!m.has(t)) m.set(t, []); m.get(t).push(f); };
  const env = { activated: false, policy: 'activation', plays: [], vibes: [], contexts: [] };
  class FakeMedia {
    constructor(tag) { this.tag = tag; this.attrs = new Map(); this.kids = []; this.l = new Map(); this.paused = true; this.ended = false; this.muted = false; this.vol = 1; this._id = ''; this.loads = 0; }
    set id(v) { this._id = v; byId.set(v, this); }
    get id() { return this._id; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    set src(v) { this.attrs.set('src', String(v)); this.paused = true; this.ended = false; }
    get src() { return this.getAttribute('src') || ''; }
    get volume() { return this.vol; }
    set volume(v) { if (!volumeReadOnly) this.vol = v; }
    addEventListener(t, f) { on(this.l, t, f); }
    fire(t) { for (const f of this.l.get(t) || []) f({ type: t }); }
    appendChild(c) { this.kids.push(c); }
    load() { this.loads += 1; }
    play() {
      env.plays.push({ id: this._id, src: this.src, muted: this.muted });
      if (env.policy === 'abort') return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      if (env.policy === 'activation' && !env.activated) return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
      this.paused = false;
      return Promise.resolve();
    }
    pause() { if (!this.paused) { this.paused = true; this.fire('pause'); } }
  }
  class FakeCtx {
    constructor() { this.state = 'suspended'; this.gains = []; this.sources = []; this.destination = { dest: true }; env.contexts.push(this); }
    createMediaElementSource(el) { const n = { el, to: null, connect(x) { this.to = x; } }; this.sources.push(n); return n; }
    createGain() { const g = { gain: { value: 1 }, to: null, connect(x) { this.to = x; } }; this.gains.push(g); return g; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
  }
  const body = new FakeMedia('body');
  const doc = {
    body,
    visibilityState: 'visible',
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new FakeMedia(tag),
    addEventListener: (t, f) => on(docL, t, f),
  };
  const win = {
    HTMLMediaElement: FakeMedia,
    Audio: function Audio() { return new FakeMedia('audio'); },
    AudioContext: FakeCtx,
    navigator: { vibrate: (ms) => { env.vibes.push(ms); return true; } },
    addEventListener: (t, f) => on(winL, t, f),
  };
  env.doc = doc;
  env.win = win;
  env.gesture = async (type = 'pointerup') => { env.activated = true; for (const f of docL.get(type) || []) f({ type, isTrusted: true }); await flush(); };
  env.untrusted = async (type = 'pointerup') => { for (const f of docL.get(type) || []) f({ type, isTrusted: false }); await flush(); };
  env.visibility = async (state) => { doc.visibilityState = state; for (const f of docL.get('visibilitychange') || []) f({}); await flush(); };
  env.win.fire = async (t) => { for (const f of winL.get(t) || []) f({ type: t }); await flush(); };
  return env;
}
const flush = async () => { for (let i = 0; i < 4; i += 1) await Promise.resolve(); };

test('AUA host retry: a play the autoplay policy blocks is remembered and re-issued by the first trusted gesture (not by an untrusted one)', async () => {
  const env = fakeEnv();
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.install();
  const bgm = host.make('rop6-snd-bgm');
  bgm.src = 'assets6/audio/s471.mp3';
  bgm.play(); // TitleMenu::__Init's ChPlaySound before any gesture
  await flush();
  assert.equal(bgm.paused, true, 'NotAllowedError: the title music is blocked before the first gesture');
  assert.equal(host.live.get(bgm).blocked, true);
  await env.untrusted();
  assert.equal(bgm.paused, true, 'a synthetic (untrusted) event retries nothing');
  await env.gesture();
  assert.equal(bgm.paused, false, 'the first trusted gesture re-issued the blocked play');
  assert.equal(host.live.get(bgm).blocked, false);
  assert.equal(env.plays.filter((p) => p.src.endsWith('s471.mp3')).length, 2, 'exactly one retry');
  // unlock: every channel element exists and was started once inside the gesture (muted silent WAV), then reset
  for (const id of ROP6_AUDIO_CHANNEL_IDS) assert.ok(env.doc.getElementById(id), `${id} created at unlock`);
  assert.ok(env.plays.filter((p) => p.src === ROP6_SILENT_WAV && p.muted).length >= 5, 'idle channels unlocked with a muted silent play');
  assert.equal(env.doc.getElementById('rop6-snd-1:1').getAttribute('src'), null, 'the unlock source is removed again');
  // an AbortError (a new src replaced the clip) is not a block
  env.policy = 'abort';
  const fx = env.doc.getElementById('rop6-snd-1:1');
  fx.src = 'assets6/audio/s146.mp3';
  fx.play();
  await flush();
  assert.equal(host.live.get(fx).blocked, false);
});

test('AUA host lifecycle: hidden/pagehide pause exactly the wanted playing channels, visible/pageshow resume them; an interrupted channel recovers', async () => {
  const env = fakeEnv();
  env.activated = true;
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.install();
  const ended = [];
  host.hooks.onEnded = (bus, slot) => ended.push(`${bus}:${slot}`);
  const bgm = host.make('rop6-snd-bgm');
  bgm.src = 'assets6/audio/s489.mp3';
  bgm.play();
  const amb = host.make('rop6-snd-1:0');
  amb.src = 'assets6/audio/s27.mp3';
  amb.play();
  const se = host.make('rop6-snd-1:1');
  se.src = 'assets6/audio/s146.mp3';
  se.play();
  await flush();
  se.pause(); // the game stopped this one (ChStopSound)
  await env.visibility('hidden');
  assert.deepEqual([bgm.paused, amb.paused], [true, true], 'hidden: the playing channels are paused');
  assert.deepEqual(env.vibes, [0], 'NotifySuspend also stops the vibrator');
  await env.visibility('visible');
  assert.deepEqual([bgm.paused, amb.paused, se.paused], [false, false, true], 'visible: the wanted ones resume; the stopped one stays stopped');
  await env.win.fire('pagehide');
  assert.equal(bgm.paused, true);
  await env.win.fire('pageshow');
  assert.equal(bgm.paused, false);
  // OS interruption: the native pause (bypassing the controller's pause) -> recovered by the next gesture
  env.win.HTMLMediaElement.prototype.pause.call(bgm);
  assert.equal(host.live.get(bgm).blocked, true, 'a pause nobody in the game asked for marks the channel interrupted');
  await env.gesture();
  assert.equal(bgm.paused, false, 'recovered on the next gesture');
  // media end -> the controller's ChFreeWithObject
  const v = host.make('rop6-snd-2:0');
  v.fire('ended');
  v.fire('error');
  assert.deepEqual(ended, ['2:0', '2:0']);
  assert.deepEqual(rop6AudioChannelOf('rop6-snd-bgm'), [0, 0]);
  assert.deepEqual(rop6AudioChannelOf('rop6-snd-1:2'), [1, 2]);
  assert.equal(rop6AudioChannelOf('rop6-bgm'), null);
});

test('AUA host iOS route [S]: where element.volume is read-only every channel goes MediaElementSource -> GainNode -> destination and the volume drives the gain', async () => {
  const env = fakeEnv({ volumeReadOnly: true });
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  assert.equal(host.volumeSettable, false, 'the feature test sees a read-only volume');
  const pre = host.make('rop6-snd-bgm'); // the app makes its title element before any gesture (TitleMenu::__Init's ChPlaySound)
  pre.volume = 0.25; // what the controller writes that early (mix(50, 50) / 100)
  assert.equal(host.context, null, 'MF3: make() creates no AudioContext');
  assert.equal(env.contexts.length, 0, 'MF3: no host AudioContext before the first gesture');
  host.install();
  await env.gesture();
  const ctx = env.contexts[0];
  assert.ok(ctx && env.contexts.length === 1, 'one host AudioContext, made inside the gesture');
  assert.equal(ctx.state, 'running');
  assert.equal(ctx.gains.length, ROP6_AUDIO_CHANNEL_IDS.length, 'one GainNode per channel element');
  assert.ok(ctx.sources.every((s) => s.to && ctx.gains.includes(s.to)) && ctx.gains.every((g) => g.to === ctx.destination));
  const bgm = env.doc.getElementById('rop6-snd-bgm');
  const g = ctx.gains[ctx.sources.findIndex((s) => s.el === bgm)];
  assert.equal(g.gain.value, 0.25, 'the pre-gesture volume rode s.vol onto the gain at attach');
  bgm.volume = 0.6;
  assert.equal(g.gain.value, 0.6, 'a post-gesture write drives the gain directly');
  assert.equal(bgm.vol, 1, 'the element itself stays at 1 (the platform rule)');
  await env.visibility('hidden');
  assert.equal(ctx.state, 'suspended');
  await env.visibility('visible');
  assert.equal(ctx.state, 'running');
  assert.ok(near(rop6ElementVolume(35), 0.35));
});
