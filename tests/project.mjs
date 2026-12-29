import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');
const model=readFileSync(new URL('../editor-state.js',import.meta.url),'utf8');
const source=readFileSync(new URL('../project.js',import.meta.url),'utf8');
function fixture(){
  const images=[],applied=[],errors=[],timers=new Map();let timer=0;
  const context=vm.createContext({VERSION:6,atob,sourceRevision:0,pendingRestoreCleanup:null,Image:class{constructor(){images.push(this);this.naturalWidth=64;this.naturalHeight=48}removeAttribute(){this.src=''}},setTimeout(fn){timers.set(++timer,fn);return timer},clearTimeout(id){timers.delete(id)},applyProject:(...x)=>applied.push(x),mediaStatus:(...x)=>errors.push(x),beginSourceChange(){context.sourceRevision++;context.pendingRestoreCleanup?.();context.pendingRestoreCleanup=null;return context.sourceRevision}});
  vm.runInContext(source.slice(source.indexOf('  function restoreProject('),source.indexOf('  function applyProject(')),context);
  return{context,images,applied,errors,timers,restore(p){context.project=p;vm.runInContext('restoreProject(project)',context)},read(file){context.event={target:{files:[file],value:'selected'}};return vm.runInContext('loadProjectFile(event)',context)}};
}
const baked={format:'circuitbend-project',version:6,effects:{mix:.3},source:{kind:'baked',bakedPng:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}};
test('baked project commits settings only after successful decode; failure keeps current state',()=>{
  const f=fixture();f.restore(baked);assert.equal(f.applied.length,0);f.images[0].onerror();assert.equal(f.applied.length,0);assert.match(f.errors[0][0],/settings are unchanged/);
  f.restore(baked);f.images[1].onload();assert.equal(f.applied.length,1);assert.equal(f.applied[0][0].effects.mix,.3);assert.equal(f.timers.size,0);
});
test('a later source choice cancels staged baked decode including already-queued callbacks',()=>{
  const f=fixture();f.restore(baked);const stale=f.images[0].onload;f.context.beginSourceChange();stale();assert.equal(f.applied.length,0);assert.equal(f.images[0].src,'');assert.equal(f.timers.size,0);
});
test('stale project file reads cannot override a newer file/source or emit stale errors',async()=>{
  const f=fixture();let finish,reject;const slow=f.read({text:()=>new Promise(resolve=>finish=resolve)});await f.read({text:async()=>JSON.stringify({format:'circuitbend-project',generator:{seed:'new'}})});finish(JSON.stringify(baked));await slow;assert.equal(f.applied.length,1);assert.equal(f.applied[0][0].generator.seed,'new');assert.equal(f.images.length,0);
  const failing=f.read({text:()=>new Promise((_,r)=>reject=r)});f.context.beginSourceChange();reject(Error('stale'));await failing;assert.equal(f.errors.length,0);
});
test('invalid or oversized baked project is rejected before any settings apply',()=>{
  const f=fixture();assert.throws(()=>f.restore({...baked,version:99}),/newer/);assert.throws(()=>f.restore({...baked,source:{kind:'baked',bakedPng:'https://example.com/picture.png'}}),/embedded PNG/);f.restore(baked);f.images[0].naturalWidth=20000;f.images[0].onload();assert.equal(f.applied.length,0);
});

test('invalid headers and absent or mislabeled baked data cannot commit a project',()=>{
  const f=fixture();
  for(const version of [null,false,{},[],0,-1,'',1.25,'6.0','latest']){
    assert.throws(()=>f.restore({...baked,version}),/version/);
  }
  for(const bakedPng of [undefined,null,'',123,'data:image/png;base64,','data:image/png;base64,R0lGODlh']){
    assert.throws(()=>f.restore({...baked,source:{kind:'baked',bakedPng}}),/embedded PNG/);
  }
  assert.throws(()=>f.restore({...baked,source:{kind:'unknown'}}),/source/);
  assert.throws(()=>f.restore({...baked,effects:{base:[]}}),/record/);
  assert.throws(()=>f.restore({...baked,source:{kind:'generated',role:'generator'}}),/role/);
  assert.equal(f.images.length,0);
  assert.equal(f.applied.length,0);
  for(const version of [undefined,1,'6'])f.restore({format:baked.format,version});
  assert.equal(f.applied.length,3);
});

