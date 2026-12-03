// SUPERSEDED (not used by the app any more): the QTE runs as the shipped object, src/game/rop4/qte4.js on the event frame (src/ui/rop4/qtehost.js),
// replayed against the shipped code under Unicorn (tests/rop4-parity-qte.test.js). This host-side driver model (a tap region from the art union, a
// host timeout) is kept only for the legacy pin tests.
/** GAME-PACK 4 (RoP4) QTE driver — the host-side component op38 mounts.
 *
 * Native ground (all `libroomofprey4.arm32`; every address pins a claim):
 * - Launch: op38 case `@0x8b6e4` width 6 hands
 *   `(x = s8(d6), y = s8(d7), kind = s8(d8), aux = s8(d9), A = s8(da),
 *   B = s8(db))` into QTE::init `@0xc55cc`: `[+0x5b] <- da`, `[+0x5c] <- db`,
 *   `[+0x6e] := 0` (`@0xc5690/@0xc5694/@0xc56a8`). The QTE object (0x74B, at
 *   `[ev+#0xbc]`, active flag `[ev+#0xba] := 1) is a SEPARATE channel from
 *   the 0x358 MiniGame, same dispatch sink, no bank writes.
 * - Poll: EventMgr::Process `@0x8acd8` polls QTE::proc `@0xc5560` BEFORE the
 *   minigame tick (`@0x8ad50` precedes `@0x8ada8` — POLL_ORDER_QTE_FIRST).
 *   On finish (low byte != 0xff `@0x8ad64`) getProcEvtNum `@0xc49d0`
 *   samples `[+0x6e] != 0` (WIN) -> `[+0x5b]` = da (`ldrbne @0xc49d8`) else
 *   (LOSE/timeout) -> `[+0x5c]` = db (`ldrbeq @0xc49dc`) — WIN routes to
 *   operand 4 (da) and LOSE to operand 5 (db), the opposite of the recon
 *   evtFail/evtSucc labels — then TimerPause(1), FreeQTE `@0x8482c` and
 *   CheckAndDoEvent(ev, -1, N) `@0x88eb8`. The `[+0x6e] := 1` writers are
 *   the mash-gauge saturate (`@0xc501c` phase 2) and the in-window tap
 *   resolve (`strbls @0xc5408`); the win/lose sprites (`0x55` vs `0x56
 *   @0xc4eb8-4ed4`) corroborate the polarity.
 * - One-shot drain: FreeQTE destroys the latch (`[ev+#0xba] := 0`,
 *   `[ev+#0xbc] := 0`) BEFORE the `@0x8ad98` dispatch — sample the
 *   TRANSITION synchronously (the RoP3-op96 trap recurring).
 *
 * What this module is: the op38 input side. `mountQteDriver(session,
 * commitVerdict)` takes the LIVE host QteSession (read for the prompt,
 * written ONLY through the two native flag writers) and a host commit
 * callback the app wires to `vm.resolveQte(bool)`:
 * - `tap()` -> `tapInWindow()` (in-window tap resolve `@0xc5408`).
 * - `mashFull()` -> `saturateGauge()` (mash saturate `@0xc501c`).
 * - `expire()` -> nothing (timeout/fail paths leave the init-0).
 * - `commit()` adjudicates `bool = session.flag` from the SAME cell
 *   `finish()` samples and calls `commitVerdict(bool)` EXACTLY once
 *   (second commit throws fail-closed); returns the host's return.
 * The driver never calls `finish()` itself, so the verdict still latches
 * exactly once inside the host/VM commit — no double-finish, no stranded
 * flag: a tapped session committed `true` re-taps idempotently inside
 * `resolveQte`, then finishes to da; an untapped session committed `false`
 * finishes to db.
 *
 * Scene 51's route needs exactly this: the kind/aux/xPct/yPct prompt from
 * `describe()`, a tap window (`tap()`), a timeout (`expire()`), and one
 * `commit()` into `resolveQte`.
 *
 * Pure mapping: no DOM, no VM import. Host logic from
 * `src/game/rop4/minigame-host.js` only. Fail-closed: bad shapes throw.
 */

import { VERDICT_TRIGGER } from '../../core/minigames/host.js';
import { compositeEffectSprite } from '../../render/effect-sprites.js';
import { expandStagedChild } from '../../render/images.js';

/** EventMgr::Process order: QTE poll @0x8ad50 precedes minigame tick @0x8ada8. */
export const POLL_ORDER_QTE_FIRST = Object.freeze({
  qtePoll: 0x8ad50,
  minigameTick: 0x8ada8,
});

function requireQteSession(session) {
  if (session === null || typeof session !== 'object' || typeof session.finish !== 'function') {
    throw new TypeError('rop4 QTE driver: live host QteSession required');
  }
  return session;
}

