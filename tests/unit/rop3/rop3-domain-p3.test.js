// Consolidated unit suite (15 source files): tests/unit/rop3/rop3-domain-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK as __imp_1_ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3AudioAdapter } from '../../../src/packs/rop3/core/audio-policy.js';
import { classifyRoP3Effect, createRoP3Boot, createRoP3TerminalWait, ROP3_TERMINAL_WAITS, rop3TickMovieBusy } from '../../../src/packs/rop3/core/boot.js';
import { computeRoP3CompPercent as __imp_14_computeRoP3CompPercent, exportRoP3Checkpoint, ROP3_COMP_PERCENT_DENOMINATOR as __imp_15_ROP3_COMP_PERCENT_DENOMINATOR } from '../../../src/packs/rop3/core/checkpoint.js';
import { createEvtLayers3, evtFreeGradation3, evtGradationFrame3, evtGradationGeometry3, evtReleaseLayers3, evtSetGradation3 } from '../../../src/packs/rop3/core/event-layers.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3PlayClock, decodeProfileSave as __imp_16_decodeProfileSave, foldPlaytimeForSaveRoP3, incSaveCntRoP3, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../../../src/packs/rop3/core/saves.js';
import { RoP3GameSession as __imp_2_RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { describeRoP3CloseUpImage, rop3CloseUpLive, rop3CloseUpOrigin, rop3CloseUpRecordName } from '../../../src/packs/rop3/render/event-closeup.js';
import { decodeRoP3Font, HFK_BANKS, HFK_PAYLOAD_BYTES, isRoP3FontRenderable, isRoP3GlyphPayload, ROP3_GLYPHS_EXTRACTOR_VERSION as __imp_5_ROP3_GLYPHS_EXTRACTOR_VERSION, ROP3_NATIVE_METRICS, rop3Cp949GlyphBytes, rop3NativeGlyphBytes, rop3NativeGlyphBytesRaw, rop3NormalizeHfkRows } from '../../../src/packs/rop3/render/font.js';
import { createRoP3GameOverState as __imp_9_createRoP3GameOverState, ROP3_GAMEOVER_STATE as __imp_8_ROP3_GAMEOVER_STATE, ROP3_GAMEOVER_TIMING as __imp_7_ROP3_GAMEOVER_TIMING, roP3GameOverDismiss as __imp_10_roP3GameOverDismiss, roP3GameOverRunToModal as __imp_11_roP3GameOverRunToModal } from '../../../src/packs/rop3/render/gameover.js';
import { describeHudBandDraw, paintRoP3HudBand, ROP3_HUD_GB } from '../../../src/packs/rop3/render/hud.js';
import { drawRoP3Page, layoutRoP3Text, ROPE3_COLOR, rope3ColorFromCtt, tokenizeRoP3 } from '../../../src/packs/rop3/render/text.js';
import { loadShellTexts } from '../../../src/packs/rop3/resources/texts.js';
import { decodeTouchLayout } from '../../../src/packs/rop3/resources/touch-layout.js';
import { createRoP3GameOverAdapter as __imp_12_createRoP3GameOverAdapter, createRoP3HostAdapters, createRoP3RunDriver, createRoP3TitleAdapter, ROP3_ADAPTER_LIFECYCLE } from '../../../src/packs/rop3/ui/index.js';
import { createMessagePopup, describeMessageDraw, ROP3_POPUP_MSG } from '../../../src/packs/rop3/ui/popup.js';
import { QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE } from '../../../src/packs/rop3/ui/quicksave.js';
import { createRoP3SavesAdapter as __imp_6_createRoP3SavesAdapter, projectProfileSave as __imp_13_projectProfileSave } from '../../../src/packs/rop3/ui/saves.js';
import { createBitmapFont, KS_COUNT, KS_LEAD_MAX, KS_LEAD_MIN, KS_TRAIL_MAX, KS_TRAIL_MIN, ksIndexForPair } from '../../../src/render/font.js';
import { guardHolds } from '../../fixtures/rop3-routes/guards.mjs';
import { bankView, dispatchOptions, drain, drainToBoundary, endingSites, GATE_CODES, loadWorld, needsOfFunc, newSession, producersOf, refsToFunc, sceneFunctions, toS16, toS8 } from '../../fixtures/rop3-routes/lib.mjs';
import { decodeRoP3RunStorage, ROP3_PROFILE_KEY, ROP3_RUN_FORMAT, ROP3_RUN_KEY, ROP3_TITLE_BGM_ID, rop3ItemBagIds, rop3MainMenuStartPoint, rop3StartMenuRowPoint, rop3TitleBgmUrl } from '../../headless/rop3-host-play.mjs';
import { changedBox as __imp_4_changedBox, decodeStaged as __imp_3_decodeStaged, LCD_H, LCD_W, makeSoftwareCanvas as __imp_0_makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { rop3WaitVerdictKind } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-ending-menu-return.test.js ---
await __suiteDescribe("rop3-ending-menu-return", async () => {
  const makeSoftwareCanvas = __imp_0_makeSoftwareCanvas;
/** Main-menu background animation cell reset on ending return (S17-10).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - LoadFrame_Initialize @0x6d54c: lw5 arm @0x6d5e8-0x6d5f4 stores finalizer type 3.
 *  - LoadFrame_Finalize @0x6d858-0x6d864: calls MainMenu_OnMsgOpen(1), then SM_PlayBg(1).
 *  - MainMenu_OnMsgOpen @0x712e0: r0!=0 arm @0x712f8 calls MainMenu_loadRes,
 *    releasing the sprite holder via UM_knlFree @0x8f720-0x8f724 so reload
 *    via SP_loadSprite @0x8ba48-0x8ba4c zeroes the loaded cell for _cSprMTitle.
 *  - Light returns (MainMenu_OnMsgOpen(0) @0x8eebc from start menu) preserve the cell.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const readAsset = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', rel), 'utf8'));

test('S17-10: full ending return resets main-menu background cell to 0; light return preserves it', async () => {
  const sw = makeSoftwareCanvas(240, 400);
  const boot = await createRoP3Boot({
    renderer: {
      ctx: sw.ctx,
      canvas: sw.canvas,
      loadImage: async () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) }),
    },
    canvas: sw.canvas,
    fetchJson: async (p) => readAsset(p),
    href: 'http://localhost/?game=3',
  });

  // Advance 34 main-menu frames: action 6 advances every even MainFrame frame (34 frames -> cell 17)
  for (let i = 0; i < 34; i += 1) {
    boot.stepMainFrame();
    await boot.paintMainMenu(0);
  }

  // Light return (MainMenu_OnMsgOpen(0)): retains background cell (17)
  boot.resetMainMenu(false);
  boot.stepMainFrame();
  const lightRes = await boot.paintMainMenu(0);
  const lightTitle = lightRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    lightTitle.cell,
    17,
    'light MainMenu_OnMsgOpen(0) retains previous background cell',
  );

  // Full ending return (MainMenu_OnMsgOpen(1)): resets background cell to 0
  boot.resetMainMenu(true);
  boot.stepMainFrame();
  const fullRes = await boot.paintMainMenu(0);
  const fullTitle = fullRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    fullTitle.cell,
    0,
    'native MainMenu_OnMsgOpen(1) @0x712f8 resets background action 6 cell to 0',
  );

  // Re-advance to cell 17 and verify adapter wiring
  for (let i = 0; i < 34; i += 1) {
    boot.stepMainFrame();
    await boot.paintMainMenu(0);
  }

  const titleAdapter = createRoP3TitleAdapter({
    ctx: sw.ctx,
    canvas: sw.canvas,
    titleNative: {
      paint: () => boot.paintTitle(),
      key: (code) => boot.titleKey(code),
      paintMenu: (curSel) => boot.paintMainMenu(curSel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: () => {},
      openStart: () => {},
      startMoved: () => false,
      startReady: () => true,
    },
  });

  titleAdapter.openMainMenu({ full: true });
  boot.stepMainFrame();
  const adapterRes = await boot.paintMainMenu(0);
  const adapterTitle = adapterRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    adapterTitle.cell,
    0,
    'title adapter openMainMenu({ full: true }) resets background action 6 cell to 0',
  );
});
});

// --- tests/rop3-endings-gap.test.js ---
await __suiteDescribe("rop3-endings-gap", async () => {
  const ROP3_PACK = __imp_1_ROP3_PACK;
/** RoP3 endings gap: the ten endings with no frozen route, named + classified.
 *
 * Confirms the 20/30 figure against tests/rop3-routes.test.js's own frozen
 * set (never the synthesis), then pins one structural evidence chain per
 * missing ending so the four-way verdict (dead / missing-dispatch /
 * missing-surface / derivation-not-attempted) is data, not a count.
 *
 * Verdicts (see .analysis/packs23/rop3-endings.md for the full story):
 *   DEAD (genuinely unreachable: gate item has zero grant sources):
 *     E1 (item 33), E2 (item 36), E3 (item 63), E6 (item 64)
 *   DERIVATION GAP (writers / producers exist; the width-48 / depth-14 /
 *   60s beam never assembled the walk/clock chain — writer-present is NOT
 *   gate-satisfiable, so these stay UNPROVEN, never "reachable"):
 *     E7, E8, E9, E18, E21
 *   missing-dispatch: none. missing-surface: none.
 *
 *   E1 RECLASSIFIED 2026-09-17 (was: derivation gap): event120 <- 119 <-
 *   118 <- select112/113 <- 16/F13 <- cond-12 item 33, and item 33 has zero
 *   op37/op38 granters and is not starter inventory — the E2/E3/E6 bar.
 *   Confirmed live (enter 16, sprite 6: select112/113 and ev118/119/120 all
 *   stay 0). Pin moves 21/3/6 -> 21/4/5 on this alone.
 *   E9 CORRECTION 2026-09-17: the event104 writer (12/F31/c21) waits on
 *   select **64** (pred operands [16,0] -> idx 64), NOT select16 as the old
 *   narrative said; select64's writer is 12/F18/c14 (sprite14), gated on
 *   event102 + item21-armed — both have producers, so E9 stays unproven.
 *
 *   CORRECTION: these six were called "reachable in principle" on the strength
 *   of every WRITER being present. Writer-present is NOT gate-satisfiable, and
 *   that conflation is the same mistake E3 was mis-filed under before it was
 *   proven dead. A hand-traced lineage showed E7's 282 rung is DEAD at the
 *   E2/E3/E6 bar: 282's sole setter is 23/F14, whose cond-12 gate needs item 64,
 *   and item 64 has zero op37/38 granters — confirmed live (enter 23, sprite 5:
 *   282 stays 0, no minigame wait opens). The lineage dies at the rung's FIRST
 *   step on a verb-time gate, which is why the beam showed zero enter-gate
 *   rejects: the vetoes audit loader hops and this path never assembles one.
 *   So "reachable in principle" is unproven for all six, not established.
 *   E7 as a whole is not yet dead — event 62 has other requesters, but the only
 *   free one latches then wipes 62 in a single drain, leaving 7/F8 and 22/F21
 *   as its last unprobed carries.
 *
 * A future move of this pin means exactly one of: a new ending-N.json frozen
 * (gap derived, cold-replayed, veto-clean), or a gap re-proven DEAD with a
 * zero-source chain at the E2/E3/E6 bar (sole writer + sole gate pred +
 * raw byte scan + starter inventory + guard semantics). Anything else is drift.
 *
 * Static only: chunk offsets, op sites, writer counts, minigame tables.
 * No derivation runs, no browser, no src/ writes.
 */

const ROOT = path.dirname(fileURLToPath(__TESTS_URL));
const R3FIX = path.join(ROOT, 'fixtures', 'rop3-routes');
const world = loadWorld();
const SITES = endingSites(world);
const derived = JSON.parse(fs.readFileSync(path.join(R3FIX, 'derived.json'), 'utf8'));

const frozenIds = () => {
  const out = [];
  for (let id = 0; id < 30; id += 1) {
    if (fs.existsSync(path.join(R3FIX, `ending-${id}.json`))) out.push(id);
  }
  return out;
};

const site1 = (id) => {
  const s = SITES.get(id);
  assert.ok(s && s.length === 1, `ending ${id}: exactly one op18/op95 site expected`);
  return s[0];
};

/** All op37/op38 acquisition writers of an item id across the scenario bytes. */
const itemGranters = (id) => {
  const out = [];
  for (const [sceneId, fn] of sceneFunctions(world)) {
    for (const [fid, ins] of fn) {
      if (!Array.isArray(ins)) continue;
      for (const i of ins) {
        if (i.opcode === 37 && (i.operands[0] & 0xff) === id) out.push(`sc${sceneId}/F${fid}/op37`);
        if (i.opcode === 38 && toS8(i.operands[0]) === id) out.push(`sc${sceneId}/F${fid}/op38`);
      }
    }
  }
  return out;
};

const mgLatch = (id) => {
  const s = [];
  ROP3_PACK.minigames.successSwitches.forEach((v, i) => { if (v === id) s.push(`S${i}`); });
  ROP3_PACK.minigames.failureSwitches.forEach((v, i) => { if (v === id) s.push(`F${i}`); });
  return s;
};

test('20/30 confirmed against the frozen set (not the synthesis)', () => {
  // [SB-17 U-Z1] ending 11 was re-frozen UNREACHED: scene 60 F0 hides zone 8
  // (43(4,1,0) -> Objects_setShow _cEvtZone +0xa @0x8368c, read by
  // Cursor_checkObject), and its re-show (F6) is gated by event 416 whose sole
  // writer (60/F5) needs cond-12 item 101 — the old route tapped a hidden zone.
  const frozen = frozenIds();
  assert.equal(frozen.length, 20, `frozen ending-N.json count is ${frozen.length}, not 20`);
  const missing = [...Array(30).keys()].filter((id) => !frozen.includes(id));
  assert.deepEqual(missing, [1, 2, 3, 6, 7, 8, 9, 11, 18, 21], 'the ten unfrozen endings');
  assert.equal(derived.total, 30);
  assert.equal(derived.reached, 20);
  const reached = Object.entries(derived.endings)
    .filter(([, r]) => r.status === 'REACHED').map(([id]) => Number(id)).sort((a, b) => a - b);
  assert.deepEqual(reached, frozen, 'derived REACHED == frozen on disk (no orphan / no silent drop)');
  for (const id of missing) assert.equal(derived.endings[id].status, 'UNREACHED');
});

test('pack 2 control: 30/30 frozen next door', () => {
  const dir = path.join(ROOT, 'fixtures', 'rop2-routes');
  let n = 0;
  for (let id = 0; id < 30; id += 1) if (fs.existsSync(path.join(dir, `ending-${id}.json`))) n += 1;
  assert.equal(n, 30, 'pack 2 keeps every ending frozen while pack 3 is missing ten');
});

test('E2 is DEAD: gate item 36 has zero grant sources', () => {
  const site = site1(2);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [31, 41, 301, 18]);
  assert.deepEqual(needsOfFunc(world, 31, 41), [{ kind: 'select', idx: 85, condChunk: 25 }]);
  const selW = producersOf(world, { kind: 'select', idx: 85 });
  assert.equal(selW.length, 1, 'select85 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [31, 10, 5]);
  assert.deepEqual(selW[0].dispatch, [{ kind: 'door', ev: 5 }]);
  const refs10 = refsToFunc(world).get(31)?.get(10) ?? [];
  assert.ok(refs10.some((r) => r.condChunk === 5
    && r.preds.some((p) => p.code === 2)), 'F10 needs event144');
  const evW = producersOf(world, { kind: 'event', id: 144 });
  assert.equal(evW.length, 1, 'event144 has exactly one writer');
  assert.deepEqual([evW[0].scene, evW[0].funcChunk, evW[0].condChunk], [31, 9, 5]);
  const refs9 = refsToFunc(world).get(31)?.get(9) ?? [];
  const gate9 = refs9.find((r) => r.condChunk === 5);
  assert.ok(gate9.preds.some((p) => p.code === 2
    && toS16(p.operands[0], p.operands[1]) === 138), 'F9 needs event138 (ungated writer sc31/F4 exists)');
  assert.ok(producersOf(world, { kind: 'event', id: 138 }).length > 0);
  const itemPred = gate9.preds.find((p) => p.code === 12);
  assert.ok(itemPred && (itemPred.operands[0] & 0xff) === 36, 'F9 also gates on cond-12 item 36');
  assert.deepEqual(itemGranters(36), [], 'zero op37/op38 granters of item 36 in the scenario bytes');
  assert.deepEqual(mgLatch(36), [], 'no minigame latches item-adjacent event 36 either');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(36), 'item 36 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [36] }, bankView(s)), false,
    'cond-12(36) can only hold with item 36 armed, which is unobtainable');
});

test('E6 is DEAD: gate item 64 has zero grant sources', () => {
  const site = site1(6);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [23, 30, 96, 18]);
  assert.deepEqual(needsOfFunc(world, 23, 30), [{ kind: 'select', idx: 200, condChunk: 11 }]);
  const selW = producersOf(world, { kind: 'select', idx: 200 });
  assert.equal(selW.length, 1, 'select200 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [23, 23, 9]);
  assert.deepEqual(selW[0].dispatch, [{ kind: 'sprite', ev: 9 }]);
  const refs23 = refsToFunc(world).get(23)?.get(23) ?? [];
  const gate = refs23.find((r) => r.condChunk === 9);
  assert.equal(gate.preds.length, 1, 'F23 has a single gate predicate');
  assert.equal(gate.preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(gate.preds[0].operands[0] & 0xff, 64, 'on item 64');
  assert.deepEqual(itemGranters(64), [], 'zero op37/op38 granters of item 64 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(64), 'item 64 is not starter inventory');
});

test('E1 is DEAD: gate item 33 has zero grant sources (same shape as E2/E3/E6)', () => {
  const site = site1(1);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [16, 17, 112, 18]);
  const gates = needsOfFunc(world, 16, 17);
  assert.ok(gates.some((n) => n.kind === 'event' && n.id === 120), 'site gates on event120');
  assert.ok(gates.some((n) => n.kind === 'charhp' && n.id === 0), 'site gates on char0 HP');
  const w120 = producersOf(world, { kind: 'event', id: 120 });
  assert.equal(w120.length, 1);
  assert.deepEqual([w120[0].scene, w120[0].funcChunk, w120[0].condChunk], [16, 5, 3]);
  assert.deepEqual(dispatchOptions(world, 16, 3), [], 'chunk 3 is the timer-expiry dispatch (no static verb)');
  const refs5 = refsToFunc(world).get(16)?.get(5) ?? [];
  assert.ok(refs5.some((r) => r.condChunk === 3
    && r.preds.some((p) => p.code === 2 && toS16(p.operands[0], p.operands[1]) === 119)),
  'the event120 writer waits on event119');
  const w119 = producersOf(world, { kind: 'event', id: 119 });
  assert.equal(w119.length, 1, 'event119 has a writer');
  assert.deepEqual([w119[0].scene, w119[0].funcChunk, w119[0].condChunk], [16, 4, 3]);
  // event118's ONLY writers (F36/F37, chunk 19) each carry a SINGLE gate
  // pred: select112 / select113. Both selects' SOLE writer is 16/F13 (c6,
  // sprite6-dispatchable) whose SOLE gate pred is cond-12 item 33.
  const w118 = producersOf(world, { kind: 'event', id: 118 });
  assert.equal(w118.length, 2, 'event118 has exactly two writers');
  assert.ok(w118.every((p) => p.scene === 16 && p.condChunk === 19));
  const refs36 = refsToFunc(world).get(16)?.get(36) ?? [];
  const refs37 = refsToFunc(world).get(16)?.get(37) ?? [];
  assert.equal(refs36.length, 1);
  assert.equal(refs37.length, 1);
  assert.equal(refs36[0].preds.length, 1, 'F36 has a single gate predicate');
  assert.equal(refs37[0].preds.length, 1, 'F37 has a single gate predicate');
  const w112 = producersOf(world, { kind: 'select', idx: 112 });
  const w113 = producersOf(world, { kind: 'select', idx: 113 });
  assert.equal(w112.length, 1, 'select112 has exactly one writer');
  assert.equal(w113.length, 1, 'select113 has exactly one writer');
  assert.deepEqual([w112[0].scene, w112[0].funcChunk, w112[0].condChunk], [16, 13, 6]);
  assert.deepEqual([w113[0].scene, w113[0].funcChunk, w113[0].condChunk], [16, 13, 6]);
  assert.deepEqual(dispatchOptions(world, 16, 6), [{ kind: 'sprite', ev: 6 }]);
  const refs13 = refsToFunc(world).get(16)?.get(13) ?? [];
  assert.equal(refs13.length, 1);
  assert.equal(refs13[0].preds.length, 1, 'F13 has a single gate predicate');
  assert.equal(refs13[0].preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(refs13[0].preds[0].operands[0] & 0xff, 33, 'on item 33');
  assert.deepEqual(itemGranters(33), [], 'zero op37/op38 granters of item 33 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  assert.ok(!bankView(s).inventory.includes(33), 'item 33 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [33] }, bankView(s)), false,
    'cond-12(33) can only hold with item 33 armed, which is unobtainable');
  // Live: enter 16, fire the sprite-6 verb; the gate fails so select112/113
  // never set and the whole 118 -> 119 -> 120 ladder stays 0.
  const live = newSession(world);
  live.loadMap(16);
  drain(live);
  live.inspect(6);
  drain(live);
  const b = bankView(live);
  const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
  const bit1 = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  assert.equal(bits2(b.select, 112), 0, 'live: sprite6 leaves select112 unset');
  assert.equal(bits2(b.select, 113), 0, 'live: sprite6 leaves select113 unset');
  assert.equal(bit1(b.events, 118), 0, 'live: event118 stays 0');
  assert.equal(bit1(b.events, 119), 0, 'live: event119 stays 0');
  assert.equal(bit1(b.events, 120), 0, 'live: event120 stays 0');
});

test('E3 is DEAD: gate item 63 has zero grant sources (same shape as E2/E6)', () => {
  const site = site1(3);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [32, 44, 123, 18]);
  assert.deepEqual(needsOfFunc(world, 32, 44), [{ kind: 'select', idx: 88, condChunk: 15 }]);
  const selW = producersOf(world, { kind: 'select', idx: 88 });
  assert.equal(selW.length, 1, 'select88 has exactly one writer');
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [32, 8, 3]);
  const w156 = producersOf(world, { kind: 'event', id: 156 });
  assert.equal(w156.length, 1, 'event156 has exactly one writer');
  assert.deepEqual([w156[0].scene, w156[0].funcChunk, w156[0].condChunk], [32, 12, 5]);
  assert.deepEqual(w156[0].dispatch, [{ kind: 'door', ev: 5 }], 'and it is statically dispatchable');
  assert.deepEqual(mgLatch(156), [], 'no minigame latches event156 either');
  // The event156 writer's gate demands item 40 armed (cond-12), and item 40
  // has exactly one granter whose SOLE gate pred is cond-12 item 63.
  const refs12 = refsToFunc(world).get(32)?.get(12) ?? [];
  const gate12 = refs12.find((r) => r.condChunk === 5);
  const itemPred = gate12.preds.find((p) => p.code === 12);
  assert.ok(itemPred && (itemPred.operands[0] & 0xff) === 40, 'F12 gates on cond-12 item 40');
  const w40 = producersOf(world, { kind: 'item', id: 40 });
  assert.equal(w40.length, 1, 'item 40 has exactly one granter');
  assert.deepEqual([w40[0].scene, w40[0].funcChunk, w40[0].condChunk], [32, 40, 14]);
  const refs40 = refsToFunc(world).get(32)?.get(40) ?? [];
  const gate40 = refs40.find((r) => r.condChunk === 14);
  assert.equal(gate40.preds.length, 1, 'F40 has a single gate predicate');
  assert.equal(gate40.preds[0].code, 12, 'that predicate is cond-12');
  assert.equal(gate40.preds[0].operands[0] & 0xff, 63, 'on item 63');
  assert.deepEqual(itemGranters(63), [], 'zero op37/op38 granters of item 63 in the scenario bytes');
  const s = newSession(world);
  s.loadMap(0);
  drain(s);
  const opening = bankView(s);
  assert.ok(!opening.inventory.includes(63), 'item 63 is not starter inventory');
  assert.equal(guardHolds({ code: 12, operands: [63] }, opening), false,
    'cond-12(63) does not hold at the opening');
  // The minigame F8 latch on EVENT 63 is a different namespace and cannot
  // satisfy the ITEM gate: only an armed item 63 holds it, and merely
  // holding it is not enough either.
  assert.deepEqual(mgLatch(63), ['F8'], 'slot-8 failure latches event 63 (not item 63)');
  assert.equal(guardHolds({ code: 12, operands: [63] },
    { ...opening, inventory: [63] }), false, 'holding item 63 unarmed still fails cond-12');
  assert.equal(guardHolds({ code: 12, operands: [63] },
    { ...opening, inventory: [63], cursorType: 1, useData: [63, -1] }), true,
    'only an ARMED item 63 holds cond-12 — unobtainable with zero granters');
  const f8 = sceneFunctions(world).get(32)?.get(8);
  assert.ok(f8.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 15),
    'F8 ends in op24(15): the expiry drain cascades straight into the terminal chunk');
});

test('E7 is a derivation gap: timer terminal whose entry writer waits on a minigame bit', () => {
  const site = site1(7);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [21, 5, 55, 18]);
  const refs = refsToFunc(world).get(21)?.get(5) ?? [];
  assert.ok(refs.length > 0 && refs.every((r) => r.condChunk === 3), 'every ref into the terminal is chunk 3: a clock-expiry ending');
  const w263 = producersOf(world, { kind: 'event', id: 263 });
  assert.equal(w263.length, 1, 'event263 has exactly one writer');
  assert.deepEqual([w263[0].scene, w263[0].funcChunk, w263[0].condChunk], [23, 3, 0]);
  const refs3 = refsToFunc(world).get(23)?.get(3) ?? [];
  const gate3 = refs3.find((r) => r.condChunk === 0);
  const gateEvents = gate3.preds
    .filter((p) => GATE_CODES.includes(p.code) && p.code === 2)
    .map((p) => toS16(p.operands[0], p.operands[1]));
  assert.ok(gateEvents.includes(62), 'the entry writer waits on event62');
  assert.ok(gate3.preds.filter((p) => GATE_CODES.includes(p.code))
    .every((p) => p.code !== 2 || gateEvents.includes(toS16(p.operands[0], p.operands[1]))),
  'every gate-code pred is accounted for');
  assert.deepEqual(mgLatch(62), ['S8'], 'event62 is latched by minigame slot-8 success');
  assert.ok(producersOf(world, { kind: 'event', id: 62 }).length === 0, 'with no script writer');
});

