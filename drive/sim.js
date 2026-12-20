'use strict';
(() => {
  // These distances and deductions describe this training route only.
  const course=[
    // start, goal, spoken prompt, name, action, direction
    [0,0,1,'起步','start',-1],
    [46,198,2,'直线行驶','straight'],
    [200,324,3,'向左变道','lane',-1],
    [342,422,4,'人行横道','cross'],
    [480,612,5,'路口直行','light'],
    [695,848,6,'路口左转','turn',-1],
    [995,1214,7,'学校区域','slow'],
    [1240,1335,17,'向右变道','lane',1],
    [1342,1446,8,'路口右转','turn',1],
    [1550,1690,9,'向左超车','pass',-1],
    [1860,1970,10,'返回原车道','lane',1],
    [2000,2115,11,'公共汽车站','slow'],
    [2195,2320,3,'向左变道','lane',-1],
    [2340,2480,12,'路口掉头','turn',-1],
    [2570,2810,13,'会车','meet'],
    [2900,3000,14,'靠边停车','park',1]
  ].map(([start,goal,clip,name,type,dir=0],i)=>({start,goal,clip,name,type,dir,i}));
  const ranges={all:[0,3100],lane:[1,342],cross:[3,1550],pass:[9,2900],park:[15,3100]};
  const limitAt=s=>(s>=370&&s<=474)||(s>=1150&&s<=1260)||(s>=2080&&s<=2170)?30:40;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const curve=x=>x*x*(3-2*x);
  // Keep fractional speeds for movement, but grade what the driver can see.
  const speedReading=value=>value>0?Math.max(1,Math.round(value)):0;
  // Treat accumulated frame times at a timer boundary identically across refresh rates.
  const timeEpsilon=1e-8;
  // Pedal rates are changes in km/h per second of simulation time.
  const tapTime=.24, fullBrake=.72, fullGas=1.25;
  const ramp=(value,from,to)=>curve(clamp((value-from)/(to-from),0,1));
  const wheelAngle=s=>s>=848&&s<872?-62:s>=1446&&s<1474?70:s>=2480&&s<2500?-110:0;
  // Start a drill in the lane reached by the preceding manoeuvres.
  function entryLane(steps,i,u,initial){
    if(i===0)return initial;
    for(let j=i-1;j>=0;j--){
      const {type,dir,goal,uturn,exitLane}=steps[j];
      if(type==='turn'&&exitLane!=null)return exitLane;
      if(uturn||goal===u)return 5.4;
      if(type==='lane'||type==='pass')return dir<0?1.8:5.4;
    }
    return 5.4;
  }
  class DriveSession {
    static stepsFor(route){return window.Chengdong?.tracks[route]?.steps||course;}
    constructor(part,events,route,flow=new TrafficFlow(),options={}) {
      this.training=['learn','exam'].includes(options.training)?options.training:'practice';
      this.cruiseAllowed=this.training!=='exam'||options.examCruise===true;
      const track=this.track=window.Chengdong?.tracks[route];
      this.route=route;
      this.course=DriveSession.stepsFor(route);
      this.stop=track?.stop??3000;
      this.length=track?.end??3100;
      this.flow=flow;
      this.u=track?.u??2480;
      this.back=track?.back??2500;
      const focus=Number.isInteger(options.focus)?this.course[options.focus]:null;
      this.focus=focus?.i??null;
      const [i,end]=focus?[focus.i,this.course[focus.i+1]?.start??this.length]:(track?.ranges||ranges)[part];
      this.events=events;
      this.end=end;
      this.s=this.course[i].start;
      this.t=0;
      this.speed=i===0?0:23;
      this.cruiseSpeed=null;
      this.gear=i===0?'P':'D';
      this.hand=i===0;
      this.held=false;
      this.lane=entryLane(this.course,i,this.u,track?.initial??6.02);
      this.records=[];
      this.done=false;
      this.indicator=0;
      this.input={gas:false,brake:false};
      this.pedalTime=0;
      this.move=null;
      this.turn=0;
      this.look=0;
      this.light='red';
      this.carS=track?track.pass+87:1725;
      // A return-only drill begins after clearing the slow car and, on 6B,
      // the junction. Keep the car on the same side of that junction as usual.
      if(focus&&this.course[i-1]?.type==='pass')this.carS=Math.min(this.s-22,track?.passMax??1820);
      this.pedX=8.6;
      this.enter(i);
    }
    get score(){return Math.max(0,100-this.records.reduce((sum,r)=>sum+r.loss,0));}
    get displaySpeed(){return speedReading(this.speed);}
    get isUTurn(){return this.step.type==='turn'&&(this.step.uturn||this.step.goal===this.u);}
    get turnEnd(){return this.step.until??(this.isUTurn?this.back:goalEnd(this.step.i));}
    get hasWalker(){return this.step.type==='cross'&&!this.step.signal&&(!this.track||!!this.step.walker);}
    get returning(){return this.track?!!this.step.returning:this.step.i===10;}
    get needsGap(){return this.isUTurn||this.step.type==='lane'||this.step.type==='pass';}
    get nearTurn(){return !this.isUTurn||this.s>=this.u-30;}
    get watchingTraffic(){return this.needsGap&&!this.ready&&this.lookStart!=null&&this.t-this.lookStart<5-timeEpsilon;}
    get limit(){return (this.track?.limitAt||limitAt)(this.s);}
    get signalCountdown(){
      return this.training!=='exam'&&this.indicator&&!this.ready&&this.signalRemaining>0?this.signalRemaining:null;
    }
    get suggestedSpeed(){
      if(this.training==='exam')return null;
      const {type,signal}=this.step;
      if((signal||type==='light')&&this.timeAtLight!==null&&this.light==='red')return 0;
      if(this.hasWalker&&this.distance<=57&&this.pedX>-.9)return 0;
      if(type==='turn'&&this.s<this.turnEnd)return this.isUTurn?15:25;
      if(type==='park')return this.s>=this.stop?0:10;
      if(type==='start')return 15;
      return Math.min(30,this.limit);
    }
    get distance(){
      if(this.step.type==='park'&&this.s>=this.stop)return Math.max(0,this.length-this.s);
      return Math.max(0,(this.step.type==='pass'?this.carS:this.step.goal)-this.s);
    }
    enter(i) {
      this.step=this.course[i];
      if(this.track){
        // A drill can start on either side of any opening. Keep its stream
        // active until the step after the manoeuvre, including the arc.
        const turns=this.track.turns;
        if(turns?.length){
          const opening=turns.find(t=>t.back>this.step.start)??turns[turns.length-1];
          this.u=opening.u;
          this.back=opening.back;
        }
        this.light=this.step.signal?'red':'green';
        this.pedStart=null;this.pedX=10.1;
      }
      this.ready=false;
      this.committed=false;
      this.lookStart=null;
      this.observed=false;
      this.slowed=false;
      this.checked=false;
      this.startTime=this.t;
      this.timeAtLight=null;
      this.cancelSignal();
      this.record={stepIndex:i,name:this.step.name,issues:[],loss:0};
      this.records.push(this.record);
      this.flow.enter(this);
      this.events.speak(this.step.clip);
    }
    info(text){
      if(this.training!=='exam')this.events.notice(text);
    }
    correction(reason){
      if(reason.includes('手刹'))return '停稳后先拉手刹，再挂 P 挡。';
      if(reason.includes('3 秒'))return '灯亮满 3 秒再操作，重新打灯要重新计时。';
      if(reason.includes('转向灯'))return this.step.dir===1?'先开右灯。':'先开左灯。';
      if(reason.includes('观察'))return this.step.dir?'打灯后按「观察」。':'按「观察」查看周围。';
      if(reason.includes('转弯时'))return '入弯前先减至 '+(this.isUTurn?15:25)+' km/h 以内。';
      if(reason.includes('限速'))return '对照右上角限速牌，提前松油门、轻踩刹车。';
      if(reason.includes('减速'))return '提前点刹，车速控制在 30 km/h 以内。';
      if(reason.includes('保持车道'))return '直行时不用打方向，等下一条口令。';
      if(reason.includes('掉头'))return '在掉头口前 30 米内观察，等对向车通过再确认。';
      if(reason.includes('红灯'))return '提前减速，在停止线前停稳，等绿灯。';
      if(reason.includes('停车让行'))return '在斑马线前停车，等行人通过。';
      if(reason.includes('跟车'))return '留意前车，提前减速拉开距离。';
      if(reason.includes('车距')||reason.includes('邻车')||reason.includes('超车'))return '观察目标车道，等前后车距充足再打方向。';
      if(reason.includes('靠边')||reason.includes('停车区'))return '距停车区 30 米内向右靠边，在绿色区域刹停。';
      return '按口令打灯、观察，灯亮满 3 秒再确认方向。';
    }
    fault(reason,points=5) {
      if(this.record.issues.includes(reason))return;
      this.record.issues.push(reason);
      this.record.loss+=points;
      if(this.training==='exam')return;
      const tip=this.training==='learn'?'。'+this.correction(reason):'';
      this.events.notice(reason+'　−'+points+' 分'+tip,true);
    }
    cancelSignal(){this.indicator=0;this.since=this.t;}
    get signalRemaining(){
      // Ignore floating-point drift at 3 s. Round up while any time remains.
      return Math.max(0,Math.ceil((3-(this.t-this.since)-timeEpsilon)*10)/10);
    }
    signal(dir){
      if(this.ready&&this.step.type!=='start')return;
      if(this.step.dir&&!this.ready)this.observed=false;
      if(this.indicator===dir){this.cancelSignal();return;}
      this.indicator=dir;
      this.since=this.t;
    }
    release(){
      this.input.gas=this.input.brake=false;
      this.pedalTime=0;
    }
    toggleCruise(){
      if(!this.cruiseAllowed)return;
      if(this.cruiseSpeed!==null){
        this.cruiseSpeed=null;
        return;
      }
      if(this.input.brake)return this.info('请先松开刹车，再开启巡航');
      if(this.speed<=0||this.gear!=='D'||this.hand||this.held){
        return this.info('挂 D 挡起步后，可按当前车速巡航');
      }
      // Capture the exact speed, even if the driver is still holding gas.
      // Releasing that key later must not add a tap to the captured speed.
      this.release();
      this.cruiseSpeed=this.speed;
    }
    get cruiseSetting(){
      return this.cruiseSpeed===null?null:speedReading(this.cruiseSpeed);
    }
    adjustCruise(delta){
      if(!this.cruiseAllowed||this.cruiseSpeed===null)return;
      // Step from the displayed target, not the current road speed. An
      // untouched cruise setting retains its original fractional speed.
      const next=this.cruiseSetting+delta;
      if(next>=1&&next<=55)this.cruiseSpeed=next;
    }
    pedalRamp(age){
      return ramp(age,tapTime,this.input.brake?fullBrake:fullGas);
    }
    get pressure(){
      if(!this.input.brake&&!this.input.gas)return 0;
      return .24+.76*this.pedalRamp(this.pedalTime);
    }
    changeSpeed(delta){
      this.speed=clamp(this.speed+delta,0,55);
      // Capture a full stop when braking to a displayed zero, including
      // fractional remainders from a one-step tap at walking speed.
      if(this.input.brake&&this.speed<.5){
        this.speed=0;
        this.held=true;
      }
    }
    pedal(action,down){
      if(this.input[action]===down)return;
      const braking=action==='brake';
      if(!down){
        // Complete a short tap on key/finger up, even between renders.
        // A cancelled press never gets this adjustment.
        const remaining=Math.max(0,1-this.pedalTime/tapTime);
        this.changeSpeed(braking?-remaining:remaining);
        this.release();
        return;
      }
      if(braking){
        // Neither cruise nor the throttle re-engages on brake release.
        this.cruiseSpeed=null;
        this.input.gas=false;
        this.slowed=true;
        if(this.speed===0)this.held=true;
      }else{
        if(this.input.brake||this.gear!=='D'||this.hand)return;
        if(this.step.type==='start'&&!this.ready){
          this.checkSignal();
          this.ready=true;
          this.shift(5.4,this.track?22:12);
        }
        this.held=false;
      }
      this.input[action]=true;
      this.pedalTime=0;
    }
    driveSpeed(dt){
      const {gas,brake}=this.input;
      if(this.cruiseSpeed!==null&&!gas&&!brake){
        // Approach a new target or recover from a throttle override.
        // Reducing the target never counts as a graded brake press.
        const gap=this.cruiseSpeed-this.speed;
        this.speed+=clamp(gap,-2.4*dt,2.4*dt);
        return;
      }
      // Light rolling resistance makes it easier to keep a steady speed.
      let rate=-.68+.42*ramp(this.speed,2,10);
      if(gas||brake){
        // First 240 ms give one speed step. Hold longer for a smooth ramp.
        const age=this.pedalTime+dt/2;
        // The last few km/h need less braking force. On a straight, ease
        // off acceleration near cruising speed without enforcing a limit.
        const maximum=brake?8+16*ramp(this.speed,4,23):6.6-2.4*ramp(this.speed,20,32);
        rate=1/tapTime+(maximum-1/tapTime)*this.pedalRamp(age);
        if(brake){rate=-rate;this.slowed=true;}
        this.pedalTime+=dt;
      }
      this.changeSpeed(dt*rate);
    }
    command(action,down=true){
      if(this.done)return;
      if(action==='gas'||action==='brake')return this.pedal(action,down);
      if(!down)return;
      const dir=action==='left'?-1:1;
      switch(action){
        case 'cruise':this.toggleCruise();break;
        case 'cruiseUp':this.adjustCruise(1);break;
        case 'cruiseDown':this.adjustCruise(-1);break;
        case 'leftLight':this.signal(-1);break;
        case 'rightLight':this.signal(1);break;
        case 'look':
          this.lookStart=this.t;
          this.lookSide=this.step.dir||this.indicator;
          this.observed=!this.needsGap||this.ready||
            (this.nearTurn&&this.indicator===this.step.dir&&!this.flow.read(this).blocked);
          break;
        case 'gear':
          if(this.speed>0)return this.info('请先踩刹车，完全停稳再换挡');
          if(!this.held)return this.info('请先踩下刹车');
          if(this.step.type==='park'&&this.s>=this.stop&&this.gear==='D'&&!this.hand){
            this.fault('停车时未先拉手刹再挂 P 挡');
          }
          this.gear=this.gear==='P'?'D':'P';
          break;
        case 'hand':
          if(this.speed>0)return this.info('请先停稳再操作手刹');
          if(!this.held)return this.info('请先踩下刹车');
          this.hand=!this.hand;
          break;
        case 'left':case 'right':this.steer(dir);break;
      }
      this.checkEnd();
    }
    checkSignal(){
      if(this.indicator!==this.step.dir)this.fault('转向灯方向不符或未开启',10);
      else if(this.signalRemaining>0)this.fault('打灯不足 3 秒');
      this.checkObservation();
    }
    checkObservation(){
      if(!this.observed)this.fault(this.step.dir?'打灯后未观察周围':'未观察周围');
    }
    checkGap(){
      if(!this.nearTurn){
        this.info('先减速，到掉头口前 30 米内再观察确认');
        return false;
      }
      if(this.flow.read(this).blocked){
        this.observed=false;
        this.fault(this.isUTurn?'掉头未让对向来车':this.returning?'返回原车道时车距不足':
          this.step.type==='pass'?'超车时未避让邻车':'变道时未避让邻车',10);
        return false;
      }
      if(this.indicator!==this.step.dir||!this.observed){
        this.checkSignal();
        return false;
      }
      return true;
    }
    steer(dir){
      const {type}=this.step;
      if(type==='start'&&!this.ready)return this.info('起步时打左灯，观察后踩油门驶出');
      if(this.ready||this.move)return;
      if(!this.step.dir){
        this.fault('未按指令保持车道');
        return;
      }
      if(this.step.dir!==dir){this.fault('转向方向错误');return;}
      if(type==='park'&&this.s<this.stop-30)return this.info('距停车区 30 米内再向右靠边');
      if(this.needsGap&&!this.checkGap())return;
      this.checkSignal();
      this.ready=true;
      if(this.needsGap){this.lookStart=null;this.look=0;}
      if(type==='turn') {
        this.info(this.isUTurn?'已确认掉头，请保持低速并注意来车':'转向已确认，进入路口时辅助转弯');
      }else{
        const to=type==='park'?(this.track?.parked??6.02):dir<0?1.8:5.4;
        this.shift(to,type==='park'?10:22);
      }
    }
    shift(to,length){
      this.move={from:this.lane,to,length,at:this.s};
    }
    stopAt(s,message){
      this.cruiseSpeed=null;
      this.s=s;
      this.speed=0;this.held=true;
      this.release();
      if(message)this.fault(message,20);
    }
    checkEnd(){
      if(this.step.type==='park' && this.ready && !this.move && this.s>=this.stop && this.speed===0 && this.hand && this.gear==='P'){
        this.finish();
      }
    }
    finish(){
      if(this.done)return;
      this.done=true;
      this.cruiseSpeed=null;
      this.release();
      this.events.finish(this);
    }
    update(dt){
      if(this.done)return;
      this.t+=dt;
      const {i,type,goal,signal}=this.step;
      const walker=this.hasWalker;
      const uturn=this.isUTurn;
      const until=this.turnEnd;
      this.driveSpeed(dt);
      this.s+=this.speed*dt/3.6;
      const s=this.s;
      this.over=this.displaySpeed>this.limit?(this.over||0)+dt:0;
      if(this.over>1.1+timeEpsilon)this.fault('超过本段限速',10);
      this.flow.update(this,dt);
      if(this.needsGap&&!this.committed){
        if(!this.ready&&this.observed&&(!this.watchingTraffic||this.flow.read(this).blocked))this.observed=false;
        if(uturn&&this.ready){
          if(this.flow.read(this).blocked){
            this.ready=this.observed=false;
            this.info('对向车已接近，请刹停让行后重新观察');
          }else if(s>goal-5)this.committed=true;
        }
      }
      if(walker&&s>=goal-57){
        if(this.pedStart==null)this.pedStart=this.t;
        const curb=this.track?10.1:8.6;
        this.pedX=Math.max(-curb,curb-(this.t-this.pedStart)*1.38);
      }
      if(type==='light'||signal){
        if(this.timeAtLight===null&&(!signal||s>=goal-83))this.timeAtLight=this.t;
        if(this.timeAtLight!==null&&this.t-this.timeAtLight>=(signal?15:18)-timeEpsilon)this.light='green';
      }
      if(walker&&s>=goal-8&&this.pedX>-.9){
        this.stopAt(goal-8,'未停车让行，已辅助制动');
      }
      const line=goal-(signal&&type==='cross'?6:3);
      if((type==='light'||signal)&&s>=line&&this.light!=='green'){
        this.stopAt(line,'红灯前未停稳，已辅助制动');
      }
      if(type==='pass'&&!this.ready&&s>=this.carS-20){
        this.stopAt(this.carS-20,'未及时超车，已辅助制动');
      }
      const decisionLine=goal-(uturn?5:3);
      if((type==='lane'||type==='turn')&&!this.ready&&s>=decisionLine&&this.speed>0){
        // Normal turns check observation on steering. Only grade a missed
        // confirmation here, while the 8 m checkpoint still grades speed.
        if(type==='turn'&&!uturn)this.checkObservation();
        this.stopAt(decisionLine,uturn?'掉头前未确认来车，已辅助制动':
          this.step.autonomous?'未及时自主变道，已辅助制动':'未及时确认转向，已辅助制动');
      }
      if(type==='park'){
        const latest=this.stop+(this.track?35:50);
        if(!this.ready&&s>=latest)this.stopAt(latest,'未及时向右靠边，已辅助制动');
        if(s>=this.length)this.stopAt(this.length,'未在停车区内停稳，已辅助制动');
      }
      // Some approaches are judged at a road marking before the crossing.
      if(!this.checked&&s>=(this.step.checkAt??goal-8)&&['cross','slow','meet','light','junction'].includes(type)){
        this.checked=true;
        this.checkObservation();
        if((type==='cross'||type==='slow'||type==='junction')&&(!this.slowed||this.displaySpeed>30))this.fault('未按提示减速');
      }
      if(type==='turn'&&s>=goal-8&&s<=until&&this.displaySpeed>(uturn?15:25))this.fault('转弯时车速过快',10);
      if(type==='turn'&&s>=until){
        if(this.ready)this.cancelSignal();
        this.lane=this.step.exitLane??(uturn?5.4:this.lane);
      }
      if(uturn&&s>=goal-1&&s<until&&this.speed>15){
        if(this.displaySpeed>15||this.cruiseSetting>15)this.cruiseSpeed=null;
        this.speed=15;
      }
      this.turn=0;
      if(this.move){
        const m=this.move;
        const k=clamp((this.s-m.at)/m.length,0,1);
        this.lane=m.from+(m.to-m.from)*curve(k);
        this.turn=-(m.to-m.from)/m.length*6*k*(1-k)*.62;
        if(k>=1){this.move=null;this.cancelSignal();}
      }
      this.look=0;
      if(this.lookStart!=null&&this.t-this.lookStart<.95){
        const f=(this.t-this.lookStart)/.95;
        if(this.isUTurn&&!this.committed){
          const {car}=this.flow.read(this);
          const lateral=this.lane+(car?.lane??1.8)+(this.track?2*Chengdong.median:0);
          this.look=car?Math.max(.25,Math.atan2(lateral,car.s-s)):.42;
        }else if(this.needsGap&&!this.ready){
          const {gap}=this.flow.read(this);
          this.look=-this.lookSide*(Number.isFinite(gap)?Math.atan2(3.6,gap):2.78);
        }else this.look=this.lookSide?-this.lookSide*2.78:sinLook(f);
      }
      this.wheel=(this.track?.wheel||wheelAngle)(s)-this.turn*165;
      const passed=type==='pass'&&this.ready&&!this.move&&s>=this.carS+22&&s>=(this.step.returnAfter??0);
      if(this.focus!==null){
        if(type==='park')return this.checkEnd();
        if(type==='pass'){
          if(passed)this.finish();
        }else if(type==='start'||type==='lane'){
          if(this.ready&&!this.move)this.finish();
        }else if(s>=(type==='turn'?until:goal))this.finish();
        return;
      }
      if(this.s>=this.end&&type!=='park'&&!this.move)return this.finish();
      if(passed)this.enter(i+1);
      else if(type!=='pass'&&i+1<this.course.length&&this.s>=this.course[i+1].start&&!this.move)this.enter(i+1);
      this.checkEnd();
    }
    hint(){return this.guidance().text;}
    guidance(){
      if(this.training==='exam')return {text:'',action:null};
      const learn=this.training==='learn';
      const cue=(action,brief,detail)=>learn?{text:detail,action}:{text:brief,action:null};
      const {type,dir}=this.step;
      const side=dir<0?'左':'右';
      const lamp=dir<0?'leftLight':'rightLight';
      if(this.speed===0&&type==='park'&&this.s>=this.stop&&this.ready&&!this.move){
        if(!this.held)return cue('brake','先踩刹车','车辆已停稳，先点一下刹车保持制动。');
        if(!this.hand)return cue('hand','拉手刹','已停稳，点击「手刹」保持驻车。');
        if(this.gear!=='P')return cue('gear','挂 P 挡','点击「换挡」切换到 P 挡，结束练习。');
      }
      if(!this.held&&this.speed===0&&(this.hand||this.gear==='P'))return cue('brake','先踩刹车','先点一下刹车，停稳后会保持制动。');
      if(this.gear==='P')return cue('gear','挂 D 挡','点击「换挡」，从 P 挡切换到 D 挡。');
      if(this.hand)return cue('hand','松手刹','点击「手刹」解除驻车制动。');
      if(this.flow.closingIn&&this.speed>0)return cue('brake','减速，保持车距','正在接近同车道前车，请减速拉开距离。');
      if(this.move)return this.speed===0?cue('gas','继续行驶','轻踩油门，继续完成转向。'):cue(null,'控制车速','正在平稳调整方向，注意控制车速。');
      if(this.hasWalker&&this.distance<=57&&this.pedX>-.9){
        return this.observed?cue(this.speed?'brake':null,'停车让行','行人正在过街，请在斑马线前停车让行。')
          :cue('look','观察并让行','行人正在过街，点击「观察」并停车让行。');
      }
      if(this.step.signal&&this.timeAtLight===null&&(!dir||this.ready)){
        if(!this.observed)return cue('look','观察路口','点击「观察」查看路口，留意信号灯。');
        return cue(this.speed?null:'gas','缓行至路口','前方是信号灯路口，缓行接近停止线。');
      }
      if((this.step.signal||type==='light')&&this.light==='red'&&(!dir||this.ready)){
        return this.observed?cue(this.speed?'brake':null,'等绿灯','红灯，请在停止线前刹停，等待绿灯。')
          :cue('look','观察，红灯停车','前方红灯，点击「观察」，在停止线前刹停。');
      }
      if(type==='park'&&this.ready)return this.s<this.stop?cue(this.speed?null:'gas','低速进停车区','继续低速前行，进入绿色停车区。')
        :cue('brake','刹车停稳','已靠近路沿，距边线约 20 厘米。踩刹车停稳。');
      if(dir&&!this.ready){
        if(this.isUTurn&&!this.nearTurn&&!this.speed&&this.indicator===dir)return cue('gas','低速接近掉头口','确认前方安全后轻踩油门，低速接近掉头口。');
        if(this.isUTurn&&!this.nearTurn)return this.indicator===dir
          ?cue(this.displaySpeed>15?'brake':null,'距掉头口 30 米内观察','减速至 15 km/h 以内，距掉头口 30 米内观察来车。')
          :cue(lamp,'打左灯，减速','打开左灯，减速至 15 km/h 以内接近掉头口。');
        if(this.indicator!==dir)return cue(lamp,'打'+side+'灯','请打开'+side+'转向灯，再点击「观察」确认周围情况。');
        if(this.needsGap){
          const {blocked,car}=this.flow.read(this);
          if(this.watchingTraffic&&blocked){
            if(this.isUTurn)return cue(this.speed?'brake':null,'让对向车先行','对向有车，刹停让行，车过后重新观察。');
            if(car.kind==='slow')return cue(this.speed?null:'gas','继续拉开车距','保持左车道，确认前方安全后继续行驶，拉开车距再观察。');
            return cue(this.speed?'brake':null,'让行后再观察','车距不足，减速让行，车过后重新观察。');
          }
          if(!this.observed){
            if(this.lookStart!=null)return cue('look','重新观察','请再次点击「观察」，确认当前车距。');
            return cue('look',this.isUTurn?'观察对向':'观察'+side+'侧',this.isUTurn?'观察对向来车，必要时在掉头口前刹停。':'点击「观察」查看'+side+'侧车道，注意前后车距。');
          }
        }
        if(!this.observed)return cue('look','观察周围','请点击「观察」，确认周围情况。');
        if(this.signalRemaining>0){
          const time=this.signalRemaining.toFixed(1)+' 秒';
          return cue(null,'保持'+side+'灯 '+time,'保持'+side+'灯，还需 '+time+'，灯亮满 3 秒再操作。');
        }
        if(type==='start')return cue('gas','起步','观察完成，轻踩油门起步。');
        if(type==='park'&&this.s<this.stop-30&&!this.speed)return cue('gas','低速接近停车区','轻踩油门低速前行，距停车区 30 米内再靠边。');
        if(type==='park'&&this.s<this.stop-30)return cue(this.displaySpeed>10?'brake':null,'30 米内靠边','减速接近停车区，距入口 30 米内再向右靠边。');
        return cue(dir<0?'left':'right',side+'打确认','点击「'+side+'打」确认'+(type==='turn'?'转向，入弯前减速。':type==='park'?'向右靠边。':'变道。'));
      }
      if(['slow','junction','cross'].includes(type)&&!this.checked&&(!this.slowed||this.displaySpeed>30)&&this.observed)return cue('brake','点刹减速','轻踩刹车减速，控制在 30 km/h 以内。');
      if(this.speed===0)return cue('gas','继续行驶','确认安全后，踩油门继续行驶。');
      if(type==='turn'&&this.ready&&this.s<this.turnEnd)return cue(this.displaySpeed>this.suggestedSpeed?'brake':null,'低速转弯','已确认方向，请减速至 '+this.suggestedSpeed+' km/h 以内通过。');
      if(type==='pass'&&this.ready&&this.s<this.carS+22&&this.displaySpeed<25)return cue('gas','平稳超越前车','轻踩油门超越前车，注意限速并保持左侧车道。');
      if(type==='pass'&&this.ready)return cue(null,'保持左侧车道',this.step.returnAfter
        ?'保持左侧车道通过路口，等待返回原车道的口令。'
        :'保持左侧车道，超过前车并拉开距离后再返回。');
      if(!this.observed&&['cross','meet','slow','light','junction'].includes(type))return cue('look','观察周围','点击「观察」查看左右，注意来车和行人。');
      if(type==='light'&&this.light==='green')return cue(null,'绿灯直行','绿灯已亮，确认路口安全后直行。');
      if(this.hasWalker&&this.pedX<-.9)return cue(null,'继续行驶','行人已通过，确认安全后继续行驶。');
      return cue(null,'保持车道','保持当前车道，控制车速，等待下一条口令。');
    }
  }
  const goalEnd=i=>i===5?872:i===8?1474:2500;
  const sinLook=f=>Math.sin(f*2*Math.PI)*.73;
  window.DriveSession=DriveSession;
})();
