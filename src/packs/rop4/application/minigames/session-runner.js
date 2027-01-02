// @ts-check
// RoP4 minigame host — standalone puzzle-logic module (no VM dependency).
//
// Spec: `.analysis/rop4/spec-minigames/census.md` §6 (launch/verdict contract,
//   block puzzle, QteSession) + `families.md` §6 (DoorBlock/Lock/Synchro/
//   MicroScope/KeyPad sessions).
//
// Launch/verdict contract (binary-verified, opposite of the recon labels):
//   op34 (0x22) width 4: [gameIdx @ev+0xd6][strTok @ev+0xd7][winEvt @ev+0xd8][loseEvt @ev+0xd9]
//   d8 = WIN, d9 = LOSE. `MiniGame::Result` 0xafc1c latches exactly once
//   ([this+0xe]) and forwards the bool unchanged to `FinishMiniGame` 0x89810,
//   which dispatches `CheckAndDoEvent(ev, trigger 0xFF, bool ? ev+0xf5 : ev+0xf6)`
//   where ev+0xf5 <- d8, ev+0xf6 <- d9. Verdicts write NO bank.
//
// This module models each family as a data-in session object with per-family
// touch injectors and FSM states. `resolve(bool)` fires exactly once and
// writes no bank (there is no bank object anywhere in this file by design).
// The VM integration (op34 launch, CheckAndDoEvent re-entry) is a later job:
// see VM_INTEGRATION_NOTE at the bottom of this file.
//
// Native SFX cues (`.analysis/rop4/spec-minigames/README.md` mapping) are
// journaled per session through `_playSfx` / exposed by `drainSfx()` and the
// `setSfxSink` seam: 0x66a (1642) block/door/dial move, 0x67d (1661) cursor
// and turn, 0x673 (1651) success, 0x67c (1660) fail, 0x662 (1634) puzzle
// fail, 0x66d (1645) unlock, 0x68c (1676) shutter, 0x680+d pad digits,
// 0x68b/0x68a '*'/'#', 0x656 (1622) reject. One native `SoundMgr::PlaySound`
// = one journal entry.

import { Mem } from '../../domain/minigames/memory.js';
import {
  initialize as keypadInitialize,
  keyProc as keypadKeyProc,
  inputChar as keypadInputChar,
  touch as keypadTouch,
} from '../../domain/minigames/keypad.js';

export const VERDICT_TRIGGER = 0xff; // CheckAndDoEvent trigger -1 (mvn r1,#0)

/** @type {any} */
export const BLOCK_BUDGETS = { 0: 20, 1: 10 }; // 0xaea34-0xaea48

// Fixed door pattern 0xae9a4-0xae9b8: pairs (0,1),(1,0),(2,1).
export const DOOR_FIXED_PAIRS = [
  [0, 1],
  [1, 0],
  [2, 1],
];
export const DOOR_FIXED_PATTERN = [0, 1, 1, 0, 2, 1];

// MicroScope pattern table 0xe6c7c: 3 variants x 4B (stride 4, copy len 4).
export const MICROSCOPE_VARIANTS = [
  { bytes: [8, 3, 6, 3], cellCode: 5 },
  { bytes: [9, 8, 5, 6], cellCode: 6 },
  { bytes: [2, 3, 1, 5], cellCode: 7 },
];

// KeyPad switch-pad fixed answers 0xe6d28/0xe6d30/0xe6d38 (binary-verified).
export const KEYPAD_SWITCH_ANSWERS = ['8363', '9856', '2315'];

// ---------------------------------------------------------------------------
// Win predicate: BlockPuzzleCheckResult 0xaca7c.
// Triple (b[i],b[i+3],b[i+6]) == (3i+1,3i+2,3i+3) for i=0,1,2; the 9th cell
// (offset 8, b[8]) is NEVER loaded: the per-cell `cmp r4,#9 / beq success`
// shortcut (0xacae8) fires once b[6]==7 verifies (the last column's first
// cell, 3*2+1=7, and b[6]+2==9), so b[8]==9 is short-circuited away.
// Reads 8/9 cells (the port's `i < 2` third-cell skip is the faithful shape).
// ---------------------------------------------------------------------------
/**
 * @param {any} cells9
 * @returns {any}
 */
export function blockPuzzleSolved(cells9) {
  for (let i = 0; i < 3; i += 1) {
    if (cells9[i] !== 3 * i + 1) return false;
    if (cells9[i + 3] !== 3 * i + 2) return false;
    if (i < 2 && cells9[i + 6] !== 3 * i + 3) return false; // offset 8 never read
  }
  return true;
}

// ---------------------------------------------------------------------------
// Touch band map, block puzzle 0xb21f0 (VERIFIED immediates, ported exactly).
// y-press vs oy: >oy+0x13->2, >oy-0x2c->1, >oy-0x6b->0 (lowest edge degenerate).
// x-press vs ox: >ox+0x20->2, >ox-0x1f->1, >ox-0x5e->0 (likewise degenerate).
//
// DELIBERATELY UNFITTED: tile-centre bytes coincide numerically with these
// band edges, so a naive centre sits ON a boundary; no rounding rule is baked
// in. Tests drive `moveTile(a, b)` directly, past this helper.
// ---------------------------------------------------------------------------
/**
 * @param {any} py
 * @param {any} oy
 * @returns {any}
 */
export function bandMapY(py, oy) {
  if (py > oy + 0x13) return 2;
  if (py > oy - 0x2c) return 1;
  return 0;
}

/**
 * @param {any} px
 * @param {any} ox
 * @returns {any}
 */
export function bandMapX(px, ox) {
  if (px > ox + 0x20) return 2;
  if (px > ox - 0x1f) return 1;
  return 0;
}

