/**
 * Test harness over the real modular Pack-1 (`검은방`) host lanes.
 *
 * `createRop1HostContext` builds a genuine headless Pack-1 host context from
 * `createRop1HostContextBase` + `installRop1HostStack` (the same state schema
 * and lane order production boots with) and exposes the legacy flat host
 * names the module suites read directly on the context (`c.screen`,
 * `c.session`, `c.request`, `c.timerRun`, the frame-clock words, ...) as
 * accessors backed by `c.state.*`.
 *
 * API seams published on `c.api` are delegated onto the same `c` object and
 * stay bidirectional: assigning `c.renderGame = stub` updates
 * `c.api.renderGame` (and replacing `c.api.renderGame` is visible through
 * `c.renderGame`), so lane code and tests share one live function cell.
 *
 * There is no source scraping for the context itself: every method on the
 * returned context is the real lane implementation installed by
 * `src/packs/rop1/adapters/stack.js`. The source helpers below only serve the
 * suites that assert policy-gating / catalog coverage over the host files.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP1_PACK } from '../../src/game/registry.js';
import { createRop1HostContextBase } from '../../src/packs/rop1/adapters/state.js';
import { disposeRop1HostStack, installRop1HostStack } from '../../src/packs/rop1/adapters/stack.js';

/** Repository root (this file lives at `tests/helpers/`). */
const ROP1_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Default read location for a browserless harness. */
const ROP1_DEFAULT_HREF = 'http://127.0.0.1/';

/**
 * Deterministic repo-relative source list for Pack-1 host coverage suites:
 * the canonical entrypoint/descriptor plus every host lane module (alphabetical
 * after the two pack roots, matching a sorted `readdirSync` of `host/`).
 */
export const ROP1_HOST_SOURCE_FILES = Object.freeze([
  'src/packs/rop1/index.js',
  'src/packs/rop1/descriptor.js',
  'src/packs/rop1/adapters/audio.js',
  'src/packs/rop1/adapters/boot.js',
  'src/packs/rop1/adapters/choice-terminal.js',
  'src/packs/rop1/adapters/chrome-frame.js',
  'src/packs/rop1/adapters/dialogue-reveal.js',
  'src/packs/rop1/adapters/frame-loop.js',
  'src/packs/rop1/adapters/input-router.js',
  'src/packs/rop1/adapters/keyboard-router.js',
  'src/packs/rop1/adapters/menus-secondary.js',
  'src/packs/rop1/adapters/minigames.js',
  'src/packs/rop1/adapters/minimap-hud.js',
  'src/packs/rop1/adapters/options-saves.js',
  'src/packs/rop1/adapters/room-paint.js',
  'src/packs/rop1/adapters/session-actions.js',
  'src/packs/rop1/adapters/session.js',
  'src/packs/rop1/adapters/stack.js',
  'src/packs/rop1/adapters/state.js',
  'src/packs/rop1/adapters/title-front.js',
  'src/packs/rop1/adapters/world-input.js',
]);

/**
 * The 19 modular Pack-1 host lane files (basenames under `host/`), in the same
 * deterministic order as their `ROP1_HOST_SOURCE_FILES` entries.
 */
export const ROP1_HOST_LANE_FILES = Object.freeze([
  'audio.js',
  'boot.js',
  'choice-terminal.js',
  'chrome-frame.js',
  'dialogue-reveal.js',
  'frame-loop.js',
  'input-router.js',
  'keyboard-router.js',
  'menus-secondary.js',
  'minigames.js',
  'minimap-hud.js',
  'options-saves.js',
  'room-paint.js',
  'session-actions.js',
  'session.js',
  'stack.js',
  'state.js',
  'title-front.js',
  'world-input.js',
]);

/**
 * State domains whose leaves are mirrored as flat legacy names on `c`.
 * `dom` is included because the boot-captured handles were module-level
 * constants in app.js; `policy` is handled separately (`value` -> `policy`).
 */
const ROP1_STATE_DOMAIN_ORDER = Object.freeze([
  'dom',
  'assets',
  'screen',
  'session',
  'choice',
  'terminal',
  'acquire',
  'options',
  'secondary',
  'quicksave',
  'title',
  'timers',
  'minigame',
  'menu',
  'input',
  'chrome',
  'inspector',
  'audio',
]);

/**
 * API names whose flat `c` cell is a live object owned by the boot lane rather
 * than a callable seam; never shadow them with the `c.api.<name>()` getter.
 */
