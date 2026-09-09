/** RoP2 HOST TITLE confirm-popup tests — the native NewGame_* 0x73ce8 /
 *  0x61bfc / 0x753bc contract at the adapter seam:
 *  - entry 0 (LEFT, touch zone x 45..111) is '예' (t/T_SYS[0], drawn at
 *    CX-42 by NewGame_Render 0x75650) and answers confirm:<kind>:yes;
 *  - entry 1 (RIGHT, zone x 129..195) is '아니오' (t/T_SYS[1] at CX+42;
 *    selectNewGame(1) -> StartMenu_OnMsgOpen(0)) and answers confirm:<kind>:no;
 *  - taps follow the MenuFrame_SelectTouchMenuList 0x61bfc two-tap rule over
 *    the cursor seeded per kind (setSelMenu curSel: newGame 1, continue 0,
 *    restart 1);
 *  - a confirm answer the host cannot serve publishes rop2TitleError with the
 *    greppable 'seam REFUSED' marker instead of passing silently.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/index.js';
import {
  ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION, ROP2_CONFIRM_POPUP, ROP2_START_MENU,
} from '../src/render/rop2/title.js';
import { parseSpriteRecord, drawSpriteCell } from '../src/render/rop2/sprite.js';

/* ------------------------------------------------------------ helpers --- */

/** The REAL touch coordinates of the two popup entries (zone centres). */
const ROW0 = { x: ROP2_CONFIRM_POPUP.rows.entry0x + ROP2_CONFIRM_POPUP.rows.w / 2, y: ROP2_CONFIRM_POPUP.rows.y + 8 }; // (78, 283)
const ROW1 = { x: ROP2_CONFIRM_POPUP.rows.entry1x + ROP2_CONFIRM_POPUP.rows.w / 2, y: ROP2_CONFIRM_POPUP.rows.y + 8 }; // (162, 283)
const START_ROW_Y = ROP2_START_MENU.rowYs.map((y) => y + ROP2_START_MENU.rect.h / 2); // row centres at x=120

function makeHarness(session) {
  const published = {};
  const calls = [];
  const ctx = {
    publish: (key, value) => { published[key] = String(value); },
    gameTickMs: 50,
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      // This suite exercises the overwrite confirmation itself; the native
      // no-save row-0 arm is covered separately and bypasses this popup.
      titleHasSave: () => true,
      ...session,
    },
  };
  const adapter = createRoP2TitleAdapter(ctx);
  adapter.mount();
  adapter.handlePointer(120, 200); // intro -> idle
  adapter.tick(50);
  adapter.handlePointer(120, 200); // idle -> exit
  adapter.tick(50 * 40); // exit motion overruns -> 'to-menu'
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7);
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'start');
  return { adapter, published, calls };
}

/** Activate start-menu row i (two-tap rule for non-cursor rows) -> confirm. */
function openConfirm(adapter, calls, i) {
  const before = calls.length;
  if (i !== adapter.status().startSel) {
    assert.equal(adapter.handlePointer(120, START_ROW_Y[i]), 'move');
    adapter.tick(50);
  }
  const target = ROP2_START_MENU.targets[i];
  assert.equal(adapter.handlePointer(120, START_ROW_Y[i]), `confirm:${target}`);
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(calls.length, before); // opening a popup never touches the seam
  return adapter.status();
}

/* --------------------------------------------------------------- tests -- */

test('confirm geometry sanity: the repro rows really hit entries 0/1 at (78,283)/(162,283)', () => {
  assert.deepEqual(ROW0, { x: 78, y: 283 });
  assert.deepEqual(ROW1, { x: 162, y: 283 });
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.newGame, 1);
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.continue, 0);
  assert.equal(ROP2_CONFIRM_POPUP.defaultCursor.restart, 1);
});

