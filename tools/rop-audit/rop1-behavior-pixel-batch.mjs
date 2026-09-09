#!/usr/bin/env node
// Process-isolated parallel CPU/Canvas audits. Acceptance is scoped, never full parity.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { runAuditPool, inspectAuditArtifact } from './rop1-recheck-batch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Long jobs start first. Each process owns its Canvas globals; do not parallelize
// software renderers inside one process. Individual tools may bound CPU subjobs.
export const BEHAVIOR_JOBS = Object.freeze([
  { name:'entry', tool:'rop1-entry-pixel-cpu-audit.mjs', cache:'--native-audit', args:['--shots','0,3,20,27,35,103,105,107','--shot-frames','6,9,10,11'] },
  { name:'mini-actions', tool:'rop1-mini-action-pixel-audit.mjs', cache:'--native-audit' },
  { name:'mini-idle', tool:'rop1-mini-action-pixel-audit.mjs', cache:'--native-audit', args:['--cases','0-idle-phases,1-idle-phases,2-idle-phases,3-idle-phases,4-idle-phases,5-idle-phases,6-idle-phases'] },
  { name:'lock', tool:'rop1-lock-repeat-cpu-audit.mjs', cache:'--native-audit' },
  { name:'room-title', tool:'rop1-room-title-cpu-audit.mjs', cache:'--native-audit' },
  { name:'startup', tool:'rop1-title-cpu-audit.mjs', cache:'--native-audit' },
  { name:'cursor-camera', tool:'rop1-cursor-camera-cpu-audit.mjs' },
  { name:'camera-input', tool:'rop1-camera-input-cpu-audit.mjs' },
  { name:'sprite-bank', tool:'rop1-sprite-bank-cpu-audit.mjs' },
  { name:'event-end', tool:'rop1-event-end-cpu-audit.mjs', cache:'--native-audit' },
  { name:'shake', tool:'rop1-shake-pixel-cpu-audit.mjs', cache:'--native' },
  { name:'mainframe', tool:'rop1-mainframe-cpu-audit.mjs', cache:'--native' },
  { name:'sprite-clip', tool:'rop1-sprite-clip-cpu-audit.mjs', cache:'--native' },
  { name:'visibility', tool:'rop1-room-visibility-fast-audit.mjs' },
].map(job => Object.freeze(job)));

