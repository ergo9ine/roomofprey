/** RoP2 text-opcode + HF glyph AUDIT (headless, raster read-back; no browser).
 *
 * The dialogue wait was re-homed from op21 onto the real text opcodes
 * (EventMgr_setTextScript @0x3e3fc cases 37/38/39/41/42/43/44/45), exposing
 * ~10,172 text ops where the port had previously shown text only at the 113
 * op21 sites. These oracles audit the WHOLE corpus those opcodes reference:
 *
 *  A. TEXT-OP GEOMETRY + PAGE INTEGRITY (every scene's function banks):
 *     - the site count per case and the text id slot match the corrected
 *       EventMgr_setTextScript sub-table (@0x3e424 `sub r5,r5,#0x25` /
 *       `addls pc,pc,r5,lsl #2`; slot map re-read at @0x3e4b8/0x3e4f4/
 *       0x3e598/0x3e5d0) — 37:{0,2} 38:{2,0} 39:{2,0} 41:{0,2} 42:{1,+5}
 *       43:{1,0} 44:{0,4} 45:{0,1};
 *     - EVERY id resolves in its own scene bank (no silent textMissing draw);
 *     - every character of every string survives the layout exactly once, in
 *       order, across pages (no dropped, duplicated or reordered glyph page);
 *     - every multi-page string really exists and the render page helpers
 *       serve every page (the port's host currently paints page 0 only and
 *       drops the rest — the native page advance is one OK key per page:
 *       `EventMgr_keyPressedInTextBox @0x3d23c` walks the line cursor +0x80
 *       and closes only at the whole string).
 *
 *  B. GLYPH READ-BACK over the characters these 10,172 ops actually use:
 *     loads the SERVED atlas (the exact bytes boot.js feeds createBitmapFont)
 *     and, for every ASCII/Korean character in the corpus strings, reads the
 *     raster bytes back and asserts the glyph is present with ink inside the
 *     native advance window (ASCII cols 0..5, Korean cols 0..10; the
 *     unnormalized (right,left) HFK row order puts ink in cols 11..15). A
 *     character that never appeared in the old 113 op21 strings is exercised
 *     here for the first time.
 *
 * Skips cleanly when the read-only corpus / staged atlas are absent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { layoutRoP2Text, tokenizeRoP2, DIALOGUE_WIDTH, DIALOGUE_MAX_LINES, splitRoP2Pages, rope2DialoguePage } from '../src/render/rop2/text.js';
import { createBitmapFont, ASCII_ROWS } from '../src/render/font.js';
import { isRoP2GlyphPayload, ROPE2_NATIVE_METRICS } from '../src/render/rop2/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MAPS = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
const PAYLOAD = path.join(ROOT, 'public', 'assets2', 'font-glyphs.json');
const STAGED = fs.existsSync(PAYLOAD);

/** EventMgr_setTextScript @0x3e3fc sub-table: outer opcode -> { idSlot, boxMode }. */
const TEXT_OPS = Object.freeze({
  37: { idSlot: 0, boxMode: 2 },
  38: { idSlot: 2, boxMode: 0 },
  39: { idSlot: 2, boxMode: 0 },
  41: { idSlot: 0, boxMode: 2 },
  42: { idSlot: 1, boxMode: '+5' },
  43: { idSlot: 1, boxMode: 0 },
  44: { idSlot: 0, boxMode: 4 },
  45: { idSlot: 0, boxMode: 1 },
});
const TEXT_OP_CODES = Object.keys(TEXT_OPS).map(Number);
const OP_SET = new Set(TEXT_OP_CODES);

/** The port's standard dialogue box page (STANDARD_TEXT.maxLines). The true
 *  native lines-per-page for the 57px box was NOT pinned from the image; the
 *  audit below only requires that whatever the host pages at, NO page or glyph
 *  is lost, and that multi-page strings really exist. */
const PORT_LINES_PER_PAGE = DIALOGUE_MAX_LINES;

