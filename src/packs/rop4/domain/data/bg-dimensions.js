// @ts-check
/** GAME-PACK 4 (RoP4) room-photo sizes by scene background id.
 *
 *  `Scene::LoadScene 0xab4bc` binds the room photo `UM_LoadRes(0x1E4 + s8 bg)`
 *  (`Map::LoadMapImage 0xaac30`) and `Scene::InitVar 0xa7a04` sizes the camera
 *  view from the image's width/height (`ldm [map+0xc]`). The port needs the
 *  sizes synchronously at scene entry (before any staged pixel is fetched), so
 *  they are pinned here: tests/rop4-parity-room-frames.test.js re-derives every
 *  entry from the staged `images/df<0x1E4+bg>_0.json` AND from the camera block
 *  the native `Scene::LoadScene` leaves for every scene (Unicorn).
 */
export const ROP4_BG_DIMS = new Map([
  [0, [324, 240]], // df484_0
  [1, [324, 240]], // df485_0
  [2, [324, 240]], // df486_0
  [3, [324, 240]], // df487_0
  [4, [421, 240]], // df488_0
  [5, [324, 240]], // df489_0
  [6, [324, 240]], // df490_0
  [7, [324, 240]], // df491_0
  [8, [324, 240]], // df492_0
  [9, [324, 240]], // df493_0
  [10, [360, 240]], // df494_0
  [11, [324, 240]], // df495_0
  [12, [324, 240]], // df496_0
  [13, [324, 240]], // df497_0
  [14, [324, 240]], // df498_0
  [15, [324, 240]], // df499_0
  [16, [324, 240]], // df500_0
  [17, [324, 240]], // df501_0
  [18, [324, 240]], // df502_0
  [19, [324, 240]], // df503_0
  [20, [324, 240]], // df504_0
  [21, [324, 240]], // df505_0
  [22, [399, 240]], // df506_0
  [23, [324, 240]], // df507_0
  [24, [324, 240]], // df508_0
  [25, [324, 240]], // df509_0
  [26, [324, 240]], // df510_0
  [27, [324, 240]], // df511_0
  [28, [324, 240]], // df512_0
  [29, [324, 240]], // df513_0
  [30, [324, 240]], // df514_0
  [31, [324, 240]], // df515_0
  [32, [324, 240]], // df516_0
  [33, [324, 240]], // df517_0
  [34, [324, 240]], // df518_0
  [35, [324, 240]], // df519_0
  [36, [324, 240]], // df520_0
  [37, [324, 240]], // df521_0
  [38, [324, 240]], // df522_0
  [39, [324, 240]], // df523_0
  [40, [400, 240]], // df524_0
  [41, [324, 240]], // df525_0
  [42, [324, 240]], // df526_0
  [43, [324, 240]], // df527_0
  [44, [324, 480]], // df528_0
  [45, [324, 240]], // df529_0
  [46, [324, 240]], // df530_0
]);

/** Photo size of scene background id `bg` (s8 view of the header byte). */
export function rop4BgDims(/** @type {any} */ bg) {
  const dims = ROP4_BG_DIMS.get(bg & 0xff);
  if (!dims) throw new RangeError(`rop4 bgdims: background id ${bg} is not staged`);
  return { w: dims[0], h: dims[1] };
}
