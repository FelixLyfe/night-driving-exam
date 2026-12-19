async page => {
  // Playwright CLI with Chromium. Keep the caller's records and settings intact.
  const url=page.url();
  const context=await page.context().browser().newContext({
    viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:url.startsWith('file:')
  });
  try{
    const tab=await context.newPage(), errors=[];
    const cdp=await tab.context().newCDPSession(tab);
    const check=(pass,message)=>{if(!pass)throw Error(message);};
    tab.setDefaultTimeout(6000);
    tab.on('pageerror',e=>errors.push(e.message));
    // Sample before and after the app's capture listeners, within the same
    // trusted input event. Normal acceleration between frames must not count.
    await tab.addInitScript(()=>{
      for(const type of ['pointermove','pointercancel']){
        window.addEventListener(type,()=>{
          if(!window.sessionUnderTest)return;
          const speed=sessionUnderTest.speed;
          window.addEventListener(type,()=>{
            window.lastCancel={type,delta:sessionUnderTest.speed-speed};
          },{once:true});
        },true);
      }
    });
    await tab.goto(url,{timeout:40000});
    await tab.locator('#loading').waitFor({state:'hidden'});
    await tab.evaluate(()=>{
      // Observe a normal drive without replacing its clock or physics.
      window.DriveSession=class extends DriveSession{
        constructor(...args){super(...args);window.sessionUnderTest=this;}
      };
    });
    await tab.locator('#voice').tap();
    await tab.locator('[data-start=lane]').tap();
    await tab.locator('#desk').waitFor();
    async function checkLayout(insets){
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      const bad=await tab.evaluate(async({left,right,top,bottom})=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const controls=document.querySelectorAll('#desk button,header button');
        return [...controls].filter(btn=>{
          const r=btn.getBoundingClientRect();
          if(!r.width)return false;
          return r.left<left||r.top<top||r.right>innerWidth-right||r.bottom>innerHeight-bottom||
            Math.min(r.width,r.height)<44||!btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(b=>b.id||b.dataset.act);
      },insets);
      check(!bad.length,'触控区域过小、被遮挡或超出安全区 '+bad.join('、'));
    }
    await checkLayout({left:0,right:0,top:47,bottom:34});
    const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    async function point(action,id=1,offset=.5){
      const box=await tab.locator('[data-act="'+action+'"]').boundingBox();
      check(box,action+' 控件不可见');
      return {id,x:box.x+box.width*offset,y:box.y+box.height/2};
    }
    async function press(action,id,offset){
      const p=await point(action,id,offset);
      await send('touchStart',p);
      return p;
    }
    const lift=p=>send('touchEnd',p);
    const tap=async action=>lift(await press(action));
    const state=()=>tab.evaluate(()=>{
      const d=sessionUnderTest;
      return {...d.input,lamp:d.indicator,target:d.cruiseSetting,cancel:window.lastCancel,
        pressed:[...document.querySelectorAll('#desk .push')].map(el=>el.dataset.act)};
    });
    async function pedals(gas,brake,message){
      const s=await state();
      check(s.gas===gas&&s.brake===brake&&s.pressed.includes('gas')===gas&&
        s.pressed.includes('brake')===brake,message+' '+JSON.stringify(s));
    }

    const gas=await press('gas',1,.3);
    const a=await press('leftLight',2,.3), b=await press('leftLight',3,.7);
    await lift(a);await lift(b);
    check((await state()).lamp===-1,'双指点同一转向灯造成重复切换');
    await pedals(true,false,'打灯中断油门');
    await tab.waitForFunction(()=>sessionUnderTest.pedalTime>.3);
    const brake=await press('brake',2);
    await pedals(false,true,'刹车未优先');
    await lift(brake);
    await pedals(false,false,'松刹车后自动恢复油门');
    const fresh=await press('gas',3,.7);
    await lift(gas);
    await pedals(true,false,'旧触点干扰了新油门');
    await lift(fresh);
    await pedals(false,false,'油门未释放');

    await tap('cruise');
    const target=(await state()).target;
    check(target!==null,'未开启巡航');
    for(let i=0;i<3;i++)await tap('cruiseUp');
    check((await state()).target===target+3,'巡航加速连点错误');
    await tap('cruiseDown');
    check((await state()).target===target+2,'巡航减速错误');
    await press('gas');
    const overBrake=await point('brake');
    await send('touchMove',overBrake);
    await pedals(false,false,'滑出后未释放或误触刹车');
    await lift(overBrake);
    const after=await state();
    check(after.cancel?.type==='pointermove'&&after.cancel.delta===0&&after.target===target+2,
      '滑出踏板补速或误解除巡航');
    await press('brake');
    await send('touchCancel');
    await pedals(false,false,'系统取消后刹车仍按下');
    const cancelled=await state();
    check(cancelled.cancel?.type==='pointercancel'&&cancelled.cancel.delta===0&&cancelled.target===null,
      '取消刹车补速或巡航未解除');

    await press('gas');
    await pedals(true,false,'旋转前油门未生效');
    await tab.setViewportSize({width:844,height:390});
    await tab.waitForFunction(()=>!sessionUnderTest.input.gas);
    await send('touchEnd');
    await pedals(false,false,'横屏后踏板未释放');
    await checkLayout({left:44,right:44,top:0,bottom:21});

    // Disable Chromium's always-focused test emulation before switching tabs.
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
    await tab.bringToFront();
    await press('gas');
    await pedals(true,false,'切后台前油门未生效');
    const other=await context.newPage();
    await other.bringToFront();
    await tab.locator('#pausePanel').waitFor();
    await pedals(false,false,'失焦后油门未释放');
    await tab.bringToFront();
    await send('touchEnd');
    await tab.getByText('继续驾驶',{exact:true}).tap();
    await pedals(false,false,'恢复驾驶后踏板残留');
    check(!errors.length,errors.join('\n'));
    return '真实多指、踏板优先级、巡航调速、滑出与取消、横竖屏切换、切换标签页暂停通过';
  }finally{await context.close();}
}
