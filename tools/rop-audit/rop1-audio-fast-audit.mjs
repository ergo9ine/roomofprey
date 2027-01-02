#!/usr/bin/env node

// Selection/lifecycle host seams, not native CPU execution or audible playback.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { ROP1_PACK } from '../../src/game/registry.js';
import { createRop1HostContextBase } from '../../src/packs/rop1/adapters/state.js';
import { disposeRop1HostStack, installRop1HostStack } from '../../src/packs/rop1/adapters/stack.js';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';

const TOOL_ROOT = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(TOOL_ROOT, '../..');
const NATIVE_PATH = '.analysis/rop4/native/libroomofprey1.arm32';
const AUDITED_ROOTS = new Set();
const sha = (value) => createHash('sha256').update(value).digest('hex');
const HOST_NAMES = [
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'createAudioGuard',
  'trackKeyFor', 'ensureTrack', 'stopBgmPlayback', 'processEffects', 'gameStep',
  'syncPlacedBank', 'dialogueKeyOf', 'tickDialogueReveal',
  // Native map-BGM service/selection added to the Process (26d8ddcc, 543ce62e):
  // gameStep -> serviceNativeMapBgm -> audioOwner.serviceNativeBgm, and
  // processEffects(mapEnter) -> nativeMapBgmKey. They ARE the audio selection under
  // audit, so they are extracted, never stubbed. pendingQuickSaveIsCurrent is
  // gameStep's first (null-owner) quicksave gate and is real as well.
  'nativeMapBgmKey', 'serviceNativeMapBgm', 'pendingQuickSaveIsCurrent',
];

/** Canonical Pack-1 entrypoint/descriptor plus every modular host source. */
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

const DEFAULT_STATE_MODULE = Object.freeze({ createRop1HostContextBase });
const DEFAULT_STACK_MODULE = Object.freeze({ disposeRop1HostStack, installRop1HostStack });

function validId(id) {
  if (!Number.isInteger(id) || id < 0 || id > 8) throw new RangeError('Reviewed BGM IDs are 0..8');
}

export function nativeMapTrack(header, command = null) {
  validId(header);
  // loadResource 0x5061c..0x5062c overwrites _bgmIdx from byte zero.
  // Entry condition 1 can overwrite it before onMsgMapEvent 0x397e8.
  if (command !== null) {
    validId(command.id);
    if (![0, 1].includes(command.enabled)) throw new RangeError('Reviewed enabled flags are 0 or 1');
    return command.enabled ? `bgm:${command.id}` : 'stop';
  }
  return `bgm:${header}`;
}

/* ------------------------------------------------------------------------- *
 * Modular Pack-1 host source extraction.
 * ------------------------------------------------------------------------- */

/**
 * Build the public extraction record from `[name, body]` pairs.
 * @param {[string, string][]} entries
 * @returns {{ source: string, hashes: Record<string, string>, hashes_lf: Record<string, string> }}
 */
function extractionResult(entries) {
  const hashes = {};
  const hashesLf = {};
  for (const [name, body] of entries) {
    hashes[name] = sha(body);
    hashesLf[name] = sha(body.replace(/\r\n/g, '\n'));
  }
  return { source: entries.map(([, body]) => body).join('\n'), hashes, hashes_lf: hashesLf };
}

/**
 * Single-source extraction contract: top-level `FunctionDeclaration`s only,
 * exact declaration slice, duplicate requested names fail closed.
 * @param {string} text
 * @param {string[]} names
 * @returns {{ source: string, hashes: Record<string, string>, hashes_lf: Record<string, string> }}
 */
function extractFromSingleSource(text, names) {
  const wanted = new Set(names);
  const found = new Map();
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  for (const entry of ast.body) {
    const node = entry.type === 'ExportNamedDeclaration' ? entry.declaration : entry;
    if (node?.type !== 'FunctionDeclaration' || !wanted.has(node.id.name)) continue;
    if (found.has(node.id.name)) throw new Error(`Duplicate host function ${node.id.name}`);
    found.set(node.id.name, text.slice(...node.range));
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`Missing host function ${name}; review the seam again`);
  return extractionResult([...found]);
}

/**
 * Depth-first AST walk carrying the nearest function/program scope range.
 * @param {any} node
 * @param {any} scope
 * @param {(node: any, scope: any) => void} visit
 * @returns {void}
 */
function walkAst(node, scope, visit) {
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
  visit(node, scope);
  const scoped = node.type === 'Program' || /Function(?:Declaration|Expression)$/.test(node.type)
    || node.type === 'ArrowFunctionExpression';
  const childScope = scoped ? node : scope;
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) walkAst(child, childScope, visit);
    } else if (value && typeof value === 'object' && typeof value.type === 'string') {
      walkAst(value, childScope, visit);
    }
  }
}

