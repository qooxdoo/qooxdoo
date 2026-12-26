/**
 * A panel which moves to its own window and back.
 */
qx.Class.define("nativewindow.section.MovingWidgets", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Moving widgets";
    },

    // overridden
    _getDescription() {
      return "A widget moves to another window when it is added to a parent there. It is the same object, so it keeps its state, its listeners and its bindings.";
    },

    // overridden
    _getHint() {
      return "Write something and count a few clicks, then detach the panel. Continue there, and close the window.";
    },

    // overridden
    _getCode() {
      return [
        "if (win.open()) {",
        "  win.add(panel, { edge: 10 });   // the panel moves to the native window",
        "}",
        "",
        "// also when the user closes the window",
        'win.addListener("close", () => place.add(panel));'
      ];
    },

    // overridden
    _createBody(app) {
      const place = new qx.ui.container.Composite(new qx.ui.layout.Grow()).set({
        height: 170,
        width: 420,
        allowGrowX: false
      });
      const panel = new qx.ui.container.Composite(new qx.ui.layout.VBox(5));
      const win = new qx.ui.window.NativeWindow("Notes").set({ width: 360, height: 220 });

      const text = new qx.ui.form.TextArea("These notes can move to their own window and back.");
      let clicks = 0;
      const count = new qx.ui.form.Button("Clicked 0 times");
      count.addListener("execute", () => count.setLabel(`Clicked ${++clicks} times`));
      const toggle = new qx.ui.form.ToggleButton("Detach");
      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      buttons.add(count, { flex: 1 });
      buttons.add(toggle, { flex: 1 });
      panel.add(text, { flex: 1 });
      panel.add(buttons);
      place.add(panel);

      toggle.addListener("changeValue", e => {
        if (!e.getData()) {
          win.close();
        } else if (win.open()) {
          win.add(panel, { edge: 10 });
          toggle.setLabel("Attach");
        } else {
          app.log("the browser has blocked the window");
          toggle.setValue(false);
        }
      });
      win.addListener("close", () => {
        place.add(panel);
        toggle.set({ label: "Detach", value: false });
      });

      app.own(win, "notes");
      app.own(text, "notesText");
      app.own(count, "notesCount");
      app.own(toggle, "notesToggle");
      return place;
    }
  }
});
