#!/usr/bin/env python3
"""Seeded Thumb-2 ARM32 vs real JS differential fuzzer for Pack 6 (`회색도시 2`).

Reuses `pack6_vm_oracle.py` guest helpers (`Pack6ThumbOracle`, `locate_elf`,
scratch/GS constants) and `elf_arm32_guest.UcSession` without modifying the
oracle. Every op is self-contained (fresh GameSwitch/session per op on both
sides, mirroring the oracle's per-vector reset), so ops are
subsequence-independent and ddmin shrinking is sound. Each seed
deterministically generates `steps` ops across NumericOperate, ScriptCompare,
frame geometry, sound gates/volumes, QTE circle/slide, box collision, ITOA,
costume/costume248, bit pools, showGoal, charProfile, extra, challenge,
MapSet, Item, itemMerge, timers and QTE touch-SE; executes them on the real
Thumb-2 guest (from `libmyst2.theater.5579f076.arm32`) and against the real
JS exports under `src/packs/rop6/**` in `strict-original` patch mode via one
batched Node subprocess per seed/batch, and ddmin-shrinks failing sequences
to minimal reproducers. Genuine production mismatches (op248, MapSet/ShowGoal
pools, SetSwitchExtra challenge bumps, QTE touch-SE, ...) are reported
honestly and never suppressed.

Resource hygiene: every file handle uses `with`; the single Unicorn instance
is created inside `with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)`.

CLI: `--seeds N --steps M [--seed-start S] [--out FILE] [--canary]`.
Exit codes: 0 = all vectors matched (canary: all faults caught + baseline
clean), 1 = genuine mismatches, 2 = blocked/missing ELF or runtime/bad args.
"""
from __future__ import annotations

import argparse
import json
import random
import struct
import subprocess
import sys
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_imports() -> None:
    candidates: list[Path] = [
        HERE,
        ROOT / "tools" / "rop-audit",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ]
    for venv in (ROOT / ".venv", ROOT / ".venv-audit"):
        candidates.append(venv / "Lib" / "site-packages")
        lib_dir = venv / "lib"
        if lib_dir.is_dir():
            candidates.extend(sorted(lib_dir.glob("python*/site-packages")))
    for candidate in candidates:
        text = str(candidate)
        if candidate.is_dir() and text not in sys.path:
            sys.path.insert(0, text)


_ensure_imports()

_IMPORT_ERROR: str | None = None
try:
    from elf_arm32_guest import UcSession, s16, s32  # noqa: F401,E402
    from pack6_vm_oracle import (  # noqa: E402
        GS_EPI_OFF,
        GS_EVENTS_OFF,
        SCRATCH_GAMESWITCH,
        SCRATCH_MAPSET,
        SCRATCH_ROWS11,
        SCRATCH_ROWS12,
        Pack6ThumbOracle,
        locate_elf,
    )
    from unicorn import UC_ARCH_ARM, UC_MODE_THUMB  # noqa: E402
except Exception as _exc:  # missing unicorn-runtime / pyelftools: blocked (exit 2)
    _IMPORT_ERROR = f"{type(_exc).__name__}: {_exc}"

OPS_FAMILIES: tuple[str, ...] = (
    "numeric", "compare", "frame", "clamp", "channel", "mix", "itoa", "box",
    "qteCircle", "qteSlide", "costume", "costume248", "bits1", "bits2",
    "bits4", "showGoal", "charProfile", "extra", "challenge", "mapset",
    "item", "itemMerge", "timer", "timerAdd", "timerCheckpoint", "qteTouchSE",
)
_FAMILY_WEIGHTS: tuple[int, ...] = (
    16, 10, 8, 6, 8, 8, 6, 6, 10, 8, 8, 6, 8, 8, 6, 6, 8, 10, 8, 8, 10, 6, 8, 6, 6, 6,
)
_NUMERIC_OPS = list(range(1, 15)) + list(range(30, 40)) + [99]
_COMPARE_OPS = [5, 6, 8, 9, 10, 11, 12, 13, 20, 21, 22, 23, 24, 25, 99]
_EDGE_INTS = [
    0, 1, -1, 2, -2, 7, -7, 31, 32, 33, 63, 64, 100, -100, 255, 256,
    1000, -1000, 0x7FFF, 0x8000, 0xFFFF, -0x8000, 0x7FFFFFFF, -0x80000000,
    0x55555555, -0x55555555,
]

