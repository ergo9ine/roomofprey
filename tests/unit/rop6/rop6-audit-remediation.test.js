// Pack-6 audit remediation regressions (w8-pack6):
//   P6-STATUS  (#status must not stay on the boot loading line after landing)
//   P6-G21     (stale field-inspection print cleared on idle/done return)
//   P6-G27/G14 (Theater help twin edit-only, Form 52/53 controls, shop banner)
//   passface   (staged SET_13 face lookup for HUD + Form 14 inventory)
//   P6-G07     (Shop buy-confirm composites staged Form-3 CommonPop sprites)
//   P6-G24     (manual save opens the canonical Form-3 CommonPop result, ROP6-B08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRoP6Session } from '../../../src/packs/rop6/core/vm.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../../../src/packs/rop6/core/tables.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import { createRop6OverlaysHost } from '../../../src/packs/rop6/host/overlays.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { publishRop6LandingStatus, rop6LandingStatusText } from '../../../src/packs/rop6/host/session-boot.js';
import { installChallengeToast, installPlayTick } from '../../../src/packs/rop6/host/frame-input.js';
import { theaterChromeNames } from '../../../src/packs/rop6/render/ui-art-host.js';
import { planRoP6TheaterBoardDetail53, planRoP6TheaterDeclare52, planRoP6TheaterScreen } from '../../../src/packs/rop6/render/theater-paint.js';
import { hudPaintOps } from '../../../src/packs/rop6/render/hud-paint.js';
import { invenPaintOps } from '../../../src/packs/rop6/render/inventory-painter.js';
import { paintRop6CiOps, rop6PlanCiCommonPopFrame } from '../../../src/packs/rop6/render/play-overlay.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'))));
const LOADING_LINE = '회색도시 2 대본을 읽는 중…';

// ---------------------------------------------------------------------------
// P6-STATUS: landing on a screen replaces the stale boot loading line.
// ---------------------------------------------------------------------------

test('P6-STATUS: landing labels replace the stuck loading line for every mode', () => {
  const seen = [];
  const notify = (text) => seen.push(String(text));
  for (const mode of ['title', 'mainmenu', 'screenrate', 'episode', 'play']) {
    assert.equal(publishRop6LandingStatus(notify, mode), true, `${mode} publishes`);
    assert.equal(seen.at(-1), rop6LandingStatusText(mode), `${mode} label`);
    assert.notEqual(seen.at(-1), LOADING_LINE, `${mode} must not stay on the loading line`);
  }
  assert.deepEqual(seen, ['타이틀', '메인메뉴', '화면 비율 선택', '에피소드 선택', '게임 플레이']);
  assert.equal(rop6LandingStatusText('unknown-mode'), '', 'unknown modes clear the mirror');
  assert.equal(publishRop6LandingStatus(null, 'play'), false, 'a missing notify mirror refuses cleanly');
});

// ---------------------------------------------------------------------------
// P6-G21: synthetic VM sessions (op64 print -> park -> advance -> done/idle).
// ---------------------------------------------------------------------------

const synthCmd = (op, fwd, { g4 = 0, g5 = 0, argc = 0, args = [] } = {}) => ({ op, fwd, g4, g5, argc, args });

function synthStream(blocks, texts = '') {
  const parts = [];
  let prevFwd = 0;
  for (const b of blocks) {
    const cmds = [synthCmd(1, 4, { argc: 1, args: [b.id & 0xff, (b.id >> 8) & 0xff, 0, 0] }), ...b.cmds];
    for (const c of cmds) {
      const hdr = new Uint8Array(8 + c.fwd);
      hdr[0] = c.op & 0xff;
      hdr[2] = c.fwd;
      hdr[3] = prevFwd;
      hdr[4] = c.g4;
      hdr[5] = c.g5;
      hdr[7] = c.argc;
      for (let i = 0; i < c.args.length; i += 1) hdr[8 + i] = c.args[i];
      parts.push(hdr);
      prevFwd = c.fwd;
    }
  }
  const len = parts.reduce((acc, p) => acc + p.length, 0);
  const tail = new TextEncoder().encode(texts);
  const stream = new Uint8Array(len + tail.length);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  stream.set(tail, len);
  return { stream, bank: len };
}

