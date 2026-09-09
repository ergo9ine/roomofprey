/** [p6-SF2] XS-G7 proofs: the device saves the script variable bank and the
 *  port's Continue restores it (record .analysis/rop6/audit/SF2-save-script.md).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - cflScript::SaveScpVariable @0x18ec85 writes [this+0x108..+0x184] =
 *    32 x i32LE (the vm.js sc.global bank); LoadScpVariable @0x18ec4d is
 *    the mirror. Called from GameUtilSave::SaveDData @0x1eff58, so EVERY
 *    D write carries the bank and op116 (A-only) must carry the STORED
 *    bank forward like TLC's stored Map leg.
 *  - The effect 0x80 (GetEffectSaveData @0x1a64b9 / SetEffect_bySaveData
 *    @0x1a6ba5) is paint-only state the port never models (no query op
 *    reads it); SF2 REFUSES it by name (`rop6-save-effect-unmodelled`,
 *    record §2.2) and persists the script-visible bank.
 *
 *  THE PROOF CHAIN (shipped script000, band 2 = the hub):
 *  - tap 2020 -> 2020 (flag[500]=0 -> 2021) -> 2021@21: g5 = g5 + 1
 *    (op20 subop 1 ADD, A=var5 B=1) -> 2010@1: g5 >= 1 -> 2012@8 op114.
 *  - tap 2040 -> 2040 (flag[502]=0 -> 2041) -> 2041 -> 2010@1:
 *    g5 >= 1 -> 2012 else 2011. NOTHING on the 2000/2040/2041 path
 *    writes g5 (2000: var0/var1; 2040: var2; 2041: none), so a fresh
 *    Continue takes 2012 iff the save's g5 (=1) was restored, else 2011.
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups; no verdict is resolved by the harness (trap #4).
 *
 *  BY NAME ONLY: node --test tests/rop6-savevars.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import {
  readRoP6Save,
  serializeRoP6Save,
  installRoP6Save,
  createRoP6GameSwitch,
  ROP6_SAVE_NS,
  rop6SaveSlotView, // [P6-C09] the v1 projection of one episode's D file (record keys moved into dFiles)
} from '../src/game/rop6/save.js';
import * as savejs from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SAVE_KEY = `${ROP6_SAVE_NS}save`;

const boot = () => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function drive(loop, { max = 4000 } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

const vmOf = (env) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(rop6SaveSlotView(env).vm), (c) => c.charCodeAt(0))));

test('sf2-vars: the bank codec is 128 bytes = 32 x i32LE (SaveScpVariable @0x18ec85); decode is fail-closed', () => {
  assert.equal(typeof savejs.rop6EncodeVars, 'function', 'save.js exports rop6EncodeVars');
  assert.equal(typeof savejs.rop6DecodeVars, 'function', 'save.js exports rop6DecodeVars');
  assert.equal(savejs.ROP6_VARS_BYTES, 128);
  const bank = new Int32Array(32);
  bank[0] = 1; bank[5] = -2; bank[31] = 0x7fffffff;
  const enc = savejs.rop6EncodeVars(bank);
  assert.equal(enc.length, 128);
  assert.deepEqual([...enc.slice(0, 8)], [1, 0, 0, 0, 0, 0, 0, 0], 'slot 0 = 1, slot 1 = 0 (i32LE)');
  assert.deepEqual([...enc.slice(20, 24)], [0xfe, 0xff, 0xff, 0xff], 'slot 5 = -2 (i32LE)');
  assert.deepEqual(savejs.rop6DecodeVars(enc), bank, 'round-trip is verbatim');
  assert.equal(savejs.rop6DecodeVars(new Uint8Array(127)), null, 'short -> null');
  assert.equal(savejs.rop6DecodeVars(new Uint8Array(129)), null, 'long -> null');
  assert.equal(savejs.rop6DecodeVars([0]), null, 'not bytes -> null');
  assert.throws(() => savejs.rop6EncodeVars(new Int32Array(31)), /32/, 'short bank throws by name');
});

test('sf2-vars: the envelope carries `vars`; a pre-SF2 envelope reads vars = null (never a throw)', () => {
  const gs = createRoP6GameSwitch();
  const bank = new Int32Array(32);
  bank[5] = 1;
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, { vars: bank }));
  assert.ok(typeof env.vars === 'string' && env.vars.length > 0, 'the bank rides base64');
  assert.deepEqual(installRoP6Save(env).vars, bank, 'install restores it verbatim');
  const pre = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1));
  assert.equal(pre.vars, undefined, 'no bank, no key');
  assert.equal(installRoP6Save(pre).vars ?? null, null, 'a pre-SF2 envelope reads null');
  const storage = memStorage();
  storage.setItem(SAVE_KEY, JSON.stringify(env));
  assert.deepEqual(readRoP6Save(storage).vars, bank, 'readRoP6Save passes the bank through');
  storage.setItem(SAVE_KEY, JSON.stringify(pre));
  assert.equal(readRoP6Save(storage).vars ?? null, null, 'pre-SF2 storage reads null');
  const bad = { ...env, vars: '!!!not-base64!!!' };
  assert.equal(installRoP6Save(bad).vars ?? null, null, 'a corrupt leg reads null, never throws');
});

/** REAL PLAY: tap target 2020 counter-sets g5 and 2012@8's op114 saves it. */
async function mintVarsSave() {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startEpisode({ epiNum: 0 }); // arms the hub map (the envelope's map leg rides along)
  const s = loop.startBlock(2020);
  assert.equal(s.status === 'running' || s.status === 'parked', true, `2020 fires (${JSON.stringify(s.refusal ?? null)})`);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(loop.executedBlocks().includes(2012), `the chain reached 2012 (saw ${JSON.stringify(loop.executedBlocks().slice(-6))})`);
  assert.ok(loop.lastSave && loop.lastSave.saved, '2012@8’s op114 autosaved');
  return { b, storage, loop };
}

