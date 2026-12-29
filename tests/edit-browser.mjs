import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

async function save(page){
  await page.locator('#moreMenu > summary').click();
  const [download]=await Promise.all([
    page.waitForEvent('download'),page.locator('#projectSaveBtn').click()
  ]);
  return JSON.parse(await readFile(await download.path()));
}

export async function checkEdits(browser,root){
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const el=id=>page.locator('#'+id);
  const click=id=>el(id).click();
  const preset=value=>el('quickLook').selectOption(value);
  // Compare exact PNG bytes in this engine. No cross-browser encoding assumption.
  const pixels=()=>el('canvas').evaluate(canvas=>canvas.toDataURL());
  try{
    await page.goto(root);
    await el('viewerOptions').waitFor();
    assert.equal(await el('quickEngine').inputValue(),'terrain');
    assert.equal(await el('playBtn').getAttribute('aria-pressed'),'false');
    assert.equal(await el('sourceCanvas').evaluate(c=>c.width+'x'+c.height),'1152x640');
    const original=await pixels();
    await preset('xerox');
    const printed=await pixels();
    assert.ok(printed!==original);
    await click('compareOriginal');assert.ok(await pixels()===original);
    await click('compareOriginal');assert.ok(await pixels()===printed,'seeded noise must survive comparison');
    await click('pinLook');
    await preset('poster');
    const poster=await pixels();
    await click('swapLook');assert.ok(await pixels()===printed);
    await click('swapLook');assert.ok(await pixels()===poster);
    await el('swapLook').press('Control+z');assert.ok(await pixels()===printed);
    await el('swapLook').press('Control+Shift+z');assert.ok(await pixels()===poster);
    await click('clearPin');
    await el('fxMix').press('Home');assert.ok(await pixels()===original);
    await el('fxMix').press('Control+z');assert.ok(await pixels()===poster);
    await el('fxMix').press('Control+y');assert.ok(await pixels()===original);
    await click('undoBtn');
    await el('fxMix').press('ArrowLeft');
    assert.equal(await el('redoBtn').isDisabled(),true);
    await click('undoBtn');
    assert.ok(await pixels()===poster);

    // One edit can change the whole rack. Restoring it includes modulation
    // values, the controls the user sees, and the noise seed.
    await page.locator('button[data-task="fx"]').click();
    await el('configMode').selectOption('expert');
    await el('effectSearch').fill('bright');
    const mode=page.locator('[data-mode="bright"]'),amount=page.locator('[data-amt="bright"]');
    const rate=page.locator('[data-rate="bright"]');
    await mode.selectOption('tri');
    await amount.fill('20');await amount.press('Tab');
    await rate.fill('-2');await rate.press('Tab');
    await page.locator('#globalSettings > summary').click();
    await el('fxSeed').fill('a second seed');await el('fxSeed').press('Tab');
    await preset('clean');
    assert.equal(await mode.inputValue(),'off');
    await click('undoBtn');
    assert.equal(await mode.inputValue(),'tri');
    assert.equal(await rate.inputValue(),'-2');
    assert.equal(await amount.inputValue(),'20');
    await click('redoBtn');
    assert.equal(await mode.inputValue(),'off');
    assert.equal(await amount.inputValue(),'0');

    await page.locator('button[data-task="create"]').click();
    await click('playBtn');
    await page.waitForFunction(()=>frame>=2);
    await click('playBtn');
    await preset('xerox');
    const paused=await pixels();
    const settings=await save(page);
    assert.ok(settings.still.frame>=2&&settings.still.time>0);
    assert.equal(settings.effects.fxSeed,'a second seed');
    await click('quickVariation');
    assert.ok(await pixels()!==paused,'new seed must vary the landscape');
    await click('undoBtn');
    assert.ok(await pixels()===paused,'paused variation must be reversible at the same time');
    await click('redoBtn');
    await el('projectFile').setInputFiles({name:'paused.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(settings))});
    await page.waitForFunction(seed=>document.getElementById('seed').value===seed,settings.generator.seed);
    assert.ok(await pixels()===paused,'project must reproduce the paused, seeded image');
    assert.ok(await el('undoBtn').isDisabled()&&await el('redoBtn').isDisabled());

    // A native editable field owns Ctrl+Z while it has focus.
    await preset('clean');
    const seed=el('seed');
    await seed.focus();await seed.press('End');await seed.pressSequentially('q');
    await seed.press('Control+z');
    assert.equal(await seed.inputValue(),settings.generator.seed);
    assert.equal(await el('redoBtn').isDisabled(),true);
    assert.deepEqual(errors,[]);
    return {seededComparison:true,pausedProject:true,pinAndSwap:true,undoRedo:true,automationRestored:true,textUndo:true};
  }finally{await page.close()}
}
