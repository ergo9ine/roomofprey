// The alpha-line text of ops 55..57 and the counted wait of op 65 on the frame host, replayed frame by frame against the guest
// (tools/rop-audit/rop4-alpha-cpu.py -> tests/fixtures/rop4-parity-text/alpha-vectors.json): SetPrintAlphaLine @0x807c8,
// SetNextAlphaLine @0x85234, InitPrintAlphaLine @0x851b0, DrawAlphaLine @0x852d4, TickMovie @0x86e88 / @0x87104, MovieSkip @0x86a40 / @0x869d4.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEventPresenter } from '../src/ui/rop4/eventpresenter.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const vec = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'alpha-vectors.json'), 'utf8'));
const strings = vec.strings.map((h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)));
const s8 = (v) => ((v & 0xff) << 24) >> 24;

async function mount() {
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  pres.begin({ view: pres.viewFor(vec.view[0], vec.view[1]), getString: (id) => strings[id] ?? null, sinks: {} });
  return pres;
}

const cellsOf = (em) => [
  em.op, s8(em.al.n), s8(em.al.cur), em.al.y, em.al.st.map(s8), em.al.cnt.slice(), em.tb.id, em.tb.cur, em.tb.start, em.skipping ? 1 : 0, s8(em.al.hold),
  em.al.ids.slice(),
];

test('alpha lines (ops 55..57): every cell and draw call of 270 guest runs, keys and skip included', async () => {
  const pres = await mount();
  const em = pres.em;
  let frames = 0;
  for (const run of vec.runs) {
    const tag = `op ${run.op} flag ${run.flag} hold ${run.hold} ids ${run.ids} sched ${JSON.stringify(run.sched)}`;
    em.initTextBoxUi();
    em.initPrintAlphaLine();
    em.skipping = false;
    em.al.cur = 0;
    em.op = run.op;
    const tok = [run.flag, run.hold, ...run.ids];
    em.tok = [...tok, 0, 0, 0, 0, 0].slice(0, 5);
    em.setPrintAlphaLine();
    assert.deepEqual(cellsOf(em), run.trace[0][1], `${tag}: after SetPrintAlphaLine`);
    const keys = new Map(run.sched.map(([f, a]) => [f, a]));
    for (const [f, act, ret, cells, draws] of run.trace.slice(1)) {
      if (act === 'key') em.setNextAlphaLine();
      if (act === 'skip') em.skipping = true;
      const busy = em.tickMovie();
      assert.equal(busy ? 1 : 0, ret, `${tag}: TickMovie return @${f}`);
      if (em.op === -1) { assert.equal(cells[0], -1, `${tag}: released @${f}`); break; }
      const g = [];
      em.drawAlphaLine(g);
      const got = g.map((o) => [o.x, o.y, o.w, o.args[0], o.args[1], o.args[2], o.args[3], o.args[4], o.alpha, o.hex.length / 2]);
      assert.deepEqual(got, draws, `${tag}: DrawAlphaLine @${f}`);
      assert.deepEqual(cellsOf(em), cells, `${tag}: cells @${f}`);
      frames += 1;
    }
    void keys;
  }
  assert.ok(frames > 5000);
});

test('op 65 counted wait: TickMovie decrements once per frame, MovieSkip zeroes the counter and releases', async () => {
  const pres = await mount();
  const em = pres.em;
  for (const run of vec.counted) {
    em.op = 0x41;
    em.counter = run.count;
    em.skipping = false;
    for (const [f, ret, op, counter, skip] of run.trace) {
      if (run.skipAt === f) em.skipping = true;
      const busy = em.tickMovie();
      assert.equal(busy ? 1 : 0, ret, `count ${run.count} skipAt ${run.skipAt} @${f}`);
      assert.equal(em.op, op);
      assert.equal(em.counter, counter);
      assert.equal(em.skipping ? 1 : 0, skip);
    }
  }
});

test('EFont::SetAlpha text blend (blendTextPixel) equals the MX engine over 600 random backgrounds', async () => {
  const { blendTextPixel } = await import('../src/render/rop4/mxtext.js');
  const blend = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'alpha-blend-vectors.json'), 'utf8'));
  for (const [bg, a, px, n] of blend.rows) {
    const got = blendTextPixel(bg, 0xffff, a);
    // opacity 0 draws nothing; a pixel equal to the background is not counted by the oracle
    if (n === 0) assert.ok(a === 0 || got === bg, `bg ${bg} a ${a}`);
    else assert.equal(got, px, `bg ${bg} a ${a}`);
  }
});

test('op 74 popup (SetTextPopup + DrawText mode 4): cells and the outlined title / subtitle stream of 72 guest runs', async () => {
  const pop = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'popup-vectors.json'), 'utf8'));
  const popStrings = pop.strings.map((h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16)));
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  for (const run of pop.runs) {
    pres.begin({ view: pres.viewFor(run.view[0], run.view[1]), getString: (id) => (popStrings[id] ?? null), sinks: {} });
    const em = pres.em;
    em.frame.UI_GetComponentPositionX = () => run.posx;
    em.frame.UI_GetComponentAction = () => run.act;
    em.initTextBoxUi();
    em.op = 0x4a;
    em.setTextPopup(run.ids[0], run.ids[1]);
    const tb = em.tb;
    assert.deepEqual([tb.id, tb.mode, tb.id2, tb.size, tb.wrap, tb.lock, tb.start, tb.full, tb.page], run.cells, JSON.stringify(run));
    const seq = [];
    const orig = em.setOutColorType.bind(em);
    em.setOutColorType = (n) => { seq.push(['color', n]); orig(n); };
    const g = [];
    const push = g.push.bind(g);
    g.push = (o) => { if (o.op === 'text') seq.push(['out', o.x, o.y, o.hex.length / 2, o.args[0], o.args[1], o.args[2], o.args[3]]); return push(o); };
    em.drawText(g);
    assert.deepEqual(seq, run.draw, JSON.stringify(run));
  }
});

test('through the presenter: op 55 (onFunction -> SetTextScript) draws faded text and OK keys walk it to the release; op 74 mounts the popup bar', async () => {
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  pres.begin({ view: pres.viewFor(275, 206), getString: (id) => strings[id] ?? null, sinks: {} });
  const em = pres.em;
  pres.text(55, [1, 5, 0]); // alpha line, fade-in mode, hold 5, string 0
  assert.equal(em.op, 55);
  assert.equal(em.frame.UI_GetSceneIndex(), 1, 'SetDefSkip raised the TALK scene');
  let sawAlpha = false;
  for (let i = 0; i < 80 && em.op === 55; i += 1) {
    const ops = pres.step();
    if (ops.some((o) => o.op === 'text' && o.alpha !== undefined)) sawAlpha = true;
  }
  assert.equal(sawAlpha, true);
  assert.equal(em.op, -1, 'the line faded out and TickMovie released the op');

  pres.text(74, [0, 1]); // popup: title string 0, subtitle string 1
  assert.equal(em.op, 74);
  assert.equal(em.tb.mode, 4);
  assert.ok(em.frame.UI_GetComponentActivated(0x18), 'the popup bar component is up');
  for (let i = 0; i < 6; i += 1) pres.step();
  assert.equal(em.op, 74, 'the popup holds until a key');
});
