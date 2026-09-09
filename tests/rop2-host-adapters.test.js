/** RoP2 HOST ADAPTER tests — drives every adapter in src/ui/rop2/host/ with a
 *  fake ctx (no DOM, no Web Audio, no localStorage): the paint op sequence
 *  forwarded to the 2D context, the dataset keys published, the intents the
 *  audio adapter executes for a real scene event stream, the saves adapter's
 *  round-trip through the native codec, and the input/dismiss gates for
 *  title / gameover / credits. All geometry comes from the committed pure
 *  modules — the test asserts the ADAPTER contract, not re-derived numbers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import {
  createRoP2TitleAdapter, createRoP2SelectAdapter, createRoP2AcquisitionAdapter,
  createRoP2GameOverAdapter, createRoP2CreditsAdapter, createRoP2AudioAdapter,
  createRoP2SavesAdapter, createRoP2HostAdapters, ROP2_ADAPTER_LIFECYCLE,
} from '../src/ui/rop2/host/index.js';
import { ROP2_MAIN_MENU_ROWS, ROP2_CONFIRM_POPUP } from '../src/render/rop2/title.js';
import { rop2SelectTimerValue } from '../src/render/rop2/select.js';
import { ROP2_GAMEOVER_TIMING } from '../src/render/rop2/gameover.js';
import { rop2CreditsThreshold } from '../src/render/rop2/credits.js';
import { bgmSrc, sfxSrc } from '../src/resources/rop2/audio-manifest.js';
import { decodeRunSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES } from '../src/game/rop2/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  applyRoP2FrameRateIntent, getRoP2FrameSliceMs, setRoP2FrameSliceMs,
  getRoP2DefaultFrameSliceMs, stageRoP2FrameRateIntent, installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate, installRoP2NetFrameRate, restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import { optionIntents } from '../src/game/rop2/options.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');

/* ------------------------------------------------------------ fakes ----- */

function makeOpsCtx() {
  const ops = [];
  const ctx = {
    ops,
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    translate(x, y) { ops.push({ op: 'translate', x, y }); },
    scale(sx, sy) { ops.push({ op: 'scale', sx, sy }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha }); },
    drawImage(img, ...args) { ops.push({ op: 'drawImage', tag: img?.tag ?? '?', args }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y }); },
  };
  return ctx;
}

const surface = (w, h, tag = 'img') => ({ width: w, height: h, tag });

/** Minimal parsed-sprite-record stand-in (cells carry a single 0x7F skip
 *  part: every painter validates + audits them without blitting children). */
function fakeSpriteRecord(cellsPerAction) {
  const actions = cellsPerAction.map((n, a) => {
    const cells = [];
    for (let k = 0; k < n; k += 1) {
      cells.push({ index: k, partCount: 1, box: null, parts: [{ skip: true, image: 0, child: 0, x: 0, y: 0 }] });
    }
    return { dirCount: 1, empty: false, dirs: [{ cellCount: n, cells }] };
  });
  return {
    name: 's/FAKE',
    exactEof: true,
    header: { actionCount: actions.length, hasCollision: false },
    actions,
    getCell(action, dir, cell) {
      const act = actions[action];
      if (!act || dir < 0 || dir >= act.dirCount) return null;
      const dr = act.dirs[dir];
      return cell >= 0 && cell < dr.cells.length ? dr.cells[cell] : null;
    },
  };
}

function fakeFont() {
  return {
    font: { fake: 'hnf' },
    layout: (text) => ({ pages: [{ lines: String(text).split(';').map((chunk) => ({ text: chunk, width: 24 })) }] }),
    drawPage: (ctx, font, page, x, y) => { ctx.ops.push({ op: 'drawPage', lines: page.lines.length, x, y }); },
  };
}

const filler = (n) => new Array(n).fill(0);
const bankArray = (length, at) => filler(length).map((unused, i) => (at[i] ?? `t${i}`));

function fakeContent() {
  return {
    keywords: [{ id: 7, subject: '서랍' }],
    items: [{ id: 5, name: '열쇠' }],
    chars: [{ id: 2, name: '진' }],
    profiles: [{ id: 21, subject: '프로필' }],
    textBanks: {
      't/T_MAINM': { entries: bankArray(10, { 9: '삭제되었습니다.' }) },
      't/T_GM': { entries: bankArray(22, { 18: '아이템입수', 19: '캐릭터 갱신', 20: '키워드 입수', 21: '프로필 입수' }) },
      't/T_SYS': { entries: bankArray(20, { 18: '콜렉션 저장중', 19: '콜렉션 저장완료' }) },
      't/T_S': { entries: ['p1;p2;p3'] },
    },
  };
}

function fakeTitleAssets() {
  return {
    banks: { PRESS: [surface(134, 5, 'press')], GRADE: [surface(70, 82, 'grade')] },
    sprites: {
      TITLE: fakeSpriteRecord(ROP2_MOTION_CELLS_TITLE),
      MAIN: fakeSpriteRecord(new Array(40).fill(40)),
      M_SUB: fakeSpriteRecord(new Array(11).fill(16)),
    },
    spriteImages: { TITLE: [surface(10, 10, 't')], MAIN: [surface(9, 9, 'm')], M_SUB: [surface(8, 8, 's')] },
  };
}
const ROP2_MOTION_CELLS_TITLE = new Array(4).fill(40);

function makeBaseCtx(extra = {}) {
  const published = {};
  const opsCtx = makeOpsCtx();
  const ctx = {
    ctx: opsCtx,
    publish: (key, value) => { published[key] = value; },
    mapper: { toLogical: (cx, cy) => ({ x: Math.floor(cx / 2), y: Math.floor(cy / 2) }) },
    gameTickMs: 50,
    content: () => fakeContent(),
    assets: () => fakeTitleAssets(),
    ...extra,
  };
  return { ctx, published, ops: opsCtx.ops };
}

/* ------------------------------------------------------------- title ---- */

