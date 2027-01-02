// @ts-check
/* RoP4 ending screen driver (presentation + unlock + quicksave + continue).
 *
 * Guest authority: `libroomofprey4.arm32` via `.analysis/rop4/spec-endings/
 * presentation.md` section 6 and `tests/fixtures/rop4-endingscreen/
 * endingscreen-spec.json`. No VM import: this module consumes VM effects
 * (`ending{endingId,isNew}` + `quicksavePrompt{endingId}` from op111,
 * the `gameover` wait entered at the preceding op26) plus the df1588
 * catalog row (`public/assets4/content.json` `endings[]`) and the
 * host-owned scene bank. No DOM/Audio/Buffer/process/fs.
 *
 * Native path (op111 case `0x8b770` -> `SetSwitch 0x87b00` number `0x6f`
 * -> tier-1 `0x87d04` 1 operand byte -> tier-2 slot `0x87c84` -> body
 * `0x87e9c`): `SetMissionSwitch(5,1)` -> `StopSkip 0x7e72c` ->
 * `SetSwitchEndOn 0x93020` -> `SetSwitchEnd 0x92f7c` (guard
 * `(s16)id<<16 <= 0x270000 0x92f84`, maxId 39 stands; all-40 loop
 * `0x93000` -> `SetMissionSwitch(22,1) 0x92a48`; id 36 also stamps
 * `gd+0x192E`) -> `ChangeFrame(2,0xd) 0x97bc8` (auto-quicksave, same
 * call as op23 `0x8b17c`); one-frame yield, `TickMovie` 111 -> DEFAULT
 * `0x86d30`. op111 fires NO overlay, NO credits, NO gallery.
 *
 * The death overlay is the scripted predecessor op26 (width 0, case
 * `0x8b1fc` -> `LoadGameOver 0x80f6c`; drawn by `DrawGameOver 0x81864`;
 * `TickMovie` 26 -> `0x870c0`, hold while `[EventMgr+0x141] != 0xFF`).
 * Death chunks script op26 immediately before op111 in the same chunk
 * (`[..., 26, 111(id), 72, 72, 42(1)]`, e.g. `bank:358:F3` ending 19,
 * `scene:104:F4` ending 9).
 *
 * Credits are op43 ONLY (case `0x8b65c` -> `LoadStaff 0x83630` +
 * `DrawStaff 0x81e2c` / `KeyStaff 0x7e720` / `FreeStaff 0x7ff90`;
 * `TickMovie` 43 -> `0x870b0`, hold while `[EventMgr+0x77c] != 0`;
 * width 0, argless; exactly 2 corpus sites `bank:455:F0`, `bank:456:F0`).
 * Only ending 35's chunk pairs the roll with its own unlock (roll BEFORE
 * op111: `[..., 43, ..., 72, 111(35), 39]`); ending 36 splits them across
 * chunks (credits in F0's slideshow, unlock `111(36)` in F1). RoP4 keys
 * waits by opcode directly: RoP2's slot-26 and RoP3's slot-30 contracts
 * do not apply and are not ported. A credits roll every ending runs
 * through would be RoP2's shape, not this one's: `runCredits()` throws
 * unless the CURRENT chunk carries op43.
 *
 * There is NO ending image in the catalog (asserted absent: no `image` /
 * `sprite` / `bg` key in any row). The death-overlay pixels come from the
 * evt/gameover sprite pair, NOT the scene bank (the old scene-bank
 * hypothesis is refuted): `LoadGameOver 0x80f6c` binds def `0x5ff` (1535,
 * `df1535_0`) + image `0x5db` (1499, `df1499_0`) — `mov r2,#0x5f0` /
 * `mov r3,#0x5d0` + `add 0xf/0xb 0x80f84-98`, `SP_LoadSpriteRes 0xcb094`
 * into `EventMgr+0x144` (`n == 1`, so the image id is the base verbatim).
 * `DrawGameOver 0x81864` paints action `[EventMgr+0x143]` (column 0..3)
 * centred via `SP_DrawSprite_Res 0xca404`, advancing
 * `[EventMgr+0x184]` (frame) per call and rolling the column on
 * `SP_GetMaxFrame 0xc993c` overflow (`0x818ec-938`); column > 3 tails to
 * `FreeGameOver 0x809a0`, which stores `0xFF` to `[EventMgr+0x141]`
 * (`0x809b8` = the `TickMovie`-26 release) and clears `+0x143`.
 * `DrawGameOver` has no BL caller (table entry `0x8ac8`) and reads NO
 * df1588 catalog column and NO scene-bank image. This module never invents
 * pixels: `overlayCopy()` returns the copy + the resolved sprite binding
 * (or the host override when the wiring job supplies `sceneImageFor`).
 *
 * VM INTEGRATION NOTE (for the wiring job; NOT wired here):
 * - op111 and op26 hand off inside one chunk: the VM enters the `gameover`
 *   wait at op26 (`LoadGameOver`), then emits `ending{endingId,isNew}` +
 *   `profileSave` + `quicksavePrompt{endingId}` at op111. The host creates
 *   this driver at the `ending` effect with `gameoverInChunk=true` for
 *   death ids (0..34, op26 present) and `false` for gallery ids (35..39),
 *   and `creditsInChunk=true` only when the same chunk carries op43
 *   (attested: ending 35 only).
 * - Host-owned state the VM/wiring job must supply: the 11-byte 2-bit
 *   MSB bank (`createUnlockState()` shape), the `content.json` row for
 *   `endingId`, the scene-bank image resolver, and the gameover-release
 *   signal (`[EventMgr+0x141] == 0xFF`). `src/app.js` and
 *   `src/game/registry.js` are untouched by this module.
 *
 * CREDITS ROLL (op43, `src/render/rop4/credits.js`): `runCredits()` with no
 * args returns the address attestation only (legacy shape, kept byte-exact
 * for the sibling pins). `runCredits({ recordBytes, metrics })` resolves the
 * real roll — t_ko string 235 via `decodeTextBank`, 193 `;`-rows — arms the
 * live scroll state from the LIVE metrics halfwords ({m2,m4,m6,m8} read live
 * per Load/Draw, never baked) and parks in phase 'credits' (the TickMovie-43
 * hold) until the host pumps `stepCredits({ held })` to the threshold
 * (FreeStaff equivalent) or fires `releaseCredits()` (MovieSkip-43 instant
 * release). HELD 0x40000 = fast step 15 while held; a tap is at most one
 * fast frame.
 */

