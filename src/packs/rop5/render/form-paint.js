/** RoP5 shared UI overlay painters: TalkBox/NamePlate/TalkS chrome (`P5-5`) and
 *  router/modal form-stack canvas rendering (`P5-4`).
 *
 * Pure planning + canvas 2D painting over canonical 960x640 design space.
 * Missing sprite sets or drawables silent-skip (matching `cGameSprite::Draw`
 * @0x192aac), and mock contexts without text/rect primitives degrade cleanly.
 *
 * @module render/rop5/form-paint
 */
import { getRoP5Text } from '../core/tables.js';
import { formatGameOverText } from '../ui/gameover.js';
import {
  isRoP5TypingEnd, printAnchorFor, printTextBox, ROP5_PRINT_MARGIN, ROP5_TALK_BUTTONS, rop5TalkButtonRect,
  typewriterLineClip,
} from '../ui/dialogue.js';
import { ROP5_SAVE_POPUP_TEXT_ROWS, rop5RouteLayout } from '../ui/screens.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from './typography.js';
import { isRoP5SmallUi } from '../ui/dialogue.js';
import { paintRoP5Scene, resolveRoP5MarkerSprite } from './scene.js';
import { createRop5TreePainter } from './tree-painter.js';
import { createAsyncFormPrefetchGate } from '../../../platform/ui-stack/prefetch-gate.js';
import { drawCflUiForm } from '../ui/cfl-ui/index.js';
import {
  createCflUiCollectionForm,
  createCflUiExtraForm,
  createCflUiGameMenuForm,
  createCflUiOptionsForm,
  createCflUiPopupForm,
} from '../ui/cfl-ui/forms/index.js';
import {
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiItemInfoPopupForm,
  createCflUiSubsForm,
  createCflUiSystemMenuForm,
  createCflUiWorldMapForm,
} from '../ui/cfl-ui/ingame/index.js';
import {
  ROP5_FORM43_HYDRATION,
  ROP5_ROUTE_BITMAP_IMAGES,
  ROP5_ROUTE_REQUIRED_SETS,
  createCflUiRouteMapForm,
  rop5RouteRequiredSets,
} from '../ui/cfl-ui/forms/routemap-form.js';
import { planRoP5ChoiceChromeOps } from './choice-chrome.js';

const TALK_SPRITE_SET = 5;

function hydrationSpriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

function emptyFormHydration() {
  return Object.freeze({
    panels: Object.freeze([]),
    sprites: Object.freeze([]),
    hideSets: Object.freeze([]),
  });
}

const ROP5_FORM4_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'GameMenuBG', 'MainGoalText', 'SubGoalText', 'LocationText', 'CancelBut', 'SaveBut', 'StoryBut', 'CollBut', 'SystemBut',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(4, 0, 'form-background'),
    hydrationSpriteEntry(4, 19, 'form-card-label', 'SaveBut'),
    hydrationSpriteEntry(4, 22, 'form-card-label', 'StoryBut'),
    hydrationSpriteEntry(4, 25, 'form-card-label', 'CollBut'),
    hydrationSpriteEntry(4, 28, 'form-card-label', 'SystemBut'),
    hydrationSpriteEntry(4, 3, 'form-card', 'SaveBut'),
    hydrationSpriteEntry(4, 7, 'form-card', 'StoryBut'),
    hydrationSpriteEntry(4, 11, 'form-card', 'CollBut'),
    hydrationSpriteEntry(4, 15, 'form-card', 'SystemBut'),
    hydrationSpriteEntry(263, 0, 'form-cancel', 'CancelBut'),
    hydrationSpriteEntry(30, 0, 'form-unread', 'CollBut'),
    hydrationSpriteEntry(30, 1, 'form-unread', 'CollBut'),
    hydrationSpriteEntry(30, 2, 'form-unread', 'CollBut'),
    hydrationSpriteEntry(10, 0, 'form-panel', 'MainGoalText'),
    hydrationSpriteEntry(10, 3, 'form-banner'),
    hydrationSpriteEntry(10, 12, 'form-panel', 'LocationText'),
    hydrationSpriteEntry(10, 9, 'form-banner'),
  ]),
  hideSets: Object.freeze([30]),
});

const ROP5_FORM13_HYDRATION = Object.freeze({
  panels: Object.freeze(['OptionBtn', 'HelpBtn', 'MainMenuBtn', 'CancelBtn']),
  sprites: Object.freeze([
    hydrationSpriteEntry(21, 23, 'form-background'),
    hydrationSpriteEntry(17, 23, 'form-banner'),
    hydrationSpriteEntry(21, 0, 'form-banner'),
    hydrationSpriteEntry(21, 3, 'form-banner'),
    hydrationSpriteEntry(18, 0, 'form-banner'),
    hydrationSpriteEntry(18, 3, 'form-banner'),
    hydrationSpriteEntry(18, 16, 'form-card', 'OptionBtn'),
    hydrationSpriteEntry(18, 20, 'form-card-label', 'OptionBtn'),
    hydrationSpriteEntry(18, 23, 'form-card-label', 'OptionBtn'),
    hydrationSpriteEntry(18, 26, 'form-card', 'HelpBtn'),
    hydrationSpriteEntry(18, 30, 'form-card-label', 'HelpBtn'),
    hydrationSpriteEntry(18, 33, 'form-card-label', 'HelpBtn'),
    hydrationSpriteEntry(18, 36, 'form-card', 'MainMenuBtn'),
    hydrationSpriteEntry(18, 40, 'form-card-label', 'MainMenuBtn'),
    hydrationSpriteEntry(18, 43, 'form-card-label', 'MainMenuBtn'),
    hydrationSpriteEntry(263, 0, 'form-cancel', 'CancelBtn'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM14_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'GamePlayBtnA', 'GamePlayBtnB', 'SoundBtnA', 'SoundBtnB', 'CancelBtn', 'DefaultBtn',
    'IDVersionText', 'GamePlay_TextLine1', 'GamePlay_TextLine2',
    'GamePlay_Line1_Text', 'GamePlay_Line2_Text',
    'Sound_TextLine1', 'Sound_TextLine2', 'Sound_TextLine3',
    'Sound_Line1_Text', 'Sound_Line2_Text', 'Sound_Line3_Text',
    'Touch_LogoutBtn', 'Touch_WithdrawalBtn', 'Touch_CustomerCenterBtn',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(21, 23, 'form-background'),
    hydrationSpriteEntry(17, 23, 'form-banner'),
    hydrationSpriteEntry(17, 15, 'form-rail'),
    hydrationSpriteEntry(21, 0, 'form-banner'),
    hydrationSpriteEntry(21, 3, 'form-banner'),
    hydrationSpriteEntry(28, 23, 'form-rail'),
    hydrationSpriteEntry(28, 26, 'form-rail'),
    hydrationSpriteEntry(263, 0, 'form-cancel', 'CancelBtn'),
    hydrationSpriteEntry(263, 1, 'form-cancel', 'CancelBtn'),
    hydrationSpriteEntry(28, 19, 'form-card', 'DefaultBtn'),
    hydrationSpriteEntry(28, 20, 'form-card', 'DefaultBtn'),
    hydrationSpriteEntry(28, 29, 'form-card', 'GamePlayBtnA'),
    hydrationSpriteEntry(28, 33, 'form-card', 'GamePlayBtnA'),
    hydrationSpriteEntry(28, 36, 'form-card', 'SoundBtnA'),
    hydrationSpriteEntry(28, 40, 'form-card', 'SoundBtnA'),
    hydrationSpriteEntry(28, 0, 'form-card'),
    hydrationSpriteEntry(28, 1, 'form-card'),
    hydrationSpriteEntry(28, 4, 'form-card'),
    hydrationSpriteEntry(28, 5, 'form-card'),
    hydrationSpriteEntry(28, 8, 'form-card'),
    hydrationSpriteEntry(28, 9, 'form-card'),
    hydrationSpriteEntry(28, 46, 'form-panel'),
    hydrationSpriteEntry(28, 43, 'form-panel'),
    hydrationSpriteEntry(28, 49, 'form-card', 'Touch_LogoutBtn'),
    hydrationSpriteEntry(28, 51, 'form-card', 'Touch_LogoutBtn'),
    hydrationSpriteEntry(28, 53, 'form-card', 'Touch_WithdrawalBtn'),
    hydrationSpriteEntry(28, 55, 'form-card', 'Touch_WithdrawalBtn'),
    hydrationSpriteEntry(28, 57, 'form-card', 'Touch_CustomerCenterBtn'),
    hydrationSpriteEntry(28, 59, 'form-card', 'Touch_CustomerCenterBtn'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM22_HYDRATION = emptyFormHydration();
const ROP5_FORM31_HYDRATION = emptyFormHydration();
const ROP5_FORM34_HYDRATION = emptyFormHydration();

const ROP5_FORM35_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'pnlWorldMapBG', 'pnlLocationInfoTextArea', 'pnlLocationImageArea', 'pnlHighestLayer',
    'pnlArrowUp', 'pnlArrowDown', 'pnlArrowLeft', 'pnlArrowRight',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(422, 0, 'form-rail'),
    hydrationSpriteEntry(422, 3, 'form-arrow'),
    hydrationSpriteEntry(422, 6, 'form-arrow'),
    hydrationSpriteEntry(422, 9, 'form-arrow'),
    hydrationSpriteEntry(422, 12, 'form-arrow'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM8_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'cusUIDraw', 'SmallTxt_B', 'SmallTxt_S', 'MediumTxt_B', 'MediumTxt_S',
    'LeftButtonTxt', 'RightButtonTxt', 'AllTouch', 'LeftButton', 'RightButton',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(27, 3, 'modal-card'),
    hydrationSpriteEntry(27, 7, 'modal-icon'),
    hydrationSpriteEntry(27, 9, 'form-card', 'LeftButton'),
    hydrationSpriteEntry(27, 13, 'form-card', 'RightButton'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM12_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3', 'CollectionItem_0',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(17, 23, 'form-background'),
    hydrationSpriteEntry(17, 0, 'form-chrome'),
    hydrationSpriteEntry(17, 3, 'form-chrome'),
    hydrationSpriteEntry(17, 6, 'form-chrome'),
    hydrationSpriteEntry(17, 9, 'form-chrome'),
    hydrationSpriteEntry(17, 15, 'form-rail'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM28_HYDRATION = Object.freeze({
  panels: Object.freeze([]),
  sprites: Object.freeze([
    hydrationSpriteEntry(85, 3, 'modal-card'),
    hydrationSpriteEntry(85, 0, 'modal-banner'),
    hydrationSpriteEntry(85, 6, 'modal-item-frame'),
    hydrationSpriteEntry(1022, 0, 'form-skip'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM29_HYDRATION = Object.freeze({
  panels: Object.freeze([]),
  sprites: Object.freeze([
    hydrationSpriteEntry(86, 3, 'modal-card'),
    hydrationSpriteEntry(86, 0, 'modal-banner'),
    hydrationSpriteEntry(86, 6, 'modal-item-frame'),
    hydrationSpriteEntry(1022, 0, 'form-skip'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_FORM48_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'pnlBG', 'pnlTitle', 'EndingBtn', 'AchievementBtn', 'ArtworkBtn', 'SoundBtn',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(470, 0, 'form-background'),
    hydrationSpriteEntry(22, 0, 'form-rail'),
    hydrationSpriteEntry(465, 0, 'form-header'),
    hydrationSpriteEntry(22, 23, 'form-cancel', 'ExtraCancel'),
    hydrationSpriteEntry(465, 43, 'form-banner'),
    hydrationSpriteEntry(465, 3, 'form-card', 'EndingBtn'),
    hydrationSpriteEntry(465, 7, 'form-card', 'AchievementBtn'),
    hydrationSpriteEntry(465, 11, 'form-card', 'ArtworkBtn'),
    hydrationSpriteEntry(465, 15, 'form-card', 'SoundBtn'),
    hydrationSpriteEntry(465, 31, 'form-card', 'EndingBtn'),
    hydrationSpriteEntry(465, 34, 'form-card', 'AchievementBtn'),
    hydrationSpriteEntry(465, 37, 'form-card', 'ArtworkBtn'),
    hydrationSpriteEntry(465, 40, 'form-card', 'SoundBtn'),
    hydrationSpriteEntry(465, 19, 'form-card', 'EndingBtn'),
    hydrationSpriteEntry(465, 22, 'form-card', 'AchievementBtn'),
    hydrationSpriteEntry(465, 25, 'form-card', 'ArtworkBtn'),
    hydrationSpriteEntry(465, 28, 'form-card', 'SoundBtn'),
  ]),
  hideSets: Object.freeze([30]),
});

const ROP5_FORM59_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'pnlBg', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn',
  ]),
  sprites: Object.freeze([
    hydrationSpriteEntry(906, 0, 'modal-card'),
    hydrationSpriteEntry(906, 7, 'form-cancel', 'pnlTouch_CloseBtn'),
  ]),
  hideSets: Object.freeze([]),
});

const ROP5_POPUP_REQUIRED_SETS = Object.freeze([27, 28, 32, 85, 86, 564, 906, 918, 1022]);
const ROP5_COLLECTION_REQUIRED_SETS = Object.freeze([16, 17, 19, 21, 30, 263, 1127, 1128, 1130]);
const ROP5_EXTRA_REQUIRED_SETS = Object.freeze([22, 30, 72, 263, 465, 466, 467, 468, 469, 470, 929]);

const ROP5_GAMEMENU_REQUIRED_SETS = Object.freeze([4, 10, 263, 30]);
const ROP5_SYSTEMMENU_REQUIRED_SETS = Object.freeze([17, 18, 21, 263]);
const ROP5_OPTIONS_REQUIRED_SETS = Object.freeze([21, 17, 28, 263]);
const ROP5_INSIGHT_REQUIRED_SETS = Object.freeze([31, 37, 67, 564]);
const ROP5_INQUIRY_REQUIRED_SETS = Object.freeze([67, 201, 289, 564, 918]);
const ROP5_SUBS_REQUIRED_SETS = Object.freeze([67, 297, 300, 564]);
const ROP5_WORLDMAP_REQUIRED_SETS = Object.freeze([
  423, ...Array.from({ length: 22 }, (_, i) => 424 + i), 422,
]);

const OPTION_CHROME_REGS = Object.freeze([4, 7, 109, 112, 115, 118, 121, 125]);
const OPTION_GAMEPLAY_ROW_REGS = Object.freeze([13, 17, 21, 27, 31, 35, 41, 44, 48, 49, 53, 57, 58, 59]);
const OPTION_SOUND_ROW_REGS = Object.freeze([64, 68, 72, 78, 82, 86, 92, 96, 100, 106]);
const OPTION_BASE_PRESS_PAIRS = Object.freeze([
  ['CancelBtn', 121, 122], ['DefaultBtn', 125, 126],
  ['GamePlayBtnA', 129, 130], ['GamePlayBtnB', 129, 130],
  ['GamePlayBtnA', 133, 134], ['GamePlayBtnB', 133, 134],
  ['SoundBtnA', 136, 137], ['SoundBtnB', 136, 137],
  ['SoundBtnA', 140, 141], ['SoundBtnB', 140, 141],
  ['Touch_LogoutBtn', 44, 46], ['Touch_WithdrawalBtn', 49, 51], ['Touch_CustomerCenterBtn', 53, 55],
]);
const OPTION_ARROW_PRESS_ROWS = Object.freeze([
  ['GamePlay_Line1_LBtn', 'GamePlay_Line1_RBtn', 13, 21, 17],
  ['GamePlay_Line2_LBtn', 'GamePlay_Line2_RBtn', 27, 35, 31],
  ['Sound_Line1_LBtn', 'Sound_Line1_RBtn', 64, 72, 68],
  ['Sound_Line2_LBtn', 'Sound_Line2_RBtn', 78, 86, 82],
  ['Sound_Line3_LBtn', 'Sound_Line3_RBtn', 92, 100, 96],
]);

function buildOptionPressPairs() {
  const pairs = OPTION_BASE_PRESS_PAIRS.map(([panel, rest, pressed]) => Object.freeze({ panel, rest, pressed }));
  for (const [left, right, leftRest, rightRest, plateRest] of OPTION_ARROW_PRESS_ROWS) {
    pairs.push(
      Object.freeze({ panel: left, rest: leftRest, pressed: leftRest + 1 }),
      Object.freeze({ panel: right, rest: rightRest, pressed: rightRest + 1 }),
      Object.freeze({ panel: left, rest: plateRest, pressed: plateRest + 1 }),
      Object.freeze({ panel: right, rest: plateRest, pressed: plateRest + 1 }),
    );
  }
  return Object.freeze(pairs);
}

const OPTION_PRESS_PAIRS = buildOptionPressPairs();

function optionPressedPanels(value) {
  if (typeof value === 'string' && value) return [value];
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === 'string' && entry);
  if (value && typeof value === 'object' && typeof value.panel === 'string') return [value.panel];
  return [];
}

function rop5OptionsActiveRegs(tab = 'gameplay', pressedPanel = null) {
  const sound = typeof tab === 'string' && tab.trim().toLowerCase() === 'sound';
  const rowRegs = sound ? OPTION_SOUND_ROW_REGS : OPTION_GAMEPLAY_ROW_REGS;
  const tabRegs = sound ? [129, 140] : [133, 136];
  const regs = new Set([...OPTION_CHROME_REGS, ...rowRegs, ...tabRegs]);
  for (const panel of optionPressedPanels(pressedPanel)) {
    for (const pair of OPTION_PRESS_PAIRS) {
      if (pair.panel === panel && regs.has(pair.rest)) {
        regs.delete(pair.rest);
        regs.add(pair.pressed);
      }
    }
  }
  return regs;
}

/**
 * Canonical native form hydration bank (`cBaseForm*::OnConstruct` +
 * `ShowWindow(1)` calls). The shipped menu forms keep most of their sprite
 * leaves under `idWord & 0x8000` ancestors until `OnConstruct` reveals the
 * live page; pruning those subtrees is what left the port on `#141e2e`
 * debug wireframes. Every entry below names the panel set the native page
 * shows and the binary sprite cuts that page paints.
 *
 * `panel`: native control name (documented in `.analysis/rop5/audit/L-screens.md`).
 * `sprites`: `{ set, data, role, panel? }` leaves to reveal from the parsed tree;
 * the optional `panel` tag tells the button painter that this control's native
 * face IS hydrated (otherwise a wireframe plate is painted).
 * `hideSets`: sprite sets that must stay hidden on this page (empty unread
 * ovals on archive forms).
 */
export const ROP5_FORM_HYDRATION = Object.freeze({
  4: ROP5_FORM4_HYDRATION,
  8: ROP5_FORM8_HYDRATION,
  12: ROP5_FORM12_HYDRATION,
  13: ROP5_FORM13_HYDRATION,
  14: ROP5_FORM14_HYDRATION,
  22: ROP5_FORM22_HYDRATION,
  28: ROP5_FORM28_HYDRATION,
  29: ROP5_FORM29_HYDRATION,
  31: ROP5_FORM31_HYDRATION,
  34: ROP5_FORM34_HYDRATION,
  35: ROP5_FORM35_HYDRATION,
  43: ROP5_FORM43_HYDRATION,
  48: ROP5_FORM48_HYDRATION,
  59: ROP5_FORM59_HYDRATION,
  62: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
  63: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
  64: Object.freeze({
    panels: Object.freeze(['pnlBG', 'pnlCard', 'CancelBtn']),
    sprites: Object.freeze([Object.freeze({ set: 907, data: 0, role: 'form-background' })]),
    hideSets: Object.freeze([]),
  }),
});

/** Offline Form 62/63/64 background set (`ROP5_FORM_HYDRATION[62..64]`). */
const ROP5_OFFLINE_FORM_REQUIRED_SETS = Object.freeze([906, 907]);

/** Sprite sets static preloading must warm per native-art form (Wave 2 canonical banks). */
export const ROP5_FORM_REQUIRED_SETS = Object.freeze({
  4: ROP5_GAMEMENU_REQUIRED_SETS,
  8: ROP5_POPUP_REQUIRED_SETS,
  12: ROP5_COLLECTION_REQUIRED_SETS,
  13: ROP5_SYSTEMMENU_REQUIRED_SETS,
  14: ROP5_OPTIONS_REQUIRED_SETS,
  22: ROP5_INSIGHT_REQUIRED_SETS,
  28: ROP5_POPUP_REQUIRED_SETS,
  29: ROP5_POPUP_REQUIRED_SETS,
  31: ROP5_INQUIRY_REQUIRED_SETS,
  34: ROP5_SUBS_REQUIRED_SETS,
  35: ROP5_WORLDMAP_REQUIRED_SETS,
  43: ROP5_ROUTE_REQUIRED_SETS,
  48: ROP5_EXTRA_REQUIRED_SETS,
  59: ROP5_POPUP_REQUIRED_SETS,
  62: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  63: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  64: ROP5_OFFLINE_FORM_REQUIRED_SETS,
  66: ROP5_POPUP_REQUIRED_SETS,
  67: ROP5_POPUP_REQUIRED_SETS,
});

const ROP5_MODAL_SCREENS = Object.freeze(new Set([
  'popup', 'confirm', 'timeup', 'gameover', 'popupInfo', 'popupItem', 'popupChar',
]));

/** Native Form 8 (`1_7.bin`) horizontal band (`MediumTxt_B`) + wide YES/NO rest rects. */
const ROP5_FORM8_RECTS = Object.freeze({
  band: Object.freeze({ x: 81, y: 264, w: 800, h: 117 }),
  yes: Object.freeze({ x: 148, y: 385, w: 340, h: 120 }),
  no: Object.freeze({ x: 491, y: 385, w: 340, h: 120 }),
});

/** Native Form 59 (`1_58.bin`) dialog frame/reg 76..78 rest rects (960x640). */
const ROP5_MODAL_RECTS = Object.freeze({
  card: Object.freeze({ x: 251, y: 116, w: 457, h: 391 }),
  yes: Object.freeze({ x: 247, y: 380, w: 230, h: 109 }),
  no: Object.freeze({ x: 477, y: 380, w: 230, h: 109 }),
  ok: Object.freeze({ x: 477, y: 380, w: 230, h: 109 }),
  close: Object.freeze({ x: 664, y: 126, w: 32, h: 32 }),
});

const ROP5_POPUP_YES_NO_TYPES = Object.freeze(new Set([1, 2, 4, 5, 9]));
const ROP5_POPUP_ALL_TOUCH_TYPES = Object.freeze(new Set([0, 3, 6, 7, 8]));

const OFFLINE_NOTICES = Object.freeze({
  'offline-extra-menu': '오프라인 모드에서는 엑스트라 갤러리를 열 수 없습니다.',
  'offline-all-owned': '오프라인 모드에서는 모든 에피소드와 아이템을 보유한 상태로 시작합니다.',
  'offline-social-unavailable': '오프라인 모드에서는 초대와 친구 기능을 사용할 수 없습니다.',
  'profile-menu': '오프라인 프로필 메뉴입니다. 저장 데이터는 이 기기에 보관됩니다.',
});

const PLAY_WARM_SETS = Object.freeze([
  5, 3, 231, 32, 70, 6, 8, 10, 11, 12, 15, 30, 68, 69, 71, 84, 85, 86,
  200, 215, 216, 217, 219, 230, 276, 289, 290, 295, 300, 564, 762, 763,
  813, 918, 919, 1022,
]);
const PLAY_WARM_IMAGES = Object.freeze([
  Object.freeze([32, 1]), Object.freeze([1184, 3]), Object.freeze([1184, 24]),
  Object.freeze([70, 2]), Object.freeze([70, 5]), Object.freeze([70, 7]),
  Object.freeze([230, 3]), Object.freeze([230, 4]), Object.freeze([230, 5]),
  Object.freeze([11, 0]), Object.freeze([11, 2]), Object.freeze([11, 3]),
  Object.freeze([658, 0]), Object.freeze([1183, 9]), Object.freeze([1183, 10]),
  Object.freeze([657, 0]),
]);

/** Warm core play sprite sets + raw bitmap-digit images on the art mount. */
export function rop5WarmPlayMount(mount) {
  if (!mount || typeof mount !== 'object') return 0;
  const spriteSet = typeof mount.assets?.spriteSet === 'function'
    ? mount.assets.spriteSet
    : (typeof mount.spriteSet === 'function' ? mount.spriteSet : null);
  const requestSet = typeof mount.requestSet === 'function' ? mount.requestSet : null;
  let warmed = 0;
  if (spriteSet || requestSet) {
    for (const setNo of PLAY_WARM_SETS) {
      if (spriteSet) {
        try {
          spriteSet.call(mount.assets ?? mount, setNo);
          warmed += 1;
        } catch {
          /* expected: a partial mock mount skips an unavailable set */
        }
      }
      if (requestSet) {
        try {
          requestSet.call(mount, setNo);
        } catch {
          /* expected: a partial mock mount skips an unavailable request */
        }
      }
    }
  }
  if (typeof mount.requestImage === 'function') {
    for (const pair of PLAY_WARM_IMAGES) {
      try {
        mount.requestImage(pair[0], pair[1]);
      } catch {
        /* expected: a partial mock mount skips an unavailable image */
      }
    }
  }
  return warmed;
}

/**
 * Anchored screen-space text box for TalkS (`1_1.bin` reg 32/33), TalkB (`1_5.bin` reg 17),
 * and TalkNa (`1_6.bin`). Preserves raw `ROP5_TALKBOX` constants unchanged while adapting
 * cleanly to `(viewW, viewH)`.
 */
export function anchoredRoP5TalkBox(form, uiSize = 'big', viewW = 960, viewH = 640) {
  const key = typeof form === 'string' ? form.toUpperCase() : '';
  const base = printTextBox(form, key === 'S' ? uiSize : undefined);
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  if (key === 'S') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.S);
    const y = uiSize === 'small' ? Math.max(0, H - 121) : Math.max(0, H - 167);
    return { ...base, w, origin: { x: base.origin.x, y } };
  }
  if (key === 'B') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.B);
    const h = Math.max(100, H - 130);
    return { ...base, w, h, origin: { x: 78, y: 87 } };
  }
  if (key === 'NA') {
    const w = Math.max(100, W - ROP5_PRINT_MARGIN.NA);
    return { ...base, w, h: H, origin: { x: 0, y: 0 } };
  }
  return base;
}

/**
 * Anchored screen-space NamePlate text rect (`1_1.bin` reg 16/21/26/31):
 * big L `(19, H-229=411)`, big R `(W-205=755, 411)`, small L `(19, H-174=466)`,
 * small R `(W-205=755, 466)`.
 */
export function anchoredRoP5NamePlate(side = 'L', uiSize = 'big', viewW = 960, viewH = 640) {
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  const small = uiSize === 'small';
  const absX = side === 'R' ? Math.max(0, W - 205) : 19;
  const absY = small ? Math.max(0, H - 174) : Math.max(0, H - 229);
  return { w: 186, h: 46, absX, absY };
}

const SCREEN_TITLES = Object.freeze({
  route: '회색도시 — 챕터 선택',
  options: '환경 설정',
  gameMenu: '게임 메뉴',
  menu: '시스템 메뉴',
  popup: '알림',
  popupItem: '아이템 획득',
  popupInfo: '정보 획득',
  popupChar: '인물 정보',
  collection: '컬렉션',
  inquiry: '심문',
  subs: '추리',
  insight: '통찰',
  gameover: '게임 오버',
  timeup: '시간 초과',
  confirm: '확인',
  extra: '엑스트라',
  shop: '상점 (오프라인 모두 보유)',
  invitation: '초대 (오프라인)',
  friend: '친구 (오프라인)',
  profile: '프로필',
  shortisode: '쇼트 에피소드',
  episodeClear: '에피소드 클리어',
});

const PANEL_LABELS = Object.freeze({
  CancelBtn: '닫기',
  CancelBut: '닫기',
  CloseBtn: '닫기',
  pnlTouch_CloseBtn: '닫기',
  LeftButton: '예',
  RightButton: '아니오',
  pnlTouch_LeftBtn: '예',
  pnlTouch_RightBtn: '아니오',
  YesBtn: '예',
  NoBtn: '아니오',
  OkBtn: '확인',
  ConfirmBtn: '확인',
  AllTouch: '터치하여 계속',
  pnlAllTouch: '터치하여 계속',
  pnlTouchSkip: '건너뛰기',
  SaveBut: '저장하기',
  LoadBut: '불러오기',
  StoryBut: '불러오기',
  SystemBut: '시스템',
  CollBut: '컬렉션',
  HelpBtn: '도움말',
  OptionBtn: '환경 설정',
  CollectionBtn: '컬렉션',
  ExtraBtn: '엑스트라',
  ShopBtn: '상점',
  InvitationBtn: '초대',
  FriendBtn: '친구',
  ProfileBtn: '프로필',
  TitleBtn: '타이틀로',
  MainMenuBtn: '챕터 선택',
  DefaultBtn: '초기화',
  RetryBtn: '다시 시도',
  GiveUpBtn: '포기하기',
  IntuBut: '직감',
  BackBtn: '뒤로',
  NextBtn: '다음',
  PrevBtn: '이전',
  GamePlayBtnA: '게임 플레이',
  GamePlayBtnB: '게임 플레이',
  SoundBtnA: '사운드',
  SoundBtnB: '사운드',
  GamePlay_Line1_LBtn: 'OFF',
  GamePlay_Line1_RBtn: 'ON',
  GamePlay_Line2_LBtn: 'OFF',
  GamePlay_Line2_RBtn: 'ON',
  Sound_Line1_LBtn: '줄이기',
  Sound_Line1_RBtn: '늘리기',
  Sound_Line2_LBtn: '줄이기',
  Sound_Line2_RBtn: '늘리기',
  Sound_Line3_LBtn: '줄이기',
  Sound_Line3_RBtn: '늘리기',
  Touch_LogoutBtn: '로그아웃',
  Touch_WithdrawalBtn: '탈퇴',
  Touch_CustomerCenterBtn: '고객센터',
});

const SAVE_POPUP_LABELS = Object.freeze({
  0: '저장하시겠습니까?',
  1: '저장중입니다..',
  2: '게임 저장이 완료되었습니다.',
});

function talkSpriteOp(role, x, y, dataIdx, opts = {}) {
  const sprite = {
    setNo: opts.setNo ?? TALK_SPRITE_SET,
    dataIdx,
    cutIdx: opts.cutIdx ?? 0,
  };
  if (Number.isFinite(opts.tick)) sprite.tick = opts.tick;
  const op = { kind: 'sprite', stage: 'uiOverlay', role, x, y, sprite };
  if (opts.clip) op.clip = opts.clip;
  return op;
}

function talkButtonSprite(pressed, name, x, y, opts = {}) {
  const dataIdx = pressed === name
    ? ROP5_TALK_BUTTONS[name].pressed.dataIdx
    : ROP5_TALK_BUTTONS[name].rest.dataIdx;
  const cutIdx = pressed === name
    ? 0
    : (Number.isInteger(opts.cutIdx) && opts.cutIdx >= 0 ? opts.cutIdx : 0);
  return talkSpriteOp(`talk-${name}`, x, y, dataIdx, { ...opts, cutIdx });
}

const TALK_LOOP_CUTS = Object.freeze({
  markerBig: 36,
  markerSmall: 38,
  talkB: 82,
  skip: 25,
});

/**
 * Native `cflUiSpriteGroup` settle for the TalkBox/skip controls: the group
 * plays its open data first (6 ticks for the SET_5 TalkS box `5:1` and the
 * skip groups `5:20`/`1022:2`, the second reg of each skip group in Forms
 * 2/6/7), then the loop data starts from cut 0. TalkB's box (`5:26`) is a
 * loose looping sprite with no open leg. Loop patterns are the shipped
 * `1_5.bin`/`1_1022.bin` cut durations: a long first cut, then 1 tick/cut.
 */
const TALK_LOOP_PATTERNS = Object.freeze({
  boxBig: Object.freeze({ first: 30, cuts: 35, appear: 6 }),
  boxSmall: Object.freeze({ first: 30, cuts: 38, appear: 6 }),
  skip: Object.freeze({ first: 35, cuts: 25, appear: 6 }),
  talkB: Object.freeze({ first: 0, cuts: 82, appear: 0 }),
});

/** Cut a looping sprite reaches after `steps` NextCut ticks (duration walk). */
function talkLoopCutAt(pattern, steps) {
  const total = Math.max(0, Math.trunc(steps) || 0);
  const cycle = pattern.first + pattern.cuts;
  const rest = total % cycle;
  if (rest <= pattern.first) return 0;
  return Math.min(pattern.cuts - 1, rest - pattern.first);
}

/**
 * Settle a supplied loop cut: when `supplied` is exactly the cut the loop
 * data reaches at total `tick` (the harness/live raw-cut contract), return
 * the cut at `tick - appear` (the open leg has consumed the first ticks).
 * Any other supplied cut is already settled and forwards verbatim.
 */
function settledTalkCut(pattern, tick, supplied) {
  if (!Number.isFinite(tick) || !(tick > 0)) return supplied;
  if (supplied !== talkLoopCutAt(pattern, tick)) return supplied;
  return talkLoopCutAt(pattern, Math.max(0, tick - pattern.appear));
}

/** Divider glow (`5:48`): one-shot fade-in held at its last cut, starting when the TalkBox gleam sweep starts (open 6 + first cut 31). */
function talkDividerGlowCut(tick) {
  if (!Number.isFinite(tick) || !(tick > 0)) return 0;
  return Math.max(0, Math.min(8, Math.trunc(tick) - 37));
}

function firstLiveCut(values) {
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return null;
}

function loopCutValue(values, fallback, count) {
  let value = firstLiveCut(values);
  if (value === null) value = Number.isInteger(fallback) && fallback >= 0 ? fallback : 0;
  return count > 0 ? value % count : value;
}

function talkDividerOps(x, y, tick, clip) {
  return [
    talkSpriteOp('talk-divider', x, y, 47, { clip }),
    talkSpriteOp('talk-divider-gleam', x, y, 48, { cutIdx: talkDividerGlowCut(tick), clip }),
  ];
}

function talkSkipClip(W, H) {
  return { x: Math.max(0, W - 116), y: Math.max(0, H - 57), w: 116, h: 48 };
}

function talkNameplateOps(W, H, smallUi, names) {
  return (names ?? []).map((nm) => {
    const right = nm?.side === 'R';
    const plateX = right ? (smallUi ? W - 257 : W - 368) : 0;
    const plateY = smallUi ? Math.max(0, H - 202) : Math.max(0, H - 277);
    const dataIdx = right ? (smallUi ? 15 : 12) : (smallUi ? 9 : 6);
    return talkSpriteOp('talk-nameplate', plateX, plateY, dataIdx);
  });
}

function talkSkipButtonOp(W, H, pressed, hideButtons, skipCut) {
  if (hideButtons) return [];
  const skipRect = rop5TalkButtonRect('skip', { width: W, height: H });
  return [talkButtonSprite(pressed, 'skip', skipRect.x, skipRect.y, {
    cutIdx: skipCut, clip: talkSkipClip(W, H),
  })];
}

function talkMidButtonOps(W, H, pressed, hideButtons) {
  if (hideButtons) return [];
  const autoX = Math.max(0, Math.round(W / 2) - 33);
  const logX = Math.max(0, Math.round(W / 2) + 145);
  const btnY = Math.max(0, H - 37);
  return [
    talkButtonSprite(pressed, 'auto', autoX, btnY, { clip: { x: autoX, y: btnY, w: 177, h: 37 } }),
    talkButtonSprite(pressed, 'backlog', logX, btnY, { clip: { x: logX, y: btnY, w: 177, h: 37 } }),
  ];
}

function talkSChromeOps(W, H, smallUi, names, opts = {}) {
  const { pressed = null, hideButtons = false, gleam = null, skipCut = 0, boxCut = null } = opts;
  const boxY = smallUi ? Math.max(0, H - 157) : Math.max(0, H - 245);
  // Native TalkS draw order (Form 2 regs): gleam box, skip group, name
  // plates, Auto/BackLog, then the `5:47` divider + `5:48` glow at
  // x=417, y=H-48. No scrim rect. [P5-G19] gated contexts hide the
  // Auto/BackLog/Skip corner controls — box + nameplates still paint.
  const ops = [
    talkSpriteOp('talk-box', 0, boxY, smallUi ? 3 : 0, {
      cutIdx: Number.isInteger(boxCut) ? boxCut : (gleam?.cutIdx ?? 0),
      tick: gleam?.tick ?? 0,
      clip: { x: 0, y: boxY, w: W, h: Math.max(0, H - boxY) },
    }),
    ...talkSkipButtonOp(W, H, pressed, hideButtons, skipCut),
    ...talkNameplateOps(W, H, smallUi, names),
    ...talkMidButtonOps(W, H, pressed, hideButtons),
  ];
  const dividerY = Math.max(0, H - 48);
  ops.push(...talkDividerOps(417, dividerY, gleam?.tick ?? 0, { x: 417, y: dividerY, w: 512, h: 1 }));
  return ops;
}

function talkBChromeOps(W, H, pressed = null, hideButtons = false, opts = {}) {
  const { skipCut = 0, talkBCut = 0, tick = 0 } = opts;
  const skipRect = rop5TalkButtonRect('skip', { width: W, height: H });
  const autoX = Math.max(0, W - 513);
  const logX = Math.max(0, W - 335);
  const btnY = Math.max(0, H - 37);
  const dividerY = Math.max(0, H - 48);
  // Native TalkB order (Form 6): `5:26` box at the panel origin (0,0) —
  // the 1280-wide control is left-anchored, not centred — then skip,
  // Auto, BackLog, and the divider pair at x=-320 under the full-width
  // TalkB panel clip. [P5-G19] same gated-context hide as TalkS.
  const ops = [
    talkSpriteOp('talk-box-b', 0, 0, 26, {
      cutIdx: talkBCut,
      clip: { x: 0, y: 0, w: W, h: H },
    }),
  ];
  if (!hideButtons) {
    ops.push(talkButtonSprite(pressed, 'skip', skipRect.x, skipRect.y, {
      cutIdx: skipCut, clip: talkSkipClip(W, H),
    }));
    ops.push(talkButtonSprite(pressed, 'auto', autoX, btnY, {
      clip: { x: autoX, y: btnY, w: 177, h: 37 },
    }));
    ops.push(talkButtonSprite(pressed, 'backlog', logX, btnY, {
      clip: { x: logX, y: btnY, w: 177, h: 37 },
    }));
  }
  ops.push(...talkDividerOps(-320, dividerY, tick, { x: 0, y: dividerY, w: Math.max(0, W - 128), h: 1 }));
  return ops;
}

function talkChromeSize(surface) {
  const width = surface?.width;
  const height = surface?.height;
  return {
    W: Number.isFinite(width) && width > 0 ? width : 960,
    H: Number.isFinite(height) && height > 0 ? height : 640,
  };
}

function talkChromePressedState(pressedTalkBtn, view, hideTalkButtons) {
  const held = pressedTalkBtn ?? view?.pressedTalkBtn ?? null;
  // [P5-G19] a hidden button row can neither paint pressed nor answer.
  const hideButtons = hideTalkButtons === true || view?.hideTalkButtons === true;
  if (hideButtons) return { hideButtons, pressed: null };
  const pressed = typeof held === 'string' && Object.prototype.hasOwnProperty.call(ROP5_TALK_BUTTONS, held)
    ? held
    : null;
  return { hideButtons, pressed };
}

function talkNaExplicitOf(sources, keys) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const key of keys) {
      if (src[key] !== undefined) return src[key];
    }
  }
  return undefined;
}

function hasTalkNaTextValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (ArrayBuffer.isView(value) || Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') {
    if (ArrayBuffer.isView(value.bytes) && value.bytes.length > 0) return true;
    return typeof value.text === 'string' && value.text.trim().length > 0;
  }
  return Boolean(value);
}

function talkNaTextState(sources) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const key of ['text', 'body', 'dialogue', 'narration']) {
      if (Object.prototype.hasOwnProperty.call(src, key)) {
        return { present: true, active: hasTalkNaTextValue(src[key]) };
      }
    }
  }
  return { present: false, active: false };
}

