// Execute actual host owners and their real admission/readiness helpers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../src/ui/gesture-gate.js';

const SOURCE_URLS = Object.freeze({
  app: '../../src/app.js',
  rop2: '../../src/packs/rop2/index.js',
  rop3: '../../src/packs/rop3/index.js',
  rop4: '../../src/packs/rop4/index.js',
  shell: '../../src/platform/shell/host-shell.js',
  front: '../../src/packs/rop4/ui/frontmount.js',
  boot: '../../src/packs/rop3/core/boot.js',
});
const APP_FALLBACK_FILES = Object.freeze(['rop2', 'rop3', 'rop4', 'shell']);
const sourceCache = new Map();

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const key in node) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'loc' || key === 'raw') continue;
    const value = node[key];
    if (!value || typeof value !== 'object') continue;
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) walk(value[i], visit);
    } else {
      walk(value, visit);
    }
  }
}

function pushTo(map, key, value) {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(value);
}

function getSource(file) {
  let entry = sourceCache.get(file);
  if (entry) return entry;
  const rel = SOURCE_URLS[file];
  if (!rel) throw new TypeError(`Unknown host-input-source file: ${String(file)}`);
  const text = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const fns = new Map();
  const exprs = new Map();
  const listeners = new Map();
  const callOptions = new Map();
  walk(ast, node => {
    if (node.type === 'FunctionDeclaration') {
      pushTo(fns, node.id?.name, { start: node.start, end: node.end });
    } else if (node.type === 'VariableDeclarator') {
      pushTo(exprs, node.id?.name, node.init ? { start: node.init.start, end: node.init.end } : null);
    } else if (node.type === 'CallExpression') {
      if (node.callee?.property?.name === 'addEventListener' && node.arguments[1]) {
        pushTo(listeners, node.arguments[0]?.value, text.slice(node.arguments[1].start, node.arguments[1].end));
      }
      if (node.callee?.name && node.arguments?.[0]?.type === 'ObjectExpression') {
        const props = node.arguments[0].properties.map(prop => ({
          key: prop.key?.name ?? prop.key?.value,
          value: prop.value ? { start: prop.value.start, end: prop.value.end } : null,
        }));
        pushTo(callOptions, node.callee.name, props);
      }
    }
  });
  entry = {
    text,
    fns,
    exprs,
    listeners,
    callOptions,
    fnCache: new Map(),
    exprCache: new Map(),
    listenerCache: new Map(),
    callOptionCache: new Map(),
  };
  sourceCache.set(file, entry);
  return entry;
}

