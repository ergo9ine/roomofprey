// Wave 2 regression suite: every Stage-1/Stage-2 fix pinned against real
// staged blobs/tables and the real host factories.
//   P0-03 planned blit origins, P0-04 collection native blobs + Kind-3
//   scrollbar caps, P0-05 passface geometry + rest expression + HUD DTO,
//   P0-06 form-tree visibility/drawpage/prefetch + hub subscreens,
//   P0-07 tutorial step tags/art/advance, P1-16/P1-17 raw vs anchored
//   rect splits, P1-18 costume carousel, P1-19 TalkExtra paint order,
//   P1-20 Form 37 coupon, P1-21 options width + skip overlays,
//   P1-22 narration warmup / episode track / shop SelFrame / menu reach.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Boot, createRoP6EpisodeWiring, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import { createRop6IngameMenusHost } from '../../../src/packs/rop6/host/ingame-menus.js';
import { createRop6HubMenusHost } from '../../../src/packs/rop6/host/hub-menus.js';
import { createRop6OverlaysHost } from '../../../src/packs/rop6/host/overlays.js';
import { createRop6ToolsHost } from '../../../src/packs/rop6/host/tools-transfer.js';
import { parseRoP6Form, ROP6_ID_HIDDEN, ROP6_ID_DRAWPAGE, ROP6_ID_SELF_HIT } from '../../../src/packs/rop6/ui/forms.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { createRop6FormTree } from '../../../src/packs/rop6/ui/form-tree.js';
import { createRop6TreePainter } from '../../../src/packs/rop6/render/tree-painter.js';
import { createRoP6SlmResolver } from '../../../src/packs/rop6/render/field.js';
import {
  planRoP6CollectionPaint, paintRoP6CollectionPlan, ROP6_COLLECTION_CHROME,
} from '../../../src/packs/rop6/render/collection-paint.js';
import {
  ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABMARKS, ROP6_COLLECTION_TABMARKS_ANCHORED,
} from '../../../src/packs/rop6/ui/collection.js';
import {
  ROP6_MISSION_MEMBERS, ROP6_MISSION_ANCHORED_RECTS, ROP6_MISSION_HINT_PARTS, rop6MissionHintRowRect,
} from '../../../src/packs/rop6/ui/mission.js';
import {
  planRoP6CostumePaint, ROP6_COSTUME_CHROME, ROP6_COSTUME_TEXT_AREAS, ROP6_COSTUME_TEXT_STYLE,
} from '../../../src/packs/rop6/render/costume-paint.js';
import { invenPaintOps } from '../../../src/packs/rop6/render/inventory-painter.js';
import { mountRoP6Hud, showRoP6Hud } from '../../../src/packs/rop6/ui/hud.js';
import { mountRoP6Inven, showRoP6Inven } from '../../../src/packs/rop6/ui/inventory-screen.js';
import {
  rop6CachedFormArt, rop6PaintHudArt, rop6PaintInvenArt, rop6PaintTalkExtraOverlay,
  rop6PaintCouponArt, rop6PaintEpisodeArt,
} from '../../../src/packs/rop6/render/ui-art-host.js';
import { createRoP6EpisodeModeMachine, roP6EpisodeRowsModel, rop6EpisodeEntryHit } from '../../../src/packs/rop6/ui/screens.js';
import { mountRoP6Recommend } from '../../../src/packs/rop6/ui/coupon.js';
import { mountRoP6ShopMenu } from '../../../src/packs/rop6/ui/shop.js';
import { planRoP6ShopMenu } from '../../../src/packs/rop6/render/shop-paint.js';
import {
  paintRop6HubSubscreen, paintRop6SkipUiOverlay, paintRop6MonoBackdrop,
  paintRop6TutorialOverlay, rop6TutorialVisibleTags, rop6DismissTutorialTap,
} from '../../../src/packs/rop6/render/play-overlay.js';
import { optionOps } from '../../../src/packs/rop6/render/options-paint.js';
import { ROP6_MENU_REACH } from '../../../src/packs/rop6/ui/menus.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const GAMEUI = path.join(ASSETS6, 'blobs', 'gameui.png');
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin'))));
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(GAMEUI, `1_${n}.bin`)));
const formRec = (n) => ({ st: 'ready', bytes: blob(n), form: parseRoP6Form(blob(n), { formIndex: n }) });
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SURFACE = { width: 1280, height: 768 };

function memStorage() {
  const store = new Map();
  return { setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
async function makeLoop(storage = memStorage()) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const slm = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
  const f = slm.fileOf(1);
  const lf = loop.loadFieldBytes(new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/')))), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
}

function makeIngameRig(playOverrides = {}) {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const deps = {
    hostState,
    rop6HostState: hostState,
    canvas,
    boot: { tables: TABLES, gameSwitch: {} },
    assetsHost: { infoBytes: INFO },
    play: {
      saveOpt: () => {},
      surfaceDeps: () => ({ tables: TABLES, option9: [1, 1, 0, 1, 50, 60, 100, 0, 0], infoBytes: INFO, formBytes: blob(21) }),
      ...playOverrides,
    },
    rop6FetchForm: (n) => formRec(n),
    rop6CeFeedSlmNames: () => {},
    rop6CeMissionLocationText: () => '',
    rop6PopupMountReady: () => false,
    rop6AttachCostumeCatalog: () => {},
    rop6CouponNetEnsure: () => null,
  };
  return { c: createRop6IngameMenusHost(deps), hostState, canvas };
}

function recordingCtx(events) {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    save() { events.push(['save']); }, restore() { events.push(['restore']); },
    setTransform(...a) { events.push(['transform', ...a]); },
    beginPath() { events.push(['beginPath']); },
    rect(...a) { events.push(['rect', ...a]); },
    clip() { events.push(['clip']); },
    fillRect(...a) { events.push(['fillRect', this.fillStyle, ...a]); },
    strokeRect(...a) { events.push(['strokeRect', ...a]); },
    drawImage(...a) { events.push(['drawImage', a[1], a[2], a[3], a[4]]); },
  };
}

function fakeOverlayHost(events, fetchMap = {}, canvasSize = { width: 1280, height: 768 }) {
  return {
    ctx2d: recordingCtx(events),
    canvas: { ...canvasSize },
    fetchForm: (n) => fetchMap[n] ?? formRec(n),
    infoBytes: () => INFO,
    tables: () => TABLES,
    blitSteady: (slots, state, rect) => { events.push(['blitSteady', slots, state, rect]); return 'ready'; },
    ensureImage: (set, img) => { events.push(['ensureImage', set, img]); return { st: 'ready', im: { w: 20, h: 20, rgba: new Uint8Array(1600) } }; },
    ensureSprite: () => ({ st: 'loading' }),
    paintCtx: function () { return this.ctx2d; },
    fontReady: () => false,
    drawText: (d) => { events.push(['drawText', d.text]); return { glyphs: 1, box: null, text: d.text }; },
    fallbackText: (t, x, y) => { events.push(['fallbackText', t, x, y]); },
    images: new Map(),
    imageSetOfSprite: () => 7,
    spriteSetsToParsed: () => new Map(),
  };
}

function spriteParsed(datas) {
  return {
    header: { imageSetNo: 7 },
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
    spriteDatas: datas,
    links: [],
  };
}
const oneCut = { cuts: [{ frame: 0, dx: 0, dy: 0, link: 0, duration: 0 }] };

function spriteHost(events, parsedBySet) {
  const host = fakeOverlayHost(events);
  host.images = new Map([['7/0', { st: 'ready', im: { w: 20, h: 20, rgba: new Uint8Array(1600) } }]]);
  host.ensureSprite = (set) => {
    events.push(['ensureSprite', set]);
    const p = parsedBySet[set];
    return p ? { st: 'ready', parsed: p } : { st: 'loading' };
  };
  host.ensureImage = () => ({ st: 'ready', im: { w: 20, h: 20, rgba: new Uint8Array(1600) } });
  host.spriteSetsToParsed = () => new Map(Object.entries(parsedBySet).map(([s, p]) => [Number(s), p]));
  return host;
}

// ---------------------------------------------------------------------------
// P0-03: rop6VpfModeBlitAt honours finite planned (x, y); adj origin fallback.
// ---------------------------------------------------------------------------

test('P0-03: rop6VpfModeBlitAt keeps finite planned origins and falls back to adj', () => {
  const { c } = makeIngameRig();
  const mf = c.rop6VpfModeForm(3); // row 3 -> form 21 (CollectionMenu)
  assert.ok(mf && mf.kindByOff instanceof Map, 'mode form carries the kind index');
  assert.deepEqual(c.rop6VpfModeBlitAt(mf, 5204, 111, 222), { x: 111, y: 222 }, 'finite planned (x, y) wins over the adj origin');
  const adj = mf.adj.get(5204);
  const adjOrigin = { x: adj.x, y: adj.y, w: adj.w, h: adj.h };
  assert.deepEqual(c.rop6VpfModeBlitAt(mf, 5204, NaN, 222), adjOrigin, 'NaN x falls back to the anchored origin rect');
  assert.deepEqual(c.rop6VpfModeBlitAt(mf, 5204, undefined, Infinity), adjOrigin, 'non-finite falls back to the anchored origin rect');
  assert.deepEqual(c.rop6VpfModeBlitAt(mf, 999999, NaN, NaN), { x: 0, y: 0 }, 'unknown offset falls back to (0, 0)');
});

// ---------------------------------------------------------------------------
// P0-04: Collection native mode blobs, bottom band, Kind-3 scrollbar caps.
// ---------------------------------------------------------------------------

function collectionFakeScreen(key, pitch) {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: i, pos: i, unlocked: true, achieved: true, isNew: i === 0,
    name: `항목 ${i + 1}`, desc: '설명', hint: '', hasHint: false,
    cur: 1, next: 2, points: 100, grade: 1, claimable: false,
  }));
  const mode = {
    idx: key === 'trophy' ? 0 : key === 'ending' ? 1 : 2,
    key, catCount: 3,
    subs: [{ sub: 0, cat: 0, name: '탭', rows }],
    rateText: '수집율 10% (1/10)', pitch, base: { x: 377, y: 86, w: 903, h: 622 },
  };
  return {
    mode: () => mode,
    subtab: () => ({ sub: 0, cat: 0, rows }),
    window: () => ({ first: 0, last: 3, y0: 0, scroll: 0, max: 1000, count: 10 }),
    rowRect: (i) => ({ x: 377, y: 86 + i * pitch, w: 903, h: pitch }),
    state: { sub: 0, playing: null, markShown: false, artOpen: null },
    model: { totalRateText: '전체 수집율 10% (1/10)', modes: [], newCounts: [3, 0, 12, 0] },
  };
}

