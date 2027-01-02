export const meta = {
  name: 'rop1-full-audit',
  description: 'Pack-1 full inspection: batched adversarial verification, independent high-risk votes, source-drift detection and fail-closed accounting',
  phases: [
    { title: 'Snapshot', detail: 'fingerprint the frozen source once before the audit' },
    { title: 'Audit', detail: 'one agent per pack-1 surface: port code vs native ELF words' },
    { title: 'Verify', detail: 'adversarial re-derivation in same-surface batches; blocker/major findings get an independent second vote' },
    { title: 'Seal', detail: 'fingerprint the source again and reject any drift' },
  ],
}

// This workflow is intentionally project-local. Launch it with the repository
// root as the working directory; no user-profile or temporary-file paths are
// required. Four concurrent jobs keeps the provider below the failure rate seen
// in the original 21-wide run while retaining useful parallelism.
const REPO = '.'
const NATIVE_BIN = '.analysis/rop4/native/libroomofprey1.arm32'
const NATIVE_TOOL = 'node tools/rop-audit/run-native-elf.mjs'
const FINGERPRINT_TOOL = 'node tools/rop-audit/source-fingerprint.mjs --pack 1'
const FINDER_WORKERS = 4
const VERIFIER_WORKERS = 4
const VERIFIER_BATCH_SIZE = 4
const RETRIES = 1

const COMMON = `
## Mission
You are auditing the web port of 검은방 1 (Room of Prey 1, "pack 1" / RoP1) against the ORIGINAL Android game.
Your job is to FIND AND REPORT DIFFERENCES between the port and the original. You do not fix anything.

## HARD RULES (violating any of these ruins the run)
1. NEVER open, view, read or attach ANY image with a vision/image tool. It kills the session with a hard 400.
   Judge visuals from code, geometry numbers, and the native drawing calls only.
2. READ-ONLY. Do NOT edit, create or delete any project file.
   Do NOT run git add / git commit / git stash / git checkout. Reading, grepping and disassembling is all you need.
3. Do not run \`npm test\` or \`node --test tests/*.test.js\` (the glob). You MAY run one named suite
   (\`node --test tests/<name>.test.js\`) if a tally would settle a question, but prefer reading the test source.
4. Timebox yourself. Breadth first: it is better to check 20 things at normal depth than 3 exhaustively.
   Prefer reading the native words over running anything.

## The original: the native binary, and how to read it
The shipped Android library is \`${REPO}/${NATIVE_BIN}\` (ELF, arm32, WITH a symbol
table - real function names like \`Map_setFocusObject\`, \`MiniGame_Dry_getBackMotion\`, \`_cEvtObj\`).
A project-local helper is already written and verified for you. Run it FROM THE REPO ROOT:

  ${NATIVE_TOOL} --bin ${NATIVE_BIN} sym Map_set
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} dis 0x4f3cc 60
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} at 0x4fc60
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} xref 0x346d4
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} table 0x4f3e0
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} got 0x4f3dc 0x4f544
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} str Map_set
  ${NATIVE_TOOL} --bin ${NATIVE_BIN} read 0x8ba30 4

Jump tables are PC+8: for \`addls pc,pc,rN,lsl#2\` at A the table base is A+8 and the word at A+4 is the
out-of-range DEFAULT arm, not case 0. The \`table\` subcommand already applies this - trust it over hand arithmetic.

## Prior work you must use, and must not simply repeat
\`${REPO}/.analysis/rop1/*.md\` holds earlier audits (surface-census.md, crossaudit.md, contentaudit.md,
defect-classes-faithful.md, title-paint-faithful.md, dialogue-faithful.md, audio-faithful.md,
itemuse-gameover-faithful.md, notebook-minimap-faithful.md, menu-options-faithful.md, choice-surface.md,
static-reach.md, routes-gap.md, frozen-route.md, timer-gate.md and several recent fix records).
\`${REPO}/.analysis/PORT-STATUS.md\` is a cross-pack synthesis. Read what is relevant to YOUR surface first:
it tells you what was already compared and where the earlier passes stopped. Two warnings:
 - those records can be STALE or WRONG. If a record contradicts the binary, the binary wins; say so in your finding.
 - a difference that is already documented is still a difference. Report it, with \`already_known\` naming the record.
The committed tests under \`${REPO}/tests/\` encode what the port claims is faithful; a test asserting behaviour X is
evidence the port MEANT X, never evidence that X matches the original. Check the claim against the binary.

## What counts as a finding
Anything a player of the original would notice as different, plus anything provably different in the model behind it:
missing surfaces, wrong geometry/colour/order/timing, wrong or absent logic, extra behaviour the original never had,
content that is absent, inputs that do nothing. Classify each one:
 - \`native-divergence\`: the port implements it but differently from the binary (give both words).
 - \`missing-feature\`: the original does it, the port does not do it at all.
 - \`extra-behaviour\`: the port does something the original never did (and it is NOT a deliberate web adaptation).
 - \`host-adaptation\`: a browser-necessary difference (keyboard aliases, CSS scaling, DPR, touch). Report these too,
   but mark them so - they are decisions, not defects.
Severity: \`blocker\` (blocks progress / crashes / makes a scene unplayable), \`major\` (clearly wrong to a player),
\`minor\` (small visual/timing/logic slip), \`cosmetic\`.
Be exact. Every finding must carry a native address (or the symbol + why no address applies) and a port \`file:line\`.
Vague findings ("the menu may be off") are worse than no finding - drop them.
Do NOT report a difference you cannot support with both sides read. If unsure, set confidence \`low\` and say what is missing.

## Source identity
The orchestrator fingerprints the isolated source tree before and after the complete run. Do not run the expensive
fingerprint command yourself. Judge only the current frozen working tree, never edit it, and never revert or "clean"
anything. If you observe a changing file, report it in coverage/not_checked (finder) or return UNCERTAIN (verifier).
`