/**
 * Gate for the TalkNa `1022:0` skip sprite. Active narration shows it;
 * an idle Form 1 HUD rest must not. Explicit caller signals win first
 * (`showSkip` / `activeNarration`, `idle: true`, or a present
 * `text`/`body`/`dialogue` narration payload, on options or `view`).
 * TalkNa has no nameplates (TalkB/TalkNa have none), so an `NA` call
 * carrying TalkS-style `names` is describing HUD rest, not narration.
 * A bare `{ printForm: 'NA' }` call (the established TalkNa planning
 * call, also used by the mono caller that only fires while active)
 * keeps the historic active-narration behaviour.
 */
function talkNaSkipShown(options, names, view, pressed) {
  if (pressed === 'skip') return true;
  const sources = [options, view];
  const explicitKeys = ['showSkip', 'activeNarration', 'narrationActive', 'dialogueActive', 'activeDialogue', 'active'];
  const explicit = talkNaExplicitOf(sources, explicitKeys);
  if (explicit !== undefined) return explicit === true;
  if (talkNaExplicitOf(sources, ['idle', 'isIdle']) === true) return false;
  const text = talkNaTextState(sources);
  if (text.present) return text.active;
  if (Array.isArray(names) && names.length > 0) return false;
  return true;
}

function talkChromeFormOps({ key, W, H, smallUi, names, pressed, hideButtons, gleam, cuts, showNaSkip = true }) {
  if (key === 'S') {
    return talkSChromeOps(W, H, smallUi, names, {
      pressed, hideButtons, gleam, skipCut: cuts?.skipCut ?? 0, boxCut: cuts?.boxCut ?? null,
    });
  }
  if (key === 'B') {
    return talkBChromeOps(W, H, pressed, hideButtons, {
      skipCut: cuts?.skipCut ?? 0, talkBCut: cuts?.talkBCut ?? 0, tick: gleam?.tick ?? 0,
    });
  }
  if (key === 'NA') {
    if (hideButtons || !showNaSkip) return [];
    const skipPressed = pressed === 'skip';
    return [talkSpriteOp('talk-skip', Math.max(0, W - 116), Math.max(0, H - 57), skipPressed ? 3 : 0, {
      setNo: 1022,
      cutIdx: skipPressed ? 0 : (cuts?.skipCut ?? 0),
      clip: talkSkipClip(W, H),
    })];
  }
  return [];
}

function choiceQuestionText(choiceRows, value) {
  const hasRows = Array.isArray(choiceRows) ? choiceRows.length > 0 : Boolean(choiceRows);
  if (!hasRows) return '';
  const raw = typeof value === 'string'
    ? value
    : (value && typeof value === 'object' ? (value.text ?? value.question ?? '') : '');
  return typeof raw === 'string' ? raw.trim() : '';
}

function talkQuestionBoxOp({ boxCut = null, gleam }) {
  // The choice chrome (`planRoP5ChoiceChromeOps`) owns the question TalkBox
  // (settled cut, native driver order); this lane stays only for callers
  // that plan a question box without choice rows.
  void boxCut;
  void gleam;
  return null;
}

function talkAutoMarkOp({ view, autoMode, autoSprMotion, autoMarkDataIdx, cuts }) {
  const mark = view?.autoMark && typeof view.autoMark === 'object' ? view.autoMark : null;
  const active = autoMode === true || view?.autoMode === true || mark !== null
    || Number.isInteger(autoSprMotion) || Number.isInteger(view?.autoSprMotion)
    || Number.isInteger(autoMarkDataIdx) || Number.isInteger(view?.autoMarkDataIdx);
  if (!active) return null;
  const motion = firstLiveCut([
    autoSprMotion, view?.autoSprMotion, autoMarkDataIdx, view?.autoMarkDataIdx, mark?.dataIdx,
  ]);
  return {
    kind: 'sprite',
    stage: 'autoMark',
    role: 'auto-mark',
    x: Number.isFinite(mark?.x) ? Math.trunc(mark.x) : 0,
    y: Number.isFinite(mark?.y) ? Math.trunc(mark.y) : 0,
    sprite: { setNo: 12, dataIdx: Math.max(0, Math.min(2, motion ?? 0)), cutIdx: cuts?.autoCut ?? 0 },
  };
}

function talkChromeGleamOf(cutIdx, tick, view) {
  return {
    cutIdx: cutIdx ?? view?.cutIdx ?? view?.talkCutIdx ?? 0,
    tick: tick ?? view?.tick ?? view?.talkTick ?? 0,
  };
}

function roleCutOf(view, explicit, viewKeys, baseCut, count) {
  const values = [explicit];
  for (const key of viewKeys) values.push(view?.[key]);
  return loopCutValue(values, baseCut, count);
}

function talkChromeCutsOf(params, smallUi, view, gleam) {
  const base = Number.isInteger(gleam.cutIdx) && gleam.cutIdx >= 0 ? gleam.cutIdx : 0;
  const tick = Number.isFinite(gleam.tick) ? Math.trunc(gleam.tick) : 0;
  const autoValues = [params.autoMarkCutIdx, view?.autoMarkCutIdx, view?.autoMark?.cutIdx];
  const boxPattern = smallUi ? TALK_LOOP_PATTERNS.boxSmall : TALK_LOOP_PATTERNS.boxBig;
  const explicitSkip = firstLiveCut([
    params.skipCutIdx, view?.skipCutIdx, view?.talkSkipCutIdx,
  ]);
  const explicitTalkB = firstLiveCut([
    params.talkBCutIdx, view?.talkBCutIdx, view?.boxBCutIdx, view?.talkBBoxCutIdx,
  ]);
  return {
    boxCut: settledTalkCut(boxPattern, tick, base),
    // TalkB's box loops from tick 0 (no open leg); an explicit live cut wins.
    talkBCut: explicitTalkB !== null
      ? explicitTalkB % TALK_LOOP_CUTS.talkB
      : (tick > 0 ? talkLoopCutAt(TALK_LOOP_PATTERNS.talkB, tick) : base % TALK_LOOP_CUTS.talkB),
    // Skip settles after its 6-tick open leg; an explicit cut settles only
    // when it is the raw loop cut at this tick (already-settled cuts pass).
    skipCut: explicitSkip !== null
      ? settledTalkCut(TALK_LOOP_PATTERNS.skip, tick, explicitSkip)
      : (tick > 0
        ? talkLoopCutAt(TALK_LOOP_PATTERNS.skip, Math.max(0, tick - TALK_LOOP_PATTERNS.skip.appear))
        : base % TALK_LOOP_CUTS.skip),
    markerCut: roleCutOf(view, params.markerCutIdx, ['markerCutIdx'], base, smallUi ? TALK_LOOP_CUTS.markerSmall : TALK_LOOP_CUTS.markerBig),
    autoCut: loopCutValue(autoValues, base, 0),
  };
}

function appendTalkQuestionOp(ops, choiceRows, questionValue, questionArgs) {
  if (!choiceQuestionText(choiceRows, questionValue)) return;
  const questionOp = talkQuestionBoxOp(questionArgs);
  if (questionOp) ops.push(questionOp);
}

function talkChoiceExtraOf(gleam, view, options = {}) {
  const choiceExtra = {};
  if (Number.isFinite(gleam.tick)) choiceExtra.tick = Math.trunc(gleam.tick);
  if (typeof view?.pressedPanel === 'string') choiceExtra.pressedPanel = view.pressedPanel;
  const choiceTimer = options.choiceTimer ?? view?.choiceTimer ?? null;
  if (choiceTimer) choiceExtra.choiceTimer = choiceTimer;
  else if (options.choiceTimer === null) choiceExtra.choiceTimer = null;
  return choiceExtra;
}