test('P0-04: Collection plan emits native mode/bottom/scrollbar blobs with Kind-3 caps at state 0', () => {
  const trophy = planRoP6CollectionPaint(collectionFakeScreen('trophy', 224));
  const blobs = trophy.ops.filter((o) => o.t === 'blob');
  assert.deepEqual(
    blobs.filter((o) => /^mode\d/.test(o.name)).map((o) => [o.name, o.off]),
    [['mode0Act', 5252], ['mode1NoAct', 5336], ['mode2NoAct', 5468], ['mode3NoAct', 5600]],
    'trophy active: native mode0Act/mode1..3NoAct blobs',
  );
  const bottom = blobs.find((o) => o.name === 'bottomBg');
  assert.deepEqual([bottom?.off, bottom?.x, bottom?.y], [5816, -2, 707], 'bottomBg blob 5816');
  const sbar = blobs.filter((o) => /^sbar/.test(o.name));
  assert.deepEqual(sbar.map((o) => [o.name, o.off, o.state]), [['sbarUpper', 3116, 0], ['sbarLower', 3212, 0]], 'trophy Kind-3 caps at state 0');
  const thumb = trophy.ops.find((o) => o.area === 'scrollbar-thumb');
  // Native collection_main: the thumb is centred 16px wide inside the
  // (1230,140,34,532) body panel -> x=1239, w=16.
  assert.ok(thumb && thumb.x === 1239 && thumb.w === 16 && thumb.h > 0, 'scrollbar thumb rect on the anchored track');
  const tabNew = blobs.find((o) => o.name === 'tab0New');
  assert.deepEqual([tabNew?.x, tabNew?.y], [438, -20], 'subtab new-mark lands on the anchored visual tab (tab v === sub v)');
  const countBgs = blobs.filter((o) => /^count-.+-bg$/.test(o.name));
  assert.deepEqual(
    countBgs.map((o) => [o.name, o.off, o.state]),
    [['count-trophy-bg', 6424, 0], ['count-artwork-bg', 7176, 0]],
    'unread count s=78 pill blobs match digit length (1-digit trophy, 2-digit artwork)',
  );
  const counts = trophy.ops.filter((o) => o.t === 'text' && String(o.area).startsWith('count-'));
  assert.deepEqual(counts.map((o) => [o.area, o.str]), [['count-trophy', '3'], ['count-artwork', '12']], 'unread count single texts');
  assert.deepEqual(
    trophy.ops.filter((o) => /^modeTab\d+-label$/.test(o.area || '')),
    [],
    'native mode blobs carry baked labels; no modeTab*-label text overlays',
  );
  // Ending / artwork scrollbar twins share the Kind-3 state-0 rule.
  const ending = planRoP6CollectionPaint(collectionFakeScreen('ending', 203));
  assert.deepEqual(
    ending.ops.filter((o) => /^sbar/.test(o.name || '')).map((o) => [o.off, o.state]),
    [[4020, 0], [4116, 0]],
    'ending caps 4020/4116 at state 0',
  );
  const artwork = planRoP6CollectionPaint(collectionFakeScreen('artwork', 150));
  assert.deepEqual(
    artwork.ops.filter((o) => /^sbar/.test(o.name || '')).map((o) => [o.off, o.state]),
    [[5044, 0], [5140, 0]],
    'artwork caps 5044/5140 at state 0',
  );
  // The executor forwards state 0 to the host blit for the caps.
  const blitted = [];
  const res = paintRoP6CollectionPlan(trophy, {
    text: () => {}, artwork: () => {}, fillRect: () => {},
    blitBlob: (off, x, y, o) => blitted.push([off, o?.state]),
  }, { blob: () => ({}), artwork: () => ({ w: 1, h: 1 }) });
  assert.ok(res.painted.blob > 0);
  assert.ok(blitted.some(([off, st]) => off === 3116 && st === 0), 'sbarUpper executes at state 0');
  assert.ok(blitted.some(([off, st]) => off === 3212 && st === 0), 'sbarLower executes at state 0');
});

test('P0-04: Pause/Hub Form 21 Kind-3 caps resolve {set:96} single slots, never skipped at state 1', () => {
  const { c } = makeIngameRig();
  const mf = c.rop6VpfModeForm(3);
  assert.deepEqual(c.rop6VpfModeSlots(mf, 3116), [{ set: 96, data: 0 }], 'upper cap is the single Kind-3 pair');
  assert.deepEqual(c.rop6VpfModeSlots(mf, 3212), [{ set: 96, data: 2 }], 'lower cap is the single Kind-3 pair');
  assert.equal(c.rop6VpfModeSlotState(c.rop6VpfModeSlots(mf, 3116), { state: 1 }), 0, 'length-1 slots force state 0');
  assert.equal(c.rop6VpfModeSlotState(c.rop6VpfModeSlots(mf, 5204), { state: 2 }), 2, 'SpriteGroup slots keep the plan state');
  assert.equal(c.rop6VpfModeSlotState(null, undefined), 1, 'missing slots keep the steady default');
  // Hub lane (play-overlay plan context): same resolution through blitSteady.
  const events = [];
  const host = fakeOverlayHost(events);
  const deps = {
    drawHubBackdrop: () => events.push(['backdrop']),
    artHost: () => host,
    tick: 0,
  };
  paintRop6HubSubscreen({ kind: 'collection', screen: collectionFakeScreen('trophy', 224) }, deps);
  const sbarBlits = events.filter((e) => e[0] === 'blitSteady' && e[3]?.x === 1230);
  assert.deepEqual(sbarBlits.map((b) => [b[1], b[2]]), [[[{ set: 96, data: 0 }], 0], [[{ set: 96, data: 2 }], 0]], 'hub sbar caps blit at state 0');
  const tabNew = events.find((e) => e[0] === 'blitSteady' && e[3]?.x === 438 && e[3]?.y === -20);
  assert.ok(tabNew, 'hub tab new-mark rides the anchored rect (438, -20)');
});

