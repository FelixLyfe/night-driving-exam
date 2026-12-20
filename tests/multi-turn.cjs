'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
require('../drive/chengdong.js');
require('../drive/routes.js');
require('../drive/flow.js');
require('../drive/sim.js');

const events={speak(){},notice(){},finish(){}};
function session(route,step){
  return new DriveSession('all',events,route,new TrafficFlow(()=>.5),{focus:step?.i,training:'learn'});
}
function until(d,check){
  for(let i=0;i<90*30&&!check()&&!d.done;i++)d.update(1/30);
  assert.ok(check(),d.route+' '+d.step.name+' '+d.s+' '+d.hint());
}
function cruise(d,target){
  if(!d.speed){d.command('gas');d.command('gas',false);}
  d.command('cruise');
  const delta=target-d.cruiseSetting;
  for(let i=0;i<Math.abs(delta);i++)d.command(delta>0?'cruiseUp':'cruiseDown');
}

test('二号线两个掉头口各自生成车流，原路来车保留位置并自然驶离',()=>{
  const d=session('2'),flow=d.flow;
  const turns=d.course.filter(step=>step.uturn);
  assert.equal(turns.length,2);
  d.s=turns[0].start;
  d.enter(turns[0].i);
  const first=flow.cars.find(c=>c.kind==='oncoming');
  assert.equal(first.u,turns[0].goal);
  assert.equal(first.back,turns[0].until);
  const previous=flow.position(d,first);
  // Switch prompts without advancing the cars to isolate the reference frame.
  d.s=turns[1].start;
  d.enter(turns[1].i);
  const second=flow.cars.find(c=>c.u===turns[1].goal);
  assert.ok(second&&second.id!==first.id);
  assert.equal(flow.position(d,first),previous);
  assert.equal(flow.read(d).car,second);
  assert.ok(!flow.sharesRoad(d,first));
  flow.update(d,1/30);
  assert.ok(!flow.cars.includes(first));
});

test('二号线第一处掉头前等待较久，来车绕开排队慢车，不连续占用外侧车道',()=>{
  const first=Chengdong.tracks['2'].steps.find(s=>s.uturn);
  const d=session('2',first);
  d.command('brake');
  until(d,()=>d.t>=60);
  const queue=d.flow.cars.filter(c=>c.u===first.goal);
  assert.equal(queue.filter(c=>c.lane===5.4).length,1);
  assert.ok(queue.some(c=>c.lane===1.8));
  assert.equal(d.score,100);
});

test('转弯后上一条路的车辆仍可见，但不触发本车跟车制动',()=>{
  const d=session('2'),flow=d.flow;
  const opening=d.course.find(s=>s.uturn);
  d.s=opening.start;
  d.enter(opening.i);
  const old=flow.cars.find(c=>c.kind==='oncoming');
  assert.equal(old.roadEnd,d.track.roadEnd(old.back+.1));
  // Align the two odometers, not the streets, just beyond the intersection.
  d.s=old.roadEnd+1;
  d.lane=old.lane;
  d.speed=25;
  old.s=old.u+old.back-d.s-2;
  old.v=0;
  flow.update(d,1/30);
  assert.ok(flow.cars.includes(old));
  assert.equal(d.speed,25);
  assert.equal(d.score,100);
  assert.ok(!flow.closingIn);
  d.s+=120;
  flow.update(d,1/30);
  assert.ok(!flow.cars.includes(old));
});

for(const route of ['2','3','3B']){
  test(route+' 号线掉头专项各自判断来车，安全通过后回到外侧车道',()=>{
    const steps=Chengdong.tracks[route].steps.filter(s=>s.uturn);
    assert.ok(steps.length);
    for(const step of steps){
      const d=session(route,step);
      assert.ok(d.isUTurn);
      assert.equal(d.u,step.goal);
      assert.equal(d.back,step.until);
      assert.equal(d.lane,1.8);
      assert.equal(d.suggestedSpeed,15);
      // An approaching vehicle that has crossed the opening is now on
      // the driver's return road. Its rendered and scored poses must agree.
      const car={...d.flow.cars.find(c=>c.u===d.u),s:d.u-35};
      const actual=d.track.trafficPose(car);
      const expected=d.track.pose(d.flow.position(d,car),car.lane);
      assert.ok(Math.hypot(actual.x-expected.x,actual.z-expected.z)<.001);
      assert.ok(Math.cos(actual.a-expected.a)>.9999);
      d.command('leftLight');
      cruise(d,13);
      until(d,()=>d.distance<=12);
      d.command('brake');
      until(d,()=>!d.speed);
      d.command('brake',false);
      until(d,()=>d.flow.read(d).blocked);
      d.command('look');
      assert.ok(!d.observed);
      until(d,()=>!d.flow.read(d).blocked&&d.flow.read(d).gap>125);
      d.command('look');
      d.command('left');
      assert.ok(d.ready);
      cruise(d,13);
      until(d,()=>d.done);
      assert.ok(d.s>=d.back);
      assert.equal(d.lane,5.4);
      assert.equal(d.score,100);
      assert.deepEqual(d.records.map(r=>r.stepIndex),[step.i]);
      assert.equal(session(route,d.course[step.i+1]).lane,d.lane);
    }
  });

  test(route+' 号线普通转弯出弯车道和下一题的专项起始车道一致',()=>{
    const turns=Chengdong.tracks[route].steps.filter(s=>s.type==='turn'&&!s.uturn);
    assert.ok(turns.length);
    for(const step of turns){
      const d=session(route,step);
      const side=step.dir<0?'left':'right';
      assert.ok(!d.isUTurn);
      d.command(side+'Light');
      d.command('look');
      cruise(d,16);
      until(d,()=>d.t>=3.1);
      d.command(side);
      until(d,()=>d.done);
      assert.ok(d.s>=step.until);
      assert.equal(d.lane,step.exitLane);
      assert.equal(session(route,d.course[step.i+1]).lane,d.lane);
      assert.equal(d.score,100);
    }
  });
}