JS_RUNNER = r"""
import { rop6NumericOperate, rop6CompareOp, createRoP6Session } from './src/packs/rop6/core/vm.js';
import { createRoP6GameSwitch } from './src/packs/rop6/core/save.js';
import { createRoP6QteModel, roP6QteSpec, roP6QteSlideGrid, ROP6_QTE_ELEMENT_STATE } from './src/packs/rop6/core/minigames/qte.js';
import { roP6Itoa, createRoP6EventTimer } from './src/packs/rop6/core/timer.js';
import { rop6ClampVol, rop6ChannelOk, rop6MixVol } from './src/packs/rop6/core/audio.js';
import { rop6MapTitleMaskOps } from './src/packs/rop6/ui/screens.js';
import { roP6FullViewFrame } from './src/packs/rop6/host/boot.js';
import { rop6RegisterVerdictsRt } from './src/packs/rop6/host/boot-verdicts.js';
import { STRICT_ORIGINAL_ROP6_POLICY } from './src/packs/rop6/core/patches/policy.js';

const input = JSON.parse(process.argv[1]);
const guard = (fn) => { try { return fn(); } catch (e) { return { throw: String((e && e.message) || e) }; } };
function synthCmd(op, fwd, args) { return { op, fwd, argc: args.length, args }; }
function synthChunks(ops) {
  const mkStream = (blocks) => {
    const parts = [];
    let prevFwd = 0;
    for (const b of blocks) {
      const cmds = [synthCmd(1, 4, [b.id & 255, (b.id >> 8) & 255, 0, 0]), ...b.cmds];
      for (const c of cmds) {
        const hdr = new Uint8Array(8 + c.fwd);
        hdr[0] = c.op & 255; hdr[1] = (c.op >> 8) & 255; hdr[2] = c.fwd; hdr[3] = prevFwd; hdr[7] = c.argc;
        for (let i = 0; i < c.args.length; i++) hdr[8 + i] = c.args[i];
        parts.push(hdr); prevFwd = c.fwd;
      }
    }
    const len = parts.reduce((acc, p) => acc + p.length, 0);
    const stream = new Uint8Array(len);
    let at = 0;
    for (const p of parts) { stream.set(p, at); at += p.length; }
    return { stream, bank: len };
  };
  const sysOps = ops.map(([op, args]) => synthCmd(op, args.length, args));
  const sys = mkStream([{ id: 10, cmds: [...sysOps, synthCmd(2, 0, [])] }]);
  const story = mkStream([{ id: 1000, cmds: [synthCmd(2, 0, [])] }]);
  const ranges = new Uint8Array(32);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, 32, true); dv.setUint16(4, 12, true); dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  const stream1 = new Uint8Array(sys.stream.length + 32);
  stream1.set(sys.stream, 0); stream1.set(ranges, sys.stream.length);
  return new Map([[1, { stream: stream1, bank: sys.bank }], [2, { stream: story.stream, bank: story.bank }]]);
}
function runSession(sess) {
  sess.fireBlock(10);
  let st = null;
  for (let i = 0; i < 30; i++) { st = sess.tick(1000 + i * 16); if (!st || st.status !== 'busy') break; }
  return st;
}
function freshGs() {
  return createRoP6GameSwitch({ charCount: 8, profileCount: 128, patchMode: 'strict-original' });
}
const results = input.ops.map((op) => guard(() => {
  switch (op.kind) {
    case 'numeric': return rop6NumericOperate(op.op, op.a, op.b);
    case 'compare': return rop6CompareOp(op.op, op.a, op.b);
    case 'frame': { const f = roP6FullViewFrame(op.w, op.h, false); return [f.fw, f.fh]; }
    case 'clamp': return rop6ClampVol(op.v);
    case 'channel': return rop6ChannelOk(op.bus, op.slot);
    case 'mix': return rop6MixVol(op.opt, op.vol);
    case 'itoa': return roP6Itoa(op.v, op.w);
    case 'box': return rop6MapTitleMaskOps(
      { x: op.a[0], y: op.a[1], w: op.a[2], h: op.a[3] },
      [{ x: op.b[0], y: op.b[1], w: op.b[2], h: op.b[3] }]).overlaps.length > 0;
    case 'qteCircle': {
      const a = new Uint8Array(24);
      const dv = new DataView(a.buffer);
      dv.setInt16(0, 500, true); dv.setInt16(2, 4, true); dv.setInt16(4, 1, true);
      dv.setInt16(6, 2, true); dv.setUint32(8, 555, true);
      const spec = roP6QteSpec(135, a);
      const m = createRoP6QteModel(spec, { cx: op.cx, cy: op.cy, radius: op.r, widgetH: 288, surfaceW: 1280, surfaceH: 768, patchMode: 'strict-original' });
      let g = 0;
      while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 200) { m.tick(null); g++; }
      const taps0 = m.state.taps;
      m.tick({ press: true, x: op.px, y: op.py });
      m.tick({ lift: true, x: op.px, y: op.py });
      m.tick(null);
      return m.state.taps > taps0;
    }
    case 'qteSlide': {
      const a = new Uint8Array(24);
      const dv = new DataView(a.buffer);
      dv.setUint32(4, 500, true); dv.setInt16(8, 1, true); dv.setInt16(10, 2, true); dv.setUint32(12, 999, true);
      const spec = roP6QteSpec(138, a, { keyText: '52' });
      const m = createRoP6QteModel(spec, { surfaceW: op.W, surfaceH: op.H, patchMode: 'strict-original' });
      let g = 0;
      while (m.state.taps < 1 && g < 120) {
        m.tick({ press: true, x: op.px, y: op.py });
        m.tick({ x: op.px, y: op.py });
        g++;
      }
      const grid = roP6QteSlideGrid(m.state.scale);
      const node = m.state.nodes && m.state.nodes[0];
      return { hit: m.state.nodesDone > 0, gx: grid ? grid[4].x : null, gy: grid ? grid[4].y : null,
               nx: node ? node.x : null, ny: node ? node.y : null, zoom: m.state.zoom };
    }
    case 'costume': {
      const gs = freshGs();
      gs.setCosData(op.ch, op.slot, op.value, op.flag);
      return [gs.getCosData(op.ch, op.slot, op.third), gs.getRealCosDataForNetwork(op.ch, op.slot, op.third)];
    }
    case 'costume248': {
      const gs = freshGs();
      gs.setCosData(op.ch, 0, op.p0, 1);
      gs.setCosData(op.ch, 1, op.p1, 1);
      const sess = createRoP6Session({ chunks: synthChunks([[248, [op.ch & 255, (op.ch >> 8) & 255, 0, 0]]]), gs, patchMode: 'strict-original' });
      runSession(sess);
      const ev = sess.takeEvents().find((e) => e.k === 'costume-wear');
      return ev ? [ev.s, ev.h, ev.b] : null;
    }
    case 'bits1': { const gs = freshGs(); gs.setSwitchEvent(op.id, op.val); return gs.getSwitchEvent(op.id); }
    case 'bits2': { const gs = freshGs(); gs.setEpiState(op.id, op.val); return gs.getEpiState(op.id); }
    case 'bits4': {
      const gs = freshGs();
      if (typeof gs.setSwitchObjMotion !== 'function' || typeof gs.getSwitchObjMotion !== 'function') return null;
      gs.setSwitchObjMotion(op.uid, op.val);
      return gs.getSwitchObjMotion(op.uid);
    }
    case 'showGoal': {
      const gs = freshGs();
      if (typeof gs.setShowGoal !== 'function' || typeof gs.getShowGoal !== 'function') return null;
      gs.setShowGoal(op.idx);
      return gs.getShowGoal(op.idx);
    }
    case 'charProfile': {
      const gs = freshGs();
      const link = { count: 128, stride: 12, rows: new Uint8Array(128 * 12) };
      const sess = createRoP6Session({
        chunks: synthChunks([[106, [op.id & 255, (op.id >> 8) & 255, op.a & 255, (op.a >> 8) & 255]]]),
        gs, gameState: { charLink: link }, patchMode: 'strict-original',
      });
      runSession(sess);
      return [gs.getSwitchCharProfile(op.id), gs.getSwitchChar(0), gs.getChallengeCounter(20), gs.getChallengeCounter(22)];
    }
    case 'extra': {
      const gs = freshGs();
      for (let i = 0; i < op.reps; i++) gs.setSwitchExtra(op.gk, op.id, op.value, [103, 30, 30]);
      return [gs.getSwitchExtra(op.gk, op.id, [103, 30, 30]), gs.getChallengeCounter(21), gs.getChallengeCounter(23), gs.getChallengeCounter(9)];
    }
    case 'challenge': {
      const gs = freshGs();
      if (op.gradePreset !== -1) gs.setChallengeGrade(op.id, op.gradePreset);
      gs.addChallengeCnt(op.id, op.delta, null);
      return [gs.getChallengeCounter(op.id), gs.getChallengeGrade(op.id)];
    }
    case 'mapset': {
      const gs = freshGs();
      if (typeof gs.setSwitchObjDoorOpen !== 'function' || typeof gs.getSwitchObjDoorOpen !== 'function') return null;
      gs.setSwitchObjDoorOpen(op.uid, op.door);
      gs.setSwitchObjMotion(op.uid, op.motion);
      return [gs.getSwitchObjDoorOpen(op.uid), gs.getSwitchObjMotion(op.uid)];
    }
    case 'item': {
      const sess = createRoP6Session({ chunks: synthChunks([]), patchMode: 'strict-original' });
      const st = sess.gameState;
      const out = [];
      for (const [sop, idx] of op.seq) {
        if (sop === 'insert') out.push(st.insertItem(idx).rc);
        else if (sop === 'remove') { st.removeItemIdx(idx); out.push(sess.itemState().slots.slice()); }
        else if (sop === 'have') out.push(st.isHaveItemIdx(idx));
      }
      out.push(sess.itemState().slots.slice());
      return out;
    }
    case 'itemMerge': {
      const s11rows = new Uint8Array(32 * 28);
      for (const id of op.slots) s11rows[id * 28 + 0x10] = 1;
      const s12rows = new Uint8Array(16 * 4);
      const dv = new DataView(s12rows.buffer);
      dv.setUint16(0, op.slots[0], true); dv.setUint16(2, op.slots[1], true);
      dv.setInt16(4, 77, true); dv.setInt16(6, -1, true); dv.setInt16(8, -1, true); dv.setInt32(12, 4242, true);
      const sess = createRoP6Session({
        chunks: synthChunks([]), patchMode: 'strict-original',
        gameState: { mergeTables: { s11: { count: 32, stride: 28, rows: s11rows }, s12: { count: 4, stride: 16, rows: s12rows } } },
      });
      for (const id of op.slots) sess.gameState.insertItem(id);
      const r = sess.mergeItems(op.sa, op.sb);
      return [r.rc, sess.itemState().slots.slice()];
    }
    case 'timer': {
      const t = createRoP6EventTimer({ patchMode: 'strict-original' });
      t.start(op.slot, op.sec, op.script, Boolean(op.show), 0);
      const s = t.snapshot()[op.slot];
      return [s.initialMs, s.totalMs, s.script, s.paused ? 1 : 0];
    }
    case 'timerAdd': {
      const t = createRoP6EventTimer({ patchMode: 'strict-original' });
      t.start(op.slot, op.sec, 999, false, 0);
      if (typeof t.addTimer !== 'function') return null;
      t.addTimer(op.slot, op.delta, true);
      return t.snapshot()[op.slot].totalMs;
    }
    case 'timerCheckpoint': {
      const t = createRoP6EventTimer({ patchMode: 'strict-original' });
      t.setCheckPoint(op.sec, op.script);
      const cp = t.checkpoint();
      return [cp.ms, cp.script, cp.armed ? 1 : 0];
    }
    case 'qteTouchSE': {
      const calls = [];
      const rt = {
        surface: { width: 1280, height: 768 }, QTE_WIDGET_IMG: {}, QTE_BAKED_RADIUS: {},
        qteWidgetLoads: new Map(), qteRadiusByKind: {},
        verdicts: { qte: null, minigame: null, talent: null }, qteSpec: null, held: null,
        audio: {
          stopChannel: (b, s) => calls.push(['stop', b, s]),
          chPlaySound: (b, s, sid, l) => calls.push(['play', b, s, sid, l]),
          chSetVol: (b, s, v) => calls.push(['setvol', b, v, s]),
        },
        session: { resolveQte: () => ({}), resolveMinigame: () => ({}) },
        eventPaused: false, tutorialActive: false, talentUi: null,
        patchPolicy: STRICT_ORIGINAL_ROP6_POLICY,
      };
      rop6RegisterVerdictsRt(rt);
      const a = new Uint8Array(24);
      const dv = new DataView(a.buffer);
      dv.setUint32(0, 30, true); dv.setInt16(4, 50, true); dv.setInt16(6, 50, true);
      dv.setInt16(8, 1, true); dv.setInt16(10, 2, true); dv.setUint32(12, op.id >>> 0, true);
      const m = rt.buildQteModel({ op: 141, bytes: a });
      let g = 0;
      while ((!m.state.children || !m.state.children[0] || m.state.children[0].name !== 'current') && g < 200) { m.tick(null); g++; }
      rt.qteTouch('press', 640, 384);
      m.tick({ x: 640, y: 384 });
      return calls;
    }
    default: return { throw: 'unknown op kind ' + op.kind };
  }
}));
console.log(JSON.stringify({ results }));
"""