/** Pure view model from live QTE state. Data only — no pixels, no images. */
export function describeQte(session) {
  requireQteSession(session);
  return {
    xPct: session.xPct,
    yPct: session.yPct,
    kind: session.kind,
    aux: session.aux,
    winEvt: session.winEvt,
    loseEvt: session.loseEvt,
    flag: session.flag,
    active: session.active,
    resolveCount: session.resolveCount,
  };
}

/**
 * Mount the driver on the live session. `commitVerdict(bool)` is the app
 * host's FinishMiniGame tail (wired to `vm.resolveQte(bool)`);
 * `commit()` invokes it exactly once with the adjudicated bool.
 */
export function mountQteDriver(session, commitVerdict) {
  requireQteSession(session);
  if (typeof commitVerdict !== 'function') {
    throw new TypeError('rop4 QTE driver: commitVerdict(bool) host callback required');
  }
  let committed = false;
  return {
    describe() { return describeQte(session); },
    tap() {
      if (committed) return { ok: false };
      session.tapInWindow();
      return { ok: true, flag: session.flag };
    },
    mashFull() {
      if (committed) return { ok: false };
      session.saturateGauge();
      return { ok: true, flag: session.flag };
    },
    expire() {
      if (committed) return { ok: false };
      return { ok: true, flag: session.flag };
    },
    commit() {
      if (committed) {
        throw new Error('rop4 QTE driver: verdict commits exactly once (one-shot latch)');
      }
      committed = true;
      const win = session.flag === true;
      const out = commitVerdict(win);
      return { win, out };
    },
    isCommitted() { return committed; },
  };
}

export { VERDICT_TRIGGER };

/* ================= QTE presentation (draw-side; model stays headless) =================
 *
 * The native paints QTE::draw @0xc4a7c (from PostRender @0x8a770): four sprite
 * layers at a live anchor + shake offset, through the QTE sprite slot (def
 * 2180 + image base 2174, SP_LoadSpriteRes @0xcb094 from QTE::init @0xc56ec).
 * Full decode: .analysis/rop4/spec-content/qte-build.md §1 (every value with
 * its address; four corrections to prior art recorded there).
 *
 * Contract (the task fixes these names):
 * - buildRoP4QtePlan({w, h, disp, qteState, frame}) -> frozen plan: the four
 *   layer ops (action/seq) at the live anchor with the shake offset, plus the
 *   win/lose card when the verdict is set. Pure: reads the model, never
 *   decides (no verdict here — resolveQte/commit own that).
 * - paintRoP4Qte(ctx, plan, assets) -> summary: resolves (action, seq) frames
 *   through the staged def + staged df2174_0 pixels and composites via the
 *   pack's ONE compositing path (compositeEffectSprite — read-only import;
 *   effect-sprites.js is not this job's to edit).
 * - paintRoP4QtePostRender(ctx, {w, h, disp, qteState, frame}, assets): the ONE
 *   hook the host calls per paint (build + paint).
 * Input lives in src/ui/rop4/qte.js (key/tap acceptance -> driver.tap()/
 * mashFull()/expire()/commit() — the same one-shot verdict path).
 *
 * Classification: IMMEDIATE — action bytes, key codes, jump defaults, gauge
 * +9, window [15,24], loop [+0x57]=2, sdiv-100 magic; CONSTANT-RAM — def 2180
 * (96 actions, relImages [0]), container 2174 (33 children), the SEQ table
 * below, touch-mode sticky; DEVICE-DERIVED — the four disp words (caller-live,
 * never baked), the anchor, the shake (frame-keyed hash standing in for
 * Random::getInt @0xd286c — LABELED substitution, same states @0xc4cc0-e4,
 * same inclusive ranges, deterministic for testability).
 *
 * NAMED approximations (all forced by model state the port does not carry;
 * each names the VM-DIFF field that removes it):
 * - mash gauge shows its base (0x14/seq 0) and the [+0x71] combo flash never
 *   shows: per-press [+0x67]/[+0x61] need pressCount (VM DIFF).
 * - hold kinds show the unheld prompt (0x58), never the held 0x5b (@0xc54bc):
 *   needs the held latch (VM DIFF, rides with pressCount).
 * - phase-2 cards show their entry face (seq 0): the resolve tick is not
 *   modeled (VM DIFF could bank it for the 15/13-seq sweep).
 * - extended-frame extras (scale % @0x9e658, plus two undecoded bytes and a
 *   mode nibble — @0x9e6d4 family) are CARRIED verbatim in every resolved
 *   record but painted unscaled-opaque through the shared composite; per-action
 *   scale-identity fractions are pinned by tests/rop4-qte-wired.test.js so a
 *   transform follow-up moves them deliberately. Nothing is invented.
 */

