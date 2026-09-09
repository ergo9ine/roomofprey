/**
 * RoP4 QTE presentation — wired over the existing headless model.
 *
 * Covers: staged def-2180 bytes + manifest extra (+ the 36-range census
 * intact), the def census (96 actions, relImages [0], SEQ table exact,
 * maxSeq pins), the win/lose card records 0x55/0x56 (children, extents,
 * extras), entry-0-only + sub range + the measured scale-identity scope,
 * the anchor at 400x240 and 800x480 from live disp words, phases + the four
 * layer ops per model state (all kinds), shake states/ranges/determinism,
 * fail-closed arms, paint (blank 0, live + card counts, independent recount,
 * L4 buffer-exact, the ONE host hook), input (decoder, acceptance, taps,
 * window, one-shot, timeout), and the headless driver path unchanged.
 * Ground: .analysis/rop4/spec-content/qte-build.md §1 (native decode).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const DISP_400 = { origX: 0, origY: 0, scaleX: 400, scaleY: 240 };
const DISP_800 = { origX: 0, origY: 0, scaleX: 800, scaleY: 480 };
const qs = (over = {}) => ({
  xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 1, loseEvt: 2, flag: false, active: true, ...over,
});

async function loadAssets() {
  const Q = await import('../src/render/rop4/qte.js');
  const { parseRoP4SpriteDef } = await import('../src/render/rop4/spritedef.js');
  const defDoc = JSON.parse(readFileSync('public/assets4/defs/df2180_0.json', 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(defDoc.payloadB64, 'base64')));
  const pixels = JSON.parse(readFileSync('public/assets4/images/df2174_0.json', 'utf8'));
  return { Q, def, pixels };
}

// mock 2d ctx over a plain Uint8ClampedArray with call counters: this static
// test never touches a real canvas, so the getImageData below is fixture data.
function makeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const calls = { get: 0, put: 0 };
  return {
    calls,
    data,
    getImageData: (x, y, ww, hh) => {
      calls.get += 1;
      assert.equal(x, 0);
      assert.equal(y, 0);
      assert.equal(ww, w);
      assert.equal(hh, h);
      return { data: data.slice(), width: ww, height: hh };
    },
    putImageData: (img) => {
      calls.put += 1;
      data.set(img.data);
    },
  };
}

/** Independent recount of the disciplined predicate (alpha > 127 AND r+g+b > 30). */
function recountPainted(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

test('rop4 qte-wired: staged def 2180 bytes + manifest extra, 36-range intact', () => {
  const manifest = JSON.parse(readFileSync('.analysis/rop4/assets/manifest.json', 'utf8'));
  const rec = manifest.records.find((r) => r.name === 'df2180_0');
  assert.equal(rec.size, 74898, 'analysis record size');
  assert.equal(rec.sha256, '0d36df93b84b2c22966a178d617b6e49cc86741451ba3e161e20131f6541c7f1');
  const doc = JSON.parse(readFileSync('public/assets4/defs/df2180_0.json', 'utf8'));
  const raw = Buffer.from(doc.payloadB64, 'base64');
  assert.equal(raw.length, 74898, 'staged raw bytes');
  assert.equal(createHash('sha256').update(raw).digest('hex'), rec.sha256, 'staged bytes == record bytes');
  assert.deepEqual(doc.record, { index: 1312, hash: 'e956d4c9', size: 74898, sha256: rec.sha256 });
  const staged = JSON.parse(readFileSync('public/assets4/defs/manifest.json', 'utf8'));
  assert.equal(staged.count, 36, 'range census count unmoved');
  assert.equal(staged.totalRawBytes, 107809, 'range census bytes unmoved');
  assert.equal(staged.exactEof, '36/36', 'range census exact-EOF unmoved');
  assert.equal(staged.records.length, 36, 'range census records unmoved');
  assert.deepEqual(staged.extra.ids, [2180], 'extra ids');
  assert.equal(staged.extra.count, 1, 'extra count');
  assert.equal(staged.extra.totalRawBytes, 74898, 'extra bytes');
  assert.equal(staged.extra.exactEof, '1/1', 'extra exact-EOF');
  assert.equal(staged.extra.records[0].actionCount, 96, 'extra actionCount');
  const img = JSON.parse(readFileSync('public/assets4/images/df2174_0.json', 'utf8'));
  assert.equal(img.children.length, 33, 'container df2174_0 children (pre-staged, untouched)');
});

test('rop4 qte-wired: def 2180 census + SEQ table exact + maxSeq pins', async () => {
  const { Q, def } = await loadAssets();
  assert.equal(def.actionCount, 96, '96 actions cover 0x55/0x56');
  assert.deepEqual([...def.relImages], [0], 'relImages [0] -> container 2174 (n=1 merger)');
  assert.equal(def.exactEof, true, 'exact-EOF');
  assert.equal(Q.ROP4_QTE_SEQ_COUNTS.length, 96, 'SEQ table length');
  for (let a = 0; a < 96; a += 1) {
    assert.equal(Q.ROP4_QTE_SEQ_COUNTS[a], def.actions[a].subs[0].seqs.length, `SEQ[${a}] == staged sub-0 count`);
  }
  const max = (a) => Q.ROP4_QTE_SEQ_COUNTS[a] - 1;
  assert.deepEqual(
    [max(0), max(0x12), max(0x13), max(0x45), max(0x55), max(0x56)],
    [4, 16, 19, 34, 14, 12],
    'timing maxSeq (windup 5, attack 17/20, synchro 35, cards 15/13)',
  );
  assert.deepEqual(
    [max(0x57), max(0x58), max(0x59), max(0x5a), max(0x5b), max(0x14), max(0x44), max(0x5c), max(0x5f)],
    [4, 31, 3, 34, 2, 37, 34, 0, 0],
    'prompt/gauge/plate maxSeq',
  );
  assert.deepEqual(
    [max(0x02), max(0x0b), max(0x18), max(0x25), max(0x36), max(0x43), max(0x46), max(0x53)],
    [4, 4, 15, 15, 2, 2, 34, 34],
    'keypad-prompt maxSeq (native-dead arms, decoded)',
  );
  assert.equal(Q.ROP4_QTE_WINDUP_TICKS, 15, 'windup 5x3');
  assert.equal(Q.ROP4_QTE_SYNCHRO_TICKS, 34, 'synchro 34 flat');
  assert.equal(Q.qteTimeoutTick(0, 1), 89, 'tap timeout 15+37*2');
  assert.equal(Q.qteTimeoutTick(0, 0), 52, 'tap timeout aux 0: 15+37');
  assert.equal(Q.qteTimeoutTick(3, 9), 34, 'synchro timeout ignores aux');
  assert.equal(Q.qteKindGroup(7), 3, 'kind group');
  assert.throws(() => Q.qteKindGroup(8), /0\.\.7/, 'kind gate (jump cmp #7 @0xc507c)');
});

test('rop4 qte-wired: cards 0x55/0x56 are def-2180 actions (children, extents, extras)', async () => {
  const { Q, def } = await loadAssets();
  assert.deepEqual({ ...Q.ROP4_QTE_CARD }, { win: 0x55, lose: 0x56 }, 'card actions ([+0x5e] := 0x55/0x56 @0xc4ec8/cc)');
  const win = def.actions[0x55].subs[0].seqs[0].frames.filter((f) => !f.blank);
  assert.deepEqual(
    win.map((f) => [f.sub, f.extentX, f.extentY]),
    [[3, -17, 0], [3, 16, 0], [5, -14, 1], [5, 14, 1]],
    'win entry face: subs + s16 extents (@0xd2818 @0xca02c/3c)',
  );
  assert.deepEqual(
    win.map((f) => [...f.extra]),
    [[100, 100, 0, 80, 16], [100, 100, 0, 80, 17], [100, 100, 0, 100, 16], [100, 100, 0, 100, 17]],
    'win entry face extras carried verbatim (scale 100/100 — shown exactly)',
  );
  const lose = def.actions[0x56].subs[0].seqs[0].frames.filter((f) => !f.blank);
  assert.deepEqual(
    lose.map((f) => [f.sub, f.extentX, f.extentY]),
    [[3, -17, 0], [3, 16, 0], [4, -14, 0], [4, 13, 0]],
    'lose entry face: subs + extents',
  );
  assert.ok(lose.every((f) => f.extra[0] === 100 && f.extra[1] === 100), 'lose entry face scale-100');
  assert.deepEqual([def.actions[0x55].subs[0].seqs.length, def.actions[0x56].subs[0].seqs.length], [15, 13]);
});

test('rop4 qte-wired: entry-0-only + sub range + scale-identity scope (measured)', async () => {
  const { def } = await loadAssets();
  let total = 0;
  let blank = 0;
  let childViolations = 0;
  let maxSub = -1;
  for (const a of def.actions) {
    for (const s of a.subs) {
      for (const q of s.seqs) {
        for (const f of q.frames) {
          total += 1;
          if (f.blank) {
            blank += 1;
            continue;
          }
          if (f.child !== 0) childViolations += 1;
          if (f.sub > maxSub) maxSub = f.sub;
        }
      }
    }
  }
  assert.equal(total, 7022, 'def frame census');
  assert.equal(blank, 788, '0x7f blanks (skipped @0xc9ffc)');
  assert.equal(childViolations, 0, 'every frame entry 0 (actionByte & 0x1f @0xca00c)');
  assert.equal(maxSub, 32, 'max staged-child sub < 33 (@0x9ad80 gate never skips on real data)');
  // Scale-identity scope: [total non-blank, scale-100/100] per shown action
  // (sub 0). Non-identity frames paint unscaled-opaque (NAMED); move-back
  // means: a transform follow-up moves these pairs deliberately.
  const SCALE_IDENTITY = new Map([
    [0x00, [32, 24]], [0x01, [8, 8]], [0x12, [136, 136]], [0x13, [160, 160]],
    [0x14, [684, 684]], [0x15, [576, 576]], [0x16, [576, 576]], [0x17, [486, 486]],
    [0x35, [4, 2]], [0x44, [70, 70]], [0x45, [52, 22]], [0x54, [24, 2]],
    [0x55, [60, 24]], [0x56, [56, 28]], [0x57, [12, 8]], [0x58, [64, 64]],
    [0x59, [14, 4]], [0x5a, [86, 64]], [0x5b, [6, 6]],
    [0x5c, [1, 1]], [0x5d, [1, 1]], [0x5e, [1, 1]], [0x5f, [1, 1]],
  ]);
  for (const [a, [wantTotal, wantIdent]] of SCALE_IDENTITY) {
    let tot = 0;
    let ident = 0;
    for (const q of def.actions[a].subs[0].seqs) {
      for (const f of q.frames) {
        if (f.blank) continue;
        tot += 1;
        if (f.extra[0] === 100 && f.extra[1] === 100) ident += 1;
      }
    }
    assert.deepEqual([tot, ident], [wantTotal, wantIdent], `action 0x${a.toString(16)} scale scope`);
  }
});

test('rop4 qte-wired: anchor math at 400x240 and 800x480 (live words, never baked)', async () => {
  const { Q } = await loadAssets();
  const at = (x, y, disp) => Q.qteAnchor4({ x, y, ...disp });
  assert.deepEqual({ ...at(30, 40, DISP_400) }, { x: 120, y: 96 }, 'scene-53 gauntlet case at 400x240');
  assert.deepEqual({ ...at(30, 40, DISP_800) }, { x: 240, y: 192 }, 'same case at 800x480 (no baked dims)');
  assert.deepEqual(
    { ...at(30, 40, { origX: 10, origY: 20, scaleX: 400, scaleY: 240 }) },
    { x: 130, y: 116 },
    'nonzero origin adds (@0xc5614/18)',
  );
  assert.deepEqual({ ...at(-10, 40, DISP_400) }, { x: -40, y: 96 }, 'negative pct truncates toward zero');
  assert.deepEqual({ ...at(1, 1, DISP_400) }, { x: 4, y: 2 }, 'trunc, not round (399/400/100)');
  assert.deepEqual({ ...at(1, 1, { origX: 0, origY: 0, scaleX: 399, scaleY: 239 }) }, { x: 3, y: 2 });
  const a = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 0 });
  const b = Q.buildRoP4QtePlan({ w: 800, h: 480, disp: DISP_800, qteState: qs(), frame: 0 });
  assert.deepEqual({ ...a.anchor }, { x: 120, y: 96 }, 'plan anchor 400x240');
  assert.deepEqual({ ...b.anchor }, { x: 240, y: 192 }, 'plan anchor 800x480');
  assert.notDeepEqual({ ...a.anchor }, { ...b.anchor }, 'same model, different live words');
  assert.deepEqual({ ...a.layers[0] }, { ...a.layers[0], x: 120, y: 96 }, 'layer base = anchor (no shake, kind 0)');
});

