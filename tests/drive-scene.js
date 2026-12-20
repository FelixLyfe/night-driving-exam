async page => {
  const home=page.url(), viewport=page.viewportSize(), errors=[];
  const onError=e=>errors.push(e.message);
  const onConsole=m=>{if(/Shader Error|WebGL (warning|error)|GL_INVALID/i.test(m.text()))errors.push(m.text());};
  const tap=s=>page.locator(s).click({timeout:5000});
  page.on('console',onConsole);
  page.on('pageerror',onError);
  try {
    await page.reload();
    await page.locator('#loading').waitFor({state:'hidden',timeout:10000});
    for(const [route,width,height] of [['6A',1320,900],['6B',390,844],['generic',844,390],['3',1280,820],['3B',320,568],['2',360,740]]){
      await page.setViewportSize({width,height});
      await tap('[data-route="'+route+'"]');
      await tap('[data-start=prep]');
      await page.locator('#prepHud').waitFor({timeout:5000});
      await tap('#prepBack');
      await tap('#roadOnly');
      await page.locator('#handInfo').waitFor({timeout:5000});
      await page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const canvas=document.querySelector('#world');
        const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
        if(!gl||gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('驾驶场景渲染失败');
        const fields=['gearInfo','handInfo','speed','arrowL','arrowR'];
        const boxes=fields.map(id=>document.getElementById(id).getBoundingClientRect());
        boxes.forEach((a,i)=>{
          if(!a.width||!a.height)throw Error(fields[i]+' 未显示');
          boxes.slice(0,i).forEach((b,j)=>{
            if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)
              throw Error(fields[i]+' 遮挡 '+fields[j]);
          });
        });
      });
      await tap('#pauseBtn');
      await page.getByText('退出模拟',{exact:true}).click();
    }
    if(errors.length)throw Error(errors.join('\n'));
    return '六条路线加载、绕车、驾驶位渲染和仪表布局通过';
  } finally {
    page.off('console',onConsole);
    page.off('pageerror',onError);
    if(viewport)await page.setViewportSize(viewport);
    await page.goto(home);
  }
}
