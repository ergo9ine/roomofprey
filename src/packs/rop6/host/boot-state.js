// Pack 6 play-loop runtime state: builds the shared mutable `rt` context
// (options, session, scene state) that every boot-* sibling helper reads.
import { BoundedAssetCache, packMemoryBudget } from '../../../platform/adapters/resource-scope.js';
import { ROP6_FRAME_PERIOD_MS } from '../core/stepper.js';
import { createRoP6Session, rop6MakeLcg } from '../core/vm.js';
import { createRoP6CoverLane } from '../render/cover.js';
import { resolveRoP6PatchPolicy } from '../core/patches/policy.js';
import { createRoP6Net } from '../core/net.js';
import { createRoP6EventTimer } from '../core/timer.js';
import { rop6RegisterTickRt } from './boot-tick.js';
import { rop6RegisterVerbsRt } from './boot-verbs.js';
import { rop6RegisterEventsRt } from './boot-events.js';
import { rop6RegisterVerdictsRt } from './boot-verdicts.js';
import { rop6RegisterTimersRt } from './boot-timers.js';
import { rop6RegisterFieldRt } from './boot-field.js';
import { rop6RegisterSaveRt } from './boot-save.js';
import { rop6RegisterMenuRt } from './boot-menu.js';


function rop6LoopArtIsReady(rt, req) { // a throwing host predicate never freezes the guest
  if (!rt.artReady) return true;
  try { return rt.artReady(req) !== false; } catch { return true; }
}
// [p6-AS] H-AX2: ops 220/223 resolve GetGoalType(idx) through the host's
// SET_16 (byte@+4 @0x152bd0 — 0 is the block-id leg, nonzero the small-goal
// leg per the native `cbnz`; null past the sheet edge, where the VM runs
// the joined tail only).
function rop6LoopGoalTypeOf(rt, idx) {
  const row = rt.epiGoalRow(idx);
  if (row.refusal || !Number.isInteger(row.type)) return null;
  return row.type === 0 ? 0 : 1;
}
// [p6-AS step 5] H-BE2: op199/AddChallengeCnt reads the id's medal
// thresholds row-live from the staged CHALLENGE sheet (SET_19, 99 x 24B;
// s16 +8/+0xc/+0x10 = t0/t1/t2 — the voda row GetChallengeCount @0x1922c0
// reads via GameUtilXls, enum row {set 19, field 0x48} tables.js:88).
// -1 = no threshold at that grade; null past the sheet edge (counter-only).
function rop6LoopChallengeTiers(rt, id) {
  const s19 = rt.tables?.sheets?.SET_19;
  if (!s19 || !Number.isInteger(id) || id < 0 || id >= s19.count) return null;
  const dv = new DataView(s19.rows.buffer, s19.rows.byteOffset + id * s19.stride, 24);
  return [dv.getInt16(8, true), dv.getInt16(12, true), dv.getInt16(16, true)];
}
function rop6RegisterStateRt(rt) {
  rt.artIsReady = (...args) => rop6LoopArtIsReady(rt, ...args);
  rt.goalTypeOf = (...args) => rop6LoopGoalTypeOf(rt, ...args);
  rt.challengeTiers = (...args) => rop6LoopChallengeTiers(rt, ...args);
}

function rop6InitLoopGroup1(rt) {
  rt.boot = rt.opts.boot;
  rt.tables = rt.opts.tables;
  rt.audio = rt.opts.audio === undefined ? null : rt.opts.audio;
  rt.surface = rt.opts.surface;
  rt.storage = rt.opts.storage === undefined ? null : rt.opts.storage;
  rt.rng = rt.opts.rng === undefined ? null : rt.opts.rng;
  rt.measure = rt.opts.measure === undefined ? null : rt.opts.measure;
  rt.onState = rt.opts.onState === undefined ? () => {} : rt.opts.onState;
  rt.qteGeomFor = rt.opts.qteGeomFor === undefined ? null : rt.opts.qteGeomFor;
  rt.sprites = rt.opts.sprites === undefined ? null : rt.opts.sprites;
}

