'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
global.window=global;
require('../drive/chengdong.js');
require('../drive/routes.js');
require('../drive/flow.js');
require('../drive/sim.js');

function drill(route,focus){
  const clips=[],reports=[];
  const events={speak:id=>clips.push(id),notice(){},finish:d=>reports.push(d.records)};
  const d=new DriveSession('all',events,route,new TrafficFlow(()=>.5),{focus});
  function until(check){
    while(!check()){
      assert(!d.done && d.t<180,route+' '+d.step.name+' '+d.hint());
      d.update(1/30);
    }
  }
  function cruise(target){
    if(!d.speed){
      d.command('gas');
      d.command('gas',false);
    }
    if(d.cruiseSetting===null)d.command('cruise');
    const delta=target-d.cruiseSetting;
    for(let j=0;j<Math.abs(delta);j++)d.command(delta>0?'cruiseUp':'cruiseDown');
  }
  function stop(){
    d.command('brake');
    until(()=>!d.speed);
    d.command('brake',false);
  }
  return {d,clips,reports,until,cruise,stop};
}

for(const route of ['6A','6B','generic','3','3B','2']){
  test(route+' 每个项目均可独立完成，只播报和结算目标项目',()=>{
    const steps=DriveSession.stepsFor(route);
    let previousLane;
    for(const step of steps){
      const {d,clips,reports,until,cruise,stop}=drill(route,step.i);
      const {type,dir}=step;
      assert.equal(d.step,step);
      assert.equal(d.s,step.start);
      if(step.i)assert(Math.abs(d.lane-previousLane)<1e-6,step.name);
      if(d.returning){
        assert.equal(d.lane,1.8);
        assert.equal(d.flow.read(d).car.kind,'slow');
        assert(d.carS<=d.s-22);
      }
      if(type==='start'){
        stop();
        d.command('gear');
        d.command('hand');
      }else{
        if(['slow','cross','junction'].includes(type)){
          d.command('brake');
          d.command('brake',false);
        }
        cruise(d.isUTurn?13:18);
      }
      if(dir)d.command(dir<0?'leftLight':'rightLight');
      if(d.isUTurn){
        until(()=>d.distance<=10);
        stop();
      }
      if(type==='park')until(()=>d.distance<=25);
      if(dir)until(()=>!d.signalRemaining);
      if(d.needsGap){
        if(d.flow.read(d).blocked)stop();
        until(()=>!d.flow.read(d).blocked);
        if(d.isUTurn)until(()=>d.flow.read(d).gap>120);
      }
      d.command('look');
      if(dir&&type!=='start')d.command(dir<0?'left':'right');
      if(!d.speed)cruise(13);
      if(type==='park'){
        until(()=>d.s>=d.stop);
        stop();
        d.command('hand');
        assert(!d.done);
        d.command('gear');
      }
      until(()=>d.done);
      previousLane=d.lane;
      assert(!d.move);
      if(type==='pass')assert(d.s>=d.carS+22 && d.s>=(step.returnAfter??0));
      if(type==='turn')assert(d.s>=(step.until??step.goal));
      assert.equal(d.score,100,step.name+' '+d.record.issues);
      assert.deepEqual(clips,[step.clip]);
      assert.deepEqual(reports,[[{stepIndex:step.i,name:step.name,issues:[],loss:0}]]);
    }
  });
}

test('同名项目按索引复练，保留扣分原因且每轮独立计分',()=>{
  const crosses=DriveSession.stepsFor('6A').filter(step=>step.name==='人行横道');
  assert.equal(crosses.length,3);
  for(const step of crosses){
    const {d,until,cruise,reports}=drill('6A',step.i);
    d.command('brake');
    d.command('brake',false);
    cruise(18);
    until(()=>d.done);
    d.finish();
    assert.equal(d.score,95);
    assert.deepEqual(reports,[[{stepIndex:step.i,name:step.name,issues:['未观察周围'],loss:5}]]);
    assert.equal(drill('6A',step.i).d.score,100);
  }
});