import {
  createRoP4CreditsState,
  describeRoP4CreditsDraw,
  releaseRoP4Credits,
  resolveRoP4CreditsRoll,
  stepRoP4Credits,
} from './credits.js';

/* Ending bank: 11 bytes, 40 ids, 2-bit MSB-first fields.
 * (`GetSwitchEnd 0x90458` -> `Get2BitSwitch 0x8fe70` over `gd+0x100`;
 * record memcpy len `0xB 0x8e2c4` into `Common+0x01`, load `0x8d530`,
 * init clears `gd+0x100..0x10A 0x938c8-8d8`. 40 ids need
 * `ceil(40*2/8) = 10` bytes minimum; the 11th byte is slack (ids 40..43,
 * never set: writer guard + 40-loop bound `0x28 0x93000`). */
export const ROP4_ENDING_BANK_BYTES = 11;
export const ROP4_ENDING_MAX_ID = 39;
export const ROP4_ENDING_COUNT = 40;
export const ROP4_ENDING_BITS = 2;
export const ROP4_ENDING_ORDER = 'msb';

/* Script ops on this path. */
export const ROP4_GAMEOVER_OP = 26;
export const ROP4_UNLOCK_OP = 111;
export const ROP4_CREDITS_OP = 43;

/* Death ids (0..34) hold the op26 gameover wait; gallery ids (35..39)
 * run through `ColEnd` frame 8 with no gameover. */
export const ROP4_DEATH_LAST_ID = 34;
export const ROP4_GALLERY_FIRST_ID = 35;

/* `ChangeFrame(2,0xd) 0x97bc8`: the auto-quicksave tail (same as op23). */
export const ROP4_QUICKSAVE_FRAME = Object.freeze([2, 0xd]);
/* The gallery is `ColEnd` frame 8 (`CE_GetAttainmentCnt 0xd31bc`,
 * `CE_PageSet 0xd3114`, `CollectDetail::PD_SetInfo 0x5397c`) — NOT
 * the gameover overlay. */
export const ROP4_GALLERY_FRAME = 8;

