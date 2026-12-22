/** RoP6 (game pack 6, 회색도시 2 / Gray City 2) browser-live cases: boot + title +
 *  New Game -> the first scene. [p6-M]
 *
 *  REGISTRATION (lane-owned, runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *  `tests/headless/{cases,rop5-*}.mjs` are sibling-owned and are NOT touched.
 *
 *  What it proves, browser-live over the REAL staged bytes:
 *  - ?game=6 routes to the pack-6 arm (dataset game marker + owned #rop6-shell),
 *    the canvas mounts 1:1 to the live surface (Ux==Phy, never a baked LCD);
 *  - the boot loads the census + tables + script and every pinned count holds
 *    (367 chunks / 39,618 blocks / 303,665 commands, SOUND 13,455, image-sets 1940);
 *  - the ENTRY is NOT pack 5's: dataset.rop6Entry is `1->1001:absent` (block 1
 *    forwards to the deleted scene 1001 — derived, not assumed);
 *  - the REAL title form (id 33) mounts its SpriteGroup art decoded from the
 *    shipped containers through the runtime loader, PROVEN by pixel counts (a lit
 *    canvas readback, not a screenshot) and the reported source-pixel total;
 *  - a REAL canvas tap on the all-touch title (m_pnlTouch_AllOver @0x17dd54)
 *    fires New Game, the interpreter plays a shipped scene, and the first real
 *    Korean dialogue line is READ BACK from dataset.rop6Text at each beat.
 *
 *  [p6-Q] the autosave + reload-resume case adds:
 *  - ?block=2013 routes New Game to a shipped autosave scene; tapping its real
 *    dialogue to done lands an op114 autosave (SaveDData @0x153ad5 memcpys the
 *    event-bit table verbatim) into localStorage.roomofprey6.save (format
 *    roomofprey6.save/1, a >3 KB D payload + the A file); and
 *  - a reload with NO ?block reads that save and RESUMES the LATEST autosaved
 *    scene — dataset.rop6Resume='3000:saved' before the tap ([p6-AS]: 2013's
 *    op72 ChangeMap(3) now routes through the record lane to 3000->3002,
 *    whose op114 re-saves; the stale model stopped at 2013), running:3000
 *    after it — so a reload lands in the right place, not the fixed milestone.
 *
 *  [p6-W] ROUND 6 adds THE PLAYTHROUGH cases:
 *  - rop6-playthrough-chapter: New Game plays the CHAPTER (2009 -> 2100 -> 2101)
 *    by real taps, chasing the op73/ShowField crosses (dataset.rop6Cross), and
 *    drains to done with the hub offset armed (the next fire is a field tap);
 *  - rop6-select-cross-qte: two row-0 releases in 3010 (highlight, then confirm —
 *    ChangeAnsMot T @0x1b57b0) cross branch+defOffset into 3011 and STOP at a
 *    real QTE verdict by name — the join the block census records but never
 *    chases, proven with a finger.
 *
 *  [p6-AC] ROUND 7 adds THE EARNED VERDICT:
 *  - rop6-earned-qte: the map-1 record lane (dataset.rop6Field) fires hub 2000
 *    through ShowField/RunMapFirstScript, 2006 parks the op141 Play_Tab
 *    (dataset.rop6Verdict), ONE real press at the widget the model's plan()
 *    reports wins it (dataset.rop6Cross gains verdict:qte:2007), and the
 *    chapter drains to done at 2101 with the op114 autosave landed.
 *
 *  [p6-AS step 11] H-AX11 adds THE FIRST-RUN SCREENRATE LEG:
 *  - rop6-screenrate-firstrun: the title tap runs StateCheck (login chain +
 *    the gate) and a fresh run shows form 31 (15 named cells, 3 SET_07
 *    texts, the set-465 BG through screenrate-paint); real taps select
 *    type 0 (letterbox present) then type 1 (full surface), decide
 *    (stores + Save(3,-1,-1) + hub); a reload + title tap skips to the hub.
 *    rop6TitleToHub routes every older case through the same leg.
 *
 *  Rules honoured: node assert + Playwright page API only; throw on a failed
 *  assertion; no fabricated pass/skip; no auto-win (the player advances text by a
 *  real tap). A missing asset refuses by name, never a masked 404.
 *
 *  TRANSPORT SHIM: the qa-headless static server maps /assets5/ but not /assets6/
 *  yet (qa-headless.mjs is not [p6-M]-owned), so /assets6/* is fulfilled here with
 *  the REAL staged bytes off public/assets6/ (the dev-server /assets6 route HAS
 *  landed). Unknown paths fall through to the real server (a wrong boot fetch still
 *  404s and fails the case); no product behaviour is stubbed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { withTempDir } from '../../scripts/lib/node-resources.mjs';
import { poll } from './helpers.mjs';
import { createToucher } from './lib/rop6-touch.mjs';
import { dismissFirstCashHelp } from './lib/rop6-cash-guide.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import { rop6ArchiveExportSave, rop6ArchiveStage, rop6ArchiveZipList } from '../../src/packs/rop6/core/save-archive.js';
// [p6-AS step 10] H-CF2b: expectations computed from the shipped modules
// (the present geometry + the options screen's own row rects).
import { roP6FullViewFrame, rop6FieldRecord } from '../../src/packs/rop6/host/boot.js'; // [p6-RS] rop6FieldRecord: the shipped record's band for the Continue target
import { createRoP6SlmResolver } from '../../src/packs/rop6/render/field.js'; // [p6-RS] [p6-ID] the record FILE for a map id (index != id from 312)
import { ROP6_OPTION_GAME_ROWS, ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_TABS } from '../../src/packs/rop6/ui/options.js';
import { createRoP6GameSwitch, serializeRoP6Save, rop6SaveSlotView, rop6DFileName } from '../../src/packs/rop6/core/save.js';
import { rop6MakeResetDialog } from '../../src/packs/rop6/render/play-overlay.js';
import { planRoP6TransferConfirm } from '../../src/packs/rop6/render/transfer-paint.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
// [p6-TK] the game ticks at the guest's fixed 30 fps now (it ticked once per 60 Hz rAF): a wait that covered N guest
// frames needs up to 2x the real time. Applied where a case's tap loop waits on frame-counted script delays (2013's
// op120 delays total 100 frames: 1.7 s at 60 Hz, 3.3 s now, longer than the old 80 x 40 ms loop).
const TK_SLOW = 2;

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6OracleRaw(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    let lit = 0;
    try {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    } catch { lit = -1; }
    return {
      status: document.getElementById('status')?.textContent ?? null,
      dataPack: document.documentElement.getAttribute('data-pack'),
      game: d.game ?? null,
      shell: !!shell,
      rop6State: d.rop6State ?? null,
      rop6Refusal: d.rop6Refusal ?? null,
      rop6Surface: d.rop6Surface ?? null,
      rop6Census: d.rop6Census ?? null,
      rop6Tables: d.rop6Tables ?? null,
      rop6Script: d.rop6Script ?? null,
      rop6Entry: d.rop6Entry ?? null,
      rop6Title: d.rop6Title ?? null,
      rop6Paint: d.rop6Paint ?? null,
      rop6PaintLive: d.rop6PaintLive ?? null, // live title overpaint (vignette/logo/touch) painted+published parts
      rop6AccountLoad: d.rop6AccountLoad ?? null, // offline gate: hidden:flag0 when account portability is inactive
      rop6Fire: d.rop6Fire ?? null,
      rop6Play: d.rop6Play ?? null,
      rop6Text: d.rop6Text ?? null,
      rop6Save: d.rop6Save ?? null,
      rop6Resume: d.rop6Resume ?? null,
      rop6ResumeMap: d.rop6ResumeMap ?? null, // [p6-RS] the save's D-tail Map leg ('<map>:<sub>' | legacy:no-map-tail)
      rop6ResumeLane: d.rop6ResumeLane ?? null, // [p6-RS] the Continue lane taken
      rop6Block: d.rop6Block ?? null,
      rop6Cross: d.rop6Cross ?? null,
      rop6CrossOwed: d.rop6CrossOwed ?? null,
      rop6Field: d.rop6Field ?? null,
      rop6Verdict: d.rop6Verdict ?? null,
      rop6Waits: d.rop6Waits ?? null,
      rop6ChoiceHits: d.rop6ChoiceHits ?? null, // [P6-C03] the select's mounted rows
      rop6Choice: d.rop6Choice ?? null, // [P6-C03] the last release's leg
      rop6Slop: d.rop6Slop ?? null,
      // [p6-AX round 10 step f] the live QTE scalars (widget circle cx/cy —
      // the circle the earned press must land inside).
      rop6QteLive: d.rop6QteLive ?? null,
      rop6Press: d.rop6Press ?? null,
      // [p6-AJ] sound, the epigoal entry lane, and the reload-visible epi state
      rop6Sound: d.rop6Sound ?? null,
      rop6EntryLane: d.rop6EntryLane ?? null,
      rop6Epi: d.rop6Epi ?? null,
      rop6ResumeEpi: d.rop6ResumeEpi ?? null,
      // [p6-AO] the past-map-1 surface: residency, the ShowField swap, the
      // in-game menu byte, the talk-portrait plan, the touch ring, set 135.
      rop6Swap: d.rop6Swap ?? null,
      rop6Swaps: d.rop6Swaps ?? null,
      rop6Resident: d.rop6Resident ?? null,
      rop6Menu: d.rop6Menu ?? null,
      rop6Portrait: d.rop6Portrait ?? null,
      rop6Cos: d.rop6Cos ?? null,
      rop6Ring: d.rop6Ring ?? null,
      rop6TouchSet: d.rop6TouchSet ?? null,
      // [p6-AS step 3] H-AY1/H-AZ1/H-AZ2: portrait/field paint counts, the
      // portrait ink bbox, and the talent finger inputs.
      rop6PortraitPaint: d.rop6PortraitPaint ?? null,
      rop6PortraitBox: d.rop6PortraitBox ?? null,
      rop6PortraitSkipped: d.rop6PortraitSkipped ?? null,
      rop6PortraitTalk: d.rop6PortraitTalk ?? null,
      rop6FieldPaint: d.rop6FieldPaint ?? null,
      rop6TalentFinger: d.rop6TalentFinger ?? null,
      // [p6-AS step 7] the hub + wave-2 host surface.
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuCont: d.rop6MainmenuCont ?? null,
      rop6MainmenuRate: d.rop6MainmenuRate ?? null,
      rop6MainmenuBgm: d.rop6MainmenuBgm ?? null,
      rop6MainmenuPaint: d.rop6MainmenuPaint ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6MainmenuRefused: d.rop6MainmenuRefused ?? null,
      rop6EntryVia: d.rop6EntryVia ?? null,
      rop6Hud: d.rop6Hud ?? null,
      rop6HudTap: d.rop6HudTap ?? null,
      rop6Inven: d.rop6Inven ?? null,
      rop6InvenTap: d.rop6InvenTap ?? null,
      rop6Router: d.rop6Router ?? null,
      // [p6-AS step 10] H-CF2b: the screen-rate countdown + present geometry.
      rop6Opt: d.rop6Opt ?? null,
      rop6OptFullview: d.rop6OptFullview ?? null,
      rop6OptFrame: d.rop6OptFrame ?? null,
      // [p6-AS step 11] H-AX11: the StateCheck login chain + the ScreenRate leg.
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      // [p6-HL] P6-C14: the guest-tick oracle + stop latch + transfer surface.
      rop6Tick: d.rop6Tick ?? null,
      rop6GuestStop: d.rop6GuestStop ?? null,
      rop6Transfer: d.rop6Transfer ?? null,
      transferState: (() => {
        try {
          return shell._rop6Transfer.state();
        } catch {
          return null;
        }
      })(),
      audioEls: Array.from(document.querySelectorAll('#rop6-audio audio')).map((a) => ({
        id: a.id, src: (a.getAttribute('src') || '').slice(-24),
      })),
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null, lit },
      savedRaw: (() => {
        try {
          return { raw: localStorage.getItem('roomofprey6.save') };
        } catch { return { error: true }; }
      })(),
    };
  });
}

// [P6-C09] the save envelope is v2 (shared A + one D file per episode). The oracle reports the format of the
// RAW envelope and the payload lengths of the default (K-lane) episode's slot (the v1 projection).
// Frequent story polling only needs the current waits and receipts. The
// full oracle also reads every canvas pixel and the entire save envelope.
async function rop6Progress(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game').dataset;
    return {
      rop6Play: d.rop6Play, rop6Block: d.rop6Block, rop6Waits: d.rop6Waits,
      rop6ChoiceHits: d.rop6ChoiceHits, rop6Fire: d.rop6Fire, rop6Cross: d.rop6Cross,
      rop6QteLive: d.rop6QteLive, rop6Verdict: d.rop6Verdict, rop6Tutorial: d.rop6Tutorial,
    };
  });
}

async function rop6Oracle(page) {
  const o = await rop6OracleRaw(page);
  const sr = o.savedRaw;
  delete o.savedRaw;
  o.saved = (() => {
    if (sr && sr.error) return { error: true };
    const raw = sr ? sr.raw : null;
    if (!raw) return null;
    try {
      const env = JSON.parse(raw);
      const v = rop6SaveSlotView(env);
      return { format: env.format ?? null, dLen: (v.d ?? '').length, aLen: (v.a ?? '').length, vmLen: (v.vm ?? '').length };
    } catch { return { error: true }; }
  })();
  return o;
}

async function bootRoP6ToSettled(ctx, { query = '', inspect = true } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  ctx.record({ helper: 'assets6Shim', note: 'transport shim: real staged bytes off public/assets6' });
  const url = `${base}/?game=6${inspect ? '&inspect=1' : ''}${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame6', url });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.rop6Paint ?? ''));
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || (s.rop6State === 'title' && painted);
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} paint=${s.rop6Paint ?? '-'}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to a painted title / play / named refusal' });
}

const hasHangul = (s) => typeof s === 'string' && [...s].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});

// [p6-AS step 7] the hub navigation every play case shares (title ->
// CreateNextMenu -> MainMenu -> episode -> entry-new arm -> the AJ entry
// tail). Canvas taps for the surfaces with paint (title, hub); the
// episode screen is shell-driven (no paint module yet — same verbs the
// canvas taps route through). The entry-new arm is NEVER fired here: the
// entry tail (goal lane / resume / milestone / caller-named scene) runs
// INSTEAD, exactly the pre-existing entry code — the armed-but-replaced
// slot is the documented QA entry, and the hub path above it is real.
async function rop6TapCanvasCenter(page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  return { cx, cy };
}

// A design-space (1280x768) point -> a canvas tap. canvasPoint reads CSS
// px relative to the box, and rop6ToDesign scales by the BACKING size
// (css * 1280 / canvas.width) — so the inverse scales by the oracle's
// canvas.w/h (the live surface, e.g. 360x600) off the box origin.
async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

// [p6-AX round 10 step f] AV48: blind centre taps fired a field sprite
// (field-tap:7) whenever a beat landed with empty waits under load. The
// chapter case's TAP-WAIT-GATE is the file's own cure — tap only on a
// freshly sampled advanceable wait — and the tap point is never the
// screen centre: design points through the LIVE canvas box + surface.
async function rop6TapDesignLive(page, dx, dy) {
  const boxLive = await page.locator('#game').boundingBox();
  const sLive = await rop6Oracle(page);
  await rop6TapDesign(page, boxLive, { w: sLive.canvas.w, h: sLive.canvas.h }, dx, dy);
}

// Text/choice/itempop/printpopup waits tap the talk window's message area
// (design (640,700): between the AUTO/LOG + SKIP bottom cells, on the
// glyph run — glyphs aren't hittable, _pnlTTalk beneath advances).
async function rop6TapTextAdvance(page) {
  await rop6TapDesignLive(page, 640, 700);
}

// The drained-hub miss probe taps a point that reaches the field-miss leg
// (a clean field miss on the settled done layout — clear of the HUD twins
// and the ground-row sprites; the step-f mapping run pins (640,150)).
// [P6-UI-11] it must NOT refire the band: tap:field:rop6-field-tap-miss.
async function rop6TapRefire(page) {
  await rop6TapDesignLive(page, 640, 150);
}

// [p6-AX round 10 step f] the earned QTE press taps the LIVE widget circle
// from rop6QteLive (the plan sprite's geom.cx/cy — the circle the finger
// must land inside), canvas px scaled off the live box origin (exact at
// 1:1, proportional otherwise); unparseable falls back to the live box
// centre (the model's surface/2 anchor).
async function rop6TapQteWidget(page, qteLive) {
  const boxLive = await page.locator('#game').boundingBox();
  const sLive = await rop6Oracle(page);
  const m = /:cx(-?\d+):cy(-?\d+)/.exec(String(qteLive || ''));
  const cw = Number(sLive.canvas.w) || boxLive.width;
  const ch = Number(sLive.canvas.h) || boxLive.height;
  const px = m ? boxLive.x + (Number(m[1]) * boxLive.width) / cw : boxLive.x + boxLive.width / 2;
  const py = m ? boxLive.y + (Number(m[2]) * boxLive.height) / ch : boxLive.y + boxLive.height / 2;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  await rop6TapCanvasCenter(page, box);
  // [p6-AS step 11] H-AX11: the title tap runs the StateCheck leg (login
  // chain + the first-run gate). A fresh run stops at the ScreenRate
  // screen (form 31 — routed through below by two REAL canvas taps); a
  // chosen run skips straight to the hub (bne @0x17e11e).
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} rate=${s.rop6ScreenRate ?? '-'} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  assert.match(String(leg.rop6Login ?? ''), /^ok:\d+$/, 'the login chain ran (T1/T7/T2/T4 -> T19 -> T31 -> T37, every leg 0)');
  if (leg.leg === 'screenrate') {
    // Fresh: type-1 + decision, both REAL canvas taps at the LIVE cell
    // centres (preselect is fullview 1 on a fresh store, so the select
    // is the device no-op and the present never churns downstream).
    const cells = await page.evaluate(async () => {
      const probe = document.getElementById('rop6-shell')._rop6ScreenRate;
      if (probe) return probe.cells();
      // Production exposes no inspector handle. Derive the same live hit
      // rectangles from the staged form bytes (ING's production precedent).
      const { mountRoP6ScreenRate, ROP6_SCREENRATE_CELLS } = await import('/src/packs/rop6/ui/screen-rate.js');
      const files = await Promise.all(['1_30.bin', '0.bin'].map(async (name) => new Uint8Array(await (await fetch(`/assets6/blobs/gameui.png/${name}`)).arrayBuffer())));
      const mount = mountRoP6ScreenRate(files[0], files[1], {});
      if (mount.refusal) throw new Error(mount.refusal);
      return Object.fromEntries(['touch1', 'touchDecision'].map((key) => [key, { ...mount.byName.get(ROP6_SCREENRATE_CELLS[key]).rect }]));
    });
    assert.ok(cells.touch1 && cells.touchDecision, `form 31 cells live (${JSON.stringify(cells).slice(0, 120)})`);
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected (release-inside @0x1781c8)' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
    ctx.record({ helper: 'titleToHub:screenrate', cells });
  }
  // The state flips a tick BEFORE the hub dataset publishes (observed
  // hub:null with bgm set) — wait for the dataset, not just the state.
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub (CreateNextMenu -> MainMenu @0x191e6c)' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu, bgm: hub.rop6MainmenuBgm, paint: hub.rop6MainmenuPaint });
  assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
  assert.equal(hub.rop6MainmenuBgm, 's472.mp3', 'the hub BGM plays (SET_07 row 130 -> ChPlaySound @0x13dc94 @0x191f9c)');
  assert.match(String(hub.rop6MainmenuPaint), /^\d+\/\d+\/\d+$/, 'the hub painted (stand-in art until the streaming lane lands)');
  assert.ok(hub.canvas.lit > 500, `the hub put lit pixels on the canvas (${hub.canvas.lit})`);
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

async function rop6HubEpisodeToPlay(ctx, page, box, st, { block, blocks, describe }) {
  // The hub's episode twin (design 20,228,454,224 — read live below? No:
  // the twin rects are CI-module consts; the case taps their CENTER off
  // the CI §1 table (247,340) and the HIT dataset proves the twin).
  await rop6TapDesign(page, box, { w: st.canvas.w, h: st.canvas.h }, 247, 340);
  const ep = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
  }, { timeoutMs: 20000, describe: 'the hub episode tap entered the episode screen' });
  assert.equal(ep.rop6MainmenuHit, 'episode', 'the canvas tap hit the episode twin');
  await dismissEntryGuide(page, 'episode');
  // The entry-new arm (shell verb — the same verb canvas entry taps route
  // through), then the AJ entry tail (shell playEntry — the goal lane /
  // resume / milestone / caller-named scene, reached THROUGH the hub).
  const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
  assert.equal(arm.started, true, 'entry-new arms the episode (mode-4 StartGame intent @0x188262-70)');
  await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
  const fired = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe });
  // `blocks` (plural) admits the entry race: goal entries with a ChangeMap
  // tail may already have swapped bands by the sample (1011 -> 4000).
  assert.ok((blocks ?? [block]).includes(fired.rop6Block), `${describe} (landed block ${fired.rop6Block})`);
  ctx.record({ helper: 'hubEpisodeToPlay', block: fired.rop6Block, via: fired.rop6EntryVia });
  return fired;
}

// Fixer fixtures run the real production host (no inspect audio/render shims).
// A native-writer save is fixture staging (the ING production precedent).
// Title, screen-rate and Continue still traverse their real canvas handlers.
async function rop6FixerPlay(ctx) {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const save = JSON.stringify(serializeRoP6Save(gs, new TextEncoder().encode(JSON.stringify({ block: 2009, frame: 0 })), 0));
  await ctx.page.addInitScript((raw) => localStorage.setItem('roomofprey6.save', raw), save);
  const st = await bootRoP6ToSettled(ctx, { inspect: false, query: '&block=2009' });
  if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
  const box = await ctx.page.locator('#game').boundingBox();
  await rop6TitleToHub(ctx, ctx.page, box);
  await rop6TapDesignLive(ctx.page, 1149, 195);
  await ctx.page.waitForFunction(() => document.getElementById('game').dataset.rop6State === 'play' && !!document.getElementById('rop6-shell')._rop6Host.play, null, { timeout: 20000 });
}

export const cases = [
  {
    id: 'rop6-boot-title',
    title: 'Game pack 6 boot + title: real census/tables/script, the absent-scene entry, and SpriteGroup art proven by pixel counts',
    layer: 'browser-live',
    tags: ['boot', 'title', 'rop6', 'game6'],
    run: async (ctx) => {
      const st = await bootRoP6ToSettled(ctx);
      ctx.record({ case: 'rop6-boot-title', state: st.rop6State, entry: st.rop6Entry, title: st.rop6Title });
      if (st.rop6State === 'refused') {
        ctx.record({ branch: 'refused', refusal: st.rop6Refusal });
        throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      }
      // (0) routing: the pack-6 arm owns the page.
      assert.equal(st.game, '6', '?game=6 sets the game marker');
      assert.equal(st.dataPack, '6', 'html[data-pack=6] boundary flag');
      assert.ok(st.shell, 'the pack-6 shell (#rop6-shell) is mounted');
      // (1) every pinned count holds on the real bytes.
      assert.equal(st.rop6Census, '199/1940/12982', 'census: fttContainers/imageSets/mp3');
      assert.equal(st.rop6Tables, '34/13455', 'tables: 34 sheets / 13,455 SOUND rows');
      assert.equal(st.rop6Script, '367/39618/303665', 'script: 367 chunks / 39,618 blocks / 303,665 commands');
      // (2) the boot entry is NOT pack 5's: block 1 -> 1001, which is ABSENT.
      assert.equal(st.rop6Entry, '1->1001:absent', 'boot block 1 forwards to the deleted scene 1001');
      // (3) the live surface drives the canvas size (Ux==Phy; never a baked LCD).
      const [sw, sh] = String(st.rop6Surface).split('x').map(Number);
      assert.ok(sw > 0 && sh > 0 && st.canvas.w === sw && st.canvas.h === sh, 'canvas mounts 1:1 to the live surface');
      // (4) the real title form art landed: reported source-pixel total + a LIT canvas readback.
      assert.match(String(st.rop6Title), /^ready:16\/9\/9\/\d+$/, 'form 33: 16 registered, 9 groups, all 9 paintable');
      // [p6-VPF settled] frame-input's installTitlePainter splits the
      // settled drawList: the non-live calls rasterise into the memo and
      // publish as rop6Paint, the live calls (vignette pulse, logo,
      // touch blink) overpaint every frame and publish as rop6PaintLive.
      // Tick 0 is 1 static part (backdrop only) / 11 live appear parts;
      // once every group settles (slot-0 appear -> slot-1 steady,
      // ProcessTick @0x246e7a) the static set pins at 9 parts (backdrop
      // + regs 4/5/6/11/14) and, in the tick>=122 window where the logo
      // shine has left cut 0 and the touch gate (@496) has opened, the
      // live set is exactly 5 parts (vignette 1 + logo 3 + touch 1).
      // Poll for that settled window (it recurs every logo cycle)
      // instead of pinning whichever transient tick boot landed on.
      const settledPaint = await poll(ctx.page, async () => {
        const s = await rop6Oracle(ctx.page);
        const paint = String(s.rop6Paint ?? '');
        const live = String(s.rop6PaintLive ?? '');
        const ok = /^9\/\d+$/.test(paint) && /^5\/\d+$/.test(live);
        return ok ? { ok: true, value: s } : { ok: false, detail: `paint=${paint || '-'} live=${live || '-'}` };
      }, { timeoutMs: 60000, describe: 'title settles (static 9 parts + live 5 parts)' });
      const [parts, pixels] = String(settledPaint.rop6Paint).split('/').map(Number);
      const [liveParts, livePixels] = String(settledPaint.rop6PaintLive).split('/').map(Number);
      assert.equal(settledPaint.rop6AccountLoad, 'hidden:flag0', 'offline title hides m_sgAccountLoadBtn (account portability flag 0)');
      assert.equal(parts, 9, `settled static parts blitted (${parts})`);
      assert.equal(liveParts, 5, `settled live parts blitted: vignette + logo shine + touch (${liveParts})`);
      assert.ok(pixels > 300000, `reported static source pixels (${pixels})`);
      assert.ok(livePixels > 300000, `reported live source pixels (${livePixels})`);
      assert.ok(settledPaint.canvas.lit > 2000, `lit canvas pixels prove art drew on screen (${settledPaint.canvas.lit})`);
      return { title: st.rop6Title, paint: settledPaint.rop6Paint, live: settledPaint.rop6PaintLive, entry: st.rop6Entry, lit: settledPaint.canvas.lit };
    },
  },
  {
    // [p6-HL] P6-C14 (HL-05/HL-06): the device failure view REPLACES the game
    // surface (buildFailureView @0x4382e + setContentView @0x43836) after
    // fail() latches `failed` (@0x41c50); onDrawFrame exits while failed or
    // storageMaintenance holds (@0x41e40-0x41e50 -> return-void) and
    // onTouchEvent consumes every touch in those states (@0x418e8-0x41902 ->
    // return true). Browser-live proof on the title (a ticking guest whose
    // one tap would otherwise fire): a synthetic window error takes the
    // shipped fatal boundary, the guest-tick oracle FREEZES (no pump behind
    // the overlay), and a real canvas tap neither fires the title nor
    // restarts the clock. A synthetic ErrorEvent is not an uncaught
    // exception, so the harness error gate stays silent by construction.
    id: 'rop6-fatal-stop',
    title: 'Game pack 6 P6-C14: the fatal overlay stops the guest pump and owns every touch (HL-05/HL-06)',
    layer: 'browser-live',
    tags: ['fatal', 'input', 'clock', 'rop6', 'game6'],
    run: async (ctx) => {
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const { page } = ctx;
      const tickRun = (s) => Number(String(s.rop6Tick ?? '0/').split('/')[0]);
      // (1) the guest is alive: the tick oracle advances and nothing is stopped.
      const a = await rop6Oracle(page);
      await page.waitForTimeout(400);
      const b = await rop6Oracle(page);
      assert.ok(tickRun(b) > tickRun(a), `the guest ticks before the fault (${tickRun(a)} -> ${tickRun(b)})`);
      assert.equal(b.transferState?.stopped, false, 'the guest is not stopped before the fault');
      assert.equal(b.transferState?.fatal, false, 'no fatal surface before the fault');
      const fireBefore = b.rop6Fire;
      // (2) the shipped fatal boundary (window error -> rop6DcFatal -> latch).
      await page.evaluate(() => {
        const err = new Error('qa-fatal-stop');
        let ev;
        try {
          ev = new ErrorEvent('error', { message: 'qa-fatal-stop', error: err });
        } catch {
          ev = new Event('error');
        }
        if (!ev.error) Object.defineProperty(ev, 'error', { value: err });
        if (!ev.message) Object.defineProperty(ev, 'message', { value: 'qa-fatal-stop' });
        window.dispatchEvent(ev);
      });
      const stopped = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.transferState?.fatal === true && s.transferState?.stopped === true
          ? { ok: true, value: s }
          : { ok: false, detail: `fatal=${s.transferState?.fatal} stopped=${s.transferState?.stopped} transfer=${s.rop6Transfer}` };
      }, { timeoutMs: 20000, describe: 'the fatal surface shows and the guest-stop latches' });
      assert.equal(stopped.transferState.stopReason, 'fatal', 'the first (fatal) stop reason is the latched one');
      assert.equal(stopped.rop6GuestStop, 'fatal', 'the stop is published (rop6GuestStop)');
      // (3) the pump is frozen: >=20 guest periods pass with no tick granted.
      const frozenAt = tickRun(stopped);
      await page.waitForTimeout(700);
      const c = await rop6Oracle(page);
      assert.equal(tickRun(c), frozenAt, `no guest tick runs behind the fatal overlay (${frozenAt} -> ${tickRun(c)})`);
      // (4) a REAL tap on the overlay reaches no game handler: the title does
      // not fire and the clock stays frozen (buttons sit at the bottom; the
      // tap lands on the report area, design 640,200).
      const box = await page.locator('#game').boundingBox();
      await rop6TapDesign(page, box, c.canvas, 640, 200);
      await page.waitForTimeout(400);
      const d = await rop6Oracle(page);
      ctx.record({ case: 'rop6-fatal-stop', tickBefore: tickRun(b), tickFrozen: frozenAt, tickAfterTap: tickRun(d), state: d.rop6State, transfer: d.rop6Transfer });
      assert.equal(tickRun(d), frozenAt, 'the tap did not restart the guest clock');
      assert.equal(d.rop6State, b.rop6State, 'the tap never fired the screen beneath the overlay');
      assert.equal(d.rop6Fire, fireBefore, 'no title fire was recorded for the overlay tap');
      assert.equal(d.transferState?.fatal, true, 'the fatal surface still owns the screen');
      assert.equal(d.transferState?.stopped, true, 'the guest stays stopped (only a reload resumes)');
      return { tickBefore: tickRun(b), tickFrozen: frozenAt, stopReason: d.transferState.stopReason };
    },
  },
  {
    id: 'rop6-fixer-tick-fault-tail',
    title: 'P6-C14: a throwing VM tick leaves the real terminal keypad untouched in the current frame',
    layer: 'browser-live', tags: ['fatal', 'frame', 'minigame', 'rop6', 'game6'],
    run: async (ctx) => {
      await rop6FixerPlay(ctx);
      const before = await ctx.page.evaluate(() => {
        const loop = document.getElementById('rop6-shell')._rop6Host.play;
        loop.loadDefOffset(0, false); loop.startBlock(9400);
        for (let i = 0; i < 400 && !loop.verdictState().minigame; i += 1) {
          loop.tick();
          if (loop.waits().includes('text')) loop.advanceText();
          if (loop.waits().includes('printpopup')) loop.resolvePrintPopup();
        }
        if (loop.verdictState().minigame?.game !== 'keypad') throw new Error('the real block-9400 keypad did not arm');
        loop.minigameInput('cancel');
        for (let i = 0; i < 10; i += 1) loop.minigameInput('tick');
        if (!loop.verdictState().minigame) throw new Error('the keypad outro already ended');
        const observed = { miniFeeds: [], faults: [], paints: 0, ticks: 0 };
        window.__rop6FixerFault = observed;
        const error = console.error;
        // Capture ONLY the deliberately injected fault. The production fault
        // recorder must still run; every unrelated error goes to the QA gate.
        console.error = function (message, err, ...rest) {
          if (err?.message === 'qa-p6-terminal-tick-fault' && String(message).includes('frame fault caught (tick, x1)')) observed.faults.push(message);
          else error.call(this, message, err, ...rest);
        };
        const tick = loop.tick;
        loop.tick = function (...args) {
          observed.ticks += 1;
          if (observed.ticks === 1) throw new Error('qa-p6-terminal-tick-fault');
          return tick.apply(this, args);
        };
        const mini = loop.minigameInput;
        loop.minigameInput = function (...args) { observed.miniFeeds.push(args); return mini.apply(this, args); };
        const scene = loop.sceneView;
        // paintPlayScene reads sceneView before drawing the guest scene.
        // Observe that entry while retaining the real scene implementation.
        loop.sceneView = function (...args) { observed.paints += 1; return scene.apply(this, args); };
        return { minigame: JSON.stringify(loop.verdictState().minigame), cross: JSON.stringify(loop.crossState().path) };
      });
      await ctx.page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Transfer.state().stopped, null, { timeout: 10000 });
      await ctx.page.waitForTimeout(250);
      const after = await ctx.page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        return { ...window.__rop6FixerFault, stop: shell._rop6Transfer.state(), minigame: JSON.stringify(shell._rop6Host.play.verdictState().minigame), cross: JSON.stringify(shell._rop6Host.play.crossState().path) };
      });
      ctx.record({ case: 'rop6-fixer-tick-fault-tail', before, after });
      assert.equal(after.stop.stopReason, 'frame-fault');
      assert.equal(after.faults.length, 1, 'the real frame-fault recorder saw exactly the injected exception');
      assert.equal(after.ticks, 1, 'no second catch-up or later guest tick');
      assert.equal(after.paints, 0, 'no guest scene paint after the tick exception');
      assert.deepEqual(after.miniFeeds, [], 'no minigame frame or terminal verdict');
      assert.equal(after.minigame, before.minigame, 'the actual keypad state is unchanged');
      assert.equal(after.cross, before.cross, 'no lose-script cross was delivered');
      return { stopReason: after.stop.stopReason, ticks: after.ticks, paints: after.paints, miniFeeds: after.miniFeeds.length };
    },
  },
  {
    id: 'rop6-fixer-fatal-lifecycle',
    title: 'P6-C14: fatal -> pagehide/freeze/show preserves the last good real checkpoint byte for byte',
    layer: 'browser-live', tags: ['fatal', 'lifecycle', 'save', 'rop6', 'game6'],
    run: async (ctx) => {
      await rop6FixerPlay(ctx);
      const observed = await ctx.page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        const loop = shell._rop6Host.play;
        loop.startBlock(2009); loop.tick();
        if (!loop.doSave({ via: 'qa-pre-failure-checkpoint' }).saved) throw new Error('prior checkpoint did not land');
        loop.startBlock(5133); loop.tick();
        const raw = localStorage.getItem('roomofprey6.save');
        const error = new Error('qa-p6-fatal-before-hide');
        window.dispatchEvent(new ErrorEvent('error', { message: error.message, error }));
        window.dispatchEvent(new Event('pagehide'));
        document.dispatchEvent(new Event('freeze'));
        window.dispatchEvent(new Event('pageshow'));
        document.dispatchEvent(new Event('resume'));
        window.dispatchEvent(new Event('focus'));
        return { stop: shell._rop6Transfer.state(), unchanged: raw === localStorage.getItem('roomofprey6.save'), bytes: raw.length, life: document.getElementById('game').dataset.rop6Life };
      });
      ctx.record({ case: 'rop6-fixer-fatal-lifecycle', observed });
      assert.equal(observed.stop.stopReason, 'fatal');
      assert.ok(observed.bytes > 3000, 'a real saved checkpoint was compared');
      assert.equal(observed.unchanged, true, 'the entire prior save survives the stopped lifecycle edge');
      assert.match(observed.life, /guest-stopped/);
      return observed;
    },
  },
  {
    id: 'rop6-fixer-fatal-qte-phases',
    title: 'P6-C14: fatal owns down/move/up/cancel over a live shipped timing QTE',
    layer: 'browser-live', tags: ['fatal', 'input', 'qte', 'rop6', 'game6'],
    run: async (ctx) => {
      await rop6FixerPlay(ctx);
      await ctx.page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.startBlock(5133));
      // Production can still be loading this chunk. Let the real frame pump
      // arm and initialise the widget instead of assuming two manual ticks.
      await ctx.page.waitForFunction(() => {
        const qte = document.getElementById('rop6-shell')._rop6Host.play.verdictState().qte;
        return qte?.kind === 'timing' && qte.state.scale === 100;
      }, null, { timeout: 20000 });
      const before = await ctx.page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        const loop = shell._rop6Host.play;
        if (loop.verdictState().qte?.kind !== 'timing') throw new Error('shipped timing QTE did not arm');
        window.__rop6FixerTouches = [];
        const touch = loop.qteTouch;
        loop.qteTouch = function (...args) { window.__rop6FixerTouches.push(args); return touch.apply(this, args); };
        const error = new Error('qa-p6-fatal-timing');
        window.dispatchEvent(new ErrorEvent('error', { message: error.message, error }));
        return { qte: JSON.stringify(loop.verdictState().qte), press: document.getElementById('game').dataset.rop6TqPress || '', run: shell._rop6Host.clock().run };
      });
      const box = await ctx.page.locator('#game').boundingBox();
      await ctx.page.mouse.move(box.x + box.width / 2, box.y + box.height / 4);
      await ctx.page.mouse.down();
      await ctx.page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
      await ctx.page.mouse.up();
      await ctx.page.evaluate(() => document.getElementById('game').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })));
      await ctx.page.waitForTimeout(400);
      const after = await ctx.page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        return { qte: JSON.stringify(shell._rop6Host.play.verdictState().qte), press: document.getElementById('game').dataset.rop6TqPress || '', run: shell._rop6Host.clock().run, touches: window.__rop6FixerTouches };
      });
      ctx.record({ case: 'rop6-fixer-fatal-qte-phases', before, after });
      assert.equal(after.press, before.press, 'no timing-QTE press leaks from the fatal surface');
      assert.equal(after.qte, before.qte, 'all four pointer phases leave the QTE unchanged');
      assert.deepEqual(after.touches, [], 'no guest hardware-input delivery after failure');
      assert.equal(after.run, before.run);
      return { press: after.press, run: after.run, touches: after.touches.length };
    },
  },
  {
    id: 'rop6-fixer-maintenance-stop',
    title: 'P6-C14: real save export freezes the guest, retains its synchronous snapshot, and blocks later lifecycle writes',
    layer: 'browser-live', tags: ['maintenance', 'transfer', 'save', 'clock', 'rop6', 'game6'],
    run: async (ctx) => {
      await rop6FixerPlay(ctx);
      const before = await ctx.page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.clock().run);
      await ctx.page.waitForTimeout(350);
      const alive = await ctx.page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.clock().run);
      assert.ok(alive > before, 'the real guest was ticking before maintenance');
      const exported = await ctx.page.evaluate(async () => {
        const shell = document.getElementById('rop6-shell');
        const result = await shell._rop6Transfer.transfer.requestExport('save');
        const raw = localStorage.getItem('roomofprey6.save');
        window.dispatchEvent(new Event('pagehide'));
        document.dispatchEvent(new Event('freeze'));
        window.dispatchEvent(new Event('pageshow'));
        document.dispatchEvent(new Event('resume'));
        return { result, stop: shell._rop6Transfer.state(), snapshotBytes: raw?.length || 0, unchanged: raw === localStorage.getItem('roomofprey6.save'), run: shell._rop6Host.clock().run };
      });
      assert.equal(exported.result.ok, true, 'the intentional transfer operation completes');
      assert.equal(exported.stop.stopReason, 'maintenance');
      assert.equal(exported.stop.dialog.kind, 'result');
      assert.equal(exported.stop.dialog.restartAfter, true);
      assert.ok(exported.snapshotBytes > 3000, 'the synchronous transfer snapshot still lands after stopping');
      assert.equal(exported.unchanged, true, 'later lifecycle edges cannot write over the transfer snapshot');
      const box = await ctx.page.locator('#game').boundingBox();
      await ctx.page.mouse.click(box.x + box.width / 2, box.y + box.height / 4);
      await ctx.page.waitForTimeout(700);
      const after = await ctx.page.evaluate(() => ({ clock: document.getElementById('rop6-shell')._rop6Host.clock(), stop: document.getElementById('rop6-shell')._rop6Transfer.state() }));
      ctx.record({ case: 'rop6-fixer-maintenance-stop', before, alive, exported, after });
      assert.equal(after.clock.run, exported.run, 'no guest ticks after the real export begins maintenance');
      assert.equal(after.clock.suspended, true);
      assert.equal(after.stop.stopReason, 'maintenance', 'only a new owner can resume');
      return { run: after.clock.run, snapshotBytes: exported.snapshotBytes, stopReason: after.stop.stopReason };
    },
  },
  {
    id: 'rop6-fixer-modal-cancel',
    title: 'P6-C14: a non-latching HTTP modal synchronously cancels a synthetic captured gesture at its tracked point',
    layer: 'browser-live', tags: ['modal', 'input', 'qte', 'rop6', 'game6'],
    run: async (ctx) => {
      await rop6FixerPlay(ctx);
      const observed = await ctx.page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        const canvas = document.getElementById('game');
        const loop = shell._rop6Host.play;
        loop.startBlock(2009); // no QTE verdict; observe the real parser edges
        const touches = [];
        const touch = loop.qteTouch;
        loop.qteTouch = function (...args) { touches.push(args); return touch.apply(this, args); };
        const r = canvas.getBoundingClientRect();
        const send = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 73, pointerType: 'touch', isPrimary: true, buttons: 1, clientX: r.left + x * Math.floor(r.width) / 1280, clientY: r.top + y * Math.floor(r.height) / 768 }));
        send('pointerdown', 320, 250);
        send('pointermove', 400, 320);
        const tracked = touches.at(-1).slice(1);
        shell._rop6Transfer.transfer.reportHttpFailure('qa-p6-modal-ownership');
        shell._rop6Transfer.transfer.pollHttp();
        const atOpen = touches.map((row) => [...row]);
        // No pointerdown occurs on the modal. Synthetic input has no browser
        // capture/lostpointercapture assistance, which exposed the old gap.
        send('pointerup', 900, 500);
        send('pointercancel', 900, 500);
        shell._rop6Transfer.transfer.httpDismiss();
        const cleared = touches.length;
        send('pointermove', 450, 350);
        return { tracked, atOpen, after: touches, cleared, stop: shell._rop6Transfer.state(), run: shell._rop6Host.clock().run };
      });
      ctx.record({ case: 'rop6-fixer-modal-cancel', observed });
      const releases = observed.atOpen.filter((row) => row[0] === 'release');
      assert.equal(releases.length, 1, 'opening the modal cancels once before any further pointer event');
      assert.deepEqual(releases[0].slice(1), observed.tracked, 'native cancelActiveTouches queues type 2 at the tracked x/y, never a fabricated origin');
      assert.equal(observed.after.length, observed.cleared, 'no stale finger moves after dismissal');
      assert.equal(observed.stop.stopped, false, 'HTTP owns input without the fatal/maintenance latch');
      await ctx.page.waitForTimeout(350);
      const run = await ctx.page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.clock().run);
      assert.ok(run > observed.run, 'a non-latching modal retains the original live guest clock');
      return { releases, run };
    },
  },
  {
    id: 'rop6-newgame-play',
    title: 'Game pack 6 New Game: a real tap on the all-touch title fires the interpreter; the first Korean dialogue line is read back and advanced by taps',
    layer: 'browser-live',
    tags: ['play', 'input', 'title', 'rop6', 'game6'],
    run: async (ctx) => {
      const st0 = await bootRoP6ToSettled(ctx);
      if (st0.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st0.rop6Refusal}`);
      const { page } = ctx;
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      // [p6-AS step 7] title -> hub -> episode -> entry-new arm -> the AJ
      // entry tail (milestone 2009 — the same entry code, through the hub).
      const stHub = await rop6TitleToHub(ctx, page, box);
      const after = await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2009', describe: 'the hub entry reached the milestone scene' });
      ctx.record({ case: 'rop6-newgame-play', fire: after.rop6Fire, state: after.rop6State, play: after.rop6Play });
      assert.match(String(after.rop6Play), /^running:/, 'the loop is running a shipped scene block');
      // Advance dialogue by REAL taps until a Hangul line publishes (never a won
      // verdict: text is a tap wait the loop itself never answers), and the
      // SOUND lane is observed ([p6-AJ]: block 2009's ordered controller plays
      // are s255 FX then s472 — the chapter's first music, op93 @stream+1096).
      let line = '';
      let playStatus = null;
      let sound = null;
      let soundEls = [];
      for (let i = 0; i < 90; i += 1) {
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(40);
        const s = await rop6Oracle(page);
        line = s.rop6Text;
        playStatus = s.rop6Play;
        if (s.rop6Sound) { sound = s.rop6Sound; soundEls = s.audioEls; }
        if (s.rop6State === 'play' && /^(seam|done|refused):/.test(String(s.rop6Play))) break;
        if (/^\d+:s255\.mp3,s472\.mp3/.test(String(sound)) && hasHangul(line)) break;
      }
      ctx.record({ helper: 'playAdvanced', play: playStatus, sample: line.slice(0, 40), sound });
      assert.ok(hasHangul(line), `a real Korean dialogue line was published to the surface (${JSON.stringify(line.slice(0, 40))})`);
      assert.match(String(sound), /^\d+:s255\.mp3,s472\.mp3(?:,|$)/,
        'the CONTROLLER\'S ORDERED calls prove the New Game music: plays start s255 FX (one command before), s472 — the chapter\'s first BGM (op93 @0x14ad1a lane, AA §3/§5)');
      // In the ?inspect lane the element factory is a RECORDING proxy (media
      // range requests bypass page.route — P5-DD's finding), so no DOM <audio>
      // exists and the proof lives in the controller log above.
      assert.deepEqual(soundEls, [], 'the ?inspect lane mounted no real media element — the CONTROLLER log is the sound proof');
      return { line: line.slice(0, 60), play: playStatus, sound };
    },
  },
  {
    id: 'rop6-autosave-reload',
    title: 'Game pack 6 plays deeper: a shipped autosave block persists the flag store (op114 -> SaveDData @0x153ad5) and a reload lands on the saved scene',
    layer: 'browser-live',
    tags: ['play', 'input', 'save', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      // The transport shim must be in place before ANY game=6 load (the static server
      // has no /assets6 route), so install it before the storage-clearing pass.
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      // Block 2013 is a shipped scene with real print lines AND an op114 autosave; the
      // census drives it to done. Enter it explicitly via ?block=2013.
      const st = await bootRoP6ToSettled(ctx, { query: '&block=2013' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      // [p6-AS step 7] through the hub (?block=2013 = the caller-named scene).
      const stHub = await rop6TitleToHub(ctx, page, box);
      const fired = await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2013', describe: '?block=2013 routed the hub entry to the autosave scene' });
      assert.match(String(fired.rop6Play), /^running:/, 'the loop is running');
      // Poll the live oracle and tap only on a sampled text wait.
      // Blind taps burn the fixed budget during script delays and map loading.
      // The first save after 2013 or a terminal play state ends the walk.
      let sawHangul = false;
      let litPixels = 0;
      let save = null;
      let env = null;
      let lastSave = null;
      let taps = 0;
      const walked = await poll(page, async () => {
        const s = await rop6Oracle(page);
        if (hasHangul(s.rop6Text)) {
          sawHangul = true;
          if (s.canvas.lit > 0) litPixels = s.canvas.lit;
        }
        if (s.rop6Save && /^saved:2013$/.test(String(s.rop6Save))) { save = s.rop6Save; env = s.saved; }
        if (s.rop6Save) lastSave = String(s.rop6Save);
        const terminal = s.rop6State === 'play' && /^(done|seam|refused):/.test(String(s.rop6Play));
        if (terminal && !save && s.rop6Save) { save = s.rop6Save; env = s.saved; }
        if (terminal) return { ok: true, value: s };
        if (save && lastSave && lastSave !== save) return { ok: true, value: s };
        if (taps < 80 + 84 && /(^|,)text(,|$)/.test(String(s.rop6Waits || ''))) {
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.up();
          taps += 1;
        }
        return { ok: false, detail: `state=${s.rop6State} play=${s.rop6Play} waits=${s.rop6Waits || '-'} save=${lastSave || '-'} taps=${taps} cross=${s.rop6Cross || '-'}` };
      }, { timeoutMs: 45000, intervalMs: 40 * TK_SLOW, describe: 'the 2013 walk reached the next autosave or a terminal play state' });
      ctx.record({ case: 'rop6-autosave-reload', save, env, litPixels, lastSave, taps, cross: walked.rop6Cross });
      assert.ok(sawHangul, 'a real Korean line from block 2013 painted');
      assert.ok(litPixels > 0, `the dialogue frame put lit pixels on the canvas (${litPixels})`);
      assert.equal(save, 'saved:2013', 'the op114 autosave persisted the flag store under the pack-6 namespace');
      assert.ok(env && env.format === 'roomofprey6.save/2', 'the save envelope is the pack-6 format');
      assert.ok(env.dLen > 3000 && env.aLen > 0, `the D payload (event bits, ${env.dLen} b64) + A file persisted`);
      // [p6-AS] the CORRECTED routing: 2013 ends op72 ChangeMap(3) (UNLOCKED —
      // no op73/74 arms an offset in the block), so the ShowField moment HOLDS
      // for map 3's record, swaps, arms band 3000 @0x177ad2 and fires it:
      // block 3000 op3-chains to 3002, whose op114 autosaves with loop.block
      // still 3000 (op3-inline chains don't rechase). The stale model fired
      // defOffset 0 and stopped at 2013; the device never stops there (its
      // records are resident from boot @0x1af740).
      assert.equal(lastSave, 'saved:3000', 'the walk continued through the record lane and the chained scene autosaved');
      assert.ok(String(walked.rop6Cross || '').split('>').includes('map-first:3000'), `the walk crossed map-first:3000 (${walked.rop6Cross})`);
      // [p6-RB] PH-14 RE-PIN: the page going away (this reload's visibilitychange/
      // pagehide) now runs play.lifecycleSave — it writes the CURRENT block's START
      // state when a block fired after the last op114 (never a mid-block store) and
      // skips when the op114 save is newer. So the reload resumes the block the
      // walk was in at exit (3010 when the tap loop stopped at its select; 3000
      // when it stopped inside 3000), at or after the 3000 autosave. The exit
      // state is recorded AT the pagehide (this listener is registered after
      // the host's, so it runs right after the lifecycle leg): a fire between a
      // read here and the navigation cannot race the pin.
      await page.evaluate(() => {
        window.addEventListener('pagehide', () => {
          const p = document.getElementById('rop6-shell')._rop6Host.play;
          const ls = p.lastSave || null;
          sessionStorage.setItem('rb.exit', JSON.stringify({ block: p.block, life: document.getElementById('game').dataset.rop6Life || null, lastSave: ls ? { saved: ls.saved, block: ls.block, via: ls.via || null } : null }));
        });
      });
      // Reload with NO ?block: the host must read the save and resume the LATEST saved scene.
      await page.goto(String(ctx.baseUrl).replace(/\/+$/, '') + '/?game=6&inspect=1&r=' + Date.now(), { waitUntil: 'domcontentloaded' });
      const re = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return (s.rop6State === 'title' || s.rop6State === 'play') ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
      }, { timeoutMs: 60000, describe: 'the reload re-ran the pack-6 boot' });
      const rbAtExit = await page.evaluate(async () => {
        const { rop6SaveSlotView } = await import('/src/packs/rop6/core/save.js'); // [P6-C09] the position lives in the episode's D record
        const exit = JSON.parse(sessionStorage.getItem('rb.exit') || 'null');
        const raw = localStorage.getItem('roomofprey6.save');
        const env = raw ? rop6SaveSlotView(JSON.parse(raw)) : null;
        const pos = env && env.vm ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(env.vm), (c) => c.charCodeAt(0)))) : null;
        return { exit, pos };
      });
      const rbExit = rbAtExit.exit ? rbAtExit.exit.block : null;
      assert.ok(Number(rbExit) >= 3000, `the walk was at or past the 3000 autosave when the page went away (${JSON.stringify(rbAtExit.exit)})`);
      const rbLife = String(rbAtExit.exit.life);
      assert.match(rbLife, new RegExp(`^hidden:(pagehide|visibilitychange):(saved:${rbExit}|rop6-life-up-to-date):paused\\d+$`), 'the page going away ran the lifecycle leg');
      if (rbLife.includes(':rop6-life-up-to-date:')) {
        // no block fired after the op114: that save IS the exit block and stays
        assert.equal(rbAtExit.exit.lastSave && rbAtExit.exit.lastSave.block, rbExit, 'up-to-date: the last landed save is the exit block');
        assert.equal(rbAtExit.pos && rbAtExit.pos.via, undefined, 'the stored position is still the op114 autosave');
      } else {
        assert.equal(rbAtExit.pos && rbAtExit.pos.via, 'lifecycle', 'the stored position was written by the lifecycle leg (the exit block START, never mid-block)');
      }
      assert.equal(rbAtExit.pos && rbAtExit.pos.block, rbExit, 'the stored position is the exit block');
      assert.equal(re.rop6Resume, `${rbExit}:saved`, 'the reload read the LATEST saved position (the exit block’s start — [p6-RB] PH-14) and targets it');
      // [p6-AS step 7] the reload continues through the hub's CONTINUE twin
      // (m_pnlTouch_ContinueBtn ANCHORED (1019,151,261,88) [p6-VPF] F1, blob
      // 3836 @0x190f4c — the mode-8 StartGame leg @0x19107c [step 8 AV21:
      // the bl, not @0x19102c]), a real canvas tap, not the shell.
      // The authored event-twin overlap is gone (continue anchors to the
      // right column), so the twin centre is a clean tap.
      const stHub2 = await rop6TitleToHub(ctx, page, box);
      assert.match(String(stHub2.rop6Mainmenu), /^hub:\d+:epi/, 'a save is present, so continue shows');
      await rop6TapDesign(page, box, { w: stHub2.canvas.w, h: stHub2.canvas.h }, 1149, 195);
      const resumed = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
      }, { timeoutMs: 20000, describe: 'the hub continue after the reload starts the saved scene' });
      // [p6-INT3] RB x RS: the STORED position is RB's exit block (pinned above: 3000 from the
      // op114 autosave, or 3010 from the lifecycle leg), but the DEVICE continue (RS) does not
      // resume a block: it shows the saved MAP (Map+8 from the same envelope — RB's lifecycle
      // snapshot carries the Map leg too) and fires that map's band, so the scene is 3000 either way.
      assert.equal(resumed.rop6Block, '3000', `continue fired the saved map's band 3000 (the stored exit block was ${rbExit}) [p6-RS]`);
      assert.equal(re.rop6ResumeMap, '3:-1', '[p6-RS] the latest save carries the D-tail Map leg [Map+8 = 3, Map+0xc = -1]');
      assert.match(String(resumed.rop6ResumeLane || ''), /^device:3:3000->3000:/, '[p6-RS] the device continue: ShowField(3) fired band 3000');
      assert.equal(resumed.rop6EntryVia, 'hub-continue', 'the mode-8 leg ran (StartGame(0,0,[GS+6],-1) @0x177784)');
      return { save, block: resumed.rop6Block, resume: re.rop6Resume, litPixels, lastSave, rbExit: rbAtExit.exit, rbStored: rbAtExit.pos ? { block: rbAtExit.pos.block, via: rbAtExit.pos.via ?? null } : null }; // [p6-RB] which leg wrote the resume point
    },
  },
  {
    id: 'rop6-playthrough-chapter',
    title: 'Game pack 6 plays a CHAPTER by real taps: New Game 2009 crosses op73/ShowField into 2100 and 2101 (3 scenes, 40 lines), then stops drained with the hub offset armed',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    timeoutMs: 240_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      // [p6-AS step 7] through the hub (fresh: milestone 2009).
      const stHub = await rop6TitleToHub(ctx, page, box);
      const fired = await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2009', describe: 'the hub entry reached the milestone scene' });
      // Advance the chapter by REAL taps, sampling the dataset every beat: the
      // blocks the route visits, the Hangul lines that paint, and the crosses
      // the loop chased. No verdict is won (this chapter has none — pure text).
      const blocksSeen = new Set([fired.rop6Block]);
      const texts = new Set();
      let last = fired;
      let taps = 0;
      // [p6-AS] the AM portrait proof lives HERE (2009 ships speaker lines —
      // op64 [0,0,N,2,...] — while the goal-1 path ships none): sample the
      // plan every beat; a speaker line with the catalogue attached publishes
      // charId:modelIdx:layers (SetTalkCharCos @0x16149c lane, in-process
      // pinned against SET_13 + the 28-record catalogue).
      let portrait = null;
      let cos = null;
      const samplePortrait = (s) => {
        if (String(s.rop6Portrait || '').match(/^\d+:\d+:\d+$/)) portrait = String(s.rop6Portrait);
        if (String(s.rop6Cos || '').match(/^catalog:\d+$/)) cos = String(s.rop6Cos);
      };
      samplePortrait(fired);
      // [p6-AS] TAP-WAIT-GATED (same race as the epigoal close): a blind tap
      // landing on the drained chapter re-fires hub 2000 through
      // mapFirstScript (@0x177ae6 — by design), appending band:2000 crosses.
      // Tapping only on advanceable waits keeps the chapter to its own three
      // scenes; motion waits and drain frames are waited out.
      // [p6-HUB2 MF1]: the cap is 250, not 150, mirroring HUB-F5 — the same
      // 2009->2100->2101 tap-wait-gated drain paced out at 150 in-lane under
      // load (V-HUB: red 2/2 at taps 37/40, blocks 2009/2100/2101, cross
      // map-first:2100>map-first:2101; passes in isolation). Same assertion,
      // more patience. Test-only; no device address.
      // [p6-INT5] VD x HUB2 (same arithmetic as the F5 loop below): this drain crosses the same 5 op121
      // waits of 1 s + 12 op120 waits (201 -> 339 guest ticks = 152 more 30 ms polls), so HUB2's 250
      // stalls on the merged tree (red at cap 250, `running:375`) and the composed cap is 250 + 152 = 402.
      // [p6-FAN] + 250 more (was 150, now 400 on the fan tree): device-true cover holds (op167/168 wait
      // out their wipe, @0x19881a) consume wall time the same-tick release did not.
      // [p6-INT6] merge: composed cap 250 + 152 + 250 = 652 (HUB2 base + VD ticks + FAN cover holds).
      for (let i = 0; i < 250 + 152 + 250; i += 1) {
        last = await rop6Oracle(page);
        if (/^done:/.test(String(last.rop6Play))) break;
        if (/text|choice|itempop|printpopup/.test(String(last.rop6Waits || ''))) {
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.up();
          taps += 1;
        }
        await page.waitForTimeout(30);
        last = await rop6Oracle(page);
        if (last.rop6Block) blocksSeen.add(String(last.rop6Block));
        if (last.rop6Text && last.rop6Text.length > 1) texts.add(last.rop6Text);
        samplePortrait(last);
        if (/^done:/.test(String(last.rop6Play))) break;
      }
      ctx.record({ case: 'rop6-playthrough-chapter', taps, blocks: [...blocksSeen], cross: last.rop6Cross, play: last.rop6Play, hangul: texts.size, portrait, cos });
      assert.ok(blocksSeen.has('2009') && blocksSeen.has('2100') && blocksSeen.has('2101'),
        `the route crossed BOTH scenes on screen (blocks seen: ${[...blocksSeen].join(',')})`);
      assert.equal(last.rop6Cross, 'map-first:2100>map-first:2101',
        'the 159 cross is the armed-offset fire THROUGH THE RECORD LANE ([p6-AS]: the ShowField moment HOLDS for map 159\u2019s record instead of firing stale; the lock preserves 2100 either way @0x177ac4, and the label follows the taken lane — the FIRED blocks are unchanged); the map-1 cross runs the RECORD lane (loaded map-1 record @0x177ad2, locked by the op73 of 2100 so the armed 2101 fires through RunMapFirstScript @0x177a74)');
      assert.ok([...texts].some(hasHangul), 'real Hangul dialogue painted during the chapter');
      assert.ok(/^(done|idle):/.test(String(last.rop6Play)), `the chapter drains to done, no stall (${last.rop6Play})`);
      assert.ok(taps >= 34, `the player tapped through at least 34 lines (${taps})`);
      assert.ok(portrait, 'a speaker line published a portrait plan (charId:modelIdx:layers) — the talk portrait wears the equipped costume');
      assert.equal(cos, 'catalog:28', 'the costume catalogue parsed from the shipped bytes (28/28 records)');
      return { taps, blocks: [...blocksSeen], play: last.rop6Play, portrait, cos };
    },
  },
  {
    id: 'rop6-select-cross-qte',
    title: 'Game pack 6 forks by tap: a row answer in 3010 crosses (branch+defOffset @0x177990) into 3011 and stops at a REAL QTE verdict, by name — the census called it done',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    timeoutMs: 360_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1&block=3010`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx, { query: '&block=3010' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      // [p6-AS step 7] through the hub (?block=3010 = the caller-named scene).
      const stHub = await rop6TitleToHub(ctx, page, box);
      const fired = await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '3010', describe: '?block=3010 entered the choice scene' });
      let last = fired;
      let sawChoice = false;
      let sawSeamQte = false;
      let sawEarnedWin = false;
      const tLoop0 = Date.now();
      for (let i = 0; i < 640 && Date.now() - tLoop0 < 300000; i += 1) {
        // [P6-C03] a release HIGHLIGHTS, a second CONFIRMS: while a choice is mounted, tap row 0's
        // published centre (a blind centre tap misses the rows entirely now); else the pinned centre.
        const pre = await rop6Progress(page);
        const r0 = /(^|,)choice(,|$)/.test(String(pre.rop6Waits || ''))
          ? String(pre.rop6ChoiceHits || '').split(';').map((h) => /^row0:(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h)).find(Boolean)
          : null;
        if (r0) await rop6TapDesignLive(page, (+r0[1]) + ((+r0[3]) >> 1), (+r0[2]) + ((+r0[4]) >> 1));
        else if (pre.rop6Tutorial || /text|mono|printpopup|itempop/.test(pre.rop6Waits || '')) {
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.up();
        }
        await page.waitForTimeout(30);
        last = await rop6Progress(page);
        if (/(^|[:,])choice($|,)/.test(String(last.rop6Fire))) sawChoice = true;
        // [p6-AC] the centre tap is also the widget point now, so the finger
        // may WIN the parked tab QTE before the sampler sees the seam. Both
        // outcomes are honest: parked-by-name, or parked-and-earned-past.
        if (/^seam:seam:wait:qte/.test(String(last.rop6Play))) sawSeamQte = true;
        if (/verdict:qte:|tap:qte/.test(`${last.rop6Cross}>${last.rop6Fire}`)) sawEarnedWin = true;
        if ((sawSeamQte && !sawEarnedWin) || /^(refused|done):/.test(String(last.rop6Play))) break;
        if (sawEarnedWin) break;
      }
      ctx.record({ case: 'rop6-select-cross-qte', choiceTap: sawChoice, seam: sawSeamQte, earned: sawEarnedWin, cross: last.rop6Cross, play: last.rop6Play, block: last.rop6Block });
      assert.ok(sawChoice, 'a canvas tap answered the SELECT (choice wait) — the row-0 press is a legal fork, not a won verdict');
      assert.match(String(last.rop6Cross), /select-answer:3011/, 'the answer crossed to branch 11 + defOffset 3000 = 3011 (SelectAns @0x16468c)');
      assert.ok(sawSeamQte || sawEarnedWin, 'the route STOPPED at the QTE verdict — either parked there by name (no auto-win) or earned past it with a real inside press');
      return { block: last.rop6Block, cross: last.rop6Cross, seam: sawSeamQte, earned: sawEarnedWin };
    },
  },
  {
    id: 'rop6-earned-qte',
    title: 'Game pack 6 plays PAST the first quick-time by real taps: 1010 arms bit 1013 -> ShowField(map 1, record band 2000 @0x177ad2) fires hub 2000 (no op3 caller) -> 2006 -> the op141 Play_Tab parks -> ONE real press at the widget (inside @0x1a3286) wins -> 2007 -> 2009 -> 2100 -> 2101 drains with autosave',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'qte', 'rop6', 'game6'],
    timeoutMs: 600_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1&block=1010`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx, { query: '&block=1010' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return String(s.rop6Field || '').startsWith('prefetched:') ? { ok: true, value: s } : { ok: false, detail: `field=${s.rop6Field}` };
      }, { timeoutMs: 20000, describe: 'the map-1 record prefetched (ShowField loads it when map 1 is shown)' });
      const box = await page.locator('#game').boundingBox();
      // [p6-AX round 10 step f] no blind centre: the walk taps the live
      // widget circle / message area through fresh boxes (helpers above).
      // [p6-AS step 7] through the hub (?block=1010 = the caller-named scene).
      // 1010 runs in ~2 frames with no waiting op — the sample may catch the
      // entry 1010, the fired hub 2000, or the chained 2006 QTE park; the
      // cross + field asserts below are the proof, not the landing block.
      const stHub = await rop6TitleToHub(ctx, page, box);
      await rop6HubEpisodeToPlay(ctx, page, box, stHub, { blocks: ['1010', '2000', '2006'], describe: '?block=1010 entered the front story' });
      // 1010 has no waiting op (op195/op72/op2) — the rAF pump runs it in ~2
      // frames, so poll for the STORY being live (dialogue or the QTE seam),
      // not a specific block; the record was applied at New Game (before the
      // first tick — Map::ShowField reads its band @0x177ad2).
      const fired = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const live = s.rop6State === 'play' && (String(s.rop6Play || '').startsWith('seam:') || (s.rop6Text || '').length > 0 || /^2000$/.test(String(s.rop6Block)));
        return live ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} block=${s.rop6Block} play=${s.rop6Play}` };
      }, { timeoutMs: 20000, describe: 'the hub entry ran block 1010 and the front story began' });
      assert.ok(['1010', '2000', '2006', '2103'].includes(String(fired.rop6Block)), `the walk is on the front-story chain (${fired.rop6Block})`);
      assert.match(String(fired.rop6Field), /^ready:1:2000:7/, 'band 2000 + 7 eventable triggers on map 1');
      assert.ok(String(fired.rop6Cross || '').startsWith('map-first:2000'), `the ShowField record lane fired the hub (cross=${fired.rop6Cross})`);
      // REAL pointer taps for the whole front story. Every tap goes through the
      // page's pointerdown/pointerup handlers into the loop's player verbs.
      // While the walk is parked on the live unjudged tab QTE, the tap point
      // is the LIVE widget circle ([p6-AX round 10 step f]: rop6QteLive's
      // geom.cx/cy — the model anchors the widget at surface/2, the
      // engine's own pair @0x19fa84/@0x19faac; the canvas maps 1:1 J-ui §4):
      // inside by (dx^2+dy^2) <= r^2 @0x1a3286 for ANY radius — the earned
      // press, delivered exactly like a finger.
      let last = fired;
      let taps = 0;
      let sawHub = false;
      let sawPark = false;
      let won = false;
      let drained = false;
      const tLoop0 = Date.now();
      for (let i = 0; i < 1800 && Date.now() - tLoop0 < 510000; i += 1) {
        last = await rop6Progress(page);
        const cross = String(last.rop6Cross || '');
        const verdict = String(last.rop6Verdict || '');
        if (cross.startsWith('map-first:2000')) sawHub = true;
        if (verdict === 'qte:tab:0' || /wait:qte/.test(String(last.rop6Play || ''))) sawPark = true;
        // An earned press consumed by the QTE lane is also proof the route
        // PARKED there: dataset.rop6Fire reads 'tap:qte' only for a tap whose
        // waits() carried the verdict (the text lane says 'tap:text').
        if (/^tap:qte/.test(String(last.rop6Fire || ''))) sawPark = true;
        if (cross.includes('verdict:qte:2007')) won = true;
        if (/^done:/.test(String(last.rop6Play || ''))) { drained = true; break; }
        // [p6-AX round 10 step f] TAP-WAIT-GATED (AV48): a blind tap
        // landing with empty waits fires a field sprite (field-tap:7)
        // instead of advancing. Tap the LIVE widget circle only on a
        // sampled park (until the win crosses), the message area only on
        // a sampled advanceable wait; motion waits and drain frames are
        // waited out, never tapped.
        const parked = !won && (verdict === 'qte:tab:0' || /wait:qte/.test(String(last.rop6Play || '')));
        if (parked) {
          await rop6TapQteWidget(page, last.rop6QteLive);
          taps += 1;
        } else if (last.rop6Tutorial || /text|mono|choice|itempop|printpopup/.test(String(last.rop6Waits || ''))) {
          await rop6TapTextAdvance(page);
          taps += 1;
        }
        await page.waitForTimeout(40);
      }
      last = await rop6Oracle(page);
      ctx.record({ case: 'rop6-earned-qte', taps, hub: sawHub, park: sawPark, won, cross: last.rop6Cross, play: last.rop6Play, save: last.rop6Save });
      assert.ok(sawHub, 'the ShowField record lane fired hub 2000 (no op3 caller anywhere - probe over all 367 chunks); its ElseIf leg (bit 1013 armed by 1010) called 2006');
      assert.ok(sawPark, 'the route PARKED on the first quick-time (op141 Play_Tab in 2103) - the machine published qte:tab:0 with nothing auto-answered');
      assert.ok(won, `a real inside press won it and the route chased verdict:qte:2007 (cross: ${last.rop6Cross})`);
      assert.ok(drained, `the story kept running past the quick-time and drained to done (${last.rop6Play})`);
      assert.match(String(last.rop6Cross), /verdict:qte:2007>map-first:2100>map-first:2101/, 'the win ran 2007 -> 2009 -> 2100 -> 2101 ([p6-AS]: the 159 cross now holds for the record and labels map-first — the fired blocks are unchanged)');
      assert.equal(String(last.rop6Save), 'saved:2101', 'block 2101 op114 autosaved the flag store (the earned story persists)');
      assert.ok(taps >= 40, `>=40 real pointer taps drove the front story including the earned press (${taps})`);
      return { taps, cross: last.rop6Cross, play: last.rop6Play, save: last.rop6Save };

    },
  },
  {
    id: 'rop6-epigoal-and-clear',
    title: 'Game pack 6 [p6-AJ]: the EpiGoal table enters the story (SET_16[0] word+8 = 1010 fired RAW by RunMapFirstScript @0x177a44), a real closing block CLEARS the episode through op79 -> [GS+6] -> SetEpiState, and the state SURVIVES a RELOAD',
    layer: 'browser-live',
    tags: ['play', 'input', 'save', 'route', 'rop6', 'game6'],
    timeoutMs: 240_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      // (a) THE GOAL ENTRY: ?episode=0&goal=0 — New Game must NOT name a block:
      // it ARMS Map+0x18 from SET_16 row 0 (@0x176424) and the ShowField tail
      // fires it RAW (@0x177a42-44 slot>=0 leg -> RunEventScript(1010, 1)).
      await page.goto(`${base}/?game=6&inspect=1&episode=0&goal=0&r=${Date.now()}`, { waitUntil: 'domcontentloaded' });
      const st = await bootRoP6ToSettled(ctx, { query: '&episode=0&goal=0' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return String(s.rop6Field || '').startsWith('prefetched:') ? { ok: true, value: s } : { ok: false, detail: `field=${s.rop6Field}` };
      }, { timeoutMs: 20000, describe: 'the map-1 record prefetched' });
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      // [p6-AS step 7] title -> hub, then hub -> play (goal arm still applies).
      const stHub = await rop6TitleToHub(ctx, page, box);
      // 1010 runs in ~2 frames — the sample may catch 1010, 2000 or 2006
      // (the case's own landing assertion below admits all three); the lane
      // + RAW cross are the proof, not the landing block.
      await rop6HubEpisodeToPlay(ctx, page, box, stHub, { blocks: ['1010', '2000', '2006'], describe: 'the StartGame goal arm fired SET_16[0] word+8 = 1010' });
      // The block publishes at the entry instant but the fire log a tick
      // later (observed cross:null on the entry sample) — wait for the log.
      const entry = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const go = s.rop6State === 'play' && /^running:/.test(String(s.rop6Play)) && s.rop6Cross;
        return go ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} play=${s.rop6Play} lane=${s.rop6EntryLane} cross=${s.rop6Cross ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'New Game ran the StartGame goal arm' });
      ctx.record({ case: 'rop6-epigoal-and-clear', lane: entry.rop6EntryLane, block: entry.rop6Block, cross: entry.rop6Cross });
      assert.equal(String(entry.rop6EntryLane), 'epigoal:0->1010', 'the entry fired SET_16[0] word+8 = 1010 — the TABLE named it, not the host');
      assert.match(String(entry.rop6Cross), /^map-first-slot:1010/, 'the slot >= 0 leg fired RAW (RunEventScript(slot,1) @0x177a44), NOT 0+band');
      // 1010 has no waiting op (op195/op72/op2) — by the sample it may already
      // have raced into the hub fire; the CROSS proves the RAW fire happened.
      assert.ok(['1010', '2000', '2006'].includes(String(entry.rop6Block)), `the walk is on the goal-entered chain (${entry.rop6Block})`);
      // (b) THE CLOSE: reload forced at the real closing block 30006 with the
      // episode armed (?block=30006&episode=0): op79 -> SetSwitchClear(-1) reads
      // [GS+6]=0 -> SetEpiState(0,3,0) @0x1485bc; SetSwitchClear's own
      // GameUtilSave::Save @0x1485d2 persists through the loop autosave.
      await page.goto(`${base}/?game=6&inspect=1&block=30006&episode=0&r=${Date.now() + 1}`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st2 = await bootRoP6ToSettled(ctx, { query: '&block=30006&episode=0' });
      if (st2.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st2.rop6Refusal}`);
      // [p6-AS step 7] through the hub (?block=30006 = the caller-named scene).
      const box2 = await page.locator('#game').boundingBox();
      const stHub2 = await rop6TitleToHub(ctx, page, box2);
      await rop6HubEpisodeToPlay(ctx, page, box2, stHub2, { block: '30006', describe: '?block=30006 entered the closing scene' });
      let last = st2;
      // [p6-AS] TAP-WAIT-GATED taps: tap only while the oracle shows a wait a
      // tap can ADVANCE (text/choice/itempop/printpopup — ROP6_VM_SEAM_KINDS.tap
      // @vm.js:335). A tap decided on a MOTION wait (staff/delay/effect —
      // 30006's tail is full of them) executes AFTER the motion self-drains:
      // the live scene is done with no waits, so the tap re-fires the hub
      // band through mapFirstScript (@0x177ae6 — by design) instead of
      // advancing. Gating on tap waits keeps every tap a real advance;
      // motion waits, holds and drain frames (running, no tap wait) are
      // waited out, and the settle is caught deterministically.
      // [p6-INT5] VD x AJ: op121 delays are device-true seconds now, so the motion-wait tail outlasts 420
      // samples (~20 s wall). Same proof (tap-only playout to done/seam), wall-budgeted at 90 s.
      const t0 = Date.now();
      for (let i = 0; i < 3000 && Date.now() - t0 < 220000; i += 1) {
        last = await rop6Oracle(page);
        if (/^(done|refused|seam):/.test(String(last.rop6Play))) break;
        if (/text|choice|itempop|printpopup|mono/.test(String(last.rop6Waits || ''))) {
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.up();
        }
        await page.waitForTimeout(24);
      }
      last = await rop6Oracle(page);
      ctx.record({ case: 'rop6-epigoal-and-clear', close: last.rop6Play, epi: last.rop6Epi, save: last.rop6Save, block: last.rop6Block });
      assert.match(String(last.rop6Play), /^(done|seam):/, `the closing block played out under tap-only input (got ${last.rop6Play} — a seam is the player's next earned verdict, named not won)`);
      assert.equal(String(last.rop6Epi), '0:3', 'epi 0 CLEARED (GetEpiState @0x152c88 reads 3) through the real op79/197 lane');
      assert.match(String(last.rop6Save), /^saved:/, 'SetSwitchClear saves on the spot (@0x1485d2) — the autosave landed');
      // (c) THE RELOAD: a fresh boot reads the save; the epi state must be there
      // BEFORE any tap (the restored store feeds the EpisodeMenu's cleared row).
      await page.goto(`${base}/?game=6&inspect=1&r=${Date.now() + 2}`, { waitUntil: 'domcontentloaded' });
      const re = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return (s.rop6State === 'title' || s.rop6State === 'play') ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
      }, { timeoutMs: 60000, describe: 'the reload re-ran the pack-6 boot' });
      ctx.record({ case: 'rop6-epigoal-and-clear', resume: re.rop6Resume, resumeEpi: re.rop6ResumeEpi });
      assert.equal(String(re.rop6ResumeEpi), '0:3', 'the cleared chapter SURVIVES the reload — the episode menu would read epiState(0) = 3 from the restored store');
      return { lane: entry.rop6EntryLane, epi: last.rop6Epi, save: last.rop6Save, resumeEpi: re.rop6ResumeEpi };
    },
  },


  {
    id: 'rop6-map4-and-menu',
    title: 'Game pack 6 [p6-AO]: the episode menu goal 1 fires 1011 RAW, the ShowField moment swaps to MAP 4 (band 4000 from the resident record), the in-game menu open/close legs answer by real hook, and the 4000 hub chain plays ([p6-AS]: no speaker lines ship on this path, so the portrait proof lives on the chapter)',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx, { query: '&episode=0&goal=1' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return String(s.rop6Field || '').startsWith('prefetched:') ? { ok: true, value: s } : { ok: false, detail: `field=${s.rop6Field}` };
      }, { timeoutMs: 20000, describe: 'the map-1 record prefetched' });
      // a real release opens the lane; the frontier residency + costume fetch ride
      const box = await page.locator('#game').boundingBox();
      // [p6-AX round 10 step f] no blind centre: the walk taps the message
      // area through fresh boxes (helpers above), gated on sampled waits.
      // [p6-AS step 7] title -> hub, then the hub's episode click until the
      // goal lane RUNS (the map-1 record prefetch is an async fetch; the lane
      // needs play.fieldState().loaded at the entry moment — an entry that
      // races it falls back to the milestone entry, so the case keeps
      // entering until the TABLE names the block).
      const stHub = await rop6TitleToHub(ctx, page, box);
      // 1011's tail is ChangeMap(4): the sample may catch the pre-hold 1011
      // or the post-swap 4000 — the entryLane poll below proves the RAW fire.
      await rop6HubEpisodeToPlay(ctx, page, box, stHub, { blocks: ['1011', '4000'], describe: 'the goal-1 lane named its block' });
      const entered = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /^epigoal:1->1011/.test(String(s.rop6EntryLane)) ? { ok: true, value: s } : { ok: false, detail: `lane=${s.rop6EntryLane} block=${s.rop6Block}` };
      }, { timeoutMs: 20000, describe: 'the goal-1 entry lane armed' });
      if (!entered) throw new Error(`the goal-1 entry lane never armed (last state ${JSON.stringify(await rop6Oracle(page)).slice(0, 220)})`);
      ctx.record({ case: 'rop6-map4-and-menu', lane: entered.rop6EntryLane, resident: entered.rop6Resident, touchSet: entered.rop6TouchSet });
      assert.match(String(entered.rop6Resident), /\+4:4000/, 'the frontier residency fetched map 4’s record (cSlm LoadResourceData @0x1af740 shape)');
      assert.equal(String(entered.rop6TouchSet), 'resident:135', 'the touch-ring art set is supplied (AH handoff)');
      // drive the walk with real taps until the cross shows the SWAP.
      let last = entered;
      let swapped = null;
      for (let i = 0; i < 420; i += 1) {
        last = await rop6Oracle(page);
        if (/\|4:4000/.test(String(last.rop6Swaps ?? ''))) { swapped = last; break; }
        // [p6-AX round 10 step f] TAP-WAIT-GATED (AV48): the message area
        // only on a sampled advanceable wait — a blind tap landing with
        // empty waits fires a field sprite (field-tap:7) instead of
        // advancing; motion waits and drain frames are waited out.
        if (/text|choice|itempop|printpopup/.test(String(last.rop6Waits || ''))) {
          await rop6TapTextAdvance(page);
        }
        await page.waitForTimeout(24);
      }
      ctx.record({ case: 'rop6-map4-and-menu', swap: swapped && swapped.rop6Swap, cross: swapped && swapped.rop6Cross, block: swapped && swapped.rop6Block });
      assert.ok(swapped, `the ShowField moment swapped to map 4 (dataset reached ${last.rop6Swaps})`);
      assert.match(String(swapped.rop6Swaps), /\|4:4000/, 'a ShowField moment swapped to map 4 with ITS band (@0x177aba loads the shown map, @0x177ad2 arms its record band)');
      assert.equal(String(swapped.rop6Swap), '4:4000', 'rop6Swap carries the LAST swap (the cumulative log is rop6Swaps; [p6-AS] the salvage never wrote this dataset)');
      assert.match(String(swapped.rop6Cross), /map-first-slot:1011.*map-first:4000/, 'the RAW slot fire then the swapped band fire, in order');
      // the menu legs through the wired hook (the UI lane's buttons call these).
      const menu = await page.evaluate(async () => {
        const h = document.getElementById('rop6-shell')._rop6Menu;
        const closed = h.state();
        const back = h.open(1);
        const second = h.open(2);
        const c1 = h.close();
        const after = h.state();
        return { closed, back, second, c1, after };
      });
      ctx.record({ case: 'rop6-map4-and-menu', menu });
      assert.equal(menu.closed.mot, -1, 'closed to start');
      assert.deepEqual({ armed: menu.back.armed, mot: menu.back.mot }, { armed: true, mot: 1 }, 'SetIngameCloseMot @0x15e504 arms the byte (the -1 gate @0x15e510 passed)');
      assert.equal(menu.second.armed, false, 'a second arm NO-OPS exactly like the engine (@0x15e516 pop)');
      assert.deepEqual({ mode: menu.c1.mode, fired: menu.c1.fired }, { mode: 1, fired: null }, 'mode 1 = [Event+0x10] = -1 (sole writer @0x17700a) fires NOTHING (@0x1779aa)');
      assert.equal(menu.after.mot, -1, 'the close resets the byte (form-rebuild analogue @0x15e3e8)');
      // [p6-AS] the 4000 hub chain plays out: 4000 op3-chains (op10/op6/op7 on
      // event flag 10 — clear on a fresh walk) to 4002, whose op114s autosave
      // with loop.block still 4000 (op3-inline chains don't rechase).
      // [P6-UI-11] the drained hub does NOT re-fire its band on an empty-floor
      // tap: the tap answers tap:field:rop6-field-tap-miss and the cross gains
      // no second map-first-band:4000 (mapFirstScript re-show is gated to the
      // native LoadIngameState 5/6 legs — rop6FieldReshowStateGate).
      // NO portrait publishes on this path, BY THE BYTES: 4003 carries no
      // op64 at all (159/221/2) and 4002's three op64s are ALL narrator lines
      // ([255,255,...] speaker bytes — talkPortrait gates on nameId >= 0).
      // The salvage's portrait expectation never ran green; the browser
      // portrait proof lives on the chapter path (2009's speaker lines), and
      // the plan itself is pinned in-process against SET_13 + the catalogue.
      let chainSave = null;
      let missed = null;
      let crossBeforeMiss = null;
      let missTapped = false;
      for (let i = 0; i < 160; i += 1) {
        const s = await rop6Oracle(page);
        if (s.rop6Save) chainSave = String(s.rop6Save);
        if (missTapped && s.rop6Fire === 'tap:field:rop6-field-tap-miss') missed = s;
        if (chainSave && missed) break;
        // [p6-AX round 10 step f] SETTLED-STATE-GATED (AV48): the narrator
        // lines advance on sampled text waits; once the chain has autosaved
        // and settled done, ONE empty-floor tap probes the P6-UI-11 miss leg
        // (640,150 — clear of the HUD twins and the ground-row sprites).
        // Pre-done empty-wait beats are waited out, never tapped (a blind tap
        // there fires a field sprite instead of reaching the miss leg).
        const settled = /^done:/.test(String(s.rop6Play || ''));
        const advanceable = /text|choice|itempop|printpopup/.test(String(s.rop6Waits || ''));
        if (settled) {
          if (chainSave && !missTapped) {
            missTapped = true;
            crossBeforeMiss = String(s.rop6Cross || '');
            await dismissEntryGuide(page, 'ingame');
            await rop6TapRefire(page);
          }
        } else if (advanceable) {
          await rop6TapTextAdvance(page);
        }
        await page.waitForTimeout(24);
      }
      ctx.record({ case: 'rop6-map4-and-menu', chainSave, missed: missed && missed.rop6Fire, crossBeforeMiss, crossAfterMiss: missed && missed.rop6Cross });
      assert.equal(chainSave, 'saved:4000', '4002\u2019s op114s ran through the op3 chain (the autosave position is the rechased hub)');
      assert.ok(missed, 'the empty-floor tap on the drained hub answered tap:field:rop6-field-tap-miss (P6-UI-11)');
      assert.equal(missed.rop6Fire, 'tap:field:rop6-field-tap-miss', 'empty-floor tap is a clean field miss, never a band refire (P6-UI-11)');
      assert.equal(String(missed.rop6Cross || ''), crossBeforeMiss, 'the miss tap did not re-fire map-first-band:4000 (cross unchanged)');
      assert.ok(!/map-first:4000.*map-first-band:4000/.test(String(missed.rop6Cross || '')), 'no map-first-band:4000 follows map-first:4000 after the drained tap (P6-UI-11)');
      return { lane: entered.rop6EntryLane, swap: swapped.rop6Swap, menuMode: menu.c1.mode, chainSave };
    },
  },
  {
    id: 'rop6-episode-wiring',
    title: 'Game pack 6 [p6-AS] H-AX3: the episode screen + MainMenu continue over the LIVE loop — fresh clear-gate, chapter growth to row 0, row-0 Start fires 1010, the envelope epi continues to hub 31',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    timeoutMs: 420_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      const tapCanvas = async () => { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.up(); };
      // [p6-AS step 7] through the hub (fresh: milestone 2009).
      const stHub = await rop6TitleToHub(ctx, page, box);
      const fired = await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2009', describe: 'the hub entry reached the milestone scene' });
      // the wiring surface lands with New Game; the menu forms parse async.
      const ep = (method, args = []) => page.evaluate(([m, a]) => document.getElementById('rop6-shell')._rop6Episode[m](...a), [method, args]);
      await poll(page, async () => {
        const ready = await ep('ready');
        return ready === true ? { ok: true, value: ready } : { ok: false, detail: `ready=${ready}` };
      }, { timeoutMs: 20000, describe: 'the menu forms parsed (forms 28 + 25)' });
      // FRESH: the clear-gate lists nothing; the row tap + continue refuse.
      assert.deepEqual(await ep('listed', [0]), [], 'fresh: episode 0 lists nothing (clear 0 everywhere)');
      assert.equal(await ep('continueEpi'), -1, 'no save: continueEpi -1');
      assert.equal((await ep('tapMissionRow', [150, 260])).refusal, 'rop6-ui-episode-row-unlisted');
      assert.equal((await ep('tapEpisodeEntry', ['continue'])).refusal, 'rop6-ui-episode-entry-no-continue-file');
      // [p6-AS step 11] the §13 STRUCT gate: open epi 0 the shipped free way
      // (task-22 purchase -> SetEpiState(0,2) @0x199e76) so the walked arms
      // list below; the fresh gate above still pins the unopened world.
      const buy0 = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.net.purchase({ epiIdx: 0 }));
      assert.equal(buy0.result, 0, 'the free purchase opens episode 0 (state 2 -> struct appends)');
      // [p6-HX] play the chapter by REAL taps (tap-wait-gated: blind taps
      // re-fire the hub). The device decides when the drain ends (play
      // done:), not a fixed iteration count — 150 expired mid-chapter
      // under load (block 2100, text still armed, run-20261001-222519).
      // The bound trips only on a real hang, carrying the last device
      // state (never a silent pass).
      // [p6-INT6] merge: HX4 drain-until-done supersedes HEAD's fixed
      // 402-count (HUB 250 + VD 152, INT5 arithmetic for the same flake):
      // a device-decided end cannot expire early; the listed-[0] assert
      // below is byte-identical. (FAN's fixed 400-count is subsumed: the
      // device-decided end covers cover-hold wall time; the bounded window
      // dwarfs FAN's 400x30 ms beat budget.)
      {
        const tDrain0 = Date.now();
        let drainTaps = 0;
        for (;;) {
          const s = await rop6Progress(page);
          if (/^done:/.test(String(s.rop6Play))) break;
          if (s.rop6Tutorial || /text|mono|choice|itempop|printpopup/.test(String(s.rop6Waits || ''))) { await tapCanvas(); drainTaps += 1; }
          if (Date.now() - tDrain0 > 330000) throw new Error(`timeout waiting for the chapter drain to done: play=${s.rop6Play} block=${s.rop6Block} waits=${s.rop6Waits || '-'} taps=${drainTaps}`);
          await page.waitForTimeout(30);
        }
        ctx.record({ case: 'rop6-episode-wiring-drain', taps: drainTaps, ms: Date.now() - tDrain0 });
      }
      // op220(0)@2101 armed row 0 (type-0 mains list; row 7 is a SIDE row).
      assert.deepEqual((await ep('listed', [0])).map((m) => m.goalIdx), [0], 'the chapter drain armed row 0 through real play');
      const rows = await ep('missionRows');
      assert.equal(rows.length, 1);
      assert.equal(rows[0].goalIdx, 0);
      // The fresh HUD guide owns the screen after the drain and must finish before the inspection Start call runs underneath it.
      const freshGuidePages = await dismissEntryGuide(page, 'ingame', { required: true, pointer: 'mouse' });
      assert.equal(freshGuidePages, 2, 'the fresh ingame guide dismissed both pages by real mouse');
      const start = await ep('tapMissionRow', [rows[0].startTwin.x + 2, rows[0].startTwin.y + 2]);
      assert.equal(start.started, true, 'the Start twin routes to play.startEpisode');
      assert.equal(start.start.goalIdx, 0);
      const fire = await ep('fireStart');
      // [p6-INT7] FA8B: the device's ShowField is synchronous, so a fire whose map art is still streaming is OWED (the verb
      // answers {pending, art}); the same RAW slot fires when the art lands. Either way the slot that fires is 1010: the direct
      // answer says so, and the owed one is proven by the cross poll below (map-first-slot:1010 into hub 2000).
      assert.ok(fire.fired === 1010 || (fire.pending === true && fire.art === true), `the armed slot fires RAW (@0x177a42-44), directly or owed: ${JSON.stringify(fire).slice(0, 120)}`);
      // 1010 itself is transient (op195 + op72(1) run the same tick): the
      // observable landing is the tutorial hub 2000 + the slot cross.
      const at1010 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const ok = s.rop6Block === '2000' && /map-first-slot:1010/.test(String(s.rop6Cross || ''));
        return ok ? { ok: true, value: s } : { ok: false, detail: `block=${s.rop6Block} cross=${s.rop6Cross}` };
      }, { timeoutMs: 20000, describe: 'row-0 Start crossed slot 1010 into hub 2000' });
      ctx.record({ case: 'rop6-episode-wiring', listed: '0:[0]', start: start.start, fired: fire.fired ?? 'owed-art', block: at1010.rop6Block });
      // CONTINUE: a save with epi 1 (episode=1 + the 2013 autosave), reloaded.
      // (bootRoP6ToSettled navigates itself — a manual goto before it would be wiped.)
      const st2 = await bootRoP6ToSettled(ctx, { query: '&episode=1&block=2013' });
      if (st2.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st2.rop6Refusal}`);
      // [p6-AS step 7] through the hub (?block=2013 = the caller-named scene).
      const box2 = await page.locator('#game').boundingBox();
      const stHub2 = await rop6TitleToHub(ctx, page, box2);
      await rop6HubEpisodeToPlay(ctx, page, box2, stHub2, { block: '2013', describe: '?block=2013 entered the episode-1 scene' });
      let saved = null;
      for (let i = 0; i < 200; i += 1) {
        const s = await rop6Oracle(page);
        if (s.rop6Save && /^saved:(2013|3000)$/.test(String(s.rop6Save))) { saved = s.rop6Save; break; }
        await tapCanvas();
        await page.waitForTimeout(40);
      }
      assert.ok(saved, 'the op114 autosave persisted with epi 1 armed (2013 or its 3000 successor)');
      assert.equal(await ep('continueEpi'), 1, 'continueEpi re-reads the envelope epi per verb');
      const re = await bootRoP6ToSettled(ctx, { query: '&r=' + Date.now() });
      if (re.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${re.rop6Refusal}`);
      assert.match(String(re.rop6Resume), /:saved$/, 'the reload read the saved position');
      // [p6-AS step 7] the reload continues through the hub's CONTINUE twin
      // (m_pnlTouch_ContinueBtn (0,151,262,88) blob 3836 @0x190f4c — the
      // mode-8 StartGame leg @0x19107c [step 8 AV21: the bl, not @0x19102c]),
      // a real canvas tap, not the shell.
      // The point sits in the twin's continue-ONLY strip (the event twin
      // overlaps the west half and hit-tests even while hidden).
      // [p6-RS] Continue resumes the SAVED MAP's band, not the port's saved
      // block: StartGame(0) skips the map arm (@0x1c8ea0), LoadDData restores
      // Map+8 (@0x1f0398), Map::ShowField arms that record's band and
      // RunMapFirstScript fires it (RS1-resume.md). The save's Map leg names
      // the map; the SHIPPED record names the band (root u32@+0x20).
      // PINNED from what was saved, never derived from the save under test
      // (V-RS): the 2013 autosave runs under the ?episode=1 arm, i.e. the
      // FALSE leg of SetCurActiveMapIdxByEpiGoalIdx (SET_15 row 1's hub =
      // Map+8 31, Map+0xc -1 — the same hub the episode continue below
      // asserts), and the 3000 autosave follows 2013's ChangeMap(3) (Map+8 3).
      const pin = saved === 'saved:2013' ? { map: 31, band: '31000' } : { map: 3, band: '3000' };
      assert.equal(re.rop6ResumeMap, `${pin.map}:-1`, `the ${saved} envelope carries the D-tail Map leg [Map+8 = ${pin.map}, Map+0xc = -1]`);
      const resumeMap = pin.map;
      const resumeFile = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')))).fileOf(resumeMap); // [p6-ID] the record file for map id resumeMap
      assert.equal(resumeFile.refusal, undefined, `map ${resumeMap} has a shipped record (${resumeFile.refusal || resumeFile.file})`);
      const targetBlock = pin.band;
      assert.equal(String(rop6FieldRecord(new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...resumeFile.path.split('/')))), resumeMap).band), targetBlock, `the shipped map-${resumeMap} record's band (root u32@+0x20) is ${targetBlock}`);
      if (re.rop6State === 'title') {
        const boxR = await page.locator('#game').boundingBox();
        const stHubR = await rop6TitleToHub(ctx, page, boxR);
        assert.match(String(stHubR.rop6Mainmenu), /^hub:\d+:epi/, 'a save is present, so continue shows');
        await rop6TapDesign(page, boxR, { w: stHubR.canvas.w, h: stHubR.canvas.h }, 1149, 195); // [p6-VPF] F1: anchored continue twin
      }
      const resumedR = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
      }, { timeoutMs: 20000, describe: 'the hub continue after the reload resumed the saved scene' });
      assert.equal(resumedR.rop6Block, targetBlock, 'continue landed on the SAVED MAP’s band ([p6-RS]: ShowField(Map+8) -> RunMapFirstScript)');
      assert.match(String(resumedR.rop6ResumeLane || ''), new RegExp(`^device:${resumeMap}:${targetBlock}->${targetBlock}:`), '[p6-RS] the device continue lane ran');
      await poll(page, async () => {
        const ready = await ep('ready');
        return ready === true ? { ok: true, value: ready } : { ok: false, detail: `ready=${ready}` };
      }, { timeoutMs: 20000, describe: 'the wiring surface re-landed after reload' });
      assert.equal(await ep('continueEpi'), 1, 'the reloaded app continues episode 1');
      // the FALSE arm needs map 31 resident (frontier prefetch, async).
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /\+31:/.test(String(s.rop6Resident || '')) ? { ok: true, value: s } : { ok: false, detail: `resident=${s.rop6Resident}` };
      }, { timeoutMs: 30000, describe: 'map 31 resident before the hub fire' });
      // [p6-RS] the hub continue above already crossed 31000 (when the save
      // was 2013's): count the 31000 crosses now, so the poll below needs a NEW
      // one from the episode continue (V-RS: the old /31000/ poll was already
      // satisfied before this leg ran).
      const n31 = (s) => String(s.rop6Cross || '').split('>').filter((e) => /:31000$/.test(e)).length;
      const n31Before = n31(await rop6Oracle(page));
      const cont = await ep('tapEpisodeEntry', ['continue']);
      assert.equal(cont.started, true, 'the continue entry routes with a save present');
      assert.equal(cont.startResult.fired.hubMap, 31, 'episode 1 continues at hub 31 (SET_15 s16@+0x14 @0x17644e)');
      const cfire = await ep('fireStart');
      assert.equal(cfire.fired, 31000, 'the FALSE arm fires the hub band (map 31 rides the frontier residency)');
      // 31000 arms map 32 next (backstop fetch, timing-dependent): the
      // deterministic proof is the hub-band cross, not the aftermath block.
      const atHub = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return n31(s) > n31Before ? { ok: true, value: s } : { ok: false, detail: `cross=${s.rop6Cross} (31000 crosses ${n31(s)}, before ${n31Before})` };
      }, { timeoutMs: 20000, describe: 'the episode continue crossed the hub-31 band (a NEW 31000 cross)' });
      const cell = await ep('continueCell');
      assert.ok(cell && Number.isInteger(cell.x) && Number.isInteger(cell.w), 'the shipped form-25 continue cell resolves (no static rects)');
      const mmc = await ep('tapMainMenuContinue', [cell.x + (cell.w >> 1), cell.y + (cell.h >> 1)]);
      assert.equal(mmc.started, true, 'the MainMenu continue tap routes to the save episode');
      assert.equal(mmc.start.epiNum, 1);
      ctx.record({ case: 'rop6-episode-wiring', resume: re.rop6Resume, hubCross: atHub.rop6Cross, mmc: mmc.start });
      return { listed: '0:[0]', fired: fire.fired, hubCross: '31000', continueEpi: 1 };
    },
  },
  {
    id: 'rop6-portrait-paint',
    title: 'Game pack 6 [p6-AS step 3] H-AY1: the talk portrait PAINTS on the chapter path — catalog + base sets + images resolve, drawn>0, and the plan bbox holds real ink above the text band (numeric readback, never an image view)',
    layer: 'browser-live',
    tags: ['play', 'paint', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      const tapCanvas = async () => { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.up(); };
      // [p6-AS step 7] through the hub (fresh: milestone 2009).
      const stHub = await rop6TitleToHub(ctx, page, box);
      await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2009', describe: 'the hub entry reached the milestone scene' });
      // the costume catalog attaches async at New Game (SetTalkCharCos data half).
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /^catalog:\d+$/.test(String(s.rop6Cos || '')) ? { ok: true, value: s } : { ok: false, detail: `cos=${s.rop6Cos}` };
      }, { timeoutMs: 30000, describe: 'the costume catalog attached (rop6Cos)' });
      // tap through speaker lines until a portrait paints (base sets + images
      // resolve async; early lines may plan against unloaded art). Wait for
      // the FULL decode (drawn === planned) so part 0 alone doesn't race
      // before parts 1..3 finish decoding, then measure the ink bbox.
      // [p6-AS step 4] freshness: the paint datasets persist across lines, so
      // a narrator line sampled after a paint shows stale drawn>0 with a
      // refused plan — break only while a SPEAKER line is current (its plan
      // match means both datasets were rewritten for this line this frame).
      let paint = null;
      for (let i = 0; i < 250; i += 1) {
        const s = await rop6Oracle(page);
        const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(String(s.rop6PortraitPaint || ''));
        const speaker = /^\d+:\d+:\d+$/.test(String(s.rop6Portrait || ''));
        if (m && +m[1] > 0 && +m[1] === +m[2] && s.rop6PortraitBox && speaker) {
          paint = { drawn: +m[1], planned: +m[2], skipped: +m[3], box: s.rop6PortraitBox, portrait: s.rop6Portrait, block: s.rop6Block };
          break;
        }
        if (/text|choice|itempop|printpopup/.test(String(s.rop6Waits || ''))) await tapCanvas();
        await page.waitForTimeout(40);
      }
      assert.ok(paint, 'a speaker line painted its portrait (drawn>0 with a plan bbox)');
      assert.match(String(paint.portrait), /^\d+:\d+:\d+$/, 'the portrait plan published (charId:modelIdx:layers)');
      ctx.record({ case: 'rop6-portrait-paint', paint, block: paint.block });
      // NUMERIC pixel check: ink inside the plan bbox, above the text band
      // (dialogue text sits in the bottom ~120 px — cut it so text ink can
      // never satisfy the count; the portrait rises from the bottom edge).
      const ink = await page.evaluate((boxStr) => {
        const canvas = document.getElementById('game');
        const ctx2d = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        const [x0, y0, x1, y1] = String(boxStr).split(',').map(Number);
        const cx0 = Math.max(0, Math.min(W, x0)), cy0 = Math.max(0, Math.min(H, y0));
        const cx1 = Math.max(0, Math.min(W, x1)), cy1 = Math.max(0, Math.min(H, y1 - 120));
        if (![cx0, cy0, cx1, cy1].every(Number.isFinite) || cx1 <= cx0 || cy1 <= cy0) {
          return { ink: -1, box: [cx0, cy0, cx1, cy1], w: W, h: H };
        }
        const data = ctx2d.getImageData(cx0, cy0, cx1 - cx0, cy1 - cy0).data;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 36) n += 1;
        return { ink: n, box: [cx0, cy0, cx1, cy1], w: W, h: H };
      }, paint.box);
      ctx.record({ case: 'rop6-portrait-paint', ink });
      assert.ok(ink.ink > 200, `the plan bbox holds portrait ink above the text band (ink=${ink.ink} box=${ink.box} canvas=${ink.w}x${ink.h})`);
      return { drawn: paint.drawn, planned: paint.planned, skipped: paint.skipped, ink: ink.ink, box: paint.box };
    },
  },
  {
    id: 'rop6-fullview-present',
    title: 'Game pack 6 [p6-AS step 10] H-CF2b: the screen-rate toggle presents byte-exact geometry per mode (5:3 letterbox vs full surface, frozen zoom)',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      await rop6TitleToHub(ctx, page, box);
      const stHub = await rop6Oracle(page);
      await rop6HubEpisodeToPlay(ctx, page, box, stHub, { block: '2009', describe: 'the hub entry reached the milestone scene' });
      // The live surface BEFORE any mode change (boot mounts 1:1, mode 1).
      const surf = await page.evaluate(() => {
        const c = document.getElementById('game');
        return { w: c.width, h: c.height };
      });
      assert.ok(surf.w > 0 && surf.h > 0, `a live surface mounted (${surf.w}x${surf.h})`);
      const exp0 = roP6FullViewFrame(surf.w, surf.h, 0);
      const exp1 = roP6FullViewFrame(surf.w, surf.h, 1);
      // The REAL options screen over live deps; game row 2 (screen) L-tap
      // (its own blob rect) -> the REAL option-screen-rate intent, fed to
      // the REAL intent driver. One arm = one toggle 10 frames later
      // (ChangeScreenRate @0x13f5a4; Run eor+bl @0x13f3de-82).
      const r2 = ROP6_OPTION_GAME_ROWS[2].touchL;
      const tapX = r2.x + (r2.w >> 1);
      const tapY = r2.y + (r2.h >> 1);
      const arm = () => page.evaluate(([x, y]) => {
        const shell = document.getElementById('rop6-shell');
        const opened = shell._rop6Hub.openScreen('options');
        if (!opened || !opened.screen) return { refusal: 'rop6-options-mount-failed' };
        const intents = opened.screen.tap(x, y);
        const kinds = [];
        for (const it of intents) {
          shell._rop6Options.apply(it, opened.screen);
          kinds.push(it.type);
        }
        return { kinds };
      }, [tapX, tapY]);
      const cssBox = () => page.evaluate(() => {
        const c = document.getElementById('game');
        return { w: c.style.width, h: c.style.height, ml: c.style.marginLeft, mt: c.style.marginTop };
      });
      // Arm 1: 1 -> 0 (letterbox) through the real countdown.
      const a1 = await arm();
      assert.ok((a1.kinds || []).includes('option-screen-rate'), `row 2 armed the rate change (${JSON.stringify(a1)})`);
      const s0 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6OptFullview === '0' ? { ok: true, value: s } : { ok: false, detail: `fullview=${s.rop6OptFullview} opt=${s.rop6Opt}` };
      }, { timeoutMs: 20000, describe: 'the countdown toggled fullview 1->0' });
      assert.equal(s0.rop6OptFrame, `${exp0.x},${exp0.y},${exp0.w},${exp0.h},${exp0.zoom},${exp0.mgr}`,
        `mode 0 presents the centred 5:3 frame (got ${s0.rop6OptFrame})`);
      assert.equal(s0.canvas.w, exp0.w, 'mode-0 backing width = 5k @0x13ed74');
      assert.equal(s0.canvas.h, exp0.h, 'mode-0 backing height = 3k @0x13ed78');
      assert.deepEqual(await cssBox(), { w: `${exp0.w}px`, h: `${exp0.h}px`, ml: `${exp0.x}px`, mt: `${exp0.y}px` },
        'mode-0 CSS box = the backing 1:1 at the centred margins (no stretch)');
      // Arm 2: 0 -> 1 (fullview) restores the full surface.
      const a2 = await arm();
      assert.ok((a2.kinds || []).includes('option-screen-rate'), `row 2 re-armed (${JSON.stringify(a2)})`);
      const s1 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6OptFullview === '1' ? { ok: true, value: s } : { ok: false, detail: `fullview=${s.rop6OptFullview} opt=${s.rop6Opt}` };
      }, { timeoutMs: 20000, describe: 'the countdown toggled fullview 0->1' });
      assert.equal(s1.rop6OptFrame, `${exp1.x},${exp1.y},${exp1.w},${exp1.h},${exp1.zoom},${exp1.mgr}`,
        `mode 1 presents the full surface (got ${s1.rop6OptFrame})`);
      assert.equal(s1.canvas.w, surf.w, 'mode-1 backing restores the full surface width');
      assert.equal(s1.canvas.h, surf.h, 'mode-1 backing restores the full surface height');
      assert.deepEqual(await cssBox(), { w: '', h: '', ml: '', mt: '' }, 'mode-1 CSS restores the stylesheet box');
      // The zoom NEVER moved (boot-frozen, sole caller @0x13f0c6): both
      // frames carry the same rate.
      assert.equal(exp0.zoom, exp1.zoom, `the zoom is mode-independent (${exp0.zoom})`);
      // The game still plays after both presents (a real tap routes).
      const box2 = await page.locator('#game').boundingBox();
      const sPre = await rop6Oracle(page);
      await rop6TapDesign(page, box2, { w: sPre.canvas.w, h: sPre.canvas.h }, 640, 384);
      const sPost = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6Fire && s.rop6Fire !== sPre.rop6Fire ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
      }, { timeoutMs: 20000, describe: 'a real tap still routes after the presents' });
      ctx.record({ case: 'rop6-fullview-present', surface: `${surf.w}x${surf.h}`, mode0: s0.rop6OptFrame, mode1: s1.rop6OptFrame, fire: sPost.rop6Fire });
      return { surface: `${surf.w}x${surf.h}`, mode0: s0.rop6OptFrame, mode1: s1.rop6OptFrame };
    },
  },
  {
    id: 'rop6-screenrate-firstrun',
    title: 'Game pack 6 [p6-AS step 11] H-AX11: the title StateCheck shows form 31 on first run (real taps select both types through the present, decide, persist), and the second run skips',
    layer: 'browser-live',
    tags: ['play', 'input', 'route', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await installAssets6Shim(page);
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      // FIRST RUN: the title tap runs StateCheck -> form 31 shows.
      await rop6TapCanvasCenter(page, box);
      const shown = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))
          ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} rate=${s.rop6ScreenRate ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'first run shows form 31 (StateCheck @0x17e0e9 -> Create @0x1783a0)' });
      assert.equal(shown.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
      assert.match(String(shown.rop6Login), /^ok:\d+$/, 'the login chain ran (T4 arms [ServerData+0x2e5])');
      // The numeric shape: shown:31:<15 named elements>:sel<preselect>:a<alpha>:t<3 texts>:px<BG px>:<art>.
      const m = /^shown:31:(\d+):sel([01]):a(\d+):t(\d+):px(\d+):(\w+)$/.exec(String(shown.rop6ScreenRate));
      assert.ok(m, `the screen dataset carries the mount numbers (got ${shown.rop6ScreenRate})`);
      assert.equal(m[1], '15', 'form 31 mounts its 15 named elements');
      assert.equal(m[2], '1', 'fresh fullview 1 preselects type 1 (__Init @0x178215)');
      assert.equal(m[4], '3', 'title + 2 notices through screenrate-paint');
      // The live gate bytes + the live cell rects (cross-pinned to CF's blob pins).
      const gate = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.gate());
      assert.deepEqual(gate, { chosen: 0, fullview: 1, serverFlag: 1 }, 'first run: chosen 0, fullview 1, T4 flag 1');
      const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
      assert.deepEqual(cells.touch0, { x: 202, y: 425, w: 437, h: 153 }, 'live touch0 = anchored form-31 pin');
      assert.deepEqual(cells.touch1, { x: 652, y: 425, w: 437, h: 153 }, 'live touch1 = anchored form-31 pin');
      assert.deepEqual(cells.touchDecision, { x: 485, y: 655, w: 333, h: 113 }, 'live decision = anchored form-31 pin');
      // The fade ramps to 100 and the set-465 BG lands real pixels.
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /:a100:/.test(String(s.rop6ScreenRate ?? '')) ? { ok: true, value: s } : { ok: false, detail: `rate=${s.rop6ScreenRate}` };
      }, { timeoutMs: 20000, describe: 'the fade ramped to 100 (ProcessTick @0x177bb4)' });
      const art = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const mm = /:px(\d+):(\w+)$/.exec(String(s.rop6ScreenRate ?? ''));
        return mm && Number(mm[1]) > 0 && mm[2] === 'ready'
          ? { ok: true, value: s } : { ok: false, detail: `rate=${s.rop6ScreenRate}` };
      }, { timeoutMs: 30000, describe: 'the set-465 BG blitted real pixels through screenrate-paint' });
      const artPx = Number(/:px(\d+):/.exec(String(art.rop6ScreenRate))[1]);
      assert.ok(artPx > 100000, `the BG covers the panel (${artPx} px)`);
      // CHOICE: type-0 -> the letterbox present, type-1 -> the full surface
      // (both REAL canvas taps at the live centres; the box is re-read per
      // tap because the present moves the canvas rect).
      const surf = { w: art.canvas.w, h: art.canvas.h };
      const exp0 = roP6FullViewFrame(surf.w, surf.h, 0);
      const exp1 = roP6FullViewFrame(surf.w, surf.h, 1);
      const tapCell = async (cell) => {
        const bLive = await page.locator('#game').boundingBox();
        const sLive = await rop6Oracle(page);
        await rop6TapDesign(page, bLive, { w: sLive.canvas.w, h: sLive.canvas.h }, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1));
      };
      await tapCell(cells.touch0);
      const s0 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6OptFullview === '0' ? { ok: true, value: s } : { ok: false, detail: `fullview=${s.rop6OptFullview} fire=${s.rop6Fire}` };
      }, { timeoutMs: 20000, describe: 'the type-0 tap presented the letterbox (SetFullView @0x152fd8)' });
      assert.equal(s0.rop6Fire, 'tap:screenrate:screenrate-select', 'release-inside selects (@0x1781c8)');
      assert.equal(s0.rop6OptFrame, `${exp0.x},${exp0.y},${exp0.w},${exp0.h},${exp0.zoom},${exp0.mgr}`, `mode 0 presents the centred 5:3 frame (got ${s0.rop6OptFrame})`);
      await tapCell(cells.touch1);
      const s1 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6OptFullview === '1' ? { ok: true, value: s } : { ok: false, detail: `fullview=${s.rop6OptFullview} fire=${s.rop6Fire}` };
      }, { timeoutMs: 20000, describe: 'the type-1 tap restored the full surface' });
      assert.equal(s1.rop6OptFrame, `${exp1.x},${exp1.y},${exp1.w},${exp1.h},${exp1.zoom},${exp1.mgr}`, `mode 1 presents the full surface (got ${s1.rop6OptFrame})`);
      // DECISION: stores + Save(3,-1,-1) + mainmenu (__FromScreenRateMenu @0x17e0a9).
      await tapCell(cells.touchDecision);
      const hub = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
      }, { timeoutMs: 20000, describe: 'the decision tap entered the hub (GoMainMenu @0x17e0da)' });
      assert.equal(hub.rop6Fire, 'tap:screenrate:screenrate-decision', 'the decision tap decided');
      assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
      const opt = await page.evaluate(() => Array.from(document.getElementById('rop6-shell')._rop6Host.play.option9()));
      assert.equal(opt[2], 1, 'chosen stored ([GS+0x329dd] = 1)');
      assert.equal(opt[3], 1, 'the decided type stored ([GS+0x329dc] = 1)');
      assert.equal(hub.saved?.format, 'roomofprey6.save/2', 'Save(3,-1,-1) persisted the envelope');
      assert.ok((hub.saved?.aLen ?? 0) > 0, 'the A file (Opt lane) persisted');
      // SECOND RUN: a reload + title tap skips straight to the hub (bne @0x17e11e).
      await page.goto(`${base}/?game=6&inspect=1&r=${Date.now()}`, { waitUntil: 'domcontentloaded' });
      await poll(page, async () => {
        const s = await rop6Oracle(page);
        return (s.rop6State === 'title' || s.rop6State === 'play') ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
      }, { timeoutMs: 60000, describe: 'the reload re-ran the pack-6 boot' });
      const box2 = await page.locator('#game').boundingBox();
      await rop6TapCanvasCenter(page, box2);
      const hub2 = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} rate=${s.rop6ScreenRate ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the second-run title tap skipped to the hub (chosen)' });
      assert.equal(hub2.rop6ScreenRate, 'skipped:chosen:1,1,1', 'once chosen, the route skips (chosen 1, fullview 1, flag 1)');
      ctx.record({ case: 'rop6-screenrate-firstrun', artPx, mode0: s0.rop6OptFrame, mode1: s1.rop6OptFrame, skip: hub2.rop6ScreenRate });
      return { artPx, mode0: s0.rop6OptFrame, mode1: s1.rop6OptFrame, skip: hub2.rop6ScreenRate };
    },
  },
];

// ---- Round 10 step-b fold: P6-CI (the hub shop buy), verbatim from
// tests/headless/rop6-ci-cases.mjs. Imports + ROOT/ASSETS6 dropped
// (identical to this module); the cases array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    let lit = 0;
    try {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    } catch { lit = -1; }
    return {
      rop6State: d.rop6State ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuBgm: d.rop6MainmenuBgm ?? null,
      rop6MainmenuPaint: d.rop6MainmenuPaint ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6MainmenuRefused: d.rop6MainmenuRefused ?? null,
      rop6ShopTap: d.rop6ShopTap ?? null,
      rop6ShopBought: d.rop6ShopBought ?? null,
      rop6ShopPaint: d.rop6ShopPaint ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null, lit },
    };
  });
}

async function bootRoP6ToSettled(ctx, { query = '' } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame6', url });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const painted = s.canvas.lit > 0;
    const settled = s.rop6State === 'title' && painted;
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} lit=${s.canvas.lit}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to a painted title' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} rate=${s.rop6ScreenRate ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the hub mounted (CreateNextMenu -> MainMenu @0x191e6c)' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

async function rop6ShopPainted(page, kind) {
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const ok = s.rop6MainmenuScreen === `${kind}:mounted` && String(s.rop6ShopPaint ?? '').startsWith(`${kind}:`);
    return ok ? { ok: true, value: s } : { ok: false, detail: `screen=${s.rop6MainmenuScreen ?? '-'} paint=${s.rop6ShopPaint ?? '-'}` };
  }, { timeoutMs: 20000, describe: `the ${kind} screen mounted + painted` });
}
cases.push(
  {
    id: 'rop6-hub-shop-buy',
    title: 'Game pack 6 hub shops: ShopMenu mounts by canvas tap, CashShop free-mints 3000 by canvas tap, Postbox lists empty and closes',
    layer: 'browser-live',
    tags: ['shop', 'hub', 'rop6', 'game6'],
    run: async (ctx) => {
      const st0 = await bootRoP6ToSettled(ctx);
      if (st0.rop6State === 'refused') throw new Error('game-6 refused to boot');
      const { page } = ctx;
      const box0 = await page.locator('#game').boundingBox();
      const hub = await rop6TitleToHub(ctx, page, box0);
      assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
      assert.equal(hub.rop6MainmenuBgm, 's472.mp3', 'the hub BGM plays (SET_07 row 130 @0x191f9c)');
      const box = await page.locator('#game').boundingBox();
      const cwh0 = { w: hub.canvas.w, h: hub.canvas.h };
      // (1) hub shop twin (20,460,454,224) by REAL canvas tap -> ShopMenu.
      await rop6TapDesign(page, box, cwh0, 247, 572);
      const sh = await rop6ShopPainted(page, 'shop');
      ctx.record({ case: 'rop6-hub-shop-buy', shop: sh.rop6ShopPaint, hit: sh.rop6MainmenuHit });
      assert.equal(sh.rop6MainmenuHit, 'shop', 'the canvas tap hit the shop twin (arm 3 @0x190f11)');
      assert.match(String(sh.rop6ShopPaint), /^shop:\d+:\d+$/, 'the shop painted its plan');
      assert.ok(sh.canvas.lit > 500, `ink on the shop screen (${sh.canvas.lit})`);
      // (2) slot 2 (867,94,198,198) by shell tap (same verb as canvas):
      // select, re-tap -> buy popup, YES -> shop-buy task 26 (type -3 THEATER parity).
      const sel = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(966, 193));
      assert.equal(sel.slot, 2);
      assert.equal(sel.intents[0].type, 'shop-select');
      const re = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(966, 193));
      assert.equal(re.intents[0].type, 'shop-popup');
      const popup = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().popup);
      assert.equal(popup, 'buy-confirm', 'the Buy leg shows the confirm popup (@0x174c2d)');
      const yes = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.answer(true));
      assert.deepEqual(yes.intents[0], { type: 'shop-buy', task: 26, slot: 2 }, 'type -3 -> task 26 THEATER parity (ROP6_SHOP_BUY_TASKS @T 0x1c5d4c)');
      assert.equal(yes.intents[0].reason, undefined, 'a shop-buy intent carries no refusal reason');
      // (3) row 0 re-tap rides LinkBtn type 0 -> CashShopMenu::Create @0x180968.
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(570, 193));
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(570, 193));
      const ca = await rop6ShopPainted(page, 'cashshop');
      ctx.record({ helper: 'shopToCashshop', paint: ca.rop6ShopPaint });
      assert.match(String(ca.rop6ShopPaint), /^cashshop:\d+:\d+$/, 'the cashshop painted its plan');
      assert.ok(ca.canvas.lit > 500, `ink on the cashshop screen (${ca.canvas.lit})`);
      await dismissFirstCashHelp(page, 'mouse', { required: true });
      // (4) slot-0 buy twin by REAL canvas tap -> T27+T28 free mint.
      const box2 = await page.locator('#game').boundingBox();
      const sLive = await rop6Oracle(page);
      await rop6TapDesign(page, box2, { w: sLive.canvas.w, h: sLive.canvas.h }, 230, 363);
      const bought = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /^cashshop:0:3000:3000:0$/.test(String(s.rop6ShopBought ?? ''))
          ? { ok: true, value: s }
          : { ok: false, detail: `bought=${s.rop6ShopBought ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the slot-0 buy minted 3000 (T27 txn 0 -> T28 grant @0x225394)' });
      ctx.record({ helper: 'cashshopBuy', bought: bought.rop6ShopBought, refused: bought.rop6MainmenuRefused });
      assert.equal(bought.rop6MainmenuRefused, 'cashshop-account-register-server', 'the success tail refuses @0x17e8f4 (bridge: account/* -> 4101)');
      const cash = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().cash);
      assert.equal(cash, '3000', 'the point balance follows the server cash (server+0x40)');
      // (5) back to the hub, postbox twin (0,696,212,72) [p6-VPF] F1
      // ANCHORED by REAL canvas tap.
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.back());
      const box3 = await page.locator('#game').boundingBox();
      const sLive3 = await rop6Oracle(page);
      await rop6TapDesign(page, box3, { w: sLive3.canvas.w, h: sLive3.canvas.h }, 106, 732);
      const pb = await rop6ShopPainted(page, 'postbox');
      ctx.record({ helper: 'postbox', paint: pb.rop6ShopPaint });
      assert.match(String(pb.rop6ShopPaint), /^postbox:\d+:\d+$/, 'the postbox painted its plan');
      assert.ok(pb.canvas.lit > 500, `ink on the postbox screen (${pb.canvas.lit})`);
      // (6) [P6-UI-26] empty inbox hides m_pnlTouch_ReceiveAllBtn (PostboxMenu::OnConstruct @0x16bd42);
      // tapping (976, 171) emits no intent, cash keeps 3000; close -> hub.
      const all = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(976, 171));
      assert.deepEqual(all.intents, [], '[P6-UI-26] empty postbox hides receive-all twin');
      assert.equal(all.hit, null, '[P6-UI-26] empty postbox receive-all coordinates do not hit');
      const cashAfterPostbox = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().cash);
      assert.equal(cashAfterPostbox, '3000', 'cash echo keeps the minted 3000');
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(170, 170));
      const back = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6MainmenuScreen === '' || s.rop6MainmenuScreen == null
          ? { ok: true, value: s }
          : { ok: false, detail: `screen=${s.rop6MainmenuScreen}` };
      }, { timeoutMs: 20000, describe: 'postbox close returned to the hub (owner callback [0x250] @0x16c8ae)' });
      assert.ok(back.canvas.lit > 500, `ink back on the hub (${back.canvas.lit})`);
      return { shop: sh.rop6ShopPaint, bought: bought.rop6ShopBought, postbox: pb.rop6ShopPaint };
    },
  },
);
}

// ---- Round 10 step-b fold: P6-CC (the collection touch), verbatim from
// tests/headless/rop6-cc-cases.mjs. Imports + ROOT/ASSETS6 dropped
// (identical to this module); the cases array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    return {
      rop6State: d.rop6State ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6MainmenuRefused: d.rop6MainmenuRefused ?? null,
      rop6CollectionTap: d.rop6CollectionTap ?? null,
      rop6CollectionRefused: d.rop6CollectionRefused ?? null,
      rop6CollectionAudio: d.rop6CollectionAudio ?? null,
      rop6CollectionArt: d.rop6CollectionArt ?? null,
      rop6CollectionMedal: d.rop6CollectionMedal ?? null,
      shell: !!shell,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function bootRoP6ToSettled(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / named refusal' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
    ctx.record({ helper: 'titleToHub:screenrate' });
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

const ccShell = (expr) => `document.getElementById('rop6-shell')._rop6Collection.${expr}`;
cases.push(
  {
    id: 'rop6-collection-touch',
    title: 'Game pack 6 collection: fresh hub tap falls through the hidden twin (gate), shell open mounts form 21, taps route intents with datasets, cancel backs out',
    layer: 'browser-live',
    tags: ['collection', 'rop6', 'game6'],
    run: async (ctx) => {
      const st0 = await bootRoP6ToSettled(ctx);
      if (st0.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st0.rop6Refusal}`);
      const { page } = ctx;
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      // (1) the hub twin hides on a fresh switch: IsExistValidItem @0x16714c
      // needs a kind-2 (sound) unlock, so a REAL canvas tap at the ANCHORED
      // twin centre (1167,591) [p6-VPF] F1 hits nothing (the anchored layout
      // is clean — no twin behind; the shell open() below is the QA entry
      // for the wiring proof).
      const cwh = { w: stHub.canvas.w, h: stHub.canvas.h };
      await rop6TapDesign(page, box, cwh, 1167, 591);
      await page.waitForTimeout(500);
      const gated = await rop6Oracle(page);
      assert.equal(gated.rop6MainmenuHit ?? '', '', 'the fresh tap hits nothing (collection hidden, no twin behind)');
      assert.equal(gated.rop6MainmenuScreen ?? '', '', 'collection stays shut fresh');
      const mounted = await poll(page, async () => {
        await page.evaluate(ccShell('open()')); // form 21 streams in; retry until ready
        const s = await rop6Oracle(page);
        return s.rop6MainmenuScreen === 'collection:mounted'
          ? { ok: true, value: s }
          : { ok: false, detail: `screen=${s.rop6MainmenuScreen ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the shell open mounted the collection screen' });
      await dismissEntryGuide(page, 'collection');
      ctx.record({ case: 'rop6-collection-touch', mounted: mounted.rop6MainmenuScreen });
      // (2) the shell verb sees the mount in trophy mode.
      const st = await page.evaluate(ccShell('state()'));
      assert.deepEqual([st.mode, st.sub, st.art, st.playing, st.mark], [0, 0, false, null, false]);
      // (3) sound rail -> mode:3 (anchored Form 21 left rail x=158,y=390);
      // the enter edge runs the BGM backup when the loop controller exposes its
      // sound-mode verbs (H-CC5), else refuses BY NAME (pinned in-process, 15/15).
      const soundTap = await page.evaluate(ccShell('tap(165, 396)'));
      assert.equal(soundTap.intent.kind, 'mode');
      assert.equal(soundTap.intent.mode, 3);
      const sEnter = await rop6Oracle(page);
      assert.equal(sEnter.rop6CollectionTap, 'mode:3');
      assert.ok(
        sEnter.rop6CollectionAudio === 'soundmode:enter' || sEnter.rop6CollectionRefused === 'rop6-collection-audio-hostless',
        `enter edge: backup or named refusal (audio=${sEnter.rop6CollectionAudio} refused=${sEnter.rop6CollectionRefused})`,
      );
      // (4) sound row 0 on a fresh switch: locked, no button (device-true; anchored Form 21 base x=377,y=86).
      const rowTap = await page.evaluate(ccShell('tap(410, 140)'));
      assert.equal(rowTap.intent.kind, 'none');
      const sRow = await rop6Oracle(page);
      assert.match(String(sRow.rop6CollectionTap), /^none:locked-row-no-button/, 'fresh switch: the sound row has no button');
      // (5) back to trophy (left rail x=158,y=78): fresh claim button is disarmed (rewardable 0; claimBtn 1099,138).
      await page.evaluate(ccShell('tap(165, 83)'));
      const claimTap = await page.evaluate(ccShell('tap(1120, 160)'));
      assert.equal(claimTap.intent.kind, 'none');
      const sClaim = await rop6Oracle(page);
      assert.match(String(sClaim.rop6CollectionTap), /^none:trophy-body-untappable/, 'fresh switch: no claim button armed');
      // (6) the art stepper idles with no art open; cancel unmounts to the hub.
      const stepped = await page.evaluate(ccShell('step(10)'));
      assert.deepEqual(stepped, { open: null, fading: null });
      const cancel = await page.evaluate(ccShell('tap(10, 10)'));
      assert.equal(cancel.intent.kind, 'cancel');
      const sBack = await rop6Oracle(page);
      assert.equal(sBack.rop6MainmenuScreen, '', 'cancel unmounted the screen (hub back)');
      const stBack = await page.evaluate(ccShell('state()'));
      assert.deepEqual(stBack, { mounted: false });
      assert.equal(sBack.rop6State, 'mainmenu', 'the hub survives the round trip');
      return { mounted: mounted.rop6MainmenuScreen, tap: sClaim.rop6CollectionTap, back: sBack.rop6State };
    },
  },
);
}

// ---- Round 10 step-b fold: P6-CE (the options sample + mission location), verbatim from
// tests/headless/rop6-ce-cases.mjs. Imports + ROOT/ASSETS6 dropped
// (identical to this module); the cases array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    let lit = 0;
    try {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    } catch { lit = -1; }
    return {
      shell: !!shell,
      rop6State: d.rop6State ?? null,
      rop6Refusal: d.rop6Refusal ?? null,
      rop6Paint: d.rop6Paint ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Verdict: d.rop6Verdict ?? null,
      rop6Play: d.rop6Play ?? null,
      rop6Waits: d.rop6Waits ?? null,
      rop6Swaps: d.rop6Swaps ?? null,
      rop6Block: d.rop6Block ?? null,
      rop6Field: d.rop6Field ?? null,
      rop6EntryLane: d.rop6EntryLane ?? null,
      rop6Title: d.rop6Title ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuBgm: d.rop6MainmenuBgm ?? null,
      rop6MainmenuPaint: d.rop6MainmenuPaint ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6OptionsTap: d.rop6OptionsTap ?? null,
      rop6MissionLocation: d.rop6MissionLocation ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null, lit },
    };
  });
}

async function bootRoP6ToSettled(ctx, { query = '' } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  ctx.record({ helper: 'assets6Shim', note: 'transport shim: real staged bytes off public/assets6' });
  const url = `${base}/?game=6&inspect=1${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame6', url });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.rop6Paint ?? ''));
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || (s.rop6State === 'title' && painted);
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} paint=${s.rop6Paint ?? '-'}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to a painted title / play / named refusal' });
}

async function rop6TapCanvasCenter(page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  return { cx, cy };
}

// A design-space (1280x768) point -> a canvas tap (the rop6-cases.mjs
// inverse: css = box + design * canvasWH / 1280,768).
async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  await rop6TapCanvasCenter(page, box);
  // The title tap runs the StateCheck leg (fresh = form-31 ScreenRate by
  // two REAL canvas taps; chosen = straight to the hub @0x17e11e).
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} rate=${s.rop6ScreenRate ?? '-'} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  assert.match(String(leg.rop6Login ?? ''), /^ok:\d+$/, 'the login chain ran (T1/T7/T2/T4 -> T19 -> T31 -> T37, every leg 0)');
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    assert.ok(cells.touch1 && cells.touchDecision, `form 31 cells live (${JSON.stringify(cells).slice(0, 120)})`);
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected (release-inside @0x1781c8)' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
    ctx.record({ helper: 'titleToHub:screenrate', cells });
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub (CreateNextMenu -> MainMenu @0x191e6c)' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu, bgm: hub.rop6MainmenuBgm });
  assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
  assert.equal(hub.rop6MainmenuBgm, 's472.mp3', 'the hub BGM plays (SET_07 row 130 -> ChPlaySound @0x13dc94 @0x191f9c)');
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

async function rop6HubEpisodeToPlay(ctx, page, box, st, { block, blocks, describe }) {
  // The hub episode twin centre (247,340) off the CI twin table.
  await rop6TapDesign(page, box, { w: st.canvas.w, h: st.canvas.h }, 247, 340);
  const ep = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
  }, { timeoutMs: 20000, describe: 'the hub episode tap entered the episode screen' });
  assert.equal(ep.rop6MainmenuHit, 'episode', 'the canvas tap hit the episode twin');
  await dismissEntryGuide(page, 'episode');
  const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
  assert.equal(arm.started, true, 'entry-new arms the episode (mode-4 StartGame intent @0x188262-70)');
  await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
  const fired = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe });
  assert.ok((blocks ?? [block]).includes(fired.rop6Block), `${describe} (landed block ${fired.rop6Block})`);
  ctx.record({ helper: 'hubEpisodeToPlay', block: fired.rop6Block });
  return fired;
}

// ChCalcOptVolAndRealVol @0x13d56d, case-side: trunc(s8opt * vol / 100).
const ceMix = (optByte, vol) => Math.trunc((((optByte << 24) >> 24) * vol) / 100);
cases.push(
  {
    id: 'rop6-ce-option-sample',
    title: 'Game pack 6 [p6-CE]: the sound row R-tap plays the option sample (PlayUISoundFxForOption @0x13e188 — bus = edited row, NEW opt byte, FX2 one-shot, double mix recomputed off shipped SET_03)',
    layer: 'browser-live',
    tags: ['options', 'audio', 'input', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=6&inspect=1&patchMode=strict-original`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx, { query: '&patchMode=strict-original' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      // The ScreenRate leg resizes the canvas — re-capture the LIVE box +
      // backing size for every tap below (the tree's own pattern).
      const boxLive = await page.locator('#game').boundingBox();
      const sLive = await rop6Oracle(page);
      const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
      // Hub -> options by a REAL canvas tap on the options twin (0,0,116,116;
      // [p6-VPF] F1: the authored postbox overlap is gone — postbox anchors to
      // the bottom strip, so (58,94) is plainly inside option's own rect).
      await rop6TapDesign(page, boxLive, cwh, 58, 94);
      const opened = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const scr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.state().screen);
        return scr === 'options' ? { ok: true, value: s } : { ok: false, detail: `screen=${scr} hit=${s.rop6MainmenuHit}` };
      }, { timeoutMs: 20000, describe: 'the options-twin tap opened the options screen' });
      assert.equal(opened.rop6MainmenuHit, 'options', 'the mainmenu-open intent rewrote the hit with the screen (app.js: the intent edge owns the dataset)');
      const before = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Options.screen().snapshot());
      assert.equal(before.tab, 0, 'the options screen opens on the game tab (index 0)');
      // The sound tab by canvas tap (tab-1 rect centre 482,43).
      const tab1 = ROP6_OPTION_TABS[1].rect;
      const tabX = tab1.x + (tab1.w >> 1);
      const tabY = tab1.y + (tab1.h >> 1);
      await rop6TapDesign(page, boxLive, cwh, tabX, tabY);
      const tabbed = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const scr = await page.evaluate(() => {
          const st = document.getElementById('rop6-shell')._rop6Hub.state();
          return `${st.mode}/${st.screen}`;
        });
        return String(s.rop6OptionsTap || '').endsWith(':option-tab')
          ? { ok: true, value: s } : { ok: false, detail: `tap=${s.rop6OptionsTap ?? '-'} fire=${s.rop6Fire ?? '-'} hub=${scr}` };
      }, { timeoutMs: 20000, describe: 'the sound-tab tap switched tabs (PlayUISoundFx @0x17b00c)' });
      ctx.record({ case: 'rop6-ce-option-sample', tabTap: tabbed.rop6OptionsTap });
      // Sound row 0 R by canvas tap (touchR centre 958,275): option-row +
      // option-volumes + option-sample, IN ORDER.
      const r0 = ROP6_OPTION_SOUND_ROWS[0].touchR;
      const rowX = r0.x + (r0.w >> 1);
      const rowY = r0.y + (r0.h >> 1);
      await rop6TapDesign(page, boxLive, cwh, rowX, rowY);
      const tapped = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return String(s.rop6OptionsTap || '').endsWith(':option-row+option-volumes+option-sample')
          ? { ok: true, value: s } : { ok: false, detail: `tap=${s.rop6OptionsTap ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the row-0 R tap emitted row + volumes + sample in order' });
      ctx.record({ case: 'rop6-ce-option-sample', rowTap: tapped.rop6OptionsTap });
      const log = await page.evaluate(() => document.getElementById('rop6-shell')._rop6AudioLog());
      assert.ok(Array.isArray(log), 'the audio controller call log reads back');
      const volIdx = log.findIndex((c) => c && c.op === 'sample-volume');
      const playIdx = log.findIndex((c) => c && c.op === 'sample-play');
      assert.ok(volIdx >= 0 && playIdx > volIdx, `sample-volume precedes sample-play (${JSON.stringify(log.slice(-4))})`);
      const sp = log[playIdx];
      assert.equal(sp.bus, 0, 'bus = the edited row (row 0 = BGM @0x13e188)');
      assert.equal(sp.id, 446, 'SET_03 row 60 s16@+4 = sound id 446');
      assert.equal(sp.file, 'audio/s446.mp3', 'id 446 resolves to the staged audio/s446.mp3');
      assert.equal(sp.slot, 2, 'the sample plays DIRECT on the FX2 media cell (eng+0x4c @0x13e1d6)');
      assert.equal(sp.loop, false, 'one-shot (loop operand 1, not a loop)');
      assert.equal(sp.loopOperand, 1, 'loop operand 1 @0x13e1d6');
      // The double mix, recomputed IN THE CASE: mix1 = mix(rowOpt-NEW,
      // recVol) @0x13e1b4, live = mix(FXopt, mix1) @0x13e1e0-0x13e1f4, with
      // the NEW bytes off the live snapshot and recVol off shipped SET_03.
      const after = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Options.screen().snapshot());
      const v0 = before.sound[0].value;
      const v1 = after.sound[0].value;
      assert.equal(v1, (v0 + 1) % 11, `the R-tap cycled row 0 ${v0} -> ${v1} (count 11)`);
      const newBgm = v1 * 10; // rop6OptionSoundVolume: value*10, sxtb @0x17a91e-2e
      const fxOpt = after.sound[1].value * 10; // the FX row, untouched
      const recVol = await page.evaluate(() => {
        const s3 = document.getElementById('rop6-shell')._rop6Mission.deps().tables.sheets.SET_03;
        return new DataView(s3.rows.buffer, s3.rows.byteOffset, s3.rows.byteLength).getInt16(60 * 12 + 10, true);
      });
      const mix1 = ceMix(newBgm, recVol);
      const live = ceMix(fxOpt, mix1);
      ctx.record({
        case: 'rop6-ce-option-sample', sample: sp.file, bus: sp.bus, newBgm, fxOpt, recVol, mix1, live,
      });
      assert.equal(sp.mix1, mix1, `mix1 = mix(NEW bgm ${newBgm}, recVol ${recVol}) = ${mix1} (@0x13e1b4)`);
      assert.equal(sp.volume, live, `live = mix(FXopt ${fxOpt}, mix1 ${mix1}) = ${live} (@0x13e1e0-0x13e1f4)`);
      return { sample: sp.file, bus: sp.bus, mix1: sp.mix1, volume: sp.volume };
    },
  },
  {
    id: 'rop6-ce-mission-location',
    title: 'Game pack 6 [p6-CE]: epi 0 map 1 shows, openMode(0) shows >= 1 goal row, and the mission location EQUALS the slm DESC the case walks itself off the shipped blobs (the feed inputs are REAL)',
    layer: 'browser-live',
    tags: ['mission', 'input', 'route', 'rop6', 'game6'],
    timeoutMs: 240_000,
    run: async (ctx) => {
      const { page } = ctx;
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      await page.goto(`${base}/?game=6&inspect=1&episode=0&goal=0&r=${Date.now()}`, { waitUntil: 'domcontentloaded' });
      const st = await bootRoP6ToSettled(ctx, { query: '&episode=0&goal=0' });
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      const boxLive = await page.locator('#game').boundingBox();
      await rop6HubEpisodeToPlay(ctx, page, boxLive, stHub, { blocks: ['1010', '2000', '2006'], describe: 'the StartGame goal arm fired SET_16[0] word+8 = 1010' });
      // Map 1 SHOWS: the entry tail applies the staged record (band 2000 =
      // the hub offset @0x177ad2), published as ready:1:2000:<objects>.
      const shown = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /^ready:1:2000:/.test(String(s.rop6Field ?? ''))
          ? { ok: true, value: s } : { ok: false, detail: `field=${s.rop6Field ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'map 1 showed (the staged slm record applied at entry)' });
      ctx.record({ case: 'rop6-ce-mission-location', field: shown.rop6Field });
      // Win the intro QTE and advance only actual print or popup waits.
      // A blind centre tap during the 2100 -> 2101 map swap can instead
      // fire the newly visible uid 7 (2171) before the first goal is set.
      const T = createToucher(page, { base, desktop: true });
      T.state.strict = true;
      for (let i = 0; i < 160; i += 1) {
        const { state, ds, waits } = await T.settlePlayerWait();
        // settlePlayerWait waits through transient field holds before reporting quiet.
        if (state === 'quiet') {
          if (String(ds.rop6EntryGuide || '').startsWith('ingame:')) {
            await dismissEntryGuide(page, 'ingame');
          }
          break;
        }
        assert.equal(state, 'wait', `intro advances at ${ds.rop6Block} (${ds.rop6Waits})`);
        if (waits.includes('qte')) await T.winQte();
        else await T.execStep({ a: 'advance' });
      }
      const last = await T.ds();
      const armed = await page.evaluate(() => {
        const d = document.getElementById('rop6-shell')._rop6Mission.deps();
        return [...d.smallSlots].some((s) => s >= 0 && d.goalStateOf(s) !== 0);
      });
      ctx.record({ case: 'rop6-ce-mission-location', armed, play: last.rop6Play, block: last.rop6Block });
      assert.ok(armed, `the intro chain armed a small goal (play=${last.rop6Play} block=${last.rop6Block})`);
      // The CE feed resolves the slm DESC for the current field (index +
      // record prefetches land in either order; openMode retries too).
      const fed = await poll(page, async () => {
        const s = await rop6Oracle(page);
        const loc = String(s.rop6MissionLocation ?? '');
        return loc !== '' && loc !== 'empty' && !loc.startsWith('refused:')
          ? { ok: true, value: s } : { ok: false, detail: `missionLocation=${loc || '-'}` };
      }, { timeoutMs: 20000, describe: 'the CE location feed resolved a non-empty slm DESC' });
      // openMode(0): the mission over REAL loop deps (the router spreads the
      // live surface; the CE hunk feeds locationText over the loop null).
      // The first call fires the parsed-form fetch (rop6FetchForm triggers
      // on miss), so the case retries until the form lands.
      const opened = await poll(page, async () => {
        const o = await page.evaluate(() => {
          const shell = document.getElementById('rop6-shell');
          const deps = shell._rop6Mission.deps();
          const epi = deps.epi;
          const out = shell._rop6Router.openMode(0);
          return {
            epi,
            big: deps.bigGoalIdxOf(epi),
            slots: [...deps.smallSlots],
            states: [...deps.smallSlots].map((s) => (s >= 0 ? deps.goalStateOf(s) : -9)),
            set16: deps.tables.sheets.SET_16.count,
            refusal: out.refusal ?? null,
            goals: out.screen ? out.screen.model.subs.length : -1,
            modelBig: out.screen ? out.screen.model.big : -99,
            modelRefused: out.screen ? out.screen.model.refused : null,
            location: out.screen ? out.screen.model.location : null,
            refused: out.refused ?? null,
          };
        });
        return o.refusal === 'rop6-ui-router-form-missing'
          ? { ok: false, detail: 'the mission form fetch is in flight' }
          : { ok: true, value: o };
      }, { timeoutMs: 30000, describe: 'openMode(0) opened once the mission form landed' });
      ctx.record({ case: 'rop6-ce-mission-location', opened });
      assert.equal(opened.epi, 0, 'the loop deps are episode 0 (live, not mocked)');
      assert.equal(opened.refusal, null, `openMode(0) opened (${JSON.stringify(opened.refused ?? '')})`);
      assert.ok(opened.goals >= 1, `the mission shows >= 1 goal row (got ${opened.goals})`);
      assert.ok(typeof opened.location === 'string' && opened.location.length > 0, 'the mission location is NON-EMPTY');
      // INDEPENDENT read: the case walks the shipped blobs itself —
      // 1_<m>.bin s32@+44 -> 0.bin pool + off, NUL-terminated, for the
      // CURRENT map (the swaps tail, else the entry map 1) — and the app's
      // location must EQUAL it (two implementations, one shipped bytes).
      const swapsTail = String(fed.rop6Swaps ?? '').split('|').filter(Boolean).pop();
      const curMap = swapsTail ? Number(swapsTail.split(':')[0]) : 1;
      const expected = await page.evaluate(async (m) => {
        const get = async (p) => new Uint8Array(await (await fetch(`/assets6/${p}`)).arrayBuffer());
        const idx = await get('blobs/slm.png/0.bin');
        // [p6-ID] the record FILE for map id m through the ONE resolver (child
        // index != map id from 312); the DESC walk below stays independent.
        const { createRoP6SlmResolver } = await import('/src/packs/rop6/render/field.js');
        const file = createRoP6SlmResolver(idx).fileOf(m);
        if (file.refusal) throw new Error(`map ${m}: ${file.refusal}`);
        const rec = await get(file.path);
        const rdv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
        const idv = new DataView(idx.buffer, idx.byteOffset, idx.byteLength);
        const descOff = rdv.getInt32(44, true);
        const count = idv.getUint32(0, true);
        const namesOff = idv.getUint32(4 + count * 4, true);
        let end = namesOff + descOff;
        const start = end;
        while (end < idx.length && idx[end] !== 0) end += 1;
        return new TextDecoder('utf-8', { fatal: false }).decode(idx.subarray(start, end));
      }, curMap);
      assert.ok(expected.length > 0, `the shipped blobs hold a non-empty map-${curMap} DESC`);
      assert.equal(opened.location, expected, 'openMode(0) location EQUALS the case-walked slm DESC');
      assert.equal(String(fed.rop6MissionLocation), expected, 'the published feed dataset EQUALS the case-walked slm DESC');
      return { field: shown.rop6Field, goals: opened.goals, location: opened.location };
    },
  },
);
}

// ---- Round 10 step-b fold: P6-CF (the talk overlays), verbatim from
// tests/headless/rop6-cf-cases.mjs. Imports + ROOT/ASSETS6 dropped
// (identical to this module); the cases array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function cfOracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    return {
      rop6State: d.rop6State ?? null,
      rop6Block: d.rop6Block ?? null,
      rop6Text: d.rop6Text ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Talk: d.rop6Talk ?? null,
      rop6Backlog: d.rop6Backlog ?? null,
      rop6Banner: d.rop6Banner ?? null,
      rop6ItemPop: d.rop6ItemPop ?? null,
      rop6Mono: d.rop6Mono ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function bootCfToSettled(ctx, query) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await cfOracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / named refusal' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function cfTitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await cfOracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await cfOracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await cfOracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub' });
  ctx.record({ helper: 'cfTitleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

async function cfHubEpisodeToPlay(ctx, page, box, st, block) {
  await rop6TapDesign(page, box, { w: st.canvas.w, h: st.canvas.h }, 247, 340);
  await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe: 'the hub episode tap entered the episode screen' });
  await dismissEntryGuide(page, 'episode');
  const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
  assert.equal(arm.started, true, 'entry-new arms the episode');
  await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
  const fired = await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe: `?block=${block} entered play` });
  assert.equal(fired.rop6Block, block, `landed on block ${block}`);
  ctx.record({ helper: 'cfHubEpisodeToPlay', block: fired.rop6Block });
  return fired;
}

const hasHangul = (s) => typeof s === 'string' && [...s].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});
cases.push(
  {
    id: 'rop6-talk-overlays',
    title: 'Game pack 6 [p6-CF]: the talk twins (skip/auto/backlog) route through the app, the backlog mount opens on the loop lines with voice replay + close + talk resume, and a window tap advances real dialogue',
    layer: 'browser-live',
    tags: ['talk', 'backlog', 'overlays', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await bootCfToSettled(ctx, '&block=2009');
      const box = await page.locator('#game').boundingBox();
      const stHub = await cfTitleToHub(ctx, page, box);
      await cfHubEpisodeToPlay(ctx, page, box, stHub, '2009');
      const boxLive = await page.locator('#game').boundingBox();
      const cwh = async () => {
        const s = await cfOracle(page);
        return { w: s.canvas.w, h: s.canvas.h };
      };
      const surf = (expr) => page.evaluate(new Function(`const sh = document.getElementById('rop6-shell')._rop6Surfaces; return (${expr});`));

      // Real dialogue waits before any overlay verb runs.
      const t0 = await poll(page, async () => {
        const s = await cfOracle(page);
        return hasHangul(s.rop6Text) ? { ok: true, value: s.rop6Text } : { ok: false, detail: `text=${String(s.rop6Text).slice(0, 40)}` };
      }, { timeoutMs: 30000, describe: 'block 2009 shows real Korean dialogue' });
      ctx.record({ helper: 'cfText0', text: String(t0).slice(0, 60) });

      // A window tap (design 640,700 — inside _pnlTTalk, off every twin)
      // advances the text wait. The device typing reveal is TWO-tap
      // (rop6TapAdvanceText [P1-10]: a tap while typing only completes
      // the reveal, the next tap advances), and t0 lands at typing
      // start — so tap until one snapshot shows the text actually
      // moved (the same tap-until-advance shape as the backlog-resume
      // leg below), never a blind single tap that only finishes the
      // reveal and stalls the poll.
      const t1 = await poll(page, async () => {
        await rop6TapDesign(page, boxLive, await cwh(), 640, 700);
        const s = await cfOracle(page);
        return s.rop6Text && s.rop6Text !== t0
          ? { ok: true, value: s.rop6Text }
          : { ok: false, detail: `text=${String(s.rop6Text).slice(0, 40)} fire=${s.rop6Fire ?? '-'}` };
      }, { timeoutMs: 30000, intervalMs: 1500, describe: 'the window tap advanced the dialogue' });
      assert.match(String((await cfOracle(page)).rop6Fire ?? ''), /^tap:text/, 'the advance tap fired the text leg');
      ctx.record({ helper: 'cfText1', text: String(t1).slice(0, 60) });

      // The form-2 blob fetch lands after play entry; a skip-twin press
      // is side-effect-free, so it doubles as the readiness probe.
      await poll(page, async () => {
        const r = await surf('sh.talkTap(1230, 740, "press")');
        return r.k === 'talk-skip-press' ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r).slice(0, 80) };
      }, { timeoutMs: 30000, describe: 'the form-2 talk mount became ready' });
      // Skip twin release (design 1230,740) arms skip on the app mount.
      const skip = await surf('sh.talkTap(1230, 740, "release")');
      assert.equal(skip.k, 'talk-skip', `skip twin routes (${JSON.stringify(skip)})`);
      const sSkip = await poll(page, async () => {
        const s = await cfOracle(page);
        return /^1,/.test(String(s.rop6Talk ?? '')) ? { ok: true, value: s.rop6Talk } : { ok: false, detail: `talk=${s.rop6Talk}` };
      }, { timeoutMs: 20000, describe: 'the skip arm published rop6Talk=1,,' });
      ctx.record({ helper: 'cfSkip', talk: sSkip });

      // Auto twin: press arms 3, release-inside arms 5, the state-5 end
      // toggles with the device sound name.
      assert.deepEqual(await surf('sh.talkTap(150, 740, "press")'), { k: 'talk-auto-press', armState: 3 });
      assert.deepEqual(await surf('sh.talkTap(150, 740, "release")'), { k: 'talk-auto', armState: 5 });
      assert.deepEqual(await surf('sh.talkAutoToggle()'), { auto: 1, sound: 'event_press_auto_btn' });
      const sAuto = await poll(page, async () => {
        const s = await cfOracle(page);
        return s.rop6Talk === '1,1,30' ? { ok: true, value: s.rop6Talk } : { ok: false, detail: `talk=${s.rop6Talk}` };
      }, { timeoutMs: 20000, describe: 'the auto toggle published rop6Talk=1,1,30 (ROP6-B14 patched reset)' });
      ctx.record({ helper: 'cfAuto', talk: sAuto });

      // Backlog twin release routes; the form-29 mount OPENS on the loop
      // lines (the P6-AO backlogLines hunk landed — AV51 drove this path:
      // open -> rows from play.backlogLines() -> replay voice -> close ->
      // talk resumes).
      const bl = await surf('sh.talkTap(400, 740, "release")');
      assert.deepEqual(bl, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
      const sBl = await poll(page, async () => {
        const s = await cfOracle(page);
        return /^open:\d+t\/\d+f\/\d+v\/\d+r$/.test(String(s.rop6Backlog ?? '')) ? { ok: true, value: s.rop6Backlog } : { ok: false, detail: `backlog=${s.rop6Backlog}` };
      }, { timeoutMs: 20000, describe: 'the backlog mount opened (no refusal)' });
      const blState = await page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        return {
          open: shell._rop6Backlog.isOpen(),
          plan: shell._rop6Backlog.lineCount(),
          voices: shell._rop6Backlog.voiceCentres(),
          lines: shell._rop6Host.play.backlogLines(),
        };
      });
      assert.equal(blState.open, true, 'the backlog modal is open');
      assert.ok(Array.isArray(blState.lines) && blState.lines.length > 0, 'the loop lines are non-empty');
      assert.ok(blState.lines.every((l) => typeof l.text === 'string' && l.text.length > 0), 'every row carries text');
      assert.ok(blState.lines.some((l) => hasHangul(l.text)), 'rows carry real Hangul dialogue');
      assert.ok(blState.plan > 0, `the visible window painted (plan=${blState.plan} loop=${blState.lines.length})`);
      assert.ok(blState.voices.length > 0, 'voice replay buttons published');
      ctx.record({ helper: 'cfBacklog', backlog: sBl, rows: blState.lines.length, plan: blState.plan });
      // A canvas tap on the newest voice button replays that row's voice
      // (the mount opens bottom-anchored, so the last row is on screen).
      const vc = blState.voices[blState.voices.length - 1];
      await rop6TapDesign(page, boxLive, await cwh(), Math.round(vc.x), Math.round(vc.y));
      const vReplay = await poll(page, async () => {
        const s = await cfOracle(page);
        const voice = await page.evaluate(() => document.getElementById('game').dataset.rop6BacklogVoice ?? null);
        const ok = s.rop6Fire === 'tap:backlog:replay-voice' && /^stop:2:0\+play:2:0:\d+$/.test(String(voice ?? ''));
        return ok ? { ok: true, value: voice } : { ok: false, detail: `fire=${s.rop6Fire} voice=${voice}` };
      }, { timeoutMs: 20000, describe: 'the voice button replayed its row' });
      const vId = Number(String(vReplay).split(':').pop());
      assert.ok(vId > 0, `replayed a real voice id (${vId})`);
      assert.ok(blState.lines.some((l) => l.voice === vId), 'the replayed id belongs to a loop row');
      // The close twin dismisses the modal; talk resumes on the next tap.
      const cc = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Backlog.closeCentre());
      await rop6TapDesign(page, boxLive, await cwh(), Math.round(cc.x), Math.round(cc.y));
      await poll(page, async () => {
        const s = await cfOracle(page);
        const open = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Backlog.isOpen());
        const ok = s.rop6Backlog === 'closed' && open === false && s.rop6Fire === 'tap:backlog:close';
        return ok ? { ok: true, value: s.rop6Backlog } : { ok: false, detail: `backlog=${s.rop6Backlog} open=${open} fire=${s.rop6Fire}` };
      }, { timeoutMs: 20000, describe: 'the close twin dismissed the modal' });
      // [p6-FAN] device-true cover holds shift the script phase: wait for the text
      // wait the resume tap is meant to answer (a blind tap could land in a delay).
      // [p6-INT6] merge: FAN's text-wait pre-poll stands, then HX's tap-until-advance below.
      await poll(page, async () => {
        const w = await page.evaluate(() => document.getElementById('game').dataset.rop6Waits ?? null);
        return /\btext\b/.test(String(w || '')) ? { ok: true, value: w } : { ok: false, detail: `waits=${w}` };
      }, { timeoutMs: 20000, describe: 'talk is back on a text wait after the close' });
      // [p6-HX] the resume tap vs the first post-close guest tick: skip=1
      // (still armed — the backlog open turned auto off, never skip)
      // releases EVERY text/delay wait per tick (vm.js pollDelay and the
      // text poll), so the parked text survives <1 tick after the close
      // and a wall-timed tap answers whatever the tick left (seen:
      // tap:delay). Tap until ONE device snapshot shows a tap-caused
      // advance (text past t1 AND fire=tap:text — fire is written ONLY
      // by canvas taps, app.js onPointerUp, so skip/auto can never forge
      // the pair), bounded.
      const t2snap = await poll(page, async () => {
        await rop6TapDesign(page, boxLive, await cwh(), 640, 700);
        const s = await cfOracle(page);
        const advanced = !!(s.rop6Text && s.rop6Text !== t1);
        const tapText = /^tap:text/.test(String(s.rop6Fire ?? ''));
        return advanced && tapText
          ? { ok: true, value: s }
          : { ok: false, detail: `advanced=${advanced} fire=${s.rop6Fire ?? '-'} waits=${s.rop6Waits ?? '-'}` };
      }, { timeoutMs: 20000, intervalMs: 1500, describe: 'talk resumes by tap after the close (text past t1 + fire tap:text in one snapshot)' });
      ctx.record({ helper: 'cfBacklogResume', voice: vReplay, text: String(t2snap.rop6Text).slice(0, 60) });

      // Credits staff pair (press 10 / release 5) + the overlay state shape.
      // Form-40 blobs are lazy too; the press is idempotent (staff word 10).
      await poll(page, async () => {
        const r = await surf('sh.skipUiTap(640, 400, "press")');
        return r.k === 'skipui-staff' ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r).slice(0, 80) };
      }, { timeoutMs: 30000, describe: 'the form-40 credits mount became ready' });
      assert.deepEqual(await surf('sh.skipUiTap(640, 400, "press")'), { k: 'skipui-staff', value: 10 });
      assert.deepEqual(await surf('sh.skipUiTap(640, 400, "release")'), { k: 'skipui-staff', value: 5 });
      const overlay = await surf('sh.state()');
      assert.deepEqual(Object.keys(overlay).sort(), ['banner', 'hintShown', 'itempop', 'mono', 'popup']);
      ctx.record({ helper: 'cfOverlays', overlay });
      return { block: '2009', talk: sAuto, backlog: sBl, overlay };
    },
  },
);
}

// ---- Round 10 step-c re-fold: P6-DC (the transfer console), verbatim from
// tests/headless/rop6-dc-cases.mjs as it is now (import REJECTED with the
// device text, undo no-ops — the step-b round-trip copy replaced 2026-09-29).
// Imports + ROOT/ASSETS6 dropped (identical to this module); the cases
// array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

/** Canonical JSON (sorted keys, recursive): the envelope rebuilds from the
 *  applied stores, so key ORDER differs across the round-trip while every
 *  payload must be identical. */
