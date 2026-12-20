'use strict';
// Build the same physical streets for both legs of a round trip. Roadside
// objects use street coordinates, while the driving prompts use trip distance.
window.createRouteDistrict=function({T,root,plan,cityBlocks,box,mat,put,flat,lines,place,section,
  sideStreet,board,zebra,traffic,light,lights,fittings,arrow,caster,paint,paving,bendArrow}){
  const {route,tip,reach,finish,origin,street,pose,edge,segment,steps}=plan;
  const two=route==='2';
  const {PI,abs}=Math;
  const group=(rd,d,offset=0,reverse=false)=>place(new T.Group(),rd,d,offset,reverse);
  const markers=steps.filter(step=>['cross','slow','junction'].includes(step.type)).map(step=>{
    const {rd,reverse,sign,from,start}=segment(step.goal);
    return {step,rd,reverse,sign,d:from+(step.goal-start)*sign};
  });
  function road(rd,to,intersections,opening){
    const exits=intersections.map(d=>[d,18]);
    const gaps=opening?[...exits,[opening+4,15]]:exits;
    const clearings=[];
    if(two&&rd==='link')clearings.push([932,-1]);
    if(!two&&rd==='main')clearings.push([425,-1]);
    for(const m of markers){
      if(m.rd!==rd)continue;
      if(m.step.type==='cross')gaps.push([m.d,5]);
      if(m.step.clip===11)clearings.push([m.d+9*m.sign,m.sign]);
    }
    for(let x=-256;x<to;x+=128)section(rd,x,x+128,gaps,exits,clearings);
    if(!opening)return;
    place(traffic.sign('uturn'),rd,opening-64,1.6);
    const island=group(rd,opening+14);
    const yellow=mat(0xffc546);
    for(let i=-2;i<=2;i++){
      const stripe=flat(island,yellow,0,i*1.3,.16,5.3,.033);
      stripe.rotation.z=PI/3;
    }
  }
  road('main',tip+380,[0,tip+44],tip);
  road('link',reach+350,two?[0,990,1530]:[0,reach],two?reach:0);
  if(!two)road('exit',1280,[0,990]);
  fittings.finish(root);
  sideStreet('main',tip+44,290,true);
  if(two){
    sideStreet('link',990,240,true);
    sideStreet('link',1530,240,true);
  }else sideStreet('exit',990,240,true);
  // A turn starts 22 m before the centre of the intersection. The stop
  // line is upstream of the zebra. The lamps face only the inbound carriageway.
  function junction(rd,d){
    zebra(rd,d-19);
    zebra(rd,d+19,true);
  }
  junction('main',0);junction('link',0);
  if(two)junction('link',990);
  else {junction('link',reach);junction('exit',0);}
  const apron=group('main',-12,two?-12:reach-12);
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
  light(two?'link':'main',-17,true,'left');
  light(two?'main':'link',two?-17:reach+17,two,'right');
  board('main',origin+13,false,route+' 号线',two?'起点 · 终点':'考试起点');
  board('main',tip-126,false,two?'福安路方向':'世纪大道方向','前方掉头',true);
  board('main',125,true,two?'福康路 →':'← 创业路','清照大街 ↑',true);
  if(two){
    board('link',reach-100,false,'福康路','前方掉头',true);
    board('link',135,true,'← 清照大街','福康路 ↑',true);
  }else board('link',reach-113,false,'清平大街 →','创业路 ↑',true);
  const finalRoad=two?'main':'exit';
  const bay=group(finalRoad,finish+35);
  flat(bay,mat(0x53eed1,{transparent:true,opacity:.22}),edge-1.26,0,2.48,70,.033);
  for(let i=-35;i<35;i+=5)flat(bay,lines,edge-2.5,i+1.5,.09,3,.036);
  const parking=place(traffic.sign('parking'),finalRoad,finish,edge+.55);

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
  if(two)landmark('link',932,true,'济南智慧农贸城','#195d4a');
  else {
    landmark('main',425,true,'济南工程职业技术学院','#8c4330');
    board('main',471,false,'交通技校','公交站');
  }
  for(const {step,rd,reverse,sign,d} of markers){
    if(step.type==='cross'){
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
      for(const x of [4.2,7.8])flat(group(rd,d-45),arrow,x,0,1.3,5,.033);
    }
  }
  const hero=traffic.car(0xe8eef5),slow=traffic.car(0xd25239),ped=traffic.walker(0xf7ad48);
  const cars=[0x44648a,0xe6ebef,0x9a4240,0x475260].map(c=>traffic.car(c));
  root.add(hero,slow,ped,...cars);
  for(const [i,color] of [0x469da2,0xf4e7bf].entries()){
    const person=place(traffic.walker(color),'main',origin+8+i,edge+1.06);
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
