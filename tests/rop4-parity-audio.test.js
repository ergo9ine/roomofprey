/** Pack-4 native parity — audio (audit 2026-10-01, `[rop4-parity-audio]`).
 *
 *  Native vectors come from the Unicorn harness `tools/rop-audit/rop4-audio-cpu.py`
 *  (fixtures under `tests/fixtures/rop4-parity-audio/`): the REAL SoundMgr / EventMgr::SetPlayBg /
 *  GameFrame::PlayGameBgMusic instruction words run over randomised op / option / pause scripts, and the
 *  platform-layer call log (MC_mdaPlay / Stop / Pause / Resume / ClipFree / ClipSetVolume) is folded into
 *  AUDIBLE events. The port (audio-host.js descriptors -> createRoP4AudioPlayer over recording elements)
 *  must produce the identical event stream.
 *
 *  1. Word pins: the routing / gates / pause / resume / volume words of SoundMgr.
 *  2. The APK side of the volume path (AudioBridge.volume / outputGain, AUDIO_ON_GAIN_PERCENT = 100): the
 *     gain of any non-negative-clamped, non-zero level is 1.0 — the port plays at element volume 1 and a
 *     negative / zero signed option byte is silent.
 *  3. Replay of the 160 native scripts (4123 steps) through the port.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  createRoP4AudioHost, createRoP4AudioPlayer, ROP4_AUDIO_BGM_BASE, ROP4_AUDIO_SFX_BASE,
} from '../src/render/rop4/audio-host.js';

const ROOT = new URL('../', import.meta.url);
const BIN = fs.readFileSync(new URL('.analysis/rop4/native/libroomofprey4.arm32', ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fixture = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-audio/audio-vectors.json', ROOT), 'utf8'));

/* ------------------------------------------------------------ 1. words */

test('native words: SoundMgr::PlaySound @0xc9574 routes BGM on r2 == -1 and effects on r2 == 1, behind the two option gates', () => {
  assert.equal(u32(0xc9594), 0xe1d331d3, 'ldrsb r3,[r3,#0x13] @0xc9594 (BGM option byte, signed)');
  assert.equal(u32(0xc95a4), 0xe1d331d4, 'ldrsb r3,[r3,#0x14] @0xc95a4 (SFX option byte, signed)');
  assert.equal(u32(0xc95cc), 0xe3780001, 'cmn r8,#1 @0xc95cc: BGM request');
  assert.equal(u32(0xc95d4), 0xe3580001, 'cmp r8,#1 @0xc95d4: effect request');
  assert.equal(branchTarget(0xc95b8), 0xc90e0, 'IsBGSound');
  assert.equal(branchTarget(0xc9604), 0xc90fc, 'IsEffSound');
  // BGM arm: StopBgm -> FreeBGM -> LoadBGM -> PlayBgm(id, 1) (tail)
  assert.equal(branchTarget(0xc9668), 0xc9544, 'SM_StopBgmSound');
  assert.equal(branchTarget(0xc9670), 0xc917c, 'SM_FreeBGMSound');
  assert.equal(branchTarget(0xc967c), 0xc91ac, 'SM_LoadBGMSound');
  assert.equal(u32(0xc9688), 0xe3a02001, 'mov r2,#1 @0xc9688: BGM always loops');
  assert.equal(branchTarget(0xc9690), 0xc949c, 'tail SM_PlayBgmSound');
  // effect arm: StopEffectSound([+0x108]) then PlayEffSound(index, 0) (tail); never touches the BGM
  assert.equal(branchTarget(0xc9638), 0xc9514, 'SM_StopEffectSound');
  assert.equal(u32(0xc9644), 0xe3a02000, 'mov r2,#0 @0xc9644: effects never loop');
  assert.equal(branchTarget(0xc964c), 0xc9444, 'tail SM_PlayEffSound');
  // bounds: `lsl #16; cmp #0x150000` (22 BGM ids) / `cmp #0x400000` (65 effect ids), unsigned
  assert.equal(u32(0xc90ec), 0xe3510815, 'IsBGSound cmp r1,#0x150000');
  assert.equal(u32(0xc90f0), 0x83a00000, 'movhi r0,#0 (unsigned higher)');
  assert.equal(u32(0xc9108), 0xe3510501, 'IsEffSound cmp r1,#0x400000');
  assert.equal(u32(0xc90e0), 0xe2411e63, 'sub r1,r1,#0x630 / #0xc = 0x63c base');
  assert.equal(u32(0xc90fc), 0xe2411e65, 'sub r1,r1,#0x650');
  assert.equal(u32(0xc9100), 0xe2411002, 'sub r1,r1,#2 = 0x652 base');
  assert.equal(ROP4_AUDIO_BGM_BASE, 0x63c);
  assert.equal(ROP4_AUDIO_SFX_BASE, 0x652);
});

