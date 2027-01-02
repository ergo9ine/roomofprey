// @ts-check
/**
 * Isolated native secondary-menu components: character / keyword /
 * options / help pure state models + accessible mounts + host adapter.
 *
 * Bounded independent package (native-menu-secondary-contract.md). This
 * module creates NO live VM writes and NO persistence on mere preview:
 * - keyword read-state changes via the explicit detail-OPEN intent
 *   (`open-keyword-detail` with `markRead:true`, native
 *   `setSwitchKeywordRead@0x3b7dc` at entry `0x4bdd4..0x4bde4`),
 *   dispatched by the host through the existing keyword owner; every
 *   dismissal (OK/cancel/any-touch) emits `close-keyword-detail` with
 *   the snapshot and selection unchanged;
 * - options apply immediately through host intents, commit on OK and (Pack 1)
 *   on the cancel-icon touch (the APK touch UI has no OK control:
 *   OptionMenu_checkTouchPoint 0x5a814 -> MainFrame_checkPointCancel
 *   0x4dc94 sends key -16 -> 0x5b31c OptionMenu_SaveFile with the live
 *   values), and revert to `before` (`_iOptBefSel`) and save on the
 *   cancel KEYS only (Approved ROP1-B104, S15-01); the 5 option values
 *   + 3 ending bytes travel as
 *   complete save snapshots via `optionChangeIntents`,
 *   `optionsSaveIntent`, and `options-commit` — production persistence
 *   must use exactly those, never the `options:null` compatibility
 *   shape from bare `optionApplyIntents`; SMS/padding bytes stay with
 *   the existing profile owner (this package constructs no second
 *   store);
 * - every other transition is a pure state copy over an immutable
 *   source snapshot.
 *
 * Integration API (host-owned, root delegates later):
 * - Source snapshot: `{ charStates[25], keywordStates[80], options[5],
 *   endings[3], catalogs, rtcmTexts, helpTexts?, revision }`.
 *   `catalogs` is a frozen `loadCatalogs` handle; `rtcmTexts` is the
 *   injected exact common RTCM array (15 entries, never fabricated here);
 *   `helpTexts` defaults to the exact bank3 extraction in
 *   `src/resources/native-help-text.js`.
 * - Each `create*` copies inputs; each `*Key/*Touch` returns
 *   `{ state, effect }` where effect is null or a host intent such as
 *   `{ type: 'open-character-detail', row }`,
 *   `{ type: 'open-keyword-detail', id, markRead }`,
 *   `{ type: 'close-keyword-detail', id }`,
 *   `{ type: 'options-apply', intents }`, `{ type: 'options-commit', ... }`,
 *   `{ type: 'close', reason }`. The model never calls audio/VM/storage.
 * - Ownership: every state carries `ownerRevision` plus `ownerId`
 *   (null for legacy callers). Hosts must allocate one active owner per
 *   menu opening via `createMenuOwner()` and pass it to `create*`/`mount*`
 *   and `paintPlan`; detached owners suppress deferred callbacks and
 *   stale paints. The host must additionally `advanceOwner(owner)` per
 *   selection/content transition and `restampState(state, owner)` the
 *   result — components preserve revisions, they never auto-invalidate
 *   same-owner plans. Legacy numeric revisions still work only for
 *   ownerless states/plans and must not be the production
 *   cross-opening route.
 *
 * Outer-owner routing contract: the outer notebook owner owns tab
 * switching, back routing, and key exclusivity (timer/playtime pause
 * included). Mounts only emit intents for their own native zones;
 * detail mounts expose an exclusive full-screen any-touch dismiss
 * surface while open, and must be unmounted (see the returned
 * `{ unmount }` handle) before the outer owner routes elsewhere.
 *
 * Native geometry below is logical 240x400. MainFrame_isPointInZone
 * 0x4db3c accepts both rectangle edges, but Approved ROP1-B136 (S08-01)
 * makes the Pack-1 menu zones end one pixel earlier on the right/bottom
 * so they match their drawn art (`start <= p < start + length`). Touch is
 * select-then-confirm:
 * touching a different row/cell selects, touching the already-selected
 * one confirms. Keyboard Enter/Space map to a single native OK (-5).
 *
 * Browser-safe pure models; DOM work stays inside mount* (safe to import
 * in Node tests with a stub document).
 */

