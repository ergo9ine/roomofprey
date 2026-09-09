/** RoP4 (game pack 4) browser-live option-mute case: stored option bytes drive the audio host.
 *
 *  Lane-owned standalone module (run WITHOUT editing the shared registration):
 *    QA_HEADLESS_CASES=tests/headless/rop4-audio-options.mjs node scripts/qa-headless.mjs
 *  Exports `cases` exactly like tests/headless/rop4-cases.mjs does.
 *  Self-contained on purpose: only the runner-owned ./helpers.mjs
 *  poll/checkpointShot surface is shared.
 *
 *  What it proves, browser-live — the missing link from the reversal
 *  (`.analysis/rop4/spec-content/options.md`): the title flow's Option rows
 *  write record bytes `+0x01` (BGM) / `+0x02` (SFX), the profile slot
 *  (`roomofprey4.profile`, the native 0xD-record satellite) persists the
 *  11-byte row, and the boot host installs it into the audio host's mute
 *  gates before any scene plays (native `TitleFrame::LoadDataFile @0xccca4`
 *  -> `FS_Option_All_Setting @0x8cdc4` path). Assertions are on ELEMENTS,
 *  never on effect records alone:
 *  - Phase A (BGM muted, SFX live): the scene-163 entry drain plays BGM 6
 *    into `none:muted-by-option` with ZERO `audio[data-rop4="bgm"]` nodes
 *    ever created, while the op109 tail still creates live SFX nodes and
 *    the final voice plays (selective mute, not global silence).
 *  - Phase B (survives reload): both bytes muted through the host API,
 *    profile + run saved, page reloaded, Continue drives the stored run —
 *    the fresh boot re-installs the row (`optionsVia === 'profile'`) and
 *    the entry drain again creates no BGM node and no SFX node at all.
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real DOM/canvas; no VM mutation, flags, mocks, cheats,
 *  or auto-wins. Screenshots are written as artifacts, never opened.
 */

import assert from 'node:assert/strict';
import { tapFrontControl, answerEntryUntil, drainEntryToIdle } from './rop4-front.mjs';

import {
  checkpointShot,
  poll,
} from './helpers.mjs';

const PROFILE_KEY = 'roomofprey4.profile';
const RUN_KEY = 'roomofprey4.save.slot0'; // the slot-0 file the host save writes (isSaveAbleSlot @0xc84d8)
const PROFILE_FORMAT = 'roomofprey4-profile-v1';
// Native 11-byte option defaults (`FS_OptSetFirstValue @0x8e44c`).
const OPTION_DEFAULTS = [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1];

function rop4Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop4-shell');
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null,
      rop4State: d.rop4State ?? null,
      rop4Phase: d.rop4Phase ?? null,
      rop4Scene: d.rop4Scene ?? null,
      rop4AudioBgm: d.rop4AudioBgm ?? null,
      rop4AudioSfx: d.rop4AudioSfx ?? null,
      rop4AudioError: d.rop4AudioError ?? null,
      rop4SceneError: d.rop4SceneError ?? null,
      rop4SaveStored: d.rop4SaveStored ?? null,
      rop4SaveLoaded: d.rop4SaveLoaded ?? null,
      rop4SaveError: d.rop4SaveError ?? null,
      rop4Drift: d.rop4Drift ?? null,
      shell: Boolean(shell && !shell.hidden),
      controls: shell
        ? [...shell.querySelectorAll('button[data-rop4-control]')]
          .filter((b) => !b.disabled).map((b) => b.getAttribute('data-rop4-control'))
        : [],
    };
  });
}

async function clickRoP4Control(ctx, label) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  await tapFrontControl(ctx.page, label, () => ctx.page.click(sel, { timeout: 3000 }));
  ctx.record({ rop4Tap: label });
}