/** QTE sprite slot ids (QTE::init @0xc56d0-@0xc56ec: r2 = defId 2180, r3 = imgId 2174). */
export const ROP4_QTE_DEF_ID = 2180;
export const ROP4_QTE_IMAGE_ID = 2174;
export const ROP4_QTE_IMAGE_ASSET = 'df2174_0';
/** Win/lose card actions (layer-1 action byte [+0x5e] := 0x55/0x56 @0xc4ec8/@0xc4ecc). */
export const ROP4_QTE_CARD = Object.freeze({ win: 0x55, lose: 0x56 });
/** Key codes (isPressRightKey @0xc49ec; 0x40000 ignored @0xc5068). */
export const ROP4_QTE_KEY = Object.freeze({ tap: 0x10, up: 8, down: 2, left: 4, right: 1, ignored: 0x40000 });
/** Anchor divisor (sdiv-100 magic 0x51EB851F, pool @0xc5714 via @0xc55e4; a
 *  148,480-pair emulation sweep proves the smull/asr/rsb @0xc55f0-608 ==
 *  trunc(p/100) bit-exact, zero mismatches — qte-build.md §1.1). */
export const ROP4_QTE_ANCHOR_DIVISOR = 100;

/**
 * Raw sub-0 sequence counts for def 2180 actions 0x00..0x5f (the native slot
 * holds the RAW seqCount byte incl. blanks — `seqCount = data[offset++]`
 * @0xcac80-90 — so maxSeq = count - 1; @0xc993c). Generated from the STAGED
 * def (public/assets4/defs/df2180_0.json), cross-checked by
 * tests/rop4-qte-wired.test.js against a fresh parse: move-back means — if
 * the def re-stages, regenerate this table from it (one-liner in the test)
 * and move the timing constants derived below with it.
 */
export const ROP4_QTE_SEQ_COUNTS = Object.freeze([
  5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5,
  1, 1, 17, 20, 38, 32, 32, 27, 16, 16, 16, 16, 16, 16, 16, 16,
  16, 16, 16, 16, 16, 16, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
  3, 3, 3, 3, 32, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
  3, 3, 3, 3, 35, 35, 35, 35, 35, 35, 35, 35, 35, 35, 35, 35,
  35, 35, 35, 35, 4, 15, 13, 5, 32, 4, 35, 3, 1, 1, 1, 1,
]);
/** Windup loop ([+0x57] = 2 @0xc5698 -> [+0x56] = 2 @0xc4e38: 3 ticks/seq). */
export const ROP4_QTE_WINDUP_LOOP = 2;
/** Windup ticks = seqCount(0) x ([+0x57]+1) = 5 x 3 (flip during tick 15). */
export const ROP4_QTE_WINDUP_TICKS = ROP4_QTE_SEQ_COUNTS[0] * (ROP4_QTE_WINDUP_LOOP + 1);
/** Attack sweeps: 0x12 (17) then 0x13 (20); synchro L1 0x45 (35, max 34). */
export const ROP4_QTE_ATTACK_FIRST = ROP4_QTE_SEQ_COUNTS[0x12];
export const ROP4_QTE_ATTACK_SECOND = ROP4_QTE_SEQ_COUNTS[0x13];
export const ROP4_QTE_SYNCHRO_TICKS = ROP4_QTE_SEQ_COUNTS[0x45] - 1;
/** Synchro tap window: latched [+0x6b]-15 in 0..9 (press frame 15..24) @0xc53e4-408. */
export const ROP4_QTE_SYNCHRO_WINDOW = Object.freeze({ lo: 15, hi: 24 });

function failQte(what, msg) {
  throw new Error(`rop4 QTE presentation: ${what}: ${msg}`);
}

function needQteInt(v, name) {
  if (!Number.isInteger(v)) failQte(name, `integer required, got ${String(v)}`);
  return v;
}

/**
 * Live anchor (QTE::init @0xc55d4-@0xc5628): trunc(x*scaleX/100)+origX and the
 * y twin. All four words are caller-live (the disp halves [disp+0xa]/[+0xc]/
 * [+0xe]/[+0x10] @0x8b708-18); the module holds no dimension. Throws when the
 * QTE is live but the words are missing — a guessed anchor is never painted.
 */
export function qteAnchor4({ x, y, origX, origY, scaleX, scaleY } = {}) {
  needQteInt(x, 'xPct (op38 d6)');
  needQteInt(y, 'yPct (op38 d7)');
  needQteInt(origX, 'disp origin X [disp+0xa] @0x8b710 (read live)');
  needQteInt(origY, 'disp origin Y [disp+0xc] @0x8b714 (read live)');
  needQteInt(scaleX, 'disp scale X [disp+0xe] @0x8b70c (read live)');
  needQteInt(scaleY, 'disp scale Y [disp+0x10] @0x8b718 (read live)');
  return Object.freeze({
    x: Math.trunc((x * scaleX) / ROP4_QTE_ANCHOR_DIVISOR) + origX,
    y: Math.trunc((y * scaleY) / ROP4_QTE_ANCHOR_DIVISOR) + origY,
  });
}