// ---------------------------------------------------------------------------
// P0-05: passface geometry/modelIdx, HUD rest expression, pure HUD DTO.
// ---------------------------------------------------------------------------

test('P0-05: invenPassFaceOp anchors on the _sgPassBack card with the SET_13 modelIdx', () => {
  const s13 = TABLES.sheets.SET_13;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + 3 * s13.stride, s13.stride);
  const modelIdx = dv.getInt16(6, true);
  const faceSet = dv.getUint16(8, true);
  const st = {
    mount: { frames: {} }, visible: [], rows: [], ani: { state: 2 }, fade: 0,
    sel: { a47c: -1, a47d: -1, a481: -1 }, passCount: 1, passChars: [3], passNames: ['여울'],
    tables: TABLES, detail: null, origin: { x: 0, y: 0 },
  };
  const cells = {
    _pnlPassName0: { x: 0, y: 100, w: 80, h: 24 },
    _pnlChrBot0: { x: 120, y: 420, w: 100, h: 100 },
    _sgPassBack0: { x: 100, y: 200, w: 160, h: 220 },
    _pnlPassDraw: { x: 0, y: 60, w: 200, h: 300 },
  };
  const face = invenPaintOps(st, cells, st.origin).find((o) => o.t === 'passface');
  assert.ok(face, 'passface op planned');
  assert.deepEqual([face.x, face.y], [100 + 80, 200 + 110], 'op origin is the card centre column, inside the card');
  assert.deepEqual(face.cardRect, { x: 100, y: 200, w: 160, h: 220 }, 'op carries the _sgPassBack card rect');
  assert.equal(face.anchorX, 120, 'op keeps the _pnlChrBot anchor');
  assert.equal(face.bottomY, 420);
  assert.equal(face.modelIdx, modelIdx, 'modelIdx is SET_13 s16@+6 for the pass char');
  assert.deepEqual([face.set, face.data, face.art], [faceSet, 0, 'staged']);
});

test('P0-05: rop6PaintHudArt blits the rest expression (data 0), never st.mot', () => {
  const mount = mountRoP6Hud(parseRoP6Form(blob(0), { formIndex: 0 }), blob(0), INFO);
  const st = showRoP6Hud({
    mount, gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 5,
    talkScript: -1, backFlag: -1, passChar: 3, passName: '여울', mot: 4, tables: TABLES,
  });
  // The staged set only holds data 0: a mot-keyed lookup (data 4) could not paint.
  const events = [];
  const host = spriteHost(events, { 279: spriteParsed([oneCut]) });
  const res = rop6PaintHudArt(host, { st, tick: 0 });
  assert.ok(events.some((e) => e[0] === 'ensureSprite' && e[1] === 279), 'passface set resolved');
  // Frames ride the settled host blit (mock blitSteady reports ready):
  // every planned op lands — the passface among them at rest data 0.
  assert.equal(res.drawn, res.total, 'all planned ops landed via the ready mock host');
  assert.equal(res.total, 6, 'the 5 visible frames + the passface');
  assert.ok(events.some((e) => e[0] === 'drawImage'), 'passface pixels drawn');
});

test('P0-05: rop6PaintInvenArt clips and centres the staged passface on its card', () => {
  const mount = mountRoP6Inven(parseRoP6Form(blob(13), { formIndex: 13 }), blob(13), INFO);
  const st = showRoP6Inven({
    mount, tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1],
    passCount: 1, passChars: [3, -1], passNames: ['여울', null],
  });
  const card = mount.cells._sgPassBack0;
  const events = [];
  const host = spriteHost(events, { 279: spriteParsed([oneCut]) });
  rop6PaintInvenArt(host, { st, detail: null, tick: 0 });
  assert.ok(
    events.some((e) => e[0] === 'rect' && e[1] === card.x && e[2] === card.y && e[3] === card.w && e[4] === card.h),
    'clip rect is the _sgPassBack0 card',
  );
  const wantX = card.x + Math.trunc((card.w - 20) / 2);
  const wantY = card.y + Math.trunc((card.h - 20) / 2);
  assert.ok(
    events.some((e) => e[0] === 'drawImage' && e[1] === wantX && e[2] === wantY),
    'passface draws centred on the card (20x20 part)',
  );
});

test('P0-05: loop.hudInputs() is the pure 8-key DTO; showRoP6Hud still receives host tables', async () => {
  const loop = await makeLoop();
  const inputs = loop.hudInputs();
  assert.deepEqual(
    Object.keys(inputs).sort(),
    ['armedItem', 'armedSlot', 'backFlag', 'gotCount', 'passChar', 'passName', 'talkScript', 'useArmed'],
    'exactly the 8 DTO keys, no tables pool',
  );
  assert.equal('tables' in inputs, false);
  const { c } = makeIngameRig({ hudInputs: () => loop.hudInputs(), menuState: () => loop.menuState() });
  const st = c.rop6PpHudShow();
  assert.ok(st && !st.refusal, 'host HUD show resolves');
  assert.equal(st.tables, TABLES, 'showRoP6Hud receives tables injected at the host call site');
  assert.match(readSrc('src/packs/rop6/host/play-session.js'), /tables: c\.boot\?\.\btables \?\? null/u, 'play-session HUD site injects tables directly');
});

// ---------------------------------------------------------------------------
// P0-06: form-tree visibility/drawpage/required sets, prefetch, hub lanes.
// ---------------------------------------------------------------------------

function syntheticLeaf(offset, extra = {}) {
  return {
    offset, kind: 3, kindName: 'Sprite', idWord: ROP6_ID_SELF_HIT,
    x: 0, y: 0, w: 100, h: 100, runtimeX: 0, runtimeY: 0, runtimeW: 100, runtimeH: 100,
    children: [], tail: { spriteSetId: 1, spriteIndex: 0 }, ...extra,
  };
}
function syntheticContainer(offset, children, idWord) {
  return {
    offset, kind: 9, kindName: 'Panel', idWord,
    x: 0, y: 0, w: 300, h: 300, runtimeX: 0, runtimeY: 0, runtimeW: 300, runtimeH: 300,
    tail: { count: children.length }, children,
  };
}
function syntheticForm(children) {
  return { formId: 90, header: { idWord: 0, x: 0, y: 0, w: 1280, h: 768 }, children, regOrder: children };
}
const TREE_SURFACE = { width: 1280, height: 768 };

test('P0-06: form-tree ancestor ownHidden wins, drawPage collects one page, required sets include 0 and Kind-3', async () => {
  const hiddenTree = createRop6FormTree(
    syntheticForm([syntheticContainer(500, [syntheticLeaf(10, { tail: { spriteSetId: 77, spriteIndex: 2 } })], ROP6_ID_HIDDEN)]),
    { surface: TREE_SURFACE },
  );
  assert.equal(hiddenTree.nodeByOffset(10)?.effectiveVisible, false, 'child of a hidden ancestor starts hidden');
  assert.equal(hiddenTree.setVisible(10, true), true);
  assert.equal(hiddenTree.nodeByOffset(10)?.effectiveVisible, false, 'ancestor ownHidden still wins over child visibleOverride:true');
  assert.deepEqual(hiddenTree.collectVisibleSprites(), [], 'hidden subtree collects nothing');

  const pageTree = createRop6FormTree(
    syntheticForm([syntheticContainer(500, [
      syntheticLeaf(10, { tail: { spriteSetId: 0, spriteIndex: 0 } }),
      syntheticLeaf(20, { x: 100, tail: { spriteSetId: 55, spriteIndex: 1 } }),
    ], ROP6_ID_DRAWPAGE)]),
    { surface: TREE_SURFACE },
  );
  assert.deepEqual(pageTree.collectVisibleSprites().map((o) => [o.offset, o.set]), [[10, 0]], 'only the active drawPage subtree collects');
  assert.ok(pageTree.requiredSpriteSets().includes(0), 'requiredSpriteSets includes set 0');
  assert.equal(pageTree.setDrawPage(500, 1), true);
  assert.deepEqual(pageTree.collectVisibleSprites().map((o) => [o.offset, o.set]), [[20, 55]], 'page switch collects the other page only');

  const gateCalls = [];
  const painter = createRop6TreePainter({
    prefetchGate: {
      prefetchForm: (key, sets) => { gateCalls.push([key, sets]); return Promise.resolve({ formKey: key, ready: true, loaded: sets, failed: [] }); },
    },
  });
  const kind3Form = syntheticForm([syntheticLeaf(10, { tail: { spriteSetId: 77, spriteIndex: 2 } })]);
  const pf = await painter.prefetchForm(kind3Form, { surface: TREE_SURFACE });
  assert.deepEqual(pf.loaded, ['77'], 'prefetchForm includes Kind-3-only sprite sets');
  assert.deepEqual(gateCalls, [['90', ['77']]]);
});

