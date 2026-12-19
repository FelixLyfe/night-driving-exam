'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../drive/chengdong.js');
require('../drive/flow.js');
require('../drive/sim.js');

const events = {speak(){}, notice(){}, finish(){}};
function exercise(route, kind) {
  const d = new DriveSession('all', events, route, new TrafficFlow(()=>.5));
  const step = d.course.find(s => kind==='uturn' ? s.goal===d.u :
    kind==='return' ? s.name==='返回原车道' : s.type===kind);
  d.s = step.start;
  d.lane = step.dir===1||kind==='uturn'?1.8:5.4;
  d.speed = 0;
  d.gear = 'D';
  d.hand = false;
  d.held = true;
  d.enter(step.i);
  d.command(step.dir===1?'rightLight':'leftLight');
  return d;
}
function advance(d,seconds){
  for(let i=0;i<Math.round(seconds*60);i++)d.update(1/60);
}

for(const route of ['6A','6B','generic']){
  for(const kind of ['lane','pass']){
    test(route+' '+kind+' 拒绝强行并线，等邻车通过后可重新观察并线',()=>{
      const d = exercise(route,kind);
      const car = d.flow.cars.find(c=>c.kind==='adjacent');
      assert(car.s<d.s);
      advance(d,3);
      assert(d.flow.read(d).blocked);
      d.command('look');
      d.command('left');
      assert.equal(d.ready,false);
      assert.equal(d.move,null);
      assert.equal(d.score,90);
      d.command('left');
      assert.equal(d.score,90);
      advance(d,2);
      assert(car.s>d.s);
      assert(!d.flow.read(d).blocked);
      assert(!d.observed);
      d.command('look');
      d.command('left');
      assert(d.ready&&d.move.to===1.8);
      d.command('gas');
      advance(d,7);
      assert(Math.abs(d.lane-1.8)<1e-6);
      assert.equal(d.score,90);
    });
  }
  test(route+' 靠近掉头口重新观察，来车通过前不放行',()=>{
    const d = exercise(route,'uturn');
    d.command('look');
    d.command('left');
    assert(!d.ready);
    assert.equal(d.score,100);
    d.s = d.u-12;
    advance(d,3);
    const {car,blocked}=d.flow.read(d);
    assert(car&&blocked&&car.s>d.u);
    d.command('look');
    d.command('left');
    assert(!d.ready);
    assert.equal(d.score,90);
    advance(d,5);
    assert(car.s<d.u);
    assert(!d.flow.read(d).blocked);
    d.command('look');
    d.command('left');
    assert(d.ready);
    // A driver who waits too long cannot use the previous opening.
    advance(d,12);
    assert(!d.ready&&!d.observed);
    assert.equal(d.score,90);
  });
  test(route+' 被超车辆重新追近时不能强行返道',()=>{
    const d = exercise(route,'return');
    d.carS = d.s-23;
    advance(d,3);
    assert(d.flow.read(d).blocked);
    d.command('look');
    d.command('right');
    assert(!d.ready);
    assert.equal(d.score,90);
    d.command('gas');
    advance(d,6);
    assert(!d.flow.read(d).blocked);
    d.command('look');
    d.command('right');
    assert(d.ready);
  });
}

test('相同距离但接近速度不同，观察有效性随车流和时间变化',()=>{
  const d = exercise('6B','lane');
  const car = d.flow.cars[0];
  car.s = d.s-30;
  d.speed = 27;
  car.v = 9;
  d.command('look');
  assert(d.observed);
  car.v = 15;
  assert(d.flow.read(d).blocked);
  advance(d,.1);
  assert(!d.observed);
  advance(d,10);
  d.command('look');
  assert(d.observed);
  advance(d,5.1);
  d.command('left');
  assert(!d.ready);
  assert.equal(d.score,95);
});

test('并线后主动追近前车会辅助制动并解除巡航',()=>{
  const d = exercise('6B','lane');
  d.speed=23;
  d.held=false;
  d.command('cruise');
  advance(d,9);
  d.command('look');
  d.command('left');
  assert(d.ready);
  for(let i=0;i<32;i++)d.command('cruiseUp');
  advance(d,23);
  assert(d.held&&d.speed===0&&d.cruiseSpeed===null);
  assert(d.record.issues.some(reason=>reason.includes('跟车过近')));
});

test('在掉头弯内停留时对向车排队，恢复行驶后重新跟车',()=>{
  const d = exercise('6A','uturn');
  d.s=d.u+3;
  d.ready=d.committed=true;
  for(let i=0;i<120*30;i++){
    d.update(1/30);
    const queue=d.flow.cars.filter(c=>c.s>d.u);
    for(let j=1;j<queue.length;j++)assert(queue[j].s-queue[j-1].s>6);
  }
  const lead=d.flow.cars.find(c=>c.s>d.u);
  assert(lead&&lead.v<.1);
  d.command('gas');
  advance(d,8);
  assert(d.s>d.back&&lead.v>0);
});