// ---------------------------------------------------------------------------
// Base session: launch fields, lifecycle byte (0->1->2 mirroring ev+0xf4),
// exactly-once resolve latch ([this+0xe] analogue), dispatch record.
// No bank object exists here; resolve() CANNOT write one.
// ---------------------------------------------------------------------------
export class MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx, prompt = null, winEvt, loseEvt }) {
    if (!Number.isInteger(gameIdx) || gameIdx < 0 || gameIdx > 10) {
      throw new RangeError(`gameIdx out of range 0..10: ${gameIdx}`);
    }
    this.gameIdx = gameIdx;
    this.prompt = prompt;
    this.winEvt = winEvt;
    this.loseEvt = loseEvt;
    this.lifecycle = 0; // ev+0xf4 mirror: 0 pre-construct, 1 live, 2 freed
    this.finished = false; // +0xd analogue
    this._latched = false; // +0xe one-shot latch analogue
    this.resolveCount = 0;
    /** @type {any} */
    this.dispatches = []; // sampled TRANSITION records (cf. the RoP3-op96 trap:
    // the verdict is latched then destroyed then dispatched — sample the
    // transition, never post-hoc)
    /** @type {any} */
    this.savedRecord = null; // Synchro save stays separate; never set by resolve
    // SFX seam (native `SoundMgr::PlaySound 0xc9574` minigame cues). One
    // native play = one journal entry (the reader is the native play, not a
    // state cell); an optional sink receives each cue live for the host to
    // feed the pack-4 audio host. Never touched by `resolve`.
    /** @type {any} */
    this.sfxLog = [];
    this.sfxSink = null;
  }

  /** Record one native minigame SFX cue (`soundId` is the full id, e.g.
   *  0x66a = 1642). `when` names the event arm. */
  /**
   * @param {any} soundId
   * @param {any} when
   * @returns {any}
   */
  _playSfx(soundId, when) {
    const cue = Object.freeze({ gameIdx: this.gameIdx, soundId, when });
    this.sfxLog.push(cue);
    try { this.sfxSink?.(soundId, when); } catch { /* expected: sink is best-effort */ }
    return soundId;
  }

  /** Wire the live sfx sink (function or null); returns the session. */
  /**
   * @param {any} fn
   * @returns {any}
   */
  setSfxSink(fn) {
    if (fn !== null && fn !== undefined && typeof fn !== 'function') {
      throw new TypeError('minigame session: sfx sink must be a function or null');
    }
    this.sfxSink = fn ?? null;
    return this;
  }

  /** Drain the queued native SFX cues (host integration seam). */
  drainSfx() {
    const out = this.sfxLog;
    this.sfxLog = [];
    return out;
  }

  /**
   * @param {any} bool
   * @returns {any}
   */
  _fire(bool) {
    if (this._latched) return null; // bxne lr: latched verdict returns silently
    this._latched = true;
    this.resolveCount += 1;
    this.finished = true;
    this.lifecycle = 2;
    const dispatch = {
      trigger: VERDICT_TRIGGER,
      event: bool ? this.winEvt : this.loseEvt,
      bool,
    };
    this.dispatches.push(dispatch);
    return dispatch;
  }

  // resolve(bool) -> exactly-once latch -> dispatch. Writes no bank.
  /**
   * @param {any} bool
   * @returns {any}
   */
  resolve(bool) {
    return this._fire(bool === true);
  }

  // finish(bool) — the ENGINE-side commit arm (GameData::DrawTimer expiry
  // arms call `FinishMiniGame(false)` directly at 0x928d4/0x92924, before
  // stopScript; P4-D `clock-expiry-forces-minigame-lose`). Same
  // exactly-once latch as resolve, but the name is the contract the
  // timer lane (H1/timer4) feeds: a pending session that times out LOSES
  // (finish(false) dispatches d9) even for display-only families with no
  // in-game verdict path (MicroScope). The VM commit tail
  // (`resolveMinigame(bool)`) samples the latched dispatch — never a
  // second bool (FinishMiniGame takes none, MiniGame::Result 0xafc1c
  // latches it).
  /**
   * @param {any} bool
   * @returns {any}
   */
  finish(bool) {
    return this._fire(bool === true);
  }
}

// op34 factory: launchMinigame({ gameIdx: 0..10, prompt, winEvt: d8, loseEvt: d9 }).
/**
 * @param {any} arg0
 * @returns {any}
 */
export function launchMinigame({ gameIdx, prompt = null, winEvt, loseEvt, data = {} }) {
  switch (gameIdx) {
    case 0:
    case 1:
      return new BlockPuzzleSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    case 2:
    case 3:
      return new MicroScopeSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    case 4:
      return new DoorBlockSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    case 5:
    case 6:
      return new SynchroSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    case 7:
    case 8:
    case 9:
      return new KeyPadSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    case 10:
      return new LockSession({ gameIdx, prompt, winEvt, loseEvt, ...data });
    default:
      throw new RangeError(`gameIdx out of range 0..10: ${gameIdx}`);
  }
}

