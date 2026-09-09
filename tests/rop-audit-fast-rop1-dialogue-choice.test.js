import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import {
  CANDIDATE_IDS, HOST_NAMES, readDialogueChoiceContract, nativePortraitStep,
  nativeTextLines, nativeTextGlyphs, nativeChoiceInput, loadDialogueChoiceModules,
  makeDialogueChoiceHost, replayCaption, replayPortrait, replayChoiceBody,
  replayChoiceFallback, replayChoiceKeys, scanDialogueChoiceCorpus,
  replayCorpusChoices, runDialogueChoiceAudit,
} from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const plain = value => JSON.parse(JSON.stringify(value));
const patched = (needle, replacement) => {
  assert.equal(host.source.split(needle).length, 2, 'one reviewed seam; changed source needs review');
  return { ...host, source: host.source.replace(needle, replacement) };
};

test('reviewed ARM calls, parity, full-line width and same face GOT are pinned', () => {
  const proof = readDialogueChoiceContract(bytes);
  assert.equal(proof.native.sha256, 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  assert.equal(proof.faceData, 0x8bbdc);
  assert.equal(proof.reviewed.length, 23);
  assert.ok(proof.reviewed.every(r => r.size > 0 && /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('a changed native instruction is refused, not silently re-blessed', () => {
  const changed = Buffer.from(bytes); changed[0x37de8] ^= 1;
  assert.throws(() => readDialogueChoiceContract(changed), /Unreviewed native binary/);
});

test('independent full-line caption anchors stay fixed while center prefixes move', () => {
  for (let n = 1; n <= 4; n++) assert.equal(nativeTextGlyphs('ABCD', n)[0].x, 201);
  assert.equal(nativeTextGlyphs('ABCD', 1, { align: 'center' })[0].x, 116);
  assert.equal(nativeTextGlyphs('ABCD', 4, { align: 'center' })[0].x, 106);
  assert.deepEqual(nativeTextGlyphs('ABCD', 0), []);
  assert.deepEqual(nativeTextLines('A'.repeat(40)).map(line => line.length), [31, 9]);
  assert.deepEqual(nativeTextLines('가나다라;ABCD').map(line => line.length), [4, 4]);
  assert.equal(nativeTextGlyphs('가나다라', 1)[0].x, 185);
});

test('text oracle rejects unreviewed icons, escapes, widths and invalid reveal', () => {
  for (const value of ['abc', '&AB', 'A B', '', 'A'.repeat(121)]) assert.throws(() => nativeTextLines(value));
  assert.throws(() => nativeTextLines('A', 10), RangeError);
  assert.throws(() => nativeTextGlyphs('A', -1), RangeError);
  assert.throws(() => nativeTextGlyphs('A', 1, { align: 'other' }), TypeError);
});

test('native odd motions persist, even motions idle and restore exactly once', () => {
  for (let b = 1; b <= 10; b++) {
    const idle = nativePortraitStep(b, b, false);
    assert.equal(idle.motion, (b & 1) ? b : b - 1);
    assert.equal(idle.reset, !(b & 1));
    assert.equal(nativePortraitStep(b, idle.motion, false).reset, false);
    const resumed = nativePortraitStep(b, idle.motion, true);
    assert.equal(resumed.motion, b); assert.equal(resumed.reset, !(b & 1));
  }
  assert.throws(() => nativePortraitStep(0, 1, true), RangeError);
  assert.throws(() => nativePortraitStep(1, 1, 0), TypeError);
});

test('native choice model separates input codes and the confirmed-phase lock', () => {
  assert.deepEqual(nativeChoiceInput(3, 0, 50), { effect: 'select', selection: 2, phase: 9 });
  assert.deepEqual(nativeChoiceInput(3, 2, 56), { effect: 'select', selection: 0, phase: 9 });
  assert.deepEqual(nativeChoiceInput(3, 0, -16), { effect: 'notebook', selection: 0, phase: 9, target: 'menu' });
  assert.equal(nativeChoiceInput(2, 0, 13).effect, 'none');
  for (const key of [-5, -16, 50, 56]) assert.equal(nativeChoiceInput(3, 1, key, 8).effect, 'ignored');
  assert.throws(() => nativeChoiceInput(4, 0, 50), RangeError);
});

test('actual builder, real bitmap glyphs and oracle equality agree on recorded captions', () => {
  for (const raw of ['ABCD', '가나다라', 'ABCD;WXYZ', 'A'.repeat(40)]) {
    const result = replayCaption(host, modules, raw);
    for (const row of result.rows) assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    assert.ok(result.rows.slice(1).every(row => row.pixels > 0));
    assert.equal(result.rows.at(-1).equal, true, 'fully revealed bounded samples share the final position');
  }
  for (const opcode of [34, 37]) assert.ok(replayCaption(host, modules, 'ABCD', opcode).rows.every(r => r.equal));
});

test('actual Pack1 full-line anchor matches and the old prefix-alignment negative control fails', () => {
  const prefixOnly = patched("align === 'right' && layout.nativeFullLineRight === true ? line.items : take", 'take');
  for (const raw of ['ABCD', '가나다라', 'ABCD;WXYZ', 'A'.repeat(40)]) {
    assert.ok(replayCaption(host, modules, raw).rows.every(r => r.equal));
    const old = replayCaption(prefixOnly, modules, raw);
    assert.ok(old.rows.some(r => !r.equal));
    assert.equal(old.rows.at(-1).equal, true, 'negative changes partial alignment, not the final line');
  }
});

test('actual portrait part observations retain the independent native sequence', () => {
  const corpus = scanDialogueChoiceCorpus(modules);
  for (const [a, b] of corpus.portrait_pairs) {
    const result = replayPortrait(host, modules, a, b);
    for (const row of result.rows) {
      assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
      if ((b & 1) === 0 || row.proceeding) assert.equal(row.equal, true);
    }
  }
});

test('parity-corrected host control accepts all corpus portrait parameter pairs', () => {
  const fixed = patched('pageFullyRevealed ? faceInfo.motion - 1 : faceInfo.motion',
    'pageFullyRevealed && (faceInfo.motion & 1) === 0 ? faceInfo.motion - 1 : faceInfo.motion');
  for (const [a, b] of scanDialogueChoiceCorpus(modules).portrait_pairs) assert.ok(replayPortrait(fixed, modules, a, b).rows.every(r => r.equal));
});

test('actual choice VM, native owner and text painter preserve diagnostic boundaries', () => {
  for (const opcode of [50, 51, 37]) for (const textMode of ['basic', 'word']) {
    const r = replayChoiceBody(host, modules, { opcode, textMode });
    assert.equal(r.final.wait, opcode === 37 ? 'dialogue' : 'select');
    assert.equal(r.body_advance_missing, false);
    assert.equal(r.final.drawn, 4); assert.ok(r.final.pixels > 0);
    if (opcode === 37) { assert.equal(r.normal_dialogue_control, true); }
    else { assert.equal(r.owner_live, true); assert.equal(r.legacy_hidden, true); }
  }
});

test('synthetic same-object layout cache reuse survives; it is not native setter inheritance', () => {
  // replayChoiceBody warms the cache for the SAME VM textbox object. It
  // does not execute a new native setTextBox or supply native page scalars.
  for (const opcode of [50, 51]) {
    assert.equal(replayChoiceBody(host, modules, { opcode, warm: 'same-key' }).initial.revealed, 2);
    const full = replayChoiceBody(host, modules, { opcode, warm: 'same-key-full' });
    assert.equal(full.initial.revealed, 4); assert.equal(full.final.revealed, 4); assert.equal(full.body_advance_missing, false);
    assert.equal(replayChoiceBody(host, modules, { opcode, warm: 'different-key' }).initial.revealed, 0);
  }
});

test('actual production guard makes every controlled body reveal without a local fix', () => {
  for (const opcode of [50, 51, 37]) for (const textMode of ['basic', 'word']) for (const warm of ['fresh', 'same-key', 'same-key-full', 'different-key']) {
    const r = replayChoiceBody(host, modules, { opcode, textMode, warm });
    assert.equal(r.final.drawn, 4); assert.ok(r.final.pixels > 0); assert.equal(r.body_advance_missing, false);
  }
});

test('negative control restoring dialogue-only service reproduces the missing choice body', () => {
  const bad = patched("if (!nativeDialogueServiced && (snap.wait === 'dialogue' || choiceTextboxActive) && gate.isCurrent(token))",
    "if (!nativeDialogueServiced && snap.wait === 'dialogue' && gate.isCurrent(token))");
  for (const opcode of [50, 51]) for (const textMode of ['basic', 'word']) {
    const r = replayChoiceBody(bad, modules, { opcode, textMode });
    assert.equal(r.final.drawn, 0); assert.equal(r.final.pixels, 0); assert.equal(r.body_advance_missing, true);
  }
  assert.equal(replayChoiceBody(bad, modules, { opcode: 37 }).final.drawn, 4);
});

test('the complete decoded corpus binds 56 portrait pairs and 31 real choice commands', () => {
  const c = scanDialogueChoiceCorpus(modules);
  assert.equal(c.maps, 71); assert.equal(c.chunks, 1017);
  assert.deepEqual(c.by_opcode, { 35: 1395, 38: 51, 50: 12, 51: 19 });
  assert.equal(c.portrait_pairs.length, 56); assert.equal(c.odd_portrait_sites, 29);
  assert.ok(c.sites.every(s => s.text_length >= 0 && s.offset >= 0));
});

test('all real choice bodies/labels reach the owner in isolated command replays', () => {
  const rows = replayCorpusChoices(host, modules, scanDialogueChoiceCorpus(modules));
  assert.equal(rows.length, 31);
  for (const r of rows) {
    assert.equal(r.owner_live, true); assert.equal(r.legacy_hidden, true);
    assert.ok(r.first_page_items > 0);
    assert.equal(r.body_remains_empty, false);
    assert.ok(r.glyphs_after_12 > 0); assert.ok(r.pixel_calls_after_12 > 0);
    assert.ok(/^[a-f0-9]{64}$/.test(r.body_sha256));
  }
});

test('negative control exposes missing text at every real choice command', () => {
  const bad = patched("if (!nativeDialogueServiced && (snap.wait === 'dialogue' || choiceTextboxActive) && gate.isCurrent(token))",
    "if (!nativeDialogueServiced && snap.wait === 'dialogue' && gate.isCurrent(token))");
  for (const r of replayCorpusChoices(bad, modules, scanDialogueChoiceCorpus(modules))) {
    assert.equal(r.body_remains_empty, true); assert.equal(r.glyphs_after_12, 0); assert.equal(r.pixel_calls_after_12, 0);
  }
});

test('choice key mismatches are classified by row count, code and phase', () => {
  const keys = replayChoiceKeys(host, modules); assert.equal(keys.rows.length, 120); assert.equal(keys.aliases.length, 25);
  for (const r of keys.rows) {
    assert.equal(r.equal, JSON.stringify(r.expected) === JSON.stringify(r.actual));
    if (!r.equal) assert.ok(r.n === 3 && r.phase === 9 && [50, 56].includes(r.key));
  }
  for (const row of keys.aliases) assert.equal(row.effect, ['Enter', ' '].includes(row.key) ? 'confirm' : row.key === 'Escape' ? 'notebook' : 'select');
});

test('actual panel branch hides its legacy list normally and routes injected fallback clicks', () => {
  const normal = replayChoiceFallback(host, modules);
  assert.equal(normal.owner_live, true); assert.equal(normal.visible, false); assert.deepEqual(plain(normal.buttons), []);
  for (const failure of ['request', 'controller']) {
    const r = replayChoiceFallback(host, modules, failure);
    assert.equal(r.owner_live, false); assert.equal(r.visible, true); assert.deepEqual(plain(r.buttons), ['YES', 'NO']);
    assert.deepEqual(r.requested_indices, [0, 1]); assert.equal(r.wait_after, 'select'); assert.deepEqual(r.errors, []);
  }
});

test('host artifacts cannot silently substitute missing functions or a stale paint', () => {
  assert.equal(Object.keys(host.hashes_lf).length, 34);
  assert.match(host.hashes_lf.tickDialogueReveal, /^[a-f0-9]{64}$/);
  assert.throws(() => extractHostFunctions('function elsewhere() {}', HOST_NAMES), /Missing host function/);
  const h = makeDialogueChoiceHost(host, modules); assert.equal(h.ctx.renderGame(2), undefined); assert.equal(h.paints.length, 0);
  assert.throws(() => makeDialogueChoiceHost(host, modules, { opcode: 49 }), RangeError);
});

test('unsealed audit never declares completion and same-process repeated root is refused', async () => {
  const r = await runDialogueChoiceAudit(root, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null); assert.equal(r.source_after, null);
  assert.deepEqual(r.candidate_ids, CANDIDATE_IDS); assert.equal(new Set(CANDIDATE_IDS).size, 6);
  assert.equal(r.summary.corpus_choice_cases, r.corpus_choices.length);
  assert.ok(r.not_checked.some(s => s.includes('synthetic room')));
  await assert.rejects(runDialogueChoiceAudit(root), /fresh process/);
});

test('CLI refuses an existing artifact and malformed flags before running', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'rop-dialogue-audit-')), output = resolve(dir, 'kept.json');
  writeFileSync(output, 'keep');
  try {
    for (const args of [['--output', output], ['--output'], ['--root', root, '--root', root], ['--unknown']]) {
      const r = spawnSync(process.execPath, ['tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs', ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
      assert.equal(r.status, 2); assert.match(r.stderr, /Refusing to overwrite|Usage:/);
    }
    assert.equal(readFileSync(output, 'utf8'), 'keep');
  } finally { unlinkSync(output); rmdirSync(dir); }
});
