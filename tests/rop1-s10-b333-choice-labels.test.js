/**
 * Approved ROP1-B333 (S10-01, round 30): five choice labels whose shipped
 * script strings carry spacing slips; the APK serves them verbatim.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_drawSelectBar
 * 0x358d0 calls EventMgr_getString 0x35280 at 0x3594c and draws the
 * returned string verbatim at 0x35acc/0x35b1c; EventMgr_getString 0x35280
 * adds the _evtText base to EventMgr_getStringOffset 0x35218 output with
 * no text transform. Map 24 #26 ('범인은 셋중에') was already corrected by
 * ROP1-B319 and is out of scope here.
 *
 * The port serves the standard spellings below for pack 1 only, through the
 * same approved choice-label path (APPROVED_CHOICE_LABEL_CORRECTIONS /
 * GameSession.servedChoiceLabel); each corrected label keeps one line in
 * the 162 px choice bar (layout rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession, APPROVED_CHOICE_LABEL_CORRECTIONS } from '../src/game/vm.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';
import { createNativeChoice, CHOICE_WIDE_B } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan } from '../src/render/native-choice.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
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

/** [mapId, chunkId, optionIndex, textId, shipped, served] for B333. */
const B333 = [
  [4, 23, 0, 58, '다음방으로 이동', '다음 방으로 이동'],
  [18, 5, 1, 15, '가만 두었다', '가만두었다'],
  [50, 7, 1, 106, '못생긴게 당연', '못생긴 게 당연'],
  [116, 9, 0, 54, '사건현장에 장치가 있었다', '사건 현장에 장치가 있었다'],
  [116, 25, 2, 167, '제 3의 인물', '제3의 인물'],
];

function runToSelect(mapId, chunkId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(mapId);
  const m = mapsJson.maps.find((x) => x.id === mapId);
  session.funcQueue = [{ id: chunkId, pc: 0, instructions: session.decodeFunction(m, chunkId) }];
  session.wait = null;
  session.dialogue = null;
  session.tick(50);
  for (let steps = 0; steps < 400; steps += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'select') return snap;
    if (snap.error) throw new Error(`map ${mapId} chunk ${chunkId} select run halted: ${JSON.stringify(snap.error)}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'effect' || snap.wait === 'mapEffect' || snap.wait === 'blind'
      || snap.wait === 'camera' || snap.wait === 'animation' || snap.wait === 'yield') session.tick(500);
    else session.tick(50);
  }
  throw new Error(`map ${mapId} chunk ${chunkId} select run did not reach select`);
}

test('ROP1-B333 (S10-01): five labels serve standard spellings on the production path', () => {
  for (const [mapId, chunkId, optionIndex, textId, shipped, served] of B333) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships the slipped string`);
    const snap = runToSelect(mapId, chunkId);
    assert.equal(snap.select.options[optionIndex].labelTextId, textId,
      `map ${mapId} chunk ${chunkId} option ${optionIndex} is text ${textId}`);
    assert.equal(snap.select.options[optionIndex].labelText, served,
      `map ${mapId}:${textId} VM serves the approved label`);
    const req = choiceRequestFor(snap);
    assert.equal(req.labels[optionIndex], served,
      `map ${mapId}:${textId} choiceRequestFor carries the approved label`);
    const plan = buildNativeChoicePlan(createNativeChoice(req).snapshot());
    assert.equal(plan.rows[optionIndex].label, served,
      `map ${mapId}:${textId} native choice plan draws the approved label`);
    assert.equal(plan.rows[optionIndex].lines.length, 1,
      `map ${mapId}:${textId} approved label keeps 1 line in the 162px bar`);
    assert.equal(plan.rows[optionIndex].text.width, CHOICE_WIDE_B - 14,
      'choice bar text width is 162px');
    assert.deepEqual(plan.rows[optionIndex].lines, [served],
      `map ${mapId}:${textId} choice bar line text`);
  }
});

test('ROP1-B333 (S10-01): neighbouring labels stay as shipped (no orphan corrections)', () => {
  // Map 116 #31 already ships the standard '제3의 인물' and must not be
  // correction-targeted; map 24 #26 stays under ROP1-B319 only.
  const control = runToSelect(116, 4);
  const opt31 = control.select.options.find((o) => o.labelTextId === 31);
  assert.ok(opt31, 'map 116 chunk 4 has option 31');
  assert.equal(mapText(116, 31), '제3의 인물', 'map 116:31 ships the standard form');
  assert.equal(opt31.labelText, '제3의 인물', 'map 116:31 serves as shipped');
  assert.equal(APPROVED_CHOICE_LABEL_CORRECTIONS.find((c) => c.mapId === 116 && c.textId === 31), undefined,
    'map 116:31 is not declared');
  const b319 = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B319');
  assert.equal(b319.length, 1, 'exactly one B319 choice-label correction is declared');
});

test('ROP1-B333 (S10-01): corrections are declared in the VM table and SERVED_TEXT_OVERRIDES', () => {
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B333');
  assert.equal(declared.length, 5, 'exactly five B333 choice-label corrections are declared');
  for (const [mapId, , , textId, shipped, served] of B333) {
    const c = declared.find((d) => d.mapId === mapId && d.textId === textId);
    assert.ok(c, `map ${mapId}:${textId} must be declared`);
    assert.deepEqual({ ...c }, { mapId, textId, shipped, served, approved: 'ROP1-B333' });
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = completeness.SERVED_TEXT_OVERRIDES[1]?.[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs equals the shipped string`);
    assert.equal(o.port, served, `${bank}#${textId} port equals the declared served string`);
    assert.equal(o.approvedId, 'ROP1-B333', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B333 (S10-01): packs 2-6 keep shipped text', () => {
  for (const [mapId, , , textId, shipped] of B333) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
    session.gamePack = { id: 2 };
    session.loadMap(mapId);
    assert.equal(session.servedChoiceLabel(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
});
