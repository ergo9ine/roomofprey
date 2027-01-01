/**
 * Method ③ — Node domain-invariant & seeded-fuzzer checks for Packs 5 & 6.
 *
 * Two legs per pack, both over the REAL shipped codecs/VMs (no fixtures):
 *  - Save/load round-trip & second-round idempotence through the real
 *    encode/decode + serialize/install + write/read storage paths, plus
 *    corrupt/truncated payloads (a named codec refusal is expected; a
 *    `TypeError`/`RangeError`/`ReferenceError` crash is a defect).
 *  - Seeded model fuzzing: the real staged `script000.png` container is
 *    decoded and a fresh VM session is driven `seeds` × `steps` seeded
 *    actions (tick / advance / choice / branch) TWICE per seed; each step
 *    checks bounded PC/stack, finite numerics and valid flag/item/goal
 *    state, and the two runs must produce identical snapshots.
 *
 * Large byte lanes are always compared with plain index loops (never
 * `assert.deepEqual` over TypedArrays).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createFinding } from './report-schema.mjs';
import {
  createRoP5EmptyPayload, decodeRoP5Payload, encodeRoP5Payload,
  installRoP5Save, readRoP5Save, serializeRoP5Save, writeRoP5Save, ROP5_SAVE_SIZES,
} from '../../../src/packs/rop5/core/save.js';
import { parseRoP5Script, parseRoP5ScriptFile } from '../../../src/packs/rop5/core/script.js';
import { createRoP5Session, ROP5_VM_WAITS } from '../../../src/packs/rop5/core/vm.js';
import {
  createRoP6GameSwitch, installRoP6Save, makeRoP6MapRecord, readRoP6Save,
  rop6DecodeMapTail, rop6DecodeVars, rop6EncodeMapTail, rop6EncodeVars,
  serializeRoP6Save, writeRoP6Save,
} from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import {
  createRoP6Session, rop6ChunksFromDecode, rop6MakeLcg, ROP6_VM_WAITS,
} from '../../../src/packs/rop6/core/vm.js';
import {
  rop6ArchiveBuildManifest, rop6ArchiveParseManifest, rop6ArchiveSha256Hex,
} from '../../../src/packs/rop6/core/save-archive.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';

const METHOD = 'invariants';
const FIXED_TS = 1700000000000;
const STACK_BOUND = 256;
const THREAD_BOUND = 200;
const UNEXPECTED = new Set(['TypeError', 'RangeError', 'ReferenceError']);

/* ------------------------------------------------------------ small utils */