test('newGame confirm: row 1 (아니오, default cursor) answers NO on the first tap; row 0 (예) needs move+activate', () => {
  const { adapter, published, calls } = makeHarness();
  openConfirm(adapter, calls, 0); // new-game -> confirm, cursor defaults to 1
  assert.equal(adapter.status().confirmSel, 1, 'native curSel for newGame is 1');

  // Tap the RIGHT entry (162,283) — it is the cursor row, so it answers NO.
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:no', 1]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-no');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);

  // Reopen and tap the LEFT entry (78,283): first tap MOVES the cursor only,
  // second tap activates YES. A single tap must not answer, and the row that
  // answers YES is entry 0 — this fails if the mapping is inverted.
  openConfirm(adapter, calls, 0);
  const before = calls.length;
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(calls.length, before, 'a move tap must not reach the seam');
  assert.equal(published.rop2TitleEvent, 'confirm-move:0');
  adapter.tick(50);
  // 예 over an existing save first REMOVES it (NewGame_selectNewGame
  // @0x75400 MX_sdRemove "at") and raises the '삭제되었습니다.' notice
  // (setPopupMsg(4, 9) @0x7543c); only the notice's OK starts the run.
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'delete-notice');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-delete');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().deleteNotice, true);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(87 + 33, 275 + 8), 'confirm-yes'); // notice OK zone (CX-0x21, CY+0x4b)
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-yes');
  assert.equal(adapter.status().phase, 'start');
});

test('continue confirm: default cursor 0 makes ONE tap on row 0 answer YES; row 1 answers NO after a move', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 1); // start row 1 = 불러오기 -> continue
  assert.equal(adapter.status().confirmSel, 0, 'native curSel for continue is 0');

  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes'); // 예 is pre-selected
  assert.deepEqual(calls.at(-1), ['confirm:continue:yes', 0]);
  adapter.tick(50);

  openConfirm(adapter, calls, 1);
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'move'); // 아니오 needs the cursor first
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:continue:no', 1]);
});

test('restart confirm: default cursor 1 mirrors newGame (row 1 answers NO, row 0 answers YES after a move)', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 2); // start row 2 = 다시하기 -> restart
  assert.equal(adapter.status().confirmSel, 1, 'native curSel for restart is 1 (forced @0x74d98)');

  assert.equal(adapter.handlePointer(ROW1.x, ROW1.y), 'confirm-no');
  assert.deepEqual(calls.at(-1), ['confirm:restart:no', 1]);
  adapter.tick(50);

  openConfirm(adapter, calls, 2);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  // 예 with _iNewMenuState 2 opens ResReQ (@0x75468), never the run itself.
  const before = calls.length;
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'resreq-open');
  assert.equal(adapter.status().phase, 'resreq');
  assert.equal(calls.length, before, 'ResReQ_OnMsgOpen touches no seam');
  assert.equal(adapter.handleKey('left'), 'move'); // _isRestart 0 -> 1
  assert.equal(adapter.handleKey('OK'), 'resreq-saved'); // LoadGame(0) + state 1
  assert.equal(adapter.handleKey('OK'), 'confirm-yes'); // state 1 -5 -> setLoadWhat(3)
  assert.deepEqual(calls.at(-1), ['confirm:restart:yes', 0]);
});

test('confirm keys: left/right move the seeded cursor, OK answers with the cursor row', () => {
  const { adapter, calls } = makeHarness();
  openConfirm(adapter, calls, 0); // newGame, cursor 1 (아니오)
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(adapter.handleKey('OK'), 'delete-notice'); // -5 -> selectNewGame(0): delete + notice
  assert.deepEqual(calls.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(adapter.handleKey('CLR'), 'none'); // the notice answers -5/'5' only (@0x754a8)
  assert.equal(adapter.handleKey('OK'), 'confirm-yes'); // notice -5 -> setLoadWhat(3) @0x755e4
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);

  openConfirm(adapter, calls, 0);
  assert.equal(adapter.handleKey('OK'), 'confirm-no'); // cursor still defaults to 1
  assert.deepEqual(calls.at(-1), ['confirm:newGame:no', 1]);
});

test('confirm refusal: a seam without titleActivate publishes rop2TitleError with the seam REFUSED marker', () => {
  const { adapter, published, calls } = makeHarness({ titleActivate: undefined });
  openConfirm(adapter, calls, 0);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED/);
  assert.match(published.rop2TitleError, /confirm:newGame:delete/); // the save removal is the first seam call
  assert.equal(published.rop2TitleEvent, 'confirm-newGame-delete'); // the row DID answer
  assert.equal(adapter.status().deleteNotice, false, 'no fake notice over a save that was not removed');
});