const DIMENSIONS = [
  {
    key: 'vm-functions',
    title: 'Script VM: function opcodes',
    brief: `The script function dispatcher. Native: \`EventMgr_onFunctions @0x388a0\` (jump table base 0x388c4, default
arm 0x389b8) - decode the whole table with the \`table\` subcommand, then read EVERY case arm. Each arm reads its
operands through Token_get (count matters) and calls a named routine. Port: \`src/game/vm.js\` \`execute()\`'s
\`switch (ins.opcode)\`, plus operand widths in \`src/game/script.js\` (\`decodeFunctionChunk\`, \`functionWidths\`).
Compare, opcode by opcode: operand count and signedness; which routine is called; what state it writes; whether it
blocks (sets a wait) or continues; the skip-mode arm (\`movieSkip @0x37a5c\`); the halt/unsupported arms. Report every
opcode where the port's semantics, operand handling, wait behaviour or skip behaviour differs, and every opcode the
native has that the port halts on (or vice versa). Also check the dispatcher's own contract: the return-value
convention (continue vs stop) at 0x39064/0x39068/0x3906c.`,
  },
  {
    key: 'vm-conditions',
    title: 'Script VM: condition opcodes',
    brief: `Native \`EventMgr_onConditions @0x38cc8\` (table base 0x38ce0, default 0x38d40) and the condition-chunk
decoder. Port: \`src/game/vm.js\` condition evaluation + \`src/game/script.js\` \`decodeConditionChunk\`/widths, and the
switch/flag banks in \`src/game/state.js\`. Compare each condition opcode: operands, the bank it reads, the comparison,
the true/false effect on the chunk pointer. Pay attention to the switch/situation banks (\`GameData_setSwitchSitu\`,
\`initSwitch @0x3bbd8\`), item-held tests, map/flag tests, and any condition the port treats as always-true/false.`,
  },
  {
    key: 'room-draw',
    title: 'Room rendering: drawMap layer order and object painting',
    brief: `Native \`drawMap @0x4f71c\` (size 3448) end to end, plus the object painters \`drawTObj @0x511a0\`,
\`drawBObj @0x5111c\`, \`drawDObj @0x51224\`, \`drawEvtObj @0x3a358\`, \`drawAniObj @0x3a21c\`, \`loadObject @0x512a8\`,
\`getObjImgIdx @0x4edbc\`, and \`Objects_setShow @0x5a5d4\`. Port: \`src/platform/classic/classic-renderer.js\` / \`src/platform/classic/scene-plan.js\` (\`paintMap\`, \`paintCursor\`,
\`paintMapEffect\`), \`src/render/background.js\`, \`src/render/scene.js\`, \`src/render/viewport.js\`
(\`worldToScreen\`, \`viewportGeometry\`). Compare: the exact draw ORDER of background / bottom objects / sprites /
top objects / doors / cursor / effects / masks / HUD; which object kinds are drawn at all; per-object visibility
(show flag, image index -1); the world-to-screen transform and camera clamp; anything the native draws that the port
never draws. The five shared object arrays are \`_cTObj\` 0x9076c, \`_cBObj\` 0x9030c, \`_cDObj\` 0x9053c,
\`_cEvtObj\` 0x8f9ac, \`_cAniObj\` 0x9099c, \`_cEvtZone\` 0x8fe5c - check the port models each one, with the right stride
and the right map-schema source.`,
  },
  {
    key: 'map-effects',
    title: 'Map effects: cover, blind, flash, fade, screen alpha, shake, zoom, focus',
    brief: `Native: \`Map_SetEffCoverIn @0x4e834\`, \`Map_SetEffCoverOut @0x4e8d4\`, \`Map_setBlind @0x4e748\`,
\`Map_SetEffFlash @0x4e97c\`, \`EventMgr_setScreenFade @0x355bc\`, \`EventMgr_setScreenEffect @0x38264\`,
\`tickAlpha @0x352dc\`, \`_screenAlpha @0x8ba30\`, \`EventMgr_setZoomIn @0x38608\`, \`Map_setFocusObject @0x4f3cc\`,
\`Map_setFocusSmoothMove @0x4f178\`, \`Map_setFocusCancel @0x4e64c\`, \`setSmoothCamera @0x4eab0\`,
\`Cursor_moveCenter @0x30cfc\`, \`DM_MaskShape @0x346d4\`, and the procCamera state machine (search \`sym procCamera\`
or read the states reached from drawMap). Port: \`src/game/vm.js\` (opcodes 41/44/45/46/47/48, \`progressMapFx\`,
\`progressFocus\`, \`tickNativeAlpha\`, \`progressFade\`), \`src/platform/classic/classic-renderer.js\` / \`src/platform/classic/scene-plan.js\` (\`paintMapEffect\`,
\`focusRadiusFor\`, the spotlight/flashlight arcs), \`src/render/scene.js\` (\`overlayForSnapshot\`).
Compare per effect: direction, step sizes and acceleration, durations/counters, the painted geometry, the camera
state each one drives, and what survives a map change. NOTE two very recent commits in this area (11730cd, 9f4031c,
ba12f76) - verify their claims against the binary rather than trusting them.`,
  },
  {
    key: 'cursor-input',
    title: 'Cursor movement, deadzones, key tables and touch',
    brief: `Native: \`Cursor_InitCursorValue\` (search \`sym Cursor_\` for the whole family), \`Cursor_CheckObject
@0x30510\`, \`getCursorX @0x30038\` / \`getCursorY @0x3005c\`, \`Cursor_moveCenter @0x30cfc\`,
\`GameFrame_KeyProc @0x3d784\` (table base 0x3d7cc, case0 -16 -> 0x3d8f4) and \`GameFrame_KeyProcess @0x3d784\`'s arms,
\`EventMgr_KeyPressed @0x37a04\` (and the skip key at 0x379ac..0x379c4), \`MainFrame_isPointInZone @0x4db3c\`,
\`Objects_moveXY @0x5a6b0\`, plus the touch/press entry points (search \`sym Touch\` / \`sym Press\`).
Port: \`src/game/player-actions.js\` (\`applyCursorDelta\`, \`playerMoveStep\`, the 4..size-10 clamps, hit-testing),
\`src/render/native-cursor.js\`, \`src/packs/rop1/adapters/input-router.js\` (\`keyActionFor\`) and the game-screen key
dispatch in \`src/packs/rop1/adapters/keyboard-router.js\`, \`src/ui/native-choice.js\`, \`src/minigames/input.js\`. Compare: per-key action, movement step size and
the fast/repeat variants, the deadzone/clamp windows, camera scrolling at the edges, tap-to-move projection, the
skip key, and any key the native has that the port drops (or vice versa). Treat browser-only aliases (arrows,
letters) as \`host-adaptation\`. NOTE: the host has just decided that digits 2/8 follow the modern numpad
(2 = DOWN, 8 = UP) although the original phone keypad had 2 = UP; report the current state of the code against
BOTH the native word and that decision, and mark the decision as host-adaptation rather than a defect.`,
  },
  {
    key: 'hud-chrome',
    title: 'In-game HUD: frame, softkeys, item slot, banners',
    brief: `Native: \`GameFrame_drawUIBack @0x507f8..0x50a94\` (the i/MGR_GUI bank, 31 children, manifest rec 82),
\`GameFrame_drawOuter\`, \`GameFrame_drawTimer @0x3d240\`, and the rest of the GameFrame draw family
(\`sym GameFrame_\`). Port: \`src/render/native-hud.js\` (note: a live job may have uncommitted hunks here - read the
working tree), \`src/render/anchors.js\`, \`src/render/frame-shell.js\` / \`src/ui/frame-shell.js\`.
Compare: which chrome children are drawn and where, the softkey band geometry and labels, the selected-item slot,
notification/notice banners, the alpha/scale of each, and the draw order relative to the map and the text box.
Pack-2/3 work has been editing this shared file - check that the pack-1 arms still follow the pack-1 words.`,
  },
  {
    key: 'title-startup',
    title: 'Boot, splash, title screen and its menu',
    brief: `Native: \`onStartApp @0x569e4\`, \`LoadFrame_setLoadWhat @0x4d330\` (10-case table, base 0x4d3f0) and its
step driver @0x4d5fc / Finalize @0x4d674, the title menu frame (\`sym GMenuFrame\`, \`sym Title\`, \`sym Logo\`),
\`GMenuFrame_drawNote @0x3ad0c\`, \`drawCancel @0x3acc0\`. Port: \`src/render/title.js\`,
\`src/render/native-title-menu.js\`, \`src/ui/native-title-menu.js\`, \`src/render/native-startup-splash.js\`,
\`src/ui/native-startup-splash.js\`, \`src/ui/native-title-transaction.js\`, and the boot path in
\`src/packs/rop1/adapters/boot.js\`.
Compare: the boot state machine (which frames in which order, what each one waits for), the splash timing, the title
art and menu rows (labels, order, geometry, the disabled/dead rows), the new-game/continue branch, and the
title BGM. Also check the "no saved game" variant of the title note.`,
  },
  {
    key: 'secondary-menu',
    title: 'In-game menu: character file, keyword file, help, options, quit, network',
    brief: `Native: \`OptionMenu_drawBg @0x5abec\` and the option-menu family (\`sym Option\`), the secondary-menu
frames (\`sym Menu\`, \`sym GMenuFrame\`), \`drawCancel @0x3acc0\`, the volume test at 0x5ae04, and the help/text
browser routines. Port: \`src/render/native-secondary-menu.js\`, \`src/ui/native-secondary-menu.js\`,
\`src/render/native-menu.js\`, \`src/render/native-menu-overview.js\`, \`src/render/native-network-menu.js\`,
\`src/resources/native-help-text.js\`, \`src/resources/native-menu-text.js\`, \`src/resources/native-network-text.js\`.
Compare: the menu tree (every entry, its order, which ones are dead), each leaf's layout and paging, the option rows
and their value ranges/steps, the cancel band, and the network/purchase entries. A very recent commit (7eab1e0) made
the options geometry display-derived - verify its formulas against \`OptionMenu_drawBg\` rather than trusting it.`,
  },
  {
    key: 'dialogue-text',
    title: 'Dialogue box, text layout, font and string tables',
    brief: `Native: the text-box setters and drawers (\`sym Text\`, \`sym SetTextBox\`, \`sym DrawText\`), the font
renderer (\`sym Font\`, \`sym Glyph\`), the string table loader, and the closeup/caption paths. Port:
\`src/render/scene.js\` (\`paintDialogue\` and the dialogue geometry), \`src/render/text.js\`, \`src/render/font.js\`,
\`src/resources/linked-text.js\`, \`src/platform/classic/classic-renderer.js\` / \`src/platform/classic/scene-plan.js\` anchored-text, and \`src/game/vm.js\`'s dialogue opcodes.
Compare: box origin/size, line pitch, glyph metrics and spacing, per-line wrap rule, the paging marker and its
animation, the speaker/name treatment, colour, the auto-advance vs tap rule, and the closeup (opcode 36) geometry.
\`.analysis/rop1/dialogue-faithful.md\` is the earlier pass - go past where it stopped.`,
  },
  {
    key: 'choice-select',
    title: 'Choice / selection surface',
    brief: `Native: \`setSelect @0x36c74\` and the select drawing/hit-testing around it (ops 50/51 in the function
table), plus \`key_UpDown @0x515f0\` / 0x51570 for row movement. Port: \`src/render/native-choice.js\`,
\`src/ui/native-choice.js\`, \`src/game/native-choice-host.js\`, and the Pack-1 host tap branch in
\`src/packs/rop1/adapters/input-router.js\`.
Compare: the rect geometry per row count, the inclusive/exclusive hit test, the highlight, the two-tap
move/confirm rule, the key mapping, wrap-around at the ends, and what happens to a pending choice on skip/menu.
\`.analysis/rop1/choice-surface.md\` claims zero placement disagreements over ~50 immediates - re-check a sample
and then look at everything that record did NOT check (timing, cancel, interaction with the HUD and dialogue).`,
  },
  {
    key: 'items-inventory',
    title: 'Items: bag, use, combine, transfer, acquisition popup',
    brief: `Native: the item-use/combine routine at 0x4b79c and its neighbours (\`sym Item\`, \`sym Bag\`,
\`sym Combine\`, \`sym Use\`), the acquisition notice, and the character-transfer path. Port:
\`src/game/player-actions.js\` (use tuples, hit-test, combine), \`src/resources/catalogs.js\`,
\`src/render/native-acquisition.js\`, \`src/ui/native-acquisition.js\`, \`src/render/native-common-notice.js\`,
and the bag/menu surfaces. Compare: the bag capacity and slot order, the use/combine tuple tables and their
success/failure arms, what is consumed, the acquisition popup's geometry/timing/sound, the transfer-between-
characters rule, and the notice strings. Check the combine hash/table completeness against the binary's table.`,
  },
  {
    key: 'notebook-minimap',
    title: 'Notebook (character/keyword collection) and minimap',
    brief: `Native: the notebook/collection frames and the map overview (\`sym Note\`, \`sym Map\` overview arms,
\`sym Mini\` excluding MiniGame_*, \`GMenuFrame_drawNote @0x3ad0c\`). Port: \`src/game/minimap.js\`,
\`src/render/native-menu-overview.js\`, the keyword/character leaves in \`src/render/native-secondary-menu.js\`,
\`src/ui/native-secondary-menu.js\`. Compare: the minimap's map image selection, the player marker, visited-room
tracking, the close control; the notebook's page count and paging, entry unlocking, the read mark, and the detail
page. \`.analysis/rop1/notebook-minimap-faithful.md\` is the earlier pass.`,
  },
  {
    key: 'minigames',
    title: 'All seven minigames: model, presentation and input',
    brief: `Native: the whole \`MiniGame_*\` family - run \`sym MiniGame_\` and read the ones that matter:
\`MiniGame_LoadMiniGame @0x538d4\`, \`MiniGame_checkTouchRegion @0x52c20\`, \`MiniGame_checkTouchPoint @0x53040\`,
\`MiniGame_SetPop @0x53860\`, \`MiniGame_DrawPopUp @0x5390c\`, \`MiniGame_Break_getWallMotion @0x52840\`,
\`MiniGame_Dry_getBackMotion @0x5288c\`, \`MiniGame_Puz_SucCheck @0x52930\`, \`MiniGame_Puz_MovCheck @0x52f38\`,
\`MiniGame_Puz_change @0x52ef0\`, \`MiniGame_Sla_Move @0x52df8\`, \`MiniGame_Sla_MoveCurX @0x5297c\`,
\`MiniGame_Sla_MoveCurY @0x529ec\`, \`MiniGame_Lock_Suc @0x52a5c\`, \`MiniGame_Lock_ReleaseTouch @0x52b38\`,
\`MiniGame_Lock_set_LockFrm @0x52bf8\`, plus LoadRes/Render/KeyProc/Process/KeyReleased.
Port: \`src/minigames/\` - \`session.js\`, \`controller.js\`, \`constants.js\`, \`input.js\`, \`view.js\`, \`popup.js\`,
\`present.js\`, \`compose.js\`, and the per-game \`wall.js\`, \`steam.js\`, \`slate.js\`, \`lock.js\`, \`puzzle.js\`.
Compare per game: the win condition, the counters/thresholds, the touch regions and their rects, the frame
animation cadence, the popup texts and when they show, the failure arm, and the writeback into the script VM.
Two were just fixed (wall sizing 0579987, dryer tool art d4aeb50) - check the OTHERS at least as hard.`,
  },
  {
    key: 'saves-profile',
    title: 'Saves, quick save, checkpoints and the profile bank',
    brief: `Native: the save/load family (\`sym Save\`, \`sym QuickSave\`, \`sym Load\`, \`sym Profile\`,
\`initSwitch @0x3bbd8\`) and the record layout each one writes. Port: \`src/storage/saves.js\`,
\`src/storage/profile.js\`, \`src/game/profile.js\`, \`src/game/state.js\`, \`src/ui/native-quicksave.js\`,
\`src/render/native-secondary-menu.js\` save rows. Compare: how many slots the original has vs the port, what a slot
stores (map, position, banks, play time, chapter), the quick-save trigger and its two-step notice (busy/done), the
overwrite confirm, the load path and what it restores, and the profile/clear-count bank that survives a new game.`,
  },
  {
    key: 'audio',
    title: 'BGM and sound effects',
    brief: `Native: the sound manager (\`sym SM_\`, \`sym Sound\`, \`sym Bg\`) - the BGM clip per map/scene, the
play/stop/release calls, the volume/mute path, and every SFX id fired from the script and the UI. Port: the pack-1
audio host (find it: grep for \`ensureTrack\`, \`stopBgm\`, \`bgm:\` in \`src/packs/rop1/adapters/audio.js\` and the other
pack-1 host lanes), plus
\`tests/rop1-audio-faithful.test.js\` and \`.analysis/rop1/audio-faithful.md\` as the earlier pass.
Compare: which clip each map/scene loads, when it stops and restarts (menu open, minigame, map change, gameover),
looping, the SFX ids for UI actions and script events, and the option-screen volume semantics. Report every cue the
original fires that the port does not (and vice versa).`,
  },
  {
    key: 'endings-gameover',
    title: 'Endings, game over, credits and the ending-0 terminal',
    brief: `Native: \`GameOver_StepRelease @0x3def4\` and the game-over family (\`sym GameOver\`, \`sym Ending\`,
\`sym Credit\`), including the ending id -> screen mapping and the return-to-title path. Port:
\`src/render/native-gameover.js\`, \`src/render/native-credits.js\`, \`src/ui/native-gameover.js\`,
\`src/ui/native-credits.js\`, the ending-0 terminal (\`src/ui/native-terminal-host.js\`,
\`native-terminal-compositor.js\`), and the ending bookkeeping in \`src/game/state.js\`.
Compare: all 18 endings' trigger conditions and their screens, the game-over card geometry and text, the
continue/retry offer, what is written to the profile on each ending, the credits roll (content, speed, skip), and
the terminal sequence. \`.analysis/rop1/itemuse-gameover-faithful.md\` is a partial earlier pass.`,
  },
  {
    key: 'timer-clock',
    title: 'Timers: the gas/countdown timer and its HUD readout',
    brief: `Native: \`GameFrame_drawTimer @0x3d240\` (two early returns - read both gates), the timer tick and
expiry path, and every script opcode that arms/disarms a timer. Port: the timer state in \`src/game/vm.js\`,
\`src/render/native-hud.js\` timer readout, \`tests/native-hud-timer.test.js\` and \`tests/rop1-timer-gate.test.js\`
(a recent fix - verify it against the binary). Compare: the timer's units and tick source, the display format and
position, when it is visible, the warning thresholds, what expiry does, and whether pause/menu/minigame stops it.`,
  },
  {
    key: 'opening-intro',
    title: 'The opening / intro sequence',
    brief: `Native: the opening movie/scene driver (\`sym Movie\`, \`sym Intro\`, \`sym Opening\`, and the
\`movieSkip @0x37a5c\` parked-op arms). Port: \`src/game/opening.js\` (OpeningSession), \`tests/game-opening.test.js\`,
and the boot path that runs it in \`src/packs/rop1/adapters/boot.js\`. Compare: the scene order and timing, the camera/effect ops it
parks, what skip does at each point (and which ops are skippable at all), the transition into map 0, and any
text/art the original shows that the port omits.`,
  },
  {
    key: 'resources-content',
    title: 'Content inventory: strings, images, sprites, catalogs, fonts',
    brief: `Compare what the ORIGINAL ships against what the port exposes. Native side: string tables, image and
sprite record names (use \`str\` for ascii record names like \`i/\`, \`s/\`, \`u/\`, \`os/\` prefixes and the
\`_SPR_\`/\`_IMG_\` families), and the loaders that name them. Port side: \`src/resources/assets.js\`,
\`catalogs.js\`, \`sprites.js\`, \`maps.js\`, \`vfs.js\`, \`linked-text.js\`, \`native-*-text.js\`, plus the extracted
data under \`public/assets/\` (maps.json, sprites.json, catalogs.json, manifest.json, font.json - these are
gitignored build outputs; read them, do not modify). \`.analysis/rop1/contentaudit.md\` claims 4439/4439 strings,
707/707 pixel occurrences, 20/20 audio. Re-derive a sample of those claims and, more importantly, look for records
the original references that the port has no consumer for (staged-but-inert), and any record the port invents.`,
  },
  {
    key: 'host-lifecycle',
    title: 'App lifecycle: frame loop, pause/resume, skip, map change, state sync',
    brief: `Native: the main frame loop and its cadence (\`sym MainFrame\`, \`sym onDraw\`, \`sym Process\`), the
pause/resume entry points, \`_bSkipEvent\` (set at 0x379ac..0x379c4) and the skip semantics, \`onMsgLoadMap
@0x50bfc\`, and the frame-to-frame state handoff. Port: \`src/packs/rop1/adapters/frame-loop.js\` (the tick/render loop, pause and resume,
the skip button, map change, \`enterMap\` in \`src/game/vm.js\`), \`src/ui/frame-shell.js\`,
\`src/ui/native-frame-*\`. Compare: tick rate and what advances per tick, what the original does on pause/resume
vs the port, exactly which waits the skip key can break and which it cannot, what is reset on a map change, and
any place the port can deadlock or drop an input that the original cannot. Recent commits 9f4031c and b5225c2
touched this - verify, do not trust.`,
  },
  {
    key: 'viewport-fit',
    title: 'Display geometry: screen size, letterbox, map fit, scaling',
    brief: `Native: the display words - the LCD width/height accessors, \`showX/showY/showW/showH\` (find them via
the drawMap prologue and \`sym MainFrame_\` / \`sym getLcd\` / \`sym Disp\`), \`MainFrame_IsTouchPhone\`, and how a map
smaller than the view is positioned. Port: \`src/render/viewport.js\` (\`viewportGeometry\`, \`worldToScreen\`,
\`VIEWPORT\`), \`src/render/anchors.js\`, \`public/styles.css\` (\`.frame-wrap\` fit rules, \`.stage\`), the canvas
sizing in \`src/packs/rop1/adapters/boot.js\`, \`tests/fit-geometry-faithful.test.js\`, \`tests/packs123-fit-native.test.js\`.
Compare: the logical screen size, the play-area rect inside it, where a 176x206-style map sits inside a 240x296-ish
view (centred? top-left? letterboxed?), the camera clamp, and the CSS scale chain to the device.
A live user report says "the main background looks too small" - check whether the play rect and the map fit match
the native words, and say exactly which number is wrong if one is.`,
  },
]

