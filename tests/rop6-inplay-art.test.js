// P6-VPF2: unit tests for the in-play art tables + group clock + planners.
// All blob/XLS expectations re-derive from the staged trees (drift fails loudly).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { createRoP6ScratchRaster } from '../src/render/rop6/scratch.js';
import {
  ROP6_INPLAY_IMAGE_SETS,
  ROP6_KEYPAD_DIGIT_DATA,
  ROP6_KEYPAD_EMPTY_CURSOR,
  ROP6_KEYPAD_EMPTY,
  ROP6_PASSDECODE_OFFSETS,
  ROP6_PASSDECODE_INPUT_BASE,
  ROP6_PASSDECODE_RECORD_BASE,
  ROP6_PASSDECODE_TRY_GLYPHS,
  roP6DialDigitData,
  ROP6_ROLL_BANK,
  ROP6_ROLL_MODE_OFF,
  roP6ShopIconData,
  ROP6_TALENT_RING,
  ROP6_LOCKPICK_PIN_BASE,
  ROP6_SCRATCH_BG,
  roP6TalentVisible,
  paintRoP6InplayList,
  createRoP6GroupClock,
  roP6GroupFrame,
  roP6ElementSkin,
  planRoP6ElementArt,
  planRoP6FormArt,
  createRoP6DialDigits,
  stepRoP6DialDigits,
  planRoP6KeypadDigits,
  planRoP6RollWheels,
  planRoP6PassDecodeWidgets,
  planRoP6TalentTimer,
  planRoP6LockpickWidgets,
} from '../src/render/rop6/inplay-art.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const A6 = path.join(ROOT, 'public', 'assets6');
const setCache = new Map();
function parsedSet(set) {
  if (!setCache.has(set)) {
    const b = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`)));
    setCache.set(set, parseRoP6SpriteSet(b, set));
  }
  return setCache.get(set);
}
const getSet = (s) => {
  try {
    return parsedSet(s);
  } catch {
    return null;
  }
};

test('image-set map matches every staged sprite-set header', () => {
  for (const [set, iset] of Object.entries(ROP6_INPLAY_IMAGE_SETS)) {
    assert.equal(parsedSet(Number(set)).header.imageSetNo, iset, `set ${set}`);
  }
});

test('keypad digit table: 12 entries, d0->28, d1-9->17+d, markers 16/17', () => {
  assert.equal(ROP6_KEYPAD_DIGIT_DATA.length, 12);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[0], 28);
  for (let d = 1; d <= 9; d += 1) assert.equal(ROP6_KEYPAD_DIGIT_DATA[d], 17 + d, `d${d}`);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[10], 27);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[11], 29);
  assert.equal(ROP6_KEYPAD_EMPTY_CURSOR, 16);
  assert.equal(ROP6_KEYPAD_EMPTY, 17);
  // Every tabled data exists in set 24.
  for (const data of [...ROP6_KEYPAD_DIGIT_DATA, 16, 17]) {
    assert.ok(data < parsedSet(24).spriteDatas.length, `24/${data} in range`);
  }
});

test('passdecode offsets: 1-9 -> 0-8, 0 -> 9, # -> 11', () => {
  for (let d = 1; d <= 9; d += 1) assert.equal(ROP6_PASSDECODE_OFFSETS[String(d)], d - 1);
  assert.equal(ROP6_PASSDECODE_OFFSETS['0'], 9);
  assert.equal(ROP6_PASSDECODE_OFFSETS['#'], 11);
  assert.equal(ROP6_PASSDECODE_OFFSETS['*'], undefined);
  assert.equal(ROP6_PASSDECODE_INPUT_BASE, 21);
  assert.equal(ROP6_PASSDECODE_RECORD_BASE, 74);
});

test('try-count glyphs: 0-9 -> 82-91, / -> 92', () => {
  for (let d = 0; d <= 9; d += 1) assert.equal(ROP6_PASSDECODE_TRY_GLYPHS[d], 82 + d);
  assert.equal(ROP6_PASSDECODE_TRY_GLYPHS['/'], 92);
});

test('dial param map: 1/2/3 direct, 4/5/6 banked, else 0', () => {
  assert.equal(roP6DialDigitData(1, 7), 1);
  assert.equal(roP6DialDigitData(2, 7), 2);
  assert.equal(roP6DialDigitData(3, 7), 3);
  assert.equal(roP6DialDigitData(4, 7), 11);
  assert.equal(roP6DialDigitData(5, 7), 21);
  assert.equal(roP6DialDigitData(6, 7), 45);
  assert.equal(roP6DialDigitData(0, 7), 0);
  assert.equal(roP6DialDigitData(9, 7), 0);
});

test('roll banks + shop icon +1 + talent ring + lockpick bases', () => {
  assert.deepEqual([...ROP6_ROLL_BANK], [46, 54, 62, 70]);
  assert.equal(roP6ShopIconData(31), 32);
  assert.deepEqual({ ...ROP6_TALENT_RING }, { set: 145, data: 0 });
  assert.deepEqual([...ROP6_LOCKPICK_PIN_BASE], [9, 12, 15]);
});

test('group clock: intro plays once then rests; state 2 hides; kind-3 frozen', () => {
  const clock = createRoP6GroupClock();
  // The keypad cancel button (142/1 cc9 -> 142/0 cc1 -> 142/2).
  const slots = [
    { set: 142, data: 1 }, { set: 142, data: 0 }, { set: 142, data: 2 },
    { set: 142, data: 3 }, { set: -1, data: -1 },
  ];
  let last = null;
  for (let f = 0; f < 9; f += 1) {
    last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
    assert.ok(last, `frame ${f} paints`);
    assert.equal(last.set, 142);
    assert.equal(last.data, 1, `frame ${f} still intro`);
  }
  last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
  assert.equal(last.data, 0, 'rest after the 9-cut intro wraps');
  assert.equal(last.cut, 0);
  // Rest (cc1) holds forever.
  for (let f = 0; f < 5; f += 1) {
    last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
    assert.equal(last.data, 0);
  }
  // Hide then re-show replays the intro (Show(1) -> ChangeState(0)).
  assert.equal(roP6GroupFrame(clock, 'btn', slots, false, getSet), null);
  last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
  assert.equal(last.data, 1, 're-show replays the intro');
  // State 2 plays once then hides.
  last = roP6GroupFrame(clock, 'fx', slots, true, getSet, 2);
  assert.ok(last && last.data === 2, 'one-shot starts');
  let sawNull = false;
  for (let f = 0; f < 40; f += 1) {
    if (roP6GroupFrame(clock, 'fx', slots, true, getSet) === null) {
      sawNull = true;
      break;
    }
  }
  assert.ok(sawNull, 'state 2 hides at wrap');
  // Kind-3 (keypad key 24/2, cc1): steady = last cut = 0, no clock needed.
  const skin3 = { idWord: 1, slots: [{ set: 24, data: 2 }] };
  for (let f = 0; f < 3; f += 1) {
    const a = planRoP6ElementArt(clock, 'key', 3, skin3, true, getSet);
    assert.deepEqual(a, { set: 24, data: 2, cut: 0 });
  }
  // Kind-3 multi-cut, auto-started mode-0: steady = the LAST cut
  // (cflUiSprite::ProcessTick @0x2445bd one-shots and holds). Keypad glow 24/34
  // (cc38), passdecode glow 794/87 (cc28), shop SelFrame 333/27 (cc40).
  for (const [set, data] of [[24, 34], [794, 87], [333, 27]]) {
    const parsed = getSet(set);
    const want = parsed.spriteDatas[data].cuts.length - 1;
    assert.ok(want > 0, `${set}/${data} is multi-cut`);
    const a = planRoP6ElementArt(clock, `k3-${set}`, 3, { idWord: 0, slots: [{ set, data }] }, true, getSet);
    assert.deepEqual(a, { set, data, cut: want });
  }
  // Never-started (bit23 set): frozen at cut 0.
  const ns = planRoP6ElementArt(clock, 'k3-ns', 3, { idWord: 0x800000, slots: [{ set: 24, data: 34 }] }, true, getSet);
  assert.deepEqual(ns, { set: 24, data: 34, cut: 0 });
  // Visibility is model-owned: model-hidden -> null even with a clear static
  // word; static bit15 set + model visible -> PAINTS (runtime Show clears bit15
  // @0x1ba4a0; e.g. talent YesBut/NoBut are blob-hidden and paint on select).
  assert.equal(planRoP6ElementArt(clock, 'hid', 3, { idWord: 1, slots: [{ set: 24, data: 2 }] }, false, getSet), null);
  const shown = planRoP6ElementArt(clock, 'shown', 3, { idWord: 0x8001, slots: [{ set: 24, data: 2 }] }, true, getSet);
  assert.deepEqual(shown, { set: 24, data: 2, cut: 0 });
});

test('kind-3 audit: every VPF2-form sprite is auto-started mode-0 (steady = last cut)', () => {
  // Guards the planRoP6ElementArt kind-3 branch: modes 1/2 and bit23-set must
  // not appear in the VPF2 forms (forms 8/9/10/11/12/13/42/23/26/27/30).
  // skin.idWord is the TRUE [el+0x14] word (u32 at the record start @0x242a0e).
  let count = 0;
  for (const fid of [8, 9, 10, 11, 12, 13, 42, 23, 26, 27, 30]) {
    const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${fid - 1}.bin`)));
    const form = parseRoP6Form(fb, { formIndex: fid - 1 });
    const walk = (c) => {
      if (c.kindName === 'Sprite') {
        count += 1;
        const skin = roP6ElementSkin(fb, c.offset);
        assert.equal((skin.idWord >>> 23) & 1, 0, `form ${fid} bit23 clear`);
        assert.equal((skin.idWord >>> 24) & 3, 0, `form ${fid} mode 0`);
      }
      for (const ch of c.children) walk(ch);
    };
    for (const c of form.children) walk(c);
  }
  assert.ok(count > 50, `audited ${count} kind-3 sprites`);
});

