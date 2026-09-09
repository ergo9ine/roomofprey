/** Pack-5 render proofs: sprite records, blit rules, link FX, text layout.
 *
 * Owns ONLY this file + tests/fixtures/rop5-render/. Reads (never writes):
 * staged sprite sets under public/assets5/ (pins in fixtures/pins.json).
 * Never opens/views an image: evidence is record fields, draw plans and
 * mock-ctx call logs only.
 *
 * Addresses: see .analysis/rop5/audit/E-render.md (every rule pinned).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RoP5SpriteError,
  applyRoP5DataBlend,
  applyRoP5LinkFx,
  cloneRoP5Fx,
  describeRoP5Cut,
  describeRoP5Frame,
  describeRoP5IndexWithActionID,
  describeRoP5NextCut,
  freshRoP5Anim,
  freshRoP5Fx,
  paintRoP5Frame,
  parseRoP5Link,
  parseRoP5SpriteSet,
  resolveRoP5CutLink,
  resolveRoP5FrameLink,
  resolveRoP5PartLink,
} from '../src/render/rop5/sprite.js';
import {
  alignRoP5X,
  alignRoP5Y,
  clampRoP5Src,
  clipTestRoP5,
  describeRoP5Blit,
  describeRoP5Tile,
  flipRoP5Pivot,
  freshRoP5ClipState,
  intersectRoP5Box,
  paintRoP5Blit,
  popRoP5Clip,
  pushRoP5Clip,
  scaleRoP5Size,
  setRoP5ViewBox,
} from '../src/render/rop5/draw.js';
import {
  advanceRoP5,
  fontSizeRoP5,
  layoutRoP5Text,
  lineHeightRoP5,
  linePitchRoP5,
  nextLenRoP5,
  paintRoP5Text,
  utf8RoP5Step,
  wrapRoP5Bytes,
} from '../src/render/rop5/text.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PINS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-render', 'pins.json'), 'utf8'));

// ---------------------------------------------------------------------------
// synthetic blob builder (28-B header + links + frames + datas + areas)
// ---------------------------------------------------------------------------

function buildSet({ links, frames, datas, areas, setNo, imageSetNo }) {
  const out = [];
  const u32 = (v) => out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  const u16 = (v) => out.push(v & 0xff, (v >>> 8) & 0xff);
  u32(setNo); u32(imageSetNo); u32(0); u16(512); u16(293); u16(0);
  u16(frames.length); u16(datas.length); u16(areas.length); u32(links.length);
  for (const l of links) {
    out.push(l.flags, l.amount, l.scaleX & 0xff, (l.scaleX >>> 8) & 0xff,
      l.scaleY & 0xff, (l.scaleY >>> 8) & 0xff, l.rot & 0xff, (l.rot >>> 8) & 0xff,
      l.selector, l.rgb[0], l.rgb[1], l.rgb[2]);
  }
  for (const f of frames) {
    u32(f.parts.length); u32(f.linkIdx);
    for (const p of f.parts) {
      u32(((p.flip & 3) << 16) | (p.image & 0xffff));
      u16(p.dx & 0xffff); u16(p.dy & 0xffff);
      const lv = p.link < 0 ? 0x100000000 + p.link : p.link;
      u32(lv);
    }
  }
  for (const d of datas) {
    out.push(d.cuts.length, d.u1, d.u2 & 0xff, (d.u2 >>> 8) & 0xff,
      d.actionId & 0xff, (d.actionId >>> 8) & 0xff, d.extA, d.extB);
    for (const c of d.cuts) {
      u32(c.frame); u16(c.dx & 0xffff); u16(c.dy & 0xffff);
      out.push(c.duration, c.u9, c.u10, c.u11);
      const lv = c.link < 0 ? 0x100000000 + c.link : c.link;
      u32(lv);
    }
    for (let e = 0; e < d.extA + d.extB; e += 1) out.push(0, 0, 0, 0, 0, 0, 0, 0);
  }
  for (const a of areas) for (const b of a) out.push(b);
  return Uint8Array.from(out);
}

const L0 = { flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] };

test('sprite: synthetic set parses with exact EOF', () => {
  const bytes = buildSet({
    setNo: 7, imageSetNo: 9,
    links: [L0, { flags: 0x03, amount: 50, scaleX: 120, scaleY: 110, rot: 30, selector: 6, rgb: [1, 2, 3] }],
    frames: [{ linkIdx: 0, parts: [{ image: 5, flip: 1, dx: -3, dy: 4, link: 1 }] }],
    datas: [{ u1: 0, u2: 2, actionId: 0xffff, extA: 0, extB: 0, cuts: [{ frame: 0, dx: 10, dy: 20, duration: 2, u9: 255, u10: 255, u11: 255, link: 0 }] }],
    areas: [[1, 2, 3, 4, 5, 6, 7, 8]],
  });
  const s = parseRoP5SpriteSet(bytes, 7);
  assert.equal(s.header.setNo, 7);
  assert.equal(s.header.imageSetNo, 9);
  assert.equal(s.links.length, 2);
  assert.deepEqual([s.links[1].flags, s.links[1].scaleX, s.links[1].rot], [3, 120, 30]);
  assert.equal(s.frames[0].parts[0].flip, 1);
  assert.equal(s.frames[0].parts[0].dx, -3);
  assert.equal(s.spriteDatas[0].actionId, 0xffff);
  assert.equal(s.spriteDatas[0].cuts[0].duration, 2);
  assert.equal(s.areas.length, 1);
  assert.equal(s.next, bytes.length);
});

test('sprite: trailing bytes throw; allowTrailing tolerates (969 shape)', () => {
  const bytes = buildSet({
    setNo: 1, imageSetNo: 1, links: [L0], frames: [], datas: [], areas: [],
  });
  const bad = Uint8Array.from([...bytes, 9, 9, 9]);
  assert.throws(() => parseRoP5SpriteSet(bad, 1), /trailing/);
  const s = parseRoP5SpriteSet(bad, 1, { allowTrailing: true });
  assert.equal(s.next, bytes.length);
});

test('sprite: link bit7 refused; cut/part/frame ref edges', () => {
  const raw = Uint8Array.from([0x80, 100, 100, 0, 100, 0, 0, 0, 0, 0, 0, 0]);
  assert.throws(() => parseRoP5Link(raw, 1, 0, 0), /bit7/);
  const links = [{ index: 0, flags: 0 }, { index: 1, flags: 1 }];
  assert.equal(resolveRoP5CutLink(links, 0, 1), null);
  assert.equal(resolveRoP5CutLink(links, 99, 1), null); // engine NULLs OOB
  assert.throws(() => resolveRoP5CutLink(links, -1, 1), /refusing/);
  assert.throws(() => resolveRoP5PartLink(links, 99, 1), /refusing/);
  assert.throws(() => resolveRoP5PartLink(links, -2, 1), /refusing/);
  assert.equal(resolveRoP5PartLink(links, 0, 1), null);
  assert.equal(resolveRoP5FrameLink(links, 0, 1), null); // bit0 clear gate
  assert.equal(resolveRoP5FrameLink(links, 1, 1).index, 1);
  assert.throws(() => resolveRoP5FrameLink(links, 5, 1), /refusing/);
});

test('sprite: shipped census pins hold', () => {
  const dir = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png');
  const files = fs.readdirSync(dir).filter((f) => /^1_\d+\.bin$/.test(f));
  assert.equal(files.length, PINS.setsTotal);
  let ok = 0; let failed = 0;
  const t = { links: 0, frames: 0, parts: 0, datas: 0, cuts: 0, areas: 0, maxLinkCount: 0 };
  const sel = new Map(); const flip = new Map(); let flagsZero = 0;
  const paths = { plain: 0, plain100skip: 0, vertexNoop: 0, vertexCrash: 0, alpha567: 0, fontCrash: 0, sel910: 0, selOob: 0 };
  let h0eq = 0; let link0n = 0; let link0bit0 = 0; let linkOob = 0; let refEq = 0;
  let cutMin = Infinity; let cutMax = 0; let partMin = Infinity; let partMax = 0;
  let frameMin = Infinity; let frameMax = 0; let amt100 = 0;
  for (const f of files) {
    const set = parseInt(f.slice(2), 10);
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
    let s;
    try {
      s = parseRoP5SpriteSet(bytes, set);
      ok += 1;
    } catch (e) {
      failed += 1;
      assert.ok(e instanceof RoP5SpriteError);
      continue;
    }
    if (s.header.setNo === set) h0eq += 1;
    if (s.header.linkCount > t.maxLinkCount) t.maxLinkCount = s.header.linkCount;
    if (s.links.length > 0) {
      link0n += 1;
      if ((s.links[0].flags & 1) !== 0) link0bit0 += 1;
    }
    for (const l of s.links) {
      t.links += 1;
      sel.set(l.selector, (sel.get(l.selector) || 0) + 1);
      if (l.flags === 0) flagsZero += 1;
      if (l.amount === 100) amt100 += 1;
      if ((l.flags & 0x10) === 0) {
        if (l.amount !== 100) paths.plain += 1; else paths.plain100skip += 1;
      } else if (l.selector <= 4) {
        if ((l.flags & 0x20) !== 0) paths.vertexCrash += 1; else paths.vertexNoop += 1;
      } else if (l.selector <= 7) paths.alpha567 += 1;
      else if (l.selector === 8) paths.fontCrash += 1;
      else if (l.selector <= 10) paths.sel910 += 1;
      else paths.selOob += 1;
    }
    for (const fr of s.frames) {
      t.frames += 1;
      frameMin = Math.min(frameMin, fr.linkIdx); frameMax = Math.max(frameMax, fr.linkIdx);
      if (fr.linkIdx > s.header.linkCount) linkOob += 1;
      if (fr.linkIdx === s.header.linkCount && fr.linkIdx > 0) refEq += 1;
      for (const p of fr.parts) {
        t.parts += 1;
        flip.set(p.flip, (flip.get(p.flip) || 0) + 1);
        partMin = Math.min(partMin, p.link); partMax = Math.max(partMax, p.link);
        if (p.link > s.header.linkCount) linkOob += 1;
        if (p.link === s.header.linkCount && p.link > 0) refEq += 1;
      }
    }
    for (const d of s.spriteDatas) {
      t.datas += 1;
      for (const c of d.cuts) {
        t.cuts += 1;
        cutMin = Math.min(cutMin, c.link); cutMax = Math.max(cutMax, c.link);
        if (c.link > s.header.linkCount) linkOob += 1;
        if (c.link === s.header.linkCount && c.link > 0) refEq += 1;
      }
    }
    t.areas += s.areas.length;
  }
  assert.equal(ok, PINS.setsOk);
  assert.equal(failed, PINS.setsFailed);
  assert.deepEqual(t, { links: PINS.census.links, frames: PINS.census.frames, parts: PINS.census.parts, datas: PINS.census.datas, cuts: PINS.cuts, areas: PINS.areas, maxLinkCount: PINS.census.maxLinkCount });
  assert.deepEqual([...sel.entries()].sort((a, b) => a[0] - b[0]), PINS.census.sel);
  assert.deepEqual([...flip.entries()].sort((a, b) => a[0] - b[0]), PINS.flip);
  assert.equal(flagsZero, PINS.flagsZero);
  assert.deepEqual(paths, PINS.paths);
  assert.equal(h0eq, PINS.h0eq);
  assert.equal(link0n, PINS.link0n);
  assert.equal(link0bit0, PINS.link0bit0);
  assert.equal(linkOob, PINS.census.linkOob);
  assert.equal(refEq, PINS.census.refEqCount);
  assert.equal(cutMin, PINS.census.cutLinkMin);
  assert.equal(cutMax, PINS.census.cutLinkMax);
  assert.equal(partMin, PINS.census.partLinkMin);
  assert.equal(partMax, PINS.census.partLinkMax);
  assert.equal(frameMin, PINS.census.frameLinkMin);
  assert.equal(frameMax, PINS.census.frameLinkMax);
  assert.equal(amt100, PINS.census.amount100);
});

test('sprite: set 969 anomaly pin (engine-ignores-trailing)', () => {
  const p = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_969.bin');
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, PINS.set969.len);
  assert.throws(() => parseRoP5SpriteSet(bytes, 969), /trailing/);
  const s = parseRoP5SpriteSet(bytes, 969, { allowTrailing: true });
  assert.equal(s.next, PINS.set969.walkEnd);
  assert.equal(s.header.frameCount, PINS.set969.frameCount);
  assert.equal(s.header.dataCount, PINS.set969.dataCount);
  assert.equal(s.header.areaCount, PINS.set969.areaCount);
  assert.equal(s.header.linkCount, PINS.set969.linkCount);
});

// ---------------------------------------------------------------- link FX ---

function link(o) {
  return { index: 0, at: 0, flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0], ...o };
}

test('linkfx: scale set + compounding + tags', () => {
  let r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x03, scaleX: 200, scaleY: 150 }), false);
  assert.equal(r.fx.scaleX, 200);
  assert.equal(r.fx.scaleY, 150);
  assert.equal(r.fx.transforms[0].tag, 0x100);
  r = applyRoP5LinkFx(r.fx, link({ flags: 0x03, scaleX: 150, scaleY: 101 }), false);
  assert.equal(r.fx.scaleX, 300); // trunc(200*150/100)
  assert.equal(r.fx.scaleY, 151); // trunc(150*101/100)
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x43, scaleX: 120, scaleY: 120 }), false);
  assert.equal(r.fx.transforms[0].tag, 0x101);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x03, scaleX: 0xff9c, scaleY: 100 }), false);
  assert.equal(r.fx.scaleX, -100); // s16
});

test('linkfx: rotate tags + flip negation + dead tag', () => {
  let r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x04, rot: 30 }), false);
  assert.deepEqual(r.fx.transforms, [{ kind: 'rotate', tag: 0x04000000, deg: 30 }]);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x0c, rot: 30 }), true);
  assert.deepEqual(r.fx.transforms, [{ kind: 'rotate', tag: 0x04000002, deg: -30 }]);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x44, rot: -45 }), false);
  assert.deepEqual(r.fx.transforms, []);
  assert.deepEqual(r.notes, ['rotate:dead-tag']);
});

test('linkfx: blend switch + no-blend amount', () => {
  for (const sel of [0, 1, 2, 3, 4]) {
    const r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: sel, amount: 50 }), false);
    assert.deepEqual(r.fx, freshRoP5Fx()); // inert: no scalar touched
    assert.deepEqual(r.notes, [`vertex:${sel}:inert`]);
  }
  assert.throws(() => applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x30, selector: 0 }), false), /faults/);
  for (const sel of [5, 6, 7]) {
    const r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: sel, amount: 99 }), false);
    assert.equal(r.fx.alpha, sel); // amount ignored
  }
  assert.throws(() => applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 8 }), false), /sel 8/);
  assert.throws(() => applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 9 }), false), /unproven/);
  const noop = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 11 }), false);
  assert.deepEqual(noop.fx, freshRoP5Fx());
  const p = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x01, amount: 50 }), false);
  assert.equal(p.fx.plain, 50);
  const p100 = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x01, amount: 100 }), false);
  assert.deepEqual(p100.fx, freshRoP5Fx());
});

test('linkfx: data blend inert / gate skip', () => {
  const a = applyRoP5DataBlend(freshRoP5Fx(), 0x04); // bits 1 -> mode 0x1000
  assert.deepEqual(a.fx, freshRoP5Fx());
  assert.deepEqual(a.notes, ['dataBlend:1000:inert']);
  const gated = applyRoP5DataBlend({ ...freshRoP5Fx(), flags: 0x10 }, 0x04);
  assert.deepEqual(gated.notes, ['dataBlend:skip']);
  const oob = applyRoP5DataBlend(freshRoP5Fx(), 0x00); // bits-1 = -1
  assert.deepEqual(oob.notes, ['dataBlend:skip']);
});

// ------------------------------------------------------------- action/anim ---

test('sprite: action-id scan first-match/-1 with s16', () => {
  const datas = [{ actionId: 0xffff }, { actionId: 3 }, { actionId: 3 }];
  assert.equal(describeRoP5IndexWithActionID(datas, -1), 0);
  assert.equal(describeRoP5IndexWithActionID(datas, 3), 1);
  assert.equal(describeRoP5IndexWithActionID(datas, 4), -1);
});

test('sprite: NextCut stay/advance/wrap + dur 0 + fx timer', () => {
  const data = { cutCount: 2, cuts: [{ duration: 1 }, { duration: 0 }] };
  let st = freshRoP5Anim(0);
  let r = describeRoP5NextCut(data, st); // tick 1 <= 1: stay
  assert.equal(r.ended, false);
  assert.equal(r.state.cutIdx, 0);
  r = describeRoP5NextCut(data, r.state); // tick 2 > 1: advance
  assert.equal(r.advanced, true);
  assert.equal(r.state.cutIdx, 1);
  assert.equal(r.state.tick, 0);
  r = describeRoP5NextCut(data, r.state); // dur 0: tick 1 > 0: wrap+end
  assert.equal(r.wrapped, true);
  assert.equal(r.ended, true);
  assert.equal(r.state.cutIdx, 0);
  assert.equal(r.state.endFlag, 1);
  const missing = describeRoP5NextCut(null, st);
  assert.equal(missing.ended, true);
  const armed = { ...freshRoP5Anim(0), fxArmed: 1, fxLimit: 2, fxTick: 1 };
  const t1 = describeRoP5NextCut(data, armed);
  assert.equal(t1.fxCleared, true);
  assert.equal(t1.state.fxTick, 0);
});

// -------------------------------------------------------------- cut / frame ---

function cutFixture() {
  return parseRoP5SpriteSet(buildSet({
    setNo: 3, imageSetNo: 3,
    links: [L0,
      { flags: 0x03, amount: 100, scaleX: 200, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] },
      { flags: 0x11, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 6, rgb: [0, 0, 0] }],
    frames: [{ linkIdx: 2, parts: [
      { image: 0, flip: 0, dx: 1, dy: 2, link: 1 },
      { image: 9, flip: 3, dx: 0, dy: 0, link: 0 },
    ] }],
    datas: [{ u1: 0, u2: 0, actionId: 5, extA: 0, extB: 0,
      cuts: [{ frame: 0, dx: 10, dy: 20, duration: 1, u9: 0, u10: 0, u11: 0, link: 0 }] }],
    areas: [],
  }), 3);
}

test('sprite: describeCut early-outs, toggle, push, origin', () => {
  const parsed = cutFixture();
  const cut = parsed.spriteDatas[0].cuts[0];
  assert.equal(describeRoP5Cut(parsed, null, cut, {}), null);
  assert.equal(describeRoP5Cut(parsed, { x: 0, y: 0 }, cut, { setEnabled: false }), null);
  assert.equal(describeRoP5Cut(parsed, { x: 0, y: 0 }, { ...cut, frame: 9 }, {}), null);
  const r = describeRoP5Cut(parsed, { x: 100, y: 200 }, cut, { flipArg: 1 });
  assert.deepEqual(r.origin, { x: 110, y: 220 });
  assert.equal(r.fx.flags & 0x4, 0x4); // toggled on
  assert.equal(r.pushMatrix, true); // flipX bit in push mask
  assert.equal(r.flipXbit, 1);
  const r2 = describeRoP5Cut(parsed, { x: 0, y: 0 }, cut, {});
  assert.equal(r2.pushMatrix, false);
  assert.equal(r2.fx.flags, 0);
});

test('sprite: describeFrame fx order, links, NULL skip, dst math', () => {
  const parsed = cutFixture();
  const cut = describeRoP5Cut(parsed, { x: 100, y: 200 }, parsed.spriteDatas[0].cuts[0], {});
  const images = new Map([[0, { w: 40, h: 30 }], [9, null]]);
  const plan = describeRoP5Frame(parsed, cut.frameIdx, {
    mode: 'fx', pt: cut.origin, extra: cut.cutExtra, fx: cut.fx, flipXbit: 0, images,
  });
  assert.equal(plan.frameLink, 2); // bit0 set: applied
  assert.deepEqual(plan.frameNotes, ['alpha:6']);
  assert.equal(plan.parts.length, 1); // image 9 NULL skipped
  const p = plan.parts[0];
  assert.deepEqual([p.x, p.y], [110 + 10 + 1, 220 + 20 + 2]); // pt+cut+part
  assert.equal(p.fx.scaleX, 200); // part link 1 (frame link 2 has no scale)
  assert.equal(p.fx.alpha, 6); // inherited from frame link
  assert.deepEqual(p.notes, ['scale:100']);
  const normal = describeRoP5Frame(parsed, 0, { mode: 'normal', pt: { x: 0, y: 0 }, images });
  assert.equal(normal.frameLink, null);
  assert.equal(normal.parts[0].fx.alpha, 100); // links ignored
});

test('sprite: paint frame executes in order with alpha + flip', () => {
  const calls = [];
  const ctx = {
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    rotate(a) { calls.push(['r', a]); },
    drawImage(d, ...a) { calls.push(['draw', d, ...a]); },
  };
  const fx = freshRoP5Fx();
  const plan = { parts: [
    { image: 0, imgW: 10, imgH: 6, x: 5, y: 7, flip: 1, fx, notes: [] },
    { image: 1, imgW: 4, imgH: 4, x: 0, y: 0, flip: 0, fx: { ...cloneRoP5Fx(fx), alpha: 50 }, notes: [] },
  ] };
  const assets = { image: (i) => (i === 0 ? 'D0' : null) };
  assert.equal(paintRoP5Frame(ctx, plan, assets), 1);
  assert.deepEqual(calls[0], 'save');
  assert.deepEqual(calls[1], ['t', 10, 10]); // centre (5+5, 7+3)
  assert.deepEqual(calls[2], ['s', -1, 1]);
  assert.deepEqual(calls[3], ['t', -10, -10]);
  assert.deepEqual(calls[4], ['draw', 'D0', 5, 7, 10, 6]);
  assert.deepEqual(calls[5], 'restore');
  assert.equal(ctx.globalAlpha, 1);
});

test('sprite: paint applies ordered transforms about tag pivots', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    rotate(a) { calls.push(['r', a]); }, drawImage() {},
  };
  const fx = { ...freshRoP5Fx(), transforms: [
    { kind: 'scale', tag: 0x101, sx: 200, sy: 50 },
    { kind: 'rotate', tag: 0x04000000, deg: 90 },
  ] };
  const plan = { parts: [{ image: 0, imgW: 10, imgH: 10, x: 4, y: 6, flip: 0, fx, notes: [] }] };
  paintRoP5Frame(ctx, plan, { image: () => 'D' });
  assert.deepEqual(calls, [
    ['t', 4, 6], ['s', 2, 0.5], ['t', -4, -6], // 0x101: rect corner
    ['t', 4, 6], ['r', Math.PI / 2], ['t', -4, -6], // 0x4000000: origin
  ]);
});

// ------------------------------------------------------------------ draw ---

test('draw: align branches incl. arithmetic shift', () => {
  assert.equal(alignRoP5X(0, 100, 30), 100);
  assert.equal(alignRoP5X(0x02, 100, 30), 85);
  assert.equal(alignRoP5X(0x02, 100, 31), 85); // 31>>1 = 15
  assert.equal(alignRoP5X(0x04, 100, 30), 70);
  assert.equal(alignRoP5X(0x06, 100, 30), 70); // right wins over centre
  assert.equal(alignRoP5Y(0, 50, 10), 50);
  assert.equal(alignRoP5Y(0x10, 50, 10), 45);
  assert.equal(alignRoP5Y(0x20, 50, 10), 40);
});

test('draw: scaled size truncates toward zero', () => {
  assert.equal(scaleRoP5Size(30, 0x100, 150), 45);
  assert.equal(scaleRoP5Size(30, 0, 150), 30);
  assert.equal(scaleRoP5Size(31, 0x100, 101), 31); // 31.31 -> 31
  assert.equal(scaleRoP5Size(-31, 0x100, 101), -31); // idiv trunc
});

test('draw: viewBox + clip stack semantics', () => {
  let st = freshRoP5ClipState();
  st = setRoP5ViewBox(st, { x: 10, y: 20, w: 0, h: 5 });
  assert.equal(st.viewBox, null); // w<=0 ignored
  st = setRoP5ViewBox(st, { x: 10, y: 20, w: 7, h: 8 });
  assert.deepEqual(st.viewBox, { x: 10, y: 20, w: 7, h: 8 });
  st = pushRoP5Clip(st, { x: 0, y: 0, w: 100, h: 100 });
  st = pushRoP5Clip(st, { x: 50, y: 50, w: 100, h: 100 });
  assert.equal(clipTestRoP5(st, { x: 60, y: 60, w: 10, h: 10 }), true);
  assert.equal(clipTestRoP5(st, { x: 0, y: 0, w: 10, h: 10 }), false);
  assert.deepEqual(intersectRoP5Box({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), { x: 5, y: 5, w: 5, h: 5 });
  st = popRoP5Clip(st);
  assert.equal(clipTestRoP5(st, { x: 0, y: 0, w: 10, h: 10 }), true);
  assert.equal(clipTestRoP5({ ...st, disabled: true }, { x: 999, y: 999, w: 1, h: 1 }), true);
});

test('draw: flip pivot is the dst centre', () => {
  assert.deepEqual(flipRoP5Pivot(10, 20, 31, 41), { x: 25.5, y: 40.5 });
});

test('draw: src clamp incl. atlas + empty skip', () => {
  assert.deepEqual(clampRoP5Src(100, 80, 10, 10, 20, 20, 5, 6, null),
    { sx: 10, sy: 10, sw: 20, sh: 20, dx: 5, dy: 6 });
  assert.deepEqual(clampRoP5Src(100, 80, -5, -5, 20, 20, 5, 6, null),
    { sx: 0, sy: 0, sw: 15, sh: 15, dx: 10, dy: 11 });
  assert.equal(clampRoP5Src(100, 80, 200, 200, 10, 10, 0, 0, null), null);
  assert.deepEqual(clampRoP5Src(100, 80, 0, 0, 100, 80, 0, 0, { x: 10, y: 10, w: 20, h: 20 }),
    { sx: 10, sy: 10, sw: 20, sh: 20, dx: 10, dy: 10 });
});

test('draw: tiling steps and box clip', () => {
  const tiles = describeRoP5Tile({ x: 0, y: 0, w: 25, h: 10 }, 10, 10, { x: 2, y: 0 });
  assert.deepEqual(tiles.map((t) => [t.dx, t.sw]), [[0, 10], [8, 10], [16, 9], [24, 1]]);
  assert.deepEqual(describeRoP5Tile({ x: 0, y: 0, w: 5, h: 5 }, 10, 10, { x: 10, y: 0 }), []);
});

test('draw: describeBlit scaled+aligned+flipped+clipped', () => {
  const fx = { ...freshRoP5Fx(), flags: 0x104, scaleX: 200, scaleY: 50, alpha: 80 };
  const r = describeRoP5Blit({ imgW: 100, imgH: 100, sx: 0, sy: 0, sw: 30, sh: 40, dx: 100, dy: 50, flip: 0, fx, align: 0x02 });
  assert.equal(r.skipped, null);
  assert.deepEqual([r.draw.dw, r.draw.dh], [60, 20]);
  assert.equal(r.draw.dx, 100 - 30); // centre: base-(w>>1)
  assert.equal(r.draw.flipX, true); // FX bit2
  assert.deepEqual(r.draw.pivot, { x: r.draw.dx + 30, y: r.draw.dy + 10 });
  assert.equal(r.draw.alpha, 80);
  assert.deepEqual(r.draw.blend, [0x302, 0x303]);
  const pm = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 0, dy: 0, flip: 0, fx: null, premultiplied: true });
  assert.deepEqual(pm.draw.blend, [1, 0x303]);
  const st = pushRoP5Clip(freshRoP5ClipState(), { x: 0, y: 0, w: 5, h: 5 });
  const clipped = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 50, dy: 50, flip: 0, fx: null, clip: st });
  assert.equal(clipped.skipped, 'clip');
  const empty = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 50, sy: 50, sw: 5, sh: 5, dx: 0, dy: 0, flip: 0, fx: null });
  assert.equal(empty.skipped, 'src-empty');
});

test('draw: paintBlit maps blend to source-over + alpha', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    drawImage(...a) { calls.push(['draw', ...a]); },
  };
  const r = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 3, dy: 4, flip: 3, fx: null });
  assert.equal(paintRoP5Blit(ctx, r, 'D'), 1);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  assert.equal(ctx.globalAlpha, 1);
  assert.deepEqual(calls[0], ['t', 8, 9]);
  assert.equal(paintRoP5Blit(ctx, { draw: null, skipped: 'clip' }, 'D'), 0);
});

// ------------------------------------------------------------------ text ---

const WS = { 65: 8, 66: 9 }; // stub advance table by lead byte
function stubMeasure(bytes, pos, len) {
  if (len === 3) return 14; // CJK unit
  return WS[bytes[pos]] || 8;
}

test('text: utf8 step has no 2-byte case', () => {
  assert.equal(utf8RoP5Step(Uint8Array.from([0x41]), 0), 1);
  assert.equal(utf8RoP5Step(Uint8Array.from([0xea]), 0), 3);
  assert.equal(utf8RoP5Step(Uint8Array.from([0xc3]), 0), 1); // 2-byte lead: 1
  assert.equal(utf8RoP5Step(Uint8Array.from([0x80]), 0), 1); // trail: 1
});

test('text: wrap carry/exact-fit/maxLines/end', () => {
  const bytes = Uint8Array.from([65, 65, 66]); // 8+8+9
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 16, 9, stubMeasure), { bytes: 3, lines: 1 }); // 8+8=16 exact
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 15, 9, stubMeasure), { bytes: 3, lines: 2 }); // 16>15, 17>15
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 2, 100, 9, stubMeasure), { bytes: 2, lines: 0 });
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 8, 1, stubMeasure), { bytes: 1, lines: 1 }); // maxLines stops
  const wb = Uint8Array.from([0xea, 0xb0, 0xb1, 0x41]); // 14 + 8
  assert.deepEqual(wrapRoP5Bytes(wb, 0, 4, 20, 9, stubMeasure), { bytes: 4, lines: 1 }); // 14+8=22>20 carry, char consumed
});

test('text: nextLen quirk (1-byte steps cost 3 after wide)', () => {
  const ascii = Uint8Array.from([65, 65, 65]);
  assert.equal(nextLenRoP5(ascii, 0, 3, 9), 3); // pure ascii: 1/byte, no count
  const mixed = Uint8Array.from([0xea, 0xb0, 0xb1, 65, 65]);
  assert.equal(nextLenRoP5(mixed, 0, 5, 2), 6); // wide(3) + ascii-as-3, count 2
  assert.equal(nextLenRoP5(mixed, 0, 5, 1), 3); // stops after the wide char
});

test('text: advance adds 1+letterSpace, wraps past max', () => {
  assert.deepEqual(advanceRoP5({ x: 10, maxX: 100 }, 8, 2), { x: 21, wrapped: false });
  assert.deepEqual(advanceRoP5({ x: 95, maxX: 100 }, 8, 0), { x: 0, wrapped: true });
});

test('text: line height formula + pitch + default size', () => {
  assert.equal(lineHeightRoP5(14, 2, 0), 0);
  assert.equal(lineHeightRoP5(14, 2, 1), 14);
  assert.equal(lineHeightRoP5(14, 2, 3), 46); // 14*3 + 2*2
  assert.equal(linePitchRoP5(14, 2), 16);
  assert.equal(fontSizeRoP5(0), 14);
  assert.equal(fontSizeRoP5(20), 20);
});

test('text: layout splits newlines, wraps, aligns, pitches', () => {
  const bytes = Uint8Array.from([65, 65, 0x0a, 66]); // "AA\nB"
  const font = { height: 14, lineHeight: 2, letterSpace: 1 };
  const plan = layoutRoP5Text(bytes, 100, 50, 0x02, font, stubMeasure);
  assert.equal(plan.lines.length, 2);
  assert.equal(plan.totalH, 30); // 14*2 + 2
  assert.equal(plan.lines[0].y, 50);
  assert.equal(plan.lines[1].y, 66);
  assert.equal(plan.lines[0].x, 100 - 8); // w=16 centre
  assert.equal(plan.lines[0].advW, 16 + 1 + 1); // +1+ls per char, no trailer
  const wrapped = layoutRoP5Text(Uint8Array.from([65, 65, 65]), 0, 0, 0, font, stubMeasure, 16, 9);
  assert.equal(wrapped.lines.length, 2); // 8+8 exact, then 8
  assert.equal(wrapped.lines[1].len, 1);
});

test('text: paint emits font/alpha/stroke/fill per line', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    fillText(s, x, y) { calls.push(['fill', s, x, y]); },
    strokeText(s, x, y) { calls.push(['stroke', s, x, y]); },
  };
  const bytes = Buffer.from('A가', 'utf8');
  const plan = layoutRoP5Text(bytes, 10, 20, 0, { height: 14, lineHeight: 0, letterSpace: 0 }, stubMeasure);
  const n = paintRoP5Text(ctx, plan, { family: 'Nanum', size: 0, fill: '#fff', stroke: '#000', alpha: 50, boldStrength: 105 });
  assert.equal(n, 1);
  assert.equal(ctx.font, 'bold 14px Nanum');
  assert.equal(ctx.globalAlpha, 0.5);
  assert.equal(ctx.textBaseline, 'top');
  assert.deepEqual(calls, [['stroke', 'A가', 10, 20], ['fill', 'A가', 10, 20]]);
  const n2 = paintRoP5Text(ctx, plan, { family: 'N', fill: '#fff', stroke: null });
  assert.equal(n2, 1);
  assert.equal(ctx.font, '14px N'); // 100 -> no bold
});
