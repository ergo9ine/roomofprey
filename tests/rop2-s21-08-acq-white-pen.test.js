/** S21-08 — Acquisition overlay leaves the shared HFont pen white.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - EventMgr_drawEvtPopup @0x39f58:
 *     0x3a068: mvn r0, #0xff000000 (0x00ffffff)
 *     0x3a06c: bl HF_SetColor @0x52c50
 *   - NetMenu_drawBox @0x6abb8:
 *     0x6ac4c: bl HF_DrawTextAnchorH2 @0x15190 (inherits shared pen without HF_SetColor)
 *
 *  In the original APK, every acquisition popup sets the global HFont pen to white
 *  before drawing its message, and tail arrow blits leave that pen unchanged.
 *  In the port, createRoP2AcquisitionAdapter.paint() previously called
 *  paintRoP2Acquisition without updating ctx.hfPen.color, leaving the shared
 *  pen stale (e.g. #4c4c4c from an in-game Options frame).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function readU32LE(buf, addr) {
  return buf.readUInt32LE(addr);
}

function makeSurface(width, height) {
  return { width, height };
}

function makeFiller(count, surfaceFactory) {
  return Array.from({ length: count }, (_, i) => surfaceFactory(i));
}

test('S21-08 ELF words: EventMgr_drawEvtPopup unconditionally calls HF_SetColor with 0x00ffffff', () => {
  // EventMgr_drawEvtPopup @0x39f58
  // 0x3a068: mvn r0, #0xff000000 (0x00ffffff) -> e3e004ff
  assert.equal(readU32LE(BIN, 0x3a068), 0xe3e004ff, '0x3a068: mvn r0, #0xff000000 (0x00ffffff)');
  // 0x3a06c: bl HF_SetColor @0x52c50 -> eb0062f7
  assert.equal(readU32LE(BIN, 0x3a06c), 0xeb0062f7, '0x3a06c: bl HF_SetColor @0x52c50');
  // NetMenu_drawBox @0x6abb8
  // 0x6ac4c: bl HF_DrawTextAnchorH2 @0x15190 -> ebffa94d (inherits pen)
  assert.equal(readU32LE(BIN, 0x6ac4c), 0xebffa94d, '0x6ac4c: bl HF_DrawTextAnchorH2 (inherits white pen)');
});

test('S21-08: acquisition adapter paint updates shared ctx.hfPen to white', () => {
  const hfPen = { color: '#4c4c4c' };
  const fakeCtx = {
    save() {},
    restore() {},
    drawImage() {},
    fillText() {},
    fillRect() {},
    beginPath() {},
    closePath() {},
    stroke() {},
    fill() {},
  };

  const assets = {
    banks: {
      CMENU: makeFiller(16, () => makeSurface(13, 17)),
      GUI: makeFiller(15, (i) => {
        if (i === 14) return makeSurface(5, 3);
        if (i === 13) return makeSurface(13, 7);
        return makeSurface(11, 15);
      }),
    },
  };

  const ctx = {
    ctx: fakeCtx,
    hfPen,
    publish: () => {},
    session: {
      popupState: () => ({ type: 2, keywordId: 7 }),
      popupDismiss: () => {},
      gameFrameCount: 0,
    },
    assets: () => assets,
    content: () => ({
      keywords: [{ id: 7, subject: '서랍' }],
      textBanks: {
        't/T_GM': { entries: new Array(25).fill('키워드 입수') },
      },
    }),
  };

  const adapter = createRoP2AcquisitionAdapter(ctx);
  assert.equal(adapter.mount(), true);

  const audit = adapter.paint();
  assert.ok(audit, 'acquisition painted successfully');
  assert.equal(audit.penColor, '#ffffff');

  // ORIGINAL-BUG P2-S21-R4-08: EventMgr_drawEvtPopup leaves process-wide pen white
  assert.equal(ctx.hfPen.color, '#ffffff', 'ctx.hfPen.color should be updated to #ffffff');
});
