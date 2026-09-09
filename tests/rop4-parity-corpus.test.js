// Invariants of scripts/build_rop4_extras.py (the generator of the gitignored
// pack-4 analysis corpus).
//
// Basis (2nd pass, 2026-10-22): the workspace .analysis/rop4 corpus is the
// ORIGINAL hand-written analysis (richer than the generator output: 20
// evidence listings, `size=` headers, `counts`/`schema` JSON spellings, a
// hand-written spec-minigames/README.md). The generator must never overwrite
// it, so this suite regenerates into a TEMP --out root (inputs still read
// from .analysis/rop4) and pins the generator contract there, then verifies
// the on-disk original corpus is byte-unchanged. Cross-checks performed when
// this basis was adopted: regen launch totals == original counts
// (149/125/31/5/11, 321 sites; only the `rec` counter differs, orig = regen+4
// on 4 sites), regen sprite id set == original 688 ids.
// Python: ROOMOFPREY_PYTHON, else the project .venv-audit (elftools /
// capstone / unicorn / itanium_demangler), else python3.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIG = path.join(ROOT, '.analysis', 'rop4');
const read = (p) => fs.readFileSync(p, 'utf8');
const BIN = fs.readFileSync(path.join(ORIG, 'native', 'libroomofprey4.arm32'));
const w32 = (addr) => BIN.readUInt32LE(addr); // .text file offset == vaddr
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function pickPython() {
  if (process.env.ROOMOFPREY_PYTHON) return process.env.ROOMOFPREY_PYTHON;
  for (const rel of [['.venv-audit', 'Scripts', 'python.exe'], ['.venv-audit', 'bin', 'python']]) {
    const p = path.join(ROOT, ...rel);
    if (fs.existsSync(p)) return p;
  }
  return 'python3';
}
const PYTHON = pickPython();

// The temp regen root: <tmp>/rop4 (outputs) + <tmp>/native-audit (pack-1 tables).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rop4-corpus-'));
const A = path.join(TMP, 'rop4');
const GEN = path.join(ROOT, 'scripts', 'build_rop4_extras.py');
const runGen = (args) => spawnSync(PYTHON, [GEN, '--out', A, ...args], { cwd: ROOT, encoding: 'utf8' });

const ORIG_WATCH = [
  path.join(ORIG, 'spec-minigames', 'README.md'),
  path.join(ORIG, 'spec-minigames', 'evidence', 'launch-sites.json'),
  path.join(ORIG, 'spec-sprites', 'sprites-parsed.json'),
  path.join(ORIG, 'spec-minigames', 'evidence', 'disasm-launch-result.txt'),
];
let origHashes = null;
let buildResult = null;

before(() => {
  origHashes = ORIG_WATCH.map(sha);
  buildResult = runGen([]);
});

function sections(file) {
  const out = [];
  let cur = null;
  for (const line of read(file).split('\n')) {
    const h = /^=== (.+?) @0x([0-9a-f]+)(?:-0x([0-9a-f]+))? /.exec(line);
    if (h) { cur = { name: h[1], addr: parseInt(h[2], 16), end: h[3] ? parseInt(h[3], 16) : null, ins: [] }; out.push(cur); continue; }
    const m = /^([0-9a-f]{8})  (\S+)\s*(.*)$/.exec(line);
    if (m && cur) cur.ins.push({ addr: parseInt(m[1], 16), mn: m[2], ops: m[3] });
  }
  return out;
}

const EV = path.join(A, 'spec-minigames', 'evidence');

test('corpus generator: temp --out build succeeds, --check is byte-identical, original corpus untouched', () => {
  assert.equal(buildResult.status, 0, `build failed:\n${buildResult.stderr}`);
  const r = runGen(['--check']);
  assert.equal(r.status, 0, `stale outputs:\n${r.stderr}`);
  assert.deepEqual(ORIG_WATCH.map(sha), origHashes, 'the hand-written .analysis/rop4 corpus must not be overwritten');
});

