'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
global.window=global;
require('../drive/chengdong.js');
require('../drive/routes.js');

for(const key of ['3','3B','2']){
  const track=Chengdong.tracks[key];
  test(key+' 号线每个弯道的入口、出口和朝向连续，定位与路线一致',()=>{
    const close=(a,b)=>{
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.003);
      assert.ok(Math.cos(a.a-b.a)>.99999);
    };
    for(const bend of track.bends){
      const input=bend.dir<0?1.8:5.4;
      close(track.pose(bend.start-.001,input),track.pose(bend.start+.001,input));
      close(track.pose(bend.end-.001,input),track.pose(bend.end+.001,bend.exitLane));
    }
    for(let s=0;s<=track.end;s++){
      const p=track.pose(s);
      assert.ok(Number.isFinite(p.x+p.z+p.a));
      assert.equal(p.s,s);
      assert.doesNotMatch(track.locate(s),/undefined/);
    }
    const start=track.pose(0,track.initial),stop=track.pose(track.stop,track.parked);
    assert.equal(start.z,key==='3B'?track.origin:-track.origin);
    assert.ok(Math.cos(start.a)*(key==='3'?-1:1)>.999);
    if(key==='2'){
      close(start,stop);
      assert.match(track.locate(track.turns[1].u-100),/福康路 · 向西/);
      assert.match(track.locate(track.turns[1].back+100),/福康路 · 向东/);
    }else{
      const other=Chengdong.tracks[key==='3'?'3B':'3'];
      close(stop,other.pose(0,other.initial));
      assert.match(track.locate(track.bends[0].end+100),key==='3'?/创业路 · 向东/:/创业路 · 向西/);
      assert.match(track.locate(track.stop),key==='3'?/清平大街 · 向北/:/清照大街 · 向南/);
    }
  });
  test(key+' 号线路口顺序、分项入口和播报时机匹配',()=>{
    const {steps,ranges}=track;
    assert.deepEqual(steps.filter(st=>st.type==='turn').map(st=>st.clip),
      key==='2'?[12,8,12,6]:[6,8,12]);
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

test('两段三号线按图分别经过公交、学校、横道及掉头口',()=>{
  const first=Chengdong.tracks['3'].steps,second=Chengdong.tracks['3B'].steps;
  assert.deepEqual(first.map(s=>s.clip),[1,2,9,10,11,7,4,3,6,null,8,5,3,12,14]);
  assert.deepEqual(second.map(s=>s.clip),[1,2,9,10,3,6,null,8,11,7,4,11,5,3,12,14]);
  assert.match(first[6].cue,/交通技校/);
  assert.match(first[9].cue,/红牌/);
  assert.match(second[6].cue,/花坛/);
  for(const steps of [first,second]){
    const i=steps.findIndex(s=>s.autonomous);
    assert.equal(steps[i-1].exitLane,1.8);
    assert.equal(steps[i].dir,1);
    assert.equal(steps[i+1].dir,1);
    assert.match(steps.at(-2).cue,/网状线/);
  }
});

test('二号线按两个方向接近同一路口，第二个菱形位于各自斑马线之前',()=>{
  const t=Chengdong.tracks['2'];
  assert.deepEqual(t.steps.map(s=>s.clip),[1,2,3,12,9,10,11,8,4,7,3,12,5,4,null,6,14]);
  const markers=t.steps.filter(s=>s.diamond);
  assert.equal(markers.length,2);
  for(const [i,m] of markers.entries()){
    const road=t.segment(m.goal);
    assert.equal(road.reverse,!!i);
    assert.equal(road.rd,'link');
    assert.equal(road.at(t.landmarks.middle)-m.goal,t.zebraOffset);
    assert.ok(m.checkAt<m.goal-8&&m.start<m.checkAt);
    assert.equal(t.limitAt(m.checkAt),30);
    assert.equal(t.limitAt(m.goal),30);
    assert.equal(t.limitAt(road.at(t.landmarks.middle)),30);
  }
});