test('P0-06: Hub Character subscreen invokes the portrait hook and the ensureImage strip path', () => {
  const events = [];
  const host = fakeOverlayHost(events);
  let portraitCalls = 0;
  const screen = {
    mode: 1, charIndex: 0, roster: [{ idx: 0, name: '홍길동' }],
    infoList: () => ({ characterName: '홍길동', bio: 'bio', items: [{ unlocked: true, title: '기본 모자', detail: 'd' }] }),
    listing: (part) => ({ rows: [{ art: { set: 9000 + part, cut: 0 }, name: '기본 모자', state: 2 }], window: { start: 0, count: 1, stride: 162 } }),
  };
  const deps = {
    drawHubBackdrop: () => events.push(['backdrop']),
    artHost: () => host,
    paintCharacterPortrait: () => { portraitCalls += 1; },
    tick: 0,
  };
  const painted = paintRop6HubSubscreen({ kind: 'character', screen }, deps);
  assert.ok(painted > 0, 'character subscreen paints');
  assert.equal(portraitCalls, 1, 'paintCharacterPortrait invoked for Character');
  assert.ok(events.some((e) => e[0] === 'ensureImage' && e[1] === 9000), 'ensureImage strip path hit for costume strips');
  assert.ok(events.some((e) => e[0] === 'drawImage'), 'strip pixels drawn through the paint context');
});

// ---------------------------------------------------------------------------
// P0-07: tutorial step tags, steady cut, multi-page advance.
// ---------------------------------------------------------------------------

test('P0-07: tutorial visible tags select the active step corner tag', () => {
  assert.deepEqual(rop6TutorialVisibleTags({ shown: true, steps: [502, 3], step: 0 }), ['m_sgTouchTag3']);
  assert.deepEqual(rop6TutorialVisibleTags({ shown: true, steps: [502, 3, 503, 1], step: 1 }), ['m_sgTouchTag1']);
  assert.deepEqual(rop6TutorialVisibleTags({ shown: true }), ['m_sgTouchTag0', 'm_sgTouchTag1', 'm_sgTouchTag2', 'm_sgTouchTag3'], 'step-less snapshot keeps all four');
  assert.deepEqual(rop6TutorialVisibleTags({ shown: true, tags: [true, false, true, false] }), ['m_sgTouchTag0', 'm_sgTouchTag2'], 'explicit mask still wins');
});

test('P0-07: tutorial step art blits steady data 1 from the step set (not the tag index)', () => {
  const parsed = spriteParsed([null, oneCut]);
  const f36 = rop6CachedFormArt(formRec(35), INFO);
  const events = [];
  const host = spriteHost(events, { 502: parsed });
  const drawn = paintRop6TutorialOverlay(host, { shown: true, steps: [502, 3], step: 0 }, 0);
  assert.equal(drawn, 2, 'step art (data 1) plus the single corner tag');
  assert.ok(events.some((e) => e[0] === 'ensureSprite' && e[1] === 502), 'step set resolved');
  const tagBlit = events.find((e) => e[0] === 'blitSteady');
  assert.deepEqual(tagBlit?.[3], f36.byName.get('m_sgTouchTag3')?.rect, 'tag3 rect painted');
  const events2 = [];
  const host2 = spriteHost(events2, { 502: parsed });
  const drawn2 = paintRop6TutorialOverlay(host2, { shown: true, steps: [502, 3, 503, 1], step: 1 }, 0);
  assert.equal(drawn2, 1, 'page 1: set 503 is cold, only its tag paints');
  assert.ok(events2.some((e) => e[0] === 'ensureSprite' && e[1] === 503), 'page 1 resolves steps[1*2], not steps[0]');
});

test('P0-07: advanceTutorial pages one step per tap and dismisses on the last page', async () => {
  // Boot landing: the step-forward loop and dismiss fallthrough, source-pinned.
  const boot = readSrc('src/packs/rop6/host/boot.js');
  assert.match(boot, /if \(steps\[i \* 2\] >= 0\) totalPages \+= 1/u, 'pages counted over (set, tag) pairs');
  assert.match(boot, /sceneFx\.op240Tutorial\?\.shown && \(step \+ 1\) < totalPages/u, 'advance only below the last page');
  assert.match(boot, /sceneFx\.op240Tutorial = \{ \.\.\.sceneFx\.op240Tutorial, step \}/u, 'step increments in place');
  const calls = [];
  let step = 0;
  const fakePlay = {
    tutorialState: () => ({ shown: true, steps: [502, 3, 503, 1], step }),
    advanceTutorial: () => {
      calls.push('advance');
      if (step < 1) { step += 1; return { dismissed: false, advanced: true, step }; }
      return { dismissed: true, step };
    },
    dismissTutorial: () => { calls.push('dismiss'); return { dismissed: true }; },
  };
  assert.deepEqual(rop6DismissTutorialTap(fakePlay), { dismissed: false, advanced: true, step: 1 }, 'first tap advances 0 -> 1');
  assert.deepEqual(rop6DismissTutorialTap(fakePlay), { dismissed: true, step: 1 }, 'last-page tap dismisses through advanceTutorial');
  assert.deepEqual(calls, ['advance', 'advance'], 'dismissTutorial never called while advanceTutorial owns the tap');
  const loop = await makeLoop();
  assert.equal(typeof loop.advanceTutorial, 'function');
  assert.doesNotThrow(() => loop.advanceTutorial(), 'real loop advance with nothing shown is a clean no-op shape');
});

// ---------------------------------------------------------------------------
// P1-16 / P1-17: raw authored bytes vs anchored runtime rects.
// ---------------------------------------------------------------------------

test('P1-16: Collection tab marks keep raw 1_20.bin bytes; anchored copy matches the adjusted tree', () => {
  const form = parseRoP6Form(blob(20), { formIndex: 20 });
  const elements = rop6UiFormElements(blob(20), INFO, form);
  const byOff = new Map(elements.map((e) => [e.offset, e]));
  const adj = rop6AdjustFormTree(form, blob(20));
  for (const mark of ROP6_COLLECTION_TABMARKS) {
    const el = byOff.get(mark.off);
    assert.deepEqual([mark.x, mark.y, mark.w, mark.h], [el.rect.x, el.rect.y, el.rect.w, el.rect.h], `raw mark @${mark.off}`);
  }
  assert.deepEqual(ROP6_COLLECTION_TABMARKS.map((t) => t.x), [728, 573, 419, 265], 'raw blob order');
  for (const mark of ROP6_COLLECTION_TABMARKS_ANCHORED) {
    const a = adj.get(mark.off);
    assert.deepEqual([mark.x, mark.y, mark.w, mark.h], [a.x, a.y, a.w, a.h], `anchored mark @${mark.off}`);
  }
  assert.deepEqual(ROP6_COLLECTION_TABMARKS_ANCHORED.map((t) => t.x), [438, 593, 747, 901], 'anchored visual order');
  assert.equal(ROP6_COLLECTION_RECTS.sbar.x, 1230, 'scrollbar track x');
  assert.equal(ROP6_COLLECTION_CHROME.scrollbar.trophy.x, 1230);
});

