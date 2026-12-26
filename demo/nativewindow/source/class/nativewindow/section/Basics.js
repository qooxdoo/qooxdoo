/**
 * The smallest example: a window with one bound field.
 */
qx.Class.define("nativewindow.section.Basics", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Basics";
    },

    // overridden
    _getDescription() {
      return "A native window is a root widget with a <code>Canvas</code> layout. Add widgets to it, and open it.";
    },

    // overridden
    _getHint() {
      return "Open the window and type in either field. Close the window and open it again: the text is still there.";
    },

    // overridden
    _getCode() {
      return [
        'const win = new qx.ui.window.NativeWindow("Basics").set({ width: 360, height: 120 });',
        "const inWindow = new qx.ui.form.TextField().set({ liveUpdate: true });",
        "win.add(inWindow, { left: 20, right: 20, top: 20 });",
        "",
        '// an ordinary binding, although the two fields are in different windows',
        'inMain.bind("value", inWindow, "value");',
        'inWindow.bind("value", inMain, "value");',
        "",
        '// in a listener, because browsers only open windows after a user action',
        'button.addListener("execute", () => win.open());'
      ];
    },

    // overridden
    _createBody(app) {
      const win = new qx.ui.window.NativeWindow("Basics").set({ width: 360, height: 120 });
      const inMain = new qx.ui.form.TextField("Hello").set({ liveUpdate: true, width: 300 });
      const inWindow = new qx.ui.form.TextField().set({ liveUpdate: true });
      win.add(inWindow, { left: 20, right: 20, top: 20 });
      inMain.bind("value", inWindow, "value");
      inWindow.bind("value", inMain, "value");

      const open = new qx.ui.form.Button("Open the window");
      open.addListener("execute", () => {
        if (!win.open()) {
          app.log("the browser has blocked the window");
        }
      });
      win.addListener("open", () => app.log("basics: opened"));
      win.addListener("close", () => app.log("basics: closed"));

      app.own(win, "basics");
      app.own(open, "basicsOpen");
      app.own(inMain, "basicsMain");
      app.own(inWindow, "basicsField");

      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      row.add(inMain);
      row.add(open);
      return row;
    }
  }
});
