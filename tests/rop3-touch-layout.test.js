/** GAME-PACK 3 (RoP3) `td/` touch-layout + stu runtime proofs (node only).
 *
 *  Reads the RAW record dumps under `.analysis/rop3/analysis/records/` (never
 *  the served fallback), so the EAST grammar, the byte counts and the anchor
 *  math are proven against the shipped bytes. Mirrors the RoP3 corpus presence
 *  rule of tests/rop2-font-atlas.test.js / tests/rop3-boot.test.js: a declared
 *  corpus without the records is a FAILURE, never a silent skip.
 *
 *  Covers the spec-port test plan for the bank: (a) all four td/ records decode
 *  exact-EOF with the spec's page counts + per-page zone counts + zone totals;
 *  (b) the anchor rule for each of the reachable flag combinations against a
 *  real page — and T_D_MM page 3 (flags 0xa, x=0, y=0) + rect (-67,-27)-(1,1)
 *  landing exactly on (172,372)-(240,400) as the W=240/H=400 screen-size
 *  PROOF; (c) a hit-test table over T_D_IG page 0 including a miss and the
 *  x2/y2-EXCLUSIVE boundary (the td/ half-open hit rule, unlike RoP2's
 *  inclusive isPointInZone); (d) setPage-CLEARS vs attachPage-ADDS, and the
 *  attach-order / first-hit-wins walk; (e) getActCode is a pure read (the
 *  reset is a separate call); (f) fail-closed decoders that throw.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeTouchLayout, resolveOrigin, createRoP3Stu, ANCHOR_RULES, ROP3_SCREEN,
  TOUCH_PRESS, TOUCH_RELEASE, ACT_BASE,
} from '../src/resources/rop3/touch-layout.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const A3 = path.join(ROOT, 'public', 'assets3');

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const corpusManifest = exists(R3MAN) ? JSON.parse(fs.readFileSync(R3MAN, 'utf8')) : null;
const recIndex = (name) => (corpusManifest ? (corpusManifest.records.find((r) => r.name === name)?.index ?? null) : null);
function readRecord(name) {
  const idx = recIndex(name);
  if (idx == null) return null;
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(R3REC).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const RECORDS_PRESENT = !!readRecord('td/T_D_MM');
// Honest skip ONLY when this checkout has neither the corpus nor a staged pack.
const STAGED = exists(path.join(A3, 'shell-records.json'));
const DEV_SKIP = !RECORDS_PRESENT && !STAGED;
function needRecord(name) {
  const b = readRecord(name);
  assert.ok(b, `td/ record ${name} is absent although the RoP3 corpus is declared present — run the RoP3 extraction`);
  return b;
}

const EXPECT = {
  'td/T_D_MM': { pages: 48, bytes: 3734, zoneTotal: 334 },
  'td/T_D_IG': { pages: 15, bytes: 1320, zoneTotal: 119 },
  'td/T_D_GM': { pages: 25, bytes: 2070, zoneTotal: 186 },
  'td/T_D_MG': { pages: 10, bytes: 750, zoneTotal: 66 },
};

/* ------------------------------- (a) exact-EOF --------------------------- */

test('td/ EAST decoder: all four records decode exact-EOF with the spec page + zone counts', { skip: DEV_SKIP }, () => {
  for (const [name, exp] of Object.entries(EXPECT)) {
    const d = decodeTouchLayout(needRecord(name), { name, expectPages: exp.pages });
    assert.equal(d.pageCount, exp.pages, `${name} pageCount`);
    assert.equal(d.pages.length, exp.pages, `${name} pages walked`);
    assert.equal(d.bytes, exp.bytes, `${name} consumed == full record (exact EOF)`);
    assert.equal(d.exactEof, true);
    assert.equal(d.zoneTotal, exp.zoneTotal, `${name} total zones`);
    // every page header is 8B then 10B*count; the walk is gapless by construction
    let walk = 0x0a;
    for (const p of d.pages) {
      assert.equal(p.zoneCount, p.zones.length, `${name} page ${p.id} zoneCount==zones`);
      assert.ok(p.zoneCount >= 0);
      walk += 8 + 10 * p.zoneCount;
    }
    assert.equal(walk, exp.bytes, `${name} page-walk re-derives the byte total`);
    // per-zone rect sanity (x1<x2, y1<y2 enforced in decoder)
    for (const p of d.pages) for (const z of p.zones) assert.ok(z.act >= ACT_BASE && z.act < ACT_BASE + 100, `${name} act in 15000.. range`);
  }
});

