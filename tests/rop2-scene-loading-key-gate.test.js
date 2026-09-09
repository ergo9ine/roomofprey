/** S21-25 — keyboard input is dropped while the loaded scene has no paint.
 *
 * NATIVE LoadFrame_SetElementFunc @0x5b53c installs the loader's process and
 * render callbacks plus MainFrame_NullKey @0x5b888 for BOTH key press and
 * release (MainFrame_ElementAt @0x5b578). GameFrame_changeLoadRes @0x44c2c
 * calls Map_loadMap @0x60f60 synchronously — Map_loadMapImage @0x5dcf4 /
 * GM_LoadImage complete before the entry event can receive a key. The touch
 * path and VM ticks already honour the port's P2HL-1 loading gate; the
 * keyboard handler lacked it, so '#' executed the queued entry event while
 * the first room paint was still pending.
 *
 * The test extracts and executes the production document keydown callback
 * from src/app.js with the loading gate live.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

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
  if (!handler) throw new Error('missing pack-2 document keydown handler');
  return handler;
}

function runKey(eventKey, pending) {
  const rec = { prevented: 0, stopped: 0, skipArmed: 0, tapped: [], deferred: [] };
  const scope = {
    gate: { isCurrent: () => true },
    token: 's21',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2DialogueInputBlocked: () => false,
    rop2: {
      isScenePaintPending: () => pending,
      session: { wait: 'screenFx', snapshot: () => ({ error: null, wait: 'screenFx', queue: [], skipping: false }) },
    },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2QmNativeKeyForEvent: () => null,
    rop2QmKey: () => Promise.resolve(''),
    rop2Mini: null,
    rop2NativeKeyForBrowserKey: () => 0x23,
    rop2KeyIntent: () => '#',
    rop2KeyLatch: { code: -1 },
    rop2GameFrameOwnsKeys: () => false,
    rop2MovieSkipArm: () => { rec.skipArmed += 1; return Promise.resolve('start-skip'); },
    rop2DeferInput: (entry) => { rec.deferred.push(entry); },
    ROP2_GF_DEFERRED_KEYS: new Set(),
    canvas: { dataset: new Proxy({}, { set(obj, key, value) { rec.tapped.push([key, value]); obj[key] = value; return true; } }) },
  };
  const code = extractKeydownHandler();
  const factory = new Function('scope', `with (scope) { return ${code}; }`);
  const handler = factory(scope);
  const event = {
    key: eventKey,
    target: null,
    preventDefault: () => { rec.prevented += 1; },
    stopPropagation: () => { rec.stopped += 1; },
  };
  handler(event);
  return rec;
}

test('S21-25/S05-09 # is deferred while the scene paint is pending', () => {
  const rec = runKey('#', true);
  assert.equal(rec.skipArmed, 0, 'EventMgr_KeyPressed never runs under the loader owner');
  assert.equal(rec.prevented, 1);
  assert.equal(rec.stopped, 1);
  assert.equal(rec.deferred.length, 1, 'the press waits in the GL-style queue');
  assert.equal(rec.deferred[0].kind, 'key');
  assert.deepEqual(rec.tapped.at(-1), ['rop2SoftkeyTap', 'key:#:defer-loading']);
});

test('S21-25 # still reaches the event skip once the paint completed', () => {
  const rec = runKey('#', false);
  assert.equal(rec.skipArmed, 1, 'the normal event skip path is unchanged');
});
