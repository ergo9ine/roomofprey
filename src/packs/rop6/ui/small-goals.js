/**
 * Pure small-goal banner timing for pack 6.
 *
 * Each tick either starts the next batch of queued goals at age 0 or advances
 * the active batch by one frame.
 * A batch uses strikeStart for A and strikeFull for B in the timing rules.
 * It uses fadeStart for C and ends when age reaches fadeStart plus 11.
 * The terminal tick shows the next batch at age -1 when one is queued.
 * It shows nothing and clears the batch when the queue is empty.
 * Duplicates are queued like any other goal.
 */

/**
 * @typedef {object} Rop6SmallGoalInput
 * @property {number} idx goal index passed through to the renderer
 * @property {string} text goal text
 * @property {number} width measured text width in px
 * @property {boolean} [complete=false] true for a completed goal
 */

/**
 * @typedef {object} Rop6SmallGoalItem
 * @property {number} idx goal index passed through to the renderer
 * @property {string} text goal text
 * @property {number} width measured text width in px
 * @property {boolean} complete true for a completed goal
 */

/**
 * @typedef {object} Rop6SmallGoalRow
 * @property {number} idx goal index passed through to the renderer
 * @property {string} text goal text
 * @property {boolean} complete true for a completed goal
 * @property {number} left background left edge in px
 * @property {number} top background top edge in px
 * @property {number} width full background width in px
 * @property {number} alpha opacity percent in the range 0 to 100
 * @property {number} strike strike width in px
 */

/**
 * @typedef {object} Rop6SmallGoalBatch
 * @property {Array<Rop6SmallGoalItem>} items goals in FIFO order
 * @property {number} age current batch age in frames
 * @property {number} strikeStart batch timing mark A
 * @property {number} strikeFull batch timing mark B
 * @property {number} fadeStart batch timing mark C
 * @property {number} terminalAge age that ends the batch
 */

/**
 * @typedef {object} Rop6SmallGoals
 * @property {function(Rop6SmallGoalInput): boolean} enqueue queue one goal
 * @property {function(): Array<Rop6SmallGoalRow>} tick advance and return rows
 * @property {function(): void} clear drop the active batch and queued goals
 */

const FIRST_TOP = 120;
const ROW_STEP = 34;
const BACKGROUND_PAD = 55;
const STRIKE_PAD = 6;

/**
 * @param {unknown} input candidate goal
 * @returns {boolean} true when input matches the enqueue contract
 */
function isValidGoal(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  if (!Number.isInteger(input.idx)) return false;
  if (typeof input.text !== 'string') return false;
  if (!Number.isInteger(input.width) || input.width < 0) return false;
  return input.complete === undefined || typeof input.complete === 'boolean';
}

/**
 * @param {Rop6SmallGoalInput} input validated goal
 * @returns {Rop6SmallGoalItem} stored copy with a boolean complete flag
 */
function normalizeGoal(input) {
  return {
    idx: input.idx,
    text: input.text,
    width: input.width,
    complete: input.complete === true,
  };
}

/**
 * @param {Array<Rop6SmallGoalItem>} items goals in FIFO order
 * @param {number} age starting batch age in frames
 * @returns {Rop6SmallGoalBatch} batch with its timing marks
 */
function makeBatch(items, age) {
  const strikeStart = 12 + 2 * (items.length - 1);
  const strikeFull = strikeStart + 21;
  const anyComplete = items.some((item) => item.complete);
  const fadeStart = strikeFull + (anyComplete ? 31 : 51);
  return {
    items,
    age,
    strikeStart,
    strikeFull,
    fadeStart,
    terminalAge: fadeStart + 11,
  };
}

/**
 * @param {number} age batch age in frames
 * @param {number} index row index within the batch
 * @param {number} fadeStart batch timing mark C
 * @returns {number} opacity percent in the range 0 to 100
 */
function alphaFor(age, index, fadeStart) {
  const fadeIn = 10 * (age - 2 * index);
  const fadeOut = 100 - 10 * (age - fadeStart);
  return Math.max(0, Math.min(100, Math.min(fadeIn, fadeOut)));
}

/**
 * @param {Rop6SmallGoalItem} item stored goal
 * @param {number} age batch age in frames
 * @param {Rop6SmallGoalBatch} batch active batch timing
 * @returns {number} strike width in px for this frame
 */
function strikeFor(item, age, batch) {
  if (!item.complete || age < batch.strikeStart + 12) return 0;
  const fullStrike = item.width + STRIKE_PAD;
  if (age >= batch.strikeFull) return fullStrike;
  const step = Math.floor(fullStrike / 20);
  return step * (age - batch.strikeStart - 11);
}

/**
 * @param {Rop6SmallGoalItem} item stored goal
 * @param {number} index row index within the batch
 * @param {Rop6SmallGoalBatch} batch active batch timing
 * @returns {Rop6SmallGoalRow} flat row for the renderer
 */
function rowFor(item, index, batch) {
  const fullWidth = item.width + BACKGROUND_PAD;
  const localAge = Math.max(0, batch.age - 2 * index);
  const left = Math.min(0, -fullWidth + Math.floor(fullWidth / 10) * localAge);
  return {
    idx: item.idx,
    text: item.text,
    complete: item.complete,
    left,
    top: FIRST_TOP + ROW_STEP * index,
    width: fullWidth,
    alpha: alphaFor(batch.age, index, batch.fadeStart),
    strike: strikeFor(item, batch.age, batch),
  };
}

/**
 * @param {Rop6SmallGoalBatch} batch active batch
 * @returns {Array<Rop6SmallGoalRow>} flat rows for the current frame
 */
function rowsForBatch(batch) {
  return batch.items.map((item, index) => rowFor(item, index, batch));
}

/**
 * Create a stateful small-goal banner model.
 * Enqueue copies a goal into the FIFO queue and returns false for invalid
 * input without changing state.
 * Tick starts up to two queued goals at age 0 when idle.
 * Tick advances an active batch by one frame and handles its terminal frame.
 * Clear drops the active batch and every queued goal.
 * @returns {Rop6SmallGoals} enqueue and tick and clear functions
 */
export function createRop6SmallGoals() {
  /** @type {Array<Rop6SmallGoalItem>} */
  let queue = [];
  /** @type {Rop6SmallGoalBatch|null} */
  let batch = null;

  /**
   * @param {number} age starting age for the next queued batch
   * @returns {void}
   */
  function startBatch(age) {
    batch = makeBatch(queue.splice(0, 2), age);
  }

  /**
   * @param {Rop6SmallGoalInput} input goal to queue
   * @returns {boolean} true when the goal was queued
   */
  function enqueue(input) {
    if (!isValidGoal(input)) return false;
    queue.push(normalizeGoal(input));
    return true;
  }

  /**
   * @returns {Array<Rop6SmallGoalRow>} rows shown on this frame
   */
  function tick() {
    if (!batch) {
      if (queue.length === 0) return [];
      startBatch(0);
      return rowsForBatch(batch);
    }
    batch.age += 1;
    if (batch.age < batch.terminalAge) return rowsForBatch(batch);
    if (queue.length === 0) {
      batch = null;
      return [];
    }
    startBatch(-1);
    return rowsForBatch(batch);
  }

  /**
   * @returns {void}
   */
  function clear() {
    queue = [];
    batch = null;
  }

  return { enqueue, tick, clear };
}
