#!/usr/bin/env node
// Deterministic model stress / property runner — maintenance-tools owner.
//
// Executes the REAL GameSession + player-action facade + real maps and
// catalogs from a clean new game, using ONLY valid facade actions and
// ordinary advance/tick/dismiss/choice input. No getSwitch/setSwitch
// injections, no queue injection, no arbitrary loadMap to claim natural
// play. Default is fast; every decision comes from a seeded PRNG
// (mulberry32) — no Math.random, no wall-clock seeds, fully repeatable.
//
// CLI: node scripts/qa-fuzz.mjs [--seed N] [--steps N] [--runs N]
//        [--tick-budget N] [--deadlock N] [--out DIR]
// Exit: 0 pass/boundary | 1 property failure | 2 blocked (assets missing).
// Model coverage (maps visited, minigame/gameover boundaries) is reported
// as MODEL evidence only — never as browser-live proof.
// Temp data always under .analysis/ (default .analysis/qa-fuzz/seed-<seed>).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';import { GameSession } from '../src/packs/rop1/application/vm.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import {
  isRoomIdle,
  inspectAt,
  useItemOn,
  pickUseSlot,
  clearUse,
  selectUseCharacter,
  tryRoomEdge,
  combineItems,
  disassembleItem,
  combinableWith,
  disassemblyFor,
  dismissAcquisition,
  choiceOptions,
  answerChoice,
  unlockedCharacters,
} from '../src/packs/rop1/application/player-actions.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const EXTRACT_HELP = 'Recovered assets are intentionally excluded from git (.gitignore: public/assets/). '
  + 'Regenerate them with the extraction pipeline (npm run extract — needs the original APK corpus; '
  + 'see scripts/extract_assets.py and docs/PORTING_PLAN.md), then re-run. Explicit failure, never green skip.';

// ---- deterministic primitives (exported for unit tests) ----
export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

export function hashSnapshot(snap) {
  const core = {
    mapId: snap.mapId, wait: snap.wait,
    switches: snap.switches, inventory: snap.inventory, useData: snap.useData,
    doors: snap.doors, zones: snap.zones, edgeMap: snap.edgeMap,
    timer: snap.timer, clearCount: snap.clearCount, statusChanged: snap.statusChanged,
    cursor: snap.cursor, titleCounter: snap.titleCounter,
  };
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57;
  const str = stableStringify(core);
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

const isU8 = (v) => Number.isInteger(v) && v >= 0 && v <= 255;
const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Genuine state-shape properties (not mirror-implementation assertions):
// packed 15-slot inventory, u8 switch banks, finite camera, no VM error,
// monotonic profile unlocks. Returns { issues, endings }.
export function checkInvariants(snap, prevEndings) {
  const issues = [];
  if (snap.error !== null) issues.push(`vm-error: ${snap.error?.message ?? 'unknown halt'}`);
  if (!Array.isArray(snap.queue)) issues.push('queue-shape: queue not an array');
  else {
    for (const [i, e] of snap.queue.entries()) {
      if (!Number.isInteger(e?.id) || !Number.isInteger(e?.pc) || !Number.isInteger(e?.length)
        || e.pc < 0 || e.pc > e.length) issues.push(`queue-shape: entry ${i} pc out of range`);
    }
  }
  const inv = snap.inventory;
  if (!Array.isArray(inv) || inv.length > 15) issues.push('inventory-shape: over capacity 15');
  else {
    let seenHole = false;
    for (const t of inv) {
      if (t === null || t === undefined) { seenHole = true; continue; }
      if (seenHole) { issues.push('inventory-hole: non-null slot after hole (store not packed)'); break; }
      if (!Number.isInteger(t) || t < 0 || t > 99) { issues.push(`inventory-range: item ${t} outside 0..99`); break; }
    }
  }
  for (const [name, bank] of Object.entries(snap.switches || {})) {
    if (!Array.isArray(bank) || !bank.every(isU8)) { issues.push(`bank-width: ${name} not u8 bytes`); break; }
  }
  if (!isFiniteNum(snap.camera?.x) || !isFiniteNum(snap.camera?.y)) issues.push('camera-nonfinite');
  const vp = snap.viewport;
  if (vp !== null && vp !== undefined) {
    const nums = [vp.dims?.w, vp.dims?.h, vp.displayed?.w, vp.displayed?.h,
      vp.origin?.x, vp.origin?.y, vp.maxscroll?.x, vp.maxscroll?.y];
    if (!nums.every(isFiniteNum)) issues.push('camera-nonfinite: viewport not finite');
  }
  let endings = null;
  if (snap.profileEndings !== undefined) {
    endings = [...snap.profileEndings];
    if (prevEndings) {
      for (let i = 0; i < endings.length; i += 1) {
        if ((prevEndings[i] & ~endings[i] & 0xff) !== 0) {
          issues.push('profile-relock: ending bit cleared (unlocks must be monotonic)');
          break;
        }
      }
    }
  }
  return { issues, endings };
}

function parseArgs(argv) {
  const opts = { seed: 1, steps: 150, runs: 3, tickBudget: 30000, deadlock: 60, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const num = (label, min) => {
      const v = Number(argv[i + 1]);
      if (!Number.isInteger(v) || v < min) { console.error(`qa-fuzz: ${label} must be an integer >= ${min}`); process.exit(2); }
      i += 1;
      return v;
    };
    if (a === '--seed') opts.seed = num('--seed', 0);
    else if (a === '--steps') opts.steps = num('--steps', 1);
    else if (a === '--runs') opts.runs = num('--runs', 1);
    else if (a === '--tick-budget') opts.tickBudget = num('--tick-budget', 100);
    else if (a === '--deadlock') opts.deadlock = num('--deadlock', 1);
    else if (a === '--out') { opts.out = resolve(ROOT, argv[i + 1] ?? ''); i += 1; }
    else if (a === '--help' || a === '-h') {
      console.log('qa-fuzz — deterministic model stress\nUsage: node scripts/qa-fuzz.mjs [--seed N] [--steps N] [--runs N] [--tick-budget N] [--deadlock N] [--out DIR]');
      process.exit(0);
    } else { console.error(`qa-fuzz: unknown argument ${a}`); process.exit(2); }
  }
  if (!opts.out) opts.out = join(ROOT, '.analysis', 'qa-fuzz', `seed-${opts.seed}`);
  return opts;
}

function loadJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}

