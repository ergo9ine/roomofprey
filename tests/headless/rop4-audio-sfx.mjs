/** RoP4 (game pack 4) browser-live SFX case: one sound effect loads and plays.
 *
 *  Lane-owned standalone module (run WITHOUT editing the shared registration):
 *    QA_HEADLESS_CASES=tests/headless/rop4-audio-sfx.mjs node scripts/qa-headless.mjs
 *  The module exports `cases` exactly like tests/headless/rop4-cases.mjs does.
 *  Self-contained on purpose: the sibling-owned rop4-cases.mjs is under active
 *  edit by the ending-walk job, so nothing is imported from it (only the
 *  runner-owned ./helpers.mjs poll/checkpointShot surface is shared).
 *
 *  What it proves, browser-live: new game enters scene 163, whose F0 entry
 *  drains op109 bytes 32, 7, 16, 20 and then the byte-0 tail through the SFX
 *  namespace (`id + 0x652`, disjoint from the BGM `id + 0x63c` space — a
 *  numeral is never evidence, only the resolved asset/track pair). The last
 *  one (byte 0 -> asset 1618 -> df1618_0, the single effect voice's survivor
 *  under the reversed last-wins overlap policy) is asserted as a heard sound,
 *  none of them an effect-record alone:
 *  - the staged URL is resolved live from the boot's own manifest map (never
 *    hardcoded) and equals the played src;
 *  - a MutationObserver armed BEFORE the new-game drain captures every
 *    created audio[data-rop4="sfx"] node (DOM membership = a live audio node,
 *    even for one-shots the drain cuts within milliseconds);
 *  - the byte-0 response is recorded live with transferred bytes;
 *  - the retained byte-0 node has no MediaError, readyState >= 2 (data
 *    arrived) and played during its lifetime: one captured media snapshot
 *    (byte-0 src, readyState >= 2, loop = false, playing/ended/advanced)
 *    taken before the `onended` release (`load()`) resets it to 0;
 *  - the BGM-6 element still plays its staged src with loop = true afterwards
 *    (the byte-0 tail fires AFTER the BGM play in the same drain, so a
 *    surviving BGM node is proof effects neither stop nor duck the music);
 *  - at most one sfx node remains in the DOM (single effect voice observable).
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real DOM/canvas; no VM mutation, flags, mocks, cheats,
 *  or auto-wins. Screenshots are written as artifacts, never opened.
 */

import assert from 'node:assert/strict';
import { tapFrontControl, answerEntryUntil } from './rop4-front.mjs';

import {
  checkpointShot,
  poll,
} from './helpers.mjs';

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
      rop4AudioBgmSrc: d.rop4AudioBgmSrc ?? null,
      rop4AudioSfx: d.rop4AudioSfx ?? null,
      rop4AudioError: d.rop4AudioError ?? null,
      rop4SceneError: d.rop4SceneError ?? null,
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

/** Shared pack-4 boot: title -> menu -> GameStart -> NewLoad -> slot 1 ->
 *  scene 163 idle. Returns the game-time oracle reading. */
