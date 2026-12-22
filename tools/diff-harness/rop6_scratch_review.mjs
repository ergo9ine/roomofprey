#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 scratch supplement for native raster comparison.
 * Each isolated case uses a fresh raster for one press move release segment.
 * One continuous raster follows the solver serpentine strokes to first completion.
 * Importing this module runs nothing.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRoP6ScratchRaster, ROP6_SCRATCH_ORIGIN, ROP6_SCRATCH_TILES, roP6ScratchDabPoints } from '../../src/packs/rop6/core/minigames/scratch.js';
import { scratchStroke } from '../../scripts/lib/rop6-solve/hands.mjs';

const AREA = Object.freeze({ x: 362, y: 235, w: 548, h: 300 });
const CASES = Object.freeze([
  [84, 293, 76, 192], [-20, 150, 120, 150], [50, -20, 50, 120], [-20, -20, 20, 20],
  [50, 150, 500, 150], [501, 1, 12, 254], [4, 193, 0, 114], [91, 19, 14, 71],
  [35, 319, 2, 137], [49, 79, 106, 122], [39, 87, 45, 120], [57, 136, 23, 208],
  [85, 32, 45, 258], [61, 2, 3, -28], [-10, 37, 121, 141], [18, 282, -15, 5],
  [116, 309, 0, 312], [-1, 330, 49, 68], [27, 249, 47, 226], [114, 155, 21, 321],
  [51, 255, 114, 44], [478, 114, 521, 53], [490, 10, 571, 212], [572, 75, 554, 221],
  [449, 32, 551, 167], [556, 3, 522, 91], [503, 17, 484, 288], [471, 279, 502, 236],
  [568, 205, 433, 256], [520, 277, 524, 146], [513, 78, 465, 300], [532, 154, 430, 167],
  [484, 168, 535, 71], [573, 203, 540, 184], [541, 239, 554, 181], [503, 271, 550, 168],
]);

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}

/** @param {ReturnType<typeof createRoP6ScratchRaster>} raster @returns {string[]} */
const tileHashes = (raster) => raster.tiles.map((tile) => createHash('sha256').update(tile.mask).digest('hex'));

/**
 * Stamp the dabs for one move segment and return the segment dab count.
 * @param {ReturnType<typeof createRoP6ScratchRaster>} raster raster to stamp
 * @param {number} x0 segment start x in area local px
 * @param {number} y0 segment start y in area local px
 * @param {number} x1 segment end x in area local px
 * @param {number} y1 segment end y in area local px
 * @returns {number}
 */
function stampSegment(raster, x0, y0, x1, y1) {
  const points = roP6ScratchDabPoints(x0, y0, x1, y1);
  for (const point of points) raster.dab(point.x, point.y);
  return points.length;
}

/**
 * Build the isolated cases and the continuous run to first completion.
 * @returns {{origin: number[], tiles: number[][],
 *   isolated: Array<{path: number[], dabs: number, hashes: string[]}>,
 *   continuous: Array<{stroke: number, move: number, from: number[], to: number[], hashes: string[], complete: boolean, dabs: number}>}}
 */
export function buildScratchReview() {
  const origin = [ROP6_SCRATCH_ORIGIN.x, ROP6_SCRATCH_ORIGIN.y];
  const tiles = ROP6_SCRATCH_TILES.map((tile) => [tile.x, tile.y, tile.w, tile.h]);
  check(origin[0] === AREA.x && origin[1] === AREA.y, 'scratch origin mismatch');
  check(JSON.stringify(tiles) === '[[0,0,100,300],[448,0,100,300]]', 'scratch tiles mismatch');
  const isolated = CASES.map(([x0, y0, x1, y1]) => {
    const raster = createRoP6ScratchRaster();
    const dabs = stampSegment(raster, x0, y0, x1, y1);
    return { path: [x0, y0, x1, y1], dabs, hashes: tileHashes(raster) };
  });
  check(isolated.length === 36, 'scratch isolated case count mismatch');
  check(isolated.reduce((total, entry) => total + entry.dabs, 0) === 333, 'scratch isolated dab total mismatch');
  const continuous = [];
  const raster = createRoP6ScratchRaster();
  let complete = false;
  for (let stroke = 0; stroke < 100 && !complete; stroke += 1) {
    const pts = scratchStroke(AREA, stroke);
    const local = pts.map((p) => [Math.trunc(p.x - AREA.x), Math.trunc(p.y - AREA.y)]);
    for (let move = 1; move < local.length && !complete; move += 1) {
      const from = local[move - 1];
      const to = local[move];
      const dabs = stampSegment(raster, from[0], from[1], to[0], to[1]);
      complete = raster.complete();
      continuous.push({ stroke: stroke + 1, move, from: [...from], to: [...to], hashes: tileHashes(raster), complete, dabs });
    }
  }
  check(complete, 'continuous scratch run did not complete');
  check(continuous.length === 178, 'continuous scratch move count mismatch');
  const last = continuous[continuous.length - 1];
  check(last.stroke === 15 && last.move === 10 && last.complete, 'continuous scratch completion mismatch');
  check(continuous.reduce((total, entry) => total + entry.dabs, 0) === 534, 'continuous scratch dab total mismatch');
  return { origin, tiles, isolated, continuous };
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href; }
  catch { return false; }
})();

if (isMain) process.stdout.write(`${JSON.stringify(buildScratchReview())}\n`);
