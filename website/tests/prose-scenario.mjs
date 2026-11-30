import {visibleClick} from './visible-click.mjs';
import {selectTheme} from './theme.mjs';
/** Fixed react.dev MDXComponents, Link and SimpleCallout plus measured live values. */
export async function proseScenario(page, {baseURL, viewport, screenshot}) {
  const checks = [], measurements = [];
  const check = (ok, name, observed) => { if (!ok) throw Error(name + ': ' + JSON.stringify(observed)); checks.push(name); };
  for (const width of [390, 768, 1024, 1279, 1280, 1536]) for (const theme of ['light', 'dark']) {
    await viewport(width, 1000);
    await page.goto(baseURL + '/learn');
    await selectTheme(page, theme);
    const card = await page.evaluate(async () => {
      await document.fonts.ready;
      const style = selector => { const s=getComputedStyle(document.querySelector(selector)); return {
        font:s.fontSize,line:s.lineHeight,margin:s.margin,padding:s.padding,radius:s.borderRadius,
        shadow:s.boxShadow,background:s.backgroundColor}; };
      return {root:style('.learn-card'),list:style('.learn-card ul'),item:style('.learn-card li'),heading:style('.learn-card h2')};
    });
    check(card.root.font === '15px' && card.root.line === '30px' && card.root.radius === '16px' &&
      card.root.padding === (width >= 1280 ? '32px 32px 24px' : '24px 24px 16px') &&
      card.root.shadow === (theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)') + ' 0px 0px 0px 1px inset' &&
      card.root.background === (theme === 'dark' ? 'rgb(52, 58, 70)' : 'rgb(246, 247, 249)') &&
      card.heading.font === '24px' && card.heading.line === '30px', 'Learn card surface and breakpoint: '+width+'/'+theme, card);
    check(card.list.margin === '12px 0px 12px 24px' && card.list.padding === '0px' &&
      card.item.font === '15px' && card.item.line === '24.375px' && card.item.margin === '0px 0px 4px',
      'Learn card uses shared list rhythm: '+width+'/'+theme, card);
    if (width === 390 || width === 1536) {
      await page.evaluate(() => document.querySelector('.learn-card').scrollIntoView({block:'center',behavior:'instant'}));
      await screenshot('prose-card-'+width+'-'+theme);
    }
    await page.goto(baseURL + '/learn/react');
    await selectTheme(page, theme);
    const body = await page.evaluate(() => {
      const lists = [...document.querySelectorAll('article > ul, article > ol')].map(n => {
        const s=getComputedStyle(n), i=getComputedStyle(n.querySelector('li'));return {
          tag:n.tagName,type:s.listStyleType,margin:s.margin,padding:s.padding,font:s.fontSize,
          itemLine:i.lineHeight,itemMargin:i.margin};
      });
      const paragraph = getComputedStyle(document.querySelector('article > h2 + p'));
      return {lists,whiteSpace:paragraph.whiteSpace,fits:document.documentElement.scrollWidth<=innerWidth};
    });
    check(body.fits && body.whiteSpace === 'pre-wrap' && new Set(body.lists.map(n=>n.tag)).size === 2 && body.lists.every(n =>
      n.type === (n.tag === 'OL' ? 'decimal' : 'disc') && n.margin === '12px 0px 12px 24px' && n.padding === '0px' &&
      n.font === '17px' && n.itemLine === '27.625px' && n.itemMargin === '0px 0px 4px'),
      'Body ordered/unordered lists and paragraph whitespace: '+width+'/'+theme, body);
    const link = 'article p a[href="/reference/react-server"]';
    await page.hover('main h1');
    await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).borderBottomColor === 'rgba(0, 0, 0, 0)', link);
    const idle = await page.evaluate(selector => {const s=getComputedStyle(document.querySelector(selector));return {
      font:s.fontSize,line:s.lineHeight,decoration:s.textDecorationLine,border:s.borderBottomWidth,style:s.borderBottomStyle,
      color:s.borderBottomColor};}, link);
    check(idle.font === '17px' && idle.line === '25.5px' && idle.decoration === 'none' && idle.border === '1px' &&
      idle.style === 'solid' && idle.color === 'rgba(0, 0, 0, 0)', 'Prose link idle appearance: '+width+'/'+theme, idle);
    // Keep the actual hover assertion, but avoid a multi-screen wheel animation
    // consuming the element-stability timeout in the browser adapter.
    await page.evaluate(selector => document.querySelector(selector).scrollIntoView({block:'center',behavior:'instant'}), link);
    await page.waitForFunction(selector => {const r=document.querySelector(selector).getBoundingClientRect();return r.top>=64&&r.bottom<=innerHeight;}, link);
    await page.hover(link);
    await page.waitForFunction(selector => {const s=getComputedStyle(document.querySelector(selector));return s.borderBottomColor==='rgb(8, 126, 164)';}, link);
    check(await page.evaluate(selector => getComputedStyle(document.querySelector(selector)).textDecorationLine === 'none', link),
      'Prose link uses its border on hover: '+width+'/'+theme);
    await page.focus(link); await page.press(link, 'Enter');
    await page.waitForFunction(() => location.pathname === '/reference/react-server' && document.activeElement?.tagName === 'H1');
    checks.push('Prose link retains keyboard navigation: '+width+'/'+theme);
    measurements.push({width,theme,card,body,idle});
  }
  await page.goto(baseURL + '/'); await page.waitForSelector('[data-home-demo="domain"] button');
  await visibleClick(page, '[data-home-demo="domain"] button'); await page.waitForSelector('.home-trace li');
  const trace = await page.evaluate(() => {const s=getComputedStyle(document.querySelector('.home-trace')),i=getComputedStyle(document.querySelector('.home-trace li'));return {
    font:s.fontSize,margin:s.margin,padding:s.padding,itemMargin:i.margin,itemLine:i.lineHeight};});
  check(trace.font==='13px' && trace.margin==='13px 0px' && trace.padding==='0px' && trace.itemMargin==='0px' && trace.itemLine==='28px',
    'Custom business trace keeps its existing geometry', trace);
  return {checks,measurements};
}
