// @ts-check
/**
 * Pure frame clocks for legacy Tutorial Run ids and entry guide sprite sets.
 * Age counts drawn ticks from the first drawn tick.
 * A releasedAt age below the release minimum is ignored.
 */

const SUPPORTED_IDS = new Set([15, 16, 22, 23, 38, 45]);
const ENTRY_SETS = new Set([479, 481, 483, 504, 506, 507, 508, 509, 608]);

/** Minimum drawn age at which a release can close a tutorial. */
export const ROP6_TUTORIAL_RELEASE_AGE = 29;

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonNegativeInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Shared entering and closing clock for one validated age.
 * @param {number} fadeTicks
 * @param {number} age
 * @param {number|null} releasedAt
 * @returns {{done: boolean, data: number, cut: number, tagData: number, tagCut: number}}
 */
function tutorialClockFrame(fadeTicks, age, releasedAt) {
  if (releasedAt !== null && releasedAt >= ROP6_TUTORIAL_RELEASE_AGE && age >= releasedAt) {
    const offset = age - releasedAt;
    if (offset >= fadeTicks) {
      return { done: true, data: -1, cut: -1, tagData: -1, tagCut: -1 };
    }
    return {
      done: false,
      data: 2,
      cut: offset,
      tagData: offset < 2 ? 2 : -1,
      tagCut: offset < 2 ? offset + 1 : -1,
    };
  }
  let tagData = -1;
  let tagCut = -1;
  if (age === ROP6_TUTORIAL_RELEASE_AGE - 1) {
    tagData = 1;
    tagCut = 0;
  } else if (age >= ROP6_TUTORIAL_RELEASE_AGE) {
    tagData = 0;
    tagCut = (age - ROP6_TUTORIAL_RELEASE_AGE) % 20;
  }
  return {
    done: false,
    data: age <= 8 ? 0 : 1,
    cut: age <= 8 ? age : 0,
    tagData,
    tagCut,
  };
}

/**
 * Frame for one legacy Tutorial Run id at one drawn tick age.
 * @param {number} id
 * @param {number} age
 * @param {number|null} [releasedAt=null]
 * @returns {{done: boolean, data: number, cut: number, tagData: number, tagCut: number}|null}
 */
export function rop6TutorialFrame(id, age, releasedAt = null) {
  if (!SUPPORTED_IDS.has(id)) return null;
  if (!isNonNegativeInteger(age)) return null;
  if (releasedAt !== null && !isNonNegativeInteger(releasedAt)) return null;
  const fadeTicks = id === 45 || id === 38 ? 9 : 4;
  return tutorialClockFrame(fadeTicks, age, releasedAt);
}

/**
 * Frame for one entry guide sprite set at one drawn tick age.
 * Set 608 uses a nine tick exit fade and every other entry set uses four ticks.
 * @param {number} setNo
 * @param {number} age
 * @param {number|null} [releasedAt=null]
 * @returns {{done: boolean, data: number, cut: number, tagData: number, tagCut: number}|null}
 */
export function rop6EntryTutorialFrame(setNo, age, releasedAt = null) {
  if (!ENTRY_SETS.has(setNo)) return null;
  if (!isNonNegativeInteger(age)) return null;
  if (releasedAt !== null && !isNonNegativeInteger(releasedAt)) return null;
  return tutorialClockFrame(setNo === 608 ? 9 : 4, age, releasedAt);
}
