/** GAME-PACK 2 (RoP2) in-game integration tests — pure node (no browser).
 *
 * Covers the seams this phase wired into the VM-driven pack-2 game:
 *   1. the HNF font payload reconstruction (byte-identity to RoP1 for the
 *      shared tables, genuine RoP2 for HFK) feeding `createBitmapFont`;
 *   2. the `HF_*` text drawer (markup, wrap, reveal, no a..i icon collapse);
 *   3. the room sprite planner (mf placed-sprite/overlay tables -> frames);
 *   4. the op20 -> minigame launch -> RoP2 resolveMinigame (SUC/FAIL switch);
 *   5. the content.json catalog reader (items/keywords/recipes/disasm/rooms).
 *
 * Reads the read-only extraction records + the staged pack artifacts; skips
 * cleanly if a source is absent (both trees are gitignored build inputs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  composeKoreanGlyphBytes, createBitmapFont, ksIndexForPair,
  KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX,
} from '../src/render/font.js';
import { tokenizeRoP2, layoutRoP2Text, drawRoP2Page, sliceRoP2PageForReveal, ROPE2_COLOR, rop2GlyphInk } from '../src/render/rop2/text.js';
import {
  decodeRoP2Font, isRoP2FontRenderable, isRoP2GlyphPayload,
  rop2Cp949GlyphBytes, rop2NativeGlyphBytes, rop2NormalizeHfkRows, HFK_CELL_BYTES,
} from '../src/render/rop2/font.js';
import { planRoomSprites, spriteResourceNames, overlayResourceNames } from '../src/render/rop2/room.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchEvent } from '../src/game/state.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../src/game/rop2/minigames/index.js';
import { loadRoP2Content, mixCandidates, disassemblyOutputs, getRoP2RoomTitle } from '../src/resources/rop2/catalogs2.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const R1REC = path.join(ROOT, '.analysis', 'records');
const A2 = path.join(ROOT, 'public', 'assets2');

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const have = exists(R2REC) && exists(R1REC);
const havePack = exists(path.join(A2, 'content.json')) && exists(path.join(A2, 'sprites.json')) && exists(path.join(A2, 'maps.json')) && exists(path.join(A2, 'manifest.json'));

const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
const bytesEq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test('rop2 font: HNF payloads reconstruct a real RoP2 bitmap font (identity + HFK differs)', { skip: !have }, () => {
  const hfe = readRec(R2REC, 1099); const rfte = readRec(R1REC, 462);
  const hit = readRec(R2REC, 1101); const rftt = readRec(R1REC, 464);
  const hct = readRec(R2REC, 1098); const t844 = readRec(R2REC, 1102);
  const rftc = readRec(R1REC, 461); const hfk = readRec(R2REC, 1100); const rftk = readRec(R1REC, 463);
  assert.ok(hfe && rfte && hit && rftt && hct && t844 && rftc && hfk && rftk, 'records present');
  assert.ok(bytesEq(stripHnf(hfe), rfte), 't/HFE payload == RoP1 t/RFTE (ASCII)');
  assert.ok(bytesEq(hit, rftt), 't/HIT == RoP1 t/RFTT (Johab index)');
  assert.ok(bytesEq(hct, rftc.subarray(0, 93)), 't/HCT == RoP1 t/RFTC[0..92]');
  assert.ok(bytesEq(t844, rftc.subarray(93, 199)), 't/T844 == RoP1 t/RFTC[93..198]');
  const C = new Uint8Array([...hct, ...t844]);
  const K2 = stripHnf(hfk);
  const glyph2raw = composeKoreanGlyphBytes(C, K2, hit, ksIndexForPair(0xb0, 0xa1)); // 가, raw (right,left) rows
  const glyph2 = composeKoreanGlyphBytes(C, rop2NormalizeHfkRows(K2), hit, ksIndexForPair(0xb0, 0xa1));
  const glyph1 = composeKoreanGlyphBytes(rftc, rftk, rftt, ksIndexForPair(0xb0, 0xa1));
  assert.ok(K2.length === 7920, 'HFK payload is 360x22');
  assert.ok(glyph2raw.some((v, i) => v !== glyph1[i]), 'raw t/HFK differs from RoP1 (rows are stored (right,left), not (left,right))');
  assert.ok(glyph2.every((v, i) => v === glyph1[i]), 'after row normalization 가 composes to the RoP1 shape (the difference IS the row byte order)');
  // build the served-shape font and confirm it blits
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const keys = new Array(KS_COUNT); const kb = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail); keys[idx] = dec.decode(Uint8Array.of(lead, trail)); kb.set(composeKoreanGlyphBytes(C, rop2NormalizeHfkRows(K2), hit, idx), idx * 22);
  }
  const font = createBitmapFont({ schemaVersion: 1, asciiBytes: [...stripHnf(hfe)], koreanBytes: [...kb], unicodeKeys: keys });
  assert.equal(font.glyphForChar('가').kind, 'korean');
  assert.equal(font.glyphForChar('A').kind, 'ascii');
});

test('rop2 HF drawer: markup tokens, wrap, reveal, and a..i stay plain glyphs', { skip: !have }, () => {
  const hfe = readRec(R2REC, 1099); const hit = readRec(R2REC, 1101);
  const hct = readRec(R2REC, 1098); const t844 = readRec(R2REC, 1102); const hfk = readRec(R2REC, 1100);
  const C = new Uint8Array([...hct, ...t844]); const K2 = rop2NormalizeHfkRows(stripHnf(hfk));
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const keys = new Array(KS_COUNT); const kb = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail); keys[idx] = dec.decode(Uint8Array.of(lead, trail)); kb.set(composeKoreanGlyphBytes(C, K2, hit, idx), idx * 22);
  }
  const font = createBitmapFont({ schemaVersion: 1, asciiBytes: [...stripHnf(hfe)], koreanBytes: [...kb], unicodeKeys: keys });

  const raw = '}동전을 살피고 있는 수혁씨에게 짧은 머리의 여자가 말을 걸었다.&';
  const toks = tokenizeRoP2(raw);
  assert.equal(toks[0].type, 'color', 'leading } is an emphasis color token');
  assert.ok(toks.some((t) => t.type === 'color' && t.raw === '&'), 'trailing & is a color token');
  assert.ok(!toks.some((t) => t.type === 'icon'), 'RoP2 drawer never treats letters as icons');
  const layout = layoutRoP2Text(raw, { font });
  assert.equal(layout.pages.length, 1);
  assert.ok(layout.pages[0].lines.length >= 2, 'a long line wraps inside the 218px box');
  for (const line of layout.pages[0].lines) {
    assert.ok(line.items.reduce((m, it) => Math.max(m, it.x + it.advance), 0) <= layout.width + 11, 'no line overflows the wrap width');
  }
  let rects = 0; const ctx = { fillStyle: '', fillRect() { rects += 1; } };
  const drawn = drawRoP2Page(ctx, font, layout.pages[0], 11, 337);
  assert.ok(drawn >= 10 && rects > 100, `glyph pixels blit (${drawn} glyphs, ${rects} px)`);
  const half = sliceRoP2PageForReveal(layout.pages[0], 5);
  assert.equal(half.lines[0].items.length, 5, 'reveal slices to the typed prefix');
});

test('rop2 room planner: first-room sprites + overlays resolve to in-range frames', { skip: !havePack }, () => {
  const maps = JSON.parse(fs.readFileSync(path.join(A2, 'maps.json'), 'utf8'));
  const sp = JSON.parse(fs.readFileSync(path.join(A2, 'sprites.json'), 'utf8'));
  const man = JSON.parse(fs.readFileSync(path.join(A2, 'manifest.json'), 'utf8'));
  const defs = new Map();
  for (const s of sp.sprites) if (s.kind === 'definition' && typeof s.payloadHex === 'string') defs.set(s.name, s.payloadHex);
  const rec = new Map(man.records.map((r) => [r.name, r]));
  const img = new Map(man.images.map((i) => [i.id, i]));
  const scenario = loadRoP2Scenario(maps);
  const room = scenario.byRoom.get(0);
  const hexToBytes = (hex) => { const o = new Uint8Array(hex.length / 2); for (let i = 0; i < o.length; i++) o[i] = Number.parseInt(hex.substr(i * 2, 2), 16); return o; };
  const plans = planRoomSprites(room, {
    parseDefinition: (n) => (defs.has(n) ? hexToBytes(defs.get(n)) : null),
    containerChildren: (n) => ((rec.get(n)?.imageIds) || []).map((id) => img.get(id)).filter(Boolean).map((m) => ({ width: m.width, height: m.height })),
    ox: 0, oy: 0,
  });
  assert.ok(plans.length >= 1, `room 0 plans placed sprites/overlays (${plans.length})`);
  for (const p of plans) {
    const childCount = ((rec.get(p.container)?.imageIds) || []).length;
    for (const part of p.parts) {
      assert.ok(part.child >= 0 && part.child < childCount, `${p.definition} child ${part.child} in container ${childCount}`);
      assert.ok(Number.isFinite(part.x) && Number.isFinite(part.y), 'part coords finite');
    }
  }
  assert.ok(plans.some((p) => p.parts.length >= 1), 'at least one frame emits drawable parts');
  // name resolution contract
  assert.deepEqual(spriteResourceNames(3), { definition: 'sno/SPR_NO_03', container: 'ino/IMG_NO_03' });
  assert.equal(overlayResourceNames({ resourceIndex: 1 }, [0, 1, 2]).definition, 'sao/SPR_AO_00');
});

test('rop2 op20: scene 92 launches Timing slot 8 and resolveMinigame sets the SUC switch + reloads', { skip: !havePack }, () => {
  const maps = JSON.parse(fs.readFileSync(path.join(A2, 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings }));
  const imgDim = new Map(); for (let i = 0; i < 47; i++) imgDim.set(i, { w: 300, h: 400 });
  const session = new RoP2GameSession({ maps: vmMaps, sprites: [], imageDimensions: imgDim, gamePack: ROP2_PACK, clearCount: 0 });
  session.loadMap(92);
  let guard = 0;
  while (guard < 600 && session.busy && session.wait !== 'minigame') {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, 'minigame', 'op20 parked the VM on a minigame wait');
  assert.equal(session.pendingRequest.slot, 8, 'the launched slot is 8');
  assert.equal(session.mapId, 92, 'origin room is 92');
  const snap = session.resolveMinigame({ id: 8, outcome: 'success' });
  assert.equal(getSwitchEvent(session.game, SUC_SWITCH[8]), 1, 'success set SUC_SWITCH[8] (61)');
  assert.equal(getSwitchEvent(session.game, FAIL_SWITCH[8]), 0, 'failure bit stays clear on success');
  assert.equal(snap.mapId, 92, 'the origin room reloaded');
  const res = session.effects.filter((e) => e.type === 'minigameResult').pop();
  assert.equal(res.flagSet, 61, 'the result effect records flag 61');
});

test('rop2 content reader: catalogs, mix/disasm lookups and room titles', { skip: !havePack }, () => {
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(A2, 'content.json'), 'utf8')));
  assert.equal(content.items.length, 137);
  assert.equal(content.keywords.length, 165);
  assert.equal(content.chars.length, 10);
  assert.equal(content.roomTitles.length, 47);
  assert.equal(getRoP2RoomTitle(content, 0), '오래된 식당', 'map 0 room title from content.json');
  const coin = content.itemById.get(0);
  assert.equal(coin.name, '동전');
  const reader = content.itemById.get(133);
  assert.ok(reader.disAsm >= 0, 'item 133 has a disasm row');
  const dis = disassemblyOutputs(content, 133);
  assert.ok(dis && Array.isArray(dis.outputs) && dis.outputs.length >= 1, 'disasm outputs resolve');
  // a combinable item yields recipe candidates with a partner + results
  const combo = content.items.find((it) => (it.mix || []).some((m) => Number.isInteger(m) && m >= 0));
  const cands = mixCandidates(content, combo.id);
  assert.ok(cands.length >= 1 && Number.isInteger(cands[0].partner), 'mix slots resolve to recipes');
});

/* ---- native glyph-mapping oracles ----------------------------------------
 * These prove what the earlier tests never did: that a given CP949 code
 * lands on its NATIVE RoP2 glyph. The oracle recomputes the expected bitmap
 * straight from the raw HFK/HCT/T844/HIT records with the
 * HF_DrawTextAnchorH2 @0x55844..0x55a0c fetch (rop2NativeGlyphBytes), then
 * compares byte-exactly against what the drawer pipeline blits from the
 * served payload table. The negative half re-runs the PREVIOUS mapping —
 * RoP1's t/RFTK bank at the same index (same length, different content) —
 * the stale-bank failure that renders well-formed but WRONG syllables.
 * ------------------------------------------------------------------------ */