const ROP1_NON_API_FLAT_NAMES = new Set(['renderer', 'storage']);

/**
 * Shared singletons published simultaneously on `c.api`, `c.runtime`,
 * `c.ports`, and the flat `c.<name>` cell; keeping them synchronized avoids
 * split-brain when a lane reads one bucket and a test writes another.
 */
const ROP1_SHARED_SINGLETONS = Object.freeze([
  'pack1FrameDelivery',
  'pack1Gesture',
  'audioOwner',
  'paintOwner',
  'nativeMenu',
  'minimapController',
  'placedSprites',
  'portraits',
]);

/** Legacy flat names with no `c.state` owner (writable slots on `c`). */
const ROP1_EXTRA_FLAT_DEFAULTS = Object.freeze({
  minimapModalOpen: false,
});

/**
 * Options consumed while building/installing the context. They are applied
 * before the alias layers exist and must not be re-assigned afterwards (a
 * structural `null` means "use the factory default", not "erase the seam").
 */
const ROP1_CONTEXT_OPTIONS = new Set([
  'installStack',
  'state',
  'dom',
  'ports',
  'runtime',
  'renderer',
  'gate',
  'patchPolicy',
  'policy',
  'canvas',
  'doc',
  'win',
  'token',
  'sessionAbort',
  'sessionSignal',
  'storage',
  'startBtn',
  'newcycleBtn',
  'INSPECT',
  'href',
  'search',
  'hostOptions',
  'createChoicePaintTracker',
  'initOverviewPresentation',
  'api',
  'cOverrides',
  'GAME_PACK',
  'gamePack',
  'Date',
  'performance',
  'requestAnimationFrame',
  'cancelAnimationFrame',
]);

/** @param {any} [partial] @returns {any} */
export function makeStubCtx(partial = {}) {
  const noop = () => {};
  return {
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, stroke: noop,
    fill: noop, fillText: noop, measureText: () => ({ width: 10 }), clearRect: noop,
    setTransform: noop, translate: noop, scale: noop, rotate: noop, rect: noop,
    roundRect: noop, clip: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '',
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
    ...partial,
  };
}

/** @param {any} [partial] @returns {any} */
export function makeStubCanvas(partial = {}) {
  const ctx = makeStubCtx(partial.ctx ?? {});
  return {
    width: 240,
    height: 400,
    dataset: {},
    getContext: () => ctx,
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
    ...partial,
    ctx,
  };
}

/** @param {any} [partial] @returns {any} */
export function makeStubRenderer(partial = {}) {
  return {
    ctx: makeStubCtx(),
    presentation: null,
    loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }),
    clearCache() {},
    clearImageCache() {},
    ...partial,
  };
}

/**
 * Read a module file plus every `.js` submodule in its sibling `<stem>/` dir
 * (recursive, sorted) so source-coverage suites stay split-aware.
 * @param {string} absFile
 * @returns {string}
 */
function readModuleTree(absFile) {
  const parts = [fs.readFileSync(absFile, 'utf8')];
  if (absFile.endsWith('.js')) {
    const subDir = absFile.slice(0, -3);
    if (fs.existsSync(subDir) && fs.statSync(subDir).isDirectory()) {
      /** @param {string} dir */
      const collect = (dir) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) collect(full);
          else if (entry.isFile() && entry.name.endsWith('.js')) parts.push(fs.readFileSync(full, 'utf8'));
        }
      };
      collect(subDir);
    }
  }
  return parts.join('\n');
}

/**
 * Read one Pack-1 host file (repo-relative path) as UTF-8, appending any split
 * submodules under its sibling `<stem>/` directory.
 * @param {string} relPath
 * @returns {string}
 */
export function readRop1HostFile(relPath) {
  if (typeof relPath !== 'string' || relPath.length === 0) {
    throw new TypeError('readRop1HostFile(relPath) requires a repo-relative path string');
  }
  if (path.isAbsolute(relPath)) {
    throw new Error(`readRop1HostFile expects a repo-relative path: ${relPath}`);
  }
  const absolute = path.resolve(ROP1_REPO_ROOT, relPath);
  const relative = path.relative(ROP1_REPO_ROOT, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`readRop1HostFile refuses to escape the repo root: ${relPath}`);
  }
  return readModuleTree(absolute);
}