/**
 * Range containment for scope-aware `const api = { ... }` resolution.
 * @param {any} scope
 * @param {any} node
 * @returns {boolean}
 */
function scopeContains(scope, node) {
  return Boolean(scope?.range && node?.range
    && scope.range[0] <= node.range[0] && node.range[1] <= scope.range[1]);
}

/**
 * Return arguments owned by `fnNode` (nested function returns are skipped).
 * @param {any} fnNode
 * @returns {any[]}
 */
function ownReturnArguments(fnNode) {
  if (fnNode.type === 'ArrowFunctionExpression' && fnNode.expression) return [fnNode.body];
  const results = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
    if (node !== fnNode && /Function(?:Declaration|Expression)$/.test(node.type)) return;
    if (node.type === 'ReturnStatement') {
      if (node.argument) results.push(node.argument);
      return;
    }
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value) visit(child);
      } else if (value && typeof value === 'object' && typeof value.type === 'string') {
        visit(value);
      }
    }
  };
  visit(fnNode.body);
  return results;
}

/**
 * Every function declaration in one module, first occurrence wins.
 * @param {any} ast
 * @returns {Map<string, any>}
 */
function collectAllFunctions(ast) {
  const declarations = new Map();
  walkAst(ast, ast, (node) => {
    if (node.type !== 'FunctionDeclaration' || !node.id?.name) return;
    if (!declarations.has(node.id.name)) declarations.set(node.id.name, node);
  });
  return declarations;
}

/**
 * Top-level function declarations in one module, first occurrence wins.
 * @param {any} ast
 * @returns {Map<string, any>}
 */
function collectTopLevelFunctions(ast) {
  const declarations = new Map();
  for (const entry of ast.body) {
    const node = entry.type === 'ExportNamedDeclaration' ? entry.declaration : entry;
    if (node?.type !== 'FunctionDeclaration' || !node.id?.name) continue;
    if (!declarations.has(node.id.name)) declarations.set(node.id.name, node);
  }
  return declarations;
}

/**
 * Resolve every `registerRop1LaneApi(c, <source>)` property in one module.
 *
 * Sources may be object literals, `const api = { ... }` identifiers,
 * factory calls whose owner returns an object literal, and `Object.assign(...)`
 * combinations (choice/terminal/acquire lanes). Spread properties and nested
 * factory lambdas are followed so the lane's published seam names are found.
 * @param {any} ast
 * @param {Map<string, any>} functions
 * @returns {any[]}
 */
function collectLaneApiProperties(ast, functions) {
  const bindings = [];
  const calls = [];
  walkAst(ast, ast, (node, scope) => {
    if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier'
      && node.init?.type === 'ObjectExpression') {
      bindings.push({ name: node.id.name, object: node.init, scope });
    }
    if (node.type === 'CallExpression' && node.callee?.type === 'Identifier'
      && node.callee.name === 'registerRop1LaneApi' && node.arguments.length >= 2) {
      calls.push({ argument: node.arguments[1], scope });
    }
  });
  const properties = [];
  const visitedObjects = new Set();
  const innermostBinding = (name, node) => {
    let best = null;
    for (const binding of bindings) {
      if (binding.name !== name || !scopeContains(binding.scope, node)) continue;
      if (!best || binding.scope.range[0] > best.scope.range[0]) best = binding;
    }
    return best;
  };
  const collectObject = (object, scopeNode, seenFunctions, depth) => {
    if (visitedObjects.has(object)) return;
    visitedObjects.add(object);
    for (const element of object.properties) {
      if (element.type === 'Property') properties.push(element);
      else if (element.type === 'SpreadElement') {
        resolveApiSource(element.argument, scopeNode, seenFunctions, depth + 1);
      }
    }
  };
  const collectFunction = (fnNode, seenFunctions, depth) => {
    if (seenFunctions.has(fnNode)) return;
    seenFunctions.add(fnNode);
    for (const argument of ownReturnArguments(fnNode)) {
      resolveApiSource(argument, fnNode, seenFunctions, depth + 1);
    }
  };
  const resolveApiSource = (node, scopeNode, seenFunctions, depth) => {
    if (!node || depth > 8) return;
    if (node.type === 'ObjectExpression') {
      collectObject(node, scopeNode, seenFunctions, depth);
      return;
    }
    if (node.type === 'Identifier') {
      const binding = innermostBinding(node.name, scopeNode ?? node);
      if (binding) collectObject(binding.object, binding.scope, seenFunctions, depth + 1);
      return;
    }
    if (node.type !== 'CallExpression') return;
    const callee = node.callee;
    if (callee?.type === 'Identifier' && functions.has(callee.name)) {
      collectFunction(functions.get(callee.name), seenFunctions, depth);
      return;
    }
    if (callee?.type === 'MemberExpression' && !callee.computed
      && callee.object?.type === 'Identifier' && callee.object.name === 'Object'
      && callee.property?.type === 'Identifier' && callee.property.name === 'assign') {
      for (const argument of node.arguments) {
        resolveApiSource(argument.type === 'SpreadElement' ? argument.argument : argument, scopeNode, seenFunctions, depth + 1);
      }
    }
  };
  for (const call of calls) resolveApiSource(call.argument, call.scope, new Set(), 0);
  return properties;
}

