'use strict';

// Static roadside models. Each model is one indexed mesh. Its clones reuse the
// geometry, a 1024px atlas and a single opaque material with cutouts for leaves.
window.avenueAssets = function avenueAssets(T, paint) {
  const {sin, cos, PI} = Math;
  const palette = new Map(), cache = new Map();
  function random(seed) {
    let n = seed >>> 0;
    return () => ((n = (Math.imul(1664525,n)+1013904223) >>> 0) / 4294967296);
  }
  const atlas = paint(1024,1024,c => {
    const rnd = random(7196);
    function rect(x,y,w,h,color) {
      c.fillStyle=color; c.fillRect(x,y,w,h);
    }
    function oval(x,y,w,h,color,a=0) {
      c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,h,a,0,PI*2); c.fill();
    }
    // Each crown is a cluster of smaller boughs. Long hanging sprays give the
    // willows a distinct outline even at the far end of the avenue.
    function leaves(x,willow) {
      c.save(); c.translate(x,0);
      c.beginPath(); c.rect(7,6,498,500); c.clip();
      const greens=willow
        ? ['#345f46','#4e8049','#6c9b4a','#8cb650','#a9ca66','#c4da79']
        : ['#2b5946','#3d7648','#538f4c','#70aa56','#94bf58','#b4d16d'];
      for (let j=0;j<56;j++) {
        const a=j*2.40, r=Math.sqrt((j+.5)/56), cx=250+r*175*cos(a), cy=(willow?180:246)+r*(willow?104:150)*sin(a);
        const tone=Math.max(0,Math.min(3,Math.floor(3.2-cy/102+rnd()*1.6)));
        const rad=38+rnd()*31;
        oval(cx,cy,rad,rad*.85,greens[tone]);
        for (let i=0;i<64;i++) {
          const u=rnd()*PI*2, s=Math.sqrt(rnd()), bx=cx+cos(u)*s*rad*1.05, by=cy+sin(u)*s*rad;
          const col=greens[Math.min(5,tone+(by<cy?1:0)+(rnd()>.78?1:0))];
          oval(bx,by,3+rnd()*12,4+rnd()*11,col,u);
          if (willow && i%5===0) {
            const length=(50+rnd()*125)*(1+Math.abs(bx-256)/650);
            const bend=(bx-256)*.11, phase=rnd()*5;
            for(let y=0;y<length;y+=7) {
              const v=y/length, dx=bend*v+sin(v*4+phase)*7;
              oval(bx+dx+rnd()*4,by+y,2+4*(1-v),7+rnd()*6,col,(rnd()-.5)*.43);
            }
          }
        }
      }
      c.restore();
    }
    leaves(0,true); leaves(512,false);
    // One section of grey stone pavers, including porous joints and the
    // dappled shade of the tree in the middle. All four copies join end to end.
    rect(0,512,512,512,'#9aa4a1');
    for(let j=0;j<32;j++) for(let i=-1;i<16;i++) {
      const x=i*32+(j%2)*16, y=512+j*16;
      const v=190+Math.floor(rnd()*19);
      rect(x,y,31,15,'rgb('+v+','+(v+2)+','+(v-5)+')');
      rect(x,y,31,1,'#ffffff30');
    }
    const shade=c.createRadialGradient(283,774,24,283,774,205);
    shade.addColorStop(0,'#18394650'); shade.addColorStop(1,'#18394600');
    rect(0,512,512,512,shade);
    for(let j=0;j<280;j++){
      const a=rnd()*PI*2,r=Math.sqrt(rnd());
      oval(274+178*r*cos(a),784+153*r*sin(a),5+19*rnd(),4+15*rnd(),'#15334416',a);
    }
    rect(0,512,10,512,'#aab4af');
    // Vertical window bays. Their returns, piers and rooflines are 3D.
    function glazing(x,y,w,h,col) {
      rect(x-2,y-2,w+4,h+4,'#e2e9e9');
      rect(x,y,w,h,col);
      rect(x,y,w,4,'#28435766');
      rect(x,y+h*.19,w,1.5,'#e4edec');
      rect(x+w/2-1,y,2,h,'#d3dfdf');
    }
    rect(512,512,128,512,'#bf6050');
    rect(640,512,128,512,'#ebd9bf');
    rect(768,512,128,512,'#c7d3d6');
    for (let i=0;i<8;i++) {
      const y=512+64*i;
      rect(532,y,88,64,'#edece6');
      glazing(538,y+5,25,49,'#49768c');
      glazing(580,y+5,34,49,'#628ba4');
      rect(532,y+61,88,3,'#aeac9d');
      rect(640,y,128,4,'#b5a592');
      glazing(651,y+10,31,40,i%3?'#526b7f':'#7a94a0');
      glazing(710,y+10,44,40,i%2?'#506377':'#60788a');
      rect(699,y+49,66,8,'#cfbaa1');
      rect(699,y+57,66,3,'#988778');
      rect(768,y,128,2,'#a1b4c3');
      for(let j=0;j<4;j++) glazing(772+31*j,y+12,27,39,(i+j)%3?'#61869b':'#547589');
    }
    rect(896,512,128,512,'#fff');
  });
  // Mipmaps at distance soften the fine stems and the small window panes.
  atlas.anisotropy=Math.min(4,atlas.anisotropy);
  const material=new T.MeshBasicMaterial({
    vertexColors:true, map:atlas, alphaTest:.4, side:T.DoubleSide
  });

  // Coordinates use the positive X verge internally. Reflect the x coordinate
  // of every vertex for the opposite side, keeping a consistent Z alignment.
  function model(side=1) {
    const pos=[], uv=[], rgb=[], idx=[];
    function vertex(p,color,l,u=960,v=760) {
      if (!palette.has(color)) palette.set(color,new T.Color(color));
      const tint=palette.get(color);
      pos.push(side*p[0],p[1],p[2]); rgb.push(tint.r*l,tint.g*l,tint.b*l);
      uv.push(u/1024,1-v/1024);
    }
    function quad(a,b,c,d,color,l=1,h=l,tex) {
      const i=pos.length/3;
      const [x,y,x2,y2]=tex||[960,760,960,760];
      vertex(a,color,l,x,y2); vertex(b,color,l,x2,y2);
      vertex(c,color,h,x2,y); vertex(d,color,h,x,y);
      idx.push(i,i+1,i+2,i,i+2,i+3);
    }
    function top(x,y,z,w,d,color,l=1,tex) {
      const a=x-w/2, b=x+w/2, u=z-d/2, v=z+d/2;
      quad([a,y,v],[b,y,v],[b,y,u],[a,y,u],color,l,l,tex);
    }
    function box(x,y,z,w,h,d,color,shade=.81) {
      const a=x-w/2, b=x+w/2, u=z-d/2, v=z+d/2, t=y+h;
      const left=side===1?.95:.74, right=1.69-left;
      quad([a,y,u],[a,y,v],[a,t,v],[a,t,u],color,left*shade,left);
      quad([b,y,v],[b,y,u],[b,t,u],[b,t,v],color,right*shade,right);
      quad([a,y,v],[b,y,v],[b,t,v],[a,t,v],color,shade,1);
      quad([b,y,u],[a,y,u],[a,t,u],[b,t,u],color,.72*shade,.72);
      top(x,t,z,w,d,color,1.06);
    }
    // Tapered stems and metal tubes. Rings are shared by adjacent faces.
    function stem(x,y,z,a,b,d,r,s,color,n=7) {
      const first=pos.length/3;
      for(let i=0;i<n;i++){
        const u=2*PI*i/n, dx=cos(u), dz=sin(u), f=.8+.26*(-dx*side*.8+dz*.6);
        vertex([x+r*dx,y,z+r*dz],color,f*.87);
        vertex([a+s*dx,b,d+s*dz],color,f);
        const k=first+2*i, next=first+(2*i+2)%(2*n);
        idx.push(k,k+1,next,next,k+1,next+1);
      }
    }
    function finish() {
      const g=new T.BufferGeometry(), root=new T.Group();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.setIndex(idx); g.computeBoundingSphere();
      root.add(new T.Mesh(g,material));
      return root;
    }
    return {quad,top,box,stem,finish};
  }

  function makeRow(kind,seed,side) {
    const rnd=random(41752+seed*3083+side*7919+kind.charCodeAt(0)*813);
    const {quad,top,box,stem,finish}=model(side);
    const water=kind==='water', cross=kind==='cross';
    const concrete=0xc1c7c3;
    box(.13,-.15,0,.26,.32,32,concrete);
    box(2.93,-.19,0,5.34,.345,32,0xacaeaa);
    box(water?6.8:7.3,-.53,0,water?2.4:3.4,.63,32,0x83aa5c);
    for(let z=-15.5;z<16;z++) {
      top(.13,.174,z,.252,.98,0xdfe1d7,z%2===.5?.99:.95);
      quad([-.002,0,z-.49],[-.002,0,z+.49],[-.002,.167,z+.49],[-.002,.167,z-.49],concrete,.52,.94);
    }
    function crown(x,y,z,w,h,angle,willow,tint,shade) {
      const dx=Math.cos(angle)*w*.5, dz=Math.sin(angle)*w*.5;
      const u=willow?0:512;
      quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
        tint,shade*.68,shade,[u+4,5,u+508,507]);
    }
    function tree(z,willow) {
      const x=2.22+(rnd()-.5)*.26, h=(willow?7.5:6.4)+rnd()*1.8;
      const width=(willow?5.7:4.7)+rnd()*1.3;
      const tilt=(rnd()-.5)*.28;
      const bark=0x806449, r=.135+rnd()*.064;
      box(x,.16,z,1.54,.07,1.62,0xb7bcb0);
      top(x,.235,z,1.36,1.43,0x605847);
      top(x,.24,z,.62,.67,0x514736);
      stem(x,.24,z,x+tilt*.3,1.55,z,r*1.26,r,0xf4f2dd);
      stem(x+tilt*.3,1.55,z,x+tilt,3.25,z,r,.113,bark);
      const base=rnd()*PI;
      const tint=[0xfff9ec,0xe9ffe6,0xfff8d0,0xedf5ff][Math.floor(rnd()*4)];
      for(let j=0;j<4;j++) {
        const a=base+PI*.5*j, y=2.39+rnd()*.72;
        const dx=cos(a), dz=sin(a), d=width*(.12+rnd()*.08);
        stem(x+tilt*.8,y,z,x+d*dx,h*.56,z+d*dz,.092,.04,bark,5);
        const bottom=willow ? Math.max(2.72,h*.30) : h*.40;
        crown(x+d*dx,bottom+rnd()*.36,z+d*dz,
          width*.76,h*(willow?.60:.53),a+PI*.5,willow,tint,.8+rnd()*.23);
      }
      crown(x,h*.44,z,width*.76,h*.60,base+.61,willow,tint,1.09);
      crown(x,h*.46,z,width*.78,h*.57,base+2.18,willow,tint,1.02);
    }
    function hedge(z,length) {
      const height=.66+rnd()*.33, color=rnd()>.46?0x639445:0x537f47;
      box(6.48,.09,z,1.28,height*.79,length,color,.48);
      for(let j=0;j<length;j+=2) {
        const gold=rnd()<.17;
        const tint=gold?0xffce57:0xe0efbe;
        const p=z-length*.5+j+1;
        crown(5.8,.03,p,2.5,height+.46+rnd()*.38,PI*.5,false,tint,gold?1.35:.96);
        crown(6.3,.10,p,1.86,height+.69,.34,false,tint,1.1);
      }
    }
    for(let k=0;k<4;k++) {
      const z=k*8-12;
      top(2.93,.16,z,5.34,8,0xffffff,1,[2,514,509,1022]);
      tree(z, !cross && (kind==='east' || rnd()>.25));
      if(!water && (k+seed)%5!==2) hedge(z,7.94);
    }
    // A blue foot, a tapered shaft and a single curved arm reaching over the road.
    const x=1.38, z=seed%2===0?-.62:.6, h=cross?8.1:8.65;
    const steel=0xd7e0e3, blue=0x286898;
    box(x,.16,z,.49,.14,.49,0x9ba6aa);
    stem(x,.3,z,x,.45,z,.21,.16,blue,9);
    stem(x,.45,z,x,1.66,z,.16,.135,blue,9);
    stem(x,1.66,z,x,h,z,.134,.068,steel,9);
    // The arm bends from vertical to horizontal in the XY plane.
    const path=[[x,h],[x-.06,h+.35],[x-.32,h+.72],[x-.78,h+1.03],[x-1.48,h+1.29],[x-2.52,h+1.44],[x-3.35,h+1.49]];
    for(let i=1;i<path.length;i++) {
      const [a,b]=path[i-1], [d,e]=path[i];
      const q=Math.atan2(e-b,d-a), dx=-.065*sin(q), dy=.065*cos(q);
      quad([a+dx,b+dy,z+.062],[d+dx,e+dy,z+.062],[d-dx,e-dy,z+.062],[a-dx,b-dy,z+.062],steel,.68,.96);
      quad([a+dx,b+dy,z-.062],[d+dx,e+dy,z-.062],[d-dx,e-dy,z-.062],[a-dx,b-dy,z-.062],steel,.64,.82);
      quad([a+dx,b+dy,z-.062],[d+dx,e+dy,z-.062],[d+dx,e+dy,z+.062],[a+dx,b+dy,z+.062],steel,.59);
    }
    box(x-3.62,h+1.37,z,1.13,.20,.41,0x536b7d);
    top(x-3.66,h+1.368,z,.96,.36,0xfffbe4);
    if(water) {
      box(6.26,.09,0,.32,.24,32,concrete);
      for(let p=-15;p<16;p+=2) box(6.26,.31,p,.13,.99,.13,0x546c71);
      for(const y of [.58,.93,1.27]) box(6.26,y,0,.116,.085,32,0x789391);
    }
    return finish();
  }

  function makeBuilding(kind) {
    const {quad,top,box,finish}=model();
    const red=kind==='red', tower=kind==='tower', factory=kind==='factory';
    if(kind==='fence') {
      box(0,0,0,54,.42,.53,0xbbc2bc);
      box(0,.42,0,54,3.3,.22,0x28665a);
      box(0,3.72,0,54,.12,.32,0xabbab6);
      for(let x=-26.8;x<=27;x+=5.36) box(x,.42,0,.17,3.36,.36,0xaab7b4);
      for(let x=-26.8;x<26.7;x+=1.34) {
        const y=.81+.21*sin(x*1.8), h=.82+.24*cos(x*1.4);
        quad([x,.45,.113],[x+1.34,.45,.113],[x+1.34,h,.113],[x,y,.113],0x498473,.75,1);
      }
      return finish();
    }
    const w=red?42:tower?34:53, d=tower?19:22, h=red?27:tower?58:11;
    const wall=red?0xc45c4d:tower?0xe7d6bc:0xc4d0d6;
    const frame=red?0xe4dfd5:tower?0xbca88f:0x7596ab;
    const roof=red?0xc36053:tower?0x655c54:0x36769a;
    box(0,0,0,w,h,d,wall,.65);
    const left=red?512:tower?640:768;
    function face(width,depth,count,direction) {
      const visible=width-(red?5:1.7), pitch=visible/count;
      const facing=(x,y,v)=>[x*cos(direction)+v*sin(direction),y,v*cos(direction)-x*sin(direction)];
      const repeats=tower?2:1, start=factory?1.7:1.9, end=h-(red?1.65:.66);
      for(let i=0;i<count;i++){
        const a=-visible/2+pitch*i, b=a+pitch-.04;
        for(let j=0;j<repeats;j++) {
          const y=start+(end-start)*j/repeats, t=start+(end-start)*(j+1)/repeats;
          const light=.86+.14*cos(direction)-.13*sin(direction);
          quad(facing(a,y,depth/2+.045),facing(b,y,depth/2+.045),
            facing(b,t,depth/2+.045),facing(a,t,depth/2+.045),
            0xffffff,light*.88,light,[left+2,514,left+126,factory?638:1022]);
        }
      }
    }
    for(let j=0;j<4;j++) {
      if(j%2===0) face(w,d,red?9:tower?7:9,j*PI/2);
      else face(d,w,red?4:3,j*PI/2);
    }
    box(0,0,0,w+.38,.75,d+.36,frame);
    box(0,h,0,w+.57,.67,d+.55,roof);
    if(red){
      for(let i=-4;i<=4;i++) {
        const x=i*37/9;
        box(x,h-1.35,d/2+.1,3,.87,.22,0xf3efe6);
        box(x+1.97,.7,d/2+.13,.47,h-1,.4,0xb45746);
      }
      box(0,.72,d/2+.1,6.2,2.84,.44,0x455e68);
      box(0,3.55,d/2+.42,7,.24,1.04,frame);
    }
    if(factory) {
      for(let i=-4;i<=4;i++) {
        box(i*5.68,.7,d/2+.07,.19,h-.72,.28,frame);
      }
      for(const x of [-14,14]) {
        box(x,.72,d/2+.27,8.52,4.14,.24,0x6590a5);
        box(x,4.88,d/2+.42,9,.43,1.08,roof);
      }
      for(const x of [-18,-6,6,18]) box(x,h+.65,0,7.4,1.1,12,0x9caeb7);
    }
    if(tower) {
      for(const x of [-11.53,0,11.53]) {
        box(x,.7,d/2,.75,h-.71,.58,frame);
        box(x,h+.67,0,8.5,1.94,13,frame);
        box(x,h+2.61,0,9.5,.59,13.87,roof);
      }
      box(0,h+.68,-3,12.7,4.1,9.5,frame);
      box(0,h+4.78,-3,14,.71,10.8,roof);
      for(const y of [4.1,29.5,55.2]) box(0,y,0,w+.58,.52,d+.55,frame);
    }
    return finish();
  }
  function copy(key,build) {
    if(!cache.has(key)) cache.set(key,build());
    return cache.get(key).clone();
  }
  return {
    row:(kind,seed,side)=>copy([kind,seed,side].join('/'),()=>makeRow(kind,seed,side)),
    building:kind=>copy(kind,()=>makeBuilding(kind))
  };
};
