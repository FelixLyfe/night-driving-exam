'use strict';
// Longitudinal coordinates are metres, car velocities m/s. Rendering and
// decisions use these same cars. Only the simulation clock moves them.
globalThis.TrafficFlow = class TrafficFlow {
  constructor(random=Math.random) {
    this.random=random;
    this.cars=[];
    this.id=0;
    this.nextOncoming=null;
    this.slowSpeed=2.8;
  }
  // Project both streams onto the same axis once the driver has turned.
  position(d,car){
    return car.kind==='oncoming'?d.back+(d.u-car.s):car.s;
  }
  onReturnRoad(d,car){
    return car.kind==='oncoming'||(car.origin>=d.back&&car.origin<d.track?.left);
  }
  roadEnd(d,car){
    if(this.onReturnRoad(d,car))return d.track?.left??d.length;
    if(d.track)return car.origin<d.u?d.u:d.length;
    return car.origin<848?848:car.origin<1446?1446:d.u;
  }
  sharesRoad(d,car){
    return (car.kind!=='oncoming'||d.s>=d.back)&&d.s<this.roadEnd(d,car);
  }
  enter(d) {
    const {type,dir}=d.step;
    if((type==='lane'&&!d.returning)||type==='pass'){
      const v=Math.min(15,Math.max(10+this.random()*3,d.speed/3.6+3.5));
      const gap=18+this.random()*29;
      const lane=dir<0?1.8:5.4;
      if(!this.cars.some(c=>c.lane===lane&&Math.abs(this.position(d,c)-(d.s-gap))<22)){
        this.cars.push({id:++this.id,kind:'adjacent',origin:d.s,s:d.s-gap,lane,v,desired:v});
      }
    }
    if(d.isUTurn)this.startStream(d);
  }
  startStream(d) {
    if(this.nextOncoming!==null)return;
    this.nextOncoming=d.t;
    this.spawn(d,5+this.random()*115);
  }
  spawn(d,offset) {
    const v=9+this.random()*2;
    this.cars.push({id:++this.id,kind:'oncoming',s:d.u+offset,lane:this.random()<.5?1.8:5.4,v,desired:v});
    // Vary arrival intervals without spawning a car close to the crossing.
    this.nextOncoming=d.t+(offset-185)/v+15+this.random()*5;
  }
  update(d,dt) {
    const {s,u,back}=d;
    this.closingIn=false;
    if(s>=u-250&&s<back){
      this.startStream(d);
      if(d.t>=this.nextOncoming&&!this.cars.some(c=>c.kind==='oncoming'&&c.s>u+140))this.spawn(d,185);
    }
    for(let i=this.cars.length-1;i>=0;i--){
      const car=this.cars[i];
      const opposite=car.kind==='oncoming';
      // The oncoming carriageway becomes our carriageway after the U-turn.
      const pos=this.position(d,car);
      const gap=s-pos;
      const distant=opposite?(pos>back+310&&gap< -175||gap>205):(gap>165||gap< -175);
      if(distant||s>this.roadEnd(d,car)+115){
        this.cars.splice(i,1);
        continue;
      }
      let target=car.desired;
      // Once we commit to the move, followers react to a slow start or
      // unexpected braking instead of driving through the learner.
      if(opposite&&d.committed&&s<back&&car.s>u){
        target=Math.min(target,Math.max(0,(car.s-u-9)*.65));
      }else if(this.sharesRoad(d,car)&&(Math.abs(d.lane-car.lane)<1.9||d.move?.to===car.lane)){
        if(gap>0)target=Math.min(target,Math.max(0,d.speed/3.6+(gap-13)*.6));
        else if(d.speed/3.6>car.v&&-gap<16){
          this.closingIn=true;
          if(-gap<=8)d.stopAt(s,'跟车过近，已辅助制动');
        }
      }
      const inbound=this.onReturnRoad(d,car);
      for(const lead of this.cars){
        if(lead===car||lead.lane!==car.lane||this.onReturnRoad(d,lead)!==inbound)continue;
        const ahead=this.position(d,lead)-pos;
        if(ahead>0)target=Math.min(target,Math.max(0,lead.v+(ahead-12)*.55));
      }
      if(inbound&&d.track&&car.lane===5.4&&pos<d.carS){
        target=Math.min(target,Math.max(0,this.slowSpeed+(d.carS-pos-13)*.5));
      }
      car.v+=Math.min(2*dt,Math.max(-5*dt,target-car.v));
      car.s+=(opposite?-1:1)*car.v*dt;
    }
    if(d.step.type==='pass'||d.returning){
      // Keep the slow car on the course. Once overtaken it can close the
      // gap again if the learner slows down before merging back.
      const bound=d.returning?d.step.goal-32:(d.track?.passMax??1820);
      let v=Math.min(2.8,Math.max(0,bound-d.carS)/dt);
      if(d.returning)v=Math.min(v,Math.max(0,(s-d.carS-(d.ready?13:9))*.6));
      this.slowSpeed=v;
      d.carS+=v*dt;
    }
  }
  read(d) {
    // Distances here are practice margins, not real-world exam rules.
    let result={blocked:false,gap:Infinity,car:null};
    const speed=d.speed/3.6;
    const consider=(car,gap,blocked)=>{
      if((blocked&&!result.blocked)||(blocked===result.blocked&&Math.abs(gap)<Math.abs(result.gap))){
        result={car,gap,blocked};
      }
    };
    if(d.isUTurn){
      // A step may cross the decision line by a fraction of a metre.
      // Use signed distance to compare both vehicles at the same instant.
      const approach=Math.min(6,(d.u-5-d.s)/Math.max(3,speed));
      for(const car of this.cars){
        if(car.kind!=='oncoming')continue;
        const gap=car.s-d.u;
        if(gap> -15)consider(car,gap,gap+1e-6<car.v*(approach+6)+5);
      }
    }else{
      const target=d.step.dir<0?1.8:5.4;
      for(const car of this.cars){
        if(car.lane!==target)continue;
        if(!this.sharesRoad(d,car))continue;
        const gap=this.position(d,car)-d.s;
        const closing=gap<0?car.v-speed:speed-car.v;
        consider(car,gap,Math.abs(gap)<12+Math.max(0,closing)*3);
      }
      if(d.returning){
        const gap=d.carS-d.s;
        consider({kind:'slow',s:d.carS,v:this.slowSpeed},gap,-gap<18+Math.max(0,this.slowSpeed-speed)*2);
      }
    }
    return result;
  }
};
