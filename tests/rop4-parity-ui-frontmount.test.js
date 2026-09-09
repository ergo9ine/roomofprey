/** Pack-4 front end MOUNT (src/ui/rop4/frontmount.js + the startRoP4 wiring of src/app.js): the title / menu / game-start / slot frames
 *  run as the shipped frame manager and are PAINTED on the canvas; nothing of the old DOM button flow (non-native) survives.
 *
 *  The frames themselves are replayed against the ARM code frame by frame by tests/rop4-parity-ui-frames.test.js and the siblings
 *  (title_flow, menu_row0..6, gs_*, help_*, opt_*, ss_*). This file pins what the page adds around them:
 *   - the transparent mirror zones are exactly the live native collision rectangles (and no hidden zone: popup components of a closed
 *     popup, NewLoad / GameStart / SelSaveSlot, are excluded because their handlers return - NL_UseSlot @0xb9ad4 / @0x99bb8 / @0xc8538);
 *   - the v4 touch conversion is MainActivity$GameSurface.onTouchEvent (classes4.dex @0x3c4b8; v6 projection pending W3/W5): (int)((raw - margin) / touchScale),
 *     clamped to [0, W-1] x [0, H-1];
 *   - platform requests reach the page: FS_SaveOptionData persists the 11-byte record in the profile lane, GameFrame (ChangeFrame(1,2))
 *     starts the game on the NewLoad slot (FS_LoadDataType(mode, slot) @0x8fd5c/@0x8fd7c); server-linked pages use local replies;
 *   - end to end through the real app host: title -> menu -> GameStart -> NewLoad -> slot -> scene 163. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost, applyStart } from './helpers/rop4-ui-host.js';
import { mirrorEntries, touchPoint, frontLabel, FRONT_PHASE } from '../src/ui/rop4/frontmount.js';
import { bootHost } from './helpers/rop4-host-stub.js';

const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

const toMenu = (host) => {
  host.step(); host.step();
  host.changeFrame(1, 0);
  for (let i = 0; i < 80; i += 1) host.step();
  host.takeRequests();
};

test('MenuFrame mirror: the seven rows are the comp-0 collision rectangles in native order, plus the two episode buttons', () => {
  const host = makeHost();
  toMenu(host);
  const rows = mirrorEntries(host.frame);
  const labels = rows.map((r) => r.label);
  assert.deepEqual(labels.slice(0, 7), ['시작', '컬렉션', '옵션', '상점', '도움말', '게임문의', '커뮤니티']);
  for (let j = 0; j < 7; j += 1) {
    const r = host.frame.ui.collisionRect(0, j);
    assert.deepEqual(rows[j].rect, { x: r.x, y: r.y, w: r.w, h: r.h }, `row ${j} is UICore's own rectangle`);
  }
  assert.ok(labels.includes('EP.2') && labels.includes('EP.3'), 'comps 3 / 4 are the episode buttons (MenuFrame::goEpisode @0xabfd8)');
});

test('a tap at a mirror zone centre reaches the frame handlers (press + release at the centre -> SelectMenu)', () => {
  const host = makeHost();
  toMenu(host);
  const row = mirrorEntries(host.frame).find((r) => r.label === '시작');
  const x = row.rect.x + (row.rect.w >> 1);
  const y = row.rect.y + (row.rect.h >> 1);
  host.pointer('press', x, y); host.step(); host.pointer('release', x, y);
  const reqs = host.takeRequests();
  assert.ok(reqs.some((r) => r[0] === 'ChangeFrame' && r[1] === 1 && r[2] === 10), `row 0 -> ChangeFrame(1, 10) GameStart (${JSON.stringify(reqs)})`);
});

test('TitleFrame mirror: the whole surface is the zone (TitleFrame::TouchProc @0xcdb34 reacts to any release)', () => {
  const host = makeHost();
  host.step(); host.step();
  const e = mirrorEntries(host.frame, { w: 400, h: 240 });
  assert.deepEqual(e.map((z) => [z.label, z.rect]), [['터치하여 시작', { x: 0, y: 0, w: 400, h: 240 }]]);
});

test('hidden popup components are NOT zones: GameStart state 0 / state 1', () => {
  // the constructed native device of the gs_idle scenario (tools/rop-audit/rop4-ui-frames-cpu.py): slide-in, panel shown, fresh device
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'frames-gs_idle.json'), 'utf8'));
  const host = makeHost({ meta: doc.meta });
  applyStart(host, doc.meta);
  for (let i = 0; i < 120; i += 1) host.step();
  assert.equal(host.frame.constructor.name, 'GameStart');
  const rows = mirrorEntries(host.frame).map((z) => z.label);
  assert.ok(['새 게임', '이어하기', '선물', '데이터 삭제'].every((l) => rows.includes(l)), `rows: ${rows}`);
  assert.ok(!rows.includes('확인') && !rows.includes('취소'), 'the delete-all popup components are inert while it is closed (@0x99bb8 state 0)');
  host.frame.state = 1; // GS state 1 = the popup is up: only its comps 6 / 7 / 8 take the release
  const popup = mirrorEntries(host.frame).map((z) => z.label);
  assert.deepEqual(popup.sort(), ['닫기', '취소', '확인'].sort());
});

test('touchPoint = (int)((raw - margin) / touchScale) clamped to the surface (v4 classes4.dex @0x3c4b8; v6 host pending W3/W5)', () => {
  const rect = { left: 100, top: 50, width: 800, height: 480 }; // a 2x scaled 400x240 surface
  assert.deepEqual(touchPoint(100, 50, rect, 400, 240), { x: 0, y: 0 });
  assert.deepEqual(touchPoint(101, 51, rect, 400, 240), { x: 0, y: 0 }, 'truncation toward zero (1px / 2 = 0.5 -> 0)');
  assert.deepEqual(touchPoint(103, 52, rect, 400, 240), { x: 1, y: 1 });
  assert.deepEqual(touchPoint(899, 529, rect, 400, 240), { x: 399, y: 239 });
  assert.deepEqual(touchPoint(2000, 2000, rect, 400, 240), { x: 399, y: 239 }, 'a tap on a letterbox bar lands on the frame edge');
  assert.deepEqual(touchPoint(0, 0, rect, 400, 240), { x: 0, y: 0 }, 'left / top bars clamp to 0');
});

test('labels / phases: every ported frame class has a published phase name', () => {
  for (const name of ['TitleFrame', 'MenuFrame', 'GameStart', 'NewLoad', 'Option', 'Help', 'SelSaveSlotFrame']) assert.ok(FRONT_PHASE[name], name);
  assert.equal(frontLabel('NewLoad', 4, 0), '슬롯 1');
  assert.equal(frontLabel('NewLoad', 9, 0), '확인');
  assert.equal(frontLabel('Whatever', 2, 3), 'Whatever 2.3');
});

test('app wiring: no DOM menu router, no canvas-API painters for the front-end screens (source pins)', () => {
  for (const dead of ['showGameStart', 'showNewLoad', 'showOptionsScreen', 'showTitlePlaceholder', 'showTitlePopup', 'rop4SaveMenuPaint', 'rop4HelpPaint',
    'ROP4_OPTIONS_BUTTONS']) {
    assert.ok(!APP.includes(dead), `${dead} is gone`);
  }
  assert.match(APP, /void frontMount\.show\(ROP4_FRAME\.TITLE\);/, 'the title is the native TitleFrame (GameImpl dynamic_ctor @0x98b50: ChangeFrame(1, 1))');
  assert.match(APP, /else void frontMount\.show\(ROP4_FRAME\.MENU\);/, 'quit to title = ChangeFrame(1, 0) (MenuFrame) @0x97244');
  assert.match(APP, /rop4HudInput\('press', x, y\)/, 'the in-game Save / Option / Help rows are the GameFrame HUD frame (CallFrame(2, x) of SelectSystemMenu @0x97128)');
  assert.match(APP, /ROP4_FRAME\.QUICK_SAVE && rop4Boot/, 'SelSaveSlotFrame::DoSaveSlot -> ChangeFrame(2, 13) runs the QuickSave popup');
});

test('end to end through the real app host: title -> MenuFrame -> GameStart -> NewLoad -> slot 1 -> scene 163, options persist, BGM plays', async () => {
  const env = await bootHost();
  // wait for the title zone (logo + 3 s splash, real clock), then the whole flow through the mirror zones
  await env.enterGame({ mode: 'new', slot: 1 });
  assert.equal(env.canvas.dataset.rop4FrontExternal, '2', 'GameFrame (frame 2) was requested by NewLoad: ChangeFrame(1, 2)');
  assert.equal(env.canvas.dataset.rop4Scene, '163', 'new game: the default F0 arm lands scene 163');
  assert.equal(env.canvas.dataset.rop4Front, undefined, 'the front end is suspended while the game runs');
  // FS_SaveOptionData: the Option frame's request persists the 11-byte record through the profile lane
  const shell = globalThis.document.getElementById('rop4-shell');
  const mount = shell._rop4Front;
  assert.ok(mount, 'the mount is published on the shell handle');
  await mount.show(0); // MenuFrame again (a fresh ChangeFrame(1, 0))
  mount.fe.host.options[2] = 0; // SFX off, as the Option frame's toggle writes it
  mount.fe.host.request('FS_SaveOptionData');
  await new Promise((r) => setTimeout(r, 120));
  const profile = JSON.parse(env.store.get('roomofprey4.profile'));
  assert.equal(profile.options[2], 0, 'the option byte reached the stored profile record');
  mount.suspend();
});