test('td/ decoder reports the REAL page count, never fudges to a spec (expectPages mismatch throws)', { skip: DEV_SKIP }, () => {
  assert.throws(() => decodeTouchLayout(needRecord('td/T_D_MG'), { name: 'td/T_D_MG', expectPages: 48 }), /pageCount 10 != expected 48/);
});

/* ------------------------------- (b) anchors ----------------------------- */

test('anchor rule: each reachable flag combination against W=240 H=400', { skip: DEV_SKIP }, () => {
  // flags&3 -> originY, flags&0xC -> originX (9 reachable combinations).
  const cases = [
    [0x00, 0, 0], [0x01, 0, 200], [0x02, 0, 399],
    [0x04, 120, 0], [0x05, 120, 200], [0x06, 120, 399],
    [0x08, 239, 0], [0x09, 239, 200], [0x0a, 239, 399],
  ];
  for (const [flags, ex, ey] of cases) {
    const { originX, originY } = resolveOrigin(flags, 0, 0, 240, 400);
    assert.equal(originX, ex, `flags ${flags.toString(16)} originX`);
    assert.equal(originY, ey, `flags ${flags.toString(16)} originY`);
  }
  // anchor tables documented per combination
  assert.equal(ANCHOR_RULES.y[2], 'y + (H-1)');
  assert.equal(ANCHOR_RULES.x[8], 'x + (W-1)');
  assert.equal(ANCHOR_RULES.x[4], 'x + W/2');
  assert.equal(ANCHOR_RULES.y[1], 'y + H/2');
});

test('anchor + screen-size PROOF: T_D_MM page 3 origin (239,399) puts its (1,1) rect on (240,400)', { skip: DEV_SKIP }, () => {
  assert.deepEqual({ ...ROP3_SCREEN }, { W: 240, H: 400 });
  const mm = decodeTouchLayout(needRecord('td/T_D_MM'), { name: 'td/T_D_MM', expectPages: 48 });
  const p3 = mm.pages[3];
  assert.equal(p3.flags, 0x0a, 'page 3 flags = 0xa');
  assert.equal(p3.x, 0); assert.equal(p3.y, 0);
  assert.equal(p3.originX, 239); assert.equal(p3.originY, 399);
  assert.equal(p3.zoneCount, 1);
  const z = p3.zones[0];
  assert.equal(z.act, 15005);
  assert.deepEqual([z.x1, z.y1, z.x2, z.y2], [-67, -27, 1, 1]);
  assert.deepEqual([z.absX1, z.absY1, z.absX2, z.absY2], [172, 372, 240, 400]);
});

