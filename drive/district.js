'use strict';
// Both directions use the same world, so landmarks remain on the same side
// of the street when the driver comes back.
window.createDistrict=function({T,scene,traffic,mat,paint,put,paving,flat,daylight,lines,arrow,assets},plan){
  const {PI,cos,sin,abs}=Math;
  const {tracks,median,width,bankJunction,solidLength}=Chengdong;
  const street=plan?plan.street:Chengdong.street;
  const edge=plan?Object.fromEntries(Object.keys(plan.roads).map(key=>[key,plan.edge])):Chengdong.edge;
  const {receive,caster,surface}=daylight;
  const fittings=daylight.fittings();
  const root=new T.Group();
  scene.add(root);
  const at=(o,p,y=0,r=0)=>put(o,p.x,y,p.z,p.a+r,root);
  const place=(o,rd,d,r=0,back=false)=>at(o,street(rd,d,r,back));
  const unit=new T.BoxGeometry(1,1,1);
  function box(parent,color,x,y,z,w,h,d){
    const o=put(new T.Mesh(unit,mat(color)),x,y,z,0,parent);
    o.scale.set(w,h,d);return o;
  }
  flat(root,daylight.grass,-400,0,3000,4100,-.36);
  const cityBlocks=[];
  function block(o,p,h=0,r=0){
    at(caster(o),p,h,r);cityBlocks.push(o);
  }
  const path=receive(mat(0xb8bec1));
  let seed=773;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const ripples=paint(256,256,(c,w,h)=>{
    c.fillStyle='#6993a0';c.fillRect(0,0,w,h);
    for(let i=0;i<3800;i++){
      c.fillStyle=random()<.5?'#ccdfe53b':'#32596444';
      const x=random()*w,y=random()*h,len=random()*28;
      c.fillRect(x,y,1.6,len);
      if(y+len>h)c.fillRect(x,y-h,1.6,len);
    }
  });
  ripples.wrapS=ripples.wrapT=T.RepeatWrapping;
  const water=mat('white',{map:ripples});
  // Distant trees at the edges of open plots and across the river.
  const treeLine=paint(1024,256,(c,w,h)=>{
    for(let j=0;j<3;j++){
      for(let x=-30;x<w+36;x+=8+random()*14){
        const y=72+j*47+29*sin(x*.019+j)+random()*46;
        c.fillStyle=['#57735b','#405d45','#324c39'][j];c.fillRect(x-16,y,32,h);
        for(let i=0;i<200;i++){
          const a=2*PI*random(),r=Math.sqrt(random());
          const dy=sin(a)*r;
          c.fillStyle='hsl('+(81+random()*29)+' 28% '+(36-j*5-dy*11+random()*6)+'%)';
          c.beginPath();c.arc(x+cos(a)*r*26,y+dy*47,1+random()*6,0,PI*2);c.fill();
        }
      }
    }
  });
  treeLine.wrapS=T.RepeatWrapping;
  const backdrop=mat(0xe3ebef,{map:treeLine,side:T.DoubleSide,alphaTest:.4});
  // Low clipped hedges follow the planted medians on the two divided roads.
  const leaves=paint(512,256,(c,w,h)=>{
    c.fillStyle='#354b25';c.fillRect(0,26,w,h);
    for(let i=0;i<12500;i++){
      const x=random()*w,y=6+random()*h+Math.sin(x*.05)*3;
      const shade=34+random()*17+3*sin(x*.062)*cos(y*.057)-y*.105;
      c.fillStyle='hsl('+(75+random()*28)+' 39% '+shade+'%)';
      c.beginPath();c.ellipse(x,y,1+random()*5,1+random()*3,random()*3,0,PI*2);c.fill();
    }
  });
  leaves.wrapS=T.RepeatWrapping;
  const hedge=receive(mat('white',{map:leaves,side:T.DoubleSide,alphaTest:.5}));
  const roadColors=receive(mat(0xedede9,{vertexColors:true,side:T.DoubleSide}));
  // Group markings, curb faces and median planting into short batches for
  // frustum culling. Samples follow the bend instead of intersecting tiles.
  function section(rd,from,to,holes,exits,clearings=[],solidAt=holes){
    const wide=edge[rd],divided=rd!=='cross',m=divided?median:0;
    const near=(s,list,k=0)=>list.some(([pos,gap])=>abs(s-pos)<gap+k);
    const v=[],c=[],leafPts=[],leafUV=[],trees=[],treeUV=[],shade=new T.Color();
    function quad(start,finish,x1,x2,h1,h2,col){
      const a=street(rd,start,x1),b=street(rd,start,x2),e=street(rd,finish,x1),f=street(rd,finish,x2);
      v.push(a.x,h1,a.z,b.x,h2,b.z,e.x,h1,e.z,b.x,h2,b.z,f.x,h2,f.z,e.x,h1,e.z);
      shade.setHex(col);for(let j=0;j<6;j++)c.push(shade.r,shade.g,shade.b);
    }
    function ribbon(x1,x2,y,material){
      const pts=[],uv=[],ix=[];
      for(let d=from,i=0;d<=to;d+=4,i+=2){
        for(const x of [x1,x2]){
          const p=street(rd,d,x);pts.push(p.x,y,p.z);uv.push(x/7.2,d/7.2);
        }
        if(i)ix.push(i-2,i-1,i,i,i-1,i+1);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);
      root.add(new T.Mesh(geo,material));
    }
    ribbon(-wide,wide,(rd==='cross'||rd==='link') ? .004 : 0,surface(m,wide));
    if(rd==='bank'){
      ribbon(-wide-11,-wide,-.03,path);
      ribbon(-wide-120,-wide-11,-.14,water);
    }
    for(let d=from;d<to;d+=4){
      const s=d+2;
      if(near(s,holes))continue;
      for(const k of [1,-1]){
        const x=k*wide;
        if(!near(s,exits,7)){
          const far=k*(rd==='bank'&&k<0?wide+120:64);
          const a=street(rd,d,far),b=street(rd,d+4,far);
          const u=d/56,t=(d+4)/56;
          trees.push(a.x,-.4,a.z,b.x,-.4,b.z,b.x,13,b.z,a.x,-.4,a.z,b.x,13,b.z,a.x,13,a.z);
          treeUV.push(u,0,t,0,t,1,u,0,t,1,u,1);
        }
        if(!near(s,holes,5)){
          if(d%32===0)fittings.place(street(rd,s,k*(wide-.5)),true);
          if(d%76===(k>0?16:52))fittings.place(street(rd,s,k*(m+4.5)),false);
        }
        if(!near(s,exits))quad(d,d+4,x-k*.23,x-k*.1,.025,.025,0xf3f3e9);
        quad(d,d+4,k*(m+.15),k*(m+.27),.023,.023,divided?0xfaf9ea:0xf5c041);
        quad(d,d+4,k*(m+7.12),k*(m+7.26),.022,.022,0xf5f4ea);
        const solid=near(s,solidAt,solidLength)&&!near(s,solidAt,1);
        if(d%8===0||solid)quad(d,d+(solid?4:3.25),k*(m+3.52),k*(m+3.68),.026,.026,0xf5f3ed);
        if(divided){
          quad(d,d+4,k*m,k*m,0,.21,0xb8b6ab);
          quad(d,d+4,k*m,k*(m-.27),.21,.21,0xe1dccc);
          const w=m-.31,h=rd==='bank'?.69:.97;
          const a=street(rd,d,k*w),b=street(rd,d+4,k*w);
          leafPts.push(a.x,.21,a.z,b.x,.21,b.z,b.x,h+.09,b.z,a.x,.21,a.z,b.x,h+.09,b.z,a.x,h+.09,a.z);
          leafUV.push(0,0,1,0,1,1,0,0,1,1,0,1);
          const mid=street(rd,d),end=street(rd,d+4);
          const m1=h+.08+.055*sin(d),m2=h+.08+.055*sin(d+4);
          leafPts.push(a.x,h,a.z,b.x,h,b.z,end.x,m2,end.z,a.x,h,a.z,end.x,m2,end.z,mid.x,m1,mid.z);
          leafUV.push(0,.85,1,.85,1,.39,0,.85,1,.39,0,.39);
          for(const sign of [-1,1]){
            if(!near(s+4*sign,holes))continue;
            const [p,q]=sign<0?[a,mid]:[b,end];
            leafPts.push(p.x,.2,p.z,q.x,.2,q.z,q.x,h,q.z,p.x,.2,p.z,q.x,h,q.z,p.x,h,p.z);
            leafUV.push(0,0,.5,0,.5,.89,0,0,.5,.89,0,.89);
          }
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    root.add(new T.Mesh(geo,roadColors));
    function strip(pts,uv,material,shadow){
      if(!pts.length)return;
      const top=new T.BufferGeometry();
      top.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      top.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      const mesh=new T.Mesh(top,material);mesh.castShadow=shadow;root.add(mesh);
    }
    strip(leafPts,leafUV,hedge,true);
    strip(trees,treeUV,backdrop,false);
    for(let d=from+16;d<to;d+=32){
      for(const side of [-1,1]){
        const river=rd==='bank'&&side<0;
        if(clearings.some(([position,k])=>side===k&&abs(position-d)<16)){
          // Leave the full sidewalk, but keep trees out of gates and shelters.
          const hub=place(new T.Group(),rd,d,side*(wide+3.2));
          flat(hub,path,0,0,6.4,32,.152);
          box(hub,0x979da0,-side*3.13,.07,0,.14,.16,32);
        }else if(!near(d,exits,14)||river){
          const kind=plan?(rd==='link'?'cross':'east'):river?'water':rd;
          const row=assets.row(kind,abs((d-16)/32+side)%6,side);
          if(rd==='bank'&&d>620&&d<1270){
            const a=street(rd,d-16,side*wide),b=street(rd,d+16,side*wide);
            row.scale.z=Math.hypot(b.x-a.x,b.z-a.z)/32+.005;
          }
          block(row,street(rd,d,side*wide));
        }
        if(!river&&d%64!==16&&!near(d,exits,23)){
          let kind='factory';
          if(plan){
            if(rd==='exit'||rd==='main'&&d<230&&side>0)kind='tower';
            else if(plan.route==='3'&&rd==='main'&&side<0&&d>0&&d<710)kind='red';
            else if((d+16)%192===0)kind='fence';
          }else if(rd==='east'&&side===-1&&d>240&&d<530)kind='red';
          else if(rd==='east'&&d<0||rd==='cross'&&side===1&&d<181||rd==='bank'&&d<0)kind='tower';
          else if(rd==='bank'&&d<750||rd==='cross'&&d>738&&side===1)kind='fence';
          else if((d+16)%192===0||rd==='cross'&&side===1)continue;
          block(assets.building(kind),street(rd,d,side*(wide+(kind==='fence'?12:25))),-.36,-side*PI/2);
        }
      }
    }
  }
  function sideStreet(rd,d,span,both){
    const hub=place(new T.Group(),rd,d);
    const x=both?0:-span/2;
    paving(hub,both?2*span:span,16,x,0,.008);
    for(const side of both?[-1,1]:[-1]){
      const n=(span+16)/2;
      flat(hub,lines,n*side,7.76,span-16,.14,.023);
      flat(hub,lines,n*side,-7.76,span-16,.14,.023);
      flat(hub,mat(0xffce46),n*side,0,span-16,.17,.024);
    }
  }
  function zebra(rd,d,reverse=false,stop=true,across=false){
    const hub=place(new T.Group(),rd,d,0,reverse),w=edge[rd];
    const clear=plan?across:rd==='cross'||[0,535,1055].includes(d);
    for(let j=-Math.floor((w-.28)/.81);j<=Math.floor((w-.28)/.81);j++){
      if(clear||Math.abs(j*.81)>median)flat(hub,lines,j*.81,0,.41,3.7,.036);
    }
    if(stop)flat(hub,lines,w/2,3.45,w-.35,.31,.037);
    return hub;
  }
  const lights=[];
  function light(rd,d,back,tag){
    const gantry=place(new T.Group(),rd,d,edge[rd]+.65,back);
    const x=(rd==='cross'?5.4:tag==='left'?4.2:7.8)-edge[rd]-.65;
    box(gantry,0x657986,0,3.5,0,.22,7,.22);
    box(gantry,0x839199,x/2,6.92,0,1-x,.19,.2);
    caster(gantry);
    const object=put(traffic.light(true),x,.45,.14,0,gantry);
    object.scale.setScalar(1.24);
    lights.push({object,tag,rd,back});
  }
  function board(rd,d,reverse,label,sub,large=false){
    const obj=place(new T.Group(),rd,d,edge[rd]+.76,reverse);
    const w=large?5.1:1.84,h=large?2.15:1.08,y=large?6.1:3.05,x=large?-3.6:0;
    box(obj,0x9aa8ab,0,y/2,0,.115,y+.18,.115);
    box(obj,0x2675af,0,.64,0,.122,1.28,.122);
    if(large)box(obj,0xb1b9c2,-2.9,y,0,6,.115,.115);
    box(obj,0xa2b1bb,x,y,.055,w,h,.09);
    const tex=paint(512,240,c=>{
      c.fillStyle='#0b56ab';c.fillRect(0,0,512,240);c.strokeStyle='white';c.lineWidth=6;c.strokeRect(6,6,500,228);
      c.fillStyle='white';c.textAlign='center';c.font='bold 81px sans-serif';c.fillText(label,256,106,460);
      c.font='bold 54px sans-serif';c.fillText(sub,256,192,464);
    });
    put(new T.Mesh(new T.PlaneGeometry(w,h),mat(0xffffff,{map:tex})),x,y,.106,0,obj);
    caster(obj);
  }
  const bendArrow=mat('white',{alphaTest:.3,map:paint(128,256,c=>{
    c.beginPath();c.fillStyle='#faf9ec';
    for(const [x,y] of [[68,256],[68,80],[50,80],[50,118],[4,61],[50,4],[50,41],[94,41],[94,256]])c.lineTo(x,y);
    c.closePath();c.fill();
  })});
  receive(bendArrow);
  const diamond=mat('white',{alphaTest:.3,map:paint(96,160,c=>{
    c.strokeStyle='white';c.lineWidth=9;c.beginPath();c.moveTo(48,6);c.lineTo(90,80);c.lineTo(48,154);c.lineTo(6,80);c.closePath();c.stroke();
  })});
  const net=mat('white',{alphaTest:.3,map:paint(256,512,(c,w,h)=>{
    c.strokeStyle='#f5be46';c.lineWidth=8;c.strokeRect(4,4,w-8,h-8);c.beginPath();
    for(let y=-w;y<h;y+=96){
      c.moveTo(0,y);c.lineTo(w,y+w);c.moveTo(w,y);c.lineTo(0,y+w);
    }
    c.stroke();
  })});
  receive(diamond);receive(net);
  if(plan)return createRouteDistrict({T,root,plan,cityBlocks,box,mat,put,flat,lines,place,section,
    sideStreet,board,zebra,traffic,light,lights,fittings,arrow,caster,paint,paving,bendArrow,diamond,net});
  const {landmarks:{school,crossing,junction,bus},slowBefore,slowAfter}=Chengdong;
  const A6=tracks['6A'],B6=tracks['6B'];
  const gaps={east:[[0,18],[365,9],[659,11],[1055,16],[A6.tip+4,16],[1420,19]],
    bank:[[0,18],bankJunction,[B6.tip+5,17],[1416,18]],cross:[[0,18],[junction,12],[width,18]]};
  for(const rd of ['east','bank','cross']){
    const breaks=gaps[rd].filter(([d])=>![365,A6.tip+4,B6.tip+5].includes(d));
    for(let s=-256;s<(rd==='cross'?width:1664);s+=128)section(rd,s,Math.min(s+128,rd==='cross'?width:1664),gaps[rd],breaks);
  }
  fittings.finish(root);
  // The west end of Chuangye Road is a T junction, with the river beyond.
  sideStreet('east',659,176,false);sideStreet('east',1055,184,false);
  sideStreet('east',1420,430,true);sideStreet('bank',bankJunction[0],104,true);sideStreet('bank',1416,280,true);
  sideStreet('cross',junction,275,true);
  // Paved corner radii at the two right turns.
  for(const [x,z] of [[-width+10,-8],[-11,8]]){
    const apron=put(new T.Group(),x,0,z,PI/4,root);
    paving(apron,8,8,0,0,-.009);
  }
  for(const d of [0,width]){
    const rd=d?'bank':'east';
    zebra(rd,-15);zebra(rd,15,true);
    zebra('cross',d+(d? -16:16),!d);
    if(!d)zebra('cross',-16);
  }
  zebra('east',1055);zebra('east',1055,true);
  zebra('cross',crossing);zebra('cross',crossing,true);
  zebra('cross',junction-13);zebra('cross',junction+13,true);
  for(const back of [false,true]){
    const dir=back?-1:1;
    for(const d of [30,52]){
      const group=place(new T.Group(),'cross',crossing-dir*d,0,back);
      for(const x of [1.8,5.4])flat(group,diamond,x,0,1.25,3.2,.034);
    }
    const straight=place(new T.Group(),'cross',junction-dir*44,0,back);
    for(const x of [1.8,5.4])flat(straight,arrow,x,0,1.2,4.9,.035);
    for(const [d,kind] of [[school,'school'],[crossing,'cross'],[bus,'bus']])
      place(traffic.sign(kind),'cross',d-dir*(kind==='cross'?20:0),edge.cross+.55,back);
    board('cross',school-dir*slowBefore,back,'学校区域','限速 30 km/h');
    place(traffic.sign('limit40'),'cross',school+dir*slowAfter,edge.cross+.55,back);
    board('cross',bus-dir*14,back,'公交站','注意行人');
  }
  for(const rd of ['east','bank']){
    for(const d of [43,79]){
      const g=place(new T.Group(),rd,d,0,true);
      flat(g,bendArrow,4.2,0,1.92,5.4,.036);
      flat(g,arrow,7.8,0,1.14,4.8,.035);
      const turn=place(new T.Group(),'cross',rd==='bank'?width-d:d,0,rd==='east');
      const ar=flat(turn,bendArrow,5.4,0,1.92,5.4,.036);
      ar.scale.x*=-1;
    }
  }
  for(const {first:road,tip:d} of [A6,B6]){
    place(traffic.sign('uturn'),road,d-62,1.66);
    place(traffic.sign('cross'),road,road==='east'?1003:393,edge[road]+.7);
  }
  // The southern opening has a yellow grid. The northern U-turn is
  // distinguished by the planted end of the divider, beyond the turning arc.
  flat(place(new T.Group(),'east',A6.tip+13),net,0,0,median*2,9.6,.037);
  const planter=place(new T.Group(),'bank',B6.tip+20);
  box(planter,0xb9b5a0,0,.2,0,median*2,.4,4);
  const flowers=paint(256,128,(c,w,h)=>{
    c.fillStyle='#4d6f32';c.fillRect(0,0,w,h);
    c.drawImage(leaves.image,0,0,w,h);
    for(let i=0;i<230;i++){
      c.fillStyle=['#feaa49','#ffe0b8','#d53538'][i%3];
      c.beginPath();c.arc(random()*w,10+random()*h*.58,1+random()*3,0,2*PI);c.fill();
    }
  });
  put(new T.Mesh(unit,mat('white',{map:flowers})),0,.65,0,0,planter).scale.set(4.25,.56,3.7);
  caster(planter);
  for(const rd of ['east','bank']){
    light(rd,-17,true,'left');light('cross',rd==='east'?-15:width+12.5,rd==='east','right');
    light(rd,rd==='east'?1436:1432,false,'end');
  }
  light('east',1067,false,'cross');light('east',1043,true,'cross');
  // Blue practice markers and overhead road signs use original lettering.
  for(const {first:rd,origin,tip} of [A6,B6]){
    const east=rd==='east';
    board(rd,origin+13,false,east?'6 号线 A':'6 号线 B','考试起点');
    board(rd,tip-88,false,east?'经十东路方向':'世纪大道方向',east?'网状线前掉头':'花坛前掉头',true);
    board(rd,235,true,'← 左转','考试路段');
    board(rd,119,true,'← 创业路',east?'清源大街 ↑':'绣源河东岸 ↑',true);
    const parkSign=place(traffic.sign('parking'),rd,origin,edge[rd]+.64);parkSign.name='park-'+rd;
    const bay=place(new T.Group(),rd,origin+35);
    const w=edge[rd];
    flat(bay,mat(0x53eed1,{transparent:true,opacity:.22}),w-1.26,0,2.48,70,.033);
    for(let n=-35;n<35;n+=5)flat(bay,lines,w-2.5,n+1.5,.09,3,.036);
    bay.name='bay-'+rd;
  }
  board('cross',junction-67,false,'清河大街','←   创业路   →',true);
  board('cross',junction+67,true,'清河大街','←   创业路   →',true);
  board('cross',A6.blueSign,false,'右转 →','绣源河东岸',true);
  board('cross',B6.blueSign,true,'右转 →','清源大街',true);
  board('east',194,false,'取水点','注意避让');
  const riverBay=root.getObjectByName('bay-bank'),eastBay=root.getObjectByName('bay-east');
  const bankSign=root.getObjectByName('park-bank'),eastSign=root.getObjectByName('park-east');
  const hero=traffic.car(0xe8eef5),slow=traffic.car(0xd25239),ped=traffic.walker(0xf7ad48);
  const cars=[0x435d76,0xe9edf4,0x427089,0x9a4240,0xf5f3ec].map(color=>traffic.car(color));
  root.add(hero,slow,ped,...cars);
  for(const {first:rd,origin} of [A6,B6]){
    for(let i=0;i<2;i++)at(traffic.walker(i?0xf4e7bf:0x469da2),street(rd,origin+8+i*.95,edge[rd]+.96),.16,i?.54:PI-.54);
  }
  function move(obj,p,offset=0){
    obj.position.set(p.x,0,p.z);obj.rotation.y=p.a+offset;
  }
  let lastX=1e6,lastZ=1e6;
  function render(state,p,outside,boundary=0){
    const {route,s,step,t}=state,track=tracks[route],A=route==='6A';
    const {first,last,west,right,tip,back,u,tail}=track;
    if(abs(p.x-lastX)+abs(p.z-lastZ)>12){
      for(const o of cityBlocks)o.visible=(p.x-o.position.x)**2+(p.z-o.position.z)**2<238**2;
      lastX=p.x;lastZ=p.z;
    }
    hero.visible=outside;move(hero,p);
    riverBay.visible=bankSign.visible=A;eastBay.visible=eastSign.visible=!A;
    for(const l of lights){
      const active=l.tag==='left'?l.rd===first&&step?.type==='turn'&&step.signal:
        l.tag==='cross'&&step?.signal&&step.type==='cross'&&l.back===(s>back);
      const green=l.tag==='left'&&l.rd===first||l.tag==='right'&&l.back===(!A)||l.tag==='cross';
      l.object.userData.set(active?state.light:green?'green':'red');
    }
    slow.visible=!!step&&(step.type==='pass'||step.returning||s>track.pass-100&&s<track.pass);
    if(slow.visible)move(slow,track.pose(state.carS,5.4));
    ped.visible=!!step?.walker;
    if(ped.visible){move(ped,street('cross',crossing,state.pedX,!A),PI/2);ped.userData.walk(state.pedX*4);}
    const cross=s>west&&s<right+20;
    const rd=s<west?first:cross?'cross':last;
    const d=cross?(A?s-west:width-(s-west)):s<u?tip-u+s:s<west?tip+back-s:s-tail;
    const reverse=cross?!A:s>u&&s<west;
    cars.forEach((o,i)=>{
      const phase=i*73+40+(reverse?1:-1)*t*7.7-d;
      const dist=(phase%365+365)%365-170+d;
      const atJunction=gaps[rd].some(([n])=>abs(dist-n)<24&&(rd!==first||abs(n-tip)>250));
      o.visible=!(rd===first&&dist>=tip-boundary||atJunction||rd==='cross'&&
        (dist>width-27||dist<30||abs(dist-crossing)<27)||abs(s-west)<50||abs(s-right)<57);
      if(o.visible)move(o,street(rd,dist,(rd==='cross'?0:median)+(i%2?1.8:5.4),!reverse));
    });
  }
  return {root,render};
};