/**
 * Plan TalkBox (`1_1.bin` TalkS / `1_5.bin` TalkB / `1_6.bin` TalkNa),
 * NamePlate (`Sprite 5` datas 6/9/12/15), TalkS corner controls (Skip/Auto/BackLog),
 * choice row backdrop plates, and the choice-question TalkBox + BackLog chrome
 * on the `uiOverlay` stage BEFORE dialogue text.
 *
 * TalkNa `1022:0` skip only paints for active narration: pass
 * `activeNarration: true` (or `showSkip: true`, or a non-empty
 * `text`/`body`/`dialogue` payload) to force it on, and
 * `activeNarration: false` / `showSkip: false` / `idle: true` (or an
 * empty payload) to omit it on idle HUD rest. Bare
 * `{ printForm: 'NA' }` keeps the active-narration default.
 */
export function planRoP5TalkChrome(options = {}) {
  const {
    printForm = null,
    smallUi = false,
    names = [],
    choiceRows = null,
    surface = { width: 960, height: 640 },
    view = null,
    pressedTalkBtn = null,
    hideTalkButtons = false,
    cutIdx = null,
    tick = null,
    pressedChoiceIdx = -1,
    choiceQuestion = null,
    choiceTimer = null,
  } = options;
  const { W, H } = talkChromeSize(surface);
  const key = typeof printForm === 'string' ? printForm.toUpperCase() : '';
  const { hideButtons, pressed } = talkChromePressedState(pressedTalkBtn, view, hideTalkButtons);
  const gleam = talkChromeGleamOf(cutIdx, tick, view);
  const cuts = talkChromeCutsOf(options, smallUi, view, gleam);
  const showNaSkip = talkNaSkipShown(options, names, view, pressed);
  const ops = talkChromeFormOps({ key, W, H, smallUi, names, pressed, hideButtons, gleam, cuts, showNaSkip });
  appendTalkQuestionOp(ops, choiceRows, choiceQuestion ?? view?.choiceQuestion, { key, W, H, smallUi, gleam });
  const autoMark = talkAutoMarkOp({
    view,
    autoMode: options.autoMode ?? null,
    autoSprMotion: options.autoSprMotion ?? null,
    autoMarkDataIdx: options.autoMarkDataIdx ?? null,
    cuts,
  });
  if (autoMark) ops.push(autoMark);
  const choiceExtra = talkChoiceExtraOf(gleam, view, { ...options, choiceTimer });
  return [...ops, ...planRoP5ChoiceChromeOps(W, choiceRows, pressedChoiceIdx, choiceExtra)];
}

/**
 * Assemble anchored play-loop talk overlay fields (`print`, `names`, `marker`,
 * `talkChrome`, `choice`) so `boot.js`'s `sceneView` stays lean and TalkS text
 * + NamePlate + advance marker land inside the anchored bottom dialogue box.
 */
function talkMarkerOf(activePrint, print, anchoredBox, tables, smallUi, opts = {}) {
  if (!activePrint || !isRoP5TypingEnd(print.tw)) return null;
  const view = opts.view ?? null;
  const playFont = opts.playFont;
  const count = smallUi ? TALK_LOOP_CUTS.markerSmall : TALK_LOOP_CUTS.markerBig;
  const fallback = opts.cutIdx ?? view?.cutIdx ?? view?.talkCutIdx ?? 0;
  const cutIdx = loopCutValue([opts.markerCutIdx, view?.markerCutIdx], fallback, count);
  const tick = Number.isFinite(opts.tick)
    ? Math.trunc(opts.tick)
    : (Number.isFinite(view?.tick) ? Math.trunc(view.tick) : 0);
  return {
    endX: anchoredBox.origin.x + (print.tw.cursorX ?? 0),
    height: anchoredBox.origin.y + print.tw.current * playFont.height,
    sprite: resolveRoP5MarkerSprite(tables, { smallUi, cutIdx, tick }),
  };
}

function talkPrintPlanOf({ activePrint, print, anchoredBox, printForm, playFont, printStyle, measureBytes }) {
  if (!activePrint) return null;
  const resolvedAnchor = print.align !== undefined
    ? (printAnchorFor(print.align, anchoredBox.w, anchoredBox.h) ?? print.anchor)
    : print?.anchor;
  return {
    bytes: print.bytes,
    form: printForm,
    box: anchoredBox,
    maxLines: print.maxLines,
    anchor: resolvedAnchor,
    ...(print.align !== undefined ? { align: print.align } : {}),
    font: { ...playFont, measure: measureBytes },
    style: { ...printStyle },
    clips: print.layout.lines.map((_, i) => typewriterLineClip(print.tw, i)),
  };
}

function talkChoicePlanOf(choiceState, choiceOpen, activeChoiceRows, choiceColorsOf, playFont, measureBytes) {
  if (!(choiceState && choiceOpen)) return null;
  return {
    mode: choiceState.mode,
    answers: choiceState.answers.map((a) => ({ text: a.text })),
    colors: choiceState.answers.map((_, i) => choiceColorsOf(i)),
    font: { ...playFont, measure: measureBytes },
    rows: activeChoiceRows,
  };
}

function playTalkOverlayInput(opts = {}) {
  const {
    print, printWindow, printForm, rawNames, choiceState, choiceOpen, choiceRows, choiceColorsOf,
    smallUi, surface, tables, playFont, printStyle, measureBytes, view = null, pressedTalkBtn = null,
    hideTalkButtons = false, cutIdx = null, tick = null, pressedChoiceIdx = null,
    talkBCutIdx = null, skipCutIdx = null, markerCutIdx = null, autoMarkCutIdx = null,
    autoMarkDataIdx = null, autoMode = null, autoSprMotion = null, choiceQuestion = null,
    choiceTimer = null,
  } = opts ?? {};
  return {
    print, printWindow, printForm, rawNames, choiceState, choiceOpen, choiceRows, choiceColorsOf,
    smallUi, surface, tables, playFont, printStyle, measureBytes, view, pressedTalkBtn,
    hideTalkButtons, cutIdx, tick, pressedChoiceIdx,
    talkBCutIdx, skipCutIdx, markerCutIdx, autoMarkCutIdx,
    autoMarkDataIdx, autoMode, autoSprMotion, choiceQuestion, choiceTimer,
  };
}

function playTalkNamePlates(rawNames, uiSize, surface) {
  return (rawNames ?? []).map((nm) => ({
    ...nm,
    plate: anchoredRoP5NamePlate(nm.side ?? 'L', uiSize, surface.width, surface.height),
  }));
}

function playTalkChromeOf(input, activePrint, names, activeChoiceRows) {
  return planRoP5TalkChrome({
    printForm: activePrint ? input.printForm : null,
    // An active TalkNa print leg is active narration even if the caller
    // also supplied (TalkS-style) name entries alongside it.
    activeNarration: activePrint && typeof input.printForm === 'string'
      && input.printForm.toUpperCase() === 'NA' ? true : undefined,
    smallUi: input.smallUi,
    names,
    choiceRows: activeChoiceRows,
    surface: input.surface,
    view: input.view,
    pressedTalkBtn: input.pressedTalkBtn,
    hideTalkButtons: input.hideTalkButtons,
    cutIdx: input.cutIdx,
    tick: input.tick,
    pressedChoiceIdx: input.pressedChoiceIdx ?? input.choiceState?.pressedIdx ?? -1,
    talkBCutIdx: input.talkBCutIdx,
    skipCutIdx: input.skipCutIdx,
    markerCutIdx: input.markerCutIdx,
    autoMarkCutIdx: input.autoMarkCutIdx,
    autoMarkDataIdx: input.autoMarkDataIdx,
    autoMode: input.autoMode,
    autoSprMotion: input.autoSprMotion,
    choiceQuestion: input.choiceQuestion,
    choiceTimer: input.choiceTimer,
  });
}

export function rop5BuildPlayTalkOverlay(opts = {}) {
  const input = playTalkOverlayInput(opts);
  const {
    print, printWindow, printForm, choiceState, choiceOpen, choiceRows,
    smallUi, surface, tables, playFont, printStyle, measureBytes,
  } = input;
  const uiSize = smallUi ? 'small' : 'big';
  const activePrint = Boolean(print && printWindow);
  const anchoredBox = activePrint ? anchoredRoP5TalkBox(printForm, uiSize, surface.width, surface.height) : null;
  const names = playTalkNamePlates(input.rawNames, uiSize, surface);
  const activeChoiceRows = choiceState && choiceOpen ? choiceRows : null;
  return {
    print: talkPrintPlanOf({ activePrint, print, anchoredBox, printForm, playFont, printStyle, measureBytes }),
    names,
    talkChrome: playTalkChromeOf(input, activePrint, names, activeChoiceRows),
    marker: talkMarkerOf(activePrint, print, anchoredBox, tables, smallUi, {
      playFont, view: input.view, cutIdx: input.cutIdx, tick: input.tick, markerCutIdx: input.markerCutIdx,
    }),
    choice: talkChoicePlanOf(choiceState, choiceOpen, activeChoiceRows, input.choiceColorsOf, playFont, measureBytes),
  };
}

function hydrationOf(form) {
  const formId = Number.isInteger(form?.formId) ? form.formId : null;
  return formId === null ? null : (ROP5_FORM_HYDRATION[formId] ?? null);
}

// Retained per-form trees (Rewrite Wave 2): hydration/visibility/resize are
// applied in place, never rebuilt per frame. A session registers its own
// artMount-backed painter here (see `createRoP5SessionTreePainter`) so the
// play loop's `paintRoP5RouterStack` calls share the session's one decoded
// art cache instead of an isolated module-global cache.
let FORM_TREE_PAINTER = createRop5TreePainter();

/** @returns {any} the currently registered shared form-tree painter */
export function getRoP5FormTreePainter() {
  return FORM_TREE_PAINTER;
}

/**
 * Register the session's form-tree painter as the shared one.
 * @param {any} painter
 * @returns {any}
 */
export function setRoP5FormTreePainter(painter) {
  if (painter && typeof painter.collectSpriteOps === 'function') FORM_TREE_PAINTER = painter;
  return FORM_TREE_PAINTER;
}

/** Restore a fresh default painter (session dispose; prevents cross-session leaks). */
export function resetRoP5FormTreePainter() {
  FORM_TREE_PAINTER = createRop5TreePainter();
  return FORM_TREE_PAINTER;
}

/**
 * Build the router-stack `assets` adapter over ONE shared art mount (or a
 * plain `mount.assets`-shaped object). A null `spriteSet`/`imageAt` stays a
 * silent skip until the mount decodes; `onNeed` fires after every lookup so
 * the session can schedule a repaint once the kicked load lands.
 * @param {any} mount art mount (`createRoP5ArtMount`) or its `.assets`
 * @param {{ measure?: any, formOf?: any, onNeed?: any }} [opts]
 * @returns {any}
 */
export function createRoP5RouterAssets(mount, opts = {}) {
  if (!mount || typeof mount !== 'object') return null;
  const artMount = mount;
  const onNeed = typeof opts.onNeed === 'function' ? opts.onNeed : null;
  const formOf = typeof opts.formOf === 'function' ? opts.formOf
    : (typeof mount.formOf === 'function' ? mount.formOf : null);
  const pick = (name, ...args) => {
    const fn = typeof mount[name] === 'function' ? mount[name] : mount.assets?.[name];
    return typeof fn === 'function' ? fn(...args) : null;
  };
  const need = (value) => {
    if (onNeed) onNeed();
    return value ?? null;
  };
  return {
    measure: opts.measure ?? null,
    spriteSet: (setNo) => need(pick('spriteSet', setNo)),
    imageAt: (setNo, imgNo) => need(pick('imageAt', setNo, imgNo)),
    spriteImage: (setNo, i) => need(pick('spriteImage', setNo, i)),
    imageSize: (setNo, i) => need(pick('imageSize', setNo, i)),
    formOf: (formId) => (formOf ? (formOf(formId) ?? null) : null),
    cutData: (setNo, dataIdx) => artMount?.cutData?.(setNo, dataIdx) ?? null,
    requestSet: (setNo) => { pick('requestSet', setNo); },
    requestImage: (setNo, imgNo) => { pick('requestImage', setNo, imgNo); },
  };
}

/**
 * Resolve the effective router assets: an explicit adapter wins, then a
 * mount-shaped object, then `opts.artMount` / `opts.assets`. `null` keeps
 * the legacy wireframe-only paint (unit tests pass no assets at all).
 * @param {any} assets
 * @param {any} opts
 * @returns {any}
 */
function resolveRouterAssets(assets, opts = {}) {
  if (assets && typeof assets.spriteSet === 'function') return assets;
  if (assets?.assets && typeof assets.assets.spriteSet === 'function') {
    return createRoP5RouterAssets(assets, { onNeed: opts.onAssetNeed ?? null });
  }
  if (opts.artMount) {
    return createRoP5RouterAssets(opts.artMount, {
      measure: opts.measure ?? null,
      formOf: opts.formOf ?? null,
      onNeed: opts.onAssetNeed ?? null,
    });
  }
  if (opts.assets) return resolveRouterAssets(opts.assets, {});
  return assets ?? null;
}

/**
 * Session tree painter whose prefetch gate warms the SESSION art mount
 * (request + drain) instead of fetching bytes into a throwaway cache, and
 * fires `onLoad` so the session can repaint title/play overlays on landing.
 * @param {{ artMount?: any, assets?: any, onLoad?: any }} [opts]
 * @returns {any}
 */
export function createRoP5SessionTreePainter({ artMount = null, assets = null, onLoad = null } = {}) {
  const onLoadFn = typeof onLoad === 'function' ? onLoad : null;
  const resolvedAssets = assets
    ?? createRoP5RouterAssets(artMount, { onNeed: onLoadFn });
  const gate = createAsyncFormPrefetchGate({
    has: (key) => artMount?.parsed?.(Number(key)) != null,
    load: async (key) => {
      const setNo = Number(key);
      if (!Number.isInteger(setNo) || setNo < 0) return;
      resolvedAssets?.requestSet?.(setNo);
      if (typeof artMount?.drain === 'function') await artMount.drain();
      if (onLoadFn) onLoadFn();
    },
  });
  const painter = createRop5TreePainter({ prefetchGate: gate });
  return Object.assign(painter, { artMount: artMount ?? null, assets: resolvedAssets });
}

function stepTreeOptionsOf(form, formId, router, entry, ctx) {
  const hydration = ROP5_FORM_HYDRATION[formId] ?? hydrationOf(form);
  const unreadCount = resolveRouteUnreadCount(router, entry, ctx.unreadBase);
  const treeOpts = { surface: ctx.surface, hydration, unreadCount };
  if (typeof ctx.onSpriteEnd === 'function') treeOpts.onSpriteEnd = ctx.onSpriteEnd;
  // Step with the same active regs the paint plan collects with, so
  // only the visible Options tab's sprites advance (mirrors
  // `frameTreeOpsOf`); other forms keep the legacy null-regs walk.
  if (entry?.screen === 'options') {
    const pressed = pressedPanelOf(router, 'options', {});
    treeOpts.activeRegs = rop5OptionsActiveRegs(optionsTabOf(router, entry) ?? 'gameplay', pressed);
  }
  return treeOpts;
}

function stepRouterFormEntry(router, entry, painter, resolvedAssets, cutLookup, ctx) {
  const formId = Number.isInteger(entry?.formId) ? entry.formId : null;
  const form = formId === null ? null : (router?.formOf?.(formId) ?? null);
  if (!form || typeof painter?.stepFormAnimations !== 'function') return null;
  const treeOpts = stepTreeOptionsOf(form, formId, router, entry, ctx);
  let advanced = false;
  try {
    advanced = Boolean(painter.stepFormAnimations(form, treeOpts, resolvedAssets, cutLookup));
  } catch {
    /* expected: a partial tree fixture fails soft on one tick */
    advanced = false;
  }
  return Object.freeze({ screen: entry.screen ?? null, formId, advanced });
}

function routerCutLookupOf(resolvedAssets, opts) {
  if (typeof resolvedAssets?.cutData === 'function') return resolvedAssets.cutData;
  return typeof opts.cutData === 'function' ? opts.cutData : null;
}

/**
 * Advance every mounted router form's retained FormTree sprite cuts once
 * (deterministic simulation tick) with the real art-mount cut durations, then
 * let the router advance its own transient state (RouteMap scroll/tap burst,
 * jukebox tick, collection ticks). Plan/paint stays pure.
 * @param {any} router
 * @param {any} assets
 * @param {{ surface?: { width: number, height: number }, W?: number, H?: number, unreadCount?: number, cutData?: any, onSpriteEnd?: any, treePainter?: any, artMount?: any, tables?: any }} [opts]
 * @returns {readonly any[]}
 */
export function stepRoP5RouterAnimations(router, assets, opts = {}) {
  const stack = router?.stackOf?.() ?? [];
  const resolvedAssets = resolveRouterAssets(assets, opts);
  const { W, H } = normalizeSurfaceSize(opts.surface ?? { width: opts.W, height: opts.H });
  const ctx = {
    surface: { width: W, height: H },
    unreadBase: Number.isFinite(opts.unreadCount) ? opts.unreadCount : 0,
    onSpriteEnd: opts.onSpriteEnd ?? null,
  };
  const cutLookup = routerCutLookupOf(resolvedAssets, opts);
  const painter = opts.treePainter ?? FORM_TREE_PAINTER;
  const results = [];
  for (const entry of stack) {
    const rec = stepRouterFormEntry(router, entry, painter, resolvedAssets, cutLookup, ctx);
    if (rec) results.push(rec);
  }
  if (typeof router?.tick === 'function') router.tick(resolvedAssets);
  return Object.freeze(results);
}

function safeTableText(tables, offset) {
  if (!tables || !Number.isInteger(offset) || offset < 0) return '';
  try {
    return getRoP5Text(tables, 'pool', offset);
  } catch (err) {
    void err; // out-of-range offset stays blank
    return '';
  }
}

function routeChapterTitleMap(tables) {
  const map = new Map();
  const sheet = tables?.sheets?.SET_32;
  if (!sheet || sheet.stride < 0x18) return map;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    const idx = dv.getInt16(o + 0, true);
    const kind = dv.getInt16(o + 2, true);
    if (kind === 0 || idx < 0) continue;
    const sum = safeTableText(tables, dv.getUint32(o + 0x14, true)).split(/\r?\n/)[0] ?? '';
    map.set(idx, sum);
  }
  return map;
}

function nodeRowLabel(panel, chapterTitles) {
  if (!panel.startsWith('node-')) return null;
  const idx = Number.parseInt(panel.slice(5), 10);
  if (!Number.isInteger(idx)) return null;
  const hint = chapterTitles.get(idx);
  return hint ? `EP.${idx + 1} ${hint.slice(0, 14)}` : `에피소드 ${idx + 1}`;
}

const OPTION_ROW_TITLES = Object.freeze({
  GamePlay_Line1_LBtn: '진동',
  GamePlay_Line1_RBtn: '진동',
  GamePlay_Line2_LBtn: '게임 알림',
  GamePlay_Line2_RBtn: '게임 알림',
  Sound_Line1_LBtn: '배경음',
  Sound_Line1_RBtn: '배경음',
  Sound_Line2_LBtn: '효과음',
  Sound_Line2_RBtn: '효과음',
  Sound_Line3_LBtn: '음성',
  Sound_Line3_RBtn: '음성',
});

const OPTION_STEP_LABELS = Object.freeze({
  GamePlay_Line1_LBtn: 'OFF',
  GamePlay_Line1_RBtn: 'ON',
  GamePlay_Line2_LBtn: 'OFF',
  GamePlay_Line2_RBtn: 'ON',
  Sound_Line1_LBtn: '−',
  Sound_Line1_RBtn: '+',
  Sound_Line2_LBtn: '−',
  Sound_Line2_RBtn: '+',
  Sound_Line3_LBtn: '−',
  Sound_Line3_RBtn: '+',
});

const OPTION_ROW_DEFS = Object.freeze([
  Object.freeze({
    left: 'GamePlay_Line1_LBtn', right: 'GamePlay_Line1_RBtn',
    title: '진동', kind: 'toggle', setting: 'vib',
  }),
  Object.freeze({
    left: 'GamePlay_Line2_LBtn', right: 'GamePlay_Line2_RBtn',
    title: '게임 알림', kind: 'toggle', setting: 'push',
  }),
  Object.freeze({
    left: 'Sound_Line1_LBtn', right: 'Sound_Line1_RBtn',
    title: '배경음', kind: 'level', setting: 'bg',
  }),
  Object.freeze({
    left: 'Sound_Line2_LBtn', right: 'Sound_Line2_RBtn',
    title: '효과음', kind: 'level', setting: 'eff',
  }),
  Object.freeze({
    left: 'Sound_Line3_LBtn', right: 'Sound_Line3_RBtn',
    title: '음성', kind: 'level', setting: 'voice',
  }),
]);

function optionRowTitle(panel) {
  return OPTION_ROW_TITLES[panel] ?? null;
}

function optionStepLabel(panel) {
  return OPTION_STEP_LABELS[panel] ?? null;
}

function optionButtonRole(screen, row) {
  if (screen !== 'options') {
    if (screen === 'route' && row?.kind === 'route-node') return 'route-node';
    return null;
  }
  if (row?.kind === 'option-tab') return 'option-tab';
  if (OPTION_STEP_LABELS[row?.panel]) return 'option-step';
  return 'option-action';
}

/** Native toggle value copy (`GamePlay_Line*_Text`): plain `ON`/`OFF`. */
function optionToggleText(raw) {
  if (raw === 1 || raw === true) return 'ON';
  if (raw === 0 || raw === false || raw === null || raw === undefined) return 'OFF';
  return '확인 필요';
}

/**
 * Native level value copy (`Sound_Line*_Text`): the 0..10 step itself
 * (`OFF` at step 0, else the step number), not a percentage. The router
 * state carries both `level[setting]` (0..10) and `vol[setting]` (0..100
 * in steps of 10); prefer the level, else derive it from the volume.
 */
function optionLevelText(opt, setting) {
  const level = opt?.level?.[setting];
  if (Number.isFinite(level)) return level === 0 ? 'OFF' : String(Math.trunc(level));
  const vol = opt?.[setting] ?? opt?.vol?.[setting];
  if (!Number.isFinite(vol)) return '--';
  const stepped = Math.round(vol / 10);
  return stepped === 0 ? 'OFF' : String(stepped);
}

function optionValueText(opt, def) {
  if (!opt) return def.kind === 'level' ? '--' : 'OFF';
  if (def.kind === 'level') return optionLevelText(opt, def.setting);
  return optionToggleText(opt[def.setting]);
}

function optionRowsDisplay(buttons, opt) {
  const byPanel = new Map(buttons.map((button) => [button.panel, button]));
  const rows = [];
  for (const def of OPTION_ROW_DEFS) {
    const left = byPanel.get(def.left);
    const right = byPanel.get(def.right);
    if (!left || !right) continue;
    const value = optionValueText(opt, def);
    const raw = def.kind === 'level'
      ? (opt?.[def.setting] ?? opt?.vol?.[def.setting] ?? 0)
      : 0;
    const ratio = def.kind === 'level'
      ? (Number.isFinite(raw) ? Math.max(0, Math.min(1, raw / 100)) : 0)
      : (opt?.[def.setting] === 1 ? 1 : 0);
    rows.push({
      title: def.title,
      kind: def.kind,
      value,
      ratio,
      left,
      right,
      rect: {
        x: Math.min(left.rect.x, right.rect.x),
        y: Math.min(left.rect.y, right.rect.y),
        w: Math.max(left.rect.x + left.rect.w, right.rect.x + right.rect.w) - Math.min(left.rect.x, right.rect.x),
        h: Math.max(left.rect.h, right.rect.h),
      },
    });
  }
  return rows;
}

