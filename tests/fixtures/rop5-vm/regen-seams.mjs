// Regen tests/fixtures/rop5-vm/seams.json — the [p5-BA] SEAM CENSUS.
//
// Drives EVERY block of BOTH reachable closures (chapter1.json + chapter2.json
// `blocks`) through the REAL play loop (`createRoP5PlayLoop` over the staged
// script000 bytes + the parsed xlsx tables + the mounted form router),
// answering each wait the way a player would:
//   text    -> the two-stage tap (reveal-skip, then advanceText — M-play §3,
//              KeyProcPrint @0x13ef80 / SetInputTypingSkip @0x182409)
//   choice  -> press+release inside the PLACED row 0 rect (X-H1 rows)
//   popup   -> the router CommonPopup YES tap (X-H4, @0x12e400 SelectYesNo)
//   parks the session drives itself (delay/obj/fight/clue...) -> wait
// Everything else ends the block BY NAME:
//   wait:<kind>     a park the host does not drive (`rop5-play-wait-unported`)
//   opcode:<n>      a declared refusal (unknown-opcode throw, recorded)
//   query:<name>    a server-fed game query the host cannot answer offline
//   netcb:<req>     an unenumerated StartNetwork request
//   vm:<reason>     any other named vm refusal
//   done            the block finished (finishedBlock set, phase done)
// Determinism: fixed clock (+16 ms/frame), fixed measure table, a
// per-block deterministic LCG (`makeRng(id)`, [p5-HA] GD-H2 — never `() => 0`,
// which pins every RandN to arm 0 and loops the 173000 ending roulette),
// per-block fresh loop/router/storage, frame cap 1600 (census max observed
// ~210; a cap hit lands in the record as `stalled:<waits>`).
//
// Usage: node tests/fixtures/rop5-vm/regen-seams.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const ASSETS5 = path.join(root, 'public', 'assets5');

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (fs.existsSync(staged)) return new Uint8Array(fs.readFileSync(staged));
  const { DEFAULT_PACK, extractEntry } = await import('../../../scripts/rop5-pack.mjs');
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`seams: no staged path for '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 960, height: 640 };
// Fixed layout table: Korean 3-byte lead = 14 px, everything else 7 px
// (same discipline as tests/rop5-scene.test.js / rop5-play.test.js).
const measure = (bytes, pos, len) => (len === 3 ? 14 : 7);

// Audio executor double: the census measures STORY seams, and the reducer
// keeps its own state — this never sounds, so no block can gate on playback.
const stubAudio = () => ({
  playAudioEvent() {},
  tickSound() {},
  snapshot() {
    return {
      ch: Array.from({ length: 6 }, () => ({ index: -1, vol: 60, loop: 1, playing: false })),
      opt: { vib: 1, bg: 60, eff: 60, voice: 60 },
    };
  },
  playUiSound(s) { return { id: s, file: 'stub' }; },
  setOption() {},
  playBgmFromSaved() { return { state: 'deferred' }; },
});
const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};

// [p5-HA] GD-H2: the census RNG. A CONSTANT `() => 0` is degenerate — `RandN(n)`
// (@0x10c3f4 `rand32() % n`) pins var25 = 0 forever, so the ending-roulette
// dispatchers 173350/351/352 (`RandN(10/7/8)`) always take the `Else` arm and the
// 173010 ⇄ 173350 quiz loop re-enters itself until the frame cap (GD §3: this
// OOMed two 4-8 GB heaps on a sweep). This is the native numerics' shape — a
// 32-bit LCG (`s = s*1664525 + 1013904223`, the same multiplier the K §6
// `cflRandom` note uses) — seeded per block id, so the census stays fully
// DETERMINISTIC (the sequence is a pure function of the seed) while every
// RandN gate actually gets distinct draws.
const makeRng = (seed = 0) => {
  let s = (seed >>> 0) || 0x9e3779b9; // nonzero start
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
};

export function classifyRefusal(r) {
  if (!r) return null;
  let m;
  if ((m = /^rop5-play-wait-unported:([\w-]+)/.exec(r))) return `wait:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: unknown-opcode:(\d+):/.exec(r))) return `opcode:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: unknown-game-query:([\w.]+)/.exec(r))) return `query:${m[1]}`;
  if ((m = /^rop5-play-script:rop5-vm: ([\w:.\-]+)/.exec(r))) return `vm:${m[1]}`;
  if ((m = /^rop5-play-netcb-unknown-req:(.+)/.exec(r))) return `netcb:${m[1]}`;
  // A choice tail whose RunEventScript id is only loadable under the scene
  // controller's defOffset (@0x14f0fa/@0x150f0e) — dead standalone (the
  // walker's edgeMiss `op104-branch:table-chunk-miss` set).
  if (/^rop5-play-event:rop5-vm: unknown-block:/.test(r)) return 'branch-def-gated';
  if ((m = /^rop5-play-(event|paint|sound):/.exec(r))) return `throw-${m[1]}`;
  if (/^rop5-play-select-timeout/.test(r)) return 'select-timeout';
  if ((m = /^rop5-play-([\w:.\-]+)/.exec(r))) return `play:${m[1]}`;
  return 'other';
}

/**
 * Drive one block id to done / named seam / cap (exported for the wiring
 * tests; see the header for the answer protocol). [p5-EA] When `seed` carries a
 * defOffset (the value a playthrough's band arms via op76/78, see
 * rop5-band-seeds.mjs), it is installed after the fire and before the first
 * frame so the block's local select tails resolve the way they do in context.
 */
export function driveBlock(deps, id, cap = 1600, seed = null, art = null) {
  const { boot, forms, createRoP5PlayLoop, createRoP5FormRouter } = deps;
  let clock = 1000;
  const advance = (ms = 16) => { clock += ms; };
  let seq = 0;
  let play = null;
  const router = createRoP5FormRouter({
    forms,
    surface: SURFACE,
    save: (info) => play.doSave({ ...info, via: 'router' }),
    audio: null,
  });
  play = createRoP5PlayLoop({
    boot,
    tables: boot.tables,
    audio: stubAudio(),
    surface: SURFACE,
    storage: memStorage(),
    measure,
    now: () => clock,
    rng: makeRng(id), // [p5-HA] GD-H2: a deterministic per-block LCG, not () => 0
    router,
    // [p5-HA] QTE item 4: the collision centre `[elem+0xc]/[+0x10]` is written
    // ONLY by the element's Draw @0x11d768 (a __SetStateSprite art leg), never
    // an op operand — so the HOST owns it. The census mounts it at the engine's
    // own centring (`GameQuickTimeEvent::Draw` @0x11df26-3c draws the centred
    // state sprite at (W>>1, H>>1)), exactly where the rush/release parent-
    // Timer press target sits. `tapQte` below presses inside it each frame, so
    // the gauge fills to the 288 cap -> a REAL WIN by the byte-settled rule
    // (@0x11cfbc/@0x11d000); with no press the @0x11d3d4 timeout gives a LOSS.
    // Never a free win: the win comes from the census's own presses.
    qteCenter: () => ({ cx: SURFACE.width >> 1, cy: SURFACE.height >> 1 }),
    // [p5-HE] HB-H2: the census mounts the STAGED ART through the render lane's
    // `createRoP5ArtMount` (a SYNC readFileSync transport resolves inside the
    // call, so a synchronous frame pump drives the cut-in/close-up sprite wraps
    // to their real terminals instead of parking at `wait:cutin`/`wait:closeup`).
    // It is OFF unless the caller passes it: `driveBlock(deps, id)` (the scene/
    // play control tests) still parks, exactly as before.
    art,
  });
  play.setChapter(0); // checkpoint lane needs an integer chapter (server-fed)
  play.startBlock(id);
  // [p5-EA] seed the defOffset a playthrough would carry into this band (armed
  // unlocked so the port's RunEventScript adds it, matching @0x150f0e; the
  // +0x24 defLock gates only the SetDefScriptOffset WRITE, not the add).
  if (seed && Number.isInteger(seed.offset)) play.sessionOf().loadDefOffset(seed.offset, !!seed.locked);
  const tap = (x, y) => {
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
    return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
  };
  const tapText = () => {
    const a = tap(500, 300);
    if (a.verb === 'reveal-skip') {
      advance();
      play.frame(); // the full reveal draws; the ack tap follows (@0x13efba)
      return tap(500, 300);
    }
    return a;
  };
  const tapPopupYes = () => {
    const rows = router.rowsOf('popup') ?? [];
    const row = rows.find((r) => r.panel === 'LeftButton') ?? rows[0];
    if (!row) return false;
    // [p5-S06 mfix] A-01: the YES centre — form 8 rests at the engine's
    // anchored rects (roP5AnchoredLayout), so a plain tap answers YES.
    tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
    return true;
  };
  // [p5-CA] BC H2: a mounted inquiry screen releases on a real tap, drained as
  // a verb next frame. The inquiry banner tap (AllTouch -> state 1 ->
  // resolveInquiryOpen) then the QuestBut (SelectCurAns -> resolveInquiryAns).
  // [p5-DA] CC H-CC5: the same protocol covers the four screens P5-CC landed
  // — popup-char (the AllTouch closer @0x1440b2 while the `popup` park holds
  // with kind 5), printpopup (the type-3 AllTouch release @0x12e34a while the
  // `printpopup` park holds), subs ([p5-S05] A-01: the form is RETAINED across
  // the quiz, so the census taps the CORRECT clue and the 100/-10 verdict chain
  // @0x1806fe ticks out to the state-10 release; the next op160 re-arms), and
  // insight (`pnlYesBut` @0x17d91c while the `insight` park holds; the closing
  // leg queues resolveInsight @0x140e8c).
  const tapRow = (screen, panel, fallbackFirst = false) => {
    const rows = router.rowsOf(screen) ?? [];
    const row = rows.find((r) => r.panel === panel) ?? (fallbackFirst ? rows[0] : null);
    if (!row) return false;
    const r = row.rect;
    tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
    return true;
  };
  const inqPass = new Map(); // [p5-S05] answer-list signature -> QuestBut taps so far
  const insPass = new Map(); // [p5-S05] insight column signature -> YES taps so far
  const tapVmScreen = () => {
    if (!router.stackOf().some((fr) => fr.screen === 'inquiry')) return false;
    const v = router.vmViewOf('inquiry');
    // [p5-S06] P5-C28: wait out the sprite legs instead of tapping.
    if (v?.stage === 'start' && v.mot === 'title-out') return true; // [0x1d4] end releases the park
    if (v?.stage === 'answer' && v.mot !== null) return true; // quest-in/quest-out/ans-out
    // [p5-S05] P5-C02: the answer fire now has consequences, so the census
    // rotates the picked answer on re-presentation (the 102003 hub rule) —
    // never an auto-win; every answer is a branch the script ships.
    if (v?.stage === 'answer' && v.count > 0) {
      const sig = v.answers.join(',');
      const pass = inqPass.get(sig) ?? 0;
      const want = pass % v.count;
      if (v.cursor < want) return tapRow('inquiry', 'pnlRBut');
      if (v.cursor > want) return tapRow('inquiry', 'pnlLBut');
      inqPass.set(sig, pass + 1);
      answered.formFire = (answered.formFire ?? 0) + 1;
      return tapRow('inquiry', 'pnlQuestBut');
    }
    return tapRow('inquiry', 'pnlAllTouch', true);
  };
  // [p5-DA] the CC-protocol answer of a player on each parked screen.
  const tapParkedScreen = (f) => {
    // [p5-S06] P5-C28: the CommonPopup type 1/2 confirm is answered YES at the
    // LeftButton (@0x12ea5a); the owner form sits under the popup.
    const top = router.stackOf().at(-1);
    if (top?.screen === 'popup' && (top.popupType === 1 || top.popupType === 2)) return tapPopupYes();
    if (f.popup && f.popup.kind === 5 && f.screens?.includes('popupChar')
      && f.waits.includes('popup')) {
      return tapRow('popupChar', 'pnlAllTouch', true); // AllTouch closer @0x1440b2
    }
    if (f.waits.includes('printpopup') && f.screens?.includes('popup')) {
      return tapRow('popup', 'AllTouch'); // type-3 release @0x12e34a
    }
    // [p5-GA] FC H-FC1: the game-over popup is now a MOUNTED surface (op255
    // form 59). A real NO (the give-up leg @0x1762fa → answerGameOverRetryGiveUp
    // → RunGameOverRetryScp @0x142454) is what a player does offline; the
    // give-up releases [ev+0x23c] and continues the walk (Retry needs the
    // 0x33/0x1d network replies and stays refused). Tapping the card row would
    // be inert; the NO row is `pnlTouch_RightBtn` (roP5GameOverActivate).
    if (f.waits.includes('retry') && f.screens?.includes('gameover')) {
      return tapRow('gameover', 'pnlTouch_RightBtn');
    }
    // [p5-S02] P5-C42: the time-up card (op256 form 59) waits for the player
    // (PopupTime_PopupCB @0x13e50c); the census answers YES (LeftBtn ->
    // answerPopupTimeUpYes -> [ev+0x240] fired ABSOLUTE + [ev+0x248]=1).
    if (f.waits.includes('timeup') && f.screens?.includes('timeup')) {
      return tapRow('timeup', 'pnlTouch_LeftBtn');
    }
    if (f.waits.includes('subs') && f.screens?.includes('subs')) {
      const v = router.vmViewOf('subs');
      if (!v) return false;
      // [p5-S06] P5-C26: the T13/T12 loop waits for the player's AllTouch.
      if ((v.stage === 'fail' || v.stage === 'end-success') && v.phase === 'loop') return tapRow('subs', 'pnlAllTouch');
      if (v.stage === 'intro') return false;
      if (v.stage !== 'answer') return true; // highlight/zoom/confirm/film/damage tick out
      if ((v.shown | 0) <= 0) return false; // no faithful tap yet
      // [p5-S05] A-01: the form is RETAINED across the quiz, so the walk must
      // answer the CORRECT clue to advance to the next op160 (9387/9390) and
      // reach the op162 end-success. A real tap on a shipped branch — v.answer
      // is the SET_24 column the tap must equal (@0x18035e-62); fall back to the
      // last revealed row when the host carried no answer value.
      const shown = Math.min(v.shown | 0, 5);
      const want = Number.isInteger(v.answer) && v.answer >= 0 && v.answer < shown ? v.answer : shown - 1;
      answered.formFire = (answered.formFire ?? 0) + 1; // [p5-S05] the answer now fires
      return tapRow('subs', `pnlClue_0${want}`);
    }
    if (f.waits.includes('insight') && f.screens?.includes('insight')) {
      const v = router.vmViewOf('insight');
      if (!v) return false;
      // [p5-S06] P5-C27: S0 title -> S1 (86) -> S2 select; the S2 9-row view
      // gates on the 3-frame cursor lockout; Plus/Insight -> S3 confirm whose
      // YES -> S4. The S4 correct-path tap (pnlAllTouch @0x17c9ca) then the
      // candle/outro chain ticks out.
      if (v.stage === 'title') return v.phase === 'out' ? true : tapRow('insight', 'pnlAllTouch'); // S0 @0x17c9a4
      if (v.stage === 'verdict' && v.phase === 'wait-tap') return tapRow('insight', 'pnlAllTouch'); // S4 @0x17c9ca
      if (v.stage === 'confirm') { // S3: YES/NO only after their intros
        if (v.phase === 'in') return true;
        answered.formFire = (answered.formFire ?? 0) + 1;
        return tapRow('insight', 'pnlYesBut');
      }
      if (v.stage !== 'select' || v.phase === 'in' || v.lock > 0) return true; // intros / S5 / S6 / lockout tick out
      const nL = Math.max(1, v.left.length);
      const nR = Math.max(1, v.right.length);
      const sig = `${v.left.join('|')}#${v.right.join('|')}`;
      const k = insPass.get(sig) ?? 0;
      const tL = k % nL;
      const tR = Math.floor(k / nL) % nR;
      if (v.leftCursor < tL) return tapRow('insight', 'pnlLDownBut');
      if (v.leftCursor > tL) return tapRow('insight', 'pnlLUpBut');
      if (v.rightCursor < tR) return tapRow('insight', 'pnlRDownBut');
      if (v.rightCursor > tR) return tapRow('insight', 'pnlRUpBut');
      insPass.set(sig, k + 1);
      answered.formFire = (answered.formFire ?? 0) + 1;
      return tapRow('insight', 'pnlInsightBut'); // S2 -> S3 (sound 90)
    }
    return false;
  };
  let f = null;
  const answered = { text: 0, choice: 0, popup: 0, vmscreen: 0 };
  // [p5-GA] FB H2: the 102003 hub answer. The FA protocol "choice -> row 0"
  // is right ONCE — a conversation hub (block 102003@102000: topic select
  // "내가 꺼낸 화제는...", every row re-checkpoints op119 and jumps back to
  // the same select) loops forever under a fixed row 0. A real player who
  // re-enters the SAME question picks a DIFFERENT topic. So on the k-th
  // presentation of one question signature, tap row (k mod rowCount) — the
  // FIRST pass stays row 0 (every single-pass block's path is unchanged),
  // re-passes rotate. Not an auto-win: every row is a real branch the script
  // ships; it is only the tap that re-enters.
  const choicePass = new Map();
  const logOf = () => {
    const st = play.status();
    return { net: st.net.slice(-4), events: st.events.slice(-4) };
  };
  for (let i = 0; i < cap; i += 1) {
    advance();
    f = play.frame();
    if (f.refusal) {
      return {
        block: id,
        result: 'seam',
        seam: classifyRefusal(f.refusal),
        refusal: f.refusal,
        frames: f.frames,
        answered,
        ...logOf(),
      };
    }
    // [p5-CA] a mounted inquiry screen owns the touch ONLY while its park is the
    // one held (inq-open -> AllTouch, inq-ans -> QuestBut). The router exposes no
    // frame-close, so after the verdict the (stale) frame stays stacked; gating
    // the tap on the live park keeps the walk from starving on it. Checked before
    // the generic text/choice taps so a live form is answered, never under-tapped.
    // [p5-DA] CC H-CC5: a parked form-shaped screen owns the touch first
    // (popup-char / printpopup / subs / insight — see `tapParkedScreen`).
    if (tapParkedScreen(f)) {
      answered.vmscreen += 1;
      continue;
    }
    if (f.screens && f.screens.includes('inquiry')
      && (f.waits.includes('inq-open') || f.waits.includes('inq-ans')) && tapVmScreen()) {
      answered.vmscreen += 1;
      continue;
    }
    // (P5-C07) while the montage park holds, the census plays the form the
    // way a player does: OK (any board — shipped 11/11/12 verdicts agree)
    // then the AcceptionDlg YES, tapped at the published control centres.
    // The close fade then fires the result; never an auto-resolve.
    if (f.waits.includes('minigame-montage') && f.montage) {
      const want = (f.montage.state === 2 || f.montage.state === 3) ? 'yes' : 'ok';
      const ctl = f.montage.controls.find((c) => c.id === want);
      if (ctl) {
        const r = ctl.rect;
        tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
        answered.montage = (answered.montage ?? 0) + 1;
        continue;
      }
    }
    // [p5-HA] QTE item 4: while the qte park holds, the census PRESSES inside
    // the mounted centre (the same point the engine's Draw writes to
    // `[elem+0xc]/[+0x10]` @0x11d768). That is a real player press the byte-
    // settled verdict machine reads (@0x11cfbc r=140 inside → gauge +bump/frame
    // to the 288 cap → WIN; outside/no press → the @0x11d3d4 timeout → LOSS).
    // The census wins by PRESSING, never by an auto-resolve — the free-win ban
    // stands. Counted separately so it is honest about what it did.
    if (f.waits.includes('qte')) {
      tap(SURFACE.width >> 1, SURFACE.height >> 1);
      answered.qte = (answered.qte ?? 0) + 1;
      continue;
    }
    if (f.popup) { tapRow(f.popup.screen ?? 'popup', 'pnlAllTouch', true); answered.popup += 1; continue; }
    if (f.choice && f.choice.rows?.length) {
      // [p5-GA] rotate only on RE-PRESENTATION of the same question (hub
      // break); the first pass always taps row 0.
      const sig = `${f.block}|${f.choice.q ?? ''}`;
      const pass = choicePass.get(sig) ?? 0;
      choicePass.set(sig, pass + 1);
      const idx = pass % f.choice.rows.length;
      const r = f.choice.rows[idx].touch;
      tap(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
      answered.choice += 1;
      continue;
    }
    if (f.waits.includes('text')) { tapText(); answered.text += 1; }
    if (f.phase === 'done') {
      return { block: id, result: 'done', seam: 'done', frames: f.frames, answered, ...logOf() };
    }
  }
  return {
    block: id,
    result: 'stalled',
    seam: `stalled:${(f?.waits ?? []).join('|') || 'busy'}`,
    frames: f?.frames ?? cap,
    answered,
    ...logOf(),
  };
}

