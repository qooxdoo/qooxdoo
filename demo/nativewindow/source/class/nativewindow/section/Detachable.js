/**
 * A qooxdoo window whose content the user can move to a native window.
 */
qx.Class.define("nativewindow.section.Detachable", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Detachable window";
    },

    // overridden
    _getDescription() {
      return "The mixin <code>qx.ui.window.MDetachable</code> gives a <code>qx.ui.window.Window</code> a button in its caption bar, which opens the content in a native window. Closing the native window brings the content back.";
    },

    // overridden
    _getHint() {
      return 'Open the window and use the new button in its caption bar. "Close" does nothing until the letter is saved, because a listener prevents <code>beforeClose</code>. Make the window modal, and it also blocks the main window while it is detached.';
    },

    // overridden
    _getCode() {
      return [
        'qx.Class.define("nativewindow.DetachableWindow", {',
        "  extend: qx.ui.window.Window,",
        "  include: qx.ui.window.MDetachable",
        "});",
        "",
        'const win = new nativewindow.DetachableWindow("Letter");',
        'win.addListener("beforeClose", e => {',
        '  if (win.getStatus() === "Not saved") {',
        "    e.preventDefault();",
        "  }",
        "});"
      ];
    },

    // overridden
    _createBody(app) {
      const win = new nativewindow.DetachableWindow("Letter", "icon/16/apps/utilities-text-editor.png").set({
        width: 380,
        height: 260,
        showStatusbar: true,
        status: "Not saved"
      });
      win.setLayout(new qx.ui.layout.VBox(10));
      for (const type of ["detach", "attach", "close"]) {
        win.addListener(type, () => app.log(`letter: ${type}`));
      }
      win.addListener("beforeClose", e => {
        if (win.getStatus() === "Not saved") {
          app.log("letter: save it first");
          e.preventDefault();
        }
      });

      const text = new qx.ui.form.TextArea("Dear reader,");
      const language = new qx.ui.form.SelectBox();
      ["English", "German"].forEach(label => language.add(new qx.ui.form.ListItem(label)));
      const save = new qx.ui.form.Button("Save");
      save.addListener("execute", () => win.setStatus("Saved"));
      const close = new qx.ui.form.Button("Close");
      close.addListener("execute", () => win.close());
      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      buttons.add(language, { flex: 1 });
      buttons.add(save);
      buttons.add(close);
      win.add(text, { flex: 1 });
      win.add(buttons);

      const open = new qx.ui.form.Button("Open a detachable window");
      open.addListener("execute", () => {
        if (!win.isDetached() && !win.isVisible()) {
          win.moveTo(Math.max(0, qx.bom.Viewport.getWidth() - 420), 90);
        }
        win.open();
      });
      const modal = new qx.ui.form.CheckBox("Modal");
      modal.bind("value", win, "modal");
      const scratch = new qx.ui.form.TextField().set({ placeholder: "A field in the main window", width: 220 });

      app.own(open, "openLetter");
      app.own(modal, "letterModal");
      app.own(scratch, "letterScratch");
      app.own(win, "letter");
      for (const [id, widget] of Object.entries({ text, language, save, close })) {
        widget.setQxObjectId(id);
        win.addOwnedQxObject(widget);
      }

      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      row.add(open);
      row.add(modal);
      row.add(scratch);
      return row;
    }
  }
});
