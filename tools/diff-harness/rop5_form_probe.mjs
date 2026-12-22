// Standalone counterpart to run_scenario_formprobe. Use a fresh boot and
// hold the title's animation callback while the same UI manager is running.
// Loading an image can request another sprite or bitmap. Drain the mount
// without spending animation ticks, then capture one complete draw.
import { probeModels } from './rop5_probe_models.mjs';

export async function openFormProbe(h) {
  const boot = await h.boot();
  const manager = boot.cflUi();
  const surface = boot.cflUiSurface;
  const models = probeModels(boot.boot().tables);
  const factories = { ...boot.cflUiForms(), ...boot.cflUiInGameForms(), ...boot.cflUiMinigameForms() };
  const adapters = new Map();
  function begin() {
    h.beginScenario();
  }
  begin();
  async function render() {
    for (let pass = 0; pass < 12; pass += 1) {
      h.discardOps();
      surface.draw();
      if (surface.pending() === 0) return;
      if (!await surface.drain()) throw new Error('Form asset queue did not drain');
    }
    throw new Error('Unstable form asset dependencies');
  }
  async function open(id, kind, model = {}, lifecycle = {}) {
    const parsed = await surface.load(id);
    const adapter = factories[kind](parsed, { surface: manager.surface, ...model });
    surface.show(adapter.form, lifecycle);
    adapters.set(id, adapter);
    await render();
    return adapter;
  }
  function close(id) {
    if (!surface.close(id)) throw new Error('No mounted form ' + id);
    adapters.delete(id);
  }
  let releasePending = false;
  const pump = { foreground: false, present: true };
  function advance(count, process = true) {
    if (releasePending) {
      count += 1;
      releasePending = false;
    }
    for (let i = 0; i < count; i += 1) {
      h.tick += 1;
      h._clockMs += boot.clock().frameMs;
      boot.clock().step(h.clockNow(), () => {
        if (process) {
          surface.tick(pump);
          pump.afterTick?.();
        }
      });
      surface.stepEffects();
    }
  }
  function contact(type, x, y, process = true) {
    const prev = h.lastFormPointer;
    h.dispatchPointer(type, x, y, { buttons: type === 'pointerup' ? 0 : 1 });
    const result = h.lastFormPointer;
    if (!result || prev === result) throw new Error('No UI dispatch for ' + type + ' at ' + x + ',' + y);
    if (!process) surface.present();
    else if (type === 'pointerup') releasePending = true;
    else advance(1);
    return result;
  }
  function tap(x, y, { process = true } = {}) {
    const tick = h.scenarioTick();
    const press = contact('pointerdown', x, y, process);
    const release = contact('pointerup', x, y, process);
    const { formId, regIndex } = release;
    const hitTested = press.hitTested && release.hitTested && release.handled;
    h.inputs.push({ tick, x, y, formId, regIndex, hitTested });
    if (!hitTested) throw new Error('Unhandled tap at ' + x + ',' + y + ' form ' + formId + ' reg ' + regIndex);
    return release;
  }
  function drag(points, { process = true, afterSample, stop, releaseDx = 0 } = {}) {
    const tick = h.scenarioTick();
    const [[x, y], ...moves] = points;
    let last = [x, y];
    const send = (type, point) => {
      const result = contact(type, ...point, process);
      if (!result.hitTested || !result.handled) {
        throw new Error('Unhandled ' + type + ' at ' + point + ' form ' + result.formId);
      }
      afterSample?.(type);
      return result;
    };
    const { formId, regIndex } = send('pointerdown', last);
    for (const point of moves) {
      send('pointermove', point);
      last = point;
      if (stop?.()) break;
    }
    const [x2, y2] = [last[0] + releaseDx, last[1]];
    send('pointerup', [x2, y2]);
    h.inputs.push({ tick, x, y, x2, y2, formId, regIndex, hitTested: true });
  }
  // An uncaptured native Draw may still advance the active form and
  // be inspected for a touch target. Only the drawing commands are drained.
  async function sample() {
    surface.present();
    await render();
    return h.drainOps();
  }
  async function frame(tick, steps) {
    advance(steps);
    await render();
    // The native event trace observes controller requests, including
    // transient opens and closes between samples, not HTML media actions.
    const captured = { forms: h.formsNow(), ops: h.drainOps(), reqs: h.cflUiReqs.slice() };
    h.clearReqs();
    // Labels in the native driver describe the sampling points, including
    // independent scene clocks. Never rewind the underlying animation clock.
    const ids = new Set(captured.forms);
    for (const op of captured.ops) if (op.formId > 0) ids.add(op.formId);
    return { ...captured, forms: [...ids].sort((a, b) => a - b), tick };
  }
  return {
    models, tables: boot.boot().tables, fetchBytes: h.ports.net.fetchBytes, open, close, advance, frame, sample, manager, surface, adapters, render, tap, drag, contact, pump,
    begin,
  };
}

