/**
 * What a native window is, and what its limits are.
 */
qx.Class.define("nativewindow.section.Introduction", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Native browser windows for qooxdoo";
    },

    // overridden
    _getDescription() {
      return [
        "<code>qx.ui.window.NativeWindow</code> is a separate browser window which is a part of the application, ",
        "for example to use a second screen.",
        "<p>The new window does not load the application again. The code, the theme and all objects stay in the main ",
        "window, and only the DOM elements of the child widgets are in the document of the new window. So the widgets ",
        "use the same data, events and bindings as any other widget, without messages between windows.</p>",
        "<p><b>Limits</b></p><ul>",
        "<li>Browsers only open windows as a reaction to a user action.</li>",
        "<li>The user can always close the window, an application cannot prevent it.</li>",
        "<li>Drag &amp; drop does not work from one window to another.</li>",
        "<li>Iframes reload when they move to another window.</li>",
        "<li>Reloading a native window closes it, and all of them close with the main window.</li>",
        "</ul>",
        "Choose a section on the left. The log below shows events from all windows."
      ].join("");
    }
  }
});