const GLYPH_PAYLOAD = path.join(A2, 'font-glyphs.json');
const OPENING_LINE = '}테이블 위에 &{동전&}이 놓여 있다.` 변색되어 얼마인지는 잘 보이지 않았다.&';
/* HONESTY pass (item 7a): the glyph oracles compare the SERVED pack atlas.
 * When this environment declares the pack should exist (the .analysis/rop2
 * source corpus stage-rop2-pack.mjs consumes is present), a missing
 * public/assets2/font-glyphs.json is a FAILURE, never a silent skip CI can
 * pass over; only a genuinely unstaged dev checkout (no corpus) may skip. */
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop2', 'assets'));
const GLYPH_DEV_SKIP = !have || (!PACK_EXPECTED && !exists(GLYPH_PAYLOAD));
function assertGlyphPackStaged() {
  assert.ok(exists(GLYPH_PAYLOAD) && exists(path.join(A2, 'font.json')),
    'the served RoP2 glyph pack (public/assets2/font-glyphs.json + font.json) is missing although this '
    + 'environment declares the pack should exist (.analysis/rop2/assets source corpus present). '
    + 'Silently skipping the glyph oracles is forbidden: run scripts/stage-rop2-pack.mjs and re-run.');
}

const cp949Map = () => {
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const m = new Map();
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead += 1) {
    for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail += 1) {
      m.set(dec.decode(Uint8Array.of(lead, trail)), [lead, trail]);
    }
  }
  return m;
};