test('E8 is a derivation gap: minigame latch + self-clearing terminal needs a walk the beam never built', () => {
  const site = site1(8);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [39, 1, 68, 18]);
  assert.deepEqual(needsOfFunc(world, 39, 1).filter((n) => n.kind === 'event'),
    [{ kind: 'event', id: 61, condChunk: 0 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 61 }).length, 0, 'no script writer sets event61');
  assert.deepEqual(mgLatch(61), ['F7'], 'event61 is latched only by minigame slot-7 failure');
  const f1 = sceneFunctions(world).get(39)?.get(1);
  const clear = f1.find((i) => i.opcode === 96 && toS16(i.operands[0], i.operands[1]) === 61
    && toS8(i.operands[2]) !== 1);
  const over = f1.find((i) => i.opcode === 18 && (i.operands[0] & 0xff) === 8);
  assert.ok(clear && over && clear.offset < over.offset,
    'the terminal clears event61 mid-drain before the gameover op: an enter-terminal only passes with the bit preset in the pre-hop bank');
});

test('E9 is a derivation gap: op24-cascade chain across scenes 1 -> 12 -> 94', () => {
  const site = site1(9);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [94, 1, 404, 18]);
  const gates = needsOfFunc(world, 94, 1);
  assert.ok(gates.some((n) => n.kind === 'event' && n.id === 104), 'site gates on event104');
  assert.ok(gates.some((n) => n.kind === 'charhp' && n.id === 4), 'site gates on char4 HP');
  const w104 = producersOf(world, { kind: 'event', id: 104 });
  assert.equal(w104.length, 1);
  assert.deepEqual([w104[0].scene, w104[0].funcChunk, w104[0].condChunk], [12, 31, 21]);
  assert.deepEqual(dispatchOptions(world, 12, 21), [], 'chunk 21 has no static verb dispatch');
  const f18 = sceneFunctions(world).get(12)?.get(18);
  assert.ok(f18.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 21),
    'but scene12/F18 dispatches chunk 21 in-engine via op24');
  const refs31 = refsToFunc(world).get(12)?.get(31) ?? [];
  assert.ok(refs31.some((r) => r.condChunk === 21
    && r.preds.some((p) => p.code === 8)), 'the event104 writer waits on a select bit');
  // CORRECTION 2026-09-17: pred operands [16,0] map to select idx 64
  // (idx = o[1] + (o[0] << 2)), not select16. select64's writer is
  // scene12/F18/c14 (sprite14), gated on event102 + item21-armed — and both
  // have producers (12/F9/sprite7; item21 granters sc8/F28 + sc12/F10), so
  // the first gate is satisfiable and E9 stays UNPROVEN, not dead.
  assert.deepEqual(needsOfFunc(world, 12, 31).filter((n) => n.kind === 'select'),
    [{ kind: 'select', idx: 64, condChunk: 21 }], 'the waited bit is select64');
  const w64 = producersOf(world, { kind: 'select', idx: 64 });
  assert.equal(w64.length, 1, 'select64 has exactly one writer');
  assert.deepEqual([w64[0].scene, w64[0].funcChunk, w64[0].condChunk], [12, 18, 14]);
  const needs18 = needsOfFunc(world, 12, 18);
  assert.ok(needs18.some((n) => n.kind === 'event' && n.id === 102), 'F18 waits on event102');
  assert.ok(needs18.some((n) => n.kind === 'item' && n.id === 21), 'F18 waits on item21');
  assert.ok(producersOf(world, { kind: 'event', id: 102 }).length > 0, 'event102 has writers');
  assert.ok(itemGranters(21).length > 0, 'item21 has op37/op38 granters');
  const w16 = producersOf(world, { kind: 'select', idx: 16 });
  assert.equal(w16.length, 1, 'select16 has a writer');
  assert.deepEqual([w16[0].scene, w16[0].funcChunk], [1, 4]);
  assert.ok(producersOf(world, { kind: 'charhp', id: 4 }).length > 0, 'char4 HP has writers');
});

test('E18 is a derivation gap: entry writer + op24 cascade, preset carried from scene 82', () => {
  const site = site1(18);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [74, 27, 469, 18]);
  assert.deepEqual(needsOfFunc(world, 74, 27).filter((n) => n.kind === 'select'),
    [{ kind: 'select', idx: 214, condChunk: 21 }]);
  const selW = producersOf(world, { kind: 'select', idx: 214 });
  assert.equal(selW.length, 1);
  assert.deepEqual([selW[0].scene, selW[0].funcChunk, selW[0].condChunk], [74, 2, 0]);
  const refs2 = refsToFunc(world).get(74)?.get(2) ?? [];
  assert.ok(refs2.some((r) => r.condChunk === 0
    && r.preds.some((p) => p.code === 2 && toS16(p.operands[0], p.operands[1]) === 499)),
  'the entry writer waits on event499');
  const w499 = producersOf(world, { kind: 'event', id: 499 });
  assert.ok(w499.length > 0 && w499.every((p) => p.scene === 82 && p.condChunk === 0),
    'event499 is set by scene-82 entry funcs: the bit must be carried into 74');
  const f2 = sceneFunctions(world).get(74)?.get(2);
  assert.ok(f2.some((i) => i.opcode === 24 && (i.operands[0] & 0xff) === 21),
    'F2 dispatches chunk 21 in-engine: arrival with the preset fires the terminal in one drain');
});

test('E21 is a derivation gap: same self-clearing minigame shape as E8', () => {
  const site = site1(21);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset, site.op], [61, 22, 91, 18]);
  assert.deepEqual(needsOfFunc(world, 61, 22).filter((n) => n.kind === 'event'),
    [{ kind: 'event', id: 65, condChunk: 0 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 65 }).length, 0, 'no script writer sets event65');
  assert.deepEqual(mgLatch(65), ['F9'], 'event65 is latched only by minigame slot-9 failure');
  const f22 = sceneFunctions(world).get(61)?.get(22);
  const clear = f22.find((i) => i.opcode === 96 && toS16(i.operands[0], i.operands[1]) === 65
    && toS8(i.operands[2]) !== 1);
  const over = f22.find((i) => i.opcode === 18 && (i.operands[0] & 0xff) === 21);
  assert.ok(clear && over && clear.offset < over.offset,
    'the terminal clears event65 mid-drain before the gameover op: same preset-carry shape as E8');
});

test('honest tally: 20 derived of 30, 4 dead, 6 derivable gaps, nothing else', () => {
  const dead = [1, 2, 3, 6];
  const gaps = [7, 8, 9, 11, 18, 21]; // [SB-17 U-Z1] E11 joined the gaps (UNREACHED with needs, not DEAD)
  assert.deepEqual([...dead, ...gaps].sort((a, b) => a - b), [1, 2, 3, 6, 7, 8, 9, 11, 18, 21]);
  assert.equal(20 + dead.length + gaps.length, 30);
});

// 2026-09-18 re-open (pack-1 overturn): first gates of the five gaps have LIVE
// producers. E8's terminal fires on a cold headless session while the
// deriver's own snapshot audit rejects the same play (found-then-vetoed);
// E21/E7-alternative latches witness live at resolve. No pin move: nothing
// frozen, nothing newly dead. No browser, no src/ writes.
test('RE-OPEN E8: enter39 + entry-drain slot7 failure fires gameover8 live, snapshot audit rejects it', async () => {
  const { terminalGateOk } = await import("../../fixtures/rop3-routes/derive.mjs");
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(39);
  const before = bankView(live);
  const bits2b = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  assert.equal(bit1b(before.events, 61), 0, 'pre-hop bank has no event61');
  let slot = null;
  let guard = 0;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') { slot = live.pendingRequest.slot; live.resolveMinigame({ id: slot, outcome: 'failure' }); continue; }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.equal(slot, 7, 'the entry drain requests minigame slot 7');
  assert.equal(live.wait, 'gameover', 'live: terminal reached');
  const fx = live.effects.filter((e) => e.type === 'gameover');
  assert.equal(fx.length, 1, 'exactly one gameover effect');
  assert.equal(fx[0].gameOverId, 8, 'it is ending 8');
  const after = bankView(live);
  assert.equal(bit1b(after.events, 61), 0, 'the terminal clears 61 mid-drain (op96 before op18)');
  assert.equal(terminalGateOk(39, 1, [before, after]), false,
    'the deriver silently vetoes this exact play: neither snapshot bank holds the gate');
  assert.ok(bits2b(before.select, 0) !== undefined, 'bank shape sanity');
});

test('RE-OPEN E21: off-site latch live (103/door6 fail -> ev65=1 at resolve)', () => {
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(103);
  drain(live);
  live.inspect(6);
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  let guard = 0;
  let atResolve = null;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') {
      const slot = live.pendingRequest.slot;
      live.resolveMinigame({ id: slot, outcome: 'failure' });
      atResolve = { slot, ev65: bit1b(bankView(live).events, 65) };
      break;
    }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.deepEqual(atResolve, { slot: 9, ev65: 1 }, 'slot-9 failure latches event65 live');
});

test('RE-OPEN E7: off-site alternative latch live (8/sprite19 success -> ev62=1 at resolve)', () => {
  const live = newSession(world);
  live.loadMap(0);
  drain(live);
  live.loadMap(8);
  drain(live);
  live.inspect(19);
  const bit1b = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
  let guard = 0;
  let atResolve = null;
  for (;;) {
    if (live.error) throw new Error(`halt: ${live.error.message}`);
    if (++guard > 6000) throw new Error('stall');
    if (live.wait === 'minigame') {
      const slot = live.pendingRequest.slot;
      live.resolveMinigame({ id: slot, outcome: 'success' });
      atResolve = { slot, ev62: bit1b(bankView(live).events, 62) };
      break;
    }
    if (live.wait === 'select') { live.respondSelect(0); continue; }
    if (live.wait === 'dialogue' && !((live.dialogue?.dwell ?? 0) > 0)) { live.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (live.wait === 'closeUp') { live.releaseCloseUp(); live.tick(); continue; }
    if (live.wait === 'popup') { if (live.popup !== null) live.dismissPopup(); else live.tick(50); continue; }
    if (live.wait === 'gameover' || live.wait === 'credits') break;
    if (live.wait === null && live.funcQueue.length === 0) break;
    live.tick(50);
  }
  assert.deepEqual(atResolve, { slot: 8, ev62: 1 }, 'slot-8 success latches event62 live via the ungated 8/F19 requester');
});
});

// --- tests/rop3-event-closeup.test.js ---
await __suiteDescribe("rop3-event-closeup", async () => {
  const RoP3GameSession = __imp_2_RoP3GameSession;
  const ROP3_PACK = __imp_1_ROP3_PACK;
/** [P3-C22] Pack-3 EVENT close-up (op52/op53): EventMgr_loadCloseImage
 *  @0x4a4ac, EventMgr_drawCloseUp @0x4684c, GameFrame_drawCloseUpImage @0x50b64.
 *  Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *  Never view images. */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const word = (va) => ELF.readUInt32LE(va);
const branchTarget = (va) => {
  let off = word(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const cstr = (va) => { let s = ''; for (let i = va; ELF[i]; i += 1) s += String.fromCharCode(ELF[i]); return s; };

test('[P3-C22] native drawCloseUp / loadCloseImage words', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  // EventMgr_Render @0x4bfe4 (skip gate, room draw, close-up gate + call, text)
  eq(0x4c034, 0xe5d63017); eq(0x4c03c, 0x1a000081); eq(0x4c08c, 0x0a000080);
  eq(0x4c294, 0xeb00a3d6);
  eq(0x4c100, 0xe5d33008); eq(0x4c104, 0xe2433034); eq(0x4c108, 0xe3530001); eq(0x4c10c, 0x9a0000bd);
  eq(0x4c408, 0xebffe90f); eq(0x4c40c, 0xeaffff3f); eq(0x4c284, 0xebfff17a);
  // EventMgr_drawCloseUp @0x4684c
  eq(0x46864, 0xe5921008); eq(0x46868, 0xe3510000); eq(0x4686c, 0x1a000001);
  eq(0x46878, 0xe1d240b4); eq(0x4687c, 0xe1d250b2); eq(0x46888, 0xe284404b);
  eq(0x46894, 0xe1de34fc); eq(0x46898, 0xe1de24fa); eq(0x468a0, 0xe89e0041);
  eq(0x468a4, 0xe04240a4); eq(0x468b4, 0xe0655003); eq(0x468b8, 0xe58d6004);
  eq(0x468c8, 0xeb0128fd); eq(0x468cc, 0xe1a050c5); eq(0x468e8, 0xea00289d);
  // GameFrame_drawCloseUpImage @0x50b64
  eq(0x50b84, 0xe3a09009); eq(0x50b8c, 0xe2482003); eq(0x50b90, 0xe24a300a);
  eq(0x50b9c, 0xeb00261e); eq(0x50ba4, 0xe3a00071); eq(0x50bcc, 0xebffb5b8);
  eq(0x50c34, 0xeb002ce5); eq(0x50c58, 0xe3a03003); eq(0x50c9c, 0xe2881026);
  eq(0x50ca8, 0xe24a2026); eq(0x50cac, 0xebffb364);
  // DM_Initialize CY (@0x3f644 asr #0x11, @0x3f65c strh +0x4a)
  eq(0x3f644, 0xe1a0e8ce); eq(0x3f65c, 0xe1c6e4ba);
  // lifetime
  eq(0x4a084, 0xebfffa8d); eq(0x48b94, 0xebffffc9); eq(0x48c84, 0xeaffffc0);
  // strings
  assert.equal(cstr(0x9fb68), '%s%02d');
  assert.equal(cstr(0x9fe98), 'ic/IMG_CU_');
  assert.equal(cstr(0x9fea8), 'ic/MGR_CU');
  // call targets
  assert.equal(branchTarget(0x468c8), 0x90cc4, 'MC_grpCopyFrameBuffer');
  assert.equal(branchTarget(0x468e8), 0x50b64, 'tail b GameFrame_drawCloseUpImage');
  assert.equal(branchTarget(0x50b9c), 0x5a41c, 'Gbm_DrawGbmImg');
  assert.equal(branchTarget(0x50c34), 0x5bfd0, 'GM_DrawEffect');
  assert.equal(branchTarget(0x50cac), 0x3da44, 'DM_DrawEffect');
});

test('[P3-C22] geometry is the event close-up, not the notebook position', () => {
  assert.deepEqual(rop3CloseUpOrigin(240, 400, 113, 113), { x: 63, y: 106 });
  assert.deepEqual(rop3CloseUpOrigin(240, 400, 112, 111), { x: 64, y: 107 });
  assert.equal(rop3CloseUpRecordName(9), 'ic/IMG_CU_09');
  assert.deepEqual(describeRoP3CloseUpImage(63, 106), [
    { kind: 'gbm', record: 'ic/MGR_CU', child: 0, x: 60, y: 96, anchor: 9 },
    { kind: 'rect', x: 63, y: 106, w: 113, h: 113, color: 0 },
    { kind: 'gbm', record: 'ic/IMG_CU', child: 0, x: 63, y: 106, anchor: 9, flip: 0x10, blend: 0, alpha255: 0xff },
    { kind: 'gbm', record: 'ic/MGR_CU', child: 1, x: 101, y: 68, anchor: 9, flip: 0x10, blend: 3, alpha255: 0xff },
  ]);
});

test('[P3-C22] the notebook uses the same drawCloseUpImage transcription', async () => {
  const { rop3NotebookOps } = await import("../../../src/packs/rop3/render/notebook.js");
  const ops = rop3NotebookOps([['GameFrame_drawCloseUpImage', 61, 141]], { text: () => '' });
  assert.deepEqual(ops, describeRoP3CloseUpImage(61, 141));
});

test('[P3-C22] drawCloseUp gate truth table', () => {
  const load = { seq: 1, image: 9, frame: [] };
  const live = (o) => rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: -1, load, ...o });
  assert.equal(live({ wait: 'dialogue', dialogueOpcode: 52 }) !== null, true);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'delay', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'yield', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'dialogue', dialogueOpcode: 56 }), null);
  assert.equal(live({ wait: 'delay', latchedOpcode: 14 }), null);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53, skipping: true }), null);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53, load: null }), null);
  assert.equal(rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: 53, load: { seq: 1, image: null } }), null);
  assert.equal(rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: 53, load }), null);
});

/* -------- real-VM lifetime through the gate -------- */

function session({ funcs, conds = ['00'], strings = [] }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
const gate = (g) => rop3CloseUpLive({
  wait: g.wait, dialogueOpcode: g.dialogue?.opcode ?? null,
  latchedOpcode: g.game?.latchedOpcode ?? -1, skipping: g.skipping === true, load: g.closeUpLoad ?? null,
});
const sounds = (g) => g.effects.filter((e) => e.type === 'sound' && e.a === 7).length;

test('[P3-C22] real-VM lifetime: counted op53 [49,5] is live for 5 frames, then freed', () => {
  const g = session({ funcs: ['3531055c07'] });
  g.enterMap(0);
  assert.ok(gate(g), 'live on the load frame');
  for (let i = 0; i < 4; i += 1) { g.tick(); assert.ok(gate(g), `live after tick ${i + 1}`); }
  g.tick();
  assert.equal(gate(g), null, 'null after tick 5');
  assert.equal(sounds(g), 1, 'the marker ran after the close-up ended');
});

test('[P3-C22] real-VM lifetime: hold op53 [9,1] stays live until the OK release', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  for (let i = 0; i < 20; i += 1) { g.tick(); assert.ok(gate(g), `live on hold tick ${i}`); }
  g.releaseCloseUp();
  assert.ok(gate(g), 'still live after release before the next tick');
  g.tick();
  assert.equal(gate(g), null, 'null after the release tick frees it');
});

test('[P3-C22] real-VM lifetime: op52 image is live while the text box is up', () => {
  const g = session({ funcs: ['3409ff005c07'], strings: ['t'] });
  g.enterMap(0);
  assert.equal(g.wait, 'dialogue');
  assert.ok(gate(g), 'live during the op52 dialogue');
  g.advanceDialogue();
  assert.equal(gate(g), null, 'null after the last-page OK frees the image');
});

/* -------- boot paint on the software canvas -------- */

function makeBoot(t) {
  const canvasPath = path.join(ROOT, 'public', 'assets3', 'manifest.json');
  if (!fs.existsSync(canvasPath)) { t.skip('public/assets3 not staged'); return null; }
  return import("../../helpers/rop2-pixel-oracle.mjs").then(async ({ LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas }) => {
    const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
    const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
    canvas.ctx.fillRect = (x, y, w, h) => {
      if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
      return fillRect(x, y, w, h);
    };
    const { createRoP3Boot } = await import("../../../src/packs/rop3/core/boot.js");
    const base = path.join(ROOT, 'public', 'assets3');
    const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
    const renderer = {
      ctx: canvas.ctx,
      loadImage: async (src) => ({ ...decodeStaged(src), __id: src }),
    };
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
    return { boot, canvas, LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas };
  });
}

test('[P3-C22] boot: the load snapshot is blurred once and re-blitted over the close-up frame', async (t) => {
  const made = await makeBoot(t);
  if (!made) return;
  const { boot, canvas, LCD_W, LCD_H } = made;
  const { dmBoxBlurLCD } = await import("../../../src/packs/rop3/render/prim565.js");
  const { changedBox } = await import("../../helpers/rop2-pixel-oracle.mjs");
  await boot.drainOpening({ holdDialogue: true });
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [9, 1], offset: 0 });
  const load = boot.session.closeUpLoad;
  assert.ok(load, 'the VM loaded a close-up');

  await boot.renderRoom({ animate: false, frameOps: load.frame, eventLayers: false });
  assert.equal(dmBoxBlurLCD(canvas.ctx, 1), 'exact');
  const ref = Uint8ClampedArray.from(canvas.px);

  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'the close-up painted');
  assert.deepEqual(
    { image: r.closeUp.image, seq: r.closeUp.seq, x: r.closeUp.x, y: r.closeUp.y, painted: r.closeUp.painted, blur: r.closeUp.blur, snapshot: r.closeUp.snapshot, captured: r.closeUp.captured },
    { image: 9, seq: 1, x: 63, y: 106, painted: true, blur: 'exact', snapshot: true, captured: true });
  assert.deepEqual(r.closeUp.audit, [
    { kind: 'gbm', child: 0, x: 60, y: 96, alpha255: 255 },
    { kind: 'rect', x: 63, y: 106, w: 113, h: 113 },
    { kind: 'gbm', child: 0, x: 63, y: 106, alpha255: 255 },
    { kind: 'gbm', child: 1, x: 101, y: 68, alpha255: 255 },
  ]);
  const box = changedBox(ref, canvas.px, LCD_W, LCD_H);
  assert.ok(box, 'the close-up frame differs from the blurred load snapshot');
  assert.ok(box[0] >= 60 && box[1] >= 68 && box[0] + box[2] <= 180 && box[1] + box[3] <= 244,
    `close-up box ${JSON.stringify(box)} inside [60,68,120,176]`);

  const r2 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r2.closeUp.captured, false, 'no recapture on the second frame');
  const box2 = changedBox(ref, canvas.px, LCD_W, LCD_H);
  assert.ok(box2 && box2[0] >= 60 && box2[1] >= 68 && box2[0] + box2[2] <= 180 && box2[1] + box2[3] <= 244);

  const off = await boot.renderRoom({ animate: true });
  assert.equal(off.closeUp, null, 'no close-up flag means no close-up paint');

  boot.session.releaseCloseUp();
  boot.session.tick();
  assert.equal((await boot.renderRoom({ animate: true, closeUp: true })).closeUp, null, 'released hold paints no close-up');
});

test('[P3-C22] boot: op52 paints its image under the text box', async (t) => {
  const made = await makeBoot(t);
  if (!made) return;
  const { boot } = made;
  await boot.drainOpening({ holdDialogue: true });
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [9, 255, 0], offset: 0 });
  const r = await boot.renderRoom({ animate: true, eventTop: false, closeUp: true });
  assert.ok(r.closeUp, 'the op52 close-up painted');
  assert.equal(r.closeUp.image, 9);
  assert.equal(r.closeUp.captured, true);
});

/* -------- the close-up art is GM_DrawEffectClip's PLAIN copy (audit A-01) -------- */

test('[P3-C22] close-up art: blend 0 / alpha 0xff takes the plain copy; every staged ic/IMG_CU frame is word-exact vs the ORIGINAL EventMgr_drawCloseUp', async (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  if (!fs.existsSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'))) return t.skip('public/assets3 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  // DM_DrawEffect and GM_DrawEffect both enter GM_DrawEffectClip @0x5bd60.
  assert.equal(branchTarget(0x3dae8), 0x5bd60, 'DM_DrawEffect -> GM_DrawEffectClip');
  assert.equal(branchTarget(0x5c074), 0x5bd60, 'GM_DrawEffect -> GM_DrawEffectClip');
  // GM_DrawEffectClip: blend 0x10 = gray (@0x5bd80), sel 5 (@0x5bdc4), 100/100 (@0x5bdcc/@0x5bdd0),
  // then `cmp blend,#0 / cmpeq alpha,#0xff / bne` (@0x5bddc-@0x5bde4): the plain
  // GM_DrawImageRotateClip (b @0x5be3c); anything else -> GM_DrawImageBlendingRotateClip (b @0x5bf70).
  eq(0x5bd80, 0xe3570010); eq(0x5bdc4, 0xe3580005); eq(0x5bdcc, 0xe3590064); eq(0x5bdd0, 0x035b0064);
  eq(0x5bddc, 0xe3570000); eq(0x5bde0, 0x035200ff); eq(0x5bde4, 0x1a000049);
  assert.equal(branchTarget(0x5be3c), 0x5afcc, 'b GM_DrawImageRotateClip (plain)');
  assert.equal(branchTarget(0x5bf70), 0x5b27c, 'b GM_DrawImageBlendingRotateClip');
  // GM_DrawImageMirrorClip565 @0x62498 copies the 565 word as is, skipping word 0 (`cmp r0,#0 / strhne`).
  eq(0x625f0, 0xe3500000); eq(0x625f4, 0x11c100b0);

  // tools/rop-audit/rop3-closeup-gameover-cpu.py --closeup: the ORIGINAL EventMgr_drawCloseUp on a real 565
  // LCD over an LCG snapshot in lcdG[1], for every staged ic/IMG_CU_NN record.
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-event-closeup', 'native-pixels.json'), 'utf8'));
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  assert.equal(sha(ELF), fx.binary_sha256, 'the vectors come from this guest');
  const { decodeStaged, makeSoftwareCanvas } = await import("../../helpers/rop2-pixel-oracle.mjs");
  const { paintRoP3MainMenuNative } = await import("../../../src/packs/rop3/render/mainmenu.js");
  const { rop3NotebookOps, paintRoP3NotebookOps } = await import("../../../src/packs/rop3/render/notebook.js");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const load = (name) => records.get(name).imageIds.map((id) => decodeStaged(images.get(id).src));
  assert.deepEqual(fx.results.map((r) => r.record), [...records.keys()].filter((n) => /^ic\/IMG_CU_\d\d$/.test(n)).sort(),
    'every staged close-up record was run natively');
  const [W, H] = fx.lcd;
  const seed = new Uint16Array(W * H);
  for (let i = 0, x = fx.seed >>> 0; i < W * H; i += 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; seed[i] = x >>> 16; }
  assert.equal(sha(Buffer.from(seed.buffer)), fx.seedSha256, 'the snapshot words the native run used');
  const seeded = () => {
    const c = makeSoftwareCanvas(W, H);
    for (let i = 0; i < W * H; i += 1) {
      const w = seed[i];
      c.px.set([((w >> 11) << 3) | (w >> 13), (((w >> 5) & 63) << 2) | (((w >> 5) & 63) >> 4), ((w & 31) << 3) | ((w & 31) >> 2), 255], i * 4);
    }
    return c;
  };
  const words = (c) => {
    const out = Buffer.alloc(W * H * 2);
    for (let i = 0; i < W * H; i += 1) out.writeUInt16LE(((c.px[i * 4] >> 3) << 11) | ((c.px[i * 4 + 1] >> 2) << 5) | (c.px[i * 4 + 2] >> 3), i * 2);
    return out;
  };
  const frame = load('ic/MGR_CU');
  const bad = [];
  for (const r of fx.results) {
    const art = load(r.record)[0];
    assert.deepEqual([art.width, art.height], [r.w, r.h], `${r.record} staged dims`);
    const { x, y } = rop3CloseUpOrigin(W, H, art.width, art.height);
    assert.deepEqual(r.effects.map((e) => [e.fn, e.x, e.y, e.flip, e.angle, e.scaleX, e.scaleY, e.blend, e.alpha, e.sel, e.anchor, e.leaf]), [
      ['GM_DrawEffect', x, y, 0x10, 0, 100, 100, 0, 0xff, 5, 9, 'GM_DrawImageRotateClip'],
      ['DM_DrawEffect', x + 0x26, y - 0x26, 0x10, 0, 100, 100, 3, 0xff, 5, 9, 'GM_DrawImageBlendingRotateClip'],
    ], `${r.record}: the art is the plain copy, the frame corner the blend-3 leaf`);
    const c = seeded();
    paintRoP3MainMenuNative(c.ctx, { kind: 'rop3-closeup', draws: describeRoP3CloseUpImage(x, y) }, { gbm: { 'ic/MGR_CU': frame, 'ic/IMG_CU': [art] } });
    if (sha(words(c)) !== r.sha256) bad.push(r.record);
  }
  assert.deepEqual(bad, [], 'close-up frames that differ from the original');

  // The notebook close-up (KeywordDscMenu, the same GameFrame_drawCloseUpImage) paints the same frame.
  const r49 = fx.results.find((r) => r.id === 49);
  const nb = seeded();
  paintRoP3NotebookOps(nb.ctx, rop3NotebookOps([['GameFrame_drawCloseUpImage', 63, 106]], { text: () => '' }),
    { gbm: { 'ic/MGR_CU': frame, 'ic/IMG_CU': [load(r49.record)[0]] } });
  assert.equal(sha(words(nb)), r49.sha256, 'notebook close-up == the original drawCloseUpImage');
});
});

