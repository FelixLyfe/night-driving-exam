'use strict';
// All textures are authored locally, once. No network assets or clock-dependent
// noise: the two directions see the same sky, road wear and shadows.
window.createDaylight=function(T,renderer,scene,paint,mobile){
  const {sin,cos,PI,floor,min,max}=Math;
  let seed=9709;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const ease=x=>x*x*(3-2*x);
  const smooth=(a,b,x)=>ease(min(1,max(0,(x-a)/(b-a))));
  // Periodic value noise. Both the panorama seam and tiled paving must join.
  function field(w,h,bands){
    const out=new Float32Array(w*h);
    for(const [cols,rows,gain] of bands){
      const data=new Float32Array(cols*rows);
      for(let i=0;i<data.length;i++)data[i]=random()-.5;
      for(let y=0;y<h;y++){
        const v=y*rows/h,r=floor(v),f=ease(v-r),a=r*cols,b=(r+1)%rows*cols;
        for(let x=0;x<w;x++){
          const u=x*cols/w,k=floor(u),j=(k+1)%cols,t=ease(u-k);
          const lo=data[a+k]*(1-t)+data[a+j]*t,hi=data[b+k]*(1-t)+data[b+j]*t;
          out[y*w+x]+=gain*(lo*(1-f)+hi*f);
        }
      }
    }
    return out;
  }
  const haze=0xd9e4eb;
  scene.background=new T.Color(haze);
  scene.fog=new T.FogExp2(haze,.00645);
  const skyWidth=mobile?1024:2048;
  const clouds=paint(skyWidth,skyWidth/2,(c,w,h)=>{
    const horizon=h/2;
    const dx=mobile?3:5,dy=mobile?3:6;
    const noise=field(w,horizon,[[13,7,.64],[27,14,.37],[51,28,.21],[106,56,.105],[205,110,.06],[427,220,.033]]);
    const img=c.createImageData(w,horizon),pixels=img.data;
    const azimuth=new Float32Array(w);
    for(let x=0;x<w;x++)azimuth[x]=.64*cos(x*2*PI/w)+.48*sin(x*2*PI/w);
    for(let y=0;y<horizon;y++){
      const elevation=(horizon-y)*PI/h;
      const radial=cos(elevation),vertical=.6*sin(elevation);
      const air=1-Math.exp(-sin(elevation)*3.6);
      const low=smooth(0,.23,elevation);
      const high=1-smooth(.95,1.47,elevation);
      for(let x=0;x<w;x++){
        const toward=radial*azimuth[x]+vertical;
        const cube=max(0,toward*toward*toward);
        const glow=cube*cube;
        const i=y*w+x,s=noise[i];
        const cover=smooth(.014,.27,s)*low*high;
        const edge=s-noise[max(0,y-dy)*w+(x+dx)%w];
        const white=235+min(17,edge*145+glow*24)-smooth(.17,.43,s)*21;
        const light=glow*49+(toward>.93?Math.pow(toward,220)*117:0);
        const dust=(random()-.5)*2;
        pixels[i*4]=(225-air*168)*(1-cover)+white*cover+light+dust;
        pixels[i*4+1]=(233-air*111)*(1-cover)+(white+4)*cover+light*.87+dust;
        pixels[i*4+2]=(238-air*59)*(1-cover)+(white+10)*cover+light*.64+dust;
        pixels[i*4+3]=255;
      }
    }
    c.putImageData(img,0,0);
    // Keep the same angular size for the hills and rooftops at either resolution.
    c.scale(w/2048,h/1024);
    drawHorizon(c,2048,1024);
  });
  function drawHorizon(c,w,h){
    const horizon=h/2;
    // Fine, hazy hill silhouettes behind the developed area.
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(0,h);
      for(let x=0;x<=w;x++){
        const a=x*2*PI/w;
        const d=10+4*sin(a*7+j)+3*cos(a*15+3*j)+1.5*sin(a*35)+.8*sin(a*91)+random()*1.2;
        c.lineTo(x,horizon-d*(1.7-.49*j));
      }
      c.lineTo(w,h);c.fillStyle=['#cfdce6','#bfced9','#b0c3ce'][j];c.fill();
    }
    // Low-contrast rooflines beyond the road geometry.
    for(let x=6;x<w-32;x+=45+floor(random()*110)){
      const n=2+random()*5;
      for(let j=0;j<n;j++){
        const a=floor(x+random()*28),b=horizon-floor(6+random()*15),size=5+floor(random()*6);
        c.fillStyle='#a2b6c4';c.fillRect(a,b,size,23);
        c.fillStyle='#c4d0d6';c.fillRect(a+2,b,size-2,23);c.fillRect(a+2,b-1,3,1);
        c.fillStyle='#90a8b87a';
        for(let y=b+2;y<horizon;y+=2)c.fillRect(a+3,y,size-4,1);
      }
    }
  }
  clouds.wrapS=T.RepeatWrapping;
  // The sphere follows the camera and must fit inside the mirror's far plane.
  const sky=new T.Mesh(new T.SphereGeometry(mobile?200:285,80,36),new T.MeshBasicMaterial({
    map:clouds,side:T.BackSide,fog:false,depthWrite:false
  }));
  sky.renderOrder=-10;
  scene.add(sky);

  const sun=new T.DirectionalLight(0xfff0d9,1.78);
  scene.add(sun,sun.target,new T.HemisphereLight(0xddeeff,0xbcae9d,1.89));
  sun.castShadow=true;
  const size=min(renderer.capabilities.maxTextureSize,mobile?1024:2048);
  const shadow=sun.shadow;
  shadow.mapSize.set(size,size);
  Object.assign(shadow.camera,{left:-64,right:64,bottom:-64,top:64,near:1,far:200});
  shadow.camera.updateProjectionMatrix();
  shadow.bias=-.00055;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  // Only fixed objects cast into this map. The road, markings and moving cars
  // sample it every frame. Snap the light to whole texels at either resolution.
  let sx,sz,area;
  function update(camera,route){
    sky.position.copy(camera.position);
    const x=Math.round(camera.position.x/12.5)*12.5,z=Math.round(camera.position.z/12.5)*12.5;
    if(x===sx&&z===sz&&area===route)return;
    sx=x;sz=z;area=route;
    sun.position.set(x-64,60,z+48);
    sun.target.position.set(x,0,z);
    renderer.shadowMap.needsUpdate=true;
  }
  const depth={get value(){return shadow.map?.texture||null;}};
  const shadeGLSL=`
    uniform sampler2D streetDepth;
    varying vec3 streetCoord;
    varying vec3 streetPos;
    float occluder(vec2 u) {
      vec4 bytes=texture2D(streetDepth,u);
      float depth=dot(bytes,vec4(1.0/16777216.0,1.0/65536.0,1.0/256.0,1.0))*(255.0/256.0);
      return step(depth,streetCoord.z-0.00105);
    }
    float streetShade() {
      float blend=1.0-smoothstep(36.0,53.0,distance(cameraPosition,streetPos));
      if(blend<=0.0)return 0.0;
      // Bilinear depth comparison on the nearest-filtered shadow texture.
      const float res=${size}.0;
      vec2 p=streetCoord.xy*res-0.5;
      vec2 f=fract(p),uv=(floor(p)+0.5)/res;
      vec2 dx=vec2(1.0/res,0.0),dy=dx.yx;
      return blend*mix(mix(occluder(uv),occluder(uv+dx),f.x),
                       mix(occluder(uv+dy),occluder(uv+dx+dy),f.x),f.y);
    }`;
  // The street batches bake directional colours into vertices and deliberately
  // omit normals. Apply only the missing shadow term, before fog and sRGB output.
  function receive(material,extra='',key='street'){
    material.customProgramCacheKey=()=>key;
    material.onBeforeCompile=shader=>{
      shader.uniforms.streetDepth=depth;
      shader.uniforms.streetMatrix={value:shadow.matrix};
      shader.vertexShader='uniform mat4 streetMatrix; varying vec3 streetCoord; varying vec3 streetPos;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 streetPoint=vec4(transformed,1.0);
          #ifdef USE_INSTANCING
            streetPoint=instanceMatrix*streetPoint;
          #endif
          streetPoint=modelMatrix*streetPoint;
          streetPos=streetPoint.xyz;
          streetCoord=(streetMatrix*streetPoint).xyz;
        `);
      shader.fragmentShader=shadeGLSL+shader.fragmentShader.replace('#include <opaque_fragment>',`
        ${extra}
        outgoingLight*=mix(vec3(1.025,1.0,0.965),vec3(.39,.47,.59),streetShade());
        #include <opaque_fragment>`);
    };
    return material;
  }
  function caster(group){
    group.traverse(obj=>{
      if(!obj.isMesh||obj.material.transparent)return;
      obj.castShadow=true;
      if(obj.material.isMeshBasicMaterial&&!obj.material.userData.street){
        obj.material.userData.street=true;
        receive(obj.material);
      }
    });
    return group;
  }
  const grain=paint(512,512,(c,w,h)=>{
    const noise=field(w,h,[[5,5,18],[12,15,10],[40,27,7],[115,95,8]]);
    const img=c.createImageData(w,h);
    for(let i=0;i<w*h;i++){
      const m=83+noise[i]+(random()+random()-1)*24;
      const p=4*i;
      img.data[p]=m;img.data[p+1]=m+2;img.data[p+2]=m+4;img.data[p+3]=255;
    }
    c.putImageData(img,0,0);
    for(let j=0;j<9800;j++){
      c.fillStyle=random()>.5?'#d3cdb23b':'#261e174a';
      c.fillRect(random()*w,random()*h,random()*1.8+.3,random()+.5);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  const grass=receive(new T.MeshBasicMaterial({color:0x71874f,map:grain}),`
    float blade=texture2D(map,streetPos.xz*.043).g;
    outgoingLight=diffuse*clamp(11.0*blade,.5,1.6);
  `,'grass');
  // Manhole covers and kerb drains share one texture and one batch per map.
  const iron=paint(512,256,c=>{
    function disc(r,color){
      c.beginPath();c.arc(128,128,r,0,PI*2);c.fillStyle=color;c.fill();
    }
    disc(124,'#292b2d');disc(116,'#696561');disc(111,'#29292b');disc(105,'#524f4d');
    c.save();c.clip();c.translate(128,128);c.rotate(PI*.25);
    for(let i=0;i<2;i++){
      for(let j=-100;j<=100;j+=16){
        c.fillStyle='#2e2d2a';c.fillRect(-110,j,220,5);
        c.fillStyle='#807b75';c.fillRect(-110,j,220,2);
      }
      c.rotate(PI*.5);
    }
    c.restore();disc(25,'#333332');disc(19,'#5a5854');
    c.fillStyle='#343435';c.fillRect(260,4,248,248);
    c.fillStyle='#67635d';c.fillRect(270,10,228,236);
    for(let y=18;y<242;y+=16){
      c.fillStyle='#97928a';c.fillRect(282,y,204,10);
      c.fillStyle='#222527';c.fillRect(282,y,204,8);
    }
    c.fillStyle='#67635d';c.fillRect(376,10,16,236);
  });
  const metal=receive(new T.MeshBasicMaterial({map:iron,alphaTest:.45,side:T.DoubleSide}));
  function fittings(){
    const pts=[],uv=[];
    function place({x,z,a},drain){
      const u=drain?.5:0,w=drain?.215:.38;
      for(const [i,j] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]){
        const dx=(2*i-1)*w,dz=(2*j-1)*.38;
        pts.push(x+cos(a)*dx+sin(a)*dz,.017,z-sin(a)*dx+cos(a)*dz);
        uv.push(u+i*.5,j);
      }
    }
    function finish(root){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      root.add(new T.Mesh(geo,metal));
    }
    return {place,finish};
  }
  // The UV axes follow the road even around the bends along the river.
  const surfaces=new Map();
  function surface(median=0,width=7.2){
    const key='asphalt-'+median+'-'+width;
    if(!surfaces.has(key)){
      const finish=`
        vec2 road=vMapUv*7.2;
        float offset=abs(road.x)-${median.toFixed(2)};
        float side=abs(road.x);
        float lane=abs(mod(offset,3.6)-1.8);
        float d=length(streetPos-cameraPosition);
        float mottling=texture2D(map,vMapUv*vec2(.44,.27)).r-.095;
        float fleck=texture2D(map,vMapUv*2.85).r-.095;
        float band=abs(lane-.78+mottling*1.5);
        float tread=(1.0-smoothstep(.04,.58,band))*smoothstep(.1,.65,offset)*(1.0-smoothstep(7.0,7.5,offset));
        float shoulder=smoothstep(${(width-1.25).toFixed(2)},${width.toFixed(2)},side);
        float curb=1.0-smoothstep(.0,.62,abs(offset));
        float seam=1.0-smoothstep(.00,.052,min(lane,1.8-lane));
        float detail=1.0+clamp(mottling*3.25+fleck*2.5,-.37,.37)-.185*tread-.19*curb-.085*seam;
        outgoingLight*=mix(vec3(detail),vec3(1.07,1.02,.92),shoulder*.74);
        outgoingLight+=vec3(.012,.016,.022)*smoothstep(4.0,43.0,d);
      `;
      surfaces.set(key,receive(new T.MeshBasicMaterial({map:grain}),finish,key));
    }
    return surfaces.get(key);
  }
  return {update,receive,caster,surface,grass,fittings};
};