test('anchor math matches the spec cited pages: T_D_MM p0 / T_D_IG p0 / T_D_GM p0', { skip: DEV_SKIP }, () => {
  const mm = decodeTouchLayout(needRecord('td/T_D_MM'), { name: 'td/T_D_MM' });
  assert.deepEqual([mm.pages[0].originX, mm.pages[0].originY], [120, 200]); // flags 0x5
  assert.equal(mm.pages[0].zones.length, 2);
  const yesNo = mm.pages[0].zones.map((z) => [z.act, z.absX1, z.absY1, z.absX2, z.absY2]);
  assert.deepEqual(yesNo[0], [15000, 48, 273, 107, 306]);
  assert.deepEqual(yesNo[1], [15001, 131, 273, 190, 306]);

  const ig = decodeTouchLayout(needRecord('td/T_D_IG'), { name: 'td/T_D_IG' });
  assert.equal(ig.pages[0].flags, 0x6); // originY=H-1, originX=W/2
  assert.deepEqual([ig.pages[0].originX, ig.pages[0].originY], [120, 399]);
  const gm = decodeTouchLayout(needRecord('td/T_D_GM'), { name: 'td/T_D_GM' });
  assert.equal(gm.pages[0].flags, 0x4); // originX=W/2, originY=y=0
  assert.deepEqual([gm.pages[0].originX, gm.pages[0].originY], [120, 0]);
  const tabs = gm.pages[0].zones.map((z) => [z.act, z.absX1, z.absY1, z.absX2, z.absY2]);
  assert.deepEqual(tabs[0], [15000, 20, 2, 58, 40]);
  assert.deepEqual(tabs[4], [15004, 183, 2, 221, 40]);
});

/* ------------------------------- (c) hit test ---------------------------- */

function stuWith(name) {
  const stu = createRoP3Stu();
  stu.initWithResource(decodeTouchLayout(needRecord(name), { name }));
  return stu;
}

test('hit-test table over T_D_IG page 0: real taps, a miss, and the x2/y2-EXCLUSIVE boundary', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_IG');
  stu.setPage(0);
  const tap = (x, y) => stu.onEvent(TOUCH_PRESS, x, y);
  // six zones -> acts 15000,15001,15002,15003,15005,15006
  assert.equal(tap(49, 370), 15000);
  assert.equal(tap(84, 370), 15001);
  assert.equal(tap(125, 370), 15002);
  assert.equal(tap(159, 370), 15003);
  assert.equal(tap(192, 374), 15005);
  assert.equal(tap(0, 374), 15006);
  // a plain miss (top-left, no zone)
  assert.equal(tap(10, 10), -1);
  // zone0 abs (49,370)-(82,399): x2 EXCLUSIVE, y2 EXCLUSIVE
  assert.equal(tap(81, 370), 15000, 'x2-1 still inside');
  assert.equal(tap(82, 370), -1, 'x2 excluded -> miss (zone1 starts at 84)');
  assert.equal(tap(50, 398), 15000, 'y2-1 still inside');
  assert.equal(tap(50, 399), -1, 'y2 excluded -> miss');
  // the published stu_info on the last hit
  const lt = stu.lastTouch;
  assert.equal(lt.px, 50); assert.equal(lt.py, 399); assert.equal(lt.act, -1);
});

test('only events 0x13/0x14 are processed; any other returns -1 and leaves stu_info untouched', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_IG');
  stu.setPage(0);
  stu.onEvent(TOUCH_PRESS, 49, 370);
  assert.equal(stu.getActCode(), 15000);
  const before = stu.lastTouch;
  assert.equal(stu.onEvent(0x01, 200, 200), -1); // ignored event code
  assert.equal(stu.getActCode(), 15000, 'ignored event must not clear the act');
  assert.deepEqual(stu.lastTouch, before, 'ignored event must not touch stu_info');
  // release IS processed
  stu.onEvent(TOUCH_RELEASE, 10, 10);
  assert.equal(stu.getActCode(), -1);
});

/* -------------------------- (d) setPage / attach / order ----------------- */

function fakeResource() {
  // two overlapping pages with distinct acts so first-hit + attach order are
  // directly observable, resolved against W=240 H=400, flags 0x0 (origin = x,y).
  const page = (id, act) => ({
    id, flags: 0, x: 0, y: 0, originX: 0, originY: 0, zoneCount: 1,
    zones: [{ act, x1: 0, y1: 0, x2: 240, y2: 400, absX1: 0, absY1: 0, absX2: 240, absY2: 400 }],
  });
  return { name: 'fake', W: 240, H: 400, version: 2, pageCount: 2, bytes: -1, exactEof: true, zoneTotal: 2, pages: [page(0, 15000), page(1, 15001)] };
}

