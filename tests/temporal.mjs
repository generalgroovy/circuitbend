import {test} from 'node:test';
import assert from 'node:assert/strict';
import temporal from '../temporal.js';
const {TrailFrames,clipPosition,timeLabel}=temporal;

test('playback rotates two buffers while paused redraws keep the same prior input',()=>{
  let allocations=0;
  const history=new TrailFrames(()=>{
    allocations++;
    return {getContext(){return {clearRect(){},drawImage:source=>{this.pixels=source.pixels}}}};
  });
  const image=pixels=>({width:320,height:180,pixels});
  assert.equal(history.input(true),null);
  history.advance(image('a'));
  assert.equal(history.input(false),null);
  history.advance(image('b'));
  assert.equal(history.input(false).pixels,'a');
  assert.equal(history.input(true).pixels,'b');
  history.repaint(image('edited'));
  assert.equal(history.input(true).pixels,'edited');
  assert.equal(history.input(false).pixels,'a');
  history.advance(image('c'));
  assert.equal(allocations,2);
  assert.equal(history.input(false).pixels,'edited');
  assert.equal(history.input(true).pixels,'c');
  history.clear();
  assert.equal(history.input(false),null);
  assert.equal(history.input(true),null);
  history.restore({naturalWidth:80,naturalHeight:20,pixels:'checkpoint'});
  history.repaint(image('restored'));
  assert.equal(history.input(false).width,80);
  assert.equal(history.input(false).pixels,'checkpoint');
  assert.equal(history.input(true).pixels,'restored');
});

test('seek targets and hundredth-second labels handle duration, rounding and unindexed clips',()=>{
  assert.equal(clipPosition(1.05,3),1.05);
  assert.equal(clipPosition(1.05,1),1);
  assert.equal(clipPosition(-10,1),0);
  assert.equal(clipPosition(NaN,1),0);
  assert.equal(clipPosition(24.5,Infinity),24.5);
  assert.equal(timeLabel(59.999),'1:00.00');
  assert.equal(timeLabel(3670.417),'61:10.42');
});