const FINDINGS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['findings', 'coverage'],
  properties: {
    findings: {
      type: 'array',
      description: 'Differences found, most player-visible first. Empty array if the surface matches.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'category', 'severity', 'difference', 'native_evidence', 'port_evidence', 'player_visible', 'confidence', 'already_known'],
        properties: {
          id: { type: 'string', description: 'short kebab-case slug unique within this surface' },
          title: { type: 'string', description: 'one line, <= 100 chars, what is different' },
          category: { enum: ['native-divergence', 'missing-feature', 'extra-behaviour', 'host-adaptation'] },
          severity: { enum: ['blocker', 'major', 'minor', 'cosmetic'] },
          difference: { type: 'string', description: '1-3 sentences: what the ORIGINAL does, then what the PORT does. Concrete values, not adjectives.' },
          native_evidence: { type: 'string', description: 'symbol + address(es) and the instruction/word that proves the original behaviour' },
          port_evidence: { type: 'string', description: 'file:line (repo-relative) and the code that proves the port behaviour' },
          player_visible: { type: 'string', description: 'what a player would see or experience, or "model only" if nothing surfaces yet' },
          confidence: { enum: ['high', 'medium', 'low'] },
          already_known: { type: 'string', description: 'the .analysis record / test that already documents it, or "new"' },
          suggested_fix: { type: 'string', description: 'one line, optional' },
        },
      },
    },
    coverage: {
      type: 'object',
      additionalProperties: false,
      required: ['checked', 'not_checked'],
      properties: {
        checked: { type: 'array', items: { type: 'string' }, description: 'what you actually compared; do not omit checked scope to fit an arbitrary count' },
        not_checked: { type: 'array', items: { type: 'string' }, description: 'every unfinished comparison - be honest, this is used to plan the next round' },
      },
    },
  },
}