export function behaviorJobArgs(job, output, cache = {}) {
  assert.ok(BEHAVIOR_JOBS.includes(job), 'Unknown job');
  const args = ['--output', output, ...(job.args ?? [])];
  if (Object.hasOwn(cache, job.name)) {
    assert.ok(job.cache && typeof cache[job.name] === 'string' && cache[job.name].length, 'Unsupported cache');
    args.push(job.cache, resolve(cache[job.name]));
  }
  return args;
}
export function inspectBehaviorArtifact(result, code, fingerprint) {
  // A few reviewed CPU tools predate the common pack field. They are launched
  // only through this fixed Pack1 manifest, never a supplied executable path.
  assert.ok(result && (result.pack === undefined || result.pack === 1), 'Not a Pack1 result');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  const checked = inspectAuditArtifact({ ...result, pack:1 }, code, fingerprint);
  if (Array.isArray(result.failures) && result.failures.length) checked.accepted_scoped_result = false;
  return checked;
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));
async function child(script,args,root) {
  const p=spawn(process.execPath,[script,...args],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',overflow=false;
  const append=kind=>bytes=>{if(kind==='out')stdout+=bytes;else stderr+=bytes;
    if(stdout.length+stderr.length>32*1024*1024){overflow=true;p.kill();}};
  p.stdout.on('data',append('out'));p.stderr.on('data',append('err'));
  const result=await new Promise((done,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>done({code,signal}));});
  return {...result,stdout,stderr,overflow};
}
export async function runBehaviorBatch(root,outputDir,workers=3,cache={}) {
  root=resolve(root);outputDir=resolve(outputDir);
  assert.ok(Number.isInteger(workers)&&workers>=1&&workers<=4);
  // Some reviewed child modules import their own checkout's VM statically.
  // Do not certify a different checkout through a misleading --root value.
  assert.equal(realpathSync(root),realpathSync(resolve(HERE,'../..')),'Run this batch from its own checkout');
  assert.ok(!existsSync(outputDir),'Fresh output directory required');
  assert.ok(cache && !Array.isArray(cache) && typeof cache==='object');
  for(const key of Object.keys(cache)) {
    const job=BEHAVIOR_JOBS.find(j=>j.name===key);assert.ok(job?.cache,`Unsupported cache ${key}`);
    behaviorJobArgs(job,'unused',cache);assert.ok(existsSync(resolve(cache[key])),`Missing cache ${key}`);
  }
  const before=fingerprint(root), started=new Date().toISOString();
  const scripts=Object.fromEntries(BEHAVIOR_JOBS.map(j=>[j.tool,sha(readFileSync(resolve(HERE,j.tool)))]));
  const runnerHash=sha(readFileSync(fileURLToPath(import.meta.url)));mkdirSync(outputDir,{recursive:true});
  const rows=await runAuditPool(BEHAVIOR_JOBS,workers,async job=>{
    const path=resolve(outputDir,`${job.name}.json`),args=behaviorJobArgs(job,path,cache);
    const run=await child(resolve(HERE,job.tool),args,root);
    writeFileSync(`${path}.stdout.log`,run.stdout,{flag:'wx'});writeFileSync(`${path}.stderr.log`,run.stderr,{flag:'wx'});
    assert.ok(!run.overflow&&run.signal===null&&existsSync(path),'Missing or interrupted result');
    const bytes=readFileSync(path),result=JSON.parse(bytes);
    return {name:job.name,path,sha256:sha(bytes),command:[job.tool,...args],exit_code:run.code,
      ...inspectBehaviorArtifact(result,run.code,before.fingerprint)};
  });
  const after=fingerprint(root), toolsUnchanged=runnerHash===sha(readFileSync(fileURLToPath(import.meta.url)))
    &&Object.entries(scripts).every(([path,hash])=>sha(readFileSync(resolve(HERE,path)))===hash);
  const artifactsUnchanged=rows.filter(r=>r.value).every(r=>sha(readFileSync(r.value.path))===r.value.sha256);
  const accepted=rows.filter(r=>r.value?.accepted_scoped_result).length;
  const result={schema_version:1,pack:1,audit_kind:'parallel-original-cpu-behavior-pixels',
    status:before.fingerprint===after.fingerprint&&toolsUnchanged&&artifactsUnchanged&&accepted===BEHAVIOR_JOBS.length?'SCOPED_RESULTS_RECORDED':'INCOMPLETE',
    full_pack_parity:'NOT_PROVEN',source_before:before,source_after:after,tools_unchanged:toolsUnchanged,artifacts_unchanged:artifactsUnchanged,
    scripts_sha256:scripts,runner_sha256:runnerHash,started,completed:new Date().toISOString(),
    summary:{planned:BEHAVIOR_JOBS.length,recorded:rows.filter(r=>r.value).length,accepted_scoped_results:accepted,workers},rows,
    not_checked:['Known DIFFERENCES_FOUND results remain differences, even when sealed and recorded',
      'This manifest does not exhaust routes, input timing, minigame histories, physical display, audio or OS behavior',
      'Each child validates optional native cache commands, original identities and runtime; a changed command requires a fresh native run']};
  writeFileSync(resolve(outputDir,'batch.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2),opts={};
  for(let i=0;i<args.length;i+=2){assert.ok(['--root','--output-dir','--workers','--native-cache'].includes(args[i])&&args[i+1]&&!Object.hasOwn(opts,args[i]));opts[args[i]]=args[i+1];}
  assert.ok(opts['--output-dir']);
  const cache=opts['--native-cache']?JSON.parse(readFileSync(resolve(opts['--native-cache']))):{};
  const r=await runBehaviorBatch(opts['--root']??process.cwd(),opts['--output-dir'],Number(opts['--workers']??3),cache);
  console.log(JSON.stringify({status:r.status,summary:r.summary}));process.exitCode=r.status==='SCOPED_RESULTS_RECORDED'?0:2;
}