// --- tests/rop3-event-gradation.test.js ---
await __suiteDescribe("rop3-event-gradation", async () => {
  const decodeStaged = __imp_3_decodeStaged;
  const makeSoftwareCanvas = __imp_0_makeSoftwareCanvas;
  const changedBox = __imp_4_changedBox;
/** RoP3 op-75 gradation interlude — pack 3.
 *
 *  Native: EventMgr_setScreenEffect's op-75 slice @0x45494 writes b0 to
 *  [em+0x54d] (mode, @0x454b8) and b1 to [em+0x54c] (on, @0x454bc); b1 == 0
 *  runs EventMgr_freeGradation @0x43594 (@0x456f4), otherwise
 *  EventMgr_loadGradation @0x43988: i/IMG_GRA (@0x439ac-@0x439b8),
 *  s/SPR_EVT_07 + i/MGR_EVT_07 (sprintf with constant 7, @0x439d8-@0x43a0c),
 *  phase := 1, motion := 0, vertical offset := 0 (@0x43a1c-@0x43a24).
 *  EventMgr_Render calls EventMgr_drawGradation @0x4645c at @0x4c358 while
 *  [em+0x54c] is set (@0x4c140):
 *   - the animated EVT_07 cell at (halfW, halfH - s8(offset)), returned+1
 *     stored back (@0x46490-@0x46508);
 *   - mode != 0: DM_SetFgColor(0x55524a) + side panels [0,144,32,98] and
 *     [208,144,32,98] (@0x46794-@0x46810);
 *   - DM_SetFgColor(0) + black masks [0,0,W,halfH-56] and
 *     [0,halfH+26+imgH,W,halfH-26-imgH] (@0x46518-@0x46574);
 *   - i/IMG_GRA tiles at x = k*imgW (k = 0..W/imgW), y halfH-56 (flip 0x10)
 *     and halfH+26 (flip 4: the lower band is vertically mirrored), blend 3 /
 *     alpha 255 / 100% / top-left anchor 9 (@0x46578-@0x466c8);
 *   - the phase/motion/offset walk (@0x466cc-@0x46838).
 *
 *  The integration test drives the real VM opcode (a synthetic SCR_M_216
 *  entry chunk) and the real boot.renderRoom paint path on the software canvas.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');
const PANEL_565 = [82, 81, 74]; // 0x55524a through DM_SetFgColor's 565 pack

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op75 [a,b], op13 delay, op75 [0,0]. */
async function bootWithGradationScript(a, b, delay) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const fnHex = `4b${a.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}0d${delay.toString(16).padStart(2, '0')}4b0000`;
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);
  return { boot, canvas };
}

test('evtlayers3 gradation: op-75 set/free cells and the native phase walk', () => {
  const layers = createEvtLayers3();
  assert.deepEqual(layers.gradation, { on: 0, mode: 0, phase: 0, motion: 0, offset: 0, cell: 0 });
  evtSetGradation3(layers, 1, 1);
  assert.deepEqual(layers.gradation, { on: 1, mode: 1, phase: 1, motion: 0, offset: 0, cell: 0 },
    'loadGradation @0x43a1c-@0x43a24: phase 1, motion 0, offset 0 (the sprite load zeroed the cell)');
  evtSetGradation3(layers, 1, 0);
  assert.equal(layers.gradation.on, 0, 'b1 == 0 frees the layer');
  assert.equal(layers.gradation.phase, 0, 'freeGradation @0x435c0: [em+0x5ac] := 0');
  layers.gradation.cell = 9;
  layers.gradation.offset = 7;
  evtFreeGradation3(layers);
  assert.deepEqual([layers.gradation.cell, layers.gradation.offset], [9, 7], 'the free keeps the stale cells');

  // maxFrame: action 0 -> 2, action 1 -> 0, action 2 -> 1, action 3 -> 0.
  const maxFrameOf = (action) => ({ 0: 2, 1: 0, 2: 1, 3: 0 }[action] ?? -1);
  const st = createEvtLayers3();
  evtSetGradation3(st, 0, 1);
  const trace = [];
  for (let i = 0; i < 45; i += 1) {
    const f = evtGradationFrame3(st, maxFrameOf);
    trace.push([i, f.action, f.cell, f.offset, st.gradation.phase, st.gradation.motion]);
  }
  // phase 1: action 0 walks 0..2; the frame AFTER drawing maxFrame overruns
  // (the stored cell maxFrame+1 is compared, @0x4672c-@0x46758) -> motion 1,
  // phase 2, cell 0.
  assert.deepEqual(trace.slice(0, 5).map((r) => [r[1], r[2], r[4], r[5]]), [
    [0, 0, 1, 0], [0, 1, 1, 0], [0, 2, 2, 1], [1, 0, 2, 1], [1, 0, 2, 1],
  ]);
  // phase 2: offset++ every draw; s8(offset) > 0x22 (34) -> phase 3
  assert.deepEqual(trace[3][3], 0, 'the first phase-2 frame draws offset 0 (then stores 1)');
  assert.deepEqual(trace[37][3], 34);
  assert.equal(trace[37][4], 3, 'phase 3 starts when the stored offset passed 34');
  // phase 3 then walks action 1 -> 2 -> 3 and freezes in phase 4.
  assert.ok(trace.some((r) => r[1] === 2 && r[4] === 3), 'action 2 plays in phase 3');
  assert.ok(trace.some((r) => r[1] === 3 && r[4] === 4), 'action 3 then phase 4');
  const tail = trace.at(-1);
  assert.deepEqual([tail[4], tail[5]], [4, 3], 'phase 4 keeps the last motion and stops advancing the scroll');

  const released = createEvtLayers3();
  evtSetGradation3(released, 1, 1);
  evtReleaseLayers3(released);
  assert.equal(released.gradation.on, 0, 'EventMgr_releaseRes frees the gradation on map load');
});

test('evtlayers3 gradation geometry: mode-1 panels, black masks and the IMG_GRA tile rows', () => {
  const geo = evtGradationGeometry3(1, 240, 400, 8, 16);
  assert.deepEqual(geo.panels, [
    { x: 0, y: 144, w: 32, h: 98 },
    { x: 208, y: 144, w: 32, h: 98 },
  ], 'mode 1 side panels at halfH-0x38, w halfW-0x58, h imgH+0x52');
  assert.equal(geo.panelColor, 0x55524a);
  assert.deepEqual(geo.masks, [
    { x: 0, y: 0, w: 240, h: 144 },
    { x: 0, y: 242, w: 240, h: 158 },
  ], 'black masks above halfH-0x38 and below halfH+0x1a+imgH');
  assert.equal(geo.tiles.length, 62, 'W/imgW+1 = 31 tiles x two rows');
  assert.deepEqual(geo.tiles.slice(0, 4), [
    { x: 0, y: 144, flip: 0x10 }, { x: 0, y: 226, flip: 4 },
    { x: 8, y: 144, flip: 0x10 }, { x: 8, y: 226, flip: 4 },
  ], 'upper row flip 0x10 (@0x465d0/@0x465e0), lower row flip 4 (@0x4664c/@0x46658)');
  assert.deepEqual(geo.sprite, { x: 120, y: 200 }, 'the EVT_07 cell anchor is the LCD centre');
  const flat = evtGradationGeometry3(0, 240, 400, 8, 16);
  assert.deepEqual(flat.panels, [], 'mode 0 skips the side panels');
  assert.deepEqual(flat.masks, geo.masks);
});

test('[P3-S03-03] opcode 75 [1,1] paints the gradation interlude (panels, masks, bands, animated sprite)', async () => {
  const { boot, canvas } = await bootWithGradationScript(1, 1, 0xff);
  const control = await bootWithGradationScript(1, 0, 0xff);

  const first = await boot.renderRoom();
  const flat = await control.boot.renderRoom();
  assert.equal(flat.gradation, null, 'op75 [1,0] frees the layer (nothing is painted)');
  assert.deepEqual(
    { action: first.gradation.action, cell: first.gradation.cell, offset: first.gradation.offset, mode: first.gradation.mode, tiles: first.gradation.tiles, spriteDrawn: first.gradation.spriteDrawn },
    { action: 0, cell: 0, offset: 0, mode: 1, tiles: 62, spriteDrawn: 1 },
    'EventMgr_drawGradation frame 0: EVT_07 cell 0, 31 tiles x 2 rows',
  );
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the interlude changes the frame');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 180), [...PANEL_565, 255], 'mode-1 left panel 0x55524a at [0,144,32,98]');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 235, 180), [...PANEL_565, 255], 'mode-1 right panel at [208,144,32,98]');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 50), [0, 0, 0, 255], 'black mask above halfH-56');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 300), [0, 0, 0, 255], 'black mask below halfH+26+imgH');
  assert.notDeepEqual(pixelAt(canvas.px, LCD_W, 5, 150), [...PANEL_565, 255], 'the IMG_GRA band multiplies over the panel at halfH-56');
  // The upper band is plain (flip 0x10) so it runs dark->white downwards
  // (@0x465d0/@0x465e0); the lower band carries flip 4 (@0x4664c/@0x46658),
  // which GM_DrawImageBlendingClip565 turns into a bottom-up source walk
  // (@0x608e0-@0x608e4 -> @0x618a8, srcY+height-1 at @0x618c0-@0x618cc).
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 144), [0, 0, 0, 255], 'upper band row 0 = source row 0');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 159), [74, 73, 66, 255], 'upper band row 15 = source row 15');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 226), [74, 73, 66, 255], 'lower band row 0 = source row 15 (flip 4)');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 230), [57, 56, 49, 255], 'lower band row 4 = source row 11 (flip 4)');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 241), [0, 0, 0, 255], 'lower band row 15 = source row 0 (flip 4)');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box && box[2] === LCD_W && box[3] > 200, `the interlude covers the LCD width (${JSON.stringify(box)})`);

  // The next EventMgr_Render advances the EVT_07 cell (0,1,2...) at offset 0.
  const cells = [first.gradation.cell];
  for (let i = 0; i < 3; i += 1) cells.push((await boot.renderRoom()).gradation.cell);
  assert.deepEqual(cells, [0, 1, 2, 3], 'one cell per rendered event frame');

  // Walk the whole interlude on a FRESH boot: action 0 (46 cells) -> motion 1 /
  // phase 2 with the vertical scroll -> action 2 -> action 3 -> phase 4.
  const walk = await bootWithGradationScript(1, 1, 0xff);
  const marks = {};
  for (let frame = 0; frame < 132; frame += 1) {
    const g = (await walk.boot.renderRoom()).gradation;
    const st = walk.boot.session.evtLayers.gradation;
    if (frame === 45) marks.action0LastCell = g.cell;
    if (frame === 46) marks.afterPhase1 = [g.action, g.cell, st.phase, st.motion];
    if (frame === 80) marks.scrollEnd = [g.offset, st.phase];
    if (frame === 82) marks.action2Start = [g.action, st.phase];
    if (frame === 122) marks.action3Start = [g.action, st.phase];
  }
  assert.equal(marks.action0LastCell, 45, 'action 0 ends at maxFrame 45');
  assert.deepEqual(marks.afterPhase1, [1, 0, 2, 1], 'overrun @0x46818: motion 1, phase 2, cell 0');
  assert.deepEqual(marks.scrollEnd, [34, 3], 'offset walks to 34 and phase 3 begins at 35 (@0x46770-@0x46790)');
  assert.deepEqual(marks.action2Start, [2, 3], 'phase 3 then plays action 2');
  assert.deepEqual(marks.action3Start, [3, 4], 'action 3 follows; phase 4 is the frozen arm');
  const final = walk.boot.session.evtLayers.gradation;
  assert.deepEqual([final.phase, final.motion, final.offset], [4, 3, 35], 'phase 4 stops the scroll (action 3 maxFrame 0)');
});

test('[P3-S03-03] opcode 75 [_,0] frees the interlude and the next frame matches the never-loaded room', async () => {
  const { boot, canvas } = await bootWithGradationScript(1, 1, 10);
  const control = await bootWithGradationScript(1, 0, 10);
  await boot.renderRoom();
  await control.boot.renderRoom();
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the interlude is visible while loaded');
  let guard = 0;
  while (boot.session.evtLayers.gradation.on && guard < 40) {
    boot.tick(50); control.boot.tick(50);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.gradation.on, 0, 'op75 [0,0] ran freeGradation @0x43594');
  const after = await boot.renderRoom();
  assert.equal(after.gradation, null, 'no interlude layer after the free');
  assert.equal(sha(canvas.px), sha(control.canvas.px), "the freed frame matches the room without the interlude");
});
});

// --- tests/rop3-font-atlas.test.js ---
await __suiteDescribe("rop3-font-atlas", async () => {
/** RoP3 SERVED glyph-atlas oracles — independent of the extraction script.
 *
 * These read the served `public/assets3/font-glyphs.json` directly (the exact
 * artifact src/packs/rop3/core/boot.js feeds createBitmapFont), so a stale staged
 * atlas or a rotated row byte order can never pass them. The three oracles
 * mirror tests/rop2-font-atlas.test.js, adapted to what RoP3 actually is
 * (measured, not assumed):
 *
 *  (a) GEOMETRY: all 2350 syllable cells non-empty and no ink beyond the
 *      Korean advance (columns 11..15 of any row must be 0 — the
 *      unnormalized (right,left) T10115-era rows put ink there);
 *  (b) CONTENT: the mapping layer IS shared and proven bit-for-bit:
 *      raw t/HIT and t/HCT are byte-identical to the RoP2 records (recomputed
 *      here from the raw dumps, never trusting the stamp) and the served
 *      unicodeKeys equal RoP2's served keys. The PIXELS are NOT: RoP3 ships
 *      a fully redrawn 582-cell component bank — 0/2350 syllables match the
 *      RoP1/RoP2 served bitmaps (pinned here as a measured value, mirroring
 *      how RoP2 pinned "component cell 134 differs"). The served atlas must
 *      also NOT be a stale copy of RoP2's bytes (negative control), and the
 *      RAW (unnormalized) recomposition must match nothing (the RoP2
 *      byte-swap defect guard).
 *      The reference recomposition below is written straight from the guest3
 *      disassembly (HF_Initialize @0x63a5c, HF_DrawTextAnchorH2
 *      @0x682cc..0x684f0 + blit @0x687dc) — independent of
 *      scripts/extract_rop3_font.mjs:
 *        idx  = (lead-0xb0)*94 + (trail-0xa1)
 *        j    = BE16(HIT[2*idx]); cho=HCT[(j>>10)&31];
 *             jung=HCT[31+((j>>5)&31)]; jong=HCT[62+(j&31)]
 *        banks (header-declared 0a 0b 05): initial 22*(cho+20*I[22*hf+jung])
 *             @0 (200 cells) | vowel 4400+22*(jung+22*V[row]) (242 cells)
 *             | final 9724+22*(jong+28*F[22*(cho==6||cho==17)+jung]) (140 cells)
 *        V row: 0 no-final; 1 when jong<=7 or >=28; else G4[jong-8],
 *             G4 = the statically initialised int32 table at the font GOT
 *             area 0xa0020+0xa0/+0xf0/+0x140 (three identical drawer copies) = [2,2,2,2,2,2,2,2,1,2,1,1,1,1,1,2,1,2,1,2]
 *             read from libroomofprey3.arm32; I|V|F = t/T10115 split 44/60/44
 *             by the @0x63de0/@0x63df4/@0x63e08 memcpys;
 *        glyph = OR of the three 22-byte cells, each 16-bit row stored
 *             (right,left) (@0x68848 byte0 -> x+8, @0x68880 byte1 -> x) and
 *             swapped to the RFTK (left,right) convention the drawer uses.
 *  (c) STALENESS: `source.extractorVersion` + `source.inputsSha256` over the
 *      raw t/HFK||t/HIT||t/HCT||t/T10115 records, recomputed here from the
 *      extraction dump.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A3 = path.join(ROOT, 'public', 'assets3');
const A2 = path.join(ROOT, 'public', 'assets2');
const R1FONT = path.join(ROOT, 'public', 'assets', 'font.json');
const PAYLOAD = path.join(A3, 'font-glyphs.json');
const ROP3_GLYPHS_EXTRACTOR_VERSION = 'rop3-glyphs-v2';

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };

/** Record indices by NAME (not hardcoded): resolved from the extraction
 *  manifest, the same way scripts/build_rop3_assets.py resolves them. */
function recByName(dirManifest, recDir, name) {
  const man = JSON.parse(fs.readFileSync(dirManifest, 'utf8'));
  const r = man.records.find((x) => x.name === name);
  return r ? readRec(recDir, r.index) : null;
}

const have3 = exists(path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json'))
  && !!recByName(path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json'), R3REC, 't/HFK');
const have2 = exists(R2REC) && !!readRec(R2REC, 1098) && !!readRec(R2REC, 1100);
const PAYLOAD_STAGED = exists(PAYLOAD);
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop3', 'assets'));
function assertPackStaged() {
  assert.ok(PAYLOAD_STAGED,
    'public/assets3/font-glyphs.json is missing although this environment declares the RoP3 pack should exist '
    + '(.analysis/rop3/assets source corpus present). Silently skipping the served-atlas oracles is forbidden: '
    + 'run scripts/stage-rop3-pack.mjs (exit 2 = missing source corpus, 0 = staged) and re-run.');
}
const DEV_SKIP = !have3 || (!PACK_EXPECTED && !PAYLOAD_STAGED);
const HAVE_ROP2 = have2; // the (b) cross-pack anchors need the RoP2 dumps too

const payload = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));
const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
const swapRows = (cell) => {
  const out = new Uint8Array(cell.length);
  for (let i = 0; i < cell.length; i += 2) { out[i] = cell[i + 1]; out[i + 1] = cell[i]; }
  return out;
};
const G4 = [2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2];
// G4 is read from the guest itself where present (the PanicR / Item / AnchorH2
// drawers each index their own copy: ldr r0,[r2,#0xa0|#0xf0|#0x140] off
// GOT 0xa6900 + 0xffff9720 = 0xa0020).
test('G4 equals all three drawer copies in guest3.arm32 (0xa00c0 / 0xa0110 / 0xa0160)', (t) => {
  const bin = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
  if (!exists(bin)) return t.skip('guest3.arm32 not present');
  const b = fs.readFileSync(bin);
  for (const base of [0xa00c0, 0xa0110, 0xa0160]) {
    assert.deepEqual(Array.from({ length: 20 }, (_, k) => b.readInt32LE(base + 4 * k)), G4, `G4 copy @0x${base.toString(16)}`);
  }
  assert.equal(b.readUInt32LE(0x66dc8), 0xe59200a0, 'ldr r0,[r2,#0xa0] @0x66dc8 (PanicR drawer)');
  assert.equal(b.readUInt32LE(0x68390), 0xe5920140, 'ldr r0,[r2,#0x140] @0x68390 (HF_DrawTextAnchorH2)');
});

/** Independent reference composition (from the disassembly header of this
 *  file). Returns {normalized, raw} 22-byte cells. */
function referenceGlyph(tables, idx) {
  const { hfk, hit, hct, t } = tables;
  const I = t.subarray(0, 44); const V = t.subarray(44, 104); const F = t.subarray(104, 148);
  const j = (hit[2 * idx] << 8) | hit[2 * idx + 1];
  const cho = hct[(j >> 10) & 31];
  const jung = hct[31 + ((j >> 5) & 31)];
  const jong = hct[62 + (j & 31)];
  const hf = jong ? 1 : 0;
  const ii = I[22 * hf + jung];
  const vi = !hf ? V[cho] : (jong >= 28 || jong <= 7) ? V[20 + cho] : V[20 * G4[jong - 8] + cho];
  const fi = F[22 * ((cho === 6 || cho === 17) ? 1 : 0) + jung];
  const ini = hfk.subarray(22 * (cho + 20 * ii), 22 * (cho + 20 * ii) + 22);
  const vow = jung ? hfk.subarray(4400 + 22 * (jung + 22 * vi), 4400 + 22 * (jung + 22 * vi) + 22) : new Uint8Array(22);
  const fin = hf ? hfk.subarray(9724 + 22 * (jong + 28 * fi), 9724 + 22 * (jong + 28 * fi) + 22) : new Uint8Array(22);
  const out = new Uint8Array(22);
  for (let b = 0; b < 22; b++) out[b] = ini[b] | vow[b] | fin[b];
  return { normalized: swapRows(out), raw: out };
}

function rawTables() {
  const man3 = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
  return {
    hfk: stripHnf(recByName(man3, R3REC, 't/HFK')),
    hfkRecord: recByName(man3, R3REC, 't/HFK'),
    hit: recByName(man3, R3REC, 't/HIT'),
    hct: recByName(man3, R3REC, 't/HCT'),
    t: recByName(man3, R3REC, 't/T10115'),
  };
}

/* ------------------------------ (a) geometry ----------------------------- */

test('rop3 served atlas geometry: 2350 syllable cells, non-empty, no ink beyond column 10', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.pack, 3, 'served atlas is pack 3');
  assert.equal(p.asciiBytes.length, 1045);
  assert.ok(Array.isArray(p.unicodeKeys) && p.unicodeKeys.length === KS_COUNT);
  const k = Uint8Array.from(p.koreanBytes);
  assert.equal(k.length, KS_COUNT * 22);
  let empty = 0;
  let inkBeyondAdvance = 0;
  const badIdx = [];
  for (let i = 0; i < KS_COUNT; i++) {
    let hasInk = false;
    for (let r = 0; r < 11; r++) {
      const hi = k[i * 22 + r * 2];
      const lo = k[i * 22 + r * 2 + 1];
      if ((hi | lo) !== 0) hasInk = true;
      if (lo & 0x1f) { inkBeyondAdvance++; badIdx.push(p.unicodeKeys[i]); break; }
    }
    if (!hasInk) empty++;
  }
  assert.equal(empty, 0, 'every syllable cell carries ink');
  assert.equal(inkBeyondAdvance, 0, `no cell has ink in columns 11..15 (offenders: ${badIdx.slice(0, 8).join(' ')})`);
});

/* ------------------------------- (b) content ----------------------------- */

test('rop3 served atlas content: mapping layer equals RoP2 (HIT/HCT bytes + 2350 keys), pixels are the measured redraw', { skip: DEV_SKIP || !HAVE_ROP2 }, () => {
  assertPackStaged();
  const p = payload();
  // Recomputed from the RAW dumps, never trusting the staged stamp:
  const raw3 = rawTables();
  const hit2 = readRec(R2REC, 1101);
  const hct2 = readRec(R2REC, 1098);
  assert.deepEqual([...raw3.hit], [...hit2], 't/HIT is byte-identical to the RoP2 record (CP949->Johab mapping shared)');
  assert.deepEqual([...raw3.hct], [...hct2], 't/HCT is byte-identical to the RoP2 record (composition head shared)');
  // Shared mapping -> shared keys, bit-for-bit against the RoP2 SERVED file.
  const a2 = JSON.parse(fs.readFileSync(path.join(A2, 'font-glyphs.json'), 'utf8'));
  assert.deepEqual(p.unicodeKeys, a2.unicodeKeys, '2350 codepoint keys identical to the RoP2 atlas');
  // The pixels: measured and pinned — RoP3's component set is a full redraw.
  const k3 = Uint8Array.from(p.koreanBytes);
  const k2 = Uint8Array.from(a2.koreanBytes);
  let same = 0;
  for (let i = 0; i < KS_COUNT; i++) {
    let eq = true;
    for (let b = 0; b < 22; b++) if (k3[i * 22 + b] !== k2[i * 22 + b]) { eq = false; break; }
    if (eq) same += 1;
  }
  assert.equal(same, 0, 'measured: 0/2350 syllables equal the RoP2 served bitmaps (redrawn HFK generation)');
  // The RoP1 served atlas: the redraw guard must hold there too.
  const a1 = JSON.parse(fs.readFileSync(R1FONT, 'utf8'));
  assert.deepEqual(p.unicodeKeys, a1.unicodeKeys, 'keys also match the RoP1 atlas slot-for-slot');
});