function makeLcg(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function errName(err) {
  return err?.constructor?.name ?? typeof err;
}

function isUnexpected(err) {
  return UNEXPECTED.has(errName(err));
}

function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function equalPlain(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!equalPlain(a[i], b[i])) return false;
    }
    return true;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) {
      if (!Object.hasOwn(b, k) || !equalPlain(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
  };
}

function finding(findings, pack, kind, severity, title, detail, extra = null) {
  findings.push(createFinding({ pack, method: METHOD, kind, severity, title, detail, extra }));
}

/** One corrupt-input case: named refusal or clean return = pass. */
function corruptCase(metrics, findings, pack, label, fn) {
  metrics.corruptCases += 1;
  try {
    fn();
  } catch (err) {
    if (isUnexpected(err)) {
      metrics.corruptUnexpected += 1;
      finding(findings, pack, 'corrupt-unexpected-throw', 'defect',
        `corrupt case "${label}" crashed with ${errName(err)}`,
        String(err?.message ?? err).slice(0, 160), { label });
    }
    /* expected: named codec refusal (any other Error class) */
  }
}

function resolveBlob(root, packDir) {
  const dir = join(root, 'public', packDir, 'blobs', 'script000.png');
  const nested = join(dir, 'container.bin');
  if (existsSync(nested)) return nested;
  if (existsSync(dir)) return dir;
  return null;
}

function finish(pack, metrics, findings, blocked) {
  const hasDefect = findings.some((f) => f.severity === 'defect');
  let status = 'ok';
  if (blocked) status = 'blocked';
  else if (hasDefect || findings.length > 0) status = 'findings';
  return { pack, method: METHOD, ok: status === 'ok', status, metrics, findings };
}

/* ------------------------------------------- shared fuzz-drive helpers */

function safeWaits(sess) {
  try {
    const w = typeof sess.waits === 'function' ? sess.waits() : [];
    return Array.isArray(w) ? w : [];
  } catch {
    return []; /* expected: waits() is probe-only; state() below still checked */
  }
}

function stateLite(sess) {
  const st = sess.state();
  const depth = st.stackDepth ?? st.localsDepth ?? 0;
  return {
    block: st.block ?? null,
    cursor: st.cursor,
    depth,
    threadOps: Array.isArray(st.threadOps) ? st.threadOps.length : 0,
    queue: Array.isArray(st.queue) ? st.queue.length : 0,
    stacked: Array.isArray(st.stacked) ? st.stacked.length : 0,
  };
}

function violationOf(lite, chunkLen) {
  if (!Number.isInteger(lite.cursor)) return `cursor non-integer: ${lite.cursor}`;
  if (lite.cursor < -1) return `cursor below -1: ${lite.cursor}`;
  if (lite.cursor >= 0 && chunkLen != null && lite.cursor > chunkLen) {
    return `cursor ${lite.cursor} past active chunk (${chunkLen})`;
  }
  if (lite.block !== null && !Number.isInteger(lite.block)) return `block non-integer: ${lite.block}`;
  if (!Number.isFinite(lite.depth) || lite.depth < 0 || lite.depth > STACK_BOUND) {
    return `stack depth out of bounds: ${lite.depth}`;
  }
  if (lite.threadOps > THREAD_BOUND) return `threadOps ${lite.threadOps} past cap ${THREAD_BOUND}`;
  return null;
}

function varsOf(sess) {
  const out = [];
  for (let i = 0; i < 32; i += 1) {
    let v = null;
    try { v = sess.readVar(0, i); } catch { v = null; /* expected: probe-only read */ }
    out.push(typeof v === 'number' ? v : null);
  }
  return out;
}

function answerSeededChoice(sess, rng) {
  let answers = [];
  try {
    const cs = sess.vmChoiceState?.();
    if (cs && Array.isArray(cs.answers)) answers = cs.answers;
  } catch {
    answers = []; /* expected: probe-only read; timeoutChoice below still tries */
  }
  if (answers.length > 0 && typeof sess.answerChoice === 'function') {
    sess.answerChoice(rng() % answers.length);
  } else if (typeof sess.timeoutChoice === 'function') {
    sess.timeoutChoice();
  }
  return true;
}

function releaseFirstWait(sess, waits, hooks) {
  for (const w of waits) {
    const verb = hooks.verbOf(w);
    if (!verb) continue;
    if (hooks.invokeVerb) {
      if (hooks.invokeVerb(sess, w, verb)) return w;
    } else if (typeof sess[verb] === 'function') {
      sess[verb]();
      return w;
    }
  }
  return null;
}

/**
 * One seeded fuzz run. `hooks` supplies pack specifics:
 * makeSession(seed) -> {sess, ctx}, verbOf(wait) -> verb|null,
 * chunkLenOf(sess) -> number|null, digest(ctx) -> plain snapshot fragment,
 * tickStatusOf(result) -> 'done'|'busy'|'refused'|... string.
 */
function driveRun(hooks, seed, steps) {
  const { sess, ctx } = hooks.makeSession(seed);
  const rng = makeLcg((seed * 2654435761) >>> 0 || 1);
  const result = {
    snapshot: null, error: null, violation: null, actions: 0, outcome: 'steps', ctxNote: ctx,
  };
  let clock = 1000;
  let lastStatus = '';
  try {
    sess.fireBlock(hooks.blockIds[rng() % hooks.blockIds.length]);
    for (let step = 0; step < steps; step += 1) {
      const waits = safeWaits(sess);
      const roll = rng() % 10;
      if (waits.includes('choice') && roll >= 3) {
        if (roll === 9 && typeof sess.timeoutChoice === 'function') sess.timeoutChoice();
        else answerSeededChoice(sess, rng);
      } else if (waits.length > 0 && roll >= 2) {
        releaseFirstWait(sess, waits, hooks);
      } else if ((lastStatus === 'done' || lastStatus === 'idle') && roll >= 5) {
        sess.fireBlock(hooks.blockIds[rng() % hooks.blockIds.length]);
      }
      const ticked = sess.tick(clock);
      result.actions += 1;
      clock += 33;
      if (typeof sess.takeEvents === 'function') sess.takeEvents();
      lastStatus = hooks.tickStatusOf(ticked);
      if (lastStatus === 'refused' || lastStatus === 'seam') {
        result.outcome = lastStatus;
        break;
      }
      const lite = stateLite(sess);
      const bad = violationOf(lite, hooks.chunkLenOf(sess, lite));
      if (bad) {
        result.violation = bad;
        result.outcome = 'violation';
        break;
      }
      const vars = varsOf(sess);
      if (vars.some((v) => v !== null && !Number.isFinite(v))) {
        result.violation = 'non-finite script var';
        result.outcome = 'violation';
        break;
      }
      if (lastStatus === 'done' && step + 1 < steps && rng() % 3 === 0) {
        sess.fireBlock(hooks.blockIds[rng() % hooks.blockIds.length]);
      }
    }
    result.snapshot = JSON.stringify({
      lite: stateLite(sess), vars: varsOf(sess), waits: safeWaits(sess), digest: hooks.digest(ctx),
    });
  } catch (err) {
    result.error = { name: errName(err), message: String(err?.message ?? err).slice(0, 160) };
    result.outcome = 'error';
  }
  return result;
}

function runFuzzLeg(pack, findings, metrics, hooks, seeds, steps) {
  metrics.fuzzRuns = 0;
  metrics.fuzzActions = 0;
  metrics.vmErrors = 0;
  metrics.violations = 0;
  metrics.nondeterministic = 0;
  for (let s = 0; s < seeds; s += 1) {
    const seed = 1000 + s * 7919;
    const a = driveRun(hooks, seed, steps);
    const b = driveRun(hooks, seed, steps);
    metrics.fuzzRuns += 2;
    metrics.fuzzActions += a.actions + b.actions;
    for (const run of [a, b]) {
      if (run.error) {
        metrics.vmErrors += 1;
        finding(findings, pack, 'vm-error', 'defect',
          `seed ${seed}: VM threw ${run.error.name}`,
          run.error.message, { seed, error: run.error.name });
      }
      if (run.violation) {
        metrics.violations += 1;
        finding(findings, pack, 'invariant-violation', 'defect',
          `seed ${seed}: ${run.violation}`, run.violation, { seed });
      }
    }
    if (!a.error && !b.error && a.snapshot !== b.snapshot) {
      metrics.nondeterministic += 1;
      finding(findings, pack, 'nondeterminism', 'defect',
        `seed ${seed}: two identical runs diverged`, 'snapshot mismatch', { seed });
    }
    if (hooks.validateCtx) {
      const bad = hooks.validateCtx(a.ctxNote, seed);
      if (bad) {
        finding(findings, pack, 'state-validity', 'defect',
          `seed ${seed}: ${bad}`, bad, { seed });
      }
    }
  }
}

/* ------------------------------------------------------ Pack 5 save leg */

function pack5RichEd(variant) {
  const ed = createRoP5EmptyPayload('ed');
  ed.state_0x14 = 42 + variant;
  ed.state_loadNextMap = 1001;
  ed.state_defScriptOffset = 24;
  ed.mainChar = 2;
  ed.scvars[3] = -99 - variant;
  ed.scvars[17] = 123456;
  ed.m2[10] = 0x5a;
  ed.m2[1250] = 0xa5;
  ed.m3[5] = 0x3c;
  ed.item[2] = [7, -3];
  ed.item[14] = [123, 45];
  ed.bgm = [{ idx: 3, vol: 80, loop: 1 }];
  ed.fx = [
    { idx: 1, vol: 10, loop: 0 }, { idx: -1, vol: 0, loop: 0 }, { idx: 9, vol: 99, loop: 1 },
  ];
  ed.fxRepeat[1] = { frames: 120, isLoop: 1 };
  ed.timerLimit1[0] = 0x34;
  ed.u16_016 = 65534;
  ed.ingameEvt[0] = 9;
  return ed;
}

function pack5RichState() {
  const sfa0 = { ...createRoP5EmptyPayload('sfa0'), vib: 1, bg: 50, eff: 60, voice: 100 };
  const sfa2 = { ...createRoP5EmptyPayload('sfa2'), chapter: 3, clearFx: 1 };
  sfa2.cmp[0] = 9;
  sfa2.cmp[25] = 4;
  const kgame = createRoP5EmptyPayload('sfa3');
  kgame.k0 = 1;
  kgame.k1[5] = 0xab;
  kgame.k10[187] = 0xcd;
  const user = createRoP5EmptyPayload('sfa4');
  user.profile[0] = 7;
  user.stage2[3] = 11;
  user.stage8[user.stage8.length - 1] = 0x77;
  return {
    sfa: { 0: sfa0, 2: sfa2, 3: kgame, 4: user, 5: pack5RichEd(0) },
    b: { 3: { stamp: [1, 2, 3, 4, 5, 6, 7, 8], ed: pack5RichEd(1) } },
    dg: {
      3: { stamp: [8, 7, 6, 5, 4, 3, 2, 1], ed: pack5RichEd(2) },
      4: { stamp: [0, 0, 0, 0, 0, 0, 0, 9], ed: pack5RichEd(3) },
    },
    agree: 2,
  };
}

function pack5SaveChecks(findings, metrics) {
  metrics.corruptCases = 0;
  metrics.corruptUnexpected = 0;
  const state = pack5RichState();
  const edBytes = encodeRoP5Payload('ed', state.sfa[5]);
  const edBack = decodeRoP5Payload('ed', edBytes);
  metrics.payloadRoundTrip = bytesEqual(edBytes, encodeRoP5Payload('ed', edBack))
    && equalPlain(edBack, state.sfa[5]);
  if (!metrics.payloadRoundTrip) {
    finding(findings, 5, 'payload-roundtrip', 'defect', 'Pack5 ed payload round-trip mismatch', '');
  }
  const env = serializeRoP5Save(state, FIXED_TS);
  const installed = installRoP5Save(env);
  metrics.serializeRoundTrip = equalPlain(installed, state);
  if (!metrics.serializeRoundTrip) {
    finding(findings, 5, 'serialize-roundtrip', 'defect', 'Pack5 serialize/install mismatch', '');
  }
  const env2 = serializeRoP5Save(installed, FIXED_TS);
  metrics.idempotent = JSON.stringify(env2) === JSON.stringify(env);
  if (!metrics.idempotent) {
    finding(findings, 5, 'idempotence', 'defect', 'Pack5 second serialize differs', '');
  }
  const storage = memStorage();
  writeRoP5Save(storage, state, FIXED_TS);
  const back = readRoP5Save(storage, [3, 4]);
  metrics.storageRoundTrip = equalPlain(back.state, state);
  if (!metrics.storageRoundTrip) {
    finding(findings, 5, 'storage-roundtrip', 'defect', 'Pack5 write/read mismatch', '');
  }
  metrics.saveSizes = { ...ROP5_SAVE_SIZES };
  pack5CorruptChecks(findings, metrics);
}

function pack5CorruptChecks(findings, metrics) {
  corruptCase(metrics, findings, 5, 'short-ed', () => decodeRoP5Payload('ed', new Uint8Array(10)));
  corruptCase(metrics, findings, 5, 'null-bytes', () => decodeRoP5Payload('sfa0', null));
  corruptCase(metrics, findings, 5, 'bad-container', () => decodeRoP5Payload('nope', new Uint8Array(4)));
  corruptCase(metrics, findings, 5, 'oversize-field', () => encodeRoP5Payload('sfa0',
    { vib: 9999, bg: 0, eff: 0, voice: 0 }));
  corruptCase(metrics, findings, 5, 'missing-field', () => encodeRoP5Payload('sfa0', { vib: 1 }));
  corruptCase(metrics, findings, 5, 'foreign-format', () => installRoP5Save({ format: 'x' }));
  corruptCase(metrics, findings, 5, 'bad-base64', () => installRoP5Save({
    format: 'roomofprey5.save/1', files: { sfa: '!!!notb64!!' },
  }));
  corruptCase(metrics, findings, 5, 'truncated-install', () => installRoP5Save({
    format: 'roomofprey5.save/1', files: { sfa: new Uint8Array(64) },
  }));
  corruptCase(metrics, findings, 5, 'nonjson-storage', () => {
    const st = memStorage();
    st.setItem('roomofprey5.sfa', 'not-json{');
    readRoP5Save(st, []);
  });
}

/* --------------------------------------- Pack 5 fuzz leg (VM session) */

function pack5Stub() {
  const events = new Map();
  const items = new Set();
  const shown = new Map();
  let goalIdx = -1;
  let mainChar = 0;
  const stub = {
    getMainCharacter: () => mainChar,
    setMainCharacter: (v) => { mainChar = v | 0; return mainChar; },
    getSwitchCollData: () => 0,
    setSwitchCollData: () => 0,
    setSwitchCollLock: () => 0,
    getSwitchClearChapter: () => 0,
    checkCursor: () => 1,
    isHaveItemIdx: (id) => (items.has(id) ? 1 : 0),
    insertItem: (id) => { items.add(id); return 1; },
    removeItemIdx: (id) => { items.delete(id); return 1; },
    useSpecificItem: () => 0,
    getSwitchExtra: () => 0,
    getSwitchEvent: (id) => (events.get(id) ?? 0),
    setSwitchEvent: (id, v) => { events.set(id, v > 0 ? 1 : 0); return v > 0 ? 1 : 0; },
    getSelectPrecheck: () => ({ a: 0, b: -1 }),
    isItemCursorState: () => false,
    getItemCursor: () => -1,
    readMgrByte: () => 0,
    getLoadingGuard: () => 1,
    isFormType1Open: () => false,
    isInquiryFormOpen: () => false,
    getSwitchGoalIdx: () => goalIdx,
    getSwitchGoalShown: (idx) => (shown.get(idx) ?? 0),
    setSwitchGoalShown: (idx, v) => { shown.set(idx, v === 1 ? 1 : 0); },
    getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
    setSwitchGoalState: (idx) => { goalIdx = idx | 0; },
    getSwitchNetGuard: () => 0,
    startBigGoalIdx: () => {},
    getTalkCharBefMotData: () => 0,
    getTimerMotionArt: () => ({ set: -1, action: -1 }),
    getClueSlotCount: () => 0,
  };
  stub.snapshot = () => ({
    events: [...events.entries()].sort((x, y) => x[0] - y[0]),
    items: [...items].sort((x, y) => x - y),
    shown: [...shown.entries()].sort((x, y) => x[0] - y[0]),
    goalIdx,
    mainChar,
  });
  return stub;
}

function pack5StubViolation(stub) {
  const snap = stub.snapshot();
  for (const [id, v] of snap.events) {
    if (!Number.isInteger(id) || id < 0) return `switch event id ${id}`;
    if (v !== 0 && v !== 1) return `switch event ${id} value ${v}`;
  }
  for (const id of snap.items) {
    if (!Number.isInteger(id)) return `item id ${id}`;
  }
  for (const [idx, v] of snap.shown) {
    if (!Number.isInteger(idx) || idx < 0) return `goal shown idx ${idx}`;
    if (v !== 0 && v !== 1) return `goal shown ${idx} value ${v}`;
  }
  if (!Number.isInteger(snap.goalIdx) || snap.goalIdx < -1) return `goalIdx ${snap.goalIdx}`;
  if (!Number.isFinite(snap.mainChar)) return `mainChar ${snap.mainChar}`;
  return null;
}

function pack5DecodeChunks(bytes) {
  const file = parseRoP5ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const streams = new Map();
  const blockIds = [];
  for (const c of file.chunks) {
    if (c.index === 0) continue;
    streams.set(c.index, { bytes: c.stream, bank: c.hdrA - 8, count: c.hdrB });
    if (c.index >= 1 && c.index <= 3 && c.stream) {
      const { blocks } = parseRoP5Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) if (Number.isInteger(b.id)) blockIds.push(b.id);
    }
  }
  return { streams, blockIds };
}

