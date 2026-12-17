// @ts-check
/**
 * Pure modal/form stack state machine shared by the browser hosts.
 *
 * The stack is renderer-agnostic: it owns ordering, modal suppression, back
 * dispatch and focus-trap decisions only. No DOM, canvas or pack imports.
 */

/**
 * @typedef {object} FormStackEntry
 * @property {number} id Monotonic 1-based entry id.
 * @property {string} key Caller key (coerced to string).
 * @property {string | number | null} formId Optional native form id.
 * @property {boolean} modal True when entries below are suppressed.
 * @property {boolean} blocksBack True when the back gesture is consumed.
 * @property {boolean} focusTrap True when focus must stay inside the entry.
 * @property {Record<string, unknown>} payload Per-entry payload (shallow copy).
 */

/**
 * @typedef {object} FormStackSpec
 * @property {string} [key]
 * @property {string | number | null} [formId]
 * @property {boolean} [modal]
 * @property {boolean} [blocksBack]
 * @property {boolean} [focusTrap]
 * @property {Record<string, unknown>} [payload]
 */

/**
 * @typedef {object} FormStackSnapshot
 * @property {readonly FormStackEntry[]} entries
 * @property {number} size
 * @property {FormStackEntry | null} top
 * @property {number} modalTopIndex
 * @property {boolean} focusTrapped
 */

/**
 * @typedef {{ handled: false, reason: 'empty' }
 *   | { handled: true, action: 'blocked' | 'callback' | 'popped', entry: FormStackEntry }} BackDispatch
 */

/**
 * Copy a caller spec into a frozen entry. Caller objects are never mutated.
 * @param {FormStackSpec} spec
 * @param {number} id
 * @returns {FormStackEntry}
 */
function createEntry(spec, id) {
  const source = spec && typeof spec === 'object' ? spec : {};
  const payload = source.payload && typeof source.payload === 'object'
    ? { ...source.payload }
    : {};
  return Object.freeze({
    id,
    key: source.key === undefined ? '' : String(source.key),
    formId: source.formId === undefined ? null : source.formId,
    modal: Boolean(source.modal),
    blocksBack: Boolean(source.blocksBack),
    focusTrap: Boolean(source.focusTrap),
    payload,
  });
}

/**
 * Create a form stack. Every entry is copied and frozen; caller input is
 * never mutated. `onChange` receives a frozen snapshot after each mutating
 * operation (push, pop, replaceTop, closeFrom, clear, dispatchBack pop).
 * @param {{ onChange?: ((snapshot: FormStackSnapshot) => void) | null }} [options]
 */
export function createFormStack({ onChange = null } = {}) {
  /** @type {FormStackEntry[]} */
  const stack = [];
  const notifyChange = typeof onChange === 'function' ? onChange : null;
  let nextId = 1;

  /** @returns {number} Highest index with `modal === true`, or -1. */
  const modalTopIndex = () => {
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      if (stack[index].modal) return index;
    }
    return -1;
  };

  /** @returns {FormStackEntry | null} */
  const top = () => (stack.length === 0 ? null : stack[stack.length - 1]);

  /** @returns {boolean} */
  const isFocusTrapped = () => {
    const entry = top();
    return entry !== null && (entry.modal || entry.focusTrap);
  };

  /** @returns {FormStackSnapshot} */
  const snapshot = () => Object.freeze({
    entries: Object.freeze([...stack]),
    size: stack.length,
    top: top(),
    modalTopIndex: modalTopIndex(),
    focusTrapped: isFocusTrapped(),
  });

  const notify = () => {
    if (notifyChange !== null) notifyChange(snapshot());
  };

  /**
   * @param {FormStackSpec} [spec]
   * @returns {FormStackEntry}
   */
  const makeEntry = (spec = {}) => {
    const entry = createEntry(spec, nextId);
    nextId += 1;
    return entry;
  };

  /**
   * Push a copied entry and notify.
   * @param {FormStackSpec} [spec]
   * @returns {FormStackEntry}
   */
  const push = (spec = {}) => {
    const entry = makeEntry(spec);
    stack.push(entry);
    notify();
    return entry;
  };

  /** @returns {FormStackEntry | null} */
  const pop = () => {
    if (stack.length === 0) return null;
    const entry = /** @type {FormStackEntry} */ (stack.pop());
    notify();
    return entry;
  };

  /**
   * Replace the top entry, or push when empty. Notifies exactly once.
   * @param {FormStackSpec} [spec]
   * @returns {FormStackEntry}
   */
  const replaceTop = (spec = {}) => {
    if (stack.length > 0) stack.pop();
    const entry = makeEntry(spec);
    stack.push(entry);
    notify();
    return entry;
  };

  /**
   * Close the last matching entry and every entry above it.
   * @param {(entry: FormStackEntry, index: number) => boolean} predicate
   * @returns {{ closed: boolean, removed: FormStackEntry[] }}
   */
  const closeFrom = (predicate) => {
    if (typeof predicate !== 'function') throw new TypeError('closeFrom: predicate must be a function');
    let index = -1;
    for (let cursor = stack.length - 1; cursor >= 0; cursor -= 1) {
      if (predicate(stack[cursor], cursor)) {
        index = cursor;
        break;
      }
    }
    if (index < 0) return { closed: false, removed: [] };
    const removed = stack.splice(index);
    notify();
    return { closed: true, removed };
  };

  /** @returns {FormStackEntry[]} */
  const clear = () => {
    const removed = stack.splice(0);
    if (removed.length > 0) notify();
    return removed;
  };

  /** @returns {number} */
  const size = () => stack.length;

  /** @returns {readonly FormStackEntry[]} */
  const entries = () => Object.freeze([...stack]);

  /**
   * @param {(entry: FormStackEntry, index: number) => boolean} predicate
   * @returns {FormStackEntry | null}
   */
  const find = (predicate) => stack.find((entry, index) => predicate(entry, index)) ?? null;

  /**
   * @param {(entry: FormStackEntry, index: number) => boolean} predicate
   * @returns {FormStackEntry | null}
   */
  const findLast = (predicate) => {
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      if (predicate(stack[index], index)) return stack[index];
    }
    return null;
  };

  /**
   * @param {(entry: FormStackEntry, index: number) => boolean} predicate
   * @returns {boolean}
   */
  const has = (predicate) => find(predicate) !== null;

  /**
   * @param {number} index
   * @returns {boolean}
   */
  const isSuppressed = (index) => modalTopIndex() >= 0 && index < modalTopIndex();

  /**
   * Handle one back gesture.
   * @param {{ onBack?: ((entry: FormStackEntry) => void) | null }} [handlers]
   * @returns {BackDispatch}
   */
  const dispatchBack = (handlers = {}) => {
    const entry = top();
    if (entry === null) return { handled: false, reason: 'empty' };
    if (entry.blocksBack) return { handled: true, action: 'blocked', entry };
    const onBack = handlers?.onBack;
    if (typeof onBack === 'function') {
      onBack(entry);
      return { handled: true, action: 'callback', entry };
    }
    pop();
    return { handled: true, action: 'popped', entry };
  };

  return {
    push,
    pop,
    replaceTop,
    closeFrom,
    clear,
    top,
    size,
    entries,
    find,
    findLast,
    has,
    modalTopIndex,
    isSuppressed,
    isFocusTrapped,
    dispatchBack,
  };
}
