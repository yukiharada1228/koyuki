/** Escape dismisses an open surface; it must not move focus in ordinary content. */
export async function escapeFocusScenario(page, {baseURL, viewport}) {
  const checks = [];
  const check = (condition, name) => { if (!condition) throw Error(name); checks.push(name); };
  for (const width of [390, 1536]) {
    await viewport(width, 844);
    await page.goto(baseURL + '/learn');
    // The search handler is observable proof that hydration has completed.
    await page.click('.search');
    await page.press('input[type="search"]', 'Escape');
    await page.focus('main h1');
    await page.press('main h1', 'Escape');
    check(await page.evaluate(() => document.activeElement === document.querySelector('main h1')),
      'Escape in ordinary content preserves focus: ' + width);
    await page.focus('.cm-content');
    await page.press('.cm-content', 'Escape');
    check(await page.evaluate(() => document.activeElement.classList.contains('cm-content')),
      'Escape in the code editor preserves focus: ' + width);
  }
  await viewport(390, 844);
  await page.goto(baseURL + '/learn');
  await page.click('.mobile-icon');
  await page.focus('.sidebar a[href="/learn/domain"]');
  await page.press('.sidebar a[href="/learn/domain"]', 'Escape');
  check(await page.evaluate(() => !document.querySelector('.sidebar').classList.contains('open') &&
    document.activeElement.classList.contains('mobile-icon')), 'Escape closes the open drawer and restores its trigger');
  await page.click('.search');
  await page.press('input[type="search"]', 'Escape');
  check(await page.evaluate(() => !document.querySelector('dialog').open && document.activeElement.classList.contains('search')),
    'Escape closes search and restores its trigger');
  return checks;
}