test('rop3 served atlas content: disassembly reference recomposition matches every cell; raw (unrotated-fix) rows match none', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const tables = rawTables();
  const served = Uint8Array.from(payload().koreanBytes);
  let mismatch = 0;
  let rawMatches = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const ref = referenceGlyph(tables, idx);
    let eq = true; let eqRaw = true;
    for (let b = 0; b < 22; b++) {
      const s = served[idx * 22 + b];
      if (s !== ref.normalized[b]) eq = false;
      if (s !== ref.raw[b]) eqRaw = false;
    }
    if (!eq) mismatch++;
    if (eqRaw) rawMatches++;
  }
  assert.equal(mismatch, 0, 'every served syllable cell equals the independent disassembly recomposition');
  assert.equal(rawMatches, 0, 'negative control: the unnormalized (pre-swap) composition matches NO served cell');
});

/* ------------------------------ (c) staleness ---------------------------- */

test('rop3 served atlas staleness: extractor version + inputs hash match the raw records', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  const tables = rawTables();
  assert.equal(p.source?.extractorVersion, ROP3_GLYPHS_EXTRACTOR_VERSION, 'extractor version stamped');
  const inputs = new Uint8Array(tables.hfkRecord.length + tables.hit.length + tables.hct.length + tables.t.length);
  let o = 0;
  for (const r of [tables.hfkRecord, tables.hit, tables.hct, tables.t]) { inputs.set(r, o); o += r.length; }
  assert.equal(p.source?.inputsSha256, createHash('sha256').update(inputs).digest('hex'),
    'inputsSha256 matches the raw t/HFK||t/HIT||t/HCT||t/T10115 records (stale staged atlas fails here)');
  assert.equal(p.source?.geometry?.banks?.vowel?.base, 4400, 'bank geometry stamped (10x20|11x22|5x28)');
  // And the atlas must be consumable by the shared drawer with real glyphs.
  const font = createBitmapFont(p);
  assert.equal(font.glyphForChar('가').kind, 'korean');
  assert.ok(font.glyphForChar('감').bytes.some((b) => b !== 0));
});
});

// --- tests/rop3-font.test.js ---
await __suiteDescribe("rop3-font", async () => {
  const ROP3_GLYPHS_EXTRACTOR_VERSION = __imp_5_ROP3_GLYPHS_EXTRACTOR_VERSION;
/** GAME-PACK 3 (RoP3) shell FONT proofs (node only).
 *
 *  Forks the RoP2 font/text pair to pack 3 (HFK grew 7929 -> 12813, 582-cell
 *  banks, T10115 [I|V|F] tail, HEIGHT_HAN still 11). The headline oracle is the
 *  BYTE-SWAP PROOF by READING BACK BLITTED CELLS — the defect this project
 *  already hit once in RoP1's atlas (2332/2350 cells stored byteswapped). The
 *  proof does NOT eyeball pixels: it composes a syllable two ways straight from
 *  the raw records (MSB-first-normalized vs the raw right-left row order),
 *  BLITS each through the REAL shared `createBitmapFont.drawGlyph` into a pixel
 *  grid, and reads the grid back — the served atlas must equal the normalized
 *  blit and must NOT equal the swapped blit wherever the two differ. A swapped
 *  served atlas fails. Plus the served-atlas staleness/geometry checks and the
 *  fail-closed cases (which throw before mutating). Corpus-presence rule as in
 *  tests/rop3-boot.test.js.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const A3 = path.join(ROOT, 'public', 'assets3');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const man3 = exists(R3MAN) ? JSON.parse(fs.readFileSync(R3MAN, 'utf8')) : null;
function readRaw(name) {
  const r = man3 && man3.records.find((x) => x.name === name);
  if (!r) return null;
  const pfx = String(r.index).padStart(4, '0');
  const f = exists(R3REC) ? fs.readdirSync(R3REC).find((x) => x.startsWith(`${pfx}-`)) : null;
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const PAYLOAD = path.join(A3, 'font-glyphs.json');
const HAVE_RECORDS = !!readRaw('t/HFK') && !!readRaw('t/HIT') && !!readRaw('t/HCT') && !!readRaw('t/T10115');
const HAVE_SERVED = exists(PAYLOAD);
const DEV_SKIP = !(HAVE_RECORDS && HAVE_SERVED);

const stripHnf = (b) => b.subarray(b[3] === 0x00 ? 9 : 6);
function rawTables() {
  return { hfk: stripHnf(readRaw('t/HFK')), hit: readRaw('t/HIT'), hct: readRaw('t/HCT'), t: readRaw('t/T10115') };
}
const served = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));

/** Blit one 22-byte cell through the REAL drawer and read back the lit pixels. */
function blitPixels(cellBytes) {
  const px = new Set();
  const ctx = { fillStyle: '', fillRect: (x, y, w, h) => { for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) px.add(`${x + dx},${y + dy}`); } };
  // a one-char Korean glyph via a synthetic payload so drawGlyph takes the
  // korean path with exactly this cell:
  const font = createBitmapFont(synthPayload(cellBytes));
  font.drawGlyph(ctx, '가', 0, 0, '#fff');
  return px;
}
function synthPayload(cellBytes) {
  const p = served();
  const koreanBytes = [...p.koreanBytes];
  const idx = ksIndexForPair(0xb0, 0xa1); // '가'
  for (let b = 0; b < 22; b++) koreanBytes[idx * 22 + b] = cellBytes[b];
  return { ...p, pack: 3, koreanBytes };
}

/* --------------------------- (0) pack-3 shape ---------------------------- */

test('RoP3 font: served atlas is pack 3, 2350 cells, HEIGHT_HAN still 11, 582-cell banks', { skip: DEV_SKIP }, () => {
  const p = served();
  assert.equal(p.pack, 3);
  assert.equal(p.source.extractorVersion, ROP3_GLYPHS_EXTRACTOR_VERSION);
  assert.equal(p.koreanBytes.length, KS_COUNT * 22);
  assert.equal(ROP3_NATIVE_METRICS.koreanRows, 11, 'HEIGHT_HAN = 11');
  assert.equal(p.metrics.koreanAdvance, 11);
  const t = rawTables();
  assert.equal(t.hfk.length, HFK_PAYLOAD_BYTES, 'raw t/HFK payload is 582*22 = 12804');
  assert.deepEqual(HFK_BANKS.initial, { cells: 200, base: 0, variantStride: 20 });
  assert.deepEqual(HFK_BANKS.vowel, { cells: 242, base: 4400, variantStride: 22 });
  assert.deepEqual(HFK_BANKS.final, { cells: 140, base: 9724, variantStride: 28 });
  assert.ok(isRoP3GlyphPayload(p) && isRoP3FontRenderable(p));
});

test('RoP3 font.json audit: t/HFK 12813 bytes, HIT/HCT identicalToRoP2 true', { skip: !exists(path.join(A3, 'font.json')) }, () => {
  const audit = decodeRoP3Font(JSON.parse(fs.readFileSync(path.join(A3, 'font.json'), 'utf8')));
  assert.equal(audit.tables['t/HFK'].size, 12813, 'HFK grew 7929 -> 12813');
  assert.equal(audit.korean.cells, 582);
  assert.equal(audit.hit.identicalToRoP2, true);
  assert.equal(audit.hct.identicalToRoP2, true);
  assert.equal(audit.textRenderAvailable, false, 'the AUDIT is not the renderable payload');
});

/* ------------------- (1) BYTE-SWAP PROOF via blit read-back -------------- */

test('BYTE-SWAP GUARD (read-back): served cells equal the normalized blit and a swapped cell blits DIFFERENTLY', { skip: DEV_SKIP }, () => {
  const tables = rawTables();
  const k = Uint8Array.from(served().koreanBytes);
  let asymmetric = 0;
  let checked = 0;
  let readBack = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const raw = rop3NativeGlyphBytesRaw(tables, idx); // native rows stored (right,left)
    const norm = rop3NormalizeHfkRows(raw); // MSB-first (left,right) the drawer blits
    // (1) the SERVED cell must equal the NORMALIZED recomposition, byte for byte
    const servedCell = k.subarray(idx * 22, idx * 22 + 22);
    assert.deepEqual([...servedCell], [...norm], `served atlas != normalized recomposition at idx ${idx}`);
    // (2) the raw (right,left) rows must be a DIFFERENT byte pattern wherever
    //     the cell is row-asymmetric — that difference is the swap defect.
    let rowAsym = false;
    for (let r = 0; r < 11 && !rowAsym; r++) if (raw[2 * r] !== raw[2 * r + 1]) rowAsym = true;
    if (rowAsym) asymmetric += 1;
    checked += 1;
    // (3) READ BACK through the REAL drawer for a strong sample: the swapped rows
    //     light a different pixel set than the normalized ones (never eyeballed).
    if (rowAsym && (idx % 61) === 0 && readBack < 60) {
      readBack += 1;
      const gridNorm = blitPixels(norm);
      const gridRaw = blitPixels(raw);
      const same = gridNorm.size === gridRaw.size && [...gridNorm].every((p) => gridRaw.has(p));
      assert.ok(!same, `blit read-back: idx ${idx} normalized vs swapped must differ`);
    }
  }
  assert.equal(checked, KS_COUNT);
  assert.ok(asymmetric > 2000, `${asymmetric}/${KS_COUNT} syllables have row-asymmetric ink: a byteswapped atlas would misblit them`);
  assert.ok(readBack >= 30, `read-back sample of ${readBack} asymmetric cells through the real drawer ran`);
});

/* --------------------------- (2) no off-advance ink ---------------------- */

test('byte-swap geometry: every served cell keeps ink within the Korean advance (cols 0..9)', { skip: DEV_SKIP }, () => {
  const k = Uint8Array.from(served().koreanBytes);
  let violations = 0;
  for (let i = 0; i < KS_COUNT; i++) {
    for (let r = 0; r < 11; r++) {
      const low = k[i * 22 + r * 2 + 1]; // the right 5 columns live in bits 0..4
      if (low & 0x1f) violations += 1;
    }
  }
  assert.equal(violations, 0, 'no cell paints columns 11..15 (the unnormalized swap would)');
});

/* ------------------------- (3) served CP949 desync guard ----------------- */

test('rop3Cp949GlyphBytes: byte-exact lookup + a stale key throws (never fabricates)', { skip: DEV_SKIP }, () => {
  const p = served();
  const g = rop3Cp949GlyphBytes(p, 0xb0, 0xa1); // '가'
  assert.equal(g.char, '가');
  assert.equal(g.bytes.length, 22);
  const bad = structuredClone(p);
  bad.unicodeKeys[ksIndexForPair(0xb0, 0xa1)] = '나';
  assert.throws(() => rop3Cp949GlyphBytes(bad, 0xb0, 0xa1), /glyph desync/);
  assert.throws(() => rop3Cp949GlyphBytes({ pack: 2 }, 0xb0, 0xa1), TypeError, 'served payload required');
});

/* ------------------------------ (4) CTT 33 -> 25 ------------------------- */

test('RoP3 t/CTT shrank to 25 bytes / 6 escapes; palette derived, not copied from RoP2', { skip: !readRaw('t/CTT') }, () => {
  const ctt = readRaw('t/CTT');
  assert.equal(ctt.length, 25, 'CTT is 25 bytes (RoP2 was 33)');
  assert.equal(ctt[0], 6, 'six escape chars');
  const map = rope3ColorFromCtt(ctt);
  assert.deepEqual(Object.keys(map).sort(), ['&', '$', '{', '|', '}', '\\'].sort());
  // the drawer's palette must EQUAL the record-derived map (not a copied guess)
  assert.deepEqual({ ...ROPE3_COLOR }, { ...map }, 'ROPE3_COLOR is derived from the shipped t/CTT, byte-exact');
  assert.equal(map['&'], '#c7c1b8');
  assert.equal(map['|'], '#ab5636');
  // dropped escapes from RoP2 -> plain glyphs here
  const toks = tokenizeRoP3("'\"").filter((t) => t.type === 'color');
  assert.equal(toks.length, 0, "' and \" are NOT colour sets in RoP3");
});

/* ------------------------------- (5) staleness --------------------------- */

test('served atlas inputs hash matches the raw records; a recomputed hash of tampered bytes differs', { skip: DEV_SKIP }, () => {
  const t = rawTables();
  const hfkRec = readRaw('t/HFK');
  const inputs = new Uint8Array(hfkRec.length + t.hit.length + t.hct.length + t.t.length);
  let o = 0;
  for (const part of [hfkRec, t.hit, t.hct, t.t]) { inputs.set(part, o); o += part.length; }
  assert.equal(served().source.inputsSha256, createHash('sha256').update(inputs).digest('hex'));
});

/* ------------------------------ (6) fail-closed -------------------------- */

test('fail-closed: bad tables / out-of-range index throw BEFORE producing a glyph (no mutation)', { skip: DEV_SKIP }, () => {
  assert.throws(() => rop3NativeGlyphBytesRaw({ hfk: new Uint8Array(10), hit: new Uint8Array(4700), hct: new Uint8Array(93), t: new Uint8Array(148) }, 0), /raw t\/HFK payload/);
  assert.throws(() => rop3NativeGlyphBytesRaw(rawTables(), -1), /index out of range/);
  assert.throws(() => rop3NativeGlyphBytesRaw(rawTables(), KS_COUNT), /index out of range/);
  assert.throws(() => rop3NativeGlyphBytesRaw({ hfk: new Uint8Array(HFK_PAYLOAD_BYTES), hit: new Uint8Array(10), hct: new Uint8Array(93), t: new Uint8Array(148) }, 5), /t\/HIT/);
  assert.throws(() => decodeRoP3Font({ tables: {} }), /t\/HFE must be HNF ASCII/);
  assert.throws(() => rope3ColorFromCtt(new Uint8Array([0x08, 1, 2, 3])), /!= 1 \+ 8\*4/);
  assert.equal(isRoP3GlyphPayload({ ...served(), pack: 2 }), false);
});
});

// --- tests/rop3-gameover-collection-playtime.test.js ---
await __suiteDescribe("rop3-gameover-collection-playtime", async () => {
  const createRoP3SavesAdapter = __imp_6_createRoP3SavesAdapter;
/** Game-over collection saving playtime banking verification (S17-V01).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - QuickSave_OnMsgOpen @0x530cc: calls GameFrame_PlaytimePause(1) at
 *    0x53134-0x53138 once when opening, banking elapsed time into _lPlayTime.
 *  - EventMgr_Render @0x4bfe4: 0x4c008-0x4c014 resumes a paused play clock on
 *    the following collection render.
 *  - GameData_saveKGameData @0x4e714: 0x4e85c-0x4e878 reads _lPlayTime, clamps
 *    it through GameFrame_PlaytimeForRank, stores the clamped value back and
 *    writes kg_h+0xb9. It does NOT pause or bank the live clock again at the write.
 */


function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

test('S17-V01: flushCollectionSave requests foldPlaytimeForSave with pause: false', () => {
  let foldOpts = null;
  const session = {
    foldPlaytimeForSave: (opts) => { foldOpts = opts; },
    saveGameState: () => ({ game: {}, profile: {} }),
  };

  const adapter = createRoP3SavesAdapter({
    session,
    storage: fakeStorage(),
  });

  adapter.flushCollectionSave({});
  assert.deepEqual(
    foldOpts,
    { pause: false },
    'flushCollectionSave must request foldPlaytimeForSave with pause: false (GameData_saveKGameData @0x4e714 does not bank live clock)',
  );
});

test('S17-V01: collection autosave preserves opening bank without re-banking modal dwell', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 64000, rankTimeMs: 0 };

  // 1. QuickSave_OnMsgOpen @0x53138 banks playtime when modal opens
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 64000);

  // 2. EventMgr_Render @0x4c008 / host slice resumes clock during modal
  playtimePauseRoP3(clock, game, 0);
  playtimeAdvanceRoP3(clock, 100);

  // 3. Collection save write with pause: false avoids re-banking the 100ms
  const foldOpts = { pause: false };
  if (foldOpts?.pause !== false) {
    playtimePauseRoP3(clock, game, 1);
  }
  foldPlaytimeForSaveRoP3(game);

  assert.equal(
    game.playTimeMs,
    64000,
    'native GameData_saveKGameData @0x4e85c-0x4e878 saves the banked 64000ms, not 64100ms',
  );
});

test('S17-V01: host foldPlaytimeForSave preserves zero-parameter signature while accepting options', () => {
  const appSrc = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
  const match = appSrc.match(/foldPlaytimeForSave\(\) \{[\s\S]*?\n {6}\},/);
  assert.ok(match, 'foldPlaytimeForSave definition found in src/app.js');

  let paused = 0;
  let folded = 0;
  const playtimePauseRoP3 = () => { paused += 1; };
  const foldPlaytimeForSaveRoP3 = () => { folded += 1; };
  const rop3PlayClock = {};
  const rop3 = { session: { game: {} } };
  const canvas = { dataset: {} };

  // Evaluate the extracted method in a factory context
  const factory = new Function(
    'playtimePauseRoP3', 'foldPlaytimeForSaveRoP3', 'rop3PlayClock', 'rop3', 'canvas',
    `return { ${match[0]} };`,
  );
  const host = factory(playtimePauseRoP3, foldPlaytimeForSaveRoP3, rop3PlayClock, rop3, canvas);

  assert.equal(host.foldPlaytimeForSave.length, 0, 'seam must declare zero formal parameters');

  // 1. With { pause: false }, playtimePauseRoP3 is skipped:
  host.foldPlaytimeForSave({ pause: false });
  assert.equal(paused, 0, 'host foldPlaytimeForSave({ pause: false }) does not pause/re-bank clock');
  assert.equal(folded, 1, 'host foldPlaytimeForSave({ pause: false }) folds game playtime');

  // 2. With no args, playtimePauseRoP3 is invoked:
  host.foldPlaytimeForSave();
  assert.equal(paused, 1, 'host foldPlaytimeForSave() pauses/banks clock by default');
  assert.equal(folded, 2, 'host foldPlaytimeForSave() folds game playtime');
});
});

// --- tests/rop3-gameover-endings-faithful.test.js ---
await __suiteDescribe("rop3-gameover-endings-faithful", async () => {
/** Pack-3 GAME OVER, ENDINGS and CREDITS compared end to end:
 *  - the gameover kinds and their screens (5 states, 81 frames, 1 shared screen)
 *  - the ending write and gallery unlock (op18 / op95, bank _switchEnd @0x9fa78,
 *    readers: gallery grid, percent floor(100*n/360), title continue gate)
 *  - the credits roll (t/T_S slot 7 entry 0, line pitch 15, normalStep 3, fastStep 15,
 *    threshold with heightHan @0xbce8c, 1-frame impulse + 5 bonus, non-skippable, 8 bands)
 *  - the restart carry-over (kg_h 202B in full + coll items 166..169 @0x4e950)
 *  - the title continue (isLoadGDExist @0x4d53c checks kg_h, dg_u, it_e; save-endings flush)
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 * All ARM jump tables start at PC+8; addls+4 is the DEFAULT arm, never case 0.
 *
 * Disagreements first and loudly — all three now FIXED (move-back-means lines
 * in section 8):
 *  - D1 FIXED: the adapter mounts the collection QuikSave modal on frame 81
 *    (busy 0x12 width 80 -> step-2 kg_h write -> done 0x13 width 240).
 *  - D2 FIXED: compPercent is recomputed from the live banks at save time
 *    (floor(100*sum/360)); the carried g.compPercent is never the save value.
 *  - D3 FIXED: roP3GameOverDismiss accepts only the step-1 acknowledgement
 *    (em+0x503 = 4); an earlier key is consumed.
 */

// Native-parity suite: pin the ORIGINAL 3/74/4 (81-frame) gameover timeline;
// ROP3-B30 widens the state-0 fade and ROP3-B29 skips the cleanup frame.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-gameover-endings-faithful', 'native-words.json'), 'utf8'));

const u32text = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SRC = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  ROP3_GAMEOVER_TIMING,
  ROP3_GAMEOVER_ART,
  ROP3_GAMEOVER_SPRITE,
  ROP3_GAMEOVER_STATE,
  modEndingId,
  createRoP3GameOverState,
  advanceRoP3GameOver,
  roP3GameOverDismiss,
  roP3GameOverRenderFrame,
  roP3GameOverRunToModal,
  validateRoP3GameOverSprite,
  paintRoP3GameOverPlan,
  endingUnlockCascade,
} = await import("../../../src/packs/rop3/render/gameover.js");

const { parseSpriteRecord3, drawSpriteCell3 } = await import("../../../src/packs/rop3/render/sprite.js");
const { decodeStaged, makeSoftwareCanvas, changedBox } = await import("../../helpers/rop2-pixel-oracle.mjs");

const {
  ROP3_CREDITS_ART,
  ROP3_CREDITS_EM,
  ROP3_CREDITS_TIMING,
  ROP3_CREDITS_LCD,
  rop3CreditsThreshold,
  createRoP3CreditsState,
  stepRoP3Credits,
  roP3CreditsKeyPress,
  describeRoP3CreditsDraw,
  validateRoP3CreditsAssets,
} = await import("../../../src/packs/rop3/render/credits.js");

const {
  PROFILE_SAVE_FIELDS,
  RUN_SAVE_FIELDS,
  ITEM_SAVE_FIELDS,
  PROFILE_SAVE_BYTES,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  RESTART_CARRYOVER_FIELDS,
  COLL_ITEM_MIN,
  COLL_ITEM_MAX,
  isCollItemRop3,
  encodeProfileSave,
  decodeProfileSave,
  encodeRunSave,
  decodeRunSave,
  applyLoad,
} = await import("../../../src/packs/rop3/core/saves.js");

const {
  projectProfileSave,
  createRoP3SavesAdapter,
} = await import("../../../src/packs/rop3/ui/saves.js");

const {
  computeRoP3CompPercent,
  ROP3_COMP_PERCENT_DENOMINATOR,
} = await import("../../../src/packs/rop3/core/checkpoint.js");

const {
  createRoP3GameOverAdapter,
  createRoP3CreditsAdapter,
} = await import("../../../src/packs/rop3/ui/index.js?__m=7");

const { RoP3GameSession } = await import("../../../src/packs/rop3/core/vm.js");
const { ROP3_PACK } = await import("../../../src/game/registry.js");

/* ========================================================================== */
/* 1. ARM Jump Tables PC+8 Confirmations                                      */
/* ========================================================================== */

test('1.1 ARM jump table: EventMgr_onFunctions @0x4ac58 (PC+8: base 0x4ac88, default @0x4ac84)', () => {
  assert.equal(u32text(0x4ac7c), 0xe350006a, 'cmp r0,#0x6a @0x4ac7c (opcodes 0..106)');
  assert.equal(u32text(0x4ac80), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4ac80 (table base 0x4ac88 = PC+8)');
  assert.equal(u32text(0x4ac84), 0xea00006e, 'fall-through @0x4ac84 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4ac84), 0x4ae44, 'DEFAULT -> @0x4ae44 (yield epilogue)');
  // Key arms for gameover, credits, ending unlock
  assert.equal(branchTarget(0x4ac88 + 18 * 4), 0x4b30c, 'idx 18 -> @0x4b30c (op18 gameover)');
  assert.equal(branchTarget(0x4ac88 + 30 * 4), 0x4b100, 'idx 30 -> @0x4b100 (op30 staff roll / credits)');
  assert.equal(branchTarget(0x4ac88 + 95 * 4), 0x4aebc, 'idx 95 -> @0x4aebc (op95 ending unlock + quicksave)');
});

test('1.2 ARM jump table: GameData_loadDataType @0x4e920 (PC+8: base 0x4e940, default @0x4e93c)', () => {
  assert.equal(u32text(0x4e934), 0xe3540003, 'cmp r4,#3 @0x4e934 (modes 0..3)');
  assert.equal(u32text(0x4e938), 0x908ff104, 'addls pc,pc,r4,lsl#2 @0x4e938 (table base 0x4e940 = PC+8)');
  assert.equal(u32text(0x4e93c), 0xea00001c, 'fall-through @0x4e93c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4e93c), 0x4e9b4, 'DEFAULT -> @0x4e9b4 (pop {r4, pc})');
  assert.equal(branchTarget(0x4e940), 0x4e980, 'case 0 -> @0x4e980 (New Game)');
  assert.equal(branchTarget(0x4e944), 0x4e96c, 'case 1 -> @0x4e96c (Continue: full restore)');
  assert.equal(branchTarget(0x4e948), 0x4e950, 'case 2 -> @0x4e950 (Restart: carryover + filter)');
  assert.equal(branchTarget(0x4e94c), 0x4e980, 'case 3 -> @0x4e980 (New Game)');
});

test('1.3 ARM jump table: GameData_saveType @0x4f144 (PC+8: base 0x4f154, default @0x4f150)', () => {
  assert.equal(u32text(0x4f148), 0xe3500004, 'cmp r0,#4 @0x4f148 (types 0..4)');
  assert.equal(u32text(0x4f14c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4f14c (table base 0x4f154 = PC+8)');
  assert.equal(u32text(0x4f150), 0xea000012, 'fall-through @0x4f150 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4f150), 0x4f1a0, 'DEFAULT -> @0x4f1a0 (pop {r4, pc})');
  assert.equal(branchTarget(0x4f154), 0x4f180, 'case 0 -> @0x4f180 (full: incSaveCnt, kg_h, dg_u, it_e)');
  assert.equal(branchTarget(0x4f160), 0x4f170, 'case 3 -> @0x4f170 (kg_h only: collection save -> @0x4e714)');
});

test('1.4 native drawGameOver @0x442a8 uses conditional branches, NOT an addls jump table', () => {
  assert.equal(u32text(0x442ec), 0xe5d72503, 'ldrb r2,[r7,#0x503] @0x442ec (reads state byte em+0x503)');
  assert.equal(u32text(0x442f8), 0xe3580001, 'cmp r8,#1 @0x442f8');
  assert.equal(branchTarget(0x442fc), 0x44460, 'beq @0x44460 (state 1: SPRITES)');
  assert.equal(u32text(0x44300), 0xe3580002, 'cmp r8,#2 @0x44300');
  assert.equal(branchTarget(0x44304), 0x443b4, 'beq @0x443b4 (state 2: FADE_OUT)');
  assert.equal(u32text(0x44308), 0xe1580006, 'cmp r8,r6 @0x44308 (r6=0)');
  assert.equal(branchTarget(0x4430c), 0x44368, 'beq @0x44368 (state 0: FADE_IN)');
  assert.equal(u32text(0x44314), 0xe3510002, 'cmp r1,#2 @0x44314');
  assert.equal(branchTarget(0x44318), 0x44358, 'bgt @0x44358 (states 3/4: black only, no draw)');
});

/* ========================================================================== */
/* 2. Gameover Presentation & Timing (5 States, 81 Frames, 1 Screen)          */
/* ========================================================================== */

test('2.1 native gameover state budgets match port ROP3_GAMEOVER_TIMING', () => {
  assert.equal(u32text(0x443a8), 0xe3a06002, 'mov r6,#2 @0x443a8 (state 0 limit = 2 -> 3 frames)');
  assert.equal(u32text(0x444f8), 0xc3a06002, 'movgt r6,#2 @0x444f8 (state 1 action limit = 2 -> 3 actions)');
  assert.equal(u32text(0x44454), 0xe3a06003, 'mov r6,#3 @0x44454 (state 2 limit = 3 -> 4 frames)');
  assert.deepEqual(Array.from(ROP3_GAMEOVER_TIMING.stateLimits), [2, 2, 3, 0, 0]);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Frames, 3);
  assert.equal(ROP3_GAMEOVER_TIMING.state1Frames, 74, '8 + 33 + 33 = 74 frames');
  assert.equal(ROP3_GAMEOVER_TIMING.state2Frames, 4);
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81, '3 + 74 + 4 = 81 frames before QuickSave_OnMsgOpen(1)');
});

test('2.2 native gameover alpha formulas: state0 (100 - 20*counter) and state2 (min(40*counter, 100))', () => {
  assert.equal(u32text(0x44374), 0xe3e0c013, 'mvn r12,#0x13 @0x44374 (-20)');
  assert.equal(u32text(0x44390), 0xe28cc064, 'add r12,r12,#0x64 @0x44390 (+100)');
  assert.equal(u32text(0x443d0), 0xe3a01028, 'mov r1,#0x28 @0x443d0 (40)');
  assert.equal(u32text(0x44424), 0xe35c0064, 'cmp r12,#0x64 @0x44424');
  assert.equal(u32text(0x44428), 0xa3a0c064, 'movge r12,#0x64 @0x44428 (clamp to 100)');
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(0), 100);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(1), 80);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(2), 60);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(0), 0);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(1), 40);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(2), 80);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(3), 100);
});