const SNAPSHOT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['fingerprint'],
  properties: {
    fingerprint: { type: 'string', description: 'The exact 64-character fingerprint printed by source-fingerprint.mjs' },
  },
}

const VERDICT_BATCH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      maxItems: VERIFIER_BATCH_SIZE,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'verdict', 'reason', 'correction', 'severity_override'],
        properties: {
          id: { type: 'string', description: 'Exact finding id supplied in the batch' },
          verdict: { enum: ['CONFIRMED', 'REFUTED', 'UNCERTAIN'] },
          reason: { type: 'string', description: '1-3 sentences with the address / file:line independently re-read' },
          correction: { type: 'string', description: 'Corrected statement if details were wrong; otherwise empty' },
          severity_override: { enum: ['blocker', 'major', 'minor', 'cosmetic', 'none'], description: 'none = keep reported severity' },
        },
      },
    },
  },
}

function snapshotPrompt(stage) {
  return `Read-only source identity guard (${stage}). Run exactly \`${FINGERPRINT_TOOL}\` from \`${REPO}\`.
Parse its JSON and return only the exact \`fingerprint\` value in the schema. Do not inspect or modify anything else.`
}

function finderPrompt(d, expectedSource) {
  return `${COMMON}

# YOUR SURFACE: ${d.title}

The run's frozen source fingerprint is \`${expectedSource}\`.

${d.brief}

Work in this order: (1) read the relevant \`.analysis/rop1\` record if one exists, (2) read the port source,
(3) read the native words with the helper, (4) compare and write findings. Return the schema object.
Report the differences you can PROVE. An empty findings array is a legitimate, valuable answer if this surface
really does match - but say in \`coverage.checked\` exactly what you compared to reach it. There is no arbitrary
finding cap: report every proved difference. If any requested comparison is unfinished, name it in
\`coverage.not_checked\`; the run will honestly remain INCOMPLETE.`
}