function rop6InitLoopGroup1b(rt) {
  rt.patchPolicy = resolveRoP6PatchPolicy({ patchPolicy: rt.opts.patchPolicy ?? rt.boot?.patchPolicy ?? null, patchMode: rt.opts.patchMode });
  rt.talentUi = rt.rop6CreateTalentUiForTables(rt.opts, rt.tables, rt.opts.gameSwitch ?? rt.boot?.gameSwitch, rt.patchPolicy);
  rt.talentUiStop = null;
  // [p6-TL] { op, name, block, at } — a talent op with no visible form stopped the loop BY NAME (routeTalentUi)
  rt.talentSceneOpened = false;
  // [p6-TL] an op142 opened a Talent form since the host started this scene (startBlock/startEpisode)
  rt.talentGhost = { count: 0, first: null, last: null };
  // [p6-TL] no-form talent ops the port's unwind returned into after a session ended (rop6-talent-ghost-tail — named + counted, H-TL5/H-TL8)
  // [p6-FA] the host's art residency predicate (MF3): artReady({kind:'field', map, bytes})
  // / artReady({kind:'cover'}) -> true when that art is resident (null = no art gate:
  // headless walks have no art to wait for). ([p6-INT6] merge: TL block above + fa block here; HEAD's VD clock line below wins over fa's stale 16 ms line.)
  rt.artReady = typeof rt.opts.artReady === 'function' ? rt.opts.artReady : null;
  // [P6-C04] the host streams the field records (app.js residency lane): a ShowField moment
  // with NO field shown yet also waits for its target (on the device the record is always
  // resident: cSlm::CreateField @0x2048a8 never misses a shipped map). Walkers with no record
  // lane keep the immediate never-loaded leg (H-AV24-4). Default off; app.js passes true (design §8 H1).
  rt.holdUnshownField = rt.opts.holdUnshownField === true;
  // [P0-09] live motion parks: default FALSE (solver/tests keep instant
  // fast-forward); only the live play session passes holdMotionParks:true.
  rt.holdMotionParks = rt.opts.holdMotionParks === true;
  // Clock: a MONOTONIC default (one guest frame per tick). A pinned constant would freeze the
  // delay waiters forever — pack 5's trap #5 (a fixed RNG/clock masquerading as
  // determinism); an advancing clock is what makes `delay` resolve. A host may
  // pass `now` (must be monotonic); a constant `now` is replaced by the default.
  // [p6-VD] the default advances ROP6_FRAME_PERIOD_MS = 33 ms per tick (was
  // 16 ms, a 60 Hz rAF): the op121 waiter compares GetMsec64 ms (gettimeofday,
  // cNixSystem::GetMsec64 @0x297b48) and the device runs one tick per 33 ms
  // (cNixSystem::SetFps @0x297a4c), so a headless walk counts the same ticks
  // per second as the browser's guest clock (createRoP6TickClock, +33/tick).
  rt.clockMs = 1000;
  rt.now = rt.opts.now;
  if (typeof rt.now === 'function') {
  const a = rt.now(); const b2 = rt.now();
  if (a === b2) rt.now = null; // pinned constant -> use the monotonic default
  }
  if (typeof rt.now !== 'function') rt.now = () => { rt.clockMs += ROP6_FRAME_PERIOD_MS; return rt.clockMs; };
}

function rop6InitLoopGroup1c(rt) {
  if (!rt.boot?.chunks) rt.playFail('boot.chunks required (rop6DecodeScript keeps the decompressed streams for the session)');
  if (!rt.boot.chunks.get(1)) rt.playFail('script chunk 1 (range table + boot blocks) missing');
  if (!rt.tables?.sheets?.SET_01) rt.playFail('parsed xlsx tables required (SOUND rows bind every played id)');
  if (!rt.surface || !Number.isInteger(rt.surface.width) || !Number.isInteger(rt.surface.height) || rt.surface.width <= 0 || rt.surface.height <= 0) {
  rt.playFail('live surface {width,height} required');
  }
  // [p6-AS step 6] H-CB1/H-CC2/H-CD1: the host sheet adapters the save legs
  // read through (null without tables = synthetic sessions keep the joined
  // behavior). SET_18 rides whole ({count, rows} — setSwitchSummary guards
  // + raises maxEpi); extraCounts = per-kind GetXlsCount(kind+20) =
  // SET_20/21/22 counts (GetAllExtraCount @0x150ac4); goalXls17 = the SET_17
  // link adapter (s16 row+2 = the goal row idx, stride 8 — lsl#3 @0x1529b0).
  rt.s18 = rt.tables?.sheets?.SET_18 ?? null;
  rt.summarySet18 = rt.s18 ? { count: rt.s18.count, rows: rt.s18.rows } : null;
  rt.extraCounts = [rt.tables?.sheets?.SET_20, rt.tables?.sheets?.SET_21, rt.tables?.sheets?.SET_22]
  .map((s) => (s && Number.isInteger(s.count) ? s.count : null));
  rt.s17 = rt.tables?.sheets?.SET_17 ?? null;
}

