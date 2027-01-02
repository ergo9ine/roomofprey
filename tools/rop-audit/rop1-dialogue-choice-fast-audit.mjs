#!/usr/bin/env node

// Reviewed ARM branches + actual VM, app scene/reveal owners and bitmap glyphs.
// Room/paint/device boundaries are doubles; this is not APK execution or a playthrough.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources,
} from './rop1-audio-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = value => createHash('sha256').update(value).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const CANDIDATE_IDS = Object.freeze([
  'caption-reveal-anchor-grows-leftward', 'portrait-odd-motion-idle-switch',
  'choice-body-text-never-revealed', 'keypad-2-8-inverted-vs-native',
  'web-key-aliases-for-choice', 'legacy-dom-choice-panel-fallback',
]);
export const HOST_NAMES = Object.freeze([
  'advanceRevealOnce', 'advanceRevealWord', 'advanceRevealStep', 'flatPageItems',
  'slicePageForReveal', 'createPortraitTracker', 'dialogueKeyOf', 'pagesForDialogue',
  'laidOutPageText', 'bgRecordName', 'childItems', 'buildSceneState', 'processEffects',
  'gameStep', 'tickDialogueReveal', 'canLeaveToMenu', 'syncChrome', 'syncPanels', 'panelSignature',
  'choiceOwnerLive', 'syncChoiceOwner', 'detachChoiceOwner', 'isEditableKeyTarget', 'keyActionFor',
  'nativeMapBgmKey', 'serviceNativeMapBgm', 'ensureTrack', 'trackKeyFor',
  'createAudioOwner', 'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'pendingQuickSaveIsCurrent',
]);
// Queue-and-schedule owners that renderGame/frameLoop read on the current host stack. They are real host
// functions loaded beside HOST_NAMES, kept out of it because the audit hashes and pins that candidate set.
export const QUEUE_OWNER_NAMES = Object.freeze([
  'currentNativeCursorOwner', 'processNativeQuitSaveRender', 'nativeTitleReturnOwnsInput',
  'processNativeTitleReturn', 'consumeNativeChoicePoint',
]);

export function readDialogueChoiceContract(bytes) {
  const native = readReviewedNative(bytes), word = va => native.read(va, 4).readUInt32LE();
  const branch = va => {
    const w = word(va); assert.equal((w >>> 25) & 7, 5, `ARM branch @${va.toString(16)}`);
    return va + 8 + ((w << 8) >> 8) * 4;
  };
  for (const [at, target] of [[0x47b90, 0x47490], [0x47ff4, 0x47490], [0x48400, 0x47490],
    [0x48430, 0x47490], [0x474f4, 0x470d8], [0x37d28, 0x37d44], [0x37d2c, 0x37d44],
    [0x37d44, 0x35534], [0x37d4c, 0x37ed4], [0x37ed4, 0x373a0], [0x36cbc, 0x36b9c],
    [0x3977c, 0x370fc], [0x39788, 0x39720], [0x39720, 0x35b30], [0x37cec, 0x37db4],
    [0x37dec, 0x37ee0], [0x37df0, 0x353e8], [0x37ee0, 0x353e8], [0x37ef4, 0x37d78],
    [0x37334, 0x472c0], [0x37948, 0x51628], [0x37a44, 0x515f0]]) assert.equal(branch(at), target);
  assert.equal(word(0x37de8), 0xe3130001); // parity of current motion
  assert.equal(word(0x37ef0), 0xe2132001); // parity of original motion
  assert.equal(word(0x470f4), 0xe3a07001); // nonempty width starts at 1
  // Callee-saved r4 is loaded before a BL in the face setter. Resolve the
  // reviewed literal explicitly; do not make the GOT tracer cross a call.
  assert.equal(0x3750c + 8 + word(0x37570), 0x766b0);
  assert.equal(0x37c34 + 8 + word(0x37f1c), 0x766b0);
  assert.equal(word(0x37578), word(0x37f2c));
  const faceData = word(0x766b0 + word(0x37578));
  assert.equal(faceData, 0x8bbdc);
  const spans = [
    ['HF_IsEscape', 0x47084, 76], ['HF_GetWidth2', 0x470d8, 148],
    ['HF_GetNextWord', 0x47178, 328], ['HF_GetNextLen', 0x472c0, 108], ['HF_GetByteLenPrintable', 0x4732c, 228],
    ['HF_GetLineWidth', 0x47490, 104], ['H3 entry/right anchor', 0x47b1c, 132],
    ['H3 center prefix', 0x47f10, 32], ['H3 next line/right anchor', 0x47fdc, 44], ['H3 wrap/anchors', 0x483ac, 156],
    ['caption anchor caller', 0x36f84, 60], ['setTextBox', 0x36b9c, 216],
    ['setSelect body', 0x36c74, 164], ['setCurLineLength', 0x372a8, 248],
    ['tickTextBox', 0x373a0, 216], ['isProceedTalk', 0x353e8, 60],
    ['setTextBoxWithFace', 0x374e8, 136], ['tickMovie dispatch', 0x37c28, 296],
    ['tickMovie text/face/choice arms', 0x37db4, 360], ['EventMgr Render body/choice', 0x396b4, 236],
    ['EventMgr KeyPressed', 0x378fc, 352], ['shiftCurSel/key_UpDown/isOkKey', 0x51570, 212],
    ['face data GOT', 0x766b0 + word(0x37578), 4],
  ];
  return { native, faceData, reviewed: spans.map(([label, va, size]) => ({ label, va, size, sha256: sha(native.read(va, size)) })) };
}

