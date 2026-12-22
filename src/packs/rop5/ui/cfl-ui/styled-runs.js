// @ts-check
/**
 * Parse `\x07<digit>` / `\x0b` inline colour tags into canonical `styledRuns`.
 * @param {string} text
 * @returns {Array<{ colorIndex: number | null, text: string }>}
 */
export function parseStyledRuns(text) {
  const raw = String(text ?? '');
  /** @type {Array<{ colorIndex: number | null, text: string }>} */
  const out = [];
  /** @type {Array<number | null>} */
  const stack = [];
  /** @type {number | null} */
  let colorIndex = null;
  let cur = '';
  const flush = () => {
    if (cur === '') return;
    const last = out[out.length - 1];
    if (last && last.colorIndex === colorIndex) last.text += cur;
    else out.push({ colorIndex, text: cur });
    cur = '';
  };
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\u0007') {
      const next = raw[i + 1];
      if (next !== undefined && next >= '0' && next <= '9') {
        flush();
        stack.push(colorIndex);
        colorIndex = Number(next);
        i += 1;
      }
      continue;
    }
    if (ch === '\u000b') {
      flush();
      colorIndex = stack.length > 0 ? (stack.pop() ?? null) : null;
      continue;
    }
    cur += ch;
  }
  flush();
  return out;
}
