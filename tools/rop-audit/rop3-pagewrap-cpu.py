#!/usr/bin/env python3
"""rop3-pagewrap-cpu.py — the native HF line breaking of every catalog text the
notebook / collection leaves draw with a wrap width, run on guest3.arm32:

  spans: HF_GetByteLenPrintable @0x63138(pascal, len+1, start, w, 1) walked
         from start 1 (what HF_DrawItemTextAnchorH2 @0x670c8 /
         MenuFrame_setPageText @0x77eb4 draw line by line);
  lc:    HF_GetLineCount @0x63250(pascal+1, len+1, w) — MenuFrame_initPageText
         @0x781ac's count, which reads ONE byte past the string (the next
         pascal length / row-size byte of the d/DI blob).

    python3 tools/rop-audit/rop3-pagewrap-cpu.py [out.json]
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop3_dlg_guest import Guest3, ROOT, s16  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-notebook', 'pagewrap-native.json')
g = Guest3()
g.hf_init()
for fn in ('LoadFrame_loadCommon', 'ItemData_loadItemData'):
    g.call(fn)
for k in range(11):
    try:
        g.call('ItemData_loadWhichItemData', k)
    except RuntimeError:
        pass
JOBS = (('ProfileDsc', 100, 0xc6), ('KeywordDsc', 210, 0xc3), ('EndDsc', 30, 0xc3), ('MissionDsc', 20, 0xc2), ('GoalDsc', 93, 0xd1),
        ('TimeLineDsc', 118, 0xcd), ('EndHint', 30, 0xd2))
out = []
for getter, n, w in JOBS:
    for i in range(n):
        p = g.call('ItemData_get' + getter, i)
        ln = g.r8(p)
        spans = []
        start = 1
        for _ in range(400):
            k = s16(g.call('HF_GetByteLenPrintable', p, ln + 1, start, w, 1) & 0xffff)
            if k <= 0:
                break
            spans.append(k)
            start += k
        lc = s16(g.call('HF_GetLineCount', p + 1, ln + 1, w) & 0xffff)
        out.append({'getter': getter, 'id': i, 'w': w, 'len': ln, 'next': g.r8(p + 1 + ln), 'spans': spans, 'lc': lc})
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as _f:
    json.dump({'source': 'HF_GetByteLenPrintable @0x63138 / HF_GetLineCount @0x63250 on guest3.arm32', 'cases': out}, _f, separators=(',', ':'))
print('wrote', OUT, len(out))