function sceneStringMap(maps) {
  const byScene = new Map();
  for (const scene of maps.scenes) {
    byScene.set(scene.id, new Map((scene.strings?.entries ?? []).map((e) => [e.id, e.text])));
  }
  return byScene;
}

function walkTextOps(maps) {
  const byScene = sceneStringMap(maps);
  const ops = [];
  for (const scene of maps.scenes) {
    const byId = byScene.get(scene.id);
    for (const chunk of scene.functions?.chunks ?? []) {
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.id, chunkId: chunk.id }); }
      catch { continue; }
      for (const i of ins) if (OP_SET.has(i.opcode)) ops.push({ sceneId: scene.id, chunkId: chunk.id, ins: i, byId });
    }
  }
  return ops;
}

/** Meaningful (non-whitespace) drawable chars: the raw string minus `;`
 *  breaks, 0x60 pause and the eight CTT colour escapes. Greedy wrap may drop
 *  LEADING spaces on a wrapped line, so only the non-space stream is
 *  comparable across layouts. */
function drawableChars(text) {
  const COLOR = new Set(['&', '|', '$', '{', '}', "'", '\\', '"']);
  const out = [];
  for (const tok of tokenizeRoP2(text)) {
    if (tok.type === 'glyph' && tok.char !== ' ' && !COLOR.has(tok.char)) out.push(tok.char);
  }
  return out;
}

