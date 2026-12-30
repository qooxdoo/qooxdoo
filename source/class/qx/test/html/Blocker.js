/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   Copyright:
     2026 qooxdoo developers

   License:
     MIT: https://opensource.org/licenses/MIT

   Authors:

************************************************************************ */

/**
 * Tests the native event propagation behavior of the HTML blocker.
 */
qx.Class.define("qx.test.html.Blocker", {
  extend: qx.dev.unit.TestCase,

  members: {
    testPointerMoveStoppedByDefault() {
      var blocker = new qx.html.Blocker();
      this.assertTrue(blocker.hasListener("pointermove", false));
      blocker.dispose();
    },

    testPointerMoveCanBubble() {
      var blocker = new qx.html.Blocker(null, null, {
        stopPointerMove: false
      });
      this.assertFalse(blocker.hasListener("pointermove", false));
      this.assertTrue(blocker.hasListener("pointerdown", false));
      blocker.dispose();
    }
  }
});