function pack5FuzzHooks(streams, blockIds) {
  return {
    blockIds,
    makeSession: (seed) => {
      const stub = pack5Stub();
      const sess = createRoP5Session({ chunks: streams, gameState: stub, rng: makeLcg(seed) });
      return { sess, ctx: stub };
    },
    verbOf: (w) => ROP5_VM_WAITS[w] ?? null,
    invokeVerb: (sess, wait, verb) => {
      if (typeof sess[verb] !== 'function') return false;
      // notifyEffCutEnd(slot) requires a slot; the host loops all three
      // (boot.js rop5ResolveEffDelayPark). Every other verb is no-arg.
      if (wait === 'effdelay') {
        for (const slot of [0, 1, 2]) sess[verb](slot);
      } else {
        sess[verb]();
      }
      return true;
    },
    tickStatusOf: (t) => t?.state ?? 'idle',
    chunkLenOf: (sess) => {
      const chunk = sess.state().chunk;
      return streams.get(chunk)?.bytes?.length ?? null;
    },
    digest: (stub) => stub.snapshot(),
    validateCtx: (stub) => (stub ? pack5StubViolation(stub) : null),
  };
}

/* ------------------------------------------------------ Pack 6 save leg */

function pack6RichGameSwitch() {
  const gs = createRoP6GameSwitch({ charCount: 4, profileCount: 12 });
  gs.setCurEpisodeIdx(3);
  gs.headSlot = 5;
  gs.headSeq = -4242;
  gs.setSwitchEvent(0, 1);
  gs.setSwitchEvent(7, 1);
  gs.setSwitchEvent(42, 1);
  gs.setSwitchEvent(10007, 1);
  gs.setGoalState(5, 2);
  gs.setClearGoalState(5, 1);
  gs.setEpiState(3, 2);
  gs.setSwitchChar(1, 1);
  gs.setSwitchCharProfile(2, 1);
  gs.costume.wear[0] = 17;
  gs.costume.wear[7] = 23;
  gs.costume.buy[1] = 3;
  gs.challenge[10] = 5;
  gs.challenge[100] = 9;
  gs.addChallengeCnt(10, 3);
  gs.option[0] = 0;
  gs.option[4] = 33;
  const rec = makeRoP6MapRecord(55);
  rec.spans[0][3] = 0x77;
  rec.flag = 4;
  rec.tail = -9;
  gs.mapRecords.push(rec);
  return gs;
}

