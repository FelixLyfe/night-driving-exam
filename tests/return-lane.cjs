'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../drive/chengdong.js');
require('../drive/sim.js');

// Follow 6B from the start of the overtaking exercise. Delay both lane
// changes in the last case until the simulator brakes for us.
for (const [speed, late] of [[5], [23], [30], [40], [55], [5, true]]) {
  test(`6B 超车与返道避开路口及实线 · ${speed} km/h${late ? ' · 最晚并线' : ''}`, () => {
    const d = new DriveSession('pass', {speak(){}, notice(){}, finish(){}}, '6B');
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
      d.command('look');
      until(() => delay ? d.speed === 0 : d.t - d.since >= 3.05);
      d.command(dir);
      if (delay) {
        d.command('gas');
        d.command('gas', false);
        cruise(speed);
      }
      assert(d.ready);
      until(() => !d.move);
    }

    cruise(15);
    steer('left');
    until(() => d.step.type === 'meet');
    d.command('look');
    cruise(speed);
    until(() => d.step.type === 'pass');
    steer('left', late);
    assert(bankPosition() > junction + clearance, '左并线应在进入实线前完成');
    until(() => d.step.returning);
    assert(bankPosition() < junction - clearance, '完全驶出实线后再播报返道');
    assert(d.s - d.carS >= 22);
    const next = d.course[d.step.i + 1];
    steer('right', late);
    assert.equal(d.lane, 5.4);
    assert(d.s < next.start, '返道完成前不能进入下个变道项目');
    if (!late && speed <= 40) assert.equal(d.score, 100);
    if (!late) assert.equal(d.record.issues.some(issue => issue.includes('辅助制动')), false);
  });
}