/* id 36 (`SetSwitchEnd(36,1)`) also does `strb 1,[gd+0x192E]`. */
export const ROP4_FLAG192E_ID = 36;
/* All-40 loop `0x93000` -> `SetMissionSwitch(22,1) 0x92a48`. */
export const ROP4_ALL_CLEAR_MISSION = 22;
/* op111 body head: `SetMissionSwitch(5,1) 0x87e9c`. */
export const ROP4_UNLOCK_MISSION = 5;

/* Only attested in-chunk credits+unlock pairing: ending 35
 * (`bank:455:F0`: roll BEFORE op111). Ending 36 splits them across
 * chunks (credits F0, unlock F1), so its unlock chunk carries no op43. */
export const ROP4_CREDITS_PAIRED_ID = 35;

/* Tails 203/211/287/288 (ids 36..39) exceed scene banks 0..171 and room
 * `bgIdx` (max 148): fingerprinted, NOT named — unmapped namespace. */
export const ROP4_GALLERY_TAIL_UNKNOWN = Object.freeze([203, 211, 287, 288]);

/* Death-overlay sprite binding (`LoadGameOver 0x80f6c` immediates). */
export const ROP4_GAMEOVER_SPR_DEF_ID = 1535;export const ROP4_GAMEOVER_IMG_ID = 1499;
export const ROP4_GAMEOVER_DEF_ASSET = 'df1535_0';
export const ROP4_GAMEOVER_IMG_ASSET = 'df1499_0';
/* Native entry points on the gameover path. */
export const ROP4_LOAD_GAMEOVER_ADDR = 0x80f6c;
export const ROP4_DRAW_GAMEOVER_ADDR = 0x81864;
export const ROP4_FREE_GAMEOVER_ADDR = 0x809a0;
/* Live `EventMgr` counter offsets (`DrawGameOver 0x81864`). */
export const ROP4_GAMEOVER_HOLD_OFF = 0x141;
export const ROP4_GAMEOVER_COLUMN_OFF = 0x143;
export const ROP4_GAMEOVER_FRAME_OFF = 0x184;
/* Last column before `FreeGameOver` (column > 3 tails `0x81960-968`). */
export const ROP4_GAMEOVER_MAX_COLUMN = 3;
/* Release word (`FreeGameOver 0x809b8` stores `0xFF` to `+0x141`). */
export const ROP4_GAMEOVER_RELEASED = 0xff;

/**
 * @param {any} id
 */
function requireEndingId(id) {
  if (!Number.isInteger(id) || id < 0 || id > ROP4_ENDING_MAX_ID) {
    throw new RangeError(`endingId: expected 0..${ROP4_ENDING_MAX_ID}, got ${id}`);
  }
  return id;
}

/* 2-bit MSB-first slot for one ending id: byte `id>>2`,
 * shift `2*(3-(id&3))` (spec-bank packing `0x8fe70`). */
/**
 * @param {any} id
 */
export function endingSlot(id) {
  requireEndingId(id);
  const byte = id >> 2;
  const shift = 2 * (3 - (id & 3));
  return { byte, shift, mask: 0x3 << shift };
}

/* Fresh 11-byte bank (mirrors init clear `gd+0x100..0x10A`). */
export function createEndingBank() {
  return new Uint8Array(ROP4_ENDING_BANK_BYTES);
}

/* Read one 2-bit field (`GetSwitchEnd 0x90458`; cond 5 `0x8bc88`
 * is true iff this is > 0). */
/**
 * @param {any} bank
 * @param {any} id
 */
export function getEndingField(bank, id) {
  requireEndingId(id);
  if (!(bank instanceof Uint8Array) || bank.length !== ROP4_ENDING_BANK_BYTES) {
    throw new TypeError(`bank: expected Uint8Array(${ROP4_ENDING_BANK_BYTES}), got ${bank?.length}`);
  }
  const { byte, shift } = endingSlot(id);
  return (bank[byte] >> shift) & 0x3;
}

/* Write one 2-bit field (`Set2BitSwitch 0x8fe70`); ids past 39 halt
 * instead of touching a neighbour byte (native guard `0x92f84`). */
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} val
 */
