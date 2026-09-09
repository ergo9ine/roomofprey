/** S21-06 — one browser frame delivery runs at most one native game frame.
 *
 * NATIVE MIDASKernelManager_timerLoop @0x80a48: a due one-shot timer is
 * unset at 0x80ab0 and enqueued once at 0x80ac4; the queue-tail snapshot at
 * 0x80ad0 bounds that delivery, so a re-armed timer cannot replay.
 * timerCB @0x68c60/0x68c80/0x68c84 calls MainFrame_Process once and
 * MainFrame_Render once, then MyTimer_setTimerAfterPaint @0x68b64 computes
 * the next delay as the period minus this callback's execution time
 * (0x68b80-0x68b94) and clamps it to at least 10 ms (0x68bc8-0x68bd8).
 * A 208 ms late delivery therefore advances one frame, not four.
 *
 * The test extracts and executes the production rAF pump and its one-shot
 * frame owner from src/app.js (the same seam the S18 pump tests drive).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractFunction(name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let code = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      if (code !== null) throw new Error(`duplicate ${name}`);
      code = source.slice(node.start, node.end);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  if (code === null) throw new Error(`missing ${name} in src/app.js`);
  return code;
}

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function makePump() {
  const rec = { slices: [], paints: 0 };
  let clock = 0;
  const scope = {
    gate: { isCurrent: () => true },
    token: 's21',
    rop2AppHidden: false,
    Date: { now: () => clock },
    Math, Number, Promise,
    requestAnimationFrame: () => {},
    getRoP2FrameSliceMs: () => 52,
    rop2GameSlice: (ms) => rec.slices.push(ms),
    rop2PaintFrame: () => { rec.paints += 1; },
    rop2RepaintChain: Promise.resolve(),
    canvas: { dataset: {} },
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };
  const owner = extractFunction('rop2FrameOwnerOnce');
  const pumpBody = extractFunction('rop2Pump');
  const factory = new Function('scope', `with (scope) { ${owner}\n${pumpBody}\nreturn rop2Pump; }`);
  return { rec, pump: factory(scope), scope, setClock: (v) => { clock = v; } };
}

test('S21-06 a 208 ms late rAF delivery advances exactly one game slice', async () => {
  const { rec, pump, scope, setClock } = makePump();
  setClock(1000);
  pump(1000); // anchor
  await flush();
  assert.equal(rec.slices.length, 0, 'the first callback only anchors the clock');
  setClock(1208);
  pump(1208); // one 208 ms delivery (four 52 ms periods)
  await flush();
  assert.equal(rec.slices.length, 1, 'timerCB @0x68c80/0x68c84 processes and renders once');
  assert.equal(rec.paints, 1, 'one admitted frame paints once');
  assert.equal(rec.slices[0], 208, 'the wall clocks bank the real interval, not four replayed frames');
  assert.ok(scope.rop2FrameDue > 1208, 'the next timer is re-armed from the completed frame');
  // A second callback in the same wall millisecond cannot replay the frame.
  pump(1208);
  await flush();
  assert.equal(rec.slices.length, 1, 'the re-armed one-shot timer is not due yet');
  assert.equal(rec.paints, 1);
});

test('S21-06 a 520 ms stall neither replays frames nor loses wall time', async () => {
  const { rec, pump, setClock } = makePump();
  setClock(1000);
  pump(1000);
  await flush();
  setClock(1520);
  pump(1520); // raw 520 ms
  await flush();
  assert.equal(rec.slices.length, 1, 'still one process/render pair');
  assert.equal(rec.slices[0], 520, 'the whole stall interval is banked once');
  assert.equal(rec.paints, 1);
});

test('S21-06 normal high-refresh cadence still keeps the 52 ms slice pitch', async () => {
  const { rec, pump, setClock } = makePump();
  for (let t = 0; t <= 1040; t += 16) {
    setClock(t);
    pump(t);
    await flush();
  }
  // First unset timer at t=0 uses MyTimer_setTimer +10 ms (@0x68c04 -> fires at
  // t=16 with initial nominal period 52 while lastSample===0), then
  // MyTimer_setTimerAfterPaint @0x68b64 arms +52 ms; timerLoop @0x80a98 admits
  // up to 9 ms early (3 * 16 = 48 ms pitch -> 21 more slices over 1024 ms).
  assert.equal(rec.slices[0], 52, 'first callback admitted at t=16 under +10 ms initial timer');
  assert.deepEqual([...new Set(rec.slices.slice(1))], [48], 'every subsequent callback keeps the 52 ms pitch (48 ms rAF admission)');
  assert.equal(rec.slices.length, 22, `normal cadence slices=${rec.slices.length}`);
});
