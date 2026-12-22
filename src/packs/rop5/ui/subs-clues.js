// GameEvSpSubs::SetQuestion @0x1804aa. Centre the revealed 130px
// panels, with five pixels between them. The hit map and the canvas
// share this transform, including rounding on a scaled surface.
export function rop5SubsClueRect(index, count, w, h) {
  const span = count * 130 + (count - 1) * 5;
  const x = 480 - (span >> 1) + index * 135;
  return {
    x: Math.round(x * w / 960), y: Math.round(425 * h / 640),
    w: Math.round(130 * w / 960), h: Math.round(130 * h / 640),
  };
}