function rop6InitLoopGroup2(rt) {
  rt.goalXls17 = rt.s17 ? {
  count: rt.s17.count,
  linkAt: (r) => new DataView(rt.s17.rows.buffer, rt.s17.rows.byteOffset + r * rt.s17.stride, rt.s17.stride).getInt16(2, true),
  } : null;
  // [p6-AS step 7] H-CH2: the merge recipe sheets (SET_11 282x28 item rows
  // for the s8 +0x10 mergeable leg @0x14db88/@0x14dba4 + SET_12 78x16
  // recipes for the scan @0x14dbc4/@0x14dc86-8a). Null without tables =
  // merges refuse by name (a synthetic session has no recipes).
  rt.s11 = rt.tables?.sheets?.SET_11 ?? null;
  rt.s12 = rt.tables?.sheets?.SET_12 ?? null;
  rt.mergeTables = (rt.s11 && rt.s12)
  ? {
    s11: { count: rt.s11.count, stride: rt.s11.stride, rows: rt.s11.rows },
    s12: { count: rt.s12.count, stride: rt.s12.stride, rows: rt.s12.rows },
  }
  : null;
  // [p6-AO round 10] op106's char leg reads s16 SET_14 row+0 (stride-12
  // rows @0x151af6-506); null without tables = the link skips (synthetic
  // sessions guard OOB anyway — the profile write still lands).
  rt.s14 = rt.tables?.sheets?.SET_14 ?? null;
  rt.charLink = rt.s14 ? { count: rt.s14.count, stride: rt.s14.stride, rows: rt.s14.rows } : null;
  // [p6-HT] op194's IsAddablePassChar @0x1a15a8 reads SET_13: the count
  // (GetXlsCount(0xd) @0x1a15c6) and s16 row+8 at stride 16 (`ldr [xls,
  // #0x30]` + `add r4,r3,r4,lsl #4` + ldrsh #8 @0x1a15fe-@0x1a1604). Null
  // without tables = every op194 refuses closed (the slots stay fresh).
  rt.passCharTable = rt.rop6BuildPassCharTable(rt.tables);
  rt.session = createRoP6Session({ chunks: rt.boot.chunks, rng: rt.rng, gs: rt.boot.gameSwitch, patchPolicy: rt.patchPolicy, gameState: { goalTypeOf: rt.goalTypeOf, challengeTiers: rt.challengeTiers, summarySet18: rt.summarySet18, extraCounts: rt.extraCounts, goalXls17: rt.goalXls17, mergeTables: rt.mergeTables, charLink: rt.charLink, passCharTable: rt.passCharTable, talentUi: rt.talentUi !== null, patchPolicy: rt.patchPolicy } });
  // [p6-TL] talentUi: the host runs the Talent form
  rt.sceneFx = rt.rop6InitLoopFx(rt.surface, rt.audio, rt.session.gameSwitch, rt.patchPolicy);
  if (typeof rt.opts?.measureMonoLines === 'function') rt.sceneFx.measureMonoLines = rt.opts.measureMonoLines;
  rt.sceneFx.holdMotionParks = rt.holdMotionParks === true; // [P0-09] dispatch-side mirror (boot-tick passes rt's flag too)
  // [p6-AS step 8] the guest's GameUtilNetwork bound to the offline server
  // (net.js): every net-park emit carries its script task, and the pump in
  // tick() runs the exact exchange (URL + params -> server -> OnHttpSuccess
  // legs -> GameScript_NetCB) before releasing. persist = the T34/T42/T37/
  // T17/T14 Save legs' port shape (sync the srv snapshot, then write the
  // envelope). A carried `srv` installs at construction (createRoP6Net
  // reads gs.netServer — installRoP6Save restored it).
  rt.net = createRoP6Net({
  gs: rt.boot.gameSwitch,
  tables: rt.tables,
  patchPolicy: rt.patchPolicy,
  // The T34/T42/T37/T17/T14/T15-16 Save legs persist through the loop's
  // own autosave (lock- and storage-respecting, like every Save call).
  // [P6-C01] each leg passes its native Save case (or, for T37's
  // Save(7)+Save(6)+Save(9) trio, its A-slot list) so the write stays A-only.
  persist: (save) => {
    if (Array.isArray(save)) rt.autosave({ auto: false, via: 'net-leg', saveASlots: save });
    else rt.autosave({ auto: false, via: 'net-leg', ...(Number.isInteger(save) ? { saveCase: save } : {}) });
  },
  });
  // [p6-AS step 8] the last ladder-row entry (startEpisode's {epiNum,
  // goalIdx}) — T34's c_ms_i (the cleared goal; the guest source is
  // unmapped NetData i64s, so the port convention fills it, -1 without).
  rt.lastStart = { epiNum: null, goalIdx: null };
  // [p6-AS step 8] this frame's owed script exchanges ({op, task, args}),
  // collected from netTask emits; the busy branch pumps them before the
  // motion verbs release any net-family park.
  rt.netDue = [];
  // [p6-AS step 8] an unreleased net pump's hold ({released:false, popup})
  // — the busy branch stops BY NAME on it (see below).
  rt.netParkHold = null;
  rt.ctx2d = typeof rt.boot.ctx2dOf === 'function' ? rt.boot.ctx2dOf() : null;
  rt.measureBytes = rt.measure ?? ((bytes, pos, len) => {
  if (!rt.ctx2d || typeof rt.ctx2d.measureText !== 'function') rt.playFail('dialogue layout needs a measure callback or a 2d context');
  rt.ctx2d.font = `${rt.ROP6_PLAY_FONT.height}px ${rt.ROP6_PLAY_FONT.family}`;
  const dec = typeof globalThis.TextDecoder === 'function' ? new globalThis.TextDecoder('utf-8') : null;
  return dec ? Math.floor(rt.ctx2d.measureText(dec.decode(bytes.subarray(pos, pos + len))).width) : len * rt.ROP6_PLAY_FONT.size;
  });
  rt.block = null;
  rt.frame = 0;
}

