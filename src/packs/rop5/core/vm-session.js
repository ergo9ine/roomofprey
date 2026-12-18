/**
 * RoP5 VM session interpreter helpers (extracted from vm.js): script/block
 * execution, game cases, polls and the session API, all operating on a
 * shared mutable session context object `st` built by createSessionState.
 */
import { parseRoP5Script } from './script.js';
import { resolveStrictUtf8Text } from '../../../platform/primitives/cfl-script.js';
import { ROP5_OPCODES } from './opcodes.js';
import { rop5SoundEventFromOpcode } from './audio.js';
import { applyRoP5Patch } from './patches/policy.js';
import {
  createRop5FlashLight as createRoP5FlashLight,
  rop5ProcObjEventDone as roP5ProcObjEventDone,
  rop5FlashActivate as roP5FlashActivate,
  stepRop5FlashLight as stepRoP5FlashLight,
  rop5FlashPollDone as roP5FlashPollDone,
  ROP5_CLUE_REVEAL_SCALE,
} from './field-state.js';
import { addRoP5FightValue, stepRoP5Fight, roP5SetDeadScreen, ROP5_QTE_OPS, rop5MinigameForOp } from './minigames/minigame.js';
// VM definitions (caps, slot counts, op tables, numeric/compare) are
// injected via st.vmDefs by vm.js createRoP5Session (no import cycle).

const fail = (msg) => {
  throw new Error(`rop5-vm: ${msg}`);
};

const throwingGameState = (vmDefs) => {
  const o = {};
  for (const name of vmDefs.gameQueries) {
    o[name] = () => fail(`unknown-game-query:${name}`);
  }
  return o;
};

export const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
export const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const u32 = (v) => v >>> 0;
export const i32 = (v) => v | 0;
export const signWord = (v) => (i32(v) < 0 ? -1 : 0);

// ---- thread / sametime routing (IsThisFuncForThread @0x110561) ----
const THREAD_OPS = new Set([
  65, 66, 69, 71, 72, 73, 74, 79, 83, 84, 85, 86, 87, 89, 90, 91, // [P5-G06] 77 stays synchronous: form 35 opens via LoadState, the tail continues
  94, 99, 105, 113, 125, 126, 127, 128, 129, 140, 141, 142, 143,
  145, 146, 148, 150, 152, 153, 154, 155, 156, 158, 159, 160, 161,
  163, 164, 165, 166, 167, 168, 169, 170, 171, 174, 175, 177, 178,
  179, 181, 184, 185, 186, 195, 196, 197, 198, 199, 200, 201, 208,
  210, 236, 239, 240, 241, 242, 243, 244, 245, 247, 250, 251, 255,
  256, 258,
]);

// Conditional-thread leaves that need runtime state. Returns 1 (thread),
// 0 (sync), or null (decided by the constant set / unimplemented throw).
const THREAD_LEAF_POPUP_OPS = new Set([109, 110, 111, 112, 117, 118]);
const THREAD_LEAF_GOAL_OPS = new Set([235, 238]);

function threadLeafPopup(op, cmd, sess) {
  // @0x110712: u16@10, or var[u16@10] (bank @5.0) when @4.0 set.
  const v = (cmdU8(cmd, 4) & 1)
    ? sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 10))
    : argU16(cmd, 10);
  return (v & 0xffff) === 1 ? 1 : 0;
}

function threadLeafGoal(op, cmd, sess) {
  // SetSwitchGoal* @0x11069a: the goal-row tree (SET_08, row=idx*12):
  // active s16@+4 != 0 -> sync; else threaded iff s16@+0xa != -1.
  // Round N: the row is a host read (getGoalRow) — J-vm §5 unresolved
  // singleton settled into the named query seam. (Only 238 reaches here:
  // 235 stays refused before dispatch.)
  const idx = (cmdU8(cmd, 4) & 1)
    ? s16(sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8)))
    : s16(cmdU16(cmd, 8));
  const row = sess.gameState.getGoalRow(idx);
  if (row.active !== 0) return 0;
  return row.startShown !== -1 ? 1 : 0;
}

function threadLeaf(op, cmd, sess) {
  if (THREAD_LEAF_POPUP_OPS.has(op)) return threadLeafPopup(op, cmd, sess);
  if (op === 119 || op === 121) {
    return sess.gameState.getLoadingGuard() === 0 ? 1 : 0; // @0x11068a
  }
  if (op === 204) {
    return argS8(cmd, 8) === 1 && argS8(cmd, 10) === 1 ? 1 : 0; // @0x1106f2
  }
  if (op === 162) {
    // EndSubs @0x1106de (HALFWORD): threaded iff the LOW u16 of the @8
    // operand (var or direct) == 1 (@4.0 gate; ldrh @0x1106e4/0x110730, the
    // sub/rsb/adc ==1 idiom @0x110730-36). The full var word never matters.
    const v = (cmdU8(cmd, 4) & 1)
      ? sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8)) & 0xffff
      : argU16(cmd, 8);
    return v === 1 ? 1 : 0;
  }
  if (THREAD_LEAF_GOAL_OPS.has(op)) return threadLeafGoal(op, cmd, sess);
  if (op === 259) {
    // @0x11073c: threaded iff GetSwitchExtra(sxtb(a), sxth(b)) == 0 (the
    // 1-v unsigned-lo idiom @0x110770-78), a/b = shared-gate u32 words.
    const gate = (off) => (cmdU8(cmd, 4) & 1)
      ? sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
      : cmdU32(cmd, off);
    return sess.gameState.getSwitchExtra(s8(gate(8)), s16(gate(12))) === 0 ? 1 : 0;
  }
  return null;
}

const isThreadOp = (op, cmd, sess) => {
  const leaf = threadLeaf(op, cmd, sess);
  if (leaf !== null) return leaf;
  return THREAD_OPS.has(op) ? 1 : 0;
};

// Sametime predicate (IsThisFuncForSameTimeFunc @0x110791). The flag bytes
// are @11 for ops 84/86 and @13 for ops 85/87 (fwd 4 / fwd 8 tails).
const isSametimeOp = (op, cmd) => {
  if (op === 84 || op === 86) return argS8(cmd, 11) === 1;
  if (op === 85 || op === 87) return argS8(cmd, 13) === 1;
  return false;
};

// ---- raw command byte readers (cmd.bytes = chunk stream, cmd.at = base) ----
const cmdU8 = (cmd, off) => cmd.bytes[cmd.at + off];
const cmdU16 = (cmd, off) => cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8);
const cmdU32 = (cmd, off) => u32(
  cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8)
  | (cmd.bytes[cmd.at + off + 2] << 16) | (cmd.bytes[cmd.at + off + 3] << 24),
);
const argU16 = (cmd, off) => cmdU16(cmd, off);
const argS8 = (cmd, off) => s8(cmdU8(cmd, off));
// Dest-bank bit for dest argv position p (bank bit lives in args.bank).
const cmdArgBank = (cmd, p) => (cmd.args.argv[p]?.bank === 'local' ? 1 : 0);

// SetTutorialSwitch op252 @0x113892 -> GameSwitch::SetTutorialSwitch(idx, val) @0x11a6e4
function runOp252TutorialSwitch(cmd, gs, readVarFn, emitFn, opNameFn, cmdArgsFn) {
  const idx = s16((cmdU8(cmd, 4) & 1)
    ? readVarFn((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8))
    : cmdU16(cmd, 8));
  const val = s8((cmdU8(cmd, 4) & 1)
    ? readVarFn((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 10))
    : cmdU16(cmd, 10));
  if (typeof gs.setTutorialSwitch === 'function') gs.setTutorialSwitch(idx, val);
  emitFn({ k: 'tutorial', name: opNameFn(cmd.op), idx, val, args: cmdArgsFn(cmd) });
}

// ---- chunk store: on-demand parse + block index + range table ----
// Mirrors MapScriptMem-per-chunk (entries indexed by id; the engine sorts
// for binary search — a Map is behaviourally identical for exact match)
// and MapScriptToFile (range table in chunk 1's databank head).
const parseRangeTable = (chunk1) => {
  const { bytes, bank } = chunk1;
  const u16e = (o) => bytes[bank + o] | (bytes[bank + o + 1] << 8);
  const u32e = (o) => u32(
    bytes[bank + o] | (bytes[bank + o + 1] << 8)
    | (bytes[bank + o + 2] << 16) | (bytes[bank + o + 3] << 24),
  );
  const total = u32e(0);
  const entrySize = u16e(4);
  const count = u16e(6);
  if (entrySize !== 12) fail(`range-table entry size ${entrySize}, want 12`);
  if (total !== 8 + count * 12) fail(`range-table total ${total} vs count ${count}`);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const o = 8 + i * 12;
    entries.push({ file: u32e(o), lo: i32(u32e(o + 4)), hi: i32(u32e(o + 8)) });
  }
  return entries;
};

// Signed MapScriptToFile replica (@0x1d7bb1): negative ids and small
// non-negative ids map to file 0; the rest scan the range table.
const mapScriptToFile = (entries, id, sign, splitId) => {
  const sid = i32(id);
  if (sign > 0) return scanRangeTable(entries, sid, sign);
  if (sign === 0) {
    if (sid >= splitId) return scanRangeTable(entries, sid, sign);
    return 0;
  }
  return 0;
};

const scanRangeTable = (entries, sid, sign) => {
  for (const e of entries) {
    const loSign = e.lo < 0 ? -1 : 0;
    const hiSign = e.hi < 0 ? -1 : 0;
    if (loSign > sign) continue;
    if (loSign === sign && e.lo > sid) continue;
    if (sign > hiSign) continue;
    if (sign === hiSign && sid > e.hi) continue;
    return e.file;
  }
  return -1;
};

const selectControl = (id, sign, splitId) => {
  // SelectControlEx @0x1d74e0: sign>0 -> control 0, sign<0 -> control 1,
  // sign==0 -> unsigned (bhs @0x1d74f8) id >= split ? 0 : 1 (id -1 reads huge).
  if (sign > 0) return 0;
  if (sign < 0) return 1;
  return (id >>> 0) >= splitId ? 0 : 1;
};

const createChunkStore = (chunks) => {
  if (!(chunks instanceof Map)) fail('chunks must be a Map<idx,{bytes,bank,count}>');
  const c1 = chunks.get(1);
  if (!c1) fail('chunk 1 (system blocks + range table) is required');
  const rangeTable = parseRangeTable(c1);
  const parsed = new Map(); // chunkIdx -> { blocks, byId, byAt, ordered, bank }
  const ensure = (idx) => {
    let p = parsed.get(idx);
    if (p) return p;
    const raw = chunks.get(idx);
    if (!raw) return null;
    const { blocks } = parseRoP5Script(raw.bytes, {
      bank: raw.bank, count: raw.count, chunkIndex: idx,
    });
    // The parser decodes args but omits the raw stream: attach it so the VM
    // can read flag/fwd/dest bytes (cmd.at is stream-relative; J-vm §2).
    for (const b of blocks) for (const c of b.commands) c.bytes = raw.bytes;
    const byId = new Map();
    for (const b of blocks) byId.set(b.id, b);
    // [p5-S01] P5-C19: chunk-wide command index in stream order — the engine
    // has no per-block command list (NextCommand walks raw offsets).
    const ordered = blocks.flatMap((b) => b.commands);
    const byAt = new Map();
    const byAtIdx = new Map();
    for (let i = 0; i < ordered.length; i += 1) {
      const c = ordered[i];
      byAt.set(c.at, c);
      if (!byAtIdx.has(c.at)) byAtIdx.set(c.at, i);
    }
    p = { blocks, byId, byAt, byAtIdx, ordered, bank: raw.bank, bytes: raw.bytes };
    parsed.set(idx, p);
    return p;
  };
  // Boot parses chunk 1 eagerly (InitScriptEngine loads file 0).
  ensure(1);
  return { rangeTable, ensure };
};

// Engine flag bits ([eng+0xc] @0x10c7e9: bit0 in-Run, bit2 busy, bit3 queue).
const EF_BUSY = 4;
const EF_QUEUE = 8;

const newSlot = (v = 0, s = 0) => ({ v: i32(v), s: i32(s) });

function rop5OpIndirectS16(ctx, cmd, off) {
  return s16((cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, off))
    : argU16(cmd, off));
}

function rop5OpIndirectU16(ctx, cmd, off) {
  return (cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, off))
    : argU16(cmd, off);
}

function rop5HandlePopupColl(ctx, cmd) { // SetShowPopup @0x111674
  const { op } = cmd;
  const ind = (cmdU8(cmd, 4) & 1) !== 0;
  const bk = (cmdU8(cmd, 5) & 1) ? 1 : 0;
  const id = s16(ind ? ctx.readVar(bk, argU16(cmd, 8)) : argU16(cmd, 8));
  const flag = s16(ind ? ctx.readVar(bk, argU16(cmd, 10)) : argU16(cmd, 10));
  // Native order in op109-112 @0x1116c2-f2:
  // 1) If flag==1 && GetLoadingGuard()==0, call SetShowPopup(kind=op-108, id) @0x1461dc.
  //    SetShowPopup @0x1461dc runs StopSkip() @0x1461f2, then for kinds 1..4 checks
  //    GetSwitchCollData(GS, kind-1, id) @0x146244; if non-zero (already unlocked),
  //    returns early @0x14624a WITHOUT setting [event+0xcf] or opening form 29.
  // 2) Unconditionally clear [eng+0x36d]=0 @0x1116d2 and call SetSwitchCollData @0x1116f2.
  const collKind = op - 109;
  const wouldTry = flag === 1 && ctx.gs.getLoadingGuard() === 0;
  if (wouldTry) ctx.ev.skip = false; // StopSkip @0x1461f2 runs before GetSwitchCollData @0x146244
  const alreadyUnlocked = wouldTry && ctx.gs.getSwitchCollData(collKind, id) !== 0;
  const shown = wouldTry && !alreadyUnlocked;
  const gated = wouldTry && alreadyUnlocked;
  if (shown) ctx.ev.popup = true; // [event+0xcf]=1 @0x1462a6
  ctx.eng.netFlag = false; // @0x1116d2
  // [p5-S07] SetSwitchCollData(GS, op-109, sxth id, 1, flag=1, this, GameScript_ExtraPopCB) @0x1116dc-f2.
  const coll = ctx.gs.setSwitchCollData(collKind, id, 1, true);
  if (coll.cb === 'now') ctx.eng.netFlag = true; // GameScript_ExtraPopCB @0x10fc34: strb 1,[eng+0x36d]
  ctx.emit({ k: 'popup', popupId: id, kind: op - 108, shown, ...(gated ? { gated: true } : {}), fetchKind: collKind });
  if (coll.cb === 'extra') ctx.emit({ k: 'extra-popup', ...coll.extra, via: `coll-100:${collKind}` });
  if (coll.cb === 'none') ctx.emit({ k: 'coll-gain-stalled', collKind, idx: id });
}

function rop5HandlePopupItem(ctx, cmd) { // ShowPopup(kind 0, id) + item call, StopSkip tail @0x1117ec
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  ctx.ev.skip = false;
  ctx.ev.popup = true;
  ctx.emit({ k: 'popup', popupId: id, kind: 0, shown: true });
  ctx.gs.insertItem(id); // InsertItem @0x111824 (unconditional, after SetShowPopup @0x111816)
}

function rop5HandleItemIdx(ctx, cmd) { // Insert/RemoveItemIdx(sxth) @0x1117ec tail-calls
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  if (cmd.op === 114) ctx.gs.insertItem(id);
  else ctx.gs.removeItemIdx(id);
  ctx.emit({ k: 'item', itemOp: cmd.op === 114 ? 'insert' : 'remove', idx: id });
}

function rop5HandleMenuLock(ctx, cmd) { // SetSwitchExtraMenuLock(sxth, 1) @0x111866 (tail 0x11ae30)
  const v = rop5OpIndirectS16(ctx, cmd, 8);
  ctx.gs.setSwitchExtraMenuLock?.(v, 1);
  ctx.emit({ k: 'menu-lock', v });
}

function rop5HandleSwitchExtra117(ctx, cmd) { // SetSwitchExtra(key op-115) @0x11189b:
  // GameSwitch.SetSwitchExtra @0x11bffc write (key, u16@8, flag) plus
  // the [eng+0x36d] arm GATED on (u16@10 == 1): @0x1118c0-c6 computes
  // the rsbs/adc ==1 idiom (plain adc, no shift) and @0x1118ca `cbz`
  // SKIPS the strb 0 @0x1118ce when the flag is 0. Threading has the
  // same predicate (@0x110712, threadLeaf), so with flag 0 the op
  // passes sync AND leaves the shared net byte untouched — the
  // unconditional clear here used to arm a wait nobody releases.
  // [p5-HA] GD-H3 the @0x1118d2-0x1118f8 call: r1 = kind = op-115
  // (`sub.w r1,r6,#0x73` @0x1118d4), r2 = idx = sxth(u16@8), r3 = val = 1
  // (`movs r3,#1` @0x1118ea). Stored on the host's EXTRA table when wired.
  if (ctx.qg16u(cmd, 10) === 1) ctx.eng.netFlag = false;
  const kx = cmd.op - 115;
  const ix = s16(rop5OpIndirectU16(ctx, cmd, 8) & 0xffff);
  ctx.gs.setSwitchExtra?.(kx, ix, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSwitchExtra210(ctx, cmd) { // SetSwitchExtra(key 1) @0x112df8 (branchlet shared with
  // op209): the (op == 210) rsbs/adc idiom @0x112df8-fe is constant-1
  // here, so the [eng+0x36d] arm @0x112e24 IS unconditional for op210
  // (op209 gets flag 0 -> no arm, no thread: see its own case).
  // [p5-HA] GD-H3 the @0x112e28-0x112e4e call: r1 = kind = (op+47)&0xff
  // (`add.w r1,r6,#0x2f; uxtb` @0x112e2a -> op210 -> 1), r2 = idx =
  // sxth(u16@8), r3 = val = 1 (`movs r3,#1` @0x112e40).
  ctx.eng.netFlag = false;
  const ix = s16(rop5OpIndirectU16(ctx, cmd, 8) & 0xffff);
  ctx.gs.setSwitchExtra?.((cmd.op + 47) & 0xff, ix, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSaveNet(ctx, cmd) { // save + network (guard re-check at case)
  const { op } = cmd;
  if (ctx.gs.getLoadingGuard() !== 0) return; // self-skip @0x11190e
  if (op === 119) ctx.emit({ k: 'loading-view', show: true });
  ctx.emit({ k: 'save-data', mode: op === 119 ? 0 : 2, saveType: op === 119 ? 0 : 2, arg: 0 }); // SaveDataType(0,0) @0x111932 / (2,0) @0x111a18
  if (op === 119) ctx.emit({ k: 'loading-view', show: false });
  ctx.eng.netFlag = false; // [0x36d]=0 @0x111944/0x111a22
  ctx.gstate.netState11 = 1; // [state+0x11]=1 (poll clears on done)
  ctx.emit({ k: 'network', req: op === 119 ? 'save119' : 'save121' });
  if (op === 119) ctx.gs.setSwitchGoalState?.(100, 2); // tail @0x1119aa-b6: SetSwitchGoalState(GS, 100, 2)
}

function rop5HandleSaveLoadData(ctx, cmd) {
  const { op } = cmd;
  // [p5-S09] P5-C36. [GS+0x27] guard @0x1119c0/@0x111a92/@0x111ace (the [GS+0x27] seam, not loadingGuard);
  // ShowLoadingView @0x10a310 ignores its byte and is host-view only (never loadingGuard).
  if (ctx.gs.getSwitchNetGuard() !== 0) return;
  if (op === 122) {
    const arg = s8(cmdU8(cmd, 8));
    const applied = typeof ctx.gs.saveDataType === 'function' ? (ctx.gs.saveDataType(3, arg, 'op122'), true) : false;
    ctx.emit({ k: 'save-data', mode: 3, saveType: 3, arg, loadingView: true, ...(applied ? { applied: true } : {}) }); // SaveDataType(3, ldrsb [cmd+8]) @0x111ab8
    return;
  }
  const loadType = op === 120 ? 1 : 4;
  const arg = op === 120 ? 0 : s8(cmdU8(cmd, 8));
  const applied = typeof ctx.gs.loadDataType === 'function' ? (ctx.gs.loadDataType(loadType, arg, `op${op}`), true) : false;
  ctx.emit({ k: 'load-data', loadType, arg, loadingView: true, ...(applied ? { applied: true } : {}) }); // @0x1119e0 / @0x111af2
  ctx.ev.loadNextMapPending = true; // SetLoadNextMap(-1) @0x1119f0/@0x111b02 -> [ev+0xe9] @0x13f4c8 (no +0x14 write)
}

function rop5HandleEmitScene(ctx, cmd) {
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleStoreHalf282A(ctx, cmd) { // op206 StoreHalf28 / op207 StoreHalf2A
  // Shared-gate u16@8/u16@10: when arg0==0 the stored value is 0xffff.
  const a0 = ctx.qg16u(cmd, 8);
  const a1 = ctx.qg16u(cmd, 10);
  const value = a0 === 0 ? 0xffff : a1;
  if (cmd.op === 206) ctx.ev.field28 = value;
  else { ctx.ev.field2A = value; ctx.ev.field2a = value; }
  ctx.emit({
    k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), value,
  });
}

function rop5HandleDelayFrames(ctx, cmd) { // SetDelayFrame @0x13f4ec (no write when skipping @0x13f4ee)
  const n = ctx.resolveOperand(cmd, 0, 'i32');
  if (!ctx.ev.skip) ctx.ev.delayFrames = n;
  ctx.emit({ k: 'delay-frames', frames: n });
}

function rop5HandleDelayMs(ctx, cmd) { // SetDelayMilliSecond @0x13f4f6 (u32 SECONDS, x1000)
  // [p5-S01] P5-C63: the case @0x111b4e pre-scales `mov.w r1,#0x3e8;
  // muls; asrs #31` (@0x111b6c-72) — signed i32 SECONDS * 1000 with
  // 32-bit wrap, sign-extended to the i64 SetDelayMilliSecond takes.
  // The port stored the raw seconds as ms (1,000x too short). Math.imul
  // is the muls; BigInt(ms) keeps op126(0xffffffff) exact and both
  // operands of the poll comparison BigInt (never Number-vs-BigInt).
  const secs = ctx.resolveOperand(cmd, 0, 'u32');
  const ms = Math.imul(i32(secs), 1000);
  ctx.ev.delayMs = BigInt(ms);
  ctx.ev.delayMsStart = BigInt(ctx.sessionNowMs());
  ctx.emit({ k: 'delay-ms', ms });
}

// ChangeObjMot* thread ops 127-129 (procObjEvent poll @0x110344: NULL
// controller is done immediately; else AND over per-element fade/motion
// results @0x10d35a/@0x10d398 — field-state `rop5ProcObjEventDone`). The
// host supplies pending elements through gs.objEventPending(); with no
// field mounted the AND-over-empty is done, like the null-guard arm.
function rop5HandleObj127(ctx, cmd) { // @0x111b92: uid=u16@8, fadeFrames=u16@a,
  // motion=u16@c, loop=s8@e -> SetChangeObjMot(mode 2) @0x10d28c +
  // GameSwitch.SetSwitchObjMotion(s8(motion)) @0x111bee/@0x11a2f4.
  const uid = ctx.qg16(cmd, 8);
  const fadeFrames = ctx.qg16(cmd, 10);
  const motion = ctx.qg16(cmd, 12);
  const loop = argS8(cmd, 14);
  ctx.ev.objBusy = true;
  ctx.gs.setSwitchObjMotion?.(ctx.gstate.curMap, uid, s8(motion));
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, mode: 2, fadeFrames, motion, loop });
}

function rop5HandleObj128(ctx, cmd) { // @0x111bfa: uid=u16@8, fadeFrames=u16@a ->
  // SetChangeObjMot(mode 0 HIDE) @0x10d28c +
  // GameSwitch.SetSwitchObjShow(0) @0x111c42/@0x11a0a4.
  const uid = ctx.qg16(cmd, 8);
  const fadeFrames = ctx.qg16(cmd, 10);
  ctx.ev.objBusy = true;
  ctx.gs.setSwitchObjShow?.(ctx.gstate.curMap, uid, 0);
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, mode: 0, fadeFrames, show: 0 });
}

function rop5HandleObj129(ctx, cmd) { // @0x111c54: uid=u16@8, fadeFrames=u16@a,
  // motion=u16@c, loop=s8@e -> SetChangeObjMot(mode 1 SHOW) @0x10d28c +
  // SetSwitchObjShow(1) @0x111caa/@0x11a0a4.
  const uid = ctx.qg16(cmd, 8);
  const fadeFrames = ctx.qg16(cmd, 10);
  const motion = ctx.qg16(cmd, 12);
  const loop = argS8(cmd, 14);
  ctx.ev.objBusy = true;
  ctx.gs.setSwitchObjShow?.(ctx.gstate.curMap, uid, 1);
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, mode: 1, fadeFrames, motion, loop, show: true });
}

function rop5HandleObjShake130(ctx, cmd) { // SetSwitchObjShake @0x111ce0 ->
  // @0x11a1a8: uid=u16@8 (gated), a=s8@a, b=s8@b (direct bytes),
  // c=u16@c (gated; stack flag = (c==1)), e=s16(u16@e) -> s8.
  const uid = ctx.qg16(cmd, 8);
  const a = argS8(cmd, 10);
  const b = argS8(cmd, 11);
  const c = ctx.qg16(cmd, 12);
  const e = s8(ctx.qg16(cmd, 14));
  const on = c === 1;
  ctx.gs.setSwitchObjShake?.(ctx.gstate.curMap, uid, on ? 1 : 0, a, b, e);
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, on, a, b, c, e });
}

function rop5HandleObjDoor131(ctx, cmd) { // SetSwitchObjDoorOpen @0x111d5c ->
  // @0x11a0f4: uid=u16@8, open=s8@a (ldrsb direct).
  const uid = ctx.qg16(cmd, 8);
  const open = argS8(cmd, 10);
  ctx.gs.setSwitchObjDoorOpen?.(ctx.gstate.curMap, uid, open);
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, open });
}

function rop5HandleObjObserve133(ctx, cmd) { // SetObserveModeEnable_EachObj
  // @0x111dec: uid=i16@8, value=i16@a -> controller @0x10dbdc (enable =
  // (value==1)) + SetSwitchObjObserve @0x11a348.
  const uid = ctx.qg16(cmd, 8);
  const value = ctx.qg16(cmd, 10);
  const enable = value === 1;
  ctx.gs.setSwitchObjObserve?.(ctx.gstate.curMap, uid, enable ? 1 : 0);
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, enable, value });
}

function rop5HandleObjMove134(ctx, cmd) { // SetEventMoveData @0x111e50 ->
  // @0x10dc22: uid=u32@8, then u32@12/@16/@20/@24 + i16@28/i16@30 (all
  // under the shared @4.0 gate; the last is logicalised to 0/1 there).
  const uid = ctx.qg32(cmd, 8);
  const values = [ctx.qg32(cmd, 12), ctx.qg32(cmd, 16), ctx.qg32(cmd, 20),
    ctx.qg32(cmd, 24), ctx.qg16(cmd, 28), ctx.qg16(cmd, 30)];
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd), uid, values });
}

