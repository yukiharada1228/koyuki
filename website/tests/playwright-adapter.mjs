/** The small Page surface shared with Ego; keep native keyboard semantics. */
export function playwrightPage(tab, request) {
  return {
    goto: url => tab.goto(url),
    reload: () => tab.reload(),
    click: selector => tab.locator(selector).click(),
    hover: selector => tab.locator(selector).hover(),
    fill: (selector, value) => tab.locator(selector).fill(value),
    press: (selector, key) => tab.locator(selector).press(key),
    focus: selector => tab.locator(selector).focus(),
    keyboard: tab.keyboard,
    evaluate: (fn, arg) => tab.evaluate(fn, arg),
    waitForSelector: selector => tab.waitForSelector(selector),
    waitForFunction: (fn, arg, options) => tab.waitForFunction(fn, arg, options),
    fetch: async url => {
      const response = await request.get(url);
      return { status: response.status() };
    },
  };
}