test('form-art walk: blob order, intro first then rest (form 11 cancel)', () => {
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_10.bin')));
  const form = parseRoP6Form(fb, { formIndex: 10 });
  const elements = rop6UiFormElements(fb, info, form);
  const byName = new Map(elements.map((e) => [e.name, e]));
  const ctx = {
    formId: 11,
    elements,
    rectOf: (n) => byName.get(n)?.rect ?? null,
    skinOf: (n) => {
      const el = byName.get(n);
      return el ? roP6ElementSkin(fb, el.offset) : null;
    },
    clocks: createRoP6GroupClock(),
    getSet,
  };
  const vis = (n) => n === 'm_sgCancelBtn';
  const first = planRoP6FormArt(ctx, vis);
  assert.equal(first.sprites.length, 1);
  assert.equal(first.sprites[0].set, 142);
  assert.equal(first.sprites[0].data, 1, 'intro first');
  assert.deepEqual(first.missingSets, []);
  for (let f = 0; f < 9; f += 1) planRoP6FormArt(ctx, vis);
  const rest = planRoP6FormArt(ctx, vis);
  assert.equal(rest.sprites[0].data, 0, 'rest after intro');
  // Blob order: the cancel button paints after the keys.
  const all = planRoP6FormArt(ctx, () => true);
  const keys = all.sprites.filter((s) => s.key.indexOf('m_sprKeyPush_') === 0).map((s) => s.key);
  assert.ok(keys.length >= 14, `normal keys walk, got ${keys.length}`);
});

