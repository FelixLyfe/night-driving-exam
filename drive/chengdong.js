'use strict';
(() => {
  // Schematic geometry, in metres. +x east, +z south. Approximate street
  // spacing checked against © OpenStreetMap contributors, not a GPS track.
  const {PI,sin,cos,atan2}=Math;
  const width=976, median=2.4;
  const edge={east:12.6,bank:11.65,cross:9.5};
  const bankJunction=[448,11],solidLength=22;
  const parked=road=>edge[road]-median-1.18;
  // Arc-length sampling keeps the car and the lane markings aligned through
  // the shallow reverse curve along the east bank of the Xiuyuan River.
  const bank=[{x:-width,z:0,a:0}];
  for(let i=1;i<=1800;i++){
    const f=Math.max(0,Math.min(1,(i-637)/604));
    const a=-.662*sin(PI*f)**2,prev=bank[i-1];
    bank.push({x:prev.x-sin(a),z:prev.z-cos(a),a});
  }
  function center(d){
    if(d<=0)return {x:-width,z:-d,a:0};
    const i=Math.min(1799,Math.floor(d)),p=bank[i],q=bank[i+1];
    return {x:p.x+(q.x-p.x)*(d-i),z:p.z+(q.z-p.z)*(d-i),a:p.a+(q.a-p.a)*(d-i)};
  }
  // East is measured southward, bank northward and cross westward.
  function street(road,d,r=0,back=false){
    const p=road==='east'?{x:0,z:d,a:PI}:road==='bank'?center(d):{x:-d,z:0,a:PI/2};
    if(back)p.a+=PI;
    p.x+=r*cos(p.a);p.z-=r*sin(p.a);
    return p;
  }
  function make(route){
    const A=route==='6A',first=A?'east':'bank',last=A?'bank':'east';
    const origin=A?245:160,tip=A?1260:1190;
    const u=tip-origin,back=u+PI*(median+3.6);
    // Left turn connects the inner lanes. The tighter right turn exits in
    // the middle lane. Use the actual arc lengths rather than square corners.
    const left=back+tip-19,west=left+34-19,right=west+width-21;
    const endTurn=right+22,tail=endTurn-21,stop=tail+(A?160:245),end=stop+70;
    function pose(s,lane=5.4){
      if(s<u)return street(first,origin+s,median+lane);
      if(s<back){
        const f=(s-u)/(back-u)*PI;
        const p=street(first,tip,-1.8+(median+3.6)*cos(f)),h=(median+3.6)*sin(f);
        p.x-=h*sin(p.a);p.z-=h*cos(p.a);p.a+=f;
        return p;
      }
      if(s<left)return street(first,tip-(s-back),median+lane,true);
      function orient(x,z,a){return A?{x,z,a}:{x:-width-x,z:-z,a:a+PI};}
      if(s<west+19){
        const f=(s-left)*PI/68;
        return orient(-19+23.2*cos(f),19-20.8*sin(f),atan2(23.2*sin(f),20.8*cos(f)));
      }
      if(s<right)return street('cross',A?s-west:width-s+west,lane,!A);
      if(s<endTurn){
        const f=(s-right)*PI/44;
        return orient(-width+21-13.2*sin(f),-21+15.6*cos(f),atan2(13.2*cos(f),15.6*sin(f)));
      }
      return street(last,s-tail,median+lane);
    }
    const steps=[];
    const add=(start,goal,clip,name,type,dir=0,extra={})=>{
      steps.push({start,goal,clip,name,type,dir,i:steps.length,...extra});
    };
    add(0,0,1,'起步','start',-1);
    add(50,230,2,'直线行驶','straight');
    if(A) add(290,414,5,'丁字路口直行','junction');
    add(447,580,3,'向左变道','lane',-1);
    if(A) add(676,810,4,'人行横道','cross',0,{signal:true});
    const turnIndex=steps.length;
    add(u-130,u,12,'绿化带掉头','turn',-1,{until:back,uturn:true});
    if(A) add(back+60,back+205,4,'人行横道','cross',0,{signal:true});
    else add(back+50,back+495,13,'弯道会车','meet');
    if(A) add(back+477,back+601,5,'丁字路口直行','junction');
    const pass=back+(A?642:517);
    // On 6B the passing lane crosses the riverside junction. Allow for the
    // 4 m marking tiles and the 22 m lane change from 20 m behind the car.
    const junction=back+tip-bankJunction[0],clearance=bankJunction[1]+solidLength+5;
    const passMax=A?pass+214:junction-clearance;
    const returnStart=A?pass+235:junction+clearance;
    add(pass,pass+118,9,'向左超车','pass',-1,A?{}:{returnAfter:returnStart});
    add(returnStart,returnStart+65,10,'返回原车道','lane',1,{returning:true});
    add(back+tip-310,back+tip-225,3,'向左变道','lane',-1);
    const crossIndex=steps.length;
    add(left-180,left,6,'路口左转','turn',-1,{signal:true,until:west+19});
    const points=[[190,7,'学校区域','slow'],[345,4,'人行横道','cross'],[535,5,'路口直行','junction'],[742,11,'公共汽车站','slow']];
    for(const [d,clip,name,type] of A?points:points.reverse()){
      const goal=west+(A?d:width-d);
      add(goal-103,goal,clip,name,type,0,{walker:type==='cross'});
    }
    add(west+(A?776:821),west+872,17,'向右变道','lane',1);
    add(west+888,right,8,'路口右转','turn',1,{until:endTurn});
    const parkIndex=steps.length;
    add(stop-112,stop,14,'靠边停车','park',1);
    const ranges={all:[0,end],lane:[1,u-130],pass:[turnIndex,left-180],cross:[crossIndex,stop-112],park:[parkIndex,end]};
    function locate(s){
      const firstName=A?'清源大街':'绣源河东岸',lastName=A?'绣源河东岸':'清源大街';
      if(s<u)return firstName+(A?' · 向南':' · 向北');
      if(s<back)return A?'经十东路方向':'世纪大道方向';
      if(s<left)return firstName+(A?' · 向北':' · 向南');
      if(s<west+19)return '左转进入创业路';
      if(s<right)return '创业路'+(A?' · 向西':' · 向东');
      return lastName+(A?' · 向北':' · 向南');
    }
    const slow=steps.filter(i=>['slow','cross','junction'].includes(i.type));
    return {route,steps,ranges,pose,locate,u,back,left,west,right,endTurn,tail,tip,first,last,stop,end,
      parked:parked(last),initial:parked(first),pass,passMax,
      limitAt:s=>slow.some(i=>s>=i.goal-54&&s<i.goal+32)?30:40,
      wheel:s=>s>=u&&s<back?-110:s>=left&&s<west+19?-60:s>=right&&s<endTurn?76:0};
  }
  window.Chengdong={street,edge,median,width,bankJunction,solidLength,tracks:{'6A':make('6A'),'6B':make('6B')}};
})();