test('title adapter: motion loop, exit handoff, two-tap gates and dataset mirror', () => {
  const { ctx, published, ops } = makeBaseCtx();
  const activated = [];
  const phases = [];
  let hasSave = false;
  ctx.session = {
    titleActivate: (target, row) => activated.push([target, row]),
    titleHasSave: () => hasSave,
    titleOnPhase: (p) => phases.push(p),
  };
  const adapter = createRoP2TitleAdapter(ctx);
  assert.equal(adapter.mount(), true);
  assert.equal(published.rop2TitlePhase, 'title');

  // intro taps skip to idle, exit taps hand to the menu (roP2TitleTap).
  assert.equal(adapter.handlePointer(120, 200), 'title-idle'); // intro -> idle
  assert.equal(adapter.status().mot, 'idle');
  assert.equal(adapter.handlePointer(120, 200), 'title-exit'); // idle -> exit
  const frames = adapter.tick(50 * 40); // the exit motion (10 cells, even ticks)
  assert.ok(frames >= 10);
  assert.equal(adapter.status().phase, 'menu');
  assert.ok(phases.includes('menu'));

  // Paint forwards the committed plan: clear + TITLE sprite op (audit mirror).
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-main-menu');
  assert.equal(audit.audit[0].kind, 'clear');
  assert.equal(ops[0].op, 'save');
  assert.equal(ops[1].op, 'fillRect'); // black DM_FillRectRGB
  assert.equal(ops.at(-1).op, 'restore');
  assert.equal(JSON.parse(published.rop2TitlePaint).kind, 'rop2-main-menu');

  // Two-tap rule: a tap on row 1 MOVES the cursor; a tap on the CURRENT row
  // activates. Row 1 zone centre (ROP2_MAIN_MENU_ROWS[1].origin).
  const r1 = ROP2_MAIN_MENU_ROWS[1].zone;
  assert.equal(adapter.handlePointer(r1.x + 27, r1.y + 7), 'move');
  assert.equal(adapter.status().cursor, 1);
  adapter.tick(50); // MainFrame_setTouchPoint @0x5be18: one point per frame
  assert.equal(adapter.handlePointer(r1.x + 27, r1.y + 7), 'activate:options');
  assert.deepEqual(activated.at(-1), ['options', 1]);
  adapter.tick(50); // next frame clears the latched point

  // Enter the start menu via row 0. With no save, native row 0 starts
  // directly — no overwrite confirmation can exist.
  const r0 = ROP2_MAIN_MENU_ROWS[0].zone;
  adapter.handlePointer(r0.x + 27, r0.y + 7); // move to row 0
  adapter.tick(50);
  assert.equal(adapter.handlePointer(r0.x + 27, r0.y + 7), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.handlePointer(120, 150), 'activate:new-game');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);

  // Once a save exists the same row opens the overwrite confirmation.
  hasSave = true;
  assert.equal(adapter.handlePointer(120, 150), 'confirm:new-game'); // row 0 tap (already cursor)
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);

  // Native two-tap on the confirm popup (SelectTouchMenuList 0x61bfc): the
  // cursor opens on defaultCursor.newGame = 1 ('아니오'), so the FIRST tap on
  // the '예' row (entry 0, left zone) only moves the cursor — the SECOND
  // resolves YES at the seam. A move tap never answers.
  const yes = ROP2_CONFIRM_POPUP.rows;
  const seamCallsBefore = activated.length;
  assert.equal(adapter.handlePointer(yes.entry0x + 33, yes.y + 8), 'move');
  assert.equal(adapter.status().confirmSel, 0);
  assert.equal(activated.length, seamCallsBefore); // a move tap never answers
  adapter.tick(50);
  // 예 over the save removes it first (MX_sdRemove "at" @0x75400) and shows
  // the '삭제되었습니다.' notice (setPopupMsg(4, 9) @0x7543c) — the run has
  // not started yet.
  assert.equal(adapter.handlePointer(yes.entry0x + 33, yes.y + 8), 'delete-notice');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:delete', 0]);
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);

  // Dismiss gates walk the frame chain back; the delete notice swallows all
  // input except its own OK zone, and acknowledging it resolves YES (0x755e4).
  assert.equal(adapter.handlePointer(10, 10), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.dismiss(), false); // CLR is not one of the notice's keys (@0x754a8)
  assert.equal(adapter.handlePointer(120, 280), 'confirm-yes');
  assert.deepEqual(activated.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.dismiss(), true); // start -> menu
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.unmount(), true);
  assert.equal(adapter.handlePointer(120, 150), null); // inert after unmount
});

/* ------------------------------------------------------------ select ---- */

test('select adapter: forwards the frozen geometry, timer strip and two-tap routing', () => {
  const { ctx, published, ops } = makeBaseCtx();
  const moves = []; const confirms = []; const shifts = []; const backs = [];
  const sel = {
    opcode: 64, selected: 0, closePhase: 0, id: 'select:8:F5:3',
    options: [{ labelText: '예' }, { labelText: '아니오' }, { labelText: '되돌리기' }],
    timerTotalSec: 15, timerElapsedMs: 3000,
  };
  ctx.session = {
    selectState: () => sel,
    selectMove: (row) => moves.push(row),
    selectConfirm: (row, id) => confirms.push([row, id]),
    selectShift: (d) => shifts.push(d),
    selectBack: () => backs.push(1),
  };
  ctx.assets = () => ({ banks: { STIMER: [surface(77, 9, 'stimer')] } });
  const adapter = createRoP2SelectAdapter(ctx);
  adapter.mount();

  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-select');
  // The single frozen table: box x=39, w=161, rows centred at showY 0.
  assert.equal(plan.boxX, 39);
  const g = adapter.geometry();
  assert.equal(g.rows.length, 3);
  assert.ok(g.rows.every((row) => row.w === 161));

  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-select');
  assert.equal(published.rop2Select, 'open');
  assert.equal(published.rop2SelectSel, '0');
  // Timer digits for 15s - 3s = 12s: tens srcX 7, ones 14, unit 70 (drawImage clips).
  const stripCells = ops.filter((o) => o.op === 'drawImage');
  assert.deepEqual(stripCells.map((o) => o.args[0]).slice(0, 3), [7, 14, 70]);
  const timer = JSON.parse(published.rop2SelectTimer);
  const expected = rop2SelectTimerValue(15, 3000);
  assert.equal(timer.displaySeconds, expected.displaySeconds);
  assert.equal(timer.remaining, expected.remaining);
  assert.equal(timer.expired, expected.expired);
  assert.equal(published.rop2SelectExpired, '0');

  // Two-tap: row 1 (not current) moves; a second tap on the CURRENT row confirms.
  const row1 = g.rows[1];
  assert.equal(adapter.handlePointer(row1.x + 80, row1.y + 8), 'move');
  assert.deepEqual(moves, [1]);
  sel.selected = 1;
  assert.equal(adapter.handlePointer(row1.x + 80, row1.y + 8), 'confirm');
  assert.deepEqual(confirms, [[1, 'select:8:F5:3']]);
  // Back zones checked BEFORE rows (selectClear 0x61c28: (0,391,240,9)).
  assert.equal(adapter.handlePointer(10, 395), 'back');
  assert.equal(backs.length, 1);
  // Keys: up/down shift, OK confirms the current row.
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.deepEqual(shifts, [-1]);
  assert.equal(confirms.length, 2);
});

test('select adapter: repeated paint on unchanged state preserves composite without alpha accumulation (EventMgr_Render 0x3fb90 / EventMgr_drawSelect 0x3da44)', () => {
  const { ctx, ops } = makeBaseCtx();
  const sel = {
    opcode: 65, selected: 0, closePhase: 0, id: 'select:0:test',
    options: [{ labelText: '첫 번째' }, { labelText: '두 번째' }],
    timerTotalSec: 0, timerElapsedMs: 0,
  };
  ctx.session = { selectState: () => sel };
  ctx.assets = () => ({ banks: {} });
  const adapter = createRoP2SelectAdapter(ctx);
  adapter.mount();

  ops.length = 0;
  const firstAudit = adapter.paint();
  assert.ok(firstAudit);
  const firstOpsCount = ops.length;
  assert.ok(firstOpsCount > 0, 'first paint executes draw plan');

  // Second and third paint calls without select-state change or room redraw
  // must return the cached audit and NOT re-composite alpha into ctx
  const secondAudit = adapter.paint();
  assert.equal(secondAudit, firstAudit);
  assert.equal(ops.length, firstOpsCount, 'no duplicate draw operations blended on unchanged state');

  const thirdAudit = adapter.paint();
  assert.equal(thirdAudit, firstAudit);
  assert.equal(ops.length, firstOpsCount);

  // Invalidate (room repaint) resets dirty flag so next paint redraws over the fresh room
  adapter.invalidate();
  const fourthAudit = adapter.paint();
  assert.ok(fourthAudit);
  assert.equal(ops.length, firstOpsCount * 2, 'redraws once after room repaint invalidate');
});