function synthChunks(sysBlocks, storyBlocks, texts = '') {
  const sys = synthStream(sysBlocks);
  const story = synthStream(storyBlocks, texts);
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(20, 1, true);
  dv.setInt32(24, 1000, true);
  dv.setInt32(28, 1999, true);
  const stream1 = new Uint8Array(sys.stream.length + ranges.length);
  stream1.set(sys.stream, 0);
  stream1.set(ranges, sys.stream.length);
  return new Map([
    [1, { stream: stream1, bank: sys.bank }],
    [2, { stream: story.stream, bank: story.bank }],
  ]);
}

function printSession() {
  const story = [{
    id: 1000,
    cmds: [
      synthCmd(64, 8, { argc: 3, args: [1, 0, 255, 255, 1, 0, 0, 0] }),
      synthCmd(2, 0, {}),
    ],
  }];
  const sess = createRoP6Session({ chunks: synthChunks([{ id: 10, cmds: [synthCmd(2, 0, {})] }], story, '\0점검 텍스트\0') });
  sess.fireBlock(1000);
  return sess;
}

test('P6-G21: ev.print.text survives the live dialogue wait, then the idle clear drops it', () => {
  const sess = printSession();
  const parked = sess.tick(1000);
  assert.deepEqual(parked.waits, ['text'], 'op64 parks on the print lane');
  assert.equal(sess.vmPrintState().text, '점검 텍스트', 'inspection line is live while parked');
  assert.equal(sess.clearIdlePrint(), false, 'idle clear refuses while the dialogue wait owns the lane');
  assert.equal(sess.vmPrintState().text, '점검 텍스트', 'line retained during the wait');
  sess.advanceText();
  const done = sess.tick(1016);
  assert.equal(done.status, 'done', 'the block settles to done');
  // The host play loop runs this exact clear when it publishes a done frame
  // (publishPrint in boot.js); the vm lane itself only guards + hides.
  assert.equal(sess.clearIdlePrint(), true, 'settled done: the stale line hides like op69 (no op69 needed)');
  assert.equal(sess.vmPrintState().text, null, 'stale inspection text cleared on idle return');
  assert.equal(sess.vmPrintState().nameId, -1, 'speaker reset with the hidden window');
  assert.equal(sess.tick(1032).status, 'idle');
  assert.equal(sess.vmPrintState().text, null, 'idle ticks keep the field dialogue box empty');
});

test('P6-G21: the play loop publishes no stale dialogue once the block reaches done', async () => {
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', rel)));
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: { width: 1280, height: 768 } });
  loop.startBlock(2009);
  let lastStatus = null;
  let sawPrint = false;
  for (let i = 0; i < 6000; i += 1) {
    const r = loop.tick();
    lastStatus = r.status;
    if (loop.published?.print?.text) sawPrint = true;
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    else if ((r.waits || []).includes('itempop')) loop.closePopup();
    else if ((r.waits || []).includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.equal(lastStatus, 'done', 'the real block played to done');
  assert.ok(sawPrint, 'dialogue was published while the block ran');
  assert.equal(loop.published.print, null, 'no stale print survives the done publish');
  assert.deepEqual(loop.sceneView().texts, [], 'idle field sceneView carries no lingering dialogue text');
  assert.equal(loop.clearIdlePrint(), false, 'host clear is a no-op once idle (already clean)');
});

test('P6-G21: an open backlog keeps the line; closing it re-arms the idle clear', () => {
  const sess = printSession();
  sess.tick(1000);
  sess.openBacklog();
  sess.advanceText();
  assert.equal(sess.tick(1016).status, 'done');
  assert.equal(sess.vmPrintState().text, '점검 텍스트', 'backlog overlay still owns the line');
  sess.closeBacklog();
  assert.equal(sess.clearIdlePrint(), true, 'pause/backlog close hygiene clears the stale line');
  assert.equal(sess.vmPrintState().text, null);
});

// ---------------------------------------------------------------------------
// P6-G27: Theater chrome names + Form 52/53 planners over mounted rects.
// ---------------------------------------------------------------------------

test('P6-G27: theaterChromeNames hides the ? help twin outside edit mode', () => {
  const normal = theaterChromeNames({ editMode: false });
  assert.ok(!normal.includes('m_sgTopBar_HelpBtn'), 'normal mode must not paint the edit-only help button');
  assert.ok(normal.includes('m_sgTopBar_EditBtn'), 'normal mode keeps the Edit twin');
  assert.ok(!normal.includes('m_sgTopBar_EditConfirmBtn'), 'normal mode hides EditConfirm');
  const edit = theaterChromeNames({ editMode: true });
  assert.ok(edit.includes('m_sgTopBar_HelpBtn'), 'edit mode paints the help twin');
  assert.ok(edit.includes('m_sgTopBar_EditConfirmBtn'), 'edit mode keeps EditConfirm');
  assert.ok(!edit.includes('m_sgTopBar_EditBtn'), 'edit mode hides the Edit twin');
});