export { LOGICAL_WIDTH, LOGICAL_HEIGHT, cancelZoneOf, cancelGlyphOf, CANCEL_ZONE, CANCEL_GLYPH, DSCR_FRAME, DSCR_TEXT, DETAIL_FRAME, DETAIL_BODY, COLOR_CHAR_NORMAL, COLOR_CHAR_STATE2, COLOR_SELECTED_VALUE, COLOR_UNSELECTED, COLOR_CATEGORY_RED, COLOR_CATEGORY_DIM, COLOR_FOOTER_HINT, COLOR_SCROLLBAR_TRACK, COLOR_SCROLLBAR_THUMB, COLOR_ARROW_DIM, COLOR_HELP_BODY, COLOR_HELP_GREEN_BODY, pointInRect, isCancelTouch, arrowLines, scrollBarPlan, scrollBarHit } from './native-secondary-menu/shared.js';
export { withRevision, createMenuOwner, advanceOwner, restampState, withOwner, isLiveFor, isCurrentRevision } from './native-secondary-menu/owner.js';
export { CHAR_PAGE_SIZE, charRowOriginOf, CHAR_ROW_ORIGIN, CHAR_ROW_PITCH, CHAR_ROW_ZONE, CHAR_SCROLLBAR, buildCharacterRows, characterRowOrigin, characterRowZone, characterPageCount, createCharacterList, characterVisibleRows, characterListKey, characterListTouch, createCharacterDetail, CHAR_DETAIL_GEOMETRY, characterDetailKey, characterDetailTouch } from './native-secondary-menu/character.js';
export { KEYWORD_CATEGORY_COUNT, KEYWORD_GRID_COLS, KEYWORD_GRID_ROWS, KEYWORD_PER_PAGE, KEYWORD_GRID_ORIGIN, KEYWORD_GRID_PITCH, KEYWORD_TAB_ORIGIN, KEYWORD_SCROLLBAR, KEYWORD_PAGE_BAR, keywordPageBarDirection, ENDING_GRID_ORIGIN, ENDING_GRID_PITCH, ENDING_IDS, buildKeywordEnabledIds, keywordCellOrigin, keywordCellZone, keywordCellTouchZone, keywordCategoryZone, createKeywordMenu, keywordPageCount, keywordRenderState, keywordGridStep, KEYWORD_CATEGORY_ARROW_ZONES } from './native-secondary-menu/keyword-state.js';
export { keywordKey, openKeywordDetailEffect } from './native-secondary-menu/keyword-keys.js';
export { keywordTouch } from './native-secondary-menu/keyword-touch.js';
export { createKeywordDetail, keywordDetailKey, keywordDetailTouch, isEndingUnlocked, createEndingDetail, endingDetailKey, endingDetailTouch } from './native-secondary-menu/keyword-detail.js';
export { OPTION_FPS, OPTION_DEFAULTS, OPTION_MAX, OPTION_LABEL_RTCM, OPTION_ROW_COUNT, optionGeometryOf, OPTION_GEOMETRY, optionRowY, optionRowZone, optionRowRange, optionStepRight, optionStepLeft, nativeTextWidth, cp949ByteLengthOf, optionLabelPair, optionSelectedLeft, optionOnOffText, optionTextModeText, createOptionsMenu, optionsSaveIntent, optionApplyIntents, optionChangeIntents, optionsKey, optionsTouch } from './native-secondary-menu/options.js';
export { HELP_WIDTH, HELP_MAX_LINES, HELP_LINE_HEIGHT, helpGeometryOf, HELP_GEOMETRY, helpTitleBar, HELP_ICON_TOPIC, helpDefaultColor, tokenizeHelpBody, helpPrintableLines, reflowHelpPage, paginateHelpBody, layoutHelpBody, helpPageCount, helpPageLines, createHelpMenu, helpSetTopic, helpRenderCached, helpKey, helpTouch, isHelpGreenTopic } from './native-secondary-menu/help.js';
export { QUIT_ROW_COUNT, quitRowOriginOf, QUIT_ROW_ORIGIN, QUIT_ROW_PITCH, QUIT_ROW_ZONE, QUIT_TEXT_IDS, QUIT_UNDERLINE, quitRowOrigin, quitRowZone, createQuitMenu, quitKey, quitTouch } from './native-secondary-menu/quit.js';
export { createSourceSnapshot } from './native-secondary-menu/snapshot.js';
export { clearEl, scrollBarHalfRects, mountCharacterList, mountCharacterDetail, mountKeywordMenu, mountKeywordDetail, mountOptionsMenu, mountHelpMenu, mountQuitMenu } from './native-secondary-menu/mount.js';
