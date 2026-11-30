import {selectTheme} from './theme.mjs';
/** Pinned MDX Heading/index.css plus normalized-title live comparison. */
export async function headingScenario(page,{baseURL,viewport,screenshot}) {
  const checks=[],measurements=[];
  const check=(valid,label,value)=>{if(!valid)throw Error(label+': '+JSON.stringify(value));checks.push(label);};
  for(const width of [390,1536])for(const theme of ['light','dark']) {
    await viewport(width,1000);await page.goto(baseURL+'/reference/react-server/createServerRoot');await selectTheme(page,theme);
    const data=await page.evaluate(async()=>{
      await document.fonts.ready;
      const heading=document.querySelector('article h1'),style=getComputedStyle(heading),range=document.createRange();range.selectNodeContents(heading);
      const anchor=document.querySelector('article h2.doc-heading .heading-anchor'),linkStyle=getComputedStyle(anchor);
      const copy=document.querySelector('.copy-page'),copyStyle=getComputedStyle(copy);
      return {copy:{height:copy.getBoundingClientRect().height,width:copy.getBoundingClientRect().width,padding:copyStyle.padding,line:copyStyle.lineHeight},title:heading.textContent,size:style.fontSize,line:style.lineHeight,weight:style.fontWeight,padding:style.paddingInlineEnd,wrap:style.overflowWrap,lines:range.getClientRects().length,
        allHeadings:[...document.querySelectorAll('article .doc-heading')].every(n=>{const s=getComputedStyle(n);return s.paddingInlineEnd===s.fontSize&&s.scrollMarginTop==='84px';}),
        anchor:{width:linkStyle.width,height:linkStyle.height,viewBox:anchor.querySelector('svg').getAttribute('viewBox'),symbol:anchor.querySelector('use').getAttribute('href')}};
    });
    measurements.push({width,theme,...data});
    check(data.title==='createServerRoot'&&data.size==='40px'&&data.line==='50px'&&data.weight==='700'&&data.padding==='40px'&&data.wrap==='break-word'&&data.lines===(width===390?2:1)&&data.allHeadings,'document headings preserve source spacing and long-title wrapping: '+width+'/'+theme,data);
    check(data.anchor.width==='0px'&&data.anchor.height==='0px'&&data.anchor.viewBox==='0 0 13 13'&&data.anchor.symbol==='/icons/utility.svg#heading-link','permalink does not consume its own text line: '+width+'/'+theme,data.anchor);
    check(data.copy.height===32.25&&data.copy.padding==='8px 16px'&&data.copy.line==='16.25px'&&(width!==390||Math.abs(data.copy.width-84)<0.02),'copy page keeps its hit area with Figtree at mobile and desktop widths: '+width+'/'+theme,data.copy);
    await screenshot('document-heading-'+theme+'-'+width);
    await page.focus('h2[id="引数と戻り値"]');await page.press('h2[id="引数と戻り値"]','Tab');
    check(await page.evaluate(()=>{const a=document.activeElement;return a?.classList.contains('heading-anchor')&&a.getAttribute('href')==='#引数と戻り値'&&getComputedStyle(a.querySelector('svg')).outlineWidth==='2px';}),'permalink remains keyboard reachable with a visible focus ring: '+width+'/'+theme);
    await page.keyboard.press('Enter');await page.waitForFunction(()=>document.activeElement?.id==='引数と戻り値');
    await page.goto(baseURL+'/learn/persistence');await selectTheme(page,theme);
    const phrase=await page.evaluate(async()=>{
      await document.fonts.ready;
      const h=document.getElementById('通知はoutboxから配送する'),node=h.firstChild,start=node.textContent.indexOf('配送する'),range=document.createRange();
      range.setStart(node,start);range.setEnd(node,start+4);
      return {id:h.id,text:node.textContent,rects:range.getClientRects().length,wordBreak:getComputedStyle(h).wordBreak,fits:document.documentElement.scrollWidth<=innerWidth};
    });
    check(phrase.id==='通知はoutboxから配送する'&&phrase.text==='通知はoutboxから配送する'&&phrase.rects===1&&phrase.wordBreak==='auto-phrase'&&phrase.fits,'Japanese document headings retain a whole phrase and their stable fragment: '+width+'/'+theme,phrase);
    measurements.push({width,theme,phrase});
    await page.goto(baseURL+'/');await page.waitForSelector('[data-home-demo="domain"] input');
    check(await page.evaluate(()=>document.querySelectorAll('.home-section h2[id]').length===7&&!document.querySelector('.home-section .heading-anchor,.home .doc-heading')),'home keeps searchable heading IDs without document-only permalinks: '+width+'/'+theme);
  }
  return {checks,measurements};
}
