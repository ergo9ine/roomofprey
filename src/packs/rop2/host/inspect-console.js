// @ts-check
/**
 * Pack-2 host inspect console.
 *
 * The ending-route console (`?inspect=1`), the route-step publisher, the
 * inspect harness controls, the canvas/DOM artifact cleanup and the
 * inspect-only notebook DOM mirror. Extracted from `src/packs/rop2/index.js`
 * lines 9612-10132 plus the standalone artifact/console helpers; every ARM
 * `@ 0x...` provenance comment and `canvas.dataset.rop2*`/`roomofprey2.*`
 * storage key is preserved. DOM construction is safe-only (`createElement` +
 * `textContent`, never `innerHTML`).
 */

import { isInspectMode } from '../../../ui/frame-shell.js';

/**
 * @param {any} c
 * @param {any} r
 * @param {string} label
 * @returns {void}
 */
function publishRoute(c, r, label) {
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
function publishRop2RouteTerminal(c, r, d) {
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
function publishRop2RouteUnlock(c, r, d) {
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
function publishRop2RouteIdle(c, r, d, label) {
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
function publishRop2RouteInspector(c, r, label) {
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
function publishRouteError(c, error, label) {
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
async function routeStep(c, fn, label) {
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
 * INSPECT-only harness controls: mounted once a run has started (new game via
 * #rop2-start OR the native title, or a continue landing).
 * @param {any} c
 * @returns {void}
 */
function mountRoP2InspectHarness(c) {
  if (c.canvas.dataset.rop2RouteConsole === 'mounted') return; // idempotent
  mountRop2InspectDialogueButton(c);
  mountRop2InspectVerbButtons(c);
  mountRop2RouteConsole(c.rop2, {
    routeStep: (fn, label) => routeStep(c, fn, label),
    canvas: c.canvas,
    persist: () => c.persistRoP2Profile(),
    status: (message) => c.rop2Status(message),
  });
}

/**
 * @param {any} c
 * @returns {void}
 */
function mountRop2InspectDialogueButton(c) {
  const dialogue = c.mkButton('rop2-dialogue', 'dialogue', '대화');
  if (!dialogue || typeof dialogue.addEventListener !== 'function') return;
  dialogue.addEventListener('click', () => {
    // The inspect control must reproduce a FRESH opening drain: startNewGame
    // re-seeds the run switch banks (native initSwitch), so the re-entered
    // first scene is the intro arm again.
    try {
      if (c.rop2.session.wait !== null || c.rop2.session.busy) c.rop2.runToIdle();
      c.rop2.session.startNewGame();
    } catch (/** @type {any} */ error) {
      c.canvas.dataset.rop2DialogueError = String(error?.message ?? error);
      return;
    }
    c.rop2.drainOpening({ holdDialogue: true, alreadyEntered: true }).then(/** @param {any} held */ (held) => {
      c.canvas.dataset.rop2DialogueState = held.held ? 'held' : 'idle';
      c.canvas.dataset.rop2DialogueSprites = String(held.room.spritesDrawn);
      c.canvas.dataset.rop2DialogueText = held.dialogue ? held.dialogue.rawText : '';
      c.canvas.dataset.rop2DialogueGlyphs = String(held.rendered.drawn);
      c.canvas.dataset.rop2DialoguePages = String(held.rendered.pageCount ?? 1);
      c.canvas.dataset.rop2DialogueHasMore = held.rendered.hasMore ? '1' : '0';
      c.canvas.dataset.rop2Band = JSON.stringify(held.room?.hudBand ?? null);
    }).catch(/** @param {any} err */ (err) => { c.canvas.dataset.rop2DialogueError = String(err?.message || err); });
  });
}

/**
 * @param {any} c
 * @returns {void}
 */
function mountRop2InspectVerbButtons(c) {
  const investigate = c.mkButton('rop2-investigate', 'inspect', '조사');
  if (investigate && typeof investigate.addEventListener === 'function') investigate.addEventListener('click', async () => {
    const r = await c.rop2.investigate(3);
    c.canvas.dataset.rop2Investigate = r.dispatched && r.idle ? 'idle' : `wait:${r.idle ? 'idle' : 'busy'}`;
    c.canvas.dataset.rop2InvestigateEffects = r.effects.join(',');
  });
  const minigame = c.mkButton('rop2-minigame', 'minigame', '미니게임(op20)');
  if (minigame && typeof minigame.addEventListener === 'function') minigame.addEventListener('click', () => mountRop2InspectMinigame(c));
  const notebook = c.mkButton('rop2-notebook', 'notebook', '노트');
  if (notebook && typeof notebook.addEventListener === 'function') notebook.addEventListener('click', () => {
    // The harness note control opens the NATIVE menu; queued behind taps so
    // input never races.
    c.state.menu.tapQueue.push(async () => {
      if (c.state.menu.active.isOpen()) c.state.menu.active.close();
      await c.openRoP2NativeMenu();
    });
    void c.drainRoP2MenuTapQueue();
  });
  const notebookDom = c.mkButton('rop2-notebook-dom', 'notebook-dom', '노트(DOM 미러)');
  if (notebookDom && typeof notebookDom.addEventListener === 'function') notebookDom.addEventListener('click', () => {
    openRoP2Notebook(c.rop2, c.canvas, { inspect: c.INSPECT });
  });
}

/**
 * Harness TRIGGER ONLY: drive scene 92 to its real op20 handoff. The mounted
 * minigame surface owns everything from wait='minigame' on; the verdict is
 * played by the caller's inputs, never auto-succeeded.
 * @param {any} c
 * @returns {void}
 */
function mountRop2InspectMinigame(c) {
  // Re-fire safe: a focused button's Enter would otherwise re-enter a scene
  // while the handoff wait still owns the session.
  if (c.rop2.session.wait === 'minigame' || c.state.mini.active) return;
  try {
    const launch = c.rop2.driveToMinigame(92);
    if (!launch) { c.canvas.dataset.rop2MiniOutcome = 'no-op20'; return; }
    void c.mountRop2Minigame();
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MiniError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @returns {{ lcdW: number, lcdH: number }}
 */
function liveLcd(c) {
  return {
    lcdW: Number.isInteger(c.canvas?.width) && c.canvas.width > 0 ? c.canvas.width : 240,
    lcdH: Number.isInteger(c.canvas?.height) && c.canvas.height > 0 ? c.canvas.height : 400,
  };
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function resetRop2CanvasArtifacts(canvas) {
  if (!canvas) return;
  clearRop2CanvasDataset(canvas);
  if (typeof canvas.removeAttribute === 'function') canvas.removeAttribute('style');
  resetRop2CanvasStyle(canvas);
  replaceRop2CanvasChildren(canvas);
}

/**
 * @param {any} canvas
 * @returns {void}
 */
function clearRop2CanvasDataset(canvas) {
  if (!canvas.dataset) return;
  delete canvas.dataset.game;
  for (const key of Object.keys(canvas.dataset)) {
    if (key.startsWith('rop2')) delete canvas.dataset[key];
  }
}

/**
 * @param {any} canvas
 * @returns {void}
 */
function resetRop2CanvasStyle(canvas) {
  if (!canvas.style || typeof canvas.style !== 'object') return;
  canvas.style.width = '';
  canvas.style.height = '';
  if ('cssText' in canvas.style) canvas.style.cssText = '';
}

/**
 * @param {any} canvas
 * @returns {void}
 */
function replaceRop2CanvasChildren(canvas) {
  if (typeof canvas.replaceChildren === 'function') {
    canvas.replaceChildren();
    return;
  }
  if (!('firstChild' in canvas) || typeof canvas.removeChild !== 'function') return;
  while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
}

/**
 * @param {any} canvas
 * @returns {void}
 */
export function cleanupRop2DomArtifacts(canvas) {
  resetRop2CanvasArtifacts(canvas);
  if (typeof document === 'undefined') return;
  const panel = typeof document.getElementById === 'function' ? document.getElementById('rop2-notebook-panel') : null;
  if (panel && typeof panel.remove === 'function') panel.remove();
  const controls = typeof document.querySelector === 'function' ? document.querySelector('.controls') : null;
  if (!controls || typeof controls.querySelectorAll !== 'function') return;
  for (const el of controls.querySelectorAll('[data-rop2-control], [data-rop2-field]')) {
    const wrap = typeof el.closest === 'function' ? el.closest('label') : null;
    if (wrap && wrap !== controls && typeof wrap.remove === 'function') wrap.remove();
    else if (typeof el.remove === 'function') el.remove();
  }
}

/**
 * @param {any} input
 * @param {string} name
 * @returns {number}
 */
function readRop2RouteNeed(input, name) {
  const raw = String(input.value).trim();
  input.value = '';
  if (!/^\d+$/.test(raw)) throw new Error(`rop2 route console: ${name} needs digits (got "${raw}")`);
  return Number(raw);
}

/**
 * @param {any} controls
 * @param {string} id
 * @param {string} label
 * @param {'number'|'text'|'textarea'} [kind]
 * @returns {any}
 */
function makeRop2RouteField(controls, id, label, kind = 'number') {
  const wrap = document.createElement('label');
  wrap.textContent = label;
  const input = document.createElement('input');
  input.type = kind === 'number' ? 'number' : 'text';
  input.id = id;
  if (kind === 'number') input.min = '0';
  input.style.cssText = kind === 'number' ? 'width:56px' : 'width:150px';
  input.setAttribute('data-rop2-field', id);
  wrap.append(input);
  controls.append(wrap);
  return input;
}

/**
 * @param {any} controls
 * @param {string} id
 * @param {string} label
 * @returns {any}
 */
function makeRop2RouteTextArea(controls, id, label) {
  const wrap = document.createElement('label');
  wrap.textContent = label;
  const field = document.createElement('textarea');
  field.id = id;
  field.style.cssText = 'width:220px;height:36px;font:9px/1.2 monospace';
  field.setAttribute('data-rop2-field', id);
  wrap.append(field);
  controls.append(wrap);
  return field;
}

/**
 * @param {any} controls
 * @param {string} id
 * @param {string} control
 * @param {string} label
 * @param {() => void} handler
 * @returns {any}
 */
function makeRop2RouteGo(controls, id, control, label, handler) {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = id;
  b.setAttribute('data-rop2-control', control);
  b.textContent = label;
  b.addEventListener('click', handler);
  controls.append(b);
  return b;
}

/**
 * @param {any} controls
 * @param {(fn: () => Promise<any>, label: string) => void} step
 * @param {any} rop2
 * @returns {void}
 */
function mountRop2RouteLoadControls(controls, step, rop2) {
  const sceneField = makeRop2RouteField(controls, 'rop2-loader-scene', '장면');
  makeRop2RouteGo(controls, 'rop2-loader-enter', 'loader', '로더 진입', () => {
    step(() => rop2.routeEnter(readRop2RouteNeed(sceneField, 'scene')), 'loader-enter');
  });
  const triggerField = makeRop2RouteField(controls, 'rop2-dispatch-trigger', '트리거');
  const eventField = makeRop2RouteField(controls, 'rop2-dispatch-event', '이벤트');
  makeRop2RouteGo(controls, 'rop2-dispatch-run', 'dispatch', '이벤트 발생', () => {
    step(() => rop2.routeDispatch(readRop2RouteNeed(triggerField, 'trigger'), readRop2RouteNeed(eventField, 'event')), 'dispatch-run');
  });
}

/**
 * @param {any} controls
 * @param {(fn: () => Promise<any>, label: string) => void} step
 * @param {any} rop2
 * @returns {void}
 */
function mountRop2RouteNavControls(controls, step, rop2) {
  // G1 navigation verbs: real door/object hit, map-edge walk, item merge.
  const doorField = makeRop2RouteField(controls, 'rop2-door-event', '문이벤트');
  makeRop2RouteGo(controls, 'rop2-door-go', 'door', '문 열기', () => {
    step(() => rop2.routeDoor(readRop2RouteNeed(doorField, 'door')), 'door-hit');
  });
  const edgeField = makeRop2RouteField(controls, 'rop2-edge-dir', '출구방향');
  makeRop2RouteGo(controls, 'rop2-edge-go', 'edge', '출구로 이동', () => {
    step(() => rop2.routeEdge(readRop2RouteNeed(edgeField, 'edge')), 'edge-walk');
  });
  const mixA = makeRop2RouteField(controls, 'rop2-mix-a', '결합A');
  const mixB = makeRop2RouteField(controls, 'rop2-mix-b', '결합B');
  makeRop2RouteGo(controls, 'rop2-mix-go', 'mix', '아이템 결합', () => {
    step(() => rop2.routeMix(readRop2RouteNeed(mixA, 'mix-a'), readRop2RouteNeed(mixB, 'mix-b')), 'item-merge');
  });
}

/**
 * G5 item verbs + the G7 character-switch verb.
 * @param {any} controls
 * @param {(fn: () => Promise<any>, label: string) => void} step
 * @param {any} rop2
 * @param {any} canvasEl
 * @returns {void}
 */
function mountRop2RouteItemControls(controls, step, rop2, canvasEl) {
  const useField = makeRop2RouteField(controls, 'rop2-use-slot', '사용슬롯');
  makeRop2RouteGo(controls, 'rop2-use-go', 'use', '아이템 사용', () => {
    step(() => rop2.routeUse(readRop2RouteNeed(useField, 'use')), 'item-use');
  });
  const disasmField = makeRop2RouteField(controls, 'rop2-disasm-slot', '분해슬롯');
  makeRop2RouteGo(controls, 'rop2-disasm-go', 'disasm', '아이템 분해', () => {
    step(() => rop2.routeDisasm(readRop2RouteNeed(disasmField, 'disasm')), 'item-disasm');
  });
  // G7 character-switch verb: the CharSelMenu OK key (setUseChar @ 0x400d0).
  const charField = makeRop2RouteField(controls, 'rop2-char-id', '행동캐릭터');
  makeRop2RouteGo(controls, 'rop2-char-go', 'char', '캐릭터 전환', () => {
    const roster = (rop2.routeCharRoster ? rop2.routeCharRoster() : []).join(',');
    canvasEl.dataset.rop2CharRoster = roster;
    step(() => rop2.routeCharMenu(readRop2RouteNeed(charField, 'char')), 'char-menu');
  });
}

/**
 * @param {any} controls
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {(message: string) => void} status
 * @returns {void}
 */
function mountRop2RoutePicksControls(controls, rop2, canvasEl, status) {
  const picksWrap = document.createElement('label');
  picksWrap.textContent = '택 queue';
  const picksField = document.createElement('input');
  picksField.type = 'text';
  picksField.id = 'rop2-route-picks';
  picksField.style.cssText = 'width:150px';
  picksField.setAttribute('data-rop2-field', 'rop2-route-picks');
  picksWrap.append(picksField);
  controls.append(picksWrap);
  makeRop2RouteGo(controls, 'rop2-picks-set', 'picks', '택 채움', () => {
    const raw = String(picksField.value).trim();
    picksField.value = '';
    const parsed = raw.length === 0 ? [] : raw.split(',').map((token) => parseRop2PickToken(token));
    const n = rop2.setRoutePicks(parsed);
    canvasEl.dataset.rop2RoutePicks = String(n);
    status(`검은방 2 — 내비 택 ${n}개 채움`); // [p2-F1] routed through the gated sink
  });
}

/**
 * @param {string} token
 * @returns {any}
 */
function parseRop2PickToken(token) {
  const t = token.trim();
  if (t === 'mg:success' || t === 'mg:failure' || t === 'mg:return') return { mg: t.slice(3) };
  if (/^\d+$/.test(t)) return Number(t);
  throw new Error(`rop2 route console: bad pick token "${t}"`);
}

/**
 * ---- G6 fast-QA console (OPT-IN: only the fast harness clicks these). ----
 * Prefix checkpoint: the game's OWN pack room checkpoint (exportCheckpoint /
 * importCheckpoint — stable room idle only), under the pack-2 QA key.
 * @param {any} controls
 * @param {(fn: () => Promise<any>, label: string) => void} step
 * @param {any} rop2
 * @param {any} canvasEl
 * @returns {void}
 */
function mountRop2RouteQaControls(controls, step, rop2, canvasEl) {
  makeRop2RouteGo(controls, 'rop2-qs-save', 'qssave', 'QA 저장', () => {
    step(async () => {
      const saved = rop2.routeCheckpointSave();
      canvasEl.dataset.rop2QsEnvelope = JSON.stringify(saved);
      canvasEl.dataset.rop2QsMap = String(saved.bank.mapId);
      try { window.localStorage.setItem('roomofprey2.save.qa', JSON.stringify(saved)); } catch { /* expected: QA mirror */ }
      return { bank: saved.bank, effects: ['checkpointSave'], dispatched: true, room: null, profileSaved: null, terminal: null };
    }, 'checkpoint-save');
  });
  const qsField = makeRop2RouteTextArea(controls, 'rop2-qs-json', 'QA체크 JSON');
  makeRop2RouteGo(controls, 'rop2-qs-load', 'qsload', 'QA 부팅', () => {
    step(async () => loadRop2RouteCheckpoint(rop2, canvasEl, qsField), 'checkpoint-load');
  });
}

/**
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {any} qsField
 * @returns {Promise<any>}
 */
async function loadRop2RouteCheckpoint(rop2, canvasEl, qsField) {
  const raw = String(qsField.value).trim() || (window.localStorage.getItem('roomofprey2.save.qa') ?? '');
  qsField.value = '';
  if (!raw) throw new Error('rop2 QA: 체크포인트가 비어 있음');
  let env;
  try {
    env = JSON.parse(raw);
  } catch (/** @type {any} */ error) {
    throw new Error(`rop2 QA: 체크포인트 JSON 오류 (${error.message})`, { cause: error });
  }
  if (!env?.checkpoint) throw new Error('rop2 QA: 체크포인트 페이로드 없음');
  const r = await rop2.routeCheckpointLoad(env.checkpoint);
  canvasEl.dataset.rop2QsLoaded = String(r.bank.mapId);
  return r;
}

/**
 * Fast plan run: the whole divergent tail (or the full route) in ONE real
 * click — tick-accel + skip-drive (stop at select/popup/handoff: decisions are
 * NEVER skipped), per-step banks + metrics published to `dataset.rop2PlanLog`.
 * @param {any} controls
 * @param {(fn: () => Promise<any>, label: string) => void} step
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {() => void} persist
 * @returns {void}
 */
function mountRop2RoutePlanControls(controls, step, rop2, canvasEl, persist) {
  const planField = makeRop2RouteTextArea(controls, 'rop2-plan-json', 'fast plan JSON');
  makeRop2RouteGo(controls, 'rop2-plan-go', 'plan', 'fast 실행', () => {
    step(async () => runRop2RoutePlan(rop2, canvasEl, planField, persist), 'plan-run');
  });
}

/**
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {any} planField
 * @param {() => void} persist
 * @returns {Promise<any>}
 */
async function runRop2RoutePlan(rop2, canvasEl, planField, persist) {
  let plan;
  try {
    plan = JSON.parse(String(planField.value));
  } catch (/** @type {any} */ error) {
    throw new Error(`rop2 plan: JSON 오류 (${error.message})`, { cause: error });
  }
  planField.value = '';
  if (!Array.isArray(plan?.steps) || plan.steps.length === 0) throw new Error('rop2 plan: steps[] 필요');
  const t0 = Date.now();
  const res = await rop2.routePlanRun(plan, {
    // Credits handoff (RoP2 branch only): the runner stopped AT the slot-26
    // staff-roll park like gameover instead of throwing. The rAF pump's roll
    // owner is already driving the native free path, so wait here for ITS
    // release — the release is observed, never taken.
    awaitCreditsRelease: async () => waitRop2RouteCreditsRelease(rop2, canvasEl),
  });
  for (const st of res.steps) if (st.profileSaved) persist();
  canvasEl.dataset.rop2PlanLog = JSON.stringify(res.steps);
  canvasEl.dataset.rop2PlanMs = String(Date.now() - t0);
  const last = res.steps[res.steps.length - 1];
  return { bank: res.bank, effects: last.effects, dispatched: true, room: last.room, profileSaved: last.profileSaved, terminal: res.terminal };
}

/**
 * @param {any} rop2
 * @param {any} canvasEl
 * @returns {Promise<void>}
 */
async function waitRop2RouteCreditsRelease(rop2, canvasEl) {
  const waitStart = Date.now();
  for (;;) {
    const rollError = canvasEl.dataset.rop2CreditsError;
    if (rollError) throw new Error(`rop2 plan: credits roll failed: ${rollError}`);
    if (canvasEl.dataset.rop2Credits === 'free' && rop2.session.wait !== 'credits') return;
    if (Date.now() - waitStart > 240000) {
      throw new Error(`rop2 plan: credits roll did not free (wait=${String(rop2.session.wait)})`);
    }
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  }
}

/**
 * GAME-PACK 2 ending-route console (pack-scoped): the browser mirror of a
 * model route's legal verbs. The route driver feeds these with real keyboard
 * typing + clicks.
 * @param {any} rop2
 * @param {{ routeStep: (fn: () => Promise<any>, label: string) => void, canvas: any, persist?: () => void, status?: (message: string) => void }} deps
 * @returns {any | null}
 */
export function mountRop2RouteConsole(rop2, { routeStep: step, canvas: canvasEl, persist = () => {}, status = () => {} }) {
  const controls = typeof document.querySelector === 'function' ? document.querySelector('.controls') : null;
  if (!controls) return null;
  mountRop2RouteLoadControls(controls, step, rop2);
  mountRop2RouteNavControls(controls, step, rop2);
  mountRop2RouteItemControls(controls, step, rop2, canvasEl);
  mountRop2RoutePicksControls(controls, rop2, canvasEl, status);
  mountRop2RouteQaControls(controls, step, rop2, canvasEl);
  mountRop2RoutePlanControls(controls, step, rop2, canvasEl, persist);
  canvasEl.dataset.rop2RouteConsole = 'mounted';
  return canvasEl;
}

/**
 * Inspect-only DOM mirror of the RoP2 content model (harness aid). It left the
 * normal user path: the MENU softkey opens the NATIVE raster menu instead.
 * @param {any} rop2
 * @param {any} canvasEl
 * @param {{ tab?: string, inspect?: boolean }} [options]
 * @returns {any | null}
 */
export function openRoP2Notebook(rop2, canvasEl, { tab = 'items', inspect } = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  if (!readRop2InspectOn(inspect)) {
    canvasEl.dataset.rop2Notebook = 'inspect-only';
    return null;
  }
  const model = rop2.notebookModel();
  if (!model) { canvasEl.dataset.rop2Notebook = 'none'; return null; }
  const panel = ensureRop2NotebookPanel();
  const active = tab === 'keywords' || tab === 'chars' ? tab : 'items';
  renderRop2NotebookPanel(panel, model, active);
  publishRop2NotebookDataset(canvasEl, model, active);
  return panel;
}

/**
 * @param {boolean | undefined} inspect
 * @returns {boolean}
 */
function readRop2InspectOn(inspect) {
  if (inspect !== undefined) return Boolean(inspect);
  if (/** @type {any} */ (globalThis).INSPECT !== undefined) return Boolean(/** @type {any} */ (globalThis).INSPECT);
  return typeof isInspectMode === 'function'
    && isInspectMode(typeof location !== 'undefined' ? location.search : '');
}

/**
 * @returns {any}
 */
function ensureRop2NotebookPanel() {
  let panel = document.getElementById('rop2-notebook-panel');
  if (panel) return panel;
  panel = document.createElement('div');
  panel.id = 'rop2-notebook-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '검은방 2 노트');
  panel.style.cssText = 'position:absolute;right:8px;top:8px;width:150px;max-height:280px;overflow:auto;background:rgba(12,12,16,0.94);color:#fff;border:1px solid #444;font:10px/1.5 monospace;padding:6px;z-index:40';
  const wrap = typeof document.querySelector === 'function' ? document.querySelector('.frame-wrap') : document.body;
  (wrap || document.body).append(panel);
  return panel;
}

/**
 * @param {any} panel
 * @param {any} model
 * @param {string} active
 * @returns {void}
 */
function renderRop2NotebookPanel(panel, model, active) {
  panel.hidden = false;
  panel.replaceChildren();
  panel.append(makeRop2NotebookHead(), makeRop2NotebookTabs(active), makeRop2NotebookBody(model));
}

/**
 * @returns {any}
 */
function makeRop2NotebookHead() {
  const head = document.createElement('div');
  const titleEl = document.createElement('b');
  titleEl.textContent = '검은방 2 노트';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'rop2-notebook-close';
  closeBtn.setAttribute('data-rop2-notebook-control', 'close');
  closeBtn.setAttribute('aria-label', '노트 닫기');
  closeBtn.textContent = '닫기';
  head.append(titleEl, ' ', closeBtn);
  return head;
}

/**
 * @param {string} active
 * @returns {any}
 */
function makeRop2NotebookTabs(active) {
  const tabRow = document.createElement('div');
  tabRow.setAttribute('data-rop2-notebook-tabs', '1');
  for (const t of ['items', 'keywords', 'chars']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `rop2-notebook-tab-${t}`;
    b.setAttribute('data-rop2-notebook-control', 'tab');
    b.setAttribute('data-tab', t);
    b.setAttribute('aria-pressed', String(t === active));
    b.textContent = readRop2NotebookTabLabel(t);
    tabRow.append(b);
  }
  return tabRow;
}

/**
 * @param {string} t
 * @returns {string}
 */
function readRop2NotebookTabLabel(t) {
  if (t === 'items') return '아이템';
  if (t === 'keywords') return '키워드';
  return '캐릭터';
}

/**
 * @param {any} model
 * @returns {any}
 */
function makeRop2NotebookBody(model) {
  const body = document.createElement('div');
  const itemNames = model.items.slice(0, 12).map(/** @param {any} i */ (i) => i.name).join(' / ');
  const kwSubjects = model.keywords.slice(0, 8).map(/** @param {any} k */ (k) => k.subject).join(' / ');
  const charNames = model.chars.slice(0, 6).map(/** @param {any} ch */ (ch) => ch.name).join(' / ');
  const rows = [
    `현재 방: ${model.roomTitle ?? ''}`,
    `아이템(${model.itemCount}): ${itemNames}…`,
    `키워드(${model.keywordCount}): ${kwSubjects}…`,
    `캐릭터(${model.charCount}): ${charNames}`,
  ];
  for (const line of rows) {
    const row = document.createElement('div');
    row.textContent = line;
    body.append(row);
  }
  return body;
}

/**
 * @param {any} canvasEl
 * @param {any} model
 * @param {string} active
 * @returns {void}
 */
function publishRop2NotebookDataset(canvasEl, model, active) {
  canvasEl.dataset.rop2Notebook = 'open';
  canvasEl.dataset.rop2NotebookTab = active;
  canvasEl.dataset.rop2NotebookItems = String(model.itemCount);
  canvasEl.dataset.rop2NotebookKeywords = String(model.keywordCount);
  canvasEl.dataset.rop2NotebookChars = String(model.charCount);
  canvasEl.dataset.rop2NotebookRoom = model.roomTitle ?? '';
}

/**
 * @param {any} canvasEl
 * @returns {void}
 */
export function closeRoP2Notebook(canvasEl) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const panel = document.getElementById('rop2-notebook-panel');
  if (panel) panel.hidden = true;
  if (canvasEl) canvasEl.dataset.rop2Notebook = 'closed';
}

/**
 * Install the inspect-console lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2InspectConsoleHost(c) {
  const api = {
    publishRoute: /** @param {any} r @param {any} label */ (r, label) => publishRoute(c, r, label),
    publishRouteError: /** @param {any} error @param {any} label */ (error, label) => publishRouteError(c, error, label),
    routeStep: /** @param {any} fn @param {any} label */ (fn, label) => routeStep(c, fn, label),
    mountRoP2InspectHarness: () => mountRoP2InspectHarness(c),
    liveLcd: () => liveLcd(c),
  };
  Object.assign(c, api);
  return api;
}

export { publishRoute, publishRouteError, routeStep, mountRoP2InspectHarness, liveLcd };
