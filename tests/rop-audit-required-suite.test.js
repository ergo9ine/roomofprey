// Exact suite orchestration with synthetic capabilities only. No run/FP/CPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parse} from 'acorn';
import {bindRequiredInputsToClosure} from '../tools/rop-audit/rop1-parity-suite.mjs';
const source=readFileSync(new URL('../tools/rop-audit/rop1-parity-suite.mjs',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
const node=ast.body.find(n=>n.type==='ExportNamedDeclaration'&&n.declaration?.id?.name==='runParitySuite').declaration;
const exact=source.slice(node.start,node.end);
function fixture(mode,{gateError=true,closureMissing=false}={}) {
 const calls=[],saved=[],root=resolve('scratch','synthetic-required-suite'),out=resolve(root,'fresh');
 const pin={path:resolve(root,'needed.bin'),bytes:1,sha256:'a'.repeat(64)};
 const fp={head:'b'.repeat(40),fingerprint:'c'.repeat(64)};
 const forbidden=name=>()=>{calls.push(name);throw Error('Unexpected synthetic '+name);};
 const error=Object.assign(Error('Required synthetic input absent'),{code:'ROP1_REQUIRED_INPUTS_UNAVAILABLE',diagnostic:{status:'REQUIRED_INPUTS_REJECTED',pins:[],failures:['synthetic missing']}});
 const caps={assert,Buffer,Date,process:{platform:'win32'},resolve,
  validateSuiteOptions:()=>({mode,root,outputDir:out,workers:1,selected:[{name:'mini-invalid4',tool:'rop1-mini-action-pixel-audit.mjs'}]}),
  mkdirSync:()=>{},fingerprint:()=>{calls.push('fingerprint');return structuredClone(fp);},
  preflightRequiredInputs:()=>{calls.push('required');if(gateError)throw error;return {pins:[pin]};},
  runtimeInputs:()=>{calls.push('runtime-metadata');return {evidence:{files:{}}};},
  inputClosure:()=>{calls.push('closure');return {pins:closureMissing?[]:[pin],bytes:1};},
  bindRequiredInputsToClosure,MAX_PINS:8192,MAX_TOTAL:512*1024*1024,
  durableJson:(path,value)=>{saved.push({path,value:structuredClone(value)});return {path,bytes:1,sha256:'d'.repeat(64)};},
  durableBytes:()=>{},makeCoverage:()=>({}),bootWorker:()=>false,reportView:b=>b,renderParityReport:()=>'<p>synthetic</p>',
  invalidateSuiteRows:rows=>{for(const row of rows)row.value={accepted_scoped_result:false,status:'BLOCKED'};},
  makeManifest:forbidden('manifest'),recheckPins:forbidden('recheck'),runAuditPool:forbidden('pool'),
  runSupervisor:forbidden('supervisor'),readEvidence:forbidden('evidence'),inspectSupervisorPreflight:forbidden('receipt'),
  inspectSuiteJob:forbidden('job'),recordedStatus:forbidden('status')};
 const run=new Function(...Object.keys(caps),exact+'\nreturn runParitySuite;')(...Object.values(caps));
 return {run,calls,saved,pin};
}
test('required gate plan keeps metadata and file reads inert',async()=>{
 const f=fixture('plan'),b=await f.run({});assert.equal(b.status,'PLANNED_NOT_EXECUTED');assert.equal(b.summary.executed,0);assert.deepEqual(f.calls,[]);
 assert.equal(f.saved.some(r=>r.path.endsWith('required-input-preflight.json')),false);
});
for(const mode of ['prepare','preflight','run'])test('required gate '+mode+' preserves missing diagnostic before runtime or launch',async()=>{
 const f=fixture(mode),b=await f.run({});assert.equal(b.status,'INCOMPLETE');assert.equal(b.summary.executed,0);assert.equal(b.summary.accepted_scoped_results,0);
 assert.deepEqual(f.calls,['fingerprint','required','fingerprint']);assert.deepEqual(b.source_before,b.source_after);
 const diag=f.saved.find(r=>r.path.endsWith('required-input-preflight.json'));assert.equal(diag.value.status,'REQUIRED_INPUTS_REJECTED');
 assert.equal(f.saved.some(r=>/manifest|run-intent|runtime-inventory|inputs.json/.test(r.path)),false);
});
test('required pin drift or omission rejects before any manifest even with present-input receipt',async()=>{
 const f=fixture('prepare',{gateError:false,closureMissing:true}),b=await f.run({});assert.equal(b.status,'INCOMPLETE');
 assert.match(b.input_error,/outside admission closure/);assert.deepEqual(f.calls,['fingerprint','required','runtime-metadata','closure','fingerprint']);
 assert.equal(b.summary.executed,0);
});
test('required pins bind exact path bytes and SHA, never inject a missing pin',()=>{
 const pin={path:resolve('synthetic.bin'),bytes:1,sha256:'a'.repeat(64)},closure={pins:[{...pin,role:'source'}]};
 assert.equal(bindRequiredInputsToClosure({pins:[pin]},closure),true);assert.equal(closure.pins.length,1);
 for(const changed of [{...pin,bytes:2},{...pin,sha256:'b'.repeat(64)},{...pin,path:resolve('other.bin')}])assert.throws(()=>bindRequiredInputsToClosure({pins:[changed]},closure));
 for(const pins of [[pin,pin],[{...pin,bytes:0}],[{...pin,sha256:'X'}]])assert.throws(()=>bindRequiredInputsToClosure({pins},closure));
});
