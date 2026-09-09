/** RoP2 render-pack GAMEOVER geometry contract — frozen timing table, IMG_GOV
 *  mosaic anchors, 5-state frame budgets, logo cell parity, fade ramp, the
 *  QuikSave notice states, dismissal/rewind destination data, representative
 *  timestamp plans, and a fail-closed art validator. Every number cited to
 *  assets/guest/libroomofprey2.arm32 (.analysis/rop2/spec-port/gameover.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_GAMEOVER_LCD,
  ROP2_GAMEOVER_ART,
  ROP2_GAMEOVER_MOSAIC,
  ROP2_GAMEOVER_TIMING,
  ROP2_GAMEOVER_MODAL,
  ROP2_GAMEOVER_INPUT,
  ROP2_GAMEOVER_REWIND,
  ROP2_ENDING_TITLE,
  ROP2_ENDING_GALLERY,
  ROP2_TERMINAL_FAMILIES,
  rop2EndingBit,
  createRoP2GameOverState,
  rop2GameOverStateAt,
  advanceRoP2GameOver,
  roP2GameOverKeyPress,
  rop2GameOverDestination,
  roP2GameOverRenderFrame,
  rop2GameOverPlanAt,
  validateRoP2GameOverAssets,
  paintRoP2GameOverPlan,
} from '../src/render/rop2/gameover.js';
import { parseSpriteRecord, getMaxFrame } from '../src/render/rop2/sprite.js';
import { layoutRoP2Text } from '../src/render/rop2/text.js';
import { rop2AlphaPct, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));

function payload(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}
function childSizes(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(payload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const govSizes = childSizes('i/IMG_GOV');
const glyphSizes = childSizes('i/IMG_GA_OV');
const texts = {
  saving: contentJson.textBanks['t/T_SYS'].entries[0x12],
  saved: contentJson.textBanks['t/T_SYS'].entries[0x13],
};

const fakeAssets = (overrides = {}) => ({
  banks: { GOV: [{ width: 122, height: 162 }] },
  sprites: { GA_OV: logoRec },
  // .px rides the glyph children: SPR_GA_OV carries 80 WIDE parts that now
  // run the shared 565 rasterizer (paintWidePartOp) instead of the anchored
  // box blit — the fast pixel path keeps the node lane canvas-free.
  spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
  font: {
    font: { drawGlyph: () => 0 },
    layout: layoutRoP2Text,
    drawPage: () => 0,
  },
  ...overrides,
});

test('s/SPR_GA_OV + IMG_GOV bindings parse exactly (manifest 748/62/59)', () => {
  assert.equal(logoRec.exactEof, true);
  assert.equal(logoRec.byteLength, 984);
  assert.equal(logoRec.header.actionCount, 2);
  assert.equal(getMaxFrame(logoRec, 0, 0), 7); // 8 cells -> state0 limit 2*7 (0x43b70)
  assert.equal(getMaxFrame(logoRec, 1, 0), 0); // 1 cell static logo (0x43c2c)
  assert.equal(logoRec.actions[0].dirs[0].cells.length, 8);
  assert.equal(logoRec.actions[0].dirs[0].cells[0].parts.length, 16); // 16 parts
  assert.equal(logoRec.actions[1].dirs[0].cells[0].parts.length, 8);
  assert.deepEqual(govSizes, [{ width: 122, height: 162 }]); // halfW 61, halfH 81 (u16 +2/+4 >>1)
  assert.deepEqual(glyphSizes, [{ width: 11, height: 14 }, { width: 11, height: 14 }, { width: 11, height: 13 }, { width: 12, height: 14 }, { width: 10, height: 13 }, { width: 11, height: 14 }, { width: 12, height: 14 }]);
  assert.equal(ROP2_GAMEOVER_ART.mosaic.name, 'i/IMG_GOV'); // str 0x860a0
  assert.equal(ROP2_GAMEOVER_ART.logo.definition, 's/SPR_GA_OV'); // 0x860b0
  assert.equal(ROP2_GAMEOVER_ART.logo.container, 'i/IMG_GA_OV'); // 0x860c0
  assert.equal(ROP2_GAMEOVER_ART.drawFlags, 0x12);
});

test('timing table pinned: limits 14/10/30/0/0, frames 15/11/31, preModal 57 (GameFrame_drawGameOver 0x43b58-0x43a78)', () => {
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateLimits), [14, 10, 30, 0, 0]); // 0x43bd4-derived / 0x43c14 #0xa / 0x43af8 #0x1e / 0x43a50 #0
  assert.deepEqual(Array.from(ROP2_GAMEOVER_TIMING.stateFrames), [15, 11, 31, 1, 1]); // limit + 1 (tail 0x43a98)
  assert.equal(ROP2_GAMEOVER_TIMING.preModalFrames, 57); // 15+11+31 until QuikSave_OnMsgOpen(1) @0x43c48
  assert.equal(ROP2_GAMEOVER_TIMING.logoMaxFrame, 7);
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaPerFrame, 3); // 0x43b38
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaFirst, 0);
  assert.equal(ROP2_GAMEOVER_TIMING.fadeAlphaLast, 90); // PARTIAL fade — never 255
  assert.deepEqual({ ...ROP2_GAMEOVER_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
});

test('background ops: black fill then FOUR IMG_GOV blits at cited anchors, NO re-centring (0x43830-0x43a18)', () => {
  const plan = roP2GameOverRenderFrame(createRoP2GameOverState(7), { texts });
  const fill = plan.draws[0];
  const mosaic = plan.draws.slice(1, 5);
  assert.equal(plan.draws[5].kind, 'logo');
  assert.deepEqual({ x: fill.x, y: fill.y, w: fill.w, h: fill.h, color: fill.color }, { x: 0, y: 0, w: 240, h: 400, color: '#000000' });
  assert.deepEqual(mosaic.map((d) => [d.kind, d.x, d.y, d.flip]), [
    ['mosaic', 59, 119, 0x10], // (120-61, 200-81) flip none (0x4388c/0x4387c bl 0x438b4)
    ['mosaic', 181, 119, 0x08], // (120+61) flip H (0x438fc bl 0x43920)
    ['mosaic', 59, 281, 0x04], // (200+81) flip V (0x4396c bl 0x439a4)
    ['mosaic', 181, 281, 0x0c], // flip 0x10 + angle 180 folds to 0x862a0[3]=0x0c (bl 0x43a18, 0x439a8 #0xb4)
  ]);
  for (const d of mosaic) assert.equal(d.anchor, 0x12); // GM_CalcAnchorR: top-left, no offset
  // overflow is INTENTIONAL: Q2/Q4 pass x=240, Q3/Q4 pass y=400 — clip, never re-centre
  assert.ok(181 + 122 > 240 && 281 + 162 > 400);
});

test('logo cell parity advance: gate open on even ticks 0,1,1..7,7 / odd ticks 0,0,1,1..7 (0x43bc8 tst #1 / 0x43bd4 add)', () => {
  const phase0 = [...Array(15).keys()].map((f) => rop2GameOverStateAt(7, f, { tickPhase: 0 }).spriteCell);
  const phase1 = [...Array(15).keys()].map((f) => rop2GameOverStateAt(7, f, { tickPhase: 1 }).spriteCell);
  assert.deepEqual(phase0, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
  assert.deepEqual(phase1, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7]);
});

test('representative timestamps: t=0 logo-in, f20 logo-static, f41 mid-fade alpha 45, f56 alpha 90, f57/f58 saving, f59 saved, dismiss black-only', () => {
  const at = (f, extra) => rop2GameOverPlanAt(7, f * 50, { gameTickMs: 50, texts, ...extra });
  const t0 = at(0);
  assert.equal(t0.phase, 'logo-in');
  assert.deepEqual(t0.draws.map((d) => d.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'logo']);
  assert.equal(t0.draws.at(-1).action, 0);
  const f20 = at(20);
  assert.equal(f20.phase, 'logo-static');
  assert.deepEqual(f20.draws.at(-1), { kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 }); // 0x43c2c
  const f41 = at(41); // state2 counter 15
  assert.equal(f41.phase, 'fade');
  assert.equal(f41.counter, 15);
  assert.equal(f41.draws.at(-1).alphaPct, 45); // 3*15 (0x43b38) — PERCENT slot (DM_FillRectAlphaRGB @0x33d14 @0x43b50)
  const f56 = at(56);
  assert.equal(f56.draws.at(-1).alphaPct, 90); // last partial fade frame = 90 PERCENT (NOT full black, NOT a byte)
  const f57 = at(57); // first FULLY black frame + modal 'saving' (0x43a4c + OnMsgOpen 0x43c48)
  assert.equal(f57.phase, 'saving');
  assert.deepEqual(f57.draws.map((d) => d.kind), ['fill', 'mosaic', 'mosaic', 'mosaic', 'mosaic', 'black', 'popup-frame', 'popup-msg']);
  assert.equal(f57.draws.at(-1).text, texts.saving);
  assert.equal(f57.draws.at(-1).textId, 0x12);
  const f58 = at(58); // first subsequent QuikSave render: SysMenu_ProcessSave 3->2 (0x465ac), still 'saving'
  assert.equal(f58.phase, 'saving');
  assert.equal(f58.draws.at(-1).text, texts.saving);
  assert.equal(f58.draws.at(-1).textId, 0x12);
  const f59 = at(59); // following render: SysMenu_ProcessSave 2->1 (0x46560/0x46594), persisted + 'saved' (0x465c0 mov #0x13)
  assert.equal(f59.phase, 'saved');
  assert.equal(f59.draws.at(-1).text, texts.saved);
  assert.equal(f59.draws.at(-1).textId, 0x13);
  const f60 = at(60, { keyElapsedMs: 59 * 50 }); // state 4: black only, modal gone (KeyPressed 0x45aec + OnMsgEvent restores)
  assert.equal(f60.phase, 'dismiss');
  assert.equal(f60.draws.at(-1).kind, 'black');
});

test('modal popup geometry pinned to QuikSave_Render 0x4661c-0x46648', () => {
  assert.deepEqual({ ...ROP2_GAMEOVER_MODAL.frame }, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 0x50 }); // CY-0x17 / #0x28 / ip #0x50
  assert.equal(ROP2_GAMEOVER_MODAL.savingTextId, 0x12);
  assert.equal(ROP2_GAMEOVER_MODAL.savedTextId, 0x13);
  assert.equal(ROP2_GAMEOVER_MODAL.bank, 't/T_SYS'); // bank 0 (LoadFrame_loadCommon 0x5b51c, str 0x862e8)
  assert.equal(ROP2_GAMEOVER_MODAL.persistsEndingBankAtModalFrame, 2);
  const msg = rop2GameOverPlanAt(4, 59 * 50, { gameTickMs: 50, texts }).draws.at(-1);
  assert.equal(msg.y, 194, 'popup-msg at Y=194 (MenuFrame_setFramePopupList 0x613f4 elem.y=190 + MenuFrame_drawPopupOnlyMsg 0x62f94 +4)');
  assert.equal(msg.x, 120);
  assert.equal(msg.color, '#ffffff');
});

test('machine run: exactly 57 frames to modal-open, state 3 never self-advances, state 4 = exactly one black frame then teardown (0x43a78 tail)', () => {
  let st = createRoP2GameOverState(4);
  const events = [];
  let rendered = 0;
  let openedAt = null;
  let lastPhase = null;
  for (;;) {
    const shown = roP2GameOverRenderFrame(st, { texts });
    lastPhase = shown.phase;
    const wasSavedFrame = st.state === 3 && st.saveStep === 1; // key can only land after the 'saved' frame
    rendered += 1;
    const r = advanceRoP2GameOver(st, rendered % 2);
    st = r.state;
    events.push(...r.events);
    if (openedAt === null && r.events.includes('modal-open')) openedAt = rendered;
    if (wasSavedFrame) ({ state: st } = roP2GameOverKeyPress(st));
    if (st.freed) break;
    assert.ok(rendered < 200, 'runaway');
  }
  assert.equal(openedAt, 57); // the 57th advance reports the modal opened (0x43c48)
  assert.equal(events.join(','), 'modal-open,ending-bank-persist,teardown');
  assert.equal(rendered, 61); // 57 pre-modal + saving (3->2) + saving->saved (2->1) + saved (key) + exactly one state-4 dismiss frame
  assert.equal(lastPhase, 'dismiss');
  assert.equal(st.active, 0xff); // freeGameOver 0x43734
});

test('state 3 waits forever with no key: frames 57..200 keep painting the notice, never teardown (0x43ab8 branch)', () => {
  const late = rop2GameOverPlanAt(4, 200 * 50, { gameTickMs: 50, texts });
  assert.equal(late.phase, 'saved');
  assert.equal(late.state, 3);
  assert.equal(late.finished, false);
});

test('dismissal rule + destination: keys inert pre-step-1; rewind map 15/loadWhat 4 ONLY for ids 3..9 (0x43758-0x43788)', () => {
  const early = createRoP2GameOverState(5);
  assert.equal(roP2GameOverKeyPress(early).accepted, false); // s0 — EventMgr_KeyPressed 0x3d2cc inert
  const saving = rop2GameOverStateAt(5, 57);
  assert.equal(roP2GameOverKeyPress(saving).accepted, false); // saveStep 3 — 0x45aa4 cmp #1 bne
  const saving2 = rop2GameOverStateAt(5, 58);
  assert.equal(saving2.saveStep, 2);
  assert.equal(roP2GameOverKeyPress(saving2).accepted, false); // saveStep 2 — 0x45aa4 cmp #1 bne
  const saved = rop2GameOverStateAt(5, 59);
  assert.equal(saved.saveStep, 1);
  const { state: dismissed, accepted } = roP2GameOverKeyPress(saved);
  assert.equal(accepted, true);
  assert.equal(dismissed.state, 4);
  assert.equal(ROP2_GAMEOVER_INPUT.inertWhileActive, true);
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    const dest = rop2GameOverDestination(id);
    assert.equal(dest.kind, 'rewind', `id ${id}`);
    assert.equal(dest.mapToLoad, 15); // 0x43784 mov #0xf strh
    assert.equal(dest.loadWhat, 4); // 0x43788 setLoadWhat(4) — in-session MAP CHANGE (0x5b7dc), NOT title/menu
    assert.deepEqual(dest.wipe.eventSwitchRanges.map((r) => Array.from(r)), [[0x58, 0xb9], [0x33, 0x40]]);
    assert.deepEqual(Array.from(dest.wipe.itemRemoveIndexes), [51, 16]); // 0x436f8 descending 0x33→0x10
    assert.deepEqual(Array.from(dest.wipe.npcSwitches.idx), [0, 19]);
    assert.deepEqual(Array.from(dest.wipe.doorSwitches.idx), [0, 9]);
    assert.equal(dest.wipe.timerOff, true);
  }
  for (const id of [0, 1, 2, 10, 12, 25, 29]) {
    assert.equal(rop2GameOverDestination(id).kind, 'script-resume', `id ${id}`);
  }
});

test('ending-title + gallery bindings: catalog column + getters named, nothing drawn (0x41e08 / d/DI_5)', () => {
  assert.equal(ROP2_ENDING_TITLE.catalog, 'content.endings');
  assert.equal(ROP2_ENDING_TITLE.column, 'title');
  assert.match(ROP2_ENDING_TITLE.getters.title, /GameData_getEndTitle 0x41e08/);
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false);
  // host-supplied title rides as receipt data, never as a draw op:
  const row = contentJson.endings.find((r) => r.id === 7);
  assert.equal(row.title, '엘리베이터 액션'); // the very string the debug line leaked
  const plan = roP2GameOverRenderFrame(createRoP2GameOverState(7), { texts: null, endingTitle: { id: 7, title: row.title } });
  assert.equal(plan.endingTitle.title, row.title);
  assert.equal(plan.draws.some((d) => d.kind === 'ending-title'), false);
  assert.throws(() => roP2GameOverRenderFrame(rop2GameOverStateAt(7, 60)), /host must supply texts/);
  // gallery bank (0x40c80): byte/mask + ids 0..29 only
  assert.deepEqual(rop2EndingBit(25), { byte: 3, mask: 2 }); // 25 = 3*8 + 1 → byte 3, bit 1
  assert.deepEqual(rop2EndingBit(24), { byte: 3, mask: 1 });
  assert.deepEqual(rop2EndingBit(0), { byte: 0, mask: 1 });
  assert.deepEqual(rop2EndingBit(7), { byte: 0, mask: 128 });
  assert.throws(() => rop2EndingBit(30), /outside native 0\.\.29/); // getOpenEndCnt 0x40234 counts exactly 30
  assert.equal(ROP2_ENDING_GALLERY.clearFlagOnId, 25);
  assert.deepEqual({ ...ROP2_TERMINAL_FAMILIES.gameoverScreen }.sites, 78);
  assert.deepEqual(Array.from(ROP2_TERMINAL_FAMILIES.quicksavePrompt.ids), [12, 23, 25, 26, 28, 29]); // op70 0x3a964: NO gameover screen
});

test('validator fails closed on malformed art bindings — never paints nothing silently', () => {
  const logoPlan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 41), { texts }); // fill + mosaic + logo + fade
  const noticePlan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 58), { texts }); // + popup text (needs the font)
  assert.equal(validateRoP2GameOverAssets(logoPlan, fakeAssets()), true);
  assert.equal(validateRoP2GameOverAssets(noticePlan, fakeAssets()), true);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, fakeAssets({ banks: { GOV: [] } })), /i\/IMG_GOV\[0\]/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, fakeAssets({ banks: { GOV: [{ width: 61, height: 81 }] } })), /size 61x81 != 122x162/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, { ...fakeAssets(), sprites: { GA_OV: undefined } }), /s\/SPR_GA_OV/);
  assert.throws(() => validateRoP2GameOverAssets(logoPlan, { ...fakeAssets(), spriteImages: { GA_OV: glyphSizes.slice(0, 3).map((s) => ({ ...s })) } }), /needs 7 glyph children/);
  assert.throws(() => validateRoP2GameOverAssets(noticePlan, { ...fakeAssets(), font: {} }), /never substitute a system font/);
  const tampered = { ...logoPlan, draws: logoPlan.draws.map((d) => (d.kind === 'fade' ? { ...d, alphaPct: 250 } : d)) };
  assert.throws(() => validateRoP2GameOverAssets(tampered, fakeAssets()), /fade alpha 250 outside 0\.\.90/);
  assert.throws(() => validateRoP2GameOverAssets({ kind: 'other' }, fakeAssets()), /not a rop2 gameover plan/);
});

test('painter replays a full run against a 2D context: op order, flips, fade alpha, modal text, teardown throws', () => {
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(img, x, y) { calls.push(['drawImage', img.width, img.height, x, y]); },
    canvas: { width: 240, height: 400 }, // the rasterizer clips to ctx.canvas (the live LCD)
    // a white LCD read-back, so the 565 alpha lerps are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { calls.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]]]); },
  };
  const assets = fakeAssets();
  const fade = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 41), { texts });
  const audit = paintRoP2GameOverPlan(ctx, fade, assets);
  assert.equal(audit.ops[0].kind, 'fill');
  assert.deepEqual(audit.ops.slice(1, 5).map((o) => [o.x, o.y, o.flip]), [[59, 119, 0x10], [181, 119, 8], [59, 281, 4], [181, 281, 12]]);
  // S04-11: native GameFrame_drawGameOver @0x437c8 calls GM_DrawEffect with anchor 0x12
  // at centres (59,119), (181,119), (59,281), (181,281). GM_CalcAnchor @0x4ad64 subtracts
  // width>>1 (61) and height>>1 (81), centering the 2x2 mosaic around (120,200).
  const translates = calls.filter((c) => c[0] === 'translate').slice(0, 4);
  assert.deepEqual(translates, [
    ['translate', -2, 38], // Q1: 59-61, 119-81
    ['translate', 242, 38], // Q2: 181-61+122, 119-81
    ['translate', -2, 362], // Q3: 59-61, 281-81+162
    ['translate', 242, 362], // Q4: 181-61+122, 281-81+162
  ], 'mosaic tiles positioned with anchor 0x12 offset (-61,-81)');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === -1 && c[2] === 1), 'Q2 horizontal mirror');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === 1 && c[2] === -1), 'Q3 vertical mirror');
  assert.ok(calls.some((c) => c[0] === 'scale' && c[1] === -1 && c[2] === -1), 'Q4 both mirror');
  // DM_FillRectAlphaRGB @0x33d14 is a 565 read-modify-write (src/render/rop2/
  // prim565.js, pinned by tests/rop2-parity-primitives.test.js), not a canvas
  // alpha fill: the black fade over the white read-back lerps with
  // a = 45*255/100 = 114 (PERCENT) -> R5 = (141*0xf8)>>11 = 17; the old /255
  // byte reading (a = 45) would give 25 — the mis-scale is caught here.
  const a = Math.trunc((45 * 255) / 100);
  const r5 = ((255 - a) * 0xf8) >> 11; const g6 = ((255 - a) * 0xfc) >> 10;
  const fadeCall = calls.find((c) => c[0] === 'putImageData' && c[1] === 0 && c[2] === 0 && c[3] === 240 && c[4] === 400);
  assert.ok(fadeCall, 'fade rect read back and rewritten over the whole LCD');
  assert.deepEqual(fadeCall[5], [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)], 'fade = 45 PERCENT 565 lerp of black over white');
  const parts = audit.ops.find((o) => o.kind === 'logo');
  assert.ok(parts.parts > 0, 'logo cell 4 draws its glyph parts');
  calls.length = 0;
  const notice = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 58), { texts });
  paintRoP2GameOverPlan(ctx, notice, assets);
  assert.ok(calls.some((c) => c[0] === 'putImageData' && c[1] === 0 && c[2] === 180 && c[3] === 240 && c[4] === 34), 'popup style-1 body band (0,177+3,240,40-6)');
  assert.ok(calls.some((c) => c[0] === 'putImageData' && c[1] === 0 && c[2] === 177 && c[3] === 240 && c[4] === 1), 'popup top edge at y=177 (CY-0x17)');
  assert.ok(calls.some((c) => c[0] === 'drawImage' && c[1] === 122 && c[2] === 162), 'IMG_GOV blitted');
  const freed = { ...createRoP2GameOverState(7), freed: true };
  assert.throws(() => roP2GameOverRenderFrame(freed, { texts }), /freed gameover state/);
});

test('ALPHA DOMAIN guard: the fade op is a PERCENT slot (DM_FillRectAlphaRGB @0x33d14) — painter resolves alphaPct/100, validator rejects a byte, guard rejects the old /255 shape', () => {
  const plan = roP2GameOverRenderFrame(rop2GameOverStateAt(7, 56), { texts }); // fade 90 PERCENT
  const fadeOp = plan.draws.find((d) => d.kind === 'fade');
  assert.equal(fadeOp.alphaPct, 90);
  assert.equal(rop2AlphaPct(fadeOp.alphaPct), 0.9); // 90/100, NOT 90/255 = 0.353
  assert.equal(rop2AlphaFraction({ alphaPct: 90 }), 0.9);
  // the shared painter helper path: modal frame alphaPct 0x50 -> 0.8 (paintRoP2PopupFrameStyle1 via title.js)
  assert.equal(rop2AlphaPct(ROP2_GAMEOVER_MODAL.frame.alphaPct), 0.8); // QuikSave_Render 0x46638 ip #0x50 — 80 PERCENT
  assert.throws(() => rop2AlphaPct(255), /not an integer PERCENT 0\.\.100/); // 0xff in a percent slot wraps to 138 (scrambled), never a valid pct
  assert.throws(() => rop2AlphaFraction({ alphaPct: 90, alpha255: 200 }), /exactly one/); // can't straddle both domains
});

test('S06-22: gameover adapter uses continuous MainFrame counter and steps it per GameFrame_drawGameOver @0x437c8', () => {
  // GameFrame_drawGameOver @0x437c8 reads MainFrame_Get()->word0 at 0x43bc0,
  // tests bit 0 at 0x43bc8, and increments logo sprite cell only on even global frames (0x43bd4).
  // MainFrame_Process @0x5bf9c steps the continuous counter on every frame (wraps > 1000 to 0).

  // Even start: initial frame count is 1, stepped to 2 on first tick (even -> spriteCell advances 0 -> 1)
  let evenCounter = 1;
  const evenAdapter = createRoP2GameOverAdapter({
    session: {
      gameoverStepMainFrame: () => { evenCounter = evenCounter > 1000 ? 0 : evenCounter + 1; return evenCounter; },
      gameoverFrameCount: () => evenCounter,
    },
  });
  evenAdapter.mount({ endingId: 7 });
  const evenCells = [];
  for (let i = 0; i < 15; i += 1) {
    evenCells.push(evenAdapter.status().spriteCell);
    evenAdapter.tick(50);
  }
  assert.deepEqual(evenCells, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7], 'even start logo cell sequence');
  assert.equal(evenCounter, 16, 'continuous MainFrame counter stepped on every gameover frame');

  // Odd start: initial frame count is 2, stepped to 3 on first tick (odd -> spriteCell stays 0)
  let oddCounter = 2;
  const oddAdapter = createRoP2GameOverAdapter({
    session: {
      gameoverStepMainFrame: () => { oddCounter = oddCounter > 1000 ? 0 : oddCounter + 1; return oddCounter; },
      gameoverFrameCount: () => oddCounter,
    },
  });
  oddAdapter.mount({ endingId: 7 });
  const oddCells = [];
  for (let i = 0; i < 15; i += 1) {
    oddCells.push(oddAdapter.status().spriteCell);
    oddAdapter.tick(50);
  }
  assert.deepEqual(oddCells, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7], 'odd start logo cell sequence');
  assert.equal(oddCounter, 17, 'continuous MainFrame counter stepped on every gameover frame');
});