function rop6InitLoopGroup3(rt) {
  rt.refusal = null;
  rt.status = 'idle';
  // idle | running | cross | tap | seam | done | refused
  rt.lastEvents = [];
  rt.lastSave = null;
  // {saved, keys|refusal, block, frame, auto} from the last op114/explicit save
  rt.published = { print: null, choice: null, clear: rt.ROP6_PLAY_CLEAR_COLOR };
  // [p6-W] THE STORY ROUTE STATE (the cross lanes, ROP6_PLAY_CROSS):
  // a ChangeMap (op72/73) owes ONE RunMapFirstScript @0x177a28 fire of the def
  // offset at the scene end (the port's ShowField moment). [p6-AJ] THE DEBT IS
  // NO LONGER A LOOP-SIDE COUNTER: it is the engine's own one-shot state byte
  // at IngameEvent+4 (Singleton<IngameEvent> @0x9537e4, armed by ChangeMap
  // @0x15f30c / ExitEvent @0x15f324, consumed-and-cleared by the per-frame
  // Proc @0x1650e4/@0x165102 — vm.js models the whole lane). The loop consumes
  // it exactly where Proc would, at the scene end while the stored state is 1
  // (IngameMain::Run @0x1761de; every scripted fire restores 1 @0x177984):
  // arm 1 -> the field re-show / map-first fire (state 6 -> LoadIngameState
  // @0x177638 -> Map::ShowField); arms 2/3/4 (exit-event legs) -> transition
  // lanes that NEVER re-show the field, so the owed fire is VOID — the hub
  // plays once where the engine plays it once, and two ChangeMaps in one scene
  // COALESCE into one show (it is a byte, not a counter). crossLog is the
  // ordered story path; chases bounds the budget.
  rt.chases = 0;
  rt.crosses = 0;
  rt.crossLog = [];
  // [p6-RB] PH-01: consecutive chases with no player verb between them — the
  // tripwire's count (`chases` keeps its per-scene meaning for the verifier).
  rt.unattended = 0;
  // [p6-RB] PH-01: the live host's cross-path cap (opt-in opts.crossLogCap;
  // 0 = unbounded, the verifier/test default — drainCrosses indexes the full
  // path). Kept: the newest cap..2cap entries; crossDropped counts the rest.
  rt.rbCrossCap = Number.isInteger(rt.opts.crossLogCap) && rt.opts.crossLogCap > 0 ? rt.opts.crossLogCap : 0;
  rt.crossDropped = 0;
  // [p6-RB] PH-14: the BLOCK-START snapshot (lifecycleSave), the save sequence
  // that says whether it is newer than the last landed save, and the save-key
  // value this loop last saw/wrote (a save another writer landed is never
  // overwritten).
  rt.rbStartSnap = null;
  // { env, dName, block, frame, seq }
  rt.rbSeq = 0;
  rt.rbSavedSeq = 0;
  rt.rbKnownSave = undefined;
  // undefined until the first snapshot reads the stored value
  rt.rbSnapTail = { raw: undefined, epi: undefined, tail: null };
  // [p6-INT3] RB x RS: the stored Map leg of rbKnownSave, parsed once per (change, episode) (rbSnapMapLeg)
  rt.rbSnapPrior = { raw: undefined, env: null };
  // [P6-C09] rbKnownSave normalised to v2 once per change (rbPriorEnv)
  // [p6-AC] THE VERDICT MODELS (the 5754afe committed API, driven by the REAL
  // touch stream) + the FIELD lanes (loadField/fieldTap/mapFirstScript through
  // the session; R §4 hunk (2) wired here, R §4 hunk (1)'s verbs in vm.js).
  // The engine keeps ONE live owner per kind (MiniGame_QTE singleton
  // @0x1a9b34 gate; the talent form; one minigame at a time) — so one model.
  rt.verdicts = { qte: null, talent: null, minigame: null };
  // [p6-SF2] XS-G8: the ExtraPop challenge-toast queue, port side
  // (ShowChallPop @0x1a1bad -> ExtraPopManager::AddExtraPop @0x1e1a04:
  // an uncapped deque of {kind 1, id, ...} the draw leg shows
  // non-blocking). pops = exact tier hits for the host toast; posts =
  // the task-0x29 server markers, dead offline (BE §0), refused by name.
  // Drained per frame by the host (challengeQueue); never a wait.
  rt.challengePending = { pops: [], posts: [] };
  // cflInput parity (R §1 INPUT): slot23 +0x5c is the PRESS EVENT (consumed by
  // rush/tab/timing — one press per tap, one frame @0x1a3d1e/@0x1a3cd8/@0x1a7876);
  // slot22 +0x58 is the HELD/last point (release's per-frame hold @0x1a3bba);
  // slot24 +0x60 is the LIFT event (slide's commit @0x1aa01e-@0x1aa022).
  rt.held = null;
  // {x,y} while a finger is down (release-fill frames feed the point)
  // [p6-AUA] MF1: PrintTalk's line voice [PrintTalk+0x24] (PrintTextStart stores the op64 voice operand there,
  // `str.w r8,[r5,#0x24]` @T 0x1b4f34, unless the skip gate @T 0x1b4f2a-0x1b4f2e holds; StopVoice clears it to -1
  // @T 0x1b1c1a-0x1b1c1e). The play loop is the PrintTalk owner: the print dispatch below stores it, advanceText
  // consumes it (ProcPrint @T 0x1b1d74-0x1b1d88 -> StopVoice @T 0x1b1c00).
  rt.lineVoice = -1;
}

