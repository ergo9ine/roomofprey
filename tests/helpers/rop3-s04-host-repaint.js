/** Harness for the S04 round-2 review pins: executes the EXACT production
 *  host functions that continue an input-only repaint.
 *
 *  The reviewed defect lives in the host continuation after a player key:
 *  `rop3WaitKeySync` / `routeRoP3LogicalTap` call `rop3AdvanceDialogueTap`
 *  (EventMgr_keyPressedInTextBox @0x48c0c state mutation only) and then
 *  `rop3RepaintAfterTap`, which paints the room through
 *  `rop3PaintRoomAndDialogue`. Native @0x48c88-@0x48c90 (reveal) and
 *  @0x48c84 (close -> EventMgr_initTextBox @0x48b8c) do not call Render,
 *  Map_procMovingCamera (@0x4c018/@0x4c250) or Map_drawMap's object step
 *  (@0x83c1c-@0x83c48); those belong to the next timer frame.
 *
 *  The functions are sliced from `src/app.js` (the production source) and run
 *  in `vm` with a REAL pack-3 boot facade plus the small host bindings they
 *  close over. No behaviour is re-implemented here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { rop3DialoguePageView, rop3DialogueAdvance } from '../../src/packs/rop3/core/boot.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = [
  'rop3PaintRoomAndDialogue',
  'rop3RepaintAfterTap',
  'rop3AdvanceDialogueTap',
  'syncRoP3DialoguePaging',
  'rop3DialogueKey',
];

/** The exact production declarations, in source order. */
export function extractRoP3RepaintSource(source = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8')) {
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && EXTRACT.includes(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  for (const name of EXTRACT) if (!found.has(name)) throw new Error(`missing production function ${name}`);
  return EXTRACT.map((name) => found.get(name)).join('\n');
}

/** Run the sliced host continuation functions over a real `boot` facade. */
export function createRoP3RepaintHost(boot) {
  const canvas = { dataset: {} };
  const context = {
    rop3: boot,
    canvas,
    rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop3DialogueBlinkFrame: 0,
    rop3WaitFrameRepainted: false,
    rop3DialoguePageView,
    rop3DialogueAdvance,
    // host bindings the two painters close over (observers / catalog reads);
    // the room draw itself is the production boot facade above.
    publishRoP3VmState: () => {},
    publishRoP3RoomStats: () => {},
    paintRoP3HudBandFromLoop: async () => {},
    rop3ShellCatalog: () => null,
    getCharName: () => null,
  };
  const api = vm.runInNewContext(
    `${extractRoP3RepaintSource()}\n;({ rop3PaintRoomAndDialogue, rop3RepaintAfterTap, rop3AdvanceDialogueTap, syncRoP3DialoguePaging, getPaging: () => rop3DialoguePaging });`,
    context,
    { filename: 'src/app.js#rop3-repaint-host' },
  );
  const rawPaint = api.rop3PaintRoomAndDialogue;
  api.rop3PaintRoomAndDialogue = async (text, opts) => {
    if (opts?.animate !== false && boot.session) {
      boot.session._hostFrameSeq = (boot.session._hostFrameSeq ?? 0) + 1;
    }
    if (opts?.elapsedMs !== undefined && boot.session) {
      const origHeld = boot.session.heldRenderFrame;
      boot.session.heldRenderFrame = () => origHeld.call(boot.session, opts.elapsedMs);
      try {
        return await rawPaint(text, opts);
      } finally {
        boot.session.heldRenderFrame = origHeld;
      }
    }
    return rawPaint(text, opts);
  };
  return { ...api, context, canvas };
}
