const $ = id => document.getElementById(id);
let video=$('video'),img=$('image');
const sourceCanvas=$('sourceCanvas'),sourceCtx=sourceCanvas.getContext('2d',{willReadFrequently:true}),canvas=$('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const file=$('file'),drop=$('drop'),readout=$('readout'),controls=$('controls'),placeholder=$('placeholder');
const master=$('master'),macroA=$('macroA'),macroB=$('macroB'),bpm=$('bpm'),quality=$('quality'),fxSeed=$('fxSeed');
const promptEl=$('prompt'),genMode=$('genMode'),genEngine=$('genEngine'),genMotion=$('genMotion'),seedEl=$('seed'),genW=$('genW'),genH=$('genH'),cellSize=$('cellSize'),genSpeed=$('genSpeed');
const seedRead=$('seedRead'),fpsRead=$('fpsRead'),recordRead=$('recordRead');

const defaults={
  scale:.72,fps:45,bright:0,contrast:0,sat:0,hue:0,invert:false,gray:false,
  rgb:0,angle:0,poster:0,bits:8,noise:0,pixel:1,sort:0,blocks:0,blockSize:40,blockDrift:80,
  scan:0,wobble:0,wobbleFreq:8,wave:2,edge:0,half:0,ascii:0,solar:0,melt:0,shred:0,
  kaleido:0,tiles:0,vignette:0,mirror:false,strobe:0,strobeRate:8,glow:0,emboss:0,duotone:0,
  bands:0,bandSpeed:2,tunnel:0,prism:0,ghost:0,echo:0,ripples:0,rippleFreq:8,scratch:0,
  posterBurn:0,blockInvert:0,lineOffset:0,chromaNoise:0,dither:0,threshold:0,displace:0,feedbackZoom:0,datamosh:0
};
const ranges={
  scale:[.12,1,.01],fps:[1,60,1],bright:[-120,120,1],contrast:[-120,140,1],sat:[-100,360,1],hue:[-180,180,1],
  rgb:[0,120,1],angle:[0,360,1],poster:[0,16,1],bits:[1,8,1],noise:[0,180,1],pixel:[1,80,1],sort:[0,100,1],
  blocks:[0,140,1],blockSize:[4,260,1],blockDrift:[0,360,1],scan:[0,100,1],wobble:[0,120,1],wobbleFreq:[1,70,.1],wave:[-40,40,.1],
  edge:[0,100,1],half:[0,40,1],ascii:[0,32,1],solar:[0,255,1],melt:[0,100,1],shred:[0,100,1],kaleido:[0,12,1],tiles:[0,12,1],
  vignette:[0,100,1],strobe:[0,100,1],strobeRate:[1,60,.1],glow:[0,100,1],emboss:[0,100,1],duotone:[0,100,1],bands:[0,100,1],
  bandSpeed:[-20,20,.1],tunnel:[0,100,1],prism:[0,100,1],ghost:[0,100,1],echo:[0,98,1],ripples:[0,120,1],rippleFreq:[1,60,.1],
  scratch:[0,100,1],posterBurn:[0,100,1],blockInvert:[0,100,1],lineOffset:[0,120,1],chromaNoise:[0,100,1],dither:[0,100,1],threshold:[0,255,1],
  displace:[0,80,1],feedbackZoom:[0,12,.1],datamosh:[0,100,1]
};
const groups=[
  ['Render',['scale','fps']],
  ['Color',['bright','contrast','sat','hue','invert','gray','solar','duotone','posterBurn','threshold','dither']],
  ['Channel / glitch',['rgb','angle','chromaNoise','poster','bits','noise','pixel','sort','blocks','blockSize','blockDrift','blockInvert','datamosh']],
  ['Geometry',['wobble','wobbleFreq','wave','ripples','rippleFreq','displace','lineOffset','mirror','kaleido','tiles','melt','shred']],
  ['Print / neon',['edge','glow','emboss','half','ascii','scan','scratch','bands','bandSpeed','vignette','strobe','strobeRate']],
  ['Optical recursion',['tunnel','prism','ghost','echo','feedbackZoom']]
];
const presets={
  clean:{},xerox:{gray:true,contrast:80,poster:2,noise:20,scratch:25,dither:35},neon:{edge:90,glow:60,sat:180,rgb:18,scan:20},
  acid:{sat:260,hue:80,poster:6,kaleido:5,bands:50,prism:30},cctv:{gray:true,contrast:34,bright:-12,noise:38,scan:65,vignette:55,scratch:35},
  mosh:{poster:7,bits:5,rgb:18,blocks:22,sort:12,melt:20,echo:65,ghost:35,datamosh:45},ascii:{ascii:13,contrast:40,edge:20},
  thermal:{poster:8,sat:300,hue:-90,solar:120,noise:15,duotone:60},poster:{poster:5,half:14,contrast:25,sat:60,posterBurn:45,dither:20},
  fracture:{shred:55,blocks:45,blockDrift:180,rgb:24,tiles:4,blockInvert:50,displace:28},ritual:{kaleido:8,hue:120,edge:55,glow:45,vignette:42,tunnel:32},
  dirty:{contrast:18,sat:-18,rgb:9,noise:24,scan:55,wobble:7,vignette:38,scratch:45,lineOffset:30},
  databend:{datamosh:78,blocks:36,blockDrift:210,sort:24,rgb:25,noise:14,shred:26,echo:52},
  feedback:{echo:82,feedbackZoom:4.2,ghost:28,prism:20,tunnel:18,sat:35},
  terminal:{ascii:10,gray:true,contrast:75,threshold:115,scan:25,duotone:28},
  dream:{glow:78,ghost:42,echo:70,feedbackZoom:1.4,sat:55,hue:24,ripples:9,prism:12}
};

let s={...defaults},base={...defaults},rate={},lfo={},sweep={},groupEnabled={},keyGroup={};
let media='none',inputMedia='none',ready=false,playing=false,last=0,lastDraw=0,renderTime=0,frame=0,started=false,drawFps=0,fpsWindow=performance.now(),fpsFrames=0;
let tmp=document.createElement('canvas'),tctx=tmp.getContext('2d',{willReadFrequently:true}),fx=document.createElement('canvas'),fctx=fx.getContext('2d',{willReadFrequently:true}),echo=document.createElement('canvas'),ectx=echo.getContext('2d',{willReadFrequently:true});
let fxRandom=Math.random,recorder=null,fxMix=1;
const dryCanvas=document.createElement('canvas'),dryCtx=dryCanvas.getContext('2d');

function label(k){return k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}
function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
function byte(v){return clamp(v,0,255)}
function paramStep(k){return ranges[k]?ranges[k][2]:1}
function slug(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function hash32(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}h+=h<<13;h^=h>>>7;h+=h<<3;h^=h>>>17;h+=h<<5;return h>>>0}
function mulberry32(a){return function(){let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function rnd(){return fxRandom()}
function coordNoise(x,y,z=0){const n=hash32(`${seedEl.value}|${promptEl.value}|${x}|${y}|${z}`);return(n>>>0)/4294967295}
function download(name,href){const a=document.createElement('a');a.download=name;a.href=href;a.click()}
const edits=new EditHistory();

function captureLook(){
  return {
    effects:normalizeEffects({mix:fxMix,base,groupEnabled,rate,lfo,fxSeed:fxSeed.value},defaults,ranges,groups),
    transport:{master:+master.value,macroA:+macroA.value,macroB:+macroB.value,bpm:+bpm.value,quality:+quality.value}
  };
}

function snapshot(full=false){
  const advanced=window.circuitbendAdvanced?.exportState?.();
  const webview=window.circuitbendWebview?.exportState?.();
  // Navigation, zoom and control density travel with a project, not an edit.
  if(advanced&&!full){
    delete advanced.configMode;
    advanced.canvas={renderBudget:advanced.canvas.renderBudget};
  }
  return {
    ...captureLook(),
    generator:{prompt:promptEl.value,seed:seedEl.value,mode:genMode.value,engine:genEngine.value,
      motion:genMotion.value,width:+genW.value,height:+genH.value,cell:+cellSize.value,speed:+genSpeed.value},
    advanced,webview:full?webview:{art:webview?.art},mathview:window.circuitbendMath?.exportState?.()
  };
}

function syncUndo(){
  window.circuitbendWorkspace?.syncPreset?.();
  const undo=$('undoBtn'),redo=$('redoBtn');
  undo.disabled=!edits.canUndo;
  redo.disabled=!edits.canRedo;
  undo.title=undo.disabled?'Nothing to undo':'Undo the last edit (Ctrl/Cmd + Z)';
  redo.title=redo.disabled?'Nothing to redo':'Redo the last edit (Ctrl/Cmd + Shift + Z)';
}
function resetHistory(){
  previewOriginal=false;
  window.circuitbendWorkspace?.syncComparison?.();
  edits.reset(snapshot());
  window.circuitbendWorkspace?.clearPin?.();
  syncUndo();
}
function stageEdit(){edits.stage(snapshot());syncUndo()}
function finishEdit(){edits.commit();syncUndo()}
function commitEdit(){stageEdit();finishEdit()}
function moveHistory(direction){
  const value=edits.move(direction);
  if(value)restoreSnapshot(value);
  syncUndo();
}

function setSelect(el,value){
  if(['string','number'].includes(typeof value)&&[...el.options].some(o=>o.value===String(value)))el.value=String(value);
}
function syncModulationControls(){
  document.querySelectorAll('[data-rate]').forEach(el=>el.value=rate[el.dataset.rate]??0);
  document.querySelectorAll('[data-mode]').forEach(el=>el.value=lfo[el.dataset.mode]?.mode||'off');
  document.querySelectorAll('[data-amt]').forEach(el=>el.value=lfo[el.dataset.amt]?.amt??0);
}

function applyLook(value){
  stopAllSweeps();
  // Old named presets and browser snapshots kept the rack at the top level.
  const input=value.effects||{...value,mix:value.fxMix};
  const e=normalizeEffects(input,defaults,ranges,groups);
  base=e.base;
  s={...base};
  groupEnabled=e.groupEnabled;
  rate=e.rate;
  lfo=e.lfo;
  fxSeed.value=e.fxSeed;
  setFxMix(e.mix);
  const t=value.transport||{};
  for(const [el,key,min,max] of [[master,'master',-4,4],[macroA,'macroA',0,1],[macroB,'macroB',0,1],[bpm,'bpm',20,300]]){
    if(Number.isFinite(t[key]))el.value=clamp(t[key],min,max);
  }
  setSelect(quality,t.quality);
  syncModulationControls();
}

function applySettings(value){
  const g=value.generator||value;
  applyLook(value);
  if(typeof g.prompt==='string')promptEl.value=g.prompt;
  if(typeof g.seed==='string')seedEl.value=g.seed;
  setSelect(genMode,g.mode);
  setSelect(genMotion,g.motion);
  for(const [field,v,min,max] of [[genW,g.width??g.w,64,4096],[genH,g.height??g.h,64,4096],
    [cellSize,g.cell,2,32],[genSpeed,g.speed,0,4]]){
    if(Number.isFinite(v))field.value=clamp(v,min,max);
  }
  window.circuitbendAdvanced?.importState?.(value.advanced);
  window.circuitbendWebview?.importState?.(value.webview);
  window.circuitbendMath?.importState?.(value.mathview);
  // Math remembers its own selection. The project generator takes precedence.
  setSelect(genEngine,g.engine);
  window.circuitbendWorkspace?.syncSource?.();
}
function restoreSnapshot(value){
  if(!value)return;
  const wasReady=ready,oldMotion=genMotion.value;
  ready=false;
  try{applySettings(value)}finally{ready=wasReady}
  if(media==='generated'&&oldMotion!==genMotion.value&&genMotion.value==='static')playing=false;
  sync(true);
  renderStaticIfNeeded();
}
function setFxMix(value){fxMix=typeof value==='number'&&Number.isFinite(value)?clamp(value,0,1):1;window.circuitbendWorkspace?.syncMix?.()}

function initState(resetGroups=false){s={...defaults};base={...defaults};for(const k in ranges){rate[k]=0;lfo[k]={mode:'off',amt:0,hz:1};if(!sweep[k])sweep[k]={timer:null,dir:0}}if(resetGroups||!Object.keys(groupEnabled).length)for(const [name,keys] of groups){groupEnabled[name]=true;for(const k of keys)keyGroup[k]=name}}
function build(){controls.innerHTML='';for(const [name,keys] of groups){const g=document.createElement('section');g.className='group';g.dataset.group=name;g.innerHTML=`<div class="groupHead"><h2>${name}</h2><button type="button" data-bypass="${name}">Bypass</button></div>`;keys.forEach(k=>g.appendChild(control(k)));controls.appendChild(g)}sync(true)}
function control(k){if(typeof defaults[k]==='boolean'){const l=document.createElement('label');l.className='check';l.innerHTML=`<input type="checkbox" data-bool="${k}"> ${label(k)}`;return l}const[min,max,step]=ranges[k],d=document.createElement('div');d.className='ctrl';d.innerHTML=`<label>${label(k)}</label><span class="val" id="v-${k}">0</span><input type="range" min="${min}" max="${max}" step="${step}" data-k="${k}"><div class="mini"><input title="change per second" type="number" step=".01" value="0" data-rate="${k}"><select title="LFO" data-mode="${k}"><option>off</option><option>sine</option><option>tri</option><option>square</option><option>noise</option><option>beat</option></select><input title="LFO amount" type="number" step=".01" value="0" data-amt="${k}"></div><div class="sweep"><button type="button" data-sweep="${k}" data-dir="1">L→R</button><button type="button" data-sweep="${k}" data-dir="-1">R→L</button><input title="jump size" type="number" step="${step}" value="${step}" data-jump="${k}"><input title="change interval ms" type="number" min="16" step="10" value="120" data-ms="${k}"></div>`;return d}
// Numeric fields forward to their slider. The value updates immediately, but
// change, focus loss or a cancelled drag ends the history entry.
controls.addEventListener('input',event=>{
  const el=event.target;
  const {k,bool,rate:rateKey,mode,amt}=el.dataset;
  if(k)setParam(k,+el.value,true);
  else if(bool)base[bool]=s[bool]=el.checked;
  else if(rateKey)rate[rateKey]=+el.value||0;
  else if(mode)lfo[mode].mode=el.value;
  else if(amt)lfo[amt].amt=+el.value||0;
  else return;
  stageEdit();
  sync(false);
  renderStaticIfNeeded(false);
});
for(const event of ['change','focusout','pointercancel'])controls.addEventListener(event,finishEdit);
controls.addEventListener('click',e=>{if(e.target.dataset.sweep)toggleSweep(e.target.dataset.sweep,+e.target.dataset.dir);if(e.target.dataset.bypass)toggleGroup(e.target.dataset.bypass)});
function toggleGroup(name,forced){
  const enabled=forced==null?!groupEnabled[name]:!!forced;
  if(enabled===groupEnabled[name])return;
  groupEnabled[name]=enabled;
  commitEdit();
  sync(false);renderStaticIfNeeded(false);
}
function setParam(k,value,setBase=false){if(ranges[k])value=clamp(value,ranges[k][0],ranges[k][1]);s[k]=value;if(setBase)base[k]=value}
function toggleSweep(k,dir){
  if(sweep[k]?.timer&&sweep[k].dir===dir){
    stopSweep(k);finishEdit();sync(false);return;
  }
  stopSweep(k);
  const [min,max]=ranges[k];
  const ms=$('controls').querySelector(`[data-ms="${k}"]`);
  const jump=$('controls').querySelector(`[data-jump="${k}"]`);
  const tick=value=>{
    setParam(k,value,true);
    stageEdit();sync(false);renderStaticIfNeeded(false);
    const timer=setTimeout(()=>{
      const step=Math.max(paramStep(k),Math.abs(+jump.value||paramStep(k)));
      const next=base[k]+dir*step;
      tick(next>max?min:next<min?max:next);
    },Math.max(16,+ms.value||120));
    sweep[k]={timer,dir};
  };
  tick(dir>0?min:max);
  sync(false);
}
function stopSweep(k){if(sweep[k]?.timer)clearTimeout(sweep[k].timer);sweep[k]={timer:null,dir:0}}
function stopAllSweeps(){for(const k in sweep)stopSweep(k)}
// Rendered frames can arrive much faster than the inspector needs updates.
let lastInspectorSync=0;
function sync(input,fromPlayback=false){
  const now=performance.now();
  if(fromPlayback&&now-lastInspectorSync<150)return;
  lastInspectorSync=now;
  if(input)syncModulationControls();
  window.circuitbendAdvanced?.syncInspector?.();
  for(const el of controls.querySelectorAll('[data-k]')){
    const k=el.dataset.k;
    if(input||document.activeElement!==el)el.value=s[k];
    const value=$('v-'+k);
    if(value&&!el.dataset.advanced)value.textContent=(+s[k]).toFixed(paramStep(k)<1?1:0);
  }
  if(input){
    for(const el of controls.querySelectorAll('[data-bool]'))el.checked=!!s[el.dataset.bool];
  }
  for(const btn of controls.querySelectorAll('[data-sweep]')){
    const action=sweep[btn.dataset.sweep];
    const active=!!action?.timer&&action.dir===+btn.dataset.dir;
    btn.classList.toggle('active',active);
    btn.setAttribute('aria-pressed',String(active));
  }
  for(const group of controls.querySelectorAll('.group')){
    const name=group.dataset.group,on=groupEnabled[name]!==false;
    group.classList.toggle('bypassed',!on);
    const button=group.querySelector('[data-bypass]');
    const action=on?'Bypass':'Enable';
    if(button.textContent!==action)button.textContent=action;
    button.setAttribute('aria-label',action+' '+name+' rack');
  }
  seedRead.textContent='seed '+seedEl.value;
  fpsRead.textContent=drawFps+' fps';
  recordRead.textContent=recorder?.state==='recording'?'recording':'idle';
  $('playBtn').textContent=playing?'Pause':'Play';
  $('playBtn').setAttribute('aria-pressed',String(playing));
  const count=Object.values(groupEnabled).filter(Boolean).length;
  readout.textContent=`${media} ${ready?'ready':'empty'} · ${canvas.width}×${canvas.height} · ${playing?'animated':'still'} · ${count}/${groups.length} racks`;
}
let previewOriginal=false;
function effectiveState(live){const out={...live};for(const[k,name]of Object.entries(keyGroup))if(groupEnabled[name]===false||(previewOriginal&&name!=='Render'))out[k]=defaults[k];return out}

let mediaObjectUrl=null,pendingMedia=null,sourceRevision=0,pendingRestoreCleanup=null,missingProjectMedia=false;
let missingGeneratorMedia=false;
function setProjectMediaRequirement(required,forGenerator=false){
  missingProjectMedia=!!required;
  missingGeneratorMedia=missingProjectMedia&&forGenerator;
  const recovery=$('projectMediaRecovery');
  if(!required&&recovery.contains?.(document.activeElement))document.querySelector('#quickLook')?.focus();
  recovery.hidden=!missingProjectMedia;
}
function beginSourceChange(){sourceRevision++;cancelMediaLoad();pendingRestoreCleanup?.();pendingRestoreCleanup=null;return sourceRevision}
function mediaStatus(message='',error=false){const status=$('mediaStatus');status.textContent=message;status.dataset.error=String(error);status.hidden=!message;$('cancelMedia').hidden=!pendingMedia}
function releaseMediaElement(element){element.onload=element.onloadeddata=element.onerror=null;element.pause?.();element.removeAttribute('src');if(element.tagName==='VIDEO')element.load()}
function releaseImportedMedia(){
  inputMedia='none';
  releaseMediaElement(video);
  releaseMediaElement(img);
  if(mediaObjectUrl)URL.revokeObjectURL(mediaObjectUrl);
  mediaObjectUrl=null;
}
function cancelMediaLoad(message=''){if(pendingMedia){const pending=pendingMedia;pendingMedia=null;clearTimeout(pending.timer);releaseMediaElement(pending.element);URL.revokeObjectURL(pending.url)}mediaStatus(message)}
function load(f){
  beginSourceChange();
  if(!f||!/^(image|video)\//.test(f.type||'')){mediaStatus('Choose an image or video file. Your current source is unchanged.',true);return}
  const kind=f.type.startsWith('image/')?'image':'video',limit=kind==='image'?64:512;
  if(f.size>limit*1024*1024){mediaStatus(`Choose ${kind==='image'?'an image':'a video'} under ${limit} MB. Your current source is unchanged.`,true);return}
  const element=document.createElement(kind==='image'?'img':'video'),url=URL.createObjectURL(f);
  const pending={element,url,timer:null};pendingMedia=pending;
  const fail=message=>{if(pendingMedia!==pending)return;cancelMediaLoad();mediaStatus(message,true)};
  const commit=()=>{
    if(pendingMedia!==pending)return;
    const w=kind==='image'?element.naturalWidth:element.videoWidth,h=kind==='image'?element.naturalHeight:element.videoHeight;
    if(!w||!h||w*h>32e6||Math.max(w,h)>16384){fail('Choose media up to 32 megapixels and 16,384 pixels per side. Your current source is unchanged.');return}
    clearTimeout(pending.timer);pendingMedia=null;
    element.onload=element.onloadeddata=element.onerror=null;
    releaseImportedMedia();
    stopAllSweeps();
    mediaObjectUrl=url;
    if(kind==='image'){element.id='image';element.alt='Uploaded source';img.replaceWith(element);img=element}
    else{element.id='video';video.replaceWith(element);video=element}
    const restored=missingProjectMedia;
    // A reference or overlay feeds the generator. Preserve its playback choice,
    // including a pause made while the replacement was decoding.
    const forGenerator=missingGeneratorMedia;
    inputMedia=kind;
    media=forGenerator?'generated':kind;
    if(!forGenerator)playing=kind==='video';
    ready=true;
    if(!restored||(!forGenerator&&kind==='video'))resetRenderClock();
    placeholder.style.display='none';
    setProjectMediaRequirement(false);
    resetHistory();
    resize();drawOnce();loopStart();sync(false);
    mediaStatus(forGenerator?'Generator media linked. Restored project settings kept.':restored?'Original media loaded. Restored project settings kept.':'');
    if(media==='video')video.play().catch(()=>{if(video!==element||mediaObjectUrl!==url||media!=='video')return;playing=false;sync(false);mediaStatus('Video loaded. Press Play to start.')});
  };
  element.onerror=()=>fail('This file could not be opened. Try another image or video format. Your current source is unchanged.');
  if(kind==='image')element.onload=commit;
  else{element.loop=true;element.muted=true;element.playsInline=true;element.preload='auto';element.onloadeddata=commit}
  pending.timer=setTimeout(()=>fail('Loading timed out. Try a smaller file or another format. Your current source is unchanged.'),30000);
  mediaStatus(`Opening ${f.name||kind}…`);element.src=url;
}
$('cancelMedia').onclick=()=>cancelMediaLoad('Opening cancelled. Your current source is unchanged.');
$('reloadProjectMedia').onclick=()=>file.click();
$('keepGeneratedSource').onclick=()=>{if(!missingProjectMedia)return;beginSourceChange();window.circuitbendViewer?.importState?.({source:'output'});setProjectMediaRequirement(false);mediaStatus('Using the generated source. Your restored project settings are kept.')};
window.addEventListener('pagehide',()=>beginSourceChange());
file.onchange=e=>{const selected=e.target.files[0];e.target.value='';if(selected)load(selected)};['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('drag')}));['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('drag')}));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');e.dataTransfer.files[0]&&load(e.dataTransfer.files[0])});
function refSize(){return inputMedia==='video'?[video.videoWidth,video.videoHeight]:inputMedia==='image'?[img.naturalWidth,img.naturalHeight]:[0,0]}
function refSource(){return inputMedia==='video'?video:img}
function size(){if(media==='generated'||media==='baked')return[sourceCanvas.width,sourceCanvas.height];if(media==='video')return[video.videoWidth,video.videoHeight];if(media==='image')return[img.naturalWidth,img.naturalHeight];return[0,0]}
function src(){if(media==='generated'||media==='baked')return sourceCanvas;return media==='video'?video:img}
function resize(maxPixels=Infinity,fullSize=false){
  const [sw,sh]=size();
  if(!sw||!sh)return;
  const renderScale=groupEnabled.Render===false?defaults.scale:s.scale;
  const liveScale=clamp(renderScale,.12,1)*clamp(+(quality?.value||.75),.2,1);
  const scale=fullSize?1:Math.min(liveScale,Math.sqrt(maxPixels/(sw*sh)));
  const w=Math.max(1,Math.floor(sw*scale)),h=Math.max(1,Math.floor(sh*scale));
  // Assigning even an unchanged canvas dimension clears the feedback buffer.
  for(const buffer of [canvas,tmp,fx,echo]){
    if(buffer.width!==w)buffer.width=w;
    if(buffer.height!==h)buffer.height=h;
  }
}
function loopStart(){if(!started){started=true;last=performance.now();requestAnimationFrame(loop)}}
function renderStaticIfNeeded(refreshSource=true){if(ready&&!playing)drawOnce(refreshSource)}
// Playback owns the clock. A comparison, paused edit or export is a repaint,
// never a request for a new noise pattern or a new generator frame.
function resetRenderClock(){
  frame=0;
  renderTime=0;
  last=lastDraw=performance.now();
  ectx.clearRect(0,0,echo.width,echo.height);
}
function loop(t){
  requestAnimationFrame(loop);
  if(!ready||!playing)return;
  const fps=groupEnabled.Render===false?defaults.fps:s.fps;
  if(t-lastDraw<1000/fps)return;
  // Advance automation and time only for the frame being presented. A low
  // frame rate must still run at full speed without replaying a background tab.
  const dt=clamp((t-last)/1000,0,Math.max(1/fps,.1));
  last=lastDraw=t;
  renderTime+=dt*1000;
  mods(renderTime/1000,dt);
  frame++;
  updateFps(t);
  draw(renderTime,true,true);
}
function drawOnce(refreshSource=true){
  mods(renderTime/1000,0);
  draw(renderTime,refreshSource);
}
function mods(time,dt){
  const speed=+master.value,macroDelta=(+macroA.value- +macroB.value)*.2;
  const beatsPerSecond=+bpm.value/60;
  for(const key in ranges){
    const [min,max]=ranges[key];
    base[key]=clamp(base[key]+rate[key]*dt*speed,min,max);
    const m=lfo[key];
    const phase=time*(m.mode==='beat'?beatsPerSecond:m.hz)*speed;
    let wave=0;
    if(m.mode==='sine')wave=Math.sin(phase*Math.PI*2);
    else if(m.mode==='tri')wave=2*Math.abs(2*(phase-Math.floor(phase+.5)))-1;
    else if(m.mode==='square'||m.mode==='beat')wave=Math.sin(phase*Math.PI*2)>0?1:-1;
    else if(m.mode==='noise')wave=mulberry32(hash32(`${fxSeed.value}|${key}|${Math.floor(time*10)}`))()*2-1;
    s[key]=clamp(base[key]+(wave+macroDelta)*m.amt,min,max);
  }
}
function updateFps(t){fpsFrames++;if(t-fpsWindow>=500){drawFps=Math.round(fpsFrames*1000/(t-fpsWindow));fpsFrames=0;fpsWindow=t}}
function draw(t,refreshSource=true,advance=false){
  if(refreshSource&&media==='generated')generateSource(t/1000);
  resize();
  const w=canvas.width,h=canvas.height;
  if(!w||!h)return;
  ctx.clearRect(0,0,w,h);
  if(previewOriginal||fxMix===0){
    ctx.drawImage(src(),0,0,w,h);
    sync(false,advance);
    return;
  }
  fxRandom=mulberry32(hash32(`${fxSeed.value}|${frame}`));
  tctx.clearRect(0,0,w,h);
  tctx.drawImage(src(),0,0,w,h);
  if(fxMix<1){
    if(dryCanvas.width!==w||dryCanvas.height!==h){dryCanvas.width=w;dryCanvas.height=h}
    dryCtx.clearRect(0,0,w,h);
    dryCtx.drawImage(tmp,0,0);
  }

  const live=s;
  s=effectiveState(live);
  try{
    renderRack(w,h,t,advance);
    // Keep the processed, unmixed signal for temporal effects. Repainting an
    // idle frame must not feed that same frame back into itself.
    if(advance){
      ectx.clearRect(0,0,w,h);
      ectx.drawImage(canvas,0,0);
    }
    if(fxMix<1)blendOriginal(w,h);
  }finally{
    s=live;
  }
  sync(false,advance);
}

function renderRack(w,h,t,advance){
  if(s.mirror){
    ctx.save();ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(tmp,0,0);ctx.restore();
  }else if(s.kaleido>1)kaleido(w,h);
  else if(s.tiles>1)tiles(w,h);
  else wobble(w,h,t);

  if(s.ripples)ripple(w,h,t);
  if(s.displace)displace(w,h,t);
  if(s.rgb||s.chromaNoise)rgbShift(t);
  pixels(w,h);
  if(s.glow)glow(w,h);
  if(s.edge)edge(w,h);
  if(s.emboss)emboss(w,h);
  if(s.half)half(w,h);
  if(s.ascii)asciiFx(w,h);
  if(s.pixel>1)pixelFx(w,h);
  if(s.sort)sortPix(w,h);
  if(s.blocks)blocksFx(w,h);
  if(s.blockInvert)invertBlocks(w,h);
  if(s.datamosh)datamosh(w,h,advance);
  if(s.melt)melt(w,h);
  if(s.shred)shred(w,h);
  if(s.lineOffset)lineOffset(w,h,t);
  if(s.tunnel)tunnel(w,h);
  if(s.prism)prism(w,h,t);
  if(s.ghost)ghost(w,h,t);
  if(s.scan)scan(w,h,t);
  if(s.scratch)scratches(w,h);
  if(s.bands)bands(w,h,t);
  // Blend over the source, including opaque photographs.
  if(advance&&s.echo){
    ctx.save();ctx.globalAlpha=s.echo/100;ctx.drawImage(echo,0,0);ctx.restore();
  }
  if(advance&&s.feedbackZoom)feedback(w,h);
  if(s.strobe&&Math.sin(t/1000*s.strobeRate*Math.PI*2)>0)flash(w,h);
  if(s.vignette)vignette(w,h);
}

function blendOriginal(w,h){
  tctx.clearRect(0,0,w,h);
  tctx.drawImage(canvas,0,0);
  ctx.save();
  ctx.clearRect(0,0,w,h);
  ctx.globalAlpha=1-fxMix;
  ctx.drawImage(dryCanvas,0,0);
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=fxMix;
  ctx.drawImage(tmp,0,0);
  ctx.restore();
}

function generatorConfig(){return{mode:genMode.value,engine:genEngine.value,motion:genMotion.value,seed:seedEl.value,prompt:promptEl.value.toLowerCase(),w:clamp(Math.round(+genW.value)||512,64,4096),h:clamp(Math.round(+genH.value)||512,64,4096),cell:clamp(+cellSize.value||8,2,32),speed:clamp(+(genSpeed.value||1),0,4)}}
function paletteFor(c){const h=hash32(`${c.seed}|${c.prompt}`)%360;let hues=[h,(h+42)%360,(h+178)%360,(h+300)%360];if(c.prompt.includes('warm'))hues=[10,28,48,340];if(c.prompt.includes('forest'))hues=[92,126,42,178];if(c.prompt.includes('water'))hues=[185,205,225,170];if(c.prompt.includes('space'))hues=[255,285,210,325];if(c.prompt.includes('monochrome'))hues=[h,h,h,h];if(c.prompt.includes('neon'))return hues.map((x,i)=>`hsl(${x} 100% ${i?58:38}%)`);return hues.map((x,i)=>`hsl(${x} ${c.prompt.includes('monochrome')?8:72}% ${34+i*11}%)`)}
function motionTime(c,time){if(c.motion==='static')return 0;const t=time*c.speed;if(c.motion==='pulse')return Math.sin(t*2)*1.2;if(c.motion==='orbit')return t*1.8;if(c.motion==='wave')return t*2.6;return t}
function generateSource(time=0){const c=generatorConfig();if(sourceCanvas.width!==c.w||sourceCanvas.height!==c.h){sourceCanvas.width=c.w;sourceCanvas.height=c.h}sourceCtx.imageSmoothingEnabled=false;if(c.engine==='reference'&&inputMedia!=='none'&&refSize()[0])drawReferenceGenerator(c,time);else if(c.engine==='cellular')drawCellular(c,time);else drawMath(c,time)}
function drawMath(c,time){const pal=paletteFor(c),tt=motionTime(c,time),cs=c.cell,w=c.w,h=c.h,chars=' .:-=+*#%@';sourceCtx.fillStyle='#05060b';sourceCtx.fillRect(0,0,w,h);const sym=c.prompt.includes('symmetry')||c.prompt.includes('mirror'),rings=c.prompt.includes('ring')||c.prompt.includes('orb'),grid=c.prompt.includes('grid')||c.prompt.includes('circuit'),city=c.prompt.includes('city'),space=c.prompt.includes('space'),organic=c.prompt.includes('organic')||c.prompt.includes('forest');sourceCtx.font=`${Math.max(6,cs)}px ui-monospace,monospace`;sourceCtx.textBaseline='top';for(let y=0;y<h;y+=cs)for(let x=0;x<w;x+=cs){let u=(x-w/2)/Math.min(w,h),v=(y-h/2)/Math.min(w,h);if(sym)u=Math.abs(u);let q=Math.sin((u*11+tt)*2.2)+Math.cos((v*9-tt*.7)*2.4)+Math.sin((u+v)*17+tt*.9);if(rings)q+=Math.sin(Math.hypot(u,v)*42-tt*3)*1.4;if(grid)q+=Math.sin(u*70)*.35+Math.sin(v*70)*.35;if(organic)q+=Math.sin(u*9+Math.cos(v*8+tt))*1.1;if(city){const skyline=.18+coordNoise(Math.floor(x/cs),0,2)*.42;q+=y/h>1-skyline?2.5:-.8}if(space&&coordNoise(Math.floor(x/cs),Math.floor(y/cs),7)>.965)q+=4;const jitter=(coordNoise(Math.floor(x/cs),Math.floor(y/cs),Math.floor(tt*3))-0.5)*1.4;let n=clamp((q+jitter+3.6)/7.2,0,1),idx=Math.min(pal.length-1,Math.floor(n*pal.length));if(c.mode==='ascii'){sourceCtx.fillStyle=pal[idx];sourceCtx.fillText(chars[Math.min(chars.length-1,Math.floor(n*chars.length))],x,y)}else{sourceCtx.fillStyle=pal[idx];sourceCtx.fillRect(x,y,cs,cs);if(c.mode==='hybrid'&&n>.62){sourceCtx.fillStyle=n>.82?'#fff9':'#0009';sourceCtx.fillText(chars[Math.min(chars.length-1,Math.floor(n*chars.length))],x,y)}}}}
function drawCellular(c,time){const pal=paletteFor(c),cs=c.cell,w=c.w,h=c.h,chars=' ·:+#@',step=Math.floor(motionTime(c,time)*5),gx=Math.ceil(w/cs),gy=Math.ceil(h/cs);sourceCtx.fillStyle='#03050a';sourceCtx.fillRect(0,0,w,h);sourceCtx.font=`${Math.max(6,cs)}px ui-monospace,monospace`;sourceCtx.textBaseline='top';for(let y=0;y<gy;y++)for(let x=0;x<gx;x++){let sum=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++)sum+=coordNoise((x+xx+gx)%gx,(y+yy+gy)%gy,step);const alive=sum/9>.51+(Math.sin(step*.3+x*.13-y*.09)*.035),n=alive?clamp((sum/9-.45)*3,0,1):coordNoise(x,y,step+99)*.16,idx=Math.min(pal.length-1,Math.floor(n*pal.length));sourceCtx.fillStyle=alive?pal[idx]:'#05070b';if(c.mode==='ascii')sourceCtx.fillText(chars[Math.min(chars.length-1,Math.floor(n*chars.length))],x*cs,y*cs);else{sourceCtx.fillRect(x*cs,y*cs,cs,cs);if(c.mode==='hybrid'&&alive){sourceCtx.fillStyle='#fff8';sourceCtx.fillText(chars[4],x*cs,y*cs)}}}}
function drawReferenceGenerator(c,time){const[w,h]=refSize(),srcRef=refSource();sourceCtx.fillStyle='#000';sourceCtx.fillRect(0,0,c.w,c.h);sourceCtx.drawImage(srcRef,0,0,w,h,0,0,c.w,c.h);const cs=c.cell,small=document.createElement('canvas'),sc=small.getContext('2d',{willReadFrequently:true}),sw=Math.max(1,Math.ceil(c.w/cs)),sh=Math.max(1,Math.ceil(c.h/cs));small.width=sw;small.height=sh;sc.drawImage(sourceCanvas,0,0,sw,sh);const im=sc.getImageData(0,0,sw,sh),d=im.data,chars=' .:-=+*#%@';sourceCtx.fillStyle='#000';sourceCtx.fillRect(0,0,c.w,c.h);sourceCtx.font=`${Math.max(6,cs)}px ui-monospace,monospace`;sourceCtx.textBaseline='top';for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const i=(y*sw+x)*4,br=(d[i]+d[i+1]+d[i+2])/765,shift=Math.sin(motionTime(c,time)+y*.12)*cs*.35,px=x*cs+shift,py=y*cs;if(c.mode==='ascii'){sourceCtx.fillStyle=`rgb(${d[i]},${d[i+1]},${d[i+2]})`;sourceCtx.fillText(chars[Math.floor(br*(chars.length-1))],px,py)}else{sourceCtx.fillStyle=`rgb(${d[i]},${d[i+1]},${d[i+2]})`;sourceCtx.fillRect(px,py,cs,cs);if(c.mode==='hybrid'&&br>.55){sourceCtx.fillStyle='#fff9';sourceCtx.fillText(chars[Math.floor(br*(chars.length-1))],px,py)}}}}
function refreshGenerated(){
  if(media!=='generated')return;
  // A passive size/seed change must not accept a missing-media placeholder.
  if(missingProjectMedia){
    drawOnce();commitEdit();
    window.circuitbendWorkspace?.syncSource?.();
  }else startGenerated();
}
function startGenerated(record=true){
  beginSourceChange();
  setProjectMediaRequirement(false);
  video.pause();
  const newSource=media!=='generated';
  media='generated';
  ready=true;
  playing=genMotion.value!=='static'&&(playing||newSource);
  placeholder.style.display='none';
  if(newSource||playing)resetRenderClock();
  drawOnce();
  loopStart();
  window.circuitbendWorkspace?.syncSource?.();
  if(newSource||record===false)resetHistory();
  else commitEdit();
}
function exportAscii(){if(!ready)return;const srcC=media==='generated'||media==='baked'?sourceCanvas:canvas,cols=80,ratio=srcC.height/srcC.width,rows=Math.max(8,Math.round(cols*ratio*.48)),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});c.width=cols;c.height=rows;x.drawImage(srcC,0,0,cols,rows);const d=x.getImageData(0,0,cols,rows).data,chars=' .,:;irsXA253hMHGS#9B&@',lines=[];for(let y=0;y<rows;y++){let line='';for(let xx=0;xx<cols;xx++){const i=(y*cols+xx)*4,br=(d[i]+d[i+1]+d[i+2])/765;line+=chars[Math.floor(br*(chars.length-1))]}lines.push(line)}download('circuitbend-ascii.txt','data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n')))}
function bakeOutput(){if(!ready||!canvas.width)return;beginSourceChange();setProjectMediaRequirement(false);video.pause();sourceCanvas.width=canvas.width;sourceCanvas.height=canvas.height;sourceCtx.drawImage(canvas,0,0);media='baked';ready=true;playing=false;releaseImportedMedia();resetRenderClock();resetHistory();drawOnce();sync(false)}

