'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../drive/chengdong.js');
require('../drive/flow.js');
require('../drive/sim.js');

// Follow 6B from the start of the overtaking exercise. Delay both lane
// changes in the last case until the simulator brakes for us.
for (const [speed, late] of [[5], [23], [30], [40], [55], [5, true]]) {
  test(`6B 超车与返道避开路口及实线 · ${speed} km/h${late ? ' · 最晚并线' : ''}`, () => {
    const d = new DriveSession('pass', {speak(){}, notice(){}, finish(){}}, '6B', new TrafficFlow(() => 0.5));
    const [junction, halfWidth] = Chengdong.bankJunction;
    const clearance = halfWidth + Chengdong.solidLength;
    const bankPosition = () => -d.track.pose(d.s, d.lane).z;
    function until(condition) {
      const deadline = d.t + 500;
      while (!condition()) {
        assert(!d.done && d.t < deadline, '项目未按预期推进，当前为' + d.step.name);
        d.update(1 / 30);
      }
    }
    function cruise(target) {
      if (d.cruiseSetting === null) d.command('cruise');
      assert.notEqual(d.cruiseSetting, null);
      const delta = target - d.cruiseSetting;
      for (let i = 0; i < Math.abs(delta); i++) d.command(delta > 0 ? 'cruiseUp' : 'cruiseDown');
    }
    function steer(dir, delay = false) {
      d.command(dir + 'Light');
      if (d.isUTurn) until(() => d.distance <= 12);
      d.command('look');
      const blocked = () => d.flow.read(d).blocked;
      if (delay) {
        until(() => d.speed === 0);
      } else {
        until(() => !d.signalRemaining || blocked());
        if (blocked()) {
          d.command('brake');
          until(() => d.speed === 0);
          d.command('brake', false);
        }
      }
      // A car may pass us while the indicator is on. Observe the gap again.
      until(() => !d.signalRemaining && !blocked());
      d.command('look');
      d.command(dir);
      assert(d.ready, d.hint());
      if (d.speed === 0) {
        d.command('gas');
        d.command('gas', false);
        cruise(d.isUTurn ? 15 : speed);
      }
      until(() => !d.move);
    }

    cruise(15);
    steer('left');
    until(() => d.step.type === 'meet');
    d.command('look');
    cruise(speed);
    until(() => d.step.type === 'pass');
    assert.equal(d.flow.read(d).car?.lane, 1.8, '超车前应能观察到左侧车道来车');
    steer('left', late);
    assert(bankPosition() > junction + clearance, '左并线应在进入实线前完成');
    until(() => d.step.returning);
    assert(bankPosition() < junction - clearance, '完全驶出实线后再播报返道');
    assert(d.s - d.carS >= 22);
    const {car} = d.flow.read(d);
    assert.ok(car && (car.kind === 'slow' || car.lane === 5.4), '返道前应能观察到被超车辆或右侧邻车');
    const next = d.course[d.step.i + 1];
    steer('right', late);
    assert.equal(d.lane, 5.4);
    assert(d.s < next.start, '返道完成前不能进入下个变道项目');
    if (!late && speed <= 40) assert.equal(d.score, 100);
    const assists = d.records.flatMap(row => row.issues).filter(issue => issue.includes('辅助制动'));
    assert.equal(assists.length, late ? 2 : 0);
  });
}