test('confirm refusal: a throwing seam is caught and published, never rethrown into the tap pump', () => {
  const { adapter, published, calls } = makeHarness({
    titleActivate: () => { throw new Error('no wired surface'); },
  });
  openConfirm(adapter, calls, 1); // continue
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED "confirm:continue:yes" — no wired surface/);
  assert.equal(adapter.status().phase, 'start'); // the popup still closed honestly
  adapter.tick(50);

  // A later reopen keeps refusing while the seam is still broken (no silent
  // success, no crash): the YES answer is published as refused again.
  openConfirm(adapter, calls, 0); // reopen as newGame
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'confirm-yes:seam-refused');
  assert.match(published.rop2TitleError, /seam REFUSED "confirm:newGame:delete"/);
});

test('delete notice: acknowledging it starts the game through the YES seam (NewGame_KeyPressed 0x755e4)', () => {
  const { adapter, calls, published } = makeHarness();
  openConfirm(adapter, calls, 0);
  adapter.showDeleteNotice();
  assert.equal(adapter.handlePointer(10, 10), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(ROW0.x, ROW0.y), 'swallow'); // the notice eats row taps
  adapter.tick(50);
  assert.equal(adapter.handlePointer(87 + 33, 275 + 8), 'confirm-yes'); // its OK zone starts the game
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleError, ''); // served -> clean
  assert.equal(adapter.status().phase, 'start');
});

test('paint keeps a latched refusal on rop2TitleError', () => {
  const published = {};
  const ops = [];
  const ctx2d = {
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() { ops.push(1); }, restore() { ops.push(1); },
    translate() {}, scale() {},
    fillRect() {}, drawImage() {}, fillText() {},
  };
  const fakeAssets = {
    banks: { PRESS: [{ width: 134, height: 5 }], GRADE: [{ width: 70, height: 82 }] },
    sprites: {
      TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
    },
    spriteImages: {
      TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
    },
  };
  const adapter = createRoP2TitleAdapter({
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    ctx: ctx2d,
    assets: () => fakeAssets,
    content: () => null,
    session: { titleHasSave: () => true }, // overwrite popup; NO titleActivate -> refusal
  });
  adapter.mount();
  adapter.handlePointer(120, 200);
  adapter.tick(50);
  adapter.handlePointer(120, 200);
  adapter.tick(50 * 40);
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7);
  adapter.tick(50);
  adapter.handlePointer(120, START_ROW_Y[0]); // saved default row 1 -> move
  adapter.tick(50);
  adapter.handlePointer(120, START_ROW_Y[0]); // row 0 -> confirm
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'confirm');
  adapter.handlePointer(ROW0.x, ROW0.y); // move
  adapter.tick(50);
  adapter.handlePointer(ROW0.x, ROW0.y); // refused YES
  assert.match(published.rop2TitleError, /seam REFUSED/);
  adapter.paint(); // a successful paint must NOT wipe the refusal
  assert.match(published.rop2TitleError, /seam REFUSED/);
});

/* --------------------------------- main-menu row actions (title-rows fix) --- */

/** The six s/SPR_MAIN actions the host's draw plan hands to the painter. */
function mainActions(adapter) {
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-main-menu');
  return plan.draws.filter((d) => d.sprite === 'MAIN').map((d) => d.action);
}

/** Mount -> menu: row 0 enters selected-static (base 1) with a fresh counter
 *  (the OnMsgOpen walk never plays the select-in on entry), rows 1..5
 *  unselected-static (base 3). The loop is a settle guard that exits on the
 *  composed row-0 action, far short of the 30-frame idle pulse, so the plan
 *  is deterministic. */
function makeMenuHarness() {
  const published = {};
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: (key, value) => { published[key] = String(value); },
    gameTickMs: 50,
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      titleHasSave: () => false,
    },
  });
  adapter.mount();
  adapter.handlePointer(120, 200); // intro -> idle
  adapter.handlePointer(120, 200); // idle -> exit
  adapter.tick(50 * 40); // exit overruns -> 'to-menu'
  assert.equal(adapter.status().phase, 'menu');
  for (let k = 0; k < 25 && mainActions(adapter)[0] !== ROP2_MAIN_MENU_MOTION.actionFor(0, 1); k += 1) {
    adapter.tick(50);
  }
  return { adapter, published, calls };
}