/**
 * Property key name for the object-literal forms used by the lane registries.
 * @param {any} property
 * @returns {string | null}
 */
function propertyName(property) {
  if (!property || property.type !== 'Property') return null;
  if (property.computed) {
    return property.key?.type === 'Literal' && typeof property.key.value === 'string'
      ? property.key.value : null;
  }
  if (property.key?.type === 'Identifier') return property.key.name;
  if (property.key?.type === 'Literal' && typeof property.key.value === 'string') return property.key.value;
  return null;
}

/**
 * Identifier callees used inside one property/declaration subtree, lexical order.
 * @param {any} node
 * @returns {string[]}
 */
function calleeIdentifiers(node) {
  const names = [];
  const seen = new Set();
  walkAst(node, node, (child) => {
    if (child.type !== 'CallExpression' && child.type !== 'NewExpression') return;
    const callee = child.callee;
    if (callee?.type !== 'Identifier' || seen.has(callee.name)) return;
    seen.add(callee.name);
    names.push(callee.name);
  });
  return names;
}

/**
 * One API property slice plus every same-module `FunctionDeclaration` its body
 * calls, so the hash covers the wrapped implementation (e.g. `gameStep` ->
 * `gameStepFor`), not only the arm. `captured` names already emitted for this
 * requested seam are never appended twice.
 * @param {string} text
 * @param {Map<string, any>} declarations
 * @param {any} property
 * @param {Set<string>} [captured]
 * @returns {string}
 */
function propertyFragment(text, declarations, property, captured = new Set()) {
  const parts = [text.slice(...property.range)];
  const appended = new Set(captured);
  for (const name of calleeIdentifiers(property.value)) {
    const declaration = declarations.get(name);
    if (!declaration || appended.has(name)) continue;
    appended.add(name);
    parts.push(text.slice(...declaration.range));
  }
  return parts.join('\n');
}

/**
 * True when one lane property merely re-exports the same-named declaration.
 * @param {any} property
 * @param {string} name
 * @returns {boolean}
 */
function isSelfAliasProperty(property, name) {
  return Boolean(property && property.value?.type === 'Identifier' && property.value.name === name);
}

/**
 * Array-source extraction for the modular lanes: top-level declarations first
 * (first occurrence in canonical file order tolerates cross-lane helper names),
 * then lane API object properties, then a same-module callee declaration.
 * @param {any[]} sources
 * @param {string[]} names
 * @returns {{ source: string, hashes: Record<string, string>, hashes_lf: Record<string, string> }}
 */
function extractFromModules(sources, names) {
  const fragments = new Map();
  for (const [index, entry] of sources.entries()) {
    const text = typeof entry === 'string' ? entry : entry?.text;
    if (typeof text !== 'string') {
      throw new TypeError(`extractHostFunctions source[${index}] requires a string or { name, text }`);
    }
    const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
    const declarations = collectTopLevelFunctions(ast);
    const functions = collectAllFunctions(ast);
    const apiProperties = collectLaneApiProperties(ast, functions);
    for (const name of names) {
      if (fragments.has(name)) continue;
      const declaration = declarations.get(name);
      const property = apiProperties.find((candidate) => propertyName(candidate) === name) ?? null;
      if (!declaration && !property) continue;
      const parts = [];
      if (declaration) parts.push(text.slice(...declaration.range));
      if (property && !isSelfAliasProperty(property, name)) {
        parts.push(propertyFragment(text, functions, property, new Set(declaration ? [name] : [])));
      }
      fragments.set(name, parts.join('\n'));
    }
  }
  const entries = names.map((name) => {
    if (!fragments.has(name)) throw new Error(`Missing host function ${name}; review the seam again`);
    return [name, fragments.get(name)];
  });
  return extractionResult(entries);
}

/**
 * Extract the audited host implementations.
 *
 * A single string keeps the strict legacy contract (top-level declarations
 * only, duplicate requested names rejected). An array of modular sources
 * (strings or `readRop1HostSources()` entries) accepts declarations and
 * `registerRop1LaneApi(c, { ... })` / `const api = { ... }` seams.
 * @param {string | any[]} source
 * @param {string[]} [names]
 * @returns {{ source: string, hashes: Record<string, string>, hashes_lf: Record<string, string> }}
 */
