async page => {
  // Test a pre-update full result without touching the current profile.
  const context=await page.context().browser().newContext({
    viewport:{width:320,height:568},hasTouch:true,isMobile:true,offline:page.url().startsWith('file:')
  });
  try{
    const tab=await context.newPage();
    tab.setDefaultTimeout(6000);
    const el=s=>tab.locator(s);
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    await tab.goto(page.url(),{timeout:40000});
    await el('#begin').waitFor();
    await tab.evaluate(()=>{
      // In both editions, index zero is the start. A name check alone passes.
      const start={stepIndex:0,name:DriveSession.stepsFor('3')[0].name,loss:5,issues:['旧起点扣分']};
      const lamp={scene:1,name:'夜间通过急弯',loss:15,issues:['交替错误']};
      const entry={time:1234,kind:'full',part:'all',route:'3',training:'exam',score:80,items:[lamp,start]};
      localStorage.setItem(ExamHistory.key,JSON.stringify([entry]));
    });
    await tab.reload({timeout:40000});
    check(await el('#mistakeCount').innerText()==='1','旧道路错题计入待练或旧灯光错题丢失');
    await el('#mistakesBtn').tap();
    check(await el('#mistakeList [data-drill]').count()===1,'旧题专项数量错误');
    await el('#mistakeList [data-drill="light/1"]').waitFor();
    await el('#toHistory').tap();
    const record=el('#historyList [data-review="1234"]');
    check((await record.innerText()).includes('章丘三号线（旧版）'),'没有标明旧版路线');
    await record.tap();
    await tab.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:ExamHistory.key})));
    const detail=await el('#detailPanel').innerText();
    check(detail.includes('80 分')&&detail.includes('旧起点扣分')&&!detail.includes('km'),'复盘成绩、扣分或里程错误');
    check(await el('#detailPanel .drillBtn:disabled').count()===1&&
      await el('#detailPanel [data-road-drill]').count()===0,'旧路线仍可以重练');
    await el('#detailPanel [data-drill="light/1"]').tap();
    await tab.frameLocator('#lightFrame').locator('#start').waitFor();
    check(await el('#lightFrame').getAttribute('data-focus')==='1','旧版灯光重练未选中原题');
    return '旧路线只读复盘及灯光重练通过';
  }finally{await context.close();}
}