function dcCanon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(dcCanon).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${dcCanon(v[k])}`).join(',')}}`;
}

const shaHex = (s) => crypto.createHash('sha256').update(s ?? '', 'utf8').digest('hex');

function dcOracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    return {
      game: d.game ?? null,
      shell: !!shell,
      rop6State: d.rop6State ?? null,
      rop6Resume: d.rop6Resume ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Coupon: d.rop6Coupon ?? null,
      rop6CouponTap: d.rop6CouponTap ?? null,
      rop6Console: d.rop6Console ?? null,
      rop6ConsoleOut: d.rop6ConsoleOut ?? null,
      rop6Transfer: d.rop6Transfer ?? null,
      rop6TransferTap: d.rop6TransferTap ?? null,
      rop6TransferFile: d.rop6TransferFile ?? null,
      rop6TransferToast: d.rop6TransferToast ?? null,
      rop6TransferMaintenance: d.rop6TransferMaintenance ?? null,
      transferState: (() => {
        try {
          return shell._rop6Transfer.state();
        } catch {
          return null;
        }
      })(),
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function dcMenuTotals(page) {
  return page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.menuTotals());
}

async function dcMaintenance(page) {
  return page.evaluate(() => document.getElementById('rop6-shell')._rop6Transfer.maintenanceStatus());
}

