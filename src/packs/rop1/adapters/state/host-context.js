// @ts-check
/**
 * Shared Pack-1 host context factory, lane API registration, and ActiveLaneRegistry.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createGate } from '../../../../platform/classic/scene.js';
import { createRop1HostState } from './host-state.js';

/**
 * @typedef {object} Rop1HostContext
 * @property {any} state
 * @property {any} dom
 * @property {any} ports
 * @property {any} runtime
 * @property {any} renderer
 * @property {any} gate
 * @property {Array<() => void>} cleanups
 * @property {(fn: () => void) => (() => void) | null} addCleanup
 * @property {Record<string, (...args: any[]) => any>} api
 */

/**
 * Create the shared host context `c` consumed by every
 * `installRop1*Lane(c)` installer. The factory never touches the document:
 * host modules pass their boot-captured `dom` handles (or a prebuilt `state`).
 * @param {any} [options]
 * @returns {Rop1HostContext}
 */
export function createRop1HostContextBase(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const state = opts.state ?? createRop1HostState(opts);
  /** @type {Array<() => void>} */
  const cleanups = [];
  return {
    state,
    dom: state.dom ?? opts.dom ?? {},
    ports: opts.ports ?? {},
    runtime: opts.runtime ?? {},
    renderer: opts.renderer ?? null,
    gate: opts.gate ?? createGate(),
    cleanups,
    /**
     * @param {() => void} fn
     * @returns {(() => void) | null}
     */
    addCleanup(fn) {
      if (typeof fn !== 'function') return null;
      cleanups.push(fn);
      return fn;
    },
    api: Object.create(null),
  };
}

/**
 * Bind a lane's methods onto `c.api` so installers can expose seams without
 * another shared singleton. Non-function entries are ignored.
 * @param {any} c
 * @param {Record<string, any>} methods
 * @returns {Record<string, (...args: any[]) => any> | null}
 */
export function registerRop1LaneApi(c, methods) {
  if (!c || typeof c !== 'object') return null;
  if (!methods || typeof methods !== 'object') return c.api ?? null;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  for (const [name, method] of Object.entries(methods)) {
    if (name.length > 0 && typeof method === 'function') c.api[name] = method;
  }
  return c.api;
}

/**
 * Instance-backed lane registry replacing module-level mutable `let` slots
 * in Pack-1 host adapters. Tracks the latest active entry plus a WeakMap
 * lookup keyed by host context object.
 * @template T
 */
export class ActiveLaneRegistry {
  /** @type {T | null} */
  #active = null;
  /** @type {WeakMap<object, T>} */
  #byContext = new WeakMap();

  /**
   * @param {object | null | undefined} context
   * @param {T} entry
   * @returns {T}
   */
  set(context, entry) {
    this.#active = entry;
    if (context && typeof context === 'object') this.#byContext.set(context, entry);
    return entry;
  }

  /**
   * @param {object | null | undefined} context
   * @returns {T | null}
   */
  get(context) {
    if (!context || typeof context !== 'object') return null;
    return this.#byContext.get(context) ?? null;
  }

  /** @returns {T | null} */
  current() {
    return this.#active;
  }

  /** @param {object | null | undefined} context */
  clear(context) {
    if (context && typeof context === 'object') this.#byContext.delete(context);
  }
}