// ---------------------------------------------------------------------------
// Block puzzle (slots 0/1). Board addressing: cell = +0xe9 + 3*X + Y; gap
// +0xf2 <-> y-band (r1), +0xf3 <-> x-band (r2). moveTile(a, b) slides the
// pressed line toward the gap; invalid presses (neither axis shared) are
// ignored and consume no move. FSM (+0xe8): 0 boot -> 1 play -> 2 won /
// 3 lost -> 4 reset. Lose: moves(+0xf8)<=0 -> one last check ->
// solved=>won-anim else FSM3 + Result(0) + sfx 0x662; win: FSM2 + Result(1).
// ---------------------------------------------------------------------------
export class BlockPuzzleSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx, prompt = null, winEvt, loseEvt, row, moves: movesOverride }) {
    super({ gameIdx, prompt, winEvt, loseEvt });
    if (!Array.isArray(row) || row.length !== 9) {
      throw new TypeError('BlockPuzzleSession requires data.row: 9 bytes (one pattern-table row)');
    }
    this.board = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // +0xe9..+0xf1
    for (let ip = 0; ip < 3; ip += 1) {
      for (let k = 0; k < 3; k += 1) {
        this.board[ip + 3 * k] = row[3 * ip + k];
      }
    }
    const gap = this.board.indexOf(0);
    if (gap < 0) throw new TypeError('BlockPuzzleSession row must contain the gap (0)');
    this.moves = movesOverride ?? BLOCK_BUDGETS[gameIdx]; // +0xf8
    this.inputLock = false; // +0xf9 gate
    this.fsm = 0; // +0xe8
    this.wonFlag = null; // +0xfa analogue (1 win / 0 lose)
    this.lifecycle = 1;
    this.fsm = 1;
  }

  gapA() {
    return Math.floor(this.board.indexOf(0) / 3); // +0xf2 <-> r1 (y-band)
  }

  gapB() {
    return this.board.indexOf(0) % 3; // +0xf3 <-> r2 (x-band)
  }

  // Touch entry 0xb21f0: press gated by Touch_IsReleaseState; bands feed
  // MoveTile directly. Exposed for device-pass fitting; tests bypass it.
  /**
   * @param {any} px
   * @param {any} py
   * @param {any} ox
   * @param {any} oy
   * @returns {any}
   */
  injectTouch(px, py, ox, oy) {
    return this.moveTile(bandMapY(py, oy), bandMapX(px, ox));
  }

  // MoveTile 0xad5e8: +0xf2<->r1(a), +0xf3<->r2(b); gated on FSM==1, +0xf9==0.
  // Off-axis presses are ignored (bne return); non-adjacent presses (|d|>1)
  // are ignored too (`rsb; cmp #1; bgt return` on both axes) — single
  // adjacent swap only, gap moves to the pressed tile. Moves (+0xf8)
  // decrement saturates at 0 (subgt/strbgt). sfx 0x66a (1642) emitted through
  // the sfx seam on every accepted slide.
  /**
   * @param {any} a
   * @param {any} b
   * @returns {any}
   */
  moveTile(a, b) {
    if (this._latched || this.fsm !== 1 || this.inputLock) return false;
    if (a < 0 || a > 2 || b < 0 || b > 2) return false;
    const ga = this.gapA();
    const gb = this.gapB();
    if (a === ga && b === gb) return false; // pressed the gap itself
    if (a !== ga && b !== gb) return false; // off-axis press: no slide
    if (Math.abs(a - ga) + Math.abs(b - gb) !== 1) return false; // not adjacent
    const gi = gb + 3 * ga;
    const pi = b + 3 * a;
    this.board[gi] = this.board[pi];
    this.board[pi] = 0; // gap moves to (a, b)
    if (this.moves > 0) this.moves -= 1;
    this._playSfx(0x66a, 'move'); // native block move SFX 1642 (0x66a)
    this.processTick(); // play-check (Process case 1) + verdict (cases 2/3)
    return true;
  }

  // BlockPuzzleProcess 0xb00b4 FSM: 0 boot->1 play; 1: moves>0 -> solved?
  // FSM2 : moves<=0 -> one last check -> solved? FSM2 : FSM3; 2: won
  // (+0xd=1, Result(idx,1) + sfx 0x673); 3: lost (+0xd=1, Result(idx,0) +
  // sfx 0x662); 4: reset->0. Verdict fires via the one-shot latch.
  processTick() {
    if (this._latched) return;
    if (this.fsm === 1) {
      if (blockPuzzleSolved(this.board)) {
        this.fsm = 2; // won-anim, +0xfa=1
        this.wonFlag = 1;
        this._playSfx(0x673, 'win'); // native success SFX 1651 (0x673 0xb0154)
        this.resolve(true); // Result(idx,1) + sfx 0x673
      } else if (this.moves <= 0) {
        // one last check already failed above -> lost
        this.fsm = 3; // +0xfa=0
        this.wonFlag = 0;
        this._playSfx(0x662, 'lose'); // native fail SFX 1634 (0x662 0xb0198)
        this.resolve(false); // Result(idx,0) + sfx 0x662
      }
    }
  }

  isSolved() {
    return blockPuzzleSolved(this.board);
  }
}