test('setPage CLEARS the attached pages then attaches one; attachPage ADDS without clearing', { skip: DEV_SKIP }, () => {
  const stu = createRoP3Stu();
  stu.initWithResource(fakeResource());
  stu.setPage(0);
  assert.deepEqual(stu.attachedPages, [0]);
  stu.attachPage(1);
  assert.deepEqual(stu.attachedPages, [0, 1], 'attachPage appends');
  stu.setPage(1);
  assert.deepEqual(stu.attachedPages, [1], 'setPage cleared [0,1] and left only [1]');
});

test('native hit walk: pages searched in ATTACH ORDER, FIRST hit wins (stuOnEvent @0x8fc5c)', { skip: DEV_SKIP }, () => {
  const stu = createRoP3Stu();
  stu.initWithResource(fakeResource());
  stu.setPage(0); stu.attachPage(1);
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 200), 15000, 'page0 (attached first) wins');
  const stu2 = createRoP3Stu();
  stu2.initWithResource(fakeResource());
  stu2.setPage(1); stu2.attachPage(0);
  assert.equal(stu2.onEvent(TOUCH_PRESS, 120, 200), 15001, 'reversing attach order reverses the winner');
});

test('GameMenu attach stack (page0 tabs + page1 pane + page2 bar) resolves by attach order', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_GM');
  stu.setPage(0); stu.attachPage(1); stu.attachPage(2);
  assert.deepEqual(stu.attachedPages, [0, 1, 2]);
  assert.equal(stu.onEvent(TOUCH_PRESS, 20, 2), 15000, 'a tab tap wins on page 0');
  assert.equal(stu.onEvent(TOUCH_PRESS, 120, 150), 15005, 'content-pane tap resolves on page 1');
});

/* --------------------- (e) getActCode pure + reset ----------------------- */

test('getActCode is a PURE read (no consume/clear); reset is a separate call', { skip: DEV_SKIP }, () => {
  const stu = stuWith('td/T_D_MM');
  stu.setPage(0);
  stu.onEvent(TOUCH_PRESS, 60, 280); // Yes button (act 15000)
  assert.equal(stu.getActCode(), 15000);
  assert.equal(stu.getActCode(), 15000, 'reading twice returns the same act -> no consume');
  assert.equal(stu.existActCode(), true);
  stu.resetActCode();
  assert.equal(stu.getActCode(), -1);
  assert.equal(stu.existActCode(), false);
});

/* ----------------------------- (f) fail-closed --------------------------- */

test('fail-closed decoders: bad magic / wrong version / truncated zones / residue all THROW', { skip: DEV_SKIP }, () => {
  const good = needRecord('td/T_D_MG');
  const badMagic = Uint8Array.from(good); badMagic[0] = 0x00;
  assert.throws(() => decodeTouchLayout(badMagic, { name: 'bad-magic' }), /magic is not 'EAST'/);
  const badVer = Uint8Array.from(good); badVer[4] = 0x03;
  assert.throws(() => decodeTouchLayout(badVer, { name: 'bad-version' }), /version 3 != 2/);
  const truncated = good.subarray(0, good.length - 3);
  assert.throws(() => decodeTouchLayout(truncated, { name: 'trunc' }), /residue|past EOF|truncated/);
  assert.throws(() => decodeTouchLayout(new Uint8Array(4), { name: 'tiny' }), /shorter than the 10-byte EAST header/);
  // runtime rejects a bad page id, and an empty-pages resource has nothing to set
  const stu = stuWith('td/T_D_GM');
  assert.throws(() => stu.setPage(9999), /no page/);
  const empty = createRoP3Stu();
  empty.initWithResource({ name: 'empty', W: 240, H: 400, pageCount: 0, exactEof: true, pages: [] });
  assert.throws(() => empty.setPage(0), /no page/);
});
