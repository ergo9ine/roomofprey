#!/usr/bin/env python3
"""rop3-faces-cpu.py — run the RoP3 guest's dialogue FACE machine on the real
instruction words and write the golden vectors that
tests/rop3-parity-faces.test.js replays through src/render/rop3/faces.js.

    python3 tools/rop-audit/rop3-faces-cpu.py [tests/fixtures/rop3-parity-faces/native-vectors.json]

Corpus: every function chunk of public/assets3/maps.json that runs a face
textbox (op49 setTextBoxWithFace @0x43c04 / op50 setTextBoxCenterFace
@0x43b74); its op49/50/51/52/56 subsequence is replayed IN ORDER through
EventMgr_setTextScript @0x4a5xx (op51 = EventMgr_releaseAllFaceData @0x436e0)
after EventMgr_releaseFaceAll @0x43618 (the event-end reset, EventMgr_tick
@0x4bdd8 / initTemp @0x49cc8). Every box types a fixed string (three
variants: plain, a '`' pause, an "'2" slow-speed run) frame by frame
(EventMgr_tickMovie @0x49d48 + EventMgr_drawText @0x48874) and is closed by OK
a few frames after it is fully typed (paused boxes get OK at once).

Recorded per frame (real code, nothing stubbed on the face path):
  - every SP_drawSprite @0x8af58 issued by EventMgr_drawNormalFace @0x48494:
    [face, action, cell, x, y, flags, returned cell];
  - every EventMgr_setBright @0x483e8 call [face, level] and the bright cache
    em+0x40c+face after the frame;
  - the 18 slot bytes em+0xbf..+0xd0, em+0xd8, em+0xbe, em+0xbd;
  - the name box (EventMgr_drawNameBox @0x46f88): its DM_DrawEffect args
    [x, y, gbmChild, mode(sp+0x14), angle(sp+0x18)], HF_SetColor and the
    outline-text call [x, y, text(cp949->utf8), colour, anchor].
Stubbed: the pixel leaves (DM_DrawImage / DM_DrawImageMirror / DM_DrawEffect
— geometry only), the string fetchers, Map_getShow* (240x400).
"""
import hashlib
import json
import os
import random
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_dlg_guest import ROOT, s8, s16, s32  # noqa: E402
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location('rop3_dialogue_cpu', os.path.join(os.path.dirname(__file__), 'rop3-dialogue-cpu.py'))
_dlg = importlib.util.module_from_spec(_spec)
sys.argv, _argv = sys.argv[:1], sys.argv
_spec.loader.exec_module(_dlg)
sys.argv = _argv

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-faces', 'native-vectors.json')
TEXTS = ['가나다라마바사아자', '가나다`라마바', "가'2나다라마", '가#3나다`라#1마바']
FACE_OPS = (49, 50, 51, 52, 56)

SEQ_JS = r"""
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const out = [];
for (const sc of m.scenes) for (const ch of sc.functions.chunks) {
  const ops = decodeRoP3FunctionChunk(ch.hex, { mapId: sc.id, chunkId: ch.id })
    .filter((i) => [49, 50, 51, 52, 56].includes(i.opcode)).map((i) => [i.opcode, ...i.operands]);
  if (ops.some((o) => o[0] === 49 || o[0] === 50)) out.push({ scene: sc.id, chunk: ch.id, ops });
}
process.stdout.write(JSON.stringify(out));
"""