test('P1-17: Mission members keep raw 1_17.bin bytes; anchored rects match the adjusted tree', () => {
  const form = parseRoP6Form(blob(17), { formIndex: 17 });
  const elements = rop6UiFormElements(blob(17), INFO, form);
  const byOff = new Map(elements.map((e) => [e.offset, e]));
  const adj = rop6AdjustFormTree(form, blob(17));
  assert.equal(ROP6_MISSION_MEMBERS.length, 28);
  for (const m of ROP6_MISSION_MEMBERS) {
    const el = byOff.get(m.off);
    assert.deepEqual([m.rect.x, m.rect.y, m.rect.w, m.rect.h], [el.rect.x, el.rect.y, el.rect.w, el.rect.h], `raw member ${m.name}`);
    const a = adj.get(m.off);
    const anchored = ROP6_MISSION_ANCHORED_RECTS[m.name];
    assert.ok(anchored, `anchored rect for ${m.name}`);
    assert.deepEqual([anchored.x, anchored.y, anchored.w, anchored.h], [a.x, a.y, a.w, a.h], `anchored member ${m.name}`);
  }
  assert.equal(ROP6_MISSION_ANCHORED_RECTS.m_pnlHintArea.x, 126);
  assert.equal(ROP6_MISSION_ANCHORED_RECTS.m_sgBaseHintClearMark.x, 1085);
  assert.equal(ROP6_MISSION_HINT_PARTS.clearMark.dx, 959, 'clearMark dx is anchored-relative (1085 - 126)');
  assert.deepEqual(rop6MissionHintRowRect(0, { first: 0, y0: 0 }), { x: 126, y: 384, w: 1154, h: 117 }, 'hint rows ride the anchored origin');
});

// ---------------------------------------------------------------------------
// P1-18: costume carousel slots.
// ---------------------------------------------------------------------------

test('P1-18: costume plan emits charSlot0..4 with Act/NoAct, per-slot name and rate, bottom-left charName', () => {
  const screen = {
    mode: 1, charIndex: 2,
    roster: [
      { idx: 0, name: '가영', rateText: '10%' },
      { idx: 1, name: '나영' },
      { idx: 2, name: '다영', rate: 55 },
      { idx: 3, name: '라영' },
      { idx: 4, name: '마영' },
    ],
    infoList: () => ({ characterName: '다영', bio: '바이오', items: [] }),
    listing: () => ({ rows: [], window: { start: 0, count: 0, stride: 162 } }),
  };
  const plan = planRoP6CostumePaint(screen);
  const slots = plan.ops.filter((o) => o.t === 'blob' && /^charSlot\d$/.test(o.name));
  assert.deepEqual(slots.map((o) => o.name), ['charSlot0', 'charSlot1', 'charSlot2', 'charSlot3', 'charSlot4']);
  assert.deepEqual(
    slots.map((o) => o.off),
    [ROP6_COSTUME_CHROME.charBtnNoAct, ROP6_COSTUME_CHROME.charBtnNoAct, ROP6_COSTUME_CHROME.charBtnAct, ROP6_COSTUME_CHROME.charBtnNoAct, ROP6_COSTUME_CHROME.charBtnNoAct],
    'charBtnAct for the selected char, charBtnNoAct otherwise',
  );
  const texts = new Map(plan.ops.filter((o) => o.t === 'text').map((o) => [o.area, o.str]));
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => texts.get(`charSlot${i}-name`)),
    ['가영', '나영', '다영', '라영', '마영'],
    'per-slot name strings',
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => texts.get(`charSlot${i}-rate`)),
    ['10%', '0%', '55%', '0%', '0%'],
    'per-slot completion rates',
  );
  assert.deepEqual({ ...ROP6_COSTUME_TEXT_AREAS.charName }, { x: 135, y: 696, w: 322, h: 32 });
  assert.equal(texts.get('charName'), '다영');
  // Selected slot (slot 2 here) rides the bright charBtnAct sprite: dark
  // charcoal ink, and a widened rate box so "100%" stays on one line.
  const byArea = new Map(plan.ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  assert.equal(byArea.get('charSlot2-name').color, 0xff222a33, 'selected name uses dark ink on charBtnAct');
  assert.equal(byArea.get('charSlot2-rate').color, 0xff222a33, 'selected rate uses dark ink on charBtnAct');
  assert.ok(byArea.get('charSlot2-rate').w >= 100, 'selected rate box is wide enough for "100%"');
  assert.equal(byArea.get('charSlot1-name').color, ROP6_COSTUME_TEXT_STYLE.name, 'unselected name keeps the style ink');
  assert.equal(byArea.get('charSlot1-rate').color, ROP6_COSTUME_TEXT_STYLE.rate, 'unselected rate keeps the style ink');
  // Same checks with slot 0 selected (charSlot0-name / charSlot0-rate).
  const slot0Plan = planRoP6CostumePaint({ ...screen, charIndex: 0 });
  const slot0ByArea = new Map(slot0Plan.ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  assert.equal(slot0ByArea.get('charSlot0-name').color, 0xff222a33, 'charSlot0-name dark ink when selected');
  assert.equal(slot0ByArea.get('charSlot0-rate').color, 0xff222a33, 'charSlot0-rate dark ink when selected');
  assert.ok(slot0ByArea.get('charSlot0-rate').w >= 100, 'charSlot0-rate.w >= 100 prevents wrapping "100%"');
  assert.equal(slot0ByArea.get('charSlot1-name').color, ROP6_COSTUME_TEXT_STYLE.name, 'unselected slot1 name keeps style ink');
  assert.equal(slot0ByArea.get('charSlot1-rate').color, ROP6_COSTUME_TEXT_STYLE.rate, 'unselected slot1 rate keeps style ink');
  // Long multi-sentence bio shortens to its first sentence (<= 32 chars);
  // a short bio stays verbatim.
  const longPlan = planRoP6CostumePaint({
    ...screen,
    infoList: () => ({ characterName: '다영', bio: '서울역의 형사였습니다. 그는 오랫동안 사건을 맡아 왔으며 여러 임무를 수행했습니다. 추가 문장입니다.', items: [] }),
  });
  const longBio = longPlan.ops.find((o) => o.area === 'charBio');
  assert.ok(longBio && longBio.str.length <= 32, `long charBio shortened to <= 32 chars (got ${longBio?.str})`);
  assert.equal(longBio.str, '서울역의 형사였습니다.', 'long charBio ends at the first sentence');
  const shortPlan = planRoP6CostumePaint({
    ...screen,
    infoList: () => ({ characterName: '다영', bio: '서울역의 형사', items: [] }),
  });
  const shortBio = shortPlan.ops.find((o) => o.area === 'charBio');
  assert.equal(shortBio.str, '서울역의 형사', 'short charBio stays verbatim');
});

// ---------------------------------------------------------------------------
// P1-19: TalkExtra extra sprites paint after banner/pop ops.
// ---------------------------------------------------------------------------

test('P1-19: TalkExtra overlays blit extraSprites after the marker ops (paint order)', () => {
  const bannerEvents = [];
  const bannerHost = fakeOverlayHost(bannerEvents);
  rop6PaintTalkExtraOverlay(bannerHost, {
    formIdx: 5, tick: 0,
    ops: [
      { t: 'marker', label: '_sgMissionBack x', x: 0, y: 0, w: 100, h: 50 },
      { t: 'text', str: '목표', x: 10, y: 10, maxW: 100, align: 0x11, color: 0xffffffff, alpha: 100, slot: 0 },
    ],
    extraSprites: [{ name: '_sprMissionComp' }],
  });
  const bannerKinds = bannerEvents.filter((e) => ['blitSteady', 'drawText'].includes(e[0])).map((e) => e[0]);
  assert.deepEqual(bannerKinds, ['blitSteady', 'blitSteady', 'drawText'], 'marker, then _sprMissionComp, then text');
  const comp = bannerEvents.filter((e) => e[0] === 'blitSteady')[1];
  assert.deepEqual(comp[1], [{ set: 16, data: 3 }], '_sprMissionComp resolves its Kind-3 slot');

  const popEvents = [];
  const popHost = fakeOverlayHost(popEvents);
  rop6PaintTalkExtraOverlay(popHost, {
    formIdx: 14, tick: 0,
    ops: [{ t: 'marker', label: '_sgItemBack x', x: 0, y: 0, w: 100, h: 50 }],
    extraSprites: [{ name: '_sgNew' }, { name: '_sgUpStr' }],
  });
  const popBlits = popEvents.filter((e) => e[0] === 'blitSteady');
  assert.equal(popBlits.length, 3, 'marker plus both extra sprites painted');
  const f15 = rop6CachedFormArt(formRec(14), INFO);
  assert.deepEqual(popBlits[1][3], f15.byName.get('_sgNew')?.rect, '_sgNew rides its anchored rect, after the marker');
  assert.deepEqual(popBlits[2][3], f15.byName.get('_sgUpStr')?.rect, '_sgUpStr paints last');
});

