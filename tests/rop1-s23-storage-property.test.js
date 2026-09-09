import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { hostFunctions } from './helpers/s07-host.js';
import {
  loadRank, storeRank, recordHappyEndClear, createRankData, PACK1_NATIVE_MAX_RANK_SECONDS,
} from '../src/storage/profile.js';

const pack1 = { nativeRankSlots: true, maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS };
function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

// NetMenu_OnMsgOpen 0x5872c..0x58748 selects the first-read page once;
// NetMenu_Render 0x59328 reads process RAM on subsequent summary opens.
test('S23-05: retained Pack1 ranks need neither a Storage object nor storage resolution', () => {
  const storage = memoryStorage(), nativeRankOwner = {};
  storeRank(storage, createRankData([100, 100, -1, -1], true));
  let resolutions = 0;
  const resolveStorage = () => { resolutions++; return storage; };
  const options = { retainNativeRank: true, nativeRankOwner };
  assert.equal(loadRank(resolveStorage, { ...options, reload: true }).records[0], 100);
  assert.equal(resolutions, 1);
  const inaccessible = () => { throw new DOMException('storage denied', 'SecurityError'); };
  assert.equal(loadRank(inaccessible, options).records[0], 100);
  assert.equal(loadRank(null, options).isRankFileExist, true);
  assert.equal(resolutions, 1);
  assert.throws(() => loadRank(null), /storage/, 'shared default still validates its Storage argument');
});

// Network_ReadMyRank 0x57374..0x57390 resets best slots on read failure;
// Network_AfterHappyEnd 0x57414 publishes latest before sorting/writing.
// Network_WriteMyRank 0x57298..0x572ac keeps the rf byte only for exactly -1;
// the failed-open MX_sdSaveData arm 0x2c37c..0x2c398 returns -1106 and the APK
// still sets existence. Approved ROP1-B57 treats every failure as failure.
test('ROP1-B57: a throwing storage resolver publishes RAM but keeps the previous rf flag', () => {
  for (const existed of [false, true]) {
    const storage = memoryStorage(), nativeRankOwner = {};
    if (existed) storeRank(storage, createRankData([100, 100, -1, -1], true));
    const options = { retainNativeRank: true, nativeRankOwner };
    loadRank(storage, { ...options, reload: true });
    let resolutions = 0;
    const inaccessible = () => { resolutions++; throw new DOMException('storage denied', 'SecurityError'); };
    assert.throws(() => recordHappyEndClear(inaccessible, 200000, { ...pack1, nativeRankOwner }), /storage denied/);
    const ram = loadRank(null, options);
    assert.deepEqual(ram.records, [200, 200, -1, -1]);
    assert.equal(ram.isRankFileExist, existed, 'only a successful storeRank changes existence');
    assert.equal(resolutions, 1);
  }
});

