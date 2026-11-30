import {visibleClick} from './visible-click.mjs';
import { readFileSync } from 'node:fs';
const referencePages = JSON.parse(readFileSync(new URL('../pages.json', import.meta.url), 'utf8'))
  .filter(page => page.section === 'Reference' && page.path !== '/reference').map(page => page.path).sort();

export async function navigationScenario(page, { baseURL, viewport, screenshot }) {
  const checks = [], check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const current = '.navigation-group[data-current-branch]';
  await viewport(1536,1000); await page.goto(baseURL + '/learn');
  await page.waitForSelector('.challenge-navigation');
  await page.evaluate(() => {
    document.querySelector('header nav a[href="/reference"]').addEventListener('click', event => event.preventDefault(), {once:true});
  });
  await page.click('header nav a[href="/reference"]');
  check(await page.evaluate(() => location.pathname === '/learn' && document.querySelector('h1').textContent === 'Quick Start'),
    'route interception respects an already cancelled link click');
  await page.click('header nav a[href="/reference"]');
  await page.waitForFunction(() => location.pathname === '/reference' && document.activeElement?.tagName === 'H1');
  check(true, 'ordinary link navigation still works after a cancelled click');

  await viewport(1536,1000); await page.goto(baseURL + '/reference/react-server');
  await page.waitForSelector(current + '[open]');
  check(await page.evaluate(expected => {
    const paths = [...document.querySelectorAll('.navigation-group a')].map(link => link.getAttribute('href')).sort();
    return JSON.stringify(paths) === JSON.stringify(expected) && new Set(paths).size === paths.length;
  }, referencePages), 'Reference grouping includes every page once');
  check(await page.evaluate(() => [...document.querySelectorAll('.navigation-group summary')].every(summary =>
    summary.nextElementSibling?.id === summary.getAttribute('aria-controls'))), 'native disclosure controls identify their link lists');
  await page.focus(current + ' summary'); await page.press(current + ' summary','Enter');
  await page.waitForFunction(() => !document.querySelector('.navigation-group[data-current-branch]').open);
  check(await page.evaluate(() => document.activeElement.tagName === 'SUMMARY' &&
    !document.querySelector('.navigation-group[data-current-branch] a').checkVisibility()), 'Enter collapses the active branch and retains focus');
  await page.press(current + ' summary','Space');
  await page.waitForFunction(() => document.querySelector('.navigation-group[data-current-branch]').open);
  check(true, 'Space opens the native disclosure');
  await page.click('.navigation-group summary:text-is("業務の核")');
  await page.click('.navigation-group a[href="/reference/workflow"]');
  await page.waitForFunction(() => location.pathname === '/reference/workflow');
  check(await page.evaluate(() => document.querySelector('.navigation-group[data-current-branch]').open &&
    document.querySelector('.navigation-group a[aria-current="page"]').getAttribute('href') === '/reference/workflow'), 'route navigation expands and marks the selected branch');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]','Workersでの実行');
  await page.click('.search-results a[href="/reference/workers"]');
  await page.waitForFunction(() => location.pathname === '/reference/workers');
  await page.click(current + ' summary');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]','Reactの構成と操作');
  await page.click('.search-results a[href="/reference/react-server"]');
  await page.waitForFunction(() => location.pathname === '/reference/react-server' && document.querySelector('.navigation-group[data-current-branch]').open);
  check(true, 'search reopens a collapsed branch when changing pages within it');
  await screenshot('grouped-navigation-desktop');
  await viewport(390,844); await page.goto(baseURL + '/reference/catalog');
  await page.click('.mobile-icon');
  check(await page.evaluate(() => document.querySelector('.sidebar.open .navigation-group[data-current-branch]').open), 'mobile drawer opens with the current group expanded');
  await screenshot('grouped-navigation-mobile');
  await page.click('.navigation-group summary:text-is("業務の核")');
  await page.click('.navigation-group a[href="/reference/workflow"]');
  await page.waitForFunction(() => location.pathname === '/reference/workflow');
  check(await page.evaluate(() => !document.querySelector('.sidebar').classList.contains('open')), 'selecting a nested mobile link closes the drawer');
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.pathname === '/reference/catalog');
  await page.click('.mobile-icon');
  check(await page.evaluate(() => document.querySelector('.navigation-group[data-current-branch]').open &&
    document.querySelector('.navigation-group a[aria-current="page"]').getAttribute('href') === '/reference/catalog'), 'Back restores the selected group in the mobile drawer');
  await page.press('.mobile-icon','Escape');
  const parent = '.navigation-parent[href="/reference/react-server"]';
  await viewport(1536,1000); await page.goto(baseURL + '/reference/workers');
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children').hidden &&
    !document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children a').checkVisibility()), 'unselected API family hides its child pages');
  await page.focus(parent); await page.press(parent, 'Enter');
  await page.waitForFunction(() => location.pathname === '/reference/react-server');
  check(await page.evaluate(() => {
    const link = document.querySelector('.navigation-parent[href="/reference/react-server"]');
    const children = [...link.nextElementSibling.querySelectorAll('a')];
    return link.dataset.expanded === 'true' && children.length === 3 && children.every(child => child.checkVisibility()) &&
      parseFloat(getComputedStyle(children[0]).paddingInlineStart) > parseFloat(getComputedStyle(link).paddingInlineStart);
  }), 'keyboard navigation to the parent reveals indented API links');
  await page.click('.navigation-parent[href="/reference/react-server"] + .navigation-children a[href="/reference/react-server/defineServerOperation"]');
  await page.waitForFunction(() => location.pathname.endsWith('/defineServerOperation'));
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/react-server"]').dataset.expanded === 'true' &&
    !document.querySelector('.navigation-parent[href="/reference/react-server"]').hasAttribute('aria-current') &&
    document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children a[aria-current="page"]').textContent === 'defineServerOperation'), 'child selection keeps the ancestor expanded without selecting two pages');
  await screenshot('parent-navigation-desktop');
  await page.goto(baseURL + '/reference/react-server/createServerRoot');
  check(await page.evaluate(() => !document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children').hidden &&
    document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children a[aria-current="page"]').textContent === 'createServerRoot'), 'direct child loading restores its ancestor from the route');
  await page.goto(baseURL + '/reference/workers');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]', 'defineServerOperation');
  await page.click('.search-results a[href="/reference/react-server/defineServerOperation"]');
  await page.waitForFunction(() => location.pathname.endsWith('/defineServerOperation'));
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/react-server"]').dataset.expanded === 'true' &&
    document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children a[aria-current="page"]').checkVisibility()), 'searching a child page reveals the ancestor and selected link');
  await viewport(390,844); await page.goto(baseURL + '/reference/react-server/createServerRoot');
  await page.click('.mobile-icon');
  check(await page.evaluate(() => document.querySelector('.sidebar.open .navigation-parent[href="/reference/react-server"] + .navigation-children a[aria-current="page"]').checkVisibility()), 'mobile direct loading exposes the selected child in its family');
  await screenshot('parent-navigation-mobile');
  await page.click('.navigation-parent[href="/reference/react-server"] + .navigation-children a[href="/reference/react-server/ServerOperation"]');
  await page.waitForFunction(() => location.pathname.endsWith('/ServerOperation'));
  check(await page.evaluate(() => !document.querySelector('.sidebar').classList.contains('open')), 'selecting an API child closes the mobile drawer');
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.pathname.endsWith('/createServerRoot'));
  await page.click('.mobile-icon');
  check(await page.evaluate(() => !document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children').hidden &&
    document.querySelector('.navigation-parent[href="/reference/react-server"] + .navigation-children a[aria-current="page"]').textContent === 'createServerRoot'), 'Back restores the child and its ancestor in the mobile drawer');
  await page.press('.mobile-icon','Escape');
  for (const width of [1536, 390]) {
    await viewport(width,1000); await page.goto(baseURL + '/reference/react-server/defineServerOperation');
    check(await page.evaluate(() => {
      const nav = document.querySelector('.breadcrumb');
      return nav.tagName === 'NAV' && nav.getAttribute('aria-label') === 'パンくず' &&
        JSON.stringify([...nav.querySelectorAll('a')].map(link => link.getAttribute('href'))) ===
        JSON.stringify(['/reference','/reference/react-server']);
    }), 'API breadcrumb exposes its section and parent: ' + width);
    check(await page.evaluate(() => {
      const nav = document.querySelector('.breadcrumb').getBoundingClientRect();
      const copy = document.querySelector('.copy-page').getBoundingClientRect();
      return nav.right <= copy.left && document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('h1').getBoundingClientRect().top >= nav.bottom + 8;
    }), 'breadcrumb and copy control fit without covering the title: ' + width);
    const parentLink = '.breadcrumb a[href="/reference/react-server"]';
    await page.focus(parentLink); await page.press(parentLink, 'Enter');
    await page.waitForFunction(() => location.pathname === '/reference/react-server');
    check(await page.evaluate(() => document.activeElement?.tagName === 'H1' &&
      document.querySelector('.breadcrumb a').getAttribute('href') === '/reference'), 'breadcrumb parent navigation focuses the overview: ' + width);
    await page.click('.breadcrumb a[href="/reference"]');
    await page.waitForFunction(() => location.pathname === '/reference');
    check(await page.evaluate(() => document.querySelector('.breadcrumb a[aria-current="page"]').getAttribute('href') === '/reference'), 'breadcrumb section link reaches the API index: ' + width);
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => location.pathname === '/reference/react-server');
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => location.pathname.endsWith('/defineServerOperation') &&
      document.activeElement === document.querySelector('h1') &&
      document.querySelector('h1').textContent === 'defineServerOperation');
    check(await page.evaluate(() => document.querySelectorAll('.breadcrumb a').length === 2 &&
      document.activeElement?.tagName === 'H1'), 'Back restores the API breadcrumb and page focus: ' + width);
    await screenshot('breadcrumb-' + width);
  }
  await viewport(1536,1000); await page.goto(baseURL + '/reference/result/fromThrowable');
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/result"]').dataset.expanded === 'true' &&
    document.querySelector('.navigation-parent[href="/reference/react-server"]').dataset.expanded === 'false' &&
    !!document.querySelector('.breadcrumb a[href="/reference/result"]')), 'Result children reveal their own family without selecting the React family');
  await page.click('.navigation-children a[href="/reference/result/fromPromise"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'fromPromise');
  check(await page.evaluate(() => document.querySelector('.navigation-children a[aria-current="page"]').getAttribute('href') === '/reference/result/fromPromise'), 'Result boundary pages share navigation and current-page selection');
  await page.goto(baseURL + '/reference/result');
  await page.click('article p a[href="#koyuki-core-Result"]');
  await page.waitForFunction(() => document.activeElement?.id === 'koyuki-core-Result');
  check(true, 'alternate public imports link to and focus the shared declaration');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]', 'fromThrowable');
  await page.click('.search-results a[href="/reference/result/fromThrowable"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'fromThrowable');
  check(await page.evaluate(() => !!document.querySelector('.breadcrumb a[href="/reference/result"]')), 'boundary API search reaches its page with the Result ancestor');
  await page.goto(baseURL + '/reference/pipelines/defineAction');
  check(await page.evaluate(() => document.querySelector('h1')?.textContent === 'defineAction' &&
    document.querySelector('.navigation-parent[href="/reference/pipelines"]').dataset.expanded === 'true' &&
    document.querySelector('.navigation-parent[href="/reference/result"]').dataset.expanded === 'false' &&
    !!document.querySelector('.breadcrumb a[href="/reference/pipelines"]')), 'execution APIs reveal their own overview without expanding another family');
  await page.click('.navigation-children a[href="/reference/pipelines/process"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'process');
  check(await page.evaluate(() => document.querySelector('article').textContent.includes('createBudgetedSubmission') &&
    document.querySelector('article').textContent.includes('commit内部の値を自動では展開しません')), 'Process reference exposes its checked example and capture boundary');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]', 'collectEffects');
  await page.click('.search-results a[href="/reference/pipelines/collectEffects"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'collectEffects');
  check(await page.evaluate(() => document.querySelector('article').textContent.includes('createReceiptDelivery')), 'bounded IO reference is searchable with its public-import example');
  await page.goto(baseURL + '/reference/contracts');
  await page.click('article a[href="/reference/contracts/withReplay"] >> nth=0');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'withReplay');
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/contracts"]').dataset.expanded === 'true' &&
    !!document.querySelector('.breadcrumb a[href="/reference/contracts"]') &&
    document.querySelector('article').textContent.includes('createReplayableSubmission')), 'receipt reference opens from its overview with checked source and matching ancestry');
  await page.click('.navigation-children a[href="/reference/contracts/retryEffect"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'retryEffect');
  check(await page.evaluate(() => document.querySelector('.navigation-children a[aria-current="page"]').getAttribute('href') === '/reference/contracts/retryEffect' &&
    document.querySelector('article').textContent.includes('not-applied')), 'retry reference keeps its family and explicit safety contract');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]', 'auditRecord');
  await page.click('.search-results a[href="/reference/contracts/auditRecord"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'auditRecord');
  check(await page.evaluate(() => !!document.querySelector('.breadcrumb a[href="/reference/contracts"]') &&
    !!document.getElementById('koyuki-auditRecord')), 'audit search reaches its own generated public declaration');
  await page.goto(baseURL + '/reference/tooling');
  await page.click('article a[href="/reference/tooling/schemaParser"] >> nth=0');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'schemaParser');
  check(await page.evaluate(() => document.querySelector('.navigation-parent[href="/reference/tooling"]').dataset.expanded === 'true' &&
    !!document.querySelector('.breadcrumb a[href="/reference/tooling"]') &&
    document.querySelector('article').textContent.includes('parseAmount')), 'schema API opens from its overview with the checked parser example');
  await page.click('.navigation-children a[href="/reference/tooling/model-testing"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'モデルによる試験');
  check(await page.evaluate(() => document.querySelector('article').textContent.includes('exploreSubmission') &&
    document.querySelector('article').textContent.includes('limited')), 'model testing keeps its finite-model example and distinguishes exploration limits');
  await page.click('.search'); await page.fill('input[aria-label="検索語"]', 'flowMermaid');
  await page.click('.search-results a[href="/reference/tooling/describeFlow"]');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'describeFlowとflowMermaid');
  check(await page.evaluate(() => !!document.getElementById('koyuki-flowMermaid') &&
    document.querySelector('article').textContent.includes('describeSubmission')), 'graph API search reaches its example and exact declaration');
  await page.goto(baseURL + '/reference/workflow');
  check(await page.evaluate(() => document.querySelector('article').textContent.includes('inspectApproval') &&
    !document.querySelector('article').textContent.includes('verifyExpenseInspection')), 'inspection reference shows the usable function without its acceptance assertions');
  await page.click('article a[href="/sources/expense-verify-inspection.ts"]');
  await page.waitForFunction(() => location.pathname === '/sources/expense-verify-inspection.ts');
  check(await page.evaluate(() => document.body.textContent.includes('verifyExpenseInspection') &&
    document.body.textContent.includes('Inspection did not stop on failure')), 'inspection acceptance source remains readable as text');
  await page.goto(baseURL + '/learn/expense-workflow');
  check(await page.evaluate(() => document.querySelector('article').textContent.includes('ExpenseApplication') &&
    document.querySelector('article').textContent.includes('ComponentProps') &&
    !document.querySelector('article').textContent.includes('verifyExpenseComposition')), 'composition lesson shows a props-based React component without its verifier');
  await visibleClick(page,'article a[href="/sources/expense-verify-composition.tsx"]');
  await page.waitForFunction(() => location.pathname === '/sources/expense-verify-composition.tsx');
  check(await page.evaluate(() => document.body.textContent.includes('verifyExpenseComposition') &&
    document.body.textContent.includes('Composition started expense I/O before dispatch')), 'composition acceptance source remains readable without executing it');
  const selectedVisible = () => {
    const sidebar = document.querySelector('.sidebar');
    const selected = sidebar.querySelector('a[aria-current="page"]');
    if (!selected || !sidebar.clientHeight) return false;
    const bounds = sidebar.getBoundingClientRect(), link = selected.getBoundingClientRect();
    return link.top >= bounds.top && link.bottom <= bounds.bottom;
  };
  for (const width of [1536, 390]) {
    await viewport(width, 400);
    await page.goto(baseURL + '/reference/tooling/model-testing');
    if (width === 390) await page.click('.mobile-icon');
    await page.waitForFunction(selectedVisible);
    check(await page.evaluate(() => {
      const sidebar = document.querySelector('.sidebar'), selected = sidebar.querySelector('a[aria-current="page"]');
      const bounds = sidebar.getBoundingClientRect(), link = selected.getBoundingClientRect();
      return sidebar.scrollTop > 0 && scrollY === 0 && Math.abs(link.top + link.bottom - bounds.top - bounds.bottom) <= 1;
    }), 'selected API is centered in a short sidebar without scrolling the article: ' + width);
    await screenshot('selected-short-sidebar-' + width);
    await page.evaluate(() => { const sidebar = document.querySelector('.sidebar'); sidebar.scrollTop = sidebar.scrollHeight; });
    await page.click('.search');
    await page.fill('input[aria-label="検索語"]', 'createServerRoot');
    await page.click('.search-results a[href="/reference/react-server/createServerRoot"]');
    await page.waitForFunction(() => location.pathname === '/reference/react-server/createServerRoot');
    if (width === 390) await page.click('.mobile-icon');
    await page.waitForFunction(selectedVisible);
    check(await page.evaluate(mobile => document.querySelector('.sidebar a[aria-current="page"]').textContent === 'createServerRoot' && scrollY === 0 &&
      document.activeElement === document.querySelector(mobile ? '.mobile-icon' : 'main h1'), width === 390),
      'route change reveals the new API without moving article scroll or keyboard focus: ' + width);
    if (width === 390) await page.press('.mobile-icon', 'Escape');
  }
  return checks;
}