// ---------------------------------------------------------------------------
// P1-20: Form 37 coupon open (tools-transfer) + anchored paint.
// ---------------------------------------------------------------------------

function makeToolsRig() {
  const canvas = { dataset: {} };
  const fakeNet = {
    sd: {
      point: 12345, couponCount: 7, loggedIn: true,
      recommend: { referrer_code: 'MYCODE42', referree_reward_done: 1 },
    },
    referralSubmit: () => ({ result: 0 }),
  };
  const h = createRop6ToolsHost({
    canvas,
    getPlay: () => ({ net: fakeNet, gameSwitch: () => ({ netServer: 'local' }) }),
    getInfoBytes: () => INFO,
    getTables: () => TABLES,
    tables: TABLES,
    mountRecommend: mountRoP6Recommend,
    rop6FetchForm: (n) => formRec(n),
    robustHost: { storage: { handle: () => ({ getItem: () => null, setItem: () => {} }), state: () => ({}) } },
    createTransfer: () => ({}),
    pickFile: () => null,
    latchGuestStop: () => {},
    refusalOf: (e) => String(e?.message ?? e),
  });
  return { h, canvas };
}

test('P1-20: tools-transfer opens Form 37 with SET_07[167..173] strings and cash/coupon/myCode meta', () => {
  const { h } = makeToolsRig();
  assert.deepEqual(h.recommendOpen(), { opened: 'recommend' });
  const screen = h.couponScreen;
  assert.equal(screen.kind, 'recommend');
  const want = [167, 168, 169, 170, 171, 172, 173].map((r) => getRoP6Text(TABLES, getRoP6Cell(TABLES, 7, r, 0)));
  assert.deepEqual(
    [screen.strings[0], screen.strings[1], screen.strings[2], screen.strings[4]],
    [want[0], want[1], want[2], want[4]],
    'strings[0,1,2,4] match SET_07[167,168,169,171] verbatim',
  );
  // Rows 170/172/173 are C printf templates: %d (and %% in 172) format from
  // meta (defaults rewardPoint 100, referLimit 5, referCount 0, remain 5).
  assert.ok(screen.strings[3].includes('100포인트'), `strings[3] formats reward %d (got ${screen.strings[3]})`);
  assert.ok(screen.strings[5].includes('50% 할인권'), `strings[5] formats %% (got ${screen.strings[5]})`);
  assert.ok(screen.strings[5].includes('5명'), `strings[5] formats remain %d (got ${screen.strings[5]})`);
  assert.ok(screen.strings[6].includes('0/5'), `strings[6] formats count/limit %d/%d (got ${screen.strings[6]})`);
  for (let i = 0; i <= 6; i += 1) {
    assert.ok(!screen.strings[i].includes('%d'), `strings[${i}] carries no raw %d`);
    assert.ok(!screen.strings[i].includes('%%'), `strings[${i}] carries no raw %%`);
  }
  assert.equal(screen.strings.reward, screen.strings[3], 'reward alias reflects formatted strings[3]');
  assert.equal(screen.strings.rewardText, screen.strings[3], 'rewardText alias reflects formatted strings[3]');
  assert.equal(screen.strings.recommendedRewardText, screen.strings[3], 'recommendedRewardText alias reflects formatted strings[3]');
  assert.equal(screen.strings.toReward, screen.strings[5], 'toReward alias reflects formatted strings[5]');
  assert.equal(screen.strings.couponProgress, screen.strings[5], 'couponProgress alias reflects formatted strings[5]');
  assert.equal(screen.strings.recommendingRewardText, screen.strings[5], 'recommendingRewardText alias reflects formatted strings[5]');
  assert.equal(screen.strings.recommendingRewordText, screen.strings[5], 'recommendingRewordText alias reflects formatted strings[5]');
  assert.equal(screen.strings.countGuide, screen.strings[6], 'countGuide alias reflects formatted strings[6]');
  assert.equal(screen.strings.countLabel, screen.strings[6], 'countLabel alias reflects formatted strings[6]');
  assert.equal(screen.strings.bottomGuide, screen.strings[6], 'bottomGuide alias reflects formatted strings[6]');
  assert.equal(screen.strings.bottomNoticeText, screen.strings[6], 'bottomNoticeText alias reflects formatted strings[6]');
  assert.equal(screen.strings.noticeText, screen.strings[6], 'noticeText alias reflects formatted strings[6]');
  assert.equal(screen.strings.title, want[0]);
  assert.equal(screen.cashPoint, 12345);
  assert.equal(screen.couponCount, 7);
  assert.equal(screen.myCode, 'MYCODE42');
  assert.equal(screen.alreadyRecommended, true, 'referree_reward_done=1 marks the recommend done');
  assert.equal(screen.strings.cashPoint, '12345');
  assert.equal(screen.strings.couponCount, '7');
  assert.equal(screen.strings.recommendingID, 'MYCODE42');
});

test('P1-20: rop6PaintCouponArt paints anchored Form 37 sprites, the already-recommended mark, and panel texts', () => {
  const { h } = makeToolsRig();
  h.recommendOpen();
  const events = [];
  const host = fakeOverlayHost(events);
  const drawn = [];
  host.fontReady = () => true;
  host.drawText = (d) => { drawn.push(d); events.push(['drawText', d.text, d.fill]); return { glyphs: 1, box: null, text: d.text }; };
  rop6PaintCouponArt(host, { screen: h.couponScreen, tick: 0 });
  const blits = events.filter((e) => e[0] === 'blitSteady');
  assert.ok(blits.length >= 12, 'anchored Form 37 skin/buttons/icons painted');
  const f37 = rop6CachedFormArt(formRec(36), INFO);
  const markRect = f37.byName.get('m_sgAlreadyRecommended_Mark')?.rect;
  assert.ok(
    blits.some((b) => b[3]?.x === markRect.x && b[3]?.y === markRect.y),
    'm_sgAlreadyRecommended_Mark painted at its anchored rect when alreadyRecommended',
  );
  const texts = events.filter((e) => e[0] === 'drawText' || e[0] === 'fallbackText').map((e) => e[1]);
  assert.ok(texts.includes('12345'), 'cash panel text rendered');
  assert.ok(texts.includes('7'), 'coupon panel text rendered');
  assert.ok(texts.includes('MYCODE42'), 'my-code panel text rendered');
  assert.ok(texts.includes(getRoP6Text(TABLES, getRoP6Cell(TABLES, 7, 167, 0))), 'title panel text rendered from SET_07[167]');
  // Cream paper body panels paint in high-contrast dark ink; dark
  // header/footer/counter panels keep the crisp light ink.
  const fillOf = (text) => drawn.find((d) => d.text === text)?.fill;
  const s = h.couponScreen.strings;
  assert.equal(fillOf(s[1]), 0xff38332c, 'm_pnlRecommendedTitle uses dark ink on cream paper');
  assert.equal(fillOf(s[3]), 0xff38332c, 'm_pnlRecommended_RewardText uses dark ink on cream paper');
  assert.equal(fillOf(s[4]), 0xff38332c, 'm_pnlRecommendingTitle uses dark ink on cream paper');
  assert.equal(fillOf(s[5]), 0xff38332c, 'm_pnlRecommending_RewordText uses dark ink on cream paper');
  assert.equal(fillOf(s[0]), 0xfff2f4f8, 'm_pnlTitleTextArea uses light ink on dark header');
  assert.equal(fillOf(s[6]), 0xfff2f4f8, 'm_pnlBottomNoticeText uses light ink on dark footer');
  assert.equal(fillOf('12345'), 0xfff2f4f8, 'cash counter uses light ink on dark chip');
  // CSS fallback lane honours the same per-panel ink.
  const fbEvents = [];
  const fbHost = fakeOverlayHost(fbEvents);
  const fbDrawn = [];
  fbHost.fallbackText = (text, x, y, size, cssFill) => { fbDrawn.push({ text, cssFill }); fbEvents.push(['fallbackText', text, x, y]); };
  rop6PaintCouponArt(fbHost, { screen: h.couponScreen, tick: 0 });
  const cssOf = (text) => fbDrawn.find((d) => d.text === text)?.cssFill;
  assert.equal(cssOf(s[1]), '#38332c', 'fallback RecommendedTitle uses dark CSS ink');
  assert.equal(cssOf(s[3]), '#38332c', 'fallback Recommended_RewardText uses dark CSS ink');
  assert.equal(cssOf(s[5]), '#38332c', 'fallback Recommending_RewordText uses dark CSS ink');
  assert.equal(cssOf(s[0]), '#f2f4f8', 'fallback title uses light CSS ink');
});

