'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

// Run the real light controls, timer and full-exam report without audio or a browser.
function session(training, full=true, srcdoc=false) {
  const messages = [];
  const noop = () => {};
  const node = () => ({
    dataset: {}, lastChild: {}, classList: {toggle:noop, add:noop, remove:noop},
    querySelector:node, querySelectorAll:()=>[], addEventListener:noop, setAttribute:noop,
    append:noop, replaceChildren:noop, showModal:noop, style:{}
  });
  const buttons = ['low','high','flash','park','hazard','off'].map(action=>({...node(),dataset:{action}}));
  const elements = {keys:{querySelectorAll:()=>buttons}, lightCoach:{...node(),hidden:true}};
  let now = 0;
  const frameElement = srcdoc ? null : {name:full?'c2-full':'c2-light', dataset:{training}};
  const documentElement = node();
  if (srcdoc) documentElement.dataset = {training, full:String(full)};
  const context = vm.createContext({
    window:{frameElement, parent:{postMessage:data=>messages.push(data)}},
    document:{documentElement, getElementById:id=>elements[id]??=node(),
      querySelector:node, createElement:node, addEventListener:noop},
    matchMedia:node, performance:{now:()=>now},
    setTimeout:noop, clearTimeout:noop, requestAnimationFrame:noop, cancelAnimationFrame:noop
  });
  vm.runInContext(readFileSync(join(__dirname, '../app.js'), 'utf8'), context);
  assert.equal(messages[0].action, 'ready');
  vm.runInContext('sequence=[0,12,13,7,1,2,14]; index=0; readCommand()', context);
  function answer(steps) {
    if (elements.timer.hidden) context.beginAnswer();
    for (const step of steps) context.operate(step);
    now += 4999;
    context.finishCommand();
    assert.equal(elements.timer.hidden, false);
    now++;
    context.finishCommand();
    assert.equal(elements.timer.hidden, true);
  }
  return {context, elements, messages, answer};
}

function exam(actions) {
  const {answer, elements, messages} = session();
  actions.forEach(answer);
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

test('新手教学实时提示下一步，错误时讲解，连续交替题重新指导', () => {
  const {context, elements, answer} = session('learn');
  context.beginAnswer();
  assert.equal(elements.lightCoach.hidden, false);
  assert.match(elements.lightCoach.textContent, /近光灯/);
  context.operate('flash');
  assert.match(elements.lightCoach.textContent, /误用了交替/);
  assert.match(elements.tip.textContent, /无法取消/);
  answer([]);
  assert.match(elements.lightCoach.textContent, /上一题错误.*应选近光灯/);
  answer(['high']);
  context.beginAnswer();
  assert.match(elements.lightCoach.textContent, /示廓灯.*双闪灯/);
  context.operate('park');
  assert.match(elements.lightCoach.textContent, /再点「双闪灯」/);
  context.operate('hazard');
  assert.match(elements.lightCoach.textContent, /保持当前状态/);
  answer([]);
  context.beginAnswer();
  assert.match(elements.lightCoach.textContent, /关闭双闪/);
  answer(['hazard','low']);
  answer(['flash']);
  context.beginAnswer();
  assert.match(elements.lightCoach.textContent, /点一次「远近光交替」/);
});

test('缺省和日常练习仅反馈上一题对错，不提前给出答案', () => {
  for (const mode of [undefined,'practice','unknown']) {
    const {context, elements, answer} = session(mode);
    assert.match(elements.lightTraining.textContent, /日常练习/);
    context.beginAnswer();
    assert.ok(elements.lightCoach.hidden);
    answer([]);
    assert.equal(elements.lightCoach.textContent, '上一题错误 · −15 分');
    context.beginAnswer();
    assert.ok(elements.lightCoach.hidden);
    answer(['high']);
    assert.equal(elements.lightCoach.textContent, '上一题正确');
  }
});

test('全程模拟考试到道路结束前隐藏反馈和复盘，三种模式判分相同', () => {
  const actions = [[],['high'],['park','hazard'],['hazard','low'],['flash'],[],['off']];
  const reference = JSON.stringify(exam(actions));
  for (const mode of ['learn','practice','exam']) {
    const {elements, messages, answer} = session(mode);
    for (const steps of actions) {
      answer(steps);
      if (mode === 'exam') {
        assert.ok(elements.lightCoach.hidden && elements.lightFoot.hidden);
        assert.ok(elements.showBank.hidden && elements.showHelp.hidden);
      }
    }
    if (mode === 'exam') {
      assert.ok(elements.showReview.hidden);
      assert.equal(elements.conclusion.textContent, '灯光考试已完成');
      assert.doesNotMatch(elements.summary.textContent, /通过|答对|错误|正确/);
      assert.ok(!elements.answers?.innerHTML);
      assert.equal(elements.retry.textContent, '继续道路考试');
    }
    assert.equal(messages.length, 1);
    elements.retry.onclick();
    assert.equal(messages[1].action, 'continue');
    assert.equal(JSON.stringify(messages[1].reports), reference);
  }
});

test('单独模拟灯光在最后一题结束后给出复盘', () => {
  const {elements, messages, answer} = session('exam',false);
  for (let i=0; i<6; i++) {
    answer([]);
    assert.ok(elements.lightCoach.hidden && elements.showBank.hidden);
    assert.ok(!elements.answers?.innerHTML);
  }
  answer([]);
  assert.equal(elements.showReview.hidden, false);
  assert.match(elements.conclusion.textContent, /未通过/);
  assert.match(elements.answers.innerHTML, /参考答案/);
  assert.equal(messages.length, 1);
});

test('离线内嵌页面也能读取全程考试模式，考前禁用试灯和提示入口', () => {
  const {context, elements} = session('exam',true,true);
  context.setPhase('home');
  context.operate('high');
  assert.equal(elements.lampStatus.textContent, '灯光已关闭');
  assert.ok(elements.keys.querySelectorAll().every(button=>button.disabled));
  assert.ok(elements.showHelp.hidden && elements.showBank.hidden && elements.showReview.hidden);
});
