/** Stabilize long-document scroll before dispatching a native pointer click.
 * Used for controls whose adapter auto-scroll exhausted its visibility timeout.
 * This does not invoke DOM click or bypass hidden/disabled controls.
 */
export async function visibleClick(page, selector) {
  await page.evaluate(selector => {
    const nodes = [...document.querySelectorAll(selector)];
    const visible = nodes.filter(node => node.getClientRects().length);
    if (visible.length !== 1) throw Error('Expected one rendered click target: ' + selector);
    visible[0].scrollIntoView({block:'center', behavior:'instant'});
  }, selector);
  await page.waitForFunction(selector => {
    const nodes = [...document.querySelectorAll(selector)].filter(node => node.getClientRects().length);
    if (nodes.length !== 1) return false;
    const rect = nodes[0].getBoundingClientRect();
    return rect.top >= 64 && rect.bottom <= innerHeight;
  }, selector);
  await page.click(selector);
}
