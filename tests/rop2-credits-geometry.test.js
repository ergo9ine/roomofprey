/** RoP2 render-pack STAFF ROLL (true-ending credits) geometry contract — the
 *  frozen scroll/timing table, the floor((16L+395)/3) threshold, band
 *  ys/alphas, the one-frame key impulse model, the interleaved draw-plan order,
 *  the music-cue DATA (this module plays nothing), and a fail-closed
 *  validator. Every number cited to assets/guest/libroomofprey2.arm32 via
 *  .analysis/rop2/spec-port/gameover.md (EventMgr_loadStaff 0x3baa4 /
 *  EventMgr_drawStaff 0x3b874 / EventMgr_keyStaff 0x395e8 / freeStaff 0x3b844). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_CREDITS_LCD,
  ROP2_CREDITS_ART,
  ROP2_CREDITS_TIMING,
  ROP2_CREDITS_MUSIC,
  rop2CreditsThreshold,
  createRoP2CreditsState,
  rop2CreditsStateAt,
  stepRoP2Credits,
  roP2CreditsKeyPress,
  describeRoP2CreditsDraw,
  rop2CreditsPlanAt,
  validateRoP2CreditsAssets,
  paintRoP2CreditsPlan,
} from '../src/render/rop2/credits.js';
import { rope2LineCount, layoutRoP2Text } from '../src/render/rop2/text.js';
import { rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';

const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const roll = contentJson.textBanks['t/T_S'].entries[0];
const L = rope2LineCount(roll, 240);

const fakeAssets = (overrides = {}) => ({
  font: { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 },
  ...overrides,
});

test('t/T_S binding: one entry, staff markup, manifest record 1108', () => {
  assert.equal(ROP2_CREDITS_ART.textBank, 't/T_S'); // str 0x86008 (Text_loadText slot 5)
  assert.equal(ROP2_CREDITS_ART.textSlot, 5); // 0x3babc mov r0,#5
  assert.equal(ROP2_CREDITS_ART.entry, 0);
  assert.equal(ROP2_CREDITS_ART.nativeBytes, 487); // 493 B record, entry at byteOffset 6
  const rec = manifest.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 493);
  assert.equal(contentJson.textBanks['t/T_S'].count, 1); // EXACTLY one entry — no RoP1 'THE END' phase, no phase-2 fade
  assert.ok(roll.startsWith('|STAFF&;;') && roll.includes('진승호') && roll.includes('Agatha Christie') && roll.includes('S.S.Van Dine'));
  assert.equal(roll.length, 415); // CP949 487 bytes decode to 415 chars
});

test('timing table pinned to EventMgr_loadStaff 0x3baa4-0x3bb6c', () => {
  assert.equal(ROP2_CREDITS_TIMING.scrollY0, 400); // em+0x4b8 = _lcdG[0x4e] (0x3bb04)
  assert.equal(ROP2_CREDITS_TIMING.normalStep, 3); // 0x3bafc / 0x3bb00
  assert.equal(ROP2_CREDITS_TIMING.fastStep, 15); // 0x3bae8 mov #0xf
  assert.equal(ROP2_CREDITS_TIMING.fastProgressBonus, 5); // += 15/3 (0x3b90c cmp path)
  assert.equal(ROP2_CREDITS_TIMING.heightHan, 11); // onStartApp 0x2e6c8 mov ip,#0xb
  assert.equal(ROP2_CREDITS_TIMING.bandHeight, 26); // 400/15 via magic 0x88888889 asr#3 (0x3b88c)
  assert.deepEqual({ ...ROP2_CREDITS_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.equal(ROP2_CREDITS_TIMING.textX, 120); // 0x3b96c
  assert.equal(ROP2_CREDITS_TIMING.textWidth, 240); // 0x3b974 _lcdG[0x4c]
  assert.equal(ROP2_CREDITS_TIMING.textColor, '#ffffff'); // HF_SetColor 0x00FFFFFF (0x3b930)
});

test('band tables + threshold formula (0x3b9ac-0x3b9f4, 0x3bb44 mla)', () => {
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopYs), [0, 26, 52, 78]);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]); // #0x64, -10/row, floor #0x3c
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomYs), [296, 322, 348, 374]); // 400-4*26+i*26
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]); // 150 - topAlpha
  assert.equal(rop2CreditsThreshold(40), Math.floor((16 * 40 + 395) / 3)); // 345
  assert.equal(rop2CreditsThreshold(40), 345);
  assert.equal(rop2CreditsThreshold(L), Math.floor((16 * L + 395) / 3));
  assert.throws(() => rop2CreditsThreshold(0), /bad line count/);
});

test('draw plan: first frame scrolls BEFORE painting (y=397), ops fill → centred white roll → 8 bands top/bottom interleaved', () => {
  const st = createRoP2CreditsState({ text: roll });
  assert.equal(st.scrollY, 400);
  assert.equal(st.lineCount, L); // 103 with the port's own HF-parity wrap
  assert.equal(st.threshold, rop2CreditsThreshold(L));
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(st).state);
  assert.equal(plan.scrollY, 397);
  assert.equal(plan.progress, 1);
  const kinds = plan.draws.map((d) => d.kind);
  assert.deepEqual(kinds, ['fill', 'roll-text', 'band', 'band', 'band', 'band', 'band', 'band', 'band', 'band']);
  const text = plan.draws[1];
  assert.deepEqual([text.x, text.y, text.width, text.align, text.color], [120, 397, 240, 'center', '#ffffff']);
  assert.equal(text.text, roll); // the exact host-supplied string, untouched
  const bands = plan.draws.slice(2);
  assert.deepEqual(bands.map((b) => [b.y, b.alphaPct]), [
    [0, 100], [296, 50], [26, 90], [322, 60], [52, 80], [348, 70], [78, 70], [374, 80],
  ]); // top-then-bottom per i, exactly the native loop order — PERCENT slots (DM_FillRectAlphaRGB @0x33d14 @0x3b9d8)
});

test('key impulse: one 15px jump + progress 5, step resets to 3 the NEXT frame (0x395e8 / 0x3b90c)', () => {
  const st = createRoP2CreditsState({ text: roll, lineCount: 40 });
  const f1 = stepRoP2Credits(st).state; // y 397
  const keyed = roP2CreditsKeyPress(f1).state;
  assert.equal(keyed.step, 15);
  const f2 = stepRoP2Credits(keyed).state;
  assert.equal(f2.scrollY, 397 - 15); // 382
  assert.equal(f2.progress, 1 + 5);
  assert.equal(f2.step, 3); // impulse consumed, never permanent
  const f3 = stepRoP2Credits(f2).state;
  assert.equal(f3.scrollY, 382 - 3);
  assert.equal(f3.progress, 7);
});

test('completion: free at progress >= threshold (s16 compare 0x3ba4c), done never re-steps', () => {
  const args = { text: 'a;b;c;d', lineCount: 40 }; // threshold 345
  const r = rop2CreditsStateAt(args, 344);
  assert.equal(r.progress, 345);
  assert.equal(r.done, true);
  assert.equal(r.active, 0); // em+0x4b4 = 0 → tickMovie case26 (0x3df14) unblocks the script
  const again = stepRoP2Credits(r);
  assert.equal(again.state.progress, 345); // dead roll never keeps stepping
  assert.deepEqual(again.events, []);
  assert.equal(roP2CreditsKeyPress(r).accepted, false);
});

test('rop2CreditsPlanAt is time-parameterised at the host gameTickMs and matches the stepped machine', () => {
  const args = { text: roll };
  const p0 = rop2CreditsPlanAt(args, 0, { gameTickMs: 50 });
  assert.equal(p0.scrollY, 397);
  const p10 = rop2CreditsPlanAt(args, 10 * 50 + 17, { gameTickMs: 50 }); // floors to frame 10
  assert.equal(p10.scrollY, 400 - 3 * 11);
  const pKey = rop2CreditsPlanAt(args, 2 * 50, { gameTickMs: 50, keyElapsedMs: [1 * 50] });
  assert.equal(pKey.scrollY, 400 - 3 - 15 - 3); // frames: 3, 15(impulse), 3
  assert.equal(pKey.progress, 1 + 5 + 1);
});

test('music cue is DATA only: bgm 13 armed by script op66, released by op24; the module plays nothing (0x3ef8c has no SM_*)', () => {
  assert.equal(ROP2_CREDITS_MUSIC.cue.bgmId, 13); // scene124 chunk1 offset 0 op66(13)
  assert.equal(ROP2_CREDITS_MUSIC.cue.asset, 'snd/S_BG_13.ogg');
  assert.match(ROP2_CREDITS_MUSIC.releaseCue.via, /scene125 chunk0 offset 298/); // op24 after op70(25)
  assert.match(ROP2_CREDITS_MUSIC.policy, /never start/);
});

test('validator fails closed: missing font, malformed band, foreign plan — never silently draws nothing', () => {
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: roll })).state);
  assert.equal(validateRoP2CreditsAssets(plan, fakeAssets()), true);
  assert.throws(() => validateRoP2CreditsAssets(plan, fakeAssets({ font: {} })), /never substitute a system font/);
  assert.throws(() => validateRoP2CreditsAssets({ ...plan, draws: plan.draws.slice(0, 2) }, fakeAssets()), /8 bands, got 0/);
  assert.throws(() => validateRoP2CreditsAssets({ ...plan, draws: [...plan.draws, { kind: 'wat' }] }, fakeAssets()), /unknown op wat/);
  assert.throws(() => validateRoP2CreditsAssets({ kind: 'x' }, fakeAssets()), /not a rop2 credits plan/);
  const broken = { ...plan, lineCount: 999 };
  // audit title-lcd-device-baked: the message now shows the live-lcdH form of the
  // same floor((16L + H - 5)/3) (@0x3bb04 strh of _lcdG[0x4e]); at the reference H=400
  // this is numerically floor((16*999+395)/3). A move back to a bare baked 395
  // re-asserts one device's word as if it were code.
  assert.throws(() => validateRoP2CreditsAssets(broken, fakeAssets()), /threshold .* != floor\(\(16\*999\+400-5\)\/3\)/);
  assert.throws(() => createRoP2CreditsState({ text: null }), /host must supply the exact t\/T_S/);
});

test('painter replays the plan against a 2D context: black fill, per-line centred glyphs via the host font trio, 8 band rects', () => {
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
  };
  const glyphs = [];
  const font = {
    font: {
      drawGlyph: (c2, ch, x, y) => { glyphs.push([ch, x, y]); },
    },
    layout: layoutRoP2Text,
    drawPage: (c2, f, page, x, y) => {
      let n = 0;
      for (const line of page.lines) for (const it of line.items) { f.drawGlyph(c2, it.char, x + it.drawX, y, it.color); n += 1; }
      return n;
    },
  };
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: 'ab;cd' })).state);
  const audit = paintRoP2CreditsPlan(ctx, plan, fakeAssets({ font }));
  assert.equal(audit.lines, plan.lineCount);
  assert.equal(audit.bands, 8);
  assert.equal(calls[0][0], 'fillRect'); // black clear first
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 374 && c[6] === 80 / 100), 'last bottom band (374) at 80 PERCENT = globalAlpha 0.8 — old /255 painted 0.314');
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 0 && c[4] === 26 && c[6] === 1), 'first top band (240x26 at y=0) fully opaque (alphaPct 100 — old /255: 0.392)');
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[2] === 296 && c[6] === 0.5), 'first bottom band 50 PERCENT = 0.5 (old /255: 0.196)');
  assert.ok(glyphs.length > 0 && glyphs.some((g) => g[0] === 'a'));
});

test('ALPHA DOMAIN guard: band alphas are PERCENTs reaching DM_FillRectAlphaRGB @0x33d14 (0x3b9d8 bl) — validator + guard reject the byte domain (no clamp: 0xff wraps to 138)', () => {
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(createRoP2CreditsState({ text: roll })).state);
  for (const d of plan.draws.filter((x) => x.kind === 'band')) {
    assert.ok(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= 100, `${d.alphaPct} must be an integer percent`);
  }
  assert.equal(rop2AlphaFraction(plan.draws[2]), 1); // top band 0: 100 PERCENT → fully opaque (old /255: 0.392)
  assert.equal(rop2AlphaFraction({ alphaPct: 70 }), 0.7);
  assert.throws(() => rop2AlphaFraction({ alphaPct: 0xff }), /not an integer PERCENT 0\.\.100/);
  const scrambled = { ...plan, draws: plan.draws.map((d) => (d.kind === 'band' ? { ...d, alphaPct: 0xff } : d)) };
  assert.throws(() => validateRoP2CreditsAssets(scrambled, fakeAssets()), /not an integer PERCENT 0\.\.100/);
});