const rop2Tables = () => {
  const hct = readRec(R2REC, 1098);
  const t844 = readRec(R2REC, 1102);
  return {
    C: new Uint8Array([...hct, ...t844]),
    K2: stripHnf(readRec(R2REC, 1100)),
    HIT: readRec(R2REC, 1101),
  };
};

test('rop2 HF glyph oracle: the opening line blits NATIVE HFK glyphs (per-CP949 bitmap byte-exact vs @0x55844 fetch)', { skip: GLYPH_DEV_SKIP }, () => {
  assertGlyphPackStaged();
  const { C, K2, HIT } = rop2Tables();
  const payload = JSON.parse(fs.readFileSync(GLYPH_PAYLOAD, 'utf8'));
  assert.ok(isRoP2GlyphPayload(payload), 'served font-glyphs.json is a payload-bearing glyph table');
  assert.equal(isRoP2FontRenderable(payload), true, 'the payload table is renderable');
  const audit = decodeRoP2Font(JSON.parse(fs.readFileSync(path.join(A2, 'font.json'), 'utf8')));
  assert.equal(isRoP2FontRenderable(audit), false, 'the font.json audit alone is never renderable');
  const font = createBitmapFont(payload);
  const pairs = cp949Map();
  const layout = layoutRoP2Text(OPENING_LINE, { font });
  const items = layout.pages.flatMap((p) => p.lines.flatMap((l) => l.items.map((it) => ({ ...it, lineIndex: l.lineIndex, pageY: p.pageIndex }))));
  assert.ok(!items.some((it) => it.char === '`'), 'backtick is consumed as the native pause char, never drawn');
  assert.ok(items.filter((it) => pairs.has(it.char)).length >= 20, 'the line carries >= 20 Korean glyphs');

  // Blit through the drawer into a pixel surface (16px cells overlap at
  // advance 11 natively, so each item is also isolated onto a clean page).
  const px = new Map();
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { if (w === 1 && h === 1) px.set(`${x},${y}`, this.fillStyle); } };
  const drawn = drawRoP2Page(ctx, font, layout.pages[0], 20, 100, { lineHeight: layout.lineHeight });
  assert.equal(drawn, layout.pages[0].lines.flatMap((l) => l.items).length);
  const K2raw = stripHnf(readRec(R2REC, 1100));
  let nativeChecks = 0;
  let prevDiffers = 0;
  for (const line of layout.pages[0].lines) {
    for (const it of line.items) {
      const pair = pairs.get(it.char);
      if (!pair) continue;
      const [lead, trail] = pair;
      const idx = ksIndexForPair(lead, trail);
      const native = rop2NativeGlyphBytes({ c: C, hfk: K2, hit: HIT }, lead, trail);
      const gx = new Map();
      const gctx = { fillStyle: '', fillRect(x, y, w, h) { if (w === 1 && h === 1) gx.set(`${x},${y}`, this.fillStyle); } };
      drawRoP2Page(gctx, font, { lines: [{ items: [{ ...it, drawX: 0 }], lineIndex: 0 }] }, 0, 0, { lineHeight: 1 });
      const windowed = new Uint8Array(HFK_CELL_BYTES);
      for (let row = 0; row < 11; row += 1) {
        for (let col = 0; col < 16; col += 1) {
          // HF_DrawPixel stores the pen's 565 word (HF_SetColor @0x52c88 —
          // tests/rop2-parity-primitives.test.js), so a lit pixel carries the
          // quantised ink of the item colour.
          if (gx.get(`${col},${row}`) === rop2GlyphInk(it.color)) windowed[row * 2 + (col >> 3)] |= 0x80 >> (col % 8);
        }
      }
      assert.deepEqual([...windowed], [...native], `drawer blits the native HFK glyph for ${it.char} (idx ${idx})`);
      nativeChecks += 1;
      // Negative: the PREVIOUS (buggy) mapping — composing the RAW, un-
      // normalized t/HFK payload (each 16-bit row stored (right,left), which
      // the native blit @0x55d4c/@0x55d9c compensates for but drawGlyph does
      // not) — must yield a DIFFERENT glyph: the per-row rotation is exactly
      // the well-formed-but-wrong-syllable failure seen in the browser.
      const stale = composeKoreanGlyphBytes(C, K2raw, HIT, idx);
      if (stale.some((v, i) => v !== native[i])) prevDiffers += 1;
    }
  }
  assert.ok(nativeChecks >= 20, `per-glyph native comparisons ran (${nativeChecks})`);
  assert.ok(prevDiffers >= 1, 'the previous (unnormalized HFK) mapping differs from native for at least one syllable');
  assert.equal(prevDiffers, nativeChecks, 'the previous mapping differs from native for EVERY syllable of the line');

  // Markup/color parity (t/CTT): narration '}' gold, '&{' keyword, '&}' back.
  const colorOf = (ch, from = 0) => items.find((it) => it.char === ch && it.rawIndex >= from);
  assert.equal(colorOf('테').color, ROPE2_COLOR['}'], 'narration after } uses the native CTT gold');
  assert.equal(ROPE2_COLOR['}'], '#c69f59', '} is native #c69f59 (t/CTT)');
  assert.equal(ROPE2_COLOR['{'], '#d78330', '{ is native #d78330 (t/CTT)');
  assert.equal(ROPE2_COLOR['&'], '#ffffff', '& is native white (t/CTT)');
  assert.equal(colorOf('동').color, ROPE2_COLOR['{'], '&{ opens the keyword color');
  assert.equal(colorOf('전').color, ROPE2_COLOR['{'], 'keyword span keeps { color');
  const afterKeyword = items.find((it) => it.char === '이');
  assert.equal(afterKeyword.color, ROPE2_COLOR['}'], '&} closes the keyword back to } gold');
});

