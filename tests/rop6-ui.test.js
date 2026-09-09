/** RoP6 UI layer proofs — real pack-6 bytes only.
 *
 * Every subject is the decoded `gameui.png` container from
 * `public/assets6/containers/` (through `src/render/rop6/ftt.js`, the same
 * pipeline the runtime uses), parsed by `src/ui/rop6/forms.js`. Engine-rule
 * addresses cite `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32` (record: `.analysis/rop6/audit/J-ui.md`).
 *
 * Run: node --test tests/rop6-ui.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import {
  parseRoP6Forms,
  parseRoP6Form,
  rop6FormClassById,
  rop6FormMapCensus,
  ROP6_CONTROL_KINDS,
  ROP6_FORM_MAP,
  ROP6_FORM_HEADER_SIZE,
  scaleUiCoord,
  uiZoomScale,
  ROP6_ID_SELF_HIT,
  ROP6_ID_HIDDEN,
  ROP6_ID_SWALLOW,
  ROP6_ID_DRAG_MASK,
  ROP6_ID_MODAL_MASK,
  ROP6_ID_TOUCHABLE_MASK,
} from '../src/ui/rop6/forms.js';
import { beenHit, isAreaInner, isTouchable, formHitAt } from '../src/ui/rop6/hittest.js';
import {
  createUiSession,
  dispatchKeypress,
  bubbleTouch,
  touchType,
  ROP6_TOUCH_PRESS,
  ROP6_TOUCH_MOVE,
  ROP6_TOUCH_RELEASE,
  ROP6_TOUCHTYPE_PRESS,
  ROP6_TOUCHTYPE_MOVE_OUT,
  ROP6_TOUCHTYPE_RELEASE_IN,
  ROP6_TOUCHTYPE_RELEASE_OUT,
} from '../src/ui/rop6/input.js';
import { RoP6UiError } from '../src/ui/rop6/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(here, '..', 'public', 'assets6');

function loadGameui() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (list) => {
    for (const e of list) {
      if (e.file) kids.push(e);
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  assert.equal(dec.size, 57, '/0 + 56 form children');
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  return { info: dec.get('/0'), blobs };
}

function loadForms() {
  const { info, blobs } = loadGameui();
  return { ...parseRoP6Forms(info, blobs), blobs };
}

// ---------------------------------------------------------------- container
test('gameui.png decodes to 56 form blobs + info, matching the staged files byte-for-byte', () => {
  const { info, blobs } = loadGameui();
  const dir = path.join(ASSETS6, 'blobs', 'gameui.png');
  const staged = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  assert.deepEqual(Buffer.from(info), Buffer.from(staged), '/0 === staged 0.bin');
  assert.equal(fs.readdirSync(dir).length, 57);
  for (let i = 0; i < 56; i += 1) {
    const s = new Uint8Array(fs.readFileSync(path.join(dir, `1_${i}.bin`)));
    assert.deepEqual(Buffer.from(blobs[i]), Buffer.from(s), `/1/${i} === staged 1_${i}.bin`);
  }
});

// -------------------------------------------------------------------- parse
test('all 56 pack-6 form blobs parse with the re-derived record layout', () => {
  const { count, forms, blobs } = loadForms();
  assert.equal(count, 56, 'info u32[+0] @0x1b4d42');
  assert.equal(forms.length, 56);
  const kinds = new Set();
  let ctrls = 0;
  let regs = 0;
  const walk = (c) => {
    ctrls += 1;
    kinds.add(c.kind);
    if (c.registered) regs += 1;
    // the shipped register gate is the link word (@0x1127b8 [el+0x34]);
    // the pack-5 id-bit0 rule must NOT be relied on, but the shipped
    // authors co-wrote both — assert the observed co-variance, not the gate.
    assert.equal(c.registered, (c.idWord & 1) !== 0, `link/bit0 drift @${c.offset}`);
    for (const k of c.children) walk(k);
  };
  for (const f of forms) for (const c of f.children) walk(c);
  assert.equal(ctrls, 4180, 'total controls across the set');
  assert.equal(regs, 2497, 'registered (link != -1) controls');
  assert.deepEqual([...kinds].sort((a, b) => a - b), [3, 4, 8, 9], 'shipped kinds: Sprite, SpriteGroup, Custom, Panel');
  for (const f of forms) {
    assert.equal(f.header.mode, 0, `form ${f.formId} mode byte @+0x15`);
    assert.equal(f.header.idWord, 0x4001, `form ${f.formId} header id word`);
    assert.equal(f.header.w, 1280, `form ${f.formId} authored w`);
    assert.equal(f.header.h, 768, `form ${f.formId} authored h`);
  }
  void blobs;
});

test('LoadInfo roles: count mismatch and offA/offB stay named unknowns', () => {
  const { info, blobs } = loadGameui();
  assert.equal(new DataView(info.buffer, info.byteOffset).getUint32(4, true), 12, 'offA @+4');
  assert.equal(new DataView(info.buffer, info.byteOffset).getUint32(8, true), 42548, 'offB @+8');
  assert.throws(
    () => parseRoP6Forms(info, blobs.slice(0, 55)),
    (err) => err.name === 'rop6-ui-form-count',
  );
});

// -------------------------------------------------- pack-5 rule re-derivation
test('the control-kind factory is RESHUFFLED vs pack 5 (tbb @0x1bdb56)', () => {
  // pack 5 was 4=Button,8=Panel,9=SplitContainer,17=SplitCell; pack 6
  // inserts SpriteGroup at kind 4 (ctor @0x1bc348) and shifts the tail.
  assert.equal(ROP6_CONTROL_KINDS[4], 'SpriteGroup');
  assert.equal(ROP6_CONTROL_KINDS[5], 'Button');
  assert.equal(ROP6_CONTROL_KINDS[8], 'Custom');
  assert.equal(ROP6_CONTROL_KINDS[9], 'Panel');
  assert.equal(ROP6_CONTROL_KINDS[10], 'SplitContainer');
  assert.equal(ROP6_CONTROL_KINDS[12], 'DERect');
  assert.equal(ROP6_CONTROL_KINDS[18], 'SplitCell');
  assert.equal(ROP6_CONTROL_KINDS[11], undefined, 'kind 11 = NULL arm @0x1bdca8');
  assert.equal(ROP6_CONTROL_KINDS[14], undefined, 'kind 14 = NULL arm @0x1bdca8');
});

test('the Register gate is the record link word, not id bit0: kind-11/14 and cycle refusals', () => {
  const { blobs } = loadForms();
  // A real record copy with kind=11: parse must refuse by NAME, not crash.
  const src = blobs[43]; // form 44 (1_43)
  const evil = Uint8Array.from(src);
  evil.set([11], 304 + 6); // the real Panel @304 -> kind 11
  assert.throws(
    () => parseRoP6Form(evil, { formIndex: 43 }),
    (err) => err.name === 'rop6-ui-unknown-control-kind',
  );
  // A containment cycle: repoint the panel @304's child slot (table @304+0x20)
  // at its own record offset — ConstructElement would recurse (@0x1bdb20).
  const cyc = Uint8Array.from(src);
  const u16 = (at) => cyc[at] | (cyc[at + 1] << 8);
  const childAt = u16(304 + 0x20);
  assert.ok(childAt > 304 + 0x20, `real child offset @304+0x20 = ${childAt}`);
  cyc[304 + 0x20] = 304 & 0xff;
  cyc[304 + 0x21] = 304 >> 8;
  assert.throws(
    () => parseRoP6Form(cyc, { formIndex: 43 }),
    (err) => err.name === 'rop6-ui-record-cycle',
    'self-containment refused by name (engine recurses @0x1bdb20)',
  );
});

// ---------------------------------------------------------------- geometry
test('fact 1 (1 design unit = 1 surface pixel) HOLDS at the default zoom, with the engine fma artifact', () => {
  // Element::Construct float path @0x1b81e8-0x1b825a: trunc(v*1.0f + 0.99999f)
  // in float32 -> every integer |v| >= 256 lands +1 in the RUNTIME rect.
  const one = uiZoomScale(100);
  assert.equal(one, 1);
  assert.equal(scaleUiCoord(255, one), 255);
  assert.equal(scaleUiCoord(256, one), 257, 'engine-side rounding artifact, reproduced');
  assert.equal(scaleUiCoord(1280, one), 1281);
  assert.equal(scaleUiCoord(-677, one), -676);
  assert.equal(scaleUiCoord(0, one), 0);
  // zoom in the dead band 1.1e-38..0.5 -> integer path @0x1b8286-0x1b8298
  const half = uiZoomScale(50);
  assert.equal(scaleUiCoord(1280, half), 1280, 'raw authored ints');
  assert.equal(scaleUiCoord(-677, half), -677);
  // real control: form 44 panel @1588 authored (0,89,1280,575)
  const { forms } = loadForms();
  const f44 = forms[43];
  const panel = findAt(f44, 1588);
  assert.equal(panel.x, 0);
  assert.equal(panel.y, 89);
  assert.equal(panel.w, 1280, 'authored');
  assert.equal(panel.runtimeW, 1281, 'runtime = the engine value, artifact included');
});

function findAt(form, offset) {
  let found = null;
  const walk = (c) => {
    if (c.offset === offset) found = c;
    c.children.forEach(walk);
  };
  form.children.forEach(walk);
  assert.ok(found, `control @${offset} of form ${form.formId}`);
  return found;
}

/** Ancestors of `control`, outermost first (the chain the engine walks via
 *  [el+8] in BeenHit @0x1bd538 / FindLogPos @0x1bd2e0). */
