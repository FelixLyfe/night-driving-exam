async page => {
  // Run in an empty profile. All three drives deliberately fail the same item to
  // catch any history or retry code that uses only the step number as its key.
  const url=page.url().split('#')[0],offline=url.startsWith('file:');
  const context=await page.context().browser().newContext({
    viewport:{width:320,height:568},hasTouch:true,isMobile:true,offline
  });
  try{
    const tab=await context.newPage(),errors=[],titles={},maps={};
    tab.on('pageerror',e=>errors.push(e.message));
    tab.setDefaultTimeout(6000);
    const check=(pass,message)=>{if(!pass)throw Error(message);};
    const el=selector=>tab.locator(selector);
    const tap=selector=>el(selector).tap();
    const routeButton=id=>'[data-route="'+id+'"]';
    const drill=id=>'[data-drill="'+id+'/0"]';
    const saved=()=>tab.evaluate(()=>ExamHistory.list());
    async function observe(){
      await el('#begin').waitFor();
      await tab.evaluate(()=>{
        window.DriveSession=class extends DriveSession{
          constructor(...args){super(...args);window.roadTest=this;}
        };
      });
    }
    async function checkRoad(id,focus){
      await el('#desk').waitFor();
      const state=await tab.evaluate(async()=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const d=window.roadTest,c=document.getElementById('world');
        const gl=c.getContext('webgl2')||c.getContext('webgl');
        return {route:d.route,focus:d.focus,type:d.step.type,track:!!d.track&&d.track===Chengdong.tracks[d.route],
          visible:!!gl&&!gl.isContextLost()&&c.clientHeight>0&&!document.getElementById('modal').open};
      });
      check(state.route===id&&state.focus===focus&&state.type==='start'&&state.track&&state.visible,
        id+' 号线启动错误 '+JSON.stringify(state));
    }
    await tab.goto(url+'#3',{timeout:40000});
    await observe();
    check(await el(routeButton('3')+'[aria-pressed=true]').count()===1,'直接打开 3 号线链接时未选中');
    await tap('#voice');
    for(const id of ['3','3B','2']){
      if(id==='2')await tab.setViewportSize({width:390,height:844});
      // Leave the current route and reselect from the home screen.
      await tap(routeButton('6A'));
      await tap(routeButton(id));
      check(tab.url().endsWith('#'+id)&&await el(routeButton(id)+'[aria-pressed=true]').count()===1,
        '未切换到 '+id+' 号线');
      const bad=await tab.evaluate(()=>{
        const buttons=[...document.querySelectorAll('[data-route],#openAtlas')];
        return buttons.filter(btn=>{
          const r=btn.getBoundingClientRect();
          return !r.width||!r.height||r.left<0||r.right>innerWidth+1||btn.scrollWidth>btn.clientWidth+1;
        }).map(btn=>btn.dataset.route||btn.id);
      });
      check(!bad.length,id+' 号线手机入口被裁切 '+bad.join('、'));
      titles[id]=await el('#routeTitle').innerText();
      await tap('#openAtlas');
      await el('#routePanel svg').first().waitFor();
      check((await el('#modalTitle').innerText()).includes(titles[id]),'路线图标题错误 '+id);
      maps[id]=await el('#routePanel').innerText();
      await tap('#dismiss');
      await tap('#roadOnly');
      await checkRoad(id,null);
      for(const act of ['brake','gear','hand','gas'])await tap('[data-act="'+act+'"]');
      // Save via normal scoring and results without driving several kilometres.
      await tab.evaluate(()=>roadTest.finish());
      await el('#results '+drill(id)).waitFor();
      await tap('#modalActions .secondary');
      const [row]=await saved();
      check(row.route===id&&row.kind==='road'&&row.items[0].loss>0,'道路扣分记录错误 '+id);
    }
    check(new Set(Object.values(titles)).size===3&&new Set(Object.values(maps)).size===3,'两条路线共用同一标题或路线图');
    const roads=await saved();
    check(roads.length===3,'三次道路成绩没有分别保存');

    // The standalone page loads its own history validator. Its write must
    // preserve all road attempts. The single-file build embeds this page.
    if(offline)await tap('[data-start=lights]');
    else await tab.goto(await tab.evaluate(()=>new URL('lights.html',location.href).href),{timeout:40000});
    const lamps=offline?tab.frameLocator('#lightFrame'):tab;
    await lamps.locator('#start').tap();
    await lamps.locator('#start').evaluate(()=>{
      if(index===-1){index=0;readCommand();}
      for(const id of sequence){
        cancelStep();beginAnswer();
        if(hazard)operate('hazard');
        const answer=scenes[id][1];
        operate(answer);
        if(answer==='park')operate('hazard');
        deadline=performance.now()-1;
        finishCommand();
      }
    });
    await tab.waitForFunction(()=>ExamHistory.list().some(r=>r.kind==='lights'));
    const [lamp,...kept]=await saved();
    check(lamp.kind==='lights'&&lamp.score===7&&JSON.stringify(kept)===JSON.stringify(roads),
      '灯光成绩写入后丢失或改写了道路成绩');
    if(offline)await lamps.locator('#goHome').tap();
    else {await tab.goto(url+'#2',{timeout:40000});await observe();}
    check(await el(routeButton('2')+'[aria-pressed=true]').count()===1,'返回后没有选中 2 号线');
    await tap(routeButton('6B'));
    await tap('#historyBtn');
    const rows=el('#historyList [data-review]');
    check(await rows.count()===4,'考试记录数错误');
    for(const id of ['3','3B','2']){
      const row=rows.filter({hasText:titles[id]});
      check(await row.count()===1,'考试记录标题错误 '+id);
      await row.tap();
      await el('#detailPanel '+drill(id)).waitFor();
      await tap('#modalActions .secondary');
    }
    await tap('#toMistakes');
    for(const id of ['3','3B','2']){
      await tap('#mistakeList '+drill(id));
      await checkRoad(id,0);
      await tab.evaluate(()=>{
        const d=roadTest;
        d.command('brake');d.command('brake',false);
        d.command('gear');d.command('hand');d.command('leftLight');
        for(let i=0;i<95;i++)d.update(1/30);
        d.command('look');d.command('gas');
        for(let i=0;i<300&&!d.done;i++)d.update(1/30);
      });
      await el('#results .total').waitFor();
      const [result]=await saved();
      check(result.kind==='drill'&&result.route===id&&result.score===100&&result.items[0].stepIndex===0,
        '错题重练保存到错误的路线或项目 '+id);
      await tap('#modalActions .secondary');
      check(await el(routeButton('6B')+'[aria-pressed=true]').count()===1,'重练后没有恢复原路线');
      check(await el('#mistakeList [data-drill]').count()===(id==='3'?2:id==='3B'?1:0),'纠正一条路线影响了另一条');
    }
    await tap('#masteredBtn');
    for(const id of ['3','3B','2'])await el('#mistakeList '+drill(id)).waitFor();
    check(!errors.length,errors.join('\n'));
    return '3A、3B、2 号线手机入口、地图、起步、'+(offline?'内嵌':'独立')+'灯光写入、历史复盘和分线错题重练通过';
  }finally{await context.close();}
}