/** Kind group [+0x55] (init @0xc5644-@0xc5678: 0/4 tap, 1/5 mash, 2/6 hold, 3/7 synchro). */
export function qteKindGroup(kind) {
  needQteInt(kind, 'kind (op38 d8, jump table @0xc5088)');
  if (kind < 0 || kind > 7) failQte('kind', `0..7 required (jump table @0xc507c cmp #7), got ${kind}`);
  return kind & 3;
}

/**
 * Entry-0 tick counts: #{t in 1..n: t = 1 mod L} — the [+0x66]/[+0x68] ++ grid
 * (@0xc523c-5c/@0xc5274-88 with the 0..[+0x56] loop @0xc52c0-e0, L = [+0x56]+1).
 */
export function qteLoopCounts(n, loopLen) {
  needQteInt(n, 'tick count');
  needQteInt(loopLen, 'loop length [+0x56]+1');
  if (loopLen < 1) failQte('loop length', `>= 1 required, got ${loopLen}`);
  if (n <= 0) return 0;
  return Math.floor((n - 1) / loopLen) + 1;
}

/**
 * The frame at which phase 2 starts BY TIMEOUT (shared by the plan's
 * timeout-lose art and the host's auto-expire — same constant, same tick, so
 * model and paint cannot disagree): non-synchro 15+37L (0x12 17L @0xc5544 +
 * 0x13 20L, timeout @0xc5334-50), synchro 34 (@0xc546c-98, no 6c gate,
 * [+0x6c] pins 0). L = aux+1 (ph1 [+0x56] = aux @0xc4f1c/@0xc4f68).
 */
export function qteTimeoutTick(kind, aux) {
  const group = qteKindGroup(kind);
  needQteInt(aux, 'aux (op38 d9, ph1 loop [+0x56] @0xc4f1c)');
  if (aux < 0) failQte('aux', `>= 0 required (u8 token), got ${aux}`);
  if (group === 3) return ROP4_QTE_SYNCHRO_TICKS;
  const loop = aux + 1;
  return ROP4_QTE_WINDUP_TICKS + (ROP4_QTE_ATTACK_FIRST + ROP4_QTE_ATTACK_SECOND) * loop;
}