function layoutGlyphs(layout) {
  const out = [];
  for (const page of layout.pages) {
    for (const line of page.lines) {
      for (const it of line.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// A. Corpus text-op geometry + page integrity
// ---------------------------------------------------------------------------

test('rop2 text ops: all 10,173 sites resolve their own scene string (no textMissing draw)', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const perOp = new Map(TEXT_OP_CODES.map((op) => [op, 0]));
  const unresolved = [];
  const empty = [];
  const scenes = new Set();
  for (const { sceneId, chunkId, ins, byId } of ops) {
    const spec = TEXT_OPS[ins.opcode];
    perOp.set(ins.opcode, perOp.get(ins.opcode) + 1);
    const id = ins.operands[spec.idSlot];
    const text = byId.get(id);
    if (text === undefined) unresolved.push({ sceneId, chunkId, op: ins.opcode, id });
    else if (text.length === 0) empty.push({ sceneId, chunkId, op: ins.opcode, id });
    else scenes.add(sceneId);
  }
  // [vm-parity] 10173: 90:53's op43[4,134] @41 decodes again (op33 is always
  // 4 bytes, `mov r2,#4` @0x3ae48 — the per-chunk exemption is gone).
  assert.equal(ops.length, 10173, 'corpus text-op census (37/38/39/41/42/43/44/45)');
  assert.deepEqual(
    Object.fromEntries([...perOp.entries()].sort((a, b) => a[0] - b[0])),
    { 37: 298, 38: 278, 39: 3344, 41: 199, 42: 118, 43: 5897, 44: 15, 45: 24 }, // [vm-parity] +1 op43: 90:53's op43[4,134]
    'per-case site counts',
  );
  assert.equal(scenes.size, 154, 'text ops span 154 scenes');
  assert.equal(unresolved.length, 0, `every referenced text id resolves in its own scene bank (offenders: ${JSON.stringify(unresolved.slice(0, 5))})`);
  assert.equal(empty.length, 0, 'no referenced string is empty (would draw nothing)');
});

test('rop2 text layout: every corpus string lays out to pages that reproduce it exactly once, in order', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const multi = [];
  let sites = 0;
  for (const { sceneId, chunkId, ins, byId } of ops) {
    const spec = TEXT_OPS[ins.opcode];
    const text = byId.get(ins.operands[spec.idSlot]);
    if (text === undefined) continue;
    sites += 1;
    const expected = drawableChars(text);
    // Full-string layout without the page cap: the render layer retains every
    // line so a host CAN page through them all.
    const whole = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: 999 });
    const wholeLines = whole.pages[0].lines;
    assert.deepEqual(
      layoutGlyphs(whole), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: layout preserves the string (no drop/dup/reorder)`,
    );
    // Paged layout must reproduce the same stream at ANY budget (the native
    // page advance walks the line cursor, so the split cannot lose a line).
    const budget = PORT_LINES_PER_PAGE;
    const split = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: budget });
    assert.deepEqual(
      layoutGlyphs(split), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: paged layout loses nothing between pages`,
    );
    assert.equal(
      split.pages.length, Math.ceil(wholeLines.length / budget),
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: page count = ceil(lines/budget)`,
    );
    // The page helper serves every page without dropping a glyph either.
    const viaHelper = splitRoP2Pages(whole, budget);
    assert.equal(viaHelper.length, split.pages.length, 'splitRoP2Pages agrees with the layout page count');
    assert.deepEqual(
      layoutGlyphs({ pages: viaHelper }), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: splitRoP2Pages loses nothing`,
    );
    if (split.pages.length > 1) {
      const page0 = layoutGlyphs({ pages: [split.pages[0]] }).length;
      // A trailing-page-only split (page 0 already carries every glyph; the
      // extra page is all blank `;` lines) is not a content split.
      if (page0 < expected.length) {
        multi.push({
          sceneId, chunkId, op: ins.opcode, textId: ins.operands[spec.idSlot],
          pages: split.pages.length, budget, page0Chars: page0, totalChars: expected.length,
        });
      }
    }
  }
  assert.equal(sites, 10173, 'every text site was audited');
  // Multi-page strings exist and pages beyond 0 hold real text.
  // 47 -> 82 when the wrap was corrected from 218 to the native lcdW-0x28 (200).
  // Narrower lines wrap more, so more strings exceed the 3-line box. A move back
  // to 47 would mean the wrap regressed to 218.
  assert.equal(multi.length, 82, 'corpus multi-page text sites that lose glyphs on a page-0-only draw (3-line standard box)');
  assert.ok(multi.every((m) => m.page0Chars < m.totalChars), 'every multi-page string loses text if only page 0 is drawn');
  assert.deepEqual(
    [...new Set(multi.map((m) => m.op))].sort((a, b) => a - b),
    [38, 39, 43, 45],
    'content-splitting ops at the 3-line standard box',
  );
  // Every standard-box (37/38/39/41/42/43) string that exceeds the port's
  // 3-line page loses its tail on a page-0-only draw. These are the sites
  // where the port's own box constant already requires a page turn.
  const stdOver3 = ops.filter(({ ins, byId }) => {
    const t = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    return t !== undefined && [37, 38, 39, 41, 42, 43].includes(ins.opcode)
      && layoutRoP2Text(t, { width: DIALOGUE_WIDTH, maxLines: 999 }).pages[0].lines.length > 3;
  });
  assert.equal(stdOver3.length, 63, 'standard-box strings longer than the 3-line port box (was 28 at the wrong 218 wrap)');
  for (const { sceneId, chunkId, ins, byId } of stdOver3) {
    const t = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    const expected = drawableChars(t);
    const split = layoutRoP2Text(t, { width: DIALOGUE_WIDTH, maxLines: PORT_LINES_PER_PAGE });
    assert.ok(split.pages.length > 1, `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: more than one page`);
    const page0 = layoutGlyphs({ pages: [split.pages[0]] }).length;
    assert.ok(page0 <= expected.length, `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: page 0 cannot exceed the whole`);
    assert.deepEqual(
      layoutGlyphs(split), expected,
      `scene ${sceneId} chunk ${chunkId} op${ins.opcode}: both pages together reproduce the string`,
    );
  }
});