test('2.3 native gameover draws one screen for all ids: strip i/IMG_GO_GRA + sprite s/SPR_GOV, NO title card', () => {
  assert.equal(u32text(0x44178), 0xe1db90b2, 'ldrh sb,[fp,#2] @0x44178 (strip width 18)');
  assert.equal(u32text(0x441e0), 0xe3a0207f, 'mov r2,#0x7f @0x441e0 (alpha 127)');
  assert.equal(ROP3_GAMEOVER_ART.strip.name, 'i/IMG_GO_GRA');
  assert.equal(ROP3_GAMEOVER_ART.strip.width, 18);
  assert.equal(ROP3_GAMEOVER_ART.strip.height, 137);
  assert.equal(ROP3_GAMEOVER_ART.sprite.definition, 's/SPR_GOV');
  assert.equal(ROP3_GAMEOVER_ART.sprite.container, 'i/MGR_GOV');
  assert.equal(ROP3_GAMEOVER_ART.drawFlags, 0x12);
  assert.deepEqual(Array.from(ROP3_GAMEOVER_SPRITE.cells), [8, 33, 33]);
  assert.deepEqual(Array.from(ROP3_GAMEOVER_SPRITE.maxFrames), [7, 32, 32]);
  // Proven via runToModal: all drawn frames carry no title card op
  const run = roP3GameOverRunToModal({ endingRaw: 5 });
  assert.equal(run.totalFrames, 81);
  for (const f of run.frames) {
    assert.equal(f.draws.some((d) => d.kind === 'text' || d.kind === 'title'), false,
      'native gameover draws no ending title text');
  }
});

/* -- [P3-C36] the s/SPR_GOV / i/MGR_GOV blit ------------------------------- */

function loadGovAssets() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const childImages = (name) => (records.get(name).imageIds || []).map((id) => {
    const img = images.get(id);
    return { ...decodeStaged(img.src), __id: img.src };
  });
  const raw = spritesJson.sprites.find((s) => s.name === 's/SPR_GOV' && s.payloadHex);
  const rec = parseSpriteRecord3(
    Uint8Array.from(String(raw.payloadHex).match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GOV');
  return {
    strip: decodeStaged(images.get(records.get('i/IMG_GO_GRA').imageIds[0]).src),
    rec,
    kids: childImages('i/MGR_GOV'),
  };
}

test('2.4 [P3-C36] states 1-2 blit s/SPR_GOV (SP_drawSprite) at live CX/CY, flags 0x12, BEFORE drawGra', () => {
  assert.equal(u32text(0x4395c), 0xeb012045, 'bl SP_loadSpResS @0x4395c');
  assert.equal(branchTarget(0x4395c), 0x8ba78, 'SP_loadSpResS');
  assert.equal(P3BIN.toString('latin1', 0x9fe10, 0x9fe19), 's/SPR_GOV');
  assert.equal(P3BIN.toString('latin1', 0x9fe20, 0x9fe29), 'i/MGR_GOV');
  assert.equal(u32text(0x44484), 0xe1d5c4f8, 'state 1 CX = ldrsh [lcdG,#0x48] @0x44484');
  assert.equal(u32text(0x44494), 0xe1d5e4fa, 'state 1 CY = ldrsh [lcdG,#0x4a] @0x44494');
  assert.equal(u32text(0x44498), 0xe3a0c012, 'state 1 flags = 0x12 @0x44498');
  assert.equal(branchTarget(0x444a4), 0x8af58, 'state 1 SP_drawSprite @0x444a4');
  assert.equal(branchTarget(0x444b0), 0x4414c, 'state 1 drawGra after the sprite @0x444b0');
  assert.equal(u32text(0x443bc), 0xe1a02008, 'state 2 action = state byte @0x443bc');
  assert.equal(u32text(0x443d8), 0xe1d534f8, 'state 2 CX @0x443d8');
  assert.equal(u32text(0x443e4), 0xe1d5c4fa, 'state 2 CY @0x443e4');
  assert.equal(u32text(0x443f8), 0xe3a0c012, 'state 2 flags 0x12 @0x443f8');
  assert.equal(branchTarget(0x44400), 0x8af58, 'state 2 SP_drawSprite @0x44400');
  assert.equal(branchTarget(0x44414), 0x4414c, 'state 2 drawGra after the sprite @0x44414');
  assert.ok(0x444a4 < 0x444b0 && 0x44400 < 0x44414, 'straight-line order: sprite before drawGra');

  const art = loadGovAssets();
  assert.deepEqual(art.kids.map((k) => [k.width, k.height]), [[63, 142], [2, 10], [119, 25]],
    'i/MGR_GOV children in manifest order');
  const assets = { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec }, spriteImages: { GOV: art.kids } };
  const run = roP3GameOverRunToModal({ endingRaw: 13 });
  let spriteOps = 0;
  let state1Parts = 0;
  let state2Parts = 0;
  for (const plan of run.frames) {
    const audit = paintRoP3GameOverPlan(makeSoftwareCanvas(240, 400).ctx, plan, assets);
    const sprites = audit.ops.filter((o) => o.kind === 'sprite');
    const stripAt = audit.ops.findIndex((o) => o.kind === 'gm-strip');
    if (plan.state === 1 || plan.state === 2) {
      assert.equal(sprites.length, 1, `state ${plan.state} frame draws exactly one sprite op`);
      const at = audit.ops.findIndex((o) => o.kind === 'sprite');
      assert.ok(at < stripAt, 'sprite op precedes the drawGra strip');
    } else {
      assert.equal(sprites.length, 0, 'state 0 draws no sprite op');
    }
    for (const o of sprites) {
      spriteOps += 1;
      const want = drawSpriteCell3(art.rec, [{ children: art.kids }],
        { action: o.action, dir: 0, cell: o.cell, x: 120, y: 200, flags: 0x12 });
      assert.equal(o.parts, want.parts.length, `action ${o.action} cell ${o.cell} parts`);
      if (plan.state === 1) state1Parts += o.parts; else state2Parts += o.parts;
    }
  }
  assert.equal(spriteOps, 78, '74 state-1 + 4 state-2 blits');
  assert.equal(state1Parts, 177, 'state 1 total parts');
  assert.equal(state2Parts, 12, 'state 2 total parts break');

  const frameFor = (state, action, cell) => {
    const s = createRoP3GameOverState(13);
    s.state = state; s.spriteAction = action; s.spriteCell = cell; s.counter = 0;
    return roP3GameOverRenderFrame(s, {});
  };
  const diffBox = (plan, region) => {
    const a = makeSoftwareCanvas(240, 400);
    const b = makeSoftwareCanvas(240, 400);
    paintRoP3GameOverPlan(a.ctx, plan, assets);
    paintRoP3GameOverPlan(b.ctx, { ...plan, draws: plan.draws.filter((d) => d.kind !== 'sprite') }, assets);
    const box = changedBox(a.px, b.px, 240, 400);
    assert.ok(box, 'the sprite blit changes pixels');
    assert.ok(box[0] >= region[0] && box[1] >= region[1]
      && box[0] + box[2] <= region[0] + region[2] && box[1] + box[3] <= region[1] + region[3],
      `sprite box ${JSON.stringify(box)} inside ${JSON.stringify(region)}`);
    return box;
  };
  const box07 = diffBox(frameFor(1, 0, 7), [72, 78, 63, 142]);
  assert.ok(box07[1] + box07[3] > 189, 'action0/cell7 reaches below the strip (rows 189..219)');
  const box11 = diffBox(frameFor(1, 1, 1), [59, 78, 119, 143]);
  assert.ok(box11[1] + box11[3] > 189, 'action1/cell1 reaches below the strip');
});

test('2.5 [P3-C36] missing i/MGR_GOV throws before any canvas write', () => {
  const art = loadGovAssets();
  const s = createRoP3GameOverState(13);
  s.state = 1; s.spriteAction = 0; s.spriteCell = 7;
  const plan = roP3GameOverRenderFrame(s, {});
  const log = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#000000',
    save() { log.push('save'); },
    restore() { log.push('restore'); },
    fillRect() { log.push('fillRect'); },
    drawImage() { log.push('drawImage'); },
  };
  assert.throws(() => paintRoP3GameOverPlan(ctx, plan, { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec } }),
    /i\/MGR_GOV missing/);
  assert.deepEqual(log, [], 'no canvas write before the fail-closed throw');
});

test('2.6 [P3-C36] the drawGra strip is the GM_DrawEffect 565 blending leaf: every state-1 frame is word-exact vs the ORIGINAL', () => {
  // EventMgr_drawGra @0x4414c: per tile GM_DrawEffect @0x44240 (flip 0x10, angle 0, 100/100, blend 0,
  // alpha 0x7f, sel 5, anchor 9) -> GM_DrawEffectClip: alpha != 0xff -> GM_DrawImageBlendingRotateClip.
  assert.equal(u32text(0x441c8), 0xe1a06004, 'mov r6,r4 (= 0) @0x441c8');
  assert.equal(u32text(0x441cc), 0xe3a08064, 'mov r8,#0x64 (scale 100) @0x441cc');
  assert.equal(u32text(0x441d8), 0xe3a01010, 'mov r1,#0x10 (flip) @0x441d8');
  assert.equal(u32text(0x441e4), 0xe3a03005, 'mov r3,#5 (sel) @0x441e4');
  assert.equal(u32text(0x441e8), 0xe3a01009, 'mov r1,#9 (anchor) @0x441e8');
  assert.equal(u32text(0x441ec), 0xe58d6018, 'str r6,[sp,#0x18] (angle 0) @0x441ec');
  assert.equal(u32text(0x441f8), 0xe58d6024, 'str r6,[sp,#0x24] (blend 0) @0x441f8');
  assert.equal(u32text(0x441fc), 0xe58d2028, 'str r2,[sp,#0x28] (alpha 0x7f) @0x441fc');
  assert.equal(branchTarget(0x44240), 0x5bfd0, 'bl GM_DrawEffect @0x44240');
  assert.equal(u32text(0x5bde0), 0x035200ff, 'GM_DrawEffectClip: cmpeq alpha,#0xff @0x5bde0');
  assert.equal(branchTarget(0x5bf70), 0x5b27c, 'b GM_DrawImageBlendingRotateClip @0x5bf70');

  // tools/rop-audit/rop3-closeup-gameover-cpu.py --gameover: the ORIGINAL EventMgr_loadGameOver +
  // EventMgr_drawGameOver per frame on a real 565 LCD (every drawing callee executed).
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-gameover-endings-faithful', 'gov-native-pixels.json'), 'utf8'));
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  assert.equal(sha(P3BIN), fx.binary_sha256, 'the vectors come from this guest');
  const art = loadGovAssets();
  const assets = { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec }, spriteImages: { GOV: art.kids } };
  const run = roP3GameOverRunToModal({ endingRaw: 13 });
  assert.equal(fx.frames.length, run.frames.length, 'the original draws the same 81 frames');
  const [W, H] = fx.lcd;
  const bad = [];
  let state1 = 0;
  run.frames.forEach((plan, k) => {
    const n = fx.frames[k];
    assert.deepEqual([plan.state, plan.spriteCell], [n.state, n.cell], `frame ${k} state / sprite cell`);
    const strips = plan.draws.filter((d) => d.kind === 'gm-strip');
    assert.deepEqual(strips.map((d) => d.x), n.strip.xs, `frame ${k} strip tiles`);
    for (const d of strips) {
      assert.deepEqual([d.y, d.flip, d.angle, ...d.scale, d.gray, d.alpha255, d.mode, d.anchor],
        [n.strip.y, n.strip.flip, n.strip.angle, n.strip.scaleX, n.strip.scaleY, n.strip.blend, n.strip.alpha, n.strip.sel, n.strip.anchor]);
    }
    assert.equal(n.strip.leaf, 'GM_DrawImageBlendingRotateClip', 'the strip reached the 565 blending leaf');
    // States 0/2 add the DM_FillRectAlphaRGB fade (@0x443a0) over the frame — a separate arm.
    if (plan.state !== 1) return;
    state1 += 1;
    const c = makeSoftwareCanvas(W, H);
    paintRoP3GameOverPlan(c.ctx, plan, assets);
    const out = Buffer.alloc(W * H * 2);
    for (let i = 0; i < W * H; i += 1) out.writeUInt16LE(((c.px[i * 4] >> 3) << 11) | ((c.px[i * 4 + 1] >> 2) << 5) | (c.px[i * 4 + 2] >> 3), i * 2);
    if (sha(out) !== n.sha256) bad.push(`f${k} a${plan.spriteAction} c${plan.spriteCell}`);
  });
  assert.equal(state1, 74, 'all 74 state-1 frames compared');
  assert.deepEqual(bad, [], 'state-1 frames (GOV sprite under the strip) that differ from the original');
});

/* ========================================================================== */
/* 3. Gameover Teardown & Script Resume (Pure Teardown, NO Rewind)            */
/* ========================================================================== */

test('3.1 native freeGameOver @0x43548: 0xFF sentinel + resource frees, NO loader call', () => {
  assert.equal(u32text(0x43564), 0xe3e02000, 'mvn r2,#0 @0x43564 (-1, 0xFF)');
  assert.equal(u32text(0x43568), 0xe5c32503, 'strb r2,[r3,#0x503] @0x43568 (em+0x503 := 0xFF)');
  assert.equal(branchTarget(0x4356c), 0x8b3ac, 'bl SP_freeSprite @0x4356c');
  assert.equal(branchTarget(0x43578), 0x5c088, 'bl GM_FreeImage @0x43578');
  assert.equal(branchTarget(0x43580), 0x967f8, 'b @0x967f8 (generic helper, NOT a map loader)');
  assert.equal(u32text(0x4194c), 0xe12fff1e, 'initTimeGameOver @0x4194c is bx lr (no-op)');
});

test('3.2 port resolveGameOver resumes chunk tail in same scene with NO reload', () => {
  const map = {
    id: 10, imageId: 0, doors: [],
    conditions: { count: 2, chunks: [{ id: 0, position: 0, length: 0, hex: '' }, { id: 1, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '12050601' }] }, // op18 id 5, then op6 X
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: new Array(30).fill(3),
  });
  s.enterMap(10);
  s.dispatchEvent(255, 1);
  assert.equal(s.wait, 'gameover', 'op18 parks the gameover wait');
  assert.equal(s.game.flashlight, false, 'tail op6 has not executed');
  s.resolveGameOver();
  assert.equal(s.wait, null, 'wait cleared');
  assert.equal(s.mapId, 10, 'mapId unchanged (NO enterMap reload)');
  assert.equal(s.game.flashlight, true, 'chunk tail op6 executed upon resume');
  assert.ok(s.effects.some((e) => e.type === 'gameoverResolve' && e.via === 'freeGameOver'));
});

/* ========================================================================== */
/* 4. op18 and op95 Ending Write                                              */
/* ========================================================================== */

test('4.1 native op18 @0x4b30c: signed arg % 100, quotient discarded, setSwitchEndOn then loadGameOver', () => {
  assert.equal(u32text(0x4b32c), 0xe1d630de, 'ldrsb r3,[r6,#0xe] @0x4b32c (signed operand byte)');
  assert.equal(u32text(0x4b34c), 0xe20330ff, 'and r3,r3,#0xff @0x4b34c (reduced u8 id)');
  assert.equal(u32text(0x4b354), 0xe5c63505, 'strb r3,[r6,#0x505] @0x4b354 (write-only em+0x505)');
  assert.equal(branchTarget(0x4b358), 0x4f458, 'bl GameData_setSwitchEndOn @0x4b358');
  assert.equal(branchTarget(0x4b35c), 0x43914, 'bl EventMgr_loadGameOver @0x4b35c');
  assert.equal(modEndingId(5), 5);
  assert.equal(modEndingId(105), 5);
  assert.equal(modEndingId(137), 237, 'signed 137 -> -119 -> -119%100 = -19 -> &0xff = 237');
});

test('4.2 native setSwitchEndOn @0x4f458: guard 0x1d, bit set, mission 4/5/0xe + clearCnt cascade', () => {
  assert.equal(u32text(0x4f45c), 0xe350001d, 'cmp r0,#0x1d @0x4f45c (guard id 0..29)');
  assert.equal(branchTarget(0x4f484), 0x4c6a4, 'bl GameData_setBitSwitch @0x4f484');
  assert.equal(branchTarget(0x4f48c), 0x6a730, 'bl ItemData_getEndSection @0x4f48c');
  // Cascade
  assert.equal(u32text(0x4f4c8), 0xe3a00004, 'mov r0,#4 @0x4f4c8 (sec 0 -> mission 4)');
  assert.equal(branchTarget(0x4f4d4), 0x4eda4, 'bl setMissionSwitch @0x4f4d4');
  assert.equal(u32text(0x4f4d8), 0xe3a00005, 'mov r0,#5 @0x4f4d8 (sec 1 -> mission 5)');
  assert.equal(branchTarget(0x4f4e0), 0x4eda4, 'bl setMissionSwitch @0x4f4e0');
  assert.equal(u32text(0x4f4b0), 0xe3a0000e, 'mov r0,#0xe @0x4f4b0 (sec 2 -> mission 0xe)');
  assert.equal(branchTarget(0x4f4b8), 0x4eda4, 'bl setMissionSwitch @0x4f4b8');
  assert.equal(branchTarget(0x4f4c4), 0x4d4a4, 'b setClearCnt(1) @0x4f4c4');

  // Port matches cascade
  assert.deepEqual(endingUnlockCascade(0, () => 0), { id: 0, valid: true, missionSwitch: 4, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(1, () => 1), { id: 1, valid: true, missionSwitch: 5, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(2, () => 2), { id: 2, valid: true, missionSwitch: 0xe, clearCnt: true });
  assert.deepEqual(endingUnlockCascade(3, () => 3), { id: 3, valid: true, missionSwitch: null, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(30, () => 0), { id: 30, valid: false, missionSwitch: null, clearCnt: false });
});

test('4.3 bit math in setBitSwitch @0x4c6a4: byte = id>>3, bit = id&7, mask = 1<<bit', () => {
  assert.equal(u32text(0x4c6b0), 0xe1a031c3, 'asr r3,r3,#3 @0x4c6b0 (byte = id >> 3)');
  assert.equal(u32text(0x4c6fc), 0xe2011007, 'and r1,r1,#7 @0x4c6fc (bit = id & 7)');
  assert.equal(u32text(0x4c704), 0xe1842c12, 'orr r2,r4,r2,lsl ... @0x4c704 (1 << bit)');
});

/* ========================================================================== */
/* 5. Ending Readers: Gallery Grid, Percent, and Title Continue Gate          */
/* ========================================================================== */

test('5.1 getSwitchEnd @0x4ce30 reads _switchEnd @0x9fa78 via getBitSwitch @0x4c674', () => {
  assert.equal(u32text(0x4ce40), 0xe7930002, 'ldr r0,[r3,r2] @0x4ce40 (r2=0x45c _switchEnd @0x9fa78)');
  assert.equal(branchTarget(0x4ce44), 0x4c674, 'b GameData_getBitSwitch @0x4c674');
  assert.equal(u32text(0x4c688), 0xe7d001c2, 'ldrb r0,[r0, r2, asr #3] @0x4c688 (byte = id >> 3)');
  assert.equal(u32text(0x4c690), 0xe2011007, 'and r1,r1,#7 @0x4c690 (bit = id & 7)');
  assert.equal(u32text(0x4c698), 0xe1a00350, 'asr r0,r0,r3 @0x4c698 (shift bit down)');
  assert.equal(u32text(0x4c69c), 0xe2000001, 'and r0,r0,#1 @0x4c69c (mask 1)');
});

test('5.2 getOpenEndCnt @0x4ce50 loops exactly 0..29; EndingMenu @0x8c754 count is 30', () => {
  assert.equal(u32text(0x4ce90), 0xe352041e, 'cmp r2,#0x1e, 8 @0x4ce90 (0x1e = 30 endings)');
  assert.equal(u32text(0x8c734), 0xe3a0301e, 'mov r3,#0x1e @0x8c734 (EndingMenu 30 items)');
  assert.equal(branchTarget(0x8cf04), 0x4ce30, 'bl getSwitchEnd @0x8cf04');
  assert.equal(ROP3_PACK.endings.count, 30);
  assert.equal(ROP3_PACK.endings.maxId, 29);
  assert.equal(ROP3_PACK.endings.bankBytes, 4);
});

test('5.3 CollMain_checkCompPercent @0x8dd94 computes floor(100 * sum / 360)', () => {
  assert.equal(u32text(0x8ddac), 0xe3a03f5a, 'mov r3,#0x168 @0x8ddac (denominator = 360)');
  assert.equal(branchTarget(0x8ddec), 0x4ce50, 'bl getOpenEndCnt @0x8ddec');
  assert.equal(u32text(0x8de3c), 0xe3a00064, 'mov r0,#0x64 @0x8de3c (multiplier = 100)');
  assert.equal(branchTarget(0x8de58), 0x9bae8, 'bl __aeabi_idiv @0x8de58');
  assert.equal(u32text(0x8de60), 0xe5c90000, 'strb r0,[r9] @0x8de60 (stores at kg_h+0x04 _iCompPercent)');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'bl checkCompPercent @0x4e774 from saveKGameData');
});

test('5.4 title continue gate: isLoadGDExist @0x4d53c probes kg_h, dg_u, it_e', () => {
  assert.equal(branchTarget(0x4d550), 0x2ec58, 'bl MX_sdGetSize on kg_h @0x4d550');
  assert.equal(branchTarget(0x4d560), 0x2ec58, 'bl MX_sdGetSize on dg_u @0x4d560');
  assert.equal(branchTarget(0x4d580), 0x2ec58, 'bl MX_sdGetSize on it_e @0x4d580');
  assert.equal(branchTarget(0x4e9b8), 0x4d53c, 'bl isLoadGDExist @0x4e9b8 from loadDataType');
});

/* ========================================================================== */
/* 6. Credits Roll: Text, Scroll, Timing, Skip, and Return                    */
/* ========================================================================== */

test('6.1 op30 @0x4b100 calls stopSkip + loadStaff; text is t/T_S slot 7 entry 0 (838B)', () => {
  assert.equal(branchTarget(0x4b100), 0x4187c, 'bl EventMgr_stopSkip @0x4b100');
  assert.equal(branchTarget(0x4b104), 0x4637c, 'bl EventMgr_loadStaff @0x4b104');
  assert.equal(u32text(0x4639c), 0xe5c435c9, 'strb r3,[r4,#0x5c9] @0x4639c (em+0x5c9 := 1 active)');
  assert.equal(u32text(0x463a0), 0xe3a00007, 'mov r0,#7 @0x463a0 (slot 7 = t/T_S)');
  assert.equal(branchTarget(0x463b0), 0x8f41c, 'bl Text_getText(7, 0) @0x463b0');
  assert.equal(ROP3_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP3_CREDITS_ART.textSlot, 7);
  assert.equal(ROP3_CREDITS_ART.entry, 0);
  assert.equal(ROP3_CREDITS_ART.nativeBytes, 831);
});

test('6.2 credits scroll metrics: normalStep 3, fastStep 15, scrollY0 400, bandHeight 26', () => {
  assert.equal(u32text(0x463b8), 0xe3a0100f, 'mov r1,#0x0f @0x463b8 (fastStep = 15)');
  assert.equal(u32text(0x463bc), 0xe5c415cb, 'strb r1,[r4,#0x5cb] @0x463bc');
  assert.equal(u32text(0x463d0), 0xe3a02003, 'mov r2,#3 @0x463d0 (currentStep = 3)');
  assert.equal(u32text(0x463d4), 0xe5c425cc, 'strb r2,[r4,#0x5cc] @0x463d4');
  assert.equal(u32text(0x463dc), 0xe5c425ca, 'strb r2,[r4,#0x5ca] @0x463dc (normalStep = 3)');
  assert.equal(u32text(0x463d8), 0xe18410b3, 'strh r1,[r4,#0x5ce] @0x463d8 (scrollY = 400)');
  assert.equal(u32text(0x4617c), 0xe0cb2b93, 'umull @0x4617c (/ 15)');
  assert.equal(ROP3_CREDITS_TIMING.normalStep, 3);
  assert.equal(ROP3_CREDITS_TIMING.fastStep, 15);
  assert.equal(ROP3_CREDITS_TIMING.scrollY0, 400);
  assert.equal(ROP3_CREDITS_TIMING.bandHeight, 26);
  assert.equal(ROP3_CREDITS_TIMING.lineStride, 16); // HF_DrawTextAnchorH2 @0x67d78: HEIGHT_HAN(11)+5=16
});

test('6.3 threshold formula floor((heightHan*L + 400 + 5*(L-1))/3) with heightHan @0xbce8c (11)', () => {
  assert.equal(u32text(0x46410), 0xe1d300d0, 'ldrsb r0,[r3] @0x46410 (reads byte @0xbce8c = 11)');
  assert.equal(branchTarget(0x463f4), 0x63250, 'bl @0x63250 (calculates threshold)');
  assert.equal(ROP3_CREDITS_TIMING.heightHan, 11);
  assert.equal(ROP3_CREDITS_TIMING.heightHanGlobal, 0xbce8c);
  // Test formula for arbitrary L: floor((11*L + 400 + 5*(L-1))/3)
  assert.equal(rop3CreditsThreshold(10), Math.floor((11 * 10 + 400 + 5 * 9) / 3));
  assert.equal(rop3CreditsThreshold(50), Math.floor((11 * 50 + 400 + 5 * 49) / 3));
});

test('6.4 keyStaff @0x41858 sets currentStep:=15; drawStaff resets to 3 + adds 5 progress; movieSkip has NO staff arm', () => {
  assert.equal(u32text(0x41868), 0xe5d235cb, 'ldrb r3,[r2,#0x5cb] @0x41868 (fastStep = 15)');
  assert.equal(u32text(0x4186c), 0xe5c235cc, 'strb r3,[r2,#0x5cc] @0x4186c (currentStep := 15)');
  assert.equal(u32text(0x46350), 0xe5c635cc, 'strb r3,[r6,#0x5cc] @0x46350 (reset to normalStep 3)');
  assert.equal(u32text(0x46360), 0xe0803003, 'add r3,r0,r3 @0x46360 (progress += 5)');
  assert.equal(u32text(0x46204), 0xe2822001, 'add r2,r2,#1 @0x46204 (normal: progress += 1)');

  // Behavioural proof
  let st = createRoP3CreditsState({ text: 'Line 1;Line 2;Line 3', lineCount: 3 });
  assert.equal(st.step, 3);
  st = roP3CreditsKeyPress(st).state;
  assert.equal(st.step, 15, 'keypress sets step 15');
  st = stepRoP3Credits(st).state;
  assert.equal(st.step, 3, 'step resets to 3');
  assert.equal(st.progress, 5, 'fast frame adds 5 progress');
  st = stepRoP3Credits(st).state;
  assert.equal(st.progress, 6, 'normal frame adds 1 progress');
});

test('6.5 credits presentation: 8 bands (top 100/90/80/70, bottom 50/60/70/80) and freeStaff @0x46120 unblocks slot 30', () => {
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandTopYs), [0, 26, 52, 78]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandBottomYs), [296, 322, 348, 374]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]);

  // freeStaff @0x46120
  assert.equal(u32text(0x46138), 0xe3a02000, 'mov r2,#0 @0x46138');
  assert.equal(u32text(0x46140), 0xe5c325c9, 'strb r2,[r3,#0x5c9] @0x46140 (active := 0)');

  // tickMovie slot 30 @0x4a028
  assert.equal(u32text(0x4a028), 0xe5d335c9, 'ldrb r3,[r3,#0x5c9] @0x4a028');
  assert.equal(u32text(0x4a02c), 0xe3530000, 'cmp r3,#0 @0x4a02c');
});

