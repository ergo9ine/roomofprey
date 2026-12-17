# Pack 6 (`회색도시 2`) Pass-1 + Pass-2 Independent Live & Code/Native Parity Audit

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

- **Target Commit**: `a051a8fdd` (`rop6: implement Round-2 original bug fixes (ROP6-B01..ROP6-B24), porting fixes, and 27/27 triage`)
- **Live Endpoint**: `http://127.0.0.1:4180/?game=6` (Normal Player Mode, `?inspect=1` unused) & `http://127.0.0.1:4180/?game=6&patchMode=strict-original`
- **Viewports Audited**: Desktop `1280x800` (5:3 & Fullscreen toggle), Mobile Portrait `412x915`, Mobile Landscape `844x390`
- **APK KB / Binaries Cross-Checked**: `회색도시2_64bit_v5.apk` (`city2.offline.pack`, `libmyst2.original.4a6c17d3.arm32` [14,536 defined syms], `libmyst2.theater.5579f076.arm32` [16,961 defined syms], `libmoderncity2_bridge.so` [6,164 dynsym, 26 JNI], `assets6/` 14,973 record files)
- **Pass-1 Auditor**: `fa-p6-audit` | **Pass-2 Independent Verifier**: `fa-p6-v2`
- **Audit Date**: `2026-11-29`

---

## 1. 전수 검사 요약 (Executive Scoreboard)

### 1.1 Native Form & Screen Census (`ROP6_FORM_MAP` 56 Forms)

| Classification Bucket | Count | Form IDs | Live / Parity Summary |
| --- | ---: | --- | --- |
| **`REAL-NATIVE`** (Full Parity, 0 Defects Live-Verified) | **0** | — | None of the 24 live-reached forms passed without visual, routing, hitbox, or functional parity defects. |
| **`DEGRADED`** (Live-Verified Native Form w/ Defects) | **17** | `1, 2, 3, 6, 17, 18, 19, 20, 21, 22, 26, 27, 28, 29, 30, 31, 33` | Native sprites/chrome/script flows mount and play, but exhibit confirmed defects (modal/popup softlocks, broken exit/load routing, cyan debug outlines, overlapping/clipped/invisible text, or cold-fetch tap loss). |
| **`WIREFRAME-STUB`** (Wireframe / `strokeRect` / Empty-Slot Stand-In) | **17** | `25, 37, 41, 43..56` | **7 live-tested** (`25 MainMenu` cards, `43 TheaterStory`, `44 Scene`, `45 Storage`, `46 Board`, `47 Other`, `50 StoryCreatePopup`); **10 `NOT-TESTED` live** (`37 Recommend`, `41 EventPopup` hidden offline, `48, 49, 51..56` remaining Theater editors/details). Live Theater subforms reveal missing headers/content, wrong `?` top icon, empty Edit actions, and `"theater N"` debug strings (`P6-G27`). |
| **`NOT-TESTED` (Gameplay-Gated — Code/Native Local)** | **16** | `4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 23, 35, 36, 40` | Local game forms not triggered inside Pass-1 or Pass-2 Ep 1 opening chapters (up to Room 1 clear -> `133` -> `Map 1` `회색도시 2` / `서울역 광장` transition) or Short 1 intro without cheat jumps; statically verified in Section 3.2. |
| **`NOT-WIRED`** (Uninstantiated / Absent From Main ID Block) | **2** | `24, 42` | `Form 24` (`cBaseFormCharPop`) never constructed in native main binary; `Form 42` has no `1..41` main-binary ID entry (constructed only in `theater` binary as `MiniGame_PassDecode` `@T 0x1fd9b4`). |
| **`SERVER-ONLY-DEAD`** (Server-Fed / Offline Refused) | **4** | `32, 34, 38, 39` | `CPAMenu`, `AccountLoadMenu` (natively gated on `account_portability_active_flag` at `@0x17e66a-8c` and blocked by `P6-G11`), `DrapOutMenu`, `AccountRegisterMenu`. |
| **Total Native Forms** | **56** | `1..56` | Exact reconciliation: `0 + 17 + 17 + 16 + 2 + 4 = 56` (**`24`** live-inspected in Pass-2 [`17` Degraded + `7` Wireframe-Stub], up from `19` in Pass-1; **`32`** gated/unreachable/offline). |

### 1.2 Defect Severity Totals (Pass-2 Adjudicated)

| Severity | Active Defect Count | Defect IDs | Summary |
| --- | ---: | --- | --- |
| **P0** (Startup Crash / Main Boot Blocker) | **0** | — | App boots cleanly to Title (`s471.mp3`) and playable Ep 1 / Short 1 without uncaught JS exceptions across desktop, mobile, and `strict-original`. |
| **P1** (Softlock / Broken Routing / Dead Controls / Flow Blocker) | **11** | `P6-G01..G04, G06..G09, G11, G12, G27` | MainMenu Options `기본 설정으로` softlock (`P6-G01`), In-Game `메인메뉴로` exit broken (`P6-G02`), `Load` confirm offscreen/clipped (`P6-G03`), Theater 15-click serialized `blobs-pending` lockout & Character/Collection 1st-tap drops (`P6-G04`), `InGameMenu` blank open & suppressed chrome (`P6-G06`), Shop buy confirm softlock (`P6-G07`), Shop Theater shortcut bounce (`P6-G08`), Backlog missing dim/close & trapped tap (`P6-G09`), Title `AccountLoadBtn` drawn despite flag 0 + `AllOver` input swallow (`P6-G11`), field empty tap re-fires `21000` (`P6-G12`), Theater normal-mode swapped `?`/`Edit`, missing `Board` header & `Other` content, blank `Form 50` modal (`P6-G27`). |
| **P2** (Visual Corruption / Debug Overlays / Layout & Readability) | **12** | `P6-G13..G22, G25, G26` | Cyan `TWIN_EDGE` hitboxes (`P6-G13`), MainMenu/Shop/Theater wireframes & unlabelled `Summary` `tab0Act` (`P6-G14`), CashShop `+15 / 00` wrap & crimson CTA (`P6-G15`), Mission header collision (`P6-G16`), Character missing tab/costume labels, portrait & `%` (`P6-G17`), Collection blank tabs & Sound/Artwork footer collision (`P6-G18`), Option blank User ID & disabled Account (`P6-G19`), Episode missing numeric `%` (`P6-G20`), raw toast `"도전 과제 0 (1/1)"` & stale text (`P6-G21`), `ScreenRate` `화면 전체` non-scaling on desktop `1280x800` & mobile `844x390` + sub-8px mobile portrait `412x915` (`P6-G22`), Postbox hidden `m_sgReceiveAllBtn` colliding under duplicate `🔑 0` (`P6-G25`), Form 6 Banner dark `#1c299c` text over dark bar (`P6-G26`). |
| **P3** (Minor Polish / Non-Blocking Telemetry) | **2** | `P6-G23, G24` | `s471.mp3` HTTP request abort on Title exit (`P6-G23`), In-Game manual Save zero confirmation UI & CashShop `?` button no-op (`P6-G24`). |
| **Total Active Defects** | **25** | — | **`0 P0 / 11 P1 / 12 P2 / 2 P3`** (`16` Pass-1 Confirmed + `6` Pass-1 Reclassified + `3` Pass-2 Added). |
| **Rejected as Native / False Positive** | **2** | `P6-G05, P6-G10` | `P6-G05` (`MistTheaterBtn` natively gated on `theatre_onoff == 0` pre-save and works on tap 1 once saved — Pass-1 misattributed `P6-G04`); `P6-G10` (`▶ 이어하기` art `y=156..234` aligns 1:1 with hitbox `1019,151,261x88`; Pass-1 tapped empty sky `y=264`). |
| **Total Adjudicated Register Rows** | **27** | **`P6-G01 .. P6-G27`** | **`16 Confirmed / 6 Reclassified / 2 Rejected-Native / 3 Added`** (`0 untriaged`). |

### 1.3 Runtime Browser Health (Across Desktop, Mobile & Strict-Original Sessions)

| Metric | Observed Value | Notes |
| --- | --- | --- |
| `console.error` | **0** | Clean across Pass-1 and Pass-2 desktop (`1280x800`), mobile (`412x915`, `844x390`), `strict-original`, and Theater runs. |
| `console.warn` | **0** | Clean. |
| `pageerror` | **0** | Zero unhandled JS exceptions. |
| HTTP `>= 400` responses | **0** | All staged assets and scripts served HTTP 200 across Pass-1 and Pass-2 runs. |
| Network `requestfailed` | **1 per session** (Pass-1) | `GET /assets6/audio/s471.mp3 -> net::ERR_ABORTED` on Title exit when BGM element swaps (`P6-G23`; Pass-2 checked `response >= 400 = 0`, no `requestfailed` listener wired). |

---

## 2. 플레이어 실동선 화면별 검수표 (Live Walkthrough Matrix)