function verifyBatchPrompt(d, findings, expectedSource, voteRole) {
  const cards = findings.map((f) => ({
    id: f.id,
    title: f.title,
    category: f.category,
    severity: f.severity,
    difference: f.difference,
    native_evidence: f.native_evidence,
    port_evidence: f.port_evidence,
    confidence: f.confidence,
  }))
  return `${COMMON}

# YOUR TASK: independently try to REFUTE ${findings.length} reported difference(s)

Surface: "${d.title}"
Vote: ${voteRole === 'secondary' ? 'independent high-risk second vote' : 'primary adversarial vote'}
Frozen source fingerprint: \`${expectedSource}\`

${JSON.stringify(cards, null, 2)}

Return exactly one verdict for every supplied id, in the same order, and no extra ids. Treat each claim separately.
For a secondary vote, do not seek or rely on the primary verifier's answer; the vote must be independent.

Assume it is WRONG until you prove otherwise. Independently re-derive BOTH sides:
1. Re-read the native words yourself with the helper (do not trust the quoted addresses - verify the address really
   contains that instruction, and that the routine is reached the way the finding assumes).
2. Re-read the port source yourself at the claimed file:line IN THE CURRENT WORKING TREE (it may have changed).
   Check whether the port does the thing somewhere else (a different module, the host, a CSS rule, a data file) -
   the most common false positive is "the port does not do X" when X lives in another file.
3. Check whether a committed test or a \`git diff\` hunk shows the behaviour is already correct or already fixed.

Return REFUTED if the difference does not exist or the port already matches; CONFIRMED if you reproduced both sides
yourself; UNCERTAIN only if the evidence is genuinely unreachable in your budget (say what is missing).
If the difference is real but the finding's details (address, line, values, severity) are wrong, return CONFIRMED
with a \`correction\` that states it accurately.`
}