// ---------------------------------------------------------------------------
// DoorBlock (gameIdx 4). pattern[6] const, window[3]{type,orient} (random on
// device; data-in here), cursor, remaining=2, fsm 0 boot/1 play/2 submit-
// check/3 open-anim/4 reject-anim/5 WIN (+6 DEAD — no writer sets FSM 6, so
// the Result(0) arm 0xafe08 is unreachable; modelled as throwing).
// Win = all blocks consumed in order with (type,orient) matching the fixed
// pairs; resolve(true) fires once. There is NO loss path.
// ---------------------------------------------------------------------------
export class DoorBlockSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx = 4, prompt = null, winEvt, loseEvt, window } = {}) {
    super({ gameIdx, prompt, winEvt, loseEvt });
    this.pattern = [...DOOR_FIXED_PATTERN];
    // window: 3x {type 0..2, orient 0..1}; random by design on device.
    this.window = window
      ? window.map((/** @type {any} */ w) => ({ ...w }))
      : [
          { type: 0, orient: 0 },
          { type: 0, orient: 0 },
          { type: 0, orient: 0 },
        ];
    this.cursor = 0; // 0xae970
    this.remaining = 2; // 0xae974
    this.fsm = 0; // 0xae97c -> play
    this.rejectPhase = 0;
    this.progress = 0; // blocks consumed in order
    this.lifecycle = 1;
    this.fsm = 1;
  }

  // DoorBlockKeyProc 0xad2bc: 0x800|4 next, 0x2000|8 prev (wrap),
  // 0x8000 flip -> DoorBlockChange (orient = 1-v, clamped), 0x1000|0x10 submit.
  injectCursorNext() {
    if (this._latched || this.fsm !== 1) return false;
    this.cursor = (this.cursor + 1) % 3;
    this._playSfx(0x67d, 'cursor'); // native cursor SFX 1661 (0x67d 0xad360)
    return true;
  }

  injectCursorPrev() {
    if (this._latched || this.fsm !== 1) return false;
    this.cursor = (this.cursor + 2) % 3;
    this._playSfx(0x67d, 'cursor'); // native cursor SFX 1661 (0x67d 0xad360)
    return true;
  }

  injectFlip() {
    if (this._latched || this.fsm !== 1) return false;
    const w = this.window[this.cursor];
    const v = 1 - w.orient;
    w.orient = v < 0 ? 0 : v; // rsbs + movlo clamp 0xacce8-0xaccf0
    this._playSfx(0x68c, 'flip'); // native shutter SFX 1676 (0x68c 0xad380/0xacf54)
    return true;
  }

  injectSubmit() {
    if (this._latched || this.fsm !== 1) return false;
    this.fsm = 2; // submit-check, tails to shared CheckResult 0xac8fc
    const [wantType, wantOrient] = DOOR_FIXED_PAIRS[this.progress];
    const w = this.window[this.cursor];
    if (w.type === wantType && w.orient === wantOrient) {
      this.progress += 1;
      if (this.progress >= 3) {
        this.fsm = 5; // WIN: [+0xd]=1, Result(4,1) + sfx 0x66d
        this._playSfx(0x66d, 'win'); // native success SFX 1645 (0x66d 0xaff30)
        this.resolve(true);
      } else {
        this.fsm = 3; // open-anim (SetBlockIdx 0xac7dc), back to play
        this._playSfx(0x66a, 'open'); // native open-anim SFX 1642 (0x66a 0xafeb8)
        this.fsm = 1;
      }
    } else {
      this.fsm = 4; // reject-anim, sfx 0x656, back to FSM1
      this._playSfx(0x656, 'reject'); // native reject SFX 1622 (0x656 0xafef0)
      this.rejectPhase += 1;
      this.fsm = 1;
    }
    return true;
  }

  // Touch 0xb2080: four disjoint rects inject 0x800/0x2000/0x1000/0x8000
  // into KeyProc (tails 0xb2584/0xb2594/0xb25a4/0xb218e). Exact inequalities
  // ported without rounding; rect geometry is data-in for the device pass.
  // region: 'next' | 'prev' | 'submit' | 'flip'.
  /**
   * @param {any} region
   * @returns {any}
   */
  injectTouchRegion(region) {
    switch (region) {
      case 'next':
        return this.injectCursorNext();
      case 'prev':
        return this.injectCursorPrev();
      case 'submit':
        return this.injectSubmit();
      case 'flip':
        return this.injectFlip();
      default:
        return false;
    }
  }

  // FSM6 / Result(0) arm 0xafe08: DEAD — no `mov r3,#6` writer exists.
  // Calling this is a spec violation, not a game path.
  tryEnterFsm6() {
    throw new Error('DoorBlock FSM6 is dead code: no writer sets FSM 6 (Result(0) arm unreachable)');
  }
}

// ---------------------------------------------------------------------------
// Lock dial (gameIdx 10). groups[{dir,d1,d2}] parsed per LockSetPassword
// 0xae1f4 (count = strlen/3 -> +0x1a0; stride-3; letter raw; digits -0x30).
// Decoding 0xaccfc: 'L'=0x4c / 'R'=0x52 branches (else deactivate);
// tens via x10; last group -> FSM 2. Input 0xad0a4: 0x800 digit+1 wrap,
// 0x2000 digit-1 wrap, 0x4000 L-turn / 0x10000 R-turn (guard +0x2d0).
// WIN FSM2 -> Result(1) + sfx 0x66d. LOSE FSM3 -> Result(0) is DEAD (only
// init-0 / case0->1 / decode->2 writers; modelled as throwing).
// Decoy `r99l99r99` (lowercase) matches neither branch -> zero matchable
// groups; the session can never resolve true and routes via the 25/25 pair.
// ---------------------------------------------------------------------------
/**
 * @param {any} str
 * @returns {any}
 */
export function parseLockPassword(str) {
  const groups = [];
  for (let i = 0; i + 2 < str.length; i += 3) {
    const letter = str[i];
    const d1 = str.charCodeAt(i + 1) - 0x30;
    const d2 = str.charCodeAt(i + 2) - 0x30;
    const dir = letter === 'L' || letter === 'R' ? letter : null; // lowercase: no branch
    groups.push({ dir, d1, d2, raw: letter });
  }
  return groups;
}