/** Boot the census deps once (decode script000 + parse the router forms). */
export async function buildDeps() {
  const bootMod = await import('../../../src/packs/rop5/core/boot.js');
  const { createRoP5Boot, createRoP5PlayLoop, rop5RouterForms } = bootMod;
  const { createRoP5FormRouter } = await import('../../../src/packs/rop5/ui/router.js');
  const { computeBandSeeds } = await import('./rop5-band-seeds.mjs');
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const forms = await rop5RouterForms(fetchBytes);
  // [p5-HE] HB-H2: a SYNC staged-art mount for the census. The release legs need
  // only sprite-set bytes (`cutData`/`parsed`), never image draws, so NO
  // loadImage is supplied — the cut-in/close-up parks drive out on the real
  // sprite wraps the census could not reach with boot's one-microtask cache.
  // Painting is not the census's subject; this only lets it WALK PAST the art
  // parks. A missing/failed `1_<set>.bin` caches null (silent skip @0x192aac),
  // never a throw out of the frame loop.
  const art = await buildStagedArt();
  return { boot, forms, createRoP5PlayLoop, createRoP5FormRouter, seeds: computeBandSeeds(), mapEdge: await buildMapEdge(), art };
}

/** [p5-HE] HB-H2: build the census art mount over the staged sprite blobs. */
export async function buildStagedArt() {
  try {
    const { createRoP5ArtMount } = await import('../../../src/packs/rop5/resources/mount.js');
    return createRoP5ArtMount({
      loadSetBytes: (set) => {
        const p = path.join(ASSETS5, 'blobs', 'sprite.png', `1_${set}.bin`);
        return new Uint8Array(fs.readFileSync(p));
      },
    });
  } catch {
    return null; // staged bytes absent -> the census parks exactly as before
  }
}

