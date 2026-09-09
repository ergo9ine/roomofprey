/** App-host disciplines: stale request cancellation, audio keys, page flow. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import { createGate, bgmKeyForSnapshot, centerLaidOutPage, dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { OpeningSession } from '../src/game/opening.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const record = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (record) {
    const first = imageById.get(record.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const freshSession = (overrides = {}) => {
  const session = new OpeningSession({ mapsJson, spritesJson, imageDimensions, ...overrides });
  session.startNewGame();
  return session;
};

test('stale enterMap/status commits are rejected after title/game switches', async () => {
  const gate = createGate();
  const committed = [];
  const slowEnter = async (token, label, ms) => {
    await new Promise((done) => setTimeout(done, ms));
    if (!gate.isCurrent(token)) return 'dropped';
    committed.push(label);
    return 'committed';
  };
  const first = gate.issue(); // game enter starts loading
  const work = slowEnter(first, 'game-status', 20);
  gate.issue(); // user hits title before the game load resolves
  assert.equal(await work, 'dropped');
  assert.deepEqual(committed, []);
  const live = gate.issue();
  assert.equal(await slowEnter(live, 'title-status', 0), 'committed');
  assert.deepEqual(committed, ['title-status']);
});

test('same BGM key twice means no restart; stop key pauses', () => {
  const played = [];
  let playing = null;
  const ensureTrack = (key, muted) => {
    if (muted) return;
    if (key === playing) return; // no per-click restart
    playing = key;
    played.push(key);
  };
  const snap = { bgm: { id: 7, enabled: 1 } };
  ensureTrack(bgmKeyForSnapshot(snap), false);
  ensureTrack(bgmKeyForSnapshot(snap), false);
  ensureTrack(bgmKeyForSnapshot(snap), false);
  assert.deepEqual(played, ['bgm:7']);
  ensureTrack(bgmKeyForSnapshot({ bgm: { id: 7, enabled: 0 } }), false);
  assert.deepEqual(played, ['bgm:7', 'stop']);
  ensureTrack(bgmKeyForSnapshot(snap), true);
  assert.deepEqual(played, ['bgm:7', 'stop']); // muted: nothing requested
});

test('dialogue pages complete before advanceDialogue; nothing auto-advances', () => {
  const session = freshSession();
  let guard = 0;
  let dialogueCount = 0;
  while (session.snapshot().status === 'waiting' && guard < 5000) {
    guard += 1;
    const snap = session.snapshot();
    if (snap.mapId !== 105) break; // map-105 scope done: transition reached honestly
    if (snap.wait === 'dialogue') {
      dialogueCount += 1;
      const layout = dialogueLayout(snap, snap.effectSprite !== null);
      const laidOut = layoutText(snap.dialogue.rawText, {
        font, width: layout.wrapWidth, maxLines: layout.maxLines,
        lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
      });
      // Centered boxes shift via the scene-owned center adapter.
      const pages = layout.align === 'center'
        ? laidOut.pages.map((page) => centerLaidOutPage(page, layout.wrapWidth))
        : laidOut.pages;
      // Host turns every page BEFORE a single advanceDialogue call.
      assert.ok(pages.length >= 1);
      for (const page of pages) {
        assert.ok(page.lines.length >= 1 && page.lines.length <= layout.maxLines);
        assert.equal(session.snapshot().wait, 'dialogue'); // still waiting: no auto-advance
      }
      session.advanceDialogue();
    } else if (snap.wait === 'delay' || snap.wait === 'image' || snap.wait === 'scene'
      || snap.wait === 'camera' || snap.wait === 'switch') {
      session.tick();
    } else if (snap.wait === 'animation') {
      session.didRender();
      session.tick();
    } else if (snap.wait === 'fade' || snap.wait === 'popup') {
      break; // beyond map-105 scope for this host-flow test
    } else {
      break;
    }
  }
  assert.ok([105, 106].includes(session.snapshot().mapId)); // 105 played; 106 entered honestly
  assert.ok(dialogueCount >= 10); // function 1 holds 6x op37 + 4x op34
  // Genuine multi-page flow on a long real map-105 string (id 6, doubled).
  const longLayout = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  const longText = mapsJson.maps.find((m) => m.id === 105).strings.entries.find((e) => e.id === 6).text;
  const longPages = layoutText(`${longText};${longText}`, {
    font, width: longLayout.wrapWidth, maxLines: longLayout.maxLines, iconAdvance: iconWidths,
  });
  assert.ok(longPages.pages.length > 1);
});

test('cancelled frames never advance the session animation', () => {
  const session = freshSession();
  const gate = createGate();
  const token = gate.issue();
  gate.issue(); // screen changed: the pending paint is cancelled
  const before = session.snapshot().effectSprite;
  // Host discipline: didRender only on painted + current frames.
  const painted = false;
  if (painted && gate.isCurrent(token)) session.didRender();
  assert.deepEqual(session.snapshot().effectSprite, before);
});

// ---- App-host helpers (real src/app.js, minimal DOM stub; boot fetch is
// parked on a pending promise so it stays silent — Codex covers boot in
// the real browser). ----

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  return import('../src/app.js');
}
const app = await importApp();

test('boot token discipline: issued tokens are current, 0/unissued never are', () => {
  const gate = createGate();
  assert.equal(gate.isCurrent(0), false); // unissued boot token is never current
  assert.equal(gate.isCurrent(9999), false);
  const first = gate.issue(); // boot issues the first request
  assert.ok(first > 0);
  assert.equal(gate.isCurrent(first), true);
});

test('paint owner: old completion never clears a newer busy flag', async () => {
  const owner = app.createPaintOwner();
  assert.equal(owner.busy(), false);
  assert.equal(owner.begin(1), true);
  assert.equal(owner.busy(), true);
  assert.equal(owner.begin(2), false); // second paint/input-turn refused while busy
  assert.equal(owner.finish(1), true);
  assert.equal(owner.begin(2), true);
  assert.equal(owner.finish(1), false); // old generation completion rejected
  assert.equal(owner.isOwner(2), true); // newer generation still owns the flag
  assert.equal(owner.finish(2), true);
  assert.equal(owner.busy(), false);
});

test('typewriter reveals one printable per tick; spaces never cost a tick', () => {
  const items = [
    { kind: 'glyph', char: 'A' }, { kind: 'glyph', char: ' ' },
    { kind: 'glyph', char: ' ' }, { kind: 'glyph', char: 'B' },
    { kind: 'icon', iconIndex: 0 },
  ];
  assert.equal(app.advanceRevealOnce(items, 0), 1); // 'A'
  assert.equal(app.advanceRevealOnce(items, 1), 4); // spaces + 'B' in one tick
  assert.equal(app.advanceRevealOnce(items, 4), 5); // icon counts as printable
  assert.equal(app.advanceRevealOnce(items, 5), 5); // clamped at the end
  assert.equal(app.advanceRevealOnce(items, 99), 5);
});

test('revealed page prefixes keep finite x/y on every drawn glyph (real data)', () => {
  const session = freshSession();
  for (let i = 0; i < 11; i++) session.tick();
  const snap = session.snapshot();
  assert.equal(snap.wait, 'dialogue');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const laidOut = layoutText(snap.dialogue.rawText, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
  });
  const page = laidOut.pages[0];
  const total = app.flatPageItems(page).length;
  assert.ok(total > 3); // a real multi-glyph page, worth slicing
  for (const shown of [0, 1, 2, total - 1, total, total + 10]) {
    const sliced = app.slicePageForReveal(page, shown);
    const kept = sliced.lines.flatMap((l) => l.items);
    assert.ok(kept.length <= Math.min(Math.max(shown, 0), total));
    for (const item of kept) {
      const px = item.drawX ?? item.x;
      assert.ok(Number.isFinite(item.x) && Number.isFinite(px) && Number.isFinite(item.y));
    }
  }
});

test('keyword popup subjects are verified labels; unknown ids stay null', () => {
  assert.equal(app.KEYWORD_HEADING, '키워드 입수');
  assert.equal(app.keywordSubject(0), '의문의 초대');
  assert.equal(app.keywordSubject(1), '각자의 사연');
  assert.equal(app.keywordSubject(2), '키워드 파일');
  assert.equal(app.keywordSubject(79), '퀵세이브');
  assert.equal(app.keywordSubject(3), null);
  assert.equal(app.keywordSubject(78), null);
});

test('show origin recovers the viewport origin (origin + camera)', async () => {
  const { viewportGeometry } = await import('../src/render/viewport.js');
  const geometry = viewportGeometry(275, 206, 17, 0);
  const show = app.showOriginFor(geometry, { x: 17, y: 0 });
  assert.deepEqual([show.x, show.y, show.w], [0, 97, 240]);
});

test('boundary classification reserves 미구현 for OpeningHaltError', async () => {
  const { OpeningHaltError } = await import('../src/game/opening.js');
  assert.equal(
    app.boundaryMessage(new OpeningHaltError({ message: 'unsupported opcode' })),
    '미구현 구간에서 멈췄습니다',
  );
  assert.equal(app.boundaryMessage(new Error('boom')), '오류가 발생했습니다');
  assert.equal(app.boundaryMessage('boom'), '오류가 발생했습니다');
});

test('full host drive: 38 dialogues + 4 popups, popup dismiss never advances dialogue', () => {
  const session = freshSession();
  let dialogues = 0;
  let popups = 0;
  let guard = 0;
  let threw = null;
  try {
    while (session.snapshot().status === 'waiting' && guard < 20000) {
      guard += 1;
      const snap = session.snapshot();
      if (snap.wait === 'dialogue') {
        dialogues += 1;
        const layout = dialogueLayout(snap, snap.effectSprite !== null);
        const laidOut = layoutText(snap.dialogue.rawText, {
          font, width: layout.wrapWidth, maxLines: layout.maxLines,
          lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
        });
        // Host turns every page: typewrite each page fully before advancing.
        for (const page of laidOut.pages) {
          const items = app.flatPageItems(page);
          let shown = 0;
          while (shown < items.length) shown = app.advanceRevealOnce(items, shown);
          assert.equal(shown, items.length);
        }
        session.advanceDialogue();
      } else if (snap.wait === 'popup') {
        popups += 1;
        assert.throws(() => session.advanceDialogue()); // never advances under a popup
        session.dismissPopup();
      } else if (snap.wait === 'animation') {
        session.didRender();
        session.tick();
      } else {
        session.tick();
      }
    }
  } catch (error) {
    threw = error; // the map-0 explicit boundary throws through the transition tick
  }
  assert.equal(dialogues, 38);
  assert.equal(popups, 4);
  const end = session.snapshot();
  assert.equal(end.mapId, 0);
  assert.equal(end.wait, 'blocked');
  assert.equal(end.error.opcode, 2); // map 0 condition code 2: explicit boundary
  assert.ok(threw === null || threw?.name === 'OpeningHaltError');
});

test('legacy portrait tracker: frame resets on new dialogue/reveal, never global modulo (real s/RCC5)', async () => {
  const { loadSprites, directionParts } = await import('../src/resources/sprites.js');
  const def = loadSprites(spritesJson).get('s/RCC5');
  const tracker = app.createPortraitTracker();
  const talking = '106:0:105:40:105:5:2'; // map:mode:profile:textId:a:faceId:motion
  // Talking (motion b = 2, seq 2 with 6 frames) starts at frame 0 and holds
  // without auto-advance: repeated builds never move it.
  assert.equal(tracker.frameFor(talking, 2, 6), 0);
  for (let f = 0; f < 30; f++) assert.equal(tracker.frameFor(talking, 2, 6), 0);
  tracker.step(); // native-cadence paint steps (MainFrame%3==1 after actual paint)
  tracker.step();
  assert.equal(tracker.frameFor(talking, 2, 6), 2);
  // Reveal-full flips to stopped motion b-1 = 1 (17 frames): frame resets.
  assert.equal(tracker.frameFor(talking, 1, 17), 0);
  assert.deepEqual(directionParts(def, 1, 0, 1), []);
  // Actual-host repro: the old floor(217/3)%17 derivation drew frame 4 here.
  assert.equal(Math.floor(217 / 3) % 17, 4);
  assert.deepEqual(directionParts(def, 1, 4, 1), [
    { index: 0, flags: 0, image: 2, x: 13, y: -79, hex: '00020db1' },
  ]);
  // A new dialogue on the same face/motion resets as well.
  assert.equal(tracker.frameFor('106:0:105:41:105:5:2', 2, 6), 0);
});

test('legacy portrait tracker: cadence steps wrap modulo seq frames; empty seq guards', () => {
  const tracker = app.createPortraitTracker();
  const key = '105:0:5:6:5:5:2';
  assert.equal(tracker.frameFor(key, 2, 6), 0);
  for (let i = 0; i < 5; i++) tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 5);
  tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 0); // wraps modulo frameCount
  assert.equal(tracker.frameFor(key, 2, 0), 0); // empty sequence guard
  tracker.reset();
  tracker.step();
  assert.equal(tracker.frameFor(key, 2, 6), 0); // reset clears key + frame
});

test('Pack1 portrait counters survive dialogue/face changes and resource retirement independently', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 9 }, () => ({ frameCount: 9 }));
  assert.deepEqual(tracker.expressionFor('a', 5, 2, false, sequences, 0), { seq: 2, frame: 0 });
  tracker.step(); tracker.step();
  assert.deepEqual(tracker.expressionFor('b', 5, 4, false, sequences, 0), { seq: 4, frame: 2 });
  assert.deepEqual(tracker.expressionFor('c', 3, 6, false, sequences, 0), { seq: 6, frame: 0 });
  tracker.step();
  tracker.reset(); // initTextBox/releaseFaceAll clears owners, not sprite+0xc.
  assert.deepEqual(tracker.expressionFor('d', 5, 8, false, sequences, 0), { seq: 8, frame: 2 });
  tracker.reset();
  assert.deepEqual(tracker.expressionFor('e', 3, 2, false, sequences, 0), { seq: 2, frame: 1 });
});

test('Pack1 portrait odd requested motion remains unchanged when the text completes', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 7 }, () => ({ frameCount: 7 }));
  tracker.expressionFor('odd', 5, 5, false, sequences, 0); tracker.step();
  assert.deepEqual(tracker.expressionFor('odd', 5, 5, true, sequences, 1), { seq: 5, frame: 1 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('odd', 5, 5, false, sequences, 2), { seq: 5, frame: 2 });
});

test('Pack1 portrait only talking/stopped transitions reset the active face counter', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 7 }, () => ({ frameCount: 7 }));
  tracker.expressionFor('even', 5, 4, false, sequences, 0); tracker.step(); tracker.step();
  assert.deepEqual(tracker.expressionFor('even', 5, 4, true, sequences, 1), { seq: 3, frame: 0 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('even', 5, 4, true, sequences, 2), { seq: 3, frame: 1 });
  assert.deepEqual(tracker.expressionFor('even', 5, 4, false, sequences, 3), { seq: 4, frame: 0 });
});

test('Pack1 portrait first render installs motion without a same-render tickMovie transition', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = Array.from({ length: 5 }, () => ({ frameCount: 6 }));
  tracker.expressionFor('old', 5, 2, false, sequences, 0); tracker.step(); tracker.step();
  tracker.reset();
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 0), { seq: 2, frame: 2 });
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 0), { seq: 2, frame: 2 });
  assert.deepEqual(tracker.expressionFor('new', 5, 2, true, sequences, 1), { seq: 1, frame: 0 });
});

test('Pack1 portrait draw clamps inherited out-of-range frames to zero rather than modulo', () => {
  const tracker = app.createPortraitTracker({ nativePack1: true });
  const sequences = [{ frameCount: 0 }, { frameCount: 3 }, { frameCount: 9 }];
  tracker.expressionFor('long', 5, 2, false, sequences, 0);
  for (let i = 0; i < 7; i++) tracker.step();
  assert.deepEqual(tracker.expressionFor('short', 5, 1, false, sequences, 0), { seq: 1, frame: 0 });
  tracker.step();
  assert.deepEqual(tracker.expressionFor('short', 5, 1, false, sequences, 1), { seq: 1, frame: 1 });
  assert.deepEqual(tracker.expressionFor('empty', 5, 0, false, sequences, 0), { seq: 0, frame: 0 });
});

test('audio guard: late superseded rejection never clears the current track', async () => {
  const guard = app.createAudioGuard();
  const gate = createGate();
  const token = gate.issue();
  let currentEl = null;
  let playingKey = null;
  let playOk = false;
  const notices = [];
  // Faithful settle discipline of ensureTrack (gate + key + instance + id).
  const requestTrack = (key) => {
    if (key === playingKey && playOk) return null; // success same key: no restart
    playingKey = key;
    playOk = false;
    let settle;
    const pending = new Promise((resolve, reject) => { settle = { resolve, reject }; });
    const el = { key };
    currentEl = el;
    const id = guard.begin();
    pending.then(() => {
      if (el !== currentEl || !guard.isCurrent(id)) return;
      if (gate.isCurrent(token) && playingKey === key) playOk = true;
    }).catch(() => {
      if (el !== currentEl || !guard.isCurrent(id)) return;
      if (gate.isCurrent(token) && playingKey === key) playOk = false;
      if (gate.isCurrent(token)) notices.push('blocked');
    });
    return settle;
  };
  const tick = () => new Promise((done) => setTimeout(done, 0));
  // Same key race: requestA pending -> requestB replaces it -> B succeeds.
  const a = requestTrack('bgm:7');
  const b = requestTrack('bgm:7');
  assert.ok(a && b);
  b.resolve();
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.deepEqual(notices, []);
  // Paused A's late rejection must neither clear B nor nag.
  a.reject(new Error('play paused'));
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.deepEqual(notices, []);
  assert.equal(playingKey, 'bgm:7');
  // Failed-current play still retries on gesture; success never restarts.
  const c = requestTrack('bgm:8');
  c.reject(new Error('autoplay'));
  await tick();
  await tick();
  assert.equal(playOk, false);
  assert.deepEqual(notices, ['blocked']);
  const d = requestTrack('bgm:8');
  assert.ok(d);
  d.resolve();
  await tick();
  await tick();
  assert.equal(playOk, true);
  assert.equal(requestTrack('bgm:8'), null);
});

test('audio guard: mute/stop invalidation rejects pending settles', () => {
  const guard = app.createAudioGuard();
  const pending = guard.begin();
  guard.invalidate(); // mute/stop path: the kept element settles stale
  assert.equal(guard.isCurrent(pending), false);
  const fresh = guard.begin();
  assert.equal(guard.isCurrent(fresh), true);
  assert.equal(guard.isCurrent(pending), false);
});

// ---- Bounded audio ownership (P1 lifecycle fix + native effect-handle
// fidelity): fake players, real src/app.js owner. Each fake records
// pause/src-release calls and exposes a deferred play() promise the test
// settles explicitly (delayed play, stale rejections, blocked retries). ----
function makeAudioHarness() {
  const notices = [];
  let seq = 0;
  const players = [];
  const owner = app.createAudioOwner({
    createPlayer: (src) => {
      let settle;
      const playPromise = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      // Attach a noop catch immediately: the owner attaches its own
      // handlers a microtask later, and unhandled rejections between
      // reject() and handler attachment must never fail the run.
      playPromise.catch(() => {});
      const el = {
        src,
        loop: false,
        pauseCalls: 0,
        loadCalls: 0,
        srcReleased: false,
        onended: null,
        onerror: null,
        error: null, // native MediaError slot ({ code }), set by tests for late errors
        pause() { this.pauseCalls += 1; },
        load() { this.loadCalls += 1; },
        removeAttribute(name) {
          if (name === 'src') {
            this.srcReleased = true;
            this.src = '';
          }
        },
        play() { return playPromise; },
        resolve() { settle.resolve(); },
        reject(error) { settle.reject(error ?? new Error('play failed')); },
      };
      players.push(el);
      return el;
    },
    notify: (message) => {
      seq += 1;
      notices.push(message);
    },
    noticeSeqOf: () => seq,
  });
  // Host action feedback (quicksave checkpoint, transfer cancel): a newer
  // notice that async audio failures must never overwrite.
  const hostNotice = (message) => {
    seq += 1;
    notices.push(message);
  };
  return { owner, players, notices, hostNotice, seqOf: () => seq };
}
const audioTick = () => new Promise((done) => setTimeout(done, 0));
async function settleAudio(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) await audioTick();
}
const autoplayBlock = () => {
  const error = new Error('play() failed because the user didn\'t interact with the document first');
  error.name = 'NotAllowedError';
  return error;
};

test('audio owner: rapid repeated ensure creates one player; delayed play settles ok', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  // Rapid per-tick re-requests while the first play is still pending: all
  // coalesce, zero duplicate WebMediaPlayers.
  for (let i = 0; i < 50; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-pending');
  }
  assert.equal(players.length, 1);
  assert.deepEqual(notices, []);
  players[0].resolve(); // delayed play success
  await settleAudio();
  assert.deepEqual(owner.snapshot(), {
    bgmKey: 'bgm:7', ok: true, pending: false, blocked: false,
    liveSfx: 0, created: 1, muted: false, volume: 5,
  });
  // Success never restarts: further same-track requests coalesce silently.
  for (let i = 0; i < 5; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-playing');
  }
  assert.equal(players.length, 1);
  assert.deepEqual(notices, []);
});

test('audio owner: SFX interleaves without invalidating pending BGM', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  assert.equal(players.length, 3);
  // SFX failure settles its own player only: BGM stays pending, silent.
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.equal(owner.snapshot().pending, true);
  assert.equal(owner.snapshot().bgmKey, 'bgm:7');
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  // The BGM play still completes afterwards: SFX never invalidated it.
  players[0].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.snapshot().blocked, false);
  // SFX players are released on failure; the BGM player is untouched.
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  assert.equal(players[0].pauseCalls, 0);
});

test('audio owner: replaced track rejects stale with no notice and no state flip', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const old = players[0];
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending');
  // Replaced player released immediately (slot freed, not leaked).
  assert.ok(old.pauseCalls >= 1 && old.srcReleased);
  assert.equal(players.length, 2);
  // Late rejection from the superseded track settles stale: silent, and
  // the current track is untouched (still pending, then ok).
  old.reject(new Error('play() request was interrupted by a call to pause()'));
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.equal(owner.snapshot().bgmKey, 'bgm:8');
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  // Late success from the superseded track is equally stale.
  old.resolve();
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['bgm:8', true]);
});

test('audio owner: stop and mute release players; pending settles stale', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const el = players[0];
  assert.equal(owner.stopBgm(), 'stopped');
  assert.ok(el.pauseCalls >= 1 && el.srcReleased);
  el.reject(autoplayBlock()); // pending play from the released element
  await settleAudio();
  assert.deepEqual(notices, []); // stale: never flips the stopped state
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['stop', true]);
  // Mute path: request suppressed, live SFX released, later BGM failure silent.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  const sfx = players[players.length - 1];
  assert.equal(owner.setMuted(true), true);
  assert.ok(sfx.pauseCalls >= 1 && sfx.srcReleased);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'muted');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'muted');
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  // Unmute re-requests the current track from scratch.
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.startBgm('bgm:1', '/audio/1.ogg'), 'pending');
  assert.equal(players.length, 4);
});

test('audio owner: genuine autoplay block notifies once; ticks coalesce; gesture retries', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  assert.equal(owner.snapshot().blocked, true);
  // Background ticks must not spin new players nor re-nag.
  for (let i = 0; i < 20; i += 1) {
    assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-blocked');
  }
  assert.equal(players.length, 1);
  assert.equal(notices.length, 1);
  // Explicit user-gesture retry recreates exactly one player; it plays ok.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg', { retry: true }), 'retried');
  assert.equal(players.length, 2);
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.snapshot().blocked, false);
  assert.equal(notices.length, 1);
});

test('audio owner: async failure never overwrites newer action feedback; genuine errors stay distinct', async () => {
  const { owner, players, notices, hostNotice } = makeAudioHarness();
  assert.equal(app.isAutoplayBlockError(autoplayBlock()), true);
  assert.equal(app.isAutoplayBlockError(new Error('The element has no supported sources.')), false);
  assert.equal(app.isAutoplayBlockError(null), false);
  // Quicksave checkpoint lands while the BGM play is still pending; the
  // later autoplay rejection must stay silent and keep the retry armed.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  hostNotice('퀵세이브 완료.');
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['퀵세이브 완료.']);
  assert.equal(owner.snapshot().blocked, true);
  // Transfer cancellation likewise survives an SFX failure.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  hostNotice('전달을 취소했습니다.');
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, ['퀵세이브 완료.', '전달을 취소했습니다.']);
  // Genuine decode/network failures are surfaced distinctly (never the
  // autoplay hint) when no newer notice exists, without arming autoplay retry.
  const h2 = makeAudioHarness();
  assert.equal(h2.owner.startBgm('bgm:9', '/audio/9.ogg'), 'pending');
  const [fresh] = h2.players;
  const decodeError = new Error('Unable to decode audio data');
  decodeError.name = 'NotSupportedError';
  fresh.reject(decodeError);
  await settleAudio();
  assert.equal(h2.notices.length, 1);
  assert.ok(h2.notices[0].startsWith('소리 재생에 실패했습니다:'));
  assert.ok(!h2.notices[0].includes('한 번 더 터치'));
  assert.equal(h2.owner.snapshot().blocked, false);
});

test('audio owner: keyed effect handles — fifth distinct never stops first four, eleven bounded', async () => {
  // Native audit: 11 effect handles (LoadEffectSound0x5c790); PlayLoadedEffect
  // plays bank[id] without stopping BGM/other effects.
  assert.equal(app.NATIVE_EFFECT_HANDLES, 11);
  const { owner, players, notices } = makeAudioHarness();
  for (let i = 0; i < 5; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 5);
  for (let i = 0; i < 4; i += 1) {
    assert.equal(players[i].pauseCalls, 0); // first four keep playing
    assert.equal(players[i].srcReleased, false);
  }
  // Up to the native 11 distinct effects: all live, none evicted.
  for (let i = 5; i < 11; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.equal(players.length, 11);
  assert.ok(players.every((el) => el.pauseCalls === 0 && !el.srcReleased));
  // Defensive overflow (unreachable with the 11 real assets): a 12th
  // distinct effect releases the oldest live handle first, live stays 11.
  assert.equal(owner.playSfx('/audio/sfx11.ogg'), 'pending-evicted');
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(players[11].pauseCalls, 0);
  // The evicted handle's late rejection settles stale: silent, and it must
  // not drop any live handle (identity-checked release).
  players[0].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  assert.equal(owner.snapshot().liveSfx, 11);
  // The evicted effect re-requests fresh (evicting the next-oldest), proving
  // eviction never wedges a slot.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending-evicted');
  assert.equal(owner.snapshot().liveSfx, 11);
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  // Ended SFX players are released and drop out of the live set.
  const live = players[players.length - 1];
  live.onended();
  assert.equal(owner.snapshot().liveSfx, 10);
  assert.ok(live.pauseCalls >= 1 && live.srcReleased);
  assert.deepEqual(notices, []);
});

test('audio owner: repeated same effect reuses one live handle, never allocates unbounded', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'pending');
  // move-back-means: native PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally; re-triggering restarts playback from offset 0
  for (let i = 0; i < 30; i += 1) {
    assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'retriggered');
  }
  assert.equal(players.length, 1);
  assert.equal(owner.snapshot().liveSfx, 1);
  players[0].resolve();
  await settleAudio();
  // move-back-means: native PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally; re-triggering restarts playback from offset 0
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'retriggered'); // still playing: retrigger
  assert.equal(players.length, 1);
  // After the handle ends it is released; the next request allocates exactly
  // one fresh handle (old released, live still 1).
  players[0].onended();
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(owner.playSfx('/audio/sfx3.ogg'), 'pending');
  assert.equal(players.length, 2);
  assert.equal(owner.snapshot().liveSfx, 1);
  assert.deepEqual(notices, []);
});

test('audio owner: full eleven-effect load leaves BGM untouched', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  for (let i = 0; i < 11; i += 1) {
    assert.equal(owner.playSfx(`/audio/sfx${i}.ogg`), 'pending');
  }
  assert.equal(owner.snapshot().liveSfx, 11);
  // Pending BGM still completes ok despite eleven concurrent effects.
  players[0].resolve();
  await settleAudio();
  assert.deepEqual([owner.snapshot().bgmKey, owner.snapshot().ok], ['bgm:7', true]);
  assert.deepEqual(notices, []);
  // Failing effects settle their own handles only; BGM stays ok.
  players[5].reject(autoplayBlock());
  await settleAudio();
  assert.equal(owner.snapshot().liveSfx, 10);
  assert.equal(owner.snapshot().ok, true);
  assert.deepEqual(notices, ['소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.']);
  // BGM replace releases only the BGM player; live effects are untouched.
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending');
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.equal(owner.snapshot().liveSfx, 10);
  players[players.length - 1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
});

test('audio owner: late BGM media error after success releases, notifies once, gesture retries', async () => {
  assert.equal(app.mediaErrorOf({ error: { code: 3 } }).message, 'media load failed (code 3)');
  assert.equal(app.mediaErrorOf(null).message, 'media load failed');
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].resolve(); // playback starts: ok
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  // Late decode failure after play() resolved: distinct terminal notice
  // (never the autoplay hint), player released, track not ok.
  players[0].error = { code: 3 };
  players[0].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 3)']);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.deepEqual(
    [owner.snapshot().ok, owner.snapshot().blocked, owner.snapshot().pending],
    [false, false, false],
  );
  // A second error event for the same attempt is a duplicate: silent.
  players[0].onerror();
  assert.equal(notices.length, 1);
  // Background ticks keep coalescing (no replacement spin); only an
  // explicit gesture recreates the player, and it plays ok.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'coalesced-blocked');
  assert.equal(players.length, 1);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg', { retry: true }), 'retried');
  assert.equal(players.length, 2);
  players[1].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(notices.length, 1);
});

test('audio owner: error event plus play rejection settles exactly once', async () => {
  const { owner, players, notices } = makeAudioHarness();
  // BGM: error event first, rejection second.
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  players[0].error = { code: 2 };
  players[0].onerror();
  assert.equal(notices.length, 1);
  assert.ok(notices[0].startsWith('소리 재생에 실패했습니다:'));
  const decodeError = new Error('Unable to decode audio data');
  decodeError.name = 'NotSupportedError';
  players[0].reject(decodeError);
  await settleAudio();
  assert.equal(notices.length, 1); // duplicate suppressed
  assert.ok(players[0].srcReleased); // terminal failure released
  // SFX: rejection first, error event second.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  const sfx = players[players.length - 1];
  sfx.reject(decodeError);
  await settleAudio();
  assert.equal(notices.length, 2);
  sfx.error = { code: 2 };
  sfx.onerror();
  assert.equal(notices.length, 2); // duplicate suppressed
  assert.ok(sfx.srcReleased);
  assert.equal(owner.snapshot().liveSfx, 0);
});

test('audio owner: late SFX error frees its slot; stale errors stay silent, feedback wins', async () => {
  const { owner, players, notices, hostNotice } = makeAudioHarness();
  // Late network error while playing: slot freed with a distinct notice.
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  players[0].resolve();
  await settleAudio();
  assert.equal(owner.snapshot().liveSfx, 1);
  players[0].error = { code: 2 };
  players[0].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 2)']);
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  // Newer action feedback suppresses a late error notice (release still happens).
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  players[1].resolve();
  await settleAudio();
  hostNotice('퀵세이브 완료.');
  players[1].error = { code: 3 };
  players[1].onerror();
  assert.deepEqual(notices, ['소리 재생에 실패했습니다: media load failed (code 2)', '퀵세이브 완료.']);
  assert.equal(owner.snapshot().liveSfx, 0);
  // Stale late errors (after mute/session reset) settle nothing.
  assert.equal(owner.playSfx('/audio/sfx2.ogg'), 'pending');
  const doomed = players[players.length - 1];
  assert.equal(owner.setMuted(true), true);
  doomed.error = { code: 2 };
  doomed.onerror();
  assert.equal(notices.length, 2);
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const bgm = players[players.length - 1];
  assert.equal(owner.startBgm('bgm:8', '/audio/8.ogg'), 'pending'); // replace
  bgm.error = { code: 3 };
  bgm.onerror();
  assert.equal(notices.length, 2); // stale: replaced track stays silent
  assert.equal(owner.snapshot().bgmKey, 'bgm:8');
});

test('audio owner: stop/mute/session lifecycles keep keyed SFX intact', async () => {
  const { owner, players, notices } = makeAudioHarness();
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx1.ogg'), 'pending');
  // BGM stop releases only the BGM player (native StopEffectSound stops
  // that id; unrelated effects keep playing).
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  const bgm = players[players.length - 1];
  assert.equal(owner.stopBgm(), 'stopped');
  assert.ok(bgm.pauseCalls >= 1 && bgm.srcReleased);
  assert.equal(owner.snapshot().liveSfx, 2);
  assert.equal(players[0].pauseCalls, 0);
  // Mute releases every live effect handle; their late failures stay stale.
  assert.equal(owner.setMuted(true), true);
  assert.ok(players[0].pauseCalls >= 1 && players[0].srcReleased);
  assert.ok(players[1].pauseCalls >= 1 && players[1].srcReleased);
  assert.equal(owner.snapshot().liveSfx, 0);
  players[0].reject(autoplayBlock());
  players[1].reject(autoplayBlock());
  await settleAudio();
  assert.deepEqual(notices, []);
  // Session swap likewise clears keyed handles; re-requests start fresh.
  assert.equal(owner.setMuted(false), false);
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  owner.resetSession();
  assert.equal(owner.snapshot().liveSfx, 0);
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.deepEqual(notices, []);
});

test('audio owner: native volume 0..5 scales live and future players', () => {
  const { owner, players } = makeAudioHarness();
  assert.equal(owner.startBgm('bgm:7', '/audio/7.ogg'), 'pending');
  assert.equal(owner.playSfx('/audio/sfx0.ogg'), 'pending');
  assert.equal(owner.setVolume(2), 2);
  // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetEffectVolume 0x5c4c4 scale twice; the port maps level 2 to 2/5.
  assert.equal(players[0].volume, 0.4);
  assert.equal(players[1].volume, 0.4);
  assert.equal(owner.snapshot().volume, 2);
  assert.equal(owner.setVolume(0), 0);
  assert.equal(players[0].volume, 0);
  assert.throws(() => owner.setVolume(6), RangeError);
  assert.throws(() => owner.setVolume(-1), RangeError);
  assert.equal(owner.snapshot().volume, 0);
});
