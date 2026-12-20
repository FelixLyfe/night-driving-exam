'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
global.window=global;
require('../drive/chengdong.js');

const {tracks,landmarks,slowBefore,slowAfter,width}=Chengdong;
for(const route of ['6A','6B']){
  const track=tracks[route],A=route==='6A';
  const {steps,west}=track;
  const distance=d=>west+(A?d:width-d);

  test(route+' 起终点衔接，直行、掉头和超车保留原练习顺序',()=>{
    const next=tracks[A?'6B':'6A'];
    assert.deepEqual(track.pose(track.stop,track.parked),next.pose(0,next.initial));
    assert.equal(steps[1].type,'straight');
    assert.match(steps[track.ranges.pass[0]].cue,A?/网状线/:/花坛/);
    assert.equal(steps[A?8:5].type,'pass');
    assert.ok(steps.every((step,i)=>step.cue&&step.i===i));
  });

  test(route+' 创业路四个项目与地标同向，右转蓝牌出现在自主变道期间',()=>{
    const first=track.ranges.cross[0]+1;
    const points=steps.slice(first,first+4);
    const expected=[
      [landmarks.school,7,/学校/],[landmarks.crossing,4,/菱形/],
      [landmarks.junction,5,/直行箭头/],[landmarks.bus,11,/公交/]
    ];
    if(!A)expected.reverse();
    for(const [i,step] of points.entries()){
      const [d,clip,marker]=expected[i];
      assert.equal(step.goal,distance(d));
      assert.equal(step.clip,clip);
      assert.equal(step.walker,clip===4);
      assert.match(step.cue,marker);
    }
    const school=distance(landmarks.school);
    assert.equal(track.limitAt(school-slowBefore),30);
    assert.equal(track.limitAt(school+slowAfter-1),30);
    assert.equal(track.limitAt(school+slowAfter),40);
    const merge=steps[first+4],turn=steps[first+5];
    assert.ok(merge.start>=points[3].goal+slowAfter);
    assert.equal(merge.autonomous,true);
    assert.equal(merge.clip,null);
    assert.equal(merge.dir,1);
    assert.ok(merge.start<distance(track.blueSign)&&distance(track.blueSign)<merge.goal);
    // The 22 m manoeuvre must clear the solid line before the 18 m junction,
    // leaving a full 4 m marking tile even at the last possible steering input.
    assert.ok(merge.goal-3+22+4<=west+width-18-Chengdong.solidLength);
    assert.ok(merge.goal<turn.start);
    assert.equal(turn.clip,8);
  });
}
