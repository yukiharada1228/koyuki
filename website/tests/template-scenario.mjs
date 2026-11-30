/** Typography from pinned react.dev Heading.tsx and measured live templates.
 * These local checks do not depend on the reference site's network availability.
 */
export async function templateScenario(page, { baseURL, viewport, screenshot }) {
  const checks = [], measurements = [];
  const check = (valid, name, observed) => {
    if (!valid) throw Error(name + ': ' + JSON.stringify(observed));
    checks.push(name); measurements.push({ name, observed });
  };
  for (const width of [1536, 390]) {
    await viewport(width, 1000);
    await page.goto(baseURL + '/learn');
    await page.waitForSelector('.cm-content');
    const learn = await page.evaluate(() => {
      const style = selector => { const css = getComputedStyle(document.querySelector(selector));
        return [css.fontSize, css.lineHeight, css.marginTop, css.marginBottom]; };
      const number = getComputedStyle(document.querySelector('.challenge-number'));
      return { heading: style('article > h2'), card: style('.learn-card h2'),
        challenge: style('[data-challenge-id] > h4'), editor: style('.cm-content'), editorLayout: ['.cm-content', '.cm-scroller', '.cm-line'].map(selector => { const s = getComputedStyle(document.querySelector(selector)); return { padding: s.padding, whiteSpace: s.whiteSpace }; }), number: [number.fontWeight, number.display] };
    });
    check(learn.editor[0] === '13.6px' && learn.editor[1] === '24px',
      'editable code scales from body text: ' + width, learn.editor);
    check(learn.editorLayout[0].padding === '0px 0px 18px' && learn.editorLayout[0].whiteSpace === 'pre' &&
      learn.editorLayout[1].padding === '18px 0px 0px' && learn.editorLayout[2].padding === '0px 12px',
      'editable code spacing and horizontal lines: ' + width, learn.editorLayout);
    check(JSON.stringify(learn.heading) === JSON.stringify(['28px','40px','24px','24px']) &&
      learn.card[1] === '30px', 'lesson heading rhythm: ' + width, learn);
    check(JSON.stringify(learn.challenge) === JSON.stringify(['20px','36px','0px','8px']) &&
      learn.number[0] === '700' && learn.number[1] === (width < 768 ? 'block' : 'inline'),
      'challenge heading and mobile number: ' + width, learn);
    await page.goto(baseURL + '/reference/react-server/createServerRoot');
    const api = await page.evaluate(() => { const css = getComputedStyle(document.querySelector('article > h3'));
      return [css.fontSize, css.lineHeight, css.marginTop, css.marginBottom]; });
    check(JSON.stringify(api) === JSON.stringify(['24px','36px','24px','24px']), 'API heading rhythm: ' + width, api);
    const navigation = await page.evaluate(() => {
      const style = selector => { const s = getComputedStyle(document.querySelector(selector));
        return [s.fontSize, s.fontWeight, s.lineHeight, s.padding]; };
      return { parent: style('.sidebar a[href="/reference/react-server"]'),
        child: style('.navigation-children a[aria-current="page"]'),
        header: style('header nav a[href="/learn"]') };
    });
    check(JSON.stringify(navigation.parent) === JSON.stringify(['15px','700','30px','8px 8px 8px 20px']) &&
      JSON.stringify(navigation.child) === JSON.stringify(['13px','500','30px','8px 8px 8px 24px']),
      'reference parent and child text hierarchy: ' + width, navigation);
    check(JSON.stringify(navigation.header) === JSON.stringify(['15px','500','30px','6px 12px']),
      'header links share reference line boxes: ' + width, navigation.header);
    await page.goto(baseURL + '/reference/tooling/schemaParser');
    const code = await page.evaluate(() => {
      const style = selector => { const css = getComputedStyle(document.querySelector(selector));
        return [css.fontSize, css.lineHeight, css.borderRadius, css.color, css.backgroundColor, css.direction, css.unicodeBidi]; };
      return { block: style('article pre code'), intro: style('article > p:first-of-type code'),
        body: style('article > h2 + p code'), text: getComputedStyle(document.body).color };
    });
    check(code.block[0] === '13.6px' && code.block[1] === '24px', 'ordinary code scales from body text: ' + width, code);
    check(code.intro[0] === '18px' && code.intro[1] === '29.25px' && code.body[0] === '15.3px' &&
      code.body[1] === '30px' && code.intro[2] === '6px' && code.body[2] === '6px' &&
      code.intro[3] === code.text && code.body[3] === code.text && code.body[4] === 'rgba(153, 161, 179, 0.1)' &&
      code.intro[5] === 'ltr' && code.body[5] === 'ltr' && code.intro[6] === 'isolate' && code.body[6] === 'isolate',
      'inline code respects introduction and body typography: ' + width, code);
    await page.goto(baseURL + '/not-a-real-page-template-check');
    const missing = await page.evaluate(() => ({ top: document.querySelector('h1').getBoundingClientRect().top,
      toc: !!document.querySelector('.toc'), breadcrumb: document.querySelector('.breadcrumb a')?.getAttribute('href') }));
    check(missing.top === 122 && !missing.toc && missing.breadcrumb === '/learn',
      '404 shares the title position without an empty TOC: ' + width, missing);
    await screenshot('template-404-' + width);
  }
  return { checks, measurements };
}