export function extractHostFunctions(source, names = HOST_NAMES) {
  if (typeof source === 'string') return extractFromSingleSource(source, names);
  if (!Array.isArray(source)) throw new TypeError('extractHostFunctions(source) expects a string or an array of module sources');
  return extractFromModules(source, names);
}

/**
 * Read every canonical Pack-1 host source as UTF-8.
 * @param {string} [root]
 * @returns {{ name: string, text: string }[]}
 */
export function readRop1HostSources(root = DEFAULT_REPO_ROOT) {
  /** @type {{ name: string, text: string }[]} */
  const out = [];
  /** @param {string} relPrefix @param {string} absDir */
  const walkSub = (relPrefix, absDir) => {
    const entries = readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const subRel = `${relPrefix}/${entry.name}`;
      const subAbs = resolve(absDir, entry.name);
      if (entry.isDirectory()) walkSub(subRel, subAbs);
      else if (entry.isFile() && entry.name.endsWith('.js')) {
        out.push({ name: subRel, text: readFileSync(subAbs, 'utf8') });
      }
    }
  };
  for (const name of ROP1_HOST_SOURCE_FILES) {
    const abs = resolve(root, name);
    out.push({ name, text: readFileSync(abs, 'utf8') });
    if (name.endsWith('.js')) {
      const subDir = abs.slice(0, -3);
      if (existsSync(subDir) && statSync(subDir).isDirectory()) {
        walkSub(name.slice(0, -3), subDir);
      }
    }
  }
  return out;
}

/**
 * Load the live Pack-1 host modules from the audited root so `--root <staging>`
 * executes that checkout's modules, never hardcoded repo modules.
 * @param {string} [root]
 * @returns {Promise<{ state: any, stack: any, registry: any, ROP1_PACK: any }>}
 */
export async function loadRop1AuditHostModules(root = DEFAULT_REPO_ROOT) {
  const load = (relative) => import(pathToFileURL(resolve(root, relative)).href);
  const [state, stack, registry] = await Promise.all([
    load('src/packs/rop1/adapters/state.js'),
    load('src/packs/rop1/adapters/stack.js'),
    load('src/game/registry.js'),
  ]);
  return { state, stack, registry, ROP1_PACK: registry.ROP1_PACK };
}

/* ------------------------------------------------------------------------- *
 * Headless Pack-1 audit context (no vm.createContext).
 * ------------------------------------------------------------------------- */

/** State domains whose leaves are mirrored as flat legacy names on `c`. */
const ROP1_STATE_DOMAIN_ORDER = Object.freeze([
  'dom', 'assets', 'screen', 'session', 'choice', 'terminal', 'acquire', 'options',
  'secondary', 'quicksave', 'title', 'timers', 'minigame', 'menu', 'input',
  'chrome', 'inspector', 'audio',
]);

/** Object handles that are not `c.api.<name>()` function seams. */
const ROP1_NON_API_FLAT_NAMES = new Set(['renderer', 'storage']);

/** Legacy flat names with no `c.state` owner. */
const ROP1_EXTRA_FLAT_DEFAULTS = Object.freeze({ minimapModalOpen: false });

/** Options consumed while building/installing the context. */
const ROP1_CONTEXT_OPTIONS = new Set([
  'installStack', 'state', 'dom', 'ports', 'runtime', 'renderer', 'gate', 'patchPolicy',
  'policy', 'canvas', 'doc', 'win', 'token', 'sessionAbort', 'sessionSignal', 'storage',
  'startBtn', 'newcycleBtn', 'INSPECT', 'href', 'search', 'hostOptions',
  'createChoicePaintTracker', 'initOverviewPresentation', 'api', 'cOverrides',
  'GAME_PACK', 'gamePack', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
]);

