/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

qx.Class.define("qx.test.ui.menu.Menu", {
  extend: qx.test.ui.LayoutTestCase,

  members: {
    /** Checks that a menu in a container belongs to the root of the application, for example its blocker. */
    testMenuInContainer() {
      const container = new qx.ui.container.Composite(new qx.ui.layout.Canvas()).set({ height: 40 });
      this.getRoot().add(container);
      const menu = new qx.ui.menu.Menu().set({ blockBackground: true });
      menu.add(new qx.ui.menu.Button("Entry"));
      container.add(menu);
      this.flush();

      menu.openAtPoint({ left: 0, top: 0 });
      this.flush();
      const blocker = menu._blocker.getBlockerElement();
      this.assertIdentical(this.getRoot().getContentElement(), blocker.getParent());

      menu.destroy();
      container.destroy();
    }
  }
});
