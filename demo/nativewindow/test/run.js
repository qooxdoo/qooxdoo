/**
 * Tests the native windows with real mouse and keyboard input.
 *
 *     ../../bin/source/qx compile && node test/run.js [--browser=firefox] [--headed] [--screenshots=<dir>]
 *
 * Needs the npm package `playwright`.
 */
const assert = require("assert");
const path = require("path");
const playwright = require("playwright");
const { startServer } = require("./server");

const screenshots = process.argv.find(arg => arg.startsWith("--screenshots="))?.split("=")[1];

/** Runs all tests, each with a new main window. */
async function main() {
  const { server, url } = await startServer();
  const name = process.argv.find(arg => arg.startsWith("--browser="))?.split("=")[1] ?? "chromium";
  const browser = await playwright[name].launch({ headless: !process.argv.includes("--headed") });
  const only = process.argv.find(arg => arg.startsWith("--only="))?.split("=")[1];
  let failed = 0;

  const runTest = async (name, test) => {
    const context = await browser.newContext({ viewport: null });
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
      await page.goto(url, { timeout: 60000 });
      await page.waitForFunction(() => window.qx?.core?.Init?.getApplication?.()?.getQxObject("log")?.getBounds());
      await test(new App(page));
      assert.deepStrictEqual(errors, []);
      console.log(`ok      ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAILED  ${name}\n${error.stack}\n${errors.join("\n")}`);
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

  /** Shows a section of the demo, by clicking its entry in the list. */
  async section(name) {
    await this.click(this.page, `section-${name}`);
  }

  /** Clicks a button in the main window and returns the window which it opens. */
  async openWindow(id) {
    const [popup] = await Promise.all([this.page.waitForEvent("popup"), this.click(this.page, id)]);
    await popup.waitForFunction(() => document.body.firstElementChild?.offsetWidth);
    return popup;
  }

  /** Clicks a button which closes its window. */
  async clickToClose(popup, id) {
    const click = this.click(popup, id).catch(error => {
      // The window may be gone before the click is reported as done
      if (!error.message.includes("has been closed")) {
        throw error;
      }
    });
    await Promise.all([popup.waitForEvent("close"), click]);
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
  async "the smallest example binds a field in each window"(app) {
    await app.section("basics");
    const popup = await app.openWindow("basicsOpen");
    await app.click(popup, "basicsField", { clickCount: 3 });
    await popup.keyboard.type("From the window");
    await app.until("app => app.getQxObject('basicsMain').getValue() === 'From the window'");
    await app.click(app.page, "basicsMain", { clickCount: 3 });
    await app.page.keyboard.type("From the main window");
    await popup.waitForFunction(() => document.querySelector("input").value === "From the main window");
    await screenshot(popup, "basics");
    await screenshot(app.page, "basics-main");
  },

  async "every section is shown, and has a link"(app) {
    for (const name of ["basics", "data", "moving", "detachable", "widgets", "introduction"]) {
      await app.section(name);
      await app.page.waitForFunction(hash => location.hash === hash, `#${name}`);
      await screenshot(app.page, `section-${name}`);
    }
  },

  async "typing, tab and clicks, with data bound to the main window"(app) {
    await app.section("data");
    const popup = await app.openWindow("open");
    assert.strictEqual(await popup.title(), "Details");
    assert.strictEqual(await popup.evaluate(() => document.compatMode), "CSS1Compat");
    await app.click(popup, "details/title", { clickCount: 3 });
    await popup.keyboard.type("New title");
    await app.until("app => app.getQxObject('list').getChildren()[0].getLabel() === 'New title'");
    await popup.keyboard.press("Tab");
    await popup.keyboard.press("ControlOrMeta+a");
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
    await app.clickToClose(popup, "details/close");
    await app.logged("details: closed");
  },

  async "same styles as in the main window, also after changes"(app) {
    await app.section("data");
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
    await app.section("widgets");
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
    await app.section("widgets");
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
    await app.section("widgets");
    const popup = await app.openWindow("openWidgets");
    // Headless Firefox has one mouse for all windows, and they are at the same place. So the main window gets
    // "pointerout" too when the pointer is in the native window, which cannot happen on a real screen.
    await app.page.evaluate(() => window.addEventListener("pointerout", e => e.stopImmediatePropagation(), true));
    const button = await app.rect("widgets/tooltip");
    await popup.mouse.move(button.x - 5, button.y);
    await popup.mouse.move(button.x, button.y);
    await popup.waitForSelector('text="This tooltip is in the native window."');
    await screenshot(popup, "tooltip");
  },

  async "modal qooxdoo window inside, can be moved"(app) {
    await app.section("widgets");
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
    await app.section("widgets");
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
    await app.section("widgets");
    const popup = await app.openWindow("openWidgets");
    await app.rect("widgets/table");
    await app.clickText(popup, "Row 3");
    await app.logged("table: row 3");
    await popup.mouse.wheel(0, 1000);
    await popup.waitForFunction(() => !document.body.innerText.includes("Row 1\n"));
    await popup.mouse.wheel(0, -5000);
    const cell = await popup.locator('text="Row 2"').first().boundingBox();
    await popup.mouse.dblclick(cell.x + 5, cell.y + 5);
    await popup.keyboard.press("ControlOrMeta+a");
    await popup.keyboard.type("Edited");
    await popup.keyboard.press("Enter");
    await app.logged("table: edited Edited");
  },

  async "resizing the native window"(app) {
    await app.section("widgets");
    const popup = await app.openWindow("openWidgets");
    await popup.setViewportSize({ width: 800, height: 600 });
    await app.until("app => app.getQxObject('widgets').getBounds().width === 800 && app.getQxObject('widgets').getBounds().height === 600");
    await popup.waitForFunction(() => document.body.firstElementChild.offsetWidth === 800);
  },

  async "a panel moves to a window and back, and keeps its state"(app) {
    await app.section("moving");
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
    await app.clickToClose(popup, "notesToggle");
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
    await app.section("widgets");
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
    await app.section("data");
    const details = await app.openWindow("open");
    await app.section("widgets");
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

  async "a detachable window moves its content out and back"(app) {
    await app.section("detachable");
    const { page } = app;
    const detach = "app => app.getQxObject('letter').getChildControl('detach-button').getContentElement().getDomElement().getBoundingClientRect().toJSON()";
    const clickDetach = async () => {
      const { x, y, width, height } = await app.eval(detach);
      await page.mouse.move(x + width / 2, y + height / 2);
      const [popup] = await Promise.all([page.waitForEvent("popup"), page.mouse.click(x + width / 2, y + height / 2)]);
      await popup.waitForSelector("textarea");
      return popup;
    };
    const visible = "app => app.getQxObject('letter').isVisible() && !app.getQxObject('letter').isDetached()";

    await app.click(page, "openLetter");
    await app.click(page, "letter/text");
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" one");
    await screenshot(page, "detachable");
    const size = await app.rect("letter/text");
    let popup = await clickDetach();
    await app.logged("letter: detach");
    assert.strictEqual(await popup.title(), "Letter");
    const inMain = "app => app.getQxObject('letter/text').getContentElement().getDomElement().ownerDocument === document";
    assert.strictEqual(await app.eval(inMain), false);
    const detachedSize = await app.rect("letter/text");
    assert.deepStrictEqual([detachedSize.width, detachedSize.height], [size.width, size.height]);
    await app.click(popup, "letter/text");
    await popup.keyboard.press("Control+End");
    await popup.keyboard.type(" two");
    await app.click(popup, "letter/language");
    await app.clickText(popup, "German");
    await popup.waitForSelector('text="Not saved"');
    await screenshot(popup, "detached");

    // opening it again keeps the native window
    await app.click(page, "openLetter");
    assert.strictEqual(await app.eval("app => app.getQxObject('letter').isDetached()"), true);

    // the user closes the native window: the content returns
    await popup.close({ runBeforeUnload: true });
    await app.logged("letter: attach");
    await app.until(visible);
    await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some(area => area.value === "Dear reader, one two"));
    await app.click(page, "letter/text");
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" three");

    // a modal window blocks the main window, and listeners for keys work
    await app.eval(`app => {
      const letter = app.getQxObject("letter");
      letter.setModal(true);
      letter.addListener("keypress", e => e.getKeyIdentifier() === "Escape" && letter.attach());
    }`);
    popup = await clickDetach();
    await app.click(page, "letterScratch");
    await page.keyboard.type("blocked");
    await page.keyboard.press("Tab");
    await page.keyboard.type("blocked");
    await app.click(popup, "letter/text");
    await Promise.all([popup.waitForEvent("close"), popup.keyboard.press("Escape").catch(() => {})]);
    await app.until(visible);
    await app.eval("app => { app.getQxObject('letter').setModal(false); }");
    await app.click(page, "letterScratch");
    assert.ok(!(await app.eval("app => (app.getQxObject('letterScratch').getValue() ?? '') + app.getQxObject('letter/text').getValue()")).includes("blocked"));

    // closing by the application, which "beforeClose" prevents until it is saved
    popup = await clickDetach();
    await app.click(popup, "letter/close");
    await app.logged("letter: save it first");
    await app.click(popup, "letter/save");
    await popup.waitForSelector('text="Saved"');
    await app.clickToClose(popup, "letter/close");
    await app.logged("letter: close");
    assert.strictEqual(await app.eval("app => app.getQxObject('letter').isVisible()"), false);
    await app.click(page, "openLetter");
    await app.until(visible);
    await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some(area => area.value === "Dear reader, one two three"));
  },

  async "reloading a native window closes it"(app) {
    await app.section("data");
    const popup = await app.openWindow("open");
    await Promise.all([popup.waitForEvent("close"), popup.evaluate(() => location.reload()).catch(() => {})]);
    await app.logged("details: closed");
  }
};

main();