// ---------------------------------------------------------------------------
// P1-21: option text widths, standalone wiring, skip overlays.
// ---------------------------------------------------------------------------

const OPTION_STRINGS = Object.freeze({
  tab: ['게임', '사운드', '네트워크', '계정'],
  gameTitle: ['진동', '게임알림', '화면표시'],
  gameLabels: [['없음', '있음'], ['수신거부', '수신'], ['5:3', '화면맞춤']],
  soundTitle: ['배경음크기', '효과음크기', '음성크기'],
  soundZero: 'OFF',
  accountTitle: ['ID', '메일', '비밀번호', '비밀번호 확인'],
  defaultGame: '기본값',
  defaultSound: '기본값',
  exit: '나가기',
});

function assertTextWidthsFinite(ops, label) {
  const texts = ops.filter((o) => o.t === 'text');
  assert.ok(texts.length > 0, `${label} carries text ops`);
  for (const op of texts) {
    assert.ok(Number.isFinite(op.w) && op.w > 0, `${label} text ${op.area || op.str} has finite positive w (got ${op.w})`);
  }
}

test('P1-21: Form 22 optionOps text ops carry finite positive w on every tab and mode', () => {
  for (const mode of ['ingame', 'standalone']) {
    for (const tab of [0, 1, 2, 3]) {
      const ops = optionOps({ shot: { tab, mode, createArg: 0 }, strings: OPTION_STRINGS, view: { mode } });
      assertTextWidthsFinite(ops, `${mode} tab${tab}`);
    }
  }
});

test('P1-21: Pause and Hub standalone option wiring passes Form 22 bytes', () => {
  const { c } = makeIngameRig();
  const deps = c.rop6PpMenuRouterDeps();
  assert.deepEqual(deps.optionFormBytes, blob(21), 'Pause router deps carry Form 22 bytes (1_21.bin)');
  assert.equal(deps.infoBytes, INFO);
  const opened = c.rop6PpMenuOpenMode(4);
  assert.ok(opened && opened.driver === 'OptionMenu', 'mode 4 opens the OptionMenu driver');
  const scr = c.rop6HostState.ingame.menuMode.screen;
  const ops = typeof scr.paint === 'function'
    ? scr.paint({ mode: 'ingame' })
    : optionOps({ shot: scr.snapshot(), strings: OPTION_STRINGS, view: { mode: 'ingame' } });
  assertTextWidthsFinite(ops, 'pause option screen');
});

function makeHubRig() {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const play = {
    surfaceDeps: () => ({ option9: [1, 1, 0, 1, 50, 60, 100, 0, 0] }),
    continueSave: () => null,
    mainmenuFeeds: () => ({ charNew: 0, collNew: 0, rate: { owned: 0, total: 0 }, summaryValid: false, characterValid: false, collectionValid: false }),
    saveOpt: () => {},
    closeIngameMenu: () => {},
  };
  const h = {
    hostState,
    canvas,
    boot: { tables: TABLES },
    assetsHost: { infoBytes: INFO, menuForms: null },
    gate: { isCurrent: () => true },
    token: 1,
    mode: 'mainmenu',
    play,
    ensurePlay: () => play,
    notify: () => {},
    vpfSpriteEnsure: () => {},
    vpfImageEnsure: () => {},
    robustHost: { storage: { handle: () => null } },
    overlays: {
      popupMountReady: () => true,
      popupOpen: () => ({ opened: true }),
      uiSound: () => {},
      uiSoundLinked: () => {},
      applyOptionIntent: () => {},
      applyFullView: () => {},
      ingTalentPopEnd: () => {},
    },
    rop6FetchForm: (n) => formRec(n),
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    refusalOf: (e) => String((e && e.message) || e),
    rop6FormWait: async () => {},
    rop6InfoEnsure: async () => {},
    recommendOpen: () => ({}),
    toolsHost: () => ({ couponScreen: { mount: { kind: 'recommend-mount' } } }),
  };
  return { hub: createRop6HubMenusHost(h), hostState, canvas };
}

test('P1-21: Hub standalone options open over Form 22 bytes with finite text widths', () => {
  const rig = makeHubRig();
  const opened = rig.hub.hubOpenScreen('options');
  assert.ok(opened && opened !== null, 'standalone options opened');
  assert.equal(rig.hostState.hub.screen.kind, 'options');
  assert.ok(rig.canvas.dataset.rop6MainmenuScreen.startsWith('options:'), 'hub dataset records the options open');
  const scr = rig.hostState.hub.screen.screen;
  const ops = typeof scr.paint === 'function'
    ? scr.paint({ mode: 'standalone' })
    : optionOps({ shot: scr.snapshot(), strings: OPTION_STRINGS, view: { mode: 'standalone' } });
  assertTextWidthsFinite(ops, 'hub standalone options');
});

test('P1-21: Form 40 skip overlay and Form 16 mono fallback draw the label under identity', () => {
  const events = [];
  const host = fakeOverlayHost(events, {}, { width: 2560, height: 1536 });
  host.fontReady = () => true; // font lane: identity transform wraps the label draw
  const ret = paintRop6SkipUiOverlay(host, 0);
  assert.equal(ret, 1, 'Form 40 skip overlay paints');
  const blit = events.find((e) => e[0] === 'blitSteady');
  assert.deepEqual(blit?.[3], { x: 1190, y: 729, w: 116, h: 49 }, '_sgSkipBut anchored rect');
  const labelAt = events.findIndex((e) => (e[0] === 'fallbackText' || e[0] === 'drawText') && e[1] === '건너뛰기');
  assert.ok(labelAt > 0, 'skip label drawn');
  assert.deepEqual(events[labelAt - 1], ['transform', 1, 0, 0, 1, 0, 0], 'identity transform immediately before the label draw');

  const monoEvents = [];
  const monoHost = fakeOverlayHost(monoEvents, { 15: { st: 'loading' } });
  paintRop6MonoBackdrop(monoHost, { win: 0 }, 0);
  const borrowed = monoEvents.find((e) => e[0] === 'blitSteady');
  assert.ok(borrowed, 'Form 7 _sgSkipBut borrowed while Form 16 is cold');
  assert.deepEqual(borrowed[1]?.[0]?.set, 18, 'borrowed skip slots carry set 18');
  assert.ok(monoEvents.some((e) => (e[0] === 'drawText' || e[0] === 'fallbackText') && e[1] === '건너뛰기'), 'mono skip label drawn');
});

// ---------------------------------------------------------------------------
// P1-22: narration warmup, episode track, shop SelFrame, menu reach.
// ---------------------------------------------------------------------------

