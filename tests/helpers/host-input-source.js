// Execute actual host owners and their real admission/readiness helpers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../src/ui/gesture-gate.js';

const sources = Object.fromEntries(['app', 'front', 'boot'].map(name => {
  const url = name === 'app' ? '../../src/app.js' : name === 'front' ? '../../src/ui/rop4/frontmount.js' : '../../src/game/rop3/boot.js';
  const text = fs.readFileSync(new URL(url, import.meta.url), 'utf8');
  return [name, { text, ast: parse(text, { ecmaVersion: 'latest', sourceType: 'module' }) }];
}));
function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
function selectNode(file, predicate, label) {
  const { ast } = sources[file];
  const matches = [];
  walk(ast, node => { if (predicate(node)) matches.push(node); });
  assert.equal(matches.length, 1, `exactly one production ${label}`);
  return matches[0];
}
export function fnSource(name, file = 'app') {
  const node = selectNode(file, node => node.type === 'FunctionDeclaration' && node.id?.name === name, name);
  return sources[file].text.slice(node.start, node.end);
}
export function exprSource(name, file = 'app') {
  const node = selectNode(file, node => node.type === 'VariableDeclarator' && node.id?.name === name, name).init;
  return sources[file].text.slice(node.start, node.end);
}
export const listenerSource = (type, fragment, file = 'app') => {
  const { text, ast } = sources[file];
  const matches = [];
  walk(ast, node => {
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener'
      && node.arguments[0]?.value === type && node.arguments[1]
      && text.slice(node.arguments[1].start, node.arguments[1].end).includes(fragment)) matches.push(node.arguments[1]);
  });
  assert.equal(matches.length, 1, `exactly one ${type} owner containing ${fragment}`);
  return text.slice(matches[0].start, matches[0].end);
};
export function hostContext(pack, values = {}) {
  const context = vm.createContext({
    GAME_PACK: { id: pack }, document: { hidden: false, addEventListener() {} },
    gate: { isCurrent: () => true }, token: 7, canvas: { dataset: {} },
    [`rop${pack}AppHidden`]: false, [`rop${pack}Gesture`]: createGestureGate(),
    rop4Frontend: null, createGestureGate, installHostGestureBoundary, observeHostLayout,
    ...values,
  });
  vm.runInContext(fnSource('hostKeyDeliveryAllowed'), context);
  if (pack === 1) vm.runInContext(fnSource('pack1InputLive'), context);
  else vm.runInContext(`rop${pack}InputLive = (${exprSource(`rop${pack}InputLive`)});`, context);
  return context;
}
export function loadFunctions(context, names) {
  vm.runInContext(names.map(name => fnSource(name)).join('\n'), context);
  return context;
}
/** Source of one property value in a production call's options object. */
export function callOptionSource(callee, property, file = 'app') {
  const { text, ast } = sources[file];
  const matches = [];
  walk(ast, node => {
    if (node.type === 'CallExpression' && node.callee?.name === callee
      && node.arguments?.[0]?.type === 'ObjectExpression') matches.push(node);
  });
  assert.equal(matches.length, 1, `exactly one production ${callee} call`);
  const prop = matches[0].arguments[0].properties
    .find(node => (node.key?.name ?? node.key?.value) === property);
  assert.ok(prop?.value, `${callee} has ${property}`);
  return text.slice(prop.value.start, prop.value.end);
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