export class LockSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx = 10, prompt = null, winEvt, loseEvt, password } = {}) {
    super({ gameIdx, prompt, winEvt, loseEvt });
    if (typeof password !== 'string' || password.length % 3 !== 0 || password.length === 0) {
      throw new TypeError('LockSession requires data.password (strlen 9, e.g. R14L33R22)');
    }
    this.groups = parseLockPassword(password); // +0x1a1+i*3
    this.groupCount = this.groups.length; // +0x1a0
    this.groupIdx = 0;
    this.wheelDigit = 0; // ones wheel 0..9
    this.accTens = 0; // tens accumulator (x10 path); test drives it directly
    this.turnAnim = false; // +0x2d0 guard analogue
    this.dirOk = false; // +0x2d3 analogue
    this.fsm = 0; // +0x198 -> play
    this.lifecycle = 1;
    this.fsm = 1;
  }

  injectDigitUp() {
    if (this._latched || this.fsm !== 1 || this.turnAnim) return false;
    this.wheelDigit = (this.wheelDigit + 1) % 10; // sfx 0x66a
    this._playSfx(0x66a, 'digit'); // native dial SFX 1642 (0x66a 0xad108)
    return true;
  }

  injectDigitDown() {
    if (this._latched || this.fsm !== 1 || this.turnAnim) return false;
    this.wheelDigit = (this.wheelDigit + 9) % 10; // sfx 0x66a
    this._playSfx(0x66a, 'digit'); // native dial SFX 1642 (0x66a 0xad1e0)
    return true;
  }

  // Test hook for the tens accumulator (x10 mul path); device sets it via play.
  /**
   * @param {any} n
   * @returns {any}
   */
  setAccTens(n) {
    if (!Number.isInteger(n) || n < 0 || n > 9) throw new RangeError('tens 0..9');
    this.accTens = n;
  }

  /**
   * @param {any} intent
   * @returns {any}
   */
  _turn(intent) {
    if (this._latched || this.fsm !== 1 || this.turnAnim) return false;
    const g = this.groups[this.groupIdx];
    if (!g) return false;
    this.dirOk = g.dir !== null && g.dir === intent; // +0x2d3 = (letter==intent)
    if (!this.dirOk) {
      this._playSfx(0x67d, 'turn-reject'); // native turn SFX 1661 (0x67d 0xad17c/0xad248)
      return true; // wrong direction: no advance (sfx 0x67d)
    }
    // LockDecoding 0xaccfc semantics: tens = acc/10 vs d1, ones = wheel vs d2.
    if (this.accTens === g.d1 && this.wheelDigit === g.d2) {
      this.groupIdx += 1;
      if (this.groupIdx >= this.groupCount) {
        this.fsm = 2; // WIN: Result(10,1) + sfx 0x66d
        this._playSfx(0x66d, 'win'); // native success SFX 1645 (0x66d 0xafcb8)
        this.resolve(true);
      }
    }
    return true;
  }

  injectTurnL() {
    return this._turn('L');
  }

  injectTurnR() {
    return this._turn('R');
  }

  // Touch 0xb1d9c: dial rects -> same 4 keys. region: 'up'|'down'|'L'|'R'.
  /**
   * @param {any} region
   * @returns {any}
   */
  injectTouchRegion(region) {
    switch (region) {
      case 'up':
        return this.injectDigitUp();
      case 'down':
        return this.injectDigitDown();
      case 'L':
        return this.injectTurnL();
      case 'R':
        return this.injectTurnR();
      default:
        return false;
    }
  }

  // FSM3 / Result(0) 0xafc90: DEAD — no writer sets FSM 3.
  tryEnterFsm3() {
    throw new Error('Lock FSM3 is dead code: no writer sets FSM 3 (Result(0) arm unreachable)');
  }
}

// ---------------------------------------------------------------------------
// Synchro (gameIdx 5 cap-3 / 6 cap-5+record). Init: seq len 3 -> +0x6b,
// lives 5 -> +0xb8, gauge idle -10001, answer/entered 30B memset -1.
// Digits UM_Rand(1,9) with adjacent-equal re-roll. KeyProc 0xad938 digit
// keys (sfx 0x680+n); touch 0xb1f44 3x3 bands, FSM2 only — band fit left
// UNFITTED (digit-tile centres not decoded; device pass). WIN (live gate
// gctx+0xa!=0): rounds cap -> Result(1) -> d8. LOSE FSM4 -> Result(0) -> d9.
// saveRecord() is SEPARATE (save block [gd+0x1840]+0x25..0x38,
// FS_SaveMiniGame 0x8de30, popup ids 0x55/0x56/0x57) and never called by
// resolve. Exact save-field roles ADOPTED from recon (partially resolved).
// ---------------------------------------------------------------------------
/** @type {any} */
export const SYNCHRO_ROUND_CAPS = { 5: 3, 6: 5 };
export const SYNCHRO_RECORD_ROUNDS = 15; // 0xf compare 0xb023c

export class SynchroSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx, prompt = null, winEvt, loseEvt, answer, live = true } = {}) {
    super({ gameIdx, prompt, winEvt, loseEvt });
    if (gameIdx !== 5 && gameIdx !== 6) throw new RangeError('SynchroSession gameIdx is 5 or 6');
    this.live = live; // gctx+0xa != 0 analogue
    // answer: data-in digit sequence (device: CreateNumber UM_Rand(1,9)).
    this.answer = answer ? [...answer] : [];
    /** @type {any} */
    this.entered = [];
    this.len = 3; // +0x6b
    this.roundsCompleted = 0;
    this.lives = 5; // +0xb8
    this.gauge = -10001; // +0x8c idle
    this.fsm = 0;
    this.saveCalled = false;
    this.lifecycle = 1;
    this.fsm = 2; // input phase (tests start here; show-phase pacing omitted)
  }

  // injectDigit(1..9): key bits + touch 3x3 bands, FSM2 only.
  /**
   * @param {any} d
   * @returns {any}
   */
  injectDigit(d) {
    if (this._latched || this.fsm !== 2) return false;
    if (!Number.isInteger(d) || d < 1 || d > 9) return false;
    this.entered.push(d); // sfx 0x680+n, gauge mode 3
    this._playSfx(0x680 + d, 'digit'); // native pad-digit SFX 1664+d (0x680+d 0xad9a8)
    const i = this.entered.length - 1;
    if (this.entered[i] !== this.answer[i]) {
      // wrong prefix -> miss: lives-- ; 0 -> FSM4
      this.lives -= 1;
      this.entered = [];
      if (this.lives <= 0) {
        this.fsm = 4;
        this._playSfx(0x67c, 'lose'); // native fail SFX 1660 (0x67c 0xb0740)
        if (this.live) this.resolve(false);
      }
      return true;
    }
    if (this.entered.length >= this.len) {
      // full-length match -> rounds++, len += (rounds<=9 ? 1 : 2), NewGame
      this.roundsCompleted += 1;
      this.entered = [];
      this.len += this.roundsCompleted <= 9 ? 1 : 2;
      const cap = SYNCHRO_ROUND_CAPS[this.gameIdx];
      if (this.live && this.roundsCompleted >= cap) {
        this._playSfx(0x673, 'win'); // native success SFX 1651 (0x673 0xad030 family)
        this.resolve(true);
      }
    }
    return true;
  }

  // Record branch (slot6, preview/record mode): explicit save call only.
  saveRecord() {
    this.saveCalled = true;
    this.savedRecord = {
      saveBlock: '[gd+0x1840]+0x25..0x38',
      rounds: this.roundsCompleted,
      popupIds: [0x55, 0x56, 0x57],
    };
    return this.savedRecord;
  }
}