| Flow / Screen | Native Form / Class | Player Reachable | Visual Verdict & Evidence | Functional Verdict | Linked Defects |
| --- | --- | --- | --- | --- | --- |
| **Title Screen** | `Form 33` (`TitleMenu`) | **YES** | **DEGRADED** — High-res Seoul Station key art & `"화면을 터치하세요"`, `기기 이전하기` visible (`01-title.png`; Pass-2 `01-title.png`). | Tap advances to `ScreenRateMenu`; `기기 이전하기` is drawn despite `account_portability_active_flag: 0` (vs native `@0x17e66a-8c` hiding it) and clicks are swallowed by `AllOver`. | `P6-G11`, `P6-G23` |
| **Screen Rate First-Run** | `Form 31` (`ScreenRateMenu`) | **YES** | **DEGRADED** — Native `화면 비율 설정`, `5:3 비율`, `화면 전체`, `결정하기` render crisply (`02-screenrate-53.png`, `03-screenrate-full.png`). | Toggle & `결정하기` advance cleanly to MainMenu, yet `화면 전체` has zero visual canvas expansion on both Desktop `1280x800` (`1280x768`) and Mobile Landscape `844x390` (`650x390`, `16b-mob-land-full.png`). | `P6-G22` |
| **Main Menu (Fresh)** | `Form 25` (`MainMenu`) | **YES** | **WIREFRAME-STUB** — `에피소드 선택` and `상점` cards are hollow black wireframes over BG with red strips (`04-mainmenu-fresh.png`). | Gated buttons (`줄거리`/`인물`/`수집품`/`회색 극장`) stay hidden pre-save per native `@0x191312`; `우편함`/`+`/`톱니바퀴`/cards work. | `P6-G14` |
| **Main Menu (Saved)** | `Form 25` (`MainMenu`) | **YES** | **DEGRADED** — `▶ 이어하기` + `줄거리`/`인물`/`수집품`/`회색 극장` appear, `"1부 진행중 \| ..."` grey timestamp blends poorly over clouds (`12a-mainmenu-saved.png`). | **Pass-2 correction**: `▶ 이어하기` hitbox `y: 151..239` matches its visual red button `y: 156..234` (`P6-G10` rejected), and `MistTheaterBtn` IS in `m.hub.visible` (`hub:10:epi0`, `P6-G05` rejected); however, `회색 극장` takes **15 consecutive clicks** (`P6-G04`) and `인물`/`수집품` drop tap 1. | `P6-G04`, `P6-G14` |
| **CashShop** | `Form 26` (`CashShopMenu`) | **YES** | **DEGRADED** — Cyan `TWIN_EDGE` boxes on `X`/`?`/bottom/`자세히 보기`; `+15 / 00`, `+35 / 00`, `+80 / 00` wrap; dark red `자세히 보기` (`06a-cashshop.png`). | Buying point slots free-mints session cash; `?` help button does nothing (`06b-cashshop-help.png`); `쿠폰/FREE/자세히` refused offline. | `P6-G13`, `P6-G15`, `P6-G24` |
| **Postbox** | `Form 27` (`PostboxMenu`) | **YES** | **DEGRADED** — Cyan `TWIN_EDGE` boxes on `X`/`+`/receive-all; hidden `m_sgReceiveAllBtn` (`"선물"`) paints directly under duplicate `m_sgCashPointBG_1` (`🔑 0`) (`07-postbox.png`). | Shows empty message `"우편함이 비어 있습니다."` and closes cleanly back to MainMenu. | `P6-G13`, `P6-G25` |
| **Shop & Links** | `Form 30` (`ShopMenu`) | **YES** | **DEGRADED** — Left `m_pnlBannerArea` empty dark box w/ cyan `TWIN_EDGE` + red `X` overlap; cyan boxes on all 8 tiles + `바로가기` (`05a-shop.png`, `05c-shop-slot2.png`). | Tile switching works; `에피소드패키지 -> 구매하기` opens unclosable blank popup softlock (`05d-shop-buypopup.png`); `회색 극장 -> 바로가기` bounces (`P6-G08`); `복장 변경 -> 바로가기` bounces on 1st cold open (`P6-G04`). | `P6-G04`, `P6-G07`, `P6-G08`, `P6-G13`, `P6-G14` |
| **Episode Select (Ep 1–6 & Short Theater)** | `Form 28` (`EpisodeMenu`) | **YES** | **DEGRADED** — `"음성 있음 / 에피소드 달성도"` omits numeric `%`; **Pass-2 correction**: settled Ep 6 card (`6부. 회색 도시로`) renders bright crisp tombstone art (`09b-ep6-settled.png`), disproving Pass-1's mid-fade dark Ep 6 claim; Short Theater menu clean (`09c-short-tab.png`). | `<`/`>` switches Ep 1..6 + Short Theater; `시작하기` launches Ep 1, Ep 2, and `단편 1` (`Short 1`) cleanly (`09d-short1-play.png`, `09e-short1-step.png`, `09f-short1-exitpop.png`). | `P6-G20` |
| **Mist Theater (`회색 극장`, Forms `43..47, 50`)** | `Form 43..56` (`TheaterUI_*`) | **PARTIAL** (15-tap cold unlock; Shop link broken) | **WIREFRAME-STUB** — **Pass-2 live-inspected `43..47` & `+50`**: hardcoded `"theater 43..47/+50"` debug titles; wrong `?` icon in top bar with missing `Edit` icon; empty story/scene create bars; `Board` (`46`) drops red header & `<` back (`13e`); `Other` (`47`) blank (`13f`); `Edit` omits delete/move bars (`13g`); `Form 50` modal missing title/field label (`13b-theater-story.png`, `13c-theater-scene.png`, `13d-theater-storage.png`, `13e-theater-board.png`, `13f-theater-other.png`, `13i-theater-create.png`). | Requires **15 consecutive clicks** (`P6-G04`: 1 blob per tap in `rop6TmEnsure()`); bottom tabs (`장면`, `스토리`, `게시판`, `보관함`, `•••`) switch once inside; `Create` opens `Form 50`; `48, 49, 51..56` remain `NOT-TESTED`. | `P6-G04`, `P6-G08`, `P6-G14`, `P6-G27` |
| **Summary (`줄거리`)** | `Form 19` (`SummaryMenu`) | **YES** | **DEGRADED** — Filmstrip portrait + quote + body clean; **Pass-2 correction**: `scrollNext` (`950,307`) is natively hidden on the last/only node (`@0x156a52`), while the top-right beige rectangle is `tab0Act` (`1182,166`) missing its episode numeral (`11c-tab-summary.png`). | Opens from MainMenu & Pause Menu, `X` closes cleanly. In-Game hides parent `InGameMenu` chrome. | `P6-G06`, `P6-G14` |
| **Character (`인물`)** | `Form 20` (`CharacterMenu`) | **PARTIAL** (1st cold tap drops) | **DEGRADED** — **Pass-2 refinement**: Costume tab **does** paint `4+4` head & suit previews + `"기본 복장"` (`11e-tab-character.png`, `11f-tab-character-costume.png`), while top tabs, costume names, `Info` portrait, and numeric `%` (`"전체 달성도   %"`) fail (`target.text` omitted in `index.js:7173-7199`). | Switches Info/Costume tabs & cycles character strips (`11g-tab-character-costume-next.png`); 1st cold tap drops (`P6-G04`). | `P6-G04`, `P6-G06`, `P6-G17` |
| **Collection (`수집품`)** | `Form 21` (`CollectionMenu`) | **PARTIAL** (1st cold tap drops) | **DEGRADED** — Top category tabs blank (`NEW` badges only), `"보상+100"` collides slightly (`11h-tab-collection.png`, `11i-tab-collection-scrolled.png`); Artwork/Sound row 5 renders right over footer (`11j-tab-collection-artwork-tab.png`). | Switches modes & scrolls cleanly; 1st cold tap drops (`P6-G04`); hides parent Pause chrome (`P6-G06`). | `P6-G04`, `P6-G06`, `P6-G18` |
| **Options (`환경설정` 4 Tabs)** | `Form 22` (`OptionMenu`) | **YES** | **DEGRADED** — `#4b5868` center / `#818fa1` row colors match native `@0x17ac8a`/`@0x17ac0c`; Network `유저 아이디` blank (`08c-opt-network.png`); Account fields disabled; In-Game hides `X`/rail (`11k-tab-option.png`). | MainMenu `기본 설정으로` popup invisible & softlocks screen (`08e-opt-default-softlock.png`); In-Game `메인메뉴로` -> `예` drops `{ exitMain: true }` (`play-overlay.js:1044`). | `P6-G01`, `P6-G02`, `P6-G06`, `P6-G19` |
| **Ep 1 Opening, Room 1 & Transition (`Map 21 -> 133 -> Map 1`) + Short 1** | `Form 1`, `Form 2`, `Form 6` | **YES** | **DEGRADED** — `Short 1` & Ep 1 opening/Room 1 (`10b`, `10k-room-1`, `10k-room-2`, `11c3-summary-deep`) & `Map 1` emblem (`10s-map1.png`) play cleanly, while `"도전 과제 0 (1/1)"` (`10a`, `14b`, `15d`, `16d`), stale examine text (`10r2`, `11a`), Banner overlap (`P6-G12`), and dark `#1c299c` Banner location `"정은창의 숙소"` (`10i-banner.png`) persist. | Room 1 hotspot exploration (`21020..21140`) clears into `CITY OF MIST : PART 2` (`map 133`) -> `Map 1` `서울역 광장` splash; miss tap re-fires `21000`. | `P6-G12`, `P6-G21`, `P6-G26` |
| **BackLog (`대사록`)** | `Form 29` (`BackLogMenu`) | **YES** | **DEGRADED** — Missing dim backdrop (`rgba(0,0,0,0.8)`), bottom Talk HUD (`\|>`/`≡`/`건너뛰기`) bleeds beside `닫기` (`10j-backlog.png`). | Scrolls & replays voices; traps/leaks taps across close/talk boundary. | `P6-G09` |
| **In-Game Pause Menu + Save/Load** | `Form 17` (`InGameMenu`) + `18..22` | **YES** | **DEGRADED** — Blank right pane on open (`11a-menu-open.png`); Mission header overlap (`11b-tab-mission.png`); Load confirm broken at `(0,0)` (`11m-load-confirm.png`); active submenus hide parent rail/chrome (`P6-G06`). | Manual Save persists across reload (`hub:10:epi0`) w/ zero visual feedback (`P6-G24`); Load `예` clipped offscreen (`P6-G03`). | `P6-G02`, `P6-G03`, `P6-G06`, `P6-G16`, `P6-G24` |
| **Dual Mode (`strict-original` vs `patched`)** | `ROP6-B01..B24` Policy | **YES** | **DEGRADED** — `?patchMode=strict-original` boots MainMenu (`14a-strict-mainmenu.png`) & Ep 1 (`14b-strict-ep1.png`) identically (`dataset.rop6PatchMode='strict-original'`). | Zero JS/HTTP errors; reproduces same UI/host defects as `patched`. | `P6-G12`, `P6-G21` |
| **Mobile Portrait (`412x915`) & Landscape (`844x390`)** | Responsive Viewport + `ScreenRate` | **YES** | **DEGRADED** — Portrait canvas constrained at `412x247` (`y:333.9`, sub-8px unreadable text: `15a-mob-portrait-title.png`..`15d-mob-portrait-ep1.png`); Landscape locked to `650x390` (`x:97`) even after tapping `화면 전체` (`16a-mob-land-53.png`, `16b-mob-land-full.png`, `16d-mob-land-ep1.png`). | Real touch navigation works end-to-end across both orientations; `화면 전체` fails to expand canvas on `844x390`. | `P6-G22` |
| **`Escape` Back-to-Launcher** | Host Shell Key Handler | **YES** | **PASS** — Pass-2 confirmed pressing `Escape` from active `MainMenu` returns cleanly to Pack Selector (`title: "검은방 밀실탈출"`, `url: http://127.0.0.1:4180/`, `ds: "none"`). | Immediate clean exit without errors. | — |
| **Remaining Script-Gated / Server-Fed Forms** | `Forms 4, 5, 7..16, 23, 32, 34..42, 48, 49, 51..56` | **NO** (No Cheat/Jump Used) | **`NOT-TESTED`** — Deep chapter/choice/minigame/QTE/InvenGame branches (`4, 5, 7..16, 23, 35, 36, 40`), server forms (`32, 34, 38, 39`), offline/unreached forms (`37, 41`), & Theater editor subviews (`48, 49, 51..56`) not reached in player UI without cheat jumps. | Static + native parity audited in Section 3. | See Sec. 3.1 & 3.2 |

---

## 3. 코드·네이티브 정합성 전수 스캔 (Static & Native Blind-Spot Audit)

### 3.1 Complete 56-Form Native Census (`src/packs/rop6/ui/forms.js` Cross-Check)

