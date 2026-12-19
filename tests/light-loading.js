async page => {
  const home = page.url();
  const direct = await page.evaluate(() => new URL('lights.html', location.href).href);
  const fail = route => route.abort();
  const visible = selector => page.locator(selector).waitFor({state:'visible', timeout:5000});
  try {
    // Missing document: navigating back must not depend on the child.
    await page.route('**/lights.html*', fail);
    await page.locator('[data-start=lights]').click();
    await page.getByText(/加载超时/).waitFor({timeout:11000});
    await page.locator('#lightBack').click();
    await visible('#begin');
    if (await page.locator('#lightFrame').count()) throw Error('返回后仍保留旧的灯光页面');
    await page.unroute('**/lights.html*', fail);

    // A loaded HTML file without its script must not count as ready.
    await page.route('**/app.js*', fail);
    await page.locator('#begin').click();
    const failed = page.waitForEvent('requestfailed', request => request.url().includes('/app.js'));
    for (let i = 0; i < 6; i++) await page.locator('#prepNext').click();
    await failed;
    await visible('#lightRetry');
    await page.unroute('**/app.js*', fail);
    await page.locator('#lightRetry').click();
    const frame = page.frameLocator('#lightFrame');
    await frame.getByRole('button', {name:'开始灯光考试'}).waitFor({timeout:5000});
    await frame.locator('.brand button').click();
    await visible('#begin');

    // The direct link must also be recoverable without the script.
    await page.route('**/app.js*', fail);
    await page.goto(direct);
    await visible('#lightFallback');
    await page.unroute('**/app.js*', fail);
    await page.getByRole('link', {name:'重新加载'}).click();
    await visible('#start');
    return '灯光加载失败、返回、全程重试与独立页面重试通过';
  } finally {
    await page.unroute('**/lights.html*', fail);
    await page.unroute('**/app.js*', fail);
    await page.goto(home);
  }
}
