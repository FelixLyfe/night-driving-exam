'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
global.window = global;
require('../drive/chengdong.js');
require('../drive/flow.js');
require('../drive/sim.js');

const routes = ['6A', '6B', 'generic'];
const rates = [20, 30, 60, 120];
const events = {speak(){}, notice(){}, finish(){}};
function drill(route, match) {
  const focus = DriveSession.stepsFor(route).findIndex(match);
  assert.ok(focus >= 0);
  return new DriveSession('all', events, route, new TrafficFlow(() => .5), {training:'learn', focus});
}
function tap(d, control) {
  d.command(control);
  d.command(control, false);
}
function until(d, check, hz = 30) {
  for (let n = 0; n < hz * 180 && !d.done && !check(); n++) d.update(1 / hz);
  assert.ok(check(), d.route + ' ' + d.step.name + ' ' + d.s);
}

test('普通转弯在确认方向时检查观察，进入最后 8 米仍能先观察再确认', () => {
  for (const route of routes) {
    for (const dir of [-1, 1]) {
      for (const observe of [true, false]) {
        const d = drill(route, step => step.name === (dir < 0 ? '路口左转' : '路口右转'));
        const key = dir === -1 ? 'left' : 'right';
        d.command(key + 'Light');
        d.command('cruise');
        until(d, () => d.distance <= 7);
        assert.equal(d.guidance().action, 'look');
        assert.equal(d.score, 100);
        if (observe) d.command('look');
        d.command(key);
        assert.ok(d.ready);
        assert.equal(d.score, observe ? 100 : 95);
      }
    }
  }
});

test('未观察且未确认转弯就越过决策线，仍记录两项错误', () => {
  const d = drill('generic', step => step.type === 'turn');
  d.command('leftLight');
  d.command('cruise');
  until(d, () => d.speed === 0);
  assert.equal(d.score, 75);
  assert.deepEqual(d.record.issues, ['打灯后未观察周围', '未及时确认转向，已辅助制动']);
});

test('滑行至静止的停车专项，教学按制动、手刹、P 挡的顺序引导至结束', () => {
  for (const route of routes) {
    const d = drill(route, step => step.type === 'park');
    d.command('rightLight');
    d.command('look');
    d.command('cruise');
    until(d, () => d.s >= d.stop - 25);
    d.command('right');
    until(d, () => d.s >= d.stop);
    for (let i = 0; i < 22; i++) tap(d, 'brake');
    assert.equal(d.speed, 1);
    until(d, () => d.speed === 0);
    assert.equal(d.held, false);
    for (const action of ['brake', 'hand', 'gear']) {
      assert.equal(d.guidance().action, action);
      tap(d, action);
    }
    assert.ok(d.done);
    assert.equal(d.score, 100);
  }
});

test('停车过久后被超车辆重新接近，教学引导继续前行，间距恢复后可重新观察返道', () => {
  for (const route of routes) {
    const d = drill(route, step => step.name === '返回原车道');
    d.command('rightLight');
    d.command('brake');
    until(d, () => d.speed === 0 && d.flow.read(d).blocked);
    d.command('brake', false);
    d.command('look');
    assert.equal(d.guidance().action, 'gas');
    d.command('gas');
    until(d, () => !d.flow.read(d).blocked);
    d.command('gas', false);
    assert.equal(d.guidance().action, 'look');
    d.command('look');
    d.command('right');
    assert.ok(d.ready);
    assert.equal(d.score, 100);
  }
});

test('持续超速超过 1.1 秒才扣分，帧率不影响临界判分', () => {
  for (const hz of rates) {
    const d = drill('generic', step => step.type === 'straight');
    for (let i = 0; i < 18; i++) tap(d, 'gas');
    d.command('cruise');
    for (let i = 0; i < Math.round(1.1 * hz); i++) d.update(1 / hz);
    assert.equal(d.score, 100, hz + ' Hz');
    d.update(1 / hz);
    assert.equal(d.score, 90, hz + ' Hz');
  }
});

test('观察满 5 秒时提示与操作资格同时失效，重新观察后允许并线', () => {
  for (const hz of rates) {
    const d = drill('generic', step => step.type === 'lane');
    d.command('leftLight');
    d.command('brake');
    for (let i = 0; i < 7 * hz; i++) d.update(1 / hz);
    d.command('brake', false);
    d.command('look');
    for (let i = 0; i < 5 * hz - 1; i++) d.update(1 / hz);
    assert.ok(d.observed && d.watchingTraffic);
    d.update(1 / hz);
    assert.ok(!d.observed && !d.watchingTraffic, hz + ' Hz');
    d.command('left');
    assert.equal(d.ready, false);
    assert.equal(d.score, 95);
    d.command('look');
    d.command('left');
    assert.ok(d.ready);
  }
});

test('各帧率下通用路线 18 秒、六号线 15 秒的红灯准时转绿', () => {
  for (const route of routes) {
    for (const hz of rates) {
      const d = drill(route, step => step.type === 'light' || step.signal);
      until(d, () => d.timeAtLight !== null, hz);
      d.command('brake');
      const duration = route === 'generic' ? 18 : 15;
      for (let i = 0; i < duration * hz - 1; i++) d.update(1 / hz);
      assert.equal(d.light, 'red');
      d.update(1 / hz);
      assert.equal(d.light, 'green', route + ' ' + hz + ' Hz');
    }
  }
});