test('无人横道提示观察、减速，无需停车，漏点刹仍扣分',()=>{
  let count=0;
  for(const route of ['2','3','3B']){
    for(const step of Chengdong.tracks[route].steps.filter(s=>s.type==='cross'&&!s.signal&&!s.walker)){
      count++;
      for(const brake of [true,false]){
        const d=session(route,step);
        d.command('look');
        cruise(d,22);
        until(d,()=>d.s>=(step.checkAt??step.goal)-30);
        assert.ok(d.suggestedSpeed>0);
        assert.equal(d.guidance().action,'brake');
        assert.doesNotMatch(d.hint(),/停车|行人/);
        if(brake){d.command('brake');d.command('brake',false);}
        until(d,()=>d.done);
        assert.equal(d.score,brake?100:95);
      }
    }
  }
  assert.ok(count);
});

test('二号线双向第二个菱形先检查点刹和观察，行人让行仍在实际横道检查',()=>{
  const steps=Chengdong.tracks['2'].steps.filter(s=>s.diamond);
  assert.deepEqual(steps.map(s=>s.walker),[true,false]);
  for(const step of steps){
    const d=session('2',step);
    d.s=step.checkAt-1;
    d.update(1/30);
    assert.equal(d.checked,false);
    until(d,()=>d.checked);
    assert.ok(d.s>=step.checkAt&&d.s<step.checkAt+1);
    assert.equal(d.score,90);
    assert.deepEqual(d.record.issues,['未观察周围','未按提示减速']);
    d.command('look');
    d.command('brake');d.command('brake',false);
    assert.equal(d.score,90);
    if(step.walker){
      cruise(d,26);
      until(d,()=>d.held);
      assert.equal(d.s,step.goal-8);
      assert.equal(d.cruiseSetting,null);
      assert.match(d.record.issues.at(-1),/未停车让行/);
    }
  }
});

for(const route of ['2','3','3B','6A','6B']){
  test(route+' 自主变道不播方向口令，错过时制动并保留对应错因',()=>{
    const track=Chengdong.tracks[route];
    const step=track.steps.find(s=>s.autonomous);
    assert.equal(step.type,'lane');
    assert.equal(step.dir,route==='2'?-1:1);
    assert.equal(step.clip,null);
    assert.ok(step.cue);
    if(track.roads){
      const road=track.segment(step.start),marks=track.landmarks;
      assert.equal(step.marker,road.at(marks.market??(route==='3'?marks.red:marks.gap)));
      assert.ok(step.marker>step.start&&step.marker<step.goal);
    }
    const d=new DriveSession('all',events,route,new TrafficFlow(()=>.25),{training:'exam',focus:step.i});
    assert.equal(d.hint(),'');
    assert.equal(d.lane,step.dir<0?5.4:1.8);
    d.command('gas');
    until(d,()=>d.held);
    assert.ok(d.record.issues.includes('未及时自主变道，已辅助制动'));
    assert.equal(d.s,step.goal-3);
    assert.equal(d.speed,0);
    assert.equal(d.done,false);
  });
}

test('掉头停车后重新起步预留加速时间，匀速驶近时按实际速度判断',()=>{
  for(const key of ['2','3','3B','6A','6B']){
    for(const step of Chengdong.tracks[key].steps.filter(s=>s.uturn)){
      const d=session(key,step);
      d.s=d.u-9.5;
      const car={kind:'oncoming',lane:1.8,u:d.u,back:d.back,s:d.u+89.7,v:10,desired:10};
      d.flow.cars=[car];
      d.speed=0;
      assert.equal(d.flow.read(d).blocked,true);
      d.speed=12;
      assert.equal(d.flow.read(d).blocked,false);
      d.speed=0;
      car.s=d.u+120;
      assert.equal(d.flow.read(d).blocked,false);
    }
  }
});