function labelForRow(row, screen, chapterTitles, vmView = null) {
  const labels = vmView?.labels;
  if (labels && (row.kind === 'yes' || row.panel === 'pnlTouch_LeftBtn') && labels.yes) return String(labels.yes);
  if (labels && (row.kind === 'no' || row.panel === 'pnlTouch_RightBtn') && labels.no) return String(labels.no);
  if (typeof row.label === 'string' && row.label.trim().length > 0) return row.label.trim();
  if (typeof row.text === 'string' && row.text.trim().length > 0) return row.text.trim();
  const panel = String(row.panel ?? '');
  if (PANEL_LABELS[panel]) return PANEL_LABELS[panel];
  const nodeLabel = nodeRowLabel(panel, chapterTitles);
  if (nodeLabel) return nodeLabel;
  const optionLabel = screen === 'options' ? optionRowTitle(panel) : null;
  if (optionLabel) return optionLabel;
  // Never surface an internal ASCII control identifier as player copy.
  if (/^[A-Za-z][A-Za-z0-9_]*$/.test(panel)) return SCREEN_TITLES[screen] ?? '선택';
  return panel || SCREEN_TITLES[screen] || '선택';
}

function localizeNotice(notice) {
  if (typeof notice !== 'string' || notice.length === 0) return '';
  return OFFLINE_NOTICES[notice] ?? notice;
}

function safeSet39Text(tables, row) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride < 4 || !Number.isInteger(row) || row < 0 || row >= sheet.count) return '';
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  return safeTableText(tables, dv.getUint32(row * sheet.stride, true));
}

function vmViewBodyText(view, tables = null) {
  if (!view) return '';
  for (const key of ['notice', 'body', 'title', 'question']) {
    if (typeof view[key] === 'string' && view[key]) return view[key];
  }
  if (typeof view.text === 'string' && view.text) {
    return formatGameOverText(view.text, view.cost);
  }
  const defaultRow = view.screen === 'timeup' ? 277 : (view.screen === 'gameover' ? 161 : null);
  const row = Number.isInteger(view.textRow) ? view.textRow : defaultRow;
  const fromTable = Number.isInteger(row) ? safeSet39Text(tables, row) : '';
  if (fromTable) return formatGameOverText(fromTable, view.cost);
  if (view.screen === 'timeup') {
    return formatGameOverText('미션 시작지점에서\n다시 진행하시겠습니까?\n시작하면 자동 저장됩니다.', view.cost);
  }
  if (view.screen === 'gameover') {
    return formatGameOverText('토큰을 사용해\n즉시 재도전하실 수 있습니다.', view.cost);
  }
  return '';
}

function savePopupBodyText(mode, tables) {
  const row = ROP5_SAVE_POPUP_TEXT_ROWS[mode];
  const fromTable = Number.isInteger(row) ? safeSet39Text(tables, row) : '';
  return fromTable || SAVE_POPUP_LABELS[mode] || '저장 처리 중...';
}

function popupFrameBodyText(router, info, tables = null) {
  if (info?.popupText) return String(info.popupText);
  const st = router.popupStateOf?.();
  const type = st?.type ?? info?.popupType ?? null;
  const mode = st?.mode ?? info?.subsMode ?? null;
  if (type === 0) return savePopupBodyText(mode, tables);
  if (type === 9) {
    return safeSet39Text(tables, 135) || '최근 저장된 시점으로 돌아갑니다.\n정말 돌아가시겠습니까?';
  }
  return (type === 1 || type === 2) ? '선택을 확정하시겠습니까?' : '계속하려면 터치하세요.';
}

function bodyTextForFrame(frame, router, vmView = null, tables = null) {
  const info = router.frameInfoOf?.(frame.screen) ?? null;
  if (frame.screen === 'popup') return popupFrameBodyText(router, info, tables);
  const vmText = vmViewBodyText(vmView ?? router.vmViewOf?.(frame.screen) ?? null, tables);
  if (vmText) return vmText;
  // Options rows are the page: the old BGM/SE/Voice summary line painted the
  // wireframe text straight through the sound/notify tab strip.
  if (frame.screen === 'options') return '';
  return localizeNotice(info?.notice ? String(info.notice) : '');
}

function modalButtonKind(row) {
  const panel = String(row?.panel ?? '');
  if (panel === 'pnlTouch_CloseBtn' || panel === 'CancelBtn' || panel === 'CloseBtn' || panel === 'CancelBut') {
    return 'close';
  }
  if (row?.kind === 'yes' || panel === 'pnlTouch_LeftBtn' || panel === 'LeftButton' || panel === 'YesBtn') {
    return 'yes';
  }
  if (row?.kind === 'no' || panel === 'pnlTouch_RightBtn' || panel === 'RightButton' || panel === 'NoBtn') {
    return 'no';
  }
  if (row?.kind === 'ok' || panel === 'OkBtn' || panel === 'ConfirmBtn' || panel === 'pnlTouch_OkBtn') {
    return 'ok';
  }
  return null;
}

function modalButtonRect(row, form8 = false) {
  const kind = modalButtonKind(row);
  if (!kind) return null;
  const rects = form8 ? ROP5_FORM8_RECTS : ROP5_MODAL_RECTS;
  if (kind === 'close') return rects.close ?? ROP5_MODAL_RECTS.close;
  if (kind === 'ok') return rects.ok ?? rects.yes;
  return rects[kind];
}

/** RouteMap adapter needs every timeline field the row carries. */
function routeNodeButtonFields(row) {
  return {
    title: row.title,
    numeral: row.numeral,
    chapter: row.chapter,
    nodeIndex: row.nodeIndex,
    completion: row.completion,
    parent: row.parent,
    parentNodeIndex: row.parentNodeIndex,
    kind: row.kind,
    state: row.state,
    nodeKind: row.nodeKind,
    vectorIndex: row.vectorIndex,
    visible: row.visible,
    faceSet: row.faceSet,
    faceIdx: row.faceIdx,
    partIdx: row.partIdx,
    totalColl: row.totalColl,
    isFocus: row.isFocus,
    existDg: row.existDg,
    clickable: row.clickable,
    playable: row.playable,
  };
}

function routeNodePaintRect(row, r) {
  if (row.paintRect) return row.paintRect;
  return row.tileW > 0 ? { x: row.contentX, y: r.y, w: row.tileW, h: r.h } : null;
}

const ROW_META_DISPLAY_FIELDS = Object.freeze([
  'kind', 'id', 'index', 'unlocked', 'disabled', 'description', 'artwork',
  'bgmId', 'imgSet', 'district', 'unlockedCount', 'totalCount', 'revealed',
  'selected', 'mapNo', 'loc',
]);

function rowMetaFields(row) {
  const fields = {};
  for (const field of ROW_META_DISPLAY_FIELDS) {
    if (row?.[field] !== undefined) fields[field] = row[field];
  }
  return fields;
}

function buildRouterFrameButton(row, screen, W, H, ctx) {
  const { chapterTitles, vmView, modal, pressedPanel, form8 } = ctx;
  if (row?.kind === 'card' || row?.panel === 'pnlCard') return null;
  const r = row?.rect;
  if (!r || r.w <= 0 || r.h <= 0 || (r.w >= W && r.h >= H)) return null;
  // The top port tab strip owns page switching on Options; the native
  // bottom-left A buttons were the duplicate wireframe boxes this replaces.
  if (screen === 'options' && (row.panel === 'SoundBtnA' || row.panel === 'GamePlayBtnA')) return null;
  const rect = (modal ? modalButtonRect(row, form8) : null) ?? { x: r.x, y: r.y, w: r.w, h: r.h };
  const stepLabel = screen === 'options' ? optionStepLabel(row.panel) : null;
  const isRouteNode = screen === 'route' && row?.kind === 'route-node';
  const paintRect = isRouteNode ? routeNodePaintRect(row, r) : null;
  return {
    ...rowMetaFields(row),
    panel: row.panel,
    rect: { ...rect },
    ...(paintRect ? { paintRect } : {}),
    // Enrichment from `frame.nodeRows` is only the fallback when a foreign
    // row shape arrives without these fields.
    ...(isRouteNode ? routeNodeButtonFields(row) : {}),
    label: stepLabel ?? labelForRow(row, screen, chapterTitles, vmView),
    role: optionButtonRole(screen, row),
    active: row.active === true,
    pressed: Boolean(pressedPanel && row.panel === pressedPanel),
  };
}

function planRouterFrameButtons(rows, screen, W, H, ctx = {}) {
  const defaults = {
    chapterTitles: new Map(), vmView: null, modal: false, pressedPanel: null, form8: false, ...ctx,
  };
  const buttons = [];
  for (const row of rows) {
    const btn = buildRouterFrameButton(row, screen, W, H, defaults);
    if (btn) buttons.push(btn);
  }
  return buttons;
}

function pressedPanelOf(router, screen, opts) {
  let panel = null;
  if (typeof router?.pressedPanelOf === 'function') {
    panel = router.pressedPanelOf(screen) ?? router.pressedPanelOf() ?? null;
  }
  if (panel === null) panel = router?.pressedPanel ?? opts?.pressedPanel ?? null;
  if (panel && typeof panel === 'object') panel = panel.panel ?? null;
  return typeof panel === 'string' ? panel : null;
}

function offlineCardRect(W, H) {
  return { x: 24, y: Math.max(64, Math.round(H * 0.1)), w: Math.max(0, W - 48), h: Math.max(0, H - 88) };
}

/** `SET_03[itemIdx]` raw image ref (`+0x10` imgSet / `+0x12` imgNo, default 0). */
function itemImgRef(tables, itemIdx) {
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) {
    return { imgSet: null, imgNo: 0 };
  }
  const base = itemIdx * sheet.stride;
  if (base + 0x14 > sheet.rows.byteLength) return { imgSet: null, imgNo: 0 };
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const imgSet = view.getInt16(base + 0x10, true);
  const imgNo = view.getInt16(base + 0x12, true);
  return { imgSet, imgNo: Number.isInteger(imgNo) ? imgNo : 0 };
}

/** `SET_08[idx]` goal text (pool u32 at row +0), blank when out of range. */
function goalTextOf(tables, idx) {
  const sheet = tables?.sheets?.SET_08;
  if (!sheet?.rows || !Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return '';
  return safeTableText(tables, new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
    .getUint32(idx * sheet.stride, true));
}

/** `SET_07[map]` location label: name (`+0`) + joiner + subName (`+4`). */
function mapLocationOf(tables, mapNo, joiner = '/') {
  const sheet = tables?.sheets?.SET_07;
  if (!sheet?.rows || !Number.isInteger(mapNo) || mapNo < 0 || mapNo >= sheet.count) return '';
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const base = mapNo * sheet.stride;
  const name = base + 4 <= sheet.rows.byteLength ? safeTableText(tables, view.getUint32(base, true)) : '';
  const subName = base + 8 <= sheet.rows.byteLength ? safeTableText(tables, view.getUint32(base + 4, true)) : '';
  return [name, subName].filter((part) => part && part.length > 0).join(joiner);
}

function suppliedMetaOf(router, ctx) {
  const supplied = ctx.gameMenuMeta
    ?? router?.gameMenuMetaOf?.()
    ?? router?.gameMenuMetaOf?.('gameMenu')
    ?? router?.gameMenuMeta
    ?? null;
  const meta = typeof supplied === 'function' ? supplied() : supplied;
  return meta && typeof meta === 'object' ? meta : null;
}

function subGoalsOf(supplied) {
  const rows = Array.isArray(supplied?.subGoals)
    ? supplied.subGoals.slice(0, 4).map((entry) => (typeof entry === 'string'
      ? { text: entry, done: false }
      : { text: String(entry?.text ?? entry?.label ?? ''), done: entry?.done === true || entry?.cleared === true }))
    : [];
  return rows.filter((row) => row.text.length > 0);
}

function firstPresentOf(values) {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

function firstTextOf(values) {
  for (const value of values) {
    const text = value === null || value === undefined ? '' : String(value);
    if (text.length > 0) return text;
  }
  return '';
}

function gameMenuGoalLanes(router, frame, ctx, supplied) {
  return {
    tables: firstPresentOf([ctx.tables, supplied?.tables]),
    fieldMap: firstPresentOf([supplied?.fieldMap, ctx.fieldMap, router?.fieldMapOf?.(), router?.fieldMap]),
    goalIdx: firstPresentOf([supplied?.goalIdx, ctx.goalIdx, router?.goalIdxOf?.(), router?.getSwitchGoalIdx?.()]),
    chapter: firstPresentOf([supplied?.chapter, ctx.chapter, frame?.chapter, router?.chapterOf?.()]),
    stage: firstPresentOf([supplied?.stage, ctx.stage, frame?.stage, router?.stageOf?.()]),
  };
}

/**
 * Chapter-0/stage-0 default (`event_gamemenu_to_save_popup` f[1]): the
 * live play meta arms no goal on a fresh profile (goalIdx -1, blank
 * mainGoal), yet native draws SET_08 row 0 as the MainGoalText header
 * plus three identical SubGoalText lines and the SET_07 map-0 location
 * (`name/subName`, matching `ingame_menus_popups`). Explicit supplied
 * copy always wins above this default.
 */
function useChapter0GoalDefault(lanes, supplied) {
  if (!lanes.tables || firstTextOf([supplied?.mainGoal])) return false;
  if (Number.isInteger(lanes.goalIdx) && lanes.goalIdx >= 0) return false;
  const chapter0 = lanes.chapter === null || lanes.chapter === 0;
  const stage0 = lanes.stage === null || lanes.stage === 0;
  return chapter0 && stage0;
}

function resolvedGoalSubGoals(supplied, useDefault, chapterGoal, mainGoal) {
  const suppliedSubs = subGoalsOf(supplied);
  if (suppliedSubs.length > 0 || !useDefault || !chapterGoal) return suppliedSubs;
  return [mainGoal, mainGoal, mainGoal].map((text) => ({ text, done: false }));
}

function resolvedGoalLocation(supplied, lanes, useDefault) {
  if (supplied?.location) return supplied.location;
  if (useDefault) {
    const fieldMap = Number.isInteger(lanes.fieldMap) && lanes.fieldMap >= 0 ? lanes.fieldMap : 0;
    return mapLocationOf(lanes.tables, fieldMap, '/');
  }
  return mapLocationOf(lanes.tables, lanes.fieldMap);
}

/** Live GameMenu meta (`1_3.bin` regs 49/50/57) for GameMenu painters. */
function gameMenuMetaOf(router, frame, ctx) {
  const supplied = suppliedMetaOf(router, ctx);
  const lanes = gameMenuGoalLanes(router, frame, ctx, supplied);
  const useDefault = useChapter0GoalDefault(lanes, supplied);
  const goalIdxValid = Number.isInteger(lanes.goalIdx) && lanes.goalIdx >= 0;
  const resolvedGoalIdx = goalIdxValid ? lanes.goalIdx : (useDefault ? 0 : lanes.goalIdx);
  const chapterGoal = goalTextOf(lanes.tables, resolvedGoalIdx);
  const mainGoal = firstTextOf([
    supplied?.mainGoal,
    chapterGoal,
    Number.isInteger(lanes.chapter) ? ctx.chapterTitles?.get(lanes.chapter) : '',
    '현재 목표',
  ]);
  return {
    mainGoal,
    subGoals: resolvedGoalSubGoals(supplied, useDefault, chapterGoal, mainGoal),
    location: resolvedGoalLocation(supplied, lanes, useDefault),
    ...(Number.isInteger(resolvedGoalIdx) && resolvedGoalIdx >= 0 ? { goalIdx: resolvedGoalIdx } : {}),
  };
}

function popupItemInfoPayload(vmView, tables) {
  const itemIdx = Number.isInteger(vmView.itemIdx) ? vmView.itemIdx : null;
  const fromTable = itemImgRef(tables, itemIdx);
  const imgSet = vmView.imgSet ?? vmView.img?.set ?? fromTable.imgSet;
  const imgNo = vmView.imgNo ?? vmView.img?.frame ?? fromTable.imgNo ?? 0;
  return {
    title: vmView.name ?? null,
    text: vmView.desc ?? null,
    kind: 'item',
    itemIdx,
    imgSet: Number.isInteger(imgSet) ? imgSet : null,
    imgNo: Number.isInteger(imgNo) ? imgNo : 0,
  };
}

function normalizedInfoImageRef(vmView) {
  const img = vmView?.img && typeof vmView.img === 'object' ? vmView.img : null;
  let imgSet = null;
  if (Number.isInteger(vmView?.imgSet) && vmView.imgSet >= 0) imgSet = vmView.imgSet;
  else if (img && Number.isInteger(img.set) && img.set >= 0) imgSet = img.set;
  let imgNo = 0;
  if (Number.isInteger(vmView?.imgNo) && vmView.imgNo >= 0) imgNo = vmView.imgNo;
  else if (img && Number.isInteger(img.frame) && img.frame >= 0) imgNo = img.frame;
  return { imgSet, imgNo };
}

function pageInfoPayload(vmView, screen) {
  const { imgSet, imgNo } = normalizedInfoImageRef(vmView);
  return {
    title: vmView.title ?? null,
    text: vmView.text ?? null,
    page: vmView.page ?? null,
    img: vmView.img ?? null,
    imgSet,
    imgNo,
    kind: screen === 'popupChar' ? 'char' : 'info',
  };
}

function frameInfoPayload(vmView, screen, tables = null) {
  if (!vmView) return null;
  if (screen === 'popupItem') return popupItemInfoPayload(vmView, tables);
  if (screen === 'popupInfo' || screen === 'popupChar') return pageInfoPayload(vmView, screen);
  return null;
}

function screenTitleOf(screen) {
  return SCREEN_TITLES[screen] ?? '알림';
}

function isForm8Frame(frame) {
  return frame?.screen === 'popup' || frame?.formId === 8;
}

function frameCard(frame, modal, offline, W, H) {
  if (modal) return { ...(isForm8Frame(frame) ? ROP5_FORM8_RECTS.band : ROP5_MODAL_RECTS.card) };
  if (offline) return offlineCardRect(W, H);
  return null;
}

function frameScrimAlpha(screen, modal, offline) {
  if (screen === 'route' || screen === 'collection' || offline) return 0.94;
  // Native Form 4 scrim is `FillFullAlphaRect(0x35,0x3c,0x23,80)`:
  // alpha byte 204 on a 0..255 scale, i.e. 0.8 exactly (not the generic
  // 0.72 dim, which recorded as alpha 184 on the live router).
  if (screen === 'gameMenu') return 204 / 255;
  return modal ? 0.82 : 0.72;
}

function frameModalTitle(screen) {
  return screenTitleOf(screen);
}

function resolveFrameBody(frame, router, vmView, tables, infoPayload) {
  const fallback = bodyTextForFrame(frame, router, vmView, tables);
  if (infoPayload && (frame.screen === 'popupInfo' || frame.screen === 'popupChar' || frame.screen === 'popupItem')) {
    return infoPayload.text || infoPayload.title || fallback;
  }
  return fallback;
}

function resolveRouteUnreadCount(router, frame, unreadCount) {
  const screenUnread = router.unreadCountOf?.(frame.screen);
  if (Number.isFinite(screenUnread)) return screenUnread;
  const carriesBadge = frame.screen === 'route' || frame.screen === 'gameMenu';
  return carriesBadge && Number.isFinite(unreadCount) ? unreadCount : 0;
}

function optionsTabOf(router, frame) {
  if (frame.screen !== 'options') return null;
  const state = router.optionStateOf?.() ?? null;
  if (typeof state?.tab === 'string' && state.tab) return state.tab;
  const active = (router.rowsOf?.('options') ?? []).find((row) => row?.kind === 'option-tab' && row?.active);
  return typeof active?.panel === 'string' && active.panel.includes('Sound') ? 'sound' : 'gameplay';
}

function routeStateOptionalCounts(metrics) {
  const out = {};
  if (Number.isFinite(metrics?.extraCount)) out.extraCount = metrics.extraCount;
  if (Number.isFinite(metrics?.collectionCount)) out.collectionCount = metrics.collectionCount;
  if (Number.isFinite(metrics?.bgFadeAlpha)) out.bgFadeAlpha = metrics.bgFadeAlpha;
  return out;
}

function routeStateOf(router, frame, nodeRows) {
  if (frame.screen !== 'route') return null;
  const metrics = router.routeMetricsOf?.(frame.screen) ?? router.routeStateOf?.(frame.screen) ?? null;
  return {
    scrollX: metrics?.scrollX ?? nodeRows[0]?.scrollX ?? 0,
    maxScroll: metrics?.maxScroll ?? null,
    viewport: metrics?.viewport ?? null,
    focusNode: metrics?.focusNode ?? null,
    focusNodeIndex: metrics?.focusNodeIndex ?? null,
    currencies: metrics?.currencies ?? { film: 5, maxFilm: 5, token: 0, cash: 0 },
    scrollAlpha: metrics?.scrollAlpha ?? 0,
    dragging: Boolean(metrics?.dragging),
    tapBurst: metrics?.tapBurst ?? null,
    ...routeStateOptionalCounts(metrics),
  };
}

/** Warm this frame's canonical sprite sets (+ the item image) on the mount adapter. */
function prefetchFrameAssets(adapter, formId, infoPayload) {
  if (!adapter) return;
  for (const setNo of ROP5_FORM_REQUIRED_SETS[formId] ?? []) adapter.requestSet?.(setNo);
  if (infoPayload && Number.isInteger(infoPayload.imgSet)) {
    adapter.requestImage?.(infoPayload.imgSet, infoPayload.imgNo ?? 0);
  }
}

function popupRowsForType(rows, popupType) {
  if (!Array.isArray(rows)) return [];
  const yesNo = ROP5_POPUP_YES_NO_TYPES.has(popupType);
  const allTouch = ROP5_POPUP_ALL_TOUCH_TYPES.has(popupType);
  return rows.filter((row) => {
    const panel = String(row?.panel ?? '');
    if (panel === 'OkBtn' || panel === 'ConfirmBtn') return false;
    if (!yesNo && !allTouch) return true;
    const choice = panel === 'LeftButton' || panel === 'RightButton' || panel === 'YesBtn' || panel === 'NoBtn'
      || panel === 'pnlTouch_LeftBtn' || panel === 'pnlTouch_RightBtn';
    return choice ? yesNo : true;
  });
}

function frameButtonsOf(frame, rawRows, ctx, vmView, modalState) {
  const { modal, pressed, popupType } = modalState;
  const rows = frame.screen === 'popup' && Number.isInteger(popupType)
    ? popupRowsForType(rawRows, popupType)
    : rawRows;
  const form8 = isForm8Frame(frame);
  return planRouterFrameButtons(rows, frame.screen, ctx.W, ctx.H, {
    chapterTitles: ctx.chapterTitles, vmView, modal, pressedPanel: pressed, form8,
  });
}

function frameTreeOpsOf(frame, form, ctx, tab, pressed, routeUnread) {
  const activeRegs = frame.screen === 'options' ? rop5OptionsActiveRegs(tab ?? 'gameplay', pressed) : null;
  const treeOpts = {
    surface: { width: ctx.W, height: ctx.H },
    hydration: hydrationOf(form),
    unreadCount: routeUnread,
    ...(activeRegs ? { activeRegs } : {}),
  };
  const activePainter = ctx.painter ?? FORM_TREE_PAINTER;
  return activePainter.collectSpriteOps(form, treeOpts);
}

function framePressedPanelOf(frame, router, ctx) {
  const framePressed = typeof frame.pressedPanel === 'string' ? frame.pressedPanel : null;
  return framePressed ?? pressedPanelOf(router, frame.screen, { pressedPanel: ctx.pressedPanel });
}

function frameCollectionViewOf(router, frame) {
  return frame.screen === 'collection' ? (router.collectionViewOf?.() ?? null) : null;
}

function routeViewportOf(frame, W, H) {
  return frame.screen === 'route' ? { ...rop5RouteLayout(W, H).viewport } : null;
}

function popupTypeOfFrame(router, frame, info) {
  if (frame.screen !== 'popup') return null;
  if (Number.isInteger(info?.popupType)) return info.popupType;
  if (Number.isInteger(frame.popupType)) return frame.popupType;
  const type = router.popupStateOf?.()?.type;
  return Number.isInteger(type) ? type : 0;
}

function optionRowsForFrame(router, frame, buttons) {
  if (frame.screen !== 'options') return null;
  return optionRowsDisplay(buttons, router.optionStateOf?.() ?? null);
}

function nodeRowsForFrame(frame, rawRows) {
  if (frame.screen !== 'route') return [];
  return rawRows.filter((row) => row?.kind === 'route-node');
}

function gameMenuMetaForFrame(router, frame, ctx) {
  if (frame.screen !== 'gameMenu') return null;
  return gameMenuMetaOf(router, frame, ctx);
}

/**
 * Live animation tick for one router frame: the stack entry itself when
 * the router carries one, else `frameInfoOf(screen).tick` (the real
 * router's per-entry counter, incremented by `router.tick()`). The
 * stack snapshot strips the counter, so without this lookup every live
 * frame painted at tick 0 (settled rest cuts, no appear phase).
 */
/** Screens whose painters consume `frame.tick` as an appear/idle clock. */
const TICK_PROPAGATED_SCREENS = Object.freeze(new Set(['gameMenu', 'options', 'menu', 'route', 'popup']));

function frameTickOfEntry(frame, info) {
  // Collection painters derive their own clocks from view state; stamping
  // the router tick onto those frames would offset their phase cycles.
  // Menu painters and the Form 8 popup consume the shared tick directly
  // (appear legs + duration-aware emblem cut in popup-paint).
  if (!TICK_PROPAGATED_SCREENS.has(frame?.screen)) return null;
  for (const value of [frame?.tick, frame?.animTick, frame?.frameTick, info?.tick, info?.animTick, info?.frameTick]) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  // No tick source anywhere: stay absent (not 0) so painters that fall
  // back to view ticks (`vmView.tick` etc.) keep their settled behaviour.
  return null;
}

/** Live router frame payload behind `formStackOf()` entries, when present. */
function routerPayloadFrameOf(router, screen) {
  try {
    const entries = router?.formStackOf?.()?.entries;
    if (!Array.isArray(entries)) return null;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const payloadFrame = entries[i]?.payload?.frame;
      if (payloadFrame?.screen === screen) return payloadFrame;
    }
  } catch {
    /* expected: a fake router without a form stack carries no payload lane */
  }
  return null;
}

/** Live payload frame for the screens whose painters consume router-owned
 *  per-instance state (Collection read sets); a fake stub router whose stack
 *  entries ARE the frames falls back to the entry. */
function paintPayloadFrameOf(router, frame) {
  if (frame?.screen !== 'collection') return null;
  return routerPayloadFrameOf(router, frame.screen) ?? frame;
}

/** Defensive copy of a router read-key set (null when the lane is absent). */
function paintCopiedKeySet(value) {
  return value instanceof Set || Array.isArray(value) ? new Set(value) : null;
}

/** Collection read lanes copied onto the paint frame for `collection-paint`. */
function paintCollectionReadFields(source) {
  return {
    readNotes: paintCopiedKeySet(source?.readNotes),
    collectionReadSet: paintCopiedKeySet(source?.collectionReadSet),
  };
}

/** Extra paint-frame fields sourced from the live payload frame. */
function paintPayloadFields(frame, payloadFrame) {
  if (frame.screen === 'collection') return paintCollectionReadFields(payloadFrame);
  return {};
}

function normalizedOptionsOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'route' || normalized.startsWith('main')) return 'route';
  if (normalized === 'menu') return 'menu';
  return null;
}