test('dial digits: fresh data 1, wheel 0 settles to 3, preview banks, commit', () => {
  const m = createRoP6DialDigits();
  const snap = { count: 3, wheelIdx: 0, r5: 0, dialled: [0, 0, 0], done: false };
  let r = stepRoP6DialDigits(m, snap, getSet);
  assert.equal(r.digits.length, 6);
  assert.ok(r.digits.every((d) => d.data === 1), 'fresh wheels show data 1');
  for (let f = 0; f < 30; f += 1) r = stepRoP6DialDigits(m, snap, getSet);
  const w0 = r.digits.filter((d) => d.wheel === 0);
  const w1 = r.digits.filter((d) => d.wheel === 1);
  assert.ok(w0.every((d) => d.data === 3), 'current wheel settles to data 3');
  assert.ok(w1.every((d) => d.data === 1), 'future wheels hold data 1');
  // Preview 23 on wheel 0: tens (5,2)->data 16, ones (5,3)->data 17, then bank38.
  const p = { count: 3, wheelIdx: 0, r5: 23, dialled: [0, 0, 0], done: false };
  r = stepRoP6DialDigits(m, p, getSet);
  r = stepRoP6DialDigits(m, p, getSet);
  const tens = r.digits.find((d) => d.wheel === 0 && d.digit === 0);
  const ones = r.digits.find((d) => d.wheel === 0 && d.digit === 1);
  assert.ok(tens.data === 16 || tens.data === 40, `tens bank14->38, got ${tens.data}`);
  assert.ok(ones.data === 17 || ones.data === 41, `ones bank14->38, got ${ones.data}`);
  for (let f = 0; f < 5; f += 1) r = stepRoP6DialDigits(m, p, getSet);
  assert.equal(r.digits.find((d) => d.wheel === 0 && d.digit === 0).data, 40);
  // Commit wheel 0 -> (3,-1); wheel 1 becomes current.
  const c = { count: 3, wheelIdx: 1, r5: 23, dialled: [23, 0, 0], done: false };
  r = stepRoP6DialDigits(m, c, getSet);
  assert.ok(r.digits.filter((d) => d.wheel === 0).every((d) => d.data === 3), 'committed shows data 3');
});