function rop5HandleMapBackScp(ctx, cmd) { // [p5-EA] SetSwitchMapBackScpIdx @0x111da1 -> tail @0x11a43c.
  const sel = ctx.resolveOperand(cmd, 0, 'u32');
  const val = sel === 0 ? -1 : i32(ctx.resolveOperand(cmd, 1, 'u32'));
  ctx.gs.setSwitchMapBackScpIdx?.(ctx.gstate.curMap, val);
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5ResolveTalkCharAction(ctx, ch, mot, bef) {
  if (bef !== 1) return { action: mot, afterMot: -1 };
  const befMot = s8(ctx.gs.getTalkCharBefMotData(ch, mot));
  return { action: befMot, afterMot: befMot >= 0 ? 2 * mot : -1 };
}

function rop5HandleTalkCharSet(ctx, cmd) { // SetTalkChar @0x111eba -> @0x13f794:
  // (char s8@8, slot s8@9, shiftFlag s8@10, motion s8@11, befFlag s8@12).
  // The case pushes the stack args in cmd order (@0x111eba-ec:
  // [sp]=cmd+0xa, [sp+4]=cmd+0xb, [sp+8]=cmd+0xc). In the callee the
  // motion is r7 = [sp+0x2c] = cmd+0xb (@0x13f7a8); the +28 shift is
  // gated by [sp+0x28] = cmd+0xa (@0x13f7e0 `cmp #1` -> @0x13f7e8
  // `adds r7,#0x1c` — ONLY ==1 shifts, value 2 does not); and
  // [sp+0x30] = cmd+0xc is the BefMot flag handed to SetTalkCharMotion
  // @0x13f71c (`ldrsb [sp+0x20]; cmp #1` @0x13f72c: ==1 ->
  // getTalkCharBefMotData @0x18d4ac result is the action byte, else the
  // motion is stored directly @0x13f754). Same (gate, motion, flag)
  // shape as op137 (@0x111ef0 -> @0x13f958, cmp r7,#1 @0x13f972).
  // Enter state [ev+0x75+i*6]: 0 = enter slide-in bounce, 1 = settled
  // present, 2 = leave slide-out bounce. A leaving slot is revived here
  // (never remains 2 and self-deletes); a settled same-char re-target
  // preserves 1.
  const ch = argS8(cmd, 8);
  const slot = argS8(cmd, 9);
  const shift = argS8(cmd, 10); // +28 gate   (cmd+0xa)
  const mot0 = argS8(cmd, 11); // motion      (cmd+0xb)
  const bef = argS8(cmd, 12); // BefMot flag (cmd+0xc)
  if (slot < 0 || slot > 4) fail(`talkslot-oob:${slot}:${ctx.where()}`);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const sl = ctx.ev.charSlots[slot];
  const sameChar = sl.char === ch;
  // Occupied guard @0x13f7c6: only same-char re-target or a leaving slot
  // (enter 2) can be placed; an occupied slot with another char is a no-op.
  if (sl.char !== -1 && sl.enter !== 2 && !sameChar) return;
  const mot = shift === 1 ? s8(mot0 + 28) : mot0;
  const resolved = rop5ResolveTalkCharAction(ctx, ch, mot, bef);
  sl.char = ch;
  sl.motion = mot;
  sl.action = resolved.action;
  sl.afterMot = resolved.afterMot;
  if (!(sameChar && sl.enter === 1)) sl.enter = ctx.ev.skip ? 1 : 0;
}

function rop5HandleTalkCharLeave(ctx, cmd) { // SetTalkCharLeave(char) @0x111ee1 -> @0x13f868: slot found
  // by char (@0x13f656); skipping (u8[ev+8]) clears the slot at once,
  // otherwise it writes leave state 2 (@0x13f91a..0x13f920).
  const ch = argS8(cmd, 8);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  if (ctx.ev.skip) ctx.resetCharSlot(i);
  else {
    ctx.ev.charSlots[i].enter = 2;
    ctx.ev.charSlots[i].afterMot = -1;
  }
}

function rop5HandleTalkCharMotion(ctx, cmd) { // SetTalkCharMotionByCharIndex @0x111ef1 -> @0x13f958:
  // (char s8@8, shiftFlag s8@9, motion s8@10, befFlag s8@11).
  const ch = argS8(cmd, 8);
  const shift = argS8(cmd, 9);
  const mot0 = argS8(cmd, 10);
  const bef = argS8(cmd, 11);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  const mot = shift === 1 ? s8(mot0 + 28) : mot0;
  const resolved = rop5ResolveTalkCharAction(ctx, ch, mot, bef);
  const sl2 = ctx.ev.charSlots[i];
  sl2.motion = mot;
  sl2.action = resolved.action;
  sl2.afterMot = resolved.afterMot;
}

function rop5HandleTalkCharShake(ctx, cmd) { // SetTalkCharShake @0x111f0d -> @0x13f6f4: (char, x s8@10,
  // y s8@12, on = (s8@14 == 1) — the ==1 idiom @0x111f42; [0x92+i]/
  // [0x97+i]/[0x9c+i], params written even when off).
  const ch = ctx.qgS8(cmd, 8);
  const x = ctx.qgS8(cmd, 10);
  const y = ctx.qgS8(cmd, 12);
  const on = ctx.qg16u(cmd, 14) === 1; // ==1 idiom on the u16 (@0x111f42)
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  ctx.ev.charSlots[i].shake = on ? { on: true, x, y } : { on: false, x: 0, y: 0 };
}

function rop5HandleTalkCharAllLeave(ctx, cmd) { // SetTalkCharAllLeave @0x111f5f -> @0x13f93c
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  for (let i = 0; i < 5; i++) {
    if (ctx.ev.charSlots[i].char === -1) continue;
    if (ctx.ev.skip) ctx.resetCharSlot(i);
    else {
      ctx.ev.charSlots[i].enter = 2;
      ctx.ev.charSlots[i].afterMot = -1;
    }
  }
}

function rop5HandleQteTimingMiniRush(ctx, cmd) {
  // Shared arm @0x11201c (StopSkip @0x11201e; arg0 = sxth'd u32@8 word,
  // @10-11 dead pad): op142 (r6 0x8e) -> RunQTE_Timing @0x1495fc ->
  // ActivateQTE_Timing; op144 (r6 0x90) -> RunQTE_MiniRush @0x149518 ->
  // ActivateQTE_MiniRush @0x11df5c (bars, win, lose, se). SYNC for op144
  // (tbh default @0x110522): no waiter; the op145 parks that follow poll
  // the singleton.
  ctx.qteCase(cmd, [ctx.qgT(cmd, 8), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQte5(ctx, cmd) {
  // RunQTE_Rush/Release/AddQTE_MiniTab
  // @0x111f6b (r6 0x8c/0x8d/0x91 -> @0x149640/@0x14968c/@0x1494cc):
  // 4 sxth'd i16 + u32@16 sxth'd at the callee; StopSkip head.
  ctx.qteCase(cmd, [ctx.qg16(cmd, 8), ctx.qg16(cmd, 10), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQteSlide143(ctx, cmd) {
  // RunQTE_Slide @0x111f6b (r6 0x8f -> @0x1495b0): arg1 sxtb.
  ctx.qteCase(cmd, [ctx.qg16(cmd, 8), ctx.qgS8(cmd, 10), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQteTab146(ctx, cmd) {
  // RunQTE_Tab @0x11208b (6 args with @4.0 / @5.0):
  ctx.qteCase(cmd, [ctx.qgT(cmd, 8), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qg16(cmd, 16), ctx.qg16(cmd, 18), ctx.qg32(cmd, 20)]);
}

function rop5HandleStartFight(ctx, cmd) { // StartFight @0x1120f5 -> cGameInGameEvent::StartFight
  // CODE @0x140a14 (read this round): u8[ev+0x13d]=1, s32[ev+0x140]
  // = arg (the fail-script id; -1 sentinel @0x140ac0), the damage
  // byte gs[+0x2c1b0] := 10 (@0x140a1c/2e `movs r2,#0xa; strb`),
  // tail SetFightSpr(0) @0x140964. Sync (tbh default 0x01f2).
  ctx.ev.fightGate = true;
  ctx.ev.fightFailScript = i32(ctx.resolveOperand(cmd, 0, 'u32'));
  ctx.ev.fight = { damage: 10, countdown: ctx.ev.fight?.countdown ?? 0 };
  ctx.emit({ k: 'fight-start', failScript: ctx.ev.fightFailScript });
}

function rop5HandleAddFightValue(ctx, cmd) { // AddFightValue @0x11211f -> CODE @0x1409d8 (read this
  // round): `u8 gs[+0x1b0] += s8` clamped 0..10 (@0x1409f2-fe), arms
  // the 8-frame flash countdown u8[ev+0x144]=8 (@0x140a02), tail
  // SetFightSpr(0) @0x140a0a. minigame.js `addRoP5FightValue` is the
  // byte model; the park releases through `stepRoP5Fight`
  // (`ProcFightDamage` @0x140a90) in the poll below. [p5-AA] Z-H3.
  const val = ctx.qgS8(cmd, 8); // @0x112124-3c: gated u16@8 halfword, sxtb
  ctx.ev.fight = addRoP5FightValue(ctx.ev.fight?.damage ?? 0, val, 0);
  ctx.ev.fightBusy = true;
  ctx.emit({ k: 'fight', val, damage: ctx.ev.fight.damage });
}

function rop5HandleExitFight(ctx) { // ExitFight @0x11214b -> CODE @0x140a8c: clears the
  // [ev+0x13d] gate; sync.
  ctx.ev.fightGate = false;
  ctx.emit({ k: 'fight-exit' });
}

function rop5HandleStartInquiry(ctx, cmd) { // StartInquiry @0x112157 (StopSkip; text bank+u32@8 with
  // @4.0 tm, then 4 sxth'd i16 @12/14/16/18): opens the Inquiry form
  // (0x1f), arms [ev+0x15f] (poll @0x11036e -> @0x140c64).
  ctx.ev.skip = false;
  const text = ctx.resolveText(cmd, 0);
  const a = ctx.qg16(cmd, 12); const b = ctx.qg16(cmd, 14);
  const c = ctx.qg16(cmd, 16); const d = ctx.qg16(cmd, 18);
  ctx.ev.inquiryOpen = true;
  ctx.etimer1On(((b << 16) >> 16) * 1000); // StartInquiry ETimerOn(1, smulbb(b,1000)) @0x1490d4-f2
  ctx.emit({ k: 'inq-open', text, a, b, c, d });
}

function rop5HandleInquiryGauge(ctx, cmd) { // [p5-S04] P5-C22 SetInquiryGauge @0x1121bc (no StopSkip;
  // sxth @0x1121da) -> @0x140c3c: CheckExistForm(0x1f) @0x140c4c (closed
  // = no-op @0x140c50) -> SetGaugeMot(0,1,v) @0x17f014. The op==1 arm
  // NEVER writes the gauge [form+0x27e]; it marks the [max(0,g-v),+min(v,g))
  // preview cells with sprite motion 0x13 (host view). Sync (tbh 0x110522).
  const v = ctx.qg16(cmd, 8);
  ctx.emit({ k: 'inq-gauge', v, applied: ctx.gs.isInquiryFormOpen(), side: 0, gaugeOp: 1 });
}

function rop5HandleInquiryAns(ctx, cmd) { // SetInquiryAns @0x1121e9 (StopSkip; 7 sxth'd i16 @8..20;
  // @0x1493e8 -> form 0x1f), arms [ev+0x161] (poll @0x110376 -> @0x140c76).
  ctx.ev.skip = false;
  const answers = [];
  for (let i = 0; i < 7; i++) answers.push(ctx.qg16(cmd, 8 + i * 2));
  ctx.ev.inquiryAns = true;
  ctx.emit({ k: 'inq-ans', answers });
}

function rop5HandleInquiryDamage(ctx, cmd) { // SetInquiryDamage @0x112265 -> CODE @0x14944c (read this
  // round): teardown `bl #0x1492f0(ev, 0x1f)` @0x149456, then the
  // park byte [ev+0x162]=1 is written ONLY when the Inquiry form
  // (0x1f) EXISTS (@0x14946a `cbz` past @0x149478; form check via
  // @0x13e5ac) — a closed inquiry passes SYNC (the old unconditional
  // arm invented a park the engine never takes). The a1<0 leg
  // (@0x149476 bge) also arms [ev+0x164]=8 + SetFightSpr(0) @0x140964.
  const a = ctx.qg16(cmd, 8);
  const b = ctx.qg16(cmd, 10);
  const armed = ctx.gs.isInquiryFormOpen();
  if (armed) {
    ctx.ev.inqDamageBusy = true;
    ctx.ev.inqDamage = { armed: true, a, b };
  } else {
    ctx.ev.inqDamage = { armed: false, a, b };
  }
  ctx.emit({ k: 'inq-damage', a, b, armed, sprRefresh: b < 0 });
}

function rop5HandleCloseInquiry(ctx) { // CloseInquiry @0x149494 (parks only if form open)
  if (ctx.gs.isInquiryFormOpen()) ctx.ev.inquiryClosing = true;
  ctx.emit({ k: 'inquiry-close' });
}

function rop5HandleSetClue(ctx, cmd) { // SetClue @0x1122a6 (P5-BA/[p5-S04]): StopSkip @0x10ffb2,
  // operands sxth(u16@8)/sxth(u16@10) (@0x1122d6-d8), tail `b @0x146488`
  // SetClue -> StartClue @0x17fac0: row = SET_25 [xls+0x50] + a*24
  // (s16[+0] icon set, s8[+2] slot count @0x17fae0), [0x30]=b (@0x17fadc),
  // SetCluePoint @0x17fa88 clears [0x25..0x29] (@0x17fa9c), [0x2f]=0,
  // [0x2a]=count, [0x2b]=0 (SetClueValue @0x17fa2a-2e), SetState(1)
  // (@0x17fa6a); [0x24]=1 (@0x17fae8); sound 0x4d. The thread parks on
  // ProcClue (@0x110392 -> @0x140dd4 -> @0x17fb78).
  ctx.ev.skip = false; // StopSkip @0x1122a8
  const a = ctx.qg16(cmd, 8);
  const b = ctx.qg16(cmd, 10);
  const count = s8(ctx.gs.getClueSlotCount(a)); // sxtb @0x17fae0
  ctx.ev.clueFireId = b; // [0x30] @0x17fadc
  ctx.ev.clueRevealed.fill(0); // SetIsSearchClue @0x17fa9c
  ctx.ev.clueSlots = count & 0xff; // [0x2a] @0x17fa2a
  ctx.ev.clueAcquired = 0; // [0x2b] @0x17fa2e
  ctx.setClueState(1); // [0x2f]=0 @0x17faa4, [0x2e]=1 @0x17fab2
  ctx.ev.clueActive = true; // [0x24] @0x17fae8
  ctx.ev.clueRow = a; // AddClue's SET_25 row index (@0x17fad2)
  ctx.ev.clueSet = typeof ctx.gs.getClueIconSet === 'function' ? s16(ctx.gs.getClueIconSet(a)) : -1; // StartClue @0x17fad6 ldrh + sxth @0x17fade
  ctx.emit({ k: 'clue', name: ctx.opName(cmd.op), a, b, slots: count, closeUiForm: 0x19, soundId: 0x4d });
}

function rop5HandleGetClue(ctx, cmd) { // GetClue @0x1122e6: StopSkip @0x1122e8; operand sxtb(u16@8)
  // @0x11230e -> @0x140dac -> GameEvSpClue::GetClue @0x17fb38. When the
  // slot [0x25+i] is already set: SetClueState(0), no sound @0x17fb46.
  // Otherwise SetClueState(2) @0x17fb50, [0x2c]=i @0x17fb58, [0x25+i]=1
  // @0x17fb5e, sound 0x4e (@0x17fb6e). Parks on ProcClue state 2.
  ctx.ev.skip = false; // StopSkip @0x1122e8
  const slot = ctx.qgS8(cmd, 8); // sxtb @0x11230e
  if (slot < 0 || slot > 4) fail(`clue-slot-oob:${slot}:${ctx.where()}`);
  const already = ctx.ev.clueRevealed[slot] !== 0; // [0x25+slot] @0x17fb40-44
  if (already) ctx.setClueState(0); // @0x17fb46-4c
  else { ctx.setClueState(2); ctx.ev.clueSel = slot; ctx.ev.clueRevealed[slot] = 1; } // @0x17fb50-5e
  ctx.emit({ k: 'clue-get', slot, already, soundId: already ? null : 0x4e });
}

function rop5HandleEndClue(ctx, cmd) { // EndClue @0x11231c -> @0x140dc0 -> GameEvSpClue::EndClue
  // @0x17fb08: [0x24]=0 (@0x17fb10), image freed, SetClueState(0). Sync.
  ctx.ev.clueActive = false;
  ctx.setClueState(0);
  ctx.emit({ k: 'clue-end', name: ctx.opName(cmd.op) });
}

function rop5HandleStartSubs(ctx, cmd) { // StartSubs @0x112329 (no StopSkip; idx = sxth(u32@8),
  // text bank+u32@12 with @4.0 tm, n = i16@16) -> @0x149b98: sets
  // [0x181]=1/[0x182]=10 and opens the subs form (0x22). Poll
  // @0x11039a -> @0x140e38 (form exists + film/answer state running).
  // [p5-DA] the ENGINE does not park at op158: StartSubs @0x149b98
  // arms the meter and the busy byte but leaves [form+0x116] (the
  // SetSubsState chain) at 0, and `GameEvSpSubs::ProcSubs` @0x1803d0
  // returns DONE for state 0 or 10 (@0x1803d8-e: the plain-ADC ==1
  // idiom on state==10, ORed with state==0 @0x1803e4-8, cbnz -> @1).
  // The state chain is armed to 4 by SetQuestion (@0x1805ae
  // `SetSubsState(4,1)`) — the op160 leg. So the park holds from
  // op160 (the quiz), not from the form open.
  const idx = ctx.qgT(cmd, 8);
  const text = ctx.resolveText(cmd, 1);
  const n = ctx.qg16(cmd, 16);
  ctx.ev.subsOpen = true;
  ctx.ev.subsBusy = false; // [0x181] @0x149bb6 is NOT the polled byte — the
  // poll reads the state chain; busy is cleared by EndSubs @0x149b82
  ctx.ev.subsMeter = 10; // [ev+0x182] = 10 @0x149b9e-a0
  ctx.emit({ k: 'subs-start', idx, text, n });
}

function rop5HandleChangeFilmMot(ctx, cmd) { // ChangeFilmMot @0x11236f (no StopSkip; i16@8) -> @0x140de8
  // (film proc while the subs form is open); shares the subs poll.
  ctx.emit({ k: 'subs-film-mot', mot: ctx.qg16(cmd, 8) });
}

function rop5HandleSetSubsQuestion(ctx, cmd) { // SetSubsQuestion @0x11239b (StopSkip; a i16@8, text =
  // bank + SIGNED u16@10, b/c/d i16@12/14/16) -> @0x1493ac (form 0x22).
  // [p5-DA] SetQuestion @0x18045c ARMS the chain: state 4 (@0x1805ae
  // `SetSubsState(4,1)`) — ProcSubs now returns 0 (not done) until the
  // player's clue tap runs 4->5->11(verdict popup)->...->9->10, so the
  // thread holds HERE (the form-exists gate @0x1493ca cbz: with no
  // mounted form the op passes sync — the port's park lifts anyway the
  // frame the view closes/EndSubs clears).
  ctx.ev.skip = false;
  const a = ctx.qg16(cmd, 8);
  const text = ctx.resolveText(cmd, 1);
  const b = ctx.qg16(cmd, 12); const c = ctx.qg16(cmd, 14); const d = ctx.qg16(cmd, 16);
  if (ctx.ev.subsOpen) ctx.ev.subsBusy = true; // form-exists gate @0x1493ca
  ctx.emit({ k: 'subs-question', a, text, b, c, d });
}

function rop5HandleAddSubsDamage(ctx, cmd) { // AddSubsDamage @0x112420 (no StopSkip; sxth @0x11243e) ->
  // @0x140e0c: [0x182] = uxtb([0x182] - d); sxtb < 0 -> 0, > 10 -> 10
  // (@0x140e1c-26); [0x183] = 8 (@0x140e2a-2e); SetFightSpr(1) @0x140e32.
  // Parks on ProcSubsDamage @0x1103a2 -> 8 polls (pollThreadOp below).
  const d = ctx.qg16(cmd, 8); // sxth @0x11243e
  const raw = s8((ctx.ev.subsMeter - d) & 0xff); // @0x140e0c-1a
  ctx.ev.subsMeter = raw < 0 ? 0 : (raw > 10 ? 10 : raw); // @0x140e1c-26
  ctx.ev.subsShake = 8; // @0x140e2a-2e
  ctx.emit({ k: 'subs-damage', delta: d, meter: ctx.ev.subsMeter, shake: 8, fightSpr: 1 });
}

function rop5HandleEndSubs(ctx, cmd) { // EndSubs @0x11244c (no StopSkip; u16 operand normalized to
  // bool @0x11246a-70) -> @0x149b5c: SetDeadAllEventUiForm(0x22)
  // @0x149b64; b==0 -> [0x181]=0 + ManageShowForm(0,0x22,0) close
  // @0x149b82-8e; b!=0 -> CheckExistForm(0x22) then SetEndSucMot
  // @0x149b7c (state 12 success motion). Thread rule is the SEPARATE
  // halfword==1 leaf @0x1106de.
  const raw = (cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8)) & 0xffff
    : cmdU16(cmd, 8);
  const success = raw !== 0; // @0x11246a-70 adds/it ne/movs
  if (success) { if (ctx.ev.subsOpen) ctx.ev.subsBusy = true; } // SetEndSucMot @0x149b7c
  else { ctx.ev.subsBusy = false; ctx.ev.subsOpen = false; } // @0x149b82-8e
  ctx.emit({ k: 'subs-end', success, deadForms: [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72] });
}

function rop5HandleStartInsight(ctx, cmd) { // StartInsight @0x11247d (StopSkip; 4 x i16 @8..14,
  // u32@16 (stacked full), text bank+u32@20 with @4.0 tm) -> @0x148e4c:
  // insight form 0x16, arms [ev+0x184] (poll @0x1103aa -> @0x140ea0).
  ctx.ev.skip = false;
  const a = ctx.qg16(cmd, 8); const b = ctx.qg16(cmd, 10);
  const c = ctx.qg16(cmd, 12); const d = ctx.qg16(cmd, 14);
  const e = ctx.qg32(cmd, 16);
  const text = ctx.resolveText(cmd, 5);
  // [p5-S05] StartInsight @0x148e82-8c: c == -1 re-reads [ev+0x185]
  // (ldrsb), else the operand is the candle count.
  const candles = c === -1 ? s8(ctx.ev.insightCandles) : c;
  ctx.ev.insightBusy = true;
  ctx.emit({ k: 'insight-start', a, b, c, d, e, text, candles });
}

function rop5HandleContinueInsight(ctx, cmd) { // ContinueInsight @0x1124f0 (StopSkip @0x1124f2; four sxth'd
  // i16 @8..14 @0x112530-38) -> @0x148de0: reuse/mount insight form
  // 0x16, SetInsight(a,b,currentCandles,c,d,NULL) @0x17cdc8 (candles =
  // ldrsb [ev+0x185] @0x148e1c), SetInsightState(1), [0x184]=1,
  // [0x160]=1. Parks on the insight poll @0x1103aa.
  ctx.ev.skip = false; // StopSkip @0x1124f2
  const a = ctx.qg16(cmd, 8); const b = ctx.qg16(cmd, 10);
  const c = ctx.qg16(cmd, 12); const d = ctx.qg16(cmd, 14); // sxth @0x112530-38
  const candles = s8(ctx.ev.insightCandles); // @0x148e1c
  ctx.ev.insightBusy = true; // [0x184]=1 @0x148e3a
  ctx.emit({ k: 'insight-continue', a, b, c, d, candles, insightState: 1 });
}

function isFadeRamping(f) {
  return Boolean(f && f.counter < f.limit);
}

function snapRoP5FadeLayer(ev, layer) {
  const f = ev.fade[layer];
  if (!f) return;
  if (f.flag === 2) f.counter = f.limit;
  else ev.fade[layer] = null;
}

function stepRoP5FadePoll(ev, layer) {
  const f = ev.fade[layer];
  if (!f) {
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  if (ev.skip || f.counter >= f.limit) {
    snapRoP5FadeLayer(ev, layer);
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  f.counter += 1;
  if (f.counter >= f.limit) {
    snapRoP5FadeLayer(ev, layer);
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  return false;
}

function rop5CapScenarioTimerOnResume(t, elapsed, policy) {
  if (!(t.duration > 0) || !(t.initialDuration > 0)) return;
  if (!applyRoP5Patch(policy, 'ROP5-B14', 'vm.timerResumeCap', { duration: t.duration, initialDuration: t.initialDuration })) {
    return;
  }
  const maxDur = elapsed + t.initialDuration;
  if (t.duration > maxDur) t.duration = maxDur;
}

function rop5HandleFadeState(ctx, cmd) { // SetFadeState*
  const { op } = cmd;
  const a = ctx.cmdArgs(cmd); // [c1, c2, c3, extra]
  const layer = op >= 168 ? 1 : 0; // op167 (chan 2) is LAYER 0 with 165/166
  const flag = op === 165 || op === 168 ? 2 : 1; // @0x112584-a0 ADC+remap
  if (op === 167 && ctx.gstate.loadNextMap !== -1 && ctx.gstate.firstExecCount !== 2) {
    ctx.emit({ k: 'fadestate', ch: layer, flag, args: a, op, gated: true });
    return;
  }
  ctx.ev.fade[layer] = {
    flag,
    limit: Math.max(0, a[3] | 0),
    counter: 0,
    r: Math.min(255, Math.max(0, a[0] | 0)), // c1 = RED (@0x18ec30 R->byte0)
    g: Math.min(255, Math.max(0, a[1] | 0)),
    b: Math.min(255, Math.max(0, a[2] | 0)),
  };
  ctx.ev.fadeBusy = true;
  ctx.emit({ k: 'fadestate', ch: layer, flag, args: a, op });
}

function rop5HandleBgEffect(ctx, cmd) {
  ctx.ev.bgBusy = true;
  const rawArgs = ctx.cmdArgs(cmd);
  const args = cmd.op === 184 && rawArgs.length >= 6
    && !applyRoP5Patch(ctx.patchPolicy, 'ROP5-B04', 'vm.op184DurationOperand', { frames: rawArgs[3], blue: rawArgs[2] })
    ? [rawArgs[0], rawArgs[1], rawArgs[2], rawArgs[2], rawArgs[4], rawArgs[5]]
    : rawArgs;
  ctx.emit({ k: 'bgeffect', name: ctx.opName(cmd.op), args });
}

function rop5HandleFocusLine(ctx, cmd) {
  ctx.ev.focusBusy = true;
  ctx.emit({ k: 'focusline', args: ctx.cmdArgs(cmd) });
}

function rop5HandleFxEmit(ctx, cmd) {
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleFxBusy(ctx, cmd) {
  ctx.ev.fxBusy[cmd.op] = true;
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleDeadScreen(ctx, cmd) { // SetDeadScreen @0x112947 -> CODE @0x142308: the installer
  // passes r1 = (u16@8 == 1) (`sub/rsbs/adc` @0x11296c-7a) and the
  // callee maps it `cmp r1,#0; ite eq; moveq #4; movne #0`
  // (@0x142308-0e): operand 1 -> state 0, else 4 ([p5-S14] P5-C70
  // F-02). [ev+0x218]=a1 is the ART ADDEND, [0x215]=[0x216]=1
  // (@0x142318-26). The park releases when the DRAW stage clears
  // [0x215] (states 3/-1, @0x1421b8-d6): boot.js runs that screen.
  const a0 = ctx.qg16u(cmd, 8);
  const a = a0 === 1;
  const b = ctx.qg16(cmd, 10);
  const c = s8(cmdU8(cmd, 12));
  ctx.ev.dead = roP5SetDeadScreen(a0, b, c);
  ctx.ev.deadBusy = true;
  ctx.emit({ k: 'deadscreen', a, b, c, state: ctx.ev.dead.state, artAddend: ctx.ev.dead.artAddend });
}

function rop5HandleFxEnable(ctx, cmd) { // SetFire/VignettingEffectEnable(arg==1) @0x11298a
  const v = rop5OpIndirectU16(ctx, cmd, 8);
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), enabled: (v & 0xffff) === 1 });
}

function rop5HandleSetEffSprite(ctx, cmd) { // SetEffSprite @0x140fc4: SLOT = s8@0xd direct (0..2),
  // id = sxth(@8, indirect-aware). Occupied slots free first @0x140fe4.
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  const slot = s8(cmdU8(cmd, 13));
  if (slot < 0 || slot > 2) fail(`effslot-oob:${slot}:${ctx.where()}`);
  ctx.ev.effSlots[slot] = { id };
  ctx.emit({ k: 'effsprite', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleChangeEffSpriteMot(ctx, cmd) { // ChangeEffSpriteMot: no alloc @0x141094
  ctx.emit({ k: 'effsprite', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleDeleteEffSprite(ctx, cmd) { // DeleteEffSprite: frees by ID @0x141164 (argv1: fade mode)
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  const at = ctx.ev.effSlots.findIndex((s) => s !== null && s.id === id);
  if (at >= 0) ctx.ev.effSlots[at] = null;
  ctx.emit({ k: 'effsprite-del', args: ctx.cmdArgs(cmd) });
}

function rop5HandleFixEffSpr(ctx, cmd) {
  ctx.emit({ k: 'fixeffspr', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleEffDelay(ctx) {
  ctx.emit({ k: 'effdelay' }); // parks on ProcEffDelay
}

function rop5HandleStartStaff(ctx) { // StartStaff @0x113574 (P5-BA): tail `b @0x14992c`, NO
  // StopSkip. [ev+0x1f8]=1 @0x149936; row count = GetXlsCount(0x26)
  // (SET_38, @0x149940) stored [ev+0x1ea]; limit = (draw height @0x1812e0)
  // - 0x3c stored [ev+0x1ec] (@0x14995a); rows spawn @0x141648; tail UI
  // form 0x48 (@0x149250 show + @0x1492f0). THREAD op: tbh arm
  // @0x11041c -> @0x14163c = `[ev+0x1f8]^1` — done when the byte is
  // cleared at @0x1497c6 (staff teardown; the DRAW-side staff proc
  // @0x149878: FillFullAlphaRect @0x181804, scroll @0x1415a0, spawn
  // @0x1416f0 — the rows staff.js paints). [p5-S14] P5-C71: boot.js
  // mounts the roll on this event, draws/steps it in the Render stage
  // and calls resolveStaff when InitStaff empties the list.
  ctx.ev.staffBusy = true; // [ev+0x1f8] @0x149936
  ctx.emit({ k: 'staff-start', form: 0x48, rowSet: 0x26 });
}

function rop5HandleCutIn(ctx, cmd) { // SetCutIn* @0x1417c5
  // style = op-197 (attack/def/special/eye), char = u16@8 (@0x141828
  // smulbb x52 CHARACTER row read), side = s8@10 (0/1). THREAD op parks
  // on ProcCutIn @0x1418d5; the cut-in ends on sprite-1 IsEnd wrap
  // (@0x141d08) or skip. The model is cutin.js (P5-BB); boot mounts it.
  const char = ctx.qg16u(cmd, 8);
  const side = ctx.qgS8(cmd, 10);
  ctx.ev.cutinBusy = true;
  ctx.emit({ k: 'cutin', name: ctx.opName(cmd.op), style: cmd.op - 197, char, side, args: ctx.cmdArgs(cmd) });
}

function rop5HandleCloseup(ctx, cmd) { // SetCloseup @0x141dd5: arg0 show (u16@8: 1 show / 0 hide),
  // arg1 id (u16@0xa, 0..54). THREAD op parks on ProcCloseup @0x141e19;
  // done when the sprite action <= 0 (loop keeps the art up until a hide).
  // [p5-S14 review] F-18: the installer passes show = (u16@8 == 1) (`sub r0,r1,#1; rsbs r1,r0,#0;
  // adc r1,r1,r0` @0x112bf8-0x112c00, the == 1 idiom) and the id `sxth` (@0x112bfc): an operand 2
  // takes the hide path. The 223 shipped op201s are direct 0/1 with ids 0..54.
  const show = ctx.qg16u(cmd, 8);
  const id = ctx.qg16(cmd, 10);
  ctx.ev.closeupBusy = true;
  ctx.emit({ k: 'closeup', show: show === 1, id, args: ctx.cmdArgs(cmd) });
}

function rop5HandleStopSkip(ctx) { // StopSkip
  ctx.ev.skip = false;
  ctx.emit({ k: 'stop-skip' });
}

function rop5HandleOp124(ctx, cmd) { // @0x111b06: StopSkip, then strb (u8@9 == 1) -> [gClSaveData]
  ctx.ev.skip = false; // StopSkip @0x111b0a
  ctx.ev.saveDataByte0 = cmdU8(cmd, 9) === 1 ? 1 : 0; // ==1 idiom @0x111b10-1e, GOT gClSaveData
  ctx.emit({ k: 'stop-skip', v: ctx.ev.saveDataByte0 });
}

function rop5HandleSetMainChar(ctx, cmd) { // SetMainCharacter @0x112c1c: id = u16@8 (var-indirect on
  // @4.0 like op205, but no closure instance sets @4.0) -> strb & 0xff
  // at GameSwitch+0x26 (@0x11a7fa); the chars emit is unchanged.
  const mraw = rop5OpIndirectU16(ctx, cmd, 8);
  ctx.gs.setMainCharacter(mraw & 0xff);
  ctx.emit({ k: 'chars', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSetPopupChar(ctx, cmd) { // SetPopupChar @0x112c4c: direct s8@8/s8@9/u8@10 reads
  const a = s8(cmdU8(cmd, 8));
  const id = s8(cmdU8(cmd, 9));
  const flag = cmdU8(cmd, 10);
  // ShowPopup(kind 5, id) @0x1461dc iff a==1 && flag==1; the char
  // call (0x11a878) is unconditional.
  const shown = a === 1 && flag === 1;
  if (shown) ctx.ev.popup = true;
  ctx.gs.setSwitchPassChar?.(id, s8(flag)); // tail b.w SetSwitchPassChar @0x11a878 (unconditional)
  ctx.emit({ k: 'popup-char', id, flag: s8(flag), shown });
}

function rop5HandleSetSwitchEvent(ctx, cmd) { // [p5-DA] SetSwitchEvent @0x112c88
  let id;
  if (cmdU8(cmd, 4) & 1) {
    const varIdx = applyRoP5Patch(ctx.patchPolicy, 'ROP5-B22', 'vm.op205IndirectIndex', { op: cmd.op })
      ? argU16(cmd, 8)
      : cmdU32(cmd, 8);
    id = s16(ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, varIdx) & 0xffff);
  } else {
    id = s16(argU16(cmd, 8)); // direct u16@8 (@0x112c8e)
  }
  const val = s8(cmdU8(cmd, 10));
  ctx.gs.setSwitchEvent(id, val);
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleNetWait208(ctx, cmd) { // net wait @0x112d35 (PG-01)
  ctx.ev.skip = false; // StopSkip @0x112d36
  ctx.eng.netFlag = false; // strb 0,[eng+0x36d] @0x112d4c
  // StartNetwork(0x1f, sxth GS+0) @0x112dd0..0x112dd2; omits SetGoMainMenu (unlike op83).
  ctx.emit({
    k: 'network', req: 0x1f, clearChapter: true, goMainMenu: false, args: ctx.cmdArgs(cmd),
  });
}

function createETimerLane() {
  return { duration: -1, initialDuration: -1, start: -1, accum: -1, paused: false };
}

function etimerElapsed(lane, nowMs) { // ETimerDraw @0x1402b2-32e
  return lane.paused ? lane.accum : lane.accum + (nowMs - lane.start);
}

function etimerInit(lane) { // ETimerInit @0x140064
  lane.duration = -1; lane.initialDuration = -1; lane.start = -1; lane.accum = -1; lane.paused = false;
}

function etimerPause(lane, pause, nowMs) { // ETimerPause @0x1400e8
  if (lane.duration < 1) return; // @0x140104-0a
  const p = Boolean(pause);
  if (lane.paused === p) return; // @0x14010e-12
  lane.paused = p; // @0x140114
  if (p) lane.accum += nowMs - lane.start; // @0x140118-5a
  else lane.start = nowMs; // @0x140160-7c
}

function etimerOn(lane, ms, nowMs) { // ETimerOn @0x140184 (lands PAUSED: On then Pause(1))
  lane.duration = ms; lane.initialDuration = ms; lane.start = nowMs; lane.accum = 0;
  etimerPause(lane, false, nowMs);
  etimerPause(lane, true, nowMs);
}

function etimerAdd(lane, ms, nowMs = 0, patchPolicy = null) { // ETimerAdd @0x140212
  if (!(lane.duration > 0)) return;
  const delta = (ms << 16) >> 16;
  lane.duration += delta;
  if (!(lane.duration > 0)) { lane.duration = 0; return; }
  if (delta > 0 && lane.initialDuration > 0
    && applyRoP5Patch(patchPolicy, 'ROP5-B14', 'vm.etimerResumeCap', { delta, duration: lane.duration, initialDuration: lane.initialDuration })) {
    const el = etimerElapsed(lane, nowMs);
    const maxDur = el + lane.initialDuration;
    if (lane.duration > maxDur) lane.duration = maxDur;
  }
}

function etimerExpired(lane, nowMs) { // ETimerDraw return @0x1403fc-0e
  return lane.duration < 0 ? false : etimerElapsed(lane, nowMs) >= lane.duration;
}

function etimerState(lane, nowMs) {
  if (lane.duration < 0) return null;
  const el = etimerElapsed(lane, nowMs);
  return Object.freeze({
    durationMs: lane.duration,
    elapsedMs: el,
    remainMs: el >= lane.duration ? 0 : lane.duration - el,
    paused: lane.paused,
  });
}

/** op90/91 camera focus: resolve the target the host pans to (see case). */
function rop5RunCameraFocus(ctx, op, cmd) {
  const { ev, emit: emitFn, opName: opNameFn, cmdArgs: cmdArgsFn, qg16u: qg16uFn } = ctx;
  ev.cameraBusy = true;
  const on = op === 90;
  let targetUid = null;
  let big = false;
  let frames;
  if (on) {
    targetUid = qg16uFn(cmd, 8); // u16@8 (shared-gate), exact targetUid
    big = cmdU8(cmd, 10) !== 0; // u8@10 size mode, never an axis
    frames = Math.max(1, cmdU8(cmd, 11)); // u8@11 duration frames
  } else {
    frames = Math.max(1, cmdU8(cmd, 8)); // op91 u8@8 duration frames
  }
  emitFn({
    k: 'cam-focus', name: opNameFn(op), on,
    target: targetUid, targetUid, big, frames, speed: frames,
    args: cmdArgsFn(cmd),
  });
}

/** op77 world-map arm: park the thread while form 35 is up (see case). */
function rop5RunWorldMap77(ev, cmd, resolveOperandFn, emitFn) {
  ev.worldMapBusy = true;
  ev.worldMapSelection = null;
  ev.goWorldMap = true; // SetWorldMap @0x13f4e6 sets [ev+0xea]
  emitFn({ k: 'world-map', map: resolveOperandFn(cmd, 0, 'i32') });
  ev.skip = false;
}

/** Round-N/Q wait kinds (extracted from waitKindOf for the complexity gate). */
function rop5WaitKindRoundN(op) {
  if ((op >= 140 && op <= 143) || op === 145 || op === 146) return 'qte';
  if (op === 148) return 'fight';
  if (op === 150) return 'inq-open';
  if (op === 152) return 'inq-ans';
  if (op === 158 || op === 159 || op === 160 || op === 162) return 'subs';
  if (op === 161) return 'subs-damage';
  if (op === 163 || op === 164) return 'insight';
  if (op === 186) return 'deadscreen';
  if (op === 235 || op === 236 || op === 238) return 'bigoal';
  if (op === 255) return 'retry';
  if (op === 256) return 'timeup';
  if (op === 153) return 'inq-damage';
  return null;
}

function rop5RunChapterClear83(ctx, cmd) { // op83 @0x11109a: StopSkip + SetGoMainMenu + netFlag = false
  let chapter = cmdU32(cmd, 8);
  if (cmdU8(cmd, 4) & 1) chapter = ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, chapter);
  ctx.ev.skip = false; // StopSkip @0x11109c
  ctx.eng.netFlag = false;
  ctx.ev.goMainMenu = true; // SetGoMainMenu @0x111166
  ctx.ev.goMainMenuOp = 83;
  ctx.emit({ k: 'chapter-clear', chapter });
}

function rop5RunSelectStart102(ev, cmd, resolveOperandFn, emitFn, nowMs) {
  // SetSelectStart(a,b,c,d,e) @0x147535: [0xf6]=kind, [0xf4]=mode, [0xfc]=default branch, [0x100]=a5.
  const a = resolveOperandFn(cmd, 0, 'i16');
  const b = resolveOperandFn(cmd, 1, 's8');
  const c = resolveOperandFn(cmd, 2, 'i16');
  const d = resolveOperandFn(cmd, 3, 'i16');
  const e = resolveOperandFn(cmd, 4, 'i16');
  ev.selectOptions = [];
  ev.selectDefault = d;
  ev.printBox.show = 0; // ShowPrintWindow(0,0) @0x14753e
  const s = ev.select;
  s.kind = a; s.mode = b; s.timerSec = c; s.defaultBranch = d; s.a5 = e;
  s.question = null; s.answers = []; s.answer = null;
  if (c > 0) etimerOn(ev.choiceTimer, c * 1000, nowMs); // ETimerOn(0, c*1000) @0x14757e -> @0x1401ee (starts PAUSED)
  else etimerInit(ev.choiceTimer); // @0x147590: timerSec <= 0 -> duration = -1
  emitFn({ k: 'select-start', a, b, c, d, e });
}

function rop5HandleSwitchExtra209(ctx, cmd) { // SetSwitchExtra(kind 0, sxth), no netFlag touch @0x112df8
  // [p5-HA] GD-H3: shares the op210 branchlet; kind = (op+47)&0xff @0x112e2a
  // (op209 -> 0), idx = sxth(u16@8), val = 1 (@0x112e40). op209's rsbs/adc
  // idiom @0x112df8 is constant-0, so NO [eng+0x36d] arm and no thread.
  const v = rop5OpIndirectS16(ctx, cmd, 8);
  ctx.gs.setSwitchExtra?.((cmd.op + 47) & 0xff, v, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: [v] });
}

function rop5HandleFlashLight(ctx, cmd) { // ActivateFlashLight @0x117818 (case @0x113728): the single
  // i8@8 operand a1 arms the slm flashlight. THREAD op: first activation
  // lands on the idle state (0/1) -> done at once; a re-activation on a
  // live instance enters a transition (2/3) which the poll ramps to idle
  // (@0x110478 -> ProcForScriptEvent @0x117355, field.js roP5FlashPollDone).
  const a1 = s8(cmdU8(cmd, 8));
  ctx.ev.flash = roP5FlashActivate(ctx.ev.flash ?? createRoP5FlashLight(), a1);
  ctx.emit({ k: 'flashlight', a1 });
}

const GAME_CASE2_HANDLERS = Object.freeze({
  109: rop5HandlePopupColl, 110: rop5HandlePopupColl, 111: rop5HandlePopupColl, 112: rop5HandlePopupColl,
  113: rop5HandlePopupItem,
  114: rop5HandleItemIdx, 115: rop5HandleItemIdx,
  116: rop5HandleMenuLock,
  117: rop5HandleSwitchExtra117, 118: rop5HandleSwitchExtra117,
  119: rop5HandleSaveNet, 121: rop5HandleSaveNet,
  120: rop5HandleSaveLoadData, 122: rop5HandleSaveLoadData, 123: rop5HandleSaveLoadData,
  124: rop5HandleOp124,
  125: rop5HandleDelayFrames,
  126: rop5HandleDelayMs,
  127: rop5HandleObj127, 128: rop5HandleObj128, 129: rop5HandleObj129,
  130: rop5HandleObjShake130, 131: rop5HandleObjDoor131, 133: rop5HandleObjObserve133, 134: rop5HandleObjMove134,
  132: rop5HandleMapBackScp,
  135: rop5HandleTalkCharSet,
  136: rop5HandleTalkCharLeave,
  137: rop5HandleTalkCharMotion,
  138: rop5HandleTalkCharShake,
  139: rop5HandleTalkCharAllLeave,
  140: rop5HandleQte5, 141: rop5HandleQte5, 145: rop5HandleQte5,
  142: rop5HandleQteTimingMiniRush, 144: rop5HandleQteTimingMiniRush,
  143: rop5HandleQteSlide143,
  146: rop5HandleQteTab146,
  147: rop5HandleStartFight,
  148: rop5HandleAddFightValue,
  149: rop5HandleExitFight,
  150: rop5HandleStartInquiry,
  151: rop5HandleInquiryGauge,
  152: rop5HandleInquiryAns,
  153: rop5HandleInquiryDamage,
  154: rop5HandleCloseInquiry,
  155: rop5HandleSetClue,
  156: rop5HandleGetClue,
  157: rop5HandleEndClue,
  158: rop5HandleStartSubs,
  159: rop5HandleChangeFilmMot,
  160: rop5HandleSetSubsQuestion,
  161: rop5HandleAddSubsDamage,
  162: rop5HandleEndSubs,
  163: rop5HandleStartInsight,
  164: rop5HandleContinueInsight,
  165: rop5HandleFadeState, 166: rop5HandleFadeState, 167: rop5HandleFadeState, 168: rop5HandleFadeState, 169: rop5HandleFadeState,
  170: rop5HandleBgEffect, 174: rop5HandleBgEffect, 175: rop5HandleBgEffect, 183: rop5HandleBgEffect, 184: rop5HandleBgEffect, 185: rop5HandleBgEffect,
  171: rop5HandleFocusLine,
  172: rop5HandleFxEmit, 173: rop5HandleFxEmit, 176: rop5HandleFxEmit, 180: rop5HandleFxEmit, 182: rop5HandleFxEmit, 194: rop5HandleFxEmit,
  177: rop5HandleFxBusy, 178: rop5HandleFxBusy, 179: rop5HandleFxBusy, 181: rop5HandleFxBusy,
  186: rop5HandleDeadScreen,
  187: rop5HandleFxEnable, 188: rop5HandleFxEnable,
  189: rop5HandleSetEffSprite,
  190: rop5HandleChangeEffSpriteMot,
  191: rop5HandleDeleteEffSprite,
  192: rop5HandleFixEffSpr, 193: rop5HandleFixEffSpr,
  195: rop5HandleEffDelay,
  196: rop5HandleStartStaff,
  197: rop5HandleCutIn, 198: rop5HandleCutIn, 199: rop5HandleCutIn, 200: rop5HandleCutIn,
  201: rop5HandleCloseup,
  202: rop5HandleStopSkip,
  203: rop5HandleSetMainChar,
  204: rop5HandleSetPopupChar,
  205: rop5HandleSetSwitchEvent,
  206: rop5HandleStoreHalf282A, 207: rop5HandleStoreHalf282A,
  208: rop5HandleNetWait208,
  209: rop5HandleSwitchExtra209,
  210: rop5HandleSwitchExtra210,
  247: rop5HandleFlashLight,
});

function createScenarioTimerLane(paused) {
  return paused
    ? { duration: -1, initialDuration: -1, start: -1, accum: -1, show: false, paused: true, id: -1, cpMs: -1, cpId: -1, cpAbs: false, motion: null, remain: 0 }
    : { duration: -1, initialDuration: -1, start: -1, accum: -1, paused: false, id: -1, remain: 0 };
}

export function createSessionState({ chunks, gameState = null, rng = null, patchPolicy = null, vmDefs }) {
  if (!chunks) fail('chunks is required');
  if (!vmDefs) fail('vmDefs is required');
  const gs = { ...throwingGameState(vmDefs), ...(gameState || {}) };
  const st = {
    vmDefs,
    store: createChunkStore(chunks),
    gs,
    sessionPatchPolicy: patchPolicy ?? gs.patchPolicy ?? null,
    rand32: rng || (() => Math.floor(Math.random() * 0x100000000)),
    eng: createEngState(),
    gmFired: false,
    gstate: createGstateState(),
    sc: createScState(vmDefs),
    ev: createEvState(vmDefs),
    events: [], // published op events (host drains via takeEvents)
    finishedBlock: null, // last block that ran to End (host: fire next?)
    currentCmd: null, // command under execution (for refusals)
    gameCase2Ctx: null,
    clockNowMs: 0,
    inner: null,
  };
  st.inner = { readVar: (...args) => readVar(st, ...args), gameState: gs };
  return st;
}

function createEngState() {
  return {
    flags: 0, // [eng+0xc]
    pending: 0, // [eng+8]
    queue: [], // FIFO at [eng+0x14]
    stacked: [], // FIFO at [eng+0x10]
    groupOpen: false, // [eng+0x18]
    threadOps: [], // [eng+0x1c], cap 200
    sametimeOps: [], // [eng+0x344], cap 10
    sametimeFlag: false, // [eng+0x340]
    netFlag: true, // [eng+0x36d], set by GetInstance @0x11000c
    netExtra: null, // [eng+0x370/+0x374/+0x378] op259 network-staged extra query
    fileNo: [0, 0], // per-control file ([0x6a]/[0x68]); control 1 always 0
  };
}

function createGstateState() {
  return {
    mode: 0, // [state+0x2e]: field (0), event (1), map-load (3/4), menu (5)
    formSerial: 0, // MakeInGameForm @0x150814: one construct on each return to 0
    defOffset: 0, // [state+0x20]
    defLocked: false, // [state+0x24]
    loadNextMap: -1, // [state+0x18] (InitStateParam @0x14f14a)
    curMap: -1, // [state+0x14] (InitStateParam @0x14f14a; op75/76/250/LoadEandD write it)
    firstExecCount: 0, // [state+0x25]: CTor strb 0 @0x14f5b4; RunEventScript b1 tail @0x150f56-66 (read by SetFadeState chan 2 @0x13fdca, S16)
    endingReplay: 0, // [state+0x2f]: only RunEnding @0x1517f0 writes it (op80 gate)
    p1c: -1, // [state+0x1c] (SetSubField show @0x14f198 / InitStateParam @0x14f14a)
    p1e: -1, // [state+0x1e] (SetSubField show @0x14f19a / hide @0x14f1c2 / InitStateParam)
    // [p5-S01] P5-C18: the RunEventScript @0x150ea4 deferral stash —
    // null, or { id, absolute } = stashed script id [0x50] + stashed b3 [0x4b]
    // (pending flag [0x4a] = non-null). Set ONLY by the FindFormWithType(1)
    // deferral arm (@0x150ecc-eda); the write lock [0x24] is NEVER consulted
    // on this path — the old `locked ? 0 : offset` proxy was a misroute.
    runDefer: null,
    // [p5-S03] P5-C20: the two scenario-countdown lanes of cGameInGameState
    // (InitTimer @0x14fedc fresh state): main +0x168 i64 duration (-1 off),
    // +0x170 start stamp, +0x178 accumulated ms, +0x180 show, +0x181 paused
    // (fresh 1), +0x184 expiry id, +0x188/+0x190/+0x194 checkpoint
    // {ms,id,absolute}, +0x164 motion sprite; lane2 mirrors at
    // +0x198/+0x1a0/+0x1a8/+0x1b0 (fresh 0)/+0x1b4 (InitTimer2 @0x150224).
    // `remain` is the last DrawTimer-computed display value (@0x1511cc).
    timer: createScenarioTimerLane(true),
    timer2: createScenarioTimerLane(false),
  };
}

function createScState(vmDefs) {
  return {
    control: 1, // ChangeControl(1) at boot @0x10c820
    chunk: 1, // active chunk index
    file: 0, // [0x14] active file number
    block: null, // [0x18] active block id
    cursor: 0, // [0x8] command offset in stream
    state: 1, // [0xc]: 1 idle, 2 running
    pump: 7, // [0xe] pump byte
    tf: false, // bit0 of [0x10]
    stack: [], // tSCP_STACK_ENTRY chain ([0x60])
    counter74: 0, // [0x74]: maintained, never branched on (J-vm §3)
    execMode: false, // [0x6c]&1 (ExecScript)
    multiDelay: 0, // [0x80] (op30 writer; absent in corpus)
    waiter: null, // [0x7c] cScriptPlay waiter
    global: Array.from({ length: vmDefs.globalSlots }, () => newSlot()),
    locals: [], // frames of 8 slots; top = locals[locals.length-1]
  };
}

function createEvStateA() {
  return {
    skip: false, // [ev+8]
    saveDataByte0: 0, // [gClSaveData] byte 0, written by op124 @0x111b1e
    delayFrames: 0, // [ev+0xb8]
    delayMs: 0n, // [ev+0xbc]
    delayMsStart: 0n, // [ev+0xc4]
    printAck: false, // [ev+0xec]
    printTyping: false, // [ev+0x30]!=0 (typewriter active)
    printBox: { show: 0, done: 0 }, // [0x3f]/[0x3e]
    printPopup: false, // [ev+0x48]
    popup: false, // [ev+0xcf]
    selectOpen: false, // [ev+0x120]
    selectOptions: [], // texts+values from op103/104
    selectDefault: 0, // op102 arg3 ([ev+0xfc])
    mapName: false, // [ev+0xcc]
    field26: 0, // [ev+0x26] op70 StoreField26
    field28: 0, // [ev+0x28] op206 StoreHalf28
    field2A: 0, // [ev+0x2a] op207 StoreHalf2A
    field2a: 0, // lowercase alias of field2A
    inquiryClosing: false, // [ev+0x163]
    effSlots: [null, null, null], // effect-sprite slots (189/190 busy)
    fieldBusy: false, // slm procEvent state (84-87/89/94 + sametime)
    objBusy: false, // procObjEvent (127-129)
    cameraBusy: false, // ProcCameraFocus (90/91)
    worldMapBusy: false, worldMapSelection: null, // [P5-G06] op77 form park + pick
    fadeBusy: false, // ProcFadeState (165-169)
    // [p5-CA] the two independent FADE LAYERS (DrawFadeState(0) @0x1498de /
    // (1) @0x149926, GetFadeValueAddress group @0x13fce8): layer0 = ops
    // 165/166/167 (+0xd4 group), layer1 = ops 168/169 (+0xe0 group). Each
    // entry is null | {flag, limit, counter, r, g, b}: the ProcFadeState
    // counter (@0x13ff6c +1/frame to limit @0x13ff7a; level = counter*100/limit
    // for flag 2 else its complement @0x13ff3e-60). The ramp is the script
    // thread's ProcFadeState, so it advances in the poll, and `vmFadeState()`
    // publishes the drawn alpha (the seam scene.js documents).
    fade: [null, null], // [ev+0xd4]/[ev+0xe0] group level words
    flash: null, // op247 flashlight model (field.js createRoP5FlashLight)
    monoBusy: false, // ProcMonoFade (72-74)
    bgBusy: false, // ProcBGEffect (170/174/175/183-185)
    focusBusy: false, // ProcEffect_FocusLine (171)
  };
}

function createEvStateB() {
  return {
    fxBusy: {}, // ProcEffect_Flashback/OldFilm/Frame/Negative (177-181)
    subfieldBusy: false, // ProcShow/HideSubField (250/251)
    voiceBusy: false, // ProcEventVoiceSound (99)
    cutinBusy: false, // ProcCutIn (197-200)
    closeupBusy: false, // ProcCloseup (201)
    // Round N (P5-N) & Round Q (P5-Q): the event singleton park bytes.
    qteBusy: false, // 140-143/145/146
    // [p5-S01] P5-C06: per-minigame busy (op -> true while its form lives;
    // the seven ::Proc polls read the instance word, not one shared byte).
    minigameBusy: {},
    // [p5-AA] Z-H3 runner state (published per frame, `vmRunnerState()`):
    // the fight triple mirrors the engine bytes — u8[ev+0x13d] gate,
    // s32[ev+0x140] fail-script id, u8[ev+0x144] countdown and the damage
    // byte at gs+0x2c1b0 (`StartFight` @0x140a14 / `AddFightValue`
    // @0x1409d8 / `ProcFightDamage` @0x140a90, Z §3).
    fightGate: false, // [ev+0x13d] (StartFight arms 1, ExitFight clears)
    fightFailScript: -1, // [ev+0x140] (-1 sentinel @0x140ac0)
    fight: null, // {damage, countdown} = gs[+0x1b0] + [ev+0x144]
    dead: null, // roP5SetDeadScreen state (op186 @0x142308, [ev+0x215..0x218])
    qte: null, // last QTE install (op140-146; art = host tables, Z §3)
    qteActive: false, // GameQuickTimeEvent+0x10 != -1; ExitQTE @0x11e314 clears it
    qteFired: null, // [p5-FA] terminal RunEventScript id once the verdict lands
    inqDamage: null, // op153 arm state ([ev+0x162] armed iff form 0x1f exists)
    fightBusy: false, // 148 [ev+0x140]
    inquiryOpen: false, // [ev+0x15f] (150)
    inquiryAns: false, // [ev+0x161] (152)
    inqDamageBusy: false, // [ev+0x162] (153)
    // ETimer lane 0 = timed choice countdown (op102 @0x147534 -> ETimerOn(0, c*1000) @0x140184;
    // slot @0x140020 idx 0: dur [ev+0x124], start [0x12c], accum [0x134], paused u8 [0x13c]).
    choiceTimer: createETimerLane(),
    // [p5-S06] P5-C28 cGameInGameEvent ETimer lane 1 = the inquiry countdown.
    // Slot @0x140020 idx 1: dur [ev+0x168], start [0x170], accum [0x178],
    // paused u8 [0x180]. ETimerInit @0x140064.
    inqTimer: createETimerLane(),
    subsOpen: false, // subs form 0x22 exists (158-160 poll precondition)
    subsBusy: false, // subs quiz running ([ev+0x181]/film state)
    insightBusy: false, // [ev+0x184] (163)
    deadBusy: false, // [ev+0x215] (186)
    goalBig: false, // [ev+0xcd] big-goal banner (235/236 arms, 235/236/238 poll)
  };
}

function createEvStateC(vmDefs) {
  return {
    retryMsg: [0, 0], // [ev+0x234]/[ev+0x238] (255 message ids)
    retryAnswer: 0, // [ev+0x23c] (255: case zeroes it, host answers)
    timeUpIds: [0, 0], // [ev+0x240]/[ev+0x244] (256 message ids)
    timeUpAnswer: 0, // [ev+0x248] (256: case zeroes it, host answers)
    timeUpArmed: false, // an op256 executed and its callback has not run yet
    // [p5-BA]/[p5-S04] op155 SetClue + op156 GetClue: the GameEvSpClue bytes
    // (GameEvSpClue @0x17fa6a/0x17fac0/0x17fb38/0x17fb78). op196 StartStaff
    // paints via the roll flag ([ev+0x1f8] @0x149936, no thread poll).
    clueActive: false, // [clue+0x24] @0x17fae8 / EndClue @0x17fb10
    clueState: 0, // [0x2e] SetClueState @0x17fa6a
    clueFade: 0, // [0x2f] alpha ramp (+5/poll clamp 50 @0x17fb8a; state 1 only)
    clueRow: -1, // SET_25 row op155's `a` selects (AddClue @0x17fad2)
    clueSlots: 0, // [0x2a] u8 slot count @0x17fa2a (sxtb SET_25 u16@2)
    clueAcquired: 0, // [0x2b] u8 acquired count (-- differs from slots)
    clueSel: 0, // [0x2c] s8 selected slot @0x17fb58
    clueReveal: 0, // [0x2d] u8 reveal counter, advanced in DrawClue @0x17fd9e
    clueRevealed: [0, 0, 0, 0, 0], // [0x25..0x29] per-slot acquired flags
    clueFireId: 0, // [0x30] s16 = op155 `b` @0x17fadc (re-fire id)
    clueSet: -1, // [clue+0x32] s16 icon sprite set (StartClue @0x17fad6-de; InitClue @0x17fa42 = -1)
    // [p5-S04] P5-C05 subs damage meter: [ev+0x182] (StartSubs arms 10 @0x149b9e)
    // and [ev+0x183] the 8-frame shake countdown (ProcSubsDamage @0x140e5c).
    subsMeter: 0, // [ev+0x182]
    subsShake: 0, // [ev+0x183]
    // [p5-S04] P5-C05 insight candle lane: [ev+0x185] (InitEandDGameData @0x18ab14).
    insightCandles: 0, // [ev+0x185]
    staffBusy: false, // [ev+0x1f8] (196) — the DRAW side consumes it (field/staff)
    goMainMenu: false, // [ev+0xe8] (81/83/248)
    goMainMenuOp: 0, // op that armed [ev+0xe8] (81/83/248)
    goWorldMap: false, // [ev+0xea] (77/80)
    goTitle: false, // [ev+0xeb] (82)
    loadNextMapPending: false, // [ev+0xe9] (SetLoadNextMap @0x13f4c8; S09 uses it for op120/123)
    // ---- published dialogue/choice/char surface (K-scene §8 seam) ----
    print: {
      nameId: -1, // [ev+0x6c] speaker id (op65/66 AddCharName)
      prevNameId: -1, // [ev+0x72] (ShowPrintWindow hide resets to -1)
      text: null, // [ev+0x2c] (op65/66 set, op69 hide clears)
      voice: -1, // op65 arg1 (s16)
      type: 0, // [ev+0x14] print FORM kind (op63 writes: 0/1/4 TalkS, 3 TalkB, 2 TalkNa)
      align: 0, // [ev+0x16] CalcPrintTxtPos mode (op64 writes)
      inputMode: 0, // [ev+0x27] KeyProcPrint mode (op67/68 write)
      autoTimer: 0, // [ev+0x28] (op67 arg b when a==0)
      boxType: 0, // [ev+0x3f] ShowPrintWindow hide type arg (op69)
      popupText: null, // op71 SetPrintTextPopup body
    },
    backlog: [], // addBackLogData @0x13cf50 (op65/66 lines, engine order)
    select: {
      kind: 0, // [ev+0xf6] (op102 a)
      mode: 0, // [ev+0xf4] (op102 b: 0 two options, 1 three)
      timerSec: -1, // [ev+0xf8..] op102 c (raw; >0 -> ETimerOn(0, c*1000))
      defaultBranch: -1, // [ev+0xfc] (op102 d: RunEventScript branch when sel<0)
      a5: -1, // [ev+0x100] UNKNOWN_SELECT_A5 (opaque carrier, K-scene §8)
      question: null, // [ev+0x104] (op103)
      answers: [], // [ev+0x108+i*4] text, [ev+0x114+i*4] branch (op104)
      answer: null, // { index, branch } once answered/timed out
    },
    charSlots: Array.from({ length: 5 }, () => ({
      char: -1, enter: 0, motion: -1, action: -1, afterMot: -1, shake: null,
    })), // [ev+0x74+i*6]: enter 0 enter / 1 settled / 2 leave; [0x92+i] shake
    doneEvents: new Uint8Array(vmDefs.doneEvents >> 3), // @+0x90
  };
}

function createEvState(vmDefs) {
  return { ...createEvStateA(), ...createEvStateB(), ...createEvStateC(vmDefs) };
}


  const RESERVED_DEFAULT = new Set([0, 1, 17, 35, 36, 58, 59]);
  const QTE_ROLES = Object.freeze({
    140: { win: 2, lose: 3 }, // rush   (u16@8,@a,@c,@e): q,arg2,win,lose -> ActivateQTE_Rush @0x11e208/212
    141: { win: 2, lose: 3 }, // release -> ActivateQTE_Release (same +0x20/+0x22 store)
    142: { win: 1, lose: 2 }, // timing (u32@8,u16@c,u16@e): q,win,lose -> ActivateQTE_Timing @0x11e1a4/b2
    143: { win: 2, lose: 3 }, // slide (i16,s8,i16,i16,u32) -> ActivateQTE_Slide @0x11e13c/13e
    144: { win: 1, lose: 2 }, // [p5-S13] mini-rush (bars, win, lose): ActivateQTE_MiniRush @0x11df8a/@0x11df96
    145: {}, // mini-tab EXTEND @0x11dfac: (q, xPct, yPct, delay, se) — no win/lose slots are stored
    146: { win: 3, lose: 4, xPct: 1, yPct: 2 }, // tab (u32@8,u16@c,@e,@10,@12): [+0x20]=@10, [+0x22]=@12 @0x11e0c2/c8
  });

function cameraFocusCtx(st) {
  return {
    ev: st.ev,
    resolveOperand: (...args) => resolveOperand(st, ...args),
    qg16u: (...args) => qg16u(st, ...args),
    emit: (...args) => emit(st, ...args),
    opName: (...args) => opName(st, ...args),
    cmdArgs: (...args) => cmdArgs(st, ...args),
  };
}

function reservedOp2(st, _cmd) {
returnFromBL(st);
return 0;
}

function reservedOp3(st, cmd) {
{ // CallBlock @0x1d8e4c (argc/fwd all 1/4 in corpus)
        if (cmd.args.argc !== 1) fail(`op3-extra-args:argc${cmd.args.argc}:${where(st)}`);
        if (fwdOf(st, cmd) > 4) fail(`op3-extra-fwd:${fwdOf(st, cmd)}:${where(st)}`); // copy @0x1d9204
        return autoBranch(st, resolveOperand(st, cmd, 0, 'u32'));
      }
}

function reservedOp4(st, cmd) {
{ // JumpBlock @0x1d90aa
        const id = resolveOperand(st, cmd, 0, 'u32');
        popLocalFrame(st);
        return autoJump(st, id);
      }
}

function reservedOp6(st, cmd) {
scriptIfElse(st, cmd);
return 0;
}

function reservedOp7(st, cmd) {
scriptIfEnd(st, cmd);
return 0;
}

function reservedOp8(st, cmd) {
if (st.sc.tf) scriptGoto(st, cmd);
return 1;
}

function reservedOp9(st, cmd) {
if (!st.sc.tf) scriptGoto(st, cmd);
return 1;
}

function reservedOp10(st, cmd) {
scriptIfCompare(st, cmd);
return 0;
}

function reservedOp12(st, cmd) {
scriptIfTrue(st, cmd);
return 0;
}

function reservedOp13(st, cmd) {
scriptIf(st, cmd);
return 0;
}

function reservedOp14(st, cmd) {
scriptIfRand(st, cmd, st.rand32());
return 0;
}

function reservedOp15(st, cmd) {
{ // SetRand @0x10c3f4: bank[u16@8] = {RandN(u16@10), sign};
        // n and idx are direct (no @4 gate); dest bank is @5.0 direct
        // (the parser paints this argv always-global).
        const dest = argU16(cmd, 8);
        const n = argU16(cmd, 10);
        const v = n === 0 ? 0 : st.rand32() % n; // RandN @0x1c1ba4
        writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, dest, v);
        return 1;
      }
}

function reservedOp16(st, cmd) {
scriptGoto(st, cmd);
return 1;
}

function reservedOp20(st, cmd) {
scriptNumericOper(st, cmd);
return 1;
}

function reservedOp21(st, cmd) {
scriptCompare(st, cmd, 0, 8);
return 1;
}

function reservedOp22(st, cmd) {
scriptNumericAssign(st, cmd);
return 1;
}

function reservedOp27(st, _cmd) {
popLocalFrame(st);
st.sc.pump &= ~1;
return 0;
}

function reservedOp37(st, cmd) {
emitSound(st, cmd);
return 1;
}

function reservedOp39(st, cmd) {
emit(st, { k: 'text-color', color: resolveOperand(st, cmd, 0, 'u32') });
return 1;
}

function reservedOp42(st, _cmd) {
emit(st, { k: 'gfx-virt60' });
return 1;
}

function reservedOp47(st, cmd) {
scriptCheckEvent(st, cmd);
scriptIf(st, cmd);
return 0;
}

function reservedOp49(st, _cmd) {
pushLocalFrame(st);
return 1;
}

function reservedOp50(st, _cmd) {
popLocalFrame(st);
return 1;
}

const RESERVED_HANDLERS = Object.freeze({
  2: reservedOp2,
  26: reservedOp2,
  3: reservedOp3,
  4: reservedOp4,
  5: reservedOp4,
  6: reservedOp6,
  11: reservedOp6,
  48: reservedOp6,
  7: reservedOp7,
  8: reservedOp8,
  9: reservedOp9,
  10: reservedOp10,
  12: reservedOp12,
  13: reservedOp13,
  14: reservedOp14,
  15: reservedOp15,
  16: reservedOp16,
  20: reservedOp20,
  21: reservedOp21,
  22: reservedOp22,
  27: reservedOp27,
  37: reservedOp37,
  38: reservedOp37,
  39: reservedOp39,
  42: reservedOp42,
  47: reservedOp47,
  49: reservedOp49,
  50: reservedOp50,
});

export function runReserved(st, cmd) {
  const { op } = cmd;
  if (Object.prototype.hasOwnProperty.call(st.vmDefs.unimplemented, op)) refuse(st, op);
  if (RESERVED_DEFAULT.has(op)) return 1;
  const handler = RESERVED_HANDLERS[op];
  if (handler) return handler(st, cmd);
  fail(`unknown-opcode:${op}:${opName(st, op)}:${where(st)}`);
  return 1;
}

function gameCaseOp61(st, cmd) {
{ // InitVars3 @0x110c35 (absent, trivial, fully specified)
        const b61 = (cmdU8(cmd, 5) & 1) ? 1 : 0; // @5.0 per write, no @4 gate
        writeVar(st, b61, resolveOperand(st, cmd, 0, 's8'), 20, 0);
        writeVar(st, b61, resolveOperand(st, cmd, 1, 'u32'), 30000, 0);
        writeVar(st, b61, resolveOperand(st, cmd, 2, 'u32'), 60000, 0);
        return;
      }
}

function gameCaseOp63(st, cmd) {
st.ev.print.type = s8(cmdU8(cmd, 8));
emit(st, { k: 'print-bg', bgType: resolveOperand(st, cmd, 0, 's8') });
return;
}

function gameCaseOp64(st, cmd) {
st.ev.print.align = (cmdU8(cmd, 4) & 1)
          ? i32(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8))) & 0xffff
          : argU16(cmd, 8);
emit(st, { k: 'print-align', align: resolveOperand(st, cmd, 0, 'i16') });
return;
}

function gameCaseOp65(st, cmd) {
{ // dialogue @0x110cd7 (parks on ProcPrint)
        const speaker = resolveOperand(st, cmd, 0, 'i16');
        const voice = resolveOperand(st, cmd, 1, 'i16');
        const text = resolveText(st, cmd, 2);
        // AddCharName @0x142e10: [0x6c]=id, [0x72]=prev (K-scene §4);
        // [0x2c]=text (PrintTextStart @0x1475c8, K-scene §3).
        st.ev.print.prevNameId = st.ev.print.nameId;
        st.ev.print.nameId = speaker;
        st.ev.print.text = text;
        st.ev.print.voice = voice;
        st.ev.backlog.push({ speaker, voice, text }); // addBackLogData @0x13cf50
        emit(st, { k: 'print', speaker, voice, text });
        emitSound(st, cmd);
        st.ev.printTyping = true;
        st.ev.printAck = false;
        return;
      }
}

function gameCaseOp66(st, cmd) {
{ // dialogue, voice -1 fixed @0x110d51 (absent, proven)
        const speaker = resolveOperand(st, cmd, 0, 'i16');
        const text = resolveText(st, cmd, 1);
        st.ev.print.prevNameId = st.ev.print.nameId;
        st.ev.print.nameId = speaker;
        st.ev.print.text = text;
        st.ev.print.voice = -1;
        st.ev.backlog.push({ speaker, voice: -1, text });
        emit(st, { k: 'print', speaker, voice: -1, text });
        st.ev.printTyping = true;
        st.ev.printAck = false;
        return;
      }
}

function gameCaseOp67(st, cmd) {
{ // SetPrintInputType(s8@8, u8@9, both direct) @0x110d90:
        // [0x27]=a, [0x28]= a==0 ? b : 0 (@0x13eb1e).
        const a = s8(cmdU8(cmd, 8));
        st.ev.print.inputMode = a;
        st.ev.print.autoTimer = a === 0 ? cmdU8(cmd, 9) : 0;
        emit(st, { k: 'print-state', a, b: cmdU8(cmd, 9) }); return;
      }
}

function gameCaseOp68(st, _cmd) {
st.ev.print.inputMode = 1;
st.ev.print.autoTimer = 0;
emit(st, { k: 'print-type', a: 1, b: 0 });
return;
}

function gameCaseOp69(st, cmd) {
{ // ShowPrintWindow(0, s8@8 direct) @0x110db2 -> @0x1472cc: the SHOW arg
        // is constant 0 (C++ alone opens, via op65) and s8@8 is the close
        // type from the start: [0x3f]=closeType, [0x3e]=0, [0x2c]=NULL,
        // [0x72]=-1 (@0x147320-@0x14736c). op69(1) must therefore HIDE.
        const closeType = s8(cmdU8(cmd, 8));
        st.ev.printBox.show = 0;
        st.ev.print.boxType = closeType;
        st.ev.print.text = null;
        st.ev.print.prevNameId = -1;
        st.ev.printBox.done = 0;
        emit(st, { k: 'print-window', show: 0, closeType });
        return;
      }
}

function gameCaseOp70(st, cmd) {
  const v = cmdU8(cmd, 8);
  st.ev.field26 = v;
  emit(st, { k: 'field26', v });
  return;
}

function gameCaseOp71(st, cmd) {
{ // SetPrintTextPopup(text) @0x13f0cc
        const text = resolveText(st, cmd, 0);
        st.ev.printPopup = true;
        st.ev.print.popupText = text;
        emit(st, { k: 'print-popup', text });
        return;
      }
}

function rop5ResolveMonoSecondText(st, cmd) {
  const a = cmd.args.argv[4];
  if (!a) fail(`missing-arg:op${cmd.op}[4]:${where(st)}`);
  if (a.text != null) return a.text;
  if (a.textError) fail(`bad-text:op${cmd.op}[4]:${a.textError.kind}:${where(st)}`);
  if (a.indirect) fail(`var-text-unproven:op${cmd.op}[4]:${where(st)}`);
  // op74's second argv lacks the parser text flag; decode it from the active
  // chunk stream (bank + raw pointer) with the same strict UTF-8 resolver.
  const chunk = activeChunk(st);
  const r = resolveStrictUtf8Text(chunk.bytes, chunk.bank + a.raw, a.raw, { roundtrip: true });
  if (r.text !== undefined) return r.text;
  fail(`bad-text:op${cmd.op}[4]:${r.error?.kind ?? 'unknown'}:${where(st)}`);
  return '';
}

function gameCaseOp72(st, cmd) {
  const { op } = cmd;
  const mode = op - 72;
  const text0 = resolveText(st, cmd, 0);
  st.ev.backlog.push({ speaker: -1, voice: -1, text: text0 });
  if (op === 74) {
    const text1 = rop5ResolveMonoSecondText(st, cmd);
    st.ev.backlog.push({ speaker: -1, voice: -1, text: text1 });
  }
  st.ev.monoBusy = true;
  emit(st, { k: 'mono', mode, args: cmdArgs(st, cmd) });
  return;
}

function gameCaseOp75(st, cmd) {
{ // SetLoadNextMap(u16@8) @0x110f35
        const v = resolveOperand(st, cmd, 0, 'i16');
        st.gstate.loadNextMap = -1; // @0x110f66-70
        if (v !== -1) st.gstate.curMap = v; // SetLoadNextMap @0x13f4d6 (S12: [ev+0xe9] armed below)
        st.ev.loadNextMapPending = true; // SetLoadNextMap @0x13f4c4: strb #1,[ev+0xe9] @0x13f4c8 (op75 tail b.w @0x110f78 / op76 bl @0x110fc2)
        st.ev.skip = false; // StopSkip @0x10ffb2
        emit(st, { k: 'load-next-map', map: v });
        return;
      }
}

function gameCaseOp76(st, cmd) {
{ // SetLoadNextMap + SetDefScriptOffset(arg1, lock) @0x110f7d
        const map = s16(resolveOperand(st, cmd, 0, 'u32'));
        const off = resolveOperand(st, cmd, 1, 'i32');
        st.gstate.loadNextMap = -1; // @0x110fb6-c0
        if (map !== -1) st.gstate.curMap = map; // SetLoadNextMap @0x13f4d6
        st.ev.loadNextMapPending = true; // SetLoadNextMap @0x13f4c4: strb #1,[ev+0xe9] @0x13f4c8 (op75 tail b.w @0x110f78 / op76 bl @0x110fc2)
        st.ev.skip = false;
        setDefScriptOffset(st, off, true);
        emit(st, { k: 'load-next-map', map });
        emit(st, { k: 'def-offset', offset: st.gstate.defOffset, locked: st.gstate.defLocked });
        return;
      }
}

function gameCaseOp77(st, cmd) {
rop5RunWorldMap77(st.ev, cmd, (...args) => resolveOperand(st, ...args), (...args) => emit(st, ...args));
return;
}

function gameCaseOp78(st, cmd) {
{ // SetDefScriptOffset(arg, no-lock) @0x11100b
        const off = resolveOperand(st, cmd, 0, 'i32');
        setDefScriptOffset(st, off, false);
        emit(st, { k: 'def-offset', offset: st.gstate.defOffset, locked: st.gstate.defLocked });
        return;
      }
}

function gameCaseOp79(st, _cmd) { // SetShowMapName @0x11103a: StopSkip + SetShowMapName(ev, 1)
st.ev.skip = false; // StopSkip @0x11103c
st.ev.mapName = true;
emit(st, { k: 'map-name' });
return;
}

function gameCaseOp80(st, cmd) {
  const { op } = cmd;
  if (op === 80) { // SetGoMainMenu @0x11104e, gated on [state+0x2f] != 0 (@0x11105a-60)
    if (!st.gstate.endingReplay) return;
    st.ev.goMainMenu = true;
    st.ev.goMainMenuOp = op;
    st.ev.skip = false; // StopSkip @0x111066
  } else if (op === 81) { // SetGoMainMenu: StopSkip + [ev+0xe8]
    st.ev.goMainMenu = true;
    st.ev.goMainMenuOp = op;
    st.ev.skip = false;
  } else { // op82 SetGoTitle: StopSkip + [ev+0xeb]
    st.ev.goTitle = true;
    st.ev.skip = false;
  }
  emit(st, { k: 'map', name: opName(st, op), args: cmdArgs(st, cmd) });
  return;
}

function gameCaseOp83(st, cmd) {
rop5RunChapterClear83(getGameCase2Ctx(st), cmd);
return;
}

function gameCaseOp84(st, cmd) {
  const { op } = cmd;
  // 84-87 SetMoveFieldEvent cases open with StopSkip (@0x111198/@0x1111fa)
  // and park on procEvent; 88 SetJumpFieldEvent / 92 AlignToCameraCenter are
  // sync tails with no field park (tbh default @0x110522).
  if (op >= 84 && op <= 87) st.ev.skip = false;
  if (op !== 88 && op !== 92) st.ev.fieldBusy = true;
  emit(st, { k: 'field', name: opName(st, op), args: cmdArgs(st, cmd) });
  return;
}

function gameCaseOp90(st, cmd) {
  const { op } = cmd;
rop5RunCameraFocus(cameraFocusCtx(st), op, cmd);
return;
}

function gameCaseOp93(st, cmd) {
{ // SetShake+PlayVib @0x11137c (op93): u16@8/u16@10 under the
        // shared @4.0 gate, @5.0 bank, halfword reads (@0x111382-ec: ldrh
        // direct / ldrh [bank, idx<<3]). With the SLM camera live
        // (@0x1113a2: sl != 0 && [sl+0x3c] != 0 — host-gated) it calls
        // SetShake @0x10cf10: [cam+0x18] = (u16@8 == 1) (rsbs/adc with PLAIN
        // adc — no shift operand @0x1113b4-b8: a 1/0 test, not a magnitude),
        // [cam+0x19] = 0, [cam+0x1a] = s16(u16@10), +0x1c..0x23 cleared
        // (@0x10cf10-1c tail memset 8). Only when s16(u16@8) == 1
        // (@0x1113c0-c4) does it tail-call PlayVib(1, 0x1f4, 0) @0x10e79c —
        // a 500 ms vibrate, gated on the vib option byte [GS+0x2c1c0]
        // (@0x10e7aa, the reducer's 'vib' lane). Corpus: 1,452 instances,
        // all direct, u16@8 in {0,1,4,6} -> 695 vibrate. The audio leg goes
        // out via emitSound (audio.js case 93); the shake is not audio, so
        // the VM publishes `field-shake` for the host camera lane.
        const a0 = qg16u(st, cmd, 8);
        emit(st, { k: 'field-shake', on: a0 === 1, amp: qg16(st, cmd, 10) });
        emitSound(st, cmd);
        return;
      }
}

function gameCaseOp95(st, cmd) {
emitSound(st, cmd);
return;
}

function gameCaseOp99(st, cmd) {
emitSound(st, cmd);
st.ev.voiceBusy = true;
return;
}

function gameCaseOp102(st, cmd) {
rop5RunSelectStart102(st.ev, cmd, (...args) => resolveOperand(st, ...args), (...args) => emit(st, ...args), sessionNowMs(st));
return;
}

function gameCaseOp103(st, cmd) {
st.ev.select.question = resolveText(st, cmd, 0);
st.ev.print.text = st.ev.select.question;
emit(st, { k: 'select-q', text: st.ev.select.question });
return;
}

function gameCaseOp104(st, cmd) {
{ // SetSelectA(text, value) @0x140478 (max 2/3 options by
        // mode 0/1; the slot write is capped, the emit stays (K-scene §5)).
        const text = resolveText(st, cmd, 0);
        // Value: @4.0 indirect with bank @5.0 DIRECT (@0x1117b4 — the
        // parser paints this argv always-global), else u32@12.
        const va = cmd.args.argv[1];
        const value = va.indirect
          ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, va.index) : i32(va.raw);
        const s = st.ev.select;
        const overCap = (s.mode === 0 && s.answers.length >= 2)
          || (s.mode === 1 && s.answers.length >= 3);
        if (!overCap) s.answers.push({ text, branch: value });
        if (!overCap) st.ev.selectOptions.push({ text, value });
        emit(st, { k: 'select-a', text, value });
        return;
      }
}

function gameCaseOp105(st, _cmd) {
st.ev.skip = false;
st.ev.selectOpen = true;
st.ev.select.answer = null;
emit(st, { k: 'select-show', options: st.ev.selectOptions.map((o) => o.text) });
return;
}

function gameCaseOp106(_st, _cmd) {
return;
}

function gameCaseOp108(st, cmd) {
{ // SetSwitchCollLock(sxtb(arg), 1) @0x111640 (tail-calls the
        // engine; the return convention is assumed advance — J-vm §6).
        const w = (cmdU8(cmd, 4) & 1)
          ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) : cmdU32(cmd, 8);
        st.gs.setSwitchCollLock(s8(w), 1); // tail SetSwitchCollLock(sxtb, 1) @0x111662-70
        emit(st, { k: 'switch-coll-lock', v: s8(w) });
        return;
      }
}

const RUN_GAME_CASE_HANDLERS = Object.freeze({
  61: gameCaseOp61,
  63: gameCaseOp63,
  64: gameCaseOp64,
  65: gameCaseOp65,
  66: gameCaseOp66,
  67: gameCaseOp67,
  68: gameCaseOp68,
  69: gameCaseOp69,
  70: gameCaseOp70,
  71: gameCaseOp71,
  72: gameCaseOp72,
  73: gameCaseOp72,
  74: gameCaseOp72,
  75: gameCaseOp75,
  76: gameCaseOp76,
  77: gameCaseOp77,
  78: gameCaseOp78,
  79: gameCaseOp79,
  80: gameCaseOp80,
  81: gameCaseOp80,
  82: gameCaseOp80,
  83: gameCaseOp83,
  84: gameCaseOp84,
  85: gameCaseOp84,
  86: gameCaseOp84,
  87: gameCaseOp84,
  88: gameCaseOp84,
  89: gameCaseOp84,
  92: gameCaseOp84,
  94: gameCaseOp84,
  90: gameCaseOp90,
  91: gameCaseOp90,
  93: gameCaseOp93,
  95: gameCaseOp95,
  96: gameCaseOp95,
  97: gameCaseOp95,
  98: gameCaseOp95,
  100: gameCaseOp95,
  101: gameCaseOp95,
  99: gameCaseOp99,
  102: gameCaseOp102,
  103: gameCaseOp103,
  104: gameCaseOp104,
  105: gameCaseOp105,
  106: gameCaseOp106,
  107: gameCaseOp106,
  108: gameCaseOp108,
});

export function runGameCase(st, cmd) {
  const handler = RUN_GAME_CASE_HANDLERS[cmd.op];
  if (handler) {
    handler(st, cmd);
    return;
  }
  runGameCase2(st, cmd);
}

export function where(st) { return `block:${st.sc.block ?? '-'}:at:${st.currentCmd ? st.currentCmd.at : '-'}`; }
export function opName(st, op) { return ROP5_OPCODES[op]?.n ?? `op${op}`; }
export function refuse(st, op) {
    const h = st.vmDefs.unimplemented[op];
    fail(`unknown-opcode:${op}:${h ?? opName(st, op)}:${where(st)}`);
  }
// ---- variables (J-vm §3) ----
export function checkIdx(st, bank, idx, op) {
    const lim = bank === 1 ? st.vmDefs.localSlots : st.vmDefs.globalSlots;
    if (!Number.isInteger(idx) || idx < 0 || idx >= lim) {
      fail(`var-index-oob:op${op}:${bank === 1 ? 'local' : 'global'}[${idx}]:${where(st)}`);
    }
  }
export function readVar(st, bank, idx) {
    checkIdx(st, bank, idx, st.currentCmd ? st.currentCmd.op : -1);
    if (bank === 1) {
      const top = st.sc.locals[st.sc.locals.length - 1];
      if (!top) fail(`local-bank-empty:${where(st)}`);
      return top[idx].v;
    }
    return st.sc.global[idx].v;
  }
export function writeVar(st, bank, idx, v, s) {
    checkIdx(st, bank, idx, st.currentCmd ? st.currentCmd.op : -1);
    const slot = bank === 1
      ? (st.sc.locals[st.sc.locals.length - 1] ?? fail(`local-bank-empty:${where(st)}`))[idx]
      : st.sc.global[idx];
    slot.v = i32(v);
    slot.s = s === undefined ? signWord(v) : i32(s);
  }
export function pushLocalFrame(st) {
    // PushLocalVar @0x1d7d55: 8 zero slots, inherit parent's by copy.
    const parent = st.sc.locals[st.sc.locals.length - 1];
    const frame = Array.from({ length: st.vmDefs.localSlots }, (_, i) => (
      parent ? newSlot(parent[i].v, parent[i].s) : newSlot()
    ));
    st.sc.locals.push(frame);
  }
export function popLocalFrame(st) {
    // PopLocalVar @0x1d7ce5: null-safe pop.
    st.sc.locals.pop();
  }
// ---- block/chunk/cursor access ----
export function activeChunk(st) {
    const p = st.store.ensure(st.sc.chunk);
    if (!p) fail(`chunk-missing:${st.sc.chunk}:${where(st)}`);
    return p;
  }
export function activeBlock(st) {
    const blk = activeChunk(st).byId.get(st.sc.block);
    if (!blk) fail(`unknown-block:${st.sc.block}:chunk${st.sc.chunk}:${where(st)}`);
    return blk;
  }
// [p5-S01] P5-C19: the cursor is a RAW chunk-stream offset
// (NextCommand @0x1d8024 / ForwardCommand @0x1d7438 walk base+12+cursor with
// NO block-bound check), so the lookup is chunk-wide by `at`: falling off a
// no-End block lands on the next block's op1 marker and EXECUTES it. sc.block
// intentionally stays at the ENTRY block (native [0x18] is not updated by
// NextCommand either); only a call/return snapshot touches it.
export function cmdAtCursor(st) { // NextCommand's base+12+cursor (J-vm §2)
    activeBlock(st); // still fail unknown-block when the entry block is gone
    const cmd = activeChunk(st).byAt.get(st.sc.cursor);
    if (!cmd) fail(`cursor-oob:${st.sc.cursor}:${where(st)}`);
    return cmd;
  }
export function fwdOf(st, cmd) { return cmd.bytes[cmd.at + 2]; }
export function forwardCmd(st, cmd) { // ForwardCommand @0x1d7438 (syncs cursor)
    st.sc.cursor += 8 + fwdOf(st, cmd);
    return cmdAtCursor(st);
  }
export function backwardCmd(st, cmd) { // BackwardCommand @0x1d744c
    st.sc.cursor -= 8 + cmd.bytes[cmd.at + 3];
    if (st.sc.cursor < 0) fail(`cursor-oob:${st.sc.cursor}:${where(st)}`);
    return cmdAtCursor(st);
  }
// ---- call stack (Push @0x1d7e39 / Pop @0x1d7485 / ReturnFromBL @0x1d7f6d)
// Push mallocs a 0x20 node: the copy @0x1d7b58 snapshots [script+8..
// +0x20] (cursor, state, pump, flag, TF word, file/block/sign words),
// then node[0]=cursor arg, node[7]=flag, node[0x1c]=old top. Push
// also sets [script+0xd] bit0 (sticky, never read by the pump: the
// port models it away). ReturnFromBL restores the whole snapshot,
// so a callee's TF never leaks into its caller (compare-table test).
export function stackPush(st, cursor, flag) {
    st.sc.stack.push({
      cursor, flag,
      state: st.sc.state, pump: st.sc.pump, tf: st.sc.tf,
      file: st.sc.file, block: st.sc.block, chunk: st.sc.chunk, control: st.sc.control,
    });
  }
export function stackPop(st) {
    const node = st.sc.stack.pop() ?? null;
    if (node) st.sc.counter74 += 1; // Pop @0x1d7485
    return node;
  }
export function returnFromBL(st) {
    popLocalFrame(st); // @0x1d7f74
    const doneBlock = st.sc.block;
    const node = stackPop(st);
    if (!node) {
      st.sc.pump &= ~1; // @0x1d8018: bit0 clear = finished
      return 0;
    }
    if (node.file !== st.sc.file || node.chunk !== st.sc.chunk) {
      // Cross-file return: reload the caller's chunk (@0x1d7fd0), then
      // restore. Observably: control/chunk/cursor of the caller.
      st.sc.control = node.control;
      st.sc.chunk = node.chunk;
      st.sc.file = node.file;
      activeChunk(st);
    }
    st.sc.cursor = node.cursor;
    st.sc.state = node.state;
    st.sc.pump = node.pump;
    st.sc.tf = node.tf;
    st.sc.file = node.file;
    st.sc.block = node.block;
    if (node.flag !== 0) {
      st.sc.pump &= ~4; // ScriptCall return: yield @0x1d7fe6
      // Outermost return (stack drained): the fired block ran to End.
      if (st.sc.stack.length === 0) st.finishedBlock = doneBlock;
    }
    return 1;
  }
// ---- Load / ScriptCall / AutoBranch / AutoJump (J-vm §2) ----
// Returns 0 on success, 0x100 when the stream is missing or the id
// lookup misses (Load @0x1d7d95). Callers decide (branch hangs in the
// engine on miss; jump terminates; the port throws unknown-block).
export function loadBlock(st, id, sign) {
    const splitId = st.vmDefs.controlSplitId;
    // Native callers run SelectControlEx before Load (@0x1d7498 publishes the
    // control lanes), so the control selection stands even when the file
    // lookup below misses.
    const control = selectControl(id, sign, splitId);
    st.sc.control = control;
    const file = mapScriptToFile(st.store.rangeTable, id, sign, splitId);
    if (file < 0) return 0x100;
    const chunk = file + 1; // LoadScriptSub loads chunk fileNo+1 @0x18fd86
    const p = st.store.ensure(chunk);
    if (!p || !p.byId.has(id)) return 0x100;
    pushLocalFrame(st); // Load pushes before publishing state @0x1d7db4
    st.sc.chunk = chunk;
    st.sc.file = file;
    st.eng.fileNo[control] = file;
    st.sc.tf = false; // Load stores 0x10 to [+0x10] @0x1d7dce: TF bit clear
    st.sc.block = id;
    st.sc.cursor = p.byId.get(id).commands[0].at; // entry offset (op1)
    st.sc.state = 2;
    st.finishedBlock = null;
    return 0;
  }
export function missBlock(st, id) { return fail(`unknown-block:${id}:${where(st)}`); }
export function scriptCall(st, id) { // ScriptCall @0x1d7e6c (flag 1)
    stackPush(st, st.sc.cursor, 1);
    // Engine ignores Load's 0x100 (silent no-op); the port refuses loudly.
    if (loadBlock(st, id, id < 0 ? -1 : 0) !== 0) { st.sc.stack.pop(); missBlock(st, id); }
    return 0;
  }
export function autoBranch(st, id) { // ScriptAutoBranch @0x1d7ee0 (flag 0)
    const next = st.sc.cursor + 8 + fwdOf(st, cmdAtCursor(st));
    stackPush(st, next, 0);
    if (loadBlock(st, id, id < 0 ? -1 : 0) !== 0) {
      if (applyRoP5Patch(st.sessionPatchPolicy, 'ROP5-B07', 'vm.autoBranchMissPop', { id })) {
        st.sc.stack.pop();
      }
      return 1;
    }
    return 1;
  }
export function autoJump(st, id) { // ScriptAutoJump @0x1d7ddc (no push)
    // Miss terminates the script ([0xe]&=~1 @0x1d7e08); out=1 either way
    // (hit: advance past the target entry).
    if (loadBlock(st, id, id < 0 ? -1 : 0) !== 0) st.sc.pump &= ~1;
    return 1;
  }
// ---- engine queue/stack/flag machine (J-vm §1) ----
export function engineFireScript(st, id) { // @0x10c775 (BackLog.reset omitted)
    if (st.eng.flags & EF_QUEUE) {
      st.eng.queue.push(i32(id)); // EnQueue @0x10c6ef
      return 0;
    }
    if (!(st.eng.flags & EF_BUSY)) {
      scriptCall(st, i32(id));
      st.eng.flags |= 2;
      return 0;
    }
    if (st.eng.pending !== i32(id)) {
      st.eng.stacked.push(i32(id)); // AddTailScpCall @0x10c57d
      return 0;
    }
    scriptCall(st, i32(id));
    st.eng.flags |= 2;
    return 0;
  }
export function enginePendingScript(st, id) { // @0x10c8ad
    if (st.eng.flags & EF_QUEUE) {
      st.eng.queue.push(i32(id));
      return 0;
    }
    if (!(st.eng.flags & EF_BUSY) || !st.gmFired) {
      st.gmFired = true;
      st.eng.pending = i32(id);
      st.eng.flags |= 2;
      return 0;
    }
    st.eng.stacked.push(i32(id));
    return 0;
  }
export function engineDequeue(st) { // DeQueue @0x10c6b1
    if (st.eng.queue.length === 0) return 0;
    const id = st.eng.queue.shift();
    st.eng.flags &= ~EF_QUEUE; // queue mode clears after one pop
    engineFireScript(st, id);
    return 1;
  }
export function engineFireStacked(st) { // FireStackedScp @0x10c611
    if (st.eng.stacked.length === 0) return 0;
    const id = st.eng.stacked.shift();
    const busy = st.eng.flags & EF_BUSY;
    st.eng.flags &= ~EF_BUSY;
    engineFireScript(st, id);
    st.eng.flags |= busy;
    return 1;
  }
// ---- waiter install / poll (SetMultiTickCommand + RunOneTickImpl) ----
// The port installs one waiter object per park (the engine attaches a
// cScriptPlay per thread op to a group; observably: the AND of the
// recorded thread ops' Proc*s, polled once per Run). installWaiter
// replicates the cursor bump + park bits; pollWaiter replicates the
// tbh poll (J-vm §4) over the recorded thread ops.
export function installWaiter(st) {
    if (st.sc.execMode) return 1; // waiters install-then-delete @0x1d88c2
    const oldDelay = st.sc.multiDelay;
    st.sc.multiDelay = 0;
    st.sc.waiter = { delay: oldDelay, inited: false };
    st.sc.cursor += 8 + fwdOf(st, cmdAtCursor(st)); // past the installer @0x1d88fa
    st.sc.pump &= ~2; // 7 -> 5 @0x1d8902
    return oldDelay;
  }
export function clearDoneThreadOp(st, idx) { st.eng.threadOps[idx] = -1; }
export function resetThreadOps(st) { st.eng.threadOps = []; }
export function resetSametimeOps(st) { // InitSameTimeFunc @0x11004f
    st.eng.sametimeOps = [];
    st.eng.sametimeFlag = false;
  }
export function pollWaiter(st, nowMs) {
    const w = st.sc.waiter;
    if (!w) return 1;
    if (w.delay > 0) { // countdown ticks first @0x1d72bd
      w.delay -= 1;
      return 0;
    }
    w.inited = true; // InitImpl is a no-op for cScriptPlay @0x10fc33
    // AND over recorded thread ops (RunOneTickImpl @0x1100f9 loop).
    // Op250 (show-subfield barrier) returns from the poll immediately on
    // done (shared return-1 epilogue @0x1104aa) after wiping both lists
    // (+ engine-UI bl 0x151720, no script-visible effect).
    let acc = 1;
    for (let i = 0; i < st.eng.threadOps.length; i++) {
      const op = st.eng.threadOps[i];
      if (op < 0) continue;
      const done = pollThreadOp(st, op, nowMs) ? 1 : 0;
      if (done) {
        clearDoneThreadOp(st, i);
        if (op === 250) { resetThreadOps(st); resetSametimeOps(st); return 1; }
      }
      acc &= done;
    }
    if (acc) resetThreadOps(st);
    return acc;
  }
// Sametime background poll (RunSameTimeFunc @0x11006c): procEvent until
// nonzero, then clear. Folded into tick() (engine: cGameInGameEvent::Proc).
export function pollSametime(st) {
    if (!st.eng.sametimeFlag) return;
    if (procEventDone(st)) {
      st.eng.sametimeOps = [];
      resetSametimeOps(st);
    }
  }
// ---- NextCommand (cursor advance + End lookahead @0x1d8025) ----
// [p5-S01] P5-C19: the successor is chunk-wide in `at` order (the engine
// walks the raw stream): past a no-End block's tail comes the next block's
// op1 marker, executed like any command — never an invented End throw.
export function nextCommand(st) {
    if (st.sc.counter74 > 0) st.sc.counter74 -= 1; // no behavioural effect (J-vm)
    activeBlock(st); // still fail unknown-block when the entry block is gone
    const chunk = activeChunk(st);
    const idx = chunk.byAtIdx.get(st.sc.cursor);
    if (idx === undefined) fail(`cursor-oob:${st.sc.cursor}:${where(st)}`);
    const nxt = chunk.ordered[idx + 1];
    if (!nxt) fail(`cursor-eof:${st.sc.cursor}:${where(st)}`);
    if (nxt.op === 26 || nxt.op === 2) {
      // End lookahead: ReturnFromBL repositions (cursor+block), or parks
      // finished when the stack is empty (@0x1d8068). Popping the boot node
      // restores block=null; the engine computes a (discarded) pointer and
      // parks on pump!=7, so the port returns a sentinel (never executed:
      // every caller checks pump or discards the value).
      returnFromBL(st);
      if (st.sc.block === null) return { op: -1, at: st.sc.cursor, args: { argc: 0, argv: [] } };
      return cmdAtCursor(st);
    }
    st.sc.cursor = nxt.at;
    return nxt;
  }
// ---- RunRunning pump (RunRunning @0x1d8325) ----
// Returns 0 when the pump parks (caller checks sc.pump for the reason).
export function runRunning(st) {
    for (;;) {
      let out = 1;
      const cmd = cmdAtCursor(st);
      st.currentCmd = cmd;
      const { op } = cmd;
      if (op <= 59) {
        out = runReserved(st, cmd);
        if (out === 0 && st.sc.pump !== 7) return 0;
        if (out !== 0) { nextCommand(st); if (st.sc.pump !== 7) return 0; }
      } else {
        runGame(st, cmd);
        if (st.sc.pump !== 7) return 0;
        if (out !== 0) { nextCommand(st); if (st.sc.pump !== 7) return 0; }
      }
      if (st.sc.state !== 2) return 0;
    }
  }
// ---- operand resolution (paint work already done by the parser) ----
export function resolveOperand(st, cmd, p, width) {
    const a = cmd.args.argv[p];
    if (!a) fail(`missing-arg:op${cmd.op}[${p}]:${where(st)}`);
    const raw = a.indirect ? readVar(st, a.bank === 'local' ? 1 : 0, a.index) : a.raw;
    // Indirect reads are ldr.w (numerics) or ldrh (queries/events); both
    // agree after sxth/sxtb masking, so mask uniformly here.
    if (width === 'i16') return s16(raw);
    if (width === 's8') return s8(raw);
    if (width === 'i32') return i32(raw);
    return u32(raw);
  }
export function resolveText(st, cmd, p) {
    const a = cmd.args.argv[p];
    if (!a) fail(`missing-arg:op${cmd.op}[${p}]:${where(st)}`);
    if (a.text != null) return a.text;
    if (a.textError) fail(`bad-text:op${cmd.op}[${p}]:${a.textError.kind}:${where(st)}`);
    // Var-dependent text (tm bits set): zero corpus occurrences; the bank
    // selection for the dynamic deref is unproven. Refuse, don't guess.
    fail(`var-text-unproven:op${cmd.op}[${p}]:${where(st)}`);
    return '';
  }
// ---- events (host feed; one event per engine effect — most ops publish
// exactly one (65 adds its sound; 76 adds the offset; 119 adds save/view).
// Structural no-ops 0/1/17/35/36/58/59/60/62/106/107 publish nothing.) ----
export function emit(st, e) {
    st.events.push({ op: st.currentCmd.op, block: st.sc.block, at: st.currentCmd.at, ...e });
  }
export function emitSound(st, cmd) {
    // The 11 sound opcodes resolve argv first (indirect @4.0), then take
    // the round-2 audio shapes (op93's leg is the PlayVib(1,500,0) tail
    // @0x1113c8-dc, null when s16(u16@8) != 1 — audio.js case 93).
    const argv = cmd.args.argv.map((a, i) => {
      if (a.text != null || a.textError) return a.raw;
      return resolveOperand(st, cmd, i, 'i32');
    });
    const audio = rop5SoundEventFromOpcode(cmd.op, argv, { voiceSuppressed: st.ev.skip });
    emit(st, { k: 'sound', name: opName(st, cmd.op), audio });
  }
// ---- ScriptCompare (paintype-relativegate; sets TF @0x1d7801) ----
// A = arg at ptr+0 gated by @4 bit paintype, op = u16@[ptr+2] always
// direct, B = arg at ptr+4 gated by @4 bit paintype+2; banks from @5.
// Values are full u32 slots (ldr.w), compared signed.
export function scriptCompare(st, cmd, paintype, ptr) {
    const gate = (bit, off, wide) => {
      if ((cmdU8(cmd, 4) >> bit) & 1) {
        const idx = wide === 32 ? cmdU32(cmd, off) : argU16(cmd, off);
        const bank = ((cmdU8(cmd, 5) >> bit) & 1) ? 1 : 0;
        return readVar(st, bank, idx);
      }
      return wide === 32 ? cmdU32(cmd, off) : argU16(cmd, off);
    };
    const a = gate(paintype, ptr, 16);
    const op = argU16(cmd, ptr + 2);
    const b = gate(paintype + 2, ptr + 4, 16);
    st.sc.tf = st.vmDefs.compareOp(op, a, b);
  }
export function scriptIfCompare(st, cmd) { // @0x1d8241: compare + ScriptIf
    scriptCompare(st, cmd, 1, 10);
    scriptIf(st, cmd);
  }
export function scriptIfTrue(st, cmd) { // @0x1d817d (absent, proven)
    const v = (cmdU8(cmd, 4) & 2)
      ? readVar(st, (cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    st.sc.tf = v !== 0;
    scriptIf(st, cmd);
  }
export function scriptIfRand(st, cmd, r) { // @0x1d8111 (absent, proven)
    let a = (cmdU8(cmd, 4) & 2)
      ? readVar(st, (cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    const b = (cmdU8(cmd, 4) & 4)
      ? readVar(st, (cmdU8(cmd, 5) & 4) ? 1 : 0, argU16(cmd, 12))
      : argU16(cmd, 12);
    if (i32(a) === 0) a = 1;
    st.sc.tf = i32(b) <= u32(r) % u32(a); // TF = (B <= r%A) @0x1d8164
    scriptIf(st, cmd);
  }
export function scriptCheckEvent(st, cmd) { // @0x10c295: TF = IsDoneEvent(ev)
    const v = (cmdU8(cmd, 4) & 2)
      ? readVar(st, (cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    st.sc.tf = isDoneEvent(st, i32(v));
  }
export function isDoneEvent(st, evId) {
    if (evId < 0 || evId >= st.vmDefs.doneEvents) return false;
    return ((st.ev.doneEvents[evId >> 3] >> (evId & 7)) & 1) === 1;
  }
// ---- ScriptIf scan (takes by id; ForwardCommand syncs cursor @0x1d807d)
// The engine walks raw pointers with no bound; the port walks the parsed
// CHUNK ([p5-S01] P5-C19: block-scoped scans would strand execution that
// fell through a no-End block edge, and native scans cross op1 markers
// freely) and throws `if-scan-oob` instead of reading past the end.
export function scriptIf(st, cmd) {
    if (st.sc.tf) { // TRUE: step past the if @0x1d80ea
      nextCommand(st);
      return 1;
    }
    const id = argU16(cmd, 8);
    let cur = forwardCmd(st, cmdAtCursor(st)); // scan starts at if+1, syncs cursor
    for (;;) {
      const chunk = activeChunk(st);
      const idx = chunk.byAtIdx.get(cur.at);
      if (idx === undefined || chunk.ordered[idx] !== cur) fail(`if-scan-oob:${where(st)}`);
      if (cur.op === 11 && argU16(cur, 8) === id) {
        scriptCompare(st, cur, 1, 10); // elif re-compares @0x1d80c0
        if (st.sc.tf) { nextCommand(st); return 1; }
      } else if (cur.op === 48 && argU16(cur, 8) === id) {
        scriptCheckEvent(st, cur); // long-else evaluates the event @0x1d80fa
        if (st.sc.tf) { nextCommand(st); return 1; }
      } else if ((cur.op === 6 || cur.op === 7) && argU16(cur, 8) === id) {
        nextCommand(st); // else/endif with matching id @0x1d80e4
        return 1;
      }
      if (idx + 1 >= chunk.ordered.length) fail(`if-scan-oob:${where(st)}`);
      cur = forwardCmd(st, cur);
    }
  }
export function scriptIfElse(st, cmd) { // @0x1d82f5: skip to endif with same id
    const id = argU16(cmd, 8);
    let cur = cmdAtCursor(st);
    for (;;) {
      const chunk = activeChunk(st);
      const idx = chunk.byAtIdx.get(cur.at);
      if (idx === undefined || chunk.ordered[idx] !== cur || idx + 1 >= chunk.ordered.length) fail(`if-scan-oob:${where(st)}`);
      cur = forwardCmd(st, cur);
      if (cur.op === 7 && argU16(cur, 8) === id) { nextCommand(st); return 1; }
    }
  }
export function scriptIfEnd(st) { nextCommand(st); return 1; }
// ---- ScriptGoto (label scan, bounded by the bank @0x1d825d) ----
export function scriptGoto(st, cmd) {
    const dir = cmdU8(cmd, 8);
    const label = cmdU8(cmd, 9);
    const chunk = activeChunk(st);
    const blk = chunk.ordered;
    const byAtIdx = chunk.byAtIdx;
    if (dir === 0) { // forward: bounded by bank end (hdrA check @0x1d8290)
      let cur = cmdAtCursor(st);
      for (;;) {
        const idx = byAtIdx.get(cur.at);
        if (idx === undefined || blk[idx] !== cur || idx + 1 >= blk.length) fail(`goto-label-missing:${label}:${where(st)}`);
        cur = forwardCmd(st, cur);
        if (cur.op === 17 && cmdU8(cur, 8) === label) return 1;
      }
    }
    if (dir === 1) { // backward: engine has NO lower bound; port throws
      let cur = cmdAtCursor(st);
      for (;;) {
        const idx = byAtIdx.get(cur.at);
        if (idx === undefined || blk[idx] !== cur || idx <= 0) fail(`goto-backward-oob:${label}:${where(st)}`);
        cur = backwardCmd(st, cur);
        if (cur.op === 17 && cmdU8(cur, 8) === label) return 1;
      }
    }
    // dir >= 2: NextCommand then restore cursor (returns 1) @0x1d8270.
    const save = st.sc.cursor;
    nextCommand(st);
    st.sc.cursor = save;
    return 1;
  }
// ---- numerics (ScriptNumericAssign @0x1d76e0 / Oper @0x1d7771) ----
export function scriptNumericAssign(st, cmd) { // op22
    const dest = argU16(cmd, 8);
    const bank = cmdArgBank(cmd, 0);
    const a = (cmdU8(cmd, 4) & 1) ? readVar(st, bank, dest) : dest;
    const op = argU16(cmd, 10);
    const b = (cmdU8(cmd, 4) & 4)
      ? readVar(st, (cmdU8(cmd, 5) & 4) ? 1 : 0, cmdU32(cmd, 12))
      : cmdU32(cmd, 12);
    const r = st.vmDefs.numericOperate(op, a, b);
    writeVar(st, bank, dest, r.v, r.s);
  }
export function scriptNumericOper(st, cmd) { // op20
    const dest = argU16(cmd, 8);
    const bank = cmdArgBank(cmd, 0);
    const op = argU16(cmd, 10);
    const a = (cmdU8(cmd, 4) & 4)
      ? readVar(st, (cmdU8(cmd, 5) & 4) ? 1 : 0, cmdU32(cmd, 12))
      : cmdU32(cmd, 12);
    const b = (cmdU8(cmd, 4) & 8)
      ? readVar(st, (cmdU8(cmd, 5) & 8) ? 1 : 0, cmdU32(cmd, 16))
      : cmdU32(cmd, 16);
    const r = st.vmDefs.numericOperate(op, a, b);
    writeVar(st, bank, dest, r.v, r.s);
  }
// ---- game router (RunRunningGame @0x113b7d) ----
// Refusals precede any recording (documented deviation: the engine would
// record an unimplemented op in a group before running its case, but the
// port aborts the session at dispatch instead of running unknown code).
export function runGame(st, cmd) {
    const { op } = cmd;
    if (Object.prototype.hasOwnProperty.call(st.vmDefs.unimplemented, op)) refuse(st, op);
    if (st.eng.groupOpen && op !== 106 && op !== 107) addThreadFunc(st, cmd);
    // 60/62 are recorded in-group like any other op (@0x113b9a: no
    // predicate on the record path); the tbh default auto-dones them.
    if (op === 60 || op === 62) return; // dispatch/table no-ops (advance)
    if (op === 106) { // open thread group @0x113bac
      st.eng.groupOpen = true;
    } else if (op === 107) { // close: install group waiter @0x113bb6
      installWaiter(st);
      st.eng.groupOpen = false; // CloseThread @0x110029
    }
    if (isSametimeOp(op, cmd)) { // @0x113bde (checked first)
      addSameTimeFunc(st, cmd);
      runGameCase(st, cmd);
      return;
    }
    if (isThreadOp(op, cmd, st.inner)) {
      if (st.eng.groupOpen) { runGameCase(st, cmd); return; } // sync in group
      if (st.eng.threadOps.length >= st.vmDefs.threadCap) fail(`thread-overflow:${where(st)}`);
      st.eng.threadOps = [op]; // count=1, slot0=op @0x113bfc
      runGameCase(st, cmd);
      installWaiter(st);
      return;
    }
    runGameCase(st, cmd); // synchronous tail path @0x113c40
  }
export function addThreadFunc(st, cmd) { // @0x1107ed
    if (isSametimeOp(cmd.op, cmd)) return;
    if (st.eng.threadOps.length >= st.vmDefs.threadCap) fail(`thread-overflow:${where(st)}`);
    st.eng.threadOps.push(cmd.op);
  }
export function addSameTimeFunc(st, cmd) { // @0x110819 (dedup, cap 10)
    if (!isSametimeOp(cmd.op, cmd)) return;
    if (!st.eng.sametimeOps.includes(cmd.op)) {
      if (st.eng.sametimeOps.length >= st.vmDefs.sametimeCap) fail(`sametime-overflow:${where(st)}`);
      st.eng.sametimeOps.push(cmd.op);
    }
    st.eng.sametimeFlag = true;
  }
// ---- shared-gate operand reads (round N; the @0x111f6b/@0x112157/... family) ----
// One @4.0 bit gates ALL value args of the op (opcodes.js `shared: true`),
// the bank bit is @5.0 (same bit index as the gate), and indirect reads
// take the slot's LOW HALFWORD for i16/i8 results (engine ldrh + sxth/sxtb)
// or the FULL slot word for u32 results (engine ldr.w).
export function qg16(st, cmd, off) { return (cmdU8(cmd, 4) & 1)
    ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off)))
    : s16(cmdU16(cmd, off)); }
export function qgS8(st, cmd, off) { return (cmdU8(cmd, 4) & 1)
    ? s8(i32(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off))))
    : s8(cmdU8(cmd, off)); }
export function qg16u(st, cmd, off) { return (cmdU8(cmd, 4) & 1)
    ? i32(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off))) & 0xffff
    : cmdU16(cmd, off); }
export function resetCharSlot(st, i) {
    // InitTalkCharData @0x13f684: sprite freed (host side of the event),
    // char byte 0xff; the enter/motion/action bytes restart at rest.
    const sl = st.ev.charSlots[i];
    sl.char = -1; sl.enter = 0; sl.motion = -1; sl.action = -1;
    sl.afterMot = -1; sl.shake = null;
  }
export function qg32(st, cmd, off) { return (cmdU8(cmd, 4) & 1)
    ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
    : i32(cmdU32(cmd, off)); }
// The QTE 5th arg (@0x111f6b/@0x11201c): u32 operand (direct u32@16 or
// u32@16-as-index into the bank), then sxth at the callee.
export function qgT(st, cmd, off) { return s16((cmdU8(cmd, 4) & 1)
    ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
    : cmdU32(cmd, off)); }
// [p5-GA] Rush/Release per-frame gauge bump, DERIVED from the op operand.
// FA/EB named the rate "host-published / no op writer"; the bytes say the
// writer is `QTEElement_Timer::__ChangeState(1)` @0x11d6c8: on the state-1
// arm it loads the two shipped float literals `48.0` (@0x11d750, vldr
// @0x11d72a) and `#6.0` (vmov @0x11d732), computes `6 * (48 / [elem+0x18])`
// = `288 / [elem+0x18]` and stores it to `[elem+0x38]` (vstr @0x11d73a). The
// gauge `[elem+0x36]` (u16) then accumulates that rate per held frame until
// the 288 cap (@0x11cd70-80 `cmp #0x120`) arms Success (return 8). And
// `[elem+0x18]` is a DIRECT op operand: `ActivateQTE_Rush` @0x11e1dc reads
// arg2 (the 2nd i16 operand), the base ctor @0x11d8bc `strh r3,[r4,#0x18]`
// @0x11d8ec parks it, clamped to `>=1` @0x11d904-0a (`cmp r3,#0; bgt; #1`).
// So the RATE is fully op-derived: `288 / max(1, s16 argv[1])`. The divisor
// argv[1] is `RunQTE_Rush/Release`'s 2nd i16 operand (op140/141 av [["i16",8]
// ,["i16",10],...] → argv[1]=@0xa), NOT win/lose (argv[2]/argv[3]). The only
// rush/release inputs still host-owned are the collision CENTER and the
// press-target (both read from the art sprite in `__SetStateSprite`
// @0x11d6f2) — not the rate.
export function qteBumpPerFrame(st, op, args) {
    const kind = ROP5_QTE_OPS[op]?.kind;
    if (kind !== 'rush' && kind !== 'release') return null;
    const raw = args?.[1]; // qg16(cmd,10) for op140/141 — already s16-signed
    if (!Number.isInteger(raw)) return null;
    const divisor = Math.max(1, raw); // @0x11d904-0a clamp to >=1
    return 288 / divisor; // @0x11d72e-3a 6.0 * (48.0 / divisor)
  }
export function qteCase(st, cmd, args) {
    pauseAllTimers(st, false); // RunQTE_* @0x149584/@0x149664 resume the scenario lanes
    st.ev.skip = false; // @0x10ffb2 (case entry 0x111f6a/0x11201c)
    st.ev.qteBusy = true; // ProcQTE @0x140010 -> GameQuickTimeEvent proc @0x11dedc
    st.ev.qteActive = true;
    // [p5-AA] Z-H3 publish: the operand list rides out for the host art
    // lane (SET_40+0x680 (set,motion) pairs, Z §3 — the tables live in the
    // host, not the interpreter).
    const role = QTE_ROLES[cmd.op] ?? null;
    const qteKind = ROP5_QTE_OPS[cmd.op]?.kind ?? null;
    const rec = {
      name: opName(st, cmd.op), args: [...args], kind: qteKind,
      win: role && Number.isInteger(args[role.win]) ? args[role.win] : null,
      lose: role && Number.isInteger(args[role.lose]) ? args[role.lose] : null,
      xPct: role?.xPct != null && Number.isInteger(args[role.xPct]) ? args[role.xPct] : null,
      yPct: role?.yPct != null && Number.isInteger(args[role.yPct]) ? args[role.yPct] : null,
      bumpPerFrame: qteBumpPerFrame(st, cmd.op, args), // [p5-GA] op-derived (null = not rush/release)
    };
    st.ev.qte = rec;
    st.ev.qteFired = null; // terminal RunEventScript id, set when the verdict lands
    // [p5-S13] RunQTE_* / AddQTE_MiniTab -> ActivateQTE_* run INSIDE the case
    // (b.w @0x14950c/@0x149550/@0x1495a4/@0x1495f0/@0x149634/@0x149680/@0x1496cc)
    // on the host singleton (render/rop5/qte-engine.js). The case ignores the
    // 1/0 result (b.w @0x113b64): a refused activation still installs the
    // waiter, whose poll then answers from the live singleton.
    if (typeof st.gs.qteActivate === 'function') st.gs.qteActivate(cmd.op, args);
    emit(st, {
      k: 'qte',
      name: rec.name,
      args,
      kind: qteKind,
      win: rec.win,
      lose: rec.lose,
      xPct: rec.xPct,
      yPct: rec.yPct,
      bumpPerFrame: rec.bumpPerFrame,
    });
  }
// Resolved numeric argv for generic event payloads (no text reads here).
export function cmdArgs(st, cmd) { return cmd.args.argv.map((a) => (
    a.indirect ? readVar(st, a.bank === 'local' ? 1 : 0, a.index) : a.raw
  )); }
// SetDefScriptOffset(v, lock) @0x14f0fa: one-shot lockable; v=-1 ignored.
export function setDefScriptOffset(st, v, lock) {
    if (st.gstate.defLocked) return;
    if (i32(v) + 1 === 0) return;
    st.gstate.defOffset = i32(v);
    if (lock) st.gstate.defLocked = true;
  }
// [p5-S01] P5-C18: RunEventScript(id, b1, b2, b3) @0x150ea4, the ONE fire
// path every event-script dispatch takes. `absolute` is the caller's b3
// (4th bool, `str [sp]` before the bl): select/fight/QTE/choice-timeout and
// all seven minigame verdicts pass 0 (ADD [0x20]); game-over-retry and both
// scenario-timer expiries pass 1 (ABSOLUTE). The [0x24] write lock plays no
// part here — it gates SetDefScriptOffset writes only (@0x14f0fa).
// Deferral (@0x150eb8-eda): a type-1 form open stashes {id,b3} into
// [0x4a]/[0x4b]/[0x50] and does NOT fire (the CloseThisForm(2) close lands
// on a form the port never mounts — the stash + refire rules below are the
// observable contract). A refire while stashed with a DIFFERENT id is
// dropped without clearing (@0x150eee-f4); the matching refire adds iff
// BOTH the stashed and the current b3 are 0 (@0x150f02-10). id==-1 skips
// the fire but still clears the stash (@0x150ef6-52). Every completed fire
// clears the stash. Returns the outcome for the host/tests.
export function setInGameState(st, mode) { // SetGameState @0x150df4, store @0x150e52
    const next = s8(mode);
    if (st.gstate.mode === next) return;
    st.gstate.mode = next;
    if (next === 0) st.gstate.formSerial += 1; // LoadState(0) -> MakeInGameForm
  }
export function bumpFirstExec(st) { // RunEventScript b1 tail @0x150f56-66: [0x25]+1, kept only while sxtb <= 2
    const n = (st.gstate.firstExecCount + 1) & 0xff;
    if (s8(n) <= 2) st.gstate.firstExecCount = n;
  }
export function firstExecFade(st, rgb) { // b1 && !b2 @0x150f22-44: SetFadeState(ev, chan 0, flag 2, [0x44],[0x46],[0x48], limit 0)
    const [r, g, b] = Array.isArray(rgb) ? rgb : [0, 0, 0];
    const c = (v) => Math.min(255, Math.max(0, s16(v | 0)));
    st.ev.fade[0] = { flag: 2, limit: 0, counter: 0, r: c(r), g: c(g), b: c(b) }; // limit-0 snap: alpha 100, state 2 (@0x13fe5a-0x13fe7c)
  }
export function runEventScript(st, id, absolute, opts = {}) {
    const b1 = opts.b1 === true;
    const b2 = opts.b2 === true;
    pauseAllTimers(st, true); // @0x150eb8, before even the deferred/dropped/-1 legs
    const sid = i32(id);
    if (st.gs.isFormType1Open()) {
      if (st.gstate.runDefer === null) st.gstate.runDefer = { id: sid, absolute: Boolean(absolute) };
      if (b1) bumpFirstExec(st); // the deferral arm branches to @0x150f56
      return 'deferred';
    }
    let stashedAbsolute = false;
    if (st.gstate.runDefer !== null) {
      if (sid !== st.gstate.runDefer.id) return 'dropped'; // @0x150ef4 -> @0x150f6a: no [0x25] bump
      stashedAbsolute = st.gstate.runDefer.absolute;
    }
    st.gstate.runDefer = null;
    if (sid + 1 === 0) {
      setInGameState(st, 1); // the -1 leg also reaches SetGameState @0x150f18
      if (b1 && !b2) firstExecFade(st, opts.rgb);
      if (b1) bumpFirstExec(st);
      return 'skipped';
    }
    const target = (stashedAbsolute || absolute) ? sid : i32(sid + st.gstate.defOffset);
    // [p5-S01-mfix] via fireBlock: RunEventScript calls FireScript @0x10a294
    // (@0x150f14), whose first store is [gm+0x58]=1 (@0x10a298) before the
    // engine call — the gmFired the tick idle gate reads.
    fireBlock(st, target);
    setInGameState(st, 1); // SetGameState(1,1) @0x150f1e
    if (b1 && !b2) firstExecFade(st, opts.rgb);
    if (b1) bumpFirstExec(st);
    return 'fired';
  }
// ---- [p5-S03] P5-C20 scenario timers (cGameInGameState @0x14fedc-0x1515c8) ----
// The engine clock reads (GetTickCount-style vcall in PauseTimer/ProcTimer2/
// DrawTimer) are the session ms clock; i64 lanes stay exact in JS numbers
// for every script-reachable value (|s16*1000| arms, i32 checkpoint).
export function timerElapsed(st, t) { return t.paused ? t.accum : t.accum + (sessionNowMs(st) - t.start); }
export function timerRemain(st, t) { // DrawTimer @0x1512a8-0x15139a
    const el = timerElapsed(st, t);
    return el >= t.duration ? 0 : t.duration - el;
  }
export function setTimerMotion(st) { // SetTimerMotion @0x150090
    const art = st.gs.getTimerMotionArt();
    const t = st.gstate.timer;
    if (!t.motion) t.motion = { set: art.set, action: art.action }; // SetSprite @0x1814cc
    else t.motion.action = art.action; // ChangeAction @0x1814ac
  }
// PauseTimer @0x1500d4 / PauseTimer2 @0x150358: duration <= 0 or already in
// the requested state -> nothing. To-paused with reset=0 folds the running
// span into the accumulator; to-running restamps (and zeroes on reset).
export function pauseTimerLane(st, t, pause, reset, withMotion) {
    if (t.duration <= 0) return;
    if (t.paused === pause) return;
    t.paused = pause;
    if (pause) {
      if (!reset) t.accum += sessionNowMs(st) - t.start; // @0x150150
    } else {
      t.start = sessionNowMs(st);
      if (reset) t.accum = 0;
      if (withMotion) setTimerMotion(st); // tail @0x1501a4 (main lane only)
    }
    t.remain = timerRemain(st, t);
  }
export function initTimer(st) { // InitTimer @0x14fedc
    const t = st.gstate.timer;
    t.duration = -1; t.initialDuration = -1; t.start = -1; t.accum = -1; t.cpMs = -1; t.cpId = -1;
    t.id = -1; t.paused = true; t.show = false; t.cpAbs = false;
    t.motion = null; t.remain = 0;
  }
export function initTimer2(st) { // InitTimer2 @0x150224
    const t = st.gstate.timer2;
    t.duration = -1; t.initialDuration = -1; t.start = -1; t.accum = -1; t.id = -1;
    t.paused = false; t.remain = 0;
  }
// [p5-S13] [qte+0x10] != -1 is the host singleton's byte; a bare unit
// session (no gameState hook) keeps the VM's own mirror.
export function qteActiveNow(st) { return typeof st.gs.qteActive === 'function' ? st.gs.qteActive() === true : st.ev.qteActive; }
export function exitTimerQte(st, fromProcessor) {
    if (!fromProcessor || !qteActiveNow(st)) return false;
    st.gs.exitQte?.(); // ExitQTE @0x11e2ea on the host singleton
    st.ev.qteActive = false; st.ev.qteBusy = false; // ExitQTE @0x11e2ea
    return true;
  }
export function timerTimeOver(st, fromProcessor = false) { // TimerTimeOver @0x1510ec
    const id = st.gstate.timer.id;
    const exitQte = exitTimerQte(st, fromProcessor); // DrawTimer @0x1515be; not AddTimerTime
    st.events.push({ op: 228, block: st.sc.block, at: st.sc.cursor, k: 'timer-expire', lane: 1, id, exitQte });
    runEventScript(st, id, true);
    initTimer(st);
  }
export function timerTimeOver2(st, fromProcessor = false) { // TimerTimeOver2 @0x150f7c
    const id = st.gstate.timer2.id;
    const exitQte = exitTimerQte(st, fromProcessor); // ProcTimer2 @0x15107e; not AddTimer2Time
    st.events.push({ op: 233, block: st.sc.block, at: st.sc.cursor, k: 'timer-expire', lane: 2, id, exitQte });
    runEventScript(st, id, true);
    initTimer2(st);
  }
// StartTimer @0x1501b4: store show/duration/id, accum=0, then
// PauseTimer(0,1) + PauseTimer(1,1) — the arm lands PAUSED until a host
// PauseAllEventTimer(0) resume — plus the SetTimerMotion tail. The
// checkpoint words are NOT touched (only InitTimer clears them).
export function startTimer(st, show, ms, id) {
    const t = st.gstate.timer;
    t.show = show; t.duration = ms; t.initialDuration = ms; t.id = i32(id); t.accum = 0;
    pauseTimerLane(st, t, false, true, true);
    pauseTimerLane(st, t, true, true, true);
    setTimerMotion(st);
    t.remain = timerRemain(st, t);
  }
export function startTimer2(st, ms, id) { // StartTimer2 @0x15041c (same dance, no motion)
    const t = st.gstate.timer2;
    t.duration = ms; t.initialDuration = ms; t.id = i32(id); t.accum = 0;
    pauseTimerLane(st, t, false, true, false);
    pauseTimerLane(st, t, true, true, false);
    t.remain = timerRemain(st, t);
  }
// SetCheckPointTimer @0x14ff84 (the 0x00000000FFFFFFFF sentinel arm is
// unreachable from the script ops, which sign-extend; ms=-1 lands here).
export function setCheckPointTimer(st, ms, absolute, id) {
    const t = st.gstate.timer;
    t.cpMs = ms; t.cpAbs = Boolean(absolute); t.cpId = i32(id);
  }
export function addTimerTime(st, a, s) { // AddTimerTime @0x15110c: LIMIT += (a?+s:-s)
    const t = st.gstate.timer;
    if (t.duration <= 0) return;
    t.duration += a !== 0 ? s : -s;
    t.remain = timerRemain(st, t);
    if (t.duration <= 0) timerTimeOver(st); // @0x151164
  }
export function addTimer2Time(st, s) { // AddTimer2Time @0x15108e
    const t = st.gstate.timer2;
    if (t.duration <= 0) return;
    t.duration += s;
    t.remain = timerRemain(st, t);
    if (t.duration <= 0) timerTimeOver2(st);
  }
// IsTimerOnState(/2) @0x150038/@0x15046a: keep the arm while an ordinary
// event/menu is active; a live QTE enables either lane in those states.
export function isTimerOnState(st, t) { return t.duration !== -1 && (st.gstate.mode === 0 || qteActiveNow(st)); }
// ProcTimer2 @0x150f9c (after the manager Run @0x1517b2).
export function procTimer2(st) {
    const t = st.gstate.timer2;
    if (!isTimerOnState(st, t)) return;
    t.remain = timerRemain(st, t);
    if (timerElapsed(st, t) >= t.duration) timerTimeOver2(st, true); // @0x151070-84
  }
// DrawTimer @0x1511cc, state leg (the pixels publish through vmTimerState):
// visible motion action != 0 freezes expiry (@0x151226-284); hidden
// timers bypass that draw branch and keep processing. The
// checkpoint display-clamps remaining UP (@0x1513ee), fires once
// (@0x15154e, b3 = the checkpoint absolute byte), clears itself; expiry at
// remaining < 1 (@0x1515a4). The ExitQTE @0x11e2ea pre-fire leg surfaces as
// the 'timer-expire' event the host consumes.
export function drawTimerLogic(st) {
    const t = st.gstate.timer;
    if (!isTimerOnState(st, t)) return null;
    if (t.show && t.motion && t.motion.action !== 0) return vmTimerState(st).main;
    let remaining = timerRemain(st, t);
    if (t.cpMs !== -1 && t.cpMs >= remaining) remaining = t.cpMs;
    t.remain = remaining;
    const painted = vmTimerState(st).main; // digits precede callbacks @0x1514d6/0x151578
    if (t.cpMs !== -1 && t.cpMs >= remaining) {
      const id = t.cpId;
      const absolute = t.cpAbs;
      st.events.push({
        op: 231, block: st.sc.block, at: st.sc.cursor, k: 'timer-checkpoint', lane: 1, id, absolute,
      });
      runEventScript(st, id, absolute);
      setCheckPointTimer(st, -1, false, -1); // @0x1515a0
      t.remain = remaining; // the DrawTimer-local clamp survives the entry pause
    }
    if (remaining < 1) timerTimeOver(st, true);
    return painted; // callback state changes cannot erase paint already issued this Draw
  }
export function drawTimers(st) {
    return st.gstate.mode === 3 || st.gstate.mode === 4 ? null : drawTimerLogic(st); // Draw @0x15162a
  }
// ---- [p5-S06] P5-C28 cGameInGameEvent ETimer lanes (0 = timed choice, 1 = inquiry) ----
// Slot @0x140020 idx 0: dur [ev+0x124]..paused [0x13c]; idx 1: dur [ev+0x168]..paused [0x180].
export function etimer1On(st, ms) { return etimerOn(st.ev.inqTimer, ms, sessionNowMs(st)); }
export function inquiryTimerPause(st, pause, nowMs = st.clockNowMs) { return etimerPause(st.ev.inqTimer, pause, Math.trunc(Number(nowMs))); }
// ETimerDraw(1) return @0x1403fc-0e: elapsed >= duration. Port guard: a lane
// never armed (a vmOpen without op150) reports false; natively StartInquiry
// always arms it (@0x1490f2).
export function inquiryTimerExpired(st, nowMs = st.clockNowMs) { return etimerExpired(st.ev.inqTimer, Math.trunc(Number(nowMs))); }
export function inquiryTimerState(st, nowMs = st.clockNowMs) { return etimerState(st.ev.inqTimer, Math.trunc(Number(nowMs))); }
export function choiceTimerPause(st, pause, nowMs = st.clockNowMs) { return etimerPause(
    st.ev.choiceTimer, pause, (st.clockNowMs = Math.trunc(Number(nowMs))),
  ); }
export function choiceTimerAdd(st, ms, nowMs = st.clockNowMs) { return etimerAdd(st.ev.choiceTimer, ms, Math.trunc(Number(nowMs)), st.sessionPatchPolicy); }
export function choiceTimerExpired(st, nowMs = st.clockNowMs) { return etimerExpired(st.ev.choiceTimer, Math.trunc(Number(nowMs))); }
export function choiceTimerState(st, nowMs = st.clockNowMs) { return etimerState(st.ev.choiceTimer, Math.trunc(Number(nowMs))); }
// The inquiry [0x98] closing-sprite end @0x17f7f4-3c: InitInquiry @0x140c14
// (clears [0x15f]/[0x161]/[0x163]/[0x162], ETimerInit(1)), then
// RunEventScript([form+0x266],0,0,0) — the -1 sentinel skips the CALL itself
// (@0x17f820-22), so no PauseAllEventTimer/SetGameState side effect — then
// SetDead (the host tears the frame down).
export function inquiryClosed(st, fireId = -1) {
    st.ev.inquiryOpen = false; st.ev.inquiryAns = false; st.ev.inquiryClosing = false;
    st.ev.inqDamageBusy = false; st.ev.inqDamage = null;
    etimerInit(st.ev.inqTimer);
    const id = Number.isInteger(fireId) ? i32(fireId) : -1;
    if (id + 1 === 0) return 'skipped';
    return runEventScript(st, id, false);
  }
// PauseAllEventTimer @0x150588 -> ETimerAllPause @0x1401f6 (lane 0 select + lane 1 inquiry).
export function pauseAllTimers(st, paused, nowMs = st.clockNowMs) {
    st.clockNowMs = Math.trunc(Number(nowMs)); // lifecycle notifications have their own clock
    pauseTimerLane(st, st.gstate.timer, Boolean(paused), false, true);
    pauseTimerLane(st, st.gstate.timer2, Boolean(paused), false, false);
    etimerPause(st.ev.choiceTimer, Boolean(paused), st.clockNowMs); // @0x140200
    etimerPause(st.ev.inqTimer, Boolean(paused), st.clockNowMs); // @0x14020e
  }
// NotifyResume @0x1511b8: Add3AllEventTimer @0x151178 (+4000 ms to all timer lanes), then resume.
export function resumeAllTimers(st, nowMs = st.clockNowMs) {
    st.clockNowMs = Math.trunc(Number(nowMs));
    addTimerTime(st, 1, 4000);
    rop5CapScenarioTimerOnResume(st.gstate.timer, timerElapsed(st, st.gstate.timer), st.sessionPatchPolicy);
    st.gstate.timer.remain = timerRemain(st, st.gstate.timer);
    addTimer2Time(st, 4000);
    rop5CapScenarioTimerOnResume(st.gstate.timer2, timerElapsed(st, st.gstate.timer2), st.sessionPatchPolicy);
    st.gstate.timer2.remain = timerRemain(st, st.gstate.timer2);
    etimerAdd(st.ev.choiceTimer, 4000, st.clockNowMs, st.sessionPatchPolicy); // Add3AllEventTimer ETimerAdd(0,4000) @0x15119e
    etimerAdd(st.ev.inqTimer, 4000, st.clockNowMs, st.sessionPatchPolicy); // Add3AllEventTimer ETimerAdd(1,4000) @0x1511ae
    pauseAllTimers(st, false, st.clockNowMs);
  }
export function getGameCase2Ctx(st) { return st.gameCase2Ctx ??= {
    ev: st.ev, eng: st.eng, gs: st.gs, gstate: st.gstate, patchPolicy: st.sessionPatchPolicy,
    opName: (...args) => opName(st, ...args), readVar: (...args) => readVar(st, ...args), resolveOperand: (...args) => resolveOperand(st, ...args), resolveText: (...args) => resolveText(st, ...args), emit: (...args) => emit(st, ...args), cmdArgs: (...args) => cmdArgs(st, ...args),
    qteCase: (...args) => qteCase(st, ...args), qg16: (...args) => qg16(st, ...args), qg16u: (...args) => qg16u(st, ...args), qgS8: (...args) => qgS8(st, ...args), qgT: (...args) => qgT(st, ...args), qg32: (...args) => qg32(st, ...args),
    resetCharSlot: (...args) => resetCharSlot(st, ...args), etimer1On: (...args) => etimer1On(st, ...args), setClueState: (...args) => setClueState(st, ...args), sessionNowMs: (...args) => sessionNowMs(st, ...args), where: (...args) => where(st, ...args),
  }; }
export function runGameCase2(st, cmd) {
    const handler = GAME_CASE2_HANDLERS[cmd.op];
    if (handler) {
      handler(getGameCase2Ctx(st), cmd);
      return;
    }
    runGameCase3(st, cmd);
  }
// [p5-S01] P5-C06: minigame launch common head — StopSkip (@0x10ffb2) +
// SetDeadAllEventUiForm(-1) (@0x1492f0: the host closes the dead-list forms
// on the launch event) + operand decode + per-game busy arm. The ::Run
// tail/CALL opens the form + SetXParam — the host mounts the registry
// controller (render/rop5/minigame.js) from the emitted params.
export function minigameCase(st, cmd) {
    const { op } = cmd;
    const entry = rop5MinigameForOp(op);
    st.ev.skip = false; // @0x10ffb2 (every minigame case head)
    let params;
    if (op === 243) {
      // Keypad case @0x11361e -> RunEPKcii @0x1648d4 (text, int, int): the
      // text is databank+u32@8 direct (resolveText; the var leg
      // double-derefs var[var[idx]] @0x113646-4e — refused as
      // var-text-unproven like every other text op), then two gated i16.
      params = { text: resolveText(st, cmd, 0), p1: qg16(st, cmd, 12), p2: qg16(st, cmd, 14) };
    } else if (op === 245) {
      // Dial case @0x113676 -> RunEbaaaaii @0x1630c4 via CALL bl @0x1136f4
      // (returns to the @0x113b64 epilogue — same observable install as the
      // tails in the port's split): a0 = (u16@8 == 1) as 0/1 — `sub r6,r0,#1;
      // rsbs r0,r6,#0; adc r0,r0,r6` @0x1136d6-40 is the is-zero idiom (r0 =
      // carry = (r6==0)), and the callee takes a bool first param
      // (RunEbaaaaii). u16 direct or gated halfword; bytes @0xa-@0xd ALWAYS
      // direct sxtb, a5/a6 gated halves.
      const gated = (cmdU8(cmd, 4) & 1) !== 0;
      const bank = (cmdU8(cmd, 5) & 1) ? 1 : 0;
      const raw0 = gated ? readVar(st, bank, cmdU16(cmd, 8)) & 0xffff : cmdU16(cmd, 8);
      params = {
        dial: raw0 === 1 ? 1 : 0,
        b: [s8(cmdU8(cmd, 10)), s8(cmdU8(cmd, 11)), s8(cmdU8(cmd, 12)), s8(cmdU8(cmd, 13))],
        p5: gated ? s16(readVar(st, bank, cmdU16(cmd, 14))) : s16(cmdU16(cmd, 14)),
        p6: gated ? s16(readVar(st, bank, cmdU16(cmd, 16))) : s16(cmdU16(cmd, 16)),
      };
    } else {
      // Shared case @0x113580: (u32 full word, i16, i16) via the shared gate
      // (@4.0 direct vs @5.0-banked halves; p1/p2 sxth @0x1135da+).
      const gated = (cmdU8(cmd, 4) & 1) !== 0;
      const bank = (cmdU8(cmd, 5) & 1) ? 1 : 0;
      params = gated
        ? {
          p0: u32(readVar(st, bank, cmdU32(cmd, 8))),
          p1: s16(readVar(st, bank, cmdU16(cmd, 12))),
          p2: s16(readVar(st, bank, cmdU16(cmd, 14))),
        }
        : { p0: cmdU32(cmd, 8), p1: s16(cmdU16(cmd, 12)), p2: s16(cmdU16(cmd, 14)) };
    }
    st.ev.minigameBusy[op] = true;
    emit(st, {
      k: 'minigame', op, game: entry.game, formId: entry.formId, params,
      deadForms: [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72], // SetDeadAllEventUiForm(-1) @0x1492f0
    });
  }
// ---- thread-op polls (tbh @0x11013e arm of RunOneTickImpl; J-vm §4) ----
// Each returns done (nonzero in the engine). Sync ops recorded in a group
// hit the tbh default (01f2 → return 1 @0x110522): done immediately.
export function procEventDone(st) { return !st.ev.fieldBusy; }
// [p5-S04] P5-C05: GameEvSpClue::SetClueState @0x17fa6a — s==1 clears the
// fade [0x2f], s==2 clears the reveal [0x2d], then [0x2e]=s.
export function setClueState(st, s) {
    if (s === 1) st.ev.clueFade = 0;
    else if (s === 2) st.ev.clueReveal = 0;
    st.ev.clueState = s & 0xff;
  }
// GameEvSpClue::ProcClue @0x17fb78 (poll arm @0x110392 for op155 AND op156).
// State 1 ramps [0x2f] +5/poll to the 50 clamp, then SetClueState(3).
// State 2 waits the Draw-advanced reveal [0x2d] > 9, then ++[0x2b]; when the
// acquired count equals [0x2a] (all slots) it fires RunEventScript([0x30])
// with b3=0 (ADD defOffset @0x17fbda), then SetClueState(3).
// Any other state returns 0 forever (@0x17fbea) — GetClue on an acquired
// slot parks here and the engine never releases it either.
export function procClue(st) {
    const stLocal = s8(st.ev.clueState);
    if (stLocal === 1) {
      st.ev.clueFade = (st.ev.clueFade + 5) & 0xff; // uxtb @0x17fb90
      if (s8(st.ev.clueFade) <= 50) return false; // sxtb cmp #0x32 @0x17fb96-9a
      st.ev.clueFade = 50; // @0x17fb9c
      setClueState(st, 3); // @0x17fba4
      return true; // @0x17fba8 (r0 = r5 = 1)
    }
    if (stLocal === 2) {
      if (s8(st.ev.clueReveal) <= 9) return false; // @0x17fbac-b2
      st.ev.clueAcquired = (st.ev.clueAcquired + 1) & 0xff; // @0x17fbb4-c0
      if (st.ev.clueAcquired === (st.ev.clueSlots & 0xff)) {
        runEventScript(st, st.ev.clueFireId, false); // b3=0 @0x17fbcc-da
      }
      setClueState(st, 3); // @0x17fbe0-e6
      return true;
    }
    if (stLocal === 0 && applyRoP5Patch(st.sessionPatchPolicy, 'ROP5-B09', 'vm.procClueIdleDone', { st: stLocal })) {
      return true;
    }
    return false; // @0x17fbea: dead park
  }
export function pollObjEvent127(st) { // [p5-AA] procEvent @0x10d35a poll (extracted)
    if (!st.ev.objBusy) return true;
    const done = roP5ProcObjEventDone(st.gs.objEventPending ? st.gs.objEventPending() : []).done;
    if (done) st.ev.objBusy = false;
    return done;
  }
export function waits(st) {
    if (!st.sc.waiter) return [];
    const out = [];
    for (const op of st.eng.threadOps) {
      if (op < 0) continue;
      const k = waitKindOf(op);
      if (k !== null && !out.includes(k)) out.push(k);
    }
    return out;
  }
export function sessionNowMs(st) { return st.clockNowMs; }
export function scriptRun(st) { // cflScript::Run @0x10c454
    if (st.sc.state <= 1) return 0x100;
    if (st.sc.waiter && !st.sc.execMode) {
      if (pollWaiter(st, st.clockNowMs) === 0) return 0; // busy, retry next frame
      st.sc.waiter = null; // delete + continue in the same call @0x10c472
    }
    st.sc.pump = 7;
    runRunning(st);
    if (!(st.sc.pump & 1)) { // finished @0x10c4ac
      st.finishedBlock = st.sc.block;
      st.sc.cursor = -1;
      st.sc.state = 1;
      return 0x100;
    }
    // pump bit0+bit2 (5/7) = busy 0; bit0-only (yield) = 0x1f21 @0x10c4b8.
    return (st.sc.pump & 4) ? 0 : 0x1f21;
  }
export function engineRun(st) { // cflScriptEngine::Run @0x10c85c
    if (!(st.eng.flags & 2)) return 0;
    for (;;) {
      if (st.eng.pending !== 0) {
        const id = st.eng.pending;
        st.eng.pending = 0;
        engineFireScript(st, id);
      }
      st.eng.flags |= 1;
      if (scriptRun(st) === 0) return 0;
      if (st.eng.pending !== 0) continue;
      st.eng.flags &= ~3;
      return 1;
    }
  }
export function tickStatus(st, stateValue) { return { state: stateValue, block: st.sc.block, waits: waits(st) }; }
// One frame. Returns idle (nothing to run), busy (parked on a waiter),
// yield (drained this frame; a running script resumes next tick), or done
// (script finished and queues drained). The game loop re-fires a running
// script every frame (proven by boot-liveness, J-vm §1); the port folds
// that into the re-fire line below instead of idling on yields.
export function runScriptFrame(st) {
    pollSametime(st); // background (engine: cGameInGameEvent::Proc per frame)
    if (st.sc.state === 2) { st.gmFired = true; st.eng.flags |= 2; } // re-fire
    if (!st.gmFired && st.eng.pending === 0 && st.sc.state !== 2) return tickStatus(st, 'idle');
    for (;;) { // cEnvironmentScript::Run @0x114cd8
      if (engineRun(st) === 0) return tickStatus(st, 'busy'); // keep flag
      if (engineFireStacked(st)) return tickStatus(st, 'yield'); // keep flag
      if (engineDequeue(st)) continue; // run it this same frame
      st.gmFired = false;
      return tickStatus(st, st.sc.state === 2 ? 'yield' : 'done');
    }
  }
// [p5-S04] P5-C05 DrawClue @0x17fbf4, called from cGameInGameState::Draw
// @0x151682 (before DrawTimer @0x1516c6). The Draw stage advances the
// state-2 reveal counter [0x2d] @0x17fd9e and returns the icon strip record
// the host paints. `arg` is the caller's mode gate (@0x15166e-80):
// mode0 -> 1, mode1 -> [state+0x11] (netState11), else 0. D2: with arg!=0 the
// native Draw runs ProcClue @0x17fc32 first; the port deliberately does NOT
// model that leg, because every FireScript-started scene runs in mode 0 here
// and modelling it would double-step the state-1 ramp (and hang op155).
export function drawClue(st) {
    if (st.gstate.mode === 3 || st.gstate.mode === 4) return null; // @0x151620-2a
    const stLocal = st.ev.clueState & 0xff;
    if (stLocal === 0 || stLocal === 4) return null; // @0x17fc04-18
    const arg = st.gstate.mode === 0 ? 1
      : (st.gstate.mode === 1 && st.gstate.netState11 ? 1 : 0);
    if (arg) {
      if (!st.ev.clueActive) return null; // @0x17fc1e-24
    } else if (stLocal !== 1 && stLocal !== 2) return null; // @0x17fc26-2c
    const reveal = s8(st.ev.clueReveal);
    const dimAlpha = stLocal === 2 && reveal <= 4 ? 50 - 10 * reveal : null; // @0x17fc66-90 (WHITE)
    const n = Math.min(5, Math.max(0, s8(st.ev.clueSlots)));
    const icons = [];
    const revealed = [];
    for (let i = 0; i < n; i += 1) {
      icons.push(Object.freeze({ slot: i, alpha: stLocal === 1 ? st.ev.clueFade : 50 })); // @0x17fca0-b6
      if (st.ev.clueRevealed[i]) { // @0x17fd0a
        const sel = stLocal === 2 && i === st.ev.clueSel; // @0x17fd16-30
        // Index >= 10 is unreachable: the next poll ends state 2 before an
        // 11th draw (reveal clamps at 10 in ProcClue).
        const scale = sel && reveal >= 0 && reveal < 10 ? ROP5_CLUE_REVEAL_SCALE[reveal] : 100;
        revealed.push(Object.freeze({ slot: i, alpha: sel ? st.ev.clueFade : 50, scale: sel ? scale : 100 }));
      }
    }
    if (stLocal === 2) st.ev.clueReveal = (st.ev.clueReveal + 1) & 0xff; // @0x17fd90-9e
    return Object.freeze({
      row: st.ev.clueRow, state: stLocal, slots: n, arg, reveal, dimAlpha,
      icons: Object.freeze(icons), revealed: Object.freeze(revealed),
    });
  }
export function tick(st, nowMs = Date.now(), { drawTimer = true, drawClue: drawClueStage = true } = {}) {
    // [p5-AA] Integer ms clock: the engine's ETimer runs on whole
    // milliseconds, and the port's op126 poll compares `BigInt(now)` —
    // a fractional performance.now() would throw the BigInt conversion out
    // of tick() (round-6 no-throw invariant). Truncate at the door.
    st.clockNowMs = Math.trunc(Number(nowMs));
    if (st.gstate.mode === 3 || st.gstate.mode === 4) return tickStatus(st, 'idle'); // Run @0x151772
    const result = runScriptFrame(st); // cGameManager::Run @0x15179a
    if (st.gstate.mode === 1 && !st.gmFired && st.sc.state !== 2 && st.eng.pending === 0) {
      setInGameState(st, 0); // Event::Proc @0x1497a4 -> ChangeGameState(0)
    }
    procTimer2(st); // @0x1517b2: script resets/adds/arms land first
    if (drawClueStage) drawClue(st); // [p5-S04] DrawClue @0x151682 before DrawTimer
    if (drawTimer) drawTimers(st); // standalone frame; boot supplies the later Draw stage
    return result; // timer fires queue work for the NEXT manager Run
  }
// ---- script firing (cGameManager wrappers; J-vm §1) ----
export function fireBlock(st, id) { // FireScript @0x10a295
    st.gmFired = true;
    engineFireScript(st, i32(id));
  }
export function pendingBlock(st, id) { // PendingScript @0x10a2ab
    enginePendingScript(st, i32(id));
  }
export function enableQueue(st) { st.eng.flags |= EF_QUEUE; }
export function takeEvents(st) { return st.events.splice(0, st.events.length); }
export function state(st) { return {
    block: st.sc.block,
    cursor: st.sc.cursor,
    state: st.sc.state,
    pump: st.sc.pump,
    control: st.sc.control,
    chunk: st.sc.chunk,
    file: st.sc.file,
    tf: st.sc.tf,
    groupOpen: st.eng.groupOpen,
    threadOps: [...st.eng.threadOps],
    sametimeOps: [...st.eng.sametimeOps],
    netFlag: st.eng.netFlag,
    gmFired: st.gmFired,
    flags: st.eng.flags,
    pending: st.eng.pending,
    queue: [...st.eng.queue],
    stacked: [...st.eng.stacked],
    waiter: st.sc.waiter !== null,
    finishedBlock: st.finishedBlock,
    localsDepth: st.sc.locals.length,
    skip: !!st.ev.skip, // [p5-EA H-DB1] [ev+8] — the StopSkip gate ProcCutIn @0x1418dc
    // and the flashlight @0x247 poll read to fast-forward a watched image.
  }; }
// ---- published dialogue/choice/char state (K-scene §8 seam, round N) ----
// Shape is FROZEN for the siblings (P5-M play loop, P5-O scene/dialogue):
// additive changes only, and never without updating N-vm2.md. Every field
// mirrors a cGameInGameEvent byte the handlers write (addresses in `ev`).
export function vmPrintState(st) { return Object.freeze({
    nameId: st.ev.print.nameId, // [ev+0x6c] speaker id (-1 none)
    prevNameId: st.ev.print.prevNameId, // [ev+0x72]
    text: st.ev.print.text, // [ev+0x2c] (op65/66/103 set, op69 hide clears)
    voice: st.ev.print.voice, // op65 s16 (-1 none)
    type: st.ev.print.type, // [ev+0x14] form kind: {0,1,4} TalkS / 3 TalkB / 2 TalkNa
    align: st.ev.print.align, // [ev+0x16] CalcPrintTxtPos grid mode
    inputMode: st.ev.print.inputMode, // [ev+0x27] KeyProcPrint gate (0 timer / 1 direct / >1 ignore)
    autoTimer: st.ev.print.autoTimer, // [ev+0x28]
    boxType: st.ev.print.boxType, // [ev+0x3f] last ShowPrintWindow hide type arg
    boxDone: st.ev.printBox.done, // [ev+0x3e]
    typing: st.ev.printTyping, // typewriter armed (op65/66), consumed by advanceText
    popupText: st.ev.printPopup ? st.ev.print.popupText : null, // op71 (cleared on resolve)
    backlog: st.ev.backlog.map((e) => Object.freeze({ ...e })),
  }); }
export function vmChoiceState(st) { return Object.freeze({
    open: st.ev.selectOpen, // [ev+0x120]
    kind: st.ev.select.kind, // [ev+0xf6]
    mode: st.ev.select.mode, // [ev+0xf4] (0 two / 1 three options)
    timerSec: st.ev.select.timerSec, // op102 c (>0 -> ETimerOn(0, c*1000))
    defaultBranch: st.ev.select.defaultBranch, // [ev+0xfc]
    a5: st.ev.select.a5, // [ev+0x100] UNKNOWN_SELECT_A5 (opaque)
    question: st.ev.select.question, // [ev+0x104]
    answers: st.ev.select.answers.map((a) => Object.freeze({ ...a })), // text + RunEventScript branch
    answer: st.ev.select.answer ? Object.freeze({ ...st.ev.select.answer }) : null,
  }); }
export function vmCharSlots(st) { return Object.freeze(st.ev.charSlots.map((s) => {
    const slot = {
      char: s.char, // [ev+0x74+i*6] (-1 empty)
      enter: s.enter, // [ev+0x75+i*6] (0 enter bounce / 1 settled / 2 leave bounce)
      motion: s.motion, // [ev+0x76+i*6]
      action: s.action, // [ev+0x77+i*6] sprite imgNo (BefMot resolved when op flag==1)
      shake: s.shake ? Object.freeze({ ...s.shake }) : null, // [0x92+i]/[0x97+i]/[0x9c+i]
    };
    const afterMot = s.afterMot ?? -1;
    Object.defineProperty(slot, 'afterMot', {
      value: afterMot,
      enumerable: afterMot !== -1,
      writable: false,
      configurable: false,
    });
    return Object.freeze(slot);
  })); }
// [p5-AA] Z-H3 published runner state (one snapshot per frame; additive
// surface, same protocol as vmCharSlots): fight {damage,countdown,gate,
// failScript} bytes @0x140a90/0x140a14; dead {state,artAddend,arg}
// @0x142308; qte {name,args} (operand list — SET_40 art is host tables,
// Z §3); inqDamage {armed,a,b} @0x14944c.
export function vmRunnerState(st) { return Object.freeze({
    fight: st.ev.fight
      ? Object.freeze({
        damage: st.ev.fight.damage,
        countdown: st.ev.fight.countdown,
        gate: st.ev.fightGate === true,
        failScript: st.ev.fightFailScript,
      })
      : null,
    dead: st.ev.dead ? Object.freeze({ ...st.ev.dead }) : null,
    qte: st.ev.qte ? Object.freeze({
      name: st.ev.qte.name, kind: st.ev.qte.kind, win: st.ev.qte.win, lose: st.ev.qte.lose,
      xPct: st.ev.qte.xPct, yPct: st.ev.qte.yPct, fired: st.ev.qteFired,
      bumpPerFrame: st.ev.qte.bumpPerFrame ?? null, // [p5-GA] op-derived rush/release rate
      args: Object.freeze([...st.ev.qte.args]),
    }) : null,
    inqDamage: st.ev.inqDamage ? Object.freeze({ ...st.ev.inqDamage }) : null,
    inqTimer: inquiryTimerState(st), // [p5-S06] P5-C28 ETimer lane 1 (or null)
    // [p5-CA] op247 flashlight model (field.js shape: {instance, mode, state,
    // radius, cx, cy}); boot publishes it as `view.flashlight` (planRoP5FlashLight
    // @0x1173ac silent-returns null until an instance exists).
    flashlight: st.ev.flash ? Object.freeze({ ...st.ev.flash }) : null,
  }); }
// [p5-AA] W handoff: the engine's OWN state-load verb for the script vars
// is `cflScript::LoadScpVariable` CODE @0x10c4f8 (read this round): it
// walks 32 value words (r7 += 4 over the saved 0x80-byte bank) and writes
// each into the global bank at [sc+0x110] stride 8 via `strd r2,r3,[r5,#8]!`
// — the sign word is the arithmetic extension (`asrs r3,r0,#0x1f`),
// because `SaveScpVariable` @0x10c535 persists ONLY the value words
// (save.js `ROP5_...` scvars lane: "32x value words; signs not saved").
// So a saved-Dg restore in the port = write the 32 values into the global
// bank; that is exactly what the device does on continue (the EandD record
// carries the lane; LoadField @0x14f111 re-enters the scene head after).
export function loadScvars(st, values) {
    if (!Array.isArray(values) || values.length !== st.vmDefs.globalSlots) {
      fail('loadScvars: 32 value words required (LoadScpVariable @0x10c4f8 walks 0x80/4 = 32)');
    }
    for (let i = 0; i < st.vmDefs.globalSlots; i++) {
      const v = i32(values[i]);
      st.sc.global[i].v = v;
      st.sc.global[i].s = signWord(v);
    }
  }
// [p5-DA] def-offset round-trip legs (cGameInGameState+0x20/+0x24): the
// controller scripts ARM it (op76 tail @0x110fca-0x110fd2 and op78
// @0x111036 -> `SetDefScriptOffset(v, lock)` @0x14f0fa — one-shot: the
// lock byte +0x24 blocks later writes @0x14f0fe, and v == -1 is ignored
// @0x14f100-02), and `GameUtilSave::LoadEandDGameData` @0x18a45e
// RESTORES it from the D-payload lane `state_defScriptOffset` (@0x189e46).
// LOCAL script state on the save store — NOT server-fed (the round-9
// `branch-def-gated` label is corrected; DA record §5).
export function defOffsetState(st) { return { offset: st.gstate.defOffset, locked: st.gstate.defLocked }; }
export function loadDefOffset(st, offset, locked) {
    if (!Number.isInteger(offset) || offset < -2147483648 || offset > 2147483647
      || typeof locked !== 'boolean') return 'def lane wants {offset:s32, locked:bool}';
    st.gstate.defOffset = i32(offset);
    st.gstate.defLocked = locked;
    return null;
  }
export function realRunNewGameState(st, a, b) {
    if (i32(a) !== -1) st.gstate.curMap = i32(a);
    if (i32(b) !== -1) st.gstate.loadNextMap = i32(b);
    st.gstate.defOffset = -1;
  }
export function mapState(st) { return { cur: st.gstate.curMap, next: st.gstate.loadNextMap, p1c: st.gstate.p1c, p1e: st.gstate.p1e }; }
export function eandDLanes(st) { // SaveEandDGameData's VM-owned reads (S09 §1.1)
    const t = st.gstate.timer; const t2 = st.gstate.timer2;
    return {
      map: mapState(st),
      def: { offset: st.gstate.defOffset, locked: st.gstate.defLocked },
      print: { type: st.ev.print.type, align: st.ev.print.align, inputMode: st.ev.print.inputMode, autoTimer: st.ev.print.autoTimer },
      candles: st.ev.insightCandles,
      scvars: Array.from({ length: st.vmDefs.globalSlots }, (_, i) => readVar(st, 0, i)),
      clue: {
        active: st.ev.clueActive, state: st.ev.clueState, slots: st.ev.clueSlots, acquired: st.ev.clueAcquired,
        set: st.ev.clueSet, row: st.ev.clueRow, fireId: st.ev.clueFireId, revealed: [...st.ev.clueRevealed],
      },
      timer: { limit: t.duration === -1 ? -1 : t.duration - t.accum, show: t.show, id: t.id, cpMs: t.cpMs, cpAbs: t.cpAbs, cpId: t.cpId }, // GetTimerLimit @0x189768
      timer2: { limit: t2.duration === -1 ? -1 : t2.duration - t2.accum, id: t2.id }, // GetTimerLimit2 @0x1897ce
      fight: st.ev.fight ? st.ev.fight.damage : null,
    };
  }
export function loadEandDLanes(st, l) { // LoadEandDGameData @0x18a400 (b = 1), VM-owned legs in native order
    st.gstate.curMap = i32(l.map.cur); st.gstate.loadNextMap = i32(l.map.next); // @0x18a434/@0x18a448
    setDefScriptOffset(st, l.def.offset, true); // @0x18a45e (lock-respecting, -1 ignored)
    st.gstate.p1c = s16(l.map.p1c); st.gstate.p1e = s16(l.map.p1e); // @0x18a47a/@0x18a490
    st.ev.insightCandles = l.candles & 0xff; // @0x18a694
    loadScvars(st, l.scvars); // LoadScpVariable @0x10c4f8
    st.ev.clueActive = Boolean(l.clue.active); st.ev.clueState = l.clue.state & 0xff; // @0x18a6b6/@0x18a6c8 (no SetClueState)
    st.ev.clueSlots = l.clue.slots & 0xff; st.ev.clueAcquired = l.clue.acquired & 0xff; // SetClueValue @0x18a6f2
    st.ev.clueSet = s16(l.clue.set); st.ev.clueRow = Number.isInteger(l.clue.row) ? l.clue.row : -1;
    st.ev.clueFireId = s16(l.clue.fireId); // @0x18a716
    st.ev.clueRevealed = l.clue.revealed.map((b) => (b === 1 ? 1 : 0)); // SetIsSearchClue(b == 1) @0x18a764
    startTimer(st, Boolean(l.timer.show), l.timer.limit, l.timer.id); // @0x18a7aa
    setCheckPointTimer(st, l.timer.cpMs, Boolean(l.timer.cpAbs), l.timer.cpId); // @0x18a7ea
    startTimer2(st, l.timer2.limit, l.timer2.id); // @0x18a81a
    if (Number.isInteger(l.fight)) st.ev.fight = { damage: l.fight & 0xff, countdown: st.ev.fight?.countdown ?? 0 }; // GS+0x2c1b0 @0x18a830
    st.ev.print.type = l.print.type & 0xff; st.ev.print.align = s16(l.print.align); // cGameInGameEvent::LoadData @0x13e840
    st.ev.print.inputMode = l.print.inputMode & 0xff; st.ev.print.autoTimer = l.print.autoTimer & 0xff;
  }
export function initEandDLanes(st) { // InitEandDGameData @0x18aa58, VM-owned legs (Unicorn R3)
    st.gstate.defLocked = false; st.gstate.loadNextMap = -1; st.gstate.p1c = -1; st.gstate.p1e = -1; // SetNewGame @0x14f0d8
    initTimer(st); initTimer2(st); // @0x18ab02/@0x18ab08
    st.ev.insightCandles = 0; // @0x18ab14
    if (st.ev.fight) st.ev.fight = { ...st.ev.fight, damage: 10 }; // InitSaveDGameData GS+0x2c1b0 = 10 @0x119d56
  }
export function takeLoadNextMap(st) { const v = st.ev.loadNextMapPending; st.ev.loadNextMapPending = false; return v; }
export function rop5TakeGoMainMenu(st) {
  const v = st.ev.goMainMenu === true;
  st.ev.goMainMenu = false;
  st.ev.goMainMenuOp = 0;
  return v;
}
export function rop5TakeGoWorldMap(st) {
  const v = st.ev.goWorldMap === true;
  st.ev.goWorldMap = false;
  return v;
}
export function rop5TakeGoTitle(st) {
  const v = st.ev.goTitle === true;
  st.ev.goTitle = false;
  return v;
}
// ---- wait release verbs (one per ROP5_VM_WAITS kind with a verb) ----
// Verbs only flip the polled state; the waiter releases at the next poll
// (same tick the host calls tick()). Idle verbs are silent no-ops except
// the narrowly validated answerChoice / notifyEffCutEnd.
export function advanceText(st) { st.ev.printAck = true; }
export function resolvePrintBox(st) { st.ev.printBox.done = 1; }
export function resolvePrintPopup(st) { st.ev.printPopup = false; st.ev.print.popupText = null; }
export function closePopup(st) { st.ev.popup = false; }
export function answerChoice(st, index) {
    // The engine routes the answer inside the select UI (RunEventScript);
    // the port releases the wait, publishes the answer, and leaves the
    // fire to P5-I (J-vm §6 + Seams).
    if (!st.ev.selectOpen) fail('choice-not-open');
    if (!Number.isInteger(index) || index < 0 || index >= st.ev.selectOptions.length) {
      fail(`bad-choice:${index}:of${st.ev.selectOptions.length}`);
    }
    const sel = st.ev.selectOptions[index];
    st.ev.selectOpen = false;
    etimerInit(st.ev.choiceTimer); // ETimerInit(0) on select close
    st.ev.select.answer = { index, branch: sel.value }; // [0x121]=index, fired = [0x114+i*4]
    st.events.push({
      op: 105, block: st.sc.block, at: st.sc.cursor, k: 'select-answer',
      index, value: sel.value, text: sel.text,
    });
  }
export function timeoutChoice(st) {
    // ETimerDraw expiry -> SetCloseMot -> RunEventScript([0xfc]) (K-scene
    // §5): the default branch fires with sel = -1. Same release, other arm.
    if (!st.ev.selectOpen) fail('choice-not-open');
    st.ev.selectOpen = false;
    etimerInit(st.ev.choiceTimer); // ETimerInit(0) on select timeout
    st.ev.select.answer = { index: -1, branch: st.ev.select.defaultBranch };
    st.events.push({
      op: 105, block: st.sc.block, at: st.sc.cursor, k: 'select-timeout',
      index: -1, branch: st.ev.select.defaultBranch,
    });
  }
export function resolveMonoFade(st) { st.ev.monoBusy = false; }
export function resolveMapName(st) { st.ev.mapName = false; }
export function resolveField(st) { st.ev.fieldBusy = false; }
export function resolveObj(st) { st.ev.objBusy = false; }
export function resolveCamera(st) { st.ev.cameraBusy = false; }
export function resolveWorldMap(st, mapNo = -1, second = -1) { // [P5-G06] @0x150e58 release
    st.ev.worldMapBusy = false;
    st.ev.worldMapSelection = Number.isInteger(mapNo) && mapNo >= 0
      ? { mapNo, second: Number.isInteger(second) ? second : -1 } : null;
    if (st.ev.worldMapSelection) st.gstate.loadNextMap = mapNo;
  }
export function worldMapSelectionOf(st) { return st.ev.worldMapSelection ? { ...st.ev.worldMapSelection } : null; }
export function resolveFadeState(st) {
    st.ev.fadeBusy = false;
    snapRoP5FadeLayer(st.ev, 0);
    snapRoP5FadeLayer(st.ev, 1);
  }
export function resolveBGEffect(st) { st.ev.bgBusy = false; }
export function resolveFocusLine(st) { st.ev.focusBusy = false; }
export function resolveEffect(st) {
    const rec = st.eng.threadOps.filter(
      (op) => op === 177 || op === 178 || op === 179 || op === 181,
    );
    for (const op of rec.length > 0 ? rec : [177, 178, 179, 181]) {
      st.ev.fxBusy[op] = false;
    }
  }
export function notifyEffCutEnd(st, slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
      fail(`effslot-oob:${slot}`);
    }
    // Release the busy token only; the native id table [ev+0x194+2s]
    // persists until DeleteEffSprite (op191) so later op190 can re-arm.
    st.ev.effSlots[slot] = null;
  }
export function resolveSubField(st) { st.ev.subfieldBusy = false; }
export function resolveInquiry(st) { st.ev.inquiryClosing = false; }
export function resolveVoice(st) { st.ev.voiceBusy = false; }
export function resolveCutIn(st) { st.ev.cutinBusy = false; }
export function resolveCloseup(st) { st.ev.closeupBusy = false; }
export function resolveNet(st) { st.eng.netFlag = true; }
export function resolveSwitch(st) { st.eng.netFlag = true; }
// Round N (P5-N): the chapter-1 parks (one verb per new kind, N-vm2.md §2).
// [p5-FA] H-EB1: the QTE park releases when the singleton proc ends
// (@0x11dedc). A caller that has driven the verdict machine through its
// terminal (`__Update_NormalQTE` @0x11e535: element returns 5 → the WIN leg,
// 6 → the LOSE leg) passes the RunEventScript id it fired so it is recorded
// (the park releases AND the loop runs the script); a caller with no verdict
// passes null — clears busy, fires nothing (the -1 sentinel @0x11e57c).
export function resolveQTE(st, firedScriptId = null) {
    st.ev.qteBusy = false;
    st.ev.qteActive = false; // terminal ExitQTE clears the native activity byte
    st.ev.qteFired = Number.isInteger(firedScriptId) && firedScriptId >= 0 ? firedScriptId : null;
  }
// [p5-S01] P5-C06: one release verb per minigame (the seven ::Proc polls
// are per-instance, so the releases split per game too). A caller that has
// driven the game's verdict through its terminal (the result word at each
// entry's resultField) passes the RunEventScript id: the park releases AND
// the id fires BAND-RELATIVE (b3=0 at all seven fireSites — see the
// registry). A bare call / negative id just releases (the native
// `cmp #0; blt` skips negatives at each fireSite).
export function resolveMinigame(st, op, resultId = null) {
    st.ev.minigameBusy[op] = false;
    if (Number.isInteger(resultId) && resultId >= 0) {
      runEventScript(st, i32(resultId), false);
    }
  }
export function resolveMinigameLockpick(st, resultId = null) { return resolveMinigame(st, 239, resultId); }
export function resolveMinigameJigsow(st, resultId = null) { return resolveMinigame(st, 240, resultId); }
export function resolveMinigameMontage(st, resultId = null) { return resolveMinigame(st, 241, resultId); }
export function resolveMinigameScratch(st, resultId = null) { return resolveMinigame(st, 242, resultId); }
export function resolveMinigameKeypad(st, resultId = null) { return resolveMinigame(st, 243, resultId); }
export function resolveMinigameRollNumberLock(st, resultId = null) { return resolveMinigame(st, 244, resultId); }
export function resolveMinigameDialLock(st, resultId = null) { return resolveMinigame(st, 245, resultId); }
export function resolveInquiryOpen(st) { st.ev.inquiryOpen = false; }
// [p5-S05] P5-C02 ExitInquiryAns @0x140c80: [ev+0x161]=0 @0x140c8a BEFORE
// RunEventScript(result,0,0,0) @0x140c94 (b3=0). A bare call (no-frame
// fallback / legacy) only releases; a result id fires band-relative. The
// -1 sentinel skips the fire inside runEventScript (@0x150ef6).
export function resolveInquiryAns(st, resultId = null) {
    st.ev.inquiryAns = false; // [0x161]
    if (Number.isInteger(resultId)) runEventScript(st, i32(resultId), false);
  }
// [p5-S05] A-01: ProcSubs returns done for state 10 (@0x1803e4-8) WITHOUT
// deleting form 0x22 — the verdict releases only the current question wait
// and the next op160 SetQuestion re-arms the same form. The ONLY close legs
// are EndSubs(false) @0x149b82-8e and the state-12 end (CloseSubs(-1)); the
// tick marks that explicit close with `close:true`.
export function resolveSubs(st, close = false) { st.ev.subsBusy = false; if (close) st.ev.subsOpen = false; }
// [p5-S05] A-02: state-9 AddSubsDamage([0x132]) writes the session meter
// (@0x140e0c-2e) before the ProcSubs gate reads [ev+0x182]; the host writes
// the post-damage value back so a later op161 subtracts from it.
export function setSubsMeter(st, n) { st.ev.subsMeter = n & 0xff; }
// [p5-S04] P5-C05 op161 ProcSubsDamage @0x140e5c is poll-driven; the verb
// snaps the 8-frame countdown to its last busy value for hosts that skip it.
export function resolveSubsDamage(st) { if (s8(st.ev.subsShake) > 1) st.ev.subsShake = 1; }
// [p5-S05] P5-C04 ExitInsight @0x140e80: [ev+0x184]=0 @0x140e8a BEFORE
// RunEventScript(id,0,0,0) @0x140e94 (b3=0). A bare call (no verdict id)
// only releases; a supplied script id fires band-relative.
export function resolveInsight(st, scriptId = null) {
    st.ev.insightBusy = false; // [0x184]
    if (Number.isInteger(scriptId)) runEventScript(st, i32(scriptId), false);
  }
// [p5-S04] P5-C05 op164 SetInsightState(7) writes the candle lane back:
// [ev+0x185] <- u16[form+0x3bc] @0x17d5b2 (strb.w r2,[r5,#0x185]).
export function setInsightCandles(st, n) { st.ev.insightCandles = n & 0xff; }
// [p5-S05] P5-C04 GameSwitch::SetSwitchEvent @0x11a038 invoked by a FORM leg
// (the insight S4 wrong arm @0x17d39c-a8), not a script op.
export function setFormSwitchEvent(st, id, value) { return st.gs.setSwitchEvent(i32(id), value); }
export function resolveBigGoal(st) { st.ev.goalBig = false; }
// [p5-FA] Task 4: `RunGameOverRetryScp(this, bool yes)` @0x142454 — the ONE
// leg that unparks op255. @0x142468 `strb #1,[ev+0x23c]` (the raw poll
// @0x1104ba byte), then @0x14246c `cbz` picks [ev+0x234] (RETRY, yes!=0) or
// [ev+0x238] (GIVE-UP, NO) and @0x14247a-7e `str r4,[sp]; bl #0x150ea4`
// RunEventScript(picked id) with b3=1 — ABSOLUTE, [0x20] is NEVER added
// ([p5-S01] P5-C18: r4=1 @0x142464; the old comment's "+ defOffset" was the
// lock-proxy misroute). Passing the already-picked id (the host's
// `roP5GameOverRetryTrace().script`, EB §6) fires exactly that. A bare call
// (no id) just releases — the give-up/retry decision is the HOST's (the popup
// answer), never an auto-win here.
export function resolveGameOverRetry(st, script = null) {
    st.ev.retryAnswer = 1; // [ev+0x23c] @0x142468
    const id = Number.isInteger(script) ? i32(script) : null;
    if (id !== null && id >= 0) {
      runEventScript(st, id, true); // @0x14247e, b3=1 ABSOLUTE
    }
  }
// [p5-FA] The game-over give-up the player CAN act on offline once the popup
// is up: YES -> retry checkpoint ([ev+0x234], re-fires a DIFFERENT block),
// NO -> give-up ([ev+0x238], the chapter-clear death path). The retry-YES
// network (0x1d) is host/server-gated; the NO give-up fire is local.
export function answerGameOverRetry(st, yes = false) {
    resolveGameOverRetry(st, yes ? st.ev.retryMsg[0] : st.ev.retryMsg[1]);
  }
export function resolvePopupTimeUp(st) { st.ev.timeUpAnswer = 1; }
// [p5-S02] P5-C42: `PopupTime_PopupCB` @0x13e50c — the SmallPopup answer
// (form 59, SetPopupTimeUp @0x142554) picks YES -> [ev+0x240] / NO ->
// [ev+0x244] (@0x13e51a/@0x13e520), fires it through RunEventScript
// @0x13e52c with b3=1 (ABSOLUTE — the stack arg 1 skips the [0x20] add
// @0x150f08), and only then writes the poll byte [ev+0x248]=1 @0x13e530
// (ProcPopupTimeUp @0x14259c). A -1 pick skips the fire (@0x150ef6) and
// still releases, exactly like the retry leg.
export function answerPopupTimeUp(st, yes = false) {
    // The native callback runs exactly once, only while the popup is open
    // (SetCallBack @0x175b20; no path invokes it idle or twice). Mirror the
    // validated-verbs contract (answerChoice @0x140520 leg): an answer with
    // no live op256 park fails closed instead of firing a stale id.
    if (!st.ev.timeUpArmed || st.ev.timeUpAnswer !== 0) fail('timeup-not-open');
    const id = yes ? st.ev.timeUpIds[0] : st.ev.timeUpIds[1];
    const sid = Number.isInteger(id) ? i32(id) : null;
    if (sid !== null && sid >= 0) runEventScript(st, sid, true); // @0x13e52c, b3=1 ABSOLUTE
    st.ev.timeUpAnswer = 1; // [ev+0x248] @0x13e530
    st.ev.timeUpArmed = false;
  }
// Round Q (P5-Q): Chapter 1-2 progression park release verbs
export function resolveFight(st) { st.ev.fightBusy = false; }
export function resolveInquiryDamage(st) { st.ev.inqDamageBusy = false; }
export function resolveDeadScreen(st) { st.ev.deadBusy = false; }
// [p5-BA] Jump the clue ramp to its clamp (the proc's own done outcome
// @0x17fb9c-a8: fade 50, state 3): used by hosts that skip the FX motion.
export function resolveClue(st) {
    // Fast-forward to the last BUSY value; the next poll takes the native
    // transition (state 1 -> clamp/state 3; state 2 -> ++acquired, fire iff
    // all slots, state 3) — so a skipped host still fires the re-fire id.
    if (st.ev.clueState === 1) st.ev.clueFade = 50;
    else if (st.ev.clueState === 2) st.ev.clueReveal = 10;
  }
// [p5-BA] Staff-roll release: the engine clears [ev+0x1f8] at @0x1497c6
// when the roll ends; resolveStaff mirrors that byte write.
export function resolveStaff(st) { st.ev.staffBusy = false; }
// [p5-CA] Flashlight release: the transition ends on the idle state on its
// own (the poll above); resolveFlashLight snaps it there for hosts that skip
// the ramp (the [ev+8] arm @0x1177c8-7d).
export function resolveFlashLight(st) {
    if (st.ev.flash) st.ev.flash = { ...st.ev.flash, state: st.ev.flash.state === 3 ? 1 : 0 };
  }
// [p5-CA] The published FADE STATE (`ProcFadeState` @0x13fec4, the seam
// scene.js documents as `vmFadeState`). Per draw layer (0 = ops 165/166/167,
// 1 = ops 168/169): null when idle, else {active, alpha 0..1, r, g, b} — the
// drawn level (@0x13ff3e-60: counter*100/limit for flag 2, its complement for
// flag 1). boot.js publishes this as `view.fade0`/`view.fade1`.
export function fadeLevel(st, f) {
    const covered = f.limit > 0
      ? Math.trunc((Math.min(f.counter, f.limit) * 100) / f.limit)
      : 100; // limit <= 0 -> fully faded (the @0x13fe64 snap-to-limit path)
    const level = f.flag === 2 ? covered : 100 - covered;
    return Math.max(0, Math.min(100, level));
  }
export function vmFadeState(st) { return Object.freeze({
    layer0: st.ev.fade[0]
      ? Object.freeze({ active: true, alpha: fadeLevel(st, st.ev.fade[0]) / 100, r: st.ev.fade[0].r, g: st.ev.fade[0].g, b: st.ev.fade[0].b })
      : null,
    layer1: st.ev.fade[1]
      ? Object.freeze({ active: true, alpha: fadeLevel(st, st.ev.fade[1]) / 100, r: st.ev.fade[1].r, g: st.ev.fade[1].g, b: st.ev.fade[1].b })
      : null,
  }); }
// [p5-HE]/[p5-S04] the published CLUE STATE (GameEvSpClue @0x17fa6a). The
// host paints the SET_25 strip from `drawClue()` now; this remains the raw
// lifecycle seam (state 0 idle / 1 ramping / 2 revealing / 3 shown / 4),
// the fade ramp, the row, the acquired/revealed flags and the re-fire id.
export function vmClueState(st) { return Object.freeze({
    state: st.ev.clueState, fade: st.ev.clueFade, row: st.ev.clueRow,
    active: st.ev.clueActive, slots: st.ev.clueSlots, acquired: st.ev.clueAcquired,
    sel: st.ev.clueSel, reveal: st.ev.clueReveal,
    revealed: Object.freeze([...st.ev.clueRevealed]), fireId: st.ev.clueFireId,
  }); }
// Skip input ([ev+8], set by the host's input layer; releases text/delay
// waits and suppresses SetDelay writes / voice, per the Proc* polls).
export function setSkip(st, v) { st.ev.skip = v !== false && v !== 0; }
// [p5-DA]/[p5-S04] the subs chain legs (poll @0x11039a -> ProcSubs @0x140e38
// -> GameEvSpSubs::ProcSubs @0x1803d0: state 0/10 = DONE). Host uses it to
// tell the op158 first-frame pass-through from the op160 answer hold; the
// meter/shake are the op161 damage bytes [ev+0x182]/[ev+0x183].
export function subsState(st) { return { open: st.ev.subsOpen, busy: st.ev.subsBusy, meter: st.ev.subsMeter, shake: st.ev.subsShake }; }
// [p5-S03] P5-C20: the DrawTimer @0x1511cc published surface (the seam
// scene.js documents for vmFadeState): `remainingMs` is the last
// DrawTimer-computed display value (checkpoint clamp included), `motion`
// is the +0x164 sprite {set, action} or null. GetTimerLimit @0x189768 =
// duration - accum remains derivable for the save lane.
export function vmTimerState(st) { return Object.freeze({
    main: Object.freeze({
      on: isTimerOnState(st, st.gstate.timer), // IsTimerOnState @0x150038
      show: st.gstate.timer.show, // [+0x180] IsTimerDraw @0x150082 source byte
      paused: st.gstate.timer.paused, // [+0x181]
      durationMs: st.gstate.timer.duration, // [+0x168]
      remainingMs: st.gstate.timer.remain,
      id: st.gstate.timer.id, // [+0x184]
      checkpoint: st.gstate.timer.cpMs === -1 ? null : Object.freeze({
        ms: st.gstate.timer.cpMs, id: st.gstate.timer.cpId, absolute: st.gstate.timer.cpAbs,
      }),
      motion: st.gstate.timer.motion ? Object.freeze({ ...st.gstate.timer.motion }) : null,
    }),
    lane2: Object.freeze({
      on: isTimerOnState(st, st.gstate.timer2), // IsTimerOnState2 @0x15046a
      paused: st.gstate.timer2.paused, // [+0x1b0]
      durationMs: st.gstate.timer2.duration, // [+0x198]
      remainingMs: st.gstate.timer2.remain,
      id: st.gstate.timer2.id, // [+0x1b4]
    }),
  }); }
export function vmInGameState(st) { return Object.freeze({
    mode: st.gstate.mode, qteActive: qteActiveNow(st), formSerial: st.gstate.formSerial, firstExecCount: st.gstate.firstExecCount,
  }); }
export function runOp236BigGoal(st, policy) {
    const idx = st.gs.getSwitchGoalIdx();
    if (st.gs.getSwitchGoalShown(idx) !== 0) {
      emit(st, { k: 'bigoal', idx, shown: true, armed: false, startBigGoal: false });
      return;
    }
    st.ev.goalBig = true;
    st.gs.setSwitchGoalShown(idx);
    const row = st.gs.getGoalRow(idx);
    const validRange = row.withinRange && (idx >= 0 || !applyRoP5Patch(policy, 'ROP5-B22', 'vm.op236IdxBounds', { idx }));
    const startShown = s16(row.startShown);
    const start = validRange && startShown + 1 !== 0;
    if (start) st.gs.startBigGoalIdx(startShown);
    emit(st, { k: 'bigoal', idx, startShown, shown: false, armed: true, startBigGoal: start });
  }

function gameCase3Op216(st, cmd) {
{ // GetSwitchEvent AND7 @0x11300d (dest s8@22, bank @5.0)
        const vals = [];
        for (let i = 0; i < 7; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          vals.push(v);
        }
        let r = 1;
        for (const v of vals) {
          if (v + 1 === 0) continue; // -1 skips @0x11302c
          r = st.gs.getSwitchEvent(v);
          if (r === 0) break;
        }
        writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 22)), s8(r));
        return;
      }
}

function gameCase3Op220(st, cmd) {
{ // CheckCursor-gated AND6 @0x1130ac (dest s8@22)
        const gate = (cmdU8(cmd, 4) & 1)
          ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) & 0xffff)
          : s16(argU16(cmd, 8));
        let r = st.gs.checkCursor(gate);
        if (r === 1) {
          r = 1;
          for (let i = 1; i < 7; i++) {
            const raw = argU16(cmd, 8 + i * 2);
            const v = (cmdU8(cmd, 4) & 1)
              ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
            if (v + 1 === 0) continue;
            r = st.gs.getSwitchEvent(v);
            if (r === 0) break;
          }
        }
        writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 22)), s8(r));
        return;
      }
}

function gameCase3Op221(st, cmd) {
{ // select-precheck AND4 @0x113123 (dest s8@20)
        const a = (cmdU8(cmd, 4) & 1)
          ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8)) & 0xffff
          : argU16(cmd, 8);
        const b = (cmdU8(cmd, 4) & 1)
          ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 10)) & 0xffff)
          : s16(argU16(cmd, 10));
        const pre = st.gs.getSelectPrecheck();
        let r = 0;
        if (pre.a === a && s8(pre.b) === b) { // ldrsb vs sxth @0x113164
          r = 1;
          for (let i = 2; i < 6; i++) {
            const raw = argU16(cmd, 8 + i * 2);
            const v = (cmdU8(cmd, 4) & 1)
              ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
            if (v + 1 === 0) continue;
            r = st.gs.getSwitchEvent(v);
            if (r === 0) break;
          }
        }
        writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 20)), s8(r));
        return;
      }
}