export function setEndingField(bank, id, val = 1) {
  requireEndingId(id);
  if (!(bank instanceof Uint8Array) || bank.length !== ROP4_ENDING_BANK_BYTES) {
    throw new TypeError(`bank: expected Uint8Array(${ROP4_ENDING_BANK_BYTES}), got ${bank?.length}`);
  }
  if (!Number.isInteger(val) || val < 0 || val > 3) {
    throw new RangeError(`val: expected 2-bit 0..3, got ${val}`);
  }
  const { byte, shift, mask } = endingSlot(id);
  bank[byte] = (bank[byte] & ~mask) | ((val & 0x3) << shift);
  return val;
}

/**
 * @param {any} id
 */
export function isDeathEnding(id) {
  requireEndingId(id);
  return id <= ROP4_DEATH_LAST_ID;
}

/**
 * @param {any} id
 */
export function isGalleryEnding(id) {
  requireEndingId(id);
  return id >= ROP4_GALLERY_FIRST_ID;
}

/* Credits roll is reachable from this unlock chunk only when the chunk
 * itself carries op43 — attested for ending 35 alone. Never a generic
 * end-of-game sequence. */
/**
 * @param {any} endingId
 * @param {any} chunkHasOp43
 */
export function creditsReachable(endingId, chunkHasOp43) {
  requireEndingId(endingId);
  return chunkHasOp43 === true && endingId === ROP4_CREDITS_PAIRED_ID;
}

/* Host-owned unlock state the wiring job supplies: the 11-byte bank
 * plus the side-effect cells that ride the unlock setter (VM/save
 * sibling owns the writes; this module owns their gallery display). */
export function createUnlockState() {
  return { bank: createEndingBank(), flag192E: 0, mission5: false, mission22: false };
}

/* Apply the op111 unlock (`SetSwitchEndOn 0x93020` ->
 * `SetSwitchEnd 0x92f7c`): latch the 2-bit slot to 1, stamp
 * `gd+0x192E` on id 36, set mission 22 when all 40 read nonzero
 * (40-loop `0x93000`), set mission 5 (body head `0x87e9c`).
 * Returns `{ endingId, isNew, mission22, flag192E }`. */
/**
 * @param {any} unlockState
 * @param {any} endingId
 */
export function applyUnlock(unlockState, endingId) {
  requireEndingId(endingId);
  if (!unlockState || !(unlockState.bank instanceof Uint8Array)) {
    throw new TypeError('unlockState: expected createUnlockState() shape { bank, flag192E, mission5, mission22 }');
  }
  const was = getEndingField(unlockState.bank, endingId);
  setEndingField(unlockState.bank, endingId, 1);
  unlockState.mission5 = true;
  if (endingId === ROP4_FLAG192E_ID) unlockState.flag192E = 1;
  let all = true;
  for (let id = 0; id < ROP4_ENDING_COUNT; id++) {
    if (getEndingField(unlockState.bank, id) === 0) { all = false; break; }
  }
  if (all) unlockState.mission22 = true;
  return { endingId, isNew: was === 0, mission22: unlockState.mission22, flag192E: unlockState.flag192E };
}

/* Gallery count analogue (`CE_GetAttainmentCnt 0xd31bc`: 40-loop over
 * the bank). */
/**
 * @param {any} bank
 */
export function countUnlocked(bank) {
  if (!(bank instanceof Uint8Array) || bank.length !== ROP4_ENDING_BANK_BYTES) {
    throw new TypeError(`bank: expected Uint8Array(${ROP4_ENDING_BANK_BYTES}), got ${bank?.length}`);
  }
  let n = 0;
  for (let id = 0; id < ROP4_ENDING_COUNT; id++) {
    if (getEndingField(bank, id) !== 0) n++;
  }
  return n;
}

/* One `DrawGameOver 0x81864` pump over the live counters: `frame =
 * (frame + 1) & 0xff` is stored first (`0x818f8-904`); when it exceeds
 * `maxFrame` (`SP_GetMaxFrame 0xc993c`, BL `0x81914`) the column rolls
 * (`column + 1`, `frame = 0`, `0x81920-938`). `released` is true once the
 * column passes `ROP4_GAMEOVER_MAX_COLUMN` — the native tail then runs
 * `FreeGameOver 0x809a0` (`0x81960-968`). `maxFrame` comes from the
 * sprite parse for the current column
 * (`tests/fixtures/rop4-endingscreen/gameover-columns.json`).
 */
