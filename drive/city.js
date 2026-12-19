/* Original street scenery. Each 24 m block uses one indexed mesh with a shared
   sign atlas and baked directional colours, including its pavement and trees. */
window.makeStreets = function makeStreets(T) {
  const atlas = document.createElement('canvas');
  atlas.width = 2048;
  atlas.height = 1024;
  const ctx = atlas.getContext('2d');
  const signs = [
    ['泉城书店','#247a84'], ['春晓花房','#ae555f'], ['邻里超市','#df803c'], ['一品香面馆','#ab4340'],
    ['青禾药房','#228668'], ['山泉茶社','#45685c'], ['麦香烘焙','#b36d40'], ['小城咖啡','#525468'],
    ['明湖水饺','#ad493a'], ['山野户外','#377b91'], ['东城眼镜','#265584'], ['便利商店','#28796e'],
    ['泉水人家','#ad533c'], ['素问书屋','#526776'], ['橙子果铺','#c67832'], ['鲜花小站','#916384'],
    ['和风理发','#566c73'], ['百味鲁菜','#9b5145'], ['山水画廊','#44638c'], ['便民服务','#3a768c'],
    ['泉城小学','#942e30'], ['泉城公园站','#16576e'], ['泉城公交','#1b786d'], ['济南 · 泉城','#1c7795']
  ];
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 2048, 1024);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  signs.forEach(([name, bg], i) => {
    const u = i % 4 * 512, v = (i >> 2) * 128;
    ctx.save();
    ctx.translate(u, v);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffffff26';
    ctx.fillRect(0, 12, 512, 3);
    ctx.fillRect(0, 113, 512, 3);
    ctx.fillStyle = '#fffcf0';
    ctx.font = '700 69px "PingFang SC","Microsoft YaHei",sans-serif';
    const gap = name.length <= 4 ? 90 : 77;
    Array.from(name).forEach((c, n) => ctx.fillText(c, 256 + (n - (name.length - 1)/2) * gap, 68));
    ctx.restore();
  });

  function poster(id, title, fg, bg, schedule = false) {
    const x = (id - 24) * 128;
    ctx.save();
    ctx.translate(x, 768);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = fg;
    if (schedule) {
      ctx.fillRect(0, 0, 128, 40);
      ctx.font = '700 17px sans-serif';
      ctx.fillStyle = 'white';
      ctx.fillText('公交线路', 64, 24);
      for (let j = 0; j < 5; j++) {
        const y = 55 + 39*j;
        ctx.fillStyle = j%2 ? '#247e80' : '#4580ae';
        ctx.fillRect(10, y, 28, 18);
        ctx.font = '700 12px sans-serif';
        ctx.fillStyle = 'white';
        ctx.fillText('K'+(36+9*j), 24, y+9);
        ctx.fillStyle = '#718990';
        ctx.fillRect(45, y+2, 64, 3);
        ctx.fillRect(45, y+8, 52, 2);
        ctx.fillRect(45, y+14, 66, 2);
      }
    } else {
      ctx.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
      Array.from(title).forEach((c,j)=>ctx.fillText(c,64,43+40*j));
      ctx.fillStyle = '#ffcf81';
      ctx.beginPath(); ctx.arc(93,193,15,0,2*Math.PI);ctx.fill();
      for(let j=0;j<3;j++){
        ctx.fillStyle=['#72c0ca','#4092b4','#276088'][j];
        ctx.beginPath(); ctx.moveTo(0,256);
        for(let k=0;k<=128;k++)ctx.lineTo(k,211+13*j+Math.sin(k*.037+j*2)*9);
        ctx.lineTo(128,256); ctx.fill();
      }
    }
    ctx.restore();
  }
  poster(24,'泉城济南','#fffdf2','#197b96');
  poster(25,'山清水秀','#15486b','#eaf5f5');
  poster(26,'','#247b80','#f5fbfb',true);
  poster(27,'文明出行','#ffffff','#30749b');

  // The empty strip next to the posters fits two leafy sprays, a flowering
  // one and two bark textures. Keep the white sample at (.8, .119) clear.
  const TAU = Math.PI * 2;
  const leaves = [0xfff8e9,0xe2f5e9,0xffedbd,0xeef7ff];
  const flowers = 0xffeee5;
  function vegetation() {
    let seed=8452;
    const random=()=>(seed=seed*16807%2147483647)/2147483647;
    function oval(x,y,w,h,a,color) {
      ctx.fillStyle=color;
      ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,TAU);ctx.fill();
    }
    const shades=['#193629','#234333','#335838','#456b40','#577e45','#709850','#91ad5b','#aac275','#c6d98a'];
    ctx.clearRect(512,768,768,256);
    for(let tile=0;tile<3;tile++) {
      ctx.save();ctx.translate(512+256*tile,768);
      ctx.beginPath();ctx.rect(4,4,248,248);ctx.clip();
      for(let j=0;j<72;j++) {
        const a=j*2.4,r=Math.sqrt((j+.5)/72)*(.84+random()*.24);
        const x=128+95*r*Math.cos(a),y=128+91*r*Math.sin(a);
        const size=14+random()*11,tone=Math.min(5,Math.floor(5.4-y/58+random()));
        oval(x,y,size*.82,size*.72,a,shades[tone-1]);
        for(let k=0;k<14;k++) {
          const t=random()*TAU,s=Math.sqrt(random())*size;
          const u=x+Math.cos(t)*s,v=y+Math.sin(t)*s;
          const f=Math.max(0,tone+(v<y?1:-1));
          oval(u,v,5,4,t,shades[f]);
          for(let m=0;m<4;m++) {
            const b=random()*TAU;
            const color=tile===2&&random()<.36?(v<y?'#ffd3bf':'#ca8885'):shades[f+(random()>.62?2:1)];
            oval(u+5*Math.cos(b),v+5*Math.sin(b),1+random(),1+random()*3,b,color);
          }
        }
      }
      ctx.restore();
    }
    for(const x of [1280,1408]) {
      ctx.fillStyle=x===1280?'#695949':'#deddd1';
      ctx.fillRect(x,768,128,256);
      for(let j=0;j<310;j++)
        oval(x+6+random()*116,785+random()*220,.4+random()*1.4,1+random()*13,
          (random()-.5)*.3,random()<.55?'#342d253d':'#f1e6c83d');
    }
  }
  vegetation();
  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new T.MeshBasicMaterial({map, vertexColors:true, alphaTest:.4, side:T.DoubleSide});
  const palette = new Map();
  const cache = new Map();
  const warm = 0xffda88;
  function rgb(tint) {
    if (!palette.has(tint)) palette.set(tint,new T.Color(tint));
    return palette.get(tint);
  }
  function generate(i, side, kind) {
    let seed = (Math.imul(i + 6289, 1638077) ^ (side * 0x71af365)) >>> 0;
    function rnd() {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const pick = a => a[Math.floor(rnd()*a.length)];
    const pos=[], uv=[], colors=[], idx=[];
    const frontLight = side > 0 ? 1.02 : .78;
    const blue = 0x415b6b, trim = 0xe5e8df, concrete = 0xc8ccc6;
    // Build the right side, rotating the whole block for the opposite carriageway.
    function vertex(p,c,f,u=.8,v=.119) {
      const col=rgb(c);
      pos.push(p[0]*side,p[1],p[2]*side);
      colors.push(col.r*f,col.g*f,col.b*f);
      uv.push(u,v);
    }
    function quad(a,b,c,d,color,light=1,rim=light,sign=-1) {
      const first=pos.length/3;
      if (sign>=0) {
        const tall=sign>=24;
        const u=tall?(sign-24)*128:(sign%4)*512;
        const v=tall?768:(sign>>2)*128;
        const u0=(u+6)/2048,u1=(u+(tall?122:506))/2048;
        const v0=1-(v+(tall?250:122))/1024,v1=1-(v+6)/1024;
        vertex(a,color,light,u0,v0); vertex(b,color,light,u1,v0);
        vertex(c,color,rim,u1,v1); vertex(d,color,rim,u0,v1);
      } else {
        vertex(a,color,light); vertex(b,color,light); vertex(c,color,rim); vertex(d,color,rim);
      }
      idx.push(first,first+1,first+2,first,first+2,first+3);
    }
    // x is positive distance from the road centre. y is the bottom height.
    function facade(x,y,z,w,h,color,l=frontLight,r=l,sign=-1) {
      const a=z-w/2,b=z+w/2;
      quad([x,y,a],[x,y,b],[x,y+h,b],[x,y+h,a],color,l,r,sign);
    }
    function end(x,y,z,d,h,color,dir=1,l=1,r=l,sign=-1) {
      const a=x-dir*d/2,b=x+dir*d/2;
      quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],color,l,r,sign);
    }
    function top(x,y,z,d,w,color,l=1,r=l) {
      const a=z-w/2,b=z+w/2,n=x-d/2,f=x+d/2;
      quad([n,y,a],[n,y,b],[f,y,b],[f,y,a],color,l,r);
    }
    function box(x,y,z,d,h,w,color,base=.87) {
      const xl=x-d/2, xr=x+d/2;
      const bright=side>0?.93:.72, dim=1.65-bright;
      facade(xl,y,z,w,h,color,base*frontLight,frontLight);
      facade(xr,y,z,w,h,color,.68*base,.68);
      end(x,y,z+w/2,d,h,color,1,bright*base,bright);
      end(x,y,z-w/2,d,h,color,-1,dim*base,dim);
      top(x,y+h,z,d,w,color,1.09);
      top(x,y,z,d,w,color,.60);
    }
    function disc(x,y,z,rx,rz,color,f=.82) {
      const k=pos.length/3;
      for(let j=0;j<9;j++){
        const a=TAU*j/9;
        vertex([x+Math.cos(a)*rx,y,z+Math.sin(a)*rz],color,f);
        if(j>=2)idx.push(k,k+j-1,k+j);
      }
    }
    function pole(a,b,r1,r2,col,n=6,bark=0) {
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      const len=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dy);
      const px=flat?dy/flat:1,py=flat?-dx/flat:0;
      const sx=-dz*py/len,sy=dz*px/len,sz=(dx*py-dy*px)/len;
      const k=pos.length/3;
      for (let j=0;j<n;j++){
        const t=j*TAU/n,ct=Math.cos(t),st=Math.sin(t);
        const vx=px*ct+sx*st,vy=py*ct+sy*st,vz=sz*st;
        const light=.72+.28*side*(-vx*.8+vz*.6);
        const u=bark?(bark+64+56*st)/2048:.8;
        vertex([a[0]+r1*vx,a[1]+r1*vy,a[2]+r1*vz],col,light*(bark?.66:.83),u,bark?.008:.119);
        vertex([b[0]+r2*vx,b[1]+r2*vy,b[2]+r2*vz],col,light,u,bark?.242:.119);
        const j0=k+j*2,j1=k+((j+1)%n)*2;
        idx.push(j0,j1,j0+1,j1,j1+1,j0+1);
      }
    }
    // A central spray with smaller, outward-leaning branches around it.
    // Keep 3+5*n random samples so later street furniture stays in place.
    function tuft(x,y,z,rx,ry,rz,green,n=6) {
      const rot=rnd()*TAU,leanX=(rnd()-.5)*.25,leanZ=(rnd()-.5)*.25;
      for(let k=0;k<n;k++){
        const a=rot+TAU*k/(n-1)+(rnd()-.5)*.35,dx=Math.cos(a),dz=Math.sin(a);
        const w=(k?.63:.98)*(.93+rnd()*.16),h=ry*(k?.71:1)*(.92+rnd()*.16);
        const cy=y+ry*(rnd()-.5)*.42;
        const bx=x+rx*dx*(k?.54:0),bz=z+rz*dz*(k?.54:0);
        const tx=bx+rx*(leanX+dx*.1),tz=bz+rz*(leanZ+dz*.1);
        const sx=rx*dz*w,sz=-rz*dx*w;
        const light=k?.95+side*.29*(-dx*.8+dz*.6):1.07;
        const variant=Math.floor(rnd()*4),tile=green===flowers?2:variant%2;
        const u=(640+256*tile)/2048,du=(variant<2?124:-124)/2048;
        const t=pos.length/3;
        vertex([bx-sx,cy-h,bz-sz],green,light*.58,u-du,4/1024);
        vertex([bx+sx,cy-h,bz+sz],green,light*.58,u+du,4/1024);
        vertex([tx+sx,cy+h,tz+sz],green,light,u+du,252/1024);
        vertex([tx-sx,cy+h,tz-sz],green,light,u-du,252/1024);
        idx.push(t,t+1,t+2,t,t+2,t+3);
      }
    }
    function tree(x,z,h,green,detailed=true) {
      const r=h*.28;
      const bark=pick([0xf3ece8,0xffefdf,0xf3f4ed]);
      const p=[x+.12*(rnd()-.5),h*.36,z+.18*(rnd()-.5)];
      pole([x,.12,z],[x,1.10,z],.195,.145,0xffffff,6,1408);
      pole([x,1.10,z],p,.149,.135,bark,6,1280);
      pole(p,[x+.2,h*.69,z],.14,.06,bark,6,1280);
      for (let j=0;j<(detailed?3:2);j++){
        const a=TAU*((rnd()-.5)*.15+j/3);
        const xx=x+r*.55*Math.cos(a),zz=z+r*.64*Math.sin(a),yy=h*(.60+rnd()*.09);
        pole(p,[xx,yy,zz],.104,.05,bark,5,1280);
        tuft(xx,yy,zz,r*.52,r*.68,r*.61,green);
      }
      tuft(x-.05,h*.79,z,r*.78,h*.26,r*.87,green,detailed?8:6);
      if(detailed) {
        tuft(x+r*.41,h*.86,z-r*.34,r*.55,r*.75,r*.54,green);
        tuft(x-r*.45,h*.77,z+r*.4,r*.57,r*.69,r*.58,green);
      }
    }
    function streetTree(z) {
      const x=9.95,h=6.51+rnd()*1.45;
      const green=(i%12===3&&rnd()>.48)?warm:pick(leaves);
      disc(x+.28,.164,z-.27,2.46,2.49,0x9da9a8,.95);
      disc(x+.12,.166,z-.05,1.34,1.2,0x8a9896);
      box(x,.16,z,2.22,.15,2.34,0xe3e2d8);
      top(x,.315,z,2.01,2.12,0x586347);
      for(let j=-1;j<=1;j++){
        const f=pick(leaves);
        tuft(x-.5,.53,z+j*.62,.52,.34,.47,f,5);
      }
      tree(x,z,h,green);
    }
    function lamp(z) {
      const x=7.79;
      disc(x,.164,z,.53,.5,0x929998);
      box(x,.16,z,.46,.21,.46,0x83909a);
      pole([x,.32,z],[x,.94,z],.18,.15,blue);
      pole([x,.94,z],[x,7.54,z],.108,.068,0x91a9b4);
      pole([x,6.49,z],[7.46,7.56,z],.056,.047,blue);
      pole([x+.08,7.45,z],[7.25,7.64,z],.078,.062,blue);
      box(7.43,7.56,z,.44,.094,.33,0x395268);
      box(7.43,7.52,z,.39,.044,.28,0xfffbe6);
      if(i%4===0 || kind==='park') {
        box(x+.5,4.36,z,1.08,.043,.046,blue);
        box(x+.5,2.60,z,1.08,.043,.046,blue);
        for(const d of [-1,1])end(x+.54,2.62,z+d*.014,.84,1.74,0xffffff,d,.89,1,kind==='park'?25:24);
      }
    }
    function bench(x,z) {
      disc(x,.165,z,.65,1.44,0x99a4a2);
      for(const j of [-.92,.92])box(x,.16,z+j,.51,.38,.094,blue);
      for(let j=0;j<3;j++)box(x-.18+j*.18,.54,z,.164,.088,2.44,0xad7957);
      for(const j of [-.92,.92])box(x+.24,.6,z+j,.058,.5,.078,blue);
      for(let j=0;j<2;j++)box(x+.2,.77+j*.18,z,.054,.155,2.44,0xc48c5c);
    }
    function bins(x,z) {
      box(x,.16,z,.49,.93,.95,0x566879);
      box(x,1.09,z,.55,.09,1.02,0xb9c7c5);
      for (const s of [-1,1]){
        const c=z+s*.225;
        facade(x-.25,.25,c,.426,.61,s>0?0x2a867a:0x427398);
        facade(x-.25,.89,c,.35,.137,0x1f353e);
        facade(x-.255,.68,c,.18,.038,0xd5e6df);
      }
    }
    function sidewalk() {
      box(10.62,-.19,0,6.84,.35,24,0xc3c8c7);
      top(10.76,.161,0,6.44,24,0xced0ca,1.02,.92);
      for(let j=-11.25;j<12;j+=1.5){
        top(7.37,.176,j,.34,1.48,pick([0xdadcd5,0xe2e2db,0xdfdfd9]));
        facade(7.2,.16,j,1.48,.016,0xd1d4cf,.75,1.0);
        top(10.76,.162,j-.73,6.43,.021,0xa7b4b6);
      }
      for(const x of [8.99,10.5,12.02,13.53])top(x,.162,0,.019,24,0x9eaaaa);
      top(11.36,.163,0,.34,24,0xd5b86e);
      for(const x of [11.24,11.36,11.48])top(x,.164,0,.031,24,0xe6c97c);
      top(13.64,.163,0,.72,24,0xb3bcb9,1,.72);
    }
    function tower(x,z,w,h,style) {
      const d=11.4,glazing=pick([0x8bafc4,0x8ca9bb,0x8aa9c0,0x7da3b8]);
      const wall=pick([0xc4cdd1,0xc6c9be,0xced3d0,0xd6d0c4]);
      box(x,-1,z,d,h+1,w,wall,.66);
      box(x+.21,h,z,d*.56,1.22,w*.5,0xbbc5c3);
      const x0=x-d/2-.04;
      if(style) {
        facade(x0,2,z,w-.88,h-2.8,glazing,.57,1.12);
        for(let j=0;j<5;j++)facade(x0-.018,.6,z+(j-2)*w*.19,.16,h-.6,wall,.78,1.13);
        for(let j=4;j<h-2;j+=3.2)facade(x0-.04,j,z,w-.57,.18,wall);
        for(const s of [-1,1]) {
          const zz=z+s*(w*.5+.04);
          end(x,2,zz,d-.99,h-2.8,glazing,s,.56,.97);
          for(let j=4;j<h-2;j+=3.2)end(x,j,zz+s*.02,d-.82,.16,wall,s,.7,.9);
          for(let j=0;j<3;j++)end(x+(j-1)*2.7,2,zz+s*.04,.2,h-2,wall,s,.78,.95);
        }
      } else {
        for(let j=4;j<h-1.7;j+=3.12){
          facade(x0,j,z,w-1.21,1.84,glazing,.63,1.03);
          for(const s of [-1,1])end(x,j,z+s*(w/2+.03),d-1.43,1.84,glazing,s,.61,.89);
        }
        for(let j=0;j<5;j++)facade(x0-.05,2,z+(j-2)*w*.18,.98,h-3,wall,.74,.99);
        for(const s of [-1,1])end(x,3,z+s*(w/2+.061),1.26,h-3,wall,s,.7,1);
      }
    }
    function store(x,z,w,id) {
      const awning=pick([0xdddaca,0xe6e2d6,0xc7d0cf]);
      const glass=[0x8bb8c4,0x76a6b3,0x8ea89c,0xaaa899,0x748e9f][id%5];
      const door=[0,-1,1,0,1][id%5];
      box(x-.36,.16,z,.74,.17,w-.032,0xb0b4ac);
      facade(x-.02,.33,z,w-.15,2.7,0x426473,.55,1.08);
      facade(x-.05,.43,z,w-.44,2.09,glass,.39,1.08);
      for(let j=-2;j<=2;j++)facade(x-.09,.33,z+j*w*.18,.065,2.56,0x385466);
      facade(x-.08,.4,z,w-.4,.26,0x435967);
      facade(x-.11,1.28,z,w-.45,.043,0xf4ede0);
      // Recesses, double glass doors, handles and shop displays.
      const entry=z+door*w*.25;
      facade(x-.125,.33,entry,1.87,2.24,0x314c55,.9,1);
      facade(x-.137,.4,entry,1.73,2.08,glass,.3,.8);
      facade(x-.148,.4,entry,.047,2.08,0x354e5b);
      for(const dir of [-1,1]) {
        facade(x-.151,.96,entry+dir*.097,.034,.54,0xe9eee8);
        facade(x-.16,1.5,entry+dir*.434,.81,.061,0xeee9d5);
      }
      const display=z+(door>0?-1:1)*w*.31;
      if(id%2===0)facade(x-.125,.71,display,.78,1.43,0xffffff,.91,.96,id%4===0?25:27);
      else {
        facade(x-.12,.73,display,1.23,.38,0xd7bb8c,.6,.8);
        facade(x-.13,1.1,display,1.28,.061,0xe3ddd1);
        for(let i=-1;i<=1;i++)facade(x-.107,1.53,display+i*.42,.13,.093,0xf0ddb9);
      }
      box(x-.18,2.82,z,.51,1.13,w-.09,0x6b8285);
      facade(x-.447,2.84,z,w-.108,1.09,0xffffff,.94,1,id);
      box(x-.52,2.57,z,1.14,.21,w-.06,awning);
      if(id%3===1) {
        const cloth=[0xc56455,0x466e60,0xd68740,0x42808e][id%4];
        for(let j=-4;j<=4;j++) {
          const a=z+(j-.5)*(w-.17)/9,b=z+(j+.5)*(w-.17)/9;
          const fabric=j%2===0?cloth:0xf6f1de;
          quad([x-1.52,2.41,a],[x-1.52,2.41,b],[x-.39,2.74,b],[x-.39,2.74,a],fabric,.98,1.12);
          facade(x-1.52,2.25,(a+b)/2,b-a,.16,fabric,.79,.95);
        }
      }
      if(id%3===0) {
        const sz=z+w*.38;
        box(x-.82,2.92,sz,1.46,.96,.12,0x527380);
        for(const dir of [-1,1])end(x-.81,2.94,sz+dir*.07,1.39,.91,0xffffff,dir,.95,.99,id);
      }
    }
    function building(school=false) {
      const x=school?20.8:14.64+rnd()*.53;
      const floors=school?3:2+Math.floor(rnd()*5);
      const h=4.3+floors*3.16,w=school?22.7:21.75+rnd()*1.7;
      const p=school?0:Math.floor(rnd()*3);
      const glass=pick([0x70a3bf,0x75a1b9,0x6c9eb5,0x86a8bb]);
      const wall=school?0xf1ddbf:pick([0xe9e3d6,0xd1dad9,0xdfd9c7,0xe8e8e0,0xebdcc9]);
      const frame=school?0xb9684d:pick([0x788b94,0x95a4a8,0xabc0c1,0xce9772,0xd4c5ad]);
      box(x+5.6,-.85,0,11.2,h+.85,w,wall,.9);
      for(const s of [-1,1]) {
        const edge=s*(w/2+.024);
        end(x+5.6,.16,edge,11.2,.52,frame,s,.72,.89);
        end(x+4.9,.79,edge,7.18,2.39,glass,s,.58,.87);
        for(let j=-2;j<=2;j++)end(x+4.9+j*1.5,.72,edge+s*.022,.16,2.49,wall,s,.87,1);
        end(x+4.9,3.19,edge+s*.04,7.36,.21,frame,s,.89,1);
      }
      box(x+5.57,h,0,11.61,.29,w+.23,trim);
      box(x+4.86,h+.16,1,6.52,1.34,w*.58,concrete);
      box(x+4.86,h+1.49,1,6.72,.13,w*.60,trim);
      box(x+5.4,4,0,11.67,.21,w+.12,frame);
      if(!school) {
        const idBase=Number(i)*7+(side>0?0:4);
        for(let j=0;j<3;j++)store(x,(j-1)*w/3,w/3,((idBase+j)%20+20)%20);
      }
      for(let j=0;j<floors;j++){
        const y=4.82+j*3.16;
        for(let k=0;k<6;k++){
          const z=(k-2.5)*w/6;
          const ww=p===1?w/6-.09:2.63;
          facade(x-.02,y-.065,z,ww+.108,2.2,0x536974,.75,.84);
          facade(x-.035,y,z,ww,2.06,glass,.57,rnd()>.25?1.18:.94);
          facade(x-.043,y,z,.078,2.09,0xc0cece);
          if(p===0)facade(x-.044,y+1.49,z,ww,.065,trim);
        }
        for(const s of [-1,1]){
          const z=w/2+.018;
          for(let k=0;k<3;k++)end(x+2+k*3.31,y,s*z,2.32,2,glass,s,.56,.95);
        }
        if(p!==1){
          box(x-.12,y-.23,0,.37,.17,w-.1,frame);
          facade(x-.01,y-.48,0,w-.08,.24,wall,.84,.67);
        } else facade(x-.047,y-.25,0,w-.11,.21,frame);
      }
      for(const s of [-1,1]){
        box(x-.075,.18,s*(w/2-.26),.42,h-.17,.46,frame);
        box(x-.105,4.15,s*(w/6),.38,h-4.12,p===2?.82:.23,p===2?frame:wall);
      }
      if(school) {
        facade(x-.065,.20,0,18.6,3.45,0x617f8d,.41,1.15);
        for(let j=-3;j<=3;j++)box(x-.11,.21,j*2.66,.43,3.68,.46,0xd4c8b7);
      }
    }
    function fence(x,z,w) {
      box(x,.09,z,.35,.39,w,concrete);
      box(x,.48,z,.40,.07,w,trim);
      for(let j=-w/2+.35;j<w/2;j+=.58)box(x,.51,z+j,.043,1.04,.055,blue);
      for(const h of [.65,1.43])box(x,h,z,.086,.079,w,blue);
      for(let j=-w/2+.19;j<w/2;j+=3.25)box(x,.40,z+j,.19,1.26,.2,blue);
    }
    function schoolGate() {
      building(true);
      for(const d of [-1,1]){
        fence(14.33,d*8.3,7.4);
        box(14.18,.13,d*4.6,1.35,4.05,.92,0x98453c);
        box(14.18,4.18,d*4.6,1.38,.18,1.08,trim);
        box(14.18,.16,d*4.6,1.48,.54,1.14,0x989a98);
        box(14.18,1.22,d*4.6,1.41,.12,.98,trim);
        tree(17.37,d*8.75,6.79,pick(leaves),false);
      }
      box(14.15,3.36,0,1.42,1.08,9.9,0xb34d42);
      box(14.15,4.43,0,1.61,.19,10.31,trim);
      facade(13.42,3.39,0,5.34,1.02,0xffffff,.94,1,20);
      fence(14.51,0,8.22);
      for (let j=-4;j<=4;j++)pole([13.22,.18,j*.98],[13.22,.82,j*.98],.085,.069,0x85949d);
    }
    function station() {
      const x=10.21;
      top(x,.165,0,3.04,10.92,0x9aa5a2);
      for(const z of [-4.73,-1.56,1.56,4.73]){
        box(x+.59,.16,z,.18,2.53,.15,blue);
        box(x+.59,.16,z,.28,.36,.28,0x709098);
      }
      for(const z of [-3.12,0,3.12]){
        box(x+.58,.48,z,.09,1.93,2.99,0x46737b);
        facade(x+.52,.56,z,2.87,1.75,0x91b4b0,.62,1.16);
      }
      for(let j=0;j<3;j++)facade(x+.49,.58,(j-1)*.964,.88,1.74,0xffffff,.85,1,j===1?26:25);
      bench(x-.31,-3.12);bench(x-.31,3.12);
      box(x-.36,2.61,0,2.76,.25,10.92,0x1b7876);
      box(x-.36,2.86,0,2.89,.10,11.01,0xebf4f2);
      box(x-.36,2.96,0,2.42,.06,10.24,0x50929a);
      facade(x-1.76,2.46,0,3.28,.52,0xffffff,.98,1,21);
      box(x-1.72,2.43,0,.055,.55,3.31,blue);
      const sx=8.24,sz=5.18;
      box(sx,.17,sz,.33,2.45,.72,blue);
      for(const dir of [-1,1]){
        end(sx,.51,sz+dir*.37,.97,1.94,0xffffff,dir,1,1,26);
        end(sx,2.45,sz+dir*.37,1.55,.41,0xffffff,dir,1,1,22);
      }
      bins(9.15,-5.57);
    }
    function pavilion(x) {
      box(x,.16,0,5.76,.34,5.76,concrete);
      for(const d of [-1,1])for(const f of [-1,1]){
        box(x+2*d,.48,2*f,.29,3.36,.29,0xa04a38);
        box(x+2*d,3.49,2*f,.53,.25,.53,0x9b4932);
      }
      box(x,3.41,0,4.72,.22,4.72,0xae6045);
      box(x,3.72,0,5.26,.31,5.26,0x2e6263);
      function ring(a,y,b,t,tint) {
        for(const k of [-1,1]){
          quad([x-k*a,y,a],[x-k*a,y,-a],[x-k*b,t,-b],[x-k*b,t,b],tint,.74,1.2);
          quad([x+a,y,k*a],[x-a,y,k*a],[x-b,t,k*b],[x+b,t,k*b],tint,.66,1);
        }
      }
      ring(3.8,4.04,2.34,4.41,0x475a64);
      ring(2.34,4.41,.08,6.18,0x435769);
      for(const d of [-1,1])for(const f of [-1,1]){
        pole([x+.08*d,6.19,.08*f],[x+2.34*d,4.43,2.34*f],.085,.12,0x819294);
        pole([x+2.34*d,4.43,2.34*f],[x+3.98*d,4.35,3.98*f],.12,.13,0x819294);
      }
      pole([x,6.12,0],[x,6.74,0],.21,.04,0xd8a257);
    }
    function park() {
      top(24,.162,0,20,24,0xa7bf71);
      top(28,.164,0,11,24,0x67b3bb,.82,1.3);
      for(let j=0;j<6;j++){
        const z=(j-2.5)*3.52;
        tuft(24.15,.44,z,1.27,.59,1.64,leaves[0],7);
        tree(30.12,z,7.3+rnd()*1.6,pick(leaves),false);
      }
      box(14.76,.16,0,1.47,.52,23.98,0x4c8853);
      for(let j=0;j<13;j++)tuft(14.8,.82,(j-6)*1.79,.79,.55,.96,pick(leaves),5);
      for(const s of [-1,1]){
        tree(17.42,s*8,8.7,pick(leaves));
        tree(21.32,s*5.43,6.44,rnd()<.55?flowers:leaves[2],false);
      }
      if (i%3===0 || i===4) pavilion(19.25);
      else tree(18.1,0,8.15,leaves[1]);
      bench(13.12,2.55);
    }
    sidewalk();
    box(22,-.88,0,16,1.033,24,0xb5bfb5);
    if(kind!=='park') {
      for(const s of [-1,1]) {
        const z=s*10.89;
        tree(27.68,z*.72,7.84,pick(leaves),false);
      }
    }
    if (kind==='school') schoolGate();
    else if(kind==='park') park();
    else {
      building();
      if(kind==='bus') station();
      else if(i%3===0) { bins(8.61,3.2);bench(10.08,-3.22); }
    }
    if (kind==='school'||kind==='bus'){
      for(const s of [-1,1])streetTree(s*8.76);
      lamp(-6.79);
    } else {
      for(let n=-1;n<=1;n++)streetTree(n*8.15+(rnd()-.5)*.74);
      lamp(-4.07);
    }
    if(rnd()>.16) tower(36+rnd()*5, (rnd()-.5)*3.1, 14+rnd()*5,18+rnd()*28,rnd()>.52);
    if(rnd()>.5) tower(53+rnd()*5,(rnd()-.5)*6, 11+rnd()*5,34+rnd()*32,rnd()>.42);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  function block(i,side,kind='city') {
    const count=kind==='city'?15:kind==='park'?6:2;
    const variant=((i%count)+count)%count;
    const key=kind+':'+side+':'+variant;
    if(!cache.has(key))cache.set(key,generate(variant,side,kind));
    const g=new T.Group();
    g.add(new T.Mesh(cache.get(key),material));
    return g;
  }
  function dispose() {
    cache.forEach(g=>g.dispose());
    cache.clear();
    material.dispose();
    map.dispose();
  }
  return {block,dispose};
};