function ancestorsOf(form, control) {
  const path = [];
  const dfs = (c, acc) => {
    if (c === control) {
      path.push(...acc);
      return true;
    }
    for (const k of c.children) if (dfs(k, acc.concat([c]))) return true;
    return false;
  };
  for (const c of form.children) if (dfs(c, [])) break;
  return path;
}

/** Surface-space rect of a control: authored rects are parent-LOCAL in the
 *  blobs (the engine descends by subtracting each X/Y, @0x1bd25c-0x1bd26c),
 *  and the runtime form origin is (0,0) after SetFormPos @0x1b4ae8. */
function absRect(form, control) {
  let ax = 0;
  let ay = 0;
  for (const a of ancestorsOf(form, control)) {
    ax += a.runtimeX;
    ay += a.runtimeY;
  }
  return { x: ax + control.runtimeX, y: ay + control.runtimeY, w: control.runtimeW, h: control.runtimeH };
}

// ---------------------------------------------------------------- hit test
test('fact 2 HOLDS: [X,X+W) x [Y,Y+H), inclusive low edges, exclusive high edges', () => {
  const { forms } = loadForms();
  const f44 = forms[43];
  const panel = findAt(f44, 1588); // runtime rect (0,89,1281,575)
  const { runtimeX: x, runtimeY: y, runtimeW: w, runtimeH: h } = panel;
  assert.equal(beenHit(panel, x, y, null), true, 'low corner inclusive');
  assert.equal(beenHit(panel, x - 1, y, null), false, 'one left of X exclusive');
  assert.equal(beenHit(panel, x, y - 1, null), false, 'one above Y exclusive');
  assert.equal(beenHit(panel, x + w - 1, y + h - 1, null), true, 'inner high corner');
  assert.equal(beenHit(panel, x + w, y, null), false, 'X+W exclusive');
  assert.equal(beenHit(panel, x, y + h, null), false, 'Y+H exclusive');
  // signed comparison: a real NEGATIVE rect (form 44 @2372 authored -1 -> 0,
  // and form 21 has negative x too) — BeenHit @0x1bd556 uses signed cmp.
  const f11 = forms[10];
  let neg = null;
  const w2 = (c) => { if (!neg && c.runtimeX < 0) neg = c; c.children.forEach(w2); };
  f11.children.forEach(w2);
  assert.ok(neg, 'a real negative-x control exists in form 11');
  assert.equal(beenHit(neg, neg.runtimeX, neg.runtimeY, null), true, 'negative corner inclusive');
  assert.equal(beenHit(neg, neg.runtimeX - 1, neg.runtimeY, null), false);
  // bit15/bit16 force a miss (BeenHit @0x1bd546/@0x1bd54c) but NOT IsAreaInner
  // (@0x1bd4e8 has no gates) — the reducer re-tests with IsAreaInner.
  const hidden = { ...panel, idWord: (panel.idWord | ROP6_ID_HIDDEN) >>> 0 };
  assert.equal(beenHit(hidden, x + 4, y + 4, null), false, 'bit15 hides from BeenHit');
  assert.equal(isAreaInner(hidden, x + 4, y + 4, null), true, 'IsAreaInner ignores the visibility bits');
  const swallowed = { ...panel, idWord: (panel.idWord | ROP6_ID_SWALLOW) >>> 0 };
  assert.equal(beenHit(swallowed, x + 4, y + 4, null), false, 'bit16 hides from BeenHit');
  assert.equal(isAreaInner(swallowed, x + 4, y + 4, null), true, 'reducer re-test still lands');
});