/** The disk snapshot: the envelope's STATE projection (every state payload
 *  byte compared; the write clock savedAtMs and the vm write-provenance
 *  frame/via/auto excluded — they name the flush, not the state — while the
 *  vm resume block stays compared). The pos key is evidence only (its frame
 *  counter advances every flush by design). */
async function dcSnapshot(page) {
  const raw = await page.evaluate(() => {
    let env = null;
    let pos = null;
    try {
      env = window.localStorage.getItem('roomofprey6.save');
    } catch { /* private mode */ }
    try {
      pos = window.localStorage.getItem('roomofprey6.pos');
    } catch { /* private mode */ }
    return { env, pos };
  });
  // [P6-C09] the envelope is v2 (shared A + one D file per episode): the state projection is the default
  // (K-lane) episode's v1 view, so `d`/`vm` keep meaning "the flushed D payload/position".
  const parsed = raw.env ? rop6SaveSlotView(JSON.parse(raw.env)) : null;
  let posBlock = null;
  try {
    posBlock = raw.pos ? JSON.parse(raw.pos).block ?? null : null;
  } catch { posBlock = null; }
  const projected = parsed ? { ...parsed } : null;
  if (projected) {
    delete projected.savedAtMs;
    try {
      const vmJson = JSON.parse(Buffer.from(String(projected.vm || ''), 'base64').toString('utf8'));
      projected.vm = { block: vmJson.block ?? null, clear: vmJson.clear ?? null };
    } catch {
      projected.vm = null;
    }
  }
  return {
    canon: dcCanon(projected),
    hash: shaHex(dcCanon(projected)),
    a: parsed && typeof parsed.a === 'string' ? parsed.a : null,
    d: parsed && typeof parsed.d === 'string' ? parsed.d : null,
    srv: parsed && typeof parsed.srv === 'string' ? parsed.srv : null,
    // [P6-C09] the device file name of the default (K-lane) episode's D file (GetNewFileName(1,epi) @0x1ef81c = d_%03d)
    dName: parsed ? rop6DFileName(Number.isInteger(parsed.epi?.n) ? parsed.epi.n : -1) : null,
    env: parsed,
    posBlock,
  };
}