test('keypad digits: cursor 16 at end, 17 beyond, typed map to bank', () => {
  const area = { x: 100, y: 200, w: 355, h: 97 };
  const base0 = { x: 100, y: 200, w: 59, h: 86 };
  const base1 = { x: 153, y: 200, w: 59, h: 86 };
  const fresh = planRoP6KeypadDigits({ input: [], len: 4 }, area, base0, base1, 'normal', null);
  assert.equal(fresh.sprites.length, 4);
  assert.equal(fresh.sprites[0].data, 16, 'cursor at slot 0');
  assert.ok(fresh.sprites.slice(1).every((s) => s.data === 17), 'empties beyond');
  const typed = planRoP6KeypadDigits({ input: ['1', '0'], len: 4 }, area, base0, base1, 'normal', null);
  assert.equal(typed.sprites[0].data, 18, "'1' -> 18");
  assert.equal(typed.sprites[1].data, 28, "'0' -> 28");
  assert.equal(typed.sprites[2].data, 16, 'cursor follows');
  // Centred type-1 layout: x0 = ((1-4)*-6 + 355 - 4*59)/2 = (18+355-236)/2 = 68.5 -> 68.
  assert.equal(typed.sprites[0].x, 168);
  assert.equal(typed.sprites[1].x - typed.sprites[0].x, 53, 'pitch = digitW + gap');
  // Morse adds the BG skin sprite.
  const morse = planRoP6KeypadDigits({ input: [], len: 4 }, area, base0, base1, 'morse', { x: 0, y: 0, w: 978, h: 769 });
  assert.ok(morse.sprites.some((s) => s.key === 'morsebg' && s.set === 877 && s.data === 0));
});

test('roll wheels: live values + duo bank; passdecode input/records/try', () => {
  const panels = [{ x: 1, y: 2, w: 87, h: 214 }, { x: 3, y: 4, w: 87, h: 214 }];
  const roll = planRoP6RollWheels({ wheels: [3, 7], duo: true }, panels);
  assert.equal(roll.sprites.length, 4);
  assert.deepEqual(roll.sprites[0], { key: 'wheel0a', set: 25, data: 3, cut: 0, x: 1, y: 2 });
  assert.equal(roll.sprites[1].data, 46);
  assert.equal(roll.sprites[3].data, 54);
  const numRects = [{ x: 314, y: 146, w: 53, h: 84 }, { x: 367, y: 146, w: 53, h: 84 }, { x: 420, y: 146, w: 53, h: 84 }];
  const pd = planRoP6PassDecodeWidgets(
    { input: ['4', '8', '1'], count: 3, tries: 0, maxTries: 9, attempts: [{ input: ['4', '8', '2'], results: [] }] },
    numRects, { x: 0, y: 0, w: 120, h: 40 }, [{ x: 246, y: 315, w: 127, h: 62 }], 41,
  );
  const ins = pd.sprites.filter((s) => s.key[0] === 'i');
  assert.deepEqual(ins.map((s) => s.data), [24, 28, 21], "'481' -> 21+{3,7,0}");
  assert.deepEqual(ins.map((s) => s.x), [314, 367, 420], 'explicit Num panels');
  assert.equal(pd.specials.filter((s) => s.kind === 'passcursor').length, 0, 'no cursor when full');
  assert.deepEqual(pd.specials.filter((s) => s.kind === 'trycount').map((s) => s.str), ['01/09']);
  const recs = pd.sprites.filter((s) => s.key.indexOf('rec') === 0);
  assert.deepEqual(recs.map((s) => s.data), [77, 81, 75], "record '482' -> 74+{3,7,1}");
  assert.deepEqual(recs.map((s) => s.x), [246, 287, 328], 'record pitch 41');
});

