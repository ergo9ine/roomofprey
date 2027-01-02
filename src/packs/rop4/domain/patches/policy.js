// @ts-check
/**
 * Pack 4 (검은방 4 / Room of Prey 4) Declarative PatchPolicy contract.
 *
 * Immutable runtime policy governing whether approved Pack 4 behavioral rules
 * and offline-service deviations are active (`'patched'`) or bypassed so the
 * runtime mirrors the shipped ARM32 binary (`libroomofprey4.arm32`) directly
 * (`'strict-original'`).
 *
 * Every approved ID is documented in `docs/rop4-original-bug-fixes.md` and
 * matches the canonical `/^ROP[1-6]-[BD]\d+$/` identifier pattern used by
 * `tools/diff-harness/comparator.mjs`.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

import {
  PATCH_MODES,
  applyPatchPolicy,
  createActivePolicyStore,
  createPatchPolicyFactory,
  parseApprovedIds,
} from '../../../../platform/contracts/patch-policy.js';

export const ROP4_PATCH_MODES = PATCH_MODES;
export const parseRoP4ApprovedIds = parseApprovedIds;

/** Approved Pack 4 behavioral divergences (see docs/rop4-original-bug-fixes.md). */
export const ROP4_PATCH_CATALOG = Object.freeze({
  'ROP4-B01': Object.freeze({
    id: 'ROP4-B01',
    title: 'Condition chunk fail-closed bounds guard',
    nativeRef: 'Interpreter::doEvent @0x9fdac / @0x9fdc4 -> @0x9ff88',
    site: 'src/packs/rop4/domain/cond.js',
    strictOriginal: 'Out-of-range predicate bytes (0x80..0xeb -> codes 19..126) and branch count > 29 return FALSE and stop the walk.',
    patched: 'Fail closed with ScriptDecodeError so malformed or future out-of-model condition chunks never silently skip.',
  }),
  'ROP4-D01': Object.freeze({
    id: 'ROP4-D01',
    title: 'Local offline service replies for Network_Connect kinds',
    nativeRef: 'Network_Connect @0xb8448 / CheckConnTime @0xb8ea8 (v6 offline BS-008)',
    site: 'src/packs/rop4/presentation/ui/offline-service.js',
    strictOriginal: 'No network reply is delivered offline; pending connections time out through Network_Error.',
    patched: 'Deterministic local offline service answers Network_Connect kinds 0, 1, 2, 4, 5, 6, 20, 21 on the native result paths.',
  }),
  'ROP4-D02': Object.freeze({
    id: 'ROP4-D02',
    title: 'Bundled episode patch status 50 completion remap on BuyCollection',
    nativeRef: 'Patch_Result @0xb5d40 / BuyCollection::EpisodePatchResult @0x4bec4',
    site: 'src/packs/rop4/presentation/ui/network.js',
    strictOriginal: 'Patch_Result(50) targets EventMgr natively and does not complete the BuyCollection catalogue arm.',
    patched: 'Because episodes are bundled locally, BuyCollection routes already-latest status 50 through the native status 0 completion arm.',
  }),
  'ROP4-B02': Object.freeze({
    id: 'ROP4-B02',
    title: 'In-game option close restarts room BGM with Menu Effect ON',
    nativeRef: 'Option::UI_OnSpriteEndFrame @0xbee14..0xbee20',
    site: 'src/packs/rop4/presentation/ui/frames/option.js',
    strictOriginal: 'Closing the in-game Option screen on slide-out 0xe calls ChangeFrame(3, 2) without PlayGameBgMusic(), leaving room BGM silent.',
    patched: 'Restarts in-game BGM via PlayGameBgMusic() when closing the in-game Option screen on slide-out 0xe.',
  }),
  'ROP4-B03': Object.freeze({
    id: 'ROP4-B03',
    title: 'Keyword tabs respect getSwitchKeyword and 1-based numbering',
    nativeRef: 'Keyword::KW_SetKeyInfo @0xa50e4..0xa5280',
    site: 'src/packs/rop4/presentation/ui/frames/keyword.js',
    strictOriginal: 'On the ALL tab (f0a === 0, tab === 3), formats off-by-1 "00." indices and displays locked keyword title/room; on category tabs 0..2, checks out-of-range list entries via s8 === 0.',
    patched: 'Consults getSwitchKeyword across ALL tab 3 and category tabs 0..2, keeps locked keywords at known = 0 without leaking title/room, and fixes "00." off-by-1 numbering.',
  }),
  'ROP4-B04': Object.freeze({
    id: 'ROP4-B04',
    title: 'ColEnd and CollectDetail mask locked keyword and ending metadata',
    nativeRef: 'CollectDetail::PD_SetInfo @0x53de4..0x54084 / PostRender @0x5438c / ColEnd::CE_SetMissionInfo @0x5183c',
    site: 'src/packs/rop4/presentation/ui/frames/ending-collection.js, collection-detail.js',
    strictOriginal: 'Locked endings in ColEnd and locked keywords/endings in CollectDetail still display secret title and character/room lines.',
    patched: 'Masks locked title, subtitle, and character/room lines in ColEnd and CollectDetail when known === 0.',
  }),
  'ROP4-B05': Object.freeze({
    id: 'ROP4-B05',
    title: 'DoorBlock validates tile pairs on gap index 1',
    nativeRef: 'MiniGame_CheckResult @0xac9f8..0xaca64',
    site: 'src/packs/rop4/domain/minigames/door-block.js',
    strictOriginal: 'Gap index g === 1 skips block type and orient comparison and accepts any piece.',
    patched: 'Validates tile pairs (type and orient) for every gap index including g === 1.',
  }),
  'ROP4-B06': Object.freeze({
    id: 'ROP4-B06',
    title: 'EventMgr::DrawEyePlay computes match Y from view.y and view.h',
    nativeRef: 'EventMgr::DrawEyePlay @0x81b18..0x81b28',
    site: 'src/packs/rop4/application/battle.js',
    strictOriginal: 'When match !== 0, Y coordinate uses view.x + 0x36 + (view.w >> 1), vertically misplacing the compare card.',
    patched: 'Computes Y from view.y + 0x11 + (view.h >> 1) when match !== 0.',
  }),
  'ROP4-B07': Object.freeze({
    id: 'ROP4-B07',
    title: 'EventMgr::PostRender passes P_MODE blend mode for pTone fades',
    nativeRef: 'EventMgr::PostRender @0x8a588/@0x8a700',
    site: 'src/packs/rop4/domain/event-effects.js',
    strictOriginal: 'Reads secondary fade mode S_MODE (+0x76a) instead of primary P_MODE (+0x75d) when emitting pTone draw ops.',
    patched: 'Uses P_MODE (+0x75d) for pTone draw ops.',
  }),
  'ROP4-B08': Object.freeze({
    id: 'ROP4-B08',
    title: 'GameData::GetSwitchEvent clamps OOB event IDs > 1299',
    nativeRef: 'GameData::GetSwitchEvent @0x90428',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'Unclamped IDs above 1299 (such as 1310 in sys:467/469) index past gd+0x5d into profile.endings.',
    patched: 'Clamps out-of-bounds event switch IDs > 1299 to 0 without reading profile.endings.',
  }),
  'ROP4-B09': Object.freeze({
    id: 'ROP4-B09',
    title: 'Cursor::DrawEffect queries SP_GetMaxFrame with dir = 0',
    nativeRef: 'Cursor::DrawEffect @0x5e7a8',
    site: 'src/packs/rop4/domain/cursor-frame.js',
    strictOriginal: 'Passes CUR4.motB (+0x39) instead of direction 0 when querying SP_GetMaxFrame for cursor effect frames.',
    patched: 'Queries SP_GetMaxFrame with direction 0 consistently.',
  }),
  'ROP4-B10': Object.freeze({
    id: 'ROP4-B10',
    title: 'EFont::GetNextLenEvent inspects current look-escape byte',
    nativeRef: 'EFont::GetNextLenEvent @0x7c1f8',
    site: 'src/packs/rop4/domain/efont-metrics.js',
    strictOriginal: 'Reads bytes[start + 1] instead of bytes[r5 + 1] when measuring #1 (+3) vs #N (+4) escape runs.',
    patched: 'Inspects bytes[r5 + 1] at the current look-escape position.',
  }),
  'ROP4-B11': Object.freeze({
    id: 'ROP4-B11',
    title: 'EventMgr::DrawPreRouteSelect resets title frame counter f21c',
    nativeRef: 'EventMgr::DrawPreRouteSelect @0x82850',
    site: 'src/packs/rop4/presentation/ui/route-controller.js',
    strictOriginal: 'Resets unused c.f1 = 0 instead of title frame index c.f21c = 0 on title action transition.',
    patched: 'Resets c.f21c = 0 on title action transition.',
  }),
  'ROP4-B12': Object.freeze({
    id: 'ROP4-B12',
    title: 'Timeline and MiniMap PreRender dim full canvas dimensions',
    nativeRef: 'Timeline::PreRender @0xcc80c / MiniMap::PreRender @0xb4730',
    site: 'src/packs/rop4/presentation/ui/frames/timeline.js, minimap.js',
    strictOriginal: 'Hardcodes QVGA 320x240 dim rect, leaving right/bottom border strips undimmed on 400x240.',
    patched: 'Dims the full g.width x g.height canvas.',
  }),
  'ROP4-B13': Object.freeze({
    id: 'ROP4-B13',
    title: 'GameData::ProcInsTimer checks ins-timer pause flag s.ipause',
    nativeRef: 'GameData::ProcInsTimer @0x91e7c',
    site: 'src/packs/rop4/domain/clock.js',
    strictOriginal: 'Checks chapter timer pause byte s.pause (+0x18b8) instead of ins-timer pause byte s.ipause (+0x1928).',
    patched: 'Checks ins-timer pause flag s.ipause (+0x1928) independently of chapter timer pause.',
  }),
  'ROP4-B14': Object.freeze({
    id: 'ROP4-B14',
    title: 'GameData::DrawTimer turns off timer on durSs === 0 Arm 1 fire',
    nativeRef: 'GameData::DrawTimer @0x92298..0x92370',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'Dispatches durSs === 0 threshold event 3 without disabling the timer, allowing Arm 2 TimerGameOver to double-fire event 3.',
    patched: 'Calls timerOff when durSs === 0 Arm 1 fires so Arm 2 cannot double-dispatch event 3.',
  }),
  'ROP4-B15': Object.freeze({
    id: 'ROP4-B15',
    title: 'GameData::CheckCollectBonus unlocks Mission 23 and bit 0x10 without deadlock',
    nativeRef: 'GameData::CheckCollectBonus @0x92cf8..0x92d9c',
    site: 'src/packs/rop4/domain/bonus.js, core/collection.js',
    strictOriginal: 'Deadlocked check on r5 & 0xe0 / post-auto-grant path leaves Mission 23 and bit 0x10 Grand Master popup unreachable.',
    patched: 'Grants Mission 23 and bit 0x10 whenever missions 0..22 are complete and Mission 23 is not yet set.',
  }),
  'ROP4-B16': Object.freeze({
    id: 'ROP4-B16',
    title: 'NewLoad ignores hidden overwrite-popup components when closed',
    nativeRef: 'NewLoad::onPressedComponent / onReleasedComponent @0xb9e60..0xba0d8',
    site: 'src/packs/rop4/presentation/ui/frames/new-load.js',
    strictOriginal: 'Accepts hits on hidden overwrite-popup components 8..10 even when popup === 0.',
    patched: 'Ignores overwrite-popup components 8, 9, 10 while popup === 0.',
  }),
  'ROP4-B17': Object.freeze({
    id: 'ROP4-B17',
    title: 'Map::DrawMap scales op91 fade alpha 0..100 through UM_change255Alpha',
    nativeRef: 'Map::DrawMap @0xaa25c..0xaa2b4',
    site: 'src/packs/rop4/presentation/render/map-draw.js',
    strictOriginal: 'Passes raw percentage alpha (100 - fadePct) as 0..255 byte alpha, maxing fade opacity at 100/255 (~39%).',
    patched: 'Converts percentage alpha 0..100 through change255Alpha4 before constructing RGBA color.',
  }),
  'ROP4-B18': Object.freeze({
    id: 'ROP4-B18',
    title: 'EventMgr::SetPrintPDir maps hidden-name character 100 to slot 0',
    nativeRef: 'EventMgr::SetPrintPDir @0x7e620',
    site: 'src/packs/rop4/presentation/ui/face-machine.js',
    strictOriginal: 'Branches on dir > 0x64 instead of >= 0x64, leaving hidden-name character 0 (dir === 100) unmapped as 100.',
    patched: 'Maps dir >= 100 (dir > 0x63) to slot dir - 100.',
  }),
  'ROP4-B19': Object.freeze({
    id: 'ROP4-B19',
    title: 'EventMgr::SetNextAlphaLine fades out all multi-line subtitle rows',
    nativeRef: 'EventMgr::SetNextAlphaLine @0x8529c',
    site: 'src/packs/rop4/presentation/ui/event-manager.js',
    strictOriginal: 'On multi-line dismiss, sets fade-out state 3 only on the last line cur instead of lines 0..cur.',
    patched: 'Transitions all lines 0..cur to fade-out state 3.',
  }),
  'ROP4-B20': Object.freeze({
    id: 'ROP4-B20',
    title: 'EventMgr::KeyPressedInTextBox clears st.cur before setCurLineLength',
    nativeRef: 'EventMgr::KeyPressedInTextBox @0x85940..0x85948',
    site: 'src/packs/rop4/domain/textbox.js',
    strictOriginal: 'Clears st.cur = 0 after setCurLineLength, discarding instant op78 page length st.plen on page turn.',
    patched: 'Clears st.cur = 0 before calling setCurLineLength(st).',
  }),
  'ROP4-B21': Object.freeze({
    id: 'ROP4-B21',
    title: 'CharMenu guards popup touchProc, -1 drag, and preserves comp 9 action',
    nativeRef: 'CharMenu::Touch_Proc @0x50268 / onDraggedComponent @0x4fb48 / onReleasedComponent @0x508e8',
    site: 'src/packs/rop4/presentation/ui/frames/character-menu.js',
    strictOriginal: 'Runs Touch_Proc when popupOn === 0, ignores pressed === -1 drag guard, and resets comp 9 name banner action to 0.',
    patched: 'Guards Touch_Proc on popupOn, guards pressed === -1 on drag, and restores comp 9 action to charIdx.',
  }),
  'ROP4-B22': Object.freeze({
    id: 'ROP4-B22',
    title: 'Mission::CM_DrawAchievement scales tab gauge by tab count',
    nativeRef: 'Mission::CM_DrawAchievement @0x5265c',
    site: 'src/packs/rop4/presentation/ui/frames/mission.js',
    strictOriginal: 'Divides achievement percentage by hardcoded total 24 even on filtered tabs (6 / 10 / 8).',
    patched: 'Divides achievement percentage by current tab count when count > 0.',
  }),
  'ROP4-B23': Object.freeze({
    id: 'ROP4-B23',
    title: 'ProfileBase refreshes in-game ReturnFrameLoad and preserves NEW drag badge',
    nativeRef: 'ProfileBase::ReturnFrameLoad @0xc4164 / onDraggedComponent @0xc38b4',
    site: 'src/packs/rop4/presentation/ui/frames/profile-base.js',
    strictOriginal: 'Skips setLine refresh when f0a !== 0, lacks pressed === -1 drag guard, and resets unread NEW badge to 0 on drag.',
    patched: 'Calls setLine on in-game ReturnFrameLoad, guards pressed === -1, and preserves NEW badge (action 2) on drag.',
  }),
  'ROP4-B24': Object.freeze({
    id: 'ROP4-B24',
    title: 'Inventory Merge button requires second item selection',
    nativeRef: 'Inventory::onReleasedComponent @0xa3594',
    site: 'src/packs/rop4/presentation/ui/frames/inventory.js',
    strictOriginal: 'Invokes Merge without checking whether a second item (msel !== 0) is selected.',
    patched: 'Requires msel !== 0 before running Merge on button release.',
  }),
  'ROP4-B25': Object.freeze({
    id: 'ROP4-B25',
    title: 'GameStart::deleteAll refreshes Extra row availability',
    nativeRef: 'GameStart::deleteAll @0x99d58..0x99ea0',
    site: 'src/packs/rop4/presentation/ui/frames/game-start.js',
    strictOriginal: 'After wiping all Common and save data, leaves Extra menu row active from pre-wipe keyword state.',
    patched: 'Refreshes the Extra row immediately after deleteAll.',
  }),
  'ROP4-B26': Object.freeze({
    id: 'ROP4-B26',
    title: 'SoundMgr::SM_Resume resumes SFX independently of muted BGM',
    nativeRef: 'SoundMgr::SM_Resume @0xc9380..0xc93f0',
    site: 'src/packs/rop4/presentation/ui/audio-host.js, framehost.js',
    strictOriginal: 'Returns early from SM_Resume when BGM is disabled, leaving SFX and paused flag stuck.',
    patched: 'Resumes SFX independently of BGM state and clears the sound paused flag.',
  }),
  'ROP4-B27': Object.freeze({
    id: 'ROP4-B27',
    title: 'EventMgr::DrawBattleFace fixes inverted push offset clamp bounds',
    nativeRef: 'EventMgr::DrawBattleFace @0x81718 / @0x817a4',
    site: 'src/packs/rop4/application/battle.js',
    strictOriginal: 'Checks b >= -4 when drifting +4 (dir 0) and b <= 4 when drifting -4 (dir 1), letting push offset grow unboundedly.',
    patched: 'Clamps dir 0 at b <= 4 and dir 1 at b >= -4.',
  }),
  'ROP4-B28': Object.freeze({
    id: 'ROP4-B28',
    title: 'MiniGame_BlockPuzzleRender maps zero moves to digit 0',
    nativeRef: 'MiniGame_BlockPuzzleRender @0xaddb8',
    site: 'src/packs/rop4/domain/minigames/block-puzzle.js',
    strictOriginal: 'Computes negative sprite X offset 0x15 * (0 - 1) = -21 when single-digit moves === 0.',
    patched: 'Maps single-digit moves === 0 to digit "0" at sprite offset 0xbd.',
  }),
  'ROP4-B29': Object.freeze({
    id: 'ROP4-B29',
    title: 'QTE::Touch_Proc delivers keyReleased regardless of release coordinates',
    nativeRef: 'QTE::Touch_Proc @0xc5154',
    site: 'src/packs/rop4/application/qte.js',
    strictOriginal: 'Drops keyReleased(0x10) on same-frame press/release or when finger drags outside hitbox before lift.',
    patched: 'Always delivers keyReleased(0x10) on touch release.',
  }),
  'ROP4-B30': Object.freeze({
    id: 'ROP4-B30',
    title: 'Synchro throttles lose save and caps input buffer length',
    nativeRef: 'MiniGame_SynchroProcess @0xb031c / @0xb1f44',
    site: 'src/packs/rop4/domain/minigames/synchro.js',
    strictOriginal: 'Repeatedly calls saveMiniGame on every fail-flash frame and writes digits past target length into fixed buffer.',
    patched: 'Guards recordLose save with popup flag 0x350 === 0 and caps entered digits at target length.',
  }),
  'ROP4-B31': Object.freeze({
    id: 'ROP4-B31',
    title: 'MiniGame_KeyPadInputChar rejects non-digit chars > 9 in TWOTEN mode',
    nativeRef: 'MiniGame_KeyPadInputChar @0xacb98',
    site: 'src/packs/rop4/domain/minigames/keypad.js',
    strictOriginal: 'In mode 1 ("TWOTEN"), rejects ch <= 1 but falls through for ch > 9 such as 10 ("*").',
    patched: 'Rejects ch <= 1 || ch > 9 and resets m[0xfd] = 0xff in mode 1.',
  }),
  'ROP4-B32': Object.freeze({
    id: 'ROP4-B32',
    title: 'QuickSave::Init skips save counter bump when op36 refuses save',
    nativeRef: 'QuickSave::Init @0xc6070..0xc60d4',
    site: 'src/packs/rop4/index.js, ui/quicksave.js',
    strictOriginal: 'Increments ROP4_COUNTER_SAVE even when op36 save-lock byte blocks quick-saving.',
    patched: 'Skips incrementing ROP4_COUNTER_SAVE when quick-save mode 0 is refused by op36 save-lock.',
  }),
  'ROP4-B33': Object.freeze({
    id: 'ROP4-B33',
    title: 'MiniGame_checkTouchPoint moves drag arm flag m[0x2ec] from MicroScope to Lock',
    nativeRef: 'MiniGame_checkTouchPoint @0xb1ddc / @0xb22d0 / @0xb22e8',
    site: 'src/packs/rop4/domain/minigames/lock.js, microscope.js',
    strictOriginal: 'Sets m[0x2ec] = 1 in MicroScope drag branch while omitting it from Lock dial drag branch.',
    patched: 'Sets m[0x2ec] = 1 in Lock drag handling and drops the copy-pasted write in MicroScope.',
  }),
  'ROP4-B34': Object.freeze({
    id: 'ROP4-B34',
    title: 'SelSaveSlotFrame bottom Back (comp 3) returns to the previous frame',
    nativeRef: 'SelSaveSlotFrame::onReleasedComponent @0xc8538 (comp 3 has no release arm; comp 0xb leaves via ChangeFrame(3, 2))',
    site: 'src/packs/rop4/presentation/ui/frames/save-slot-select.js',
    strictOriginal: 'Bottom Back comp 3 release is inert (the i < 4 early return); only the top-right comp 0xb leaves via ChangeFrame(3, 2).',
    patched: 'Under ROP4-B34, a comp 3 release returns to the previous frame exactly like comp 0xb (ChangeFrame(3, 2)).',
  }),
  'ROP4-B35': Object.freeze({
    id: 'ROP4-B35',
    title: 'Keep collection read markers when returning to the title',
    nativeRef: 'CollectDetail::PD_SetInfo @0x5397c, @0x53f50, @0x53fa8 and MenuFrame::SelectMenu @0xac130',
    site: 'src/packs/rop4/presentation/ui/collection-facade.js',
    strictOriginal: 'Reading a detail changes GameData in memory. Reopening the collection reloads the old Common record.',
    patched: 'Persist only the opened entry if the stored record already identifies it as new.',
  }),
  'ROP4-B36': Object.freeze({
    id: 'ROP4-B36',
    title: 'Reaching a previously read ending preserves its read marker',
    nativeRef: 'SetSwitchEndOn @0x87ec4 calls SetSwitchEnd @0x92f7c with 1 even for a seen ending',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'Every occurrence of op111 writes 1, including when the field was 2 (read).',
    patched: 'Keep a read field at 2 while preserving the native unlock, mission and all-clear effects.',
  }),
  'ROP4-B37': Object.freeze({
    id: 'ROP4-B37',
    title: 'Use the event flag read by the same room on re-entry',
    nativeRef: 'Room 69 C0/F0, SetSwitch op112 @0x87d48, OnCondDefaultSw @0x88d4c',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'The corridor checks 646 and marks 538 in room 38, so its first-visit setup always runs.',
    patched: 'Write 646 only at the misplaced room 69 F0 marker. Keep the original operands and all other scenes.',
  }),
  'ROP4-B38': Object.freeze({
    id: 'ROP4-B38',
    title: 'Record the first door inspection in room 98',
    nativeRef: 'Room 98 C12/F11, room 24 C12/F16, op112 worker @0x87d48',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'F11 sets 92, leaving the return line F12 unreachable.',
    patched: 'Write 819 for that site so the original return line can run.',
  }),
  'ROP4-B39': Object.freeze({
    id: 'ROP4-B39',
    title: 'Check the hole inspection flag before repeating the hint in room 103',
    nativeRef: 'Room 103 C7+56, F4/F5, OnCondDefaultSw @0x88d4c',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'Two successive bare inspections test 848. F5 cannot run and 847 has no reader.',
    patched: 'Read 847 at +56 only. Leave the preceding metal rod and exit tests intact.',
  }),
  'ROP4-B40': Object.freeze({
    id: 'ROP4-B40',
    title: 'Remember the first drawer inspection in room 113',
    nativeRef: 'Room 113 C12 / F13+18, OnCondDefaultSw @0x88d4c',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'The return line in F14 requires 882, which has no writer.',
    patched: 'Mark 882 at the end of F13 without changing the inspection action.',
  }),
  'ROP4-B41': Object.freeze({
    id: 'ROP4-B41',
    title: 'Remember the first red light inspection in room 147',
    nativeRef: 'Room 147 C12 / F11+33, OnCondDefaultSw @0x88d4c',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'The return line in F12 requires 1061, which has no writer.',
    patched: 'Mark 1061 at the end of F11 without changing the inspection action.',
  }),
  'ROP4-B42': Object.freeze({
    id: 'ROP4-B42',
    title: 'Remember the first rusty box inspection in room 151',
    nativeRef: 'Room 151 C7 / F10+7, OnCondDefaultSw @0x88d4c',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'The return line in F11 requires 1067, which has no writer.',
    patched: 'Mark 1067 at the end of F10 without changing the inspection action.',
  }),
  'ROP4-B43': Object.freeze({
    id: 'ROP4-B43',
    title: 'Restore doors 8 and 9 in the room 297 bonus dream',
    nativeRef: 'Room 297 (system bank asset 469) C8/F22 and C9/F24, byte copies of C7/F20; E305-off twins C8/F21 and C9/F23',
    site: 'src/packs/rop4/application/vm.js',
    strictOriginal: 'F22 and F24 reuse door 7 for the op1 camera object and op116 counter and cover kind 1 for op89.',
    patched: 'In F22/F24 only, restore door 8/9 for op1 and op116 and cover kind 0/3 for op89, keeping the op109 sound and op80 transition to M296.',
  }),
  'ROP4-B44': Object.freeze({
    id: 'ROP4-B44',
    title: 'QuickSave counts only completed slot writes in modes 0 and 1',
    nativeRef: 'QuickSave::Init @0xc6074, @0xc6190..0xc61d0 / QuickSave::ProcessSave @0xc5ee0..0xc5f0c',
    site: 'src/packs/rop4/adapters/storage-bridge.js',
    strictOriginal: 'Increments ROP4_COUNTER_SAVE at QuickSave::Init in modes 0 and 1 and keeps the increment (and any mission 8 award) when the ProcessSave storage write fails.',
    patched: 'Defers the ROP4_COUNTER_SAVE increment to the synchronous slot-save perform in modes 0 and 1, rolling the counter, mission and popup mutations back when the write fails, so only completed writes count.',
  }),
});

