// Audit #11 regression: choosing a soundtrack (or restoring the title BGM)
// must keep the configured BGM option volume instead of falling back to the
// fixed 0.40 milestone gain. Drives the real title hosts (reducer + shell
// executor) against HTML-audio-shaped stub elements.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROP5_TITLE_BGM_ID,
  rop5MixVol,
  rop5UiSoundFromTable,
} from '../../../src/packs/rop5/core/audio.js';
import { createRoP5PatchPolicy } from '../../../src/packs/rop5/core/patches/policy.js';
import { getRoP5SoundFileName, parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5TitleHosts } from '../../../src/packs/rop5/host/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);
const tick = () => new Promise((resolve) => setImmediate(resolve));

// HTML-audio-shaped stub: the title executor assigns src/loop/volume/muted
// and calls play()/pause(); play() resolves like a real element promise.
function stubAudioElements() {
  const els = [];
  const createAudioElement = () => {
    const el = {
      src: '',
      loop: false,
      volume: 1,
      muted: false,
      paused: true,
      currentTime: 0,
      onended: null,
      onerror: null,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; },
    };
    els.push(el);
    return el;
  };
  return { els, createAudioElement };
}

async function titleHosts(opts = {}) {
  const tables = loadTables();
  const { els, createAudioElement } = stubAudioElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson,
    fetchBytes,
    manifest: await fetchJson('manifest.json'),
    tables,
    surface: { width: 960, height: 640 },
    createDrawable: async ({ w, h }) => ({ stub: 'drawable', w, h }),
    createAudioElement,
    ...opts,
  });
  return { hosts, els, tables };
}

const srcOf = (tables, id) => `assets5/audio/${getRoP5SoundFileName(tables, id)}`;

test('#11 deferred title BGM unlocks at the configured bg volume (0/10/40/100)', async () => {
  const { hosts, els, tables } = await titleHosts();
  try {
    const titleSrc = srcOf(tables, ROP5_TITLE_BGM_ID);
    assert.equal(hosts.audio.snapshot().opt.bg, 40, 'proven option default');

    // Pre-gesture: play defers in the reducer; the eagerly created element
    // already carries the configured gain, not anything else.
    const started = hosts.audio.playBgmBySheetId(ROP5_TITLE_BGM_ID);
    assert.equal(started.state, 'deferred');
    assert.equal(els.length, 1);
    const bgmEl = els[0];
    assert.equal(bgmEl.src, titleSrc);
    assert.equal(bgmEl.loop, true, 'title BGM loops infinitely');
    assert.equal(bgmEl.volume, 0.4, 'default opt 40 -> 0.40 while deferred');

    // Changing the option while deferred re-derives the element gain from
    // the reducer lane (event vol 100 x opt).
    for (const [opt, gain] of [[0, 0], [10, 0.1], [100, 1], [10, 0.1]]) {
      hosts.audio.setOption('bg', opt);
      assert.equal(hosts.audio.snapshot().opt.bg, opt);
      assert.equal(bgmEl.volume, gain, `deferred element gain at opt=${opt}`);
      assert.equal(hosts.audio.bgmState().state, 'deferred');
    }

    // First gesture unlocks the deferred play at the CURRENT configured gain.
    hosts.audio.firstGesture();
    await tick();
    assert.equal(hosts.audio.bgmState().state, 'playing');
    assert.equal(bgmEl.src, titleSrc);
    assert.equal(bgmEl.loop, true);
    assert.equal(bgmEl.volume, 0.1, 'unlocked at opt=10, not the 0.40 milestone');
    assert.equal(hosts.audio.snapshot().ch[0].vol, 100);
    assert.equal(hosts.audio.snapshot().ch[0].loop, -1);
  } finally {
    hosts.dispose?.();
  }
});