/**
 * Read and concatenate every Pack-1 entrypoint/host source in deterministic
 * order (`\n` separated) for policy-gating and catalog coverage assertions.
 * @returns {string}
 */
export function readRop1HostSources() {
  return ROP1_HOST_SOURCE_FILES.map((relPath) => readRop1HostFile(relPath)).join('\n');
}

/**
 * Read every modular Pack-1 host lane as a `{ name, text }` pair.
 * @param {string} [root] repository root (defaults to this helper's checkout)
 * @returns {{ name: string, text: string }[]}
 */
export function readRop1HostLaneSources(root = ROP1_REPO_ROOT) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('readRop1HostLaneSources(root) requires a non-empty repo root string');
  }
  return ROP1_HOST_LANE_FILES.map((name) => ({
    name,
    text: readModuleTree(path.resolve(root, 'src', 'packs', 'rop1', 'adapters', name)),
  }));
}

/**
 * Yield to the microtask queue `ticks` times so promise chains drain.
 * @param {number} [ticks]
 * @returns {Promise<void>}
 */
export async function settle(ticks = 24) {
  for (let i = 0; i < ticks; i += 1) await Promise.resolve();
}

/**
 * Synthetic logical touch pointer event for host input suites.
 * @param {number} [id]
 * @param {number} [x]
 * @param {number} [y]
 * @param {boolean | Record<string, any>} [isPrimary] primary flag or extra fields
 * @returns {any}
 */
export function pointer(id = 7, x = 30, y = 50, isPrimary = undefined) {
  const extra = isPrimary && typeof isPrimary === 'object' ? isPrimary : { isPrimary };
  return {
    pointerId: id,
    pointerType: 'touch',
    clientX: x,
    clientY: y,
    button: 0,
    preventDefault() {},
    stopImmediatePropagation() {},
    target: {},
    ...extra,
  };
}

/**
 * @param {any} win
 * @param {'href' | 'search'} key
 * @returns {string}
 */
function readRop1LocationPart(win, key) {
  const value = win?.location?.[key] ?? globalThis.location?.[key];
  if (key === 'search') return typeof value === 'string' ? value : '';
  return typeof value === 'string' && value.length > 0 ? value : ROP1_DEFAULT_HREF;
}

/**
 * Runtime ports are deep-frozen in production; keep a mutable shallow copy so
 * the boot lane can publish its mirrors (`gamePack`, `renderer`, ...).
 * @param {any} ports
 * @returns {Record<string, any>}
 */
function resolveRop1Ports(ports) {
  if (!ports || typeof ports !== 'object') return {};
  try {
    return Object.isExtensible(ports) ? ports : { ...ports };
  } catch {
    /* expected: proxy-backed ports reject an extensibility probe */
    return {};
  }
}

/**
 * Define one legacy flat name as a live accessor over `c.state.<bucket>.<field>`.
 * @param {any} target
 * @param {string} name
 * @param {string} bucketName
 * @param {string} field
 * @returns {boolean}
 */
function defineRop1StateAlias(target, name, bucketName, field) {
  const existing = Object.getOwnPropertyDescriptor(target, name);
  if (existing && existing.configurable === false) return false;
  Object.defineProperty(target, name, {
    configurable: true,
    enumerable: true,
    get() {
      const state = target.state;
      const bucket = state && typeof state === 'object' ? state[bucketName] : null;
      return bucket && typeof bucket === 'object' ? bucket[field] : undefined;
    },
    set(value) {
      if (!target.state || typeof target.state !== 'object') target.state = {};
      let bucket = target.state[bucketName];
      if (!bucket || typeof bucket !== 'object') {
        bucket = {};
        target.state[bucketName] = bucket;
      }
      bucket[field] = value;
    },
  });
  return true;
}

/**
 * Mirror every state leaf from the 18 non-policy domains (plus the policy
 * override slot) onto `c`. The getters read the live bucket on every access,
 * so a wholesale `c.state` replacement is still observed.
 * @param {any} c
 * @returns {Set<string>} flat names owned by the state alias layer
 */
