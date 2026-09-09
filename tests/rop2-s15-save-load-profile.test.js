import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { initSwitch } from '../src/game/rop2/saves.js';
import { describeRoP2ConfirmDraw, describeRoP2ResReqDraw } from '../src/render/rop2/title.js';
import { describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { saveFlowTick } from '../src/ui/rop2/secondary.js';

const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);

/* -------------------------------------------------------------------------
 * S15-05: New game retains the old collection character roster
 * GameData_initSwitch @0x407bc resets profile switches and endings,
 * but never clears _switchListUpChar (0xa145c).
 * ------------------------------------------------------------------------- */
test('S15-05 original bug: GameData_initSwitch clears profile/endings but retains character roster', () => {
  // GameData_initSwitch @0x407bc:
  // 0x407d0-0x40964: clears char, select, event, npc, door, passChar, situ,
  // profile (0x4080c), endings (0x408d0), but never touches _switchListUpChar (0xa145c).
  assert.equal(u32(0x407bc), 0xe92d4070, 'push {r4, r5, r6, lr} @0x407bc (GameData_initSwitch)');

  const state = {
    charBytes: [1, 2],
    keywordBytes: [1, 2],
    profileSwitchBytes: [1, 2, 3],
    listUpCharBytes: [1, 2, 1], // character roster from previous runs
    selectBytes: [1],
    eventBytes: [1],
    npcBytes: [1],
    doorBytes: [1],
    passCharBytes: [1],
    situBytes: [1],
    eachMapSituBytes: [1, 2, 3, 4, 5, 6, 7],
    doorSwitchBytes: [1],
    npcSwitches: { 0: 1 },
    showHero: 1,
    keywordAccessStatus: [1, 1, 1, 1],
  };
  const profile = { endings: [1, 2, 3, 4] };

  initSwitch(state, profile);

  assert.deepEqual(state.profileSwitchBytes, [], 'profile switches are wiped');
  assert.deepEqual(profile.endings, [0, 0, 0, 0], 'endings are wiped');
  assert.deepEqual(state.listUpCharBytes, [1, 2, 1], 'ORIGINAL-BUG: character roster survives initSwitch');
});

/* -------------------------------------------------------------------------
 * S15-08: New-game deletion notice draws OK with the wrong button colors
 * NewGame_Render @0x75650:
 * 0x75a20 mov r5, #1; 0x75a3c str r5, [sp, #4]; 0x75a40 bl #0x62e60
 * MenuFrame_drawMenuSelRect @0x62e60: selected=1 uses body 0x444738, edge 0xe1bd76.
 * ------------------------------------------------------------------------- */
test('S15-08: New-game deletion notice draws single OK button with selected: true', () => {
  // NewGame_Render deletion branch passes selected=1 @0x75a20:
  assert.equal(u32(0x75a20), 0xe3a05001, 'mov r5, #1 @0x75a20 (selected = 1)');
  assert.equal(u32(0x75a3c), 0xe58d5004, 'str r5, [sp, #4] @0x75a3c');
  assert.equal(u32(0x75a40), 0xebffb506, 'bl MenuFrame_drawMenuSelRect @0x75a40');

  const plan = describeRoP2ConfirmDraw({
    sel: 0,
    bodyText: '삭제되었습니다.',
    deleteNotice: true,
    rowLabels: ['OK'],
  });

  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rects.length, 1, 'sole OK button');
  assert.equal(rects[0].selected, true, 'deletion notice OK button is selected (body #444738, edge #e1bd76)');
  assert.equal(rects[0].x, 120);
  assert.equal(rects[0].y, 275);
  assert.equal(rects[0].w, 66);
  assert.equal(rects[0].h, 16);
});

/* -------------------------------------------------------------------------
 * S15-13: Restart save acknowledgement omits the APK's first-frame grey text
 * ResReQ_Render @0x74a34:
 * 0x74bfc last HF_SetColor sets 0x4c4c4c (No button unselected color);
 * 0x74cf8 draws T_MAINM[36] '저장했습니다.' without HF_SetColor on state 1;
 * 0x74d2c restores white for OK button, so frame 1+ is white.
 * ------------------------------------------------------------------------- */
