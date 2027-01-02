/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Uses the window of an iframe as the secondary window, because tests cannot
 * open native windows without a user action.
 */
qx.Class.define("qx.test.bom.WindowRegistry", {
  extend: qx.dev.unit.TestCase,

  include: [qx.dev.unit.MMock],

  members: {
    __iframe: null,
    __win: null,

    setUp() {
      this.__iframe = document.createElement("iframe");
      document.body.appendChild(this.__iframe);
      this.__win = this.__iframe.contentWindow;
    },

    tearDown() {
      this.getSandbox().restore();
      qx.bom.Stylesheet.removeDocument(this.__win.document);
      qx.bom.WindowRegistry.remove(this.__win);
      this.__iframe.remove();
      this.__iframe = this.__win = null;
    },

    testObserve() {
      const Registry = qx.bom.WindowRegistry;
      const log = [];
      const name = win => (win === window ? "main" : "secondary");
      const id = Registry.observe(
        win => log.push(`+${name(win)}`),
        win => log.push(`-${name(win)}`)
      );
      Registry.add(this.__win);
      Registry.add(this.__win);
      this.assertArrayEquals([window, this.__win], Registry.getWindows());
      Registry.remove(this.__win);
      this.assertFalse(Registry.hasSecondaryWindows());
      Registry.unobserve(id);
      Registry.add(this.__win);
      this.assertArrayEquals(["+main", "+secondary", "-secondary", "-main"], log);
    },

    testTimers() {
      const Registry = qx.bom.WindowRegistry;
      let timeouts = 0;
      let intervals = 0;
      Registry.setTimeout(() => timeouts++, 10);
      Registry.clearTimer(Registry.setTimeout(() => (timeouts += 100), 10));
      const interval = Registry.setInterval(() => {
        if (++intervals === 3) {
          Registry.clearTimer(interval);
        }
      }, 10);
      this.wait(300, () => {
        this.assertEquals(1, timeouts);
        this.assertEquals(3, intervals);
      });
    },

    /** Checks that timers keep their time if they move to another window again and again. */
    testMovedTimers() {
      const Registry = qx.bom.WindowRegistry;
      const switchWindow = this.__stubTimerWindow();
      let timeouts = 0;
      let intervals = 0;
      Registry.setTimeout(() => timeouts++, 100);
      const interval = Registry.setInterval(() => intervals++, 100);
      const switching = window.setInterval(switchWindow, 20);
      this.wait(550, () => {
        window.clearInterval(switching);
        Registry.clearTimer(interval);
        this.assertEquals(1, timeouts);
        this.assertTrue(intervals >= 3 && intervals <= 5, `${intervals} intervals`);
      });
    },

    /** Checks that an interval goes on after it has been moved, and can be stopped by its function. */
    testMovedIntervalGoesOn() {
      const Registry = qx.bom.WindowRegistry;
      const switchWindow = this.__stubTimerWindow();
      let intervals = 0;
      const interval = Registry.setInterval(() => {
        if (++intervals === 3) {
          Registry.clearTimer(interval);
        }
      }, 40);
      window.setTimeout(switchWindow, 20);
      this.wait(400, () => this.assertEquals(3, intervals));
    },

    /** Checks that an animation frame is not lost if its window is hidden or closed before. */
    testMovedAnimationFrame() {
      const switchWindow = this.__stubTimerWindow();
      switchWindow();
      // This is what happens in a window which is hidden or closed
      this.__win.requestAnimationFrame = () => 1;
      const times = [];
      qx.bom.AnimationFrame.request(time => times.push(time));
      switchWindow();
      this.wait(200, () => {
        this.assertEquals(1, times.length);
        this.assertTrue(Math.abs(Date.now() - times[0]) < 5000);
      });
    },

    /**
     * Adds the secondary window. The timers run in the main window at first.
     *
     * @return {Function} moves the timers to the other window
     */
    __stubTimerWindow() {
      const Registry = qx.bom.WindowRegistry;
      let current = window;
      this.stub(Registry, "getTimerWindow").callsFake(() => current);
      Registry.add(this.__win);
      return () => {
        current = current === window ? this.__win : window;
        document.dispatchEvent(new Event("visibilitychange"));
      };
    },

    testStylesheets() {
      const Stylesheet = qx.bom.Stylesheet;
      const doc = this.__win.document;
      const color = () => this.__win.getComputedStyle(doc.body).color;
      const before = Stylesheet.createElement("body { color: rgb(1, 1, 1); }");
      let after;
      try {
        Stylesheet.addDocument(doc);
        this.assertEquals("rgb(1, 1, 1)", color());
        Stylesheet.addRule(before, "body", "color: rgb(2, 2, 2)");
        this.assertEquals("rgb(2, 2, 2)", color());
        after = Stylesheet.createElement("body { color: rgb(3, 3, 3); }");
        this.assertEquals("rgb(3, 3, 3)", color());
        Stylesheet.removeRule(after, "body");
        this.assertEquals("rgb(2, 2, 2)", color());
        Stylesheet.removeAllRules(before);
        this.assertNotEquals("rgb(2, 2, 2)", color());
      } finally {
        Stylesheet.removeSheet(before);
        after && Stylesheet.removeSheet(after);
      }
    },

    testStylesheetsOfBrowserExtensions() {
      const Stylesheet = qx.bom.Stylesheet;
      const doc = this.__win.document;
      const foreign = Stylesheet.createElement("body { color: rgb(1, 1, 1); }");
      const own = Stylesheet.createElement("body { background-color: rgb(2, 2, 2); }");
      // This is what Firefox does for the style elements of extensions
      Object.defineProperty(foreign, "cssRules", {
        get() {
          throw new DOMException("Not allowed to access cross-origin stylesheet", "SecurityError");
        }
      });
      try {
        Stylesheet.addDocument(doc);
        const style = this.__win.getComputedStyle(doc.body);
        this.assertEquals("rgb(2, 2, 2)", style.backgroundColor);
        this.assertNotEquals("rgb(1, 1, 1)", style.color);
      } finally {
        Stylesheet.removeSheet(foreign);
        Stylesheet.removeSheet(own);
      }
    },

    testElementsMoveWithTheirListeners() {
      const doc = this.__win.document;
      const target = doc.createElement("div");
      doc.body.appendChild(target);
      const source = document.createElement("div");
      document.body.appendChild(source);
      const roots = [new qx.html.Root(source), new qx.html.Root(target)];

      let taps = 0;
      const child = new qx.html.Element("div", { width: "10px", height: "10px" });
      child.addListener("pointerdown", () => taps++);
      const parent = new qx.html.Element("div");
      parent.add(child);
      const press = () => {
        const elem = child.getDomElement();
        const win = elem.ownerDocument.defaultView;
        elem.dispatchEvent(new win.PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", isPrimary: true }));
      };

      qx.bom.WindowRegistry.add(this.__win);
      try {
        [0, 1, 0].forEach((index, i) => {
          if (parent.getParent()) {
            parent.getParent().remove(parent);
          }
          roots[index].add(parent);
          qx.html.Element.flush();
          this.assertIdentical(index ? doc : document, child.getDomElement().ownerDocument);
          press();
          this.assertEquals(i + 1, taps);
        });
      } finally {
        parent.getParent().remove(parent);
        qx.html.Element.flush();
        [parent, child, ...roots].forEach(element => element.dispose());
        source.remove();
      }
    }
  }
});