async function dcSettle(page) {
  return poll(page, async () => {
    const s = await dcOracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / refusal' });
}

async function dcBootToTitle(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  // (The assets6 shim is installed once per case; routes persist across gotos.)
  await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
  return dcSettle(page);
}

/** Tap a restarting result-OK and ride the page's OWN reload (a goto here
 *  would abort the in-flight reload and trip the harness error gate). */
async function dcTapResultOk(page) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }),
    dcTapHit(page, 'result-ok'),
  ]);
  return dcSettle(page);
}

async function dcTapDesign(page, dx, dy) {
  const box = await page.locator('#game').boundingBox();
  const cw = await page.evaluate(() => document.getElementById('game')?.width ?? 0);
  const ch = await page.evaluate(() => document.getElementById('game')?.height ?? 0);
  await page.mouse.move(box.x + (dx * cw) / 1280, box.y + (dy * ch) / 768);
  await page.mouse.down();
  await page.mouse.up();
}

async function dcTitleToHub(page) {
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await dcOracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && /^hub:\d+:/.test(String(s.rop6Mainmenu ?? ''))) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu} rate=${s.rop6ScreenRate ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'title tap ran StateCheck' });
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    await dcTapDesign(page, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await dcOracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'type-1 tap selected' });
    await dcTapDesign(page, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await dcOracle(page);
    const mounted = s.rop6State === 'mainmenu' && /^hub:\d+:/.test(String(s.rop6Mainmenu ?? ''));
    return mounted ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu}` };
  }, { timeoutMs: 20000, describe: 'hub mounted' });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

async function dcHubToEpisode(page) {
  await dcTapDesign(page, 247, 340);
  const ep = await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
  }, { timeoutMs: 20000, describe: 'episode screen entered' });
  assert.equal(ep.rop6MainmenuHit, 'episode', 'the canvas tap hit the episode twin');
  await dismissEntryGuide(page, 'episode');
  return ep;
}

/** The shipped EB coupon entry (mirrors rop6-coupon-console-entry): forms ->
 *  AddBtn -> form 37 -> token -> submit (4106) -> console open. */
async function dcCouponEntry(page) {
  await poll(page, async () => {
    const f = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.forms());
    const ok = f.f28 === 'ready' && f.f37 === 'ready' && f.info === true;
    return ok ? { ok: true, value: f } : { ok: false, detail: `forms=${JSON.stringify(f)}` };
  }, { timeoutMs: 20000, describe: 'coupon forms ready' });
  await dcTapDesign(page, 107, 350);
  await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6Coupon === 'recommend:shown' ? { ok: true, value: s } : { ok: false, detail: `rop6Coupon=${s.rop6Coupon}` };
  }, { timeoutMs: 20000, describe: 'AddBtn opened form 37' });
  await dcTapDesign(page, 741, 224);
  await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#rop6-eb-field').click();
  await page.keyboard.type('TOKEN9');
  const field = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.state().field);
  assert.equal(field, 'TOKEN9', 'the token reached the field mirror');
  await dcTapDesign(page, 1052, 224);
  await poll(page, async () => {
    const s = await dcOracle(page);
    return s.rop6Console === 'open' ? { ok: true, value: s } : { ok: false, detail: `rop6Console=${s.rop6Console}` };
  }, { timeoutMs: 20000, describe: 'submit opened the console through the gate' });
  const tapRec = (await dcOracle(page)).rop6CouponTap;
  assert.match(String(tapRec), /^recommend:m_pnlTouch_SendToServerBtn:submit:4106$/, `submit recorded with the 4106 answer (${tapRec})`);
}

async function dcEnterConsole(ctx) {
  const { page } = ctx;
  await dcTitleToHub(page);
  await dcHubToEpisode(page);
  await dcCouponEntry(page);
}

async function dcTapHit(page, hitId, timeoutMs = 20000) {
  const hit = await poll(page, async () => {
    const s = await dcOracle(page);
    const hits = (s.transferState && s.transferState.hits) || [];
    const found = hits.find((h) => h.id === hitId);
    return found ? { ok: true, value: found } : { ok: false, detail: `hits=${hits.map((h) => h.id).join(',') || 'none'} transfer=${s.rop6Transfer}` };
  }, { timeoutMs, describe: `hit ${hitId} published` });
  await dcTapDesign(page, hit.x + (hit.w >> 1), hit.y + (hit.h >> 1));
  return hit;
}

async function dcCmd(page, text) {
  await page.locator('#rop6-eb-cmd').fill(text);
  await page.keyboard.press('Enter');
}

/** PG1: answered application results — even nonzero (task-48 4106) — are
 *  routed by the guest's OnHttpSuccess partition, never the host HTTP
 *  overlay (which fires only on transport/parse failure, rec.failed). The
 *  console opens through gate 3 only AFTER the submit's 4106 lands, so at
 *  every call site the decline is already answered: hold a quiet window
 *  and fail on ANY host HTTP surface or queued report. */
async function dcAssertNoHttp(ctx, tag) {
  const { page } = ctx;
  const t0 = Date.now();
  while (Date.now() - t0 < 5000) {
    const o = await dcOracle(page);
    const t = String(o.rop6Transfer ?? '');
    const http = o.transferState ? o.transferState.http : null;
    if (/http:\d+/.test(t) || http) {
      const detail = http ? String(http.detail).slice(0, 200) : '';
      throw new Error(`${tag}: the host HTTP overlay showed for an answered decline (transfer=${t} detail=${detail})`);
    }
    await page.waitForTimeout(250);
  }
  const s = await dcOracle(page);
  assert.equal(s.transferState ? s.transferState.http : 'missing', null, `${tag}: no HTTP surface after the quiet window`);
  assert.equal(s.transferState ? s.transferState.queued : -1, 0, `${tag}: the HTTP queue stayed empty`);
  ctx.record({ case: 'rop6-dc-transfer', helper: `${tag}:noHttp`, transfer: String(s.rop6Transfer) });
}
cases.push(
  {
    id: 'rop6-dc-transfer',
    title: 'Game pack 6 save transfer: console export downloads a device-shaped archive, clear-all commits at RESTART, import is rejected with the device text, undo is a no-op (real taps + real file hand-off)',
    layer: 'browser-live',
    tags: ['transfer', 'save', 'console', 'rop6', 'game6'],
    timeoutMs: 240_000,
    run: async (ctx) => {
      const { page } = ctx;
      await installAssets6Shim(page);
      await page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      // BOOT 1: entry (the answered 4106 stays guest-routed, PG1) + export save.
      const st0 = await dcBootToTitle(ctx);
      if (st0.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st0.rop6Refusal}`);
      await dcEnterConsole(ctx);
      ctx.record({ case: 'rop6-dc-transfer', boot: 1, resume: st0.rop6Resume });
      await dcAssertNoHttp(ctx, 'boot1');
      const mnt0 = await dcMaintenance(page);
      assert.equal(mnt0, '이전 세이브로 되돌리기: 없음', 'no undo slot before anything');
      // The harness context takes no acceptDownloads: capture the live Blob
      // the anchor click rides, and prove the download event separately.
      await page.evaluate(() => {
        window.__dcBlobs = [];
        if (!URL.__dcHooked) {
          URL.__dcHooked = true;
          const orig = URL.createObjectURL;
          URL.createObjectURL = function (b) {
            try {
              window.__dcBlobs.push(b);
            } catch { /* capture is best-effort */ }
            return orig.call(this, b);
          };
        }
      });
      const dlPromise = page.waitForEvent('download', { timeout: 30000 });
      await dcCmd(page, 'export save');
      const download = await dlPromise;
      const fileName = download.suggestedFilename();
      assert.match(fileName, /^cityofmist2-save-\d{8}-\d{6}\.zip$/, 'the device filename shape');
      const zipB64 = await page.evaluate(async () => {
        const blobs = window.__dcBlobs || [];
        if (!blobs.length) return null;
        const buf = await blobs[blobs.length - 1].arrayBuffer();
        const u8 = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        return btoa(bin);
      });
      assert.ok(zipB64 && zipB64.length > 200, 'the export blob was captured live from the anchor click');
      const zipBytes = Buffer.from(zipB64, 'base64');
      const exported = await poll(page, async () => {
        const o = await dcOracle(page);
        const dd = o.transferState && o.transferState.dialog;
        return dd && dd.kind === 'result' && dd.title === '파일 저장 완료'
          ? { ok: true, value: dd }
          : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 30000, describe: 'the export result showed' });
      assert.equal(exported.message, '전체 진행 상황을 저장했습니다.', 'the device export-done body');
      assert.equal(exported.restartAfter, true, 'export reboots on OK');
      ctx.record({ helper: 'exportSave', file: fileName, bytes: zipBytes.length });
      // Node-side: the downloaded bytes carry the device manifest shape
      // (manifest first, game/a + game/d_%03d per episode + files/*) — and, exactly like on
      // the device, staging them throws E_NOT_ALLOWED (string@0x3223): the
      // shipped build's save import cannot accept its own exports.
      const h1pre = await dcSnapshot(page);
      assert.ok(h1pre.a && h1pre.a.length > 100, 'the flushed envelope carries the A file');
      assert.ok(h1pre.d && h1pre.d.length > 100, 'the flushed envelope carries the D payload');
      assert.ok(h1pre.srv && h1pre.srv.length > 100, 'the flushed envelope carries the server snapshot');
      const zipU8 = new Uint8Array(zipBytes);
      const entryNames = rop6ArchiveZipList(zipU8).map((e) => e.name);
      assert.equal(entryNames[0], 'manifest.txt', 'the manifest rides first');
      // [P6-C09] one game/d_%03d per episode file (the device's own D file names), not the port's old game/d_0
      for (const want of ['game/a', `game/${h1pre.dName}`, 'files/moderncity_state_v1.dat', 'files/roomofprey6.port.json']) {
        assert.ok(entryNames.includes(want), `${want} rides`);
      }
      await assert.rejects(rop6ArchiveStage(zipU8), (e) => e.key === 'E_NOT_ALLOWED' && e.stringId === 0x3223 && e.message === '세이브 파일에 읽을 수 없는 내용이 있습니다.');
      // A game-only archive (device-legal payload) still stages, with the
      // envelope's payloads byte for byte.
      const legalBytes = (await rop6ArchiveExportSave([
        { path: 'game/a', bytes: Buffer.from(h1pre.a, 'base64') },
        { path: 'game/d_000', bytes: Buffer.from(h1pre.d, 'base64') }, // [P6-C09] a legal device name (a d_-01 name would fail the gate)
      ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' })).bytes;
      const staged0 = await rop6ArchiveStage(legalBytes);
      assert.deepEqual(Buffer.from(staged0.files.get('game/a')), Buffer.from(h1pre.a, 'base64'), 'staged game/a is the envelope payload');
      assert.deepEqual(Buffer.from(staged0.files.get('game/d_000')), Buffer.from(h1pre.d, 'base64'), 'staged game/d_000 is the envelope payload');
      // The export restarts on OK: ride the page's own reload, then boot 2
      // enters (converging the carry-load server seed) and anchors h1.
      await dcTapResultOk(page);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot2');
      const h1 = await dcSnapshot(page);
      ctx.record({ helper: 'gateReparse', fileCount: entryNames.length - 1, zipBytes: zipBytes.length, h1: h1.hash.slice(0, 12) });
      // BOOT 2 (cont): clear all commits at RESTART and survives a reboot.
      const freshTotals = await dcMenuTotals(page);
      assert.ok(!freshTotals.refusal, `the fresh totals read (${JSON.stringify(freshTotals)})`);
      await dcCmd(page, 'clear all');
      await poll(page, async () => {
        const o = await dcOracle(page);
        return o.rop6Console === 'closed:RESTART' ? { ok: true, value: o } : { ok: false, detail: `console=${o.rop6Console}` };
      }, { timeoutMs: 20000, describe: 'clear all ran the applier' });
      const cleared = await poll(page, async () => {
        const o = await dcOracle(page);
        const t = await dcMenuTotals(page);
        const snap = await dcSnapshot(page);
        const okTotals = t && t.listed === 94 && t.tabs === 6 && t.mains3 === t.mains;
        const okDisk = snap.canon !== h1.canon;
        return okTotals && okDisk
          ? { ok: true, value: { totals: t, snap } }
          : { ok: false, detail: `totals=${JSON.stringify(t)} diskChanged=${okDisk}` };
      }, { timeoutMs: 20000, describe: 'clear all listed every story and committed it to disk' });
      const h2 = cleared.snap;
      assert.notEqual(h2.canon, h1.canon, 'the envelope changed with the clear');
      ctx.record({ helper: 'clearAll', freshTotals, clearedTotals: cleared.totals, h1: h1.hash.slice(0, 12), h2: h2.hash.slice(0, 12) });
      await dcBootToTitle(ctx);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot2b');
      const h2b = await dcSnapshot(page);
      assert.equal(h2b.canon, h2.canon, 'the cleared bytes survived the reboot');
      const totals2b = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals2b.listed, tabs: totals2b.tabs }, { listed: 94, tabs: 6 }, 'the boot reinstalled the cleared save');
      assert.equal(totals2b.mains3, totals2b.mains, 'every main episode cleared (state 3)');
      // BOOT 3: importing the real export fails with the device's own path
      // (real chooser + real tap): a result, never a confirm — no restart.
      const rejected = await withTempDir('rop6dc-', async (tmpDir) => {
        const tmpZip = path.join(tmpDir, fileName);
        fs.writeFileSync(tmpZip, zipBytes);
        const fcPromise = page.waitForEvent('filechooser', { timeout: 30000 });
        await dcCmd(page, 'import save');
        const chooser = await fcPromise;
        await chooser.setFiles(tmpZip);
        return poll(page, async () => {
          const o = await dcOracle(page);
          const dd = o.transferState && o.transferState.dialog;
          return dd && dd.kind === 'result' ? { ok: true, value: dd } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
        }, { timeoutMs: 30000, describe: 'the import rejection showed' });
      });
      assert.equal(rejected.title, '완료하지 못했습니다', 'the device fail title');
      assert.ok(rejected.message.includes('세이브 파일을 열지 못했습니다. 현재 진행은 변경되지 않았습니다.'), 'the device open-fail title rides');
      assert.ok(rejected.message.includes('세이브 파일에 읽을 수 없는 내용이 있습니다.'), 'the device E_NOT_ALLOWED text rides');
      assert.equal(rejected.restartAfter, false, 'no restart on a failed import');
      await dcTapHit(page, 'result-ok');
      const h3 = await dcSnapshot(page);
      assert.equal(h3.canon, h2b.canon, 'the failed import touched nothing on disk');
      const totals3 = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals3.listed, tabs: totals3.tabs }, { listed: 94, tabs: 6 }, 'the totals are untouched');
      const mnt1 = await dcMaintenance(page);
      assert.equal(mnt1, '이전 세이브로 되돌리기: 없음', 'no undo slot: no import ever happened');
      // BOOT 4: undo import with no import is the device title+msg no-op.
      await dcBootToTitle(ctx);
      await dcEnterConsole(ctx);
      await dcAssertNoHttp(ctx, 'boot4');
      await dcCmd(page, 'undo import');
      const undone = await poll(page, async () => {
        const o = await dcOracle(page);
        const dd = o.transferState && o.transferState.dialog;
        return dd && dd.kind === 'result' ? { ok: true, value: dd } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 30000, describe: 'the undo no-op showed' });
      assert.equal(undone.title, '이전 세이브로 되돌리기', 'the device undo title');
      assert.equal(undone.message, '이전 세이브가 없습니다.', 'the device undo no-op message');
      assert.equal(undone.restartAfter, false, 'no restart on a no-op');
      await dcTapHit(page, 'result-ok');
      await poll(page, async () => {
        const o = await dcOracle(page);
        return o.rop6Transfer === 'idle' ? { ok: true, value: o } : { ok: false, detail: `transfer=${o.rop6Transfer}` };
      }, { timeoutMs: 10000, describe: 'the no-op dismissed to idle' });
      const h4 = await dcSnapshot(page);
      assert.equal(h4.canon, h2.canon, 'the envelope is still the cleared state');
      const totals4 = await dcMenuTotals(page);
      assert.deepEqual({ listed: totals4.listed, tabs: totals4.tabs }, { listed: 94, tabs: 6 }, 'every story still cleared');
      assert.equal(totals4.mains3, totals4.mains, 'every main still cleared');
      const fin = await dcOracle(page);
      assert.equal(fin.transferState.fatal, false, 'the fatal overlay never showed');
      assert.equal(fin.transferState.unwiredRst0, 0, 'no RST-only decline went unwired in this flow');
      assert.equal(fin.rop6Transfer, 'idle', 'the transfer surface is idle at the end');
      ctx.record({ case: 'rop6-dc-transfer', file: fileName, bytes: zipBytes.length, h1: h1.hash.slice(0, 12), h2: h2.hash.slice(0, 12) });
      return { file: fileName, bytes: zipBytes.length };
    },
  },
);
}