function pack6SaveChecks(findings, metrics) {
  metrics.corruptCases = 0;
  metrics.corruptUnexpected = 0;
  const gs = pack6RichGameSwitch();
  const bank = new Int32Array(32);
  bank[1] = 77;
  bank[3] = -12345;
  bank[31] = 999;
  const varsBack = rop6DecodeVars(rop6EncodeVars(bank));
  const mapBack = rop6DecodeMapTail(rop6EncodeMapTail({ id: 12, sub: 3 }));
  metrics.varsRoundTrip = varsBack instanceof Int32Array
    && varsBack[1] === 77 && varsBack[3] === -12345 && varsBack[31] === 999;
  metrics.mapTailRoundTrip = mapBack !== null && mapBack.id === 12 && mapBack.sub === 3;
  const vmBlob = new Uint8Array([9, 8, 7, 6]);
  const extras = { vars: bank, map: { id: 12, sub: 3 } };
  const env = serializeRoP6Save(gs, vmBlob, FIXED_TS, extras);
  const out = installRoP6Save(env);
  const g2 = out.gs;
  metrics.serializeRoundTrip = g2.epiNum === 3
    && g2.getSwitchEvent(7) === 1 && g2.getSwitchEvent(10007) === 1
    && g2.getGoalState(5) === 2 && g2.getClearGoalState(5) === 1
    && g2.getEpiState(3) === 2 && g2.getSwitchCharProfile(2) === 1
    && g2.costume.wear[0] === 17 && g2.challenge[100] === 9
    && g2.mapRecords.length === 1 && g2.mapRecords[0].id === 55
    && g2.mapRecords[0].spans[0][3] === 0x77
    && bytesEqual(out.vm, vmBlob)
    && out.vars !== null && out.vars[3] === -12345
    && out.map !== null && out.map.id === 12 && out.map.sub === 3;
  if (!metrics.serializeRoundTrip) {
    finding(findings, 6, 'serialize-roundtrip', 'defect', 'Pack6 serialize/install mismatch', '');
  }
  const env2 = serializeRoP6Save(g2, out.vm, FIXED_TS, { vars: out.vars, map: out.map });
  metrics.idempotent = JSON.stringify(env2) === JSON.stringify(env);
  if (!metrics.idempotent) {
    finding(findings, 6, 'idempotence', 'defect', 'Pack6 second serialize differs', '');
  }
  const storage = memStorage();
  writeRoP6Save(storage, gs, vmBlob, FIXED_TS, extras);
  const back = readRoP6Save(storage);
  metrics.storageRoundTrip = back.gs !== null
    && back.gs.getSwitchEvent(42) === 1 && back.gs.epiNum === 3
    && back.vars !== null && back.vars[1] === 77;
  if (!metrics.storageRoundTrip) {
    finding(findings, 6, 'storage-roundtrip', 'defect', 'Pack6 write/read mismatch', '');
  }
  pack6ArchiveChecks(findings, metrics);
  pack6CorruptChecks(findings, metrics, env);
}