function installRop1StateAliases(c) {
  const owned = new Set();
  const state = c.state;
  if (!state || typeof state !== 'object') return owned;
  for (const bucketName of ROP1_STATE_DOMAIN_ORDER) {
    const bucket = state[bucketName];
    if (!bucket || typeof bucket !== 'object') continue;
    for (const field of Object.keys(bucket)) {
      if (owned.has(field)) continue;
      if (Object.prototype.hasOwnProperty.call(c, field)) continue;
      if (defineRop1StateAlias(c, field, bucketName, field)) owned.add(field);
    }
  }
  if (state.policy && typeof state.policy === 'object' && !owned.has('policy')) {
    if (!Object.prototype.hasOwnProperty.call(c, 'policy')
      && defineRop1StateAlias(c, 'policy', 'policy', 'value')) {
      owned.add('policy');
    }
  }
  return owned;
}

/**
 * Delegate every callable seam on `c.api` to the same flat name on `c`.
 * Bidirectional accessor: reads the live API cell, writes it back, so
 * `c.frameLoop = spy` and `c.api.frameLoop = spy` are the same operation.
 * @param {any} c
 * @param {Set<string>} stateNames
 * @returns {Set<string>} flat names owned by the API delegate layer
 */
function installRop1ApiAliases(c, stateNames) {
  const owned = new Set();
  const api = c.api;
  if (!api || typeof api !== 'object') return owned;
  for (const name of Object.keys(api)) {
    if (stateNames.has(name)) continue;
    if (ROP1_NON_API_FLAT_NAMES.has(name)) continue;
    if (Object.prototype.hasOwnProperty.call(c, name)) continue;
    const existing = Object.getOwnPropertyDescriptor(c, name);
    if (existing && existing.configurable === false) continue;
    Object.defineProperty(c, name, {
      configurable: true,
      enumerable: true,
      get() {
        return c.api ? c.api[name] : undefined;
      },
      set(value) {
        if (c.api && typeof c.api === 'object') c.api[name] = value;
      },
    });
    owned.add(name);
  }
  return owned;
}

/**
 * Install synchronized flat accessors for the shared singletons
 * (`ROP1_SHARED_SINGLETONS`) so `c.<name>`, `c.api.<name>`, `c.runtime.<name>`,
 * and `c.ports.<name>` stay one live cell however a lane or a test writes it.
 * `paintOwner` is special: `c.api.paintOwner` must remain a function
 * (`() => paintOwnerObj`) because callers invoke `c.api.paintOwner()` and
 * `ownerOf(c, 'paintOwner')`, while the flat cell reads the runtime/ports
 * object directly.
 * @param {any} c
 * @returns {Set<string>} flat names owned by the singleton layer
 */
function installRop1SharedSingletons(c) {
  const owned = new Set();
  for (const name of ROP1_SHARED_SINGLETONS) {
    const existing = Object.getOwnPropertyDescriptor(c, name);
    if (existing && existing.configurable === false) continue;
    try {
      if (name === 'paintOwner') {
        Object.defineProperty(c, name, {
          configurable: true,
          enumerable: true,
          get() {
            return c.runtime?.paintOwner !== undefined
              ? c.runtime.paintOwner
              : (c.ports?.paintOwner !== undefined
                ? c.ports.paintOwner
                : (typeof c.api?.paintOwner === 'function' ? c.api.paintOwner() : c.api?.paintOwner));
          },
          set(value) {
            try {
              if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = value;
            } catch {
              /* expected: a frozen runtime scope keeps its own paint seam */
            }
            try {
              if (c.ports && typeof c.ports === 'object') c.ports.paintOwner = value;
            } catch {
              /* expected: a frozen port bundle keeps its own paint seam */
            }
            const resolvePaintOwner = () => {
              if (value === null || value === undefined) return null;
              if (typeof value !== 'function') return value;
              try {
                return value() ?? value;
              } catch {
                return null;
              }
            };
            const paintOwnerBusy = () => resolvePaintOwner()?.busy?.() === true;
            const paintOwnerIsOwner = (token) => resolvePaintOwner()?.isOwner?.(token) === true;
            if (c.api && typeof c.api === 'object') {
              c.api.paintOwner = typeof value === 'function' ? value : () => value;
              c.api.paintOwnerBusy = paintOwnerBusy;
              c.api.isPaintBusy = paintOwnerBusy;
              c.api.paintOwnerIsOwner = paintOwnerIsOwner;
            }
            try {
              if (c.ports && typeof c.ports === 'object') {
                c.ports.paintOwnerBusy = paintOwnerBusy;
                c.ports.isPaintBusy = paintOwnerBusy;
                c.ports.paintOwnerIsOwner = paintOwnerIsOwner;
              }
            } catch {
              /* expected: a frozen port bundle keeps its own paint seams */
            }
          },
        });
      } else {
        Object.defineProperty(c, name, {
          configurable: true,
          enumerable: true,
          get() {
            if (c.api && typeof c.api === 'object' && name in c.api && c.api[name] !== undefined) {
              return c.api[name];
            }
            if (c.runtime && typeof c.runtime === 'object' && name in c.runtime && c.runtime[name] !== undefined) {
              return c.runtime[name];
            }
            return c.ports?.[name];
          },
          set(value) {
            if (c.api && typeof c.api === 'object') c.api[name] = value;
            try {
              if (c.runtime && typeof c.runtime === 'object') c.runtime[name] = value;
            } catch {
              /* expected: a frozen runtime scope keeps its own singleton seam */
            }
            try {
              if (c.ports && typeof c.ports === 'object') c.ports[name] = value;
            } catch {
              /* expected: a frozen port bundle keeps its own singleton seam */
            }
            if (name === 'audioOwner' && c.api && typeof c.api === 'object') {
              c.api.getAudioOwner = () => value;
            }
            if (name === 'nativeMenu' && c.state?.menu && typeof c.state.menu === 'object') {
              c.state.menu.nativeMenu = value;
            }
          },
        });
      }
    } catch {
      /* expected: a sealed host context rejects a late singleton alias */
      continue;
    }
    owned.add(name);
  }
  return owned;
}

