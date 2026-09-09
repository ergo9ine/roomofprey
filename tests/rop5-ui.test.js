/** RoP5 UI form host proofs: records, Intro census, hit-test, reducer.
 *
 * Every pin cites the engine address or shipped byte offset it came from
 * (record: `.analysis/rop5/audit/F-ui.md`). If a pin fails after an engine
 * re-read, move the EXPECTATION back to the newly proven value ??never
 * loosen the assertion to fit the code.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Form, parseRoP5Forms } from '../src/ui/rop5/forms.js';
import { beenHit, formHitAt, isTouchable } from '../src/ui/rop5/hittest.js';
import {
  ROP5_PHASE_MOVE,
  ROP5_PHASE_PRESS,
  ROP5_PHASE_RELEASE,
  ROP5_TOUCH_MOVE,
  ROP5_TOUCH_PRESS,
  ROP5_TOUCH_RELEASE,
  bubbleTouch,
  clampTouch,
  createUiSession,
  dispatchKeypress,
  formKeypress,
  touchType,
} from '../src/ui/rop5/input.js';
import { formRectAfterShow, toDesign, toSurface, truncHalf } from '../src/ui/rop5/coords.js';
import { ROP5_FORM_INTRO, wiringForForm } from '../src/ui/rop5/wiring.js';
import { ROP5_CHOICE_ROWS, hitTestRoP5Choice } from '../src/ui/rop5/dialogue.js';
import { buildCensus, loadGameui } from './fixtures/rop5-ui/regen.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = join(HERE, 'fixtures', 'rop5-ui', 'census.json');

async function introForm() {
  const { info, blobs } = await loadGameui();
  return parseRoP5Forms(info, blobs).forms[43];
}

// Shown-state override: Show(1) clears id bit15 (@0x19c378). The shipped
// Intro authors nearly everything hidden; game logic (`__ChangeVisibleUICtrl`
// @0x158a38, called through `StartUp` @0x159575) shows panels at runtime.
const shown = () => (control) => control.idWord & ~0x8000;

describe('rop5-ui census', () => {
  it('reproduces the committed census from pack bytes', async () => {
    const committed = JSON.parse(readFileSync(FIX, 'utf8'));
    const fresh = await buildCensus();
    assert.deepEqual(fresh, committed);
  });

  it('parses 76 forms with id = index+1 (CreateForm sl=formId-1 @0x15afcc)', async () => {
    const { info, blobs } = await loadGameui();
    const parsed = parseRoP5Forms(info, blobs);
    assert.equal(parsed.count, 76);
    assert.equal(parsed.forms.length, 76);
    assert.equal(parsed.forms[43].formId, 44);
    assert.equal(ROP5_FORM_INTRO, 44); // cBaseFormIntro::ID @0x2b6084
  });
});

describe('rop5-ui record layout', () => {
  it('decodes base fields straight off blob bytes (several forms)', async () => {
    const { blobs } = await loadGameui();
    for (const index of [0, 13, 43, 60]) {
      const bytes = blobs[index];
      const form = parseRoP5Form(bytes, { formIndex: index });
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
      assert.equal(form.header.idWord, view.getUint32(0, true));
      assert.equal(form.header.x, view.getInt16(8, true));
      assert.equal(form.header.w, view.getUint16(12, true));
      assert.equal(form.header.count, bytes[0x10]);
      assert.equal(form.children.length, bytes[0x10]);
      for (const child of form.children) {
        assert.equal(child.idWord, view.getUint32(child.offset, true));
        assert.equal(child.kind, bytes[child.offset + 6]); // factory switch @0x19fe00
        assert.equal(child.x, view.getInt16(child.offset + 8, true));
        assert.equal(child.y, view.getInt16(child.offset + 10, true));
      }
    }
  });

  it('reads the Intro header: 960x640 id 0x4001 (1_43.bin @0)', async () => {
    const form = await introForm();
    assert.deepEqual(
      { ...form.header },
      {
        idWord: 0x4001, // bit14: form self-hit @0x19f590
        id16: 0,
        x: 0,
        y: 0,
        w: 960,
        h: 640,
        count: 37,
        UNKNOWN_FORM_S8: 0, // -> [form+0x54] @0x19ddbc; 0 = plain HitTestImpl
        UNKNOWN_FORM_U16A: 0,
        UNKNOWN_FORM_U16B: 0,
        UNKNOWN_FORM_U16C: 0,
      },
    );
  });

  it('proves sprite art refs on a real record (reg1 @220: set 464 idx 31)', async () => {
    const form = await introForm();
    const sprite = form.regOrder[1];
    assert.equal(sprite.kindName, 'Sprite');
    assert.equal(sprite.offset, 220);
    // s16[+0x10] -> ResolveSpriteInfoPtr @0x19ac80, s16[+0x12] -> SetSpriteIndex.
    assert.equal(sprite.tail.spriteSetId, 464);
    assert.equal(sprite.tail.spriteIndex, 31);
  });
});

describe('rop5-ui Intro census', () => {
  it('pins 37 top-level, 126 total, 104 registered, kinds {3:70, 8:56}', async () => {
    const form = await introForm();
    assert.equal(form.children.length, 37);
    assert.equal(form.regOrder.length, 104); // wiring max idx 103 (F-ui.md §5)
    let total = 0;
    const kinds = {};
    const visit = (control) => {
      total += 1;
      kinds[control.kind] = (kinds[control.kind] ?? 0) + 1;
      for (const child of control.children) visit(child);
    };
    form.children.forEach(visit);
    assert.equal(total, 126);
    assert.deepEqual(kinds, { 3: 70, 8: 56 });
  });

  it('wires exactly the 17 OnConstruct entries, all kind 8', async () => {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    assert.equal(wiring.size, 17);
    assert.equal(registryIndex.size, 104);
    for (const [control, entry] of wiring) {
      assert.equal(control.kind, 8);
      assert.equal(registryIndex.get(control), entry.regIndex);
    }
  });

  it('pins the 5 keypress panels (rects from 1_43.bin)', async () => {
    const form = await introForm();
    const { wiring } = wiringForForm(form);
    const byHandler = new Map([...wiring.values()].map((entry) => [entry.handler, entry]));
    const at = (handler) => {
      const entry = byHandler.get(handler);
      const control = [...wiring].find(([, e]) => e === entry)[0];
      return { entry, control };
    };
    // CancelBtn: reg97 @3356 (0,0,130,130); thunk @0x1052dd slot +0x158 -> @0x159505.
    const cancel = at('OnKeypress/CancelBtn');
    assert.equal(cancel.entry.regIndex, 97);
    assert.equal(cancel.control.offset, 3356);
    assert.deepEqual([cancel.control.x, cancel.control.y, cancel.control.w, cancel.control.h], [0, 0, 130, 130]);
    assert.equal(cancel.entry.thunk, 0x1052dd);
    assert.equal(cancel.entry.slot, 0x158);
    assert.equal(cancel.entry.target, 0x159505);
    // RightBottomBtn1: reg98 @3384 (0,25,339,59).
    const rbb1 = at('OnKeypress/RightBottomBtn1');
    assert.equal(rbb1.entry.regIndex, 98);
    assert.equal(rbb1.control.offset, 3384);
    assert.deepEqual([rbb1.control.x, rbb1.control.y, rbb1.control.w, rbb1.control.h], [0, 25, 339, 59]);
    // RightBottomBtn2: reg99 (0,113,339,59) ??reaches __Proc_NewGame @0x15a109.
    const rbb2 = at('OnKeypress/RightBottomBtn2');
    assert.equal(rbb2.entry.regIndex, 99);
    assert.deepEqual([rbb2.control.x, rbb2.control.y, rbb2.control.w, rbb2.control.h], [0, 113, 339, 59]);
    // Voice pair: regs 102/103, both (0,0,132,200).
    for (const handler of ['OnKeypress/VoiceBuyBtn', 'OnKeypress/VoiceDownloadBtn']) {
      const voice = at(handler);
      assert.deepEqual([voice.control.x, voice.control.y, voice.control.w, voice.control.h], [0, 0, 132, 200]);
    }
    assert.equal(at('OnKeypress/VoiceBuyBtn').entry.regIndex, 102);
    assert.equal(at('OnKeypress/VoiceDownloadBtn').entry.regIndex, 103);
  });
});

describe('rop5-ui hit-test', () => {
  it('uses [X,X+W)x[Y,Y+H): CancelBtn edges with the panel shown', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    // (0,0): the touch layer holds 7 overlapping panels; the LAST wired
    // child (VoiceDownload reg103, (0,0,132,200)) is topmost (@0x19f45c).
    assert.equal(formHitAt(form, 0, 0, opts).control, form.regOrder[103]);
    // (131,129): inside Voice (w132) but past Cancel (w130, exclusive @0x19f84c).
    assert.equal(formHitAt(form, 131, 129, opts).control, form.regOrder[103]);
    // (132,0): past every touch panel -> unwired fullscreen panel reg95/96?
    // reg95/96 are hidden-cleared here and touchable (0x...01|0x4000? no:
    // 0x8001&0x1c000==0 after clear -> NOT touchable) -> form self-hit.
    const edge = formHitAt(form, 132, 0, opts);
    assert.ok(edge && !edge.control && edge.form === form);
  });

  it('honours z order: later children win (Voice pair over Cancel)', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    // (5,5) sits in CancelBtn AND both Voice panels; reg103 wins (last).
    const hit = formHitAt(form, 5, 5, opts);
    assert.equal(hit.control, form.regOrder[103]);
    assert.deepEqual(hit.chain.map((c) => c.offset), [3312]); // parent = touch layer @3312
  });

  it('skips authored-hidden panels (bit15 @0x19f83c) until shown', async () => {
    const form = await introForm();
    // Authored: CancelBtn id 0xc001 has bit15 -> no hit at (129,129)...
    // ...but reg94 (Tutorial2, id 0x1, fullscreen) ??bit14 clear -> Element
    // path needs 0x4000: miss. Form self-hit (0x4001, touchable) wins.
    const miss = formHitAt(form, 129, 129, { originX: 0, originY: 0 });
    assert.ok(miss && !miss.control && miss.form === form);
    // Shown: CancelBtn's Voice sibling (reg103) takes (129,129).
    const hit = formHitAt(form, 129, 129, { originX: 0, originY: 0, idWordOf: shown() });
    assert.equal(hit.control, form.regOrder[103]);
  });

  it('pins zero as-authored touchables: Intro needs runtime Show (StartUp)', async () => {
    const form = await introForm();
    const touchables = form.regOrder.filter((c) => (c.idWord & 0x1c000) === 0x4000);
    assert.deepEqual(touchables, []); // every panel/sprite authors bit15 or lacks bit14
    // ...so an authored-only hit-test can only ever return the form node.
    const hit = formHitAt(form, 5, 5, { originX: 0, originY: 0 });
    assert.ok(hit && !hit.control && hit.form === form);
  });

  it('returns null outside the form rect and under the modal gate', async () => {
    const form = await introForm();
    assert.equal(formHitAt(form, 960, 0, { originX: 0, originY: 0 }), null); // exclusive high
    assert.equal(formHitAt(form, -1, 320, { originX: 0, originY: 0 }), null);
    assert.equal(formHitAt(form, 5, 5, { originX: 0, originY: 0, formIdWord: 0x800000 }), null); // @0x19f5b2
  });

  it('applies the runtime origin (SetFormPos) before testing', async () => {
    const form = await introForm();
    const opts = { originX: 0, originY: 0, idWordOf: shown() };
    assert.equal(formHitAt(form, 5, 5, opts).control, form.regOrder[103]);
    // Shifted 10px right: the form gate itself misses (5,5) -> null (@0x19f55a),
    // while (15,5) maps to design (5,5) -> reg103 as before.
    assert.equal(formHitAt(form, 5, 5, { ...opts, originX: 10 }), null);
    assert.equal(formHitAt(form, 15, 5, { ...opts, originX: 10 }).control, form.regOrder[103]);
  });

  it('Touchable is (id&0x1c000)==0x4000 (@0x19b0fd)', async () => {
    const form = await introForm();
    assert.equal(isTouchable(form.regOrder[97]), false); // 0xc001: bit15 set
    assert.equal(isTouchable(form.regOrder[97], { idWordOf: shown() }), true); // 0x4001
    assert.equal(isTouchable(form.regOrder[0]), false); // BGLayer 0x8001: no bit14
  });

  it('beenHit adjusts through ancestors only when asked (FindLogPos @0x19f5f2)', async () => {
    const form = await introForm();
    const cancel = form.regOrder[97]; // child of touch layer @3312 (0,0,960,640)
    const layer = form.regOrder[96];
    assert.equal(layer.offset, 3312);
    const idWordOf = shown();
    assert.equal(beenHit(cancel, 5, 5, [], { idWordOf }), true);
    assert.equal(beenHit(cancel, 5, 5, [{ x: 10, y: 0 }], { adjust: true, idWordOf }), false);
    assert.equal(beenHit(cancel, 5, 5, [{ x: 10, y: 0 }], { idWordOf }), true); // j=0: no adjust
  });

  it('refuses nonzero form modes (MDI @0x19bc04)', async () => {
    const form = await introForm();
    assert.throws(() => formHitAt(form, 5, 5, { formMode: 1 }), /unsupported-form-mode/);
  });
});

describe('rop5-ui input codes', () => {
  it('pins touch codes, phases and the touch-type table (@0x1a067e)', () => {
    assert.equal(ROP5_TOUCH_PRESS, 6);
    assert.equal(ROP5_TOUCH_MOVE, 7);
    assert.equal(ROP5_TOUCH_RELEASE, 10);
    assert.equal(ROP5_PHASE_PRESS, 1);
    assert.equal(ROP5_PHASE_RELEASE, 2);
    assert.equal(ROP5_PHASE_MOVE, 4);
    assert.equal(touchType(6, true), 1);
    assert.equal(touchType(6, false), 1); // press ignores hit
    assert.equal(touchType(7, true), 1);
    assert.equal(touchType(7, false), 2);
    assert.equal(touchType(10, true), 3); // <- activation
    assert.equal(touchType(10, false), 4);
    assert.equal(touchType(4, true), 0);
    assert.equal(touchType(8, true), 0); // pinch codes never classify
    assert.equal(clampTouch(0x1ffff), 0xffff); // uxth @0x100f9a
  });
});

describe('rop5-ui keypress reducer', () => {
  async function keyCtx() {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    return { form, ctx: { wiring, registryIndex, idWordOf: shown(), formOrigin: { x: 0, y: 0 } } };
  }

  it('fires CancelBtn on press with hit forced (code 6 skips re-test @0x19ba1e)', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const out = formKeypress(form, cancel, [form.regOrder[96]], { code: 6, x: 5, y: 5 }, ctx);
    assert.equal(out.status, 'fire');
    assert.equal(out.handlerId, 'OnKeypress/CancelBtn');
    assert.equal(out.event.hit, true);
    assert.equal(out.event.touchType, 1);
    assert.equal(out.event.regIndex, 97);
  });

  it('re-tests on release: inside->type 3, outside->type 4 (@0x19ba24)', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const chain = [form.regOrder[96]];
    const inside = formKeypress(form, cancel, chain, { code: 10, x: 5, y: 5 }, ctx);
    assert.equal(inside.event.touchType, 3);
    const outside = formKeypress(form, cancel, chain, { code: 10, x: 500, y: 500 }, ctx);
    assert.equal(outside.event.touchType, 4);
  });

  it('bubbles unwired/hidden controls, swallows bit16 (@0x19ba04)', async () => {
    const { form, ctx } = await keyCtx();
    const unwired = form.regOrder[96]; // touch layer: no wiring entry
    assert.equal(formKeypress(form, unwired, [], { code: 6, x: 5, y: 5 }, ctx).status, 'bubble');
    const hiddenCtx = { ...ctx, idWordOf: (c) => c.idWord }; // authored: bit15 set
    assert.equal(
      formKeypress(form, form.regOrder[97], [], { code: 6, x: 5, y: 5 }, hiddenCtx).status,
      'bubble',
    );
    const swallowCtx = { ...ctx, idWordOf: (c) => c.idWord | 0x10000 };
    assert.equal(
      formKeypress(form, form.regOrder[97], [], { code: 6, x: 5, y: 5 }, swallowCtx).status,
      'swallowed',
    );
  });

  it('bubbles from a nested miss up to the wired parent', async () => {
    const { form, ctx } = await keyCtx();
    // RBB1 contains no wired children; firing at it directly still works,
    // and bubbling from it reaches itself first (chain order @0x19b18a).
    const rbb1 = form.regOrder[98];
    const out = bubbleTouch(form, rbb1, [form.regOrder[96]], { code: 10, x: 5, y: 30 }, ctx);
    assert.equal(out.status, 'fire');
    assert.equal(out.handlerId, 'OnKeypress/RightBottomBtn1');
    assert.equal(out.event.touchType, 3);
  });

  it('dispatches to registered handlers, throws on unknown ids', async () => {
    const { form, ctx } = await keyCtx();
    const cancel = form.regOrder[97];
    const fired = formKeypress(form, cancel, [form.regOrder[96]], { code: 10, x: 5, y: 5 }, ctx);
    const seen = [];
    const handlers = new Map([['OnKeypress/CancelBtn', (f, e) => seen.push([f.formId, e.touchType]) && 1]]);
    assert.equal(dispatchKeypress(form, fired, handlers).result, 1);
    assert.deepEqual(seen, [[44, 3]]);
    assert.throws(() => dispatchKeypress(form, fired, new Map()), /unknown-handler.*form 44 @3356/);
  });
});

describe('rop5-ui touch session', () => {
  async function session() {
    const form = await introForm();
    const { wiring, registryIndex } = wiringForForm(form);
    return createUiSession(form, {
      originX: 0,
      originY: 0,
      wiring,
      registryIndex,
      idWordOf: shown(),
    });
  }

  it('press captures, release-inside activates Cancel... (topmost wins)', async () => {
    const ui = await session();
    const press = ui.press(5, 5);
    assert.equal(press.status, 'fire');
    assert.equal(press.handlerId, 'OnKeypress/VoiceDownloadBtn'); // z-top @3356+... (reg103)
    assert.ok(ui.capture && ui.capture.offset === 3524);
    const release = ui.release(5, 5);
    assert.equal(release.status, 'fire');
    assert.equal(release.event.touchType, 3);
    assert.equal(ui.capture, null); // cleared @0x199d30
  });

  it('drops a second press while captured, ignores stray moves (@0x199c30)', async () => {
    const ui = await session();
    ui.press(5, 5);
    assert.equal(ui.press(6, 6).status, 'dropped');
    ui.release(5, 5);
    assert.equal(ui.move(7, 7).status, 'ignored');
    assert.equal(ui.release(7, 7).status, 'ignored');
  });

  it('move-outside hovers without firing; release-outside fires type 4', async () => {
    const ui = await session();
    ui.press(5, 5);
    const move = ui.move(500, 500);
    assert.equal(move.status, 'hover'); // transfer, no FireEvent @0x199c9e
    assert.ok(ui.capture && ui.capture.offset === 3524); // capture kept
    const release = ui.release(500, 500);
    assert.equal(release.status, 'fire');
    assert.equal(release.event.touchType, 4);
  });

  it('press-miss captures nothing and fires nothing', async () => {
    const ui = await session();
    // (959,639): inside the form but past every shown touchable -> form node.
    const out = ui.press(959, 639);
    assert.equal(out.status, 'unhandled');
    assert.ok(ui.capture && ui.capture.kindName === 'Form');
    ui.release(959, 639);
  });
});

describe('rop5-ui coords', () => {
  it('fills the surface at (0,0): SetFormPos+SetSize (@0x19accc/@0x19b25b)', () => {
    assert.deepEqual(formRectAfterShow(960, 640), { x: 0, y: 0, w: 960, h: 640 });
    assert.deepEqual(formRectAfterShow(1280, 720), { x: 0, y: 0, w: 1280, h: 720 });
    assert.equal(formRectAfterShow(960, 640, { position: false }), null); // j==0 skips
    assert.deepEqual(formRectAfterShow(960, 640, { uiFlags: 2, uiYOverride: 100 }), {
      x: 0,
      y: 100,
      w: 960,
      h: -540,
    });
  });

  it('halves truncate toward zero and translate 1:1 (no scale)', () => {
    assert.equal(truncHalf(3), 1);
    assert.equal(truncHalf(-3), -1);
    assert.deepEqual(toDesign(10, 20, { x: 10, y: 5 }), { x: 0, y: 15 });
    assert.deepEqual(toSurface(0, 15, { x: 10, y: 5 }), { x: 10, y: 20 });
  });
});

describe('rop5-ui refusals', () => {
  it('throws unknown-control-kind naming form and offset (kinds 10/13/>17)', async () => {
    const { blobs } = await loadGameui();
    const bytes = new Uint8Array(blobs[43]);
    bytes[220 + 6] = 10; // reg1 kind -> NULL path @0x19ff20
    assert.throws(() => parseRoP5Form(bytes, { formIndex: 43 }), /unknown-control-kind.*form 44 @220/);
    bytes[220 + 6] = 18;
    assert.throws(() => parseRoP5Form(bytes, { formIndex: 43 }), /unknown-control-kind/);
  });

  it('throws on truncation, count mismatch and cycles', async () => {
    const { info, blobs } = await loadGameui();
    assert.throws(() => parseRoP5Form(new Uint8Array(10), { formIndex: 0 }), /short-form/);
    const short = new Uint8Array(blobs[0].slice(0, 100));
    assert.throws(() => parseRoP5Form(short, { formIndex: 0 }), /short-form|control-overrun/);
    assert.throws(() => parseRoP5Forms(info, blobs.slice(0, 75)), /form-count/);
    // Cycle: form 43's touch layer (count 7 @3312+0x10) first child -> self.
    const cycled = new Uint8Array(blobs[43]);
    new DataView(cycled.buffer).setUint16(3312 + 0x1c, 3312, true);
    assert.throws(() => parseRoP5Form(cycled, { formIndex: 43 }), /record-cycle/);
  });

  it('throws wiring-overrun/kind on inconsistent tables', async () => {
    const form = await introForm();
    assert.throws(() => wiringForForm({ formId: 44, regOrder: [] }), /wiring-overrun/);
    const bad = { formId: 44, regOrder: form.regOrder.slice() };
    bad.regOrder[97] = form.regOrder[1]; // keypress entry onto a Sprite
    assert.throws(() => wiringForForm(bad), /wiring-kind/);
  });
});

// ---------------------------------------------------------------------------
// P5-X: the choice rows made finger-answerable (record X-touch.md section 1)
// ---------------------------------------------------------------------------

const {
  ROP5_SELECT_TWO,
  ROP5_SELECT_THREE,
  ROP5_CHOICE_BANDS,
  placeRoP5ChoiceRows,
  getRoP5ChoiceRows,
  setRoP5ChoiceSurface,
  clearRoP5ChoiceSurface,
  createRoP5Choice,
  confirmRoP5Choice,
} = await import('../src/ui/rop5/dialogue.js');

describe('rop5-ui P5-X choice placement', () => {
  it('the authored table is untouched (K-scene section 7 blob rects)', async () => {
    assert.deepEqual(ROP5_CHOICE_ROWS.two.map((r) => r.touch), [
      { x: -159, y: -155, w: 1280, h: 65 },
      { x: -159, y: -66, w: 1280, h: 65 },
    ]);
    assert.deepEqual(ROP5_CHOICE_BANDS.two, { x0: -159, x1: 1121, y0: -155, y1: -1 });
    assert.deepEqual(ROP5_CHOICE_BANDS.three, { x0: -159, x1: 1121, y0: -169, y1: 54 });
  });

  it('placeRoP5ChoiceRows puts every row fully inside every shipped surface (154/223 bands)', () => {
    for (const [w, h] of [[358, 239], [720, 480], [960, 640]]) {
      for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
        const rows = placeRoP5ChoiceRows(mode, w, h);
        assert.equal(rows.length, mode + 2);
        for (const [i, r] of rows.entries()) {
          assert.ok(r.touch.x >= 0 && r.touch.y >= 0, `${mode} row ${i} origin in bounds`);
          assert.ok(r.touch.x + r.touch.w <= w, `${mode} row ${i} right edge in bounds`);
          assert.ok(r.touch.y + r.touch.h <= h, `${mode} row ${i} bottom edge in bounds`);
          assert.ok(r.touch.w > 0 && r.touch.h === 65, `${mode} row ${i} keeps the authored 65px height`);
          for (const [j, s] of rows.entries()) {
            if (j === i) continue;
            const overlap = !(s.touch.y + s.touch.h <= r.touch.y || r.touch.y + r.touch.h <= s.touch.y);
            assert.ok(!overlap, `${mode} rows ${i}/${j} stay disjoint (authored 89/79 px pitch)`);
          }
        }
      }
    }
  });

  it('a tap at row N center answers choice N (both shipped row counts, every surface)', () => {
    for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
      for (const [w, h] of [[358, 239], [720, 480], [960, 640]]) {
        const rows = placeRoP5ChoiceRows(mode, w, h);
        const st = createRoP5Choice({
          mode,
          answers: Array.from({ length: mode + 2 }, (_, i) => ({ text: `a${i}`, branch: 100 + i })),
        });
        for (let i = 0; i < rows.length; i += 1) {
          const cx = rows[i].touch.x + Math.trunc(rows[i].touch.w / 2);
          const cy = rows[i].touch.y + Math.trunc(rows[i].touch.h / 2);
          assert.ok(cx < w && cy < h, 'center is an in-bounds finger tap');
          const idx = hitTestRoP5Choice(rows, cx, cy);
          assert.equal(idx, i, `mode ${mode} surface ${w}x${h}: tap row ${i} answers row ${i}`);
          const conf = confirmRoP5Choice(st, idx, { rowVisible: true });
          assert.equal(conf.ok, true);
          assert.equal(conf.branch, 100 + i, 'the branch is the tapped answer own branch');
          st.confirmed = false;
          st.selection = -1;
        }
        // the gap between the first two rows answers nothing (no wrong-row bleed)
        const gapY = Math.trunc((rows[0].touch.y + rows[0].touch.h + rows[1].touch.y) / 2);
        assert.ok(gapY > rows[0].touch.y + rows[0].touch.h && gapY < rows[1].touch.y, 'the gap band exists');
        assert.equal(hitTestRoP5Choice(rows, Math.trunc(w / 2), gapY), -1);
      }
    }
  });

  it('getRoP5ChoiceRows: authored until the loop mounts the surface, placed after', () => {
    clearRoP5ChoiceSurface();
    assert.equal(getRoP5ChoiceRows(ROP5_SELECT_TWO), ROP5_CHOICE_ROWS.two);
    assert.equal(getRoP5ChoiceRows(ROP5_SELECT_THREE), ROP5_CHOICE_ROWS.three);
    const surf = setRoP5ChoiceSurface(358, 239);
    assert.deepEqual(surf, { width: 358, height: 239 });
    const placed = getRoP5ChoiceRows(ROP5_SELECT_TWO);
    assert.equal(placed[0].touch.y, 42);
    assert.equal(placed[1].touch.y, 131);
    assert.equal(placed[0].touch.x, 0);
    assert.equal(placed[0].touch.w, 358);
    assert.equal(hitTestRoP5Choice(placed, 179, 60), 0);
    assert.equal(hitTestRoP5Choice(placed, 179, 160), 1);
    clearRoP5ChoiceSurface();
  });

  it('placement fails closed on a bad mode or a bad surface', () => {
    assert.throws(() => placeRoP5ChoiceRows(2, 358, 239), /choice-mode/);
    assert.throws(() => placeRoP5ChoiceRows(0, 0, 239), /placement-surface/);
    assert.throws(() => setRoP5ChoiceSurface(1.5, 239), /placement-surface/);
  });
});

/* ---------------------------- P5-FC game-over ------------------------------ *
 * The op255 death popup as a finger-answerable screen. Every pin cites the
 * bytes re-read THIS session (record FC-gameover.md §1-§3): the popup is
 * cGameSmallPopupForm form 59 shown by `ShowPopup_CostToken` @0x176c28 type 5
 * (@0x176c54 `movs r1,#5`), YES=LeftBtn writes [0x240]=1 @0x176356 (sound
 * 124 @0x176346), NO=RightBtn writes 0 @0x1762fa (sound 125 @0x1762ea), the
 * ACT is a type-3 release inside (@0x1a067e gate @0x176320-24 — types 1/2
 * only swap the pressed sprite), the give-up leg is RunGameOverRetryScp
 * @0x142454 ([ev+0x23c]=1 @0x142468 + RunEventScript([ev+0x238]) @0x14247e)
 * and the YES leg is StartNetwork(0x1d) @0x1424e8 — refused by name.
 * -------------------------------------------------------------------------- */