test('baked decode queued just before timeout cannot replace the current project',()=>{
  const f=fixture();f.restore(baked);
  const queued=f.images[0].onload;
  [...f.timers.values()][0]();
  queued();
  assert.equal(f.applied.length,0);assert.equal(f.errors.length,1);
});

function appliedFixture(){
  const nodes=new Map();let focused='',scrolls=0,undos=0;
  const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,focus(){focused=id},scrollIntoView(){scrolls++}});return nodes.get(id)};
  const context=vm.createContext({VERSION:6,clone:value=>JSON.parse(JSON.stringify(value)),document:{querySelectorAll:()=>[]},$:node,
    video:{pause(){}},resetHistory(){undos++},stopAllSweeps(){},setFxMix:value=>{context.fxMix=value??1},clamp:(v,min,max)=>Math.max(min,Math.min(max,v)),
    frame:0,renderTime:0,groups:[['Color',['rgb']]],ranges:{rgb:[0,120,1]},defaults:{rgb:0},base:{rgb:1},s:{},groupEnabled:{Color:true},rate:{rgb:0},lfo:{rgb:{}},window:{},media:'image',inputMedia:'image',playing:false,missingProjectMedia:false,
    missingGeneratorMedia:false,missingVideoTime:null,fxMix:1,
    releaseImportedMedia(){context.inputMedia='none'},
    setProjectMediaRequirement(value,forGenerator=false,videoTime=null){context.missingVideoTime=videoTime;context.missingProjectMedia=value;context.missingGeneratorMedia=value&&forGenerator;node('projectMediaRecovery').hidden=!value},
    sourceCanvas:{width:64,height:48,toDataURL:()=>baked.source.bakedPng},sourceCtx:{drawImage(){}},placeholder:{style:{}},
    generateSource(){context.generatedWith=context.inputMedia},resize(){},resetRenderClock(){},drawOnce(){context.generateSource()},loopStart(){},sync(){},mediaStatus(){}});
  for(const name of ['promptEl','seedEl','genMode','genEngine','genMotion','genW','genH','cellSize','genSpeed','fxSeed','master','macroA','macroB','bpm','quality'])context[name]={value:name==='genMotion'?'static':'100',options:['static','math','reference','pixel'].map(value=>({value}))};
  vm.runInContext(source.slice(source.indexOf('  const projectState='),source.indexOf('  function saveProject(')),context);
  vm.runInContext(model,context);
  vm.runInContext(main.slice(main.indexOf('function captureLook('),main.indexOf('function syncUndo(')),context);
  vm.runInContext(main.slice(main.indexOf('function setSelect('),main.indexOf('function restoreSnapshot(')),context);
  vm.runInContext(source.slice(source.indexOf('  function applyProject('),source.indexOf('  saveBtn.addEventListener')),context);
  return{context,node,focused:()=>focused,scrolls:()=>scrolls,undos:()=>undos,apply(project,image=null){context.project=project;context.image=image;vm.runInContext('applyProject(project,image)',context)},state:()=>vm.runInContext('projectState()',context)};
}

test('external project exposes media recovery, preserves settings and keeps dependency when resaved',()=>{
  const f=appliedFixture();
  f.apply({source:{kind:'external'},generator:{engine:'reference',seed:'saved'},effects:{mix:.35,base:{rgb:22}}});
  assert.equal(f.context.media,'generated');assert.equal(f.context.generatedWith,'none','old imported media must not masquerade as this project source');
  assert.equal(f.node('projectMediaRecovery').hidden,false);assert.equal(f.focused(),'reloadProjectMedia');assert.equal(f.scrolls(),1);
  assert.equal(f.context.base.rgb,22);assert.equal(f.context.fxMix,.35);assert.equal(f.context.seedEl.value,'saved');
  assert.equal(f.state().source.kind,'external');assert.equal(f.state().source.bakedPng,null);
  assert.equal(f.state().effects.mix,.35);assert.equal(f.undos(),1);
  f.context.setProjectMediaRequirement(false);assert.equal(f.state().source.kind,'generated');
});

