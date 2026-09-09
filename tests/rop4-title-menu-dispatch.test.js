/** Pack-4 title-menu row dispatch + no-save confirm popup (fix units, 2026-09-19).
 *
 * Proves DISAGREE (a) and (b) of `tests/rop4-hub-faithful.test.js` resolved at
 * the port's own flow + app layer: every one of the seven `MenuFrame::SelectMenu
 * @0xac0b4` rows (PC+8 table @0xac0d0) dispatches to its catalogue (frame,sub);
 * port-ABSENT frames are NAMED fail-closed targets — never GameStart, never an
 * invented screen; and the row-1 no-save tap arms the `@0xac1d0` confirm popup
 * (text id 0x96, PostRender @0xac414/@0xac43c) whose press-0 confirm follows
 * the native arm `@0xabf10` (SetPopupState(0) + SFX 0x656, NO ChangeFrame).
 *
 * Native words are pinned straight from `.analysis/rop4/native/libroomofprey4.arm32`
 * (VA == file offset, PC+8). No image is opened anywhere (hard rule); no
 * device-derived value is baked — popup geometry stays LIVE-halves-sourced.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createTitleFlow, ROP4_MENUFRAME_ENTRIES, ROP4_TITLE_ROW_TARGETS,
} from '../src/game/rop4/titleflow.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const content = { endings: Array.from({ length: 40 }, (_, id) => ({ id, title: `E${id}` })) };
const freshMenu = () => {
  const flow = createTitleFlow({ content, saves: {} });
  flow.boot();
  flow.tapTitle();
  return flow;
};

test('row dispatch: each enabled title row lands on its catalogue (frame,sub) — 7/7 arms of @0xac0b4', () => {
  assert.equal(ROP4_TITLE_ROW_TARGETS.length, 7);
  assert.deepEqual(ROP4_TITLE_ROW_TARGETS.map((t) => [t.frame, t.sub]),
    ROP4_MENUFRAME_ENTRIES.map((e) => [e.frame, e.sub]),
    'the dispatch table mirrors the 7-row catalogue (SelectMenu arms: (1,10)/(2,4)/(2,27)/(2,20)/(2,25)/(2,24)/(2,23))');
  const rec0 = freshMenu().menuRowTap(0, { savePresent: false });
  assert.deepEqual({ verb: rec0.verb, frame: rec0.frame, entry: rec0.entry },
    { verb: 1, frame: 10, entry: 0 }, 'row0 -> GameStart (1,10) @0xac0f0 (replace)');
  assert.equal(rec0.screen, 'GameStart');
  const rec1 = freshMenu().menuRowTap(1, { savePresent: true });
  assert.deepEqual({ verb: rec1.verb, frame: rec1.frame }, { verb: 2, frame: 4 },
    'row1 gate-pass -> CharMenu hub (2,4) @0xac144 (push)');
  const rec2 = freshMenu().menuRowTap(2, { savePresent: true });
  assert.deepEqual({ verb: rec2.verb, frame: rec2.frame }, { verb: 2, frame: 27 },
    'row2 -> Option (2,27) @0xac150 — NOT GameStart');
  const rec4 = freshMenu().menuRowTap(4, { savePresent: true });
  assert.deepEqual({ verb: rec4.verb, frame: rec4.frame }, { verb: 2, frame: 25 },
    'row4 -> Help (2,25) @0xac190 — NOT GameStart');
  for (const [index, sub] of [[3, 20], [5, 24], [6, 23]]) {
    assert.deepEqual([ROP4_TITLE_ROW_TARGETS[index].frame, ROP4_TITLE_ROW_TARGETS[index].sub], [2, sub],
      `row${index} catalogue target (2,${sub})`);
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'refused');
    assert.throws(() => freshMenu().menuRowTap(index, { savePresent: true }), /live-service-excluded/,
      `row${index} keeps the named live-service refusal (never routed anywhere)`);
  }
  assert.throws(() => freshMenu().menuRowTap(7, { savePresent: true }), /unknown row/, 'no 8th row (cmp r1,#6 @0xac0c4)');
});

test('absent port frames are NAMED fail-closed targets (rows 1/4) — row 2 is BUILT (options screen)', () => {
  // MOVE FORWARD (options job): row 2 left the placeholder lane when the
  // Option (2,27) screen was built (src/render/rop4/options.js +
  // src/ui/rop4/options.js, mounted by app.js showOptionsScreen). Rows 1/4
  // keep their named placeholders. Moving BACK means: row 2 regains
  // landing='placeholder' + an absentInPort sentence (screen orphaned again)
  // and the asserts below fail first.
  for (const index of [1, 4]) {
    const target = ROP4_TITLE_ROW_TARGETS[index];
    assert.equal(target.landing, 'placeholder', `row${index} lands on a named placeholder`);
    assert.match(target.absentInPort, new RegExp(`native frame \\(${target.frame},${target.sub}\\)`),
      'the placeholder names the missing native frame id');
    assert.notDeepEqual([target.frame, target.sub], [1, 10], 'a placeholder never points at GameStart');
  }
  assert.match(ROP4_TITLE_ROW_TARGETS[1].absentInPort, /CharMenu/);
  assert.match(ROP4_TITLE_ROW_TARGETS[4].absentInPort, /Help/);
  const row2 = ROP4_TITLE_ROW_TARGETS[2];
  assert.equal(row2.landing, 'screen', 'row 2 lands on the BUILT options screen (was the named placeholder this job replaced)');
  assert.equal(row2.absentInPort, undefined);
  assert.match(row2.builtIn, /src\/render\/rop4\/options\.js/);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'options.js')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'ui', 'rop4', 'options.js')), true);
});

test('row 1 with no save: the @0xac1d0 confirm popup is ARMED as state — the row stays live', () => {
  const flow = freshMenu();
  const rec = flow.menuRowTap(1, { savePresent: false });
  assert.equal(rec.action, 'popup');
  assert.equal(rec.popup, 'no-save-confirm');
  assert.equal(rec.textId, 0x96, 'confirm popup text id 0x96 (painted by PostRender @0xac43c)');
  assert.match(rec.via, /@0xac1d0/, 'the record cites the popup body @0xac1d0');
  assert.match(rec.via, /SetPopupState\(1\) @0xac1d8->@0xabd5c/);
  assert.match(rec.via, /InitPopupState\(1\) @0xac1e4->@0xabd6c/);
  assert.match(rec.geometry, /LIVE/, 'popup geometry is live-halves-derived (@0xabdf4/@0xabe00), never baked');
  const snap = flow.snapshot();
  assert.equal(snap.popup, 'no-save-confirm', 'reader-decided STATE (effect-vs-state), not a dead button');
  assert.deepEqual({ frame: snap.frame, sub: snap.sub, menu: snap.menu },
    { frame: 1, sub: 0, menu: 'main' }, 'no navigation: still MenuFrame (1,0)');
});

test('row 1 confirm: press 0 follows the native arm @0xabf10; other presses leave the popup open', () => {
  const flow = freshMenu();
  flow.menuRowTap(1, { savePresent: false });
  assert.throws(() => flow.gameStartConfirm(true), /no confirm popup armed/,
    'the title popup is NOT the GameStart confirm family — the app must use menuPopupPress');
  const ignored = flow.menuPopupPress(1);
  assert.equal(ignored.action, 'popup-ignored');
  assert.match(ignored.via, /@0xabf08/);
  assert.equal(flow.snapshot().popup, 'no-save-confirm', 'mode-1 popup consumes press 0 only (bne @0xabf04)');
  const closed = flow.menuPopupPress(0);
  assert.equal(closed.action, 'popup-close');
  assert.equal(closed.sfx, 0x656, 'SFX 0x656 @0xabf4c tail b @0xc9574');
  assert.match(closed.via, /SetPopupState\(0\) @0xabd5c/);
  assert.match(closed.via, /no ChangeFrame/);
  const snap = flow.snapshot();
  assert.equal(snap.popup, null);
  assert.deepEqual({ frame: snap.frame, sub: snap.sub, menu: snap.menu },
    { frame: 1, sub: 0, menu: 'main' }, 'confirm stays on the menu — the native arm navigates nowhere');
  assert.throws(() => flow.menuPopupPress(0), /no title popup armed/, 'closed popup cannot be re-pressed');
});

test('native words for the fixed arms (binary, PC+8 applied)', () => {
  assert.equal(branchTarget(0xac120), 0x8d22c, 'row1 gate reader bl @0xac120');
  assert.equal(u32(0xac128), 0x0a000028, 'beq @0xac128');
  assert.equal(branchTarget(0xac128), 0xac1d0, 'no-save tap -> popup body @0xac1d0');
  assert.equal(u32(0xac1d4), 0xe3a01001, 'mov r1,#1 (state 1) @0xac1d4');
  assert.equal(branchTarget(0xac1d8), 0xabd5c, 'SetPopupState @0xabd5c');
  assert.equal(branchTarget(0xac1e4), 0xabd6c, 'InitPopupState @0xabd6c');
  assert.equal(u32(0xabf08), 0xe3570000, 'confirm gate cmp r7,#0 @0xabf08');
  assert.equal(branchTarget(0xabf0c), 0xabf04, 'press != 0 returns @0xabf04 — popup stays open');
  assert.equal(branchTarget(0xabf28), 0xabd5c, 'confirm closes via SetPopupState(0) @0xabf28');
  assert.equal(u32(0xabf48), 0xe3a01e65, 'SFX #0x650 base @0xabf48');
  assert.equal(u32(0xabf4c), 0xe2811006, '+6 -> SFX 0x656 @0xabf4c');
  assert.equal(u32(0xac43c), 0xe3a00096, 'popup text id #0x96 @0xac43c');
});

test('app wiring: the title menu is the ported native MenuFrame — no DOM row router, the game handed over as an ExternalFrame request (the hub is a frame)', () => {
  // Pre-audit this pinned the DOM `showMenu` (titleflow.menuRowTap + showTitlePlaceholder + a disabled-row list): non-native. The rows,
  // the no-CG-data popup (@0xac1d0) and every ChangeFrame target are frames/menu.js (replayed by menu_row0..6 / menu_cg_popup in
  // tests/rop4-parity-ui-frames.test.js); the page keeps only the requests the frame host cannot run itself.
  assert.ok(!/flow\.menuRowTap\(index|showTitlePlaceholder|showTitlePopup|const entries = \['시작'/.test(APP), 'the DOM row router is gone');
  assert.match(APP, /const frontMount = createFrontMount\(\{/, 'the front end is mounted');
  assert.match(APP, /if \(id === ROP4_FRAME\.GAME\) \{/, 'ChangeFrame(1,2) = GameFrame starts the game with the NewLoad slot');
  assert.ok(!/showCharHub/.test(APP), 'the DOM hub screen is gone: row 1 (2,4) creates the shipped CharMenu frame (frames/charmenu.js)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frontend.js'), 'utf8'), /\.\.\.COLLECT_FACTORIES/, 'the front end carries the CharMenu factory');
});
