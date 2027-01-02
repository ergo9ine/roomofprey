// @ts-check
/**
 * Pack-2 host inspect console — Route-step publishing (terminal/unlock/idle/inspector/error), routeStep runner and live LCD reader.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

/**
 * @param {any} c
 * @param {any} r
 * @param {string} label
 * @returns {void}
 */
export function publishRoute(c, r, label) {
  c.state.inspect.routeSeq += 1;
  const d = c.canvas.dataset;
  d.rop2RouteSeq = String(c.state.inspect.routeSeq);
  d.rop2RouteLabel = String(label);
  d.rop2RouteError = '';
  d.rop2RouteWait = String(r.bank.wait ?? 'idle');
  d.rop2BankJson = JSON.stringify(r.bank);
  d.rop2RouteEffects = r.effects.join(',');
  d.rop2Map = String(r.bank.mapId);
  d.rop2Room = String(r.bank.room);
  d.rop2RouteSprites = String(r.room?.spritesDrawn ?? '');
  d.rop2RouteParts = String(r.room?.partsDrawn ?? '');
  if (r.profileSaved) c.persistRoP2Profile();
  if (r.terminal) publishRop2RouteTerminal(c, r, d);
  else publishRop2RouteIdle(c, r, d, label);
  publishRop2RouteInspector(c, r, label);
}

/**
 * @param {any} c
 * @param {any} r
 * @param {any} d
 * @returns {void}
 */
export function publishRop2RouteTerminal(c, r, d) {
  d.rop2TerminalJson = JSON.stringify(r.terminal);
  d.rop2TerminalKind = r.terminal.kind;
  d.rop2GameoverId = r.terminal.kind === 'gameover' ? String(r.terminal.id) : '';
  d.rop2UnlockId = r.terminal.kind === 'unlock' ? String(r.terminal.id) : '';
  d.rop2State = r.terminal.kind === 'gameover' ? 'gameover' : (r.terminal.kind === 'credits' ? 'credits' : 'unlock');
  if (r.terminal.kind === 'gameover') {
    // The native GAMEOVER surface (QuikSave modal) mounts at the wait; it
    // flushes the ending bank at modal frame 1 through the seam.
    c.ensureRop2GameOverMount();
    c.rop2Status(`검은방 2 — 게임오버: ${r.terminal.line} [gameover ${r.terminal.id}]`);
    return;
  }
  if (r.terminal.kind === 'credits') {
    // Slot-26 park marker from a single-step verb: stop AT the park like
    // gameover — the rAF pump mounts the roll owner from the credits wait.
    c.ensureRop2CreditsMount();
    c.rop2Status('검은방 2 — 스태프 롤 (엔딩 크레딧)');
    return;
  }
  publishRop2RouteUnlock(c, r, d);
}

/**
 * END-unlock: the QuikSave notice is REAL here — the native 508 B "at" run
 * record + item bag go through the saves adapter now that the ending bit is
 * latched (stable room idle only).
 * @param {any} c
 * @param {any} r
 * @param {any} d
 * @returns {void}
 */
export function publishRop2RouteUnlock(c, r, d) {
  const canQuikSave = r.bank.wait === null || r.bank.wait === 'idle';
  const runOk = canQuikSave && c.state.session.host.saves.saveRun();
  if (runOk) {
    d.rop2SaveBank = JSON.stringify(c.runDigest());
    c.rop2Status(`검은방 2 — ${r.terminal.line} 기록 해금 (QuikSave 저장 완료: 런 at+ia + 프로필 ending ${r.terminal.id})`);
    return;
  }
  c.rop2Status(`검은방 2 — ${r.terminal.line} 기록 해금 (QuikSave 미저장: 런 대기 상태 ${String(r.bank.wait)}) [profile ending ${r.terminal.id}]`);
}

/**
 * @param {any} c
 * @param {any} r
 * @param {any} d
 * @param {string} label
 * @returns {void}
 */
export function publishRop2RouteIdle(c, r, d, label) {
  d.rop2TerminalJson = 'none';
  d.rop2TerminalKind = '';
  d.rop2State = r.bank.wait === null ? 'idle' : `wait:${r.bank.wait}`;
  c.rop2Status(`검은방 2 — 장면 ${r.bank.mapId} · 방 ${r.bank.room} (${label})`);
}

/**
 * @param {any} c
 * @param {any} r
 * @param {string} label
 * @returns {void}
 */
export function publishRop2RouteInspector(c, r, label) {
  if (!c.INSPECT) return;
  const inspectorEl = c.inspectorEl;
  if (!inspectorEl) return;
  inspectorEl.hidden = false;
  let pre = inspectorEl.querySelector('pre[data-rop2-route]');
  if (!pre) {
    pre = document.createElement('pre');
    pre.setAttribute('data-rop2-route', '1');
    inspectorEl.append(pre);
  }
  pre.textContent = JSON.stringify({
    game: 2, routeSeq: c.state.inspect.routeSeq, label,
    wait: r.bank.wait,
    mapId: r.bank.mapId, room: r.bank.room,
    bank: r.bank,
    effects: r.effects,
    terminal: r.terminal,
    profileEndings: r.bank.profileEndings,
    gameoverId: r.terminal?.kind === 'gameover' ? r.terminal.id : null,
    terminalLine: r.terminal?.line ?? null,
  }, null, 2);
}

/**
 * @param {any} c
 * @param {any} error
 * @param {string} label
 * @returns {void}
 */
export function publishRouteError(c, error, label) {
  c.state.inspect.routeSeq += 1;
  c.canvas.dataset.rop2RouteSeq = String(c.state.inspect.routeSeq);
  c.canvas.dataset.rop2RouteLabel = String(label);
  c.canvas.dataset.rop2RouteError = String(error?.message ?? error);
  c.rop2Status(`검은방 2 — 라우트 단계 오류: ${String(error?.message ?? error)}`);
}

/**
 * [p2-F5] one route step = one logical GameFrame_Process: the pump hands the
 * session over for the whole await (see `state.frame.routeBusy`).
 * @param {any} c
 * @param {() => Promise<any>} fn
 * @param {string} label
 * @returns {Promise<void>}
 */
export async function routeStep(c, fn, label) {
  const wasBusy = c.state.frame.routeBusy;
  c.state.frame.routeBusy = true;
  try {
    publishRoute(c, await fn(), label);
  } catch (error) {
    publishRouteError(c, error, label);
  } finally {
    c.state.frame.routeBusy = wasBusy;
  }
}

/**
 * @param {any} c
 * @returns {{ lcdW: number, lcdH: number }}
 */
export function liveLcd(c) {
  return {
    lcdW: Number.isInteger(c.canvas?.width) && c.canvas.width > 0 ? c.canvas.width : 240,
    lcdH: Number.isInteger(c.canvas?.height) && c.canvas.height > 0 ? c.canvas.height : 400,
  };
}