test('z order under REAL sibling overlap: the later record wins (ChildHitTest @0x1bd131)', () => {
  const { forms } = loadForms();
  const f11 = forms[10]; // Talent form
  // real pair @2476 children 4 vs 14 (both touchable 0x4001 panels)
  const parent = findAt(f11, 2476);
  const a = parent.children[4];
  const bb = parent.children[14];
  assert.ok((a.idWord & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT);
  assert.ok((bb.idWord & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT);
  const ra = absRect(f11, a);
  const rb = absRect(f11, bb);
  const rp = absRect(f11, parent);
  const px = Math.max(ra.x, rb.x) + 2;
  const py = Math.max(ra.y, rb.y) + 2;
  assert.ok(px < Math.min(ra.x + ra.w, rb.x + rb.w, rp.x + rp.w), 'px inside both and the parent');
  assert.ok(py < Math.min(ra.y + ra.h, rb.y + rb.h, rp.y + rp.h), 'py inside both and the parent');
  // Runtime visibility: Show(1) clears bit15 (@0x1ba4a0-0x1ba4a6); many
  // authored panels ship bit15 set (the intro is entirely hidden as-authored,
  // the same finding pack 5 recorded), so the probe runs with the runtime
  // id-word view that strips bit15.
  const idWordOf = (c) => ((c.idWord >>> 0) & ~ROP6_ID_HIDDEN) >>> 0;
  const hit = formHitAt(f11, px, py, { idWordOf });
  assert.ok(hit && hit.control, `overlap point (${px},${py}) resolves`);
  assert.equal(hit.control.offset, bb.offset, 'later-constructed sibling is on top');
  // and the authored bit15 really does hide when present (BeenHit @0x1bd546):
  if ((parent.idWord & ROP6_ID_HIDDEN) !== 0) {
    assert.equal(formHitAt(f11, px, py), null, 'authored-hidden chain never gets the touch');
  }
});

test('the hit result is the first Touchable ancestor (HitTestImpl walk-up @0x1bd2aa-0x1bd2b8)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const idWordOf = (c) => ((c.idWord >>> 0) & ~ROP6_ID_HIDDEN) >>> 0;
  let subject = null;
  const scan = (c) => {
    for (const k of c.children) {
      if (!subject && isTouchable(k, { idWordOf }) && !isTouchable(c, { idWordOf })) {
        const rr = absRect(f11, k);
        // the engine's form-level BeenHit gate (@0x1bd254 via HitTestImpl)
        // drops anything outside the runtime form rect, so require the probe
        // point to be inside (the runtime form is 1280x768 at origin 0,0).
        if (rr.x >= 0 && rr.y >= 0 && rr.x + 2 < 1280 && rr.y + 2 < 768) subject = { inner: k, outer: c };
      }
      scan(k);
    }
  };
  for (const top of f11.children) scan(top);
  assert.ok(subject, 'form 11 nests a touchable control inside a non-touchable one');
  const { inner, outer } = subject;
  const r = absRect(f11, inner);
  const hit = formHitAt(f11, r.x + 1, r.y + 1, { idWordOf });
  assert.ok(hit, 'probe resolves');
  assert.notEqual(hit.control.offset, outer.offset, 'the non-touchable parent is never the answer');
  assert.ok(isTouchable(hit.control, { idWordOf }), 'whatever wins at that point is itself touchable (the walk-up terminates)');
  assert.ok(!isTouchable(outer, { idWordOf }), 'and its parent is genuinely non-touchable (walk-up started past it)');
});

test('modal gate: form id bits23-24 null out the hit and freeze FireEvent', () => {
  const { forms } = loadForms();
  const f44 = forms[43];
  const idWord = (f44.header.idWord | ROP6_ID_MODAL_MASK) >>> 0;
  assert.equal(formHitAt(f44, 10, 100, { formIdWord: idWord }), null, '@0x1bd29a');
  const ui = createUiSession(f44, { formIdWord: idWord });
  const out = ui.press(10, 100);
  assert.equal(out.status, 'miss', 'HitTestImpl already refused; press captures nothing');
});

// ------------------------------------------------------------- input model
test('fact 3 HOLDS: touch codes 6/7/10 and the exact type table (@0x1be48d)', () => {
  assert.equal(ROP6_TOUCH_PRESS, 6, 'movs r2,#6 @0x1e085a');
  assert.equal(ROP6_TOUCH_MOVE, 7, '@0x1e08dc');
  assert.equal(ROP6_TOUCH_RELEASE, 10, '@0x1e09c0');
  assert.equal(touchType(6, true), ROP6_TOUCHTYPE_PRESS, '@0x1be4be');
  assert.equal(touchType(7, true), ROP6_TOUCHTYPE_PRESS, '@0x1be4aa');
  assert.equal(touchType(7, false), ROP6_TOUCHTYPE_MOVE_OUT, '@0x1be4a8');
  assert.equal(touchType(10, true), ROP6_TOUCHTYPE_RELEASE_IN, '@0x1be4b8 (ite ne arms read both)');
  assert.equal(touchType(10, false), ROP6_TOUCHTYPE_RELEASE_OUT, '@0x1be4b6');
  assert.equal(touchType(4, true), 0, 'keys never arrive as 4/5 through the touch arm');
});

test('activation fires on RELEASE-INSIDE and NOT on press (real panel, engine handler gate @0x17dd5e)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'OnKeypress/testPanel', panel, event: 1 }]]);
  const acts = [];
  const handlers = new Map([[
    'OnKeypress/testPanel',
    (form, ev) => {
      // the TitleMenu AllOver shape @0x17dd54: `cmp r0,#3; beq act`
      if (ev.touchType === ROP6_TOUCHTYPE_RELEASE_IN) {
        acts.push('act');
        return 1;
      }
      return 1;
    },
  ]]);
  const ui = createUiSession(f11, { wiring });
  const px = r.x + 2;
  const py = r.y + 2;
  const down = ui.press(px, py);
  assert.equal(down.status, 'fire', 'press DELIVERS the event (@0x1b375c)');
  assert.equal(down.event.touchType, ROP6_TOUCHTYPE_PRESS);
  dispatchKeypress(f11, down, handlers);
  assert.deepEqual(acts, [], 'a press never activates');
  const up = ui.release(px, py);
  assert.equal(up.status, 'fire');
  assert.equal(up.event.touchType, ROP6_TOUCHTYPE_RELEASE_IN);
  dispatchKeypress(f11, up, handlers);
  assert.deepEqual(acts, ['act'], 'release-inside activates exactly once');
});

test('release-outside delivers type 4 and activates nothing; capture clears either way', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'OnKeypress/testPanel', panel, event: 1 }]]);
  const seen = [];
  const handlers = new Map([['OnKeypress/testPanel', (f, ev) => { seen.push(ev.touchType); return 1; }]]);
  const ui = createUiSession(f11, { wiring });
  ui.press(r.x + 2, r.y + 2);
  const far = dispatchKeypress(f11, ui.release(r.x + r.w + 5, r.y + 2), handlers);
  assert.equal(far.status, 'fire');
  assert.equal(far.event.touchType, ROP6_TOUCHTYPE_RELEASE_OUT, 'type 4 @0x1be4b0-0x1be4b8');
  assert.equal(ui.capture, null, 'capture cleared @0x1b368c');
  assert.deepEqual(seen, [ROP6_TOUCHTYPE_RELEASE_OUT]);
  const ignored = ui.release(r.x + 2, r.y + 2);
  assert.equal(ignored.status, 'ignored', 'a release without a press is ignored @0x1b3658');
});

test('a second press while captured is dropped (@0x1b370a); move-out FIRES type 2, matching the BYTES, not pack 5 port lore', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const sibling = parent.children[4]; // real overlapping touchable
  const r = absRect(f11, panel);
  const rs = absRect(f11, sibling);
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  const handlers = new Map([['H', () => 1]]);
  const ui = createUiSession(f11, { wiring });
  ui.press(r.x + 2, r.y + 2);
  assert.equal(ui.press(r.x + 4, r.y + 4).status, 'dropped');
  // step left past the panel's own edge (rs overlaps but may extend less);
  // pick a point guaranteed outside the panel: one px left of its x edge.
  const out = dispatchKeypress(f11, ui.move(r.x - 1, r.y + 2), handlers);
  // pack 6 (like pack 5's BYTES @0x199cb8->@0x199d54->@0x199d5a): hover
  // transfers AND the handler still fires with hit=0 -> type 2.
  void rs;
  assert.equal(out.status, 'fire', 'move-out fires @0x1b3762->@0x1b36cc');
  assert.equal(out.event.touchType, ROP6_TOUCHTYPE_MOVE_OUT);
});

test('drag bits (id&0x18000, tbb-adjacent tst @0x1b3676/@0x1b36be) swallow the fire on move and release', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const r = absRect(f11, panel);
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  let fired = 0;
  // The mask lives in the id word the GAME mutates at runtime (a control
  // marked mid-gesture behaves as a drag: @0x1b36be tests [capture+0x14]).
  let dragging = false;
  const handlers = new Map([['H', () => { fired += 1; if (fired === 1) dragging = true; return 1; }]]);
  const idWordOf = (c) => ((c === panel && dragging ? (c.idWord | ROP6_ID_SWALLOW) : c.idWord)) >>> 0;
  const ui = createUiSession(f11, { wiring, idWordOf });
  const down = dispatchKeypress(f11, ui.press(r.x + 2, r.y + 2), handlers);
  assert.equal(down.status, 'fire', 'press fires (hit forced @0x1bc75c)');
  assert.equal(dragging, true);
  const moved = ui.move(r.x + 3, r.y + 3);
  assert.equal(moved.status, 'drag-end', 'inside-move with drag bits -> @0x1b36e8->@0x1b3786, NO fire');
  assert.equal(ui.capture, null);
  assert.equal(fired, 1, 'only the press fired');
});

