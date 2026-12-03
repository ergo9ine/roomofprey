"""rop4_game_oracle.py - the shipped RoP4 game under Unicorn, driven to a quiet in-game state
(free roam of the first room) so the EventMgr / UI routines of the dialogue, select and item surfaces can be
exercised against their real inputs.

Built on the UI agent's host (rop4_ui_oracle.Oracle: SDKMIDlet::startApp minus the platform timers, GameImpl::update
+ SDKCanvas::paint per frame, the VFS seam in rop4_ui_guest). Everything above the seam is the shipped ARM code.

  boot_free_roam()       GameImpl -> ChangeFrame(1, 2) = GameFrame; the first scene's intro script is tapped through
                         (a tap on the room every 6 frames) until the event box has closed (frame ~1208) and the room
                         is idle (EventMgr+0x32a == -1).  ~20 s; the result can be cached as a snapshot.
  snapshot()/restore()   the guest memory (image RW, stack, heap up to the bump pointer) + the host-side state, so
                         every scenario starts from the same machine state in ~0.3 s.

Object map (GameImpl::init_pointers @0x98db0 / dynamic_ctor @0x98b50): _cGVar +0x88 EventMgr, +0x8c EvtPopup (a Menu: s16
cursor +0, s16 max +2, u32 state +0x1c), +0x90 GameData, +0xc0 GameFrame (a BaseFrame = UICore: [+4] UIInterpreter).
"""
import copy
import os
import pickle
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_guest as RG  # noqa: E402
import rop4_ui_oracle as O  # noqa: E402

# the guest allocator is a bump allocator that never frees: a long run (boot to the first room + several
# hundred frames of a scenario) needs more than the 48 MB of the UI host
RG.Guest4.HEAP_SIZE = 0x8000000

SNAP_ENV = 'ROP4_FREEROAM_SNAP'


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s32(v):
    v &= 0xffffffff
    return v - 0x100000000 if v & 0x80000000 else v


class Game:
    def __init__(self, fast=True, log_draws=True):
        self.o = O.Oracle(log_draws=log_draws, fast=fast)
        self.G = self.o.G

    # ----------------------------------------------------------------- boot / snapshot
    def boot_free_roam(self):
        o, G = self.o, self.G
        snap_path = os.environ.get(SNAP_ENV)
        if snap_path and os.path.exists(snap_path):
            o.step(2)
            o.change_frame(1, 2)
            o.step(1)
            with open(snap_path, 'rb') as _f:
                self.restore(pickle.load(_f))
            return self
        o.step(2)
        o.change_frame(1, 2)
        for i in range(1800):
            if i % 6 == 3:
                o.pointer('press', 200, 150)
            if i % 6 == 4:
                o.pointer('release', 200, 150)
            o.step(1)
            em = self.em
            if i > 1200 and G.rs16(em + 0x32a) == -1 and i % 6 == 5:
                break
        for _ in range(30):
            o.step(1)
        if snap_path:
            with open(snap_path, 'wb') as _f:
                pickle.dump(self.snapshot(), _f)
        return self

    def snapshot(self):
        o, G = self.o, self.G
        mem = []
        for a, n in [(0, 0x112000), (G.STACK, 0x200000), (G.HEAP, G.brk - G.HEAP), (G.RET, 0x1000)]:
            mem.append((a, bytes(G.uc.mem_read(a, n))))
        py = dict(brk=G.brk, clock_ms=G.clock_ms, next_fd=G.next_fd, res_cache=copy.copy(G.res_cache), res_ids=list(G.res_ids),
                  files=dict(G.files), fds=dict(G.fds),
                  o=dict(last_name=o.last_name, cur_id=o.cur_id, id_name=dict(o.id_name), mergers=list(o.mergers),
                         single=dict(o.single), strid=dict(o.strid), frame_no=o.frame_no))
        return mem, py

    def restore(self, snap):
        o, G = self.o, self.G
        mem, py = snap
        used = G.brk - py['brk']
        if used > 0:  # the bump area a previous run dirtied (malloc memory is expected zero by the host stubs)
            G.uc.mem_write(py['brk'], bytes(used))
        for a, b in mem:
            G.uc.mem_write(a, b)
        G.brk = py['brk']
        G.clock_ms = py['clock_ms']
        G.next_fd = py['next_fd']
        G.res_cache = copy.copy(py['res_cache'])
        G.res_ids = list(py['res_ids'])
        G.files = dict(py['files'])
        G.fds = dict(py['fds'])
        for k, v in py['o'].items():
            setattr(o, k, copy.copy(v))
        o.draws = []

    # ----------------------------------------------------------------- objects
    @property
    def em(self):
        return self.G.r32(self.G.cGVar + 0x88)

    @property
    def sel(self):
        return self.G.r32(self.G.cGVar + 0x8c)

    @property
    def gd(self):
        return self.G.r32(self.G.cGVar + 0x90)

    @property
    def frm(self):
        return self.G.r32(self.G.cGVar + 0xc0)

    def call(self, name, *args):
        return self.G.call(name, *args)

    # ----------------------------------------------------------------- draws
    def ops(self, skip_fills=True):
        """The frame's draw calls as compact lists (regions and text only unless skip_fills is False)."""
        out = []
        for d in self.o.norm():
            if d['op'] == 'region':
                out.append(['region', d['rec'], d['child'], d['sx'], d['sy'], d['w'], d['h'], d['t'], d['x'], d['y'], d['anchor'], d['alpha'], d['mode']])
            elif d['op'] == 'region2':
                out.append(['region2', d['rec'], d['child'], d['sx'], d['sy'], d['w'], d['h'], d['t'], d['x'], d['y'], d['pctW'], d['pctH'], d['anchor'], d['alpha'], d['mode']])
            elif d['op'] == 'text':
                out.append(['text', d['x'], d['y'], d['hex']])
            elif not skip_fills:
                out.append([d['op']])
        return out