function rop6InitLoopGroup4(rt) {
  // [p6-AUA] O-11: the live minigame's terminal scp pair (game, win, lose) for the state sounds — the win/lose
  // verdict IS the device's success/fail __ChangeState (dial bl @T 0x1faf06/0x1faf40, pass bl @T 0x1fcd28/0x1fcd6c,
  // lockpick success bl @T 0x1f6b7a, keypad bl @T 0x1ff0de/0x1ff12e, roll/scratch/jigsaw success bl
  // @T 0x1fe11e/0x1f9762/0x1f54a0); stored at mount (k:'minigame' dispatch), consumed at the terminal harvest.
  // `quiet` (M2): set by a cancel that changed the machine while no judgment state (mode 1/2) was entered —
  // the device plays no success/fail on cancel (dial leg 4 @T 0x1fae80) — and cleared by a later judgment
  // transition into mode 1/2 (keypad/pass re-ENTER re-judges with no input gate) or by a refused release
  // (AUA4 hardening); ticks never clear it
  // (no shipped tick leg enters 1/2 — keypad/dial/pass ticks only leave them toward the outro).
  rt.mgEnd = null;
  rt.lastMap = null;
  // the map id the last k:'map' ChangeMap armed (Map+8 @0x15f318)
  rt.lastExitArm = 0;
  // [p6-AJ] the [IE+4] byte the last consume saw
  rt.shownMaps = new Set();
  // maps whose record the session has (loadField applied)
  // ---- [p6-AO] AG handoff APPLIED: the quick-time circle's REAL radius ----
  // Per-kind, from the element ctors' OWN constants (round 6's
  // "radius refused" is retired where the bytes name it):
  //   rush   — QTEElementRush::C1 `LoadImgSet(…,28,…)` @0x1a468e-@0x1a4690
  //            (r1=#0x1c), frame 0 via `movs r1,#0; blx [vtbl,#0x28]`
  //            @0x1a469c-@0x1a46a0; REC u16@+6 -> +0x74 @0x1a46b0-@0x1a46b2;
  //            collision r = +0x74>>1 @0x1a3d24-@0x1a3d2c (dist^2 <= r^2
  //            @0x1a3276-@0x1a328c __CollisionCheck).
  //   release— QTEElementRelease::C1 `movs r1,#0x1b` @0x1a450e (= set 27)
  //            + `bl LoadImgSet` @0x1a4510, getter frame 0 @0x1a451c-@0x1a4520,
  //            +0x74 @0x1a4530-@0x1a4532, r = +0x74>>1 @0x1a3c24-@0x1a3c2c.
  //   tab    — `movs r2,#0x4b` @0x1a3ce4: the 75-pixel circle is a BAKED
  //            CONSTANT in QTEElementTab's collision call (no image read).
  // timing/slide carry no circle call (marker/drag lanes) — radius stays 0.
  // [p6-AS] the heights ride the LIVE staged bytes via boot.assets.loadImage,
  // fetched LAZILY at the element-construction moment (buildQteModel — the
  // port's Play_Rush @0x1a9de8 / Play_Release @0x1a9e60 arm, whose C1 runs the
  // LoadImgSet above). The salvage fetched both sets at LOOP CONSTRUCTION,
  // which over-read the transport on scenes with no rush/release verdict at
  // all (a tab QTE constructs zero images — the P6-U first stretch reads ZERO
  // staged files, and must keep reading zero). The model reads geom.radius
  // per inside() call, so the value lands the moment the promise resolves —
  // a press before that behaves as round 6 did, never a crash.
  // `await loop.qteWidgets` after parking on the kind, for tests.
  rt.QTE_WIDGET_IMG = Object.freeze({ rush: { set: 28, frame: 0 }, release: { set: 27, frame: 0 } });
  rt.QTE_BAKED_RADIUS = Object.freeze({ tab: 0x4b });
  // @0x1a3ce4
  rt.qteRadiusByKind = { tab: rt.QTE_BAKED_RADIUS.tab };
  rt.qteWidgetLoads = new Map();
  // ---- [p6-AO] AH handoff APPLIED: the field view (ring per draw) ----
  rt.fieldView = null;
  // createRoP6FieldView over the SAME record bytes
  rt.lastSwap = null;
  // [p6-AO] {fieldNo, band} of the last ShowField-moment record application
  // ---- [p6-AO] AM handoff APPLIED: the talk portrait ----
  rt.costumeCatalog = rt.opts.costumeCatalog || null;
  rt.firedFrame = false;
  // [P6-C03] the confirmed select's close (ChangeAnsMot confirm leg -> rows' state-2 motions -> SetCloseMot
  // -> _sgTalkBack state 2 -> SelectAns): { row, start (the op100 record's identity), verbFrame, closeMotAt,
  // fireAt } while it runs; lastSelectClose = the last close's outcome (fired / timeout / closed / superseded).
  rt.selectClose = null;
  rt.lastSelectClose = null;
  // ---- [p6-CT] THE EVENT TIMER (src/game/rop6/timer.js; CT1-timers.md) ----
  // One EventTimer per loop (the device builds it with IngameEvent on every
  // in-game entry: ctor @0x1b3814 -> InitTimer(-1) @0x1b38e2). Its clock is
  // the loop's own tick counter `frame` (one tick = one 33 ms guest frame).
  // PAUSE legs: every fire (chaseCross above = Event::RunEventScript ->
  // PauseAllGameTimer(1) @0x1c8fa8; op211's fire @0x19b164 rides the same
  // call) and every HUD close (SetIngameCloseMot -> PauseAllTimer(1)
  // @0x1af398, openIngameMenu below). RESUME legs: the HUD's first draw
  // after it is (re)built (IngameGame::_cusBefore__OnDraw @0x1af750, latch
  // +0x100 armed by OnConstruct @0x1af268 -> PauseAllGameTimer(0) @0x1af7a2
  // unless a Tutorial lives @0x1af75e-@0x1af764) — the HOST calls
  // timerHudDraw() where it draws the field HUD — and the QTE/minigame ops
  // (PauseAllGameTimer(0) in ops 135-139 and 225-233: 13 sites, all `movs
  // r1,#0`). CHECK: the previous frame's IngameMain::Draw pass
  // (DrawTimer(1,false) @0x1c7916, DrawTimer(2,true) @0x1c7920) and the
  // select form's DrawTimer(0,1) (@0x1b5e12/@0x1b5e2e) run at the top of the
  // next tick, before its Run.
  rt.timer = createRoP6EventTimer({ patchPolicy: rt.patchPolicy });
}