function gameCase3Op224(st, cmd) {
{ // CheckCursorAnyFire10 @0x1131e7 (may FireScript mid-pump)
        if (!st.gs.isItemCursorState()) return;
        const cur = s16(st.gs.getItemCursor());
        let match = false;
        for (let i = 0; i < 4; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          if (v + 1 !== 0 && v === cur) { match = true; break; }
        }
        if (!match) engineFireScript(st, 10); // stacked (pump busy) @0x113254
        return;
      }
}

function gameCase3Op225(st, cmd) {
{ // ReadMgrByte @0x113269: dest = {s8[mgr+0x2c1b0], sign}
        const v = st.gs.readMgrByte(0x2c1b0);
        writeVar(st, cmdArgBank(cmd, 0), s8(cmdU8(cmd, 8)), s8(v)); // sign @0x113290
        return;
      }
}

function gameCase3Op226(st, cmd) {
{ // GetSwitchExtra AND3 @0x112f6a (dest s8@14)
        let r = 1;
        for (let i = 0; i < 3; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          if (v + 1 === 0) continue;
          if (st.gs.getSwitchExtra(1, v) === 0) { r = 0; break; }
        }
        writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 14)), s8(r));
        return;
      }
}

function gameCase3Op227(st, cmd) {
{ // ReadObjByte @0x112fdf: dest = {guard+0x27, 0}
        const v = st.gs.getLoadingGuard();
        writeVar(st, cmdArgBank(cmd, 0), s8(cmdU8(cmd, 8)), v & 0xff, 0);
        return;
      }
}