async function runAgentWithRetry(prompt, options) {
  let lastError = ''
  for (let attempt = 1; attempt <= RETRIES + 1; attempt += 1) {
    try {
      const result = await agent(prompt, { ...options, label: `${options.label}:try-${attempt}` })
      if (result) return { result, attempts: attempt, error: '' }
      lastError = 'agent returned no schema result'
    } catch (error) {
      lastError = String(error && error.message ? error.message : error)
    }
    log(`${options.label}: attempt ${attempt} failed${attempt <= RETRIES ? ', retrying' : ''}`)
  }
  return { result: null, attempts: RETRIES + 1, error: lastError || 'agent failed without an error message' }
}

async function runBounded(items, width, task, phaseLabel) {
  if (!Number.isInteger(width) || width < 1) throw new Error('worker width must be positive')
  if (items.length === 0) return []
  const output = new Array(items.length)
  let next = 0
  // A finished lane takes the next item immediately. A slow item must not hold
  // three otherwise idle lanes behind a four-item batch barrier.
  await parallel(Array.from({ length: Math.min(width, items.length) }, () => async () => {
    while (next < items.length) {
      const index = next++
      log(`${phaseLabel}: starting ${index + 1} of ${items.length}`)
      try {
        output[index] = await task(items[index], index)
      } catch (error) {
        output[index] = {
          result: null,
          attempts: 0,
          error: String(error && error.message ? error.message : error),
        }
      }
    }
    return true
  }))
  return Array.from({ length: items.length }, (_, index) => output[index] || {
        result: null,
        attempts: 0,
        error: 'parallel runtime returned no result for this slot',
  })
}

