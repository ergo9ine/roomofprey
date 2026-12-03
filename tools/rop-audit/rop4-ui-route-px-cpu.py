#!/usr/bin/env python3
"""rop4-ui-route-px-cpu.py - pixel goldens of the route select (the blitters run for real: fast=False): per scenario frame the sha256 of the
playfield columns 18..341 of the 400x240 RGB565 framebuffer, after the real GameImpl::update + SDKCanvas::paint.  Reuses the scenarios of
rop4-ui-route-cpu.py.  Output: tests/fixtures/rop4-parity-ui/route-px.json (consumed by tests/rop4-parity-ui-route.test.js)."""
from pathlib import Path as _Path
import hashlib
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
spec = importlib.util.spec_from_file_location('route_cpu', os.path.join(HERE, 'rop4-ui-route-cpu.py'))
R = spec.loader.exec_module and importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
GO = R.GO
W, H = 400, 240
OUT = os.path.join(R.OUT, 'route-px.json')


def playfield(o):
    fb = o.fbytes()
    rows = []
    for y in range(H):
        rows.append(fb[(y * W + 18) * 2:(y * W + 342) * 2])
    return hashlib.sha256(b''.join(rows)).hexdigest()


def main():
    game = GO.Game(fast=False, log_draws=True).boot_free_roam()
    run = R.Run(game)
    o = game.o
    out = {}
    shots = {
        'open_5': (5, [['step', 4], ['step', 8], ['step', 14], ['step', 10], ['key', 'release', 0x10], ['step', 5], ['step', 6]]),
        'open_13': (13, [['step', 3], ['step', 10], ['step', 14], ['step', 12], ['key', 'release', 8], ['step', 8], ['step', 12]]),
        'open_9': (9, [['step', 2], ['step', 24], ['step', 14]]),
    }
    for name, (rid, script) in shots.items():
        g = game
        g.restore(run.snap)
        o.take_reqs()
        G = run.G
        G.call('GameFrame::SetGFState(signed char)', g.frm, 2)
        run.feed[:] = [rid]
        G.call('EventMgr::onFunction(short, Interpreter::Token*)', g.em, 0x29, 0x1234)
        frames = []
        n = 0
        for item in script:
            if item[0] == 'step':
                for _ in range(item[1]):
                    o.step(1)
                    n += 1
                frames.append([n, playfield(o)])
                if os.environ.get('ROP4_PX_DUMP'):
                    _Path(os.path.join(os.environ['ROP4_PX_DUMP'], '%s-%d.fb' % (name, n))).write_bytes(o.fbytes())
            else:
                o.key(item[1], item[2])
        out[name] = {'rid': rid, 'script': script, 'shots': frames}
        print(name, len(frames), file=sys.stderr)
    with open(OUT, 'w') as f:
        json.dump(out, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
