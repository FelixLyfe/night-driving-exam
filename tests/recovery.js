async page => {
  const context=await page.context().browser().newContext({
    viewport:{width:360,height:780},isMobile:true,hasTouch:true
  });
  try{
    const tab=await context.newPage(),errors=[];
    tab.setDefaultTimeout(8000);
    tab.on('pageerror',e=>errors.push(e.message));
    const check=(ok,message)=>{if(!ok)throw Error(message);};
    const tap=selector=>tab.locator(selector).tap();
    // Deny GL only on the first navigation. Neither page should be trapped
    // behind the loading overlay, even before the retry succeeds.
    await tab.addInitScript(()=>{
      if(window!==window.top||sessionStorage.retry)return;
      sessionStorage.retry='1';
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.includes('webgl')?null:get.call(this,type,...args);
      };
    });
    await tab.goto(page.url(),{timeout:40000});
    await tab.locator('#graphicsStatus').waitFor();
    for(const selector of ['#begin','#roadOnly','[data-start=prep]','[data-start=lane]']){
      check(await tab.locator(selector).isDisabled(),selector+' 在缺少 WebGL 时仍可进入');
    }
    await tap('#lampFallback');
    const lamps=tab.frameLocator('#lightFrame');
    await lamps.locator('#start').waitFor();
    check(await tab.evaluate(()=>document.activeElement.id==='lightFrame'&&
      document.querySelector('main').inert&&document.querySelector('header').inert),'灯光页背景仍可接收按键');
    await lamps.locator('.brand button').tap();
    await tap('#retryGraphics');
    await tab.locator('#begin').waitFor({timeout:30000});
    await tab.evaluate(()=>{
      window.DriveSession=class extends DriveSession{
        constructor(...args){super(...args);window.drive=this;}
      };
      // Make only the initial driving prompt hang, then allow a real replay.
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        window.played=this.buffer?.duration;
        return play.apply(this,args);
      };
      const original=window.fetch;
      window.clips=0;
      window.fetch=(url,opts)=>{
        if(String(url).includes('drive/audio/')&&++window.clips===1){
          return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('timeout'))));
        }
        return original(url,opts);
      };
    });
    await tap('[value=exam]');
    await tap('[data-start=lane]');
    await tab.locator('#notice').filter({hasText:'语音暂时不可用'}).waitFor();
    await tap('#repeat');
    await tab.waitForFunction(()=>window.clips===2&&window.played>0);
    await tap('#voice');
    await tap('#repeat');
    const message=tab.locator('#notice').filter({hasText:'请先打开语音'});
    check((await message.boundingBox())?.height>0,'关闭巡航时提示高度为零');
    await tab.keyboard.down('ArrowUp');
    await tab.waitForFunction(()=>drive.input.gas&&drive.t>0);
    const lose=()=>tab.evaluate(()=>{
      const canvas=document.getElementById('world');
      window.gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
      window.ext=gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
    });
    await lose();
    await tab.locator('#pausePanel').waitFor();
    const state=()=>tab.evaluate(()=>[drive.t,drive.speed,drive.s,drive.score,drive.input.gas].join(','));
    const paused=await state();
    check(paused.endsWith(',false'),'中断时没有松开油门');
    const resume=tab.locator('#modalActions .primary');
    check(await resume.isDisabled(),'画面中断时仍可继续');
    await tab.keyboard.up('ArrowUp');
    await tab.keyboard.press('Escape');
    await tab.waitForTimeout(300);
    check(await state()===paused&&await resume.isVisible(),'画面中断后仍在行驶');
    await tab.evaluate(()=>ext.restoreContext());
    await tab.locator('#pauseStatus').filter({hasText:'已恢复'}).waitFor();
    check(await state()===paused,'画面恢复后自动行驶');
    const before=await tab.evaluate(()=>drive.t);
    await resume.tap();
    await tab.waitForFunction(t=>drive.t>t+.2,before);
    check(await tab.evaluate(()=>!gl.isContextLost()&&gl.getError()===gl.NO_ERROR&&
      !drive.input.gas&&!ExamHistory.list().length),'画面或踏板未恢复，或产生额外记录');
    await tap('#pauseBtn');
    await tap('#modalActions .secondary');
    await tap('#begin');
    await tap('#prepNext');
    await lose();
    await tab.locator('#loading').waitFor();
    check(await tab.locator('#prepNext').isDisabled(),'准备阶段允许在没有画面时继续');
    await tab.evaluate(()=>ext.restoreContext());
    await tab.locator('#loading').waitFor({state:'hidden'});
    check(await tab.locator('#prepNext').isEnabled()&&
      await tab.locator('#prepStep').textContent()==='2 / 6','恢复后未停留在当前准备步骤');
    for(let i=0;i<5;i++)await tap('#prepNext');
    await lamps.locator('#start').waitFor();
    await lose();
    await tab.waitForFunction(()=>document.getElementById('begin').disabled);
    // Skip audio and waiting only. Leave one real lighting command incorrect.
    await lamps.locator('#start').tap();
    await lamps.locator('#start').evaluate(()=>{
      for(let i=0;i<7;i++){
        cancelStep();
        beginAnswer();
        if(hazard)operate('hazard');
        const action=i===1?'off':scenes[sequence[i]][1];
        operate(action);
        if(action==='park')operate('hazard');
        deadline=performance.now()-1;
        finishCommand();
      }
    });
    await lamps.locator('#retry').tap();
    await tab.locator('#pausePanel').waitFor();
    check(await tab.evaluate(()=>drive.t===0&&drive.score===85&&!ExamHistory.list().length),
      '灯光转道路时漏计成绩、提前计时或重复保存');
    await tab.evaluate(()=>ext.restoreContext());
    await tab.locator('#pauseStatus').filter({hasText:'已恢复'}).waitFor();
    await resume.tap();
    await tab.waitForFunction(()=>drive.t>0&&drive.score===85);
    check(!errors.length,errors.join('\n'));
    return 'WebGL 缺失、重试、中断恢复、灯光焦点、语音超时重播和竖屏提示通过';
  }finally{
    await context.close();
  }
}
