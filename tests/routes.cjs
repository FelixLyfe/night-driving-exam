'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
global.window=global;
require('../drive/chengdong.js');
require('../drive/routes.js');

for(const key of ['3','2']){
  const track=Chengdong.tracks[key];
  test(key+' 号线每个弯道的入口、出口和朝向连续，定位与路线一致',()=>{
    const close=(a,b)=>{
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.003);
      assert.ok(Math.cos(a.a-b.a)>.99999);
    };
    for(const bend of track.bends){
      const input=bend.dir<0?1.8:5.4;
      close(track.pose(bend.start-.001,input),track.pose(bend.start+.001,input));
      close(track.pose(bend.end-.001,input),track.pose(bend.end+.001,5.4));
    }
    for(let s=0;s<=track.end;s++){
      const p=track.pose(s);
      assert.ok(Number.isFinite(p.x+p.z+p.a));
      assert.equal(p.s,s);
      assert.doesNotMatch(track.locate(s),/undefined/);
    }
    const start=track.pose(0,track.initial),stop=track.pose(track.stop,track.parked);
    assert.equal(start.z,-track.origin);
    assert.ok(Math.cos(start.a)>.999);
    if(key==='2'){
      close(start,stop);
      assert.match(track.locate(track.turns[1].u-100),/福康路 · 向西/);
      assert.match(track.locate(track.turns[1].back+100),/福康路 · 向东/);
    }else{
      assert.match(track.locate(track.bends[1].end+100),/创业路 · 向东/);
      assert.match(track.locate(track.stop),/清平大街 · 向南/);
      assert.ok(Math.cos(stop.a)<-.999);
    }
  });
  test(key+' 号线路口顺序、分项入口和播报时机匹配',()=>{
    const {steps,ranges}=track;
    assert.deepEqual(steps.filter(st=>st.type==='turn').map(st=>st.clip),
      key==='2'?[12,8,12,6]:[12,6,8]);
    assert.equal(steps.filter(st=>st.signal).length,1);
    assert.equal(steps.filter(st=>st.type==='pass').length,1);
    assert.equal(steps.at(-1).goal,track.stop);
    for(const [i,st] of steps.entries()){
      assert.equal(st.i,i);
      assert.ok(st.goal>=st.start);
      if(i)assert.ok(st.start>(steps[i-1].until??steps[i-1].goal));
    }
    for(const [first,end] of Object.values(ranges)){
      assert.ok(steps[first].start<end);
      assert.ok(end===track.end||steps.some(st=>st.start===end));
    }
    assert.equal(steps[ranges.park[0]].type,'park');
  });
}
