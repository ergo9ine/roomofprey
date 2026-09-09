/** S14-04: the first keyboard row selection starts the STimer at the key event.
 *
 * EventMgr_KeyPressed @0x4964c: for UP/DOWN with the "none" cursor
 * (cursor == row count) 0x49710-0x49714 branches to 0x49848, stores row 0
 * (@0x4984c) and, while the STimer is paused, calls EventMgr_STimerPause(0)
 * immediately (@0x49850-0x49860). EventMgr_STimerPause @0x4288c stores
 * MC_knlCurrentTime as the 64-bit start (@0x428c8-0x428d0), so the first draw
 * after the key charges the key-to-frame interval. EventMgr_drawSTimer
 * @0x48d64 floors the remaining seconds and commits the cursor row at zero
 * (@0x48ea4 setSelectOkKey).
 *
 * Reproduced on the shipment's scene2/function5 shape: op87 with a 20 s
 * limit, DOWN at 1110 ms and 52 ms frames starting at 1156 ms. ARM expires on
 * the frame at 20136 ms (elapsed 19026 ms, floor remaining 0, switch 36 = 1);
 * the draw-time resume leaves 1020 ms and stays open.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const selectMethodSnippets = [];
function walk(node) {
  if (!node?.type) return;
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) {
      if (p.key?.name && p.key.name.startsWith('select')) {
        selectMethodSnippets.push(appSrc.slice(...p.range));
      }
    }
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(ast);

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

function openSelect(hex) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  return session;
}

function extractProductionRop3Session(session) {
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null },
    rop3OpenGameMenu: () => 'menu',
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`globalThis.sessionSeam = { ${selectMethodSnippets.join(',\n')} };`, ctx);
  return ctx.sessionSeam;
}

function adapterFor(session, keyAtMs) {
  const sessionSeam = extractProductionRop3Session(session);
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: sessionSeam, now: () => keyAtMs,
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  adapter.mount();
  return { adapter, sessionSeam };
}

test('[S14-04] first UP/DOWN unpauses the choice clock at the key event', () => {
  // op87 [20 s, labels 44/45/46, switch base 9] = the shipped battle shape.
  const session = openSelect('57142c2d2e09');
  assert.equal(session.select.timerTotalSec, 20);
  assert.equal(session.select.selected, session.select.options.length, 'setSelect opens on the none cursor');
  assert.equal(session.select.timerPaused, true, 'the STimer is armed paused');

  const { adapter, sessionSeam } = adapterFor(session, 1110);
  assert.equal(typeof sessionSeam.selectTimerStart, 'function', 'selectTimerStart exposed on rop3Session');
  assert.equal(adapter.handleKey('down'), 'shift:first');
  assert.equal(session.select.selected, 0, 'strh 0 @0x4984c');
  assert.equal(session.select.timerPaused, false, 'STimerPause(0) ran at the key event');
  assert.equal(session.select.timerPendingStartMs, 1110, 'MC_knlCurrentTime start @0x428c8-0x428d0');

  // 52 ms frames, the first at 1156 ms (46 ms after the key).
  for (let t = 1156; t <= 20084; t += 52) {
    session.tick(52, t);
    if (t === 20084) {
      assert.equal(session.select.closePhase, 0, 'one second still remains at 20084 ms');
      assert.equal(session.select.displaySeconds, 1, 'floor((20000-18974)/1000)');
      assert.equal(session.select.timerElapsedMs, 18974, 'elapsed from the 1110 ms key start');
      assert.equal(bankGet2(session.game.swSelectBytes, 36), 0, 'switch 36 not committed yet');
    }
  }
  assert.equal(session.select.timerPendingStartMs, null, 'the key interval was consumed once');

  session.tick(52, 20136);
  assert.equal(session.select.timerElapsedMs, 19026, 'winning frame: 20136 - 1110');
  assert.equal(session.select.displaySeconds, 0, 'floor((20000-19026)/1000)');
  assert.equal(session.select.closePhase, 2, 'timeout commits the cursor row');
  assert.equal(session.select.confirmed, true, 'beginSelectConfirm ran');
  assert.equal(bankGet2(session.game.swSelectBytes, 36), 1, 'switch 36 = 1 (switchBase 9 * 4 + row 0)');
});