function gameCase3Op228(st, cmd) {
{ // StartTimer @0x11329a: bool=(u16@8==1) (@0x1132d2 rsbs/adc),
        // ms = s16(u16@0xa)*1000 (smulbb @0x1132de), id = u32@0xc; @4/@5 indirect.
        const show = (resolveOperand(st, cmd, 0, 'i32') & 0xffff) === 1;
        const ms = resolveOperand(st, cmd, 1, 'i16') * 1000;
        const id = resolveOperand(st, cmd, 2, 'i32');
        startTimer(st, show, ms, id);
        emit(st, { k: 'timer', lane: 1, act: 'start', show, ms, id });
        return;
      }
}

function gameCase3Op229(st, cmd) {
{ // AddTimerTime @0x113302: (s8(u16@8), u16@0xa*1000)
        const a = resolveOperand(st, cmd, 0, 's8');
        const rawMs = Math.imul(resolveOperand(st, cmd, 1, 'i32') & 0xffff, 1000);
        const s = applyRoP5Patch(st.sessionPatchPolicy, 'ROP5-B22', 'vm.op229Delta32', { rawMs })
          ? rawMs
          : s16(rawMs);
        addTimerTime(st, a, s);
        emit(st, {
          k: 'timer', lane: 1, act: 'add', sign: a,
          deltaMs: a !== 0 ? s : -s, ms: st.gstate.timer.duration,
        });
        return;
      }
}

