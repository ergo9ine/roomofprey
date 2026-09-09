import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { menuDocument, button } from './helpers/s07-dom.js';

// NewGame_KeyPressed 0x5a300..0x5a360 immediately installs NewGameSub
// via NewGameSub_SetElementFunc 0x59554. No touch latch or Render is involved.
// onHandleEvent 0x5698c delivers every key DOWN, ignoring repeatCount.
for (const key of ['Enter', ' ', '5']) test(`S07-06: focused ${JSON.stringify(key)} installs confirmation and accepts another OK before Render`, () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferNewMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok'); c.pressKey('ok');
  const intents = [], unlocks = [];
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, {
    nativeOkKey: true, onNativeMainEnter: event => unlocks.push(event.key),
    onIntent: intent => intents.push(intent.type),
  });
  const fresh = button(m.element, 'new-0'); fresh.focus();
  const first = fresh.fire('keydown', { key });
  assert.equal(first.defaultPrevented, true);
  assert.equal(first.cancelBubble, true);
  assert.equal(c.state.view, 'confirm');
  const second = doc.activeElement.fire('keydown', { key, repeat: true });
  assert.equal(second.defaultPrevented, true);
  assert.deepEqual(intents, ['start-fresh']);
  assert.deepEqual(unlocks, [key, key]);
  m.unmount();
});

test('S07-06: focused OK uses the current native selection even when another control has focus', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok');
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativeOkKey: true });
  const quit = button(m.element, 'main-4'); quit.focus();
  const key = quit.fire('keydown', { key: 'Enter' });
  assert.equal(key.defaultPrevented, true);
  assert.equal(c.state.mainSelected, 0);
  assert.equal(c.state.view, 'new');
  m.unmount();
});

test('S07-06: an armed delete notice accepts focused repeated OK as a key', () => {
  const doc = menuDocument(), c = createNativeTitleMenu();
  c.showDeleteNotice('삭제완료'); c.armDeleteNotice();
  const intents = [];
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativeOkKey: true,
    pack1DeleteNoticeAnyKey: true, onIntent: intent => intents.push(intent.type) });
  const target = m.element.children[0]; target.focus();
  assert.equal(target.fire('keydown', { key: ' ', repeat: true }).defaultPrevented, true);
  assert.deepEqual(intents, ['ack-fresh-delete']);
  m.unmount();
});