/* ------------------------------------------------------- acquisition ---- */

test('acquisition adapter: popup plan, blink gate and blocking dismissal', () => {
  const { ctx, published, ops } = makeBaseCtx();
  let dismissed = 0;
  const popup = { type: 2, keywordId: 7 };
  ctx.session = { popupState: () => popup, popupDismiss: () => { dismissed += 1; } };
  ctx.assets = () => ({
    banks: { CMENU: filler(16).map((unused, i) => surface(13, 17, 'kw')), GUI: filler(15).map((unused, i) => (i === 14 ? surface(5, 3, 'glow') : i === 13 ? surface(13, 7, 'arrow') : surface(11, 15, 'gui'))) },
  });
  const adapter = createRoP2AcquisitionAdapter(ctx);
  adapter.mount();

  const plan = adapter.plan();
  assert.equal(plan.typeKey, 'keyword');
  assert.equal(plan.arrowVisible, true); // frame 0 % 10 <= 4 (0x39efc)
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-acquisition');
  assert.equal(published.rop2Acq, 'open');
  assert.equal(published.rop2AcqType, 'keyword');
  assert.equal(audit.audit.filter((o) => o.kind === 'arrow').length, 2);
  // The popup eats the tap: exactly one dismiss, then no owner => no-op.
  assert.equal(adapter.handlePointer(10, 10), 'dismiss');
  assert.equal(dismissed, 1);
  ctx.session.popupState = () => null;
  assert.equal(adapter.paint(), null);
  assert.equal(published.rop2Acq, 'closed');
  assert.equal(adapter.handlePointer(10, 10), null);
});

function extractHostSliceComponents(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let foundSession = null;
  let foundSlice = null;
  let foundDispatch = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop2Session') foundSession = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop2GameSlice') foundSlice = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'dispatchRoP2OptionIntent') foundDispatch = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  if (!foundSession || !foundSlice || !foundDispatch) {
    throw new Error('Failed to extract rop2Session, rop2GameSlice, or dispatchRoP2OptionIntent from src/app.js');
  }
  return {
    sessionCode: `const ${src.slice(foundSession.start, foundSession.end)}`,
    sliceCode: src.slice(foundSlice.start, foundSlice.end),
    dispatchCode: src.slice(foundDispatch.start, foundDispatch.end),
  };
}

function createRealHostSliceHarness(customSrc = appSrc, initialGameFrameCount = 8) {
  const { sessionCode, sliceCode, dispatchCode } = extractHostSliceComponents(customSrc);
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = 'popup';
  session.popup = { type: 3, profileId: 0 };
  session.gameFrameCount = initialGameFrameCount;

  const canvas = { dataset: {} };
  const rop2 = {
    session,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    isScenePaintPending: () => false,
  };

  const scope = {
    rop2,
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
      return fn;
    },
    canvas,
    createRoP2HostAdapters,
    applyRoP2FrameRateIntent,
    getRoP2FrameSliceMs,
    getRoP2DefaultFrameSliceMs,
    stageRoP2FrameRateIntent,
    installRoP2DefaultFrameRate,
    installRoP2MenuFrameRate,
    installRoP2NetFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    rop2QmClosedTapFrameHead: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2Mini: null,
    rop2GameStarted: true,
    rop2DialogueArtGate: null,
    rop2NoteDialogueArt: () => {},
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2RouteBusy: false,
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    rop2CollectionHub: { tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2RunWorldOkDone: () => {},
    rop2WorldOkDue: false,
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2WorldNav: null,
    // Real host state declared alongside its peers in src/app.js (the
    // GameFrame_Process first-draw flag: GameFrame_SetFirstDraw @0x43284
    // stores byte 1 at [+4] in the strb @0x43290).
    rop2FirstDrawPending: true,
    // EventMgr_Render @0x3fb64's no-draw frame flag (src/app.js).
    rop2EventReturnFrame: false,
    rop2HostArt: null,
    rop2HubKwImage: () => null,
    Audio: class { constructor() {} },
    renderer: { ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {} } },
    persistRoP2Profile: () => {},
    projectRoP2RunRecord: () => ({}),
    openRoP2SelectMenuOverSelect: () => {},
    applyRoP2GameOverLanding: () => {},
    rop2PublishWaitState: () => {},
    ensureRoP2CreditsMount: () => {},
    ensureRoP2GameOverMount: () => {},
    applyRoP2RunLanding: () => {},
  };

  const factory = new Function('scope', `with (scope) {
    ${sessionCode}
    const hostCtx = {
      ctx: renderer.ctx,
      canvas,
      publish: (key, value) => { try { canvas.dataset[key] = String(value); } catch {} },
      mapper: {},
      gameTickMs: 50,
      content: () => ({
        profiles: [{ id: 0, subject: '프로필0' }],
        chars: [{ id: 0, name: '진' }],
        profileById: (id) => ({ id, subject: '프로필0', charId: 0 }),
        charById: (id) => ({ id, name: '진' }),
        itemById: () => null,
        keywordById: () => null,
        textBanks: {
          't/T_GM': { entries: Array(25).fill('').map((_, i) => 'msg' + i) },
        },
      }),
      assets: () => ({
        banks: {
          GUI: Array(16).fill('').map((_, i) => ({ width: 10, height: 10, tag: 'gui' })),
        },
      }),
      kwImage: () => null,
      createPlayer: () => ({ play() {}, pause() {} }),
      session: rop2Session,
    };
    const rop2Host = createRoP2HostAdapters(hostCtx);
    ${dispatchCode}
    ${sliceCode}
    return { rop2Session, hostCtx, rop2Host, dispatchRoP2OptionIntent, rop2GameSlice, session: rop2.session, scope };
  }`);

  return factory(scope);
}

test('P2L3-R01: one MainFrame step per admitted title/Collection frame (MainFrame_Process @0x5bf9c)', () => {
  const env = createRealHostSliceHarness(appSrc, 5);
  env.scope.rop2GameStarted = false; // title/Collection owner
  env.rop2Host.title.mount();
  assert.equal(env.session.gameFrameCount, 5);
  env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 6, 'one slice = one MainFrame_Process step');
  env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 7, 'no second pre-game step');
  for (let i = 0; i < 10; i += 1) env.rop2GameSlice();
  assert.equal(env.session.gameFrameCount, 17, 'ten more slices step exactly ten times');

  // Credits: the head guard already counts the slice; the branch must not
  // step the word again (base did head + 2 extras = +3).
  const cred = createRealHostSliceHarness(appSrc, 5);
  cred.session.wait = 'credits';
  cred.session.tick = () => {};
  cred.rop2GameSlice();
  assert.equal(cred.session.gameFrameCount, 6, 'a credits slice advances MainFrame exactly once');
});