class Faces(_dlg.Dlg):
    HEAP_SIZE = 0x8000000  # 128 MB: the bump heap never frees face reloads

    def __init__(self):
        super().__init__(keep=('EventMgr_drawNormalFace', 'EventMgr_drawNameBox'))
        self.call('ItemData_loadItemData')
        self.call('Text_loadText', 3, self.put_cstr(b't/T_GAME'))
        self.frame_rec = []
        em = self.em
        self.stub('DM_DrawImage', lambda mu: self.ret(0))
        self.stub('DM_DrawImageMirror', lambda mu: self.ret(0))
        self.stub('DM_DrawEffect', self._effect)
        self.stub('HF_SetColor', self._setcolor)
        self.stub('ItemData_DrawOutlineTextAnchor', lambda mu: self._otext(mu, 'item'))
        self.stub('HF_DrawTextOutline', lambda mu: self._otext(mu, 'hf'))
        self.color = 0
        base = em + 0xdc
        sp = self.syms['SP_drawSprite']
        self.uc.hook_add(4, self._sp_in, begin=sp, end=sp)
        for a in (0x48594, 0x486c4):  # the instruction after each `bl SP_drawSprite`
            self.uc.hook_add(4, self._sp_out, begin=a, end=a)
        sb = self.syms['EventMgr_setBright']
        self.uc.hook_add(4, lambda mu, a, sz, _: self.frame_rec.append(['bright', s32(self.reg(0)), s32(self.reg(1))]), begin=sb, end=sb)
        self.base = base

    def _sp_in(self, mu, a, sz, _):
        lr = self.reg_lr()
        if not (0x48494 <= lr < 0x48874):
            return
        face = (self.reg(1) - self.base) // 0x44
        self.frame_rec.append(['sp', face, s32(self.reg(2)), s8(self.sp_arg(0) & 0xff), s32(self.sp_arg(1)), s32(self.sp_arg(2)), self.sp_arg(3)])

    def _sp_out(self, mu, a, sz, _):
        self.frame_rec[-1].append(s32(self.reg(0)))

    def reg_lr(self):
        from unicorn import arm_const as A
        return self.uc.reg_read(A.UC_ARM_REG_LR)

    def _effect(self, mu):
        lr = self.reg_lr()
        if 0x46f88 <= lr < 0x47444:
            # r3 = the gbm's first word (the child tag the fake GUI array stores)
            self.frame_rec.append(['nbEff', s32(self.reg(1)), s32(self.reg(2)), self.reg(3) & 0xffff,
                                   s32(self.sp_arg(5)), s32(self.sp_arg(6)), s32(self.sp_arg(11)), s32(self.sp_arg(12))])
        self.ret(0)

    def _setcolor(self, mu):
        self.color = self.reg(0) & 0xffffff
        self.ret(0)

    def _otext(self, mu, kind):
        txt = self.cstr(self.reg(3)).decode('cp949', 'replace')
        if kind == 'item' and self.sp_arg(2) & 0xff:  # flag 1: [len][bytes] (@0x6a344-0x6a384)
            txt = self.pascal(self.reg(3))
        if kind == 'item':
            self.frame_rec.append(['nbText', s32(self.reg(1)), s32(self.reg(2)), txt, self.sp_arg(0) & 0xffffff, s32(self.sp_arg(1)), s32(self.sp_arg(2)), self.color])
        else:
            self.frame_rec.append(['nbText', s32(self.reg(1)), s32(self.reg(2)), txt, self.sp_arg(0) & 0xffffff, s32(self.sp_arg(1)), -1, self.color])
        self.ret(0)

    def pascal(self, a):
        n = self.r8(a)
        return bytes(self.uc.mem_read(a + 1, n)).decode('cp949', 'replace')

    def slots(self):
        em = self.em
        return [s8(self.r8(em + 0xbf + k)) for k in range(18)] + [s32(self.r32(em + 0xd8)), s8(self.r8(em + 0xbe)), self.r8(em + 0xbd)]

    def bright_cache(self):
        return [s8(self.r8(self.em + 0x40c + f)) for f in range(12)]

    def reset_event(self):
        self.call('EventMgr_releaseFaceAll')

    def run_op(self, op, operands, text, max_frames=80):
        em = self.em
        if op == 51:
            self.call('EventMgr_releaseAllFaceData')
            return {'op': op, 'operands': operands, 'after': self.slots()}
        mf = self.call('MainFrame_Get')
        self.set_text(text.encode('cp949'))
        self.call('EventMgr_initTextBox')
        self.w8(em + 0x17, 0)
        self.w8(em + 0xbc, 0)
        self.w8(em + 0x8, op)
        for k, v in enumerate(operands):
            self.w8(em + 0xe + k, v)
        self.call('EventMgr_setTextScript', op)
        rows = []
        after_full = 0
        for f in range(max_frames):
            self.w32(mf, self.mframe)
            self.mframe += 1
            self.call('EventMgr_tickMovie')
            if self.em_get('id') < 0:
                break
            self.frame_rec = []
            self.call('EventMgr_drawText')
            pause = s8(self.r8(self.syms['_iPauseState']))
            cur, pl = self.em_get('cursor'), self.em_get('pagelen')
            row = {'mf': self.mframe - 1, 'cur': cur, 'pl': pl, 'pause': pause,
                   'spd': [self.r8(em + 0x8a), s8(self.r8(em + 0x8b))],
                   'rec': self.frame_rec, 'slots': self.slots(), 'bc': self.bright_cache()}
            press = False
            if pause == 1:
                press = True
            elif cur >= pl:
                after_full += 1
                press = after_full >= 4
            if press:
                self.call('EventMgr_keyPressedInTextBox')
                row['key'] = 1
            rows.append(row)
        return {'op': op, 'operands': operands, 'text': text, 'frames': rows}