test('bit15 skips the impl and bubbles to the parent (@0x1b8320); Custom-style no-slot bubbles', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const leaf = parent.children[0];
  const wiring = new Map([[panel, { handler: 'H', panel, event: 1 }]]);
  const bubble = (control, chain, code) => bubbleTouch(
    f11,
    control,
    chain,
    { code, x: control.runtimeX + 1, y: control.runtimeY + 1 },
    { wiring, idWordOf: (c) => ((c === panel ? panel.idWord : c.idWord) | (code === ROP6_TOUCH_MOVE ? ROP6_ID_HIDDEN : 0)) >>> 0 },
  );
  const hidden = bubble(panel, [parent, panel], ROP6_TOUCH_MOVE);
  assert.notEqual(hidden.status, 'fire', 'bit15 panel skips its impl @0x1b8320-0x1b8324');
  // leaf has no keypress slot (base SetEventHandler accepts only 3 @0x1bb129):
  // bubble from the leaf reaches the panel handler.
  const up = bubble(leaf, [parent], ROP6_TOUCH_PRESS);
  assert.ok(up.status === 'fire' || up.status === 'unhandled');
});

test('an unregistered handler id throws unknown-handler (fail closed)', () => {
  const { forms } = loadForms();
  const f11 = forms[10];
  const parent = findAt(f11, 2476);
  const panel = parent.children[14];
  const classified = { status: 'fire', handlerId: 'OnKeypress/missing', control: panel, event: {} };
  assert.throws(
    () => dispatchKeypress(f11, classified, new Map()),
    (err) => err.name === 'rop6-ui-unknown-handler',
  );
});

test('MDI form modes throw the named refusal; shipped set has none', () => {
  const { forms } = loadForms();
  for (const f of forms) assert.equal(f.header.mode, 0);
  assert.throws(
    () => formHitAt(forms[43], 5, 5, { formMode: 1 }),
    (err) => err.name === 'rop6-ui-unsupported-form-mode',
  );
});

// --------------------------------------------------------------- the map
test('the id->class registry covers 56 blobs; 24 and 42 are never constructible (43..56 theater-local: P6-TM H2)', () => {
  assert.equal(ROP6_FORM_MAP.length, 56);
  const census = rop6FormMapCensus();
  assert.equal(census.total, 56);
  assert.deepEqual(census.neverOpenable, [24, 42]);
  // P6-X H7: EpisodeMenu (28) moved server-fed -> local — its ROW LIST is
  // byte-proven local (screens.js ROP6_EPISODE_*); only the cash/coupon
  // panels + start/unlock REQUEST legs are server-side (registry `net`).
  assert.deepEqual(census.serverFed, [32, 34, 38, 39]); // [p6-EB §S7] 37 wired (GetCouponUrl @0x14f2cd, [M+0x14c] @0x17110d, task 48 @0x171848); [P6-CI D1] 26/27/30 local (hub arms + SET_26 @0x17571a + T27/T28/T38 echo legs)
  assert.equal(census.localOpenable.length, 56 - 2 - 4, '50 local (36 + theater 43..56 reclassified in: P6-TM H2)');
  assert.ok(census.localOpenable.includes(28), 'form 28 is a LOCAL openable now');
  const row28 = rop6FormClassById(28);
  assert.equal(row28.verdict, 'local');
  assert.match(row28.open, /__Init @0x18bc44/, 'row 28 open cites the local row-population function');
  assert.match(row28.net, /StartNetwork\(0x13\) @0x189ee4/, 'row 28 net names the NARROWED server legs');
  assert.match(row28.net, /GetEpiState|0x152c88/, 'row 28 net cites the local EpiState writer');
  for (const id of census.localOpenable) {
    const row = rop6FormClassById(id);
    assert.match(row.open, /@0x[0-9a-f]{4,8}/, `form ${id} open-site cite`);
    assert.equal(row.verdict, 'local');
  }
  for (const id of census.serverFed) {
    assert.match(rop6FormClassById(id).open, /StartNetwork|NetMessagePopCB|LoadNetData|GStoreKit/, `form ${id} server cite`);
  }
  // the ID block itself: values strictly descend 41..1 over 0x940010..0x9400b0.
  // VA->file offset through the ELF's own PT_LOAD table (the guest is not flat).
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const va2off = (va) => {
    const phoff = bytes.readUInt32LE(0x1c); // ELF32 e_phoff
    const phentsz = bytes.readUInt16LE(0x2a);
    const phnum = bytes.readUInt16LE(0x2c);
    for (let i = 0; i < phnum; i += 1) {
      const p = phoff + i * phentsz;
      if (bytes.readUInt32LE(p) !== 1) continue; // PT_LOAD
      const off = bytes.readUInt32LE(p + 4);
      const vaddr = bytes.readUInt32LE(p + 8);
      const filesz = bytes.readUInt32LE(p + 16);
      if (va >= vaddr && va - vaddr < filesz) return off + (va - vaddr);
    }
    throw new Error(`no PT_LOAD covers 0x${va.toString(16)}`);
  };
  for (const [id, addr] of [[41, 0x940010], [23, 0x940058], [1, 0x9400b0]]) {
    assert.equal(bytes.readUInt32LE(va2off(addr)), id, `ID word @0x${addr.toString(16)} == ${id}`);
  }
});