test('talent timer + lockpick widgets plan from the model', () => {
  const v = { select: { phase: 'open', digit: 9, ring: 12 } };
  const t = planRoP6TalentTimer(v, { x: 100, y: 100, w: 100, h: 100 });
  assert.equal(t.sprites.length, 2);
  assert.deepEqual(t.sprites[0], { key: 'ring', set: 145, data: 0, cut: 12, x: 150, y: 150 });
  assert.deepEqual(t.sprites[1], { key: 'digit', set: 145, data: 9, cut: 0, x: 150, y: 150 });
  const closed = planRoP6TalentTimer({ select: { phase: 'out', digit: 9, ring: 1 } }, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(closed.sprites.length, 0);
  const snap = {
    mode: 0, pos: 10, posY: 20, won: false, pickFrame: 4, pickCut: 0, winCut: 0,
    pins: [{ slot: 0, type: 1, rec7: 0, cut: 5, box: { x: 30, y: 40, w: 1, h: 1 } }],
  };
  const lp = planRoP6LockpickWidgets(snap, { x: 800, y: 280, w: 74, h: 71 }, 7);
  const pin = lp.sprites.find((s) => s.key === 'pin0');
  assert.deepEqual(pin, { key: 'pin0', set: 22, data: 12, cut: 5, x: 30, y: 40 });
  assert.ok(lp.sprites.some((s) => s.key === 'pick' && s.data === 4 && s.x === 10 && s.y === 20));
  assert.ok(lp.sprites.some((s) => s.key === 'fx8' && s.data === 8 && s.cut === 7));
  assert.ok(!lp.sprites.some((s) => s.key === 'winanim'), 'no win anim mid-play');
  const win = planRoP6LockpickWidgets({ ...snap, mode: 1, won: true, winCut: 3 }, { x: 800, y: 280, w: 74, h: 71 }, 9);
  assert.ok(win.sprites.some((s) => s.key === 'winanim' && s.data === 18 && s.cut === 3 && s.x === 837 && s.y === 315));
});

test('measured widget art boxes match the staged pixels', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  async function frameBox(set, dataIdx, cutIdx) {
    const p = parsedSet(set);
    const f = p.spriteDatas[dataIdx].cuts[cutIdx].frame;
    const fr = p.frames[f];
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const pt of fr.parts) {
      const im = await assets.loadImage(p.header.imageSetNo, pt.image);
      x0 = Math.min(x0, pt.dx); y0 = Math.min(y0, pt.dy);
      x1 = Math.max(x1, pt.dx + im.w); y1 = Math.max(y1, pt.dy + im.h);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  assert.deepEqual(await frameBox(794, 21, 0), { x: 0, y: 0, w: 53, h: 84 }, 'passdecode digit = Num panel');
  assert.deepEqual(await frameBox(794, 74, 0), { x: 0, y: 0, w: 45, h: 62 }, 'record digit = Num panel');
  assert.deepEqual(await frameBox(24, 18, 0), { x: 0, y: 0, w: 59, h: 86 }, 'keypad digit = base area');
  assert.deepEqual(await frameBox(145, 0, 0), { x: -51, y: -51, w: 103, h: 102 }, 'ring centred');
  assert.deepEqual(await frameBox(26, 14, 0), { x: 10, y: 20, w: 29, h: 32 }, 'dial digit fits the 39x67 panel');
  assert.deepEqual(await frameBox(25, 0, 0), { x: 0, y: 0, w: 87, h: 214 }, 'roll wheel');
  assert.deepEqual(await frameBox(22, 4, 0), { x: -742, y: 0, w: 742, h: 44 }, 'pick extends left of the tip');
  const g = await assets.loadImage(1135, 82);
  assert.deepEqual([g.w, g.h], [19, 38], "try-count '0'");
});

test('roll mode offset: spriteA = value + {0,10,20,30}[mode]', () => {
  assert.deepEqual([...ROP6_ROLL_MODE_OFF], [0, 10, 20, 30]);
  const panels = [{ x: 0, y: 0, w: 87, h: 214 }];
  assert.equal(planRoP6RollWheels({ wheels: [3] }, panels).sprites[0].data, 3, 'no mode -> 0');
  assert.equal(planRoP6RollWheels({ wheels: [3], mode: 2 }, panels).sprites[0].data, 23);
  assert.equal(planRoP6RollWheels({ wheels: [3], mode: 9 }, panels).sprites[0].data, 33, 'clamped to 3');
  assert.ok(33 < parsedSet(25).spriteDatas.length, '25/33 in range');
});

test('passdecode records skip untyped (0) slots; live input too', () => {
  const numRects = [{ x: 0, y: 0, w: 53, h: 84 }];
  const rows = [{ x: 0, y: 0, w: 127, h: 62 }];
  const pd = planRoP6PassDecodeWidgets(
    { input: ['4'], count: 1, tries: 1, maxTries: 9, attempts: [{ input: ['4', 0, 0], results: [] }] },
    numRects, null, rows, 41,
  );
  assert.deepEqual(pd.sprites.filter((s) => s.key.indexOf('rec') === 0).map((s) => s.data), [77], "only the typed '4'");
  const live = planRoP6PassDecodeWidgets(
    { input: ['4', 0], count: 2, tries: 0, maxTries: 9, attempts: [] }, numRects, null, rows, 41,
  );
  assert.deepEqual(live.sprites.filter((s) => s.key[0] === 'i').map((s) => s.key), ['in0']);
});

test('talent visibility: info strips ride select, restart/title/cancel gated, skip never', () => {
  const base = { alive: true, dark: false, card: null, gauge: null, select: null, talk: null, box: 'hidden', cancel: false };
  assert.equal(roP6TalentVisible(null)('_sgYesBut0'), false);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgYesBut0'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgYesBut1'), false);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 1 } })('_sgNoBut1'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgTrueInfo'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 1 } })('_sgLieInfo'), true);
  assert.equal(roP6TalentVisible(base)('_sgTrueInfo'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'restart' } })('_sgRestartInfo'), true);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgRestartInfo'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgTitleGaugeEmpty0'), true);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sprTitleGaugeChg3'), true);
  assert.equal(roP6TalentVisible(base)('_sgTitleGaugeFull0'), false);
  assert.equal(roP6TalentVisible({ ...base, cancel: true })('_sgCancelBut'), true);
  assert.equal(roP6TalentVisible(base)('_sgCancelBut'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgSkipBut'), false);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeFull2'), true);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeFull3'), false);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeEmpty3'), true);
});