/**
 * Options origin lane (`route` = MainMenu `CreateForm(true)`, `menu` =
 * SystemMenu `CreateForm(0)`): stack entry, frame info, the live router
 * payload frame (the stack snapshot strips `origin`), plan opts, then
 * router accessor lanes when a host provides them.
 */
function optionsOriginOf(router, frame, info, ctx) {
  if (frame?.screen !== 'options') return null;
  const sources = [frame, info, routerPayloadFrameOf(router, 'options'), ctx, router?.optionStateOf?.() ?? null];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    if (source.fromMainMenu === true || source.mainMenu === true) return 'route';
    if (source.fromMainMenu === false) return 'menu';
    for (const key of ['origin', 'optionsOrigin', 'sourceScreen']) {
      const origin = normalizedOptionsOrigin(source[key]);
      if (origin) return origin;
    }
  }
  const viaRouter = normalizedOptionsOrigin(router?.optionsOriginOf?.('options'))
    ?? normalizedOptionsOrigin(router?.originOf?.('options'));
  if (viaRouter) return viaRouter;
  return router?.fromMainMenuOf?.() === true ? 'route' : null;
}

function resolveFrameExtraForms(router, frame, offline) {
  if (typeof router?.formOf !== 'function') return null;
  let ids = null;
  if (offline) ids = [59];
  else if (frame?.screen === 'collection') ids = [12, 15, 55, 56, 57, 58];
  else if (frame?.screen === 'extra') ids = [48, 49, 50, 51, 52];
  if (!ids) return null;
  const out = {};
  let found = false;
  for (const id of ids) {
    const form = router.formOf(id);
    if (!form) continue;
    out[id] = form;
    found = true;
  }
  return found ? out : null;
}

function buildPaintFrame(frame, router, ctx) {
  const { W, H, tables, unreadCount } = ctx;
  const vmView = router.vmViewOf?.(frame.screen) ?? null;
  const info = router.frameInfoOf?.(frame.screen) ?? null;
  const modal = ROP5_MODAL_SCREENS.has(frame.screen);
  const offline = Boolean(info?.offlineForm);
  const pressed = framePressedPanelOf(frame, router, ctx);
  const popupType = popupTypeOfFrame(router, frame, info);
  const infoPayload = frameInfoPayload(vmView, frame.screen, tables);
  const body = resolveFrameBody(frame, router, vmView, tables, infoPayload);
  const rawRows = router.rowsOf?.(frame.screen) ?? [];
  const buttons = frameButtonsOf(frame, rawRows, ctx, vmView, { modal, pressed, popupType });
  const optionRows = optionRowsForFrame(router, frame, buttons);
  const routeUnread = resolveRouteUnreadCount(router, frame, unreadCount);
  const form = router.formOf?.(frame.formId) ?? null;
  const extraForms = resolveFrameExtraForms(router, frame, offline);
  const tab = optionsTabOf(router, frame);
  const spriteOps = frameTreeOpsOf(frame, form, ctx, tab, pressed, routeUnread);
  prefetchFrameAssets(ctx.prefetchAdapter ?? null, frame.formId, infoPayload);
  const nodeRows = nodeRowsForFrame(frame, rawRows);
  const payloadFrame = paintPayloadFrameOf(router, frame);
  const routeState = routeStateOf(router, frame, nodeRows);
  const tick = frameTickOfEntry(frame, info);
  if (routeState && tick !== null) routeState.tick = tick;
  const optionsOrigin = optionsOriginOf(router, frame, info, ctx);
  return {
    screen: frame.screen,
    formId: frame.formId,
    ...(tick !== null ? { tick } : {}),
    ...(popupType !== null ? { popupType } : {}),
    ...(optionsOrigin ? { origin: optionsOrigin, fromMainMenu: optionsOrigin === 'route' } : {}),
    optionState: frame.screen === 'options' ? (router.optionStateOf?.() ?? null) : null,
    title: screenTitleOf(frame.screen),
    modalTitle: frameModalTitle(frame.screen),
    body,
    modal,
    offline,
    nativeFormMounted: Boolean(form),
    form,
    ...(extraForms ? { extraForms } : {}),
    info: infoPayload,
    card: frameCard(frame, modal, offline, W, H),
    scrimAlpha: frameScrimAlpha(frame.screen, modal, offline),
    pressedPanel: pressed,
    ...paintPayloadFields(frame, payloadFrame),
    routeViewport: routeViewportOf(frame, W, H),
    nodeRows,
    routeState,
    routeMetrics: routeState,
    scrollX: routeState?.scrollX ?? 0,
    scrollMax: routeState?.maxScroll ?? null,
    tab,
    unreadCount: routeUnread,
    gameMenuMeta: gameMenuMetaForFrame(router, frame, ctx),
    optionRows,
    spriteOps,
    buttons,
    vmView,
    collectionView: frameCollectionViewOf(router, frame),
  };
}

/**
 * Canonical paint plan for every mounted router frame on `router.stackOf()`.
 * Hydrated native form sprites, localized Korean copy, native form-59 modal
 * rects, pressed-panel state and offline card geometry all land here.
 */
function planCtxOf(opts, W, H) {
  const painter = opts.treePainter ?? FORM_TREE_PAINTER;
  return {
    W, H,
    tables: opts.tables ?? null,
    chapterTitles: routeChapterTitleMap(opts.tables ?? null),
    pressedPanel: opts.pressedPanel ?? null,
    unreadCount: opts.unreadCount ?? 0,
    painter,
    prefetchAdapter: opts.artMount ?? opts.assets ?? painter.assets ?? null,
    assetsLookup: opts.assets ?? painter.assets ?? opts.artMount ?? null,
    gameMenuMeta: opts.gameMenuMeta ?? null,
    fieldMap: opts.fieldMap ?? null,
    goalIdx: opts.goalIdx ?? null,
    chapter: opts.chapter ?? null,
    stage: opts.stage ?? null,
    origin: opts.origin ?? null,
    optionsOrigin: opts.optionsOrigin ?? null,
    fromMainMenu: opts.fromMainMenu ?? null,
  };
}

export function buildRop5FormPaintPlan(router, opts = {}) {
  const stack = router?.stackOf?.() ?? [];
  const { W, H } = talkChromeSize(opts.surface);
  if (stack.length === 0) return { frames: [], viewW: W, viewH: H, modalTop: -1 };
  const ctx = planCtxOf(opts, W, H);
  const frames = [];
  for (const frame of stack) {
    frames.push(buildPaintFrame(frame, router, ctx));
  }
  const modalTop = frames.reduce((last, frame, i) => (frame.modal ? i : last), -1);
  return { frames, viewW: W, viewH: H, modalTop };
}

function fontSpecOf(spec) {
  if (spec?.font && typeof spec.font === 'object') return spec.font;
  return ROP5_FONT_SLOTS.slot1;
}

function drawText(ctx2d, spec, align = 'left') {
  if (typeof ctx2d?.fillText !== 'function' || !spec?.text) return 0;
  const font = fontSpecOf(spec);
  const height = Number.isFinite(font.height) && font.height > 0 ? font.height : 23;
  const maxW = Number.isFinite(spec.maxW) && spec.maxW > 0 ? spec.maxW : null;
  const width = maxW ?? Math.max(1, measureRop5Text(ctx2d, String(spec.text), font));
  const canStroke = typeof ctx2d.strokeText === 'function';
  const lines = paintRop5TextBlock(ctx2d, {
    text: String(spec.text),
    font,
    x: align === 'center' ? spec.x - width / 2 : spec.x,
    y: spec.y - height / 2,
    w: width,
    h: height,
    align,
    valign: 'middle',
    fill: spec.fill ?? '#ffffff',
    outline: canStroke ? (spec.outline ?? '#080c14') : null,
    strokeWidth: canStroke ? 2 : 0,
    clip: false,
  });
  return lines > 0 ? 1 : 0;
}

function drawTextCentered(ctx2d, spec) {
  return drawText(ctx2d, spec, 'center');
}

function drawTextLeft(ctx2d, spec) {
  return drawText(ctx2d, spec, 'left');
}

function wrapCanvasLines(ctx2d, text, maxW, font = ROP5_FONT_SLOTS.slot1) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const fontSpec = font && typeof font === 'object' ? font : ROP5_FONT_SLOTS.slot1;
  return wrapRop5TextLines(ctx2d, text, maxW, fontSpec);
}

/** Pressed state from either the per-button flag or the router frame bank. */
export function rop5ButtonIsPressed(button, frame) {
  if (button?.pressed === true) return true;
  return Boolean(frame?.pressedPanel && button?.panel === frame.pressedPanel);
}

function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, x1 - x), h: Math.max(0, y1 - y) };
}

/**
 * Screens whose button faces come from hydrated native sprite art: their idle
 * wireframe plates/labels stay suppressed. Screens without hydrated button
 * cuts (`route` episode cards, `collection` category plates, ...) keep the
 * styled plates so no control silently disappears.
 */
const HYDRATED_BUTTON_SCREENS = Object.freeze(new Set(['extra', 'menu', 'gameMenu', 'options', 'inquiry', 'subs', 'insight'])); // [P5-G09] + investigation screens

/** Close/cancel controls must stay visible (and labelled) on every screen. */
function isCloseControl(btn) {
  return /cancel|close/i.test(String(btn?.panel ?? ''));
}

/**
 * True when a native sprite op is tagged for this control (hydration `panel`
 * or role). Untagged controls have no native face and fall back to a plate.
 */
function buttonHasNativeSprite(frame, btn) {
  const panel = String(btn?.panel ?? '').toLowerCase();
  if (!panel) return false;
  const close = isCloseControl(btn);
  return (frame?.spriteOps ?? []).some((op) => {
    const tag = `${String(op?.panel ?? '')} ${String(op?.role ?? '')}`.toLowerCase();
    return tag.includes(panel) || (close && /cancel|close/.test(tag));
  });
}

/** Native-art suppression scoped strictly to controls with a hydrated sprite face. */
function usesNativeButtonArt(frame, btn, nativeArt) {
  return Boolean(nativeArt && buttonHasNativeSprite(frame, btn));
}

function paintButtonBacking(ctx2d, r, btn, pressed, nativeArt) {
  if (typeof ctx2d.fillRect !== 'function') return 0;
  if (btn.role === 'option-tab') {
    ctx2d.fillStyle = pressed
      ? 'rgba(80, 145, 220, 0.58)'
      : (btn.active ? 'rgba(47, 101, 164, 0.94)' : 'rgba(16, 27, 44, 0.78)');
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    return 1;
  }
  if (nativeArt) {
    // Hydrated native art stays unobscured: only a live press tint.
    if (!pressed) return 0;
    ctx2d.fillStyle = 'rgba(80, 145, 220, 0.28)';
    ctx2d.fillRect(r.x, r.y, r.w, r.h);
    return 1;
  }
  let count = 0;
  if (pressed) {
    ctx2d.fillStyle = 'rgba(98, 150, 212, 0.95)';
    ctx2d.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    count += 1;
  }
  ctx2d.fillStyle = pressed ? 'rgba(44, 91, 145, 0.98)' : 'rgba(22, 34, 54, 0.9)';
  ctx2d.fillRect(r.x, r.y, r.w, r.h);
  count += 1;
  if (pressed) {
    ctx2d.fillStyle = 'rgba(255, 224, 138, 0.24)';
    ctx2d.fillRect(r.x + 3, r.y + 3, Math.max(2, r.w - 6), Math.max(2, Math.floor(r.h * 0.28)));
    count += 1;
  }
  return count;
}

function paintButtonStroke(ctx2d, r, btn, pressed, nativeArt) {
  if (typeof ctx2d.strokeRect !== 'function') return;
  if (btn.role === 'option-tab') {
    ctx2d.lineWidth = btn.active ? 2 : 1;
    ctx2d.strokeStyle = btn.active ? '#a9d8ff' : 'rgba(196, 214, 240, 0.6)';
  } else if (nativeArt) {
    if (!pressed) return;
    ctx2d.lineWidth = 2;
    ctx2d.strokeStyle = '#7fc0ff';
  } else {
    ctx2d.lineWidth = pressed ? 3 : 1.5;
    ctx2d.strokeStyle = pressed ? '#ffe6a3' : 'rgba(196, 214, 240, 0.78)';
  }
  ctx2d.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
}

function paintOneFrameButton(ctx2d, btn, frame, nativeArt, clip) {
  const pressed = rop5ButtonIsPressed(btn, frame);
  const r = btn.paintRect ?? btn.rect;
  if (!r || r.w <= 0 || r.h <= 0) return 0;
  if (clip && intersectRect(r, clip).w <= 0) return 0;
  const canClip = Boolean(clip) && typeof ctx2d.save === 'function'
    && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function';
  let painted = 0;
  if (canClip) {
    ctx2d.save();
    ctx2d.beginPath?.();
    ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
    ctx2d.clip();
  }
  try {
    painted += paintButtonBacking(ctx2d, r, btn, pressed, nativeArt);
    paintButtonStroke(ctx2d, r, btn, pressed, nativeArt);
    const showText = !nativeArt || btn.role === 'option-tab' || frame?.screen === 'route' || frame?.screen === 'options';
    if (showText) {
      const fontSize = Math.max(12, Math.min(18, Math.floor(r.h * 0.42)));
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: r.x + Math.round(r.w / 2) + (pressed ? 1 : 0),
        y: r.y + Math.round(r.h / 2) + (pressed ? 1 : 0),
        maxW: Math.max(16, r.w - 10),
        fontSize,
        fill: pressed ? '#ffffff' : '#eef4ff',
        outline: '#080c14',
      });
    }
  } finally {
    if (canClip) ctx2d.restore();
  }
  return painted;
}

function paintFrameButtons(ctx2d, buttons, frame = null) {
  let painted = 0;
  const nativeArt = Boolean(
    HYDRATED_BUTTON_SCREENS.has(frame?.screen)
    && frame?.spriteOps?.length > 0
    && !frame?.modal
    && !frame?.offline,
  );
  const viewport = frame?.routeViewport ?? null;
  for (const btn of buttons) {
    if (btn.role === 'option-step') continue; // Options rows own their labels/badges.
    // Only the scrolling RouteMap episode tiles live inside `routeViewport`;
    // the perimeter controls (Option/Shop/Collection/...) must never clip.
    const clip = btn.paintRect ? viewport : null;
    painted += paintOneFrameButton(ctx2d, btn, frame, usesNativeButtonArt(frame, btn, nativeArt), clip);
  }
  return painted;
}

/** Options rows: clean left title, distinct -/+ or off/on steps, centre value. */
function paintOptionRows(ctx2d, frame) {
  let painted = 0;
  const canRect = typeof ctx2d.fillRect === 'function';
  const canStroke = typeof ctx2d.strokeRect === 'function';
  for (const row of frame.optionRows ?? []) {
    const r = row.rect;
    const titleX = Math.max(24, Math.round(r.x * 0.09));
    painted += drawTextLeft(ctx2d, {
      text: row.title,
      x: titleX,
      y: r.y + Math.round(r.h / 2),
      maxW: Math.max(80, r.x - titleX - 18),
      fontSize: 18,
      fill: '#f3e5bd',
      outline: '#080c14',
    });
    const left = row.left.rect;
    const right = row.right.rect;
    const cx = Math.round((left.x + left.w + right.x) / 2);
    const bw = Math.min(128, Math.max(84, Math.round(r.w * 0.28)));
    const bh = row.kind === 'level' ? 40 : 30;
    const badge = { x: cx - Math.round(bw / 2), y: r.y + Math.round((r.h - bh) / 2), w: bw, h: bh };
    if (canRect) {
      ctx2d.fillStyle = 'rgba(8, 14, 24, 0.66)';
      ctx2d.fillRect(badge.x, badge.y, badge.w, badge.h);
      painted += 1;
    }
    if (canStroke) {
      ctx2d.lineWidth = 1;
      ctx2d.strokeStyle = 'rgba(126, 176, 232, 0.7)';
      ctx2d.strokeRect(badge.x + 1, badge.y + 1, Math.max(1, badge.w - 2), Math.max(1, badge.h - 2));
    }
    painted += drawTextCentered(ctx2d, {
      text: row.value,
      x: cx,
      y: row.kind === 'level' ? badge.y + 13 : badge.y + Math.round(badge.h / 2),
      maxW: badge.w - 12,
      fontSize: 15,
      fill: '#ffffff',
      outline: '#080c14',
    });
    if (row.kind === 'level' && canRect) {
      const track = { x: badge.x + 9, y: badge.y + badge.h - 9, w: badge.w - 18, h: 4 };
      ctx2d.fillStyle = 'rgba(120, 152, 196, 0.35)';
      ctx2d.fillRect(track.x, track.y, track.w, track.h);
      ctx2d.fillStyle = '#79c7ff';
      ctx2d.fillRect(track.x, track.y, Math.max(1, Math.round(track.w * row.ratio)), track.h);
      painted += 2;
    }
    for (const btn of [row.left, row.right]) {
      const br = btn.rect;
      if (btn.pressed) {
        if (canRect) {
          ctx2d.fillStyle = 'rgba(80, 145, 220, 0.28)';
          ctx2d.fillRect(br.x, br.y, br.w, br.h);
          painted += 1;
        }
        if (canStroke) {
          ctx2d.lineWidth = 2;
          ctx2d.strokeStyle = '#7fc0ff';
          ctx2d.strokeRect(br.x + 1, br.y + 1, Math.max(1, br.w - 2), Math.max(1, br.h - 2));
        }
      }
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: br.x + Math.round(br.w / 2),
        y: br.y + Math.round(br.h / 2),
        maxW: Math.max(16, br.w - 12),
        fontSize: 18,
        fill: '#eef4ff',
        outline: '#080c14',
      });
    }
  }
  return painted;
}

function paintScrim(ctx2d, frame, plan) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.save();
  try {
    ctx2d.globalAlpha = frame.scrimAlpha;
    ctx2d.fillStyle = '#090d16';
    ctx2d.fillRect(0, 0, plan.viewW, plan.viewH);
  } finally {
    ctx2d.restore();
  }
  return 1;
}

function paintSprites(ctx2d, frame, plan, assets) {
  if (!assets || frame.spriteOps.length === 0) return 0;
  return paintRoP5Scene(ctx2d, { ops: frame.spriteOps, viewW: plan.viewW, viewH: plan.viewH }, assets);
}

function paintFrameHeader(ctx2d, frame, plan) {
  if (typeof ctx2d.fillRect !== 'function') return 0;
  ctx2d.fillStyle = 'rgba(12, 18, 30, 0.9)';
  ctx2d.fillRect(0, 0, plan.viewW, 50);
  return 1 + drawTextCentered(ctx2d, {
    text: frame.title,
    x: Math.round(plan.viewW / 2),
    y: 25,
    maxW: plan.viewW - 40,
    fontSize: 20,
    fill: '#f3e5bd',
    outline: '#080c14',
  });
}

function paintBodyBlock(ctx2d, text, box, opts = {}) {
  if (!text || typeof ctx2d?.fillText !== 'function') return 0;
  const font = opts.font ?? ROP5_FONT_SLOTS.slot1;
  const maxLines = opts.maxLines ?? 6;
  const lineHeight = Number.isFinite(opts.lineHeight) ? opts.lineHeight : 28;
  const lineGap = Math.max(0, lineHeight - font.height);
  const canStroke = typeof ctx2d.strokeText === 'function';
  const height = Number.isFinite(box.h)
    ? box.h
    : font.height * maxLines + lineGap * Math.max(0, maxLines - 1);
  return paintRop5TextBlock(ctx2d, {
    text: String(text),
    font,
    x: box.x,
    y: box.y,
    w: box.w,
    h: height,
    align: 'center',
    valign: 'top',
    fill: opts.fill ?? '#e8effa',
    outline: canStroke ? '#080c14' : null,
    strokeWidth: canStroke ? 2 : 0,
    wrap: true,
    maxLines,
    lineGap,
    clip: false,
  });
}

function paintCard(ctx2d, card, opts = {}) {
  if (!card || typeof ctx2d.fillRect !== 'function') return 0;
  let painted = 0;
  ctx2d.fillStyle = opts.fill ?? 'rgba(11, 17, 29, 0.9)';
  ctx2d.fillRect(card.x, card.y, card.w, card.h);
  painted += 1;
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.lineWidth = opts.lineWidth ?? 2;
    ctx2d.strokeStyle = opts.border ?? '#d8c58d';
    ctx2d.strokeRect(card.x + 1, card.y + 1, Math.max(1, card.w - 2), Math.max(1, card.h - 2));
    ctx2d.lineWidth = 1;
    ctx2d.strokeStyle = 'rgba(216, 197, 141, 0.38)';
    ctx2d.strokeRect(card.x + 8, card.y + 8, Math.max(1, card.w - 16), Math.max(1, card.h - 16));
  }
  return painted;
}

