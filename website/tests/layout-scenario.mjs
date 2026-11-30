import {selectTheme} from './theme.mjs';
import { readFileSync } from 'node:fs';
const pages = JSON.parse(readFileSync(new URL('../pages.json', import.meta.url), 'utf8'));

/** Audit all page templates at the navigation/TOC breakpoints, in both themes. */
export async function layoutScenario(page, { baseURL, viewport, screenshot }) {
  const checks = [], measurements = [];
  const preference = await page.evaluate(() => localStorage.getItem('koyuki-theme'));
  try {
    for (const theme of ['light', 'dark']) {
      for (const width of [390, 1023, 1024, 1535, 1536, 1920]) {
        await viewport(width, 1000);
        for (const entry of pages) {
          await page.goto(baseURL + entry.path);
          await page.waitForSelector('main h1');
          if (entry.path === '/') await page.waitForSelector('[data-home-demo="domain"] input');
          await selectTheme(page, theme);
          const result = await page.evaluate(async () => {
            await document.fonts.ready;
            const rect = selector => {
              const node = document.querySelector(selector);
              if (!node || getComputedStyle(node).display === 'none') return null;
              const { x, y, width, height, right, bottom } = node.getBoundingClientRect();
              return { x, y, width, height, right, bottom };
            };
            const blocks = [...document.querySelectorAll('article .code pre')];
            const inline = [...document.querySelectorAll('article :not(pre) > code')];
            const ratios = nodes => [...new Set(nodes.map(node => Math.round(1000 *
              parseFloat(getComputedStyle(node).fontSize) / parseFloat(getComputedStyle(node.parentElement).fontSize)) / 1000))];
            return {
              path: location.pathname, theme: document.documentElement.dataset.theme,
              width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
              header: rect('header'), main: rect('main'), sidebar: rect('.sidebar'),
              toc: rect('.toc'), menu: rect('.mobile-icon'), heading: rect('main h1'),
              documentHeadings: [...document.querySelectorAll('article .doc-heading')].map(n => {
                const s=getComputedStyle(n);return {font:s.fontSize,padding:s.paddingInlineEnd,wrap:s.overflowWrap,scrollMargin:s.scrollMarginTop};
              }),
              readonlyCode: [...document.querySelectorAll('article .code')].filter(n => !n.parentElement.classList.contains('home-workbench')).map(n => {
                const s=getComputedStyle(n),p=getComputedStyle(n.querySelector('pre'));return {margin:s.margin,radius:s.borderRadius,padding:p.padding};
              }),
              codeTypography: { blocks: blocks.length, inline: inline.length,
                blockRatios: ratios(blocks), inlineRatios: ratios(inline),
                inlineRadii: [...new Set(inline.map(node => getComputedStyle(node).borderRadius))],
                inlineColorsMatchText: inline.every(node => getComputedStyle(node).color === getComputedStyle(document.body).color) },
              prose: {
                paragraphs: [...document.querySelectorAll('article p')].every(n => getComputedStyle(n).whiteSpace === (location.pathname === '/' ? 'normal' : 'pre-wrap')),
                lists: [...document.querySelectorAll('article ul, article ol')].filter(n => !n.classList.contains('home-trace')).map(n => {
                  const s = getComputedStyle(n);
                  return { type:s.listStyleType, tag:n.tagName, margin:s.margin, padding:s.padding,
                    items:[...n.children].filter(c => c.tagName === 'LI').map(c => { const i=getComputedStyle(c);return {
                      margin:i.margin, ratio:parseFloat(i.lineHeight)/parseFloat(i.fontSize)};}) };
                }),
              },
              navigationLinks: [...document.querySelectorAll('.page-navigation a')].map(node => {
                const { x, y, width, right, bottom } = node.getBoundingClientRect();
                return { x, y, width, right, bottom };
              }).filter(link => link.width > 0),
            };
          });
          const home = entry.path === '/', desktop = width >= 1024, wide = width >= 1536;
          const valid = result.theme === theme && result.scrollWidth <= width + 1 &&
            result.header?.y === 0 && result.header.height === 64 && result.main?.width > 0 &&
            result.heading?.width > 0 && result.heading.x >= result.main.x &&
            result.heading.right <= result.main.right + 1 &&
            (home ? result.documentHeadings.length === 0 : result.documentHeadings.length > 0 &&
              result.documentHeadings.every(h => h.padding === h.font && h.wrap === 'break-word' && h.scrollMargin === '84px')) &&
            result.codeTypography.blockRatios.every(ratio => ratio === 0.8) &&
            result.codeTypography.inlineRatios.every(ratio => ratio === 0.9) &&
            result.codeTypography.inlineRadii.every(radius => radius === '6px') &&
            result.codeTypography.inlineColorsMatchText && result.readonlyCode.every(n =>
              n.margin==='32px 0px' && n.radius==='16px' && n.padding==='18px 0px 18px 20px') && result.prose.paragraphs && result.prose.lists.every(n =>
              n.type === (n.tag === 'OL' ? 'decimal' : 'disc') && n.margin === '12px 0px 12px 24px' && n.padding === '0px' &&
              n.items.every(i => i.margin === '0px 0px 4px' && i.ratio === 1.625)) &&
            Boolean(result.menu) === !desktop && Boolean(result.sidebar) === (desktop && !home) &&
            Boolean(result.toc) === (wide && !home) &&
            (!result.sidebar || result.sidebar.right <= result.main.x + 1) &&
            (!result.toc || result.main.right <= result.toc.x + 1) &&
            result.navigationLinks.every((link, index, links) => link.x >= result.main.x &&
              link.right <= result.main.right + 1 && (!index ||
                links[index - 1].right <= link.x + 1 || links[index - 1].bottom <= link.y + 1));
          if (!valid) throw Error('Page layout contract: ' + JSON.stringify(result));
          measurements.push(result);
          checks.push(`page layout: ${entry.path} / ${width}px / ${theme}`);
          if (width === 390 || width === 1536)
            await screenshot(`layout-${theme}-${width}-${entry.path.slice(1).replaceAll('/', '-') || 'home'}`);
        }
      }
    }
  } finally {
    await page.evaluate(value => {
      if (value === null) localStorage.removeItem('koyuki-theme');
      else localStorage.setItem('koyuki-theme', value);
    }, preference);
    await page.reload();
  }
  return { checks, measurements };
}
