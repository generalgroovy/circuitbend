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
    still:!playing||media==='video'?{frame,time:renderTime}:null
  });
  function projectSource(){
    if(media==='baked')return {kind:'baked',bakedPng:sourceCanvas.toDataURL('image/png')};
    const usesImport=media==='generated'&&inputMedia!=='none'&&
      (genEngine.value==='reference'||$('overlayEnabled')?.checked);
    const asReference=missingGeneratorMedia||usesImport;
    const external=missingProjectMedia||asReference||media!=='generated';
    const source={kind:external?'external':'generated',bakedPng:null};
    if(asReference)source.role='generator';
    // Store time only when the project depends on a video. No file identifier
    // or pixels from a missing placeholder should replace the original bookmark.
    const time=missingProjectMedia?missingVideoTime:inputMedia==='video'?video.currentTime:null;
    if(external&&Number.isFinite(time)&&time>=0)source.videoTime=time;
    return source;
  }
  function saveProject(includeTrail=false){
    try{
      const data=projectState();
      if(includeTrail){
        const previous=trails.previous;
        if(!previous||playing||missingProjectMedia){
          mediaStatus('Play Feedback, pause on a frame, then save with trails. Relink any missing media first.',true);
          return;
        }
        if(previous.width*previous.height>2e6){
          mediaStatus('Choose a live budget of 2 MP or less, then play and pause again to save with trails.',true);
          return;
        }
        const png=previous.toDataURL('image/png');
        if(!png.startsWith('data:image/png;base64,iVBORw0KGgo')||png.length>12*1024*1024){
          mediaStatus('The trail frame is too large to embed. Lower the live resolution and try again.',true);
          return;
        }
        data.trailPng=png;
      }
      const json=JSON.stringify(data,null,2),blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob);
      download(`circuitbend-${slug(seedEl.value||'project')||'project'}.json`,url);
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      if(includeTrail)mediaStatus('Saved a project with an embedded previous frame. Keep the original media for relinking.');
    }catch{mediaStatus('The browser could not save this project. Try a smaller source or save a PNG.',true)}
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
    if(p.source?.videoTime!=null&&(p.source.kind!=='external'||
      !Number.isFinite(p.source.videoTime)||p.source.videoTime<0)){
      throw new Error('Invalid video position');
    }
    const needsBaked=p.source?.kind==='baked',hasTrail=p.trailPng!=null;
    const embeddedPng=value=>typeof value==='string'&&value.startsWith('data:image/png;base64,iVBORw0KGgo');
    if(needsBaked&&!embeddedPng(p.source.bakedPng))throw new Error('Baked source must be an embedded PNG');
    if(hasTrail){
      if(!embeddedPng(p.trailPng)||p.trailPng.length>12*1024*1024||
        !Number.isSafeInteger(p.still?.frame)||p.still.frame<0||!Number.isFinite(p.still.time)||p.still.time<0){
        throw new Error('Invalid paused trail frame');
      }
      // Reject oversized IHDR dimensions before handing any compressed image to the decoder.
      const bytes=Uint8Array.from(atob(p.trailPng.split(',')[1].slice(0,32)),ch=>ch.charCodeAt(0));
      const header=new DataView(bytes.buffer);
      if(bytes.length<24||header.getUint32(12)!==0x49484452||header.getUint32(16)*header.getUint32(20)>2e6){
        throw new Error('Trail frame exceeds 2 MP or has an invalid PNG header');
      }
    }
    if(!needsBaked&&!hasTrail){applyProject(p);return}
    // Decode every required image before committing either one. A stale
    // callback or a bad second image must leave the active editor untouched.
    const staged=[];
    if(needsBaked)staged.push({image:new Image(),png:p.source.bakedPng,limit:32e6,name:'baked image'});
    if(hasTrail)staged.push({image:new Image(),png:p.trailPng,limit:2e6,name:'trail frame'});
    let remaining=staged.length,timeout;
    const cleanup=()=>{
      clearTimeout(timeout);
      for(const {image} of staged){image.onload=image.onerror=null;image.removeAttribute('src')}
      pendingRestoreCleanup=null;
    };
    pendingRestoreCleanup=cleanup;
    const active=()=>revision===sourceRevision&&pendingRestoreCleanup===cleanup;
    const failed=name=>{
      if(!active())return;
      cleanup();
      mediaStatus(`The ${name} could not be restored. Your current source and settings are unchanged.`,true);
    };
    timeout=setTimeout(()=>failed('project image'),30000);
    for(const {image,png,limit,name} of staged){
      image.onload=()=>{
        if(!active())return;
        const w=image.naturalWidth,h=image.naturalHeight;
        if(!w||!h||w*h>limit||Math.max(w,h)>16384){failed(name);return}
        image.onload=image.onerror=null;
        if(--remaining)return;
        clearTimeout(timeout);
        pendingRestoreCleanup=null;
        applyProject(p,needsBaked?staged[0].image:null,hasTrail?staged[staged.length-1].image:null);
      };
      image.onerror=()=>failed(name);
      image.src=png;
    }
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
  function applyProject(p,restoreImg=null,trail=null){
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
    if(trail&&p.source?.kind!=='external')trails.restore(trail);
    ready=true;
    placeholder.style.display='none';
    resetHistory();
    drawOnce();loopStart();sync(true);mediaStatus();
    setProjectMediaRequirement(p.source?.kind==='external',p.source?.role==='generator',p.source?.videoTime??null,trail);
    if(missingProjectMedia){$('reloadProjectMedia').focus({preventScroll:true});$('projectMediaRecovery').scrollIntoView({block:'nearest'})}
  }
  saveBtn.addEventListener('click',()=>saveProject());
  $('trailSaveBtn').addEventListener('click',()=>saveProject(true));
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