/* ========================================================================== */
/* 7. Restart Carry-Over & Title Continue                                     */
/* ========================================================================== */

test('7.1 restart carry-over @0x4e950: carries kg_h in full, wipes dg_u, filters it_e coll items 166..169', () => {
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'loadKGameData @0x4e950 (all 202B of kg_h)');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'initDGameData @0x4e954 (wipes run state)');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'loadItemData @0x4e958');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'initItemData @0x4e95c');
  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(RESTART_CARRYOVER_FIELDS.length, 18);
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('endSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('missionSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('profileSwitchBytes'));
  assert.equal(COLL_ITEM_MIN, 166);
  assert.equal(COLL_ITEM_MAX, 169);
  assert.equal(isCollItemRop3(166), true);
  assert.equal(isCollItemRop3(167), true);
  assert.equal(isCollItemRop3(168), true);
  assert.equal(isCollItemRop3(169), true);
  assert.equal(isCollItemRop3(165), false);
  assert.equal(isCollItemRop3(170), false);
});

test('7.2 continue full restore @0x4e96c restores kg_h, dg_u, it_e without wipe or filter', () => {
  assert.equal(branchTarget(0x4e96c), 0x4dcb8, 'loadKGameData @0x4e96c');
  assert.equal(branchTarget(0x4e974), 0x4dea0, 'loadDGameData(1) @0x4e974');
  assert.equal(branchTarget(0x4e97c), 0x4dc50, 'loadItemData @0x4e97c');
});

/* ========================================================================== */
/* 8. DEFECTS Pinned Green (Port Wrong Today; Fix Means X)                    */
/* ========================================================================== */

test('D1 FIXED: gameover adapter mounts the collection QuikSave modal on frame 81 (busy 0x12 w=80 -> done 0x13 w=240)', () => {
  // Native: at frame 81 drawGameOver calls QuickSave_OnMsgOpen(1) @0x4452c
  // entering state 3. The modal displays busy msg 0x12 (t/T_SYS, w=80),
  // writes kg_h at step 2 (saveType(3) @0x4f170), then displays done 0x13
  // (w=240). The step-1 key writes em+0x503 = 4.
  const events = [];
  let saves = 0;
  const content = { textBanks: { 't/T_SYS': { entries: { 0x12: '컬렉션 저장중', 0x13: '컬렉션 저장완료' } } } };
  const adapter = createRoP3GameOverAdapter({
    content: () => content,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'reached state 3 at frame 81');
  assert.equal(adapter.status().modalMsgId, 0x12, 'busy notice 0x12 is mounted by the adapter');
  assert.equal(adapter.status().modalWidth, 0x50, 'busy width 80 (@0x531a4)');
  assert.equal(saves, 0, 'no write before the modal step 2');
  // An early key is consumed by the modal (D3), never a dismissal.
  assert.equal(adapter.handleKey('OK'), 'inert', 'pre-done key is consumed');
  assert.equal(saves, 0, 'still no write');
  // Step 3 -> 2 -> 1: the write lands at step 2 and swaps to the done notice.
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().modalMsgId, 0x13, 'done notice 0x13 after the write');
  assert.equal(adapter.status().modalWidth, 240, 'done width 240 ([lcd+0x4c] @0x53298)');
  assert.equal(saves, 1, 'exactly one kg_h collection write');
  // The step-1 acknowledgement now dismisses and transitions to state 4 (FREE).
  assert.equal(adapter.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4');
  // S17-02: state 4 teardown frame is painted under wait; release occurs on following tick
  adapter.tick(50);
  assert.equal(adapter.status().freed, false, 'state 4 teardown frame owns its frame under wait');
  assert.equal(adapter.status().drawState, 4, 'drawState is 4 (dismiss)');
  adapter.tick(50);
  assert.equal(adapter.status().freed, true, 'freeGameOver teardown ran on following tick');
  assert.deepEqual(events, ['flush', 'resolve'], 'flush + resolve on teardown');
  // move back means: the adapter ignores the 'modal-open' event again (state 3
  // is a black screen, no 0x12/0x13, first tap dismisses) — D1 back.
});

test('D2 FIXED: compPercent is recomputed from the live banks at save time (floor(100*sum/360))', () => {
  // Native: GameData_saveKGameData @0x4e714 calls CollMain_checkCompPercent
  // @0x8dd94 at @0x4e774 immediately before saving kg_h:
  //   floor(100 * (profile(100) + keyword(210) + ending(30) + mission(20)) / 360)
  // The four bounds sum to the 360 denominator (@0x8ddac); a stored cell is
  // never consulted.
  assert.equal(ROP3_COMP_PERCENT_DENOMINATOR, 360);

  // Synthetic bank: 100 profile slots + 60 keyword slots + 1 ending = 161
  // -> floor(100*161/360) = 44.
  const g = {
    compPercent: 0, // a stale carried cell that MUST NOT be read
    swProfileBytes: new Array(26).fill(0xff), // all 100 profile slots nonzero
    swKeywordBytes: new Array(53).fill(0),
    swMissionBytes: [0, 0, 0],
  };
  for (let i = 0; i < 15; i += 1) g.swKeywordBytes[i] = 0xff; // 60 keyword slots
  const profile = { endings: [0x08, 0x00, 0x00, 0x00] }; // ending bit 3
  assert.equal(computeRoP3CompPercent(g, profile), 44, 'synthetic bank -> 44%');

  const projected = projectProfileSave(g, profile);
  assert.equal(projected.compPercent, 44,
    'projectProfileSave recomputes; the stale g.compPercent = 0 is ignored');

  // Boundaries: empty banks 0; the full ending bank alone = floor(3000/360) = 8.
  assert.equal(computeRoP3CompPercent({}, {}), 0);
  assert.equal(computeRoP3CompPercent({}, { endings: [0xff, 0xff, 0xff, 0x3f] }), 8);
  assert.equal(computeRoP3CompPercent(
    { swProfileBytes: new Array(26).fill(0xff), swKeywordBytes: new Array(53).fill(0xff),
      swMissionBytes: [0xff, 0xff, 0xff] },
    { endings: [0xff, 0xff, 0xff, 0x3f] },
  ), 100, 'all 360 open -> 100%');
  // move back means: saves.js/codec reads the carried g.compPercent cell again
  // (a freshly earned ending saves as the stale value) — D2 back.
});

test('D3 FIXED: roP3GameOverDismiss accepts only the step-1 acknowledgement (em+0x503 = 4)', () => {
  // Native QuickSave_KeyPressed @0x53020 writes em+0x503 = 4 ONLY while the
  // modal is at step 1 (done). While step 3/2 is running the key is swallowed.
  const state = createRoP3GameOverState(5);
  state.state = ROP3_GAMEOVER_STATE.SAVE_WAIT;
  state.saveDone = false; // modal open, save NOT complete
  const early = roP3GameOverDismiss(state);
  assert.equal(early.accepted, false, 'a key before the save completes is consumed');
  assert.equal(early.state.state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state stays 3');
  assert.equal(early.state.keyAccepted, false, 'em+0x503 was not written');

  const doneState = { ...state, saveDone: true };
  const dismissed = roP3GameOverDismiss(doneState);
  assert.equal(dismissed.accepted, true, 'step-1 ack writes state 4');
  assert.equal(dismissed.state.state, ROP3_GAMEOVER_STATE.FREE);
  assert.equal(dismissed.state.keyAccepted, true);
  // move back means: roP3GameOverDismiss accepts from SAVE_WAIT regardless of
  // the modal step (the first tap dismisses before the kg_h write) — D3 back.
});

/* ========================================================================== */
/* 9. Phone-Case Blindness                                                    */
/* ========================================================================== */

test('9.1 phone case rop3-shell2-gameover-art now sees the save modal (D1); still blind to compPercent/bit latch/saveStep', () => {
  const caseSrc = SRC('tests/headless/rop3-shell-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-shell2-gameover-art'"), caseSrc.indexOf("id: 'rop3-shell2-pump-resync'"));
  // D1 moved forward: the case now drives/observes the collection modal (busy
  // id 18 width 80 -> done id 19 width 240) and proves the first tap is inert.
  assert.ok(body.includes('gameOverModal'), 'the case observes the collection modal texts');
  assert.ok(body.includes('rop3-shell2-gameover-modal-swallow'), 'the case proves a pre-done tap does not dismiss');
  assert.equal(body.includes('compPercent'), false, 'never asserts compPercent calculation');
  assert.equal(body.includes('switchEnd'), false, 'never asserts _switchEnd bit latch');
  assert.equal(body.includes('saveStep'), false, 'never asserts save modal step machine');
});

test('9.2 phone case rop3-shell-credits-wait cannot see credits text, threshold formula, or band geometry', () => {
  const caseSrc = SRC('tests/headless/rop3-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-shell-credits-wait'"));
  assert.equal(body.includes('rop3CreditsThreshold'), false, 'never asserts threshold formula');
  assert.equal(body.includes('heightHan'), false, 'never asserts heightHan global @0xbce8c');
  assert.equal(body.includes('bandTopAlphas'), false, 'never asserts band top alphas');
  assert.equal(body.includes('bandBottomAlphas'), false, 'never asserts band bottom alphas');
  assert.equal(body.includes('bandHeight'), false, 'never asserts bandHeight 26');
  assert.equal(body.includes('movieSkip'), false, 'never asserts movieSkip non-skip behaviour');
});

test('9.3 phone case rop3-save-continue-inventory cannot see 18 profile fields, restart carry-over, or coll item filter', () => {
  const caseSrc = SRC('tests/headless/rop3-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-save-continue-inventory'"), caseSrc.indexOf('/* ------------------- continue'));
  assert.equal(body.includes('endSwitchBytes'), false, 'never asserts endSwitchBytes in kg_h');
  assert.equal(body.includes('missionSwitchBytes'), false, 'never asserts missionSwitchBytes in kg_h');
  assert.equal(body.includes('loadDataType'), false, 'never asserts loadDataType modes');
  assert.equal(body.includes('removeAllExceptCollItem'), false, 'never asserts collection items filtering');
  assert.equal(body.includes('compPercent'), false, 'never asserts compPercent recomputation');
});
});

// --- tests/rop3-gameover-resume-control.test.js ---
await __suiteDescribe("rop3-gameover-resume-control", async () => {
  const RoP3GameSession = __imp_2_RoP3GameSession;
  const ROP3_PACK = __imp_1_ROP3_PACK;
/** G1-fix CONTROL (pack 3, gameover resume): dismissal resumes the parked
 *  tail IN PLACE — but a chunk that natively DOES change scene after the
 *  gameover still changes it. Native ground truth (fixture words,
 *  tests/fixtures/rop3-itemuse-gameover-faithful/native-words.json):
 *  op18 @0x4b30c drives the single 5-state machine (no kind dispatch,
 *  interp[0x505] write-only); the release is EventMgr_freeGameOver @0x43548
 *  (pure teardown: 0xFF @0x43568, two frees, `b @0x967f8`, NO loader —
 *  noLoaderCall) and EventMgr_initTimeGameOver @0x4194c is `bx lr`; the save
 *  modal's OnMsgEvent @0x41f54 lets the interpreter continue the tail, and
 *  post-death scene changes run through THAT tail (op61 -> _mapToLoad).
 *  Companion to the moved-forward E5 in rop3-itemuse-gameover-faithful.test.js
 *  (vm-rop3.js resolveGameOver = teardown + wait/pendingRequest clear + pump).
 *  move back means: an enterMap reload in resolveGameOver discards the parked
 *  tail, so control 1 never reaches map 1 and the death parks a second time in
 *  the entry scene.
 */


const WORDS = JSON.parse(fs.readFileSync(
  fileURLToPath(new URL('fixtures/rop3-itemuse-gameover-faithful/native-words.json', __TESTS_URL)), 'utf8',
));

/* [P3-C20/EG-004] extract the production terminal refresh and run it against the
 * real VM. It must re-anchor + repaint only: a thrower stands in for runToIdle. */
const appSource = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop3/index.js', __TESTS_URL)), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const refreshFn = (() => {
  let text = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'refreshRoP3RoomAfterTerminal') text = appSource.slice(...node.range);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(text, 'missing production function refreshRoP3RoomAfterTerminal');
  return text;
})();
const noop = () => {};
function refreshHost(s) {
  const c = {
    canvas: { dataset: {} },
    rop3: { session: s, syncSceneFromVm: noop, runToIdle() { throw new Error('[P3-C20] a live terminal refresh must never drain'); } },
    rop3RenderRoomWithBand: async () => ({}),
    // The refresh paints a resumed text box in the same slice (native
    // EventMgr_Render @0x4c024 tickEvent -> drawText @0x4c284): the paint leg
    // spies below observe it; the no-drain control still stands (runToIdle
    // throws, and no tick/pump runs here).
    rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3DialoguePaging: noop,
    rop3PaintRoomAndDialogue: async (text, opts) => { c.painted.push({ text, opts }); },
    painted: [],
    rop3Fx: {}, rop3ResetWorldNav: noop, publishRoP3VmState: noop,
  };
  vm.runInContext(`${refreshFn}\nglobalThis.refresh = refreshRoP3RoomAfterTerminal;`, vm.createContext(c), { timeout: 10000 });
  return c;
}

function scene(id, funcs) {
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 1, position: 0, length: 1, hex: '00' },
      ],
    },
    functions: { count: funcs.length, chunks: funcs.map((hex, fid) => ({ id: fid, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
}

function twoSceneSession(funcsScene0) {
  return new RoP3GameSession({
    maps: [scene(0, funcsScene0), scene(1, [''])],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }], [1, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: new Array(30).fill(3),
  });
}

test('fixture anchor: the resume proof rides freeGameOver@0x43548 noLoaderCall + op18@0x4b30c single exit', () => {
  assert.equal(WORDS.gameover.freeGameOver.noLoaderCall, true, 'no setLoadWhat/map load in the native release');
  assert.equal(WORDS.gameover.noPerIdDispatch, true, 'one 5-state machine, no kinds');
  assert.ok(WORDS.gameover.op18.words.some((w) => String(w).includes('0x4b35c')), 'loadGameOver is op18\u2019s only gameover exit');
  assert.deepEqual(WORDS.gameover.initTimeGameOver.words, ['bx lr @0x4194c (no-op)'], 'no timer writer on the path');
});

test('CONTROL 1: [op18, op61 map 1] — dismissal resumes the tail and the scripted post-death scene change STILL loads (one gameover, one mapLoad)', () => {
  const g = twoSceneSession(['12053d01']); // op18 id 5, then op61 -> _mapToLoad = 1
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0, 'the resolve itself performs no load (no loader half)');
  assert.equal(g.wait, 'yield', 'the resumed tail ran op61: the deferred map owns the next frame');
  assert.equal(g.pendingMapId, 1, '_mapToLoad armed by the resumed tail');
  g.tick(50); // tickEvent end: LoadFrame_setLoadWhat(4) @0x4bfa0 requests the loader
  assert.equal(g.mapId, 0, 'the request frame keeps the old room live');
  assert.equal(g.wait, 'loader');
  g.tick(50); // LoadFrame_Process/Finalize owns the next frame
  assert.equal(g.mapId, 1, 'the scripted post-death change loads exactly as the native tail drives it');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1, 'still ONE death: the scene change never re-fires op18');
  assert.equal(g.effects.filter((e) => e.type === 'mapLoad').length, 1, 'exactly one loader handoff, from the tail');
});

test('CONTROL 2: a tailless death settles room-idle in the SAME scene; an explicit re-trigger may die again (script-driven, not entry-driven)', () => {
  const g = twoSceneSession(['1205']); // op18 id 5, no tail
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0);
  assert.equal(g.wait, null, 'parked tail was empty: pump drains to the room-idle epilogue');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1);
  g.dispatchEvent(255, 1); // the same EVENT re-triggered by input, not the entry chunk
  assert.equal(g.wait, 'gameover', 'a fresh dispatch re-runs the chunk — native semantics of an explicit trigger');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 2, 'the second death is the trigger\u2019s, not a reload re-arm');
});

test('CONTROL 3: resolveGameOver fails closed outside the park (the wait/pending identity is the release gate)', () => {
  const g = twoSceneSession(['1205']);
  g.enterMap(0);
  assert.throws(() => g.resolveGameOver(), /not waiting for game over/);
  g.dispatchEvent(255, 1);
  g.resolveGameOver();
  assert.throws(() => g.resolveGameOver(), /not waiting for game over/, 'a released park cannot be released twice');
});

test('CONTROL 4 [P3-C20/EG-004]: after death 13 the sync-only refresh leaves the manual HINT parked; only the OK reaches op28', async () => {
  const s = newSession(loadWorld());
  s.loadMap(112);
  const b = drainToBoundary(s);
  assert.deepEqual(b, { boundary: 'terminal', terminal: 'gameover' }, 'scene 112 reaches the op18 gameover');
  assert.equal(s.pendingRequest.id, 13, 'death 13');
  const c = refreshHost(s);
  const fx0 = s.effects.length;
  s.resolveGameOver();
  await c.refresh();
  assert.equal(c.canvas.dataset.rop3HostError, undefined, 'the sync-only refresh publishes no host error');
  assert.equal(s.wait, 'dialogue', 'the resumed tail parks on its own manual HINT');
  assert.equal(s.dialogue.textId, 14);
  assert.equal(s.dialogue.opcode, 55, 'the HINT is an op55 tap box');
  assert.equal(s.dialogue.dwell, null, 'dwell byte 1 -> a manual box (@0x4a79c/@0x4a7a8)');
  assert.equal(s.dialogue.rawText, '{HINT&;남은 총알과 하무열 선택지에 유의.;늦은 경우 재시작도 방법이다.');
  assert.equal(c.painted.length, 1, 'the resumed HINT paints in the same refresh (drawText @0x4c284)');
  assert.equal(c.painted[0].text, s.dialogue.rawText);
  assert.equal(c.painted[0].opts?.opcode, 55);
  for (let i = 0; i < 30; i += 1) s.tick(50);
  assert.equal(s.wait, 'dialogue', 'the HINT still owns the frame (tickMovie @0x49f94)');
  assert.equal(s.dialogue.textId, 14, 'the HINT text is unchanged without a key');
  const op28 = (e) => e.type === 'sceneResources' && e.loadWhat === 5;
  assert.equal(s.effects.slice(fx0).some(op28), false, 'no op28 lw5 hand-off while the HINT is held');
  s.advanceDialogue();
  for (let i = 0; i < 5 && !s.effects.slice(fx0).some(op28); i += 1) s.tick(50);
  assert.equal(s.effects.slice(fx0).some(op28), true, 'the player OK reaches op28');
});

test('CONTROL 5 [P3-C20/EG-004 credits twin]: resolveCredits parks on the first post-roll box; only the player reaches idle', async () => {
  const s = newSession(loadWorld());
  s.loadMap(131);
  const b = drainToBoundary(s);
  assert.deepEqual(b, { boundary: 'terminal', terminal: 'credits' }, 'scene 131 reaches the op30 credits wait');
  const c = refreshHost(s);
  s.resolveCredits();
  await c.refresh();
  assert.equal(c.canvas.dataset.rop3HostError, undefined, 'the sync-only refresh publishes no host error');
  assert.equal(s.wait, 'delay', 'the refresh did not step the 30 delay frames');
  let n = 0;
  while (n < 100 && s.wait !== 'dialogue') { s.tick(50); n += 1; }
  assert.equal(s.wait, 'dialogue', 'the tail reaches the first authored box');
  assert.equal(s.dialogue.textId, 74);
  assert.equal(s.dialogue.opcode, 55);
  assert.equal(s.dialogue.dwell, null);
  assert.equal(s.dialogue.rawText, '{특전엔딩& [정신붕괴]');
  for (let i = 0; i < 30; i += 1) s.tick(50);
  assert.equal(s.wait, 'dialogue', 'the box still owns the frame');
  assert.equal(s.dialogue.textId, 74, 'the text did not advance without a key');
  const seen = [];
  for (let guard = 0; guard < 400; guard += 1) {
    if (s.wait === 'dialogue') {
      if (seen[seen.length - 1] !== s.dialogue.textId) seen.push(s.dialogue.textId);
      s.advanceDialogue();
    } else if (s.wait === 'popup') {
      if (s.popup !== null) s.dismissPopup(); else s.tick(50);
    } else if (s.wait === null && s.funcQueue.length === 0) {
      break;
    } else {
      s.tick(50);
    }
  }
  assert.deepEqual(seen, [74, 75, 76], 'the player walks texts 74 -> 75 -> 76');
  assert.equal(s.wait, null, 'the tail ends idle');
  assert.equal(s.mapId, 131, 'the credits tail stays on scene 131');
});
});

