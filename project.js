(() => {
  const VERSION=6;
  const saveBtn=document.getElementById('projectSaveBtn');
  const fileInput=document.getElementById('projectFile');
  if(!saveBtn||!fileInput)return;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const projectState=()=>({
    format:'circuitbend-project',version:VERSION,savedAt:new Date().toISOString(),
    generator:{prompt:promptEl.value,seed:seedEl.value,mode:genMode.value,engine:genEngine.value,motion:genMotion.value,width:+genW.value,height:+genH.value,cell:+cellSize.value,speed:+genSpeed.value},
    effects:{mix:fxMix,base:clone(base),groupEnabled:clone(groupEnabled),rate:clone(rate),lfo:clone(lfo),fxSeed:fxSeed.value},
    transport:{master:+master.value,macroA:+macroA.value,macroB:+macroB.value,bpm:+bpm.value,quality:+quality.value},
    advanced:window.circuitbendAdvanced?.exportState?.()||null,
    webview:window.circuitbendWebview?.exportState?.()||null,
    mathview:window.circuitbendMath?.exportState?.()||null,
    workspace:window.circuitbendWorkspace?.exportState?.()||null,
    viewer:window.circuitbendViewer?.exportState?.()||null,
    source:projectSource()
  });
  function projectSource(){
    if(media==='baked')return {kind:'baked',bakedPng:sourceCanvas.toDataURL('image/png')};
    // Keep only the role of a local file, never its path, name or pixels.
    const usesImport=media==='generated'&&inputMedia!=='none'&&
      (genEngine.value==='reference'||$('overlayEnabled')?.checked);
    if(missingGeneratorMedia||usesImport)return {kind:'external',role:'generator',bakedPng:null};
    return {kind:missingProjectMedia||media!=='generated'?'external':'generated',bakedPng:null};
  }
  function saveProject(){
    const json=JSON.stringify(projectState(),null,2),blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob);
    download(`circuitbend-${slug(seedEl.value||'project')||'project'}.json`,url);
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function setSelect(el,value){if(value!=null&&[...el.options].some(o=>o.value===String(value)))el.value=String(value)}
  function syncModulationControls(){
    document.querySelectorAll('[data-rate]').forEach(el=>el.value=rate[el.dataset.rate]??0);
    document.querySelectorAll('[data-mode]').forEach(el=>el.value=lfo[el.dataset.mode]?.mode||'off');
    document.querySelectorAll('[data-amt]').forEach(el=>el.value=lfo[el.dataset.amt]?.amt??0);
  }
  function restoreProject(p,revision=beginSourceChange()){
    if(revision!==sourceRevision)return;
    if(!p||p.format!=='circuitbend-project')throw new Error('Not a Circuitbend project file');
    // Older files may omit the version and source, or use a numeric string.
    if(p.version!==undefined){
      const version=typeof p.version==='string'&&/^\d+$/.test(p.version)?Number(p.version):p.version;
      if(!Number.isSafeInteger(version)||version<1)throw new Error('Invalid project version');
      if(version>VERSION)throw new Error(`Project version ${version} is newer than this app supports`);
    }
    if(p.source!=null&&!['generated','baked','external'].includes(p.source.kind))throw new Error('Invalid project source');
    if(p.source?.kind!=='baked'){applyProject(p);return}
    const baked=p.source?.bakedPng;
    if(typeof baked!=='string'||!baked.startsWith('data:image/png;base64,iVBORw0KGgo'))throw new Error('Baked source must be an embedded PNG');
    const restoreImg=new Image();let timeout;
    const cleanup=()=>{clearTimeout(timeout);restoreImg.onload=restoreImg.onerror=null;restoreImg.removeAttribute('src');pendingRestoreCleanup=null};
    pendingRestoreCleanup=cleanup;
    const active=()=>revision===sourceRevision&&pendingRestoreCleanup===cleanup;
    const failed=()=>{if(!active())return;cleanup();mediaStatus('The baked image could not be restored. Your current source and settings are unchanged.',true)};
    restoreImg.onload=()=>{
      if(!active())return;
      if(!restoreImg.naturalWidth||!restoreImg.naturalHeight||restoreImg.naturalWidth*restoreImg.naturalHeight>32e6||Math.max(restoreImg.naturalWidth,restoreImg.naturalHeight)>16384){failed();return}
      clearTimeout(timeout);restoreImg.onload=restoreImg.onerror=null;pendingRestoreCleanup=null;applyProject(p,restoreImg);
    };
    restoreImg.onerror=failed;timeout=setTimeout(failed,30000);restoreImg.src=baked;
  }
  async function loadProjectFile(event){
    const f=event.target.files?.[0];event.target.value='';if(!f)return;
    const revision=beginSourceChange();
    try{const text=await f.text();if(revision!==sourceRevision)return;restoreProject(JSON.parse(text),revision)}
    catch(error){if(revision===sourceRevision)mediaStatus(`Could not load project: ${error.message}. Your current source is unchanged.`,true)}
  }
  function applyProject(p,restoreImg=null){
    video.pause();pushUndo();stopAllSweeps();
    // An extension may request a redraw while it is restoring its controls.
    // Detach the old project's file before any such intermediate render.
    ready=false;
    releaseImportedMedia();
    const g=p.generator||{},e=p.effects||{},t=p.transport||{};setFxMix(e.mix);
    if(g.prompt!=null)promptEl.value=String(g.prompt);if(g.seed!=null)seedEl.value=String(g.seed);
    setSelect(genMode,g.mode);setSelect(genEngine,g.engine);setSelect(genMotion,g.motion);
    if(Number.isFinite(+g.width))genW.value=clamp(+g.width,64,4096);if(Number.isFinite(+g.height))genH.value=clamp(+g.height,64,4096);
    if(Number.isFinite(+g.cell))cellSize.value=clamp(+g.cell,2,32);if(Number.isFinite(+g.speed))genSpeed.value=clamp(+g.speed,0,4);
    base={...defaults,...(e.base||{})};s={...base};groupEnabled={...groupEnabled,...(e.groupEnabled||{})};
    for(const k in rate)rate[k]=e.rate&&Number.isFinite(+e.rate[k])?+e.rate[k]:0;
    for(const k in lfo){const m=e.lfo?.[k]||{};lfo[k]={mode:['off','sine','tri','square','noise','beat'].includes(m.mode)?m.mode:'off',amt:Number.isFinite(+m.amt)?+m.amt:0,hz:Number.isFinite(+m.hz)?+m.hz:1}}
    if(e.fxSeed!=null)fxSeed.value=String(e.fxSeed);
    if(Number.isFinite(+t.master))master.value=clamp(+t.master,-4,4);if(Number.isFinite(+t.macroA))macroA.value=clamp(+t.macroA,0,1);if(Number.isFinite(+t.macroB))macroB.value=clamp(+t.macroB,0,1);
    if(Number.isFinite(+t.bpm))bpm.value=clamp(+t.bpm,20,300);if(Number.isFinite(+t.quality))setSelect(quality,clamp(+t.quality,.35,1));
    window.circuitbendAdvanced?.importState?.(p.advanced);
    window.circuitbendWebview?.importState?.(p.webview);
    window.circuitbendMath?.importState?.(p.mathview);
    // Math Lab remembers its own engine; the saved source remains authoritative.
    setSelect(genEngine,g.engine);
    window.circuitbendWorkspace?.importState?.(p.workspace);
    window.circuitbendViewer?.importState?.(p.viewer);
    syncModulationControls();
    if(restoreImg){sourceCanvas.width=restoreImg.naturalWidth;sourceCanvas.height=restoreImg.naturalHeight;sourceCtx.drawImage(restoreImg,0,0);media='baked';inputMedia='none';playing=false;restoreImg.removeAttribute('src')}
    else{media='generated';playing=genMotion.value!=='static'}
    ready=true;placeholder.style.display='none';resetRenderClock();drawOnce();loopStart();sync(true);syncModulationControls();window.circuitbendWorkspace?.syncSource?.();mediaStatus();
    setProjectMediaRequirement(p.source?.kind==='external',p.source?.role==='generator');
    if(missingProjectMedia){$('reloadProjectMedia').focus({preventScroll:true});$('projectMediaRecovery').scrollIntoView({block:'nearest'})}
  }
  saveBtn.addEventListener('click',saveProject);
  fileInput.addEventListener('change',loadProjectFile);
  function loadViewer(){if(document.querySelector('script[data-circuitbend-viewer]'))return;const v=document.createElement('script');v.src='preview-window.js';v.dataset.circuitbendViewer='1';v.async=false;document.body.appendChild(v)}
  function loadStreamlined(){
    const existing=document.querySelector('script[data-circuitbend-streamlined]');
    if(existing){if(window.circuitbendWorkspace)loadViewer();else existing.addEventListener('load',loadViewer,{once:true});return}
    const w=document.createElement('script');w.src='streamlined.js';w.dataset.circuitbendStreamlined='1';w.async=false;w.addEventListener('load',loadViewer,{once:true});document.body.appendChild(w)
  }
  function loadMathLab(){
    const existing=document.querySelector('script[data-circuitbend-mathlab]');
    if(existing){if(window.circuitbendMath)loadStreamlined();else existing.addEventListener('load',loadStreamlined,{once:true});return}
    const m=document.createElement('script');m.src='mathlab.js';m.dataset.circuitbendMathlab='1';m.async=false;m.addEventListener('load',loadStreamlined,{once:true});document.body.appendChild(m)
  }
  window.addEventListener('load',()=>{const existing=document.querySelector('script[data-circuitbend-webview]');if(existing){loadMathLab();return}const s=document.createElement('script');s.src='webview.js';s.dataset.circuitbendWebview='1';s.async=false;s.addEventListener('load',loadMathLab,{once:true});document.body.appendChild(s)},{once:true});
})();