export function nativePortraitStep(original, current, proceeding) {
  if (![original, current].every(n => Number.isInteger(n) && n >= 1 && n <= 10)) throw new RangeError('Reviewed portrait motions are 1..10');
  if (typeof proceeding !== 'boolean') throw new TypeError('proceeding must be boolean');
  if ((current & 1) === 0 && !proceeding) return { motion: current - 1, reset: true };
  if ((current & 1) !== 0 && proceeding && (original & 1) === 0) return { motion: original, reset: true };
  return { motion: current, reset: false };
}

// Independent, deliberately bounded translation of the font line/width branches.
// No icons, colors, missing glyphs, unusual whitespace, multibyte decoding or >1000-byte text.
export function nativeTextLines(raw, width = 218) {
  if (typeof raw !== 'string' || !/^[A-Z0-9가-힣;!?.,]+$/.test(raw) || raw.length > 120) throw new TypeError('Reviewed plain uppercase/Korean text required');
  if (!Number.isInteger(width) || width < 11 || width > 218) throw new RangeError('Reviewed wrap width is 11..218');
  const lines = []; let items = [], pen = 0;
  const finish = () => { lines.push(items); items = []; pen = 0; };
  for (const char of raw) {
    if (char === ';') { finish(); continue; }
    const advance = char.charCodeAt(0) < 128 ? 7 : 11;
    if (pen + advance - 1 > width) finish();
    items.push({ char, x: pen, advance }); pen += advance;
  }
  finish(); return lines;
}
function nativeWidth(items, width) {
  let sum = 1;
  for (const item of items) { if (sum + item.advance > width) break; sum += item.advance; }
  return sum === 1 ? 0 : sum;
}
export function nativeTextGlyphs(raw, revealed, { width = 218, align = 'right', rightEdge = 230 } = {}) {
  if (!Number.isInteger(revealed) || revealed < 0) throw new RangeError('revealed must be nonnegative');
  if (!['right', 'center', 'left'].includes(align) || !Number.isFinite(rightEdge)) throw new TypeError('Invalid text anchor');
  let left = revealed; const out = [];
  for (const [line, items] of nativeTextLines(raw, width).entries()) {
    const take = items.slice(0, left); left -= take.length;
    const x = align === 'right' ? rightEdge - nativeWidth(items, width)
      : align === 'center' ? 120 - (nativeWidth(take, width) >> 1) : 11;
    for (const item of take) out.push({ char: item.char, x: x + item.x, y: line * 15 });
  }
  return out;
}
export function nativeChoiceInput(n, selection, key, phase = 9) {
  if (![2, 3].includes(n) || !Number.isInteger(selection) || selection < 0 || selection >= n || ![8, 9].includes(phase)) throw new RangeError('Reviewed choice state required');
  if (phase === 8) return { effect: 'ignored', selection, phase };
  if (key === -1 || key === 50) return { effect: 'select', selection: (selection + n - 1) % n, phase };
  if (key === -2 || key === 56) return { effect: 'select', selection: (selection + 1) % n, phase };
  if (key === -5 || key === 53) return { effect: 'confirm', selection, phase: 8 };
  if (key === -16 || key === 55 || key === 57) return { effect: 'notebook', selection, phase,
    target: key === -16 ? 'menu' : key === 55 ? 'character' : 'keyword' };
  return { effect: 'none', selection, phase };
}