// ---------------------------------------------------------------------------
// MicroScope (gameIdx 2/3) — display-only; NO in-game verdict. Variant chain
// via GetSwitchEvent(800/801/802) -> variant 0/1/2; cell code = 5+variant;
// 4-byte pattern copy; scroll clamp [0, w-200]; strip 500x240 at
// (ox-100,oy-100); overlay SPR 2179 reticle. MicroScopeKeyProc 0xaceb4:
// 0x1000 advance — the limit is 2 for idx 2 and 3 for idx 3 (0xacfdc-
// 0xacfe0: `cmp r3,#2 beq` keeps r3=2, `moveq r3,#3 / movne r3,#0`);
// focus(+0x2dc) >= limit makes the next OK press RESET the viewer
// (state +0x2e2, focus +0x2dc and pattern index +0x2e3 all zero, NO sfx,
// 0xacff4-0xacffc) — the card cycles, it does not dead-end. Under the
// limit: focus+1, pattern-index+1, state+1, sfx 0x673 (0xad008-0xad044).
// 0x800/0x2000 pan +/-0x28 with sfx 0x68c (1676), and ONLY in states 2/3
// (0xad048 `sub r2,r2,#0x28` arm). MicroScopeProcess is `bx lr`: there is
// deliberately NO resolve method (MiniGame::Result has no caller here); the
// native end is the scenario clock's FinishMiniGame(false) — see
// `finish(false)` on the base class (H1/timer4 contract).
// closeWithoutVerdict() is kept as the port's no-dispatch host close, but it
// has NO native counterpart (P4-D): the only native MicroScope exit is the
// clock arming d9.
// ---------------------------------------------------------------------------
export class MicroScopeSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx, prompt = null, winEvt, loseEvt, variant = 0 } = {}) {
    if (gameIdx !== 2 && gameIdx !== 3) throw new RangeError('MicroScopeSession gameIdx is 2 or 3');
    super({ gameIdx, prompt, winEvt, loseEvt });
    this.variant = variant; // switch 800/801/802 chain
    this.pattern = [...MICROSCOPE_VARIANTS[variant].bytes]; // 4B copy -> +0x2ed
    this.cellCode = 5 + variant; // +0x2df
    this.focus = 0; // +0x2dc advance position
    this.focusLimit = gameIdx === 2 ? 2 : 3; // 0xacfd4-0xacfe0 (idx 2: limit 2)
    this.state = 1; // +0x2e2 viewer state (init 1; advance +1; reset 0)
    this.patternIdx = 0; // +0x2e3 pattern index (advance +1, reset 0)
    this.scrollX = 0; // +0x2e8
    this.lifecycle = 1;
    // NOTE: no resolve method is defined below — display-only by construction.
  }

  resolve() {
    throw new Error("MicroScope has no verdict: the native end is the clock arming FinishMiniGame(false) -> d9 (finish(false)); closeWithoutVerdict() is the port's no-dispatch host close");
  }

  injectAdvance() {
    if (this.finished) return false;
    if (this.focus >= this.focusLimit) {
      // 0xacff4-0xacffc: at the limit the next 0x1000 press RESETS the
      // viewer (state 0, focus 0, pattern index 0) with NO sfx — the card
      // cycles. The port used to dead-end here.
      this.focus = 0;
      this.state = 0;
      this.patternIdx = 0;
      return true;
    }
    this.focus += 1;
    this.patternIdx += 1;
    this.state += 1;
    this._playSfx(0x673, 'advance'); // native advance SFX 1651 (0x673 0xad008+)
    return true;
  }

  /**
   * @param {any} dir
   * @returns {any}
   */
  _pan(dir) {
    if (this.finished) return false;
    if (this.state !== 2 && this.state !== 3) return false; // pans only in states 2/3 0xad048
    this.scrollX += dir * 0x28;
    this._playSfx(0x68c, 'pan'); // native pan SFX 1676 (0x68c 0xad050)
    return true;
  }

  injectPanLeft() {
    return this._pan(-1);
  }

  injectPanRight() {
    return this._pan(1);
  }

  // Host-side end (scenario clock / op22 wait analogue): closes the session
  // WITHOUT dispatching d8/d9. Returns a no-verdict record. NO native
  // counterpart (P4-D): the clock ends this family by arming d9 — see
  // `finish(false)` on the base class.
  closeWithoutVerdict() {
    if (this.finished) return null;
    this.finished = true;
    this.lifecycle = 2;
    return { verdict: null, dispatched: null };
  }
}

// ---------------------------------------------------------------------------
// KeyPad (gameIdx 7/8/9) — modes 0/1 backed by `keypad.js` (0xacb44/0xad3ec/0xb1e14).
// Verdict mapping (binary-verified arms): WIN -> d8, LOSE -> d9.
// ---------------------------------------------------------------------------
/** @type {any} */
export const KEYPAD_UNKNOWNS = [];

/** @type {any} */
const KEYPAD_SYMBOL_CODES = Object.freeze({ '*': 0xb, '#': 0xc });

/**
 * @param {any} input
 * @returns {any}
 */
function resolveKeypadBit(input) {
  if (input === null || input === undefined) return null;
  if (typeof input === 'object') {
    if ('bit' in input) return resolveKeypadBit(input.bit);
    if ('code' in input) return resolveKeypadBit(input.code);
    if ('key' in input) return resolveKeypadBit(input.key);
    return null;
  }
  if (typeof input === 'number') {
    if (KeyPadSession.KEY_BITS.includes(input)) return input;
    const idx = KeyPadSession.BIT_CODES.indexOf(input);
    return idx >= 0 ? KeyPadSession.KEY_BITS[idx] : null;
  }
  if (typeof input === 'string' && input.length === 1) {
    let code = KEYPAD_SYMBOL_CODES[input] ?? -1;
    if (code < 0 && input >= '0' && input <= '9') code = Number(input);
    const idx = KeyPadSession.BIT_CODES.indexOf(code);
    return idx >= 0 ? KeyPadSession.KEY_BITS[idx] : null;
  }
  return null;
}