function gameCase3Op230(st, cmd) {
{ // SetCheckPointTimer(s16@8 RAW ms, bool=0, s16@0xa) @0x113344
        const ms = resolveOperand(st, cmd, 0, 'i16');
        const id = resolveOperand(st, cmd, 1, 'i16');
        setCheckPointTimer(st, ms, false, id);
        emit(st, { k: 'timer', lane: 1, act: 'checkpoint', ms, id, absolute: false });
        return;
      }
}

function gameCase3Op231(st, cmd) {
{ // SetCheckPointTimer(i32@8 ms, bool=1, i32@0xc) @0x113396
        const ms = resolveOperand(st, cmd, 0, 'i32');
        const id = resolveOperand(st, cmd, 1, 'i32');
        setCheckPointTimer(st, ms, true, id);
        emit(st, { k: 'timer', lane: 1, act: 'checkpoint', ms, id, absolute: true });
        return;
      }
}

function gameCase3Op232(st, _cmd) {
initTimer(st);
emit(st, { k: 'timer', lane: 1, act: 'init' });
return;
}

function gameCase3Op233(st, cmd) {
{ // StartTimer2(i32@8*1000, i32@0xc) @0x1133f6 (muls @0x113422)
        const ms = Math.imul(resolveOperand(st, cmd, 0, 'i32'), 1000);
        const id = resolveOperand(st, cmd, 1, 'i32');
        startTimer2(st, ms, id);
        emit(st, { k: 'timer', lane: 2, act: 'start', ms, id });
        return;
      }
}