function rop6InitLoopGroup5(rt) {
  rt.timerHud = false;
  // IngameMain state 0 with the IngameGame form built (timerHudDraw ran since the last fire/close)
  rt.timerHudLatch = false;
  // [IngameGame+0x100] (OnConstruct @0x1af268; cleared @0x1af7a6)
  rt.timerTutorialLatch = false;
  // [IngameGame+0x101] (OnConstruct @0x1af264; cleared @0x1af784)
  rt.timerFired = null;
  // the last expiry { idx, script, frame, via }
  rt.timerTutorial = null;
  // the last TutorialRun(0x16) the port has no lane for (named)
  rt.TIMER_RESUME_OPS = new Set([135, 136, 137, 138, 139, 225, 226, 227, 228, 229, 230, 231, 232, 233]);
  /** Route the k:'talent'/'talk-lane'(op145) events to the model.
   *  [p6-AS step 5] H-BB3 (BB §1-2, own re-derivation): the machine
   *  (panel + triple + shadow +0x274) PERSISTS across op142/blocks/chapters
   *  (StartTalent @0x15cdb0 clears NO triple/state/retry — own dis
   *  @0x15cdb0-@0x15ce2c; only op145 overwrites the triple). op142 opens
   *  (heartbeat level = u16@12 via SetHeartBeat @0x15cde0, 5 stages
   *  @0x15cdd4); op145 stores the verdict triple (EventTalent::SetSelect
   *  @0x15c784 — it may arrive BEFORE op142: the pending store is kept for
   *  a FRESH process only) + shadow 7; op151 arms the retry (RestartTalent
   *  @0x15c568 -> [form+0x2ec] @0x15c5a0, own dis) + shadow 0; ops152/153/
   *  154 are the closer verbs (SuccessTalent @0x15c50c, SetTalentSetDead
   *  @0x15c668, SetTalentOnlyUIClose @0x15c62c) — they only move the shadow
   *  (0/17/15; the form is NEVER destroyed, the triple NEVER cleared) and
   *  their 'talk' parks self-release (motion, no press, no model drop).
   *  SHADOW (the Talent-form +0x274 mirror; the vm session keeps the same
   *  mirror — same transition table, both persist across blocks; the model's
   *  reserved field is the render lane's, never written here): fresh 0
   *  (OnConstruct->SetState(0)); op145->7; answer-fire->5; op151/152->0;
   *  op153->17; op154->15 (BB-sourced 15-or-16: either is > 4, and op154
   *  polls its own leg anyway). An op142 'talk' park releases iff the
   *  shadow > 4 (ProcessStart @0x15a68c, own full-body dis); the closers'
   *  parks self-release on deterministic UI-side SetState completions (only
   *  op142 is gated here — the step-5 "142/151/152" phrasing described the
   *  shared poll entry, not the release events). [p6-AS step 6] RETRACT:
   *  the `talent-show-rescue` (color-back -> QuitGameStart -> SetState(5);
   *  BB-refused) is DISPROVEN from the bytes (AO-play4 step 6: s0 starts NO
   *  sprite motion at all — SetStartPnl(true)'s true legs are all Show(1)
   *  @0x15a89c-8c4 — so no sprite-end can fire the @0x15bc92 rescue or the
   *  _sgStart SetState(19) legs @0x15be22-28) — a FRESH hold (shadow 0 at
   *  op142, model just created) stops BY NAME as talent-fresh-hold, like
   *  the STALE hold (shadow <= 4 with prior talent; talent-stale-hold).
   *  Fresh belt Q1 deadlocks ON DEVICE (device bug, BB §8); the port
   *  surfaces the stop, never spins.
   *  NOT modelled (out of hunk scope, reported): the op151 retry fire
   *  (QuitGameStart runs [form+0x2ec] @0x15bc54 — the port arms the retry
   *  but never fires it, so fail-path retries stall where the device
   *  restarts; the verifier's forced keys never fail, so no shipped walk
   *  needs it yet) and the op154 15-vs-16 bit. */
  rt.pendingTalentSelect = null;
  rt.talentShadow = 0;
  // the +0x274 mirror (fresh 0; see above)
  rt.talentMotionHold = null;
  // { op, block, shadow, fresh } — a fresh/stale-hold park the tick() busy branch must NOT motion-release (named stop instead; backstop — the session refuses first with the same mirror)
  // [p6-AO round 10] { block, retry } — an op151 park the busy branch must
  // NOT motion-release (QuitGameStart-only release via talentRetry(); the
  // session holds the same mirror — this is the loop-side backstop).
  rt.talentRetryHold = null;
  // [p6-AS step 3] H-AZ1/H-AZ2: the finger inputs the ui reads through
  // talentFinger() — the pair bit is live from every op145, the stage is the
  // known-7 window (SetState(7) @0x15c7cc) or null (unmodelled/closed).
  rt.talentPairBit = null;
  rt.talentStageKnown = null;
  /** [p6-AS step 3] H-AY2: per-char talk placement (the EventChar 5 slots).
   *  op129 places, op130 leaves one char, op131 re-motions a placed char,
   *  op133 clears all; NO other leg clears (the native slots persist across
   *  blocks — startBlock/startEpisode are port verbs with no proven clear). */
  rt.talkPlacementByChar = new Map();
  // charId -> { slot, motion, flag, shake?: { flag, a, b } }
  // [p6-AO round 10] the shake LCG: DrawTalkChar jitters by (RandN(a),
  // RandN(b)) (RandN(n)=n?rand()%n:0 @0x1e8b28 via cflMath::GetInstance
  // @0x1ed458; X @0x161bc2-cc, Y @0x161bd2-e2) with the device rand() the
  // port cannot reproduce (Srand caller unproven), so the loop draws from
  // its own deterministic LCG — port-deterministic, never the device
  // sequence, never a pinned constant (trap #5). Draw order: X then Y.
  rt.shakeLcg = rop6MakeLcg(0x1adcf0);
}