export class KeyPadSession extends MinigameSession {
  /**
   * @param {any} arg0
   */
  constructor({ gameIdx, prompt = null, winEvt, loseEvt, answer = null } = {}) {
    if (gameIdx !== 7 && gameIdx !== 8 && gameIdx !== 9) {
      throw new RangeError('KeyPadSession gameIdx is 7, 8 or 9');
    }
    super({ gameIdx, prompt, winEvt, loseEvt });
    // KeyPadInitialize 0xae3d8: idx 8/9 -> mode 0 (0xae440), else mode 1 (0xae42c).
    this.mode = gameIdx === 7 ? 1 : 0; // +0xff analogue
    this.answer = answer; // per-site/switch answer source (data-in)
    this.typed = ''; // +0x115..+0x128 analogue (mode 0)
    /** @type {any} */
    this._wheelBuf = [];
    this._wheelLast = undefined;
    this._wheelAcc = 0;
    this.lifecycle = 1;
    this._mg = {
      idx: gameIdx,
      m: new Mem(0x160),
      env: {
        /**
         * @param {any} id
         * @returns {any}
         */
        playSound: (id) => this._playSfx(id, 'key'),
        touch: { press: { x: -1, y: -1 }, release: { x: -1, y: -1 } },
        touchIsReleaseState: () => true,
        touchInitAll: () => {},
      },
      padCentre: () => ({ x: 180, y: 120 }),
    };
    const safeAnswer = typeof answer === 'string' && answer.length <= 20 ? answer : '';
    keypadInitialize(this._mg, safeAnswer);
  }

  // KeyProc 0xad3ec bit -> code map (12 cells).
  static KEY_BITS = [0x100,0x200,0x400,0x800,0x1000,0x2000,0x4000,0x8000,0x10000,0x80,0x20000,0x40000];
  static BIT_CODES = [1,2,3,4,5,6,7,8,9,0,0xb,0xc];

  /** Apply the pending `keypadKeyProc` code stored at [m+0xfd] through `keypad.inputChar` and check for completion. */
  _commitKeypadCode() {
    const m = this._mg.m;
    const code = m.s8(0xfd);
    if (code < 0) { m.w8(0xfb, 0xff); return false; }
    if (this.mode === 0) {
      if (m.u8(0x12a) < 0x13) keypadInputChar(this._mg, code);
      m.w8(0xfb, 0xff);
      m.w8(0xfd, 0xff);
      const ch = code === 0xb ? '*' : code === 0xc ? '#' : String(code);
      this.typed += ch;
      if (this.answer !== null && this.typed.length >= this.answer.length) {
        return this.attempt(this.typed);
      }
      return true;
    }
    if (code > 1 && m.u8(0x12a) < 0x13) {
      keypadInputChar(this._mg, code);
      const last = m.s8(0xfe);
      if (last !== -1) {
        this._wheelLast = last;
        this._wheelAcc = m.u8(0x129);
        const len = m.u8(0x12a) + 1;
        this._wheelBuf = Array.from(m.b.subarray(0x115, 0x115 + len), (b) => String.fromCharCode(b));
      }
    }
    m.w8(0xfb, 0xff);
    m.w8(0xfd, 0xff);
    if (this.answer !== null && this._wheelBuf.length >= this.answer.length) {
      const cur = this._wheelBuf.slice(0, this.answer.length).join('');
      if (this._wheelBuf.length > this.answer.length || cur === this.answer) {
        return this.attempt(cur);
      }
    }
    return true;
  }

  /**
   * @param {any} bit
   * @returns {any}
   */
  injectKeyBit(bit) { // touch 0xb1e14 band output / physical key alias (modes 0 & 1)
    if (this.mode === 1) return this.injectWheelBit(bit);
    if (this._latched || !KeyPadSession.KEY_BITS.includes(bit)) return false;
    keypadKeyProc(this._mg, bit);
    return this._commitKeypadCode();
  }

  /** Native KeyPad per-key SFX: 0x680+digit, '*' -> 0x68b (1675), '#' -> 0x68a (1674). */
  /**
   * @param {any} code
   * @returns {any}
   */
  _playKeySfx(code) {
    const soundId = code <= 9 ? 0x680 + code : code === 0xb ? 0x68b : 0x68a;
    this._playSfx(soundId, 'key');
    return soundId;
  }

  /**
   * @param {any} bit
   * @returns {any}
   */
  injectWheelBit(bit) { // KeyProc 0xad3ec bit output / physical key alias
    if (this.mode !== 1) throw new Error('injectWheelBit is mode-1 only');
    if (this._latched || !KeyPadSession.KEY_BITS.includes(bit)) return false;
    keypadKeyProc(this._mg, bit);
    return this._commitKeypadCode();
  }

  /**
   * @param {any} input
   * @returns {any}
   */
  injectPad(input) {
    if (this._latched) return false;
    if (typeof input === 'string' && input.length > 1) {
      const bits = Array.from(input, resolveKeypadBit);
      if (bits.some((b) => b === null)) return false;
      let res = true;
      for (const bit of bits) {
        res = this.injectKeyBit(bit);
        if (this._latched) break;
      }
      return res;
    }
    const bit = resolveKeypadBit(input);
    return bit === null ? false : this.injectKeyBit(bit);
  }

  /**
   * @param {any} input
   * @returns {any}
   */
  injectWheel(input) {
    if (this._latched) return false;
    if (Array.isArray(input) || (typeof input === 'string' && input.length > 1)) {
      const seq = Array.from(input, resolveKeypadBit);
      if (seq.length === 0 || seq.some((b) => b === null)) return false;
      let res = true;
      for (const bit of seq) {
        res = this.mode === 1 ? this.injectWheelBit(bit) : this.injectKeyBit(bit);
        if (this._latched) break;
      }
      return res;
    }
    const bit = resolveKeypadBit(input);
    if (bit === null) return false;
    return this.mode === 1 ? this.injectWheelBit(bit) : this.injectKeyBit(bit);
  }