// Execute app.js host functions in Chromium's actual Window realm so the
// localStorage property throws before any Storage method can be called.
test('S23-05: real Window storage denial retains the ranking caption and later happy clears', async t => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const scenario of ['existing', 'missing', 'denied-first-read']) {
      await t.test(scenario, async () => {
        const page = await browser.newPage();
        try {
          await page.route('http://s23-storage.test/**', route => {
            const path = new URL(route.request().url()).pathname;
            if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
            if (!/^\/(src\/.*\.js|assets\/.*\.json)$/.test(path) || path.includes('..')) return route.abort();
            const file = resolve(import.meta.dirname, '..', `.${path.startsWith('/assets/') ? '/public' : ''}${path}`);
            return route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : 'application/json', body: readFileSync(file) });
          });
          await page.goto('http://s23-storage.test/');
          const result = await page.evaluate(async ({ source, scenario }) => {
            const [storage, network, gameover, render, text, menuText] = await Promise.all([
              import('/src/storage/profile.js'), import('/src/ui/native-network-menu.js'), import('/src/ui/native-gameover.js'),
              import('/src/render/native-network-menu.js'), import('/src/resources/native-network-text.js'), import('/src/resources/native-menu-text.js'),
            ]);
            const spriteData = await (await fetch('/assets/sprites.json')).json();
            const planSprites = { rcno: spriteData.sprites.find(entry => entry.name === 's/RCNO') };
            const backing = window.localStorage;
            backing.clear();
            if (scenario === 'existing') storage.storeRank(backing, storage.createRankData([100, 100, -1, -1], true));
            const snap = { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 };
            const notices = [];
            const state = {
              GAME_PACK: { id: 1 }, screen: 'title', titleMenu: {}, rankingOverlay: null, request: 7,
              nativeRankReadPending: true, loadRank: storage.loadRank, createNativeNetworkMenu: network.createNativeNetworkMenu,
              closeExitOverlay() {}, ensureRankingLayer: () => ({ querySelector: () => null }),
              mountNativeNetworkMenu: () => ({ refresh() {} }), audioOwner: { stopBgm() {} },
              playingBgmKey: null, bgmPlayOk: false, lastPanelSig: null, syncChrome() {}, paintRankingOverlay() {},
              notify: message => notices.push(message),
              session: { snapshot: () => snap }, halt: null, lastSnap: snap, terminalGo: null, terminalCredits: null,
              terminalOccurrence: 0, terminalSessionToken: {}, terminalNoteSessionRef() {}, destroyTerminalCredits() {},
              destroyTerminalGo() { state.terminalGo = null; }, gate: { isCurrent: () => true },
              createNativeGameOver: gameover.createNativeGameOver,
              sprites: new Map([['s/REC1', { parsed: { sequences: [null, { frameCount: 20 }] } }]]),
              retainedNativePlaytimePaused: false, recordHappyEndClear: storage.recordHappyEndClear,
              playtimeMs: 200000, PACK1_NATIVE_MAX_RANK_SECONDS: storage.PACK1_NATIVE_MAX_RANK_SECONDS,
              // ROP1-B66 (S18-02): ensureGameOverOwner samples the pack-1 playtime clock.
              gameTouchClock: () => 1000,
              resolveGameOverAssets: async () => ({}),
            };
            const host = new Function('state', `with (state) { ${source}; return { openRankingOverlay, ensureGameOverOwner }; }`)(state);
            function open() {
              state.screen = 'title'; state.rankingOverlay = null;
              if (!host.openRankingOverlay()) throw Error('ranking did not open');
              const controller = state.rankingOverlay.controller;
              if (controller.state.netState === 5) controller.commitPaint(controller.paintIdentity());
              const plan = render.networkMenuPlan(controller.state, planSprites, {
                networkText: text.getNetworkText, rtcm: menuText.getRtcm, gamePackId: 1,
              });
              return { clearTime: controller.state.clearTime, caption: plan.ops.find(op => op.textId === 'net:best-record').text };
            }
            let getterCalls = 0;
            function denyProperty() {
              Object.defineProperty(window, 'localStorage', { configurable: true, get() {
                getterCalls++; throw new DOMException('storage denied', 'SecurityError');
              } });
            }
            if (scenario === 'denied-first-read') {
              denyProperty();
              return { first: open(), later: open(), getterCalls, pending: state.nativeRankReadPending };
            }
            const first = open();
            Storage.prototype.setItem = () => { throw new DOMException('quota exhausted', 'QuotaExceededError'); };
            state.screen = 'game';
            const firstOwner = host.ensureGameOverOwner();
            const firstPreflight = await firstOwner.preflight;
            const afterWriteFailure = open();
            denyProperty();
            const afterGetterFailure = open(), reopenGetterCalls = getterCalls;
            state.screen = 'game'; state.terminalGo = null; state.playtimeMs = 300000;
            const secondOwner = host.ensureGameOverOwner();
            const secondPreflight = await secondOwner.preflight;
            const afterHappyClear = open();
            return { first, afterWriteFailure, afterGetterFailure, reopenGetterCalls, afterHappyClear, getterCalls,
              firstPreflight, secondPreflight, notices };
          }, { source: hostFunctions(['openRankingOverlay', 'ensureGameOverOwner']), scenario });
          if (scenario === 'denied-first-read') {
            assert.deepEqual(result.first, { clearTime: null, caption: '최고기록:NOT CLEAR' });
            assert.deepEqual(result.later, result.first);
            assert.equal(result.getterCalls, 1, 'only the first local-read frame resolves Storage');
            assert.equal(result.pending, false);
          } else {
            const existed = scenario === 'existing';
            assert.equal(result.first.clearTime, existed ? 100 : null);
            // Approved ROP1-B57: a failed write never invents the rf file, so a
            // missing file keeps NOT CLEAR and an existing file keeps its best.
            assert.deepEqual(result.afterWriteFailure, existed
              ? { clearTime: 100, caption: '최고기록:00:01:40' }
              : { clearTime: null, caption: '최고기록:NOT CLEAR' });
            assert.deepEqual(result.afterGetterFailure, result.afterWriteFailure);
            assert.equal(result.reopenGetterCalls, 0, 'a later open never evaluates Window.localStorage');
            assert.deepEqual(result.afterHappyClear, existed
              ? { clearTime: 300, caption: '최고기록:00:05:00' }
              : { clearTime: null, caption: '최고기록:NOT CLEAR' },
            'a later denied happy clear never invents a missing rf file');
            assert.equal(result.getterCalls, 1, 'the happy-clear IO resolves Storage, subsequent opens do not');
            assert.equal(result.firstPreflight, 'ready'); assert.equal(result.secondPreflight, 'ready');
          }
        } finally { await page.close(); }
      });
    }
  } finally { await browser.close(); }
});