function gameCase3Op234(st, _cmd) {
initTimer2(st);
emit(st, { k: 'timer', lane: 2, act: 'init' });
return;
}

function gameCase3Op236(st, _cmd) {
runOp236BigGoal(st, st.sessionPatchPolicy);
return;
}

function gameCase3Op235(st, cmd) {
  const { op } = cmd;
{ // SetSwitchGoalState @0x113452 (mode 1 for 235, 2 for 238):
        const mode = op === 235 ? 1 : 2;
        const idx = s16((cmdU8(cmd, 4) & 1)
          ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8))
          : cmdU16(cmd, 8));
        st.gs.setSwitchGoalState(idx, mode);
        const row = st.gs.getGoalRow(idx);
        if (!row.withinRange) return; // count <= idx @0x11349e
        if (st.gs.getSwitchNetGuard() !== 0) return; // [switch+0x27] @0x1134ac
        if (row.active !== 0) return; // s16[row+4] @0x1134ca
        if (s16(row.startShown) + 1 === 0) return; // @0x1134d2
        st.ev.skip = false;
        if (op === 238) {
          st.eng.netFlag = false; // strb 0, [eng+0x36d] @0x1134fe
          emit(st, { k: 'goal-net', idx, startShown: s16(row.startShown) });
        } else {
          st.ev.goalBig = true;
          st.gs.startBigGoalIdx(s16(row.startShown));
          emit(st, { k: 'bigoal', idx, startShown: s16(row.startShown), armed: true });
        }
        return;
      }
}

