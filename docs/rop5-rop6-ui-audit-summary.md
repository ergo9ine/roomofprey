# Pack 5 (`회색도시 1`) & Pack 6 (`회색도시 2`) Focused UI Deep Audit Summary

> [홈](../README.md) · [문서 허브](README.md) · [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [개발·운영](DEVELOPMENT.md) · [QA·검증](QA_AND_VERIFICATION.md) · [자산·KB](EXTRACTED_ASSETS.md)
>
> **역사적 감사 스냅샷**: 이 문서는 Wave 4 완료(`d47a9d04c`) 이전 실동선·UI 심층 감사의 Pass-1/Pass-2 기록 보존본이다. 이후 **Wave 3.5 (`cd6af6eb3`)** 및 **Wave 4 (`d47a9d04c`)**에서 `src/app.js`가 폐지되고 전 6팩(`src/packs/rop1..6/`) 호스트 모듈 분리·`PatchPolicy` 전면 게이팅·`ui-stack`/`FormTree` 계층 해소가 완료되었다. 현행 구조와 검증 기준은 [아키텍처](ARCHITECTURE.md) · [6팩 총람](PACKS_OVERVIEW.md) · [QA·검증](QA_AND_VERIFICATION.md)을 참조한다.

> [!TIP]
> **CROSS-PACK UI RELEASE GATE: `PASS (PASS-2 + PASS-3 VERIFIED)` (Both Pack 5 and Pack 6)**
> All **`59 / 59`** audited UI defects (`26/26` Pack 5 `P5-UI-01..26` + `33/33` Pack 6 `P6-UI-01..33`) are **`[FIXED & VERIFIED (PASS-2 + PASS-3)]`** with **`0` unresolved open defects**, while preserving all **`6 / 6` `[UI-V2-REJECTED-NATIVE]`** ARM32 behaviors untouched. Post-final-edit gates passed cleanly across static standards (`qa:standards` 0 findings, `qa:static:changed` PASS, `typecheck` exit 0), targeted Pack 5/6 UI tests (`228/228`), Pack 6 Option/painter regression suites (`129/129`), mobile emulation headless suites (`rop5-mobile` `19/19`, `rop6-mobile` `27/27`), full Pack QA gates (`qa-gate --pack 5` `1563/1563`, `qa-gate --pack 6 --timeout-scale 3` `1935/1935` + `audit-tools` `10/10`), and pure-player Chromium visual re-audits (`pass2-p6.mjs` & `pass3-audit.mjs` `errors=0 httpErrors=0 aborts=0`).

- **Detailed Pack-Level Reports (`PASS-2 + PASS-3 VERIFIED`, 미해결 0건)**:
  - **Pack 5 (`?game=5`)**: [docs/rop5-ui-deep-audit.md](rop5-ui-deep-audit.md) — `76/76` forms (`F01..F76`), `26/26` resolved (`P5-UI-01..26` `[FIXED & VERIFIED (PASS-2 + PASS-3)]`), `3/3` native non-bugs preserved; `100` audit + Pass-2/Pass-3 verification PNGs (`p2-p5-*.png`, `pass3-p5-01..14.png`) visually inspected.
  - **Pack 6 (`?game=6`)**: [docs/rop6-ui-deep-audit.md](rop6-ui-deep-audit.md) — `56/56` forms (`Form 1..56` + `QTE set 225`), `33/33` resolved (`P6-UI-01..33` `[FIXED & VERIFIED (PASS-2 + PASS-3)]`), `3/3` rejected native non-bugs (`P6-UI-R1..R3`) preserved; `70` audit + Pass-2/Pass-3 verification PNGs (`p2-p6-*.png`, `pass3-p6-01..12.png`) visually inspected.
- **Prior Baseline Reference (Untouched)**: [docs/rop5-live-parity-audit.md](rop5-live-parity-audit.md), [docs/rop6-live-parity-audit.md](rop6-live-parity-audit.md), [docs/full-parity-audit-summary.md](full-parity-audit-summary.md).

---

## 1. Cross-Pack UI Deep Audit Scoreboard (`RoP 5` vs `RoP 6`)

| Metric / Dimension | Pack 5 (`회색도시 1`, `?game=5`) | Pack 6 (`회색도시 2`, `?game=6`) |
|---|---|---|
| **Native UI Spec & ELFs** | `76` binary forms (`1_0..1_75.bin`), `libmyst.original.arm32` | `56` binary forms (`1_0..1_55.bin`) + `QTE 1_225.bin`, Dual ELFs (`ORIG` + `THEA`) |
| **Binary Node / Control Census** | `5,432` nodes (`2,622` Panel, `2,779` Sprite, `31` Custom); `3,241` (`59.7%`) self-hidden; **`256 / 2,779` (`9.2%`) effective-visible sprites** (`90.8%` effective-hidden) | `4,180` controls (`2,497` named, `1,683` unnamed, `1,000` `0x8000` self-hidden); `1,157` files in `blobs/sprite.png/` (`143` UI sets, `0` missing); `1,094` `ORIG` / `1,769` `THEA` `vtbl+0x5c` sites |
| **Port UI / Render Modules** | `17` `ui/*.js` + `9` `render/*.js` (`26` modules; Rule #2 dead wrappers removed) | `3` dead runtime modules removed (`ui/field-tap.js`, `ui/keypad.js`, `render/save-load-painter.js`); canonical active UI/render suite |
| **Live-Player Reached Forms** | **`17 / 76` (`22.4%`)**: `3` Native (`F02, F26, F44`), `2` Hybrid (`F01, F09`), `12` Menu/Popup (`F04, 08, 12..14, 29, 43, 48, 59, 62..64`) + `F03 Inven` drawer | **`30 / 56` (`53.6%`) + `Theater Play`**: across Main, Hub (`25..28, 30, 31, 33`), Play (`1, 2, 3, 6, 17..22, 29`), Theater (`43..51, 54..56`) |
| **`FORM-CANVAS-PREVIEW` Only** | **`16 / 76` (`21.1%`)**: `F03, F22, F27, F28, F31, F34, F35, F36..42, F53, F72` (plus live `F03` drawer) | **`9 / 56` (`16.1%`) + `QTE set 225`**: `4, 8, 9, 11, 14, 23, 36, 37, 41` (all spec fixes verified) |
| **`CODE-ONLY` (Unreached / Dead / Server)** | **`43 / 76` (`56.6%`)**: `2` unmounted (`F66, 67`) + `12` Ep.2+/Coll (`F06,07,15,18,19,24,25,54..58`) + `14` server + `15` data-only/dead | **`17 / 56` (`30.4%`)**: `5, 7, 10, 12, 13, 15, 16, 24, 32, 34, 35, 38, 39, 40, 42, 52, 53` |
| **Form Visual Completeness Split** | Native form hydration, `Form 4` GameMenu radial sprites, `F48` Extra archive, `F13` SystemMenu, `F59/F08` modal frames, `TalkS`/`BackLog`/`Field` fixes verified | `NATIVE-POLISHED` + remediated Hub/Pause/InGame/Backlog/Theater `43..56`/Minigames (`Form 9 Jigsaw` implemented, `Form 37/41` anchored) |
| **Defect Status (Pass-2 + Pass-3 Final)** | **`26 / 26 [FIXED & VERIFIED (PASS-2 + PASS-3)]`** (`P5-UI-01..26`: `P0:4, P1:10, P2:10, P3:2`; **0 open**) | **`33 / 33 [FIXED & VERIFIED (PASS-2 + PASS-3)]`** (`P6-UI-01..33`: `P0:3, P1:16, P2:11, P3:3`; **0 open**) |
| **Pass-2 Adversarial Adjudication** | **`39` Assertions**: `26` Confirmed, `5` Reclassified, `3` Rejected-Native (preserved), `5` Added | **`36` Items**: `25` Confirmed, `5` Reclassified, `3` Added, `3` Rejected-Native (`P6-UI-R1..R3` preserved) |
| **Runtime Stability (Pass-3 Pure Player)** | `0` `console.error`, `0` `pageerror`, `0` HTTP `>=400`, `0` aborted requests (`pass3-audit.mjs`) | `0` `console.error`, `0` `pageerror`, `0` HTTP `>=400`, `0` aborted requests (`pass3-audit.mjs`) |
| **Responsive Viewport Fit** | **PASS**: Portrait `412x915` (`0px` horizontal overflow, adaptive viewport), Landscape `844x390` (`0px` overflow), `rop5-mobile` `19/19` | **PASS**: `화면 전체` `:not([data-inspect="1"])` scaling active, Portrait `412x915` & Landscape `844x390` (`0px` overflow), `rop6-mobile` `27/27` |

---

## 2. Newly Surfaced & Re-Adjudicated UI Findings Beyond General Parity Audits

### 2.1 High-Signal New UI Defects (`NEW BEYOND GENERAL AUDIT` & `[UI-V2-ADDED]`)

| Pack | UI Defect ID | Sev | What Focused UI Inspection Uncovered |
|---|---|---:|---|
| **Pack 5** | **`P5-UI-05`** `[UI-V2-ADDED]` | **`P1`** | `RouteMap` (`F43`) hitbox collisions: `ReflashBtn` steals `Node#12/#20` clicks launching Ch.12 (`v2-190`); `FriendBtn` intercepts `HScrollBar` drag opening `Friend`; `FilmBuyBtn` clips top header; `Option`/`Shop` overlap by `7px`. |
| **Pack 5** | **`P5-UI-17`** `[UI-V2-ADDED]` | **`P2`** | Offline `pnlCard` container (`y≈24..615`) slices modal titles (`엑스트라`, `상점`, `초대`, `친구`) on `F48/62/63/64` and renders raw ASCII slugs (`pnlCard`, `offline-*`). |
| **Pack 5** | **`P5-UI-18`** `[UI-V2-ADDED]` | **`P2`** | `GameMenu` `SavePopup` & `StoryConfirm` (`F08`): `'알림'` collides over `'게임 메뉴'`; unframed `'게임 저장이 완료되었습니다.'` bleeds yellow `^` chevron beneath text; `StoryConfirm` shows fallback `'계속하려면 터치하세요.'` vs `SET_39` row `135`. |
| **Pack 5** | **`P5-UI-19`** `[UI-V2-ADDED]` | **`P2`** | `Field` (`F01`/`F26`): `'도구 >'` overlaps `'폐'` of `'폐쇄된 공사장'`; `2003` tutorial omits diagonal banner ribbon; resumed `2003` draws identical bottom-left and bottom-right magnifying glass icons. |
| **Pack 5** | **`P5-UI-22`** `[UI-V2-CONFIRMED]` | **`P2`** | `ExtraPop` (`form-paint.js:550`) uses fixed `EXTRAPOP_MEASURE_FALLBACK`, breaking Korean compound noun `'사운드트랙 등/록'` mid-word. |
| **Pack 5** | **`P5-UI-23`** *(UI additions)* | **`P2`** | Visual seams spotted on live captures: `허건오` darker mouth-patch rectangle (`Node#24` `v2-22b`), `y=320px` brown vignette seam (`v2-22a/b`), `y=112px` fence sky luminance seam (`v2-11c`), and `'건너뛰기'` right-cropped at `x=960` (`v2-23d`). |
| **Pack 6** | **`P6-UI-02`** `[UI-V2-CONFIRMED]` | **`P0`** | Mist Theater `ScriptEditer 55` (`{op:'draft'}`, raw debug **`"ci 57: -1,-1"`**, **`145`** `>2px` named diffs) and `ParamSelecter 56` (100% blank picker slab stuck on `screen:56:theater-pick-select`), now reached and proven live (`v2-t10`, `v2-t11`). |
| **Pack 6** | **`P6-UI-03`** `[UI-V2-CONFIRMED]` | **`P0`** | `Form 9` (`MiniGame_Jigsaw`, `1_8.bin`) completely unimplemented (`index.js:7586` returns `'minigame:jigsaw:no-path'`), drawing `0` puzzle pieces despite valid binary & sprites. |
| **Pack 6** | **`P6-UI-31`** `[UI-V2-ADDED]` | **`P1`** | `Shop 30` empty `#20262e` modal popup suffers **Z-order text inversion**: `paintCiCanvasOp` draws `#20262e` box BEFORE `flushCiTextOps`, so underlying tile labels (`포인트 충전`..`에피소드패키지`) and descriptions render **on top of** the modal (`v2-06b`). |
| **Pack 6** | **`P6-UI-32`** `[UI-V2-ADDED]` | **`P1`** | Cold `Pause -> Load (1121,60)` bypasses confirmation (`load:direct`) when `ov.popupMount` isn't warm (`play-overlay.js:461-482`), immediately reloading active play and spawning `Banner 6` across open Pause/Mission (`v2-11c2`, `v2-12a2`). |
| **Pack 6** | **`P6-UI-15, 16, 17`** | **`P1`** | `Form 23 Talent` forced `_sgSkipBut=false` & `'STOP!'` stand-in; `Form 8 Lockpick` double-shift risk vs `ROP6_MG_FORM8_OFF`; `Form 11 Keypad` unconditional `0x8000` reveal allowing clicks on `12/12` inactive Morse twins; `Form 37 Recommend` **`48`** unadjusted tree diffs pinning Cash/Coupon bottom-left. |
| **Pack 6** | **`P6-UI-27, 28, 30, 33`** | **`P2/P3`** | `QTE set 225` washed `0.314` (`80/255`) backdrop vs native `80%` (`0.80` `@0x1a9b5e`), frozen `cut:0`, & `Form 36` dark box; `Form 41` `play-overlay.js:394` blitting hidden `0xc001` twins + `18` `1px` drifts; `3` dead JS modules (`ui/field-tap.js`, `ui/keypad.js`, `render/save-load-painter.js`); Short Theater stale `"2부. 늪 속으로"` header + low-contrast olive `[보상:...]` (`P6-UI-33` `[UI-V2-ADDED]`). |
| **Pack 6** | *Reclassified / Quantified* | **`P0–P2`** | `P6-UI-01` (`P6-G01`) **escalated `P1 -> P0`** after proving `Esc` on invisible MainMenu `Option 22 -> 기본 설정으로` desyncs state permanently locking even `X`; `InGameMenu 17` measured at **`1.044:1`** (`줄거리`), **`1.516:1`** (`로드`), **`1.504:1`** (`저장`); `Collection 21` Artwork row 5 collides directly over footer `%`; `CashShop 26` 6-digit `17900 / 0` & `+15 / 00` wrap. |

### 2.2 Critical Pass-2 Native-Parity Rejections (`[UI-V2-REJECTED-NATIVE]` — Do NOT "Fix")

Preserving native ARM32 behavior requires leaving the following verified parity traits untouched:
- **Pack 5**:
  1. `BackLog` `backlog.js:427` `2x` (`56x76`) voice-icon hitbox (`cGameInBackLogMenu::__DrawLogData @0x13d564` shifts width & height left by `1` bit).
  2. `BackLog` `880px`-wide top `BACK` hitbox (`reg 26` bound in `1_8.bin off=920` via `cBaseFormBackLog::OnConstruct @0x10227a`, distinct from visual `reg 16` sprite `{393,602}`).
  3. `BackLog` `alpha=80` modal dim intensity (`_pnlBGLayer__OnDraw @0x13ce7a`; real defect is `TalkS` text bleeding underneath & fractional row slicing in `P5-UI-15`).
- **Pack 6**:
  1. `P6-UI-R1` (`Form 41 EventPopupMenu`): Showing `<`/`>` scroll arrows disabled when `count == 0` matches `EventPopupMenu::__Init @0x18653c..0x186614` (branches to `SetDead(1)` without `Show(0)`).
  2. `P6-UI-R2` (`Form 48+50 CloseBtn`): `m_pnlTouch_CloseBtn` (`119,88,124x123`) has `0px` diff under `rop6AdjustFormTree` and closes `screen:48+50` cleanly on click at `(180,152)`.
  3. `P6-UI-R3` (`MainMenu 25` & `Lockpick 8`): Pre-save hidden `MistTheaterBtn` (`theatre_onoff == 0 @0x191312`), `▶ 이어하기` red pill alignment (`1019,151,261x88`), and uncancellable `1_7.bin` (`0` Cancel buttons) match native ARM32.

---

## 3. Shared vs Pack-Specific Structural Architectural Root Causes

| Root-Cause Class | Pack 5 (`rop5`) Manifestation | Pack 6 (`rop6`) Manifestation | Single Canonical Architectural Cure |
|---|---|---|---|
| **1. Bypassed Binary Tree / Hierarchy Hydration** | **`90.8%`** (`2,523/2,779`) effective Sprite leaves sit inside self- or parent-`0x8000` containers; port replaces `12` live forms with dark navy `#141e2e` debug wireframes (`P5-UI-01, 02, 03, 17`). | Hub/Shop draw cyan `#7fb2d9` `TWIN_EDGE` outlines & `{op:'popup'}` stubs (`P6-UI-05, 18`), while `Form 37` (`48` diffs), `Form 41` (`18` `1px` drifts), and Theater `Forms 43..56` (**`2..145` diffs**) bypass `rop6AdjustFormTree` (`P6-UI-02, 12..14, 17`). | Build one canonical Form-Tree + `Show(0/1)` evaluator per pack mirroring ELF `OnConstruct`/`Init` child visibility, and mandatory-run `rop6AdjustFormTree` / form-origin normalization on parse (never manual pixel offsets like `+81` or `ROP6_MG_FORM8_OFF`). |
| **2. Modal Stack, Paint Z-Order & `Escape` Desync** | `Intro` `Escape` skips `F59` exit confirm while submenus/modals ignore `Escape`; `GameMenu` overwrites parent headers with `F08` `'알림'`; `Form 59` full-width strip collides header & BGM (`P5-UI-04, 10, 18`). | `rop6Ov.popup` only paints in `mode==='play'` (`P6-UI-01` **P0 lock** in MainMenu Option + `Esc` clearing popup state asymmetrically); `play-overlay.js` paints `{op:'popup'}` before `flushCiTextOps` (`P6-UI-31`); `InGameMenu` & `BackLog` draw order inverted vs `@0x1785b4` / `@0x15d714` (`P6-UI-08, 09`); `In-Game Option` drops `exitMain` (`P6-UI-04`). | Unify all modal popups onto a single top-of-frame overlay pass across ALL modes (`mainmenu`, `episode`, `theater`, `play`) with a single dismiss/answer path for `Escape` and click-hit routing; draw child views before parent rails/headers (`InGameMenu`, `BackLog`) and suppress lower Talk/HUD clicks while any modal/overlay is open. |
| **3. Async Asset Cold-Load Races & No-Op/Fallback Traps** | Clicking `도구 >` in `2003` skips into `2004` dialogue with no `F03 Inven` (`P5-UI-07`); `qte.js:168` collapses `r:null` to `1x1`; `F72 r4` hidden under `off=32` (`P5-UI-14`); opening `126002` stalls black `>=4s` (`P5-UI-09`). | `rop6TmEnsure()` fetches 1 blob per click (`15` clicks to enter Theater); `Character`/`Collection` cold-drop tap 1 (`P6-UI-06`); cold `Pause -> Load` silently runs `load:direct` without confirm (`P6-UI-32`); `rop6VpfModeCostumePaint` injects `target.text: () => {}` no-op (`P6-UI-21`). | Coalesce shared `0.bin`/bundle fetches via promise caches, `await` pending form loads before committing navigation or destructive actions (never silently fall back to `load:direct`), and ban empty `() => {}` text sinks. |
| **4. Typography Metrics, Clipping & WCAG Contrast** | `makeRoP5ByteMeasure` drops bold/letter-spacing overhang while `dialogue.js:1249` applies `0px`-slack `ctx.clip()` slicing `!`/`?` (`P5-UI-12`); `BackLog` fractional scroll cuts top/bottom rows & bleeds `TalkS` (`P5-UI-15`); `EXTRAPOP` mid-word wrap (`P5-UI-22`); low-contrast `\x07` escapes. | `InGameMenu 17` rail **`1.044:1`** (`줄거리`) & **`1.504–1.516:1`** (`저장/로드`) (`P6-UI-08`); `Banner 6` `#1c299c` indigo (`P6-UI-24`); `Short Theater` olive `[보상:...]` (`P6-UI-33`); `CashShop 26` `+15 / 00` & `17900 / 0` narrow wrap (`P6-UI-19`); `Collection 21` row 5 colliding footer `%` (`P6-UI-22`). | Centralize glyph measurement (including bold/stroke/letter-space padding), clip scrollable lists cleanly (`y < footerTop`), snap/mask `BackLog` rows cleanly, prevent narrow badge wrapping (`nowrap` / fit-width scaling), and raise low-luminance UI text contrast cleanly. |
| **5. Fixed 16:9 / 5:3 Letterbox & Unresponsive Mobile** | CSS locks `960x640` leaving `70%` black area on `412x915` (`60.1x9.9px` targets, `5.1px` text) while `#rop5-shell` is `0x0` (`P5-UI-06`). | `styles.css:1492-1520` only scales `[data-inspect="1"]`, making `ScreenRate 31` `화면 전체` a `0px` no-op in normal player mode; `412x915` shrinks canvas to `412x247.19` (`73%` black bars) (`P6-UI-25`). | Fix `:not([data-inspect="1"])` fullview CSS for Pack 6 and adopt responsive viewport layout + readable `>=44x44 CSS px` mobile touch controls for both packs without breaking native hit-test coordinate transforms. |

---

## 4. Multi-Sprint UI Remediation Blueprint (`[COMPLETED]`)

Each sprint below executed against repo engineering standards (`<RULE[user_global]>`): fixed underlying invariants/trees rather than adding special-case patches or compatibility shims, verified every remediated screen via pure-player Chromium screenshots visually inspected via `read_file`, and **preserved all 6 `[UI-V2-REJECTED-NATIVE]` behaviors untouched**.

### Sprint 0 — Unblock Softlocks, Modal Traps & Silent Data Loss (`P0` + Escape/Load `P1`) `[COMPLETED]`
1. **Pack 6 `Option 22` Modal & Exit Flow (`P6-UI-01`, `P6-UI-04`)**: Routed `rop6Ov.popup` uniformly across all screen families (`mainmenu`, `episode`, `theater`, `play`), wired `Escape` cleanly through `answerPopup(false)`, and honored `exitMain === true` -> `rop6EnterMainMenu()`.
2. **Pack 6 `Shop 30` Modal Z-Order (`P6-UI-05`, `P6-UI-31`) & `Pause -> Load` Confirmation (`P6-UI-07`, `P6-UI-32`)**: Rendered Buy confirm cleanly via centered `(640,384)` `Form 3 CommonPop` above queued text ops; guarded `rop6OpenSaveLoadConfirm` (no silent `load:direct` fallback) and Banner 6 pause suppression.
3. **Pack 5 `Form 59` Modal & `Escape` Unification (`P5-UI-04`, `P5-UI-10`, `P5-UI-18`)**: Restored centered native `Form 59`/`Form 08` modal cards (clearing behind headers, removing chevron bleed, resolving `SET_39` row `135`), isolated `titleRouter` modal pointer input (`src/packs/rop5/index.js`), and routed modal `Escape` and `BackLog` Z-order cleanly (`src/packs/rop5/core/boot.js`).

### Sprint 1 — Hydrate Native Form Hierarchies, Eliminate Debug Wireframes & Fix Hitboxes (`P0` + Navigation `P1`) `[COMPLETED]`
1. **Pack 5 `RouteMap` Hitboxes & Whole-UI Skinning (`P5-UI-01, 02, 03, 05, 16, 17, 20, 24`)**: Fixed `RouteMap` (`F43`) overlapping controls, constrained offline `pnlCard` below header strip (`y>=64`), hydrated native sprites (`F04` GameMenu radial buttons + `F13` SystemMenu + `F48` Extra + `F43` + `F12` + `F14`), bound live `Options` sliders & exclusive tabs, localized `CollBut`/`HelpBtn`, fixed Collection `4px` bottom sliver, and gated unread badges dynamically. Also unified `usesNativeButtonArt` in `form-paint.js` (removing ad-hoc close special case) and removed legacy Rule #2 wrappers (`planRoP5RouterStack`, `talkPressed`, `ROP5_KEYPAD_FORM_PLATES`, `rop5InquirySpritePlates`).
2. **Pack 6 `InGameMenu`, `Pause` Submenus, `Postbox`, `CashShop` & Cold Fetches (`P6-UI-06, 08, 10, 18..23, 26`)**: Shared `0.bin` promise cache and 1-click Theater load (`rop6TmEnsure`); fixed `InGameMenu 17` draw order & WCAG `>=4.5:1` contrast; wired `Character 20` `target.text`, integer `rop6CostumeLayerImageSet` (`imgSet` `172/173`) & `#0e131a` portrait clip backdrop (`src/packs/rop6/index.js`); fixed `Collection 21` / `Mission 18` / `Summary 19`; restored `AccountLoadBtn` & `Postbox 27` `Show(0)` (`#d6e2ec` muted date ink in `post-box-painter.js`); fixed `CashShop 26` wraps & MainMenu balance sync; restored native ARM32 `OnDraw_AccountOption_Title` right-alignment (`box.x + box.w`) & raised `오프라인 계정` ink to `#eceff4` (`src/packs/rop6/render/options-paint.js`); fixed `Form 37` & `Form 41` anchoring/filtering.

### Sprint 2 — In-Game HUD, `Talk`, `BackLog`, Typography & Visual Seam Polish `[COMPLETED]`
1. **Pack 5 In-Game & Typography (`P5-UI-07, 09, 11, 12, 14, 15, 19, 21, 22, 23, 25`)**: Implemented `126002` opening `mono` warning visuals, fixed small-UI `MapName` rect (`src/packs/rop5/render/scene.js`) & `도구 >` overlap + `F03 Inven` drawer, added stroke/letter-spacing slack + `EXTRAPOP` whitespace wrap, masked `BackLog` rows + suppressed `TalkS` text bleed + brightened `\x07`, added static `TalkS` pressed sprites (`39/43` in `dialogue.js`) + `paintTalkPressLabel` + `trackTalkPress` modal guard, clamped `F29` & `건너뛰기` inside `952px`, fixed vignette/mouth/sky seams & `F72 TouchSkip`.
2. **Pack 6 In-Game & Contrast (`P6-UI-09, 11, 24, 29, 33`)**: Painted `BackLog 29` `80%` dim first + suppressed lower `rop6PpTalkPaint`, constrained `mapFirstScript`, raised `Banner 6` contrast, fixed `Short Theater` header & sky contrast, animated `Title` touch prompt, and eliminated `s471.mp3` swap aborts.

### Sprint 3 — Minigames, Investigation & Full Mist Theater Creation Pipeline `[COMPLETED]`
1. **Pack 5 Minigames & Investigation (`P5-UI-08, 13`)**: Fixed `qte.js` `r:null` target radius + `op189` QTE overlays, and hydrated `F41` & `F22/28/31/34/36..42` native sprites.
2. **Pack 6 Minigames (`P6-UI-03, 15, 16, 27`)**: Implemented `Form 9 Jigsaw` drag & pieces, fixed `QTE set 225` `0.80` backdrop + animated/verdict frames, enabled `Talent` `_sgSkipBut` / Sprite `152:0` / `rop6TxtDraw`, fixed `Form 8` & `Form 11` (`T230` Morse gate), and painted native `Form 36` `SET_08`.
3. **Pack 6 Mist Theater `Forms 43..56` & `Play` (`P6-UI-02, 12, 13, 14`)**: Anchored Theater trees (`rop6AdjustFormTree`), fixed `Form 48` `EditBtn`/`AddBtn` shadow & `Form 50` mouse `"만들기"` / `Esc` unwind, hydrated `46/47/49/51/54/55/56` & `Theater Play`, removed `"ci 57: -1,-1"`, skipped hidden `BGBtn` & chamfer-cleared `0/500` in `ui-art-host.js`.

### Sprint 4 — Responsive Viewports, Accessibility & Dead Module Hygiene `[COMPLETED]`
1. **Fullview & Mobile Layouts (`P5-UI-06, 26`, `P6-UI-25, 29, 30`)**: Enabled `:not([data-inspect="1"])[data-rop6-fullview="1"]` scaling in `public/styles.css`, verified responsive portrait (`412x915`) & landscape (`844x390`) viewports with `0px` horizontal overflow (`rop5-mobile` `19/19`, `rop6-mobile` `27/27`, `pass3-report.json`), and exposed accessible navigation.
2. **Dead Code Removal**: Deleted `src/packs/rop6/ui/field-tap.js`, `src/packs/rop6/ui/keypad.js`, and `src/packs/rop6/render/save-load-painter.js`.

---

## 5. Final Verification & Release Sign-Off (`PASS-2 + PASS-3 VERIFIED`)

All automated, static, unit, mobile-emulation, pure-player Chromium visual, and read-only diff-audit checks ran post-final-edit (`0` open defects, `0` `[UI-V2-REJECTED-NATIVE]` regressions):

| Verification Gate / Suite | Scope | Verbatim Observed Result |
|---|---|---|
| `npm run qa:standards` | Repository diff hygiene | `qa-standards (diff): PASS (files 55, findings 0)` *(verified after doc edits)* |
| `npm run qa:static:changed` | Changed files static + lint + complexity | `qa-gate: PASS (3.3s) -> exit 0` (`[domain_a_unit_static] static: PASS (3.3s)`) |
| `npm run typecheck` | JSDoc / TypeScript check | `tsc -p tsconfig.check.json --noEmit` -> `exit 0` |
| Targeted Pack 5 + Pack 6 UI tests | `12` UI suites (post-final edit) | `tests 228, suites 12, pass 228, fail 0` (`2619.8909ms`) |
| Pack 6 Options + Pause Painter suites | `rop6-core-p4.test.js` + `rop6-ui-pause-painters.test.js` | `tests 129, suites 6, pass 129, fail 0` (`5037.3081ms`) |
| Pack 5 Headless Mobile | `tests/headless/rop5-mobile.mjs` (`rop5-`) | `status: PASS (pass 19/19)` |
| Pack 6 Headless Mobile | `tests/headless/rop6-mobile.mjs` (`rop6-`) | `status: PASS (pass 27/27)` (`run-20261201-204200-x01k7`) |
| Pack 5 Full QA Gate | `node scripts/qa-gate.mjs --pack 5` | `qa-gate: PASS (3m07s) -> exit 0` (`[domain_a_unit_static] unit: PASS (3m07s) pass=1563/1563`) |
| Pack 6 Full QA Gate | `node scripts/qa-gate.mjs --pack 6 --timeout-scale 3` | `qa-gate: PASS (20m41s) -> exit 0` (`[domain_a_unit_static] unit: PASS (20m41s) pass=1935/1935`, `[domain_b_arm_diff] audit-tools: PASS (157ms) pass=10/10`) |
| Pass-2 Pack 6 Live Re-Verify | `pass2-p6.mjs` (`1280x800`, Theater, Mobile) | `PASS2-P6 DONE errors=0 httpErrors=0 aborts=0`; `p2-p6-03e-opt-acct.png` inspected |
| Pass-3 Zero-Trust Pure-Player Audit | `pass3-audit.mjs` + `pass3-report.json` | `PASS3-AUDIT DONE errors=0 httpErrors=0 aborts=0`; Desktop `dataInspect:"0"`, `strict-original`, Mobile `412x915` / `844x390` `Overflow: 0`, `p6PreSaveTheaterClick:""` |
| Pass-3 Read-Only Diff Audit & Hygiene | `research` subagent `60639c06` + host checks | `public/assets*` clean (`0` changes), `0` suppressions, `6/6` native invariants preserved, `fleet.py ps` `jobs 0`, `http://127.0.0.1:4180/` `HTTP=200`, `PW_LEAKS=0 HEADLESS_SHELL=0` |
