// Three.js local coordinates, metres: +Y up, vehicles travel toward -Z.
window.makeTraffic = function makeTraffic(T) {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI, sides = [-1, 1];
  const metal = 0xa5b3bc, ink = 0x182431, trim = 0x293442;
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  const fixed = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1, 10, 7);
  const tubes = new Map(), colors = new Map();
  const rotation = new T.Euler(), matrix = new T.Matrix4(), v = new T.Vector3();
  function colorOf(c) {
    if (c.isColor) return c;
    if (!colors.has(c)) colors.set(c, new T.Color(c));
    return colors.get(c);
  }
  function shade(c, multiplier) {
    return colorOf(c).clone().multiplyScalar(multiplier);
  }
  function add(parent, object, x = 0, y = 0, z = 0) {
    parent.add(object);
    object.position.set(x, y, z);
    return object;
  }
  function cached(create) {
    const templates = new Map();
    return key => {
      if (!templates.has(key)) templates.set(key, create(key));
      return templates.get(key).clone();
    };
  }

  // Bake the many small rigid parts to a single buffer per lit/unlit surface.
  class Batch {
    constructor() { this.pos = []; this.col = []; }
    point(p, c) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(c.r, c.g, c.b);
    }
    quad(color, a, b, c, d) {
      const tint = colorOf(color);
      for (const p of [a,b,c,c,d,a]) this.point(p, tint);
    }
    strip(a, b, shades) {
      for (let i = 0; i < a.length - 1; ++i)
        this.quad(shades[i], a[i], b[i], b[i+1], a[i+1]);
    }
    primitive(geometry, color, x, y, z, w, h, d, rx, ry, rz) {
      matrix.makeRotationFromEuler(rotation.set(rx,ry,rz));
      matrix.scale(v.set(w,h,d));
      matrix.setPosition(x,y,z);
      const tint = colorOf(color), points = geometry.attributes.position;
      const ids = geometry.index.array;
      for (const id of ids) {
        v.fromBufferAttribute(points, id).applyMatrix4(matrix);
        this.pos.push(v.x, v.y, v.z);
        this.col.push(tint.r, tint.g, tint.b);
      }
    }
    box(c, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
      this.primitive(cube, c, x,y,z, w,h,d, rx,ry,rz);
    }
    oval(c, x,y,z, w,h,d) {
      this.primitive(sphere, c, x,y,z, w,h,d, 0,0,0);
    }
    cylinder(c, x,y,z, r,h, rx=0,rz=0, n=12) {
      if (!tubes.has(n)) tubes.set(n, new T.CylinderGeometry(1,1,1,n));
      this.primitive(tubes.get(n), c, x,y,z, r,h,r, rx,0,rz);
    }
    // A ring loft creates tapered limbs and clothing.
    rings(c, sections) {
      const rings = sections.map(([y,w,d,z=0]) => Array.from({length:11}, (_,i) =>
        [Math.cos(i * TAU / 10) * w, y, z + Math.sin(i * TAU / 10) * d]));
      const shades = Array(10).fill(c);
      for (let i = 1; i < rings.length; i++) this.strip(rings[i-1], rings[i], shades);
    }
    bake(material = paint) {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.col,3));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const mesh=new T.Mesh(g,material);
      mesh.receiveShadow=!material.isMeshBasicMaterial;
      return mesh;
    }
  }

  function texture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  const flat = new T.PlaneGeometry(1,1);
  const halo = texture(128,128,ctx => {
    const g = ctx.createRadialGradient(64,64,0,64,64,64);
    for (const [r,a] of [[0,1],[.4,.63],[.7,.22],[1,0]])
      g.addColorStop(r, 'rgba(255,255,255,' + a + ')');
    ctx.fillStyle = g; ctx.fillRect(0,0,128,128);
  });
  const shadow = new T.MeshBasicMaterial({
    map:halo, color:0x0a101f, transparent:true, opacity:.68, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
  });
  function footprint(parent, width, length, x = 0, z = 0) {
    const s = add(parent, new T.Mesh(flat,shadow), x,.018,z);
    s.rotation.x = -PI / 2;
    s.scale.set(width,length,1);
    return s;
  }

  // One small static environment for all cars, with the same blue sky and
  // tree-lined horizon as the streets. No reflection camera or per-frame update.
  const reflections=texture(512,256,c=>{
    const g=c.createLinearGradient(0,0,0,256);
    for(const [t,col] of [[0,'#548ac4'],[.34,'#adcee4'],[.5,'#e1e9ee'],[.51,'#727676'],[1,'#30353d']])
      g.addColorStop(t,col);
    c.fillStyle=g; c.fillRect(0,0,512,256);
    for(let i=0;i<32;i++){
      const x=i*16, h=21+15*Math.sin(i*7);
      c.fillStyle=i%2?'#50636e':'#667787';
      c.fillRect(x,128-h,16,h);
      c.fillStyle='#99a4aa'; c.fillRect(x,128-h,2,h);
      for(let y=128-h;y<128;y+=7)c.fillRect(x,y,16,1.8);
    }
    for(const x of [13,59,107,144,186,241,278,335,389,436,477]){
      const y=77+17*Math.sin(x);
      c.fillStyle='#353c3c';c.fillRect(x,y,3,130-y);
      for(let k=0;k<46;k++){
        c.fillStyle=['#364c42','#455e4a','#688262','#3d5444'][k%4];
        c.beginPath();c.arc(x+15*Math.cos(k*x),y+16*Math.sin(k),2+k%7,0,TAU);c.fill();
      }
    }
  });
  reflections.mapping=T.EquirectangularReflectionMapping;
  // Three texels set reflectance on rubber/trim, enamel, and glass. Keep
  // these surfaces in one draw call even on a crowded approach.
  const finishMap=new T.DataTexture(new Uint8Array([18,0,0,255,85,0,0,255,219,0,0,255]),3,1);
  finishMap.needsUpdate=true;
  const finish=new T.MeshPhongMaterial({
    vertexColors:true,side:T.DoubleSide,envMap:reflections,combine:T.MixOperation,
    reflectivity:.46,specularMap:finishMap,specular:0x374e69,shininess:112
  });
  function coachwork(trim,panels,windows){
    const car=new Batch(),uv=[];
    car.pos=trim.pos.concat(panels.pos,windows.pos);
    car.col=trim.col.concat(panels.col,windows.col);
    [trim,panels,windows].forEach((batch,k)=>{
      for(let i=0;i<batch.pos.length;i+=3)uv.push((k+.5)/3,.5);
    });
    const mesh=car.bake(finish);
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    // Bow the pane normals slightly for continuous highlights across the glass.
    const {position,normal}=mesh.geometry.attributes;
    for(let i=position.count-windows.pos.length/3;i<position.count;i++){
      v.fromBufferAttribute(normal,i);
      const outward=Math.sign(v.y), dy=position.getY(i)-1.18;
      if(Math.abs(v.z)>.2){
        v.x+=outward*.23*position.getX(i);
        v.z+=dy*.41;
      }else{
        v.y+=outward*dy*.36;
        v.z+=outward*.095*position.getZ(i);
      }
      v.normalize();normal.setXYZ(i,v.x,v.y,v.z);
    }
    return mesh;
  }
  // Occlusion is darkest at the four tyre patches and fades past the sills.
  const carShadow=shadow.clone();
  carShadow.opacity=.9;
  carShadow.map=texture(128,256,c=>{
    c.fillStyle='white';
    for(const s of sides)for(const z of [-1.417,1.398]){
      const x=64+s*32,y=128-z*39;
      c.drawImage(halo.image,x-14,y-13,28,26);
    }
    c.globalAlpha=.48;
    c.drawImage(halo.image,0,0,128,256);
    c.globalAlpha=.065;
    for(let i=0;i<16;i++)c.fillRect(18+i,21+i*2,92-2*i,214-4*i);
  });

  const plateMap = texture(512,160, ctx => {
    ctx.fillStyle='#124baa'; ctx.fillRect(0,0,512,160);
    ctx.strokeStyle='#edf6ff'; ctx.lineWidth=5; ctx.strokeRect(8,8,496,144);
    ctx.fillStyle='#fff'; ctx.textBaseline='middle'; ctx.textAlign='center';
    ctx.font='bold 99px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('鲁A·模拟车',256,85,464);
    ctx.fillStyle='#b1bbcf';
    for (const x of [82,430]) for (const y of [20,140]) {
      ctx.beginPath(); ctx.arc(x,y,5,0,TAU); ctx.fill();
    }
  });
  const plate = new T.MeshBasicMaterial({map:plateMap});
  const car = cached((color = 0x4288c8) => {
    const root = new T.Group(), body = new Batch(), lights = new Batch();
    const panels = new Batch(), windows = new Batch();
    const primary = colorOf(color), gloss = primary.clone().lerp(new T.Color(0xdfedff),.12);
    const dark = shade(color,.58), mid = shade(color,.84);
    const glass = 0x0b2339;
    const sections = [
      [-2.275,.72,.74], [-2.17,.838,.792], [-1.84,.899,.84], [-1.41,.915,.889],
      [-1.03,.911,.930], [-.56,.906,.94], [.3,.906,.955], [.94,.91,.966],
      [1.41,.915,.969], [1.73,.913,.953], [2,.89,.931], [2.19,.84,.90], [2.275,.74,.87]
    ];
    const shades = [ink,dark,mid,shade(primary,.74),mid,primary,shade(primary,.69),primary,gloss,primary,primary];
    for (const s of sides) {
      const waist = sections.map(([z,w,h]) => [
        [0,.167,z],[s*(w-.067),.167,z],[s*(w-.018),.238,z],
        [s*(w-.041),.335,z],[s*(w-.017),h-.335,z],[s*(w-.004),h-.204,z],
        [s*w,h-.158,z],[s*(w-.008),h-.137,z],[s*(w-.002),h-.056,z],
        [s*(w-.071),h,z],[s*(w-.18),h+.018,z],[0,h+.023,z]
      ]);
      for (let i=1; i<waist.length; ++i) panels.strip(waist[i-1],waist[i],shades);
      for (const end of [waist[0],waist[waist.length-1]]) {
        const center = end.map(p => [0,p[1],p[2]]);
        panels.strip(end,center,shades);
      }
      // Windows and pillars follow the changing width of the cabin.
      const baseF=[s*.852,.906,-1.09], baseR=[s*.848,.936,1.633];
      const topF=[s*.668,1.427,-.295], topR=[s*.669,1.427,.765];
      panels.quad(primary,baseF,topF,topR,baseR);
      const side = (y,z) => [s*(.859 - .355*(y-.922)), y,z];
      body.quad(ink,side(.952,-.988),side(1.396,-.278),side(1.396,.745),side(.983,1.462));
      const pane=(y,z)=>[s*(.864-.355*(y-.922)),y,z];
      windows.quad(glass,pane(.973,-.915),pane(1.37,-.25),pane(1.37,.172),pane(.989,.213));
      windows.quad(glass,pane(.989,.309),pane(1.37,.267),pane(1.37,.721),pane(.997,1.066));
      windows.quad(glass,pane(1,1.108),pane(1.32,.807),pane(1.25,.94),pane(1.001,1.369));
      body.quad(metal,side(.951,-.98),side(.963,-.957),side(.995,1.424),side(.982,1.448));
      const seam = z=>[[s*.875,.273,z],[s*.897,.609,z],[s*.914,.797,z],[s*.913,.901,z],[s*.85,.968,z]];
      for(const z of [-.967,.217,1.011])body.strip(seam(z),seam(z+.008),[trim,trim,trim,trim]);
      body.box(trim,s*.9,.236,0,.047,.047,1.96);
      for (const z of [.037,.99]) {
        body.box(dark,s*.91,.811,z,.021,.045,.186);
        body.box(metal,s*.921,.824,z,.019,.028,.163);
      }
      body.box(ink,s*.896,1,-.77,.18,.038,.066,0,.22*s);
      panels.oval(primary,s*.997,1.035,-.77,.118,.064,.077);
      body.oval(trim,s*1.002,1.028,-.727,.095,.048,.039);
      for (const z of [-1.417,1.398]) {
        // Radial cross-section from the rounded tyre shoulder to the brake disc.
        const rim = (x,r,a) => [s*x,.325+r*Math.cos(a),z+r*Math.sin(a)];
        const profile = [[.729,.314],[.891,.325],[.914,.32],[.925,.285],
          [.922,.237],[.93,.224],[.935,.202],[.924,.196]];
        const colors = [0x161d22,0x25292d,0x191d20,0x24292e,0x10161c,0xb7c4d0,0x56626d];
        let prev;
        for (let i=0;i<=18;i++) {
          const a=i*TAU/18, edge=profile.map(([x,r])=>rim(x,r,a));
          if(i){
            body.strip(prev,edge,colors);
            for(const p of [prev[7],edge[7],rim(.924,0,0)])body.point(p,colorOf(0x212b35));
          }
          prev=edge;
        }
        // The recessed wheel well and painted arch follow just the upper arc.
        for(let i=-7;i<7;i++) {
          const arc=a=>[rim(.92,.308,a),rim(.921,.36,a),rim(.91,.379,a)];
          body.strip(arc(i*PI/12),arc((i+1)*PI/12),[0x0c1117,shade(primary,.82)]);
        }
        for (let i=0;i<5;i++) {
          const a=i*TAU/5;
          for(const f of sides){
            const spoke=(x,t)=>[rim(x,.045,a+f*t),rim(x,.206,a+f*(.18+t*.5))];
            body.strip(spoke(.932,.06),spoke(.944,.205),[0xadbcc7]);
            body.strip(spoke(.944,.205),spoke(.933,.32),[0x647888]);
          }
        }
        const hub=a=>[rim(.952,.062,a),rim(.958,.031,a),rim(.958,0,0)];
        for(let i=0;i<10;i++)body.strip(hub(i*TAU/10),hub((i+1)*TAU/10),[metal,trim]);
      }
      // Corner lamps and rear bumper reflectors.
      const f = (x,y,z) => [s*x,y,z];
      lights.quad(0xe9faff, f(.36,.628,-2.282),f(.407,.731,-2.282),f(.735,.696,-2.282),f(.717,.611,-2.282));
      lights.quad(0xe9faff, f(.735,.696,-2.282),f(.717,.611,-2.282),f(.832,.639,-2.181),f(.836,.729,-2.181));
      lights.quad(0xffae35, f(.832,.639,-2.181),f(.836,.729,-2.181),f(.88,.753,-2.016),f(.88,.685,-2.016));
      body.box(ink,s*.58,.336,-2.279,.215,.092,.024);
      lights.box(0xf9fcff,s*.577,.357,-2.295,.154,.022,.009);
      const lens = (x,y,z,h)=>[0,.13,.34,.56,.76,.94,1].map(t=>f(x,y-t*h,z));
      const bands=[0x4b1824,0xfa3341,0x8c1120,0xe3bdb6,0xc5162b,0x581628];
      const tail=[lens(.29,.813,2.284,.085),lens(.54,.821,2.284,.145),
        lens(.748,.817,2.284,.156),lens(.852,.85,2.199,.139),lens(.919,.86,1.889,.073)];
      for(let i=1;i<tail.length;i++)lights.strip(tail[i-1],tail[i],i<3?bands:bands.map(c=>c===0xe3bdb6?0xa71522:c));
      body.quad(trim,f(.544,.672,2.281),f(.554,.672,2.281),f(.522,.443,2.281),f(.51,.443,2.281));
      lights.box(0xe02f35,s*.62,.32,2.281,.157,.032,.014);
      body.box(metal,s*.617,.244,2.283,.181,.05,.018);
      body.box(ink,s*.617,.246,2.294,.153,.032,.01);
    }
    // Windshield, rear glass and roof.
    function screen(bottom,top) {
      const row = t=>{
        const [outer,inner,y,z]=bottom.map((v,i)=>v+(top[i]-v)*t);
        return [-outer,-inner,-inner+.023,inner-.023,inner,outer].map(x=>[x,y,z]);
      };
      panels.strip(row(0),row(.068),[primary,ink,ink,ink,primary]);
      const a=row(.068),b=row(.951);
      panels.quad(primary,a[0],b[0],b[1],a[1]);
      panels.quad(primary,a[4],b[4],b[5],a[5]);
      body.quad(ink,a[1],b[1],b[2],a[2]);
      body.quad(ink,a[3],b[3],b[4],a[4]);
      windows.quad(glass,a[2],b[2],b[3],a[3]);
      panels.strip(b,row(1),[primary,ink,ink,ink,primary]);
    }
    screen([.852,.783,.906,-1.09],[.668,.615,1.427,-.295]);
    screen([.848,.738,.936,1.633],[.669,.593,1.427,.765]);
    for (const s of sides) {
      panels.quad(gloss,[s*.668,1.427,-.295],[s*.669,1.427,.765],[s*.533,1.473,.697],[s*.533,1.473,-.243]);
    }
    panels.quad(primary,[-.533,1.473,-.243],[.533,1.473,-.243],[.533,1.473,.697],[-.533,1.473,.697]);
    panels.quad(primary,[-.668,1.427,-.295],[.668,1.427,-.295],[.533,1.473,-.243],[-.533,1.473,-.243]);
    panels.quad(primary,[-.669,1.427,.765],[.669,1.427,.765],[.533,1.473,.697],[-.533,1.473,.697]);
    lights.box(0xdc3e46,0,1.016,1.507,.359,.025,.049);
    body.box(trim,0,.655,-2.281,.695,.139,.035);
    for (let i=0;i<3;i++) body.box(metal,0,.607+i*.044,-2.303,.632,.012,.008);
    body.box(ink,0,.362,-2.28,.819,.14,.031);
    body.box(metal,0,.803,2.282,.663,.024,.02);
    body.box(dark,0,.44,2.279,1.03,.013,.009);
    body.box(ink,0,.71,2.281,.54,.016,.013);
    body.cylinder(metal,0,.772,2.292,.057,.012,PI/2);
    body.cylinder(trim,0,.772,2.3,.038,.008,PI/2);
    body.box(ink,0,.238,2.281,1.35,.122,.011);
    for (const s of sides) {
      const z=s*2.306, y=s>0?.565:.487;
      body.box(ink,0,y,z-s*.017,.494,.172,.029);
      const p = add(root,new T.Mesh(flat,plate),0,y,z);
      p.rotation.y = s>0?0:PI;
      p.scale.set(.458,.144,1);
    }
    footprint(root,3.31,6.58).material=carShadow;
    root.add(coachwork(body,panels,windows),lights.bake(fixed));
    return root;
  });

  const clothing = new Map();
  function walker(color = 0xf6ad46) {
    if (!clothing.has(color)) {
      const top=new Batch(), upper=new Batch(), lower=new Batch();
      const sleeve=new Batch(), forearm=new Batch(), shoe=new Batch();
      const skin=0xe6ab83, hair=0x292632, pants=0x344467, white=0xe8edf1;
      top.oval(pants,0,.01,0,.156,.109,.101);
      top.rings(color, [
        [.023,.159,.119],[.153,.145,.106],[.371,.188,.119],
        [.449,.198,.104],[.49,.105,.089],[.491,0,0]
      ]);
      top.cylinder(skin,0,.511,0,.059,.109);
      top.cylinder(shade(color,.52),0,.489,0,.082,.027);
      top.oval(skin,0,.639,-.024,.107,.136,.106);
      top.oval(hair,0,.711,.005,.121,.092,.121);
      top.oval(hair,0,.65,.05,.106,.106,.067);
      top.oval(skin,0,.627,-.124,.018,.02,.017);
      top.oval(0x904e49,0,.582,-.119,.023,.005,.006);
      for (const side of sides) {
        top.oval(skin,side*.104,.623,-.014,.015,.028,.015);
        top.oval(ink,side*.043,.648,-.121,.008,.007,.006);
        top.oval(hair,side*.093,.675,-.031,.019,.041,.046);
      }
      upper.rings(pants,[[.03,.073,.085],[-.137,.082,.085],[-.433,.058,.065]]);
      upper.oval(pants,0,-.421,0,.06,.06,.064);
      lower.rings(pants,[[0,.058,.064],[-.099,.062,.073],[-.374,.044,.048],[-.382,0,0]]);
      lower.cylinder(white,0,-.383,0,.038,.075);
      shoe.oval(white,0,-.032,-.055,.06,.055,.134);
      shoe.box(0x293247,0,-.075,-.056,.105,.019,.225);
      shoe.oval(shade(color,.8),0,-.024,.041,.054,.04,.036);
      sleeve.oval(color,0,0,0,.067,.069,.074);
      sleeve.rings(color,[[0,.067,.073],[-.152,.065,.067],[-.16,0,0]]);
      sleeve.cylinder(skin,0,-.197,0,.044,.163);
      forearm.oval(skin,0,0,0,.044,.045,.044);
      forearm.rings(skin,[[0,.044,.044],[-.062,.045,.045],[-.227,.029,.032]]);
      forearm.oval(skin,0,-.269,-.008,.035,.064,.043);
      clothing.set(color, [top,upper,lower,shoe,sleeve,forearm].map(b=>b.bake()));
    }
    const [top,upper,lower,shoe,sleeve,forearm] = clothing.get(color);
    const root = new T.Group();
    const hips = add(root,new T.Group()), torso = add(hips,top.clone());
    const limbs = sides.map(side => {
      const thigh = add(hips,upper.clone(),side*.091,0,0);
      const shin = add(thigh,lower.clone(),0,-.421,0);
      const foot = add(shin,shoe.clone(),0,-.412,0);
      const arm = add(torso,sleeve.clone(),side*.212,.406,0);
      arm.rotation.z=side*.086;
      const wrist=add(arm,forearm.clone(),0,-.265,0);
      return {side,thigh,shin,foot,arm,wrist};
    });
    footprint(root,.91,1.148);
    // Solve each leg for a planted support foot and a raised, swinging foot.
    root.userData.walk = phase => {
      const resting = phase == null;
      const swing = resting ? 0 : Math.sin(phase), stride = resting ? .09 : Math.cos(phase);
      const y = resting ? .916 : .846 + .045*swing*swing;
      hips.position.set(.023*swing,y,0);
      torso.rotation.y = .157*stride;
      torso.rotation.x = -.049;
      for (const {side,thigh,shin,foot,arm,wrist} of limbs) {
        const lift = Math.max(0, -side*swing);
        const forward = side*stride*.317;
        const h = y - .087 - .118*lift*lift;
        const length = Math.hypot(forward,h);
        const angle = Math.atan2(forward,h);
        const bend = Math.acos(T.MathUtils.clamp((length*length-.421**2-.412**2)/(2*.421*.412),-1,1));
        thigh.rotation.x = angle + Math.atan2(.412*Math.sin(bend),.421+.412*Math.cos(bend));
        shin.rotation.x = -bend;
        foot.rotation.x = bend - thigh.rotation.x - .187*lift;
        arm.rotation.x = -.39*stride*side-.125;
        wrist.rotation.x = .39-.167*stride*side;
      }
    };
    root.userData.walk();
    return root;
  }

  const bulbColors = {red:0xff3932,yellow:0xffca2b,green:0x00ee91};
  const lampBody = new Batch();
  const post=new Batch();
  post.cylinder(0x667780,0,2.171,0,.095,4.342);
  post.cylinder(0x49545e,0,.22,0,.138,.44);
  post.cylinder(0x47525c,0,.045,0,.197,.09);
  lampBody.box(metal,0,4.363,0,.656,1.747,.164);
  lampBody.box(ink,0,4.363,.062,.616,1.705,.224);
  const bulbs = Object.keys(bulbColors).map((state,i)=>{
    const y = 4.363 + (1-i)*.541;
    lampBody.cylinder(0x0a1219,0,y,.175,.262,.115,PI/2,0,24);
    for (let j=0; j<10; ++j) {
      const arc=t=>[.251*Math.cos(t),y+.251*Math.sin(t)];
      const a=arc(j*PI/10), b=arc((j+1)*PI/10);
      lampBody.quad(ink,[...a,.206],[...b,.206],[...b,.392],[...a,.392]);
    }
    const lens = new T.CircleGeometry(.221,28);
    const on = new T.MeshBasicMaterial({color:bulbColors[state]});
    const off = new T.MeshBasicMaterial({color:shade(bulbColors[state],.032).add(new T.Color(0x112027))});
    const bloom = new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,color:bulbColors[state],opacity:.49});
    return {state,y,lens,on,off,bloom};
  });
  const signalBody = lampBody.bake();
  const postBody=post.bake();
  function light(overhead=false) {
    const root = new T.Group();
    if(!overhead)root.add(postBody.clone());
    root.add(signalBody.clone());
    const active = bulbs.map(({state,y,lens,on,off,bloom})=>{
      const face = add(root,new T.Mesh(lens,off),0,y,.236);
      const glow = add(root,new T.Mesh(flat,bloom),0,y,.247);
      glow.scale.set(1.025,1.025,1);
      return value => {
        const enabled = value === state;
        face.material = enabled ? on : off;
        glow.visible = enabled;
      };
    });
    let displayed;
    root.userData.set = value => {
      if (value === displayed) return;
      displayed = value;
      for (const update of active) update(value);
    };
    root.userData.set('red');
    return root;
  }

  // Draw the sign faces once, at 512 px per side. Sign backs are neutral grey.
  function drawSign(ctx,kind) {
    const blue='#0453b4', black='#132132', snow='#ffffff';
    ctx.scale(2,2);
    ctx.lineJoin='round';ctx.lineCap='round';
    function path(c,points,w=0) {
      ctx.beginPath();
      for (const [i,p] of points.entries()) {
        if (i===0) ctx.moveTo(...p);
        else ctx.lineTo(...p);
      }
      if (w) { ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke(); }
      else { ctx.closePath();ctx.fillStyle=c;ctx.fill(); }
    }
    function disk(c,x,y,r) {
      ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=c;ctx.fill();
    }
    function rounded(c,x,y,w,h,r) {
      ctx.beginPath();
      ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
      ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);
      ctx.closePath();ctx.fillStyle=c;ctx.fill();
    }
    function label(text,color,size,x,y,maxWidth) {
      ctx.fillStyle=color;ctx.font='bold '+size+'px Arial,sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y,maxWidth);
    }
    function person(x,y,s) {
      ctx.save();ctx.translate(x,y);ctx.scale(s,s);
      disk(black,8,-39,10);
      path(black,[[3,-24],[-4,4]],17);
      path(black,[[1,-20],[-17,-13],[-23,0]],9);
      path(black,[[4,-20],[14,-4],[26,-8]],9);
      path(black,[[-6,2],[-11,20],[-26,34]],11);
      path(black,[[-5,1],[14,17],[19,36]],11);
      ctx.restore();
    }
    if (kind.startsWith('limit')) {
      disk(snow,128,128,126); disk('#dc242b',128,128,122); disk(snow,128,128,102);
      label(kind.slice(5),black,146,127,137,159);
      return;
    }
    if (kind==='school') {
      const triangle=[[128,19],[11,229],[245,229],[128,19]];
      path('#ffc92a',triangle);path('#ffc92a',triangle,18);path(black,triangle,12);
      person(108,157,1.24);
      person(161,169,.94);
      path(black,[[130,147],[140,153]],8);
      path(black,[[84,129],[75,145],[83,151],[93,132]]);
      return;
    }
    rounded(blue,2,2,252,252,16);
    rounded(snow,7,7,242,242,13);
    rounded(blue,13,13,230,230,9);
    if (kind==='cross') {
      path(snow,[[128,26],[23,211],[233,211]]);
      for(let i=0;i<5;i++) {
        const x=54+33*i;
        path(black,[[x,186],[x+17,186],[x+7,198],[x-11,198]]);
      }
      person(128,134,1.03);
    } else if (kind==='parking') {
      label('P',snow,231,129,145,168);
    } else if (kind==='uturn') {
      ctx.beginPath();
      ctx.moveTo(183,207);ctx.lineTo(183,103);
      ctx.bezierCurveTo(183,33,79,33,79,103);
      ctx.lineTo(79,153);ctx.lineWidth=31;ctx.lineCap='butt';ctx.strokeStyle=snow;ctx.stroke();
      path(snow,[[33,134],[79,211],[125,134]]);
    } else if (kind==='bus') {
      rounded(snow,58,43,140,153,17);
      rounded(blue,69,69,118,68,6);
      rounded(blue,94,51,68,10,4);
      rounded(snow,68,181,25,37,5);
      rounded(snow,163,181,25,37,5);
      for (const x of [81,175]) {
        disk(blue,x,165,12);
        rounded(snow,x===81?39:203,80,14,44,5);
      }
    }
  }
  const sign = cached(kind => {
    const root = new T.Group(), mount = new Batch();
    const size = kind==='school'?1.37:kind.startsWith('limit')?1.19:1.16;
    const height = 2.917;
    mount.cylinder(metal,0,1.56,0,.051,3.12);
    mount.cylinder(0x667583,0,.124,0,.078,.248);
    mount.cylinder(0x617181,0,.022,0,.105,.044);
    for(const y of [height-.22,height+.137]) {
      mount.box(0x74808a,0,y,.043,.539,.054,.082);
      mount.cylinder(0x778895,0,y,0,.065,.062);
    }
    root.add(mount.bake());
    const map=texture(512,512,ctx=>drawSign(ctx,kind));
    for (const face of sides) {
      const material = new T.MeshBasicMaterial({map,color:face>0?0xffffff:0xb2bdbf,alphaTest:.55});
      if (face<0) {
        const plain = texture(512,512,ctx=>{
          ctx.drawImage(map.image,0,0);ctx.globalCompositeOperation='source-in';
          ctx.fillStyle='white';ctx.fillRect(0,0,512,512);
        });
        material.map=plain;
      }
      const board = add(root,new T.Mesh(flat,material),0,height,face>0?.097:.092);
      board.scale.set(size,size,1);
      if(face<0)board.rotation.y=PI;
    }
    return root;
  });
  return {car,walker,light,sign};
};