/**
 * @param {any} column
 */
export function advanceGameOver({ column, frame, maxFrame } = {}) {
  if (!Number.isInteger(column) || column < 0) {
    throw new RangeError(`column: expected u8 0..255, got ${column}`);
  }
  if (!Number.isInteger(frame) || frame < 0 || frame > 0xff) {
    throw new RangeError(`frame: expected u8 0..255, got ${frame}`);
  }
  if (!Number.isInteger(maxFrame)) throw new TypeError(`maxFrame: expected integer, got ${maxFrame}`);
  const next = (frame + 1) & 0xff;
  if (next > maxFrame) {
    const rolled = column + 1;
    return { column: rolled, frame: 0, released: rolled > ROP4_GAMEOVER_MAX_COLUMN };
  }
  return { column, frame: next, released: false };
}

/* Driver phases: gameover-hold (death only) -> credits (op43 chunk only)
 * -> unlock -> trailing-text -> quicksave -> done (continue). */
export const ROP4_ENDING_PHASES = Object.freeze([
  'gameover-hold', 'credits', 'unlock', 'trailing-text', 'quicksave', 'done',
]);

/* One ending driven end to end. Standalone: no VM import; the wiring
 * job feeds it the VM's `ending`/`quicksavePrompt` effects and the
 * gameover-release signal. */
export class RoP4EndingScreen {
  /**
   * @param {any} endings
   */
  constructor({ endings, sceneImageFor = null } = {}) {
    if (!Array.isArray(endings) || endings.length !== ROP4_ENDING_COUNT) {
      throw new TypeError(`endings: expected 40 catalog rows (content.json endings[]), got ${endings?.length}`);
    }
    if (sceneImageFor !== null && typeof sceneImageFor !== 'function') {
      throw new TypeError('sceneImageFor: expected function(endingId) -> host image handle, or null');
    }
    this.endings = endings;
    this.sceneImageFor = sceneImageFor;
    this.reset();
  }

  reset() {
    this.endingId = null;
    this.phase = null;
    this.gameoverReleased = false;
    this.creditsDone = false;
    this.credits = null;
    this.unlocked = null;
    this.quicksaveShown = false;
    return this;
  }

  /* Begin one ending. Death ids require the op26 gameover wait held
   * (`gameoverInChunk`); gallery ids must not carry it. `creditsInChunk`
   * is true only when the SAME chunk carries op43 (attested: id 35). */
  /**
   * @param {any} endingId
   */
  start({ endingId, gameoverInChunk = isDeathEnding(endingId), creditsInChunk = false, trailingTexts = [] } = {}) {
    requireEndingId(endingId);
    if (typeof gameoverInChunk !== 'boolean' || typeof creditsInChunk !== 'boolean') {
      throw new TypeError('start: expected boolean gameoverInChunk/creditsInChunk');
    }
    if (!Array.isArray(trailingTexts)) throw new TypeError('start: expected trailingTexts array');
    if (isDeathEnding(endingId) && !gameoverInChunk) {
      throw new RangeError(`start: death ending ${endingId} without the op26 gameover wait is unattested`);
    }
    if (isGalleryEnding(endingId) && gameoverInChunk) {
      throw new RangeError(`start: gallery ending ${endingId} with a gameover wait is unattested (no op26 on its unlock path)`);
    }
    if (creditsInChunk && endingId !== ROP4_CREDITS_PAIRED_ID) {
      throw new RangeError(`start: credits paired with ending ${endingId} is unattested (only ending 35 pairs op43 with its own unlock)`);
    }
    this.reset();
    this.endingId = endingId;
    this.trailingTexts = /** @type {any} */ ([...trailingTexts]);
    this.hasCredits = creditsInChunk;
    this.phase = gameoverInChunk ? 'gameover-hold' : (creditsInChunk ? 'credits' : 'unlock');
    return this.phase;
  }