def _op_key(op: dict[str, Any]) -> str:
    return json.dumps(op, sort_keys=True)


def _op_key_list(ops: list[dict[str, Any]]) -> str:
    return json.dumps(ops, sort_keys=True)


def _rand_i32(rng: random.Random) -> int:
    roll = rng.random()
    if roll < 0.45:
        return rng.choice(_EDGE_INTS)
    if roll < 0.8:
        return rng.randint(-100000, 100000)
    return rng.randint(-(2**31), 2**31 - 1)


def _gen_numeric(rng: random.Random) -> dict[str, Any]:
    if rng.random() < 0.35:
        b = rng.choice([0, 1, -1, 2, 4, 7, 31, 32, 33, 40])
    else:
        b = _rand_i32(rng)
    return {"kind": "numeric", "op": rng.choice(_NUMERIC_OPS), "a": _rand_i32(rng), "b": b}


def _gen_compare(rng: random.Random) -> dict[str, Any]:
    if rng.random() < 0.2:
        a, b = _rand_i32(rng), _rand_i32(rng)
    else:
        a, b = rng.randint(-1000, 1000), rng.randint(-1000, 1000)
    return {"kind": "compare", "op": rng.choice(_COMPARE_OPS), "a": a, "b": b}


def _gen_frame(rng: random.Random) -> dict[str, Any]:
    if rng.random() < 0.7:
        w, h = rng.choice([
            (1280, 768), (1280, 720), (1920, 1080), (800, 480), (390, 234),
            (320, 240), (2048, 1152), (640, 480), (1, 1),
        ])
    else:
        w, h = rng.randint(1, 2560), rng.randint(1, 1440)
    return {"kind": "frame", "w": w, "h": h}


