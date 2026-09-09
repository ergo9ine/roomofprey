import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { layoutText } from '../src/render/text.js';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..'), source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES), modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7], noop = () => {};
function make(text, { command = textOp, textMode = 'basic', candidate = host } = {}) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37, text, command, textMode }), c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false, paintOwner: { busy: () => c.paintBusy },
    quickSaveOwnsInput: () => false, runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  vm.runInContext(extractHostFunctions(source, ['advanceInput', 'afterResume']).source, c);
  h.paint(); return h;
}

test('original escape/raw-step and distinct center/right anchor branches remain hash-pinned', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = at => { const w = n.read(at, 4).readUInt32LE(); assert.equal(w >>> 24, 0xeb); return at + 8 + ((w << 8) >> 8) * 4; };
  for (const [at, target] of [[0x37334, 0x472c0], [0x37370, 0x47178], [0x472ec, 0x47084],
    [0x47b90, 0x47490], [0x47ff4, 0x47490], [0x47f20, 0x470d8]]) assert.equal(branch(at), target);
  assert.equal(n.read(0x472e0, 4).readUInt32LE(), 0xe3530020, 'basic raw step skips spaces');
  assert.equal(n.read(0x47094, 4).readUInt32LE(), 0xe3500026, 'ampersand is a raw escape');
});

test('page raw ranges preserve UTF-16 source indices and invisible page-end characters', () => {
  const raw = '}가;나;다;&|라&';
  const pages = layoutText(raw, { width: 218, maxLines: 3 }).pages;
  assert.deepEqual(pages.map(p => [p.rawStart, p.rawEnd]), [[0, 7], [7, raw.length]]);
  assert.equal(raw.slice(pages[0].rawStart, pages[0].rawEnd), '}가;나;다;');
  const supplementary = layoutText('😀A&').pages[0];
  assert.deepEqual(supplementary.lines[0].items.map(i => i.rawIndex), [0, 2]);
  assert.equal(supplementary.rawEnd, 4, 'metadata is UTF-16, not an original byte count');
});

for (const suffix of ['&', '&|{}$\\', ';', ';&|', '   ']) {
  test(`terminal raw controls complete with the last glyph: ${JSON.stringify(suffix)}`, () => {
    const h = make('}가나' + suffix), c = h.ctx;
    const total = ('}가나' + suffix).length;
    assert.equal(h.step().revealed, 1);
    const lastGlyph = h.step();
    // Approved ROP1-B298 (S01-R27-02): the APK spends one more tick on the tail; the port absorbs it on the last-glyph tick, so the arrow is already up.
    assert.equal(lastGlyph.revealed, c.flatPageItems(c.pagesCache.pages[0]).length);
    assert.equal(c.pagesCache.nativeRawOffset, total); assert.equal(lastGlyph.arrow, true);
    h.paint(); h.paint(); assert.equal(c.pagesCache.nativeRawOffset, total, 'repaints cannot move the completed offset');
    const settled = h.step(); assert.equal(settled.revealed, lastGlyph.revealed); assert.equal(settled.arrow, true);
    assert.equal(c.pagesCache.nativeRawOffset, total);
  });
}

test('ordinary last printable character is complete immediately, without a synthetic delay', () => {
  const h = make('AB'); assert.equal(h.step().arrow, false); assert.equal(h.step().arrow, true);
});

test('empty and all-control pages initialize their raw range without inventing a glyph', () => {
  for (const raw of ['', '&|;', '   ']) {
    const h = make(raw, { command: [14, 1, ...textOp] });
    // Approved ROP1-B140 (S09-01): unconsumed control/space pages suppress birth arrow until rawEnd is reached; '' is 0/0 revealed.
    assert.equal(h.step().arrow, raw.length === 0, 'newborn unconsumed raw range suppresses birth arrow');
    assert.equal(h.step().revealed, 0); assert.equal(h.paints.at(-1).arrow, true);
    assert.equal(h.ctx.pagesCache.nativeRawOffset, raw.length);
  }
});

test('word mode absorbs trailing escapes after a punctuation delimiter on the same tick', () => {
  const word = make('가나&|', { textMode: 'word' });
  assert.equal(word.step().revealed, 2); assert.equal(word.paints.at(-1).arrow, true);
  const punctuation = make('가나.&|', { textMode: 'word' });
  // Approved ROP1-B298 (S01-R27-02): the APK needs one more word tick for the tail after the delimiter; the port absorbs it, so the arrow is up at once.
  assert.equal(punctuation.step().revealed, 3); assert.equal(punctuation.paints.at(-1).arrow, true);
  assert.equal(punctuation.step().arrow, true);
});

test('a completed trailing page advances with one click', () => {
  const h = make('AB&', { command: [...textOp, 14, 10] });
  h.step(); const last = h.step();
  // Approved ROP1-B298 (S01-R27-02): the second tick already absorbs the tail; one OK retires instead of spending a first OK on the empty tick.
  assert.equal(last.arrow, true); assert.equal(h.ctx.pagesCache.nativeRawOffset, 3);
  // Pack1 queue-and-schedule: the click only reserves proceed; the next natural dialogue tick retires it.
  h.ctx.advanceInput(); assert.equal(h.session.wait, 'dialogue'); assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(h.paints.at(-1).arrow, true); assert.equal(h.ctx.pagesCache.nativeRawOffset, 3);
  h.step(); assert.equal(h.session.wait, 'delay');
});