export async function loadDialogueChoiceModules(root) {
  const entries = { core: 'src/packs/rop1/application/vm.js', script: 'src/platform/classic/script.js', assets: 'src/resources/assets.js',
    spriteModule: 'src/resources/sprites.js', mapModule: 'src/resources/maps.js', font: 'src/platform/classic/font.js',
    text: 'src/platform/classic/text.js', scene: 'src/platform/classic/scene.js', viewport: 'src/platform/classic/viewport.js',
    background: 'src/platform/classic/background.js', actions: 'src/packs/rop1/application/player-actions.js', choice: 'src/packs/rop1/presentation/ui/native-choice.js',
    choiceHost: 'src/packs/rop1/domain/native-choice-state.js', panels: 'src/packs/rop1/presentation/ui/panels.js' };
  const m = Object.fromEntries(await Promise.all(Object.entries(entries).map(async ([k, p]) => [k, await import(pathToFileURL(resolve(root, p)).href)])));
  const json = name => JSON.parse(readFileSync(resolve(root, `public/assets/${name}.json`), 'utf8'));
  m.manifest = m.assets.loadManifest(json('manifest'), { base: '/' });
  m.sprites = m.spriteModule.loadSprites(json('sprites')); m.mapsJson = json('maps');
  m.bitmapFont = m.font.createBitmapFont(json('font'));
  m.dom = extractHostFunctions(readFileSync(resolve(root, 'tests/native-network-menu.test.js'), 'utf8'), ['stubDoc']);
  return m;
}

