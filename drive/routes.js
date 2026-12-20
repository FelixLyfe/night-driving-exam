'use strict';
(() => {
  // Schematic metre coordinates from the junction on Qingzhao Street.
  // North is -z, east is +x. The videos give manoeuvre order, not GPS fixes.
  const {sin,cos,PI,atan2}=Math;
  const {tracks,median}=Chengdong;
  const radius=22,inner=1.8,outer=5.4,edge=12.6;
  const offset=lane=>median+lane;
  function make(route){
    const two=route==='2',origin=two?165:350,tip=two?716:1330;
    const reach=two?1380:395,finish=two?origin:730;
    const roads={
      main:{name:'清照大街',x:0,a:0,outbound:'向北',inbound:'向南'},
      link:{name:two?'福康路':'创业路',x:0,a:two?PI/2:-PI/2,outbound:two?'向西':'向东',inbound:'向东'}
    };
    if(!two)roads.exit={name:'清平大街',x:reach,a:PI,outbound:'向南'};
    function street(rd,d,r=0,reverse=false){
      const {x,a}=roads[rd],h=reverse?a+PI:a;
      return {x:x-d*sin(a)+r*cos(h),z:-d*cos(a)-r*sin(h),a:h};
    }
    const segments=[],bends=[],turns=[],straights=[];
    let length=0;
    function add(item,metres){
      item.start=length;
      length+=metres;
      item.end=length;
      segments.push(item);
      return item;
    }
    function line(rd,from,to){
      const reverse=to<from,sign=reverse?-1:1;
      const part=add({rd,reverse,from,to,sign},Math.abs(to-from));
      part.at=d=>part.start+(d-from)*sign;
      part.point=(s,x)=>street(rd,from+(s-part.start)*sign,x,reverse);
      straights.push(part);
      return part;
    }
    function turn(lineIn,dir,target){
      const left=dir===-1,uturn=!target;
      const A=street(lineIn.rd,lineIn.to,0,lineIn.reverse);
      const label=uturn?'掉头':(left?'左转进入':'右转进入')+roads[target].name;
      // Use the two tangent distances of the car's lane, including the
      // offset when leaving an inner lane for the outer lane on a left turn.
      const along=radius-dir*offset(outer),across=radius-dir*offset(left?inner:outer);
      const r=median+(inner+outer)/2;
      const bend=add({dir,label,uturn},uturn?PI*r:PI*(along+across)/4);
      bends.push(bend);
      if(uturn){
        bend.u=bend.start;bend.back=bend.end;
        turns.push(bend);
        bend.point=s=>{
          const f=(s-bend.start)/r;
          const p=street(lineIn.rd,lineIn.to,(inner-outer)/2+r*cos(f),lineIn.reverse);
          return {x:p.x-r*sin(f)*sin(A.a),z:p.z-r*sin(f)*cos(A.a),a:A.a+f};
        };
      }else{
        const dest=street(target,radius,offset(outer));
        const start=street(lineIn.rd,lineIn.to,offset(left?inner:outer),lineIn.reverse);
        bend.point=s=>{
          const f=PI/2*(s-bend.start)/(bend.end-bend.start);
          const side=dir*across*(1-cos(f)),forward=along*sin(f);
          return {x:start.x+side*cos(A.a)-forward*sin(A.a),
            z:start.z-side*sin(A.a)-forward*cos(A.a),
            a:A.a-dir*atan2(across*sin(f),along*cos(f))};
        };
        const end=bend.point(bend.end);
        if(Math.hypot(end.x-dest.x,end.z-dest.z)>.01)throw Error('道路连接异常 '+route);
      }
      return bend;
    }
    const outward=line('main',origin,tip);
    const first=turn(outward,-1);
    const south=line('main',tip,radius);
    const corner=turn(south,two?1:-1,'link');
    const link=line('link',radius,two?reach:reach-radius);
    const far=turn(link,two?-1:1,two?null:'exit');
    const returning=two?line('link',reach,radius):null;
    const last=two?turn(returning,-1,'main'):far;
    const tail=line(two?'main':'exit',radius,finish+70);
    const stop=tail.at(finish),end=tail.end;
    const segment=s=>segments.find(v=>s<v.end)||tail;
    const straight=s=>straights.find(v=>s<=v.end)||tail;
    function pose(s,lane=outer){
      return {...segment(s).point(s,offset(lane)),s};
    }
    function locate(s){
      const part=segment(s);
      if(part.label)return part.label;
      const road=roads[part.rd];
      return road.name+' · '+(part.reverse?road.inbound:road.outbound);
    }
    function trafficPose(car){
      const oncoming=car.kind==='oncoming';
      const road=straight(oncoming?car.u:car.origin);
      const p=road.point(car.s,offset(car.lane)*(oncoming?-1:1));
      if(oncoming)p.a+=PI;
      return p;
    }
    const steps=[];
    function task(start,goal,clip,name,type,dir=0,extra={}){
      const i=steps.length;
      steps.push({start,goal,clip,name,type,dir,i,...extra});
      return i;
    }
    const lane=(start,goal)=>task(start,goal,3,'向左变道','lane',-1);
    const slow=(road,d,bus=false)=>task(road.at(d)-106,road.at(d),bus?11:7,bus?'公共汽车站':'学校区域','slow');
    const zebra=(road,d,walker=false)=>task(road.at(d)-100,road.at(d),4,'人行横道','cross',0,{walker});
    function bend(b,advance,suffix=''){
      const left=b.dir===-1;
      return task(b.start-advance,b.start,b.uturn?12:left?6:8,
        b.uturn?'绿化带掉头'+suffix:left?'路口左转':'路口右转','turn',b.dir,
        {until:b.end,uturn:b.uturn,signal:left&&!b.uturn,exitLane:outer});
    }
    const pass=two?south.start+48:245;
    function overtake(){
      task(pass,pass+118,9,'向左超车','pass',-1);
      task(pass+235,pass+323,10,'返回原车道','lane',1,{returning:true});
    }
    task(0,0,1,'起步','start',-1);
    task(50,210,2,'直线行驶','straight');
    if(!two)overtake();
    lane(first.start-(two?308:336),first.start-182);
    const firstTurn=bend(first,135,two?' · 北端':'');
    if(two)overtake();
    slow(south,two?222:898,true);
    if(!two){
      slow(south,656);
      lane(south.at(500),south.at(334));
    }
    const cornerIndex=bend(corner,two?143:192);
    if(two){
      zebra(link,248,true);
      slow(link,580);
      task(link.at(846),link.at(990),5,'路口直行','junction');
      lane(link.at(1014),link.at(1110));
      zebra(link,1226);
      bend(far,117,' · 西端');
      zebra(returning,1164);
      lane(returning.at(937),returning.at(803));
      zebra(returning,650,true);
      zebra(returning,330);
      bend(last,187);
    }else{
      bend(far,163);
      zebra(tail,336,true);
    }
    const parkIndex=task(stop-(two?99:145),stop,14,'靠边停车','park',1);
    const ranges={all:[0,end],lane:[1,steps[firstTurn].start],
      pass:[two?firstTurn:2,steps[cornerIndex].start],
      cross:[cornerIndex,steps[parkIndex].start],park:[parkIndex,end]};
    const slowPoints=steps.filter(step=>['slow','cross','junction'].includes(step.type));
    const parked=edge-median-1.18;
    return {route,roads,street,edge,segments,bends,turns,segment,origin,tip,reach,finish,
      steps,ranges,pose,locate,trafficPose,roadEnd:s=>straight(s).end,
      u:first.u,back:first.back,stop,end,pass,passMax:pass+205,initial:parked,parked,
      limitAt:s=>slowPoints.some(i=>s>=i.goal-54&&s<i.goal+32)?30:40,
      wheel:s=>{const b=segment(s);return b.uturn?-110:b.dir?b.dir*68:0;}};
  }
  tracks['3']=make('3');
  tracks['2']=make('2');
})();
