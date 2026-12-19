'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
global.window = global;
require('../drive/chengdong.js');
require('../drive/flow.js');
require('../drive/sim.js');

const modes = ['learn', 'practice', 'exam'];
function session(training, part='all', examCruise=false) {
  const notices = [], prompts = [], results = [];
  const events = {
    speak:clip => prompts.push(clip),
    notice:text => notices.push(text),
    finish:drive => results.push({score:drive.score, records:drive.records})
  };
  const options = {training, examCruise};
  const drive = new DriveSession(part, events, '6A', new TrafficFlow(()=>.5), options);
  return {drive, notices, prompts, results};
}

test('三种模式保留同样的口令、判分和错误记录，按模式区分现场反馈', () => {
  const runs = modes.map(training => {
    const run = session(training);
    const d = run.drive;
    d.command('gear'); // 未踩刹车的换挡提示也不能在考试中给出解法。
    assert.equal(d.gear, 'P');
    assert.equal(run.notices.length, training==='exam'?0:1);
    run.notices.length = 0;
    d.command('brake');
    d.command('brake', false);
    for (const action of ['gear','hand','leftLight','look','gas']) d.command(action);
    assert.equal(d.score, 95);
    assert.deepEqual(d.record.issues, ['打灯不足 3 秒']);
    return run;
  });
  const [learn, practice, exam] = runs;
  for (const run of runs) {
    assert.deepEqual(run.prompts, [1]);
    assert.deepEqual(run.drive.records, learn.drive.records);
  }
  assert.match(practice.notices[0], /[−-]5\s*分/);
  assert.match(learn.notices[0], /3\s*秒/);
  assert.ok(learn.notices[0].length > practice.notices[0].length);
  assert.deepEqual(exam.notices, []);
});

test('教学逐步引导、日常提示精简，考试不提供操作提示和建议车速', () => {
  const [learn, practice, exam] = modes.map(mode => session(mode).drive);
  assert.equal(session().drive.hint(), practice.hint());
  assert.match(learn.hint(), /刹车|制动/);
  assert.ok(practice.hint().length > 0 && practice.hint().length < learn.hint().length);
  assert.equal(exam.hint(), '');
  for (const action of ['brake','gear','hand','leftLight','look']) {
    assert.equal(learn.guidance().action, action);
    assert.equal(practice.guidance().action, null);
    assert.deepEqual(exam.guidance(), {text:'',action:null});
    for (const d of [learn,practice,exam]) {
      d.command(action);
      d.command(action,false);
    }
  }
  for (const mode of modes) {
    const turn = session(mode,'cross').drive;
    assert.equal(turn.suggestedSpeed, mode==='exam'?null:25);
    assert.equal(session(mode,'pass').drive.suggestedSpeed, mode==='exam'?null:15);
    const school = turn.course.find(step => step.type==='slow');
    turn.s = school.start;
    turn.enter(school.i);
    assert.equal(turn.suggestedSpeed, mode==='exam'?null:30);
    if (mode==='exam') assert.equal(turn.hint(), '');
  }
});

test('考试隐藏倒计时，转向灯仍须亮满 3 秒，重开后重新计时', () => {
  for (const mode of modes) {
    const d = session(mode,'cross').drive;
    assert.equal(d.signalCountdown, null);
    d.command('leftLight');
    d.command('look');
    for (let i=0;i<90;i++) d.update(1/60);
    assert.equal(d.signalRemaining, 1.5);
    assert.equal(d.signalCountdown, mode==='exam'?null:1.5);
    d.command('leftLight');
    assert.equal(d.signalCountdown, null);
    d.command('leftLight');
    d.command('look');
    assert.equal(d.signalCountdown, mode==='exam'?null:3);
    for (let i=0;i<180;i++) d.update(1/60);
    assert.equal(d.signalCountdown, null);
    d.command('left');
    assert.equal(d.score, 100);
  }
});

test('考试默认禁用巡航命令，允许后支持调速和刹车解除，练习始终可用', () => {
  for (const [mode, enabled] of [['learn',false],['practice',false],['exam',false],['exam',true]]) {
    const {drive:d, notices} = session(mode,'lane',enabled);
    const allowed = mode!=='exam'||enabled;
    assert.equal(d.cruiseAllowed, allowed);
    d.command('cruise');
    d.command('cruiseUp');
    assert.equal(d.cruiseSetting, allowed?24:null);
    d.command('cruiseDown');
    assert.equal(d.cruiseSetting, allowed?23:null);
    d.command('brake');
    d.command('brake',false);
    assert.equal(d.cruiseSetting, null);
    if (mode==='exam') assert.deepEqual(notices, []);
  }
});

test('模拟考试直到停车完成才回传含扣分原因的复盘', () => {
  const {drive:d, notices, results} = session('exam','park');
  function until(condition) {
    for (let i=0; i<60*45 && !condition(); i++) d.update(1/60);
    assert.ok(condition(), '停车专项应能完成');
  }
  d.command('rightLight');
  d.command('look');
  until(()=>d.s >= d.stop-25);
  d.command('right');
  until(()=>d.s >= d.stop);
  d.command('brake');
  until(()=>!d.speed);
  d.command('brake',false);
  d.command('gear');
  assert.deepEqual(results, []);
  assert.equal(d.hint(), '');
  d.command('hand');
  assert.deepEqual(notices, []);
  assert.equal(results.length, 1);
  assert.equal(results[0].score, 95);
  assert.match(results[0].records[0].issues[0], /手刹/);
});

test('提前停稳后，教学提示继续接近掉头口或停车区，红灯前保持停车', () => {
  for(const part of ['pass','park']){
    const {drive:d}=session('learn',part);
    d.command(part==='pass'?'leftLight':'rightLight');
    d.command('look');
    d.command('brake');
    for(let i=0;i<240;i++)d.update(1/60);
    d.command('brake',false);
    assert.equal(d.speed,0);
    assert.equal(d.guidance().action,'gas');
  }
  const {drive:d}=session('learn','cross');
  d.command('leftLight');
  d.command('look');
  for(let i=0;i<181;i++)d.update(1/60);
  d.command('left');
  for(let i=0;i<1800&&d.timeAtLight===null;i++)d.update(1/60);
  assert.equal(d.light,'red');
  assert.equal(d.suggestedSpeed,0);
  assert.equal(d.guidance().action,'brake');
  d.command('brake');
  for(let i=0;i<240;i++)d.update(1/60);
  d.command('brake',false);
  assert.equal(d.guidance().action,null);
  for(let i=0;i<720;i++)d.update(1/60);
  assert.equal(d.light,'green');
  assert.equal(d.guidance().action,'gas');
  assert.equal(d.suggestedSpeed,25);
});

test('人行横道行人通过后，未点刹仍给出减速提示', () => {
  const {drive:d}=session('learn','cross');
  const crossing=d.course.find(step=>step.walker);
  d.s=crossing.start;
  d.enter(crossing.i);
  d.command('look');
  for(let i=0;i<1800&&d.pedX>-.9;i++)d.update(1/60);
  assert.ok(d.pedX<=-.9 && !d.checked && !d.slowed);
  assert.equal(d.guidance().action,'brake');
  d.command('brake');
  d.command('brake',false);
  assert.notEqual(d.guidance().action,'brake');
  for(let i=0;i<180&&!d.checked;i++)d.update(1/60);
  assert.ok(d.checked);
  assert.equal(d.score,100);
});
