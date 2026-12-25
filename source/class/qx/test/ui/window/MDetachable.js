/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Tests what works without opening a native window, which needs a user action.
 * `demo/nativewindow/test` contains the tests with real windows.
 */
qx.Class.define("qx.test.ui.window.MDetachable", {
  extend: qx.test.ui.LayoutTestCase,

  include: [qx.dev.unit.MMock],

  members: {
    /** @type {qx.ui.window.Window} */
    __window: null,

    setUp() {
      super.setUp();
      this.__window = new (this.__defineWindow())("Caption").set({ width: 300, height: 200 });
      this.__window.open();
      this.flush();
    },

    tearDown() {
      this.getSandbox().restore();
      this.__window.destroy();
      super.tearDown();
    },

    testButton() {
      const button = this.__window.getChildControl("detach-button");
      this.assertTrue(button.isVisible());
      this.__window.setAllowDetach(false);
      this.assertFalse(button.isEnabled());
      this.__window.setShowDetach(false);
      this.assertFalse(button.isVisible());
    },

    testBlockedByTheBrowser() {
      this.stub(window, "open").returns(null);
      this.assertFalse(this.__window.detach());
      this.assertCalledOnce(window.open);
      this.__assertAttached();
    },

    testPrevented() {
      this.stub(window, "open").returns(null);
      this.__window.addListener("beforeDetach", e => e.preventDefault());
      this.assertFalse(this.__window.detach());
      this.assertNotCalled(window.open);
      this.__assertAttached();
    },

    testLikeAWindowWhenAttached() {
      this.__window.attach();
      this.__window.maximize();
      this.assertEquals("maximized", this.__window.getMode());
      this.__window.restore();
      this.assertEquals("normal", this.__window.getMode());
      this.__window.close();
      this.assertFalse(this.__window.isVisible());
    },

    testClassCanOverrideTheMixin() {
      const calls = [];
      const clazz = qx.Class.define(null, {
        extend: qx.ui.window.Window,
        include: [qx.ui.window.MDetachable],
        members: {
          close() {
            calls.push("close");
            super.close();
          }
        }
      });
      // and so can a class which only inherits from it
      const win = new (qx.Class.define(null, { extend: clazz }))("Caption");
      win.open();
      win.close();
      this.assertArrayEquals(["close"], calls);
      this.assertFalse(win.isVisible());
      this.assertFunction(win.detach);
      win.destroy();
    },

    /** @return {Class} a window with the mixin */
    __defineWindow() {
      return qx.Class.define(null, { extend: qx.ui.window.Window, include: [qx.ui.window.MDetachable] });
    },

    /** Checks that the content is still in the window. */
    __assertAttached() {
      this.assertFalse(this.__window.isDetached());
      this.assertNull(this.__window.getDetachedWindow());
      this.assertTrue(this.__window.isVisible());
      this.assertEquals("normal", this.__window.getMode());
      this.assertIdentical(this.__window, this.__window.getChildrenContainer().getLayoutParent());
    }
  }
});