async function bootRoP4ToGame(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame4', url: `${base}/?game=4&inspect=1` });
  await poll(page, async () => {
    const st = await rop4Oracle(page);
    if (typeof st.status === 'string' && st.status.startsWith('오류')) {
      throw new Error(`game 4 boot failed: ${st.status}`);
    }
    return st.game === '4' && st.rop4State === 'title' && st.shell
      ? { ok: true, value: st }
      : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop4 game 4 title' });
  // Arm the SFX node observer BEFORE the new-game drain: entry one-shots are
  // cut within milliseconds under the single-voice policy, so sampling the
  // DOM afterwards could miss them. Mutation records prove live DOM
  // membership; retained element references stay readable after removal.
  // NOTE: the player's release() strips `src` synchronously right after the
  // append, i.e. BEFORE the observer microtask runs — so `el.src` read at
  // callback time is already empty for cut voices. The staged URL is
  // therefore captured from the src-removal mutation's oldValue (the exact
  // value the live node carried), while addedNodes prove the node itself.
  // Capture-phase media listeners on the box snapshot the actual node
  // (WeakMap keyed by element) before its onended release load()s it and
  // resets readyState/currentTime — a late read races that cleanup.
  await page.evaluate(() => {
    window.__rop4SfxAdds = [];
    window.__rop4SfxSrcs = [];
    window.__rop4SfxEls = [];
    window.__rop4SfxSnap = new WeakMap();
    const box = document.getElementById('rop4-audio') ?? document.body;
    const snaps = window.__rop4SfxSnap;
    const onMedia = (event) => {
      const el = event.target;
      if (!el.matches('audio[data-rop4="sfx"]')) return;
      const held = snaps.get(el) ?? { ok: null, error: null };
      if (event.type === 'error') {
        held.error = { type: event.type, src: el.src, code: el.error?.code ?? null, readyState: el.readyState };
      } else if (!held.ok && el.src && el.readyState >= 2 && el.loop === false
        && (event.type === 'playing' || event.type === 'ended' || el.currentTime > 0)) {
        held.ok = { type: event.type, src: el.src, readyState: el.readyState, loop: el.loop, currentTime: el.currentTime, duration: el.duration };
      }
      snaps.set(el, held);
    };
    for (const type of ['playing', 'timeupdate', 'ended', 'error']) box.addEventListener(type, onMedia, true);
    const take = (node) => {
      if (!(node instanceof Element)) return;
      const hits = node.matches?.('audio[data-rop4="sfx"]') === true
        ? [node]
        : [...(node.querySelectorAll?.('audio[data-rop4="sfx"]') ?? [])];
      for (const el of hits) {
        window.__rop4SfxAdds.push({ tag: el.tagName ?? '?', sfx: el.getAttribute('data-rop4') ?? null, t: Date.now() });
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
  await clickRoP4Control(ctx, '터치하여 시작');
  await clickRoP4Control(ctx, '시작');
  await clickRoP4Control(ctx, '새 게임');
  await clickRoP4Control(ctx, '슬롯 1');
  return poll(page, async () => {
    const st = await rop4Oracle(page);
    if (st.rop4SceneError) {
      throw new Error(`game 4 scene boot failed: ${st.rop4SceneError}`);
    }
    return st.rop4Phase === 'game' && st.rop4Scene !== null
      ? { ok: true, value: st } : { ok: false, detail: `phase=${st.rop4Phase} scene=${st.rop4Scene}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'rop4 new game enters a scene' });
}

/**
 * A sound effect loads AND plays browser-live: scene-163 entry drains op109
 * bytes 32/7/16/20 plus the byte-0 tail; byte 0 (asset 1618, df1618_0) owns
 * the single effect voice last, and the BGM-6 element plays on through it.
 */
const rop4AudioSfx = {
  id: 'rop4-audio-sfx',
  title: 'Game pack 4 audio: scene-163 entry SFX byte 0 loads and plays through a live audio node while BGM 6 plays on',
  layer: 'browser-live',
  tags: ['audio', 'sfx', 'rop4', 'game4'],
  run: async (ctx) => {
    const { page } = ctx;
    // Network proof via the browser's own responses: the page's Resource Timing buffer (250 entries) overflows once the native frames load their
    // art, so the staged audio responses are recorded here as they arrive
    const audioResponses = [];
    page.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/assets4/audio/')) return;
      let bytes = 0;
      try { bytes = (await res.body()).length; } catch { bytes = 0; }
      audioResponses.push({ url, status: res.status(), bytes });
    });
    const gamed = await bootRoP4ToGame(ctx);
    assert.equal(gamed.rop4Scene, '163', 'browser-local boot takes the default F0 arm (scene 163)');
    // the entry's audio ops sit BEHIND its lines (the funnel parks each line for the player, TickMovie @0x86dd0): answer them until the
    // op109 tail's byte 0 fires with BGM 6 playing, and stop there - the next tap would run the following ops
    await answerEntryUntil(ctx.page, (d) => d.rop4AudioBgm === 'play:6' && d.rop4AudioSfx === 'play:0');

    // (1) The host resolved the entry drain through the disjoint namespaces:
    // BGM play 6 (base 0x63c) and the op109 tail ending on sfx byte 0
    // (base 0x652) — never a bare numeral.
    const decided = await poll(page, async () => {
      const st = await rop4Oracle(page);
      return st.rop4AudioBgm === 'play:6' && st.rop4AudioSfx === 'play:0'
        ? { ok: true, value: st } : { ok: false, detail: `bgm=${st.rop4AudioBgm} sfx=${st.rop4AudioSfx}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 entry audio resolves to BGM play 6 + SFX byte 0' });
    assert.equal(decided.rop4AudioError ?? null, null, `no audio host error (${decided.rop4AudioError ?? 'ok'})`);

    // (2) Live namespace resolution from the boot's own track table: every
    // entry byte lands on its SFX asset (0x652 + byte, record df<asset>_0),
    // and BGM 6 lands on asset 1602 — shared numerals, separate spaces.
    const want = await page.evaluate(() => {
      const boot = document.getElementById('rop4-shell')._rop4Boot;
      const sfx = [32, 7, 16, 20, 0].map((byte) => {
        const track = boot.audioTracks.find((t) => t.kind === 'sfx' && t.index === byte);
        return {
          byte, assetId: track.assetId, record: track.record, src: boot.audioSrc(track),
        };
      });
      const bgmTrack = boot.audioTracks.find((t) => t.kind === 'bgm' && t.index === 6);
      return {
        sfx,
        bgm: { assetId: bgmTrack.assetId, record: bgmTrack.record, src: boot.audioSrc(bgmTrack) },
      };
    });
    for (const s of want.sfx) {
      assert.equal(s.assetId, 0x652 + s.byte, `sfx byte ${s.byte} resolves through the SFX base 0x652, not the BGM base`);
      assert.equal(s.record, `df${s.assetId}_0`, `sfx byte ${s.byte} is asset ${s.assetId}`);
      assert.ok(typeof s.src === 'string' && s.src.includes('/assets4/audio/'), `sfx byte ${s.byte} has a staged servable URL`);
    }
    assert.equal(want.bgm.assetId, 1602, 'bgm 6 is asset 1602 (base 0x63c namespace)');
    assert.equal(want.bgm.record, 'df1602_0', 'bgm 6 is df1602_0');
    assert.equal(decided.rop4AudioBgmSrc, want.bgm.src, 'the played BGM src is the staged manifest URL');
    const byte0 = want.sfx.find((s) => s.byte === 0);

    // (3) The observer armed before the drain captured live sfx nodes AND the
    // exact staged URL each carried (src-removal oldValues — the player
    // strips src synchronously when the single voice cuts its predecessor,
    // so late reads would see only the survivor). Every entry byte's staged
    // URL sat on a live audio node: created, not merely recorded.
    const sfxSrcs = want.sfx.map((s) => s.src);
    const seen = await poll(page, async () => page.evaluate((srcs) => {
      const adds = window.__rop4SfxAdds ?? [];
      const carried = window.__rop4SfxSrcs ?? [];
      const onNode = (s) => carried.some((c) => String(c).endsWith(s))
        || (window.__rop4SfxEls ?? []).some((el) => String(el.src ?? '').endsWith(s));
      const missing = srcs.filter((s) => !onNode(s));
      return missing.length === 0
        ? { ok: true, value: { nodes: adds.length, carried: carried.length } }
        : { ok: false, detail: `staged SFX URLs never on a live node: ${JSON.stringify(missing)} (nodes ${adds.length}, carried ${carried.length})` };
    }, sfxSrcs), { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 entry SFX staged URLs carried by live nodes' });
    ctx.record({ rop4SfxNodes: seen });

    // (4) Network proof for the proven track: the byte-0 URL transferred
    // bytes (it owns the voice last, so its fetch always completes).
    const net = await poll(page, async () => {
      const entries = audioResponses.filter((e) => e.url.endsWith(byte0.src));
      const withBytes = entries.filter((e) => (e.status === 200 || e.status === 206) && e.bytes > 0);
      return withBytes.length >= 1
        ? { ok: true, value: { count: entries.length, withBytes: withBytes.length } }
        : { ok: false, detail: `sfx-0 responses: ${JSON.stringify(entries.slice(0, 4))} of ${audioResponses.length} audio responses` };
    }, { timeoutMs: 30000, intervalMs: 200, describe: 'rop4 SFX byte-0 request carries bytes' });
    ctx.record({ rop4SfxRequests: net });

    // (5) The byte-0 voice itself: the LAST retained node (effect order
    // makes the tail own the voice last), judged by the single WeakMap
    // snapshot captured on that actual node before the player's
    // `onended` release load()s it and resets readyState/currentTime to
    // 0 — a late read races that cleanup. The bounded poll waits for
    // that snapshot (or a captured error, failed on below); no snapshot
    // means no real playback. Late state is recorded with it.
    const heard = await poll(page, async () => {
      const r = await page.evaluate(() => {
        const els = window.__rop4SfxEls ?? [];
        if (els.length === 0) return { found: false, nodes: 0 };
        const el = els[els.length - 1];
        const held = window.__rop4SfxSnap?.get(el) ?? null;
        return {
          found: true,
          nodes: els.length,
          error: el.error ? el.error.code : null,
          readyState: el.readyState,
          paused: el.paused,
          ended: el.ended,
          pos: el.currentTime,
          dur: el.duration,
          loop: el.loop,
          snap: held?.ok ?? null,
          snapError: held?.error ?? null,
        };
      });
      if (r.found && (r.snap || r.snapError)) return { ok: true, value: r };
      return { ok: false, detail: `last-node snapshot pending (found=${r.found} nodes=${r.nodes} snap=${r.snap?.type ?? 'none'}; late ready=${r.readyState ?? '?'} paused=${r.paused ?? '?'} pos=${r.pos ?? '?'})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop4 SFX byte-0 last-node playback snapshot' });
    assert.equal(heard.found, true, 'a retained node exists for the byte-0 sfx voice');
    assert.ok(heard.nodes >= 5, `the drain created a node per fired effect (${heard.nodes} nodes for the 5 entry bytes)`);
    assert.equal(heard.snapError, null, `the last node has no media error during playback (${JSON.stringify(heard.snapError)})`);
    assert.equal(heard.error, null, `the last node has no MediaError on the late read (code ${heard.error ?? 'none'})`);
    assert.ok(heard.snap, `the last node captured a ready playing snapshot during its lifetime (late readyState=${heard.readyState} paused=${heard.paused} pos=${heard.pos} ended=${heard.ended})`);
    assert.ok(heard.snap.src.endsWith(byte0.src), `the captured snapshot is on the byte-0 node (src ${heard.snap.src})`);
    assert.ok(heard.snap.readyState >= 2, `sfx data arrived during playback (snapshot readyState ${heard.snap.readyState}, late read ${heard.readyState} after release)`);
    assert.equal(heard.snap.loop, false, 'reversed SFX one-shot policy: the effect arm always passes loop = 0 (mov r2,#0 @0xc9644), in the snapshot event');
    assert.ok(heard.snap.type === 'playing' || heard.snap.type === 'ended' || heard.snap.currentTime > 0,
      `the snapshot event shows real playback (type=${heard.snap.type} currentTime=${heard.snap.currentTime})`);
    assert.equal(heard.loop, false, 'reversed SFX one-shot policy: the effect arm always passes loop = 0 (mov r2,#0 @0xc9644)');
    ctx.record({ rop4SfxHeard: heard });

    // (6) No SFX↔BGM interaction: the byte-0 tail fires AFTER the BGM play
    // in the same entry drain (effect-log order), yet exactly one BGM node
    // holds the staged BGM-6 src with loop = true and keeps playing — the
    // effect arm carries no BGM stop (no SM_StopBgmSound on that path).
    const order = await page.evaluate(() => {
      const fx = document.getElementById('rop4-shell')._rop4Boot.session.effects;
      let lastBgmPlay = -1;
      let lastSound = -1;
      fx.forEach((e, i) => {
        if (e?.type === 'bgm' && e?.bgmId === 6) lastBgmPlay = i;
        if (e?.type === 'sound') lastSound = i;
      });
      return { lastBgmPlay, lastSound, total: fx.length };
    });
    assert.ok(order.lastSound > order.lastBgmPlay,
      `the final SFX fires after the BGM-6 play in the drain (bgm@${order.lastBgmPlay} sfx@${order.lastSound})`);
    const music = await page.evaluate(() => {
      const els = [...document.querySelectorAll('audio[data-rop4="bgm"]')];
      if (els.length !== 1) return { count: els.length };
      const el = els[0];
      return {
        count: 1,
        src: String(el.src ?? ''),
        error: el.error ? el.error.code : null,
        readyState: el.readyState,
        paused: el.paused,
        pos: el.currentTime,
        loop: el.loop,
      };
    });
    assert.equal(music.count, 1, 'exactly one BGM node survives the SFX tail');
    assert.ok(String(music.src).endsWith(want.bgm.src), 'the surviving BGM node still holds the staged BGM-6 URL after 5 SFX fired');
    assert.equal(music.error, null, 'the BGM node has no MediaError after the SFX tail');
    assert.equal(music.loop, true, 'the BGM node still carries the reversed loop flag');
    assert.ok(music.paused === false || music.pos > 0,
      `the music plays on through the effects (paused=${music.paused} pos=${music.pos})`);
    ctx.record({ rop4SfxBgmOrder: order });

    // (7) Single-voice observable: the drain fired 5 SFX through one voice,
    // so at most one sfx node remains in the DOM (predecessors released on
    // each stop-then-play, the survivor removed on ended).
    const voices = await page.evaluate(() => ({
      live: document.querySelectorAll('audio[data-rop4="sfx"]').length,
      created: (window.__rop4SfxAdds ?? []).length,
    }));
    assert.ok(voices.live <= 1, `one effect voice: ${voices.live} live sfx nodes after a 5-SFX drain (${voices.created} created)`);
    ctx.record({ rop4SfxVoices: voices });
    await checkpointShot(ctx, 'rop4-audio-sfx');

    ctx.record({
      case: 'rop4-audio-sfx',
      byte: 0,
      asset: byte0.assetId,
      record: byte0.record,
      requests: net.count,
      readyState: heard.readyState,
      snapshot: heard.snap,
      bgmSurvives: true,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop4-audio', 'rop4-sfx'] },
      scene: '163',
    };
  },
};

export const rop4AudioSfxCases = [rop4AudioSfx];
export const cases = rop4AudioSfxCases;
