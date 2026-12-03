#!/usr/bin/env python3
"""rop4-audio-cpu.py - run the RoP4 guest's SoundMgr on the real instruction words
(libroomofprey4.arm32) and write tests/fixtures/rop4-parity-audio/audio-vectors.json
(replayed by tests/rop4-parity-audio.test.js through src/render/rop4/audio-host.js).

Routines executed with their REAL callees:
  SoundMgr::SoundMgr @0xc932c (Init @0xc90b8 + SM_LoadEffectSound @0xc923c: the 65-slot effect bank)
  EventMgr::SetPlayBg @0x83558 (op108: stop / restore-default / PlaySound(id+0x63c, -1, 0))
  GameFrame::PlayGameBgMusic @0x945ec (the options / inventory / system-menu replay of [_cGVar+7])
  SoundMgr::PlaySound @0xc9574 (op109 arm: r1 = u8 + 0x652, r2 = 1)  /  StopSound @0xc9570
  SoundMgr::SM_Pause @0xc93fc / SM_Resume @0xc9380
  SM_PlayBgmSound @0xc949c, SM_PlayEffSound @0xc9444, SM_StopBgmSound @0xc9544, SM_StopEffectSound
  @0xc9514, SM_LoadBGMSound @0xc91ac, SM_FreeBGMSound @0xc917c, SM_SetBgmVolume / SM_SetEffectVolume,
  MC_mdaClipSetVolume @0xd90f0 (its AndroidService setters are the recording stubs)
Only the platform layer is stubbed (MC_mdaClipCreate, MC_mdaPlay / Stop / Pause / Resume / ClipFree,
CUSTOM_mdaClipPutDataByFile, MC_knlSprintk, AndroidService set*Volume / getInstance): every stub appends
to the call log, which the generator normalises into AUDIBLE events (play / stop / pause / resume per voice).

Also dumps the APK side of the volume path (AudioBridge.volume / outputGain / readAudioGainOverride, the
AUDIO_ON_GAIN_PERCENT manifest value) from classes.dex so the gain rule is derived, not assumed.
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-audio', 'audio-vectors.json')
rng = random.Random(0x41554449)

g = G.Guest()
log = []
clips = {}          # handle -> dict(type, file)
nxt = [0x40000000]
MIME_TYPE = {b'AUDIOTRACK': 1, b'MEDIAPLAYER': 2, b'SOUNDPOOL': 3}


def cstr(a):
    s = b''
    while g.r8(a):
        s += bytes([g.r8(a)])
        a += 1
    return s


def clip_create(gg):
    mime = cstr(gg.reg(0))
    h = gg.alloc(0x20)
    gg.w32(h, MIME_TYPE[mime])
    clips[h] = {'type': MIME_TYPE[mime], 'file': None}
    log.append(['create', h, MIME_TYPE[mime]])
    return h


def sprintk(gg):
    buf, fmt, arg = gg.reg(0), gg.reg(1), gg.reg(2)
    assert cstr(fmt) == b'df%04d_0', cstr(fmt)
    s = b'df%04d_0' % arg
    gg.wbytes(buf, s + b'\0')
    return len(s)


def put_data(gg):
    h = gg.reg(0)
    name = cstr(gg.reg(1)).decode()
    clips[h]['file'] = int(name[2:6])
    log.append(['put', h, clips[h]['file']])
    return 0


def mk(name, key):
    def f(gg):
        log.append([key, gg.reg(0)] + ([gg.reg(1)] if key == 'play' else []))
        return 0
    g.stub(name, f)


g.stub('MC_mdaClipCreate', clip_create)
g.stub('MC_knlSprintk', sprintk)
g.stub('CUSTOM_mdaClipPutDataByFile', put_data)
mk('MC_mdaPlay', 'play')
mk('MC_mdaStop', 'stop')
mk('MC_mdaClipFree', 'free')
mk('MC_mdaPause', 'pause')
mk('MC_mdaResume', 'resume')
g.stub('AndroidService::getInstance()', lambda gg: gg.EXT)
g.stub('AndroidService::setMusicVolume(int)', lambda gg: log.append(['vol', 'music', G.s32(gg.reg(1))]) or 0)
g.stub('AndroidService::setSoundVolume(int)', lambda gg: log.append(['vol', 'sound', G.s32(gg.reg(1))]) or 0)
g.stub('AndroidService::setVolume(int)', lambda gg: log.append(['vol', 'audiotrack', G.s32(gg.reg(1))]) or 0)

# _cVar option bytes (FS+0x12 base): the BGM byte is +0x13, the SFX byte +0x14 (rec +1 / +2)
cvar = g.addr('_cVar')
mgr = g.alloc(0x140)
scene = g.alloc(0x40)
g.w32(g.cG + 0xb0, mgr)
g.w32(g.cG + 0x9c, scene)


def reset(bgm_opt, sfx_opt):
    log.clear()
    clips.clear()
    g.wbytes(mgr, bytes(0x140))
    g.w8(cvar + 0x13, bgm_opt)
    g.w8(cvar + 0x14, sfx_opt)
    g.w8(g.cG + 7, 0)
    g.call(0xc932c, mgr)   # SoundMgr::SoundMgr (Init + SM_LoadEffectSound)


# ------------------------------------------------------------------ normaliser
class Voices:
    """Audible-event view of the native call log."""

    def __init__(self):
        self.playing = {}   # handle -> {'paused': bool}

    def feed(self, entries):
        ev = []
        for e in entries:
            k = e[0]
            if k in ('create', 'put', 'vol'):
                if k == 'vol':
                    ev.append(['vol', e[1], e[2]])
                continue
            h = e[1]
            c = clips.get(h)
            kind = 'bgm' if c and c['type'] == 2 else 'sfx'
            asset = c['file'] if c else None
            if k == 'play':
                self.playing[h] = {'paused': False}
                ev.append(['play', kind, asset, e[2]])
            elif k in ('stop', 'free'):
                if h in self.playing:
                    del self.playing[h]
                    ev.append(['stop', kind, asset])
            elif k == 'pause':
                v = self.playing.get(h)
                if v is not None and not v['paused']:
                    v['paused'] = True
                    ev.append(['pause', kind])
            elif k == 'resume':
                v = self.playing.get(h)
                if v is not None and v['paused']:
                    v['paused'] = False
                    ev.append(['resume', kind])
        return ev


def run_script(ops, bgm_opt, sfx_opt):
    reset(bgm_opt, sfx_opt)
    vo = Voices()
    # effect bank load: 65 slots, volume 100 each (`mov r1,#0x64 @0xc92d8`)
    boot = [list(e) for e in log]
    vo.feed(boot)
    steps = []
    for op in ops:
        log.clear()
        k = op[0]
        if k == 'opt':
            g.w8(cvar + 0x13, op[1])
            g.w8(cvar + 0x14, op[2])
        elif k == 'bgm':    # EventMgr::SetPlayBg(s8)
            g.call('EventMgr::SetPlayBg(signed char)', 0, op[1] & 0xffffffff)
        elif k == 'sfx':    # op109 tail: SoundMgr::PlaySound(u8 + 0x652, 1, 0)
            g.call('SoundMgr::PlaySound(short, int, int)', mgr, (op[1] + 0x652) & 0xffffffff, 1)
        elif k == 'stop':
            g.call('SoundMgr::StopSound()', mgr)
        elif k == 'pause':
            g.call('SoundMgr::SM_Pause()', mgr)
        elif k == 'resume':
            g.call('SoundMgr::SM_Resume()', mgr)
        elif k == 'scene':  # Map::LoadSceneInfo @0xab47c store, StopSound @0xab4a8 on the 0xFF sentinel
            g.w8(scene + 2, op[1])
            if op[1] == 0xff:
                g.call('SoundMgr::StopSound()', mgr)
        elif k == 'lastReq':  # GameFrame::PlayGameBgMusic @0x945ec
            g.call('GameFrame::PlayGameBgMusic()', 0)
        else:
            raise KeyError(k)
        ev = vo.feed([list(e) for e in log])
        steps.append({'op': op, 'events': ev, 'reqByte': g.r8(g.cG + 7), 'bgmActive': g.r8(mgr + 0x10d),
                      'bgmId': g.r8(mgr + 0x10b), 'effSlot': g.r8(mgr + 0x108), 'pauseFlag': g.r8(mgr + 0x10e)})
    return {'bgmOpt': bgm_opt, 'sfxOpt': sfx_opt, 'ops': ops, 'boot': {'creates': sum(1 for e in boot if e[0] == 'create'),
            'vol100': sum(1 for e in boot if e[0] == 'vol' and e[2] == 100)}, 'steps': steps}


out = {'scripts': []}
BGM_IDS = [-1, -1, 0, 1, 2, 5, 6, 7, 17, 21, 22, 30, 99, 100, 100, 127, -128]
SFX_BYTES = [0, 1, 2, 5, 17, 40, 63, 64, 65, 80, 200, 255, 0x40, 0x3f]
for n in range(160):
    bo = rng.choice([1, 1, 1, 0, 2, 255])
    so = rng.choice([1, 1, 1, 0, 2, 255])
    # a scene load (default BGM byte) and one op108 always precede the rest (the host's `unknown` initial
    # state is never observable in game: every room entry runs LoadSceneInfo first)
    ops = [['scene', rng.choice([0xff, 0, 3, 6, 21])], ['bgm', rng.choice(BGM_IDS)]]
    for _ in range(rng.randrange(6, 40)):
        r = rng.random()
        if r < 0.28:
            ops.append(['bgm', rng.choice(BGM_IDS)])
        elif r < 0.52:
            ops.append(['sfx', rng.choice(SFX_BYTES)])
        elif r < 0.60:
            ops.append(['stop'])
        elif r < 0.70:
            ops.append(['pause'])
        elif r < 0.80:
            ops.append(['resume'])
        elif r < 0.86:
            ops.append(['opt', rng.choice([1, 1, 0, 2, 255]), rng.choice([1, 1, 0, 2, 255])])
        elif r < 0.93:
            ops.append(['scene', rng.choice([0xff, 0xff, 0, 3, 6, 21, 22, 0x80])])
        else:
            ops.append(['lastReq'])
    out['scripts'].append(run_script(ops, bo, so))

# ------------------------------------------------------------------ APK side of the volume path
import subprocess  # noqa: E402
dis = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rop4_dex_dis.py')


def dex(method):
    p = subprocess.run([sys.executable, dis, 'dis', 'AudioBridge;', method], capture_output=True, text=True)
    return [ln.strip() for ln in p.stdout.split('\n') if ln.strip() and not ln.startswith('CLASS')]


import re  # noqa: E402
import struct  # noqa: E402
import zipfile  # noqa: E402

with zipfile.ZipFile(os.path.join(G.ROOT, 'roomofprey4_64bit_v6.apk')) as apk:
    manifest = apk.read('AndroidManifest.xml')
# binary-XML walk: the meta-data AUDIO_ON_GAIN_PERCENT value (int) and the activity screenOrientation
off = 8
sc = struct.unpack_from('<I', manifest, off + 4)[0]
n = struct.unpack_from('<I', manifest, off + 8)[0]
flags = struct.unpack_from('<I', manifest, off + 16)[0]
sstart = struct.unpack_from('<I', manifest, off + 20)[0]
soffs = [struct.unpack_from('<I', manifest, off + 28 + 4 * i)[0] for i in range(n)]


def mstr(i):
    p = off + sstart + soffs[i]
    if flags & 0x100:
        l = manifest[p]
        p += 1
        if l & 0x80:
            p += 1
        l2 = manifest[p]
        p += 1
        if l2 & 0x80:
            l2 = ((l2 & 0x7f) << 8) | manifest[p]
            p += 1
        return manifest[p:p + l2].decode()
    l = struct.unpack_from('<H', manifest, p)[0]
    return manifest[p + 2:p + 2 + 2 * l].decode('utf-16le')


strs = [mstr(i) for i in range(n)]
meta = {}
o = off + sc
cur_meta = None
while o < len(manifest):
    t, sz = struct.unpack_from('<HxxI', manifest, o)[0], struct.unpack_from('<I', manifest, o + 4)[0]
    if t == 0x102:
        nm = struct.unpack_from('<I', manifest, o + 20)[0]
        name = strs[nm] if nm < n else None
        ac = struct.unpack_from('<H', manifest, o + 28)[0]
        attrs = {}
        for k in range(ac):
            a = o + 36 + 20 * k
            an, raw = struct.unpack_from('<II', manifest, a + 4)
            typ = manifest[a + 15]
            val = struct.unpack_from('<I', manifest, a + 16)[0]
            attrs[strs[an]] = {'raw': strs[raw] if raw != 0xffffffff and raw < n else None, 'type': typ, 'value': val}
        if name == 'meta-data':
            meta[attrs['name']['raw']] = attrs['value']
        if name == 'activity':
            meta['screenOrientation'] = attrs.get('screenOrientation')
    o += sz
out['apk'] = {
    'volume': dex('volume'), 'outputGain': dex('outputGain'), 'readAudioGainOverride': dex('readAudioGainOverride'),
    'applyMusicVolume': dex('applyMusicVolume'), 'applySoundVolume': dex('applySoundVolume'),
    'playSound': dex('playSound'), 'vibration': dex('vibration'),
    'manifestGainPercent': meta.get('io.github.kimd0.modernroomofprey.AUDIO_ON_GAIN_PERCENT'),
    'screenOrientation': meta.get('screenOrientation'),
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, len(out['scripts']), 'scripts', sum(len(s['steps']) for s in out['scripts']), 'steps')
