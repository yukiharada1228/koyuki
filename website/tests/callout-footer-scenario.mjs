import {selectTheme} from './theme.mjs';
import { readFileSync } from 'node:fs';
const learn = JSON.parse(readFileSync(new URL('../pages.json', import.meta.url), 'utf8'))
  .filter(page => page.section === 'Learn').map(page => ({ title:page.title, href:page.path }));

/** Values observed on react.dev and its fixed Heading/ExpandableCallout/Footer sources. */
export async function calloutFooterScenario(page, { baseURL, viewport, screenshot }) {
  const checks = [], measurements = [];
  const check = (valid, name, observed) => { if (!valid) throw Error(name + ': ' + JSON.stringify(observed)); checks.push(name); };
  for (const width of [1536,1024,768,390]) for (const theme of ['light','dark']) {
    await viewport(width,1000); await page.goto(baseURL+'/learn/react');
    await selectTheme(page, theme);
    const result = await page.evaluate(async () => {
      await document.fonts.ready;
      const cards = [...document.querySelectorAll('.callout')].map(node => {
        const heading=node.querySelector('h3'),h=getComputedStyle(heading),icon=getComputedStyle(heading,'::before'),c=getComputedStyle(node);
        const body=getComputedStyle(node.querySelector('.callout-body')),p=getComputedStyle(node.querySelector('p'));
        return { title:heading.textContent, background:c.backgroundColor,color:h.color,padding:c.padding,radius:c.borderRadius,shadow:c.boxShadow,
          heading:[h.fontSize,h.lineHeight,h.margin,heading.getBoundingClientRect().height],icon:[icon.width,icon.height,icon.maskImage],body:body.padding,paragraph:p.margin };
      });
      const footer=document.querySelector('footer'),grid=getComputedStyle(footer.firstElementChild);
      const styles=node=>{const c=getComputedStyle(node);return [c.fontSize,c.lineHeight,c.color];};
      return { cards,footer:{columns:grid.gridTemplateColumns.split(' ').length,gaps:[grid.rowGap,grid.columnGap],
        title:styles(footer.querySelector('.footer-title')),link:styles(footer.querySelector('a:not(.footer-title)')),
        groupCount:footer.firstElementChild.children.length},paragraph:getComputedStyle(document.querySelector('article > h2 + p')).margin,
        learn:[...footer.querySelectorAll('.footer-grid > div:nth-child(2) a:not(.footer-title)')].map(a=>({title:a.textContent,href:a.getAttribute('href')})),
        scrollWidth:document.documentElement.scrollWidth,width:innerWidth };
    });
    const colors = theme === 'light' ? [['rgb(244, 251, 249)','rgb(43, 110, 98)'],['rgb(254, 245, 231)','rgb(199, 106, 21)']]
      : [['rgba(43, 110, 98, 0.2)','rgb(68, 172, 153)'],['rgba(182, 87, 0, 0.2)','rgb(219, 125, 39)']];
    check(result.cards.length===2&&result.cards.every((card,index)=>
      card.background===colors[index][0]&&card.color===colors[index][1]&&card.shadow==='rgba(0, 0, 0, 0.08) 0px 0px 0px 1px inset'&&card.heading[0]==='24px'&&card.heading[1]==='30px'&&card.heading[2]==='0px'&&card.heading[3]===38&&
      card.padding===(width<640?'32px 20px 16px':'32px 32px 16px')&&card.radius===(width<640?'0px':'16px')&&
      card.icon[0]==='34px'&&card.icon[1]==='34px'&&card.icon[2].includes('/icons/')&&card.body==='8px 0px'&&card.paragraph==='16px 0px'),
      `callout geometry, icons and colors: ${width}/${theme}`,result.cards);
    check(result.footer.columns===(width>=1280?5:width>=768?3:2)&&result.footer.groupCount===5&&
      JSON.stringify(result.footer.gaps)===JSON.stringify(['32px','48px'])&&
      result.footer.title[0]==='17px'&&result.footer.title[1]==='30px'&&result.footer.link[0]==='13px'&&result.footer.link[1]==='30px'&&
      result.scrollWidth<=result.width,`footer typography and grid: ${width}/${theme}`,result.footer);
    check(result.paragraph==='16px 0px',`document paragraph rhythm: ${width}/${theme}`,result.paragraph);
    check(JSON.stringify(result.learn)===JSON.stringify(learn),`footer uses the current lesson index: ${width}/${theme}`,result.learn);
    measurements.push({width,theme,...result});
    if(width===1536||width===390){await page.evaluate(()=>document.querySelector('.callout').scrollIntoView({block:'center',behavior:'instant'}));await screenshot(`callout-${theme}-${width}`);
      await page.evaluate(()=>document.querySelector('footer').scrollIntoView({block:'start',behavior:'instant'}));await screenshot(`footer-${theme}-${width}`);}
    await page.goto(baseURL+'/');await page.waitForSelector('[data-home-demo="domain"] input');
    const home=await page.evaluate(()=>{const footer=document.querySelector('footer'),css=getComputedStyle(footer),grid=footer.firstElementChild.getBoundingClientRect();
      return{padding:[css.paddingTop,css.paddingRight,css.paddingBottom,css.paddingLeft],background:css.backgroundColor,border:css.borderTopWidth,
        grid:{x:grid.x,width:grid.width},width:document.documentElement.clientWidth};});
    const side=width>=640?48:20,gridWidth=Math.min(1280,home.width-side*2);
    check(home.padding[0]===(width>=1024?'0px':width>=768?'64px':'48px')&&home.padding[1]===side+'px'&&
      home.padding[2]===(width>=768&&width<1024?'64px':width<768?'48px':'56px')&&home.padding[3]===side+'px'&&
      home.background===(theme==='dark'?'rgb(22, 24, 29)':'rgb(246, 247, 249)')&&home.border==='0px'&&
      Math.abs(home.grid.width-gridWidth)<1&&Math.abs(home.grid.x-(home.width-gridWidth)/2)<1,
      `home footer surface and alignment: ${width}/${theme}`,home);
    measurements.push({home:true,width,theme,...home});
    if(width===1536||width===390){await page.evaluate(()=>document.querySelector('footer').scrollIntoView({block:'start',behavior:'instant'}));await screenshot(`home-footer-${theme}-${width}`);}
  }
  const assets=await page.evaluate(async()=>Promise.all(['note','pitfall'].map(async name=>{const response=await fetch('/icons/'+name+'.svg');return {name,status:response.status,type:response.headers.get('content-type')};})));
  check(assets.every(asset=>asset.status===200&&asset.type==='image/svg+xml'),'decorative SVGs use the correct HTTP image type',assets);
  const links=await page.evaluate(async()=>Promise.all([...new Set([...document.querySelectorAll('footer a')].map(a=>a.getAttribute('href')).filter(href=>href.startsWith('/')))].map(async href=>({href,status:(await fetch(href)).status}))));
  check(links.every(link=>link.status===200),'all local footer destinations are served',links);
  await page.focus('footer a[href="/learn/domain"]');await page.press('footer a[href="/learn/domain"]','Enter');
  await page.waitForFunction(()=>location.pathname==='/learn/domain'&&document.activeElement?.tagName==='H1');
  check(true,'footer lesson link works with the keyboard and focuses its destination');
  return {checks,measurements};
}
