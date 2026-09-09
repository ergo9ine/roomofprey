/**
 * Approved ROP1-B345 (S17-V02, round 30): ending 12 joins '시간낭비' that
 * standard spacing separates ('시간 낭비').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EndData_getDsc 0x4a804
 * (CSV_getText(1,id,2,2) via CSV_getText 0x4a7a4) and EndData_getOutline
 * 0x4a818 (CSV_getText(1,id,2,1)) serve shipped i/RDI1 rows verbatim. Row 12
 * reads outline '헛된 시간낭비' and description '당신이 헛된 시간낭비를
 * 하는 동안 ...'. The port serves '시간 낭비' for that row's outline and
 * description. Rows 1 ('두 번째', ROP1-B319), 7 ('안 된다', ROP1-B338) and
 * 10 ('상처 입히는', ROP1-B338) were already corrected by earlier approvals
 * and carry no second marker here. The detail page (DETAIL_BODY width 177)
 * keeps its page shape and the outline fits the 238px gallery footer box.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getEndingOutline, getEndingDsc,
} from '../src/resources/catalogs.js';
import { createEndingDetail } from '../src/ui/native-secondary-menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawOutline = (id) => raw.groups['1'].rows[id].outline;
const rawDsc = (id) => raw.groups['1'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B345 (S17-V02): ending 12 outline and page serve 시간 낭비', () => {
  assert.equal(rawOutline(12), '헛된 시간낭비', 'ending 12 raw keeps 시간낭비');
  assert.equal(getEndingOutline(catalogs, 12), '헛된 시간 낭비', 'ending 12 outline serves 시간 낭비');
  assert.ok(rawDsc(12).includes('시간낭비'), 'ending 12 raw keeps 시간낭비');
  assert.equal(getEndingDsc(catalogs, 12), rawDsc(12).replaceAll('시간낭비', '시간 낭비'),
    'ending 12 page differs from shipped text only by the correction');
});

test('ROP1-B345 (S17-V02): production paths - ending detail serves the correction', () => {
  const detail = createEndingDetail({ id: 12, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(detail.text.includes('시간 낭비'), 'ending 12 detail serves 시간 낭비');
  assert.ok(!detail.text.includes('시간낭비'), 'ending 12 detail drops 시간낭비');
  assert.equal(detail.text, getEndingDsc(catalogs, 12), 'ending 12 page text matches getEndingDsc');
});

test('ROP1-B345 (S17-V02): the fix keeps the detail shape and footer fit', () => {
  const laidLines = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return {
      pages: laid.pages.length,
      lines: laid.pages.map((p) => p.lines.length),
      texts: laid.pages.flatMap((p) => p.lines)
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('')),
    };
  };
  const before = laidLines(rawDsc(12));
  const after = laidLines(getEndingDsc(catalogs, 12));
  assert.equal(after.pages, before.pages, 'ending 12 page count unchanged at width 177');
  assert.deepEqual(after.lines, before.lines, 'ending 12 lines per page unchanged');
  const lead = (texts) => texts.map((t) => (t.length > 0 ? t[0] : ''));
  assert.deepEqual(lead(after.texts), lead(before.texts), 'ending 12 line starts unmoved');
  assert.ok(textWidth(getEndingOutline(catalogs, 12)) <= 238, 'ending 12 outline fits the 238px footer box');
});

test('ROP1-B345 (S17-V02): rows already served by earlier approvals keep a single correction', () => {
  assert.equal(getEndingDsc(catalogs, 1), rawDsc(1).replaceAll('두번째', '두 번째'),
    'ending 1 keeps the ROP1-B319 correction');
  assert.equal(getEndingDsc(catalogs, 7), rawDsc(7).replaceAll('안된다', '안 된다'),
    'ending 7 keeps the ROP1-B338 correction');
  assert.equal(getEndingDsc(catalogs, 10),
    rawDsc(10).replaceAll('격양될수록', '격앙될수록').replaceAll('격양된', '격앙된').replaceAll('상처입히는', '상처 입히는'),
    'ending 10 keeps the ROP1-B337 + ROP1-B338 corrections');
});

test('ROP1-B345 (S17-V02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['i/RDI1']?.[12];
  assert.ok(o, 'i/RDI1#12 must be declared');
  assert.equal(o.vfs, rawDsc(12), 'i/RDI1#12 vfs must equal the raw dsc');
  assert.equal(o.port, getEndingDsc(catalogs, 12), 'i/RDI1#12 port must equal the served correction');
  assert.equal(o.outlineVfs, rawOutline(12), 'i/RDI1#12 outlineVfs must equal the raw outline');
  assert.equal(o.outlinePort, getEndingOutline(catalogs, 12), 'i/RDI1#12 outlinePort must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B345', 'i/RDI1#12 approved id');
});

test('ROP1-B345 (S17-V02): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getEndingOutline(catalogs, 0), rawOutline(0), 'ending 0 outline stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawDsc(0), 'ending 0 dsc stays as shipped');
});

test('ROP1-B345 (S17-V02): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const markers = src.match(/\/\/ Approved ROP1-B345 \(S17-V02\):/g) ?? [];
  assert.equal(markers.length, 2, 'one Approved marker per corrected site (outline + dsc)');
});