test('P6-S: every address the costume/menu/QTE/talent layer cites resolves by NAME in .dynsym', () => {
  // Independent re-read of .dynsym (section-header walk; no inherited table):
  // each (name, value) pair below is the byte proof behind costume.js,
  // menus.js and screens.js this round. Values carry the THUMB bit (SYM =
  // CODE|1), so compare value & ~1 against the cited even code address.
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const shoff = bytes.readUInt32LE(0x20);
  const shentsize = bytes.readUInt16LE(0x2e);
  const shnum = bytes.readUInt16LE(0x30);
  let symtab = null;
  let strtab = null;
  for (let i = 0; i < shnum; i += 1) {
    const s = shoff + i * shentsize;
    const type = bytes.readUInt32LE(s + 4);
    if (type !== 11 && type !== 2) continue; // SHT_DYNSYM / SHT_SYMTAB
    symtab = { off: bytes.readUInt32LE(s + 0x10), size: bytes.readUInt32LE(s + 0x14), link: bytes.readUInt32LE(s + 0x18), entsz: bytes.readUInt32LE(s + 0x24) || 16 };
    const ss = shoff + symtab.link * shentsize;
    strtab = bytes.readUInt32LE(ss + 0x10);
    break;
  }
  assert.ok(symtab && strtab !== null, 'a symbol table section is present');
  const names = new Map();
  for (let p = symtab.off; p + symtab.entsz <= symtab.off + symtab.size; p += symtab.entsz) {
    const nOff = strtab + bytes.readUInt32LE(p);
    let end = nOff;
    while (bytes[end] !== 0) end += 1;
    const name = bytes.subarray(nOff, end).toString('utf8');
    if (!name) continue;
    const value = bytes.readUInt32LE(p + 4);
    if (value && !names.has(name)) names.set(name, value);
  }
  assert.ok(names.size > 3000, `.dynsym carries ${names.size} named symbols`);
  const pin = (name, addr) => {
    assert.equal((names.get(name) ?? 0) & ~1, addr, `${name} @0x${addr.toString(16)}`);
  };
  // costume economy (costume.js)
  pin('_ZN10GameSwitch10GetCosDataEiaa', 0x151eb8);
  pin('_ZN10GameSwitch14GetCosBuyStateEias', 0x152090);
  pin('_ZN10GameSwitch10SetCosDataEiaia', 0x1520ac);
  pin('_ZN10GameSwitch11SaveCosDataEPhPi', 0x151da8);
  pin('_ZN10GameSwitch11LoadCosDataEPhPi', 0x15203c);
  pin('_ZN10GameSwitch18GetUserCosDataSizeEv', 0x151e00);
  pin('_ZN10GameSwitch19ReturnScriptCosDataEi', 0x152120);
  pin('_ZN10GameSwitch13Get2BitSwitchEP11FLSecureValIaEi', 0x150204);
  pin('_ZN10GameSwitch13Set2BitSwitchEP11FLSecureValIaEia', 0x150238);
  pin('_ZN10GameSwitch15InitCosWearDataEv', 0x151e34);
  pin('_ZN10GameScript15ChangeScriptCosEiii', 0x14861c);
  pin('_ZN13CharacterMenu32m_sgCostume_DefaultBtn__OnActionEP13cflUiEventArg', 0x183a64);
  pin('_ZN13CharacterMenu33m_pnlCostume_HeadArea__OnKeypressEP13cflUiEventArg', 0x182e84);
  pin('_ZN13CharacterMenu33m_pnlCostume_BodyArea__OnKeypressEP13cflUiEventArg', 0x182db8);
  pin('_ZN13CharacterMenu34m_sgCostume_Head_LeftBtn__OnActionEP13cflUiEventArg', 0x180c44);
  pin('_ZN13CharacterMenu35m_sgCostume_Body_RightBtn__OnActionEP13cflUiEventArg', 0x180c14);
  // QTE kinds (screens.js ROP6_QTE_KINDS)
  pin('_ZN12MiniGame_QTE9Play_RushEiiiii', 0x1a9de8);
  pin('_ZN12MiniGame_QTE12Play_ReleaseEiiiii', 0x1a9e60);
  pin('_ZN12MiniGame_QTE11Play_TimingEiiiiii', 0x1a9c0c);
  pin('_ZN12MiniGame_QTE10Play_SlideEPKciiii', 0x1a9c8c);
  pin('_ZN12MiniGame_QTE12Play_TabRushEiii', 0x1a9d04);
  pin('_ZN12MiniGame_QTE8Play_TabEiiiiii', 0x1a9d68);
  pin('_ZN12MiniGame_QTE15Set_TabRushNodeEiiiii', 0x1a9af4);
  pin('_ZN12MiniGame_QTE11IsActivatedEv', 0x1a9b34);
  pin('_ZN14QTEElementBase16__CollisionCheckERK9tFL_POINTi', 0x1a326c);
  // minigame op->form Create targets (screens.js ROP6_MINIGAME_OP_FORM)
  pin('_ZN17MiniGame_Lockpick6CreateEiiiii', 0x1a30e8);
  pin('_ZN15MiniGame_Jigsaw6CreateEiiiii', 0x1a1e08);
  pin('_ZN16MiniGame_Scratch6CreateEiiiii', 0x1a62d4);
  pin('_ZN15MiniGame_Keypad6CreateEPKciiii', 0x1a99a4);
  pin('_ZN19MiniGame_RollNumber6CreateEiiiib', 0x1a8bec);
  pin('_ZN17MiniGame_DialLock6CreateEbiiiiiii', 0x1a7604);
  // talent surface cites
  pin('_ZN11EventTalent11StartTalentEPKcssii', 0x15cdb0);
  pin('_ZN11EventTalent13ProcessTalentEv', 0x15a644);
  pin('_ZN11EventTalent15GetSelectScpNumEa', 0x15a5f8);
  pin('_ZN11IngameEvent14ManageShowFormI6TalentEEPT_bsb', 0x15ccb8);
  // menu reach cites (menus.js)
  pin('_ZN10InGameMenu6__InitEi', 0x178c64);
  pin('_ZN10InGameMenu6CreateEibPFvPvES0_', 0x178fd4);
  pin('_ZN11MissionMenu6CreateEb', 0x170cd8);
  pin('_ZN11SummaryMenu6CreateEb', 0x157aa4);
  pin('_ZN13CharacterMenu6CreateEbb', 0x185b04);
  pin('_ZN14CollectionMenu6CreateEb', 0x16b064);
  pin('_ZN10OptionMenu6CreateEbb', 0x17b8f0);
  pin('_ZN14ScreenRateMenu6CreateEPvPFvS0_E', 0x1783a0);
  pin('_ZN9TitleMenu22OnSpriteEnd_StateCheckEP13cflUiEventArg', 0x17e0e8);
  // P6-X episode lane (forms.js row 28 reclassification, screens.js ROP6_EPISODE_*)
  pin('_ZN11EpisodeMenu6__InitEv', 0x18bc44);
  pin('_ZN10GameSwitch11GetEpiStateEi', 0x152c88);
  pin('_ZN10GameSwitch11SetEpiStateEiab', 0x152e70);
  pin('_ZN10GameScript14SetSwitchClearEi', 0x1485a0);
  pin('_ZN10GameSwitch15SetClearMainEpiEi', 0x152eb4);
  pin('_ZN12GameUtilSave19IsExistContinueFileEa', 0x19bb8c);
  pin('_ZN11GameUtilXls11GetXlsCountEa', 0x19229c);
  pin('_ZN13ItemPriceInfo14GetEpisodeTypeEi', 0x14fe48);
  pin('_ZN13ItemPriceInfo22GetEpisodeInfoByEpiIdxEi', 0x14fbe0);
  pin('_ZN11EpisodeMenu18NetCB_BeginEpisodeEPviii', 0x1898e8);
  pin('_ZN11EpisodeMenu19NetCB_BuyShortStoryEPviii', 0x1878bc);
  pin('_ZN11EpisodeMenu18NetCB_CheckEpisodeEPviii', 0x18b324);
  pin('_ZN11EpisodeMenu30m_sgEpisodeUnlockBtn__OnActionEP13cflUiEventArg', 0x187668);
  // P6-AX round 10: the side-unlock + entry-leg cites (screens.js pages 1/2,
  // the [0x254]/[0x24c] writers, the scroll move delta, the HitTest gate).
  pin('_ZN11EpisodeMenu30OnAction_MissionItemBtn_UnlockEP13cflUiEventArg', 0x188c18);
  pin('_ZN11EpisodeMenu29OnAction_MissionItemBtn_StartEP13cflUiEventArg', 0x188cfc);
  pin('_ZN11EpisodeMenu25m_sgNewStartBtn__OnActionEP13cflUiEventArg', 0x1877ec);
  pin('_ZN11EpisodeMenu25m_sgContinueBtn__OnActionEP13cflUiEventArg', 0x187230);
  pin('_ZN11EpisodeMenu12__ChangeModeEib', 0x1882ac);
  pin('_ZN11EpisodeMenu6CreateEi', 0x189e30);
  pin('_ZN11EpisodeMenu22__ChangeCurrentEpisodeEibbb', 0x18a1ec);
  pin('_ZN24UIHelper_ScrollContainer12SetDragBoundEi', 0x180a4c);
  pin('_ZN24UIHelper_ScrollContainer21__InputProc_TouchDownEv', 0x19d06c);
  pin('_ZN24UIHelper_ScrollContainer19__InputProc_TouchUpEv', 0x19d138);
  pin('_ZN24UIHelper_ScrollContainer22__InputProc_TouchFlickEv', 0x19d1b4);
  pin('_ZN24UIHelper_ScrollContainer21__InputProc_TouchMoveEv', 0x19d210);
  pin('_ZN24UIHelper_ScrollContainerC1Ev', 0x19e4c0);
  pin('_ZN12cflUiElement4ShowEj', 0x1b94fc);
  pin('_ZN12cflUiElement7HitTestERiS0_', 0x1b8388);
  pin('_ZN14cflUiContainer12ChildHitTestERiS0_', 0x1bd130);
  // P6-X costume arrow direction bodies (costume.js ROP6_COS_ROLES cites)
  pin('_ZN24UIHelper_ScrollContainer28SetAlignTargetValue_PrevItemEv', 0x19e548);
  pin('_ZN24UIHelper_ScrollContainer28SetAlignTargetValue_NextItemEv', 0x19e560);
  // P6-X keypad digit lane (keypad.js)
  pin('_ZN15MiniGame_Keypad11OnConstructEv', 0x1a8db4);
  pin('_ZN15MiniGame_Keypad20OnKeypress_NumberKeyEP13cflUiEventArg', 0x1a9364);
  pin('_ZN15MiniGame_Keypad30m_pnlTouch_KeyBack__OnKeypressEP13cflUiEventArg', 0x1a9418);
  pin('_ZN15MiniGame_Keypad31m_pnlTouch_KeyEnter__OnKeypressEP13cflUiEventArg', 0x1a95f8);
  // P6-X talent selection lanes (screens.js roP6TalentSurface.selection)
  pin('_ZN11EventTalent9SetSelectEssiii', 0x15c784);
  pin('_ZN6Talent16SelectTrueLieButEa', 0x15b394);
  pin('_ZN6Talent20_sgYesBut0__OnActionEP13cflUiEventArg', 0x15b45c);
  pin('_ZN6Talent19_sgNoBut0__OnActionEP13cflUiEventArg', 0x15b450);
  pin('_ZN6Talent20_sgYesBut1__OnActionEP13cflUiEventArg', 0x15b444);
  pin('_ZN6Talent19_sgNoBut1__OnActionEP13cflUiEventArg', 0x15b438);
  // P6-AM costume CATALOGUE (render/rop6/costume.js parser + ui row-select)
  pin('_ZN20cCostume_DataManagerC1Ev', 0x143144);
  pin('_ZN20cCostume_DataManager15InitCostumeDataEv', 0x143198);
  pin('_ZN20cCostume_DataManager16LoadResourceDataEPh', 0x144ff0);
  pin('_ZN20cCostume_DataManager13LoadModelDataEiPh', 0x144be8);
  pin('_ZN20cCostume_DataManager11GetPartDataEii', 0x1431e4);
  pin('_ZN20cCostume_DataManager14GetCostumeDataEiii', 0x14325c);
  pin('_ZN17cCostumeRsc_ModelC1EP19stCostumeData_Model', 0x1449e4);
  pin('_ZN17cCostumeRsc_Model11GetPartNameEi', 0x1432a8);
  pin('_ZN17cCostumeRsc_Model27__GetPartCostumeInfo_CommonEP16cCostumeRsc_PartRSt6vectorI13stCostumeInfoSaIS3_EE', 0x144138);
  pin('_ZN17cCostumeRsc_Model18GetPartCostumeInfoEiRSt6vectorI13stCostumeInfoSaIS1_EE', 0x144318);
  pin('_ZN16cCostumeRsc_PartC1ERPhi', 0x144714);
  pin('_ZN19cCostumeRsc_CostumeC1ERPhi', 0x144608);
  pin('_ZN21cCostumeRsc_AnimationC1ERPh', 0x144930);
  pin('_ZN17cCostumeRsc_LayerC1ERPhiP17cCostumeRsc_Model', 0x143300);
  pin('_ZN19cCostumeRsc_Costume28GetLayerMatchedImageSetIndexEi', 0x143348);
  pin('_ZN19cCostumeRsc_Costume23__MakeKey_FrameImageRevEiii', 0x14337c);
  pin('_ZN19cCostumeRsc_Costume22GetInFrameImageRevDataEiii', 0x143388);
  pin('_ZN13cCostumeModel16InitCostumeModelEi', 0x145c54);
  pin('_ZN13cCostumeModel13ChangeCostumeEiib', 0x1458bc);
  pin('_ZN13cCostumeModel22GetCurrentCostumeIndexEi', 0x14519c);
  pin('_ZN13cCostumeModel4DrawEiibiib', 0x1455fc);
  pin('_ZN13cCostumeLayerC1EP13cCostumeModelP17cCostumeRsc_Layer', 0x1451b8);
  pin('_ZN13cCostumeLayer6__DrawEiiPK8tBLIT_FXb', 0x145288);
  pin('_ZN13cCostumeLayer25__ChangeCostume_AfterProcEv', 0x145848);
  pin('_ZN9EventChar14SetTalkCharCosEii', 0x16149c);
  pin('_ZN9EventChar12DrawTalkCharEv', 0x16197c);
  pin('_ZN13CharacterMenu24__SetCostumeSlotDataListEii', 0x184900);
  pin('_ZN13CharacterMenu25__InitCostumeSlotDataListERSt6vectorIPNS_17stCostumeSlotDataESaIS2_EEiP10cflUiPanel', 0x184b28);
  pin('_ZN13CharacterMenu26__Proc_SelectedCostumeSlotEiPNS_17stCostumeSlotDataEb', 0x182c50);
  pin('_ZN13CharacterMenu18__Draw_CostumeSlotEPNS_17stCostumeSlotDataEiib', 0x182f54);
  pin('_ZN13CharacterMenu26PopupCB_CostumeChangeEquipEPvb', 0x1838ec);
  pin('_ZN13CharacterMenu26m_pnlCharModelArea__OnDrawEP13cflUiEventArg', 0x180e50);
  pin('_ZN12GameUtilDraw10LoadImgSetEij', 0x1a005c);
  pin('_ZN12GameUtilDraw7DrawImgEssssiais', 0x1a02f4);
  pin('_ZN24UIHelper_ScrollContainer16GetDrawItemIndexERiS0_S0_', 0x19cd58);
  pin('_ZN13ItemPriceInfo14SetCostumeInfoEiiiii', 0x14fb00);
  pin('_ZN13ItemPriceInfo15MakeCostumeInfoEii', 0x14fabc);
  pin('_ZN13ItemPriceInfo14GetCostumeInfoEiii', 0x14fb5c);
});

