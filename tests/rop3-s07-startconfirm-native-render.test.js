/** S07-08: Start confirmations and result cards retain native animated scene and draw effects.
 *
 * Native evidence:
 * - StartMenu_RenderCommon @ 0x8e9e0: GameMenu_drawDefaultBg at 0x8e9ec; paper-ready gate (0x11) at 0x8ea00;
 *   MainMenu_drawTitle at 0x8ea10; subtitle, read-data (blend 3) and Yes/No draw with CMEFF cursor.
 * - RestartQ_Render @ 0x8e590: Background/paper gate at 0x8e59c..0x8e5b4; title at 0x8e5c0 and Yes/No pop.
 * - InitComp_Render @ 0x8e384: Background, paper gate, title, MainMenu_drawOkPop at 0x8e41c.
 * - RestartSaved_Render @ 0x8e42c: Background/paper/title and MainMenu_drawOkPop at 0x8e4c4.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { paintRoP3HfText, paintRoP3HfPage } from '../src/render/rop3/mainmenu.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';
import { createBitmapFont } from '../src/render/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

async function createBoot() {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle]); },
    drawImage(img, x, y) { ops.push(['drawImage', img.__id ?? 'unknown', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y, this.fillStyle]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  const renderer = {
    ctx,
    ops,
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: false,
  });
  return { boot, renderer, ops };
}

test('S07-08: boot.paintStartConfirm renders native animated scene, paper, title, read-data blend 3, and CMEFF cursor', async () => {
  const { boot } = await createBoot();

  assert.equal(typeof boot.paintStartConfirm, 'function', 'boot must expose paintStartConfirm');

  const kinds = ['restart', 'continue', 'gameinit', 'restartQ', 'restartSaved', 'initComp'];
  for (const kind of kinds) {
    const res = await boot.paintStartConfirm({
      kind,
      yesNoSel: 1,
      mainSel: 0,
      readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' },
    });
    assert.ok(res?.audit, `${kind}: must produce an audit`);
    const kindsSeen = res.audit.map((a) => a.kind);

    // 1. Animated background (TITLE sprite action 6)
    assert.ok(kindsSeen.includes('sprite'), `${kind}: draws must include sprites`);
    const titleBg = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE' && a.action === 6);
    assert.ok(titleBg, `${kind}: must include TITLE action 6 background sprite`);

    // 2. Ready paper (GMP sprite)
    const paperSprite = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'GMP');
    assert.ok(paperSprite, `${kind}: must include GMP paper sprite`);

    // 3. Main-menu title art (i/MGR_MM child)
    const mmTitle = res.audit.find((a) => a.kind === 'gbm');
    assert.ok(mmTitle, `${kind}: must include i/MGR_MM title art`);

    // 4. Animated CMEFF cursor
    const cmeff = res.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
    assert.ok(cmeff, `${kind}: must include CMEFF cursor sprite`);

    // 5. Read-data blend mode 3 and dmDrawRectRGB stroke border for data screens
    if (['restart', 'continue', 'gameinit'].includes(kind)) {
      const blendOp = res.audit.find((a) => a.kind === 'fillBlend' && a.mode === 3);
      assert.ok(blendOp, `${kind}: read-data must use blend mode 3 (DM_FillRectBlendingRGB @0x8e6c8)`);
      const strokeRect = res.audit.find((a) => a.kind === 'rectOutline' && a.w === 0xbc && a.h === 0x2e);
      assert.ok(strokeRect, `${kind}: read-data border must use dmDrawRectRGB 188x46 @0x8e6f4`);

      // 6. Top label anchor 1 (centered at CX+3 @0x8e800 / @0x8e8e0)
      const topLabel = res.audit.find((a) => a.kind === 'hftext' && a.x === 123 && a.y === 168);
      assert.equal(topLabel?.anchor, 1, `${kind}: top label must have anchor 1 @0x8e800`);
    }

    // 7. Body text centered at bodyY with anchor 1 (HF_DrawTextAnchorH2 @0x6f25c / @0x6f330)
    const bodyPage = res.audit.find((a) => a.kind === 'hfwrap');
    assert.ok(bodyPage, `${kind}: must have hfwrap body`);
    assert.equal(bodyPage.x, 120, `${kind}: body text must be centered at CX 120`);
    assert.equal(bodyPage.anchor, 1, `${kind}: body text must use anchor 1`);
    const expectedBodyY = ['restart', 'continue', 'gameinit'].includes(kind) ? 222 : kind === 'restartQ' ? 195 : kind === 'restartSaved' ? 193 : 185;
    assert.equal(bodyPage.y, expectedBodyY, `${kind}: body text must be at bodyY ${expectedBodyY}`);

    // 8. Result OK outline 0x37322a (@0x6f34c)
    if (kind === 'restartSaved' || kind === 'initComp') {
      const okText = res.audit.find((a) => a.kind === 'hftext' && a.x === 120 && a.y === 265);
      assert.equal(okText?.outline, 0x37322a, `${kind}: result OK outline must be 0x37322a`);
    }
  }

  // 6. Stepping frames animates CMEFF cursor
  boot.startMenuMoved();
  const f1 = await boot.paintStartConfirm({ kind: 'continue', yesNoSel: 1, mainSel: 0 });
  const f2 = await boot.paintStartConfirm({ kind: 'continue', yesNoSel: 1, mainSel: 0 });
  const cm1 = f1.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  const cm2 = f2.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.notEqual(cm1.cell, cm2.cell, 'CMEFF cursor cell must advance on successive frames');
});

test('S07-08: UI adapter tick calls titleNative.paintConfirm during confirm/message phases', async () => {
  const confirmPaints = [];
  const titleNative = {
    paint: () => 'title',
    key: () => 'menu',
    openStart: () => {},
    paintStart: () => ({ audit: [] }),
    paintMenu: () => ({ audit: [] }),
    paintConfirm: (opts) => {
      confirmPaints.push(opts);
      return { audit: [] };
    },
  };
  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: { titleOnPhase: () => {}, titleHasSave: () => true },
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  // Open main menu -> start menu -> continue confirmation
  title.openMainMenu();
  title.handleKey('OK'); // open start menu
  title.handleKey('OK'); // open continue confirm

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');

  // tick() must drive the native confirm painter
  title.tick(50);
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(confirmPaints.length >= 1, 'tick() must invoke titleNative.paintConfirm during confirm phase');
  assert.equal(confirmPaints[0].kind, 'continue', 'confirm kind must be continue');
});

test('S07-08: centered text origin matches native HF_GetWidth2 (sl = 1 initialization @0x62e64)', async () => {
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));
  const fontGlyphs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'), 'utf8'));
  const rawFont = createBitmapFont(fontGlyphs);

  const drawCalls = [];
  const font = {
    font: rawFont,
    layout: layoutRoP3Text,
    drawPage: (ctx, f, page, originX, originY, opts) => {
      drawCalls.push({ page, originX, originY });
      return drawRoP3Page(ctx, f, page, originX, originY, opts);
    },
  };
  const ctx = {
    fillStyle: '',
    fillRect() {},
  };

  // 1. Shipped first restart/continue line: bank 5 (t/T_MAINM), entry 6
  // Native HF_GetWidth2 @0x62e3c returns 144 (advance sum 143 + 1), drawing at 120 - (144 >> 1) = 48.
  const restartText = content.textBanks['t/T_MAINM'].entries[6];
  paintRoP3HfPage(ctx, {
    kind: 'hfpage',
    text: restartText,
    x: 120,
    y: 222,
    w: 220,
    lines: 4,
    from: 0,
    color: 0x37322a,
    anchor: 1,
  }, font);

  assert.equal(drawCalls.length, 2);
  assert.equal(drawCalls[0].originX, 48, 'first restart body line must draw at native X=48 (HF_GetWidth2 advance 143 + 1)');
  assert.equal(drawCalls[0].originY, 222);

  // 2. Shipped no-save label: bank 5 (t/T_MAINM), entry 42
  // Native HF_GetWidth2 @0x62e3c returns 56 (advance sum 55 + 1), drawing at 123 - (56 >> 1) = 95.
  drawCalls.length = 0;
  const noSaveText = content.textBanks['t/T_MAINM'].entries[42];
  paintRoP3HfText(ctx, {
    kind: 'hftext',
    text: noSaveText,
    x: 123,
    y: 168,
    color: 0xd2cbbd,
    anchor: 1,
  }, font);

  assert.equal(drawCalls.length, 1);
  assert.equal(drawCalls[0].originX, 95, 'no-save label must draw at native X=95 (HF_GetWidth2 advance 55 + 1)');
  assert.equal(drawCalls[0].originY, 168);
});

