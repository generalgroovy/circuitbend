import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../editor-state.js',import.meta.url),'utf8');
const {EditHistory,normalizeEffects}=vm.runInNewContext(source+'\n;({EditHistory,normalizeEffects})');

test('undo and redo group a full gesture, isolate nested values and drop only a committed branch',()=>{
  const h=new EditHistory(),edit={mix:.3,mod:{amt:5}};
  h.reset(edit);
  for(let i=1;i<=30;i++)h.stage({mix:i/100,mod:{amt:10}});
  assert.equal(h.canUndo,true);
  h.commit();
  edit.mod.amt=99;
  assert.equal(h.move('undo').mod.amt,5);
  assert.equal(h.canUndo,false);
  h.stage({mix:1});assert.equal(h.canRedo,false);
  h.stage({mix:.3,mod:{amt:5}});h.commit();
  assert.equal(h.move('redo').mod.amt,10);
  h.move('undo');
  h.stage({mix:0});h.commit();
  assert.equal(h.move('redo'),null);
  assert.equal(h.move('undo').mix,.3);
  assert.equal(h.move('redo').mix,0);
});

test('40-step history cap, early undo and source boundaries',()=>{
  const h=new EditHistory();
  h.reset({i:0});
  for(let i=1;i<=60;i++){h.stage({i});h.commit()}
  for(let i=59;i>=20;i--)assert.equal(h.move('undo').i,i);
  assert.equal(h.move('undo'),null);
  h.stage({i:-7});
  assert.equal(h.move('undo').i,20);
  assert.equal(h.move('redo').i,-7);
  h.reset({i:0});
  assert.equal(h.canUndo||h.canRedo,false);
});

test('the real schema round-trips every control, bypass, modulation and seed',()=>{
  const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');
  const {defaults,ranges,groups}=vm.runInNewContext(main.slice(main.indexOf('const defaults='),main.indexOf('const presets='))+';({defaults,ranges,groups})');
  const normalize=x=>normalizeEffects(x,defaults,ranges,groups);
  const state=normalize();
  for(const [name] of groups)state.groupEnabled[name]=false;
  for(const k of Object.keys(defaults)){
    if(typeof defaults[k]==='boolean'){state.base[k]=true;continue}
    state.base[k]=ranges[k][1];state.rate[k]=-.125;state.lfo[k]={mode:'tri',amt:7,hz:.5};
  }
  state.mix=0;state.fxSeed='my-seed';
  const restored=normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(JSON.stringify(restored),JSON.stringify(state));
  const malformed=normalize({mix:NaN,base:{fps:0,bright:Infinity,noise:9999,invert:'false',extra:12},
    groupEnabled:{alien:false},lfo:{noise:{mode:'junk',amt:'12',hz:null}},rate:{bright:Infinity}});
  assert.equal(malformed.base.fps,1);
  assert.equal(malformed.base.noise,ranges.noise[1]);
  assert.equal(malformed.mix,1);
  assert.equal(malformed.base.bright,defaults.bright);
  assert.equal(malformed.base.invert,false);
  assert.equal('extra' in malformed.base||'alien' in malformed.groupEnabled,false);
  assert.equal(malformed.rate.bright,0);
  assert.equal(malformed.groupEnabled.Color,true);
  assert.deepEqual({...malformed.lfo.noise},{mode:'off',amt:0,hz:1});
});
