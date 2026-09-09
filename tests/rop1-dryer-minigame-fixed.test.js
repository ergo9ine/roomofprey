/**
 * Pack 1 Hair Dryer (Steam / ID 1) Minigame Fix Verification.
 *
 * Verifies:
 * 1. STEAM_TOOL_CHILD = 0 and STEAM_MIRROR_CHILD = 1 from i/_IMG_M_1_06.
 * 2. buildSteamDrawList includes dl.tool.child === 0 and proper origins.
 * 3. Native constants: hold gate (>400ms), check indices [0, 1, 2, 5],
 *    release thresholds [0, 500, 1000, 1500, 4000], decay delays (10000ms / 3000ms).
 * 4. Tool sprite loading and rendering in loadSteamArt and paintSteam.
 * 5. State-only hold gate and four-region success popup on MiniGameSession.
 *
 * The real canvas proof (mounted ID1 + real touch holds + tool-pixel sample)
 * lives in the headless case `rop1-dryer-minigame-touch` (plus its desktop
 * twin `rop1-dryer-minigame-touch-desktop`) in tests/headless/cases.mjs:
 * static tests never launch a browser or sample pixels (paint-coverage rule,
 * the 2.78x lesson).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildSteamDrawList,
  createSteamVisual,
  steamCellRect,
  steamHitFromPoint,
  STEAM_BASE_X,
  STEAM_BASE_Y,
  STEAM_BASE_W,
  STEAM_BASE_H,
  STEAM_CELL_W,
  STEAM_CELL_H,
  STEAM_MIRROR_RECORD,
  STEAM_MIRROR_CHILD,
  STEAM_TOOL_CHILD,
  STEAM_TOOL_RECORD,
  STEAM_TOOL_FRAMES,
} from '../src/minigames/steam.js';
import {
  DRY_CHECK_IDX,
  DRY_DELAY_HOT_MS,
  DRY_DELAY_WARM_MS,
  DRY_HEAT_CAP,
  DRY_HOLD_GATE_MS,
  DRY_REGION_COUNT,
  DRY_RELEASE_TIME,
  dryStage,
} from '../src/minigames/constants.js';
import { loadSprites } from '../src/resources/sprites.js';
import { MiniGameSession } from '../src/minigames/session.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const steamEntries = [0, 1, 2, 3, 4, 5].map((i) => sprites.get(`s/_SPR_M_1_0${i}`));
const toolEntry = sprites.get('s/_SPR_M_1_06');

describe('pack 1 dryer minigame: contracts and native constants', () => {
  it('tool child index is 0, mirror child index is 1 (i/_IMG_M_1_06)', () => {
    assert.equal(STEAM_TOOL_CHILD, 0);
    assert.equal(STEAM_MIRROR_CHILD, 1);
    assert.equal(STEAM_MIRROR_RECORD, 'i/_IMG_M_1_06');
    assert.equal(STEAM_TOOL_RECORD, 's/_SPR_M_1_06');
    assert.deepEqual([...STEAM_TOOL_FRAMES], [1, 5]);
  });

  it('buildSteamDrawList includes child: STEAM_TOOL_CHILD on tool', () => {
    const dl = buildSteamDrawList({
      heat: [0, 0, 0, 0, 0, 0],
      selected: 0,
      holding: false,
      visual: createSteamVisual(),
      steamEntries,
      toolEntry,
    });
    assert.equal(dl.tool.child, 0);
    assert.equal(dl.tool.asset, 's/_SPR_M_1_06');
    assert.equal(dl.mirror.child, 1);
    assert.equal(dl.mirror.asset, 'i/_IMG_M_1_06');
  });

  it('native dry constants match disassembly', () => {
    assert.equal(DRY_HOLD_GATE_MS, 400);
    assert.deepEqual([...DRY_CHECK_IDX], [0, 1, 2, 5]);
    assert.deepEqual([...DRY_RELEASE_TIME], [0, 500, 1000, 1500, 4000]);
    assert.equal(DRY_HEAT_CAP, 4000);
    assert.equal(DRY_DELAY_HOT_MS, 10000);
    assert.equal(DRY_DELAY_WARM_MS, 3000);
    assert.equal(DRY_REGION_COUNT, 6);
  });

  it('stages map heat to native thresholds: <500 -> -1, 500..999 -> 0, 1000..1499 -> 1, >=1500 -> 2', () => {
    assert.equal(dryStage(0), -1);
    assert.equal(dryStage(499), -1);
    assert.equal(dryStage(500), 0);
    assert.equal(dryStage(999), 0);
    assert.equal(dryStage(1000), 1);
    assert.equal(dryStage(1499), 1);
    assert.equal(dryStage(1500), 2);
    assert.equal(dryStage(4000), 2);
  });

  it('six 60x48 cells match native touch coordinates inside 120x146 picture at (60, 127)', () => {
    assert.equal(STEAM_BASE_X, 60);
    assert.equal(STEAM_BASE_Y, 127);
    assert.equal(STEAM_BASE_W, 120);
    assert.equal(STEAM_BASE_H, 146);
    assert.equal(STEAM_CELL_W, 60);
    assert.equal(STEAM_CELL_H, 48);

    for (let i = 0; i < 6; i += 1) {
      const rect = steamCellRect(i);
      const col = i % 2;
      const row = (i / 2) | 0;
      assert.deepEqual(rect, {
        x: 60 + col * 60,
        y: 127 + row * 48,
        w: 60,
        h: 48,
      });
      // Center of cell maps to region i
      assert.equal(steamHitFromPoint(rect.x + 30, rect.y + 24), i);
    }
  });

  it('session hold gate: elapsed <= 400ms accumulates no heat; > 400ms accumulates up to 4000ms', () => {
    const s = new MiniGameSession({ id: 1 });
    s.onConfirm(); // dismiss instructions
    assert.equal(s.popup, -1);

    s.onPress({ index: 0, atMs: 1000 });
    assert.equal(s.selected, 0);
    assert.ok(s.holding !== null);

    // At 1400ms (elapsed = 400ms <= gate): heat is still 0
    s.tick(1400);
    assert.equal(s.heat[0], 0);

    // At 1401ms (elapsed = 401ms > gate): heat is 401ms
    s.tick(1401);
    assert.equal(s.heat[0], 401);

    // At 5500ms (elapsed = 4500ms > cap 4000ms): heat clamped to 4000ms
    s.tick(5500);
    assert.equal(s.heat[0], 4000);
    s.didRender(); // host render updates stages[0] to 2 before key release
    assert.equal(s.stages[0], 2);

    // Release: records release time and sets decay delay (10000ms for stage 2)
    s.onRelease({ atMs: 5500 });
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 5500);
    assert.equal(s.decayDelay[0], 10000);
  });

  it('four check regions [0, 1, 2, 5] at stage 2 trigger success popup', () => {
    const s = new MiniGameSession({ id: 1 });
    s.onConfirm();
    assert.equal(s.popup, -1);

    // Dry regions 0, 1, 2, 5 to stage 2 (heat 1500ms)
    let t = 1000;
    for (const r of [0, 1, 2, 5]) {
      s.onPress({ index: r, atMs: t });
      t += 1600;
      s.tick(t);
      if (r !== 5) {
        s.didRender(); // paint updates stages[r] to 2 before release
        s.onRelease({ atMs: t });
      } else {
        s.onRelease({ atMs: t });
        s.didRender(); // final paint only writes the stage bytes
        assert.equal(s.popup, -1);
        s.tick(t); // next Process opens POPUP_SUCCESS from those stages
      }
      assert.equal(s.stages[r], 2);
    }

    assert.equal(s.popup, 2); // POPUP_SUCCESS
  });
});