test('corpus generator: every listing is contiguous native text (address, size, words)', () => {
  const files = [
    ...fs.readdirSync(EV).filter((f) => f.startsWith('disasm-')).map((f) => path.join(EV, f)),
    path.join(A, 'native', 'disasm-open.txt'), path.join(A, 'native', 'disasm-interpreter.txt'),
    path.join(A, 'spec-endings', '_dis_doEvent.txt'), path.join(A, 'spec-sprites', 'disasm-objspr.txt'),
  ];
  assert.equal(files.length, 16);
  for (const f of files) {
    const secs = sections(f);
    assert.ok(secs.length > 0, `${f} has sections`);
    for (const s of secs) {
      const m = /\((\d+) bytes\)|-0x/.exec(read(f).split('\n').find((l) => l.includes(`@0x${s.addr.toString(16)}`)));
      assert.ok(m, `${s.name}: header carries a size/range`);
      const bytes = s.end !== null ? s.end - s.addr : Number(m[1]);
      assert.equal(s.ins.length * 4, bytes, `${path.basename(f)} ${s.name}: ${bytes} bytes of ARM words`);
      s.ins.forEach((i, k) => assert.equal(i.addr, s.addr + 4 * k, `${s.name} contiguous at ${k}`));
    }
  }
});

test('corpus generator: section order is the contract the family tests slice on', () => {
  const order = (f) => sections(path.join(EV, f)).map((s) => s.name.replace(/\(.*$/, '').replace(/^.*::/, ''));
  assert.deepEqual(order('disasm-launch-result.txt'), ['TickEvent', 'FinishMiniGame', 'FreeMiniGame', 'FreeQTE']);
  assert.deepEqual(order('disasm-shell.txt'), ['MiniGame_CheckResult', 'MiniGame_Process', 'MiniGame_Result']);
  assert.deepEqual(order('disasm-qte.txt'),
    ['init', 'proc', 'incFrm', 'incGauge', 'keyPressed', 'Touch_Proc', 'getProcEvtNum']);
  assert.deepEqual(order('disasm-keypad-lock.txt').slice(2, 6),
    ['MiniGame_KeyPadInputChar', 'MiniGame_KeyPadKeyProc', 'MiniGame_KeyPadProcess', 'MiniGame_KeyPadRender']);
});

test('corpus generator: op handler ranges come from EventMgr::onFunction jump table @0x8ae0c', () => {
  // cmp r6,#0x78 ; addls pc,pc,r6,lsl #2 @0x8ae08/@0x8ae0c: table of `b` words at 0x8ae14.
  assert.equal(w32(0x8ae08), 0xe3560078, 'cmp r6,#0x78');
  assert.equal(w32(0x8ae0c), 0x908ff106, 'addls pc,pc,r6,lsl #2');
  const ops = sections(path.join(EV, 'disasm-op-handlers.txt'));
  assert.deepEqual(ops.map((s) => [s.addr, s.end]), [[0x8b814, 0x8b84c], [0x8b6e4, 0x8b770]]);
  const target = (op) => {
    const wv = w32(0x8ae14 + 4 * op);
    const imm = (wv & 0x800000 ? (wv & 0xffffff) - 0x1000000 : wv & 0xffffff);
    return 0x8ae14 + 4 * op + 8 + imm * 4;
  };
  assert.equal(target(34), 0x8b814);
  assert.equal(target(38), 0x8b6e4);
  assert.equal(target(45), 0x8b5f0);
});

test('corpus generator: launch-sites.json equals the committed minigame census', () => {
  const launch = JSON.parse(read(path.join(EV, 'launch-sites.json')));
  assert.deepEqual(launch.totals,
    { reqOn: 149, qteInit: 125, minigameLaunch: 31, battleStart: 5, battleEnd: 11 });
  const census = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-minigames', 'census.json')));
  const key = (x) => JSON.stringify([x.scene, x.chunk, x.rec, x.args, x.asset, x.str, x.band]);
  for (const [slot, rows] of Object.entries(census.perSlot)) {
    const mine = launch.sites.filter((s) => s.op === 34 && s.args[0] === Number(slot));
    assert.deepEqual(mine.map(key).sort(), rows.map(key).sort(), `slot ${slot}`);
  }
  const kinds = {};
  for (const s of launch.sites.filter((x) => x.op === 38)) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
  assert.deepEqual(kinds, census.qteKinds);
  // op34: trailing bytes are (d8, d9); op38: (da, db) - recon tag order kept.
  const f44 = launch.sites.find((s) => s.scene === 1 && s.op === 38 && s.chunk === 44);
  assert.deepEqual([f44.evtFail, f44.evtSucc], [27, 28]);
});

test('corpus generator: sprites-parsed.json is natively cross-checked and bound by the loaders', () => {
  const d = JSON.parse(read(path.join(A, 'spec-sprites', 'sprites-parsed.json')));
  assert.equal(d.format, 'roomofprey4-sprites-parsed-v1');
  assert.equal(d.summary.sprites + d.summary.rejected, d.summary.records);
  assert.equal(Object.keys(d.sprites).length, d.summary.sprites);
  assert.match(d.nativeCheck, /SP_LoadSprite @0xcaad0/);
  // LoadGameOver @0x80f6c: mov r2,#0x5f0 ; add r2,r2,#0xf ; mov r3,#0x5d0 ; add r3,r3,#0xb ; bl SP_LoadSpriteRes
  assert.equal(w32(0x80f84), 0xe3a02e5f);
  assert.equal(w32(0x80f90), 0xe282200f);
  assert.equal(w32(0x80f98), 0xe283300b);
  assert.equal(w32(0x80f9c) >>> 24, 0xeb, 'bl SP_LoadSpriteRes @0x80f9c');
  const gameover = d.bindings.find((b) => b.fn.startsWith('EventMgr::LoadGameOver'));
  assert.deepEqual([gameover.def, gameover.img, gameover.site, gameover.dynamic], [1535, 1499, 0x80f9c, false]);
  // Every bound single-image sprite pairs with a staged container large enough.
  for (const [id, s] of Object.entries(d.sprites)) {
    if (s.pairing) for (const p of s.pairing) assert.ok(p.ok, `sprite ${id} pairing ${JSON.stringify(p)}`);
  }
  // Lock sprites: constants 0x881/0x886/0x882/0x887 with imgBase 0x87c (LockInitialize).
  const lock = d.bindings.filter((b) => b.fn.startsWith('MiniGame::MiniGame_LockInitialize') && !b.dynamic);
  assert.deepEqual(lock.map((b) => b.def), [2177, 2182, 2178, 2183]);
  assert.ok(lock.every((b) => b.img === 2172));
  // The non-constant loaders are reported, not guessed.
  assert.ok(d.bindings.some((b) => b.dynamic && b.fn.startsWith('EventMgr::LoadEvtSpr')));
  assert.ok(d.bindings.some((b) => b.dynamic && b.fn.startsWith('Objects::LoadObject')));
});

test('corpus generator: notes name the binary facts they were asserted against', () => {
  const readme = read(path.join(A, 'spec-minigames', 'README.md'));
  assert.match(readme, /\[u8 winEvt @ev\+0xd8\]\[u8 loseEvt @ev\+0xd9\]/);
  assert.match(readme, /Regenerated by scripts\/build_rop4_extras\.py/);
  assert.match(read(path.join(A, 'spec-vm', 'op45.md')), /fixed event\s+`3`/);
  // disasm-onevent.txt layout: the op45 porch sits on lines 521-547 (tests/rop4-op45.test.js).
  const lines = read(path.join(A, 'native', 'disasm-onevent.txt')).split('\n');
  assert.match(lines[520], /^0008b5f0 /);
  assert.match(lines[546], /^0008b658 /);
  // pack-1 audit tables (regenerated next to the temp rop4 root)
  const ro = JSON.parse(read(path.join(TMP, 'native-audit', 'rodata-strings.json')));
  assert.equal(ro.filter((r) => /SPR_ANI|IMG_ANI/.test(r.value)).length, 223);
});