  /* Overlay copy from the df1588 row. The image is NEVER catalog data:
   *  death endings paint the evt/gameover sprite (`df1535_0` + `df1499_0`,
   *  `LoadGameOver 0x80f6c`); the column is the live `EventMgr+0x143`
   *  action index (`DrawGameOver 0x81864`). A host resolver, when given,
   *  overrides the binding. */
  overlayCopy() {
    if (this.endingId === null) throw new Error('overlayCopy: start() an ending first');
    const row = this.endings[this.endingId];
    const image = this.sceneImageFor
      ? this.sceneImageFor(this.endingId)
      : {
        source: 'sprite',
        defAsset: ROP4_GAMEOVER_DEF_ASSET,
        imgAsset: ROP4_GAMEOVER_IMG_ASSET,
        columnRegister: 'EventMgr+0x143',
        frameRegister: 'EventMgr+0x184',
        endingId: this.endingId,
      };
    return {
      endingId: this.endingId,
      title: row.title,
      categoryLabel: row.categoryLabel,
      dsc: row.dsc,
      hint: row.hint ?? null,
      scene: row.scene,
      imageColumn: null,
      drawGameOverColumns: `action(EventMgr+0x143) of ${ROP4_GAMEOVER_DEF_ASSET}`,
      image,
    };
  }

  needsGameoverHold() {
    return this.phase === 'gameover-hold';
  }

  /* Host signal for `[EventMgr+0x141] == 0xFF` (`TickMovie` 26 release). */
  releaseGameover() {
    if (this.phase !== 'gameover-hold') throw new Error(`releaseGameover: no gameover held (phase=${this.phase})`);
    this.gameoverReleased = true;
    this.phase = this.hasCredits ? 'credits' : 'unlock';
    return this.phase;
  }

  /* op43 roll (`LoadStaff 0x83630`; hold `[EventMgr+0x77c] != 0`,
   * `TickMovie` 43 -> `0x870b0`). Throws unless this chunk carries
   * op43 — credits are not a generic end-of-game sequence.
   *
   * No args: the address attestation only (legacy shape — kept byte-exact:
   * sibling pins deepEqual it). The roll parks AND releases instantly here,
   * modelling the pre-roll host that never drove pixels.
   *
   * With `{ recordBytes, metrics }`: resolves the REAL roll (t_ko string 235,
   * 193 `;`-rows, via `decodeTextBank`) and arms the live scroll state from
   * the LIVE metrics halfwords (`{m2,m4,m6,m8}` read live per Load/Draw —
   * never baked). Parks in phase 'credits' (the TickMovie-43 hold) until the
   * host pumps `stepCredits({ held })` to the threshold (FreeStaff
   * equivalent, phase -> 'unlock') or fires `releaseCredits()` (MovieSkip-43
   * instant release, phase -> 'unlock'). Returns the attestation plus the
   * roll pins `{ rows, lineCount, threshold, scrollY0 }`. */
  /**
   * @param {any} opts
   */
  runCredits(opts = null) {
    if (this.endingId === null) throw new Error('runCredits: start() an ending first');
    if (!this.hasCredits || this.phase !== 'credits') {
      throw new Error(`runCredits: ending ${this.endingId} chunk carries no op43 — credits unreachable here`);
    }
    const receipt = {
      op: ROP4_CREDITS_OP,
      load: '0x83630',
      draw: '0x81e2c',
      key: '0x7e720',
      free: '0x7ff90',
      tickmovie: '0x870b0',
      busy: '[EventMgr+0x77c] != 0',
    };
    if (opts === null || opts === undefined) {
      this.creditsDone = true;
      this.phase = 'unlock';
      return receipt;
    }
    if (typeof opts !== 'object') throw new TypeError('runCredits: expected { recordBytes, metrics }');
    const roll = resolveRoP4CreditsRoll(opts.recordBytes);
    this.credits = createRoP4CreditsState({ roll, metrics: opts.metrics });
    return {
      ...receipt,
      text: roll.text,
      rows: roll.rows.length,
      lineCount: this.credits.lineCount,
      threshold: this.credits.threshold,
      scrollY0: this.credits.scrollY,
    };
  }

  /* Pump one DrawStaff 0x81e2c frame over the live roll: `scrollY -= step`
   *  (3; 15 while 0x40000 HELD), `counter += 1`, completion at
   *  counter >= threshold tails to the FreeStaff equivalent (busy := 0,
   *  phase -> 'unlock'). A tap (`held` true for exactly one pump) yields at
   *  most one 15px frame — it never fast-forwards the remainder. */
  /**
   * @param {any} held
   */
  stepCredits({ held = false } = {}) {
    if (this.phase !== 'credits' || this.credits === null) {
      throw new Error(`stepCredits: no live roll (phase=${this.phase}) — runCredits({ recordBytes, metrics }) first`);
    }
    const { state, events } = stepRoP4Credits(this.credits, { held });
    this.credits = state;
    if (state.done) {
      this.creditsDone = true;
      this.phase = 'unlock';
    }
    return { state, events };
  }