/**
 * Add legacy writable slots that have no `c.state` owner.
 * @param {any} c
 * @param {Set<string>} owned
 * @returns {void}
 */
function installRop1ExtraFlatNames(c, owned) {
  for (const [name, value] of Object.entries(ROP1_EXTRA_FLAT_DEFAULTS)) {
    if (owned.has(name)) continue;
    if (Object.prototype.hasOwnProperty.call(c, name)) continue;
    Object.defineProperty(c, name, {
      configurable: true,
      enumerable: true,
      writable: true,
      value,
    });
    owned.add(name);
  }
}

/**
 * Minimal browser seams for callers that skip the lane install (lane suites
 * that install individual modules manually). Never shadows a real API seam.
 * @param {any} c
 * @returns {void}
 */
function installRop1FallbackSeams(c) {
  const fallbacks = {
    eventLogicalPoint: () => null,
    notify: () => {},
    reportError: () => {},
    setMarginTapHandler: () => {},
    isPrimaryPointerButton: (event) => !!event && event.button === 0,
    fetchJson: async () => null,
    locationHref: () => readRop1LocationPart(c.win, 'href'),
    locationSearch: () => readRop1LocationPart(c.win, 'search'),
    mkButton: () => null,
    clampTouchToFrame: (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return {
        x: Math.min(239, Math.max(0, Math.floor(x))),
        y: Math.min(399, Math.max(0, Math.floor(y))),
      };
    },
    restoreActivePolicy: () => {},
  };
  for (const [name, fn] of Object.entries(fallbacks)) {
    if (Object.prototype.hasOwnProperty.call(c, name)) continue;
    Object.defineProperty(c, name, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: fn,
    });
  }
}

/**
 * Assign one flat override without flattening an accessor into dead data.
 * @param {any} c
 * @param {string} name
 * @param {any} value
 * @returns {void}
 */
function assignRop1FlatOverride(c, name, value) {
  const descriptor = Object.getOwnPropertyDescriptor(c, name);
  if (descriptor) {
    if (descriptor.configurable === false) return;
    if (descriptor.set || descriptor.writable) {
      try {
        c[name] = value;
        return;
      } catch {
        /* expected: a guarded accessor rejects an initial override */
      }
    }
  }
  try {
    Object.defineProperty(c, name, {
      configurable: true,
      enumerable: true,
      writable: true,
      value,
    });
  } catch {
    try {
      c[name] = value;
    } catch {
      /* expected: a sealed host context rejects a late override */
    }
  }
}

/**
 * Apply initial flat overrides (`screen`, `timerRun`, `renderGame`, ...) after
 * the alias layers exist; state/API names keep their live accessor wiring.
 * @param {any} c
 * @param {any} overrides
 * @returns {void}
 */
function applyRop1FlatOverrides(c, overrides) {
  for (const [name, value] of Object.entries(overrides)) {
    if (ROP1_CONTEXT_OPTIONS.has(name)) continue;
    assignRop1FlatOverride(c, name, value);
  }
  if (overrides.cOverrides && typeof overrides.cOverrides === 'object') {
    for (const [name, value] of Object.entries(overrides.cOverrides)) {
      assignRop1FlatOverride(c, name, value);
    }
  }
}