test('native words: SM_Pause @0xc93fc pauses BGM + the last effect clip ungated; SM_Resume @0xc9380 is gated on both option bytes', () => {
  // SM_Pause: MC_mdaPause(bgm clip) then MC_mdaPause(clip[+0x108]) then [+0x10e] = 1
  assert.equal(branchTarget(0xc9410), 0xd92b4);
  assert.equal(branchTarget(0xc9434), 0xd92b4);
  assert.equal(u32(0xc943c), 0xe5c4310e, 'strb r3,[r4,#0x10e]');
  // SM_Resume: BGM byte == 0 skips EVERYTHING (beq @0xc93a0 -> return); SFX byte == 0 skips the effect resume
  // and leaves the pause flag set (beq @0xc93c0 -> return, the flag clear @0xc93ec is after the SFX gate)
  assert.equal(u32(0xc9398), 0xe1d331d3, 'ldrsb BGM byte @0xc9398');
  assert.equal(u32(0xc939c), 0xe3530000);
  assert.equal(u32(0xc93a0), 0x0a000012, 'beq @0xc93f0 (return)');
  assert.equal(branchTarget(0xc93b0), 0xd924c, 'MC_mdaResume(bgm)');
  assert.equal(u32(0xc93b8), 0xe1d331d4, 'ldrsb SFX byte @0xc93b8');
  assert.equal(u32(0xc93c0), 0x0a00000a, 'beq @0xc93f0 (return, flag NOT cleared)');
  assert.equal(branchTarget(0xc93e4), 0xd924c, 'MC_mdaResume(effect clip)');
  assert.equal(u32(0xc93ec), 0xe5c5310e, 'strb r3,[r5,#0x10e] (flag clear)');
});

test('native words: volume = 20 x signed option byte through MC_mdaClipSetVolume (BGM at every play, effects at every play)', () => {
  assert.equal(u32(0xc9374), 0xe3a03014, 'SM_SetBgmVolume mov r3,#0x14');
  assert.equal(u32(0xc9378), 0xe0010193, 'mul r1,r3,r1');
  assert.equal(branchTarget(0xc937c), 0xd90f0, 'tail MC_mdaClipSetVolume');
  assert.equal(u32(0xc935c), 0xe3a03014, 'SM_SetEffectVolume mov r3,#0x14');
  assert.equal(branchTarget(0xc94f0), 0xc9368, 'SM_PlayBgmSound calls SM_SetBgmVolume(signed byte) before mdaPlay');
  assert.equal(branchTarget(0xc9478), 0xc9350, 'SM_PlayEffSound calls SM_SetEffectVolume(signed byte) before mdaPlay');
  assert.equal(u32(0xc92d8), 0xe3a01064, 'the effect bank is preloaded at volume 100');
  // MC_mdaClipSetVolume dispatches on the clip type: 2 MEDIAPLAYER -> setMusicVolume, 3 SOUNDPOOL -> setSoundVolume
  assert.equal(branchTarget(0xd9148), 0xdcaa4, 'type 2 -> AndroidService::setMusicVolume');
  assert.equal(branchTarget(0xd9130), 0xdcae4, 'type 3 -> AndroidService::setSoundVolume');
});

test('native words: Map::LoadSceneInfo stores the scene default BGM and a 0xFF default stops the BGM (the harness `scene` op)', () => {
  assert.equal(u32(0xab468), 0xe5d13004, 'ldrb r3,[r1,#4] (scene record byte 4 = header.bgm)');
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3,#0xff');
  assert.equal(u32(0xab47c), 0xe5c03002, 'strb r3,[r0,#2]: [[_cGVar+0x9c]+2] — the restore source of op108(100)');
  assert.equal(u32(0xab480), 0x0a000006, 'beq @0xab4a0 (the 0xFF sentinel)');
  assert.equal(branchTarget(0xab4a8), 0xc9570, 'SoundMgr::StopSound — a stop, not a restore, on the sentinel');
  // op108 / the options-close replay: SetPlayBg stores the RAW s8 before any range test; PlayGameBgMusic replays it
  assert.equal(u32(0x83570), 0xe5c01007, 'SetPlayBg strb r1,[r0,#7] (every operand, even out of range)');
  assert.equal(u32(0x83558 + 4), 0xe3510064, 'SetPlayBg cmp r1,#0x64 (restore)');
  assert.equal(u32(0x94604), 0xe1d010d7, 'PlayGameBgMusic ldrsb r1,[r0,#7]');
  assert.equal(branchTarget(0x9461c), 0xc9574, 'PlayGameBgMusic tails PlaySound(id + 0x63c, -1, 0) with no range special case');
});

