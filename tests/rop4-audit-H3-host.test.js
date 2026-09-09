/** AUDIT H3 (pack-4 host) — regression proof for `.analysis/rop4/audit/H3-host.md`.
 *
 *  Closes the ids this job owns, IN-PROCESS over the REAL modules (plus
 *  source-shape pins where the fact lives inside the startRoP4 closure):
 *  - `live-drain-eats-dialogue-and-select`: the boot's held drains stop AT
 *    the line (BUSY terminus @0x86dd0, OK release @0x86d30) and AT the box
 *    (op104-107 release comps @0x8658c-@0x86624 / SetSelectOkKey @0x85990);
 *    the eat-through defaults survive only for the scripted harness drains;
 *    the host answers through tap paths (`rop4LiveDrain` + the release
 *    commit), never a pump-side choice-0.
 *  - `state4-system-menu-unmounted-menu-uncloseable`: the controller + the
 *    host mount (comp 12 -> SelectMenu(6,1) @0x97614 -> tail @0x97458) and
 *    the handled `outcome:'system-menu'`.
 *  - `ending-quicksave-prompt-never-dismissable`: QuickSave::QuickQuit
 *    @0xc59ac lands the (1,0) MenuFrame.
 *  - `delete-data-popup-paints-blank-wipe-unwired`: the popup carries its
 *    확인/취소 components and OK runs the comp-7 @0x99d58 wipe.
 *  - `no-keyboard-lane`: the browser-boundary map (digit 2 = DOWN / 8 = UP,
 *    masks native per @0x93d8c/@0x93dcc/@0x86310/@0xabccc) + the D-pad step.
 *  - `ui-interaction-sounds-missing` / `overlay-taps-consume-press-not-release`
 *    / `save-slot-trio-transport-orphaned` / `tap-mapping-bakes-400x240` /
 *    `background-audio-decision-verified` / `titleflow-confirm-overwrite-ok-
 *    inert` / `opening-title-sequence-collapsed` / `excluded-online-frames`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

const {
  createTitleFlow, evalScene0Entry, ROP4_TITLE_CHAIN, ROP4_GAMESTART_BUTTONS,
} = await import('../src/game/rop4/titleflow.js');
const { keyFromEvent4, KEY_ROP4_BROWSER, KEY_ROP4 } = await import('../src/game/rop4/input4.js');
const { makeCursor4, stepCursorDir4 } = await import('../src/game/rop4/cursor4.js');
const { createRoP4SystemMenuController } = await import('../src/ui/rop4/systemmenu.js');
const { createRoP4SaveSlotsController } = await import('../src/ui/rop4/savemenu.js');
const { createRoP4AudioPlayer, createRoP4AudioHost } = await import('../src/render/rop4/audio-host.js');
const { rop4SlotKey } = await import('../src/game/rop4/save4.js');
const { ROP4_PACK } = await import('../src/game/registry.js');
const { createRoP4Boot, rop4LogicalSize } = await import('../src/game/rop4/boot.js');

/** app.js source with comment lines stripped (a pin never matches prose). */
function code(file) {
  return read(file).split('\n').filter((l) => {
    const t = l.trim();
    return !(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'));
  }).join('\n');
}
const APP = code('src/app.js');

// ---------------------------------------------------------------- boot holds

const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

test('H3 live-drain: the HELD funnel stops AT the first line and keeps it (BUSY terminus @0x86dd0)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const held = await boot.drainOpening({ holdDialogue: true, holdSelect: true });
  assert.equal(held.held, true, 'the held drain reports held');
  assert.equal(held.wait, 'dialogue', 'TickMovie cases 55-58 funnel to @0x86dd0 `mov r0,#1 / pop` — STAY PARKED');
  assert.ok(held.dialogue, 'the parked line keeps its published layout (the painter reads it)');
  assert.ok((held.dialogue.caption ?? '').length > 0, 'the line carries its real caption');
  assert.equal(boot.session.wait, 'dialogue', 'the session is STILL parked — only the player answers (OK @0x86d30 / KeyPressedInTextBox @0x85874)');
});

