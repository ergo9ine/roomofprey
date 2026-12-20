// @ts-check
/**
 * Pack 5 (Gray City 1 / 회색도시) sanctioned storage-port save fixtures.
 *
 * Every JSON file in this directory is a plain `{ [storageKey]: stringValue }`
 * map containing ONLY keys genuinely read by `bootPack5({ ports: { storage } })`:
 *   - `roomofprey5.hostprofile` (`roomofprey5.hostprofile/1`)
 *   - `roomofprey5.sfa`         (`roomofprey5.save/1`, 1,702,454 B SfA payload)
 *   - `roomofprey5.dg.<ch>`     (`roomofprey5.save/1`, 153,478 B Dg payload)
 *   - `roomofprey5.pos`         (`roomofprey5.looppos/1`, `rop5PlayDoSave` companion)
 *   - `roomofprey5.agree`       (`roomofprey5.save/1`, agreements version u32)
 *
 * Zero runtime state surgery, zero debug hooks, zero invented keys.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Strict pattern for keys genuinely read by Pack 5's `save.js` / `net.js` / `boot-play-core.js`. */
export const ROP5_SAVE_ALLOWED_KEY_RE = /^roomofprey5\.(?:sfa|agree|hostprofile|pos|(?:dg|b)\.(?:0|[1-9]\d{0,2}))$/;

/**
 * @typedef {'profile' | 'options' | 'native-dg' | 'dosave-dg-pos'} RoP5SaveFixtureKind
 * @typedef {{
 *   name: string,
 *   kind: RoP5SaveFixtureKind,
 *   keys: readonly string[],
 *   summary: string,
 *   scenarios: readonly string[],
 * }} RoP5SaveFixtureEntry
 * @typedef {'fresh' | 'profile-save' | 'native-dg' | 'dosave-dg-pos' | 'viewport-only'} RoP5Reachability
 * @typedef {{
 *   fixture: string | null,
 *   secondaryFixture?: string,
 *   reachability: RoP5Reachability,
 *   note: string,
 * }} RoP5ScenarioSaveSpec
 */