/** Live boot-host readings (the feed under test: stored row -> audio gates). */
function rop4OptionFeed(page) {
  return page.evaluate(() => {
    const boot = document.getElementById('rop4-shell')._rop4Boot;
    if (!boot) return { found: false };
    return {
      found: true,
      options: boot.getOptions(),
      via: boot.optionsVia,
      audio: { ...boot.audioOptions },
    };
  });
}

function rop4ElementCensus(page) {
  return page.evaluate(() => ({
    bgm: document.querySelectorAll('audio[data-rop4="bgm"]').length,
    sfx: document.querySelectorAll('audio[data-rop4="sfx"]').length,
  }));
}

/** Arm the SFX node observer BEFORE a drain (one-shots are cut in ms). */
async function armSfxObserver(page) {
  await page.evaluate(() => {
    window.__rop4SfxAdds = [];
    window.__rop4SfxSrcs = [];
    window.__rop4SfxEls = [];
    const box = document.getElementById('rop4-audio') ?? document.body;
    const take = (node) => {
      if (!(node instanceof Element)) return;
      const hits = node.matches?.('audio[data-rop4="sfx"]') === true
        ? [node]
        : [...(node.querySelectorAll?.('audio[data-rop4="sfx"]') ?? [])];
      for (const el of hits) {
        window.__rop4SfxAdds.push({ tag: el.tagName ?? '?' });
        window.__rop4SfxEls.push(el);
      }
    };
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) take(n);
        } else if (m.type === 'attributes' && m.target?.matches?.('audio[data-rop4="sfx"]') === true) {
          window.__rop4SfxSrcs.push(m.oldValue ?? null);
        }
      }
    }).observe(box, {
      childList: true, subtree: true, attributes: true,
      attributeOldValue: true, attributeFilter: ['src'],
    });
  });
}