/** [p5-GA] FB H2: build the staged node->scene MAP EDGE from the slm blobs on
 *  disk (`createRoP5MapEdgeTable`, render/rop5/field.js). `index` = the slm
 *  `/0` index blob, `readRecord(slot)` = `1_<slot>.bin`. `bandOfBlock(id)` is
 *  the value LoadField @0x14f145 arms into cGameInGameState+0x20 for the band
 *  that owns `id`; it REFUSES (null) the boot band (<2000), 58xxx (a map that
 *  was cut — no record names 58000), and any floor without a staged record, so
 *  a walk there never gets a guessed offset. Returns null (never throws) if the
 *  staged slm bytes are absent. */
export async function buildMapEdge() {
  try {
    const { createRoP5MapEdgeTable } = await import('../../../src/packs/rop5/render/field.js');
    const index = await fetchBytes('blobs/slm.png/0.bin');
    return createRoP5MapEdgeTable({
      index: new Uint8Array(index.buffer, index.byteOffset, index.length),
      readRecord: (slot) => {
        // Synchronous read of the staged slot (the census drives offline).
        const p = path.join(ASSETS5, 'blobs', 'slm.png', `1_${slot}.bin`);
        return new Uint8Array(fs.readFileSync(p));
      },
    });
  } catch {
    return null; // staged slm bytes missing -> no edge seed (band-seeds only)
  }
}