def frame_row(f):
    sl = list(f['slots'])
    for b in (0, 9):  # an empty slot's byte 6 may be op51's stack garbage (@0x43704): unread, masked
        if sl[b] == -1:
            sl[b + 6] = -1
    return [f['mf'], f['cur'], f['pl'], f['pause'], f['rec'], sl[0:7] + sl[9:16] + sl[18:21], f['bc'], f.get('key', 0)]


def main():
    seqs = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', SEQ_JS], cwd=ROOT))
    g = Faces()
    g.mframe = 0
    rnd = random.Random(7)
    limit = int(os.environ.get('ROP3_FACES_LIMIT', '0')) or len(seqs)
    out_seqs = []
    names = {}
    for n, s in enumerate(seqs[:limit]):
        if n and n % 150 == 0:
            g = Faces()  # the bump heap never frees (SP_loadSpResS reloads)
        g.reset_event()
        g.w8(g.em + 0xd1, 0xff)  # setPrintPDir: no previous speaker, left tag next
        g.w8(g.em + 0xd2, 0)
        for f in range(12):  # the bright cache of an UNLOADED face is stale and never read (setBright @0x4841c)
            g.w8(g.em + 0x40c + f, 0)
        g.mframe = rnd.randrange(2)  # both MainFrame parities at box start
        start = g.mframe
        runs = []
        for k, o in enumerate(s['ops']):
            r = g.run_op(o[0], o[1:], TEXTS[(n + k) % len(TEXTS)])
            if 'frames' in r:
                runs.append([r['op'], r['operands'], (n + k) % len(TEXTS), [frame_row(f) for f in r['frames']]])
            else:
                runs.append([r['op'], r['operands'], -1, [r['after'][0:6] + r['after'][9:15]]])  # byte 6 = stack garbage (@0x43704-0x43714)
        e = {'scene': s['scene'], 'chunk': s['chunk'], 'start': start,
             'sha1': hashlib.sha1(json.dumps(runs, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()}
        if n < 40 or str(n) in os.environ.get('ROP3_FACES_FULL', '').split(','):
            e['runs'] = runs
        e['ops'] = s['ops']
        out_seqs.append(e)
        if n % 50 == 0:
            print(n, len(seqs), file=sys.stderr)
    # the name strings drawNameBox can fetch (ItemData_getCharName / Text_getText(3, n))
    for cid in range(0, 100):
        names['char:%d' % cid] = g.pascal(g.call('ItemData_getCharName', cid & 0xffffffff)) if 0 <= cid < 100 else None
    for t in range(0, 16):
        names['text:3:%d' % t] = g.cstr(g.call('Text_getText', 3, t)).decode('cp949', 'replace')
    names = {k: v for k, v in names.items() if v is not None}
    out = {
        'source': {'sha256': hashlib.sha256(g.raw).hexdigest(), 'lcd': [_dlg.LCD_W, _dlg.LCD_H]},
        'notes': 'Generated by tools/rop-audit/rop3-faces-cpu.py (unicorn over guest3.arm32). runs: [op, operands, textIndex, frames]; frame = [mainFrame, cursor, pageLen, pauseState, records, slotBytes(A0..6,B0..6,d8,be,bd), brightCache[12], key]; records: [sp, face, action, cell, x, y, flags, ret] / [bright, face, level] / [nbEff, x, y, child, mode, angle, 5, anchor] / [nbText, x, y, text, outline, anchor, flag, colour]; sha1 over the JSON of runs.',
        'texts': TEXTS,
        'names': names,
        'seqs': out_seqs,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf8') as _f:
        json.dump(out, _f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', OUT, len(out_seqs))


if __name__ == '__main__':
    main()