  /* MovieSkip slot 43 0x86968 INSTANT RELEASE: done at once, stores nothing
   *  (staffBusy stays 1 natively; host completion models FreeStaff), phase ->
   *  'unlock'. The VM tick honors the same arm by clearing the credits wait
   *  and pumping the same chunk. */
  releaseCredits() {
    if (this.phase !== 'credits' || this.credits === null) {
      throw new Error(`releaseCredits: no live roll (phase=${this.phase}) — runCredits({ recordBytes, metrics }) first`);
    }
    const { state, events, released } = releaseRoP4Credits(this.credits);
    this.credits = state;
    if (released) {
      this.creditsDone = true;
      this.phase = 'unlock';
    }
    return { released, via: 'release', events };
  }

  /* DrawStaff 0x81e2c plan for the live roll (black fill -> roll text at
   *  s16(scrollY) -> 4 band passes with rect args as labelled fallback). */
  creditsPlan() {
    if (this.phase !== 'credits' || this.credits === null) {
      throw new Error(`creditsPlan: no live roll (phase=${this.phase}) — runCredits({ recordBytes, metrics }) first`);
    }
    return describeRoP4CreditsDraw(this.credits);
  }

  /* op111 unlock step (11-byte 2-bit bank + mission-22 / +0x192E sides). */
  /**
   * @param {any} unlockState
   */
  unlock(unlockState) {
    if (this.phase !== 'unlock') throw new Error(`unlock: wrong phase (phase=${this.phase})`);
    this.unlocked = applyUnlock(unlockState, this.endingId);
    this.phase = 'trailing-text';
    return this.unlocked;
  }

  /* Trailing script text ops (72/73) + waits (16/97 tone) after the
   * unlock, before the quicksave modal. */
  completeText() {
    if (this.phase !== 'trailing-text') throw new Error(`completeText: wrong phase (phase=${this.phase})`);
    const texts = this.trailingTexts;
    this.trailingTexts = /** @type {any} */ ([]);
    this.phase = 'quicksave';
    return texts;
  }

  /* `ChangeFrame(2,0xd)`: mounts the quicksave modal (same as op23). */
  quicksave() {
    if (this.phase !== 'quicksave') throw new Error(`quicksave: wrong phase (phase=${this.phase})`);
    this.quicksaveShown = true;
    return { type: 'quicksavePrompt', endingId: this.endingId, frame: [...ROP4_QUICKSAVE_FRAME] };
  }

  /* Dismiss the modal -> continue. The dismiss routes to NEITHER title NOR
   * gallery (no such call exists on the QuickSave path): back to the owning
   * scene. The chunk then runs on; when it closes with op39 its script end
   * returns to the title menu (TickEvent 0x89480, P4-C08, outside this screen). */
  dismissQuicksave() {
    if (this.phase !== 'quicksave' || !this.quicksaveShown) {
      throw new Error(`dismissQuicksave: no quicksave modal shown (phase=${this.phase})`);
    }
    this.phase = 'done';
    return this.outcome();
  }

  outcome() {
    if (this.phase !== 'done') throw new Error(`outcome: ending not complete (phase=${this.phase})`);
    return { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: this.endingId };
  }

  /* Gallery adapter: `ColEnd` frame 8 reads the 11-byte bank through
   * the runtime `+0 cat` tabs (1 = cat0 deaths, 2 = cat{2,3},
   * 3 = cat1 clears). Tabs need the RUNTIME row (`Set_Ending 0x4ea78`
   * stride `0x18`), not the catalog `category` column — do not join on
   * them. Count served from the bank; cells/tabs stay host-owned. */
  gallery() {
    return {
      frame: ROP4_GALLERY_FRAME,
      name: 'ColEnd',
      count: 'CE_GetAttainmentCnt @0xd31bc',
      page: 'CE_PageSet @0xd3114',
      detail: 'CollectDetail::PD_SetInfo @0x5397c',
      tabs: 'runtime +0 cat (NOT catalog category)',
    };
  }
}