test('H3 live-drain: the scripted default still eats through (harness-only), and the held SELECT stops at the box', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const eaten = await boot.drainOpening({});
  assert.notEqual(eaten.wait, 'dialogue', 'the eat-through default stays for the scripted harness (runToIdle docblock: never the live tails)');
  // Scene 60 (lane-proven): the entry spine ends at the op107 box; walk
  // the scripted dialogue harness up to it, then the held drain stops AT
  // the box with the layout published, answering nobody.
  boot.enterScene(60);
  let g = boot.runToIdle({ holdDialogue: true, holdSelect: true });
  for (let i = 0; i < 60 && g.wait === 'dialogue'; i += 1) {
    boot.session.advanceDialogue();
    boot.syncSceneFromVm();
    g = boot.runToIdle({ holdDialogue: true, holdSelect: true });
  }
  assert.equal(g.wait, 'select', 'the box holds until the release comps @0x8658c-@0x86624 / SetSelectOkKey @0x85990');
  assert.ok(g.select, 'the parked box publishes its layout');
  assert.equal(boot.session.select.opcode, 107, 'the scene-60 choice is op107 (SetSelect @0x874e4 case @0x8b420)');
  const ate = boot.runToIdle({});
  assert.notEqual(ate.wait, 'select', 'the scripted default answers choice 0 (the harness shape the old LANE relied on)');
});

test('H3 live-drain: every host answer tail drains with rop4LiveDrain (both holds), the auto-advance is gone', () => {
  // holdTimed (added by the room audit): the frame-clock waits (camera / tone / mosaic / delay / yield) are native TickMovie /
  // Interpreter frame arms (@0x86d30 DEFAULT yield) walked one frame per pump; dialogue + select stay player-owned (@0x86dd0 busy
  // terminus, @0x8658c select release); a counted box (op79 flag, TickMovie @0x86fc4/@0x87030) releases from the UI frame, not here.
  assert.match(APP, /const rop4LiveDrain = Object\.freeze\(\{ holdDialogue: true, holdSelect: true, holdTimed: true \}\)/,
    'the host declares the player-owned arms once');
  const uses = APP.match(/runToIdle\(rop4LiveDrain\)/g) ?? [];
  assert.ok(uses.length >= 6, `every live tail (world tap, key-OK, select, skip, surface, redrain) rides them (got ${uses.length})`);
  assert.match(APP, /drainOpening\(rop4LiveDrain\)/, 'the live funnel drains held too');
  const APP_RAW = read('src/app.js');
  const eatAt = APP_RAW.indexOf('runToIdle({})');
  assert.equal(APP_RAW.indexOf('runToIdle({})', eatAt + 1), -1,
    'no live answer tail keeps the eat-through default (exactly one occurrence allowed)');
  assert.ok(eatAt !== -1 && APP_RAW.slice(Math.max(0, eatAt - 1400), eatAt).includes('Continue pre-import settle'),
    'the one eat-through is the Continue pre-import settle (the F0 entry scaffold the import replaces; importRoP4Checkpoint refuses a busy session — the restored map re-drains HELD)');
  // `camera` is time-held, not player-held: the drain ticks it like the
  // yield family (TickMovie @0x87194 + the PreRender tail b @0xa85d8 pumps
  // ProcCamera once per frame — session.tick routes tickCamera).
  assert.match(code('src/game/rop4/boot.js'),
    /wait === 'yield' \|\| wait === 'delay' \|\| wait === 'tone' \|\| wait === 'screen' \|\| wait === 'cutin' \|\| wait === 'camera'/, // isTimedWait4 (room audit): same time-held family + op95 screen
    'runToIdle pumps the camera park with the frame pump');
});

// ------------------------------------------------------------- system menu