const el = (name, x, y, w, h) => ({ name, rect: { x, y, w, h } });

function mounted52() {
  const elements = [
    el('m_sgSkin', 111, 77, 1056, 554),
    el('m_sgCloseBtn', 154, 118, 59, 59),
    el('m_pnlTitleArea', 244, 125, 612, 45),
    el('m_pnlDateArea', 865, 125, 252, 45),
    el('m_pnlNoticeTextArea', 176, 208, 924, 35),
    el('m_pnlTouch_CloseBtn', 119, 88, 124, 123),
  ];
  for (let i = 0; i < 5; i += 1) {
    elements.push(el(`m_sgReasonAreaBG${i}`, 171, 246 + i * 63, 936, 74));
    elements.push(el(`m_pnlReasonText${i}`, 243, 264 + i * 63, 778, 35));
    elements.push(el(`m_pnlTouch_ReasonBtn${i}`, 171, 250 + i * 63, 936, 64));
  }
  return { elements };
}

function mounted53() {
  return {
    elements: [
      el('m_sgSkin', 111, 77, 1056, 554),
      el('m_sgCloseBtn', 154, 118, 59, 59),
      el('m_pnlTitleArea', 246, 125, 612, 45),
      el('m_pnlDateArea', 867, 125, 252, 45),
      el('m_pnlStoryNoticeArea', 187, 224, 742, 134),
      el('m_sgEventEntryMark', 953, 201, 170, 47),
      el('m_pnlSpoilerLimit', 187, 415, 412, 35),
      el('m_pnlStoryDownloadInfo', 666, 415, 452, 35),
      el('m_sgMyStoryMark', 938, 327, 183, 61),
      el('m_sgDeclareBtn', 148, 474, 117, 117),
      el('m_sgDeleteBtn', 148, 474, 117, 117),
      el('m_sgPlayBtn', 248, 474, 117, 117),
      el('m_sgGoodBtn', 348, 474, 117, 117),
      el('m_sgAddToStorageBtn', 733, 470, 394, 123),
      el('m_sgAlreadyStorageMark', 900, 500, 222, 61),
      el('m_sgPrevItemBtn', -10, 679, 100, 100),
      el('m_pnlPrevItemName', 70, 712, 574, 35),
      el('m_sgNextItemBtn', 1190, 679, 100, 100),
      el('m_pnlNextItemName', 636, 712, 574, 35),
      el('m_pnlTouch_CloseBtn', 119, 86, 124, 123),
      el('m_pnlTouch_DeclareBtn', 149, 474, 107, 117),
      el('m_pnlTouch_DeleteBtn', 149, 474, 107, 117),
      el('m_pnlTouch_PlayBtn', 256, 474, 99, 117),
      el('m_pnlTouch_GoodBtn', 355, 474, 102, 117),
      el('m_pnlTouch_AddToStorageBtn', 742, 463, 396, 138),
      el('m_pnlTouch_PrevItemBtn', 0, 648, 420, 120),
      el('m_pnlTouch_NextItemBtn', 860, 648, 420, 120),
    ],
  };
}

const ROP6_DECLARE_TEXTS = new Set(['스팸 / 광고', '욕설 / 비방', '음란물', '사칭 / 사기', '기타']);

