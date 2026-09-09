/**
 * Approved ROP1-B334 (S11-R30-02, round 30): the empty-box description says
 * the rod was disassembled.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemData_getDsc 0x4a8b8
 * calls CSV_getText as CSV_getText(0, id, 4, 1) and drawDscBox 0x4adc8
 * paints that i/RDI0 row verbatim; row 16 ships '쇠막대를 분해하고 남은
 * 상자'. processItemDisAsm 0x4b67c removes type 14 (상자, disAsmIdx 0) and
 * appends i/RDI3 row 0's slots (type 15 쇠막대, type 16 빈상자), so the rod
 * is an output and the box is what was taken apart; row 15 ships '상자를
 * 분해하자 나온 가는 막대' and item 48 ships '리모컨을 꺼내고 남은
 * 비닐뭉치' (the bundle left after the remote was taken out). The port
 * serves '쇠막대를 꺼내고 남은 상자' for row 16 only; recipe and outputs
 * are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getItemDsc, getItemDisAsmIdx, getDisasmInput,
} from '../src/resources/catalogs.js';
import { describePopup } from '../src/ui/panels.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;

test('ROP1-B334 (S11-R30-02): item 16 description serves 꺼내고, not 분해하고', () => {
  assert.equal(rawDsc(16), '쇠막대를 분해하고 남은 상자', 'raw row 16 ships the contradictory wording');
  assert.equal(getItemDsc(catalogs, 16), '쇠막대를 꺼내고 남은 상자', 'item 16 serves 꺼내고');
  assert.ok(!getItemDsc(catalogs, 16).includes('분해하고'), 'item 16 drops 분해하고');
});

test('ROP1-B334 (S11-R30-02): the rod is a recipe output of the box, and other rows stay as shipped', () => {
  // Recipe facts that make the shipped wording contradictory (i/RDI0 disAsmIdx, i/RDI3 row 0).
  assert.equal(getItemDisAsmIdx(catalogs, 14), 0, '상자 disassembles via recipe 0');
  assert.equal(getDisasmInput(catalogs, 0, 0), 15, 'recipe 0 slot 0 is the rod');
  assert.equal(getDisasmInput(catalogs, 0, 1), 16, 'recipe 0 slot 1 is the empty box');
  // The game's own wording for the same situation (item 48) and the rod's own text.
  assert.equal(getItemDsc(catalogs, 48), '리모컨을 꺼내고 남은 비닐 뭉치', 'item 48 keeps the 꺼내고 wording (ROP1-B372 spacing)');
  assert.equal(getItemDsc(catalogs, 15), '상자를 분해하자 나온 가는 막대', 'item 15 keeps its description');
  assert.equal(getItemDsc(catalogs, 0), rawDsc(0), 'item 0 stays as shipped');
  assert.equal(getItemDsc(catalogs, 14), rawDsc(14), 'item 14 stays as shipped');
});

test('ROP1-B334 (S11-R30-02): production path - the acquisition popup serves the corrected description', () => {
  const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: 16 } }, catalogs);
  assert.equal(popup.text, '쇠막대를 꺼내고 남은 상자', 'acquisition popup serves 꺼내고');
  assert.equal(popup.text, getItemDsc(catalogs, 16), 'popup text matches getItemDsc');
});

test('ROP1-B334 (S11-R30-02): the one-glyph-longer description keeps the detail box shape', () => {
  const fit = (text) => layoutText(text, { font, width: 218, maxLines: 32, packId: 1 });
  const before = fit(rawDsc(16));
  const after = fit(getItemDsc(catalogs, 16));
  assert.equal(after.pages.length, before.pages.length, 'page count unchanged at width 218');
  assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), 'lines per page unchanged');
});

test('ROP1-B334 (S11-R30-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['i/RDI0']?.[16];
  assert.ok(o, 'i/RDI0#16 must be declared');
  assert.equal(o.vfs, rawDsc(16), 'i/RDI0#16 vfs must equal the raw row');
  assert.equal(o.port, getItemDsc(catalogs, 16), 'i/RDI0#16 port must equal the served correction');
  // Row 16 also carries the ROP1-B335 name correction (빈상자 -> 빈 상자).
  assert.equal(o.approvedId, 'ROP1-B334 + ROP1-B335', 'i/RDI0#16 approved id');
  assert.equal(o.nameVfs, '빈상자', 'i/RDI0#16 nameVfs must equal the raw name');
  assert.equal(o.namePort, '빈 상자', 'i/RDI0#16 namePort must equal the served correction');
});

test('ROP1-B334 (S11-R30-02): the marker sits on the getter site', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B334 \(S11-R30-02\):/);
});