def _gen_clamp(rng: random.Random) -> dict[str, Any]:
    v = rng.choice([-50, -1, 0, 1, 50, 100, 101, 250, rng.randint(-100, 300)])
    return {"kind": "clamp", "v": v}


def _gen_channel(rng: random.Random) -> dict[str, Any]:
    return {"kind": "channel", "bus": rng.randint(0, 2), "slot": rng.randint(0, 3)}


def _gen_mix(rng: random.Random) -> dict[str, Any]:
    return {"kind": "mix", "bus": rng.randint(0, 2),
            "opt": rng.choice([0, 50, 60, 75, 100, rng.randint(0, 120)]),
            "vol": rng.choice([0, 33, 50, 70, 100, rng.randint(0, 120)])}


def _gen_itoa(rng: random.Random) -> dict[str, Any]:
    return {"kind": "itoa", "v": rng.choice([0, -5, 7, 42, 123, 60, rng.randint(-9999, 9999)]),
            "w": rng.choice([0, 1, 2, 2, 3, 4])}


def _gen_box(rng: random.Random) -> dict[str, Any]:
    def one() -> list[int]:
        return [rng.randint(-500, 1500), rng.randint(-500, 1000),
                rng.randint(0, 400), rng.randint(0, 400)]
    return {"kind": "box", "a": one(), "b": one()}


def _gen_qte_circle(rng: random.Random) -> dict[str, Any]:
    cx, cy = rng.randint(0, 1280), rng.randint(0, 768)
    return {"kind": "qteCircle", "cx": cx, "cy": cy,
            "px": cx + rng.randint(-250, 250), "py": cy + rng.randint(-250, 250),
            "r": rng.choice([10, 50, 75, 100, 150, rng.randint(0, 200)])}


def _gen_qte_slide(rng: random.Random) -> dict[str, Any]:
    w, h = rng.choice([(1280, 768), (1920, 1080), (800, 480)])
    return {"kind": "qteSlide", "px": rng.randint(0, w), "py": rng.randint(0, h), "W": w, "H": h}


def _gen_costume(rng: random.Random) -> dict[str, Any]:
    return {"kind": "costume", "ch": rng.randint(0, 7), "slot": rng.choice([0, 1, 0, 1, -1]),
            "value": rng.choice([-1, 0, 55, 111, 222, rng.randint(0, 300)]),
            "flag": rng.randint(0, 2), "third": rng.randint(0, 2)}


def _gen_costume248(rng: random.Random) -> dict[str, Any]:
    return {"kind": "costume248", "ch": rng.randint(0, 7),
            "p0": rng.choice([5, 111, rng.randint(0, 300)]),
            "p1": rng.choice([6, 222, rng.randint(0, 300)])}


def _gen_bits1(rng: random.Random) -> dict[str, Any]:
    return {"kind": "bits1",
            "id": rng.choice([0, 1, 7, 8, 9, 625, 10007, rng.randint(0, 10007)]),
            "val": rng.randint(0, 1)}


def _gen_bits2(rng: random.Random) -> dict[str, Any]:
    return {"kind": "bits2",
            "id": rng.choice([0, 1, 2, 5, 199, rng.randint(0, 199)]),
            "val": rng.randint(0, 3)}