test('S02-UNREL: real host-slice acquisition regression with saved speed replayed after construction', () => {
  // MainFrame_Process @0x5bfa4..0x5bfc8 increments once per gameplay frame head and wraps old > 1000 to 0.
  // EventMgr_drawEvtPopup @0x3a0d8 calls drawDnArrow, and @0x39ed4..0x39f04 draws only when MainFrame[0] % 10 <= 4.
  // Shipped scene-0 opening reaches a profileId=0 acquisition.
  // Real host slices (rop2GameSlice) step the live session frame counter (via stepMainFrame)
  // and acquisition popup reads this live counter through the session seam (rop2Session.mainFrameCount).
  const SPEEDS = [142, 100, 76, 62, 52];

  // 1. Production code across all 5 speeds, checking nonzero shared counter and 1001->0 boundary
  for (let speedIdx = 0; speedIdx < SPEEDS.length; speedIdx++) {
    const speed = SPEEDS[speedIdx];
    const env = createRealHostSliceHarness(appSrc, 8);
    env.rop2Host.acquisition.mount();

    // Replay saved gameplay speed through the production option handler AFTER construction
    const intents = optionIntents(3, speedIdx);
    for (const intent of intents) env.dispatchRoP2OptionIntent(intent, { immediate: true });
    assert.equal(env.hostCtx.gameTickMs, speed, `speed ${speed} gameTickMs set on hostCtx`);
    assert.equal(getRoP2FrameSliceMs(), speed, `speed ${speed} sliceMs updated in cadence`);

    // Nonzero shared counter check: initial frame 8
    assert.equal(env.session.gameFrameCount, 8);
    assert.equal(env.rop2Host.acquisition.plan().arrowVisible, false, 'counter 8 arrowVisible is false');

    // Host slice 1: counter becomes 9 (9 % 10 <= 4 is false -> arrowVisible false)
    env.rop2GameSlice();
    assert.equal(env.session.gameFrameCount, 9);
    assert.equal(env.rop2Host.acquisition.plan().arrowVisible, false, 'counter 9 arrowVisible is false');

    // Host slice 2: counter becomes 10 (10 % 10 = 0 <= 4 is true -> arrowVisible true)
    env.rop2GameSlice();
    assert.equal(env.session.gameFrameCount, 10);
    assert.equal(env.rop2Host.acquisition.plan().arrowVisible, true, 'counter 10 arrowVisible is true');

    // Step across 1100 slices verifying parity with native MainFrame_Process wrap (1001 -> 0) and blink modulo (<= 4)
    let expectedCounter = 10;
    for (let s = 0; s < 1100; s++) {
      env.rop2GameSlice();
      expectedCounter = expectedCounter > 1000 ? 0 : expectedCounter + 1;
      assert.equal(env.session.gameFrameCount, expectedCounter);
      const expectedVisible = (expectedCounter % 10) <= 4;
      assert.equal(
        env.rop2Host.acquisition.plan().arrowVisible,
        expectedVisible,
        `speed ${speed} slice ${s} counter ${expectedCounter} arrowVisible`,
      );
    }
  }

  // 2. Title advances one frame per admitted slice when custom speed persists into menus
  const env50 = createRealHostSliceHarness(appSrc, 0);
  env50.rop2Host.title.mount();
  const intents0 = optionIntents(3, 0); // 142 ms
  for (const intent of intents0) env50.dispatchRoP2OptionIntent(intent, { immediate: true });
  assert.equal(env50.hostCtx.gameTickMs, 142);
  // Title advances by 1 frame per admitted 142 ms slice (native Process/Render per timerCB)
  assert.equal(env50.rop2Host.title.tick(142), 1);

  // Terminal stepFrame(sliceMs) advances exactly 1 frame
  const stepAdapter = env50.rop2Host.acquisition;
  stepAdapter.mount();
  const priorFrames = stepAdapter.status().frames;
  stepAdapter.stepFrame(142);
  assert.equal(stepAdapter.status().frames, priorFrames + 1);

  // 3. Negative mutant verification: removing the session MainFrame bridge
  // from src/app.js MUST fail the regression (the acquisition adapter reads
  // the shared word through ctx.session.gameFrameCount).
  const mutantSrc = appSrc.replace(
    'get gameFrameCount() { return rop2.session?.gameFrameCount | 0; },',
    '/* mutant removed gameFrameCount */',
  );
  assert.notEqual(appSrc, mutantSrc, 'mutant modifies appSrc');

  for (const speed of SPEEDS) {
    const mutantEnv = createRealHostSliceHarness(mutantSrc, 8);
    mutantEnv.rop2Host.acquisition.mount();
    const intents = optionIntents(3, SPEEDS.indexOf(speed));
    for (const intent of intents) mutantEnv.dispatchRoP2OptionIntent(intent, { immediate: true });

    mutantEnv.rop2GameSlice(); // counter advances to 9
    assert.equal(mutantEnv.session.gameFrameCount, 9);
    // In mutant: mainFrameCount is absent so acquisition falls back to local clock (frames.frames === 1).
    // Native expects false (9 % 10 = 9 > 4), but mutant produces true (1 % 10 = 1 <= 4)!
    const mutantVisible = mutantEnv.rop2Host.acquisition.plan().arrowVisible;
    assert.equal(mutantVisible, true, 'mutant incorrectly produces true at counter 9');

    // Confirm that asserting native parity fails on the mutant
    assert.throws(() => {
      assert.equal(mutantVisible, false, 'asserting native arrowVisible at counter 9 fails on mutant');
    }, /ERR_ASSERTION/);

    // Verify exactly 482 visibility mismatches over 1100 slices as observed by reviewer
    let mismatches = 0;
    let expectedCounter = 9;
    for (let s = 0; s < 1100; s++) {
      mutantEnv.rop2GameSlice();
      expectedCounter = expectedCounter > 1000 ? 0 : expectedCounter + 1;
      const nativeVisible = (expectedCounter % 10) <= 4;
      if (mutantEnv.rop2Host.acquisition.plan().arrowVisible !== nativeVisible) {
        mismatches++;
      }
    }
    assert.equal(mismatches, 482, `mutant at speed ${speed} produces 482 visibility mismatches`);
  }

  // Restore cadence frameSliceMs default
  setRoP2FrameSliceMs(50);
});

/* ------------------------------------------------------------ gameover -- */

function gameoverAssets() {
  return {
    banks: { GOV: [surface(122, 162, 'gov')] },
    sprites: { GA_OV: fakeSpriteRecord([8, 1]) },
    spriteImages: { GA_OV: filler(7).map(() => surface(11, 14, 'glyph')) },
    font: fakeFont(),
  };
}

