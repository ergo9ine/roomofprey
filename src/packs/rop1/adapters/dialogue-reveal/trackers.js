// @ts-check
/**
 * Paint owner, portrait tracker, and placed-sprite frame bank.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

// ---------------------------- paint identities ---------------------------

/**
 * @typedef {object} Rop1PaintOwner
 * @property {(token: any) => boolean} begin
 * @property {(token: any) => boolean} isOwner
 * @property {() => boolean} busy
 * @property {(token: any) => boolean} finish
 * @property {() => void} reset
 */

/** Owned paint identity: an old generation finishing must never clear a
 *  newer generation's busy flag.
 * @returns {Rop1PaintOwner}
 */
export function createPaintOwner() {
  let owner = 0;
  return {
    begin(token) {
      if (owner !== 0) return false;
      owner = token;
      return true;
    },
    isOwner: (token) => owner === token,
    busy: () => owner !== 0,
    finish(token) {
      if (owner !== token) return false;
      owner = 0;
      return true;
    },
    reset() { owner = 0; },
  };
}

// ---------------------------- portrait frames ----------------------------

/**
 * @typedef {object} Rop1PortraitTracker
 * @property {(nextKey: any, nextSeq: any, frameCount: any) => number} frameFor
 * @property {(nextKey: any, faceId: any, motion: any, fullyRevealed: any, sequences: any, nativeTick: any) => { seq: any, frame: number }} expressionFor
 * @property {() => number} step
 * @property {() => void} reset
 */

/** Portrait counters are independent from MainFrame. Pack1's static
 *  _sprFaces[id]+0xc survives textbox/event/resource release; only its
 *  talking/stopped transition and draw-range normalization reset it.
 *  Other callers retain the prior single-textbox tracker contract.
 * @returns {Rop1PortraitTracker}
 */
export function createPortraitTracker({ nativePack1 = false } = {}) {
  /** @type {any} */
  let key = null;
  /** @type {any} */
  let seq = null;
  let frame = 0;
  /** @type {any} */
  let face = null;
  /** @type {any} */
  let portraitTick = null;
  const faceFrames = new Map();
  return {
    /** Current frame to draw for this dialogue/face/motion + expression
     *  sequence; resets to 0 on a new dialogue, face, motion, or
     *  talking<->stopped sequence change. Repeated calls without step()
     *  are stable (no auto-advance, stale-paint safe). */
    frameFor(nextKey, nextSeq, frameCount) {
      if (nextKey !== key || nextSeq !== seq) {
        key = nextKey;
        seq = nextSeq;
        frame = 0;
      }
      if (!Number.isInteger(frameCount) || frameCount <= 0) return 0;
      return frame % frameCount;
    },
    /** Pack1 setTextBoxWithFace installs the requested motion without
     *  touching the selected sprite counter. tickMovie changes even
     *  talking motions to their preceding stopped motion, not odd ones. */
    expressionFor(nextKey, faceId, motion, fullyRevealed, sequences, nativeTick) {
      if (!nativePack1) throw new Error('Native portrait expression requires Pack1');
      if (!Number.isInteger(nativeTick)) throw new TypeError('Native portrait tick is required');
      face = faceId;
      frame = faceFrames.get(face) ?? 0;
      if (nextKey !== key) {
        key = nextKey;
        seq = motion;
      } else if (nativeTick !== portraitTick) {
        if ((seq & 1) === 0 && fullyRevealed) {
          seq -= 1;
          frame = 0;
        } else if ((seq & 1) !== 0 && !fullyRevealed && (motion & 1) === 0) {
          seq = motion;
          frame = 0;
        }
      }
      // Rebuilding a scene within one native phase is not another tickMovie.
      portraitTick = nativeTick;
      const count = sequences?.[seq]?.frameCount;
      // SS_DrawSpriteFrame returns zero for an out-of-range frame. This
      // is not modulo: a new shorter motion can inherit a larger counter.
      if (!Number.isInteger(count) || count <= 0 || frame < 0 || frame >= count) frame = 0;
      faceFrames.set(face, frame);
      return { seq, frame };
    },
    /** Native spr+0xc increment: called only on the native cadence after
     *  an actual paint of the owning scene (never for stale/cancelled
     *  frames). */
    step() {
      frame += 1;
      if (nativePack1 && face !== null) faceFrames.set(face, frame);
      return frame;
    },
    reset() {
      key = null;
      seq = null;
      frame = 0;
      face = null;
      portraitTick = null;
      // SS_Free and SS_LoadSpriteData never write sprite+0xc: retain
      // native counters even when changing rooms, title, or sessions.
    },
  };
}