- Source of truth: [src/packs/rop6/ui/forms.js](../src/packs/rop6/ui/forms.js#L345-L440) (`ROP6_FORM_MAP`: `50 local / 4 server-fed / 2 never`).

| Form | Native Base / Driver | Native Entry / ID Word | Offline / Runtime Verdict | Pass-1 Parity Bucket | Linked Defects |
| ---: | --- | --- | --- | --- | --- |
| `1` | `cBaseFormIngame` / `IngameGame` | `@0x177571`, `0x9400b0` | `local` | `DEGRADED` | `P6-G12`, `P6-G21`, `P6-G22` |
| `2` | `cBaseFormTalk` / `EventTalk` | `@0x163e99`, `0x9400ac` | `local` | `DEGRADED` | `P6-G12`, `P6-G21` |
| `3` | `cBaseFormCommonPopup` / `CommonPop` | `@0x18f7f0`, `0x9400a8` | `local` | `DEGRADED` | `P6-G01`, `P6-G03`, `P6-G07` |
| `4` | `cBaseFormSel2` / `EventSelectTwo` | `@0x164205`, `0x9400a4` | `local` | `NOT-TESTED` | — |
| `5` | `cBaseFormSel3` / `EventSelectThree` | `@0x164441`, `0x9400a0` | `local` | `NOT-TESTED` | — |
| `6` | `cBaseFormMapMission` / `EventMapMission` | `@0x164e41`, `0x94009c` | `local` | `DEGRADED` | `P6-G12`, `P6-G26` |
| `7` | `cBaseFormCommonEvent` / `EventCommon` | `@0x15cbc0`, `0x940098` | `local` | `NOT-TESTED` | — |
| `8` | `cBaseFormMiniGame_Lockpick` / `MiniGame_Lockpick` | `@0x1a30e9`, `0x940094` | `local` | `NOT-TESTED` | — |
| `9` | `cBaseFormMiniGame_Jigsaw` / `MiniGame_Jigsaw` | `@0x1a1e09`, `0x940090` | `local` (0 shipped script ops) | `NOT-TESTED` | Sec 3.2 |
| `10` | `cBaseFormMimiGame_Scratch` / `MiniGame_Scratch` | `@0x1a62d5`, `0x94008c` | `local` | `NOT-TESTED` | — |
| `11` | `cBaseFormMiniGame_Keypad` / `MiniGame_Keypad` | `@0x1a99a5`, `0x940088` | `local` | `NOT-TESTED` | — |
| `12` | `cBaseFormMiniGame_RollNumber` / `MiniGame_RollNumber` | `@0x1a8bed`, `0x940084` | `local` | `NOT-TESTED` | — |
| `13` | `cBaseFormMiniGame_DialLock` / `MiniGame_DialLock` | `@0x1a7605`, `0x940080` | `local` | `NOT-TESTED` | — |
| `14` | `cBaseFormInven` / `InvenGame` | `@0x17741d`, `0x94007c` | `local` (`passface` refused) | `NOT-TESTED` | Sec 3.2 |
| `15` | `cBaseFormItemPop` / `ItemPop` | `@0x148b15`, `0x940078` | `local` | `NOT-TESTED` | — |
| `16` | `cBaseFormTalkNarr` / `EventTalkNarr` | `@0x163f91`, `0x940074` | `local` | `NOT-TESTED` | — |
| `17` | `cBaseFormInGameMenu` / `InGameMenu` | `@0x178fd5`, `0x940070` | `local` | `DEGRADED` | `P6-G06`, `P6-G24` |
| `18` | `cBaseFormMissionMenu` / `MissionMenu` | `@0x170cd8`, `0x94006c` | `local` | `DEGRADED` | `P6-G06`, `P6-G16` |
| `19` | `cBaseFormSummaryMenu` / `SummaryMenu` | `@0x157aa4`, `0x940068` | `local` | `DEGRADED` | `P6-G06`, `P6-G14` |
| `20` | `cBaseFormCharacterMenu` / `CharacterMenu` | `@0x185b05`, `0x940064` | `local` | `DEGRADED` | `P6-G04`, `P6-G06`, `P6-G17` |
| `21` | `cBaseFormCollectionMenu` / `CollectionMenu` | `@0x16b065`, `0x940060` | `local` | `DEGRADED` | `P6-G04`, `P6-G06`, `P6-G18` |
| `22` | `cBaseFormOptionMenu` / `OptionMenu` | `@0x17b8f1`, `0x94005c` | `local` | `DEGRADED` | `P6-G01`, `P6-G02`, `P6-G06`, `P6-G19` |
| `23` | `cBaseFormTalent` / `Talent` | `@0x15ccb9`, `0x940058` | `local` (`_sgSkipBut` omitted) | `NOT-TESTED` | Sec 3.2 |
| `24` | `cBaseFormCharPop` / `null` | `0x940054` (uninstantiated) | `never` | `NOT-WIRED` | Native dead |
| `25` | `cBaseFormMainMenu` / `MainMenu` | `@0x191e6d`, `0x940050` | `local` | `WIREFRAME-STUB` | `P6-G01`, `P6-G04`, `P6-G14` |
| `26` | `cBaseFormCashShop` / `CashShopMenu` | `@0x180968`, `0x94004c` | `local` | `DEGRADED` | `P6-G13`, `P6-G15`, `P6-G24` |
| `27` | `cBaseFormPostboxMenu` / `PostboxMenu` | `@0x16d07c`, `0x940048` | `local` | `DEGRADED` | `P6-G13`, `P6-G25` |
| `28` | `cBaseFormEpisodeMenu` / `EpisodeMenu` | `@0x189e31`, `0x940044` | `local` | `DEGRADED` | `P6-G20` |
| `29` | `cBaseFormBackLog` / `BackLogMenu` | `@0x15df30`, `0x940040` | `local` | `DEGRADED` | `P6-G09` |
| `30` | `cBaseFormShopMenu` / `ShopMenu` | `@0x175f0c`, `0x94003c` | `local` | `DEGRADED` | `P6-G04`, `P6-G07`, `P6-G08`, `P6-G13`, `P6-G14` |
| `31` | `cBaseFormScreenRateMenu` / `ScreenRateMenu` | `@0x1783a0`, `0x940038` | `local` | `DEGRADED` | `P6-G22` |
| `32` | `cBaseFormCPAMenu` / `CPAMenu` | `@0x1583dd`, `0x940034` | `server-fed` | `SERVER-ONLY-DEAD` | Offline server refused |
| `33` | `cBaseFormTitle` / `TitleMenu` | `@0x17e82d`, `0x940030` | `local` | `DEGRADED` | `P6-G11`, `P6-G23` |
| `34` | `cBaseFormAccountLoad` / `AccountLoadMenu` | `@0x18d1dd`, `0x94002c` | `server-fed` | `SERVER-ONLY-DEAD` | `P6-G11` blocks Title access |
| `35` | `cBaseFormVoiceDownload` / `VoiceDownloadForm` | `@0x16f655`, `0x940028` | `local` | `NOT-TESTED` | Voice-ask popup hidden (`P6-G01`) |
| `36` | `cBaseFormTutorial` / `Tutorial` | `@0x1548b8`, `0x940024` | `local` | `NOT-TESTED` | — |
| `37` | `cBaseFormRecommend` / `RecommendMenu` | `@0x1725e9`, `0x940020` | `local` | `WIREFRAME-STUB` | `strokeRect(127,79,1019,590)` (`ui-art-host.js:871`), `NOT-TESTED` |
| `38` | `cBaseFormDrapOut` / `DrapOutMenu` | `@0x18ddfd`, `0x94001c` | `server-fed` | `SERVER-ONLY-DEAD` | Offline server refused |
| `39` | `cBaseFormAccountRegister` / `AccountRegisterMenu` | `@0x174129`, `0x940018` | `server-fed` | `SERVER-ONLY-DEAD` | Offline server refused |
| `40` | `cBaseFormTextSkip` / `EventOnlySkipUI` | `@0x165409`, `0x940014` | `local` | `NOT-TESTED` | — |
| `41` | `cBaseFormEventPopup` / `EventPopupMenu` | `@0x1867e1`, `0x940010` | `local` (empty banners offline) | `WIREFRAME-STUB` | Event btn hidden offline, `NOT-TESTED` |
| `42` | `null` (`theater`: `MiniGame_PassDecode`) | `@T 0x1fd9b4` (`ROP6_MINIGAME_OP_FORM[233]`) | `never` (in main ID table `1..41`) | `NOT-WIRED` | Unindexed in main ID block |
| `43` | `cBaseFormTheaterStory` / `TheaterUI_StoryMenu` | `@T 0x239998`, `0x9f3044` | `local` (THEATER) | `WIREFRAME-STUB` | `P6-G04`, `P6-G08`, `P6-G14`, `P6-G27` |
| `44..47, 50` | `TheaterUI_{Scene,Storage,Board,Other,StoryPopup}` | `@T 0x2084a4..0x2361d8`, `0x9f3040..0x9f3028` | `local` (THEATER) | `WIREFRAME-STUB` | **Pass-2 live-tested**: `P6-G14`, `P6-G27` (`13c..13f, 13i`) |
| `48, 49, 51..56` | `TheaterUI_{SceneInStory,SceneListEdit,Detail,Editer,...}` | `@T 0x20c9d4..0x2361d8`, `0x9f3030..0x9f3010` | `local` (THEATER) | `WIREFRAME-STUB` | Share `rop6PaintTheaterArt` stand-in/`strokeRect` (`P6-G14`, `P6-G27`), `NOT-TESTED` live |

### 3.2 Subsystems, Minigames, QTE & Offline Server Cross-Check

- **QTE Modes (`core/minigames/qte.js`)**: All 6 QTE widgets (`Play_Timing @0x1a9c0d`, `Play_Slide @0x1a9c8d`, `Play_TabRush @0x1a9d05`, `Play_Tab @0x1a9d69`, `Play_Rush @0x1a9de9`, `Play_Release @0x1a9e61`) and `QTEElementTiming` set 225 (`render/timing-paint.js`) are statically wired, not reached in Ep 1 Room 1 (`NOT-TESTED` live).
- **Puzzle Minigames (`core/minigames/minigame.js`, ops 225..233)**:
  - `Lockpick` (Form 8), `Scratch` (Form 10), `Keypad` (Form 11), `RollNumber` (Form 12), `DialLock` (Form 13): local implementations exist; not reached in Ep 1 Room 1 (`NOT-TESTED` live).
  - `MiniGame_Jigsaw` (`Form 9`, op 226): **0 shipped script commands** in game scripts (dead puzzle op statically).
  - `MiniGame_PassDecode` (`Form 42`, op 233): present only in `theater` binary (`@T 0x1fd9b4`), absent from main binary `1..41` ID block.
- **Debate / Talent (`Form 23`, `render/inplay-art.js`)**: `roP6TalentVisible` omits `_sgSkipBut` control visibility; not reached in Ep 1 Room 1 (`NOT-TESTED` live).
- **Inventory (`Form 14`, `render/inventory-painter.js`)**: `passface` rendering stays refused; not reached in Ep 1 Room 1 (`NOT-TESTED` live).
- **Offline Server (`core/offline-server.js`)**:
  - `theatreFlag` covers 5 vs 6 regions; `ROP6-B24` patch policy applied.
  - Reload caveat: in-memory shop/cash transactions (like `CashShop` minted keys `53500` in session) live in the runtime offline server instance rather than persistent storage across full page reloads unless tied into the save archive.

### 3.3 Static Marker & Stub Scan (`rg -n` Across `src/packs/rop6/`)

| Pattern | Hits | Exact Locations & Classification |
| --- | ---: | --- |
| `strokeRect` | **7** | [index.js:4422, 4435](../src/packs/rop6/index.js#L4422-L4435) (Console dialog/input wireframes), [index.js:5830](../src/packs/rop6/index.js#L5830) (`rop6PpRect` helper), [play-overlay.js:221, 230](../src/packs/rop6/render/play-overlay.js#L221-L230) (live CI `TWIN_EDGE` debug hitboxes + empty popup frame), [ui-art-host.js:871](../src/packs/rop6/render/ui-art-host.js#L871) (`RecommendMenu` wireframe box), [ui-art-host.js:1028](../src/packs/rop6/render/ui-art-host.js#L1028) (`Theater` fallback panels). |
| `TWIN_EDGE` / `TWIN_FILL` | **6 / 6** | [shop-paint.js:19-20, 131](../src/packs/rop6/render/shop-paint.js#L19-L131), [cash-shop-painter.js:13-14, 89](../src/packs/rop6/render/cash-shop-painter.js#L13-L89), [post-box-painter.js:11-12, 97](../src/packs/rop6/render/post-box-painter.js#L11-L97) — actively drawn on live screens (`P6-G13`). |
| `stand-in` | **43** | Present in comments and `art: 'stand-in'` fallback ops (`shop-paint.js`, `cash-shop-painter.js`, `post-box-painter.js`, `summary-paint.js:79`, `theater-paint.js`, `index.js`). |
| `placeholder` | **2** | Doc comments only ([mission.js:97](../src/packs/rop6/ui/mission.js#L97), [offline-server.js:1818](../src/packs/rop6/core/offline-server.js#L1818)). |
| `TODO` / `FIXME` | **0 / 0** | Clean. |
| `refused:` | **131** | Structured dataset/telemetry refusal tags across `index.js` & subsystems. |

### 3.4 Audio, Save Persistence, Dual-Mode & Responsive Layout Checks

- **Audio (`core/audio.js`)**: `13,455` lookup rows across `BGM{0}`, `FX{0,1,2}`, `VOICE{0,1}` (`12,982` `.mp3` assets staged). BGM (`s471.mp3` Title, `s472.mp3` MainMenu), SFX clicks, Options sample previews, and Ep 1 character voices all play cleanly; only Title -> MainMenu exit emits a benign aborted XHR/fetch on `s471.mp3` (`P6-G23`).
- **Save / Reload Persistence**: Manual Save (`InGameMenu`) persists cleanly across fresh page reloads (`▶ 이어하기` shown at MainMenu -> reloads straight back into Ep 1 room exploration: `14b-continue.png`). Note manual Save provides zero visual confirmation banner/toast (`P6-G24`), and Load Confirmation has broken geometry (`P6-G03`).
- **Dual-Mode (`patched` vs `strict-original`)**: Both modes boot cleanly with 0 console/page errors (`14a-strict-mainmenu.png`, `14b-strict-ep1.png`). UI/rendering defects (`P6-G01..P6-G27`, excl. `G05`/`G10`) reproduce in both modes because they live in the host renderer/router/UI layers rather than `ROP6_PATCH_CATALOG`.
- **Responsive Mobile (`412x915`, `844x390`) & `ScreenRate`**: Because `#game` / `rop6ApplyFullView` locks canvas proportions to `5:3` without viewport scaling (`P6-G22`), portrait mobile (`412x915`) renders gameplay in a `412x247` strip leaving ~73% blank vertical page height and <8px sub-legible menu labels (`15a-mob-portrait-title.png`..`15d-mob-portrait-ep1.png`), while landscape (`844x390`) stays pillarboxed at `650x390` even after tapping `화면 전체` (`16a-mob-land-53.png`, `16b-mob-land-full.png`).

---

## 4. 결함 상세 목록 (Defect Register — P6-G01 .. P6-G27)

### P6-G01 `[P1]` — MainMenu Modal Popups (`rop6PopupPaint`) Never Render or Receive Input (Softlocks Options `기본 설정으로`)
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Modal Rendering / Input Softlock
- **Symptom & Pure Player Repro**:
  1. On MainMenu (`?game=6`), click top-left gear icon (`환경설정`).
  2. Click `기본 설정으로`.
  3. Repeat any further clicks (`예`/`아니오`, `X`, tabs) — screen appears frozen on `OptionMenu` (`08e-opt-default-softlock.png`, Pass-1 `17e-opt-default-softlock.png`) while `Options` is permanently locked behind an invisible modal (`screenAfterClose: "options:dirty"`). Also affects `voice-ask`, notice, and medal popups triggered from MainMenu.
- **Visual Observation**: Compare In-Game `기본 설정으로` (`17a2-opt-default-popup.png` — renders modal properly) vs MainMenu `기본 설정으로` (`08e-opt-default-softlock.png` — zero popup painted, Close `X` locked out).
- **Root Cause**:
  - `rop6ApplyOptionIntent` (`option-popup-open`) sets `rop6Ov.popupOpt` and calls `rop6PopupOpen(...)` ([index.js:2612](../src/packs/rop6/index.js#L2612)), while `OptionMenu.tap` blocks all underlying clicks whenever `st.popup` is active ([options.js:498, 529](../src/packs/rop6/ui/options.js#L529)).
  - However, `rop6PopupPaint(pop)` is ONLY invoked inside `tickPlayFrame()` / `tickTalentFrame()` ([index.js:9599, 9627-9628](../src/packs/rop6/index.js#L9599-L9628)), NEVER in `mode === 'mainmenu'` ([index.js:9610-9621](../src/packs/rop6/index.js#L9610-L9621)), and `onPointerUp` at `mode === 'mainmenu'` ([index.js:8420-8438](../src/packs/rop6/index.js#L8420-L8438)) routes straight to `rop6HubTap` without checking `rop6Ov.popup`!
- **Canonical Structural Fix Blueprint**: Route `rop6Ov.popup` input and painting through a single shared overlay dispatcher called identically in `mainmenu`, `episode`, and `play` modes (`rop6PaintActiveOverlays()` + `rop6TapActiveOverlays()`), eliminating mode-specific popup omissions.

### P6-G02 `[P1]` — In-Game Options -> `메인메뉴로` -> `예` Drops `{ exitMain: true }` and Never Exits Gameplay
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: State Navigation / Broken Exit
- **Symptom & Pure Player Repro**:
  1. Start Ep 1, click Pause (`||`) -> `환경설정` (`11k-tab-option.png`) -> `메인메뉴로`.
  2. Click `예` on `"메인 화면으로 돌아가시겠습니까?"` (`20e-option-exitmain-popup.png`).
  3. Dialog closes, leaving the player stuck inside `OptionMenu` in `play` mode (`state:'play'`).
- **Visual Observation**: Confirmation popup paints cleanly (`20e-option-exitmain-popup.png`), yet confirming `예` fails to transition to `mainmenu`; combined with `P6-G06` (`11k-tab-option.png` hiding `X`), pointer players lose the close button too.
- **Root Cause**:
  - `rop6HandleOverlayPopupClose` ([play-overlay.js:1041-1046](../src/packs/rop6/render/play-overlay.js#L1041-L1046)) calls `applyOptionIntent(n, screen)` inside `for (const n of screen.answerPopup(close.confirm === true))`, **discarding the returned `{ exitMain: true }` object** ([options.js:544](../src/packs/rop6/ui/options.js#L544)).
  - Only `rop6PpMenuModeTapAt` handled `exitMain -> rop6EnterMainMenu()` ([index.js:6548-6554](../src/packs/rop6/index.js#L6548-L6554)), whereas confirmation popups resolve through `rop6HandleOverlayPopupClose`.
- **Canonical Structural Fix Blueprint**: Return/forward `onOptionAction(res)` from `rop6HandleOverlayPopupClose` (or handle `{ exitMain }` / `{ closed }` uniformly in a single `applyOptionResult` state-transition helper shared by direct tap and popup-confirm paths).

### P6-G03 `[P1]` — In-Game `Load` Confirmation Popup Renders at `(0,0)` With Offscreen `예` Button & Clipped Text
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Modal Geometry / Unusable Control
- **Symptom & Pure Player Repro**:
  1. Inside Ep 1 (`play` mode) after saving once, open Pause (`||`) and click `불러오기`.
  2. Look at the confirmation dialog (`11m-load-confirm.png`, Pass-1 `13d-load-popup.png`).
- **Visual Observation**: Center dialog frame paints completely empty dark grey while truncated `"겠습니까?"` and a single `"아니오"` button float in the top-left corner at `(0, 0)`, pushing `"예"` offscreen/unreachable (`11m-load-confirm.png`).
- **Root Cause**:
  - Verified against native `CommonPop::ShowForm @0x18f794 -> @0x18f7ce`: native calls `cflUi::SetFormPos(form, 1)` (`CENTER`, `(640, 384)`) because Form 3 (`1_2.bin`) uses center-relative offsets (`-404, -100`).
  - Port `rop6OpenSaveLoadConfirm` ([play-overlay.js:461-472](../src/packs/rop6/render/play-overlay.js#L461-L472)) calls `showRoP6Popup({ mount, kind: 'only', short: 1, hideCancel: false, text })` **without passing `origin`**.
- **Canonical Structural Fix Blueprint**: Compute default centered form origin `(640, 384)` inside `showRoP6Popup` whenever `origin` is omitted (derived directly from Form 3 header/design dimensions), rather than requiring every caller to supply `(640, 384)`.

### P6-G04 `[P1]` — Cold-Fetch `blobs-pending` Race Drops 1st Tap on `인물`/`수집품`/`Shop Link` & Locks `회색 극장` Behind **15 Consecutive Clicks**
- **Status**: `[V2-RECLASSIFIED]` (`P1` — Pass-2 upgraded Theater severity/scope from 1-retry hiccup to 15-click serialized lockout)
- **Category**: Async Initialization Race / Broken Navigation
- **Symptom & Pure Player Repro**:
  1. Save in Ep 1, reload to Saved MainMenu (`hub:10:epi0`, `12a-mainmenu-saved.png`), click `인물` or `수집품` once — 1st click drops; 2nd click mounts.
  2. Click `회색 극장` `(1150, 446)` repeatedly — **Pass-2 proved across 3 independent fresh sessions** (`verify_theater_r2_report.json` `theaterTaps[1..15]`, `ep1_deep_and_theater_report.json`, `quick_probe_report.json`) that clicks `1..14` ALL fail with `tap:hub:rop6-theater-blobs-pending`, fetching only **ONE** form blob per click (`tap 1 -> 42:r ... tap 14 -> 55:r`), until **tap 15** enters `theater:43` (`13b-theater-story.png`)!
  3. Open `상점` -> select `복장 변경` -> click `바로가기` (Pass-1 `07e-shop-char-after.png`) -> drops onto MainMenu instead of `CharacterMenu`.
- **Visual Observation**: Real players tapping `회색 극장` once (or waiting 3s and tapping again) see zero response until 15 rapid clicks complete (`13a-theater-tap1.png`).
- **Root Cause**:
  - `rop6EnterMainMenu` ([index.js:4689-4695](../src/packs/rop6/index.js#L4689-L4695)) prefetches only Forms `36, 29, 25, 26`, omitting `Form 20` (`CharacterMenu`, idx `19`), `Form 21` (`CollectionMenu`, idx `20`), and Theater `Forms 43..56` (`42..55`).
  - `rop6TmEnsure()` ([index.js:5291-5297](../src/packs/rop6/index.js#L5291-L5297)) checks `42..55` in sequence and returns `{ refusal: 'rop6-theater-blobs-pending' }` **inside the loop on the first unready form**, issuing only a single fetch per click instead of pre-warming or awaiting all 14 forms atomically.
- **Canonical Structural Fix Blueprint**: Await `fetchFormAsync` (`Promise.all` for `42..55` / pending target intent mounted atomically on resolution) and pre-warm Forms `19, 20, 42..55` alongside MainMenu entry so user navigation succeeds on tap 1.

### P6-G05 `[P1]` — Pass-1 Claim: MainMenu `회색 극장` Visual-vs-Hitbox Desync (`m.hub.visible` Omission)
- **Status**: `[V2-REJECTED-NATIVE]` (False Attribution / Native Gate Parity)
- **Category**: Rejected Pass-1 Claim (Disproved Live + Native)
- **Pass-1 Assertion vs Pass-2 Disproof**:
  - Pass-1 claimed `m.hub.visible` omits `m_pnlTouch_MistTheaterBtn` whenever saved MainMenu runs `hub:10:epi0`, causing taps at `(1150, 445)` to miss (`hit: ""`).
  - **Pass-2 Live & Native Disproof**: Native `MainMenu::__Init` (`orig @0x191312` reads `[GS+0x328]` `theatre_onoff`, setting bit `0x40` only when `> 0`) intentionally hides `MistTheaterBtn` when fresh 0% progress (`theatre_onoff == 0`, `04-mainmenu-fresh.png`). Once progress unlocks (`hub:10:epi0`, `12a-mainmenu-saved.png`), Pass-2 proved `MistTheaterBtn` **IS present in `m.hub.visible` (`hub:10`)** and captures tap 1 immediately (`tap:hub:rop6-theater-blobs-pending`, never `hit: ""`). Every observed refusal was `P6-G04`!

### P6-G06 `[P1]` — `InGameMenu` (`Form 17`) Opens With Blank Right Pane & Hides Parent Chrome Over Submenus
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Rendering / Native UI Parity
- **Symptom & Pure Player Repro**:
  1. During Ep 1 gameplay, click Pause (`||`) (`11a-menu-open.png`).
  2. Click any submenu tab (`임무`, `줄거리`, `인물`, `수집품`, `환경설정`).
- **Visual Observation**:
  - Opening `InGameMenu` leaves the entire right 2/3 blank (`11a-menu-open.png`), whereas selecting any tab hides the left `InGameMenu` rail, Save, Load, tab switcher, and on Option even `X` (`11b-tab-mission.png`, `11e-tab-character.png`, `11h-tab-collection.png`, `11k-tab-option.png`).
- **Root Cause**:
  - Verified against native `libmyst2.original.4a6c17d3.arm32` `InGameMenu::Draw @0x1785b4`: native draws its active `[r0, #0x1dc]` child form **first** (`blx r3`) and then tail-branches `b.w #0x1ba310` (`cflUiForm::Draw`) to render Form 17 chrome/tabs **over** the child (auto-selecting initial tab on open).
  - Port `rop6PpMenuPaint` ([index.js:6783](../src/packs/rop6/index.js#L6783)) **early-returns** when `rop6PpMenuMode` is active, never painting Form 17 chrome on top, and leaves `rop6PpMenuMode === null` on open.
- **Canonical Structural Fix Blueprint**: Auto-open the default tab on `InGameMenu` entry and paint the child mode first, followed by Form 17 rail/tab/Save/Load/Close chrome over the child margin, matching `InGameMenu::Draw @0x1785b4`.

### P6-G07 `[P1]` — `ShopMenu` (`Form 30`) Buy Confirmation Popup Is an Unclosable Blank Dark Box (Softlock)
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Softlock / Stub Renderer
- **Symptom & Pure Player Repro**:
  1. Open `상점` -> select `에피소드패키지` (`05c-shop-slot2.png`) -> click `구매하기`.
  2. Attempt to confirm, cancel, or close the popup (`05d-shop-buypopup.png`).
- **Visual Observation**: Screen dims behind a center rectangle `{ x: 340, y: 234, w: 600, h: 300 }` filled `#20262e` with `#8a94a0` border — **completely devoid of title, message text, Yes/No, or X buttons** (`05d-shop-buypopup.png`).
- **Root Cause**:
  - `paintCiCanvasOp` ([play-overlay.js:224-232](../src/packs/rop6/render/play-overlay.js#L224-L232)) handles `o.op === 'popup'` by drawing two bare rectangles with zero text or interactive Form 3 buttons ([shop-paint.js:133-142](../src/packs/rop6/render/shop-paint.js#L133-L142)). Native `ShopMenu::PopupCB_BuyConfirm @0x174ca0..0x174cc0` uses Form 3 `CommonPop` callbacks (returning early only on invalid `-1`/`-2` price codes).
- **Canonical Structural Fix Blueprint**: Route `ShopMenu` popups through the canonical Form 3 `CommonPop` renderer/controller (`showRoP6Popup`) instead of a custom blank rectangle op in `paintCiCanvasOp`.

### P6-G08 `[P1]` — `ShopMenu` -> `회색 극장` -> `바로가기` Bounces Back to MainMenu (`target === 'theater'` Unhandled)
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Broken Navigation Routing
- **Symptom & Pure Player Repro**:
  1. Open `상점` -> click `회색 극장` -> click `바로가기`.
  2. Shop closes and lands on MainMenu (Pass-1 `07d-shop-theater-after.png`) instead of opening Mist Theater.
- **Visual Observation**: `07d-shop-theater-after.png` returns directly to MainMenu.
- **Root Cause**:
  - `rop6CiIntent` `shop-close` handler ([index.js:4536-4544](../src/packs/rop6/index.js#L4536-L4544)) checks only `it.target === 'episode'` and `it.target === 'character'`, falling through to `rop6HubBack(); return { closed: 'shop' }` when `it.target === 'theater'`. (Native `libmyst2.theater` `@0x1c728c` transitions into `TheaterDataManager::LoginTheaterMode`; `original` `@0x175278` shows `OnlyText` popup `@0x18f980`.)
- **Canonical Structural Fix Blueprint**: Handle `it.target === 'theater'` cleanly inside `rop6CiIntent` (`rop6HubBack(); return rop6TmEnter();` in Theater-enabled mode, or localized OnlyText popup in `strict-original`), matching `ShopMenu::CheckClose`.

### P6-G09 `[P1]` — `BackLogMenu` (`Form 29`) Missing Dim Backdrop & Close UI, Bleeds Talk Buttons & Leaks Stale Talk Hits
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Visual Legibility / Input Leakage
- **Symptom & Pure Player Repro**:
  1. During Ep 1 dialogue (`Form 2`), open `대사록` (`BackLogMenu`).
  2. Observe background/footer and click inside dialogue/control positions (`10j-backlog.png`).
- **Visual Observation**: White backlog lines paint directly over the bright room with no dark dim backdrop, no top-left `X` button, and Talk HUD controls (`|>`/`≡`/`건너뛰기`) bleeding at the bottom beside `닫기` (`10j-backlog.png`). Stale `rop6TalkHits` traps clicks across overlay boundary.
- **Root Cause**:
  - Backlog painter omits full-screen dim overlay and dedicated Form 29 close chrome while leaving underlying `EventTalk` buttons painted/hit-registered while `backlog` is mounted.
- **Canonical Structural Fix Blueprint**: Paint `BackLogMenu` as a true modal layer (dim backdrop + Form 29 frame + close control) and suspend/clear `EventTalk` HUD draw & hit-test arrays while backlog modal is active.

### P6-G10 `[P1]` — Pass-1 Claim: `MainMenu` `▶ 이어하기` Hitbox (`y: 151..239`) Misaligned Above Visual Button (`y: 240..300`)
- **Status**: `[V2-REJECTED-NATIVE]` (False Positive — Hitbox Matches Visual Red Chrome)
- **Category**: Rejected Pass-1 Claim (Disproved Live)
- **Pass-1 Assertion vs Pass-2 Disproof**:
  - Pass-1 clicked `(1140, 264)`, received `hit: ""`, and claimed the rendered `▶ 이어하기` button sat at `y: 240..300` below its `y: 151..239` hitbox.
  - **Pass-2 Visual & Geometry Disproof**: Directly inspected `12a-mainmenu-saved.png` and [1_24.bin] layout: the visually rendered red `▶ 이어하기` button ACTUALLY sits at `y = 156..234` (`1024, 156, 242x78`), aligned 1:1 with `m_pnlTouch_ContinueBtn` (`1019, 151, 261x88`). Clicking `(1145, 195)` hits `tap:hub:continue` immediately and enters gameplay; `y = 264` was empty cloud sky underneath the button.

### P6-G11 `[P1]` — `TitleMenu` Draws `기기 이전하기` (`AccountLoadBtn`) Despite Flag `0` & `AllOver` Swallows Its Clicks
- **Status**: `[V2-RECLASSIFIED]` (`P1` — Pass-2 identified native flag-0 visibility mismatch alongside `AllOver` input swallow)
- **Category**: Visibility Parity / Input Swallow
- **Symptom & Pure Player Repro**:
  1. On Title (`01-title.png`), observe bottom-left `기기 이전하기` and click `(100, 695)`.
  2. Game ignores `AccountLoadMenu` (Form 34) and treats every click as `AllOver`, advancing straight to `ScreenRateMenu` (`02-screenrate-53.png`).
- **Visual Observation**: `01-title.png` visibly renders `기기 이전하기`, yet clicking it jumps to `ScreenRateMenu`.
- **Root Cause**:
  - **Pass-2 Native Audit**: `TitleMenu::OnConstruct @0x17d618` hides `[r4, #0xd0]` (`AccountLoadBtn`), and `TitleMenu::__ComplateTitleAppear @0x17e66a..0x17e68c` checks `ldrb r3, [ServerData, #4]` (`account_portability_active_flag`) before showing it! Because [offline-server.js:108](../src/packs/rop6/core/offline-server.js#L108) sets `"account_portability_active_flag": 0`, natively `기기 이전하기` **stays hidden** offline.
  - Meanwhile port `boot.js` checks only static `idWord & 0x8000` (rendering the button visibly), while [index.js:8409-8412](../src/packs/rop6/index.js#L8409-L8412) routes any Title click straight through `AllOver` without checking `m_sgAccountLoadBtn`.
- **Canonical Structural Fix Blueprint**: Gate `m_sgAccountLoadBtn` visibility on `account_portability_active_flag` (`TitleMenu::__ComplateTitleAppear @0x17e672`) so disabled offline builds hide it like native, and dispatch Title taps in front-to-back child order when enabled.

### P6-G12 `[P1]` — Empty Field Exploration Tap Re-Fires `21000` (`mapFirstScript`) & Spawns Persistent Overlapping Mission Banner
- **Status**: `[V2-CONFIRMED]` (`P1`)
- **Category**: Script Loop / Stuck Overlay
- **Symptom & Pure Player Repro**:
  1. Complete Ep 1 intro dialogue until room exploration (`10c2-ep1-room1-hud.png`).
  2. Click any empty non-hotspot area (floor/bed/curtain).
  3. Block `21000` re-fires and spawns the `"쓸만한 담배 꽁초를 찾아라 / 정은창의 숙소"` banner permanently across the center of field and dialogue (`10d-field-miss-21000.png`, `10r2-station-hud.png`).
- **Visual Observation**: Middle strip of viewport is blocked by semi-transparent Mission banner over gameplay & dialogue (`10r2-station-hud.png`).
- **Root Cause**:
  - When `play.status === 'done'` and a tap misses field objects/HUD, [index.js:8707, 8725](../src/packs/rop6/index.js#L8707) unconditionally calls `play.mapFirstScript()` instead of restricting `RunMapFirstScript` (`IngameMain::LoadIngameState @0x177610`) to map entry/resume transitions only, and `EventMapMission` (`Form 6`) fails to auto-dismiss cleanly once exploration stabilizes.
- **Canonical Structural Fix Blueprint**: Remove `play.mapFirstScript()` from empty field-miss pointer clicks (run `mapFirstScript` only on state entry/map load), and give `EventMapMission` (Form 6) its native fade/close lifetime so it cannot remain wedged over field/dialogue.

---

### P6-G13 `[P2]` — Cyan Debug Hitbox Outlines (`TWIN_EDGE` `#7fb2d9`) Rendered Live on `ShopMenu`, `CashShopMenu`, and `PostboxMenu`
- **Status**: `[V2-CONFIRMED]` (`P2`)
- **Category**: Debug Overlay Leak
- **Symptom & Pure Player Repro**: Open `상점`, `+` (`CashShop`), or `우편함` from MainMenu.
- **Visual Observation**: Visible 1px cyan wireframe rectangles (`rgba(120,200,255,0.55)` / `#7fb2d9`) surround every interactive tile, `X`, `?`, `+`, `바로가기`, `자세히 보기`, and empty banner region (`06a-cashshop.png`, `07-postbox.png`, `05a-shop.png`).
- **Root Cause**:
  - `planRoP6ShopMenu` ([shop-paint.js:19-20, 128-132](../src/packs/rop6/render/shop-paint.js#L19-L132)), `planRoP6CashShopMenu` ([cash-shop-painter.js:13-14, 86-90](../src/packs/rop6/render/cash-shop-painter.js#L13-L90)), and `planRoP6PostboxMenu` ([post-box-painter.js:11-12, 94-98](../src/packs/rop6/render/post-box-painter.js#L11-L98)) push `op: 'twin'` entries unconditionally, and `paintCiCanvasOp` ([play-overlay.js:219-223](../src/packs/rop6/render/play-overlay.js#L219-L223)) always strokes them on screen.
- **Canonical Structural Fix Blueprint**: Stop emitting `op: 'twin'` in production paint plans (or gate diagnostic outlines strictly behind explicit inspect-only debug mode, never default player rendering).

### P6-G14 `[P2]` — Offline Wireframe & Stand-In Surfaces (`MainMenu` Cards, `Shop` Banner, `Theater` Forms `43..56`, Unlabelled `Summary` Tab `tab0Act`)
- **Status**: `[V2-RECLASSIFIED]` (`P2` — Pass-2 expanded Theater `44..47, 50` wireframes & corrected `Summary` `scrollNext` misidentification to `tab0Act`)
- **Category**: Missing Art / Wireframe Placeholder
- **Symptom & Pure Player Repro**: Inspect `MainMenu` (`에피소드 선택`/`상점`), `Shop` left banner, `회색 극장` (`43..47, 50`), and `Summary` bookmark tab (`1182, 166`).
- **Visual Observation**:
  - MainMenu cards are transparent wireframes with red strips over Seoul Station (`04-mainmenu-fresh.png`), and grey `"1부 진행중 | ..."` blends poorly into sky clouds (`12a-mainmenu-saved.png`).
  - Shop left panel `m_pnlBannerArea` is blank `#1c2630` and overlaps red `X` edge (`05a-shop.png`).
  - `Theater` Forms `43..47, 50` render hardcoded `"theater N"` debug strings ([ui-art-host.js:1071](../src/packs/rop6/render/ui-art-host.js#L1071)), `#4a4a55` `strokeRect` frames, blank create card bars, and pale white `"0/100"`/`"0/500"` counters over white city BG (`13b-theater-story.png`..`13i-theater-create.png`).
  - **Pass-2 Correction on `Summary`**: Pass-1 misidentified the beige rectangle in `11c-tab-summary.png` as `scrollNext` (`950, 307`). Native `SummaryMenu::__Appear @0x15789a..0x1578dc` -> `__ChangeSelectedNode @0x156a52` natively hides `scrollNext` (`950, 307`) on the last unlocked node (`1부 01`); the blank beige rectangle at `(1182, 166)` is actually **`tab0Act` (`m_sgBookmarkBtn0_Act`) missing its episode numeral (`1`)** ([summary-paint.js:104, 145](../src/packs/rop6/render/summary-paint.js#L104-L145), `11c-tab-summary.png`).
- **Root Cause**:
  - `main-menu-painter.js:196` & `shop-paint.js:109-127` emit `offline: true` / `art: 'stand-in'` for EA web banners without local art fallbacks; `ui-art-host.js:871, 1020-1030, 1071` renders `strokeRect` fallbacks + `"theater N"` debug text; `summary-paint.js:145` stamps `tab0Act` without its bookmark index text.
- **Canonical Structural Fix Blueprint**: Bind local staged banner/thumbnail assets from `assets6/` for offline `MainMenu` and `Shop` cards, replace `strokeRect` fallbacks and `"theater N"` in `ui-art-host.js`, and draw bookmark episode labels inside `SummaryMenu` tabs.

### P6-G15 `[P2]` — `CashShop` Text Alignment, Bonus Wrap (`+15 / 00`) & Dark `자세히 보기`
- **Status**: `[V2-CONFIRMED]` (`P2` — Postbox `m_sgReceiveAllBtn` overlap split out cleanly into `P6-G25`)
- **Category**: Text Alignment / Line Wrap / Contrast
- **Symptom & Pure Player Repro**: Open `+` (`CashShop`) from MainMenu.
- **Visual Observation**:
  - `CashShop` (`06a-cashshop.png`): `+1500`, `+3500`, `+8000` break onto two lines (`+15 / 00`, `+35 / 00`, `+80 / 00`); `자세히 보기` renders dark crimson on `#101418`; cash balances align left instead of right/center.
- **Root Cause**:
  - `flushCiTextOps` ([play-overlay.js:236-248](../src/packs/rop6/render/play-overlay.js#L236-L248)) hardcodes `x = o.rect.x + 6` and `align: 0x11` (left) for EVERY CI text op, narrowing `m_pnlSlot*_BonusText` box wrap (`+15 / 00`) and misaligning balance slots.
- **Canonical Structural Fix Blueprint**: Carry native alignment (`align`/`slot`/style) per text op from Form 26/27 definitions into `flushCiTextOps` and honor `o.rect.w` centered/right anchors rather than hardcoded `x + 6`.

### P6-G16 `[P2]` — `MissionMenu` (`Form 18`) Header Overlaps Task Row 1
- **Status**: `[V2-CONFIRMED]` (`P2`)
- **Category**: Layout Collision
- **Symptom & Pure Player Repro**: During Ep 1 gameplay, open Pause (`||`) -> `임무` (`11b-tab-mission.png`).
- **Visual Observation**: `"1부. 어떤 남자"` and `"정은창의 숙소"` collide directly atop task row 1 (`"1. 쓸만한 담배 꽁초를 찾아라"`) at the top-center of the Mission panel (`11b-tab-mission.png`).
- **Root Cause**:
  - `mission.js:187-189` ([src/packs/rop6/ui/mission.js](../src/packs/rop6/ui/mission.js#L187-L189)) defines `m_sgBottomInfoAreaBG` at `{ x: -1, y: 0, w: 1285, h: 61 }` and `m_pnlLocationTextArea` / `m_pnlCurrentChapterArea` at `y: 14`, placing the bottom info bar at `y=0` right over row 1 (`y=20`) instead of anchoring it to bottom chrome (`y >= 707`).
- **Canonical Structural Fix Blueprint**: Read anchored Form 18 control positions (bottom strip anchored to `768 - 61`) cleanly instead of unanchored local `y: 0/14` coordinates.

### P6-G17 `[P2]` — `CharacterMenu` (`Form 20`) Missing Tab/Costume Labels, Info Portrait & Numeric `%`, Clipped `"전"`
- **Status**: `[V2-RECLASSIFIED]` (`P2` — Pass-2 proved 4+4 costume head/suit thumbnails DO paint; dynamic strings/tabs/`%` fail)
- **Category**: Missing Painter Hook / Text Drop
- **Symptom & Pure Player Repro**: Open `인물` from MainMenu (2nd tap after `P6-G04`) or Pause Menu; inspect Info tab and Costume tab.
- **Visual Observation**:
  - Info tab (Pass-1 `16b-character-info.png`): Only dark empty interior, `X` button, tab outlines, and bottom-clipped `"전"` (`전체 달성도` clipped, `%` missing, portrait & bio completely blank).
  - **Pass-2 Refinement on Costume Tab** (`11e-tab-character.png`, `11f-tab-character-costume.png`, `11g-tab-character-costume-next.png`): Contrary to Pass-1's `"unpainted character previews"` claim, `4+4` head/body preview sprites and `"기본 복장"` **do** paint and cycle cleanly; what fails is blank `정보`/`복장` tab labels, missing numeric `%` (`"전체 달성도   %"`), and dropped costume name labels.
- **Root Cause**:
  - `rop6VpfModeCostumePaint` ([index.js:7173-7199](../src/packs/rop6/index.js#L7173-L7199)) supplies only `strip` and `blitBlob` on `target` — **omitting `target.text`** — causing `paintOneCostumeOp` ([costume-paint.js:186-188](../src/packs/rop6/render/costume-paint.js#L186-L188)) to drop every dynamic string. `planCostumeInfoTab` also omits Info portrait drawing and `rateBg` (`x=309`) clips against `contentBg` (`x=460`).
- **Canonical Structural Fix Blueprint**: Implement queued `target.text` rendering in `rop6VpfModeCostumePaint` (mirroring `CollectionMenu`), paint Info-tab portrait sprites, and place `rateBg`/completion text inside Form 20's visible frame.

### P6-G18 `[P2]` — `CollectionMenu` (`Form 21`) Blank Category Tabs, Rows Overlapping Footer & `+100` Collision
- **Status**: `[V2-CONFIRMED]` (`P2`)
- **Category**: Missing Labels / List Overflow
- **Symptom & Pure Player Repro**: Open `수집품` from MainMenu or Pause Menu; inspect top tabs (`도전 과제`) and switch to `아트워크`/`사운드`.
- **Visual Observation**:
  - Category tabs across top are blank grey/tan buttons with only red `NEW` badges; `"보상"` and `"+100"` collide right-side (`11h-tab-collection.png`, `11i-tab-collection-scrolled.png`).
  - In `아트워크`/`사운드` (`11j-tab-collection-artwork-tab.png`), list row 5 (`--수집하지 못한 항목--`) renders straight over `"아트워크 수집율 0% (0/30)   전체 수집율 9% (26/262)"`.
- **Root Cause**:
  - `planRoP6CollectionPaint` ([collection-paint.js](../src/packs/rop6/render/collection-paint.js)) emits tab sprites without sub-category tab text ops and renders list rows without clipping above the footer band (`y < 690`).
- **Canonical Structural Fix Blueprint**: Clip Collection list row drawing strictly to the list panel viewport (`ctx.clip()` above footer `y < 690`) and emit localized sub-category tab label text + cleanly separated reward column bounds.

### P6-G19 `[P2]` — `OptionMenu` (`Form 22`) Blank Network User ID, Dead Account Fields & Low-Contrast Unbacked UI (Native Color Match)
- **Status**: `[V2-RECLASSIFIED]` (`P2` — Pass-2 proved `#4b5868`/`#818fa1` match native `@0x17ac8a`/`@0x17ac0c`; real bugs are blank User ID, dead Account inputs & missing chrome/BG)
- **Category**: Incomplete Form Wiring / Contrast
- **Symptom & Pure Player Repro**: Open `환경설정` from MainMenu or Pause Menu and visit all 4 tabs (`08a-opt-game.png`, `08c-opt-network.png`, `11k-tab-option.png`).
- **Visual Observation**:
  - `네트워크` `유저 아이디` box is blank (`08c-opt-network.png`); `계정설정` renders non-interactive greyed account fields; standalone Options omits `MainMenuState::DrawBGSprite @0x191b48` frame polish and center boxes appear nearly black (`#4b5868` on `#0a0c0e`).
- **Root Cause**:
  - **Pass-2 Native Audit**: Disassembly of `OptionMenu::OnDraw_GameOption_CenterText @0x17ac8a-92` confirms `0xff4b5868` and `OnDraw_GameOption_Title @0x17ac0c-10` confirms `0xff818fa1` match `options-paint.js:68` natively. The genuine port omissions are blank offline `유저 아이디` string rendering, unbacked dark background/standalone backdrop, and non-functional Account fields (`options` mounts immediately dirty).
- **Canonical Structural Fix Blueprint**: Render explicit offline status inside `유저 아이디`, paint Form 22's full backdrop/plate framing (matching `@0x191b48`), and track dirty state only upon genuine value changes.

### P6-G20 `[P2]` — `EpisodeMenu` (`Form 28`) Omits Numeric `%` Next to `"음성 있음 / 에피소드 달성도"` (Ep 6 Card Not Dark)
- **Status**: `[V2-RECLASSIFIED]` (`P2` — Pass-2 disproved "near-black Ep 6 card" as mid-fade capture artifact; missing numeric `%` confirmed)
- **Category**: Missing Telemetry Text
- **Symptom & Pure Player Repro**: Open `에피소드 선택`, switch to Ep 6 (`6부. 회색 도시로`) and wait for `rop6EpisodeTrans === 'idle'` (`09b-ep6-settled.png`), plus inspect `단편 극장` (`09c-short-tab.png`).
- **Visual Observation**:
  - **Pass-2 Correction**: Settled `6부. 회색 도시로` renders bright crisp monochrome tombstone artwork (`09b-ep6-settled.png`) — Pass-1's dark `19a-ep6.png` was captured mid-fade transition.
  - However, top-right displays `"음성 있음 / 에피소드 달성도"` with zero percentage value (`0%` missing on all Episode & Short Theater screens: `09b-ep6-settled.png`, `09c-short-tab.png`).
- **Root Cause**:
  - `rop6PaintEpisodeArt` ([ui-art-host.js:365-400](../src/packs/rop6/render/ui-art-host.js#L365-L400)) omits drawing `m_pnlEpisodeCompRate_Text` (`%d%%` via native `@0x18aa6e` `0x7b2160` -> `UIHelper_ImageFont::Draw @0x1874c4`).
- **Canonical Structural Fix Blueprint**: Compute and paint the episode completion percentage string via `UIHelper_ImageFont` beside `"음성 있음 / 에피소드 달성도"` inside `rop6PaintEpisodeArt`.

### P6-G21 `[P2]` — Raw Developer Challenge Toast `"도전 과제 0 (1/1)"` & Stale Hotspot Text Over Exploration
- **Status**: `[V2-CONFIRMED]` (`P2`)
- **Category**: Unlocalized Debug String / Stale State
- **Symptom & Pure Player Repro**:
  1. Start Ep 1 across Desktop, `strict-original`, or Mobile — top-center pops `"도전 과제 0 (1/1)"` (`10a-ep1-opening.png`, `14b-strict-ep1.png`, `15d-mob-portrait-ep1.png`, `16d-mob-land-ep1.png`).
  2. Examine an object on the field and resume idle exploration — examine text lingers faintly behind field/Pause menu (`10r2-station-hud.png`, `11a-menu-open.png`).
- **Visual Observation**: Raw numeric ID toast `"도전 과제 0 (1/1)"` and lingering examination text (`"두꺼운 커튼을 겹겹이 쳐 놓았다."` / `"차나 커피를..."`) over exploration.
- **Root Cause**:
  - `tickChallengeToast` ([index.js:9324](../src/packs/rop6/index.js#L9324)) hardcodes template string `` `도전 과제 ${last.id}${prog ? ` (${prog})` : ''}` `` instead of resolving localized trophy titles from `SET_16`/collection tables; `boot.js:2252` pushes `published.print?.text` into `texts` without clearing when field exploration resumes.
- **Canonical Structural Fix Blueprint**: Resolve actual challenge title from shipped tables in `tickChallengeToast`, and clear printed dialogue/narration buffers when transitioning back to idle field exploration (`status === 'done'`).

### P6-G22 `[P2]` — `ScreenRate` (`화면 전체` vs `5:3 비율`) Toggle Has No Visual Effect + Sub-9px Mobile Text
- **Status**: `[V2-CONFIRMED]` (`P2`)
- **Category**: Viewport Scaling / Mobile Readability
- **Symptom & Pure Player Repro**:
  1. Choose `화면 전체` on `ScreenRateMenu` on Desktop `1280x800` (`03-screenrate-full.png`) AND Mobile Landscape `844x390` (`16a-mob-land-53.png` vs `16b-mob-land-full.png`), plus Mobile Portrait `412x915` (`15a-mob-portrait-title.png`..`15d-mob-portrait-ep1.png`).
- **Visual Observation**: Desktop `1280x800` stays letterboxed `1280x768`, **Landscape `844x390` stays pillarboxed `650x390` (`x=97`, `cwFull=650`) even immediately after clicking `화면 전체`**, and Portrait `412x915` shrinks to `412x247` (`y=333.9`) leaving ~73% empty vertical bars and sub-8px unreadable text.
- **Root Cause**:
  - Native `GameSwitch::SetFullView @0x152fd8` instructs platform vtable `+0x18c` to switch between full-fill (`1`) and 5:3 aspect-fit (`2`).
  - Port `rop6ApplyFullView` ([index.js:2524-2561](../src/packs/rop6/index.js#L2524-L2561)) computes canvas bounds off the already `5:3`-constrained CSS box rather than expanding/fitting the viewport when `fullview === 1`.
- **Canonical Structural Fix Blueprint**: Allow `fullview === 1` to scale/fill the responsive host viewport container cleanly (especially wide ratios like `16:10` & `844x390`), and enforce legible portrait scaling/orientation prompt.

---

### P6-G23 `[P3]` — Title BGM `s471.mp3` HTTP Request Aborts (`net::ERR_ABORTED`) on Title Transition
- **Status**: `[V2-CONFIRMED]` (`P3` — confirmed via audio lifecycle inspection; `s471 -> s472` switch cancels active Title audio request)
- **Category**: Audio Network Lifecycle
- **Symptom & Pure Player Repro**: Boot `?game=6`, tap Title to advance to `ScreenRateMenu` / `MainMenu`, inspect browser `requestfailed` listener.
- **Visual Observation**: Non-visual; audio smoothly changes from `s471.mp3` to `s472.mp3` on MainMenu (0 console/page/HTTP>=400 errors in Pass-2).
- **Root Cause**: Stopping/replacing `<audio src="/assets6/audio/s471.mp3">` mid-stream/prefetch cancels the active HTTP range request, emitting `net::ERR_ABORTED` per session.
- **Canonical Structural Fix Blueprint**: Reuse/cache fetched BGM blobs or cleanly detach/abort preloads only after buffering rather than cancelling active media element requests mid-navigation.

### P6-G24 `[P3]` — In-Game Manual `Save` Gives Zero Visual Confirmation & CashShop `?` Help Button Is a Silent No-Op
- **Status**: `[V2-CONFIRMED]` (`P3`)
- **Category**: Missing Feedback / Unwired Stub
- **Symptom & Pure Player Repro**:
  1. Inside `InGameMenu`, click `저장하기` (Pass-1 `13c-save.png`, Pass-2 `11l-manual-save.png`).
  2. Inside `CashShop`, click `?` top-right (`06b-cashshop-help.png`).
- **Visual Observation**: Neither action paints any visual toast, dialog, or help overlay (`06b-cashshop-help.png`).
- **Root Cause**:
  - `onSaveLoad` `save` leg ([index.js:9591](../src/packs/rop6/index.js#L9591)) writes `canvas.dataset.rop6SaveLoad = 'save:ok'` with no user-visible popup/toast; `cashshop-help` ([index.js:4558-4563](../src/packs/rop6/index.js#L4558-L4563)) only writes `rop6ShopTap = 'cashshop:help'` because hub has no Tutorial overlay mount (unlike native `HelpBtn @0x17f099 -> Tutorial::Run @0x1548b8`).
- **Canonical Structural Fix Blueprint**: Display Form 3 `"저장되었습니다."` feedback upon manual save, and wire `cashshop-help` to open Form 36 `Tutorial` over the shared hub overlay pipeline.

---

### P6-G25 `[P2]` — `PostboxMenu` (`Form 27`) Draws Hidden `m_sgReceiveAllBtn` (`"선물"`) Under Duplicate `m_sgCashPointBG_1` (`🔑 0`) When Empty
- **Status**: `[V2-ADDED]` (`P2` — Newly diagnosed in Pass-2 via `07-postbox.png` + `PostboxMenu::OnConstruct @0x16bd42`)
- **Category**: Sprite Visibility / Visual Collision
- **Symptom & Pure Player Repro**: Open `우편함` from MainMenu when postbox has 0 gifts (`07-postbox.png`).
- **Visual Observation**: Top-right `"선물"` button (`m_sgReceiveAllBtn`) visibly paints underneath duplicate key badge `🔑 0` (`m_sgCashPointBG_1`) inside the same pill area, creating an overlapped muddled label.
- **Root Cause**:
  - Disassembly of native `PostboxMenu::OnConstruct @0x16bc4c..0x16bd4c` proves `[r4, #0xb8]` (`m_sgReceiveAllBtn` at `0x1309d2`) is explicitly hidden via `Show(0)` (`@0x16bd42-4c`) when constructed and only revealed when items exist.
  - Port `post-box-painter.js:37-39` ([post-box-painter.js:37-39](../src/packs/rop6/render/post-box-painter.js#L37-L39)) emits both `m_sgReceiveAllBtn` and `m_sgCashPointBG_1` unconditionally without gating `m_sgReceiveAllBtn` on `receiveAll` visibility.
- **Canonical Structural Fix Blueprint**: Suppress `m_sgReceiveAllBtn` sprite + touch twin when `postbox` is empty (`@0x16bd42`), showing `m_sgCashPointBG_1` (`🔑 0`) cleanly until items arrive.

### P6-G26 `[P2]` — `EventMapMission` (`Form 6` Banner) Lower Location Bar Renders Unreadable Dark Indigo (`#1c299c`) Over Dark Strip
- **Status**: `[V2-ADDED]` (`P2` — Newly discovered in Pass-2 via `10i-banner.png`, `10r2-station-hud.png` + `@0x16330c-12`)
- **Category**: Missing Skin / Unreadable Contrast
- **Symptom & Pure Player Repro**: View Form 6 Mission Banner during Ep 1 Room 1 exploration (`10i-banner.png`, `10r2-station-hud.png`).
- **Visual Observation**: `"정은창의 숙소"` (`_pnlMapName`) paints in dark indigo `#1c299c` directly over an unskinned dark `#1c1e22` charcoal lower bar, making location names nearly unreadable against the dark strip.
- **Root Cause**:
  - Native `EventMapMission::DrawMapName @0x16330c-12` uses color `0xff1c299c` because Form 6's `_sgMissionBack` renders a bright light-grey/white lower plate behind `_pnlMapName`. Port `talk-extras-painter.js` draws `_pnlMapName` with `0xff1c299c` over a dark charcoal fallback lower bar.
- **Canonical Structural Fix Blueprint**: Paint Form 6 `_sgMissionBack` native light lower-bar sprite plate under `_pnlMapName` (matching Form 6 art) so `#1c299c` location typography maintains full readability.

### P6-G27 `[P1]` — `Theater` (`Forms 43..47, 50`) Swaps `?`/`Edit` in Top Bar, Drops `Board` Header/Back, `Other` Content, `Edit` Action Bar & `Form 50` Labels
- **Status**: `[V2-ADDED]` (`P1` — Newly discovered in Pass-2 live inspection of Theater subforms `43..47, 50`)
- **Category**: Missing Subscreen Rendering / Broken Edit & Navigation Chrome
- **Symptom & Pure Player Repro**:
  1. Enter `회색 극장` (`43`, `13b-theater-story.png`) and click each bottom tab: `장면` (`44`, `13c-theater-scene.png`), `보관함` (`45`, `13d-theater-storage.png`), `게시판` (`46`, `13e-theater-board.png`), `•••` (`47`, `13f-theater-other.png`).
  2. Click Top-Right `Edit` (`13g-theater-edit.png`) or Red Story Create card (`Form 50`, `13i-theater-create.png`).
- **Visual Observation**:
  - Normal mode top bar (`13b, 13c`) draws `?` (`HelpBtn`, hidden in `theater.js:1463`!) at `(1071, 0)` while leaving `EditBtn` (`1167, 0`) blank red space.
  - **`Board` (`46`, `13e`) omits the entire red top header bar and `<` back button**, leaving `"theater 46"` floating over the sky (`0` table rows).
  - **`Other` (`47`, `13f`) renders an empty page** except top-right `🔑` with missing point count.
  - **`Edit` (`13g`) fails to show delete/move/select-all bottom controls**, painting `"••0"` directly over the normal `•••` tab.
  - **`Story`/`Scene`/`CreatePopup` (`43, 44, 50`) drop localized titles, create card labels, modal header, `"제목"` field label, and footer text** (`13i-theater-create.png`).
- **Root Cause**:
  - `paintTheaterChrome` ([ui-art-host.js:941-949](../src/packs/rop6/render/ui-art-host.js#L941-L949)) hardcodes `m_sgTopBar_HelpBtn` regardless of `editMode`, completely omits `m_sgTopBar_EditBtn` / `m_sgTopBar_EditConfirmBtn` / `m_sgBottomBar_Edit_*`, lacks Form 46 top-bar fallback sprite resolution & Form 47 content ops, omits Form 50 localized labels, and `rop6PaintTheaterArt` ([ui-art-host.js:1071](../src/packs/rop6/render/ui-art-host.js#L1071)) prints `"theater ${state?.screen}"` directly onto the top bar.
- **Canonical Structural Fix Blueprint**: Drive Theater chrome visibility directly from `theater.js` visible flags (mirroring `roP6TheaterHitCells`), wire Form 46/47/50 sprite+string ops from Theater blobs/tables, render edit toolbar controls during `editMode`, and replace `"theater N"` debug headers with localized form titles.

---

## 5. 2차 독립 검증 결과 (Independent Pass-2 Verification)

- **Verifier**: `fa-p6-v2` (Independent Pass-2 Adversarial Verifier)
- **Live Endpoint Verified**: `http://127.0.0.1:4180/?game=6` & `?game=6&patchMode=strict-original`
- **Artifacts Directory**: `screenshots`

### 5.1 Pass-2 Walkthrough Scope & Adversarial Re-Checks

1. **Full Player Click-Through Replay (`1280x800`)**: Booted cold from `localStorage.clear()`, verified Title (`Form 33`), ScreenRate (`5:3` vs `화면 전체`), Fresh MainMenu, Shop (`8` slots + Slot 2 softlock), CashShop (`?` HelpBtn no-op + bonus wraps), Postbox (`m_sgReceiveAllBtn` behind `🔑 0`), MainMenu Options (4 tabs + `기본 설정으로` softlock), Episode 1..6 (waiting for `rop6EpisodeTrans === 'idle'` on Ep 6), Short Theater (`단편 1` opening dialogue & exit flow), Ep 1 Room 1 (`Map 21` hotspots `21020..21140`) **cleared beyond Room 1 through `CITY OF MIST : PART 2` (`Map 133`) to `Map 1` `회색도시 2` (`서울역 광장` transition)**, BackLog (`Form 29`), In-Game Pause Menu + Mission/Summary/Character/Collection/Option + Load confirm (`Form 3`), and Escape Back-to-Launcher.
2. **Mist Theater Live Subforms (`Forms 43..47, 50`)**: Discovered across 3 fresh sessions that `rop6TmEnsure()` fetches only **1 Theater blob per user tap**, locking `회색 극장` behind **15 consecutive clicks**; executed real bottom-tab navigation across `Story (43)`, `Scene (44)`, `Storage (45)`, `Board (46)`, `Other (47)`, `Edit` toggle, and `Create Story Popup (50)`, visually inspecting every form live for the first time.
3. **Dual-Mode & Mobile Orientation Re-Verification**: Confirmed `?patchMode=strict-original` (`dataset.rop6PatchMode='strict-original'`), Mobile Portrait `412x915` (`412x247` canvas), and Mobile Landscape `844x390` (`650x390` pillarboxed even after actively clicking `화면 전체`!).
4. **Native ARM32 Cross-Check (`libmyst2.original.4a6c17d3.arm32`)**: Directly disassembled `TitleMenu` (`@0x17d618`, `@0x17e66a`), `MainMenu::__Init` (`@0x191312`), `ScreenRate` (`@0x152fd8`, `@0x178120`), `PostboxMenu::OnConstruct` (`@0x16bc4c`, `@0x16bd42`), `ShopMenu::PopupCB_BuyConfirm` (`@0x174ca0`), `InGameMenu::Draw` (`@0x1785b4`), `SummaryMenu` (`@0x15789a`, `@0x156a52`), `OptionMenu` (`@0x17ac0c`, `@0x17ac8a`), `CommonPop::ShowForm` (`@0x18f7ce`), and `EventMapMission` (`@0x16330c`).

### 5.2 Pass-1 vs Pass-2 Audit Ledger (`24` Pass-1 + `3` Added = `27`)

| Defect ID | Severity | Pass-2 Verdict | Key Pass-2 Evidence & Adversarial Finding |
| --- | :---: | --- | --- |
| `P6-G01` | `P1` | `[V2-CONFIRMED]` | `08e-opt-default-softlock.png`: invisible modal locks MainMenu Option `screenAfterClose: "options:dirty"`. |
| `P6-G02` | `P1` | `[V2-CONFIRMED]` | `play-overlay.js:1044` discards `answerPopup()` `{ exitMain: true }`; `11k-tab-option.png` also hides `X`. |
| `P6-G03` | `P1` | `[V2-CONFIRMED]` | `11m-load-confirm.png` + `CommonPop::ShowForm @0x18f7ce`: missing `(640,384)` origin pushes `예` offscreen. |
| `P6-G04` | `P1` | `[V2-RECLASSIFIED]` | **Upgraded scope**: `rop6TmEnsure()` takes **15 clicks** (1 blob/tap, `tap 1..14` fail `blobs-pending`) before opening `43`. |
| `P6-G05` | `P1` | `[V2-REJECTED-NATIVE]` | **False attribution**: pre-save hides per `@0x191312`; saved `hub:10:epi0` includes & hits `MistTheaterBtn` on tap 1. |
| `P6-G06` | `P1` | `[V2-CONFIRMED]` | `11a..11k` + `InGameMenu::Draw @0x1785b4`: native draws child then Form 17 chrome over it; port early-returns. |
| `P6-G07` | `P1` | `[V2-CONFIRMED]` | `05c -> 05d-shop-buypopup.png`: unclosable blank `#20262e` popup over Slot 2 buy. |
| `P6-G08` | `P1` | `[V2-CONFIRMED]` | `index.js:4536-4544` handles only `episode`/`character`; drops `target === 'theater'`. |
| `P6-G09` | `P1` | `[V2-CONFIRMED]` | `10j-backlog.png`: missing dim backdrop, Talk HUD bleeds beside `"닫기"`. |
| `P6-G10` | `P1` | `[V2-REJECTED-NATIVE]` | **False positive**: `12a-mainmenu-saved.png` & `1_24.bin` prove red button sits `y=156..234`, aligned 1:1 with hitbox (`y=264` was sky). |
| `P6-G11` | `P1` | `[V2-RECLASSIFIED]` | `01-title.png` draws `기기 이전하기` despite `account_portability_active_flag: 0` (vs native `@0x17e66a-8c` hide) & `AllOver` swallows taps. |
| `P6-G12` | `P1` | `[V2-CONFIRMED]` | `10c2 -> 10d / 10r2`: field miss tap re-fires `21000` (`index.js:8707,8725`), wedging Banner Form 6. |
| `P6-G13` | `P2` | `[V2-CONFIRMED]` | `05a, 05c, 05d, 06a, 07`: cyan `TWIN_EDGE` `#7fb2d9` outlines active across Shop/CashShop/Postbox. |
| `P6-G14` | `P2` | `[V2-RECLASSIFIED]` | MainMenu/Shop/Theater `43..47,50` stubs confirmed & expanded; `Summary` beige block is unlabelled `tab0Act` (`11c`), NOT `scrollNext` (hidden `@0x156a52`). |
| `P6-G15` | `P2` | `[V2-CONFIRMED]` | `06a-cashshop.png`: `+15 / 00`, `+35 / 00`, `+80 / 00` wrap & dark `자세히 보기`; Postbox overlap split to `P6-G25`. |
| `P6-G16` | `P2` | `[V2-CONFIRMED]` | `11b-tab-mission.png`: `"1부. 어떤 남자"` / `"정은창의 숙소"` collide over Task Row 1 (`mission.js:187-189`). |
| `P6-G17` | `P2` | `[V2-RECLASSIFIED]` | `11e/11f/11g`: 4+4 costume previews **do** render; tab labels, costume titles, Info portrait & `%` fail (`target.text` omitted). |
| `P6-G18` | `P2` | `[V2-CONFIRMED]` | `11h/11i/11j`: blank category tabs, `"보상+100"` overlap, Artwork/Sound row 5 over footer. |
| `P6-G19` | `P2` | `[V2-RECLASSIFIED]` | `08a/08c/11k`: `#4b5868` & `#818fa1` match native `@0x17ac8a`/`@0x17ac0c`; real gaps are blank `유저 아이디`, disabled Account, missing BG plate. |
| `P6-G20` | `P2` | `[V2-RECLASSIFIED]` | `09b-ep6-settled.png`: settled Ep 6 art is bright crisp tombstones (`19a-ep6.png` was mid-fade); numeric `%` omission confirmed (`@0x18aa6e`). |
| `P6-G21` | `P2` | `[V2-CONFIRMED]` | `10a/14b/15d/16d`: `"도전 과제 0 (1/1)"` toast (`index.js:9324`); lingering text over `10r2` & `11a`. |
| `P6-G22` | `P2` | `[V2-CONFIRMED]` | `03-screenrate-full` (`1280x768`), `16b-mob-land-full` (`650x390` still pillarboxed!), `15a..15d` (`412x247` tiny text). |
| `P6-G23` | `P3` | `[V2-CONFIRMED]` | `s471.mp3` audio request aborted on Title -> MainMenu track swap. |
| `P6-G24` | `P3` | `[V2-CONFIRMED]` | `11l-manual-save.png` (`save:ok` telemetry only) & `06b-cashshop-help.png` (`?` silent no-op vs native `@0x17f099 -> Tutorial::Run`). |
| `P6-G25` | `P2` | `[V2-ADDED]` | `07-postbox.png` + `@0x16bd42`: hidden `m_sgReceiveAllBtn` (`"선물"`) paints underneath duplicate `m_sgCashPointBG_1` (`🔑 0`). |
| `P6-G26` | `P2` | `[V2-ADDED]` | `10i-banner.png`, `10r2` + `@0x16330c`: Banner lower bar paints unreadable `#1c299c` indigo text over dark charcoal strip. |
| `P6-G27` | `P1` | `[V2-ADDED]` | `13b..13i` + `ui-art-host.js:943,1071`: Theater swaps `?`/empty `Edit`, drops `Board` header/`<` (`13e`), `Other` empty (`13f`), `Form 50` blank labels (`13i`), & `"theater N"`. |

**Exact Pass-2 Audit Totals**: **`16 Confirmed / 6 Reclassified / 2 Rejected-Native / 3 Added`** -> **`25` Active Defects (`0 P0 / 11 P1 / 12 P2 / 2 P3`) + `2` Rejected = `27` Register Rows** (`0` untriaged).

### 5.3 Pass-2 Inspected Evidence Index

- **Desktop Core & Native Fixes Check**: `01-title.png`, `02-screenrate-53.png`, `03-screenrate-full.png`, `04-mainmenu-fresh.png`, `12a-mainmenu-saved.png`
- **Shop, CashShop, Postbox & Options**: `05a-shop.png`, `05c-shop-slot2.png`, `05d-shop-buypopup.png`, `06a-cashshop.png`, `06b-cashshop-help.png`, `07-postbox.png`, `08a-opt-game.png`, `08c-opt-network.png`, `08e-opt-default-softlock.png`
- **Episode 6, Short Theater, Ep 1 Beyond Room 1 & In-Game Menu**: `09b-ep6-settled.png`, `09c-short-tab.png`, `09d-short1-play.png`, `10i-banner.png`, `10j-backlog.png`, `10k-room-1.png`, `10s-map1.png`, `11a-menu-open.png`, `11b-tab-mission.png`, `11c-tab-summary.png`, `11e-tab-character.png`, `11f-tab-character-costume.png`, `11h-tab-collection.png`, `11j-tab-collection-artwork-tab.png`, `11k-tab-option.png`, `11m-load-confirm.png`
- **Mist Theater Live (`Forms 43..47, 50`)**: `13b-theater-story.png`, `13c-theater-scene.png`, `13d-theater-storage.png`, `13e-theater-board.png`, `13f-theater-other.png`, `13g-theater-edit.png`, `13i-theater-create.png`
- **`strict-original` & Mobile (`412x915`, `844x390`)**: `14a-strict-mainmenu.png`, `14b-strict-ep1.png`, `15a-mob-portrait-title.png`, `15b-mob-portrait-screenrate.png`, `15d-mob-portrait-ep1.png`, `16a-mob-land-53.png`, `16b-mob-land-full.png`, `16d-mob-land-ep1.png`

### 5.4 Pass-2 Independent Sign-Off

- **Pass-2 Gate Decision**: **FAIL / REMEDIATION REQUIRED (`25` Open Defects: `11 P1`, `12 P2`, `2 P3`)**.
- **Critical Blockers Summary**: Fix Priority 1 should address the 15-click Theater `blobs-pending` lockout (`P6-G04`), MainMenu Options `기본 설정으로` modal softlock (`P6-G01`), In-Game `메인메뉴로` exit break (`P6-G02`), `InGameMenu` child/chrome inversion (`P6-G06`), `Load` confirm offscreen center shift (`P6-G03`), `Shop` blank buy popup (`P6-G07`), `Shop -> Theater` bounce (`P6-G08`), `Title` `AccountLoadBtn` gate/swallow (`P6-G11`), `BackLog` modal backdrop/buttons (`P6-G09`), field empty-tap `21000` re-trigger (`P6-G12`), and live Theater subscreen chrome/labels (`P6-G27`).
- **Signed**: `fa-p6-v2` (`2026-11-29`)
