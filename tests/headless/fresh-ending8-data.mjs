/** Fresh ending-8 timeout tail, action 127 (SCENARIOS owner, tracked).
 *
 * Hand-copied frozen constants from `.analysis/claude/routes/ending-8.json`
 * (127-action fresh MODEL replay, source commit
 * 0f7831719b7776a287388afe322271d6bbd14fdf; replay exits 0). No runtime
 * `.analysis` import; this module is the sole ending-8 tail source for the
 * browser case.
 *
 * Prefix relation (verified by diff, same eventIds/inventories/useData/after
 * maps; only the recorded world points differ, which the browser never
 * reuses): model steps 1..102 are exactly the actions the browser already
 * plays as the `first-chapter-minigame0` case (FIRST_CHAPTER_ROUTE, action
 * 103 is the minigame-0 win inside that case) and model steps 104..126 match
 * ENDING1_ROUTE actions 104..126 semantically. The browser therefore covers
 * the whole prefix with the unchanged `runFreshEnding1(ctx,
 * { stopBeforeN: 127 })` driver (first-chapter prefix + ending-1 steps with
 * n < 127, returning at room idle on map 21 with the gas timer running) and
 * never re-implements those steps here. The ONLY new step is action 127:
 * `timerExpiry` on map 21 — the player simply waits for the real gas timer
 * (started by M17 F14 opcode 22[10] = 10 minutes at the wall-break) until it
 * expires on M21: M21 C11 -> F27 (E127) -> M110 F0 (E128) -> M21 F0 ->
 * op54[8] at byte 23, ending text `엔딩8 [백일몽]`, GameOver kind 0 (retry to
 * map 16, like ending 0).
 *
 * Original source binding (same provenance convention as routes-data.mjs;
 * literals decoded by hand from the tracked `public/assets/maps.json`, never
 * read from deployed assets at runtime):
 * - M21 C11 chunk `1b` (hex): unconditional F27 reference at byte0.
 * - M21 F27 chunk
 *   `25ff4b0e023408310325004c2369064d25ff4e25004f2f010a377f01196e`
 *   (sets E127, transports to M110).
 * - M110 F0 chunk
 *   `2e012c000a0a0a0125000025ff012c000a0a0a2825ff0225ff0325ff040e052500052c000a0a0a0025ff0625ff070e0525ff082500092369040a2369060b25000c0e0525ff0d25ff0e0e0525000f25001025ff1125ff123780011915`
 *   (sets E128, returns to M21).
 * - M21 F0 chunk
 *   `2e0025ff0025ff0125ff0225ff0325ff0425ff052f010a360826061200`:
 *   opcode54[8] at byte 23 (0x36/0x08), text op 38[6] at byte 25 (M21
 *   string6 `}엔딩8 [백일몽]&`), opcode18[0] at byte 27 (GO kind 0).
 * - M17 F14 opcode22[10]: the real 10-minute global gas timer.
 * M17/M19/M20 C11 siblings also end 0 but are never accepted here: the
 * terminal must be on map 21 with CURRENT function F0.
 */

/** Exact ending8 fullscreen text (M21 string6 `}엔딩8 [백일몽]&`). */
export const ENDING8_TEXT = '엔딩8 [백일몽]';

/** Ending id claimed by this route only. */
export const ENDING8_ID = 8;

/** Native automatic retry destination after GO0 (partial checkpoint reset). */
export const ENDING8_RETRY_MAP = 16;

/** Retired manual kind-0 offer previously rendered by mountGameOver.
 * Native terminal auto-resolves; kept only as a canary: the live generic
 * panel must NOT show it. Never clicked, never awaited as visible. */
export const ENDING8_RETIRED_OFFER_BUTTON = '다시 도전 (맵 16)';

/** Original ending8 source identity (static literals, see header). */
export const ENDING8_SOURCE = Object.freeze({
  mapId: 21,
  condId: 11,
  condHex: '1b',
  funcId: 0,
  funcHex: '2e0025ff0025ff0125ff0225ff0325ff0425ff052f010a360826061200',
  opcode54Byte: 23,
  opcode54Operand: 8,
  textOpByte: 25,
  gameoverOpByte: 27,
  stringId: 6,
  stringText: '}엔딩8 [백일몽]&',
  gameoverId: 0,
  timerEventBit: 110,
  setEventBits: Object.freeze([127, 128]),
  viaMapId: 110,
  viaFuncId: 0,
  viaFuncHex: '2e012c000a0a0a0125000025ff012c000a0a0a2825ff0225ff0325ff040e052500052c000a0a0a0025ff0625ff070e0525ff082500092369040a2369060b25000c0e0525ff0d25ff0e0e0525000f25001025ff1125ff123780011915',
  viaCondHex: '1b',
  viaFuncId27: 27,
  viaFuncHex27: '25ff4b0e023408310325004c2369064d25ff4e25004f2f010a377f01196e',
  timerStart: Object.freeze({ mapId: 17, funcId: 14, opcode: 22, operand: 10 }),
  profileBefore: Object.freeze([0, 0, 0]),
  profileAfter: Object.freeze([0, 1, 0]),
});

/** Proposed fresh-timeout default run budget: full first-cycle prefix
 * through map 21 plus the remaining original gas timer and
 * terminal/scheduling slack. */
export const ENDING8_TIMEOUT_MS = 1_800_000;

/**
 * The single new MODEL step (hand-copied from ending-8.json action 127; no
 * runtime `.analysis` dependency). The browser waits the real wall-clock gas
 * timer on map 21 with inventory [30,31], cleared useData, until the host's
 * real expiry path sets E110/E127/E128 and dispatches the gameover-0
 * terminal on map 21.
 */
export const ENDING8_STEP127 = Object.freeze({
  n: 127,
  mapId: 21,
  action: Object.freeze({ timerExpiry: true }),
  world: null,
  eventId: null,
  after: 21,
  inv: Object.freeze([30, 31]),
  useBefore: Object.freeze([-1, -1, -1]),
  expUse: Object.freeze([-1, -1, -1]),
  expInv: Object.freeze([30, 31]),
  pend: Object.freeze({ type: 'gameover', id: 0 }),
  wait: 'gameover',
  obsEvents: Object.freeze({
    74: 1, 75: 1, 76: 1, 77: 1, 78: 1, 79: 1, 80: 1, 81: 1, 82: 1, 83: 1,
    84: 1, 85: 1, 86: 1, 87: 1, 88: 1, 89: 1, 90: 1, 91: 1, 92: 1, 93: 1,
    94: 0, 95: 0, 96: 0, 97: 0, 98: 0, 99: 0, 100: 0, 101: 0, 102: 0,
    103: 0, 104: 0, 105: 0, 106: 0, 107: 0, 108: 0, 109: 0, 110: 1,
    111: 0, 112: 1, 113: 0, 114: 0, 115: 0, 116: 0, 117: 0, 118: 0,
    119: 0, 123: 0, 127: 1, 128: 1, 132: 0, 133: 0, 134: 0, 135: 0,
    136: 0, 156: 0,
  }),
  obsKeywords: Object.freeze({ 39: 2, 40: 2, 41: 2, 42: 2, 43: 2, 44: 0 }),
});
