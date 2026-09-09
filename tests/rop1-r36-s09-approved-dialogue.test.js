/**
 * Approved ROP1-B393..B401 (S09 round 36): dialogue spelling/spacing
 * corrections in map strings (and one keyword row) via
 * src/render/text.js APPROVED_OPENING_TEXT and
 * src/resources/catalogs.js getKeywordDsc.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim; keyword
 * descriptions go through KeywordData_getDsc 0x4a840 -> CSV_getText
 * 0x4a7a4 verbatim. The port serves the standard spellings for the
 * listed map/text ids and keyword rows only; packs 2-6 serve the
 * shipped strings verbatim.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { dialogueLayout } from '../src/render/scene.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';
import { keywordDetailPlan } from '../src/render/native-secondary-menu.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

// Real pack-1 box per opcode (fix2): derive the box from the dialogue
// instruction's mode/face/close-up via GameSession + dialogueLayout,
// so op39 fullscreen (max 22) and op38 captions (max 64) are not
// artificially capped at 3 lines. The "before" shape is the same
// pack-1 box with the override disabled (sentinel ids), not pack 2.
const boxCache = new Map();
function boxFor(mapId, textId) {
  const key = `${mapId}:${textId}`;
  if (boxCache.has(key)) return boxCache.get(key);
  const map = mapsJson.maps.find((m) => m.id === mapId);
  let site = null;
  for (let fn = 0; fn < map.functions.chunks.length && !site; fn++) {
    const ops = decodeFunctionChunk(Buffer.from(map.functions.chunks[fn].hex, 'hex'), { mapId, chunkId: fn });
    for (const op of ops) {
      if (op.opcode >= 34 && op.opcode <= 39
        && op.operands[op.operands.length - 1] === textId) {
        site = { fn, ...op };
        break;
      }
    }
  }
  if (!site) throw new Error(`no dialogue site for ${key}`);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(mapId);
  if (site.opcode === 34) {
    session.dialogue = {
      rawText: session.mapString(textId, { chunkId: site.fn, offset: site.offset }),
      textId, mode: 2, profileId: null, face: null,
    };
  } else {
    session.startText(site.opcode, site.operands, { chunkId: site.fn, offset: site.offset });
  }
  const result = { box: dialogueLayout({ dialogue: session.dialogue }, false), dialogue: session.dialogue };
  boxCache.set(key, result);
  return result;
}

function layoutShape(rawText, mapId, textId, { shippedText = false } = {}) {
  const { box, dialogue } = boxFor(mapId, textId);
  const laid = textModule.layoutText(rawText, {
    font,
    width: box.wrapWidth,
    maxLines: box.maxLines,
    lineHeight: box.lineHeight,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId: 1,
    mapId: shippedText ? -1 : mapId,
    textId: shippedText ? -1 : textId,
    mode: dialogue.mode,
    profileId: dialogue.profileId,
    face: dialogue.face,
    closeup: dialogue.closeup,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}

/** [mapId, textId, shipped phrase, standard phrase] for the B393 fix. */
const B393 = [
  [0, 11, '인벤토리에서 아이템 전달할 아이템을', '인벤토리에서 전달할 아이템을'],
];

test('ROP1-B393 (S09-01): dittography removal is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped dittography`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped dittography`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped dittography`);
  }
});

test('ROP1-B393 (S09-01): layout removes one line and no line starts with punctuation', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    // Real op39 fullscreen box (max 22): one page of 10 lines shrinks to
    // one page of 9 lines when the duplicate word is removed.
    assert.deepEqual(before.lines, [10], `map ${mapId}:${textId} shipped shape`);
    assert.deepEqual(corrected.lines, [9], `map ${mapId}:${textId} corrected shape`);
    assert.ok(corrected.lines.reduce((a, b) => a + b, 0) <= before.lines.reduce((a, b) => a + b, 0),
      `map ${mapId}:${textId} adds no line`);
    for (const page of corrected.laid.pages) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
            `map ${mapId}:${textId} has punctuation-leading line`);
        }
      }
    }
  }
});

