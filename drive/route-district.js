'use strict';
// Build the same physical streets for both legs of a round trip. Roadside
// objects use street coordinates, while the driving prompts use trip distance.
window.createRouteDistrict=function({T,root,plan,cityBlocks,box,mat,put,flat,lines,place,section,
  sideStreet,board,zebra,traffic,light,lights,fittings,arrow,caster,paint,paving,bendArrow,diamond,net}){
  const {route,tip,reach,finish,origin,firstRoad,lastRoad,southTip,landmarks,zebraOffset,pose,edge,segment,steps}=plan;
  const {middle,market,red,gap,schoolGate,school}=landmarks;
  const two=route==='2',B=route==='3B';
  const {PI,abs}=Math;
  const group=(rd,d,offset=0,reverse=false)=>place(new T.Group(),rd,d,offset,reverse);
  const markers=steps.filter(step=>['cross','slow','junction'].includes(step.type)).map(step=>{
    const {rd,reverse,sign,from,start}=segment(step.goal);
    return {step,rd,reverse,sign,d:from+(step.goal-start)*sign};
  });
  const junctions=markers.filter(m=>m.step.type==='junction');
  function road(rd,to,intersections,opening){
    const exits=intersections.map(d=>[d,18]);
    for(const m of junctions)if(m.rd===rd)exits.push([m.d,16]);
    const gaps=exits.slice();
    if(opening)gaps.push([opening+4,15]);
    const clearings=[];
    if(two&&rd==='link')clearings.push([market,-1],[market+25,-1]);
    if(!two&&rd==='link'){
      // Both approaches share the same red board and flowerbed opening.
      clearings.push([red,1]);
      gaps.push([gap,10]);
    }
    if(!two&&rd==='main')clearings.push([schoolGate,-1]);
    for(const m of markers){
      if(m.rd!==rd)continue;
      if(m.step.type==='cross'&&!m.step.diamond)gaps.push([m.d,5]);
      if(m.step.clip===11)clearings.push([m.d+9*m.sign,m.sign]);
    }
    // A break in the planting is not a junction. Leave the lane divider dashed.
    const solidAt=rd==='link'&&!two?exits:gaps;
    for(let x=-256;x<to;x+=128)section(rd,x,x+128,gaps,exits,clearings,solidAt);
    if(!opening)return;
    place(traffic.sign('uturn'),rd,opening-64,1.6);
    if(!two)flat(group(rd,opening+5),net,0,0,4.8,9.6,.037);
  }
  road('main',tip+380,[0,tip+44],tip);
  road('link',reach+350,two?[0,middle,1530]:[0,reach],two?reach:0);
  if(!two)road('exit',1280,[0,southTip+44],southTip);
  fittings.finish(root);
  sideStreet('main',tip+44,290,true);
  if(two){
    sideStreet('link',middle,240,true);
    sideStreet('link',1530,240,true);
  }else sideStreet('exit',southTip+44,240,true);
  for(const m of junctions)sideStreet(m.rd,m.d,205,true);
  // A turn starts 22 m before the centre of the intersection. The stop
  // line is upstream of the zebra. The lamps face only the inbound carriageway.
  function junction(rd,d){
    zebra(rd,d-zebraOffset);
    zebra(rd,d+zebraOffset,true);
  }
  junction('main',0);junction('link',0);
  if(two)junction('link',middle);
  else {junction('link',reach);junction('exit',0);}
  for(const m of junctions)junction(m.rd,m.d);
  const apron=group('main',B?12:-12,two?-12:B?12:reach-12);
  apron.rotation.y=PI/4;
  paving(apron,9,9,0,0,-.009);
  for(const turn of plan.bends){
    if(turn.uturn)continue;
    const approach=segment(turn.start-1);
    const {rd,to,sign,reverse}=approach;
    for(const distance of [32,69]){
      const g=group(rd,to-distance*sign,0,reverse);
      const left=turn.dir<0;
      const ar=flat(g,bendArrow,left?4.2:7.8,0,1.92,5.4,.036);
      if(!left)ar.scale.x*=-1;
      flat(g,arrow,left?7.8:4.2,0,1.16,4.9,.036);
    }
  }
  light(two?'link':firstRoad,-17,true,'left');
  light(two?'main':'link',two||B?-17:reach+17,two||B,'right');
  board(firstRoad,origin+(two?13:-13),!two,two?'2 号线':B?'3 号线 B':'3 号线 A',two?'起点 · 终点':'练习起点');
  board('main',tip-126,false,two?'福安路方向':'世纪大道方向','前方掉头',true);
  if(two){
    board('main',125,true,'福康路 →','清照大街 ↑',true);
    board('link',reach-100,false,'福康路','前方掉头',true);
    board('link',135,true,'← 清照大街','福康路 ↑',true);
  }else{
    board('exit',southTip-126,false,'经十东路方向','前方掉头',true);
    board(firstRoad,125,true,'← 创业路',plan.roads[firstRoad].name+' ↑',true);
    board('link',B?113:reach-113,B,plan.roads[lastRoad].name+' →','创业路 ↑',true);
  }
  const bay=group(lastRoad,finish+(two?35:-35),0,!two);
  flat(bay,mat(0x53eed1,{transparent:true,opacity:.22}),edge-1.26,0,2.48,70,.033);
  for(let i=-35;i<35;i+=5)flat(bay,lines,edge-2.5,i+1.5,.09,3,.036);
  const parking=place(traffic.sign('parking'),lastRoad,finish,edge+.55,!two);

  // Roadside landmarks for orientation. These are schematic models.
  function landmark(rd,d,reverse,title,color){
    const gateway=group(rd,d,edge+3.8,reverse);
    gateway.rotation.y-=.76;
    box(gateway,0xe1e1da,0,2.3,0,7.6,4.6,.34);
    box(gateway,0x596a7a,0,.48,0,8,.95,.58);
    const tex=paint(768,256,c=>{
      c.fillStyle=color;c.fillRect(0,0,768,256);
      c.strokeStyle='#ffffff';c.lineWidth=4;c.strokeRect(12,12,744,232);
      c.fillStyle='#ffffff';c.font='bold 82px sans-serif';c.textAlign='center';
      c.fillText(title,384,158,700);
    });
    put(new T.Mesh(new T.PlaneGeometry(7.6,2.52),mat(0xffffff,{map:tex})),0,3.3,.19,0,gateway);
    caster(gateway);
  }
  if(two)landmark('link',market,true,'济南智慧农贸城','#195d4a');
  else {
    landmark('main',schoolGate,true,'交通技校','#1d5f85');
    landmark('link',red,false,'前方路口','#af2725');
    place(traffic.sign('bus'),'main',school+9,edge+.55,true);
  }
  for(const {step,rd,reverse,sign,d} of markers){
    if(step.diamond){
      // Each carriageway has two advance rows before the shared zebra.
      const second=d-sign*(step.goal-step.checkAt);
      for(const row of [second-sign*28,second]){
        const g=group(rd,row,0,reverse);
        for(const x of [4.2,7.8])flat(g,diamond,x,0,1.25,3.2,.034);
      }
      place(traffic.sign('cross'),rd,second+sign*15,edge+.5,reverse);
    }else if(step.type==='cross'){
      zebra(rd,d,reverse,true,true);
      place(traffic.sign('cross'),rd,d-sign*28,edge+.5,reverse);
    }else if(step.type==='slow'){
      const bus=step.clip===11;
      place(traffic.sign(bus?'bus':'school'),rd,d,edge+.5,reverse);
      board(rd,d-sign*13,reverse,bus?'公交站':'学校区域','考试路段');
      if(bus){
        const stop=group(rd,d+9*sign,edge+1.6,reverse);
        box(stop,0x327473,0,3.1,0,2.9,.21,7.8);
        for(const z of [-3.45,3.45])box(stop,0x697889,.9,1.5,z,.18,3,.18);
        box(stop,0xcee2de,.82,1.78,0,.13,2.02,6.6);
        box(stop,0x347777,.3,.65,0,.82,.16,5.5);
        caster(stop);
      }
    }else if(step.type==='junction'){
      for(const x of [4.2,7.8])flat(group(rd,d-sign*45,0,reverse),arrow,x,0,1.3,5,.033);
    }
  }
  const hero=traffic.car(0xe8eef5),slow=traffic.car(0xd25239),ped=traffic.walker(0xf7ad48);
  const cars=[0x44648a,0xe6ebef,0x9a4240,0x475260].map(c=>traffic.car(c));
  root.add(hero,slow,ped,...cars);
  for(const [i,color] of [0x469da2,0xf4e7bf].entries()){
    const person=place(traffic.walker(color),firstRoad,origin+(two?1:-1)*(8+i),edge+1.06,!two);
    person.position.y=.16;
  }
  function move(o,p,rot=0){
    o.position.set(p.x,0,p.z);o.rotation.y=p.a+rot;
  }
  let lastX=Infinity,lastZ=Infinity;
  function render(state,p,outside){
    const {step,s,t}=state;
    if(abs(p.x-lastX)+abs(p.z-lastZ)>12){
      for(const o of cityBlocks)o.visible=(p.x-o.position.x)**2+(p.z-o.position.z)**2<238**2;
      lastX=p.x;lastZ=p.z;
    }
    hero.visible=outside;move(hero,p);
    bay.visible=parking.visible=!two||s>plan.bends.at(-1).start-100;
    for(const l of lights)l.object.userData.set(l.tag==='left'&&step?.signal?state.light:'green');
    slow.visible=!!step&&(step.type==='pass'||step.returning||s>plan.pass-100&&s<plan.pass);
    if(slow.visible)move(slow,pose(state.carS,5.4));
    ped.visible=!!step?.walker;
    if(ped.visible){
      const cross=segment(step.goal);
      move(ped,cross.point(step.goal,state.pedX),PI/2);
      ped.userData.walk(state.pedX*4);
    }
    // Reserve the whole approach to each U-turn for TrafficFlow. Background
    // cars drive only on the opposite carriageway outside these openings.
    const part=segment(s);
    cars.forEach((o,i)=>{
      o.visible=false;
      if(!part.rd)return;
      const phase=(i*91+210-t*7.7-s)%364;
      const at=s+(phase+364)%364-155;
      if(at<part.start+45||at>part.end-48)return;
      if(plan.turns.some(b=>at>b.u-280&&at<b.back+100))return;
      if(steps.some(st=>st.type==='cross'&&abs(st.goal-at)<28))return;
      o.visible=true;
      move(o,part.point(at,i%2?-4.2:-7.8),PI);
    });
  }
  return {root,render};
};
