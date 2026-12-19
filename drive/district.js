'use strict';
// Both directions use the same world, so landmarks remain on the same side
// of the street when the driver comes back.
window.createDistrict=function({T,scene,traffic,mat,paint,put,paving,flat,asphalt,lines,arrow}){
  const {PI,cos,sin,abs}=Math;
  const {street,edge,tracks,median,width,bankJunction,solidLength}=Chengdong;
  const assets=avenueAssets(T,paint);
  const root=new T.Group();
  scene.add(root);
  const at=(o,p,y=0,r=0)=>put(o,p.x,y,p.z,p.a+r,root);
  const place=(o,rd,d,r=0,back=false)=>at(o,street(rd,d,r,back));
  const unit=new T.BoxGeometry(1,1,1);
  function box(parent,color,x,y,z,w,h,d){
    const o=put(new T.Mesh(unit,mat(color)),x,y,z,0,parent);
    o.scale.set(w,h,d);return o;
  }
  flat(root,mat(0x85ac68),-400,0,3000,4100,-.36);
  const cityBlocks=[];
  function block(o,p,h=0,r=0){
    at(o,p,h,r);cityBlocks.push(o);
  }
  const gray=mat(0x999fa4),water=mat(0x62b0cc),path=mat(0xb8bec1);
  // Low clipped hedges follow the planted medians on the two divided roads.
  const leaves=paint(512,128,(c,w,h)=>{
    let seed=773;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    c.fillStyle='#394f27';c.fillRect(0,28,w,h);
    for(let i=0;i<5500;i++){
      const x=random()*w,y=6+random()*h+Math.sin(x*.05)*3;
      c.fillStyle='hsl('+(72+random()*24)+' 40% '+(32+random()*12-y*.15)+'%)';
      c.beginPath();c.ellipse(x,y,2+random()*5,2+random()*3,random()*3,0,PI*2);c.fill();
    }
  });
  leaves.wrapS=T.RepeatWrapping;
  const hedge=mat('white',{map:leaves,side:T.DoubleSide,alphaTest:.5});
  const roadColors=mat('white',{vertexColors:true,side:T.DoubleSide});
  // Group markings, curb faces and median planting into short batches for
  // frustum culling. Samples follow the bend instead of intersecting tiles.
  function section(rd,from,to,holes,exits){
    const wide=edge[rd],divided=rd!=='cross',m=divided?median:0;
    const near=(s,list,k=0)=>list.some(([pos,gap])=>abs(s-pos)<gap+k);
    const v=[],c=[],leafPts=[],leafUV=[],shade=new T.Color();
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
    ribbon(-wide,wide,rd==='cross'?.004:0,asphalt);
    if(rd==='bank'){
      ribbon(-wide-11,-wide,-.03,path);
      ribbon(-wide-120,-wide-11,-.14,water);
    }
    for(let d=from;d<to;d+=4){
      const s=d+2;
      if(near(s,holes))continue;
      for(const k of [1,-1]){
        const x=k*wide;
        if(!near(s,exits))quad(d,d+4,x-k*.23,x-k*.1,.025,.025,0xf3f3e9);
        quad(d,d+4,k*(m+.15),k*(m+.27),.023,.023,divided?0xfaf9ea:0xf5c041);
        quad(d,d+4,k*(m+7.12),k*(m+7.26),.022,.022,0xf5f4ea);
        const solid=near(s,holes,solidLength)&&!near(s,holes,1);
        if(d%8===0||solid)quad(d,d+(solid?4:3.25),k*(m+3.52),k*(m+3.68),.026,.026,0xf5f3ed);
        if(divided){
          quad(d,d+4,k*m,k*m,0,.21,0xb8b6ab);
          quad(d,d+4,k*m,k*(m-.27),.21,.21,0xe1dccc);
          const w=m-.31,h=rd==='bank'?.69:.97;
          const a=street(rd,d,k*w),b=street(rd,d+4,k*w);
          leafPts.push(a.x,.21,a.z,b.x,.21,b.z,b.x,h+.09,b.z,a.x,.21,a.z,b.x,h+.09,b.z,a.x,h+.09,a.z);
          leafUV.push(0,0,1,0,1,1,0,0,1,1,0,1);
          quad(d,d+4,k*(w-.01),k*(w-.16),.2,h,0x496936);
          quad(d,d+4,k*(w-.16),0,h,h,rd==='bank'&&d%36===0?0xc6bb4d:0x83a246);
          if(k===1)quad(d,d+4,m,m+1.13,.012,.012,0x434d50);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    root.add(new T.Mesh(geo,roadColors));
    if(leafPts.length){
      const top=new T.BufferGeometry();
      top.setAttribute('position',new T.Float32BufferAttribute(leafPts,3));
      top.setAttribute('uv',new T.Float32BufferAttribute(leafUV,2));
      root.add(new T.Mesh(top,hedge));
    }
    for(let d=from+16;d<to;d+=32){
      for(const side of [-1,1]){
        const river=rd==='bank'&&side<0;
        if(!near(d,exits,14)||river){
          const kind=river?'water':rd;
          const row=assets.row(kind,abs((d-16)/32+side)%6,side);
          if(rd==='bank'&&d>620&&d<1270){
            const a=street(rd,d-16,side*wide),b=street(rd,d+16,side*wide);
            row.scale.z=Math.hypot(b.x-a.x,b.z-a.z)/32+.005;
          }
          block(row,street(rd,d,side*wide));
        }
        if(!river&&d%64!==16&&!near(d,exits,23)){
          let kind='factory';
          if(rd==='east'&&side===-1&&d>240&&d<530)kind='red';
          else if(rd==='east'&&d<0||rd==='cross'&&side===1&&d<181||rd==='bank'&&d<0)kind='tower';
          else if(rd==='bank'&&d<750||rd==='cross'&&d>738&&side===1)kind='fence';
          else if((d+16)%192===0||rd==='cross'&&side===1)continue;
          block(assets.building(kind),street(rd,d,side*(wide+(kind==='fence'?12:25))),-.36,-side*PI/2);
        }
      }
    }
  }
  const gaps={east:[[0,18],[365,9],[659,11],[1055,16],[1264,16],[1420,19]],
    bank:[[0,18],bankJunction,[1195,17],[1416,18]],cross:[[0,18],[535,12],[width,18]]};
  for(const rd of ['east','bank','cross']){
    const breaks=gaps[rd].filter(([d])=>![365,1264,1195].includes(d));
    for(let s=-256;s<(rd==='cross'?width:1664);s+=128)section(rd,s,Math.min(s+128,rd==='cross'?width:1664),gaps[rd],breaks);
  }
  // The west end of Chuangye Road is a T junction, with the river beyond.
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
  sideStreet('east',659,176,false);sideStreet('east',1055,184,false);
  sideStreet('east',1420,430,true);sideStreet('bank',bankJunction[0],104,true);sideStreet('bank',1416,280,true);
  sideStreet('cross',535,275,true);
  // Paved corner radii at the two right turns.
  for(const [x,z] of [[-width+10,-8],[-11,8]]){
    const apron=put(new T.Group(),x,0,z,PI/4,root);
    paving(apron,8,8,0,0,-.009);
  }
  function zebra(rd,d,reverse=false,stop=true){
    const hub=place(new T.Group(),rd,d,0,reverse),w=edge[rd];
    const clear=rd==='cross'||[0,535,1055].includes(d);
    for(let j=-Math.floor((w-.28)/.81);j<=Math.floor((w-.28)/.81);j++){
      if(clear||Math.abs(j*.81)>median)flat(hub,lines,j*.81,0,.41,3.7,.036);
    }
    if(stop)flat(hub,lines,w/2,3.45,w-.35,.31,.037);
    return hub;
  }
  for(const d of [0,width]){
    const rd=d?'bank':'east';
    zebra(rd,-15);zebra(rd,15,true);
    zebra('cross',d+(d? -16:16),!d);
    if(!d)zebra('cross',-16);
  }
  zebra('east',1055);zebra('east',1055,true);
  zebra('cross',345);zebra('cross',345,true);
  zebra('cross',522);zebra('cross',548,true);
  const diamond=mat('white',{alphaTest:.3,map:paint(96,160,c=>{
    c.strokeStyle='white';c.lineWidth=9;c.beginPath();c.moveTo(48,6);c.lineTo(90,80);c.lineTo(48,154);c.lineTo(6,80);c.closePath();c.stroke();
  })});
  for(const back of [false,true]){
    const dir=back?-1:1;
    for(const d of [30,52]){
      const group=place(new T.Group(),'cross',345-dir*d,0,back);
      for(const x of [1.8,5.4])flat(group,diamond,x,0,1.25,3.2,.034);
    }
    const straight=place(new T.Group(),'cross',535-dir*44,0,back);
    for(const x of [1.8,5.4])flat(straight,arrow,x,0,1.2,4.9,.035);
    for(const [d,kind] of [[190,'school'],[345,'cross'],[742,'bus']])
      place(traffic.sign(kind),'cross',d-dir*(kind==='cross'?20:0),edge.cross+.55,back);
  }
  const bendArrow=mat('white',{alphaTest:.3,map:paint(128,256,c=>{
    c.beginPath();c.fillStyle='#faf9ec';
    for(const [x,y] of [[68,256],[68,80],[50,80],[50,118],[4,61],[50,4],[50,41],[94,41],[94,256]])c.lineTo(x,y);
    c.closePath();c.fill();
  })});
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
  for(const [road,d] of [['east',1260],['bank',1190]]){
    const grp=place(new T.Group(),road,d+12);
    flat(grp,gray,0,0,4.8,.5,.02);
    for(const k of [-1,1])for(let j=-2;j<=2;j++){
      const line=flat(grp,mat(0xf5be46),j*2,0,.14,5.9,.037);line.rotation.z=k*PI/4;
    }
    place(traffic.sign('uturn'),road,d-62,1.66);
    place(traffic.sign('cross'),road,road==='east'?1003:393,edge[road]+.7);
  }
  const lights=[];
  function light(rd,d,back,tag){
    const gantry=place(new T.Group(),rd,d,edge[rd]+.65,back);
    const x=(rd==='cross'?5.4:tag==='left'?4.2:7.8)-edge[rd]-.65;
    box(gantry,0x657986,0,3.5,0,.22,7,.22);
    box(gantry,0xced5d8,x/2,6.92,0,1-x,.19,.2);
    const object=put(traffic.light(true),x,.45,.14,0,gantry);
    object.scale.setScalar(1.24);
    lights.push({object,tag,rd,back});
  }
  for(const rd of ['east','bank']){
    light(rd,-17,true,'left');light('cross',rd==='east'?-15:width+12.5,rd==='east','right');
    light(rd,rd==='east'?1436:1432,false,'end');
  }
  light('east',1067,false,'cross');light('east',1043,true,'cross');
  // Blue practice markers and overhead road signs use original lettering.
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
  }
  for(const rd of ['east','bank']){
    const east=rd==='east';
    board(rd,east?258:173,false,east?'6 号线 A':'6 号线 B','考试起点');
    board(rd,east?1140:1062,false,east?'经十东路':'世纪大道','↑   前方路口',true);
    board(rd,235,true,'← 左转','考试路段');
    board(rd,119,true,'← 创业路',east?'清源大街 ↑':'绣源河东岸 ↑',true);
    const parkSign=place(traffic.sign('parking'),rd,east?245:160,edge[rd]+.64);parkSign.name='park-'+rd;
    const bay=place(new T.Group(),rd,east?280:195);
    const w=edge[rd];
    flat(bay,mat(0x53eed1,{transparent:true,opacity:.22}),w-1.26,0,2.48,70,.033);
    for(let n=-35;n<35;n+=5)flat(bay,lines,w-2.5,n+1.5,.09,3,.036);
    bay.name='bay-'+rd;
  }
  for(const back of [true,false]){
    board('cross',190+(back?-5:5),back,'学校区域','考试路段');
    board('cross',742+(back?-5:5),back,'公交站','考试路段');
  }
  board('cross',468,false,'清河大街','←   创业路   →',true);
  board('cross',602,true,'清河大街','←   创业路   →',true);
  board('cross',width-94,false,'右转 →','绣源河东岸');
  board('cross',94,true,'右转 →','清源大街');
  board('east',194,false,'取水点','注意避让');
  const riverBay=root.getObjectByName('bay-bank'),eastBay=root.getObjectByName('bay-east');
  const bankSign=root.getObjectByName('park-bank'),eastSign=root.getObjectByName('park-east');
  const hero=traffic.car(0xe8eef5),slow=traffic.car(0xd25239),ped=traffic.walker(0xf7ad48);
  const cars=[0x435d76,0xe9edf4,0x427089,0x9a4240,0xf5f3ec].map(color=>traffic.car(color));
  root.add(hero,slow,ped,...cars);
  for(const [rd,d] of [['east',253],['bank',168]]){
    for(let i=0;i<2;i++)at(traffic.walker(i?0xf4e7bf:0x469da2),street(rd,d+i*.95,edge[rd]+.96),.16,PI/2);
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
    if(ped.visible){move(ped,street('cross',345,state.pedX,!A),PI/2);ped.userData.walk(state.pedX*4);}
    const cross=s>west&&s<right+20;
    const rd=s<west?first:cross?'cross':last;
    const d=cross?(A?s-west:width-(s-west)):s<u?tip-u+s:s<west?tip+back-s:s-tail;
    const reverse=cross?!A:s>u&&s<west;
    cars.forEach((o,i)=>{
      const phase=i*73+40+(reverse?1:-1)*t*7.7-d;
      const dist=(phase%365+365)%365-170+d;
      const junction=gaps[rd].some(([n])=>abs(dist-n)<24&&(rd!==first||abs(n-tip)>250));
      o.visible=!(rd===first&&dist>=tip-boundary||junction||rd==='cross'&&
        (dist>width-27||dist<30||abs(dist-345)<27)||abs(s-west)<50||abs(s-right)<57);
      if(o.visible)move(o,street(rd,dist,(rd==='cross'?0:median)+(i%2?1.8:5.4),!reverse));
    });
  }
  return {root,render};
};