export function makeDialogueChoiceHost(host, m, { opcode = 51, text = 'ABCD', faceA = 1, motion = 2, textMode = 'basic', command = null, strings = null } = {}) {
  if (![34, 35, 37, 38, 50, 51].includes(opcode)) throw new RangeError('Reviewed text/choice opcode required');
  const nativePack1 = host?.nativePack1 ?? true;
  const operands = opcode === 35 ? [faceA, motion, 7] : opcode === 37 ? [255, 7]
    : opcode === 50 ? [7, 8, 9, 10, 3, 4, 5] : opcode === 51 ? [7, 8, 9, 3, 4] : [7];
  const map = { id: 900, imageId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command ?? [opcode, ...operands]).toString('hex') }] },
    strings: { entries: strings ?? [[7, text], [8, 'YES'], [9, 'NO'], [10, 'WAIT']].map(([id, value]) => ({ id, text: value })) } };
  const session = new m.core.GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } });
  session.loadMap(900); assert.equal(session.snapshot().error, null);
  // The test helper is a self-contained document factory (no host free
  // variables); compile it directly instead of creating a vm realm.
  const makeDom = new Function(`${m.dom.source}; return stubDoc;`)();
  const dom = makeDom();
  const notices = [], paints = [], panelCalls = [], errors = [], empty = () => {};
  const c = createRop1AuditContext({
    session, maps: new Map([[900, map]]), manifest: m.manifest, sprites: m.sprites, bitmapFont: m.bitmapFont,
    layoutText: m.text.layoutText, resolveInitialBg: m.mapModule.resolveInitialBg, isRoomIdle: m.actions.isRoomIdle,
    imageDimensions: { 0: { w: 240, h: 320 } }, iconItems: [],
    iconAdvances: m.scene.exactIconAdvances(m.assets.groupChildren(m.manifest, 'c/RPT1').slice(0, 9).map(i => i.width)),
    ROP1_HUD_DESCRIPTOR: {}, GAME_PACK: nativePack1 ? {} : { id: 0 },
    dom: { canvas: { width: 240, height: 400, ownerDocument: dom.doc, getContext: () => null,
      addEventListener() {}, removeEventListener() {}, setAttribute() {} },
      panelChoice: dom.root, live: { textContent: '' }, status: { textContent: '' },
      startBtn: dom.doc.createElement('button'), titleBtn: dom.doc.createElement('button'), nextBtn: dom.doc.createElement('button') },
    doc: dom.doc, document: dom.doc, panelChoice: dom.root,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null }, mg: null, paused: false, halt: null,
    screen: 'game', gate: { issue: () => 1, isCurrent: t => t === 1 }, timerRun: { running: false, remainingMs: 0 },
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    // Fresh Pack1 run: no cursor owner, quit-save, title-return or retained playtime pause/checkpoint receipt.
    nativeCursorOwner: null, pendingNativeQuitSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    secondary: null, terminalGo: null,
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0, gameFrame: 0, textRevealMode: textMode,
    lastSnap: session.snapshot(), lastMapId: null, lastDialogueKey: null, lastPlacedMapId: null,
    pendingScriptBgm: null, armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    mapTitleText: () => null,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    notify: t => notices.push(t), pauseWithBoundary: error => { throw error; },
    INSPECT: false, titleMenu: null, profile: null, catalogs: {},
    choiceOwner: null, nativeChoiceLayer: null, choiceLayerKey: null,
    chooseOption: index => panelCalls.push(index), console: { error: e => errors.push(String(e)) },
    liveEl: { textContent: '' }, lastPanelSig: null, menuAcquireQueue: [], secondarySignature: () => null,
    shouldShowEvidencePanels: () => false, syncNativeMenuLayer: empty, syncSecondaryLayer: empty, syncAcquireLayer: empty, syncNativeChoiceLayer: empty,
    unlockAudio: empty, paintOwner: { busy: () => false, reset: empty },
    ports: { createPlayer(src) { return { src, currentTime: 0, play: empty, pause: empty, load: empty,
      removeAttribute(name) { if (name === 'src') this.src = ''; } }; } },
  }, host?.hostModules ?? null);
  for (const k of ['newcycleBtn', 'soundBtn', 'fullBtn', 'pauseBtn', 'bagBtn', 'charsBtn', 'keywordsBtn', 'quicksaveBtn', 'minimapBtn',
    'panelPopup', 'panelNotice', 'panelMinigame', 'panelProfile', 'panelInventory', 'panelTransfer', 'panelChars', 'panelKeywords', 'panelSaves', 'panelMinimap']) {
    c.dom[k] = null; c[k] = null;
  }
  c.runtime.portraits = c.createPortraitTracker({ nativePack1 });
  c.portraits = c.runtime.portraits;
  c.runtime.placedSprites = c.createPlacedSpriteTracker();
  c.placedSprites = c.runtime.placedSprites;
  // The audit paints a supplied synchronous receipt; the browser image-decode
  // barrier is display I/O, so the real Process is driven without awaiting it.
  c.state.screen.nativeFrameLoad = null;
  if (typeof host?.gameStep === 'function') c.gameStep = (token) => host.gameStep(c, token);
  // Legacy negative control: the extracted source with the reviewed
  // `gameFrame > 1000` wrap guard replaced by `false` must expose the
  // unbounded counter without re-running a vm realm.
  if (!host?.hostModules && typeof host?.source === 'string' && host.source.includes('gameFrame = false')) {
    const gameStep = c.api.gameStep;
    c.api.gameStep = (token) => {
      const before = c.state.screen.gameFrame;
      const result = gameStep(token);
      if (before > 1000 && c.state.screen.gameFrame === 0) c.state.screen.gameFrame = before + 1;
      return result;
    };
  }
  if (host?.overrides && typeof host.overrides === 'object') {
    for (const [name, value] of Object.entries(host.overrides)) c[name] = value;
  }
  c.renderGame = token => {
    if (!c.gate.isCurrent(token)) return;
    const scene = c.buildSceneState(c.lastSnap), glyphs = []; let pixels = 0;
    const ctx = { fillStyle: '#fff', fillRect() { pixels++; } };
    const font = { ...m.bitmapFont, drawGlyph(context, char, x, y, color) {
      glyphs.push({ char, x, y }); return m.bitmapFont.drawGlyph(context, char, x, y, color);
    } };
    const result = scene.text ? m.text.drawLaidOutPage(ctx, font, scene.text.page, scene.text.x, scene.text.y) : { drawn: 0 };
    const row = { wait: c.lastSnap.wait, revealed: c.revealShown, glyphs, pixels, drawn: result.drawn,
      frame: scene.frame !== null, arrow: scene.arrow !== null, textOrigin: scene.text ? { x: scene.text.x, y: scene.text.y } : null,
      faceParts: scene.face ? plain(scene.face.partsExpr) : null };
    paints.push(row); c.syncChrome(); if (errors.length) throw new Error(errors.join('\n')); return row;
  };
  c.processEffects(session.drainEffects(), 1);
  return { ctx: c, session, dom, paints, notices, panelCalls, errors,
    paint: () => c.renderGame(1), step: () => { c.state.screen.nativeFrameLoad = null; c.gameStep(1); return paints.at(-1); } };
}