function paintOfflineFrame(ctx2d, frame, opts = {}) {
  let painted = 0;
  if (opts.drawCard !== false) {
    painted += paintCard(ctx2d, frame.card, {
      fill: 'rgba(13, 21, 34, 0.94)', border: '#9fb7d8', lineWidth: 1.5,
    });
  }
  const lines = frame.body && frame.card
    ? wrapCanvasLines(ctx2d, frame.body, frame.card.w - 64).slice(0, 6)
    : [];
  for (let i = 0; i < lines.length; i += 1) {
    painted += drawTextLeft(ctx2d, {
      text: lines[i],
      x: frame.card.x + 32,
      y: frame.card.y + 44 + i * 28,
      maxW: frame.card.w - 64,
      fill: '#e8effa',
      outline: '#080c14',
    });
  }
  painted += paintFrameButtons(ctx2d, frame.buttons, frame);
  return painted;
}

/** Screens whose native art painters own the whole page: no fake 50px header bar. */
const ROP5_NATIVE_HEADER_SCREENS = Object.freeze(new Set([
  'route', 'gameMenu', 'menu', 'options', 'popup', 'confirm', 'popupItem', 'popupInfo', 'popupChar', 'extra',
  'collection', 'worldmap', 'inquiry', 'subs', 'insight',
  'shop', 'invitation', 'friend', 'boasting', 'profile',
]));

/** Options step captions (`끄기`/`켜기`/`−`/`+`) over the native arrow sprites. */
function paintOptionStepLabels(ctx2d, frame) {
  let painted = 0;
  for (const row of frame.optionRows ?? []) {
    for (const btn of [row.left, row.right]) {
      const r = btn?.rect;
      if (!r || !btn.label) continue;
      painted += drawTextCentered(ctx2d, {
        text: btn.label,
        x: r.x + Math.round(r.w / 2),
        y: r.y + Math.round(r.h / 2),
        maxW: Math.max(16, r.w - 12),
        fontSize: 18,
        fill: '#eef4ff',
        outline: '#080c14',
      });
    }
  }
  return painted;
}

/**
 * Paint all mounted router/modal forms onto `ctx2d` in canonical 960x640 space.
 * Native-art screens dispatch to their Wave 2 painters (route/GameMenu/
 * SystemMenu/Options/info popup/native modal) with no fake header bar and no
 * wireframe plates; unported legacy screens keep the generic header/body/
 * button paint until Wave 3. `assets` may be null (headless text fallback,
 * unit tests) or a session adapter over the one shared art mount;
 * `opts.artMount` builds that adapter when the caller passes no assets.
 * Returns total paint ops executed.
 */
/** Collection sub-form id for the active tab (55/56/57 over the 58 rail). */
function collectionSubFormIdOf(frame) {
  const tab = frame?.collectionView?.tab ?? frame?.vmView?.tab ?? null;
  const byTab = { intro: 55, character: 56, case: 57, other: 57, location: 57, misc: 57, common: 58 };
  if (typeof tab === 'string' && byTab[tab]) return byTab[tab];
  return Number.isInteger(frame?.formId) && frame.formId >= 55 && frame.formId <= 58 ? frame.formId : null;
}

const STANDALONE_OPTIONS_PRESS_REGS = Object.freeze(Object.assign(Object.create(null), {
  CancelBtn: 122,
  DefaultBtn: 126,
  Touch_LogoutBtn: 46,
  Touch_WithdrawalBtn: 51,
  Touch_CustomerCenterBtn: 55,
  GamePlay_Line1_LBtn: 14,
  GamePlay_Line1_RBtn: 22,
  GamePlay_Line2_LBtn: 28,
  GamePlay_Line2_RBtn: 36,
  Sound_Line1_LBtn: 65,
  Sound_Line1_RBtn: 73,
  Sound_Line2_LBtn: 79,
  Sound_Line2_RBtn: 87,
  Sound_Line3_LBtn: 93,
  Sound_Line3_RBtn: 101,
}));
const STANDALONE_GAMEMENU_PRESS_REGS = Object.freeze(Object.assign(Object.create(null), {
  CancelBut: 40,
  SaveBut: 18,
  StoryBut: 22,
  CollBut: 26,
  SystemBut: 36,
}));
const STANDALONE_SYSTEMMENU_PRESS_REGS = Object.freeze(Object.assign(Object.create(null), {
  OptionBtn: 52,
  HelpBtn: 53,
  MainMenuBtn: 54,
  CancelBtn: 55,
}));

function standaloneSurfaceOf(plan) {
  return { width: plan?.viewW ?? 960, height: plan?.viewH ?? 640 };
}

function drawStandaloneCflUi(ctx2d, adapter, assets) {
  let drawn = 0;
  drawCflUiForm(ctx2d, adapter.form, assets, {
    traceSink: () => { drawn += 1; },
  });
  return Math.max(1, drawn);
}

const NO_WIREFRAME_SCREENS = Object.freeze(new Set(['worldmap', 'inquiry', 'subs', 'insight']));

function paintStandaloneHeadlessFallback(ctx2d, frame, plan, assets) {
  let painted = paintScrim(ctx2d, frame, plan);
  painted += paintSprites(ctx2d, frame, plan, assets);
  if (!NO_WIREFRAME_SCREENS.has(frame?.screen)) {
    painted += paintFrameButtons(ctx2d, frame.buttons, frame);
  }
  return painted;
}

function paintStubOptionRows(ctx2d, frame) {
  let painted = 0;
  for (const row of frame.optionRows ?? []) {
    const r = row?.rect;
    if (!r) continue;
    const titleX = Math.max(24, Math.round(r.x * 0.09));
    const midY = r.y + Math.round(r.h / 2);
    painted += drawTextLeft(ctx2d, {
      text: row.title,
      x: titleX,
      y: midY,
      maxW: Math.max(80, r.x - titleX - 18),
      fontSize: 18,
      fill: '#f6ffc1',
      outline: '#096561',
    });
    const left = row.left?.rect;
    const right = row.right?.rect;
    if (!left || !right) continue;
    const cx = Math.round((left.x + left.w + right.x) / 2);
    painted += drawTextCentered(ctx2d, {
      text: row.value,
      x: cx,
      y: midY,
      maxW: Math.max(48, Math.min(128, Math.round(r.w * 0.28))),
      fontSize: 15,
      fill: '#ffffff',
      outline: '#096561',
    });
  }
  return painted;
}

function paintStubOptionsFallback(ctx2d, frame, plan, assets) {
  let painted = paintScrim(ctx2d, frame, plan);
  painted += paintSprites(ctx2d, frame, plan, assets);
  painted += paintStubOptionRows(ctx2d, frame);
  if (!assets) {
    painted += paintOptionStepLabels(ctx2d, frame);
    const tabButtons = (frame.buttons ?? []).filter((b) => b.role === 'option-tab');
    painted += paintFrameButtons(ctx2d, tabButtons, frame);
  }
  return painted;
}

function paintStubGameMenuFallback(ctx2d, frame, plan, assets) {
  let painted = 0;
  if (assets) {
    assets.requestSet?.(4);
    assets.spriteSet?.(4);
  }
  painted += paintSprites(ctx2d, frame, plan, assets);
  const meta = frame?.gameMenuMeta ?? null;
  const mainGoal = typeof meta?.mainGoal === 'string' ? meta.mainGoal.trim() : '';
  if (mainGoal) {
    painted += drawTextLeft(ctx2d, {
      text: mainGoal,
      x: 64,
      y: 540,
      maxW: Math.max(120, plan.viewW - 128),
      fontSize: 20,
      fill: '#f6ffc1',
      outline: '#096561',
    });
  }
  const location = typeof meta?.location === 'string' ? meta.location.trim() : '';
  if (location) {
    painted += drawTextLeft(ctx2d, {
      text: location,
      x: 64,
      y: 582,
      maxW: Math.max(120, plan.viewW - 128),
      fontSize: 16,
      fill: '#ffffff',
      outline: '#080c14',
    });
  }
  return painted;
}

function withDefinedEntries(target, entries) {
  for (const [key, value] of entries) {
    if (value !== undefined) target[key] = value;
  }
  return target;
}

function standaloneOptionLevel(optionState, key) {
  const fromLevel = optionState?.level?.[key];
  if (Number.isFinite(fromLevel)) return Math.min(10, Math.max(0, Math.trunc(fromLevel)));
  const fromVol = optionState?.vol?.[key] ?? optionState?.[key];
  if (Number.isFinite(fromVol)) return Math.min(10, Math.max(0, Math.round(fromVol / 10)));
  return 5;
}

function standaloneOptionsPressedReg(pressedPanel, tab) {
  const panel = typeof pressedPanel === 'string' && pressedPanel ? pressedPanel : null;
  if (!panel) return null;
  if (panel === 'GamePlayBtnA' || panel === 'GamePlayBtnB') return tab === 'sound' ? 130 : 134;
  if (panel === 'SoundBtnA' || panel === 'SoundBtnB') return tab === 'sound' ? 141 : 137;
  const mapped = STANDALONE_OPTIONS_PRESS_REGS[panel];
  return Number.isInteger(mapped) ? mapped : null;
}

function createStandaloneOptionsAdapter(frame, surface) {
  const optionState = frame?.optionState ?? null;
  const tab = typeof frame?.tab === 'string' && frame.tab.trim().toLowerCase() === 'sound'
    ? 'sound'
    : 'gameplay';
  const fromMainMenu = frame?.fromMainMenu === true || frame?.origin === 'route';
  const memberNo = optionState?.memberNo ?? optionState?.kakaoId ?? frame?.memberNo ?? '0';
  const version = optionState?.version ?? frame?.version ?? '1.0.0';
  const adapter = createCflUiOptionsForm(frame.form, {
    surface,
    fromMainMenu,
    pressedReg: standaloneOptionsPressedReg(frame?.pressedPanel, tab),
    initialOptions: {
      vib: Boolean(optionState?.vib),
      push: Boolean(optionState?.push),
      bg: standaloneOptionLevel(optionState, 'bg'),
      eff: standaloneOptionLevel(optionState, 'eff'),
      voice: standaloneOptionLevel(optionState, 'voice'),
      memberNo: String(memberNo),
      version: String(version),
    },
  });
  if (tab === 'sound') adapter.setTab('sound');
  return adapter;
}

function createStandaloneGameMenuAdapter(frame, surface) {
  const meta = frame?.gameMenuMeta ?? {};
  const goalHidden = Number.isFinite(meta.goalIdx) && meta.goalIdx < 0;
  const mainGoal = goalHidden ? '' : String(meta.mainGoal ?? '');
  const pressedReg = STANDALONE_GAMEMENU_PRESS_REGS[frame?.pressedPanel] ?? null;
  return createCflUiGameMenuForm(frame.form, {
    surface,
    mainGoal,
    subGoals: Array.isArray(meta.subGoals) ? meta.subGoals : [],
    location: meta.location ?? '',
    unreadCount: frame?.unreadCount ?? 0,
    pressedReg,
  });
}

function createStandaloneSystemMenuAdapter(frame, surface) {
  const pressedReg = STANDALONE_SYSTEMMENU_PRESS_REGS[frame?.pressedPanel] ?? null;
  return createCflUiSystemMenuForm(frame.form, { surface, pressedReg });
}

function createStandaloneWorldMapAdapter(frame, surface) {
  const view = frame?.vmView ?? null;
  const opts = withDefinedEntries({ surface }, [
    ['entries', Array.isArray(view?.entries) ? view.entries : []],
    ['pins', view?.pins ?? null],
    ['cursor', view?.cursor],
    ['selected', view?.selected ?? -1],
    ['camX', view?.camX],
    ['camY', view?.camY],
    ['worldW', view?.worldW],
    ['worldH', view?.worldH],
    ['panned', view?.panned ?? view?.userPanned],
    ['showRail', view?.showRail],
    ['cardShown', view?.cardShown],
    ['closeEnabled', view?.closeEnabled],
  ]);
  return createCflUiWorldMapForm(frame.form, opts);
}

function createStandaloneInquiryAdapter(frame, surface) {
  const view = frame?.vmView ?? null;
  const opts = withDefinedEntries({ surface }, [
    ['phase', view?.phase ?? view?.stage],
    ['mode', view?.mode],
    ['statement', view?.statement ?? view?.question ?? view?.text],
    ['answerLabel', view?.answerLabel],
    ['startText', view?.startText ?? view?.titleText],
    ['answers', view?.answers],
    ['cursor', view?.cursor],
    ['count', view?.count],
    ['gauges', view?.gauges],
    ['timerSec', view?.timerSec],
    ['timerMs', view?.timeMs ?? view?.timerMs],
    ['showTopBar', view?.showTopBar],
    ['intuitionCount', view?.intuitionCount ?? view?.intu ?? view?.intuNum],
    ['showIntuition', view?.showIntuition],
    ['pressedPanel', frame?.pressedPanel ?? view?.pressedPanel],
  ]);
  return createCflUiInquiryForm(frame.form, opts);
}

function createStandaloneSubsAdapter(frame, surface) {
  const view = frame?.vmView ?? null;
  const opts = withDefinedEntries({ surface }, [
    ['phase', view?.phase ?? view?.stage],
    ['title', view?.title ?? view?.text],
    ['questions', view?.questions ?? view?.clueTexts ?? view?.clues],
    ['selectedIdx', view?.selectedIdx ?? view?.selected],
    ['timerSec', view?.timerSec],
    ['filmSetNo', view?.filmSetNo],
    ['titleAlpha', view?.titleAlpha],
    ['pressedPanel', frame?.pressedPanel ?? view?.pressedPanel],
  ]);
  return createCflUiSubsForm(frame.form, opts);
}

function createStandaloneInsightAdapter(frame, surface) {
  const view = frame?.vmView ?? null;
  const hasSideArrays = Array.isArray(view?.left) || Array.isArray(view?.right);
  const sideClues = hasSideArrays ? { left: view?.left ?? [], right: view?.right ?? [] } : undefined;
  const opts = withDefinedEntries({ surface }, [
    ['phase', view?.phase ?? view?.stage],
    ['prompt', view?.prompt ?? view?.text ?? view?.startText],
    ['clues', view?.clues ?? sideClues],
    ['selectedLeft', view?.selectedLeft ?? view?.leftCursor],
    ['selectedRight', view?.selectedRight ?? view?.rightCursor],
    ['candles', view?.candles],
    ['intuitionCount', view?.intuitionCount ?? view?.intu],
    ['confirmText', view?.confirmText],
    ['verdict', view?.verdict ?? view?.correct],
    ['pressedPanel', frame?.pressedPanel ?? view?.pressedPanel],
  ]);
  return createCflUiInsightForm(frame.form, opts);
}

function routeNodesFromFrame(frame) {
  if (Array.isArray(frame?.nodeRows) && frame.nodeRows.length > 0) return frame.nodeRows;
  return (Array.isArray(frame?.buttons) ? frame.buttons : []).filter((b) => b?.kind === 'route-node');
}

const STANDALONE_ROUTE_FIELD_MAP = Object.freeze([
  ['scrollX', 'scrollX'],
  ['scrollMax', 'maxScroll'],
  ['scrollAlpha', 'scrollAlpha'],
  ['dragging', 'dragging'],
  ['routeViewport', 'viewport'],
  ['focusIdx', 'focusNodeIndex'],
  ['hoveredPanel', 'hoveredPanel'],
  ['tapBurst', 'tapBurst'],
  ['currencies', 'currencies'],
  ['keyCount', 'keyCount'],
  ['extraCount', 'extraCount'],
  ['collectionCount', 'collectionCount'],
  ['bgFadeAlpha', 'bgFadeAlpha'],
  ['fadeOutAlpha', 'fadeOutAlpha'],
]);

function createStandaloneRouteMapAdapter(frame, surface) {
  const rs = frame?.routeState ?? {};
  const nodes = routeNodesFromFrame(frame);
  const opts = { surface, pressedPanel: frame?.pressedPanel ?? null };
  if (nodes.length > 0) opts.nodes = nodes;
  for (const [frameKey, stateKey] of STANDALONE_ROUTE_FIELD_MAP) {
    const value = frame?.[frameKey] !== undefined ? frame[frameKey] : rs[stateKey];
    if (value !== undefined) opts[frameKey] = value;
  }
  if (opts.collectionCount === undefined && frame?.unreadCount !== undefined) {
    opts.collectionCount = frame.unreadCount;
  }
  return createCflUiRouteMapForm(frame.form, opts);
}

function paintStubRouteFallback(ctx2d, frame, plan, assets) {
  const nodes = routeNodesFromFrame(frame);
  if (!assets) {
    let painted = 0;
    for (const node of nodes) {
      const r = node?.paintRect ?? node?.rect;
      const text = node?.numeral || node?.label || node?.title || '';
      if (!r || !text) continue;
      painted += drawTextCentered(ctx2d, {
        text, x: r.x + Math.round(r.w / 2), y: r.y + Math.round(r.h / 2),
        maxW: Math.max(24, r.w), fontSize: 16, fill: '#ffffff', outline: '#080c14',
      });
    }
    return painted;
  }
  warmStandaloneSets(assets, rop5RouteRequiredSets({ nodes }));
  for (const [setNo, imgNo] of ROP5_ROUTE_BITMAP_IMAGES) warmStandaloneImage(assets, setNo, imgNo);
  let painted = paintSprites(ctx2d, frame, plan, assets);
  const ops = [];
  for (const node of nodes) {
    const r = node?.paintRect ?? node?.rect;
    if (!r) continue;
    const cx = r.x + Math.round(r.w / 2);
    const cy = r.y + Math.round(r.h / 2);
    if (node.nodeKind === 0) {
      ops.push(standaloneSpriteOp(463, Math.max(0, node.partIdx ?? 0), cx, cy, 'route-part'));
      continue;
    }
    ops.push(standaloneSpriteOp(463, 23, cx, cy, 'route-node'));
    if (node.playable !== false) {
      ops.push(standaloneSpriteOp(node.faceSet ?? 471, node.faceIdx ?? 0, cx, cy, 'route-face'));
    }
  }
  painted += paintStandaloneSceneOps(ctx2d, ops, plan, assets);
  return painted;
}

const STANDALONE_ADAPTERS = Object.freeze({
  route: createStandaloneRouteMapAdapter,
  options: createStandaloneOptionsAdapter,
  gameMenu: createStandaloneGameMenuAdapter,
  menu: createStandaloneSystemMenuAdapter,
  worldmap: createStandaloneWorldMapAdapter,
  inquiry: createStandaloneInquiryAdapter,
  subs: createStandaloneSubsAdapter,
  insight: createStandaloneInsightAdapter,
});

const STANDALONE_NATIVE_SCREENS = Object.freeze(new Set(Object.keys(STANDALONE_ADAPTERS)));

function warmStandaloneImages(screen, assets, frame = null) {
  if (screen === 'route') {
    warmStandaloneSets(assets, rop5RouteRequiredSets({ nodes: routeNodesFromFrame(frame) }));
    for (const [setNo, imgNo] of ROP5_ROUTE_BITMAP_IMAGES) warmStandaloneImage(assets, setNo, imgNo);
    return;
  }
  if (typeof assets?.requestImage !== 'function') return;
  if (screen === 'worldmap') {
    for (let imgNo = 0; imgNo < 10; imgNo += 1) assets.requestImage(465, imgNo);
    return;
  }
  if (screen === 'inquiry') {
    assets.requestImage(658, 0);
    assets.requestImage(1183, 9);
    assets.requestImage(1183, 10);
  }
}

const STANDALONE_MIN_REG_COUNT = Object.freeze({
  route: 110,
  options: 100,
  gameMenu: 58,
  menu: 50,
  worldmap: 15,
  inquiry: 80,
  subs: 30,
  insight: 60,
});

function hasRealFormRegs(form, screen) {
  const minRegs = STANDALONE_MIN_REG_COUNT[screen];
  if (!Number.isInteger(minRegs)) return false;
  return Array.isArray(form?.children) && Array.isArray(form?.regOrder) && form.regOrder.length >= minRegs;
}

function paintStandaloneScreenFrame(ctx2d, frame, plan, assets) {
  const createAdapter = STANDALONE_ADAPTERS[frame.screen];
  if (hasRealFormRegs(frame?.form, frame.screen) && createAdapter) {
    const scrim = !assets && frame.screen === 'options' ? paintScrim(ctx2d, frame, plan) : 0;
    if (assets) warmStandaloneImages(frame.screen, assets, frame);
    const adapter = createAdapter(frame, standaloneSurfaceOf(plan));
    return scrim + drawStandaloneCflUi(ctx2d, adapter, assets);
  }
  if (frame.screen === 'route') return paintStubRouteFallback(ctx2d, frame, plan, assets);
  if (frame.screen === 'options') return paintStubOptionsFallback(ctx2d, frame, plan, assets);
  if (frame.screen === 'gameMenu') return paintStubGameMenuFallback(ctx2d, frame, plan, assets);
  return paintStandaloneHeadlessFallback(ctx2d, frame, plan, assets);
}

function paintViaCflUiBridge(ctx2d, frame, plan, assets) {
  if (!assets || typeof plan?.cflUiBridge?.paintRouterFrame !== 'function') return -1;
  return plan.cflUiBridge.paintRouterFrame(ctx2d, frame, assets);
}

function paintBridgedOrFallback(ctx2d, frame, plan, assets, fallback) {
  const bridged = paintViaCflUiBridge(ctx2d, frame, plan, assets);
  return bridged >= 0 ? bridged : fallback(ctx2d, frame, plan, assets);
}

const EXTRA_FORM_IDS = Object.freeze(new Set([48, 49, 50, 51, 52]));
const COLLECTION_FORM_IDS = Object.freeze(new Set([12, 15, 55, 56, 57, 58]));

function bridgeOwnsCollectionScope(frame, cflUiBridge, assets) {
  return Boolean(
    frame?.screen === 'collection'
    && !frame.offline
    && !frame.info
    && !frame.modal
    && assets
    && typeof cflUiBridge?.paintRouterFrame === 'function',
  );
}

const STANDALONE_FORM_MIN_REGS = Object.freeze({
  8: 40,
  12: 18,
  15: 25,
  28: 18,
  29: 18,
  48: 70,
  49: 60,
  50: 60,
  51: 80,
  52: 80,
  55: 24,
  56: 65,
  57: 55,
  58: 70,
  59: 75,
});

const EXTRA_WARM_SETS_BY_FORM = Object.freeze({
  48: Object.freeze([22, 30, 32, 263, 465, 470, 507]),
  49: Object.freeze([22, 23, 263, 466, 470, 507]),
  50: Object.freeze([22, 23, 263, 467, 470, 507]),
  51: Object.freeze([22, 23, 263, 469, 470, 507, 508, 929]),
  52: Object.freeze([22, 23, 263, 468, 470, 507, 509]),
});

const EXTRA_CATEGORY_KEY_MAP = Object.freeze({
  ending: 0, achievement: 1, artwork: 2, soundtrack: 3, sound: 3,
});

const COLLECTION_TAB_NAMES = Object.freeze(['character', 'case', 'location', 'misc']);
const COLLECTION_CAT_MAP = Object.freeze({ character: 0, case: 1, other: 1, location: 2, misc: 3 });

function hasRealBinaryForm(form, formId) {
  const minRegs = STANDALONE_FORM_MIN_REGS[formId];
  if (!Number.isInteger(minRegs)) return false;
  return Array.isArray(form?.children) && Array.isArray(form?.regOrder) && form.regOrder.length >= minRegs;
}

function standaloneExtraFormOf(frame, formId) {
  if (frame?.extraForms?.[formId]) return frame.extraForms[formId];
  return frame?.formId === formId ? (frame.form ?? null) : null;
}

function warmStandaloneSets(assets, sets) {
  if (typeof assets?.requestSet !== 'function') return;
  for (const setNo of sets) {
    try { assets.requestSet(setNo); } catch { /* expected: partial mock mount skips */ }
  }
}

function warmStandaloneImage(assets, setNo, imgNo) {
  if (typeof assets?.requestImage !== 'function') return;
  if (!Number.isInteger(setNo) || setNo < 0 || !Number.isInteger(imgNo) || imgNo < 0) return;
  try { assets.requestImage(setNo, imgNo); } catch { /* expected: partial mock mount skips */ }
}