test('rop4 qte-wired: phases + four layers per model state (all kinds)', async () => {
  const { Q } = await loadAssets();
  const layers = (kind, aux, frame, over = {}) => {
    const p = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ kind, aux, ...over }), frame });
    return { phase: p.phase, verdict: p.verdict, card: p.card ? p.card.action : null, layers: p.layers.map((l) => (l.on ? `${l.action.toString(16)}/${l.seq}` : 'off')) };
  };
  // Tap kind 0, aux 1 (L = 2): windup [0,15), attack [15,89), timeout 89.
  assert.deepEqual(layers(0, 1, 0), { phase: 0, verdict: null, card: null, layers: ['0/0', 'off', '57/0', '5c/0'] });
  assert.deepEqual(layers(0, 1, 13).layers, ['0/0', 'off', '57/0', '5c/0'], 'windup wrap (raw 5 > 4 -> 0 @0xc9f9c)');
  assert.deepEqual(layers(0, 1, 15), { phase: 1, verdict: null, card: null, layers: ['12/0', 'off', '57/4', '5c/0'] });
  assert.deepEqual(layers(0, 1, 16).layers, ['12/1', 'off', '57/4', '5c/0'], 'tap L3 static max (SEQ[0x57]-1 @0xc4e70)');
  assert.deepEqual(layers(0, 1, 48).layers[0], '12/0', '0x12 last loop wraps (raw 17 > 16)');
  assert.deepEqual(layers(0, 1, 49).layers[0], '13/0', '0x12->0x13 flip at 17L (n=34)');
  assert.deepEqual(layers(0, 1, 88).layers[0], '13/0', '0x13 last loop wraps');
  assert.deepEqual(layers(0, 1, 89), { phase: 2, verdict: 'lose', card: 0x56, layers: ['56/0', 'off', 'off', 'off'] });
  // Synchro kind 7: no windup, 34-tick window, L = frame.
  assert.deepEqual(layers(7, 1, 5), { phase: 1, verdict: null, card: null, layers: ['45/5', '44/0', '5a/5', '5f/0'] });
  assert.deepEqual(layers(7, 1, 33).layers[0], '45/33', 'raw 33 < max 34 — no wrap in-window');
  assert.deepEqual(layers(7, 1, 34).verdict, 'lose', 'synchro timeout at 34 (@0xc546c)');
  assert.deepEqual(layers(3, 5, 0).layers, ['45/0', '44/0', '5a/0', '5f/0'], 'synchro starts in phase 1 (@0xc56f8)');
  // Mash kind 5, hold kind 2, tap kind 4 (L2 arms + gauge base).
  assert.deepEqual(layers(5, 1, 50).layers, ['13/1', '14/0', '59/3', '5d/0']);
  assert.deepEqual(layers(4, 1, 20).layers, ['12/3', 'off', '57/4', '5c/0'], 'tap kinds never show L2');
  assert.deepEqual(layers(1, 1, 10), { phase: 0, verdict: null, card: null, layers: ['0/4', '1/0', '57/4', '5d/0'] });
  assert.deepEqual(layers(2, 1, 20).layers, ['12/3', '14/0', '58/8', '5e/0']);
  assert.deepEqual(layers(6, 1, 89).verdict, 'lose', 'hold timeout 15+37L');
  // Verdict paths: flag -> win card, expired -> lose card (VM DIFF), combo never shows.
  const win = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ flag: true }), frame: 20 });
  assert.deepEqual({ ...win.card }, { action: 0x55, seq: 0, verdict: 'win', via: 'flag' });
  assert.deepEqual(win.layers.map((l) => (l.on ? l.action : -1)), [0x55, -1, -1, -1], 'ph2: L1 card, rest off');
  const lose = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ expired: true }), frame: 3 });
  assert.deepEqual({ ...lose.card }, { action: 0x56, seq: 0, verdict: 'lose', via: 'expired' });
  assert.equal(win.combo, null, 'combo needs pressCount (NAMED)');
  assert.equal(layers(0, 1, 16).card, null, 'no card while live');
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ flag: true, expired: true }), frame: 0 }),
    /mutually exclusive/,
    'flag+expired contradicts [+0x6e] (one byte @0xc49d0)',
  );
});

