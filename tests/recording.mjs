import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../main.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function toggleRecording('),source.indexOf("$('recordBtn').onclick"));

function fixture(){
  const tracks=[],sessions=[],blobs=[],downloads=[],revoked=[],errors=[];
  const button={disabled:false,classList:new Set()};
  button.classList.remove=button.classList.delete;
  let failure='',plays=0;
  function check(step){if(step===failure)throw Error(step)}
  class Recorder{
    static isTypeSupported(type){return failure!=='unsupported'&&type==='video/webm;codecs=vp8'}
    constructor(stream,options){
      check('constructor');
      this.mimeType=options.mimeType;
      this.state='inactive';
      sessions.push(this);
    }
    start(){check('start');this.state='recording'}
    stop(){check('stop');this.state='inactive'}
    send(text){this.ondataavailable({data:new Blob([text])})}
  }
  const context=vm.createContext({
    ready:true,playing:false,recorder:null,s:{fps:30},window:{MediaRecorder:Recorder},MediaRecorder:Recorder,Blob,
    canvas:{captureStream(){
      check('capture');
      const track={stops:0,stop(){this.stops++}};
      tracks.push(track);
      return {getTracks:()=>[track]};
    }},
    $:id=>id==='recordBtn'?button:{click(){plays++;context.playing=true}},
    mediaStatus:(text,error)=>{if(error)errors.push(text)},sync(){},
    URL:{createObjectURL(blob){blobs.push(blob);return 'blob:test'},revokeObjectURL(url){revoked.push(url)}},
    setTimeout:fn=>fn(),download(name,url){check('download');downloads.push([name,url])}
  });
  vm.runInContext(code,context);
  return {context,tracks,sessions,blobs,downloads,revoked,errors,button,
    plays:()=>plays,fail:step=>{failure=step},toggle:()=>context.toggleRecording()};
}

test('WebM waits for the final chunk and resumes playback through the Play handler',async()=>{
  const f=fixture();f.toggle();
  const session=f.sessions[0];
  assert.equal(f.plays(),1);
  assert.equal(session.mimeType,'video/webm;codecs=vp8');
  session.send('one');f.toggle();f.toggle();
  assert.equal(f.button.disabled,true);
  assert.equal(f.sessions.length,1);
  assert.equal(f.downloads.length,0);
  session.send('two');session.onstop();
  assert.equal(await f.blobs[0].text(),'onetwo');
  assert.deepEqual(f.downloads,[['circuitbend-recording.webm','blob:test']]);
  assert.deepEqual(f.revoked,['blob:test']);
  assert.equal(f.tracks[0].stops,1);
  assert.equal(f.button.disabled,false);
  assert.equal(f.context.recorder,null);
  assert.deepEqual(f.errors,[]);
});

test('late data and stop after an encoder error cannot affect another take',async()=>{
  const f=fixture();f.toggle();
  const old=f.sessions[0],lateData=old.ondataavailable,lateStop=old.onstop;
  old.send('old');old.onerror();
  f.toggle();
  lateData({data:new Blob(['late'])});lateStop();
  assert.equal(f.plays(),1);
  assert.equal(f.context.recorder.state,'recording');
  f.sessions[1].send('new');f.toggle();f.sessions[1].onstop();
  assert.equal(f.errors.length,1);
  assert.equal(f.blobs.length,1);
  assert.equal(await f.blobs[0].text(),'new');
  assert.deepEqual(f.tracks.map(t=>t.stops),[1,1]);
});

test('failed capture, encoding and download release resources and permit retry',()=>{
  for(const step of ['unsupported','capture','constructor','start','stop','empty','download']){
    const f=fixture();f.fail(step);f.toggle();
    if(['stop','empty','download'].includes(step)){
      if(step==='download')f.sessions[0].send('chunk');
      f.toggle();
      if(step!=='stop')f.sessions[0].onstop();
    }
    assert.equal(f.errors.length,1,step);
    assert.equal(f.downloads.length,0,step);
    assert.equal(f.context.recorder,null,step);
    assert.equal(f.button.disabled,false,step);
    assert.ok(f.tracks.every(track=>track.stops===1),step);
    if(step==='download')assert.deepEqual(f.revoked,['blob:test']);
    f.fail('');f.toggle();
    assert.equal(f.context.recorder.state,'recording',step);
  }
});