test('later-page raw offsets reset to that page, while the birth-arrow latch stays false', () => {
  const h = make('A;B;C;D&'), c = h.ctx;
  for (let i = 0; i < 2; i++) h.step(); assert.equal(h.paints.at(-1).arrow, false);
  // Approved ROP1-B298 (S01-R27-02): the first page's trailing ';' is absorbed on its last glyph, so the arrow is up after three ticks.
  h.step(); assert.equal(h.paints.at(-1).arrow, true);
  // Each click reserves proceed; the following natural tick turns the completed page.
  c.advanceInput(); assert.equal(c.pageIndex, 0); assert.equal(h.paints.at(-1).arrow, true);
  h.step(); assert.equal(c.pageIndex, 1); assert.equal(c.pagesCache.nativeRawOffset, 6);
  assert.equal(c.pagesCache.nativePagePending, false); assert.equal(h.paints.at(-1).arrow, false);
  // Approved ROP1-B298 (S01-R27-02): the second page's trailing '&' is absorbed on its only glyph tick.
  assert.equal(h.step().revealed, 1); assert.equal(c.pageIndex, 1); assert.equal(c.pagesCache.nativeRawOffset, 8);
  assert.equal(h.paints.at(-1).arrow, true);
});

test('same-key textbox replacement and serialized session replacement reset raw progress independently', () => {
  const h = make('AB&', { command: [...textOp, ...textOp] }), c = h.ctx;
  // Queue-and-schedule: the birth click is retained across the reveal, then each later click turns on its tick.
  c.advanceInput(); h.step(); h.step(); const old = h.session.dialogue; c.advanceInput(); h.step();
  assert.notEqual(h.session.dialogue, old); assert.equal(c.pagesCache.nativeRawOffset, 0);
  assert.equal(h.step().revealed, 1);
  const saved = h.session.serialize();
  c.session = modules.core.GameSession.deserialize(JSON.parse(JSON.stringify(saved)), {
    maps: h.session.mapsById, sprites: modules.sprites, imageDimensions: Object.fromEntries(h.session.imageDims),
  });
  c.lastSnap = c.session.snapshot(); h.paint();
  assert.equal(c.pagesCache.nativeRawOffset, 0); assert.equal(c.revealShown, 0);
  assert.equal(c.pagesCache.textbox, c.session.dialogue);
});

test('a queued click on a completed trailing page cannot move raw state early', () => {
  const h = make('A&'), c = h.ctx;
  // Approved ROP1-B298 (S01-R27-02): the first tick already absorbs the tail, so the queued OK retires instead of spending a tick on it.
  h.step(); assert.equal(c.pagesCache.nativeRawOffset, 2); c.paintBusy = true;
  c.advanceInput(); assert.equal(c.pendingActions.length, 1); assert.equal(c.pagesCache.nativeRawOffset, 2);
  c.renderGame(2); h.paint(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  // The released thunk only reserves proceed; the next natural tick retires the completed box.
  c.paintBusy = false; c.pendingActions.shift().thunk(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), true); h.step(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  assert.equal(h.session.wait, null);
});

test('pack2/3 caller controls retain the existing glyph-only reveal policy', () => {
  for (const id of [2, 3]) {
    const h = make('A&'); h.session.gamePack = { ...h.session.gamePack, id };
    assert.equal(h.step().revealed, 1); assert.equal(h.paints.at(-1).arrow, true);
  }
});

test('Pack1 caption fixes each line to its full width without changing generic right or center policy', () => {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 38, text: 'ABCD;WXYZ' }); h.paint();
  const x = []; for (let i = 0; i < 4; i++) x.push(h.step().glyphs[0].x);
  assert.deepEqual(x, [201, 201, 201, 201]);
  const page = layoutText('ABCD').pages[0], c = h.ctx;
  assert.notEqual(c.slicePageForReveal(page, 1, { align: 'right', rightEdge: 230 }).lines[0].items[0].x,
    c.slicePageForReveal(page, 4, { align: 'right', rightEdge: 230 }).lines[0].items[0].x);
  assert.notEqual(c.slicePageForReveal(page, 1, { align: 'center', wrapWidth: 218, nativeFullLineRight: true }).lines[0].items[0].x,
    c.slicePageForReveal(page, 4, { align: 'center', wrapWidth: 218, nativeFullLineRight: true }).lines[0].items[0].x);
});

test('negative control removing raw completion gating restores premature terminal-arrow display', () => {
  const needle = '&& (session?.gamePack?.id !== 1 || pagesCache.nativeRawOffset >= page.rawEnd)';
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle, '') };
  // Approved ROP1-B298 (S01-R27-02): 'A&' now completes on the first glyph tick even with the gate,
  // so the gate is pinned on a control-only page's newborn birth frame instead.
  const gated = make('&|;', { command: [14, 1, ...textOp] });
  const ungated = make('&|;', { command: [14, 1, ...textOp], candidate: bad });
  assert.equal(ungated.step().arrow, true, 'without the gate the birth frame shows the terminal arrow');
  assert.equal(gated.step().arrow, false, 'with the gate the birth frame hides it until rawEnd is reached');
});
