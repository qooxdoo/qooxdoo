/**
 * A window with a button which opens its content in a native window.
 */
qx.Class.define("nativewindow.DetachableWindow", {
  extend: qx.ui.window.Window,
  include: qx.ui.window.MDetachable
});