// ---- Round 10 step-d fold: P6-TM (theater author->play), verbatim from
// tests/headless/rop6-tm-cases.mjs. Imports + ROOT/ASSETS6 dropped
// (identical to this module); the cases array became cases.push(...).
{
async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop6-shell');
    return {
      rop6State: d.rop6State ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6Theater: d.rop6Theater ?? null,
      rop6TheaterPlay: d.rop6TheaterPlay ?? null,
      rop6TheaterPaint: d.rop6TheaterPaint ?? null,
      shell: !!shell,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function bootRoP6ToSettled(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / named refusal' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
    ctx.record({ helper: 'titleToHub:screenrate' });
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

const tmEval = (page, fn, ...args) => page.evaluate(fn, ...args);

async function tmRect(page, name) {
  return tmEval(page, (n) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.rect(n);
  }, name);
}

async function tmRow(page, tpl, list, row) {
  return tmEval(page, ([t, l, r]) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.row(t, l, r);
  }, [tpl, list, row]);
}

async function tmTap(page, dx, dy, text) {
  return tmEval(page, ([x, y, t]) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.tap(x, y, t);
  }, [dx, dy, text]);
}

async function tmTapRow(page, touchName, tpl, list, row, text) {
  const r = await tmRow(page, tpl, list, row);
  const c = await tmRect(page, touchName);
  assert.ok(r && c, `row rects ${touchName}#${row}`);
  return tmTap(page, c.x + c.w / 2, r.y + r.h / 2, text);
}