/* ------------------------------------------------- 2. APK gain rule */

/** `AudioBridge.volume([J)I` + `outputGain(I)F` with the manifest percent (dex words in the fixture). */
function apkGain(level) {
  const apk = fixture.apk;
  assert.ok(apk.volume.some((l) => l.includes('Ljava/lang/Math;->min')), 'volume clamps with Math.min');
  assert.ok(apk.volume.some((l) => l.includes('Ljava/lang/Math;->max')), 'volume clamps with Math.max');
  assert.ok(apk.volume.some((l) => l.includes('const/16 v1, #100')), 'upper clamp 100');
  assert.ok(apk.outputGain.some((l) => l.includes('if-nez v2')), 'outputGain(0) -> 0f');
  assert.ok(apk.outputGain.some((l) => l.includes('div-float/2addr v2, v1')), 'divided by 100f');
  const v = Math.max(0, Math.min(100, level));
  if (v === 0) return 0;
  const percent = apk.manifestGainPercent.value;
  return (percent === 0 ? v : percent) / 100;
}

test('APK: the manifest pins AUDIO_ON_GAIN_PERCENT = 100, so every non-zero clamped level plays at gain 1.0 and 0 mutes', () => {
  assert.equal(fixture.apk.manifestGainPercent.value, 100);
  assert.equal(fixture.apk.manifestGainPercent.type, 16, 'int_dec');
  assert.equal(apkGain(20), 1, 'the on-byte 1 -> 20 -> full gain');
  assert.equal(apkGain(40), 1, 'the default-installed byte 2 -> 40 -> full gain');
  assert.equal(apkGain(0), 0);
  assert.equal(apkGain(-20), 0, 'a negative signed byte clamps to 0 = silent');
  assert.equal(apkGain(2540), 1, 'a corrupt 127 -> 2540 clamps to 100 = full gain');
  // the volume the bridge applies is read at every play (SoundPool.play(..., volume, volume, ...) / MediaPlayer.setVolume)
  assert.ok(fixture.apk.applyMusicVolume.some((l) => l.includes('MediaPlayer;->setVolume')));
  assert.ok(fixture.apk.playSound.some((l) => l.includes('SoundPool;->play')));
});

test('APK: the activity is landscape-locked (screenOrientation = 0) and the registry / host lock agree', async () => {
  assert.equal(fixture.apk.screenOrientation.value, 0, 'SCREEN_ORIENTATION_LANDSCAPE');
  const reg = await import('../src/game/registry.js');
  assert.equal(reg.ROP4_PACK.orientation, 'landscape');
  assert.equal(reg.getPackOrientation(reg.ROP4_PACK), 'landscape', 'the host locks from the registry, never a constant');
  const { rop4LogicalSize } = await import('../src/game/rop4/boot.js');
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 }, 'the landscape logical frame');
});

/* ------------------------------------------------- 3. replay */

const s8 = (v) => ((v & 0xff) << 24) >> 24;

class RecEl {
  constructor(src, log) {
    this.src = src;
    this.log = log;
    this.loop = false;
    this.volume = 1;
    this.attrs = {};
    this.started = false;
    this.paused = false;
  }

  setAttribute(k, v) { this.attrs[k] = v; }

  removeAttribute(k) { if (k === 'src') this.log.push(['release', this]); }

  play() { this.log.push(['play', this]); return Promise.resolve(); }

  pause() { this.log.push(['pause', this]); }

  load() {}

  remove() {}
}