test('rop4 qte-wired: shake states, ranges, determinism', async () => {
  const { Q } = await loadAssets();
  const shk = (kind, frame, over = {}) => {
    const p = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs({ kind, ...over }), frame });
    return p.shake;
  };
  for (const kind of [0, 1, 2, 3]) {
    for (const frame of [0, 5, 15, 16, 50, 88]) {
      assert.deepEqual({ ...shk(kind, frame) }, { x: 0, y: 0, lo: 0, hi: 0 }, `kind ${kind} F${frame}: never shakes`);
    }
  }
  assert.deepEqual({ ...shk(4, 10) }, { x: 0, y: 0, lo: 0, hi: 0 }, 'kind 4 windup: no shake (phase gate @0xc4aa0)');
  assert.deepEqual({ ...shk(6, 89) }, { x: 0, y: 0, lo: 0, hi: 0 }, 'phase 2: no shake');
  const s41 = shk(4, 20);
  assert.deepEqual([s41.lo, s41.hi], [-1, 1], '0x12 arm range (@0xc4cc8-@0xc4cd0)');
  assert.ok(s41.x >= -1 && s41.x <= 1 && s41.y >= -1 && s41.y <= 1, '0x12 values in range');
  const s52 = shk(5, 50);
  assert.deepEqual([s52.lo, s52.hi], [-4, 4], '0x13 arm range (@0xc4cd4-@0xc4ce4)');
  assert.ok(s52.x >= -4 && s52.x <= 4 && s52.y >= -4 && s52.y <= 4, '0x13 values in range');
  const s7 = shk(7, 5);
  assert.deepEqual([s7.lo, s7.hi], [-1, 1], 'kind 7 unconditional arm (@0xc4cc0)');
  assert.deepEqual({ ...shk(4, 20) }, { ...s41 }, 'deterministic per frame (labeled hash)');
  const seen = new Set();
  for (let f = 15; f < 89; f += 1) {
    const s = shk(5, f);
    assert.ok(s.x >= -4 && s.x <= 4 && s.y >= -4 && s.y <= 4, `F${f} in range`);
    seen.add(`${s.x},${s.y}`);
  }
  assert.ok(seen.size > 4, `hash varies over the sweep (${seen.size} distinct)`);
});