/**
 * Build a complete headless Pack-1 host context `c` and install the real
 * modular host stack on it.
 *
 * The returned object *is* the host context (not a wrapper):
 * `const c = createRop1HostContext(); c.screen = 'game';`
 *
 * @param {any} [overrides]
 * @param {any} [overrides.state] explicit `createRop1HostState` result
 * @param {any} [overrides.dom] boot-captured DOM handle bank
 * @param {any} [overrides.ports] runtime ports (defaults to a mutable `{}`)
 * @param {any} [overrides.runtime] runtime scope (`document`, `window`, ...)
 * @param {any} [overrides.renderer] renderer (defaults to a stub)
 * @param {any} [overrides.canvas] game canvas (defaults to a stub)
 * @param {any} [overrides.doc]
 * @param {any} [overrides.win]
 * @param {any} [overrides.gate]
 * @param {any} [overrides.token]
 * @param {any} [overrides.sessionAbort]
 * @param {any} [overrides.storage]
 * @param {any} [overrides.GAME_PACK] live pack descriptor (also `gamePack`)
 * @param {any} [overrides.Date] injected wall-clock constructor
 * @param {any} [overrides.performance] injected monotonic clock
 * @param {Function} [overrides.requestAnimationFrame]
 * @param {Function} [overrides.cancelAnimationFrame]
 * @param {boolean} [overrides.installStack] `false` skips `installRop1HostStack`
 * @param {any} [overrides.api] extra/replacement seams merged before delegation
 * @param {any} [overrides.cOverrides] assigned onto `c` last
 * @returns {any} the live host context `c`
 */