test('P6-G27: Form 52 DeclarePopup plans real reason controls, title, and selection', () => {
  const m = mounted52();
  const S = { screen: 52, popup: { form: 52, mode: 'declare' }, declareReason: 2, strings: null, boardItem: { date: '2026-01-02' } };
  const ops = planRoP6TheaterDeclare52(S, m);
  assert.ok(ops.length >= 12, `expected a full control plan, got ${ops.length} ops`);
  assert.ok(!ops.some((o) => o.op === 'panelBox'), 'no blank panelBox placeholder');
  const texts = ops.filter((o) => o.op === 'text').map((o) => o.text);
  assert.ok(texts.includes('신고하기'), 'localized declare title');
  assert.ok(texts.includes('2026-01-02'), 'declared post date');
  assert.equal(texts.filter((t) => ROP6_DECLARE_TEXTS.has(t)).length, 5, 'all five Korean reason rows');
  const selected = ops.find((o) => o.name === 'm_sgReasonAreaBG2');
  assert.ok(selected && selected.selected === true, 'selected reason 2 is marked');
  for (let i = 0; i < 5; i += 1) {
    assert.ok(ops.some((o) => o.name === `m_pnlTouch_ReasonBtn${i}`), `reason touch twin ${i} planned`);
    assert.ok(ops.some((o) => o.op === 'text' && o.rect.x === 243 && o.rect.y === 264 + i * 63), `reason text row ${i} anchored`);
  }
  assert.ok(ops.some((o) => o.name === 'm_pnlTouch_CloseBtn'), 'close touch twin planned');
  const screened = planRoP6TheaterScreen({ ...S, popup: null, screen: 52 }, new Map([[52, m]]));
  assert.ok(screened.length >= 12 && screened.some((o) => o.op === 'text' && o.text === '신고하기'), 'screen planner routes Form 52');
});

test('P6-G27: Form 53 BoardItemDetail plans post body, actions, and paging controls', () => {
  const m = mounted53();
  const S = {
    screen: 53, strings: null, declareReason: -1,
    boardItem: { title: '테스트 게시글', date: '2026-01-03', ss: '게시글 본문입니다', sp: 0, prevName: '이전 글', nextName: '다음 글', liked: true },
  };
  const ops = planRoP6TheaterBoardDetail53(S, m);
  assert.ok(ops.length >= 14, `expected a full control plan, got ${ops.length} ops`);
  assert.ok(!ops.some((o) => o.op === 'panelBox'), 'no blank panelBox placeholder');
  const texts = ops.filter((o) => o.op === 'text').map((o) => o.text);
  for (const want of ['테스트 게시글', '2026-01-03', '게시글 본문입니다', '이전 글', '다음 글']) {
    assert.ok(texts.includes(want), `post text ${want}`);
  }
  const spriteNames = ops.filter((o) => o.op === 'sprite').map((o) => o.name);
  for (const want of ['m_sgSkin', 'm_sgDeclareBtn', 'm_sgPlayBtn', 'm_sgGoodBtn', 'm_sgAddToStorageBtn', 'm_sgPrevItemBtn', 'm_sgNextItemBtn']) {
    assert.ok(spriteNames.includes(want), `action sprite ${want}`);
  }
  assert.ok(!spriteNames.includes('m_sgDeleteBtn'), 'non-owner sees Declare, not Delete, on the shared twin');
  assert.equal(ops.find((o) => o.name === 'm_sgGoodBtn').selected, true, 'liked state rides the Good sprite');
  for (const want of ['m_pnlTouch_CloseBtn', 'm_pnlTouch_DeclareBtn', 'm_pnlTouch_PlayBtn', 'm_pnlTouch_GoodBtn', 'm_pnlTouch_AddToStorageBtn', 'm_pnlTouch_PrevItemBtn', 'm_pnlTouch_NextItemBtn']) {
    assert.ok(ops.some((o) => o.name === want && o.transparent === true), `touch twin ${want} planned`);
  }
  const mine = planRoP6TheaterBoardDetail53({ ...S, boardItem: { ...S.boardItem, mine: true, stored: true } }, m);
  assert.ok(mine.some((o) => o.name === 'm_sgDeleteBtn' && o.op === 'sprite'), 'owner sees Delete on the shared twin');
  assert.ok(mine.some((o) => o.name === 'm_sgAlreadyStorageMark'), 'stored mark planned');
  const screened = planRoP6TheaterScreen({ ...S, popup: null, screen: 53 }, new Map([[53, m]]));
  assert.ok(screened.some((o) => o.op === 'text' && o.text === '게시글 본문입니다'), 'screen planner routes Form 53');
});

// ---------------------------------------------------------------------------
// passface: staged SET_13 face lookup in HUD + Form 14 inventory paint ops.
// ---------------------------------------------------------------------------

