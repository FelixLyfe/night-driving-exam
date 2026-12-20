'use strict';
(() => {
  // Schematic metre coordinates from the junction on Qingzhao Street.
  // North is -z, east is +x. The diagrams give order, not GPS fixes.
  const northStop=1140,southStop=772,northTip=1330,southTip=950;
  const {sin,cos,PI,atan2}=Math;
  const {tracks,median}=Chengdong;
  const radius=22,inner=1.8,outer=5.4,edge=12.6;
  const offset=lane=>median+lane;
  function make(route){
    const two=route==='2',B=route==='3B';
    const origin=two?165:B?southStop:northStop,tip=two?716:northTip;
    const reach=two?1380:395,finish=two?origin:B?northStop:southStop;
    const firstRoad=B?'exit':'main',lastRoad=two||B?'main':'exit';
    // Street coordinates shared by driving prompts and their 3D landmarks.
    const middle=760,advance=52,zebraOffset=19; // Second diamond before the central crossing.
    const landmarks=two?{middle,market:600}:{red:126,gap:reach-126,school:374,schoolGate:242};
    const roads={
      main:{name:'清照大街',x:0,a:0,outbound:'向北',inbound:'向南'},
      link:{name:two?'福康路':'创业路',x:0,a:two?PI/2:-PI/2,outbound:two?'向西':'向东',inbound:two?'向东':'向西'}
    };
    if(!two)roads.exit={name:'清平大街',x:reach,a:PI,outbound:'向南',inbound:'向北'};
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
    function turn(lineIn,dir,target,exitLane=outer){
      const left=dir===-1,uturn=!target;
      const A=street(lineIn.rd,lineIn.to,0,lineIn.reverse);
      const label=uturn?'掉头':(left?'左转进入':'右转进入')+roads[target].name;
      // Use the two tangent distances of the car's lane, including the
      // offset when leaving an inner lane for the outer lane on a left turn.
      const along=radius-dir*offset(exitLane),across=radius-dir*offset(left?inner:outer);
      const r=median+(inner+outer)/2;
      const bend=add({dir,label,uturn,exitLane},uturn?PI*r:PI*(along+across)/4);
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
        const west=B&&target==='link';
        const dest=street(target,west?reach-radius:radius,offset(exitLane),west);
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
    // Each route 3 run starts at the other run's stopping bay. The left
    // turn exits in the inner lane, leaving a real lane change before the right.
    const first=two?turn(line('main',origin,tip),-1):null;
    const approach=line(firstRoad,two?tip:origin,radius);
    const corner=turn(approach,two?1:-1,'link',two?outer:inner);
    const link=line('link',B?reach-radius:radius,two?reach:B?radius:reach-radius);
    const far=two?turn(link,-1):turn(link,1,lastRoad);
    const farTip=B?northTip:southTip;
    const returning=two?line('link',reach,radius):line(lastRoad,radius,farTip);
    const last=two?turn(returning,-1,'main'):turn(returning,-1);
    const tail=line(lastRoad,two?radius:farTip,finish+(two?70:-70));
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
    const selfLane=(marker,goal,dir,cue)=>task(marker-42,goal,null,dir<0?'自主向左变道':'自主向右变道','lane',dir,
      {autonomous:true,marker,cue});
    const slow=(road,d,bus=false,cue='点刹减速，左右观察')=>task(road.at(d)-106,road.at(d),bus?11:7,bus?'公共汽车站':'学校区域','slow',0,{cue});
    const zebra=(road,d,cue)=>task(road.at(d)-100,road.at(d),4,'人行横道','cross',0,{walker:true,cue});
    const junction=(road,d)=>task(road.at(d)-112,road.at(d),5,'路口直行','junction',0,
      {checkAt:road.at(d)-zebraOffset-8,cue:'点刹减速，左右观察'});
    function diamonds(road){
      const checkAt=road.at(middle)-advance;
      // Grade the approach at the second diamond, yield at the actual zebra.
      task(checkAt-100,road.at(middle)-zebraOffset,4,'人行横道','cross',0,
        {diamond:true,checkAt,walker:!road.reverse,cue:'第二个菱形前点刹，左右看'});
    }
    function bend(b,advance,suffix='',cue){
      const left=b.dir===-1;
      return task(b.start-advance,b.start,b.uturn?12:left?6:8,
        b.uturn?'绿化带掉头'+suffix:left?'路口左转':'路口右转','turn',b.dir,
        {until:b.end,uturn:b.uturn,signal:left&&!b.uturn,exitLane:b.exitLane,cue});
    }
    const pass=two?approach.start+48:B?168:196;
    function overtake(){
      task(pass,pass+118,9,'向左超车','pass',-1);
      task(pass+235,pass+323,10,'返回原车道','lane',1,{returning:true});
    }
    task(0,0,1,'起步','start',-1);
    task(50,two?210:B?148:178,2,'直线行驶','straight');
    let firstTurn,cornerIndex;
    if(two){
      lane(first.start-308,first.start-182);
      firstTurn=bend(first,135,' · 北端','观察对向车，安全再掉头');
      overtake();
      slow(approach,222,true,'站牌前点刹，左右观察');
      cornerIndex=bend(corner,143);
      diamonds(link);
      slow(link,1030,false,'限速 30，点刹左右看');
      lane(link.at(1076),link.at(1180));
      bend(far,126,' · 西端','观察对向车，安全再掉头');
      junction(returning,1240);
      diamonds(returning);
      selfLane(returning.at(landmarks.market),returning.at(460),-1,'见农贸城，观察后左变道');
      bend(last,187);
    }else{
      overtake();
      if(!B){
        slow(approach,510,true);
        slow(approach,landmarks.school,false,'留意公交站牌旁的学校区域');
        zebra(approach,landmarks.schoolGate,'交通技校旁，注意行人');
      }
      lane(approach.end-188,approach.end-122);
      firstTurn=cornerIndex=bend(corner,99);
      selfLane(link.at(B?landmarks.gap:landmarks.red),link.end-154,1,B?'首个花坛口，观察后右变道':'看到红牌，观察后右变道');
      bend(far,113);
      if(B){
        slow(returning,160,true);
        slow(returning,310);
        zebra(returning,460,'点刹减速，左右观察');
        slow(returning,634,true,'留意第二处公交站牌');
      }
      junction(returning,B?820:350);
      lane(last.start-362,last.start-218);
      bend(last,142,B?' · 北端':' · 南端','网状线前观察对向车');
    }
    const parkIndex=task(stop-(two?99:138),stop,14,'靠边停车','park',1);
    const ranges={all:[0,end],lane:[1,steps[firstTurn].start],
      pass:[two?firstTurn:2,steps[two?cornerIndex:parkIndex].start],
      cross:[cornerIndex,steps[parkIndex].start],park:[parkIndex,end]};
    const slowPoints=steps.filter(step=>['slow','cross','junction'].includes(step.type));
    const parked=edge-median-1.18;
    return {route,roads,street,edge,segments,bends,turns,segment,origin,tip,reach,finish,firstRoad,lastRoad,southTip,landmarks,zebraOffset,
      steps,ranges,pose,locate,trafficPose,roadEnd:s=>straight(s).end,
      u:turns[0].u,back:turns[0].back,stop,end,pass,passMax:pass+205,initial:parked,parked,
      limitAt:s=>slowPoints.some(i=>s>=(i.checkAt??i.goal)-54&&s<i.goal+32)?30:40,
      wheel:s=>{const b=segment(s);return b.uturn?-110:b.dir?b.dir*68:0;}};
  }
  tracks['3']=make('3');
  tracks['3B']=make('3B');
  tracks['2']=make('2');
})();