function wobble(w,h,t){if(!s.wobble){ctx.drawImage(tmp,0,0);return}for(let y=0;y<h;y+=2){const dx=Math.sin(y/h*s.wobbleFreq*Math.PI*2+t/1000*s.wave)*s.wobble;ctx.drawImage(tmp,0,y,w,2,dx,y,w,2)}}
function ripple(w,h,t){fctx.clearRect(0,0,w,h);fctx.drawImage(canvas,0,0);for(let y=0;y<h;y+=2){const dx=Math.sin((y+t*.03)/h*s.rippleFreq*Math.PI*2)*s.ripples*.45;ctx.drawImage(fx,0,y,w,2,dx,y,w,2)}}
function displace(w,h,t){fctx.clearRect(0,0,w,h);fctx.drawImage(canvas,0,0);const band=Math.max(2,Math.floor(4+s.displace/8));for(let y=0;y<h;y+=band){const dx=(Math.sin(y*.071+t*.0017)+Math.sin(y*.017-t*.0023))*s.displace*.5;ctx.drawImage(fx,0,y,w,band,dx,y,w,band)}}
function kaleido(w,h){const n=Math.max(1,Math.floor(s.kaleido));ctx.save();ctx.translate(w/2,h/2);for(let i=0;i<n;i++){ctx.save();ctx.rotate(i*Math.PI*2/n);if(i%2)ctx.scale(-1,1);ctx.drawImage(tmp,-w/2,-h/2,w,h);ctx.restore()}ctx.restore()}
function tiles(w,h){const n=Math.max(2,Math.floor(s.tiles));for(let y=0;y<n;y++)for(let x=0;x<n;x++){ctx.save();ctx.translate(x*w/n,y*h/n);if((x+y)%2)ctx.scale(-1,1);ctx.drawImage(tmp,0,0,w,h,((x+y)%2?-w/n:0),0,w/n,h/n);ctx.restore()}}
function rgbShift(){const amp=s.rgb+s.chromaNoise*rnd()*.5,a=s.angle*Math.PI/180,dx=Math.cos(a)*amp,dy=Math.sin(a)*amp;ctx.globalCompositeOperation='screen';ctx.globalAlpha=.55;ctx.filter='sepia(1) saturate(8) hue-rotate(-45deg)';ctx.drawImage(canvas,dx,dy);ctx.filter='sepia(1) saturate(8) hue-rotate(75deg)';ctx.drawImage(canvas,-dx*.7,-dy*.7);ctx.filter='none';ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}
function pixels(w,h){
  // Zero delegates to Bits. Automation may sweep through fractional Poster values.
  const levels = s.poster > 0 ? Math.max(2, Math.round(s.poster)) : 2 ** Math.round(s.bits);
  const adjustColor = s.contrast || s.bright || s.hue || s.sat;
  if (!adjustColor && !s.gray && !s.invert && !s.solar && !s.duotone && !s.posterBurn &&
      levels === 256 && !s.noise && !s.dither && !s.threshold) return;

  const image = ctx.getImageData(0,0,w,h), d = image.data;
  const contrast = (259 * (s.contrast + 255)) / (255 * (259 - s.contrast));
  const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i+1], b = d[i+2];
    if (adjustColor) {
      const [hue, saturation, light] = rgbToHsl(
        contrast * (r - 128) + 128 + s.bright,
        contrast * (g - 128) + 128 + s.bright,
        contrast * (b - 128) + 128 + s.bright
      );
      [r,g,b] = hslToRgb((hue + s.hue/360 + 1) % 1, clamp(saturation * (1 + s.sat/100), 0, 1), light);
    }
    if (s.gray) r = g = b = .299*r + .587*g + .114*b;
    if (s.invert) { r = 255-r; g = 255-g; b = 255-b; }
    if (s.solar && (r+g+b)/3 > s.solar) { r = 255-r; g = 255-g; b = 255-b; }
    if (s.duotone) {
      const y = (r+g+b)/765, amount = s.duotone/100;
      r = r*(1-amount) + (40+220*y)*amount;
      g = g*(1-amount) + (20+80*y)*amount;
      b = b*(1-amount) + (120+120*(1-y))*amount;
    }
    if (s.posterBurn && (r+g+b)/3 < 80*s.posterBurn/100) {
      r *= 1.4; g *= .35; b *= .18;
    }
    if (levels < 256) {
      const steps = levels - 1;
      r = Math.round(r/255*steps)/steps*255;
      g = Math.round(g/255*steps)/steps*255;
      b = Math.round(b/255*steps)/steps*255;
    }
    if (s.noise) {
      const noise = (rnd()*2-1)*s.noise;
      r += noise; g += noise; b += noise;
    }
    if (s.dither) {
      const p = i/4, x = p%w, y = Math.floor(p/w);
      const offset = (bayer[(y%4)*4 + x%4]/15 - .5)*s.dither*2;
      r += offset; g += offset; b += offset;
    }
    if (s.threshold) r = g = b = .299*r + .587*g + .114*b >= s.threshold ? 255 : 0;
    d[i] = byte(r); d[i+1] = byte(g); d[i+2] = byte(b);
  }
  ctx.putImageData(image,0,0);
}
function edge(w,h){
  const d=ctx.getImageData(0,0,w,h).data;
  const layer=fctx.createImageData(w,h),out=layer.data;
  const light=i=>(d[i]+d[i+1]+d[i+2])/3;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=(y*w+x)*4,a=light(i);
    const strength=Math.min(255,Math.abs(a-light(i+4))+Math.abs(a-light(i+w*4)))*s.edge/40;
    out[i]=strength;out[i+1]=strength*.4+80;out[i+2]=255;out[i+3]=strength;
  }
  // putImageData ignores compositing, so blend a separate layer via drawImage.
  fctx.putImageData(layer,0,0);
  ctx.save();ctx.globalCompositeOperation='screen';ctx.drawImage(fx,0,0);ctx.restore();
}
function glow(w,h){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s.glow/120;ctx.filter=`blur(${Math.max(1,s.glow/10)}px) saturate(1.8)`;ctx.drawImage(canvas,0,0);ctx.filter='none';ctx.restore()}
function emboss(w,h){fctx.clearRect(0,0,w,h);fctx.drawImage(canvas,0,0);ctx.save();ctx.globalAlpha=s.emboss/100;ctx.globalCompositeOperation='overlay';ctx.filter='grayscale(1) contrast(2)';ctx.drawImage(fx,-2,-2);ctx.globalCompositeOperation='difference';ctx.drawImage(fx,2,2);ctx.filter='none';ctx.restore()}
function half(w,h){
  const step = Math.max(3, Math.floor(s.half));
  // Read before drawing so every dot samples the same unmodified frame.
  const d = ctx.getImageData(0,0,w,h).data;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#000';
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y*w+x)*4;
      const brightness = (d[i]+d[i+1]+d[i+2])/765;
      ctx.beginPath();
      ctx.arc(x, y, (1-brightness)*step*.55, 0, Math.PI*2);
      ctx.fill();
    }
  }
  ctx.restore();
}
function asciiFx(w,h){const st=Math.max(4,Math.floor(s.ascii)),im=ctx.getImageData(0,0,w,h),d=im.data,ch=' .:-=+*#%@';ctx.fillStyle='#05050a';ctx.fillRect(0,0,w,h);ctx.font=st+'px monospace';ctx.fillStyle='#dffcff';for(let y=0;y<h;y+=st)for(let x=0;x<w;x+=st){const i=(y*w+x)*4,br=(d[i]+d[i+1]+d[i+2])/765;ctx.fillText(ch[Math.floor(br*(ch.length-1))],x,y+st)}}
function pixelFx(w,h){tctx.save();const p=Math.max(1,s.pixel),sw=Math.max(1,Math.floor(w/p)),sh=Math.max(1,Math.floor(h/p));tctx.clearRect(0,0,w,h);tctx.imageSmoothingEnabled=false;tctx.drawImage(canvas,0,0,sw,sh);ctx.imageSmoothingEnabled=false;ctx.drawImage(tmp,0,0,sw,sh,0,0,w,h);ctx.imageSmoothingEnabled=true;tctx.restore()}
function sortPix(w,h){
  const count = Math.floor(h * s.sort / 100);
  if (!count || w < 2) return;
  const image = ctx.getImageData(0,0,w,h), d = image.data;
  const rows = Uint32Array.from({ length: h }, (_, i) => i);
  const positions = new Uint32Array(w);
  const colors = new Uint8Array(w * 3);
  const offsets = new Uint32Array(766); // RGB sums range from 0 to 765.

  for (let n = 0; n < count; n++) {
    // Partial Fisher-Yates: one seeded draw per row, without replacement.
    const pick = n + Math.floor(rnd() * (h-n));
    const y = rows[pick];
    rows[pick] = rows[n];
    offsets.fill(0);
    let length = 0;
    for (let x = 0; x < w; x++) {
      const i = (y*w+x)*4;
      const sum = d[i]+d[i+1]+d[i+2];
      if (sum <= 3*110) continue;
      positions[length++] = i;
      offsets[sum]++;
    }
    if (length < 2) continue;

    // Stable counting sort. Stage RGB in brightness order, then scatter it
    // into the original bright positions so dark gaps and alpha stay put.
    let start = 0;
    for (let sum = 331; sum < offsets.length; sum++) {
      const frequency = offsets[sum];
      offsets[sum] = start;
      start += frequency;
    }
    for (let j = 0; j < length; j++) {
      const i = positions[j], sum = d[i]+d[i+1]+d[i+2];
      const out = offsets[sum]++ * 3;
      colors[out] = d[i]; colors[out+1] = d[i+1]; colors[out+2] = d[i+2];
    }
    for (let j = 0; j < length; j++) {
      const i = positions[j];
      d[i] = colors[3*j]; d[i+1] = colors[3*j+1]; d[i+2] = colors[3*j+2];
    }
  }
  ctx.putImageData(image,0,0);
}
function blocksFx(w,h){for(let i=0;i<s.blocks;i++){const bw=4+rnd()*s.blockSize,bh=4+rnd()*s.blockSize,x=rnd()*w,y=rnd()*h;ctx.drawImage(canvas,x,y,bw,bh,x+(rnd()*2-1)*s.blockDrift,y,bw,bh)}}
function invertBlocks(w,h){for(let i=0;i<s.blockInvert/2;i++){const bw=10+rnd()*90,bh=10+rnd()*90,x=rnd()*Math.max(1,w-bw),y=rnd()*Math.max(1,h-bh);fx.width=Math.max(1,Math.floor(bw));fx.height=Math.max(1,Math.floor(bh));fctx.filter='invert(1) hue-rotate(90deg)';fctx.drawImage(canvas,x,y,bw,bh,0,0,bw,bh);fctx.filter='none';ctx.drawImage(fx,x,y)}fx.width=w;fx.height=h}
function datamosh(w,h,advance){ctx.save();ctx.globalAlpha=s.datamosh/130;const count=Math.floor(s.datamosh/4);for(let i=0;i<count;i++){const bh=2+rnd()*Math.max(4,h*.08),y=rnd()*Math.max(1,h-bh),shift=(rnd()*2-1)*(20+s.datamosh*1.8),source=rnd()>.45&&advance?echo:canvas;ctx.drawImage(source,0,y,w,bh,shift,y,w,bh)}ctx.restore()}
function melt(w,h){for(let x=0;x<w;x+=4)if(rnd()<s.melt/100)ctx.drawImage(canvas,x,0,3,h,x,rnd()*20,3,h)}
function shred(w,h){for(let y=0;y<h;y+=8)if(rnd()<s.shred/100)ctx.drawImage(canvas,0,y,w,6,(rnd()*2-1)*80,y,w,6)}
function lineOffset(w,h,t){for(let y=0;y<h;y+=5)if(rnd()<.25)ctx.drawImage(canvas,0,y,w,3,Math.sin(y*.07+t*.002)*s.lineOffset,y,w,3)}
function feedback(w,h){const z=s.feedbackZoom/100,sw=w*(1-z),sh=h*(1-z);ctx.save();ctx.globalAlpha=.68;ctx.globalCompositeOperation='screen';ctx.drawImage(echo,(w-sw)/2,(h-sh)/2,sw,sh);ctx.restore()}
function tunnel(w,h){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s.tunnel/180;for(let i=1;i<8;i++){const sc=1-i*.045*s.tunnel/100;ctx.drawImage(canvas,w*(1-sc)/2,h*(1-sc)/2,w*sc,h*sc)}ctx.restore()}
function prism(w,h,t){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s.prism/160;for(let i=0;i<3;i++){ctx.save();ctx.translate(w/2,h/2);ctx.rotate((i-1)*s.prism*.002*Math.sin(t*.001));ctx.drawImage(canvas,-w/2+(i-1)*s.prism*.25,-h/2,w,h);ctx.restore()}ctx.restore()}
function ghost(w,h,t){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s.ghost/140;ctx.drawImage(canvas,Math.sin(t*.002)*s.ghost*.7,Math.cos(t*.0015)*s.ghost*.35);ctx.restore()}
function scan(w,h,t){ctx.save();ctx.globalAlpha=s.scan/100;ctx.fillStyle='#000';for(let y=(t/80)%4;y<h;y+=4)ctx.fillRect(0,y,w,1);ctx.restore()}
function scratches(w,h){ctx.save();ctx.globalAlpha=s.scratch/140;ctx.strokeStyle='#fff';for(let i=0;i<s.scratch/2;i++){const x=rnd()*w;ctx.beginPath();ctx.moveTo(x,rnd()*h);ctx.lineTo(x+rnd()*30-15,rnd()*h);ctx.stroke()}ctx.restore()}
function bands(w,h,t){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s.bands/100;for(let y=0;y<h;y+=18){ctx.fillStyle=`hsl(${(y+t*.02*s.bandSpeed)%360},100%,55%)`;ctx.fillRect(0,y,w,8)}ctx.restore()}
function flash(w,h){ctx.save();ctx.globalAlpha=s.strobe/100;ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.restore()}
function vignette(w,h){const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.1,w/2,h/2,Math.max(w,h)*.7);g.addColorStop(0,'#0000');g.addColorStop(1,`rgba(0,0,0,${s.vignette/100})`);ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
function rgbToHsl(r,g,b){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b);let h,ss,l=(max+min)/2;if(max===min)h=ss=0;else{const d=max-min;ss=l>.5?d/(2-max-min):d/(max+min);h=max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4;h/=6}return[h,ss,l]}
function hslToRgb(h,ss,l){let r,g,b;if(ss===0)r=g=b=l;else{const f=(p,q,t)=>{if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p},q=l<.5?l*(1+ss):l+ss-l*ss,p=2*l-q;r=f(p,q,h+1/3);g=f(p,q,h);b=f(p,q,h-1/3)}return[r*255,g*255,b*255]}

