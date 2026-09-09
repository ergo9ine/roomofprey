/** Actual Pack1 owner + boot/menu wiring, controlled media API only.
 * APK AudioBridge: init maxStreams=8; requestSound coalesces pending load;
 * playSound priority=1/new streamId; applySoundVolume visits latest id.
 * Native MainFrame_Initialize 0x4e45c -> SM_soundMgrInit 0x5c860 ->
 * LoadEffectSound 0x5c790 loads ids 0..10 before title interaction.
 * No physical audio/decoder timing equivalence is claimed here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n);
function actual(name) {
  const found = nodes.filter(n => n?.id?.name === name ||
    n?.declarations?.some(d => d.id?.name === name));
  assert.equal(found.length, 1, `exact actual declaration ${name}`);
  return source.slice(found[0].start, found[0].end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'installFirstGestureHooks', 'createAudioOwner', 'sfxEntry',
  'preloadNativeEffectSounds', 'previewMenuSound', 'playEffectSound',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

function fixture({ pack = 1, readyState = 0, pendingPlay = false } = {}) {
  const players = [], plays = [], notices = [], rejections = [];
  const audioByName = new Map(Array.from({ length: 11 }, (_, i) => [
    `snd/_S_EFF_${String(i).padStart(2, '0')}.ogg`, { src: `eff-${i}.ogg` },
  ]));
  const context = vm.createContext({
    GAME_PACK: { id: pack }, manifest: { audioByName }, muted: false,
    sfxEnabled: true, noticeSeq: 0, gate: { isCurrent: () => true },
    notify: message => notices.push(message),
    Audio: function Audio(src) {
      const el = {
        src, readyState, currentTime: 0, volume: 1, pauses: 0, loads: 0,
        removed: false, onended: null, onerror: null, oncanplaythrough: null,
        play() {
          plays.push(el);
          return pendingPlay ? new Promise((resolve, reject) => rejections.push({ resolve, reject })) : Promise.resolve();
        },
        pause() { el.pauses++; },
        load() { el.loads++; },
        removeAttribute() { el.removed = true; el.src = ''; },
      };
      players.push(el);
      return el;
    },
  });
  vm.runInContext(definitions + '\n' + actual('audioOwner'), context);
  const owner = vm.runInContext('audioOwner', context);
  return {
    context, owner, players, plays, notices, rejections,
    ready(el) { el.readyState = 4; el.oncanplaythrough(); },
    run(code) { return vm.runInContext(code, context); },
  };
}

test('actual Pack1 preload helper starts all 11 sample loads without playing', () => {
  const f = fixture();
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.players.length, 11);
  assert.equal(f.plays.length, 0);
  assert.equal(f.owner.snapshot().liveSfx, 0);
  for (const [i, el] of f.players.entries()) {
    assert.equal(el.src, `eff-${i}.ogg`);
    assert.equal(el.preload, 'auto');
    assert.equal(el.loads, 1);
  }
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.players.length, 11, 'duplicate preload does not recreate sample handles');
});

test('actual boot starts sample loading after manifest and before later asset stages', async () => {
  const f = fixture();
  const marker = new Error('stop fixture after audio bootstrap');
  const seen = [];
  Object.assign(f.context, {
    request: 0, startBtn: { disabled: false }, gate: { issue: () => 1, isCurrent: () => true },
    fetchJson: async () => ({}), isFontData: () => true,
    location: { href: 'https://example.invalid/game/' }, siteBaseFromUrl: () => '/',
    loadManifest: () => { seen.push('manifest'); return f.context.manifest; },
    loadSprites: () => { seen.push(f.players.length); throw marker; },
    reportError: error => { assert.equal(error, marker); },
  });
  f.run(actual('boot'));
  await f.run('boot()');
  assert.deepEqual(seen, ['manifest', 11]);
  assert.equal(f.plays.length, 0);
});

test('three requests before readiness collapse to one play on readiness', () => {
  const f = fixture();
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending-load');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'coalesced-loading');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'coalesced-loading');
  assert.equal(f.players.length, 1);
  assert.equal(f.plays.length, 0);
  f.ready(f.players[0]);
  assert.equal(f.plays.length, 1);
  assert.equal(f.players[0].removed, true, 'non-playing loader released');
  assert.equal(f.owner.snapshot().liveSfx, 1);
  f.ready(f.players[0]);
  assert.equal(f.plays.length, 1, 'duplicate readiness event inert');
});

test('loaded same sample creates independent streams even while play promises are pending', async () => {
  const f = fixture({ readyState: 4, pendingPlay: true });
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  f.plays[0].currentTime = 1.25;
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  assert.equal(f.plays.length, 2);
  assert.notEqual(f.plays[0], f.plays[1]);
  assert.equal(f.plays[0].currentTime, 1.25);
  assert.equal(f.plays[0].pauses, 0);
  assert.equal(f.owner.snapshot().liveSfx, 2);
  f.rejections[0].resolve(); f.rejections[1].resolve(); await flush();
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  assert.equal(f.plays.length, 3, 'resolved play promise does not change stream allocation');
});

test('actual menu and effect request paths share sample readiness but not stream playback', () => {
  const f = fixture({ readyState: 4 });
  f.run('preloadNativeEffectSounds(); previewMenuSound(); playEffectSound(4, 1);');
  assert.equal(f.plays.length, 2);
  assert.equal(f.plays[0].src, 'eff-4.ogg');
  assert.equal(f.plays[1].src, 'eff-4.ogg');
  assert.notEqual(f.plays[0], f.plays[1]);
});

test('ninth equal-priority stream evicts oldest across same and different samples', () => {
  const f = fixture({ readyState: 4 });
  for (let i = 0; i < 8; i++) f.owner.playSfx(`eff-${i % 2}.ogg`);
  assert.equal(f.owner.snapshot().liveSfx, 8);
  assert.ok(f.plays.every(el => !el.removed));
  assert.equal(f.owner.playSfx('eff-0.ogg'), 'pending-evicted');
  assert.equal(f.owner.snapshot().liveSfx, 8);
  assert.equal(f.plays[0].removed, true);
  assert.ok(f.plays.slice(1).every(el => !el.removed));
});

test('old stream ended/error never deletes or seeks its same-sample sibling', async () => {
  const f = fixture({ readyState: 4 });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  await flush();
  f.plays[0].onended(); f.plays[0].onerror();
  assert.equal(f.owner.snapshot().liveSfx, 1);
  assert.equal(f.plays[1].removed, false);
  assert.equal(f.notices.length, 0);
});

// Approved ROP1-B60 (S16-R3-01): the APK updates only each sample's latest
// stream; the port applies the new gain to every live effect.
test('global volume reaches every overlapping stream per sample', () => {
  const f = fixture({ readyState: 4 });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-3.ogg');
  f.owner.setVolume(0);
  assert.deepEqual(f.plays.map(el => el.volume), [0, 0, 0], 'older same-sample overlap is silenced too');
  f.plays[1].onended();
  f.owner.setVolume(5);
  assert.deepEqual(f.plays.map(el => el.volume), [1, 0, 1], 'ended newest does not restore old stream ownership');
});

for (const reset of ['mute', 'session']) {
  test(`${reset} cancels pending intent; later sample readiness never replays old intent`, () => {
    const f = fixture();
    f.owner.playSfx('eff-4.ogg');
    const loader = f.players[0];
    if (reset === 'mute') f.owner.setMuted(true); else f.owner.resetSession();
    assert.equal(loader.removed, reset === 'mute', 'session keeps the global in-flight sample bank');
    f.ready(loader); loader.onerror();
    assert.equal(f.plays.length, 0);
    assert.equal(f.notices.length, 0);
    if (reset === 'mute') f.owner.setMuted(false);
    const outcome = f.owner.playSfx('eff-4.ogg');
    assert.equal(f.players.length, 2);
    if (reset === 'mute') {
      assert.equal(outcome, 'pending-load', 'mute released its loading sample');
      assert.equal(f.plays.length, 0);
    } else {
      assert.equal(outcome, 'pending', 'session-retained sample is already ready');
      assert.equal(f.plays.length, 1, 'only the new explicit request starts a stream');
    }
  });
  test(`${reset} releases every overlapping stream; late rejection stays silent`, async () => {
    const f = fixture({ readyState: 4, pendingPlay: true });
    f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
    if (reset === 'mute') f.owner.setMuted(true); else f.owner.resetSession();
    assert.equal(f.owner.snapshot().liveSfx, 0);
    assert.ok(f.plays.every(el => el.removed));
    for (const p of f.rejections) p.reject(new Error('late failure'));
    await flush();
    assert.equal(f.notices.length, 0);
  });
}

test('load failure and late playback rejection preserve notice freshness', async () => {
  const f = fixture({ pendingPlay: true });
  f.owner.playSfx('eff-4.ogg');
  f.context.noticeSeq++;
  f.players[0].onerror();
  assert.equal(f.notices.length, 0);
  f.owner.playSfx('eff-3.ogg'); f.ready(f.players[1]);
  f.context.noticeSeq++;
  f.rejections[0].reject(new Error('network'));
  await flush();
  assert.equal(f.notices.length, 0);
});

test('loader error settles once and a later ready callback never plays failed data', () => {
  const f = fixture();
  f.owner.playSfx('eff-4.ogg');
  const loader = f.players[0];
  loader.onerror(); loader.onerror(); f.ready(loader);
  assert.equal(f.notices.length, 1);
  assert.equal(f.plays.length, 0);
  assert.equal(loader.removed, true);
});

test('muted owner neither preloads nor creates streams', () => {
  const f = fixture();
  f.owner.setMuted(true);
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'muted');
  assert.equal(f.players.length, 0);
});

test('play rejection plus error notifies once and leaves same-sample sibling live', async () => {
  const f = fixture({ readyState: 4, pendingPlay: true });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  f.rejections[0].reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
  await flush();
  f.plays[0].onerror();
  assert.equal(f.notices.length, 1);
  assert.equal(f.owner.snapshot().liveSfx, 1);
  assert.equal(f.plays[1].removed, false);
});

test('BGM pause/stop do not stop streams and SFX never replaces BGM', async () => {
  const f = fixture({ readyState: 4 });
  f.owner.startBgm('bgm:1', 'bgm.ogg'); await flush();
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  assert.equal(f.owner.snapshot().bgmKey, 'bgm:1');
  f.owner.pauseBgm(); f.owner.stopBgm();
  assert.equal(f.owner.snapshot().liveSfx, 2);
  assert.ok(f.plays.slice(1).every(el => !el.removed));
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`actual Pack${pack} owner retains legacy keyed playback without preload`, () => {
    const f = fixture({ pack });
    f.run('preloadNativeEffectSounds()');
    assert.equal(f.players.length, 0);
    assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
    f.plays[0].currentTime = 1;
    assert.equal(f.owner.playSfx('eff-4.ogg'), 'retriggered');
    assert.equal(f.players.length, 1);
    assert.equal(f.plays[0].currentTime, 0);
  });
}
