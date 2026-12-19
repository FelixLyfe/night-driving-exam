'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

// Keep actual prompt transitions and use a controllable clock, without audio output.
function session({voice = false, fetch} = {}) {
  const elements = {}, events = {}, timers = new Map();
  const noop = () => {};
  const node = () => ({
    dataset:{}, style:{}, classList:{toggle:noop, add:noop, remove:noop},
    querySelector:node, querySelectorAll:()=>[], addEventListener:noop,
    setAttribute:noop, replaceChildren:noop,
    showModal(){ this.open = true; }, close(){ this.open = false; }
  });
  elements.keys = {querySelectorAll:()=>['low','high','flash','park','hazard','off']
    .map(action=>({...node(),dataset:{action}}))};
  const listen = (type,fn) => { events[type] = fn; };
  const window = {addEventListener:listen};
  window.parent = window;
  if (voice) window.AudioContext = class { state = 'running'; };
  let now = 0;
  const context = vm.createContext({
    window, fetch, AbortController, matchMedia:node, localStorage:{getItem:()=>voice?'on':'off'},
    document:{documentElement:node(), getElementById:id=>elements[id]??=node(),
      querySelector:node, createElement:node, addEventListener:listen},
    performance:{now:()=>now},
    setTimeout(fn,ms){ timers.set(fn,ms); return fn; }, clearTimeout:fn=>timers.delete(fn),
    requestAnimationFrame:noop, cancelAnimationFrame:noop
  });
  vm.runInContext(readFileSync(join(__dirname,'../app.js'),'utf8'),context);
  function next(ms) {
    assert.equal(timers.size,1);
    const [[fn, delay]] = timers;
    assert.equal(delay, ms);
    timers.delete(fn);
    now += delay;
    fn();
  }
  return {context, elements, events, timers, next, advance:ms=>(now+=ms)};
}

test('失焦和切换应用只暂停一次，恢复后保留操作和剩余时间', () => {
  const {context, elements, events, timers, next, advance} = session();
  events.blur();
  assert.ok(!elements.panel.open);
  context.startExam();
  next(1100);
  next(300);
  context.operate('low');
  advance(2300);
  events.blur();
  assert.equal(elements.panel.open,true);
  context.document.hidden = true;
  events.visibilitychange();
  events.pagehide();
  assert.equal(timers.size,0);
  advance(60000);
  context.document.hidden = false;
  elements.resume.onclick();
  next(1100);
  next(300);
  assert.equal(elements.seconds.textContent,'2.7');
  assert.equal(elements.lampStatus.textContent,'近光灯');
  next(2700);
  assert.equal(elements.lightCoach.textContent,'上一题正确');
});

test('剩余时间短于恢复首帧时按时判题，下一题仍可进入答题', () => {
  const {context, elements, next, advance} = session();
  context.startExam();
  next(1100);
  next(300);
  advance(4999.9);
  context.pauseExam();
  context.resumeExam();
  next(1100);
  context.performance.now = () => advance(.2);
  next(300);
  assert.equal(elements.progress.textContent,'场景 1 / 5');
  next(1100);
  next(300);
  assert.equal(elements.timer.hidden,false);
  assert.equal(elements.seconds.textContent,'5.0');
});

test('语音超时后停止旧请求，恢复时重新加载，旧请求的失败不会清空新缓存', async () => {
  const requests = [];
  const {context, elements, next} = session({voice:true, fetch:(url,{signal})=>new Promise((_,reject)=>{
    if (url === 'audio/15.mp3') requests.push({signal,reject});
  })});
  context.startExam();
  next(3100);
  assert.match(elements.signalText.textContent,/请看文字/);
  assert.equal(requests[0].signal.aborted,true);
  context.pauseExam();
  context.resumeExam();
  assert.equal(requests.length,2);
  requests[0].reject(new Error('timeout'));
  await new Promise(resolve=>setImmediate(resolve));
  context.clip(15);
  assert.equal(requests.length,2);
  assert.equal(elements.signalText.textContent,'准备播报');
});