describe('rop5-ui P5-FC game-over popup (op255, form 59, router screen)', () => {
  it('the small-popup wiring is the @0x105944 registration set (12 rows)', async () => {
    const m = await import('../src/ui/rop5/gameover.js');
    const rows = m.ROP5_SMALLPOPUP_WIRING;
    assert.equal(rows.length, 12, '5 draw + 7 keypress rows (OnConstruct @0x105944)');
    assert.deepEqual(rows.filter((r) => r.ev === 1).map((r) => r.reg), [76, 77, 78, 79, 80, 81, 82]);
    assert.deepEqual(rows.filter((r) => r.ev === 3).map((r) => r.reg), [0, 13, 19, 25, 66]);
    assert.deepEqual(
      rows.filter((r) => r.ev === 1).map((r) => r.panel),
      ['pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn', 'pnlTouch_CenterBtn',
        'pnlTouch_CashSendBtn', 'pnlTouch_CPI_Icon', 'pnlTouch_VoiceAllBuyBtn'],
    );
    assert.equal(rows.find((r) => r.panel === 'pnlTouch_LeftBtn').code, 0x1058fd);
    assert.equal(m.ROP5_FORM_SMALLPOPUP, 59, 'cBaseFormSmallPopup::ID @0x2b6048 == 59');
    assert.equal(m.ROP5_GAMEOVER_POPUP_TYPE, 5, 'ShowPopup_CostToken __StartUp type @0x176c54');
    assert.equal(m.ROP5_GAMEOVER_SOUND_YES, 124, 'movs r1,#0x7c @0x176346');
    assert.equal(m.ROP5_GAMEOVER_SOUND_NO, 125, 'movs r1,#0x7d @0x1762ea');
  });

  it('the view carries the op255 operands and names the runtime text lane', async () => {
    const m = await import('../src/ui/rop5/gameover.js');
    const v = m.createRoP5GameOverView({ retryScript: 1003, giveUpScript: 1004 });
    assert.equal(v.retryScript, 1003);
    assert.equal(v.giveUpScript, 1004);
    assert.equal(v.answer, null);
    assert.equal(v.closeAnswersNo, true, '[popup+0x1d5]==2 -> X answers NO @0x1763ae-ba');
    assert.match(v.textRefusal ?? '', /rop5-gameover-text-offset-runtime/, 'the pool field is runtime-computed (@0x1423ec)');
    const bad = m.createRoP5GameOverView({ retryScript: -7, giveUpScript: 1.5 });
    assert.equal(bad.retryScript, null, 'a non-integer id is refused to null, never a throw');
    assert.equal(bad.giveUpScript, null);
  });

  it('a REAL router tap on NO queues answerGameOverRetryGiveUp and closes (types 1/2 inert)', async () => {
    const { createRoP5FormRouter } = await import('../src/ui/rop5/router.js');
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 358, height: 239 } });
    const opened = router.vmOpen('gameover', { retryScript: 1003, giveUpScript: 1004, text: '다시 도전하시겠습니까?' });
    assert.equal(opened.opened, true, 'the screen mounts with the op255 model');
    const rows = router.rowsOf('gameover');
    const no = rows.find((r) => r.kind === 'no');
    assert.equal(no.panel, 'pnlTouch_RightBtn');
    assert.ok(rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239), 'every row rests inside the surface');
    // the press phase never answers (type 1 only swaps the sprite @0x17632a-2c)
    const press = router.press(no.rect.x + 2, no.rect.y + 2);
    assert.equal(press.handled, false, 'type 1 is not the ACT');
    // a release OUTSIDE is a no-op, not an answer
    const outside = router.release(no.rect.x - 100 >= 0 ? no.rect.x - 100 : 0, 0);
    void outside;
    assert.ok(router.stackOf().some((f) => f.screen === 'gameover'), 'still open: the release never landed inside');
    // the ACT: press + release INSIDE (type 3 @0x1a067e)
    router.press(no.rect.x + 2, no.rect.y + 2);
    const rel = router.release(no.rect.x + 2, no.rect.y + 2);
    assert.equal(rel.handled, true);
    assert.equal(rel.touchType, 3, 'release inside -> touch type 3 -> ACT (@0x1762e4)');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'gameover', verb: 'answerGameOverRetryGiveUp' }],
      'the CB leg for NO: RunGameOverRetryScp(false) @0x142454');
    assert.deepEqual(router.stackOf(), [], '__CloseForm @0x175f90: the frame leaves with its answer');
    // X answers the same give-up leg (CloseBtn @0x176375 with [0x1d5]==2 @0x1763ae-ba)
    const opened2 = router.vmOpen('gameover', { retryScript: 1, giveUpScript: 2, text: 't' });
    const x = opened2.rows.find((r) => r.panel === 'pnlTouch_CloseBtn');
    router.press(x.rect.x + 1, x.rect.y + 1);
    const rel2 = router.release(x.rect.x + 1, x.rect.y + 1);
    assert.equal(rel2.handled, true);
    assert.equal(rel2.panel, 'pnlTouch_CloseBtn', 'the X control sits above the card backdrop (z @0x19f45c)');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'gameover', verb: 'answerGameOverRetryGiveUp' }],
      'X on THIS popup answers NO (@0x1763ae-@0x1763ba)');
    assert.equal(opened2.screen, 'gameover');
  });

  it('a REAL tap on YES closes the popup and REFUSES by name — it never releases the park', async () => {
    const { createRoP5FormRouter } = await import('../src/ui/rop5/router.js');
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 358, height: 239 } });
    const opened = router.vmOpen('gameover', { retryScript: 1003, giveUpScript: 1004, text: 't' });
    const yes = opened.rows.find((r) => r.kind === 'yes');
    assert.equal(yes.panel, 'pnlTouch_LeftBtn');
    router.press(yes.rect.x + 2, yes.rect.y + 2);
    const rel = router.release(yes.rect.x + 2, yes.rect.y + 2);
    assert.equal(rel.handled, true, 'YES answers (answer=1 @0x176356)');
    assert.deepEqual(router.vmVerbs(), [], 'NO release verb is queued — the retry needs the 0x1d reply (@0x1424e8)');
    const refusals = router.logOf().filter((e) => e.fx === 'refusal').map((e) => String(e.reason));
    assert.ok(refusals.some((r) => /rop5-gameover-retry-charge-pending/.test(r) && /0x1424e8/.test(r)),
      `the YES leg names its network evidence (${refusals.join(' | ')})`);
    assert.ok(refusals.some((r) => /0x142528/.test(r)), 'the refusal cites the NetCB gate too');
    assert.deepEqual(router.stackOf(), [], 'the popup closed like the native (strb [0x240] + __CloseForm @0x176356-5a)');
  });

  it('the paint plan carries the strings and the dim behind the card', async () => {
    const m = await import('../src/ui/rop5/gameover.js');
    const view = m.createRoP5GameOverView({ retryScript: 1, giveUpScript: 2, text: '%d을(를) 사용해 재도전', cost: 2, labels: { yes: '예', no: '아니오' } });
    const rows = m.roP5GameOverRows(view, 358, 239);
    const plan = m.roP5GameOverPlan(view, rows);
    assert.equal(plan.shown, true);
    const texts = plan.ops.filter((o) => o.kind === 'text').map((o) => o.text);
    assert.ok(texts.includes('2을(를) 사용해 재도전'), 'the %d substitution uses the HOST-supplied cost only');
    assert.ok(texts.includes('예') && texts.includes('아니오'));
    assert.ok(plan.ops[0].color === 0xff000000, 'the card dim is black');
    assert.equal(m.formatGameOverText('%d 토큰', null), '— 토큰',
      'a missing cost drops the placeholder, never invents a number');
  });

  it('a closed/absent frame never throws and an inert panel refuses by name', async () => {
    const m = await import('../src/ui/rop5/gameover.js');
    const view = m.createRoP5GameOverView({});
    const rows = m.roP5GameOverRows(view, 960, 640);
    const card = rows.find((r) => r.kind === 'card');
    const r1 = m.roP5GameOverActivate(view, card);
    assert.equal(r1.fx[0].type, 'refusal');
    assert.match(r1.fx[0].reason, /rop5-gameover-row-inert/);
    const answered = { ...view, closed: true };
    assert.deepEqual(m.roP5GameOverRows(answered, 960, 640), [], 'a closed popup has no rows');
    const r2 = m.roP5GameOverActivate(answered, card);
    assert.equal(r2.fx[0].kind, 'gameover-already-closed', 'never a throw out of the touch path');
  });
});