/** Title-ready wait for a fresh ?game=4 load. */
async function waitRoP4Title(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });
  return poll(page, async () => {
    const st = await rop4Oracle(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) {
      throw new Error(`game 4 boot failed: ${st.status}`);
    }
    return st.game === '4' && st.rop4State === 'title' && st.shell
      ? { ok: true, value: st }
      : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 game 4 title' });
}

/** New-game (or Continue) drive to scene 163 idle; returns the oracle reading. */
async function driveToGame(ctx) {
  const { page } = ctx;
  return poll(page, async () => {
    const st = await rop4Oracle(page);
    if (st.rop4SceneError) {
      throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
    }
    return st.rop4Phase === 'game' && st.rop4Scene !== null
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 new game enters a scene' });
}

const rop4AudioOptions = {
  id: 'rop4-audio-options',
  title: 'Game pack 4 options: a muted BGM byte creates no audio element while SFX plays, and the mute survives save + reload + Continue',
  layer: 'browser-live',
  tags: ['audio', 'options', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    await waitRoP4Title(ctx);

    // Clean slate: sibling pack-4 cases share nothing through us.
    await page.evaluate(([pkey, rkey]) => {
      localStorage.removeItem(pkey);
      localStorage.removeItem(rkey);
    }, [PROFILE_KEY, RUN_KEY]);

    // ---- Phase A: seed the option satellite with BGM muted (SFX live) ----
    // This is the returning-user shape: the native option file already
    // holds record byte +0x01 = 0, and the boot installs it before any
    // scene plays (LoadDataFile -> All_Setting).
    const seeded = await page.evaluate(([pkey, format, defaults]) => {
      const options = [...defaults];
      options[1] = 0;
      localStorage.setItem(pkey, JSON.stringify({
        format, version: 1, options, endings: new Array(11).fill(0),
      }));
      return options;
    }, [PROFILE_KEY, PROFILE_FORMAT, OPTION_DEFAULTS]);
    assert.equal(seeded[1], 0);
    assert.equal(seeded[2], 1);
    await armSfxObserver(page);
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    await clickRoP4Control(ctx, '새 게임');
    await clickRoP4Control(ctx, '슬롯 1');
    const gamed = await driveToGame(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    // the entry's audio ops sit BEHIND its lines (each line is parked for the player, TickMovie @0x86dd0): answer them until the op109 tail's
    // byte 0 fires, and stop there (BGM 6 reaches the mute gate on the way)
    await answerEntryUntil(page, (d) => d.rop4AudioSfx === 'play:0');

    // The stored row reached the audio gates at boot (not a default guess).
    const feed = await rop4OptionFeed(page);
    assert.equal(feed.found, true, 'boot host exposes the option feed');
    assert.deepEqual(feed.options, seeded, 'the live row IS the seeded satellite row');
    assert.equal(feed.via, 'profile', 'installed from storage at boot, not defaulted');
    assert.deepEqual(feed.audio, { bgm: 0, sfx: 1 }, 'record bytes 1/2 feed the BGM/SFX gates');

    // BGM 6 plays into the mute gate: published as muted, and — on the
    // ELEMENT, not the record — no BGM node is ever created.
    const decided = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioBgm === 'none:muted-by-option'
        ? { ok: true, value: st } : { ok: false, detail: `bgm=${st.rop4AudioBgm}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 entry BGM muted by the stored option byte' });
    assert.equal(decided.rop4AudioError ?? null, null, `no audio host error (${decided.rop4AudioError ?? 'ok'})`);
    const elsA = await rop4ElementCensus(page);
    assert.equal(elsA.bgm, 0, 'a muted BGM play creates no audio element at all');
    ctx.record({ rop4MutedBgmElements: elsA });

    // Selective, not global silence: the op109 tail still fires through the
    // live SFX gate and the final voice plays on its own element.
    const sfxLive = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioSfx === 'play:0'
        ? { ok: true, value: st } : { ok: false, detail: `sfx=${st.rop4AudioSfx}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 entry SFX still live while BGM muted' });
    assert.equal(sfxLive.rop4Scene, '163');
    const heard = await page.evaluate(() => {
      const els = window.__rop4SfxEls ?? [];
      if (els.length === 0) return { found: false };
      const el = els[els.length - 1];
      return {
        found: true,
        nodes: els.length,
        error: el.error ? el.error.code : null,
        readyState: el.readyState,
        paused: el.paused,
        ended: el.ended,
        pos: el.currentTime,
        loop: el.loop,
      };
    });
    assert.equal(heard.found, true, 'a retained node exists for the final sfx voice');
    assert.ok(heard.nodes >= 5, `the drain created a node per fired effect (${heard.nodes} nodes)`);
    assert.equal(heard.error, null, 'the final sfx voice has no MediaError');
    assert.ok(heard.readyState >= 2, `sfx data arrived (readyState ${heard.readyState})`);
    assert.equal(heard.loop, false, 'SFX one-shot policy holds under the mute feed');
    assert.ok(heard.paused === false || heard.pos > 0 || heard.ended === true,
      `the final voice played (paused=${heard.paused} pos=${heard.pos} ended=${heard.ended})`);
    ctx.record({ rop4MutedBgmSfxHeard: heard });
    const statusA = decided.status;
    ctx.record({ rop4OptionsPhaseAStatus: statusA });

    // ---- Phase B: mute SFX too through the host, save, reload, Continue ----
    // the host save only writes at room idle (the VM gate refuses a parked line): answer the rest of the entry first
    await drainEntryToIdle(page);
    const saved = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      boot.setOptions([2, 0, 0, 1, 1, 1, 1, 0, 2, 1, 1]);
      return {
        options: boot.getOptions(),
        audio: { ...boot.audioOptions },
        profileOk: boot.saveOptionsProfile(),
      };
    });
    assert.deepEqual(saved.options[1], 0);
    assert.deepEqual(saved.options[2], 0);
    assert.deepEqual(saved.audio, { bgm: 0, sfx: 0 }, 'host write feeds both gates in the same call');
    assert.equal(saved.profileOk, true, 'option satellite persists through the host');
    const storedProfile = await page.evaluate(([pkey]) => localStorage.getItem(pkey), [PROFILE_KEY]);
    assert.deepEqual(JSON.parse(storedProfile).options.slice(1, 3), [0, 0], 'muted bytes are in storage, not just memory');
    await clickRoP4Control(ctx, '저장');
    const stored = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4SaveStored
        ? { ok: true, value: st } : { ok: false, detail: 'run save not yet stored' };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 run checkpoint stored' });
    assert.ok(stored.rop4SaveStored.includes('checkpoint@'), 'run checkpoint stored alongside the option satellite');
    ctx.record({ rop4OptionsSaved: { profile: [0, 0], run: stored.rop4SaveStored } });

    await page.reload({ waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'reloadForContinue' });
    await waitRoP4Title(ctx);
    const profileSurvived = await page.evaluate(([pkey]) => {
      const raw = localStorage.getItem(pkey);
      return raw ? JSON.parse(raw).options.slice(1, 3) : null;
    }, [PROFILE_KEY]);
    assert.deepEqual(profileSurvived, [0, 0], 'the option satellite survives the reload');
    await armSfxObserver(page);
    await clickRoP4Control(ctx, '터치하여 시작');
    await clickRoP4Control(ctx, '시작');
    await clickRoP4Control(ctx, '이어하기');
    await clickRoP4Control(ctx, '슬롯 1');
    const continued = await driveToGame(ctx);
    assert.equal(continued.rop4Scene, '163', 'Continue re-enters the saved scene');
    // the restored entry replays behind player-owned lines: answer them until BGM 6 has reached the (muted) gate
    await answerEntryUntil(page, (d) => d.rop4AudioBgm === 'none:muted-by-option');

    // The fresh boot re-installed the stored row and both gates hold.
    const feedB = await rop4OptionFeed(page);
    assert.equal(feedB.found, true);
    assert.deepEqual(feedB.options.slice(1, 3), [0, 0], 'the mute is still applied after save + reload + Continue');
    assert.equal(feedB.via, 'profile');
    assert.deepEqual(feedB.audio, { bgm: 0, sfx: 0 });
    const decidedB = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioBgm === 'none:muted-by-option'
        ? { ok: true, value: st } : { ok: false, detail: `bgm=${st.rop4AudioBgm}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 continued BGM still muted by the stored option byte' });
    // Muted SFX publishes nothing (only plays publish): assert absence.
    assert.equal(decidedB.rop4AudioSfx ?? null, null, 'no SFX play publishes while the SFX byte is muted');
    const elsB = await rop4ElementCensus(page);
    assert.equal(elsB.bgm, 0, 'Continue creates no BGM element under the surviving mute');
    const sfxAdds = await page.evaluate(() => (window.__rop4SfxAdds ?? []).length);
    assert.equal(sfxAdds, 0, 'Continue creates no SFX element under the surviving mute');
    assert.equal(elsB.sfx, 0);
    ctx.record({ rop4ContinuedMuteElements: { ...elsB, sfxAdds } });

    const statusB = decidedB.status;
    const driftB = decidedB.rop4Drift ?? null;
    ctx.record({ rop4OptionsPhaseBStatus: statusB, rop4OptionsPhaseBDrift: driftB });
    await checkpointShot(ctx, 'rop4-audio-options');

    // Leave no trace for sibling pack-4 cases.
    await page.evaluate(([pkey, rkey]) => {
      localStorage.removeItem(pkey);
      localStorage.removeItem(rkey);
    }, [PROFILE_KEY, RUN_KEY]);

    ctx.record({
      case: 'rop4-audio-options',
      mutedBytes: { bgm: 0, sfx: 0 },
      phaseA: { scene: '163', bgmElements: 0, sfxVoiceNodes: heard.nodes },
      phaseB: { scene: '163', bgmElements: 0, sfxAdds: 0, continued: true },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-audio', 'rop4-options'] },
      scene: '163',
    };
  },
};

export const rop4AudioOptionsCases = [rop4AudioOptions];
export const cases = rop4AudioOptionsCases;
