import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Surface S06-02: The bag and GameMenu miss their opening render; the bag also skips frame zero
 * Native rules:
 * - QuickMenu_initFrame @0x87e64 calls MainFrame_InitFrame @0x6e4c8 resetting frame word to 0.
 * - GameFrame_Process @0x51e64 KeyProc opens menu.
 * - MainFrame_Render @0x6e654 calls newly installed QuickMenu_Render @0x89b6c without second Process.
 * - QuickMenu_Render reads frame 0..2: Y = 5*frame - 103. First render is Y = -103 (frame 0).
 * - GameMenu_OnMsgOpen @0x59108 sets UI 1 and installs its Render; MainFrame_Render invokes it immediately.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');

test('S06-02: rop3QmCapture triggers opening QuickMenuSlice with frame 0 upon snapshot resolution', () => {
  // rop3QmCapture must trigger rop3QuickMenuSlice on firstPaint
  assert.match(
    appSrc,
    /function rop3QmCapture\(\) \{\s*const leaf = rop3Shell\.leaf;\s*rop3\.captureQuickMenuSnapshot\(\)\s*\.then\(\(snap\) => \{\s*if \(rop3Shell\.leaf === leaf && leaf\) \{\s*leaf\.qmSnapshot = snap;\s*if \(leaf\.qm\?\.firstPaint\) \{\s*rop3QuickMenuSlice\(0\);/,
    'rop3QmCapture must trigger opening rop3QuickMenuSlice(0) when snapshot resolves with firstPaint true'
  );
  // rop3QuickMenuSlice must preserve frame 0 on firstPaint without advancing mainFrameProcess
  assert.match(
    appSrc,
    /if \(q\.firstPaint\) \{\s*q\.firstPaint = false;\s*q\.frame = 0;\s*\} else \{\s*q\.frame = rop3\.session\.mainFrameProcess\(\);\s*\}/,
    'rop3QuickMenuSlice must draw frame 0 on firstPaint and only advance mainFrameProcess on subsequent frames'
  );
});

test('S06-02: rop3OpenGameMenu triggers opening rop3GameMenuSlice upon snapshot resolution', () => {
  const currentAppSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.match(
    currentAppSrc,
    /capture = rop3\.captureGameMenuSnapshot\(\{ elapsedMs: menuPend \}\);[\s\S]*?Promise\.resolve\(capture\)\s*\.then\(\(snap\) => \{\s*menuRef\.snapshot = snap;\s*if \(rop3Shell\.menu === menuRef && menuRef\.firstPaint && typeof rop3GameMenuSlice === 'function'\) \{\s*rop3GameMenuSlice\(\);/,
    'rop3OpenGameMenu must trigger opening rop3GameMenuSlice() when snapshot resolves'
  );
});

test('S06-02: rop3QuickMenuSlice first paint executes frame 0 (Y=-103), second paint advances to frame 1', async () => {
  const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
  const { ROP3_PACK } = await import('../src/game/registry.js');
  const vm = await import('node:vm');
  const { createRequire } = await import('node:module');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

  let fnSource = '';
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3QuickMenuSlice') {
      fnSource = appSrc.slice(...node.range);
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) val.forEach(walk);
      else if (val?.type) walk(val);
    }
  })(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.resetMainFrameCount();

  const q = { frame: 0, firstPaint: true };
  const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
  const dataset = {};
  const painted = [];
  const ctx = {
    rop3Shell: { leaf },
    rop3QmBusy: false,
    rop3: {
      session: s,
      paintQuickMenu: async (args) => {
        painted.push(args.q.frame);
        return { audit: null, calls: [] };
      },
    },
    canvas: { dataset },
    rop3Content: null,
  };

  vm.runInContext(`${fnSource}\nglobalThis.slice = rop3QuickMenuSlice;`, vm.createContext(ctx));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  // First paint: opening render at frame 0
  ctx.slice(0);
  await settle();
  assert.equal(painted[0], 0, 'first painted frame must be 0 (Y=-103)');
  assert.equal(dataset.rop3QmFrame, '0', 'dataset.rop3QmFrame must be 0 on opening render');

  // Second paint: scheduled render at frame 1
  ctx.slice(50);
  await settle();
  assert.equal(painted[1], 1, 'second painted frame must advance to 1 (Y=-98)');
  assert.equal(dataset.rop3QmFrame, '1', 'dataset.rop3QmFrame must be 1 on second render');
});