def _gen_bits4(rng: random.Random) -> dict[str, Any]:
    return {"kind": "bits4", "uid": rng.randint(0, 30), "val": rng.choice([0, 7, 9, 15])}


def _gen_show_goal(rng: random.Random) -> dict[str, Any]:
    return {"kind": "showGoal", "idx": rng.choice([5, 277, rng.randint(0, 300)])}


def _gen_char_profile(rng: random.Random) -> dict[str, Any]:
    return {"kind": "charProfile", "id": rng.randint(0, 20), "a": rng.randint(0, 1)}


def _gen_extra(rng: random.Random) -> dict[str, Any]:
    return {"kind": "extra", "gk": rng.randint(0, 2), "id": rng.randint(0, 15),
            "value": rng.randint(0, 3), "reps": rng.randint(1, 3)}


def _gen_challenge(rng: random.Random) -> dict[str, Any]:
    return {"kind": "challenge", "id": rng.choice([5, 9, 21, 23, 98, rng.randint(0, 98)]),
            "delta": rng.randint(-2, 5),
            "gradePreset": rng.choice([-1, -1, 0, 1, 2, 5])}


def _gen_mapset(rng: random.Random) -> dict[str, Any]:
    return {"kind": "mapset", "uid": rng.randint(0, 30),
            "door": rng.randint(0, 3), "motion": rng.randint(0, 15)}


def _gen_item(rng: random.Random) -> dict[str, Any]:
    seq: list[list[Any]] = []
    for _ in range(rng.randint(1, 6)):
        sop = rng.choices(["insert", "remove", "have"], weights=[50, 20, 30])[0]
        idx = rng.choice([0, 1, 2, 3, 5, 7, 42, 99, 100, rng.randint(0, 120)])
        seq.append([sop, idx])
    return {"kind": "item", "seq": seq}


def _gen_item_merge(rng: random.Random) -> dict[str, Any]:
    a, b = rng.sample(range(32), 2)
    return {"kind": "itemMerge", "slots": [a, b], "sa": rng.randint(0, 1), "sb": rng.randint(0, 1)}


def _gen_timer(rng: random.Random) -> dict[str, Any]:
    return {"kind": "timer", "slot": rng.randint(0, 2), "sec": rng.randint(1, 120),
            "script": rng.randint(0, 2000), "show": rng.randint(0, 1)}


def _gen_timer_add(rng: random.Random) -> dict[str, Any]:
    return {"kind": "timerAdd", "slot": rng.randint(0, 2), "sec": rng.randint(1, 120),
            "delta": rng.randint(-60, 60)}


def _gen_timer_checkpoint(rng: random.Random) -> dict[str, Any]:
    return {"kind": "timerCheckpoint", "sec": rng.randint(0, 120), "script": rng.randint(0, 2000)}


def _gen_qte_touch_se(rng: random.Random) -> dict[str, Any]:
    return {"kind": "qteTouchSE",
            "id": rng.choice([777, -1, 42, rng.randint(0, 1000)]), "loop": 1}


_GENERATORS: dict[str, Callable[[random.Random], dict[str, Any]]] = {
    "numeric": _gen_numeric, "compare": _gen_compare, "frame": _gen_frame,
    "clamp": _gen_clamp, "channel": _gen_channel, "mix": _gen_mix,
    "itoa": _gen_itoa, "box": _gen_box, "qteCircle": _gen_qte_circle,
    "qteSlide": _gen_qte_slide, "costume": _gen_costume,
    "costume248": _gen_costume248, "bits1": _gen_bits1, "bits2": _gen_bits2,
    "bits4": _gen_bits4, "showGoal": _gen_show_goal,
    "charProfile": _gen_char_profile, "extra": _gen_extra,
    "challenge": _gen_challenge, "mapset": _gen_mapset, "item": _gen_item,
    "itemMerge": _gen_item_merge, "timer": _gen_timer,
    "timerAdd": _gen_timer_add, "timerCheckpoint": _gen_timer_checkpoint,
    "qteTouchSE": _gen_qte_touch_se,
}


def gen_ops_for_seed(seed: int, steps: int) -> list[dict[str, Any]]:
    """Deterministic op sequence for one seed; first ops cover every family once."""
    rng = random.Random(seed)
    families: list[str] = list(OPS_FAMILIES)
    rng.shuffle(families)
    while len(families) < steps:
        families.append(rng.choices(OPS_FAMILIES, weights=_FAMILY_WEIGHTS)[0])
    return [_GENERATORS[fam](rng) for fam in families[:steps]]


