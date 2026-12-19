'use strict';
function createHistoryView({showModal,startDrill,canDrive,drillMode,routeNames,trainingNames,labels}) {
  const $=id=>document.getElementById(id);
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  };
  const date=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const isLamp=item=>item.scene!=null;
  const failed=entry=>entry.items.filter(item=>item.loss>0);
  function title(entry){
    if(entry.kind==='drill')return '专项 · '+entry.items[0].name;
    if(entry.kind==='full')return '全程模拟';
    return entry.part==='lights'?'夜间灯光':labels[entry.part];
  }
  function score(entry){
    return entry.part==='lights'?entry.score+' / '+entry.items.length+' 题':entry.score+' 分';
  }
  function context(entry){
    return [routeNames[entry.route],trainingNames[entry.training],date.format(entry.time)].filter(Boolean).join(' · ');
  }
  function position(item,route){
    if(isLamp(item))return '夜间灯光';
    const step=DriveSession.stepsFor(route)[item.stepIndex];
    return routeNames[route]+(step?' · '+(step.start/1000).toFixed(2)+' km':'');
  }
  function drillButton(item,route){
    const lamp=isLamp(item);
    const available=lamp||canDrive()&&DriveSession.stepsFor(route)[item.stepIndex]?.name===item.name;
    const b=make('button',available?'重练':'暂不可练','drillBtn');
    b.dataset.drill=lamp?'light/'+item.scene:route+'/'+item.stepIndex;
    b.disabled=!available;
    b.setAttribute('aria-label',b.textContent+' · '+item.name);
    b.onclick=()=>startDrill(item,lamp?null:route);
    return b;
  }
  function refresh(){
    const pending=ExamHistory.mistakes(ExamHistory.list()).filter(m=>!m.corrected).length;
    $('mistakeCount').hidden=!pending;
    $('mistakeCount').textContent=pending;
    $('storageWarning').hidden=!ExamHistory.unavailable;
  }
  let filter='all',visible=12;
  function historyList(){
    const entries=ExamHistory.list();
    const rows=filter==='all'?entries:entries.filter(row=>row.kind===filter);
    for(const b of $('historyFilters').children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    $('historyCount').textContent='共 '+rows.length+' 次';
    const list=$('historyList');
    list.replaceChildren();
    if(!rows.length)list.append(make('p',entries.length?'还没有这类记录。':'还没有考试记录。完成一次道路或灯光练习后，成绩会自动保存在这里。','emptyRecords'));
    for(const entry of rows.slice(0,visible)){
      const errors=failed(entry);
      const row=make('button',null,'historyRow');
      row.dataset.review=entry.time;
      const info=make('div');
      info.append(make('b',title(entry)),make('small',context(entry)));
      const grade=make('div',null,'resultMark');
      const pass=entry.part==='lights'||entry.kind==='drill'?!errors.length:entry.score>=90;
      grade.append(make('strong',score(entry),pass?'':'lost'),make('small',errors.length?'错题 '+errors.length+' 项':'全部正确'));
      row.append(info,grade,make('span','›'));
      row.onclick=()=>detail(entry);
      list.append(row);
    }
    $('moreRecords').hidden=rows.length<=visible;
    $('historyNote').textContent=ExamHistory.unavailable?$('storageWarning').textContent:'仅保存在当前浏览器。单练灯光的题数包含开灯和关灯。';
  }
  function history(reset=true){
    if(reset){filter='all';visible=12;}
    showModal('historyPanel','考试记录',[]);
    historyList();
  }
  function detail(entry){
    const box=$('detailPanel');
    box.replaceChildren(make('strong',score(entry),'total'),make('h3',title(entry)),make('p',context(entry)));
    const errors=failed(entry);
    if(entry.part==='lights'&&entry.items.length===7){
      box.append(make('p','开灯'+(entry.items[0].loss?'错误':'正确')+' · 场景答对 '+entry.items.slice(1,6).filter(i=>!i.loss).length+' / 5 · 关灯'+(entry.items[6].loss?'错误':'正确')));
    }
    if(!errors.length)box.append(make('p','本次全部正确。','emptyRecords'));
    for(const item of errors){
      const row=make('div',null,'reviewRow');
      const main=make('div');
      const loss=entry.part==='lights'?'错误':'−'+item.loss+' 分';
      main.append(make('small',position(item,entry.route)),make('b',item.name),make('span',loss,'lost'),make('p',item.issues.join(' · ')));
      row.append(main,drillButton(item,entry.route));
      box.append(row);
    }
    showModal('detailPanel','成绩复盘',[['返回记录',()=>history(false)],['错题专项',()=>mistakes()]]);
  }
  function mistakes(corrected=false){
    const all=ExamHistory.mistakes(ExamHistory.list());
    const rows=all.filter(m=>m.corrected===corrected);
    const good=all.filter(m=>m.corrected).length;
    $('pendingBtn').textContent='待练 '+(all.length-good);
    $('masteredBtn').textContent='已练对 '+good;
    $('pendingBtn').setAttribute('aria-pressed',String(!corrected));
    $('masteredBtn').setAttribute('aria-pressed',String(corrected));
    const list=$('mistakeList');
    list.replaceChildren();
    if(!rows.length)list.append(make('p',corrected?'最近一次练对的错题会出现在这里。':
      good?'待练项目已全部练对。可以切换到「已练对」继续巩固。':'暂无错题。完成练习后，出错的灯光场景和道路项目会自动加入。','emptyRecords'));
    for(const {item,route,errors,total} of rows){
      const row=make('div',null,'reviewRow');
      const main=make('div');
      main.append(make('small',position(item,route)+' · 共练 '+total+' 次'),make('b',item.name),
        make('span','错 '+errors+' 次',corrected?'fixed':'lost'),
        make('p',(corrected?'上次错因 · ':'')+item.issues.join(' · ')));
      row.append(main,drillButton(item,route));
      list.append(row);
    }
    $('drillNote').textContent='重练采用「'+trainingNames[drillMode()]+'」，只练所选项目。练对后移入「已练对」，再出错时回到「待练」。';
    showModal('mistakesPanel','错题专项',[]);
  }
  $('historyBtn').onclick=$('toHistory').onclick=()=>history();
  $('mistakesBtn').onclick=$('toMistakes').onclick=$('pendingBtn').onclick=()=>mistakes();
  $('masteredBtn').onclick=()=>mistakes(true);
  for(const b of $('historyFilters').children)b.onclick=()=>{filter=b.dataset.filter;visible=12;historyList();};
  $('moreRecords').onclick=()=>{visible+=12;historyList();};
  return {refresh,history,mistakes,drillButton};
}
