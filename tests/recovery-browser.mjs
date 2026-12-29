import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Keep the full ImageData in Chromium. A digest or a handful of sample pixels
// could miss an error in the rest of the generated image.
async function capture(page){
  const frame=await page.locator('#canvas').evaluateHandle(canvas=>
    canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
  return async()=>page.locator('#canvas').evaluate((canvas,before)=>{
    if(canvas.width!==before.width||canvas.height!==before.height)return false;
    const now=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    return now.data.every((byte,i)=>before.data[i]===byte);
  },frame);
}

async function makeImage(page,name,width,height,color){
  const png=await page.evaluate(({width,height,color})=>{
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    // Three bands exercise transparent, translucent and opaque export.
    ctx.fillStyle='rgba(0,255,0,0.5)';
    ctx.fillRect(width/4,0,width/2,height);
    ctx.fillStyle=color;
    ctx.fillRect(3*width/4,0,width/4,height);
    return canvas.toDataURL('image/png').split(',')[1];
  },{width,height,color});
  return {name,mimeType:'image/png',buffer:Buffer.from(png,'base64')};
}

async function openImage(page,file){
  await page.locator('#file').setInputFiles(file);
  await page.waitForFunction(()=>document.getElementById('readout').textContent.startsWith('image ready'));
}

async function download(page,selector){
  await page.locator('#moreMenu > summary').click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  return readFile(await file.path());
}

const saveProject=async page=>JSON.parse(await download(page,'#projectSaveBtn'));
const openProject=(page,project)=>page.locator('#projectFile').setInputFiles({
  name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
});

async function checkGenerator(page,engine){
  const original=await makeImage(page,'original.png',64,64,'red');
  const unrelated=await makeImage(page,'unrelated.png',64,64,'blue');
  await page.locator('button[data-task="create"]').click();
  await page.locator('#sourceSettings > summary').click();
  await page.locator('#genMotion').selectOption('static');
  await page.locator('#quickEngine').selectOption(engine);
  if(engine==='maze'){
    await page.locator('button[data-task="style"]').click();
    await page.locator('#paletteSettings > summary').click();
    await page.locator('#overlayEnabled').check();
    await page.locator('button[data-task="create"]').click();
  }
  await page.locator('#quickGenerate').click();
  const matchesUnlinked=await capture(page);
  await openImage(page,original);
  await page.locator('#quickGenerate').click();
  const matchesLinked=await capture(page);
  assert.equal(await matchesUnlinked(),false,engine+' must visibly use its imported pixels');

  const saved=await saveProject(page);
  assert.equal(saved.generator.engine,engine);
  assert.equal(saved.generator.motion,'static');
  assert.deepEqual(saved.source,{kind:'external',role:'generator',bakedPng:null});
  assert.ok(!JSON.stringify(saved).includes(original.name),'the file name stays local');
  await openProject(page,{...saved,source:{kind:'baked',bakedPng:null},generator:{seed:'invalid'}});
  await page.locator('#mediaStatus[data-error="true"]').waitFor();
  assert.equal(await matchesLinked(),true,'invalid bake must preserve the frame');
  assert.equal(await page.locator('#seed').inputValue(),saved.generator.seed);

  await openImage(page,unrelated);
  await openProject(page,saved);
  const recovery=page.locator('#projectMediaRecovery');
  await recovery.waitFor({state:'visible'});
  assert.equal(await matchesUnlinked(),true,engine+' must ignore unrelated media');
  assert.equal(await page.locator('#image').getAttribute('src'),null);
  // Resizing and returning to the same dimensions must retain the dependency.
  await page.locator('#genW').evaluate(el=>{
    const original=el.value;
    for(const width of ['384',original]){
      el.value=width;
      el.dispatchEvent(new Event('change',{bubbles:true}));
    }
  });
  assert.deepEqual((await saveProject(page)).source,saved.source,'resave retains the missing generator dependency');

  const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#reloadProjectMedia').click()]);
  await picker.setFiles(original);
  await recovery.waitFor({state:'hidden'});
  assert.match(await page.locator('#readout').textContent(),/^generated ready/);
  assert.equal(await matchesLinked(),true,engine+' pixels must match exactly after relinking');
}

async function checkLargeExport(page){
  // 3 MP is deliberately absent from the live budget select. A full export
  // must not fall back to its 2 MP default.
  await openImage(page,await makeImage(page,'three-bands.png',2000,1500,'red'));
  const matchesPreview=await capture(page);
  const png=await download(page,'#exportFullBtn');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2000,1500]);
  const samples=await page.evaluate(async data=>{
    const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    return [250,1000,1750].map(x=>[...ctx.getImageData(x,750,1,1).data]);
  },png.toString('base64'));
  assert.deepEqual(samples,[[0,0,0,0],[0,255,0,128],[255,0,0,255]]);
  assert.equal(await matchesPreview(),true,'full export must preserve every preview pixel');
}

export async function checkRecovery(browser,root){
  const context=await browser.newContext({viewport:{width:1366,height:768},acceptDownloads:true});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    for(const engine of ['reference','maze']){
      await page.goto(root);
      await page.locator('#viewerOptions').waitFor();
      await checkGenerator(page,engine);
    }
    await checkLargeExport(page);
    assert.deepEqual(errors,[]);
    return {relinked:['reference','maze'],exactPixels:true,invalidBakeRejected:true,fullPng:[2000,1500],alpha:[0,128,255]};
  }finally{
    await context.close();
  }
}
