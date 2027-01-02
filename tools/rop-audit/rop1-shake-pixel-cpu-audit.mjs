#!/usr/bin/env node
// Original map103 entry; true Process/Render, heap readback and software Canvas.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryCursorCommands, compareEntryGroup } from './rop1-entry-pixel-cpu-audit.mjs';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { executeOne } from './rop1-vm-boundaries-fast-audit.mjs';
import { runCpuJob, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';

export function shakeCommands() {
  return ['Map_SetEffShake', 'procCamera', 'UM_Rand', 'MainFrame_Render', 'EventMgr_initTextBox'].map(watch => ({ watch }))
    .concat(entryCursorCommands([103], 18).flatMap(c => c.frame
      ? [{ read: { symbol: 'mainFrame', size: 4 } }, { read_heap: { symbol: '_iIDCamera', allocation_size: 80, size: 80 } }, c] : [c]));
}
export function shakeNativeStates(native) {
  const rows = native.observations.filter(r => r.read_heap).map(r => {
    assert.deepEqual(r.read_heap, { symbol: '_iIDCamera', allocation_size: 80, size: 80 });
    const b = Buffer.from(r.hex, 'hex'); assert.equal(b.length, 80);
    return { dx: b.readInt8(0x42), dy: b.readInt8(0x43), counter: b[0x47], effOn: b[0x4b] };
  });
  assert.equal(rows.length, 18); return rows;
}
export function shakeMaskCommands() {
  const commands=ROOM_BOOT.map(call=>({call})).concat([{watch:'DM_MaskShape'},
    {call:'onMsgLoadMap',args:[27]},{call:'Map_setFlashLight',args:[1]},{call:'Map_SetEffShake',args:[2]}]);
  for(let f=0;f<4;f++){
    if(f)commands.push({call:'procCamera'});
    commands.push({read_heap:{symbol:'_iIDCamera',allocation_size:80,size:80}},
      {call:'GameFrame_Render'},{frame:`mask-shake-${f}`});
  }
  return commands;
}
export async function compareShakeMask(root,native,omitStillOrigin=false) {
  verifyNativeCommands(native,shakeMaskCommands());
  const original=native.observed_calls.filter(c=>c.name==='DM_MaskShape').map(c=>[c.args[0],c.args[1],c.args[3]]);
  assert.equal(original.length,4);
  const h=await makeSoftwareRoom(root),actual=[];
  try {
    h.session.enterMap(27);executeOne(h.session,5,[1]);executeOne(h.session,49,[2]);
    const paint=h.renderer.paintMask;
    h.renderer.paintMask=function(...args){actual.push(args.slice(0,3));return paint.apply(this,args);};
    if(omitStillOrigin){const map=h.renderer.paintMap;h.renderer.paintMap=function(g,b,im,s,m,o){return map.call(this,g,b,im,s,m,{...o,nativeShake:null});};}
    for(let f=0;f<4;f++){if(f)h.session.progressShake();await h.renderer.render(h.c.buildSceneState(h.session.snapshot()));}
  }finally{h.env.restore();}
  assert.equal(actual.length,4);
  return {native:original,web:actual,mismatches:actual.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(original[i])).length,
    scope:'Original flashlight+shake setter/procCamera/GameFrame_Render primitive, not an authored input route; coordinates only, not full primitive framebuffer parity.'};
}
const summary = rows => ({ frames: rows.length, rgb565_equal_frames: rows.filter(r => r.different_pixels === 0).length,
  rgb565_differing_pixels: rows.reduce((s,r)=>s+r.different_pixels,0),
  exported_rgba_equal_frames: rows.filter(r => r.exported_rgba_control.different_pixels === 0).length,
  exported_rgba_differing_pixels: rows.reduce((s,r)=>s+r.exported_rgba_control.different_pixels,0) });
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export async function runShakeAudit(root, output, nativePath = null, maskPath = null) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`), 'Fresh output required'); mkdirSync(`${output}.d`);
  const before = fingerprint(root), apk = sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')));
  const guest = sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  if (nativePath) nativePath = resolve(nativePath);
  else { nativePath = `${output}.d/native.json`; await runCpuJob(root, shakeCommands(), nativePath); }
  const bytes = readFileSync(nativePath), native = JSON.parse(bytes), hash = sha(bytes);
  verifyNativeCommands(native, shakeCommands()); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, apk); assert.equal(native.guest_sha256, guest);
  const original = shakeNativeStates(native);
  if(maskPath)maskPath=resolve(maskPath);
  else{maskPath=`${output}.d/mask-native.json`;await runCpuJob(root,shakeMaskCommands(),maskPath);}
  const maskBytes=readFileSync(maskPath),maskNative=JSON.parse(maskBytes),maskHash=sha(maskBytes);
  verifyCpuRuntime(maskNative);assert.equal(maskNative.apk_sha256,apk);assert.equal(maskNative.guest_sha256,guest);
  const maskComparison=await compareShakeMask(root,maskNative),maskControl=await compareShakeMask(root,maskNative,true);
  const actual = await compareEntryGroup(root, native, [103], 18, `${output}.d`, new Set([103]), new Set([8,9,10,11,12]));
  const h = await makeSoftwareRoom(root), states = [];
  try {
    delete h.session.pump; delete h.session.evaluateAndQueue; h.session.enterMap(103);
    for (let frame = 0; frame < 18; frame++) {
      h.session.tick(); const snap = h.session.snapshot(), o = original[frame];
      const web = { dx: snap.shake?.dx ?? 0, dy: snap.shake?.dy ?? 0 };
      states.push({ frame, native: o, web, wait: snap.wait, draws: h.session.nativeRandom.snapshot().draws,
        offset_equal: web.dx === o.dx && web.dy === o.dy });
      h.session.didRender();
    }
  } finally { h.env.restore(); }
  // Independent negative controls change exactly one production decision in
  // memory. No original pixel, offset, random output or state enters the host.
  const controls = [];
  for (const [name, path, from, to] of [
    ['omitted_renderer_delivery', 'tests/helpers/legacy-canvas2d-renderer.js', 'if (showMap.nativeShake) {', 'if (false && showMap.nativeShake) {'],
    ['late_last_offset', 'src/packs/rop1/application/vm.js', 'if (this.gamePack.id === 1) { shake.dx = 0; shake.dy = 0; }', 'if (false) { shake.dx = 0; shake.dy = 0; }'],
  ]) {
    const source = readFileSync(resolve(root,path),'utf8'); assert.equal(source.split(from).length,2);
    const code = `import assert from 'node:assert/strict';import {registerHooks} from 'node:module';import {readFileSync} from 'node:fs';
      let mutations=0;registerHooks({load(u,c,next){const r=next(u,c);if(u.endsWith(${JSON.stringify('/'+path)})){const s=String(r.source);assert.equal(s.split(${JSON.stringify(from)}).length,2);mutations++;return {...r,source:s.replace(${JSON.stringify(from)},${JSON.stringify(to)})};}return r;}});
      const {compareEntryGroup}=await import('./tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs');
      const native=JSON.parse(readFileSync(${JSON.stringify(nativePath)}));
      const r=await compareEntryGroup(process.cwd(),native,[103],18,'scratch',new Set());assert.equal(mutations,1);console.log(JSON.stringify(r.rows));`;
    const rows = JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',code],{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024}));
    controls.push({ name, mutated_path:path, original_source_sha256:sha(source), mutated_source_sha256:sha(source.replace(from,to)),
      summary:summary(rows), frame_differences:rows.filter(r=>r.different_pixels).map(r=>({frame:r.frame,pixels:r.different_pixels,bounds:r.bounds})) });
  }
  const after = fingerprint(root); verifyCpuRuntime(native);
  verifyCpuRuntime(maskNative);assert.equal(sha(readFileSync(maskPath)),maskHash,'Mask native bytes changed');
  assert.equal(sha(readFileSync(nativePath)),hash,'Native bytes changed during comparison');
  assert.equal(sha(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk'))),apk,'APK changed');
  assert.equal(sha(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'))),guest,'ELF changed');
  const totals=summary(actual.rows), mismatch=states.filter(r=>!r.offset_equal).length;
  const report={kind:'pack1-shake-entry-cpu-pixel',status:before.fingerprint!==after.fingerprint?'INCOMPLETE'
    :totals.rgb565_differing_pixels||mismatch||maskComparison.mismatches||!maskControl.mismatches||controls.some(c=>!c.summary.rgb565_differing_pixels)?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH',
    source_before:before,source_after:after,apk_sha256:apk,guest_sha256:guest,native_artifact:{path:nativePath,sha256:hash},
    primary_pixel_domain:'RGB565',full_pack_parity:'NOT_PROVEN',canvas_runtime:actual.canvas_runtime,
    summary:{...totals,offset_mismatches:mismatch},states,rows:actual.rows,images:actual.images,negative_controls:controls,
    mask_primitive:{artifact:{path:maskPath,sha256:maskHash},comparison:maskComparison,omit_still_origin_negative_control:maskControl},
    scope:'Actual map103 entry18 cycles, original heap and frame pixels; compare-only state readback. Zero-terminal offset follows ARM0x50f48/4c after two final PRNG draws; event resumes next tick. Negative controls are source-memory mutations, not before-HEAD full builds.',
    not_checked:['Other shake counts/maps and cross-minigame PRNG history beyond separate regression tests','Normal-play reachability','Strict8-bit RGBA display parity','Android/OS/audio/input timing']};
  writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2),opts={};
  for(let i=0;i<args.length;i+=2){assert.ok(['--output','--native','--mask-native'].includes(args[i])&&args[i+1]&&!opts[args[i]]);opts[args[i]]=args[i+1];}
  assert.ok(opts['--output']);const r=await runShakeAudit(process.cwd(),opts['--output'],opts['--native'],opts['--mask-native']);
  console.log(JSON.stringify({status:r.status,summary:r.summary,controls:r.negative_controls.map(c=>({name:c.name,...c.summary}))}));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:1;
}
