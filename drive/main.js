'use strict';
(() => {
const $=id=>document.getElementById(id);
const embeddedLights='';
const soundURL=id=>'drive/audio/'+id+'.mp3';
const modal=$('modal');
let frame,lightTimer;
const controls=Array.from($('desk').querySelectorAll('button[data-act]'));
const assignments={ArrowUp:'gas',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',w:'gas',s:'brake',a:'left',d:'right',q:'leftLight',e:'rightLight',v:'look',c:'cruise','+':'cruiseUp','=':'cruiseUp','-':'cruiseDown',g:'gear',h:'hand'};
const pressed=new Map();
const pedalBounds=new Map();
const isPedal=action=>action==='gas'||action==='brake';
const labels={all:'道路驾驶',lane:'直线与变道',cross:'路口与转弯',pass:'超车与掉头',park:'靠边停车'};
const routeNames={'3':'章丘三号线 A 段','3B':'章丘三号线 B 段','2':'章丘二号线','6A':'六号线 A 段','6B':'六号线 B 段',generic:'通用路线'};
const trainingNames={learn:'新手教学',practice:'日常练习',exam:'模拟考试'};
const descriptions={learn:'逐步引导 · 建议车速 · 即时纠错',practice:'简要提示 · 建议车速 · 即时扣分',exam:'无操作提示 · 考后复盘'};
let training='practice';
function selectTraining(key){
  if(mode!=='home'||!Object.hasOwn(trainingNames,key))return;
  training=key;
  for(const radio of document.querySelectorAll('[name=training]'))radio.checked=radio.value===key;
  set('trainingDesc',descriptions[key]);
  $('examOption').hidden=key!=='exam';
}
function initTraining(){
  try{
    selectTraining(localStorage.getItem('c2-training')||'practice');
    $('examCruise').checked=localStorage.getItem('c2-exam-cruise')==='on';
  }catch{}
  $('trainingModes').onchange=e=>{
    selectTraining(e.target.value);
    try{localStorage.setItem('c2-training',training);}catch{}
  };
  $('examCruise').onchange=()=>{
    try{localStorage.setItem('c2-exam-cruise',$('examCruise').checked?'on':'off');}catch{}
  };
}
const routeSummaries={
  '3':'清照大街 → 创业路 → 清平大街',
  '3B':'清平大街 → 创业路 → 清照大街',
  '2':'清照大街 ⇄ 福康路 · 两次掉头',
  '6A':'清源大街 → 创业路 → 绣源河东岸',
  '6B':'绣源河东岸 → 创业路 → 清源大街',
  generic:'虚拟城市道路 · 16 个驾驶项目'
};
let route='6A';
function selectRoute(key){
  if(!Object.hasOwn(routeNames,key))return;
  route=key;requestPaint();
  for(const btn of document.querySelectorAll('[data-route]'))btn.setAttribute('aria-pressed',String(btn.dataset.route===key));
  set('routeTitle',routeNames[key]);
  const track=Chengdong.tracks[key];
  set('mileage',track?'约 '+(track.stop/1000).toFixed(1)+' 公里':'3.1 公里');
  set('routeSummary',routeSummaries[key]);
  $('openAtlas').hidden=!track;
}
function showRoute(){
  if(!Chengdong.tracks[route])return;
  const driving=mode==='drive';
  drawAtlas($('routePanel'),route,driving?sim.track.pose(sim.s,sim.lane):null);
  showModal('routePanel',routeNames[route]+' · 路线示意',[[driving?'继续驾驶':'返回首页',resume]]);
}
const prepSteps=[
  [Math.PI/2,'检查右侧车身','沿车身逆时针绕行，检查右侧轮胎、车门和车底周围。','检查车头'],
  [Math.PI,'检查车头','查看车前有无遮挡，确认轮胎、灯具和车牌状况。','检查左侧'],
  [Math.PI*1.5,'检查左侧车身','检查左侧轮胎及车门周围，留意路侧来车。','检查车尾'],
  [Math.PI*2,'检查车尾','确认车后安全，完成一周检查。','回到驾驶位'],
  [Math.PI*3.5,'观察后方再上车','确认车后情况，安全上车，关好车门。','上车'],
  [0,'调整座椅和后视镜','确认坐姿和视野合适，系好安全带。','系安全带']
];
let mode='home',sim=null,world,part,full=false,prep=0,lightReport=[],orbit=0;
let drill=null,graphicsIssue='';
const canDrive=()=>!!world&&!graphicsIssue;
const drillMode=()=>training==='learn'?'learn':'practice';
const records=createHistoryView({showModal,startDrill,drillMode,canDrive,routeNames,trainingNames,labels});
let panelType='',paused=false,last=0,tipUntil=0,queued=false;
let context,source,fetching,request=0,voice=true;
const buffers=new Map();
function readPref(){
  try{voice=localStorage.getItem('night-exam-voice')!=='off';}catch{}
  $('voice').setAttribute('aria-checked',String(voice));
  $('voice').querySelector('use').setAttribute('href',voice?'#audio':'#noaudio');
}
function unlock(){
  try{
    if(!context)context=new (window.AudioContext||window.webkitAudioContext)();
    if(context.state!=='running')context.resume().catch(()=>{});
  }catch{}
}
function quiet(){
  ++request;
  fetching?.abort();
  fetching=null;
  try{source?.stop();}catch{}
  source=null;
}
async function loadClip(id){
  // Cache only completed clips. A retry must not wait on a stalled request.
  const controller=fetching=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch(soundURL(id),{signal:controller.signal});
    if(!response.ok)throw Error('Audio not found');
    const buffer=await context.decodeAudioData(await response.arrayBuffer());
    buffers.set(id,buffer);
    return buffer;
  }finally{
    clearTimeout(timer);
    if(fetching===controller)fetching=null;
  }
}
async function speak(id){
  quiet();
  if(!voice||id==null)return;
  const ticket=request;
  try{
    if(!context)throw Error('Audio unavailable');
    const sound=buffers.get(id)||await loadClip(id);
    if(ticket!==request||!voice)return;
    source=context.createBufferSource();
    source.buffer=sound;
    source.connect(context.destination);source.start();
  }catch{
    if(mode==='drive'&&ticket===request)notice('语音暂时不可用，请看屏幕提示');
  }
}
let faultAt=null;
function notice(message,fault=false){
  const now=sim?.t||0;
  // A steering confirmation must not overwrite a deduction from the same input.
  if(!fault&&faultAt!==null&&now<tipUntil)return;
  if(fault&&now===faultAt)message=$('notice').textContent+' '+message;
  faultAt=fault?now:null;
  $('notice').hidden=false;
  $('notice').textContent=message;
  tipUntil=now+(fault&&training==='learn'?4:2.5);
}
function release(){
  pressed.clear();
  pedalBounds.clear();
  sim?.release();
  for(const btn of controls){
    btn.classList.remove('push');
    btn.style.removeProperty('--pressure');
  }
}
function change(value){
  quiet();release();mode=value;paused=false;last=0;requestPaint();
  document.body.dataset.mode=value;
  const exam=training==='exam';
  set('trainingBadge',value==='home'?'C2 自动挡':trainingNames[training]);
  $('instructions').hidden=exam&&value!=='home';
  $('cover').hidden=$('routes').hidden=$('shortcuts').hidden=$('foot').hidden=value!=='home';
  $('prepHud').hidden=$('preparing').hidden=value!=='prep';
  $('hud').hidden=$('desk').hidden=value!=='drive';
  $('driveFoot').hidden=value!=='drive'||exam;
  $('pauseBtn').hidden=value!=='drive';
  $('lightBox').hidden=value!=='lights';
  document.querySelector('header').inert=document.querySelector('main').inert=value==='lights';
  $('loading').hidden=value!=='prep'||canDrive();
  if(frame){
    clearTimeout(lightTimer);
    frame.remove();frame=null;
    readPref();
  }
  if(modal.open)modal.close();
  // Return keyboard events from the embedded light test to the driving page.
  if(value==='drive')$('world').focus({preventScroll:true});
  else if(value==='home')$(canDrive()?'begin':'lampFallback').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function home(){
  change('home');sim=null;lightReport=[];full=false;
  if(drill){
    selectRoute(drill.previousRoute);
    selectTraining(drill.previousTraining);
    drill=null;
  }
  records.refresh();
}
function leave(){
  const reviewing=!!drill;
  home();
  if(reviewing)records.mistakes();
}
function startDrill(item,targetRoute){
  if(item.scene==null&&!canDrive())return;
  if(mode!=='home')home();
  drill={item,previousTraining:training,previousRoute:route};
  selectTraining(drillMode());
  if(targetRoute)selectRoute(targetRoute);
  launch(item.scene!=null?'lights':'all');
}
function prepare(isFull){
  unlock();
  change('prep');
  full=isFull;lightReport=[];sim=null;prep=0;orbit=prepSteps[0][0];
  speak(0);showPrep();
}
function showPrep(){
  const [,title,body,next]=prepSteps[prep];
  $('prepStep').textContent=(prep+1)+' / '+prepSteps.length;
  set('prepTitle',training==='exam'&&prep===prepSteps.length-1?'座椅、后视镜和安全带':title);
  $('prepText').hidden=training!=='learn';
  set('prepText',training==='learn'?body:'');
  set('prepNext',training==='exam'?'确认':next);
  requestPaint();
}
function lights(){
  change('lights');
  $('lightLoading').hidden=false;
  $('lightLoadText').textContent='正在加载夜间灯光考试…';
  // A fresh window on retry keeps late messages from an old attempt out.
  frame=document.createElement('iframe');
  frame.id='lightFrame';
  frame.title='夜间灯光模拟考试';
  frame.hidden=true;
  frame.name=full?'c2-full':'c2-light';
  frame.dataset.training=training;
  const scene=drill?.item.scene;
  if(scene!=null)frame.dataset.focus=scene;
  if(embeddedLights)frame.srcdoc=embeddedLights.replace('<html ', '<html data-training="'+training+'" data-full="'+full+'" data-focus="'+(scene??'')+'" ');
  else frame.src='lights.html?v=maps1';
  $('lightBox').append(frame);
  lightTimer=setTimeout(()=>{
    $('lightLoadText').textContent='灯光考试加载超时，请检查网络后重试。';
  },8000);
}
$('lightBack').onclick=leave;
$('lightRetry').onclick=lights;
window.addEventListener('message',e=>{
  if(mode!=='lights'||e.source!==frame.contentWindow||e.data?.source!=='c2-lights')return;
  if(e.data.action==='ready'){
    clearTimeout(lightTimer);
    $('lightLoading').hidden=true;
    frame.hidden=false;
    frame.focus({preventScroll:true});
    return;
  }
  if(frame.hidden)return;
  if(e.data.action==='exit')return leave();
  if(!full&&e.data.action==='finished'){
    const focus=drill?.item.scene??null;
    if(e.data.focus!==focus||!ExamHistory.validReports(e.data.reports,focus))return;
    const saved=ExamHistory.recordLights({training,reports:e.data.reports,focus});
    const warning=frame.contentDocument?.getElementById('saveWarning');
    if(warning)warning.hidden=saved;
    return;
  }
  if(e.data.action!=='continue'||!full||!ExamHistory.validReports(e.data.reports))return;
  lightReport=e.data.reports;
  drive('all');
});
function drive(key){
  unlock();
  change('drive');
  part=key;tipUntil=0;faultAt=null;
  set('notice','');
  sim=new DriveSession(key,{speak,notice,finish:complete},route,undefined,{training,examCruise:$('examCruise').checked,focus:drill?.item.stepIndex});
  if(drill)set('trainingBadge','错题专项');
  $('hint').hidden=$('score').hidden=$('taskArrow').hidden=training==='exam';
  $('examState').hidden=training!=='exam';
  set('examState',routeNames[route]+' · '+labels[part]);
  $('cruiseControls').hidden=$('cruise').disabled=!sim.cruiseAllowed;
  if(full){
    const mistakes=lightReport.filter(item=>!item.correct);
    sim.records.unshift({name:'上车准备',issues:[],loss:0},{name:'夜间灯光',issues:mistakes.map(a=>a.text+'，实际操作为'+a.actual+'，应为'+a.expected),loss:Math.min(100,mistakes.length*15)});
  }
  refresh();
  // The GL context can go away during the independent lighting section.
  if(!canDrive())pause();
}
function launch(key){
  full=false;lightReport=[];
  if(key==='prep')prepare(false);
  else if(key==='lights')lights();
  else drive(key);
}
function showModal(type,title,buttons,closable=true){
  panelType=type;paused=true;release();quiet();
  $('modalTitle').textContent=title;
  $('dismiss').hidden=!closable;
  for(const block of modal.querySelectorAll('section'))block.hidden=block.id!==type;
  $('modalActions').replaceChildren(...buttons.map(([label,handler],i)=>{
    const b=document.createElement('button');
    b.textContent=label;b.className=i===buttons.length-1?'primary':'secondary';b.onclick=handler;return b;
  }));
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function resume(){
  if(panelType==='results')return;
  if(mode==='drive'&&!canDrive()){
    if(graphicsIssue==='error')restoreGraphics();
    return;
  }
  modal.close();paused=false;last=0;requestPaint();
  if(mode==='drive'){unlock();speak(sim.step.clip);}
}
function pause(){
  if(mode!=='drive'||sim.done||(paused&&canDrive()))return;
  showModal('pausePanel','驾驶已暂停',[[drill?'返回错题':'退出模拟',leave],['继续驾驶',resume]]);
  const button=$('modalActions').lastElementChild;
  button.disabled=graphicsIssue==='lost';
  if(graphicsIssue==='error')button.textContent='重试画面';
  set('pauseStatus',graphicsIssue==='lost'?'3D 画面中断，已暂停计时。请等待画面恢复。':
    graphicsIssue==='error'?'3D 画面加载失败，已暂停计时。请重试或退出模拟。':'当前项目、车速和操作已暂停。');
}
function complete(test){
  const entry=ExamHistory.roadEntry(test,{part,full,lightReport,focus:test.focus});
  const saved=ExamHistory.save(entry);
  const pass=test.score>=90;
  const box=$('results');
  box.replaceChildren();
  const summary=document.createElement('strong');
  summary.className='total';summary.textContent=test.score+' / 100';
  const desc=document.createElement('p');
  desc.textContent=trainingNames[training]+' · '+routeNames[route]+' · '+(drill?'错题专项':full?'全程模拟':labels[part])+' · '+test.records.length+' 项，'+test.records.filter(row=>row.loss>0).length+' 项扣分。练习评分仅供参考。';
  const status=document.createElement('p');
  status.className=saved?'saved':'lost';
  status.textContent=saved?'成绩已保存到本机。':$('storageWarning').textContent;
  const link=document.createElement('button');
  link.className='viewHistory';
  link.textContent='查看考试记录';
  link.onclick=()=>{home();records.history();};
  status.append(link);
  box.append(summary,desc,status);
  for(const item of test.records){
    const row=document.createElement('div');
    row.className='report'+(item.loss?' bad':'');
    const text=document.createElement('div'),b=document.createElement('b'),mark=document.createElement('strong');
    b.textContent=item.name;
    if(item.loss&&item.stepIndex!=null&&!drill){
      b.textContent+=' · '+(test.course[item.stepIndex].start/1000).toFixed(2)+' km';
    }
    text.append(b);
    if(item.issues.length){
      if(item.stepIndex!=null){
        const reasons=document.createElement('span');
        reasons.textContent=item.issues.join(' · ');
        text.append(reasons);
        if(!drill)text.append(records.drillButton(item,route));
      }else{
        for(const lamp of entry.items.filter(row=>row.scene!=null&&row.loss)){
          const reason=document.createElement('span');
          reason.textContent=lamp.name+'，'+lamp.issues[0];
          text.append(reason,records.drillButton(lamp,null));
        }
      }
    }
    mark.textContent=item.loss?'−'+item.loss+' 分':'完成';
    row.append(text,mark);box.append(row);
  }
  const again=full?()=>prepare(true):()=>launch(part);
  const title=drill?(test.score===100?'本项已练对':'本项仍有扣分'):pass?'模拟练习达标':'本轮还需练习';
  showModal('results',title,[[drill?'返回错题':'返回首页',leave],['再练一次',again]],false);
  speak(15);
}
$('prepNext').onclick=()=>{
  if(++prep<prepSteps.length){showPrep();return;}
  if(full)lights();
  else{
    $('results').textContent='车辆检查、上车和安全带确认已完成。';
    showModal('results','上车准备完成',[['返回首页',home],['开始道路练习',()=>launch('all')]],false);
  }
};
$('prepBack').onclick=home;
for(const btn of document.querySelectorAll('[data-route]'))btn.onclick=()=>{
  selectRoute(btn.dataset.route);
  try{history.replaceState(null,'','#'+route);}catch{}
};
function routeFromHash(){return location.hash==='#3A'?'3':location.hash.slice(1);}
function readHash(){
  if(mode!=='home')return;
  if(location.hash==='#history'){
    records.history();
    try{history.replaceState(null,'','#'+route);}catch{}
  }else selectRoute(routeFromHash()||'6A');
}
window.addEventListener('hashchange',readHash);
window.addEventListener('storage',e=>{
  if(mode==='home'&&(!e.key||e.key===ExamHistory.key))records.refresh();
});
$('openAtlas').onclick=$('locationBtn').onclick=showRoute;
$('begin').onclick=()=>prepare(true);
$('roadOnly').onclick=()=>launch('all');
$('lampFallback').onclick=()=>launch('lights');
$('retryGraphics').onclick=()=>{
  if(!world||graphicsIssue==='lost')location.reload();
  else restoreGraphics();
};
for(const btn of document.querySelectorAll('[data-start]'))btn.onclick=()=>launch(btn.dataset.start);
$('instructions').onclick=()=>showModal('helpPanel','操作说明',[['知道了',resume]]);
$('pauseBtn').onclick=pause;
$('dismiss').onclick=resume;
modal.addEventListener('cancel',e=>{e.preventDefault();resume();});
$('voice').onclick=()=>{
  voice=!voice;
  try{localStorage.setItem('night-exam-voice',voice?'on':'off');}catch{}
  $('voice').setAttribute('aria-checked',String(voice));$('voice').querySelector('use').setAttribute('href',voice?'#audio':'#noaudio');
  if(voice){unlock();if(mode==='drive')speak(sim.step.clip);}else quiet();
};
$('repeat').onclick=()=>{if(voice){unlock();speak(sim.step.clip);}else notice('请先打开语音播报');};
function down(action,id){
  if(mode!=='drive'||paused||pressed.has(id)||sim.done)return;
  if(!sim.cruiseAllowed&&action.startsWith('cruise'))return;
  if(context?.state!=='running')unlock();
  // Multiple fingers may share a switch. Only +/- count each press separately.
  const alreadyDown=Array.from(pressed.values()).includes(action);
  pressed.set(id,action);
  if(alreadyDown&&action!=='cruiseUp'&&action!=='cruiseDown')return;
  controls.find(c=>c.dataset.act===action)?.classList.add('push');
  sim.command(action);
  refresh();
}
function up(id,cancelled=false){
  pedalBounds.delete(id);
  const action=pressed.get(id);
  if(!action)return;
  pressed.delete(id);
  if(Array.from(pressed.values()).includes(action))return;
  controls.find(c=>c.dataset.act===action)?.classList.remove('push');
  if(cancelled&&sim?.input[action])sim.release();
  else sim?.command(action,false);
  if(mode==='drive'&&!paused)refresh();
}
for(const btn of controls){
  btn.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();
    try{btn.setPointerCapture(e.pointerId);}catch{} // Release is also handled at window level.
    if(isPedal(btn.dataset.act)&&e.pointerType!=='mouse')
      pedalBounds.set(e.pointerId,btn.getBoundingClientRect());
    down(btn.dataset.act,e.pointerId);
  });
  btn.addEventListener('lostpointercapture',e=>up(e.pointerId,true));
  btn.addEventListener('contextmenu',e=>e.preventDefault());
  btn.addEventListener('click',e=>{
    if(!e.detail){down(btn.dataset.act,'enter');up('enter');}
  });
}
window.addEventListener('pointerup',e=>up(e.pointerId),true);
window.addEventListener('pointercancel',e=>up(e.pointerId,true),true);
// A little drift is normal under a thumb. Sliding off stops the pedal without
// a final speed step and never activates a neighbouring control.
window.addEventListener('pointermove',e=>{
  const r=pedalBounds.get(e.pointerId);
  if(r&&(e.clientX<r.left-12||e.clientX>r.right+12||e.clientY<r.top-12||e.clientY>r.bottom+12))
    up(e.pointerId,true);
},{capture:true,passive:true});
matchMedia('(orientation: landscape)').addEventListener('change',()=>{
  if(mode==='drive'&&pressed.size)release();
});
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||paused||mode!=='drive')return;
  if(e.key==='Escape'){e.preventDefault();pause();return;}
  const act=assignments[e.key]||assignments[e.key.toLowerCase()];
  if(!act)return;e.preventDefault();
  if(!e.repeat)down(act,e.code);
});
window.addEventListener('keyup',e=>up(e.code));
window.addEventListener('blur',()=>{if(mode==='drive')pause();});
window.addEventListener('pagehide',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
function set(id,value){
  if($(id).textContent!==String(value))$(id).textContent=String(value);
}
function hide(id,value){
  const el=$(id);
  if(el.hidden!==value)el.hidden=value;
}
function renderObservation(){
  const tag=$('observeTag');
  const active=sim.watchingTraffic;
  hide('observeTag',training==='exam'||(!active&&Math.abs(sim.look)<.02));
  if(tag.hidden)return;
  tag.classList.toggle('traffic',active);
  tag.classList.toggle('looking',!!sim.look);
  if(!active){
    set('observeTag',Math.abs(sim.look)>1.5?(sim.look>0?'左后方观察':'右后方观察'):'左右观察');
    return;
  }
  const {blocked,car,gap}=sim.flow.read(sim);
  const side=sim.step.dir<0?'左':'右';
  tag.classList.toggle('closeCar',blocked);
  const metres=Math.round(Math.abs(gap))+' m';
  let text;
  if(!car)text=(sim.isUTurn?'对向':side+'侧')+' · 暂无近车';
  else if(sim.isUTurn){
    text=gap>0?'对向来车 · 距掉头口 '+metres+(car.v>.5?' · 约 '+(gap/car.v).toFixed(1)+' 秒':''):'对向车辆正在通过';
  }else if(Math.abs(gap)<4){
    text=side+'侧有车并行 · 暂勿变道';
  }else{
    const where=gap<0?'后方':'前方';
    const approaching=(car.v-sim.speed/3.6)*(gap<0?1:-1);
    const motion=Math.abs(approaching)<.3?'车距稳定':approaching>0?'正在接近':'逐渐远离';
    text=(car.kind==='slow'?'被超车辆':side+where)+' · '+metres+' · '+motion;
  }
  set('observeTag',text);
}
function refresh(){
  // Braking, engaging cruise and automatic stops may release a pedal before
  // the finger is lifted. A later press must own its own release.
  if(pressed.size)for(const [id,action] of pressed){
    if(isPedal(action)&&!sim.input[action]){
      pressed.delete(id);
      pedalBounds.delete(id);
    }
  }
  const {step,s,displaySpeed,gear,hand,indicator,look}=sim;
  const exam=training==='exam';
  const {text:hint,action}=sim.guidance();
  const dist=Math.ceil(sim.distance);
  const arrow=step.type==='turn'?(sim.isUTurn?'↶':step.dir<0?'↰':'↱'):step.dir===1?'↗':step.dir===-1?'↖':'↑';
  const independent=exam&&step.autonomous;
  set('taskName',independent?'按路况行驶':step.name);
  set('taskArrow',exam?'':arrow);
  const landmark=!exam&&!sim.checked&&!sim.ready&&step.cue;
  hide('landmark',!landmark);
  set('landmark',landmark||'');
  let text=dist?dist+' m'+(s>=sim.stop?' 剩余':''):'正在通过';
  if(step.type==='start')text=exam?'':sim.ready?'保持车道':'准备驶出';
  if(independent)text='';
  hide('locationBtn',exam||!sim.track);
  if(sim.track)set('locationBtn',(route==='2'?'2号线':route==='3'?'3A':route)+' · '+sim.track.locate(s)+'  ›');
  const waiting=!exam&&step.signal&&sim.timeAtLight!==null&&sim.light==='red';
  set('distance',waiting?text+' · 红灯 '+Math.ceil(15-sim.t+sim.timeAtLight)+' s':text);set('limit',sim.limit);set('score',exam?'':sim.score+' 分');set('meter',(s/1000).toFixed(2)+' km');
  const suggested=sim.suggestedSpeed;
  hide('suggestion',suggested===null);
  set('suggestion',suggested===null?'':suggested===0?'建议停车':'建议 ≤'+suggested+' km/h');
  for(const [id,dir] of [['leftTimer',-1],['rightTimer',1]]){
    const time=indicator===dir?sim.signalCountdown:null;
    hide(id,time===null);
    set(id,time===null?'':time.toFixed(1)+'s');
  }
  const target=sim.cruiseSetting,cruising=target!==null;
  set('cruiseLabel',cruising?'巡航 '+target:'定速巡航');
  $('cruiseDown').toggleAttribute('disabled',!cruising||target<=1);
  $('cruiseUp').toggleAttribute('disabled',!cruising||target>=55);
  $('speed').classList.toggle('cruising',cruising);
  set('speed',displaySpeed);set('gearInfo',gear);set('hint',hint);
  hide('handInfo',!hand);
  $('arrowL').classList.toggle('lit',indicator===-1);
  $('arrowR').classList.toggle('lit',indicator===1);
  $('limit').parentElement.classList.toggle('fast',!exam&&displaySpeed>sim.limit);
  $('wheel').style.setProperty('--angle',(sim.wheel||0)+'deg');
  $('progressTrack').firstElementChild.style.transform='scaleX('+Math.min(1,s/sim.length)+')';
  hide('notice',sim.t>=tipUntil);
  hide('cockpit',Math.abs(look)>1.5||!!(look&&sim.watchingTraffic));
  renderObservation();
  const states={cruise:cruising,leftLight:indicator===-1,rightLight:indicator===1,look:!!look,gear:gear==='D',hand};
  for(const btn of controls){
    const act=btn.dataset.act;
    btn.classList.toggle('coachNext',act===action);
    if(isPedal(act)){
      const active=sim.input[act];
      btn.classList.toggle('push',active);
      btn.style.setProperty('--pressure',active?sim.pressure.toFixed(3):'0');
    }
    if(act in states){
      btn.classList.toggle('on',states[act]);
      const value=String(states[act]);
      if(btn.getAttribute('aria-pressed')!==value)btn.setAttribute('aria-pressed',value);
    }
    if(act==='gear'&&btn.querySelector('b').textContent!==gear)btn.querySelector('b').textContent=gear;
  }
}
function setGraphicsIssue(reason){
  graphicsIssue=reason;
  last=0;
  if(reason){
    set('graphicsStatus',reason==='lost'?'3D 画面中断，等待恢复中':'3D 加载失败，请检查网络和 WebGL 支持');
    set('loading',$('graphicsStatus').textContent);
  }
  $('loading').hidden=mode!=='prep'||!reason;
  $('routeInfo').hidden=$('begin').hidden=$('roadOnly').hidden=!!reason;
  $('graphicsStatus').hidden=$('lampFallback').hidden=$('retryGraphics').hidden=!reason;
  for(const b of document.querySelectorAll('#begin,#roadOnly,#prepNext,[data-start]:not([data-start="lights"])'))b.disabled=!!reason;
  if(modal.open&&panelType==='results')$('modalActions').lastElementChild.disabled=!!reason;
  if(reason)pause();
  else if(mode==='drive'&&paused&&panelType==='pausePanel'){
    set('pauseStatus','画面已恢复，点击“继续驾驶”后再开始计时。');
    const button=$('modalActions').lastElementChild;
    button.disabled=false;
    button.textContent='继续驾驶';
  }
  records.refresh();
}
function renderScene(frameMs=0){
  if(mode==='drive')world.render(sim,frameMs);
  else if(mode==='prep')world.render({route,view:prep===5?'inside':'prep',s:0,lane:Chengdong.tracks[route]?.initial??6.02,orbit,t:0});
  else if(mode==='home')world.render({route,s:0,lane:Chengdong.tracks[route]?.initial??5.4,t:0,view:'home'});
}
function restoreGraphics(){
  try{
    world.invalidate();
    renderScene();
  }catch(error){
    console.error(error);
    setGraphicsIssue('error');
    return;
  }
  setGraphicsIssue('');
  requestPaint();
}
function requestPaint(){
  if(!canDrive()||queued||paused||mode==='lights')return;
  queued=true;
  requestAnimationFrame(paint);
}
function paint(now){
  queued=false;
  if(mode==='lights'||paused||!canDrive())return;
  const frameMs=last?now-last:0;
  const dt=Math.min(.12,frameMs/1000);
  last=now;
  if(mode==='drive'){
    const count=Math.ceil(dt/.02);
    for(let j=0;j<count&&!sim.done;j++)sim.update(dt/count);
  }else if(mode==='prep'){
    const goal=prepSteps[prep][0];
    const diff=goal-orbit;
    orbit+=Math.sign(diff)*Math.min(Math.abs(diff),dt*3.4);
    if(Math.abs(goal-orbit)<=.001)last=0;
  }
  try{renderScene(frameMs);}
  catch(error){
    console.error(error);
    setGraphicsIssue('error');
    return;
  }
  if(mode==='drive')refresh();
  if(mode==='drive'||(mode==='prep'&&last))requestPaint();
}
window.addEventListener('resize',requestPaint);
readPref();
initTraining();
selectRoute(Object.hasOwn(routeNames,routeFromHash())?routeFromHash():'6A');
records.refresh();
try{
  world=createDriveWorld($('world'));
  $('world').addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    setGraphicsIssue('lost');
  });
  $('world').addEventListener('webglcontextrestored',restoreGraphics);
  renderScene();
  $('loading').hidden=true;
}catch(error){
  console.error(error);
  setGraphicsIssue('error');
}
if(location.hash==='#history')readHash();
})();