function gameCase3Op237(st, cmd) { // ShowAllLastSmallGoal @0x11381d -> @0x11a4d8 (sync)
  const { op } = cmd;
  const smallGoals = typeof st.gs.showAllLastSmallGoal === 'function' ? st.gs.showAllLastSmallGoal() : null;
  emit(st, { k: 'goal', name: opName(st, op), args: cmdArgs(st, cmd), smallGoals });
  return;
}

function gameCase3Op239(st, cmd) {
minigameCase(st, cmd);
return;
}

function gameCase3Op246(st, cmd) {
  const { op } = cmd;
{ // UseSpecificItem(int) tail @0x113724: u32@8, or the 32-bit var word when @4.0 (@0x113714)
        const v = (cmdU8(cmd, 4) & 1)
          ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8))
          : cmdU32(cmd, 8);
        st.gs.useSpecificItem(v | 0);
        emit(st, { k: 'item', name: opName(st, op), args: cmdArgs(st, cmd) });
        return;
      }
}

function gameCase3Op248(st, cmd) {
  const { op } = cmd;
  st.ev.goMainMenu = true; // SetGoMainMenu @0x13f4bc -> [ev+0xe8]
  st.ev.goMainMenuOp = op;
  emit(st, { k: 'scene', name: opName(st, op), args: cmdArgs(st, cmd) });
  return;
}

