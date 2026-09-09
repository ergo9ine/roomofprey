/** [P3-C20] Input verdict classes the RoP3 host publishes on
 *  dataset.rop3SoftkeyTap (keydown `key:${mapped}:${verdict}`, tap
 *  `${lx},${ly}:${verdict}`). */
export function rop3WaitVerdictKind(v) {
  const s = String(v ?? '');
  const tail = s.startsWith('key:') ? s.split(':').slice(2).join(':') : s.replace(/^-?\d+,-?\d+:/, '');
  if (tail === 'advance-page') return 'page';
  if (s.startsWith('key:') && tail === 'advance') return 'close';
  if (tail === 'advance') return 'advance-tap';   // touch: reveal OR close (same verdict)
  if (tail === 'advance:reveal') return 'reveal';
  if (tail === 'advance:dwell') return 'dwell';
  if (tail === 'skip:consume') return 'skip';
  if (tail === 'skip:0x23') return 'skip-arm';
  if (/^select:(shift:|move)/.test(tail)) return 'select-move';
  if (tail === 'select:confirm') return 'select-confirm';
  if (tail === 'select:ignored') return 'select-ignored';
  if (tail === 'popup') return 'popup';
  if (tail === 'closeUp') return 'closeUp';
  return 'other';
}

/** Walk the fake-DOM app by native input until `until(dataset)`. One input per
 *  observation, then 2 pump frames. Fades/delays/yields/banner are never
 *  touched (the pump owns them). A counted box is pressed once ('dwell' ->
 *  OK ignored natively, @0x48c20-@0x48c28) and then left to close itself. */
export async function walkRoP3WaitsByInput({ ds, key, press, tap, flushFrames,
  until = (d) => d.rop3VmIdle === '1' && d.rop3State === 'idle',
  choose = 0, maxFrames = 8000, onFirst = {} }) {
  const tally = { close: 0, page: 0, reveal: 0, dwell: 0, selectMove: 0, selectConfirm: 0, selectIgnored: 0, popup: 0, closeUp: 0, other: 0, selects: [], frames: 0 };
  const seen = new Set(); let dwellText = null; let confirmed = false; let prev = null;
  while (tally.frames < maxFrames) {
    const d = ds();
    if (d.rop3HostError) throw new Error(`rop3 walk: host error ${d.rop3HostError}`);
    if (until(d)) return tally;
    const st = d.rop3State;
    const kind = typeof st === 'string' && st.startsWith('wait:') ? st.slice(5) : null;
    if (kind && onFirst[kind] && !seen.has(kind)) { seen.add(kind); await onFirst[kind](d, tally); continue; }
    if (st !== 'wait:select') confirmed = false;
    if (st === 'wait:dialogue') {
      const text = d.rop3DialogueText;
      if (text !== dwellText) {
        key('Enter');
        const k = rop3WaitVerdictKind(ds().rop3SoftkeyTap);
        if (k === 'dwell') { dwellText = text; tally.dwell += 1; }
        else if (k in tally) tally[k] += 1; else tally.other += 1;
      }
    } else if (st === 'wait:select') {
      if (prev !== 'wait:select') tally.selects.push({ map: d.rop3Map, op: d.rop3SelectOp, sel0: d.rop3SelectSel });
      if (!confirmed) {
        if (d.rop3SelectSel !== String(choose)) { press('2'); tally.selectMove += 1; }
        else { key('Enter'); if (rop3WaitVerdictKind(ds().rop3SoftkeyTap) === 'select-confirm') { tally.selectConfirm += 1; confirmed = true; } }
      }
    } else if (st === 'wait:popup') {
      key('Enter'); if (rop3WaitVerdictKind(ds().rop3SoftkeyTap) === 'popup') tally.popup += 1;
    } else if (st === 'wait:closeUp') {
      tap(120, 200); tally.closeUp += 1;
    } else if (st === 'wait:gameover' || st === 'wait:credits' || st === 'wait:minigame' || st === 'blocked') {
      throw new Error(`rop3 walk: parked on ${st} before the target`);
    } else dwellText = null;
    prev = st;
    await flushFrames(2); tally.frames += 2;
  }
  throw new Error(`rop3 walk: target not reached in ${maxFrames} frames (state=${ds().rop3State}, tally=${JSON.stringify(tally)})`);
}