/** The full census: both closures, sorted, aggregated. */
export async function runSeamCensus() {
  const ch1 = JSON.parse(fs.readFileSync(path.join(here, 'chapter1.json'), 'utf8'));
  const ch2 = JSON.parse(fs.readFileSync(path.join(here, 'chapter2.json'), 'utf8'));
  const in1 = new Set(ch1.blocks);
  const in2 = new Set(ch2.blocks);
  const deps = await buildDeps();
  const ids = [...new Set([...ch1.blocks, ...ch2.blocks])].sort((a, b) => a - b);
  const seeds = deps.seeds ?? new Map(); // [p5-EA] per-block band defOffset (op76/78 GUESS)
  const mapEdge = deps.mapEdge ?? null; // [p5-GA] FB H2 staged node->scene edge
  const art = deps.art ?? null; // [p5-HE] HB-H2: the staged art mount the census walks with
  // [p5-GA] FB H2: the map-edge seed is DATA (the staged record LoadField
  // arms); the band-seeds table is a GUESS from op76 operands. FB §3 caught
  // the guess poisoning the 173xxx family (op76 operand 173009 is not a band;
  // the RECORD says 173000), so when both exist the EDGE wins, and the guess
  // is only tried where the edge has no record. An edge-seeded walk that
  // STALLS keeps the block's honest unseeded name (no-stall invariant).
  const { createMapSeeds } = await import('./rop5-map-seeds.mjs');
  const { bandFor } = createMapSeeds(mapEdge);
  const records = ids.map((id) => {
    let r = driveBlock(deps, id, 1600, null, art);
    // (P5-C07 audit) a block whose walk ANSWERS a montage park must be
    // re-driven with the band a playthrough carries: unseeded, the
    // montage close fires the RELATIVE id at offset 0 (global block 11
    // for 131003's 11) — a `done` that certifies the wrong continuation.
    // The owner band is the staged slm record's (mapEdge.bandOfBlock,
    // LoadField @0x14f145), and RunEventScript adds it with the defLock
    // on or off (@0x150f02-10), so seed unlocked like the edge legs.
    // [p5-S05] P5-C02: an investigation answer fire lands the same way
    // (ExitInquiryAns -> RunEventScript(result) +[0x20]); band-seed those
    // walks too so the consequence block is the shipped band-relative one.
    const formFired = (r.answered?.formFire ?? 0) > 0;
    if ((r.answered?.montage ?? 0) > 0 || formFired) {
      // [p5-S05] bandFor() walks the op3 call closure (a wrapper such as 1202
      // calls the band block 17350); mapEdge.bandOfBlock alone is null there.
      const band = bandFor(id);
      if (band !== null) {
        const rs = driveBlock(deps, id, 1600, { offset: band, locked: false }, art);
        if (rs.result !== 'stalled') {
          const was = r;
          r = rs; r.seeded = band;
          r.seedFrom = (was.answered?.montage ?? 0) > 0 ? 'montage-band' : 'form-band';
        }
      }
    }
    if (r.seam === 'branch-def-gated') {
      const band = bandFor(id);
      let accepted = false;
      if (band !== null) {
        const rs = driveBlock(deps, id, 1600, { offset: band, locked: false }, art);
        if (rs.result !== 'stalled' && rs.seam !== 'branch-def-gated') {
          r = rs; r.seeded = band; r.seedFrom = 'map-edge'; accepted = true;
        } else {
          r.edgeLoopBand = band; // kept honest; note the edge would stall/loop
        }
      }
      // [p5-EA] guess fallback where the edge has no record (boot band etc.):
      // the unique in-band armed op76/78 operand, same keep-further rule.
      if (!accepted && band === null && seeds.has(id)) {
        const seed = seeds.get(id);
        const rs = driveBlock(deps, id, 1600, seed, art);
        if (rs.result !== 'stalled') { r = rs; r.seeded = seed.offset; }
      }
    }
    r.ch = (in1.has(id) ? 1 : 0) + (in2.has(id) ? 2 : 0);
    return r;
  });
  const agg = new Map();
  for (const r of records) {
    const e = agg.get(r.seam) ?? { seam: r.seam, blocks: 0, done: 0, samples: [] };
    e.blocks += 1;
    if (r.result === 'done') e.done += 1;
    if (r.result !== 'done' && e.samples.length < 3) {
      e.samples.push({
        block: r.block,
        ch: r.ch,
        frames: r.frames,
        refusal: r.refusal ?? r.seam,
      });
    }
    agg.set(r.seam, e);
  }
  const table = [...agg.values()].sort((a, b) => b.blocks - a.blocks
    || (a.seam < b.seam ? -1 : 1));
  return {
    meta: {
      entry: 'every block of chapter1.json + chapter2.json driven through createRoP5PlayLoop (P5-BA seam census)',
      answers: 'text: two-stage tap; choice: row 0; popup: card AllTouch; inquiry: rotating answer per re-presentation; insight: cursors toward the answer key; subs: the correct clue on the retained form (@0x18035e-62); band-seeded; self-polling parks: wait; art parks: staged sync mount (HB-H2)',
      closures: {
        chapter1: ch1.blocks.length, chapter2: ch2.blocks.length, union: ids.length,
      },
      cap: 1600,
    },
    table,
    records,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('regen-seams.mjs')) {
  const census = await runSeamCensus();
  fs.writeFileSync(
    path.join(here, 'seams.json'),
    `${JSON.stringify(census, null, 1)}\n`,
  );
  const done = census.table.find((t) => t.seam === 'done');
  console.log(`wrote seams.json; ${census.meta.closures.union} blocks, done ${done?.blocks ?? 0}`);
  for (const t of census.table) {
    if (t.seam === 'done') continue;
    console.log(`  ${String(t.blocks).padStart(4)}  ${t.seam}  ${t.samples.map((s) => s.block).join(',')}`);
  }
}
