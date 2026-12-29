import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const main=read('main.js'),advanced=read('advanced.js');
const resizeStart=main.indexOf('function resize(');
const resizeCode=main.slice(resizeStart,main.indexOf('\n}',resizeStart)+2);
const sizing=advanced.slice(advanced.indexOf('  function liveBudgetPixels('),advanced.indexOf('  function applySizePreset('));
const exporter=advanced.slice(advanced.indexOf('  let exporting='),advanced.indexOf('  controlsAdv.exportFullBtn?.addEventListener'));

// A canvas dimension assignment clears pixels, even if the dimension is unchanged.
function buffer(){
  let width=100,height=80;
  return {
    writes:0,pixels:'preview',
    get width(){return width},
    set width(value){width=value;this.writes++;this.pixels=null},
    get height(){return height},
    set height(value){height=value;this.writes++;this.pixels=null},
    getContext(){return {drawImage:source=>{this.pixels=source.pixels}}}
  };
}

function fixture(dimensions=[800,600]){
  let callback;
  const downloads=[],errors=[],revoked=[],draws=[],encoded=[];
  const canvas=buffer(),tmp=buffer(),fx=buffer(),echo=buffer(),dryCanvas=buffer();
  canvas.toBlob=fn=>{
    if(context.failure==='encode')throw Error('encode');
    encoded.push([canvas.width,canvas.height]);callback=fn;
  };
  const controlsAdv={
    renderBudget:{value:'2'},exportFullBtn:{disabled:false},
    resolutionReadout:{classList:{toggle(){}}}
  };
  const context=vm.createContext({
    ready:true,size:()=>dimensions,mediaStatus:(...args)=>errors.push(args),controlsAdv,
    s:{scale:.4,rgb:12},groupEnabled:{Render:true},defaults:{scale:.72},quality:{value:'0.75'},
    frame:20,renderTime:1234,fxMix:.5,canvas,tmp,fx,echo,dryCanvas,
    sourceCanvas:{width:512,height:512},document:{createElement:buffer},
    clamp:(x,min,max)=>Math.max(min,Math.min(max,x)),
    draw(time,refreshSource){
      context.resize();
      draws.push([time,refreshSource,context.frame,context.quality.value,controlsAdv.renderBudget.value]);
      dryCanvas.width=canvas.width;dryCanvas.height=canvas.height;
      for(const b of [canvas,tmp,fx,dryCanvas])b.pixels='export';
      if(context.failure==='draw'){context.s={};throw Error('draw')}
    },
    sync(){},URL:{createObjectURL:()=> 'blob:out',revokeObjectURL:x=>revoked.push(x)},
    download:(...args)=>downloads.push(args),setTimeout:fn=>fn(),console:{warn(){}}
  });
  vm.runInContext([resizeCode,'const originalResize=resize;',sizing,exporter].join('\n'),context);
  return {context,downloads,errors,revoked,draws,encoded,run:context.exportFullResolution,finish:blob=>callback(blob)};
}

test('live resize caps once, preserves feedback and reports the active media dimensions',()=>{
  const {context:c}=fixture([4000,2000]);
  c.s.scale=1;c.quality.value='1';
  c.resize();
  assert.match(c.controlsAdv.resolutionReadout.textContent,/source 4000×2000 .*live 2000×1000/);
  c.echo.pixels='last frame';
  c.resize();
  for(const b of [c.canvas,c.tmp,c.fx]){
    assert.deepEqual([b.width,b.height,b.writes],[2000,1000,2]);
  }
  assert.equal(c.echo.pixels,'last frame');
  assert.equal(c.echo.writes,0,'resizing the preview leaves the prior frame at its native resolution');
  c.controlsAdv.renderBudget.value='8';
  c.s.scale=.2;c.groupEnabled.Render=false;
  c.resize();
  assert.equal(c.canvas.width,2880,'bypassing the render rack uses its default scale');
});

test('export bypasses live limits for tiny, intermediate and maximum dimensions',async()=>{
  for(const dims of [[1,1],[9,17],[3000,1000],[3500,2000],[4000,4250]]){
    const f=fixture(dims),c=f.context;
    c.controlsAdv.renderBudget.value='0.5';c.groupEnabled.Render=false;
    const pending=f.run();
    assert.deepEqual(f.encoded,[dims]);
    assert.deepEqual(f.draws,[[1234,false,20,'0.75','0.5']]);
    f.finish({});await pending;
    assert.deepEqual(f.downloads,[[`circuitbend-${dims.join('x')}.png`,'blob:out']]);
    assert.deepEqual(f.revoked,['blob:out']);
  }
  const f=fixture([4000,4251]);
  await f.run();
  assert.equal(f.draws.length,0);
  assert.match(f.errors[0][0],/17 megapixels/);
  assert.equal(f.context.controlsAdv.exportFullBtn.disabled,false);
});

test('export restores live buffers before encoding resolves and preserves later edits',async()=>{
  const f=fixture(),c=f.context,pending=f.run();
  assert.equal(c.s.scale,.4);assert.equal(c.frame,20);
  assert.equal(c.controlsAdv.exportFullBtn.disabled,true);
  for(const b of [c.canvas,c.tmp,c.fx,c.echo,c.dryCanvas]){
    assert.deepEqual([b.width,b.height,b.pixels],[100,80,'preview']);
  }
  c.s.scale=.65;c.quality.value='0.5';c.resize();
  assert.equal(c.canvas.width,260);
  await f.run();assert.equal(f.draws.length,1);
  f.finish({});await pending;
  assert.equal(c.s.scale,.65);assert.equal(c.quality.value,'0.5');
  assert.equal(c.canvas.width,260);assert.equal(c.controlsAdv.exportFullBtn.disabled,false);
});

test('draw failure, synchronous encode failure and missing blob allow a clean retry',async()=>{
  for(const failure of ['draw','encode','null']){
    const f=fixture(),c=f.context;
    c.failure=failure;
    const pending=f.run();
    if(failure==='null')f.finish(null);
    await pending;
    assert.equal(c.s.scale,.4);assert.equal(c.canvas.width,100);
    assert.equal(c.echo.pixels,'preview');assert.equal(c.controlsAdv.exportFullBtn.disabled,false);
    assert.equal(f.downloads.length,0);assert.match(f.errors[0][0],/Export failed/);
    c.failure=null;
    const retry=f.run();f.finish({});await retry;
    assert.equal(f.downloads.length,1);
  }
});