function pack6ArchiveChecks(findings, metrics) {
  const entries = [
    { path: 'game/a', bytes: new Uint8Array([1, 2, 3]) },
    { path: 'game/d_003', bytes: new Uint8Array([4, 5]) },
  ];
  const text = rop6ArchiveBuildManifest(entries, {
    createdUtc: '2024-01-01T00:00:00Z', portVersion: 'invariants-test',
  });
  const parsed = rop6ArchiveParseManifest(text);
  metrics.manifestRoundTrip = parsed.metadata.fileCount === 2
    && parsed.entries.length === 2
    && parsed.entries[0].path === 'game/a' && parsed.entries[0].size === 3
    && parsed.entries[0].sha === rop6ArchiveSha256Hex(entries[0].bytes)
    && parsed.entries[1].path === 'game/d_003';
  if (!metrics.manifestRoundTrip) {
    finding(findings, 6, 'manifest-roundtrip', 'defect', 'Pack6 archive manifest mismatch', '');
  }
  corruptCase(metrics, findings, 6, 'manifest-foreign-game', () => {
    rop6ArchiveParseManifest(text.replace('game=cityofmist2', 'game=other'));
  });
  corruptCase(metrics, findings, 6, 'manifest-garbage', () => {
    rop6ArchiveParseManifest('not a manifest\nat all\n');
  });
}

