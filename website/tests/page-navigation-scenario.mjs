import {visibleClick} from './visible-click.mjs';
import {selectTheme} from './theme.mjs';
/** Document traversal cards, measured against pinned DocsFooter.tsx. */
export async function pageNavigationScenario(page, {baseURL,viewport,screenshot}) {
  const checks=[], measurements=[];
  const check=(valid,name,observed)=>{if(!valid)throw Error(name+': '+JSON.stringify(observed));checks.push(name);};
  for(const width of [390,767,768,1024,1536,1920]) for(const theme of ['light','dark']) {
    await viewport(width,1000);await page.goto(baseURL+'/learn/react');await selectTheme(page,theme);
    const data=await page.evaluate(()=>{
      const nav=document.querySelector('.page-navigation'), s=getComputedStyle(nav),main=document.querySelector('main'),m=getComputedStyle(main);
      return {width:innerWidth,theme:document.documentElement.dataset.theme,tag:nav.tagName,label:nav.getAttribute('aria-label'),columns:s.gridTemplateColumns,padding:s.padding,gap:s.gap,
        container:{rect:nav.getBoundingClientRect().toJSON(),maxWidth:s.maxWidth,available:main.clientWidth-parseFloat(m.paddingLeft)-parseFloat(m.paddingRight)},
        links:[...nav.querySelectorAll('a')].map(n=>{
          const s=getComputedStyle(n),small=getComputedStyle(n.querySelector('small')),title=getComputedStyle(n.querySelector('.page-navigation-title')),icon=n.querySelector('svg'),r=n.getBoundingClientRect();
          return {href:n.getAttribute('href'),rect:r.toJSON(),padding:s.padding,gap:s.columnGap,radius:s.borderRadius,border:s.borderWidth,flex:s.flexDirection,font:s.fontSize,line:s.lineHeight,
            label:{font:small.fontSize,weight:small.fontWeight,line:small.lineHeight,letter:small.letterSpacing},title:{font:title.fontSize,line:title.lineHeight},icon:icon.getBoundingClientRect().width,art:icon.querySelector('use').getAttribute('href')};
        })};
    });
    const desktop=width>=768;
    check(data.container.maxWidth==='1280px'&&Math.abs(data.container.rect.width-Math.min(1280,data.container.available))<1,
      'document traversal uses the DocsFooter container, independently of prose width: '+width+'/'+theme,data.container);
    check(data.tag==='NAV'&&data.label==='前後のページ'&&data.links.length===2&&data.links[0].href==='/learn/domain'&&data.links[1].href==='/learn/expense-workflow', 'semantic document traversal destinations: '+width+'/'+theme,data);
    check(data.padding===(desktop?'48px 0px':'16px 0px')&&data.gap==='16px'&&data.links.every(n=>n.padding===(desktop?'24px 20px':'24px 16px')&&n.gap===(desktop?'24px':'16px')&&n.radius==='8px'&&n.border==='2px'&&n.font==='15px'&&n.line==='30px'&&n.label.font==='13px'&&n.label.weight==='700'&&n.label.line==='30px'&&n.label.letter==='0.325px'&&n.title.font==='17px'&&n.title.line==='30px'&&n.icon===20&&n.art==='/icons/utility.svg#nav-arrow'), 'document traversal typography and artwork: '+width+'/'+theme,data);
    const [prev,next]=data.links.map(n=>n.rect);
    check(data.links[1].flex==='row-reverse'&&(desktop?prev.right<=next.left+1:prev.bottom<=next.top+1)&&prev.left>=0&&next.right<=width+1, 'document traversal wraps without overlapping: '+width+'/'+theme,data);
    await page.focus('.page-navigation a:first-child');
    await page.press('.page-navigation a:first-child','Tab');
    await page.press('.page-navigation .next','Shift+Tab');
    const focus=await page.evaluate(()=>{const n=document.activeElement,s=getComputedStyle(n);return {outline:s.outlineStyle,border:s.borderTopColor,accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),focused:n.matches('.page-navigation a:first-child')};});
    check(focus.focused&&focus.outline==='solid', 'document traversal keyboard focus is visible: '+width+'/'+theme,focus);
    measurements.push(data);
    if(width===390||width===1536||width===1920) {
      await page.evaluate(()=>document.querySelector('.page-navigation').scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForFunction(()=>{const r=document.querySelector('.page-navigation').getBoundingClientRect();return r.top>=64&&r.bottom<=innerHeight;});
      await screenshot('page-navigation-'+width+'-'+theme);
    }
  }
  await page.press('.page-navigation a:first-child','Enter');
  await page.waitForFunction(()=>location.pathname==='/learn/domain'&&document.activeElement?.tagName==='H1');check(true,'previous card follows normal keyboard navigation');
  await visibleClick(page, '.page-navigation .next');
  await page.waitForFunction(()=>location.pathname==='/learn/react'&&document.activeElement?.tagName==='H1');check(true,'next card follows normal pointer navigation');
  return {checks,measurements};
}
