// @ts-check
/**
 * Compact the 22px page markers when the list overflows its rail. The
 * guest computes a signed float gap and rounds the overlap toward zero.
 * Using integer spacing alone lets long lists run past the bottom edge.
 */
export function scrollPipY(top, height, count, index) {
  const size = 22;
  if (count <= 1 || size * count <= height) return top + Math.floor((height - size * count) / 2) + index * size;
  const gap = Math.fround((height - size * count) / (count - 1));
  return top + index * size + Math.ceil(index * gap);
}
