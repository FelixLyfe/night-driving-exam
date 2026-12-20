'use strict';
(() => {
const {sin, cos, PI, min, max} = Math;
const clamp = (v,a,b) => min(b,max(a,v));

// Pose of the reference path. The two 90° intersections use different turning
// radii for each lane. The last curve returns along the opposite carriageway.
function pose(s,l=5.4) {
  let a,x,z;
  if (s < 848) { a=0; x=l; z=-s; }
  else if (s < 872) {
    a=(s-848)*PI/48; x=-12+(12+l)*cos(a); z=-848-(12+l)*sin(a);
  } else if (s < 1446) { a=PI/2; x=860-s; z=-860-l; }
  else if (s < 1474) {
    a=(1474-s)*PI/56; x=-586-(14-l)*cos(a); z=-874+(14-l)*sin(a);
  } else if (s < 2480) { a=0; x=-600+l; z=600-s; }
  else if (s < 2500) {
    a=(s-2480)*PI/20; x=-601.8+3.6*cos(a); z=-1880-3.6*sin(a);
  } else { a=PI; x=-600-l; z=s-4380; }
  return {a,x,z};
}
window.createDriveWorld = function(canvas) {
  const T=THREE;
  const mobile=matchMedia('(pointer: coarse)').matches;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(52,1,.07,mobile?270:460);
  const traffic=window.makeTraffic(T), generic=new T.Group();
  const districts=new Map();
  let assets,city,activeMap;
  const put=(obj,x,y,z,a=0,root=generic)=>{
    obj.position.set(x,y,z);obj.rotation.y=a;root.add(obj);return obj;
  };
  const station=(obj,s,l,h=0,rot=0)=>{
    const p=pose(s,l);return put(obj,p.x,h,p.z,p.a+rot);
  };
  const mat=(color,opts={})=>new T.MeshBasicMaterial({color,...opts});
  function paint(w,h,fn) {
    const c=document.createElement('canvas');
    c.width=w;c.height=h;fn(c.getContext('2d'),w,h);
    const tex=new T.CanvasTexture(c);
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=min(mobile?4:8,renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  const daylight=createDaylight(T,renderer,scene,paint,mobile);
  const {receive,caster,surface}=daylight;
  const unit=new T.PlaneGeometry(1,1);
  const lines=receive(mat(0xe4e4dc)),yellow=receive(mat(0xedb732)),roadBase=receive(mat(0x545758));
  // Batch solid-colour road markings by local street segment. Each crossing
  // and parking bay still has its own transform, visibility and culling bounds.
  const markings=new Map();
  function flat(root,m,x,z,w,d,y=.01) {
    if(m===lines||m===yellow){
      if(!markings.has(root))markings.set(root,[[],[]]);
      const pts=markings.get(root)[m===lines?0:1];
      const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2;
      pts.push(l,y,a,l,y,b,r,y,a,l,y,b,r,y,b,r,y,a);
      return;
    }
    const o=put(new T.Mesh(unit,m),x,y,z,0,root);o.scale.set(w,d,1);o.rotation.x=-PI/2;return o;
  }
  function finishMarkings(){
    for(const [root,batches] of markings){
      batches.forEach((pts,i)=>{
        if(!pts.length)return;
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
        root.add(new T.Mesh(geo,i===0?lines:yellow));
      });
    }
    markings.clear();
  }
  const asphalt=surface();
  const fittings=daylight.fittings();
  function paving(root,w,d,x=0,z=0,h=0) {
    const geo=new T.PlaneGeometry(w,d),uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++){
      const u=(uv.getX(i)-.5)*w/7.2,v=(uv.getY(i)-.5)*d/7.2;
      uv.setXY(i,w>d?v:u,w>d?u:v);
    }
    const mesh=put(new T.Mesh(geo,asphalt),x,h,z,0,root);mesh.rotation.x=-PI/2;
  }
  const arrow=mat(0xffffff,{transparent:true,alphaTest:.4,map:paint(96,284,(c)=>{
    c.fillStyle='#faf9ec';c.beginPath();c.moveTo(48,0);c.lineTo(90,112);c.lineTo(59,92);c.lineTo(59,284);
    c.lineTo(37,284);c.lineTo(37,92);c.lineTo(6,112);c.fill();
  })});
  receive(arrow);
  function strip(x,z,a,length,breaks) {
    const root=put(new T.Group(),x,0,z,a);
    paving(root,14.4,length,0,-length/2);
    for(let offset=0;offset<length;offset+=24){
      const d=Math.min(24,length-offset),s=offset+d/2;
      const sub=put(new T.Group(),0,0,-s,0,root);
      const near=(r,t)=>breaks.some(k=>Math.abs(k-r)<t);
      for(const side of [-1,1]){
        if(!near(s,18)){
          flat(sub,yellow,.11*side,0,.105,d);
          flat(sub,lines,7.08*side,0,.13,d);
          const point=l=>({x:x-s*sin(a)+l*side*cos(a),z:z-s*cos(a)-l*side*sin(a),a});
          fittings.place(point(6.66),true);
          if(offset%96===(side>0?0:48))fittings.place(point(4.56),false);
        }
        for(let i=0;i<d-2;i+=8){
          const q=offset+i+2;
          if(!near(q,16))flat(sub,lines,3.6*side,s-q,.15,3.6);
        }
        if(offset%120===0&&!near(s,25)){
          const ar=flat(sub,arrow,5.4*side,0,1.1,4.6,.013);
          if(side<0)ar.rotation.z=PI;
        }
      }
    }
    return root;
  }
  function intersection(x,z,through=false){
    const root=put(new T.Group(),x,0,z);
    if(through) {
      paving(root,250,14.4,0,0,.001);
      for(const side of [-1,1]){
        flat(root,yellow,69*side,0,110,.21,.012);
        flat(root,lines,69*side,7.08,110,.14);
        flat(root,lines,69*side,-7.08,110,.14);
      }
    }
    flat(root,roadBase,0,0,14.45,14.45,.004);
    for(let n=0;n<4;n++){
      const leg=put(new T.Group(),0,0,0,n*PI/2,root);
      for(let j=-8;j<=8;j++)flat(leg,lines,j*.8,9.5,.42,3.4,.021);
      flat(leg,lines,3.56,12,6.95,.3,.022);
    }
  }
  // Street blocks are shared by all long straight sections, including the return trip.
  // Only the blocks near the camera are attached, keeping mobile memory bounded.
  const blocks=[],cache=new Map();
  function streets(x,z,a,len,skip,channel){
    for(let i=0;i<len;i+=24){
      const s=i+12;
      if(skip.some(k=>Math.abs(s-k)<22))continue;
      for(const side of [-1,1]){
        let kind=(i/24+channel)%9===4?'park':'city';
        if(channel===1&&side===1&&Math.abs(s-474)<=12)kind='school';
        if(channel===2&&side===1&&Math.abs(s-775)<=12)kind='bus';
        blocks.push({x:x-s*sin(a),z:z-s*cos(a),a,side,kind,i:(i/24+channel*3)%14,obj:null});
      }
    }
  }
  function refreshBlocks(x,z){
    for(const b of blocks) {
      const visible=(b.x-x)**2+(b.z-z)**2<220**2;
      if(!visible && b.obj){generic.remove(b.obj);b.obj=null;}
      if(visible && !b.obj){
        const key=[b.i,b.side,b.kind].join('/');
        if(!cache.has(key))cache.set(key,caster(city.block(b.i,b.side,b.kind)));
        b.obj=put(cache.get(key).clone(),b.x,0,b.z,b.a);
      }
    }
  }
  // Only construct the generic road and its shop atlas on the first visit.
  let heroCar,slow,cars,distant,walker,passers,lights;
  function buildGeneric(){
    city=window.makeStreets(T);
    flat(generic,daylight.grass,-250,-900,2600,3000,-.5);
    strip(0,96,0,1104,[720,956]);
    strip(120,-860,PI/2,864,[120,720]);
    strip(-600,-740,0,1392,[120,1140]);
    fittings.finish(generic);
    intersection(0,-624,true);intersection(0,-860);intersection(-600,-860);intersection(-600,-1880,true);
    streets(0,96,0,1104,[720,956],0);
    streets(120,-860,PI/2,864,[120,720],1);
    streets(-600,-740,0,1392,[120,1140],2);
    for(const [kind,s] of [['limit40',32],['cross',364],['limit30',370],['limit40',474],
      ['school',1140],['limit30',1150],['limit40',1260],['bus',2070],['limit30',2080],
      ['limit40',2170],['uturn',2428],['limit40',2540],['parking',3000]]){
      station(traffic.sign(kind),s,7.46);
    }
    for(const s of [422,1214,2115]) {
      const root=station(new T.Group(),s,0);
      for(let j=-8;j<=8;j++)flat(root,lines,j*.8,0,.41,4,.025);
      flat(root,lines,3.6,4.2,6.95,.32,.025);
    }
    const bay=station(new T.Group(),3050,0);
    flat(bay,mat(0x53eed1,{transparent:true,opacity:.22}),5.85,0,2.5,100,.013);
    for(let n=-50;n<50;n+=5)flat(bay,lines,4.62,n+1.5,.09,3,.025);
    lights=[station(traffic.light(),636,6.97),station(traffic.light(),636,-6.97)];
    for(const s of [872,1474]) {
      const light=station(traffic.light(),s+6,7.6,0,s===872?-PI/2:PI/2);
      light.userData.set('green');
    }
    const paintCar=(col,s,l,angle=0)=>station(traffic.car(col),s,l,0,angle);
    heroCar=paintCar(0xe8eef5,0,5.4);
    slow=paintCar(0xdb6244,1770,5.4);
    cars=[0x20567d,0xf0ede8,0x525e74,0x8f3930,0xd1dce8].map((c,i)=>paintCar(c,25+i*63,-1.8,PI));
    distant=paintCar(0x38658d,80,5.4);
    walker=station(traffic.walker(0xe3a23d),422,7.6,0,PI/2);
    passers=[station(traffic.walker(0x288e99),24,11.8,.165),station(traffic.walker(0xe67f64),32,12.5,.165,PI)];
  }
  function move(obj,s,l,rot=0){
    const p=pose(s,l);obj.position.set(p.x,0,p.z);obj.rotation.y=p.a+rot;
  }
  // A through vehicle stays on the road it entered. In particular, it must
  // not follow the learner's U-turn or jump carriageways at the opening.
  function trafficPose(vehicle,track){
    if(track?.trafficPose)return track.trafficPose(vehicle);
    const {kind,s,lane,origin}=vehicle;
    const opposing=kind==='oncoming';
    if(track){
      // The outer lane on Chuangye Road turns right at its end.
      if(!opposing&&origin>=track.west)return track.pose(s,lane);
      const inbound=!opposing&&origin>=track.back;
      const d=track.tip+(inbound?track.back-s:s-track.u);
      if(d< -253||d>1661)return null;
      return Chengdong.street(track.first,d,Chengdong.median+lane,opposing||inbound);
    }
    // Straight extensions of the three generic roads stop at the map edge.
    if(opposing)return s<1343||s>2729?null:{x:-600-lane,z:600-s,a:PI};
    if(s>(origin<848?1005:origin<1446?1601:2729))return null;
    const p=pose(origin,lane);
    p.x-=(s-origin)*sin(p.a);
    p.z-=(s-origin)*cos(p.a);
    return p;
  }
  const activeCars=new Map();
  const colors=[0x276cbc,0xf2b135,0xf5f7fa,0x1a897e,0x784579];
  const spareCars=colors.map(()=>[]);
  function renderTraffic(state,track){
    const vehicles=state.flow?.cars||[];
    for(const [id,model] of activeCars){
      if(vehicles.some(v=>v.id===id))continue;
      scene.remove(model);
      spareCars[id%colors.length].push(model);
      activeCars.delete(id);
    }
    for(const vehicle of vehicles){
      let model=activeCars.get(vehicle.id);
      if(!model){
        const color=vehicle.id%colors.length;
        model=spareCars[color].pop()||traffic.car(colors[color]);
        activeCars.set(vehicle.id,model);
        scene.add(model);
      }
      const p=trafficPose(vehicle,track);
      model.visible=!!p;
      if(!p)continue;
      model.position.set(p.x,0,p.z);
      model.rotation.y=p.a;
    }
  }
  // Let existing background cars drive out of view at their own speed.
  // Only simulated vehicles enter the opposing lanes near the U-turn.
  let stream,approach,departure;
  function trafficBoundary(state,track){
    const {s,t}=state,opening=track?.u??2480,exit=track?.back??2500;
    const speed=track?7.7:8;
    if(stream!==state.flow){
      stream=state.flow;
      approach=departure=null;
      mirrorTime=-1;
    }
    if(!state.flow||s<opening-250)return 0;
    if(s<opening){
      approach??=t;
      return 55+(t-approach)*speed;
    }
    if(s<exit)return Infinity;
    departure??=t;
    return 165-(t-departure)*speed;
  }
  // Mirror the actual road behind this car. The smaller render target is
  // refreshed independently of the forward view to keep the GPU load low.
  const rear=new T.PerspectiveCamera(16,4.3,.2,mobile?220:320);
  const buffer=mobile?new T.WebGLRenderTarget(258,60):new T.WebGLRenderTarget(430,100);
  const inset=new T.Scene(), ortho=new T.OrthographicCamera(-.5,.5,.5,-.5,0,2);
  const screen=new T.Mesh(unit,mat(0xffffff,{map:buffer.texture,fog:false,depthTest:false,depthWrite:false}));
  ortho.position.z=1;
  screen.scale.x=-1;inset.add(screen);
  const mirror=document.getElementById('mirror');
  let mirrorTime=-1,mw,mh,my;
  let oldX=1e5,oldZ=1e5,w=0,h=0,ratio=0;
  const target=new T.Vector3();
  // Only vary the 3D drawing buffer. Require consecutive one-second windows
  // and more time to promote than demote, so isolated stalls don't resize it.
  let tier=0,elapsed=0,frames=0,slowWindows=0,fastWindows=0;
  function adapt(driving,ms){
    if(!driving)tier=0;
    if(!driving||ms===0){
      elapsed=frames=slowWindows=fastWindows=0;
      return;
    }
    if(!(ms>=4&&ms<=125))return;
    elapsed+=ms;frames++;
    if(elapsed<1000)return;
    const average=elapsed/frames;
    elapsed=frames=0;
    slowWindows=average>26?slowWindows+1:0;
    fastWindows=average<19?fastWindows+1:0;
    if(slowWindows>=2||fastWindows>=6){
      tier=clamp(tier+(slowWindows?1:-1),0,2);
      slowWindows=fastWindows=0;
    }
  }
  function render(state,frameMs=0) {
    const cw=canvas.clientWidth,ch=canvas.clientHeight;
    if(!cw||!ch)return;
    const {s,lane,t,view,look=0,turn=0}=state;
    const home=view==='home',outside=home||view==='prep';
    const driving=!outside&&view!=='inside';
    const resized=cw!==w||ch!==h;
    if(mobile)adapt(driving,resized?0:frameMs);
    const cap=min(window.devicePixelRatio||1,cw<760?1.7:1.35);
    const next=cap-max(0,cap-1)*tier/2;
    if(resized||ratio!==next) {
      w=cw;h=ch;ratio=next;
      renderer.setDrawingBufferSize(w,h,ratio);camera.aspect=w/h;
    }
    const track=Chengdong.tracks[state.route];
    const p=(track?.pose||pose)(s,lane);
    // The two halves of 6 share a district. Only build other streets on demand.
    const plan=track?.roads?track:null;
    if(track&&!districts.has(plan)){
      assets??=avenueAssets(T,paint);
      districts.set(plan,createDistrict({T,scene,traffic,mat,paint,put,paving,flat,daylight,lines,arrow,assets},plan));
    }
    const district=districts.get(plan);
    if(!track&&!city)buildGeneric();
    // An invisible map would still update every world matrix on every pass.
    const map=track?district.root:generic;
    if(activeMap!==map){
      activeMap?.removeFromParent();
      if(!map.parent)scene.add(map);
      activeMap=map;
      finishMarkings();
      mirrorTime=-1;
    }
    renderTraffic(state,track);
    const boundary=plan?0:trafficBoundary(state,track);
    if(track)district.render(state,p,outside,boundary);
    else {heroCar.visible=outside;move(heroCar,s,lane);}
    const portrait=camera.aspect<1.18;
    if(home) {
      camera.fov=portrait?54:42;
      const sign=cos(p.a);
      camera.position.set(p.x-sign*(portrait?3.4:3.8),portrait?2.45:2.24,p.z+sign*(portrait?7.4:7.1));
      // Leave the space above the car for the start controls on phones.
      target.set(p.x-sign*(portrait?-.2:2.3),portrait?3.12:.9,p.z-sign*3.5);
    } else if(outside) {
      const orbit=state.orbit||0;
      // Tuck the inspection camera inside the line of curbside trees.
      const outward=max(0,sin(orbit)),side=outward*(track?2.92:2.27);
      const dx=outward?side:sin(orbit)*6.9,dz=cos(orbit)*6.9;
      const radius=Math.hypot(dx,dz);
      const half=2.93*min(1,Math.abs(dx)/radius+.38);
      camera.fov=max(portrait?55:43,360/PI*Math.atan(half/((radius-.96)*camera.aspect)));
      camera.position.set(p.x+dx*cos(p.a)+dz*sin(p.a),1.8+radius*.1,p.z-dx*sin(p.a)+dz*cos(p.a));
      target.set(p.x,.72,p.z);
    } else {
      camera.fov=portrait?71:clamp(99/camera.aspect,45,65);
      // Keep an adjacent car in sight even on a narrow portrait display.
      if(look&&state.isUTurn&&!state.committed)camera.fov=portrait?55:38;
      else if(look&&portrait)camera.fov=clamp(Math.atan(.84/camera.aspect)*360/PI,71,105);
      const a=p.a+turn;
      const offset=look?0:-.33;
      camera.position.set(p.x+cos(a)*offset,1.46,p.z-sin(a)*offset);
      const b=a+look;
      target.set(camera.position.x-20*sin(b),.25,camera.position.z-20*cos(b));
    }
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    daylight.update(camera,state.route);
    if(!track){
      if(Math.abs(p.x-oldX)+Math.abs(p.z-oldZ)>10){
        refreshBlocks(p.x,p.z);oldX=p.x;oldZ=p.z;
      }
      for(const light of lights)light.userData.set(state.light||'red');
      walker.position.x=state.pedX??8.5;
      walker.userData.walk((state.pedX??0)*4);
      passers.forEach((p,i)=>{
        const v=i?1:-1;
        p.position.z=-24-11*i+v*(22-Math.abs(22-t%44));
        p.rotation.y=(v*(t%44<22?1:-1)>0)?PI:0;
        p.userData.walk(t*5);
      });
      slow.visible=s>1420&&s<2250;move(slow,state.carS||1770,5.4);
      distant.visible=outside||s<320;
      move(distant,outside?55:Math.max(s+50,85+t*9),5.4);
      cars.forEach((o,i)=>{
        const n=outside?32+i*47:((i*75+300-(t*8+s)%375+375)%375)-62;
        const dist=s+n;
        o.visible=(dist<830||dist>895)&&(dist<1425||dist>1495)&&
          (s<2480?dist<2480-boundary:dist>2500+boundary);
        if(s>350&&s<460&&dist<525)o.visible=false;
        if(!o.visible)return;
        const l=i%2?1.8:5.4;
        if(s>=2500){
          o.position.set(-600+l,0,dist-4380);
          o.rotation.y=0;
        }else move(o,dist,-l,PI);
      });
    }
    // On a narrow short screen the mirror would cover the vanishing point.
    // A landscape display has room for it between the two HUD panels.
    const wide=w>=545,compact=!wide&&ch<330;
    const showMirror=!!mirror && driving && !look && ch>=(wide?175:258);
    if(mirror&&mirror.hidden===showMirror)mirror.hidden=!showMirror;
    if(showMirror){
      const top=wide?(ch<300?7:14):compact?68:(track?97:78);
      const width=compact?94:Math.round(clamp(w*.195,110,236));
      const height=Math.round(width/4.3);
      if(width!==mw||height!==mh||top!==my){
        mw=width;mh=height;my=top;
        Object.assign(mirror.style,{width:mw+'px',height:mh+'px',top:my+'px'});
      }
      if(Math.abs(t-mirrorTime)>.12){
        rear.position.copy(camera.position);
        rear.lookAt(camera.position.x+20*sin(p.a),.7,camera.position.z+20*cos(p.a));
        renderer.setRenderTarget(buffer);
        renderer.render(scene,rear);renderer.setRenderTarget(null);
        mirrorTime=t;
      }
    }
    renderer.render(scene,camera);
    if(showMirror){
      renderer.autoClear=false;
      renderer.setViewport(Math.round((w-mw)/2),h-my-mh,mw,mh);
      renderer.render(inset,ortho);
      renderer.setViewport(0,0,w,h);
      renderer.autoClear=true;
    }
  }
  // Three rebuilds its GL objects on restore. Our cached mirror, viewport
  // and static shadow map must also be repainted at the very same pose.
  function invalidate(){
    mirrorTime=-1;
    ratio=0;
    renderer.setRenderTarget(null);
    renderer.autoClear=true;
    renderer.shadowMap.needsUpdate=true;
  }
  return {render,pose,invalidate};
};
})();
