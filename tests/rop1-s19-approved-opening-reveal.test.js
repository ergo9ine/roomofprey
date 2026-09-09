/**
 * Round-26 review fix (S19-03 / S19-V01 / S19-V02 / S19-V03): the pack-1
 * typewriter must walk the corrected (served) text that layoutText laid out,
 * not the shipped rawText, because approved opening corrections (ROP1-B292,
 * ROP1-B293, ROP1-B295, ROP1-B296, ROP1-B297) change the served length and
 * every page rawStart/rawEnd and item rawIndex are offsets into the served
 * string.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves map strings verbatim, and the typewriter advances through
 * the served string with HF_GetNextLen 0x472c0 (char mode) / HF_GetNextWord
 * 0x47178 (word mode). The port's approved corrections are applied at
 * layout (tokenizeRawText); this test drives the real production host
 * (pagesForDialogue/tickDialogueReveal extracted from src/app.js) against a
 * live GameSession twice: production (shipped maps) vs expected (maps
 * patched so the entry already IS the corrected text, i.e. the native
 * reveal rule applied to the served string). Per-tick reveal sequences must
 * be identical, every page must end fully revealed (last glyph shown, page-
 * end arrow condition true), and 106:38 word mode must have no zero-glyph
 * tick (26 ticks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { fnSource } from './helpers/host-input-source.js';

const { layoutText } = textModule;
// The production composition (tokenizeRawText): tutorial-icon corrections
// first, then opening-text corrections.
const servedDialogueText = (rawText, opts) => textModule.approvedOpeningText(
  textModule.approvedTutorialIconText(rawText, opts), opts,
);
const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJsonShipped = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

const imageDimensions = {};
for (const map of mapsJsonShipped.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

const mapText = (mapsJson, mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

/**
 * Targets: [mapId, textId]. Each covers one review item's length-changing
 * correction: 106:54/105:10 lengthen (S19-03), 106:52 shortens (S19-03),
 * 106:63 shortens (S19-V01), 106:36 shortens by 2 (S19-V02), 105:20/106:8
 * lengthen (S19-V03), 106:38 removes '; ' after 표시됨. (S19-V03 word mode).
 */
const TARGETS = [
  [106, 54],
  [105, 10],
  [106, 52],
  [106, 63],
  [106, 36],
  [105, 20],
  [106, 8],
  [106, 38],
];

function patchedMaps() {
  const clone = JSON.parse(JSON.stringify(mapsJsonShipped));
  for (const [mapId, textId] of TARGETS) {
    const ids = { packId: 1, mapId, textId };
    const entry = clone.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId);
    entry.text = servedDialogueText(entry.text, ids);
  }
  return clone;
}
const mapsJsonExpected = patchedMaps();