test('gameover adapter: 57-frame budget, inert-then-accepted keys, teardown seam', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  const seam = { flushed: 0, resolved: 0, finished: [] };
  ctx.session = {
    gameoverFlushEndings: () => { seam.flushed += 1; },
    gameoverResolve: () => { seam.resolved += 1; },
    gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  assert.equal(published.rop2GameOver, 'active');
  assert.equal(published.rop2GameOverId, '7');

  // Logo frame paint forwards: black fill + 4 mosaic blits + 1 logo op.
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.phase, 'logo-in');
  const kinds = ops.filter((o) => o.op === 'drawImage' || o.op === 'fillRect').map((o) => o.op);
  assert.equal(kinds.filter((k) => k === 'fillRect').length, 1); // DM_FillRectRGB
  assert.equal(audit.ops.filter((o) => o.kind === 'mosaic').length, 4);

  // Input gate: keys are inert until the modal reaches saveStep 1.
  assert.equal(adapter.handleKey('OK'), 'inert');
  adapter.tick(50 * 3);
  assert.equal(adapter.handlePointer(120, 200), 'inert');

  // Drive frame-by-frame to the modal (QuikSave_OnMsgOpen at preModalFrames):
  let guard = 0;
  while (adapter.status().saveStep === null && guard++ < 120) adapter.tick(50);
  assert.ok(adapter.status().saveStep !== null, 'the modal opens within its budget');
  assert.ok(guard <= ROP2_GAMEOVER_TIMING.preModalFrames + 1, `modal at frame ${guard} (budget ${ROP2_GAMEOVER_TIMING.preModalFrames})`);
  assert.equal(adapter.status().saveStep, 3); // 'saving' frame (QuikSave 3->2)
  assert.ok(published.rop2GameOverEvent.includes('modal-open'));
  // S18-15/S21-15 draw-then-transition: the tick that opened the modal has
  // not yet painted draw 57 — GameFrame_drawGameOver @0x437c8 draws
  // state2/counter30 (fade alpha 90) BEFORE its 0x43a88/0x43c3c tail.
  ops.length = 0;
  const lastStateAudit = adapter.paint();
  assert.equal(lastStateAudit.phase, 'fade', 'draw 57 still paints state2/counter30');
  assert.equal(lastStateAudit.ops.filter((o) => o.kind === 'fade')[0]?.alphaPct, 90);
  // Draw 58 is the first modal frame: QuikSave_Render runs ProcessSave 3->2
  // then paints the 'saving' popup; the ending-bank write/status is draw 59.
  adapter.tick(50);
  ops.length = 0;
  const modalAudit = adapter.paint();
  assert.equal(modalAudit.phase, 'saving', 'draw 58 paints the saving popup');
  assert.ok(ops.some((o) => o.op === 'fillRect' && o.h === 1)); // style-1 popup bands
  assert.ok(ops.some((o) => o.op === 'drawPage')); // t/T_SYS[18] via the hf font path
  assert.equal(seam.flushed, 0, 'ProcessSave 3 -> 2 writes nothing');
  assert.equal(adapter.status().saveStep, 2);

  // Draw 59 runs ProcessSave 2 -> 1 + SaveEndSwitch, then paints 저장완료.
  adapter.tick(50);
  assert.equal(seam.flushed, 1, 'the write lands before the 저장완료 paint (render 59)');
  assert.equal(adapter.status().saveStep, 1);
  ops.length = 0;
  const savedAudit = adapter.paint();
  assert.equal(savedAudit.phase, 'saved', 'draw 59 paints the saved message');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(seam.resolved, 0);

  // State 4 runs exactly one black frame, then teardown hands off — the
  // dismiss frame paints BEFORE the resolve (native draw-then-free: black
  // @0x43a74 word 0xebffcc10, free @0x43c64 word 0xeafffea9, ONE Render).
  adapter.tick(50);
  assert.equal(seam.resolved, 0, 'resolve waits for the dismiss paint');
  const dismissAudit = adapter.paint();
  assert.equal(dismissAudit.phase, 'dismiss');
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[7, 'rewind']]); // ids 3..9: mapToLoad 15
  assert.equal(JSON.parse(published.rop2GameOverDestination).mapToLoad, 15);
  assert.equal(published.rop2GameOver, 'done');
  assert.equal(adapter.tick(50), 0); // a dead screen never re-steps
});

test('S17-01 gameover paints the current frame, then advances (GameFrame_drawGameOver @0x437c8)', () => {
  // 0x43bb4 draws the s0 cell BEFORE 0x43bd4 stores returned+1; the state/
  // counter tail is 0x43a78-0x43c80. QuikSave_Render's ProcessSave runs at
  // 0x465f0 before EventMgr_Render 0x4667c, so render 57 is the 90% fade and
  // the popup texts start at render 58. The adapter must paint its pre-step
  // snapshot for the plain drawGameOver states, and the post-ProcessSave word
  // on both modal step frames.
  const { ctx, ops, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  let counter = 1;
  let flushed = 0;
  ctx.session = {
    gameoverStepMainFrame: () => { counter = counter > 1000 ? 0 : counter + 1; return counter; },
    gameoverFrameCount: () => counter,
    gameoverFlushEndings: () => { flushed += 1; },
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  const cells = [];
  const paints = [];
  let lastAudit = null;
  for (let i = 0; i < 57; i += 1) {
    adapter.tick(50); // the pump's slice head
    ops.length = 0;
    const audit = adapter.paint();
    lastAudit = audit;
    paints.push({ phase: audit.phase, flushed });
    const logo = audit.ops.find((o) => o.kind === 'logo');
    if (logo && logo.action === 0) cells.push(logo.cell);
  }
  // Odd first MainFrame (stepped to 2 = even on render 1): draw cell0, then
  // advance only after an even frame -> 0,1,1,2,2,...
  assert.deepEqual(cells, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    'move back means [0,1,1,2,...] from post-advance paint (old adapter drew the next cell a frame early)');
  assert.equal(paints[14].phase, 'logo-in', 'render 15 still draws action 0 (0x43bb4)');
  assert.equal(paints[56].phase, 'fade', 'render 57 is the 90% fade (0x43b50)');
  const fade = lastAudit.ops.find((o) => o.kind === 'fade');
  assert.equal(fade.alphaPct, 90);
  assert.equal(paints[56].flushed, 0, 'no ending write on the fade render');

  adapter.tick(50); // modal render 1: ProcessSave 3 -> 2 (no write)
  let audit = adapter.paint();
  assert.equal(audit.phase, 'saving', 'render 58 is 저장중');
  assert.equal(flushed, 0, 'the 3 -> 2 boundary writes nothing');
  // SysMenu_ProcessSave 0x46514/0x465ac runs at the QuikSave_Render head
  // (0x465f0), so draw 58 already paints the stored word 2.
  assert.equal(published.rop2GameOverSaveStep, '2', 'render 58 paints the post-ProcessSave step 2');
  assert.equal(adapter.handleKey('OK'), 'inert', 'QuikSave_KeyPressed 0x45aa4 rejects at step 2');
  adapter.tick(50); // modal render 2: ProcessSave 2 -> 1 + the write
  assert.equal(flushed, 1, 'the ending write lands before the 저장완료 frame (render 59)');
  audit = adapter.paint();
  assert.equal(published.rop2GameOverSaveStep, '1', 'render 59 paints the post-write step 1');
  // S18-15: QuikSave_Render's ProcessSave runs at the render HEAD, so the
  // 저장완료 word is visible on draw 59 itself.
  assert.equal(audit.phase, 'saved', 'draw 59 paints 저장완료');
  assert.equal(adapter.handleKey('OK'), 'accepted', 'the saved render accepts the key');
});

test('gameover adapter: the state-4 black frame paints BEFORE the teardown resolve (F1 draw-then-free @0x43a74/@0x43c64)', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  const seam = { resolved: 0, finished: [] };
  ctx.session = {
    gameoverFlushEndings: () => {},
    gameoverResolve: () => { seam.resolved += 1; },
    gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 0 }), true); // ending 0: the F1 scene-5 route (script-resume)
  // Pump the app ordering (tick, then the gated paint) to the completed modal.
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    const st = adapter.status();
    if (st.mounted && st.running) adapter.paint();
  }
  assert.equal(adapter.status().saveStep, 1, 'the modal completed');
  adapter.tick(50); // the 저장완료 render (ProcessSave 2 -> 1)
  const savedAudit = adapter.paint();
  assert.equal(savedAudit.phase, 'saved', 'the completed modal frame is on screen');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  // The teardown tick STAGES the free: nothing resolves before the paint.
  adapter.tick(50);
  assert.equal(seam.resolved, 0, 'native frees at the END of the state-4 Render (@0x43c64), not in tick');
  assert.deepEqual(seam.finished, []);
  assert.equal(adapter.status().running, true, 'the staged dismiss frame stays behind the app paint gate');
  assert.equal(published.rop2GameOver, 'active');
  // The staged pump's paint draws the dismiss frame: fill + 4 mosaic + solid black.
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.phase, 'dismiss');
  assert.deepEqual(audit.ops.map((o) => o.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'black']);
  assert.equal(seam.resolved, 0, 'the paint itself resolves nothing');
  // The NEXT tick commits the free half: resolve + finish + run cleared.
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[0, 'script-resume']]); // id 0: freeGameOver else-branch @0x4378c
  assert.equal(published.rop2GameOver, 'done');
  assert.equal(adapter.status().running, false);
  assert.equal(adapter.paint(), null, 'a freed screen paints nothing');
  assert.equal(adapter.tick(50), 0, 'a dead screen never re-steps');
});