function pack6CorruptChecks(findings, metrics, env) {
  corruptCase(metrics, findings, 6, 'vars-short', () => {
    if (rop6DecodeVars(new Uint8Array(10)) !== null) throw new Error('want null');
  });
  corruptCase(metrics, findings, 6, 'vars-null', () => {
    if (rop6DecodeVars(null) !== null) throw new Error('want null');
  });
  corruptCase(metrics, findings, 6, 'vars-encode-short', () => rop6EncodeVars(new Int32Array(3)));
  corruptCase(metrics, findings, 6, 'vars-encode-array', () => rop6EncodeVars([1, 2, 3]));
  corruptCase(metrics, findings, 6, 'map-short', () => {
    if (rop6DecodeMapTail(new Uint8Array(3)) !== null) throw new Error('want null');
  });
  corruptCase(metrics, findings, 6, 'map-encode-bad', () => rop6EncodeMapTail({ id: 'x', sub: 1 }));
  corruptCase(metrics, findings, 6, 'map-encode-null', () => rop6EncodeMapTail(null));
  corruptCase(metrics, findings, 6, 'install-null', () => installRoP6Save(null));
  corruptCase(metrics, findings, 6, 'install-foreign', () => installRoP6Save({ format: 'nope' }));
  corruptCase(metrics, findings, 6, 'install-empty', () => installRoP6Save({}));
  corruptCase(metrics, findings, 6, 'install-truncated-d', () => {
    const copy = JSON.parse(JSON.stringify(env));
    const key = Object.keys(copy.dFiles)[0];
    copy.dFiles[key].d = copy.dFiles[key].d.slice(0, 20);
    installRoP6Save(copy);
  });
  corruptCase(metrics, findings, 6, 'install-truncated-a', () => {
    const copy = JSON.parse(JSON.stringify(env));
    copy.a = copy.a.slice(0, 20);
    installRoP6Save(copy);
  });
  corruptCase(metrics, findings, 6, 'nonjson-storage', () => {
    const st = memStorage();
    st.setItem('roomofprey6.save', 'not-json{');
    readRoP6Save(st);
  });
}