test('ROP1-B393 (S09-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B393 (S09-01): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B393.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B393', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B393 (S09-01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B393 \(S09-01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B394 fix. */
const B394 = [
  [21, 11, '몸싸움을 벌어다', '몸싸움을 벌이다'],
];

test('ROP1-B394 (S09-02): lexical spelling is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B394 (S09-02): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B394 (S09-02): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B394 (S09-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B394.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B394', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B394 (S09-02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B394 \(S09-02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B395 fixes. */
const B395 = [
  [100, 15, '립스틱 자욱은', '립스틱 자국은'],
  [104, 50, '새파란 자욱.', '새파란 자국.'],
];

test('ROP1-B395 (S09-03): forensic-caption spelling is scoped to Pack 1 and the exact ids', () => {
  // Map 26 text 2 ('검붉은 핏자국이') was already corrected by ROP1-B377.
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B395 (S09-03): layout serves the corrected words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B395 (S09-03): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B395 (S09-03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B395.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B395', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B395 (S09-03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B395 \(S09-03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B396 dialogue fix. */
const B396_DIALOGUE = [
  [4, 11, '죽 이라고', '[죽]이라고'],
];

test('ROP1-B396 (S09-04): bracketing is scoped to Pack 1 and the exact map id', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped quoting`);
  }
});

test('ROP1-B396 (S09-04): layout serves the bracketed text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B396 (S09-04): production path - GameSession serves shipped rawText, layout serves bracketed text', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

test('ROP1-B396 (S09-04): keyword 23 serves bracketed quoting and keeps its shape', () => {
  const raw = catalogs.groups['6'].rows[23].dsc;
  assert.ok(raw.includes('음이라고'), 'keyword 23 ships unbracketed quoting');
  const served = getKeywordDsc(catalogs, 23);
  assert.ok(served.includes('[음]이라고'), 'keyword 23 serves bracketed quoting');
  assert.equal(served, raw.replaceAll('음이라고', '[음]이라고'), 'keyword 23 differs only by the correction');
  // Real recovered-font detail plan: one five-line page at body width 177.
  const detail = createKeywordDetail({ id: 23, keywordState: 2, catalogs, packId: 1 });
  const body = keywordDetailPlan(detail).ops.find((op) => op.op === 'text');
  assert.equal(body.text, served, 'keyword 23 detail plan renders the catalog-served string');
  const opts = { font, width: body.width, maxLines: 32, iconDrawWidths: rpt1Icons.map((img) => img.width) };
  const before = textModule.layoutText(raw, opts).pages;
  const after = textModule.layoutText(body.text, opts).pages;
  assert.deepEqual(before.map((p) => p.lines.length), [5], 'keyword 23 shipped shape is one five-line page');
  assert.deepEqual(after.map((p) => p.lines.length), [5], 'keyword 23 corrected shape is one five-line page');
  for (const page of after) {
    for (const line of page.lines) {
      if (line.items.length > 0) {
        assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
          'keyword 23 has punctuation-leading line');
      }
    }
  }
});

test('ROP1-B396 (S09-04): SERVED_TEXT_OVERRIDES declare the dialogue and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B396_DIALOGUE.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B396', `${bank}#${textId} approved id`);
  }
  const o = overrides['i/RDI6_touch']?.[23];
  assert.ok(o, 'i/RDI6_touch#23 must be declared');
  assert.equal(o.vfs, catalogs.groups['6'].rows[23].dsc, 'i/RDI6_touch#23 vfs must equal the raw row');
  assert.equal(o.port, getKeywordDsc(catalogs, 23), 'i/RDI6_touch#23 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B396', 'i/RDI6_touch#23 approved id');
});

test('ROP1-B396 (S09-04): the markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B396 \(S09-04\):/);
  const catSrc = fs.readFileSync(path.join(ROOT, 'src', 'resources', 'catalogs.js'), 'utf8');
  assert.match(catSrc, /\/\/ Approved ROP1-B396 \(S09-04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B397 fixes. */
// Map 0 text 8 keeps the verb '안되는' per ROP1-B355; only '본적' is fixed
// here (fix2). Exact served text is pinned below.
const B397 = [
  [0, 8, '본적', '본 적'],
  [1, 5, '한번이라도', '한 번이라도'],
  [3, 90, '수십번', '수십 번'],
  [31, 13, '한번만', '한 번만'],
  [22, 12, '두세개', '두세 개'],
  [9, 53, '캐릭터인건', '캐릭터인 건'],
  [50, 123, '너무한건', '너무한 건'],
  [112, 70, '결정된거군', '결정된 거군'],
  [51, 204, '회식때', '회식 때'],
  [117, 46, '붕괴때', '붕괴 때'],
];

test('ROP1-B397 (S09-05): dependent-noun/counter spacing is scoped to Pack 1 and the exact ids', () => {
  // Map 31 text 55 was already corrected by ROP1-B378; keyword 8/34 by
  // ROP1-B388 (S12). Map 1 text 5 keeps its ROP1-B319 fix too.
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 0 && textId === 8) && !(mapId === 1 && textId === 5)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s08 = mapText(0, 8);
  assert.equal(textModule.servedDialogueText(s08, { packId: 1, mapId: 0, textId: 8 }),
    '해 본 적 없는 일인데 잘 안되는 게 당연해.', 'map 0:8 serves the exact text keeping the verb 안되는');
  const s15 = mapText(1, 5);
  assert.equal(textModule.servedDialogueText(s15, { packId: 1, mapId: 1, textId: 5 }),
    s15.replace('진행중인', '진행 중인').replace('한번이라도', '한 번이라도'), 'map 1:5 serves both corrections');
});

test('ROP1-B397 (S09-05): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B397 (S09-05): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B397 (S09-05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const sites = [...new Set(B397.map(([m, t]) => `${m}:${t}`))].map((k) => k.split(':').map(Number));
  for (const [mapId, textId] of sites) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B397'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_01'][5].approvedId, 'ROP1-B319 + ROP1-B397', '1:5 combined id');
});

test('ROP1-B397 (S09-05): the marker sits on its sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B397 \(S09-05\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B398 fixes. */
const B398 = [
  [30, 11, '어둠속', '어둠 속'],
  [100, 25, '방안은', '방 안은'],
  [4, 6, '방금전까지', '방금 전까지'],
  [10, 2, '방금전까진', '방금 전까진'],
  [24, 2, '방금전까지', '방금 전까지'],
  [5, 100, '가슴쪽에서', '가슴 쪽에서'],
  [9, 52, '침대쪽에', '침대 쪽에'],
];

test('ROP1-B398 (S09-06): location/time noun spacing is scoped to Pack 1 and the exact ids', () => {
  // Keyword 74 was already corrected by ROP1-B388 (S12). Map 24 text 2
  // keeps its ROP1-B321 fix too.
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 24 && textId === 2) && !(mapId === 10 && textId === 2)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s102 = mapText(10, 2);
  assert.equal(textModule.servedDialogueText(s102, { packId: 1, mapId: 10, textId: 2 }),
    s102.replace('방금전까진', '방금 전까진').replace('그러고보니', '그러고 보니'), 'map 10:2 serves both corrections');
  const s242 = mapText(24, 2);
  assert.equal(textModule.servedDialogueText(s242, { packId: 1, mapId: 24, textId: 2 }),
    s242.replace('아무 것', '아무것').replace('방금전까지', '방금 전까지'), 'map 24:2 serves both corrections');
});

test('ROP1-B398 (S09-06): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B398 (S09-06): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B398 (S09-06): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B398.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B398'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_24'][2].approvedId, 'ROP1-B321 + ROP1-B398', '24:2 combined id');
});

test('ROP1-B398 (S09-06): the marker sits on its sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B398 \(S09-06\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B399 fix. */
const B399 = [
  [101, 1, '상처 투성이의', '상처투성이의'],
];

test('ROP1-B399 (S09-07): extraneous-space removal is scoped to Pack 1 and the exact id', () => {
  // Map 33 text 85 was already corrected by ROP1-B375; keyword 75 by
  // ROP1-B388 (S12).
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B399 (S09-07): layout serves the joined form with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B399 (S09-07): production path - GameSession serves shipped rawText, layout serves joined form', () => {
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B399 (S09-07): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B399.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B399', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B399 (S09-07): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B399 \(S09-07\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B400 fixes. */
const B400 = [
  [10, 0, '어디갔죠', '어디 갔죠'],
  [108, 26, '어디있는지', '어디 있는지'],
  [108, 60, '어디있지', '어디 있지'],
  [118, 52, '어디갔어요', '어디 갔어요'],
];

test('ROP1-B400 (S09-08): interrogative spacing is scoped to Pack 1 and the exact ids', () => {
  // Keyword 64 was already corrected by ROP1-B389 (S12). Ending 6 stays
  // as shipped (excluded by the S12 layout rule).
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B400 (S09-08): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B400 (S09-08): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B400 (S09-08): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B400.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B400', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B400 (S09-08): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B400 \(S09-08\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B401 fix. */
const B401 = [
  [10, 2, '그러고보니', '그러고 보니'],
];

test('ROP1-B401 (S09-V03): auxiliary spacing is scoped to Pack 1 and the exact id', () => {
  // Map 10 text 2 also carries the ROP1-B398 fix ('방금전까진').
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace('방금전까진', '방금 전까진').replace(oldWord, newWord),
      `map ${mapId}:${textId} differs only by the two corrections`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped quoting`);
  }
});

test('ROP1-B401 (S09-V03): layout serves the spaced auxiliary with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B401 (S09-V03): production path - GameSession serves shipped rawText, layout serves spaced auxiliary', () => {
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B401 (S09-V03): SERVED_TEXT_OVERRIDES declare the combined override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_10']?.[2];
  assert.ok(o, 'mf/_FILE_M_10#2 must be declared');
  assert.equal(o.vfs, mapText(10, 2), 'mf/_FILE_M_10#2 vfs must equal the served JSON string');
  assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId: 10, textId: 2 }),
    'mf/_FILE_M_10#2 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B398 + ROP1-B401', 'mf/_FILE_M_10#2 combined id');
});

test('ROP1-B401 (S09-V03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B401 \(S09-V03\):/);
});