test('rop4 qte-wired: resolve frames + tap region (entry-0, sub select, inclusive AABB)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const assets = { def, pixels };
  const plan = (over = {}, frame = 0) => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame });
  const region = (p) => Q.qteTapRegion(Q.resolveRoP4QteLayers(p, assets));
  const winup = Q.resolveRoP4QteLayers(plan({}, 0), assets);
  assert.deepEqual(
    winup.map((l) => [l.layer, l.action, l.seq, l.frames.length]),
    [[0, 0x00, 0, 0], [2, 0x57, 0, 0], [3, 0x5c, 0, 1]],
    'windup F0: only the kind plate has pixels (L1/L2 sequences all-blank @0xc9ffc)',
  );
  assert.deepEqual(
    winup[2].frames.map((f) => [f.sub, f.x, f.y, f.w, f.h]),
    [[25, 121, 147, 29, 10]],
    'plate frame = anchor + s16 extents (30*400/100, 40*240/100; @0xca02c/3c)',
  );
  const atk = Q.resolveRoP4QteLayers(plan({}, 20), assets);
  assert.deepEqual(atk.map((l) => [l.layer, l.action, l.frames.length]), [[0, 0x12, 8], [2, 0x57, 2], [3, 0x5c, 1]], 'attack F20: L1+L3+L4');
  assert.equal(atk.reduce((n, l) => n + l.skippedBlank, 0), 2, '0x7f blanks skipped (@0xc9ffc)');
  assert.ok(atk.every((l) => l.skippedOob === 0), 'maxSub 32 < 33 -> no OOB skip on real data');
  const r = region(plan({}, 20));
  assert.deepEqual({ ...r }, { x: 85, y: 61, w: 85, h: 96 }, 'region = inclusive union of resolved blits');
  assert.equal(Q.qteRegionContains(r, 85, 61), true, 'near edge inclusive');
  assert.equal(Q.qteRegionContains(r, 85 + r.w, 61 + r.h), true, 'FAR edge inclusive (@0x97e38-44/@0x97e64-70)');
  assert.equal(Q.qteRegionContains(r, 85 + r.w + 1, 61), false, 'one past the far edge excluded');
  assert.equal(Q.qteRegionContains(null, 0, 0), false, 'no region -> false');
  const cardRegion = region(plan({ flag: true }, 20));
  assert.deepEqual(
    { ...cardRegion },
    { x: 103, y: 96, w: 66, h: 67 },
    'win-card entry face resolves subs 3/5 (@0x55)',
  );
});

