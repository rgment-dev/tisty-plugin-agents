import { after } from "node:test";
import { type Browser, type BrowserContext, chromium } from "playwright-core";

const launch = chromium.launch.bind(chromium);
const opened = new Map<string, Promise<Browser>>();

/** What a test takes for its own browser: each page has a session of its own, and only those close with it. */
function lent(browser: Browser): Browser {
  const own = new Set<BrowserContext>();
  return new Proxy(browser, {
    get(all, name) {
      if (name === "newPage")
        return async () => {
          const context = await all.newContext();
          own.add(context);
          return context.newPage();
        };
      if (name === "close") return () => Promise.all([...own].map((one) => one.close()));
      const value = Reflect.get(all, name, all);
      return typeof value === "function" ? value.bind(all) : value;
    },
  });
}

// To open a browser takes longer than most tests, so those of a file share one.
chromium.launch = async (how) => {
  const named = JSON.stringify(how);
  const one = opened.get(named) ?? launch(how);
  opened.set(named, one);
  try {
    return lent(await one);
  } catch (why) {
    opened.delete(named);
    throw why;
  }
};

after(async () => {
  for (const one of opened.values()) await (await one).close();
});
