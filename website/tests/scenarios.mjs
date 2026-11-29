// One behavioral contract shared by local Ego Lite and CI Chromium.
export async function docsScenario(page, {baseURL, screenshot, viewport}) {
 const results=[];
 const check=(condition,name)=>{if(!condition)throw Error(name);results.push(name);};
 await viewport(1440,1000);
 await page.goto(baseURL+'/learn');
 await page.waitForSelector('main h1');
 // Use native Tab traversal from the document, not synthetic click-only assertions.
 await page.press('body','Tab');
 check(await page.evaluate(()=>document.activeElement?.className==='skip'),'skip link keyboard reachable');
 await page.press('.skip','Enter');
 check(await page.evaluate(()=>document.activeElement?.id==='content'),'skip link focuses main');
 await page.click('.search');
 await page.fill('input[aria-label="検索語"]','workflow');
 check(await page.evaluate(()=>document.querySelectorAll('.search-results a').length>0),'search results');
 await page.fill('input[aria-label="検索語"]','NO_MATCH_9d2a');
 check(await page.evaluate(()=>document.querySelector('.search-results [role=status]')?.textContent?.includes('一致するページがありません')),'search empty');
 await page.press('input[aria-label="検索語"]','Escape');
 check(await page.evaluate(()=>!document.querySelector('dialog').open),'search Escape closes');
 await page.click('.search');await page.fill('input[aria-label="検索語"]','Quick Start');
 await page.click('.search-results a[href="/learn"]');
 await page.waitForFunction(()=>document.activeElement?.tagName==='H1');
 check(await page.evaluate(()=>document.activeElement?.textContent==='Quick Start'),'same-page search heading focus');
 check(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle!=='none'),'heading focus visible');
 await page.click('.search');await page.fill('input[aria-label="検索語"]','状態と純粋関数');await page.press('input[aria-label="検索語"]','Tab');
 check(await page.evaluate(()=>document.activeElement?.getAttribute('href')==='/learn/domain'),'search result keyboard reachable');
 await page.press('.search-results a[href="/learn/domain"]','Enter');
 await page.waitForFunction(()=>location.pathname==='/learn/domain'&&document.activeElement?.tagName==='H1');
 check(true,'keyboard result navigation');
 await page.goto(baseURL+'/learn');await page.waitForSelector('main h1');
 const old=await page.evaluate(()=>document.documentElement.dataset.theme);
 await page.click('.theme');await page.reload();await page.waitForSelector('main h1');
 check(await page.evaluate(previous=>document.documentElement.dataset.theme!==previous,old),'theme persists reload');
 for(const mode of ['light','dark']){
  if(await page.evaluate(()=>document.documentElement.dataset.theme)!==mode)await page.click('.theme');
  await screenshot('desktop-'+mode);
 }
 await page.click('.toc a[href="#jsxの設定"]');
 check(await page.evaluate(()=>decodeURIComponent(location.hash)==='#jsxの設定'),'table of contents');
 // The real clipboard is exercised; no writeText mock.
 await page.click('button[data-copy="code-0"]');
 await page.waitForFunction(()=>document.querySelector('button[data-copy="code-0"]')?.textContent==='コピー済み');
 check(true,'copy completed');
 await page.click('.page-navigation .next');await page.waitForFunction(()=>location.pathname==='/learn/domain');
 await page.click('.page-navigation a:not(.next)');await page.waitForFunction(()=>location.pathname==='/learn');
 check(true,'previous and next navigation');
 await viewport(390,844);await page.reload();await page.waitForSelector('main h1');
 await page.click('.mobile-icon');check(await page.evaluate(()=>document.querySelector('.sidebar').classList.contains('open')),'mobile menu opens');
 await page.press('.mobile-icon','Escape');check(await page.evaluate(()=>!document.querySelector('.sidebar').classList.contains('open')),'mobile menu Escape closes');
 await page.click('.mobile-icon');await page.click('.sidebar a[href="/learn/expenses/state"]');
 await page.waitForFunction(()=>location.pathname==='/learn/expenses/state');
 check(await page.evaluate(()=>!document.querySelector('.sidebar').classList.contains('open')),'mobile menu route closes');
 await page.click('.mobile-toc summary');await page.click('.mobile-toc a[href="#変更コード"]');
 check(await page.evaluate(()=>decodeURIComponent(location.hash)==='#変更コード'),'mobile toc');
 for(const route of ['/learn','/reference/operation','/reference/catalog','/learn/expenses/state']){
  await page.goto(baseURL+route);await page.waitForSelector('main h1');
  const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,layout:document.documentElement.clientWidth}));
  if(width.scroll>width.layout+1)throw Error(`no mobile overflow ${route}: ${width.scroll} > ${width.layout}`);
  check(true,'no mobile overflow '+route);
 }
 await page.goto(baseURL+'/learn');await page.waitForSelector('main h1');
 for(const mode of ['light','dark']){
  if(await page.evaluate(()=>document.documentElement.dataset.theme)!==mode)await page.click('.theme');
  await screenshot('mobile-'+mode);
 }
 await page.goto(baseURL+'/missing-issue12');await page.waitForSelector('main h1');
 check(await page.evaluate(()=>document.querySelector('main h1').textContent==='ページが見つかりません'),'404 page');
 check((await page.fetch(baseURL+'/missing-issue12')).status===404,'404 HTTP status');
 check((await page.fetch(baseURL+'/learn')).status===200,'known route HTTP status');
 return results;
}
