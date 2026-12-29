import assert from 'node:assert/strict';

const task=name=>'button[data-task="'+name+'"]';
const focused=async(page,selector)=>{
  const active=await page.evaluate(()=>document.activeElement.id||document.activeElement.outerHTML.slice(0,90));
  assert.ok(await page.locator(selector).evaluate(node=>node===document.activeElement),
    'Expected focus at '+selector+', got '+active);
};
const isOpen=(page,id)=>page.locator('#'+id).evaluate(node=>node.open);

async function checkKeyboard(page){
  await page.locator('#moreMenu > summary').press('Enter');
  await page.keyboard.press('Tab');
  await focused(page,'#fullBtn');
  await page.keyboard.press('Escape');
  assert.equal(await isOpen(page,'moreMenu'),false);
  await focused(page,'#moreMenu > summary');

  await page.keyboard.press('Enter');
  await page.locator('#workspaceInfo > summary').press('Tab');
  assert.equal(await isOpen(page,'moreMenu'),false,'tabbing out must dismiss tools');
  await page.locator('#viewerOptions > summary').press('Enter');
  await page.locator('#viewerZoom').press('Escape');
  assert.equal(await isOpen(page,'viewerOptions'),false);
  await focused(page,'#viewerOptions > summary');

  await page.keyboard.press('Alt+3');
  await focused(page,'#exportTools h2');
  await page.keyboard.press('Tab');
  await focused(page,'[data-export="snapBtn"]');
  const warning=await page.locator('[data-export="trailSaveBtn"]').evaluate(button=>
    document.getElementById(button.getAttribute('aria-describedby')).textContent);
  assert.match(warning,/can include your media/);
  await page.keyboard.press('Alt+2');
  await focused(page,'#effectSearch');
  await page.keyboard.press('Alt+1');
  await focused(page,'#quickEngine');
  await page.keyboard.press('Alt+2');
  await focused(page,'#effectSearch');
  await page.locator('#configMode').selectOption('expert');
  await page.locator('#effectSearch').fill('bright');
  const color=page.getByRole('region',{name:'Color',exact:true});
  assert.equal(await color.getByRole('spinbutton',{name:'Bright change per second'}).count(),1);
  assert.equal(await color.getByRole('combobox',{name:'Bright LFO'}).count(),1);
  await page.getByRole('button',{name:'Bypass Color rack',exact:true}).press('Space');
  assert.equal(await page.getByRole('button',{name:'Enable Color rack',exact:true}).count(),1);
  await page.locator('#undoBtn').press('Enter');
  await focused(page,'#redoBtn');
  await page.keyboard.press('Enter');
  await focused(page,'#undoBtn');

  await page.locator(task('create')).press('Enter');
  await focused(page,'#quickEngine');
  await page.locator('#seed').focus();
  await page.setViewportSize({width:800,height:720});
  await page.waitForFunction(()=>document.querySelector('#sourceSettings #seed'));
  await focused(page,'#seed');
  assert.ok(await isOpen(page,'sourceSettings'));
  await page.setViewportSize({width:1366,height:768});
  await page.waitForFunction(()=>document.querySelector('.quickMake #seed'));
  await focused(page,'#seed');

  // Isolate layout from browser codec support and the capture permission model.
  await page.locator('#recordBtn').evaluate(button=>button.classList.add('recording'));
  await page.locator('.top #recordBtn').waitFor();
  await page.locator('#recordBtn').evaluate(button=>button.classList.remove('recording'));
  assert.equal(await page.locator('#moreActions #recordBtn').count(),1);
}

async function checkTouch(page){
  const targets=async selector=>{
    const sizes=await page.locator(selector).evaluateAll(nodes=>nodes.map(node=>{
      const {width,height}=node.getBoundingClientRect();
      return [node.id||node.textContent.slice(0,20),width,height];
    }));
    assert.ok(sizes.length>0&&sizes.every(([,w,h])=>w>=44&&h>=44),JSON.stringify(sizes));
  };
  await targets('.top .actions > :visible, .taskTabs button, #moreMenu > summary, #quickGenerate, #viewerOptions > summary');
  await page.locator('#moreMenu > summary').tap();
  await page.locator(task('fx')).tap();
  assert.equal(await isOpen(page,'moreMenu'),false);
  await focused(page,'.configurator h3');
  await targets('#savedLooks > summary, #effectSearch, #configMode, [data-bypass]');
  await page.locator('.panel .backToPreview').tap();
  await focused(page,'#quickLook');
  await page.locator('#viewerOptions > summary').tap();
  await targets('#viewerSource,#viewerFit,#viewerPixel,#viewerPopout');
  await page.locator('#pinLook').tap();
  assert.equal(await isOpen(page,'viewerOptions'),false);
  await targets('#pinLook,#clearPin,#swapLook');
  await page.locator(task('export')).tap();
  await targets('[data-export]');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
}

export async function verifyAccess(browser,url){
  const widths=[1366,320,768];
  for(const width of widths){
    const touch=width<1000;
    const context=await browser.newContext({hasTouch:touch,viewport:{width,height:width===320?740:768}});
    try{
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(url);
      await page.locator('#viewerOptions').waitFor();
      await page.waitForFunction(()=>parseFloat(getComputedStyle(document.getElementById('quickGenerate')).minHeight)>=40);
      if(touch)await checkTouch(page);
      else await checkKeyboard(page);
      assert.deepEqual(errors,[]);
    }finally{await context.close()}
  }
  return {accessWidths:widths,menuDismissal:true,focusAfterResize:true,keyboardWorkflow:true,touchTargets:44};
}
