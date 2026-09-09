/** RoP2 render-pack ACQUISITION popup geometry contract (types 0..3): frame
 *  bands, per-type icon bindings + THE anchor decision (9 = top-left,
 *  0x12 = centre — cross-checked against the proven RoP1 anchor table),
 *  subject/message text, the %10<=4 arrow blink, draw order, and a
 *  fail-closed validator. Cited to assets/guest/libroomofprey2.arm32
 *  (spec .analysis/rop2/spec-port/popups.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_ACQ,
  ROP2_ACQ_TYPES,
  roP2AcquisitionText,
  describeRoP2AcquisitionDraw,
  validateRoP2AcquisitionAssets,
  paintRoP2Acquisition,
} from '../src/render/rop2/acquisition.js';
import { ROP2_POPUP_BANDS, ROP2_SEL_RECT_COLORS } from '../src/render/rop2/title.js';
import { rop2AlphaPct, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';
import { applyAnchor } from '../src/render/anchors.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((i) => i.id === id));
}

test('four popup types, native order (EventMgr_drawEvtPopup table 0x39fb4 + t/T_GM 18..21)', () => {
  assert.deepEqual({ ...ROP2_ACQ_TYPES }, { 0: 'item', 1: 'character', 2: 'keyword', 3: 'profile' });
  const gm = content.textBanks['t/T_GM'].entries ?? content.textBanks['t/T_GM'];
  assert.deepEqual(gm.slice(18, 22), ['아이템입수', '캐릭터 갱신', '키워드 입수', '프로필 입수']);
  assert.deepEqual({ ...ROP2_ACQ.messageIds }, { item: 18, character: 19, keyword: 20, profile: 21 });
  assert.equal(ROP2_ACQ.message.idBase, 0x12); // add r1,r1,#0x12 @0x3a0a8
});

test('frame: (0,150,240,50) alpha 0x50 style 1 — seven bands at the cited colours (0x39e08/0x39f98/0x3fd04/0x62618)', () => {
  assert.deepEqual(
    { x: ROP2_ACQ.frame.x, y: ROP2_ACQ.frame.y, w: ROP2_ACQ.frame.w, h: ROP2_ACQ.frame.h, a: ROP2_ACQ.frame.alphaPct },
    { x: 0, y: 200 - 0x32, w: 240, h: 0x32, a: 0x50 },
  );
  assert.deepEqual(Array.from(ROP2_ACQ.frame.bands), ROP2_POPUP_BANDS.map(String));
});

test('ANCHOR DECISION: flag 9 = top-left, 0x12 = centre — the PROVEN RoP1 anchors.js mask applied to RoP2 icons', () => {
  // src/render/anchors.js:19 only reads bits 0x10/0x20 (horizontal) and
  // 0x02/0x04 (vertical); bits 0x01/0x08 are draw-mode flags, not anchors.
  assert.deepEqual(applyAnchor(72, 165, 11, 15, 9), [72, 165], 'char icon: anchor 9 keeps (72,165) as the TOP-LEFT');
  assert.deepEqual(applyAnchor(77, 169, 19, 16, 0x12), [68, 161], 'item icon: anchor 0x12 CENTRES on (77,169)');
  // A wrong interpretation would shift by the full icon size — assert the two
  // readings differ, so a regression cannot pass silently:
  assert.notDeepEqual(applyAnchor(77, 169, 19, 16, 0x12), applyAnchor(77, 169, 19, 16, 9));
  // Same decision RoP1 already ships proven: src/render/native-acquisition.js
  // uses 0x12 for its type-0 icon and 9 for its frame art.
});

test('icon bindings per type (0x3a134/0x3a16c/0x3a0e0) + manifest NUMERIC sizes', () => {
  assert.deepEqual(
    { ...ROP2_ACQ.icons.item },
    { bank: 'I', frame: 'param(itemId)', x: 120 - 0x2b, y: 169, anchor: 0x12 },
  );
  assert.deepEqual({ ...ROP2_ACQ.icons.character }, { bank: 'GUI', frame: 0x0b, x: 120 - 0x30, y: 165, anchor: 9 });
  assert.deepEqual({ ...ROP2_ACQ.icons.keyword }, { bank: 'CMENU', frame: 0x0f, x: 72, y: 165, anchor: 9 });
  const gui = bank('i/IMG_GUI');
  assert.deepEqual([gui[11].width, gui[11].height], [11, 15]);
  assert.deepEqual([gui[13].width, gui[13].height], [13, 7]); // arrow base (0x0d)
  assert.deepEqual([gui[14].width, gui[14].height], [5, 3]); // arrow glow (0x0e)
  const cmenu = bank('i/IMG_CMENU');
  assert.deepEqual([cmenu[15].width, cmenu[15].height], [13, 17]);
  const icons = bank('i/IMG_I');
  assert.equal(icons.length, 137);
  assert.ok(icons.every((i) => i.width === 19 && i.height === 16), 'item icons 19x16 (manifest numeric)');
});

test('text layout: gold subject (100,161) LEFT, white message (100,177) LEFT (0x3a028-0x3a0c0, HF_DrawText3 align 0 @0x55eec)', () => {
  assert.deepEqual({ ...ROP2_ACQ.subject }, { x: 100, y: 161, color: '#e8ad4a', mode: 'left' });
  assert.equal(ROP2_ACQ.subject.x, 120 - 0x14);
  assert.equal(ROP2_ACQ.subject.y, 150 + 0x0b);
  assert.deepEqual({ ...ROP2_ACQ.message }, { x: 100, y: 177, color: '#ffffff', mode: 'left', bank: 't/T_GM', idBase: 0x12 });
  assert.equal(ROP2_ACQ.message.y, 150 + 0x1b);
});

test('type 3 profile: THREE gold pieces on one line — char@100, ":"@134, subject@140, charRow = profileId/10 (0x39fc4/0x3a1b8)', () => {
  assert.deepEqual(
    { ...ROP2_ACQ.profileStrings },
    { charNameX: 100, colonX: 134, subjectX: 140, y: 161, divider: ':', charDivisor: 10 },
  );
  assert.equal(134, 120 + 0x0e);
  assert.equal(140, 120 + 0x14);
  const texts = roP2AcquisitionText({ type: 3, profileId: 25 }, content);
  assert.equal(texts.charRow, 2, '25/10 (smull 0x66666667 asr #2)');
  assert.equal(texts.subject, content.chars[2].name);
  assert.equal(texts.subject2, ':');
  assert.equal(texts.subject3, content.profiles[25].subject);
});

test('draw order per type: frame -> icon -> subject(s) -> message -> arrow (0x39f58 + tail 0x3a024)', () => {
  const item = describeRoP2AcquisitionDraw({ type: 0, itemId: 7 }, content, 3);
  assert.deepEqual(item.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'arrow', 'arrow']);
  assert.deepEqual([item.draws[1].bank, item.draws[1].child, item.draws[1].anchor], ['I', 7, 0x12]);
  assert.equal(item.draws[2].color, '#e8ad4a'); // subject before message
  assert.equal(item.draws[3].text, '아이템입수');
  const profile = describeRoP2AcquisitionDraw({ type: 3, profileId: 25 }, content, 3);
  assert.deepEqual(profile.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'text', 'text', 'arrow', 'arrow']);
  const goldXs = profile.draws.slice(2, 5).map((d) => [d.x, d.y, d.color]);
  assert.deepEqual(goldXs, [[100, 161, '#e8ad4a'], [134, 161, '#e8ad4a'], [140, 161, '#e8ad4a']]);
});

test('arrow blink: drawn while frameCounter%10 <= 4, hidden 5..9 — NO RoP1 y-jitter (0x39efc)', () => {
  const popup = { type: 1, characterRow: 0 };
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 4).arrowVisible, true);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 5).arrowVisible, false);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 9).arrowVisible, false);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 10).arrowVisible, true, '10 % 10 = 0 redraws');
  const withArrows = describeRoP2AcquisitionDraw(popup, content, 2).draws.filter((d) => d.kind === 'arrow');
  assert.deepEqual(withArrows.map((a) => [a.child, a.x, a.y, a.anchor]), [[14, 191, 186, 9], [13, 187, 186, 9]]); // glow x+4 FIRST, then base
  assert.equal(187, 240 - 0x35);
  assert.equal(186, 150 + 0x24);
});

test('catalog resolution is strict — a missing name THROWS instead of drawing a blank popup', () => {
  assert.equal(roP2AcquisitionText({ type: 1, characterRow: 1 }, content).subject, content.chars[1].name);
  assert.equal(roP2AcquisitionText({ type: 2, keywordId: 5 }, content).subject, content.keywords[5].subject);
  assert.throws(() => roP2AcquisitionText({ type: 1, characterRow: 99 }, content), /has no name/);
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 4 }, content, 0), /bad popup/);
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 0 }, content, 0), /item undefined has no name/);
});

test('validate fail-closed on every malformed art binding; paint refuses before touching the context', () => {
  const assets = {
    banks: {
      I: bank('i/IMG_I').map((i) => ({ width: i.width, height: i.height })),
      GUI: bank('i/IMG_GUI').map((i) => ({ width: i.width, height: i.height })),
      CMENU: bank('i/IMG_CMENU').map((i) => ({ width: i.width, height: i.height })),
    },
  };
  const item = describeRoP2AcquisitionDraw({ type: 0, itemId: 3 }, content, 2);
  assert.equal(validateRoP2AcquisitionAssets(item, assets), true);
  assert.throws(() => validateRoP2AcquisitionAssets(item, {}), /rop2 acquisition art unavailable/);
  assert.throws(() => validateRoP2AcquisitionAssets(item, { banks: { ...assets.banks, I: [] } }), /I\[3\]/);
  const charPlan = describeRoP2AcquisitionDraw({ type: 1, characterRow: 2 }, content, 2);
  const wrongSize = { banks: { ...assets.banks, GUI: assets.banks.GUI.map((g, i) => (i === 11 ? { width: 12, height: 15 } : g)) } };
  assert.throws(() => validateRoP2AcquisitionAssets(charPlan, wrongSize), /GUI\[11\] 12x15 != 11x15/);
  // catalog refuses a bogus item long before art validation:
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 0, itemId: 150 }, content, 2), /item 150 has no name/);
  const calls = [];
  const ctx = { globalAlpha: 1, save() {}, restore() {}, drawImage() { calls.push(1); }, fillRect() { calls.push(1); } };
  assert.throws(() => paintRoP2Acquisition(ctx, item, {}), /art unavailable/);
  assert.equal(calls.length, 0, 'nothing painted when the binding is broken');
});

test('paint blits anchored boxes at the cited rectangles', () => {
  const mk = (w, h, tag) => ({ width: w, height: h, tag });
  const assets = {
    banks: {
      I: { 9: mk(19, 16, 'I9') }, // sparse: only the referenced child exists
      GUI: { 11: mk(11, 15, 'G11'), 13: mk(13, 7, 'G13'), 14: mk(5, 3, 'G14') },
    },
  };
  const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: 9 }, content, 3);
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(img, ...rest) { calls.push(['drawImage', img.tag, ...rest]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
  };
  paintRoP2Acquisition(ctx, plan, assets);
  const icon = calls.find((c) => c[0] === 'drawImage' && c[1] === 'I9');
  assert.deepEqual(icon, ['drawImage', 'I9', 68, 161], 'anchor 0x12 CENTRE: (77,169) -> box (68,161)');
  const glow = calls.find((c) => c[0] === 'drawImage' && c[1] === 'G14');
  assert.deepEqual(glow, ['drawImage', 'G14', 191, 186], 'arrow glow 5x3 at x+4');
  const base = calls.find((c) => c[0] === 'drawImage' && c[1] === 'G13');
  assert.deepEqual(base, ['drawImage', 'G13', 187, 186], 'arrow base 13x7 at x');
  // 7 style-1 bands over y 150..199
  const bands = calls.filter((c) => c[0] === 'fillRect' && c[1] === 0 && c[3] === 240);
  assert.equal(bands.length, 7);
  assert.deepEqual(bands.map((c) => c[2]), [150, 151, 152, 153, 197, 198, 199]);
  assert.equal(bands[3][4], 44, 'black body h-6');
  assert.ok(bands.every((c) => c[5] === 0x50 / 100), 'ALL seven bands at 0x50 PERCENT = 0.8 (paintRoP2PopupFrameStyle1 — the old /0xff painted them at 0.314)');
});

test('domain guard on the shared popup painter: frame alphaPct 0x50 resolves to 0.5 via the FIELD NAME; a byte or the old fraction shape THROWS (drawPopupFrame_XYWH @0x62520 slot is PERCENT 0..100)', () => {
  assert.equal(rop2AlphaFraction(ROP2_ACQ.frame, 'acq frame'), 0.8); // EventMgr_Render 0x3fd04 mov ip,#0x50 — 80 percent
  assert.throws(() => rop2AlphaFraction({ ...ROP2_ACQ.frame, alphaPct: 0xff }), /not an integer PERCENT 0\.\.100/);
  assert.throws(() => rop2AlphaFraction({ ...ROP2_ACQ.frame, alphaPct: 0x50 / 0xff }), /not an integer PERCENT/);
  assert.equal(rop2AlphaPct(ROP2_SEL_RECT_COLORS.alphaPct), 1); // the same shared table title.js documents at 0x62e94
});