/* --------------------------------------------------- save-write failure -- */

// Approved ROP2-B02: SysMenu_ProcessSave @0x46514 swaps to 저장완료/콜렉션
// 저장완료 unconditionally; the owner approved showing a failure word when
// GameData_SaveEndSwitch @0x414d4 reports a rejected write. The native modal
// frame, step and ack flow are unchanged.
test('ROP2-B02 gameover modal: a rejected collection write shows 콜렉션 저장 실패', () => {
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => false,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
  }
  assert.equal(adapter.status().saveStep, 1, 'the native done step is kept');
  assert.equal(adapter.status().saveFailed, true, 'the real write result is recorded');
  assert.equal(published.rop2GameOverSaveFailed, '1');
  const plan = adapter.plan();
  assert.equal(plan.phase, 'save-failed');
  const msg = plan.draws.find((d) => d.kind === 'popup-msg');
  assert.equal(msg.text, '콜렉션 저장 실패');
  assert.equal(msg.textId, null, 'no native done-word id after a rejected write');
  // Any key still acknowledges the done step (QuikSave_KeyPressed 0x45aa4).
  assert.equal(adapter.handleKey('OK'), 'accepted');
});

test('S17-01/R07 the first failed completion frame paints 콜렉션 저장 실패', () => {
  // SysMenu_ProcessSave 0x46560/0x46594 writes and swaps the word in the
  // SAME render (draw 59). The draw snapshot for that frame must carry the
  // real SaveEndSwitch result; a one-frame-late swap shows 저장완료 first.
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => false,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let firstCompletion = null;
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
    if (adapter.status().saveStep === 1 && firstCompletion === null) {
      firstCompletion = { phase: published.rop2GameOverPhase, failed: published.rop2GameOverSaveFailed };
    }
  }
  assert.equal(adapter.status().saveStep, 1);
  assert.equal(firstCompletion?.failed, '1', 'the write seam reported the failure on that frame');
  assert.equal(firstCompletion?.phase, 'save-failed', 'the completion frame paints the failure word, not 저장완료');
});

test('ROP2-B02 gameover modal: a successful write keeps 콜렉션 저장완료', () => {
  const { ctx, published } = makeBaseCtx();
  ctx.assets = gameoverAssets;
  ctx.session = {
    gameoverFlushEndings: () => true,
    gameoverResolve: () => {},
    gameoverFinish: () => {},
  };
  const adapter = createRoP2GameOverAdapter(ctx);
  assert.equal(adapter.mount({ endingId: 7 }), true);
  let guard = 0;
  while (adapter.status().saveStep !== 1 && guard++ < 120) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint();
  }
  assert.equal(adapter.status().saveFailed, false);
  assert.equal(published.rop2GameOverSaveFailed, '0');
  const plan = adapter.plan();
  assert.equal(plan.phase, 'saved');
  const msg = plan.draws.find((d) => d.kind === 'popup-msg');
  assert.equal(msg.text, '콜렉션 저장완료');
  assert.equal(msg.textId, 0x13);
});

/* ------------------------------------------------------------ credits --- */

test('credits adapter: frame-stepped roll, one-frame key impulse, free seam', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = () => ({ font: fakeFont() });
  let finished = 0;
  ctx.session = { creditsFinished: () => { finished += 1; } };
  const adapter = createRoP2CreditsAdapter(ctx);
  assert.equal(adapter.mount({ lineCount: 3 }), true); // 'p1;p2;p3' from fake content
  assert.equal(published.rop2Credits, 'running');
  assert.equal(published.rop2CreditsThreshold, String(rop2CreditsThreshold(3)));
  assert.ok(published.rop2CreditsMusic.includes('S_BG_13')); // DATA only — this adapter plays nothing

  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-native-credits');
  assert.equal(audit.bands, 8); // four top + four bottom alpha bands
  assert.equal(audit.lines, 3);
  assert.equal(ops.filter((o) => o.op === 'fillRect').length, 9); // 1 fill + 8 bands

  // A key is a SINGLE-FRAME 15px impulse (0x395fc), never a turbo.
  const y0 = adapter.status().scrollY;
  assert.equal(adapter.handleKey('OK'), 'impulse');
  adapter.tick(50);
  const y1 = adapter.status().scrollY;
  assert.equal(y0 - y1, 15);
  adapter.tick(50);
  assert.equal(adapter.status().scrollY, y1 - 3); // back to normal step
  assert.equal(adapter.dismiss(), false); // the roll cannot be dismissed

  // Run the whole budget (threshold frames at step 3): the free event fires
  // once — after the threshold frame paints (native draw-then-free: text +
  // bands @0x3b998/@0x3b9d8, free @0x3ba64 word 0xeaffff76, ONE drawStaff).
  const threshold = rop2CreditsThreshold(3);
  for (let k = 0; k < threshold + 5 && !adapter.status().free; k += 1) {
    adapter.tick(50);
    if (adapter.status().running) adapter.paint(); // the app paints the gated roll every pump
  }
  assert.equal(adapter.status().free, true);
  assert.equal(finished, 1);
  assert.equal(published.rop2Credits, 'free');
  assert.equal(adapter.handleKey('OK'), null); // inert after free
});

test('credits adapter: the threshold frame paints BEFORE freeStaff resolves (F2 draw-then-free @0x3b998/@0x3ba64)', () => {
  const { ctx, published, ops } = makeBaseCtx();
  ctx.assets = () => ({ font: fakeFont() });
  let finished = 0;
  ctx.session = { creditsFinished: () => { finished += 1; } };
  const adapter = createRoP2CreditsAdapter(ctx);
  assert.equal(adapter.mount({ lineCount: 3 }), true);
  const threshold = rop2CreditsThreshold(3);
  // Drive tick-only to one frame shy of the threshold (pre-terminal: no paint needed).
  for (let k = 0; k < threshold - 1; k += 1) adapter.tick(50);
  assert.equal(adapter.status().progress, threshold - 1);
  // The threshold tick STAGES the free: nothing resolves before the paint.
  adapter.tick(50);
  assert.equal(finished, 0, 'native frees at the END of the threshold drawStaff (@0x3ba64), not in tick');
  assert.equal(adapter.status().running, true, 'the staged threshold frame stays behind the app paint gate');
  assert.equal(published.rop2Credits, 'running');
  // The staged pump's paint draws the full threshold frame: fill + roll text + 8 bands.
  const plan = adapter.plan();
  assert.equal(plan.progress, threshold);
  assert.equal(plan.draws.length, 10);
  ops.length = 0;
  const audit = adapter.paint();
  assert.equal(audit.bands, 8);
  assert.equal(audit.lines, 3);
  assert.equal(ops.filter((o) => o.op === 'fillRect').length, 9); // 1 fill + 8 bands
  assert.equal(finished, 0, 'the paint itself resolves nothing');
  // The NEXT tick commits the free half: creditsFinished + 'free'.
  adapter.tick(50);
  assert.equal(finished, 1);
  assert.equal(published.rop2Credits, 'free');
  assert.equal(adapter.status().running, false);
  assert.equal(adapter.status().free, true);
  assert.equal(adapter.handleKey('OK'), null); // inert after free
});