/* ------------------------------ [p5-S05] P5-C02 ---------------------------- *
 * A router-mounted inquiry carries the ExitInquiryAns SET_26 result through
 * the `args`-bearing vm-verb (SelectCurAns @0x17f090 -> ExitInquiryAns
 * @0x140c80 -> RunEventScript(result,0,0,0) @0x140c94).
 * -------------------------------------------------------------------------- */
describe('rop5-ui [p5-S05] P5-C02 inquiry result verb', () => {
  it('the QuestBut release pauses timer 1; the [0xf0] end carries the SET_26 result', async () => {
    const { createRoP5FormRouter } = await import('../src/ui/rop5/router.js');
    const m = await import('../src/ui/rop5/inquiry.js');
    const router = createRoP5FormRouter({ forms: {}, surface: { width: 960, height: 640 } });
    const opened = router.vmOpen('inquiry', { question: 'Q?', timeMs: 5000 });
    assert.equal(opened.opened, true);
    router.vmSetView('inquiry', m.roP5InquirySetAnswers(
      router.vmViewOf('inquiry'),
      [34, 35, 36, -1, -1, -1, -1],
      [14, 15, 15, null, null, null, null],
    ));
    // [p5-S06] P5-C28: clear the quest-in intro so QuestBut is live.
    router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
    router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
    const row = router.rowsOf('inquiry').find((r) => r.panel === 'pnlQuestBut');
    const cx = row.rect.x + 2;
    const cy = row.rect.y + 2;
    router.press(cx, cy);
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true);
    assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [true] }],
      'ETimerPause(1,1) @0x17ea66');
    const t1 = m.roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(t1.stage, 'confirm', '[0x164] end -> state 4 @0x17f78a');
    const fx = m.roP5InquiryTick(m.roP5InquirySelectPopYesNo(t1, true).view).fx;
    assert.ok(fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveInquiryAns' && f.args[0] === 14),
      'the result rides the verb at the [0xf0] end (@0x17f0b6 SET_26 s16 -> @0x140c94)');
  });
});

