export async function detailsScenario(page, { baseURL, viewport, screenshot }) {
  const checks=[];
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  const button='.deep-dive button';
  await viewport(1536,1000);await page.goto(baseURL+'/learn/react');
  await page.waitForSelector(button);
  check(await page.evaluate(()=>!document.querySelector('.deep-dive').open&&document.querySelector('.deep-dive button').getAttribute('aria-expanded')==='false'),'deep dive starts collapsed with an accessible button');
  check(await page.evaluate(()=>{const button=document.querySelector('.deep-dive button');return document.getElementById(button.getAttribute('aria-controls'))?.hasAttribute('data-details-body');}),'deep dive button controls the disclosed content');
  check(await page.evaluate(()=>{const style=getComputedStyle(document.querySelector('.deep-dive button'));return style.fontSize==='15px'&&style.lineHeight==='18.75px'&&style.padding==='8px 16px'&&style.borderWidth==='0px';}),'deep dive button matches measured reference typography and spacing');
  await page.focus(button);await page.press(button,'Enter');
  await page.waitForFunction(()=>document.querySelector('.deep-dive').open);
  check(await page.evaluate(()=>document.querySelector('.deep-dive button').getAttribute('aria-expanded')==='true'&&getComputedStyle(document.querySelector('[data-details-body]')).display!=='none'),'Enter opens the deep dive and updates expanded state');
  await page.press(button,'Space');await page.waitForFunction(()=>!document.querySelector('.deep-dive').open);
  check(await page.evaluate(()=>document.activeElement===document.querySelector('.deep-dive button')),'Space closes the deep dive and retains button focus');
  await page.click('#root-scope');
  check(await page.evaluate(()=>!document.querySelector('.deep-dive').open),'the deep dive title is not a second toggle control');
  await page.goto(baseURL+'/learn/react#root-scope');await page.waitForSelector(button);
  await page.waitForFunction(()=>document.querySelector('.deep-dive').open&&document.activeElement?.id==='root-scope');
  check(true,'direct fragment opens the disclosure and focuses its heading');
  await page.click(button);await page.click('.search');
  await page.fill('input[aria-label="検索語"]','操作者別にrootを分ける理由');
  await page.click('.search-results a[href="/learn/react#root-scope"]');
  await page.waitForFunction(()=>document.querySelector('.deep-dive').open&&document.activeElement?.id==='root-scope');
  check(true,'same-page passage search opens the collapsed disclosure');
  for(const theme of ['light','dark'])for(const width of [1536,390]){
    await viewport(width,1000);
    if(await page.evaluate(()=>document.documentElement.dataset.theme)!==theme)await page.click('.theme');
    check(await page.evaluate(()=>{
      const root=document.querySelector('.deep-dive'),label=root.querySelector('.deep-dive-label');
      const icon=getComputedStyle(label,'::before'),heading=getComputedStyle(root.querySelector('h4'));
      return getComputedStyle(label).fontSize==='13px'&&heading.lineHeight==='36px'&&heading.margin==='16px 0px'&&
        icon.width==='19.5px'&&icon.maskImage.includes('/icons/deep-dive.svg')&&
        root.querySelector('button use')?.getAttribute('href')==='/icons/utility.svg#nav-arrow';
    }),'deep dive label artwork and heading rhythm: '+width+'px / '+theme);
    check(await page.evaluate(()=>{
      const root=document.querySelector('.deep-dive'),body=root.querySelector('[data-details-body]');
      const style=getComputedStyle(body),first=getComputedStyle(body.firstElementChild),last=getComputedStyle(body.lastElementChild);
      return root.open&&style.padding==='32px'&&style.borderTopWidth==='1px'&&
        first.marginTop==='16px'&&last.marginBottom==='16px'&&first.fontSize==='17px'&&first.lineHeight==='30px';
    }),'expanded deep dive preserves body and paragraph spacing: '+width+'px / '+theme);
    await page.evaluate(()=>document.querySelector('.deep-dive').scrollIntoView({block:'center',behavior:'instant'}));
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'learning disclosure fits '+width+'px / '+theme);
    await screenshot('deep-dive-'+theme+'-'+width);
  }
  await page.goto(baseURL+'/learn/domain');await page.waitForSelector('main h1');
  await page.goto(baseURL+'/learn/react');await page.waitForSelector(button);
  check(await page.evaluate(()=>!document.querySelector('.deep-dive').open),'leaving the lesson resets the disclosure');
  await page.goto(baseURL+'/learn/domain');await page.waitForSelector('main h1');
  await page.goto(baseURL+'/learn/react#root-scope');await page.waitForSelector(button);
  await page.waitForFunction(()=>document.querySelector('.deep-dive').open&&document.activeElement?.id==='root-scope');
  check(true,'a newly loaded lesson honors the disclosure fragment');
  return checks;
}