function qteHash32(frame, kind, salt) {
  let h = (Math.imul(frame | 0, 0x9e3779b1) + Math.imul(kind | 0, 0x85ebca6b) + (salt | 0)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

/**
 * Shake offset (QTE::draw @0xc4cc0-@0xc4d28): kind > 3 AND phase == 1
 * (@0xc4a8c/@0xc4aa0): kind 7 -> [-1,1]; [+0x5e] == 0x12 -> [-1,1];
 * [+0x5e] == 0x13 -> [-4,4]; else (0,0). The VALUES are a frame-keyed hash
 * (two independent draws, x salt 0x10, y salt 0x28) standing in for the two
 * Random::getInt(lo,hi) calls (@0xc4cf0/@0xc4d00, inclusive @0xd286c) —
 * LABELED substitution: same states, same inclusive ranges, deterministic
 * per frame for testability. Returns frozen {x, y, lo, hi}.
 */
export function qteShake4({ kind, phase, l1action, frame } = {}) {
  needQteInt(kind, 'kind (shake gate @0xc4a8c)');
  needQteInt(phase, 'phase [+0x5d] (shake gate @0xc4aa0)');
  needQteInt(frame, 'frame (shake draw; Random::getInt @0xd286c has no frame — the hash does)');
  if (frame < 0) failQte('frame', `>= 0 required, got ${frame}`);
  let lo = 0;
  let hi = 0;
  if (kind > 3 && phase === 1) {
    if (kind === 7 || l1action === 0x12) {
      lo = -1;
      hi = 1;
    } else if (l1action === 0x13) {
      lo = -4;
      hi = 4;
    }
  }
  if (lo === 0 && hi === 0) return Object.freeze({ x: 0, y: 0, lo, hi });
  const span = hi - lo + 1;
  return Object.freeze({
    x: lo + (qteHash32(frame, kind, 0x10) % span),
    y: lo + (qteHash32(frame, kind, 0x28) % span),
    lo,
    hi,
  });
}

/** Unsigned-16 wrap (draw reads the anchor via ldrh + lsl16/lsr16 @0xc4ab4-@0xc4ad8). */
function wrapU16(v) {
  return ((v % 65536) + 65536) % 65536;
}

/** Drawn seq for a clamping layer (draw wraps an over-max raw to 0 @0xc9f9c). */
function drawnSeqClamped(raw, action) {
  const max = ROP4_QTE_SEQ_COUNTS[action] - 1;
  return raw > max ? 0 : raw;
}

/**
 * buildRoP4QtePlan({w, h, disp, qteState, frame}) -> frozen plan.
 *
 * - qteState null/undefined (or active === false) -> EMPTY plan (no throw:
 *   the native has no QTE object then; PostRender draws nothing). The host
 *   calls the hook every paint; absence is normal.
 * - live qteState {xPct, yPct, kind, aux} (+ optional flag/expired/targetKey
 *   — expired/targetKey ride the VM DIFF; without them the port shows the
 *   win card via flag but the lose card only at the timeout tick, and keypad
 *   keys fail closed) + live disp {origX, origY, scaleX, scaleY} + host frame
 *   (paint ticks since QTE start; the VM DIFF banks it on the session) ->
 *   the four layer ops (action/seq per initMotion @0xc4d2c + incFrm @0xc5238
 *   as pure functions of (model, frame)) at the live anchor + shake, plus
 *   plan.card (the L1 phase-2 face 0x55/0x56) when the verdict is set.
 * Throws on a live QTE with missing/non-integer words (fail fast — a guessed
 * anchor/phase is never painted) and on the contradictory flag+expired
 * ([+0x6e] is one byte @0xc49d0; first latch wins in the driver, so the plan
 * must never see both).
 */
export function buildRoP4QtePlan({ w, h, disp, qteState, frame } = {}) {
  needQteInt(w, 'canvas width w (paint seam)');
  needQteInt(h, 'canvas height h (paint seam)');
  if (w < 1 || h < 1) failQte('canvas', `w/h >= 1 required, got ${w}x${h}`);
  needQteInt(frame, 'frame (host paint ticks since QTE start; VM DIFF banks it)');
  if (frame < 0) failQte('frame', `>= 0 required, got ${frame}`);
  if (qteState === null || qteState === undefined || qteState.active === false) {
    return Object.freeze({
      w, h, frame, empty: true, via: 'no-qte',
      anchor: null, phase: null, verdict: null, timeoutTick: null,
      shake: Object.freeze({ x: 0, y: 0, lo: 0, hi: 0 }),
      layers: Object.freeze([]),
      card: null,
      combo: null,
    });
  }
  needQteInt(qteState.xPct, 'xPct (op38 d6)');
  needQteInt(qteState.yPct, 'yPct (op38 d7)');
  needQteInt(qteState.kind, 'kind (op38 d8)');
  needQteInt(qteState.aux, 'aux (op38 d9)');
  if (qteState.aux < 0) failQte('aux', `>= 0 required (u8 token), got ${qteState.aux}`);
  const group = qteKindGroup(qteState.kind);
  const flag = qteState.flag === true;
  const expired = qteState.expired === true;
  if (flag && expired) {
    failQte('verdict', 'flag and expired are mutually exclusive ([+0x6e] is one byte @0xc49d0)');
  }
  if (disp === null || disp === undefined) {
    failQte('disp', 'live disp words required while a QTE is active ([disp+0xa]/[+0xc]/[+0xe]/[+0x10] @0x8b708-18)');
  }
  const anchor = qteAnchor4({
    x: qteState.xPct, y: qteState.yPct,
    origX: disp.origX, origY: disp.origY, scaleX: disp.scaleX, scaleY: disp.scaleY,
  });
  const loop = qteState.aux + 1;
  const timeoutTick = qteTimeoutTick(qteState.kind, qteState.aux);
  let phase;
  let verdict = null;
  let via;
  if (flag) {
    phase = 2;
    verdict = 'win';
    via = 'flag';
  } else if (expired || frame >= timeoutTick) {
    phase = 2;
    verdict = 'lose';
    via = expired ? 'expired' : 'timeout';
  } else if (group === 3) {
    phase = 1;
    via = 'synchro-window';
  } else if (frame < ROP4_QTE_WINDUP_TICKS) {
    phase = 0;
    via = 'windup';
  } else {
    phase = 1;
    via = 'attack';
  }
  // L1 base/card ([+0x5e], counter [+0x66], call @0xc4b30).
  let l1action;
  let l1seq;
  if (phase === 2) {
    l1action = verdict === 'win' ? ROP4_QTE_CARD.win : ROP4_QTE_CARD.lose; // @0xc4eb8-@0xc4ed4
    l1seq = 0; // resolve tick unmodeled — the entry face (NAMED).
  } else if (group === 3) {
    l1action = 0x45; // @0xc4f6c
    l1seq = frame; // counter = frame ([+0x6c] pins 0 @0xc546c); in-window frame <= 33 < max 34.
  } else if (phase === 0) {
    l1action = 0x00; // @0xc4d78
    l1seq = drawnSeqClamped(qteLoopCounts(frame, ROP4_QTE_WINDUP_LOOP + 1), 0x00);
  } else {
    const n = frame - ROP4_QTE_WINDUP_TICKS;
    const first = ROP4_QTE_ATTACK_FIRST * loop;
    if (n < first) {
      l1action = 0x12; // @0xc4d54
      l1seq = drawnSeqClamped(qteLoopCounts(n, loop), 0x12);
    } else {
      l1action = 0x13; // @0xc5544
      l1seq = drawnSeqClamped(qteLoopCounts(n - first, loop), 0x13);
    }
  }
  // L2 shell/gauge ([+0x5f], counter [+0x67], call @0xc4b90).
  let l2action;
  if (phase === 2) l2action = -1; // @0xc4ec0
  else if (group === 0) l2action = -1; // tap kinds never show L2 (@0xc4e58/@0xc4e70)
  else if (group === 3) l2action = 0x44; // @0xc4f64
  else if (phase === 0) l2action = 1; // @0xc4dd0
  else l2action = 0x14; // mash @0xc4ef0 / hold @0xc4f34
  const l2seq = 0; // [+0x67] is press-driven (+9/press @0xc4fa8) — needs pressCount (NAMED).
  // L3 key prompt ([+0x60], counter [+0x68], call @0xc4bf0): the touch
  // constants ([+0x72] = 1 permanent @0xc562c — the only writer in the QTE
  // class; the [+0x5a] formula arms @0xc4d74/@0xc4f30/@0xc4eec/@0xc4f5c are
  // native-dead but decoded in qte-build.md §1.4 and reused for keypad
  // ACCEPTANCE in src/ui/rop4/qte.js, never for display).
  const L3_TOUCH = Object.freeze({ windup: 0x57, tap: 0x57, mash: 0x59, hold: 0x58, synchro: 0x5a });
  let l3action;
  if (phase === 2) l3action = -1; // @0xc4ed4
  else if (phase === 0) l3action = L3_TOUCH.windup; // @0xc4d74-90
  else if (group === 0) l3action = L3_TOUCH.tap; // UNCHANGED from ph0 (@0xc4e70 sets only [+0x68])
  else if (group === 1) l3action = L3_TOUCH.mash; // @0xc4eec-50c
  else if (group === 2) l3action = L3_TOUCH.hold; // @0xc4f30-50 (unheld; held 0x5b @0xc54bc needs the latch — NAMED)
  else l3action = L3_TOUCH.synchro; // @0xc4f5c-84
  let l3seq = 0;
  if (l3action !== -1) {
    if (group === 0 && phase === 1) {
      l3seq = ROP4_QTE_SEQ_COUNTS[l3action] - 1; // static maxSeq @0xc4e70-8c
    } else {
      // Cycling ([+0x68]++ every loopLen ticks; draw wraps > max to 0 @0xc9f9c
      // === modulo for the ++by-1 counter): windup counts + phase-1 counts;
      // synchro [+0x6c] pins 0 so the counter = frame.
      const raw = group === 3
        ? frame
        : qteLoopCounts(Math.min(frame, ROP4_QTE_WINDUP_TICKS), ROP4_QTE_WINDUP_LOOP + 1)
          + (frame > ROP4_QTE_WINDUP_TICKS ? qteLoopCounts(frame - ROP4_QTE_WINDUP_TICKS, loop) : 0);
      l3seq = raw % ROP4_QTE_SEQ_COUNTS[l3action];
    }
  }
  // L4 kind plate ([+0x62], counter [+0x6a], call @0xc4c58).
  const l4action = phase === 2 ? -1 : 0x5c + group; // init @0xc5688; off in ph2 @0xc4d98-@0xc4da0
  const l4seq = 0; // [+0x6a] = 0 always (no writer but init @0xc56a0)
  const shake = qteShake4({ kind: qteState.kind, phase, l1action, frame });
  const x = wrapU16(anchor.x + shake.x);
  const y = wrapU16(anchor.y + shake.y);
  const layers = Object.freeze([
    Object.freeze({ index: 0, role: 'base/card', on: l1action !== -1, action: l1action, seq: l1seq, x, y, counter: '[+0x66]', call: '@0xc4b30' }),
    Object.freeze({ index: 1, role: 'shell/gauge', on: l2action !== -1, action: l2action, seq: l2seq, x, y, counter: '[+0x67]', call: '@0xc4b90' }),
    Object.freeze({ index: 2, role: 'key-prompt', on: l3action !== -1, action: l3action, seq: l3seq, x, y, counter: '[+0x68]', call: '@0xc4bf0' }),
    Object.freeze({ index: 3, role: 'kind-plate', on: l4action !== -1, action: l4action, seq: l4seq, x, y, counter: '[+0x6a]', call: '@0xc4c58' }),
  ]);
  return Object.freeze({
    w, h, frame, empty: false, via,
    anchor, phase, verdict, timeoutTick,
    kind: qteState.kind, aux: qteState.aux, group,
    shake, layers,
    card: phase === 2
      ? Object.freeze({ action: l1action, seq: l1seq, verdict, via })
      : null,
    combo: null, // ([+0x71] flash ([+0x61]/[+0x69]) @0xc4c64 needs pressCount — NAMED, never shown)
  });
}

/** Staged df2174_0 child count (33; the ROP4_QTE_FX_IMAGE maxChild-32 fingerprint). */
export const ROP4_QTE_IMAGE_CHILDREN = 33;

/**
 * resolveRoP4QteLayers(plan, assets) -> frozen per-layer resolved frames.
 * assets = {def (parsed def 2180 via parseRoP4SpriteDef/loadRoP4SpriteDef),
 * pixels (staged df2174_0 doc: {children:[...]})}, both host-loaded once.
 * Per on-layer: the selected sequence's EVERY non-blank frame (@0xca19c loop;
 * 0x7f skipped @0xc9ffc) resolves to {sub, x, y, w, h, extras, actionByte}:
 * staged = container.children[frame.sub] — the +1 byte selects (@0xca010),
 * gated by entry (actionByte & 0x1f @0xca00c) via @0x9ad80: entry != 0 fails
 * closed BY NAME (single-image def — entry OOB otherwise); sub past the
 * staged count SKIPS the blit (native @0x9ad80 returns 0 -> no blit — dead on
 * real data: maxSub 32 < 33, swept). x/y = layer x/y + s16 extents
 * (@0xca02c/@0xca03c leaf @0xd2818); blit at X0+extentX, Y0+extentY
 * @0xca150/@0xca170. Extras carried verbatim (scale % pair proven @0x9e658;
 * the rest undecoded — NAMED, never invented).
 */
export function resolveRoP4QteLayers(plan, assets = {}) {
  if (!plan || plan.empty === true) return Object.freeze([]);
  const def = assets.def;
  if (!def || !Array.isArray(def.actions) || def.actionCount !== ROP4_QTE_SEQ_COUNTS.length) {
    failQte('assets.def', `parsed def 2180 (actionCount 96) required — wrong def passed? (move-back: the def re-staged; move ROP4_QTE_SEQ_COUNTS with it)`);
  }
  const children = assets.pixels?.children;
  if (!Array.isArray(children) || children.length !== ROP4_QTE_IMAGE_CHILDREN) {
    failQte('assets.pixels', `staged df2174_0 doc (${ROP4_QTE_IMAGE_CHILDREN} children) required, got ${Array.isArray(children) ? children.length : String(children)}`);
  }
  const out = [];
  for (const layer of plan.layers ?? []) {
    if (!layer.on) continue;
    const action = def.actions[layer.action];
    if (!action) failQte('action', `def 2180 has no action ${layer.action} (layer ${layer.index} ${layer.role})`);
    const sub0 = action.subs?.[0];
    const seq = sub0?.seqs?.[layer.seq];
    if (!seq) {
      failQte('seq', `def 2180 action ${layer.action} sub 0 has no seq ${layer.seq} (layer ${layer.index} ${layer.role})`);
    }
    const frames = [];
    let skippedBlank = 0;
    let skippedOob = 0;
    for (const f of seq.frames ?? []) {
      if (f.blank || f.actionByte === 0x7f) {
        skippedBlank += 1; // @0xc9ffc — no blit issued.
        continue;
      }
      if (f.child !== 0) {
        failQte('child-entry', `frame entry ${f.child} (actionByte ${f.actionByte} & 0x1f @0xca00c) is past entry 0 of the single-image def 2180 (@0x9ad80 OOB — never placed by guess)`);
      }
      if (f.sub < 0 || f.sub >= children.length) {
        skippedOob += 1; // native @0x9ad80 returns 0 -> no blit (dead on real data).
        continue;
      }
      const staged = children[f.sub];
      frames.push(Object.freeze({
        sub: f.sub,
        x: layer.x + f.extentX,
        y: layer.y + f.extentY,
        w: staged.w,
        h: staged.h,
        extras: Object.freeze([...(f.extra ?? [])]),
        actionByte: f.actionByte,
      }));
    }
    out.push(Object.freeze({
      layer: layer.index, role: layer.role, action: layer.action, seq: layer.seq,
      x: layer.x, y: layer.y, frames: Object.freeze(frames), skippedBlank, skippedOob,
    }));
  }
  return Object.freeze(out);
}

/**
 * Tap region: the inclusive-AABB union over resolved blits ([x, x+w] x
 * [y, y+h] — Touch_IsInRegion @0x97e24 includes the far edge: px <= rx+rw
 * @0x97e38-44, py <= ry+rh @0x97e64-70). Null when nothing resolves (the
 * native tests sprite boxes; no art -> no region). The ui layer ANDs this
 * with the input window (phase 0/1, uncommitted).
 * [H9] The union runs on the ANCHOR words the layers carry (x = anchor +
 * extentX, the same ints QTE::draw @0xc4ab4-@0xc4b2c hands the 0x12 join) —
 * the native's own test reads STORED region cells (`QTE::Touch_Proc @0xc5154`
 * reads [qte-ish struct +0x7c/+0x80/+0x8c/+0x90] @0xc5198-@0xc51bc, and the
 * ctor @0xc5868 never writes them from the drawn box), so this stays the
 * port's labelled approximation of the art extent on the ANCHOR rect; the
 * PIXELS now centre (compositeEffectSprite [H9]), the region deliberately
 * does not move with them (no native word derives the region from the drawn
 * footprint). See `.analysis/rop4/audit/H9-wide.md` §2.
 */
export function qteTapRegion(resolved = []) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const layer of resolved) {
    for (const f of layer.frames ?? []) {
      if (f.x < minX) minX = f.x;
      if (f.y < minY) minY = f.y;
      if (f.x + f.w > maxX) maxX = f.x + f.w;
      if (f.y + f.h > maxY) maxY = f.y + f.h;
    }
  }
  if (minX === Infinity) return null;
  return Object.freeze({ x: minX, y: minY, w: maxX - minX, h: maxY - minY });
}