describe('rop5-ui [p5-S06] P5-C26 subs chain through the real router', () => {
  it('clue -> state 5/6 -> CommonPopup type 1 NO/YES -> film -> S9 -> S13 loop -> AllTouch -> CloseSubs(n)', async () => {
    const { createRoP5FormRouter } = await import('../src/ui/rop5/router.js');
    const m = await import('../src/ui/rop5/inquiry.js');
    const { info, blobs } = await loadGameui();
    const forms = {};
    for (const f of parseRoP5Forms(info, blobs).forms) forms[f.formId] = f;
    const played = [];
    const router = createRoP5FormRouter({
      forms, surface: { width: 960, height: 640 }, audio: { playUiSound: (id) => played.push(id) },
    });
    const tap = (screen, panel, at = null) => {
      const row = (router.rowsOf(screen) ?? []).find((r) => r.panel === panel);
      assert.ok(row, `router row ${screen}/${panel}`);
      const x = row.rect.x + (at ? at.x : Math.floor(row.rect.w / 2));
      const y = row.rect.y + (at ? at.y : Math.floor(row.rect.h / 2));
      router.press(x, y);
      return router.release(x, y);
    };
    // One play-loop frame of the subs drain (boot.js): sound fx -> PlayUISoundFx,
    // popup fx -> ShowCommonPopup(type, text) through the router.
    const tick = () => {
      const n = m.roP5SubsTick(router.vmViewOf('subs'));
      router.vmSetView('subs', n);
      for (const f of n.fx) {
        if (f.type === 'sound') played.push(f.id);
        else if (f.type === 'popup') assert.equal(router.showScriptPopup(f.popupType, f.text, 0, 'subs').opened, true); // the boot drain owner tag
      }
      return n;
    };
    const stack = () => router.stackOf().map((f) => f.screen);
    assert.equal(router.vmOpen('subs', {
      idx: 0, n: 384, clueTexts: ['a', 'B', 'c', 'd', 'e'], clueAns: [0, 1, 0, 0, 0], answer: 1, meter: 2,
    }).opened, true);
    router.vmSetView('subs', m.roP5SubsReveal(m.roP5SubsSetQuestion(router.vmViewOf('subs'), 0, 'Q', 385, 386, 2), 5));
    // PressEachClue @0x180a14 (state 4, clue < shown) -> state 5 by a real release.
    tap('subs', 'pnlClue_00');
    assert.equal(router.vmViewOf('subs').stage, 'highlight');
    tap('subs', 'pnlClue_01'); // state 5 != 4: the gate @0x180a1c-22 drops it
    assert.equal(router.vmViewOf('subs').selected, 0, 'a tap during state 5 does not re-select');
    let n = null;
    for (let i = 0; i < 20; i += 1) n = tick();
    assert.equal(n.stage, 'confirm', 'state 5 (10 f) + state 6 (10 f) -> state 11');
    assert.deepEqual(stack(), ['subs', 'popup'], 'ShowCommonPopup(1) @0x180326 stacks form 8 over form 0x22');
    assert.deepEqual(router.rowsOf('subs'), [], 'no subs rows while the confirm popup is up');
    assert.deepEqual(played, [0x50], 'SetCommonType(1) open sound @0x12ed5e');
    // NO -> CommonPopup SelectYesNo(0): sound 82 @0x12e424, SetDead, Subs SetSubsState(4,0) @0x180ade.
    tap('popup', 'RightButton');
    assert.deepEqual(stack(), ['subs']);
    assert.equal(router.vmViewOf('subs').stage, 'answer');
    assert.deepEqual(played, [0x50, 82]);
    // Re-answer the same wrong clue and confirm YES.
    tap('subs', 'pnlClue_00');
    for (let i = 0; i < 20; i += 1) tick();
    assert.deepEqual(stack(), ['subs', 'popup']);
    tap('popup', 'LeftButton'); // the YES centre (A-01: anchored rest, no overlap)
    assert.deepEqual(stack(), ['subs']);
    let v = router.vmViewOf('subs');
    assert.equal(v.stage, 'film');
    assert.equal(v.correct, false, '[0x13a]=1 != [0x142]=0');
    assert.deepEqual(played, [0x50, 82, 0x50, 81, 0x54], 'popup YES 81 @0x12e424, then the wrong 0x54 @0x180acc');
    for (let i = 0; i < 10; i += 1) assert.equal(tick().stage, 'film');
    n = tick();
    assert.equal(n.stage, 'damage', 'the 11th film draw enters S9 @0x180936');
    assert.deepEqual(n.fx.filter((f) => f.type === 'subs-meter').map((f) => f.meter), [0], 'AddSubsDamage(2) at meter 2');
    for (let i = 0; i < 7; i += 1) assert.equal(tick().stage, 'damage');
    n = tick();
    assert.equal(n.stage, 'fail', 'the 8th poll with meter 0 -> SetSubsState(13,1) @0x18040c');
    assert.equal(played.at(-1), 0x70, 'S13 sound @0x18039c');
    assert.deepEqual(router.rowsOf('subs'), [], 'the [0x104] motion: [0x100] not yet shown, AllTouch inert');
    n = tick();
    assert.equal(n.phase, 'loop');
    assert.deepEqual(router.rowsOf('subs').map((r) => r.panel), ['pnlAllTouch']);
    tap('subs', 'pnlAllTouch'); // @0x180072-84 -> ChangeMotSpr(6,[0x108])
    v = router.vmViewOf('subs');
    assert.equal(v.phase, 'out');
    n = tick();
    assert.equal(n.stage, 'closed');
    assert.deepEqual(n.fx.map((f) => [f.type, f.verb ?? f.id]), [['vm-verb', 'resolveSubs'], ['run-event-script', 384]],
      'CloseSubs @0x180aec: SetDead first, then RunEventScript([0x11c])');
  });
});