export function replayCaption(host, m, raw, opcode = 38) {
  const h = makeDialogueChoiceHost(host, m, { opcode, text: raw }), c = h.ctx;
  h.paint(); const count = c.flatPageItems(c.pagesCache.pages[0]).length, rows = [];
  for (let shown = 0; shown <= count; shown++) {
    c.revealShown = shown; const row = h.paint();
    const actual = row.glyphs.map(g => ({ ...g, y: g.y - row.textOrigin.y }));
    const expected = nativeTextGlyphs(raw, shown, { align: opcode === 38 ? 'right' : opcode === 34 ? 'center' : 'left' });
    rows.push({ shown, equal: same(expected, actual), expected, actual, pixels: row.pixels });
  }
  return { raw, opcode, rows, glyph_count: count };
}

export function replayPortrait(host, m, faceA, motion) {
  const h = makeDialogueChoiceHost(host, m, { opcode: 35, faceA, motion }), c = h.ctx;
  h.paint(); const n = c.flatPageItems(c.pagesCache.pages[0]).length;
  let current = motion; const rows = [];
  for (const proceeding of [true, false, false, true]) {
    // This is an explicitly synthetic portrait-state projection, not a
    // typewriter/physical-input replay. Keep visible items and their raw
    // source range consistent; the native sequence oracle remains separate.
    const page = c.pagesCache.pages[c.pageIndex], items = c.flatPageItems(page);
    c.revealShown = proceeding ? 1 : n;
    c.pagesCache.nativePagePending = false;
    c.pagesCache.nativeRawOffset = proceeding
      ? items[0].rawIndex + (items[0].char?.length ?? 1) : page.rawEnd;
    const step = nativePortraitStep(motion, current, proceeding); current = step.motion;
    // Each proceeding replays a distinct native main-frame tick; Pack1's
    // expressionFor advances only when gameFrame differs from the last paint.
    c.gameFrame += 1;
    const row = h.paint(), expected = plain(m.spriteModule.directionParts(m.sprites.get(`s/RCC${faceA % 10}`), current, 0, 1));
    rows.push({ proceeding, native_motion: current, native_frame_reset: step.reset, expected, actual: row.faceParts, equal: same(expected, row.faceParts) });
  }
  return { faceA, motion, rows };
}