test('rop4 qte-wired: paint (blank 0, per-blit counts, independent recount, L4 buffer-exact)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const assets = { def, pixels };
  const emptyPlan = Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: null, frame: 0 });
  const blankCtx = makeCtx(400, 240);
  assert.deepEqual({ ...Q.paintRoP4Qte(blankCtx, emptyPlan, assets) }, { painted: 0, blits: 0, skippedBlank: 0, skippedOob: 0, via: 'no-qte' }, 'no object -> no draw');
  assert.deepEqual(blankCtx.calls, { get: 0, put: 0 }, 'empty plan never touches the ctx (native draw never called)');
  const paintedAt = (over, frame) => {
    const ctx = makeCtx(400, 240);
    const s = Q.paintRoP4Qte(ctx, Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame }), assets);
    return { s, ctx };
  };
  const windup = paintedAt({}, 0);
  assert.deepEqual(windup.s, { painted: 130, blits: 1, skippedBlank: 12, skippedOob: 0, via: 'windup' }, 'windup F0');
  assert.equal(windup.ctx.calls.get, 1, 'one getImageData');
  assert.equal(windup.ctx.calls.put, 1, 'one putImageData');
  assert.equal(recountPainted(windup.ctx.data, 400 * 240), 130, 'L4 buffer-exact (single blit, no overlap)');
  let minX = 400;
  let minY = 240;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      const o = (y * 400 + x) * 4;
      if (windup.ctx.data[o + 3] > 127 && (windup.ctx.data[o] + windup.ctx.data[o + 1] + windup.ctx.data[o + 2]) > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // [tick-fix] audit H9: the QTE plate pixels land in the CENTRED box (anchor - half cell, @0xca17c/@0x6835c/@0x68368; was the raw top-left [121,147,149,156])
  assert.deepEqual([minX, minY, maxX, maxY], [107, 142, 135, 151], 'plate pixels land in the centred box (no over-paint)');
  const atk = paintedAt({}, 20);
  assert.deepEqual(atk.s, { painted: 4918, blits: 11, skippedBlank: 2, skippedOob: 0, via: 'attack' }, 'attack F20: three layers');
  const atkRecount = recountPainted(atk.ctx.data, 400 * 240);
  assert.ok(atkRecount > 0 && atkRecount <= atk.s.painted, `independent recount ${atkRecount} <= per-blit painted ${atk.s.painted} (overlap aggregated)`);
  const syn = paintedAt({ kind: 7 }, 5);
  assert.deepEqual(syn.s, { painted: 2235, blits: 5, skippedBlank: 6, skippedOob: 0, via: 'synchro-window' }, 'synchro F5: L1 blank, L2/L3/L4 show');
  const win = paintedAt({ flag: true }, 20);
  assert.deepEqual(win.s, { painted: 1782, blits: 4, skippedBlank: 2, skippedOob: 0, via: 'flag' }, 'win card 0x55 entry face (4 frames)');
  const timeout = paintedAt({}, 300);
  assert.deepEqual(timeout.s, { painted: 1852, blits: 4, skippedBlank: 4, skippedOob: 0, via: 'timeout' }, 'timeout lose card 0x56');
  // ONE host hook: build + paint, same summary as paintRoP4Qte alone.
  const hook = Q.paintRoP4QtePostRender(makeCtx(400, 240), { w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }, assets);
  assert.deepEqual({ ...hook.summary }, { ...atk.s }, 'paintRoP4QtePostRender == build + paint');
  assert.equal(hook.plan.via, 'attack', 'hook carries the plan');
  // Fail-closed: live QTE without live words / without assets.
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: null, qteState: qs(), frame: 0 }),
    /live disp words required/,
    'no disp -> throw (never a baked anchor)',
  );
  assert.throws(
    () => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: { origX: 0, origY: 0, scaleX: 400 }, qteState: qs(), frame: 0 }),
    /scale Y/,
    'missing scaleY word -> throw',
  );
  assert.throws(() => Q.paintRoP4Qte(makeCtx(400, 240), Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }), { def, pixels: { children: [] } }), /33 children/, 'wrong container -> throw');
  assert.throws(() => Q.paintRoP4Qte({}, Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(), frame: 20 }), assets), /getImageData/, 'non-canvas ctx -> throw');
});