/* ------------------------------ P5-FC QTE ---------------------------------- *
 * The form layer over the byte-settled verdict machine (EB §2): what the
 * player can SEE — press circle (radius per kind), countdown, gauge, and the
 * win/lose feedback — never a second opinion about who wins.
 * -------------------------------------------------------------------------- */
describe('rop5-ui P5-FC quick-time surface (form layer over the verdict machine)', () => {
  it('a tab tap inside the r=75 circle reads as WIN feedback and fires the win script id', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import('../src/render/rop5/minigame.js');
    const machine = createRoP5QteVerdict(
      { win: 9001, lose: 9002 },
      { kind: 'tab', cx: 179, cy: 119, durations: { 0: 1, 1: 30, 2: 2, 3: 2 } },
    );
    let s = q.roP5QteSurface(machine);
    assert.equal(s.phase, 'appear');
    assert.deepEqual(s.refusals, [], 'tab needs no refusal: verdict + radius settled (@0x11d3d1/@0x11d402)');
    let m = stepRoP5QteVerdict(machine); // appear budget 1 -> enter Current
    m = stepRoP5QteVerdict(m); // frames 1 >= 1 -> CURRENT
    s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'current');
    assert.equal(s.target.r, 75, 'tab radius @0x11d402 `movs r2,#0x4b`');
    assert.equal(s.timeLeftFrac, 1, 'budget 30, frames 0');
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-target');
    const act = q.roP5QteSurfaceActivate(s, rows[0], [179, 119]);
    assert.equal(act.fx[0].type, 'qte-press');
    assert.equal(act.fx[0].inside, true, 'circle test @0x11cd42 <= r^2');
    m = stepRoP5QteVerdict(m, { press: [179, 119] }); // -> Success
    s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'win', 'state 2 = __UpdateState_Success @0x11d330');
    m = stepRoP5QteVerdict(m);
    m = stepRoP5QteVerdict(m);
    m = stepRoP5QteVerdict(m); // success budget 2 -> terminal code 5
    s = q.roP5QteSurface(m);
    assert.equal(s.finished, true);
    assert.equal(s.terminalCode, 5, 'win terminal @0x11cd11 >= [6] -> 5');
    assert.equal(s.fired, 9001, 'RunEventScript([qte+0x20]) @0x11e562-66');
    assert.equal(s.feedback, 'win');
    const plan = q.roP5QtePlan(s, 358, 239);
    assert.ok(plan.ops.some((o) => o.kind === 'band' && o.color === 0xff00ff00), 'the player sees the WIN band');
  });

  it('a mistimed tap in the r=140 circle shows LOSE, and the window marker only lights in [5,29]', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import('../src/render/rop5/minigame.js');
    // enter CURRENT (appear budget 0 -> one step)
    let m = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 40, 2: 2, 3: 2 } },
    ));
    let s = q.roP5QteSurface(m);
    assert.equal(s.phase, 'current');
    assert.equal(s.target.r, 140, 'timing radius @0x11d486 `movs r2,#0x8c`');
    assert.equal(s.windowActive, false, 'frames 0 < windowLo 5 (@0x11d4ee subs #5)');
    for (let i = 0; i < 5; i += 1) m = stepRoP5QteVerdict(m);
    s = q.roP5QteSurface(m);
    assert.equal(s.windowActive, true, 'frames 5 is the window floor (@0x11d4ee-4f2)');
    // a miss OUTSIDE the circle is not a verdict (@0x11d490): stays current
    m = stepRoP5QteVerdict(m, { press: [200, 500] });
    assert.equal(q.roP5QteSurface(m).phase, 'current', 'a tap outside r=140 is ignored');
    // an in-circle tap inside the window WINS
    m = stepRoP5QteVerdict(m, { press: [200, 120] });
    assert.equal(q.roP5QteSurface(m).phase, 'win', 'in-window tap @0x11d4ec->@0x11d4b0');
    // --- a separate machine proves the OUT-OF-WINDOW in-circle tap FAILS ---
    let mm = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 40, 2: 2, 3: 2 } },
    ));
    mm = stepRoP5QteVerdict(mm, { press: [200, 120] }); // frames 1, in circle, before window
    assert.equal(q.roP5QteSurface(mm).phase, 'lose', 'an early in-circle tap is the mistime FAIL (@0x11d4be)');
    // --- and the plain timeout FAILS too ---
    let mt = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 7, lose: 8 },
      { kind: 'timing', cx: 200, cy: 120, durations: { 0: 0, 1: 2, 2: 0, 3: 0 } },
    ));
    mt = stepRoP5QteVerdict(mt); // frames 1
    mt = stepRoP5QteVerdict(mt); // frames 2
    mt = stepRoP5QteVerdict(mt); // frames 2 >= budget 2 -> FAIL @0x11d464-6a
    mt = stepRoP5QteVerdict(mt); // fail budget 0 -> terminal 6
    const st = q.roP5QteSurface(mt);
    assert.equal(st.feedback, 'lose');
    assert.equal(st.fired, 8, 'RunEventScript([qte+0x22]) @0x11e572-76');
    assert.equal(st.terminalCode, 6, 'lose terminal @0x11cd29 -> 6');
  });

  it('rush/release with no host rate: the gauge reads 0, NAMES the refusal, and never wins', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import('../src/render/rop5/minigame.js');
    const s = q.createRoP5QteSurface({ kind: 'rush', cx: 100, cy: 100, win: 1, lose: 2 }, {});
    assert.equal(s.gaugeFrac, 0);
    assert.ok(s.refusals.some((r) => /rop5-qte-verdict-rush-rate-host-published/.test(r)),
      'the win RULE (288 cap @0x11cd74) is settled, the rate is host-published (EB §2c)');
    let m = stepRoP5QteVerdict(createRoP5QteVerdict(
      { win: 1, lose: 2 },
      { kind: 'rush', cx: 100, cy: 100, durations: { 0: 0, 1: 500 } },
    ));
    for (let i = 0; i < 60; i += 1) m = stepRoP5QteVerdict(m, { press: [100, 100] });
    const fs = q.roP5QteSurface(m);
    assert.equal(fs.finished, false, 'bump 0 never fills the 288 gauge — an honest non-win');
    assert.equal(fs.gaugeFrac, 0);
  });

  it('the host centre + the op-derived rate make the rush readable AND winnable (P5-HC, @0x11cfbc/@0x11cd74/@0x11d72e-3a)', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const { createRoP5QteVerdict, stepRoP5QteVerdict } = await import('../src/render/rop5/minigame.js');
    // Exactly the machine the [p5-HA] boot arm builds once the host
    // `qteCenter` answers the collision centre ([elem+0xc]/[+0x10], art leg
    // @0x11d6f2) and the installer feeds the op-derived rate 288/u16@10:
    const m0 = createRoP5QteVerdict(
      { win: 9100, lose: 9200 },
      { kind: 'rush', cx: 260, cy: 200, durations: { 0: 0, 1: 1000, 2: 2, 3: 2 }, bumpPerFrame: 96 },
    );
    let s = q.roP5QteSurface(m0);
    assert.equal(s.pressRefused, null, 'the host centre settles the press geometry — the refusal clears');
    assert.deepEqual(s.refusals, [], 'centre + positive rate: NOTHING left to refuse ([p5-HC]: the rate claim was stale)');
    assert.equal(s.target.r, 140, 'rush collision radius @0x11cfbc `movs r2,#0x8c`');
    assert.equal(s.target.x, 260);
    assert.equal(s.target.y, 200);
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-target');
    assert.deepEqual({ x: rows[0].rect.x, y: rows[0].rect.y, w: rows[0].rect.w, h: rows[0].rect.h },
      { x: 120, y: 60, w: 238, h: 179 }, 'the row IS the clamped bbox of the winning circle');
    const act = q.roP5QteSurfaceActivate(s, rows[0], [260, 200]);
    assert.equal(act.fx[0].type, 'qte-press');
    assert.equal(act.fx[0].inside, true, 'the centre point passes the engine test @0x11cd42');
    let m = stepRoP5QteVerdict(m0); // APPEAR budget 0 -> CURRENT
    m = stepRoP5QteVerdict(m, { press: [260, 200] }); // gauge 96
    m = stepRoP5QteVerdict(m, { press: [260, 200] }); // gauge 192
    s = q.roP5QteSurface(m);
    assert.equal(s.gaugeFrac, 192 / 288, 'the gauge bar reads [elem+0x36]/288 (@0x11cd74 `cmp r2,#0x120`)');
    assert.equal(s.feedback, null, 'no verdict while the gauge runs');
    for (let i = 0; i < 8 && !m.finished; i += 1) m = stepRoP5QteVerdict(m, { press: [260, 200] });
    s = q.roP5QteSurface(m);
    assert.equal(s.finished, true);
    assert.equal(s.terminalCode, 5, 'gauge 288 arms Success (return 8) -> terminal code 5 @0x11cd11');
    assert.equal(s.fired, 9100, 'win script [qte+0x20] @0x11e562-66');
    assert.equal(s.feedback, 'win', 'the player SEES the win');
    const plan = q.roP5QtePlan(s, 358, 239);
    const circle = plan.ops.find((o) => o.kind === 'circle');
    assert.equal(circle.r, 140, 'the DRAWN circle is the collision circle: same centre, same radius');
    assert.ok(plan.ops.some((o) => o.kind === 'band' && o.color === 0xff00ff00), 'the WIN band @0x11e562-76');
  });

  it('the plan pins the engine dim (alpha 0x3c @0x11df1c-22) and the target circle cite', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const s = q.createRoP5QteSurface({ kind: 'tab', win: 1, lose: 2, xPct: 50, yPct: 50 }, { surfaceW: 358, surfaceH: 239 });
    assert.equal(s.target.x, 179, 'trunc(50*358/100) @0x11e072-98');
    assert.equal(s.target.y, 119);
    const plan = q.roP5QtePlan(s, 358, 239);
    const dim = plan.ops[0];
    assert.equal(dim.color, 0xff000000);
    assert.ok(Math.abs(dim.alpha - 60 / 255) < 1e-6, 'ROP5_QTE_DIM_ALPHA 0x3c');
    const circle = plan.ops.find((o) => o.kind === 'circle');
    assert.equal(circle.r, 75);
    assert.match(circle.addr, /0x11cd42/);
  });

  it('a surface with no attributed centre refuses by name and never throws', async () => {
    const q = await import('../src/ui/rop5/qte.js');
    const s = q.createRoP5QteSurface({ kind: 'timing', win: 1, lose: 2 }, { surfaceW: 358, surfaceH: 239 });
    assert.equal(s.target, null);
    assert.match(s.pressRefused, /rop5-qte-press-geometry-unsettled/);
    const rows = q.roP5QteRows(s, 358, 239);
    assert.equal(rows[0].kind, 'qte-notarget');
    const r = q.roP5QteSurfaceActivate(s, rows[0], [10, 10]);
    assert.equal(r.fx[0].type, 'refusal', 'data, not a throw');
    const slide = q.createRoP5QteSurface({ kind: 'slide', cx: 100, cy: 100 }, {});
    assert.ok(slide.refusals.some((x) => /rop5-qte-verdict-slide-checkpoint-geom-unsettled/.test(x)));
  });
});