/** @param {any} [partial] @returns {any} */
function makeStubCtx(partial = {}) {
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
function makeStubCanvas(partial = {}) {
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
function makeStubRenderer(partial = {}) {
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
 * Keep a frozen port bundle mutable for the boot lane's published mirrors.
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
 * Mirror every state leaf from the non-policy domains onto `c`.
 * @param {any} c
 * @returns {Set<string>}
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
 * Delegate every `c.api` seam (callable or object handle such as `audioOwner`)
 * to the same live flat name on `c`; writes go back to `c.api`.
 * @param {any} c
 * @param {Set<string>} stateNames
 * @returns {Set<string>}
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
 * Add legacy writable slots that have no `c.state` owner.
 * @param {any} c
 * @param {Set<string>} owned
 * @returns {void}
 */
function installRop1ExtraFlatNames(c, owned) {
  for (const [name, value] of Object.entries(ROP1_EXTRA_FLAT_DEFAULTS)) {
    if (owned.has(name) || Object.prototype.hasOwnProperty.call(c, name)) continue;
    Object.defineProperty(c, name, { configurable: true, enumerable: true, writable: true, value });
    owned.add(name);
  }
}

/**
 * Minimal browser seams for callers that skip the lane install or omit DOM.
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
    locationHref: () => {
      const value = c.win?.location?.href ?? globalThis.location?.href;
      return typeof value === 'string' && value.length > 0 ? value : 'http://127.0.0.1/';
    },
    locationSearch: () => {
      const value = c.win?.location?.search ?? globalThis.location?.search;
      return typeof value === 'string' ? value : '';
    },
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
    Object.defineProperty(c, name, { configurable: true, enumerable: true, writable: true, value: fn });
  }
}

/**
 * Assign one flat override without flattening a live accessor into dead data.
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
    Object.defineProperty(c, name, { configurable: true, enumerable: true, writable: true, value });
  } catch {
    try {
      c[name] = value;
    } catch {
      /* expected: a sealed host context rejects a late override */
    }
  }
}

/**
 * Apply initial flat overrides after the alias layers exist.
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
 * Define the bidirectional `GAME_PACK`/`gamePack` cell shared by ports,
 * runtime and `state.session.gamePackId`.
 * @param {any} c
 * @param {string} name
 * @param {any} initialPack
 * @param {{ value: any }} cell
 * @returns {void}
 */
function defineRop1PackAlias(c, name, initialPack, cell) {
  if (Object.prototype.hasOwnProperty.call(c, name)) return;
  if (!cell.initialized) {
    cell.value = initialPack;
    cell.initialized = true;
  }
  Object.defineProperty(c, name, {
    configurable: true,
    enumerable: true,
    get() {
      return c.ports?.gamePack ?? c.runtime?.gamePack ?? cell.value;
    },
    set(value) {
      cell.value = value;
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
}

/**
 * Build a genuine headless Pack-1 host context over the modular lanes.
 *
 * Structural overrides (`ports`, `runtime`, `dom`, `canvas`, `renderer`,
 * `doc`, `win`, `gate`, `patchPolicy`, pack/clock/rAF cells) are applied before
 * `installRop1HostStack`; state/API leaves are then mirrored bidirectionally
 * onto flat legacy names and the remaining flat overrides are assigned.
 *
 * @param {any} [overrides]
 * @param {{ state?: any, stack?: any, ROP1_PACK?: any } | null} [hostModules]
 * @returns {any}
 */
export function createRop1AuditContext(overrides = {}, hostModules = null) {
  const opts = overrides && typeof overrides === 'object' ? overrides : {};
  const stateApi = hostModules?.state ?? DEFAULT_STATE_MODULE;
  const stackApi = hostModules?.stack ?? DEFAULT_STACK_MODULE;
  const installStack = opts.installStack !== false;
  const own = (name) => Object.prototype.hasOwnProperty.call(opts, name);
  const ports = resolveRop1Ports(opts.ports);
  const runtime = opts.runtime && typeof opts.runtime === 'object' ? opts.runtime : {};
  const initialPack = opts.GAME_PACK ?? opts.gamePack ?? ports.gamePack ?? runtime.gamePack
    ?? hostModules?.ROP1_PACK ?? ROP1_PACK;
  const explicitState = opts.state && typeof opts.state === 'object' ? opts.state : null;
  const hasCanvas = own('canvas');
  const explicitCanvas = hasCanvas ? opts.canvas : undefined;

  if (explicitState) {
    if (!explicitState.dom || typeof explicitState.dom !== 'object') explicitState.dom = {};
    if (opts.dom && typeof opts.dom === 'object') {
      for (const [name, handle] of Object.entries(opts.dom)) {
        if (explicitState.dom[name] === undefined || explicitState.dom[name] === null) {
          explicitState.dom[name] = handle;
        }
      }
    }
  }
  const domOption = explicitState
    ? explicitState.dom
    : (opts.dom && typeof opts.dom === 'object' ? { ...opts.dom } : {});
  if (hasCanvas) domOption.canvas = explicitCanvas;
  const canvas = domOption.canvas === undefined ? makeStubCanvas() : domOption.canvas;
  domOption.canvas = canvas;

  const c = stateApi.createRop1HostContextBase({
    ...opts,
    state: explicitState ?? undefined,
    dom: domOption,
    ports,
    runtime,
    gate: opts.gate,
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
  c.state.dom.canvas = canvas;

  const renderer = own('renderer')
    ? opts.renderer
    : (c.renderer ?? makeStubRenderer({ ctx: canvas?.getContext?.('2d') ?? null }));
  c.renderer = renderer;

  c.doc = opts.doc ?? null;
  c.win = opts.win ?? null;
  c.ROP1_PACK = hostModules?.ROP1_PACK ?? ROP1_PACK;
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

  const liveRuntime = c.runtime && typeof c.runtime === 'object' ? c.runtime : (c.runtime = {});
  try {
    if (c.doc && !liveRuntime.document) liveRuntime.document = c.doc;
    if (c.win && !liveRuntime.window) liveRuntime.window = c.win;
    liveRuntime.gamePack = initialPack;
    if (typeof liveRuntime.search !== 'string') {
      liveRuntime.search = typeof opts.search === 'string' ? opts.search : (c.win?.location?.search ?? '');
    }
    if (typeof liveRuntime.href !== 'string') {
      liveRuntime.href = typeof opts.href === 'string' && opts.href.length > 0
        ? opts.href
        : (c.win?.location?.href ?? 'http://127.0.0.1/');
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
      try { liveRuntime.dateNow = () => opts.Date.now(); } catch { /* expected: frozen clock seam */ }
    }
  }
  if (opts.performance !== undefined) {
    c.performance = opts.performance;
    if (typeof opts.performance?.now === 'function') {
      try { liveRuntime.perfNow = () => opts.performance.now(); } catch { /* expected: frozen clock seam */ }
    }
  }
  if (opts.requestAnimationFrame !== undefined) {
    c.requestAnimationFrame = opts.requestAnimationFrame;
    if (typeof opts.requestAnimationFrame === 'function') {
      try { liveRuntime.requestAnimationFrame = opts.requestAnimationFrame; } catch { /* expected: frozen frame seam */ }
    }
  }
  if (opts.cancelAnimationFrame !== undefined) {
    c.cancelAnimationFrame = opts.cancelAnimationFrame;
    if (typeof opts.cancelAnimationFrame === 'function') {
      try { liveRuntime.cancelAnimationFrame = opts.cancelAnimationFrame; } catch { /* expected: frozen frame seam */ }
    }
  }

  const packCell = { value: initialPack, initialized: true };
  defineRop1PackAlias(c, 'GAME_PACK', initialPack, packCell);
  defineRop1PackAlias(c, 'gamePack', initialPack, packCell);

  if (installStack) stackApi.installRop1HostStack(c);

  if (opts.api && typeof opts.api === 'object') {
    if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
    Object.assign(c.api, opts.api);
  }

  const stateNames = installRop1StateAliases(c);
  const apiNames = installRop1ApiAliases(c, stateNames);
  const owned = new Set([...stateNames, ...apiNames]);
  installRop1ExtraFlatNames(c, owned);
  installRop1FallbackSeams(c);
  applyRop1FlatOverrides(c, opts);

  return c;
}

/**
 * Dispose the host stack installed by `createRop1AuditContext`.
 * @param {any} c
 * @param {{ stack?: any } | null} [hostModules]
 * @returns {void}
 */
export function disposeRop1AuditContext(c, hostModules = null) {
  if (!c || typeof c !== 'object') return;
  (hostModules?.stack ?? DEFAULT_STACK_MODULE).disposeRop1HostStack(c);
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(TOOL_ROOT, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  }));
}

function commandHex(id, enabled = 1) {
  return Buffer.from([253, id, enabled]).toString('hex');
}

function fixtureMap(id, musicId, entry = '', event = '') {
  return {
    id, musicId, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: entry }, { id: 1, hex: event }] },
    functions: { chunks: [] }, strings: { entries: [] },
  };
}