async function tmTapName(page, name, text) {
  const r = await tmRect(page, name);
  assert.ok(r, `rect ${name}`);
  return tmTap(page, r.x + r.w / 2, r.y + r.h / 2, text);
}

async function tmWaitRect(page, name) { // ScriptEditer appear CS(0) @0x229452: linked twins live after one tick
  return poll(page, async () => {
    const r = await tmRect(page, name);
    return r ? { ok: true, value: r } : { ok: false, detail: `${name} not live` };
  }, { timeoutMs: 5000, describe: `${name} live` });
}

async function tmWaitScreen(page, want) { // OnSpriteEnd_CheckClose @0x228b5c: the close lands 3 ticks later
  return poll(page, async () => {
    const st = await tmEval(page, () => document.getElementById('rop6-shell')._rop6Theater.state());
    return st && st.screen === want ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
  }, { timeoutMs: 5000, describe: `theater screen ${want}` });
}

async function tmOpenReady(page) {
  return poll(page, async () => {
    const r = await tmEval(page, () => {
      const shell = document.getElementById('rop6-shell');
      return shell._rop6Theater.open();
    });
    return r && !r.refusal ? { ok: true, value: r } : { ok: false, detail: r?.refusal ?? 'no-shell' };
  }, { timeoutMs: 60000, describe: 'theater blobs ready + entered' });
}
cases.push(
  {
    id: 'rop6-tm-author-play',
    title: 'Game pack 6 theater: twin tap enters form 43, author story+scene+link+talk line, play it, back out',
    layer: 'browser-live',
    tags: ['theater', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await page.addInitScript(() => {
        try { localStorage.removeItem('rop6.theater.dat.v1'); } catch { /* private mode */ }
      });
      await bootRoP6ToSettled(ctx);
      // @T MainMenu::__Init @0x1e302a..0x1e3186 gates MistTheaterBtn on T5 theatre_onoff > 0;
      // carry episode 0 cleared on boot.gameSwitch.netServer before hub entry so T5 lobby/status unlocks the twin.
      await page.evaluate(() => {
        const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
        if (gs) {
          const cleared64 = [1, ...new Array(63).fill(0)].join(',');
          gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
        }
      });
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      const boxLive = await page.locator('#game').boundingBox();
      const canvasWH = { w: stHub.canvas.w, h: stHub.canvas.h };
      // Warm the 14 form blobs through the shell entry (async fetch),
      // exit, then enter for real with a REAL canvas tap on the ANCHORED
      // theater twin (704,396 551x99 [p6-VPF] F1).
      await tmOpenReady(page);
      let r = await tmTapName(page, 'm_pnlTopBar_Touch_CancelBtn');
      assert.equal(r.intent, 'theater-exit');
      await rop6TapDesign(page, boxLive, canvasWH, 979, 445);
      let s = await poll(page, async () => {
        const o = await rop6Oracle(page);
        return (o.rop6Theater ?? '').startsWith('screen:43')
          ? { ok: true, value: o }
          : { ok: false, detail: `theater=${o.rop6Theater} hit=${o.rop6MainmenuHit}` };
      }, { timeoutMs: 60000, describe: 'theater twin tap enters form 43' });
      assert.ok(s.rop6Theater.startsWith('screen:43'), `entered 43: ${s.rop6Theater}`);
      // Paint proves ink on the plan path.
      const ink = await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        return shell._rop6Theater.paint();
      });
      assert.ok(ink > 0, `theater paint ink ${ink}`);
      // Story create: row slot -> NameEdit -> confirm with text.
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-popup-open');
      r = await tmTapName(page, 'm_pnlTouch_CreateBtn', 'my play');
      assert.equal(r.intent, 'theater-name-confirm');
      // Scene tab -> scene create.
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_SceneBtn');
      assert.equal(r.intent, 'theater-tab');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_CreateBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-popup-open');
      r = await tmTapName(page, 'm_pnlTouch_CreateBtn', 'scene one');
      assert.equal(r.intent, 'theater-name-confirm');
      // Back to stories, open the story, link the scene.
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_StartBtn');
      assert.equal(r.intent, 'theater-tab');
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-open-story');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-link-open');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_SelectBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-select');
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_ConfirmBtn');
      assert.equal(r.intent, 'theater-link-confirm');
      // Scene editor: BG first, then one talk line, then test-play with REAL taps.
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_EditBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-open-scene');
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_BGBtn');
      assert.equal(r.intent, 'theater-script-new');
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.draft(57, ['407', '0']);
      });
      await tmWaitRect(page, 'm_pnlTouch_ConfirmBtn');
      r = await tmTapName(page, 'm_pnlTouch_ConfirmBtn');
      assert.equal(r.intent, 'theater-script-confirm');
      await tmWaitScreen(page, 54);
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_TalkBtn');
      assert.equal(r.intent, 'theater-script-new');
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.draft(3, ['1', '-1', 'hello theater']);
      });
      await tmWaitRect(page, 'm_pnlTouch_ConfirmBtn');
      r = await tmTapName(page, 'm_pnlTouch_ConfirmBtn');
      assert.equal(r.intent, 'theater-script-confirm');
      await tmWaitScreen(page, 54);
      r = await tmTapName(page, 'm_pnlTouch_TestPlayBtn');
      assert.equal(r.intent, 'theater-play-start');
      await rop6TapDesign(page, box, canvasWH, 640, 384);
      s = await rop6Oracle(page);
      assert.ok((s.rop6TheaterPlay ?? '').includes('printAdvance'), `advance: ${s.rop6TheaterPlay}`);
      assert.ok((s.rop6Theater ?? '').includes('theater-play-end'), `end: ${s.rop6Theater}`);
      // Back to stories, play the whole story, exit theater.
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.back();
        shell._rop6Theater.back();
      });
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_PlayBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-play-start');
      await rop6TapDesign(page, box, canvasWH, 640, 384);
      r = await tmTapName(page, 'm_pnlTopBar_Touch_CancelBtn');
      assert.equal(r.intent, 'theater-exit');
      s = await rop6Oracle(page);
      assert.equal(s.rop6Theater, 'screen:0:exit');
      return { theater: s.rop6Theater, paint: s.rop6TheaterPaint };
    },
  },
);
}

