/** Packs 2/3 select bar-placement decode: IMMEDIATE vs RAM vs DEVICE, rect-vs-id.
 *
 * PACK 2 VERDICT: the select box is almost entirely immediates. Row width 161
 * (`mvn r3,#0x5e @0x3c714`), boxX `(W-161)>>1` (`sub #0xa1 @0x3c7c0` + `asr #1`),
 * boxY `showY+((H-74-showY)-contentH)>>1` (`sub #0x4a @0x3c7e4`), wrap width
 * 147 (`sub r7,sl,#0xe @0x3a554`), rowH `11*lines+5+5*(lines-1)` (`sub #1
 * @0x3a594`, `add #5 @0x3a598`, `x5 @0x3a59c`), insets x+7/y+3 (`@0x3a60c/
 * @0x3a614`), unselected x+4/w-8 (`@0x3a698/@0x3a674`), row gap 5 (`@0x3dbd8`),
 * timer pill/underline/digits/bar (all words pinned below), close-at-8 with
 * every-other-frame advance (`tst #1 @0x3dc00`). RAM inputs: HEIGHT_HAN = 11
 * (startup constant, `mov ip,#0xb @0x2e6c8`); _lcdG W/H (device-sized at root,
 * writer @0x37e38ff); Map showY (scroll state); touch point (digitizer,
 * per-event). Hit test is a pixel RECT (inclusive, `bgt @0x5ba64`) to pick the
 * ROW, then two-tap: non-current row MOVES the cursor (`strbne @0x39ac0`),
 * current row posts key -5 (`mvn @0x39ad4`) which commits by switch ID.
 *
 * PACK 3 VERDICT (fingerprinted, NOT assumed): a different layout. SetSelect
 * @0x430c8 dispatches on op base 0x59 (pack2: 0x40), rows 2/3 same split, but
 * row width 193 (`mvn r2,#0x3e @0x431f0`), measure width 164 (`mov #0xa4
 * @0x43208`), boxX `(W-193)>>1` (`sub #0xc1 @0x4329c`), contentH `12*RC...`
 * (`mov #0xc @0x43230`, pack2: 6), THREE boxY arms (`sub #0x79 @0x432cc`,
 * `sub #0x4b @0x433a4`, `+16 @0x433e8`; pack2 has ONE formula with H-74). The
 * draw row loop (@0x4896c `bl getSelectBarLine`, x5 idiom `@0x489a8`, min-5
 * clamp `@0x48990/94`) shares only the x5 idiom with pack2. Pack2's timer-bar
 * idiom (`mov #0x41`, `sub #0x2b`, `add r4,#5`) has ZERO hits image-wide in
 * pack3, so pack3's pill/digits/bar immediates are REFUSED (unlocated), as are
 * its row-zone touch words. Commit answers by ID (op-relative `sub #0x59
 * @0x48d00` -> `setSelectSwitch @0x4ee54`); the touch head gates on
 * `isSelectPopup @0x41a30` with an answered guard and keeps the -5 confirm arm.
 *
 * PORT: pack2 lays out select bars fully (`src/render/rop2/select.js` +
 * `src/ui/rop2/host/select.js` tap branch; NO sentinel). Pack3 has NO select
 * renderer (`src/render/rop3/` has no select module) and no select tap branch;
 * its VM answers by id (`beginSelectConfirm`) with geometry unlaid. Pack4's
 * sentinel (`layoutRoP4Select ... "DrawSelect @0x85f54 immediates not
 * decoded"`) is untouched and still names its own blocker.
 *
 * Refused (would be guessing): absolute pixel origins, bar w/h as rects,
 * pack2 touch-point absolute cells, every pack3 item listed in
 * FIX.refused. The fixture pins no pixel it did not read.
 *
 * Owns: this file + tests/fixtures/packs23-selectrects/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey{2,3}.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN2 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey2.arm32'));
const BIN3 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-selectrects', 'selectrects.json'), 'utf8'));

const w2 = (hexAddr) => BIN2.readUInt32LE(parseInt(hexAddr, 16));
const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(bin, at) {
  const word = bin.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- pack2: op dispatch (op64=3 rows, op65=2 rows) ---------------- */