export function replayChoiceBody(host, m, { opcode = 51, textMode = 'basic', warm = 'fresh' } = {}) {
  if (!['fresh', 'same-key', 'same-key-full', 'different-key'].includes(warm)) throw new RangeError('Unknown prior page control');
  const h = makeDialogueChoiceHost(host, m, { opcode, textMode }), c = h.ctx;
  if (warm !== 'fresh') {
    const previous = { ...c.lastSnap, wait: 'dialogue', dialogue: { ...c.lastSnap.dialogue, textId: warm.startsWith('same-key') ? 7 : 6 } };
    c.pagesForDialogue(previous, m.scene.dialogueLayout(previous, false)); c.revealShown = warm === 'same-key-full' ? 4 : 2;
    c.lastMapId = previous.mapId; // A prior textbox in the SAME already-entered room, not a fresh room load.
  }
  h.paint(); const initial = h.paints.at(-1); for (let tick = 0; tick < 12; tick++) h.step();
  return { input: { opcode, textMode, warm }, initial, final: h.paints.at(-1),
    reveal_history: h.paints.map(p => p.revealed), owner_live: c.choiceOwnerLive(), legacy_hidden: c.panelChoice.hidden,
    native_basic_revealed_after_12: 4, normal_dialogue_control: opcode === 37,
    body_advance_missing: opcode !== 37 && h.paints.at(-1).revealed < 4 };
}

export function replayChoiceFallback(host, m, failure = null) {
  const h = makeDialogueChoiceHost(host, m), c = h.ctx;
  if (failure === 'request') c.choiceRequestFor = () => { throw new Error('controlled request failure'); };
  if (failure === 'controller') c.createNativeChoice = () => { throw new Error('controlled controller failure'); };
  c.syncChrome(); const buttons = h.dom.buttons(); for (const button of buttons) button.click();
  return { failure, owner_live: c.choiceOwnerLive(), visible: !c.panelChoice.hidden,
    buttons: buttons.map(b => b.textContent), requested_indices: h.panelCalls,
    wait_after: h.session.snapshot().wait, errors: h.errors };
}

export function replayChoiceKeys(host, m) {
  const codes = [-1, -2, 50, 56, -5, 53, -16, 55, 57, 13, 32, 27], rows = [], aliases = [];
  const fresh = (n, selection, phase) => {
    const owner = m.choice.createNativeChoice({ id: 'audit-key', labels: ['A', 'B', 'C'].slice(0, n) });
    for (let i = 0; i < selection; i++) owner.handleKey('down');
    if (phase === 8) owner.handleKey('confirm'); return owner;
  };
  for (const n of [2, 3]) for (let selection = 0; selection < n; selection++) {
    for (const phase of [9, 8]) for (const key of codes) {
      const got = fresh(n, selection, phase).handleKey(key);
      const actual = { effect: got.effect, selection: got.selection, phase: got.phase, ...(got.target ? { target: got.target } : {}) };
      const expected = nativeChoiceInput(n, selection, key, phase);
      rows.push({ n, selection, phase, key, expected, actual, equal: same(expected, actual) });
    }
    const h = makeDialogueChoiceHost(host, m);
    for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape']) {
      const mapped = h.ctx.keyActionFor({ key, code: '', target: null });
      const actual = fresh(n, selection, 9).handleKey(mapped.action);
      aliases.push({ n, selection, key, mapped: plain(mapped), effect: actual.effect, selection_after: actual.selection });
    }
  }
  return { rows, aliases };
}