// ---- Wave 3C targeted cases: PG6-20 (?game=6&inspect=1 5:3 + 0px #rop6-shell overlap),
// PG6-01/PG6-02 (console clear all Challenge 22 / reset), PG6-09 (live Form 41 EventPopup).
{
async function pgAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

async function pgTapDesign(page, dx, dy) {
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(box.x + (dx * box.width) / 1280, box.y + (dy * box.height) / 768);
  await page.mouse.down();
  await page.mouse.up();
}

async function pgInspectToHub(page, base) {
  await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => {
    const s = await page.evaluate(() => document.getElementById('game')?.dataset || {});
    return (s.rop6State === 'title' && /^\d+\/\d+$/.test(s.rop6Paint || '')) || s.rop6State === 'mainmenu'
      ? { ok: true, value: s }
      : { ok: false, detail: `state=${s.rop6State} paint=${s.rop6Paint}` };
  }, { timeoutMs: 90000, describe: 'title painted' });
  const box = await page.locator('#game').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const leg = await poll(page, async () => {
    const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
    if ((d.rop6State === 'screenrate' && /^shown:31:.*:a100:/.test(String(d.rop6ScreenRate || ''))) || (d.rop6State === 'mainmenu' && d.rop6Mainmenu)) {
      return { ok: true, value: d };
    }
    return { ok: false, detail: `state=${d.rop6State} rate=${d.rop6ScreenRate || '-'}` };
  }, { timeoutMs: 20000, describe: 'title leaves to ready screenrate or hub' });
  if (leg.rop6State === 'screenrate') {
    const cells = await poll(page, async () => {
      const c = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
      return c && c.touch1 && c.touchDecision ? { ok: true, value: c } : { ok: false, detail: JSON.stringify(c) };
    }, { timeoutMs: 20000, describe: 'screenrate Form 31 cells ready' });
    await pgTapDesign(page, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const f = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Fire || '');
      return f === 'tap:screenrate:screenrate-select' ? { ok: true, value: f } : { ok: false, detail: f };
    }, { timeoutMs: 20000, describe: 'screenrate type1 select fires' });
    await pgTapDesign(page, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
    return d.rop6State === 'mainmenu' && /^hub:\d+:/.test(d.rop6Mainmenu || '')
      ? { ok: true, value: d }
      : { ok: false, detail: `state=${d.rop6State} hub=${d.rop6Mainmenu}` };
  }, { timeoutMs: 20000, describe: 'hub mounted' });
  await dismissEntryGuide(page, 'mainmenu');
  return hub;
}

