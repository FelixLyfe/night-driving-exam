'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const source=readFileSync(join(__dirname,'../drive/history.js'),'utf8');

function storage(){
  const data=new Map();
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
}
function openHistory(localStorage,clock=Date){
  const window={};
  vm.runInNewContext(source,{window,localStorage,Date:clock});
  return window.ExamHistory;
}
const reports=[0,1,2,3,4,5,14].map(scene=>({
  scene,text:'灯光口令 '+scene,correct:scene!==1,
  actual:scene===1?'近光灯':'远近光交替',expected:'远近光交替'
}));
const cross=(stepIndex,loss=5)=>({stepIndex,name:'人行横道',loss,issues:loss?['未观察周围']:[]});

test('独立灯光按答对数保存，全程合并灯光与道路并保留扣分原因',()=>{
  const store=storage(),h=openHistory(store);
  assert(h.recordLights({training:'practice',reports}));
  assert(!h.recordLights({training:'practice',reports:reports.slice(0,6)}));
  assert(!h.recordLights({training:'practice',focus:2,reports:[reports[1]]}));
  const drive={training:'exam',route:'6A',score:80,records:[
    {name:'上车准备',loss:0,issues:[]},{name:'夜间灯光',loss:15,issues:['灯光错误']},cross(4)
  ]};
  assert(h.save(h.roadEntry(drive,{part:'all',full:true,lightReport:reports})));
  const rows=openHistory(store).list();
  assert.equal(rows.length,2);
  const [full,lights]=rows;
  assert.equal(lights.kind,'lights');
  assert.equal(lights.score,6);
  assert.equal(lights.items[1].loss,1);
  assert.equal(full.kind,'full');
  assert.equal(full.score,80);
  assert.equal(full.items.length,8);
  assert.equal(full.items[1].loss,15);
  assert.match(full.items[1].issues[0],/近光灯.*应为远近光交替/);
  assert.equal(full.items[7].issues[0],'未观察周围');
  assert.equal(h.mistakes(rows)[0].errors,2);
  assert(h.recordLights({training:'learn',focus:1,reports:[{...reports[1],correct:true,actual:'远近光交替'}]}));
  assert.equal(h.list()[0].kind,'drill');
  assert(h.mistakes(h.list())[0].corrected);
});

test('同名项目按路段和路线分开统计，练对后标记已纠正，再错重新进入待练',()=>{
  const h=openHistory(storage());
  function attempt(route,stepIndex,loss=5){
    const d={training:'practice',route,score:100-loss,records:[cross(stepIndex,loss)]};
    assert(h.save(h.roadEntry(d,{part:'all',focus:stepIndex})));
  }
  attempt('6A',4);
  attempt('6A',6);
  attempt('6B',4);
  attempt('6A',4,0);
  const weak=h.mistakes(h.list());
  assert.equal(weak.length,3);
  for(const stat of weak)assert.equal(stat.corrected,stat.route==='6A'&&stat.item.stepIndex===4);
  attempt('6A',4);
  const [again]=h.mistakes(h.list());
  assert.equal(again.corrected,false);
  assert.equal(again.total,3);
  assert.equal(again.errors,2);
  assert.equal(h.list().length,5);
});

test('损坏的记录不影响有效行，不可解析的存档不会被覆盖',()=>{
  const store=storage(),h=openHistory(store);
  h.recordLights({training:'exam',reports});
  store.setItem(h.key,JSON.stringify([null,{},...h.list()]));
  assert.equal(h.list().length,1);
  store.setItem(h.key,'{');
  assert.equal(h.list().length,0);
  assert.equal(h.recordLights({training:'exam',reports}),false);
  assert.equal(store.getItem(h.key),'{');
  assert(h.unavailable);
  assert.equal(h.list().length,1);
});

test('存储只读时保留临时成绩，恢复后连同其他标签页的记录一起保存',()=>{
  let time=100;
  const clock={now:()=>++time};
  const store=storage(),h=openHistory(store,clock),other=openHistory(store,clock);
  const write=store.setItem;
  store.setItem=()=>{throw Error('quota');};
  assert(!h.recordLights({training:'learn',reports}));
  assert(h.unavailable);
  assert.equal(h.list().length,1);
  assert.equal(other.list().length,0);
  store.setItem=write;
  assert(other.recordLights({training:'exam',reports}));
  assert(h.recordLights({training:'practice',reports}));
  assert(!h.unavailable);
  assert.equal(other.list().map(r=>r.training).join(','),'practice,exam,learn');
});
