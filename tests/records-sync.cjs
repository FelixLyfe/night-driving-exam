'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const source=readFileSync(join(__dirname,'../drive/history.js'),'utf8');

function tabs(initial=[]){
  let value=JSON.stringify(initial);
  return [true,false].map(readOnly=>{
    const window={},localStorage={
      getItem:()=>value,
      setItem:(_,next)=>{
        if(localStorage.readOnly)throw Error('quota');
        value=next;
      },readOnly
    };
    vm.runInNewContext(source,{window,localStorage});
    return {history:window.ExamHistory,allowWrite(){localStorage.readOnly=false;}};
  });
}
function road(time,loss=0,route='6A'){
  return {time,kind:'road',part:'all',training:'practice',route,score:100-loss,
    items:[{name:'直线行驶',stepIndex:1,loss,issues:loss?['未保持车道']:[]}]};
}

test('其他标签页练对后，旧的临时错题不会覆盖已练对状态',()=>{
  const [first,second]=tabs(),a=first.history,b=second.history;
  assert.equal(a.save(road(100,10)),false);
  assert(b.save(road(200)));
  assert(a.mistakes(a.list())[0].corrected);
  first.allowWrite();
  assert(a.save(road(300,0,'6B')));
  assert.deepEqual(Array.from(b.list(),r=>r.time),[300,200,100]);
  const [stat]=b.mistakes(b.list());
  assert(stat.corrected);
  assert.equal(stat.lastError,100);
  assert.equal(stat.total,2);
  assert.equal(stat.errors,1);
});

test('旧存档恢复时间倒序，同一毫秒内完成的两次练习均予保留',()=>{
  const [,second]=tabs([road(100,5),road(200)]),h=second.history;
  assert(h.mistakes(h.list())[0].corrected);
  assert(h.save(road(200,10)));
  assert.deepEqual(Array.from(h.list(),r=>r.score),[90,100,95]);
  assert.equal(h.mistakes(h.list())[0].corrected,false);
});

test('忽略题目类型混淆、同场重复计数和错误分类，保留正常专项',()=>{
  const row=road(100,5),[item]=row.items;
  const invalid=[
    {...row,items:[{...item,scene:'未知'}]},
    {...row,items:[{...item,scene:1}]},
    {...row,items:[item,item]},
    {...row,kind:'lights'},
    {...row,kind:'drill',items:[item,{...item,stepIndex:2}]}
  ];
  const [,second]=tabs([...invalid,{...row,kind:'drill'}]),h=second.history;
  assert.equal(h.list().length,1);
  assert.equal(h.mistakes(h.list())[0].errors,1);
  for(const bad of invalid)assert.equal(h.save(bad),false);
  assert.equal(h.unavailable,false);
});
