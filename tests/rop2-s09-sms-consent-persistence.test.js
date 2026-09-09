/** S09-38 — SMS consent count persistence before exit-root.
 *
 *  Native NetMenu_KeyPressed @0x6d118-0x6d128 increments _iDidAgreeSmsCnt
 *  and calls OptMenu_saveFile @0x46690 before returning to root.
 *  Native NetMenu_select @0x6cadc-0x6cae4 opens consent only when
 *  signed count <= 2 (so exactly 3 consent attempts occur).
 *
 *  Both title options host (applyRoP2TitleNetManage) and in-game menu host
 *  (applyNetManageResult) must propagate and persist count before handling
 *  exit-root effect.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { createRoP2NetManage, netManageKey } from '../src/ui/rop2/netmanage.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S09-38 in-game menu host propagates and persists SMS count across visits', () => {
  const storage = fakeStorage();
  const saves = createRoP2SavesAdapter({ storage, publish: () => {} });
  let profileCount = 0;

  const host = {
    smsAgreeCount: () => saves.readSmsAgreeCount(),
    onSmsCount: (val) => { profileCount = val; },
    onSmsAck: (val) => saves.saveSmsAgreeCount(val),
    onChange: () => {},
  };

  const menu = createRoP2NativeMenu(host);

  function openNetManage() {
    menu.open(4);
    for (let i = 0; i < 7; i += 1) menu.key('down');
    menu.key('OK');
    assert.equal(menu.state.netmanage.netState, 4);
  }

  // Visit 1: open opt leaf row 7 -> netmanage state 4
  openNetManage();

  // 4 -> 6 -> 20 -> 24
  menu.key('OK'); // 4 -> 6
  assert.equal(menu.state.netmanage.netState, 6);
  menu.key('OK'); // 6 -> 20 (count 0 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  assert.equal(menu.state.netmanage.netState, 24);
  // HideNotify / error lands on state 23
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  let res = menu.key('OK'); // state 23 ack -> exit-root
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(profileCount, 1, 'host.onSmsCount received count 1');
  assert.equal(saves.readSmsAgreeCount(), 1, 'sob byte 11 persisted count 1');

  // Visit 2
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 1, 'second visit inherits count 1');
  menu.key('OK'); // 4 -> 6
  menu.key('OK'); // 6 -> 20 (count 1 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  res = menu.key('OK'); // state 23 ack
  assert.equal(profileCount, 2);
  assert.equal(saves.readSmsAgreeCount(), 2);

  // Visit 3
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 2);
  menu.key('OK'); // 4 -> 6
  menu.key('OK'); // 6 -> 20 (count 2 <= 2)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('OK'); // 20 -> 24
  menu.networkHide();
  res = menu.key('OK'); // state 23 ack
  assert.equal(profileCount, 3);
  assert.equal(saves.readSmsAgreeCount(), 3);

  // Visit 4: count is 3 (> 2), state 6 OK exits straight to root without consent
  openNetManage();
  assert.equal(menu.state.netmanage.smsAgreeCount, 3);
  menu.key('OK'); // 4 -> 6
  res = menu.key('OK'); // state 6 OK with count 3 exits to root
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(menu.state.netmanage, null, 'bypassed consent state 20');
});

test('S09-38 netManageKey state 23 returns nextSmsCount and updated state', () => {
  const s = { ...createRoP2NetManage(), netState: 23, smsAgreeCount: 0 };
  const r = netManageKey(s, 'OK');
  assert.equal(r.nextSmsCount, 1);
  assert.equal(r.state.smsAgreeCount, 1);
  assert.equal(r.effect, 'exit-root');
  assert.equal(r.ack, true);
});

test('P2L3e-INT-01 R1-02: SMS count is not propagated or persisted on non-ack keys when smsAgreeCount >= 1', () => {
  // Native NetMenu_KeyPressed @0x6d118..0x6d128 saves only on state 23 acknowledgement (byte++ -> OptMenu_saveFile @0x46690).
  // Non-ack keys (navigation, selections before state 23) must never call host.onSmsCount or onSmsAck.
  const storage = fakeStorage();
  const saves = createRoP2SavesAdapter({ storage, publish: () => {} });
  let smsCountCalls = 0;
  let smsAckCalls = 0;

  const host = {
    smsAgreeCount: () => 1,
    onSmsCount: () => { smsCountCalls += 1; },
    onSmsAck: (val) => { smsAckCalls += 1; saves.saveSmsAgreeCount(val); },
    onChange: () => {},
  };

  const menu = createRoP2NativeMenu(host);
  menu.open(4);
  for (let i = 0; i < 7; i += 1) menu.key('down');
  menu.key('OK'); // opens netmanage state 4
  assert.equal(menu.state.netmanage.netState, 4);

  // Press intermediate keys before reaching state 23 ack
  menu.key('OK'); // state 4 -> 6
  assert.equal(menu.state.netmanage.netState, 6);
  menu.key('OK'); // state 6 -> 20 (consent popup)
  assert.equal(menu.state.netmanage.netState, 20);
  menu.key('left'); // toggle cursor in state 20
  menu.key('right'); // toggle cursor in state 20
  menu.key('OK'); // state 20 -> 24 (connecting)
  assert.equal(menu.state.netmanage.netState, 24);

  // No count propagation or persistence should have occurred on any of these keys
  assert.equal(smsCountCalls, 0, 'onSmsCount must not be called on intermediate keys');
  assert.equal(smsAckCalls, 0, 'onSmsAck must not be called on intermediate keys');

  // Trigger error/hide to enter state 23 (failure / retry ack)
  menu.networkHide();
  assert.equal(menu.state.netmanage.netState, 23);
  assert.equal(smsCountCalls, 0, 'onSmsCount still not called before state 23 ack');

  // State 23 OK (acknowledgement): exactly one count and ack call occurs
  const res = menu.key('OK');
  assert.equal(res.intent.type, 'exit-root');
  assert.equal(smsCountCalls, 1, 'onSmsCount called exactly once on state 23 ack');
  assert.equal(smsAckCalls, 1, 'onSmsAck called exactly once on state 23 ack');
  assert.equal(saves.readSmsAgreeCount(), 2, 'persisted count incremented to 2');
});

test('P2L3e-INT-01 R1-02: applyRoP2TitleNetManage in app.js only calls rop2SetSmsCount and saveSmsAgreeCount on state 23 ack', () => {
  // Native NetMenu_KeyPressed @0x6d118..0x6d128 saves only on state 23 acknowledgement (byte++ -> OptMenu_saveFile @0x46690).
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') && node.id?.name === 'applyRoP2TitleNetManage') found = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, 'applyRoP2TitleNetManage exists in app.js');
  const fnSrc = appSrc.slice(found.start, found.end);

  let setCountCalls = 0;
  let saveCountCalls = 0;
  let lastSmsCount = null;
  let lastSavedCount = null;

  const sandbox = {
    rop2SetSmsCount: (count) => {
      setCountCalls += 1;
      lastSmsCount = count;
    },
    rop2Host: {
      saves: {
        saveSmsAgreeCount: (count) => {
          saveCountCalls += 1;
          lastSavedCount = count;
        },
      },
    },
    rop2: { session: { exportProfile: () => ({}) } },
    rop2OptOverlay: { netmanage: null },
    paintRoP2TitleOptions: () => {},
    closeRoP2TitleOptions: () => {},
    rop2ApplyNetworkCadence: () => {},
    Number,
  };
  vm.runInNewContext(`${fnSrc}; this.apply = applyRoP2TitleNetManage;`, sandbox);

  // 1. Non-ack result with state.smsAgreeCount seeded: must NOT call rop2SetSmsCount or saveSmsAgreeCount
  const nonAckResult = {
    state: { netState: 6, smsAgreeCount: 1, smsCount: 1 },
    effect: 'none',
  };
  sandbox.apply(nonAckResult);
  assert.equal(setCountCalls, 0, 'rop2SetSmsCount must not be called on non-ack result');
  assert.equal(saveCountCalls, 0, 'saveSmsAgreeCount must not be called on non-ack result');

  // 2. State 23 ack result: calls rop2SetSmsCount and saveSmsAgreeCount
  const ackResult = {
    state: { netState: 23, smsAgreeCount: 2, smsCount: 2 },
    effect: 'exit-root',
    ack: true,
    nextSmsCount: 2,
  };
  sandbox.apply(ackResult);
  assert.equal(setCountCalls, 1, 'rop2SetSmsCount called exactly once on state 23 ack');
  assert.equal(lastSmsCount, 2, 'rop2SetSmsCount called with nextSmsCount');
  assert.equal(saveCountCalls, 1, 'saveSmsAgreeCount called exactly once on state 23 ack');
  assert.equal(lastSavedCount, 2, 'saveSmsAgreeCount called with nextSmsCount');
});