test('rop4 qte-wired: input (decoder, acceptance, taps, window, one-shot, timeout)', async () => {
  const { Q, def, pixels } = await loadAssets();
  const U = await import('../src/ui/rop4/qte.js');
  const { QteSession } = await import('../src/game/rop4/minigame-host.js');
  const assets = { def, pixels };
  const plan = (over = {}, frame = 20) => Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: qs(over), frame });
  const resolved = (p) => Q.resolveRoP4QteLayers(p, assets);
  const mount = () => {
    const session = new QteSession();
    session.start({ xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 27, loseEvt: 5 });
    return session;
  };
  const resolve = (s) => (bool) => { s.flag = bool; return s.finish(); };
  // UM_getKeyValue @0xd28cc + isPressRightKey @0xc49ec, exactly.
  assert.equal(U.qteKeyValue(0), 0, 'key <= 1 -> 0 (@0xd28cc-d4)');
  assert.equal(U.qteKeyValue(1), 0);
  assert.equal(U.qteKeyValue(128), 7, 'numerals are bitmasks 2^7..(@0xc4a54-74)');
  assert.equal(U.qteKeyValue(1024), 10);
  assert.equal(U.qteNumeralTarget(128), 0, 'decoder - 7 (target 0)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 128), true, 'numeral target match');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 256), false, 'wrong numeral');
  assert.equal(U.qteAcceptsKey({ targetKey: 10 }, 8), true, 'UP -> 10 (@0xc4a14)');
  assert.equal(U.qteAcceptsKey({ targetKey: 11 }, 2), true, 'DOWN -> 11 (@0xc4a28)');
  assert.equal(U.qteAcceptsKey({ targetKey: 12 }, 4), true, 'LEFT -> 12 (@0xc4a34)');
  assert.equal(U.qteAcceptsKey({ targetKey: 13 }, 1), true, 'RIGHT -> 13 (@0xc4a40)');
  assert.equal(U.qteAcceptsKey({ targetKey: 10 }, 1), false, 'RIGHT is not UP');
  assert.equal(U.qteAcceptsKey({ targetKey: null }, 8), false, 'keypad without targetKey fails closed (VM DIFF)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 0x10), true, 'touch 0x10 accepted unconditionally (@0xc4a00)');
  assert.equal(U.qteAcceptsKey({ targetKey: 0 }, 0x40000), false, '0x40000 ignored (@0xc5068)');
  assert.equal(U.qteTimedOut({ kind: 0, aux: 1, frame: 88 }), false, 'before timeout');
  assert.equal(U.qteTimedOut({ kind: 0, aux: 1, frame: 89 }), true, 'tap timeout 15+37*2 (@0xc5334-50)');
  assert.equal(U.qteTimedOut({ kind: 3, aux: 9, frame: 34 }), true, 'synchro timeout 34 ignores aux (@0xc546c)');
  // Tap acceptance through the region + window, routing into the ONE latch.
  const session = mount();
  const driver = Q.mountQteDriver(session, resolve(session));
  const atkPlan = plan();
  const atkResolved = resolved(atkPlan);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(session), plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver }).accepted, true, 'tap in the drawn bounds accepted');
  assert.equal(session.flag, true, 'tap latched via the SAME model cell');
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(session), plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver }).reason, 'already-latched', 're-press refused (synchro one-shot analogue)');
  assert.deepEqual({ ...driver.commit() }.win, true, 'committed WIN from the tapped latch');
  assert.equal(session.dispatches[0].event, 27, 'win routes to da (@0xc49d8)');
  assert.throws(() => driver.commit(), /exactly once/, 'verdict commits once');
  // Outside region / wrong window / no driver never verdict.
  const s2 = mount();
  const d2 = Q.mountQteDriver(s2, resolve(s2));
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: atkPlan, resolved: atkResolved, x: 10, y: 10, driver: d2 }).reason, 'outside-region', 'outside the drawn bounds refused (@0x97e24)');
  assert.equal(s2.flag, false, 'no latch from a refused tap');
  const windupPlan = plan({}, 0);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: windupPlan, resolved: resolved(windupPlan), x: 130, y: 150, driver: d2 }).reason, 'window-not-open', 'tap kind before phase 1 refused (@0xc50a8)');
  const closedPlan = plan({}, 300);
  assert.equal(U.acceptRoP4QteTap({ qteState: Q.describeQte(s2), plan: closedPlan, resolved: resolved(closedPlan), x: 100, y: 100, driver: d2 }).reason, 'window-closed', 'phase 2 refused');
  assert.equal(U.acceptRoP4QteTap({ qteState: { active: false, finish() {} }, plan: atkPlan, resolved: atkResolved, x: 100, y: 100, driver: d2 }).reason, 'no-qte', 'inactive model');
  // Key acceptance: only the banked targetKey verdicts; routes the same latch.
  const s3 = mount();
  const d3 = Q.mountQteDriver(s3, resolve(s3));
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 8, targetKey: null, driver: d3 }).reason, 'no-target-key', 'keypad without targetKey fails closed');
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 256, targetKey: 0, driver: d3 }).reason, 'wrong-key', 'wrong numeral');
  assert.equal(U.acceptRoP4QteKey({ qteState: Q.describeQte(s3), plan: atkPlan, key: 128, targetKey: 0, driver: d3 }).accepted, true, 'right numeral routes into the latch');
  assert.equal(s3.flag, true, 'key path latched the model');
  // Timeout path: expire + commit -> LOSE to db, no model mutation by the paint.
  const s4 = mount();
  const d4 = Q.mountQteDriver(s4, resolve(s4));
  assert.equal(s4.active, true);
  Q.paintRoP4Qte(makeCtx(400, 240), Q.buildRoP4QtePlan({ w: 400, h: 240, disp: DISP_400, qteState: Q.describeQte(s4), frame: 300 }), assets);
  assert.equal(s4.flag, false, 'the paint READS the model and never decides');
  assert.equal(U.qteTimedOut({ kind: s4.kind, aux: s4.aux, frame: 300 }), true);
  d4.expire();
  assert.equal(d4.commit().win, false, 'timeout commits LOSE');
  assert.equal(s4.dispatches[0].event, 5, 'lose routes to db (@0xc49dc)');
});