  /**
   * @param {any} px
   * @param {any} py
   * @param {any} ox
   * @param {any} oy
   * @returns {any}
   */
  injectTouch(px, py, ox = 180, oy = 120) {
    if (this._latched || !Number.isFinite(px) || !Number.isFinite(py)) return false;
    const cx = Number.isFinite(ox) ? ox : 180;
    const cy = Number.isFinite(oy) ? oy : 120;
    this._mg.padCentre = () => ({ x: cx, y: cy });
    this._mg.env.touch.press = { x: px, y: py };
    keypadTouch(this._mg);
    return this._mg.m.s8(0xfd) >= 0 ? this._commitKeypadCode() : false;
  }

  // Stub verdict: exact match only; everything else (including null) loses.
  /**
   * @param {any} code
   * @returns {any}
   */
  attempt(code) {
    if (this._latched) return null;
    const win = this.answer !== null && code === this.answer;
    // Native KeyPad verdict: WIN 0xb003c -> SFX 1651 (0x673); LOSE 0xb0080
    // -> SFX 1660 (0x67c).
    this._playSfx(win ? 0x673 : 0x67c, win ? 'win' : 'lose');
    return this.resolve(win);
  }
}

// ---------------------------------------------------------------------------
// QTE (op38) — SEPARATE channel, SAME sink. Object 0x74B (not the 0x358
// MiniGame); stored at ev+0xbc, active flag ev+0xba; init args
// (x=d6, y=d7, kind=d8, aux=d9, A=da -> +0x5b, B=db -> +0x5c); [+0x6e]=0 at
// init. Polled BEFORE the minigame each frame (QTE::proc 0xc5560;
// 0xff low byte = running). getProcEvtNum: [+0x6e]!=0 -> [+0x5b] (WIN, da),
// ==0 -> [+0x5c] (LOSE, db). Same dispatch sink, no bank writes.
// ---------------------------------------------------------------------------
export class QteSession {
  constructor() {
    this.active = false;
    this.winEvt = null; // da -> +0x5b
    this.loseEvt = null; // db -> +0x5c
    this.flag = false; // +0x6e analogue (0 at init; 1 = success path)
    this._latched = false;
    this.resolveCount = 0;
    /** @type {any} */
    this.dispatches = [];
  }

  /**
   * @param {any} arg0
   * @returns {any}
   */
  start({ xPct, yPct, kind, aux, winEvt, loseEvt }) {
    this.xPct = xPct;
    this.yPct = yPct;
    this.kind = kind;
    this.aux = aux;
    this.winEvt = winEvt;
    this.loseEvt = loseEvt;
    this.flag = false;
    this.active = true;
    this._latched = false;
  }

  // [+0x6e]=1 writers: mash-gauge saturate (0xc501c phase 2) and the
  // in-window tap resolve (strbls 0xc5408). Timeout/fail paths leave init-0.
  saturateGauge() {
    this.flag = true;
  }

  tapInWindow() {
    this.flag = true;
  }

  finish() {
    // getProcEvtNum semantics (flag ? winEvt : loseEvt); exactly once.
    if (this._latched) return null;
    this._latched = true;
    this.resolveCount += 1;
    this.active = false;
    const dispatch = {
      trigger: VERDICT_TRIGGER,
      event: this.flag ? this.winEvt : this.loseEvt,
      bool: this.flag === true,
    };
    this.dispatches.push(dispatch);
    return dispatch;
  }
}

// ---------------------------------------------------------------------------
// VM_INTEGRATION_NOTE (for the wiring job — DO NOT wire here):
// - Launch: op34 handler 0x8b814 reads width-4 operands
//   [gameIdx @ev+0xd6][strTok @ev+0xd7][winEvt @ev+0xd8][loseEvt @ev+0xd9],
//   clears ev+0xf4, stores ev+0xf5<-d8 / ev+0xf6<-d9. TickEvent 0x8935c
//   (pending op 0x22, ev+0xf4==0) constructs the 0x358B MiniGame object,
//   resolves strTok via getString 0xa00c8, calls MiniGame::Initialize 0xb26d0,
//   sets ev+0xf4=1 and pairs TimerPause(0) 0x91cd8.
//   -> call launchMinigame({ gameIdx, prompt: getString(strTok),
//        winEvt: d8, loseEvt: d9, data }) with per-family data:
//        block rows (90B table 0xe6c88), DoorBlock window RNG, Lock password
//        strings, Synchro answer RNG, MicroScope switch 800/801/802 variant,
//        KeyPad per-site/switch answer.
// - Tick: while ev+0xf4==1, EventMgr::Process 0x8acd8 ticks
//   MiniGame::Process 0xb0818 every frame (0x8ada8); QteSession.poll/finish
//   must run BEFORE the minigame tick (0x8ad50 precedes 0x8ada8).
// - Verdict re-entry: session.resolve(bool) returns
//   { trigger: 0xFF, event: bool ? winEvt : loseEvt } — feed it to
//   CheckAndDoEvent(ev, -1, N) 0x88eb8 exactly as FinishMiniGame 0x89810
//   does (after TimerPause(1), FreeMiniGame -> ev+0xf4=2, UI 0x13 re-enable).
//   MicroScope has no in-game Result: the scenario clock's expiry arms call
//   FinishMiniGame(false) directly (0x928d4/0x92924 — H1/timer4 lane), so
//   the timer side feeds session.finish(false) (d9 LOSE dispatch, same
//   exactly-once latch); the VM commit samples the latched dispatch.
// - Do NOT touch src/app.js or src/game/registry.js from this module's job.
// ---------------------------------------------------------------------------
export const VM_INTEGRATION_NOTE = 'see source comment';