// --- tests/rop3-gameover-saves-fixed.test.js ---
await __suiteDescribe("rop3-gameover-saves-fixed", async () => {
  const ROP3_GAMEOVER_TIMING = __imp_7_ROP3_GAMEOVER_TIMING;
  const ROP3_GAMEOVER_STATE = __imp_8_ROP3_GAMEOVER_STATE;
  const createRoP3GameOverState = __imp_9_createRoP3GameOverState;
  const roP3GameOverDismiss = __imp_10_roP3GameOverDismiss;
  const roP3GameOverRunToModal = __imp_11_roP3GameOverRunToModal;
  const createRoP3GameOverAdapter = __imp_12_createRoP3GameOverAdapter;
  const createRoP3SavesAdapter = __imp_6_createRoP3SavesAdapter;
  const projectProfileSave = __imp_13_projectProfileSave;
  const computeRoP3CompPercent = __imp_14_computeRoP3CompPercent;
  const ROP3_COMP_PERCENT_DENOMINATOR = __imp_15_ROP3_COMP_PERCENT_DENOMINATOR;
  const decodeProfileSave = __imp_16_decodeProfileSave;
/** Pack-3 GAMEOVER collection-save seam — D1/D2/D3 FIXED, proved end to end.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *
 *  D1: state 3 (frame 81) mounts the collection QuikSave modal
 *      (QuickSave_OnMsgOpen(1) @0x4452c -> SysMenu_ProcessSave @0x531e8):
 *      busy t/T_SYS id 18 @ width 80 -> step-2 saveType(3) @0x4f170 kg_h
 *      write -> done id 19 @ width 240 (the modal words are loaded from the
 *      staged t/T_SYS bank and pinned by code point).
 *  D2: compPercent is recomputed from the live banks at save time
 *      (CollMain_checkCompPercent @0x8dd94: floor(100*sum/360)); the carried
 *      g.compPercent cell is never the save value. saves.js AND the
 *      checkpoint export both.
 *  D3: QuickSave_KeyPressed @0x53020 writes em+0x503 = 4 ONLY at step 1/state 1;
 *      roP3GameOverDismiss accepts only after the save completed (saveDone).
 */

// Native-parity suite: the ORIGINAL 81-frame timeline (3/74/4) before the
// collection modal opens on frame 81.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fromHex = (hex) => Uint8Array.from(hex.match(/../g).map((h) => Number.parseInt(h, 16)));
const codePoints = (s) => [...s].map((c) => c.codePointAt(0));

/** The REAL staged t/T_SYS notices (never a typed literal). */
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const T_SYS = loadShellTexts(SHELL).banks['t/T_SYS'].entries;
const BUSY_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTING]; // id 18
const DONE_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTED];  // id 19
const CONTENT = () => ({ textBanks: { 't/T_SYS': { entries: T_SYS } } });

/* ------------------------------- helpers -------------------------------- */
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** A live run whose collection banks yield compPercent 44
 *  (100 profile + 60 keyword + 1 ending = 161 slots). */
function makeSession() {
  const zero = (n) => new Array(n).fill(0);
  const game = {
    // ---- dg_u lanes the run codec reads ----
    timerVisible: 0, rTimerVisible: 0, chapterTimerOn: 0,
    timerLimitMs: 0, rTimerLimitMs: 0,
    analogKey0: [0, 0, 0, 0], isMiniMapOn: 0, mapId: 7, miniMapIdx: 0, heroChar: 0,
    tickTime: -1, tickEvtNum: -1, timeCharCurIdx: 0, timeTimeCurIdx: 0, goalIdx: -1,
    charHp: [0, 0, 0, 0, 0], switchCharBytes: zero(4), passCharBytes: zero(4),
    swEventBytes: zero(0x5e), swSituBytes: zero(8), eachMapSituBytes: zero(7),
    norObjBytes: zero(0x114), doorBytes: zero(0x45), doorExistBytes: zero(0x45),
    topObjBytes: zero(0x45), topObjMotBytes: zero(0x8a), parObjBytes: zero(0x23),
    zoneObjBytes: zero(0x98), timelineBytes: new Array(0x84).fill(0xff), timelineCharBytes: zero(4),
    itemSlots: [1, -90],
    // ---- kg_h scalar cells + carried banks ----
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 7, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 0, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53),
    swSelectBytes: zero(0x47),
  };
  game.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots
  for (let i = 0; i < 15; i += 1) game.swKeywordBytes[i] = 0xff; // 60 keyword slots
  const profile = { endings: [0x08, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  return {
    game,
    profile,
    saveGameState() {
      return {
        game: this.game,
        profile: projectProfileSave(this.game, this.profile),
        item: { itemSlots: this.game.itemSlots },
      };
    },
    saveProfileState() { return { endings: [...this.profile.endings], options: [...this.profile.options] }; },
    // [p3-G3] no-incsavecnt-on-save: GameData_saveType(0) @0x4f180 runs
    // GameData_incSaveCnt @0x4f0fc BEFORE the trio, and the saves adapter now
    // REQUIRES the seam (fails closed without it). The stub runs the REAL
    // counter (cap 0x1D, mission 6 at 30) so saveCnt rides the envelope it
    // belongs to; the saveType(3) collection arm never touches it.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

/* ====================================================================== */
/* 1. Native words                                                         */
/* ====================================================================== */

test('native words: frame-81 QuickSave(1), step-2 saveType(3), step-1 write of em+0x503=4', () => {
  assert.equal(u32(0x44528), 0xe3a00001, 'mov r0,#1 @0x44528 (collection arg)');
  assert.equal(branchTarget(0x4452c), 0x530cc, 'bl QuickSave_OnMsgOpen @0x4452c (state 3 entry)');
  assert.equal(u32(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (busy t/T_SYS id 18)');
  assert.equal(u32(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4 (busy width 80)');
  assert.equal(u32(0x53290), 0xe3a01013, 'mov r1,#0x13 @0x53290 (done id 19)');
  assert.equal(u32(0x53298), 0xe1d324fc, 'ldrsh r2,[r3,#0x4c] @0x53298 (done width [lcd+0x4c] = 240)');
  assert.equal(u32(0x532a4), 0xe3a00003, 'mov r0,#3 @0x532a4 (collection saveType arg)');
  assert.equal(branchTarget(0x532a8), 0x4f144, 'bl GameData_saveType @0x532a8');
  assert.equal(branchTarget(0x4f160), 0x4f170, 'saveType case 3 -> @0x4f170');
  assert.equal(branchTarget(0x4f174), 0x4e714, 'case 3 -> saveKGameData @0x4e714 (kg_h only)');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'saveKGameData -> checkCompPercent @0x8dd94');
  assert.equal(u32(0x8ddac), 0xe3a03f5a, 'mov r3,#0x168 @0x8ddac (denominator 360)');
  assert.equal(u32(0x8de3c), 0xe3a00064, 'mov r0,#0x64 @0x8de3c (multiplier 100)');
  assert.equal(branchTarget(0x8de58), 0x9bae8, 'bl __aeabi_idiv @0x8de58');
  assert.equal(u32(0x530a8), 0xe3a02004, 'mov r2,#4 @0x530a8 (step-1 ack)');
  assert.equal(u32(0x530ac), 0xe5c32503, 'strb r2,[r3,#0x503] @0x530ac (state := 4)');
  assert.equal(branchTarget(0x530b0), 0x41f54, 'bl OnMsgEvent @0x530b0');
});

/* ====================================================================== */
/* 2. Timeline + modal geometry                                            */
/* ====================================================================== */

test('timeline: drawn budget 3/74/4 then SAVE_WAIT at frame 81 with the collection modal', () => {
  assert.deepEqual([...ROP3_GAMEOVER_TIMING.stateLimits], [2, 2, 3, 0, 0]);
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81);
  const run = roP3GameOverRunToModal({ endingRaw: 5 });
  assert.equal(run.totalFrames, 81, '3 + 74 + 4 drawn frames before the modal');
  assert.deepEqual(run.perState, { state0: 3, state1: 74, state2: 4 });
  assert.equal(run.modalState, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'modal opens on state 3');
  assert.equal(run.modalOpened, true);

  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    content: CONTENT,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 80; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.FADE_OUT, 'still fade-out at frame 80');
  adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state 3 at frame 81');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTING, 'busy id 18');
  assert.equal(adapter.status().modalWidth, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width 80');
  assert.equal(saves, 0, 'no write while busy');
});

test('collection modal: the t/T_SYS words and their geometry at 240x400 and 320x480', () => {
  // The staged bank words (code-point pinned; never a typed literal).
  assert.deepEqual(codePoints(BUSY_TEXT), [0xCEEC, 0xB809, 0xC158, 0x20, 0xC800, 0xC7A5, 0xC911]);
  assert.deepEqual(codePoints(DONE_TEXT), [0xCEEC, 0xB809, 0xC158, 0x20, 0xC800, 0xC7A5, 0xC644, 0xB8CC]);
  const busy = createMessagePopup({
    bank: 0, msgId: ROP3_POPUP_MSG.COLLECTING, width: QUICKSAVE_POPUP_WIDTH_BUSY, text: BUSY_TEXT,
  });
  const done = createMessagePopup({
    bank: 0, msgId: ROP3_POPUP_MSG.COLLECTED, width: QUICKSAVE_POPUP_WIDTH_DONE, text: DONE_TEXT,
  });
  for (const [W, H] of [[240, 400], [320, 480]]) {
    const b = describeMessageDraw(busy, { W, H });
    const bf = b.draws.find((d) => d.kind === 'popup-frame');
    const bm = b.draws.find((d) => d.kind === 'popup-msg');
    assert.equal(bf.w, 80, `busy frame width 80 at ${W}x${H}`);
    assert.equal(bf.x, (W - 80) >> 1, `busy frame centred at ${W}x${H}`);
    assert.equal(bf.y, (H - (15 + 4)) >> 1, `busy frame centred vertically at ${W}x${H}`);
    assert.equal(bm.text, BUSY_TEXT, 'busy text is the t/T_SYS id 18 string');
    const d = describeMessageDraw(done, { W, H });
    const df = d.draws.find((op) => op.kind === 'popup-frame');
    const dm = d.draws.find((op) => op.kind === 'popup-msg');
    assert.equal(df.w, 240, `done frame width 240 at ${W}x${H}`);
    assert.equal(df.x, (W - 240) >> 1, `done frame centred at ${W}x${H}`);
    assert.equal(dm.text, DONE_TEXT, 'done text is the t/T_SYS id 19 string');
  }
});

/* ====================================================================== */
/* 3. D3: key gating                                                       */
/* ====================================================================== */

test('D3: keys before the modal completes are consumed; only the step-1 ack dismisses', () => {
  const events = [];
  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    content: CONTENT,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, false, 'modal open, save not complete');
  assert.equal(adapter.handleKey('OK'), 'inert', 'pre-done ack is consumed');
  assert.equal(adapter.handleKey('CLR'), 'inert', 'pre-done cancel is consumed');
  assert.equal(saves, 0, 'a consumed key never writes');
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state stays 3');
  // step 3 -> 2 -> 1: the write lands and the done notice swaps in.
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTED, 'done id 19');
  assert.equal(adapter.status().modalWidth, QUICKSAVE_POPUP_WIDTH_DONE, 'done width 240');
  assert.equal(adapter.status().saveDone, true, 'save complete');
  assert.equal(saves, 1, 'exactly one collection write');
  assert.equal(adapter.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4');
  // Native rule (EventMgr_drawGameOver @0x442a8): state 4 renders the final black/free frame
  adapter.tick(50);
  assert.equal(adapter.status().freed, false, 'final black frame rendered before teardown');
  // Next frame resolves teardown and resumes interpreter
  adapter.tick(50);
  assert.equal(adapter.status().freed, true, 'freeGameOver teardown ran');
  assert.deepEqual(events, ['flush', 'resolve']);

  // [UD-1] any key at the done notice is the acknowledgement (QuickSave_KeyPressed never reads its key)
  const b = createRoP3GameOverAdapter({ content: CONTENT, session: { gameoverId: () => 5,
    gameoverWait: () => ({ release: () => true }), gameoverFlushEndings() {}, gameoverResolve() {}, gameoverCollectionSave: () => true } });
  b.mount({ endingId: 5 });
  for (let f = 0; f < 84; f += 1) b.tick(50); // 81 frames to the modal + busy hold + step 3->2->1 (as the test above)
  assert.equal(b.status().saveDone, true);
  assert.equal(b.handleKey('left'), 'accepted', 'HEAD: inert (only OK was accepted)');

  // Pure-machine contract: saveDone === false blocks; true accepts.
  const blocked = createRoP3GameOverState(5);
  blocked.state = ROP3_GAMEOVER_STATE.SAVE_WAIT;
  blocked.saveDone = false;
  assert.equal(roP3GameOverDismiss(blocked).accepted, false);
  assert.equal(roP3GameOverDismiss({ ...blocked, saveDone: true }).accepted, true);
});

/* ====================================================================== */
/* 4. D2: recomputed percent on the real write + checkpoint export          */
/* ====================================================================== */

test('D2: the collection save writes kg_h with the recomputed percent and preserves dg_u/it_e', () => {
  assert.equal(ROP3_COMP_PERCENT_DENOMINATOR, 360);
  const session = makeSession();
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  // Seed the run BEFORE the collection is earned (empty banks -> 0%).
  session.game.swProfileBytes = new Array(26).fill(0);
  session.game.swKeywordBytes = new Array(53).fill(0);
  session.profile.endings = [0, 0, 0, 0];
  assert.equal(saves.saveRun(), true, 'seed a live run (dg_u/it_e)');
  const before = JSON.parse(storage.data['roomofprey3.save.run']);
  const beforeKg = decodeProfileSave(fromHex(before.kg_h));
  assert.equal(beforeKg.compPercent, 0, 'the seed run predates the collection');

  // The live banks now yield 44; the carried cell is a stale 7 that must be ignored.
  session.game.swProfileBytes = new Array(26).fill(0xff);
  for (let i = 0; i < 15; i += 1) session.game.swKeywordBytes[i] = 0xff;
  session.profile.endings = [0x08, 0, 0, 0];
  assert.equal(computeRoP3CompPercent(session.game, session.profile), 44);
  assert.equal(session.game.compPercent, 7, 'stale carried cell');

  const ok = saves.flushCollectionSave({
    endings: [...session.profile.endings], options: [...session.profile.options],
  });
  assert.equal(ok, true);
  const after = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(after.dg_u, before.dg_u, 'collection save leaves dg_u untouched');
  assert.equal(after.it_e, before.it_e, 'collection save leaves it_e untouched');
  const afterKg = decodeProfileSave(fromHex(after.kg_h));
  assert.equal(afterKg.compPercent, 44, 'kg_h compPercent is the recomputed live value (not the stale 7)');
  assert.equal(saves.hasRunSave(), true, 'all three records still present');
});

test('D2: a collection save with no run half writes kg_h but never fabricates a continue', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  assert.equal(saves.hasRunSave(), false, 'fresh device');
  const ok = saves.flushCollectionSave({
    endings: [...session.profile.endings], options: [...session.profile.options],
  });
  assert.equal(ok, true, 'kg_h collection write lands');
  assert.equal(saves.hasRunSave(), false, 'isLoadGDExist @0x4d53c still refuses a continue (no dg_u/it_e)');
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(typeof env.kg_h, 'string');
  assert.equal(env.dg_u, undefined, 'never fabricate a run from the death state');
});

test('D2: the checkpoint export recomputes compPercent from the live banks too', () => {
  const live = makeSession();
  const session = {
    throwIfBlocked() {},
    wait: null, funcQueue: [], pendingRequest: null, pendingMapId: null,
    game: live.game, profile: live.profile, mapId: 7,
  };
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.compPercent, 44, 'the checkpoint lane is the live-bank recompute');
  assert.equal(checkpoint.unsourced.compPercent, undefined, 'always sourced (computed, never stored)');
  // A carried cell alone is never read.
  assert.equal(computeRoP3CompPercent({ compPercent: 99 }, { endings: [0, 0, 0, 0] }), 0);
});
});

// --- tests/rop3-gameover-snapshot.test.js ---
await __suiteDescribe("rop3-gameover-snapshot", async () => {
  const createRoP3GameOverAdapter = __imp_12_createRoP3GameOverAdapter;
  const ROP3_GAMEOVER_STATE = __imp_8_ROP3_GAMEOVER_STATE;
/** Native game-over draw snapshot and phase boundary verification (S17-03).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 * Function: EventMgr_drawGameOver @0x442a8
 *  - 0x44368-0x443a0: draws state 0 (alpha 100 - 20*counter) BEFORE counter
 *    increment at 0x44328-0x4433c (yields 3 fade-in frames: 100, 80, 60).
 *  - 0x444a4: draws state 1 sprite cell BEFORE storing return+1 at 0x444a8.
 *  - 0x44510-0x4452c: draws state 2 (alpha min(40*counter, 100)) BEFORE
 *    transitioning to state 3 (SAVE_WAIT) and calling QuickSave_OnMsgOpen(1) @0x4452c.
 *
 * Thus, exactly 81 frames are drawn across states 0..2 (3 fade-in, 74 sprite,
 * 4 fade-out), and the QuickSave modal popup is drawn on frame 82 (state 3).
 */

// Native-parity suite: state 0 is the ORIGINAL 3-frame fade (100/80/60), not
// the ROP3-B30 patched 5-frame ramp.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

function createHarness() {
  const dataset = {};
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    clearRect() {},
    drawImage() {},
    beginPath() {},
    stroke() {},
    fill() {},
    arc() {},
    setTransform() {},
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
  };

  const adapter = createRoP3GameOverAdapter({
    ctx: fakeCtx,
    publish: (k, v) => { dataset[k] = v; },
    assets: () => ({
      'i/IMG_GO_GRA': { img: { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      'i/MGR_GOV': { img: { width: 240, height: 400, px: new Uint8ClampedArray(240 * 400 * 4) } },
      's/SPR_GOV': {
        width: 240,
        height: 400,
        actions: [
          { frames: Array.from({ length: 8 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
        ],
      },
    }),
    content: () => ({ textBanks: { 't/T_SYS': { entries: { 0x12: '저장중', 0x13: '저장완료' } } } }),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => true,
    },
  });

  return { adapter, dataset };
}

test('S17-03: game-over paints 3 fade-in frames [100, 80, 60] and 4 fade-out frames [0, 40, 80, 100]', () => {
  const { adapter, dataset } = createHarness();
  adapter.mount({ endingId: 5 });

  const frameAudits = [];
  for (let tick = 1; tick <= 85; tick += 1) {
    delete dataset.rop3GameOverModalPaint;
    adapter.tick(50);
    adapter.paint();
    frameAudits.push({
      tick,
      phase: dataset.rop3GameOverPhase,
      frame: Number(dataset.rop3GameOverFrame),
      hasModal: !!dataset.rop3GameOverModalPaint,
      status: adapter.status(),
    });
  }

  const fadeIns = frameAudits.filter((f) => f.phase === 'fade-in');
  assert.equal(fadeIns.length, 3, 'native EventMgr_drawGameOver @0x44368 renders exactly 3 fade-in frames');
  assert.deepEqual(fadeIns.map((f) => f.tick), [1, 2, 3]);
  assert.deepEqual(fadeIns.map((f) => f.frame), [0, 1, 2]);

  const fadeOuts = frameAudits.filter((f) => f.phase === 'fade-out');
  assert.equal(fadeOuts.length, 4, 'native EventMgr_drawGameOver @0x443b4 renders exactly 4 fade-out frames');
  assert.deepEqual(fadeOuts.map((f) => f.tick), [78, 79, 80, 81]);
  assert.deepEqual(fadeOuts.map((f) => f.frame), [77, 78, 79, 80]);

  // Frame 81 (tick 81): draw snapshot is the 4th fade-out frame (alpha 100), modal NOT yet painted
  assert.equal(frameAudits[80].tick, 81);
  assert.equal(frameAudits[80].phase, 'fade-out');
  assert.equal(frameAudits[80].hasModal, false, 'QuickSave modal popup is not painted during the 4th fade-out frame');
  assert.equal(frameAudits[80].status.drawState, ROP3_GAMEOVER_STATE.FADE_OUT);

  // Frame 82 (tick 82): draw snapshot transitions to state 3 (SAVE_WAIT), modal is painted
  assert.equal(frameAudits[81].tick, 82);
  assert.equal(frameAudits[81].phase, 'save-wait');
  assert.equal(frameAudits[81].hasModal, true, 'QuickSave modal popup is painted on the frame after QuickSave_OnMsgOpen');
  assert.equal(frameAudits[81].status.drawState, ROP3_GAMEOVER_STATE.SAVE_WAIT);
});
});

// --- tests/rop3-headless.test.js ---
await __suiteDescribe("rop3-headless", async () => {
/** Unit coverage for the RoP3 proof-lane Node-side helpers that are pure and
 *  browser-independent: the pack-3 save/BGM contract constants, the title/menu
 *  tap geometry decoded from the served td/ bank, and the run-envelope refusal
 *  behaviour. The browser assertions themselves live in the cases.
 */


test('rop3 proof lane uses the pack-3 storage namespace', () => {
  assert.equal(ROP3_RUN_KEY, 'roomofprey3.save.run');
  assert.equal(ROP3_PROFILE_KEY, 'roomofprey3.profile');
  assert.equal(ROP3_RUN_FORMAT, 'roomofprey3-native-save-v1');
});

test('title BGM is native track 0 served from assets3', () => {
  assert.equal(ROP3_TITLE_BGM_ID, 0);
  assert.match(rop3TitleBgmUrl(), /^\/assets3\/audio\/[0-9a-f]+\.ogg$/);
});

test('main-menu start point is the committed row-0 centre (82+76/2, 140+26/2)', () => {
  assert.deepEqual(rop3MainMenuStartPoint(), { x: 120, y: 153 });
});

test('start-menu rows decode distinct in-frame points from td/T_D_MM page 4', () => {
  const points = [0, 1, 2, 3, 4].map((row) => rop3StartMenuRowPoint(row));
  for (const p of points) {
    assert.ok(Number.isInteger(p.x) && p.x >= 0 && p.x <= 240, `row point x in frame (${p.x})`);
    assert.ok(Number.isInteger(p.y) && p.y >= 0 && p.y <= 400, `row point y in frame (${p.y})`);
  }
  assert.equal(new Set(points.map((p) => `${p.x},${p.y}`)).size, 5, 'five distinct start-menu row points');
});

test('decodeRoP3RunStorage refuses absent/corrupt/foreign envelopes', () => {
  assert.equal(decodeRoP3RunStorage(null), null);
  assert.equal(decodeRoP3RunStorage(''), null);
  assert.throws(() => decodeRoP3RunStorage('not-json'), /JSON|Unexpected/i);
  assert.throws(() => decodeRoP3RunStorage(JSON.stringify({ format: 'other' })), /corrupt\/foreign/);
});

test('rop3ItemBagIds reads the decoded item slots and tolerates null', () => {
  assert.deepEqual(rop3ItemBagIds({ item: { itemSlots: [54, 0] } }), [54, 0]);
  assert.deepEqual(rop3ItemBagIds({ item: { itemSlots: [] } }), []);
  assert.deepEqual(rop3ItemBagIds(null), []);
});

test('[P3-C20] rop3WaitVerdictKind classifies every literal producer', () => {
  const table = {
    'key:OK:advance': 'close',
    'key:OK:advance-page': 'page',
    'key:OK:advance:reveal': 'reveal',
    'key:OK:advance:dwell': 'dwell',
    'key:OK:skip:consume': 'skip',
    'key:down:select:shift:first': 'select-move',
    'key:down:select:shift:1': 'select-move',
    'key:OK:select:confirm': 'select-confirm',
    'key:OK:select:ignored': 'select-ignored',
    'key:OK:popup': 'popup',
    '120,200:advance': 'advance-tap',
    '120,200:advance-page': 'page',
    '120,200:popup': 'popup',
    '120,200:closeUp': 'closeUp',
    '96,331:select:move': 'select-move',
    '96,331:select:confirm': 'select-confirm',
    '25,389:skip:0x23': 'skip-arm',
    x: 'other',
  };
  for (const [input, expected] of Object.entries(table)) {
    assert.equal(rop3WaitVerdictKind(input), expected, `rop3WaitVerdictKind(${input})`);
  }
});

test('[P3-C20] app.js still publishes the exact softkey verdict literals the walker classifies', () => {
  const source = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop3/index.js', __TESTS_URL)), 'utf8');
  assert.ok(source.includes('canvas.dataset.rop3SoftkeyTap = `key:${mapped}:${verdict}`'), 'the keydown verdict producer');
  assert.ok(source.includes("'advance-page'"), 'the page verdict literal');
});
});

// --- tests/rop3-host-adapters.test.js ---
await __suiteDescribe("rop3-host-adapters", async () => {
/** GAME-PACK 3 (RoP3) HOST-ADAPTER integration proofs (node only).
 *
 *  Pins the app-integration contract the final src/app.js + boot wiring rely on:
 *   1. the adapter index composes every surface and each one reaches the live
 *      VM through the ONE `ctx.session` seam (no direct session field access);
 *   2. the audio event mapping - only ops 91/92/28 produce cues, anything else
 *      fails closed;
 *   3. the run driver: continue loads the FULL record, restart re-inits FIRST
 *      and then loads the keep-meta record, and a missing adapter throws;
 *   4. the op18/op30 BLOCKING waits busy/release exactly on the native byte
 *      condition (`_eventManager[0x503] != 0xFF`, `_eventManager[0x5c9] != 0`);
 *   5. fail-closed: a missing saves/dgReinit adapter THROWS rather than
 *      silently no-op'ing.
 */


/** One recording `ctx.session` seam + a publishing ctx, sized for every
 *  surface the pack mounts. */
function makeHost() {
  const calls = [];
  const published = [];
  const gameoverWait = createRoP3TerminalWait('gameover');
  const creditsWait = createRoP3TerminalWait('credits');
  const session = {
    titleActivate: (target) => calls.push(['titleActivate', target]),
    titleHasSave: () => false,
    titleOnPhase: (phase) => calls.push(['titleOnPhase', phase]),
    saveGameState: () => ({ game: {}, profile: { endings: [0, 0, 0, 0], options: [] }, item: { itemSlots: [] } }),
    installRunSave: (decoded, options) => calls.push(['installRunSave', decoded, options]),
    gameoverId: () => 3,
    gameoverWait: () => gameoverWait,
    gameoverFlushEndings: () => calls.push(['gameoverFlushEndings']),
    gameoverResolve: () => calls.push(['gameoverResolve']),
    creditsText: () => 'STAFF ROLL',
    creditsWait: () => creditsWait,
    creditsFinished: () => calls.push(['creditsFinished']),
    hudKey: (key) => calls.push(['hudKey', key]),
    menuTap: (x, y) => { calls.push(['menuTap', x, y]); return 'menu-tap'; },
    menuKey: (key) => { calls.push(['menuKey', key]); return 'menu-key'; },
    collectionActivate: (act, info) => calls.push(['collectionActivate', act, info]),
  };
  const hudDecoded = {
    W: 240, H: 400, pageCount: 1,
    pages: [{
      id: 0, flags: 0, x: 0, y: 0, originX: 0, originY: 0, zoneCount: 1,
      zones: [{ act: 15005, x1: 0, y1: 0, x2: 100, y2: 100, absX1: 0, absY1: 0, absX2: 100, absY2: 100 }],
    }],
  };
  const ctx = {
    ctx: null,
    canvas: null,
    publish: (key, value) => published.push([key, String(value)]),
    gameTickMs: 50,
    content: () => null,
    assets: () => null,
    touch: () => ({ 'td/T_D_MM': { pages: [null, null, null, null, { originX: 0, originY: 0, zones: [{ act: 15001, x1: 0, y1: 0, x2: 100, y2: 100 }] }] } }),
    hudTouch: () => hudDecoded,
    createPlayer: () => null,
    session,
  };
  return { ctx, session, calls, published, gameoverWait, creditsWait };
}

test('adapter index composes every surface with the uniform lifecycle', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx);
  // [p3-G3] select-surface-never-mounted: 'select' JOINS the composition.
  // The op87..90 wait runs the select box + cursor + STimer inside the
  // EventMgr frame the whole time it is parked (EventMgr_drawSelect, touch
  // head @0x49878-0x4990c over the row loop @0x41dc4 `strhne`/`mvn r0,#4`),
  // so the surface must exist from mount-time, not be invented per tap.
  // Move back means: the host once again answering a select with
  // respondSelect(0) instead of the mounted surface's row walk.
  assert.deepEqual(
    Object.keys(adapters).sort(),
    // [PB-N3 audit fix] 'net' joins the composition (packet adapter,
    // mounted from this root like 'select'; its surfaces are SB-19).
    ['audio', 'collection', 'credits', 'front', 'gameover', 'hud', 'menu', 'net', 'saves', 'select', 'title'],
  );
  for (const [name, adapter] of Object.entries(adapters)) {
    for (const method of ROP3_ADAPTER_LIFECYCLE) {
      assert.equal(typeof adapter[method], 'function', `${name}.${method} must exist`);
    }
  }
});

test('every surface reaches the VM only through the single ctx.session seam', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['title', 'hud', 'menu', 'collection'] });

  // title: title -> main menu -> start menu -> new-game-direct -> titleActivate.
  adapters.title.mount();
  assert.deepEqual(host.calls[0], ['titleOnPhase', 'title']);
  adapters.title.handleKey('OK'); // title splash -> main menu
  adapters.title.handleKey('OK'); // main menu row 0 (start) -> start menu
  adapters.title.handlePointer(50, 50); // start menu row 0 -> new-game direct (latched to render tail)
  adapters.title.paint();
  assert.ok(host.calls.some(([name, target]) => name === 'titleActivate' && target === 'new-game'),
    `title seam reached (calls=${JSON.stringify(host.calls)})`);

  // HUD band tap -> hudKey.
  adapters.hud.mount();
  adapters.hud.handlePointer(50, 50);
  assert.ok(host.calls.some(([name]) => name === 'hudKey'), 'hud seam reached');

  // in-game menu tap -> menuTap.
  adapters.menu.mount();
  adapters.menu.handlePointer(10, 20);
  assert.ok(host.calls.some(([name, x, y]) => name === 'menuTap' && x === 10 && y === 20), 'menu seam reached');

  // collection hub key -> collectionActivate.
  adapters.collection.mount();
  adapters.collection.handlePointer(15000);
  assert.ok(host.calls.some(([name]) => name === 'collectionActivate'), 'collection seam reached');
});