test('main-menu rows hand COMPOSED actions [1,7,11,15,39,19] (actionFor, not the bare base)', () => {
  const { adapter } = makeMenuHarness();
  // Row 0 selected-static + rows 1..5 unselected-static, composed per
  // setMainSprMotion 0x610e8 (action = base + ORDER[row]*4). The bare-base
  // handoff drew [1,3,3,3,3,3] — every row the group-0 게임시작 strip.
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]);

  // A tap on row 4 MOVES the cursor there (select-in base 0, group 9):
  // that row recomposes to 36 + 0 on the very next plan.
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  assert.equal(adapter.handlePointer(z4.x + 27, z4.y + 7), 'move');
  assert.equal(adapter.status().cursor, 4);
  assert.equal(mainActions(adapter)[4], 36, 'row 4 select-in: actionFor(4, 0) = 0 + 9*4');
  // The deselected row 0 falls back to base 3 on the next frame (stepRows
  // resets non-cursor rows); row 4 is still mid-select-in, so still 36.
  adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [3, 7, 11, 15, 36, 19]);
});

const titleRowsManifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const titleRowsSprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));

function servedMainRecord() {
  const entry = titleRowsSprites.sprites.find((x) => x.name === 's/SPR_MAIN');
  assert.ok(entry?.payloadHex, 'sprites.json payload s/SPR_MAIN');
  const bytes = Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
  const record = parseSpriteRecord(bytes, 's/SPR_MAIN');
  const container = titleRowsManifest.records.find((r) => r.name === 'i/IMG_MAIN');
  const sizes = container.imageIds.map((id) => {
    const img = titleRowsManifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
  return { record, sizes };
}

/** Union pixel coverage of resolved part boxes clipped to the row's 54x14
 *  zone — pure served-record geometry (no synthetic pixels). */
function zoneCoverage(parts, sizes, zone) {
  const grid = new Uint8Array(zone.w * zone.h);
  for (const p of parts) {
    const s = sizes[p.child];
    const x0 = Math.max(zone.x, p.left);
    const y0 = Math.max(zone.y, p.top);
    const x1 = Math.min(zone.x + zone.w, p.left + s.width);
    const y1 = Math.min(zone.y + zone.h, p.top + s.height);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) grid[(y - zone.y) * zone.w + (x - zone.x)] = 1;
    }
  }
  return grid.reduce((n, v) => n + v, 0);
}

test('served s/SPR_MAIN: the six composed actions resolve to six DISTINCT label signatures (rows 0/1 coverage differs)', () => {
  // RGBA pixels are NOT served in node tests (art is content-hashed PNGs,
  // no PNG decoder dependency, no browser runs) — so the proof resolves the
  // host plan's own actions on the real record and compares part signatures
  // + zone coverage, both 100% served geometry.
  const { adapter } = makeMenuHarness();
  const actions = mainActions(adapter);
  const { record, sizes } = servedMainRecord();
  assert.equal(record.header.actionCount, 40);

  const signatures = actions.map((action, i) => {
    const r = ROP2_MAIN_MENU_ROWS[i];
    const frame = drawSpriteCell(record, [{ children: sizes }],
      { action, dir: 0, cell: 0, x: r.origin.x, y: r.origin.y, flags: 0x12 });
    assert.ok(frame.parts.length > 0, `action ${action} resolves parts`);
    const children = frame.parts.map((p) => p.child).sort((a, b) => a - b).join(',');
    return { action, children, coverage: zoneCoverage(frame.parts, sizes, r.zone) };
  });
  assert.deepEqual(actions, [1, 7, 11, 15, 39, 19]);
  assert.equal(new Set(signatures.map((s) => s.children)).size, 6, 'six rows, six label art groups');
  assert.notEqual(signatures[0].children, signatures[1].children, 'rows 0 and 1 paint different children');
  assert.ok(signatures[0].coverage > 0 && signatures[1].coverage > 0, 'both rows cover zone pixels');
  assert.notEqual(signatures[0].coverage, signatures[1].coverage, 'rows 0 and 1 zone coverage differs');

  // The bug mechanism, pinned at the record level: the bare unselected base
  // is action 3 for EVERY row — one child, the group-0 strip, everywhere.
  const bare = drawSpriteCell(record, [{ children: sizes }],
    { action: 3, dir: 0, cell: 0, x: 105, y: 164, flags: 0x12 });
  assert.deepEqual(bare.parts.map((p) => p.child), [90]);
});

function fakeSprite(cells) {
  const actions = cells.map((n) => {
    const cellsArr = [];
    for (let k = 0; k < n; k += 1) {
      cellsArr.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells: cellsArr }] };
  });
  return { name: 's/FAKE', exactEof: true, header: { actionCount: actions.length, hasCollision: false }, actions };
}
