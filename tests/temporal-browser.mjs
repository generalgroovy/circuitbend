import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

async function download(page,selector,menu=true){
  if(menu)await page.locator('#moreMenu > summary').click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  return readFile(await file.path());
}
const save=async page=>JSON.parse(await download(page,'#projectSaveBtn'));
async function open(page,project){
  await page.locator('#projectFile').setInputFiles({
    name:'timeline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
  });
  await page.locator('#reloadProjectMedia').waitFor();
}
const pixels=page=>page.locator('#canvas').evaluate(canvas=>canvas.toDataURL());

async function verifyClip(page){
  // Synthetic 2 s VP8 clip with keyframes every half second. First second red,
  // second blue. The file is local to the test even on the live deployments.
  const clip={name:'private-name.webm',mimeType:'video/webm',
    buffer:await readFile(new URL('./fixtures/seek.webm',import.meta.url))};
  const link=async()=>{
    await page.locator('#file').setInputFiles(clip);
    await page.locator('#clipPosition').waitFor();
    await page.waitForFunction(()=>!document.getElementById('video').seeking);
  };
  const inSecond=async seconds=>{
    await page.waitForFunction(t=>{
      const v=document.getElementById('video');
      return v.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.03;
    },seconds);
    const rgba=await page.locator('#canvas').evaluate(c=>[...c.getContext('2d').getImageData(1,1,1,1).data]);
    assert.ok(seconds>=1?rgba[2]>200&&rgba[0]<30:rgba[0]>200&&rgba[2]<30,'decoded video color '+rgba);
  };
  await link();
  await page.locator('#clipPosition').fill('1.25');
  await inSecond(1.25);
  await page.locator('#clipBack').click();
  await inSecond(.25);
  await page.locator('#clipForward').click();
  await inSecond(1.25);
  assert.match(await page.locator('#clipPosition').getAttribute('aria-valuetext'),/0:01.25/);
  const paused=await pixels(page);
  const project=await save(page);
  assert.equal(project.source.videoTime,1.25);
  assert.ok(project.still);
  assert.ok(!JSON.stringify(project).includes(clip.name));
  assert.equal(project.trailPng,undefined);
  await open(page,project);
  assert.equal((await save(page)).source.videoTime,1.25);
  await link();
  await inSecond(1.25);
  assert.ok(await pixels(page)===paused,'paused frame survives direct video relink');
  const generated=structuredClone(project);
  generated.source.role='generator';
  generated.generator.engine='reference';
  generated.generator.motion='static';
  await open(page,generated);
  await link();
  assert.equal(await page.locator('#clipLabel').textContent(),'Reference');
  assert.match(await page.locator('#readout').textContent(),/generated ready/);
  const resaved=await save(page);
  assert.equal(resaved.source.role,'generator');
  assert.equal(resaved.source.videoTime,1.25);
  await page.locator('#clipPosition').press('Home');
  await page.waitForFunction(()=>!document.getElementById('video').seeking&&document.getElementById('video').currentTime<.02);
  assert.equal((await save(page)).source.videoTime,0);
  return project;
}

async function verifyTrails(page,project){
  const synthetic=await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=128;c.height=96;
    const context=c.getContext('2d');
    for(let y=0;y<c.height;y++){
      context.fillStyle='rgb('+(y*2)+',90,'+(252-y)+')';
      context.fillRect(0,y,c.width,1);
    }
    return c.toDataURL().split(',')[1];
  });
  const image={name:'local.png',mimeType:'image/png',buffer:Buffer.from(synthetic,'base64')};
  const link=async()=>{
    await page.locator('#file').setInputFiles(image);
    await page.waitForFunction(()=>document.getElementById('readout').textContent.startsWith('image ready'));
  };
  project.source={kind:'external',bakedPng:null};
  project.transport.quality=1;
  Object.assign(project.effects.base,{scale:1,echo:80,feedbackZoom:3,datamosh:28});
  project.still={frame:0,time:0};
  await open(page,project);
  await link();
  await page.locator('#playBtn').click();
  await page.waitForFunction(()=>frame>=7);
  await page.locator('#playBtn').click();
  // Pause, change a parameter and compare the *following* frame with the
  // one produced after restoring the project at the same clock tick.
  await page.evaluate(()=>{base.bright=47;drawOnce(false)});
  const step=()=>page.evaluate(()=>{
    renderTime+=40;
    mods(renderTime/1000,.04);
    frame++;
    draw(renderTime,true,'play');
    return document.getElementById('canvas').toDataURL();
  });
  const before=await pixels(page);
  assert.equal(await page.locator('#canvas').evaluate(c=>c.width),128);
  await page.locator('#compareOriginal').click();
  assert.ok(await pixels(page)!==before,'feedback affects the frame');
  await page.locator('#compareOriginal').click();
  assert.ok(await pixels(page)===before,'comparison must not erase the previous input');
  const exported=await download(page,'#exportFullBtn');
  // Compare decoded pixels. Browser PNG encoders need not produce identical files.
  const matches=await page.evaluate(async data=>{
    const img=new Image();
    img.src='data:image/png;base64,'+data;
    await img.decode();
    const c=document.createElement('canvas');
    c.width=img.naturalWidth;c.height=img.naturalHeight;
    c.getContext('2d').drawImage(img,0,0);
    return c.toDataURL()===document.getElementById('canvas').toDataURL();
  },exported.toString('base64'));
  assert.ok(matches,'same-size trail export matches the paused preview');
  assert.ok(await pixels(page)===before);
  const plain=await save(page);
  assert.equal(plain.trailPng,undefined);
  assert.ok(!JSON.stringify(plain).includes('data:image/'));
  await page.locator('button[data-task="export"]').click();
  const saved=JSON.parse(await download(page,'[data-export="trailSaveBtn"]',false));
  assert.match(saved.trailPng,/^data:image\/png;base64,/);
  assert.equal(saved.still.frame,plain.still.frame);
  const next=await step();
  await open(page,saved);
  await link();
  assert.ok(await pixels(page)===before,'saved previous frame restores unmixed input after relinking');
  assert.equal((await save(page)).trailPng,undefined,'embedding a frame is never sticky');
  assert.ok(await step()===next,'reloaded paused edit feeds the same pixels into the next frame');
}

export async function checkTemporal(browser,url){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const failures=[];
  page.on('pageerror',error=>failures.push(error.message));
  try{
    await page.goto(url);
    await page.locator('#viewerOptions').waitFor();
    const project=await verifyClip(page);
    await page.setViewportSize({width:1366,height:768});
    await verifyTrails(page,project);
    assert.deepEqual(failures,[]);
    return {videoSeek:true,videoRelink:true,referenceBookmark:true,pausedTrails:true,trailExport:true,optionalFrame:true};
  }finally{await page.close()}
}
