'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
global.window = global;
require('../drive/chengdong.js');
require('../drive/flow.js');
require('../drive/sim.js');

const events = {speak(){}, notice(){}, finish(){}};
function advanceUntil(d, condition) {
  for (let frame = 0; frame < 60 * 60; frame++) {
    if (condition()) return;
    d.update(1 / 60);
  }
  assert.fail(`${d.route} ${d.step.name} stalled at ${d.s} m`);
}

test('转弯和掉头按仪表整数判分，显示合规时保持巡航', () => {
  for (const route of ['6A', '6B']) {
    for (const [part, limit] of [['pass', 15], ['cross', 25]]) {
      for (const fraction of [0.255, 0.499, 0.5]) {
        const d = new DriveSession(part, events, route, new TrafficFlow(() => 0.5));
        const speed = limit + fraction;
        const shown = Math.round(speed);
        d.speed = speed;
        d.command('cruise');
        assert.equal(d.displaySpeed, shown);
        assert.equal(d.cruiseSetting, shown);
        d.command('leftLight');
        if (d.isUTurn) {
          // 单独验证仪表与限速判分，排除在掉头口等待让行的影响。
          advanceUntil(d, () => d.distance <= 12);
          d.flow.cars.length = 0;
        } else {
          advanceUntil(d, () => d.t >= 3.1);
        }
        d.command('look');
        d.command('left');
        assert.ok(d.ready);
        // 掉头驶过整个弯道。左转只到判分点，避免触发红灯辅助制动。
        const checkpoint = part === 'pass' ? d.step.until + 1 : d.step.goal - 7;
        advanceUntil(d, () => d.s >= checkpoint);
        assert.equal(d.score, shown > limit ? 90 : 100, `${route} ${part} ${speed}`);
        if (shown <= limit) assert.equal(d.cruiseSetting, shown);
      }
    }
  }
});

test('掉头越过 5 米判定线时，帧间位移不会误扣已确认的临界安全间隙', () => {
  for (const hz of [20, 30, 60, 120]) {
    const d = new DriveSession('pass', events, '6B', new TrafficFlow(() => 0.5));
    d.speed = 15;
    d.command('cruise');
    d.command('leftLight');
    advanceUntil(d, () => d.t >= 3.1);
    d.s = d.u - 12;
    // 到达判定线还需 1.68 秒。此时来车预计距掉头口 65.01 米，
    // 比 10 m/s × 6 秒 + 5 米的模拟阈值多 1 厘米。
    const car = {id:0, kind:'oncoming', lane:1.8, s:d.u + 65.01 + 10 * 1.68, v:10, desired:10};
    d.flow.cars = [car];
    d.command('look');
    d.command('left');
    assert.ok(d.ready);
    for (let frame = 0; frame < 2 * hz; frame++) d.update(1 / hz);
    assert.ok(d.committed, `${hz} Hz 应已通过判定线`);
    assert.equal(d.score, 100);
  }
});

test('打灯满 3 秒可转向，提前一帧仍提示剩余时间并扣分', () => {
  for (const hz of [20, 30, 60, 120]) {
    for (const early of [true, false]) {
      const d = new DriveSession('cross', events, '6A');
      d.command('leftLight');
      d.command('look');
      for (let i = 0; i < 3 * hz - Number(early); i++) d.update(1 / hz);
      if (early) assert.match(d.hint(), /0\.1 秒/);
      else assert.doesNotMatch(d.hint(), /还需/);
      d.command('left');
      assert.equal(d.score, early ? 95 : 100, `${hz} Hz, t=${d.t}`);
    }
  }
});

test('靠边前须在最后一次打右灯后观察，停稳后先拉手刹再挂 P 挡', () => {
  const scenarios = [
    [['rightLight', 'look'], true, 100],
    [['look', 'rightLight'], true, 95],
    [['leftLight', 'look', 'rightLight'], true, 95],
    [['rightLight', 'look', 'rightLight', 'rightLight'], true, 95],
    [['look', 'rightLight', 'look'], true, 100],
    [['rightLight', 'look'], false, 95],
    [['look', 'rightLight'], false, 90],
  ];
  for (const route of ['6A', '6B', 'generic']) {
    for (const [actions, handFirst, score] of scenarios) {
      const d = new DriveSession('park', events, route);
      d.command('cruise');
      for (const action of actions) d.command(action);
      advanceUntil(d, () => d.s >= d.stop - 25);
      d.command('right');
      advanceUntil(d, () => d.s >= d.stop);
      d.command('brake');
      advanceUntil(d, () => d.speed === 0);
      d.command('brake', false);
      d.command(handFirst ? 'hand' : 'gear');
      assert.equal(d.done, false);
      d.command(handFirst ? 'gear' : 'hand');
      assert.equal(d.done, true);
      assert.equal(d.score, score, `${route} ${actions} handFirst=${handFirst}`);
    }
  }
});