function hostSandbox(session, manifest, hostModules) {
  const players = [], notices = [];
  const c = createRop1AuditContext({
    session, manifest,
    GAME_PACK: { id: 1, audio: null },
    gate: { issue: () => 1, isCurrent: (token) => token === 1 },
    ports: {
      createPlayer(src) {
        const player = {
          originalSrc: src, src, currentTime: 37, playCalls: 0, pauseCalls: 0,
          play() { this.playCalls += 1; }, pause() { this.pauseCalls += 1; },
          removeAttribute(name) { if (name === 'src') this.src = ''; }, load() {},
        };
        players.push(player);
        return player;
      },
    },
    // Display/time/gesture I/O and the asynchronous frame-load barrier stay
    // inert and outside the selection seam: a queued native BGM prepare would
    // defer mapEnter's selection into a microtask while this audit compares the
    // selection synchronously. No audio-selection function or GameSession
    // method is stubbed: the real modular audio, frame-loop and room-paint
    // lanes run on this context.
    renderer: null,
    canvas: null,
    dom: { canvas: null },
    queueNativeFrameLoad: () => null,
    notify: (message) => notices.push(message),
    pauseWithBoundary: (error) => { throw error; },
    screen: 'game', request: 1, paused: false, halt: null,
    bgmEnabled: true, muted: false, playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null,
    lastSnap: null, lastMapId: null, gameFrame: 0, pageIndex: 0, revealShown: 0,
    lastDialogueKey: null, lastPlacedMapId: null,
  }, hostModules);
  const step = () => {
    c.gameStep(1); // Actual tick -> drainEffects -> snapshot -> ensureTrack.
    assert.equal(session.snapshot().error, null);
    return c.audioOwner.snapshot().bgmKey;
  };
  return { ctx: c, players, notices, step };
}

