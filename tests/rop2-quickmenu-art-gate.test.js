/** S21-21 / S22-V02 — the quick menu's art gate holds only the panel PAINT.
 *
 * NATIVE GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c
 * synchronously before Map_loadMap @0x44d14 and the loader finalizes the
 * GameFrame owner. GameMenu_LoadRes loads the common/GUI banks and
 * SPR_GM_T/IMG_GM_T at 0x4a198-0x4a1dc. QuickMenu_OnMsgOpen @0x7090c then
 * installs the element with those resources resident and calls no loader;
 * QuickMenu_KeyPressed @0x70a84 acts on the first key after the open.
 *
 * The port preloads the same art at run start, so the first open normally
 * has it resident. If a browser fetch is still in flight, only the panel
 * paint is withheld (paintRoP2QuickMenuPanel); the element's keys, taps and
 * ticks are delivered immediately and never dropped. The test extracts the
 * production gate and document keydown handler from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractGate() {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let code = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop2QuickMenuArtBlocked') code = source.slice(node.start, node.end);
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  if (!code) throw new Error('missing rop2QuickMenuArtBlocked in src/app.js');
  return code;
}

function extractKeydownHandler() {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(source.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler');
  return handler;
}

function makeScope(menuArt) {
  const rec = { qmKey: 0, prevented: 0, tapped: [], deferred: [] };
  const scope = {
    rop2Qm: { open: true },
    rop2MenuArt: menuArt,
    gate: { isCurrent: () => true },
    token: 's21',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture() {} } },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2DialogueInputBlocked: () => false,
    rop2: { isScenePaintPending: () => false },
    rop2WorldSaveModalInput: () => false,
    rop2QmNativeKeyForEvent: () => -4,
    rop2QmKey: () => { rec.qmKey += 1; return Promise.resolve('quickmenu:key'); },
    rop2DeferInput: (entry) => { rec.deferred.push(entry); },
    canvas: { dataset: new Proxy({}, { set(obj, key, value) { rec.tapped.push([key, value]); obj[key] = value; return true; } }) },
  };
  const factory = new Function('scope', `with (scope) {
    ${extractGate()}
    return { handler: ${extractKeydownHandler()}, gate: rop2QuickMenuArtBlocked };
  }`);
  const { handler, gate } = factory(scope);
  return { scope, rec, handler, gate };
}

test('S21-21 the quick-menu art gate still marks a pending panel paint', () => {
  const pending = makeScope(null);
  const ready = makeScope({ banks: {} });
  assert.equal(pending.gate(), true);
  assert.equal(ready.gate(), false);
});

test('S22-V02 ArrowRight reaches QuickMenu_KeyPressed while the art is still loading', () => {
  const { scope, rec, handler } = makeScope(null);
  handler({ key: 'ArrowRight', target: null, preventDefault: () => { rec.prevented += 1; }, stopPropagation: () => {} });
  assert.equal(rec.qmKey, 1, 'QuickMenu_KeyPressed receives the first key after the open');
  assert.equal(rec.prevented, 1);
  assert.equal(rec.deferred.length, 0, 'the element key is delivered immediately, not deferred');
  assert.ok(!rec.tapped.some(([key, value]) => key === 'rop2SoftkeyTap'
    && String(value).includes('consume-art-loading')), 'the element key is never discarded by the art gate');
  assert.deepEqual(rec.tapped.at(-1), ['rop2SoftkeyTap', 'key:ArrowRight:quickmenu:pending']);
  void scope;
});
