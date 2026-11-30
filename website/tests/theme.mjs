/** Wait for stored/system preferences before measuring or selecting a theme. */
export async function selectTheme(page, theme) {
  await page.waitForFunction(() => {
    let preference;
    try { preference = localStorage.getItem('koyuki-theme'); } catch {}
    const expected = preference === 'light' || preference === 'dark' ? preference :
      matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return document.documentElement.dataset.theme === expected && document.querySelector('.theme').getAttribute('aria-label') ===
      (expected === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替');
  });
  if (await page.evaluate(() => document.documentElement.dataset.theme) !== theme) await page.click('.theme');
  await page.waitForFunction(theme => document.documentElement.dataset.theme === theme &&
    document.querySelector('.theme').getAttribute('aria-label') ===
      (theme === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替'), theme);
}