test('audio: only ops 91/92/28 produce cues; every other opcode fails closed', () => {
  const published = [];
  const audio = createRoP3AudioAdapter({ publish: (k, v) => published.push([k, String(v)]), createPlayer: () => null });
  // SM_initGlobal @0x8a010 leaves _iBgIdx = 0 with no clip; CheckReloadBg
  // @0x8a068 then answers 0 for a request of 0 and SM_PlayBg only arms it.
  // Use 5 (a different latch) so the cue path actually loads and plays.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 91, operand: 5 }), [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 92, operand: 4 }), [{ play: 'sfx', id: 4 }]);
  // op 91 release (signed byte 0xFF) stops the track; nothing else is a cue.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 91, operand: 0xff }), [{ stop: 'bgm' }]);
  // op 28 takes ZERO operands and is a no-op when nothing is playing.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 28 }), []);
  assert.throws(() => audio.handle({ type: 'opcode', opcode: 28, operand: 1 }), /op 28 takes ZERO operands/);
  for (const opcode of [24, 66, 67, 90, 95]) {
    assert.throws(() => audio.handle({ type: 'opcode', opcode, operand: 0 }), /not an audio opcode/,
      `opcode ${opcode} must not produce an audio cue`);
  }
});

test('effect classifier maps audio ops + the op95 QuickSave modal (and nothing else)', () => {
  assert.deepEqual(classifyRoP3Effect({ type: 'bgm', bgm: 2 }), { host: 'audio', event: { type: 'opcode', opcode: 91, operand: 2 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'bgm', bgm: -1 }), { host: 'audio', event: { type: 'opcode', opcode: 91, operand: 255 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'sound', a: 7 }), { host: 'audio', event: { type: 'opcode', opcode: 92, operand: 7 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'bgmStop' }), { host: 'audio', event: { type: 'opcode', opcode: 28 } });
  // D-1 FIXED: popup/acquire are host surfaces only — their SFX 0 rides the
  // single `sound` effect _openRoP3Popup emits (native ONE SM_PlayEff(0,0)).
  // move back means: they map to cue again and every popup double/triple-plays.
  assert.equal(classifyRoP3Effect({ type: 'popup' }), null);
  assert.equal(classifyRoP3Effect({ type: 'acquire' }), null);
  assert.equal(classifyRoP3Effect({ type: 'quicksavePrompt' }).host, 'quicksave');
  assert.equal(classifyRoP3Effect({ type: 'profileSave' }).host, 'profile');
  assert.equal(classifyRoP3Effect({ type: 'camera' }), null);
  assert.equal(classifyRoP3Effect(null), null);
});

test('run driver: continue loads full, restart re-inits THEN loads keep-meta', async () => {
  const order = [];
  const session = { titleOnPhase: (phase) => order.push(['phase', phase]) };
  const saves = { loadRun: ({ full }) => { order.push(['loadRun', full]); return { run: { mapId: 9 } }; } };
  const driver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => order.push(['new']),
    dgReinit: () => order.push(['dgReinit']),
  });

  const cont = await driver.start('continue');
  assert.deepEqual(order, [['phase', 'exit'], ['loadRun', true]], 'continue = full record, no re-init');
  assert.equal(cont.decoded.run.mapId, 9);

  order.length = 0;
  const restart = await driver.start('restart');
  assert.deepEqual(order, [['phase', 'exit'], ['dgReinit'], ['loadRun', false], ['new']],
    'restart = dg re-init BEFORE the keep-meta load, then lw3 = the map-0 opening (initDGameData @0x4d8dc/@0x4d8ec zero _curMapNum/_mapToLoad)');
  assert.equal(restart.mode, 'restart');

  order.length = 0;
  await driver.start('new');
  assert.deepEqual(order, [['phase', 'exit'], ['new']], 'new game never touches loadRun');
});

test('run driver fails closed when an adapter is missing', async () => {
  const session = { titleOnPhase: () => {} };
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: null }).start('continue'),
    /saves adapter with loadRun\(\) required/,
  );
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: { loadRun: () => null } }).start('restart'),
    /dgReinit/,
  );
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: { loadRun: () => null } }).start('bogus'),
    /unknown mode/,
  );
});

test('gameover wait: busy until the native 0xFF free write, second free inert', () => {
  const wait = createRoP3TerminalWait('gameover');
  assert.equal(wait.busy(), true, 'loadGameOver zeroes 0x503 -> busy (0 != 0xFF)');
  assert.equal(wait.release(), true);
  assert.equal(wait.status().byte, ROP3_TERMINAL_WAITS.gameover.releasedValue);
  assert.equal(wait.busy(), false);
  assert.equal(wait.release(), false, 'a second freeGameOver is inert');
});

test('credits wait: idle until loadStaff arms it, freed only by the 0 write', () => {
  const wait = createRoP3TerminalWait('credits');
  assert.equal(wait.busy(), false, '0x5c9 zero-initialised -> idle before loadStaff');
  wait.arm();
  assert.equal(wait.busy(), true, 'loadStaff arms a non-zero active flag');
  assert.equal(wait.release(), true);
  assert.equal(wait.status().byte, 0);
  assert.equal(wait.busy(), false);
  assert.equal(wait.release(), false, 'a second freeStaff is inert');
});

test('rop3TickMovieBusy: the tickMovie spin test reads the native byte', () => {
  assert.equal(rop3TickMovieBusy('gameover', {}), true, 'absent byte reads 0 -> gameover busy');
  assert.equal(rop3TickMovieBusy('gameover', { 0x503: 0xff }), false);
  assert.equal(rop3TickMovieBusy('credits', {}), false, 'absent byte reads 0 -> credits idle');
  assert.equal(rop3TickMovieBusy('credits', { 0x5c9: 1 }), true);
  assert.throws(() => rop3TickMovieBusy('nope', {}), /unknown kind/);
});

test('gameover adapter pumps to SAVE_WAIT, releases its blocking wait, resolves the VM', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['gameover'] });
  assert.equal(host.gameoverWait.busy(), true, 'wait armed by loadGameOver (busy)');
  assert.equal(adapters.gameover.mount({ endingId: 3 }), true);
  for (let i = 0; i < 300 && adapters.gameover.status().state !== 3; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().state, 3, 'save-wait reached');
  // D1/D3: state 3 mounts the collection modal; a key before it reaches step 1
  // (done) is consumed, and only the step-1 acknowledgement writes em+0x503=4.
  assert.equal(adapters.gameover.handleKey('OK'), 'inert', 'pre-done key is consumed by the save modal');
  for (let i = 0; i < 8 && adapters.gameover.status().saveDone !== true; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().saveDone, true, 'collection save reached step 1');
  assert.equal(adapters.gameover.handleKey('OK'), 'accepted');
  for (let i = 0; i < 5 && !adapters.gameover.status().freed; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, true, 'freeGameOver teardown ran');
  assert.equal(host.gameoverWait.busy(), false, 'the blocking wait released on the native free');
  assert.ok(host.calls.some(([name]) => name === 'gameoverFlushEndings'), 'ending bank flushed');
  assert.ok(host.calls.some(([name]) => name === 'gameoverResolve'), 'VM released from the wait');
});

test('credits adapter frees its blocking wait through the native free condition', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['credits'] });
  assert.equal(host.creditsWait.busy(), false, 'credits idle before loadStaff');
  host.creditsWait.arm(); // loadStaff: the active flag goes non-zero -> BLOCKING
  assert.equal(host.creditsWait.busy(), true);
  assert.equal(adapters.credits.mount(), true);
  for (let i = 0; i < 5000 && !adapters.credits.status().done; i += 1) adapters.credits.tick(50);
  assert.equal(adapters.credits.status().done, true, 'freeStaff reached');
  // S17-02: the final completion frame (899) owns its frame under the wait; release occurs on following tick
  assert.equal(host.creditsWait.busy(), true, 'blocking wait remains active during the completion frame');
  adapters.credits.tick(50);
  assert.equal(host.creditsWait.busy(), false, 'the blocking wait released on the following tick');
  assert.ok(host.calls.some(([name]) => name === 'creditsFinished'), 'creditsFinished seam reached');
});
});

// --- tests/rop3-host-player-waits.test.js ---
await __suiteDescribe("rop3-host-player-waits", async () => {
  const RoP3GameSession = __imp_2_RoP3GameSession;
  const ROP3_PACK = __imp_1_ROP3_PACK;
/** [P3-C20] production host slices with the real VM.
 *
 *  Executes exact AST slices of `src/app.js`'s `rop3GameSlice` (the one rAF
 *  pump's per-frame body) against a real `RoP3GameSession` on synthetic one-
 *  chunk maps. Every rule is pinned to `.analysis/rop3/native/guest3.arm32`:
 *
 *   - a tap text box is BUSY every frame and only the OK key closes it
 *     (EventMgr_KeyPressed @0x4964c is key-gated; tickMovie @0x49f94);
 *   - a counted box (op48/54/55 dwell != 1) closes itself on the event-frame
 *     clock and ignores OK (tickMovie @0x49f40-@0x49f6c);
 *   - an op53 close-up is held until the OK verb clears [em+0x7c]
 *     (KeyPressed @0x497dc-@0x497f4) and frees on the NEXT frame's close-up
 *     class (tickMovie @0x4a060/@0x4a06c -> @0x4a070).
 */

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set(['rop3GameSlice', 'applyRoP3RunLanding']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of EXTRACT) assert.ok(found.has(name), `missing production function ${name}`);

const noop = () => {};

function session(chunk, strings = ['text']) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: chunk.length / 2, hex: chunk }] },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

const marker = (s) => s.effects.filter((e) => e.type === 'sound' && e.a === 7).length; // op92 0x07 marker

/** The exact `rop3GameSlice` host closure with the bindings the design
 *  verified; every missing binding would publish rop3HostError. */
function makeGameSlice(s) {
  const c = {
    rop3: { session: s, syncSceneFromVm: noop },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: { handle: noop } },
    rop3Mini: null, rop3Fx: {},
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3ResetWorldNav: noop, syncRoP3DialoguePaging: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { c.paints.push('room'); },
    rop3PaintRoomAndDialogue: async (t) => { c.paints.push(`dlg:${t}`); },
    paints: [],
  };
  vm.runInContext(`${found.get('rop3GameSlice')}\nglobalThis.gameSlice = rop3GameSlice;`,
    vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  return c;
}

async function slice(c, ms = 50) {
  c.rop3RoomWallPendingMs = ms;
  await c.gameSlice();
  await Promise.resolve();
  c.check();
}

/** [P3-C20] the production run-landing seam with a thrower for runToIdle. */
function makeRunLanding(s) {
  const c = {
    canvas: { dataset: {} },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), runToIdle() { throw new Error('[P3-C20] a live run landing must never drain'); } },
    importRoP3RunRecord: noop, rop3RenderRoomWithBand: async () => ({}),
    rop3Fx: {}, rop3ResetWorldNav: noop, rop3Host: { audio: { handle: noop } },
    drainRoP3Audio: noop, // S16-02: the landing drains the landed header/tick before the repaint
    publishRoP3VmState: noop, notify: noop,
  };
  vm.runInContext(`${found.get('applyRoP3RunLanding')}\nglobalThis.applyLanding = applyRoP3RunLanding;`,
    vm.createContext(c), { timeout: 10000 });
  return c;
}

test('[P3-C20] a tap box holds 30 pump slices and publishes no marker', async () => {
  const s = session('38ff005c07'); // op56 [255, 0], then the op92 0x07 marker
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue', 'op56 parks on the text box');
  assert.equal(s.dialogue.dwell, null, 'op56 with operands 255/0 is a tap box (no dwell)');
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) await slice(c);
  assert.equal(s.wait, 'dialogue', '30 slices with no input and the box still owns the frame (tickMovie @0x49f94)');
  assert.equal(marker(s), 0, 'the op92 marker never ran: the wait was never advanced');
});

test('[P3-C20] a counted box closes itself after its dwell (the contrast case)', async () => {
  const s = session('3000145c07'); // op48 [0, 20]
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue');
  const c = makeGameSlice(s);
  let n = 0;
  for (; n < 60 && s.wait === 'dialogue'; n += 1) await slice(c);
  assert.equal(n, 20, 'the 20-frame dwell closes the box itself (tickMovie @0x49f40-@0x49f6c)');
  assert.equal(marker(s), 1, 'the chunk resumed past the box');
});

test('[P3-C20] op53 close-up: held 30 slices; after the OK verb the NEXT slice frees and resumes', async () => {
  const s = session('3509015c07'); // op53 [9, 1]
  s.enterMap(0);
  assert.equal(s.wait, 'closeUp');
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) await slice(c);
  assert.equal(s.wait, 'closeUp', 'no frame clock releases the hold (tickMovie @0x4a06c)');
  assert.equal(marker(s), 0);
  s.releaseCloseUp(); // the verb the tap/OK leg calls (KeyPressed @0x497f4)
  await slice(c);
  assert.notEqual(s.wait, 'closeUp', 'the released hold frees on the next frame (@0x4a070)');
  assert.equal(marker(s), 1, 'exactly one marker after the release');
});

const gate = (s) => rop3CloseUpLive({
  wait: s.wait, dialogueOpcode: s.dialogue?.opcode ?? null,
  latchedOpcode: s.game?.latchedOpcode ?? -1, skipping: s.skipping === true, load: s.closeUpLoad ?? null,
});

test('[P3-C22] op53 hold: every held slice paints the EventMgr frame', async () => {
  const s = session('3509015c07'); // op53 [9, 1] then the op92 0x07 marker
  s.enterMap(0);
  const c = makeGameSlice(s);
  for (let i = 0; i < 30; i += 1) {
    await slice(c);
    assert.ok(gate(s), `the close-up gate is live after held slice ${i + 1}`);
  }
  assert.equal(c.paints.length, 30, 'every held slice painted');
  assert.deepEqual(c.paints, new Array(30).fill('room'), 'each held slice repaints the room under the close-up');
  s.releaseCloseUp();
  await slice(c);
  assert.equal(c.paints.length, 31);
  assert.equal(gate(s), null, 'the released hold paints no close-up');
});

test('[P3-C22] op53 then op56: the release slice paints the resumed text box', async () => {
  const s = session('35090138ff005c07'); // op53 [9, 1] then op56 [255, 0]
  s.enterMap(0);
  const c = makeGameSlice(s);
  await slice(c);
  s.releaseCloseUp();
  await slice(c);
  assert.equal(s.wait, 'dialogue', 'the resumed script parks on its text box');
  assert.equal(c.paints[c.paints.length - 1], 'dlg:text', 'the release slice paints the resumed dialogue');
});

test('[P3-C22] counted op53 [49,5]: 5 visible frames', async () => {
  const s = session('3531055c07'); // op53 [49, 5] then the marker
  s.enterMap(0);
  assert.ok(gate(s), 'live on the load frame');
  const c = makeGameSlice(s);
  for (let i = 1; i <= 4; i += 1) { await slice(c); assert.ok(gate(s), `live after slice ${i}`); }
  await slice(c);
  assert.equal(gate(s), null, 'null after slice 5');
  // [P3-S21-16] EventMgr_Render @0x4c024-@0x4c02c returns immediately without drawing on event completion
  assert.deepEqual(c.paints, new Array(4).fill('room'), 'completion slice returns before drawing');
  await slice(c); // following frame: GameFrame installed
  assert.deepEqual(c.paints, new Array(5).fill('room'), 'following installed GameFrame paints the room');
  assert.equal(marker(s), 1, 'the marker ran after the counted close-up ended');
});

test('[P3-C20] a continued run parks on its entry text (scene 92), never drained', async () => {
  const s = newSession(loadWorld());
  const c = makeRunLanding(s);
  await c.applyLanding({ run: { mapId: 92 } }, {});
  assert.equal(c.canvas.dataset.rop3SaveError, undefined, `the landing must not call runToIdle (${c.canvas.dataset.rop3SaveError})`);
  assert.equal(JSON.parse(c.canvas.dataset.rop3RunRestored).mapId, 92);
  assert.equal(s.wait, 'yield', 'the entry arms the deferred map frame');
  let n = 0;
  while (n < 60 && s.wait !== 'dialogue') { s.tick(); n += 1; }
  assert.equal(s.wait, 'dialogue', 'the entry parks on its first authored text');
  assert.equal(s.dialogue.textId, 0);
  assert.equal(s.dialogue.opcode, 50, 'op50 entry box');
  assert.equal(s.dialogue.dwell, null, 'tap box carries no dwell');
  assert.equal(s.dialogue.rawText, '그래도 다행이에요.`;못된 놈들이 아니어서.');
  for (let i = 0; i < 30; i += 1) s.tick();
  assert.equal(s.wait, 'dialogue', '30 frames leave the entry box parked (tickMovie @0x49f94)');
  assert.equal(s.dialogue.textId, 0, 'the text did not advance without a key');
});
});

// --- tests/rop3-hud-name-outline-faithful.test.js ---
await __suiteDescribe("rop3-hud-name-outline-faithful", async () => {
/** S09-06 — the active companion's HUD name carries its original outline.
 *
 *  GameFrame_drawUIBack(0,7,3) @0x50710: after the getCurUserIsHero gate
 *  @0x4c55c, 0x50784 sets fill 0xc7bdad (literal @0x50ab0), 0x507a8 loads
 *  outline 0x2d2b27 (literal @0x50abc) and 0x507c8 calls ItemData_DrawOutlineText
 *  @0x6a200, which reaches HF_DrawTextOutlineH2 @0x6522c: every glyph stamps
 *  its nine-neighbour outline through HF_DrawOutlinePixel @0x637a0 BEFORE its
 *  fill (HF_DrawPixel @0x63f78). The pen is (X+0x1e, Y+4) = (30, 11).
 *
 *  The shipped 안승범 name therefore covers 365 pixels: 116 fill pixels
 *  (0xc7bdad -> RGB565 word 0xc5f5) and 249 outline pixels (0x2d2b27 ->
 *  0x2944). The painter must drive the real HUD plan/painter with the shipped
 *  pack-3 bitmap font.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const HAVE_ASSETS = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'))
  && fs.existsSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));

function recordFills() {
  const pixels = new Map();
  const ctx = {
    fillStyle: '#000000', globalAlpha: 1,
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
      }
    },
    drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
  };
  return { ctx, pixels };
}

test('HUD companion name paints the native 0x2d2b27 outline before each glyph fill', { skip: !HAVE_ASSETS }, () => {
  const glyphs = readJson(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'));
  const font = createBitmapFont(glyphs);
  const shell = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));
  const rec = shell.records['td/T_D_IG'];
  const ig = decodeTouchLayout(
    Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)),
    { name: 'td/T_D_IG', expectPages: 15 },
  );
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  // A companion (non-hero) is the active cursor character: the 0x50754 gate
  // falls through to the (X,Y,3) name arm.
  const plan = describeHudBandDraw({ decodedIG: ig, charName: '안승범', barHeight: 30, frameWidth: 120, lcd });
  const text = plan.ops.find((o) => o.kind === 'outlineText');
  assert.ok(text, 'name arm emits the outlineText op @0x507c8');
  assert.deepEqual([text.x, text.y], [30, 11], '(X+0x1e, Y+4) pen @0x507b0/@0x50764');

  const { ctx, pixels } = recordFills();
  const banks = {
    [ROP3_HUD_GB.record]: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
    'i/MGR_QUICK': Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
  };
  const audit = paintRoP3HudBand(ctx, plan, { banks, font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  assert.equal(audit.suppressed, false);
  assert.deepEqual(audit.missing, []);

  // Only the name text uses fillRect in the name window (30.., 11..).
  const name = [...pixels.entries()].filter(([k]) => {
    const [x, y] = k.split(',').map(Number);
    return x >= 28 && y >= 9 && x < 200 && y < 40;
  });
  const byColor = new Map();
  for (const [, color] of name) byColor.set(color, (byColor.get(color) ?? 0) + 1);
  // 0xc7bdad -> 565 0xc5f5 -> CSS #c6bead; 0x2d2b27 -> 565 0x2944 -> #292821.
  assert.equal(name.length, 365, 'native unique ink/outline coverage for the shipped name');
  assert.equal(byColor.get('#292821'), 249, 'outline pixels (HF_DrawOutlinePixel @0x637a0)');
  assert.equal(byColor.get('#c6bead'), 116, 'fill pixels (HF_DrawPixel @0x63f78)');
});

test('S06-06: HF_DrawTextOutlineH2 @0x6522c per-glyph outline-then-fill allows subsequent outline to overwrite earlier fill', { skip: !HAVE_ASSETS }, () => {
  const glyphs = readJson(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'));
  const font = createBitmapFont(glyphs);
  const shell = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));
  const rec = shell.records['td/T_D_IG'];
  const ig = decodeTouchLayout(
    Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)),
    { name: 'td/T_D_IG', expectPages: 15 },
  );
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const plan = describeHudBandDraw({ decodedIG: ig, charName: '하무열', barHeight: 30, frameWidth: 120, lcd });
  const { ctx, pixels } = recordFills();
  const banks = {
    [ROP3_HUD_GB.record]: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
    'i/MGR_QUICK': Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
  };
  paintRoP3HudBand(ctx, plan, { banks, font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  // Native HF_DrawTextOutlineH2 @0x6522c draws each glyph's 3x3 outline before its fill,
  // so the second glyph outline overwrites pixel (40, 16) with the dark outline pen #292821 (0x2944).
  assert.equal(pixels.get('40,16'), '#292821', 'pixel (40,16) carries dark outline pen #292821, not fill #c6bead');
});
});