/** Point-in-region with the native inclusive far edge (@0x97e24). */
export function qteRegionContains(region, px, py) {
  if (!region) return false;
  needQteInt(px, 'tap x');
  needQteInt(py, 'tap y');
  return px >= region.x && px <= region.x + region.w && py >= region.y && py <= region.y + region.h;
}

/**
 * paintRoP4Qte(ctx, plan, assets) -> frozen {painted, blits, skippedBlank,
 * skippedOob, via}. ctx = 2D context with getImageData/putImageData (the
 * gallery/timeline seam); assets as resolveRoP4QteLayers. Empty plan -> zeros
 * WITHOUT touching ctx (the native has no object -> draw is never called).
 * Else: one getImageData, every resolved frame through the pack's ONE
 * compositing path (compositeEffectSprite: key-only alpha, black-opaque,
 * clipped), one putImageData. `painted` = disciplined pixels THIS paint laid
 * (per-blit aggregates — never a whole-target recount, which the host scene
 * would pollute).
 */
export function paintRoP4Qte(ctx, plan, assets = {}) {
  if (!plan || plan.empty === true || !Array.isArray(plan.layers) || plan.layers.length === 0) {
    return Object.freeze({ painted: 0, blits: 0, skippedBlank: 0, skippedOob: 0, via: plan?.via ?? 'no-plan' });
  }
  if (!ctx || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    failQte('ctx', '2D context with getImageData/putImageData required (gallery/timeline seam)');
  }
  const resolved = resolveRoP4QteLayers(plan, assets);
  const img = ctx.getImageData(0, 0, plan.w, plan.h);
  const children = assets.pixels.children;
  const cache = new Map();
  let painted = 0;
  let blits = 0;
  let skippedBlank = 0;
  let skippedOob = 0;
  for (const layer of resolved) {
    skippedBlank += layer.skippedBlank;
    skippedOob += layer.skippedOob;
    for (const f of layer.frames) {
      let spr = cache.get(f.sub);
      if (!spr) {
        const staged = children[f.sub];
        spr = { w: staged.w, h: staged.h, rgba: expandStagedChild(staged) };
        cache.set(f.sub, spr);
      }
      const done = compositeEffectSprite(img, spr, { x: f.x, y: f.y });
      painted += done.painted;
      blits += 1;
    }
  }
  ctx.putImageData(img, 0, 0);
  return Object.freeze({ painted, blits, skippedBlank, skippedOob, via: plan.via });
}

/**
 * paintRoP4QtePostRender(ctx, {w, h, disp, qteState, frame}, assets) — the ONE
 * hook the host calls per paint (PostRender @0x8a770 -> QTE::draw @0xc4a7c):
 * build + paint. Returns frozen {plan, summary}.
 */
export function paintRoP4QtePostRender(ctx, { w, h, disp, qteState, frame } = {}, assets = {}) {
  const plan = buildRoP4QtePlan({ w, h, disp, qteState, frame });
  const summary = paintRoP4Qte(ctx, plan, assets);
  return Object.freeze({ plan, summary });
}