function foldPortLog(raw) {
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const [k, el] = raw[i];
    const kind = el.attrs['data-rop4'];
    const asset = Number(String(el.src).split(':')[1]);
    if (k === 'play') {
      if (!el.started) {
        el.started = true;
        el.paused = false;
        out.push(['play', kind, asset, kind === 'bgm' ? (el.loop ? 1 : 0) : (el.loop ? 1 : 0), el.volume]);
      } else if (el.paused) {
        el.paused = false;
        out.push(['resume', kind]);
      }
    } else if (k === 'pause') {
      const next = raw[i + 1];
      if (next && next[0] === 'release' && next[1] === el) {
        // release() = pause + release: one stop
        if (el.started) { el.started = false; out.push(['stop', kind, asset]); }
        i += 1;
      } else if (el.started && !el.paused) {
        el.paused = true;
        out.push(['pause', kind]);
      }
    } else if (k === 'release') {
      if (el.started) { el.started = false; out.push(['stop', kind, asset]); }
    }
  }
  return out;
}

function runPort(script) {
  const tracks = [];
  for (let id = 1596; id <= 1682; id += 1) tracks.push({ assetId: id, record: id, kind: id < 1618 ? 'bgm' : 'sfx', index: 0 });
  const host = createRoP4AudioHost({ tracks, srcFor: (t) => `asset:${t.assetId}` });
  host.setOptionBytes({ bgm: script.bgmOpt, sfx: script.sfxOpt });
  const raw = [];
  const player = createRoP4AudioPlayer({ createAudio: (src) => new RecEl(src, raw) });
  let bgmOpt = script.bgmOpt;
  let sfxOpt = script.sfxOpt;
  const results = [];
  const apply = (descriptors) => {
    for (const d of descriptors) {
      if (d.kind === 'bgm') player.playBgm(d);
      else if (d.kind === 'sfx') player.playSfx(d);
    }
  };
  for (const op of script.ops) {
    raw.length = 0;
    switch (op[0]) {
      case 'opt': bgmOpt = op[1]; sfxOpt = op[2]; host.setOptionBytes({ bgm: bgmOpt, sfx: sfxOpt }); break;
      case 'bgm': {
        const id = s8(op[1]);
        apply(host.consumeEffects([{ type: 'bgm', bgmId: id, mode: id === 100 ? 'restore' : id < 0 ? 'stop' : 'play' }]));
        break;
      }
      case 'sfx': apply(host.consumeEffects([{ type: 'sound', soundId: op[1] + 0x652 }])); break;
      case 'stop': apply(host.consumeEffects([{ type: 'soundStop' }])); break;
      case 'scene': host.setSceneDefaultBgm(op[1]); apply(host.consumeEffects([])); break;
      case 'lastReq': apply(host.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }])); break;
      case 'pause': player.suspend(); break;
      case 'resume': player.resume({ bgm: s8(bgmOpt) !== 0, sfx: s8(sfxOpt) !== 0 }); break;
      default: throw new Error(op[0]);
    }
    results.push(foldPortLog(raw));
  }
  return results;
}

/** Native events with the `vol` entries folded into the following play (gain via the APK rule). */
function foldNative(events) {
  const out = [];
  let pendingVol = { music: null, sound: null };
  for (const e of events) {
    if (e[0] === 'vol') { pendingVol[e[1]] = e[2]; continue; }
    if (e[0] === 'play') {
      const type = e[1] === 'bgm' ? 'music' : 'sound';
      const gain = pendingVol[type] === null ? 1 : apkGain(pendingVol[type]);
      out.push(['play', e[1], e[2], e[3], gain]);
      pendingVol = { music: null, sound: null };
    } else out.push(e);
  }
  return out;
}

test('boot: the SoundMgr ctor preloads the 65-slot effect bank at volume 100 (SM_LoadEffectSound @0xc923c)', () => {
  for (const s of fixture.scripts) {
    assert.equal(s.boot.creates, 65);
    assert.equal(s.boot.vol100, 65);
  }
});

test('Unicorn replay: 160 randomised op / option / pause / scene / replay scripts give the identical audible event stream', () => {
  let steps = 0;
  fixture.scripts.forEach((script, si) => {
    const port = runPort(script);
    script.steps.forEach((st, i) => {
      steps += 1;
      assert.deepEqual(port[i], foldNative(st.events),
        `script ${si} step ${i} ${JSON.stringify(st.op)} (opts bgm=${script.bgmOpt} sfx=${script.sfxOpt})`);
    });
  });
  assert.ok(steps > 4000, `replayed ${steps} steps`);
});