test('rop2 CP949 glyph helper: rop2Cp949GlyphBytes agrees with the native fetch and a desynced atlas throws', { skip: GLYPH_DEV_SKIP }, () => {
  assertGlyphPackStaged();
  const { C, K2, HIT } = rop2Tables();
  const payload = JSON.parse(fs.readFileSync(GLYPH_PAYLOAD, 'utf8'));
  const samples = ['테', '이', '블', '위', '에', '동', '전', '놓', '여', '있', '다', '가', '힝'];
  const dec = new TextDecoder('euc-kr');
  for (const ch of samples) {
    let found = null;
    for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX && !found; lead += 1) {
      for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail += 1) {
        if (dec.decode(Uint8Array.of(lead, trail)) === ch) { found = [lead, trail]; break; }
      }
    }
    assert.ok(found, `${ch} is a KS syllable`);
    const got = rop2Cp949GlyphBytes(payload, found[0], found[1]);
    const native = rop2NativeGlyphBytes({ c: C, hfk: K2, hit: HIT }, found[0], found[1]);
    assert.equal(got.index, ksIndexForPair(found[0], found[1]), 'helper uses the native (lead-0xb0)*94+trail-0xa1 index');
    assert.equal(got.char, ch, 'helper decodes the CP949 pair');
    assert.deepEqual([...got.bytes], [...native], `served atlas glyph for ${ch} equals the native HFK fetch`);
  }
  // A stale / desynced payload must fail loudly instead of blitting a wrong
  // syllable: swap two unicode keys and expect the RangeError.
  const broken = { ...payload, unicodeKeys: [...payload.unicodeKeys] };
  [broken.unicodeKeys[0], broken.unicodeKeys[2]] = [broken.unicodeKeys[2], broken.unicodeKeys[0]];
  assert.throws(() => rop2Cp949GlyphBytes(broken, 0xb0, 0xa1), /glyph desync/);
  assert.throws(() => rop2Cp949GlyphBytes(payload, 0xa0, 0xa1), /KS lead/);
});