test('executor paints sprites + rawimg and reports drew boxes', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const images = new Map();
  const p24 = parsedSet(24);
  const iset24 = p24.header.imageSetNo;
  for (const pt of p24.frames[p24.spriteDatas[18].cuts[0].frame].parts) {
    images.set(`${iset24}:${pt.image}`, await assets.loadImage(iset24, pt.image));
  }
  images.set('32:2', await assets.loadImage(32, 2));
  const calls = [];
  const pctx = {
    save() {}, restore() {}, translate() {}, rotate() {},
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map([[24, p24]]),
    images,
    ensureSet() {}, ensureImage() {},
    imageSetOf: (s) => (s === 24 ? iset24 : null),
    makeCanvas() { throw new Error('unused'); },
    frame: 0,
    scratch: new Map(),
  };
  const r = paintRoP6InplayList(
    pctx,
    [{ key: 'digit0', set: 24, data: 18, cut: 0, x: 100, y: 200 }],
    [{ kind: 'rawimg', key: 'bg0', iset: 32, img: 2, x: 0, y: 0 }],
    host,
  );
  assert.equal(r.drawn, 2);
  assert.equal(r.missing, false);
  assert.ok(calls.length >= 2, 'parts reached drawImage');
  const byKey = new Map(r.boxes.map((b) => [b.key, b]));
  assert.deepEqual(byKey.get('digit0'), { key: 'digit0', x0: 100, y0: 200, x1: 159, y1: 286 });
  assert.deepEqual(byKey.get('bg0'), { key: 'bg0', x0: 0, y0: 0, x1: 100, y1: 300 });
  // Missing set/image refuses without drawing.
  const r2 = paintRoP6InplayList(pctx, [{ key: 'x', set: 25, data: 0, cut: 0, x: 0, y: 0 }], [], host);
  assert.equal(r2.drawn, 0);
  assert.equal(r2.missing, true);
  assert.deepEqual(r2.boxes, []);
});

test('executor blits carry real dims (dims rides the planner arg)', async () => {
  // Regression: dims passed as a second planRoP6Frame argument is silently
  // ignored (it takes one object), resolving every part to 0x0 — invisible
  // blits that still claimed the legacy cover (the lockpick/talent black
  // holes). Every blit must carry the cached image dims.
  const p22 = parsedSet(22);
  const iset22 = p22.header.imageSetNo;
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const frame = p22.frames[p22.spriteDatas[9].cuts[7].frame];
  const images = new Map();
  for (const pt of frame.parts) {
    images.set(`${iset22}:${pt.image}`, await assets.loadImage(iset22, pt.image));
  }
  const calls = [];
  const pctx = {
    save() {}, restore() {}, translate() {}, rotate() {},
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map([[22, p22]]),
    images,
    ensureSet() {}, ensureImage() {},
    imageSetOf: (s) => (s === 22 ? iset22 : null),
    makeCanvas() { throw new Error('unused'); },
    frame: 0,
    scratch: new Map(),
  };
  const r = paintRoP6InplayList(
    pctx,
    [{ key: 'pin1', set: 22, data: 9, cut: 7, x: 392, y: 336 }],
    [],
    host,
  );
  assert.equal(r.drawn, 1);
  assert.equal(r.missing, false);
  assert.equal(calls.length, frame.parts.length);
  for (const c of calls) {
    assert.ok(c[4] > 0 && c[5] > 0, `no 0x0 blit (${c.join(',')})`);
  }
  assert.equal(r.boxes.length, 1);
  assert.equal(r.boxes[0].key, 'pin1');
});