test('S15-13 reproduce original: restart save notice body is #4c4c4c on frame 0, #ffffff on frame 1+', () => {
  // ResReQ_Render @0x74a34:
  assert.equal(u32(0x74a34), 0xe92d4ff0, 'push {r4, r5, r6, r7, r8, sb, sl, fp, lr} @0x74a34 (ResReQ_Render)');

  const frame0 = describeRoP2ResReqDraw({
    resState: 1,
    isRestart: 1,
    bodyText: '저장했습니다.',
    labels: ['OK'],
    frame: 0,
  });
  const bodyText0 = frame0.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  const okText0 = frame0.draws.find((d) => d.kind === 'text' && d.text === 'OK');
  assert.ok(bodyText0 && okText0);
  assert.equal(bodyText0.color, '#4c4c4c', 'ORIGINAL-BUG: first completed frame inherits unselected grey #4c4c4c');
  assert.equal(okText0.color, '#ffffff', 'OK label is white');

  const frame1 = describeRoP2ResReqDraw({
    resState: 1,
    isRestart: 1,
    bodyText: '저장했습니다.',
    labels: ['OK'],
    frame: 1,
  });
  const bodyText1 = frame1.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.ok(bodyText1);
  assert.equal(bodyText1.color, '#ffffff', 'subsequent frames draw body in white #ffffff');
});

/* -------------------------------------------------------------------------
 * S15-18: Keyword icons remain highlighted while category tabs own focus
 * KeywordMenu_drawBg @0x59d58 (0x59f80..0x59f88): when _keyWordTab != 0,
 * branches to 0x59f10, passing selection=0 and gridFocus=0.
 * KeywordMenu_drawIcon @0x59b18:
 * Tab-focus branch 0x59b70..0x59bd4 chooses CMENU 14 for nonzero switch;
 * 0x59c04..0x59c2c chooses badge 10 for state 2.
 * ------------------------------------------------------------------------- */
test('S15-18: Keyword icons and badges dim to CMENU 14/10 while category tabs own focus', () => {
  // KeywordMenu_drawIcon @0x59b18 tab-focus branch:
  assert.equal(u32(0x59b88), 0xe3530000, 'cmp r3, #0 @0x59b88 (check gridFocus)');
  assert.equal(u32(0x59bc4), 0xe3a0100e, 'mov r1, #0xe @0x59bc4 (CMENU 14 for tab focus)');
  assert.equal(u32(0x59c1c), 0x03a0100a, 'moveq r1, #0xa @0x59c1c (CMENU 10 badge for tab focus)');

  const raw = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
  const content = loadRoP2Content(raw);

  // When gridFocus is false (tabs own focus):
  const tabFocusPlan = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 0,
    cat: 0,
    gridFocus: false,
    content,
    kwSwitch: () => 2,
    heading: '키워드',
    openTotal: 10,
  });

  const tabIcons = tabFocusPlan.draws.filter((d) => d.kind === 'kw-icon');
  const tabBadges = tabFocusPlan.draws.filter((d) => d.kind === 'kw-badge');
  const tabCursors = tabFocusPlan.draws.filter((d) => d.kind === 'kw-cursor');

  assert.ok(tabIcons.length > 0);
  assert.equal(tabIcons[0].child, 14, 'acquired keyword cell dims to CMENU 14 while tabs own focus');
  assert.equal(tabBadges[0].child, 10, 'unread badge dims to CMENU 10 while tabs own focus');
  assert.equal(tabCursors.length, 0, 'no grid cursor while tabs own focus');

  // When gridFocus is true (grid owns focus):
  const gridFocusPlan = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 0,
    cat: 0,
    gridFocus: true,
    content,
    kwSwitch: () => 2,
    heading: '키워드',
    openTotal: 10,
  });

  const gridIcons = gridFocusPlan.draws.filter((d) => d.kind === 'kw-icon');
  const gridBadges = gridFocusPlan.draws.filter((d) => d.kind === 'kw-badge');
  const gridCursors = gridFocusPlan.draws.filter((d) => d.kind === 'kw-cursor');

  assert.equal(gridIcons[0].child, 15, 'selected cell uses CMENU 15 when grid owns focus');
  assert.equal(gridBadges[0].child, 9, 'selected cell uses CMENU 9 badge when grid owns focus');
  assert.equal(gridCursors.length, 1, 'cursor displayed when grid owns focus');
});

/* -------------------------------------------------------------------------
 * S15-V02: World quick save erases the busy popup on its first saving frame
 * SysMenu_ProcessSave @0x46514:
 * 0x4652c cmp r3, #3; 0x46530 beq 0x465ac
 * 0x465ac mov r3, #2; 0x465b0 strb r3, [r2]; 0x465b4 pop {r4,r5,r6,pc}
 * Step 3 -> 2 stores 2 and returns without touching popup; T_SYS 14 stands.
 * ------------------------------------------------------------------------- */
