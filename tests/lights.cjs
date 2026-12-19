'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

// Run the real light controls, timer and full-exam report without audio or a browser.
function exam(actions) {
  const messages = [];
  const noop = () => {};
  const node = () => ({
    dataset: {}, lastChild: {}, classList: {toggle:noop, add:noop, remove:noop},
    querySelector:node, querySelectorAll:()=>[], addEventListener:noop, setAttribute:noop,
    append:noop, replaceChildren:noop, showModal:noop, style:{}
  });
  const buttons = ['low','high','flash','park','hazard','off'].map(action=>({...node(),dataset:{action}}));
  const elements = {keys:{querySelectorAll:()=>buttons}};
  let now = 0;
  const context = vm.createContext({
    window:{frameElement:{name:'c2-full'}, parent:{postMessage:data=>messages.push(data)}},
    document:{documentElement:node(), getElementById:id=>elements[id]??=node(),
      querySelector:node, createElement:node, addEventListener:noop},
    matchMedia:node, performance:{now:()=>now},
    setTimeout:noop, clearTimeout:noop, requestAnimationFrame:noop, cancelAnimationFrame:noop
  });
  vm.runInContext(readFileSync(join(__dirname, '../app.js'), 'utf8'), context);
  assert.equal(messages[0].action, 'ready');
  vm.runInContext('sequence=[0,12,13,7,1,2,14]; index=0; readCommand()', context);
  for (const steps of actions) {
    context.beginAnswer();
    for (const step of steps) context.operate(step);
    now += 5000;
    context.finishCommand();
  }
  elements.retryNow.onclick();
  assert.equal(messages[1].action, 'continue');
  return Array.from(messages[1].reports);
}

test('交替题接受一键和手动交替，切换到下一题后重新判断', () => {
  const rows = exam([['low'],['high'],['park','hazard'],['hazard','low'],['flash'],['high','low'],['off']]);
  assert.equal(rows.length, 7);
  assert.ok(rows.every(row => row.correct));
});

test('非交替题即使最后灯态正确也不能抹去交替操作，复盘保留最终灯态', () => {
  const rows = exam([['flash'],['flash','high'],['high','low','park','hazard'],
    ['hazard','flash'],['flash'],[],['flash','off']]);
  assert.deepEqual(rows.map(row=>row.correct), [false,false,false,false,true,false,false]);
  assert.equal(rows[1].actual, '远近光交替 → 远光灯');
  assert.equal(rows[2].actual, '远近光交替 → 示廓灯 + 双闪灯');
  assert.equal(rows[6].actual, '远近光交替 → 灯光已关闭');
});

test('交替题最后必须保持近光并关闭双闪', () => {
  const rows = exam([['low'],['high'],['park','hazard'],['hazard','low'],
    ['flash','high'],['flash','hazard'],['off']]);
  assert.deepEqual(rows.map(row=>row.correct), [true,true,true,true,false,false,true]);
});