test('passface: HUD and inventory ops carry the staged SET_13 face when resolvable', () => {
  const hudState = {
    mount: { cells: {}, frames: {} }, visible: ['_pnlPassFace', '_pnlPassName'],
    armedSlot: -1, armedItem: -1, useArmed: true, passChar: 3, passName: '여울', mot: 0,
    tables: TABLES, origin: { x: 0, y: 0 },
  };
  const cells = { _pnlPassFace: { x: 10, y: 20, w: 80, h: 90 }, _pnlPassName: { x: 10, y: 120, w: 80, h: 24 } };
  const face = hudPaintOps(hudState, cells, hudState.origin).find((o) => o.t === 'passface');
  assert.ok(face, 'HUD passface op planned');
  assert.equal(face.set, 279, 'char 3 staged face set from SET_13 u16@+8');
  assert.equal(face.data, 0);
  assert.equal(face.art, 'staged');
  assert.equal(face.refused, undefined, 'no refusal when staged art resolves');
  const bare = hudPaintOps({ ...hudState, tables: null }, cells, hudState.origin).find((o) => o.t === 'passface');
  assert.equal(bare.refused, 'hud-pass-face-source', 'genuinely absent staged face keeps the named fallback');

  const invState = {
    mount: { frames: {} }, visible: [], rows: [], ani: { state: 2 }, fade: 0,
    sel: { a47c: -1, a47d: -1, a481: -1 }, passCount: 1, passChars: [3], passNames: ['여울'],
    tables: TABLES, detail: null, origin: { x: 0, y: 0 },
  };
  const invCells = {
    _pnlPassName0: { x: 0, y: 100, w: 80, h: 24 },
    _pnlChrBot0: { x: 40, y: 200, w: 100, h: 100 },
    _pnlPassDraw: { x: 0, y: 60, w: 200, h: 300 },
  };
  const invFace = invenPaintOps(invState, invCells, invState.origin).find((o) => o.t === 'passface');
  assert.ok(invFace, 'inventory passface op planned');
  assert.equal(invFace.passChar, 3, 'op carries the pass character id');
  assert.equal(invFace.set, 279, 'inventory resolves the same staged face set');
  assert.equal(invFace.art, 'staged');
  const invBare = invenPaintOps({ ...invState, tables: null }, invCells, invState.origin).find((o) => o.t === 'passface');
  assert.equal(invBare.refused, 'rop6-inven-passface-cos', 'absent staged face keeps the named fallback');
});

// ---------------------------------------------------------------------------
// P6-G07: Shop buy-confirm composites staged Form-3 CommonPop sprites.
// ---------------------------------------------------------------------------

function recordingCtx() {
  const fills = [];
  const texts = [];
  return {
    fills,
    texts,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect(x, y, w, h) { fills.push({ style: this.fillStyle, x, y, w, h }); },
    strokeRect() {},
    fillText(text) { texts.push(String(text)); },
  };
}