test('executor try-count image font centres 5 glyphs in the area', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const images = new Map();
  for (let img = 82; img <= 92; img += 1) images.set(`1135:${img}`, await assets.loadImage(1135, img));
  const calls = [];
  const pctx = {
    save() {}, restore() {}, translate() {}, rotate() {},
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map(), images, ensureSet() {}, ensureImage() {}, imageSetOf: () => null,
    makeCanvas() { throw new Error('unused'); }, frame: 0, scratch: new Map(),
  };
  const area = { x: 434, y: 108, w: 132, h: 38 };
  const r = paintRoP6InplayList(pctx, [], [{ kind: 'trycount', key: 'try', str: '01/09', area }], host);
  assert.equal(r.drawn, 1);
  assert.equal(r.parts, 5, 'one part per glyph');
  assert.equal(r.missing, false);
  assert.equal(calls.length, 5);
  assert.equal(r.boxes.length, 1);
  const b = r.boxes[0];
  assert.equal(b.key, 'try');
  assert.ok(b.x0 >= area.x && b.x1 <= area.x + area.w, `centred in the area (${b.x0}-${b.x1})`);
  assert.ok(b.x0 > area.x, 'not left-aligned: the two-pass plan centres');
});

test('bootstrap: select-open talent view queues pad/info/gauge sets on empty caches', () => {
  // MUST-FIX 1 (V-VPF2): visibility — not the static id-word bit15 — drives
  // loading. Every form-23 sprite element is blob-hidden (bit15=1: the device
  // clears it at runtime on Show, ClrFlag @0x149612); gating the missing-set
  // queue on static bit15 queues nothing forever (sprites=0 AND missing=[]),
  // so pads/cards/stops never fetch. Red before the fix, green after.
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_22.bin')));
  const form = parseRoP6Form(fb, { formIndex: 22 });
  const elements = rop6UiFormElements(fb, info, form);
  const byName = new Map(elements.map((e) => [e.name, e]));
  const view = { alive: true, dark: true, select: { phase: 'open', digit: 9, pair: 0 }, gauge: 3 };
  const vis = roP6TalentVisible(view);
  assert.ok(vis('_sgYesBut0', byName.get('_sgYesBut0')), 'both pads visible in the view');
  assert.ok(vis('_sgNoBut0', byName.get('_sgNoBut0')), 'both pads visible in the view');
  const ctx = {
    formId: 23,
    elements,
    rectOf: (n) => byName.get(n)?.rect ?? null,
    skinOf: (n) => { const el = byName.get(n); return el ? roP6ElementSkin(fb, el.offset) : null; },
    clocks: createRoP6GroupClock(),
    getSet: () => null, // empty caches: nothing parsed yet
  };
  const r = planRoP6FormArt(ctx, vis);
  assert.equal(r.sprites.length, 0, 'nothing paints without parsed sets');
  for (const s of [137, 143, 146, 147, 148, 149]) {
    assert.ok(r.missingSets.includes(s), `set ${s} queued for the select-open view (got [${r.missingSets}])`);
  }
});