test('P1-22: rop6NarrEnsure warms Form 7 before Form 16', () => {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const fetches = [];
  const h = {
    hostState, canvas, surface: { width: 1280, height: 768 }, boot: { tables: TABLES },
    assetsHost: { infoBytes: INFO }, design: { w: 1280, h: 768 }, rop6DpCss: { w: 1280, h: 768 },
    rop6FetchForm: (n) => { fetches.push(n); return formRec(n); },
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    toolsHost: () => ({}), vpfOpenedAt: {}, mode: 'play', tkRun: 0,
    play: { events: () => [], waits: () => [] },
  };
  const oh = createRop6OverlaysHost(h);
  assert.equal(oh.narrEnsure('본문', [], 0), true);
  assert.deepEqual(fetches.slice(0, 2), [6, 15], 'Form 7 (idx 6) warms with narration, then Form 16 (idx 15)');
  assert.ok(hostState.overlays.mono, 'mono window mounted');
  assert.equal(hostState.overlays.mono.mono.text, '본문');
});

test('Form 28 preserves the underlying canvas until an episode is selected', () => {
  const events = [];
  const host = spriteHost(events);
  rop6PaintEpisodeArt(host, {
    w: { model: { rows: [] }, selected: -1 },
    rows: [], sidePage: 0, tabs: [], counts: [0, 0, 0], hasContinue: false,
    scState: null, fadeAlpha: 100, tick: 45,
  });
  assert.ok(events.some((e) => e[0] === 'ensureSprite' && e[1] === 249), 'close button still paints');
  assert.ok(!events.some((e) => e[0] === 'fillRect' && e.slice(2).join(',') === '0,0,1280,768'),
    'the unselected form has no background of its own');
});

test('Form 28 restores the chapter background, names and synopsis after each list slide', () => {
  const { rows, count } = TABLES.sheets.SET_15;
  const model = roP6EpisodeRowsModel({ records: rows, count, textAt: (off) => getRoP6Text(TABLES, off), epiStateOf: () => 2 });
  assert.deepEqual(model.rows.slice(0, 6).map((r) => [r.titleSet, r.backgroundSet]),
    [[248, 542], [564, 543], [565, 544], [566, 545], [567, 546], [568, 547]]);
  const mode = createRoP6EpisodeModeMachine();
  const counts = [15, 0, 0];
  const events = [];
  const host = spriteHost(events, { 251: spriteParsed([oneCut, { cuts: [oneCut.cuts[0], oneCut.cuts[0]] }]) });
  host.fontReady = () => true;
  const paint = (tick) => {
    events.length = 0;
    const ready = rop6PaintEpisodeArt(host, {
      w: { model, selected: 0 }, rows: [], sidePage: 0, tabs: [], counts, hasContinue: true,
      scState: null, fadeAlpha: 100, tick, downTick: mode.state.downAppear ? tick : null, vis: mode.visibility(counts),
    });
    const full = events.findIndex((e) => e[0] === 'fillRect' && e.slice(2).join(',') === '0,0,1280,768');
    const bg = events.findIndex((e) => e[0] === 'ensureSprite' && e[1] === 542);
    assert.ok(full >= 0 && bg > full, 'clear even while the background sprite is loading');
    assert.ok(events.some((e) => e[0] === 'ensureSprite' && e[1] === 248), 'chapter title requested');
    assert.equal(events.some((e) => e[0] === 'drawText' && e[1] === model.rows[0].summary), !mode.state.listShown);
    return ready;
  };
  mode.init();
  assert.equal(paint(0), false, 'main Down is still appearing');
  assert.equal(paint(2), true, 'Down enters the steady state on the last cut');
  mode.downAppearEnd();
  mode.down(0, counts, 0);
  paint(3);
  assert.ok(events.some((e) => e[0] === 'transform' && e[6] === 527), 'list starts below the overview');
  while (mode.tick()?.slide !== undefined) { /* guest ticks */ }
  assert.ok(mode.back().close);
  mode.tick();
  paint(18);
  while (mode.tick()?.slide !== undefined) { /* guest ticks */ }
  assert.equal(mode.visibility(counts).overviewLive, true);
  assert.equal(paint(30), true);
});

test('Form 28 reads the selected episode’s live profile and collection switches', () => {
  let owned = false;
  const loop = {
    startEpisode: () => {}, getClearGoalState: () => 0, bigGoalIdx: () => -1, epiState: () => 2,
    collectionSw: () => ({ getExtra: (kind) => kind === 0 || owned ? 1 : 0 }),
    gameSwitch: () => ({ getSwitchCharProfile: () => owned ? 1 : 0 }),
  };
  const w = createRoP6EpisodeWiring({ tables: TABLES, loop, selected: 1 });
  const partial = w.model.rows[1];
  assert.deepEqual(partial.completion, { epi: 1, got: 14, total: 61, pct: 22 });
  assert.equal(partial.achievementText, '에피소드 달성도 22%');
  owned = true;
  assert.equal(w.selectEpisode(1).model.rows[1].completion.pct, 100);
});

test('Form 28 hidden Continue lets the overlapping edge reach New Game', () => {
  assert.equal(rop6EpisodeEntryHit(641, 420, true).entry, 'continue');
  assert.equal(rop6EpisodeEntryHit(641, 420, false).entry, 'new');
  assert.equal(rop6EpisodeEntryHit(641, 470, false), null);
});

test('P1-22: Episode Form 28 Kind-3 scrollbar skin track blits its single slot', () => {
  const events = [];
  const host = fakeOverlayHost(events);
  rop6PaintEpisodeArt(host, {
    w: null, rows: [], sidePage: 0, tabs: [], counts: {}, hasContinue: false,
    scState: { max: 100, value: 0, viewport: 400 }, fadeAlpha: 100, tick: 0,
  });
  const f28 = rop6CachedFormArt(formRec(27), INFO);
  const skin = f28.byName.get('m_sprMissionList_ScrollBar_Skin');
  assert.equal(skin?.kind, 3, 'scrollbar skin is a Kind-3 leaf');
  const track = events.find((e) => e[0] === 'blitSteady' && e[3]?.x === skin.rect.x && e[3]?.y === skin.rect.y);
  assert.ok(track, 'track blit landed on the anchored skin rect');
  assert.deepEqual(track[1], f28.slotsByName.get('m_sprMissionList_ScrollBar_Skin'), 'single Kind-3 slot list');
  assert.equal(track[2], 0, 'Kind-3 track blits at state 0');
});

test('P1-22: Shop Kind-3 SelFrame op carries uniform art/pixels like every shop sprite', () => {
  const shop = mountRoP6ShopMenu(blob(29), INFO, { tables: TABLES, cash: '0' });
  const art = { get: (set, frame) => (set === 333 && frame === 27 ? { pixels: 4242 } : null) };
  const plan = planRoP6ShopMenu(shop, { art, texts: {} });
  const sel = plan.find((o) => o.name === 'm_sprSlot0_SelFrame');
  assert.ok(sel, 'selected slot emits its SelFrame op');
  assert.deepEqual([sel.set, sel.frame, sel.slot], [333, 27, 0], 'set 333 frame 27 (Kind-3)');
  assert.equal(sel.art, 'real');
  assert.equal(sel.pixels, 4242, 'pixels ride the op when art resolves');
  const cold = planRoP6ShopMenu(shop, { art: { get: () => null }, texts: {} });
  const coldSel = cold.find((o) => o.name === 'm_sprSlot0_SelFrame');
  assert.equal(coldSel.art, 'stand-in', 'unresolved art degrades uniformly to stand-in');
  assert.equal(coldSel.pixels, undefined);
});

test('P1-22: Form 35 menu-reach verdict documents its 14 touchless controls', () => {
  const row = ROP6_MENU_REACH.find((r) => r.formId === 35);
  assert.equal(row?.verdict, 'refused');
  assert.match(row.why, /14 controls/u, 'documents 14 controls');
  assert.match(row.why, /9 controls carry idWord=0x1/u, 'documents 9x 0x1');
  assert.match(row.why, /5 controls carry idWord=0x0/u, 'documents 5x 0x0');
  const form = parseRoP6Form(blob(34), { formIndex: 34 });
  let total = 0;
  const walk = (n) => { total += 1; for (const ch of n.children || []) walk(ch); };
  for (const ch of form.children) walk(ch);
  assert.equal(total, 14, 'the shipped blob really carries 14 controls');
});