test('sf2-vars: REAL PLAY — the 2020 tap sets g5=1 by script and the op114 save carries it', async () => {
  const { storage } = await mintVarsSave();
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.ok(typeof env.vars === 'string', 'the save carries the bank (SaveDData @0x1eff58)');
  const bank = savejs.rop6DecodeVars(Uint8Array.from(atob(env.vars), (c) => c.charCodeAt(0)));
  assert.ok(bank, 'the carried bank decodes');
  assert.equal(bank[5], 1, 'g5 = 1: 2021@21’s op20 ADD ran (0 + 1)');
});

test('sf2-vars: REAL PLAY — a fresh Continue restores g5 and 2010@1 takes 2012 (g5>=1), not 2011', async () => {
  const { storage } = await mintVarsSave();
  // A reload = a new boot over the restored store (the app resume shape):
  // the envelope installs the flags AND the bank, then the tap target runs.
  const b2 = await boot();
  const rd = readRoP6Save(storage);
  assert.ok(rd.gs, 'the envelope installs');
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE, storage });
  assert.equal(typeof loop2.restoreScriptVars, 'function', 'the loop exports the bank restore verb (LoadScpVariable @0x18ec4d)');
  loop2.restoreScriptVars(rd.vars ?? null);
  loop2.startBlock(2040);
  const r = drive(loop2);
  assert.equal(r.status, 'done', `the 2040 chain drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  const seen = loop2.executedBlocks();
  assert.ok(seen.includes(2010), `2010 ran (saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(seen.includes(2012), `2010@1 took 2012 (restored g5=1 >= 1; saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(!seen.includes(2011), '2011 (the g5=0 leg) did not run');
});

test('sf2-vars: op116 carries the STORED bank forward (op116 is A-only; the live bank must not leak into it)', async () => {
  const { storage } = await mintVarsSave(); // stored g5 = 1
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  // Live bank is fresh (all zero); 5004's op116@38 must forward the STORED bank.
  loop.startBlock(5004);
  const r = drive(loop);
  assert.equal(r.status, 'done', `5004 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(loop.lastSave && loop.lastSave.saved, '5004@38’s op116 wrote');
  // [P6-C09] the bank lives in the minted episode's (0) D file, which an A-only write never touches; this
  // loop never started an episode, so its op116 K lane names -1 and the default read would not see d_000.
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)), 0);
  const bank = env.vars ? savejs.rop6DecodeVars(Uint8Array.from(atob(env.vars), (c) => c.charCodeAt(0))) : null;
  assert.ok(bank, 'the op116 write carries a bank');
  assert.equal(bank[5], 1, 'the STORED g5=1 rode forward (live was 0)');
});

test('sf2-vars: the lifecycle snapshot carries the block-START bank (RB’s rule for vars)', async () => {
  const { storage } = await mintVarsSave();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  // Lock the op114 legs (the device's +0x36 silence) so no save lands
  // mid-walk; the snapshots below are the only writers. op3 chains are
  // session-internal: the loop-level block (and its snapshot) stays at
  // the chain head 2020 while the live g5 becomes 1 mid-chain.
  loop.setSaveLock(1);
  loop.startBlock(2020);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains under the lock (${JSON.stringify(r.refusal ?? null)})`);
  assert.ok(!loop.lastSave || !loop.lastSave.saved, 'no op114 landed (locked)');
  loop.setSaveLock(0);
  const s = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s.saved, true, `the snapshot landed (${JSON.stringify(s.skip ?? s.refusal ?? null)})`);
  assert.equal(s.block, 2020, 'the snapshot is the chain head’s START state');
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.equal(vmOf(env).via, 'lifecycle');
  assert.equal(env.vars, undefined, 'no bank carried: the head-start bank is all-zero (the mid-chain g5=1 must not leak in)');
  // A new loop-level fire snapshots the live bank: 2040 starts with g5=1.
  loop.startBlock(2040);
  const s2 = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s2.saved, true, `the second snapshot landed (${JSON.stringify(s2.skip ?? s2.refusal ?? null)})`);
  assert.equal(s2.block, 2040);
  const env2 = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  const bank = env2.vars ? savejs.rop6DecodeVars(Uint8Array.from(atob(env2.vars), (c) => c.charCodeAt(0))) : null;
  assert.ok(bank, 'the snapshot carries a bank');
  assert.equal(bank[5], 1, 'the snapshot bank is the live bank at 2040’s start (g5=1)');
});

test('sf2-vars: loadManual restores the bank into the live session, then the probe takes 2012', async () => {
  const { storage } = await mintVarsSave();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  const ld = loop.loadManual({ confirm: true });
  assert.equal(ld.loaded, true, `the load leg ran (${JSON.stringify(ld.refusal ?? null)})`);
  loop.startBlock(2040);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2040 probe drains (${JSON.stringify(r.refusal ?? null)})`);
  const seen = loop.executedBlocks();
  assert.ok(seen.includes(2012), `2010@1 took 2012 (restored g5=1; saw ${JSON.stringify(seen.slice(-8))})`);
  assert.ok(!seen.includes(2011), '2011 (the g5=0 leg) did not run');
});