// [p6-C24] scratchfg paint derives FG alpha from the model's ONE raster
// (native r=35 disk + soft ring), rebuilt only on raster-version moves.
test('executor scratchfg reveals native foreground RGB with alpha equal to the shared mask', () => {
  if (typeof globalThis.ImageData !== 'function') {
    globalThis.ImageData = class ImageData { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
  }
  const makeCanvas = (w, h) => {
    const data = new Uint8ClampedArray(w * h * 4);
    const canvas = { width: w, height: h, data, puts: 0 };
    const blit = (src, sw, dx, dy) => {
      for (let y = 0; y < src.length / (sw * 4); y += 1) {
        for (let x = 0; x < sw; x += 1) {
          const si = (y * sw + x) * 4;
          const di = ((dy + y) * w + dx + x) * 4;
          if (di >= 0 && di + 3 < data.length) data.set(src.subarray(si, si + 4), di);
        }
      }
    };
    canvas.getContext = () => ({
      clearRect(x, y, cw, ch) { for (let j = y; j < y + ch; j += 1) data.fill(0, (j * w + x) * 4, (j * w + x + cw) * 4); },
      putImageData(id, dx, dy) { canvas.puts += 1; blit(id.data, id.width, dx, dy); },
      getImageData(x, y, cw, ch) {
        const out = new Uint8ClampedArray(cw * ch * 4);
        for (let j = 0; j < ch; j += 1) out.set(data.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + cw) * 4), j * cw * 4);
        return new ImageData(out, cw, ch);
      },
      drawImage(src, dx, dy) { blit(src.data, src.width, dx, dy); },
    });
    return canvas;
  };
  const tile = () => {
    const rgba = new Uint8ClampedArray(100 * 300 * 4);
    for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 10; rgba[i + 1] = 20; rgba[i + 2] = 30; rgba[i + 3] = 255; }
    return { w: 100, h: 300, rgba };
  };
  const host = {
    sets: new Map(),
    images: new Map([['32:2', tile()], ['32:3', tile()]]),
    ensureSet() {}, ensureImage() {}, imageSetOf: () => null,
    makeCanvas, frame: 0, scratch: new Map(),
  };
  const calls = [];
  const pctx = { save() {}, restore() {}, translate() {}, rotate() {}, drawImage(...a) { calls.push(a); } };
  const area = { x: 363, y: 236, w: 548, h: 300 };
  const raster = createRoP6ScratchRaster();
  raster.dab(50, 150); // one native dab at tile-0 centre
  const special = () => ({ kind: 'scratchfg', key: 'scratch:test', area, raster });
  const alphaAt = (x, y) => host.scratch.get('scratch:test').canvas.data[(y * 548 + x) * 4 + 3];

  const r = paintRoP6InplayList(pctx, [], [special()], host);
  assert.equal(r.drawn, 1);
  assert.equal(r.missing, false);
  assert.equal(alphaAt(50, 150), 255, 'disk centre: native max-raises FG alpha to 255');
  assert.equal(alphaAt(80, 150), 127, 'ring dx=30: native FG alpha is 127');
  assert.equal(alphaAt(90, 150), 0, 'outside the disk: native initial FG alpha stays zero');
  assert.equal(alphaAt(498, 150), 0, 'tile 1 untouched');
  assert.equal(alphaAt(200, 150), 0, 'the gap carries no FG pixels');
  const cv = host.scratch.get('scratch:test').canvas;
  const puts = cv.puts;
  paintRoP6InplayList(pctx, [], [special()], host);
  assert.equal(cv.puts, puts, 'same raster version paints from cache (no rebuild)');

  raster.dab(498, 150); // tile-1 centre: version moves -> rebuild
  paintRoP6InplayList(pctx, [], [special()], host);
  assert.ok(cv.puts > puts, 'version move rebuilds');
  assert.equal(alphaAt(498, 150), 255);
  assert.deepEqual([...cv.data.subarray((150 * 548 + 498) * 4, (150 * 548 + 498) * 4 + 4)], [10, 20, 30, 255], 'revealed RGB stays intact');

  const fresh = createRoP6ScratchRaster(); // a new park's raster resets the surface
  paintRoP6InplayList(pctx, [], [{ kind: 'scratchfg', key: 'scratch:test', area, raster: fresh }], host);
  assert.equal(alphaAt(50, 150), 0, 'fresh raster -> transparent FG (native __Init, identity reset)');
  paintRoP6InplayList(pctx, [], [{ kind: 'scratchfg', key: 'scratch:test', area }], host);
  assert.equal(alphaAt(498, 150), 0, 'missing raster also restores native initial alpha');
});

test('scratch BG uses the native image0/image1 halves across all 548 pixels', async () => {
  // __Init @0x1fa410-43c; __OnDraw @0x1f9b6a-9ba2. Widths from set 32.
  assert.deepEqual(ROP6_SCRATCH_BG, [{ img: 0, x: 0 }, { img: 1, x: 274 }]);
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ manifest: man, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  for (const t of ROP6_SCRATCH_BG) {
    const im = await assets.loadImage(32, t.img);
    assert.deepEqual([im.w, im.h], [274, 300]);
  }
});
