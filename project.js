(() => {
  const VERSION=6;
  const saveBtn=document.getElementById('projectSaveBtn');
  const fileInput=document.getElementById('projectFile');
  if(!saveBtn||!fileInput)return;
  const projectState=()=>({
    format:'circuitbend-project',version:VERSION,savedAt:new Date().toISOString(),
    ...snapshot(true),
    workspace:window.circuitbendWorkspace?.exportState?.()||null,
    viewer:window.circuitbendViewer?.exportState?.()||null,
    source:projectSource(),
    still:!playing&&media!=='video'?{frame,time:renderTime}:null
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
    for(const key of ['generator','effects','transport','workspace','viewer','webview','mathview','advanced']){
      if(p[key]!=null&&(typeof p[key]!=='object'||Array.isArray(p[key])))throw new Error('Invalid '+key+' settings');
    }
    // Reject malformed nested records before relinquishing the current file.
    for(const obj of [p.effects?.base,p.effects?.groupEnabled,p.effects?.rate,p.effects?.lfo,
      p.advanced?.overlay,p.advanced?.canvas,p.webview?.art]){
      if(obj!=null&&(typeof obj!=='object'||Array.isArray(obj)))throw new Error('Invalid settings record');
    }
    if(p.source?.role!=null&&(p.source.kind!=='external'||p.source.role!=='generator')){
      throw new Error('Invalid media role');
    }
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
    try{
      const text=await f.text();
      if(revision!==sourceRevision)return;
      restoreProject(JSON.parse(text),revision);
    }
    catch(error){if(revision===sourceRevision)mediaStatus(`Could not load project: ${error.message}. Your current source is unchanged.`,true)}
  }
  function applyProject(p,restoreImg=null){
    video.pause();
    // An extension may request a redraw while it is restoring its controls.
    // Detach the old project's file before any such intermediate render.
    ready=false;
    releaseImportedMedia();
    applySettings(p);
    window.circuitbendWorkspace?.importState?.(p.workspace);
    window.circuitbendViewer?.importState?.(p.viewer);
    if(restoreImg){sourceCanvas.width=restoreImg.naturalWidth;sourceCanvas.height=restoreImg.naturalHeight;sourceCtx.drawImage(restoreImg,0,0);media='baked';inputMedia='none';playing=false;restoreImg.removeAttribute('src')}
    else{media='generated';playing=genMotion.value!=='static'}
    resetRenderClock();
    if(Number.isSafeInteger(p.still?.frame)&&p.still.frame>=0&&Number.isFinite(p.still.time)&&p.still.time>=0){
      frame=p.still.frame;renderTime=p.still.time;playing=false;
    }
    ready=true;
    placeholder.style.display='none';
    resetHistory();
    drawOnce();loopStart();sync(true);mediaStatus();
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