function createHost(session, mode) {
  const ctx = vm.createContext({
    session, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: mode,
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext([
    'advanceRevealOnce', 'flatPageItems', 'slicePageForReveal',
    'pagesForDialogue', 'tickDialogueReveal',
  ].map((n) => fnSource(n)).join('\n'), ctx);
  return ctx;
}

function stateOf(ctx) {
  const pages = ctx.pagesCache.pages;
  const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
  const items = ctx.flatPageItems(page);
  return {
    page: ctx.pageIndex,
    shown: ctx.revealShown,
    of: items.length,
    offset: ctx.pagesCache.nativeRawOffset,
    rawEnd: page.rawEnd,
    full: ctx.revealShown >= items.length && ctx.pagesCache.nativeRawOffset >= page.rawEnd,
    text: items.slice(0, ctx.revealShown)
      .map((it) => (it.kind === 'glyph' ? it.char : `[${it.letter}]`)).join(''),
  };
}

/** Run the typewriter of one textbox through every page; returns the trace. */
function traceTextbox(session, mode) {
  const ctx = createHost(session, mode);
  const snap0 = session.snapshot();
  const layout = dialogueLayout(snap0, snap0.effectSprite !== null);
  assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
  ctx.pagesForDialogue(snap0, layout); // birth frame primes pagesCache
  const trace = [];
  for (let guard = 0; guard < 2000; guard += 1) {
    const moved = ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    const st = stateOf(ctx);
    if (moved) {
      trace.push({ kind: 'tick', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full });
      continue;
    }
    trace.push({ kind: 'idle', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full, text: st.text });
    const proceed = { textbox: session.dialogue, result: 'pending' };
    ctx.tickDialogueReveal(session.snapshot(), session.dialogue, proceed);
    if (proceed.result === 'retire' || ctx.pagesCache.nativeTextboxRetired === true) break;
    assert.ok(proceed.result === 'serviced' || proceed.result === 'pending',
      `unexpected proceed result ${proceed.result}`);
  }
  return trace;
}

/** Drain a session to the target textbox; returns the trace (or null). */
function runTarget(mapsJson, clearCount, mapId, textId, mode) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(mapId);
  for (let guard = 0; guard < 20000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      if (snap.mapId === mapId && snap.dialogue?.textId === textId) {
        assert.equal(session.gamePack?.id, 1, 'session must be pack 1 for the native reveal branch');
        return traceTextbox(session, mode);
      }
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  return null;
}

/** First clearCount (0 then 1) at which the target is reached. */
function findClearCount(mapId, textId) {
  for (const cc of [0, 1]) {
    const session = new GameSession({ mapsJson: mapsJsonShipped, spritesJson, imageDimensions, clearCount: cc });
    session.loadMap(mapId);
    for (let guard = 0; guard < 20000 && session.snapshot().status === 'waiting'; guard += 1) {
      const snap = session.snapshot();
      if (snap.wait === 'dialogue') {
        if (snap.mapId === mapId && snap.dialogue?.textId === textId) return cc;
        session.advanceDialogue();
      } else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'select') session.respondSelect(0);
      else if (snap.wait === 'animation' || snap.wait === 'title') {
        session.didRender();
        session.tick();
      } else session.tick();
    }
  }
  return null;
}

for (const [mapId, textId] of TARGETS) {
  for (const mode of ['basic', 'word']) {
    test(`opening reveal walks the served text: map ${mapId}:${textId} ${mode} mode`, () => {
      const cc = findClearCount(mapId, textId);
      assert.ok(cc === 0 || cc === 1, `map ${mapId}:${textId} must be reached in the opening`);
      const shipped = mapText(mapsJsonShipped, mapId, textId);
      assert.notEqual(servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
        `map ${mapId}:${textId} must carry a length-changing correction`);
      const prod = runTarget(mapsJsonShipped, cc, mapId, textId, mode);
      const exp = runTarget(mapsJsonExpected, cc, mapId, textId, mode);
      assert.ok(prod && exp, `map ${mapId}:${textId} must trace in both variants`);
      // The whole per-tick sequence (page, shown, offset, full) must equal
      // the native rule applied to the served string.
      assert.deepEqual(prod, exp,
        `map ${mapId}:${textId} ${mode}: production reveal must match the served-text reveal`);
      const idle = [...prod].reverse().find((r) => r.kind === 'idle');
      assert.ok(idle, `map ${mapId}:${textId} ${mode}: must idle on the last page`);
      assert.equal(idle.shown, idle.of, `map ${mapId}:${textId} ${mode}: last glyph revealed`);
      assert.ok(idle.offset >= idle.rawEnd, `map ${mapId}:${textId} ${mode}: nativeRawOffset reaches rawEnd`);
      assert.equal(idle.full, true, `map ${mapId}:${textId} ${mode}: page fully revealed (arrow condition)`);
      assert.ok(idle.text.endsWith('.'), `map ${mapId}:${textId} ${mode}: final '.' is typed`);
      if (mapId === 106 && textId === 38 && mode === 'word') {
        const ticks = prod.filter((r) => r.kind === 'tick');
        assert.equal(ticks.length, 26, '106:38 word mode must take exactly 26 ticks');
        for (let i = 1; i < ticks.length; i += 1) {
          assert.ok(ticks[i].shown > ticks[i - 1].shown,
            `106:38 word mode: tick ${i} must reveal at least one glyph (no empty tick)`);
        }
      }
    });
  }
}
