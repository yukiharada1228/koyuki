import {selectTheme} from './theme.mjs';
/** Shared control measurements from the pinned react.dev source and live audit. */
export async function sharedStyleScenario(page, { baseURL, viewport, screenshot }) {
  const checks = [], measurements = [];
  const check = (value, name, observed) => {
    if (!value) throw Error(name + ': ' + JSON.stringify(observed));
    checks.push(name); measurements.push({ name, observed });
  };
  for (const theme of ['light', 'dark']) {
    await viewport(1536, 1000);
    await page.goto(baseURL + '/reference/react-server/createServerRoot');
    await selectTheme(page, theme);
    await page.evaluate(() => scrollTo(0, 0));
    const style = await page.evaluate(async () => {
      await document.fonts.ready;
      const measure = selector => {
        const n = document.querySelector(selector), s = getComputedStyle(n), r = n.getBoundingClientRect();
        return { font: s.fontSize, weight: s.fontWeight, line: s.lineHeight, padding: s.padding,
          height: r.height, y: r.y, color: s.color, width: r.width };
      };
      return { search: measure('.search'), copy: measure('.copy-page'), heading: measure('main h1'),
        tocHeading: measure('.toc > h2'), overview: measure('.toc a'), normal: measure('.toc li:nth-child(2) a'),
        text: getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),
        normalColor: getComputedStyle(document.querySelector('.toc li:nth-child(2) a')).color,
        keys: [...document.querySelectorAll('.search kbd')].map(n => ({ text: n.textContent, width: n.getBoundingClientRect().width,
          height: n.getBoundingClientRect().height, radius: getComputedStyle(n).borderRadius })),
        mac: navigator.platform.includes('Mac'),
        visibleTheme: [...document.querySelectorAll('.theme svg')].filter(n => n.getClientRects().length).map(n => ({
          href: n.querySelector('use').getAttribute('href'), width: n.getBoundingClientRect().width })) };
    });
    const flatLinks = await page.evaluate(() => [...document.querySelectorAll('.sidebar > a')].map(n => {
      const s = getComputedStyle(n);
      return {text: n.textContent, font: s.fontSize, weight: s.fontWeight, line: s.lineHeight, padding: s.padding};
    }));
    check(flatLinks.length > 0 && flatLinks.every(s => s.font === '15px' && s.weight === '700' &&
      s.line === '30px' && s.padding === '8px 8px 8px 20px'), 'flat sidebar roots preserve the reference hierarchy: ' + theme, flatLinks);
    const list = await page.evaluate(() => {
      const root = document.querySelector('.toc-links');
      return { tag: root.tagName, role: root.getAttribute('role'),
        count: root.children.length, links: root.querySelectorAll('li > a[href]').length,
        valid: [...root.children].every(n => n.tagName === 'LI' && n.children.length === 1 && n.firstElementChild.tagName === 'A') };
    });
    check(list.tag === 'UL' && list.role === 'list' && list.valid && list.count > 1 && list.count === list.links,
      'TOC exposes its links as a semantic list: ' + theme, list);
    check(style.search.font === '15px' && style.search.weight === '500' && style.search.line === '30px' &&
      style.search.padding === '4px 4px 4px 16px', 'search control typography: ' + theme, style.search);
    check(style.keys.length === 2 && style.keys[0].text === (style.mac ? '⌘' : 'Ctrl') &&
      style.keys[0].width === (style.mac ? 20 : 40) && style.keys[1].width === 20 &&
      style.keys.every(k => k.height === 20 && k.radius === '6px'), 'platform-aware separate keycaps: ' + theme, style.keys);
    check(style.copy.height === 32.25 && style.copy.line === '16.25px' && style.copy.padding === '8px 16px' &&
      style.copy.y === 82 && style.heading.y === 122, 'copy control preserves the reference heading origin: ' + theme, style);
    check(style.tocHeading.height === 30 && style.tocHeading.line === '30px' && style.tocHeading.y === 80 &&
      style.overview.height === 35.5 && style.overview.y === 122 && style.overview.weight === '700' &&
      style.normal.weight === '500' && style.normal.line === '19.5px' &&
      style.normalColor === (theme === 'dark' ? 'rgb(235, 236, 240)' : 'rgb(64, 71, 86)'),
      'TOC hierarchy, rhythm and secondary text: ' + theme, style);
    check(style.visibleTheme.length === 1 && style.visibleTheme[0].href === '/icons/utility.svg#' + (theme === 'dark' ? 'sun' : 'moon') &&
      style.visibleTheme[0].width === (theme === 'dark' ? 32 : 28), 'theme artwork follows the document theme: ' + theme, style.visibleTheme);
    const hover = { '.search': theme === 'dark' ? 'rgba(120, 131, 155, 0.2)' : 'rgba(153, 161, 179, 0.2)',
      '.theme': theme === 'dark' ? 'rgba(246, 247, 249, 0.05)' : 'rgba(35, 39, 47, 0.05)',
      '.github': theme === 'dark' ? 'rgba(246, 247, 249, 0.05)' : 'rgba(35, 39, 47, 0.05)',
      '.copy-page': theme === 'dark' ? 'rgba(78, 87, 105, 0.05)' : 'rgba(120, 131, 155, 0.05)' };
    for (const [selector, expected] of Object.entries(hover)) {
      await page.hover(selector);
      const color = await page.evaluate(selector => getComputedStyle(document.querySelector(selector)).backgroundColor, selector);
      check(color === expected, 'control hover surface: ' + theme + ' ' + selector, color);
    }
    await screenshot('shared-controls-' + theme);
  }
  for (const width of [390, 768]) {
    await viewport(width, 1000);
    await page.goto(baseURL + '/reference/react-server/createServerRoot');
    await page.waitForFunction(() => document.querySelector('.theme').getAttribute('aria-label') ===
      (document.documentElement.dataset.theme === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替'));
    const observed = await page.evaluate(() => ({ width: innerWidth, fits: document.documentElement.scrollWidth <= innerWidth,
      searchIcon: document.querySelector('.search svg').getBoundingClientRect().width,
      keycapDisplay: getComputedStyle(document.querySelector('.search-shortcut')).display,
      headingTop: document.querySelector('main h1').getBoundingClientRect().top }));
    check(observed.fits && observed.searchIcon === (width === 390 ? 20 : 15) &&
      observed.keycapDisplay === (width === 390 ? 'none' : 'flex'), 'responsive search controls: ' + width, observed);
    await screenshot('shared-controls-' + width);
  }
  await viewport(1536, 400);
  await page.goto(baseURL + '/reference/react-server/createServerRoot');
  const scrolling = await page.evaluate(() => {
    const links = document.querySelector('.toc-links'), heading = document.querySelector('.toc > h2');
    const before = heading.getBoundingClientRect().top; links.scrollTop = 100;
    return { before, after: heading.getBoundingClientRect().top, scroll: links.scrollTop, documentScroll: scrollY,
      rootOverflow: getComputedStyle(document.querySelector('.toc')).overflowY };
  });
  check(scrolling.before === 80 && scrolling.after === 80 && scrolling.scroll > 0 && scrolling.documentScroll === 0 &&
    scrolling.rootOverflow === 'visible', 'TOC list scroll keeps its heading and article fixed', scrolling);
  for (const width of [1918, 1919, 1920, 2560]) for (const theme of ['light', 'dark']) {
    await viewport(width, 1000);
    await page.goto(baseURL + '/learn/react');
    await selectTheme(page, theme);
    const header = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return {search:rect('header .search'),brand:rect('.brand'),actions:rect('.header-actions'),
        name:getComputedStyle(document.querySelector('.brand strong')).position,
        links:[...document.querySelectorAll('header nav a, .utilities > *')].map(n=>n.getBoundingClientRect().toJSON()),
        viewport:document.documentElement.clientWidth};
    });
    check((width < 1919 ? header.name === 'absolute' : header.name === 'static' && header.search.width === 896) &&
      header.brand.right + 11 <= header.search.left && header.search.right + 11 <= header.actions.left &&
      header.actions.right <= header.viewport && header.links.every(n=>n.left>=header.actions.left&&n.right<=header.actions.right),
      'wide header follows the reference 1919px search and brand breakpoint: '+width+'/'+theme, header);
    measurements.push({width,theme,header});
    if(width===1920)await screenshot('header-wide-'+theme);
  }
  const asset = await page.evaluate(async () => {
    const response = await fetch('/icons/utility.svg');
    const xml = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    return { status: response.status, mime: response.headers.get('content-type'), errors: xml.querySelectorAll('parsererror').length,
      symbols: [...xml.querySelectorAll('symbol')].map(n => n.id).sort() };
  });
  check(asset.status === 200 && asset.mime.startsWith('image/svg+xml') && asset.errors === 0 &&
    asset.symbols.join(',') === 'close,copy,github,heading-link,home-cta-arrow,menu,moon,nav-arrow,search,sun', 'licensed utility sprite is served and parses', asset);
  return { checks, measurements };
}
