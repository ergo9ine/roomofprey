// @ts-check
/**
 * Pack-2 host inspect console — Ending-route console DOM controls (load/nav/item/picks/QA/plan verbs) and console mount.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

/**
 * @param {any} input
 * @param {string} name
 * @returns {number}
 */
export function readRop2RouteNeed(input, name) {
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
export function makeRop2RouteField(controls, id, label, kind = 'number') {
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
export function makeRop2RouteTextArea(controls, id, label) {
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
export function makeRop2RouteGo(controls, id, control, label, handler) {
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
export function mountRop2RouteLoadControls(controls, step, rop2) {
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
export function mountRop2RouteNavControls(controls, step, rop2) {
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
export function mountRop2RouteItemControls(controls, step, rop2, canvasEl) {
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
export function mountRop2RoutePicksControls(controls, rop2, canvasEl, status) {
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
export function parseRop2PickToken(token) {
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
export function mountRop2RouteQaControls(controls, step, rop2, canvasEl) {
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
export async function loadRop2RouteCheckpoint(rop2, canvasEl, qsField) {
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
export function mountRop2RoutePlanControls(controls, step, rop2, canvasEl, persist) {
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
export async function runRop2RoutePlan(rop2, canvasEl, planField, persist) {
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
export async function waitRop2RouteCreditsRelease(rop2, canvasEl) {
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