cases.push(
  {
    id: 'rop6-pg-inspect-landscape-layout',
    title: 'PG6-20 (?game=6&inspect=1): canvas is 5:3 landscape and has 0px overlap with #rop6-shell across viewports',
    layer: 'browser-live',
    tags: ['layout', 'inspect', 'pg6-20', 'rop6', 'game6'],
    timeoutMs: 120000,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      const base = String(baseUrl).replace(/\/+$/, '');
      await pgAssets6Shim(page);
      const checked = [];
      for (const vp of [{ width: 1280, height: 800 }, { width: 900, height: 600 }]) {
        await page.setViewportSize(vp);
        await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
        const settled = await poll(page, async () => {
          const info = await page.evaluate(() => {
            const c = document.getElementById('game');
            const fw = document.querySelector('.frame-wrap');
            const sh = document.getElementById('rop6-shell');
            const cr = c?.getBoundingClientRect();
            const fwr = fw?.getBoundingClientRect();
            const shr = sh?.getBoundingClientRect();
            const shStyle = sh ? getComputedStyle(sh) : null;
            return {
              pack: document.documentElement.dataset.pack,
              inspect: document.documentElement.dataset.inspect,
              state: c?.dataset?.rop6State || null,
              paint: c?.dataset?.rop6Paint || null,
              shellDisplay: shStyle?.display || null,
              c: cr ? { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom, width: cr.width, height: cr.height } : null,
              fw: fwr ? { left: fwr.left, top: fwr.top, right: fwr.right, bottom: fwr.bottom, width: fwr.width, height: fwr.height } : null,
              sh: shr ? { left: shr.left, top: shr.top, right: shr.right, bottom: shr.bottom, width: shr.width, height: shr.height } : null,
            };
          });
          if (!info.c || !info.sh || info.state !== 'title' || !/^\d+\/\d+$/.test(String(info.paint || ''))) {
            return { ok: false, detail: `state=${info.state} paint=${info.paint}` };
          }
          return { ok: true, value: info };
        }, { timeoutMs: 90000, describe: `inspect=1 settled at ${vp.width}x${vp.height}` });
        assert.equal(settled.pack, '6', 'data-pack is 6');
        assert.equal(settled.inspect, '1', 'data-inspect is 1');
        assert.notEqual(settled.shellDisplay, 'none', '#rop6-shell is visible in ?inspect=1');
        assert.ok(settled.sh.width > 0 && settled.sh.height > 0, '#rop6-shell has non-zero bounding box');
        assert.ok(settled.c.width > settled.c.height, `canvas is landscape (${settled.c.width}x${settled.c.height})`);
        const ratio = settled.c.width / settled.c.height;
        assert.ok(Math.abs(ratio - (1280 / 768)) <= 0.02, `canvas preserves 5:3 (1280/768) aspect ratio, got ${ratio.toFixed(4)}`);
        const expectedW = Math.min(vp.width * 0.92, (vp.height - 24) * (1280 / 768), 720);
        assert.ok(Math.abs(settled.c.width - expectedW) <= 2, `canvas width ${settled.c.width} matches capped 5:3 rule (${expectedW.toFixed(1)})`);
        const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
          * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        assert.equal(area(settled.c, settled.sh), 0, `0px overlap between canvas and #rop6-shell at ${vp.width}x${vp.height}`);
        assert.equal(area(settled.fw, settled.sh), 0, `0px overlap between .frame-wrap and #rop6-shell at ${vp.width}x${vp.height}`);
        checked.push({ vp, canvas: [Math.round(settled.c.width), Math.round(settled.c.height)], ratio: +ratio.toFixed(4) });
      }
      ctx.record({ case: 'rop6-pg-inspect-landscape-layout', checked });
      return { checked };
    },
  },
  {
    id: 'rop6-pg-live-event-popup',
    title: 'PG6-09: live Form 41 (1_40.bin) EventPopup streams, paints Form 41 sprites, handles slot/page taps without closing, and dismisses on m_pnlTouch_CloseBtn',
    layer: 'browser-live',
    tags: ['event-popup', 'pg6-09', 'rop6', 'game6'],
    timeoutMs: 120000,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      const base = String(baseUrl).replace(/\/+$/, '');
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await pgAssets6Shim(page);
      await pgInspectToHub(page, base);
      await poll(page, async () => {
        const res = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.openScreen('event'));
        const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
        return d.rop6MainmenuScreen === 'event:mounted' && res?.screen && !res.screen.refusal
          ? { ok: true, value: d }
          : { ok: false, detail: `screen=${d.rop6MainmenuScreen} pending=${res?.pending} ref=${res?.screen?.refusal}` };
      }, { timeoutMs: 30000, describe: 'Form 41 (1_40.bin) streams and upgrades to event:mounted' });
      // Wait for Form 41 sprite artwork to decode and paint varied pixels inside the popup region.
      const art = await poll(page, async () => {
        const px = await page.evaluate(() => {
          const c = document.getElementById('game');
          const ctx2d = c.getContext('2d');
          const sx = c.width / 1280;
          const sy = c.height / 768;
          const colors = new Set();
          let nonBg = 0;
          for (let dx = 180; dx <= 1100; dx += 40) {
            for (let dy = 90; dy <= 660; dy += 40) {
              const p = ctx2d.getImageData(Math.round(dx * sx), Math.round(dy * sy), 1, 1).data;
              colors.add(`${p[0] >> 4},${p[1] >> 4},${p[2] >> 4}`);
              if (p[0] > 40 || p[1] > 40 || p[2] > 50) nonBg += 1;
            }
          }
          return { colors: colors.size, nonBg };
        });
        return px.colors >= 6 && px.nonBg >= 4 ? { ok: true, value: px } : { ok: false, detail: JSON.stringify(px) };
      }, { timeoutMs: 20000, describe: 'Form 41 sprites paint onto canvas' });
      // Tap BannerSlot0 -> populates rop6EventHits, returns event-slot without closing.
      await pgTapDesign(page, 640, 384);
      const s1 = await poll(page, async () => {
        const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
        return d.rop6EventHits && d.rop6EventTap ? { ok: true, value: d } : { ok: false, detail: `tap=${d.rop6EventTap} hits=${d.rop6EventHits}` };
      }, { timeoutMs: 10000, describe: 'Form 41 hit rects published on tap' });
      assert.equal(s1.rop6EventTap, 'event-slot', 'banner slot tap routes through Form 41 no-op slot');
      assert.equal(s1.rop6MainmenuScreen, 'event:mounted', 'slot tap keeps EventPopup open');
      const hits = Object.fromEntries(
        String(s1.rop6EventHits).split(';').map((row) => {
          const m = /^([^:]+):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(row);
          return m ? [m[1], { x: +m[2], y: +m[3], w: +m[4], h: +m[5] }] : null;
        }).filter(Boolean),
      );
      for (const nm of ['m_pnlTouch_CloseBtn', 'm_pnlTouch_ScrollPrevBtn', 'm_pnlTouch_ScrollNextBtn', 'm_pnlTouch_BannerSlot0', 'm_pnlTouch_BannerSlot1']) {
        assert.ok(hits[nm], `Form 41 hit list includes ${nm} (${s1.rop6EventHits})`);
      }
      const nx = hits.m_pnlTouch_ScrollNextBtn;
      await pgTapDesign(page, nx.x + (nx.w >> 1), nx.y + (nx.h >> 1));
      const s2 = await poll(page, async () => {
        const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
        return d.rop6EventTap === 'event-page' ? { ok: true, value: d } : { ok: false, detail: `tap=${d.rop6EventTap}` };
      }, { timeoutMs: 10000, describe: 'scroll arrow tap routes event-page' });
      assert.equal(s2.rop6MainmenuScreen, 'event:mounted', 'scroll tap keeps EventPopup open');
      const cl = hits.m_pnlTouch_CloseBtn;
      await pgTapDesign(page, cl.x + (cl.w >> 1), cl.y + (cl.h >> 1));
      const closed = await poll(page, async () => {
        const d = await page.evaluate(() => ({ ...document.getElementById('game').dataset }));
        return d.rop6EventTap === 'event-close' && (d.rop6MainmenuScreen || '') === ''
          ? { ok: true, value: d }
          : { ok: false, detail: `tap=${d.rop6EventTap} screen=${d.rop6MainmenuScreen}` };
      }, { timeoutMs: 10000, describe: 'm_pnlTouch_CloseBtn dismisses live Form 41 EventPopup' });
      assert.deepEqual(errs, [], 'no console or page errors on Form 41 EventPopup');
      ctx.record({ case: 'rop6-pg-live-event-popup', art, hitCount: Object.keys(hits).length, closeTap: closed.rop6EventTap });
      return { art, hitCount: Object.keys(hits).length, closeTap: closed.rop6EventTap };
    },
  },
  {
    id: 'rop6-pg-console-clear-reset',
    title: 'PG6-01 & PG6-02: console clear all awards Challenge 22 / status 100%, and reset confirm modal cancels then clears storage + reloads on OK',
    layer: 'browser-live',
    tags: ['console', 'pg6-01', 'pg6-02', 'rop6', 'game6'],
    timeoutMs: 180000,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      const base = String(baseUrl).replace(/\/+$/, '');
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await pgAssets6Shim(page);
      const resetDesc = rop6MakeResetDialog();
      assert.ok(resetDesc.positive && resetDesc.negative, `PG6-02: reset dialog carries positive/negative labels (${JSON.stringify(resetDesc)})`);
      const resetPlan = planRoP6TransferConfirm(resetDesc, { x: 0, y: 0, w: 1280, h: 768 });
      const negHit = resetPlan.hits.find((h) => h.id === 'confirm-negative');
      const posHit = resetPlan.hits.find((h) => h.id === 'confirm-positive');
      assert.ok(negHit && posHit, 'confirm-negative and confirm-positive hits planned');

      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private */ } });
      await pgInspectToHub(page, base);
      // Enter episode -> Form 37 coupon -> submit TOKEN9 -> console open
      await pgTapDesign(page, 247, 340);
      await poll(page, async () => {
        const st = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6State);
        return st === 'episode' ? { ok: true, value: st } : { ok: false, detail: `state=${st}` };
      }, { timeoutMs: 25000, describe: 'episode screen entered' });
      await dismissEntryGuide(page, 'episode');
      await poll(page, async () => {
        const st = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6State);
        const f = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Coupon.forms());
        return st === 'episode' && f.f28 === 'ready' && f.f37 === 'ready' && f.info
          ? { ok: true, value: f }
          : { ok: false, detail: `state=${st} forms=${JSON.stringify(f)}` };
      }, { timeoutMs: 25000, describe: 'episode and coupon forms ready' });
      const openConsole = async () => {
        const curCoupon = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Coupon || '');
        if (curCoupon !== 'recommend:shown') {
          await pgTapDesign(page, 107, 350);
          await poll(page, async () => {
            const c = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Coupon);
            return c === 'recommend:shown' ? { ok: true, value: c } : { ok: false, detail: `coupon=${c}` };
          }, { timeoutMs: 15000, describe: 'coupon opens' });
        }
        await pgTapDesign(page, 741, 224);
        await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 10000 });
        await page.locator('#rop6-eb-field').fill('TOKEN9');
        await pgTapDesign(page, 1052, 224);
        await poll(page, async () => {
          const c = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Console);
          return c === 'open' ? { ok: true, value: c } : { ok: false, detail: `console=${c}` };
        }, { timeoutMs: 15000, describe: 'console open' });
      };
      const runCmd = async (cmdText) => {
        await page.locator('#rop6-eb-cmd').fill(cmdText);
        await page.keyboard.press('Enter');
      };

      await openConsole();
      await runCmd('clear all');
      await poll(page, async () => {
        const c = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Console);
        return c === 'closed:RESTART' ? { ok: true, value: c } : { ok: false, detail: `console=${c}` };
      }, { timeoutMs: 20000, describe: 'clear all dismissed with RESTART' });
      const grade22 = await poll(page, async () => {
        const g = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.gameSwitch().getChallengeGrade(22));
        return g === 3 ? { ok: true, value: g } : { ok: false, detail: `grade22=${g}` };
      }, { timeoutMs: 15000, describe: 'PG6-01 Challenge 22 marked grade 3 after clear all' });
      assert.equal(grade22, 3, 'PG6-01: Challenge 22 grade === 3');

      await openConsole();
      await runCmd('status');
      const statusOut = await poll(page, async () => {
        const res = await page.evaluate(() => ({
          tag: document.getElementById('game')?.dataset?.rop6ConsoleOut || '',
          body: document.getElementById('rop6-shell')?._rop6Console?.state?.()?.last?.body || '',
        }));
        return /^STATUS:\d+$/.test(res.tag) && /현재 에피소드: 없음/.test(res.body) && /인물 597\/597/.test(res.body) && /전체 달성도 100%/.test(res.body)
          ? { ok: true, value: `${res.tag}\n${res.body}` }
          : { ok: false, detail: `tag=${res.tag} body=${JSON.stringify(res.body)}` };
      }, { timeoutMs: 15000, describe: 'PG6-01 status reports 100% and no current episode' });

      // Seed extra rop6/roomofprey6 storage keys to verify PG6-02 reset preservation on Cancel and wipe on Confirm.
      await page.evaluate(() => {
        localStorage.setItem('roomofprey6.pos.json', '{"block":1010}');
        localStorage.setItem('rop6.theater.dat.v1', 'probe-dat');
      });
      await runCmd('reset');
      await poll(page, async () => {
        const c = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Console);
        return c === 'closed:RESET' ? { ok: true, value: c } : { ok: false, detail: `console=${c}` };
      }, { timeoutMs: 15000, describe: 'reset dismissed console and opened confirm dialog' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      // Cancel keeps storage intact and clears modal
      await pgTapDesign(page, negHit.x + (negHit.w >> 1), negHit.y + (negHit.h >> 1));
      await page.waitForTimeout(250);
      const afterCancel = await page.evaluate(() => ({
        save: localStorage.getItem('roomofprey6.save') !== null,
        pos: localStorage.getItem('roomofprey6.pos.json'),
        theater: localStorage.getItem('rop6.theater.dat.v1'),
      }));
      assert.equal(afterCancel.save, true, 'PG6-02: Cancel preserves roomofprey6.save');
      assert.equal(afterCancel.pos, '{"block":1010}', 'PG6-02: Cancel preserves roomofprey6.pos.json');
      assert.equal(afterCancel.theater, 'probe-dat', 'PG6-02: Cancel preserves rop6.theater.dat.v1');

      // Run reset again and confirm -> storage wiped and page reloads to fresh title
      await openConsole();
      await runCmd('reset');
      await poll(page, async () => {
        const c = await page.evaluate(() => document.getElementById('game')?.dataset?.rop6Console);
        return c === 'closed:RESET' ? { ok: true, value: c } : { ok: false, detail: `console=${c}` };
      }, { timeoutMs: 15000, describe: 'second reset opened confirm dialog' });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }),
        pgTapDesign(page, posHit.x + (posHit.w >> 1), posHit.y + (posHit.h >> 1)),
      ]);
      await poll(page, async () => {
        const d = await page.evaluate(() => ({ ...document.getElementById('game')?.dataset }));
        return d.rop6State === 'title' ? { ok: true, value: d } : { ok: false, detail: `state=${d.rop6State}` };
      }, { timeoutMs: 60000, describe: 'PG6-02 confirm reset reloaded to fresh title' });
      const afterConfirm = await page.evaluate(() => ({
        save: localStorage.getItem('roomofprey6.save'),
        port: localStorage.getItem('roomofprey6.port.json'),
        pos: localStorage.getItem('roomofprey6.pos.json'),
        theater: localStorage.getItem('rop6.theater.dat.v1'),
      }));
      assert.deepEqual(afterConfirm, { save: null, port: null, pos: null, theater: null }, 'PG6-02: reset Confirm cleared all roomofprey6.*/rop6.* keys');
      assert.deepEqual(errs, [], 'no console/page errors during PG6-01/PG6-02 flow');
      ctx.record({ case: 'rop6-pg-console-clear-reset', grade22, statusOut });
      return { grade22, statusOut, wiped: true };
    },
  },
);
}