def run_ops_arm(oracle: Any, ops: list[dict[str, Any]],
                js_rows: list[Any]) -> list[Any]:
    """Replay ops sequentially on the real Thumb-2 guest.

    Each GameSwitch-family op resets guest state first (mirroring the
    oracle's per-vector discipline) so every op is subsequence-independent.
    `qteSlide` uses the JS grid/zoom row, exactly as the oracle's `_arm_one`.
    """
    gs = SCRATCH_GAMESWITCH
    results: list[Any] = []
    for op, js_row in zip(ops, js_rows):
        kind = op["kind"]
        try:
            if kind == "numeric":
                wrote, got = oracle.numeric_operate(op["op"], op["a"], op["b"])
                results.append(got if wrote else None)
            elif kind == "compare":
                use_vars = (op["a"] < 0 or op["b"] < 0
                            or op["a"] > 0xFFFF or op["b"] > 0xFFFF)
                results.append(oracle.script_compare(
                    op["op"], op["a"], op["b"], var_a=use_vars, var_b=use_vars))
            elif kind == "frame":
                results.append(list(oracle.frame_buffer_size(op["w"], op["h"])))
            elif kind == "clamp":
                results.append(oracle.correct_vol(op["v"]))
            elif kind == "channel":
                results.append(oracle.evt_play_sound_gate(op["bus"], op["slot"]))
            elif kind == "mix":
                results.append(oracle.calc_opt_vol(op["bus"], op["opt"], op["vol"]))
            elif kind == "itoa":
                results.append(oracle.itoa(op["v"], op["w"]))
            elif kind == "box":
                results.append(oracle.box_to_box_collision(
                    tuple(op["a"]), tuple(op["b"])))
            elif kind == "qteCircle":
                results.append(oracle.qte_circle_collision(
                    op["cx"], op["cy"], op["px"], op["py"], op["r"]))
            elif kind == "qteSlide":
                if not isinstance(js_row, dict) or js_row.get("gx") is None:
                    results.append({"error": "js-slide-grid-null"})
                else:
                    hit = oracle.qte_slide_node_collision(
                        js_row["gx"], js_row["gy"], op["px"], op["py"], js_row["zoom"])
                    results.append({"hit": hit})
            elif kind == "costume":
                oracle.reset_gs()
                oracle.set_cos_data(op["ch"], op["slot"], op["value"], op["flag"])
                results.append([oracle.get_cos_data(op["ch"], op["slot"], op["third"]),
                                oracle.get_real_cos_data(op["ch"], op["slot"], op["third"])])
            elif kind == "costume248":
                oracle.reset_gs()
                oracle.set_cos_data(op["ch"], 0, op["p0"], 1)
                oracle.set_cos_data(op["ch"], 1, op["p1"], 1)
                oracle.return_script_cos_data(op["ch"])
                results.append([op["ch"], oracle.get_real_cos_data(op["ch"], 0, 1),
                                oracle.get_real_cos_data(op["ch"], 1, 1)])
            elif kind == "bits1":
                oracle.reset_gs()
                oracle.set_bit(gs + GS_EVENTS_OFF, op["id"], op["val"])
                results.append(oracle.get_bit(gs + GS_EVENTS_OFF, op["id"]))
            elif kind == "bits2":
                oracle.reset_gs()
                oracle.set_2bit(gs + GS_EPI_OFF, op["id"], op["val"])
                results.append(oracle.get_2bit(gs + GS_EPI_OFF, op["id"]))
            elif kind == "bits4":
                oracle.reset_gs()
                pool = SCRATCH_MAPSET + op["uid"] + 0xC8
                oracle.set_4bit(pool, 0, op["val"])
                results.append(oracle.get_4bit(pool, 0))
            elif kind == "showGoal":
                oracle.reset_gs()
                oracle.set_show_goal(op["idx"])
                results.append(oracle.get_show_goal(op["idx"]))
            elif kind == "charProfile":
                oracle.reset_gs()
                oracle.set_switch_char_profile(op["id"], op["a"])
                results.append([oracle.get_switch_char_profile(op["id"]),
                                oracle.get_switch_char(0),
                                oracle.challenge_counter(20), oracle.challenge_counter(22)])
            elif kind == "extra":
                oracle.reset_gs()
                for _i in range(op["reps"]):
                    oracle.set_switch_extra(op["gk"], op["id"], op["value"])
                results.append([oracle.get_switch_extra(op["gk"], op["id"]),
                                oracle.challenge_counter(21), oracle.challenge_counter(23),
                                oracle.challenge_counter(9)])
            elif kind == "challenge":
                oracle.reset_gs()
                if op["gradePreset"] != -1:
                    oracle.set_challenge_grade(op["id"], op["gradePreset"])
                oracle.add_challenge_cnt(op["id"], op["delta"])
                results.append([oracle.challenge_counter(op["id"]),
                                oracle.get_challenge_grade(op["id"])])
            elif kind == "mapset":
                oracle.reset_gs()
                oracle.set_switch_obj_door_open(op["uid"], op["door"])
                oracle.set_switch_obj_motion(op["uid"], op["motion"])
                results.append([oracle.get_switch_obj_door_open(op["uid"]),
                                oracle.get_switch_obj_motion(op["uid"])])
            elif kind == "item":
                oracle.reset_gs()
                oracle.reset_item_obj([])
                item_out: list[Any] = []
                for sop, idx in op["seq"]:
                    if sop == "insert":
                        item_out.append(oracle.insert_item(idx))
                    elif sop == "remove":
                        oracle.remove_item_idx(idx)
                        item_out.append(oracle.item_slots())
                    elif sop == "have":
                        item_out.append(oracle.is_have_item_idx(idx))
                item_out.append(oracle.item_slots())
                results.append(item_out)
            elif kind == "itemMerge":
                oracle.reset_gs()
                uc = oracle._session.uc
                for ident in op["slots"]:
                    uc.mem_write(SCRATCH_ROWS11 + ident * 28 + 0x10, b"\x01")
                uc.mem_write(SCRATCH_ROWS12, struct.pack(
                    "<HHhhhxxi", op["slots"][0], op["slots"][1], 77, -1, -1, 4242))
                oracle.reset_item_obj([])
                for ident in op["slots"]:
                    oracle.insert_item(ident)
                rc = oracle.item_add_item(op["sa"], op["sb"])
                results.append([rc, oracle.item_slots()])
            elif kind == "timer":
                oracle.reset_gs()
                oracle.timer_start(op["slot"], op["sec"], op["script"], op["show"])
                f = oracle.timer_fields(op["slot"])
                results.append([f["initialMs"], f["totalMs"], f["script"], f["paused"]])
            elif kind == "timerAdd":
                oracle.reset_gs()
                oracle.timer_start(op["slot"], op["sec"], 999, 0)
                oracle.timer_add(op["slot"], op["delta"], 1)
                results.append(oracle.timer_fields(op["slot"])["totalMs"])
            elif kind == "timerCheckpoint":
                oracle.reset_gs()
                oracle.timer_set_checkpoint(op["sec"], 1, op["script"])
                cp = oracle.timer_checkpoint()
                results.append([cp["ms"], cp["script"], cp["flag"]])
            elif kind == "qteTouchSE":
                oracle.reset_gs()
                results.append(oracle.play_touch_se(op["id"], op["loop"]))
            else:
                results.append({"error": f"unknown op kind {kind!r}"})
        except Exception as exc:  # per-op guest fault: record honestly, keep going
            results.append({"error": f"{type(exc).__name__}: {exc}"})
    return results