test('P6-G07: buy-confirm paints the dim scrim BEFORE Form-3 pieces and never double-draws synthetic button text over staged sprites', () => {
  const op = { op: 'popup', screen: 'shop', kind: 'buy-confirm', title: '구매 확인', body: '구매하시겠습니까?', rect: { x: 340, y: 234, w: 600, h: 300 } };
  const frame = rop6PlanCiCommonPopFrame(op);
  assert.deepEqual(frame.map((p) => p.name), ['_sgPopBack', '_sgButYes', '_sgButNo'], 'panel + yes/no CommonPop sprites');
  const orderOf = (fills) => fills.map((f) => f.style);
  const dimAt = (fills) => fills.findIndex((f) => f === 'rgba(8,10,14,0.72)');
  const spriteAt = (fills, name) => fills.indexOf(`sprite:${name}`);

  const paintedPieces = [];
  const ctx = recordingCtx();
  paintRop6CiOps({
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    ops: [op],
    hsKind: 'shop',
    paintVpfOp: () => false,
    paintCommonPopFrame: (piece) => { paintedPieces.push(piece.name); ctx.fills.push({ style: `sprite:${piece.name}`, x: 0, y: 0, w: 0, h: 0 }); return true; },
    drawText: (d) => { ctx.texts.push(d.text); return { glyphs: 1 }; },
  });
  assert.deepEqual(paintedPieces, ['_sgPopBack', '_sgButYes', '_sgButNo'], 'host blits every staged piece');
  const styles = orderOf(ctx.fills);
  assert.ok(dimAt(styles) >= 0, 'dim scrim painted');
  assert.ok(dimAt(styles) < spriteAt(styles, '_sgPopBack'), 'dim scrim paints BEFORE the Form-3 panel sprite');
  assert.ok(spriteAt(styles, '_sgPopBack') < spriteAt(styles, '_sgButYes'), 'panel sprite before the yes sprite');
  assert.ok(spriteAt(styles, '_sgButYes') < spriteAt(styles, '_sgButNo'), 'yes sprite before the no sprite');
  assert.ok(!ctx.fills.some((f) => f.style === '#20262e'), 'styled panel fill skipped when the sprite paints');
  assert.ok(!ctx.fills.some((f) => f.style === '#3d5a74'), 'styled button fill skipped when the sprite paints');
  assert.equal(ctx.texts.includes('예'), false, 'synthetic 예 is NOT double-drawn over the staged _sgButYes sprite');
  assert.equal(ctx.texts.includes('아니오'), false, 'synthetic 아니오 is NOT double-drawn over the staged _sgButNo sprite');
  assert.ok(ctx.texts.includes('구매 확인') && ctx.texts.includes('구매하시겠습니까?'), 'title/body runs still paint over the staged panel');

  const fallbackCtx = recordingCtx();
  paintRop6CiOps({
    ctx2d: fallbackCtx,
    canvas: { width: 1280, height: 768 },
    ops: [op],
    hsKind: 'shop',
    paintVpfOp: () => false,
    paintCommonPopFrame: (piece) => { fallbackCtx.fills.push({ style: `sprite:${piece.name}`, x: 0, y: 0, w: 0, h: 0 }); return false; },
    drawText: (d) => { fallbackCtx.texts.push(d.text); return { glyphs: 1 }; },
  });
  const fbStyles = orderOf(fallbackCtx.fills);
  assert.ok(dimAt(fbStyles) >= 0 && dimAt(fbStyles) < spriteAt(fbStyles, '_sgPopBack'), 'fallback mode: dim scrim still paints before the (refused) sprite attempts');
  assert.ok(fallbackCtx.fills.some((f) => f.style === '#20262e'), 'unstaged art falls back to the styled modal');
  assert.ok(fallbackCtx.texts.includes('예') && fallbackCtx.texts.includes('아니오'), 'fallback mode (paintCommonPopFrame false): synthetic button labels ARE drawn');
});

test('P6-G27: a staged shop banner sprite blits instead of the promo card', () => {
  const ctx = recordingCtx();
  const out = paintRop6CiOps({
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    ops: [{ op: 'banner', screen: 'shop', name: 'm_pnlBannerArea', rect: { x: 200, y: 120, w: 400, h: 180 }, set: 44, frame: 1, art: 'real' }],
    hsKind: 'shop',
    paintVpfOp: () => true,
    drawText: () => null,
  });
  assert.equal(out.vpf2n, 1, 'staged banner counted as blitted art');
  assert.ok(!ctx.texts.includes('회색도시 2 상점'), 'promo card text not stamped over staged art');
});

// ---------------------------------------------------------------------------
// P6-G24: manual save opens the canonical Form-3 CommonPop result (ROP6-B08):
// SET_07[184] on success, SET_07[185] on failure — never the retired synthetic
// `저장되었습니다` toast.
// ---------------------------------------------------------------------------

const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const popupForm3 = () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '1_2.bin')));
  return { bytes, form: parseRoP6Form(bytes, { formIndex: 2 }) };
};
const set07Row = (row) => getRoP6Text(TABLES, getRoP6Cell(TABLES, 7, row, 0));