export async function runFastAudit(root, { measureSource = true } = {}) {
  root = resolve(root);
  if (AUDITED_ROOTS.has(root)) throw new Error('Use a fresh process for each audit of the same root; ESM modules are cached');
  const started = performance.now();
  const toolFiles = [fileURLToPath(import.meta.url), resolve(TOOL_ROOT, 'source-fingerprint.mjs'), resolve(TOOL_ROOT, 'rop1-minigame-fast-audit.mjs')];
  const toolBefore = toolFiles.map((file) => sha(readFileSync(file)));
  const before = measureSource ? fingerprint(root) : null;
  const native = readReviewedNative(readFileSync(resolve(root, NATIVE_PATH)));
  AUDITED_ROOTS.add(root);
  const [core, assets, decoder] = await Promise.all([
    'src/packs/rop1/application/vm.js', 'src/resources/assets.js', 'src/platform/classic/script.js',
  ].map((file) => import(pathToFileURL(resolve(root, file)).href)));
  const hostModules = await loadRop1AuditHostModules(root);
  const host = extractHostFunctions(readRop1HostSources(root));
  const manifest = assets.loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
  for (let id = 0; id <= 8; id += 1) assert.ok(assets.bgmAudio(manifest, id), `Missing BGM ${id}`);
  // Reviewed GOT entries distinguish map selection from the two sound-owner
  // globals. Mistaking _iBgIdx for _currentBgmClipIdx creates a false positive
  // for the options-return path (see the accompanying direct audit report).
  assert.equal(native.read(0x769c4, 4).readUInt32LE(), 0x8b9e9); // _bgmIdx
  assert.equal(native.read(0x76f98, 4).readUInt32LE(), 0x90fd4); // _iBgIdx
  assert.equal(native.read(0x77120, 4).readUInt32LE(), 0x8708a); // _currentBgmClipIdx

  const fresh = (maps) => new core.GameSession({ mapsJson: { maps }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } });
  const makeHost = (maps) => {
    const session = fresh(maps);
    return { session, ...hostSandbox(session, manifest, hostModules) };
  };
  const checks = [];
  const check = (id, scope, nativeEvidence) => {
    const row = { id, scope, native_evidence: nativeEvidence, cases: 0, mismatches: 0, examples: [] };
    checks.push(row);
    return (expected, actual, input, detail = {}) => {
      row.cases += 1;
      if (expected !== actual) {
        row.mismatches += 1;
        if (row.examples.length < 3) row.examples.push({ input, expected, actual, ...detail });
      }
    };
  };
  const headerCheck = check('map-header-selection', '9 headers x 10 prior owners (no track, or 0..8); synthetic no-command destination', 'loadResource 0x5061c..0x5062c; onMsgMapEvent 0x397c4..0x39814');
  for (let header = 0; header <= 8; header += 1) {
    for (const prior of [null, 0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const h = makeHost([fixtureMap(0, prior ?? 0, prior === null ? '' : commandHex(prior)), fixtureMap(1, header)]);
      if (prior !== null) { h.session.loadMap(0); h.step(); }
      h.session.loadMap(1);
      headerCheck(nativeMapTrack(header), h.step(), { header, prior });
    }
  }
  const entryCheck = check('entry-condition-selection-control', '9 headers x 9 condition IDs x enabled 0/1; synthetic immediate entry condition', 'onMsgMapEvent calls checkAndDoEvent before reading _bgmIdx; condition 1 0x38d7c..0x38db4');
  for (let header = 0; header <= 8; header += 1) {
    for (let id = 0; id <= 8; id += 1) for (const enabled of [0, 1]) {
      const h = makeHost([fixtureMap(0, header, commandHex(id, enabled))]);
      h.session.loadMap(0);
      entryCheck(nativeMapTrack(header, { id, enabled }), h.step(), { header, id, enabled });
    }
  }
  const midCheck = check('mid-room-condition-selection', '9 active IDs x 9 condition IDs x enabled 0/1; ordinary idle event, no map load or release', 'condition 1 only stores _bgmIdx at 0x38db0; GameFrame_Process 0x3dd94 uses CheckAndPlayBGM/_currentBgmClipIdx, not _bgmIdx');
  for (let prior = 0; prior <= 8; prior += 1) {
    for (let id = 0; id <= 8; id += 1) for (const enabled of [0, 1]) {
      const h = makeHost([fixtureMap(0, prior, commandHex(prior), commandHex(id, enabled))]);
      h.session.loadMap(0);
      h.step();
      h.session.dispatchEvent(1, 1); // Side-effect-only chunk legitimately returns false (no queued function).
      const actual = h.step();
      midCheck(`bgm:${prior}`, actual, { prior, id, enabled }, { vm_bgm: h.session.snapshot().bgm, pending: h.ctx.pendingScriptBgm });
    }
  }
  const optionsCheck = check('options-return-eventual-restart-control', '9 active IDs; actual stopBgmPlayback then normal gameStep; not full menu input routing or native tick timing', '0x5a930 release; 0x3dbc4 SetFirstDraw; 0x3ddb0 SM_PlayBg reads _iBgIdx; 0x5ca8c reloads _currentBgmClipIdx when clip absent');
  for (let prior = 0; prior <= 8; prior += 1) {
    const h = makeHost([fixtureMap(0, prior, commandHex(prior))]);
    h.session.loadMap(0); h.step();
    h.ctx.stopBgmPlayback();
    assert.equal(h.ctx.audioOwner.snapshot().bgmKey, 'stop');
    const actual = h.step();
    optionsCheck(`bgm:${prior}`, actual, { prior });
    assert.equal(h.players.length, 2);
    assert.equal(h.players[1].currentTime, 0);
    assert.equal(h.players[1].playCalls, 1);
  }

  const maps = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8')).maps;
  const census = { maps: maps.length, header_histogram: {}, condition_chunks: 0, bgm_sites: [], note: 'Static census only; not playable-route coverage' };
  for (const map of maps) {
    census.header_histogram[map.musicId] = (census.header_histogram[map.musicId] ?? 0) + 1;
    for (const chunk of map.conditions.chunks) {
      census.condition_chunks += 1;
      const { nodes } = decoder.decodeConditions(Uint8Array.from(Buffer.from(chunk.hex, 'hex')), map.functions.chunks.length, { mapId: map.id, chunkId: chunk.id });
      const visit = (items) => { for (const node of items) {
        if (node.kind === 'cond' && node.code === 1) census.bgm_sites.push({ mapId: map.id, chunkId: chunk.id, offset: node.offset, operands: [...node.operands] });
        if (node.kind === 'branch') for (const branch of node.branches) visit(branch);
      } };
      visit(nodes);
    }
  }
  const bgmMaps = new Set(census.bgm_sites.map((site) => site.mapId));
  census.maps_without_bgm_condition = maps.filter((map) => !bgmMaps.has(map.id)).map((map) => map.id);
  census.entry_bgm_sites = census.bgm_sites.filter((site) => site.chunkId === 0).length;
  census.non_entry_bgm_sites = census.bgm_sites.length - census.entry_bgm_sites;
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(toolBefore) === JSON.stringify(toolFiles.map((file) => sha(readFileSync(file))));
  const certified = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged);
  return {
    schema_version: 1, audit_kind: 'rop1-audio-native-derived-host-seams', pack: 1,
    status: !certified ? 'INCOMPLETE' : checks.some((row) => row.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_audio_parity: 'NOT_PROVEN', source_before: before, source_after: after,
    native_binary: NATIVE_PATH, native_sha256: native.sha256,
    tool_sha256: Object.fromEntries(toolFiles.map((file, index) => [file, toolBefore[index]])), tools_unchanged: toolsUnchanged,
    extracted_host_sha256: host.hashes, extracted_host_lf_sha256: host.hashes_lf,
    oracle_kind: 'Main-reviewed ARM control flow and GOT/data; not native CPU execution',
    duration_ms: Math.round(performance.now() - started),
    cases: checks.reduce((sum, row) => sum + row.cases, 0), mismatches: checks.reduce((sum, row) => sum + row.mismatches, 0), checks, census,
    not_checked: [
      'Audible playback, audio decoding, waveform, volume, autoplay policy, device/browser execution',
      'Full original-APK CPU execution, exact frame/timing correspondence and full options-menu input routing',
      'Playable routes, asynchronous/delayed entry conditions, minigame/title/terminal owners and SFX',
      'IDs outside 0..8, enabled flags other than 0/1, and unrelated timer/display/gesture I/O',
      'Synthetic selection cases are not 423 completed game routes; corpus census alone proves no reachability',
      `Mid-room condition exposure is NOT_PROVEN; corpus has ${census.entry_bgm_sites} entry and ${census.non_entry_bgm_sites} non-entry BGM sites`,
    ],
  };
}

async function main() {
  let root = process.cwd(), output;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-audio-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++];
    if (option === '--root') root = resolve(args[i]);
    else output = resolve(args[i]);
  }
  const report = await runFastAudit(root);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json);
  process.exitCode = report.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
