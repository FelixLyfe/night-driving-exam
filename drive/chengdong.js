'use strict';
(() => {
  // Schematic geometry, in metres. +x east, +z south. Approximate street
  // spacing checked against © OpenStreetMap contributors, not a GPS track.
  const {PI,sin,cos,atan2}=Math;
  const width=976, median=2.4;
  const edge={east:12.6,bank:11.65,cross:9.5};
  const bankJunction=[448,11],solidLength=22;
  // Positions on Chuangye Road are measured from its east end in both runs.
  const landmarks={school:190,crossing:345,junction:535,bus:742};
  const slowBefore=54,slowAfter=32;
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
    // Straight driving and passing may be called in either order on site.
    // Keep one repeatable sequence and the existing drill/history indices.
    add(0,0,1,'起步','start',-1,{cue:A?'清源大街南行，先看左后方':'河岸起点窄，注意过往车辆'});
    add(50,230,2,'直线行驶','straight',0,{cue:A?'看远处车道线，保持居中':'河岸直道居中，留意弯道'});
    if(A) add(290,414,5,'丁字路口直行','junction',0,{cue:'绿化带缺口，注意支路来车'});
    add(447,580,3,'向左变道','lane',-1,{cue:A?'进左车道，准备在缺口掉头':'河岸弯道前观察左后方'});
    if(A) add(676,810,4,'人行横道','cross',0,{signal:true,cue:'南行信号灯，留意斑马线'});
    const turnIndex=steps.length;
    add(u-130,u,12,'绿化带掉头','turn',-1,{until:back,uturn:true,
      cue:A?'网状线前缺口，观察对向车':'花坛前缺口，观察对向车'});
    if(A) add(back+60,back+205,4,'人行横道','cross',0,{signal:true,cue:'北返同一横道，重新看灯'});
    else add(back+50,back+495,13,'弯道会车','meet',0,{cue:'河岸弯道，留意对向来车'});
    if(A) add(back+477,back+601,5,'丁字路口直行','junction',0,{cue:'北返经支路，再次减速观察'});
    const pass=back+(A?642:517);
    // On 6B the passing lane crosses the riverside junction. Allow for the
    // 4 m marking tiles and the 22 m lane change from 20 m behind the car.
    const junction=back+tip-bankJunction[0],clearance=bankJunction[1]+solidLength+5;
    const passMax=A?pass+214:junction-clearance;
    const returnStart=A?pass+235:junction+clearance;
    add(pass,pass+118,9,'向左超车','pass',-1,{cue:A?'清源大街北行，看左后车距':'超车后沿左车道直行过路口',
      ...(!A&&{returnAfter:returnStart})});
    add(returnStart,returnStart+65,10,'返回原车道','lane',1,{returning:true,cue:'看右后车距，安全后再返道'});
    add(back+tip-310,back+tip-225,3,'向左变道','lane',-1,{cue:'进左车道，准备转入创业路'});
    const crossIndex=steps.length;
    add(left-180,left,6,'路口左转','turn',-1,{signal:true,until:west+19,
      cue:A?'转入创业路，先留意学校':'转入创业路，先留意公交站'});
    const points=[
      [landmarks.school,7,'学校区域','slow','学校蓝牌前点刹，全段低速'],
      [landmarks.crossing,4,'人行横道','cross','第二个菱形附近点刹让行'],
      [landmarks.junction,5,'路口直行','junction','直行箭头前点刹，左右观察'],
      [landmarks.bus,11,'公共汽车站','slow','公交站牌前点刹，注意行人']
    ];
    for(const [d,clip,name,type,cue] of A?points:points.reverse()){
      const goal=west+(A?d:width-d);
      add(goal-103,goal,clip,name,type,0,{walker:type==='cross',cue});
    }
    const merge=west+(A?776:821);
    add(merge,west+872,null,'向右变道','lane',1,{autonomous:true,
      cue:A?'见右转蓝牌，自主向右变道':'驶离学校后自主向右变道'});
    add(west+888,right,8,'路口右转','turn',1,{until:endTurn,cue:'右转时礼让行人和直行车'});
    const parkIndex=steps.length;
    add(stop-112,stop,14,'靠边停车','park',1,{cue:A?'河岸停车带较窄，缓慢靠边':'过取水点，留意右侧停车区'});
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
    return {route,steps,ranges,pose,locate,u,back,left,west,right,endTurn,tail,origin,tip,first,last,stop,end,
      blueSign:A?merge-west+36:width-(merge-west+36),
      parked:parked(last),initial:parked(first),pass,passMax,
      limitAt:s=>slow.some(i=>s>=i.goal-slowBefore&&s<i.goal+slowAfter)?30:40,
      wheel:s=>s>=u&&s<back?-110:s>=left&&s<west+19?-60:s>=right&&s<endTurn?76:0};
  }
  window.Chengdong={street,edge,median,width,bankJunction,solidLength,landmarks,slowBefore,slowAfter,
    tracks:{'6A':make('6A'),'6B':make('6B')}};
})();