/** @type {readonly RoP5SaveFixtureEntry[]} */
export const ROP5_SAVE_FIXTURE_MANIFEST = Object.freeze([
  Object.freeze({
    name: 'profile_seeded',
    kind: 'profile',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.hostprofile', 'roomofprey5.sfa']),
    summary: 'Extra 8/254 (3%, 2 per category, 4 unread badges) + Collection 173/544 (31%, 48/kind, char0 12/15, 4 unread rail badges) + InitOptionData (vib=1, bg=40, eff=60, voice=100)',
    scenarios: Object.freeze([
      'extra_main_48', 'extra_ending_49', 'extra_achievement_50', 'extra_artwork_51', 'extra_sound_52',
      'event_extra_and_collection_nav', 'event_extra_ending_49_replay',
      'collection_main_55', 'collection_detail_56_1card', 'collection_detail_56_2card',
      'collection_theater_57', 'collection_character_58', 'collection_detail_15',
      'event_collection_detail_15_nav',
    ]),
  }),
  Object.freeze({
    name: 'routemap_keys99plus',
    kind: 'profile',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.hostprofile', 'roomofprey5.sfa']),
    summary: 'RouteMap EP.1 57% (15/26 coll), film=9, token=105, cash=105, watch=109, intuition=109, extra badge=64, collection badge=186 (99+), profileNewRead=[0..7]; no dg.0 so no spurious Continue badge',
    scenarios: Object.freeze(['routemap_hub_keys99plus']),
  }),
  Object.freeze({
    name: 'options_vib_off',
    kind: 'options',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.sfa']),
    summary: 'SfA/0 OptData vib=0, bg=0, eff=0, voice=0 (matches OFF/OFF gameplay + OFF/OFF/OFF sound defaults in native options goldens)',
    scenarios: Object.freeze(['options_menu_default', 'event_options_interactions', 'event_routemap_nav_and_sound']),
  }),
  Object.freeze({
    name: 'checkpoint_ep1_map0_field',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 0 band 2000, switch[1]=1 -> Block 2000->2003 (MapName 25 + SmallGoal 26 + live SLM field), goals=[0,0,0,0] ("공사현장에서 나가라"), passChars=[0,1], items=[1,2]',
    scenarios: Object.freeze([
      'ingame_slm_field_live', 'ingame_banners_25_26_27', 'ingame_menus_popups',
      'event_gamemenu_to_save_popup', 'common_popup_variants',
      'ingame_inven_03', 'event_inven_3_carousel_and_passchar',
    ]),
  }),
  Object.freeze({
    name: 'checkpoint_ep1_map0_cutscene',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 0 band 2000, switch[1]=0 -> Block 2000->2002 (EP.1 Map 0 real opening cutscene: Mono, Talk S Form 2, BackLog Form 9, Soundtrack Banner 27)',
    scenarios: Object.freeze(['ingame_hud_dialogue', 'ingame_talk_s_02', 'ingame_backlog_09']),
  }),
  Object.freeze({
    name: 'checkpoint_map27_minigames',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): retail SLM Map 27 minigame room (band 27000) with 6 working clickable triggers: Dial(ev=20,145,370), Roll(ev=30,342,498), Jigsaw(ev=50,380,223), Montage(ev=60,516,130), LockPick(ev=70,744,207), Scratch(ev=80,726,386). Note: ev=40 (blk 27041) has a broken dev-room literal op243(123456); use checkpoint_keypad_41 for Keypad.',
    scenarios: Object.freeze([
      'ingame_minigames_qte', 'event_lockpick_play_and_sound',
      'minigame_jigsaw_37', 'minigame_scratch_38', 'minigame_montage_39',
      'minigame_roll_41', 'minigame_dial_42',
      'event_minigames_39_to_42_input',
    ]),
  }),
  Object.freeze({
    name: 'checkpoint_keypad_41',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 81 (band 81000, sw[1136]=1, sw[1133]=1) -> Block 81000->81003 live field -> tap sprite uid 3 (264,347) -> Block 81030->81034 (0 waits straight into retail op243("4157") Keypad)',
    scenarios: Object.freeze(['minigame_keypad_40']),
  }),
  Object.freeze({
    name: 'checkpoint_qte_tab',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 0 (band 2000, sw[0]=1) -> Block 2000->2306->2270->2271 (0 dialogue waits straight into op146 RunQTE_Tab)',
    scenarios: Object.freeze(['ingame_qte_draw']),
  }),
  Object.freeze({
    name: 'checkpoint_select2',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 18 (band 18000, sw[0]=1) -> Block 18000->18003 (0 dialogue waits straight into 2-choice op105 Form 18) + intuition=109',
    scenarios: Object.freeze(['ingame_select2_18', 'event_choice_select_18_19_info']),
  }),
  Object.freeze({
    name: 'checkpoint_select3',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 102 (band 102000, sw[0]=1, sw[572]=0) -> Block 102000->102003 (0 dialogue waits straight into 3-choice op105 Form 19) + intuition=109',
    scenarios: Object.freeze(['ingame_select3_19']),
  }),
  Object.freeze({
    name: 'checkpoint_inquiry',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 17 (band 17000, sw[0]=1) -> Block 17000->17004->17350 (0 dialogue waits straight into op150 StartInquiry Form 31 & confirm Form 8) + intuition=109',
    scenarios: Object.freeze(['ingame_inquiry_31', 'event_inquiry_lifecycle', 'common_popup_yesno_08']),
  }),
  Object.freeze({
    name: 'checkpoint_insight',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 22 (band 22000, sw[316,324,329,342]=1) -> Block 22000->22011->22360 (op163 StartInsight Form 22) + candles=3 + intuition=109',
    scenarios: Object.freeze(['ingame_insight_22', 'event_insight_22_and_subs_34']),
  }),
  Object.freeze({
    name: 'checkpoint_subs',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.hostprofile']),
    summary: 'Pure native dg.0 (no pos): SLM Map 104 (band 104000, sw[1712]=1) -> Block 104000->104016->104380..104383 (op158 StartSubs Form 34) + persisted SET_25[2] clue state (set=1329, 5/5 slots) + intuition=109',
    scenarios: Object.freeze(['ingame_subs_34']),
  }),
  Object.freeze({
    name: 'checkpoint_worldmap',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 102 (band 102000, sw[0,572,573,574]=1) -> Block 102000->102003 (3 taps into op77(9) WorldMap Form 35 "양지 태권도장" / "홍은애의 집 안")',
    scenarios: Object.freeze(['ingame_worldmap_35', 'event_worldmap_35_select']),
  }),
  Object.freeze({
    name: 'checkpoint_popup_item_28',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 26 (band 26000) -> Block 26000->26002 (op113(22) Item Popup Form 28 "수갑")',
    scenarios: Object.freeze(['ingame_item_info_popups_28_29']),
  }),
  Object.freeze({
    name: 'checkpoint_popup_info_29',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 80 (band 80000) -> Block 80000->80002->80011 (0 dialogue waits straight into op109(0,1) Info Popup Form 29 "양시백 - 채무")',
    scenarios: Object.freeze(['ingame_item_info_popups_28_29']),
  }),
  Object.freeze({
    name: 'checkpoint_talk_b_and_fire',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 33 (band 33000) -> Block 33000->33002 (0 waits into op187(1) Fire FX + PrintTextStart with persisted ed.ingameEvt[0]=1 Talk B Form 6)',
    scenarios: Object.freeze(['ingame_talk_b_06', 'ingame_staging_fx', 'event_staging_timeline_and_audio']),
  }),
  Object.freeze({
    name: 'checkpoint_talk_na',
    kind: 'native-dg',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0']),
    summary: 'Pure native dg.0 (no pos): SLM Map 173 (band 173000, sw[0]=1) -> Block 173000->173003->173006->173007 (op63 SetPrintBGType(2) -> Talk NA Form 7)',
    scenarios: Object.freeze(['ingame_talk_na_07']),
  }),
  Object.freeze({
    name: 'checkpoint_staffroll_72',
    kind: 'dosave-dg-pos',
    keys: Object.freeze(['roomofprey5.agree', 'roomofprey5.dg.0', 'roomofprey5.pos']),
    summary: 'doSave checkpoint: SLM Map 72 (band 72000) + pos.block=72007 (auto cutscene leading directly into op196 StartStaff -> Form 72; unreachable from 72000 alone because 72007 is entered via op76(55, 72006) / ROP5_ROUTE_HEADS[15])',
    scenarios: Object.freeze(['ingame_staffroll_72']),
  }),
]);