function validFingerprint(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

function makeVerificationBatches(surfaces, role, predicate = () => true) {
  const batches = []
  for (const surface of surfaces) {
    const selected = surface.findings.filter(predicate)
    for (let offset = 0; offset < selected.length; offset += VERIFIER_BATCH_SIZE) {
      batches.push({
        role,
        surface,
        batch_index: offset / VERIFIER_BATCH_SIZE,
        findings: selected.slice(offset, offset + VERIFIER_BATCH_SIZE),
      })
    }
  }
  return batches
}

function recordBatchVotes(batch, outcome) {
  const result = outcome && outcome.result
  const verdicts = result && Array.isArray(result.verdicts) ? result.verdicts : []
  const expectedIds = batch.findings.map((finding) => finding.id)
  const returnedIds = verdicts.map((verdict) => verdict && verdict.id)
  const errors = []
  for (const id of expectedIds) {
    const count = returnedIds.filter((returnedId) => returnedId === id).length
    if (count === 0) errors.push(`missing verdict for ${id}`)
    if (count > 1) errors.push(`duplicate verdict for ${id} (${count})`)
  }
  for (const id of returnedIds) {
    if (!expectedIds.includes(id)) errors.push(`unexpected verdict id ${String(id)}`)
  }
  if (!result) errors.push((outcome && outcome.error) || 'verifier batch returned no result')

  for (const finding of batch.findings) {
    const matches = verdicts.filter((verdict) => verdict && verdict.id === finding.id)
    finding.verification_votes.push({
      role: batch.role,
      status: matches.length === 1 ? 'COMPLETE' : 'FAILED',
      attempts: outcome ? outcome.attempts : 0,
      error: matches.length === 1 ? '' : errors.join('; '),
      verdict: matches.length === 1 ? matches[0] : null,
    })
  }

  return {
    role: batch.role,
    dimension: batch.surface.dimension,
    batch_index: batch.batch_index,
    expected_ids: expectedIds,
    returned_ids: returnedIds,
    attempts: outcome ? outcome.attempts : 0,
    status: errors.length === 0 ? 'COMPLETE' : 'FAILED',
    errors,
  }
}

function votedSeverity(finding, vote) {
  const override = vote && vote.verdict && vote.verdict.severity_override
  return override && override !== 'none' ? override : finding.severity
}

function highestSeverity(values) {
  const order = ['cosmetic', 'minor', 'major', 'blocker']
  return values.reduce((highest, value) => order.indexOf(value) > order.indexOf(highest) ? value : highest, 'cosmetic')
}

log(`Auditing ${DIMENSIONS.length} pack-1 surfaces with ${FINDER_WORKERS} finders, ${VERIFIER_BATCH_SIZE}-finding verifier batches, and independent blocker/major votes.`)

const beforeOutcome = await runAgentWithRetry(snapshotPrompt('before'), {
  label: 'snapshot:before',
  phase: 'Snapshot',
  schema: SNAPSHOT_SCHEMA,
})
const sourceBefore = beforeOutcome.result && beforeOutcome.result.fingerprint
if (!validFingerprint(sourceBefore)) {
  log('Snapshot failed; stopping before expensive audit work.')
  return {
    schema_version: 3,
    status: 'INCOMPLETE',
    source_guard: {
      before: sourceBefore || null,
      after: null,
      before_attempts: beforeOutcome.attempts,
      after_attempts: 0,
      before_error: beforeOutcome.error || 'invalid fingerprint',
      after_error: 'not run because preflight failed',
      status: 'FAILED',
    },
    summary: {
      status: 'INCOMPLETE', expected_surfaces: DIMENSIONS.length, surfaces: 0, failed_surfaces: DIMENSIONS.length,
      reported_findings: 0, verification_planned: 0, verification_completed: 0, verification_failed: 0,
      verification_votes_planned: 0, verification_votes_completed: 0, verification_votes_failed: 0,
      dual_verification_findings: 0, verification_disagreements: 0, duplicate_finding_ids: 0,
      source_fingerprints: [], confirmed: 0, refuted: 0, uncertain: 0,
      finder_agents: 0, primary_verifier_batches: 0, secondary_verifier_batches: 0, source_guard_calls: 1,
      agent_calls_planned: 1,
    },
    surfaces: [], confirmed: [], uncertain: [], unverified: [], refuted: [], coverage: [], verification_batches: [],
  }
}

const finderOutcomes = await runBounded(
  DIMENSIONS,
  FINDER_WORKERS,
  (d) => runAgentWithRetry(finderPrompt(d, sourceBefore), {
    label: `audit:${d.key}`,
    phase: 'Audit',
    schema: FINDINGS_SCHEMA,
  }),
  'Audit',
)

const surfaces = DIMENSIONS.map((d, index) => {
  const outcome = finderOutcomes[index] || { result: null, attempts: 0, error: 'missing finder outcome' }
  const result = outcome.result
  const ids = result && Array.isArray(result.findings) ? result.findings.map((finding) => finding.id) : []
  const duplicateIds = ids.filter((id, idIndex) => ids.indexOf(id) !== idIndex)
  const coverageComplete = Boolean(
    result
    && result.coverage
    && Array.isArray(result.coverage.checked)
    && result.coverage.checked.length > 0
    && Array.isArray(result.coverage.not_checked)
    && result.coverage.not_checked.length === 0,
  )
  return {
    dimension: d.key,
    title: d.title,
    finder_status: !result ? 'FAILED' : coverageComplete ? 'COMPLETE' : 'PARTIAL',
    finder_attempts: outcome.attempts,
    finder_error: outcome.error,
    source_fingerprint: sourceBefore,
    coverage: result ? result.coverage : null,
    duplicate_finding_ids: [...new Set(duplicateIds)],
    findings: result && Array.isArray(result.findings)
      ? result.findings.map((finding) => ({ ...finding, verification_votes: [] }))
      : [],
  }
})

const primaryBatches = makeVerificationBatches(surfaces, 'primary')
const primaryOutcomes = await runBounded(
  primaryBatches,
  VERIFIER_WORKERS,
  ({ surface, findings, batch_index: batchIndex }) => runAgentWithRetry(
    verifyBatchPrompt(
      DIMENSIONS.find((d) => d.key === surface.dimension),
      findings,
      sourceBefore,
      'primary',
    ),
    {
      label: `verify:primary:${surface.dimension}:${batchIndex}`,
      phase: 'Verify',
      schema: VERDICT_BATCH_SCHEMA,
    },
  ),
  'Primary verify',
)
const verificationBatches = primaryBatches.map((batch, index) => recordBatchVotes(batch, primaryOutcomes[index]))

const needsSecondVote = (finding) => {
  const primary = finding.verification_votes.find((vote) => vote.role === 'primary')
  return ['blocker', 'major'].includes(finding.severity)
    || ['blocker', 'major'].includes(votedSeverity(finding, primary))
}
const secondaryBatches = makeVerificationBatches(surfaces, 'secondary', needsSecondVote)
const secondaryOutcomes = await runBounded(
  secondaryBatches,
  VERIFIER_WORKERS,
  ({ surface, findings, batch_index: batchIndex }) => runAgentWithRetry(
    verifyBatchPrompt(
      DIMENSIONS.find((d) => d.key === surface.dimension),
      findings,
      sourceBefore,
      'secondary',
    ),
    {
      label: `verify:secondary:${surface.dimension}:${batchIndex}`,
      phase: 'Verify',
      schema: VERDICT_BATCH_SCHEMA,
    },
  ),
  'Secondary verify',
)
verificationBatches.push(...secondaryBatches.map((batch, index) => recordBatchVotes(batch, secondaryOutcomes[index])))

for (const surface of surfaces) {
  for (const finding of surface.findings) {
    const primary = finding.verification_votes.find((vote) => vote.role === 'primary')
    const secondary = finding.verification_votes.find((vote) => vote.role === 'secondary')
    const dualRequired = needsSecondVote(finding)
    const requiredVotes = dualRequired ? [primary, secondary] : [primary]
    const votesComplete = requiredVotes.every((vote) => vote && vote.status === 'COMPLETE' && vote.verdict)
    const disagreement = votesComplete && dualRequired && primary.verdict.verdict !== secondary.verdict.verdict
    finding.verification_required = dualRequired ? 2 : 1
    finding.verification_status = !votesComplete ? 'FAILED' : disagreement ? 'DISAGREEMENT' : 'COMPLETE'
    finding.verification_attempts = finding.verification_votes.reduce((sum, vote) => sum + vote.attempts, 0)
    finding.verification_error = finding.verification_votes.map((vote) => vote.error).filter(Boolean).join('; ')
    finding.verdict = primary && primary.verdict ? primary.verdict : null
    finding.effective_severity = highestSeverity(requiredVotes.filter(Boolean).map((vote) => votedSeverity(finding, vote)))
  }
}

for (const surface of surfaces) {
  surface.verification_planned = surface.findings.length
  surface.verification_completed = surface.findings.filter((finding) => finding.verification_status === 'COMPLETE').length
  surface.verification_failed = surface.verification_planned - surface.verification_completed
}

const all = surfaces.flatMap((surface) => surface.findings.map((finding) => ({
  ...finding,
  dimension: surface.dimension,
  surface_title: surface.title,
})))
const confirmed = all.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict.verdict === 'CONFIRMED')
const refuted = all.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict.verdict === 'REFUTED')
const uncertain = all.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict.verdict === 'UNCERTAIN')
const unverified = all.filter((finding) => finding.verification_status !== 'COMPLETE')
const afterOutcome = await runAgentWithRetry(snapshotPrompt('after'), {
  label: 'snapshot:after',
  phase: 'Seal',
  schema: SNAPSHOT_SCHEMA,
})
const sourceAfter = afterOutcome.result && afterOutcome.result.fingerprint
const fingerprints = [...new Set([sourceBefore, sourceAfter].filter(Boolean))]
const completedSurfaces = surfaces.filter((surface) => surface.finder_status === 'COMPLETE').length
const duplicateFindingIds = surfaces.reduce((sum, surface) => sum + surface.duplicate_finding_ids.length, 0)
const sourceStable = validFingerprint(sourceAfter) && sourceBefore === sourceAfter
const failedBatches = verificationBatches.filter((batch) => batch.status !== 'COMPLETE')
const verificationVotes = all.flatMap((finding) => finding.verification_votes)
const completedVotes = verificationVotes.filter((vote) => vote.status === 'COMPLETE').length
const disagreements = all.filter((finding) => finding.verification_status === 'DISAGREEMENT').length
const dualVerificationFindings = all.filter((finding) => finding.verification_required === 2).length
const status = completedSurfaces === DIMENSIONS.length
  && unverified.length === 0
  && duplicateFindingIds === 0
  && sourceStable
  && failedBatches.length === 0
  ? 'COMPLETE'
  : 'INCOMPLETE'

