// A paused render reads the same input frame on every draw. Only playback
// rotates the two reusable canvases. No frame pixels enter edit history.
class TrailFrames {
  constructor(createCanvas){
    this.createCanvas=createCanvas;
    this.clear();
  }

  clear(){
    this.previous=null;
    this.latest=null;
  }

  input(advance){
    return advance?this.latest:this.previous;
  }

  copy(source,buffer){
    const target=buffer||this.createCanvas();
    const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
    if(target.width!==w)target.width=w;
    if(target.height!==h)target.height=h;
    const context=target.getContext('2d');
    context.clearRect(0,0,w,h);
    context.drawImage(source,0,0);
    return target;
  }

  advance(output){
    const target=this.previous;
    this.previous=this.latest;
    this.latest=this.copy(output,target);
  }

  restore(image){
    this.clear();
    this.previous=this.copy(image);
  }

  // A paused edit changes what the next frame will consume without
  // changing this frame's input. A full-size export must skip this step.
  repaint(output){
    if(this.previous||this.latest)this.latest=this.copy(output,this.latest);
  }
}

function clipPosition(seconds,duration){
  const value=Number.isFinite(seconds)?Math.max(0,seconds):0;
  // Some browser-recorded clips expose Infinity until the decoder finds the end.
  return Number.isFinite(duration)&&duration>0?Math.min(value,duration):value;
}

function timeLabel(seconds){
  const ticks=Math.round(clipPosition(seconds)*100);
  const minutes=Math.floor(ticks/6000);
  const whole=String(Math.floor(ticks/100)%60).padStart(2,'0');
  return minutes+':'+whole+'.'+String(ticks%100).padStart(2,'0');
}

if(typeof module!=='undefined')module.exports={TrailFrames,clipPosition,timeLabel};