// ------------------------- placed-sprite frame bank ----------------------

/** Native placed-sprite frame bank (drawAniObj 0x3a21c + SS_DrawSpriteColl
 *  0x5cf40, direct APK disassembly in
 *  `.analysis/opencode/headless-visual-audit.md` bounded native addendum).
 *
 *  The phase lives on the LOADED RESOURCE (keyed by global resource id,
 *  `resource+0xc`), not on the local placed index: the corpus has no room
 *  with a duplicate global sprite id, so the two keyings coincide here,
 *  but the resource-key contract is kept explicit. `AniObject_SetMotion`
 *  (0x39a58) only writes local motion+0x24 and never resets the phase;
 *  normalization against the new sequence happens at draw time only.
 *  `loadEvtObj` (0x3a540..57c, calloc) installs a freshly zeroed bank on
 *  every room load, including same-room reloads.
 *
 *  Draw-phase rule per successful owned paint, in front-to-back draw
 *  order: `rendered = stored < 0 || stored >= frameCount ? 0 : stored`
 *  (0x5cf64..94), draw that frame (empty-part frames still count as a
 *  native call), then store `rendered + 1` (0x3a30c..324). Hidden objects
 *  exit at 0x3a248: no call, no advance. Empty sequences (frameCount 0)
 *  make no native call and never advance. Stale/cancelled paints commit
 *  nothing. Never a global-frame modulo; a motion-change reset happens only as
 *  Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change
 *  (AniObject_SetMotion 0x39a58 writes only placement motion+0x24), while the
 *  port clears one resource's counter when opcode 30 changes that sprite's motion. */
/** Native SS_DrawSpriteColl frame normalization (0x5cf64..94): a
 *  negative or out-of-range stored phase draws frame 0. Null when the
 *  sequence itself is empty (no native call, no advance). Pure.
 * @param {any} stored
 * @param {any} frameCount
 * @returns {any}
 */
export function normalizePlacedFrame(stored, frameCount) {
  if (!Number.isInteger(frameCount) || frameCount <= 0) return null;
  if (!Number.isInteger(stored) || stored < 0 || stored >= frameCount) return 0;
  return stored;
}

/**
 * @typedef {object} Rop1PlacedSpriteTracker
 * @property {(resourceId: any) => number} storedFor
 * @property {(resourceId: any, frameCount: any) => any} renderedFor
 * @property {(resourceId: any, rendered: any) => void} commit
 * @property {() => void} reset
 * @property {(resourceId: any) => void} resetResource
 */

/** @returns {Rop1PlacedSpriteTracker} */
export function createPlacedSpriteTracker() {
  const bank = new Map();
  return {
    /** Raw stored counter for a resource (fresh bank reads 0). */
    storedFor(resourceId) {
      return bank.has(resourceId) ? bank.get(resourceId) : 0;
    },
    /** Normalized frame the next draw of this resource/sequence paints
     *  (null when the sequence is empty: no native call). Side-effect
     *  free: repeated builds never advance. */
    renderedFor(resourceId, frameCount) {
      return normalizePlacedFrame(bank.has(resourceId) ? bank.get(resourceId) : 0, frameCount);
    },
    /** Commit one successful owned draw: store rendered+1. */
    commit(resourceId, rendered) {
      if (!Number.isInteger(rendered) || rendered < 0) return;
      bank.set(resourceId, rendered + 1);
    },
    /** Fresh room load (loadEvtObj calloc bank): every phase restarts at 0. */
    reset() {
      bank.clear();
    },
    // Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change (drawAniObj 0x3a21c keeps rec+0xc), while the port clears one resource's counter here when opcode 30 changes that sprite's motion.
    resetResource(resourceId) {
      bank.delete(resourceId);
    },
  };
}