export function createRop1HostContext(overrides = {}) {
  const opts = overrides && typeof overrides === 'object' ? overrides : {};
  const installStack = opts.installStack !== false;
  const explicitState = opts.state && typeof opts.state === 'object' ? opts.state : null;
  const explicitCanvas = opts.canvas ?? null;
  const initialPack = opts.GAME_PACK ?? opts.gamePack ?? ROP1_PACK;

  // The base factory creates `c.state.dom` from the injected DOM bank; keep a
  // top-level `canvas` override and a provided state's DOM bucket in sync so
  // every lane that reads `c.dom.canvas` sees the same stub.
  if (explicitState) {
    if (!explicitState.dom || typeof explicitState.dom !== 'object') explicitState.dom = {};
    if (opts.dom && typeof opts.dom === 'object') {
      for (const [name, handle] of Object.entries(opts.dom)) {
        if (explicitState.dom[name] === undefined || explicitState.dom[name] === null) {
          explicitState.dom[name] = handle;
        }
      }
    }
    if (explicitCanvas && !explicitState.dom.canvas) explicitState.dom.canvas = explicitCanvas;
  }

  const domOption = explicitState
    ? explicitState.dom
    : (() => {
      const dom = opts.dom && typeof opts.dom === 'object' ? { ...opts.dom } : {};
      if (!dom.canvas && explicitCanvas) dom.canvas = explicitCanvas;
      return dom;
    })();

  const ports = resolveRop1Ports(opts.ports);
  const runtime = opts.runtime && typeof opts.runtime === 'object' ? opts.runtime : {};
  const c = createRop1HostContextBase({
    ...opts,
    state: explicitState ?? undefined,
    dom: domOption,
    ports,
    runtime,
  });

  if (!c.state.dom || typeof c.state.dom !== 'object') c.state.dom = {};
  if (!c.dom || typeof c.dom !== 'object') c.dom = c.state.dom;
  if (c.dom !== c.state.dom) {
    for (const [name, handle] of Object.entries(c.dom)) {
      if (c.state.dom[name] === undefined || c.state.dom[name] === null) {
        c.state.dom[name] = handle;
      }
    }
    c.dom = c.state.dom;
  }

  const canvas = explicitCanvas ?? c.state.dom.canvas ?? makeStubCanvas();
  // Keep the canvas in the shared DOM bucket only; the flat `canvas` alias is
  // installed below so `c.canvas` and `c.state.dom.canvas` stay one cell.
  c.state.dom.canvas = canvas;

  const renderer = opts.renderer ?? c.renderer ?? makeStubRenderer({ ctx: canvas.getContext?.('2d') });
  c.renderer = renderer;

  c.doc = opts.doc ?? null;
  c.win = opts.win ?? null;
  c.ROP1_PACK = ROP1_PACK;
  c.INSPECT = opts.INSPECT ?? false;
  c.token = opts.token ?? 1;
  c.sessionAbort = opts.sessionAbort ?? new AbortController();
  c.sessionSignal = c.sessionAbort?.signal ?? null;
  c.listenerOpts = { signal: c.sessionSignal };
  c.captureOpts = { capture: true, signal: c.sessionSignal };
  c.patchPolicy = opts.patchPolicy ?? opts.policy ?? c.state.policy?.value ?? null;
  c.startBtn = opts.startBtn ?? null;
  c.newcycleBtn = opts.newcycleBtn ?? null;
  c.started = false;
  c.booted = false;
  c.disposed = false;
  if (opts.storage !== undefined) c.storage = opts.storage;

  // Publish the same runtime seams `createRop1SessionHost` installs before
  // boot, so lanes that resolve the document/window/location find them here.
  const liveRuntime = c.runtime && typeof c.runtime === 'object' ? c.runtime : (c.runtime = {});
  try {
    if (c.doc && !liveRuntime.document) liveRuntime.document = c.doc;
    if (c.win && !liveRuntime.window) liveRuntime.window = c.win;
    liveRuntime.gamePack = initialPack;
    if (typeof liveRuntime.search !== 'string') {
      liveRuntime.search = typeof opts.search === 'string'
        ? opts.search
        : readRop1LocationPart(c.win, 'search');
    }
    if (typeof liveRuntime.href !== 'string') {
      liveRuntime.href = typeof opts.href === 'string' && opts.href.length > 0
        ? opts.href
        : readRop1LocationPart(c.win, 'href');
    }
  } catch {
    /* expected: a frozen runtime scope keeps its own seams */
  }
  try {
    if (c.ports && typeof c.ports === 'object') c.ports.gamePack = initialPack;
  } catch {
    /* expected: a frozen port bundle keeps its own pack seam */
  }
  if (c.state?.session && Number.isInteger(initialPack?.id)) {
    c.state.session.gamePackId = initialPack.id;
  }
  if (opts.Date !== undefined) {
    c.Date = opts.Date;
    if (typeof opts.Date?.now === 'function') {
      try {
        liveRuntime.dateNow = () => opts.Date.now();
      } catch {
        /* expected: a frozen runtime scope keeps its own clock seam */
      }
    }
  }
  if (opts.performance !== undefined) {
    c.performance = opts.performance;
    if (typeof opts.performance?.now === 'function') {
      try {
        liveRuntime.perfNow = () => opts.performance.now();
      } catch {
        /* expected: a frozen runtime scope keeps its own clock seam */
      }
    }
  }
  if (opts.requestAnimationFrame !== undefined) {
    c.requestAnimationFrame = opts.requestAnimationFrame;
    if (typeof opts.requestAnimationFrame === 'function') {
      try {
        liveRuntime.requestAnimationFrame = opts.requestAnimationFrame;
      } catch {
        /* expected: a frozen runtime scope keeps its own frame seam */
      }
    }
  }
  if (opts.cancelAnimationFrame !== undefined) {
    c.cancelAnimationFrame = opts.cancelAnimationFrame;
    if (typeof opts.cancelAnimationFrame === 'function') {
      try {
        liveRuntime.cancelAnimationFrame = opts.cancelAnimationFrame;
      } catch {
        /* expected: a frozen runtime scope keeps its own frame seam */
      }
    }
  }
  Object.defineProperty(c, 'GAME_PACK', {
    configurable: true,
    enumerable: true,
    get() {
      return c.ports?.gamePack ?? c.runtime?.gamePack ?? ROP1_PACK;
    },
    set(value) {
      try {
        if (c.ports && typeof c.ports === 'object') c.ports.gamePack = value;
      } catch {
        /* expected: a frozen port bundle keeps its own pack seam */
      }
      try {
        if (c.runtime && typeof c.runtime === 'object') c.runtime.gamePack = value;
      } catch {
        /* expected: a frozen runtime scope keeps its own pack seam */
      }
      if (c.state?.session && value && Number.isInteger(value.id)) {
        c.state.session.gamePackId = value.id;
      }
    },
  });

  // Seed caller-supplied shared singletons into the runtime/ports buckets
  // the lane installers read first, so they reuse the supplied handle
  // instead of replacing it with a lane-created default.
  for (const name of ROP1_SHARED_SINGLETONS) {
    if (!Object.prototype.hasOwnProperty.call(opts, name)) continue;
    try {
      liveRuntime[name] = opts[name];
    } catch {
      /* expected: a frozen runtime scope keeps its own singleton seam */
    }
    try {
      if (c.ports && typeof c.ports === 'object') c.ports[name] = opts[name];
    } catch {
      /* expected: a frozen port bundle keeps its own singleton seam */
    }
  }

  if (installStack) installRop1HostStack(c);

  if (opts.api && typeof opts.api === 'object') {
    if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
    Object.assign(c.api, opts.api);
  }

  // Synchronize the shared singletons before the state/API alias layers so
  // neither layer shadows the flat cells installed here.
  const singletonNames = installRop1SharedSingletons(c);
  const stateNames = installRop1StateAliases(c);
  const apiNames = installRop1ApiAliases(c, new Set([...singletonNames, ...stateNames]));
  const owned = new Set([...singletonNames, ...stateNames, ...apiNames]);
  installRop1ExtraFlatNames(c, owned);
  installRop1FallbackSeams(c);
  applyRop1FlatOverrides(c, opts);

  return c;
}

