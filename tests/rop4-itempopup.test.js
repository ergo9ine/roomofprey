/** RoP4 item-popup dismiss surface: pure layout/hit/draw locks (no browser).
 *
 *  Pins the host-chrome contract: UNKNOWN native geometry (never invented),
 *  opcode<->kind pairing, served-id domains, inclusive-exclusive hit bounds,
 *  and the assertable draw records the app paints. No image is ever opened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROP4_ITEMPOPUP_LOGICAL,
  ROP4_ITEMPOPUP_CHROME,
  ROP4_ITEMPOPUP_KIND_BY_OPCODE,
  ROP4_ITEMPOPUP_ID_MAX,
  layoutRoP4ItemPopup,
  itemPopupHitAt,
  describeRoP4ItemPopupDraw,
} from '../src/render/rop4/itempopup.js';

test('rop4 itempopup: logical playfield is 400x240 and the chrome bar fits inside', () => {
  assert.deepEqual({ ...ROP4_ITEMPOPUP_LOGICAL }, { w: 400, h: 240 });
  const r = ROP4_ITEMPOPUP_CHROME;
  assert.ok(r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1);
  assert.ok(r.x + r.w <= 400 && r.y + r.h <= 240);
});

test('rop4 itempopup: opcode 48/114/117 map to item/keyword/profile', () => {
  assert.deepEqual({ ...ROP4_ITEMPOPUP_KIND_BY_OPCODE }, { 48: 'item', 114: 'keyword', 117: 'profile' });
  assert.deepEqual({ ...ROP4_ITEMPOPUP_ID_MAX }, { item: 180, keyword: 199, profile: 0x59 });
});

test('rop4 itempopup: layout carries the served opcode/kind/id, never invented copy', () => {
  const a = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  assert.equal(a.opcode, 48);
  assert.equal(a.kind, 'item');
  assert.equal(a.id, 12);
  assert.match(a.label, /#12/);
  assert.match(a.label, /op48/);
  assert.equal(a.dismiss.label, '터치하여 닫기');
  assert.deepEqual({ ...a.dismiss.rect }, { ...ROP4_ITEMPOPUP_CHROME });
  assert.match(a.chrome, /UNKNOWN/);
  const b = layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 });
  assert.match(b.label, /#7/);
  assert.match(b.label, /op114/);
  const c = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.match(c.label, /#10/);
  assert.match(c.label, /op117/);
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.dismiss) && Object.isFrozen(a.dismiss.rect));
});

test('rop4 itempopup: layout fails closed on opcode/kind/id mismatch', () => {
  assert.throws(() => layoutRoP4ItemPopup(null), /popup must be an object/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 41, kind: 'item', id: 1 }), /not an itemPopup parker/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'keyword', id: 1 }), /parks kind 'item'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 114, kind: 'item', id: 1 }), /parks kind 'keyword'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 117, kind: 'keyword', id: 1 }), /parks kind 'profile'/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 0 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 181 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 200 }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 0x5a }), /outside the served domain/);
  assert.throws(() => layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 1.5 }), /outside the served domain/);
});

test('rop4 itempopup: hit-test answers dismiss on the bar, null elsewhere', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const r = layout.dismiss.rect;
  assert.equal(itemPopupHitAt(layout, r.x, r.y), 'dismiss');
  assert.equal(itemPopupHitAt(layout, r.x + r.w - 1, r.y + r.h - 1), 'dismiss');
  assert.equal(itemPopupHitAt(layout, r.x + r.w, r.y), null);
  assert.equal(itemPopupHitAt(layout, r.x, r.y + r.h), null);
  assert.equal(itemPopupHitAt(layout, 200, 60), null);
  assert.equal(itemPopupHitAt(layout, 1.5, r.y), null);
  assert.throws(() => itemPopupHitAt(null, 0, 0), /dismiss bar required/);
});

test('rop4 itempopup: draw records are stroke-only host chrome with UNKNOWN geometry', () => {
  const layout = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  const desc = describeRoP4ItemPopupDraw(layout);
  assert.equal(desc.opcode, 48);
  assert.equal(desc.kind, 'item');
  assert.equal(desc.id, 12);
  assert.match(desc.geometry, /UNKNOWN/);
  const kinds = desc.calls.map((c) => c.kind);
  assert.deepEqual(kinds, ['item-popup-bar', 'item-popup-label', 'item-popup-dismiss-label']);
  const [bar, subject, hint] = desc.calls;
  assert.equal(bar.stroke, '#fff');
  assert.match(bar.chrome, /host chrome/);
  assert.match(subject.labelText, /UNKNOWN/);
  assert.match(hint.text, /닫기/);
  assert.ok(Object.isFrozen(desc) && Object.isFrozen(desc.calls));
});