function formSetup(name, d) {
  switch (name) {
    case 'title_b_idle': return [[53, 'title', d.title]];
    case 'title_s_54': return [[54, 'title', { ...d.title, showButtons: true }]];
    case 'options_menu_default': return [[14, 'options', d.options]];
    case 'routemap_hub_rest': return [[43, 'routeMap']];
    case 'routemap_hub_keys99plus': return [[43, 'routeMap', d.routeWithKeys]];
    case 'episode_intro_startup': return [[44, 'intro', d.intro]];
    case 'ingame_menus_popups': return [[4, 'gameMenu', d.menu]];
    case 'common_popup_variants': return [[8, 'popup', d.saved]];
    case 'common_popup_yesno_08': return [[8, 'popup', d.confirm]];
    case 'ingame_smallpopup_59': return [[59, 'popup', { mode: 'yesno', bodyText: '확인' }]];
    case 'extra_main_48':
    case 'extra_ending_49':
    case 'extra_achievement_50':
    case 'extra_artwork_51':
    case 'extra_sound_52': {
      const id = Number(name.slice(-2));
      return [[id, 'extra', d.extra(id)]];
    }
    case 'collection_main_55':
      return [[12, 'collection'], [55, 'collection', d.collection], [58, 'collection', d.tabs]];
    case 'collection_character_58': return [[12, 'collection'], [58, 'collection', d.tabs]];
    case 'collection_detail_56_1card':
    case 'collection_detail_56_2card':
      return [[12, 'collection'], [56, 'collection', d.dossier(name.slice(-5))],
        [58, 'collection', { ...d.tabs, activeTab: 0 }]];
    case 'collection_theater_57':
      return [[12, 'collection'], [57, 'collection', d.theater()], [58, 'collection', { ...d.tabs, activeTab: 1 }]];
    case 'collection_detail_15': return [[15, 'collection', d.detail()]];
    case 'ingame_staging_fx':
    case 'ingame_slm_field_live': return [[1, 'hud']];
    case 'ingame_hud_dialogue': return [[1, 'hud'], [2, 'talk', d.talk], [25, 'talk']];
    case 'ingame_talk_s_02': return [[2, 'talk', d.talk]];
    case 'ingame_talk_b_06': return [[6, 'talk', d.talk]];
    case 'ingame_talk_na_07': return [[7, 'talk', d.talk]];
    case 'ingame_select2_18': return [[18, 'select', d.select(2)]];
    case 'ingame_select3_19': return [[19, 'select', d.select(3)]];
    case 'ingame_inven_03': return [[3, 'inven']];
    case 'ingame_backlog_09': return [[9, 'backLog', d.log]];
    case 'ingame_banners_25_26_27':
      return [[25, 'talk', { showSkip: true }], [27, 'banner', d.goal], [26, 'banner', d.mapName]];
    case 'ingame_item_info_popups_28_29':
      return [[29, 'itemInfoPopup', d.info], [28, 'itemInfoPopup', d.item(0)]];
    case 'ingame_worldmap_35': return [[35, 'worldMap', d.map]];
    case 'ingame_staffroll_72': return [[72, 'staffRoll', d.staff]];
    case 'ingame_inquiry_31': return [[31, 'inquiry']];
    case 'ingame_insight_22': return [[22, 'insight']];
    case 'ingame_subs_34': return [[34, 'subs']];
    case 'ingame_minigames_qte': return [[36, 'lockPick']];
    case 'minigame_jigsaw_37': return [[37, 'jigsaw']];
    case 'minigame_scratch_38': return [[38, 'scratch']];
    case 'minigame_montage_39': return [[39, 'montage']];
    case 'minigame_keypad_40': return [[40, 'keypad']];
    case 'minigame_roll_41': return [[41, 'roll']];
    case 'minigame_dial_42': return [[42, 'dial']];
    case 'ingame_qte_draw': return [[1, 'qte', d.idleQte]];
    default: throw new Error('No form configuration for ' + name);
  }
}

export function startScreenEffects(p, owner) {
  for (const name of ['EnableFrame', 'EnableOldFilm', 'SetFireEffectEnable', 'SetVignettingEffectEnable']) {
    p.surface.enableEffect({ name, args: [1], enabled: true }, owner);
  }
}

export async function runFormProbe(h, name) {
  const p = await openFormProbe(h);
  const setup = formSetup(name, p.models);
  const [id] = setup[0];
  // Static Talk captures use UI Process only before the first Draw.
  if (setup.some(([, kind]) => kind === 'talk')) p.pump.present = false;
  // The intro's startup waits for the chapter presentation before its
  // settled animation starts. Title logos play their own entry leg.
  if (id === 44) p.advance(100);
  for (const [formId, kind, data] of setup) await p.open(formId, kind, data);
  if (name === 'ingame_slm_field_live') {
    await p.surface.loadField(0);
    await p.render();
  }
  if (name === 'ingame_staging_fx') {
    // The static native pass leaves the dialogue owner active until the HUD
    // draws. The event driver explicitly starts its field pass under the HUD.
    startScreenEffects(p, 2);
    await p.render();
  }
  // A static trace starts at begin_frame, after all setup ticks. Timeline
  // traces instead drain requests continuously from the scripted start.
  const snapshot = (at, steps) => {
    p.advance(steps);
    h.beginScenario(at);
    return p.frame(at, 0);
  };
  if (id === 53 || id === 54) {
    p.advance(50);
    p.adapters.get(id).setTitleState('idle');
    await p.render();
    return [await snapshot(72, 22)];
  }
  if (id === 44) return [await snapshot(145, 45)];
  const tick = name === 'ingame_qte_draw' || name === 'ingame_slm_field_live' ? 20 : 45;
  return [await snapshot(tick, tick)];
}