export const createRoP4PatchPolicy = createPatchPolicyFactory({
  pack: 'rop4',
  label: 'RoP4PatchPolicy',
  argsStyle: 'positional-extra',
});

export const ROP4_BEHAVIORAL_PATCH_IDS = Object.freeze(
  Object.keys(ROP4_PATCH_CATALOG).filter(/** @param {any} id */ (id) => id.startsWith('ROP4-B')),
);

export const DEFAULT_ROP4_PATCH_POLICY = createRoP4PatchPolicy('patched');
export const STRICT_ORIGINAL_ROP4_POLICY = createRoP4PatchPolicy('strict-original');

const activePolicyStore = createActivePolicyStore({
  label: 'RoP4PatchPolicy',
  defaultPolicy: DEFAULT_ROP4_PATCH_POLICY,
});

/** Current process-wide Pack 4 PatchPolicy (used when callers omit explicit `policy`). */
export const getActiveRoP4PatchPolicy = activePolicyStore.getActive;

/** Set process-wide Pack 4 PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_ROP4_PATCH_POLICY`). */
export const setActiveRoP4PatchPolicy = activePolicyStore.setActive;

/**
 * Evaluate a Pack 4 patch rule and emit telemetry when active (`patched` / enabled override).
 * @param {ReturnType<typeof createRoP4PatchPolicy> | null | undefined} policy
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function applyRoP4Patch(policy, id, site, detail = null) {
  return applyPatchPolicy(policy ?? activePolicyStore.getActive(), id, site, detail);
}