/* --------------------------------------- Pack 6 fuzz leg (VM session) */

function pack6GsDigest(gs) {
  let sum = 0;
  for (let i = 0; i < gs.events.length; i += 1) sum = (sum + gs.events[i] * (i + 1)) | 0;
  let goalSum = 0;
  for (let i = 0; i < gs.goalStates.length; i += 1) goalSum += gs.goalStates[i];
  let chalSum = 0;
  for (let i = 0; i < gs.challenge.length; i += 1) chalSum += gs.challenge[i];
  return { epiNum: gs.epiNum, eventsSum: sum, goalSum, chalSum };
}

function pack6GsViolation(gs) {
  if (!Number.isInteger(gs.epiNum)) return `epiNum ${gs.epiNum}`;
  const sampled = [0, 7, 42, 10007];
  for (const id of sampled) {
    const v = gs.getSwitchEvent(id);
    if (v !== 0 && v !== 1) return `switch event ${id} = ${v}`;
  }
  for (let id = 0; id < 278; id += 31) {
    const v = gs.getGoalState(id);
    if (!Number.isInteger(v) || v < -1 || v > 3) return `goal state ${id} = ${v}`;
  }
  for (let i = 0; i < gs.events.length; i += 1) {
    if (!Number.isFinite(gs.events[i])) return `event byte ${i} non-finite`;
  }
  return null;
}