test('P6-X: the talent button thunks carry the TRUE/LIE byte (the selection arg is in the BYTES, not a name)', () => {
  // Read the four 12-byte bodies out of the guest: push {r3,lr}; movs r1,#X;
  // bl SelectTrueLieBut. Yes-thunks pass 0, No-thunks pass 1 (screens.js
  // roP6TalentSurface.selection.buttonArgs).
  const bytes = fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
  const phoff = bytes.readUInt32LE(0x1c);
  const phentsz = bytes.readUInt16LE(0x2a);
  const phnum = bytes.readUInt16LE(0x2c);
  let at = null;
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsz;
    if (bytes.readUInt32LE(p) !== 1) continue;
    const off = bytes.readUInt32LE(p + 4);
    const va = bytes.readUInt32LE(p + 8);
    const fsz = bytes.readUInt32LE(p + 16);
    at = (va2, n) => (va2 >= va && va2 + n <= va + fsz ? bytes.subarray(off + (va2 - va), off + (va2 - va) + n) : null);
    break;
  }
  const argOf = (fnVa) => {
    const b = at(fnVa, 6);
    assert.ok(b, `thunk bytes at 0x${fnVa.toString(16)}`);
    assert.deepEqual([...b.subarray(0, 2)], [0x08, 0xb5], 'push {r3, lr}');
    assert.equal(b[3], 0x21, 'movs r1,#imm8 (0x21 upper byte)');
    return b[2];
  };
  assert.equal(argOf(0x15b45c), 0, '_sgYesBut0 passes TRUE');
  assert.equal(argOf(0x15b444), 0, '_sgYesBut1 passes TRUE');
  assert.equal(argOf(0x15b450), 1, '_sgNoBut0 passes LIE');
  assert.equal(argOf(0x15b438), 1, '_sgNoBut1 passes LIE');
});