def flip_js_value(value: Any) -> Any:
    """Synthetic 1-bit JS output fault (canary only): flip the low bit."""
    if isinstance(value, bool):
        return not value
    if isinstance(value, int):
        return value ^ 1
    if value is None:
        return 1
    if isinstance(value, list) and value and isinstance(value[0], int) \
            and not isinstance(value[0], bool):
        return [value[0] ^ 1] + list(value[1:])
    return value


def eval_js_ops(ops: list[dict[str, Any]]) -> list[Any]:
    """One batched Node subprocess evaluating the real JS exports for `ops`."""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", JS_RUNNER, json.dumps({"ops": ops})],
        cwd=str(ROOT), capture_output=True, text=True, check=True,
    )
    return json.loads(proc.stdout)["results"]


def _comparable(op: dict[str, Any], value: Any) -> Any:
    """Project a raw row onto the comparable shape (slide hit flag only)."""
    if op["kind"] == "qteSlide":
        if isinstance(value, dict) and "hit" in value:
            return value["hit"]
        return value
    return value


def compare_results(ops: list[dict[str, Any]], arm: list[Any], js: list[Any],
                    seed: int | None = None) -> list[dict[str, Any]]:
    mismatches: list[dict[str, Any]] = []
    for idx, (op, arm_val, js_val) in enumerate(zip(ops, arm, js)):
        arm_cmp = _comparable(op, arm_val)
        js_cmp = _comparable(op, js_val)
        if arm_cmp != js_cmp:
            entry: dict[str, Any] = {"opIndex": idx, "op": op, "arm": arm_cmp, "js": js_cmp}
            if seed is not None:
                entry = {"seed": seed, **entry}
            mismatches.append(entry)
    return mismatches