test('#11 soundtrack select and title restore keep the configured bg volume', async () => {
  const { hosts, els, tables } = await titleHosts();
  try {
    const OTHER_ID = 2;
    hosts.audio.playBgmBySheetId(ROP5_TITLE_BGM_ID);
    hosts.audio.firstGesture();
    await tick();
    const bgmEl = els[0];
    assert.equal(bgmEl.src, srcOf(tables, ROP5_TITLE_BGM_ID));

    // opt=10 (the audit T6 case): optVol syncs the live element, and a
    // soundtrack pick must keep 0.10 instead of jumping to 0.40.
    hosts.audio.setOption('bg', 10);
    assert.equal(bgmEl.volume, 0.1);
    const picked = hosts.audio.playBgmBySheetId(OTHER_ID);
    await tick();
    assert.equal(picked.file, getRoP5SoundFileName(tables, OTHER_ID));
    assert.equal(bgmEl.src, srcOf(tables, OTHER_ID));
    assert.equal(bgmEl.loop, true);
    assert.equal(bgmEl.volume, 0.1, 'soundtrack pick at opt=10 keeps 0.10');
    assert.equal(hosts.audio.snapshot().opt.bg, 10, 'pick does not rewrite the option');

    // opt=0: muted-by-volume on both a new pick and the title restore.
    hosts.audio.setOption('bg', 0);
    assert.equal(bgmEl.volume, 0);
    hosts.audio.playBgmBySheetId(ROP5_TITLE_BGM_ID);
    assert.equal(bgmEl.src, srcOf(tables, ROP5_TITLE_BGM_ID));
    assert.equal(bgmEl.volume, 0, 'title restore at opt=0 stays silent');

    // Default 40 and full 100 across another pick / title restore round-trip.
    hosts.audio.setOption('bg', 40);
    hosts.audio.playBgmBySheetId(OTHER_ID);
    assert.equal(bgmEl.src, srcOf(tables, OTHER_ID));
    assert.equal(bgmEl.volume, 0.4);

    hosts.audio.setOption('bg', 100);
    hosts.audio.playBgmBySheetId(ROP5_TITLE_BGM_ID);
    assert.equal(bgmEl.src, srcOf(tables, ROP5_TITLE_BGM_ID));
    assert.equal(bgmEl.loop, true);
    assert.equal(bgmEl.volume, 1, 'title restore at opt=100 is full gain');

    // The BGM element is reused across picks/restores (no leaked elements).
    assert.equal(els.length, 1);
  } finally {
    hosts.dispose?.();
  }
});

test('#11 B21 duck clearing and separate UI-effect gain are preserved', async () => {
  const fired = [];
  const patched = createRoP5PatchPolicy('patched', null, {
    onPatchFired: (e) => fired.push(e),
  });
  const { hosts, els, tables } = await titleHosts({ patchPolicy: patched });
  try {
    hosts.audio.firstGesture();
    hosts.audio.setOption('bg', 10);

    // Script BGM at event vol 40 -> element 40 x opt10 = 0.04.
    hosts.audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: ROP5_TITLE_BGM_ID, vol: 40, loop: -1 });
    await tick();
    const bgmEl = els[0];
    assert.equal(bgmEl.volume, 0.04);

    // Voice ducks the BGM lane to 70% of 40 (=28); element follows the mix.
    hosts.audio.playAudioEvent({ k: 'play', bus: 2, ch: 0, id: 38, vol: 100, loop: 1 });
    assert.equal(hosts.audio.snapshot().ducked, true);
    assert.equal(bgmEl.volume, rop5MixVol(28, 10) / 100);

    // Replacing the BGM mid-duck (soundtrack pick): B21 clears the stale
    // duck latch in the reducer, and the new track sounds at full
    // configured gain (100 x opt10), not ducked and not the 0.40 milestone.
    hosts.audio.playBgmBySheetId(2);
    await tick();
    assert.equal(hosts.audio.snapshot().ducked, false);
    assert.equal(bgmEl.src, srcOf(tables, 2));
    assert.equal(bgmEl.volume, 0.1);

    // Voice end must not restore the stale pre-duck volume (40 -> 0.04).
    hosts.audio.reportEnded(2, 0);
    assert.equal(hosts.audio.snapshot().ch[0].vol, 100);
    assert.equal(bgmEl.volume, 0.1, 'no stale duck restore after BGM replace');
    assert.ok(fired.some((e) => e.id === 'ROP5-B21'), 'B21 patch fired on the replace');

    // UI effects ride the separate FX lane: bg opt=10 must not pull the
    // UI click gain down, and playing it must not disturb the BGM element.
    const uiCount = els.length;
    const played = hosts.audio.playUiSound(99);
    const rawUi = rop5UiSoundFromTable(tables, 99);
    assert.equal(played.file, getRoP5SoundFileName(tables, rawUi.id));
    const fxEl = els[uiCount];
    assert.ok(fxEl, 'UI effect element created');
    assert.equal(fxEl.volume, rop5MixVol(rawUi.vol, hosts.audio.snapshot().opt.eff) / 100);
    assert.equal(bgmEl.volume, 0.1);
    assert.equal(hosts.audio.snapshot().opt.bg, 10);
  } finally {
    hosts.dispose?.();
  }
});