function gameCase3Op249(st, cmd) {
emit(st, { k: 'sprite-pre', args: cmdArgs(st, cmd) });
return;
}

function gameCase3Op250(st, cmd) {
{ // SetSubField(1,map,sub,flag) @0x11382d (barrier wait)
        const map = resolveOperand(st, cmd, 0, 'i16');
        const sub = resolveOperand(st, cmd, 1, 'i16');
        const flag = resolveOperand(st, cmd, 2, 'i16');
        st.ev.printBox.show = 0; // ShowPrintWindow(0,0) @0x11385c
        st.ev.subfieldBusy = true;
        const old = st.gstate.curMap; st.gstate.p1c = s16(sub); st.gstate.curMap = s16(map); st.gstate.loadNextMap = old; st.gstate.p1e = s16(flag); // SetSubField show @0x14f194-0x14f19c
        emit(st, { k: 'subfield', show: true, map, sub, flag });
        return;
      }
}

function gameCase3Op251(st, _cmd) {
st.ev.subfieldBusy = true;
if (st.gstate.loadNextMap !== -1) st.gstate.curMap = st.gstate.loadNextMap;
st.gstate.loadNextMap = -1;
st.gstate.p1e = -1;
emit(st, { k: 'subfield', show: false });
return;
}

function gameCase3Op252(st, cmd) {
runOp252TutorialSwitch(cmd, st.gs, (...args) => readVar(st, ...args), (...args) => emit(st, ...args), (...args) => opName(st, ...args), (...args) => cmdArgs(st, ...args));
return;
}

function gameCase3Op253(st, cmd) { // EnableTutorialIcon @0x1138cc ->
  // @0x10daa0(uid, enable, tutorialId): enable = (s16@12 == 1) (the
  // sub/rsb/adc ==1 idiom @0x1138fa-904), tutorialId = sxtb(u16@10).
  const { op } = cmd;
  const args = cmdArgs(st, cmd);
  emit(st, { k: 'tutorial', name: opName(st, op), enable: s16(args[2]) === 1, tutorialId: s8(args[1]), args });
  return;
}

function gameCase3Op254(st, cmd) { // SetScrollLock @0x113914 -> @0x10daba:
  // sxth args @8/@10/@12; locked = (s16@8 != 0) (@0x195a18: r1==0 clears
  // the lock rect, else mode 1/2/3 maps to 2/4/6).
  const { op } = cmd;
  const args = cmdArgs(st, cmd);
  emit(st, { k: 'tutorial', name: opName(st, op), locked: s16(args[0]) !== 0, args });
  return;
}

function gameCase3Op255(st, cmd) {
{ // SetGameOverRetryPop @0x113955 -> @0x1423bc:
        // [ev+0x234]=u32@8, [ev+0x238]=u32@12, [ev+0x23c]=0 (the park byte;
        // poll @0x1104ba reads it raw — nonzero answers, host side).
        const a = qg32(st, cmd, 8);
        const b = qg32(st, cmd, 12);
        st.ev.retryMsg = [a, b];
        st.ev.retryAnswer = 0;
        emit(st, { k: 'gameover-retry', a, b });
        return;
      }
}

function gameCase3Op256(st, cmd) {
{ // SetPopupTimeUp @0x113987 -> @0x142554:
        // [ev+0x240]=u32@8, [ev+0x244]=u32@12, [ev+0x248]=0 (poll @0x1104c2
        // -> @0x14259c reads [0x248] raw).
        const a = qg32(st, cmd, 8);
        const b = qg32(st, cmd, 12);
        st.ev.timeUpIds = [a, b];
        st.ev.timeUpAnswer = 0;
        st.ev.timeUpArmed = true; // the form-59 callback is now pending (once)
        emit(st, { k: 'popup-timeup', a, b });
        return;
      }
}

function gameCase3Op257(st, cmd) { // SetCurrentFieldObservable @0x1139b8 ->
  // @0x10db7c: observable = (i32@8 == 1) (==1 idiom @0x1139d6-dc; the
  // field byte [field+0x5c] stores the inverse, @0x10db9c-0xa0).
  const { op } = cmd;
  const args = cmdArgs(st, cmd);
  emit(st, { k: 'scene', name: opName(st, op), observable: i32(args[0]) === 1, args });
  return;
}

function gameCase3Op259(st, cmd) { // GetSwitchExtra (network-staged) @0x113a74
  const gate = (off) => (cmdU8(cmd, 4) & 1)
    ? readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
    : cmdU32(cmd, off);
  const a = gate(8);
  const b = gate(12);
  const kind = s8(a);
  const idx = s16(b);
  const dest = cmdU8(cmd, 16);
  if (st.gs.getSwitchExtra(kind, idx) > 0) return; // already fetched: sync advance @0x113aac-b0
  st.eng.netFlag = false; // [eng+0x36d]=0 @0x113ab8
  st.eng.netExtra = Object.freeze({ a: i32(a), b: i32(b), dest }); // [eng+0x370/+0x374/+0x378] @0x113aca-d2
  emit(st, { k: 'network', req: 0x60, args: cmdArgs(st, cmd), extraKind: kind, extraIdx: idx, dest: s8(dest) }); // StartNetwork(0x60) @0x113b24-28
}

function gameCase3Op258(st, cmd) {
{ // [p5-S07] Present @0x1139ec: clears [0x36d] (@0x113a0a),
        // installs cGameScript::GameScript_NetCB @0x10fc79 (GOT 0x2b4920), copies
        // u32@8 (direct or var) as `itemIndex=%d` (@0x113a26 / @0x27a5b5), and
        // sends the CONSTANT req 0x4c (@0x113a6a).
        st.eng.netFlag = false; // @0x113a0c strb 0,[r3,#0x36d]
        const args = cmdArgs(st, cmd);
        emit(st, { k: 'network', req: 0x4c, args, itemIndex: args[0] | 0 }); // u32@8 -> `itemIndex=%d` (@0x113a26)
        return;
      }
}

const RUN_GAME_CASE3_HANDLERS = Object.freeze({
  216: gameCase3Op216,
  220: gameCase3Op220,
  221: gameCase3Op221,
  224: gameCase3Op224,
  225: gameCase3Op225,
  226: gameCase3Op226,
  227: gameCase3Op227,
  228: gameCase3Op228,
  229: gameCase3Op229,
  230: gameCase3Op230,
  231: gameCase3Op231,
  232: gameCase3Op232,
  233: gameCase3Op233,
  234: gameCase3Op234,
  236: gameCase3Op236,
  235: gameCase3Op235,
  238: gameCase3Op235,
  237: gameCase3Op237,
  239: gameCase3Op239,
  240: gameCase3Op239,
  241: gameCase3Op239,
  242: gameCase3Op239,
  243: gameCase3Op239,
  244: gameCase3Op239,
  245: gameCase3Op239,
  246: gameCase3Op246,
  248: gameCase3Op248,
  249: gameCase3Op249,
  250: gameCase3Op250,
  251: gameCase3Op251,
  252: gameCase3Op252,
  253: gameCase3Op253,
  254: gameCase3Op254,
  255: gameCase3Op255,
  256: gameCase3Op256,
  257: gameCase3Op257,
  258: gameCase3Op258,
  259: gameCase3Op259,
});

const SINGLE_QUERY_HANDLERS = Object.freeze({
  217: (gs, arg) => gs.getSwitchClearChapter(arg),
  211: (gs, arg) => (gs.getMainCharacter() === arg ? 1 : 0), // ==1 idiom @0x112eba
  218: (gs, arg) => (gs.getSwitchCollData(0, arg) > 0 ? 1 : 0),
  219: (gs, arg) => gs.checkCursor(arg),
  222: (gs, arg) => (gs.isHaveItemIdx(arg) !== 0 ? 1 : 0),
  223: (gs, arg) => (gs.getSwitchExtra(0, arg) > 0 ? 1 : 0),
});

const SINGLE_QUERY_OPS = new Set([211, 212, 213, 214, 215, 217, 218, 219, 222, 223]);

function gameSingleQuery(st, cmd) {
  // Shared single-query case @0x112e57 (arg = @4.0?var[u32@8]:u16@8,
  // dest bank[s8@10] = {sxtb(result), sign}).
  const { op } = cmd;
  const arg = (cmdU8(cmd, 4) & 1)
    ? s16(readVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) & 0xffff)
    : s16(argU16(cmd, 8));
  const handler = SINGLE_QUERY_HANDLERS[op];
  const r = handler ? handler(st.gs, arg) : st.gs.getSwitchCollData(op - 212, arg);
  writeVar(st, (cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 10)), s8(r));
}

export function runGameCase3(st, cmd) {
  if (SINGLE_QUERY_OPS.has(cmd.op)) {
    gameSingleQuery(st, cmd);
    return;
  }
  const handler = RUN_GAME_CASE3_HANDLERS[cmd.op];
  if (handler) {
    handler(st, cmd);
    return;
  }
  fail(`unknown-opcode:${cmd.op}:${opName(st, cmd.op)}:${where(st)}`);
}

// ---- thread-op polls (tbh @0x11013e arm of RunOneTickImpl; J-vm §4) ----
// Each returns done (nonzero in the engine). Sync ops recorded in a group
// hit the tbh default (01f2 → return 1 @0x110522): done immediately.
function pollPrint(st) { // ProcPrint @0x13e9b4 (ops 65/66)
  if (st.ev.skip) return true;
  if (!st.ev.printAck) return false;
  st.ev.printTyping = false; // ack consumed on done @0x13e9c8
  st.ev.printAck = false;
  return true;
}

function pollPrintBox(st) { // ProcPrintBox @0x14729c (op 69)
  if (st.ev.printBox.show === 0) {
    if (st.ev.printBox.done === 0) { st.ev.printBox.done = 1; return false; }
    return true; // (+ engine-UI bl 0x147238, no script-visible effect)
  }
  if (st.ev.print.type === 2) return true;
  return st.ev.printBox.done !== 0;
}

function pollNetFlag(st) { // tbh 01c6: the [eng+0x36d] network byte
  return st.eng.netFlag;
}

function pollNet119(st) { // tbh 01c9: netFlag + clear [state+0x11] (ops 119/121)
  if (!st.eng.netFlag) return false;
  st.gstate.netState11 = 0;
  return true;
}

function pollFxBusy(st, op) { // ProcEffect_* @0x11f218/280/25e/23c
  return !st.ev.fxBusy[op];
}

function pollDelayFrames(st) { // ProcDelay @0x13e9d8: n parks n+1 polls (op 125)
  if (st.ev.skip) { st.ev.delayFrames = -1; return true; }
  st.ev.delayFrames -= 1;
  return st.ev.delayFrames < 0;
}

function pollDelayMs(st, _op, nowMs) { // ProcDelayMilliSecond @0x13f568 (op 126)
  if (st.ev.skip) { st.ev.delayMs = 0n; return true; }
  if ((BigInt(nowMs) - st.ev.delayMsStart) >= st.ev.delayMs) {
    st.ev.delayMs = 0n;
    return true;
  }
  return false;
}

function pollFlash247(st) {
  // [p5-CA] op247 flashlight: poll @0x110478 -> `bl #0x10d4ba` ProcFlashLight
  // -> `b.w #0x117355` ProcForScriptEvent: done on the idle Dummy state
  // (0/1); the transition (2/3) steps the radius ramp (@0x1177ac/+0x1177d8
  // +/-10/frame), snap-to-idle while [ev+8] (skip). field.js is the model.
  if (!st.ev.flash || roP5FlashPollDone(st.ev.flash)) return true;
  st.ev.flash = stepRoP5FlashLight(st.ev.flash, { eventFlag8: st.ev.skip ? 1 : 0 });
  return roP5FlashPollDone(st.ev.flash);
}

function pollQte(st) {
  // ProcQTE @0x140018 -> Update @0x11dedc, inside the manager Run; @0x11035e
  // hands its r0 straight to the join @0x1104e2. [p5-S13] the host singleton
  // answers 1 (done) / 0 (busy) itself; a bare unit session keeps the flag.
  const r = st.gs.procQte?.();
  if (r === 0 || r === 1) return r === 1;
  return !st.ev.qteBusy;
}

function pollFight148(st) {
  // [p5-AA] Z-H3: @0x110366 -> `ProcFightDamage` CODE @0x140a90, one
  // countdown step per frame (@0x140a94-9c). At expiry: damage > 0 ->
  // done, no fail branch (@0x140aba bgt -> @0x140adc); damage == 0 ->
  // RunEventScript(s32[ev+0x140]) unless the -1 sentinel (@0x140ac0
  // `adds r0,r1,#1; beq`) then ExitFight — minigame.js
  // `stepRoP5Fight` is the byte model.
  if (!st.ev.fightBusy) return true;
  const r = stepRoP5Fight(st.ev.fight ?? { damage: 0, countdown: 0 }, st.ev.fightFailScript);
  st.ev.fight = { damage: r.st.damage, countdown: r.st.countdown };
  if (!r.done) return false;
  st.ev.fightBusy = false;
  if (r.exitFight) st.ev.fightGate = false; // ExitFight @0x140a8c
  if (r.fired !== null) {
    // [p5-S01] P5-C18: ProcFightDamage @0x140ac6 passes b3=0 — ADD
    // [0x20] whether the [0x24] write lock is set or not.
    runEventScript(st, r.fired, false);
  }
  return true;
}

function pollSubs(st) {
  // @0x11039a: subs form 0x22 exists? film/answer proc @0x1803d0 : done.
  // [p5-S04] op162 shares this thunk: its success leg arms subsBusy (the
  // state-12 end motion) and clears it when the form closes.
  return st.ev.subsOpen ? !st.ev.subsBusy : true;
}

function pollSubsDamage161(st) {
  // [p5-S04] P5-C05 ProcSubsDamage @0x140e5c (tbh @0x1103a2): [0x183] -1
  // per poll, done when sxtb([0x183]) <= 0 (the install frame + 7 busy
  // polls; done on the 8th).
  st.ev.subsShake = (st.ev.subsShake - 1) & 0xff;
  return s8(st.ev.subsShake) <= 0;
}

const POLL_SPECIAL_HANDLERS = Object.freeze({
  65: pollPrint, 66: pollPrint,
  69: pollPrintBox,
  71: (st) => !st.ev.printPopup, // ^1 @0x11038c
  154: (st) => !st.ev.inquiryClosing,
  83: pollNetFlag, 208: pollNetFlag, 258: pollNetFlag, 259: pollNetFlag,
  117: pollNetFlag, 118: pollNetFlag, 210: pollNetFlag,
  119: pollNet119, 121: pollNet119,
  109: (st) => !st.ev.popup && st.eng.netFlag, // ProcShowPopup AND [0x36d] @0x110314
  110: (st) => !st.ev.popup && st.eng.netFlag,
  111: (st) => !st.ev.popup && st.eng.netFlag,
  112: (st) => !st.ev.popup && st.eng.netFlag,
  125: pollDelayFrames,
  126: pollDelayMs,
  127: (st) => pollObjEvent127(st),
  128: (st) => pollObjEvent127(st),
  129: (st) => pollObjEvent127(st),
  177: pollFxBusy, 178: pollFxBusy, 179: pollFxBusy, 181: pollFxBusy,
  195: (st) => st.ev.effSlots.every((s) => s === null), // ProcEffDelay
  247: pollFlash247,
  140: pollQte, 141: pollQte, 142: pollQte, 143: pollQte, 145: pollQte, 146: pollQte,
  148: pollFight148,
  // [p5-S01] P5-C06: tbh @0x11044e-72 -> per-game ::Proc (all seven bodies
  // identical: done iff the instance word is 0) — handled by range below.
  158: pollSubs, 159: pollSubs, 160: pollSubs, 162: pollSubs,
  161: pollSubsDamage161,
  238: (st) => !st.ev.goalBig && st.eng.netFlag, // @0x11043c: +[0x36d]
  255: (st) => st.ev.retryAnswer !== 0, // @0x1104ba: [ev+0x23c] raw
  256: (st) => st.ev.timeUpAnswer !== 0, // @0x1104c2: [ev+0x248] raw
  // [p5-BA]/[p5-S04] GameEvSpClue::ProcClue @0x17fb78 (tbh arm @0x110392 ->
  // @0x140dd4) is shared by op155 (state-1 ramp) and op156 (state-2 reveal).
  155: (st) => procClue(st),
  156: (st) => procClue(st),
});

const POLL_BUSY_FLAGS = Object.freeze({
  72: 'monoBusy', 73: 'monoBusy', 74: 'monoBusy', // ProcMonoFade
  79: 'mapName', // @0x147b18
  84: 'fieldBusy', 85: 'fieldBusy', 86: 'fieldBusy', // procEvent @0x10d2f4
  87: 'fieldBusy', 89: 'fieldBusy', 94: 'fieldBusy',
  90: 'cameraBusy', 91: 'cameraBusy', // ProcCameraFocus
  77: 'worldMapBusy', // [P5-G06] world-map selection
  99: 'voiceBusy', // ProcEventVoiceSound
  105: 'selectOpen', // [0x120]^1 @0x140650
  113: 'popup', 204: 'popup', // ProcShowPopup @0x110324
  170: 'bgBusy', 174: 'bgBusy', 175: 'bgBusy', // ProcBGEffect
  183: 'bgBusy', 184: 'bgBusy', 185: 'bgBusy',
  171: 'focusBusy', // ProcEffect_FocusLine
  196: 'staffBusy', // [p5-BA] op196 StartStaff poll @0x11041c
  201: 'closeupBusy', // ProcCloseup
  250: 'subfieldBusy', // barrier (wipe in pollWaiter)
  251: 'subfieldBusy', // ProcHideSubField
  150: 'inquiryOpen', // @0x11036e: [ev+0x15f]^1
  152: 'inquiryAns', // @0x110376: [ev+0x161]^1
  153: 'inqDamageBusy', // @0x11037e: [ev+0x162]^1
  163: 'insightBusy', 164: 'insightBusy', // @0x1103aa: [ev+0x184]^1
  186: 'deadBusy', // @0x1103d0: [ev+0x215]^1
  235: 'goalBig', 236: 'goalBig', // @0x110434: [ev+0xcd]^1 (@0x13fccc)
});

export function pollThreadOp(st, op, nowMs) {
  const special = POLL_SPECIAL_HANDLERS[op];
  if (special) return special(st, op, nowMs);
  if (op >= 165 && op <= 169) {
    return stepRoP5FadePoll(st.ev, op >= 168 ? 1 : 0);
  }
  if (op >= 197 && op <= 200) return !st.ev.cutinBusy; // ProcCutIn
  if (op >= 239 && op <= 245) return !st.ev.minigameBusy[op]; // per-game ::Proc
  const flag = POLL_BUSY_FLAGS[op];
  if (flag) return !st.ev[flag];
  return true; // tbh default 01f2 @0x110522
}

// ---- wait kinds (for waits(); mirrors ROP5_VM_WAITS) ----
function buildWaitKindMap() {
  const map = new Map();
  const add = (ops, kind) => { for (const op of ops) map.set(op, kind); };
  const addRange = (lo, hi, kind) => { for (let op = lo; op <= hi; op += 1) map.set(op, kind); };
  add([65, 66], 'text');
  add([69], 'printbox');
  add([71], 'printpopup');
  addRange(72, 74, 'mono');
  add([79], 'mapname');
  add([83, 119, 121, 208, 258, 259], 'network');
  addRange(84, 87, 'field');
  add([89, 94], 'field');
  add([90, 91], 'camera');
  add([77], 'worldmap'); // [P5-G06] SetWorldMap form park
  add([99], 'voice');
  add([105], 'choice');
  addRange(109, 113, 'popup');
  add([204], 'popup');
  add([117, 118, 210], 'switch');
  add([125], 'delay-frames');
  add([126], 'delay-ms');
  addRange(127, 129, 'obj');
  add([154], 'inquiry');
  add([155, 156], 'clue'); // [p5-BA]/[p5-S04] ProcClue @0x110392
  addRange(165, 169, 'fadestate');
  add([170, 174, 175, 183, 184, 185], 'bgeffect');
  add([171], 'focusline');
  add([177, 178, 179, 181], 'effect');
  add([195], 'effdelay');
  addRange(197, 200, 'cutin');
  add([201], 'closeup');
  add([196], 'staff'); // [p5-BA] StartStaff park @0x11041c
  add([247], 'flashlight'); // [p5-CA] ActivateFlashLight proc @0x110478
  add([250, 251], 'subfield');
  return map;
}

const WAIT_KIND_BY_OP = buildWaitKindMap();

export function waitKindOf(op) {
  const direct = WAIT_KIND_BY_OP.get(op);
  if (direct) return direct;
  // Round N (P5-N) & Round Q (P5-Q) kinds (extracted helper).
  const rn = rop5WaitKindRoundN(op);
  if (rn !== null) return rn;
  // [p5-S01] P5-C06: per-game minigame parks (registry waitKinds).
  const mg = rop5MinigameForOp(op);
  return mg ? mg.waitKind : null;
}

export function buildSessionApi(st) {
  return {
    tick: (...args) => tick(st, ...args),
    fireBlock: (...args) => fireBlock(st, ...args),
    runEventScript: (...args) => runEventScript(st, ...args),
    pendingBlock: (...args) => pendingBlock(st, ...args),
    enableQueue: (...args) => enableQueue(st, ...args),
    takeEvents: (...args) => takeEvents(st, ...args),
    waits: (...args) => waits(st, ...args),
    state: (...args) => state(st, ...args),
    advanceText: (...args) => advanceText(st, ...args),
    resolvePrintBox: (...args) => resolvePrintBox(st, ...args),
    resolvePrintPopup: (...args) => resolvePrintPopup(st, ...args),
    closePopup: (...args) => closePopup(st, ...args),
    answerChoice: (...args) => answerChoice(st, ...args),
    timeoutChoice: (...args) => timeoutChoice(st, ...args),
    resolveMonoFade: (...args) => resolveMonoFade(st, ...args),
    resolveMapName: (...args) => resolveMapName(st, ...args),
    resolveField: (...args) => resolveField(st, ...args),
    resolveObj: (...args) => resolveObj(st, ...args),
    resolveCamera: (...args) => resolveCamera(st, ...args),
    resolveWorldMap: (...args) => resolveWorldMap(st, ...args),
    worldMapSelectionOf: (...args) => worldMapSelectionOf(st, ...args),
    resolveFadeState: (...args) => resolveFadeState(st, ...args),
    resolveBGEffect: (...args) => resolveBGEffect(st, ...args),
    resolveFocusLine: (...args) => resolveFocusLine(st, ...args),
    resolveEffect: (...args) => resolveEffect(st, ...args),
    notifyEffCutEnd: (...args) => notifyEffCutEnd(st, ...args),
    resolveSubField: (...args) => resolveSubField(st, ...args),
    resolveInquiry: (...args) => resolveInquiry(st, ...args),
    resolveVoice: (...args) => resolveVoice(st, ...args),
    resolveCutIn: (...args) => resolveCutIn(st, ...args),
    resolveCloseup: (...args) => resolveCloseup(st, ...args),
    resolveNet: (...args) => resolveNet(st, ...args),
    resolveSwitch: (...args) => resolveSwitch(st, ...args),
    resolveQTE: (...args) => resolveQTE(st, ...args),
    resolveMinigameLockpick: (...args) => resolveMinigameLockpick(st, ...args),
    resolveMinigameJigsow: (...args) => resolveMinigameJigsow(st, ...args),
    resolveMinigameMontage: (...args) => resolveMinigameMontage(st, ...args),
    resolveMinigameScratch: (...args) => resolveMinigameScratch(st, ...args),
    resolveMinigameKeypad: (...args) => resolveMinigameKeypad(st, ...args),
    resolveMinigameRollNumberLock: (...args) => resolveMinigameRollNumberLock(st, ...args),
    resolveMinigameDialLock: (...args) => resolveMinigameDialLock(st, ...args),
    resolveInquiryOpen: (...args) => resolveInquiryOpen(st, ...args),
    resolveInquiryAns: (...args) => resolveInquiryAns(st, ...args),
    inquiryTimerPause: (...args) => inquiryTimerPause(st, ...args),
    inquiryTimerExpired: (...args) => inquiryTimerExpired(st, ...args),
    inquiryTimerState: (...args) => inquiryTimerState(st, ...args),
    inquiryClosed: (...args) => inquiryClosed(st, ...args),
    choiceTimerPause: (...args) => choiceTimerPause(st, ...args),
    choiceTimerAdd: (...args) => choiceTimerAdd(st, ...args),
    choiceTimerExpired: (...args) => choiceTimerExpired(st, ...args),
    choiceTimerState: (...args) => choiceTimerState(st, ...args),
    resolveSubs: (...args) => resolveSubs(st, ...args),
    resolveSubsDamage: (...args) => resolveSubsDamage(st, ...args),
    setSubsMeter: (...args) => setSubsMeter(st, ...args),
    resolveInsight: (...args) => resolveInsight(st, ...args),
    setInsightCandles: (...args) => setInsightCandles(st, ...args),
    setFormSwitchEvent: (...args) => setFormSwitchEvent(st, ...args),
    resolveBigGoal: (...args) => resolveBigGoal(st, ...args),
    resolveGameOverRetry: (...args) => resolveGameOverRetry(st, ...args),
    answerGameOverRetry: (...args) => answerGameOverRetry(st, ...args),
    resolvePopupTimeUp: (...args) => resolvePopupTimeUp(st, ...args),
    answerPopupTimeUp: (...args) => answerPopupTimeUp(st, ...args),
    resolveFight: (...args) => resolveFight(st, ...args),
    resolveInquiryDamage: (...args) => resolveInquiryDamage(st, ...args),
    resolveDeadScreen: (...args) => resolveDeadScreen(st, ...args),
    resolveClue: (...args) => resolveClue(st, ...args),
    resolveStaff: (...args) => resolveStaff(st, ...args),
    resolveFlashLight: (...args) => resolveFlashLight(st, ...args),
    setSkip: (...args) => setSkip(st, ...args),
    subsState: (...args) => subsState(st, ...args),
    vmPrintState: (...args) => vmPrintState(st, ...args),
    vmChoiceState: (...args) => vmChoiceState(st, ...args),
    vmCharSlots: (...args) => vmCharSlots(st, ...args),
    clearCharSlot: (slot) => {
      if (Number.isInteger(slot) && slot >= 0 && slot < st.ev.charSlots.length) {
        resetCharSlot(st, slot);
      }
    },
    vmRunnerState: (...args) => vmRunnerState(st, ...args),
    vmFadeState: (...args) => vmFadeState(st, ...args),
    vmClueState: (...args) => vmClueState(st, ...args),
    vmTimerState: (...args) => vmTimerState(st, ...args),
    vmInGameState: (...args) => vmInGameState(st, ...args),
    setInGameState: (...args) => setInGameState(st, ...args),
    setEndingReplay: (v) => { st.gstate.endingReplay = v ? 1 : 0; }, // [state+0x2f] @0x1517f0
    drawClue: (...args) => drawClue(st, ...args),
    drawTimers: (...args) => drawTimers(st, ...args),
    pauseAllTimers: (...args) => pauseAllTimers(st, ...args),
    resumeAllTimers: (...args) => resumeAllTimers(st, ...args),
    readVar: (...args) => readVar(st, ...args),
    loadScvars: (...args) => loadScvars(st, ...args),
    defOffsetState: (...args) => defOffsetState(st, ...args),
    loadDefOffset: (...args) => loadDefOffset(st, ...args),
    realRunNewGameState: (...args) => realRunNewGameState(st, ...args),
    mapState: (...args) => mapState(st, ...args),
    eandDLanes: (...args) => eandDLanes(st, ...args),
    loadEandDLanes: (...args) => loadEandDLanes(st, ...args),
    initEandDLanes: (...args) => initEandDLanes(st, ...args),
    takeLoadNextMap: (...args) => takeLoadNextMap(st, ...args),
    takeGoMainMenu: (...args) => rop5TakeGoMainMenu(st, ...args),
    goMainMenuOpOf: () => st.ev.goMainMenuOp ?? 0,
    takeGoWorldMap: (...args) => rop5TakeGoWorldMap(st, ...args),
    takeGoTitle: (...args) => rop5TakeGoTitle(st, ...args),
    setDefScriptOffset: (...args) => setDefScriptOffset(st, ...args),
    gameState: st.gs,
  };
}

