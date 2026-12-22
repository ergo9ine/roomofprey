/** RoP6 round-10 CE browser cases (P6-CE): the option-screen sample player
 *  and the mission location feed, both over the REAL staged bytes with a
 *  finger and shell verbs.
 *
 *  REGISTRATION (runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-ce-cases.mjs node scripts/qa-headless.mjs --filter rop6-ce- --workers 1
 *  P6-AX folds this module into the registries in the round-10 closing step.
 *
 *  - rop6-ce-option-sample: hub -> options by a REAL canvas tap on the
 *    options twin (design 58,94 — [p6-VPF] F1: postbox anchors to the
 *    bottom strip, so the overlap is gone), the sound tab by canvas tap
 *    (482,43),
 *    sound row 0 R by canvas tap (958,275). The tap emits option-row +
 *    option-volumes + option-sample IN ORDER (the trio stores the NEW byte
 *    before PlayUISoundFxForOption @0x13e188 runs); the audio log shows
 *    sample-volume then sample-play {bus 0, id 446, s446.mp3, slot 2, one
 *    shot}, and the double mix is recomputed IN THE CASE off the shipped
 *    SET_03 row 60 vol s16 + the NEW option bytes (mix1 = mix(rowOpt-NEW,
 *    recVol) @0x13e1b4, live = mix(FXopt, mix1) @0x13e1e0-0x13e1f4).
 *  - rop6-ce-mission-location: ?episode=0&goal=0 enters through the hub,
 *    map 1 SHOWS (rop6Field ready:1:2000 — the record band @0x177ad2),
 *    openMode(0) shows the mission with >= 1 goal row and a NON-EMPTY
 *    location, and the location EQUALS the slm DESC the case walks itself
 *    off the shipped blobs (1_1.bin s32@+44 -> 0.bin pool + off), proving
 *    the feed inputs are REAL (not mocked).
 *
 *  Helpers are COPIES of the rop6-cases.mjs shapes (AX owns that file; this
 *  module never imports it, so concurrent round-10 edits there cannot break
 *  this lane). Rules honoured: node assert + Playwright page API only; throw
 *  on a failed assertion; no fabricated pass/skip.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { poll } from './helpers.mjs';
import { createToucher } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import { ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_TABS } from '../../src/packs/rop6/ui/options.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');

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
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu, bgm: hub.rop6MainmenuBgm });
  assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
  assert.equal(hub.rop6MainmenuBgm, 's472.mp3', 'the hub BGM plays (SET_07 row 130 -> ChPlaySound @0x13dc94 @0x191f9c)');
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
  await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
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

export const cases = [
  {
    id: 'rop6-ce-option-sample',
    title: 'Game pack 6 [p6-CE]: the sound row R-tap plays the option sample (PlayUISoundFxForOption @0x13e188 — bus = edited row, NEW opt byte, FX2 one-shot, ROP6-B21 patched single-scale live recomputed off shipped SET_03)',
    layer: 'browser-live',
    tags: ['options', 'audio', 'input', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
      const st = await bootRoP6ToSettled(ctx);
      if (st.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st.rop6Refusal}`);
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      // The ScreenRate leg resizes the canvas — re-capture the LIVE box +
      // backing size for every tap below (the tree's own pattern).
      const boxLive = await page.locator('#game').boundingBox();
      const sLive = await rop6Oracle(page);
      const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
      // Hub -> options by a REAL canvas tap on the options twin (0,0,116,116;
      // [p6-VPF] F1: the authored postbox overlap is gone — postbox anchors
      // to the bottom strip, so (58,94) is plainly inside option's own rect).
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
      // The mix, recomputed IN THE CASE: mix1 = mix(rowOpt-NEW, recVol)
      // @0x13e1b4. Under default patched mode (ROP6-B21
      // audio.playOptionSampleSingleScale) live = mix1 (single scale: 60),
      // NOT the strict-original double mix mix(FXopt, mix1) @0x13e1e0-0x13e1f4
      // (36). NEW bytes off the live snapshot, recVol off shipped SET_03.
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
      const nativeLive = ceMix(fxOpt, mix1);
      const live = mix1; // ROP6-B21 patched single-scale (audio.playOptionSampleSingleScale)
      ctx.record({
        case: 'rop6-ce-option-sample', sample: sp.file, bus: sp.bus, newBgm, fxOpt, recVol, mix1, live, nativeLive,
      });
      assert.equal(sp.mix1, mix1, `mix1 = mix(NEW bgm ${newBgm}, recVol ${recVol}) = ${mix1} (@0x13e1b4)`);
      assert.equal(sp.volume, live, `patched live = mix1 (single-scale ${live}), not the strict-original double mix(FXopt ${fxOpt}, mix1 ${mix1}) = ${nativeLive} (@0x13e1e0-0x13e1f4)`);
      return { sample: sp.file, bus: sp.bus, mix1: sp.mix1, volume: sp.volume };
    },
  },
  {
    id: 'rop6-ce-mission-location',
    title: 'Game pack 6 [p6-CE]: epi 0 map 1 shows, openMode(0) shows >= 1 goal row, and the mission location EQUALS the slm DESC the case walks itself off the shipped blobs (the feed inputs are REAL)',
    layer: 'browser-live',
    tags: ['mission', 'input', 'route', 'rop6', 'game6'],
    timeoutMs: 360_000,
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
        if (state === 'quiet') break;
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
];