function manualSaveRig(saveResult) {
  const canvas = { width: 1280, height: 768, dataset: {} };
  const paintedTexts = [];
  const ctx2d = {
    fillStyle: '',
    font: '',
    textAlign: '',
    save() {},
    restore() {},
    fillRect() {},
    fillText(text) { paintedTexts.push(String(text)); },
  };
  const hostState = createRop6HostState();
  const f3 = popupForm3();
  const overlaysHost = createRop6OverlaysHost({
    hostState,
    canvas,
    surface: { width: 1280, height: 768 },
    boot: { tables: TABLES },
    assetsHost: { infoBytes: new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin'))) },
    design: { w: 1280, h: 768 },
    rop6DpCss: { w: 1280, h: 768 },
    rop6FetchForm: () => ({ st: 'ready', bytes: f3.bytes, form: f3.form }),
    rop6DsSet: (key, value) => { canvas.dataset[key] = String(value); },
    play: {},
    toolsHost: () => ({}),
  });
  let saved = 0;
  const fakeMenu = {
    tick: () => [{ type: 'save' }],
    snapshot: () => ({ phase: 'open' }),
  };
  const c = {
    canvas,
    ctx2d,
    tkRun: 0,
    play: {
      frame: 10,
      tick: () => ({ status: 'running' }),
      waits: () => [],
      fieldState: () => ({ loaded: false }),
      crossState: () => ({ exitArm: 0 }),
      saveManual: () => { saved += 1; return saveResult; },
      challengeQueue: () => null,
      tutorialState: () => null,
    },
    rop6HostState: {
      ingame: { menu: { screen: { menu: fakeMenu } }, menuMode: null, inven: null, fieldIdle: 0 },
      overlays: { backlog: { screen: null } },
    },
    rop6MgState: { toast: null },
    rop6ChallengeTitle: () => '',
    rop6DsSet: (key, value) => { canvas.dataset[key] = String(value); },
    rop6EventPaused: () => false,
    rop6GuestFault: () => true,
    rop6UiArtHost: () => null,
    paintPlayScene: () => 0,
    rop6FetchForm: () => {},
    rop6PpFieldIdleTick: () => {},
    rop6PpMenuPaint: () => {},
    paintVerdictDimAndQte: () => {},
    rop6TqTimingPaint: () => {},
    rop6CtTimerFrame: () => {},
    tickMinigameFrame: () => {},
    tickTalentFrame: () => {},
    publishPlayDatasets: () => {},
    paintBacklogOverlay: () => {},
    rop6ShowSaveResultPopup: overlaysHost.showSaveResultPopup,
  };
  installChallengeToast(c);
  installPlayTick(c);
  return { c, canvas, paintedTexts, hostState, savedCount: () => saved };
}

test('P6-G24: manual save calls play.saveManual() and opens Form-3 CommonPop with SET_07[184] on success (ROP6-B08)', () => {
  assert.equal(set07Row(184), '게임 저장이 완료되었습니다.', 'SET_07[184] is the canonical save-done line');
  const rig = manualSaveRig({ saved: true });
  assert.equal(rig.c.tickPlayFrame(), false, 'frame completes');
  assert.equal(rig.savedCount(), 1, 'play.saveManual() ran exactly once');
  assert.equal(rig.canvas.dataset.rop6SaveLoad, 'save:ok', 'save dataset published');
  assert.equal(rig.hostState.overlays.popupSaveResult, true, 'save-result overlay byte raised');
  const popup = rig.hostState.overlays.popup;
  assert.ok(popup, 'canonical Form-3 CommonPop opened');
  assert.equal(popup.kind, 'only');
  assert.equal(popup.hideCancel, true, 'result popup is OK-only');
  assert.equal(popup.texts.main, set07Row(184), 'popup body is SET_07[184]');
  assert.equal(rig.canvas.dataset.rop6SaveToast, undefined, 'retired synthetic toast dataset is never published');
  assert.equal(rig.c.rop6MgState.toast, null, 'retired synthetic toast is never armed');
  assert.equal(rig.paintedTexts.includes('저장되었습니다'), false, 'retired synthetic toast text is never painted');
});

test('P6-G24: manual save failure opens Form-3 CommonPop with SET_07[185] (ROP6-B08)', () => {
  assert.equal(set07Row(185), '게임 저장에 실패했습니다.\n다시 시도해 주십시오.', 'SET_07[185] is the canonical save-failed line');
  const rig = manualSaveRig({ saved: false, refusal: 'storage-denied' });
  assert.equal(rig.c.tickPlayFrame(), false, 'frame completes');
  assert.equal(rig.savedCount(), 1, 'play.saveManual() ran exactly once');
  assert.equal(rig.canvas.dataset.rop6SaveLoad, 'save:fail:storage-denied', 'failure dataset published');
  assert.equal(rig.hostState.overlays.popupSaveResult, true, 'save-result overlay byte raised');
  const popup = rig.hostState.overlays.popup;
  assert.ok(popup, 'canonical Form-3 CommonPop opened on failure');
  assert.equal(popup.texts.main, set07Row(185), 'popup body is SET_07[185]');
  assert.equal(rig.canvas.dataset.rop6SaveToast, undefined, 'retired synthetic toast dataset is never published');
  assert.equal(rig.c.rop6MgState.toast, null, 'retired synthetic toast is never armed');
});
