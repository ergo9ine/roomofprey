import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutMiniPopupText, paintMiniPopup } from '../src/minigames/popup.js';
import { INSTRUCTION_TEXTS, APPROVED_POPUP_TEXT_OVERRIDES } from '../src/minigames/constants.js';
import { readMiniPopupTexts, layoutMiniPopupBytes, cp949BytesOfText } from '../tools/rop-audit/rop1-mini-popup-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { HOST_NAMES, createMiniExitDom, createMiniExitHost, loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { resolve } from 'node:path';
import { verifyPopupPrimitive } from '../tools/rop-audit/rop1-mini-popup-pixel-cpu-audit.mjs';

test('every production popup glyph position matches independently decoded original H2 layout', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const native = readMiniPopupTexts(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  // Declared approved differences (ROP1-B318/B319): bundled strings accept
  // exactly the APPROVED_POPUP_TEXT_OVERRIDES corrections, attributed.
  const expected = native.entries.map(e => e.text);
  for (const [i, d] of Object.entries(APPROVED_POPUP_TEXT_OVERRIDES ?? {})) {
    assert.equal(INSTRUCTION_TEXTS[Number(i)], d.corrected, `Declared popup ${i} (${d.approved}) is truthful`);
    expected[Number(i)] = d.corrected;
  }
  assert.deepEqual(INSTRUCTION_TEXTS, expected);
  for (const row of native.entries) {
    // Declared entries are laid out from the CP949 bytes of the
    // corrected string with the tool's independent byte model (never
    // skipped, never from the port's own layout function); other
    // entries use the VFS bytes.
    const declared = (APPROVED_POPUP_TEXT_OVERRIDES ?? {})[row.id];
    const servedText = INSTRUCTION_TEXTS[row.id];
    const bytes = declared ? cp949BytesOfText(servedText) : row.bytes;
    for (const y of [149, 182, 197]) {
      const expGlyphs = layoutMiniPopupBytes(bytes, 80, y, 85).glyphs.map(({ ch, x, y }) => ({ ch, x, y }));
      assert.deepEqual(layoutMiniPopupText(servedText, 80, y, 85), expGlyphs);
    }
  }
});

test('popup refuses missing original font/arrow before painting and never substitutes system text', () => {
  const ctx = { save() { assert.fail('missing art must fail before paint'); } };
  assert.equal(paintMiniPopup(ctx, { id: 0, popup: -1 }), false);
  assert.throws(() => paintMiniPopup(ctx, { id: 0, popup: 0 }), /bitmap font/);
  assert.throws(() => paintMiniPopup(ctx, { id: 0, popup: 0 }, { font: { drawGlyph() {} } }), /child4/);
});

test('popup draws integer border and original glyphs; arrow is one pixel up only on phase1 modulo6', () => {
  for (const frame of [0, 1, 2, 6, 7, 1000, 1001]) {
    const rectangles = [], glyphs = [], arrows = [], arrow = {};
    const ctx = { canvas: { width: 240, height: 400 }, globalAlpha: 1, save() {}, restore() {},
      getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }, putImageData() {},
      fillRect(...r) { rectangles.push(r); }, fillText() { assert.fail('system text is forbidden'); },
      drawImage(...args) { arrows.push(args); } };
    paintMiniPopup(ctx, { id: 4, popup: 0 }, { frame, arrow, font: { drawGlyph(ctx, ch, x, y, color) { glyphs.push({ ch, x, y, color }); } } });
    assert.deepEqual(rectangles, [[70, 137, 100, 1], [70, 256, 100, 1], [70, 138, 1, 118], [169, 138, 1, 118]]);
    assert.ok(glyphs.length > 30); assert.equal(glyphs.some(g => g.ch === ';'), false);
    assert.deepEqual(arrows, [[arrow, 158, 246 - (frame % 6 === 1 ? 1 : 0)]]);
  }
});

test('mounted popup announces missing font/arrow and arrow decode failure, not normal loading', async () => {
  const root = resolve(import.meta.dirname, '..'), m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  for (const mode of ['font', 'arrow', 'decode']) {
    const env = createMiniExitDom(root); let h;
    try {
      if (mode === 'decode') globalThis.Image = class {
        set src(url) { Promise.resolve().then(() => this.onerror?.(new Error(url))); }
      };
      h = createMiniExitHost(host, m, env, 4, { beforeMount(c) {
        if (mode === 'font') c.bitmapFont = null;
        if (mode === 'decode') c.childItems = name => name === 'p/RMGC'
          ? [null, null, null, null, { url: '/synthetic-decode-failure', format: 'png' }] : [];
      } });
      const has = text => h.walk(e => e.textContent?.includes(text)).length > 0;
      if (mode === 'decode') {
        assert.equal(has('원본 팝업 화살표를 불러오지 못했습니다.'), false, 'pending image is not a load failure');
        for (let i = 0; i < 8; i++) await Promise.resolve();
      }
      h.advanceFrame(0);
      assert.equal(has(mode === 'font' ? '원본 팝업 글꼴이 없습니다.' : '원본 팝업 화살표를 불러오지 못했습니다.'), true);
    } finally { h?.close(); env.restore(); }
  }
});

test('popup CPU verifier resolves only an exact read-only framebuffer-pointer observation', () => {
  const commands = [{ read: { symbol: '_lcdG', size: 4 } },
    { call: 'DM_FillRectRGB', args: [{ indirect: { symbol: '_lcdG' } }, 0, 0, 240, 400, 56, 132, 216] }];
  const native = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
    calls: [{ name: 'DM_FillRectRGB', args: [0x30001000, 0, 0, 240, 400, 56, 132, 216], at_ms: 100000 }],
    observations: [{ read: commands[0].read, hex: '00100030' }, { call: 'DM_FillRectRGB', r0: 0 }] };
  verifyPopupPrimitive(native, commands);
  for (const mutate of [n => n.observations[0].hex = '00000000', n => n.observations[0].hex = '0010',
    n => n.calls[0].args[0]++, n => n.calls[0].at_ms++, n => n.observations.reverse()]) {
    const bad = structuredClone(native); mutate(bad); assert.throws(() => verifyPopupPrimitive(bad, commands));
  }
});