function loadWorld() {
  for (const rel of ['public/assets/maps.json', 'public/assets/sprites.json',
    'public/assets/catalogs.json', 'public/assets/manifest.json']) {
    try { readFileSync(join(ROOT, rel)); } catch {
      console.error(`qa-fuzz: BLOCKED — missing extracted asset ${rel}. ${EXTRACT_HELP}`);
      process.exit(2);
    }
  }
  const mapsJson = loadJson('public/assets/maps.json');
  const spritesJson = loadJson('public/assets/sprites.json');
  const manifest = loadJson('public/assets/manifest.json');
  const catalogs = loadCatalogs(loadJson('public/assets/catalogs.json'));
  const imageDimensions = {};
  const imagesById = new Map((manifest.images || []).map((image) => [image.id, image]));
  for (const record of manifest.records || []) {
    if (!record?.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imagesById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  return {
    mapsJson,
    spritesJson,
    imageDimensions,
    catalogs,
    mapsById: new Map(mapsJson.maps.map((m) => [m.id, m])),
    spriteDefs: new Map(spritesJson.sprites.map((r) => [r.name, r])),
    characterData: {
      profileOfRow: (row) => {
        try { return getCharacterProfile(catalogs, row); } catch { return null; }
      },
      profileName: (id) => {
        try { return getProfileName(catalogs, id); } catch { return null; }
      },
    },
  };
}

// Drain ordinary waits. Returns { idle:true } or { boundary, detail }.
// Minigame / gameover / credits-menu stop the run honestly: recorded as
// reached boundaries, never auto-resolved to fake progress.
function drain(session, catalogs, rng, tickBudget) {
  let ticks = 0;
  let consumed = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drain halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { idle: true, consumed };
    if (ticks++ > tickBudget) throw new Error(`drain: tick budget ${tickBudget} exceeded at map ${snap.mapId} wait ${snap.wait}`);
    switch (snap.wait) {
      case 'dialogue':
        consumed += 1;
        session.advanceDialogue();
        break;
      case 'popup':
        consumed += 1;
        dismissAcquisition(session, catalogs, snap.popup.type);
        break;
      case 'select': {
        consumed += 1;
        const options = choiceOptions(snap);
        answerChoice(session, Math.floor(rng() * options.length));
        break;
      }
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'minigame':
        return { idle: false, boundary: `minigame:${snap.pendingRequest?.id ?? '?'}` };
      case 'gameover':
        return { idle: false, boundary: `gameover:${snap.pendingRequest?.id ?? '?'}` };
      case 'credits':
        session.returnToMenu();
        return { idle: false, boundary: 'credits-menu' };
      case 'delay':
      case 'image':
      case 'yield':
      case 'yieldTo':
      case 'camera':
      case 'cursor':
      case 'effect':
      case 'mapEffect':
      case 'focus':
      case 'fade':
      case 'fade44':
      case 'shake':
      case 'loader':
        session.tick();
        break;
      default:
        if (snap.wait === null) session.tick();
        else throw new Error(`drain: unknown wait kind ${snap.wait}`);
        break;
    }
  }
}

function withProfile(snap, session) {
  return { ...snap, profileEndings: [...session.getProfile().endings] };
}

function eventCandidates(snap, mapRecord) {
  const out = [];
  for (const [i, z] of (snap.zones || []).entries()) {
    if (z && z.enabled !== false && Number.isInteger(z.eventId)) {
      out.push({ kind: 'zone', index: i, eventId: z.eventId, rect: { x: z.x, y: z.y, w: z.w, h: z.h } });
    }
  }
  for (const [i, d] of (snap.doors || []).entries()) {
    if (d && Number.isInteger(d.eventId) && d.w > 0 && d.h > 0) {
      out.push({ kind: 'door', index: i, eventId: d.eventId, rect: { x: d.x, y: d.y, w: d.w, h: d.h } });
    }
  }
  for (const s of mapRecord?.sprites || []) {
    if (Number.isInteger(s.eventId)) out.push({ kind: 'sprite', index: s.index ?? -1, eventId: s.eventId, point: { x: s.x, y: s.y } });
  }
  return out;
}

function randomPointIn(rect, rng) {
  return {
    x: rect.x + Math.floor(rng() * Math.max(1, rect.w + 1)),
    y: rect.y + Math.floor(rng() * Math.max(1, rect.h + 1)),
  };
}

// Checkpoint roundtrip ONLY at legal idle. Restores into a fresh session via
// the stable entry flow, verifies map/banks/inventory/timer equality, and
// proves the live profile survived. Fuzzing continues on the restored run.
function checkpointRoundtrip(session, ctx, label) {
  const before = withProfile(session.snapshot(), session);
  const beforeHash = hashSnapshot(before);
  const profileBefore = JSON.stringify(session.exportProfile());
  const checkpoint = session.exportCheckpoint({});
  const clone = structuredClone(checkpoint);
  const restored = GameSession.importCheckpoint(clone, {
    mapsJson: ctx.mapsJson, spritesJson: ctx.spritesJson, imageDimensions: ctx.imageDimensions,
  });
  // Drive the restored entry flow to idle with ordinary input only.
  const rng = mulberry32(0xC0FFEE);
  const res = drain(restored, ctx.catalogs, rng, 30000);
  if (!res.idle) return { session: restored, boundary: res.boundary, label };
  const after = restored.snapshot();
  const mismatches = [];
  if (after.mapId !== before.mapId) mismatches.push(`mapId ${before.mapId} -> ${after.mapId}`);
  for (const bank of ['events', 'under', 'char', 'quest', 'keywords', 'minimap']) {
    if (stableStringify(after.switches[bank]) !== stableStringify(before.switches[bank])) mismatches.push(`bank ${bank}`);
  }
  if (stableStringify(after.inventory) !== stableStringify(before.inventory)) mismatches.push('inventory');
  if (stableStringify(after.timer) !== stableStringify(before.timer)) mismatches.push('timer');
  if (mismatches.length > 0) throw new Error(`checkpoint roundtrip mismatch (${label}): ${mismatches.join(', ')}`);
  // serialize()/deserialize() legality at the same idle point (validated, not swapped).
  const ser = session.serialize();
  const back = GameSession.deserialize(structuredClone(ser), {
    mapsJson: ctx.mapsJson, spritesJson: ctx.spritesJson, imageDimensions: ctx.imageDimensions,
  });
  if (back.snapshot().mapId !== before.mapId) throw new Error('serialize roundtrip changed mapId');
  if (JSON.stringify(session.exportProfile()) !== profileBefore) {
    throw new Error('checkpoint roundtrip mutated the outside profile');
  }
  if (hashSnapshot(withProfile(session.snapshot(), session)) !== beforeHash) {
    throw new Error('checkpoint export mutated the live run');
  }
  return { session: restored, boundary: null, label };
}

// Invalid-input negatives on COPIES (corrupted checkpoint) plus atomic
// rejection on the live run (throws before any mutation). Never mutates.
function negativeProperties(session, ctx) {
  const results = [];
  const liveHash = hashSnapshot(withProfile(session.snapshot(), session));
  const snap = session.snapshot();
  if (isRoomIdle(snap)) {
    const good = session.exportCheckpoint({});
    const badInv = structuredClone(good);
    badInv.inventory = [999];
    let rejected = false;
    try {
      GameSession.importCheckpoint(badInv, {
        mapsJson: ctx.mapsJson, spritesJson: ctx.spritesJson, imageDimensions: ctx.imageDimensions,
      });
    } catch { rejected = true; }
    if (!rejected) throw new Error('negative: corrupted checkpoint inventory [999] was accepted');
    results.push('corrupt-checkpoint-rejected');
    const ser = structuredClone(session.serialize());
    ser.wait = 'dialogue'; ser.dialogue = null;
    let rejectedSer = false;
    try {
      GameSession.deserialize(ser, {
        mapsJson: ctx.mapsJson, spritesJson: ctx.spritesJson, imageDimensions: ctx.imageDimensions,
      });
    } catch { rejectedSer = true; }
    if (!rejectedSer) throw new Error('negative: dialogue wait without payload was accepted');
    results.push('corrupt-serialize-rejected');
  }
  let threw = false;
  if (isRoomIdle(session.snapshot())) {
    try { answerChoice(session, 0); } catch { threw = true; }
    if (!threw) throw new Error('negative: answerChoice outside select did not throw');
    results.push('invalid-choice-atomic');
  }
  let guarded = false;
  try { choiceOptions(session.snapshot()); } catch { guarded = true; }
  if (!guarded) throw new Error('negative: choiceOptions without select did not throw');
  results.push('choice-guard-ok');
  if (hashSnapshot(withProfile(session.snapshot(), session)) !== liveHash) {
    throw new Error('negative: live run mutated by rejected invalid input');
  }
  return results;
}

function runOnce(ctx, runSeed, opts) {
  const rng = mulberry32(runSeed);
  const log = [];
  const negatives = [];
  const mapsVisited = new Set();
  let session = new GameSession({
    mapsJson: ctx.mapsJson, spritesJson: ctx.spritesJson,
    imageDimensions: ctx.imageDimensions, clearCount: 0, characterData: ctx.characterData,
  });
  session.startNewGame();
  ctx.lastSession = session;
  ctx.lastLog = log;
  let prevEndings = [...session.getProfile().endings];
  let roundtrips = 0;
  let negativesDone = false;
  let stale = 0;
  let lastKey = null;
  let stepsTaken = 0;

  const observe = (where) => {
    const snap = withProfile(session.snapshot(), session);
    const { issues, endings } = checkInvariants(snap, prevEndings);
    if (endings) prevEndings = endings;
    if (issues.length > 0) throw new Error(`invariant violated after ${where}: ${issues.join(' | ')}`);
    mapsVisited.add(snap.mapId);
    return snap;
  };

  const opening = drain(session, ctx.catalogs, rng, opts.tickBudget);
  ctx.lastSession = session;
  log.push({ step: 0, action: 'newgame-opening', detail: `consumed=${opening.consumed ?? 0}` });
  if (!opening.idle) {
    return { status: 'boundary', boundary: opening.boundary, stepsTaken: 0, log, negatives, mapsVisited: [...mapsVisited], roundtrips };
  }
  observe('opening');

  for (let step = 1; step <= opts.steps; step += 1) {
    stepsTaken = step;
    const snap = session.snapshot();
    if (!isRoomIdle(snap)) throw new Error(`expected idle at step ${step}, wait=${snap.wait}`);
    const mapRecord = ctx.mapsById.get(snap.mapId);
    const candidates = eventCandidates(snap, mapRecord);
    const occupied = snap.inventory
      .map((t, slot) => ({ t, slot }))
      .filter((e) => e.t !== null && e.t !== undefined);
    const unlockedRows = unlockedCharacters(snap, ctx.catalogs).map((c) => c.row);
    const pairs = [];
    for (const e of occupied) {
      for (const c of combinableWith(ctx.catalogs, snap, e.slot)) pairs.push({ a: e.slot, b: c.withSlot });
    }
    const disSlots = occupied.filter((e) => {
      try {
        const plan = disassemblyFor(ctx.catalogs, e.t);
        return plan && plan.outputs.some((v) => v !== -1);
      } catch { return false; }
    }).map((e) => e.slot);

    const roll = rng() * 100;
    let desc;
    if (roll < 32 || candidates.length === 0) {
      let point;
      if (candidates.length > 0 && rng() < 0.8) {
        const c = candidates[Math.floor(rng() * candidates.length)];
        point = c.rect ? randomPointIn(c.rect, rng) : { ...c.point };
        desc = `inspect:${c.kind}:${c.eventId}`;
      } else {
        point = { x: Math.floor(rng() * 240), y: Math.floor(rng() * 400) };
        desc = 'inspect:probe-miss?';
      }
      const res = inspectAt(session, point, snap, mapRecord, ctx.spriteDefs);
      desc = res.hit ? `inspect:${res.hit.kind}:${res.hit.eventId}` : 'inspect:miss';
    } else if (roll < 44 && occupied.length > 0 && candidates.length > 0) {
      const slot = occupied[Math.floor(rng() * occupied.length)].slot;
      const ev = candidates[Math.floor(rng() * candidates.length)].eventId;
      const used = useItemOn(session, slot, ev);
      desc = `use:${used.type}->${ev}`;
    } else if (roll < 48 && occupied.length > 0) {
      const slot = occupied[Math.floor(rng() * occupied.length)].slot;
      pickUseSlot(session, slot);
      clearUse(session);
      desc = `pick-clear:${slot}`;
    } else if (roll < 52 && unlockedRows.length > 0) {
      const row = unlockedRows[Math.floor(rng() * unlockedRows.length)];
      selectUseCharacter(session, snap, ctx.catalogs, row);
      desc = `char:${row}`;
    } else if (roll < 62) {
      const probe = tryRoomEdge(session, snap);
      desc = probe.dispatched ? `edge:${probe.edge}` : 'edge:none';
    } else if (roll < 64 && snap.timer?.running && snap.timer.minutes > 0) {
      const fired = session.fireTimerExpiry();
      desc = fired ? 'timer:fired' : 'timer:no-chunk11';
    } else if (roll < 67 && roundtrips < 3) {
      roundtrips += 1;
      const res = checkpointRoundtrip(session, ctx, `step-${step}`);
      if (res.boundary) {
        log.push({ step, action: 'checkpoint', detail: `boundary ${res.boundary}` });
        return { status: 'boundary', boundary: res.boundary, stepsTaken, log, negatives, mapsVisited: [...mapsVisited], roundtrips };
      }
      session = res.session;
      ctx.lastSession = session;
      prevEndings = [...session.getProfile().endings];
      desc = 'checkpoint:roundtrip-ok';
    } else if (roll < 73 && pairs.length > 0) {
      const p = pairs[Math.floor(rng() * pairs.length)];
      const res = combineItems(session, ctx.catalogs, p.a, p.b);
      desc = `combine:${res.result}`;
    } else if (roll < 76 && disSlots.length > 0) {
      disassembleItem(session, ctx.catalogs, disSlots[Math.floor(rng() * disSlots.length)]);
      desc = 'disassemble:ok';
    } else {
      session.tick();
      if (rng() < 0.5) session.didRender();
      desc = 'nudge:tick';
    }
    const res = drain(session, ctx.catalogs, rng, opts.tickBudget);
    ctx.lastSession = session;
    const afterDrain = session.snapshot();
    log.push({ step, action: desc, detail: `consumed=${res.consumed ?? 0} map=${afterDrain.mapId}` });
    if (!res.idle) {
      return { status: 'boundary', boundary: res.boundary, stepsTaken, log, negatives, mapsVisited: [...mapsVisited], roundtrips };
    }
    observe(`step-${step}:${desc}`);
    if (!negativesDone && step >= 5) {
      negatives.push(...negativeProperties(session, ctx));
      negativesDone = true;
    }
    const key = `${afterDrain.mapId}:${hashSnapshot(withProfile(afterDrain, session))}`;
    if (key === lastKey && (res.consumed ?? 0) === 0) stale += 1;
    else stale = 0;
    lastKey = key;
    if (stale >= opts.deadlock) {
      log.push({ step, action: 'deadlock-budget', detail: `${stale} idle steps without progress` });
      return { status: 'boundary', boundary: 'deadlock-suspect', stepsTaken, log, negatives, mapsVisited: [...mapsVisited], roundtrips };
    }
  }
  if (!negativesDone) negatives.push(...negativeProperties(session, ctx));
  return { status: 'pass', stepsTaken, log, negatives, mapsVisited: [...mapsVisited], roundtrips };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const ctx = loadWorld();
  const runs = [];
  let failed = 0;
  for (let run = 0; run < opts.runs; run += 1) {
    const runSeed = ((opts.seed ^ Math.imul(run + 1, 0x9e3779b9)) >>> 0) || 1;
    try {
      const result = runOnce(ctx, runSeed, opts);
      runs.push({ run, seed: runSeed, ...result });
      console.log(`${result.status === 'pass' ? 'PASS' : 'BOUNDARY'} run=${run} seed=${runSeed} steps=${result.stepsTaken} maps=[${result.mapsVisited.join(',')}]${result.boundary ? ` boundary=${result.boundary}` : ''} negatives=[${result.negatives.join(',')}]`);
    } catch (error) {
      failed += 1;
      // Ordered actions + last snapshot + seed on failure (replayable:
      // the same seed reproduces the same action order).
      let lastSnapshot = null;
      try { lastSnapshot = ctx.lastSession?.snapshot?.() ?? null; } catch { lastSnapshot = null; }
      const actions = Array.isArray(ctx.lastLog) ? ctx.lastLog : [];
      runs.push({
        run, seed: runSeed, status: 'fail',
        log: actions, negatives: [], mapsVisited: [],
        failure: { message: error.message, stack: (error.stack || '').split('\n').slice(0, 8).join('\n'), lastSnapshot },
      });
      console.log(`FAIL run=${run} seed=${runSeed}: ${error.message}`);
    }
  }
  // Attach live failure context: re-run is deterministic, so the report
  // stores the seeds; the console + JSON carry the ordered action log.
  const report = {
    tool: 'qa-fuzz',
    status: failed > 0 ? 'FAIL' : 'PASS',
    seed: opts.seed,
    steps: opts.steps,
    runsRequested: opts.runs,
    tickBudget: opts.tickBudget,
    deadlockBudget: opts.deadlock,
    counts: { runs: runs.length, pass: runs.filter((r) => r.status === 'pass').length,
      boundary: runs.filter((r) => r.status === 'boundary').length, fail: failed },
    modelCoverage: {
      maps: [...new Set(runs.flatMap((r) => r.mapsVisited || []))].sort((a, b) => a - b),
      boundaries: [...new Set(runs.map((r) => r.boundary).filter(Boolean))],
      note: 'model coverage only — distinct from browser-live proof',
    },
    runs,
  };
  mkdirSync(opts.out, { recursive: true });
  writeFileSync(join(opts.out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`qa-fuzz: ${report.status} (pass ${report.counts.pass}/${runs.length}, boundary ${report.counts.boundary}, fail ${failed})`);
  console.log(`  replay: node scripts/qa-fuzz.mjs --seed ${opts.seed} --steps ${opts.steps} --runs ${opts.runs} --out ${relative(ROOT, opts.out).split(sep).join('/')}`);
  console.log(`  report: ${relative(ROOT, join(opts.out, 'report.json')).split(sep).join('/')}`);
  process.exit(failed > 0 ? 1 : 0);
}

// loadWorld builds a fresh ctx per invocation; runOnce failure context
// (lastSession/lastLog) is attached to it for honest failure capture.
// Runs only when executed directly; unit tests import the pure helpers
// (mulberry32, stableStringify, hashSnapshot, checkInvariants) without
// triggering a fuzz run.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}