test('packs23: pack2 op64/65 dispatch words + stopSkip tail', () => {
  for (const e of FIX.pack2.dispatch.sites) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm}`);
  }
  assert.equal(branchTarget(BIN2, 0x3ebbc), 0x3c690, 'dispatch bl @0x3ebbc -> setSelect @0x3c690');
  assert.equal(branchTarget(BIN2, 0x3ebc0), 0x3960c, 'dispatch bl @0x3ebc0 -> stopSkip @0x3960c');
});

/* ---------------- pack2: bar-placement immediates ---------------- */
test('packs23: pack2 bar-placement immediates (words + addresses)', () => {
  for (const e of FIX.pack2.immediates) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  // Spot-check the load-bearing few with literal words in code, not via fixture:
  assert.equal(w2('0x3c714'), 0xe3e0305e, 'mvn r3,#0x5e @0x3c714 (width 161)');
  assert.equal(w2('0x3c7c0'), 0xe24330a1, 'sub r3,r3,#0xa1 @0x3c7c0 (boxX)');
  assert.equal(w2('0x3a554'), 0xe24a700e, 'sub r7,sl,#0xe @0x3a554 (wrap 147)');
  assert.equal(w2('0x3a60c'), 0xe2881007, 'add r1,r8,#7 @0x3a60c (insetX; port comment says 0x3a610: +4 drift)');
  assert.equal(w2('0x3dbd8'), 0xe2844005, 'add r4,r4,#5 @0x3dbd8 (row gap 5)');
  assert.equal(w2('0x3d6e0'), 0xe3a03041, 'mov r3,#0x41 @0x3d6e0 (bar w 65)');
  assert.equal(w2('0x2e6c8'), 0xe3a0c00b, 'mov ip,#0xb @0x2e6c8 (HEIGHT_HAN 11, startup constant)');
});

/* ---------------- pack2: callees (painter/measure/showY/loadImage/zone) ---------------- */
test('packs23: pack2 BL-target closure (painter, measure, showY, zone)', () => {
  const t = FIX.pack2.dispatch.targets;
  for (const [site, want] of Object.entries(t)) {
    const at = parseInt(site.slice(3), 16);
    assert.equal(branchTarget(BIN2, at), parseInt(want, 16), `p2 ${site} -> ${want}`);
  }
  assert.ok(BIN2.toString('latin1', 0x85ff8, 0x85ff8 + 12).startsWith('i/IMG_STIMER'),
    'timer strip name @0x85ff8');
});

/* ---------------- pack2: rect hit test + two-tap + back zones ---------------- */
test('packs23: pack2 inclusive rect zones + two-tap (move vs key -5)', () => {
  for (const e of FIX.pack2.hit.zones) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.zoneTest) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.twoTap) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack2.hit.backZones) {
    assert.equal(w2(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- pack2: commit (timeout == OK, same callee) ---------------- */
test('packs23: pack2 timeout and OK commit share setSelectSwitch', () => {
  assert.equal(branchTarget(BIN2, 0x3d3d4), 0x406f8, 'OK bl @0x3d3d4 -> setSelectSwitch @0x406f8');
  assert.equal(branchTarget(BIN2, 0x3d764), 0x406f8, 'timeout bl @0x3d764 -> setSelectSwitch @0x406f8');
  for (const line of FIX.pack2.commit.timeout.concat(FIX.pack2.commit.ok)) {
    const addr = line.split(' ')[0];
    void addr;
  }
  assert.equal(w2('0x3d730'), 0xca00000f, 'bgt @0x3d730 (commit iff displaySeconds==0)');
  assert.equal(w2('0x3d91c'), 0xe3520008, 'cmp r2,#8 @0x3d91c (close at 8)');
  assert.equal(w2('0x3dc00'), 0xe3130001, 'tst r3,#1 @0x3dc00 (every-other-frame advance)');
});

/* ---------------- pack3: fingerprinted dispatch (NOT pack2's) ---------------- */
test('packs23: pack3 setSelect dispatch differs (op base 0x59, width 193)', () => {
  for (const e of FIX.pack3.dispatch.sites) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  assert.equal(branchTarget(BIN3, 0x4aef0), 0x430c8, 'dispatch bl @0x4aef0 -> setSelect @0x430c8');
  // The pack2 idiom must NOT appear at the pack3 site: different engine tuning.
  assert.notEqual(w3('0x430cc'), w2('0x3c69c'), 'pack3 op-base cmp differs from pack2');
  assert.equal(w3('0x431f0'), 0xe3e0203e, 'mvn r2,#0x3e @0x431f0 (width 193, not 161)');
});

/* ---------------- pack3: geometry (three boxY arms) ---------------- */
test('packs23: pack3 box geometry immediates (193/164/12/3 arms)', () => {
  for (const e of FIX.pack3.geometry) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- pack3: painter loop + commit-by-id + touch head ---------------- */
test('packs23: pack3 painter loop, id commit, touch head', () => {
  for (const e of FIX.pack3.painter) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack3.commit.sites) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  for (const e of FIX.pack3.hit.touchHead) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role})`);
  }
  const t = FIX.pack3.dispatch.targets;
  for (const [site, want] of Object.entries(t)) {
    const at = parseInt(site.slice(3), 16);
    assert.equal(branchTarget(BIN3, at), parseInt(want, 16), `p3 ${site} -> ${want}`);
  }
});

/* ---------------- pack3: absence pins (pack2 idiom not shared) ---------------- */
test('packs23: pack3 lacks the pack2 timer-bar idiom image-wide (counts)', () => {
  const countWord = (bin, val) => {
    let n = 0;
    for (let a = 0; a + 4 <= bin.length; a += 4) {
      if (bin.readUInt32LE(a) === val) n += 1;
    }
    return n;
  };
  assert.equal(countWord(BIN3, 0xe3a03041), 0, 'no mov r3,#0x41 (bar w 65) in pack3');
  assert.equal(countWord(BIN3, 0xe240002b), 0, 'no sub r0,#0x2b (digits x) in pack3');
  assert.equal(countWord(BIN3, 0xe2844005), 0, 'no add r4,r4,#5 (row gap 5) in pack3');
  assert.ok(countWord(BIN2, 0xe3a03041) >= 1, 'sanity: pack2 HAS mov r3,#0x41');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('packs23: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 8, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