test('rop2 dialogue page model: every page is served and the last page closes the box', { skip: !MAPS }, () => {
  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const scene = maps.scenes.find((s) => s.id === 0);
  const text = scene.strings.entries.find((e) => e.id === 135).text; // 11 lines
  const layout = layoutRoP2Text(text, { width: DIALOGUE_WIDTH, maxLines: PORT_LINES_PER_PAGE });
  assert.ok(layout.pages.length > 1, 'scene 0 text 135 is multi-page');
  const seen = [];
  for (let i = 0; i < layout.pages.length; i++) {
    const view = rope2DialoguePage(layout, i);
    assert.equal(view.pageCount, layout.pages.length);
    assert.equal(view.hasMore, i < layout.pages.length - 1);
    assert.equal(view.pageIndex, i);
    seen.push(layoutGlyphs({ pages: [view.page] }).join(''));
  }
  assert.deepEqual(seen.join(''), drawableChars(text).join(''), 'paging through every view reproduces the string exactly once');
  assert.equal(rope2DialoguePage(layout, 999).hasMore, false, 'page index clamps to the last page');
  assert.equal(rope2DialoguePage(layout, 0).hasMore, true, 'page 0 reports more pages (the port must not close here)');
  assert.equal(rope2DialoguePage(null), null, 'no layout -> null (a textMissing diagnostic, never an empty draw)');
});

// ---------------------------------------------------------------------------
// B. Glyph read-back over the characters the corpus text ops use
// ---------------------------------------------------------------------------

test('rop2 glyph read-back: every character in the 10,173 text ops has an in-window glyph (no missing/blank)', { skip: !MAPS || !STAGED }, () => {
  const payload = JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));
  assert.ok(isRoP2GlyphPayload(payload), 'served atlas has the RoP2 payload shape');
  const font = createBitmapFont(payload);

  const maps = JSON.parse(fs.readFileSync(MAPS, 'utf8'));
  const ops = walkTextOps(maps);
  const used = new Map();
  for (const { ins, byId } of ops) {
    const text = byId.get(ins.operands[TEXT_OPS[ins.opcode].idSlot]);
    if (text === undefined) continue;
    for (const tok of tokenizeRoP2(text)) {
      if (tok.type !== 'glyph') continue;
      const ch = tok.char;
      if (ch.codePointAt(0) < 32) continue;
      used.set(ch, (used.get(ch) ?? 0) + 1);
    }
  }
  assert.ok(used.size > 1000, `corpus uses a wide character set (got ${used.size})`);

  const missing = [];
  const blank = [];
  const stray = [];
  for (const ch of used.keys()) {
    const g = font.glyphForChar(ch);
    if (g.kind === 'missing') { missing.push(ch); continue; }
    if (g.kind === 'ascii') {
      // Space is a legitimate blank ASCII cell; every other ASCII char must ink.
      if (ch !== ' ' && !hasInkRows(g.rowBytes, ASCII_ROWS, ROPE2_NATIVE_METRICS.asciiExtent)) blank.push(ch);
      continue;
    }
    const b = g.bytes;
    let ink = false;
    for (let r = 0; r < ROPE2_NATIVE_METRICS.koreanRows && !ink; r++) {
      const hi = b[r * 2];
      const lo = b[r * 2 + 1];
      if ((hi | lo) !== 0) ink = true;
      if (lo & 0x1f) { stray.push(ch); break; } // cols 11..15 must be empty
    }
    if (!ink) blank.push(ch);
  }
  assert.equal(missing.length, 0, `no corpus character is a missing glyph (offenders: ${missing.slice(0, 8).join(' ')})`);
  assert.equal(blank.length, 0, `no corpus character draws a blank cell (offenders: ${blank.slice(0, 8).join(' ')})`);
  assert.equal(stray.length, 0, `no corpus glyph spills ink into cols 11..15 (the (right,left) row-order signature) (offenders: ${stray.slice(0, 8).join(' ')})`);
  const asciiCount = [...used.keys()].filter((c) => c.codePointAt(0) < 127).length;
  assert.ok(asciiCount >= 30, `corpus uses ASCII letters/digits (${asciiCount})`);
  assert.ok(used.has(' '), 'space is used and present as an ASCII glyph');
});

/** True when any of `rows` bytes has ink inside columns 0..toCol (MSB-first). */
function hasInkRows(bytes, rows, toCol) {
  const mask = (0xFF << (8 - 1 - toCol)) & 0xFF;
  for (let r = 0; r < rows; r++) if ((bytes[r] & mask) !== 0) return true;
  return false;
}