test('generated, legacy and embedded project restoration clear obsolete media recovery',()=>{
  for(const kind of ['generated','legacy','baked']){
    const f=appliedFixture();f.context.setProjectMediaRequirement(true);
    const image=kind==='baked'?{naturalWidth:32,naturalHeight:24,removeAttribute(){}}:null;
    f.apply(kind==='legacy'?{}:{source:{kind}},image);
    assert.equal(f.context.inputMedia,'none','previous import detached before project render');
    assert.equal(f.node('projectMediaRecovery').hidden,true);assert.equal(f.context.missingProjectMedia,false);
    assert.equal(f.scrolls(),0);assert.equal(f.focused(),'');
    assert.equal(f.state().source.kind,kind==='baked'?'baked':'generated');
  }
});

test('reference and overlay projects remember the generator role without carrying the local file',()=>{
  for(const engine of ['reference','math']){
    const f=appliedFixture();
    f.context.media='generated';f.context.genEngine.value=engine;
    f.node('overlayEnabled').checked=engine==='math';
    const saved=f.state();
    assert.deepEqual({...saved.source},{kind:'external',role:'generator',bakedPng:null});
    f.context.inputMedia='video';
    f.context.window.circuitbendWebview={importState(){
      assert.equal(f.context.ready,false);
      assert.equal(f.context.inputMedia,'none');
    }};
    f.apply(saved);
    assert.equal(f.context.generatedWith,'none');
    assert.equal(f.node('projectMediaRecovery').hidden,false);
    assert.deepEqual({...f.state().source},{...saved.source});
    f.context.setProjectMediaRequirement(false);
    assert.equal(f.state().source.kind,'generated');
  }
});

test('an unrelated import alone does not make a procedural project depend on a file',()=>{
  const f=appliedFixture();
  f.context.media='generated';f.context.genEngine.value='math';
  assert.equal(f.state().source.kind,'generated');
  f.apply({source:{kind:'generated'},generator:{engine:'reference'}});
  assert.equal(f.context.generatedWith,'none');
  assert.equal(f.context.missingProjectMedia,false);
});

test('a saved video time survives a missing-file save including zero seconds',()=>{
  for(const time of [0,1.07]){
    const f=appliedFixture();
    f.context.media=f.context.inputMedia='video';
    f.context.video.currentTime=time;
    const project=f.state();
    assert.equal(project.source.videoTime,time);
    assert.deepEqual({...project.still},{frame:0,time:0});
    f.apply(project);
    assert.equal(f.state().source.videoTime,time);
    f.context.setProjectMediaRequirement(false);
    assert.equal(f.state().source.videoTime,undefined);
  }
});

test('invalid timestamps and trail headers are refused before changing the current project',()=>{
  const f=fixture();
  for(const videoTime of ['1',NaN,Infinity,-1]){
    assert.throws(()=>f.restore({...baked,source:{kind:'external',videoTime}}),/video position/);
  }
  assert.throws(()=>f.restore({...baked,source:{kind:'generated',videoTime:1}}),/video position/);
  const still={frame:1,time:25};
  assert.throws(()=>f.restore({...baked,still,trailPng:'data:image/png;base64,abc'}),/trail frame/);
  const oversized=Buffer.from(baked.source.bakedPng.split(',')[1],'base64');
  oversized.writeUInt32BE(2000001,16);
  assert.throws(()=>f.restore({...baked,still,trailPng:'data:image/png;base64,'+oversized.toString('base64')}),/2 MP/);
  assert.equal(f.images.length,0);
  assert.equal(f.applied.length,0);
});

test('baked input and optional prior frame commit together only after both decode',()=>{
  const f=fixture(),project={...baked,still:{time:50,frame:2},trailPng:baked.source.bakedPng};
  f.restore(project);
  f.images[0].onload();
  assert.equal(f.applied.length,0);
  f.images[1].onerror();
  assert.equal(f.applied.length,0);
  f.restore(project);
  f.images[3].onload();
  assert.equal(f.applied.length,0);
  f.images[2].onload();
  assert.equal(f.applied.length,1);
  assert.equal(f.applied[0][1],f.images[2]);
  assert.equal(f.applied[0][2],f.images[3]);
  assert.equal(f.timers.size,0);
});