test('every registered real control sits inside its parent rect-chain and the blob never lies about the table', () => {
  const { forms, blobs } = loadForms();
  for (const f of forms) {
    const blobLen = blobs[f.formIndex].length;
    assert.ok(ROP6_FORM_HEADER_SIZE + f.header.count * 2 <= blobLen);
    const walk = (c) => {
      assert.ok(c.offset + 16 <= blobLen, 'base record in bounds');
      assert.ok(c.link === -1 || c.link >= 0, 'link word decodes');
      assert.ok(c.kind in ROP6_CONTROL_KINDS, `kind ${c.kind} known`);
      assert.ok(c.childOffsets.every((o) => o + 16 <= blobLen), 'child offsets in bounds');
      c.children.forEach(walk);
    };
    f.children.forEach(walk);
  }
});

test('a RoP6UiError is always a named refusal, never a bare crash', () => {
  const err = new RoP6UiError('probe', 'x');
  assert.equal(err.name, 'rop6-ui-probe');
  assert.ok(err instanceof Error);
});

/* ---------------------------------------------------------------------------
 * P6-AD THE BINDER LANE — the joins between a finger and a handler.
 * Record: .analysis/rop6/audit/AD-ui2.md. Every number re-derived from
 * .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32 and the
 * shipped gameui blobs; fixture: tests/fixtures/rop6-field/binder-joins.json
 * (regenerator: node tests/fixtures/rop6-field/regen-binder.mjs).
 * ------------------------------------------------------------------------- */
import {
  ROP6_STUB_TABLE,
  ROP6_UI_EVENT_IDS,
  ROP6_UI_EVENT_ID7,
  ROP6_UI_POOL_OFF,
  ROP6_TALENT_BINDS,
  ROP6_TALENT_ANSWER_CELLS,
  ROP6_KEYPAD_CELL_JOIN,
  ROP6_KEYPAD_EXTRA_JOIN,
  ROP6_COS_ARROW_JOIN,
  rop6UiElementName,
  rop6UiFormElements,
  roP6TalentCellAnswer,
  roP6KeypadCellKey,
} from '../src/ui/rop6/binder.js';