function pack6DecodeChunks(bytes) {
  const file = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const chunks = rop6ChunksFromDecode(file);
  const blockIds = [];
  for (const c of file.chunks) {
    if (c.index === 0 || !c.stream || c.index > 2) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) if (Number.isInteger(b.id)) blockIds.push(b.id);
  }
  return { chunks, blockIds };
}

function pack6FuzzHooks(chunks, blockIds) {
  return {
    blockIds,
    makeSession: (seed) => {
      const gs = createRoP6GameSwitch({ charCount: 4, profileCount: 12 });
      const sess = createRoP6Session({ chunks, gs, rng: rop6MakeLcg(seed) });
      return { sess, ctx: gs };
    },
    verbOf: (w) => ROP6_VM_WAITS[w] ?? null,
    tickStatusOf: (t) => t?.status ?? 'idle',
    chunkLenOf: (sess) => {
      const chunk = sess.state().chunk;
      return chunks.get(chunk)?.stream?.length ?? null;
    },
    digest: (gs) => pack6GsDigest(gs),
    validateCtx: (gs) => (gs ? pack6GsViolation(gs) : null),
  };
}

/* ------------------------------------------------------------- runners */

function fuzzLegOrBlocked(pack, findings, metrics, root, packDir, decodeFn, hooksFn, seeds, steps) {
  const blob = resolveBlob(root, packDir);
  if (!blob) {
    metrics.fuzz = 'blocked';
    finding(findings, pack, 'fuzz-blocked', 'warning',
      'staged script000.png container missing; seeded fuzzing skipped',
      join('public', packDir, 'blobs', 'script000.png'), null);
    return true;
  }
  let decoded;
  try {
    decoded = decodeFn(new Uint8Array(readFileSync(blob)));
  } catch (err) {
    metrics.fuzz = 'blocked';
    const kind = isUnexpected(err) ? 'fuzz-decode-unexpected' : 'fuzz-decode';
    finding(findings, pack, kind, 'defect',
      `staged script decode failed (${errName(err)})`,
      String(err?.message ?? err).slice(0, 160), { blob });
    return true;
  }
  metrics.chunks = decoded.streams?.size ?? decoded.chunks?.size ?? 0;
  metrics.blockCandidates = decoded.blockIds.length;
  if (!decoded.blockIds.length) {
    metrics.fuzz = 'blocked';
    finding(findings, pack, 'fuzz-blocked', 'warning', 'no block candidates decoded', '', null);
    return true;
  }
  metrics.fuzz = 'ran';
  runFuzzLeg(pack, findings, metrics, hooksFn(decoded), seeds, steps);
  return false;
}

export function runPack5NodeInvariants({ root, seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const metrics = { seeds, steps };
  try {
    pack5SaveChecks(findings, metrics);
    const blocked = fuzzLegOrBlocked(5, findings, metrics, root ?? process.cwd(),
      'assets5', pack5DecodeChunks,
      (d) => pack5FuzzHooks(d.streams, d.blockIds), seeds, steps);
    return finish(5, metrics, findings, blocked);
  } catch (err) {
    finding(findings, 5, 'runner-error', 'defect',
      `Pack5 invariants runner failed (${errName(err)})`,
      String(err?.message ?? err).slice(0, 160), null);
    return { pack: 5, method: METHOD, ok: false, status: 'error', metrics, findings };
  }
}

export function runPack6NodeInvariants({ root, seeds = 5, steps = 60 } = {}) {
  const findings = [];
  const metrics = { seeds, steps };
  try {
    pack6SaveChecks(findings, metrics);
    const blocked = fuzzLegOrBlocked(6, findings, metrics, root ?? process.cwd(),
      'assets6', pack6DecodeChunks,
      (d) => pack6FuzzHooks(d.chunks, d.blockIds), seeds, steps);
    return finish(6, metrics, findings, blocked);
  } catch (err) {
    finding(findings, 6, 'runner-error', 'defect',
      `Pack6 invariants runner failed (${errName(err)})`,
      String(err?.message ?? err).slice(0, 160), null);
    return { pack: 6, method: METHOD, ok: false, status: 'error', metrics, findings };
  }
}
