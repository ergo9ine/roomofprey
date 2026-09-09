/** Pack-2 OWN save write-failure notice (Approved ROP2-B02).
 *
 *  Native rule: SysMenu_ProcessSave @0x46514 runs GameData_SaveGame @0x41750
 *  (or GameData_SaveEndSwitch @0x414d4 for the collection kind) and then
 *  INSTALLS the done word + _saveStep 1 unconditionally (0x46574-0x46598 /
 *  0x465b8-0x465d0), even when MX_sdSaveData @0x2baf4 returns -1106
 *  (0x2bb94-0x2bb98). Owner-approved deviation ROP2-B02: the same native
 *  frame/popup/ack flow shows a failure word instead when the real write
 *  returns false; the completed word appears only after a successful write.
 *
 *  Every test drives the REAL app.js host functions (extracted, not copied)
 *  and the real menu renderer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { saveFlowSelect, saveFlowTick } from '../src/ui/rop2/secondary.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function functionSource(name) {
  const marker = `function ${name}(`;
  const start = appSrc.indexOf(marker);
  assert.ok(start >= 0, `app.js contains ${name}`);
  const bodyStart = appSrc.indexOf('{', appSrc.indexOf(')', start));
  let depth = 0;
  for (let i = bodyStart; i < appSrc.length; i += 1) {
    if (appSrc[i] === '{') depth += 1;
    else if (appSrc[i] === '}') {
      depth -= 1;
      if (depth === 0) return appSrc.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced ${name}`);
}

function worldSandbox({ saveOk }) {
  const canvas = { dataset: {} };
  const calls = { save: 0, status: [] };
  const sandbox = {
    canvas,
    saveFlowSelect,
    saveFlowTick,
    ROP2_SAVE_POPUP,
    rop2: { content },
    rop2Host: { saves: { saveRun: () => { calls.save += 1; return saveOk; } } },
    runDigest: () => ({ mapId: 7 }),
    rop2Status: (text) => { calls.status.push(text); },
    Math,
    Number,
    JSON,
    String,
  };
  const src = [
    'var rop2WorldSaveStep = 0;',
    functionSource('publishRoP2SavePopup'),
    functionSource('rop2WorldQuikSave'),
    functionSource('rop2WorldSaveAdvance'),
    'this.quikSave = rop2WorldQuikSave; this.advance = rop2WorldSaveAdvance; this.step = () => rop2WorldSaveStep;',
  ].join('\n');
  vm.runInNewContext(src, sandbox);
  return { ...sandbox, calls };
}

test('ROP2-B02 native words: ProcessSave installs the done word regardless of the write result', () => {
  const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x46560), 0xebffebdb, 'bl GameData_SaveEndSwitch @0x46560 (collection kind)');
  assert.equal(u32(0x4659c), 0xebffec6b, 'bl GameData_SaveGame @0x4659c (run kind)');
  assert.equal(u32(0x46578), 0xe3a00000, 'mov r0,#0 (popup bank) @0x46578');
  assert.equal(u32(0x4657c), 0xe3a0100f, 'mov r1,#0x0f 저장완료 @0x4657c');
  assert.equal(u32(0x46594), 0xe5c32000, 'strb #1 (_saveStep done) @0x46594');
  assert.equal(u32(0x2bb94), 0x03e05e45, 'mvneq r5,#0x450 @0x2bb94');
  assert.equal(u32(0x2bb98), 0x02455001, 'subeq r5,r5,#1 (-1106) @0x2bb98');
});

test('ROP2-B02 world quicksave: a rejected write shows 저장 실패 instead of 저장완료', () => {
  const h = worldSandbox({ saveOk: false });
  assert.equal(h.quikSave(), 'quicksave:saving');
  let popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 14, '저장중 stands before the write');
  assert.equal(popup.text, '저장중');
  h.advance(); // 3 -> 2: still no write
  assert.equal(h.calls.save, 0);
  assert.equal(h.step(), 2);
  h.advance(); // 2 -> 1 + the real write returns false
  assert.equal(h.calls.save, 1);
  assert.equal(h.step(), 1);
  popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 15, 'the native done popup slot is kept');
  assert.equal(popup.text, '저장 실패', 'Approved ROP2-B02 failure notice');
  assert.notEqual(popup.text, '저장완료', 'never claims success after a rejected write');
  assert.equal(h.canvas.dataset.rop2Quicksave, 'refused');
});

test('ROP2-B02 world quicksave: 저장완료 appears only after a successful write', () => {
  const h = worldSandbox({ saveOk: true });
  h.quikSave();
  h.advance();
  assert.notEqual(JSON.parse(h.canvas.dataset.rop2WorldSave).text, '저장완료');
  h.advance();
  assert.equal(h.calls.save, 1);
  const popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 15);
  assert.equal(popup.text, '저장완료');
  assert.equal(h.canvas.dataset.rop2Quicksave, 'saved');
});

function collectionSandbox({ saveOk }) {
  const canvas = { dataset: {} };
  const calls = { save: 0, profile: 0 };
  const sandbox = {
    canvas,
    saveFlowSelect,
    saveFlowTick,
    ROP2_SAVE_POPUP,
    rop2: { content },
    rop2Host: { saves: { flushCollectionSave: () => { calls.save += 1; return saveOk; } } },
    persistRoP2Profile: () => { calls.profile += 1; },
    Math,
    Number,
    JSON,
    String,
  };
  const src = [
    'var rop2WorldSaveStep = 0; var rop2CollSaveStep = 0;',
    functionSource('publishRoP2SavePopup'),
    functionSource('rop2CollectionQuikSaveOpen'),
    functionSource('rop2CollectionSaveAdvance'),
    'this.open = rop2CollectionQuikSaveOpen; this.advance = rop2CollectionSaveAdvance; this.step = () => rop2CollSaveStep;',
  ].join('\n');
  vm.runInNewContext(src, sandbox);
  return { ...sandbox, calls };
}

test('ROP2-B02 collection quicksave: a rejected SaveEndSwitch shows 콜렉션 저장 실패', () => {
  const h = collectionSandbox({ saveOk: false });
  assert.equal(h.open(), true);
  // S17-R3-03: QuikSave_OnMsgOpen @0x45b08 only installs the popup state inside
  // the op70 EventMgr_Render; QuikSave_Render @0x465e4 first paints on the next
  // frame after ProcessSave 3->2.
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'op70 frame paints the EventMgr background');
  h.advance();
  assert.equal(h.calls.save, 0);
  let popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 18, '콜렉션 저장중 before the write');
  assert.equal(popup.text, '콜렉션 저장중');
  h.advance();
  assert.equal(h.calls.save, 1);
  assert.equal(h.calls.profile, 1, 'the profile-only fallback still runs');
  popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 19);
  assert.equal(popup.text, '콜렉션 저장 실패');
  assert.equal(h.canvas.dataset.rop2CollectionSave, 'refused');
});

test('ROP2-B02 collection quicksave: 콜렉션 저장완료 only after a successful write', () => {
  const h = collectionSandbox({ saveOk: true });
  h.open();
  h.advance();
  h.advance();
  assert.equal(h.calls.save, 1);
  assert.equal(h.calls.profile, 0);
  const popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 19);
  assert.equal(popup.text, '콜렉션 저장완료');
  assert.equal(h.canvas.dataset.rop2CollectionSave, 'saved');
});

test('ROP2-B02 system/notebook save: a rejected run write renders 저장 실패 in the native popup', () => {
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5); // System leaf
  menu.key('down'); // row 1: 저장하기
  assert.equal(menu.snapshot().sel, 1);
  menu.key('OK');
  assert.equal(menu.snapshot().saveStep, 3);

  const canvas = { dataset: {} };
  const calls = { save: 0, status: [] };
  const sandbox = {
    canvas,
    rop2Menu: menu,
    rop2Host: { saves: { saveRun: () => { calls.save += 1; return false; } } },
    runDigest: () => ({}),
    rop2Status: (text) => { calls.status.push(text); },
    Math,
    Number,
    JSON,
    String,
  };
  vm.runInNewContext(`${functionSource('rop2MenuSaveCommitFrame')}; this.commit = rop2MenuSaveCommitFrame;`, sandbox);

  sandbox.commit(); // 3 -> 2: 저장중, nothing written
  assert.equal(calls.save, 0);
  assert.equal(menu.snapshot().saveStep, 2);
  sandbox.commit(); // 2 -> 1: real write returns false
  assert.equal(calls.save, 1);
  const snap = menu.snapshot();
  assert.equal(snap.saveStep, 1, 'native done step / ack flow is kept');
  assert.equal(snap.saveFailed, true, 'Approved ROP2-B02 marks the rejected write');

  const plan = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const labels = plan.draws.filter((d) => d.kind === 'opt-label').map((d) => d.text);
  assert.ok(labels.includes('저장 실패'), 'the native popup shows the failure word');
  assert.ok(!labels.includes('저장완료'), 'no success acknowledgement after a rejected write');
});

test('ROP2-B02 system/notebook save: success keeps the native 저장완료 popup', () => {
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5);
  menu.key('down');
  menu.key('OK');
  const sandbox = {
    canvas: { dataset: {} },
    rop2Menu: menu,
    rop2Host: { saves: { saveRun: () => true } },
    runDigest: () => ({}),
    rop2Status: () => {},
    Math,
    Number,
    JSON,
    String,
  };
  vm.runInNewContext(`${functionSource('rop2MenuSaveCommitFrame')}; this.commit = rop2MenuSaveCommitFrame;`, sandbox);
  sandbox.commit();
  sandbox.commit();
  const snap = menu.snapshot();
  assert.equal(snap.saveStep, 1);
  assert.equal(snap.saveFailed, false);
  const labels = describeRoP2MenuDraw(snap, { inventory: [] }, content)
    .draws.filter((d) => d.kind === 'opt-label').map((d) => d.text);
  assert.ok(labels.includes('저장완료'));
  assert.ok(!labels.includes('저장 실패'));
});