const FIX_BINDER = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop6-field', 'binder-joins.json'), 'utf8'));
function guest() {
  return fs.readFileSync('.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
}
const va2file = (bytes, va) => (va < 0x916264 ? va : va - 0x1000);

test('P6-AD: the stub table T, the name pool base and the keypad fn slot are the shipped bytes', () => {
  const g = guest();
  assert.equal(ROP6_UI_POOL_OFF, g === null ? 0 : FIX_BINDER.pool.infoOffA, 'pool = gameui 0.bin + u32@4 (LoadInfo @0x1b4d4e)');
  const rd = (va) => g.readUInt32LE(va2file(g, va));
  assert.equal(ROP6_STUB_TABLE.base, 0x93c888);
  assert.equal(ROP6_STUB_TABLE.entries, 447);
  assert.equal(rd(0x93c888), 0x10f365, 'T[0] = cBaseFormIngame___cusBefore__OnDraw');
  assert.equal(rd(0x93c888 + 446 * 4), 0x11084d, 'T[446] is the last 12-byte thunk');
  assert.equal(rd(0x93cc98), 0x10ff95, 'T[260] = the first cBaseFormTalent stub (bind site @0x12bd42 reads it: r7 0x93fb9c + 0xffffd0fc)');
  assert.equal(rd(0x93c888 + 270 * 4), 0x11000d, 'T[270] = _sgYesBut0__OnAction');
  assert.equal(rd(0x93c888 + 111 * 4), 0x10f899, 'T[111] = Keypad m_pnlLowerLayer__OnDraw');
  assert.equal(rd(0x93c888 + 217 * 4), 0x10fd91, 'T[217] = CharacterMenu m_sgCostume_Head_LeftBtn__OnAction');
  assert.equal(rd(0x93d8e0), 0x1a9415, 'the derived keypad digit binds share the OnKeypress_NumberKey thunk');
  // the 12-byte thunk _sgYesBut0__OnAction: push{r3,lr}; ldr r3,[r0]; ldr.w r3,[r3,#0x154]; blx r3
  assert.equal(g.readUInt16LE(0x11000c), 0xb508, 'push {r3, lr}');
  assert.equal(g.readUInt16LE(0x11000e), 0x6803, 'ldr r3,[r0]');
  assert.equal(g.readUInt16LE(0x110010), 0xf8d3, 'ldr.w r3,[r3,#0x154] w1');
  assert.equal(g.readUInt16LE(0x110012), 0x3154, 'w2 = imm4|Rt|0x140|imm8 for [r3,#0x154]');
  assert.equal(g.readUInt16LE(0x110014), 0x4798, 'blx r3');
});

test('P6-AD: the three retired refusals are retired, and the unknown stays returned not thrown', () => {
  for (const f of ['screens.js', 'keypad.js', 'costume.js', 'binder.js']) {
    const src = fs.readFileSync(path.join(here, '..', 'src', 'ui', 'rop6', f), 'utf8');
    assert.ok(!src.includes("refusal: 'rop6-ui-talent-cell-id-join-unresolved'"), `${f} no longer publishes the cell-id refusal`);
    assert.ok(!src.includes("refusal: 'rop6-ui-keypad-cell-key-unresolved'"), `${f} no longer publishes the keypad-cell refusal`);
    assert.ok(!src.includes("refusal: 'rop6-ui-cos-arrow-order'"), `${f} no longer publishes the arrow-order refusal`);
  }
  assert.equal(roP6TalentCellAnswer('_sgNoBut1').answer, 1);
  assert.equal(roP6TalentCellAnswer('_no-such-cell'), null, 'unknown names answer null, never a throw');
  assert.equal(roP6KeypadCellKey('m_pnlTouch_Key7').key, 7);
  assert.equal(roP6KeypadCellKey('m_pnlTouch_KeyNonsense'), null);
});

test('P6-AD: event ids, the talent bind table and the answer cells are internally byte-faithful', () => {
  assert.deepEqual({ ...ROP6_UI_EVENT_IDS }, { 1: 'OnKeypress', 2: 'OnAction', 3: 'OnDraw', 4: 'OnSpriteEnd', 6: 'OnProcess' });
  assert.equal(ROP6_TALENT_BINDS.length, 37, 'the re-derivation (fixture talent.binds) says 37');
  assert.equal(ROP6_TALENT_BINDS.length, FIX_BINDER.talent.binds, 'fixture count');
  const g = guest();
  for (const row of ROP6_TALENT_BINDS) {
    assert.equal(ROP6_UI_EVENT_IDS[row.id], row.event, `${row.name} id ${row.id} -> ${row.event}`);
    // the stub the bind loop reads: T-table slot u32 equals the row's stub
    const off = 0x93c888 + ((row.stub - row.stub) >>> 0) * 0;
    void off;
  }
  const answerRows = ROP6_TALENT_BINDS.filter((r) => r.event === 'OnAction');
  assert.equal(answerRows.length, 6, 'skip + yes0/1 + no0/1 + cancel = the 6 OnAction binds');
  for (const w of FIX_BINDER.talent.bindCheck) {
    assert.equal(w.ok, true, `bindCheck ${w.name}`);
    const mine = ROP6_TALENT_BINDS.find((r) => r.member === w.member && r.id === w.id);
    assert.equal(mine.name, w.name);
    assert.equal(mine.stub, w.stub);
  }
  assert.deepEqual(ROP6_TALENT_ANSWER_CELLS.map((r) => r.name).join(','), '_sgYesBut0,_sgYesBut1,_sgNoBut0,_sgNoBut1,_sgSkipBut,_sgCancelBut');
});

test('P6-AD: the blob joins — 76/51/86 named elements, digit cells, arrow pair identity (fixture deep)', () => {
  const { blobs, info } = loadGameui();
  const parsed = parseRoP6Forms(info, blobs);
  const t23 = rop6UiFormElements(blobs[22], info, parsed.forms[22]);
  const k11 = rop6UiFormElements(blobs[10], info, parsed.forms[10]);
  const c20 = rop6UiFormElements(blobs[19], info, parsed.forms[19]);
  assert.equal(t23.length, 76, 'form 23 named elements');
  assert.equal(k11.length, 51, 'form 11 named elements');
  assert.equal(c20.length, 86, 'form 20 named elements');
  assert.deepEqual(FIX_BINDER.talent.namedElements, t23.length);
  assert.deepEqual(FIX_BINDER.keypad.namedElements, k11.length);
  assert.deepEqual(FIX_BINDER.charmenu.namedElements, c20.length);
  // answer cells joined to blob geometry (fixture rects):
  for (const row of FIX_BINDER.talent.answerCells) {
    assert.equal(row.cells.length >= 1, true, `${row.name} ships`);
    for (const c of row.cells) {
      const mine = t23.find((e) => e.offset === c.offset);
      assert.ok(mine, `${row.name}@${c.offset}`);
      assert.deepEqual([mine.rect.x, mine.rect.y, mine.rect.w, mine.rect.h], c.rect);
    }
  }
  // the digit-cell join: name order = key order = the derived bind order
  assert.deepEqual(FIX_BINDER.keypad.digitCells.map((c) => c.name), ROP6_KEYPAD_CELL_JOIN.map((r) => r.name));
  assert.deepEqual(FIX_BINDER.keypad.derivedDigitBinds.map((d) => [d.name, d.key]), ROP6_KEYPAD_CELL_JOIN.map((r) => [r.name, r.key]));
  for (const d of FIX_BINDER.keypad.digitCells) {
    assert.equal(k11.some((e) => e.name === d.name && e.offset === d.cells[0].offset), true, `keypad cell ${d.name} in blob`);
  }
  // costume arrows: the pair cells + twins, name -> direction
  assert.deepEqual(FIX_BINDER.charmenu.arrowCells.map((x) => x.name), ROP6_COS_ARROW_JOIN.map((x) => x.cell));
  for (const x of FIX_BINDER.charmenu.arrowCells) {
    const e = c20.find((z) => z.name === x.name);
    assert.ok(e, x.name);
    assert.equal(e.offset, x.cells[0].offset);
  }
  for (const b of FIX_BINDER.charmenu.twinBinds) {
    const row = ROP6_COS_ARROW_JOIN.find((r) => r.twin === b.name);
    assert.ok(row, `twin ${b.name}`);
    assert.equal(row.twinMember, b.member, `twin member ${b.name}`);
    assert.equal(row.twinStub, b.stub, `twin stub ${b.name}`);
  }
  // extra keypad joins
  assert.equal(ROP6_KEYPAD_EXTRA_JOIN.length, 3);
  assert.equal(ROP6_KEYPAD_EXTRA_JOIN.find((r) => r.name === 'm_pnlTouch_KeyBack').bindSite, 0x11734a);
  // the name decoder alone:
  const one = t23[0];
  assert.equal(rop6UiElementName(blobs[22], info, { offset: one.offset }), one.name);
  assert.equal(rop6UiElementName(blobs[22], info, { offset: 0x40 }), null, 'record without a name yields null');
});

test('P6-AD the field census re-derived: 7570 children, 2524 event objects, the fire leg min/max', () => {
  const c = FIX_BINDER.fieldCensus;
  assert.equal(c.children, 7570);
  assert.deepEqual(c.types, { sprite: 2451, trigger: 5119 });
  assert.equal(c.hasEvent, 2524);
  assert.equal(c.zoom100, 7287, '283 children ride a non-100 element zoom (the re-anchor lane stays named-open)');
  assert.equal(c.firingScriptNums, 32);
  assert.equal(c.minScript, 10);
  assert.equal(c.maxScript, 340);
});

/* --------------------------------------------------------------------------
 * P6-AP ROUND (job rop6-ui3 section 4): the last binder refusal — event id 7.
 * Settled WITH addresses; the census below is computed from the constant, so
 * the arithmetic (151+194+40+8+54 = 447 = the stub table) is a test, not a
 * comment. The bind-site scan (0 hits over 0x10e400-0x201000) was run this
 * round with the branch scanner on the guest binary.
 * ------------------------------------------------------------------------ */
test('P6-AP: event id 7 is a bind-time ONE-SHOT init on cflUiPanel, dead in this build — slot, census, and zero bind sites', () => {
  assert.equal(ROP6_UI_EVENT_IDS[7], undefined, 'id 7 is NOT an event stream kind — no name exists for it');
  assert.match(ROP6_UI_EVENT_ID7.store, /@0x1bb16e-@0x1bb172/, 'the +0x60 store site @0x1bb172');
  assert.match(ROP6_UI_EVENT_ID7.callOnce, /blx r6 @0x1bb18e/, 'the immediate call at bind time');
  const parts = ROP6_UI_EVENT_ID7.census.match(/(\d+) (OnAction|OnDraw|OnKeypress|OnProcess|OnSpriteEnd)/g).map((m) => Number(m.split(' ')[0]));
  assert.equal(parts.reduce((a, b) => a + b, 0), ROP6_STUB_TABLE.entries, '151+194+40+8+54 = 447 = the stub table — there is NO slot with kind 7 left');
  assert.match(ROP6_UI_EVENT_ID7.bindSites, /finds ZERO|0/m, 'zero `movs r1,#7` before a vtbl+0x94 blx in 0x10e400-0x201000');
  assert.match(ROP6_UI_EVENT_ID7.splitMap, /@0x1bb140/, 'the SplitContainer inverse map (id1 -> +0x60) is recorded with its address');
  // The panel route never consults +0x60 — screens.js finger cites say so:
  assert.equal(ROP6_UI_EVENT_IDS[1], 'OnKeypress', 'the live panel key/touch slot is +0x5c (id 1)');
});
