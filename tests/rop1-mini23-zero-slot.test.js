/**
 * Literal original ARM histories, 8 captures per game:
 * scratch/rop1-audit-results/mini23-zero-slot-native-26dc1dd-20261003-v1/
 * id2/native.json SHA256 557b61710ab93c61d72141b183af30ee8e344340b919372600ecb9d43dd034ac
 * id3/native.json SHA256 005f21948aff51e751b4210f4f8c43f53dd25be07fc6c08a6ee437b96897ab8f
 * This regression asserts observed logical input/state ordering. The test is
 * not itself an original execution or full-pixel/physical-device proof.
 * V4 APK evidence (v6 host derivation pending W3/W5): GameSurface.onTouchEvent is DEX method 173 (code_off 0x3c4b8);
 * the Math.min(int,int) references for X/Y are at DEX offsets 0x3c576/0x3c5a0,
 * paired with Math.max lower-bound calls to clamp to 0..239/0..399 before
 * NativeBridge.touch. ARM32 MainFrame_setTouchPoint at 0x4df0c only declines an
 * overwrite when the stored X is positive (cmp/bxgt at 0x4df20/0x4df24);
 * MiniGame_checkTouchPoint at 0x53040 later consumes integer points. Thus a
 * negative X cannot reach the native path from Android; browser X=-1 is X=0.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
for (const id of [2, 3]) {
  // Approved ROP1-B20 (S06-07): the mounted puzzle/slate queue keeps X>=0
  // (native MainFrame_setTouchPoint 0x4df0c..0x4df28 only kept X>0), so the
  // later piece tap does not replace the stored zero point in the same frame.
  // Approved ROP1-B44 (S14-02): ID3 slate bounds subtract piece heights
  // (Gbm_getHeight 0x3f168: 24, 49, 94) instead of piece widths (Gbm_getWidth
  // 0x3f178: 43, 51, 97 in MiniGame_Initialize 0x55f80..0x56018), yielding
  // initial positions [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }].
  it(`Approved ROP1-B20 (S06-07): ID${id} consumes X=0 and does not apply a later point`, async () => {
    const env = createRasterMiniEnvironment(ROOT), session = new MiniGameSession({ id });
    let now = 100050, next = 0;
    const pending = new Map(), scheduler = {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(key) { pending.delete(key); },
    };
    const frame = (ms = 55) => {
      now += ms; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(now);
    };
    const parent = env.dom.document.createElement('div');
    const handle = mountMiniGame(parent, { session, nativeKeyRender: true, now: () => now, scheduler,
      assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    });
    try {
      const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
      assert.ok(canvas); await env.raster.settle(); frame(0);
      const tap = (x, y) => {
        for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
          clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });
      };
      const intro = canvas.toBuffer('image/png');
      tap(-1, 200); assert.equal(session.snapshot().popup, 0); frame();
      assert.equal(session.snapshot().popup, -1); assert.deepEqual(canvas.toBuffer('image/png'), intro);
      tap(0, 200); assert.equal(session.snapshot().popup, -1); frame();
      assert.equal(session.snapshot().popup, -1);
      const before = session.snapshot();
      tap(0, 200); tap(...(id === 2 ? [147, 187] : [120, 200]));
      assert.deepEqual(session.snapshot(), before); frame();
      if (id === 2) {
        assert.deepEqual(before.board, INITIAL);
        assert.deepEqual(session.snapshot().board, INITIAL, 'the later piece tap does not replace X=0');
      } else {
        assert.deepEqual(before.positions, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
        assert.deepEqual(session.snapshot().positions, before.positions, 'the later slate tap does not replace X=0');
      }
      const settled = session.snapshot(); frame(); assert.deepEqual(session.snapshot(), settled);
      tap(...(id === 2 ? [147, 187] : [120, 200])); frame();
      if (id === 2) {
        assert.deepEqual(session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2], 'once Render clears X=0, the next frame accepts a piece tap');
      } else {
        assert.deepEqual(session.snapshot().positions, [{ x: 39, y: 61 }, { x: 69, y: 97 }, { x: 23, y: 52 }], 'once Render clears X=0, the next frame centers layer 0 using ROP1-B44 height 24');
      }
    } finally { handle.destroy(); env.restore(); }
  });
}