/** @type {readonly string[]} */
export const ROP5_SAVE_FIXTURE_NAMES = Object.freeze(
  ROP5_SAVE_FIXTURE_MANIFEST.map((entry) => entry.name),
);

/**
 * Exhaustive mapping of all 61 parity scenarios (46 static + 15 event) to their
 * sanctioned storage-port save fixture and honest reachability class.
 * @type {Readonly<Record<string, RoP5ScenarioSaveSpec>>}
 */
export const ROP5_SCENARIO_SAVE_MAP = Object.freeze({
  // --- 46 static scenarios ---
  title_b_idle: Object.freeze({ fixture: null, reachability: 'fresh', note: 'Fresh boot reaches Form 53 directly.' }),
  routemap_hub_rest: Object.freeze({ fixture: null, reachability: 'fresh', note: 'Fresh boot -> tap title reaches Form 43 at rest.' }),
  routemap_hub_keys99plus: Object.freeze({ fixture: 'routemap_keys99plus', reachability: 'profile-save', note: 'Seeded hostprofile + sfa (57% EP.1, film=9, token=105, cash=105, extra=64, coll=186).' }),
  episode_intro_startup: Object.freeze({ fixture: null, reachability: 'fresh', note: 'Fresh boot -> RouteMap -> EP.1 reaches Form 44 Intro.' }),
  options_menu_default: Object.freeze({ fixture: 'options_vib_off', reachability: 'profile-save', note: 'SfA/0 OptData vib=0, bg=0, eff=0, voice=0.' }),
  common_popup_variants: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 -> Continue -> GameMenu -> SaveBut opens Form 8 save-complete notice.' }),
  collection_main_55: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: '173/544 (31%) + 4 unread rail badges via hostprofile + sfa/3 K-lane.' }),
  collection_detail_56_1card: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Char 0 12/15 notes unlocked; DossierToggle switches 1card/2card.' }),
  collection_detail_56_2card: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Char 0 12/15 notes unlocked; DossierToggle switches 1card/2card.' }),
  collection_theater_57: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'CaseFile tab unlocked (메인스트림 48/137) + 4 unread rail badges.' }),
  collection_character_58: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Collection common rail Form 58 with 4 unread badges.' }),
  extra_main_48: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: '8/254 (3%) + 4 SET_30 unread badges via hostprofile + sfa/3 K-lane.' }),
  extra_ending_49: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Endings [0,1] unlocked (2/55).' }),
  extra_achievement_50: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Achievements [0,1] unlocked (2/47).' }),
  extra_artwork_51: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Artwork [0,1] unlocked (스토리 2/27).' }),
  extra_sound_52: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Sound [0,1] unlocked (BGM 2/24) + InitOptionData bg=40.' }),
  ingame_hud_dialogue: Object.freeze({ fixture: 'checkpoint_ep1_map0_cutscene', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2000->2002 real dialogue; golden uses synthetic C++ line-wrap test text.' }),
  ingame_staging_fx: Object.freeze({ fixture: 'checkpoint_talk_b_and_fire', reachability: 'native-dg', note: 'Pure native dg.0 Map 33 -> Block 33000->33002 reaches op187(1) fire FX; op178 oldFilm and op179 frame have 0 call sites in retail script000.png.' }),
  ingame_inquiry_31: Object.freeze({ fixture: 'checkpoint_inquiry', reachability: 'native-dg', note: 'Pure native dg.0 Map 17 -> Block 17000->17004->17350 StartInquiry opens Form 31 (0 dialogue taps).' }),
  ingame_menus_popups: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2000->2003 -> GameMenu Form 4 ("공사현장에서 나가라" / "폐쇄된 공사장/서대문구 북아현동").' }),
  ingame_minigames_qte: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap hotspot uid 15 (744,207) -> LockPick Form 36.' }),
  ingame_talk_s_02: Object.freeze({ fixture: 'checkpoint_ep1_map0_cutscene', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2002 SetPrintBGType(0) Form 2; golden uses synthetic test text.' }),
  ingame_talk_b_06: Object.freeze({ fixture: 'checkpoint_talk_b_and_fire', reachability: 'native-dg', note: 'Pure native dg.0 Map 33 (persisted ed.ingameEvt[0]=1) -> Block 33000->33002 opens Talk B Form 6; golden uses synthetic test text.' }),
  ingame_talk_na_07: Object.freeze({ fixture: 'checkpoint_talk_na', reachability: 'native-dg', note: 'Pure native dg.0 Map 173 -> Block 173000->173003->173006->173007 SetPrintBGType(2) opens Talk NA Form 7; golden uses synthetic test text.' }),
  ingame_backlog_09: Object.freeze({ fixture: 'checkpoint_ep1_map0_cutscene', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2002 dialogue -> BackLog Form 9; golden uses synthetic test text.' }),
  ingame_select2_18: Object.freeze({ fixture: 'checkpoint_select2', reachability: 'native-dg', note: 'Pure native dg.0 Map 18 -> Block 18000->18003 opens 2-choice Form 18 (0 taps); golden uses synthetic choice labels.' }),
  ingame_select3_19: Object.freeze({ fixture: 'checkpoint_select3', reachability: 'native-dg', note: 'Pure native dg.0 Map 102 -> Block 102000->102003 opens 3-choice Form 19 (0 taps); golden uses synthetic choice labels.' }),
  ingame_inven_03: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> HUD itemBut(80,40) opens Form 3 with persisted ed.item=[1,2] + passChars=[0,1].' }),
  collection_detail_15: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Misc item 0 ("빡빡이"/"문화") unlocked; tap item opens Form 15.' }),
  ingame_insight_22: Object.freeze({ fixture: 'checkpoint_insight', reachability: 'native-dg', note: 'Pure native dg.0 Map 22 -> Block 22000->22011->22360 StartInsight opens Form 22 with persisted candles=3.' }),
  ingame_subs_34: Object.freeze({ fixture: 'checkpoint_subs', reachability: 'native-dg', note: 'Pure native dg.0 Map 104 -> Block 104000->104016->104380..104383 StartSubs opens Form 34 with persisted SET_25[2] clue state.' }),
  ingame_worldmap_35: Object.freeze({ fixture: 'checkpoint_worldmap', reachability: 'native-dg', note: 'Pure native dg.0 Map 102 -> Block 102000->102003 (3 taps) op77(9) opens WorldMap Form 35 ("양지 태권도장" / "홍은애의 집 안").' }),
  ingame_banners_25_26_27: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', secondaryFixture: 'checkpoint_ep1_map0_cutscene', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2003 emits MapName 25 + SmallGoal 26; Block 2002 emits Soundtrack Banner 27.' }),
  ingame_item_info_popups_28_29: Object.freeze({ fixture: 'checkpoint_popup_item_28', secondaryFixture: 'checkpoint_popup_info_29', reachability: 'native-dg', note: 'Pure native dg.0: Form 28 via Map 26 Block 26002 op113(22) and Form 29 via Map 80 Block 80011 op109(0,1) (cannot mount both simultaneously).' }),
  ingame_smallpopup_59: Object.freeze({ fixture: null, reachability: 'fresh', note: 'Escape on Intro Form 44 opens Form 59 exit-confirm without any save.' }),
  common_popup_yesno_08: Object.freeze({ fixture: 'checkpoint_inquiry', reachability: 'native-dg', note: 'Pure native dg.0 Map 17 -> Form 31 -> confirm tap opens Form 8 YES/NO dynamically; native save.js never persists open modal popups.' }),
  title_s_54: Object.freeze({ fixture: null, reachability: 'viewport-only', note: 'Form 54 is selected solely by small viewport (<896x560); unreachable via save storage on 960x640.' }),
  ingame_staffroll_72: Object.freeze({ fixture: 'checkpoint_staffroll_72', reachability: 'dosave-dg-pos', note: 'doSave dg.0 + pos: Map 72 Block 72007 runs cutscene straight into op196 StartStaff (Form 72); blocked on boot-play-map.js rop5PlayMapFirstPosLeg missing setInGameState(1).' }),
  minigame_jigsaw_37: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 13 (380,223) -> Jigsaw Form 37.' }),
  minigame_scratch_38: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 16 (726,386) -> Scratch minigame.' }),
  minigame_montage_39: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 14 (516,130) -> Montage minigame.' }),
  minigame_keypad_40: Object.freeze({ fixture: 'checkpoint_keypad_41', reachability: 'native-dg', note: 'Pure native dg.0 Map 81 -> tap sprite uid 3 (264,347) -> Block 81034 op243("4157") Keypad (Map 27 ev=40 blk 27041 has broken dev-room literal op243(123456)).' }),
  minigame_roll_41: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 11 (342,498) -> RollNumberLock minigame.' }),
  minigame_dial_42: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 10 (145,370) -> DialLock minigame.' }),
  ingame_qte_draw: Object.freeze({ fixture: 'checkpoint_qte_tab', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 (sw[0]=1) -> Block 2000->2306->2270->2271 op146 RunQTE_Tab (0 dialogue taps).' }),
  ingame_slm_field_live: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> Block 2000->2003 lands in live SLM Field 0.' }),

  // --- 15 event scenarios ---
  event_title_to_intro_close: Object.freeze({ fixture: null, reachability: 'fresh', note: 'Fresh boot -> Form 53 -> Form 44 -> Cancel -> Form 43.' }),
  event_options_interactions: Object.freeze({ fixture: 'options_vib_off', reachability: 'profile-save', note: 'SfA/0 OptData vib=0, bg=0, eff=0, voice=0 matches OFF->ON and OFF->1 transitions.' }),
  event_routemap_nav_and_sound: Object.freeze({ fixture: 'options_vib_off', reachability: 'profile-save', note: 'RouteMap -> OptionBtn opens Form 14 with vib=0 OFF.' }),
  event_gamemenu_to_save_popup: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> GameMenu -> SaveBut -> Form 8 -> AllTouch -> CancelBut.' }),
  event_inquiry_lifecycle: Object.freeze({ fixture: 'checkpoint_inquiry', reachability: 'native-dg', note: 'Pure native dg.0 Map 17 -> Block 17000->17004->17350 StartInquiry -> pnlQuestBut lifecycle.' }),
  event_staging_timeline_and_audio: Object.freeze({ fixture: 'checkpoint_talk_b_and_fire', reachability: 'native-dg', note: 'Pure native dg.0 Map 33 -> Block 33000->33002 reaches fire FX + audio; op178 oldFilm & op179 frame absent from retail script.' }),
  event_lockpick_play_and_sound: Object.freeze({ fixture: 'checkpoint_map27_minigames', reachability: 'native-dg', note: 'Pure native dg.0 Map 27 -> tap uid 15 (744,207) -> LockPick drag & sound.' }),
  event_extra_and_collection_nav: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Single seeded profile unlocks both Extra 48->52 (3%) and Collection 55->56->57 (31%).' }),
  event_inven_3_carousel_and_passchar: Object.freeze({ fixture: 'checkpoint_ep1_map0_field', reachability: 'native-dg', note: 'Pure native dg.0 Map 0 -> HUD itemBut(80,40) -> Form 3 carousel with items [1,2] + passChars [0,1].' }),
  event_collection_detail_15_nav: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Unlocked Collection misc items -> Form 15 page nav & close.' }),
  event_choice_select_18_19_info: Object.freeze({ fixture: 'checkpoint_select2', secondaryFixture: 'checkpoint_select3', reachability: 'native-dg', note: 'Pure native dg.0: Select2 Form 18 via Map 18 Block 18003 and Select3 Form 19 via Map 102 Block 102003.' }),
  event_worldmap_35_select: Object.freeze({ fixture: 'checkpoint_worldmap', reachability: 'native-dg', note: 'Pure native dg.0 Map 102 -> Block 102003 op77(9) -> drag + select pin.' }),
  event_insight_22_and_subs_34: Object.freeze({ fixture: 'checkpoint_insight', secondaryFixture: 'checkpoint_subs', reachability: 'native-dg', note: 'Pure native dg.0: Insight Form 22 via Map 22 Block 22360 and Subs Form 34 via Map 104 Block 104382.' }),
  event_minigames_39_to_42_input: Object.freeze({ fixture: 'checkpoint_map27_minigames', secondaryFixture: 'checkpoint_keypad_41', reachability: 'native-dg', note: 'Pure native dg.0: Map 27 opens Montage/Roll/Dial; Map 81 opens Keypad.' }),
  event_extra_ending_49_replay: Object.freeze({ fixture: 'profile_seeded', reachability: 'profile-save', note: 'Endings [0,1] unlocked -> tap row 0 (unlocked) and row 4 (locked).' }),
});

const KNOWN_FIXTURES = new Set(ROP5_SAVE_FIXTURE_NAMES);

/**
 * Load and validate one serialized storage-port save fixture as `{ [key]: stringValue }`.
 * Throws if `name` is unknown or any key/value violates the sanctioned storage schema.
 * @param {string} name Fixture basename without `.json` (e.g. `'profile_seeded'`).
 * @returns {Record<string, string>}
 */
export function readRoP5SaveFixture(name) {
  if (typeof name !== 'string' || !KNOWN_FIXTURES.has(name)) {
    throw new Error(`rop5-saves: unknown fixture '${String(name)}' (known: ${ROP5_SAVE_FIXTURE_NAMES.join(', ')})`);
  }
  const filePath = path.join(FIXTURES_DIR, `${name}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`rop5-saves: fixture '${name}' must be a JSON object`);
  }
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!ROP5_SAVE_ALLOWED_KEY_RE.test(key)) {
      throw new Error(`rop5-saves: fixture '${name}' contains unsanctioned storage key '${key}'`);
    }
    if (typeof value !== 'string') {
      throw new Error(`rop5-saves: fixture '${name}' key '${key}' must map to a serialized string`);
    }
    out[key] = value;
  }
  return out;
}

/**
 * Install one save fixture into a sanctioned `Storage`-like port (`setItem`).
 * @param {{ setItem: (key: string, value: string) => any }} storage
 * @param {string} name
 * @returns {string[]} installed storage keys
 */
export function installRoP5SaveFixture(storage, name) {
  if (!storage || typeof storage.setItem !== 'function') {
    throw new Error('rop5-saves: storage port must expose setItem(key, value)');
  }
  const entries = readRoP5SaveFixture(name);
  const keys = Object.keys(entries).sort();
  for (const key of keys) {
    const res = storage.setItem(key, entries[key]);
    if (res === false) {
      throw new Error(`rop5-saves: storage port refused key '${key}' for fixture '${name}'`);
    }
  }
  return keys;
}

/** @returns {readonly RoP5SaveFixtureEntry[]} */
export function listRoP5SaveFixtures() {
  return ROP5_SAVE_FIXTURE_MANIFEST;
}
