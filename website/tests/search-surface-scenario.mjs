import {selectTheme} from './theme.mjs';
export async function searchSurfaceScenario(page,{baseURL,viewport,screenshot}) {
 const checks=[],measurements=[];const check=(ok,name,data)=>{if(!ok)throw Error(name+': '+JSON.stringify(data));checks.push(name);};
 for(const width of [390,768,1024,1025,1440])for(const theme of ['light','dark']){
  await viewport(width,1000);await page.goto(baseURL+'/learn');await selectTheme(page,theme);await page.click('button.search');await page.fill('input[aria-label="検索語"]','Context');await page.waitForSelector('.search-result');
  const data=await page.evaluate(()=>{
   const style=selector=>{const n=document.querySelector(selector),s=getComputedStyle(n);return {rect:n.getBoundingClientRect().toJSON(),padding:s.padding,font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,display:s.display,color:s.color};};
   return {width:innerWidth,modal:style('dialog'),input:style('.search-form input'),icon:style('.search-form > svg'),cancel:style('.search-cancel'),commands:style('.search-commands'),footer:style('.search-footer'),rows:[...document.querySelectorAll('.search-hit')].map(n=>({height:n.getBoundingClientRect().height,text:n.textContent,overflow:n.scrollWidth>n.clientWidth})),titles:[...document.querySelectorAll('.search-result strong')].map(n=>({font:getComputedStyle(n).fontSize,weight:getComputedStyle(n).fontWeight})),groups:[...document.querySelectorAll('.search-history-label')].map(n=>n.textContent),fits:document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth};
  });
  const full=width<=1024;
  check(data.modal.rect.width===(full?width:768)&&data.modal.rect.y===(full?0:16)&&data.modal.rect.height===(full?1000:968)&&data.cancel.display===(full?'block':'none')&&data.commands.display===(full?'none':'flex'),'search responsive panel and cancel boundary: '+width+'/'+theme,data);
  check(data.input.font==='15px'&&data.input.line==='18.75px'&&data.input.weight==='500'&&data.icon.rect.width===15&&data.icon.rect.height===15&&data.rows.length>0&&data.rows.every(n=>n.height===48&&!n.overflow)&&data.titles.every(n=>n.font==='15px'&&n.weight==='400')&&data.groups.length>0&&data.fits,'search compact rows preserve query context and typography: '+width+'/'+theme,data);
  await page.press('input[aria-label="検索語"]','ArrowDown');check(await page.evaluate(()=>document.activeElement?.tagName==='INPUT'&&!!document.activeElement.getAttribute('aria-activedescendant')),'search keyboard selection keeps input focus: '+width+'/'+theme);
  if(width===390||width===1440)await screenshot('search-surface-'+width+'-'+theme);
  await page.click('.search-reset');check(await page.evaluate(()=>document.querySelector('input[type="search"]').value===''&&document.activeElement?.tagName==='INPUT'),'search reset retains input focus: '+width+'/'+theme);
  await page.press('input[aria-label="検索語"]','Escape');measurements.push(data);
 }
 return {checks,measurements};
}