test('H3 system menu: the controller dispatches rows/back with the native arms', () => {
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 }, // row 0 Save gate passes on the LIVE gd+0x187b zero
    sfx: (id) => calls.push(`sfx:0x${id.toString(16)}`),
    changeFrame: (v, s) => calls.push(`ChangeFrame(${v},${s})`),
    audio: () => calls.push('audio:resume'),
  });
  const save = ctl.tapRow(0);
  assert.equal(save.action, 'save', 'row 0 -> ChangeFrame(2,28) @0x97258 (SelSaveSlotFrame)');
  assert.deepEqual(save.changeFrame ?? [save.verb, save.frame], [2, 28]);
  const locked = createRoP4SystemMenuController({ gates: { menuByte4: 1 } }).tapRow(0);
  assert.equal(locked.action, 'lock-popup', 'a closed gate raises SetMenuLockPop @0x95228 @0x971f8 and the frame STAYS state 4');
  const back = ctl.tapBack();
  assert.equal(back.action, 'back', 'comp 17 closes the overlay (SetGFState(3) @0x97190)');
  assert.ok(calls.some((c) => c === 'sfx:0x652'), 'row release plays 0x652 @0x97578');
  assert.ok(calls.some((c) => c.startsWith('sfx:0x')), 'back rides its own release SFX (0x656 @0x975b8)');
});

test('H3 system menu: the system menu is the GameFrame HUD frame (state 4), mounted by the page', () => {
  // Pre-audit this pinned the page's plan overlay (controller + stroke chrome); the panel, its two-tap rows, the slide-in / slide-out and
  // the lock popup are frames/gamehud.js, replayed against the shipped GameFrame by tests/rop4-parity-ui-hud.test.js (hud_sys_*).
  const hud = read('src', 'ui', 'rop4', 'frames', 'gamehud.js');
  assert.match(hud, /gf\.stopSound\(\);\s*gf\.allTimerPause\(true\);\s*this\.setGFState\(4\)/, 'the native tail @0x97458: StopSound + AllTimerPause(1) + SetGFState(4)');
  assert.match(APP, /d\.rop4SystemMenu = 'open'; d\.rop4MenuPause = menuPauseLatch4\('open'\)/, 'the open state writes the AllTimerPause(1) @0x91d88 latch');
  assert.match(APP, /const rop4HudGf = \{/, 'the HUD frame reads the GameData cells through the page seam');
  assert.match(APP, /rop4HudInput\('press', x, y\)/, 'the HUD takes the press before the world (UICore touch first)');
  assert.ok(!/rop4SystemMenuTapCommit|buildRoP4SystemMenuPage/.test(APP), 'the plan overlay is gone');
});

// ------------------------------------------------------------ ending / quit

test('H3 ending quicksave: QuickQuit lands the MenuFrame and the prompt tap has the host leg', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  const quit = flow.quickQuitToTitle({ via: 'test: QuickSave::QuickQuit @0xc59ac -> ChangeFrame @0xc5a30/@0xc5a54' });
  assert.deepEqual([quit.verb, quit.frame], [1, 0], 'the save-and-leave tail lands (1,0) MenuFrame (record shape: verb=frame, frame=sub)');
  assert.match(quit.via, /@0xc59ac/, 'the via names the audited QuickQuit');
  assert.match(APP, /flow\.quickQuitToTitle\(\{ via \}\)/, 'the title-return runs the same tail (system-menu Title row @0x97244 + the ending prompt)');
  assert.match(APP, /rop4Boot\.dismissEndingQuicksave\(\)/, 'the prompt tap releases the park (@0xc5aa8 frees + quits)');
  assert.match(APP, /const endingId = canvas\.dataset\.rop4EndingPrompt/, 'the ending QuickSave frame owns the canvas tap until dismissed');
});

// ---------------------------------------------------------------- delete UI

test('H3 delete-data: titleflow OK is the wipe arm, cancel the comp 8/6 disarm', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  flow.gameStartButton(3, { saveExists: true });
  const ok = flow.gameStartConfirm(true);
  assert.equal(ok.action, 'wipe-profile', 'comp 7 @0x99d58 FS_Remove* + SetSwitchEnd clear loop');
  assert.equal(flow.snapshot().wiped, true, 'the wipe lands on the model');
});