function standalonePlainText(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return standalonePlainText(value.text ?? value.label ?? value.title ?? value.name ?? '');
  }
  return '';
}

function standaloneNonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

function standaloneFirstInt(values, fallback = null) {
  for (const value of values) {
    if (Number.isFinite(value)) return Math.trunc(Number(value));
  }
  return fallback;
}

function standaloneSlot0(plan) {
  return rop5FontSlot(0, isRoP5SmallUi(plan?.viewW ?? 960, plan?.viewH ?? 640));
}

function standaloneSpriteOp(setNo, dataIdx, x, y, role, extra = {}) {
  const op = { kind: 'sprite', stage: 'uiForm', role, x, y, sprite: { setNo, dataIdx, cutIdx: 0 } };
  if (extra.panel) op.panel = extra.panel;
  if (extra.clip) op.clip = extra.clip;
  return op;
}

function paintStandaloneSceneOps(ctx2d, ops, plan, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  try {
    return paintRoP5Scene(ctx2d, { ops, viewW: plan.viewW, viewH: plan.viewH }, assets) || 0;
  } catch {
    return 0;
  }
}

function paintStandaloneScrimAlpha(ctx2d, plan, color, alpha) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  const prevAlpha = ctx2d.globalAlpha;
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = color;
    ctx2d.fillRect(0, 0, plan.viewW, plan.viewH);
  } finally {
    ctx2d.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
    if (canSave) ctx2d.restore();
  }
  return 1;
}

function paintStandaloneText(ctx2d, text, rect, font, style = {}) {
  if (!text || typeof ctx2d?.fillText !== 'function') return 0;
  const canStroke = typeof ctx2d.strokeText === 'function';
  return paintRop5TextBlock(ctx2d, {
    text: String(text),
    font,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: style.align ?? 'left',
    valign: style.valign ?? 'top',
    fill: style.fill ?? '#ffffff',
    outline: canStroke ? (style.outline ?? '#000000') : null,
    strokeWidth: canStroke ? (style.strokeWidth ?? 2) : 0,
    wrap: style.wrap !== false,
    clip: style.clip !== false,
  }) > 0 ? 1 : 0;
}

function standalonePopupButton(frame, aliases) {
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.find((btn) => aliases.some(
    (alias) => String(btn?.panel ?? '').toLowerCase() === alias.toLowerCase(),
  )) ?? null;
}

function standaloneDialogButtons(frame) {
  return (Array.isArray(frame?.buttons) ? frame.buttons : []).filter((btn) => (
    btn && btn.kind !== 'card' && btn.panel !== 'pnlCard' && !/close|cancel/i.test(String(btn.panel ?? ''))
  ));
}

function standalonePopupMode(frame, formId, popupType) {
  if (frame?.mode === 'notice' || frame?.mode === 'yesno' || frame?.mode === 'ok') return frame.mode;
  if (formId === 59) {
    if (frame?.offline === true || frame?.onlyText === true) return 'ok';
    const dialogs = standaloneDialogButtons(frame);
    return (popupType === 2 || frame?.popupSubType === 2 || dialogs.length >= 2) ? 'yesno' : 'ok';
  }
  if (popupType !== null && ROP5_POPUP_YES_NO_TYPES.has(popupType)) return 'yesno';
  if (popupType !== null && ROP5_POPUP_ALL_TOUCH_TYPES.has(popupType)) return 'notice';
  const hasYesNo = standalonePopupButton(frame, ['LeftButton', 'RightButton', 'YesBtn', 'NoBtn']) !== null;
  if (hasYesNo) return 'yesno';
  return frame?.onlyText === true ? 'ok' : 'notice';
}

function standalonePopupLabels(frame, formId, mode) {
  const is59Ok = formId === 59 && mode === 'ok';
  const leftAliases = is59Ok
    ? ['pnlTouch_OkBtn', 'OkBtn', 'ConfirmBtn', 'CenterBtn', 'pnlTouch_LeftBtn', 'LeftButton']
    : ['LeftButton', 'LeftBtn', 'YesBtn', 'pnlTouch_LeftBtn', 'OkBtn', 'ConfirmBtn'];
  const leftBtn = standalonePopupButton(frame, leftAliases);
  const rightBtn = standalonePopupButton(frame, ['RightButton', 'RightBtn', 'NoBtn', 'pnlTouch_RightBtn']);
  const yesFallback = is59Ok ? '확인' : '예';
  return {
    yesLabel: typeof leftBtn?.label === 'string' && leftBtn.label ? leftBtn.label : yesFallback,
    noLabel: typeof rightBtn?.label === 'string' && rightBtn.label ? rightBtn.label : '아니오',
  };
}

function standalonePopupBody(frame, formId) {
  const raw = formId === 59
    ? (standalonePlainText(frame?.body) || standalonePlainText(frame?.popupText)
      || standalonePlainText(frame?.text) || standalonePlainText(frame?.message)
      || standalonePlainText(frame?.notice) || standalonePlainText(frame?.modalTitle)
      || standalonePlainText(frame?.title))
    : (standalonePlainText(frame?.body) || standalonePlainText(frame?.popupText)
      || standalonePlainText(frame?.message) || standalonePlainText(frame?.text)
      || standalonePlainText(frame?.modalTitle) || standalonePlainText(frame?.title));
  return formId === 8 ? raw.replace(/\x07\d?/g, '').replace(/\x0b/g, '') : raw;
}

function standalonePopupIntuition(frame) {
  const raw = standaloneFirstInt([
    frame?.intuitionCount, frame?.vmView?.intuition, frame?.vmView?.intuNum,
    frame?.intuition, frame?.intuNum,
  ], null);
  return raw === null ? null : Math.max(0, raw);
}

function paintHeadlessForm59CloseLabel(ctx2d, frame, formId, assets) {
  if (assets || formId !== 59 || frame?.onlyText === true || frame?.offline === true) return 0;
  const closeBtn = standalonePopupButton(frame, ['pnlTouch_CloseBtn', 'CloseBtn', 'CancelBtn', 'close']);
  if (!closeBtn) return 0;
  const label = typeof closeBtn.label === 'string' && closeBtn.label ? closeBtn.label : '닫기';
  return paintStandaloneText(ctx2d, label, { x: 634, y: 120, w: 67, h: 67 }, ROP5_FONT_SLOTS.slot1, {
    align: 'center', valign: 'middle', wrap: false, fill: '#ffffff', outline: '#000000',
  });
}

function paintRealStandalonePopup(ctx2d, form, formId, frame, plan, assets) {
  const popupType = standaloneFirstInt([frame?.popupType, frame?.commonType], null);
  const mode = standalonePopupMode(frame, formId, popupType);
  const bodyText = standalonePopupBody(frame, formId);
  const { yesLabel, noLabel } = standalonePopupLabels(frame, formId, mode);
  const intuitionCount = formId === 8 ? standalonePopupIntuition(frame) : null;
  if (assets) {
    warmStandaloneSets(assets, formId === 59 ? [906] : [27, 918]);
    if (intuitionCount !== null && intuitionCount > 0) {
      warmStandaloneImage(assets, 1183, 9);
      warmStandaloneImage(assets, 1183, 10);
    }
  }
  const adapter = createCflUiPopupForm(form, {
    surface: standaloneSurfaceOf(plan),
    formId,
    mode,
    popupType,
    bodyText,
    yesLabel,
    noLabel,
    intuitionCount,
  });
  return drawStandaloneCflUi(ctx2d, adapter, assets)
    + paintHeadlessForm59CloseLabel(ctx2d, frame, formId, assets);
}

function paintStubCardBox(ctx2d, rect) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = 'rgba(11, 17, 29, 0.86)';
  ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.lineWidth = 2;
    ctx2d.strokeStyle = '#d8c58d';
    ctx2d.strokeRect(rect.x + 1, rect.y + 1, Math.max(1, rect.w - 2), Math.max(1, rect.h - 2));
  }
  return 1;
}

function paintStubForm8Modal(ctx2d, frame, plan, assets) {
  const popupType = standaloneFirstInt([frame?.popupType, frame?.commonType], 0);
  const mode = standalonePopupMode(frame, 8, popupType);
  const band = { x: -159, y: 152, w: 1280, h: 276 };
  let painted = paintStandaloneScrimAlpha(ctx2d, plan, '#000000', 204 / 255);
  const ops = [standaloneSpriteOp(27, 3, band.x, band.y, 'modal-card')];
  if (mode === 'yesno') {
    ops.push(standaloneSpriteOp(27, 9, 190, 408, 'form-card', { panel: 'LeftButton' }));
    ops.push(standaloneSpriteOp(27, 13, 530, 408, 'form-card', { panel: 'RightButton' }));
  }
  const spritePainted = paintStandaloneSceneOps(ctx2d, ops, plan, assets);
  painted += spritePainted;
  if (spritePainted === 0) painted += paintStubCardBox(ctx2d, band);
  const slot0 = standaloneSlot0(plan);
  const orange = popupType !== 0;
  painted += paintStandaloneText(ctx2d, standalonePopupBody(frame, 8), { x: 125, y: 297, w: 712, h: 50 }, slot0, {
    align: 'center', valign: 'middle', fill: orange ? '#ff7800' : '#ffffff', outline: orange ? '#080908' : '#501b1a',
  });
  if (mode === 'yesno') {
    const { yesLabel, noLabel } = standalonePopupLabels(frame, 8, mode);
    painted += paintStandaloneText(ctx2d, yesLabel, { x: 229, y: 417, w: 190, h: 50 }, slot0, {
      align: 'center', valign: 'middle', wrap: false, outline: '#b96e35',
    });
    painted += paintStandaloneText(ctx2d, noLabel, { x: 569, y: 417, w: 190, h: 50 }, slot0, {
      align: 'center', valign: 'middle', wrap: false, outline: '#8a3929',
    });
  }
  return painted;
}

function paintStubForm59Modal(ctx2d, frame, plan, assets, opts = {}) {
  const onlyText = opts.onlyText === true || frame?.onlyText === true || frame?.offline === true;
  const popupType = standaloneFirstInt([frame?.popupType, frame?.commonType], null);
  const mode = onlyText ? 'ok' : standalonePopupMode(frame, 59, popupType);
  if (assets) warmStandaloneSets(assets, [906]);
  let painted = paintStandaloneScrimAlpha(ctx2d, plan, '#000000', 204 / 255);
  const ops = [standaloneSpriteOp(906, 0, 251, 116, 'modal-card', { clip: { x: 251, y: 116, w: 457, h: 391 } })];
  if (!onlyText) ops.push(standaloneSpriteOp(906, 7, 634, 120, 'form-cancel', { panel: 'pnlTouch_CloseBtn' }));
  if (mode === 'yesno') {
    ops.push(standaloneSpriteOp(906, 3, 304, 395, 'form-card', { panel: 'pnlTouch_LeftBtn' }));
    ops.push(standaloneSpriteOp(906, 3, 506, 395, 'form-card', { panel: 'pnlTouch_RightBtn' }));
  } else {
    ops.push(standaloneSpriteOp(906, 3, 403, 395, 'form-card', { panel: 'pnlTouch_OkBtn' }));
  }
  const spritePainted = paintStandaloneSceneOps(ctx2d, ops, plan, assets);
  painted += spritePainted;
  if (spritePainted === 0) painted += paintStubCardBox(ctx2d, { x: 251, y: 116, w: 423, h: 365 });
  const noticeRect = onlyText ? { x: 255, y: 205, w: 450, h: 152 } : { x: 315, y: 161, w: 328, h: 214 };
  painted += paintStandaloneText(ctx2d, standalonePopupBody(frame, 59), noticeRect, ROP5_FONT_SLOTS.slot1, {
    align: 'center', valign: 'middle', fill: '#ffffff', outline: '#000000',
  });
  const { yesLabel, noLabel } = standalonePopupLabels(frame, 59, mode);
  if (mode === 'yesno') {
    painted += paintStandaloneText(ctx2d, yesLabel, { x: 321, y: 410, w: 113, h: 40 }, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: false, fill: '#ffd598', outline: '#3d560e',
    });
    painted += paintStandaloneText(ctx2d, noLabel, { x: 523, y: 410, w: 113, h: 40 }, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: false, fill: '#ffd598', outline: '#3d560e',
    });
  } else {
    painted += paintStandaloneText(ctx2d, yesLabel, { x: 420, y: 410, w: 113, h: 40 }, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: false, fill: '#98d5ff', outline: '#0e563d',
    });
  }
  return painted + paintHeadlessForm59CloseLabel(ctx2d, frame, 59, assets);
}

function paintStandaloneOfflineModal(ctx2d, frame, plan, assets) {
  const modalFrame = { ...frame, formId: 59, modal: true, popupType: 0, onlyText: true };
  const form59 = standaloneExtraFormOf(frame, 59);
  if (hasRealBinaryForm(form59, 59)) {
    return paintRealStandalonePopup(ctx2d, form59, 59, modalFrame, plan, assets);
  }
  return paintStubForm59Modal(ctx2d, modalFrame, plan, assets, { onlyText: true });
}

function paintStandaloneModalPopup(ctx2d, frame, plan, assets) {
  const isForm8 = frame?.formId === 8 || frame?.screen === 'popup';
  const formId = isForm8 ? 8 : 59;
  const form = standaloneExtraFormOf(frame, formId);
  if (hasRealBinaryForm(form, formId)) {
    return paintRealStandalonePopup(ctx2d, form, formId, frame, plan, assets);
  }
  if (isForm8) return paintStubForm8Modal(ctx2d, frame, plan, assets);
  return paintStubForm59Modal(ctx2d, frame, plan, assets, {
    onlyText: frame?.onlyText === true || frame?.offline === true,
  });
}

function standaloneInfoImageRef(info, frame) {
  const nested = info?.img && typeof info.img === 'object' ? info.img : null;
  const setNo = standaloneFirstInt([info?.imgSet, info?.imgSetNo, nested?.set, nested?.setNo, frame?.imgSet], null);
  if (setNo === null || setNo < 0) return null;
  const imgNo = standaloneFirstInt([info?.imgNo, info?.imgIndex, nested?.frame, nested?.imgNo, frame?.imgNo], 0);
  return { setNo, imgNo: Math.max(0, imgNo ?? 0) };
}

function paintStubInfoIcon(ctx2d, assets, imgRef, iconRect) {
  if (!imgRef || typeof assets?.imageAt !== 'function' || typeof ctx2d?.drawImage !== 'function') return 0;
  let entry = null;
  try { entry = assets.imageAt(imgRef.setNo, imgRef.imgNo); } catch { return 0; }
  const drawable = entry?.drawable ?? entry;
  if (!drawable) return 0;
  const w = Number(entry?.w ?? drawable.w ?? drawable.width ?? 0);
  const h = Number(entry?.h ?? drawable.h ?? drawable.height ?? 0);
  if (!(w > 0) || !(h > 0)) return 0;
  const dx = iconRect.x + Math.round((iconRect.w - w) / 2);
  const dy = iconRect.y + Math.round((iconRect.h - h) / 2);
  ctx2d.drawImage(drawable, dx, dy, w, h);
  return 1;
}

function paintStubInfoPopup(ctx2d, frame, plan, assets, isForm29, info, imgRef) {
  const setNo = isForm29 ? 86 : 85;
  let painted = assets ? 0 : paintStandaloneScrimAlpha(ctx2d, plan, 'rgba(3, 6, 12, 0.7)', 1);
  const defaultOps = [
    standaloneSpriteOp(setNo, 3, 0, isForm29 ? 169 : 145, 'modal-card'),
    standaloneSpriteOp(setNo, 0, 0, isForm29 ? 177 : 147, 'modal-banner'),
    standaloneSpriteOp(setNo, 6, isForm29 ? 90 : 116, isForm29 ? 196 : 188, 'modal-item-frame'),
    standaloneSpriteOp(1022, 0, 844, 583, 'form-skip'),
  ];
  const ops = Array.isArray(frame?.spriteOps) && frame.spriteOps.length > 0 ? frame.spriteOps : defaultOps;
  const spritePainted = paintStandaloneSceneOps(ctx2d, ops, plan, assets);
  painted += spritePainted;
  if (spritePainted === 0) {
    painted += paintStubCardBox(ctx2d, { x: 72, y: 64, w: Math.max(0, plan.viewW - 144), h: Math.max(0, plan.viewH - 128) });
  }
  const iconRect = isForm29 ? { x: 113, y: 217, w: 110, h: 110 } : { x: 151, y: 217, w: 120, h: 120 };
  painted += paintStubInfoIcon(ctx2d, assets, imgRef, iconRect);
  const titleRect = isForm29 ? { x: 240, y: 220, w: 600, h: 55 } : { x: 310, y: 225, w: 530, h: 55 };
  const descRect = isForm29 ? { x: 240, y: 263, w: 600, h: 55 } : { x: 310, y: 267, w: 530, h: 55 };
  const title = standalonePlainText(info?.title) || standalonePlainText(info?.name) || standalonePlainText(frame?.title);
  const desc = standalonePlainText(info?.text) || standalonePlainText(info?.desc) || standalonePlainText(frame?.body);
  const slot0 = standaloneSlot0(plan);
  painted += paintStandaloneText(ctx2d, title, titleRect, slot0, { fill: '#ffffff', outline: '#000000' });
  painted += paintStandaloneText(ctx2d, desc, descRect, slot0, { fill: '#ffffff', outline: '#000000', clip: false });
  return painted;
}

function paintStandaloneInfoPopup(ctx2d, frame, plan, assets) {
  const isForm29 = frame?.formId === 29 || frame?.screen === 'popupInfo' || frame?.screen === 'popupChar';
  const formId = isForm29 ? 29 : 28;
  const info = frame?.info && typeof frame.info === 'object' ? frame.info : {};
  const imgRef = standaloneInfoImageRef(info, frame);
  if (assets) {
    warmStandaloneSets(assets, [85, 86, 1022]);
    if (imgRef) warmStandaloneImage(assets, imgRef.setNo, imgRef.imgNo);
  }
  const form = standaloneExtraFormOf(frame, formId);
  if (hasRealBinaryForm(form, formId)) {
    const adapter = createCflUiItemInfoPopupForm(form, {
      surface: standaloneSurfaceOf(plan),
      formId,
      phase: frame?.phase ?? 'idle',
      title: standalonePlainText(info.title) || standalonePlainText(info.name) || standalonePlainText(frame?.title),
      desc: standalonePlainText(info.text) || standalonePlainText(info.desc) || standalonePlainText(frame?.body),
      info,
      skipPressed: typeof frame?.pressedPanel === 'string' && /skip/i.test(frame.pressedPanel),
    });
    return drawStandaloneCflUi(ctx2d, adapter, assets);
  }
  return paintStubInfoPopup(ctx2d, frame, plan, assets, isForm29, info, imgRef);
}

function extraCategoryFromVal(value) {
  if (Number.isInteger(value)) {
    if (value >= 49 && value <= 52) return value - 49;
    if (value >= 0 && value <= 3) return value;
    return null;
  }
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXTRA_CATEGORY_KEY_MAP, key)) return EXTRA_CATEGORY_KEY_MAP[key];
  return /^\d+$/.test(key) ? extraCategoryFromVal(Number(key)) : null;
}

function resolveStandaloneExtraFormId(frame) {
  const view = frame?.extraView ?? frame?.vmView ?? null;
  const sub = frame?.subScreen ?? frame?.extraSubScreen ?? frame?.subFormId ?? view?.subScreen;
  const subCat = extraCategoryFromVal(sub);
  if (subCat !== null) return 49 + subCat;
  if (sub === 'hub' || sub === 48) return 48;
  const explicitCat = extraCategoryFromVal(frame?.extraCategory ?? view?.menu);
  if (explicitCat !== null) return 49 + explicitCat;
  if (Number.isInteger(view?.formId) && EXTRA_FORM_IDS.has(view.formId)) return view.formId;
  if (view?.hub === true || view?.menu === 'hub') return 48;
  const activeCat = extraCategoryFromVal(view?.activeCategory ?? frame?.activeCategory ?? frame?.formId);
  if (activeCat !== null) return 49 + activeCat;
  return EXTRA_FORM_IDS.has(frame?.formId) ? frame.formId : 48;
}

function extractExtraCategoryCounts(view, buttons) {
  const cats = [0, 1, 2, 3].map((cat) => {
    const model = Array.isArray(view?.categories) ? (view.categories[cat] ?? null) : null;
    const btn = buttons.find((entry) => entry?.category === cat || (entry?.kind === 'medallion' && entry?.id === cat)) ?? null;
    const unlocked = standaloneNonNegInt(model?.unlocked ?? btn?.unlockedCount ?? 0);
    const total = standaloneNonNegInt(model?.total ?? btn?.totalCount ?? 0);
    const unread = standaloneNonNegInt(model?.unread ?? btn?.unreadCount ?? (btn?.unread === true ? 1 : 0));
    return { pair: [unlocked, total], unread };
  });
  const totalSum = cats.reduce((sum, entry) => sum + entry.pair[1], 0);
  const unlockedSum = cats.reduce((sum, entry) => sum + entry.pair[0], 0);
  return {
    categoryCounts: totalSum > 0 ? cats.map((entry) => entry.pair) : null,
    unreadCounts: cats.map((entry) => entry.unread),
    unlocked: unlockedSum,
    total: totalSum > 0 ? totalSum : 254,
  };
}

function extractStandaloneExtraOpts(frame, formId) {
  const view = frame?.extraView ?? frame?.vmView ?? null;
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  const hub = extractExtraCategoryCounts(view, buttons);
  if (formId === 48) {
    return { formId, unlocked: hub.unlocked, total: hub.total, categoryCounts: hub.categoryCounts, unreadCounts: hub.unreadCounts };
  }
  const catModel = Array.isArray(view?.categories) ? (view.categories[formId - 49] ?? null) : null;
  const items = Array.isArray(catModel?.items) ? catModel.items : (Array.isArray(view?.items) ? view.items : []);
  const unlocked = standaloneFirstInt([catModel?.unlocked, view?.unlocked], items.filter((it) => it && it.unlocked !== false && it.locked !== true).length);
  const total = standaloneFirstInt([catModel?.total, view?.total], items.length);
  return {
    formId,
    items,
    unlocked: Math.max(0, unlocked ?? 0),
    total: Math.max(0, total ?? 0),
    folders: Array.isArray(view?.folders) ? view.folders : (Array.isArray(catModel?.folders) ? catModel.folders : null),
    folderIndex: standaloneNonNegInt(view?.folderIndex ?? view?.folder ?? 0),
    page: standaloneNonNegInt(view?.page ?? 0),
    selectedIndex: standaloneFirstInt([view?.selectedIndex, view?.selected], -1),
    playingIndex: standaloneFirstInt([view?.playingIndex, view?.bgmIndex], -1),
  };
}

function paintStubExtraImageRect(ctx2d, assets, setNo, imgNo, x, y, w, h) {
  if (!assets || typeof assets.imageAt !== 'function' || typeof ctx2d?.drawImage !== 'function') return 0;
  let entry = null;
  try { entry = assets.imageAt(setNo, imgNo); } catch { return 0; }
  const drawable = entry?.drawable ?? entry;
  if (!drawable) return 0;
  ctx2d.drawImage(drawable, x, y, w, h);
  return 1;
}

function paintStubExtraDigits(ctx2d, assets, setNo, imgNo, value, x, y) {
  if (!assets || typeof assets.imageAt !== 'function' || typeof ctx2d?.drawImage !== 'function') return 0;
  let entry = null;
  try { entry = assets.imageAt(setNo, imgNo); } catch { return 0; }
  const drawable = entry?.drawable ?? entry;
  const w = Number(entry?.w ?? drawable?.width ?? 0);
  const h = Number(entry?.h ?? drawable?.height ?? 0);
  if (!drawable || !(w > 0) || !(h > 0)) return 0;
  const glyphW = Math.max(1, Math.round(w / 10));
  const digits = String(standaloneNonNegInt(value)).padStart(2, '0');
  let painted = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) continue;
    ctx2d.drawImage(drawable, d * glyphW, 0, glyphW, h, x + i * glyphW, y, glyphW, 21);
    painted += 1;
  }
  return painted;
}

