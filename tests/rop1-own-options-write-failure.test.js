import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createOptionsMenu, optionsKey, optionsTouch } from '../src/ui/native-secondary-menu.js';
import { createProfile, storeProfile, PROFILE_KEY } from '../src/storage/profile.js';

function fixture({ packId = 1, phase = 'nogame', fail = true } = {}) {
  const data = new Map();
  let writes = 0;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0], endings: [1, 0, 128], didAgreeSmsCnt: 1 }));
  const original = storage.getItem(PROFILE_KEY);
  const live = createProfile({ options: [...saved.options], endings: [0, 2, 0] });
  const events = [];
  const c = hostContext(['sanitizeOptionValues', 'applyOptionsLive', 'setGameFps', 'unionEndingBytes', 'commitOptionsTransaction',
    'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit'], {
    GAME_PACK: { id: packId }, profile: saved, localStorage: storage, storeProfile,
    session: { getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: value => { c.volume = value; } },
    setBgmEnabled: on => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: phase === 'nogame' ? 'title' : 'game', muted: false,
    secondary: { kind: 'options', phase, returnTo: { type: phase === 'nogame' ? 'title-main' : 'overview' },
      leaf: createOptionsMenu({ options: saved.options, endings: [0, 0, 32], phase, selectedRow: 3 }) },
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    openSecondary: () => events.push('reopen-quit'),
    nativeMenu: { isOpen: () => phase === 'ingame' }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => events.push('menu-paint'),
    requestTitlePaint: () => events.push('title-paint'), unlockAudio: () => events.push('title-bgm'),
    notify: message => events.push(message), previewMenuSound() {}, stopBgmPlayback() {},
  });
  storage.setItem = (key, value) => { writes++; if (fail) throw Error('quota'); data.set(key, value); };
  return { c, live, events, original, storage, data, get writes() { return writes; },
    recover() { fail = false; },
    dispatch(result) { c.secondary.leaf = result.state; c.runSecondaryEffect(result.effect); },
  };
}

// OptionMenu_SetValue 0x5af64 stores before applying; 0x5af84..0x5af94
// selects the live speed. OptionMenu_SaveFile 0x5b140..0x5b148 ignores
// UM_FileWrite's result. These native RAM effects must survive failure.
test('ROP1-B10: failed profile writes keep every selected live setting, VM profile and ending/consent bytes', () => {
  for (const phase of ['nogame', 'ingame']) {
    const h = fixture({ phase });
    const values = [0, 1, 1, 4, 1];
    assert.equal(h.c.commitOptionsTransaction(values, [0, 0, 32]).ok, false);
    assert.deepEqual(Array.from(h.c.profile.options), values);
    assert.deepEqual(Array.from(h.live.options), values);
    assert.deepEqual(Array.from(h.c.profile.endings), [1, 2, 160]);
    assert.equal(h.c.profile.didAgreeSmsCnt, 1);
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original, 'old persistent bytes survive failed setItem');
    assert.equal(h.c.volume, 0); assert.equal(h.c.bgmEnabled, false); assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 45); assert.equal(h.c.textRevealMode, 'word');
    assert.equal(h.c.lastTick, phase === 'nogame' ? 12345 : 0, 'native title/options cadence stays independent');
    assert.deepEqual(h.events, [], 'no per-change failure notice');
  }
});

// OptionMenu_KeyPressed 0x5b31c..0x5b348 always leaves on OK/CLR:
// title returns through MenuFrame; in-game through GMenuFrame. ROP1-B10
// adds exactly one existing save-failure presentation after that return,
// and Approved ROP1-B104 (S15-01, round 9) restores entry `before` values
// on the CLR key only. S24-V01: the cancel-icon touch runs the same
// key -16 path (0x4dc94) and keeps the edited values like OK.
test('ROP1-B10: OK, CLR and cancel touch leave normally after failures and notify once after close', () => {
  for (const phase of ['nogame', 'ingame']) for (const exit of ['ok', 'clr', 'touch']) {
    const h = fixture({ phase });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4)); // speed3 ->4, including failed per-key save
    assert.equal(h.c.gameTickMs, 45);
    assert.deepEqual(Array.from(h.c.profile.options), [5, 0, 0, 4, 0]);
    assert.equal(h.writes, 1);
    assert.deepEqual(h.events, []);
    const leaf = h.c.secondary.leaf;
    h.dispatch(exit === 'touch' ? optionsTouch(leaf, 230, 390, { packId: 1 }) : optionsKey(leaf, exit === 'ok' ? -5 : -16));
    // S24-V01: the cancel-icon touch commits like OK; the CLR key restores.
    const expectedTickMs = exit === 'clr' ? 55 : 45;
    const expectedOptions = exit === 'clr' ? [5, 0, 0, 3, 0] : [5, 0, 0, 4, 0];
    assert.equal(h.c.secondary, null);
    assert.equal(h.writes, 2, 'one native closing write; no automatic retry loop');
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original);
    assert.equal(h.c.gameTickMs, expectedTickMs);
    assert.deepEqual(Array.from(h.c.profile.options), expectedOptions);
    assert.deepEqual(Array.from(h.live.options), expectedOptions);
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, 1);
    assert.ok(h.events.indexOf('close') < h.events.indexOf('설정을 저장하지 못했습니다'));
    assert.equal(h.events.includes('title-bgm'), phase === 'nogame', 'in-game close must not restart title BGM');
    h.c.secondaryOptionsCommit();
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, 1);
  }
});

test('ROP1-B10: a recovered write preserves the native success path; an earlier failure reports only after return', () => {
  for (const earlierFailure of [false, true]) for (const exit of ['ok', 'clr']) {
    const h = fixture({ fail: earlierFailure });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4));
    h.recover(); h.dispatch(optionsKey(h.c.secondary.leaf, exit === 'ok' ? -5 : -16));
    assert.equal(h.c.secondary, null);
    assert.deepEqual(
      JSON.parse(h.storage.getItem(PROFILE_KEY)).options,
      exit === 'ok' ? [5, 0, 0, 4, 0] : [5, 0, 0, 3, 0],
    );
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, earlierFailure ? 1 : 0);
  }
});

test('ROP1-B10: packs 2–6 retain their previous rollback and failed-commit owner', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = fixture({ packId });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4));
    assert.equal(h.c.gameTickMs, 55);
    h.dispatch(optionsKey(h.c.secondary.leaf, -16));
    assert.equal(h.c.secondary.kind, 'options');
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original);
    assert.equal(h.events.some(e => e === '설정을 저장하지 못했습니다'), false);
  }
});