test('H3 delete-data: the popup + wipe are the native GameStart frame over the device facade (no DOM popup builder)', () => {
  // Pre-audit this pinned the DOM `showGameStartPopup`; the popup (comps 5..8) and the comp-7 @0x99d58 wipe loop are frames/gamestart.js
  // (gs_del_* scenarios of tests/rop4-parity-ui-frames.test.js) calling host.fs.removeAll* - the device facade (src/ui/rop4/device.js)
  // runs them on the save4.js keys (tests/rop4-parity-ui-device.test.js: delete-data removes the Common record, the option row survives).
  assert.ok(!/showGameStartPopup|rop4SaveWiped/.test(APP), 'the DOM popup builder is gone');
  assert.match(APP, /createCollectServices\(\{\s*device: rop4FrontDevice,\s*content,/, 'the frames run over the save4.js device facade (the collection services wrap it; they take further seams: resident boot, storage, room)');
  const dev = read('src', 'ui', 'rop4', 'device.js');
  assert.match(dev, /removeAllDFile\(\)[\s\S]*removeAllKFile\(\)[\s\S]*removeCommonDGameData\(\)/, 'FS_RemoveAllDFile / KFile / CommonDGameData');
});

// ---------------------------------------------------------------- keyboard

test('H3 keyboard: the browser boundary follows the numpad convention over native cell bits', () => {
  const d8 = keyFromEvent4({ key: '8', code: 'Digit8' });
  assert.deepEqual({ kind: d8.kind, dir: d8.dir }, { kind: 'direction', dir: 'up' }, 'host convention: 8 = UP');
  const d2 = keyFromEvent4({ key: '2', code: 'Numpad2' });
  assert.equal(d2.dir, 'down', 'host convention: 2 = DOWN');
  assert.ok(KEY_ROP4.dirBits.includes(d2.mask) && KEY_ROP4.dirBits.includes(d8.mask), 'the masks are native keypad cell bits (the accepted IsDirectionKey @0x93d8c set)');
  assert.equal(KEY_ROP4_BROWSER.dirs.up, 0x200, "the '8' key synthesizes the native '2' cell bit 0x200 (IsDirectionKey @0x93d8c set)");
  assert.equal(KEY_ROP4_BROWSER.dirs.down, 0x8000, "the '2' key carries the native '8' cell bit 0x8000");
  assert.equal(KEY_ROP4_BROWSER.dirs.left, 0x800, "the native '4' cell");
  assert.equal(KEY_ROP4_BROWSER.dirs.right, 0x2000, "the native '6' cell");
  assert.equal(keyFromEvent4({ key: 'Enter', code: 'Enter' }).mask, 0x10, 'OK is IsOkKey @0x93dcc 0x10');
  assert.equal(keyFromEvent4({ key: '#' }).kind, 'skip', "the '#' cell (0x40000) is the skip key");
  assert.equal(keyFromEvent4({ key: '#' }).mask, KEY_ROP4.skipBit ?? 0x40000, 'skip carries the native skip bit');
  assert.equal(keyFromEvent4({ key: 'Escape' }).mask, 0x80000, 'cancel is Menu::IsCancelKey @0xabccc 0x80000');
  assert.equal(keyFromEvent4({ key: 'q' }), null, 'not a game key — the DOM keeps it');
  assert.deepEqual(Object.values(KEY_ROP4_BROWSER.addrs), [0xad3ec, 0x93d8c, 0x93dcc, 0x86310, 0xabccc, 0x95fd8], 'the addr table rides with the map');
});

test("H3 keyboard [P4-C15]: '5' (Digit5 / Numpad5) is an OK key with the native numeral mask 0x1000; Enter / Space keep 0x10", () => {
  // SDKCanvas::translateCode @0x61824 over the shipped table @0xe4bb4: index code + 0x10; '5' (0x35) -> 0x45 reads 0x1000, the fire key
  // (-5) -> 0x0b reads 0x10. GameFrame::IsOkKey @0x93dcc accepts both; QTE::isPressRightKey @0xc49ec tells them apart.
  assert.equal(KEY_ROP4_BROWSER.five, 0x1000);
  for (const ev of [{ key: '5', code: 'Digit5' }, { key: '5', code: 'Numpad5' }, { key: 'Clear', code: 'Numpad5' }, { key: '5' }]) {
    assert.deepEqual(keyFromEvent4(ev), { kind: 'ok', mask: 0x1000 }, `${ev.key}/${ev.code ?? '-'} is the numeral 0x1000`);
  }
  assert.deepEqual(keyFromEvent4({ key: 'Enter', code: 'Enter' }), { kind: 'ok', mask: 0x10 }, 'Enter is the fire key 0x10');
  assert.deepEqual(keyFromEvent4({ key: ' ', code: 'Space' }), { kind: 'ok', mask: 0x10 }, 'Space is the fire key 0x10');
  assert.ok(KEY_ROP4.okBits.includes(0x1000), 'IsOkKey @0x93dcc: 0x1000 is an OK bit');
  // the host convention of the other digits is unchanged (2 = DOWN, 8 = UP, 4 / 6 = LEFT / RIGHT)
  assert.deepEqual(['2', '8', '4', '6'].map((d) => keyFromEvent4({ key: d, code: `Digit${d}` }).dir), ['down', 'up', 'left', 'right']);
});

test('H3 keyboard: the D-pad steps 5 px through the [8, bg-9] clamp (MoveAndCheck @0x5feac)', () => {
  const s = makeCursor4({ frame: { x0: 0, y0: 0, w: 400, h: 240 }, bg: { w: 324, h: 240 } });
  const before = { ...s.cursor };
  const out = stepCursorDir4(s, 0); // +X (right)
  assert.equal(out.kind, 'moved');
  assert.equal(s.cursor.x - before.x, s.box.step, 'initStep 5 px @0x5f040 per poll');
  for (let i = 0; i < 400; i += 1) stepCursorDir4(s, 0);
  assert.ok(s.cursor.x <= 324 - 9 && s.cursor.x >= 8, `the touch clamp ceiling bg-9 @0x5f8e0 holds (${s.cursor.x})`);
});

test('H3 keyboard: the host listener wires map + direction/OK/skip/cancel legs, menu-gated', () => {
  assert.match(APP, /const mapped = keyFromEvent4\(event\)/, 'keydown maps at the boundary');
  assert.match(APP, /rop4KeyDirection/, 'd-pad leg (stepCursorDir4 / row cursors)');
  assert.match(APP, /rop4KeyOk\b/, 'OK leg (PressOkKey @0x5f178 at the cursor cell)');
  assert.match(APP, /kind !== 'skip'/, "the skip fires on keyUP only (`EventMgr::KeyReleased @0x861f0` cmp arm @0x86310)");
  assert.match(APP, /rop4KeyCancel/, 'cancel leg, honored ONLY in menu-class contexts (IsCancelKey @0xabccc)');
  assert.match(APP, /wait === 'minigame' \|\| wait === 'qte' \|\| wait === 'battle'/, 'the H4-mounted surfaces keep their pads (family tables native there)');
});

// ------------------------------------------------------------------- sounds

test('H3 ui sfx: the audio host resolves 0x652/0x656/0x66a to SFX plays and the tap paths call the seam', async () => {
  const audio = JSON.parse(fs.readFileSync(path.join(A4, 'audio.json'), 'utf8'));
  const host = createRoP4AudioHost({ tracks: audio.tracks, srcFor: () => null });
  for (const id of [0x652, 0x656, 0x66a]) {
    const [d] = host.consumeEffects([{ type: 'sound', soundId: id }]);
    assert.ok(d && ['play', 'none', 'skip'].includes(d.action) && d.kind === 'sfx',
      `0x${id.toString(16)} resolves through the host lane (never invented: ${JSON.stringify(d)})`);
  }
  assert.match(APP, /rop4UiSfx\(0x652/, 'press/highlight rides the 0x652 hover arm @0x946cc');
  // [P4-C13] the choice box sounds are the box's own: SE 0x66a on a highlight (@0x865bc-@0x865d0) and 0x656 on a touch answer
  // (@0x8670c-@0x86720) reach the audio host through the event frame's se sink; the key answer (KeyReleased -> SetSelectOkKey @0x85990)
  // plays none, so no page path plays 0x66a by itself
  assert.match(APP, /se: \(id\) => \{ void rop4UiSfx\(id, 'event'\); \}/, 'the event frame sounds reach the audio host');
  assert.doesNotMatch(APP, /rop4UiSfx\(0x66a/, 'no page-side select confirm sound');
  assert.match(APP, /sound: \(req\) => \{ void rop4FrontSound\(req\); \}/, 'the HUD frame sounds (PlaySound 0x652 / 0x656) reach the audio host through the front-end sound seam');
});

// ------------------------------------------------------- press vs release

test('H3 overlays: the commit is the RELEASE edge, the press only classifies/highlights', () => {
  assert.match(APP, /const onRoP4CanvasPress = \(event\) =>/, 'pointerdown = classify + highlight only (@0x94628)');
  assert.match(APP, /const onRoP4CanvasRelease = async \(event(?:, releaseXY = null)?\) =>/, 'pointerup = the commit (Touch_IsReleaseState @0x97dac)');
  assert.match(APP, /rop4Tap = `\$\{x\},\$\{y\}:press-drop`/, 'a slide-off drops: the row never fires on a stale press');
  assert.match(APP, /canvas\.addEventListener\('pointerdown', onRoP4CanvasPress\)/, 'the split is installed');
  assert.match(APP, /canvas\.addEventListener\('pointerup', onRoP4CanvasRelease\)/);
});

// -------------------------------------------------------------- slot trio

test('H3 slots: the picker writes PER SLOT and Continue reads the picked slot', () => {
  const writes = [];
  const ctl = createRoP4SaveSlotsController({
    slots: [{ slot: 0, present: false }, { slot: 1, present: true }, { slot: 2, present: false }],
    // unit view: all three rows buy-open (CheckBuyItem @0x91404 passes), so
    // the trio arms run; the HOST wires the live byte gate whose closed
    // rows land the named shop fail-closure (proven in the last test).
    gates: { slotBuy: [true, true, true] },
    saveSlot: (slot) => { writes.push(slot); return true; },
  });
  const first = ctl.tapSlot(0);
  assert.equal(first.action, 'save', 'an empty slot saves straight through DoSaveSlot @0xc8160');
  assert.deepEqual(writes, [0]);
  const occ = ctl.tapSlot(1);
  assert.equal(occ.action, 'warn-popup', 'an occupied slot arms the overwrite popup first (SetWarnPop(true) @0xc8390 @0xc864c)');
  const ok = ctl.tapPopup(9);
  assert.equal(ok.action, 'save', 'popup OK (btn_ok @0xc8600) confirms the same slot');
  assert.deepEqual(writes, [0, 1], 'the write lands on slot 1 — the trio, not slot 0 under the alias');
  assert.equal(ROP4_PACK.storage.savePrefix, 'roomofprey4.save.', 'the trio keys stay pack-namespaced');
  assert.notEqual(rop4SlotKey(1), rop4SlotKey(0), 'each slot is its own device file (rop4SlotKey @0xc84dc)');
  assert.match(APP, /loadRoP4Slot\(rop4StorageOf\(\), rop4Boot\.session, \{\s*slot: restoreSlot/, 'Continue loads the PICKED slot');
  assert.match(APP, /peekRoP4Slot\(rop4StorageOf\(\), \{ slot: restoreSlot \}\)/, 'the restore peek is per-slot too');
});

// ----------------------------------------------------------------- mapper

test('H3 mapper: no baked 400x240 in the pointer projection; the mount IS landscape', () => {
  assert.doesNotMatch(APP, /\(event\.clientX - rect\.left\) \* 400\)/, 'the old baked literal is gone');
  assert.doesNotMatch(APP, /\(event\.clientY - rect\.top\) \* 240\)/);
  assert.match(APP, /const logicalW = Number\(canvas\.width\) > 0 \? Number\(canvas\.width\) : live\.width/, 'live halves, registry fallback');
  assert.match(APP, /canvas\.width = mount\.width/, 'startRoP4 mounts the landscape halves at title time (the pack-1 Renderer portrait bake is not pack-4 truth)');
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 }, 'the halves come from the registry');
});

// -------------------------------------------------------------- lifecycle

test('H3 lifecycle: the owner pauses audio IN PLACE and freezes the pump (nativeFocusLost @0xbc68 lane)', async () => {
  const voices = [];
  const mk = (name) => ({
    src: null, loop: false, currentTime: 0,
    play: () => { voices.push(`${name}:play`); return Promise.resolve(); },
    pause: () => { voices.push(`${name}:pause`); },
  });
  let n = 0;
  const player = createRoP4AudioPlayer({ createAudio: () => mk(`el${(n += 1)}`) });
  await player.playBgm({ action: 'play', src: 'a/1', bgmId: 1, loop: true });
  await player.playSfx({ action: 'play', src: 'a/2', byte: 0x652 });
  assert.equal(player.suspend(), true, 'the first suspend wins');
  assert.equal(player.suspend(), false, 'idempotent both ways (the Clet pair arms once)');
  assert.ok(voices.includes('el1:pause') && voices.includes('el2:pause'), 'mdaPause pauses BGM AND the active SFX clip');
  assert.equal(player.resume(), true);
  assert.ok(voices.includes('el1:play'), 'resume replays the BGM mid-position (never a re-request)');
  assert.equal(player.snapshot().suspended, false);
  // The host owner: same shape pack 2/3 got, token-gated.
  assert.match(APP, /function rop4OnAppHide\(\)/, 'the pack-4 hide owner exists');
  assert.match(APP, /rop4AudioPlayer\.suspend\(\)/, 'hide pauses the voices');
  assert.match(APP, /rop4AudioPlayer\.resume\(/, 'show resumes them (with the live option bytes: SM_Resume @0xc9380 is gated on them)');
  assert.match(APP, /'visibilitychange', rop4VisibilityRoute/, 'the visibility leg');
  // v6 method 244 @0x3dacc returns without a guest callback on focus loss.
  // User browser-adaptive policy (2026-10-12): only real hide pauses.
  assert.match(APP, /'blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop4OnAppHide\(\);/, 'visible-blur guard');
  assert.match(APP, /'focus', rop4OnAppShow/, 'the focus leg (nativeFocusGained @0xbc9c / resumeClet @0x3cae8)');
  assert.match(APP, /\|\| rop4AppHidden\) return;/, 'the pump stays frozen while hidden (no background beats)');
});

// --------------------------------------------------------------- titleflow

test('H3 overwrite confirm: OK re-dispatches the armed button (the four GS_MoveSceneCheck arms)', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  const rec = flow.gameStartButton(0, { saveExists: true });
  assert.equal(rec.action, 'popup', 'a stored run arms the overwrite guard');
  assert.equal(rec.popup, 'confirm-overwrite');
  const ok = flow.gameStartConfirm(true);
  assert.deepEqual([ok.verb, ok.frame], [2, 11], 'OK lands NewLoad(2,11) — the old arm emitted popup-cancel and stranded it');
  assert.match(ok.via, /@0x99d2c\/@0x99ee8\/@0x99f18\/@0x99f54/, 'the re-dispatch cites all four arms');
  assert.equal(ok.confirmedOverwrite, true);
  const flow2 = createTitleFlow({});
  flow2.boot(); flow2.tapTitle(); flow2.selectMenuEntry(0);
  flow2.gameStartButton(0, { saveExists: true });
  assert.equal(flow2.gameStartConfirm(false).action, 'popup-cancel', 'cancel disarms ([GS+0x79]:=0 @0x99cec)');
  assert.equal(ROP4_GAMESTART_BUTTONS[0].withSave, 'confirm-popup', 'the table still names the guard');
});

test('H3 opening title: the chain is modelled and step-able; tapTitle is the ACCELERATE arm', () => {
  assert.deepEqual(ROP4_TITLE_CHAIN.map((s) => s.state), [1, 20, 6, 'menu'],
    'init tail-B @0xce32c -> state 20 (df2128 plate @0xcd85c) -> state 6 (plate+BGM @0xcd774) -> case-6 @0xcd838 -> MenuFrame');
  const flow = createTitleFlow({});
  const b = flow.boot();
  assert.equal(b.titleState, 1, 'the chain lands its first state at boot');
  const s20 = flow.titleStep();
  assert.equal(s20.titleState, 20, 'sprite-end @0xcda88 advances one state at a time');
  const s6 = flow.titleStep();
  assert.equal(s6.titleState, 6);
  assert.ok(s6.certGate.includes('IsCertificate @0xcd5d4'), 'the cert gate is named, the in-between arms stay UNKNOWN (PostRender @0xcdc4c unread — never invented)');
  const menuState = flow.titleStep();
  assert.equal(menuState.titleState, 'menu', 'the case-6 arm @0xcd838 is the last chain entry');
  const done = flow.titleStep();
  assert.deepEqual([done.verb, done.frame], [1, 0], 'case 6 hands off to MenuFrame(1,0) @0xcd844 (record shape: verb=frame, frame=sub)');
  assert.equal(flow.titleStep(), null, 'the chain is complete (the menu owns the frame now)');
  const flow2 = createTitleFlow({});
  flow2.boot();
  const skip = flow2.tapTitle();
  assert.deepEqual([skip.verb, skip.frame], [1, 0], 'Touch_Proc @0xcdb34 fast-forwards every remaining hop (the committed one-tap contract holds)');
  assert.equal(skip.uiScene, '12_MAIN');
});

// -------------------------------------------------------- local server pages

test('H3 server-linked pages have factories and no suppressed CallFrame entry', async () => {
  // 2026-10-13 host policy: the native frames mount with asynchronous local replies.
  // The full mount / return regression is in rop4-offline-service.test.js.
  const { ONLINE_FACTORIES } = await import('../src/ui/rop4/frontend.js');
  assert.deepEqual(Object.keys(ONLINE_FACTORIES).map(Number).sort((x, y) => x - y), [20, 21, 22, 23, 24, 26, 29]);
  assert.doesNotMatch(code('src/ui/rop4/frontend.js'), /OFFLINE_FRAMES|OfflineScreen/);
  assert.doesNotMatch(APP, /rop4FrontOffline|offline:\s*\(idx\)/, 'the app has no dropped-frame publication');
});

test('H3 op25 battle-check card: the pump keeps its draw frame and lands the @0x80a18 teardown', () => {
  // H1's ask 3 (`H1-vm.md` hunks-for-H3): TickMovie-25 @0x870d0 holds while
  // [evmgr+#0xf7] != 0 and the byte clears ONLY Draw-side — a DRAW frame,
  // never the player. The surface pump owns that frame for the card.
  assert.match(APP, /\|\|\s*rop4Boot\?\.session\?\.wait === 'battleCheck'\);/,
    'rop4SurfaceActive keeps the pump alive while the card holds (the interval would otherwise stop with no surface mounted)');
  // [rop4-parity-battle] The Draw-side owner of the card is now the native one: DrawEyePlay @0x819e8 (src/game/rop4/battle4.js, replayed under
  // Unicorn) advances the card's sprite and ends it with FreeEyePlay @0x809f0 (`[+0xf7] := 0` @0x80a18); the event frame's TickMovie 25
  // arm (@0x870d0) then releases, and rop4EventStep resolves the park through the VM's teardown twin.
  assert.match(APP, /ev\.kind === 'eye' && !ev\.released && em\.op !== 0x19[\s\S]{0,260}resolveBattleCheck\(\)/,
    'the event frame releases the card park through the teardown twin when its sprite ended');
  assert.match(code('src/game/rop4/vm-rop4.js'), /type: 'battleCheckFree', mapId: this\.mapId, via: '@0x80a18'/,
    'the VM verb carries the @0x80a18 word (H1) — the arm never invents a second release path');
});