test('S15-V02: world quicksave preserves busy popup (id 14) during step 2 saving frame', () => {
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c (step 3 check)');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac (store step 2)');
  assert.equal(u32(0x465b0), 0xe5c23000, 'strb r3, [r2] @0x465b0');

  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const fnIdx = appSrc.indexOf('function rop2WorldSaveAdvance()');
  const fnEnd = appSrc.indexOf('function rop2WorldSaveModalInput()', fnIdx);
  assert.ok(fnIdx > 0 && fnEnd > fnIdx);
  const fnCode = appSrc.slice(fnIdx, fnEnd);

  const canvas = {
    dataset: {
      rop2WorldSave: JSON.stringify({ step: 3, bank: 't/T_SYS', id: 14, text: '저장중', dismiss: false }),
    },
  };
  const sandbox = {
    saveFlowTick,
    rop2Host: { saves: { saveRun: () => true } },
    canvas,
    runDigest: () => ({}),
    publishRoP2SavePopup: (p) => {
      if (p.closePopup) canvas.dataset.rop2WorldSave = 'idle';
      else canvas.dataset.rop2WorldSave = JSON.stringify({ step: sandbox.rop2WorldSaveStep, id: p.id });
    },
  };
  const script = 'var rop2WorldSaveStep = 3;\n' + fnCode + '\nthis.advance = rop2WorldSaveAdvance;\nthis.getStep = () => rop2WorldSaveStep;';
  vm.runInNewContext(script, sandbox);
  sandbox.advance();

  assert.equal(sandbox.getStep(), 2, 'stepped from 3 to 2');
  const cur = JSON.parse(canvas.dataset.rop2WorldSave);
  assert.equal(cur.id, 14, 'step 2 must retain busy popup T_SYS 14 (저장중)');
  assert.equal(cur.step, 2, 'dataset updated with step 2');
});

/* -------------------------------------------------------------------------
 * S24-01: Quicksave completion popup disappears while its invisible modal keeps swallowing input
 * SysMenu_ProcessSave @0x46514:
 * 0x46528 ldrsb r3, [r2]; 0x46534 cmp r3, #2; 0x4653c pop {r4,r5,r6,pc} (step 1 returns immediately)
 * QuikSave_Render @0x465e4: draws popup (0x46648) and text (0x46650) every frame until ack.
 * ------------------------------------------------------------------------- */
test('S24-01: world quicksave preserves completion popup (id 15) on subsequent frames until ack', () => {
  // SysMenu_ProcessSave returns immediately for step 1 without clearing popup:
  assert.equal(u32(0x46534), 0xe3530002, 'cmp r3, #2 @0x46534');
  assert.equal(u32(0x4653c), 0xe8bd8070, 'pop {r4, r5, r6, pc} @0x4653c');

  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const fnIdx = appSrc.indexOf('function rop2WorldSaveAdvance()');
  const fnEnd = appSrc.indexOf('function rop2WorldSaveModalInput()', fnIdx);
  const fnCode = appSrc.slice(fnIdx, fnEnd);

  const canvas = {
    dataset: {
      rop2WorldSave: JSON.stringify({ step: 1, bank: 't/T_SYS', id: 15, text: '저장완료', dismiss: true }),
    },
  };
  const sandbox = {
    saveFlowTick,
    rop2Host: { saves: { saveRun: () => true } },
    canvas,
    runDigest: () => ({}),
    publishRoP2SavePopup: (p) => {
      if (p.closePopup) canvas.dataset.rop2WorldSave = 'idle';
      else canvas.dataset.rop2WorldSave = JSON.stringify({ step: sandbox.rop2WorldSaveStep, id: p.id });
    },
  };
  const script = 'var rop2WorldSaveStep = 1;\n' + fnCode + '\nthis.advance = rop2WorldSaveAdvance;\nthis.getStep = () => rop2WorldSaveStep;';
  vm.runInNewContext(script, sandbox);

  // Advance frame while still in step 1 (before user ack):
  sandbox.advance();

  assert.equal(sandbox.getStep(), 1, 'remains in step 1 waiting for ack');
  const cur = JSON.parse(canvas.dataset.rop2WorldSave);
  assert.equal(cur.id, 15, 'completion popup T_SYS 15 (저장완료) must be preserved on subsequent ticks');
  assert.equal(cur.step, 1);
});