/* -------------------------------------------------------------- audio --- */

test('audio adapter: executes reducer intents against the manifest paths only', async () => {
  const created = [];
  const players = () => ({
    createPlayer(src) {
      const p = {
        src, loop: false, plays: 0, paused: false, released: false,
        onended: null, onerror: null,
        play() { this.plays += 1; return Promise.resolve(); },
        pause() { this.paused = true; },
      };
      Object.defineProperty(p, 'release', { value: () => { p.paused = true; p.src = ''; } });
      created.push(p);
      return p;
    },
  });
  const { ctx, published } = makeBaseCtx({ createPlayer: players().createPlayer });
  delete ctx.assets;
  const adapter = createRoP2AudioAdapter(ctx);
  adapter.mount();
  assert.equal(published.rop2AudioBgm, 'silent');

  // Title enter: BGM 0 loops via the direct load+play path.
  let intents = adapter.handle({ type: 'title', phase: 'enter' });
  assert.deepEqual(intents.map((i) => ({ ...i })), [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(created[0].src, bgmSrc(0));
  assert.equal(created[0].loop, true);
  assert.equal(published.rop2AudioBgm, 'bgm:0');

  // Scene default (SCR header byte 4): BGM 5 replaces 0 (old player released).
  intents = adapter.handle({ type: 'map', music: 5 });
  assert.deepEqual([...intents], [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.equal(created[1].src, bgmSrc(5));
  assert.equal(created[0].paused, true);
  assert.equal(created[0].src, '');

  // op 0x43 SFX overlaps, never loops; the served path comes from the manifest.
  intents = adapter.handle({ type: 'opcode', opcode: 0x43, operand: 3 });
  assert.deepEqual([...intents], [{ play: 'sfx', id: 3 }]);
  const sfxPlayer = created.at(-1);
  assert.equal(sfxPlayer.src, sfxSrc(3));
  assert.equal(sfxPlayer.loop, false);
  assert.equal(published.rop2AudioSfx, '1');

  // op 0x42(100) = scene default while already on that scene track: TOTAL no-op.
  intents = adapter.handle({ type: 'opcode', opcode: 0x42, operand: 100 });
  assert.equal(intents.length, 0);

  // op 0x18 release: SM_ReleaseBgSnd stops the lane, SFX untouched.
  intents = adapter.handle({ type: 'opcode', opcode: 0x18 });
  assert.deepEqual([...intents], [{ stop: 'bgm' }]);
  assert.equal(published.rop2AudioBgm, 'silent');
  assert.equal(created[1].paused, true);

  // The BGM option gate silences later requests only (native _isOnOffBg).
  adapter.setBgmEnabled(false);
  intents = adapter.handle({ type: 'map', music: 2 });
  assert.equal(intents.length, 0);
  adapter.setBgmEnabled(true);
  intents = adapter.handle({ type: 'map', music: 2 });
  assert.deepEqual([...intents], [{ play: 'bgm', id: 2, loop: 1 }]);
  assert.equal(published.rop2AudioBgm, 'bgm:2');

  // Autoplay block -> blocked lane; the next gesture retries it.
  adapter.unmount();
  const blocked = [];
  const retryCtx = { ...ctx, createPlayer: (src) => { const p = { src, loop: false, plays: 0, pause() {} }; blocked.push(p); return p; } };
  const flaky = createRoP2AudioAdapter({
    ...retryCtx,
    createPlayer: (src) => {
      const p = { src, loop: false, plays: 0, pause() {} };
      p.play = () => { p.plays += 1; throw new DOMException('blocked', 'NotAllowedError'); };
      blocked.push(p);
      return p;
    },
  });
  flaky.mount();
  flaky.handle({ type: 'title', phase: 'enter' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(flaky.status().blocked, 0);
  assert.equal(published.rop2AudioBlocked, '1'); // autoplay blocked is LOUD
  assert.equal(flaky.noteGesture(), true); // retries the blocked track
  assert.equal(blocked.length, 2);
  await new Promise((resolve) => setTimeout(resolve, 0));
  flaky.unmount();
});

/* -------------------------------------------------------------- saves --- */

function runSaveFixture() {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1],
    mapId: 37, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12,
    charBytes: [0, 0, 0], keywordBytes: filler(42), profileSwitchBytes: filler(23),
    selectBytes: filler(11), eventBytes: filler(51), npcBytes: filler(251), doorBytes: filler(63),
    passCharBytes: [0, 0, 0], situBytes: filler(5), eachMapSituBytes: filler(7),
    keywordAccessStatus: [0, 0, 0, 2], listUpCharBytes: [0, 0, 0],
    showHero: 5, timerRemainingMs: 12345, playTimeMs: 60000, rankTimeMs: 60000,
    timerTickTime: -1, timerTickEvtNum: -1,
  };
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('saves adapter: pack-2 namespace isolation + codec round-trip + load modes', () => {
  const storage = fakeStorage();
  const game = runSaveFixture();
  const { ctx, published } = makeBaseCtx({ storage });
  ctx.session = {
    saveGameState: () => game,
    saveItemState: () => ({ itemSlots: [7, 12], collSwitch: 1 }),
    saveProfileState: () => ({ options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 2], smsAgreeCount: 0 }),
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  assert.equal(published.rop2SaveHasRun, '0');

  assert.equal(adapter.saveRun(), true);
  assert.equal(adapter.hasRunSave(), true);
  assert.equal(published.rop2SaveStored, `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@roomofprey2.save.at`);
  const savedHex = JSON.parse(storage.map.get('roomofprey2.save.at')).at;
  const savedBytes = Uint8Array.from(savedHex.match(/../g), (p) => Number.parseInt(p, 16));
  assert.equal(decodeRunSave(savedBytes).timerRemainingMs, 12345, 'the chapter timer lane is saved byte-exact');
  // NOTHING may be written under the RoP1 keys.
  assert.ok([...storage.map.keys()].every((k) => k.startsWith('roomofprey2.')));

  // A fresh (mutated) live state round-trips through the codec — INCLUDING
  // THE INVENTORY: "ia" must land on the live game object beside applyLoad,
  // or 이어하기 silently resumes with an empty bag (the dropped-decode defect).
  const target = runSaveFixture();
  target.mapId = 1; target.eventBytes = filler(51).map((unused, i) => (i === 3 ? 9 : 0));
  target.itemSlots = [99, -120]; target.collSwitch = 8; // a dirty live bag
  ctx.session.saveGameState = () => target;
  const loaded = adapter.loadRun({ full: true });
  assert.equal(loaded.run.mapId, 37);
  assert.deepEqual(loaded.item, { itemSlots: [7, 12], collSwitch: 1 });
  assert.equal(target.mapId, 37); // applyLoad mutated the live state in place
  assert.deepEqual(target.itemSlots, [7, 12], 'Continue replaces the live bag wholesale (Item_setSaveData @0x57828)');
  assert.equal(target.collSwitch, 1, 'Continue restores _switchColl from "ia"[0x18]');

  // Restart mode (full:false) restores ONLY the six carry-over fields.
  target.mapId = 3; target.clearCount = 9; target.compPercent = 99;
  target.itemSlots = [7, 12, -126, -125, -124]; // keyword/profile/ending keys survive…
  const restarted = adapter.loadRun({ full: false });
  assert.equal(target.mapId, 3); // map NOT restored
  assert.equal(target.clearCount, 0); // carry-over restored
  assert.equal(target.compPercent, 12);
  // …everything else is dropped by Item_removeAllExceptCollItem @0x57074, and
  // the SAVED bag ([7,12], still returned in decoded.item) is NOT restored.
  assert.deepEqual(restarted.item, { itemSlots: [7, 12], collSwitch: 1 });
  assert.deepEqual(target.itemSlots, [-126, -125, -124], 'Restart keeps EXACTLY types 130/131/132');
  assert.equal(target.collSwitch, 1, 'Restart carries _switchColl over (@0x4236c)');

  // Fail closed: a "ia" record the codec rejects must NOT load — the live bag
  // stays as-is and the adapter reports the error instead of a quiet empty bag.
  const dirtyBefore = [...target.itemSlots];
  const envBad = JSON.parse(storage.map.get('roomofprey2.save.at'));
  envBad.ia = '82ff' + envBad.ia.slice(4); // 0xFF82: a form native can never write
  storage.map.set('roomofprey2.save.at', JSON.stringify(envBad));
  assert.equal(adapter.loadRun({ full: true }), null);
  assert.ok(String(published.rop2SaveError).includes('decodeItemSave') || String(published.rop2SaveError).includes('itemSlots'), String(published.rop2SaveError));
  assert.deepEqual(target.itemSlots, dirtyBefore, 'a corrupt "ia" leaves the live inventory untouched');

  // Byte-exact envelope: decode of the stored hex equals the codec decode.
  // The Restart above ended with GameData_LoadGame's auto-save (@0x426f8
  // initForRestart + @0x42698 SaveGame, T_MAINM[7] "첫 맵이 자동 저장"): the
  // stored record is the first-map run — map 0, TimerInit's empty timer.
  const env = JSON.parse(storage.map.get('roomofprey2.save.at'));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  const hex = env.at;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  assert.equal(decodeRunSave(bytes).timerRemainingMs, 0);
  assert.equal(decodeRunSave(bytes).mapId, 0);

  // Options: the RoP2 seven-byte profile persists + reloads; the RoP1-shaped
  // five-option profile FAILS CLOSED (never silently stored).
  assert.equal(adapter.saveProfile(), true);
  assert.equal(published.rop2SaveProfile, '0,0,0,2');
  const profile = adapter.loadProfile();
  assert.deepEqual(profile.options, [3, 1, 1, 4, 0, 1, 0]);
  assert.equal(profile.via, 'profile');
  assert.equal(adapter.saveProfile({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), false);
  assert.ok(String(published.rop2SaveError).includes('SEVEN'));
  storage.map.clear();
  assert.equal(adapter.loadProfile().via, 'default'); // OptMenu_setFirst defaults

  assert.equal(adapter.clearAll(), true);
  assert.equal(adapter.hasRunSave(), false);
});

/* ------------------------------------------------------------- uniform -- */

test('layer: every adapter exposes the uniform lifecycle over one ctx', () => {
  const storage = fakeStorage();
  const { ctx } = makeBaseCtx({ storage, createPlayer: () => null });
  ctx.session = { gameoverId: () => 12 };
  const adapters = createRoP2HostAdapters(ctx);
  assert.deepEqual(Object.keys(adapters).sort(),
    ['acquisition', 'audio', 'credits', 'gameover', 'saves', 'select', 'title']);
  for (const [name, adapter] of Object.entries(adapters)) {
    for (const method of ROP2_ADAPTER_LIFECYCLE) {
      assert.equal(typeof adapter[method], 'function', `${adapter.surface}.${method}`);
    }
    assert.equal(adapter.mount(), true, `${name} mounts with the shared ctx`);
    assert.equal(typeof adapter.tick(0), 'number', name);
    assert.equal(typeof adapter.status(), 'object', name);
    assert.equal(adapter.unmount(), true, name);
    assert.equal(adapter.handlePointer(0, 0), null, `${name} inert after unmount`);
    assert.equal(adapter.handleKey('OK'), null, name);
  }
  // The ctx.mapper client->logical bridge is part of the contract.
  const title = createRoP2TitleAdapter(ctx);
  title.mount();
  assert.equal(title.handleClientPointer(240, 400), 'title-idle'); // mapper /2 -> (120,200)
  title.unmount();
});

test('S18-15: GameFrame_drawGameOver paints the current state and only then advances (draws 15/26/57)', () => {
  // GameFrame_drawGameOver @0x437c8 draws the state/counter first, then the
  // tail increments at 0x43a88 and transitions at 0x43c3c/0x43c68; state0
  // runs 15 draws, state1 11, state2 31. The saving popup is draw 58 and the
  // saved message draw 59. The s0 sprite cell advance is gated on the real
  // MainFrame word bit 0 (0x43bbc-0x43bd8), not a private adapter clock.
  function run(phase) {
    const { ctx } = makeBaseCtx();
    ctx.assets = gameoverAssets;
    const adapter = createRoP2GameOverAdapter(ctx);
    assert.equal(adapter.mount({ endingId: 0 }), true);
    const seen = [];
    let parity = phase;
    for (let f = 1; f <= 59; f += 1) {
      adapter.stepFrame(50, parity);
      parity ^= 1; // MainFrame_Process increments every frame
      const audit = adapter.paint();
      seen.push({
        f,
        phase: audit.phase,
        frame: audit.frame,
        logo: audit.ops.find((o) => o.kind === 'logo')?.cell ?? null,
        fade: audit.ops.find((o) => o.kind === 'fade')?.alphaPct ?? null,
        saveStep: adapter.status().saveStep,
      });
    }
    return seen;
  }

  const even = run(0);
  assert.deepEqual(even.slice(0, 15).map((row) => row.logo), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
    'the logo cell follows the live MainFrame bit0 (stateAt tickPhase 0)');
  assert.equal(even[14].phase, 'logo-in');
  assert.equal(even[14].frame, 14, 'draw 15 still paints state0/counter14');
  assert.equal(even[25].phase, 'logo-static', 'draw 26 paints state1');
  assert.equal(even[25].frame, 25);
  assert.equal(even[56].phase, 'fade', 'draw 57 still paints state2/counter30');
  assert.equal(even[56].fade, 90, 'the final fade stays the native 90 percent');
  assert.equal(even[57].phase, 'saving', 'draw 58 is the first QuikSave popup frame');
  assert.equal(even[57].frame, 57);
  assert.equal(even[58].phase, 'saved', 'draw 59 paints the saved message');
  assert.equal(even[58].frame, 59);

  const odd = run(1);
  assert.deepEqual(odd.slice(0, 15).map((row) => row.logo), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7],
    'the opposite mount parity shifts the whole logo dwell by one frame');
  assert.equal(odd[14].phase, 'logo-in');
  assert.equal(odd[56].phase, 'fade');
  assert.equal(odd[57].phase, 'saving');
  assert.equal(odd[58].phase, 'saved');
});
