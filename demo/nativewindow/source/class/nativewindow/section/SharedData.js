/**
 * A list in the main window, and a form for the selected item in another one.
 */
qx.Class.define("nativewindow.section.SharedData", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Shared data";
    },

    // overridden
    _getDescription() {
      return "Both windows work with the same model, using the usual controllers. Nothing is copied or synchronized.";
    },

    // overridden
    _getHint() {
      return "Open the details, select another title here, and edit it in the other window.";
    },

    // overridden
    _getCode() {
      return [
        "const formController = new qx.data.controller.Object();",
        'formController.addTarget(titleField, "value", "title", true);',
        "",
        "// the list is in the main window, the form in the native window",
        'listController.getSelection().addListener("change", () => {',
        "  formController.setModel(listController.getSelection().getItem(0) || null);",
        "});",
        "",
        "win.add(new qx.ui.form.renderer.Single(form), { edge: 20 });"
      ];
    },

    // overridden
    _createBody(app) {
      const items = qx.data.marshal.Json.createModel([
        { title: "The Structure of Scientific Revolutions", author: "Kuhn", year: 1962 },
        { title: "The Name of the Rose", author: "Eco", year: 1980 },
        { title: "Orientalism", author: "Said", year: 1978 }
      ]);
      const list = new qx.ui.form.List().set({ height: 80, width: 420, allowGrowX: false });
      const listController = new qx.data.controller.List(items, list, "title");

      const details = this.__createDetailsWindow(app, items, listController);
      const open = new qx.ui.form.Button("Open the details in a window").set({ alignX: "left" });
      open.addListener("execute", () => {
        if (!details.open()) {
          app.log("the browser has blocked the window");
        }
      });
      app.own(list, "list");
      app.own(open, "open");
      app.own(details, "details");

      const box = new qx.ui.container.Composite(new qx.ui.layout.VBox(8));
      box.add(list);
      box.add(open);
      return box;
    },

    /**
     * Creates a window with a form for the item selected in the list.
     *
     * @param app {nativewindow.Application} the application
     * @param items {qx.data.Array} the model
     * @param listController {qx.data.controller.List} controller of the list
     * @return {qx.ui.window.NativeWindow} the window
     */
    __createDetailsWindow(app, items, listController) {
      const win = new qx.ui.window.NativeWindow("Details", "icon/16/apps/utilities-text-editor.png").set({
        width: 420,
        height: 260
      });
      win.addListener("open", () => app.log("details: opened"));
      win.addListener("close", () => app.log("details: closed"));

      const form = new qx.ui.form.Form();
      const fields = {
        title: new qx.ui.form.TextField(),
        author: new qx.ui.form.TextField(),
        year: new qx.ui.form.Spinner(0, 0, 3000)
      };
      for (const name in fields) {
        form.add(fields[name], name[0].toUpperCase() + name.slice(1), null, name);
        fields[name].setQxObjectId(name);
        win.addOwnedQxObject(fields[name]);
      }
      fields.title.set({ liveUpdate: true, minWidth: 260 });

      const formController = new qx.data.controller.Object();
      formController.addTarget(fields.title, "value", "title", true);
      formController.addTarget(fields.author, "value", "author", true);
      formController.addTarget(fields.year, "value", "year", true);
      listController.getSelection().addListener("change", () => {
        formController.setModel(listController.getSelection().getItem(0) || null);
      });
      listController.getSelection().push(items.getItem(0));

      const close = new qx.ui.form.Button("Close");
      close.addListener("execute", () => win.close());
      close.setQxObjectId("close");
      win.addOwnedQxObject(close);
      form.addButton(close);

      win.add(new qx.ui.form.renderer.Single(form), { edge: 20 });
      return win;
    }
  }
});