function paintStubExtraHub(ctx2d, frame, plan, assets) {
  const view = frame?.extraView ?? frame?.vmView ?? null;
  const hub = extractExtraCategoryCounts(view, Array.isArray(frame?.buttons) ? frame.buttons : []);
  let painted = paintStandaloneSceneOps(ctx2d, [standaloneSpriteOp(470, 0, -159, -79, 'form-background')], plan, assets);
  if (assets) painted += paintStandaloneScrimAlpha(ctx2d, plan, '#00436f', 128 / 255);
  const ops = [
    standaloneSpriteOp(22, 23, 851, 0, 'form-cancel'),
    standaloneSpriteOp(465, 3, 207, 225, 'form-card'),
    standaloneSpriteOp(465, 7, 380, 225, 'form-card'),
    standaloneSpriteOp(465, 11, 557, 225, 'form-card'),
    standaloneSpriteOp(465, 15, 724, 225, 'form-card'),
    standaloneSpriteOp(22, 0, 0, -79, 'form-rail'),
    standaloneSpriteOp(465, 0, 0, 0, 'form-header'),
    standaloneSpriteOp(465, 43, 326, 565, 'form-banner'),
  ];
  painted += paintStandaloneSceneOps(ctx2d, ops, plan, assets);
  if (assets) {
    const counterXs = [252, 422, 596, 763];
    for (let i = 0; i < 4; i += 1) {
      const pair = hub.categoryCounts?.[i] ?? [0, 0];
      painted += paintStubExtraDigits(ctx2d, assets, 507, 13, pair[0], counterXs[i], 411);
      painted += paintStubExtraImageRect(ctx2d, assets, 507, 14, counterXs[i] + 22, 411, 11, 21);
      painted += paintStubExtraDigits(ctx2d, assets, 507, 13, pair[1], counterXs[i] + 33, 411);
    }
  }
  const pct = hub.total > 0 ? Math.floor((hub.unlocked * 100) / hub.total) : 0;
  painted += paintStandaloneText(ctx2d, '엑스트라 달성도', { x: 390, y: 591, w: 341, h: 24 }, ROP5_FONT_SLOTS.slot1, {
    fill: '#0c84c8', align: 'left', valign: 'middle', wrap: false, clip: false,
  });
  painted += paintStandaloneText(ctx2d, `${pct}% (${hub.unlocked}/${hub.total})`, { x: 547, y: 591, w: 341, h: 24 }, ROP5_FONT_SLOTS.slot1, {
    fill: '#84e4f5', align: 'left', valign: 'middle', wrap: false, clip: false,
  });
  return painted;
}

function paintStandaloneExtra(ctx2d, frame, plan, assets) {
  const formId = resolveStandaloneExtraFormId(frame);
  if (assets) {
    warmStandaloneSets(assets, EXTRA_WARM_SETS_BY_FORM[formId] ?? ROP5_EXTRA_REQUIRED_SETS);
    warmStandaloneImage(assets, 507, 13);
    warmStandaloneImage(assets, 507, 14);
  }
  const form = standaloneExtraFormOf(frame, formId);
  if (hasRealBinaryForm(form, formId)) {
    const adapter = createCflUiExtraForm(form, {
      surface: standaloneSurfaceOf(plan),
      ...extractStandaloneExtraOpts(frame, formId),
    });
    return drawStandaloneCflUi(ctx2d, adapter, assets);
  }
  return paintStubExtraHub(ctx2d, frame, plan, assets);
}

function resolveStandaloneCollectionSubFormId(frame) {
  const view = frame?.collectionView ?? null;
  if (view?.detailOpen === true || view?.detail === true || view?.tab === 'detail' || frame?.formId === 15) return 15;
  return collectionSubFormIdOf(frame) ?? 55;
}

function collectionActiveTabOf(view, state) {
  if (typeof view?.tab === 'string' && view.tab in COLLECTION_CAT_MAP) return view.tab;
  return COLLECTION_TAB_NAMES[state?.activeCategory ?? 0] ?? 'intro';
}

function collectionBaseOpts(frame, formId, view, state) {
  const counts = state?.counts ?? null;
  const targetGoals = Array.isArray(view?.targetGoals) ? view.targetGoals : [];
  const hasTargetGoal = typeof view?.hasTargetGoal === 'boolean'
    ? view.hasTargetGoal
    : targetGoals.length > 0;
  return {
    formId,
    unlocked: standaloneNonNegInt(counts?.unlocked ?? 0),
    total: standaloneNonNegInt(counts?.total ?? 544) || 544,
    hasTargetGoal,
    tabCounts: Array.isArray(view?.tabCounts) ? view.tabCounts : [0, 0, 0, 0],
    activeTab: collectionActiveTabOf(view, state),
  };
}

function collectionForm56Opts(base, view, state) {
  return {
    ...base,
    characters: Array.isArray(state?.items?.[0]) ? state.items[0] : [],
    selectedCharIndex: standaloneNonNegInt(view?.selectedCharIndex ?? view?.selected ?? 0),
    charStart: standaloneNonNegInt(view?.charStart ?? 0),
    viewMode: view?.viewMode === '1card' ? '1card' : '2card',
    cardPage: standaloneNonNegInt(view?.page ?? view?.cardPage ?? 0),
  };
}

function collectionForm57Opts(base, view, state) {
  const cat = COLLECTION_CAT_MAP[base.activeTab] ?? 1;
  return {
    ...base,
    rows: Array.isArray(state?.items?.[cat]) ? state.items[cat] : [],
    folders: Array.isArray(view?.folders) ? view.folders : [],
    folderIndex: standaloneNonNegInt(view?.folderIndex ?? 0),
    folderStart: standaloneNonNegInt(view?.folderStart ?? 0),
    listPage: standaloneNonNegInt(view?.listPage ?? view?.page ?? 0),
  };
}

function extractStandaloneCollectionOpts(frame, formId) {
  const view = frame?.collectionView ?? frame?.vmView ?? null;
  const state = view?.state ?? frame?.collectionState ?? null;
  const base = collectionBaseOpts(frame, formId, view, state);
  if (formId === 56) return collectionForm56Opts(base, view, state);
  if (formId === 57) return collectionForm57Opts(base, view, state);
  if (formId === 15) {
    return {
      ...base,
      title: standalonePlainText(view?.title ?? frame?.title),
      bodyText: standalonePlainText(view?.bodyText ?? view?.body ?? frame?.body),
    };
  }
  return base;
}

function paintStubCollection(ctx2d, frame, plan, assets) {
  let painted = 0;
  if (typeof ctx2d?.fillRect === 'function') {
    ctx2d.fillStyle = '#0a0d12';
    ctx2d.fillRect(0, 0, plan.viewW, plan.viewH);
    painted += 1;
  }
  if (assets) painted += paintSprites(ctx2d, frame, plan, assets);
  for (const btn of frame?.buttons ?? []) {
    const r = btn?.rect;
    if (!r || r.w <= 0 || r.h <= 0) continue;
    if (typeof ctx2d?.fillRect === 'function') {
      ctx2d.fillStyle = btn.active ? 'rgba(46, 36, 18, 0.94)' : 'rgba(24, 30, 34, 0.92)';
      ctx2d.fillRect(r.x, r.y, r.w, r.h);
      painted += 1;
    }
    const label = standalonePlainText(btn.title) || standalonePlainText(btn.label);
    painted += paintStandaloneText(ctx2d, label, r, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', fill: btn.active ? '#f4d898' : '#e8edf4', outline: '#080c14',
    });
  }
  return painted;
}

function paintStandaloneCollection(ctx2d, frame, plan, assets, scope) {
  if (assets) {
    warmStandaloneSets(assets, ROP5_COLLECTION_REQUIRED_SETS);
    warmStandaloneSets(assets, [32]);
  }
  const subFormId = resolveStandaloneCollectionSubFormId(frame);
  const subForm = standaloneExtraFormOf(frame, subFormId);
  const railForm = standaloneExtraFormOf(frame, 58);
  if (!hasRealBinaryForm(subForm, subFormId)) {
    return paintStubCollection(ctx2d, frame, plan, assets);
  }
  const surface = standaloneSurfaceOf(plan);
  const subAdapter = createCflUiCollectionForm(subForm, {
    surface, ...extractStandaloneCollectionOpts(frame, subFormId),
  });
  let painted = drawStandaloneCflUi(ctx2d, subAdapter, assets);
  if (subFormId !== 15 && hasRealBinaryForm(railForm, 58)) {
    scope?.(58);
    const railAdapter = createCflUiCollectionForm(railForm, {
      surface, ...extractStandaloneCollectionOpts(frame, 58),
    });
    painted += drawStandaloneCflUi(ctx2d, railAdapter, assets);
  }
  return painted;
}

function paintCollectionScreenFrame(ctx2d, frame, plan, assets) {
  // Attribute the sub-form pane (55/56/57) before the painter draws;
  // bridged frames emit their native scope order (12 -> 55/56/57 -> 58 or 15).
  const scope = typeof frame?.onFormScope === 'function' ? frame.onFormScope : plan?.onFormScope;
  const subFormId = collectionSubFormIdOf(frame);
  const tryBridge = COLLECTION_FORM_IDS.has(subFormId) || COLLECTION_FORM_IDS.has(frame?.formId);
  if (tryBridge) {
    const bridged = paintViaCflUiBridge(ctx2d, frame, plan, assets);
    if (bridged >= 0) return bridged;
  }
  if (typeof scope === 'function') {
    if (bridgeOwnsCollectionScope(frame, plan?.cflUiBridge, assets) && frame?.formId) scope(frame.formId);
    if (subFormId && subFormId !== frame?.formId) scope(subFormId);
  }
  return paintStandaloneCollection(ctx2d, frame, plan, assets, scope);
}

function paintExtraScreenFrame(ctx2d, frame, plan, assets) {
  if (!frame.offline && EXTRA_FORM_IDS.has(frame.formId)) {
    const bridged = paintViaCflUiBridge(ctx2d, frame, plan, assets);
    if (bridged >= 0) return bridged;
  }
  return paintStandaloneExtra(ctx2d, frame, plan, assets);
}

/** @returns {number} painted count, or -1 when the screen has no native page painter. */
function paintNativeScreenFrame(ctx2d, frame, plan, assets) {
  if (frame.screen === 'collection') return paintCollectionScreenFrame(ctx2d, frame, plan, assets);
  if (frame.screen === 'extra' && !frame.offline) return paintExtraScreenFrame(ctx2d, frame, plan, assets);
  if (STANDALONE_NATIVE_SCREENS.has(frame.screen)) {
    return paintBridgedOrFallback(ctx2d, frame, plan, assets, paintStandaloneScreenFrame);
  }
  return -1;
}

/** Paint frame clone carrying the scope lane (and modal-underlay flags). */
function routerScopeFrameOf(frame, onFormScope, underModal) {
  if (!onFormScope && !underModal) return frame;
  return {
    ...frame,
    ...(onFormScope ? { onFormScope } : {}),
    ...(underModal ? { underModal: true } : {}),
  };
}

function paintRouterFrameBody(args) {
  const { ctx2d, frame, plan, assets, onFormScope, underModal } = args;
  if (frame.info) return paintBridgedOrFallback(ctx2d, frame, plan, assets, paintStandaloneInfoPopup);
  if (frame.offline === true && Boolean(assets)) {
    onFormScope?.(59);
    return paintStandaloneOfflineModal(ctx2d, frame, plan, assets);
  }
  if (frame.modal && !underModal) {
    const bridged = paintViaCflUiBridge(ctx2d, frame, plan, assets);
    return bridged >= 0 ? bridged : paintStandaloneModalPopup(ctx2d, frame, plan, assets);
  }
  const nativePainted = paintNativeScreenFrame(ctx2d, frame, plan, assets);
  if (nativePainted >= 0) return nativePainted;
  let painted = paintScrim(ctx2d, frame, plan);
  const spritePainted = paintSprites(ctx2d, frame, plan, assets);
  painted += spritePainted;
  const nativeMounted = Boolean(assets) && frame.nativeFormMounted === true;
  if (!nativeMounted && !ROP5_NATIVE_HEADER_SCREENS.has(frame.screen)) {
    painted += paintFrameHeader(ctx2d, frame, plan);
  }
  if (frame.offline) {
    return painted + paintOfflineFrame(ctx2d, frame, {
      drawCard: !(nativeMounted || spritePainted > 0),
    });
  }
  if (frame.body) {
    painted += paintBodyBlock(ctx2d, frame.body, {
      x: 40, y: 78, w: plan.viewW - 80,
    }, { lineHeight: 26, maxLines: 10 });
  }
  if (frame.optionRows) painted += paintOptionRows(ctx2d, frame);
  return painted + paintFrameButtons(ctx2d, frame.buttons, frame);
}

export function paintRoP5RouterStack(ctx2d, router, assets, opts = {}) {
  const resolvedAssets = resolveRouterAssets(assets, opts);
  const plan = buildRop5FormPaintPlan(router, { ...opts, assets: opts.assets ?? resolvedAssets });
  if (plan.frames.length === 0) return 0;
  // Form-scope lane for trace/recording hosts: called with each frame's
  // native form id immediately before that frame paints (bottom-to-top),
  // and handed down inside the paint frame/plan so sub-painters with
  // their own form splits (Collection 55/56/57 vs the 58 rail) can
  // re-scope before their first op.
  const onFormScope = typeof opts.onFormScope === 'function' ? opts.onFormScope : null;
  const cflUiBridge = opts.cflUiBridge ?? null;
  const planWithScope = onFormScope || cflUiBridge
    ? { ...plan, ...(onFormScope ? { onFormScope } : {}), ...(cflUiBridge ? { cflUiBridge } : {}) }
    : plan;
  let painted = 0;
  for (let i = 0; i < plan.frames.length; i += 1) {
    const frame = plan.frames[i];
    // Native `cflUi::Draw` paints the whole live stack bottom-to-top:
    // a modal frame on top (Form 8 popup, Form 59 confirm, information
    // popup, ...) draws *over* the forms beneath it, which still paint
    // first under their own form scope (Form 31 under the inquiry
    // confirm popup, Form 4 under the save popup). Frames below the
    // modal top carry `underModal` so their painters take their
    // underlay stage (e.g. the inquiry quest button hidden while its
    // confirm popup is up) instead of dispatching as the modal itself.
    const underModal = i < plan.modalTop;
    if (!bridgeOwnsCollectionScope(frame, cflUiBridge, resolvedAssets)) onFormScope?.(frame.formId);
    const paintFrame = routerScopeFrameOf(frame, onFormScope, underModal);
    painted += paintRouterFrameBody({
      ctx2d, frame: paintFrame, plan: planWithScope, assets: resolvedAssets, onFormScope, underModal,
    });
  }
  return painted;
}

const EXTRAPOP_HEADERS = Object.freeze({
  1: '도전과제 달성',
  2: '아트워크 등록',
  3: '사운드트랙 등록',
});

const EXTRAPOP_MEASURE_FALLBACK = (_b, _pos, len) => (len >= 3 ? 16 : 8);

/** ExtraPop text box width (`EXTRAPOP_MEASURE_FALLBACK` 230 px column). */
export const ROP5_EXTRAPOP_TEXT_WIDTH = 230;
const ROP5_EXTRAPOP_STROKE_PAD = 2;

function resolveRoP5PoolStr(tables, sheet, rowIdx, stride, colOff) {
  const s = tables?.sheets?.[sheet];
  if (!s?.rows || rowIdx < 0 || rowIdx >= (s.count ?? 0)) return null;
  const off = rowIdx * stride + colOff;
  if (off + 4 > s.rows.byteLength) return null;
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const poolOff = dv.getUint32(off, true);
  try {
    return getRoP5Text(tables, 'pool', poolOff);
  } catch {
    return null;
  }
}

function measureGlyphWidth(text, measure, enc) {
  const bytes = enc.encode(text);
  let width = 0;
  for (let pos = 0; pos < bytes.length;) {
    const len = (bytes[pos] & 0xe0) === 0xe0 ? 3 : 1;
    width += measure(bytes, pos, Math.min(len, bytes.length - pos)) + 1;
    pos += len;
  }
  return width;
}

function splitTokenToWidth(token, usable, measure, enc) {
  const lines = [];
  let line = '';
  for (const glyph of Array.from(token)) {
    const candidate = line + glyph;
    if (line && measureGlyphWidth(candidate, measure, enc) > usable) {
      lines.push(line);
      line = glyph;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Word-boundary wrap for `ExtraPop` strings with live glyph metrics.
 * Whitespace is the preferred break; a token is split only when the token
 * alone is wider than the box. `strokePad` keeps the outline inside the box.
 */
export function rop5WrapExtraPopLines(
  text,
  maxWidth = ROP5_EXTRAPOP_TEXT_WIDTH,
  measure = EXTRAPOP_MEASURE_FALLBACK,
  strokePad = ROP5_EXTRAPOP_STROKE_PAD,
) {
  const usable = Math.max(16, maxWidth - strokePad * 2);
  const enc = new TextEncoder();
  const lines = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (measureGlyphWidth(word, measure, enc) > usable) {
        if (line) { lines.push(line); line = ''; }
        const chunks = splitTokenToWidth(word, usable, measure, enc);
        lines.push(...chunks.slice(0, -1));
        line = chunks.at(-1) ?? '';
        continue;
      }
      const candidate = line ? `${line} ${word}` : word;
      if (!line || measureGlyphWidth(candidate, measure, enc) <= usable) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function extraPopRowText(drawn, tables) {
  const kind = drawn.kind | 0;
  const idx = drawn.idx | 0;
  const header = resolveRoP5PoolStr(tables, 'SET_39', 0x3b + kind, 4, 0)
    ?? EXTRAPOP_HEADERS[kind]
    ?? '';
  let rowTitle = null;
  let tokenText = null;
  if (kind === 1) {
    const title = drawn.title ?? resolveRoP5PoolStr(tables, 'SET_10', idx, 12, 0);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
    const s10 = tables?.sheets?.SET_10;
    if (s10?.rows && idx >= 0 && idx < (s10.count ?? 0) && idx * 12 + 8 <= s10.rows.byteLength) {
      const dv = new DataView(s10.rows.buffer, s10.rows.byteOffset, s10.rows.byteLength);
      const token = dv.getInt16(idx * 12 + 6, true);
      const unit = resolveRoP5PoolStr(tables, 'SET_39', 0x31, 4, 0) ?? '토큰';
      if (token > 0) tokenText = `+${token}${unit}`;
    }
  } else if (kind === 2 || kind === 3) {
    const sheet = kind === 2 ? 'SET_13' : 'SET_11';
    const title = drawn.title ?? resolveRoP5PoolStr(tables, sheet, idx, 16, 8);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
  }
  return { header, rowTitle, tokenText };
}

function normalizeSurfaceSize(surface) {
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { W, H };
}

function extraPopLineHeight(font) {
  if (Number.isFinite(font?.height) && font.height > 0) return font.height;
  if (Number.isFinite(font?.size) && font.size > 0) return font.size;
  return 20;
}

function paintExtraPopLineBlock(ctx2d, text, x, y, font, style) {
  if (!text) return { painted: 0, height: 0 };
  const lines = wrapRop5TextLines(ctx2d, text, ROP5_EXTRAPOP_TEXT_WIDTH, font);
  const height = Math.max(1, lines.length) * extraPopLineHeight(font);
  const canStroke = typeof ctx2d.strokeText === 'function';
  const painted = paintRop5TextBlock(ctx2d, {
    text,
    font,
    x,
    y,
    w: ROP5_EXTRAPOP_TEXT_WIDTH,
    h: height,
    align: 'left',
    valign: 'top',
    fill: style.fill,
    outline: canStroke ? style.outline : null,
    strokeWidth: canStroke ? 2 : 0,
    wrap: true,
    clip: false,
  });
  return { painted, height };
}

function extraPopSpriteSet(drawn, tables) {
  const direct = drawn?.set ?? drawn?.setNo;
  if (Number.isInteger(direct) && direct >= 0) return direct;
  const sheet = tables?.sheets?.SET_40;
  if (!sheet?.rows || sheet.stride < 2 || (sheet.count ?? 0) <= 59) return 295;
  const offset = 59 * sheet.stride;
  if (offset + 2 > sheet.rows.byteLength) return 295;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const setNo = view.getUint16(offset, true);
  return Number.isInteger(setNo) && setNo >= 0 ? setNo : 295;
}

function paintExtraPopTexts(ctx2d, drawn, tables, view) {
  if ((drawn.state !== 2 && drawn.state !== 3) || typeof ctx2d?.fillText !== 'function') return 0;
  const { header, rowTitle, tokenText } = extraPopRowText(drawn, tables);
  const headerFont = view.smallUi ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  const lineFont = ROP5_FONT_SLOTS.slot1;
  let painted = 0;
  const headerBox = paintExtraPopLineBlock(
    ctx2d, header, 242, view.hh - 40, headerFont, { fill: '#ffffff', outline: '#000000' },
  );
  painted += headerBox.painted;
  const titleY = view.hh - 35 + headerBox.height;
  if (rowTitle) {
    painted += paintExtraPopLineBlock(
      ctx2d, rowTitle, 242, titleY, lineFont, { fill: '#fcff00', outline: '#000000' },
    ).painted;
  }
  if (tokenText) {
    painted += paintExtraPopLineBlock(
      ctx2d, tokenText, 342, titleY + 47, lineFont, { fill: '#fcff00', outline: '#947818' },
    ).painted;
  }
  return painted;
}

/**
 * Paint `extraPop.drawn()` (`DrawExtraPopSpr @0x10b264`, `SET_40[59] = 295`)
 * above the scene/router stack in canonical 960x640 design space.
 */
export function paintRoP5ExtraPop(ctx2d, drawn, assets, opts = {}) {
  if (!ctx2d || !drawn) return 0;
  const { W, H } = normalizeSurfaceSize(opts.surface);
  const hh = H >> 1;
  const tables = opts.tables ?? null;
  let painted = 0;
  if (assets) {
    const sprite = {
      setNo: extraPopSpriteSet(drawn, tables),
      dataIdx: drawn.action ?? drawn.dataIdx ?? 0,
      cutIdx: drawn.cut ?? drawn.cutIdx ?? 0,
    };
    painted += paintRoP5Scene(ctx2d, {
      ops: [{ kind: 'sprite', x: drawn.x ?? 0, y: drawn.y ?? hh, sprite }],
      viewW: W,
      viewH: H,
    }, assets);
  }
  const smallUi = opts.smallUi === true || W < 960 || H < 640;
  return painted + paintExtraPopTexts(ctx2d, drawn, tables, { hh, smallUi });
}

/**
 * Paint `chapter-clear-direction` (`1_463.bin` set `463` data `57`) AFTER
 * `paintRoP5RouterStack` so the badge renders above the `0.92` route scrim.
 */
export function paintRoP5ChapterClearDirection(ctx2d, dirOrFx, assets, opts = {}) {
  if (!ctx2d || !dirOrFx || !assets) return 0;
  const surface = opts.surface ?? { width: 960, height: 640 };
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  const first = Array.isArray(dirOrFx) ? dirOrFx[0] : dirOrFx;
  if (!first) return 0;
  let op = null;
  if (first.kind === 'sprite' && first.sprite) {
    op = { kind: 'sprite', x: first.x ?? (W >> 1), y: first.y ?? (H >> 1), sprite: first.sprite };
  } else if (first.active && Number.isInteger(first.setNo)) {
    op = {
      kind: 'sprite',
      x: first.x ?? (W >> 1),
      y: first.y ?? (H >> 1),
      sprite: { setNo: first.setNo, dataIdx: first.dataIdx ?? 57, cutIdx: first.cutIdx ?? 0 },
    };
  }
  if (!op) return 0;
  return paintRoP5Scene(ctx2d, { ops: [op], viewW: W, viewH: H }, assets);
}
