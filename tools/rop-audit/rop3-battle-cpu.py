#!/usr/bin/env python3
"""rop3-battle-cpu.py — run the RoP3 guest's argument-battle text boxes on the real
instruction words and write tests/fixtures/rop3-parity-faces/battle-vectors.json
(replayed by tests/rop3-parity-faces.test.js through src/render/rop3/battle.js).

Machines (all real code): EventMgr_battleStart @0x4a0ec / battleEnd @0x48a78,
setTextScript op44 -> setTextBox_BattleTwo @0x4a2c0 / op45 -> setTextBox_BattleSolo
@0x4a158, setSelect @0x430c8 (ops 87/88: the battle select), tickMovie @0x49d48,
drawText @0x48874 -> drawBattleFace @0x47b88 (drawBattleText @0x479c0,
drawBattleGra @0x468f8, drawNameBox @0x46f88), drawBattleSelect @0x4949c,
keyPressedInTextBox @0x48c0c.

Corpus: every op44/45/46/47/87/88 of public/assets3/maps.json, per scene in
chunk order, cut into battle windows at op47 (a window that starts without
one gets a leading op47). Boxes type a fixed string (four variants) and get
OK a few frames after the page is typed; a battle select shows 5 frames,
then its +0x75 latch is cleared (the drawSelect close, @0x49460).

Recorded per frame: [sp, face, action, cell, x, y, flags, ret] for every
SP_drawSprite of drawBattleFace / drawBattleSelect; [gm, x, y, child, mode,
angle, scaleX, scaleY, level, alpha, anchor] for GM_DrawEffect (i/MGR_BATTLE
child 0/1); [fill|fillA|blend, ...] for the 565 fills; [nbEff, x, y, child,
mode, angle, anchor] + [nbText, x, y, text, outline, anchor, flag, colour]
for drawNameBox; [btext, x, y, width, start, end, outline, anchor, colour]
for HF_DrawItemTextOutlineH2ForPanicR; [select] for drawSelect; plus the
textbox cursor / page length / pause, em+0x74..0x7c, the slot bytes, +0xd8,
+0x84 and the face cells.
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
from unicorn import arm_const as A  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-faces', 'battle-vectors.json')
TEXTS = ['가나다라마바사아자', '가나다`라마바', "가'2나다라마", '가#3나다`라#1마바']

SEQ_JS = r"""
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const wins = [];
for (const sc of m.scenes) {
  let cur = null;
  for (const ch of sc.functions.chunks) for (const i of decodeRoP3FunctionChunk(ch.hex)) {
    if (![44, 45, 46, 47, 87, 88].includes(i.opcode)) continue;
    if (i.opcode === 47) { if (cur) wins.push({ scene: sc.id, ops: cur }); cur = [[47]]; continue; }
    if (!cur) cur = [[47]];
    cur.push([i.opcode, ...i.operands]);
    if (i.opcode === 46) { wins.push({ scene: sc.id, ops: cur }); cur = null; }
  }
  if (cur) wins.push({ scene: sc.id, ops: cur });
}
process.stdout.write(JSON.stringify(wins.filter((w) => w.ops.some((o) => o[0] === 44 || o[0] === 45))));
"""

FACE_RANGES = ((0x47b88, 0x47b88 + 1716), (0x4949c, 0x4949c + 432))
SP_AFTER = (0x47cc8, 0x47d50, 0x49568, 0x495e4)


class Battle(_dlg.Dlg):
    HEAP_SIZE = 0x8000000

    def __init__(self):
        super().__init__(keep=('EventMgr_drawNameBox', 'EventMgr_isSelectPopup', 'Map_getShowX', 'Map_getShowY', 'Map_getShowW', 'Map_getShowH'))
        # the show rect: the 240x400 LCD's room window (Map_getShow* stubbed to it)
        G = _dlg.Guest3
        G.stub(self, 'Map_getShowX', lambda mu: self.ret(0))
        G.stub(self, 'Map_getShowY', lambda mu: self.ret(60))
        G.stub(self, 'Map_getShowW', lambda mu: self.ret(240))
        G.stub(self, 'Map_getShowH', lambda mu: self.ret(280))
        self.call('ItemData_loadItemData')
        self.call('Text_loadText', 3, self.put_cstr(b't/T_GAME'))
        self.rec = []
        self.color = 0
        self.stub('DM_DrawImage', lambda mu: self.ret(0))
        self.stub('DM_DrawImageMirror', lambda mu: self.ret(0))
        self.stub('DM_DrawEffect', self._effect)
        self.stub('GM_DrawEffect', self._gm)
        self.stub('HF_SetColor', self._setcolor)
        self.stub('ItemData_DrawOutlineTextAnchor', lambda mu: self._otext('item'))
        self.stub('HF_DrawTextOutline', lambda mu: self._otext('hf'))
        # observed, not stubbed: its walk runs PauseText / setTalkerMotion / the speed byte
        bt = self.syms['HF_DrawItemTextOutlineH2ForPanicR']
        self.uc.hook_add(4, lambda mu, a, sz, _: self._btext(mu), begin=bt, end=bt)
        self.stub('DM_FillRectAlphaRGB', lambda mu: self._r(['fillA', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), self.sp_arg(1) & 0xff, self.sp_arg(2) & 0xffffff]))
        self.stub('DM_FillRectRGB', lambda mu: self._r(['fill', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), self.sp_arg(1) & 0xffffff]))
        self.stub('DM_FillRectBlendingRGB', lambda mu: self._r(['blend', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), s32(self.sp_arg(1)), self.sp_arg(2) & 0xffffff]))
        self.stub('EventMgr_drawSelect', lambda mu: self._r(['select']))
        self.stub('MC_knlCurrentTime', self._time)
        self.stub('Token_get', lambda mu: self.ret(0))
        self.stub('Gamedata_makeSelectedData', lambda mu: self.ret(0))
        sp = self.syms['SP_drawSprite']
        self.uc.hook_add(4, self._sp_in, begin=sp, end=sp)
        for a in SP_AFTER:
            self.uc.hook_add(4, self._sp_out, begin=a, end=a)
        self.base = self.em + 0xdc
        self.gbm_words = {}

    def _r(self, e):
        self.rec.append(e)
        self.ret(0)

    def _time(self, mu):
        self.uc.reg_write(A.UC_ARM_REG_R1, 0)
        self.ret(0)

    def _lr(self):
        return self.uc.reg_read(A.UC_ARM_REG_LR)

    def _sp_in(self, mu, a, sz, _):
        lr = self._lr()
        if not any(lo <= lr < hi for lo, hi in FACE_RANGES):
            return
        face = (self.reg(1) - self.base) // 0x44
        self.rec.append(['sp', face, s32(self.reg(2)), s8(self.sp_arg(0) & 0xff), s32(self.sp_arg(1)), s32(self.sp_arg(2)), self.sp_arg(3)])

    def _sp_out(self, mu, a, sz, _):
        if self.rec and self.rec[-1][0] == 'sp' and len(self.rec[-1]) == 7:
            self.rec[-1].append(s32(self.reg(0)))

    def _effect(self, mu):
        lr = self._lr()
        if 0x46f88 <= lr < 0x47444:
            self.rec.append(['nbEff', s32(self.reg(1)), s32(self.reg(2)), self.reg(3) & 0xffff, s32(self.sp_arg(5)), s32(self.sp_arg(6)), s32(self.sp_arg(12))])
        self.ret(0)

    def _gm(self, mu):
        w0 = self.reg(3)
        child = self.gbm_words.get(w0, -1)
        self.rec.append(['gm', s32(self.reg(1)), s32(self.reg(2)), child] + [s32(self.sp_arg(i)) for i in (5, 6, 7, 8, 9, 10, 12)])
        self.ret(0)

    def _setcolor(self, mu):
        self.color = self.reg(0) & 0xffffff
        self.ret(0)

    def pascal(self, a):
        n = self.r8(a)
        return bytes(self.uc.mem_read(a + 1, n)).decode('cp949', 'replace')

    def _otext(self, kind):
        txt = self.cstr(self.reg(3)).decode('cp949', 'replace')
        if kind == 'item' and self.sp_arg(2) & 0xff:
            txt = self.pascal(self.reg(3))
        flag = s32(self.sp_arg(2)) if kind == 'item' else -1
        self.rec.append(['nbText', s32(self.reg(1)), s32(self.reg(2)), txt, self.sp_arg(0) & 0xffffff, s32(self.sp_arg(1)), flag, self.color])
        self.ret(0)

    def _btext(self, mu):
        self.rec.append(['btext', s16(self.reg(1)), s16(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(1)), s32(self.sp_arg(3)), self.sp_arg(4) & 0xffffff, s32(self.sp_arg(5)), self.color])

    def learn_gbm(self):
        img = self.r32(self.syms['_cBattleImg'])
        if img:
            for k in (0, 1):
                p = self.call('Gbm_getGbm', self.syms['_cBattleImg'], k)
                self.gbm_words[self.r32(p)] = k

    def state(self):
        em = self.em
        return {
            'e': [s8(self.r8(em + 0x74 + k)) for k in range(9)],
            'slots': [s8(self.r8(em + 0xbf + k)) for k in range(18)],
            'd8': s32(self.r32(em + 0xd8)), 'mode': s16(self.r16(em + 0x84)), 'id': s16(self.r16(em + 0x86)),
            'cells': [self.r8(self.base + 0x44 * f + 0x40) for f in range(12)],
            'loaded': [1 if self.r32(self.base + 0x44 * f) else 0 for f in range(12)],
        }

    def frame(self, mf, key_policy):
        em = self.em
        self.w32(self.mf, mf)
        self.call('EventMgr_tickMovie')
        self.rec = []
        # EventMgr_Render @0x4c150: em+0x74 -> drawText; +0x75 -> drawBattleSelect
        if self.r8(em + 0x74):
            self.call('EventMgr_drawText')
        if self.r8(em + 0x75):
            self.call('EventMgr_drawBattleSelect')
        pause = s8(self.r8(self.syms['_iPauseState']))
        st = self.state()
        row = [mf, self.em_get('cursor'), self.em_get('pagelen'), pause, self.rec, st['e'], st['slots'], st['d8'], st['mode'], st['id'], st['cells'], st['loaded']]
        return row, pause

    def run_box(self, op, operands, text, mf0, max_frames=80):
        em = self.em
        self.set_text(text.encode('cp949'))
        self.w8(em + 0x17, 0)
        self.w8(em + 0xbc, 0)
        self.w8(em + 8, op)
        for k, v in enumerate(operands):
            self.w8(em + 0xe + k, v)
        self.call('EventMgr_setTextScript', op)
        self.learn_gbm()
        rows = []
        after = 0
        mf = mf0
        for f in range(max_frames):
            row, pause = self.frame(mf, None)
            mf += 1
            if self.em_get('id') < 0 and f > 0:
                rows.append(row)
                break
            press = False
            if pause == 1:
                press = True
            elif self.em_get('cursor') >= self.em_get('pagelen'):
                after += 1
                press = after >= 4
            if press:
                self.call('EventMgr_keyPressedInTextBox')
                row.append(1)
            rows.append(row)
            if self.em_get('id') < 0:
                break
        return rows, mf

    def run_select(self, op, operands, mf0):
        em = self.em
        self.w8(em + 8, op)
        for k, v in enumerate(operands):
            self.w8(em + 0xe + k, v)
        self.call('EventMgr_setSelect', op, 0)
        rows = []
        mf = mf0
        for f in range(5):
            row, _ = self.frame(mf, None)
            mf += 1
            rows.append(row)
        self.w8(em + 0x75, 0)  # drawSelect's close (@0x49460) clears the battle-select latch
        return rows, mf


def main():
    wins = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', SEQ_JS], cwd=ROOT))
    g = Battle()
    g.mf = g.call('MainFrame_Get')
    rnd = random.Random(11)
    out_wins = []
    n_box = 0
    only = os.environ.get('ROP3_BATTLE_ONLY')
    for n, w in enumerate(wins):
        if only is not None and str(n) not in only.split(','):
            continue
        if n and n % 4 == 0:
            g = Battle()
            g.mf = g.call('MainFrame_Get')
        g.call('EventMgr_releaseFaceAll')
        g.call('EventMgr_initTextBox')
        for f in range(12):  # stale per-face bytes from earlier windows: zeroed (an unloaded face's cell only feeds a no-op SP_drawSprite)
            g.w8(g.em + 0x40c + f, 0)
            g.w8(g.base + 0x44 * f + 0x40, 0)
        for off in (0x74, 0x75, 0x77, 0x78, 0x79, 0x7a, 0x7b, 0x7c):
            g.w8(g.em + off, 0)
        g.w8(g.em + 0x76, 0xff)
        g.w8(g.syms['_iPauseState'], 0)  # the global pause state outlives a box: reset per window
        mf = rnd.randrange(2)
        start = mf
        runs = []
        for k, o in enumerate(w['ops']):
            op = o[0]
            if op == 47:
                g.call('EventMgr_battleStart')
                g.learn_gbm()
                runs.append([47, [], -1, [g.state()['e']]])
            elif op == 46:
                g.call('EventMgr_battleEnd')
                runs.append([46, [], -1, [g.state()['e']]])
            elif op in (44, 45):
                ti = (n + k) % len(TEXTS)
                rows, mf = g.run_box(op, o[1:], TEXTS[ti], mf)
                runs.append([op, o[1:], ti, rows])
                n_box += 1
            else:
                rows, mf = g.run_select(op, o[1:], mf)
                runs.append([op, o[1:], -1, rows])
        for r in runs:  # +0xce (slot B byte 6): releaseAllFaceData's stack garbage after a solo box, never read in battle
            for row in r[3]:
                if isinstance(row, list) and len(row) >= 12:
                    row[6][15] = 0
        e = {'scene': w['scene'], 'start': start, 'ops': w['ops'],
             'sha1': hashlib.sha1(json.dumps(runs, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()}
        if n < 3 or str(n) in os.environ.get('ROP3_BATTLE_FULL', '').split(','):
            e['runs'] = runs
        out_wins.append(e)
        print(n, len(wins), file=sys.stderr)
    out = {
        'source': {'sha256': hashlib.sha256(g.raw).hexdigest(), 'lcd': [_dlg.LCD_W, _dlg.LCD_H], 'show': [0, 60, 240, 280]},
        'notes': 'Generated by tools/rop-audit/rop3-battle-cpu.py; see the script header. runs: [op, operands, textIndex, rows]; row = [mainFrame, cursor, pageLen, pauseState, records, em74..7c(s8), slots bf..d0(s8), d8, mode, id, cells[12], loaded[12], key?].',
        'texts': TEXTS,
        'boxes': n_box,
        'wins': out_wins,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf8') as _f:
        json.dump(out, _f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', OUT, len(out_wins), n_box)


if __name__ == '__main__':
    main()