export function fnSource(name, file = 'app') {
  const src = getSource(file);
  if (src.fnCache.has(name)) return src.fnCache.get(name);
  let matches = src.fns.get(name) ?? [];
  let owner = src;
  if (matches.length === 0 && file === 'app') {
    const found = [];
    for (const alt of APP_FALLBACK_FILES) {
      const altSrc = getSource(alt);
      for (const hit of altSrc.fns.get(name) ?? []) found.push({ src: altSrc, hit });
    }
    if (found.length === 1) {
      owner = found[0].src;
      matches = [found[0].hit];
    } else if (found.length > 1) {
      matches = found.map((entry) => entry.hit);
    }
  }
  assert.equal(matches.length, 1, `exactly one production ${name}`);
  const out = owner.text.slice(matches[0].start, matches[0].end);
  src.fnCache.set(name, out);
  return out;
}
export function exprSource(name, file = 'app') {
  const src = getSource(file);
  if (src.exprCache.has(name)) return src.exprCache.get(name);
  let matches = src.exprs.get(name) ?? [];
  let owner = src;
  if (matches.length === 0 && file === 'app') {
    const found = [];
    for (const alt of APP_FALLBACK_FILES) {
      const altSrc = getSource(alt);
      for (const hit of altSrc.exprs.get(name) ?? []) found.push({ src: altSrc, hit });
    }
    if (found.length === 1) {
      owner = found[0].src;
      matches = [found[0].hit];
    } else if (found.length > 1) {
      matches = found.map((entry) => entry.hit);
    }
  }
  assert.equal(matches.length, 1, `exactly one production ${name}`);
  const init = matches[0];
  const out = owner.text.slice(init.start, init.end);
  src.exprCache.set(name, out);
  return out;
}
export const listenerSource = (type, fragment, file = 'app') => {
  const src = getSource(file);
  let byFrag = src.listenerCache.get(type);
  if (byFrag?.has(fragment)) return byFrag.get(fragment);
  const candidates = src.listeners.get(type) ?? [];
  let matches = candidates.filter(body => body.includes(fragment));
  if (matches.length === 0 && file === 'app') {
    for (const alt of APP_FALLBACK_FILES) {
      const altCandidates = getSource(alt).listeners.get(type) ?? [];
      for (const body of altCandidates) {
        if (body.includes(fragment)) matches.push(body);
      }
    }
  }
  assert.equal(matches.length, 1, `exactly one ${type} owner containing ${fragment}`);
  if (!byFrag) {
    byFrag = new Map();
    src.listenerCache.set(type, byFrag);
  }
  byFrag.set(fragment, matches[0]);
  return matches[0];
};
export function hostContext(pack, values = {}) {
  const packFile = pack === 2 ? 'rop2' : pack === 3 ? 'rop3' : pack === 4 ? 'rop4' : 'app';
  const context = vm.createContext({
    GAME_PACK: { id: pack }, document: { hidden: false, addEventListener() {} },
    gate: { isCurrent: () => true }, token: 7, canvas: { dataset: {} },
    [`rop${pack}AppHidden`]: false, [`rop${pack}Gesture`]: createGestureGate(),
    rop4Frontend: null, createGestureGate, installHostGestureBoundary, observeHostLayout,
    ...values,
  });
  vm.runInContext(fnSource('hostKeyDeliveryAllowed'), context);
  if (pack === 1) vm.runInContext(fnSource('pack1InputLive'), context);
  else vm.runInContext(`rop${pack}InputLive = (${exprSource(`rop${pack}InputLive`, packFile)});`, context);
  return context;
}
export function loadFunctions(context, names, file = 'app') {
  vm.runInContext(names.map(name => fnSource(name, file)).join('\n'), context);
  return context;
}
/** Source of one property value in a production call's options object. */
export function callOptionSource(callee, property, file = 'app') {
  const src = getSource(file);
  let byProp = src.callOptionCache.get(callee);
  if (byProp?.has(property)) return byProp.get(property);
  let matches = src.callOptions.get(callee) ?? [];
  let owner = src;
  if (matches.length === 0 && file === 'app') {
    const found = [];
    for (const alt of APP_FALLBACK_FILES) {
      const altSrc = getSource(alt);
      for (const hit of altSrc.callOptions.get(callee) ?? []) found.push({ src: altSrc, hit });
    }
    if (found.length === 1) {
      owner = found[0].src;
      matches = [found[0].hit];
    } else if (found.length > 1) {
      matches = found.map((entry) => entry.hit);
    }
  }
  assert.equal(matches.length, 1, `exactly one production ${callee} call`);
  const prop = matches[0].find(node => node.key === property);
  assert.ok(prop?.value, `${callee} has ${property}`);
  const out = owner.text.slice(prop.value.start, prop.value.end);
  if (!byProp) {
    byProp = new Map();
    src.callOptionCache.set(callee, byProp);
  }
  byProp.set(property, out);
  return out;
}
// Extracted owners still execute the production input gates. These are the
// explicit visible, loaded, unpaused fixture defaults; supplied state wins.
export function installHostInputState(context) {
  const defaults = {
    GAME_PACK: { id: context.session?.gamePack?.id ?? 1 },
    appHidden: false, paused: false, halt: null,
    openNativeMenu: () => {},
  };
  for (const [name, value] of Object.entries(defaults)) {
    if (!(name in context)) context[name] = value;
  }
  if (!('pack1Gesture' in context)) {
    context.pack1Gesture = context.GAME_PACK.id === 1 ? createGestureGate() : null;
  }
  return loadFunctions(context, ['hostKeyDeliveryAllowed', 'pack1InputLive']);
}
export function loadExpressions(context, names, file = 'app') {
  vm.runInContext(names.map(name => `${name} = (${exprSource(name, file)});`).join('\n'), context);
  return context;
}
export function invoke(context, source, ...args) {
  return vm.runInContext(`(${source})`, context)(...args);
}
export const pointer = (id = 7, x = 30, y = 50, isPrimary) => ({
  pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary,
  button: 0, preventDefault() {}, stopImmediatePropagation() {}, target: {},
});
export const settle = () => new Promise(resolve => setImmediate(resolve));
