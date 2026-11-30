import {selectTheme} from './theme.mjs';
const palettes = {
  light:{plain:'#24292e',comment:'#6a737d',keyword:'#d73a49',tag:'#22863a',property:'#005cc5',static:'#032f62',string:'#032f62',function:'#6f42c1'},
  dark:{plain:'#ffffff',comment:'#757575',keyword:'#77b7d7',tag:'#dfab5c',property:'#77b7d7',static:'#c64640',string:'#977cdc',function:'#86d9ca'},
};
export async function readonlyCodeScenario(page,{baseURL,viewport,screenshot}) {
  const checks=[],measurements=[];
  const check=(valid,name,data)=>{if(!valid)throw Error(name+': '+JSON.stringify(data));checks.push(name);};
  for(const width of [390,1536])for(const theme of ['light','dark']) {
    await viewport(width,1000);await page.goto(baseURL+'/reference/react-server/defineServerOperation');await selectTheme(page,theme);
    await page.waitForFunction(() => !!document.querySelector('button[data-copy="code-0"]'));
    await page.focus('button[data-copy="code-0"]');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('button[data-copy="code-0"]')).opacity === '1');
    await page.evaluate(() => document.querySelector('article .code').scrollIntoView({block:'center',behavior:'instant'}));
    const observed=await page.evaluate(async()=>{
      await document.fonts.ready;
      const block=document.querySelector('article .code'),pre=block.querySelector('pre'),s=getComputedStyle(block),p=getComputedStyle(pre),code=block.querySelector('code');
      const button=block.querySelector('button[data-copy]'),b=button.getBoundingClientRect(),r=pre.getBoundingClientRect(),previous=block.previousElementSibling.getBoundingClientRect();
      pre.scrollLeft=50;const scrolls=pre.scrollWidth<=pre.clientWidth||pre.scrollLeft>0;pre.scrollLeft=0;
      return {margin:s.margin,radius:s.borderRadius,shadow:s.boxShadow,bg:s.backgroundColor,padding:p.padding,font:getComputedStyle(code).fontSize,line:p.lineHeight,smoothing:p.webkitFontSmoothing,
        controlsClear:b.bottom<=r.top&&b.top>=previous.bottom,scrolls,fits:document.documentElement.scrollWidth<=innerWidth,
        palette:Object.fromEntries(['plain','comment','keyword','tag','property','static','string','function'].map(role=>[role,getComputedStyle(block).getPropertyValue('--syntax-'+role).trim()])),
        keyword:getComputedStyle(block.querySelector('.token.keyword')).color};
    });
    check(observed.margin==='32px 0px'&&observed.radius==='16px'&&observed.font==='13.6px'&&observed.line==='24px'&&observed.smoothing==='auto'&&observed.padding==='18px 0px 18px 20px'&&
      observed.shadow.includes('0px 0.8px 2px')&&observed.shadow.includes('0px 2.7px 6.7px')&&observed.shadow.includes('0px 12px 30px')&&
      observed.bg===(theme==='dark'?'rgb(22, 24, 29)':'rgb(255, 255, 255)'), 'Readonly code frame matches the ordinary reference context: '+width+'/'+theme,observed);
    check(Object.entries(palettes[theme]).every(([role,color])=>observed.palette[role]===color),'Code token palette: '+width+'/'+theme,observed.palette);
    check(observed.controlsClear,'Copy control stays clear of preceding prose and code: '+width+'/'+theme,observed);
    check(observed.scrolls&&observed.fits,'Readonly code scrolls inside the page: '+width+'/'+theme,observed);
    await page.focus('button[data-copy="code-0"]');await page.press('button[data-copy="code-0"]','Enter');
    await page.waitForFunction(()=>document.querySelector('button[data-copy="code-0"]').textContent==='コピー済み');
    checks.push('Readonly code is copyable with the keyboard: '+width+'/'+theme);
    await screenshot('readonly-code-'+width+'-'+theme);
    await page.goto(baseURL+'/learn');await selectTheme(page,theme);await page.waitForSelector('.cm-content .token.keyword');
    const editor=await page.evaluate(()=>({keyword:getComputedStyle(document.querySelector('.cm-content .token.keyword')).color,smoothing:getComputedStyle(document.querySelector('.cm-content')).webkitFontSmoothing}));
    const editorKeyword=editor.keyword;
    check(editorKeyword===observed.keyword&&editor.smoothing==='auto','Editor and readonly code share token roles: '+width+'/'+theme,{editorKeyword,readonly:observed.keyword});
    measurements.push({width,theme,...observed,editorKeyword});
  }
  return {checks,measurements};
}