export function scanDialogueChoiceCorpus(m) {
  const sites = [], pairs = new Map(); let chunks = 0, instructions = 0;
  for (const map of m.mapsJson.maps) for (const chunk of map.functions.chunks) {
    chunks++; const decoded = m.script.decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id }); instructions += decoded.length;
    for (const ins of decoded) if ([35, 38, 50, 51].includes(ins.opcode)) {
      const operands = [...ins.operands], textId = operands[ins.opcode === 35 ? 2 : 0];
      const text = map.strings.entries.find(e => e.id === textId)?.text;
      assert.equal(typeof text, 'string', `Missing corpus text ${map.id}:${textId}`);
      const site = { map: map.id, chunk: chunk.id, offset: ins.offset, opcode: ins.opcode, operands, textId, text_length: text.length };
      sites.push(site); if (ins.opcode === 35) pairs.set(`${operands[0]}:${operands[1]}`, [operands[0], operands[1]]);
    }
  }
  return { maps: m.mapsJson.maps.length, chunks, instructions, sites, portrait_pairs: [...pairs.values()],
    by_opcode: Object.fromEntries([35, 38, 50, 51].map(op => [op, sites.filter(s => s.opcode === op).length])),
    odd_portrait_sites: sites.filter(s => s.opcode === 35 && (s.operands[1] & 1) && s.operands[0] % 10 !== 0).length };
}

