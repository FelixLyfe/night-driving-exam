'use strict';
// Shared by the C2 page and the standalone light test. A full exam is written
// once, when driving ends. A drill keeps the identity of the original question.
window.ExamHistory = (() => {
  const key='c2-exam-history-v1';
  const routes=['6A','6B','generic'];
  const parts=['all','lane','cross','pass','park'];
  const validScene=n=>Number.isInteger(n)&&n>=0&&n<=14;
  const validStep=n=>Number.isInteger(n)&&n>=0;
  const validText=value=>typeof value==='string'&&value.length>0;
  let pending=[], unavailable=false;
  function validItem(item){
    return item&&validText(item.name)&&Number.isInteger(item.loss)&&item.loss>=0&&
      Array.isArray(item.issues)&&item.issues.every(validText)&&
      (validScene(item.scene)||validStep(item.stepIndex));
  }
  function validEntry(row){
    return row&&Number.isSafeInteger(row.time)&&row.time>0&&row.time<8640000000000000&&
      ['learn','practice','exam'].includes(row.training)&&
      ['full','road','lights','drill'].includes(row.kind)&&
      Number.isInteger(row.score)&&row.score>=0&&row.score<=100&&
      Array.isArray(row.items)&&row.items.length>0&&row.items.every(validItem)&&
      (row.part==='lights'?row.items.every(item=>validScene(item.scene))&&row.score<=row.items.length:
        routes.includes(row.route)&&parts.includes(row.part));
  }
  function readStored(){
    try{
      const value=localStorage.getItem(key);
      if(value===null)return [];
      const list=JSON.parse(value);
      if(Array.isArray(list))return list.filter(validEntry);
    }catch{}
    return null;
  }
  function list(){
    const saved=readStored();
    unavailable=saved===null||pending.length>0;
    return pending.concat(saved||[]);
  }
  function save(entry){
    if(!validEntry(entry))return false;
    // Re-read just before writing so a result from another open tab is retained.
    pending.unshift(entry);
    const saved=readStored();
    if(saved!==null){
      try{
        localStorage.setItem(key,JSON.stringify(pending.concat(saved)));
        pending=[];
        unavailable=false;
        return true;
      }catch{}
    }
    unavailable=true;
    return false;
  }
  function validReports(reports,focus=null){
    const single=validScene(focus);
    if(!Array.isArray(reports)||reports.length!==(single?1:7))return false;
    if(!reports.every(r=>r&&validScene(r.scene)&&typeof r.correct==='boolean'&&
      validText(r.text)&&validText(r.actual)&&validText(r.expected)))return false;
    if(single)return reports[0].scene===focus;
    return reports[0].scene===0&&reports[6].scene===14&&new Set(reports.map(r=>r.scene)).size===7;
  }
  function lightItems(reports,points){
    return reports.map(r=>({
      scene:r.scene,name:r.text,loss:r.correct?0:points,
      issues:r.correct?[]:['实际操作为'+r.actual+'，应为'+r.expected]
    }));
  }
  function recordLights({training,reports,focus=null}){
    if(!validReports(reports,focus))return false;
    return save({time:Date.now(),kind:validScene(focus)?'drill':'lights',part:'lights',
      training,route:null,score:reports.filter(r=>r.correct).length,items:lightItems(reports,1)});
  }
  function roadEntry(test,{part,full,lightReport,focus}){
    // The first two summary rows in a full run don't represent road events.
    const road=test.records.filter(row=>validStep(row.stepIndex));
    return {time:Date.now(),kind:full?'full':validStep(focus)?'drill':'road',
      part,training:test.training,route:test.route,score:test.score,
      items:full?[...lightItems(lightReport,15),...road]:road};
  }
  function mistakes(entries){
    const byItem=new Map();
    // Newest first. A clean attempt moves only the matching point or lamp
    // to the corrected list. Keep its most recent mistake available for review.
    for(const row of entries)for(const item of row.items){
      const isLight=validScene(item.scene);
      const id=isLight?'light/'+item.scene:row.route+'/'+item.stepIndex;
      if(!byItem.has(id))byItem.set(id,{
        route:isLight?null:row.route,corrected:item.loss===0,total:0,errors:0
      });
      const stat=byItem.get(id);
      stat.total++;
      if(item.loss>0){
        if(!stat.errors){stat.item=item;stat.lastError=row.time;}
        stat.errors++;
      }
    }
    return Array.from(byItem.values()).filter(stat=>stat.errors)
      .sort((a,b)=>b.errors-a.errors||b.lastError-a.lastError);
  }
  return {key,list,save,validReports,recordLights,roadEntry,mistakes,get unavailable(){return unavailable;}};
})();
