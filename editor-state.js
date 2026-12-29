// The browser and tests share this state machine. Only plain settings enter
// history. Encoding once isolates nested values without retaining media handles.
class EditHistory {
  constructor(limit=40){
    this.limit=limit;
    this.reset(null);
  }

  reset(value){
    this.past=[];
    this.future=[];
    this.current=JSON.stringify(value);
    this.pending=null;
  }

  // A gesture that returns to the starting position keeps the redo branch.
  stage(value){
    const next=JSON.stringify(value);
    this.pending=next===this.current?null:next;
  }

  commit(){
    if(this.pending===null)return;
    this.past.push(this.current);
    if(this.past.length>this.limit)this.past.shift();
    this.current=this.pending;
    this.pending=null;
    this.future.length=0;
  }

  get canUndo(){return this.pending!==null||this.past.length>0}
  get canRedo(){return this.pending===null&&this.future.length>0}

  move(direction){
    this.commit();
    const [from,to]=direction==='undo'?[this.past,this.future]:[this.future,this.past];
    if(!from.length)return null;
    to.push(this.current);
    this.current=from.pop();
    return JSON.parse(this.current);
  }
}

// Rebuild from the engine schema. Unknown keys never become runtime controls,
// absent racks start enabled and old files without mix open at full strength.
function normalizeEffects(input,defaults,ranges,groups){
  const e=input||{};
  const number=(x,fallback)=>Number.isFinite(x)?x:fallback;
  const normalized={
    mix:Math.max(0,Math.min(1,number(e.mix,1))),
    base:{},groupEnabled:{},rate:{},lfo:{},
    fxSeed:typeof e.fxSeed==='string'?e.fxSeed:'fx'
  };
  for(const [name] of groups)normalized.groupEnabled[name]=e.groupEnabled?.[name]!==false;
  for(const [key,fallback] of Object.entries(defaults)){
    const value=e.base?.[key];
    if(typeof fallback==='boolean'){
      normalized.base[key]=typeof value==='boolean'?value:fallback;
      continue;
    }
    const [min,max]=ranges[key];
    normalized.base[key]=Math.max(min,Math.min(max,number(value,fallback)));
    normalized.rate[key]=number(e.rate?.[key],0);
    const mod=e.lfo?.[key]||{};
    normalized.lfo[key]={
      mode:['sine','tri','square','noise','beat'].includes(mod.mode)?mod.mode:'off',
      amt:number(mod.amt,0),
      hz:number(mod.hz,1)
    };
  }
  return normalized;
}