const summary = {
  status,
  expected_surfaces: DIMENSIONS.length,
  surfaces: completedSurfaces,
  failed_surfaces: DIMENSIONS.length - completedSurfaces,
  reported_findings: all.length,
  verification_planned: all.length,
  verification_completed: all.length - unverified.length,
  verification_failed: unverified.length,
  verification_votes_planned: verificationVotes.length,
  verification_votes_completed: completedVotes,
  verification_votes_failed: verificationVotes.length - completedVotes,
  dual_verification_findings: dualVerificationFindings,
  verification_disagreements: disagreements,
  duplicate_finding_ids: duplicateFindingIds,
  source_fingerprints: fingerprints,
  confirmed: confirmed.length,
  refuted: refuted.length,
  uncertain: uncertain.length,
  finder_agents: DIMENSIONS.length,
  primary_verifier_batches: primaryBatches.length,
  secondary_verifier_batches: secondaryBatches.length,
  source_guard_calls: 2,
  agent_calls_planned: DIMENSIONS.length + primaryBatches.length + secondaryBatches.length + 2,
}
log(`Done (${status}): ${confirmed.length} confirmed, ${refuted.length} refuted, ${uncertain.length} uncertain, ${unverified.length} unverified; ${dualVerificationFindings} high-risk findings got two votes; ${primaryBatches.length + secondaryBatches.length} verifier batches.`)

return {
  schema_version: 3,
  status,
  source_guard: {
    before: sourceBefore,
    after: sourceAfter || null,
    before_attempts: beforeOutcome.attempts,
    after_attempts: afterOutcome.attempts,
    before_error: beforeOutcome.error,
    after_error: afterOutcome.error,
    status: sourceStable ? 'COMPLETE' : validFingerprint(sourceAfter) ? 'SOURCE_DRIFT' : 'SOURCE_UNVERIFIED',
  },
  summary,
  surfaces,
  verification_batches: verificationBatches,
  confirmed,
  uncertain,
  unverified,
  refuted: refuted.map((finding) => ({
    dimension: finding.dimension,
    id: finding.id,
    title: finding.title,
    why: finding.verdict.reason,
    correction: finding.verdict.correction,
  })),
  coverage: surfaces.map((surface) => ({
    dimension: surface.dimension,
    checked: surface.coverage ? surface.coverage.checked : [],
    not_checked: surface.coverage ? surface.coverage.not_checked : [],
  })),
}
