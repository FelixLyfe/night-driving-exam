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
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(52,1,.07,460);
  scene.background=new T.Color(0xcce7fa);
  scene.fog=new T.FogExp2(0xd9edf8,.0062);
  const sun=new T.DirectionalLight(0xfff2dc,1.65);
  sun.position.set(-32,52,24);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xc1b8a4,1.85),sun);
  const city=window.makeStreets(T), traffic=window.makeTraffic(T);
  const generic=new T.Group();scene.add(generic);
  let district;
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
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  let seed=317;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  // Cylindrical panorama, with distant ridges and wisps of cloud.
  const skyTex=paint(4096,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    [[0,'#438ad3'],[.22,'#6aafeb'],[.42,'#a6d9fa'],[.5,'#def2ff'],[1,'#e6f7ff']].forEach(([t,col])=>g.addColorStop(t,col));
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let j=0;j<40;j++) {
      const x=170+rand()*(w-340),y=70+rand()*370,d=150*rand()+60;
      for(let k=0;k<24;k++) {
        const v=rand()-.5,r=d*(.05+.19*rand())*(1-Math.abs(v));
        const cy=y-r*(.7+rand()*.5)+rand()*4;
        c.fillStyle='rgba(255,255,253,.24)';c.beginPath();c.ellipse(x+v*d,cy,r*1.8,r,0,0,PI*2);c.fill();
      }
    }
    for(let j=0;j<3;j++) {
      c.beginPath();c.moveTo(0,h);
      for(let x=0;x<=w;x+=2)c.lineTo(x,456+16*j+16*sin(x*.009+j*7)+10*cos(x*.023+j*3)+5*sin(x*.055)+rand()*3);
      c.lineTo(w,h);c.fillStyle=['#c1ddef','#accfe2','#98c4da'][j];c.fill();
    }
  });
  const sky=new T.Mesh(new T.CylinderGeometry(320,320,505,120,1,true),mat('white',{side:T.BackSide,map:skyTex,fog:false,depthWrite:false}));
  sky.renderOrder=-10;scene.add(sky);
  const unit=new T.PlaneGeometry(1,1);
  function flat(root,m,x,z,w,d,y=.01) {
    const o=put(new T.Mesh(unit,m),x,y,z,0,root);o.scale.set(w,d,1);o.rotation.x=-PI/2;return o;
  }
  flat(generic,mat(0x87b170),-250,-900,2600,3000,-.5);
  const asphaltTex=paint(512,512,(c,w,h)=>{
    const pix=c.createImageData(w,h);
    for(let i=0;i<pix.data.length;i+=4) {
      const b=87+(rand()-.5)*25;
      pix.data.set([b-6,b,b+7,255],i);
    }
    c.putImageData(pix,0,0);
    for(let k=0;k<60;k++){
      c.fillStyle='rgba(20,27,38,.012)';c.fillRect(rand()*512,0,rand()*20,512);
    }
  });
  asphaltTex.wrapS=asphaltTex.wrapT=T.RepeatWrapping;
  const asphalt=mat(0xffffff,{map:asphaltTex});
  const lines=mat(0xf7f6eb), yellow=mat(0xffce46), roadBase=mat(0x53595f);
  function paving(root,w,d,x=0,z=0,h=0) {
    const geo=new T.PlaneGeometry(w,d),uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/7.2,uv.getY(i)*d/7.2);
    const mesh=put(new T.Mesh(geo,asphalt),x,h,z,0,root);mesh.rotation.x=-PI/2;
  }
  const arrow=mat(0xffffff,{transparent:true,alphaTest:.4,map:paint(96,284,(c)=>{
    c.fillStyle='#faf9ec';c.beginPath();c.moveTo(48,0);c.lineTo(90,112);c.lineTo(59,92);c.lineTo(59,284);
    c.lineTo(37,284);c.lineTo(37,92);c.lineTo(6,112);c.fill();
  })});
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
  strip(0,96,0,1104,[720,956]);
  strip(120,-860,PI/2,864,[120,720]);
  // Keep the straight road beyond the turn under approaching traffic.
  strip(-600,-740,0,1392,[120,1140]);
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
  intersection(0,-624,true);intersection(0,-860);intersection(-600,-860);intersection(-600,-1880,true);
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
  streets(0,96,0,1104,[720,956],0);
  streets(120,-860,PI/2,864,[120,720],1);
  streets(-600,-740,0,1392,[120,1140],2);
  function refreshBlocks(x,z){
    for(const b of blocks) {
      const visible=(b.x-x)**2+(b.z-z)**2<220**2;
      if(!visible && b.obj){generic.remove(b.obj);b.obj=null;}
      if(visible && !b.obj){
        const key=[b.i,b.side,b.kind].join('/');
        if(!cache.has(key))cache.set(key,city.block(b.i,b.side,b.kind));
        b.obj=put(cache.get(key).clone(),b.x,0,b.z,b.a);
      }
    }
  }
  // Road equipment, painted crossings and the parking bay.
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
  const lights=[station(traffic.light(),636,6.97),station(traffic.light(),636,-6.97)];
  for(const s of [872,1474]) {
    const light=station(traffic.light(),s+6,7.6,0,s===872?-PI/2:PI/2);
    light.userData.set('green');
  }
  const paintCar=(col,s,l,angle=0)=>station(traffic.car(col),s,l,0,angle);
  const heroCar=paintCar(0xe8eef5,0,5.4);
  const slow=paintCar(0xdb6244,1770,5.4);
  const cars=[0x20567d,0xf0ede8,0x525e74,0x8f3930,0xd1dce8].map((c,i)=>paintCar(c,25+i*63,-1.8,PI));
  const distant=paintCar(0x38658d,80,5.4);
  const walker=station(traffic.walker(0xe3a23d),422,7.6,0,PI/2);
  const passers=[station(traffic.walker(0x288e99),24,11.8,.165),station(traffic.walker(0xe67f64),32,12.5,.165,PI)];
  function move(obj,s,l,rot=0){
    const p=pose(s,l);obj.position.set(p.x,0,p.z);obj.rotation.y=p.a+rot;
  }
  // A through vehicle stays on the road it entered. In particular, it must
  // not follow the learner's U-turn or jump carriageways at the opening.
  function trafficPose({kind,s,lane,origin},track){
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
  const shade=mat(0x12263a,{map:paint(256,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    g.addColorStop(0,'#fff');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  }),transparent:true,opacity:.16,depthWrite:false});
  // Dappled shadows at the curb.
  const shadowMesh=new T.InstancedMesh(unit,shade,blocks.length),dummy=new T.Object3D();
  let count=0;
  for(const b of blocks.filter(b=>b.side<0)){
    dummy.position.set(b.x-5.25*cos(b.a),.009,b.z+5.25*sin(b.a));
    dummy.rotation.set(-PI/2,b.a,0,'YXZ');dummy.scale.set(4,23.9,1);dummy.updateMatrix();shadowMesh.setMatrixAt(count++,dummy.matrix);
  }
  shadowMesh.count=count;generic.add(shadowMesh);
  // Mirror the actual road behind this car. The smaller render target is
  // refreshed independently of the forward view to keep the GPU load low.
  const rear=new T.PerspectiveCamera(16,4.3,.2,320);
  const buffer=new T.WebGLRenderTarget(430,100);
  const inset=new T.Scene(), ortho=new T.OrthographicCamera(-.5,.5,.5,-.5,0,2);
  const screen=new T.Mesh(unit,mat(0xffffff,{map:buffer.texture,fog:false}));
  ortho.position.z=1;
  screen.scale.x=-1;inset.add(screen);
  const mirror=document.getElementById('mirror');
  let mirrorTime=-1,mw,mh,my;
  let oldX=1e5,oldZ=1e5,w=0,h=0;
  const target=new T.Vector3();
  function render(state) {
    const cw=canvas.clientWidth,ch=canvas.clientHeight;
    if(!cw||!ch)return;
    if(cw!==w||ch!==h) {
      w=cw;h=ch;renderer.setPixelRatio(min(window.devicePixelRatio||1,w<760?1.7:1.35));
      renderer.setSize(w,h,false);camera.aspect=w/h;
    }
    const {s,lane,t,view,look=0,turn=0}=state;
    const home=view==='home',outside=home||view==='prep';
    const track=Chengdong.tracks[state.route];
    const p=(track?.pose||pose)(s,lane);
    generic.visible=!track;
    if(track&&!district)district=createDistrict({T,scene,traffic,mat,paint,put,paving,flat,asphalt,lines,arrow});
    if(district)district.root.visible=!!track;
    renderTraffic(state,track);
    const boundary=trafficBoundary(state,track);
    if(track)district.render(state,p,outside,boundary);
    else {heroCar.visible=outside;move(heroCar,s,lane);}
    const portrait=camera.aspect<1.18;
    if(home) {
      camera.fov=portrait?52:42;
      const sign=cos(p.a);
      camera.position.set(p.x-sign*(portrait?3.4:3.8),portrait?2.45:2.24,p.z+sign*(portrait?7.4:7.1));
      target.set(p.x-sign*(portrait?.15:2.3),portrait?1.93:.9,p.z-sign*3.5);
    } else if(outside) {
      const a=p.a+(state.orbit||0);
      camera.fov=portrait?55:43;
      camera.position.set(p.x+sin(a)*6.9,2.45,p.z+cos(a)*6.9);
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
    sky.position.copy(camera.position);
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
    const showMirror=!!mirror && !outside && view!=='inside' && !look && ch>=258;
    if(mirror)mirror.hidden=!showMirror;
    if(showMirror){
      const top=w<545?(track?97:78):14;
      const width=Math.round(clamp(w*.195,110,236));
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
      renderer.clearDepth();
      renderer.render(inset,ortho);
      renderer.setViewport(0,0,w,h);
      renderer.autoClear=true;
    }
  }
  return {render,pose};
};
})();
