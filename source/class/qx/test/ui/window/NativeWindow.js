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
qx.Class.define("qx.test.ui.window.NativeWindow", {
  extend: qx.test.ui.LayoutTestCase,

  members: {
    testClosed() {
      const win = new qx.ui.window.NativeWindow("Caption").set({ width: 300, height: 200 });
      this.assertFalse(win.isOpen());
      this.assertNull(win.getNativeWindow());
      this.assertEquals(300, win.getSizeHint().width);
      win.close();
      win.destroy();
      this.flush();
    },

    testApplicationRoot() {
      const win = new qx.ui.window.NativeWindow();
      const widget = new qx.ui.core.Widget();
      this.assertIdentical(this.getRoot(), widget.getApplicationRoot());
      win.add(widget);
      this.assertIdentical(win, widget.getApplicationRoot());
      win.destroy();
      this.flush();
      widget.dispose();
    },

    testPopupsFollowTheirTarget() {
      const win = new qx.ui.window.NativeWindow();
      const inWindow = new qx.ui.core.Widget();
      const inMain = new qx.ui.core.Widget();
      win.add(inWindow);
      this.getRoot().add(inMain);
      const popup = new qx.ui.popup.Popup(new qx.ui.layout.Canvas());
      const menu = new qx.ui.menu.Menu();
      for (const widget of [popup, menu]) {
        widget.moveToWindowOf(inWindow);
        this.assertIdentical(win, widget.getLayoutParent());
        widget.moveToWindowOf(inMain);
        this.assertIdentical(this.getRoot(), widget.getLayoutParent());
        this.assertFalse(widget.moveToHomeWindow());
      }
      popup.destroy();
      menu.destroy();
      win.destroy();
      this.flush();
      inWindow.dispose();
    }
  }
});
