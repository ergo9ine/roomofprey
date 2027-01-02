// @ts-check
/* RoP2 (game pack 2) COLLECTION HUB draw-plan — pure geometry + ordered draw
 *  ops; no DOM, no state ownership, no host wiring. The hub is the out-of-game
 *  Collection screen the start menu reaches through its row-3 target
 *  (`StartMenu_selectStartMenu @0x75070` case 3 → Collection).
 *
 *  Native shell (every word cited in tests/rop2-collection-faithful.test.js
 *  and tests/rop2-hub-children-faithful.test.js):
 *  `Collection_OnMsgOpen @0x742b8` / `Collection_Render @0x744c0` /
 *  `Collection_KeyPressed @0x751e0` / `Collection_checkTouchPoint @0x73ba4` /
 *  `Collection_select @0x7442c` (cursor 0 → EndMenu S=9, 1 → CharMenu S=7,
 *  2 → KeywordMenu S=8) / `Collection_Proc @0x7491c` (delivers 130/131/132) /
 *  `EndMenu_* @0x73424..0x7442c` / `EndDscMenu_* @0x73144..0x73624` /
 *  `CharMenu_* @0x2fe8c..` / `KeywordDscMenu_* @0x58dd4..`.
 *
 *  NATIVE views (this is the whole surface — nothing else exists):
 *  'main'    — 3-row section menu (S=0): rows y 236/261/286 (y0 = CY+36
 *              @0x74610, step 25 @0x746d0, bound 3 @0x746c4), rect w 144
 *              selected / 132 unselected (@0x7464c/@0x74648), h 16 (@0x74664),
 *              anchor 0x11, centreX CX=120; label at y+3 centred (@0x746b0);
 *              text selected 0x4c4c4c (@0x7490c) / unselected white
 *              (@0x74644); percent header sprintf "%s %d%s" (@0x86698) at
 *              (CX, CY-58=142) (@0x74598) with frame (38,137,164,20)
 *              (@0x74500/@0x74508/@0x744f0/@0x74514); list popup band
 *              (0,171,240,53) (@0x745c8/@0x745d0) with msg colour 0xb2c899
 *              (@0x74904) at y CY-16=184 (@0x745f0). No paging, no close band
 *              (close is CLR-key only → StartMenu; cancel is ART only @0x746e0).
 *  'endmenu' — EndMenu (S=9): 8-col x 4-row ICON grid, setMenu(4,8,30)
 *              (@0x734c8/@0x734cc/@0x734d4) + setPage(32) (@0x734e0) = ONE
 *              page holding all 30 cells; origin x0=CX-94=26 (@0x73708),
 *              y0=CY-33=167 (@0x736c0), pitchX 24 (@0x73784), pitchY 23
 *              (@0x737c4), cell 21x21 (@0x73514/@0x73518, pitch re-cited
 *              @0x73520/@0x73524); per-cell `getSwitchEnd @0x40208` feeds
 *              drawIcon's SWITCH value 3/0 (@0x7376c/@0x73770): locked = GMEM
 *              dot, open = roundRect + CMENU 15 + cursor; header "달성도 n/30"
 *              ("%s %d%s%d" @0x85e48) at y142 (@0x73a1c) with frame
 *              (38,137,164,20); selected-cell footer dscBox(346) +
 *              edgeBox(52,277,136,18) + num-title @281 + subject @355
 *              (subject even locked); scrollbar ONLY when pages>1 (@0x737e4
 *              → never here). Touch = subtitle-first, then
 *              ProcessTouchTable(26,167,24,23) (@0x73474-94); subtitle tap
 *              synthesises CLR (mvn #0xf @0x7349c). OK → EndDsc UNGATED
 *              (@0x74404); CLR → hub Collection_OnMsgOpen (@0x74420).
 *  'keyword' — KeywordMenu (S=8): per-type 8x4 grid setMenu(4,8,countAll)
 *              + setPage(32), sw0 dots, tab strip (84+20i,129,16/14,15),
 *              hub header fill (80,140,84,20) + count/165 @145 (no frame),
 *              footer modes, scrollbar iff pages>1; OK UNGATED in hub
 *              (beq @0x5ae04); CLR → hub (KeyClear hub arm @0x594d4).
 *  'profile' — CharInfo page (S=7b): band + CH_%02d portrait (action 22, or
 *              24 for char 0/4 while showHero==0) + labels + fields + 5x2
 *              enabled-only grid 10/page + edgeBox(21,336,117,18) footer;
 *              OK → CharDsc (@0x2fb48), CLR → char list.
 *  'detail'  — KeywordDsc (S=8d) / EndDsc (S=9d) / CharDsc (S=7c): shared
 *              page-text furniture — frame (0,137,240,196) (@0x59044),
 *              arrows (25,155)/(180,155) (@0x590a8/@0x591e0), dots+separator,
 *              divider (15,205,210,1) (@0x59218), title y191 (CY-9 @0x73278),
 *              body (26,225,188,94,6 lines) + scroll (216,224,89)
 *              (initPageText arg arithmetic on the LCD struct, slot 0x8c554);
 *              keyword/profile read-mark 2→3 on open (@0x40178/@0x40404);
 *              EndDsc has NO mark, adds subject (+25 @0x732f0);
 *              up/down = page ∓1 wrap, left/right = ENTRY step wrap.
 *              The keyword illustration is NOT part of this plan: the
 *              native '0' key (KeywordDscMenu_KeyPressed @0x5afa8: key 0x30,
 *              _keyDscIdx != -1, switch non-zero via 0x40120 → bl
 *              KeywordDscMenu_loadKeywordImg @0x5afec/0x593b8, _isKeyImgShow=1
 *              @0x5aff4) and its overlay (KeywordDscMenu_Render @0x59984:
 *              PERCENT-80 wash, ic/IMG_CU_%02d centred, 3px 0x262e21 frame;
 *              '0'-hint CMENU 11/12|13 after drawCancel) are owned by the hub
 *              adapter (src/ui/rop2/host/collection-hub.js kwImg /
 *              paintKwImage), painted over this plan; the plan carries no
 *              illustration note.
 *  Char (S=7) mirrors the notebook CharMenu leaf (init @0x2fe8c +
 *  OnMsgOpen @0x2fabc, 1 col x 9 pills, enabled-only rows, OK → CharInfo
 *  profile @0x2f53c) under the hub header (frame + "달성도 n/90" @131) —
 *  the in-game leaf consts in src/render/rop2/menu.js are reused, never
 *  re-derived.
 *
 *  LEGACY shims (kept ONLY so sibling suites that pin the old invention keep
 *  passing — tests/keyword-collection-faithful.test.js HOLE pin): the
 *  8-rows/page text gallery, the bottom close band and the gallery window
 *  math have NO native counterpart and are NOT used by any live flow.
 */

export {
  ROP2_COLLECTION_SECTIONS,
  ROP2_COLLECTION_SELECT,
  ROP2_COLLECTION_MAIN,
  ROP2_COLLECTION_HEADER,
  ROP2_COLLECTION_POPUP,
  ROP2_COLLECTION_ENDMENU,
  ROP2_COLLECTION_CHAR_HEADER,
  ROP2_COLLECTION_DSC,
  ROP2_SUBTITLE_ZONE,
  ROP2_KW_HUB_HEADER,
  ROP2_REWARD_POPUP,
  ROP2_TEXT_POPUP,
  ROP2_COLLECTION_GALLERY,
  ROP2_COLLECTION_CLOSE_ZONE,
} from './collection/geometry.js';
export {
  collectionGalleryRowAt,
  collectionGalleryWindow,
  collectionMainRowAt,
  collectionEndCellAt,
  collectionSubtitleTap,
  collectionKeywordCellAt,
  collectionProfileCellAt,
  collectionDetailTouch,
  collectionPortraitAction,
} from './collection/hit-test.js';
export { rop2TapOutcome } from './collection/shared.js';
export { describeRoP2CollectionDraw } from './collection/describe-detail.js';
export { paintRoP2CollectionPlan } from './collection/paint-ops-b.js';
