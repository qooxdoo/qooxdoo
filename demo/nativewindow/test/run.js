/**
 * Tests the native windows with real mouse and keyboard input.
 *
 *     ../../bin/source/qx compile && node test/run.js [--headed] [--screenshots=<dir>]
 *
 * Needs the npm package `playwright`.
 */
const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "../compiled/source");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const screenshots = process.argv.find(arg => arg.startsWith("--screenshots="))?.split("=")[1];

const server = http.createServer((request, response) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  if (file.endsWith(path.sep)) {
    file += "index.html";
  }
  if (file.endsWith("favicon.ico")) {
    response.writeHead(204).end();
    return;
  }
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});

/** Runs all tests, each with a new main window. */
async function main() {
  await new Promise(resolve => server.listen(0, resolve));
  const browser = await chromium.launch({ headless: !process.argv.includes("--headed") });
  const only = process.argv.find(arg => arg.startsWith("--only="))?.split("=")[1];
  let failed = 0;

  const runTest = async (name, test) => {
    const context = await browser.newContext({ viewport: null, deviceScaleFactor: undefined });
    context.setDefaultTimeout(5000);
    const errors = [];
    const watch = page => {
      page.on("pageerror", error => errors.push(`${error.name}: ${error.message}\n${error.stack}`));
      page.on("console", message => {
        // qooxdoo listens for "unload", which Chrome is about to abolish
        if (message.type() === "error" && !message.text().includes("unload is not allowed")) {
          errors.push(`${message.text()} ${message.location().url}`);
        }
      });
    };
    context.on("page", watch);
    const page = await context.newPage();
    try {
      await page.goto(`http://localhost:${server.address().port}/nativewindow/`);
      await page.waitForFunction(() => window.qx?.core?.Init?.getApplication?.()?.getQxObject("log")?.getBounds());
      await test(new App(page));
      assert.deepStrictEqual(errors, []);
      console.log(`ok      ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAILED  ${name}\n${error.message}\n${errors.join("\n")}`);
      if (screenshots) {
        for (const [i, p] of context.pages().entries()) {
          await p.screenshot({ path: path.join(screenshots, `failed-${name.replace(/\W+/g, "-")}-${i}.png`) }).catch(() => {});
        }
      }
    }
    await context.close();
  };

  const names = Object.keys(tests).filter(name => !only || name.includes(only));
  for (let i = 0; i < names.length; i += 3) {
    await Promise.all(names.slice(i, i + 3).map(name => runTest(name, tests[name])));
  }
  await browser.close();
  server.close();
  console.log(failed ? `${failed} of ${names.length} tests failed` : `All ${names.length} tests passed`);
  process.exitCode = failed ? 1 : 0;
}

/** Access to the application under test */
class App {
  /** @param page {import("playwright").Page} the main window */
  constructor(page) {
    this.page = page;
  }

  /** Runs a function in the main window with the application and an argument. */
  eval(fn, arg) {
    return this.page.evaluate(`(${fn})(qx.core.Init.getApplication(), ${JSON.stringify(arg)})`);
  }

  /** Returns the center and the size of the widget with an object ID in its window. */
  async rect(id) {
    const find = `(app, id) => {
      const rect = app.getQxObject(id).getContentElement().getDomElement()?.getBoundingClientRect();
      return rect && rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: rect.width, height: rect.height } : null;
    }`;
    await this.until(find, id);
    return this.eval(find, id);
  }

  async click(page, id, options) {
    const { x, y } = await this.rect(id);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y, options);
  }

  /** Clicks a button in the main window and returns the window which it opens. */
  async openWindow(id) {
    const [popup] = await Promise.all([this.page.waitForEvent("popup"), this.click(this.page, id)]);
    await popup.waitForFunction(() => document.body.firstElementChild?.offsetWidth);
    return popup;
  }

  /** Waits until a function returns a true value in the main window. */
  async until(fn, arg) {
    await this.page.waitForFunction(`(${fn})(qx.core.Init.getApplication(), ${JSON.stringify(arg)})`, null, { polling: 30 });
  }

  /** Waits for a line in the log. */
  logged(text) {
    return this.until("(app, text) => app.getQxObject('log').getChildren().some(item => item.getLabel() === text)", text);
  }

  /** Clicks a list item or the like, which has no object ID, by its visible text. */
  async clickText(page, text) {
    const label = page.locator(`text="${text}"`).last();
    const box = await label.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
}

