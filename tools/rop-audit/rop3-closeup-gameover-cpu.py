#!/usr/bin/env python3
"""rop3-closeup-gameover-cpu.py — run the ORIGINAL event close-up and gameover
draws of the RoP3 guest (.analysis/rop3/native/guest3.arm32) on a real 240x400
RGB565 LCD and write the pixel vectors the port painters are replayed against:

    python3 tools/rop-audit/rop3-closeup-gameover-cpu.py [--closeup] [--gameover]

  --closeup  -> tests/fixtures/rop3-event-closeup/native-pixels.json
               (tests/rop3-event-closeup.test.js)
  --gameover -> tests/fixtures/rop3-gameover-endings-faithful/gov-native-pixels.json
               (tests/rop3-gameover-endings-faithful.test.js)
  (no flag = both)

Screen: DM_Initialize @0x3f5e0 runs in full over a MIDASKernelManager whose
screen descriptor (+0x4e0: w, h, stride, depth 16, fb) is the only platform
state (tools/rop-audit/rop3-primitives-cpu.py contract); MC_grpSetContext and
MC_grpGetPixelFromRGB are the guest's own code (the DM pen / 565 pack), not the
rop3_guest stubs. Every drawing callee below is executed, none emulated.

Close-up (P3-C22): DM_makeOffScreenBuffer @0x3bf6c builds lcdG[1]; per staged
ic/IMG_CU_NN record the two loads of EventMgr_loadCloseImage @0x4a4ac are run
(GM_LoadImage(_imgCloseUp, "ic/IMG_CU_%02d") @0x4a4ec, Gbm_CreateGbmData(
_cCloseUpFrame, "ic/MGR_CU") @0x4a500, records via UM_LoadRes); the snapshot
is the LCG seed (x = x*1103515245+12345, word = x>>16, x0 = 0x3e — the same
seed the minigame vectors use) written into the offscreen buffer, the LCD is
zeroed, then the real EventMgr_drawCloseUp @0x4684c runs (MC_grpCopyFrameBuffer
-> internalGrpCopyFrameBuffer, GameFrame_drawCloseUpImage @0x50b64,
Gbm_DrawGbmImg, DM_FillRectRGB, GM_DrawEffect / DM_DrawEffect ->
GM_DrawEffectClip @0x5bd60 and its leaves). The GM_DrawEffect / DM_DrawEffect
arguments and the leaf each one reached (GM_DrawImageRotateClip @0x5afcc = the
plain copy, GM_DrawImageBlendingRotateClip @0x5b27c = the 565 blending leaf)
are logged.

Gameover (P3-C36): EventMgr_loadGameOver(0) @0x43914 (GM_LoadImage
i/IMG_GO_GRA, SP_loadSpResS s/SPR_GOV + i/MGR_GOV), then EventMgr_drawGameOver
@0x442a8 once per frame until em+0x503 reaches 3 (QuickSave_OnMsgOpen is the
only stub: it opens the save modal). Each frame's 565 words are hashed; the
state / counter / sprite cell are read before the draw.
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop3_guest as G  # noqa: E402
from unicorn import UC_HOOK_CODE  # noqa: E402
from unicorn import arm_const as A  # noqa: E402

ROOT = G.ROOT
W, H = 240, 400
SEED = 0x3e
OUT_CLOSEUP = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-event-closeup', 'native-pixels.json')
OUT_GAMEOVER = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-gameover-endings-faithful', 'gov-native-pixels.json')
GENERATOR = 'tools/rop-audit/rop3-closeup-gameover-cpu.py'
s8, s32 = G.s8, G.s32


def binary_sha256():
    return hashlib.sha256(_Path(G.BIN).read_bytes()).hexdigest()


def seed_words():
    out, x = [], SEED
    for _ in range(W * H):
        x = (x * 1103515245 + 12345) & 0xffffffff
        out.append(x >> 16)
    return struct.pack('<%dH' % (W * H), *out)


def new_guest():
    G.Guest3.HEAP_SIZE = 0x1000000
    g = G.Guest3()
    g.stub('MC_grpGetPixelFromRGB', lambda mu: None)  # fall through into the guest's own 565 pack
    g.stub('MC_grpSetContext', lambda mu: None)  # fall through into the guest's own pen/context setter
    S = g.syms
    fb = g.alloc(W * H * 2)
    kern = g.alloc(0x700)
    g.uc.mem_write(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, fb))
    g.w32(kern + 0x4f4, 16)
    g.w32(S['_ZN18MIDASKernelManager8instanceE'], kern)
    g.call('DM_Initialize')
    lcd = S['_lcdG']
    assert g.r8(lcd + 0x86) == 1, 'DM_Initialize must select the 565 arm'
    assert g.r32(g.r32(lcd) + 0x10) == fb, 'lcdG[0] is the screen descriptor'
    g.fb = fb
    return g


def leaf_log(g):
    """Log GM_DrawEffect / DM_DrawEffect arguments and the leaf each call reaches."""
    S = g.syms
    calls = []

    def entry(name):
        def hook(mu, addr, size, _):
            sp = mu.reg_read(A.UC_ARM_REG_SP)
            st = struct.unpack('<13I', bytes(mu.mem_read(sp, 52)))
            calls.append({'fn': name, 'x': s32(g.reg(1)), 'y': s32(g.reg(2)), 'flip': st[5] & 0xff, 'angle': s32(st[6]),
                          'scaleX': s32(st[7]), 'scaleY': s32(st[8]), 'blend': st[9] & 0xff, 'alpha': st[10] & 0xff,
                          'sel': st[11] & 0xff, 'anchor': s32(st[12]), 'leaf': None})
        return hook

    def leaf(name):
        def hook(mu, addr, size, _):
            if calls and calls[-1]['leaf'] is None:
                calls[-1]['leaf'] = name
        return hook

    for name in ('GM_DrawEffect', 'DM_DrawEffect'):
        g.uc.hook_add(UC_HOOK_CODE, entry(name), begin=S[name], end=S[name])
    for name in ('GM_DrawImageRotateClip', 'GM_DrawImageBlendingRotateClip'):
        g.uc.hook_add(UC_HOOK_CODE, leaf(name), begin=S[name], end=S[name])
    return calls


def put_cstr(g, s):
    p = g.alloc(len(s) + 1)
    g.uc.mem_write(p, s.encode('latin1') + b'\0')
    return p


def closeup_vectors():
    g = new_guest()
    S = g.syms
    lcd = S['_lcdG']
    g.call('DM_makeOffScreenBuffer')
    off = g.r32(lcd + 4)
    assert struct.unpack('<4I', bytes(g.uc.mem_read(off, 16))) == (W, H, W * 2, 16), 'MC_grpCreateOffScreenFrameBuffer layout'
    offpix = g.r32(off + 0x10)
    cu, cuf = S['_imgCloseUp'], S['_cCloseUpFrame']
    g.call('Gbm_CreateGbmData', cuf, put_cstr(g, 'ic/MGR_CU'))
    seed = seed_words()
    calls = leaf_log(g)
    names = sorted(n for n in g.rec_by_name if n.startswith('ic/IMG_CU_'))
    mark = g.brk
    out = []
    for name in names:
        g.brk = mark
        g.uc.mem_write(cu, b'\0' * 24)
        g.call('GM_LoadImage', cu, put_cstr(g, name))
        iw, ih = g.r16(cu + 2), g.r16(cu + 4)
        g.uc.mem_write(offpix, seed)
        g.uc.mem_write(g.fb, b'\0' * (W * H * 2))
        del calls[:]
        g.call('EventMgr_drawCloseUp')
        fb = bytes(g.uc.mem_read(g.fb, W * H * 2))
        changed = sum(1 for i in range(0, W * H * 2, 2) if fb[i:i + 2] != seed[i:i + 2])
        out.append({'id': int(name[-2:]), 'record': name, 'w': iw, 'h': ih,
                    'sha256': hashlib.sha256(fb).hexdigest(), 'changed': changed, 'effects': [dict(c) for c in calls]})
        print(name, iw, ih, 'changed', changed, [(c['fn'], c['x'], c['y'], c['blend'], c['alpha'], c['leaf']) for c in calls])
    head = {'generator': GENERATOR + ' --closeup', 'binary_sha256': binary_sha256(), 'lcd': [W, H], 'seed': SEED,
            'seedSha256': hashlib.sha256(seed).hexdigest(), 'frame': 'ic/MGR_CU'}
    return head, 'results', out


def gameover_vectors():
    g = new_guest()
    S = g.syms
    em, spr = S['_eventManager'], S['_cSprGameOver']
    g.stub('QuickSave_OnMsgOpen', lambda mu: g.ret(0))
    g.w32(spr, 0)
    g.call('EventMgr_loadGameOver', 0)
    calls = leaf_log(g)
    frames = []
    for _ in range(200):
        st = s8(g.r8(em + 0x503))
        if st == 3:
            break
        before = {'state': st, 'counter': s8(g.r8(em + 0x504)), 'cell': s8(g.r8(spr + 0x40))}
        g.uc.mem_write(g.fb, b'\xa5' * (W * H * 2))  # EventMgr_drawGameOver must cover the whole LCD itself
        del calls[:]
        g.call('EventMgr_drawGameOver')
        fb = bytes(g.uc.mem_read(g.fb, W * H * 2))
        # EventMgr_drawGra @0x4414c: the strip tiles are this frame's GM_DrawEffect calls
        # (SP_drawSprite's parts go through DM_DrawEffect / DM_DrawImage*).
        strip = [c for c in calls if c['fn'] == 'GM_DrawEffect']
        keys = ('y', 'flip', 'angle', 'scaleX', 'scaleY', 'blend', 'alpha', 'sel', 'anchor', 'leaf')
        assert strip and all(all(c[k] == strip[0][k] for k in keys) for c in strip), 'one GM_DrawEffect shape per strip'
        frames.append({**before, 'sha256': hashlib.sha256(fb).hexdigest(),
                       'strip': {'xs': [c['x'] for c in strip], **{k: strip[0][k] for k in keys}}})
    print('frames', len(frames), {k: sum(1 for f in frames if f['state'] == k) for k in (0, 1, 2)})
    print('strip', frames[3]['strip'] if len(frames) > 3 else None)
    head = {'generator': GENERATOR + ' --gameover', 'binary_sha256': binary_sha256(), 'lcd': [W, H]}
    return head, 'frames', frames


def write(path, vectors):
    """One header key per line, then one compact row per vector."""
    head, key, rows = vectors
    lines = ['{'] + [' %s: %s,' % (json.dumps(k), json.dumps(v)) for k, v in head.items()]
    lines.append(' %s: [' % json.dumps(key))
    lines.append(',\n'.join('  ' + json.dumps(r, separators=(',', ':')) for r in rows))
    lines += [' ]', '}', '']
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write('\n'.join(lines))
    with open(path, encoding='utf8') as _f:
        json.load(_f)
    print('wrote', os.path.relpath(path, ROOT))


def main():
    args = set(sys.argv[1:])
    both = not (args & {'--closeup', '--gameover'})
    if both or '--closeup' in args:
        write(OUT_CLOSEUP, closeup_vectors())
    if both or '--gameover' in args:
        write(OUT_GAMEOVER, gameover_vectors())


if __name__ == '__main__':
    main()