function rop6InitLoopGroup6(rt) {
  // [p6-AO round 10] the LIVE field-sprite retargets (uid -> {motion,a,b,
  // flag,op}): op122 SetEvent_ChangeObjectMotion @0x14b0ee/@0x1ae578 (1,765
  // shipped) retargets a live sprite's motion via vtbl+0x48 ChangeMotion
  // @0x1adcf0 (motion idx 2, a=s16@10, b=s16@12, flag=(sb==0)?1:0). The
  // uid lookup NULL-skips (cbz @0x1ae586 — an unknown uid is a silent
  // miss, so the paint ignores unknown uids, never throws). Latest write
  // wins per uid (the device overwrites the motion state in place).
  rt.objMotionsByUid = new Map();
  // [p6-FAN] the per-(field,uid) live sprite state (render/rop6/fan.js): the cut
  // clock, the [0x50]/[0x51] alphas, the in-flight kind-2 second sprite and the
  // fade Proc state. Fresh keys per map = fresh objects per ShowField (the
  // record seeds motion/visibility; the animator owns the rest). fanSkip =
  // key -> {main, second}: the arming-tick hold per sprite (routeObjEvent sets
  // it exactly where the device's Draw would NOT advance: a SetActionIndex
  // RESET (main) or a fresh kind-2 second sprite (second); every other arm
  // leaves its sprite advancing, like the device's draw-then-advance).
  rt.fanByUid = new Map();
  rt.fanSkip = new Map();
  // [p6-FA] the cover wipes (op167/168): GameEffectManager's kind-1 slot, stepped ONE
  // device frame per tick (script apply behind the @0x19881a poll, Draw(0) @0x1c78d0,
  // Update @0x1c78f0); the host paints coverView().ops above the field.
  rt.coverLane = createRoP6CoverLane();
  // [p6-FA] MF3 art-gate counters (named, never silent): ticks the ShowField moment / the
  // cover lane waited for the host's art, and how often a hold budget passed without it.
  rt.coverArtWait = 0;
  // [p6-FAN] gap 3: Update_N's MoveField nudge ({dx, dy, view}), applied at the
  // TOP of tick N+1 — the device frame N shows the pre-Update field (Draw_N
  // runs before Update_N @0x1c78d0/@0x1c78f0), so the nudge is visible from
  // frame N+1. The view tag drops a nudge whose field re-showed (a fresh
  // object sits at the record origin, like the device).
  rt.coverNudgePending = null;
  rt.shownVia = null;
  // how the shown field came up: 'moment' (a held ShowField) | 'direct' (loadFieldBytes)
  rt.artHolds = { field: 0, cover: 0 };
  rt.artLate = { field: 0, cover: 0 };
  // ---- [p6-AC] the FIELD verbs (screen-tap -> object is the field lane's;
  // everything from the object id inward is here, over the session lanes) ----
  // [p6-AO] the loop remembers shown map records bounded by Pack 6's memory budget (MEM-09):
  // Map::ShowField loads the SHOWN map (@0x177a98-@0x177aba) and arms ITS band
  // (@0x177aca/@0x177ad2), so a ChangeMap cross swaps to resident records via LRU.
  rt.fieldRecords = new BoundedAssetCache({
  maxBytes: Math.floor(packMemoryBudget(6) * 0.12),
  maxEntries: 128,
  sizeOf: (entry) => (entry?.bytes?.byteLength ?? 0) + 4096,
  });
  // map id -> { bytes, rec }
  // [p6-AS] the ShowField HOLD state (the map4 race fix — see the owed-cross leg).
  // [P6-C04] {map, frames[, art: true][, failed: {part, why}][, overdue: true]} | null:
  // `frames` counts this phase's held ticks (the record phase, then the art phase);
  // `failed` / `overdue` are present only while the hold is reported on the refusal
  // surface. staleFires counts record-less fires: since P6-C04 only the walker's
  // never-loaded leg (no field shown, holdUnshownField off) still produces one.
  rt.fieldHold = null;
  rt.staleFires = 0;
  // [P6-C04] the host loader's verdicts per map id ({ part: 'record'|'art', why, frame }):
  // reported by the host (fieldLoadFailed) or seen here (record bytes that refuse). A
  // verdict never consumes the arm and never fires; it clears when the asset lands
  // (preloadFieldBytes / loadFieldBytes / the art predicate) or when the host retries.
  rt.fieldLoadFailures = new Map();
  // [p6-AS step 7] H-CG1: the [GameUtilSave+0x36] lock byte (THEATER Save @0x1f0c26-32
  // no-ops while nonzero; InitNonSaveGameData clears it @0x1a43fe). The port
  // arms it only through setSaveLock (its own file writes are synchronous,
  // so no transient arming exists — the gate is modelled, the moments noted).
  rt.saveLocked = 0;
  // [P6-C08] the last chapter clear's port record (tests / diagnostics; not a player verb)
  rt.lastChapterClear = null;
}

export function rop6InitPlayLoopRt(opts, deps) {
  const rt = { opts };
  Object.assign(rt, deps);
  rop6RegisterStateRt(rt);
  rop6RegisterTickRt(rt);
  rop6RegisterVerbsRt(rt);
  rop6RegisterEventsRt(rt);
  rop6RegisterVerdictsRt(rt);
  rop6RegisterTimersRt(rt);
  rop6RegisterFieldRt(rt);
  rop6RegisterSaveRt(rt);
  rop6RegisterMenuRt(rt);
  rop6InitLoopGroup1(rt);
  rop6InitLoopGroup1b(rt);
  rop6InitLoopGroup1c(rt);
  rop6InitLoopGroup2(rt);
  rop6InitLoopGroup3(rt);
  rop6InitLoopGroup4(rt);
  rop6InitLoopGroup5(rt);
  rop6InitLoopGroup6(rt);
  return rt;
}