/** Takes a screenshot if the option is set. */
async function screenshot(page, name) {
  if (screenshots) {
    await page.screenshot({ path: path.join(screenshots, `${name}.png`) });
  }
}

const tests = {
  async "typing, tab and clicks, with data bound to the main window"(app) {
    const popup = await app.openWindow("open");
    assert.strictEqual(await popup.title(), "Details");
    assert.strictEqual(await popup.evaluate(() => document.compatMode), "CSS1Compat");
    await app.click(popup, "details/title", { clickCount: 3 });
    await popup.keyboard.type("New title");
    await app.until("app => app.getQxObject('list').getChildren()[0].getLabel() === 'New title'");
    await popup.keyboard.press("Tab");
    await popup.keyboard.press("Control+a");
    await popup.keyboard.type("Somebody");
    await popup.keyboard.press("Tab");
    await app.until("app => app.getQxObject('details/author').getValue() === 'Somebody'");
    await popup.keyboard.press("ArrowUp");
    await app.until("app => app.getQxObject('details/year').getValue() === 1963");
    await app.clickText(app.page, "Orientalism");
    await app.until("app => app.getQxObject('details/title').getValue() === 'Orientalism'");
    await popup.waitForFunction(() => document.querySelector("input").value === "Orientalism");
    await screenshot(popup, "details");
    await screenshot(app.page, "main");
    await Promise.all([popup.waitForEvent("close"), app.click(popup, "details/close")]);
    await app.logged("details: closed");
  },

  async "same styles as in the main window, also after changes"(app) {
    const popup = await app.openWindow("open");
    const count = page => page.evaluate(() => [...document.styleSheets].map(sheet => sheet.cssRules.length).filter(Boolean));
    assert.deepStrictEqual(await count(popup), await count(app.page));
    await app.eval("() => { qx.ui.style.Stylesheet.getInstance().addRule('.later', 'color: rgb(1, 2, 3)'); }");
    assert.deepStrictEqual(await count(popup), await count(app.page));
    const style = page => page.evaluate(() => {
      const element = [...document.querySelectorAll("[qxclass='qx.ui.form.Button']")].at(-1);
      const { backgroundImage, borderTopColor, borderRadius, fontFamily, boxShadow } = getComputedStyle(element);
      return { backgroundImage, borderTopColor, borderRadius, fontFamily, boxShadow };
    });
    const inMain = await style(app.page);
    assert.notStrictEqual(inMain.borderRadius, "0px");
    assert.deepStrictEqual(await style(popup), inMain);
  },

  async "select box, combo box and date field"(app) {
    const popup = await app.openWindow("openWidgets");
    await app.click(popup, "widgets/selectBox");
    await popup.waitForSelector('text="Thesis"');
    await screenshot(popup, "selectbox");
    await app.clickText(popup, "Thesis");
    await app.logged("select box: Thesis");

    const combo = await app.rect("widgets/comboBox");
    await popup.mouse.click(combo.x + combo.width / 2 - 8, combo.y);
    await app.clickText(popup, "German");
    await app.logged("combo box: German");

    const date = await app.rect("widgets/dateField");
    await popup.mouse.click(date.x + date.width / 2 - 8, date.y);
    await app.clickText(popup, "15");
    await app.until("app => app.getQxObject('widgets/dateField').getValue()?.getDate() === 15");

    // a click elsewhere closes the popup
    await app.click(popup, "widgets/selectBox");
    await app.until("app => app.getQxObject('widgets/selectBox').getChildControl('popup').isVisible()");
    await app.click(popup, "widgets/dropTarget");
    await app.until("app => !app.getQxObject('widgets/selectBox').getChildControl('popup').isVisible()");
  },

  async "menu, submenu and keyboard shortcut"(app) {
    const popup = await app.openWindow("openWidgets");
    await app.click(popup, "widgets/menuButton");
    const item = await app.rect("widgets/menuExport");
    await popup.mouse.move(item.x, item.y);
    await app.rect("widgets/menuSub");
    await screenshot(popup, "menu");
    await app.click(popup, "widgets/menuSub");
    await app.logged("menu: PDF");
    await app.until("app => !app.getQxObject('widgets/menu').isVisible()");

    await app.click(popup, "widgets/menuButton");
    await popup.keyboard.press("ArrowDown");
    await popup.keyboard.press("Enter");
    await app.logged("command: save");
    await app.eval("app => { app.getQxObject('log').removeAll().forEach(item => item.dispose()); }");
    await popup.keyboard.press("Control+s");
    await app.logged("command: save");
  },

  async "tooltip"(app) {
    const popup = await app.openWindow("openWidgets");
    const button = await app.rect("widgets/tooltip");
    await popup.mouse.move(button.x - 5, button.y);
    await popup.mouse.move(button.x, button.y);
    await popup.waitForSelector('text="This tooltip is in the native window."');
    await screenshot(popup, "tooltip");
  },

  async "modal qooxdoo window inside, can be moved"(app) {
    const popup = await app.openWindow("openWidgets");
    await app.click(popup, "widgets/openDialog");
    const before = await app.rect("widgets/dialog");
    await screenshot(popup, "modal");
    // the select box is blocked
    await app.click(popup, "widgets/selectBox");
    assert.strictEqual(
      await app.eval("app => !!app.getQxObject('widgets/selectBox').getChildControl('popup', true)?.isVisible()"),
      false
    );
    const y = before.y - before.height / 2 + 10;
    await popup.mouse.move(before.x, y);
    await popup.mouse.down();
    await popup.mouse.move(before.x + 30, y + 20, { steps: 4 });
    await popup.mouse.move(before.x + 60, y + 40, { steps: 4 });
    await popup.mouse.up();
    await popup.waitForTimeout(100);
    const after = await app.rect("widgets/dialog");
    assert.deepStrictEqual([after.x - before.x, after.y - before.y], [60, 40]);
    await app.click(popup, "widgets/dialogOk");
    await app.until("app => !app.getQxObject('widgets/dialog').isVisible()");
    await app.click(popup, "widgets/selectBox");
    await app.until("app => app.getQxObject('widgets/selectBox').getChildControl('popup').isVisible()");
  },

  async "drag and drop"(app) {
    const popup = await app.openWindow("openWidgets");
    const item = await popup.locator('text="Two"').boundingBox();
    const target = await app.rect("widgets/dropTarget");
    await popup.mouse.click(item.x + 5, item.y + 5);
    await popup.mouse.move(item.x + 5, item.y + 5);
    await popup.mouse.down();
    await popup.mouse.move(item.x + 40, item.y + 10, { steps: 5 });
    await popup.mouse.move(target.x, target.y, { steps: 5 });
    await popup.waitForTimeout(100);
    await screenshot(popup, "drag");
    await popup.mouse.up();
    await app.logged("dropped");
    assert.strictEqual(await app.eval("app => app.getQxObject('widgets/dropTarget').getChildren()[0].getLabel()"), "Two");
  },

  async "table: click, wheel and cell editor"(app) {
    const popup = await app.openWindow("openWidgets");
    await app.rect("widgets/table");
    await app.clickText(popup, "Row 3");
    await app.logged("table: row 3");
    await popup.mouse.wheel(0, 1000);
    await popup.waitForFunction(() => !document.body.innerText.includes("Row 1\n"));
    await popup.mouse.wheel(0, -5000);
    const cell = await popup.locator('text="Row 2"').first().boundingBox();
    await popup.mouse.dblclick(cell.x + 5, cell.y + 5);
    await popup.keyboard.press("Control+a");
    await popup.keyboard.type("Edited");
    await popup.keyboard.press("Enter");
    await app.logged("table: edited Edited");
  },

  async "resizing the native window"(app) {
    const popup = await app.openWindow("openWidgets");
    await popup.setViewportSize({ width: 800, height: 600 });
    await app.until("app => app.getQxObject('widgets').getBounds().width === 800 && app.getQxObject('widgets').getBounds().height === 600");
    await popup.waitForFunction(() => document.body.firstElementChild.offsetWidth === 800);
  },

  async "a panel moves to a window and back, and keeps its state"(app) {
    const { page } = app;
    await app.click(page, "notesText");
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" One.");
    const popup = await app.openWindow("notesToggle");
    await app.click(popup, "notesText");
    await popup.keyboard.press("Control+End");
    await popup.keyboard.type(" Two.");
    await screenshot(popup, "notes");
    const value = () => page.waitForFunction(() => document.querySelector("textarea")?.value.endsWith("back. One. Two."));
    await Promise.all([popup.waitForEvent("close"), app.click(popup, "notesToggle")]);
    await value();
    await app.click(page, "notesText");
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" Three.");

    // the user closes the window
    const again = await app.openWindow("notesToggle");
    await again.close({ runBeforeUnload: true });
    await page.waitForFunction(() => document.querySelector("textarea")?.value.endsWith("Two. Three."));
    await app.click(page, "notesText");
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" Four.");
    await page.waitForFunction(() => document.querySelector("textarea").value.endsWith("Three. Four."));
  },

  async "popups work in both windows in turn, and after reopening"(app) {
    let popup = await app.openWindow("openWidgets");
    await app.click(popup, "widgets/selectBox");
    await app.clickText(popup, "Article");
    await app.logged("select box: Article");
    // the user closes the window while a popup is open
    await app.click(popup, "widgets/selectBox");
    await app.rect("widgets/selectBox");
    await popup.close({ runBeforeUnload: true });
    await app.until("app => !app.getQxObject('widgets').isOpen()");
    assert.strictEqual(await app.page.locator('text="Thesis"').isVisible(), false);

    popup = await app.openWindow("openWidgets");
    await app.click(popup, "widgets/selectBox");
    await app.clickText(popup, "Thesis");
    await app.logged("select box: Thesis");

    // the same select box in the main window
    await app.eval("app => { app.getRoot().add(app.getQxObject('widgets/selectBox'), { left: 5, top: 200 }); }");
    await app.page.waitForSelector('text="Thesis"');
    await app.click(app.page, "widgets/selectBox");
    await app.clickText(app.page, "Book");
    await app.logged("select box: Book");
  },

  async "two windows at once, closed with the main window"(app) {
    const details = await app.openWindow("open");
    const widgets = await app.openWindow("openWidgets");
    await app.click(details, "details/author", { clickCount: 3 });
    await details.keyboard.type("A");
    await app.click(widgets, "widgets/menuButton");
    await app.rect("widgets/menuSave");
    await app.click(details, "details/title", { clickCount: 3 });
    await details.keyboard.type("B");
    await app.until("app => app.getQxObject('details/title').getValue() === 'B'");
    await Promise.all([details.waitForEvent("close"), widgets.waitForEvent("close"), app.page.reload()]);
  },

  // Needs --headed, because headless windows are never hidden
  async "the native window stays fast while the main window is hidden"(app) {
    const popup = await app.openWindow("openWidgets");
    // a new tab in the main window hides it
    const [other] = await Promise.all([app.page.waitForEvent("popup"), app.eval("() => { window.open('about:blank'); }")]);
    await other.waitForTimeout(300);
    if (!(await app.eval("() => document.hidden"))) {
      console.log("skipped (needs --headed):");
      return;
    }
    assert.strictEqual(await popup.evaluate(() => document.hidden), false);
    // Six timeouts of 20 ms in a row. Chrome lets a hidden window run timers once per second.
    const measure = timers => app.eval(`async () => {
      const start = performance.now();
      for (let i = 0; i < 6; i++) {
        await new Promise(resolve => ${timers}.setTimeout(resolve, 20));
      }
      return performance.now() - start;
    }`);
    const [native, registry] = [await measure("window"), await measure("qx.bom.WindowRegistry")];
    console.log(`        6 x 20 ms: ${Math.round(native)} ms with window.setTimeout, ${Math.round(registry)} ms with the registry`);
    assert(registry < 600, `${registry} ms`);
    // animation frames stop in a hidden window
    await app.eval("() => new Promise(resolve => qx.bom.AnimationFrame.request(resolve))");
    await app.click(popup, "widgets/selectBox");
    await app.clickText(popup, "Thesis");
    await app.logged("select box: Thesis");
    await other.close();
  },

  async "reloading a native window closes it"(app) {
    const popup = await app.openWindow("open");
    await Promise.all([popup.waitForEvent("close"), popup.evaluate(() => location.reload()).catch(() => {})]);
    await app.logged("details: closed");
  }
};

main();