test('rop4 qte-wired: headless resolveQte path unchanged (one verdict, no double-finish)', async () => {
  const Q = await import('../src/render/rop4/qte.js');
  const { QteSession } = await import('../src/game/rop4/minigame-host.js');
  const start = () => {
    const s = new QteSession();
    s.start({ xPct: 30, yPct: 40, kind: 0, aux: 1, winEvt: 27, loseEvt: 5 });
    return s;
  };
  // The presentation driver used by src/ui/rop4/qte.js commits the SAME cell
  // the headless resolveQte samples; finish() latches exactly once.
  const winSession = start();
  const winCtl = Q.mountQteDriver(winSession, (bool) => {
    winSession.flag = bool;
    return winSession.finish();
  });
  winCtl.tap();
  const winOut = winCtl.commit();
  assert.equal(winOut.win, true);
  assert.equal(winOut.out.event, 27, 'da on tap (@0xc49d8)');
  assert.equal(winSession.resolveCount, 1, 'finish latched once');
  assert.equal(winSession.active, false, 'FreeQTE drains the slot');
  assert.equal(winSession.finish(), null, 'second finish is a no-op (one-shot latch)');
  assert.equal(winSession.dispatches.length, 1);
  const loseSession = start();
  const loseCtl = Q.mountQteDriver(loseSession, (bool) => {
    loseSession.flag = bool;
    return loseSession.finish();
  });
  loseCtl.expire();
  const loseOut = loseCtl.commit();
  assert.equal(loseOut.win, false);
  assert.equal(loseOut.out.event, 5, 'db on timeout (@0xc49dc)');
  assert.equal(loseSession.resolveCount, 1);
  assert.deepEqual(
    [Q.describeQte(winSession).kind, Q.describeQte(winSession).xPct, Q.describeQte(winSession).yPct],
    [0, 30, 40],
    'describe() stays a live read (op38 operands untouched)',
  );
});

// P4-C07 (qte-002, B-S00 / B-S02 hand-offs): the VM side of the clock arms that meet a live QTE and of the verdict.
// Native (unicorn on the shipped banks, B-S03 design §1.5): the QTE leg's DrawTimer (sb = 0, EventMgr::PostRender @0x8a748)
// has no QTE sub-arm on the zero path, so TimerGameOver @0x921d8 turns the clock off and CheckAndDoEvent(-1, 3) queues event
// 3 behind the live latch-38 park (TickMovie case 38 @0x8715c holds while [ev+0xba] != 0); the verdict (EventMgr::Process:
// TimerPause(1) @0x8ad7c, FreeQTE @0x8ad84, CheckAndDoEvent @0x8ad98) appends da / db and releases the park: event 3 runs
// first (scene 151). Markers: event 3 = op36(3), da = op36(8), db = op36(9).
async function c07Session(id, chunk0, extra = {}) {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  const chunks = [];
  for (let i = 0; i < 12; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: chunk0 };
  chunks[3] = { id: 3, hex: '2403' };
  chunks[8] = { id: 8, hex: '2408' };
  chunks[9] = { id: 9, hex: '2409' };
  for (const [k, v] of Object.entries(extra)) chunks[Number(k)] = { id: Number(k), hex: v };
  const session = new RoP4GameSession({
    maps: [{
      id, imageId: 0, doors: [], functions: { count: 12, chunks },
      conditions: { count: 12, chunks: Array.from({ length: 12 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
      strings: { count: 0, entries: [] },
    }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}
const QTE38 = '263c3204010809'; // op38: x 60, y 50, kind 4, aux 1, da 8, db 9
const qteMarkers = (fx) => fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]);

test('rop4 qte-wired P4-C07 (qte-002): a zero expiry during a live QTE turns the clock off and queues event 3 behind the QTE; the verdict runs event 3, then db', async () => {
  const s = await c07Session(770, '2c3c0000' + QTE38); // op44(60 s, show 0) + op38
  assert.equal(s.wait, 'qte');
  s.tick(10000); // the QTE runs the chapter clock (QTE::proc's TimerPause(0) @0xc55ac)
  const mark = s.effects.length;
  s.tick(70000); // remaining 0: DrawTimer(sb = 0) @0x8a748 -> the zero arm -> TimerGameOver @0x921d8
  const t = s.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, s.timerShow4], [0, 0, 0], 'TimerOff @0x921e0');
  assert.deepEqual([s.wait, s.qte !== null], ['qte', true], 'the QTE object and its latch-38 park live on');
  assert.deepEqual(s.funcQueue.map((e) => [e.id, e.pc]), [[3, 0]], 'event 3 is queued, not run (@0x9fea0; hold @0x87168)');
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), []);
  assert.equal(s.rop4PendingGoto, null);
  s.tick(70033);
  s.tick(70066);
  assert.deepEqual([s.wait, s.funcQueue.length], ['qte', 1], 'held while the prompt lives');
  const mark2 = s.effects.length;
  s.resolveQte(false); // the prompt timed out: db
  assert.deepEqual(s.effects.slice(mark2).filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 9]]);
  assert.deepEqual(qteMarkers(s.effects.slice(mark2)), [3, 9], 'unicorn scene 151: event 3 first, the db token behind it');
  assert.deepEqual([s.wait, s.funcQueue.length], [null, 0]);
});