def ddmin(ops: list[dict[str, Any]], predicate: Callable[[list[dict[str, Any]]], bool],
          max_evals: int = 600) -> list[dict[str, Any]]:
    """Classic ddmin: shrink `ops` while `predicate(candidate)` stays True.

    Returns a 1-minimal failing subsequence (a single op when shrinkable),
    bounded by `max_evals` predicate evaluations.
    """
    current = list(ops)
    evals = 0

    def test(candidate: list[dict[str, Any]]) -> bool:
        nonlocal evals
        evals += 1
        return predicate(candidate) if evals <= max_evals else False

    if not current or not test(current):
        return current
    granularity = 2
    while len(current) >= 2:
        chunk = max(1, len(current) // granularity)
        reduced = False
        start = 0
        while start < len(current) and len(current) >= 2:
            candidate = current[:start] + current[start + chunk:]
            if candidate and test(candidate):
                current = candidate
                granularity = max(2, granularity - 1)
                chunk = max(1, len(current) // granularity)
                reduced = True
                start = 0
            else:
                start += chunk
        if not reduced:
            if granularity >= len(current):
                break
            granularity = min(len(current), granularity * 2)
    changed = True
    while changed and len(current) > 1:
        changed = False
        for idx in range(len(current)):
            candidate = current[:idx] + current[idx + 1:]
            if candidate and test(candidate):
                current = candidate
                changed = True
                break
    return current


def make_live_predicate(oracle: Any,
                        cache: dict[str, bool]) -> Callable[[list[dict[str, Any]]], bool]:
    """Fuzz-mode predicate: replay each candidate on guest + JS (memoized)."""
    def predicate(sub_ops: list[dict[str, Any]]) -> bool:
        key = _op_key_list(sub_ops)
        hit = cache.get(key)
        if hit is not None:
            return hit
        js = eval_js_ops(sub_ops)
        arm = run_ops_arm(oracle, sub_ops, js)
        result = any(_comparable(op, a) != _comparable(op, j)
                     for op, a, j in zip(sub_ops, arm, js))
        cache[key] = result
        return result

    return predicate


_CANARY_PADS: list[dict[str, Any]] = [
    {"kind": "numeric", "op": 2, "a": -10, "b": 30},
    {"kind": "frame", "w": 1280, "h": 768},
    {"kind": "clamp", "v": 50},
    {"kind": "numeric", "op": 3, "a": -7, "b": 19},
]
_CANARY_TARGETS: list[tuple[str, dict[str, Any]]] = [
    ("numericOperate", {"kind": "numeric", "op": 1, "a": 17, "b": 25}),
    ("gameSwitch", {"kind": "bits1", "id": 7, "val": 1}),
    ("geometry", {"kind": "frame", "w": 1280, "h": 720}),
    ("qte", {"kind": "qteCircle", "cx": 640, "cy": 384, "px": 700, "py": 420, "r": 75}),
]


def _canary_seq(target: dict[str, Any]) -> list[dict[str, Any]]:
    seq = [dict(_CANARY_PADS[i % len(_CANARY_PADS)]) for i in range(11)]
    seq.insert(5, target)
    return seq


def run_canary(elf_path: Path) -> dict[str, Any]:
    """Inject 1-bit JS faults; prove comparator + ddmin catch and shrink each.

    Canary sequences hold exactly one target op plus stateless pads, so all
    ops are subsequence-independent and the shrink predicate can reuse the
    one real guest run + one real JS batch per domain.
    """
    canaries: list[dict[str, Any]] = []
    reproducers: list[dict[str, Any]] = []
    checks = 0
    passed = 0
    baseline_clean = True
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack6ThumbOracle(session, elf_path)
        for name, target in _CANARY_TARGETS:
            seq = _canary_seq(target)
            js_clean = eval_js_ops(seq)
            arm = run_ops_arm(oracle, seq, js_clean)
            clean_failures = len(compare_results(seq, arm, js_clean))
            checks += len(seq)
            passed += len(seq) - clean_failures
            clean_ok = clean_failures == 0
            baseline_clean = baseline_clean and clean_ok
            arm_table = {_op_key(op): _comparable(op, val) for op, val in zip(seq, arm)}
            js_table = {_op_key(op): _comparable(op, flip_js_value(val) if op == target else val)
                        for op, val in zip(seq, js_clean)}

            def predicate(sub_ops: list[dict[str, Any]],
                          _arm: dict[str, Any] = arm_table,
                          _js: dict[str, Any] = js_table) -> bool:
                return any(_arm[_op_key(op)] != _js[_op_key(op)] for op in sub_ops)

            detected = bool(clean_ok and predicate(seq))
            shrunk = ddmin(seq, predicate) if detected else []
            shrunk_ok = bool(shrunk) and predicate(shrunk) and len(shrunk) <= 10
            canaries.append({"name": name, "detected": bool(detected and shrunk_ok),
                             "cleanMatches": clean_ok, "shrunkOps": shrunk,
                             "shrunkLen": len(shrunk)})
            if shrunk:
                reproducers.append({"name": name, "ops": shrunk})
    detected_count = sum(1 for c in canaries if c["detected"])
    ok = bool(baseline_clean and len(canaries) == len(_CANARY_TARGETS)
              and detected_count == len(canaries))
    return {
        "ok": ok, "pack": 6, "comparison": "thumb2-vm-fuzz", "mode": "canary",
        "seeds": 0, "steps": 0, "seedStart": 0,
        "passed": passed, "diverged": detected_count, "checks": checks,
        "mismatches": [], "reproducers": reproducers,
        "baselineClean": baseline_clean, "canaryCount": len(canaries),
        "detectedCount": detected_count, "canaries": canaries,
    }


def run_fuzz(elf_path: Path, seeds: int, steps: int, seed_start: int) -> dict[str, Any]:
    mismatches: list[dict[str, Any]] = []
    reproducers: list[dict[str, Any]] = []
    checks = 0
    passed = 0
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack6ThumbOracle(session, elf_path)
        predicate = make_live_predicate(oracle, {})
        for seed in range(seed_start, seed_start + seeds):
            ops = gen_ops_for_seed(seed, steps)
            js = eval_js_ops(ops)
            arm = run_ops_arm(oracle, ops, js)
            seed_mismatches = compare_results(ops, arm, js, seed=seed)
            checks += len(ops)
            passed += len(ops) - len(seed_mismatches)
            mismatches.extend(seed_mismatches)
            if seed_mismatches:
                shrunk = ddmin(ops, predicate)
                shrunk_js = eval_js_ops(shrunk)
                shrunk_arm = run_ops_arm(oracle, shrunk, shrunk_js)
                reproducers.append({
                    "seed": seed, "ops": shrunk,
                    "mismatches": compare_results(shrunk, shrunk_arm, shrunk_js),
                })
    diverged = len(mismatches)
    return {
        "ok": diverged == 0, "pack": 6, "comparison": "thumb2-vm-fuzz",
        "seeds": seeds, "steps": steps, "seedStart": seed_start,
        "passed": passed, "diverged": diverged, "checks": checks,
        "mismatches": mismatches, "reproducers": reproducers,
    }


def _blocked_report(seeds: int, steps: int, seed_start: int, error: str) -> dict[str, Any]:
    return {
        "ok": False, "pack": 6, "comparison": "thumb2-vm-fuzz",
        "seeds": seeds, "steps": steps, "seedStart": seed_start,
        "passed": 0, "diverged": 0, "checks": 0,
        "mismatches": [], "reproducers": [], "error": error,
    }


def _emit(report: dict[str, Any], out: str | None) -> None:
    if out:
        with Path(out).open("w", encoding="utf-8") as fh:
            fh.write(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, separators=(",", ":")))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Seeded Thumb-2 vs JS differential fuzzer for Pack 6 VM routines")
    parser.add_argument("--seeds", type=int, default=None, help="Number of seeds to run")
    parser.add_argument("--steps", type=int, default=None, help="Ops per seed")
    parser.add_argument("--seed-start", type=int, default=0, help="First seed (default 0)")
    parser.add_argument("--out", default=None, help="Write JSON report to this file")
    parser.add_argument("--canary", action="store_true",
                        help="Inject 1-bit JS faults proving comparator + shrinker detection")
    args = parser.parse_args(argv)
    seeds_val = args.seeds or 0
    steps_val = args.steps or 0
    if _IMPORT_ERROR is not None:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              f"runtime import blocked: {_IMPORT_ERROR}"), args.out)
        return 2
    if args.canary:
        try:
            report = run_canary(locate_elf())
        except Exception as exc:
            _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                                  f"{type(exc).__name__}: {exc}"), args.out)
            return 2
        _emit(report, args.out)
        return 0 if report["ok"] else 1
    if args.seeds is None or args.steps is None or args.seeds < 1 or args.steps < 1 \
            or args.seed_start < 0:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              "bad args: --seeds N>=1 and --steps M>=1 are required, "
                              "--seed-start >= 0"), args.out)
        return 2
    try:
        report = run_fuzz(locate_elf(), args.seeds, args.steps, args.seed_start)
    except Exception as exc:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              f"{type(exc).__name__}: {exc}"), args.out)
        return 2
    _emit(report, args.out)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
