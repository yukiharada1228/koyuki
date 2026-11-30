import {selectTheme} from './theme.mjs';
import {readFileSync} from 'node:fs';
// Pinned react.dev src/styles/index.css: table/cell rules plus inherited body typography.
export async function tableScenario(page, {baseURL, viewport, screenshot}) {
  const pages = JSON.parse(readFileSync(new URL('../.pages.json', import.meta.url), 'utf8'));
  const routes = pages.filter(p => p.html.includes('<table')).map(p => p.path);
  const checks = [], measurements = [];
  for (const width of [390, 1536]) for (const theme of ['light', 'dark']) {
    await viewport(width, 1000);
    await page.goto(baseURL + '/reference/catalog');
    await selectTheme(page, theme);
    for (const route of routes) {
      await page.goto(baseURL + route);
      await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, theme);
      const observed = await page.evaluate(async () => {
        await document.fonts.ready;
        return {fits: document.documentElement.scrollWidth <= innerWidth, tables: [...document.querySelectorAll('article table')].map(table => {
          const s = getComputedStyle(table);
          table.scrollLeft = 50;
          const scrolls = table.scrollWidth <= table.clientWidth || table.scrollLeft > 0;
          table.scrollLeft = 0;
          return {scrolls, font:s.fontSize,line:s.lineHeight,margin:s.margin,display:s.display,overflow:s.overflowX,
            cells:[...table.querySelectorAll('th,td')].map(cell => {const c=getComputedStyle(cell);return {
              padding:c.padding,align:c.verticalAlign,border:c.border,overflow:c.overflow,
              weight:c.fontWeight,textAlign:c.textAlign,tag:cell.tagName};})};
        })};
      });
      if (!observed.fits || !observed.tables.length || !observed.tables.every(t =>
        t.scrolls && t.font === '17px' && t.line === '30px' && t.margin === '0px 0px 16px' &&
        t.display === 'block' && t.overflow === 'auto' && t.cells.every(c =>
          c.padding === '12px' && c.align === 'top' && c.border === '1px solid rgb(222, 226, 230)' &&
          c.overflow === 'auto' && c.weight === (c.tag === 'TH' ? '700' : '400') && (c.tag !== 'TH' || c.textAlign === 'center')))) throw Error('Table reference contract: '+JSON.stringify({route,width,theme,observed}));
      checks.push('table template: '+route+' / '+width+' / '+theme);
      measurements.push({route,width,theme,observed});
    }
    await page.goto(baseURL + '/reference/catalog');
    await page.evaluate(() => document.querySelector('article table').scrollIntoView({block:'start',behavior:'instant'}));
    await screenshot('table-catalog-'+width+'-'+theme);
  }
  return {checks,measurements};
}