export function replayCorpusChoices(host, m, corpus) {
  return corpus.sites.filter(s => s.opcode === 50 || s.opcode === 51).map(site => {
    const strings = m.mapsJson.maps.find(map => map.id === site.map).strings.entries;
    const command = [site.opcode, ...site.operands], h = makeDialogueChoiceHost(host, m, { opcode: site.opcode, command, strings });
    const snap = h.session.snapshot(); assert.equal(snap.wait, 'select');
    assert.equal(snap.dialogue.textId, site.textId);
    assert.equal(snap.dialogue.rawText, strings.find(s => s.id === site.textId).text);
    assert.deepEqual(snap.select.options.map(o => o.labelText), site.operands.slice(1, site.opcode === 50 ? 4 : 3).map(id => strings.find(s => s.id === id).text));
    h.paint(); const firstPageItems = h.ctx.flatPageItems(h.ctx.pagesCache.pages[0]).length;
    for (let i = 0; i < 12; i++) h.step();
    const last = h.paints.at(-1);
    return { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode, textId: site.textId,
      command_hex: Buffer.from(command).toString('hex'), body_sha256: sha(snap.dialogue.rawText), first_page_items: firstPageItems,
      owner_live: h.ctx.choiceOwnerLive(), legacy_hidden: h.ctx.panelChoice.hidden, glyphs_after_12: last.drawn,
      pixel_calls_after_12: last.pixels, body_remains_empty: firstPageItems > 0 && last.drawn === 0 };
  });
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runDialogueChoiceAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), files = [fileURLToPath(import.meta.url), ...['source-fingerprint.mjs', 'rop1-audio-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs'].map(p => resolve(HERE, p))];
  const hashes = files.map(p => sha(readFileSync(p))), before = measureSource ? fingerprint(root) : null;
  const proof = readDialogueChoiceContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const m = await loadDialogueChoiceModules(root), hostModules = await loadRop1AuditHostModules(root);
  const host = { ...extractHostFunctions(readRop1HostSources(root), HOST_NAMES), root, hostModules };
  const corpus = scanDialogueChoiceCorpus(m);
  const captions = ['ABCD', '가나다라', 'ABCD;WXYZ', 'A'.repeat(40)].map(raw => replayCaption(host, m, raw));
  const anchorControls = [34, 37].map(opcode => replayCaption(host, m, 'ABCD', opcode));
  const portraits = corpus.portrait_pairs.filter(([a]) => a % 10 !== 0).map(([a, b]) => replayPortrait(host, m, a, b));
  const bodies = [];
  for (const opcode of [50, 51, 37]) for (const textMode of ['basic', 'word']) for (const warm of ['fresh', 'same-key', 'same-key-full', 'different-key']) bodies.push(replayChoiceBody(host, m, { opcode, textMode, warm }));
  const keys = replayChoiceKeys(host, m), fallbacks = [null, 'request', 'controller'].map(f => replayChoiceFallback(host, m, f));
  const corpusChoices = replayCorpusChoices(host, m, corpus);
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => sha(readFileSync(p)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const summary = { caption_reveal_cases: captions.flatMap(r => r.rows).length, caption_differences: captions.flatMap(r => r.rows).filter(r => !r.equal).length,
    anchor_control_cases: anchorControls.flatMap(r => r.rows).length, anchor_control_differences: anchorControls.flatMap(r => r.rows).filter(r => !r.equal).length,
    portrait_pairs: portraits.length, portrait_observations: portraits.flatMap(r => r.rows).length, portrait_part_differences: portraits.flatMap(r => r.rows).filter(r => !r.equal).length,
    body_cases: bodies.length, choice_body_under_revealed: bodies.filter(r => r.body_advance_missing).length,
    normal_dialogue_under_revealed: bodies.filter(r => r.normal_dialogue_control && r.final.revealed < 4).length,
    key_cases: keys.rows.length, key_differences: keys.rows.filter(r => !r.equal).length, host_alias_cases: keys.aliases.length, fallback_cases: fallbacks.length,
    corpus_choice_cases: corpusChoices.length, corpus_choice_empty_body: corpusChoices.filter(r => r.body_remains_empty).length };
  return { schema_version: 1, pack: 1, audit_kind: 'dialogue-caption-portrait-choice-body-and-host-policy',
    status: !sealed ? 'INCOMPLETE' : summary.caption_differences || summary.anchor_control_differences || summary.portrait_part_differences
      || summary.choice_body_under_revealed || summary.normal_dialogue_under_revealed || summary.key_differences || summary.corpus_choice_empty_body ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', candidate_ids: CANDIDATE_IDS, source_before: before, source_after: after, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), native_sha256: proof.native.sha256, reviewed_native: proof.reviewed,
    native_face_data: proof.faceData, host_function_lf_sha256: host.hashes_lf, dom_helper_lf_sha256: m.dom.hashes_lf,
    summary, corpus, captions, anchor_controls: anchorControls, portraits, choice_bodies: bodies, choice_keys: keys, fallbacks, corpus_choices: corpusChoices,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Native branch translation and extracted assets, not original CPU execution, APK frames or physical input',
      'Full actual gameStep/buildSceneState/reveal/choice owner/panels helpers run; renderGame is a paint adapter, not the actual asynchronous render transaction',
      'Actual bitmap font and drawLaidOutPage emit glyph pixels into a call recorder; not final composited screenshots or font-asset byte parity',
      'Room geometry inputs, room object/cursor/HUD layers, audio, timers, native accessible layer and device I/O are controlled doubles',
      'Caption oracle only reviews uppercase/digits/Korean/simple punctuation/semicolon, 218px wrapping; not icons, colors, arbitrary encodings or every corpus caption',
      'Portrait pairs come from every decoded op35 site but replay a controlled short body; repeated complete/typing states are supplied, not native frame cadence or normal route proof',
      'Choice body uses a controlled four-glyph question, two/three choices and prior-cache controls; native word-mode exact cadence and full multi-page input are not certified',
      'Every corpus choice command also replays with its original body/labels in an isolated synthetic room; original preceding commands, switches and normal route are not executed',
      'Fallback failures are injected at request/controller factories; DOM click records requested index but does not run the guarded host chooseOption/VM answer',
      'Corpus command locations/parameter pairs are not fresh-game reachability or a count of independent player-visible bugs',
      'Whole dialogue/font/choice surface, other unresolved candidates and full packs remain NOT_PROVEN',
    ] };
}

async function main() {
  let root = process.cwd(), output; const seen = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); if (key === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const result = await runDialogueChoiceAudit(root), json = JSON.stringify(result, null, 2);
  if (output) writeFileSync(output, `${json}\n`, { flag: 'wx' });
  console.log(output ? JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }, null, 2) : json);
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