test('rop4 qte-wired P4-C07: the verdict pauses the chapter clock (TimerPause(1) @0x8ad7c); committed in a frame\'s Process it holds that frame\'s resume', async () => {
  const s = await c07Session(771, '2c3c0000' + QTE38);
  s.tick(10000);
  s.tick(15000);
  const t = s.game.insTimer4;
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [0, 0, 10000]);
  s.tick(15000, { hostProcess: () => s.resolveQte(true) }); // da ends at once: the room is idle inside the verdict frame
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs, s.wait], [1, 5000, 10000, null], 'folded at 15000, not resumed by the closing gate');
  s.tick(15033); // the next frame's state-3 Process: AllTimerPause(0) @0x96850
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15033, 5000]);
  assert.equal(s.timerRemain4(15066), 54967, 'the B-S02 run-D arithmetic: TimerPause @0x91cd8 is the routine FinishMiniGame calls');
});

test('rop4 qte-wired P4-C07: a verdict committed in the expiry frame\'s Process wins over that frame\'s DrawTimer; the idle room\'s zero arm follows', async () => {
  const s = await c07Session(772, '2c3c0000' + QTE38);
  s.tick(10000);
  const mark = s.effects.length;
  s.tick(70000, { hostProcess: () => s.resolveQte(false) });
  const fx = s.effects.slice(mark).filter((e) => ['qteVerdict', 'timerExpiry', 'menuByte'].includes(e.type));
  assert.deepEqual(fx.map((e) => [e.type, e.via ?? null, e.event ?? e.operands[0]]), [
    ['qteVerdict', null, 9],
    ['menuByte', 'op36', 9],
    ['timerExpiry', 'drawTimerHandoff', 3],
  ], 'EventMgr::Process @0x8ad98 dispatches db; db ends (state 3), so GameFrame::PostRender state 3 DrawTimer @0x9653c takes the zero arm');
  assert.deepEqual([s.rop4PendingGoto, s.wait], [3, 'yield'], 'the idle-room TimerGameOver keeps its deferred tail');
  const mark2 = s.effects.length;
  s.tick(70033);
  assert.deepEqual(qteMarkers(s.effects.slice(mark2)), [3]);
});

test('rop4 qte-wired P4-C07: a verdict chunk that parks gets CheckAndDoEvent\'s pass and the PreRender pass of the verdict frame (op16(3) reads 2)', async () => {
  const s = await c07Session(773, QTE38, { 9: '1003' + '2409' }); // db = op16(3) + op36(9)
  s.tick(1000, { hostProcess: () => s.resolveQte(false) });
  assert.deepEqual([s.wait, s.delayTicks], ['delay', 2], 'TickEvent @0x88ee4 runs db to op16(3); PreRender @0x8a958 counts it (@0x87104)');
  s.tick(1033);
  const mark = s.effects.length;
  s.tick(1066);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), [9], 'released two frames after the verdict frame');
});

test('rop4 qte-wired P4-C07: a verdict whose da / db the bank lacks only releases the park; event 3, queued by the clock, takes the frame\'s own pass (op16(3) reads 3)', async () => {
  // op44(60 s) + op38 whose db (20) has no condition chunk: Scripts::getToken @0x9fa74 -> null, DoEvent returns 0 and
  // CheckAndDoEvent returns at @0x88edc with no TickEvent (shipped: system bank 378 f11 db 17). Event 3 = op16(3) + op36(3).
  const s = await c07Session(774, '2c3c0000' + '263c3204010814', { 3: '1003' + '2403' });
  s.tick(10000);
  s.tick(70000); // the zero arm: TimerOff, event 3 queued behind the live QTE
  assert.deepEqual([s.wait, s.funcQueue.map((e) => [e.id, e.pc])], ['qte', [[3, 0]]]);
  s.tick(70033, { hostProcess: () => s.resolveQte(false) }); // the prompt timed out in this frame's Process: db 20 misses
  assert.deepEqual(s.effects.filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 20]]);
  assert.deepEqual([s.wait, s.delayTicks], ['delay', 3],
    'PreRender\'s TickEvent @0x8a958 releases latch 38 and runs event 3 to op16(3) in this frame; nothing counted it yet (2 = one pass early)');
  const mark = s.effects.length;
  s.tick(70066);
  s.tick(70099);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), []);
  s.tick(70132);
  assert.deepEqual(qteMarkers(s.effects.slice(mark)), [3], 'TickMovie case 16 @0x87104 releases three frames after the verdict frame');
});