/**
 * Serializable/browser-safe flat view over a live Pack-1 host context.
 *
 * This function is deliberately self-contained (no imports or module-level
 * references in its body) so `createRop1FlatView.toString()` can be injected
 * into a page via Playwright `addInitScript`/`evaluate` and called with the
 * host context exposed there. It returns a plain accessor object whose state
 * leaves and `c` cells stay live in both directions.
 * @param {any} c
 * @returns {any}
 */
export function createRop1FlatView(c) {
  const source = c && (typeof c === 'object' || typeof c === 'function') ? c : {};
  const state = source.state && typeof source.state === 'object' ? source.state : null;
  const view = {};
  const hasOwn = (target, name) => Object.prototype.hasOwnProperty.call(target, name);
  const bind = (name, get, set) => {
    if (hasOwn(view, name)) return;
    Object.defineProperty(view, name, {
      enumerable: true,
      configurable: true,
      get,
      set,
    });
  };
  const bucketNames = state ? Object.keys(state) : [];
  for (const bucketName of bucketNames) {
    if (bucketName === 'policy') continue;
    const bucket = state[bucketName];
    if (!bucket || typeof bucket !== 'object') continue;
    for (const field of Object.keys(bucket)) {
      bind(
        field,
        () => {
          const liveState = source.state;
          const liveBucket = liveState && typeof liveState === 'object' ? liveState[bucketName] : null;
          if (liveBucket && typeof liveBucket === 'object') return liveBucket[field];
          return source[field];
        },
        (value) => {
          const liveState = source.state && typeof source.state === 'object'
            ? source.state
            : (source.state = {});
          let liveBucket = liveState[bucketName];
          if (!liveBucket || typeof liveBucket !== 'object') {
            liveBucket = {};
            liveState[bucketName] = liveBucket;
          }
          liveBucket[field] = value;
        },
      );
    }
  }
  bind(
    'policy',
    () => {
      const liveState = source.state;
      const policy = liveState && typeof liveState === 'object' ? liveState.policy : null;
      return policy && typeof policy === 'object' ? policy.value : source.policy;
    },
    (value) => {
      const liveState = source.state && typeof source.state === 'object'
        ? source.state
        : (source.state = {});
      if (!liveState.policy || typeof liveState.policy !== 'object') {
        liveState.policy = { value: null };
      }
      liveState.policy.value = value;
    },
  );
  for (const name of Object.keys(source)) {
    bind(name, () => source[name], (value) => { source[name] = value; });
  }
  const extras = { minimapModalOpen: false };
  for (const name of Object.keys(extras)) {
    bind(
      name,
      () => (source[name] === undefined ? extras[name] : source[name]),
      (value) => { source[name] = value; },
    );
  }
  Object.defineProperty(view, '__context', {
    configurable: true,
    enumerable: false,
    get: () => source,
  });
  return view;
}

/**
 * Dispose the host stack installed by `createRop1HostContext` (idempotent —
 * safe to call twice, matching `disposeRop1HostStack`).
 * @param {any} c
 * @returns {void}
 */
export function disposeRop1HostContext(c) {
  if (!c || typeof c !== 'object') return;
  disposeRop1HostStack(c);
}