function applyPreset(name){stopAllSweeps();initState(false);Object.assign(base,presets[name]||{});Object.assign(s,base);commitEdit();sync(true);renderStaticIfNeeded(false)}
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>applyPreset(b.dataset.preset));
$('generateBtn').onclick=startGenerated;$('variationBtn').onclick=()=>{
  seedEl.value=`${seedEl.value.replace(/-v\d+$/,'')}-v${1+(hash32(seedEl.value+Date.now())%999)}`;
  startGenerated();
};
$('asciiBtn').onclick=exportAscii;$('useOutputBtn').onclick=bakeOutput;
$('playBtn').onclick=()=>{
  if(!ready)return;
  playing=!playing;
  if(playing)last=lastDraw=performance.now();
  if(media==='video'){
    const current=video;
    if(playing)video.play().catch(()=>{
      if(video!==current||media!=='video')return;
      playing=false;sync(false);mediaStatus('Playback blocked. Press Play again.',true);
    });
    else video.pause();
  }
  loopStart();sync(false);
};
$('stillBtn').onclick=()=>{playing=false;video.pause();sync(false)};
$('fullBtn').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('app').requestFullscreen();$('reflowBtn').onclick=()=>window.dispatchEvent(new Event('resize'));
$('undoBtn').onclick=()=>moveHistory('undo');
$('redoBtn').onclick=()=>moveHistory('redo');
$('resetBtn').onclick=()=>applyPreset('clean');
$('randomBtn').onclick=()=>rand(.35);$('chaosBtn').onclick=()=>rand(1);$('disableAllBtn').onclick=()=>enableRacks(false);
$('enableAllBtn').onclick=()=>enableRacks(true);
function enableRacks(enabled){
  for(const name in groupEnabled)groupEnabled[name]=enabled;
  commitEdit();sync(false);renderStaticIfNeeded();
}
$('snapBtn').onclick=()=>{if(!ready)return;try{download(media==='video'?'circuitbend-video-frame.png':'circuitbend-art.png',canvas.toDataURL('image/png'))}catch{mediaStatus('PNG export failed. Try a smaller preview size.',true)}};
function rand(p){const r=mulberry32(hash32(`${fxSeed.value}|${Date.now()}|${p}`));for(const k in ranges){if(k==='strobe'||k==='strobeRate')continue;const[min,max]=ranges[k];setParam(k,+(min+r()*(max-min)*p).toFixed(2),true)}for(const k in defaults)if(typeof defaults[k]==='boolean')base[k]=s[k]=r()<.18*p;commitEdit();sync(true);renderStaticIfNeeded()}
$('savePresetBtn').onclick=()=>{
  try{
    localStorage.setItem('circuitbend.snapshot',JSON.stringify(snapshot()));
    mediaStatus('Snapshot saved in this browser.');
  }catch{mediaStatus('Browser storage is unavailable. Save a project file instead.',true)}
};
$('loadPresetBtn').onclick=()=>{
  try{
    const x=JSON.parse(localStorage.getItem('circuitbend.snapshot')||'null');
    if(!x){mediaStatus('No saved snapshot in this browser yet.');return}
    restoreSnapshot(x);commitEdit();
    mediaStatus('Snapshot restored.');
  }catch{mediaStatus('Could not read the browser snapshot.',true)}
};
for(const el of [master,macroA,macroB,bpm,quality,fxSeed]){
  el.addEventListener('input',()=>{stageEdit();renderStaticIfNeeded(false)});
  for(const event of ['change','blur','pointercancel'])el.addEventListener(event,finishEdit);
}
for(const el of [seedEl,genMode,genEngine,genMotion,cellSize,genSpeed]){
  el.onchange=()=>{if(media==='generated'){if(el===genMotion)playing=genMotion.value!=='static';refreshGenerated()}};
}
promptEl.addEventListener('change',()=>{commitEdit();if(media==='generated')renderStaticIfNeeded()});
function toggleRecording(){
  if(recorder){recorder.stop();return}
  if(!ready){mediaStatus('Generate or load media before recording.',true);return}
  if(!canvas.captureStream||!window.MediaRecorder){
    mediaStatus('Canvas recording is unavailable in this browser.',true);return;
  }
  const button=$('recordBtn');
  const chunks=[];
  let stream,session,finished=false;
  // An error may be followed by a final data event and stop. Release once,
  // without letting a late callback affect the next recording.
  function finish(error){
    if(finished)return;
    finished=true;
    if(session)session.ondataavailable=session.onerror=session.onstop=null;
    if(stream)for(const track of stream.getTracks())track.stop();
    recorder=null;
    button.disabled=false;
    button.classList.remove('recording');
    button.textContent='Record WebM';
    sync(false);
    if(error){mediaStatus(error,true);return}
    if(!chunks.length){mediaStatus('No frames captured. Play a little longer and try again.',true);return}
    try{
      const blob=new Blob(chunks,{type:session.mimeType||'video/webm'});
      const url=URL.createObjectURL(blob);
      try{download('circuitbend-recording.webm',url)}
      finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
    }catch{mediaStatus('Could not save the WebM recording. Try a shorter take.',true)}
  }
  try{
    const types=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    const mimeType=MediaRecorder.isTypeSupported?types.find(type=>MediaRecorder.isTypeSupported(type)):'video/webm';
    if(!mimeType){mediaStatus('WebM recording is unavailable in this browser.',true);return}
    stream=canvas.captureStream(Math.min(60,Math.max(1,s.fps)));
    session=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:8000000});
    session.ondataavailable=event=>{if(!finished&&event.data?.size)chunks.push(event.data)};
    session.onerror=()=>finish('Recording was interrupted. Try a smaller preview or shorter take.');
    session.onstop=()=>finish();
    session.start(500);
    recorder={
      get state(){return session.state},
      stop(){
        // stop() becomes inactive before the final chunk and stop events.
        if(finished||button.disabled||session.state==='inactive')return;
        button.disabled=true;
        button.textContent='Saving WebM…';
        try{session.stop()}catch{finish('Could not finish the WebM recording. Try again.')}
      }
    };
    button.classList.add('recording');
    button.textContent='Stop recording';
    mediaStatus();
    if(!playing)$('playBtn').click();
    sync(false);
  }catch{finish('Could not start WebM recording. Try a smaller preview or another browser.')}
}
$('recordBtn').onclick=toggleRecording;
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.altKey||e.isComposing)return;
  const active=document.activeElement,tag=active?.tagName,key=e.key.toLowerCase();
  const textEntry=active?.isContentEditable||tag==='TEXTAREA'||
    (tag==='INPUT'&&!['range','checkbox','button'].includes(active.type));
  if(textEntry)return;
  if(e.ctrlKey||e.metaKey){
    if(key==='z'||(key==='y'&&!e.shiftKey)){
      e.preventDefault();
      moveHistory(key==='y'||e.shiftKey?'redo':'undo');
    }
    return;
  }
  if(['INPUT','SELECT','BUTTON','A','SUMMARY'].includes(tag))return;
  if(e.code==='Space'){e.preventDefault();$('playBtn').click()}
  else if(key==='g')startGenerated();
  else if(key==='r')rand(.35);
  else if(key==='s')$('snapBtn').click();
});
window.addEventListener('beforeunload',()=>{stopAllSweeps();if(recorder?.state==='recording')recorder.stop()});

initState(true);build();sync(true);
